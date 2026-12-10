import 'dotenv/config';
import { connectDatabase } from './config/database.js';
import { createApp } from './app.js';
try {
  await connectDatabase(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jenex_crm');
  const host = process.env.HOST || '0.0.0.0',
    port = Number(process.env.PORT || 4444);
  const server = createApp().listen(port, host, () =>
    console.log(`Jenex CRM: http://${host}:${port}`),
  );
  const close = () => server.close(() => process.exit(0));
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
} catch (error) {
  console.error('Startup failed:', error.message);
  process.exit(1);
}
