package main

import (
	"reflect"
	"strings"
	"testing"
	"time"
)

// A fixed "today" so the date rules are the same on any day the tests run.
var testToday = time.Date(2026, 12, 15, 10, 0, 0, 0, time.UTC)

func validPatient() Patient {
	return Patient{
		Name:          "Rahul Kumar",
		Age:           intPtr(30),
		Gender:        "Male",
		Ward:          "ICU",
		Department:    "Cardiology",
		Doctor:        "Dr. Anil Sharma",
		AdmissionDate: "2026-12-10",
		Status:        "Admitted",
	}
}

func intPtr(n int) *int {
	return &n
}

func TestValidate(t *testing.T) {
	longName := strings.Repeat("a", 101)

	tests := []struct {
		name    string
		patient Patient
		want    map[string]string // nil means the patient should be valid
	}{
		{
			name:    "valid patient",
			patient: validPatient(),
			want:    nil,
		},
		{
			name: "name empty",
			patient: func() Patient {
				p := validPatient()
				p.Name = ""
				return p
			}(),
			want: map[string]string{"name": "Name is required"},
		},
		{
			name: "name only spaces",
			patient: func() Patient {
				p := validPatient()
				p.Name = "   "
				return p
			}(),
			want: map[string]string{"name": "Name is required"},
		},
		{
			name: "name with digits",
			patient: func() Patient {
				p := validPatient()
				p.Name = "Rahul2"
				return p
			}(),
			want: map[string]string{"name": "Name can contain letters and spaces only"},
		},
		{
			name: "name with symbols",
			patient: func() Patient {
				p := validPatient()
				p.Name = "Rahul@Kumar"
				return p
			}(),
			want: map[string]string{"name": "Name can contain letters and spaces only"},
		},
		{
			name: "name with double space",
			patient: func() Patient {
				p := validPatient()
				p.Name = "Rahul  Kumar"
				return p
			}(),
			want: map[string]string{"name": "Name can contain letters and spaces only"},
		},
		{
			name: "name too long",
			patient: func() Patient {
				p := validPatient()
				p.Name = longName
				return p
			}(),
			want: map[string]string{"name": "Name must be 100 characters or fewer"},
		},
		{
			name: "name with single spaces and extra spaces around trimmed",
			patient: func() Patient {
				p := validPatient()
				p.Name = "  Rahul Kumar  "
				return p
			}(),
			want: nil,
		},
		{
			name: "name with accented letters",
			patient: func() Patient {
				p := validPatient()
				p.Name = "José García"
				return p
			}(),
			want: nil,
		},
		{
			name: "age missing",
			patient: func() Patient {
				p := validPatient()
				p.Age = nil
				return p
			}(),
			want: map[string]string{"age": "Age is required"},
		},
		{
			name: "age below range",
			patient: func() Patient {
				p := validPatient()
				p.Age = intPtr(-1)
				return p
			}(),
			want: map[string]string{"age": "Age must be a whole number between 0 and 120"},
		},
		{
			name: "age 0 is allowed",
			patient: func() Patient {
				p := validPatient()
				p.Age = intPtr(0)
				return p
			}(),
			want: nil,
		},
		{
			name: "age 120 is allowed",
			patient: func() Patient {
				p := validPatient()
				p.Age = intPtr(120)
				return p
			}(),
			want: nil,
		},
		{
			name: "age above range",
			patient: func() Patient {
				p := validPatient()
				p.Age = intPtr(121)
				return p
			}(),
			want: map[string]string{"age": "Age must be a whole number between 0 and 120"},
		},
		{
			name: "gender empty",
			patient: func() Patient {
				p := validPatient()
				p.Gender = ""
				return p
			}(),
			want: map[string]string{"gender": "Select a valid gender"},
		},
		{
			name: "gender not in list",
			patient: func() Patient {
				p := validPatient()
				p.Gender = "male"
				return p
			}(),
			want: map[string]string{"gender": "Select a valid gender"},
		},
		{
			name: "ward empty",
			patient: func() Patient {
				p := validPatient()
				p.Ward = ""
				return p
			}(),
			want: map[string]string{"ward": "Select a valid ward"},
		},
		{
			name: "ward not in list",
			patient: func() Patient {
				p := validPatient()
				p.Ward = "Isolation Ward"
				return p
			}(),
			want: map[string]string{"ward": "Select a valid ward"},
		},
		{
			name: "department empty",
			patient: func() Patient {
				p := validPatient()
				p.Department = ""
				return p
			}(),
			want: map[string]string{"department": "Select a valid department"},
		},
		{
			name: "department not in list",
			patient: func() Patient {
				p := validPatient()
				p.Department = "Dermatology"
				return p
			}(),
			want: map[string]string{"department": "Select a valid department"},
		},
		{
			name: "doctor empty",
			patient: func() Patient {
				p := validPatient()
				p.Doctor = ""
				return p
			}(),
			want: map[string]string{"doctor": "Select a valid doctor"},
		},
		{
			name: "doctor not in list",
			patient: func() Patient {
				p := validPatient()
				p.Doctor = "Dr. Stranger"
				return p
			}(),
			want: map[string]string{"doctor": "Select a valid doctor"},
		},
		{
			name: "date empty",
			patient: func() Patient {
				p := validPatient()
				p.AdmissionDate = ""
				return p
			}(),
			want: map[string]string{"admissionDate": "Admission date is required"},
		},
		{
			name: "date in the wrong format",
			patient: func() Patient {
				p := validPatient()
				p.AdmissionDate = "15-12-2026"
				return p
			}(),
			want: map[string]string{"admissionDate": "Admission date must be a valid date"},
		},
		{
			name: "date impossible",
			patient: func() Patient {
				p := validPatient()
				p.AdmissionDate = "2026-02-30"
				return p
			}(),
			want: map[string]string{"admissionDate": "Admission date must be a valid date"},
		},
		{
			name: "date today is allowed",
			patient: func() Patient {
				p := validPatient()
				p.AdmissionDate = "2026-12-15"
				return p
			}(),
			want: nil,
		},
		{
			name: "date in the past is allowed",
			patient: func() Patient {
				p := validPatient()
				p.AdmissionDate = "2026-01-01"
				return p
			}(),
			want: nil,
		},
		{
			name: "date tomorrow is rejected",
			patient: func() Patient {
				p := validPatient()
				p.AdmissionDate = "2026-12-16"
				return p
			}(),
			want: map[string]string{"admissionDate": "Admission date cannot be in the future"},
		},
		{
			name: "status not in list",
			patient: func() Patient {
				p := validPatient()
				p.Status = "Waiting"
				return p
			}(),
			want: map[string]string{"status": "Status must be Admitted or Discharged"},
		},
		{
			name: "status empty defaults to Admitted",
			patient: func() Patient {
				p := validPatient()
				p.Status = ""
				return p
			}(),
			want: nil,
		},
		{
			name: "several fields wrong at once",
			patient: func() Patient {
				p := validPatient()
				p.Name = ""
				p.Age = nil
				p.Ward = ""
				return p
			}(),
			want: map[string]string{
				"name": "Name is required",
				"age":  "Age is required",
				"ward": "Select a valid ward",
			},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := tc.patient.Validate(testToday)
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("Validate() = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestValidateDefaultsStatus(t *testing.T) {
	p := validPatient()
	p.Status = ""

	if fields := p.Validate(testToday); fields != nil {
		t.Fatalf("Validate() returned errors: %v", fields)
	}
	if p.Status != "Admitted" {
		t.Errorf("Status = %q, want %q", p.Status, "Admitted")
	}
}

func TestValidateTrimsName(t *testing.T) {
	p := validPatient()
	p.Name = "  Rahul Kumar  "

	if fields := p.Validate(testToday); fields != nil {
		t.Fatalf("Validate() returned errors: %v", fields)
	}
	if p.Name != "Rahul Kumar" {
		t.Errorf("Name = %q, want %q", p.Name, "Rahul Kumar")
	}
}
