import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { connect, createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { rig } from './find.ts';
import type { Guard } from './types.ts';

export interface Config {
  test: string;
  start: string;
  /** Runs once in every copy before anything else, for projects that have to be compiled. */
  build?: string;
  login?: string;
  people: Record<string, Record<string, unknown>>;
  /** Example requests for routes that no test calls, such as { "POST /orders": { "quantity": 1 } } */
  bodies?: Record<string, unknown>;
  env?: Record<string, string>;
  /** Where the new tests go. */
  tests?: string;
}

/** Only what programs need to run. Keys and database addresses in the environment of the person stay out of the copies. */
const PASS = /^(path|pathext|systemroot|systemdrive|windir|comspec|temp|tmp|tmpdir|home|homedrive|homepath|userprofile|username|user|appdata|localappdata|programdata|programfiles.*|number_of_processors|processor_architecture|lang|lc_.*|tz|shell|term|os)$/i;
export const cleanEnv = (extra: Record<string, string | undefined> = {}): NodeJS.ProcessEnv => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => PASS.test(k))), ...extra });

const LEAVE = new Set(['node_modules', '.git', '.breach', 'coverage']);
const running = new Set<ChildProcess>();
const boxes = new Set<string>();

/** A copy of the project outside of its folder. Files with secrets (.env) are not copied. */
export function makeBox(root: string, guards: Guard[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'ae-breach-'));
  boxes.add(dir);
  cpSync(root, dir, { recursive: true, filter: (from) => from === root || (!LEAVE.has(basename(from)) && !/^\.env(\.|$)/.test(basename(from)) && !lstatSync(from).isSymbolicLink()) });
  for (let up = root; ; up = dirname(up)) {
    if (existsSync(join(up, 'node_modules'))) { symlinkSync(join(up, 'node_modules'), join(dir, 'node_modules'), 'junction'); break; }
    if (dirname(up) === up) break;
  }
  for (const [file, list] of Map.groupBy(guards, (g) => g.file)) writeFileSync(join(dir, file), rig(readFileSync(join(root, file), 'utf8'), list, file));
  return dir;
}

function kill(p: ChildProcess, now = false): void {
  if (p.exitCode !== null || p.signalCode !== null || !p.pid) return;
  if (process.platform === 'win32') (now ? spawnSync : spawn)('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else try { process.kill(-p.pid, 'SIGKILL'); } catch { /* already gone */ }
}
function launch(command: string, cwd: string, env: NodeJS.ProcessEnv): ChildProcess {
  const p = spawn(command, { cwd, env, shell: true, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  running.add(p);
  p.on('exit', () => running.delete(p));
  return p;
}

export async function run(command: string, cwd: string, env: NodeJS.ProcessEnv, ms: number): Promise<{ ok: boolean; late: boolean; out: string }> {
  const p = launch(command, cwd, env);
  let out = '', late = false;
  const take = (d: Buffer) => { if (out.length < 2e6) out += d; };
  p.stdout!.on('data', take); p.stderr!.on('data', take);
  const timer = setTimeout(() => { late = true; kill(p); }, ms);
  const code = await new Promise<number | null>((done) => { p.on('close', done); p.on('error', () => done(1)); });
  clearTimeout(timer);
  return { ok: code === 0 && !late, late, out };
}

const freePort = () => new Promise<number>((done, fail) => {
  const s = createServer().once('error', fail).listen(0, () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); });
});
const answers = (port: number) => new Promise<boolean>((done) => {
  const s = connect({ port, host: 'localhost' }, () => { s.destroy(); done(true); }).on('error', () => done(false));
});

export interface App { base: string; stop: () => Promise<void> }
/** Starts the app of a copy on a free port of this computer. */
export async function startApp(box: string, config: Config, breach?: number): Promise<App> {
  const port = await freePort();
  const p = launch(config.start, box, cleanEnv({ ...config.env, PORT: String(port), ...(breach && { AE_BREACH: String(breach) }) }));
  let out = '', gone = false;
  const take = (d: Buffer) => { out = (out + d).slice(-4000); };
  p.stdout!.on('data', take); p.stderr!.on('data', take);
  const exit = new Promise<void>((done) => { p.on('close', () => { gone = true; done(); }); p.on('error', () => { gone = true; done(); }); });
  const stop = async () => { kill(p); await exit; };
  for (const end = Date.now() + 30_000; Date.now() < end && !gone;) {
    if (await answers(port)) return { base: `http://localhost:${port}`, stop };
    await new Promise((r) => setTimeout(r, 40));
  }
  await stop();
  throw new Error(`"${config.start}" did not open port ${port} (taken from the variable PORT).\n${out.trim()}`);
}

export function cleanUp(): void {
  for (const p of running) kill(p, true);
  for (const dir of boxes) {
    // Take the link away first, so that nothing can ever follow it into the real node_modules.
    try { unlinkSync(join(dir, 'node_modules')); } catch { /* there was none */ }
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); boxes.delete(dir); } catch { /* the system clears its temporary folder */ }
  }
}
