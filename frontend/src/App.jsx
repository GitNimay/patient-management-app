import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPlus,
  faMagnifyingGlass,
  faPen,
  faTrash,
  faArrowRightFromBracket,
  faDoorOpen,
  faEllipsisVertical,
} from '@fortawesome/free-solid-svg-icons';
import SpinLoader from './components/SpinLoader.jsx';
import { getToken, logout, listPatients, deletePatient, dischargePatient } from './lib/api.js';
import { WARDS, DEPARTMENTS, DOCTORS } from './lib/validate.js';
import Login from './components/Login.jsx';
import PatientForm from './components/PatientForm.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function StatusBadge({ status }) {
  return <span className={status === 'Admitted' ? 'badge' : 'badge badge-outline'}>{status}</span>;
}

function RowActions({ patient, isDischarging, onEdit, onDischarge, onDelete }) {
  const menuRef = useRef(null);
  const menuId = `row-menu-${patient.id}`;

  function placeMenu(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const below = rect.bottom + 140 < clientHeight;
    Object.assign(menuRef.current.style, {
      right: `${clientWidth - rect.right}px`,
      top: below ? `${rect.bottom + 4}px` : 'auto',
      bottom: below ? 'auto' : `${clientHeight - rect.top + 4}px`,
    });
  }

  return (
    <>
      <button
        type="button"
        className="icon-button"
        popoverTarget={menuId}
        onClick={placeMenu}
        aria-label={`Actions for ${patient.name}`}
        aria-busy={isDischarging}
        title="Actions"
      >
        {isDischarging ? <SpinLoader size="xs" label="" /> : <FontAwesomeIcon icon={faEllipsisVertical} />}
      </button>
      <div className="row-menu" id={menuId} ref={menuRef} popover="auto">
        <button
          type="button"
          className="row-menu-item"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          onClick={() => onEdit(patient)}
          aria-label={`Edit ${patient.name}`}
        >
          <FontAwesomeIcon icon={faPen} />
          Edit
        </button>
        {patient.status === 'Admitted' && (
          <button
            type="button"
            className="row-menu-item row-menu-item-discharge"
            popoverTarget={menuId}
            popoverTargetAction="hide"
            onClick={() => onDischarge(patient)}
            disabled={isDischarging}
            aria-busy={isDischarging}
            aria-label={`Mark ${patient.name} discharged`}
          >
            {isDischarging ? <SpinLoader size="xs" label="" /> : <FontAwesomeIcon icon={faDoorOpen} />}
            Mark as discharged
          </button>
        )}
        <button
          type="button"
          className="row-menu-item row-menu-item-destructive"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          onClick={() => onDelete(patient)}
          aria-label={`Delete ${patient.name}`}
        >
          <FontAwesomeIcon icon={faTrash} />
          Delete
        </button>
      </div>
    </>
  );
}

