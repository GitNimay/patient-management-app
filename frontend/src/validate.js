// The lists and the validation rules from the shared spec.
// The backend checks exactly the same things, with the same messages.

export const GENDERS = ['Male', 'Female', 'Other'];

export const WARDS = ['General Ward', 'ICU', 'Maternity Ward', 'Pediatric Ward', 'Surgical Ward'];

export const DEPARTMENTS = [
  'Cardiology',
  'General Medicine',
  'Neurology',
  'Orthopedics',
  'Pediatrics',
];

export const DOCTORS = [
  'Dr. Anil Sharma',
  'Dr. Priya Mehta',
  'Dr. Ravi Iyer',
  'Dr. Sara Khan',
  'Dr. Neha Rao',
];

export const STATUSES = ['Admitted', 'Discharged'];

// Letters, single spaces between words, nothing else.
const NAME_PATTERN = /^\p{L}+( \p{L}+)*$/u;

// Today as "YYYY-MM-DD", using the browser's local date.
export function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function isValidDateText(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  // Catches dates like 2026-02-31, which Date quietly rolls over to March.
  return (
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  );
}

// Returns { fieldName: message } for every field that is wrong.
// An empty object means the form is valid.
export function validatePatient(form) {
  const errors = {};

  const name = (form.name || '').trim();
  if (name === '') {
    errors.name = 'Name is required';
  } else if (name.length > 100) {
    errors.name = 'Name must be 100 characters or fewer';
  } else if (!NAME_PATTERN.test(name)) {
    errors.name = 'Name can contain letters and spaces only';
  }

  const age = String(form.age === undefined || form.age === null ? '' : form.age).trim();
  if (age === '') {
    errors.age = 'Age is required';
  } else {
    const ageNumber = Number(age);
    if (!/^\d+$/.test(age) || ageNumber < 0 || ageNumber > 120) {
      errors.age = 'Age must be a whole number between 0 and 120';
    }
  }

  if (!GENDERS.includes(form.gender)) errors.gender = 'Select a valid gender';
  if (!WARDS.includes(form.ward)) errors.ward = 'Select a valid ward';
  if (!DEPARTMENTS.includes(form.department)) errors.department = 'Select a valid department';
  if (!DOCTORS.includes(form.doctor)) errors.doctor = 'Select a valid doctor';

  const admissionDate = (form.admissionDate || '').trim();
  if (admissionDate === '') {
    errors.admissionDate = 'Admission date is required';
  } else if (!isValidDateText(admissionDate)) {
    errors.admissionDate = 'Admission date must be a valid date';
  } else if (admissionDate > todayISO()) {
    // Both strings are "YYYY-MM-DD", so comparing them as text compares the dates.
    errors.admissionDate = 'Admission date cannot be in the future';
  }

  // An empty status means Admitted, so only a wrong value is an error.
  if (form.status && !STATUSES.includes(form.status)) {
    errors.status = 'Status must be Admitted or Discharged';
  }

  return errors;
}
