import * as THREE from 'three';
import { restPose, type Persona, type Pose } from './face.ts';
import { Head } from './head.ts';

export const PEOPLE: Persona[] = [
  { seed: 7, skin: '#c69a7e', lip: '#a86a5e', hair: '#2a1d16', iris: ['#4a3a22', '#7d5a2c'], beard: 0.42, jaw: 1.04, chin: 1, nose: 1, noseW: 1, brow: 1.05, lips: 0.95, cheek: 0, age: 0.7, camo: ['#a39c74', '#73794f', '#565839', '#35382a'] },
  { seed: 21, skin: '#7d5642', lip: '#7a473f', hair: '#0f0b0a', iris: ['#2a170d', '#4a2a16'], beard: 0.3, jaw: 0.98, chin: 1.02, nose: 0.8, noseW: 1.28, brow: 0.95, lips: 1.35, cheek: 1, age: 0.3, camo: ['#a39c74', '#73794f', '#565839', '#35382a'] },
  { seed: 33, skin: '#dcb59d', lip: '#bd7b70', hair: '#7a4c28', iris: ['#3f5f72', '#7f9fa8'], beard: 0.12, jaw: 0.86, chin: 0.95, nose: 0.9, noseW: 0.86, brow: 0.8, lips: 1.12, cheek: 0.6, age: 0, camo: ['#a39c74', '#73794f', '#565839', '#35382a'] },
];

const canvas = document.querySelector('canvas')!;
const [W, H] = [Number(new URLSearchParams(location.search).get('w') ?? 1080), Number(new URLSearchParams(location.search).get('h') ?? 1350)];
const gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
gl.setSize(W, H, false);
gl.toneMapping = THREE.ACESFilmicToneMapping;
gl.toneMappingExposure = 1.02;
gl.shadowMap.enabled = true;
gl.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 200);

// céu do fim da tarde: serve de fundo e de reflexo nos olhos
const sky = (() => {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 512);
  for (const [t, k] of [[0, '#35506e'], [0.3, '#6d8496'], [0.46, '#c9a988'], [0.5, '#d8ab7c'], [0.52, '#4c4335'], [1, '#1d1a14']] as const) g.addColorStop(t, k); // prettier-ignore
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 512);
  const sun = x.createRadialGradient(876, 185, 4, 876, 185, 130);
  sun.addColorStop(0, '#fffaf0');
  sun.addColorStop(0.14, '#ffe3b4');
  sun.addColorStop(1, 'rgba(255,200,130,0)');
  x.fillStyle = sun;
  x.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
scene.environment = new THREE.PMREMGenerator(gl).fromEquirectangular(sky).texture;
scene.environmentIntensity = 0.55;
scene.background = sky;
scene.backgroundBlurriness = 0.22;
scene.backgroundIntensity = 0.62;
const key = new THREE.DirectionalLight('#ffe6c8', 3.0);
key.position.set(-5.5, 4.2, 7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 20 });
key.shadow.bias = -0.0006;
key.shadow.normalBias = 0.018;
key.shadow.radius = 3;
const rim = new THREE.DirectionalLight('#9cc4ff', 2.3);
rim.position.set(6, 3, -5);
const fill = new THREE.HemisphereLight('#a9bccf', '#5b5040', 0.85);
const blast = new THREE.PointLight('#ff9550', 0, 40, 1.6);
blast.position.set(6.5, 0.6, 4.2);
scene.add(key, rim, fill, blast);

const heads = PEOPLE.map((p) => new Head(p));
for (const h of heads) scene.add(h.root);

// cinza e brasa no ar depois da explosão
const ash = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.022), new THREE.MeshBasicMaterial({ color: '#ffb45e' }), 90);
scene.add(ash);

// ------------------------------------------------------------------ fala

