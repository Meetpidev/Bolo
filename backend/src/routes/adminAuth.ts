import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getRepository } from '../db/repository.ts';
import { requireAdmin, signAdminToken } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';

const router = Router();

// Check if first-run admin setup is needed (only when 0 admins exist & env vars were not set)
router.get('/bootstrap-status', async (_req, res, next) => {
  try {
    const repo = await getRepository();
    const count = await repo.countAdmins();
    res.json({ needsSetup: count === 0 });
  } catch (err) {
    next(err);
  }
});

// One-time atomic first-run admin setup (locks permanently once any admin exists)
router.post('/bootstrap', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const count = await repo.countAdmins();
    if (count > 0) {
      throw new AppError(403, 'Admin account is already initialized');
    }

    const body = z
      .object({
        email: z.string().trim().email(),
        name: z.string().trim().min(2).max(80),
        password: z.string().min(8).max(120),
      })
      .parse(req.body);

    const passwordHash = await bcrypt.hash(body.password, 10);
    const admin = await repo.createAdmin({
      email: body.email.toLowerCase(),
      name: body.name,
      passwordHash,
      role: 'SUPER_ADMIN',
    });

    const token = signAdminToken(admin.id, admin.role, admin.email);
    res.status(201).json({
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        isActive: admin.isActive,
        createdAt: admin.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/login (generic "Invalid credentials" on failure)
router.post('/login', async (req, res, next) => {
  try {
    const body = z
      .object({
        email: z.string().trim().email(),
        password: z.string().min(1).max(120),
      })
      .parse(req.body);

    const repo = await getRepository();
    const admin = await repo.getAdminByEmail(body.email);
    if (!admin || !admin.isActive) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const valid = await bcrypt.compare(body.password, admin.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = signAdminToken(admin.id, admin.role, admin.email);
    res.json({
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        isActive: admin.isActive,
        createdAt: admin.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/me
router.get('/me', requireAdmin, async (req, res, next) => {
  try {
    const repo = await getRepository();
    const admin = await repo.getAdminById(req.adminAuth!.sub);
    if (!admin) throw new AppError(404, 'Admin not found');
    res.json({
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        isActive: admin.isActive,
        createdAt: admin.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/me/password
router.patch('/me/password', requireAdmin, async (req, res, next) => {
  try {
    const body = z
      .object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8).max(120),
      })
      .parse(req.body);

    const repo = await getRepository();
    const admin = await repo.getAdminById(req.adminAuth!.sub);
    if (!admin) throw new AppError(404, 'Admin not found');

    const ok = await bcrypt.compare(body.currentPassword, admin.passwordHash);
    if (!ok) {
      throw new AppError(400, 'Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(body.newPassword, 10);
    await repo.updateAdmin(admin.id, { passwordHash });
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
