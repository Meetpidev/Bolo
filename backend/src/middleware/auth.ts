import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AdminRole } from '../types.ts';
import { getRepository } from '../db/repository.ts';

// Use configured JWT_SECRET or an ephemeral strong random fallback in dev memory
const FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret !== 'replace-with-a-strong-random-secret') {
    return envSecret;
  }
  return FALLBACK_SECRET;
}

export interface StudentTokenPayload {
  sub: string;
  role: 'STUDENT';
  isGuest: boolean;
}

export interface AdminTokenPayload {
  sub: string;
  role: AdminRole;
  email: string;
}

export type AuthPayload = StudentTokenPayload | AdminTokenPayload;

declare global {
  namespace Express {
    interface Request {
      studentAuth?: StudentTokenPayload;
      adminAuth?: AdminTokenPayload;
    }
  }
}

export function signStudentToken(profileId: string, isGuest: boolean): string {
  const payload: StudentTokenPayload = { sub: profileId, role: 'STUDENT', isGuest };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: isGuest ? '1d' : '30d' });
}

export function signAdminToken(adminId: string, role: AdminRole, email: string): string {
  const payload: AdminTokenPayload = { sub: adminId, role, email };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '8h' });
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token || null;
}

export function requireStudent(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AuthPayload;
    if (decoded.role !== 'STUDENT') {
      res.status(403).json({ error: 'Student access required' });
      return;
    }
    req.studentAuth = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AuthPayload;
    if (decoded.role !== 'ADMIN' && decoded.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    const repo = await getRepository();
    const admin = await repo.getAdminById(decoded.sub);
    if (!admin || !admin.isActive) {
      res.status(401).json({ error: 'Admin account inactive or not found' });
      return;
    }
    req.adminAuth = { sub: admin.id, role: admin.role, email: admin.email };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired admin session' });
  }
}

export function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.adminAuth || req.adminAuth.role !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Super admin access required' });
    return;
  }
  next();
}
