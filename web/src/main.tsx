import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Exchange, Finding, Hole, Report } from '../../cli/types';
import { DOORS, Scene, type Ending } from './scene';
import { kind, language, reason, setLanguage, t, type Lang } from './text';

const SOURCE = 'https://github.com/Asem-Ebrahim/ae-breach';
const root = document.documentElement, LIVE = 'live' in root.dataset, EXAMPLE = 'example' in root.dataset;
let first: Report | null = null;
try { first = JSON.parse(document.getElementById('report')!.textContent!); } catch { /* shown as empty */ }

const canvas = document.getElementById('scene') as HTMLCanvasElement;
let scene: Scene | null = null;
const JOBS = 5;

type State = 'open' | 'held' | 'rang' | 'wait';
const stateOf = (g: Finding): State => (!g.check || !g.attack ? 'wait' : g.check.result === 'rang' ? 'rang' : g.attack.result === 'open' ? 'open' : 'held');
const endingOf = (g: Finding): Ending => (g.check?.result === 'rang' ? 'caught' : g.attack?.result ?? 'untried');
/** The room in which the break-in took place. */
const roomOf = (g: Finding): string => {
  const x = g.attack?.after;
  return g.routes.find((r) => { const [m, p] = r.split(' '); return x && m === x.method && new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, '[^/]+')}$`).test(x.path); }) ?? g.routes[0];
};
const who = (as: string | null) => (as ? as[0].toUpperCase() + as.slice(1) : t('stranger'));

const PATHS = { bell: 'M12 3v2M6 17c1.5-1.5 1.5-3 1.5-6a4.500 4.500 0 0 1 9 0c0 3 0 4.500 1.500 6zM10.500 20h3', off: 'M4 4l16 16M8 9.500c-.4 3 0 5.500-2 7.500h11M10 6.300A4.500 4.500 0 0 1 16.500 11v2', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', back: 'M15 5l-7 7 7 7', door: 'M6 21V3h12v18M4 21h16M14.500 12h.01', wait: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z' };
const Icon = ({ name }: { name: keyof typeof PATHS }) => <svg class={`icon i-${name}`} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={PATHS[name]} /></svg>;
const ICON: Record<State, keyof typeof PATHS> = { open: 'off', held: 'lock', rang: 'bell', wait: 'wait' };
const Code = ({ text }: { text: string }) => <pre dir="ltr" tabIndex={0}><code>{text}</code></pre>;

function Row({ g, state, onPick, plain, disabled }: { g: Finding; state?: State; onPick: () => void; plain?: boolean; disabled?: boolean }) {
  const s = state ?? stateOf(g);
  return <li><button type="button" class="row" onClick={onPick} disabled={disabled}>
    {plain ? <span class="door" style={{ background: `#${DOORS[g.kind].toString(16)}` }} /> : <Icon name={ICON[s]} />}
    <span><span class="what">{kind(g.kind)}</span><bdi class="mono" dir="ltr">{g.routes[0]}{g.routes.length > 1 ? ` +${g.routes.length - 1}` : ''}</bdi></span>
    <bdi class="mono dim" dir="ltr">{g.name}</bdi>
  </button></li>;
}

function Sent({ x, label, bad }: { x: Exchange; label: string; bad?: boolean }) {
  return <div class={`sent${bad ? ' bad' : ''}`}>
    <p><b>{label}</b><span class="status" dir="ltr">{x.status || '—'}</span></p>
    <p class="ask"><span>{who(x.as)}{x.times ? `, ${t('times', { n: x.times })}` : ''}</span><bdi class="mono" dir="ltr">{x.method} {x.path}</bdi>{x.body !== undefined && <bdi class="mono" dir="ltr">{JSON.stringify(x.body)}</bdi>}</p>
    {x.reply && <Code text={x.reply} />}
  </div>;
}

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" class="small" onClick={async () => {
    try { await navigator.clipboard.writeText(text); } catch {
      const a = document.createElement('textarea');
      a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 1600);
  }}>{t(done ? 'copied' : 'copy')}</button>;
}

