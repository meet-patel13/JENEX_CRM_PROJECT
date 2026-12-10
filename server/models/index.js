import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['Administrator', 'Manager', 'Employee'], required: true },
    active: { type: Boolean, default: true },
    permissions: { type: [String], default: [] },
  },
  { timestamps: true },
);
export const User = model('User', userSchema);
export const Session = model(
  'Session',
  new Schema(
    {
      tokenHash: { type: String, unique: true },
      user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
      csrf: String,
      expires: { type: Date, expires: 0 },
    },
    { timestamps: true },
  ),
);
const recordSchema = new Schema(
  {
    module: { type: String, required: true, index: true },
    code: { type: String, required: true, unique: true },
    data: { type: Schema.Types.Mixed, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    version: { type: Number, default: 1 },
    archived: { type: Boolean, default: false },
    history: { type: [Schema.Types.Mixed], default: [] },
  },
  { timestamps: true, optimisticConcurrency: true },
);
recordSchema.index({ module: 1, 'data.buyer': 1, archived: 1 });
recordSchema.index({ module: 1, 'data.assignedTo': 1, archived: 1 });
recordSchema.index({ module: 1, 'data.order': 1, archived: 1 });
export const Record = model('Record', recordSchema);
export const Audit = model(
  'Audit',
  new Schema(
    {
      user: { type: Schema.Types.ObjectId, ref: 'User' },
      userName: String,
      action: String,
      module: String,
      record: { type: Schema.Types.ObjectId, ref: 'Record' },
      code: String,
    },
    { timestamps: true },
  ),
);
export const Setting = model(
  'Setting',
  new Schema(
    { key: { type: String, unique: true }, value: Schema.Types.Mixed },
    { timestamps: true },
  ),
);
export const Counter = model(
  'Counter',
  new Schema({ _id: String, value: { type: Number, default: 0 } }),
);
// A singleton prevents two simultaneous first-time requests from creating administrators.
export const SetupLock = model(
  'SetupLock',
  new Schema({ _id: String, createdAt: { type: Date, default: Date.now } }),
);
