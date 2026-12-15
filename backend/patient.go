package main

import (
	"regexp"
	"strings"
	"time"
)

// Option lists from SPEC.md. The frontend uses the same lists in its dropdowns.
var (
	Genders     = []string{"Male", "Female", "Other"}
	Wards       = []string{"General Ward", "ICU", "Maternity Ward", "Pediatric Ward", "Surgical Ward"}
	Departments = []string{"Cardiology", "General Medicine", "Neurology", "Orthopedics", "Pediatrics"}
	Doctors     = []string{"Dr. Anil Sharma", "Dr. Priya Mehta", "Dr. Ravi Iyer", "Dr. Sara Khan", "Dr. Neha Rao"}
	Statuses    = []string{"Admitted", "Discharged"}
)

// A name is letters, separated by single spaces: "Rahul Kumar" is fine, "Rahul  Kumar" is not.
var namePattern = regexp.MustCompile(`^\p{L}+( \p{L}+)*$`)

// Patient is one row of the patients table, using the JSON keys from SPEC.md.
type Patient struct {
	ID            int    `json:"id"`
	Name          string `json:"name"`
	Age           *int   `json:"age"` // pointer so a missing age arrives as nil and we can say "Age is required"
	Gender        string `json:"gender"`
	Ward          string `json:"ward"`
	Department    string `json:"department"`
	Doctor        string `json:"doctor"`
	AdmissionDate string `json:"admissionDate"` // always YYYY-MM-DD
	Status        string `json:"status"`
}

// Validate checks a patient and returns one message per bad field, keyed by JSON field name.
// It returns nil when the patient is valid. It also cleans up the patient:
// name is trimmed and an empty status becomes "Admitted".
// today is passed in so tests can pretend what day it is.
func (p *Patient) Validate(today time.Time) map[string]string {
	fields := map[string]string{}

	p.Name = strings.TrimSpace(p.Name)
	switch {
	case p.Name == "":
		fields["name"] = "Name is required"
	case len([]rune(p.Name)) > 100:
		fields["name"] = "Name must be 100 characters or fewer"
	case !namePattern.MatchString(p.Name):
		fields["name"] = "Name can contain letters and spaces only"
	}

	if p.Age == nil {
		fields["age"] = "Age is required"
	} else if *p.Age < 0 || *p.Age > 120 {
		fields["age"] = "Age must be a whole number between 0 and 120"
	}

	if !contains(Genders, p.Gender) {
		fields["gender"] = "Select a valid gender"
	}
	if !contains(Wards, p.Ward) {
		fields["ward"] = "Select a valid ward"
	}
	if !contains(Departments, p.Department) {
		fields["department"] = "Select a valid department"
	}
	if !contains(Doctors, p.Doctor) {
		fields["doctor"] = "Select a valid doctor"
	}

	p.AdmissionDate = strings.TrimSpace(p.AdmissionDate)
	switch {
	case p.AdmissionDate == "":
		fields["admissionDate"] = "Admission date is required"
	default:
		date, err := time.Parse("2006-01-02", p.AdmissionDate)
		if err != nil {
			fields["admissionDate"] = "Admission date must be a valid date"
		} else if date.After(todayDate(today)) {
			fields["admissionDate"] = "Admission date cannot be in the future"
		}
	}

	p.Status = strings.TrimSpace(p.Status)
	if p.Status == "" {
		p.Status = "Admitted"
	} else if !contains(Statuses, p.Status) {
		fields["status"] = "Status must be Admitted or Discharged"
	}

	if len(fields) == 0 {
		return nil
	}
	return fields
}

// todayDate drops the time part of today so it can be compared with a parsed date.
func todayDate(today time.Time) time.Time {
	return time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.UTC)
}

func contains(list []string, value string) bool {
	for _, item := range list {
		if item == value {
			return true
		}
	}
	return false
}