function Detail({ g, back }: { g: Finding; back: () => void }) {
  const s = stateOf(g), a = g.attack;
  return <>
    <button type="button" class="back" onClick={back}><Icon name="back" />{t('back')}</button>
    <h2 class={s}>{t(s === 'open' ? 'hOpen' : s === 'held' ? 'hHeld' : s === 'rang' ? 'hRang' : 'hWait')}</h2>
    {g.check && <p>{g.check.result === 'unseen' ? t('pUnseen') : g.check.result === 'silent' ? t('pSilent') : t(g.check.failed.length ? 'pRang' : 'pRangBare')}</p>}
    {!!g.check?.failed.length && <ul class="tests">{g.check.failed.map((x) => <li><Icon name="bell" /><bdi>{x}</bdi></li>)}</ul>}
    {s !== 'wait' && scene && <button type="button" class="main" onClick={() => scene!.breakIn(g.id, endingOf(g), roomOf(g))}>{t('again')}</button>}
    <h3>{t('code')}</h3>
    <Code text={g.code} />
    <p class="place"><bdi class="mono" dir="ltr">{g.file}:{g.line}</bdi></p>
    <h3>{t('protects')}</h3>
    <ul class="routes">{g.routes.map((r) => <li><bdi class="mono" dir="ltr">{r}</bdi></li>)}</ul>
    {a && <><h3>{t('attack')}</h3>
      {a.reason && <p>{reason(a.reason)}</p>}
      {a.before && <Sent x={a.before} label={t('before')} />}
      {a.after && <Sent x={a.after} label={t('after')} bad={a.result === 'open'} />}</>}
    {g.test && <><div class="head"><h3>{t('newTest')}</h3><Copy text={g.test.code} /></div><p>{t(g.test.proven ? 'proven' : 'unproven')}</p><Code text={g.test.code} /></>}
  </>;
}

function Home({ report, fixed, setFixed, pick, pickHole, heist }: { report: Report; fixed: boolean; setFixed: (v: boolean) => void; pick: (id: number) => void; pickHole: (h: Hole) => void; heist: () => void }) {
  const now = (g: Finding): State => (fixed && g.test?.proven ? 'rang' : stateOf(g)), by = (s: State) => report.guards.filter((g) => now(g) === s), fresh = report.guards.filter((g) => g.test?.proven), done = report.guards.length - by('wait').length;
  const rang = by('rang').length;
  const group = (title: 'silent' | 'held' | 'rang', list: Finding[]) => list.length > 0 && <><h3>{t(title)} <span class="count">{list.length}</span></h3><ul class="rows">{list.map((g) => <Row g={g} state={now(g)} onPick={() => pick(g.id)} />)}</ul></>;
  return <>
    <div class="score">
      <p role="status">{!report.tests.passed ? t('starting') : !report.done ? t('working', { n: done, all: report.guards.length }) : t(fixed ? 'scoreFixed' : 'score', { n: rang, all: report.guards.length })}</p>
      <div class="bells" aria-hidden="true">{[...report.guards].sort((a, b) => 'rang open held wait'.indexOf(stateOf(a)) - 'rang open held wait'.indexOf(stateOf(b))).map((g) => { const s = stateOf(g), on = s === 'rang' || (fixed && g.test?.proven); return <span class={on ? (s === 'rang' ? 'on' : 'on new') : s}><Icon name={on ? 'bell' : ICON[s]} /></span>; })}</div>
    </div>
    {report.done && <div class="buttons">
      {scene && report.guards.length > JOBS && <button type="button" class="main" onClick={heist}>{t('play')}</button>}
      {fresh.length > 0 && <button type="button" onClick={() => setFixed(!fixed)}>{t(fixed ? 'uninstall' : 'install', { n: fresh.length })}</button>}
      {fixed && report.file && <button type="button" onClick={() => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([report.file!.text], { type: 'text/javascript' })); a.download = report.file!.path.split('/').at(-1)!; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }}>{t('download')}</button>}
    </div>}
    <p class="legend">{t('legend')}</p>
    {report.holes.length > 0 && <><h3>{t('hole')} <span class="count">{report.holes.length}</span></h3><ul class="rows">{report.holes.map((h) => <li><button type="button" class="row" onClick={() => pickHole(h)}><Icon name="door" /><span><span class="what">{kind('owner')}</span><bdi class="mono" dir="ltr">{h.route}</bdi></span><bdi class="mono dim" dir="ltr">{h.file}:{h.line}</bdi></button></li>)}</ul></>}
    {group('silent', by('open'))}{group('held', by('held'))}{group('rang', by('rang'))}
    {report.blind.length > 0 && <><h3>{t('blind')} <span class="count">{report.blind.length}</span></h3><p>{t('blindText')}</p><ul class="routes">{report.blind.map((b) => <li><bdi class="mono" dir="ltr">{b.file}:{b.line} {b.name}</bdi></li>)}</ul></>}
    {EXAMPLE && <><h3>{t('own')}</h3><Code text={'npx github:Asem-Ebrahim/ae-breach --live'} /></>}
    <p class="by"><a href="https://github.com/Asem-Ebrahim">{t('by')}</a></p>
  </>;
}

