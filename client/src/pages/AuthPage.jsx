import React, { useState } from 'react';
import { ShieldCheck, Globe2, Building2 } from 'lucide-react';
import { api, setCsrf } from '../services/api.js';
export default function AuthPage({ setup, onAuthenticated }) {
  const [data, setData] = useState({
      name: '',
      email: '',
      password: '',
      companyName: 'Jenex Global Private Limited',
    }),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api(`/auth/${setup ? 'setup' : 'login'}`, {
        method: 'POST',
        body: data,
      });
      setCsrf(result.csrf);
      onAuthenticated(result.user);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <div className="brand">
          <span className="brand-icon">
            <Globe2 />
          </span>
          <div>
            JENEX<span>GLOBAL PRIVATE LIMITED</span>
          </div>
        </div>
        <div>
          <span className="eyebrow">From first conversation to final delivery</span>
          <h1>
            Good business.
            <br />
            Connected.
          </h1>
          <p>One workspace for your buyers, team and every opportunity ahead.</p>
          <div className="auth-feature">
            <Building2 size={20} />
            Built for domestic and international trade
          </div>
        </div>
        <small>Ahmedabad, India · India & UAE</small>
      </section>
      <section className="auth-panel">
        <form onSubmit={submit}>
          <div className="auth-badge">
            <ShieldCheck size={24} />
          </div>
          <span className="eyebrow">JENEX BUSINESS WORKSPACE</span>
          <h2>{setup ? 'Set up your workspace' : 'Welcome back'}</h2>
          <p className="muted">
            {setup
              ? 'Create your administrator account to get started. Your business database starts empty.'
              : 'Sign in to manage your business day.'}
          </p>
          {setup && (
            <>
              <label>
                Your name
                <input
                  autoFocus
                  required
                  value={data.name}
                  onChange={(e) => setData({ ...data, name: e.target.value })}
                />
              </label>
              <label>
                Company name
                <input
                  required
                  value={data.companyName}
                  onChange={(e) => setData({ ...data, companyName: e.target.value })}
                />
              </label>
            </>
          )}
          <label>
            Email address
            <input
              autoFocus={!setup}
              type="email"
              autoComplete="username"
              required
              value={data.email}
              onChange={(e) => setData({ ...data, email: e.target.value })}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={setup ? 'new-password' : 'current-password'}
              minLength={setup ? 6 : undefined}
              maxLength={128}
              required
              value={data.password}
              onChange={(e) => setData({ ...data, password: e.target.value })}
            />
          </label>
          {setup && (
            <small className="muted">
              Use at least 6 characters. Keep this password in a safe place.
            </small>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button className="button auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : setup ? 'Create administrator account' : 'Sign in'}
          </button>
          <p className="auth-footer">
            <ShieldCheck size={15} /> Secure sessions · MongoDB data storage
          </p>
        </form>
      </section>
    </main>
  );
}
