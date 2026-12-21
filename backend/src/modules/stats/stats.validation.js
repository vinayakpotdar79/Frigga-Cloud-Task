import { z } from 'zod';

export const statsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  // Optional exact branch name. Same 200-character cap as the runs API; empty means "all branches".
  branch: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => value || undefined),
});
