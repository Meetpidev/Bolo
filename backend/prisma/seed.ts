import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { getRepository } from '../src/db/repository.ts';

async function main() {
  const repo = await getRepository();
  await repo.removeDemoContent();

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();

  if (adminEmail && adminPassword) {
    const existingCount = await repo.countAdmins();
    if (existingCount === 0) {
      const passwordHash = await bcrypt.hash(adminPassword, 10);
      await repo.createAdmin({
        email: adminEmail,
        name: 'Primary Admin',
        passwordHash,
        role: 'SUPER_ADMIN',
      });
      console.log(`Seeded initial SUPER_ADMIN: ${adminEmail}`);
    } else {
      console.log('Admin account already exists; skipping admin creation.');
    }
  } else {
    console.log(
      'ADMIN_EMAIL or ADMIN_PASSWORD not set; skipping admin creation. Use /admin/login first-run setup or set env vars.'
    );
  }

  console.log('Bolo database seed complete.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
