import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { createProjectSchema } from './project.validation.js';
import * as controller from './project.controller.js';
import runRoutes from '../runs/run.routes.js';
import statsRoutes from '../stats/stats.routes.js';

const router = Router();

router.use(requireAuth);

router.get('/', controller.list);
router.post('/', validate(createProjectSchema), controller.create);
router.get('/:projectId', controller.getOne);
router.delete('/:projectId', controller.remove);

// Nested resources: runs and stats belong to a project.
router.use('/:projectId/runs', runRoutes);
router.use('/:projectId/stats', statsRoutes);

export default router;
