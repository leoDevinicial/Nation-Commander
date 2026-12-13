import * as THREE from 'three';
import { C, layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { railing, strut } from './rigging.ts';
import { ATTACK_DRONE_PROP_X, BOMBER_WING, buildAttackDrone, buildBomber, buildDeltaFighter, buildHeavyCargo, buildLightFighter, buildReconUav, buildStrategicAirlifter, buildTurbopropCargo, scaled, type AircraftBuild } from './aircraft.ts';
import type { BuildingModel, ModelAnim } from './buildingModels.ts';

/**
 * Instalações da Fase 7: base aérea (pista com faixas, hangar em arco, torre de controle com
 * cabine envidraçada, tanques de combustível e radar de vigilância girando), bateria antiaérea
 * (lançador de quatro tubos sobre plataforma giratória, radar de tiro e sacos de areia) e silo de
 * mísseis (laje de concreto, tampa blindada em duas folhas, bunker de controle e cerca). Também os
 * modelos desenhados em voo: caça, avião de reconhecimento, cargueiro e míssil.
 */

type Built = Omit<BuildingModel, 'detail'>;
type V3 = [number, number, number];


/**
 * Fuselagem torneada ao longo de x: `prof` dá o raio em cada estação (x, r), da cauda ao nariz.
 * `phi` recorta um setor (manchas de camuflagem sobre a fuselagem); `squash` achata em y e z.
 */
function lathe(b: PartBuilder, prof: [number, number][], color: string, at: V3, s: number, squash: [number, number] = [1, 1], phi?: [number, number], seg = 16): void {
  const pts = prof.map(([x, r]) => new THREE.Vector2(r * s, x * s));
  const g = phi ? new THREE.LatheGeometry(pts, Math.max(4, Math.round((seg * phi[1]) / (Math.PI * 2))), phi[0], phi[1]) : new THREE.LatheGeometry(pts, seg);
  g.rotateZ(-Math.PI / 2);
  b.add(g, color, { pos: at, scale: [1, squash[0], squash[1]] });
}


/** Drone de ataque: o modelo novo está em `aircraft.ts` (`buildAttackDrone`); a hélice gira à parte (`droneProp`). */
export const DRONE_PROP_X = ATTACK_DRONE_PROP_X;
export function droneModel(s = 1): ModelLayers {
  return s === 1 ? buildAttackDrone() : scaled(buildAttackDrone(), s);
}

/** Hélice propulsora do drone: quatro pás largas e torcidas em volta do eixo x (girar o grupo em x). */
export function droneProp(s = 1): ModelLayers {
  const l = layers();
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
    l.body.box(0.012 * s, 0.25 * s, 0.05 * s, '#2a2d30', [0, Math.cos(ang) * 0.13 * s, Math.sin(ang) * 0.13 * s], [ang, 0, 0.22]);
    l.accent.box(0.013 * s, 0.022 * s, 0.051 * s, '#ffffff', [0, Math.cos(ang) * 0.245 * s, Math.sin(ang) * 0.245 * s], [ang, 0, 0.22]);
  }
  return l.build();
}

/**
 * Vagas de estacionamento das aeronaves no pátio da Base Aérea (referencial do modelo = mundo, centrado no edifício):
 * posição e rumo (rad, nariz para +z, voltado para a pista). Uma por vaga do hangar (`AIR.hangarPerBase`); as aeronaves
 * paradas de verdade são desenhadas nelas pela camada aérea.
 */
/** Pista da Base Aérea (referencial do edifício): eixo em z e as cabeceiras em x (decolagem e pouso da camada aérea). */
export const AIRBASE_RUNWAY = { z: 3.45, x0: -4.1, x1: 4.0 };

export const AIRBASE_SLOTS: { x: number; z: number; heading: number }[] = [-3.3, -1.1, 1.1, 3.3].map((x) => ({ x, z: 0.85, heading: -Math.PI / 2 }));

/** Bordo de ataque da asa do bombardeiro em z (as bombas ficam sob ela). */
const wingLeadX = (z: number) => BOMBER_WING.rootX + ((BOMBER_WING.tipX - BOMBER_WING.rootX) * (z - BOMBER_WING.rootZ)) / (BOMBER_WING.tipZ - BOMBER_WING.rootZ);

/**
 * Bombas guiadas sob as asas e sob as luvas do bombardeiro (nariz para +x, mesmo referencial e escala de
 * `aircraftModel('bomber')`): corpo escuro, anel na cor da nação perto da ogiva, aletas e cabide. Modelo separado:
 * some na volta, depois que a esquadrilha despejou a carga.
 */
export function bomberStoresModel(s = 1.3): ModelLayers {
  const l = layers();
  const { body: b, accent: a } = l;
  const X: V3 = [0, 0, Math.PI / 2];
  const prof: [number, number][] = [
    [-0.2, 0.012],
    [-0.17, 0.034],
    [-0.08, 0.044],
    [0.11, 0.044],
    [0.19, 0.03],
    [0.24, 0.004],
  ];
  const stations: [number, number][] = [
    [wingLeadX(0.62) - 0.13, 0.62],
    [wingLeadX(0.86) - 0.1, 0.86],
    [wingLeadX(1.08) - 0.07, 1.08],
    [0.2, 0.5],
  ];
  for (const sz of [1, -1])
    for (const [bx, bz] of stations) {
      const at: V3 = [bx * s, -0.085 * s, sz * bz * s];
      lathe(b, prof, '#2a2f34', at, s, [1, 1], undefined, 10);
      a.cyl(0.046 * s, 0.046 * s, 0.03 * s, '#ffffff', [at[0] + 0.14 * s, at[1], at[2]], X, 10);
      a.cyl(0.046 * s, 0.046 * s, 0.015 * s, '#ffffff', [at[0] - 0.12 * s, at[1], at[2]], X, 10);
      for (const r of [0, Math.PI / 2]) b.box(0.06 * s, 0.004 * s, 0.1 * s, '#3b424a', [at[0] - 0.17 * s, at[1], at[2]], [r, 0, 0]);
      b.box(0.14 * s, 0.04 * s, 0.012 * s, '#1d2125', [at[0], at[1] + 0.055 * s, at[2]]);
    }
  return l.build();
}

// ------------------------------------------------------------------ base aérea

/**
 * Caminhão-tanque de reabastecimento (eixo ao longo de +x, cabine na frente): chassi, cabine com para-brisa e capô,
 * tanque cilíndrico com tampas abauladas e passarela em cima, para-lamas, três eixos de rodas grossas, carretel da
 * mangueira atrás e faixa de faixa refletiva. `a` recebe a faixa na cor da nação.
 */
