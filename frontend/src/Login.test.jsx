import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Login from './Login.jsx';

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
  localStorage.clear();
  fetchMock = vi.fn(() => Promise.resolve(jsonResponse({ token: 'test-token' })));
  global.fetch = fetchMock;
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete global.fetch;
});

async function fillAndSubmit(user, username, password) {
  if (username) await user.type(screen.getByLabelText('Username'), username);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('Login', () => {
  it('shows both required messages and sends no request on an empty form', async () => {
    const user = userEvent.setup();
    render(<Login onLogin={() => {}} />);

    await fillAndSubmit(user, '', '');

    expect(screen.getByText('Username is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    const usernameInput = screen.getByLabelText('Username');
    expect(usernameInput).toHaveAttribute('aria-invalid', 'true');
    expect(usernameInput).toHaveAttribute('aria-describedby', 'login-username-error');

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveAttribute('aria-invalid', 'true');
    expect(passwordInput).toHaveAttribute('aria-describedby', 'login-password-error');
  });

  it('shows the server message when the password is wrong', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'Wrong username or password' }, 401));
    const onLogin = vi.fn();
    const user = userEvent.setup();
    render(<Login onLogin={onLogin} />);

    await fillAndSubmit(user, 'admin', 'wrong');

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password');
    expect(localStorage.getItem('token')).toBeNull();
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('saves the token and calls onLogin when the login works', async () => {
    const onLogin = vi.fn();
    const user = userEvent.setup();
    render(<Login onLogin={onLogin} />);

    await fillAndSubmit(user, 'admin', 'secret');

    await waitFor(() => expect(onLogin).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem('token')).toBe('test-token');

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/login');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ username: 'admin', password: 'secret' });
  });
});
