import * as THREE from 'three';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import type { V3 } from './soldierPrims.ts';
import {
  ALONG_X,
  ALONG_Z,
  AMBER,
  antenna,
  ARMOR,
  ARMOR_DK,
  box,
  CANVAS,
  convex,
  crate,
  cyl,
  finishLayers,
  fine,
  GUN,
  headlight,
  JERRY,
  lathe,
  mirrored,
  RUBBER,
  STEEL,
  tire,
  VOID,
  WOOD,
  type PilotVehicle,
} from './vehicleKit.ts';
import { armoredCab, chassis, fender, wheelsAt } from './pilotTrucks.ts';

/**
 * Obuseiro Rebocado (19/12, `docs/OBUSEIRO_REBOCADO.md`): a peça e o caminhão que a puxa, no padrão novo dos veículos
 * (`vehicleKit.ts`: chapas facetadas, camuflagem, pneus com garras). Duas peças de desenho próprio, com a forma e a
 * proporção de referências reais e nenhuma insígnia:
 * - a clássica (eras 1–2): obuseiro de 122 mm de três pernas, rebocado pela boca (o olhal fica sob o freio de boca), com
 *   as pernas dobradas sob o cano na marcha; montada, o macaco central ergue as rodas, as pernas abrem a 120° e a parte
 *   de cima gira 360°;
 * - a leve moderna (eras 3–4): obuseiro de 155 mm em liga leve, baixo e largo, rebocado pela ponta das pernas com o cano
 *   virado por cima delas; montada, as rodas sobem, as duas pernas abrem, os estabilizadores da frente descem e o cano
 *   tem um setor de tiro à frente da carreta.
 *
 * A peça é dividida nas partes que se movem (`TowedGun`): base, rodas, pernas (dobradiça), parte de cima (giro), berço
 * (elevação) e cano (recuo). Referencial da peça: origem no chão sob o pivô do giro, +x = para onde atira montada.
 */
export interface TowedGun {
  /** Carreta de baixo (fixa no referencial da peça). */
  base: ModelLayers;
  /** Sapata do macaco central (clássica): desce até o chão montada e sobe `footTravel` na marcha. */
  foot: { layers: ModelLayers; travel: number } | null;
  /** Rodas (pneus do kit, `tires` = lado -z e +z), com o eixo em `axle`; montada, o eixo sobe `raise`, ou as rodas saem e ficam deitadas em ±z (`aside`: x, z). */
  wheels: { axle: V3; r: number; w: number; z: number; raise: number; tires: [THREE.BufferGeometry, THREE.BufferGeometry]; aside?: [number, number]; /** Roda de tinta e madeira próprias (época): sem a lama da rodagem, que clareava os raios. */ painted?: boolean };
  /** Quanto a carreta anda acima da pose montada (a peça sem rodas próprias desce ao chão para atirar). */
  lift?: number;
  /** Pernas: dobradiça, rumo (em torno do vertical) e inclinação montada e na marcha; a geometria aponta para -x. `stow`: recolhe na direção da carreta (-x) ao montar. */
  trails: { layers: ModelLayers; hinge: V3; fired: [number, number]; travel: [number, number]; stow?: number }[];
  /** Parte de cima: gira em torno do vertical no `pivot`; `travel` é o giro na marcha. */
  upper: { layers: ModelLayers; pivot: V3; travel: number };
  /** Berço: eleva no munhão (`pivot`, referencial da parte de cima); elevação montada e na marcha. */
  cradle: { layers: ModelLayers; pivot: V3; fired: number; travel: number };
  /** Cano: recua `recoil` ao longo de -x no referencial do berço; `muzzle` é a boca. */
  barrel: { layers: ModelLayers; muzzle: V3; recoil: number };
  /** Rumo da carreta na marcha em relação ao do caminhão (0: atira para a frente; π: as pernas vão para o caminhão). */
  travelYaw: number;
  /** Olhal de reboque no referencial da peça, com tudo na pose de marcha. */
  hitch: V3;
  /** Impulso do coice na carreta, no lugar do da variante. */
  jolt?: number;
  /** Setor de tiro da parte de cima em volta da carreta (π = gira inteira). */
  arc: number;
  /** Alvo além do setor: a guarnição gira a carreta inteira até ele (peça de pernas abertas que a simulação deixa atirar em volta). */
  shift?: boolean;
  /**
   * Postos da guarnição montada, no referencial da parte de cima (acompanham o giro): x, z e o rumo para onde olham.
   * Pela ordem em que saem quando a peça perde gente (o chefe da peça fica por último).
   */
  stations: [number, number, number][];
  /** Caixas de munição no chão, montada (referencial da peça). */
  ammo: ModelLayers;
}

/** Caminhão trator (o casco da tropa): o veículo e o gancho de reboque atrás (referencial do caminhão). */
export interface TowedTruck extends PilotVehicle {
  pintle: V3;
  /** Onde a guarnição sobe e desce (a traseira da carroceria). */
  tailgate: V3;
}

// ------------------------------------------------------------------ peças comuns

/** Viga de chapa dobrada afinando de `a` a `b` (alturas e larguras nas pontas), ao longo de x. */
function beam(b: PartBuilder, x0: number, x1: number, y0: [number, number], y1: [number, number], w0: number, w1: number, color: string, z = 0): void {
  const c0 = Math.min(0.018, (y0[1] - y0[0]) * 0.25);
  const c1 = Math.min(0.014, (y1[1] - y1[0]) * 0.25);
  const pts: V3[] = [];
  for (const [x, [ya, yb], w, c] of [
    [x0, y0, w0, c0],
    [x1, y1, w1, c1],
  ] as const) {
    pts.push([x, ya, z + w / 2], [x, ya, z - w / 2], [x, yb - c, z + w / 2], [x, yb - c, z - w / 2], [x, yb, z + w / 2 - c], [x, yb, z - w / 2 + c]);
  }
  convex(b, pts, color);
}