function fuelTruck(b: PartBuilder, a: PartBuilder, g: PartBuilder, x: number, z: number, s = 1): void {
  const P = (dx: number, dy: number, dz: number): V3 => [x + dx * s, dy * s, z + dz * s];
  const X: V3 = [0, 0, Math.PI / 2];
  // chassi e para-choque
  b.box(1.35, 0.06, 0.3, '#2b2d2f', P(0, 0.15, 0));
  b.box(0.04, 0.07, 0.34, '#3a3c3e', P(0.7, 0.16, 0));
  // cabine: bloco com teto chanfrado, para-brisa inclinado, janelas laterais e capô curto
  b.box(0.32, 0.3, 0.34, '#d8d4c6', P(0.48, 0.34, 0));
  b.box(0.2, 0.06, 0.34, '#d8d4c6', P(0.43, 0.52, 0));
  g.box(0.02, 0.15, 0.3, '#ffffff', P(0.64, 0.4, 0), [0, 0, 0.25]);
  for (const sz of [-1, 1]) g.box(0.15, 0.12, 0.01, '#ffffff', P(0.46, 0.41, sz * 0.172));
  b.box(0.1, 0.12, 0.32, '#d8d4c6', P(0.66, 0.24, 0));
  b.box(0.012, 0.06, 0.2, '#2b2d2f', P(0.712, 0.24, 0));
  for (const sz of [-1, 1]) b.box(0.02, 0.03, 0.05, '#f2e6a0', P(0.71, 0.27, sz * 0.12));
  b.box(0.06, 0.03, 0.2, '#e07a2e', P(0.44, 0.565, 0));
  // tanque: cilindro com tampas abauladas, berço, passarela e escotilhas
  b.cyl(0.17, 0.17, 0.8, '#e2e0d8', P(-0.12, 0.36, 0), X, 14);
  for (const sx of [-1, 1]) b.sphere(0.17, '#e2e0d8', P(-0.12 + sx * 0.4, 0.36, 0), [0.35, 1, 1], 12);
  b.box(0.82, 0.04, 0.3, '#4a4d50', P(-0.12, 0.2, 0));
  b.box(0.7, 0.015, 0.1, '#8c8f92', P(-0.12, 0.535, 0));
  for (const dx of [-0.3, 0.06]) b.cyl(0.04, 0.04, 0.03, '#8c8f92', P(dx, 0.545, 0), undefined, 8);
  a.box(0.8, 0.04, 0.005, '#ffffff', P(-0.12, 0.32, 0.172));
  a.box(0.8, 0.04, 0.005, '#ffffff', P(-0.12, 0.32, -0.172));
  // carretel da mangueira e escada traseira
  b.cyl(0.07, 0.07, 0.2, '#2b2d2f', P(-0.6, 0.27, 0), [Math.PI / 2, 0, 0], 10);
  for (const sz of [-1, 1]) b.box(0.012, 0.3, 0.012, '#8c8f92', P(-0.58, 0.36, sz * 0.06));
  // para-lamas e rodas (pneu escuro, cubo claro)
  for (const dx of [0.47, -0.2, -0.42])
    for (const sz of [-1, 1]) {
      b.cyl(0.085, 0.085, 0.07, C.rubber, P(dx, 0.085, sz * 0.15), [Math.PI / 2, 0, 0], 12);
      b.cyl(0.04, 0.04, 0.072, '#9a9d9f', P(dx, 0.085, sz * 0.152), [Math.PI / 2, 0, 0], 8);
    }
  for (const sz of [-1, 1]) b.box(0.4, 0.02, 0.08, '#2b2d2f', P(-0.31, 0.19, sz * 0.15));
}

/**
 * Base Aérea (5×5): pista de ponta a ponta (9,8 de comprimento, cabeceiras zebradas, números, eixo tracejado, luzes de
 * borda e antena de pouso na cabeceira), pátio largo com quatro vagas espaçadas (cabe um bombardeiro em cada, longe do
 * hangar), faixas de taxiamento, hangar em arco com portas de correr, prédio de operações, torre de controle,
 * combustível com mureta de contenção e caminhão-tanque, refletores do pátio, radar de vigilância, bandeira e biruta.
 * As aeronaves paradas não fazem parte do modelo: a camada aérea desenha as que existem de fato, nas vagas
 * (`AIRBASE_SLOTS`).
 */
