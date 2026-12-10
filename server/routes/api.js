import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { asyncHandler as h } from '../services/errors.js';
import { authenticate, administrator } from '../middleware/auth.js';
import * as auth from '../controllers/authController.js';
import * as records from '../controllers/recordController.js';
import * as analytics from '../controllers/analyticsController.js';
import * as files from '../controllers/fileController.js';
const router = Router();
const upload = multer({
  storage: multer.diskStorage({
    destination: files.uploadRoot,
    filename: (req, file, done) => done(null, randomUUID()),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many sign-in attempts. Please try again in 15 minutes.' },
});
router.get('/auth/setup', h(auth.setupStatus));
router.post('/auth/setup', authLimit, h(auth.setup));
router.post('/auth/login', authLimit, h(auth.login));
router.use(authenticate);
router.get('/auth/me', h(auth.me));
router.post('/auth/logout', h(auth.logout));
router.get('/users', h(auth.listUsers));
router.post('/users', administrator, h(auth.saveUser));
router.put('/users/:id', administrator, h(auth.saveUser));
router.get('/dashboard', h(analytics.dashboard));
router.get('/reports', h(analytics.reports));
router.get('/search', h(analytics.search));
router.get('/settings', h(analytics.getSettings));
router.put('/settings', administrator, h(analytics.saveSettings));
router.get('/backup', administrator, h(files.backup));
router.get('/quotations/:id/pdf', h(files.quotationPdf));
router.post('/documents/:id/file', upload.single('file'), h(files.upload));
router.get('/documents/:id/file', h(files.download));
router.get('/records/:module/export', h(files.exportModule));
router.post(
  '/records/:module/import/preview',
  administrator,
  upload.single('file'),
  h(files.previewImport),
);
router.post('/records/:module/import/commit', administrator, h(files.commitImport));
router.get('/records/:module', h(records.list));
router.post('/records/:module', h(records.create));
router.get('/records/:module/:id', h(records.get));
router.put('/records/:module/:id', h(records.update));
router.post('/records/:module/:id/archive', h(records.archive));
router.post('/records/:module/:id/convert', h(records.convert));
export default router;