/** Pá de cravar na ponta da perna (chapa inclinada com a nervura e a aba de cima). */
function spade(b: PartBuilder, x: number, w: number, h: number, z = 0): void {
  convex(
    b,
    [
      [x, 0.0, z + w / 2],
      [x, 0.0, z - w / 2],
      [x - 0.05, h, z + w / 2],
      [x - 0.05, h, z - w / 2],
      [x - 0.08, 0.02, z + w * 0.3],
      [x - 0.08, 0.02, z - w * 0.3],
    ],
    ARMOR_DK,
  );
  box(b, 0.06, 0.012, w * 0.9, STEEL, [x - 0.03, h + 0.004, z]);
  for (const s of [-1, 1]) box(b, 0.05, h * 0.7, 0.012, ARMOR_DK, [x - 0.04, h * 0.45, z + s * w * 0.32], [0, 0, 0.5]);
}

/** Granada de artilharia deitada (corpo, cinta de forçamento e ogiva), ao longo de x. */
function shell(b: PartBuilder, pos: V3, r: number, len: number, rotY = 0): void {
  const g = new THREE.LatheGeometry(
    [
      [0, 0],
      [r * 0.92, 0],
      [r, len * 0.06],
      [r, len * 0.12],
      [r * 1.04, len * 0.14],
      [r, len * 0.17],
      [r, len * 0.62],
      [r * 0.72, len * 0.86],
      [r * 0.22, len],
      [0, len],
    ].map(([a, c]) => new THREE.Vector2(a, c)),
    7,
  );
  g.rotateZ(-Math.PI / 2);
  g.rotateY(rotY);
  b.add(g, '#5c6141', { pos });
}

/** Caixas de munição empilhadas ao lado da peça (uma aberta, com as granadas à mostra). */
export function ammoStack(b: PartBuilder, x: number, z: number, rotY: number, r: number, len: number): void {
  const co = Math.cos(rotY);
  const si = Math.sin(rotY);
  const at = (dx: number, dy: number, dz: number): V3 => [x + dx * co + dz * si, dy, z - dx * si + dz * co];
  const w = len + 0.08;
  crate(b, w, 0.1, 0.2, 0.012, JERRY, at(0, 0.05, 0), rotY);
  crate(b, w, 0.1, 0.2, 0.012, JERRY, at(0.02, 0.15, -0.01), rotY + 0.05);
  crate(b, w, 0.06, 0.2, 0.01, JERRY, at(0, 0.03, 0.24), rotY);
  for (const dz of [-0.05, 0.05]) shell(b, at(-len / 2, 0.09, 0.24 + dz), r, len, rotY);
  box(b, w * 0.95, 0.012, 0.012, STEEL, at(0, 0.21, -0.01), [0, rotY + 0.05, 0]);
}

// ------------------------------------------------------------------ obuseiro clássico de 122 mm (eras 1–2)

/** Raio, largura e meia bitola das rodas da peça clássica. */
const D_WHEEL = { r: 0.21, w: 0.13, z: 0.4 };

function d30Base(): { base: ModelLayers; foot: ModelLayers } {
  const base = layers();
  const b = base.body;
  // cubo da carreta de baixo: bloco octogonal sobre o macaco, os mancais das pernas e os braços das rodas
  const oct: V3[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    for (const y of [0.26, 0.4]) oct.push([Math.cos(a) * 0.17, y, Math.sin(a) * 0.17]);
  }
  convex(b, oct, ARMOR);
  cyl(b, 0.19, 0.19, 0.03, ARMOR_DK, [0, 0.41, 0], undefined, 12);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    box(b, 0.1, 0.08, 0.12, ARMOR_DK, [-Math.cos(a) * 0.15, 0.32, Math.sin(a) * 0.15], [0, a, 0]);
  }
  // braços das rodas (o eixo fica de lado do cubo) e os cilindros do macaco das rodas
  for (const s of [-1, 1]) {
    beam(b, -0.06, 0.06, [0.24, 0.36], [0.24, 0.36], 0.1, 0.1, ARMOR_DK, s * 0.22);
    cyl(b, 0.045, 0.045, 0.2, ARMOR_DK, [0, 0.27, s * 0.3], ALONG_Z, 8);
    cyl(b, 0.022, 0.022, 0.16, STEEL, [0.07, 0.36, s * 0.2], [0.4 * s, 0, 0], 6);
  }
  // macaco central (o cilindro) até a sapata
  cyl(b, 0.06, 0.07, 0.2, STEEL, [0, 0.16, 0], undefined, 10);
  cyl(b, 0.075, 0.075, 0.05, ARMOR_DK, [0, 0.24, 0], undefined, 10);
  const foot = layers();
  // sapata: disco largo e baixo com as nervuras
  foot.body.add(new THREE.CylinderGeometry(0.17, 0.19, 0.035, 12), ARMOR_DK, { pos: [0, 0.018, 0] });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    box(foot.body, 0.12, 0.04, 0.016, ARMOR_DK, [Math.cos(a) * 0.09, 0.05, Math.sin(a) * 0.09], [0, -a, 0]);
  }
  return { base: finishLayers(base.build()), foot: finishLayers(foot.build()) };
}

