# Jenex Global CRM

An integrated React, Express and MongoDB business workspace. The backend follows MVC; business rules are in services and the shared field catalog makes ordinary form changes straightforward.

## Run locally

Requirements: Node.js 22 or later, npm, and MongoDB Community Server running locally.

```powershell
cd F:\pp\jenex-crm
npm install
npm run dev
```

Open **http://127.0.0.1:5173**. The first screen lets you create your administrator account. No default password or fake business records are provided.

The default database is `mongodb://127.0.0.1:27017/jenex_crm`. MongoDB data persists independently of the API process. You can inspect it with MongoDB Compass using that connection string.

Optional: copy `.env.example` to `.env` to change database address or server port. Never commit `.env`. If changing the API port, update the Vite proxy in `vite.config.js` too.

## First business setup

For the built app, run `npm start` and open **http://localhost:4444**. The server listens on `0.0.0.0:4444` for local-network access. From another device on the same Wi-Fi, use **http://10.21.210.106:4444** (this PC's current Wi-Fi address; it may change). Windows Firewall must allow incoming connections to the app for other devices to connect.

1. Create the administrator account and save your password securely.
2. Check company details in Settings. These appear in quotation PDFs.
3. Add employees through User management. Assign roles and, optionally, employee module permissions.
4. Add products or use the suggested company catalogue. Suggestions start **Inactive**: confirm availability before using them.
5. Import existing buyers and suppliers using the downloaded templates and validation preview.
6. Add contacts inside each company profile, then record inquiries, conversations and follow-ups.

## Main workflows

- Leads and Buyers support Instagram, Facebook, and Trade Exhibition with a required exhibition name. The source is displayed as, for example, `Trade Exhibition — SIAL`.
- Enter a contact name, designation, country code, mobile and email directly in Lead/Buyer forms. Buyer inline details create a linked contact, and edits to those buyer fields update that contact. Other contacts can still be added through the company profile.
- Lead product interest uses the requested category dropdown; Others reveals a required product-name field. Inquiry lines use Product category and a typed Product name, including custom products under Others. These products carry through quotations, orders and dispatches without adding unconfirmed items to the Product Master.

- Lead → **Convert to buyer** reuses an existing company where possible. Open the buyer and choose **Add inquiry**; company details are already linked.
- Inquiry → **Create quotation** carries across buyer, products and target prices. Confirm actual prices before sending.
- Edit a quotation to record its negotiated price and status. Every update preserves the previous revision. Download its PDF to print or send using your usual email tool. Marking it Sent records business status; it does not send email.
- Accepted quotation → **Create order** copies the agreed commercial terms.
- Open an order to add procurement tasks, partial dispatches and receivables. Dispatches cannot exceed ordered product quantities. Invoices cannot exceed order value.
- Open a receivable, choose Edit, and add each payment with date and bank reference. The remaining balance is calculated by the server.
- Upload a document through Documents or a linked company/inquiry/order profile. Download and preview require authentication. New file versions use new document records.
- Archive preserves data and history. Records with active dependencies cannot be archived. Use Show archived to restore eligible records.

## Folder structure

```text
client/src/
  components/    Reusable forms, import preview
  pages/         Dashboard, records, company profiles, reports, users, settings
  services/      API client and display helpers
  App.jsx        Application shell, authentication and routes
  styles.css     Responsive design
server/
  config/        MongoDB connection
  models/        Mongoose models and indexes
  controllers/   HTTP request handling
  routes/        API URLs and middleware wiring
  middleware/    Authentication, CSRF and record visibility
  services/      Validation, totals, business rules, revisions, write coordination
  app.js         Express app configuration
  server.js      Startup
shared/modules.js  Business fields, statuses, categories and catalogue suggestions
tests/             Isolated MongoDB integration tests
docs/              Architecture, API and deployment notes
uploads/           Private document files (never served as public static assets)
REQUIREMENTS.txt    Original supplied requirements
PROJECT_STATUS.md  Resume point, verified results and outstanding work
```

## Make changes easily

- Add or rename an ordinary business field in `shared/modules.js`. React forms and server field validation use it together.
- Add a business validation rule in `server/services/recordService.js`.
- Change company details in the Settings screen; no code edit needed.
- Edit dashboard calculations in `server/controllers/analyticsController.js` and presentation in `client/src/pages/Dashboard.jsx`.
- Add a dedicated page for a complex workflow rather than making the generic form harder to understand.
- See `docs/ARCHITECTURE.md` before changing record ownership, calculated amounts or conversions.

## Checks and production build

```powershell
npm test
npm run test:browser
npm run build
npm start
```

Build before browser checks. On a new machine, install the browser once using `npx playwright install chromium`. After a successful build, `npm start` serves both API and frontend at **http://127.0.0.1:4444**. Tests create a randomly named `jenex_crm_test_*` database, use generated credentials, then remove only that test database and its temporary uploads. They never seed the real business database.

## Backup and recovery

Settings provides a JSON export of business records and company settings. Module lists export XLSX and CSV. Reports export CSV. These exports are useful for review and migration; they are not a complete restorable backup.

For a full backup, install MongoDB Database Tools and run:

```powershell
mongodump --uri="mongodb://127.0.0.1:27017/jenex_crm" --out="F:\JenexBackups\2026-12-10"
```

Also copy the `uploads` folder and keep a protected copy of deployment configuration. Stop writes while taking a coordinated database/file backup. Store backups on a separate protected drive and test recovery using a separate database before an emergency. Restoring an existing database is an administrator operation; do not overwrite production records casually. User password hashes are in a full database backup; protect backups accordingly.

## Security and operational scope

- Passwords are hashed with bcrypt. Session tokens are random, hashed in MongoDB, and carried in HttpOnly SameSite cookies. Sessions expire after 12 hours.
- All private API requests check active user status. Writes require a CSRF token and reject cross-site origins.
- Administrators manage users and settings; managers manage business records; employees access assigned buyers/orders and their linked records, or records they created. Optional module restrictions are enforced by the API. Employees cannot change products or archive records.
- Shared schema validation checks references, contact ownership, quantities, totals, currencies, linked buyers and edit version conflicts.
- The app is designed for **one API process** against a local MongoDB service. Business writes are serialized within that process. Multi-process hosting needs database transactions and distributed coordination before relying on quantity/invoice invariants.
- No email, SMS or WhatsApp delivery provider is configured. Reminders are shown in the app while it is open.
- There is no self-service password reset. An administrator can reset another user's password through User management. Keep a second administrator for recovery.
- Create reminders through Follow-ups. Next-follow-up dates on other records are stored for reference and do not automatically create separate follow-up tasks.
- Search and reports load scoped records in memory. Add dedicated indexed search and aggregation pipelines before using a very large dataset.
- Server-side quotation PDFs use a standard Latin font. Non-Latin text requires installing and configuring an appropriate font.
- Hosting, HTTPS, database user authentication, offsite backups and external messaging require deployment configuration. See `docs/DEPLOYMENT.md`.

For continuation in another chat, point the assistant to **PROJECT_STATUS.md** first.
