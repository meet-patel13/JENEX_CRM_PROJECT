import { modules } from '../../shared/modules.js';
import { Record, Counter, Audit, User } from '../models/index.js';
import { readableRecord, moduleAllowed } from '../middleware/auth.js';
import { fail } from './errors.js';

export const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export function calculateTotals(data) {
  const subtotal = round(
    (data.items || []).reduce((sum, item) => sum + round(item.quantity * item.unitPrice), 0),
  );
  const additionalCharges = round((data.packagingCost || 0) + (data.otherCharges || 0));
  const tax = round(((subtotal + additionalCharges) * (data.taxRate || 0)) / 100);
  return { subtotal, additionalCharges, tax, total: round(subtotal + additionalCharges + tax) };
}
export function paymentState(
  data,
  today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
) {
  const amountReceived = round((data.receipts || []).reduce((sum, p) => sum + p.amount, 0));
  const balance = round(data.invoiceAmount - amountReceived);
  return {
    amountReceived,
    balance,
    status:
      balance <= 0
        ? 'Paid'
        : data.dueDate < today
          ? 'Overdue'
          : amountReceived > 0
            ? 'Partially Paid'
            : 'Pending',
  };
}
export function present(record) {
  const r = record.toObject ? record.toObject() : record;
  if (r.module === 'payments') r.data = { ...r.data, ...paymentState(r.data) };
  return r;
}
export async function audit(user, action, record) {
  await Audit.create({
    user: user._id,
    userName: user.name,
    action,
    module: record.module,
    record: record._id,
    code: record.code,
  });
}
export async function validateData(module, input, user, existing) {
  const config = modules[module];
  if (!config) fail('Unknown business module.', 404);
  if (!moduleAllowed(user, module)) fail('Module access denied.', 403);
  if (module === 'products' && user.role === 'Employee')
    fail('Ask your manager to change the product master.', 403);
  const data = {},
    references = {};
  for (const field of config.fields) {
    let value = input[field.name];
    if (value === undefined || value === null || value === '') {
      if (field.required) fail(`${field.label} is required.`);
      continue;
    }
    if (field.type === 'number') {
      value = Number(value);
      if (!Number.isFinite(value) || value < (field.min ?? 0) || value > (field.max ?? 1e12))
        fail(`Enter a valid ${field.label.toLowerCase()}.`);
    } else if (field.type === 'checkbox') value = value === true;
    else if (field.type === 'items') {
      if (!Array.isArray(value) || !value.length || value.length > 100)
        fail('Add 1–100 product lines.');
      const seen = new Set();
      value = await Promise.all(
        value.map(async (line) => {
          const product = await readableRecord(user, line.product, 'products');
          if (product.archived) fail('An archived product cannot be selected.');
          if (
            product.data.status !== 'Available' &&
            !existing?.data.items?.some((old) => old.product === line.product)
          )
            fail(`${product.data.name} is inactive. Confirm availability in the product master.`);
          const quantity = Number(line.quantity),
            unitPrice = Number(line.unitPrice || 0);
          if (
            !Number.isFinite(quantity) ||
            quantity <= 0 ||
            quantity > 1e12 ||
            !Number.isFinite(unitPrice) ||
            unitPrice < 0 ||
            unitPrice > 1e12
          )
            fail('Product quantity must be positive and price cannot be negative.');
          const variant = String(line.variant || '').trim();
          if (module === 'dispatches' && seen.has(`${line.product}|${variant}`))
            fail('Combine duplicate dispatch product lines.');
          seen.add(`${line.product}|${variant}`);
          return {
            product: String(product._id),
            productName: product.data.name,
            category: product.data.category,
            variant,
            quantity,
            unit: String(line.unit || product.data.unit || 'kg'),
            unitPrice,
            total: round(quantity * unitPrice),
          };
        }),
      );
    } else if (field.type === 'receipts') {
      if (!Array.isArray(value) || value.length > 500) fail('Invalid payment receipts.');
      value = value.map((p) => {
        const amount = Number(p.amount);
        if (
          !Number.isFinite(amount) ||
          amount <= 0 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ||
          !String(p.reference || '').trim()
        )
          fail('Each receipt needs a positive amount, date and reference.');
        return { amount: round(amount), date: p.date, reference: String(p.reference).trim() };
      });
    } else {
      if (typeof value !== 'string') fail(`${field.label} must be text.`);
      value = value.trim();
      if (value.length > 10000) fail(`${field.label} is too long.`);
      if (field.type === 'select' && !field.options.includes(value))
        fail(`Invalid ${field.label.toLowerCase()}.`);
      if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
        fail('Enter a valid email.');
      if (field.type === 'url' && !/^https?:\/\/[^\s]+$/i.test(value))
        fail('Website must start with https:// or http://.');
      if (
        ['date', 'datetime-local'].includes(field.type) &&
        (!/^\d{4}-\d{2}-\d{2}/.test(value) || Number.isNaN(Date.parse(value)))
      )
        fail(`Invalid ${field.label.toLowerCase()}.`);
      if (field.type === 'reference') {
        if (field.module === 'users') {
          if (!/^[a-f\d]{24}$/i.test(value) || !(await User.exists({ _id: value, active: true })))
            fail('Select an active employee.');
          if (user.role === 'Employee' && value !== String(user._id))
            fail('Employees can only assign records to themselves.', 403);
        } else {
          const record = await readableRecord(user, value, field.module);
          if (record.archived) fail(`${field.label} is archived.`);
          references[field.name] = record;
        }
      }
    }
    data[field.name] = value;
  }
  if (
    user.role === 'Employee' &&
    config.fields.some((f) => f.name === 'assignedTo') &&
    !data.assignedTo
  )
    data.assignedTo = String(user._id);
  for (const key of ['inquiry', 'quotation', 'sample', 'order', 'dispatch']) {
    const r = references[key];
    if (!r) continue;
    if (data.buyer && r.data.buyer && data.buyer !== r.data.buyer)
      fail(`${key} belongs to another buyer.`);
    if (data.inquiry && r.data.inquiry && data.inquiry !== r.data.inquiry)
      fail(`${key} belongs to another inquiry.`);
    if (r.data.buyer && !data.buyer) data.buyer = r.data.buyer;
  }
  if (references.contact) {
    if (data.buyer && references.contact.data.buyer !== data.buyer)
      fail('Contact does not belong to this buyer.');
    if (data.supplier && references.contact.data.supplier !== data.supplier)
      fail('Contact does not belong to this supplier.');
  }
  if (
    existing &&
    ['buyer', 'supplier', 'order', 'product'].some(
      (key) => existing.data[key] && existing.data[key] !== data[key],
    )
  ) {
    const referenceKey = {
      inquiries: 'inquiry',
      quotations: 'quotation',
      orders: 'order',
      contacts: 'contact',
      samples: 'sample',
      dispatches: 'dispatch',
    }[module];
    if (
      referenceKey &&
      (await Record.exists({ archived: false, [`data.${referenceKey}`]: String(existing._id) }))
    )
      fail(
        'This record has linked business history. Its company or parent reference cannot change.',
      );
  }
  if (module === 'contacts' && !!data.buyer === !!data.supplier)
    fail('Link the contact to exactly one buyer or supplier.');
  if (['buyers', 'suppliers'].includes(module)) {
    const candidates = await Record.find({
      module,
      archived: false,
      ...(existing ? { _id: { $ne: existing._id } } : {}),
    });
    if (
      candidates.some(
        (r) =>
          r.data.name.toLowerCase().trim() === data.name.toLowerCase() &&
          (r.data.country || '').toLowerCase() === (data.country || '').toLowerCase(),
      )
    )
      fail('This company already exists in this country. Open its existing profile.', 409);
  }
  if (['quotations', 'orders', 'inquiries'].includes(module))
    Object.assign(data, calculateTotals(data));
  if (module === 'payments') {
    const order = references.order;
    if (data.currency !== order.data.currency) fail('Invoice currency must match the order.');
    data.receipts ||= [];
    Object.assign(data, paymentState(data));
    if (data.balance < 0) fail('Receipts cannot exceed the invoice amount.');
    const others = await Record.find({
      module: 'payments',
      archived: false,
      'data.order': data.order,
      ...(existing ? { _id: { $ne: existing._id } } : {}),
    });
    if (
      round(others.reduce((sum, r) => sum + r.data.invoiceAmount, data.invoiceAmount)) >
      order.data.total
    )
      fail('Total invoices cannot exceed the order value.');
  }
  if (module === 'dispatches') {
    const order = references.order;
    if (['Cancelled', 'Order Received', 'Under Confirmation'].includes(order.data.status))
      fail('Confirm the order before dispatching.');
    const otherDispatches = await Record.find({
      module,
      archived: false,
      'data.order': data.order,
      'data.status': { $ne: 'Cancelled' },
      ...(existing ? { _id: { $ne: existing._id } } : {}),
    });
    if (data.status !== 'Cancelled')
      for (const item of data.items) {
        const matches = (line) =>
          line.product === item.product &&
          (line.variant || '') === item.variant &&
          line.unit === item.unit;
        const ordered = order.data.items
          .filter(matches)
          .reduce((sum, line) => sum + line.quantity, 0);
        const shipped = otherDispatches
          .flatMap((r) => r.data.items)
          .filter(matches)
          .reduce((sum, line) => sum + line.quantity, 0);
        if (shipped + item.quantity > ordered + 0.0000001)
          fail(
            `${item.productName}: dispatch exceeds the remaining order quantity (${ordered - shipped} ${item.unit}).`,
          );
      }
  }
  if (module === 'orders' && existing) {
    const dependents = await Record.countDocuments({
      archived: false,
      module: { $in: ['dispatches', 'payments'] },
      'data.order': String(existing._id),
    });
    if (
      dependents &&
      ['items', 'currency', 'buyer', 'packagingCost', 'otherCharges', 'taxRate'].some(
        (k) => JSON.stringify(data[k]) !== JSON.stringify(existing.data[k]),
      )
    )
      fail('Order quantities, buyer and pricing cannot change after dispatches or invoices exist.');
  }
  if (module === 'documents' && existing?.data.file) data.file = existing.data.file;
  return data;
}

