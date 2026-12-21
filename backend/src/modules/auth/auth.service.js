import bcrypt from 'bcryptjs';
import { User } from './user.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { signToken } from '../../utils/token.js';

const SALT_ROUNDS = 10;

export async function register({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) throw ApiError.conflict('Email is already registered');

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });
  return { user, token: signToken(user._id) };
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  // Same message for unknown email and wrong password, so emails cannot be probed.
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw ApiError.unauthorized('Invalid email or password');

  return { user, token: signToken(user._id) };
}
