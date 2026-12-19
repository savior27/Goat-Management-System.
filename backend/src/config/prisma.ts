import { PrismaClient } from '@prisma/client';
import { env, isDatabaseConfigured } from './env.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export interface DatabaseStatusResult {
  status: 'connected' | 'disconnected' | 'unconfigured';
  message: string;
}

/**
 * Verifies PostgreSQL availability without ever exposing connection strings or credentials.
 */
export async function checkDatabaseHealth(): Promise<DatabaseStatusResult> {
  if (!isDatabaseConfigured()) {
    return {
      status: 'unconfigured',
      message: 'Set PostgreSQL credentials in backend/.env and run Prisma migrations.',
    };
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: 'connected',
      message: 'PostgreSQL connection verified via Prisma.',
    };
  } catch {
    return {
      status: 'disconnected',
      message: 'PostgreSQL is unreachable or database has not been migrated yet.',
    };
  }
}
