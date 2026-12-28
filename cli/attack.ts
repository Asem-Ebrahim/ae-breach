import type { App, Config } from './box.ts';
import type { Attack, Exchange, Finding, Plan, Reason, Route } from './types.ts';

export interface Talk { method: string; url: string; body?: unknown; status: number }
type Json = Record<string, unknown>;
interface Ask { as: string | null; method: string; path: string; body?: unknown; times?: number; victim?: string; leak?: string }

const SECRET = /pass(word)?|token|secret|jwt|authorization|api_?key/i;
/** Replies end up in a report that people share, so nothing secret may stay in them. */
export const redact = (v: unknown): unknown => (Array.isArray(v) ? v.map(redact) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET.test(k) && typeof x === 'string' ? '•••' : redact(x)])) : v);
const show = (text: string): string => {
  let out = text;
  try { out = JSON.stringify(redact(JSON.parse(text)), null, 2); } catch { /* not JSON */ }
  return out.length > 700 ? `${out.slice(0, 700)}\n…` : out;
};

/** The people of the project, talking to one running copy of the app. */
export class Visit {
  private keys = new Map<string, Record<string, string>>();
  readonly app: App;
  private constructor(app: App) { this.app = app; }

  static async open(app: App, config: Config): Promise<Visit> {
    const v = new Visit(app);
    if (config.login) for (const [name, body] of Object.entries(config.people)) {
      const [method, path] = config.login.split(' ');
      const res = await v.raw(method, path, body, {});
      const cookies = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      const text = await res.text();
      let token: string | undefined;
      try { token = tokenIn(JSON.parse(text)); } catch { /* cookies only */ }
      if (res.status >= 400 || (!token && !cookies)) throw new Error(`${name} could not sign in with ${config.login}: the app answered ${res.status}`);
      v.keys.set(name, { ...(token && { authorization: `Bearer ${token}` }), ...(cookies && { cookie: cookies }) });
    }
    return v;
  }
  private raw(method: string, path: string, body: unknown, headers: Record<string, string>): Promise<Response> {
    const url = new URL(path, this.app.base);
    if (url.origin !== this.app.base) throw new Error('Only the copy on this computer is attacked');
    return fetch(url, { method, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual', signal: AbortSignal.timeout(8000) });
  }
  async ask({ as, method, path, body, times = 1 }: Ask): Promise<Exchange & { text: string }> {
    let status = 0, text = '';
    for (let i = 0; i < times; i++) {
      try {
        const res = await this.raw(method, path, body, as ? this.keys.get(as) ?? {} : {});
        status = res.status; text = await res.text();
      } catch { status = 0; text = ''; }
    }
    return { as, method, path, body: redact(body), ...(times > 1 && { times }), status, reply: show(text), text };
  }
}
function tokenIn(v: unknown): string | undefined {
  if (!v || typeof v !== 'object') return undefined;
  for (const [k, x] of Object.entries(v)) if (typeof x === 'string' && /^(access_?token|token|jwt|id_?token|session_?token)$/i.test(k)) return x;
  for (const x of Object.values(v)) { const t = tokenIn(x); if (t) return t; }
  return undefined;
}

const idsIn = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => idsIn(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    if (/^(_?id|uuid|slug|key)$/.test(k) && (typeof x === 'string' || typeof x === 'number')) out.add(String(x));
    else if (typeof x === 'object') idsIn(x, out);
  }
  return out;
};
const has = (text: string, id: string) => { try { return idsIn(JSON.parse(text)).has(id); } catch { return false; } };
const params = (path: string) => [...path.matchAll(/:(\w+)/g)].map((m) => m[1]);
const fill = (path: string, id: string, rest: Record<string, string>) => { const last = params(path).at(-1); return path.replace(/:(\w+)\??/g, (_, p) => encodeURIComponent(p === last ? id : rest[p] ?? id)); };
const word = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '').replace(/ies$/, 'y').replace(/s$/, '');

/** What people see in the unchanged app, and what normal requests look like. */
export class Knowledge {
  /** list path → person → ids */
  private lists = new Map<string, Map<string, Set<string>>>();
  private plan: Plan;
  private talk: Talk[];
  private config: Config;
  private names: string[];
  constructor(plan: Plan, talk: Talk[], config: Config) { this.plan = plan; this.talk = talk; this.config = config; this.names = Object.keys(config.people); }

