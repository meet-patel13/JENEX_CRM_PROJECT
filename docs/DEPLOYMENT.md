# Deployment

## Local daily use

Keep the MongoDB Windows service running. Build once with `npm run build` and start with `npm start`. Open http://127.0.0.1:4444. Restart the app after changing source and rebuilding. MongoDB retains your business records when the API is stopped.

Use MongoDB Compass with `mongodb://127.0.0.1:27017/jenex_crm` to inspect collections. Use the CRM screens for business edits so validations and history are applied.

## Shared server

1. Choose a server with Node.js 22+, persistent disk for uploads, and a protected MongoDB service or MongoDB Atlas connection.
2. Install dependencies using the lockfile: `npm ci`.
3. Set `MONGODB_URI` to the secured connection string. Keep it outside source control.
4. Run `npm run build`.
5. Run **one** Node API process with a process manager. This version uses an in-process write queue.
6. Put an HTTPS reverse proxy in front of the API. Forward the original Host header. Serve the frontend and API from the same origin.
7. Set `NODE_ENV=production`. Session cookies require HTTPS in this mode. For a local HTTP run, leave NODE_ENV as development.
8. Keep MongoDB bound to a private interface; enable database authentication and use a scoped application user. Never expose an unauthenticated MongoDB port to the internet.
9. Persist and back up uploads together with MongoDB. Exclude uploads from public web directories.
10. Run the tests in a suitable non-production environment, check role access, and rehearse backup recovery before adding real data.

If a proxy changes request IPs, configure Express `trust proxy` only for your actual trusted proxy topology before relying on login rate limits. Do not set an unrestricted trust proxy blindly.

## External integrations

Email reminders and automatic quotation email delivery require an email service, verified sender and queue/scheduler. WhatsApp delivery requires a provider account and approved message setup. These are not implemented as delivery services in the local app. The app supports manual activity history and downloadable quotation PDFs.

Cloud publication has not been performed. Credentials, domain, hosting account and company access policy are deployment decisions.
