import fs from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { readSheet as readExcelFile } from 'read-excel-file/node';
import writeExcelFile from 'write-excel-file/node';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { modules, fieldVisible, normalizeBusinessData } from '../../shared/modules.js';
import { Record, Setting } from '../models/index.js';
import { readableRecord, recordScope } from '../middleware/auth.js';
import { createRecord, businessWrite, audit } from '../services/recordService.js';
import { accessibleRecords } from './analyticsController.js';
import { fail } from '../services/errors.js';
export const uploadRoot = path.resolve(process.env.UPLOAD_DIR || 'uploads');
export async function upload(req, res) {
  if (!req.file) fail('Choose a file (maximum 10 MB).');
  try {
    const record = await businessWrite(async () => {
      const r = await readableRecord(req.user, req.params.id, 'documents');
      if (r.archived) fail('Restore the document before uploading.');
      if (r.data.file) fail('Create a new document record for a new file version.');
      r.history.push({
        version: r.version,
        data: r.data,
        changedAt: new Date(),
        changedBy: String(req.user._id),
      });
      r.data = {
        ...r.data,
        file: {
          storedName: req.file.filename,
          originalName: path.basename(req.file.originalname),
          size: req.file.size,
          mime: req.file.mimetype,
        },
      };
      r.version++;
      r.updatedBy = req.user._id;
      await r.save();
      await audit(req.user, 'Uploaded file', r);
      return r;
    });
    res.json(record);
  } catch (error) {
    await fs.unlink(req.file.path).catch(() => {});
    throw error;
  }
}
export async function download(req, res) {
  const record = await readableRecord(req.user, req.params.id, 'documents'),
    file = record.data.file;
  if (!file) fail('No file is attached.', 404);
  const full = path.join(uploadRoot, path.basename(file.storedName));
  if (
    req.query.preview === 'true' &&
    ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'].includes(file.mime)
  ) {
    res.setHeader('Content-Type', file.mime);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="preview${path.extname(file.originalName).replace(/[^.a-z0-9]/gi, '')}"`,
    );
    res.sendFile(full);
  } else res.download(full, file.originalName);
}
export async function quotationPdf(req, res) {
  const record = await readableRecord(req.user, req.params.id, 'quotations'),
    d = record.data;
  const buyer = await readableRecord(req.user, d.buyer, 'buyers');
  const company = (await Setting.findOne({ key: 'company' }))?.value || {
    name: 'Jenex Global Private Limited',
  };
  const pdf = new PDFDocument({ size: 'A4', margin: 45, bufferPages: true });
  res.type('pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${record.code}-v${record.version}.pdf"`,
  );
  pdf.pipe(res);
  pdf.fontSize(23).fillColor('#153b50').text(company.name);
  pdf
    .fontSize(10)
    .fillColor('#475569')
    .text(company.address || company.city || '')
    .text(company.email || '')
    .moveDown();
  pdf.fontSize(18).fillColor('#111827').text('QUOTATION');
  pdf
    .fontSize(10)
    .text(
      `${record.code} | Revision ${record.version} | Date: ${d.date || record.createdAt.toISOString().slice(0, 10)}`,
    )
    .moveDown();
  pdf.font('Helvetica-Bold').text(`Prepared for: ${buyer.data.name}`);
  pdf
    .font('Helvetica')
    .text([buyer.data.address, buyer.data.city, buyer.data.country].filter(Boolean).join(', '))
    .moveDown();
  for (const item of d.items) {
    if (pdf.y > 650) pdf.addPage();
    pdf
      .font('Helvetica-Bold')
      .text(`${item.productName}${item.variant ? ` - ${item.variant}` : ''}`);
    pdf
      .font('Helvetica')
      .text(
        `${item.quantity} ${item.unit} x ${d.currency} ${item.unitPrice.toFixed(2)} = ${d.currency} ${item.total.toFixed(2)}`,
      )
      .moveDown(0.5);
  }
  pdf
    .moveDown()
    .text(`Subtotal: ${d.currency} ${d.subtotal.toFixed(2)}`)
    .text(`Packaging and other charges: ${d.currency} ${d.additionalCharges.toFixed(2)}`)
    .text(`Tax (${d.taxRate || 0}%): ${d.currency} ${d.tax.toFixed(2)}`);
  pdf
    .font('Helvetica-Bold')
    .fontSize(14)
    .text(`Grand total: ${d.currency} ${d.total.toFixed(2)}`)
    .moveDown();
  pdf.font('Helvetica').fontSize(10);
  for (const [label, key] of [
    ['Incoterm', 'incoterm'],
    ['Valid until', 'validUntil'],
    ['Delivery lead time', 'leadTime'],
    ['Payment terms', 'paymentTerms'],
    ['Destination', 'destination'],
    ['Remarks', 'remarks'],
  ])
    if (d[key]) pdf.text(`${label}: ${d[key]}`).moveDown(0.3);
  if (company.quotationFooter) pdf.moveDown().text(company.quotationFooter);
  pdf.end();
}
export async function exportModule(req, res) {
  const module = req.params.module;
  if (!modules[module]) fail('Unknown module.', 404);
  const records = await Record.find({
    module,
    archived: false,
    ...(await recordScope(req.user, module)),
  }).lean();
  const fields = modules[module].fields.filter((f) => !['items', 'receipts'].includes(f.type));
  const headers = ['Record ID', ...fields.map((f) => f.label), 'Total', 'Products / receipts'];
  const rows = records.map((r) => [
    r.code,
    ...fields.map((f) => normalizeBusinessData(module, r.data)[f.name] ?? ''),
    r.data.total ?? '',
    JSON.stringify(r.data.items || r.data.receipts || []),
  ]);
  if (req.query.format === 'csv') {
    res.type('text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${module}.csv"`);
    res.send(stringify([headers, ...rows], { escape_formulas: true }));
  } else {
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${module}.xlsx"`);
    res.send(
      await writeExcelFile(
        [
          headers.map((value) => ({ value, fontWeight: 'bold' })),
          ...rows.map((row) =>
            row.map((value) => ({
              value: typeof value === 'object' ? JSON.stringify(value) : value,
              type:
                typeof value === 'number' ? Number : typeof value === 'boolean' ? Boolean : String,
            })),
          ),
        ],
        { sheet: modules[module].label },
      ).toBuffer(),
    );
  }
}
const allowedImports = ['buyers', 'suppliers', 'products'];
async function validateImportRows(module, rows) {
  if (!allowedImports.includes(module))
    fail('Import is supported for buyers, suppliers and products.');
  const existing = await Record.find({ module, archived: false }).lean(),
    seen = new Set();
  return rows.map((input, index) => {
    const data = {};
    const errors = [];
    for (const f of modules[module].fields) {
      let v = input[f.name];
      if (v === undefined) v = input[f.label];
      if (v !== undefined && v !== null && v !== '') data[f.name] = String(v).trim();
    }
    Object.assign(data, normalizeBusinessData(module, data));
    if (!data.status)
      data.status =
        module === 'buyers' ? 'Prospect' : module === 'suppliers' ? 'Under Review' : 'Inactive';
    for (const f of modules[module].fields) {
      const v = data[f.name];
      if (!fieldVisible(f, data)) continue;
      if (f.required && !v) errors.push(`${f.label} is required`);
      if (v && f.type === 'select' && !f.options.includes(v)) errors.push(`Invalid ${f.label}`);
      if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
        errors.push('Invalid email');
      if (v && f.type === 'url' && !/^https?:\/\/[^\s]+$/i.test(v))
        errors.push('Website must start with http:// or https://');
      if (f.type === 'reference' && v && !/^[a-f\d]{24}$/i.test(v))
        errors.push(`${f.label} requires a record ID`);
    }
    if (
      module === 'buyers' &&
      ['contactDesignation', 'contactCountryCode', 'contactPhone', 'contactEmail'].some(
        (key) => data[key],
      ) &&
      !data.contactName
    )
      errors.push('Contact person name is required with contact details');
    const key = `${data.name?.toLowerCase()}|${(data.country || data.category || '').toLowerCase()}|${(data.variant || '').toLowerCase()}`;
    if (
      seen.has(key) ||
      existing.some(
        (r) =>
          `${r.data.name?.toLowerCase()}|${(r.data.country || r.data.category || '').toLowerCase()}|${(r.data.variant || '').toLowerCase()}` ===
          key,
      )
    )
      errors.push('Duplicate record');
    seen.add(key);
    return { row: index + 2, data, errors };
  });
}
export async function previewImport(req, res) {
  if (!req.file) fail('Choose a CSV or XLSX file.');
  try {
    let sheet;
    if (req.file.originalname.toLowerCase().endsWith('.csv'))
      sheet = parse(await fs.readFile(req.file.path, 'utf8'), {
        bom: true,
        skip_empty_lines: true,
        max_record_size: 100000,
      });
    else if (req.file.originalname.toLowerCase().endsWith('.xlsx'))
      sheet = await readExcelFile(req.file.path);
    else fail('Choose a .csv or .xlsx file.');
    if (!sheet?.length) fail('The workbook is empty.');
    if (sheet.length > 1001) fail('Import at most 1,000 rows at a time.');
    const headers = sheet[0].map(String),
      rows = sheet
        .slice(1)
        .filter((row) => row.some((value) => value !== null && value !== ''))
        .map((row) => Object.fromEntries(headers.map((h, j) => [h, row[j] ?? ''])));
    res.json({ rows: await validateImportRows(req.params.module, rows) });
  } finally {
    await fs.unlink(req.file.path).catch(() => {});
  }
}
export async function commitImport(req, res) {
  if (!Array.isArray(req.body.rows) || !req.body.rows.length || req.body.rows.length > 1000)
    fail('Choose 1–1,000 rows.');
  const results = await businessWrite(async () => {
    const checked = await validateImportRows(req.params.module, req.body.rows);
    if (checked.some((r) => r.errors.length))
      fail('The import contains invalid or duplicate rows. Preview it again.', 409);
    const created = [];
    for (const row of checked) {
      try {
        const r = await createRecord(req.params.module, row.data, req.user);
        created.push({ row: row.row, code: r.code });
      } catch (error) {
        return {
          created,
          error: `Row ${row.row}: ${error.message}. Earlier successful rows were saved; do not retry the entire file.`,
        };
      }
    }
    return { created };
  });
  res.json(results);
}
export async function backup(req, res) {
  const records = await accessibleRecords(req.user),
    company = (await Setting.findOne({ key: 'company' }))?.value || {};
  res.type('json');
  res.setHeader('Content-Disposition', 'attachment; filename="jenex-business-export.json"');
  res.json({
    schemaVersion: 1,
    exportedAt: new Date(),
    company,
    records,
    note: 'Business record export. Files, users and sessions are excluded. Use mongodump and copy uploads for a full backup.',
  });
}