/** Formas da boca (maxilar e músculos) por som. */
const V: Record<string, Partial<Pose['m']> & { jaw: number }> = {
  a: { jaw: 0.2, lipDown: 0.21, lipUp: 0.15, stretch: 0.12 },
  A: { jaw: 0.15, lipDown: 0.15, funnel: 0.15 },
  e: { jaw: 0.11, stretch: 0.45, lipDown: 0.24, lipUp: 0.12 },
  i: { jaw: 0.05, stretch: 0.65, smile: 0.12, lipDown: 0.24, lipUp: 0.15 },
  o: { jaw: 0.13, funnel: 0.55, pucker: 0.5 },
  u: { jaw: 0.06, pucker: 0.95, funnel: 0.25 },
  M: { jaw: 0.0, press: 0.95 },
  F: { jaw: 0.025, press: 0.1, lipUp: 0.22, chin: 0.45, lipDown: -0.3 },
  t: { jaw: 0.05, lipDown: 0.18, stretch: 0.15 },
  s: { jaw: 0.025, stretch: 0.35, lipDown: 0.27, lipUp: 0.12 },
  k: { jaw: 0.08, lipDown: 0.12 },
  r: { jaw: 0.07, funnel: 0.2, lipDown: 0.12 },
  _: { jaw: 0.01 },
};
/** Sons de cada trecho falado (o começo e o fim vêm do silêncio medido no arquivo). Vogal dura o dobro da consoante. */
const line = (t0: number, a: number, b: number, sounds: string) => {
  const list = [...sounds];
  const w = list.map((s) => ('aAeiou'.includes(s) ? 1.7 : 1));
  const all = w.reduce((x, y) => x + y, 0);
  let t = t0 + a;
  return list.map((s, i) => {
    const d = ((b - a) * w[i]!) / all;
    t += d;
    return { at: t - d, end: t, s };
  });
};
const T1 = 1.1;
const BOOM = 7.0;
const T2 = 8.35;
const SPEECH = [
  // "Comandante, bem-vindo. Este é o seu país. Vamos montar a sua primeira base."
  ...line(T1, 0.05, 0.7, 'koMAtAti'),
  ...line(T1, 0.93, 1.47, 'MeiFitu'),
  ...line(T1, 1.78, 2.86, 'estieuseuMais'),
  ...line(T1, 3.18, 4.95, 'FAMusMotaasuaMriMeiraMasi'),
  // "Estamos sob ataque!"
  ...line(T2, ...(window as unknown as { ATK: [number, number, string][] }).ATK[0]!),
  ...line(T2, ...(window as unknown as { ATK: [number, number, string][] }).ATK[1]!),
];
const ENERGY = (window as unknown as { ENERGY: { a: number[]; b: number[]; hz: number } }).ENERGY;
const loud = (t: number) => {
  const at = (l: number[], x: number) => l[Math.round(x * ENERGY.hz)] ?? 0;
  return Math.max(at(ENERGY.a, t - T1), at(ENERGY.b, t - T2));
};

const ss = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const bump = (t: number, a: number, b: number, fade = 0.25) => ss(a, a + fade, t) * (1 - ss(b - fade, b, t));

interface Shot {
  pose: Pose;
  turn: THREE.Euler;
  breath: number;
}
const BLINKS = [0.55, 2.62, 4.2, 6.15, 7.06, 9.0, 11.6];
const GAZES: [number, number, number][] = [[0, 0.34, 0.05], [0.72, 0, 0], [2.0, 0.03, -0.012], [2.9, -0.035, 0.012], [3.75, 0.22, 0.03], [4.28, 0, 0], [5.4, 0.03, 0.01], [6.3, 0, 0], [7.08, 0.5, 0.05], [7.75, 0.42, 0.0], [8.25, 0, 0.02], [9.9, 0.46, 0.04], [10.4, 0.36, 0.0], [10.75, 0, 0]]; // prettier-ignore

