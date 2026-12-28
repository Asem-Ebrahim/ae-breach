import type { Outcome } from './attack.ts';
import type { Attack, Kind } from './types.ts';

const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
function js(v: unknown): string {
  if (typeof v === 'string') return v.length > 200 && /^(.)\1*$/.test(v) ? `${quote(v[0])}.repeat(${v.length})` : quote(v);
  if (Array.isArray(v)) return `[${v.map(js).join(', ')}]`;
  if (v && typeof v === 'object') {
    const inner = Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${/^[a-z_$][\w$]*$/i.test(k) ? k : quote(k)}: ${js(x)}`).join(', ');
    return inner ? `{ ${inner} }` : '{}';
  }
  return String(v);
}

const NAMES: Record<Kind, string> = {
  login: 'needs a signed-in person', role: 'is not for everybody', owner: 'does not hand out what belongs to somebody else', input: 'refuses wrong values', limit: 'stops repeated attempts',
};

/** Writes the test that would have noticed the missing guard. */
export function testFor(kind: Kind, route: string, { ask, attack }: Outcome, hole = false): { name: string; code: string } {
  const a = ask!, name = `${route} ${a.body && kind === 'login' && 'password' in (a.body as object) ? 'refuses a wrong password' : NAMES[kind]}`;
  const args = [a.as ? quote(a.as) : 'null', quote(a.method), quote(a.path), ...(a.body !== undefined || a.times ? [js(a.body)] : []), ...(a.times ? [String(a.times)] : [])].join(', ');
  return {
    name,
    code: [
      `test(${quote(name)}, ${hole ? "{ todo: 'this route is open right now' }, " : ''}async (t) => {`,
      '  const app = await open(t);',
      `  const reply = await app.ask(${args});`,
      ...(a.leak ? ["  assert.equal(reply.status, 200);", `  assert.ok(!reply.text.includes(${quote(JSON.stringify(/^\d+$/.test(a.leak) ? +a.leak : a.leak))}), ${quote(`${a.as} sees something of ${a.victim}`)});`]
        : [hole ? '  assert.ok([403, 404].includes(reply.status), `the app answered ${reply.status}`);' : `  assert.equal(reply.status, ${(attack.before as NonNullable<Attack['before']>).status});`]),
      '});',
    ].join('\n'),
  };
}

/** The whole file. It needs nothing but Node.js and the settings in breach.json. */
export function testFile(tests: string[], up: string): string {
  return `// Written by AE Breach. Each of these tests fails when the guard it is about goes missing.
// Run them with: node --test
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { test } from 'node:test';

${tests.join('\n\n')}

const root = new URL('${up}', import.meta.url);

/** Starts the app on a free port. People from breach.json sign in when they are needed. */
async function open(t) {
  const config = JSON.parse(readFileSync(new URL('breach.json', root), 'utf8'));
  const port = await new Promise((done) => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => done(port)); }); });
  const win = process.platform === 'win32';
  const app = spawn(config.start, { cwd: root, shell: true, detached: !win, windowsHide: true, stdio: 'ignore', env: { ...process.env, ...config.env, PORT: String(port) } });
  t.after(async () => {
    const gone = new Promise((done) => app.once('exit', done));
    if (app.exitCode !== null) return;
    if (win) spawnSync('taskkill', ['/pid', String(app.pid), '/T', '/F']); else process.kill(-app.pid, 'SIGKILL');
    await gone;
  });
  const ready = () => new Promise((done) => { const s = connect({ port, host: 'localhost' }, () => { s.destroy(); done(true); }).on('error', () => done(false)); });
  for (const end = Date.now() + 30_000; !(await ready());) {
    if (Date.now() > end || app.exitCode !== null) throw new Error('The app did not start');
    await new Promise((done) => setTimeout(done, 40));
  }
  const send = (method, path, body, headers = {}) => fetch(\`http://localhost:\${port}\${path}\`, { method, redirect: 'manual', headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const token = (v) => {
    if (!v || typeof v !== 'object') return undefined;
    for (const [k, x] of Object.entries(v)) if (typeof x === 'string' && /^(access_?token|token|jwt|id_?token|session_?token)$/i.test(k)) return x;
    for (const x of Object.values(v)) { const found = token(x); if (found) return found; }
  };
  async function signIn(name) {
    const [method, path] = config.login.split(' ');
    const res = await send(method, path, config.people[name]);
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const key = token(await res.json().catch(() => null));
    return { ...(key && { authorization: \`Bearer \${key}\` }), ...(cookie && { cookie }) };
  }
  return {
    async ask(as, method, path, body, times = 1) {
      const headers = as ? await signIn(as) : {};
      let res;
      for (let i = 0; i < times; i++) { await res?.arrayBuffer(); res = await send(method, path, body, headers); }
      return { status: res.status, text: await res.text() };
    },
  };
}
`;
}
