import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';
import type { Blind, Guard, Insert, Kind, Plan, Route } from './types.ts';

const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'out', 'test', 'tests', '__tests__', 'e2e', 'spec', 'public', 'static']);
const METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all']);
const LOOKUPS = new Set(['find', 'filter', 'some', 'every', 'findIndex', 'findLast', 'findLastIndex']);
const QUERIES = /^(find|get|update|delete|remove|count|destroy|select)/i;
const HARMLESS = /^(json|urlencoded|raw|text|static|cors|helmet|morgan|compression|cookieParser|cookieSession|session|logger|pino\w*|favicon|responseTime|requestId|serveStatic|methodOverride|passport\.initialize|passport\.session|initialize|\w*sanitiz\w*|xss\w*|hpp|bodyParser\S*|upload\S*|multer\S*)$/i;

const REFUSAL = /(?:\b(?:status|sendStatus|code|writeHead)\s*\(\s*|\b(?:new\s+)?\w*(?:error|exception|abort|fail|reject)\w*\s*\(\s*(?:['"`][^'"`]*['"`]\s*,\s*)?|\bstatus(?:Code)?\s*[:=]\s*)(4\d\d)\b/gi;
const NAMED: [RegExp, number][] = [[/\bunauthori[sz]ed|\bunauthenticated|redirect\(\s*['"`]\/(?:login|sign-?in)/i, 401], [/\bforbidden/i, 403], [/\bbad_?request|\bunprocessable|\bvalidation_?error/i, 400], [/\btoo_?many/i, 429]];

const OWNER = /(?:^|[._])(?:user|owner|author|customer|account|member|creator|createdby|created_by|postedby|seller|buyer)(?:_?id)?$/i;
const SELF = /(?:(?:^|\.)(?:current_?user|user|session|auth|me|account|claims|viewer|principal)(?:\.(?:_?id|sub|user_?id))|^(?:my|current_?user|viewer|session_?user|user)_?id|\.(?:session|auth|locals|req|request)\.user_?id|^req(?:uest)?\.user_?id)$/i;
const plain = (n: ts.Node) => n.getText().replace(/\.(toString|toHexString)\(\)|^(String|Number)\(|\)$|[!?]/g, '').replace(/\s/g, '');

export function sources(root: string): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!SKIP.has(e.name) && !e.name.startsWith('.')) walk(join(dir, e.name)); }
      else if (/\.[cm]?[jt]s$/.test(e.name) && !/\.(test|spec|d|config)\.[cm]?[jt]s$/.test(e.name)) files.push(join(dir, e.name));
    }
  };
  walk(root);
  return files;
}

type Fn = ts.FunctionLikeDeclaration;
interface Step { owner: ts.Node; at: ts.Node }
interface Use extends Step { prefix: string; expr: ts.Expression }
interface Mount extends Step { prefix: string; child: ts.Node; before: ts.Expression[] }
interface Registration extends Step { method: string; path: string; handlers: ts.Expression[] }

