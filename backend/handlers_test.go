package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"
)

// TestMain sets the admin password the tests log in with. main() reads it from
// env, but tests call the handlers directly, so they set the package var instead.
func TestMain(m *testing.M) {
	loadDotEnv() // a local .env turns on the D1 integration test
	adminUsername = "admin"
	adminPassword = "test-password"
	os.Exit(m.Run())
}

// serve runs one request through the real router, without starting a server.
func serve(mux *http.ServeMux, method, path, body string) *httptest.ResponseRecorder {
	return serveWithAuth(mux, method, path, body, "")
}

// serveAsAdmin is serve plus the Authorization header that patients routes now need.
func serveAsAdmin(mux *http.ServeMux, method, path, body string) *httptest.ResponseRecorder {
	return serveWithAuth(mux, method, path, body, "Bearer "+adminToken())
}

// adminToken is a token made with the test password, valid for an hour.
func adminToken() string {
	return makeToken(time.Now().Add(time.Hour))
}

func serveWithAuth(mux *http.ServeMux, method, path, body, authorization string) *httptest.ResponseRecorder {
	var reader io.Reader
	if body != "" {
		reader = strings.NewReader(body)
	}
	req := httptest.NewRequest(method, path, reader)
	if authorization != "" {
		req.Header.Set("Authorization", authorization)
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func decodeBody(t *testing.T, rec *httptest.ResponseRecorder, target any) {
	t.Helper()
	if err := json.NewDecoder(rec.Body).Decode(target); err != nil {
		t.Fatalf("decoding response body %q: %v", rec.Body.String(), err)
	}
}

func TestHealth(t *testing.T) {
	rec := serve(newMux(), http.MethodGet, "/api/health", "")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var body map[string]string
	decodeBody(t, rec, &body)
	if body["status"] != "ok" {
		t.Errorf(`body = %v, want {"status":"ok"}`, body)
	}
}

func TestCORSPreflight(t *testing.T) {
	allowedOrigin = "*"

	req := httptest.NewRequest(http.MethodOptions, "/api/patients/1", nil)
	req.Header.Set("Origin", "http://localhost:5173")
	rec := httptest.NewRecorder()
	corsMiddleware(newMux()).ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Errorf("status = %d, want 204", rec.Code)
	}
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "*" {
		t.Errorf("Access-Control-Allow-Origin = %q, want *", got)
	}
	if got := rec.Header().Get("Access-Control-Allow-Methods"); !strings.Contains(got, "PATCH") {
		t.Errorf("Access-Control-Allow-Methods = %q, want it to contain PATCH", got)
	}
	if got := rec.Header().Get("Access-Control-Allow-Headers"); got != "Content-Type, Authorization" {
		t.Errorf("Access-Control-Allow-Headers = %q, want Content-Type, Authorization", got)
	}
}

func TestCreatePatientInvalidBody(t *testing.T) {
	rec := serveAsAdmin(newMux(), http.MethodPost, "/api/patients", `{
		"name": "",
		"gender": "Male",
		"ward": "ICU",
		"department": "Cardiology",
		"doctor": "Dr. Anil Sharma",
		"admissionDate": "2026-12-10"
	}`)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
	var body struct {
		Error  string            `json:"error"`
		Fields map[string]string `json:"fields"`
	}
	decodeBody(t, rec, &body)

	if body.Error != "Please fix the highlighted fields" {
		t.Errorf("error = %q, want the validation message", body.Error)
	}
	if body.Fields["name"] != "Name is required" {
		t.Errorf("fields.name = %q, want Name is required", body.Fields["name"])
	}
	if body.Fields["age"] != "Age is required" {
		t.Errorf("fields.age = %q, want Age is required", body.Fields["age"])
	}
}

func TestCreatePatientMalformedJSON(t *testing.T) {
	rec := serveAsAdmin(newMux(), http.MethodPost, "/api/patients", `{"name": "Rahul"`)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
	var body map[string]string
	decodeBody(t, rec, &body)
	if body["error"] != "Request body must be valid JSON" {
		t.Errorf("error = %q, want Request body must be valid JSON", body["error"])
	}
}

func TestNonNumericIDIsBadRequest(t *testing.T) {
	mux := newMux()
	validBody := `{
		"name": "Rahul Kumar",
		"age": 30,
		"gender": "Male",
		"ward": "ICU",
		"department": "Cardiology",
		"doctor": "Dr. Anil Sharma",
		"admissionDate": "2026-12-10"
	}`

	for _, method := range []string{http.MethodPut, http.MethodDelete} {
		rec := serveAsAdmin(mux, method, "/api/patients/abc", validBody)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("%s /api/patients/abc: status = %d, want 400", method, rec.Code)
		}
	}

	rec := serveAsAdmin(mux, http.MethodPatch, "/api/patients/abc/discharge", "")
	if rec.Code != http.StatusBadRequest {
		t.Errorf("PATCH /api/patients/abc/discharge: status = %d, want 400", rec.Code)
	}
}

