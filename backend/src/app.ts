import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { getRepository } from './db/repository.ts';
import { getLessonRepository } from './db/lessonRepository.ts';
import studentAuthRoutes from './routes/studentAuth.ts';
import studentContentRoutes from './routes/studentContent.ts';
import studentQuizRoutes from './routes/studentQuiz.ts';
import studentLearnRoutes from './routes/studentLearn.ts';
import adminAuthRoutes from './routes/adminAuth.ts';
import adminContentRoutes from './routes/adminContent.ts';
import adminLessonsRoutes from './routes/adminLessons.ts';
import adminUsersRoutes from './routes/adminUsers.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { isGeminiConfigured } from './services/gemini.ts';

export async function bootstrapDatabaseAndAdmin(): Promise<void> {
  const repo = await getRepository();
  await repo.seedDefaults();
  const lessonRepo = await getLessonRepository();
  await lessonRepo.seedDefaultLesson();

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  if (adminEmail && adminPassword && adminPassword !== 'change-this-password') {
    const count = await repo.countAdmins();
    if (count === 0) {
      const passwordHash = await bcrypt.hash(adminPassword, 10);
      await repo.createAdmin({
        email: adminEmail,
        name: 'Primary Admin',
        passwordHash,
        role: 'SUPER_ADMIN',
      });
      console.log(`[Bolo Admin] Auto-created initial SUPER_ADMIN (${adminEmail})`);
    }
  }
}

export function createApiRouter(): express.Router {
  const api = express.Router();

  // Security headers (allow iframe embedding inside AI Studio preview while keeping XSS protections)
  api.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  // Strict CORS from CLIENT_ORIGIN (same-origin requests have no Origin header and are allowed)
  const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  api.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (
          allowedOrigins.includes(origin) ||
          origin === process.env.APP_URL ||
          /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: false,
      allowedHeaders: ['Content-Type', 'Authorization'],
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    })
  );

  // Strict JSON body limit 100kb
  api.use(express.json({ limit: '100kb' }));

  // Rate limits
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 150,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication requests, please try again shortly.' },
  });

  const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Please wait 15 minutes.' },
  });

  const quizLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many quiz requests. Take a short breath and try again.' },
  });

  const adminLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many admin API requests.' },
  });

  const learnLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many lesson requests. Take a short breath and try again.' },
  });

  // Health check
  api.get('/health', async (_req, res) => {
    const repo = await getRepository();
    res.json({ ok: true, storage: repo.mode, aiConfigured: isGeminiConfigured(), time: new Date().toISOString() });
  });

  // Mount routes with rate limiters
  api.use('/auth', authLimiter);
  api.use('/', studentAuthRoutes);
  api.use('/content', studentContentRoutes);
  api.use('/quiz', quizLimiter, studentQuizRoutes);
  api.use('/learn', learnLimiter, studentLearnRoutes);

  api.use('/admin/login', adminLoginLimiter);
  api.use('/admin/lessons', adminLimiter, adminLessonsRoutes);
  api.use('/admin', adminLimiter, adminAuthRoutes);
  api.use('/admin', adminLimiter, adminContentRoutes);
  api.use('/admin', adminLimiter, adminUsersRoutes);

  // 404 for unknown API paths
  api.use((_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  api.use(errorHandler);
  return api;
}

export function createStandaloneApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use('/api', createApiRouter());
  return app;
}
