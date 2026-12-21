import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';

// Reject malformed ids early with a 404 instead of letting Mongoose throw a CastError.
export function assertObjectId(id, label = 'Resource') {
  if (!mongoose.isValidObjectId(id)) {
    throw ApiError.notFound(`${label} not found`);
  }
  return id;
}