/** Perna da peça clássica (aponta para -x da dobradiça): viga em caixão afinando até a pá, alça e o ferrolho da dobra. */
function d30Trail(): ModelLayers {
  const l = layers();
  const b = l.body;
  const L = 1.12;
  beam(b, -0.02, -L, [-0.06, 0.06], [-0.3, -0.24], 0.1, 0.075, ARMOR);
  // nervura de cima e o ferrolho da dobra perto da dobradiça
  beam(b, -0.1, -L + 0.08, [0.05, 0.075], [-0.25, -0.23], 0.04, 0.03, ARMOR_DK);
  box(b, 0.08, 0.05, 0.12, ARMOR_DK, [-0.05, 0, 0]);
  cyl(b, 0.03, 0.03, 0.13, STEEL, [-0.02, 0, 0], ALONG_Z, 8);
  // alça de manobra e o suporte da pá
  for (const s of [-1, 1]) cyl(b, 0.008, 0.008, 0.1, STEEL, [-L + 0.25, -0.2, s * 0.05], [Math.PI / 2 - s * 0.5, 0, 0], 5);
  box(b, 0.012, 0.012, 0.12, STEEL, [-L + 0.25, -0.18, 0]);
  // pá (no chão, montada): chapa dobrada na ponta
  const p = layers();
  spade(p.body, 0, 0.17, 0.12);
  b.merge(p.body.build(), new THREE.Matrix4().makeTranslation(-L, -0.34, 0));
  return finishLayers(l.build());
}

/** Parte de cima da clássica: mesa giratória, munhoneiras, escudo recortado, manivelas, a mira panorâmica e o assento. */
function d30Upper(): ModelLayers {
  const l = layers();
  const b = l.body;
  cyl(b, 0.17, 0.18, 0.04, ARMOR_DK, [0, 0.02, 0], undefined, 12);
  // munhoneiras: duas chapas em trapézio de cada lado do berço
  for (const s of [-1, 1])
    convex(
      b,
      mirrored([
        [-0.16, 0.03, 0.02],
        [0.2, 0.03, 0.02],
        [0.12, 0.25, 0.02],
        [-0.02, 0.27, 0.02],
      ]).map(([x, y, z]) => [x, y, s * 0.12 + z] as V3),
      ARMOR,
    );
  for (const s of [-1, 1]) cyl(b, 0.04, 0.04, 0.05, STEEL, [0.04, 0.22, s * 0.15], ALONG_Z, 8);
  // escudo: abas dos dois lados, inclinadas para trás, com o canto de cima cortado, e a peça baixa da frente
  for (const s of [-1, 1]) {
    const z0 = s * 0.11;
    const z1 = s * 0.44;
    convex(
      b,
      [
        [0.3, 0.06, z0],
        [0.3, 0.37, z0],
        [0.2, 0.06, z1],
        [0.2, 0.25, z1],
        [0.24, 0.34, s * 0.34],
        [0.315, 0.06, z0],
        [0.315, 0.37, z0],
        [0.215, 0.06, z1],
        [0.215, 0.25, z1],
        [0.255, 0.34, s * 0.34],
      ],
      ARMOR,
    );
    // braços que seguram o escudo
    cyl(b, 0.012, 0.012, 0.2, STEEL, [0.2, 0.12, s * 0.24], [0, 0, 1.2], 5);
  }
  box(b, 0.015, 0.06, 0.24, ARMOR, [0.31, 0.04, 0]);
  // manivelas de giro e de elevação (do lado do apontador, à esquerda) e a mira panorâmica com a lente
  cyl(b, 0.045, 0.045, 0.012, STEEL, [-0.02, 0.17, 0.22], ALONG_Z, 10);
  box(b, 0.012, 0.05, 0.012, STEEL, [-0.02, 0.19, 0.23]);
  cyl(b, 0.04, 0.04, 0.012, STEEL, [0.08, 0.1, 0.21], ALONG_X, 10);
  crate(b, 0.07, 0.1, 0.07, 0.012, ARMOR_DK, [-0.06, 0.32, 0.17]);
  cyl(b, 0.02, 0.025, 0.07, GUN, [-0.06, 0.4, 0.17], undefined, 8);
  l.glass.box(0.012, 0.03, 0.04, '#ffffff', [-0.025, 0.41, 0.17]);
  // assento do apontador (do lado esquerdo, atrás)
  box(b, 0.1, 0.02, 0.1, ARMOR_DK, [-0.18, 0.12, 0.25]);
  cyl(b, 0.012, 0.012, 0.1, STEEL, [-0.18, 0.07, 0.25], undefined, 5);
  return finishLayers(l.build());
}

/** Berço da clássica: luva do cano, o tubo do freio e do recuperador por cima, os equilibradores e a culatra. */
function d30Cradle(): ModelLayers {
  const l = layers();
  const b = l.body;
  cyl(b, 0.075, 0.075, 0.72, ARMOR, [0.08, 0, 0], ALONG_X, 10);
  // freio e recuperador (o tubo comprido por cima do cano, característico) e a tampa da frente
  crate(b, 0.86, 0.1, 0.12, 0.025, ARMOR, [0.12, 0.11, 0]);
  cyl(b, 0.04, 0.045, 0.04, ARMOR_DK, [0.56, 0.11, 0], ALONG_X, 8);
  box(b, 0.06, 0.08, 0.1, ARMOR_DK, [-0.24, 0.08, 0]);
  // equilibradores: os dois cilindros de lado, do berço para baixo
  for (const s of [-1, 1]) {
    cyl(b, 0.032, 0.032, 0.26, ARMOR_DK, [0.22, -0.06, s * 0.1], [0, 0, 1.05], 8);
    cyl(b, 0.02, 0.02, 0.1, STEEL, [0.1, -0.12, s * 0.1], [0, 0, 1.05], 6);
  }
  // culatra (bloco de cunha) com a alavanca e a bandeja de carregamento
  crate(b, 0.17, 0.17, 0.17, 0.02, GUN, [-0.36, 0, 0]);
  box(b, 0.1, 0.02, 0.02, STEEL, [-0.38, 0.1, -0.08], [0, 0, 0.4]);
  box(b, 0.2, 0.012, 0.1, STEEL, [-0.52, -0.06, 0]);
  return finishLayers(l.build());
}