// Serialize all business writes within this server process. This prevents concurrent
// local requests from bypassing quantity, invoice and duplicate-company checks.
// Deploy one API instance; use MongoDB transactions + distributed locks before scaling.
let pending = Promise.resolve();
export function businessWrite(fn) {
  const result = pending.then(fn);
  pending = result.catch(() => {});
  return result;
}
export async function createRecord(module, input, user) {
  const data = await validateData(module, input, user);
  const counter = await Counter.findOneAndUpdate(
    { _id: module },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  const record = await Record.create({
    module,
    code: `${modules[module].prefix}-${String(counter.value).padStart(6, '0')}`,
    data,
    createdBy: user._id,
    updatedBy: user._id,
  });
  await audit(user, 'Created', record);
  return record;
}
export async function updateRecord(record, input, user, version) {
  if (record.archived) fail('Restore the record before editing.');
  if (Number(version) !== record.version)
    fail('Someone changed this record. Refresh before saving.', 409);
  const data = await validateData(record.module, input, user, record);
  if (record.data.conversion) data.conversion = record.data.conversion;
  record.history.push({
    version: record.version,
    data: record.data,
    changedAt: new Date(),
    changedBy: String(user._id),
  });
  record.data = data;
  record.version++;
  record.updatedBy = user._id;
  await record.save();
  await audit(user, 'Updated', record);
  return record;
}
