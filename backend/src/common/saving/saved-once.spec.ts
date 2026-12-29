import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { isSavedOnce } from './saved-once.js';

const SRC = join(import.meta.dirname, '../..');

/** POST routes that may run twice when an answer is lost, and why that is right. */
const NOT_SAVED_ONCE = [
  // Sign-in, passwords and support: their answers hold secrets, and must not be kept.
  ...[
    'login', 'login/code', 'login/enable', 'login/setup', 'logout', 'password', 'password-reset', 'password-reset/confirm', 'refresh', 'register',
    'two-factor/disable', 'two-factor/enable', 'two-factor/recovery-codes', 'two-factor/setup',
  ].map((path) => `POST /auth/${path}`),
  'POST /system-admin/agencies/:id/admins/:userId/two-factor/reset',
  'POST /system-admin/agencies/:id/impersonate',
  // Nothing is recorded, or only a line in the activity log.
  'POST /activity/exports',
  'POST /customers/import/check',
  'POST /passports/read',
  // Hiding a list twice hides it once.
  'POST /settings/first-steps/hide',
  // An upload no record uses is deleted after a day.
  'POST /files',
  // Many customers in one request, each in its own transaction: the file is checked again before a second try.
  'POST /customers/import',
  // Seen at once in the list beside the button, and removed with a click.
  'POST /tasks',
  'POST /umrah/stays/:stayId/copy',
  'POST /umrah/stays/:stayId/proposal',
  'POST /umrah/stays/:stayId/rooms',
  // The platform's own lists, seen by its admin at once.
  'POST /lookups/airlines',
  'POST /lookups/airports',
  'POST /lookups/hotels',
  'POST /system-admin/announcements',
  'POST /system-admin/invoices',
];

/** Every route of every controller: "POST /bookings/:id/payments" -> marked or not. */
async function routes() {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.controller.ts'));
  const found = new Map<string, boolean>();
  for (const file of files) {
    const module = (await import(pathToFileURL(join(SRC, file)).href)) as Record<string, unknown>;
    for (const controller of Object.values(module)) {
      const root = typeof controller === 'function' ? Reflect.getMetadata(PATH_METADATA, controller) : undefined;
      if (typeof controller !== 'function' || root === undefined) continue;
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = controller.prototype[name];
        const method = typeof handler === 'function' ? Reflect.getMetadata(METHOD_METADATA, handler) : undefined;
        if (method === undefined) continue;
        const path = [root, Reflect.getMetadata(PATH_METADATA, handler)].filter((part) => part && part !== '/').join('/');
        found.set(`${RequestMethod[method]} /${path}`, isSavedOnce(handler));
      }
    }
  }
  return found;
}

describe('@SavedOnce', () => {
  let all: Map<string, boolean>;
  // Loads every controller of the API: long on a busy machine, and not what is tested.
  beforeAll(async () => void (all = await routes()), 60_000);

  it('is on every POST route, except those listed here with a reason', () => {
    const posts = [...all].filter(([route]) => route.startsWith('POST '));
    expect(posts.length).toBeGreaterThan(40);
    expect(posts.filter(([, marked]) => !marked).map(([route]) => route).sort()).toEqual([...NOT_SAVED_ONCE].sort());
  });
});
