import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      issues: err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  // Multer file limit error
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
    res.status(400).json({ error: 'Uploaded file exceeds the 1MB limit' });
    return;
  }

  // Postgres unique violation
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
    res.status(409).json({ error: 'A record with this unique value already exists' });
    return;
  }

  console.error('[Bolo API Error]', err instanceof Error ? err.message : err);
  res.status(500).json({ error: 'Internal server error' });
}
