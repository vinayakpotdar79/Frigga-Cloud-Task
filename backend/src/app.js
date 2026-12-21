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

// webhookLimit is overridable so tests can hit the limit without sending hundreds of requests.
export function createApp({ webhookLimit } = {}) {
  const app = express();

  // One reverse proxy (Render) sits in front: trust its X-Forwarded-For so rate limits see client IPs.
  app.set('trust proxy', 1);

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
  // Webhooks are unauthenticated and each one costs a DB lookup before the signature check.
  // Looser than the auth limiter because a busy repo legitimately sends many deliveries.
  const webhookLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: webhookLimit ?? (env.nodeEnv === 'test' ? 1000 : 300),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'Too many webhook requests, try again later' } },
  });
  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/webhooks', webhookLimiter, webhookRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