/** O alvo de cada instante; `bake` passa isso por molas, então nada salta de um quadro para o outro. */
function target(t: number): Pose & { head: [number, number, number] } {
  const p = restPose() as Pose & { head: [number, number, number] };
  const m = p.m;
  const e = loud(t);
  // fala: mistura o som de agora com o que vem (a boca se prepara antes)
  const lead = 0.055;
  let total = 0;
  const mix: Record<string, number> = {};
  for (const q of SPEECH) {
    const c = (q.at + q.end) / 2 - lead;
    const w = Math.exp(-(((t - c) / (0.045 + (q.end - q.at) * 0.42)) ** 2)) * ('MF'.includes(q.s) ? 1.9 : 1);
    if (w < 0.01) continue;
    total += w;
    for (const [k, v] of Object.entries(V[q.s]!)) mix[k] = (mix[k] ?? 0) + v * w;
  }
  const on = Math.min(1, total);
  const shout = ss(T2 - 0.1, T2 + 0.1, t) * (1 - ss(T2 + 2, T2 + 2.3, t));
  for (const [k, v] of Object.entries(mix)) {
    const a = (v / Math.max(total, 1)) * (0.62 + 0.55 * e) * (1 + 0.5 * shout);
    if (k === 'jaw') p.jaw = a * (1 + shout * 0.45);
    else m[k as keyof Pose['m']] = a;
  }
  // sobrancelha e cabeça marcam as palavras fortes
  const calm = 1 - ss(BOOM - 0.05, BOOM + 0.05, t);
  const beat = (a: number, w = 0.16) => Math.exp(-(((t - a) / w) ** 2));
  const beats = beat(T1 + 0.4) + 0.8 * beat(T1 + 1.15) + beat(T1 + 2.65) + 0.7 * beat(T1 + 3.4) + beat(T1 + 4.55);
  m.browIn += calm * (0.12 + 0.35 * beats * 0.6 + 0.25 * bump(t, 0.2, 0.9));
  m.browOut += calm * (0.05 + 0.32 * beats);
  m.squint += calm * (0.22 + 0.15 * on);
  m.smile += calm * (0.38 * bump(t, T1 + 0.9, T1 + 1.95) + 0.22 * bump(t, T1 + 4.6, BOOM + 0.2, 0.4));
  m.cheek += calm * (0.3 * bump(t, T1 + 0.9, T1 + 1.95) + 0.12);
  p.blink = 0.13;
  p.skew = 0.35 * bump(t, T1 + 0.9, T1 + 1.95) + 0.25 * bump(t, 5.5, 7) - 0.3 * bump(t, 9.6, 11);
  p.head = [0.05 * calm * beats + 0.02 * Math.sin(t * 1.3), 0.03 * Math.sin(t * 0.9 + 1) + 0.2 * (1 - ss(0.65, 1.05, t)) + 0.05 * bump(t, 3.7, 4.4), 0.03 * Math.sin(t * 0.7) - 0.035 * bump(t, T1 + 0.9, T1 + 2)];
  // explosão: susto (tudo abre e a cabeça foge), depois raiva
  const fear = bump(t, BOOM + 0.1, BOOM + 0.95, 0.12);
  const flinch = bump(t, BOOM + 0.02, BOOM + 0.34, 0.09);
  const rage = ss(BOOM + 0.75, BOOM + 1.3, t) * (1 - 0.35 * ss(11.2, 12, t));
  m.browIn += 1.05 * fear;
  m.browOut += 0.8 * fear;
  m.frown += 0.45 * fear + 0.7 * flinch + rage * (0.95 + 0.15 * e);
  m.squint += 0.8 * flinch + 0.5 * rage;
  m.cheek += 0.7 * flinch + 0.25 * rage;
  m.sneer += 0.6 * flinch + rage * (0.42 + 0.3 * shout);
  m.stretch += 0.75 * flinch + 0.35 * fear + 0.2 * shout;
  m.lipUp += 0.35 * flinch + 0.18 * rage + 0.15 * shout;
  m.lipDown += 0.3 * flinch + 0.25 * shout;
  m.flare += 0.5 * fear + rage * (0.6 + 0.35 * Math.sin(t * 5.2));
  m.neck += 0.5 * flinch + 0.9 * shout + 0.25 * rage;
  const grit = bump(t, T2 + 2.1, 12.4, 0.35);
  m.lipUp *= 1 - 0.9 * grit;
  m.lipDown *= 1 - 0.9 * grit;
  m.sneer *= 1 - 0.55 * grit;
  p.jaw *= 1 - 0.95 * grit;
  m.press += 0.6 * grit;
  m.sad += 0.32 * grit;
  m.chin += 0.35 * grit;
  p.jaw += 0.13 * fear + 0.02 * flinch;
  p.wide = 0.95 * fear + 0.3 * shout;
  p.head[0] += 0.17 * flinch + 0.06 * fear - 0.03 * shout + 0.05 * rage;
  p.head[1] += -0.2 * flinch + 0.36 * bump(t, BOOM + 0.28, BOOM + 1.2, 0.22) + 0.3 * bump(t, 9.85, 10.7, 0.25);
  p.head[2] += 0.14 * flinch;
  for (const b of BLINKS) p.blink = Math.max(p.blink, bump(t, b, b + (b === 7.06 ? 0.3 : 0.17), 0.075));
  const g = GAZES.findLast((x) => t >= x[0])!;
  p.gaze = [g[1] + 0.008 * Math.sin(t * 7.1) + 0.006 * Math.sin(t * 11.7), g[2] + 0.006 * Math.sin(t * 8.3)];
  return p;
}

