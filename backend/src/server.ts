import 'dotenv/config';
import { bootstrapDatabaseAndAdmin, createStandaloneApp } from './app.ts';

const PORT = Number(process.env.PORT) || 4000;

async function start() {
  await bootstrapDatabaseAndAdmin();
  const app = createStandaloneApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bolo backend listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Bolo backend:', err);
  process.exit(1);
});
