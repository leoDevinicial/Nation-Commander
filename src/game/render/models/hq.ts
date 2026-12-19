import * as THREE from 'three';
import { C, layers, modelDetail, type ModelLayers, type PartBuilder } from './kit.ts';
import { frustum, line } from './navalKit.ts';
import { box, cyl, finishPart, paint } from './soldierPrims.ts';

/**
 * Centro de Comando (14/12): uma instalação de comando, não um prédio de escritório com antenas. Leitura por camadas:
 *
 * 1. Silhueta: pódio de concreto, duas alas baixas e o bloco central mais alto, com a torre de operações no eixo e o
 *    mastro treliçado atrás dela (o ponto mais alto); um "degrau" de alturas que lê de longe como sede.
 * 2. Estrutura: base inclinada contra explosão em todos os blocos, fachadas com pilastras e faixas de janela recuadas
 *    entre aletas de concreto, cornijas e platibandas.
 * 3. Comando: sala de operações envidraçada com o vidro inclinado para fora, sob uma laje em balanço (lê como sala de
 *    controle), e o pórtico blindado da entrada, com as paredes laterais em cunha e as portas de aço.
 * 4. Comunicações: o mastro com antenas de micro-ondas e o farol, a antena de satélite (gira) sobre a ala direita, o
 *    campo de antenas da ala esquerda.
 * 5. Detalhe: escadaria, bandeiras, postes, balizadores, heliponto, posto de tiro com a peça de defesa e barreiras.
 *
 * Paleta contida (concreto frio, verde-oliva nas peças de aço pintado, metal escuro), a cor da nação em faixas e no
 * brasão. As eras trocam o material (como em todo edifício) e as peças da era se apoiam nos pontos de `HQ_ANCHORS`
 * (radar, painéis, antenas no mastro, faixas de LED), desenhados para elas.
 */

type V3 = [number, number, number];

/** Topo do pódio (o piso do Centro de Comando). */
export const HQ_PODIUM = 0.34;

const P = HQ_PODIUM;
const CON = paint('#9a968c', 'concrete');
const CON_D = paint('#77746c', 'concrete');
const CON_L = paint('#aeaa9f', 'concrete');
const OLIVE = paint('#59603f', 'painted');
const OLIVE_D = paint('#454b31', 'painted');
/** Manta do telhado: cinza escuro, dá contraste à platibanda vista de cima. */
const ROOF = paint('#62635f', 'concrete');
const STEEL = paint('#8d949a', 'metal');
const DARK = paint('#33373c', 'metal');
const WHITE = paint('#e6e8e6', 'painted');
const fine = () => modelDetail() !== 'standard';

/** Medidas dos blocos (x × z): alas, bloco central e torre. */
const LW = { x: -1.9, z: -0.2, w: 1.6, d: 3.2, h: 1.28 };
const RW = { x: 1.9, z: 0.3, w: 1.6, d: 2.2, h: 1.28 };
const CB = { x: 0, z: -0.15, w: 2.3, d: 3.3, h: 2.3 };
const TW = { x: 0, z: -0.35, w: 1.5 };
/** Alturas dos telhados: alas, bloco central e torre. */
const WING_ROOF = P + LW.h + 0.08;
const CENTER_ROOF = P + CB.h + 0.1;
const TOWER_ROOF = 4.1;
const MAST = { x: -0.78, z: -1.45, top: 6.0 };

/**
 * Onde as peças de era de um Centro de Comando se apoiam (referencial do edifício): o radar (pé do mastro), as mesas de
 * painéis, o topo do mastro onde vão as antenas de setor (null = sem antenas), as faixas de LED (centro, comprimento,
 * giro em y) e, opcional, o ponto em que o drone paira (sem ele, acima do centro).
 */
export interface EraAnchors {
  radar: V3;
  solar: V3[];
  mastTop: V3 | null;
  led: [number, number, number, number, number][];
  drone?: V3;
}

/**
 * Pontos das peças de era e dos módulos (referencial do edifício): o radar da Pós-Guerra Fria, os painéis da Era
 * Digital, as antenas da Era Digital no mastro e as faixas de LED do Futuro Próximo.
 */