/** Cano da clássica (recua): tubo afinando, o freio de boca de duas câmaras e o olhal de reboque por baixo. */
function d30Barrel(): ModelLayers {
  const l = layers();
  const b = l.body;
  lathe(
    b,
    [
      [-0.22, 0],
      [-0.22, 0.058],
      [0.42, 0.055],
      [0.46, 0.05],
      [1.68, 0.042],
      [1.68, 0],
    ],
    GUN,
    [0, 0, 0],
    10,
  );
  // freio de boca: dois corpos com as janelas laterais e o anel do meio
  for (const [x0, x1] of [
    [1.66, 1.78],
    [1.8, 1.92],
  ] as const)
    crate(b, x1 - x0, 0.12, 0.13, 0.02, GUN, [(x0 + x1) / 2, 0, 0]);
  cyl(b, 0.05, 0.05, 0.03, GUN, [1.79, 0, 0], ALONG_X, 8);
  for (const x of [1.72, 1.86]) for (const s of [-1, 1]) box(b, 0.07, 0.07, 0.01, VOID, [x, 0, s * 0.066]);
  box(b, 0.012, 0.08, 0.08, VOID, [1.925, 0, 0]);
  // olhal de reboque sob o freio
  box(b, 0.08, 0.06, 0.05, GUN, [1.86, -0.08, 0]);
  const eye = new THREE.TorusGeometry(0.035, 0.012, 5, 8);
  b.add(eye, STEEL, { pos: [1.88, -0.13, 0] });
  return finishLayers(l.build());
}

/** Obuseiro clássico de 122 mm (eras 1–2). */
export function towedClassic(): TowedGun {
  const { base, foot } = d30Base();
  const trail = d30Trail();
  const trunnion: V3 = [0.04, 0.22, 0];
  const upperPivot: V3 = [0, 0.42, 0];
  const cradleTravel = -0.1;
  // olhal (no cano, recolhido) na pose de marcha: munhão + giro do berço
  const eyeLocal = new THREE.Vector3(1.88, -0.13, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), cradleTravel);
  const hitch: V3 = [upperPivot[0] + trunnion[0] + eyeLocal.x, upperPivot[1] + trunnion[1] + eyeLocal.y, 0];
  const ammo = layers();
  ammoStack(ammo.body, -1.05, 0.95, -0.5, 0.04, 0.34);
  if (fine()) ammoStack(ammo.body, -1.35, 0.6, -0.9, 0.04, 0.34);
  return {
    base,
    foot: { layers: foot, travel: 0.11 },
    wheels: { axle: [0, D_WHEEL.r, 0], r: D_WHEEL.r, w: D_WHEEL.w, z: D_WHEEL.z, raise: 0.08, tires: [tire(D_WHEEL.r, D_WHEEL.w, -1), tire(D_WHEEL.r, D_WHEEL.w, 1)] },
    // as três pernas: a de trás e as duas a 120°; na marcha, dobradas juntas sob o cano (para a frente), quase retas
    trails: [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3].map((a) => ({
      layers: trail,
      hinge: [-Math.cos(a) * 0.13, 0.34, Math.sin(a) * 0.13] as V3,
      fired: [a, 0] as [number, number],
      travel: [Math.PI + Math.sign(a) * 0.1, -0.5] as [number, number],
    })),
    upper: { layers: d30Upper(), pivot: upperPivot, travel: 0 },
    cradle: { layers: d30Cradle(), pivot: trunnion, fired: 0.32, travel: cradleTravel },
    barrel: { layers: d30Barrel(), muzzle: [1.95, 0, 0], recoil: 0.36 },
    travelYaw: 0,
    hitch,
    arc: Math.PI,
    // entre as pernas, atrás da culatra (a de trás vai pelo meio): o municiador, o atirador e o chefe ao lado do escudo
    stations: [
      [-0.95, 0.7, -0.6],
      [-0.82, 0.46, -0.75],
      [-0.72, -0.46, 0.75],
      [-0.42, -0.86, 0.35],
    ],
    ammo: finishLayers(ammo.build()),
  };
}

// ------------------------------------------------------------------ obuseiro leve moderno de 155 mm (eras 3–4)

const M_WHEEL = { r: 0.19, w: 0.13, z: 0.43 };

