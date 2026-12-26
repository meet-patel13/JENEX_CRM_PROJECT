import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Save } from 'lucide-react';
import {
  modules,
  productInterestCategories,
  normalizeBusinessData,
  fieldVisible,
} from '../../../shared/modules.js';
import { api, money, today } from '../services/api.js';

function FieldContainer({ field, children }) {
  const Tag = ['items', 'receipts'].includes(field.type) ? 'div' : 'label';
  return (
    <Tag
      className={`field ${['textarea', 'items', 'receipts'].includes(field.type) ? 'full' : ''} ${field.type === 'checkbox' ? 'check-label' : ''}`}
    >
      {children}
    </Tag>
  );
}
export default function RecordForm({ module, record, defaults = {}, onClose, onSaved }) {
  const config = modules[module];
  const [data, setData] = useState(() =>
    record
      ? normalizeBusinessData(module, record.data)
      : Object.fromEntries(
          config.fields.map((f) => [
            f.name,
            defaults[f.name] ??
              (f.name === 'currency'
                ? 'INR'
                : f.type === 'select'
                  ? ['source', 'productInterest'].includes(f.name)
                    ? ''
                    : f.options[0]
                  : f.type === 'items'
                    ? []
                    : f.type === 'receipts'
                      ? []
                      : f.type === 'date' && ['date', 'leadDate', 'invoiceDate'].includes(f.name)
                        ? today()
                        : f.type === 'checkbox'
                          ? false
                          : ''),
          ]),
        ),
  );
  const [options, setOptions] = useState({}),
    [error, setError] = useState(''),
    [saving, setSaving] = useState(false),
    [file, setFile] = useState(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    const targets = [
      ...new Set(
        config.fields
          .filter((f) => f.type === 'reference')
          .map((f) => f.module)
          .concat(
            module !== 'inquiries' && config.fields.some((f) => f.type === 'items')
              ? ['products']
              : [],
          ),
      ),
    ];
    let current = true;
    Promise.all(
      targets.map(async (m) => [m, await api(m === 'users' ? '/users' : `/records/${m}`)]),
    )
      .then((rows) => {
        if (current) setOptions(Object.fromEntries(rows));
      })
      .catch((e) => {
        if (current) setError(e.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [module]);
  useEffect(() => {
    const listener = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [saving, onClose]);
  const set = (name, value) => setData((old) => ({ ...old, [name]: value }));
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      let saved = await api(`/records/${module}${record ? `/${record._id}` : ''}`, {
        method: record ? 'PUT' : 'POST',
        body: { data, version: record?.version },
      });
      if (file) {
        const body = new FormData();
        body.append('file', file);
        try {
          saved = await api(`/documents/${saved._id}/file`, { method: 'POST', body });
        } catch (e) {
          onSaved(saved);
          throw new Error(
            `Document details saved, but upload failed: ${e.message}. Open the document and attach the file again.`,
          );
        }
      }
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  function input(field) {
    const value = data[field.name] ?? '';
    if (field.type === 'items')
      return (
        <LineItems
          value={value || []}
          onChange={(v) => set(field.name, v)}
          products={options.products || []}
          currency={data.currency}
          dispatch={module === 'dispatches'}
          categoryEntry={
            module === 'inquiries' ||
            (value || []).some((line) => !line.product && line.productName)
          }
        />
      );
    if (field.type === 'receipts')
      return <Receipts value={value || []} onChange={(v) => set(field.name, v)} />;
    if (field.type === 'checkbox')
      return (
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) => set(field.name, e.target.checked)}
        />
      );
    if (field.type === 'textarea')
      return (
        <textarea
          id={field.name}
          aria-label={field.label}
          value={value}
          onChange={(e) => set(field.name, e.target.value)}
          rows={3}
        />
      );
    if (field.type === 'select' || field.type === 'reference') {
      let choices =
        field.type === 'select'
          ? field.options.map((o) => ({ id: o, name: o }))
          : (options[field.module] || [])
              .filter((r) => r.active !== false)
              .filter(
                (r) =>
                  field.name !== 'contact' ||
                  (!data.buyer && !data.supplier) ||
                  (data.buyer && r.data.buyer === data.buyer) ||
                  (data.supplier && r.data.supplier === data.supplier),
              )
              .map((r) => ({ id: r._id, name: r.data ? `${r.data.name} · ${r.code}` : r.name }));
      return (
        <select
          id={field.name}
          aria-label={field.label}
          required={field.required}
          value={value}
          onChange={(e) => set(field.name, e.target.value)}
        >
          <option value="">Choose {field.label.toLowerCase()}</option>
          {choices.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      );
    }
    return (
      <input
        id={field.name}
        aria-label={field.label}
        type={field.type}
        value={value}
        required={field.required}
        min={field.type === 'number' ? (field.min ?? 0) : undefined}
        max={field.max}
        step={field.type === 'number' ? 'any' : undefined}
        onChange={(e) => set(field.name, e.target.value)}
      />
    );
  }
  const subtotal = (data.items || []).reduce(
      (s, i) => s + Number(i.quantity || 0) * Number(i.unitPrice || 0),
      0,
    ),
    extra = Number(data.packagingCost || 0) + Number(data.otherCharges || 0),
    total = (subtotal + extra) * (1 + Number(data.taxRate || 0) / 100);
  return (
    <div className="modal-backdrop">
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="form-title">
        <header className="modal-header">
          <div>
            <span className="eyebrow">
              {record ? `${record.code} · Revision ${record.version}` : 'New business record'}
            </span>
            <h2 id="form-title">
              {record ? 'Edit' : 'Add'} {config.singular.toLowerCase()}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close form"
            onClick={onClose}
            disabled={saving}
          >
            <X />
          </button>
        </header>
        <form onSubmit={submit}>
          <div className="form-grid">
            {config.fields
              .filter((field) => fieldVisible(field, data))
              .map((field) => (
                <FieldContainer
                  field={field}
                  key={field.name}
                  className={`${['textarea', 'items', 'receipts'].includes(field.type) ? 'full' : ''} ${field.type === 'checkbox' ? 'check-label' : ''}`}
                >
                  <span>
                    {field.label}
                    {field.required && (
                      <b className="required" aria-hidden="true">
                        {' '}
                        *
                      </b>
                    )}
                  </span>
                  {input(field)}
                </FieldContainer>
              ))}
            {module === 'documents' && !record?.data.file && (
              <label className="full">
                <span>Attach document (up to 10 MB)</span>
                <input type="file" onChange={(e) => setFile(e.target.files[0])} />
              </label>
            )}
          </div>
          {['quotations', 'orders'].includes(module) && (
            <div className="total-strip">
              <span>Estimated grand total · includes charges and tax</span>
              <strong>{money(total, data.currency || 'INR')}</strong>
            </div>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <footer className="modal-footer">
            <span className="muted">* Required fields. Changes are saved to MongoDB.</span>
            <button type="button" className="button secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button className="button" disabled={saving || loading}>
              <Save size={17} />
              {saving ? 'Saving…' : 'Save record'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
function LineItems({ value, onChange, products, currency, dispatch, categoryEntry }) {
  const set = (index, key, v) =>
    onChange(
      value.map((item, i) =>
        i === index
          ? {
              ...item,
              [key]: v,
              ...(['category', 'productName'].includes(key) ? { product: undefined } : {}),
            }
          : item,
      ),
    );
  return (
    <div className="line-editor">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{categoryEntry ? 'Product category' : 'Product'}</th>
              <th>{categoryEntry ? 'Product name' : 'Variant'}</th>
              <th>Quantity</th>
              <th>Unit</th>
              {!dispatch && (
                <>
                  <th>Unit price / target</th>
                  <th>Amount</th>
                </>
              )}
              <th />
            </tr>
          </thead>
          <tbody>
            {value.map((item, index) => (
              <tr key={index}>
                <td>
                  {categoryEntry ? (
                    <select
                      aria-label={`Product category ${index + 1}`}
                      required
                      value={item.category || ''}
                      onChange={(e) => set(index, 'category', e.target.value)}
                    >
                      <option value="">Select product category</option>
                      {item.category && !productInterestCategories.includes(item.category) && (
                        <option value={item.category}>{item.category} (existing category)</option>
                      )}
                      {productInterestCategories.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  ) : (
                    <select
                      aria-label={`Product ${index + 1}`}
                      required
                      value={item.product || ''}
                      onChange={(e) => {
                        const p = products.find((p) => p._id === e.target.value);
                        onChange(
                          value.map((line, i) =>
                            i === index
                              ? {
                                  ...line,
                                  product: e.target.value,
                                  unit: p?.data.unit || 'kg',
                                  variant: p?.data.variant || '',
                                }
                              : line,
                          ),
                        );
                      }}
                    >
                      <option value="">Select product</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.data.name}
                          {p.data.variant ? ` · ${p.data.variant}` : ''}
                          {p.data.status === 'Inactive' ? ' (inactive)' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td>
                  <input
                    aria-label={categoryEntry ? `Product name ${index + 1}` : 'Variant'}
                    required={categoryEntry}
                    placeholder={
                      categoryEntry && item.category === 'Others'
                        ? 'Enter other product name'
                        : undefined
                    }
                    value={categoryEntry ? item.productName || '' : item.variant || ''}
                    onChange={(e) =>
                      set(index, categoryEntry ? 'productName' : 'variant', e.target.value)
                    }
                  />
                </td>
                <td>
                  <input
                    aria-label="Quantity"
                    type="number"
                    min="0.001"
                    step="any"
                    required
                    value={item.quantity}
                    onChange={(e) => set(index, 'quantity', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    aria-label="Unit"
                    required
                    value={item.unit}
                    onChange={(e) => set(index, 'unit', e.target.value)}
                  />
                </td>
                {!dispatch && (
                  <>
                    <td>
                      <input
                        aria-label="Unit price"
                        type="number"
                        min="0"
                        step="any"
                        required
                        value={item.unitPrice}
                        onChange={(e) => set(index, 'unitPrice', e.target.value)}
                      />
                    </td>
                    <td>
                      {money(
                        Number(item.quantity || 0) * Number(item.unitPrice || 0),
                        currency || 'INR',
                      )}
                    </td>
                  </>
                )}
                <td>
                  <button
                    type="button"
                    className="icon-button danger"
                    aria-label="Remove product"
                    onClick={() => onChange(value.filter((_, i) => i !== index))}
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        className="button secondary small"
        onClick={() =>
          onChange([
            ...value,
            {
              product: '',
              category: '',
              productName: '',
              variant: '',
              quantity: 1,
              unit: 'kg',
              unitPrice: 0,
            },
          ])
        }
      >
        <Plus size={16} />
        Add product
      </button>
      {!categoryEntry && !products.length && (
        <p className="muted">Add available products in the Product Master first.</p>
      )}
    </div>
  );
}
function Receipts({ value, onChange }) {
  const set = (i, key, v) => onChange(value.map((r, j) => (i === j ? { ...r, [key]: v } : r)));
  return (
    <div className="line-editor">
      {value.map((r, i) => (
        <div className="receipt" key={i}>
          <input
            aria-label="Receipt amount"
            placeholder="Amount received"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={r.amount}
            onChange={(e) => set(i, 'amount', e.target.value)}
          />
          <input
            aria-label="Payment date"
            type="date"
            required
            value={r.date}
            onChange={(e) => set(i, 'date', e.target.value)}
          />
          <input
            aria-label="Payment reference"
            placeholder="Bank / payment reference"
            required
            value={r.reference}
            onChange={(e) => set(i, 'reference', e.target.value)}
          />
          <button
            type="button"
            className="icon-button danger"
            aria-label="Remove receipt"
            onClick={() => onChange(value.filter((_, j) => i !== j))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="button secondary small"
        onClick={() => onChange([...value, { amount: '', date: today(), reference: '' }])}
      >
        <Plus size={16} />
        Record payment received
      </button>
    </div>
  );
}