  async look(visit: Visit): Promise<void> {
    for (const r of this.plan.routes) {
      if (r.method !== 'GET' || params(r.path).length || r.path.includes('*')) continue;
      const seen = new Map<string, Set<string>>();
      for (const as of this.names) {
        const x = await visit.ask({ as, method: 'GET', path: r.path });
        if (x.status === 200) try { seen.set(as, idsIn(JSON.parse(x.text))); } catch { /* not JSON */ }
      }
      this.lists.set(r.path, seen);
    }
  }
  /** Lists that hold the things a route is about: /orders for /orders/:id, /products for /admin/products/:id. */
  private about(path: string): Map<string, Set<string>>[] {
    const before = path.slice(0, path.lastIndexOf('/:')), noun = word(before.split('/').at(-1) ?? ''), param = word(params(path).at(-1) ?? '').replace(/id$/, '');
    const score = (p: string) => (p === before ? 3 : word(p.split('/').at(-1)!) === noun ? 2 : param && word(p.split('/').at(-1)!) === param ? 1 : 0);
    return [...this.lists].map(([p, s]) => ({ s, n: score(p) })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.s);
  }
  private recorded(r: Route): { rest: Record<string, string>; talk: Talk }[] {
    const names = params(r.path), shape = new RegExp(`^${r.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)(\\\?)?/g, '([^/]+)')}/?$`);
    return this.talk.filter((t) => t.method === r.method).flatMap((talk) => {
      const m = shape.exec(talk.url.split('?')[0]);
      return m ? [{ talk, rest: Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) }] : [];
    }).sort((a, b) => +(b.talk.status < 300) - +(a.talk.status < 300));
  }
  body(r: Route): unknown { return this.config.bodies?.[r.id] ?? this.recorded(r).find((x) => x.talk.body !== undefined)?.talk.body; }
  /** A path of this route that exists. */
  path(r: Route): string | null {
    const names = params(r.path);
    if (!names.length) return r.path.includes('*') ? null : r.path;
    const past = this.recorded(r)[0]?.rest ?? {};
    const id = this.about(r.path).flatMap((s) => [...s.values()]).flatMap((s) => [...s])[0] ?? past[names.at(-1)!];
    if (!id || names.slice(0, -1).some((n) => !past[n])) return null;
    return fill(r.path, id, past);
  }
  /** Things that one person sees in a list and another does not. */
  private *foreign(sets: Map<string, Set<string>>[]): Generator<{ victim: string; as: string; id: string }> {
    for (const s of sets) for (const victim of this.names) for (const as of this.names) {
      const theirs = s.get(victim), mine = s.get(as);
      if (victim === as || !theirs || !mine) continue;
      const id = [...theirs].find((x) => !mine.has(x));
      if (id) yield { victim, as, id };
    }
  }

  *requests(g: Pick<Finding, 'kind' | 'code' | 'name'>, r: Route): Generator<Ask> {
    const { method } = r, body = this.body(r), path = this.path(r);
    const needsBody = ['POST', 'PUT', 'PATCH'].includes(method);
    if (g.kind === 'owner') { yield* this.steal(r); return; }
    if (!path) return;
    if (g.kind === 'login') {
      if (body && typeof body === 'object' && 'password' in body && r.id === this.config.login) {
        const [victim, real] = Object.entries(this.config.people)[0];
        yield { as: null, method, path, body: { ...real, password: 'not-the-password' }, victim };
        const name = Object.keys(real).find((k) => /mail|user|name|login/i.test(k));
        if (name) yield { as: null, method, path, body: { ...real, [name]: 'nobody@example.test' } };
      } else yield { as: null, method, path, body };
    }
    if (g.kind === 'role') for (const as of this.names) yield { as, method, path, body };
    if (g.kind === 'limit') {
      const most = Math.min(300, Math.max(...[...`${g.name} ${g.code}`.matchAll(/\b\d{1,3}\b/g)].map((m) => +m[0]).filter((n) => n > 1 && n !== 429), 0) || 60);
      if (needsBody && !body) return;
      const guess = r.id === this.config.login ? { ...Object.values(this.config.people)[0], password: 'not-the-password' } : body;
      yield { as: r.id === this.config.login ? null : this.names[0] ?? null, method, path, body: guess, times: most + 2 };
    }
    if (g.kind === 'input' && body && typeof body === 'object' && !Array.isArray(body)) {
      const fields = Object.keys(body).sort((a, b) => +g.code.includes(b) - +g.code.includes(a));
      for (const f of fields) for (const v of [-1, 0, '', ' ', null, undefined, 'x'.repeat(5000), 1e12, 1.5, 'nonsense', {}, []]) {
        const wrong: Json = { ...(body as Json), [f]: v };
        for (const as of this.names.length ? this.names : [null]) yield { as, method, path, body: wrong };
      }
    }
  }
  /** Requests for things that belong to somebody else. */
  *steal(r: Route): Generator<Ask> {
    const { method } = r, body = this.body(r);
    if (params(r.path).length) {
      const past = this.recorded(r)[0]?.rest ?? {};
      for (const { victim, as, id } of this.foreign(this.about(r.path))) yield { as, method, path: fill(r.path, id, past), body, victim };
    } else {
      const s = this.lists.get(r.path);
      if (s) for (const { victim, as, id } of this.foreign([s])) yield { as, method, path: r.path, victim, leak: id };
    }
  }
}

