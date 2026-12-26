import { modules } from '../../shared/modules.js';
import { Record } from '../models/index.js';
import { recordScope, readableRecord } from '../middleware/auth.js';
import {
  businessWrite,
  createRecord,
  updateRecord,
  present,
  audit,
  syncBuyerContact,
} from '../services/recordService.js';
import { fail } from '../services/errors.js';

export async function list(req, res) {
  const module = req.params.module;
  if (!modules[module]) fail('Unknown module.', 404);
  const scope = await recordScope(req.user, module);
  const records = await Record.find({ module, archived: req.query.archived === 'true', ...scope })
    .sort({ createdAt: -1 })
    .lean();
  const q = String(req.query.q || '').toLowerCase();
  const filtered = records.filter(
    (r) =>
      (!q ||
        JSON.stringify({ code: r.code, ...r.data })
          .toLowerCase()
          .includes(q)) &&
      [
        'status',
        'country',
        'assignedTo',
        'priority',
        'buyer',
        'supplier',
        'order',
        'category',
      ].every((key) => !req.query[key] || r.data[key] === req.query[key]) &&
      (!req.query.from ||
        (r.data.date || r.createdAt.toISOString()).slice(0, 10) >= req.query.from) &&
      (!req.query.to || (r.data.date || r.createdAt.toISOString()).slice(0, 10) <= req.query.to),
  );
  res.json(
    filtered.map((r) => {
      const { history, ...record } = present(r);
      return record;
    }),
  );
}
export async function get(req, res) {
  res.json(present(await readableRecord(req.user, req.params.id, req.params.module)));
}
export async function create(req, res) {
  const record = await businessWrite(() =>
    createRecord(req.params.module, req.body.data || {}, req.user),
  );
  res.status(201).json(present(record));
}
export async function update(req, res) {
  res.json(
    present(
      await businessWrite(async () =>
        updateRecord(
          await readableRecord(req.user, req.params.id, req.params.module),
          req.body.data || {},
          req.user,
          req.body.version,
        ),
      ),
    ),
  );
}
export async function archive(req, res) {
  if (req.user.role === 'Employee') fail('Ask a manager to archive or restore this record.', 403);
  await businessWrite(async () => {
    const record = await readableRecord(req.user, req.params.id, req.params.module);
    const archived = req.body.archived !== false;
    if (archived) {
      // Linked history must remain readable. Archive dependent records first.
      const refs = [
        'buyer',
        'supplier',
        'contact',
        'product',
        'inquiry',
        'quotation',
        'order',
        'sample',
        'dispatch',
      ];
      const linked = await Record.exists({
        _id: { $ne: record._id },
        archived: false,
        $or: [
          ...refs.map((k) => ({ [`data.${k}`]: String(record._id) })),
          { 'data.items.product': String(record._id) },
        ],
      });
      if (linked)
        fail(
          'This record has active linked records. Archive those first; business history is preserved.',
        );
    }
    if (!archived)
      await import('../services/recordService.js').then((s) =>
        s.validateData(record.module, record.data, req.user, record),
      );
    record.archived = archived;
    record.version++;
    record.updatedBy = req.user._id;
    await record.save();
    await audit(req.user, archived ? 'Archived' : 'Restored', record);
  });
  res.json({
    message:
      req.body.archived === false
        ? 'Record restored.'
        : 'Record archived. Its history is preserved.',
  });
}
export async function convert(req, res) {
  const result = await businessWrite(async () => {
    const source = await readableRecord(req.user, req.params.id, req.params.module);
    if (source.archived) fail('Restore this record before converting.');
    if (source.data.conversion)
      fail('This record was already converted. Open its linked record.', 409);
    let target, convertedContact;
    if (source.module === 'leads') {
      let buyer;
      if (source.data.buyer) buyer = await readableRecord(req.user, source.data.buyer, 'buyers');
      else {
        const candidates = await Record.find({
          module: 'buyers',
          archived: false,
          'data.name': {
            $regex: `^${source.data.companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
            $options: 'i',
          },
        });
        buyer = candidates.find(
          (r) => (r.data.country || '').toLowerCase() === (source.data.country || '').toLowerCase(),
        );
        if (buyer) await readableRecord(req.user, buyer._id, 'buyers');
        else
          buyer = await createRecord(
            'buyers',
            {
              name: source.data.companyName,
              country: source.data.country || req.body.country,
              status: 'Prospect',
              source: source.data.source,
              exhibitionName: source.data.exhibitionName,
              contactName: source.data.contactName,
              contactDesignation: source.data.contactDesignation,
              contactCountryCode: source.data.contactCountryCode,
              contactPhone: source.data.contactPhone,
              contactEmail: source.data.contactEmail,
              assignedTo: source.data.assignedTo,
              notes: source.data.requirement,
            },
            req.user,
          );
      }
      if (source.data.contactName) {
        const contact =
          buyer.data.primaryContact && buyer.data.contactName === source.data.contactName
            ? await readableRecord(req.user, buyer.data.primaryContact, 'contacts')
            : await syncBuyerContact(buyer, req.user, source.data);
        if (contact) convertedContact = String(contact._id);
      }
      target = buyer;
    } else if (source.module === 'inquiries') {
      target = await createRecord(
        'quotations',
        {
          ...source.data,
          inquiry: String(source._id),
          status: 'Draft',
          currency: source.data.currency || 'INR',
          date: new Date().toISOString().slice(0, 10),
        },
        req.user,
      );
    } else if (source.module === 'quotations') {
      if (source.data.status !== 'Accepted') fail('Accept the quotation before creating an order.');
      target = await createRecord(
        'orders',
        {
          ...source.data,
          quotation: String(source._id),
          status: 'Order Received',
          date: new Date().toISOString().slice(0, 10),
        },
        req.user,
      );
    } else fail('Conversion is not available for this module.');
    source.history.push({
      version: source.version,
      data: source.data,
      changedAt: new Date(),
      changedBy: String(req.user._id),
    });
    source.data = {
      ...source.data,
      conversion: { module: target.module, id: String(target._id), code: target.code },
      ...(convertedContact ? { contact: convertedContact } : {}),
      ...(source.module === 'leads'
        ? { buyer: String(target._id), status: 'Converted to Customer' }
        : source.module === 'inquiries'
          ? { status: 'Quotation Preparation' }
          : {}),
    };
    source.version++;
    source.updatedBy = req.user._id;
    await source.save();
    await audit(req.user, `Converted to ${target.code}`, source);
    if (target.module === 'orders' && target.data.inquiry) {
      const inquiry = await readableRecord(req.user, target.data.inquiry, 'inquiries');
      await updateRecord(
        inquiry,
        { ...inquiry.data, status: 'Converted to Order' },
        req.user,
        inquiry.version,
      );
    }
    return target;
  });
  res.status(201).json(present(result));
}
