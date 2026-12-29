/**
 * Runs once before all e2e files:
 *  1. checks that the API has been built (the tests exercise dist/main.js,
 *     the same code that ships, with its real bootstrap: Helmet, pipes, CORS);
 *  2. creates the test database if needed and applies every migration;
 *  3. empties it, so each run starts from the same state;
 *  4. hands the settings to the test files through `provide`.
 *
 * Safety: the database name must end in "_test". This setup deletes every
 * row, so it refuses to touch anything that looks like a real database.
 */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from 'pg';
import type { TestProject } from 'vitest/node';

const BACKEND_DIR = resolve(import.meta.dirname, '../../..');

/** Fixed, test-only signing secret (the API refuses secrets under 32 chars). */
const TEST_JWT_SECRET = 'e2e-only-secret-never-used-outside-the-test-suite';

export interface E2eSettings {
  databaseUrl: string;
  jwtSecret: string;
  filesDir: string;
}

declare module 'vitest' {
  interface ProvidedContext {
    e2e: E2eSettings;
  }
}

function testDatabaseUrl(): URL {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Add it to backend/.env, for example:\n' +
        '  TEST_DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/elnouzalaa_test?schema=public"',
    );
  }
  const url = new URL(raw);
  const name = url.pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(`TEST_DATABASE_URL must name a database ending in "_test" (got "${name}"): the e2e setup deletes every row in it.`);
  }
  return url;
}

async function createDatabaseIfMissing(url: URL) {
  const name = url.pathname.slice(1);
  const admin = new URL(url);
  admin.pathname = '/postgres';
  admin.search = '';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    // Identifiers cannot be bound as parameters; the name was checked above
    // and is quoted here.
    if (found.rowCount === 0) await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
  } finally {
    await client.end();
  }
}

/** Deletes every row except the migration history. */
async function emptyDatabase(url: URL) {
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  try {
    const { rows } = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
    );
    if (rows.length > 0) {
      await client.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} CASCADE`);
    }
  } finally {
    await client.end();
  }
}

/** Refuses to test an old build: the results would describe code that no longer exists. */
function assertFreshBuild() {
  const main = join(BACKEND_DIR, 'dist/main.js');
  if (!existsSync(main)) {
    throw new Error('dist/main.js not found: run `npm run build` before `npm run test:e2e`.');
  }
  const builtAt = statSync(main).mtimeMs;
  const sources = readdirSync(join(BACKEND_DIR, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'));
  const newer = sources.find((file) => statSync(join(BACKEND_DIR, 'src', file)).mtimeMs > builtAt);
  if (newer) {
    throw new Error(`src/${newer} changed after the last build: run \`npm run build\` before \`npm run test:e2e\`.`);
  }
}

export default async function setup(project: TestProject) {
  assertFreshBuild();

  const url = testDatabaseUrl();
  await createDatabaseIfMissing(url);
  // `prisma migrate deploy` only applies pending migrations; it never resets.
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
  await emptyDatabase(url);

  const filesDir = mkdtempSync(join(tmpdir(), 'elnouzalaa-e2e-files-'));
  project.provide('e2e', { databaseUrl: url.toString(), jwtSecret: TEST_JWT_SECRET, filesDir });

  return () => rmSync(filesDir, { recursive: true, force: true });
}