/** Finds the routes of an Express app and everything that turns requests away on them. Nothing is executed. */
export function find(root: string): Plan {
  const program = ts.createProgram(sources(root), { allowJs: true, noLib: true, noEmit: true, skipLibCheck: true, types: [], target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, maxNodeModuleJsDepth: 0 });
  const checker = program.getTypeChecker();
  const files = program.getSourceFiles().filter((f) => !f.isDeclarationFile && !f.fileName.includes('/node_modules/'));
  const mine = new Set<ts.Node>(files);
  const where = (n: ts.Node) => {
    const f = n.getSourceFile();
    return { file: relative(root, f.fileName).split(sep).join('/'), line: f.getLineAndCharacterOfPosition(n.getStart()).line + 1 };
  };

  // ---- What does a name stand for?
  const bare = (e: ts.Node): ts.Node => (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) || ts.isSatisfiesExpression(e) || ts.isAwaitExpression(e) ? bare(e.expression) : e);
  function resolve(node: ts.Node, depth = 0): ts.Node {
    const e = bare(node);
    if (depth > 12) return e;
    if (ts.isCallExpression(e) && e.expression.getText() === 'require' && e.arguments[0]) {
      const all = checker.getSymbolAtLocation(e.arguments[0])?.exports?.get(ts.InternalSymbolName.ExportEquals);
      return all?.valueDeclaration ? resolve(target(all.valueDeclaration), depth + 1) : e;
    }
    if (!ts.isIdentifier(e) && !ts.isPropertyAccessExpression(e)) return e;
    let symbol = checker.getSymbolAtLocation(ts.isIdentifier(e) ? e : e.name);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const d = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
    if (!d || !mine.has(d.getSourceFile()) || d === e) return e;
    const to = target(d);
    return to === d ? d : resolve(to, depth + 1);
  }
  function target(d: ts.Node): ts.Node {
    if (ts.isVariableDeclaration(d) || ts.isPropertyAssignment(d) || ts.isPropertyDeclaration(d)) return d.initializer ?? d;
    if (ts.isExportAssignment(d)) return d.expression;
    if (ts.isBinaryExpression(d)) return d.right;
    if (ts.isPropertyAccessExpression(d) && ts.isBinaryExpression(d.parent)) return d.parent.right;
    if (ts.isShorthandPropertyAssignment(d)) { const s = checker.getShorthandAssignmentValueSymbol(d)?.valueDeclaration; return s ? target(s) : d; }
    return d;
  }
  const isFn = (n: ts.Node): n is Fn => ts.isFunctionLike(n) && 'body' in n && !!n.body;
  /** The router or app that an expression stands for. */
  function router(e: ts.Node): ts.Node | null {
    const n = resolve(e);
    if (ts.isParameter(n) && /^(app|router|server|api)$/i.test(n.name.getText())) return n;
    if (!ts.isCallExpression(n)) return null;
    if (/(^|\.)(Router|express)$/.test(n.expression.getText())) return n;
    // Router().use(…).get(…) is still the same router
    if (ts.isPropertyAccessExpression(n.expression) && (METHODS.has(n.expression.name.text) || n.expression.name.text === 'use')) return router(n.expression.expression);
    const fn = resolve(n.expression);
    if (!isFn(fn)) return null;
    let found: ts.Node | null = null;
    const look = (x: ts.Node) => {
      if (ts.isReturnStatement(x) && x.expression) found ??= bare(x.expression) === n ? null : router(x.expression);
      else if (!ts.isFunctionLike(x)) ts.forEachChild(x, look);
    };
    if (fn.body) look(fn.body);
    return found;
  }

  // ---- Collect everything that is registered on an app or a router
  const uses: Use[] = [], mounts: Mount[] = [], registrations: Registration[] = [], blind: Blind[] = [];
  const paths = (e: ts.Expression): string[] | null => (ts.isStringLiteralLike(e) ? [e.text] : ts.isArrayLiteralExpression(e) && e.elements.length && e.elements.every(ts.isStringLiteralLike) ? e.elements.map((x) => (x as ts.StringLiteral).text) : null);
  const flat = (list: readonly ts.Expression[]): ts.Expression[] => list.flatMap((e) => {
    const n = resolve(e);
    return ts.isArrayLiteralExpression(n) ? flat(n.elements) : [e];
  });
  /** list.forEach((r) => router.use(r.path, r.route)): the paths and routers of the list. */
  function rows(a: ts.Expression, b: ts.Expression): [string, ts.Expression][] | null {
    if (!ts.isPropertyAccessExpression(a) || !ts.isPropertyAccessExpression(b) || !ts.isIdentifier(a.expression)) return null;
    const p = checker.getSymbolAtLocation(a.expression)?.valueDeclaration;
    const call = p && ts.isParameter(p) && p.parent.parent;
    if (!call || !ts.isCallExpression(call) || !ts.isPropertyAccessExpression(call.expression) || !['forEach', 'map'].includes(call.expression.name.text)) return null;
    const list = resolve(call.expression.expression);
    if (!ts.isArrayLiteralExpression(list)) return null;
    return list.elements.flatMap((e): [string, ts.Expression][] => {
      const o = resolve(e);
      if (!ts.isObjectLiteralExpression(o)) return [];
      const get = (name: string) => { const x = o.properties.find((y) => y.name?.getText() === name); return x && ts.isPropertyAssignment(x) ? x.initializer : x && ts.isShorthandPropertyAssignment(x) ? x.name : undefined; };
      const path = get(a.name.text), to = get(b.name.text);
      return path && to && ts.isStringLiteralLike(path) ? [[path.text, to]] : [];
    });
  }
  function visit(n: ts.Node): void {
    ts.forEachChild(n, visit);
    if (!ts.isCallExpression(n) || !ts.isPropertyAccessExpression(n.expression)) return;
    const name = n.expression.name.text;
    if (!METHODS.has(name) && name !== 'use') return;
    // router.route('/x').get(…).post(…)
    let base: ts.Expression = n.expression.expression, routed: string[] | null = null;
    while (ts.isCallExpression(base) && ts.isPropertyAccessExpression(base.expression)) {
      const inner: ts.PropertyAccessExpression = base.expression;
      if (inner.name.text === 'route' && base.arguments[0]) routed = paths(base.arguments[0]);
      else if (!METHODS.has(inner.name.text) && inner.name.text !== 'use') return;
      base = inner.expression;
    }
    const owner = router(base);
    if (!owner) return;
    const args = [...n.arguments], at = n.expression.name;
    if (name === 'use') {
      const table = args.length === 2 && rows(args[0], args[1]);
      if (table) { for (const [p, e] of table) { const child = router(e); if (child) mounts.push({ owner, at, prefix: p, child, before: [] }); } return; }
      const prefix = args[0] && paths(args[0]);
      if (prefix) args.shift();
      const list = flat(args), before: ts.Expression[] = [];
      for (const p of prefix ?? ['']) for (const [i, e] of list.entries()) {
        const child = router(e);
        if (child) mounts.push({ owner, at, prefix: p, child, before: list.slice(0, i).filter((x) => !router(x)) });
        else before.push(e);
        if (!child && !list.slice(i + 1).some(router)) uses.push({ owner, at, prefix: p, expr: e });
      }
      return;
    }
    const own = routed ?? (args[0] && paths(args[0]));
    if (!own) { if (args.length > 1) blind.push({ what: 'path', name: args[0].getText().slice(0, 60), ...where(n), routes: [] }); return; }
    if (!routed) args.shift();
    if (args.length) for (const path of own) registrations.push({ owner, at, method: name === 'all' ? 'GET' : name.toUpperCase(), path, handlers: flat(args) });
  }
  files.forEach(visit);

  // ---- Which guards are there?
  const guards: Guard[] = [], known = new Map<ts.Node, Guard | null>();
  const add = (node: ts.Node, kind: Kind, name: string, shown: ts.Node, inserts: (id: number) => Insert[]): Guard => {
    const id = guards.length + 1;
    const g: Guard = { id, kind, name, code: shown.getText().replace(/\s*\n\s*/g, ' ').slice(0, 240), ...where(node), routes: [], inserts: inserts(id) };
    guards.push(g);
    known.set(node, g);
    return g;
  };
  const wrap = (n: ts.Node, open: string, close: string): Insert[] => [{ at: n.getStart(), text: open, closes: false }, { at: n.getEnd(), text: close, closes: true }];

  /** Follows a function into the functions it calls. */
  function reach(start: ts.Node, see: (n: ts.Node) => void): void {
    const been = new Set<ts.Node>();
    const enter = (n: ts.Node, depth: number) => {
      if (been.has(n) || depth > 4) return;
      been.add(n);
      const walk = (x: ts.Node): void => {
        see(x);
        if (ts.isCallExpression(x)) {
          for (const next of [x.expression, ...x.arguments]) {
            if (!ts.isIdentifier(next) && !ts.isPropertyAccessExpression(next)) continue;
            const to = resolve(next);
            if (isFn(to)) enter(to, depth + 1);
          }
        }
        ts.forEachChild(x, walk);
      };
      walk(n);
    };
    const n = resolve(start);
    enter(n, 0);
  }
  const codes = (text: string): number[] => [...[...text.matchAll(REFUSAL)].map((m) => +m[1]), ...NAMED.filter(([r]) => r.test(text)).map(([, c]) => c)];

  function middleware(e: ts.Expression, route: string): Guard | null {
    const node = bare(e);
    if (known.has(node)) return known.get(node)!;
    known.set(node, null);
    const n = resolve(node), callee = ts.isCallExpression(node) ? node.expression : node;
    const name = ts.isIdentifier(callee) || ts.isPropertyAccessExpression(callee) ? callee.getText() : 'middleware';
    const last = name.split('.').at(-1)!;
    if (isFn(n) && n.parameters.length === 4) return null; // an error handler
    const found = new Set<number>();
    let local = false;
    reach(ts.isCallExpression(n) && !isFn(n) ? n.expression : n, (x) => { local = true; if (ts.isBlock(x) || (ts.isArrowFunction(x) && !ts.isBlock(x.body))) codes(x.getText()).forEach((c) => found.add(c)); });
    const text = node.getText(), made = ts.isCallExpression(n) ? n.expression.getText() : '';
    if (/optional/i.test(last) || (ts.isCallExpression(n) && /credentialsRequired:\s*false/.test(n.getText()))) return null; // lets everybody through
    let kind: Kind | null = null;
    if (found.has(429) || /limit|throttle|slow_?down|brute/i.test(last)) kind = 'limit';
    else if (/role|admin|permi|allow|grant|scope|author[iz|is]e|can[A-Z]/.test(last) || /role|admin/i.test(text)) kind = 'role';
    else if (found.has(401) && found.has(403) && ts.isCallExpression(node) && node.arguments.length) kind = 'role';
    else if (found.has(401) || /jwt|passport|auth/i.test(made) || /^auth\w*\./i.test(name) || /auth|login|logged|signed|session|protect|jwt|token|passport/i.test(last)) kind = 'login';
    else if (found.has(403)) kind = 'role';
    else if (found.has(400) || found.has(422) || /valid|schema|celebrate/i.test(last)) kind = 'input';
    if (HARMLESS.test(name) || HARMLESS.test(last)) return null;
    if (!kind) {
      if (!local || !isFn(n) || found.size) blind.push({ what: 'middleware', name: node.getText().slice(0, 60), ...where(node), routes: [route] });
      return null;
    }
    return add(node, kind, node.getText().replace(/\s+/g, ' ').slice(0, 60), node, (id) => wrap(node, `__ae.door(${id}, `, ')'));
  }

  const refuses = (s: ts.Statement): number | null => {
    const text = s.getText();
    if (text.length > 600) return null;
    const last = ts.isBlock(s) ? s.statements.at(-1) : s;
    if (!last || !(ts.isReturnStatement(last) || ts.isThrowStatement(last) || (ts.isExpressionStatement(last) && /^(res|response|reply|next|ctx)\b/.test(last.getText())))) return null;
    return codes(text)[0] ?? null;
  };
  /** Is this a comparison of an owner with the person who asks? */
  function ownership(n: ts.Node): 'same' | 'other' | null {
    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind;
      const same = op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.EqualsEqualsToken;
      if (!same && op !== ts.SyntaxKind.ExclamationEqualsEqualsToken && op !== ts.SyntaxKind.ExclamationEqualsToken) return null;
      const a = plain(n.left), b = plain(n.right);
      return (OWNER.test(a) && SELF.test(b)) || (OWNER.test(b) && SELF.test(a)) ? (same ? 'same' : 'other') : null;
    }
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'equals' && n.arguments.length === 1) {
      const a = plain(n.expression.expression), b = plain(n.arguments[0]);
      return (OWNER.test(a) && SELF.test(b)) || (OWNER.test(b) && SELF.test(a)) ? 'same' : null;
    }
    return null;
  }
  /** Does this comparison decide what somebody gets? */
  function decides(n: ts.Node): ts.IfStatement | 'lookup' | null {
    for (let x = n; x.parent; x = x.parent) {
      const p = x.parent;
      if (ts.isIfStatement(p)) return p.expression === x && refuses(p.thenStatement) ? p : null;
      if (ts.isFunctionLike(p)) return ts.isCallExpression(p.parent) && ts.isPropertyAccessExpression(p.parent.expression) && LOOKUPS.has(p.parent.expression.name.text) ? 'lookup' : null;
      if (ts.isStatement(p) && !ts.isReturnStatement(p)) return null;
    }
    return null;
  }

  function inside(handler: ts.Expression, route: string, skip: Set<ts.Node>): Guard[] {
    const list = new Set<Guard>();
    const keep = (n: ts.Node, make: () => Guard) => { const g = known.has(n) ? known.get(n) : make(); if (g) list.add(g); };
    reach(handler, (n) => {
      if (skip.has(n)) return;
      const own = ownership(n);
      if (own && decides(n)) keep(n, () => add(n, 'owner', n.getText().replace(/\s+/g, ' '), ts.findAncestor(n, ts.isStatement) ?? n, (id) => (own === 'same' ? wrap(n, `(!__ae.on(${id}) || (`, '))') : wrap(n, `(__ae.on(${id}) && (`, '))'))));
      // where: { id, userId: req.user.id }
      if ((ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) && OWNER.test(n.name.getText()) && SELF.test(plain(ts.isPropertyAssignment(n) ? n.initializer : n.name))) {
        const object = n.parent.parent, call = ts.isCallExpression(object) && ts.isPropertyAccessExpression(object.expression) && QUERIES.test(object.expression.name.text) && object.arguments[0] === n.parent;
        const query = call ? object : ts.findAncestor(object, ts.isCallExpression), many = !!query && /(delete|update|remove)\w*$/i.test(query.expression.getText()) && !(n.parent as ts.ObjectLiteralExpression).properties.some((x) => /^(_?id|slug|uuid)$/.test(x.name?.getText() ?? ''));
        if (many) return; // tidying up everything of one person is no guard
        if (call || (ts.isPropertyAssignment(object) && object.name.getText() === 'where')) keep(n, () => add(n, 'owner', n.getText(), ts.findAncestor(n, ts.isStatement) ?? n, (id) => wrap(n, `...(__ae.on(${id}) ? { `, ' } : {})')));
      }
      if (ts.isIfStatement(n)) {
        const code = refuses(n.thenStatement);
        if (!code) return;
        let owned = false;
        const look = (x: ts.Node) => { if (ownership(x)) owned = true; else ts.forEachChild(x, look); };
        look(n.expression);
        const kind: Kind | null = owned ? null : code === 401 ? 'login' : code === 403 ? (/(user|owner|author|creator|customer|account|member)\w*[.?!]*_?id\b.*[!=]==?|[!=]==?.*(user|owner|author|creator|customer|account|member)\w*[.?!]*_?id\b/i.test(n.expression.getText()) ? 'owner' : 'role') : code === 429 ? 'limit' : [400, 413, 415, 422].includes(code) ? 'input' : null;
        if (kind) keep(n, () => add(n, kind, n.expression.getText().replace(/\s+/g, ' ').slice(0, 80), n, (id) => wrap(n.expression, `__ae.on(${id}) && (`, ')')));
      }
      // const order = Order.parse(req.body)
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ['parse', 'parseAsync'].includes(n.expression.name.text) && n.arguments.length === 1 && /^req(uest)?\.(body|query|params)$/.test(n.arguments[0].getText())) {
        const given = n.arguments[0].getText();
        keep(n, () => add(n, 'input', n.getText(), ts.findAncestor(n, ts.isStatement) ?? n, (id) => wrap(n, `(__ae.on(${id}) ? `, ` : ${given})`)));
      }
      if ((ts.isStringLiteralLike(n) || ts.isTemplateExpression(n)) && /\bwhere\b[\s\S]*\b(user|owner|author|customer|account)_?id\b/i.test(n.getText())) {
        const at = where(n), old = blind.find((b) => b.what === 'sql' && b.file === at.file && b.line === at.line);
        if (old) { if (!old.routes.includes(route)) old.routes.push(route); }
        else blind.push({ what: 'sql', name: n.getText().replace(/\s+/g, ' ').slice(0, 80), ...at, routes: [route] });
      }
    });
    return [...list];
  }

  // ---- Put routes, prefixes and guards together
  const earlier = (a: Step, b: Step) => a.at.getSourceFile() !== b.at.getSourceFile() || a.at.pos < b.at.pos;
  const join2 = (a: string, b: string) => `/${`${a}/${b}`.split('/').filter(Boolean).join('/')}`;
  const covers = (prefix: string, path: string) => prefix === '' || prefix === '/' || prefix === '*' || `${path}/`.startsWith(`${join2('', prefix)}/`);
  function chains(owner: ts.Node, been: ts.Node[] = []): { prefix: string; before: ts.Expression[] }[] {
    const up = been.includes(owner) ? [] : mounts.filter((m) => m.child === owner);
    if (!up.length) return [{ prefix: '', before: [] }];
    return up.flatMap((m) => chains(m.owner, [...been, owner]).map((c) => ({
      prefix: join2(c.prefix, m.prefix),
      before: [...c.before, ...uses.filter((u) => u.owner === m.owner && earlier(u, m) && covers(u.prefix, join2('', m.prefix))).map((u) => u.expr), ...m.before],
    })));
  }
  const routes: Route[] = [];
  for (const r of registrations) for (const c of chains(r.owner)) {
    const path = join2(c.prefix, r.path), id = `${r.method} ${path}`;
    if (routes.some((x) => x.id === id)) continue;
    const middle = [...c.before, ...uses.filter((u) => u.owner === r.owner && earlier(u, r) && covers(u.prefix, join2('', r.path))).map((u) => u.expr), ...r.handlers.slice(0, -1)];
    const list = [...middle.map((e) => middleware(e, id)), ...inside(r.handlers.at(-1)!, id, new Set())].filter((g) => g !== null);
    for (const g of list) if (!g.routes.includes(id)) g.routes.push(id);
    routes.push({ id, method: r.method, path, ...where(r.at), guards: [...new Set(list.map((g) => g.id))] });
  }
  return { routes, guards: guards.filter((g) => g.routes.length), blind };
}