export function buildAirbaseModel(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const H = 4.95;
  b.box(H * 2, 0.05, H * 2, '#7b7d76', [0, 0.025, 0]);
  // meio-fio em volta do terreno
  for (const sz of [-1, 1]) {
    b.box(H * 2, 0.07, 0.06, '#9a9b94', [0, 0.04, sz * (H - 0.03)]);
    b.box(0.06, 0.07, H * 2, '#9a9b94', [sz * (H - 0.03), 0.04, 0]);
  }
  // pista (ao longo de x, lado +z)
  const rz = AIRBASE_RUNWAY.z;
  b.box(9.8, 0.03, 1.95, C.asphalt, [0, 0.065, rz]);
  b.box(9.8, 0.031, 0.4, '#4a4c4e', [0, 0.066, rz + 1.12]);
  b.box(9.8, 0.031, 0.25, '#4a4c4e', [0, 0.066, rz - 1.08]);
  for (let i = 0; i < 14; i++) b.box(0.38, 0.01, 0.06, C.white, [-3.9 + i * 0.6, 0.085, rz]);
  for (const sz of [-1, 1]) b.box(9.6, 0.01, 0.04, C.white, [0, 0.085, rz + sz * 0.9]);
  // cabeceiras zebradas, faixa de toque e números da pista nas duas pontas
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i++) b.box(0.48, 0.01, 0.09, C.white, [sx * 4.55, 0.085, rz - 0.72 + i * 0.24]);
    for (const dz of [-0.45, 0.45]) b.box(0.6, 0.01, 0.16, C.white, [sx * 3.2, 0.085, rz + dz]);
    for (const dz of [-0.18, 0.18]) b.box(0.08, 0.01, 0.26, C.white, [sx * 3.85, 0.085, rz + dz]);
  }
  // luzes de borda
  for (let i = 0; i < 14; i++) for (const sz of [-1, 1]) b.box(0.05, 0.05, 0.05, i % 2 ? '#f2e6a0' : '#d65a4a', [-4.7 + i * 0.723, 0.1, rz + sz * 1.02]);
  // antena do sistema de pouso por instrumentos, além da cabeceira oeste
  b.box(0.08, 0.04, 1.4, C.metal, [-4.85, 0.13, rz]);
  for (let i = 0; i < 7; i++) strut(b, [-4.85, 0.06, rz - 0.6 + i * 0.2], [-4.85, 0.32, rz - 0.6 + i * 0.2], 0.012, C.steel, true);
  // pátio largo com as vagas (quatro, espaçadas para a envergadura do bombardeiro) e faixas de taxiamento
  b.box(8.6, 0.03, 2.55, '#55585b', [0, 0.06, 0.95]);
  b.box(8.6, 0.008, 0.04, C.yellow, [0, 0.08, 2.1]);
  for (const s of AIRBASE_SLOTS) {
    b.box(0.05, 0.008, 1.7, C.yellow, [s.x, 0.08, s.z + 0.25]);
    b.box(1.6, 0.008, 0.04, C.yellow, [s.x, 0.08, s.z - 0.85]);
    for (const sx of [-1, 1]) b.box(0.04, 0.008, 0.5, '#d9d9d2', [s.x + sx * 1.05, 0.08, s.z - 0.55]);
    // calço de roda e extintor ao lado da vaga
    b.box(0.08, 0.12, 0.08, C.red, [s.x + 0.95, 0.12, s.z - 0.75]);
  }
  // refletores do pátio (postes com luminária dupla)
  for (const x of [-4.4, 0, 4.4]) {
    strut(b, [x, 0.05, -0.75], [x, 1.5, -0.75], 0.035, C.steel, true);
    b.box(0.3, 0.06, 0.08, "#3a3d40", [x, 1.5, -0.7]);
    for (const dx of [-0.08, 0.08]) b.box(0.1, 0.05, 0.02, "#f6efc8", [x + dx, 1.47, -0.65]);
  }
  // hangar em arco (meia-cana) com o portão aberto para o pátio e portas de correr recolhidas
  const hx = -3.15;
  const hz = -2.7;
  b.box(3.2, 0.03, 3.0, '#6b6e70', [hx, 0.055, hz + 0.05]);
  b.add(cylHalf(1.45, 3.0), '#8e959b', { pos: [hx, 0.06, hz] });
  for (let i = 0; i < 8; i++) b.add(cylHalf(1.47, 0.03), '#767d83', { pos: [hx, 0.06, hz - 1.45 + i * 0.41] });
  b.box(2.5, 1.2, 0.04, '#2a2d30', [hx, 0.66, hz + 1.5]);
  for (const sx of [-1, 1]) {
    b.box(0.07, 1.42, 0.14, '#6d7378', [hx + sx * 1.33, 0.73, hz + 1.5]);
    b.box(0.6, 1.1, 0.05, '#a7adb2', [hx + sx * 1.62, 0.6, hz + 1.57]);
    for (let k = 0; k < 4; k++) b.box(0.6, 0.015, 0.055, '#8e959b', [hx + sx * 1.62, 0.2 + k * 0.28, hz + 1.57]);
  }
  a.box(1.2, 0.18, 0.02, '#ffffff', [hx, 1.38, hz + 1.48]);
  // claraboia no topo do arco e janelinhas laterais
  g.box(0.3, 0.04, 2.8, '#ffffff', [hx, 1.46, hz]);
  // prédio de operações (dois andares, janelas em fita, ar-condicionado e antenas no teto)
  const ox = 0.3;
  const oz = -3.75;
  b.box(2.0, 0.95, 1.1, '#c9c6bb', [ox, 0.5, oz]);
  b.box(2.08, 0.06, 1.18, C.concreteDark, [ox, 1.0, oz]);
  for (const y of [0.35, 0.72]) g.box(1.8, 0.16, 0.01, '#ffffff', [ox, y, oz + 0.556]);
  b.box(0.4, 0.5, 0.06, '#6d7378', [ox + 0.7, 0.3, oz + 0.57]);
  for (const dx of [-0.6, -0.2]) b.box(0.28, 0.18, 0.28, '#9aa0a6', [ox + dx, 1.12, oz - 0.1]);
  strut(b, [ox + 0.7, 1.03, oz - 0.2], [ox + 0.7, 1.6, oz - 0.2], 0.02, C.steel, true);
  b.cyl(0.14, 0.02, 0.08, '#d9d8d0', [ox + 0.35, 1.12, oz + 0.2], [0.5, 0, 0], 10);
  a.box(0.6, 0.12, 0.01, '#ffffff', [ox - 0.5, 0.9, oz + 0.556]);
  // torre de controle com base, fuste, varanda, cabine envidraçada inclinada e antena
  const tx = 2.65;
  const tz = -3.55;
  b.box(0.95, 0.7, 0.95, '#cfd2d0', [tx, 0.4, tz]);
  b.box(0.98, 0.05, 0.98, C.concreteDark, [tx, 0.77, tz]);
  b.cyl(0.24, 0.27, 1.6, '#cfd2d0', [tx, 1.55, tz], undefined, 10);
  for (let k = 0; k < 3; k++) g.box(0.08, 0.12, 0.01, '#ffffff', [tx, 1.0 + k * 0.45, tz + 0.255]);
  b.cyl(0.55, 0.42, 0.08, C.concreteDark, [tx, 2.38, tz], undefined, 12);
  g.cyl(0.54, 0.42, 0.4, '#ffffff', [tx, 2.62, tz], undefined, 12);
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2;
    b.box(0.03, 0.4, 0.03, C.concreteDark, [tx + Math.cos(ang) * 0.48, 2.62, tz + Math.sin(ang) * 0.48]);
  }
  b.cyl(0.6, 0.6, 0.06, C.roof, [tx, 2.85, tz], undefined, 12);
  strut(b, [tx, 2.88, tz], [tx, 3.4, tz], 0.025, C.steel, true);
  b.box(0.05, 0.05, 0.05, C.red, [tx, 3.42, tz]);
  railing(b, [tx - 0.58, tz - 0.58], [tx + 0.58, tz - 0.58], 2.42, 0.1, C.steel, 3);
  // combustível: dois tanques com bacia e mureta de contenção, tubulação e o caminhão-tanque
  const fx = -0.25;
  const fz = -1.95;
  b.box(2.3, 0.06, 1.15, C.concreteDark, [fx - 0.45, 0.08, fz]);
  for (const sz of [-1, 1]) b.box(2.3, 0.16, 0.06, '#9a9b94', [fx - 0.45, 0.13, fz + sz * 0.56]);
  for (const sx of [-1, 1]) b.box(0.06, 0.16, 1.15, '#9a9b94', [fx - 0.45 + sx * 1.13, 0.13, fz]);
  for (const x of [fx - 0.95, fx + 0.05]) {
    b.cyl(0.4, 0.4, 0.66, C.white, [x, 0.44, fz], undefined, 16);
    b.cyl(0.41, 0.41, 0.04, '#9a9a92', [x, 0.79, fz], undefined, 16);
    b.cyl(0.18, 0.4, 0.07, '#d9d9d2', [x, 0.84, fz], undefined, 16);
    a.box(0.36, 0.07, 0.01, '#ffffff', [x, 0.5, fz + 0.405]);
  }
  strut(b, [fx - 0.95, 0.22, fz + 0.42], [fx + 0.05, 0.22, fz + 0.42], 0.03, C.metal, true);
  strut(b, [fx + 0.05, 0.22, fz + 0.42], [fx + 0.9, 0.22, fz + 0.42], 0.03, C.metal, true);
  fuelTruck(b, a, g, 2.3, -1.9, 1.15);
  // mastro da bandeira e biruta
  strut(b, [-4.6, 0.05, 2.15], [-4.6, 1.6, 2.15], 0.03, C.steel, true);
  a.box(0.02, 0.28, 0.46, '#ffffff', [-4.6, 1.46, 2.39]);
  strut(b, [4.6, 0.05, 2.25], [4.6, 0.85, 2.25], 0.025, C.steel, true);
  b.cyl(0.06, 0.028, 0.3, '#e07a2e', [4.75, 0.82, 2.25], [0, 0, Math.PI / 2], 6);
  // radar de vigilância girando sobre o abrigo, no canto
  const rx = 4.25;
  const rzr = -4.25;
  b.box(0.55, 0.38, 0.55, '#cfd2d0', [rx, 0.24, rzr]);
  strut(b, [rx, 0.43, rzr], [rx, 1.15, rzr], 0.08, C.steel);
  const radar = layers();
  radar.body.box(0.9, 0.3, 0.04, '#d9d8d0', [0, 0.1, 0]);
  for (let i = 0; i < 6; i++) radar.body.box(0.012, 0.28, 0.05, '#9aa0a6', [-0.375 + i * 0.15, 0.1, 0.01]);
  radar.body.box(0.06, 0.06, 0.18, C.metalDark, [0, -0.02, -0.06]);
  const anims: ModelAnim[] = [{ layers: radar.build(), pivot: [rx, 1.2, rzr], motion: { kind: 'spin', axis: 'y', speed: 1.6 } }];
  return { base: l.build(), moving: null, anims, height: 3.4 };
}

