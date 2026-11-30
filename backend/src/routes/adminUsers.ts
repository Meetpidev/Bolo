import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getRepository } from '../db/repository.ts';
import { requireAdmin, requireSuperAdmin } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';

const router = Router();
router.use(requireAdmin);

function parsePageLimit(query: Record<string, unknown>) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
  const q = typeof query.q === 'string' ? query.q : undefined;
  return { page, limit, q };
}

// GET /api/admin/stats
router.get('/stats', async (_req, res, next) => {
  try {
    const repo = await getRepository();
    res.json(await repo.getAdminDashboardStats());
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// STUDENTS MANAGEMENT
// ============================================================================
router.get('/students', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const { page, limit, q } = parsePageLimit(req.query as Record<string, unknown>);
    const standardId = typeof req.query.standardId === 'string' && req.query.standardId ? req.query.standardId : undefined;
    res.json(await repo.listStudentsAdmin({ page, limit, q, standardId }));
  } catch (err) {
    next(err);
  }
});

router.get('/students/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const detail = await repo.getStudentDetailAdmin(String(req.params.id));
    if (!detail) throw new AppError(404, 'Student not found');
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

router.patch('/students/:id', async (req, res, next) => {
  try {
    const body = z
      .object({
        standardId: z.string().min(1).optional(),
        language: z.enum(['hi', 'gu', 'mr', 'en']).optional(),
      })
      .parse(req.body);

    const repo = await getRepository();
    const updated = await repo.updateProfile(String(req.params.id), body);
    if (!updated) throw new AppError(404, 'Student not found');
    const { pinHash: _pin, ...safe } = updated;
    res.json({ student: safe });
  } catch (err) {
    next(err);
  }
});

router.post('/students/:id/reset-pin', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const student = await repo.getProfileById(String(req.params.id));
    if (!student) throw new AppError(404, 'Student not found');

    const newPin = String(crypto.randomInt(1000, 10000));
    const pinHash = await bcrypt.hash(newPin, 10);
    await repo.updateProfile(student.id, {
      pinHash,
      failedAttempts: 0,
      lockedUntil: null,
    });
    res.json({ newPin });
  } catch (err) {
    next(err);
  }
});

router.delete('/students/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const deleted = await repo.deleteProfile(String(req.params.id));
    if (!deleted) throw new AppError(404, 'Student not found');
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// ADMINS MANAGEMENT (SUPER_ADMIN ONLY)
// ============================================================================
router.get('/admins', requireSuperAdmin, async (req, res, next) => {
  try {
    const repo = await getRepository();
    const { page, limit, q } = parsePageLimit(req.query as Record<string, unknown>);
    res.json(await repo.listAdmins({ page, limit, q }));
  } catch (err) {
    next(err);
  }
});

router.post('/admins', requireSuperAdmin, async (req, res, next) => {
  try {
    const body = z
      .object({
        email: z.string().trim().email(),
        name: z.string().trim().min(2).max(80),
        password: z.string().min(8).max(120),
        role: z.enum(['ADMIN', 'SUPER_ADMIN']).default('ADMIN'),
      })
      .parse(req.body);

    const repo = await getRepository();
    const existing = await repo.getAdminByEmail(body.email);
    if (existing) {
      throw new AppError(409, 'An admin with this email already exists');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await repo.createAdmin({
      email: body.email.toLowerCase(),
      name: body.name,
      passwordHash,
      role: body.role,
    });
    res.status(201).json({
      admin: {
        id: created.id,
        email: created.email,
        name: created.name,
        role: created.role,
        isActive: created.isActive,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/admins/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const targetId = String(req.params.id);
    const body = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        role: z.enum(['ADMIN', 'SUPER_ADMIN']).optional(),
        isActive: z.boolean().optional(),
        newPassword: z.string().min(8).max(120).optional(),
      })
      .parse(req.body);

    const repo = await getRepository();
    const target = await repo.getAdminById(targetId);
    if (!target) throw new AppError(404, 'Admin not found');

    // Prevent deactivating or demoting self
    if (targetId === req.adminAuth!.sub) {
      if (body.isActive === false) {
        throw new AppError(400, 'You cannot deactivate your own account');
      }
      if (body.role && body.role !== 'SUPER_ADMIN') {
        throw new AppError(400, 'You cannot remove your own Super Admin role');
      }
    }

    // Prevent removing the last active SUPER_ADMIN
    const isRemovingSuper =
      target.role === 'SUPER_ADMIN' &&
      target.isActive &&
      (body.isActive === false || body.role === 'ADMIN');
    if (isRemovingSuper) {
      const superCount = await repo.countActiveSuperAdmins();
      if (superCount <= 1) {
        throw new AppError(400, 'Cannot deactivate or demote the last active Super Admin');
      }
    }

    const patch: {
      name?: string;
      role?: 'ADMIN' | 'SUPER_ADMIN';
      isActive?: boolean;
      passwordHash?: string;
    } = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.role !== undefined) patch.role = body.role;
    if (body.isActive !== undefined) patch.isActive = body.isActive;
    if (body.newPassword) patch.passwordHash = await bcrypt.hash(body.newPassword, 10);

    const updated = await repo.updateAdmin(targetId, patch);
    if (!updated) throw new AppError(404, 'Admin not found');

    res.json({
      admin: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        isActive: updated.isActive,
        createdAt: updated.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
