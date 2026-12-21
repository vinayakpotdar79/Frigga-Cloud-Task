import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { loadOwnedProject } from '../projects/project.middleware.js';
import { statsQuerySchema } from './stats.validation.js';
import * as controller from './stats.controller.js';

const router = Router({ mergeParams: true });

router.use(loadOwnedProject, validate(statsQuerySchema, 'query'));

router.get('/summary', controller.summary);
router.get('/duration-trend', controller.durationTrend);
router.get('/workflows', controller.workflows);
router.get('/flaky', controller.flaky);
router.get('/branches', controller.branches);

export default router;
