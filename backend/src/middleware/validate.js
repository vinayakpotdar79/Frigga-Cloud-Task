import { ApiError } from '../utils/ApiError.js';

// validate(schema, 'body' | 'query') -> parses with zod and replaces the input with the clean value.
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      }));
      return next(ApiError.badRequest('Validation failed', details));
    }
    // req.query is a getter in Express 5, so store the parsed value separately.
    req.valid = { ...(req.valid || {}), [source]: result.data };
    next();
  };
}