function PatientTable({ patients, dischargingId, onEdit, onDischarge, onDelete }) {
  return (
    <div className="table-card">
      <table className="patients-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Ward</th>
            <th scope="col">Department</th>
            <th scope="col">Doctor</th>
            <th scope="col">Admitted</th>
            <th scope="col">Status</th>
            <th scope="col" className="actions-cell">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {patients.map((patient) => (
            <tr key={patient.id}>
              <td>
                <span className="patient-name">{patient.name}</span>
                <span className="patient-meta">
                  {patient.gender}, <span className="numeric">{patient.age}</span>
                </span>
              </td>
              <td>{patient.ward}</td>
              <td>{patient.department}</td>
              <td>{patient.doctor}</td>
              <td className="numeric">{formatDate(patient.admissionDate)}</td>
              <td>
                <StatusBadge status={patient.status} />
              </td>
              <td className="actions-cell">
                <RowActions
                  patient={patient}
                  isDischarging={dischargingId === patient.id}
                  onEdit={onEdit}
                  onDischarge={onDischarge}
                  onDelete={onDelete}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PatientList({ patients, dischargingId, onEdit, onDischarge, onDelete }) {
  return (
    <ul className="patients-list">
      {patients.map((patient) => (
        <li className="patient-row" key={patient.id}>
          <div className="patient-row-main">
            <div className="patient-row-top">
              <span className="patient-name">{patient.name}</span>
              <span className="patient-meta">
                {patient.gender}, <span className="numeric">{patient.age}</span>
              </span>
              <StatusBadge status={patient.status} />
            </div>
            <p className="patient-row-line">
              {patient.ward} &middot; {patient.department}
            </p>
            <p className="patient-row-line">
              {patient.doctor} &middot;{' '}
              <span className="numeric">{formatDate(patient.admissionDate)}</span>
            </p>
          </div>
          <div className="patient-row-actions">
            <RowActions
              patient={patient}
              isDischarging={dischargingId === patient.id}
              onEdit={onEdit}
              onDischarge={onDischarge}
              onDelete={onDelete}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function App() {
  const [loggedIn, setLoggedIn] = useState(Boolean(getToken()));

  if (!loggedIn) {
    return <Login onLogin={() => setLoggedIn(true)} />;
  }

  return <PatientsPage />;
}

function PatientsPage() {
  const [patients, setPatients] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [search, setSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [ward, setWard] = useState('');
  const [department, setDepartment] = useState('');
  const [doctor, setDoctor] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [dischargingId, setDischargingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;

    setLoadState('loading');
    listPatients({ search: searchTerm, ward, department, doctor })
      .then((rows) => {
        if (cancelled) return;
        setPatients(rows);
        setLoadState('ready');
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(error.message);
        setLoadState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [searchTerm, ward, department, doctor, reloadKey]);

  const hasFilters = search.trim() !== '' || ward !== '' || department !== '' || doctor !== '';

  function reload() {
    setReloadKey((key) => key + 1);
  }

  function clearFilters() {
    setSearch('');
    setSearchTerm('');
    setWard('');
    setDepartment('');
    setDoctor('');
  }

  function openAddForm() {
    setEditingPatient(null);
    setIsFormOpen(true);
  }

  function openEditForm(patient) {
    setEditingPatient(patient);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingPatient(null);
  }

  function handleSaved() {
    closeForm();
    reload();
  }

  async function handleDischarge(patient) {
    setActionError('');
    setDischargingId(patient.id);
    try {
      await dischargePatient(patient.id);
      setPatients((rows) =>
        rows.map((row) => (row.id === patient.id ? { ...row, status: 'Discharged' } : row)),
      );
    } catch (error) {
      setActionError(error.message);
    } finally {
      setDischargingId(null);
    }
  }

  async function handleDelete() {
    setActionError('');
    setIsDeleting(true);
    try {
      await deletePatient(deleteTarget.id);
      setPatients((rows) => rows.filter((row) => row.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (error) {
      setActionError(error.message);
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  }

  const isUpdating = loadState === 'loading' && patients.length > 0;
  const errorMessage = loadState === 'error' ? loadError : actionError;

  function handleErrorButton() {
    if (loadState === 'error') {
      setLoadError('');
      reload();
    } else {
      setActionError('');
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-heading">
          <h1 className="app-title">
            <img src="/logo.svg" alt="" className="brand-logo" />
            Ward Register
          </h1>
          <p className="count">
            {patients.length > 0 || loadState === 'ready'
              ? `${patients.length} ${patients.length === 1 ? 'patient' : 'patients'}`
              : ''}
            {isUpdating ? (
              <SpinLoader size="xs" label="Updating list" />
            ) : (
              <span className="spinner-slot" />
            )}
            {hasFilters && (
              <button type="button" className="link-button" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={logout}
            title="Log out"
            aria-label="Log out"
          >
            <FontAwesomeIcon icon={faArrowRightFromBracket} />
            <span className="hide-on-phone">Log out</span>
          </button>
          <button type="button" className="button button-primary" onClick={openAddForm}>
            <FontAwesomeIcon icon={faPlus} />
            Add patient
          </button>
        </div>
      </header>

      <div className="toolbar">
        <label className="visually-hidden" htmlFor="search">
          Search patients
        </label>
        <div className="search-field">
          <FontAwesomeIcon icon={faMagnifyingGlass} className="search-icon" />
          <input
            id="search"
            type="search"
            className="input search-input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name"
          />
        </div>

        <label className="visually-hidden" htmlFor="ward-filter">
          Ward
        </label>
        <select
          id="ward-filter"
          className="select"
          value={ward}
          onChange={(event) => setWard(event.target.value)}
        >
          <option value="">All wards</option>
          {WARDS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        <label className="visually-hidden" htmlFor="department-filter">
          Department
        </label>
        <select
          id="department-filter"
          className="select"
          value={department}
          onChange={(event) => setDepartment(event.target.value)}
        >
          <option value="">All departments</option>
          {DEPARTMENTS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        <label className="visually-hidden" htmlFor="doctor-filter">
          Doctor
        </label>
        <select
          id="doctor-filter"
          className="select"
          value={doctor}
          onChange={(event) => setDoctor(event.target.value)}
        >
          <option value="">All doctors</option>
          {DOCTORS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

      </div>

      {errorMessage && (
        <div className="banner" role="alert">
          <p>{errorMessage}</p>
          <button type="button" className="button button-ghost" onClick={handleErrorButton}>
            {loadState === 'error' ? 'Retry' : 'Dismiss'}
          </button>
        </div>
      )}

      {loadState === 'loading' && patients.length === 0 && (
        <div className="loading-state">
          <SpinLoader size="md" label="Loading patients" />
        </div>
      )}

      {loadState === 'ready' && patients.length === 0 && (
        <div className="empty-state">
          <p>{hasFilters ? 'No matches' : 'No patients yet'}</p>
          {hasFilters ? (
            <button type="button" className="button button-secondary" onClick={clearFilters}>
              Clear filters
            </button>
          ) : (
            <button type="button" className="button button-primary" onClick={openAddForm}>
              <FontAwesomeIcon icon={faPlus} />
              Add patient
            </button>
          )}
        </div>
      )}

      {loadState !== 'error' && patients.length > 0 && (
        <div className={isUpdating ? 'results is-updating' : 'results'}>
          <PatientTable
            patients={patients}
            dischargingId={dischargingId}
            onEdit={openEditForm}
            onDischarge={handleDischarge}
            onDelete={setDeleteTarget}
          />
          <PatientList
            patients={patients}
            dischargingId={dischargingId}
            onEdit={openEditForm}
            onDischarge={handleDischarge}
            onDelete={setDeleteTarget}
          />
        </div>
      )}

      {isFormOpen && (
        <PatientForm patient={editingPatient} onClose={closeForm} onSaved={handleSaved} />
      )}

      {deleteTarget && (
        <ConfirmDialog
          name={deleteTarget.name}
          isDeleting={isDeleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}
