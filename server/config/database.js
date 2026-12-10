import mongoose from 'mongoose';
export async function connectDatabase(uri) {
  if (!uri) throw new Error('MONGODB_URI is required. See .env.example.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
  console.log('MongoDB connected');
}
