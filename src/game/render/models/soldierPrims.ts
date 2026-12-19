import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { modelDetail, PartBuilder } from './kit.ts';
import { tubeGeo, type Radius } from './sculpt.ts';

/**
 * Primitivas dos soldados (14/12: saíram de `soldiers.ts` para servir também ao equipamento da cabeça, `headgear.ts`,
 * sem mudar nada no resultado das armas) e o acabamento por superfície: cada cor do equipamento é registrada com o
 * material que representa (tecido, malha, borracha, couro, rígido, metal) e `finishSoldierPart` grava na peça o desvio
 * de aspereza e de metal de cada vértice (atributo `aSurf`, lido por `unitPartMaterial`) e uma oclusão suave nas
 * faces viradas para baixo. As armas (13/12, `weapons.ts`) registram as delas: metal fosco, polímero, empunhadura e lente.
 *
 * Referencial: frente = +x, cima = +y, direita do soldado = +z.
 */

export type V3 = [number, number, number];

/** Tronco de pirâmide facetado (casco convexo de 8 pontos): base e topo retangulares, centrado em (cx, cz). */
export function taper(b: PartBuilder, color: string, cx: number, cz: number, y0: number, y1: number, hxB: number, hzB: number, hxT: number, hzT: number, topDx = 0): void {
  const pts: V3[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      pts.push([cx + sx * hxB, y0, cz + sz * hzB]);
      pts.push([cx + topDx + sx * hxT, y1, cz + sz * hzT]);
    }
  b.convex(pts, color);
}

/** Membro afunilado entre dois pontos (seção de 6 lados). */
export function limb(b: PartBuilder, from: V3, to: V3, r0: number, r1: number, color: string): void {
  const a = new THREE.Vector3(...from);
  const c = new THREE.Vector3(...to);
  const dir = c.clone().sub(a);
  const len = dir.length();
  if (len < 1e-4) return;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  const mid = a.add(c).multiplyScalar(0.5);
  const seg = modelDetail() === 'standard' ? 6 : 8;
  // o cilindro vai de -y (r0, em `from`) a +y (r1, em `to`)
  b.add(new THREE.CylinderGeometry(r1, r0, len, seg), color, { pos: [mid.x, mid.y, mid.z], rot: [e.x, e.y, e.z] });
}

/** Caixa de quinas vivas (no soldado, as quinas arredondadas do Ultra não aparecem e custam centenas de triângulos). */
export function box(b: PartBuilder, w: number, h: number, d: number, color: string, pos: V3, rot?: V3): void {
  b.add(new THREE.BoxGeometry(w, h, d), color, { pos, rot });
}

/** Cilindro com segmentos limitados (ver `ball`). */
export function cyl(b: PartBuilder, rTop: number, rBottom: number, h: number, color: string, pos: V3, rot?: V3, seg = 8): void {
  const d = modelDetail();
  const n = d === 'cinematic' ? Math.min(14, seg + 4) : d === 'ultra' ? Math.min(12, seg + 2) : seg;
  b.add(new THREE.CylinderGeometry(rTop, rBottom, h, n), color, { pos, rot });
}

/** Sólido de revolução em torno do eixo x (ou y, com `upright`): `profile` = [x, raio] de trás para a frente (ogivas, bocais, supressores). */
export function lathe(b: PartBuilder, profile: [number, number][], color: string, pos: V3, seg = 8, upright = false): void {
  const d = modelDetail();
  // poucas faces a mais nos presets altos: o perfil já dá a forma (e são várias por esquadra)
  const n = d === 'cinematic' ? Math.min(12, seg + 3) : d === 'ultra' ? Math.min(10, seg + 1) : seg;
  const g = new THREE.LatheGeometry(
    profile.map(([x, r]) => new THREE.Vector2(r, x)),
    n,
  );
  // o torno gira em torno de y: deita o eixo em +x (ou deixa em pé, para os rojões nas costas)
  if (!upright) g.rotateZ(-Math.PI / 2);
  b.add(g, color, { pos });
}

// ------------------------------------------------------------------ formas lisas (13/12)
//
// O boneco passou de cascos facetados para volumes lisos (tubos de raio variável e elipsoides com sombreamento suave,
// as mesmas ferramentas das estátuas em `sculpt.ts`). O equipamento (placas, bolsas, armas) continua de quinas.

