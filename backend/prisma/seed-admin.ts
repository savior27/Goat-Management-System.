import dotenv from 'dotenv';
import { z } from 'zod';
import { PrismaClient, UserRole } from '@prisma/client';
import { hashPassword } from '../src/utils/crypto.js';

dotenv.config();

const credentialsSchema = z.object({
  SEED_ADMIN_EMAIL: z.string().trim().email(),
  SEED_ADMIN_PASSWORD: z.string().min(14).max(128),
  SEED_ADMIN_NAME: z.string().trim().min(2).max(120),
});

const credentials = credentialsSchema.safeParse(process.env);
if (!credentials.success) {
  throw new Error(
    'Set a valid SEED_ADMIN_EMAIL, SEED_ADMIN_NAME, and SEED_ADMIN_PASSWORD (14-128 characters) before seeding.'
  );
}

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const email = credentials.data.SEED_ADMIN_EMAIL.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== UserRole.ADMIN) {
      throw new Error('The requested administrator email belongs to a non-admin user.');
    }
    console.log('Administrator already exists; no account data was changed.');
    return;
  }

  await prisma.user.create({
    data: {
      fullName: credentials.data.SEED_ADMIN_NAME,
      email,
      passwordHash: await hashPassword(credentials.data.SEED_ADMIN_PASSWORD),
      role: UserRole.ADMIN,
    },
  });
  console.log('Initial administrator created.');
}

main()
  .catch((error: unknown) => {
    console.error('Administrator seeding failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