interface Game { used: number[]; stolen: number[]; caught: number[]; now: number | null; running: boolean }
const NEW: Game = { used: [], stolen: [], caught: [], now: null, running: false };

function Heist({ report, game, choose, again, leave }: { report: Report; game: Game; choose: (id: number) => void; again: () => void; leave: () => void }) {
  const over = !game.running && (game.used.length >= JOBS || game.caught.length >= 2), g = report.guards.find((x) => x.id === game.now), all = report.guards.filter((x) => stateOf(x) === 'open').length;
  const s = g && stateOf(g);
  return <>
    <button type="button" class="back" onClick={leave}><Icon name="back" />{t('leave')}</button>
    <h2>{over ? t(game.caught.length >= 2 ? 'overCaught' : game.stolen.length ? 'overGood' : 'overBad') : t('heist')}</h2>
    <dl class="tally"><div><dt>{t('doorsLeft')}</dt><dd>{JOBS - game.used.length}</dd></div><div><dt>{t('haul')}</dt><dd>{game.stolen.length}</dd></div><div class={game.caught.length ? 'bad' : ''}><dt>{t('alarms')}</dt><dd dir="ltr">{game.caught.length}/2</dd></div></dl>
    <div role="status">{game.running ? <p class="result">{t('running')}</p> : g ? <div class={`result ${s}`}>
      <p><b>{t(s === 'open' ? 'gOpen' : s === 'rang' ? 'gCaught' : 'gHeld')}</b></p>
      <p>{s === 'open' ? t(g.kind === 'limit' ? 'gLimit' : 'gOpenText', { as: who(g.attack!.after!.as), path: `${g.attack!.after!.method} ${g.attack!.after!.path}` }) : s === 'rang' ? (g.check!.failed[0] ? t('gCaughtText', { test: g.check!.failed[0] }) : t('pRangBare')) : reason(g.attack!.reason!)}</p>
    </div> : <><p>{t('rules', { n: JOBS })}</p><p>{t('hint')}</p></>}</div>
    {over ? <><p>{t('overText', { n: game.stolen.length, left: all - game.stolen.length })}</p><div class="buttons"><button type="button" class="main" onClick={leave}>{t('reveal')}</button><button type="button" onClick={again}>{t('retry')}</button></div></> : <>
      <h3>{t('tests')}</h3>
      <ul class="tests">{report.tests.names.map((x) => <li class={!game.running && game.caught.some((id) => report.guards.find((y) => y.id === id)!.check!.failed.includes(x)) ? 'hit' : ''}><Icon name="bell" /><bdi>{x}</bdi></li>)}</ul>
      <h3>{t('doors')}</h3>
      <ul class="rows">{report.guards.filter((x) => !game.used.includes(x.id)).map((x) => <Row g={x} plain disabled={game.running} onPick={() => choose(x.id)} />)}</ul>
    </>}
  </>;
}