const HZ = 480;
const END = 16.5;
const baked = (() => {
  const keys = Object.keys(restPose().m) as (keyof Pose['m'])[];
  const flat = (p: ReturnType<typeof target>) => [...keys.map((k) => p.m[k]), p.jaw, p.blink, p.wide, p.gaze[0], p.gaze[1], p.head[0], p.head[1], p.head[2], p.skew];
  const K = keys.length;
  // frequência de cada mola: olhos e pálpebras rápidos, boca média, testa e cabeça lentas
  const hz = [...keys.map((k) => (k === 'browIn' || k === 'browOut' || k === 'frown' || k === 'cheek' ? 5.5 : k === 'smile' || k === 'sad' ? 4.5 : 9)), 9.5, 26, 9, 22, 22, 2.7, 2.5, 2.2, 3];
  let x = flat(target(0));
  const v = x.map(() => 0);
  const out: number[][] = [];
  for (let i = 0; i <= END * HZ; i++) {
    const want = flat(target(i / HZ));
    x = x.map((a, k) => {
      const w = hz[k]! * 2 * Math.PI;
      const head = k > K + 4 && k < K + 8;
      v[k]! += (w * w * (want[k]! - a) - 2 * (head ? 0.72 : 0.95) * w * v[k]!) / HZ;
      return a + v[k]! / HZ;
    });
    out.push(x);
  }
  return (t: number): Shot => {
    const f = Math.min(out.length - 1.001, Math.max(0, t * HZ));
    const a = out[Math.floor(f)]!;
    const b = out[Math.floor(f) + 1]!;
    const y = a.map((q, k) => q + (b[k]! - q) * (f % 1));
    const pose = restPose();
    keys.forEach((k, i) => (pose.m[k] = y[i]!));
    pose.jaw = Math.max(0, y[K]!);
    pose.blink = Math.min(1, Math.max(0, y[K + 1]!));
    pose.wide = Math.max(0, y[K + 2]!);
    // os olhos chegam antes e a cabeça vai atrás: o olhar compensa o giro
    pose.gaze = [y[K + 3]! - y[K + 6]! * 0.45, y[K + 4]! + y[K + 5]! * 0.5];
    pose.skew = y[K + 8]!;
    const fast = 1 + 1.6 * ss(7, 8, t);
    return { pose, turn: new THREE.Euler(y[K + 5]!, y[K + 6]!, y[K + 7]!, 'YXZ'), breath: Math.sin(t * 1.7 * fast) * (0.8 + 0.6 * ss(7, 8, t)) };
  };
})();

