import { Router } from 'express';
import * as controller from './webhook.controller.js';

const router = Router();

// No JWT here: GitHub authenticates with an HMAC signature instead.
router.post('/github/:projectId', controller.receiveGithub);

export default router;
