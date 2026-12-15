import { describe, expect, it } from 'vitest';
import { validatePatient, todayISO } from './validate.js';

// A form that passes every rule. Each test changes only the field it cares about.
function validForm(overrides = {}) {
  return {
    name: 'Ravi Kumar',
    age: '45',
    gender: 'Male',
    ward: 'ICU',
    department: 'Cardiology',
    doctor: 'Dr. Anil Sharma',
    admissionDate: todayISO(),
    status: 'Admitted',
    ...overrides,
  };
}

// Tomorrow in the browser's local date, written as YYYY-MM-DD.
function tomorrowISO() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

describe('validatePatient', () => {
  it('accepts a complete, correct form', () => {
    expect(validatePatient(validForm())).toEqual({});
  });

  describe('name', () => {
    it('is required', () => {
      expect(validatePatient(validForm({ name: '' })).name).toBe('Name is required');
      expect(validatePatient(validForm({ name: '   ' })).name).toBe('Name is required');
    });

    it('allows letters and single spaces', () => {
      expect(validatePatient(validForm({ name: 'Ravi Kumar' })).name).toBeUndefined();
      expect(validatePatient(validForm({ name: '  Ravi Kumar  ' })).name).toBeUndefined();
    });

    it('rejects digits, symbols and double spaces', () => {
      const message = 'Name can contain letters and spaces only';
      expect(validatePatient(validForm({ name: 'Ravi1' })).name).toBe(message);
      expect(validatePatient(validForm({ name: 'Ravi-Kumar' })).name).toBe(message);
      expect(validatePatient(validForm({ name: 'Ravi  Kumar' })).name).toBe(message);
      expect(validatePatient(validForm({ name: 'Ravi!' })).name).toBe(message);
    });

    it('allows 100 characters and rejects 101', () => {
      expect(validatePatient(validForm({ name: 'a'.repeat(100) })).name).toBeUndefined();
      expect(validatePatient(validForm({ name: 'a'.repeat(101) })).name).toBe(
        'Name must be 100 characters or fewer',
      );
    });
  });

  describe('age', () => {
    it('is required', () => {
      expect(validatePatient(validForm({ age: '' })).age).toBe('Age is required');
    });

    it('accepts the boundaries 0 and 120', () => {
      expect(validatePatient(validForm({ age: '0' })).age).toBeUndefined();
      expect(validatePatient(validForm({ age: '120' })).age).toBeUndefined();
    });

    it('rejects -1, 121, 12.5 and text', () => {
      const message = 'Age must be a whole number between 0 and 120';
      expect(validatePatient(validForm({ age: '-1' })).age).toBe(message);
      expect(validatePatient(validForm({ age: '121' })).age).toBe(message);
      expect(validatePatient(validForm({ age: '12.5' })).age).toBe(message);
      expect(validatePatient(validForm({ age: 'abc' })).age).toBe(message);
    });
  });

  describe('selects', () => {
    it('accepts every value from the lists', () => {
      expect(validatePatient(validForm({ gender: 'Other' })).gender).toBeUndefined();
      expect(validatePatient(validForm({ ward: 'Pediatric Ward' })).ward).toBeUndefined();
      expect(validatePatient(validForm({ department: 'Pediatrics' })).department).toBeUndefined();
      expect(validatePatient(validForm({ doctor: 'Dr. Neha Rao' })).doctor).toBeUndefined();
    });

    it('rejects empty or unknown values', () => {
      expect(validatePatient(validForm({ gender: '' })).gender).toBe('Select a valid gender');
      expect(validatePatient(validForm({ gender: 'Robot' })).gender).toBe('Select a valid gender');
      expect(validatePatient(validForm({ ward: '' })).ward).toBe('Select a valid ward');
      expect(validatePatient(validForm({ department: 'Dentistry' })).department).toBe(
        'Select a valid department',
      );
      expect(validatePatient(validForm({ doctor: 'Dr. Who' })).doctor).toBe('Select a valid doctor');
    });
  });

  describe('admission date', () => {
    it('is required', () => {
      expect(validatePatient(validForm({ admissionDate: '' })).admissionDate).toBe(
        'Admission date is required',
      );
    });

    it('must be a real calendar date', () => {
      expect(validatePatient(validForm({ admissionDate: '2026-02-31' })).admissionDate).toBe(
        'Admission date must be a valid date',
      );
      expect(validatePatient(validForm({ admissionDate: '12-12-2026' })).admissionDate).toBe(
        'Admission date must be a valid date',
      );
    });

    it('accepts today and past dates', () => {
      expect(validatePatient(validForm({ admissionDate: todayISO() })).admissionDate).toBeUndefined();
      expect(validatePatient(validForm({ admissionDate: '2020-01-01' })).admissionDate).toBeUndefined();
    });

    it('rejects tomorrow', () => {
      expect(validatePatient(validForm({ admissionDate: tomorrowISO() })).admissionDate).toBe(
        'Admission date cannot be in the future',
      );
    });
  });

  describe('status', () => {
    it('accepts Admitted, Discharged and an empty value', () => {
      expect(validatePatient(validForm({ status: 'Admitted' })).status).toBeUndefined();
      expect(validatePatient(validForm({ status: 'Discharged' })).status).toBeUndefined();
      expect(validatePatient(validForm({ status: '' })).status).toBeUndefined();
    });

    it('rejects anything else', () => {
      expect(validatePatient(validForm({ status: 'Waiting' })).status).toBe(
        'Status must be Admitted or Discharged',
      );
    });
  });
});
