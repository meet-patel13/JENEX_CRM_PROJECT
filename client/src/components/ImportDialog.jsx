import React, { useState } from 'react';
import { X, Upload } from 'lucide-react';
import { modules } from '../../../shared/modules.js';
import { api, saveCsv } from '../services/api.js';
export default function ImportDialog({ module, onClose, onDone }) {
  const [file, setFile] = useState(null),
    [rows, setRows] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState(null);
  async function preview(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      setRows((await api(`/records/${module}/import/preview`, { method: 'POST', body })).rows);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function commit() {
    setBusy(true);
    setError('');
    try {
      const r = await api(`/records/${module}/import/commit`, {
        method: 'POST',
        body: { rows: rows.map((r) => r.data) },
      });
      setResult(r);
      onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <section className="modal" role="dialog" aria-modal="true" aria-label="Import records">
        <header className="modal-header">
          <div>
            <span className="eyebrow">Preview before saving</span>
            <h2>Import {modules[module].label.toLowerCase()}</h2>
          </div>
          <button className="icon-button" aria-label="Close import" onClick={onClose}>
            <X />
          </button>
        </header>
        <p>
          Use CSV or XLSX, up to 1,000 rows. Existing records are never overwritten. Products
          default to Inactive until availability is confirmed.
        </p>
        <button
          className="button secondary small"
          onClick={() =>
            saveCsv(`${module}-template.csv`, [modules[module].fields.map((f) => f.label)])
          }
        >
          Download column template
        </button>
        <form onSubmit={preview} className="import-controls">
          <input
            type="file"
            accept=".csv,.xlsx"
            required
            onChange={(e) => {
              setFile(e.target.files[0]);
              setRows(null);
              setResult(null);
            }}
          />
          <button className="button" disabled={busy || !file}>
            <Upload size={16} />
            Preview file
          </button>
        </form>
        {error && <div className="error">{error}</div>}
        {rows && (
          <>
            <p>
              {rows.length} rows · {rows.filter((r) => r.errors.length).length} need attention
            </p>
            <div className="table-scroll import-preview">
              <table>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Name</th>
                    <th>Country / Category</th>
                    <th>Validation</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.row}>
                      <td>{r.row}</td>
                      <td>{r.data.name}</td>
                      <td>{r.data.country || r.data.category}</td>
                      <td className={r.errors.length ? 'text-danger' : 'text-success'}>
                        {r.errors.join('; ') || 'Ready to import'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!result && (
              <button
                className="button"
                disabled={busy || !rows.length || rows.some((r) => r.errors.length)}
                onClick={commit}
              >
                {busy ? 'Importing…' : `Save ${rows.length} records`}
              </button>
            )}
          </>
        )}
        {result && (
          <div className={result.error ? 'error' : 'success'}>
            {result.created.length} records saved. {result.error || 'Import complete.'}
          </div>
        )}
      </section>
    </div>
  );
}
