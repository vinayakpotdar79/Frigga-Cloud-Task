import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// Central error handler: every error leaves the API in the same JSON shape.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  // Malformed JSON body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Invalid JSON body' } });
  }
  // Duplicate key (e.g. email already registered)
  if (err.code === 11000) {
    return res.status(409).json({ error: { message: 'Duplicate value', details: err.keyValue } });
  }

  const status = err instanceof ApiError ? err.status : 500;
  if (status === 500) console.error(err);

  res.status(status).json({
    error: {
      message: status === 500 && env.nodeEnv === 'production' ? 'Internal server error' : err.message,
      ...(err.details ? { details: err.details } : {}),
    },
  });
}
