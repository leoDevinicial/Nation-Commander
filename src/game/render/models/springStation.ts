import * as THREE from 'three';
import { PartBuilder } from './kit.ts';
import { GULF } from './desertStyle.ts';

/**
 * Fonte Central (2.1.0, `docs/FONTE_CENTRAL.md`): a estação de tratamento e bombeamento de água no centro do mapa
 * Deserto. Desenho próprio, low poly, pela planta das estações reais do deserto (cerca de 80%): planta retangular
 * murada, ruas internas em grade, uma fileira de decantadores circulares (a ponte raspadora gira), dois blocos de
 * filtros em grade, galpões brancos baixos, gramados em quadradinhos e um canteiro de cultivo. Do estudo de arte
 * (cerca de 20%): faixas de plantação em volta do muro, detalhes azuis nos telhados, a subestação com as torres e as
 * tamareiras na entrada. Sem lago, rio nem canal: a água só aparece dentro dos tanques.
 *
 * Medidas em unidades de mundo, com a origem no centro do bloco e o chão em y = 0; o bloco tem 8 células (16
 * unidades) e o muro fica dentro dele. Peças separadas para o que muda com o estado (`SpringRuntime`): a água dos
 * tanques, o verde (gramado e plantio), a ponte de cada decantador (gira), as comportas dos filtros (descem na
 * manutenção), os andaimes e as luzes de aviso (só na manutenção), e a cor do dono (bandeira e faixas).
 */

/** Meio lado do muro (unidades de mundo). */
export const SPRING_WALL = 7.7;
/** Até onde vai o desenho do chão (faixas de plantio e calçada), em células além do círculo do bloco. */
export const SPRING_GROUND_CELLS = 3.6;

const SAND_PAD = '#cdbf9f';
const WALL = '#ddd2b8';
const WALL_CAP = '#c7baa0';
const CONCRETE = '#c9c2b2';
const CONCRETE_D = '#a39c8d';
const ASPHALT = '#57565a';
const WHITE = '#e9e7e1';
const BLUE = '#3f74a8';
const BLUE_D = '#2d5680';
const STEEL = '#8e959b';
const DARK = '#3a3d41';
const GRAVEL = '#a29b8e';
const GREEN = '#6f9443';
const GREEN_D = '#5b7d37';
const OCHRE = '#b9a25a';
const SOIL = '#7a6142';

type V3 = [number, number, number];

/** Decantador: centro em planta (x, z) e raio do tanque. */
export interface Clarifier {
  x: number;
  z: number;
  r: number;
}

export interface SpringStationModel {
  /** Corpo (cores de vértice). */
  body: THREE.BufferGeometry;
  /** Peças na cor do dono (bandeira, faixas). */
  accent: THREE.BufferGeometry;
  /** Janelas. */
  glass: THREE.BufferGeometry;
  /** Superfície da água dos tanques (y = 0 no nível cheio; a manutenção baixa). */
  water: THREE.BufferGeometry;
  /** Gramados e plantio (cores de vértice; o material amarela na manutenção). */
  green: THREE.BufferGeometry;
  /** Ponte raspadora de um decantador, centrada na origem (gira em y). */
  bridge: THREE.BufferGeometry;
  clarifiers: Clarifier[];
  /** Altura da água cheia nos tanques. */
  waterY: number;
  /** Comportas dos filtros (descem `gateDrop` na manutenção). */
  gates: THREE.BufferGeometry;
  gateDrop: number;
  /** Andaimes (só na manutenção). */
  scaffold: THREE.BufferGeometry;
  /** Luzes de aviso (giroflex âmbar, piscam na manutenção). */
  beacons: V3[];
  /** Pano da bandeira (camada da cor do dono, ondula pelo `SpringRuntime`): canto do mastro e tamanho. */
  flag: { at: V3; w: number; h: number };
}

/** Caixa com a base em y0. */
function slab(b: PartBuilder, x: number, z: number, w: number, d: number, y0: number, h: number, color: string): void {
  b.box(w, h, d, color, [x, y0 + h / 2, z]);
}