// ------------------------------------------------------------------ bateria antiaérea

export function buildAaBatteryModel(): Built {
  // 13/12: bateria refeita com mais presença. Lançador alto no centro, protegido por um talude de terra com sacos de
  // areia, e radar próprio num reboque no canto (antes o radar de era caía no meio da plataforma do lançador).
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(1.9, 0.06, 1.9, C.concreteDark, [0, 0.03, 0]);
  b.cyl(0.5, 0.5, 0.02, C.concrete, [0, 0.07, 0], undefined, 16);
  // talude octogonal de terra com fiada de sacos por cima; abertura na frente (+x) para o municiamento
  for (let i = 0; i < 8; i++) {
    if (i === 0) continue;
    const ang = (i / 8) * Math.PI * 2;
    const x = Math.cos(ang) * 0.8;
    const z = Math.sin(ang) * 0.8;
    b.box(0.2, 0.2, 0.62, '#6f6a52', [x, 0.13, z], [0, -ang, 0]);
    b.box(0.12, 0.08, 0.58, C.sandbag, [x * 0.97, 0.27, z * 0.97], [0, -ang, 0]);
  }
  // placa de aviso na abertura
  b.box(0.04, 0.22, 0.04, C.steel, [0.86, 0.14, 0.3]);
  b.box(0.02, 0.1, 0.16, C.yellow, [0.86, 0.26, 0.3]);
  // pedestal do lançador
  b.cyl(0.34, 0.4, 0.18, C.oliveDark, [0, 0.15, 0], undefined, 12);
  b.cyl(0.36, 0.36, 0.03, C.metalDark, [0, 0.25, 0], undefined, 12);
  // radar de busca num reboque, no canto de trás (painel de varredura giratório no alto do mastro)
  const rx = -0.56;
  const rz = -0.56;
  b.box(0.42, 0.12, 0.28, C.olive, [rx, 0.17, rz], [0, Math.PI / 4, 0]);
  for (const [dx, dz] of [
    [-0.1, 0.1],
    [0.1, -0.1],
  ] as const)
    for (const s of [-1, 1]) b.cyl(0.06, 0.06, 0.04, C.rubber, [rx + dx + s * 0.1, 0.09, rz + dz + s * 0.1], [Math.PI / 2, Math.PI / 4, 0], 8);
  strut(b, [rx, 0.23, rz], [rx, 0.78, rz], 0.035, C.steel);
  b.box(0.12, 0.08, 0.12, C.metalDark, [rx, 0.8, rz]);
  const radar = layers();
  radar.body.box(0.05, 0.34, 0.44, '#c9ccc4', [0.03, 0.17, 0], [0, 0, 0.3]);
  radar.body.box(0.02, 0.3, 0.4, '#8f969c', [0.06, 0.17, 0], [0, 0, 0.3]);
  for (let i = 0; i < 4; i++) radar.body.box(0.025, 0.01, 0.4, '#5d6368', [0.07, 0.06 + i * 0.075, 0], [0, 0, 0.3]);
  radar.body.box(0.1, 0.08, 0.1, C.metalDark, [-0.05, 0.03, 0]);
  radar.accent.box(0.01, 0.05, 0.3, '#ffffff', [-0.02, 0.33, 0], [0, 0, 0.3]);
  // posto de comando e gerador, baixos, atrás do talude
  b.box(0.34, 0.24, 0.26, C.olive, [0.56, 0.18, -0.6], [0, -0.3, 0]);
  b.box(0.38, 0.03, 0.3, C.oliveDark, [0.56, 0.315, -0.6], [0, -0.3, 0]);
  g.box(0.12, 0.06, 0.01, '#ffffff', [0.6, 0.22, -0.465], [0, -0.3, 0]);
  strut(b, [0.66, 0.33, -0.66], [0.66, 0.85, -0.66], 0.012, C.metalDark, true);
  b.box(0.26, 0.16, 0.2, C.oliveDark, [-0.6, 0.14, 0.58], [0, 0.4, 0]);
  b.box(0.08, 0.03, 0.08, C.metalDark, [-0.62, 0.235, 0.58]);
  // mísseis de recarga em contêineres na abertura
  for (const z of [-0.36, -0.22]) b.box(0.52, 0.1, 0.11, C.oliveLight, [0.62, 0.11, z]);
  // lançador: torre giratória, braços de elevação e seis contêineres de mísseis em dois andares
  const t = layers();
  t.body.cyl(0.3, 0.32, 0.08, C.olive, [0, 0.04, 0], undefined, 12);
  t.body.box(0.36, 0.2, 0.34, C.olive, [-0.1, 0.18, 0]);
  t.body.box(0.2, 0.06, 0.3, C.oliveDark, [-0.2, 0.31, 0]);
  for (const sz of [-1, 1]) t.body.box(0.14, 0.34, 0.05, C.oliveDark, [0.02, 0.27, sz * 0.24]);
  const tilt = 0.72;
  const along = (d: number, up: number): [number, number] => [-0.02 + Math.cos(tilt) * d - Math.sin(tilt) * up, 0.42 + Math.sin(tilt) * d + Math.cos(tilt) * up];
  for (const row of [0, 1])
    for (const col of [-1, 0, 1]) {
      const [cx, cy] = along(0.22, row * 0.13 - 0.06);
      t.body.box(0.82, 0.12, 0.12, row ? C.oliveLight : C.olive, [cx, cy, col * 0.13], [0, 0, tilt]);
      const [ex, ey] = along(0.635, row * 0.13 - 0.06);
      t.body.box(0.012, 0.1, 0.1, '#2b2d30', [ex, ey, col * 0.13], [0, 0, tilt]);
    }
  // moldura do pacote e faixa com a cor da nação
  for (const d of [-0.12, 0.5]) {
    const [fx, fy] = along(d, 0.005);
    t.body.box(0.04, 0.3, 0.44, C.metalDark, [fx, fy, 0], [0, 0, tilt]);
  }
  const [sx, sy] = along(0.22, 0.13);
  t.accent.box(0.12, 0.02, 0.4, '#ffffff', [sx, sy + 0.005, 0], [0, 0, tilt]);
  t.accent.box(0.2, 0.06, 0.01, '#ffffff', [-0.1, 0.2, 0.171]);
  const anims: ModelAnim[] = [
    { layers: t.build(), pivot: [0, 0.26, 0], motion: { kind: 'swing', axis: 'y', amp: 1.1, speed: 0.35 } },
    { layers: radar.build(), pivot: [rx, 0.84, rz], motion: { kind: 'spin', axis: 'y', speed: 1.4 } },
  ];
  a.box(0.01, 0.06, 0.14, '#ffffff', [0.87, 0.26, 0.3]);
  return { base: l.build(), moving: null, anims, height: 1.25 };
}

