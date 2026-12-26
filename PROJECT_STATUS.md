# Jenex Global CRM — resume here

Last updated: **26 December 2026**.

## User decisions

- Build the integrated Jenex Global business CRM from `REQUIREMENTS.txt`.
- Use **MongoDB + Express + React + Node.js**. The user explicitly replaced the initial SQLite suggestion with MongoDB.
- Keep the backend organized in MVC folders and ordinary changes easy.
- Maintain Markdown handoff files so another chat can resume without losing context.
- Main project: `F:\pp\JENEX_CRM_PROJECT`.
- Do not seed the real database with fake business records or default credentials.
- Password minimum is **6 characters**, as requested, for administrator setup and user creation/reset. Six-digit numeric passwords are accepted; five-character passwords are rejected.
- User requested network access on port **4444**. `.env`, defaults, example configuration and Vite API proxy now use 4444; API binds to `0.0.0.0`. Current Wi-Fi address is `10.21.210.106`. Start using `npm start`; network URL is `http://10.21.210.106:4444`.

## Current state

### CRM Correction.txt — implemented 26 December 2026

The user authorized applying the 10 corrections from `F:\pdfs\CRM Correction.txt` to this project. All 10 are implemented locally:

1. Leads: Instagram and Facebook added; standalone Indus Food Exhibition removed. Trade Exhibition conditionally requires its name and displays it with the source in lists, profiles and source reports.
2. Leads: contact designation added.
3. Leads: contact country code and mobile / WhatsApp added.
4. Leads: contact email added. New lead contacts can be typed directly; existing contact selection is retained separately.
5. Leads: product interest now uses the 14 requested categories, with a conditional required Other product name for Others.
6. Buyers: inline contact name, designation, country code, mobile and email added. A linked contact is created automatically and synchronized when these buyer fields change. Additional company contacts remain supported.
7. Buyers: Hotel, Restaurant, Cloud Kitchen and Canteen added.
8. Buyers: same social sources and exhibition-name behavior as Leads.
9. Inquiries: product lines use Product category with the same requested categories, including Others.
10. Inquiries: Variant entry replaced with Product name. Category and typed name persist through inquiry → quotation → order → dispatch. Typed lines do not require or silently create Product Master records.

Supporting integration changes: lead conversion carries contact and exhibition details into the buyer and linked contact; manual products have a stable category/name/variant/unit identity so independent dispatch quantity checks remain correct. Exports include the new fields. Existing catalog-linked products are still supported. Old Indus Food Exhibition sources and free-text lead product interests are normalized when displayed/edited, preserving original history snapshots. No production data migration/reset was performed.

Verification after corrections: **16 API tests passed** (15 workflow subtests plus parent), React production build passed, and headless Chromium workflow passed with the corrected Lead/Buyer/Inquiry forms, Others input, conversions, refresh persistence and mobile navigation. Screenshot of the corrected inquiry form: `artifacts/corrected-inquiry-form.png` (test data only). Tests use disposable MongoDB databases. Changes have not been committed or pushed to GitHub.

- Git initialized on branch `main` with origin `https://github.com/meet-patel13/jenex-crm.git` for the user-requested GitHub upload. `.env`, private uploads, dependencies and generated files are excluded. Scope is source upload only; live hosting was not requested.
- Git ignore review: `.env` was absent from the original initial commit; `.env.example` and `.gitignore` are intentionally tracked. Ignore rules also exclude `.env.*` variants while retaining `.env.example`. The user explicitly authorized replacing the initial commit and rewriting GitHub `main` with this correction.
- Before future pushes, ask the user for approval, inspect staged filenames and tracked ignored files, and verify `.env`, private uploads and generated files are excluded. Never force-add ignored private files. Preserve real local configuration and data.

A working local application has been implemented. MongoDB Windows service is running at `127.0.0.1:27017`. Dependencies are installed and a production frontend build exists in `dist/`. The combined app was started at **http://127.0.0.1:4444**; if that process stops, restart with `npm start`.

The real database is `jenex_crm`. First-time setup creates the administrator through the browser; no production user account was created by the agent. Test accounts and fixtures were created only in disposable randomly named `jenex_crm_test_*` databases and removed by the tests.

## Implemented modules

- Authentication, first administrator setup, users, roles, deactivation and optional employee module permissions.
- Buyers and suppliers with multiple contacts and linked company history.
- Leads and lead-to-buyer conversion that reuses an existing company where appropriate.
- Product master with editable availability and the requested company catalogue suggestions. Suggestions are not inserted automatically.
- Multiple-product inquiries and inquiry-to-quotation conversion.
- Activities, follow-ups, overdue/today/upcoming task displays and combined record timeline.
- Samples, stages and feedback.
- Multi-product quotations, server-calculated totals, currencies, charges/tax, preserved revisions and downloadable PDF.
- Accepted quotation-to-order conversion; related inquiry status updates to Converted to Order.
- Orders, supplier price history, procurement/production coordination.
- Partial dispatches with remaining-quantity validation.
- Receivables with dated payment receipts, balance calculation, overdue status and overpayment/invoice-limit validation.
- Private document upload/download and supported previews.
- Universal search, filters, actual-data dashboard and business reports.
- XLSX/CSV module exports, CSV report exports, administrator import preview and duplicate protection for buyers/suppliers/products.
- Settings, JSON business export, activity audit, archives and restoration safeguards.
- Responsive desktop/mobile interface with sidebar navigation.

