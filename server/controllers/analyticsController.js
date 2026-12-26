import { Record, Audit, Setting } from '../models/index.js';
import { modules, sourceLabel, normalizeBusinessData } from '../../shared/modules.js';
import { recordScope, moduleAllowed } from '../middleware/auth.js';
import { present, round } from '../services/recordService.js';
import { fail } from '../services/errors.js';
export async function accessibleRecords(user) {
  const groups = await Promise.all(
    Object.keys(modules)
      .filter((m) => moduleAllowed(user, m))
      .map(async (module) =>
        Record.find({ module, archived: false, ...(await recordScope(user, module)) }).lean(),
      ),
  );
  return groups.flat().map(present);
}
const group = (records, key) =>
  Object.entries(
    records.reduce((out, r) => {
      const label = key(r) || 'Unspecified';
      out[label] = (out[label] || 0) + 1;
      return out;
    }, {}),
  ).map(([label, count]) => ({ label, count }));
const valuesByCurrency = (records) =>
  Object.entries(
    records.reduce((out, r) => {
      const currency = r.data.currency || 'INR';
      out[currency] = round((out[currency] || 0) + (r.data.total || 0));
      return out;
    }, {}),
  ).map(([currency, value]) => ({ currency, value }));
export async function dashboard(req, res) {
  const all = await accessibleRecords(req.user),
    of = (m) => all.filter((r) => r.module === m);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const followups = of('followups')
    .filter((r) => r.data.status === 'Pending')
    .sort((a, b) => a.data.date.localeCompare(b.data.date));
  const activeOrders = of('orders').filter(
    (r) => !['Cancelled', 'Completed'].includes(r.data.status),
  );
  const visible = all.map((r) => r._id);
  const activities = await Audit.find({ record: { $in: visible } })
    .sort({ createdAt: -1 })
    .limit(12)
    .lean();
  res.json({
    stats: {
      'Total Buyers': of('buyers').length,
      'Active Leads': of('leads').filter(
        (r) =>
          !['Converted to Customer', 'Not Interested', 'Lost / On Hold'].includes(r.data.status),
      ).length,
      'New Leads': of('leads').filter((r) => r.data.status === 'New Lead').length,
      'Active Inquiries': of('inquiries').filter(
        (r) => !['Lost', 'Converted to Order'].includes(r.data.status),
      ).length,
      'Pending Quotations': of('quotations').filter((r) =>
        ['Draft', 'Sent', 'Under Discussion', 'Revised'].includes(r.data.status),
      ).length,
      'Samples in Progress': of('samples').filter(
        (r) => !['Approved', 'Rejected'].includes(r.data.status),
      ).length,
      'Confirmed Orders': of('orders').filter((r) =>
        [
          'Confirmed',
          'Production / Procurement',
          'Quality Check',
          'Packing',
          'Ready for Dispatch',
          'Dispatched',
          'Delivered',
          'Completed',
        ].includes(r.data.status),
      ).length,
      'Orders Under Processing': activeOrders.filter((r) =>
        ['Production / Procurement', 'Quality Check', 'Packing'].includes(r.data.status),
      ).length,
      'Pending Dispatches': activeOrders.filter((r) => r.data.status === 'Ready for Dispatch')
        .length,
      'Outstanding Invoices': of('payments').filter((r) => r.data.balance > 0).length,
      "Today's Follow-ups": followups.filter((r) => r.data.date === today).length,
      'Overdue Follow-ups': followups.filter((r) => r.data.date < today).length,
    },
    today,
    todayWork: followups.filter((r) => r.data.date <= today),
    upcoming: followups.filter((r) => r.data.date > today).slice(0, 8),
    activities,
    pipeline: group(of('leads'), (r) => r.data.status),
    sales: {
      inquiries: valuesByCurrency(of('inquiries')),
      quotations: valuesByCurrency(of('quotations')),
      orders: valuesByCurrency(
        of('orders').filter(
          (r) => !['Cancelled', 'Order Received', 'Under Confirmation'].includes(r.data.status),
        ),
      ),
    },
    outstanding: Object.entries(
      of('payments').reduce((o, r) => {
        o[r.data.currency] = round((o[r.data.currency] || 0) + r.data.balance);
        return o;
      }, {}),
    ).map(([currency, value]) => ({ currency, value })),
  });
}
export async function reports(req, res) {
  const all = await accessibleRecords(req.user);
  const filtered = all.filter(
    (r) =>
      (!req.query.from ||
        (r.data.date || r.createdAt.toISOString()).slice(0, 10) >= req.query.from) &&
      (!req.query.to || (r.data.date || r.createdAt.toISOString()).slice(0, 10) <= req.query.to),
  );
  const of = (m) => filtered.filter((r) => r.module === m);
  const leads = of('leads');
  const monthlySales = Object.entries(
    of('orders')
      .filter((r) => !['Cancelled', 'Order Received', 'Under Confirmation'].includes(r.data.status))
      .reduce((o, r) => {
        const key = `${(r.data.date || r.createdAt.toISOString()).slice(0, 7)} ${r.data.currency || 'INR'}`;
        o[key] = round((o[key] || 0) + r.data.total);
        return o;
      }, {}),
  ).map(([label, value]) => ({ label, value }));
  res.json({
    'Leads by Country': group(leads, (r) => r.data.country),
    'Leads by Source': group(leads, (r) => sourceLabel(normalizeBusinessData('leads', r.data))),
    'Buyers by Country': group(of('buyers'), (r) => r.data.country),
    'Product-wise Inquiries': group(
      of('inquiries').flatMap((r) => r.data.items.map((i) => ({ data: i }))),
      (r) => r.data.productName,
    ),
    'Country-wise Inquiries': group(of('inquiries'), (r) => r.data.country),
    'Monthly Inquiries': group(of('inquiries'), (r) =>
      (r.data.date || r.createdAt.toISOString()).slice(0, 7),
    ),
    'Quotations by Status': group(of('quotations'), (r) => r.data.status),
    'Lead Conversion': [
      {
        label: 'Converted leads',
        count: leads.filter((r) => r.data.status === 'Converted to Customer').length,
      },
      { label: 'Total leads', count: leads.length },
      {
        label: 'Conversion rate (%)',
        value: leads.length
          ? round(
              (leads.filter((r) => r.data.status === 'Converted to Customer').length /
                leads.length) *
                100,
            )
          : 0,
      },
    ],
    'Confirmed Orders': valuesByCurrency(
      of('orders').filter(
        (r) =>
          ![
            'Cancelled',
            'Order Received',
            'Under Confirmation',
            'Advance Payment Pending',
          ].includes(r.data.status),
      ),
    ).map((r) => ({ label: r.currency, value: r.value })),
    'Monthly Sales': monthlySales,
    'Outstanding Payments': of('payments')
      .filter((r) => r.data.balance > 0)
      .map((r) => ({
        label: `${r.code} · ${r.data.currency} · ${r.data.status}`,
        value: r.data.balance,
      })),
    'Follow-up Performance': group(of('followups'), (r) => r.data.status),
    'Employee Activity': group(of('activities'), (r) => String(r.data.assignedTo || r.createdBy)),
  });
}
export async function search(req, res) {
  const q = String(req.query.q || '')
    .trim()
    .toLowerCase();
  if (q.length < 2) return res.json([]);
  const all = await accessibleRecords(req.user);
  res.json(
    all
      .filter((r) =>
        JSON.stringify({ code: r.code, ...r.data })
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 50)
      .map(({ history, ...r }) => r),
  );
}
export async function getSettings(req, res) {
  res.json((await Setting.findOne({ key: 'company' }))?.value || {});
}
export async function saveSettings(req, res) {
  const value = {};
  for (const key of [
    'name',
    'email',
    'phone',
    'address',
    'city',
    'website',
    'taxNumber',
    'quotationFooter',
  ])
    value[key] = String(req.body[key] || '')
      .trim()
      .slice(0, 2000);
  if (!value.name) fail('Company name is required.');
  await Setting.updateOne({ key: 'company' }, { value }, { upsert: true });
  res.json(value);
}
