import { useState } from 'react';
import { login, saveToken } from './api.js';

// The login screen. It asks for a username and password,
// and tells App when the login worked.
export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    // The browser could check this for us, but we want our own messages.
    const foundErrors = {};
    if (username.trim() === '') foundErrors.username = 'Username is required';
    if (password === '') foundErrors.password = 'Password is required';

    setErrors(foundErrors);
    setLoginError('');
    if (Object.keys(foundErrors).length > 0) return;

    setIsLoggingIn(true);
    try {
      const token = await login(username.trim(), password);
      saveToken(token);
      onLogin();
    } catch (error) {
      // For a wrong password the server says "Wrong username or password".
      setLoginError(error.message);
    } finally {
      setIsLoggingIn(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-panel">
        <h1 className="login-title">Ward Register</h1>
        <p className="login-subtitle">Admin sign in</p>

        {/* A real form, so the Enter key submits it. */}
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label className="field-label" htmlFor="login-username">
              Username
            </label>
            <input
              id="login-username"
              type="text"
              className="input"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? 'login-username-error' : undefined}
              autoFocus
            />
            {errors.username && (
              <p className="field-error" id="login-username-error">
                {errors.username}
              </p>
            )}
          </div>

          <div className="form-field">
            <label className="field-label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className="input"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
            />
            {errors.password && (
              <p className="field-error" id="login-password-error">
                {errors.password}
              </p>
            )}
          </div>

          {loginError && (
            <p className="field-error" role="alert">
              {loginError}
            </p>
          )}

          <button type="submit" className="button button-primary login-submit" disabled={isLoggingIn}>
            {isLoggingIn ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      </div>
    </div>
  );
}