/** Galpão branco baixo com faixa azul no beiral e lanternim azul no telhado (o detalhe dos telhados). */
function shed(L: { body: PartBuilder; glass: PartBuilder }, x: number, z: number, w: number, d: number, h: number): void {
  const b = L.body;
  slab(b, x, z, w + 0.12, d + 0.12, 0, 0.08, CONCRETE_D);
  slab(b, x, z, w, d, 0.08, h, WHITE);
  // beiral azul e telhado de chapa clara levemente inclinado (duas águas baixas)
  slab(b, x, z, w + 0.1, d + 0.1, 0.08 + h, 0.06, BLUE);
  b.gable(w + 0.06, d + 0.06, 0.22, '#d9dcdf', [x, 0.14 + h, z]);
  // lanternim azul na cumeeira
  slab(b, x, z, w * 0.7, 0.18, 0.3 + h, 0.1, BLUE_D);
  // portões de enrolar na face da rua e janelas em fita nas laterais
  const doors = Math.max(1, Math.round(w / 1.4));
  for (let i = 0; i < doors; i++) {
    const dx = x - w / 2 + (w / doors) * (i + 0.5);
    b.box(0.5, h * 0.62, 0.03, '#b7bcc0', [dx, 0.08 + h * 0.31, z + d / 2 + 0.015]);
  }
  L.glass.box(w * 0.82, 0.12, 0.025, '#000', [x, 0.08 + h * 0.74, z - d / 2 - 0.012]);
}

/** Torre treliçada da subestação (quatro pernas afinando e travessas). */
function lattice(b: PartBuilder, x: number, z: number, h: number): void {
  const base = 0.34;
  const top = 0.1;
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const x0 = x + sx * base;
    const z0 = z + sz * base;
    const x1 = x + sx * top;
    const z1 = z + sz * top;
    const len = Math.hypot(x1 - x0, h, z1 - z0);
    const leg = new THREE.CylinderGeometry(0.025, 0.03, len, 4);
    const dir = new THREE.Vector3(x1 - x0, h, z1 - z0).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const e = new THREE.Euler().setFromQuaternion(q);
    b.add(leg, STEEL, { pos: [(x0 + x1) / 2, h / 2, (z0 + z1) / 2], rot: [e.x, e.y, e.z] });
  }
  for (let k = 1; k <= 3; k++) {
    const t = k / 4;
    const y = h * t;
    const s = base + (top - base) * t;
    b.box(s * 2, 0.03, 0.03, STEEL, [x, y, z - s]);
    b.box(s * 2, 0.03, 0.03, STEEL, [x, y, z + s]);
    b.box(0.03, 0.03, s * 2, STEEL, [x - s, y, z]);
    b.box(0.03, 0.03, s * 2, STEEL, [x + s, y, z]);
  }
  // braços dos cabos e isoladores
  b.box(1.1, 0.05, 0.06, STEEL, [x, h * 0.86, z]);
  b.box(0.75, 0.05, 0.06, STEEL, [x, h * 0.68, z]);
  for (const dx of [-0.5, 0.5, -0.33, 0.33]) b.cyl(0.03, 0.03, 0.14, '#a9733f', [x + dx, (Math.abs(dx) > 0.4 ? h * 0.86 : h * 0.68) - 0.08, z], undefined, 5);
}

/** Tamareira da entrada (mesma silhueta das do mapa, um pouco maior). */
function palm(b: PartBuilder, x: number, z: number, h: number): void {
  b.cyl(0.07, 0.1, h * 0.55, GULF.palmTrunk, [x, h * 0.275, z], undefined, 6);
  b.cyl(0.06, 0.075, h * 0.47, GULF.palmTrunk, [x + 0.03, h * 0.75, z], [0, 0, -0.05], 6);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = new THREE.BoxGeometry(0.16, 0.03, 0.95);
    leaf.translate(0, 0, 0.47);
    leaf.rotateX(0.5);
    leaf.rotateY(a);
    b.add(leaf, i % 2 ? GULF.palmLeaf : '#6b8a43', { pos: [x + 0.03, h * 0.98, z] });
  }
  b.sphere(0.12, '#8a5a2a', [x + 0.03, h * 0.93, z], [1, 0.8, 1], 6);
}

