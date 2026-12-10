import React, { useEffect, useState } from 'react';
import { Plus, Download, Save, X, ShieldCheck } from 'lucide-react';
import { modules } from '../../../shared/modules.js';
import { api, saveCsv } from '../services/api.js';
import { Badge } from './RecordsPage.jsx';
export function Reports() {
  const [data, setData] = useState(null),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [error, setError] = useState(''),
    [users, setUsers] = useState({});
  async function load() {
    setError('');
    try {
      setData(await api(`/reports?from=${from}&to=${to}`));
      const list = await api('/users');
      setUsers(Object.fromEntries(list.map((u) => [u._id, u.name])));
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  const label = (title, row) =>
    title === 'Employee Activity' ? users[row.label] || 'Unassigned' : row.label;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">INSIGHTS FROM YOUR RECORDS</span>
          <h1>Business reports</h1>
          <p>Understand your pipeline, sales and follow-up performance.</p>
        </div>
        <button
          className="button secondary"
          disabled={!data}
          onClick={() =>
            saveCsv('jenex-reports.csv', [
              ['Report', 'Group', 'Count / Value'],
              ...Object.entries(data).flatMap(([title, rows]) =>
                rows.map((r) => [title, label(title, r), r.count ?? r.value]),
              ),
            ])
          }
        >
          <Download size={17} />
          Export all reports
        </button>
      </div>
      <div className="panel report-filter">
        <label>
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button className="button" onClick={load}>
          Apply dates
        </button>
      </div>
      {error && <div className="error">{error}</div>}
      {!data ? (
        <div className="loading">Loading reports…</div>
      ) : (
        <div className="reports-grid">
          {Object.entries(data).map(([title, rows]) => (
            <section className="panel" key={title}>
              <div className="panel-heading">
                <h2>{title}</h2>
                <button
                  className="icon-button"
                  aria-label={`Export ${title}`}
                  onClick={() =>
                    saveCsv(`${title}.csv`, [
                      ['Group', 'Count / Value'],
                      ...rows.map((r) => [label(title, r), r.count ?? r.value]),
                    ])
                  }
                >
                  <Download size={17} />
                </button>
              </div>
              {rows.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Group</th>
                        <th>Count / Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={i}>
                          <td>{label(title, r)}</td>
                          <td>{(r.count ?? r.value).toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty compact">
                  <p>No records for this period.</p>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
export function Users({ notify }) {
  const [users, setUsers] = useState([]),
    [editing, setEditing] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const load = () =>
    api('/users')
      .then(setUsers)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/users${editing._id ? `/${editing._id}` : ''}`, {
        method: editing._id ? 'PUT' : 'POST',
        body: editing,
      });
      setEditing(null);
      notify('User saved.');
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">PEOPLE & PERMISSIONS</span>
          <h1>User management</h1>
          <p>Give each team member the access they need.</p>
        </div>
        <button
          className="button"
          onClick={() =>
            setEditing({
              name: '',
              email: '',
              password: '',
              role: 'Employee',
              active: true,
              permissions: [],
            })
          }
        >
          <Plus size={17} />
          Add user
        </button>
      </div>
      {error && !editing && <div className="error">{error}</div>}
      <section className="panel table-scroll">
        <table>
          <thead>
            <tr>
              <th>Team member</th>
              <th>Role</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id}>
                <td>
                  <strong>{u.name}</strong>
                  <small>{u.email}</small>
                </td>
                <td>{u.role}</td>
                <td>
                  <Badge>{u.active ? 'Active' : 'Inactive'}</Badge>
                </td>
                <td>
                  <button
                    className="button secondary small"
                    onClick={() => {
                      setError('');
                      setEditing({ ...u, password: '' });
                    }}
                  >
                    Manage access
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {editing && (
        <div className="modal-backdrop">
          <section
            className="modal narrow"
            role="dialog"
            aria-modal="true"
            aria-label="Manage user"
          >
            <header className="modal-header">
              <h2>{editing._id ? 'Manage user' : 'Add user'}</h2>
              <button className="icon-button" aria-label="Close" onClick={() => setEditing(null)}>
                <X />
              </button>
            </header>
            <form onSubmit={save}>
              <div className="form-grid">
                {[
                  ['name', 'Name', 'text'],
                  ['email', 'Email', 'email'],
                  ['password', editing._id ? 'New password (optional)' : 'Password', 'password'],
                ].map(([key, label, type]) => (
                  <label className="full" key={key}>
                    {label}
                    <input
                      type={type}
                      required={key !== 'password' || !editing._id}
                      minLength={key === 'password' ? 6 : undefined}
                      value={editing[key]}
                      onChange={(e) => setEditing({ ...editing, [key]: e.target.value })}
                    />
                  </label>
                ))}
                <label>
                  Role
                  <select
                    value={editing.role}
                    onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                  >
                    {['Administrator', 'Manager', 'Employee'].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  />
                  Active account
                </label>
                {editing.role === 'Employee' && (
                  <div className="full">
                    <strong>Allowed modules</strong>
                    <p className="muted">
                      Leave all unchecked to allow all business modules. Employees see only assigned
                      records, their own records, and records linked to assigned buyers and orders.
                      Products are read-only.
                    </p>
                    <div className="permission-grid">
                      {Object.entries(modules).map(([key, m]) => (
                        <label className="check-label" key={key}>
                          <input
                            type="checkbox"
                            checked={editing.permissions.includes(key)}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                permissions: e.target.checked
                                  ? [...editing.permissions, key]
                                  : editing.permissions.filter((p) => p !== key),
                              })
                            }
                          />
                          {m.label}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {error && <div className="error">{error}</div>}
              <footer className="modal-footer">
                <button className="button" disabled={busy}>
                  <Save size={17} />
                  {busy ? 'Saving…' : 'Save user'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
export function Settings({ user, notify }) {
  const [data, setData] = useState({}),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/settings')
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      setData(await api('/settings', { method: 'PUT', body: data }));
      notify('Company settings saved.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR WORKSPACE</span>
          <h1>Company settings</h1>
          <p>Company details appear on your quotation PDFs.</p>
        </div>
      </div>
      <section className="panel settings-panel">
        <form onSubmit={save}>
          <div className="form-grid">
            {[
              ['name', 'Company name'],
              ['email', 'Business email'],
              ['phone', 'Phone'],
              ['website', 'Website'],
              ['city', 'City / region'],
              ['taxNumber', 'GST / tax number'],
              ['address', 'Full address'],
              ['quotationFooter', 'Quotation footer'],
            ].map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  required={key === 'name'}
                  disabled={user.role !== 'Administrator'}
                  value={data[key] || ''}
                  onChange={(e) => setData({ ...data, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          {error && <div className="error">{error}</div>}
          {user.role === 'Administrator' && (
            <div className="modal-footer">
              <button className="button" disabled={busy}>
                <Save size={17} />
                {busy ? 'Saving…' : 'Save settings'}
              </button>
            </div>
          )}
        </form>
      </section>
      {user.role === 'Administrator' && (
        <section className="panel backup-panel">
          <ShieldCheck />
          <div>
            <h2>Business data export</h2>
            <p>
              Download company settings and business records as JSON. For a complete backup, also
              back up MongoDB and the uploads folder. See README.md.
            </p>
          </div>
          <a className="button secondary" href="/api/backup">
            <Download size={17} />
            Export business data
          </a>
        </section>
      )}
      <section className="panel detail-body">
        <h2>Integrations</h2>
        <p>
          Business data is stored in MongoDB. Follow-up reminders appear in the app. Email and
          WhatsApp messages are recorded as activities; automatic delivery is not configured.
        </p>
      </section>
    </>
  );
}
