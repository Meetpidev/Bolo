import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getRepository } from '../db/repository.ts';
import { requireStudent, signStudentToken } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { LanguageCode, ProfileRecord } from '../types.ts';

const router = Router();

const langSchema = z.enum(['hi', 'gu', 'mr', 'en']);
const avatarSchema = z.enum(['sprout', 'rocket', 'sun', 'flower', 'bird', 'cat']);
const pinSchema = z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits');

function serializeProfile(p: ProfileRecord) {
  const { pinHash: _pin, ...rest } = p;
  return rest;
}

// Public list of published standards for signup & forgot-PIN
router.get('/standards', async (_req, res, next) => {
  try {
    const repo = await getRepository();
    const standards = await repo.listPublishedStandards();
    res.json({ standards });
  } catch (err) {
    next(err);
  }
});

// List profiles saved on this shared device (max 8)
router.get('/auth/profiles', async (req, res, next) => {
  try {
    const deviceId = z.string().min(4).max(120).parse(req.query.deviceId);
    const repo = await getRepository();
    const profiles = await repo.listProfilesByDevice(deviceId);
    const standards = await repo.listPublishedStandards();
    const stdMap = new Map(standards.map((s) => [s.id, s]));

    res.json({
      profiles: profiles.map((p) => ({
        ...serializeProfile(p),
        standard: stdMap.get(p.standardId) ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Sign up new learner on this device
router.post('/auth/signup', async (req, res, next) => {
  try {
    const body = z
      .object({
        deviceId: z.string().min(4).max(120),
        name: z.string().trim().min(1).max(60),
        avatar: avatarSchema.default('sprout'),
        standardId: z.string().min(1),
        language: langSchema.default('hi'),
        pin: pinSchema,
      })
      .parse(req.body);

    const repo = await getRepository();
    const existingOnDevice = await repo.listProfilesByDevice(body.deviceId);
    if (existingOnDevice.length >= 8) {
      throw new AppError(400, 'Maximum 8 profiles per device reached');
    }

    const standard = await repo.getStandardById(body.standardId);
    if (!standard || !standard.isPublished) {
      throw new AppError(400, 'Selected standard is not available');
    }

    const pinHash = await bcrypt.hash(body.pin, 10);
    const profile = await repo.createProfile({
      deviceId: body.deviceId,
      name: body.name,
      avatar: body.avatar,
      standardId: body.standardId,
      language: body.language as LanguageCode,
      pinHash,
      isGuest: false,
    });

    const token = signStudentToken(profile.id, false);
    res.status(201).json({
      token,
      profile: { ...serializeProfile(profile), standard },
    });
  } catch (err) {
    next(err);
  }
});

// Student PIN login with 3-strike 60-second lockout
router.post('/auth/login', async (req, res, next) => {
  try {
    const body = z
      .object({
        profileId: z.string().min(1),
        pin: pinSchema,
      })
      .parse(req.body);

    const repo = await getRepository();
    const profile = await repo.getProfileById(body.profileId);
    if (!profile || profile.isGuest) {
      throw new AppError(404, 'Profile not found');
    }

    const now = Date.now();
    if (profile.lockedUntil) {
      const lockEnd = new Date(profile.lockedUntil).getTime();
      if (lockEnd > now) {
        const remainingSeconds = Math.ceil((lockEnd - now) / 1000);
        res.status(423).json({
          error: 'Account temporarily locked',
          lockedUntil: profile.lockedUntil,
          remainingSeconds,
        });
        return;
      }
      // Lockout expired: reset counters
      await repo.updateProfile(profile.id, { failedAttempts: 0, lockedUntil: null });
      profile.failedAttempts = 0;
      profile.lockedUntil = null;
    }

    const valid = await bcrypt.compare(body.pin, profile.pinHash);
    if (!valid) {
      const nextAttempts = profile.failedAttempts + 1;
      if (nextAttempts >= 3) {
        const lockedUntil = new Date(now + 60_000).toISOString();
        await repo.updateProfile(profile.id, { failedAttempts: 0, lockedUntil });
        res.status(423).json({
          error: 'Too many wrong attempts. Locked for 60 seconds.',
          lockedUntil,
          remainingSeconds: 60,
        });
        return;
      }
      await repo.updateProfile(profile.id, { failedAttempts: nextAttempts });
      res.status(401).json({
        error: 'Incorrect PIN',
        attemptsRemaining: 3 - nextAttempts,
      });
      return;
    }

    const updated = await repo.updateProfile(profile.id, { failedAttempts: 0, lockedUntil: null });
    const standard = await repo.getStandardById(profile.standardId);
    const token = signStudentToken(profile.id, false);
    res.json({
      token,
      profile: { ...serializeProfile(updated ?? profile), standard },
    });
  } catch (err) {
    next(err);
  }
});

// Forgot PIN: verify dictated name + standard -> set new PIN
router.post('/auth/forgot-pin', async (req, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().trim().min(1).max(60),
        standardId: z.string().min(1),
        newPin: pinSchema,
      })
      .parse(req.body);

    const repo = await getRepository();
    const profile = await repo.findProfileByNameAndStandard(body.name, body.standardId);
    if (!profile) {
      throw new AppError(404, 'No matching learner found for that name and class');
    }

    const pinHash = await bcrypt.hash(body.newPin, 10);
    const updated = await repo.updateProfile(profile.id, {
      pinHash,
      failedAttempts: 0,
      lockedUntil: null,
    });
    const standard = await repo.getStandardById(profile.standardId);
    const token = signStudentToken(profile.id, false);
    res.json({
      token,
      profile: { ...serializeProfile(updated ?? profile), standard },
    });
  } catch (err) {
    next(err);
  }
});

// Try as guest (1-day token, unsaved progress)
router.post('/auth/guest', async (req, res, next) => {
  try {
    const body = z
      .object({
        deviceId: z.string().min(4).max(120),
        language: langSchema.default('hi'),
        standardId: z.string().optional(),
      })
      .parse(req.body);

    const repo = await getRepository();
    const standards = await repo.listPublishedStandards();
    if (standards.length === 0) {
      throw new AppError(400, 'No published standards available');
    }
    const chosenStd =
      (body.standardId ? standards.find((s) => s.id === body.standardId) : null) ??
      standards.find((s) => s.key === '8') ??
      standards[0];

    const pinHash = await bcrypt.hash('0000', 6);
    const guest = await repo.createProfile({
      deviceId: body.deviceId,
      name: 'Guest',
      avatar: 'sprout',
      standardId: chosenStd.id,
      language: body.language as LanguageCode,
      pinHash,
      isGuest: true,
    });

    const token = signStudentToken(guest.id, true);
    res.status(201).json({
      token,
      profile: { ...serializeProfile(guest), standard: chosenStd },
    });
  } catch (err) {
    next(err);
  }
});

// Current logged-in student profile
router.get('/auth/me', requireStudent, async (req, res, next) => {
  try {
    const repo = await getRepository();
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');
    const standard = await repo.getStandardById(profile.standardId);
    res.json({ profile: { ...serializeProfile(profile), standard } });
  } catch (err) {
    next(err);
  }
});

// Update student language, avatar, or standard (changing standard requires PIN verification for non-guests)
router.patch('/auth/me', requireStudent, async (req, res, next) => {
  try {
    const body = z
      .object({
        language: langSchema.optional(),
        avatar: avatarSchema.optional(),
        standardId: z.string().min(1).optional(),
        pin: pinSchema.optional(),
      })
      .parse(req.body);

    const repo = await getRepository();
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const patch: Partial<ProfileRecord> = {};
    if (body.language) patch.language = body.language;
    if (body.avatar) patch.avatar = body.avatar;

    if (body.standardId && body.standardId !== profile.standardId) {
      if (!profile.isGuest) {
        if (!body.pin) {
          throw new AppError(400, 'PIN is required to change your class');
        }
        const ok = await bcrypt.compare(body.pin, profile.pinHash);
        if (!ok) {
          throw new AppError(401, 'Incorrect PIN');
        }
      }
      const std = await repo.getStandardById(body.standardId);
      if (!std || !std.isPublished) {
        throw new AppError(400, 'Selected class is not available');
      }
      patch.standardId = body.standardId;
    }

    const updated = await repo.updateProfile(profile.id, patch);
    const standard = await repo.getStandardById((updated ?? profile).standardId);
    res.json({ profile: { ...serializeProfile(updated ?? profile), standard } });
  } catch (err) {
    next(err);
  }
});

export default router;