export const HQ_ANCHORS: EraAnchors & { dish: V3; towerRoof: V3; centerRoof: number; wingRoof: number; mastTop: V3 } = {
  radar: [RW.x + 0.25, WING_ROOF, RW.z - 0.75] as V3,
  solar: [
    [LW.x, WING_ROOF, 0.75],
    [LW.x, WING_ROOF, -0.2],
  ] as V3[],
  mastTop: [MAST.x, MAST.top, MAST.z] as V3,
  dish: [RW.x - 0.05, WING_ROOF, RW.z + 0.45] as V3,
  /** Faixas de LED: centro, comprimento e giro em y (0 = ao longo de x). */
  led: [
    [LW.x, P + LW.h - 0.12, LW.z + LW.d / 2 + 0.012, LW.w, 0],
    [RW.x, P + RW.h - 0.12, RW.z + RW.d / 2 + 0.012, RW.w, 0],
    [LW.x - LW.w / 2 - 0.012, P + LW.h - 0.12, LW.z, LW.d, Math.PI / 2],
    [RW.x + RW.w / 2 + 0.012, P + RW.h - 0.12, RW.z, RW.d, Math.PI / 2],
    [0, CENTER_ROOF + 0.62, TW.z + TW.w / 2 + 0.03, TW.w, 0],
  ] as [number, number, number, number, number][],
  towerRoof: [TW.x, TOWER_ROOF, TW.z] as V3,
  centerRoof: CENTER_ROOF,
  wingRoof: WING_ROOF,
};

/** Bloco com base inclinada contra explosão, paredes, cornija e platibanda. Devolve a altura do telhado. */
function block(b: PartBuilder, x: number, z: number, w: number, d: number, h: number, wall: string, plinth: string = CON_D): number {
  const batter = 0.42;
  frustum(b, x, P, z, w + 0.18, d + 0.18, w, d, batter, plinth);
  b.box(w, h - batter, d, wall, [x, P + batter + (h - batter) / 2, z]);
  b.box(w + 0.12, 0.08, d + 0.12, CON_D, [x, P + h + 0.04, z]);
  b.box(w - 0.02, 0.02, d - 0.02, ROOF, [x, P + h + 0.09, z]);
  // platibanda: quatro muretas finas sobre a cornija
  const t = 0.06;
  const ph = 0.14;
  const y = P + h + 0.08 + ph / 2;
  for (const s of [-1, 1]) {
    box(b, w + 0.12, ph, t, CON, [x, y, z + s * (d / 2 + 0.06 - t / 2)]);
    box(b, t, ph, d, CON, [x + s * (w / 2 + 0.06 - t / 2), y, z]);
  }
  return P + h + 0.08;
}

/**
 * Faixa de janela recuada numa fachada (normal ±x ou ±z): vidro corrido entre aletas de concreto, com peitoril e
 * verga. `n` = normal (+1/−1) e `axis` = eixo da normal.
 */
function ribbon(b: PartBuilder, g: PartBuilder, axis: 'x' | 'z', at: number, n: 1 | -1, from: number, to: number, y: number, h = 0.26, step = 0.34): void {
  const len = to - from;
  const mid = (from + to) / 2;
  const put = (along: number, out: number): V3 => (axis === 'z' ? [along, y, at + n * out] : [at + n * out, y, along]);
  const sz = (lw: number, hh: number, dd: number): [number, number, number] => (axis === 'z' ? [lw, hh, dd] : [dd, hh, lw]);
  // vidro um pouco para dentro da fachada; peitoril e verga salientes fazem a sombra da janela
  const [gw, gh, gd] = sz(len, h, 0.03);
  g.box(gw, gh, gd, '#ffffff', put(mid, -0.01));
  const [sw, , sd] = sz(len + 0.08, 0, 0.12);
  box(b, sw, 0.04, sd, CON_L, [put(mid, 0.04)[0], y - h / 2 - 0.02, put(mid, 0.04)[2]]);
  box(b, sw, 0.05, sd, CON_D, [put(mid, 0.04)[0], y + h / 2 + 0.025, put(mid, 0.04)[2]]);
  // aletas verticais (quebra-sol): ritmo da fachada
  const count = Math.max(1, Math.round(len / step));
  for (let i = 0; i <= count; i++) {
    const p = put(from + (len * i) / count, 0.04);
    const [fw, fh, fd] = sz(0.05, h + 0.05, 0.1);
    box(b, fw, fh, fd, CON_L, p);
  }
}

/** Bandeira da nação num mastro de aço. */
function flag(b: PartBuilder, a: PartBuilder, x: number, z: number, h: number): void {
  cyl(b, 0.025, 0.035, h, STEEL, [x, P + h / 2, z], undefined, 6);
  b.sphere(0.04, STEEL, [x, P + h + 0.02, z], undefined, 6);
  a.box(0.55, 0.32, 0.02, '#ffffff', [x + 0.3, P + h - 0.22, z]);
}

