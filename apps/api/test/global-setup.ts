import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config } from 'dotenv';

export default function globalSetup() {
  const env = config({ path: resolve(__dirname, '../.env.test'), override: true }).parsed ?? {};
  if (!env.DATABASE_URL?.includes('edu_test')) throw new Error('Refusing to run e2e against a non-test database');
  execSync('npx prisma migrate deploy', { cwd: resolve(__dirname, '..'), env: { ...process.env, ...env }, stdio: 'pipe' });
}