## Verification actually completed

- `npm test`: **16 tests passed** (15 workflow subtests plus parent), no failures, against real isolated MongoDB and HTTP endpoints.
- Password change verified: five characters rejected during setup; generated six-digit passwords accepted for setup and user creation/login. `npm test` and `npm run build` passed again after this change.
- Verified buyer/contact/inquiry creation, communication, follow-up and samples; quotation totals/history/PDF; order conversion; supplier/procurement; partial dispatch limits; invoice/receipt balances; dashboard/reports; CSV/XLSX exports/imports; document upload/download; role scopes/deactivation; cross-company contact rejection; archive dependencies.
- Persistence test stops the API, disconnects/reconnects MongoDB, starts the API again, and verifies the order plus saved login session remain available.
- `npm run build`: **passed**; React production bundle generated.
- `npm run test:browser`: **passed** in the final headless Chromium run: real React administrator setup, buyer/contact/product/inquiry forms, quotation revision, order conversion, refresh persistence and desktop/mobile navigation/layout. No unhandled browser errors.
- Desktop screenshot visually inspected: `artifacts/dashboard-desktop.png`. Mobile screenshot: `artifacts/buyers-mobile.png`. Screenshots show disposable test fixtures, not production data.
- `npm audit --omit=dev --json`: **0 known production dependency vulnerabilities** at verification time. Mongoose updated to 9.13.4; ExcelJS replaced; spreadsheet writer pinned to 4.1.1 to avoid advisories in later transitive dependencies.

## How to resume

1. Read this file, `README.md`, `docs/ARCHITECTURE.md` and `REQUIREMENTS.txt`.
2. Inspect current files and running servers before changing code. Do not overwrite business data or reset MongoDB.
3. Use `npm run dev`: web `http://127.0.0.1:5173`, API port 4444.
4. Or use `npm start` after building: combined app `http://127.0.0.1:4444`.
5. MongoDB Compass connection: `mongodb://127.0.0.1:27017/jenex_crm`.
6. Run relevant checks after business-rule changes. Browser checks require Playwright Chromium; on another machine use `npx playwright install chromium` once if missing.
7. Update this file whenever implementation, verification or limitations change.

## Where to change things

| Change | File |
| --- | --- |
| Business fields, statuses, catalogue | `shared/modules.js` |
| MongoDB models and indexes | `server/models/index.js` |
| Validation, totals, record history | `server/services/recordService.js` |
| Permissions and record visibility | `server/middleware/auth.js` |
| Conversions and record endpoints | `server/controllers/recordController.js` |
| Dashboard, reports and search | `server/controllers/analyticsController.js` |
| Documents, spreadsheets and PDFs | `server/controllers/fileController.js` |
| Reusable edit/create form | `client/src/components/RecordForm.jsx` |
| Lists and linked profiles | `client/src/pages/RecordsPage.jsx` |
| Navigation and application shell | `client/src/App.jsx` |
| Design and responsiveness | `client/src/styles.css` |

## Remaining configuration and practical limits

- No cloud deployment, domain, HTTPS, external email, SMS or WhatsApp delivery is configured. Quotation Sent records business status; users send downloaded PDFs through their usual email tool. In-app follow-up lists work without external messaging.
- Schedule reminders through Follow-ups. Next-follow-up date fields on other records store the date but do not create a separate reminder task automatically.
- Run **one API process**. Writes are serialized within it. Before multiple replicas, add replica-set transactions, idempotency and distributed coordination. Cross-document conversions/imports/audits are not fully transactional on standalone MongoDB; infrastructure failure may require checking partial progress.
- Business export excludes users/sessions and document file bytes. For full recovery use `mongodump` plus uploads. A complete restore UI is not provided.
- Search/reports and linked-profile loading use scoped records in memory. Add pagination, MongoDB aggregation and dedicated search indexes for large datasets.
- Password reset is administrator-managed; no email recovery flow. PDF non-Latin text needs an appropriate font configuration. Files are on local disk, not cloud storage.
- No exchange-rate conversion or full accounting ledger is implemented. Amounts round to two decimal places; this is basic business tracking rather than an accounting engine.
- Production hosting needs secured database credentials, HTTPS and a backup policy; see `docs/DEPLOYMENT.md`.

These limits are documented rather than presented as configured external features.