const HELPER = "\n;function __ae() {}\n__ae.on = function (id) { var s = process.env.AE_SEEN; if (s && !(__ae.seen || (__ae.seen = {}))[id]) { __ae.seen[id] = 1; process.getBuiltinModule('node:fs').appendFileSync(s, id + '\\n'); } return process.env.AE_BREACH !== String(id); };\n__ae.door = function (id, mw) { return function (req, res, next) { return __ae.on(id) ? mw.call(this, req, res, next) : next(); }; };\n";

/**
 * Puts a switch at every guard of a file. The app behaves as before until AE_BREACH names a guard, which is then missing.
 * This way one copy of the project serves for all guards.
 */
export function rig(source: string, guards: Guard[], file: string): string {
  const inserts = guards.flatMap((g) => g.inserts.map((i) => ({ ...i, id: g.id }))).sort((a, b) => b.at - a.at || +a.closes - +b.closes);
  let out = source;
  for (const i of inserts) out = out.slice(0, i.at) + i.text + out.slice(i.at);
  // The helper must be ready before the first line of the file runs, so it goes to the front, on the line of the first statement.
  const head = /^(?:#!.*\n)?(?:\s*(?:\/\/.*|\/\*[\s\S]*?\*\/|['"]use strict['"];?))*\s*/.exec(out)![0];
  const helper = `${HELPER.replaceAll('\n', ' ').trim()} `;
  return `${/\.[cm]?ts$/.test(file) && !head.startsWith('#!') ? '// @ts-nocheck\n' : ''}${head}${helper}${out.slice(head.length)}`;
}
