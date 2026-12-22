import * as THREE from 'three';
import { modelDetail, type PartBuilder } from './kit.ts';
import { paint } from './soldierPrims.ts';

/**
 * Ferramentas das aeronaves (14/12). Antes, toda aeronave era um tubo torneado (seção redonda) com asas de placa
 * (planta extrudada, espessura constante e quina viva) e entradas de ar em caixa: o mesmo avião com outra planta.
 *
 * Aqui a forma sai de três construções:
 * - `fuselage`: seções ao longo de x, cada uma com meia largura, altura do dorso, profundidade da barriga, "quadratura"
 *   (superelipse: 2 = oval, 3–4 = caixa de cantos redondos) e quina lateral (`chine`, a aresta viva do nariz e das
 *   laterais dos caças). Seções não precisam ser redondas nem centradas: a barriga chata do cargueiro, o nariz de
 *   tubarão do caça e o dorso alto do drone saem dos mesmos números.
 * - `wing`: superfície em perfil aerodinâmico (bordo de ataque arredondado, bordo de fuga fino), com espessura que
 *   afina da raiz à ponta, enflechamento, diedro e quebras na planta; serve para asa, estabilizador, deriva e canard.
 * - `nacelle`/`nozzle`/`disc`: torneados com boca escura (entrada de ar, bocal) e aro.
 *
 * Sombreamento: liso ao redor da seção e ao longo do corpo (normais médias), com quina viva no bordo de fuga e nas
 * quinas; poucos segmentos (10–14 por seção no padrão), então a silhueta continua facetada (low poly) e as superfícies
 * pegam a luz como chapa curva, não como caixa.
 */
export type V3 = [number, number, number];

/** Pintura e acabamento por superfície (aspereza e metal em `SURFACE`). */
export const skin = <T extends string>(hex: T) => paint(hex, 'airframe');
export const composite = <T extends string>(hex: T) => paint(hex, 'composite');
export const hot = <T extends string>(hex: T) => paint(hex, 'exhaust');
export const metal = <T extends string>(hex: T) => paint(hex, 'metal');
export const TIRE = paint('#1c1d1f', 'tire');
/** Boca escura de entradas de ar e bocais (sem reflexo). */
export const VOID = paint('#0f1012', 'tire');

const std = () => modelDetail() === 'standard';
/** Segmentos de uma seção pelo detalhe (padrão, ultra, cinema). */
export const segs = (n: number) => (std() ? n : modelDetail() === 'ultra' ? Math.round(n * 1.5) : n * 2);

/** Uma seção da fuselagem em x. */
export interface Sec {
  x: number;
  /** meia largura, altura do dorso acima do eixo e profundidade da barriga abaixo dele */
  w: number;
  top: number;
  bot: number;
  /** altura do eixo da seção (o nariz caído, a cauda que sobe) */
  y?: number;
  /** superelipse: 2 oval, 2,5–4 caixa de cantos redondos (padrão 2) */
  sq?: number;
  /** quina lateral (0 a 1): a seção fica em losango achatado nos lados, com aresta viva */
  chine?: number;
  /** altura da quina em relação ao eixo (fração de top/bot, -1 a 1; 0 = no meio) */
  chineY?: number;
}

/** Ponto da seção no ângulo t (0 = lado +z, π/2 = dorso, π = lado −z, 3π/2 = barriga). */
export function secPoint(s: Sec, t: number): [number, number] {
  const c = Math.cos(t);
  const sn = Math.sin(t);
  const e = 2 / (s.sq ?? 2);
  let z = s.w * Math.sign(c) * Math.abs(c) ** e;
  let y = (sn >= 0 ? s.top : s.bot) * Math.sign(sn) * Math.abs(sn) ** e;
  const ch = s.chine ?? 0;
  if (ch > 0) {
    // perto dos lados, a seção vira uma aresta: largura cheia numa faixa estreita, altura puxada para a linha da quina
    const side = Math.abs(c) ** 6;
    z = z * (1 - ch * 0.12) + Math.sign(c) * s.w * ch * 0.12 * side;
    const cy = (s.chineY ?? 0) * (s.chineY! >= 0 ? s.top : s.bot);
    y = y + (cy - y) * ch * side;
  }
  return [z, y + (s.y ?? 0)];
}