/** Segmentos a mais nos detalhes Ultra e Ultra+ (a forma é a mesma; só fica mais lisa). */
export function more(n: number, ultra: number, cinematic: number): number {
  const d = modelDetail();
  return d === 'cinematic' ? n + cinematic : d === 'ultra' ? n + ultra : n;
}

/**
 * Tubo orgânico pelos pontos `pts` (curva suave), com raio variável (lista de 0 a 1) e seção elíptica: `ell` escala a
 * seção na direção `ref` e na perpendicular. `radial` e `steps` são os do detalhe padrão.
 */
export function tube(b: PartBuilder, pts: V3[], radius: Radius, color: string, radial: number, steps: number, o: { ell?: [number, number]; ref?: V3; caps?: boolean } = {}): void {
  b.add(tubeGeo(pts, radius, { radial: more(radial, 1, 2), steps: more(steps, 0, 1), ...o }), color);
}

/** Elipsoide liso (cabeça, músculo, mão, joelheira). */
export function egg(b: PartBuilder, pos: V3, r: V3, color: string, seg = 8, rot?: V3): void {
  const n = more(seg, 1, 2);
  b.add(new THREE.SphereGeometry(1, n, Math.max(3, Math.round(n * 0.6))), color, { pos, scale: r, rot });
}

/** Placa com as quinas chanfradas (colete, mochila): casco de 24 pontos, faces planas. */
export function slab(b: PartBuilder, w: number, h: number, d: number, color: string, pos: V3, rot?: V3, bevel = 0.3): void {
  // no detalhe padrão o chanfro não aparece na câmera do jogo e custa ~30 triângulos por placa (14/12)
  // no Ultra, só as peças grandes (placas, mochila) ganham chanfro; bolsas e abas ficam de quinas vivas
  const det = modelDetail();
  if (det === 'standard' || (det === 'ultra' && Math.min(w, h, d) < 0.035)) {
    b.add(new THREE.BoxGeometry(d, h, w), color, { pos, rot });
    return;
  }
  const hx = d / 2;
  const hy = h / 2;
  const hz = w / 2;
  const c = Math.min(hx, hy, hz) * bevel * 2;
  const pts: V3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        pts.push([sx * (hx - c), sy * hy, sz * (hz - c)]);
        pts.push([sx * hx, sy * (hy - c), sz * (hz - c)]);
        pts.push([sx * (hx - c), sy * (hy - c), sz * hz]);
      }
  const g = new ConvexGeometry(pts.map(([px, py, pz]) => new THREE.Vector3(px, py, pz)));
  b.add(g, color, { pos, rot });
}

/** Anel elíptico em volta do tronco (cinto, faixa do colete): cilindro aberto de raio 1 escalado. */
export function band(b: PartBuilder, rx: number, h: number, rz: number, y: number, color: string, x = 0): void {
  b.add(new THREE.CylinderGeometry(1, 1, 1, more(11, 2, 4), 1, true), color, { pos: [x, y, 0], scale: [rx, h, rz] });
}

// ------------------------------------------------------------------ superfícies