// ------------------------------------------------------------------ silo de mísseis

export function buildMissileSiloModel(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(1.9, 0.08, 1.9, '#8a877e', [0, 0.04, 0]);
  // laje do silo e tampa blindada em duas folhas
  b.cyl(0.62, 0.66, 0.16, C.concrete, [0, 0.16, 0.1], undefined, 16);
  b.cyl(0.46, 0.46, 0.02, '#2a2b2c', [0, 0.25, 0.1], undefined, 16);
  // tampa blindada em duas folhas articuladas (animadas: abrem para o míssil subir)
  const hatch: NonNullable<BuildingModel['hatch']> = [];
  for (const sx of [-1, 1] as const) {
    const leaf = layers();
    // no referencial da dobradiça (borda de fora da folha): a folha se estende para o centro
    leaf.body.box(0.46, 0.08, 0.92, '#6b6f70', [-sx * 0.23, 0, 0]);
    for (let i = 0; i < 3; i++) leaf.body.box(0.44, 0.012, 0.03, '#55595a', [-sx * 0.23, 0.045, -0.3 + i * 0.3]);
    // faixas de alerta na borda que encontra a outra folha e as dobradiças
    leaf.body.box(0.05, 0.085, 0.92, C.yellow, [-sx * 0.435, 0, 0]);
    for (const z of [-0.3, 0.3]) leaf.body.cyl(0.03, 0.03, 0.12, C.metalDark, [0, -0.01, z], [Math.PI / 2, 0, 0], 8);
    hatch.push({ layers: leaf.build(), pivot: [sx * 0.465, 0.29, 0.1], side: sx });
  }
  for (let i = 0; i < 6; i++) b.box(0.18, 0.01, 0.05, i % 2 ? C.yellow : '#2b2d30', [-0.45 + i * 0.18, 0.245, 0.74]);
  // trilhos de abertura da tampa
  for (const sz of [-0.3, 0.5]) b.box(1.6, 0.03, 0.05, C.metal, [0, 0.1, sz]);
  // respiros e bunker de controle semienterrado
  for (const x of [-0.7, 0.7]) {
    b.cyl(0.06, 0.06, 0.3, C.metalDark, [x, 0.22, -0.55], undefined, 8);
    b.cyl(0.09, 0.09, 0.03, C.metalDark, [x, 0.38, -0.55], undefined, 8);
  }
  b.box(0.7, 0.28, 0.4, C.concreteDark, [0, 0.2, -0.7]);
  b.box(0.76, 0.05, 0.46, C.concrete, [0, 0.36, -0.7]);
  g.box(0.3, 0.06, 0.01, '#ffffff', [0, 0.26, -0.495]);
  a.box(0.3, 0.04, 0.01, '#ffffff', [0, 0.16, -0.495]);
  // cerca e luz de alerta
  railing(b, [-0.9, -0.9], [0.9, -0.9], 0.08, 0.3, C.steel, 4);
  railing(b, [-0.9, 0.9], [0.9, 0.9], 0.08, 0.3, C.steel, 4);
  railing(b, [-0.9, -0.9], [-0.9, 0.9], 0.08, 0.3, C.steel, 4);
  railing(b, [0.9, -0.9], [0.9, 0.9], 0.08, 0.3, C.steel, 4);
  strut(b, [0.75, 0.08, 0.75], [0.75, 0.75, 0.75], 0.03, C.steel, true);
  b.box(0.06, 0.06, 0.06, C.red, [0.75, 0.78, 0.75]);
  const ant = layers();
  ant.body.box(0.24, 0.02, 0.02, C.steel, [0, 0, 0]);
  ant.body.box(0.02, 0.02, 0.2, C.steel, [0, 0, 0]);
  const anims: ModelAnim[] = [{ layers: ant.build(), pivot: [0, 0.48, -0.7], motion: { kind: 'spin', axis: 'y', speed: 0.8 } }];
  strut(b, [0, 0.38, -0.7], [0, 0.48, -0.7], 0.02, C.steel, true);
  return { base: l.build(), moving: null, anims, hatch, height: 0.9 };
}

