import * as THREE from 'three';
import type { Finding, Kind, Report } from '../../cli/types';

// The app is a building without a front. Every route is a room with something valuable at its end,
// every guard is a door on the way there, and every guard that a test watches has a bell.

const C = { ground: 0xf4b41a, wall: 0x17323c, slab: 0xfff1d0, ink: 0x1d1420, brass: 0xffc93c, red: 0xe0263c, skin: 0xf1b88b, cream: 0xfff1d0, steel: 0x9fb4b8 };
const ROOMS = [0xe4573d, 0x1f8a86, 0x6d3a78, 0x2c67a3, 0xc9487a, 0x3f8f52];
export const DOORS: Record<Kind, number> = { login: 0xffd35c, role: 0xaac3c8, owner: 0xff8f5a, input: 0x8fd6c2, limit: 0xf59ac0 };

const ramp = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
ramp.needsUpdate = true;
const mats = new Map<string, THREE.MeshToonMaterial>();
const mat = (color: number, glow = 0) => {
  const key = `${color}/${glow}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: color, emissiveIntensity: glow }));
  return mats.get(key)!;
};
const geos = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key)!; };
const part = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true;
  return o;
};
const box = (w: number, h: number, d: number) => geo(`b${w}/${h}/${d}`, () => new THREE.BoxGeometry(w, h, d));
const tube = (r: number, h: number, r2 = r) => geo(`c${r}/${h}/${r2}`, () => new THREE.CylinderGeometry(r, r2, h, 20));
const ball = (r: number) => geo(`s${r}`, () => new THREE.SphereGeometry(r, 20, 14));

interface Door { id: number; room: number; x: number; group: THREE.Group; leaf: THREE.Group; bell: THREE.Group; hook: THREE.Object3D; ring: THREE.Mesh }
interface Room { id: string; at: THREE.Vector3; prize: THREE.Group; doors: Door[] }

function doorOf(kind: Kind): { frame: THREE.Group; leaf: THREE.Group } {
  const frame = new THREE.Group(), leaf = new THREE.Group(), color = mat(DOORS[kind]), ink = mat(C.ink);
  frame.add(part(box(0.16, 2.05, 0.14), ink, 0, 1.02, -0.72), part(box(0.16, 2.05, 0.14), ink, 0, 1.02, 0.72), part(box(0.16, 0.14, 1.58), ink, 0, 2.1, 0));
  if (kind === 'login') leaf.add(part(box(0.09, 1.96, 1.3), color, 0, 0.99, 0), part(box(0.12, 0.62, 0.9), mat(0xe8ae2f), 0, 1.45, 0), part(box(0.12, 0.62, 0.9), mat(0xe8ae2f), 0, 0.55, 0), part(ball(0.08), ink, -0.1, 1, 0.5));
  if (kind === 'role') {
    leaf.add(part(box(0.2, 1.96, 1.3), color, 0, 0.99, 0));
    const wheel = part(geo('wheel', () => new THREE.TorusGeometry(0.3, 0.05, 10, 24)), ink, -0.17, 1.05, 0);
    wheel.rotation.y = Math.PI / 2;
    leaf.add(wheel);
    for (const a of [0, 1, 2]) { const s = part(box(0.05, 0.6, 0.05), ink, -0.17, 1.05, 0); s.rotation.x = (a * Math.PI) / 3; leaf.add(s); }
  }
  if (kind === 'owner') leaf.add(part(box(0.09, 1.96, 1.3), color, 0, 0.99, 0), part(box(0.13, 0.62, 0.52), mat(C.cream), 0, 1.38, 0), part(ball(0.12), ink, -0.06, 1.48, 0), part(geo('bust', () => new THREE.CylinderGeometry(0.1, 0.19, 0.2, 16)), ink, -0.03, 1.22, 0), part(ball(0.08), ink, -0.1, 0.8, 0.5));
  if (kind === 'input') {
    leaf.add(part(box(0.5, 1.96, 0.16), color, 0, 0.98, -0.57), part(box(0.5, 1.96, 0.16), color, 0, 0.98, 0.57), part(box(0.5, 0.22, 1.3), color, 0, 1.88, 0));
    for (const y of [0.5, 0.95, 1.4]) leaf.add(part(box(0.04, 0.04, 1), mat(C.red, 0.7), 0, y, 0, false));
  }
  if (kind === 'limit') {
    leaf.add(part(box(0.3, 1.1, 0.3), color, 0, 0.55, -0.5), part(box(0.4, 0.1, 0.4), ink, 0, 1.14, -0.5), part(ball(0.11), ink, 0, 1, -0.3));
    for (const a of [0, 1, 2]) { const arm = new THREE.Group(); arm.position.set(0, 1, -0.3); arm.rotation.x = (a * Math.PI * 2) / 3; arm.add(part(tube(0.045, 0.74), mat(C.red, 0.15), 0, 0.4, 0)); leaf.add(arm); }
  }
  return { frame, leaf };
}

function bellOf(): THREE.Group {
  const g = new THREE.Group();
  const cup = part(geo('cup', () => new THREE.LatheGeometry([[0, 0.34], [0.12, 0.32], [0.17, 0.2], [0.2, 0.06], [0.27, 0], [0.24, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 24)), mat(C.brass, 0.25));
  g.add(cup, part(ball(0.07), mat(C.ink), 0, -0.02, 0), part(tube(0.025, 0.12), mat(C.ink), 0, 0.38, 0));
  return g;
}

function prizeOf(method: string): THREE.Group {
  const g = new THREE.Group(), paper = mat(C.cream), ink = mat(C.ink);
  g.add(part(box(0.9, 0.12, 0.9), ink, 0, 0.06, 0), part(box(0.7, 0.75, 0.7), paper, 0, 0.5, 0));
  const top = new THREE.Group();
  top.position.y = 0.9;
  if (method === 'GET') { // a file with papers
    const file = part(box(0.62, 0.8, 0.1), mat(C.brass, 0.15), 0, 0.42, 0), sheet = part(box(0.52, 0.74, 0.06), paper, 0.02, 0.5, 0.06);
    top.add(file, sheet);
    for (const y of [0.3, 0.42, 0.54, 0.66]) top.add(part(box(0.36, 0.035, 0.02), ink, 0.02, y, 0.1, false));
  } else if (method === 'DELETE') { // a lever that ends something
    const stick = part(tube(0.05, 0.6), mat(C.steel), 0.08, 0.35, 0);
    stick.rotation.z = -0.3;
    top.add(part(box(0.6, 0.16, 0.45), ink, 0, 0.08, 0), stick, part(ball(0.13), mat(C.red, 0.2), 0.18, 0.66, 0));
  } else { // something to sign
    const pen = part(tube(0.045, 0.75, 0.01), mat(C.red, 0.1), 0.12, 0.42, 0.05);
    pen.rotation.z = -0.5;
    top.add(part(box(0.66, 0.05, 0.6), paper, 0, 0.03, 0), pen);
  }
  g.add(top);
  g.userData.top = top;
  return g;
}

function thiefOf() {
  const g = new THREE.Group(), body = new THREE.Group(), black = mat(C.ink), white = mat(C.cream);
  body.position.y = 0.62;
  for (let i = 0; i < 6; i++) body.add(part(tube(0.21 + i * 0.006, 0.105, 0.216 + i * 0.006), i % 2 ? white : black, 0, 0.55 - i * 0.1, 0));
  const head = new THREE.Group();
  head.position.y = 0.82;
  head.add(part(ball(0.21), mat(C.skin)), part(geo('hat', () => new THREE.SphereGeometry(0.225, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), black, 0, 0.05, 0), part(ball(0.06), black, 0, 0.29, 0), part(geo('mask', () => new THREE.CylinderGeometry(0.217, 0.217, 0.1, 20, 1, true)), black, 0, 0.02, 0));
  for (const z of [-0.075, 0.075]) head.add(part(ball(0.035), mat(C.cream, 0.6), 0.2, 0.025, z, false));
  body.add(head);
  const limb = (x: number, y: number, z: number, l: number, m: THREE.Material) => { const p = new THREE.Group(); p.position.set(x, y, z); p.add(part(geo(`l${l}`, () => new THREE.CapsuleGeometry(0.065, l, 4, 10)), m, 0, -l / 2, 0)); return p; };
  const legs = [limb(0, 0.62, -0.1, 0.42, black), limb(0, 0.62, 0.1, 0.42, black)], arms = [limb(0, 0.52, -0.27, 0.36, white), limb(0, 0.52, 0.27, 0.36, white)];
  body.add(...arms);
  const sack = part(ball(0.24), mat(0xb98a4d), -0.34, 0.3, 0);
  sack.scale.set(1, 1.15, 0.9);
  body.add(sack);
  g.add(body, ...legs);
  return { g, body, head, legs, arms, sack };
}

/** Text painted onto the edge of a floor. */
function sign(text: string, width: number): THREE.Mesh {
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = 1024; c.height = Math.round((1024 * 0.42) / width);
  x.fillStyle = '#fff1d0'; x.fillRect(0, 0, c.width, c.height);
  const size = c.height * 0.62;
  x.font = `700 ${size}px "JetBrains Mono"`; x.textBaseline = 'middle';
  const [method, path] = text.split(' ');
  x.fillStyle = '#b51d31'; x.fillText(method, 22, c.height * 0.54);
  x.fillStyle = '#1d1420'; x.fillText(path, 22 + x.measureText(`${method} `).width, c.height * 0.54, 1000 - x.measureText(`${method} `).width);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, 0.42), new THREE.MeshBasicMaterial({ map }));
}

export type Ending = 'open' | 'held' | 'untried' | 'caught';
const ease = (t: number) => 1 - (1 - t) ** 4, soft = (t: number) => t * t * (3 - 2 * t);
class Stopped extends Error {}

export class Scene {
  onPick: (id: number) => void = () => {};
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(22, 1, 1, 400);
  private canvas: HTMLCanvasElement;
  private rooms: Room[] = [];
  private doors = new Map<number, Door[]>();
  private building = new THREE.Group();
  private thief = thiefOf();
  private rope = part(tube(0.03, 1), mat(C.ink));
  private cage = new THREE.Group();
  private alarm = new THREE.PointLight(C.red, 0, 16, 1.2);
  private lamp = new THREE.PointLight(0xffe6a8, 0, 7, 1.4);
  private size = { w: 1, h: 1 };
  private yaw = -0.62; private pitch = 0.2; private zoom = 1;
  private target = new THREE.Vector3(); private span = { w: 10, h: 10 };
  private eye = { target: new THREE.Vector3(), w: 10, h: 10, yaw: -0.62, pitch: 0.2, zoom: 1, l: 0, r: 0, t: 0, b: 0 };
  private pad = { l: 0, r: 0, t: 0, b: 0 };
  private busy = new Set<(now: number) => boolean>();
  private play = 0;
  private dirty = true;
  private chosen: number | null = null;
  private hidden = false;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(C.ground);
    const sun = new THREE.DirectionalLight(0xfff2d6, 2.6);
    sun.position.set(-14, 22, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    sun.name = 'sun';
    this.scene.add(new THREE.HemisphereLight(0xfff4de, 0xc98a3a, 1.5), sun, sun.target, this.building, this.thief.g, this.rope, this.cage, this.alarm, this.lamp);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; this.cage.add(part(tube(0.035, 2.1), mat(C.ink), Math.cos(a) * 0.55, 1.05, Math.sin(a) * 0.55)); }
    this.cage.add(part(tube(0.6, 0.1), mat(C.ink), 0, 2.1, 0), part(tube(0.6, 0.06), mat(C.ink), 0, 0.03, 0));
    this.thief.g.visible = this.rope.visible = this.cage.visible = false;
    this.listen();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    requestAnimationFrame(this.frame);
  }

  // ---- Building
  build(report: Report): void {
    this.building.clear(); this.rooms = []; this.doors.clear();
    const group = (p: string) => p.split('/').filter((x) => x && x !== 'api' && !/^v\d$/.test(x))[0] ?? '';
    const routes = [...report.routes].sort((a, b) => group(a.path).localeCompare(group(b.path)) || a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
    const groups = [...new Set(routes.map((r) => group(r.path)))];
    const W = Math.max(6.6, 3.4 + 1.15 * Math.max(0, ...routes.map((r) => r.guards.length))), H = 3.1, D = 3;
    const cols = Math.max(1, Math.round(Math.sqrt((routes.length * H * 1.15) / W))), rows = Math.ceil(routes.length / cols);
    const w = cols * W, h = rows * H, wall = mat(C.wall);
    this.building.add(part(box(w + 0.5, h + 0.42, 0.2), wall, 0, h / 2 + 0.2, -D / 2 - 0.1), part(box(0.25, h + 0.42, D), wall, w / 2 + 0.125, h / 2 + 0.2, 0), part(box(w + 0.9, 0.3, D + 0.7), wall, 0, h + 0.55, 0));
    this.logo(h + 0.7);
    for (let row = 0; row <= rows; row++) this.building.add(part(box(w + 0.25, 0.42, D), mat(C.slab), 0, row * H + 0.2, 0));
    routes.forEach((r, i) => {
      const col = i % cols, row = rows - 1 - Math.floor(i / cols);
      const at = new THREE.Vector3(-w / 2 + col * W, row * H + 0.42, 0), color = ROOMS[groups.indexOf(group(r.path)) % ROOMS.length];
      const back = part(new THREE.PlaneGeometry(W, H - 0.42), mat(color), at.x + W / 2, at.y + (H - 0.42) / 2, -D / 2 + 0.01, false);
      const floor = part(new THREE.PlaneGeometry(W, D), mat(new THREE.Color(color).multiplyScalar(0.62).getHex()), at.x + W / 2, at.y + 0.005, 0, false);
      floor.rotation.x = -Math.PI / 2;
      const label = sign(r.id, W);
      label.position.set(at.x + W / 2, at.y - 0.21, D / 2 + 0.01);
      if (col) this.building.add(part(box(0.12, H - 0.42, 0.5), wall, at.x, at.y + (H - 0.42) / 2, -D / 2 + 0.25));
      const prize = prizeOf(r.method);
      prize.position.set(at.x + W - 0.95, at.y, -0.1);
      this.building.add(back, floor, label, prize);
      const room: Room = { id: r.id, at, prize, doors: [] };
      const step = Math.min(1.7, (W - 3.2) / Math.max(1, r.guards.length));
      r.guards.forEach((id, n) => {
        const g = report.guards.find((x) => x.id === id)!, { frame, leaf } = doorOf(g.kind), all = new THREE.Group(), bell = bellOf();
        const hook = part(tube(0.025, 0.2), mat(C.ink), 0, 2.27, 0);
        const ring = part(geo('ring', () => new THREE.TorusGeometry(1.35, 0.06, 8, 40)), mat(C.cream, 0.8), 0, 1.1, 0, false);
        ring.rotation.y = Math.PI / 2; ring.visible = false;
        bell.position.set(0, 2.2, 0.45);
        hook.position.z = 0.45;
        all.add(frame, leaf, bell, hook, ring);
        all.position.set(at.x + 1.35 + step * n, at.y, 0);
        all.userData.id = id;
        this.building.add(all);
        const door: Door = { id, room: i, x: all.position.x, group: all, leaf, bell, hook, ring };
        room.doors.push(door);
        this.doors.set(id, [...(this.doors.get(id) ?? []), door]);
      });
      this.rooms.push(room);
    });
    const ground = part(new THREE.PlaneGeometry(400, 400), new THREE.MeshToonMaterial({ color: C.ground, gradientMap: ramp }), 0, -0.01, 0, false);
    ground.rotation.x = -Math.PI / 2;
    this.building.add(ground, part(box(w + 3, 0.12, D + 3), mat(0xe39a12), 0, 0.02, 0.6));
    const sun = this.scene.getObjectByName('sun') as THREE.DirectionalLight, reach = Math.max(w, h) * 0.75 + 4, cam = sun.shadow.camera;
    sun.target.position.set(0, h / 2, 0); sun.position.set(-reach * 0.6, h / 2 + reach, reach * 1.2);
    cam.left = cam.bottom = -reach; cam.right = cam.top = reach; cam.near = 0.1; cam.far = reach * 4; cam.updateProjectionMatrix();
    this.wholeView = { target: new THREE.Vector3(0, h / 2 + 0.5, 0), w: w + 2.5, h: h + 3 };
    this.update(report);
    this.look(null, true);
  }
  private wholeView = { target: new THREE.Vector3(), w: 10, h: 10 };
  private logo(y: number): void {
    const shapes = [[[112, 14], [144, 69], [64, 208], [0, 208]], [[120, 0], [184, 0], [304, 208], [240, 208]], [[200, 0], [350, 0], [381, 54], [231, 54]], [[244, 77], [356, 77], [388, 131], [276, 131]], [[289, 154], [439, 154], [470, 208], [320, 208]]];
    const g = new THREE.Group();
    for (const s of [...shapes, [[123, 134], [181, 134], [202, 170], [102, 170]]]) {
      const m = part(new THREE.ExtrudeGeometry(new THREE.Shape(s.map(([a, b]) => new THREE.Vector2(a / 100, (208 - b) / 100))), { depth: 0.3, bevelEnabled: false }), mat(s === shapes[5] || s[0][0] === 123 ? 0x3f6cff : C.cream));
      g.add(m);
    }
    g.position.set(-2.35, y, 0.3);
    this.building.add(g);
  }

  // ---- What is known so far
  update(report: Report): void {
    for (const g of report.guards) for (const d of this.doors.get(g.id) ?? []) this.wire(d, g);
    this.dirty = true;
  }
  /** In the game nobody can see where the bells are. */
  hide(on: boolean, report: Report): void { this.hidden = on; this.update(report); }
  private wire(d: Door, g: Finding): void {
    d.bell.visible = !this.hidden && g.check?.result === 'rang';
    d.hook.visible = !this.hidden;
  }
  /** Hangs the bells of the new tests, one after the other. */
  async install(ids: number[]): Promise<void> {
    const play = ++this.play;
    this.reset(); this.look(null);
    await Promise.all(ids.flatMap((id) => this.doors.get(id) ?? []).map(async (d, i) => {
      await this.wait(i * 90);
      if (play !== this.play) return;
      d.bell.visible = true;
      await this.tween(700, (t) => { d.bell.position.y = 2.2 + (1 - ease(t)) * 5; d.bell.rotation.x = Math.sin(t * 22) * 0.5 * (1 - t); });
    }));
  }

  // ---- Camera
  private look(d: Door | null, now = false): void {
    const v = d ? { target: new THREE.Vector3((d.x + this.rooms[d.room].at.x + this.rooms[d.room].prize.position.x) / 3 + 0.4, this.rooms[d.room].at.y + 1.3, 0), w: 9.5, h: 6.4 } : this.wholeView;

    this.target.copy(v.target); this.span = { w: v.w, h: v.h };
    if (d) this.zoom = 1;
    if (now || this.calm.matches) { this.eye.target.copy(this.target); Object.assign(this.eye, this.span, this.pad, { yaw: this.yaw, pitch: this.pitch, zoom: this.zoom }); }
    this.dirty = true;
  }
  /** Tells the scene which part of the window is covered. */
  setPad(l: number, r: number, t: number, b: number): void { const first = !this.pad.t && !this.pad.b; this.pad = { l, r, t, b }; if (first) Object.assign(this.eye, this.pad); this.dirty = true; }
  private resize(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.dirty = true;
  }
  private aim(dt: number): boolean {
    const e = this.eye, k = this.calm.matches ? 1 : 1 - Math.exp(-dt / 170);
    let moving = e.target.distanceTo(this.target) > 0.004;
    e.target.lerp(this.target, k);
    const goal = { ...this.span, ...this.pad, yaw: this.yaw, pitch: this.pitch, zoom: this.zoom };
    for (const key of Object.keys(goal) as (keyof typeof goal)[]) { const d = goal[key] - e[key]; if (Math.abs(d) > 0.002) moving = true; e[key] += d * k; }
    const { w, h } = this.size, fw = Math.max(120, w - e.l - e.r), fh = Math.max(120, h - e.t - e.b), tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const wide = e.w * Math.cos(e.yaw) + 3 * Math.abs(Math.sin(e.yaw)), high = e.h * Math.cos(e.pitch) + 3 * Math.sin(e.pitch);
    const dist = Math.max((high * h) / fh, (wide * h) / fw) / (2 * tan) / e.zoom + 3;
    this.camera.aspect = w / h;
    this.camera.position.set(e.target.x + Math.sin(e.yaw) * Math.cos(e.pitch) * dist, Math.max(0.4, e.target.y + Math.sin(e.pitch) * dist), e.target.z + Math.cos(e.yaw) * Math.cos(e.pitch) * dist);
    this.camera.far = dist * 4 + 200;
    this.camera.lookAt(e.target);
    this.camera.setViewOffset(w, h, (e.r - e.l) / 2, (e.b - e.t) / 2, w, h);
    return moving;
  }

  // ---- Pointer
  private listen(): void {
    const ray = new THREE.Raycaster(), c = this.canvas;
    let down: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
    const hit = (e: PointerEvent): number | null => {
      const r = c.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
      for (const h of ray.intersectObjects(this.building.children, true)) for (let o: THREE.Object3D | null = h.object; o; o = o.parent) if (o.userData.id) return o.userData.id as number;
      return null;
    };
    c.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, moved: false }; });
    addEventListener('pointermove', (e) => {
      if (!down) { if (e.target === c && e.pointerType === 'mouse') c.style.cursor = hit(e) ? 'pointer' : 'grab'; return; }
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.moved = true;
      if (!down.moved) return;
      c.style.cursor = 'grabbing';
      this.yaw = Math.min(0.2, Math.max(-1.15, down.yaw - (e.clientX - down.x) * 0.004));
      if (e.pointerType === 'mouse') this.pitch = Math.min(0.75, Math.max(0.02, down.pitch + (e.clientY - down.y) * 0.004));
      this.dirty = true;
    });
    addEventListener('pointerup', (e) => { if (down && !down.moved && e.target === c) { const id = hit(e); if (id) this.onPick(id); } down = null; });
    addEventListener('pointercancel', () => { down = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = Math.min(4, Math.max(0.7, this.zoom * Math.exp(-e.deltaY * 0.0012))); this.dirty = true; }, { passive: false });
  }

  // ---- Time
  private last = 0;
  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const dt = Math.min(60, now - this.last);
    this.last = now;
    for (const f of [...this.busy]) if (f(now)) this.busy.delete(f);
    if (!this.dirty && !this.busy.size) return;
    this.dirty = this.aim(dt);
    this.renderer.render(this.scene, this.camera);
  };
  private tween(ms: number, f: (t: number) => void): Promise<void> {
    if (this.calm.matches || document.hidden) { f(1); this.dirty = true; return Promise.resolve(); }
    return new Promise((done) => {
      const from = performance.now();
      this.busy.add((now) => { const t = Math.min(1, Math.max(0, (now - from) / ms)); f(t); if (t === 1) done(); return t === 1; });
    });
  }
  private wait = (ms: number) => new Promise<void>((r) => setTimeout(r, this.calm.matches ? Math.min(ms, 300) : ms));

  // ---- The break-in
  private reset(): void {
    this.thief.g.visible = this.rope.visible = this.cage.visible = false;
    this.alarm.intensity = this.lamp.intensity = 0;
    for (const list of this.doors.values()) for (const d of list) { d.leaf.visible = true; d.leaf.position.set(0, 0, 0); d.leaf.rotation.set(0, 0, 0); d.bell.rotation.set(0, 0, 0); d.bell.position.y = 2.2; }
    for (const r of this.rooms) { const top = r.prize.userData.top as THREE.Object3D; top.visible = true; top.position.set(0, 0.9, 0); top.scale.setScalar(1); }
    this.dirty = true;
  }
  /** Shows a guard. Its door stays where it is. */
  show(id: number | null, route?: string): void {
    this.play++;
    this.reset();
    this.mark(id);
    this.look(id === null ? null : this.door(id, route));
  }
  private mark(id: number | null): void {
    for (const d of this.doors.get(this.chosen ?? -1) ?? []) d.ring.visible = false;
    this.chosen = id;
    for (const d of this.doors.get(id ?? -1) ?? []) d.ring.visible = true;
  }
  private door(id: number, route?: string): Door | null { const all = this.doors.get(id) ?? []; return all.find((d) => this.rooms[d.room].id === route) ?? all[0] ?? null; }

  /** Takes a door out and sends the thief in. Resolves to false when something else was started meanwhile. */
  async breakIn(id: number, ending: Ending, route?: string): Promise<boolean> {
    const play = ++this.play, d = this.door(id, route);
    if (!d) return true;
    const go = async (p: Promise<void>) => { await p; if (play !== this.play) throw new Stopped(); };
    const tween = (ms: number, f: (t: number) => void) => go(this.tween(ms, (t) => { if (play === this.play) f(t); }));
    const { g, body, head, legs, arms, sack } = this.thief, room = this.rooms[d.room], roof = this.wholeView.target.y * 2 + 1;
    this.reset(); this.mark(id); d.ring.visible = false; this.look(d);
    const step = (phase: number, wide = 0.6) => { legs[0].rotation.z = Math.sin(phase) * wide; legs[1].rotation.z = -Math.sin(phase) * wide; arms[0].rotation.z = -Math.sin(phase) * wide; arms[1].rotation.z = Math.sin(phase) * wide; body.position.y = 0.62 + Math.abs(Math.cos(phase)) * 0.05; };
    const walk = (to: number, speed = 2.1) => { const from = g.position.x, way = Math.abs(to - from); return way < 0.02 ? Promise.resolve() : tween((way / speed) * 1000, (t) => { g.position.x = from + (to - from) * t; step(t * way * 5); this.lamp.position.set(g.position.x + 0.7, g.position.y + 1.2, 0.9); }); };
    try {
      g.visible = this.rope.visible = true; g.rotation.y = 0; g.position.set(room.at.x + 0.35, roof, 1.95); sack.scale.set(0.6, 0.6, 0.6);
      this.lamp.intensity = 9;
      await tween(950, (t) => {
        const y = roof + (room.at.y + 0.02 - roof) * ease(t);
        g.position.y = y; g.rotation.z = Math.sin(t * 9) * 0.12 * (1 - t);
        arms[0].rotation.z = arms[1].rotation.z = Math.PI * 0.95; legs[0].rotation.z = 0.5; legs[1].rotation.z = 0.8;
        this.rope.position.set(g.position.x, (roof + 6 + y + 1.4) / 2, 1.95); this.rope.scale.y = Math.max(0.1, roof + 6 - y - 1.4);
        this.lamp.position.set(g.position.x + 0.5, y + 1, 2.4);
      });
      await tween(380, (t) => { g.position.z = 1.95 * (1 - soft(t)); step(t * 5, 0.4); this.rope.position.y += 0.35; });
      this.rope.visible = false;
      // Doors before the missing one let the attacker pass: they are signed in, or their request is well-formed.
      for (const x of room.doors.filter((o) => o.x < d.x)) { await walk(x.x - 0.55); await this.swing(x, tween); }
      await walk(d.x - 0.75);
      // The guard comes out.
      await tween(260, (t) => { arms[1].rotation.z = 1.5 * t; });
      await tween(980, (t) => { const o = soft(Math.min(1, t * 2)), f = Math.max(0, t - 0.4); d.leaf.position.set(-0.3 * o, 0.35 * o - f * f * 60, 2.3 * o); d.leaf.rotation.set(0.9 * o + f * 3, 0.8 * o, f * 2); });
      d.leaf.visible = false;
      if (ending === 'caught') {
        this.cage.position.set(g.position.x, 0, 0); this.cage.visible = true;
        this.alarm.position.set(d.x, room.at.y + 2.1, 0.9); d.bell.visible = true;
        await Promise.all([
          tween(1500, (t) => { d.bell.rotation.x = Math.sin(t * 60) * 0.7 * (1 - t * 0.6); this.alarm.intensity = 60 * (0.5 + 0.5 * Math.sin(t * 28)); }),
          tween(420, (t) => { this.cage.position.y = room.at.y + (1 - t * t) * 5; head.rotation.y = Math.sin(t * 9) * 0.6; for (const a of arms) a.rotation.z = Math.PI * 0.9 * t; for (const l of legs) l.rotation.z = 0; }),
        ]);
        this.alarm.intensity = 22; this.dirty = true;
        return true;
      }
      await tween(420, (t) => { head.rotation.y = Math.sin(t * Math.PI * 2) * 0.8; }); // Did anybody hear that?
      await walk(d.x + 0.5);
      const rest = room.doors.filter((o) => o.x > d.x);
      if (ending !== 'open') {
        await walk(rest[0] ? rest[0].x - 0.45 : room.prize.position.x - 0.8);
        await tween(700, (t) => { head.rotation.y = Math.sin(t * Math.PI * 4) * 0.5; for (const a of arms) a.rotation.x = 0; body.rotation.z = -0.12 * Math.sin(t * Math.PI); });
        return true;
      }
      for (const x of rest) { await walk(x.x - 0.55); await this.swing(x, tween); }
      await walk(room.prize.position.x - 0.75);
      const top = room.prize.userData.top as THREE.Object3D;
      await tween(560, (t) => {
        arms[0].rotation.z = arms[1].rotation.z = 1.5 * Math.sin(t * Math.PI);
        top.position.set(-1.1 * soft(t), 0.9 + Math.sin(t * Math.PI) * 0.7, 0); top.scale.setScalar(1 - 0.85 * soft(t));
        sack.scale.setScalar(0.6 + 0.65 * soft(t));
      });
      top.visible = false;
      await tween(700, (t) => { g.rotation.y = -0.9 * soft(t); body.position.y = 0.62 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.22; arms[1].rotation.z = 2.7 * soft(Math.min(1, t * 2)); });
      return true;
    } catch (e) {
      if (e instanceof Stopped) return false;
      throw e;
    } finally { this.dirty = true; }
  }
  private swing(d: Door, tween: (ms: number, f: (t: number) => void) => Promise<void>): Promise<void> {
    return tween(300, (t) => { d.leaf.rotation.y = 1.45 * soft(t); d.leaf.position.set(0.62 * soft(t), 0, -0.55 * soft(t)); });
  }
}
