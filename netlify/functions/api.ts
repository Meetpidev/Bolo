import serverless from 'serverless-http';
import { bootstrapDatabaseAndAdmin, createStandaloneApp } from '../../backend/src/app.ts';
import { getRepository } from '../../backend/src/db/repository.ts';

const apiHandler = serverless(createStandaloneApp());
type LambdaEvent = Parameters<typeof apiHandler>[0];
type LambdaContext = Parameters<typeof apiHandler>[1];

let initialization: Promise<void> | null = null;

async function initializeApi(): Promise<void> {
  await bootstrapDatabaseAndAdmin();
  const repository = await getRepository();
  if (repository.mode !== 'postgres') {
    throw new Error('DATABASE_URL is unavailable; Netlify Functions require persistent PostgreSQL storage.');
  }
}

function getApiPath(event: LambdaEvent): string {
  if (!('path' in event) || typeof event.path !== 'string') return '/api';

  const functionPrefix = '/.netlify/functions/api';
  if (event.path === functionPrefix) return '/api';
  if (event.path.startsWith(`${functionPrefix}/`)) {
    return `/api${event.path.slice(functionPrefix.length)}`;
  }
  if (event.path === '/api' || event.path.startsWith('/api/')) return event.path;
  return `/api${event.path.startsWith('/') ? event.path : `/${event.path}`}`;
}

export async function handler(event: LambdaEvent, context: LambdaContext) {
  const missingVariables = (['DATABASE_URL', 'JWT_SECRET'] as const).filter(
    (name) => !process.env[name]?.trim()
  );
  if (missingVariables.length > 0) {
    return {
      statusCode: 503,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error: `Configure these Netlify function environment variables: ${missingVariables.join(', ')}`,
      }),
    };
  }

  try {
    initialization ??= initializeApi();
    await initialization;
    return await apiHandler({ ...event, path: getApiPath(event) }, context);
  } catch (err) {
    console.error('[Bolo Netlify API]', err instanceof Error ? err.message : err);
    return {
      statusCode: 503,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'The Bolo API could not initialize. Check its function logs.' }),
    };
  }
}
