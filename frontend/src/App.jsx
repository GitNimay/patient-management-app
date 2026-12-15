import { useEffect, useState } from 'react';
import { Plus, Search, Pencil, LogOut, Trash2 } from 'lucide-react';
import { getToken, logout, listPatients, deletePatient, dischargePatient } from './api.js';
import { WARDS, DEPARTMENTS, DOCTORS } from './validate.js';
import Login from './Login.jsx';
import PatientForm from './PatientForm.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-12-12" -> "12 Dec 2026".
// We read the three parts ourselves so the date never shifts by a timezone.
function formatDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function StatusPill({ status }) {
  const admitted = status === 'Admitted';

  return (
    <span className={`status ${admitted ? 'status-admitted' : 'status-discharged'}`}>
      <span className="status-dot" aria-hidden="true" />
      {status}
    </span>
  );
}

function RowActions({ patient, onEdit, onDischarge, onDelete }) {
  return (
    <div className="actions">
      <button
        type="button"
        className="icon-button"
        onClick={() => onEdit(patient)}
        aria-label={`Edit ${patient.name}`}
        title="Edit"
      >
        <Pencil size={16} aria-hidden="true" />
      </button>

      {patient.status === 'Admitted' && (
        <button
          type="button"
          className="icon-button"
          onClick={() => onDischarge(patient)}
          aria-label={`Mark ${patient.name} discharged`}
          title="Mark discharged"
        >
          <LogOut size={16} aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        className="icon-button icon-button-danger"
        onClick={() => onDelete(patient)}
        aria-label={`Delete ${patient.name}`}
        title="Delete"
      >
        <Trash2 size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function PatientTable({ patients, onEdit, onDischarge, onDelete }) {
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
            <th scope="col">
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
                <StatusPill status={patient.status} />
              </td>
              <td className="actions-cell">
                <RowActions
                  patient={patient}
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

function PatientList({ patients, onEdit, onDischarge, onDelete }) {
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
              <StatusPill status={patient.status} />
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

// App only decides which screen to show: the login screen or the patient list.
export default function App() {
  const [loggedIn, setLoggedIn] = useState(Boolean(getToken()));

  if (!loggedIn) {
    return <Login onLogin={() => setLoggedIn(true)} />;
  }

  return <PatientsPage />;
}

function PatientsPage() {
  const [patients, setPatients] = useState([]);
  const [loadState, setLoadState] = useState('loading'); // loading | ready | error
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

  // Wait until typing pauses, so we do not fetch on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Load the list again whenever the search, a filter or the reload key changes.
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
    try {
      await dischargePatient(patient.id);
      reload();
    } catch (error) {
      setActionError(error.message);
    }
  }

  async function handleDelete() {
    setActionError('');
    setIsDeleting(true);
    try {
      await deletePatient(deleteTarget.id);
      setDeleteTarget(null);
      reload();
    } catch (error) {
      setActionError(error.message);
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  }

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
          <h1 className="app-title">Ward Register</h1>
          {loadState === 'ready' && (
            <p className="count">
              {patients.length} {patients.length === 1 ? 'patient' : 'patients'}
            </p>
          )}
        </div>
        <button type="button" className="button button-quiet" onClick={logout}>
          Log out
        </button>
        <button type="button" className="button button-primary" onClick={openAddForm}>
          <Plus size={16} aria-hidden="true" />
          Add patient
        </button>
      </header>

      <div className="toolbar">
        <label className="visually-hidden" htmlFor="search">
          Search patients
        </label>
        <div className="search-field">
          <Search size={16} className="search-icon" aria-hidden="true" />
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

        {hasFilters && (
          <button type="button" className="button button-quiet" onClick={clearFilters}>
            Clear
          </button>
        )}
      </div>

      {errorMessage && (
        <div className="banner" role="alert">
          <p>{errorMessage}</p>
          <button type="button" className="button button-quiet" onClick={handleErrorButton}>
            {loadState === 'error' ? 'Retry' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* "Loading…" only on the first load; later reloads keep the old list on screen. */}
      {loadState === 'loading' && patients.length === 0 && <p className="status-line">Loading…</p>}

      {loadState === 'ready' && patients.length === 0 && (
        <div className="empty-state">
          <p>{hasFilters ? 'No matches' : 'No patients yet'}</p>
          {hasFilters ? (
            <button type="button" className="button button-secondary" onClick={clearFilters}>
              Clear filters
            </button>
          ) : (
            <button type="button" className="button button-primary" onClick={openAddForm}>
              <Plus size={16} aria-hidden="true" />
              Add patient
            </button>
          )}
        </div>
      )}

      {/* Both views are on the page; the CSS shows the table on wide screens
          and the stacked list on phones. */}
      {loadState !== 'error' && patients.length > 0 && (
        <>
          <PatientTable
            patients={patients}
            onEdit={openEditForm}
            onDischarge={handleDischarge}
            onDelete={setDeleteTarget}
          />
          <PatientList
            patients={patients}
            onEdit={openEditForm}
            onDischarge={handleDischarge}
            onDelete={setDeleteTarget}
          />
        </>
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
