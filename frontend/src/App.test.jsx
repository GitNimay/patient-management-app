import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';

const patients = [
  {
    id: 1,
    name: 'Ravi Kumar',
    age: 45,
    gender: 'Male',
    ward: 'ICU',
    department: 'Cardiology',
    doctor: 'Dr. Anil Sharma',
    admissionDate: '2026-12-12',
    status: 'Admitted',
  },
  {
    id: 2,
    name: 'Meera Nair',
    age: 32,
    gender: 'Female',
    ward: 'Maternity Ward',
    department: 'General Medicine',
    doctor: 'Dr. Priya Mehta',
    admissionDate: '2026-12-10',
    status: 'Discharged',
  },
];

// A fake Response with only the properties api.js reads.
function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

let fetchMock;

beforeEach(() => {
  // The app only shows the patient list when a token is stored.
  localStorage.setItem('token', 'test-token');

  fetchMock = vi.fn((url, options = {}) => {
    if (options.method === 'DELETE') return Promise.resolve(jsonResponse(null, 204));
    if (options.method === 'PATCH') {
      return Promise.resolve(jsonResponse({ ...patients[0], status: 'Discharged' }));
    }
    return Promise.resolve(jsonResponse(patients));
  });

  global.fetch = fetchMock;
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete global.fetch;
});

// Every call the app made with this HTTP method.
function callsWithMethod(method) {
  return fetchMock.mock.calls.filter(([, options]) => options && options.method === method);
}

function lastUrl() {
  const calls = fetchMock.mock.calls;
  return calls[calls.length - 1][0];
}

// Opens the "Add patient" dialog and returns it.
async function openAddForm(user) {
  await user.click(screen.getByRole('button', { name: 'Add patient' }));
  return screen.getByRole('dialog');
}

// Fills the form with values that pass the browser validation.
async function fillForm(user, dialog) {
  await user.type(within(dialog).getByLabelText('Name'), 'Ravi Kumar');
  await user.type(within(dialog).getByLabelText('Age'), '45');
  await user.selectOptions(within(dialog).getByLabelText('Gender'), 'Male');
  await user.selectOptions(within(dialog).getByLabelText('Ward'), 'ICU');
  await user.selectOptions(within(dialog).getByLabelText('Department'), 'Cardiology');
  await user.selectOptions(within(dialog).getByLabelText('Doctor'), 'Dr. Anil Sharma');
}

describe('App', () => {
  it('shows the patients it gets from the API', async () => {
    render(<App />);

    expect(await screen.findAllByText('Ravi Kumar')).not.toHaveLength(0);
    expect(screen.getAllByText('Meera Nair')).not.toHaveLength(0);
    expect(screen.getByText('2 patients')).toBeInTheDocument();
    expect(lastUrl()).toContain('/api/patients');
    // The stored token is sent on every patients call.
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer test-token');
  });

  it('shows the login screen when there is no token', () => {
    localStorage.removeItem('token');
    render(<App />);

    expect(screen.getByText('Admin sign in')).toBeInTheDocument();
    expect(screen.queryByText('Ravi Kumar')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the search text as a query param', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findAllByText('Ravi Kumar');

    await user.type(screen.getByLabelText('Search patients'), 'Ravi');

    await waitFor(() => {
      expect(lastUrl()).toContain('search=Ravi');
    });
  });

  it('sends the ward filter as a query param', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findAllByText('Ravi Kumar');

    await user.selectOptions(screen.getByLabelText('Ward'), 'ICU');

    await waitFor(() => {
      expect(lastUrl()).toContain('ward=ICU');
    });
  });

  it('does not create a patient from an empty form', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findAllByText('Ravi Kumar');

    const dialog = await openAddForm(user);
    await user.click(within(dialog).getByRole('button', { name: 'Add patient' }));

    expect(within(dialog).getByText('Name is required')).toBeInTheDocument();
    expect(within(dialog).getByText('Age is required')).toBeInTheDocument();
    expect(callsWithMethod('POST')).toHaveLength(0);
  });

  it('deletes only after the confirmation is accepted', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findAllByText('Ravi Kumar');

    await user.click(screen.getAllByLabelText('Delete Ravi Kumar')[0]);
    expect(screen.getByText('Delete Ravi Kumar?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Delete Ravi Kumar?')).not.toBeInTheDocument();
    expect(callsWithMethod('DELETE')).toHaveLength(0);

    await user.click(screen.getAllByLabelText('Delete Ravi Kumar')[0]);
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(callsWithMethod('DELETE')).toHaveLength(1);
    });
    expect(callsWithMethod('DELETE')[0][0]).toContain('/api/patients/1');
  });

  it('sends a PATCH when a patient is marked discharged', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findAllByText('Ravi Kumar');

    await user.click(screen.getAllByLabelText('Mark Ravi Kumar discharged')[0]);

    await waitFor(() => {
      expect(callsWithMethod('PATCH')).toHaveLength(1);
    });
    expect(callsWithMethod('PATCH')[0][0]).toContain('/api/patients/1/discharge');
  });

  it('shows a backend field error under the matching input', async () => {
    fetchMock.mockImplementation((url, options = {}) => {
      if (options.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            {
              error: 'Please fix the highlighted fields',
              fields: { name: 'Name can contain letters and spaces only' },
            },
            400,
          ),
        );
      }

      return Promise.resolve(jsonResponse(patients));
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findAllByText('Ravi Kumar');

    const dialog = await openAddForm(user);
    await fillForm(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Add patient' }));

    expect(
      await within(dialog).findByText('Name can contain letters and spaces only'),
    ).toBeInTheDocument();

    const nameInput = within(dialog).getByLabelText('Name');
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput).toHaveAttribute('aria-describedby', 'patient-name-error');
    expect(callsWithMethod('POST')).toHaveLength(1);
  });
});