// ------------------------------------------------------------------ em voo

/** Aumento dos caças em voo em relação ao tamanho original (no pátio, a camada aérea desfaz para caber na vaga). */
export const FIGHTER_SCALE = 1.45;

export type AirKind = 'fighter' | 'gripen' | 'bomber' | 'recon' | 'transport' | 'transport2' | 'airlifter';

/** Modelo completo de uma aeronave: camadas, trem de pouso, âncoras e a escala de voo. */
export interface Airframe extends AircraftBuild {
  /** escala aplicada ao modelo desenhado (as âncoras já vêm nela) */
  scale: number;
  /** ponta da asa (x, y), do vértice mais afastado do eixo: luzes de navegação */
  tipX: number;
  tipY: number;
}

const airframes = new Map<AirKind, Airframe>();
/** Desenho de cada aeronave (`aircraft.ts`) e a escala de voo (o tamanho dos modelos anteriores). */
const AIRFRAMES: Record<AirKind, { build: () => AircraftBuild; scale: number }> = {
  fighter: { build: buildLightFighter, scale: 0.85 * FIGHTER_SCALE },
  gripen: { build: buildDeltaFighter, scale: 0.82 * FIGHTER_SCALE },
  recon: { build: buildReconUav, scale: 1 },
  bomber: { build: buildBomber, scale: 1.3 },
  transport: { build: buildTurbopropCargo, scale: 1.7 },
  transport2: { build: buildHeavyCargo, scale: 2.0 },
  airlifter: { build: buildStrategicAirlifter, scale: 2.0 },
};

/** Aeronave completa, em cache (a mesma geometria para todas as instâncias). */
export function airframe(kind: AirKind): Airframe {
  let f = airframes.get(kind);
  if (!f) {
    const n = AIRFRAMES[kind];
    const m = n.build();
    const k = n.scale;
    const sc = (v: [number, number, number]): [number, number, number] => [v[0] * k, v[1] * k, v[2] * k];
    f = {
      layers: scaled(m.layers, k),
      gear: scaled(m.gear, k),
      anchors: { nozzles: m.anchors.nozzles.map(sc), tipZ: m.anchors.tipZ * k, fin: sc(m.anchors.fin), gearDrop: m.anchors.gearDrop * k },
      scale: k,
      tipX: 0,
      tipY: 0,
    };
    // x da ponta da asa (o vértice mais afastado do eixo): onde vão as luzes de navegação
    const pos = f.layers.body.getAttribute('position');
    let far = -1;
    for (let i = 0; i < pos.count; i++) {
      const z = Math.abs(pos.getZ(i));
      if (z > far) [far, f.tipX, f.tipY] = [z, pos.getX(i), pos.getY(i)];
    }
    airframes.set(kind, f);
  }
  return f;
}

/** Aeronave em voo (nariz para +x), com a cor da nação nas marcas. */
export function aircraftModel(type: AirKind): ModelLayers {
  return airframe(type).layers;
}

/**
 * Míssil (ponta para +x). A 1ª geração é o balístico simples com aletas; a 2ª, o míssil pesado do
 * lançador eretor: corpo mais grosso e longo em seções, ogiva escura, asas cruciformes no meio do
 * corpo e aletas de cauda largas, faixas de alerta e tubeira aparente.
 */
export function missileModel(gen = 1): ModelLayers {
  if (gen >= 2) return heavyMissile();
  const l = layers();
  const { body: b, accent: a } = l;
  b.cyl(0.07, 0.07, 0.9, '#d9d8d0', [0, 0, 0], [0, 0, Math.PI / 2], 10);
  b.cyl(0, 0.07, 0.25, '#4a4d50', [0.57, 0, 0], [0, 0, -Math.PI / 2], 10);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    b.box(0.16, 0.012, 0.12, '#4a4d50', [-0.38, Math.sin(ang) * 0.1, Math.cos(ang) * 0.1], [ang, 0, 0]);
  }
  a.cyl(0.072, 0.072, 0.06, '#ffffff', [0.2, 0, 0], [0, 0, Math.PI / 2], 10);
  return l.build();
}

/**
 * Míssil de cruzeiro do Submarino Lançador (03/11): corpo cinza fino com ogiva escura, asas retas abertas no meio,
 * entrada de ar embaixo e cauda em cruz; `booster` acrescenta o propulsor de saída (some depois de soltar).
 */
export function cruiseMissileModel(booster: boolean): ModelLayers {
  const l = layers();
  const { body: b, accent: a } = l;
  const X: V3r = [0, 0, Math.PI / 2];
  if (booster) {
    b.cyl(0.075, 0.075, 0.3, '#3f4347', [-0.58, 0, 0], X, 10);
    b.cyl(0.06, 0.075, 0.06, '#26282b', [-0.76, 0, 0], X, 10);
    return l.build();
  }
  b.cyl(0.06, 0.06, 0.82, '#a9adb0', [0, 0, 0], X, 10);
  b.cyl(0.012, 0.06, 0.16, '#3d4044', [0.49, 0, 0], [0, 0, -Math.PI / 2], 10);
  // asas retas abertas e entrada de ar ventral
  b.box(0.12, 0.012, 0.7, '#8e9396', [0.02, 0.02, 0]);
  b.box(0.16, 0.05, 0.06, '#5b6064', [-0.15, -0.065, 0]);
  // cauda em cruz
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    b.box(0.1, 0.01, 0.1, '#5b6064', [-0.36, Math.sin(ang) * 0.08, Math.cos(ang) * 0.08], [ang, 0, 0]);
  }
  a.cyl(0.062, 0.062, 0.05, '#ffffff', [0.22, 0, 0], X, 10);
  return l.build();
}