/** Desvio de aspereza e de metal sobre o material da tropa (base 0,82 / 0,12). */
export const SURFACE = {
  /** tecido de uniforme, nylon do colete e das bolsas */
  fabric: [0.1, -0.09],
  /** malha da balaclava e do gorro (a mais fosca) */
  knit: [0.16, -0.11],
  /** borracha das máscaras, solas e luvas de borracha */
  rubber: [-0.1, -0.1],
  /** couro das botas e luvas */
  leather: [-0.04, -0.08],
  /** casco do capacete, placas rígidas, joelheiras e cotoveleiras */
  rigid: [-0.24, -0.05],
  /** fivelas, filtros, suportes e conectores; ferragens pequenas das armas (seletor, quebra-chamas) */
  metal: [-0.36, 0.34],
  /** metal fosco das armas (caixas, cano, trilhos): menos brilho que as ferragens (13/12) */
  gunmetal: [-0.28, 0.26],
  /** polímero das armas (coronha, carregador): liso, sem metal */
  polymer: [-0.2, -0.08],
  /** empunhadura texturizada: a mais fosca das armas */
  grip: [0.06, -0.1],
  /** lentes das miras: lisas, refletem o ambiente */
  lens: [-0.72, 0.2],
  /** navios (14/12): costado e superestrutura pintados (acetinado, pouco metal aparente) */
  hull: [-0.14, 0.04],
  /** convés antiderrapante e madeira do convés: o mais fosco do navio */
  deck: [0.12, -0.1],
  /** tinta antivegetativa das obras vivas e faixa da linha d'água */
  antifoul: [0.04, -0.08],
  /** edifícios (14/12): concreto aparente (fosco) e aço pintado (acetinado) */
  concrete: [0.08, -0.08],
  painted: [-0.12, 0.02],
  /** aeronaves (14/12): tinta fosca da fuselagem, compósito do radome e das carenagens, metal quente dos bocais e pneus */
  airframe: [0.06, -0.15],
  composite: [0.14, -0.2],
  exhaust: [-0.18, 0.42],
  tire: [0.3, -0.25],
  /** veículos no padrão novo (19/12, tanque-piloto): tinta fosca da blindagem e aço sujo da esteira */
  armor: [0.06, -0.08],
  tread: [0.02, 0.16],
} as const satisfies Record<string, readonly [number, number]>;
export type Surface = keyof typeof SURFACE;

const surfaces = new Map<string, Surface>();

/** Registra a cor como da superfície dada e a devolve (para usar nas constantes de cor). */
export function paint<T extends string>(hex: T, s: Surface): T {
  surfaces.set(hex.toLowerCase(), s);
  return hex;
}

const tmp = new THREE.Color();

/**
 * Acabamento de uma geometria de soldado (camada do corpo): grava `aSurf` pela cor de cada vértice e escurece de leve as
 * faces viradas para baixo (sob o queixo, o colete, a mochila e a sola), o que separa as camadas de roupa sem textura.
 * Uma variação baixa e suave do tom pela posição tira o aspecto de plástico chapado.
 */
export function finishSoldierPart(g: THREE.BufferGeometry, o: FinishOpts = {}): THREE.BufferGeometry {
  // facetado (19/12, soldado-piloto): uma normal por face, as faces pegam a luz cada uma de um jeito (low poly)
  if (o.facet && !g.index && g.getAttribute('position')) g.computeVertexNormals();
  const pos = g.getAttribute('position');
  const col = g.getAttribute('color');
  const nor = g.getAttribute('normal');
  if (!pos || !col || !nor) return g;
  const n = pos.count;
  const out = new Float32Array(n * 2);
  const camo = o.camo ? new Float32Array(n) : null;
  const camoScale = o.camoScale ?? 1;
  const cache = new Map<number, Surface | null>();
  for (let i = 0; i < n; i++) {
    const r = col.getX(i);
    const gg = col.getY(i);
    const bb = col.getZ(i);
    const key = Math.round(r * 4095) * 16777216 + Math.round(gg * 4095) * 4096 + Math.round(bb * 4095);
    let s = cache.get(key);
    if (s === undefined) {
      tmp.setRGB(r, gg, bb);
      s = surfaces.get('#' + tmp.getHexString()) ?? null;
      cache.set(key, s);
    }
    if (s) {
      out[i * 2] = SURFACE[s][0];
      out[i * 2 + 1] = SURFACE[s][1];
    }
    if (camo) {
      tmp.setRGB(r, gg, bb);
      if (o.camo!.has('#' + tmp.getHexString())) camo[i] = camoScale;
    }
    // oclusão: até 22% mais escuro nas faces viradas para baixo; tom com ±3% de variação lenta (só nos tecidos)
    const ny = nor.getY(i);
    let k = 1 - 0.22 * Math.max(0, -ny) * Math.max(0, -ny);
    if (s === 'fabric' || s === 'knit' || s === 'airframe') {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // aeronaves: manchas maiores e mais leves (retoques de tinta entre painéis, sem sujeira)
      k *= s === 'airframe' ? 1 + 0.035 * Math.sin(x * 9 + z * 3) * Math.cos(z * 11 - x * 4) : 1 + 0.03 * Math.sin(x * 41 + y * 23) * Math.cos(z * 37 - y * 17);
    }
    // desgaste das armas (13/12): faces de cima do metal e do polímero um pouco mais claras (quina gasta pelo uso)
    if (s === 'gunmetal' || s === 'polymer') k *= 1 + (s === 'gunmetal' ? 0.12 : 0.07) * Math.max(0, ny) ** 3;
    // navios (14/12): o costado escurece um pouco perto da linha d'água (sujeira do mar), sem mancha
    if (s === 'hull') {
      const y = pos.getY(i);
      k *= 0.9 + 0.1 * Math.min(1, Math.max(0, y / 0.32));
    }
    col.setXYZ(i, r * k, gg * k, bb * k);
  }
  g.setAttribute('aSurf', new THREE.BufferAttribute(out, 2));
  if (camo) g.setAttribute('aCamo', new THREE.BufferAttribute(camo, 1));
  col.needsUpdate = true;
  return g;
}