/** Poste de iluminação do pátio: braço curto e luminária voltada para a fachada (acende com as janelas). */
function lightPost(b: PartBuilder, g: PartBuilder, x: number, z: number, dir: number, h = 1.1): void {
  cyl(b, 0.025, 0.035, h, DARK, [x, P + h / 2, z], undefined, 6);
  const dx = Math.sin(dir) * 0.14;
  const dz = Math.cos(dir) * 0.14;
  box(b, 0.04, 0.03, 0.28, DARK, [x + dx, P + h, z + dz], [0, dir, 0]);
  box(b, 0.14, 0.05, 0.09, DARK, [x + dx * 2, P + h - 0.02, z + dz * 2], [0, dir, 0]);
  g.box(0.1, 0.012, 0.07, '#ffffff', [x + dx * 2, P + h - 0.05, z + dz * 2], [0, dir, 0]);
}

/** Barreira de concreto tipo "New Jersey" no chão, comprimento ao longo de x. */
function jersey(b: PartBuilder, x: number, z: number, len = 0.75): void {
  b.side(
    [
      [-0.16, 0],
      [0.16, 0],
      [0.1, 0.1],
      [0.05, 0.42],
      [-0.05, 0.42],
      [-0.1, 0.1],
    ],
    len,
    CON,
    [x, 0.16, z],
    [0, Math.PI / 2, 0],
  );
}

/** Mastro de comunicações treliçado (três pernas afinando, travessas em zigue-zague), antenas e farol. */
function commsMast(b: PartBuilder, x: number, z: number, y0: number, y1: number): void {
  const h = y1 - y0;
  const r0 = 0.2;
  const r1 = 0.06;
  const legs = [0, 1, 2].map((i) => (Math.PI * 2 * i) / 3 + Math.PI / 6);
  const at = (k: number, t: number): V3 => {
    const r = r0 + (r1 - r0) * t;
    return [x + Math.cos(legs[k]!) * r, y0 + h * t, z + Math.sin(legs[k]!) * r];
  };
  for (let k = 0; k < 3; k++) line(b, at(k, 0), at(k, 1), STEEL, 0.018, 4);
  const n = fine() ? 9 : 6;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    for (let k = 0; k < 3; k++) line(b, at(k, t0), at((k + 1) % 3, t1), STEEL, 0.009, 3);
  }
  // sapata no telhado, plataforma de serviço e antenas de micro-ondas (tambores voltados para fora)
  box(b, 0.5, 0.08, 0.5, CON_D, [x, y0 + 0.04, z]);
  cyl(b, 0.2, 0.2, 0.03, DARK, [x, y0 + h * 0.62, z], undefined, 8);
  for (const [ang, t] of [
    [0.4, 0.55],
    [2.4, 0.7],
  ] as const) {
    const r = r0 + (r1 - r0) * t + 0.08;
    cyl(b, 0.11, 0.11, 0.08, WHITE, [x + Math.cos(ang) * r, y0 + h * t, z + Math.sin(ang) * r], [0, -ang, Math.PI / 2], 10);
  }
  cyl(b, 0.012, 0.012, 0.55, STEEL, [x, y1 + 0.27, z], undefined, 4);
  b.sphere(0.05, C.red, [x, y1 + 0.56, z], undefined, 6);
}

/** Peça de defesa num posto de tiro redondo de concreto (o Centro de Comando atira). */
function gunPit(b: PartBuilder, x: number, z: number): void {
  cyl(b, 0.42, 0.46, 0.2, CON_D, [x, P + 0.1, z], undefined, 12);
  cyl(b, 0.3, 0.3, 0.06, DARK, [x, P + 0.23, z], undefined, 10);
  frustum(b, x - 0.02, P + 0.26, z, 0.4, 0.32, 0.3, 0.26, 0.16, OLIVE, -0.02);
  cyl(b, 0.035, 0.045, 0.6, DARK, [x + 0.42, P + 0.36, z], [0, 0, -Math.PI / 2], 6);
}