// TestIntegrationCRUD talks to the real D1 database, so it only runs when the
// developer sets D1_ACCOUNT_ID, D1_DATABASE_ID and D1_API_TOKEN. Otherwise it is
// skipped and `go test ./...` stays fast. Its rows are named "Testpatient..." and removed at the end.
func TestIntegrationCRUD(t *testing.T) {
	if err := configureD1(os.Getenv); err != nil {
		t.Skip("set D1_ACCOUNT_ID, D1_DATABASE_ID and D1_API_TOKEN to run the database integration test")
	}
	ctx := context.Background()
	if err := createTable(ctx); err != nil {
		t.Fatalf("creating table: %v", err)
	}

	// Start clean in case an earlier run stopped halfway.
	if _, err := d1Query(ctx, `DELETE FROM patients WHERE name LIKE 'Testpatient%'`); err != nil {
		t.Fatalf("cleaning old test rows: %v", err)
	}

	mux := newMux()

	// Create.
	rec := serveAsAdmin(mux, http.MethodPost, "/api/patients", `{
		"name": "Testpatient",
		"age": 44,
		"gender": "Male",
		"ward": "ICU",
		"department": "Neurology",
		"doctor": "Dr. Ravi Iyer",
		"admissionDate": "2026-12-10"
	}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: status = %d, body = %s", rec.Code, rec.Body)
	}
	var created Patient
	decodeBody(t, rec, &created)
	if created.ID == 0 {
		t.Fatal("create: id was not set")
	}
	if created.Status != "Admitted" {
		t.Errorf("create: status = %q, want Admitted", created.Status)
	}
	if created.AdmissionDate != "2026-12-10" {
		t.Errorf("create: admissionDate = %q, want 2026-12-10", created.AdmissionDate)
	}
	t.Cleanup(func() { d1Query(ctx, `DELETE FROM patients WHERE id = ?1`, created.ID) })

	// Create a second patient admitted later, to check the newest-first order.
	rec = serveAsAdmin(mux, http.MethodPost, "/api/patients", `{
		"name": "Testpatienttwo",
		"age": 27,
		"gender": "Female",
		"ward": "ICU",
		"department": "Neurology",
		"doctor": "Dr. Ravi Iyer",
		"admissionDate": "2026-12-12"
	}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create second: status = %d, body = %s", rec.Code, rec.Body)
	}
	var newer Patient
	decodeBody(t, rec, &newer)
	t.Cleanup(func() { d1Query(ctx, `DELETE FROM patients WHERE id = ?1`, newer.ID) })

	// List with every filter.
	query := url.Values{
		"search":     {"testpat"},
		"ward":       {"ICU"},
		"department": {"Neurology"},
		"doctor":     {"Dr. Ravi Iyer"},
	}
	rec = serveAsAdmin(mux, http.MethodGet, "/api/patients?"+query.Encode(), "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list: status = %d, body = %s", rec.Code, rec.Body)
	}
	var found []Patient
	decodeBody(t, rec, &found)
	if len(found) != 2 {
		t.Fatalf("list with filters: got %d patients, want 2", len(found))
	}

	// Without filters the newest admission comes first.
	rec = serveAsAdmin(mux, http.MethodGet, "/api/patients", "")
	var all []Patient
	decodeBody(t, rec, &all)
	first, second := -1, -1
	for i, p := range all {
		switch p.ID {
		case created.ID:
			first = i
		case newer.ID:
			second = i
		}
	}
	if first == -1 || second == -1 {
		t.Fatalf("list all: did not find both test patients (got %d rows)", len(all))
	}
	if second > first {
		t.Errorf("list all: newest admission should come first")
	}

	// Update.
	rec = serveAsAdmin(mux, http.MethodPut, "/api/patients/"+idString(created.ID), `{
		"name": "Testpatient renamed",
		"age": 45,
		"gender": "Male",
		"ward": "ICU",
		"department": "Neurology",
		"doctor": "Dr. Ravi Iyer",
		"admissionDate": "2026-12-11",
		"status": "Admitted"
	}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("update: status = %d, body = %s", rec.Code, rec.Body)
	}
	var updated Patient
	decodeBody(t, rec, &updated)
	if updated.Name != "Testpatient renamed" || *updated.Age != 45 {
		t.Errorf("update: got name %q, age %d", updated.Name, *updated.Age)
	}
	if updated.AdmissionDate != "2026-12-11" {
		t.Errorf("update: admissionDate = %q, want 2026-12-11", updated.AdmissionDate)
	}

	// Discharge.
	rec = serveAsAdmin(mux, http.MethodPatch, "/api/patients/"+idString(created.ID)+"/discharge", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("discharge: status = %d, body = %s", rec.Code, rec.Body)
	}
	var discharged Patient
	decodeBody(t, rec, &discharged)
	if discharged.Status != "Discharged" {
		t.Errorf("discharge: status = %q, want Discharged", discharged.Status)
	}

	// Unknown ids answer 404.
	missing := "/api/patients/2000000000"
	for _, tc := range []struct{ method, path string }{
		{http.MethodPut, missing},
		{http.MethodPatch, missing + "/discharge"},
		{http.MethodDelete, missing},
	} {
		rec = serveAsAdmin(mux, tc.method, tc.path, `{
			"name": "Rahul Kumar",
			"age": 30,
			"gender": "Male",
			"ward": "ICU",
			"department": "Cardiology",
			"doctor": "Dr. Anil Sharma",
			"admissionDate": "2026-12-10"
		}`)
		if rec.Code != http.StatusNotFound {
			t.Errorf("%s %s: status = %d, want 404", tc.method, tc.path, rec.Code)
		}
		var body map[string]string
		decodeBody(t, rec, &body)
		if body["error"] != "Patient not found" {
			t.Errorf("%s %s: error = %q, want Patient not found", tc.method, tc.path, body["error"])
		}
	}

	// Delete, then delete again.
	rec = serveAsAdmin(mux, http.MethodDelete, "/api/patients/"+idString(created.ID), "")
	if rec.Code != http.StatusNoContent {
		t.Fatalf("delete: status = %d, want 204", rec.Code)
	}
	rec = serveAsAdmin(mux, http.MethodDelete, "/api/patients/"+idString(created.ID), "")
	if rec.Code != http.StatusNotFound {
		t.Errorf("delete twice: status = %d, want 404", rec.Code)
	}
}

func idString(id int) string {
	return strconv.Itoa(id)
}
