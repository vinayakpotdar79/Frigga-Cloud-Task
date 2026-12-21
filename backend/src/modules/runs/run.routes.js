import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { loadOwnedProject } from '../projects/project.middleware.js';
import { listRunsQuerySchema } from './run.validation.js';
import * as controller from './run.controller.js';

// mergeParams so :projectId from the parent router is visible here.
const router = Router({ mergeParams: true });

router.get('/', loadOwnedProject, validate(listRunsQuerySchema, 'query'), controller.list);

export default router;
