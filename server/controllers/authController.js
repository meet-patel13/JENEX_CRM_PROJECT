import bcrypt from 'bcryptjs';
import { User, Session, Setting, SetupLock } from '../models/index.js';
import { fail } from '../services/errors.js';
import { createSession, hash, publicUser } from '../middleware/auth.js';
function credentials(body) {
  const email = String(body.email || '')
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Enter a valid email address.');
  if (typeof body.password !== 'string' || body.password.length < 6 || body.password.length > 128)
    fail('Use a password with 6–128 characters.');
  return email;
}
export async function setupStatus(req, res) {
  res.json({ needsSetup: !(await User.exists({})) });
}
export async function setup(req, res) {
  if (await User.exists({})) fail('Setup is already complete.', 409);
  const email = credentials(req.body);
  if (!String(req.body.name || '').trim()) fail('Your name is required.');
  try {
    await SetupLock.create({ _id: 'initial-setup' });
  } catch {
    fail('Setup has already started. Please sign in.', 409);
  }
  let user;
  try {
    user = await User.create({
      name: req.body.name.trim(),
      email,
      passwordHash: await bcrypt.hash(req.body.password, 12),
      role: 'Administrator',
    });
    await Setting.updateOne(
      { key: 'company' },
      {
        value: {
          name: 'Jenex Global Private Limited',
          email: 'info@jenexglobal.com',
          city: 'Ahmedabad, Gujarat, India',
          ...(req.body.companyName ? { name: String(req.body.companyName) } : {}),
        },
      },
      { upsert: true },
    );
  } catch (error) {
    if (!user) await SetupLock.deleteOne({ _id: 'initial-setup' });
    throw error;
  }
  res.status(201).json(await createSession(res, user));
}
export async function login(req, res) {
  const email = String(req.body.email || '')
    .toLowerCase()
    .trim();
  const user = await User.findOne({ email, active: true }).select('+passwordHash');
  if (
    !user ||
    typeof req.body.password !== 'string' ||
    !(await bcrypt.compare(req.body.password, user.passwordHash))
  )
    fail('Email or password is incorrect.', 401);
  res.json(await createSession(res, user));
}
export async function logout(req, res) {
  await Session.deleteOne({ tokenHash: hash(req.cookies.jenex_session) });
  res.clearCookie('jenex_session', { path: '/' });
  res.json({ message: 'Signed out.' });
}
export async function me(req, res) {
  res.json({ user: publicUser(req.user), csrf: req.session.csrf });
}
export async function listUsers(req, res) {
  const users = await User.find().sort({ name: 1 });
  res.json(
    users.map((u) =>
      req.user.role === 'Employee'
        ? { _id: String(u._id), name: u.name, active: u.active }
        : publicUser(u),
    ),
  );
}
export async function saveUser(req, res) {
  const { name, role, active, permissions } = req.body;
  if (!String(name || '').trim() || !['Administrator', 'Manager', 'Employee'].includes(role))
    fail('Name and valid role are required.');
  let user = req.params.id ? await User.findById(req.params.id) : new User();
  if (!user) fail('User not found.', 404);
  if (String(user._id) === String(req.user._id) && (role !== 'Administrator' || active === false))
    fail('You cannot deactivate or demote your own account.');
  if (
    user.role === 'Administrator' &&
    (role !== 'Administrator' || active === false) &&
    (await User.countDocuments({ role: 'Administrator', active: true })) <= 1
  )
    fail('Keep at least one active administrator.');
  if (!req.params.id || req.body.password) {
    user.email = credentials(req.body);
    user.passwordHash = await bcrypt.hash(req.body.password, 12);
  } else if (req.body.email) {
    const email = String(req.body.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Enter a valid email address.');
    user.email = email;
  }
  user.name = name.trim();
  user.role = role;
  user.active = active !== false;
  user.permissions = Array.isArray(permissions)
    ? permissions.filter((p) => typeof p === 'string')
    : [];
  await user.save();
  if (!user.active) await Session.deleteMany({ user: user._id });
  res.json(publicUser(user));
}
