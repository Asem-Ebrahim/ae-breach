import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { redact } from '../cli/attack.ts';
import { cleanEnv, cleanUp } from '../cli/box.ts';
import { scan } from '../cli/scan.ts';

const folder = (p: string) => fileURLToPath(new URL(p, import.meta.url));
after(cleanUp);

test('a CommonJS project with cookies, a service layer and thrown errors', async () => {
  const root = folder('fixtures/notes'), before = readFileSync(join(root, 'service.js'), 'utf8');
  const r = await scan(root, { workers: 2 });
  const of = (kind: string) => r.guards.filter((g) => g.kind === kind);
  assert.deepEqual(r.routes.map((x) => x.id).sort(), ['GET /api/notes', 'GET /api/notes/:noteId', 'POST /api/session', 'PUT /api/notes/:noteId']);
  const door = of('login').find((g) => g.name === 'signedIn')!;
  assert.equal(door.check!.result, 'rang');
  assert.deepEqual(door.check!.failed, ['strangers see nothing']);
  const theirs = of('owner').find((g) => g.name.startsWith('note.ownerId'))!;
  assert.equal(theirs.check!.result, 'unseen');
  assert.equal(theirs.attack!.result, 'open');
  assert.equal(theirs.attack!.before!.status, 403);
  assert.equal(theirs.test!.proven, true);
  assert.equal(of('owner').find((g) => g.file === 'service.js' && g.name.startsWith('n.'))!.test!.proven, true);
  assert.equal(of('input')[0].attack!.result, 'open');
  assert.equal(r.holes.length, 0);
  assert.equal(readFileSync(join(root, 'service.js'), 'utf8'), before, 'the project itself stays as it is');
  assert.ok(!JSON.stringify(r).includes(tmpdir().split(/[\\/]/).at(-1)! + '\\ae-breach'), 'no path of this computer is in the report');
  cleanUp();
  assert.equal(readdirSync(tmpdir()).filter((x) => x.startsWith('ae-breach-')).length, 0);
  assert.ok(existsSync(folder('../node_modules/express/package.json')), 'the real node_modules are untouched');
});

test('the example report holds what the README promises', () => {
  const r = JSON.parse(readFileSync(folder('../docs/example.json'), 'utf8')) as Awaited<ReturnType<typeof scan>>;
  assert.equal(r.guards.length, 22);
  assert.equal(r.guards.filter((g) => g.check!.result === 'rang').length, 11);
  assert.equal(r.guards.filter((g) => g.test?.proven).length, 10);
  assert.deepEqual(r.holes.map((h) => h.route), ['GET /invoices/:id']);
});

test('secrets stay out of reports and copies', () => {
  assert.deepEqual(redact({ token: 'abc', user: { password: 'x', name: 'Ann' } }), { token: '•••', user: { password: '•••', name: 'Ann' } });
  process.env.DATABASE_URL = 'postgres://real';
  assert.equal(cleanEnv().DATABASE_URL, undefined);
  assert.equal(cleanEnv({ A: '1' }).A, '1');
});