/**
 * Acabamento do soldado-piloto (19/12): `facet` troca o sombreamento liso por uma normal por face; `camo` lista as cores
 * (em `#rrggbb`) que recebem a estampa de camuflagem (`aCamo`, desenhada pelo `unitPartMaterial`). `camoScale` é o
 * tamanho da estampa (1 = farda; o veículo usa manchas bem maiores), gravado no próprio `aCamo`.
 */
export interface FinishOpts {
  facet?: boolean;
  camo?: Set<string>;
  camoScale?: number;
}

/** O mesmo acabamento para as outras peças com superfícies (navios, 14/12). */
export const finishPart = finishSoldierPart;

// ------------------------------------------------------------------ ajudas de forma

/** Rotação (Euler) que leva o eixo +x para a direção `d` (luva, filtro, peças ao longo do antebraço). */
export function eulerAlongX(d: V3): V3 {
  const v = new THREE.Vector3(...d).normalize();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), v));
  return [e.x, e.y, e.z];
}

/**
 * Anel deitado em volta de algo (dobra do lenço, borda do capuz, faixa): toro de seção baixa escalado em elipse.
 * `rx`/`rz`: raios; `t`: espessura (fração do raio); `tilt`: inclinação para a frente (rad, em torno de z); `roll`: de
 * lado (em torno de x).
 */
export function ring(b: PartBuilder, c: V3, rx: number, rz: number, t: number, color: string, tilt = 0, seg = 12, roll = 0): void {
  const std = modelDetail() === 'standard';
  const g = new THREE.TorusGeometry(1, t, std ? 3 : 4, std ? Math.max(6, seg - 3) : more(seg, 3, 6));
  g.rotateX(Math.PI / 2);
  // o tubo do toro tem raio `t` (fração do raio): a altura acompanha o raio médio para a seção não esticar
  g.scale(rx, (rx + rz) / 2, rz);
  g.rotateX(roll);
  g.rotateZ(tilt);
  b.add(g, color, { pos: c });
}

/**
 * Placa com recorte (colete): o contorno em (z, y) é extrudado em x da face de trás `x0` à da frente `x1`, com a face
 * da frente encolhida por `inset` (chanfro). Convexo: o contorno precisa ser convexo.
 */
export function plate(b: PartBuilder, outline: [number, number][], x0: number, x1: number, inset: number, color: string, tilt = 0, pivot: [number, number] = [0, 0]): void {
  const cz = outline.reduce((s, p) => s + p[0], 0) / outline.length;
  const cy = outline.reduce((s, p) => s + p[1], 0) / outline.length;
  const pts: THREE.Vector3[] = [];
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const put = (x: number, y: number, z: number) => {
    // inclina em torno de z pelo pivô (x, y)
    const dx = x - pivot[0];
    const dy = y - pivot[1];
    pts.push(new THREE.Vector3(pivot[0] + dx * c - dy * s, pivot[1] + dx * s + dy * c, z));
  };
  for (const [z, y] of outline) {
    put(x0, y, z);
    put(x1, cy + (y - cy) * (1 - inset), cz + (z - cz) * (1 - inset));
  }
  b.add(new ConvexGeometry(pts), color);
}