function m777Base(): ModelLayers {
  const l = layers();
  const b = l.body;
  // berço de baixo: chapa larga e baixa em liga, com as quinas cortadas
  convex(
    b,
    mirrored([
      [-0.38, 0.08, 0.2],
      [0.42, 0.08, 0.2],
      [0.5, 0.15, 0.16],
      [-0.42, 0.18, 0.22],
      [0.44, 0.24, 0.18],
      [-0.36, 0.26, 0.2],
      [0.3, 0.27, 0.14],
    ]),
    ARMOR,
  );
  box(b, 0.6, 0.012, 0.3, ARMOR_DK, [0.02, 0.272, 0]);
  // estabilizadores da frente: braço oblíquo, o cilindro hidráulico e a sapata redonda no chão
  for (const s of [-1, 1]) {
    const p0: V3 = [0.36, 0.17, s * 0.16];
    const p1: V3 = [0.66, 0.05, s * 0.52];
    const d = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const len = d.length();
    const yaw = Math.atan2(-d.z, d.x);
    const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    const mid: V3 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
    b.add(new THREE.BoxGeometry(len, 0.07, 0.08), ARMOR, { pos: mid, rot: [0, yaw, pitch] });
    cyl(b, 0.022, 0.022, len * 0.7, STEEL, [mid[0] - 0.02, mid[1] + 0.07, mid[2]], [0, yaw, pitch - Math.PI / 2], 6);
    cyl(b, 0.1, 0.11, 0.03, ARMOR_DK, [p1[0], 0.015, p1[2]], undefined, 10);
    cyl(b, 0.035, 0.035, 0.06, STEEL, [p1[0], 0.05, p1[2]], undefined, 6);
  }
  // braços das rodas (as rodas ficam de lado, um pouco atrás do centro) e a caixa do sistema hidráulico
  for (const s of [-1, 1]) {
    beam(b, -0.28, 0.02, [0.12, 0.22], [0.14, 0.22], 0.08, 0.08, ARMOR_DK, s * 0.27);
    cyl(b, 0.035, 0.035, 0.1, STEEL, [-0.05, 0.19, s * 0.33], ALONG_Z, 8);
  }
  crate(b, 0.18, 0.08, 0.14, 0.015, ARMOR_DK, [-0.24, 0.3, -0.12]);
  return finishLayers(l.build());
}

/** Perna da moderna: viga alta e furada (liga leve), pá larga e o olhal de reboque na ponta. */
function m777Trail(side: number): ModelLayers {
  const l = layers();
  const b = l.body;
  const L = 1.55;
  beam(b, -0.02, -L, [-0.09, 0.07], [-0.24, -0.17], 0.08, 0.065, ARMOR);
  // furos de alívio na alma da viga e a aba de cima
  for (let k = 0; k < 4; k++) {
    const x = -0.28 - k * 0.3;
    const t = -x / L;
    const yc = -0.01 - t * 0.2;
    for (const s of [-1, 1]) box(b, 0.15, 0.06, 0.008, VOID, [x, yc, s * (0.041 - t * 0.008)]);
  }
  beam(b, -0.05, -L + 0.05, [0.065, 0.08], [-0.18, -0.165], 0.09, 0.07, ARMOR_DK);
  box(b, 0.1, 0.12, 0.1, ARMOR_DK, [-0.04, -0.01, 0]);
  cyl(b, 0.035, 0.035, 0.12, STEEL, [-0.02, 0, 0], ALONG_Z, 8);
  // pá e o olhal (só na perna de dentro do conjunto: os dois se encostam na marcha)
  const p = layers();
  spade(p.body, 0, 0.2, 0.14);
  b.merge(p.body.build(), new THREE.Matrix4().makeTranslation(-L + 0.06, -0.3, 0));
  if (side > 0) {
    box(b, 0.14, 0.05, 0.06, ARMOR_DK, [-L - 0.05, -0.17, -0.04]);
    b.add(new THREE.TorusGeometry(0.04, 0.013, 5, 8), STEEL, { pos: [-L - 0.14, -0.17, -0.05], rot: [Math.PI / 2, 0, 0] });
  }
  // trava de marcha do cano (garfo) perto da ponta
  if (side < 0) for (const s of [-1, 1]) box(b, 0.03, 0.12, 0.012, STEEL, [-L + 0.3, -0.12, s * 0.035]);
  return finishLayers(l.build());
}

/** Parte de cima da moderna: munhoneiras baixas atrás, os equilibradores e a caixa do controle de tiro digital. */
function m777Upper(): ModelLayers {
  const l = layers();
  const b = l.body;
  cyl(b, 0.16, 0.17, 0.03, ARMOR_DK, [0, 0.015, 0], undefined, 12);
  for (const s of [-1, 1])
    convex(
      b,
      mirrored([
        [-0.34, 0.02, 0.02],
        [0.16, 0.02, 0.02],
        [0.0, 0.2, 0.02],
        [-0.3, 0.24, 0.02],
      ]).map(([x, y, z]) => [x, y, s * 0.15 + z] as V3),
      ARMOR,
    );
  for (const s of [-1, 1]) cyl(b, 0.045, 0.045, 0.05, STEEL, [-0.24, 0.19, s * 0.18], ALONG_Z, 8);
  // controle de tiro digital (caixa com a tela) no lado esquerdo e a antena do rádio
  crate(b, 0.14, 0.12, 0.08, 0.015, ARMOR_DK, [-0.06, 0.2, 0.24]);
  l.glass.box(0.08, 0.06, 0.006, '#ffffff', [-0.06, 0.21, 0.282]);
  box(b, 0.06, 0.03, 0.03, STEEL, [0.02, 0.28, 0.24]);
  antenna(b, -0.2, 0.25, -0.22, 0.4, 0.04);
  // assento do apontador e as manivelas
  box(b, 0.09, 0.02, 0.09, ARMOR_DK, [-0.36, 0.12, 0.28]);
  cyl(b, 0.04, 0.04, 0.012, STEEL, [-0.18, 0.13, 0.23], ALONG_Z, 10);
  return finishLayers(l.build());
}

