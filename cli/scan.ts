import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, dirname, join, posix } from 'node:path';
import { attack, holes, Knowledge, Visit, type Outcome, type Servers, type Talk } from './attack.ts';
import { cleanEnv, makeBox, run, startApp, type Config } from './box.ts';
import { find } from './find.ts';
import type { Finding, Report } from './types.ts';
import { testFile, testFor } from './write.ts';

/** A problem that the person can solve. It is shown without a stack trace. */
export class Trouble extends Error {}

export const EXAMPLE = `{
  "test": "npm test",
  "start": "node src/server.js",
  "login": "POST /login",
  "people": {
    "sara": { "email": "sara@example.test", "password": "…" },
    "omar": { "email": "omar@example.test", "password": "…" }
  }
}`;

export function readConfig(root: string): Config {
  const file = join(root, 'breach.json');
  if (!existsSync(file)) throw new Trouble(`There is no breach.json in ${root}\n\nIt tells AE Breach how to start your app and who can sign in:\n\n${EXAMPLE}`);
  let c: Partial<Config>;
  try { c = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw new Trouble(`breach.json is not valid JSON: ${(e as Error).message}`); }
  for (const key of ['test', 'start'] as const) if (typeof c[key] !== 'string' || !c[key]) throw new Trouble(`breach.json needs "${key}", a command such as ${key === 'test' ? '"npm test"' : '"node src/server.js"'}`);
  if (c.login !== undefined && !/^[A-Z]+ \/\S*$/.test(c.login)) throw new Trouble('"login" in breach.json is a method and a path, such as "POST /login"');
  if (c.tests !== undefined && (/^([/\\]|[a-z]:)|\.\./i.test(c.tests) || !/\.m?js$/.test(c.tests))) throw new Trouble('"tests" in breach.json is a .mjs file inside the project');
  return { ...c, people: c.people ?? {} } as Config;
}

