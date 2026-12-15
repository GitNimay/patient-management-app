const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/$/, '');

const TOKEN_KEY = 'token';

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  window.location.reload();
}

async function request(path, options = {}) {
  const { isLogin = false, ...fetchOptions } = options;

  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;

  try {
    response = await fetch(`${BASE_URL}${path}`, { ...fetchOptions, headers });
  } catch {
    throw new Error('Cannot reach the server');
  }

  if (response.status === 204) return null;

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (response.status === 401 && !isLogin) {
    logout();
  }

  if (!response.ok) {
    const error = new Error((body && body.error) || 'Something went wrong, please try again');
    error.fields = (body && body.fields) || {};
    throw error;
  }

  return body;
}

export async function login(username, password) {
  const body = await request('/api/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
    isLogin: true,
  });

  return body.token;
}

export function listPatients(filters = {}) {
  const params = new URLSearchParams();

  if (filters.search) params.set('search', filters.search);
  if (filters.ward) params.set('ward', filters.ward);
  if (filters.department) params.set('department', filters.department);
  if (filters.doctor) params.set('doctor', filters.doctor);

  const query = params.toString();
  return request(`/api/patients${query ? `?${query}` : ''}`);
}

export function createPatient(patient) {
  return request('/api/patients', {
    method: 'POST',
    body: JSON.stringify(patient),
  });
}

export function updatePatient(id, patient) {
  return request(`/api/patients/${id}`, {
    method: 'PUT',
    body: JSON.stringify(patient),
  });
}

export function dischargePatient(id) {
  return request(`/api/patients/${id}/discharge`, { method: 'PATCH' });
}

export function deletePatient(id) {
  return request(`/api/patients/${id}`, { method: 'DELETE' });
}
