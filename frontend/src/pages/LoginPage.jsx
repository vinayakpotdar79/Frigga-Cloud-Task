import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage } from '../api/client.js';
import { DEMO_ACCOUNT } from '../config.js';
import AuthShell from '../components/AuthShell.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/projects" replace />;

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const signIn = async (credentials) => {
    setError('');
    setSubmitting(true);
    try {
      await login(credentials);
      navigate('/projects');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    signIn(form);
  };

  return (
    <AuthShell>
      <div className="auth-panel">
        {DEMO_ACCOUNT.enabled && (
          <div className="demo-box">
            <div className="demo-title">Just looking? Use the demo account</div>
            <dl className="demo-creds">
              <dt>Email</dt>
              <dd>{DEMO_ACCOUNT.email}</dd>
              <dt>Password</dt>
              <dd>{DEMO_ACCOUNT.password}</dd>
            </dl>
            <button
              type="button"
              className="btn btn-accent"
              disabled={submitting}
              onClick={() => signIn({ email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password })}
            >
              Open the demo dashboard
            </button>
          </div>
        )}

        <form onSubmit={onSubmit} className="form-stack">
          <h2 className="auth-title">Log in</h2>
          <ErrorMessage message={error} />
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" value={form.email} onChange={onChange} />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            value={form.password}
            onChange={onChange}
          />
          <button className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Logging in...' : 'Log in'}
          </button>
          <p className="auth-switch">
            New here? <Link to="/register">Create an account</Link>
          </p>
        </form>
      </div>
    </AuthShell>
  );
}