const testNames = (out: string, marks: string): string[] => {
  const names = new Set<string>(), form = new RegExp(`^\\s*(?:${marks})(.+?)(?:\\s*\\(?\\d+(?:\\.\\d+)?\\s*ms\\)?)?\\s*$`);
  for (const line of out.replace(/\x1b\[[0-9;]*m/g, '').split('\n')) {
    const m = form.exec(line);
    if (m && !/^failing tests:|\.(test|spec)\.\w+$|# TODO/.test(m[1])) names.add(m[1].slice(0, 160));
  }
  return [...names];
};
const failures = (out: string) => testNames(out, 'not ok \\d+ - |[✖✗×✕] |● ').slice(0, 20);

export interface Options { workers?: number; onChange?: (r: Report, id?: number) => void }
export async function scan(root: string, options: Options = {}): Promise<Report> {
  const began = Date.now(), config = readConfig(root), plan = find(root);
  if (!plan.routes.length) throw new Trouble(`No Express routes were found in ${root}`);
  const report: Report = {
    version: 1, project: (() => { try { return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name ?? basename(root); } catch { return basename(root); } })(),
    date: new Date().toISOString(), done: false, seconds: 0, tests: { command: config.test, passed: false, names: [] },
    routes: plan.routes, guards: plan.guards.map(({ inserts: _, ...g }) => g), holes: [], blind: plan.blind,
  };
  const tell = (id?: number) => { report.seconds = Math.round((Date.now() - began) / 100) / 10; options.onChange?.(report, id); };
  tell();

  const count = Math.max(1, Math.min(options.workers ?? Math.min(4, Math.ceil(availableParallelism() / 2)), plan.guards.length || 1));
  const boxes = Array.from({ length: count }, () => makeBox(root, plan.guards));
  if (config.build) for (const b of await Promise.all(boxes.map((b) => run(config.build!, b, cleanEnv(config.env), 600_000)))) if (!b.ok) throw new Trouble(`"${config.build}" failed in the copy of the project:\n\n${b.out.trim().slice(-3000)}`);

  // First everything as it is: which guards do the tests reach, and what do their requests look like?
  const seenFile = join(boxes[0], '.ae-seen'), talkFile = join(boxes[0], '.ae-talk'), recorder = join(boxes[0], '.ae-record.mjs');
  writeFileSync(recorder, readFileSync(new URL('record.mjs', import.meta.url)));
  const first = Date.now();
  const base = await run(config.test, boxes[0], cleanEnv({ ...config.env, AE_SEEN: seenFile, AE_TALK: talkFile, NODE_OPTIONS: `${config.env?.NODE_OPTIONS ?? ''} --import=${new URL(`file:///${recorder.replaceAll('\\', '/').replace(/^\//, '')}`).href}`.trim() }), 600_000);
  if (!base.ok) throw new Trouble(`The tests have to pass before AE Breach can start. "${config.test}" failed in a copy of the project:\n\n${base.out.trim().slice(-3000)}\n\nThe copy has no .env files. Settings that the tests need go into "env" in breach.json.`);
  const patience = (Date.now() - first) * 4 + 10_000;
  report.tests.passed = true;
  report.tests.names = testNames(base.out, 'ok \\d+ - |[✔✓√] ').slice(0, 400);
  const lines = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean) : []);
  const seen = new Set(lines(seenFile).map(Number));
  const talk = lines(talkFile).flatMap((l): Talk[] => { try { return [JSON.parse(l)]; } catch { return []; } });
  tell();

  const know = new Knowledge(plan, talk, config), outcomes = new Map<number, Outcome>();
  const visit = async (box: string, breach?: number) => Visit.open(await startApp(box, config, breach), config);
  const start = await visit(boxes[0]).catch((e) => { throw new Trouble((e as Error).message); });
  await know.look(start);
  await start.app.stop();

  const waiting: Finding[] = [...report.guards];
  const servers = (box: string) => {
    let whole: Visit | null = null, broken: Visit | null = null;
    const s = (id?: number): Servers => ({
      whole: async () => (whole ??= await visit(box)),
      broken: async () => (broken ??= await visit(box, id)),
      spoil: async () => { await whole?.app.stop(); whole = null; },
    });
    return { s, next: async () => { await broken?.app.stop(); broken = null; }, end: async () => { await whole?.app.stop(); whole = null; } };
  };
  let looked = false;
  await Promise.all(boxes.map(async (box) => {
    const own = servers(box);
    if (!looked) {
      looked = true;
      for (const { route, outcome } of await holes(plan, know, own.s())) {
        report.holes.push({ route: route.id, file: route.file, line: route.line, attack: outcome.attack });
        outcomes.set(-report.holes.length, outcome);
      }
      tell();
    }
    for (let g = waiting.shift(); g; g = waiting.shift()) {
      if (!seen.has(g.id)) g.check = { result: 'unseen', failed: [] };
      else {
        const r = await run(config.test, box, cleanEnv({ ...config.env, AE_BREACH: String(g.id) }), patience);
        g.check = { result: r.ok ? 'silent' : 'rang', failed: r.ok ? [] : failures(r.out) };
      }
      tell(g.id);
      try {
        const o = await attack(g, plan, know, own.s(g.id));
        g.attack = o.attack;
        outcomes.set(g.id, o);
      } catch { g.attack = { result: 'untried', reason: 'noStart' }; }
      await own.next();
      tell(g.id);
    }
    await own.end();
  }));

  // Write a test for every guard that nobody would miss, and prove that it works.
  const path = config.tests ?? 'tests/breach.test.mjs', up = posix.relative(posix.dirname(path), '.') || '.';
  const wanted = report.guards.filter((g) => g.check!.result !== 'rang' && g.attack!.result === 'open');
  const codes = new Map<number, string>(), names = new Set<string>();
  for (const g of wanted) {
    const o = outcomes.get(g.id)!, route = g.routes.find((r) => { const [m, p] = r.split(' '); return m === o.ask!.method && new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, '[^/]+')}$`).test(o.ask!.path); }) ?? g.routes[0];
    let { name, code } = testFor(g.kind, route, o);
    for (let n = 2, plainName = name; names.has(name); n++) { name = `${plainName} (${n})`; code = code.replace(/^test\('(?:[^'\\]|\\.)*'/, () => `test('${name.replace(/'/g, "\\'")}'`); }
    names.add(name);
    g.test = { name, code, proven: false };
    codes.set(g.id, code);
  }
  const open = report.holes.map((h, i) => testFor('owner', h.route, outcomes.get(-i - 1)!, true).code);
  if (wanted.length) {
    const text = testFile([...codes.values()], `${up}/`);
    for (const b of boxes) { mkdirSync(join(b, dirname(path)), { recursive: true }); writeFileSync(join(b, path), text); }
    const only = (g: Finding) => `node --test --test-reporter=tap --test-name-pattern="^${g.test!.name.replace(/[.*+?^${}()|[\]\\"]/g, '.')}$" "${path}"`;
    const whole = await run(`node --test --test-reporter=tap "${path}"`, boxes[0], cleanEnv(config.env), 300_000);
    const good = new Set([...whole.out.matchAll(/^ok \d+ - (.+?)\s*$/gm)].map((m) => m[1]));
    const left = wanted.filter((g) => good.has(g.test!.name));
    await Promise.all(boxes.map(async (box) => {
      for (let g = left.shift(); g; g = left.shift()) {
        const r = await run(only(g), box, cleanEnv({ ...config.env, AE_BREACH: String(g.id) }), 60_000);
        g.test!.proven = !r.ok && /^not ok/m.test(r.out);
        tell(g.id);
      }
    }));
  }
  const proven = wanted.filter((g) => g.test!.proven).map((g) => codes.get(g.id)!);
  if (proven.length + open.length) report.file = { path, text: testFile([...proven, ...open], `${up}/`) };
  report.done = true;
  tell();
  return report;
}