/** Antena de satélite (parte que gira): pedestal, garfo, prato parabólico aberto e alimentador com as hastes. */
function dishLayers(): ModelLayers {
  const d = layers();
  const b = d.body;
  cyl(b, 0.07, 0.1, 0.28, DARK, [0, 0.14, 0], undefined, 8);
  box(b, 0.22, 0.14, 0.1, DARK, [0, 0.33, 0]);
  const prof: THREE.Vector2[] = [];
  const steps = fine() ? 10 : 6;
  for (let i = 0; i <= steps; i++) {
    const r = (i / steps) * 0.52;
    prof.push(new THREE.Vector2(r, (r * r) / 1.1));
  }
  const dish = new THREE.LatheGeometry(prof, fine() ? 22 : 14);
  // as duas faces do prato (aberto): uma cópia invertida
  const back = dish.clone();
  const idx = back.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const t = idx.getX(i);
    idx.setX(i, idx.getX(i + 1));
    idx.setX(i + 1, t);
  }
  back.computeVertexNormals();
  const tilt: V3 = [-0.75, 0, 0];
  b.add(dish, WHITE, { pos: [0, 0.48, 0], rot: tilt });
  b.add(back, paint('#cfd2d0', 'painted'), { pos: [0, 0.475, 0], rot: tilt });
  // alimentador no foco e três hastes
  const f: V3 = [0, 0.48 + Math.cos(0.75) * 0.3, Math.sin(0.75) * 0.3];
  cyl(b, 0.035, 0.035, 0.08, DARK, f, [0.75, 0, 0], 6);
  for (const ang of [0, 2.1, 4.2]) {
    const rr = 0.46;
    const lx = Math.cos(ang) * rr;
    const lz = Math.sin(ang) * rr;
    // borda do prato girada pela inclinação
    const y = 0.48 + (rr * rr) / 1.1;
    const p: V3 = [lx, 0.48 + (y - 0.48) * Math.cos(-0.75) - lz * Math.sin(-0.75), (y - 0.48) * Math.sin(-0.75) + lz * Math.cos(-0.75)];
    line(b, p, f, STEEL, 0.008, 3);
  }
  const m = d.build();
  finishPart(m.body);
  return m;
}