/** Expressões prontas, para o trio do fim. */
const FACES: Record<string, (p: Pose) => void> = {
  sorriso: (p) => Object.assign(p.m, { smile: 0.95, cheek: 0.7, squint: 0.5, lipUp: 0.3, lipDown: 0.15, browOut: 0.15 }) && (p.jaw = 0.035),
  medo: (p) => Object.assign(p.m, { browIn: 1.1, browOut: 0.6, frown: 0.4, stretch: 0.6, lipDown: 0.3 }) && ((p.jaw = 0.1), (p.wide = 1)),
  raiva: (p) => Object.assign(p.m, { frown: 1.15, sneer: 0.8, squint: 0.7, lipUp: 0.5, lipDown: 0.55, stretch: 0.4, flare: 0.8, neck: 0.8 }) && (p.jaw = 0.03),
  tristeza: (p) => Object.assign(p.m, { browIn: 1.1, frown: 0.45, sad: 1, chin: 0.7, squint: 0.35 }) && (p.gaze = [0, -0.18]),
  cansaço: (p) => Object.assign(p.m, { browIn: 0.35, sad: 0.35, funnel: 0.15 }) && ((p.blink = 0.42), (p.gaze = [0.12, -0.12])),
  calma: (p) => Object.assign(p.m, { squint: 0.2 }),
  grito: (p) => Object.assign(p.m, { frown: 1.1, sneer: 0.7, lipUp: 0.6, lipDown: 0.8, stretch: 0.5, neck: 1, cheek: 0.4 }) && (p.jaw = 0.34),
};
const mixPose = (a: Pose, b: Pose, k: number): Pose => {
  const p = restPose();
  const l = (x: number, y: number) => x + (y - x) * k;
  for (const m of Object.keys(p.m) as (keyof Pose['m'])[]) p.m[m] = l(a.m[m], b.m[m]);
  p.jaw = l(a.jaw, b.jaw);
  p.blink = l(a.blink, b.blink);
  p.wide = l(a.wide, b.wide);
  p.skew = l(a.skew, b.skew);
  p.gaze = [l(a.gaze[0], b.gaze[0]), l(a.gaze[1], b.gaze[1])];
  return p;
};
const faceOf = (n: string) => {
  const p = restPose();
  p.blink = 0.13;
  FACES[n]!(p);
  return p;
};

const look = (x: number, y: number, z: number, tx: number, ty: number, fov: number) => {
  cam.position.set(x, y, z);
  cam.fov = fov;
  cam.lookAt(tx, ty, 0.2);
  cam.updateProjectionMatrix();
};
const only = (l: number[]) => heads.forEach((h, i) => (h.root.visible = l.includes(i)));

