import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { find, rig } from '../cli/find.ts';

function project(t: TestContext, files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'ae-find-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text); }
  const plan = find(root);
  return { plan, on: (route: string) => plan.routes.find((r) => r.id === route)?.guards.map((id) => { const g = plan.guards.find((x) => x.id === id)!; return `${g.kind} ${g.name}`; }) };
}
const HEAD = "import express from 'express';\nconst app = express();\n";

test('guards of routers reach their routes, in order and only after they are registered', (t) => {
  const { on } = project(t, {
    'src/app.ts': `${HEAD}import { signedIn, admin } from './mw';\nimport items from './items';\napp.get('/open', (req, res) => res.send('x'));\napp.use(signedIn);\napp.use('/items', admin, items);\napp.get('/late', (req, res) => res.send('x'));`,
    'src/mw.ts': "export const signedIn = (req, res, next) => { if (!req.user) { res.status(401).end(); return; } next(); };\nexport function admin(req, res, next) { if (!req.user.admin) return res.sendStatus(403); next(); }",
    'src/items.ts': "import { Router } from 'express';\nconst r = Router();\nr.get('/:id', (req, res) => res.send('x'));\nexport default r;",
  });
  assert.deepEqual(on('GET /open'), []);
  assert.deepEqual(on('GET /items/:id'), ['login signedIn', 'role admin']);
  assert.deepEqual(on('GET /late'), ['login signedIn']);
});

test('ownership is found in lookups, conditions and database queries', (t) => {
  const { on } = project(t, { 'a.js': `${HEAD}
app.get('/a', (req, res) => res.json(all.filter((x) => x.ownerId === req.user.id)));
app.get('/b/:id', async (req, res) => { const x = await db.get(req.params.id); if (!x || x.author.toString() !== req.user._id.toString()) return res.status(404).end(); res.json(x); });
app.get('/c/:id', async (req, res) => { const x = await prisma.note.findFirst({ where: { id: req.params.id, userId: req.user.id } }); res.json(x); });
app.get('/d/:id', async (req, res) => { const x = await Note.findOne({ _id: req.params.id, owner: req.userId }); res.json(x); });
app.get('/e', (req, res) => { const own = item.userId === req.user.id; res.json({ own }); });
app.post('/f', async (req, res) => { await Note.create({ userId: req.user.id }); res.end(); });` });
  assert.match(on('GET /a')![0], /^owner/);
  assert.match(on('GET /b/:id')![0], /^owner/);
  assert.match(on('GET /c/:id')![0], /^owner userId/);
  assert.match(on('GET /d/:id')![0], /^owner owner/);
  assert.deepEqual(on('GET /e'), [], 'a comparison that decides nothing is no guard');
  assert.deepEqual(on('POST /f'), [], 'saving the owner is no guard');
});

test('a missing thing is no guard, but a refused value is', (t) => {
  const { on } = project(t, { 'a.js': `${HEAD}app.post('/a', (req, res) => { if (!find(req.body.id)) return res.status(404).end(); if (req.body.n < 0) return res.status(400).end(); res.end(); });\napp.post('/b', (req, res) => { const x = Shape.parse(req.body); res.json(x); });` });
  assert.deepEqual(on('POST /a'), ['input req.body.n < 0']);
  assert.deepEqual(on('POST /b'), ['input Shape.parse(req.body)']);
});

test('what cannot be judged is reported', (t) => {
  const { plan } = project(t, { 'a.js': `${HEAD}import { odd } from 'somewhere';\napp.get('/a/:id', odd, (req, res) => db.query('select * from notes where id = ? and user_id = ?', [req.params.id, req.user.id]));` });
  assert.deepEqual(plan.blind.map((b) => b.what).sort(), ['middleware', 'sql']);
});

test('rigged code stays valid and keeps its first lines', (t) => {
  const source = `#!/usr/bin/env node\n'use strict';\nconst express = require('express');\nconst app = express();\napp.get('/a', auth(), (req, res) => { if (req.body.n < 0) return res.status(400).end(); res.json(all.filter((x) => x.ownerId === req.user.id)); });`;
  const { plan } = project(t, { 'a.js': source });
  assert.equal(plan.guards.length, 3);
  const out = rig(source, plan.guards, 'a.js');
  assert.ok(out.startsWith("#!/usr/bin/env node\n'use strict';"));
  new Function(out.split('\n').slice(1).join('\n'));
});

test('routers in chains and tables, and guards made by other packages', (t) => {
  const { plan, on } = project(t, { 'app.ts': `import express, { Router } from 'express';
import { expressjwt as jwt } from 'express-jwt';
const auth = { required: jwt({ secret }), optional: jwt({ secret, credentialsRequired: false }) };
const notes = Router();
notes.put('/:slug', auth.required, async (req, res) => { const n = await get(req.params.slug); const id = req.auth.user.id; if (n.author.id !== id) throw new HttpException(403, {}); res.end(); });
const tags = Router();
tags.get('/', auth.optional, (req, res) => res.end());
const v1 = Router();
const list = [{ path: '/tags', route: tags }];
list.forEach((r) => { v1.use(r.path, r.route); });
const all = Router().use('/notes', notes).use(v1);
const app = express();
app.use('/api', all);` });
  assert.deepEqual(plan.routes.map((r) => r.id).sort(), ['GET /api/tags', 'PUT /api/notes/:slug']);
  assert.deepEqual(on('PUT /api/notes/:slug'), ['login auth.required', 'owner n.author.id !== id']);
  assert.deepEqual(on('GET /api/tags'), []);
  assert.deepEqual(plan.blind, []);
});