/** Berço da moderna: munhão atrás, a caixa do berço com os cilindros de recuo em cima e embaixo e a culatra. */
function m777Cradle(): ModelLayers {
  const l = layers();
  const b = l.body;
  crate(b, 1.0, 0.15, 0.18, 0.03, ARMOR, [0.38, 0, 0]);
  for (const [y, z] of [
    [0.11, 0.05],
    [0.11, -0.05],
    [-0.1, 0.06],
    [-0.1, -0.06],
  ] as const) {
    cyl(b, 0.034, 0.034, 0.82, ARMOR_DK, [0.42, y, z], ALONG_X, 8);
    cyl(b, 0.038, 0.038, 0.04, STEEL, [0.84, y, z], ALONG_X, 8);
  }
  // equilibradores: os dois cilindros oblíquos do berço até a munhoneira
  for (const s of [-1, 1]) cyl(b, 0.028, 0.028, 0.34, ARMOR_DK, [0.14, 0.02, s * 0.14], [0, 0, 1.35], 8);
  // culatra (anel e bloco) com a bandeja do carregador
  crate(b, 0.2, 0.2, 0.2, 0.03, GUN, [-0.2, 0, 0]);
  box(b, 0.12, 0.02, 0.025, STEEL, [-0.22, 0.12, 0.07]);
  box(b, 0.22, 0.012, 0.12, STEEL, [-0.38, -0.07, 0]);
  return finishLayers(l.build());
}

/** Cano da moderna (155 mm, longo): tubo afinando e o freio de boca de duas câmaras com as janelas grandes. */
function m777Barrel(): ModelLayers {
  const l = layers();
  const b = l.body;
  lathe(
    b,
    [
      [-0.12, 0],
      [-0.12, 0.068],
      [0.9, 0.062],
      [0.96, 0.054],
      [2.22, 0.046],
      [2.22, 0],
    ],
    GUN,
    [0, 0, 0],
    10,
  );
  for (const [x0, x1] of [
    [2.2, 2.32],
    [2.34, 2.46],
  ] as const)
    crate(b, x1 - x0, 0.13, 0.15, 0.025, GUN, [(x0 + x1) / 2, 0, 0]);
  for (const x of [2.26, 2.4]) for (const s of [-1, 1]) box(b, 0.08, 0.08, 0.01, VOID, [x, 0, s * 0.076]);
  box(b, 0.012, 0.09, 0.09, VOID, [2.465, 0, 0]);
  return finishLayers(l.build());
}

/** Pernas da moderna na marcha: erguidas na dobradiça (a ponta sobe até o gancho e a peça fica quase nivelada). */
const TRAIL_LIFT = -0.28;

/** Obuseiro leve moderno de 155 mm (eras 3–4). */
export function towedModern(): TowedGun {
  const trunnion: V3 = [-0.24, 0.19, 0];
  const upperPivot: V3 = [0.0, 0.27, 0];
  const L = 1.55;
  const hinges: V3[] = [-1, 1].map((s) => [-0.34, 0.22, s * 0.13] as V3);
  // fechadas na marcha: as pontas encostam uma na outra (centro a ±0,05 do meio); abertas, cada uma para o seu lado
  const closed = Math.atan2(0.13 - 0.05, L);
  const trails = [-1, 1].map((s, i) => ({
    layers: m777Trail(s),
    hinge: hinges[i]!,
    fired: [s * 0.42, 0] as [number, number],
    travel: [-s * closed, TRAIL_LIFT] as [number, number],
  }));
  // olhal na pose de marcha (pernas fechadas e erguidas na dobradiça): ponta da perna + o olhal, no referencial da peça
  const eye = new THREE.Vector3(-L - 0.14, -0.17, -0.05).applyAxisAngle(new THREE.Vector3(0, 0, 1), TRAIL_LIFT).applyAxisAngle(new THREE.Vector3(0, 1, 0), -closed);
  const hitch: V3 = [hinges[1]![0] + eye.x, hinges[1]![1] + eye.y, 0];
  const ammo = layers();
  ammoStack(ammo.body, -1.05, 1.1, -0.3, 0.05, 0.42);
  if (fine()) ammoStack(ammo.body, -1.45, 1.0, -0.2, 0.05, 0.42);
  return {
    base: m777Base(),
    foot: null,
    wheels: { axle: [-0.05, M_WHEEL.r, 0], r: M_WHEEL.r, w: M_WHEEL.w, z: M_WHEEL.z, raise: 0.12, tires: [tire(M_WHEEL.r, M_WHEEL.w, -1), tire(M_WHEEL.r, M_WHEEL.w, 1)] },
    trails,
    upper: { layers: m777Upper(), pivot: upperPivot, travel: Math.PI },
    cradle: { layers: m777Cradle(), pivot: trunnion, fired: 0.36, travel: -0.03 },
    barrel: { layers: m777Barrel(), muzzle: [2.5, 0, 0], recoil: 0.5 },
    travelYaw: Math.PI,
    hitch,
    arc: Math.PI / 4,
    // por fora das pernas, dos dois lados da culatra; o chefe à frente, com a vista do controle de tiro
    stations: [
      [-0.62, 0.64, -0.9],
      [-0.36, -0.62, 0.9],
      [-0.92, -0.66, 0.6],
      [-0.15, 0.98, -0.45],
    ],
    ammo: finishLayers(ammo.build()),
  };
}

// ------------------------------------------------------------------ caminhões