const REFUSED = (s: number) => (s >= 400 && s < 500) || (s >= 300 && s < 400);
const strip = ({ text: _, ...x }: Exchange & { text: string }): Exchange => (x.body && JSON.stringify(x.body).length > 300 ? { ...x, body: shorten(x.body) } : x);
const shorten = (b: unknown): unknown => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === 'string' && v.length > 60 ? `${v.slice(0, 40)}… (${v.length} characters)` : v])) : b);

export interface Servers { whole: () => Promise<Visit>; broken: () => Promise<Visit>; spoil: () => Promise<void> }
export interface Outcome { attack: Attack; ask?: Ask }

/** Sends the same request to the app with the guard and to the app without it, until one gets through. */
export async function attack(g: Finding, plan: Plan, know: Knowledge, servers: Servers): Promise<Outcome> {
  let best: Outcome = { attack: { result: 'untried', reason: 'noRequest' } };
  const routes = g.routes.map((id) => plan.routes.find((r) => r.id === id)!).sort((a, b) => +(b.method === 'GET') - +(a.method === 'GET'));
  if (g.kind === 'limit') await servers.spoil();
  for (const r of routes) for (const ask of know.requests(g, r)) {
    let before = await (await servers.whole()).ask(ask);
    if (before.status === 429 && g.kind !== 'limit') { await servers.spoil(); before = await (await servers.whole()).ask(ask); }
    if (ask.leak ? before.status >= 300 || has(before.text, ask.leak) : !REFUSED(before.status) || (g.kind === 'limit' && before.status !== 429)) {
      if (before.status < 300 && r.method !== 'GET') await servers.spoil();
      if (best.attack.result === 'untried') best = { attack: { result: 'untried', reason: 'notRefused' } };
      continue;
    }
    const after = await (await servers.broken()).ask(ask);
    const open = g.kind === 'limit' ? after.status > 0 && after.status < 500 && after.status !== 429 : ask.leak ? after.status < 300 && after.status > 0 && has(after.text, ask.leak) : after.status >= 200 && after.status < 300;
    const reason: Reason = after.status >= 500 || after.status === 0 ? 'crash' : ask.leak || (after.status < 300 && after.status > 0) ? 'same' : 'refused';
    const now: Outcome = { ask, attack: { result: open ? 'open' : 'held', ...(!open && { reason }), before: strip(before), after: strip(after), victim: ask.victim, ...(ask.leak && { leak: ask.leak }) } };
    if (open) return now;
    if (best.attack.result === 'untried' || (reason === 'crash' && best.attack.reason !== 'crash')) best = now;
  }
  return best;
}

/** Looks for routes of the unchanged app that hand out private things. */
export async function holes(plan: Plan, know: Knowledge, servers: Servers): Promise<{ route: Route; outcome: Outcome }[]> {
  const found = [];
  for (const r of plan.routes) {
    const kinds = r.guards.map((id) => plan.guards.find((g) => g.id === id)!.kind);
    if (!params(r.path).length || kinds.includes('owner') || kinds.includes('role')) continue;
    for (const ask of know.steal(r)) {
      const after = await (await servers.whole()).ask(kinds.includes('login') ? ask : { ...ask, as: null });
      if (r.method !== 'GET') await servers.spoil();
      if (after.status >= 200 && after.status < 300) { found.push({ route: r, outcome: { ask: { ...ask, as: after.as }, attack: { result: 'open' as const, after: strip(after), victim: ask.victim } } }); break; }
    }
  }
  return found;
}
