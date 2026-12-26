import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Upload,
  FolderOpen,
  Archive,
  RefreshCw,
  FileText,
  Pencil,
  PackageCheck,
} from 'lucide-react';
import {
  modules,
  productSuggestions,
  sourceLabel,
  normalizeBusinessData,
  fieldVisible,
} from '../../../shared/modules.js';
import { api, money, today } from '../services/api.js';
import RecordForm from '../components/RecordForm.jsx';
import ImportDialog from '../components/ImportDialog.jsx';

export function Badge({ children }) {
  return (
    <span
      className={`badge ${['Active', 'Available', 'Accepted', 'Approved', 'Completed', 'Paid', 'Confirmed', 'Delivered', 'Passed'].includes(children) ? 'green' : ['Overdue', 'Rejected', 'Lost', 'Urgent', 'Failed'].includes(children) ? 'red' : ['Pending', 'Draft', 'New', 'New Lead', 'Under Review', 'Normal'].includes(children) ? 'amber' : 'blue'}`}
    >
      {children || '—'}
    </span>
  );
}
export default function RecordsPage({ user, notify }) {
  const { module } = useParams(),
    config = modules[module],
    location = useLocation();
  const [records, setRecords] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [status, setStatus] = useState(''),
    [country, setCountry] = useState(''),
    [priority, setPriority] = useState(''),
    [employee, setEmployee] = useState(''),
    [employees, setEmployees] = useState([]),
    [category, setCategory] = useState(''),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [archived, setArchived] = useState(false),
    [form, setForm] = useState(null),
    [importing, setImporting] = useState(false);
  const navigate = useNavigate();
  async function load() {
    setLoading(true);
    setError('');
    try {
      setRecords(await api(`/records/${module}?archived=${archived}`));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    setQuery('');
    setStatus('');
    setCountry('');
    setCategory('');
    setPriority('');
    setEmployee('');
    setFrom('');
    setTo('');
    setForm(location.state?.create ? { defaults: location.state.defaults || {} } : null);
    load();
    api('/users')
      .then(setEmployees)
      .catch(() => {});
  }, [module, archived]);
  if (!config) return <div className="empty">Unknown module.</div>;
  const filtered = records.filter(
    (r) =>
      (!query ||
        JSON.stringify({ code: r.code, ...r.data })
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (!status || r.data.status === status) &&
      (!country || r.data.country === country) &&
      (!category ||
        r.data.category === category ||
        r.data.items?.some((i) => i.category === category)) &&
      (!priority || r.data.priority === priority) &&
      (!employee || r.data.assignedTo === employee) &&
      (!from || (r.data.date || r.createdAt).slice(0, 10) >= from) &&
      (!to || (r.data.date || r.createdAt).slice(0, 10) <= to),
  );
  const canCreate = !(module === 'products' && user.role === 'Employee');
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR BUSINESS, ORGANIZED</span>
          <h1>{config.label}</h1>
          <p>
            {module === 'buyers'
              ? 'Every relationship, with the complete story in one place.'
              : module === 'followups'
                ? 'Stay close to the conversations that move business forward.'
                : module === 'products'
                  ? 'A shared product master for every business workflow.'
                  : `Manage ${config.label.toLowerCase()} and keep your team up to date.`}
          </p>
        </div>
        <div className="actions">
          {['buyers', 'suppliers', 'products'].includes(module) &&
            user.role === 'Administrator' && (
              <button className="button secondary" onClick={() => setImporting(true)}>
                <Upload size={17} />
                Import
              </button>
            )}
          <a className="button secondary" href={`/api/records/${module}/export`}>
            <Download size={17} />
            Export
          </a>
          {canCreate && (
            <button className="button" onClick={() => setForm({})}>
              <Plus size={18} />
              Add {config.singular.toLowerCase()}
            </button>
          )}
        </div>
      </div>
      {module === 'products' && (
        <details className="catalogue panel">
          <summary>
            <PackageCheck size={18} /> Company product catalogue — add only after checking
            availability
          </summary>
          <div className="catalogue-grid">
            {Object.entries(productSuggestions).map(([category, names]) => (
              <div key={category}>
                <h3>{category}</h3>
                <div className="chips">
                  {names.map((name) => (
                    <button
                      key={name}
                      disabled={!canCreate}
                      onClick={() =>
                        setForm({
                          defaults: {
                            name,
                            category,
                            status: 'Inactive',
                            unit: category === 'Business Services' ? 'service' : 'kg',
                          },
                        })
                      }
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
      <section className="panel">
        <div className="filter-row">
          <div className="search-input">
            <Search size={18} />
            <input
              aria-label={`Search ${config.label}`}
              placeholder={`Search ${config.label.toLowerCase()}…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {config.fields.some((f) => f.name === 'status') && (
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {config.fields
                .find((f) => f.name === 'status')
                .options.map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          )}
          {module === 'payments' && (
            <select
              aria-label="Payment status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {['Pending', 'Partially Paid', 'Paid', 'Overdue'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
          <button
            className="icon-button"
            title="Refresh records"
            aria-label="Refresh records"
            onClick={load}
          >
            <RefreshCw size={18} />
          </button>
        </div>
        <details className="more-filters">
          <summary>More filters</summary>
          <div className="filter-row wrap">
            <label>
              Country
              <select value={country} onChange={(e) => setCountry(e.target.value)}>
                <option value="">All countries</option>
                {[...new Set(records.map((r) => r.data.country).filter(Boolean))]
                  .sort()
                  .map((c) => (
                    <option key={c}>{c}</option>
                  ))}
              </select>
            </label>
            <label>
              Category / buyer type
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">All categories</option>
                {[
                  ...new Set(
                    records
                      .flatMap((r) => [
                        r.data.category,
                        ...(r.data.items || []).map((i) => i.category),
                      ])
                      .filter(Boolean),
                  ),
                ]
                  .sort()
                  .map((c) => (
                    <option key={c}>{c}</option>
                  ))}
              </select>
            </label>
            <label>
              Employee
              <select value={employee} onChange={(e) => setEmployee(e.target.value)}>
                <option value="">All employees</option>
                {employees.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="">All priorities</option>
                {['Normal', 'High', 'Urgent'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              From
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              To
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={archived}
                onChange={(e) => setArchived(e.target.checked)}
              />
              Show archived
            </label>
          </div>
        </details>
        {error && <div className="error">{error}</div>}
        {loading ? (
          <div className="loading">Loading {config.label.toLowerCase()}…</div>
        ) : filtered.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Reference / Name</th>
                  <th>{module === 'products' ? 'Category' : 'Country / Details'}</th>
                  <th>Status</th>
                  <th>
                    {['orders', 'quotations', 'inquiries'].includes(module)
                      ? 'Value'
                      : module === 'payments'
                        ? 'Outstanding'
                        : 'Added / Due'}
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <Link className="record-name" to={`/records/${module}/${r._id}`}>
                        {r.data.name}
                      </Link>
                      <small>
                        {r.code}
                        {r.data.priority && r.data.priority !== 'Normal'
                          ? ` · ${r.data.priority}`
                          : ''}
                      </small>
                      {['leads', 'buyers'].includes(module) && r.data.source && (
                        <small>{sourceLabel(normalizeBusinessData(module, r.data))}</small>
                      )}
                    </td>
                    <td>
                      {r.data.country ||
                        r.data.category ||
                        r.data.type ||
                        r.data.destination ||
                        r.data.items?.map((i) => i.productName).join(', ') ||
                        '—'}
                    </td>
                    <td>
                      <Badge>
                        {module === 'followups' &&
                        r.data.status === 'Pending' &&
                        r.data.date < today()
                          ? 'Overdue'
                          : r.data.status}
                      </Badge>
                    </td>
                    <td>
                      {['orders', 'quotations', 'inquiries'].includes(module)
                        ? money(r.data.total, r.data.currency)
                        : module === 'payments'
                          ? money(r.data.balance, r.data.currency)
                          : (r.data.date || r.createdAt).slice(0, 10)}
                    </td>
                    <td>
                      <button
                        className="button secondary small"
                        onClick={() => navigate(`/records/${module}/${r._id}`)}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <FolderOpen size={38} />
            <h3>
              {records.length
                ? 'No matching records'
                : `Your ${config.label.toLowerCase()} start here`}
            </h3>
            <p>
              {records.length
                ? 'Try changing your search or filters.'
                : `Add your first ${config.singular.toLowerCase()} to start building your business history.`}
            </p>
            {canCreate && !records.length && (
              <button className="button" onClick={() => setForm({})}>
                <Plus size={17} />
                Add {config.singular.toLowerCase()}
              </button>
            )}
          </div>
        )}
        <div className="table-footer">
          <span>
            {filtered.length} record{filtered.length === 1 ? '' : 's'}
          </span>
          <a href={`/api/records/${module}/export?format=csv`}>Download CSV</a>
        </div>
      </section>
      {form && (
        <RecordForm
          key={`${module}-${form.record?._id || JSON.stringify(form.defaults)}`}
          module={module}
          {...form}
          onClose={() => setForm(null)}
          onSaved={() => {
            notify('Record saved.');
            load();
          }}
        />
      )}
      {importing && (
        <ImportDialog
          module={module}
          onClose={() => setImporting(false)}
          onDone={() => {
            notify('Import results updated.');
            load();
          }}
        />
      )}
    </>
  );
}

export function RecordDetail({ user, notify }) {
  const { module, id } = useParams(),
    config = modules[module],
    navigate = useNavigate();
  const [record, setRecord] = useState(null),
    [error, setError] = useState(''),
    [form, setForm] = useState(null),
    [related, setRelated] = useState([]),
    [tab, setTab] = useState('overview'),
    [busy, setBusy] = useState(false),
    [refs, setRefs] = useState({});
  async function load() {
    setError('');
    try {
      const r = await api(`/records/${module}/${id}`);
      setRecord(r);
      const names = [
        ...new Set(config.fields.filter((f) => f.type === 'reference').map((f) => f.module)),
      ];
      const targets = [
        'contacts',
        'inquiries',
        'activities',
        'followups',
        'samples',
        'quotations',
        'orders',
        'documents',
        'supplierPrices',
        'procurement',
        'dispatches',
        'payments',
      ];
      const results = await Promise.allSettled(
        targets.map(async (m) => ({ module: m, rows: await api(`/records/${m}`) })),
      );
      setRelated(
        results
          .filter((r) => r.status === 'fulfilled')
          .flatMap((r) => r.value.rows)
          .filter((v) =>
            Object.entries(v.data).some(
              ([key, value]) =>
                [
                  'buyer',
                  'supplier',
                  'inquiry',
                  'quotation',
                  'sample',
                  'order',
                  'dispatch',
                  'contact',
                ].includes(key) && value === id,
            ),
          ),
      );
      const labels = {};
      await Promise.all(
        names.map(async (m) => {
          try {
            const list = await api(m === 'users' ? '/users' : `/records/${m}`);
            list.forEach((v) => (labels[v._id] = v.data?.name || v.name));
          } catch {}
        }),
      );
      setRefs(labels);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    setTab('overview');
    setRecord(null);
    load();
  }, [module, id]);
  async function convert() {
    setBusy(true);
    setError('');
    try {
      const r = await api(`/records/${module}/${id}/convert`, { method: 'POST', body: {} });
      notify(`Created ${r.code}.`);
      navigate(`/records/${r.module}/${r._id}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function archive() {
    if (
      !window.confirm(
        record.archived
          ? 'Restore this record?'
          : 'Archive this record? Its history will be preserved.',
      )
    )
      return;
    setBusy(true);
    try {
      await api(`/records/${module}/${id}/archive`, {
        method: 'POST',
        body: { archived: !record.archived },
      });
      notify(record.archived ? 'Record restored.' : 'Record archived.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!record)
    return <div className={error ? 'error' : 'loading'}>{error || 'Loading record…'}</div>;
  const d = normalizeBusinessData(module, record.data);
  const profileTabs =
    module === 'buyers'
      ? [
          'contacts',
          'inquiries',
          'activities',
          'followups',
          'samples',
          'quotations',
          'orders',
          'documents',
        ]
      : module === 'suppliers'
        ? ['contacts', 'supplierPrices', 'procurement', 'documents']
        : [];
  const tabs = [
    ...new Set([
      'overview',
      ...profileTabs,
      ...related.map((r) => r.module),
      'timeline',
      'history',
    ]),
  ];
  const addRelated = (m) =>
    setForm({
      module: m,
      defaults: {
        [module === 'buyers'
          ? 'buyer'
          : module === 'suppliers'
            ? 'supplier'
            : module === 'inquiries'
              ? 'inquiry'
              : module === 'quotations'
                ? 'quotation'
                : module === 'orders'
                  ? 'order'
                  : 'buyer']: id,
        ...(d.buyer ? { buyer: d.buyer } : {}),
        ...(d.inquiry ? { inquiry: d.inquiry } : {}),
        ...(d.assignedTo ? { assignedTo: d.assignedTo } : {}),
        ...(m === 'inquiries'
          ? { name: `Inquiry · ${d.name}`, details: d.requirement || '', country: d.country || '' }
          : {}),
        ...(['dispatches', 'procurement'].includes(m) ? { items: d.items } : {}),
        ...(m === 'payments' ? { invoiceAmount: d.total, currency: d.currency } : {}),
        ...(module === 'leads' && d.buyer ? { buyer: d.buyer } : {}),
      },
    });
  return (
    <>
      <Link className="back-link" to={`/records/${module}`}>
        Back to {config.label.toLowerCase()}
      </Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {record.code} · REVISION {record.version}
            {record.archived ? ' · ARCHIVED' : ''}
          </span>
          <h1>{d.name}</h1>
          <div className="inline">
            <Badge>{d.status}</Badge>
            <span className="muted">
              Created {new Date(record.createdAt).toLocaleDateString('en-IN')}
            </span>
          </div>
        </div>
        <div className="actions">
          {!record.archived && (
            <button className="button secondary" onClick={() => setForm({ module, record })}>
              <Pencil size={16} />
              Edit
            </button>
          )}
          {module === 'quotations' && (
            <a
              className="button secondary"
              href={`/api/quotations/${id}/pdf`}
              target="_blank"
              rel="noreferrer"
            >
              <FileText size={16} />
              Quotation PDF
            </a>
          )}
          {['leads', 'inquiries', 'quotations'].includes(module) &&
            !record.archived &&
            !d.conversion && (
              <button className="button" disabled={busy} onClick={convert}>
                {module === 'leads'
                  ? 'Convert to buyer'
                  : module === 'inquiries'
                    ? 'Create quotation'
                    : 'Create order'}
              </button>
            )}
          {d.conversion && (
            <Link className="button" to={`/records/${d.conversion.module}/${d.conversion.id}`}>
              Open {d.conversion.code}
            </Link>
          )}
          {user.role !== 'Employee' && (
            <button
              className="icon-button"
              aria-label={record.archived ? 'Restore record' : 'Archive record'}
              title={record.archived ? 'Restore record' : 'Archive record'}
              onClick={archive}
              disabled={busy}
            >
              <Archive size={20} />
            </button>
          )}
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="record-actions">
        {(module === 'leads' && d.buyer
          ? ['inquiries', 'followups']
          : module === 'buyers'
            ? ['contacts', 'inquiries', 'activities', 'followups', 'samples', 'documents']
            : module === 'suppliers'
              ? ['contacts', 'supplierPrices', 'documents']
              : module === 'inquiries'
                ? ['activities', 'followups', 'samples', 'documents']
                : module === 'orders'
                  ? ['procurement', 'dispatches', 'payments', 'documents']
                  : []
        ).map((m) => (
          <button className="button secondary small" key={m} onClick={() => addRelated(m)}>
            <Plus size={15} />
            Add {modules[m].singular.toLowerCase()}
          </button>
        ))}
      </div>
      <section className="panel">
        <div className="tabs">
          {tabs.map((t) => (
            <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {modules[t]?.label || t[0].toUpperCase() + t.slice(1)}
              {modules[t] && <span>{related.filter((r) => r.module === t).length}</span>}
            </button>
          ))}
        </div>
        {tab === 'overview' ? (
          <div className="detail-body">
            <dl className="detail-grid">
              {config.fields
                .filter((f) => !['items', 'receipts'].includes(f.type) && fieldVisible(f, d))
                .map((f) => (
                  <div key={f.name}>
                    <dt>{f.label}</dt>
                    <dd>
                      {f.type === 'reference' ? (
                        d[f.name] ? (
                          f.module === 'users' ? (
                            refs[d[f.name]] || 'Employee'
                          ) : (
                            <Link to={`/records/${f.module}/${d[f.name]}`}>
                              {refs[d[f.name]] || 'Open linked record'}
                            </Link>
                          )
                        ) : (
                          '—'
                        )
                      ) : f.type === 'checkbox' ? (
                        d[f.name] ? (
                          'Yes'
                        ) : (
                          'No'
                        )
                      ) : f.name === 'source' ? (
                        sourceLabel(d) || '—'
                      ) : (
                        String(d[f.name] || '—')
                      )}
                    </dd>
                  </div>
                ))}
            </dl>
            {d.items && (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{module === 'inquiries' ? 'Product category' : 'Product'}</th>
                      <th>{module === 'inquiries' ? 'Product name' : 'Variant'}</th>
                      <th>Quantity</th>
                      <th>Unit price</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((line, i) => (
                      <tr key={i}>
                        <td>
                          {module === 'inquiries' ? (
                            line.category
                          ) : line.product ? (
                            <Link to={`/records/products/${line.product}`}>{line.productName}</Link>
                          ) : (
                            line.productName
                          )}
                        </td>
                        <td>{module === 'inquiries' ? line.productName : line.variant || '—'}</td>
                        <td>
                          {line.quantity} {line.unit}
                        </td>
                        <td>{money(line.unitPrice, d.currency)}</td>
                        <td>{money(line.total, d.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {d.total !== undefined && (
              <div className="total-strip">
                <span>
                  Subtotal {money(d.subtotal, d.currency)} · Charges{' '}
                  {money(d.additionalCharges, d.currency)} · Tax {money(d.tax, d.currency)}
                </span>
                <strong>{money(d.total, d.currency)}</strong>
              </div>
            )}
            {module === 'payments' && (
              <>
                <div className="total-strip">
                  <span>
                    Invoice {money(d.invoiceAmount, d.currency)} · Received{' '}
                    {money(d.amountReceived, d.currency)}
                  </span>
                  <strong>Balance {money(d.balance, d.currency)}</strong>
                </div>
                <div className="timeline">
                  {(d.receipts || []).map((r, i) => (
                    <article key={i}>
                      <strong>{money(r.amount, d.currency)}</strong>
                      <p>
                        {r.date} · {r.reference}
                      </p>
                    </article>
                  ))}
                </div>
              </>
            )}
            {module === 'documents' &&
              (d.file ? (
                <div className="document-card">
                  <FileText />
                  <div>
                    <strong>{d.file.originalName}</strong>
                    <p>{(d.file.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <a
                    className="button secondary"
                    href={`/api/documents/${id}/file?preview=true`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Preview
                  </a>
                  <a className="button" href={`/api/documents/${id}/file`}>
                    Download
                  </a>
                </div>
              ) : (
                <div className="empty">
                  <FileText />
                  <p>No file attached.</p>
                  <button className="button" onClick={() => setForm({ module, record })}>
                    Attach document
                  </button>
                </div>
              ))}
          </div>
        ) : tab === 'history' ? (
          <div className="timeline detail-body">
            {[...(record.history || [])].reverse().map((h, i) => (
              <article key={i}>
                <strong>Revision {h.version}</strong>
                <p>{new Date(h.changedAt).toLocaleString('en-IN')} · Saved before update</p>
                <details>
                  <summary>View preserved record</summary>
                  <pre>{JSON.stringify(h.data, null, 2)}</pre>
                </details>
              </article>
            ))}
            {!record.history?.length && (
              <p className="muted">
                No revisions yet. Previous versions are preserved whenever this record changes.
              </p>
            )}
          </div>
        ) : (
          <div className="timeline detail-body">
            {related
              .filter((r) => tab === 'timeline' || r.module === tab)
              .sort((a, b) =>
                (b.data.date || b.createdAt).localeCompare(a.data.date || a.createdAt),
              )
              .map((r) => (
                <article key={r._id}>
                  <Link className="record-name" to={`/records/${r.module}/${r._id}`}>
                    {r.data.name}
                  </Link>
                  <p>
                    {r.code} · {(r.data.date || r.createdAt).slice(0, 10)}{' '}
                    {r.data.status && `· ${r.data.status}`}
                  </p>
                  {r.data.outcome && <p>{r.data.outcome}</p>}
                  {r.data.nextAction && <p>Next action: {r.data.nextAction}</p>}
                </article>
              ))}
          </div>
        )}
      </section>
      {form && (
        <RecordForm
          key={`${form.module}-${form.record?._id || 'new'}`}
          {...form}
          onClose={() => setForm(null)}
          onSaved={() => {
            notify('Record saved.');
            load();
          }}
        />
      )}
    </>
  );
}
