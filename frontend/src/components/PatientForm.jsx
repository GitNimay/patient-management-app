import { useEffect, useRef, useState } from 'react';
import {
  validatePatient,
  todayISO,
  GENDERS,
  WARDS,
  DEPARTMENTS,
  DOCTORS,
  STATUSES,
} from '../lib/validate.js';
import { createPatient, updatePatient } from '../lib/api.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import SpinLoader from './SpinLoader.jsx';

function emptyForm() {
  return {
    name: '',
    age: '',
    gender: '',
    ward: '',
    department: '',
    doctor: '',
    admissionDate: todayISO(),
    status: 'Admitted',
  };
}

function formFromPatient(patient) {
  if (!patient) return emptyForm();

  return {
    name: patient.name,
    age: String(patient.age),
    gender: patient.gender,
    ward: patient.ward,
    department: patient.department,
    doctor: patient.doctor,
    admissionDate: patient.admissionDate,
    status: patient.status,
  };
}

function Field({ label, htmlFor, error, wide, children }) {
  return (
    <div className={wide ? 'form-field field-wide' : 'form-field'}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error && (
        <p className="field-error" id={`${htmlFor}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

export default function PatientForm({ patient, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const [form, setForm] = useState(() => formFromPatient(patient));
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isEditing = Boolean(patient);
  const maxDate = todayISO();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({ ...previous, [name]: value }));

    setErrors((previous) => {
      if (!previous[name]) return previous;
      const next = { ...previous };
      delete next[name];
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const foundErrors = validatePatient(form);
    setErrors(foundErrors);
    setSaveError('');
    if (Object.keys(foundErrors).length > 0) return;

    const payload = {
      name: form.name.trim(),
      age: Number(form.age),
      gender: form.gender,
      ward: form.ward,
      department: form.department,
      doctor: form.doctor,
      admissionDate: form.admissionDate,
      status: form.status,
    };

    setIsSaving(true);
    try {
      if (isEditing) {
        await updatePatient(patient.id, payload);
      } else {
        await createPatient(payload);
      }
      onSaved();
    } catch (error) {
      setErrors(error.fields || {});
      setSaveError(error.message);
    } finally {
      setIsSaving(false);
    }
  }

  const hasFieldErrors = Object.keys(errors).length > 0;

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="patient-form-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog-card">
          <div className="dialog-header">
            <h2 className="dialog-title" id="patient-form-title">
              {isEditing ? 'Edit patient' : 'Add patient'}
            </h2>
            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              disabled={isSaving}
              aria-label="Close"
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div>

          <div className="dialog-body">
            {saveError && !hasFieldErrors && (
              <p className="field-error form-error" role="alert">
                {saveError}
              </p>
            )}

            <div className="form-grid">
              <Field label="Name" htmlFor="patient-name" error={errors.name} wide>
                <input
                  id="patient-name"
                  name="name"
                  type="text"
                  className="input"
                  value={form.name}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'patient-name-error' : undefined}
                  autoFocus
                />
              </Field>

              <Field label="Age" htmlFor="patient-age" error={errors.age}>
                <input
                  id="patient-age"
                  name="age"
                  type="number"
                  min="0"
                  max="120"
                  step="1"
                  className="input numeric"
                  value={form.age}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.age)}
                  aria-describedby={errors.age ? 'patient-age-error' : undefined}
                />
              </Field>

              <Field label="Gender" htmlFor="patient-gender" error={errors.gender}>
                <select
                  id="patient-gender"
                  name="gender"
                  className="select"
                  value={form.gender}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.gender)}
                  aria-describedby={errors.gender ? 'patient-gender-error' : undefined}
                >
                  <option value="">Select</option>
                  {GENDERS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Ward" htmlFor="patient-ward" error={errors.ward}>
                <select
                  id="patient-ward"
                  name="ward"
                  className="select"
                  value={form.ward}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.ward)}
                  aria-describedby={errors.ward ? 'patient-ward-error' : undefined}
                >
                  <option value="">Select</option>
                  {WARDS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Department" htmlFor="patient-department" error={errors.department}>
                <select
                  id="patient-department"
                  name="department"
                  className="select"
                  value={form.department}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.department)}
                  aria-describedby={errors.department ? 'patient-department-error' : undefined}
                >
                  <option value="">Select</option>
                  {DEPARTMENTS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Doctor" htmlFor="patient-doctor" error={errors.doctor}>
                <select
                  id="patient-doctor"
                  name="doctor"
                  className="select"
                  value={form.doctor}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.doctor)}
                  aria-describedby={errors.doctor ? 'patient-doctor-error' : undefined}
                >
                  <option value="">Select</option>
                  {DOCTORS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Admission date" htmlFor="patient-date" error={errors.admissionDate}>
                <input
                  id="patient-date"
                  name="admissionDate"
                  type="date"
                  className="input numeric"
                  value={form.admissionDate}
                  onChange={handleChange}
                  max={maxDate}
                  aria-invalid={Boolean(errors.admissionDate)}
                  aria-describedby={errors.admissionDate ? 'patient-date-error' : undefined}
                />
              </Field>

              {isEditing && (
                <Field label="Status" htmlFor="patient-status" error={errors.status}>
                  <select
                    id="patient-status"
                    name="status"
                    className="select"
                    value={form.status}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.status)}
                    aria-describedby={errors.status ? 'patient-status-error' : undefined}
                  >
                    {STATUSES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
          </div>
        </div>

        <div className="dialog-footer">
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={isSaving}
            aria-busy={isSaving}
          >
            {isSaving && <SpinLoader size="xs" label="" />}
            {isEditing ? 'Save' : 'Add patient'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
