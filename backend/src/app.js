import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import projectRoutes from './modules/projects/project.routes.js';
import webhookRoutes from './modules/webhooks/webhook.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.clientUrl }));
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  // Keep the raw bytes: GitHub's HMAC signature is computed over them, not over parsed JSON.
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  // Brute-force protection on login/register only.
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.nodeEnv === 'test' ? 1000 : 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'Too many attempts, try again later' } },
  });
  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/webhooks', webhookRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
