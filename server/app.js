import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import api from './routes/api.js';
import { uploadRoot } from './controllers/fileController.js';
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  );
  app.use(express.json({ limit: '3mb' }));
  app.use(cookieParser());
  // Reject cross-site writes before authentication, including login/setup.
  app.use((req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin) {
      try {
        const origin = new URL(req.headers.origin);
        if (origin.host !== req.headers.host)
          return res.status(403).json({ message: 'Cross-site requests are not allowed.' });
      } catch {
        return res.status(403).json({ message: 'Invalid request origin.' });
      }
    }
    next();
  });
  fs.mkdirSync(uploadRoot, { recursive: true });
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api', api);
  app.use('/api', (req, res) => res.status(404).json({ message: 'API endpoint not found.' }));
  const dist = path.resolve('dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get('/{*path}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status =
      error.status ||
      (error.code === 11000 || error.name === 'VersionError'
        ? 409
        : error.name === 'ValidationError' ||
            error.name === 'CastError' ||
            error.name === 'MulterError'
          ? 400
          : 500);
    if (status === 500) console.error(error);
    res
      .status(status)
      .json({
        message:
          error.code === 11000
            ? 'This record already exists.'
            : status === 500
              ? 'The server could not complete the request. Check the server log.'
              : error.message,
      });
  });
  return app;
}