/**
 * Caminhão 6×6 de capô (eras 1–2): capô comprido com a grade, cabine de chapa com o para-brisa em duas lâminas,
 * estepe atrás da cabine, carroceria de tábuas com os bancos da guarnição sob a lona em arcos e o gancho atrás.
 */
export function towTruckClassic(): TowedTruck {
  const hull = layers();
  const b = hull.body;
  chassis(b, -1.3, 1.3, 0.46, 0.34);
  // capô: bloco afinando para a frente, a grade com as lâminas e o para-choque
  convex(
    b,
    mirrored([
      [0.92, 0.55, 0.36],
      [1.42, 0.55, 0.33],
      [1.42, 0.84, 0.27],
      [0.92, 0.92, 0.3],
      [1.38, 0.88, 0.22],
    ]),
    ARMOR,
  );
  box(b, 0.02, 0.24, 0.42, VOID, [1.43, 0.7, 0]);
  for (let i = 0; i < 6; i++) box(b, 0.025, 0.24, 0.02, ARMOR_DK, [1.44, 0.7, -0.18 + i * 0.072]);
  crate(b, 0.12, 0.1, 0.86, 0.02, ARMOR_DK, [1.47, 0.5, 0]);
  for (const s of [-1, 1]) {
    headlight(b, hull.glass, 1.4, 0.82, s * 0.3);
    box(b, 0.05, 0.04, 0.05, AMBER, [1.42, 0.6, s * 0.36]);
    // para-lamas da frente: aba arredondada (em três chapas) sobre a roda
    for (const [dx, dy, a] of [
      [-0.2, 0.0, 0.5],
      [0, 0.06, 0],
      [0.2, 0.0, -0.5],
    ] as const)
      box(b, 0.2, 0.025, 0.18, ARMOR_DK, [1.0 + dx, 0.62 + dy, s * 0.4], [0, 0, a]);
  }
  // cabine: chapa com o teto, para-brisa quase reto em duas lâminas com o montante, portas e os retrovisores
  convex(
    b,
    mirrored([
      [0.42, 0.52, 0.42],
      [0.94, 0.52, 0.42],
      [0.94, 0.92, 0.42],
      [0.9, 1.26, 0.38],
      [0.42, 1.26, 0.38],
    ]),
    ARMOR,
  );
  for (const s of [-1, 1]) hull.glass.box(0.012, 0.26, 0.33, '#ffffff', [0.925, 1.08, s * 0.19], [0, 0, -0.12]);
  box(b, 0.02, 0.3, 0.035, ARMOR_DK, [0.93, 1.08, 0], [0, 0, -0.12]);
  for (const s of [-1, 1]) {
    hull.glass.box(0.3, 0.2, 0.012, '#ffffff', [0.7, 1.08, s * 0.415]);
    box(b, 0.012, 0.6, 0.012, VOID, [0.48, 0.82, s * 0.425]);
    box(b, 0.06, 0.016, 0.014, STEEL, [0.56, 0.86, s * 0.43]);
    // retrovisor em haste dupla (sai da quina da cabine)
    cyl(b, 0.008, 0.008, 0.16, STEEL, [0.95, 1.05, s * 0.48], [Math.PI / 2, 0, 0], 5);
    crate(b, 0.02, 0.13, 0.08, 0.008, ARMOR_DK, [0.95, 1.05, s * 0.57]);
    hull.glass.box(0.004, 0.11, 0.065, '#ffffff', [0.938, 1.05, s * 0.57]);
    // estribo
    box(b, 0.24, 0.02, 0.1, STEEL, [0.68, 0.42, s * 0.43]);
  }
  antenna(b, 0.48, 1.27, 0.3, 0.6);
  // estepe em pé atrás da cabine e o tanque de combustível
  cyl(b, 0.2, 0.2, 0.12, RUBBER, [0.32, 0.86, 0], ALONG_X, 12);
  cyl(b, 0.11, 0.11, 0.13, ARMOR_DK, [0.32, 0.86, 0], ALONG_X, 8);
  cyl(b, 0.1, 0.1, 0.36, STEEL, [0.2, 0.44, 0.4], ALONG_X, 10);
  // carroceria: assoalho, as tábuas laterais e a tampa de trás; lona em arcos (a guarnição vai sob ela)
  crate(b, 1.6, 0.06, 0.9, 0.012, WOOD, [-0.5, 0.58, 0]);
  for (const s of [-1, 1]) {
    box(b, 1.6, 0.24, 0.03, WOOD, [-0.5, 0.73, s * 0.45]);
    for (let k = 0; k < 5; k++) box(b, 0.03, 0.26, 0.035, ARMOR_DK, [-1.28 + k * 0.39, 0.73, s * 0.455]);
  }
  box(b, 0.03, 0.24, 0.9, WOOD, [-1.3, 0.73, 0]);
  box(b, 0.03, 0.24, 0.9, WOOD, [0.29, 0.73, 0]);
  const canopy: V3[] = [];
  for (const x of [-1.32, 0.3])
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI;
      canopy.push([x, 0.86 + Math.sin(a) * 0.36, Math.cos(a) * 0.45]);
    }
  convex(b, canopy, CANVAS);
  // arcos e cordas da lona
  for (let k = 0; k < 4; k++) {
    const x = -1.2 + k * 0.45;
    for (let j = 0; j < 6; j++) {
      const a0 = (j / 6) * Math.PI;
      const a1 = ((j + 1) / 6) * Math.PI;
      // costura assentada na face da lona (no meio da corda entre os dois cantos, deitada ao longo dela)
      const y0 = Math.sin(a0) * 0.36;
      const z0 = Math.cos(a0) * 0.45;
      const y1 = Math.sin(a1) * 0.36;
      const z1 = Math.cos(a1) * 0.45;
      const len = Math.hypot(y1 - y0, z1 - z0);
      const tilt = Math.atan2(z1 - z0, y1 - y0);
      box(b, 0.022, len, 0.012, '#6b6446', [x, 0.86 + ((y0 + y1) / 2) * 1.03, ((z0 + z1) / 2) * 1.03], [tilt, 0, 0]);
    }
  }
  box(b, 0.012, 0.6, 0.6, VOID, [-1.325, 0.92, 0]);
  // para-lamas de trás e as lanternas, o gancho de reboque
  fender(b, -0.78, 1.0, 0.56, 0.42);
  for (const s of [-1, 1]) box(b, 0.03, 0.05, 0.08, '#8a3f30', [-1.33, 0.56, s * 0.36]);
  box(b, 0.14, 0.08, 0.3, ARMOR_DK, [-1.36, 0.43, 0]);
  cyl(b, 0.04, 0.04, 0.06, STEEL, [-1.44, 0.43, 0], undefined, 8);
  for (const s of [-1, 1]) hull.accent.box(0.3, 0.1, 0.012, '#ffffff', [0.7, 0.72, s * 0.423]);
  return {
    hull: finishLayers(hull.build()),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [0, 0.6, 0],
    gear: { tires: wheelsAt([1.0, -0.55, -1.0], 0.26, 0.43, 0.26, 0.18) },
    pintle: [-1.46, 0.42, 0],
    tailgate: [-1.4, 0, 0],
  };
}

