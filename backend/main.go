package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"
	"time"
)

const (
	msgValidation = "Please fix the highlighted fields"
	msgBadJSON    = "Request body must be valid JSON"
	msgNotFound   = "Patient not found"
	msgServer     = "Something went wrong, please try again"
)

var allowedOrigin = "*"

var ist = time.FixedZone("IST", 5*3600+1800)

const patientColumns = "id, name, age, gender, ward, department, doctor, admission_date AS admissionDate, status"

func loadConfig(getenv func(string) string) error {
	allowedOrigin = valueOr(getenv("ALLOWED_ORIGIN"), "*")

	adminUsername = valueOr(getenv("ADMIN_USERNAME"), "admin")
	adminPassword = getenv("ADMIN_PASSWORD")
	if adminPassword == "" {
		return errors.New("ADMIN_PASSWORD is required (see .env.example) so the server can sign login tokens")
	}
	return configureD1(getenv)
}

func valueOr(value, fallback string) string {
	if value != "" {
		return value
	}
	return fallback
}

func createTable(ctx context.Context) error {
	_, err := d1Query(ctx, `
		CREATE TABLE IF NOT EXISTS patients (
			id             INTEGER PRIMARY KEY AUTOINCREMENT,
			name           TEXT NOT NULL,
			age            INTEGER NOT NULL CHECK (age BETWEEN 0 AND 120),
			gender         TEXT NOT NULL,
			ward           TEXT NOT NULL,
			department     TEXT NOT NULL,
			doctor         TEXT NOT NULL,
			admission_date TEXT NOT NULL,
			status         TEXT NOT NULL DEFAULT 'Admitted' CHECK (status IN ('Admitted', 'Discharged')),
			created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`)
	return err
}

func newMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", handleHealth)
	mux.HandleFunc("POST /api/login", handleLogin)
	mux.HandleFunc("GET /api/patients", requireAdmin(handleListPatients))
	mux.HandleFunc("POST /api/patients", requireAdmin(handleCreatePatient))
	mux.HandleFunc("PUT /api/patients/{id}", requireAdmin(handleUpdatePatient))
	mux.HandleFunc("PATCH /api/patients/{id}/discharge", requireAdmin(handleDischargePatient))
	mux.HandleFunc("DELETE /api/patients/{id}", requireAdmin(handleDeletePatient))
	return mux
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		log.Println("writing JSON response:", err)
	}
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func writeFieldErrors(w http.ResponseWriter, fields map[string]string) {
	writeJSON(w, http.StatusBadRequest, map[string]any{
		"error":  msgValidation,
		"fields": fields,
	})
}

func writeServerError(w http.ResponseWriter, where string, err error) {
	log.Println(where+":", err)
	writeError(w, http.StatusInternalServerError, msgServer)
}

func handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func handleListPatients(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	patients, err := d1Query(r.Context(), `
		SELECT `+patientColumns+`
		FROM patients
		WHERE (?1 = '' OR name LIKE '%' || ?1 || '%')
		  AND (?2 = '' OR ward = ?2)
		  AND (?3 = '' OR department = ?3)
		  AND (?4 = '' OR doctor = ?4)
		ORDER BY admission_date DESC, id DESC`,
		q.Get("search"), q.Get("ward"), q.Get("department"), q.Get("doctor"),
	)
	if err != nil {
		writeServerError(w, "listing patients", err)
		return
	}
	if patients == nil {
		patients = []Patient{}
	}
	writeJSON(w, http.StatusOK, patients)
}

func handleCreatePatient(w http.ResponseWriter, r *http.Request) {
	p, ok := decodeAndValidate(w, r)
	if !ok {
		return
	}

	rows, err := d1Query(r.Context(), `
		INSERT INTO patients (name, age, gender, ward, department, doctor, admission_date, status)
		VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
		RETURNING `+patientColumns,
		p.Name, *p.Age, p.Gender, p.Ward, p.Department, p.Doctor, p.AdmissionDate, p.Status,
	)
	if err != nil || len(rows) != 1 {
		writeServerError(w, "creating patient", err)
		return
	}
	writeJSON(w, http.StatusCreated, rows[0])
}

func handleUpdatePatient(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	p, ok := decodeAndValidate(w, r)
	if !ok {
		return
	}

	rows, err := d1Query(r.Context(), `
		UPDATE patients
		SET name = ?1, age = ?2, gender = ?3, ward = ?4, department = ?5,
		    doctor = ?6, admission_date = ?7, status = ?8
		WHERE id = ?9
		RETURNING `+patientColumns,
		p.Name, *p.Age, p.Gender, p.Ward, p.Department, p.Doctor, p.AdmissionDate, p.Status, id,
	)
	writeOnePatient(w, rows, err, "updating patient")
}

func handleDischargePatient(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}

	rows, err := d1Query(r.Context(),
		`UPDATE patients SET status = 'Discharged' WHERE id = ?1 RETURNING `+patientColumns, id)
	writeOnePatient(w, rows, err, "discharging patient")
}

func handleDeletePatient(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}

	rows, err := d1Query(r.Context(), `DELETE FROM patients WHERE id = ?1 RETURNING id`, id)
	if err != nil {
		writeServerError(w, "deleting patient", err)
		return
	}
	if len(rows) == 0 {
		writeError(w, http.StatusNotFound, msgNotFound)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func writeOnePatient(w http.ResponseWriter, rows []Patient, err error, where string) {
	if err != nil {
		writeServerError(w, where, err)
		return
	}
	if len(rows) == 0 {
		writeError(w, http.StatusNotFound, msgNotFound)
		return
	}
	writeJSON(w, http.StatusOK, rows[0])
}

func decodeAndValidate(w http.ResponseWriter, r *http.Request) (*Patient, bool) {
	var p Patient
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		writeError(w, http.StatusBadRequest, msgBadJSON)
		return nil, false
	}

	if fields := p.Validate(time.Now().In(ist)); len(fields) > 0 {
		writeFieldErrors(w, fields)
		return nil, false
	}
	return &p, true
}

func pathID(w http.ResponseWriter, r *http.Request) (int, bool) {
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil || id < 1 {
		writeError(w, http.StatusBadRequest, "Patient id must be a number")
		return 0, false
	}
	return id, true
}