/** Interpola duas seções (para afinar a malha onde a forma muda rápido). */
export function lerpSec(a: Sec, b: Sec, u: number): Sec {
  const l = (p: number, q: number) => p + (q - p) * u;
  return {
    x: l(a.x, b.x),
    w: l(a.w, b.w),
    top: l(a.top, b.top),
    bot: l(a.bot, b.bot),
    y: l(a.y ?? 0, b.y ?? 0),
    sq: l(a.sq ?? 2, b.sq ?? 2),
    chine: l(a.chine ?? 0, b.chine ?? 0),
    chineY: l(a.chineY ?? 0, b.chineY ?? 0),
  };
}

/** Seção interpolada em x (as seções em ordem crescente de x). */
export function secAt(secs: Sec[], x: number): Sec {
  if (x <= secs[0]!.x) return secs[0]!;
  for (let i = 1; i < secs.length; i++) if (x <= secs[i]!.x) return lerpSec(secs[i - 1]!, secs[i]!, (x - secs[i - 1]!.x) / (secs[i]!.x - secs[i - 1]!.x));
  return secs[secs.length - 1]!;
}

/** Altura do dorso e da barriga da fuselagem em x (para assentar cabine, deriva, asa e trem). */
export const topAt = (secs: Sec[], x: number) => {
  const s = secAt(secs, x);
  return (s.y ?? 0) + s.top;
};
export const botAt = (secs: Sec[], x: number) => {
  const s = secAt(secs, x);
  return (s.y ?? 0) - s.bot;
};
export const halfWidthAt = (secs: Sec[], x: number) => secAt(secs, x).w;

/**
 * Garante as faces viradas para fora: compara a normal de cada triângulo com a direção do centro do anel (seção) ao
 * triângulo e, se a maioria aponta para dentro, inverte a ordem de todos. `ringOf(i)` diz o anel do vértice i.
 */
export function orient(pos: number[], idx: number[], ringSize: number): void {
  const centers: THREE.Vector3[] = [];
  for (let r = 0; r * ringSize * 3 < pos.length; r++) {
    const c = new THREE.Vector3();
    for (let k = 0; k < ringSize; k++) c.add(new THREE.Vector3(pos[(r * ringSize + k) * 3]!, pos[(r * ringSize + k) * 3 + 1]!, pos[(r * ringSize + k) * 3 + 2]!));
    centers.push(c.multiplyScalar(1 / ringSize));
  }
  const v = (i: number) => new THREE.Vector3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
  let score = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const A = v(idx[t]!);
    const B = v(idx[t + 1]!);
    const C = v(idx[t + 2]!);
    const n = B.clone().sub(A).cross(C.clone().sub(A));
    const ctr = A.clone()
      .add(B)
      .add(C)
      .multiplyScalar(1 / 3);
    score += Math.sign(n.dot(ctr.sub(centers[Math.floor(idx[t]! / ringSize)]!)));
  }
  if (score < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2]!, idx[t + 1]!];
}