function heavyMissile(): ModelLayers {
  const l = layers();
  const { body: b, accent: a } = l;
  const X: V3r = [0, 0, Math.PI / 2];
  const tip: V3r = [0, 0, -Math.PI / 2];
  // corpo em três seções (a do meio um pouco mais clara), com anéis de junção
  b.cyl(0.1, 0.1, 0.46, '#e4e2d8', [-0.3, 0, 0], X, 14);
  b.cyl(0.1, 0.1, 0.4, '#efede5', [0.13, 0, 0], X, 14);
  b.cyl(0.1, 0.1, 0.24, '#e4e2d8', [0.45, 0, 0], X, 14);
  for (const x of [-0.07, 0.33]) b.cyl(0.104, 0.104, 0.02, '#9fa19c', [x, 0, 0], X, 14);
  // ogiva escura (radome) em dois cones e ponta metálica
  b.cyl(0.07, 0.1, 0.16, '#3d4044', [0.65, 0, 0], tip, 14);
  b.cyl(0.012, 0.07, 0.17, '#2c2e31', [0.815, 0, 0], tip, 14);
  // tubeira e saia traseira
  b.cyl(0.1, 0.085, 0.05, '#7d8084', [-0.555, 0, 0], X, 14);
  b.cyl(0.075, 0.06, 0.07, '#3a3c3f', [-0.61, 0, 0], X, 12);
  // asas cruciformes no meio do corpo (trapezoidais: corda maior junto ao corpo). O giro em x é -ang: assim o eixo z
  // da placa (a envergadura) aponta para (sen ang, cos ang), a mesma direção em que ela é posta, e a placa sai do corpo
  // em vez de ficar de lado, solta no ar
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const cy = Math.sin(ang);
    const cz = Math.cos(ang);
    b.box(0.26, 0.012, 0.13, '#cfcdc4', [0.08, cy * 0.16, cz * 0.16], [-ang, 0, 0]);
    b.box(0.16, 0.012, 0.09, '#cfcdc4', [0.1, cy * 0.27, cz * 0.27], [-ang, 0, 0]);
    // aletas de cauda, maiores, alinhadas com as asas
    b.box(0.22, 0.014, 0.16, '#5b5f63', [-0.47, cy * 0.17, cz * 0.17], [-ang, 0, 0]);
    b.box(0.12, 0.014, 0.08, '#5b5f63', [-0.5, cy * 0.29, cz * 0.29], [-ang, 0, 0]);
  }
  // calhas de cabos e janelas de acesso
  b.box(0.7, 0.025, 0.03, '#b9b8b0', [0.0, 0.098, 0]);
  for (const x of [-0.35, -0.2, 0.25]) b.box(0.05, 0.03, 0.02, '#8e8f8a', [x, 0, 0.099]);
  // faixas de alerta e marcas da nação
  b.cyl(0.102, 0.102, 0.035, '#d6a31f', [0.55, 0, 0], X, 14);
  b.cyl(0.102, 0.102, 0.035, '#1f2022', [0.515, 0, 0], X, 14);
  a.cyl(0.103, 0.103, 0.08, '#ffffff', [-0.18, 0, 0], X, 14);
  return l.build();
}

type V3r = [number, number, number];

/** Meia-cana (arco do hangar) de raio r e comprimento len ao longo de z, apoiada em y = 0. */
function cylHalf(r: number, len: number): THREE.BufferGeometry {
  // meia-cana fechada nas pontas: arco no plano xy extrudado ao longo de z
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.absarc(0, 0, r, Math.PI, 0, true);
  shape.lineTo(-r, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 14 });
  g.translate(0, 0, -len / 2);
  return g;
}

// ------------------------------------------------------------------ centro de pesquisa militar

/**
 * Centro de Pesquisa Militar (2×2), campus em low poly:
 * - laboratório de três andares escalonados, fachada de vidro com montantes, átrio envidraçado na esquina e mastro
 *   com luz na cor da nação; máquinas no telhado;
 * - radome (esfera de radar) sobre torre treliçada: o ponto mais alto, reconhecível de longe;
 * - túnel de vento (tubo com bocal de entrada e casa do ventilador) em cavaletes;
 * - plataforma de testes com míssil inclinado no lançador e muro defletor;
 * - antena parabólica girando, caminhos, cerca e cancela.
 */