function renderAt(t: number): void {
  const a = heads[0]!;
  const boom = t > BOOM ? Math.exp(-(t - BOOM) * 2.6) : 0;
  blast.intensity = t < 12.4 ? 230 * boom * (0.85 + 0.15 * Math.sin(t * 60)) + (t > BOOM ? 15 * (0.7 + 0.3 * Math.sin(t * 13) * Math.sin(t * 7.3)) : 0) : 0;
  const war = ss(BOOM, BOOM + 1.2, t) * (t < 12.4 ? 1 : 0);
  key.intensity = 3.1 - war * 1.5;
  scene.backgroundIntensity = 0.62 - war * 0.3;
  const o = new THREE.Object3D();
  for (let i = 0; i < ash.count; i++) {
    const age = t - BOOM - 0.25 - (i % 9) * 0.1;
    const live = age > 0 && t < 12.4;
    const r = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
    o.position.set(3.6 - age * (0.5 + r(1) * 1.3) - r(2) * 4.2, 2.2 - r(3) * 4 + Math.sin(age * 2 + i) * 0.12 - age * 0.12, 1.4 + r(4) * 2.6);
    o.rotation.set(age * 3 + i, age * 2, i);
    o.scale.setScalar(live ? 0.35 + r(5) * 0.7 : 0);
    o.updateMatrix();
    ash.setMatrixAt(i, o.matrix);
  }
  ash.instanceMatrix.needsUpdate = true;
  for (const h of heads) (h.wire.material as THREE.LineBasicMaterial).opacity = 0;
  if (t < 12.4) {
    key.position.set(-5.5, 4.2, 7);
    only([0]);
    a.root.position.x = 0;
    a.root.rotation.y = 0;
    const s = baked(t);
    a.pose(s.pose, s.turn, s.breath);
    const shake = boom * 0.09;
    const [sx, sy] = [Math.sin(t * 71) * shake, Math.sin(t * 83 + 1) * shake];
    if (t < BOOM - 0.25) {
      const k = ss(0, BOOM, t);
      const ang = -0.62 + 0.5 * k;
      const d = 10.6 - 2.3 * k;
      look(Math.sin(ang) * d, -0.05 + 0.1 * k, Math.cos(ang) * d, 0, -0.28 + 0.1 * k, 24);
    } else {
      const k = ss(BOOM - 0.25, 12.4, t);
      const d = 8.6 - 1.9 * k;
      const ang = 0.2 - 0.32 * k;
      look(Math.sin(ang) * d + sx, -0.12 + sy, Math.cos(ang) * d, sx * 0.6, -0.28 + sy, 24);
    }
  } else {
    // três pessoas, várias expressões; a malha aparece por um instante
    only([0, 1, 2]);
    key.position.set(-1.6, 5.2, 9);
    const acts = [['calma', 'raiva', 'grito'], ['cansaço', 'sorriso', 'sorriso'], ['calma', 'medo', 'tristeza']];
    const u = t - 12.4;
    heads.forEach((h, i) => {
      h.root.position.x = [0, -1.72, 1.72][i]!;
      h.root.position.z = i ? -1.1 : 0;
      h.root.position.y = i ? 0.22 : 0;
      h.root.rotation.y = [0, 0.2, -0.2][i]!;
      const f = acts[i]!.map(faceOf);
      const d = i * 0.12;
      const p = mixPose(mixPose(f[0]!, f[1]!, ss(0.5 + d, 0.95 + d, u)), f[2]!, ss(2.0 + d, 2.45 + d, u));
      p.blink = Math.max(p.blink, bump(u, 0.45 + d, 0.65 + d, 0.08), bump(u, 1.95 + d, 2.12 + d, 0.08));
      h.pose(p, new THREE.Euler(0.03 * Math.sin(u * 1.4 + i), 0.05 * Math.sin(u + i * 2), 0.03 * Math.sin(u * 0.8 + i), 'YXZ'), Math.sin(t * 1.8 + i));
      (h.wire.material as THREE.LineBasicMaterial).opacity = 0.55 * bump(u, 2.9, 3.9, 0.3);
    });
    look(0.5 - 0.25 * u, 0.1, 14.6 - 0.3 * u, 0, -0.62, 24);
  }
  gl.render(scene, cam);
}
/** Foto de uma pessoa com uma expressão. */
function still(i: number, face: string, ang: number, d = 8.4, wire = 0): void {
  only([i]);
  blast.intensity = 0;
  const h = heads[i]!;
  h.root.position.set(0, 0, 0);
  h.root.rotation.y = 0;
  h.pose(faceOf(face), new THREE.Euler(), 0);
  (h.wire.material as THREE.LineBasicMaterial).opacity = wire;
  look(Math.sin(ang) * d, -0.05, Math.cos(ang) * d, 0, -0.3, 24);
  gl.render(scene, cam);
}
Object.assign(window, { renderAt, still, info: () => ({ triangulos: heads.map((h) => Math.round(h.triangles)), fim: END }) });
document.title = 'pronto';
