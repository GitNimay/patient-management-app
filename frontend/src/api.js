// Every call to the API lives here, so the components never touch fetch directly.

const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/$/, '');

const TOKEN_KEY = 'token';

// The token lives in localStorage, so a page reload keeps the user logged in.
export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

// Logging out is just forgetting the token and reloading the page,
// which takes the app back to the login screen.
export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  window.location.reload();
}

// Sends one request and turns an error response into an Error we can show in the UI.
async function request(path, options = {}) {
  // The login call is the only one that has no token and must not log out on 401.
  const { isLogin = false, ...fetchOptions } = options;

  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;

  try {
    response = await fetch(`${BASE_URL}${path}`, { ...fetchOptions, headers });
  } catch {
    // fetch only fails like this when the server cannot be reached at all.
    throw new Error('Cannot reach the server');
  }

  // DELETE answers with 204 and no body.
  if (response.status === 204) return null;

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  // A 401 on a patients call means the token is missing, forged or expired:
  // forget it, and the reload shows the login screen again.
  if (response.status === 401 && !isLogin) {
    logout();
  }

  if (!response.ok) {
    const error = new Error((body && body.error) || 'Something went wrong, please try again');
    // The backend sends { error, fields } for validation problems.
    // PatientForm shows "fields" under the matching inputs.
    error.fields = (body && body.fields) || {};
    throw error;
  }

  return body;
}

// Sends the username and password and gives back the token on success.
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