/** Andaime de tubos em volta de uma caixa (planta x0..x1, z0..z1) até a altura h. */
function scaffoldAround(b: PartBuilder, x0: number, x1: number, z0: number, z1: number, h: number): void {
  const Y = '#d2a23a';
  const G = '#9aa0a4';
  const posts: [number, number][] = [];
  const nx = Math.max(2, Math.round((x1 - x0) / 1.3));
  const nz = Math.max(1, Math.round((z1 - z0) / 1.3));
  for (let i = 0; i <= nx; i++) posts.push([x0 + ((x1 - x0) * i) / nx, z0], [x0 + ((x1 - x0) * i) / nx, z1]);
  for (let i = 1; i < nz; i++) posts.push([x0, z0 + ((z1 - z0) * i) / nz], [x1, z0 + ((z1 - z0) * i) / nz]);
  for (const [x, z] of posts) b.box(0.035, h, 0.035, G, [x, h / 2, z]);
  for (let k = 1; k <= 2; k++) {
    const y = (h * k) / 2.2;
    b.box(x1 - x0, 0.03, 0.03, G, [(x0 + x1) / 2, y, z0]);
    b.box(x1 - x0, 0.03, 0.03, G, [(x0 + x1) / 2, y, z1]);
    b.box(0.03, 0.03, z1 - z0, G, [x0, y, (z0 + z1) / 2]);
    b.box(0.03, 0.03, z1 - z0, G, [x1, y, (z0 + z1) / 2]);
    // pranchas e guarda-corpo amarelos
    b.box(x1 - x0, 0.025, 0.24, Y, [(x0 + x1) / 2, y + 0.02, z1 - 0.12]);
  }
  // diagonais nas faces compridas
  const diag = Math.atan2(h * 0.9, (x1 - x0) / nx);
  for (let i = 0; i < nx; i += 2) {
    const cx = x0 + ((x1 - x0) * (i + 0.5)) / nx;
    const len = Math.hypot(h * 0.9, (x1 - x0) / nx);
    b.box(len, 0.025, 0.025, G, [cx, h * 0.47, z1], [0, 0, diag]);
  }
}

