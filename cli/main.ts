import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { parseArgs, styleText } from 'node:util';
import { cleanUp } from './box.ts';
import { find } from './find.ts';
import { scan, Trouble } from './scan.ts';
import type { Attack, Report } from './types.ts';

const HELP = `AE Breach takes the guards out of your web app one at a time and checks whether your tests notice.

  ae-breach [folder]     test the project in this folder

  --live                 watch it in the browser
  --list                 only show the guards, run nothing
  --write                put the new tests into the project
  --min <percent>        fail when fewer guards have an alarm (for CI)
  --workers <number>     copies of the project that are tested at the same time
  --json                 print the report as JSON
`;

const page = () => readFileSync([new URL('page.html', import.meta.url), new URL('../dist/page.html', import.meta.url)].find((u) => existsSync(u)) ?? new URL('page.html', import.meta.url), 'utf8');
/** The report goes into a script element, so nothing in it may end that element. */
const embed = (r: Report | null) => page().replace('<script type="application/json" id="report">null</script>', () => `<script type="application/json" id="report">${JSON.stringify(r).replace(/</g, '\\u003c')}</script>`);

function live(state: { report: Report | null }) {
  const watching = new Set<ServerResponse>();
  const server = createServer((req, res) => {
    // Only pages from this computer may read it, whatever name they use for it.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) { res.writeHead(403).end(); return; }
    if (req.url === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write(`data: ${JSON.stringify(state.report)}\n\n`);
      watching.add(res);
      req.on('close', () => watching.delete(res));
    } else if (req.url === '/') res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(embed(state.report).replace('<html', '<html data-live'));
    else res.writeHead(404).end();
  });
  return {
    send: () => { for (const r of watching) r.write(`data: ${JSON.stringify(state.report)}\n\n`); },
    open: () => new Promise<string>((done, fail) => {
      server.once('error', (e: NodeJS.ErrnoException) => (e.code === 'EADDRINUSE' ? server.listen(0, '127.0.0.1') : fail(e)));
      server.once('listening', () => done(`http://localhost:${(server.address() as AddressInfo).port}`));
      server.listen(4850, '127.0.0.1');
    }),
  };
}

const WHY: Record<NonNullable<Attack['reason']>, string> = {
  crash: 'the app crashed before it gave anything away', refused: 'another guard still said no', same: 'the reply was harmless', noRequest: 'no example of a normal request was found', notRefused: 'no request was found that this guard refuses', noStart: 'the app did not start without it',
};
const paint = (r: Report, id: number) => {
  const g = r.guards.find((x) => x.id === id)!, { check, attack: a } = g;
  const state = check!.result === 'rang' ? styleText('green', 'alarm   ') : a!.result === 'open' ? styleText(['bold', 'red'], 'NO ALARM') : styleText('yellow', 'no alarm');
  const end = check!.result === 'rang' ? '' : a!.result === 'open' ? `${a!.after!.as ?? 'a stranger'} got in with ${a!.after!.method} ${a!.after!.path}` : WHY[a!.reason!];
  return `  ${state}  ${`${g.file}:${g.line}`.padEnd(30)} ${g.name.slice(0, 48).padEnd(49)}${styleText('dim', end)}`;
};

async function main(): Promise<number> {
  const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { live: { type: 'boolean' }, list: { type: 'boolean' }, write: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, min: { type: 'string' }, workers: { type: 'string' } } });
  if (o.help) { console.log(HELP); return 0; }
  const root = resolve(positionals[0] ?? '.');
  if (!existsSync(root)) throw new Trouble(`There is no folder ${root}`);
  const whole = (name: 'min' | 'workers', most: number) => {
    if (o[name] === undefined) return undefined;
    const n = Number(o[name]);
    if (!Number.isInteger(n) || n < (name === 'min' ? 0 : 1) || n > most) throw new Trouble(`--${name} needs a whole number up to ${most}`);
    return n;
  };
  const min = whole('min', 100), workers = whole('workers', 32);

  if (o.list) {
    const plan = find(root);
    if (o.json) { console.log(JSON.stringify(plan, null, 2)); return 0; }
    for (const r of plan.routes) console.log(`${styleText('bold', r.id)}\n${r.guards.map((id) => { const g = plan.guards.find((x) => x.id === id)!; return `  ${g.kind.padEnd(6)} ${`${g.file}:${g.line}`.padEnd(34)} ${g.name}\n`; }).join('') || styleText('dim', '  no guard found\n')}`);
    for (const b of plan.blind) console.log(styleText('yellow', `Not understood: ${b.name}  ${b.file}:${b.line}`));
    console.log(`${plan.guards.length} guards on ${plan.routes.length} routes`);
    return 0;
  }

  if (!existsSync(new URL('page.html', import.meta.url)) && !existsSync(new URL('../dist/page.html', import.meta.url))) throw new Trouble('Run "npm run build" first');
  const say = (text: string) => { if (!o.json) console.log(text); };
  const state: { report: Report | null } = { report: null }, view = o.live ? live(state) : null, shown = new Set<number>();
  if (view) say(`Watch it on ${await view.open()}`);
  const report = await scan(root, {
    workers,
    onChange: (r, id) => {
      if (!state.report) say(`\n${styleText('bold', r.project)}: ${r.guards.length} guards on ${r.routes.length} routes\n`);
      state.report = r;
      const g = id && r.guards.find((x) => x.id === id);
      if (g && g.attack && !shown.has(g.id)) { shown.add(g.id); say(paint(r, g.id)); }
      view?.send();
    },
  });
  view?.send();

  const out = join(root, '.breach');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'report.html'), embed(report));
  writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  if (o.json) console.log(JSON.stringify(report, null, 2));
  for (const h of report.holes) say(`  ${styleText(['bold', 'red'], 'OPEN NOW')}  ${`${h.file}:${h.line}`.padEnd(30)} ${h.attack.after!.as ?? 'A stranger'} can use ${h.attack.after!.method} ${h.attack.after!.path}, which belongs to ${h.attack.victim}`);
  for (const b of report.blind) say(`  ${styleText('yellow', 'not checked')} ${b.file}:${b.line} ${b.name}`);
  const wired = report.guards.filter((g) => g.check!.result === 'rang').length, share = Math.round((wired / Math.max(1, report.guards.length)) * 100), proven = report.guards.filter((g) => g.test?.proven).length;
  say(`\n${wired} of ${report.guards.length} guards have an alarm (${share}%), checked in ${report.seconds} seconds`);
  if (report.file && o.write) {
    const file = join(root, report.file.path);
    if (existsSync(file) && !readFileSync(file, 'utf8').startsWith('// Written by AE Breach')) throw new Trouble(`${report.file.path} exists and was not written by AE Breach, so it stays as it is`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, report.file.text);
    say(`${proven} new tests are in ${report.file.path}`);
  } else if (proven) say(`${proven} new tests are ready. Add them with --write`);
  say(`The report is in ${join(out, 'report.html')}`);
  if (view) { say('Press Ctrl+C to stop'); cleanUp(); await new Promise(() => {}); }
  return min !== undefined && share < min ? 1 : 0;
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { cleanUp(); process.exit(130); });
try { process.exitCode = await main(); } catch (e) {
  console.error(e instanceof Trouble || (e as { code?: string }).code?.startsWith('ERR_PARSE_ARGS') ? `\n${(e as Error).message}\n` : e);
  process.exitCode = 2;
} finally { cleanUp(); }
process.exit();
