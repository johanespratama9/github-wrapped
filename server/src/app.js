import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { env } from './config/env.js';
import { attachOptionalSession } from './middleware/sessionAuth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import wrappedRoutes from './routes/wrappedRoutes.js';
import cardRoutes from './routes/cardRoutes.js';
import avatarRoutes from './routes/avatarRoutes.js';
import systemRoutes from './routes/systemRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    if (req.method === 'TRACE' || req.method === 'TRACK') {
      return res.status(405).type('text/plain').send('Method Not Allowed');
    }
    next();
  });

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: false,
    })
  );

  app.use(
    cors({
      origin: env.isProd
        ? [env.clientUrl]
        : ['http://localhost:5174', 'http://127.0.0.1:5174', 'http://localhost:5173', env.clientUrl],
      credentials: true,
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());
  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.isProd ? 'combined' : 'dev'));
  }

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
  });

  app.use('/api', apiLimiter);
  app.use('/api', attachOptionalSession);

  app.use('/api/auth', authRoutes);
  app.use('/api/wrapped', wrappedRoutes);
  app.use('/api/card', cardRoutes);
  app.use('/api/avatar', avatarRoutes);
  app.use('/api', systemRoutes);

  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        return next();
      }
      return res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
