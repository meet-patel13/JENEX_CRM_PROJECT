# API map

All endpoints use `/api`. JSON errors return `{ "message": "..." }` with an appropriate HTTP status.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /health | API process health |
| GET | /auth/setup | First administrator needed? |
| POST | /auth/setup | Create initial administrator |
| POST | /auth/login | Sign in; returns user and CSRF token; sets session cookie |
| GET | /auth/me | Current user and CSRF token |
| POST | /auth/logout | Revoke current session |
| GET | /users | User choices; employees receive only names, IDs, active flag |
| POST / PUT | /users, /users/:id | Administrator user management |
| GET / POST | /records/:module | Scoped list / create |
| GET / PUT | /records/:module/:id | Scoped detail / update with version check |
| POST | /records/:module/:id/archive | Archive or restore; `{archived:false}` restores |
| POST | /records/:module/:id/convert | Lead→buyer, inquiry→quotation, accepted quotation→order |
| GET | /records/:module/export | XLSX export; `?format=csv` for CSV |
| POST | /records/:module/import/preview | Administrator CSV/XLSX preview; multipart `file` |
| POST | /records/:module/import/commit | Administrator validated insert; JSON `{rows:[...]}` |
| POST | /documents/:id/file | Upload private file, multipart `file` |
| GET | /documents/:id/file | Download; `?preview=true` for supported previews |
| GET | /quotations/:id/pdf | Download quotation PDF |
| GET | /dashboard | Actual scoped figures, tasks, pipeline, activity and sales |
| GET | /reports | Actual scoped reports; optional from/to dates |
| GET | /search?q=... | Scoped search, minimum two characters |
| GET / PUT | /settings | Read company settings / administrator edit |
| GET | /backup | Administrator business JSON export |

Record creation body: `{data:{...businessFields}}`.

Update body: `{data:{...businessFields},version:currentVersion}`. A stale version returns HTTP 409.

List filters: `q`, `status`, `country`, `assignedTo`, `priority`, `buyer`, `supplier`, `order`, `category`, `from`, `to`, `archived=true`.

Authenticated writes need the session cookie and `X-CSRF-Token` header returned by login/me. Cross-site write origins are rejected. Authentication endpoints are rate limited.