type View = { at: 'home' } | { at: 'guard'; id: number } | { at: 'hole'; hole: Hole } | { at: 'heist' };

function App() {
  const [report, setReport] = useState(first), [view, setView] = useState<View>({ at: 'home' }), [fixed, setFix] = useState(false), [game, setGame] = useState(NEW), [lang, setLang] = useState<Lang>(language()), [lost, setLost] = useState(false);
  const panel = useRef<HTMLElement>(null), title = useRef<HTMLElement>(null), now = useRef({ report, view, game });
  now.current = { report, view, game };

  useEffect(() => { root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = report ? `AE Breach: ${report.project}` : 'AE Breach'; }, [lang]);
  const shape = useMemo(() => report && report.routes.map((r) => r.id + r.guards).join(), [report]);
  useEffect(() => { if (report && scene) document.fonts.load('700 40px "JetBrains Mono"').finally(() => scene!.build(now.current.report!)); }, [shape]);
  useEffect(() => { if (report) scene?.update(report); }, [report]);

  // While the tool is working, the page shows the newest result as a break-in.
  useEffect(() => {
    if (!LIVE) return;
    const shown = new Set<number>(first?.guards.filter((g) => g.attack).map((g) => g.id));
    let busy = false;
    const next = async () => {
      const r = now.current.report, g = r?.guards.findLast((x) => x.attack && !shown.has(x.id));
      if (busy || !g || !scene || now.current.view.at !== 'home') return;
      busy = true;
      r!.guards.filter((x) => x.attack).forEach((x) => shown.add(x.id));
      await scene.breakIn(g.id, endingOf(g), roomOf(g));
      await new Promise((done) => setTimeout(done, 900));
      busy = false;
      if (now.current.view.at !== 'home') return;
      if (now.current.report!.done) scene.show(null); else void next();
    };
    const source = new EventSource('/events');
    source.onmessage = (e) => { const r = JSON.parse(e.data) as Report | null; setLost(false); if (r) { now.current.report = r; setReport(r); void next(); } };
    source.onerror = () => { source.close(); if (!now.current.report?.done) setLost(true); };
    return () => source.close();
  }, []);

  // The scene has to know what the panels cover.
  useEffect(() => {
    const measure = () => {
      if (!scene) return;
      if (innerWidth < 900) { scene.setPad(4, 4, 60, 6); return; }
      const p = panel.current!.getBoundingClientRect(), h = view.at === 'home' && title.current ? title.current.getBoundingClientRect().bottom + 6 : 76;
      scene.setPad(p.left < innerWidth / 2 ? p.right + 12 : 20, p.left < innerWidth / 2 ? 20 : innerWidth - p.left + 12, h, 16);
    };
    measure();
    addEventListener('resize', measure);
    void document.fonts.ready.then(measure);
    return () => removeEventListener('resize', measure);
  }, [view.at, lang]);

  const go = (v: View) => { setView(v); if (panel.current) panel.current.scrollTop = 0; if (innerWidth < 900) scrollTo({ top: 0 }); };
  const home = () => { go({ at: 'home' }); scene?.hide(false, now.current.report!); scene?.show(null); };
  const pick = (id: number) => { const g = now.current.report!.guards.find((x) => x.id === id)!; setFix(false); scene?.update(now.current.report!); go({ at: 'guard', id }); if (stateOf(g) === 'wait') scene?.show(id); else void scene?.breakIn(id, endingOf(g), roomOf(g)); };
  const pickHole = (h: Hole) => { go({ at: 'hole', hole: h }); const r = report!.routes.find((x) => x.id === h.route)!; if (r.guards.length) scene?.show(r.guards[0], h.route); };
  const heist = () => { setFix(false); setGame(NEW); go({ at: 'heist' }); scene?.hide(true, report!); scene?.show(null); };
  const choose = async (id: number) => {
    const { game: g0, report: r } = now.current, g = r!.guards.find((x) => x.id === id)!;
    if (g0.running || g0.used.includes(id) || g0.used.length >= JOBS || g0.caught.length >= 2) return;
    setGame({ ...g0, now: id, running: true });
    if (panel.current) panel.current.scrollTop = 0;
    if (innerWidth < 900) scrollTo({ top: 0, behavior: 'smooth' });
    if (!(await scene!.breakIn(id, endingOf(g), roomOf(g))) || now.current.view.at !== 'heist') return;
    const s = stateOf(g);
    setGame({ used: [...g0.used, id], stolen: s === 'open' ? [...g0.stolen, id] : g0.stolen, caught: s === 'rang' ? [...g0.caught, id] : g0.caught, now: id, running: false });
  };
  if (scene) scene.onPick = (id) => { if (now.current.view.at === 'heist') void choose(id); else pick(id); };
  const setFixed = (on: boolean) => { setFix(on); if (on) void scene?.install(report!.guards.filter((g) => g.test?.proven).map((g) => g.id)); else { scene?.update(report!); scene?.show(null); } };

  const guard = view.at === 'guard' ? report?.guards.find((g) => g.id === view.id) : undefined;
  return <>
    <header>
      <a class="brand" href={SOURCE} aria-label="AE Breach"><svg viewBox="0 0 470 208" width="52" height="23" aria-hidden="true"><path fill="currentColor" d="M112 13.900L144 69.300 63.900 208H0zM120 0h64l120.100 208h-64zM200 0h150l31.200 54h-150zM244.500 77h112l31.100 54h-112zM288.900 154h150l31.200 54h-150z" /><path fill="#1f48e0" d="M122.600 134h58.800l20.700 36H101.900z" /></svg><b>Breach</b></a>
      {report && <bdi class="project">{report.project}</bdi>}
      <nav><a href={SOURCE}>{t('source')}</a><button type="button" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => { const l = lang === 'ar' ? 'en' : 'ar'; setLanguage(l); setLang(l); }}>{lang === 'ar' ? 'English' : 'العربية'}</button></nav>
    </header>
    {view.at === 'home' && !LIVE && <section class="title" ref={title}><h1>{t('title')}</h1><p>{t(EXAMPLE ? 'introExample' : 'introOwn')}</p></section>}
    <main ref={panel}>
      {!scene && <p class="note">{t('noGl')}</p>}
      {lost && <p class="note">{t('lost')}</p>}
      {!report ? <p>{t(LIVE ? 'starting' : 'empty')}</p>
        : view.at === 'heist' ? <Heist report={report} game={game} choose={choose} again={() => { setGame(NEW); scene?.show(null); }} leave={home} />
        : guard ? <Detail g={guard} back={home} />
        : view.at === 'hole' ? <><button type="button" class="back" onClick={home}><Icon name="back" />{t('back')}</button><h2 class="open">{t('hole')}</h2><p>{t('holeText', { as: who(view.hole.attack.after!.as), victim: who(view.hole.attack.victim ?? null) })}</p><Code text={`${view.hole.file}:${view.hole.line}\n${view.hole.route}`} /><h3>{t('attack')}</h3><Sent x={view.hole.attack.after!} label={t('today')} bad /></>
        : <Home report={report} fixed={fixed} setFixed={setFixed} pick={pick} pickHole={pickHole} heist={heist} />}
    </main>
  </>;
}

try { scene = new Scene(canvas); } catch { canvas.remove(); root.classList.add('flat'); }
render(<App />, document.getElementById('app')!);