/** Tampa em leque de um anel de pontos, com a normal para `dir`. */
export function capRing(b: PartBuilder, ring: THREE.Vector3[], dir: THREE.Vector3, color: string): void {
  const c = new THREE.Vector3();
  for (const p of ring) c.add(p);
  c.multiplyScalar(1 / ring.length);
  const pos: number[] = [];
  for (let k = 0; k < ring.length; k++) {
    const p = ring[k]!;
    const q = ring[(k + 1) % ring.length]!;
    const n = p.clone().sub(c).cross(q.clone().sub(c));
    const [P, Q] = n.dot(dir) >= 0 ? [p, q] : [q, p];
    pos.push(c.x, c.y, c.z, P.x, P.y, P.z, Q.x, Q.y, Q.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  b.add(g, color);
}

/** Pintura por face: a cor de cada triângulo sai do centro e da normal dele (camuflagem, barriga clara). */
export type FacePaint = (c: THREE.Vector3, n: THREE.Vector3) => string;

const tmpCol = new THREE.Color();
const tmpN = new THREE.Vector3();
/** Adiciona a geometria pintada face a face (quinas de cor seguem as facetas: leitura low poly). */
function addPainted(b: PartBuilder, g: THREE.BufferGeometry, fn: FacePaint, cols = 0): void {
  const ng = g.index ? g.toNonIndexed() : g;
  const p = ng.getAttribute('position');
  const nr = ng.getAttribute('normal');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  // os dois triângulos de um quadro da malha recebem a mesma cor (22/12): a divisa segue os quadros, não a diagonal
  const same = (i: number, j: number) => Math.abs(p.getX(i) - p.getX(j)) + Math.abs(p.getY(i) - p.getY(j)) + Math.abs(p.getZ(i) - p.getZ(j)) < 1e-5;
  const quadAt = (i: number) => {
    if (i + 6 > p.count) return false;
    let shared = 0;
    for (let u = 0; u < 3; u++) for (let v = 3; v < 6; v++) if (same(i + u, i + v)) shared++;
    return shared === 2;
  };
  // fuselagem (`cols` faixas ao redor): a normal que decide o tom é a média da faixa inteira, do nariz à cauda, senão a
  // divisa dorso/flanco/barriga sobe e desce em degraus
  const strip = Array.from({ length: cols }, () => new THREE.Vector3());
  if (cols) for (let i = 0; i < p.count; i++) strip[Math.floor(i / 6) % cols]!.add(tmpN.fromBufferAttribute(nr, i));
  for (let i = 0; i < p.count; ) {
    const m = cols || quadAt(i) ? 6 : 3;
    c.set(0, 0, 0);
    n.set(0, 0, 0);
    for (let k = 0; k < m; k++) {
      c.x += p.getX(i + k) / m;
      c.y += p.getY(i + k) / m;
      c.z += p.getZ(i + k) / m;
      n.x += nr.getX(i + k);
      n.y += nr.getY(i + k);
      n.z += nr.getZ(i + k);
    }
    if (cols) n.copy(strip[(i / 6) % cols]!);
    tmpCol.set(fn(c, n.normalize()));
    for (let k = 0; k < m; k++) col.set([tmpCol.r, tmpCol.g, tmpCol.b], (i + k) * 3);
    i += m;
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  b.merge(ng, new THREE.Matrix4());
  if (ng !== g) g.dispose();
}

export interface FuselageOpts {
  /** pintura por face (substitui a cor única) */
  paint?: FacePaint;
  /** segmentos ao redor da seção (no padrão) */
  seg?: number;
  /** cor da tampa de trás quando a última seção não fecha (bocal, porta de carga); idem a da frente */
  capAft?: string;
  capFwd?: string;
  /** só um setor da seção (camuflagem, painel do dorso): ângulos inicial e final, em rad */
  arc?: [number, number];
  /** afasta a superfície para fora (painéis sobre a fuselagem sem disputar a mesma superfície) */
  inflate?: number;
  /** escala geral e deslocamento */
  s?: number;
  at?: V3;
  /** quebra a lisura ao longo do corpo nas seções dadas (índices): a quina entre o nariz e a cabine, por exemplo */
  hard?: number[];
}

/**
 * Fuselagem em seções (nariz para +x). As seções em ordem crescente de x; uma seção com w = 0 fecha em ponta.
 * Malha indexada (normais médias: superfície lisa), dividida nas seções de `hard` (quina ao longo do corpo).
 */
export function fuselage(b: PartBuilder, secs: Sec[], color: string, o: FuselageOpts = {}): void {
  const s = o.s ?? 1;
  const [ox, oy, oz] = o.at ?? [0, 0, 0];
  const n = segs(o.seg ?? 12);
  const arc = o.arc;
  const ring = arc ? n + 1 : n;
  const ang = (k: number) => (arc ? arc[0] + ((arc[1] - arc[0]) * k) / n : (k / n) * Math.PI * 2 + Math.PI / 2);
  const inf = o.inflate ?? 0;
  const cuts = [0, ...(o.hard ?? []).filter((h) => h > 0 && h < secs.length - 1), secs.length - 1];
  for (let c = 0; c + 1 < cuts.length; c++) {
    const part = secs.slice(cuts[c]!, cuts[c + 1]! + 1);
    const pos: number[] = [];
    for (const sec of part) {
      const sc: Sec = { ...sec, w: sec.w + (sec.w > 0 ? inf : 0), top: sec.top + inf, bot: sec.bot + inf };
      for (let k = 0; k < ring; k++) {
        const [z, y] = secPoint(sc, ang(k));
        pos.push(ox + sec.x * s, oy + y * s, oz + z * s);
      }
    }
    const idx: number[] = [];
    for (let i = 0; i + 1 < part.length; i++)
      for (let k = 0; k < (arc ? n : ring); k++) {
        const k1 = arc ? k + 1 : (k + 1) % ring;
        const a = i * ring + k;
        const bb = i * ring + k1;
        const cc = (i + 1) * ring + k;
        const d = (i + 1) * ring + k1;
        idx.push(a, cc, bb, bb, cc, d);
      }
    orient(pos, idx, ring);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (o.paint) addPainted(b, g, o.paint, arc ? n : ring);
    else b.add(g, color);
  }
  // tampas planas nas pontas abertas (boca do bocal, porta de carga)
  const cap = (sec: Sec, color: string, fwd: boolean) => {
    if (arc || sec.w <= 1e-4) return;
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < n; k++) {
      const [z, y] = secPoint(sec, ang(k));
      ring.push(new THREE.Vector3(ox + sec.x * s, oy + y * s, oz + z * s));
    }
    capRing(b, ring, new THREE.Vector3(fwd ? 1 : -1, 0, 0), color);
  };
  if (o.capAft) cap(secs[0]!, o.capAft, false);
  if (o.capFwd) cap(secs[secs.length - 1]!, o.capFwd, true);
}

/** Estação de uma superfície (asa, deriva): bordo de ataque em x, posição na envergadura, corda e espessura. */
export interface WingSt {
  /** x do bordo de ataque */
  le: number;
  /** posição ao longo da envergadura (z na asa, y na deriva) */
  at: number;
  chord: number;
  /** espessura relativa à corda (0,03 caça fino, 0,12 asa grossa de transporte) */
  t: number;
  /** deslocamento perpendicular (altura da asa por diedro; desvio lateral da deriva) */
  off?: number;
}

export interface WingOpts {
  /** 'h': asa/estabilizador (envergadura em z, espelhada); 'v': deriva (envergadura em y) */
  kind?: 'h' | 'v';
  /** espelha em z (padrão nas superfícies horizontais) */
  mirror?: boolean;
  /** inclinação da deriva para fora (rad; derivas duplas em "V") e posição lateral */
  cant?: number;
  z?: number;
  /** pontos por face do perfil (5 no padrão) */
  pts?: number;
  /** tampa da ponta (a raiz fica dentro da fuselagem) */
  tipCap?: boolean;
  s?: number;
  y?: number;
  /** pintura por face (substitui a cor única) */
  paint?: FacePaint;
}

/** Perfil aerodinâmico (meia espessura em função da corda), simétrico e de bordo de fuga fino. */
function airfoil(n: number): [number, number][] {
  // pontos mais densos no bordo de ataque
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const u = (1 - Math.cos((i / n) * Math.PI)) / 2;
    const th = (0.5 * (2.969 * Math.sqrt(u) - 1.26 * u - 3.516 * u * u + 2.843 * u ** 3 - 1.036 * u ** 4)) / 1.0;
    out.push([u, Math.max(0, th)]);
  }
  return out;
}

/**
 * Superfície aerodinâmica entre estações (raiz → ponta). Seção em perfil: sobe pelo dorso do bordo de fuga ao de
 * ataque e volta pela face de baixo. O bordo de fuga é aresta viva (vértices duplicados), o resto é liso.
 */
export function wing(b: PartBuilder, st: WingSt[], color: string, o: WingOpts = {}): void {
  const kind = o.kind ?? 'h';
  const s = o.s ?? 1;
  const m = std() ? (o.pts ?? 5) : (o.pts ?? 5) + 3;
  const foil = airfoil(m);
  // laço: bordo de fuga (cima) → ataque → bordo de fuga (baixo)
  const loop: [number, number][] = [];
  for (let i = m; i >= 0; i--) loop.push([foil[i]![0], foil[i]![1]]);
  for (let i = 1; i <= m; i++) loop.push([foil[i]![0], -foil[i]![1]]);
  const L = loop.length;
  const sides = kind === 'h' && o.mirror !== false ? [1, -1] : [1];
  for (const side of sides) {
    const pos: number[] = [];
    for (const w of st) {
      for (const [u, h] of loop) {
        const x = w.le - u * w.chord;
        const th = h * w.t * w.chord;
        if (kind === 'h') pos.push(x * s, ((w.off ?? 0) + th) * s + (o.y ?? 0), side * w.at * s);
        else {
          // deriva: envergadura em y, espessura em z, inclinada para fora em torno de x
          const yy = w.at;
          const zz = (w.off ?? 0) + th;
          const cant = o.cant ?? 0;
          pos.push(x * s, (yy * Math.cos(cant) - zz * Math.sin(cant)) * s + (o.y ?? 0), (yy * Math.sin(cant) + zz * Math.cos(cant)) * s + (o.z ?? 0));
        }
      }
    }
    const idx: number[] = [];
    for (let i = 0; i + 1 < st.length; i++)
      for (let k = 0; k + 1 < L; k++) {
        const a = i * L + k;
        const c = (i + 1) * L + k;
        idx.push(a, a + 1, c, a + 1, c + 1, c);
      }
    orient(pos, idx, L);
    // bordo de fuga fechado (o primeiro e o último ponto do laço coincidem, mas com normais próprias)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (o.paint) addPainted(b, g, o.paint);
    else b.add(g, color);
    if (o.tipCap !== false) {
      const base = (st.length - 1) * L;
      const ring: THREE.Vector3[] = [];
      for (let k = 0; k + 1 < L; k++) ring.push(new THREE.Vector3(pos[(base + k) * 3]!, pos[(base + k) * 3 + 1]!, pos[(base + k) * 3 + 2]!));
      const prev = (st.length - 2) * L + m;
      const dir = new THREE.Vector3(pos[(base + m) * 3]! - pos[prev * 3]!, pos[(base + m) * 3 + 1]! - pos[prev * 3 + 1]!, pos[(base + m) * 3 + 2]! - pos[prev * 3 + 2]!);
      capRing(b, ring, dir, color);
    }
  }
}

/** Planta simples de quatro pontos (raiz e ponta) como estações de `wing`. */
export function panel(rootLe: number, rootChord: number, tipLe: number, tipChord: number, span0: number, span1: number, t0: number, t1: number, off0 = 0, off1 = 0): WingSt[] {
  return [
    { le: rootLe, at: span0, chord: rootChord, t: t0, off: off0 },
    { le: tipLe, at: span1, chord: tipChord, t: t1, off: off1 },
  ];
}

/**
 * Corpo torneado ao longo de x (nacele, tanque, míssil, cone): perfil (x, r) da traseira para a frente, com
 * achatamento em y/z, boca escura opcional na frente (entrada de ar) e atrás (bocal).
 */
export function nacelle(
  b: PartBuilder,
  prof: [number, number][],
  color: string,
  at: V3,
  o: { s?: number; seg?: number; sy?: number; sz?: number; mouthFwd?: string; mouthAft?: string; lip?: number } = {},
): void {
  const s = o.s ?? 1;
  const secs: Sec[] = prof.map(([x, r]) => ({ x, w: r * (o.sz ?? 1), top: r * (o.sy ?? 1), bot: r * (o.sy ?? 1) }));
  fuselage(b, secs, color, { s, at, seg: o.seg ?? 10, capFwd: o.mouthFwd, capAft: o.mouthAft });
}

/** Disco fino (cocar, aro, boca de turbofan) com a face voltada para o eixo dado. */
export function disc(b: PartBuilder, r: number, color: string, at: V3, axis: 'x' | 'y' | 'z', seg = 14, t = 0.004): void {
  const rot: V3 = axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
  b.cyl(r, r, t, color, at, rot, seg);
}

/** Haste fina entre dois pontos (antena, perna do trem, tubo). */
export function rod(b: PartBuilder, p: V3, q: V3, r: number, color: string, seg = 5): void {
  const a = new THREE.Vector3(...p);
  const c = new THREE.Vector3(...q);
  const d = c.clone().sub(a);
  const len = d.length();
  if (len < 1e-6) return;
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.applyQuaternion(quat);
  const mid = a.add(c).multiplyScalar(0.5);
  b.add(g, color, { pos: [mid.x, mid.y, mid.z] });
}

/** Roda com pneu e cubo (eixo em z). */
export function wheel(b: PartBuilder, at: V3, r: number, w: number, hub: string): void {
  b.cyl(r, r, w, TIRE, at, [Math.PI / 2, 0, 0], 10);
  b.cyl(r * 0.5, r * 0.5, w * 1.04, hub, at, [Math.PI / 2, 0, 0], 8);
}

/**
 * Capota de cabine moldada: um trecho de fuselagem só de vidro, assentado no dorso, que nasce e morre na própria
 * fuselagem (seções que começam e terminam rentes). `secs` em coordenadas do avião.
 */
export function canopy(g: PartBuilder, secs: Sec[], o: FuselageOpts = {}): void {
  fuselage(g, secs, '#ffffff', { seg: 12, ...o, arc: [0.05, Math.PI - 0.05] });
}