/** Monta a estação. Determinístico (sem sorteio). */
export function springStation(): SpringStationModel {
  const body = new PartBuilder();
  const accent = new PartBuilder();
  const glass = new PartBuilder();
  const water = new PartBuilder();
  const green = new PartBuilder();
  const gates = new PartBuilder();
  const scaffold = new PartBuilder();
  const L = { body, glass };
  const W = SPRING_WALL;

  // --- chão: base de concreto areado (cobre a ondulação do terreno com uma saia), ruas internas e calçadas
  body.box(2 * W + 0.4, 0.7, 2 * W + 0.4, SAND_PAD, [0, -0.33, 0]);
  // anel de rua junto ao muro e o eixo norte-sul (entrada ao sul) e a rua leste-oeste entre filtros e galpões
  const road = (x: number, z: number, w: number, d: number) => body.box(w, 0.02, d, ASPHALT, [x, 0.03, z]);
  road(0, -W + 0.55, 2 * W - 0.6, 0.55);
  road(0, W - 0.55, 2 * W - 0.6, 0.55);
  road(-W + 0.55, 0, 0.55, 2 * W - 0.6);
  road(W - 0.55, 0, 0.55, 2 * W - 0.6);
  road(0, 1.5, 2 * W - 1.2, 0.75);
  road(0, 4.25, 0.85, 5.4);
  road(0, -1.0, 0.7, 3.6);
  // faixa central tracejada no eixo da entrada
  for (let z = 2.3; z < 6.8; z += 0.7) body.box(0.06, 0.012, 0.32, '#e8e2c8', [0, 0.045, z]);

  // --- muro com coroamento e pilastras; portão ao sul
  const gate = 1.1;
  const wallH = 0.42;
  const wallRun = (x: number, z: number, w: number, d: number) => {
    body.box(w, wallH, d, WALL, [x, wallH / 2, z]);
    body.box(w + 0.04, 0.05, d + 0.04, WALL_CAP, [x, wallH + 0.025, z]);
  };
  wallRun(0, -W, 2 * W, 0.16);
  wallRun(-W, 0, 0.16, 2 * W);
  wallRun(W, 0, 0.16, 2 * W);
  wallRun(-(W + gate) / 2, W, W - gate, 0.16);
  wallRun((W + gate) / 2, W, W - gate, 0.16);
  for (let t = -W; t <= W + 0.01; t += W / 2)
    for (const [x, z] of [
      [t, -W],
      [-W, t],
      [W, t],
      ...(Math.abs(t) > gate ? [[t, W]] : []),
    ] as [number, number][])
      body.box(0.24, wallH + 0.1, 0.24, WALL_CAP, [x, (wallH + 0.1) / 2, z]);
  // portaria: dois pilares com a faixa na cor do dono e a cancela
  for (const s of [-1, 1]) {
    body.box(0.4, 0.95, 0.4, WALL, [s * (gate + 0.15), 0.475, W]);
    accent.box(0.42, 0.12, 0.42, '#fff', [s * (gate + 0.15), 0.8, W]);
  }
  body.box(2 * gate - 0.1, 0.05, 0.05, '#c9302c', [0.05, 0.55, W + 0.05]);
  // guarita
  body.box(0.9, 0.6, 0.7, WHITE, [gate + 0.75, 0.3, W - 0.6]);
  body.box(1.0, 0.06, 0.8, BLUE, [gate + 0.75, 0.63, W - 0.6]);
  glass.box(0.6, 0.18, 0.02, '#000', [gate + 0.75, 0.42, W - 0.24]);

  // --- decantadores circulares: a fileira ao norte (a marca da estação vista de cima)
  const clarifiers: Clarifier[] = [];
  const waterY = 0.38;
  for (const x of [-5.15, -1.72, 1.72, 5.15]) {
    const z = -4.75;
    const r = 1.45;
    clarifiers.push({ x, z, r });
    // tanque oco: parede em anel (perfil girado: face de dentro, coroamento e face de fora inclinada) e o fundo
    body.add(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(r + 0.22, 0),
          new THREE.Vector2(r + 0.16, 0.48),
          new THREE.Vector2(r, 0.48),
          new THREE.Vector2(r, 0.26),
        ],
        16,
      ),
      CONCRETE,
      { pos: [x, 0, z] },
    );
    body.add(new THREE.CircleGeometry(r, 16).rotateX(-Math.PI / 2), CONCRETE_D, { pos: [x, 0.26, z] });
    body.cyl(0.16, 0.2, 0.62, CONCRETE_D, [x, 0.31, z], undefined, 8);
    water.add(new THREE.CircleGeometry(r, 16).rotateX(-Math.PI / 2), '#fff', { pos: [x, 0, z] });
    // tubulação até o bloco de filtros
    body.cyl(0.08, 0.08, 1.4, BLUE, [x, 0.18, z + r + 0.6], [Math.PI / 2, 0, 0], 6);
  }
  // ponte raspadora: viga com passarela, guarda-corpo e o carro na ponta (gira em volta da coluna)
  const bridgeB = new PartBuilder();
  const br = 1.45;
  bridgeB.box(br * 2 + 0.1, 0.07, 0.2, STEEL, [0, 0.6, 0]);
  bridgeB.box(br * 2 + 0.1, 0.03, 0.02, '#d8d6cf', [0, 0.74, 0.09]);
  for (const s of [-1, 1]) {
    bridgeB.box(0.22, 0.2, 0.3, '#d8d6cf', [s * (br + 0.05), 0.58, 0]);
    bridgeB.box(0.04, 0.32, 0.04, STEEL, [s * br * 0.5, 0.45, 0.09]);
  }
  bridgeB.box(0.36, 0.16, 0.36, BLUE, [0, 0.72, 0]);

  // --- blocos de filtros em grade (oeste e leste), com as comportas azuis
  const filterBlock = (cx: number) => {
    const w = 5.6;
    const d = 3.3;
    const z = -0.95;
    // bacia oca: fundo, paredes em volta e a água das células por cima do fundo
    body.box(w, 0.26, d, CONCRETE_D, [cx, 0.13, z]);
    body.box(w, 0.52, 0.12, CONCRETE, [cx, 0.26, z - d / 2 + 0.06]);
    body.box(w, 0.52, 0.12, CONCRETE, [cx, 0.26, z + d / 2 - 0.06]);
    body.box(0.12, 0.52, d, CONCRETE, [cx - w / 2 + 0.06, 0.26, z]);
    body.box(0.12, 0.52, d, CONCRETE, [cx + w / 2 - 0.06, 0.26, z]);
    // galeria de tubos no meio (passarela coberta)
    body.box(w, 0.14, 0.42, CONCRETE_D, [cx, 0.57, z]);
    body.box(w, 0.05, 0.5, BLUE, [cx, 0.66, z]);
    const cols = 4;
    for (const side of [-1, 1])
      for (let i = 0; i < cols; i++) {
        const cw = (w - 0.3) / cols;
        const x = cx - w / 2 + 0.15 + cw * (i + 0.5);
        const zz = z + side * (d / 4 + 0.08);
        water.add(new THREE.PlaneGeometry(cw, d / 2 - 0.3).rotateX(-Math.PI / 2), '#fff', { pos: [x, 0, zz] });
        // muretas entre as células
        if (i > 0) body.box(0.08, 0.5, d / 2 - 0.3, CONCRETE, [x - cw / 2, 0.25, zz]);
        // comporta: chapa azul na cabeceira de cada célula (desce na manutenção)
        gates.box(cw * 0.5, 0.36, 0.06, BLUE_D, [x, 0.62, zz + side * (d / 4 - 0.14)]);
      }
  };
  filterBlock(-3.75);
  filterBlock(3.75);
  const gateDrop = 0.3;

  // --- galpões brancos (sudoeste): casa de bombas e o galpão de químicos, com a tubulação até os filtros
  shed(L, -4.6, 3.05, 4.0, 1.5, 0.95);
  shed(L, -4.6, 5.05, 4.0, 1.25, 0.75);
  for (const dx of [-5.6, -4.6, -3.6]) {
    body.cyl(0.09, 0.09, 1.0, BLUE, [dx, 0.2, 2.0], [Math.PI / 2, 0, 0], 6);
    body.box(0.24, 0.24, 0.24, DARK, [dx, 0.12, 2.35]);
  }
  // canteiro de cultivo (sudoeste, junto ao muro): leiras de terra com mudas
  body.box(5.6, 0.04, 1.0, SOIL, [-4.0, 0.04, 6.45]);
  for (let i = 0; i < 9; i++) green.box(0.38, 0.09, 0.86, i % 3 === 0 ? GREEN_D : GREEN, [-6.4 + i * 0.6, 0.1, 6.45]);

  // --- prédio da administração (sudeste) com a faixa e a janela em fita; gramados em quadradinhos ao lado
  slab(body, 2.55, 5.4, 2.4, 1.45, 0, 1.05, WHITE);
  slab(body, 2.55, 5.4, 2.5, 1.55, 1.05, 0.08, BLUE);
  accent.box(2.42, 0.12, 0.02, '#fff', [2.55, 0.86, 6.135]);
  glass.box(2.0, 0.24, 0.02, '#000', [2.55, 0.55, 6.14]);
  glass.box(0.02, 0.24, 1.1, '#000', [1.34, 0.55, 5.4]);
  body.box(0.5, 0.5, 0.05, '#7e868c', [2.0, 0.25, 6.14]);
  for (let i = 0; i < 3; i++)
    for (let k = 0; k < 2; k++) {
      const x = 1.35 + i * 1.12;
      const z = 2.65 + k * 1.12;
      body.box(1.04, 0.03, 1.04, '#d6ccb4', [x, 0.03, z]);
      green.box(0.9, 0.06, 0.9, (i + k) % 2 ? GREEN : GREEN_D, [x, 0.06, z]);
    }

  // --- subestação (canto sudeste): pátio de brita cercado, transformadores e as duas torres
  const sx = 5.5;
  const sz = 4.6;
  body.box(2.3, 0.04, 2.0, GRAVEL, [sx, 0.04, sz]);
  for (let i = 0; i <= 3; i++) {
    const t = -1.0 + (2.0 * i) / 3;
    body.box(0.03, 0.4, 0.03, STEEL, [sx - 1.15, 0.2, sz + t]);
    body.box(0.03, 0.4, 0.03, STEEL, [sx + 1.15, 0.2, sz + t]);
  }
  body.box(0.02, 0.32, 2.0, '#9aa3a8', [sx - 1.15, 0.22, sz]);
  body.box(0.02, 0.32, 2.0, '#9aa3a8', [sx + 1.15, 0.22, sz]);
  for (const dz of [-0.55, 0.15]) {
    body.box(0.6, 0.5, 0.42, '#6d7378', [sx - 0.45, 0.29, sz + dz]);
    body.box(0.06, 0.4, 0.5, DARK, [sx - 0.78, 0.26, sz + dz]); // radiador
    for (const ix of [-0.18, 0, 0.18]) body.cyl(0.04, 0.05, 0.22, '#a9733f', [sx - 0.45 + ix, 0.65, sz + dz], undefined, 5);
  }
  lattice(body, sx + 0.55, sz - 0.6, 3.0);
  lattice(body, sx + 0.55, sz + 0.65, 2.6);
  // linha: cabos da torre até a casa de bombas (três fios)
  for (const dy of [-0.18, 0, 0.18]) {
    const a: V3 = [sx + 0.55, 3.0 * 0.86 + dy * 0.2, sz - 0.6];
    const b: V3 = [-2.6, 1.1, 3.05];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.15, (a[2] + b[2]) / 2 + dy];
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    const e = new THREE.Euler().setFromQuaternion(q);
    body.add(new THREE.BoxGeometry(len, 0.012, 0.012), '#2f3236', { pos: mid, rot: [e.x, e.y, e.z] });
  }

  // --- mastro da bandeira na entrada (a bandeira do dono) e as tamareiras
  body.cyl(0.035, 0.05, 3.2, '#c8ccd0', [-1.55, 1.6, W - 0.7], undefined, 6);
  body.sphere(0.07, '#d8b45a', [-1.55, 3.24, W - 0.7], undefined, 6);
  body.cyl(0.25, 0.3, 0.1, CONCRETE_D, [-1.55, 0.05, W - 0.7], undefined, 8);
  const flag = { at: [-1.53, 3.12, W - 0.7] as V3, w: 1.05, h: 0.64 };
  for (const [x, z, h] of [
    [-2.3, W + 0.85, 2.1],
    [2.3, W + 0.85, 2.3],
    [3.5, W + 0.95, 1.85],
  ] as V3[])
    palm(body, x, z, h);

  // --- faixas de plantação em volta do muro (verde e palha alternados), calçada na frente do portão
  const ring0 = W + 0.25;
  const ring1 = W + 2.6;
  const n = 5;
  const sw = (ring1 - ring0) / n;
  for (let i = 0; i < n; i++) {
    const a = ring0 + sw * (i + 0.5);
    const col = i % 2 ? OCHRE : i === 2 ? GREEN_D : GREEN;
    const lenFull = 2 * (ring0 + sw * i) + sw * 2;
    // norte, leste, oeste inteiras; sul interrompida na entrada
    green.box(lenFull, 0.05, sw * 0.86, col, [0, 0.03, -a]);
    green.box(sw * 0.86, 0.05, lenFull - sw * 2, col, [-a, 0.03, 0]);
    green.box(sw * 0.86, 0.05, lenFull - sw * 2, col, [a, 0.03, 0]);
    const half = (lenFull - 5.2) / 2;
    green.box(half, 0.05, sw * 0.86, col, [-(2.6 + half / 2), 0.03, a]);
    green.box(half, 0.05, sw * 0.86, col, [2.6 + half / 2, 0.03, a]);
  }
  body.box(5.0, 0.05, ring1 - ring0 + 0.2, '#cfc5ad', [0, 0.02, (ring0 + ring1) / 2]);
  // base das faixas (terra lavrada) para não deixar a areia do mapa aparecer entre elas
  body.box(2 * ring1, 0.04, 2 * ring1, '#9a8461', [0, -0.03, 0]);

  // --- andaimes (manutenção): casa de bombas, um decantador e um bloco de filtros
  scaffoldAround(scaffold, -6.75, -2.45, 2.15, 3.95, 1.35);
  scaffoldAround(scaffold, 3.6, 6.7, -6.35, -3.15, 0.95);
  scaffoldAround(scaffold, -6.6, -0.9, -2.7, 0.8, 0.9);
  // cavaletes e fita de isolamento na entrada
  for (const s of [-1, 1]) scaffold.box(0.5, 0.35, 0.06, '#d8a531', [s * 0.45, 0.18, W + 0.45]);

  const beacons: V3[] = [
    [-4.6, 1.45, 3.05],
    [2.55, 1.3, 5.4],
    [gate + 0.75, 0.75, W - 0.6],
    [-5.15, 0.85, -4.75],
    [5.15, 0.85, -4.75],
  ];

  return {
    body: body.build(),
    accent: accent.build(),
    glass: glass.build(),
    water: water.build(),
    green: green.build(),
    bridge: bridgeB.build(),
    clarifiers,
    waterY,
    gates: gates.build(),
    gateDrop,
    scaffold: scaffold.build(),
    beacons,
    flag,
  };
}
