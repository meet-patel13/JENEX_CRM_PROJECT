import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { randomBytes, randomInt } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { readSheet as readExcelFile } from 'read-excel-file/node';
import writeExcelFile from 'write-excel-file/node';

test('Connected CRM workflows, persistence and permissions', { timeout: 120000 }, async (t) => {
  // Never point this test at the business database. Use a unique disposable database.
  const dbName = `jenex_crm_test_${randomBytes(8).toString('hex')}`;
  const uri = `mongodb://127.0.0.1:27017/${dbName}`;
  const uploads = await fs.mkdtemp(path.join(os.tmpdir(), 'jenex-test-'));
  process.env.UPLOAD_DIR = uploads;
  const { createApp } = await import('../server/app.js');
  const { User, Record, Session, Setting, Counter, SetupLock, Audit } =
    await import('../server/models/index.js');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
  await Promise.all(
    [User, Record, Session, Setting, Counter, SetupLock, Audit].map((m) => m.init()),
  );
  let server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  let base = `http://127.0.0.1:${server.address().port}/api`;
  const admin = {},
    employee = {},
    manager = {};
  const password = String(randomInt(100000, 1000000));
  async function request(
    url,
    { method = 'GET', body, actor = admin, expected = 200, raw = false } = {},
  ) {
    const isForm = body instanceof FormData;
    const response = await fetch(base + url, {
      method,
      headers: {
        ...(actor.cookie ? { Cookie: actor.cookie } : {}),
        ...(actor.csrf ? { 'X-CSRF-Token': actor.csrf } : {}),
        ...(!isForm && body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
    const payload = raw ? Buffer.from(await response.arrayBuffer()) : await response.json();
    assert.equal(
      response.status,
      expected,
      `${method} ${url}: ${raw ? payload.toString().slice(0, 100) : JSON.stringify(payload)}`,
    );
    if (payload.csrf) {
      actor.csrf = payload.csrf;
      actor.cookie = response.headers.getSetCookie()[0]?.split(';')[0] || actor.cookie;
      actor.user = payload.user;
    }
    return payload;
  }
  const create = (module, data, options = {}) =>
    request(`/records/${module}`, { method: 'POST', body: { data }, expected: 201, ...options });
  const update = (record, data) =>
    request(`/records/${record.module}/${record._id}`, {
      method: 'PUT',
      body: { data: { ...record.data, ...data }, version: record.version },
    });
  let buyer, product, inquiry, quote, order, supplier, employeeUser, doc;
  try {
    await t.test('First administrator setup and authentication', async () => {
      assert.equal((await request('/auth/setup')).needsSetup, true);
      await request('/auth/setup', {
        method: 'POST',
        body: { name: 'Test Administrator', email: 'admin@example.test', password: '12345' },
        expected: 400,
      });
      await request('/auth/setup', {
        method: 'POST',
        body: { name: 'Test Administrator', email: 'admin@example.test', password },
        expected: 201,
      });
      assert.equal(admin.user.role, 'Administrator');
      await request('/auth/setup', {
        method: 'POST',
        body: { name: 'Second', email: 'second@example.test', password },
        expected: 409,
      });
      await request('/auth/me', { actor: {}, expected: 401 });
      await request('/settings', {
        method: 'PUT',
        actor: { cookie: admin.cookie },
        body: { name: 'Unsafe' },
        expected: 403,
      });
      await request('/auth/login', {
        method: 'POST',
        body: { email: 'admin@example.test', password: 'wrong' },
        expected: 401,
      });
    });
    await t.test('Buyer, multiple contacts, duplicate prevention and products', async () => {
      buyer = await create('buyers', {
        name: 'Workflow Test Buyer',
        country: 'India',
        email: 'buyer@example.test',
        status: 'Active',
      });
      await create('contacts', {
        name: 'Buyer Contact A',
        buyer: buyer._id,
        email: 'a@example.test',
      });
      await create('contacts', {
        name: 'Buyer Contact B',
        buyer: buyer._id,
        email: 'b@example.test',
      });
      const other = await create('buyers', {
        name: 'Other Test Buyer',
        country: 'India',
        status: 'Prospect',
      });
      const otherContact = await create('contacts', {
        name: 'Other company contact',
        buyer: other._id,
      });
      await create(
        'activities',
        { name: 'Invalid cross-company call', buyer: buyer._id, contact: otherContact._id },
        { expected: 400 },
      );
      await request(`/records/contacts/${otherContact._id}/archive`, { method: 'POST', body: {} });
      await request(`/records/buyers/${other._id}/archive`, { method: 'POST', body: {} });
      assert.equal((await request(`/records/contacts?buyer=${buyer._id}`)).length, 2);
      await create('buyers', { ...buyer.data }, { expected: 409 });
      product = await create('products', {
        name: 'Test Mango',
        category: 'Freeze-Dried Products',
        unit: 'kg',
        status: 'Available',
      });
      const inactive = await create('products', {
        name: 'Unavailable Test',
        category: 'Freeze-Dried Products',
        status: 'Inactive',
      });
      await create(
        'inquiries',
        {
          name: 'Invalid inquiry',
          buyer: buyer._id,
          status: 'New',
          items: [{ product: inactive._id, quantity: 1, unitPrice: 1, unit: 'kg' }],
        },
        { expected: 400 },
      );
    });
    const line = () => ({
      product: product._id,
      quantity: 100,
      unit: 'kg',
      unitPrice: 50,
      variant: '',
    });
    await t.test('Multiple inquiries, activity, follow-up and sample linked to buyer', async () => {
      inquiry = await create('inquiries', {
        name: 'Export Inquiry',
        buyer: buyer._id,
        country: 'India',
        items: [line()],
        currency: 'USD',
        date: '2026-12-10',
        status: 'New',
      });
      await create('inquiries', {
        name: 'Second Inquiry',
        buyer: buyer._id,
        items: [line()],
        currency: 'USD',
        status: 'Under Review',
      });
      await create('activities', {
        name: 'Product requirements discussed',
        buyer: buyer._id,
        inquiry: inquiry._id,
        type: 'Phone Call',
        outcome: 'Sample requested',
      });
      await create('followups', {
        name: 'Check sample feedback',
        buyer: buyer._id,
        inquiry: inquiry._id,
        date: '2020-01-01',
        status: 'Pending',
        type: 'Call',
      });
      await create('samples', {
        name: 'Mango sample',
        buyer: buyer._id,
        inquiry: inquiry._id,
        product: product._id,
        quantity: 0.5,
        status: 'Requested',
      });
      assert.equal((await request(`/records/inquiries?buyer=${buyer._id}`)).length, 2);
    });
    await t.test('Quotation conversion, totals, revision history and PDF', async () => {
      quote = await request(`/records/inquiries/${inquiry._id}/convert`, {
        method: 'POST',
        body: {},
        expected: 201,
      });
      assert.equal(quote.data.total, 5000);
      quote = await update(quote, {
        packagingCost: 100,
        otherCharges: 50,
        taxRate: 10,
        status: 'Accepted',
        paymentTerms: '50% advance',
      });
      assert.equal(quote.data.total, 5665);
      assert.equal(quote.history.length, 1);
      assert.equal(quote.history[0].data.total, 5000);
      await request(`/records/quotations/${quote._id}`, {
        method: 'PUT',
        body: { data: quote.data, version: 1 },
        expected: 409,
      });
      const pdf = await request(`/quotations/${quote._id}/pdf`, { raw: true });
      assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
      order = await request(`/records/quotations/${quote._id}/convert`, {
        method: 'POST',
        body: {},
        expected: 201,
      });
      assert.equal(order.data.total, 5665);
      await request(`/records/quotations/${quote._id}/convert`, {
        method: 'POST',
        body: {},
        expected: 409,
      });
      quote = await request(`/records/quotations/${quote._id}`);
      quote = await update(quote, { remarks: 'Retain conversion on edit' });
      assert.equal(quote.data.conversion.id, order._id);
      order = await update(order, { status: 'Confirmed' });
    });
    await t.test('Supplier, contacts, supplier pricing and procurement', async () => {
      supplier = await create('suppliers', {
        name: 'Test Manufacturer',
        country: 'India',
        status: 'Active',
      });
      await create('contacts', { name: 'Supplier Contact', supplier: supplier._id });
      await create('supplierPrices', {
        name: 'Manufacturer quote',
        supplier: supplier._id,
        product: product._id,
        inquiry: inquiry._id,
        unitPrice: 30,
        currency: 'USD',
      });
      await create('procurement', {
        name: 'Mango production',
        order: order._id,
        supplier: supplier._id,
        product: product._id,
        quantity: 100,
        status: 'In Production',
        quality: 'Pending',
        packagingStatus: 'Pending',
      });
    });
    await t.test('Partial dispatches and overdispatch protection', async () => {
      await create('dispatches', {
        name: 'First shipment',
        order: order._id,
        items: [{ ...line(), quantity: 40 }],
        date: '2026-12-10',
        status: 'Dispatched',
      });
      await create(
        'dispatches',
        {
          name: 'Too much',
          order: order._id,
          items: [{ ...line(), quantity: 61 }],
          date: '2026-12-10',
          status: 'Dispatched',
        },
        { expected: 400 },
      );
      await create('dispatches', {
        name: 'Remaining shipment',
        order: order._id,
        items: [{ ...line(), quantity: 60 }],
        date: '2026-12-10',
        status: 'Dispatched',
      });
      await request(`/records/orders/${order._id}`, {
        method: 'PUT',
        body: {
          data: { ...order.data, items: [{ ...line(), quantity: 200 }] },
          version: order.version,
        },
        expected: 400,
      });
    });
    await t.test('Invoice balances, receipt history, overpayment and currency checks', async () => {
      const invoice = await create('payments', {
        name: 'INV-TEST',
        order: order._id,
        currency: 'USD',
        invoiceAmount: 5665,
        dueDate: '2020-01-01',
        receipts: [{ amount: 1000, date: '2026-12-10', reference: 'TEST-TRANSFER' }],
      });
      assert.equal(invoice.data.balance, 4665);
      assert.equal(invoice.data.status, 'Overdue');
      await create(
        'payments',
        {
          name: 'Too much invoice',
          order: order._id,
          currency: 'USD',
          invoiceAmount: 1,
          dueDate: '2026-12-30',
        },
        { expected: 400 },
      );
      await request(`/records/payments/${invoice._id}`, {
        method: 'PUT',
        body: {
          data: {
            ...invoice.data,
            receipts: [{ amount: 6000, date: '2026-12-10', reference: 'OVERPAY' }],
          },
          version: invoice.version,
        },
        expected: 400,
      });
      const paid = await update(invoice, {
        receipts: [
          ...invoice.data.receipts,
          { amount: 4665, date: '2026-12-10', reference: 'BALANCE' },
        ],
      });
      assert.equal(paid.data.status, 'Paid');
      assert.equal(paid.history.length, 1);
    });
    await t.test('Dashboard, reports and universal search use saved records', async () => {
      const dash = await request('/dashboard');
      assert.equal(dash.stats['Total Buyers'], 1);
      assert.equal(dash.stats['Overdue Follow-ups'], 1);
      assert.equal(dash.sales.orders[0].value, 5665);
      assert.ok((await request('/reports'))['Monthly Sales'].length);
      assert.ok((await request('/search?q=Mango')).length);
      const csv = await request('/records/buyers/export?format=csv', { raw: true });
      assert.ok(csv.toString().includes('Workflow Test Buyer'));
      const xlsx = await request('/records/buyers/export', { raw: true });
      assert.equal((await readExcelFile(xlsx)).length, 2);
    });
    await t.test(
      'Document upload, authenticated download and file version protection',
      async () => {
        doc = await create('documents', {
          name: 'Test Specification',
          buyer: buyer._id,
          inquiry: inquiry._id,
          category: 'Product Specification',
        });
        const form = new FormData();
        form.append(
          'file',
          new Blob(['Workflow test document'], { type: 'text/plain' }),
          'specification.txt',
        );
        await request(`/documents/${doc._id}/file`, { method: 'POST', body: form });
        assert.equal(
          (await request(`/documents/${doc._id}/file`, { raw: true })).toString(),
          'Workflow test document',
        );
        await request(`/documents/${doc._id}/file`, { actor: {}, expected: 401 });
      },
    );
    await t.test('Excel/CSV preview, validation and duplicate-safe imports', async () => {
      const form = new FormData();
      form.append(
        'file',
        new Blob(['Company name,Country\nImported Test Buyer,UAE\nWorkflow Test Buyer,India']),
        'buyers.csv',
      );
      const preview = await request('/records/buyers/import/preview', {
        method: 'POST',
        body: form,
      });
      assert.equal(preview.rows.length, 2);
      assert.ok(preview.rows[1].errors.includes('Duplicate record'));
      await request('/records/buyers/import/commit', {
        method: 'POST',
        body: { rows: preview.rows.map((r) => r.data) },
        expected: 409,
      });
      const committed = await request('/records/buyers/import/commit', {
        method: 'POST',
        body: { rows: [preview.rows[0].data] },
      });
      assert.equal(committed.created.length, 1);
      await request('/records/buyers/import/commit', {
        method: 'POST',
        body: { rows: [preview.rows[0].data] },
        expected: 409,
      });
      const buffer = await writeExcelFile(
        [
          ['Product name', 'Product category'],
          ['Imported product', 'Freeze-Dried Products'],
        ].map((row) => row.map((value) => ({ value, type: String }))),
      ).toBuffer();
      const xlsx = new FormData();
      xlsx.append('file', new Blob([buffer]), 'products.xlsx');
      const xp = await request('/records/products/import/preview', { method: 'POST', body: xlsx });
      assert.equal(xp.rows[0].data.status, 'Inactive');
    });
    await t.test(
      'Employee scope, cross-buyer checks, module permissions and manager restrictions',
      async () => {
        employeeUser = await request('/users', {
          method: 'POST',
          body: {
            name: 'Employee Test',
            email: 'employee@example.test',
            password,
            role: 'Employee',
          },
        });
        await request('/auth/login', {
          method: 'POST',
          body: { email: employeeUser.email, password },
          actor: employee,
        });
        await request(`/records/buyers/${buyer._id}`, { actor: employee, expected: 403 });
        assert.equal((await request('/search?q=Workflow', { actor: employee })).length, 0);
        assert.equal((await request('/dashboard', { actor: employee })).stats['Total Buyers'], 0);
        buyer = await update(buyer, { assignedTo: employeeUser._id });
        assert.equal((await request('/records/inquiries', { actor: employee })).length, 2);
        await request('/users', { method: 'POST', actor: employee, body: {}, expected: 403 });
        await create(
          'products',
          { name: 'Forbidden', category: 'Freeze-Dried Products', status: 'Available' },
          { actor: employee, expected: 403 },
        );
        await create(
          'buyers',
          {
            name: 'Forbidden reassignment',
            country: 'India',
            status: 'Active',
            assignedTo: admin.user._id,
          },
          { actor: employee, expected: 403 },
        );
        await request('/users', {
          method: 'POST',
          body: { name: 'Manager Test', email: 'manager@example.test', password, role: 'Manager' },
        });
        await request('/auth/login', {
          method: 'POST',
          body: { email: 'manager@example.test', password },
          actor: manager,
        });
        await request('/users', { method: 'POST', actor: manager, body: {}, expected: 403 });
        await request('/users/' + employeeUser._id, {
          method: 'PUT',
          body: { ...employeeUser, permissions: ['buyers'] },
        });
        await request('/records/inquiries', { actor: employee, expected: 403 });
        await request('/users/' + employeeUser._id, {
          method: 'PUT',
          body: { ...employeeUser, active: false },
        });
        await request('/auth/me', { actor: employee, expected: 401 });
      },
    );
    await t.test('Lead conversion, archives and export', async () => {
      const lead = await create('leads', {
        name: 'New opportunity',
        companyName: 'Test Lead Company',
        country: 'UAE',
        status: 'New Lead',
      });
      const converted = await request(`/records/leads/${lead._id}/convert`, {
        method: 'POST',
        body: {},
        expected: 201,
      });
      assert.equal(converted.module, 'buyers');
      await request(`/records/leads/${lead._id}/convert`, {
        method: 'POST',
        body: {},
        expected: 409,
      });
      await request(`/records/buyers/${buyer._id}/archive`, {
        method: 'POST',
        body: {},
        expected: 400,
      });
      const backup = await request('/backup');
      assert.ok(backup.records.length > 10);
      assert.equal(backup.users, undefined);
    });
    await t.test(
      'Correction: source names, conditional details, buyer contact sync and lead conversion',
      async () => {
        const leadData = {
          name: 'Exhibition opportunity',
          companyName: 'Correction Company',
          country: 'India',
          status: 'New Lead',
          source: 'Trade Exhibition',
          exhibitionName: 'Indusfood',
          productInterest: 'Others',
          otherProductInterest: 'Custom ingredient',
          contactName: 'Priyank',
          contactDesignation: 'Purchase Manager',
          contactCountryCode: '+91',
          contactPhone: '9876543210',
          contactEmail: 'priyank@example.test',
        };
        await create('leads', { ...leadData, exhibitionName: '' }, { expected: 400 });
        await create('leads', { ...leadData, otherProductInterest: '' }, { expected: 400 });
        await create('leads', { ...leadData, contactEmail: 'invalid' }, { expected: 400 });
        const lead = await create('leads', leadData);
        let converted = await request(`/records/leads/${lead._id}/convert`, {
          method: 'POST',
          body: {},
          expected: 201,
        });
        assert.equal(converted.data.exhibitionName, 'Indusfood');
        assert.equal(converted.data.contactDesignation, 'Purchase Manager');
        const contacts = await request(`/records/contacts?buyer=${converted._id}`);
        assert.equal(contacts.length, 1);
        assert.equal(contacts[0].data.email, leadData.contactEmail);
        assert.equal((await request(`/records/leads/${lead._id}`)).data.contact, contacts[0]._id);
        converted = await update(converted, {
          contactPhone: '9123456789',
          category: 'Cloud Kitchen',
        });
        assert.equal(
          (await request(`/records/contacts/${contacts[0]._id}`)).data.phone,
          '9123456789',
        );
        assert.equal((await request(`/records/contacts?buyer=${converted._id}`)).length, 1);
        for (const category of ['Hotel', 'Restaurant', 'Canteen'])
          converted = await update(converted, { category });
        for (const source of ['Instagram', 'Facebook']) {
          const social = await create('leads', {
            ...leadData,
            name: source,
            source,
            productInterest: 'Millets',
          });
          assert.equal(social.data.source, source);
          assert.equal(social.data.exhibitionName, undefined);
          assert.equal(social.data.otherProductInterest, undefined);
        }
        // Old saved choices remain editable without altering historical snapshots.
        const old = await Record.create({
          module: 'leads',
          code: 'LEGACY-TEST',
          data: {
            ...leadData,
            source: 'Indus Food Exhibition',
            exhibitionName: undefined,
            productInterest: 'Mango powder',
            otherProductInterest: undefined,
          },
          createdBy: admin.user._id,
        });
        const edited = await update(old, { notes: 'Legacy edit' });
        assert.equal(edited.data.source, 'Trade Exhibition');
        assert.equal(edited.data.exhibitionName, 'Indusfood');
        assert.equal(edited.data.otherProductInterest, 'Mango powder');
        assert.equal(edited.history[0].data.source, 'Indus Food Exhibition');
        assert.ok(
          (await request('/reports'))['Leads by Source'].some(
            (row) => row.label === 'Trade Exhibition — Indusfood',
          ),
        );
      },
    );
    await t.test(
      'Correction: typed inquiry products survive quotation/order conversion and enforce dispatch quantities independently',
      async () => {
        const lines = [
          {
            category: 'Freeze-Dried Fruits',
            productName: 'Mango slices',
            quantity: 10,
            unit: 'kg',
            unitPrice: 20,
          },
          {
            category: 'Freeze-Dried Fruits',
            productName: 'Apple slices',
            quantity: 4,
            unit: 'kg',
            unitPrice: 10,
          },
          {
            category: 'Others',
            productName: 'Custom seasoning',
            quantity: 2,
            unit: 'kg',
            unitPrice: 30,
          },
        ];
        const data = {
          name: 'Category inquiry',
          buyer: buyer._id,
          items: lines,
          currency: 'USD',
          status: 'New',
        };
        await create(
          'inquiries',
          { ...data, items: [{ ...lines[0], productName: '' }] },
          { expected: 400 },
        );
        await create(
          'inquiries',
          { ...data, items: [{ ...lines[0], category: 'Invalid' }] },
          { expected: 400 },
        );
        const inquiry = await create('inquiries', data);
        assert.equal(inquiry.data.total, 300);
        assert.equal(inquiry.data.items[0].product, undefined);
        let quotation = await request(`/records/inquiries/${inquiry._id}/convert`, {
          method: 'POST',
          body: {},
          expected: 201,
        });
        quotation = await update(quotation, { status: 'Accepted' });
        let order = await request(`/records/quotations/${quotation._id}/convert`, {
          method: 'POST',
          body: {},
          expected: 201,
        });
        order = await update(order, { status: 'Confirmed' });
        assert.equal(order.data.items[2].productName, 'Custom seasoning');
        await create('dispatches', {
          name: 'Mango partial',
          order: order._id,
          items: [{ ...lines[0], quantity: 6 }],
          date: '2026-12-26',
          status: 'Dispatched',
        });
        await create('dispatches', {
          name: 'Apple full',
          order: order._id,
          items: [lines[1]],
          date: '2026-12-26',
          status: 'Dispatched',
        });
        await create(
          'dispatches',
          {
            name: 'Mango over',
            order: order._id,
            items: [{ ...lines[0], quantity: 5 }],
            date: '2026-12-26',
            status: 'Dispatched',
          },
          { expected: 400 },
        );
        const pdf = await request(`/quotations/${quotation._id}/pdf`, { raw: true });
        assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
      },
    );
    await t.test('Records and session survive API and database reconnection', async () => {
      await new Promise((resolve) => server.close(resolve));
      await mongoose.disconnect();
      await mongoose.connect(uri);
      server = createApp().listen(0, '127.0.0.1');
      await new Promise((resolve) => server.once('listening', resolve));
      base = `http://127.0.0.1:${server.address().port}/api`;
      const saved = await request(`/records/orders/${order._id}`);
      assert.equal(saved.data.total, 5665);
      assert.equal((await request('/auth/me')).user.email, 'admin@example.test');
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    assert.match(mongoose.connection.name, /^jenex_crm_test_[a-f0-9]{16}$/);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    const actual = path.resolve(uploads),
      root = path.resolve(os.tmpdir());
    assert.ok(
      actual.startsWith(root + path.sep) && path.basename(actual).startsWith('jenex-test-'),
    );
    await fs.rm(actual, { recursive: true, force: true });
  }
});