/**
 * Caminhão 6×6 de cabine blindada (eras 3–4): a cabine facetada do kit, carroceria baixa com as caixas de granadas
 * amarradas, o módulo da guarnição atrás da cabine, a pequena grua de carregamento e o gancho atrás.
 */
export function towTruckModern(): TowedTruck {
  const hull = layers();
  const b = hull.body;
  chassis(b, -1.3, 1.15, 0.47, 0.35);
  armoredCab(hull, 0.55, 1.28, 0.56, 1.22, 0.46);
  fender(b, 0.86, 0.56, 0.56, 0.47);
  fender(b, -0.78, 1.04, 0.56, 0.47);
  // módulo da guarnição: caixa blindada com as janelas e a porta de trás
  crate(b, 0.5, 0.52, 0.86, 0.04, ARMOR, [0.22, 0.86, 0]);
  for (const s of [-1, 1]) hull.glass.box(0.22, 0.1, 0.012, '#ffffff', [0.24, 1.0, s * 0.434]);
  box(b, 0.012, 0.3, 0.3, VOID, [-0.035, 0.84, 0]);
  // carroceria baixa: assoalho, as abas e as caixas de granadas em dois paletes amarrados
  crate(b, 1.3, 0.06, 0.9, 0.012, ARMOR_DK, [-0.66, 0.58, 0]);
  for (const s of [-1, 1]) box(b, 1.3, 0.12, 0.03, ARMOR_DK, [-0.66, 0.67, s * 0.45]);
  box(b, 0.03, 0.12, 0.9, ARMOR_DK, [-1.3, 0.67, 0]);
  for (const x of [-0.4, -0.95]) {
    for (let r = 0; r < 2; r++) for (const z of [-0.2, 0.2]) crate(b, 0.44, 0.12, 0.32, 0.015, JERRY, [x, 0.67 + r * 0.125, z]);
    for (const dx of [-0.12, 0.12]) box(b, 0.02, 0.012, 0.86, '#2d302a', [x + dx, 0.86, 0]);
  }
  // grua dobrada sobre a carroceria
  cyl(b, 0.06, 0.07, 0.16, ARMOR_DK, [-0.1, 0.68, -0.34], undefined, 8);
  box(b, 0.7, 0.07, 0.07, ARMOR, [-0.45, 0.8, -0.34], [0, 0, -0.05]);
  box(b, 0.012, 0.1, 0.012, STEEL, [-0.8, 0.73, -0.34]);
  for (const s of [-1, 1]) {
    cyl(b, 0.1, 0.1, 0.34, STEEL, [0.12, 0.44, s * 0.43], ALONG_X, 10);
    box(b, 0.03, 0.05, 0.08, '#8a3f30', [-1.33, 0.58, s * 0.37]);
  }
  box(b, 0.14, 0.08, 0.3, ARMOR_DK, [-1.36, 0.43, 0]);
  cyl(b, 0.04, 0.04, 0.06, STEEL, [-1.44, 0.43, 0], undefined, 8);
  for (const s of [-1, 1]) hull.accent.box(0.3, 0.1, 0.012, '#ffffff', [0.22, 0.72, s * 0.442]);
  return {
    hull: finishLayers(hull.build()),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [0, 0.6, 0],
    gear: { tires: wheelsAt([0.86, -0.55, -1.0], 0.27, 0.46, 0.27, 0.2) },
    pintle: [-1.46, 0.42, 0],
    tailgate: [-1.4, 0, 0],
  };
}

/** Guarda as peças do obuseiro para liberar a memória (o cache de modelos chama ao descartar). */
export function disposeTowedGun(g: TowedGun): void {
  const all = new Set<ModelLayers>([g.base, g.upper.layers, g.cradle.layers, g.barrel.layers, g.ammo, ...g.trails.map((t) => t.layers)]);
  if (g.foot) all.add(g.foot.layers);
  for (const l of all) for (const geo of [l.body, l.accent, l.glass]) geo.dispose();
  for (const geo of g.wheels.tires) geo.dispose();
}
