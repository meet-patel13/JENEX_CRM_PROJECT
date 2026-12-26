# Architecture and maintenance guide

## MVC with shared business definitions

The React application is the View. Routes select controllers; controllers coordinate requests; services apply business rules; Mongoose models persist records in MongoDB.

`shared/modules.js` describes labels, field types, references, validation constraints, statuses and product suggestions. This catalog drives both the forms and server validation. Adding a field does not require changing every screen. Do not put server secrets or authentication decisions into shared code.

## MongoDB collections

- **users**: names, unique lowercase emails, bcrypt password hashes, role, active flag and optional employee module allowlist.
- **sessions**: hashed random token, user reference, CSRF token, expiry. Expiry is checked by the API as well as a TTL index.
- **records**: module, unique human-readable code, business data, created/updated user, timestamps, version, archived flag and previous data snapshots.
- **counters**: atomic per-module sequence numbers. Gaps are acceptable; codes are never reused.
- **audits**: employee, action, module and record identity for recent activity.
- **settings**: singleton company settings.
- **setuplocks**: prevents competing first-time setup requests.

The generic Record model deliberately stores module data as a Mongoose Mixed object. **All application writes must go through recordService validation.** Direct Compass edits bypass business validation and should be limited to controlled administration. References are validated by application logic; MongoDB does not provide SQL-style foreign keys here.

## Request path

1. Express applies security headers and JSON size limits.
2. Authentication checks session, expiry and active user, then checks CSRF for writes.
3. Record scope enforces role, optional module access and employee ownership.
4. Controllers call the business service inside `businessWrite` for mutations.
5. Validation copies only known fields; validates types, statuses, quantities, references and linked company ownership.
6. Server recalculates totals/balances. Browser totals are estimates only.
7. Changes preserve previous data plus version information. Mongoose optimistic concurrency and the submitted record version reject stale edits.
8. The audit model records who performed important changes.

## Write consistency

A promise queue serializes all record mutations within one API process. It protects local concurrent duplicate checks, dispatch quantities and aggregate invoice limits. Counter increments are atomic in MongoDB. MongoDB standalone is supported.

Cross-document conversion, audit and import operations are **not transactional** on this local standalone setup. An infrastructure failure can leave a partially completed conversion or import. Import responses report already-saved rows when validation fails during commit. For resilient multi-user cloud operation, use a replica set, transactions, idempotency keys and a distributed locking strategy. Do not run multiple API replicas with the current queue.

## Money and quantities

Line amounts, subtotal, charges, tax and grand total round to two decimal places on the server. Amounts use JavaScript numbers with explicit rounding, suitable for this basic tracking system; implement Decimal128 or integer minor-unit arithmetic for a full accounting system. Quantities support decimals. Reports never sum different currencies into one number. No currency conversion is implied.

Dispatch matching uses product ID + variant + unit for catalog lines. Inquiry lines can also contain a selected category and a typed product name without a Product Master ID; their dispatch identity is category + product name + variant + unit. `shared/productLines.js` supplies the matching key. Multiple dispatches are allowed until the total reaches ordered quantity. Invoice totals cannot exceed order total, receipts cannot exceed invoice amount, and currency must match the order. Orders with linked dispatches/invoices lock buyer, line items, currency and pricing to preserve those invariants.

The shared field catalog supports `visibleWhen` for conditional required fields such as exhibition names and Other product interest. Both form visibility and server validation use the same predicate. Legacy source/product-interest values are normalized for edits and display while original history snapshots remain intact. Buyer inline contact details create or update a linked primary contact through the record service; the contact ID is stored in `data.primaryContact`. Additional contacts remain independent.

## Permissions

Administrator: all modules, user administration, settings, imports and business export.

Manager: business modules, team activities, reports and company setting reads; no user administration, imports or full export.

Employee: optional module allowlist, read-only product master, and records they created, are assigned, or that link to their assigned/created buyer or order. Supplier records are assigned independently. Contacts inherit access through company linkage. Role changes and deactivation apply on the next request because the API reloads the user from MongoDB.

## Documents

Uploads use random names in a private folder; records store original file metadata. Authentication and record scope protect downloads. PDF, text, PNG, JPEG and WebP can be previewed. Other files download as attachments. Limit: 10 MB. New versions get separate records to avoid replacing prior files. Back up database and files together.

## Changing the application

1. Ordinary field/status: update shared/modules.js.
2. Calculated or relational field: also update recordService.js and workflow tests.
3. New module: add shared catalog entry, navigation key, icon in App.jsx, and any business rules. Check employee permissions.
4. New report: implement a calculation in analyticsController.js. Reports UI renders returned report tables automatically.
5. New API operation: controller → route → service and appropriate authorization. Never rely on hiding a button as access control.

## Verification

`npm test` exercises the actual HTTP API and a real, unique MongoDB test database. `npm run build` validates JSX compilation and production bundling. Browser interaction results and known limitations are tracked in PROJECT_STATUS.md; a build passing alone does not establish browser usability.