export function buildResearchCenterModel(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.9, 0.06, 3.9, '#8a877e', [0, 0.03, 0]);
  // caminhos e pátio
  b.box(3.7, 0.012, 0.42, '#6d6a63', [0, 0.066, 0.42]);
  b.box(0.42, 0.012, 1.5, '#6d6a63', [0.35, 0.066, 1.2]);
  // cerca com cancela na frente
  railing(b, [-1.9, -1.9], [1.9, -1.9], 0.06, 0.26, '#a7adb2', 6);
  railing(b, [-1.9, -1.9], [-1.9, 1.9], 0.06, 0.26, '#a7adb2', 6);
  railing(b, [1.9, -1.9], [1.9, 1.9], 0.06, 0.26, '#a7adb2', 6);
  railing(b, [-1.9, 1.9], [0.1, 1.9], 0.06, 0.26, '#a7adb2', 4);
  railing(b, [0.6, 1.9], [1.9, 1.9], 0.06, 0.26, '#a7adb2', 3);
  b.box(0.12, 0.3, 0.12, '#5f6467', [0.12, 0.18, 1.9]);
  a.box(0.48, 0.04, 0.04, '#ffffff', [0.38, 0.3, 1.9]);

  // --- laboratório: dois andares + terceiro recuado
  const [lx, lz] = [-0.75, -1.2];
  b.box(2.3, 1.2, 1.35, C.concreteLight, [lx, 0.66, lz]);
  for (const y of [0.42, 0.92]) g.box(2.12, 0.3, 0.02, '#ffffff', [lx, y, lz + 0.685]);
  for (const y of [0.26, 0.76, 1.24]) b.box(2.34, 0.05, 0.09, C.concreteDark, [lx, y, lz + 0.68]);
  for (let i = 0; i <= 7; i++) b.box(0.035, 1.15, 0.05, '#6b7177', [lx - 1.07 + i * 0.306, 0.68, lz + 0.69]);
  b.box(2.36, 0.07, 1.41, C.roof, [lx, 1.29, lz]);
  b.box(1.5, 0.48, 0.85, C.concrete, [lx - 0.25, 1.56, lz - 0.2]);
  g.box(1.38, 0.24, 0.02, '#ffffff', [lx - 0.25, 1.58, lz + 0.23]);
  b.box(1.56, 0.06, 0.9, C.roof, [lx - 0.25, 1.83, lz - 0.2]);
  a.box(1.56, 0.08, 0.02, '#ffffff', [lx - 0.25, 1.75, lz + 0.235]);
  // máquinas no telhado e mastro com luz
  for (const x of [0.15, 0.45]) b.box(0.24, 0.18, 0.32, C.steel, [lx + x, 1.42, lz - 0.35]);
  b.cyl(0.1, 0.1, 0.06, '#40454b', [lx + 0.3, 1.52, lz - 0.35], undefined, 10);
  strut(b, [lx - 0.8, 1.86, lz - 0.3], [lx - 0.8, 2.45, lz - 0.3], 0.02, C.steel);
  a.sphere(0.05, '#ffffff', [lx - 0.8, 2.47, lz - 0.3], undefined, 6);
  // átrio envidraçado na esquina e marquise da entrada
  g.box(0.5, 0.96, 0.56, '#ffffff', [lx + 1.42, 0.55, lz + 0.35]);
  for (const [dx, dz] of [
    [-0.26, 0.29],
    [0.26, 0.29],
    [0.26, -0.29],
  ] as const) b.box(0.06, 1.0, 0.06, C.concreteLight, [lx + 1.42 + dx, 0.56, lz + 0.35 + dz]);
  b.box(0.62, 0.07, 0.68, C.concreteLight, [lx + 1.42, 1.08, lz + 0.35]);
  b.box(0.5, 0.03, 0.02, C.concreteDark, [lx + 1.42, 0.56, lz + 0.64]);
  b.box(0.75, 0.04, 0.38, C.metalDark, [lx + 0.2, 0.55, lz + 0.88]);
  for (const x of [-0.12, 0.52]) b.cyl(0.025, 0.025, 0.5, C.metalDark, [lx + x, 0.3, lz + 1.03], undefined, 6);

  // --- radome sobre torre treliçada
  const [rx, rz] = [1.3, -1.3];
  const H = 1.35;
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) strut(b, [rx + sx * 0.32, 0.06, rz + sz * 0.32], [rx + sx * 0.16, H, rz + sz * 0.16], 0.03, C.steel);
  for (const y of [0.45, 0.9]) {
    const w = 0.32 - (0.16 * y) / H;
    b.box(w * 2, 0.03, 0.03, C.steel, [rx, y, rz - w]);
    b.box(w * 2, 0.03, 0.03, C.steel, [rx, y, rz + w]);
    b.box(0.03, 0.03, w * 2, C.steel, [rx - w, y, rz]);
    b.box(0.03, 0.03, w * 2, C.steel, [rx + w, y, rz]);
  }
  b.box(0.52, 0.06, 0.52, C.metalDark, [rx, H + 0.03, rz]);
  b.sphere(0.44, '#e9eae6', [rx, H + 0.44, rz], undefined, 14);
  a.cyl(0.36, 0.36, 0.05, '#ffffff', [rx, H + 0.14, rz], undefined, 14);

  // --- túnel de vento em cavaletes, na lateral (no sentido da profundidade, sem tapar a fachada)
  const wx = -1.4;
  const ty = 0.42;
  const along: [number, number, number] = [Math.PI / 2, 0, 0];
  b.cyl(0.24, 0.24, 1.35, '#b9bdbf', [wx, ty, 0.62], along, 12);
  b.cyl(0.42, 0.24, 0.42, '#b9bdbf', [wx, ty, 1.5], along, 12);
  b.cyl(0.36, 0.36, 0.03, '#2d3136', [wx, ty, 1.715], along, 12);
  b.box(0.62, 0.62, 0.55, C.concrete, [wx, 0.37, -0.25]);
  for (const dy of [-0.15, 0, 0.15]) b.box(0.5, 0.06, 0.02, '#5c6166', [wx, 0.37 + dy, 0.03]);
  for (const z of [0.2, 0.7, 1.2]) {
    b.box(0.36, ty - 0.2, 0.06, C.metalDark, [wx, (ty - 0.2) / 2 + 0.06, z]);
    b.box(0.4, 0.04, 0.26, C.metalDark, [wx, ty - 0.22, z]);
  }
  a.cyl(0.25, 0.25, 0.08, '#ffffff', [wx, ty, 0.9], along, 12);

  // --- plataforma de testes (frente à direita): lançador com míssil inclinado e muro defletor
  const [px, pz] = [1.15, 1.25];
  b.box(1.1, 0.05, 0.9, '#76726a', [px, 0.08, pz]);
  b.box(0.08, 0.55, 0.8, C.concrete, [px - 0.5, 0.35, pz]);
  b.box(0.6, 0.14, 0.36, C.oliveDark, [px, 0.18, pz]);
  b.box(0.12, 0.25, 0.12, C.olive, [px - 0.12, 0.35, pz]);
  const tilt = 0.65;
  b.box(0.95, 0.06, 0.14, C.olive, [px + 0.12, 0.5, pz], [0, 0, tilt]);
  b.cyl(0.055, 0.055, 0.8, '#e3e4df', [px + 0.14, 0.6, pz], [0, 0, tilt - Math.PI / 2], 10);
  b.cyl(0.0, 0.055, 0.16, '#e3e4df', [px + 0.14 + Math.cos(tilt) * 0.48, 0.6 + Math.sin(tilt) * 0.48, pz], [0, 0, tilt - Math.PI / 2], 10);
  a.cyl(0.058, 0.058, 0.06, '#ffffff', [px + 0.14 + Math.cos(tilt) * 0.2, 0.6 + Math.sin(tilt) * 0.2, pz], [0, 0, tilt - Math.PI / 2], 10);
  // biruta
  strut(b, [1.75, 0.06, 0.35], [1.75, 0.95, 0.35], 0.02, C.steel);
  b.cyl(0.02, 0.06, 0.26, '#d9772e', [1.62, 0.9, 0.35], [0, 0, Math.PI / 2], 8);

  // --- antena parabólica (gira devagar acompanhando os ensaios)
  b.cyl(0.1, 0.13, 0.32, C.metal, [-0.15, 0.22, 0.75], undefined, 8);
  const dish = layers();
  const bowl = new THREE.LatheGeometry(
    [
      [0.02, 0],
      [0.22, 0.03],
      [0.4, 0.1],
      [0.5, 0.18],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    14,
  );
  bowl.deleteAttribute('normal');
  dish.body.cyl(0.035, 0.035, 0.3, C.metalDark, [0, 0.15, 0], undefined, 6);
  dish.body.add(bowl, '#e2e3df', { pos: [0, 0.35, 0], rot: [0, 0, -0.75] });
  dish.body.add(new THREE.LatheGeometry([new THREE.Vector2(0.48, 0.18), new THREE.Vector2(0.4, 0.1), new THREE.Vector2(0.22, 0.03), new THREE.Vector2(0.02, 0)], 14), '#c9cbc7', {
    pos: [0, 0.35, 0],
    rot: [0, 0, -0.75],
  });
  dish.body.cyl(0.012, 0.012, 0.45, C.metalDark, [0.17, 0.52, 0], [0, 0, -0.75], 4);
  const anims: ModelAnim[] = [{ layers: dish.build(), pivot: [-0.15, 0.38, 0.75], motion: { kind: 'spin', axis: 'y', speed: 0.35 } }];
  return { base: l.build(), moving: null, anims, height: 1.85 };
}