export function buildHq(): { base: ModelLayers; moving: { layers: ModelLayers; pivot: V3; kind: 'spin' }; height: number } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  // laje do terreno e pódio de concreto com borda chanfrada; escadaria na frente
  b.box(5.9, 0.16, 5.9, CON_D, [0, 0.08, 0]);
  frustum(b, 0, 0.16, -0.05, 5.5, 5.0, 5.36, 4.86, P - 0.16, CON_D);
  for (let i = 0; i < 3; i++) box(b, 1.9 - i * 0.1, 0.06 * (i + 1), 0.16, CON, [0, 0.16 + 0.03 * (i + 1), 2.89 - i * 0.16]);
  // faixa amarela e preta na borda do pódio, na frente (área de segurança da entrada)
  if (fine()) for (let i = 0; i < 10; i++) box(b, 0.18, 0.012, 0.06, i % 2 ? '#2a2a26' : '#c9a53a', [-0.9 + i * 0.2, P + 0.006, 2.36]);

  // ------------------------------------------------------------------ volumes
  block(b, LW.x, LW.z, LW.w, LW.d, LW.h, CON, OLIVE_D);
  block(b, RW.x, RW.z, RW.w, RW.d, RW.h, CON, OLIVE_D);
  const cr = block(b, CB.x, CB.z, CB.w, CB.d, CB.h, CON_L);
  // pilastras da fachada do bloco central (de cima a baixo), marcando os vãos
  const front = CB.z + CB.d / 2;
  for (const x of [-1.1, -0.38, 0.38, 1.1]) b.box(0.13, CB.h - 0.36, 0.1, CON, [x, P + 0.42 + (CB.h - 0.42) / 2, front + 0.05]);

  // ------------------------------------------------------------------ janelas
  const wingY = P + 0.86;
  ribbon(b, g, 'z', LW.z + LW.d / 2, 1, LW.x - LW.w / 2 + 0.14, LW.x + LW.w / 2 - 0.2, wingY);
  ribbon(b, g, 'z', RW.z + RW.d / 2, 1, RW.x - RW.w / 2 + 0.2, RW.x + RW.w / 2 - 0.14, wingY);
  ribbon(b, g, 'x', LW.x - LW.w / 2, -1, LW.z - LW.d / 2 + 0.2, LW.z + LW.d / 2 - 0.2, wingY);
  ribbon(b, g, 'x', RW.x + RW.w / 2, 1, RW.z - RW.d / 2 + 0.2, RW.z + RW.d / 2 - 0.2, wingY);
  ribbon(b, g, 'z', LW.z - LW.d / 2, -1, LW.x - LW.w / 2 + 0.2, LW.x + LW.w / 2 - 0.2, wingY);
  ribbon(b, g, 'z', RW.z - RW.d / 2, -1, RW.x - RW.w / 2 + 0.2, RW.x + RW.w / 2 - 0.2, wingY);
  for (const y of [P + 1.42, P + 1.98]) {
    // fachada: dois vãos de janela de cada lado do vão central, que leva o brasão da nação
    ribbon(b, g, 'z', front, 1, -1.04, -0.45, y);
    ribbon(b, g, 'z', front, 1, 0.45, 1.04, y);
    ribbon(b, g, 'z', CB.z - CB.d / 2, -1, -0.95, 0.95, y);
  }
  for (const s of [-1, 1] as const) ribbon(b, g, 'x', s * (CB.w / 2), s, CB.z - CB.d / 2 + 0.25, CB.z + CB.d / 2 - 0.25, P + 1.98);
  // brasão no vão central: placa na cor da nação com moldura de aço
  box(b, 0.56, 0.62, 0.05, DARK, [0, P + 1.7, front + 0.03]);
  a.box(0.48, 0.54, 0.03, '#ffffff', [0, P + 1.7, front + 0.065]);
  box(b, 0.3, 0.05, 0.02, WHITE, [0, P + 1.78, front + 0.085]);
  box(b, 0.05, 0.26, 0.02, WHITE, [0, P + 1.66, front + 0.085]);

  // ------------------------------------------------------------------ pórtico blindado da entrada
  const pz = front + 0.45;
  for (const s of [-1, 1]) frustum(b, s * 0.78, P, pz, 0.32, 0.92, 0.22, 0.84, 1.0, CON_D);
  frustum(b, 0, P + 1.0, pz + 0.04, 1.96, 1.02, 1.86, 0.94, 0.14, CON_L);
  a.box(1.87, 0.05, 0.015, '#ffffff', [0, P + 1.07, pz + 0.52]);
  box(b, 1.02, 0.86, 0.06, DARK, [0, P + 0.43, front + 0.02]);
  for (const s of [-1, 1]) box(b, 0.44, 0.76, 0.04, OLIVE, [s * 0.235, P + 0.39, front + 0.06]);
  for (const s of [-1, 1]) box(b, 0.04, 0.5, 0.02, OLIVE_D, [s * 0.04, P + 0.39, front + 0.085]);
  g.box(0.9, 0.1, 0.02, '#ffffff', [0, P + 0.82, front + 0.06]);
  for (const s of [-1, 1]) g.box(0.12, 0.02, 0.12, '#ffffff', [s * 0.45, P + 0.99, pz + 0.1]);
  for (const x of [-1.05, 1.05]) cyl(b, 0.05, 0.05, 0.26, C.yellow, [x, P + 0.13, 2.25], undefined, 6);

  // ------------------------------------------------------------------ torre de operações
  const ty = cr;
  frustum(b, TW.x, ty, TW.z, TW.w + 0.06, TW.w + 0.06, TW.w - 0.04, TW.w - 0.04, 0.55, CON_L);
  a.box(TW.w - 0.04, 0.06, 0.02, '#ffffff', [0, ty + 0.46, TW.z + TW.w / 2 - 0.035]);
  box(b, TW.w + 0.04, 0.06, TW.w + 0.04, CON_D, [TW.x, ty + 0.58, TW.z]);
  // sala de operações: vidro inclinado para fora (mais larga em cima) com montantes de aço
  const oy = ty + 0.61;
  const oh = 0.56;
  const w0 = TW.w - 0.06;
  const w1 = TW.w + 0.3;
  frustum(g, TW.x, oy, TW.z, w0, w0, w1, w1, oh, '#ffffff');
  const posts: [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  for (const [sx, sz] of posts) line(b, [TW.x + (sx * w0) / 2, oy, TW.z + (sz * w0) / 2], [TW.x + (sx * w1) / 2, oy + oh, TW.z + (sz * w1) / 2], DARK, 0.022, 4);
  // laje em balanço (viseira) e cobertura da torre
  frustum(b, TW.x, oy + oh, TW.z, w1 + 0.16, w1 + 0.16, w1 + 0.06, w1 + 0.06, 0.12, CON_D);
  b.box(TW.w - 0.1, 0.12, TW.w - 0.1, ROOF, [TW.x, oy + oh + 0.18, TW.z]);
  box(b, 0.34, 0.05, 0.24, DARK, [TW.x + 0.3, TOWER_ROOF + 0.02, TW.z + 0.3]);

  // ------------------------------------------------------------------ comunicações e cobertura
  commsMast(b, MAST.x, MAST.z, cr, MAST.top);
  // casa de máquinas com grade de aletas (equipamento de ar fechado, não solto no telhado) e saída da escada
  frustum(b, 0.62, cr, 0.95, 0.74, 0.58, 0.7, 0.54, 0.34, OLIVE);
  for (let i = 0; i < 5; i++) box(b, 0.62, 0.025, 0.02, OLIVE_D, [0.62, cr + 0.07 + i * 0.055, 1.235]);
  cyl(b, 0.12, 0.12, 0.03, DARK, [0.62, cr + 0.355, 0.95], undefined, 10);
  frustum(b, -0.62, cr, 0.95, 0.5, 0.5, 0.48, 0.48, 0.4, CON);
  box(b, 0.22, 0.32, 0.03, OLIVE, [-0.62, cr + 0.16, 1.21]);
  // ala direita: base de concreto da antena de satélite; ala esquerda: campo de antenas de rádio
  box(b, 0.62, 0.06, 0.62, CON_D, [HQ_ANCHORS.dish[0], WING_ROOF + 0.03, HQ_ANCHORS.dish[2]]);
  for (const [x, z, h] of [
    [-2.35, -1.35, 0.9],
    [-1.9, -1.45, 1.2],
    [-1.45, -1.35, 0.75],
  ] as const) {
    box(b, 0.1, 0.05, 0.1, DARK, [x, WING_ROOF + 0.025, z]);
    cyl(b, 0.01, 0.014, h, STEEL, [x, WING_ROOF + h / 2, z], undefined, 4);
  }
  line(b, [-2.35, WING_ROOF + 0.85, -1.35], [-1.45, WING_ROOF + 0.7, -1.35], DARK, 0.005);
  // faixas da nação nas platibandas das alas (rente à cornija)
  for (const w of [LW, RW]) a.box(w.w + 0.12, 0.05, 0.015, '#ffffff', [w.x, P + w.h + 0.04, w.z + w.d / 2 + 0.065]);
  // calhas de descida nos cantos das alas
  for (const [x, z] of [
    [LW.x - LW.w / 2 + 0.05, LW.z + LW.d / 2 + 0.03],
    [RW.x + RW.w / 2 - 0.05, RW.z + RW.d / 2 + 0.03],
  ] as const)
    cyl(b, 0.025, 0.025, LW.h - 0.4, DARK, [x, P + 0.42 + (LW.h - 0.4) / 2, z], undefined, 5);

  // ------------------------------------------------------------------ pátio
  flag(b, a, -1.45, 2.05, 2.3);
  flag(b, a, 1.45, 2.05, 2.3);
  lightPost(b, g, -2.5, 2.2, Math.PI);
  lightPost(b, g, 2.5, 2.2, Math.PI);
  lightPost(b, g, -2.5, -2.25, 0);
  // heliponto atrás da ala direita: círculo, "H" e luzes de borda
  const hx = 1.85;
  const hz = -1.75;
  cyl(b, 0.66, 0.66, 0.03, paint('#4a4d50', 'concrete'), [hx, P + 0.015, hz], undefined, 18);
  b.add(new THREE.RingGeometry(0.52, 0.58, 20), WHITE, { pos: [hx, P + 0.032, hz], rot: [-Math.PI / 2, 0, 0] });
  for (const dx of [-0.16, 0.16]) box(b, 0.07, 0.012, 0.44, WHITE, [hx + dx, P + 0.036, hz]);
  box(b, 0.26, 0.012, 0.07, WHITE, [hx, P + 0.036, hz]);
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2;
    g.box(0.04, 0.03, 0.04, '#ffffff', [hx + Math.cos(t) * 0.62, P + 0.03, hz + Math.sin(t) * 0.62]);
  }
  gunPit(b, -2.2, -2.2);
  // barreiras na frente, deixando a passagem da estrada
  for (const x of [1.35, 2.2, -1.35, -2.2]) jersey(b, x, 2.82);

  const base = l.build();
  finishPart(base.body);
  return { base, moving: { layers: dishLayers(), pivot: HQ_ANCHORS.dish, kind: 'spin' }, height: 6 };
}
