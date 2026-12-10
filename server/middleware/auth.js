import { createHash, randomBytes } from 'node:crypto';
import { Session, User, Record } from '../models/index.js';
import { fail } from '../services/errors.js';
export const hash = (value) => createHash('sha256').update(value).digest('hex');
export async function createSession(res, user) {
  const token = randomBytes(32).toString('hex'),
    csrf = randomBytes(24).toString('hex');
  await Session.create({
    tokenHash: hash(token),
    user: user._id,
    csrf,
    expires: new Date(Date.now() + 12 * 3600000),
  });
  res.cookie('jenex_session', token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 12 * 3600000,
    path: '/',
  });
  return { user: publicUser(user), csrf };
}
export const publicUser = (u) => ({
  _id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  active: u.active,
  permissions: u.permissions,
});
export async function authenticate(req, res, next) {
  try {
    const token = req.cookies.jenex_session;
    if (!token) fail('Please sign in.', 401);
    const session = await Session.findOne({ tokenHash: hash(token), expires: { $gt: new Date() } });
    const user = session && (await User.findOne({ _id: session.user, active: true }));
    if (!user) fail('Session expired. Please sign in again.', 401);
    req.user = user;
    req.session = session;
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.headers['x-csrf-token'] !== session.csrf
    )
      fail('Refresh the page and try again.', 403);
    next();
  } catch (e) {
    next(e);
  }
}
export const administrator = (req, res, next) =>
  req.user.role === 'Administrator'
    ? next()
    : next(Object.assign(new Error('Administrator access required.'), { status: 403 }));
export function moduleAllowed(user, module) {
  return user.role !== 'Employee' || !user.permissions?.length || user.permissions.includes(module);
}
export async function recordScope(user, module) {
  if (!moduleAllowed(user, module)) fail('You do not have access to this module.', 403);
  if (user.role !== 'Employee') return {};
  if (['products'].includes(module)) return {};
  const owned = String(user._id);
  const buyers = await Record.find({
    module: 'buyers',
    archived: false,
    $or: [{ 'data.assignedTo': owned }, { createdBy: user._id }],
  }).distinct('_id');
  const orders = await Record.find({
    module: 'orders',
    archived: false,
    $or: [
      { 'data.assignedTo': owned },
      { createdBy: user._id },
      { 'data.buyer': { $in: buyers.map(String) } },
    ],
  }).distinct('_id');
  return {
    $or: [
      { 'data.assignedTo': owned },
      { createdBy: user._id },
      { 'data.buyer': { $in: buyers.map(String) } },
      { 'data.order': { $in: orders.map(String) } },
    ],
  };
}
export async function readableRecord(user, id, module) {
  if (!/^[a-f\d]{24}$/i.test(String(id))) fail('Invalid record reference.');
  const record = await Record.findOne({ _id: id, ...(module ? { module } : {}) });
  if (!record) fail('Record not found.', 404);
  const scope = await recordScope(user, record.module);
  const permitted = await Record.exists({ _id: id, ...scope });
  if (!permitted) fail('This record is not assigned to you.', 403);
  return record;
}
