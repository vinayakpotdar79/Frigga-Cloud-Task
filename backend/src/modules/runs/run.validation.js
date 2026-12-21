import { z } from 'zod';

export const listRunsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['success', 'failure', 'cancelled', 'other']).optional(),
  branch: z.string().trim().max(200).optional(),
  workflow: z.string().trim().max(200).optional(),
});
