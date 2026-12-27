import { epochArmyOf } from './models/epochSoldier.ts';
import * as THREE from 'three';
import { UNITS, type UnitType } from '../../../shared/sim/config.ts';
import { HealthBar, selectionRing } from './HealthBar.ts';
import type { SquadSource } from './SquadBatch.ts';
import { accentMaterial, bodyMaterial, charredMaterial, climateUniforms, eraUnitBodyMaterial, eraUnitCamoMaterial, unitGlassMaterial, unitPartMaterial } from './materials.ts';
import { layers, type ModelLayers } from './models/kit.ts';
import { platePose, type TrackLoop } from './models/trackLoop.ts';
import { epochEquipment, hasEpochEquipment } from './models/epochEquipment.ts';
import { unitModel, unitModelKey, type UnitModel } from './models/unitModels.ts';
import { turretOf, type MainBattery } from './models/epochBattleship.ts';
import { LEG, LEG_SIDE, NECK, WEAPON_PROFILES, type SoldierMotion, type SoldierPose, type WeaponProfile } from './models/soldiers.ts';
import { poseArm } from './armRig.ts';
import { bend, DrapeData, LOOSE, plumbAngle, SoldierDrape, thighAngle } from './drape.ts';
import { BOLT_DELAY, boltGrip, boltHand, boltOpen } from './boltCycle.ts';
import { footAt, gaitFor, hipReach, smoothstep, solveLeg, spring, type FootPose, type Gait, type LegAngles } from './squadGait.ts';
import type { ModId } from '../../../shared/sim/modernization.ts';
import { Pennant } from './pennant.ts';
import { factionColor, sharedGeometry, sharedMaterial } from './palette.ts';
import type { TrackMarks } from './TrackMarks.ts';
import type { SandField } from './sandField.ts';
import { WATER } from './water/waves.ts';
import { SHIP_PROFILES, ShipFloat, type ShipClass } from './water/ShipFloat.ts';
import { waterField } from './water/WaterField.ts';
import { contactsFor, FLAT_GROUND, VEHICLE_PROFILES, VehicleMotion, vehicleClass, type VehicleGround } from './vehicleMotion.ts';
import { CargoChutes, SquadChutes } from './parachute.ts';
import { MgRig } from './mgRig.ts';
import { TowedRig, type TowedFrame } from './towedRig.ts';
import { DriverRig } from './driverRig.ts';

/** Corpo e arma durante o ferrolho: a arma tomba para o lado da mão, o cano cede e a cabeça levanta um pouco. */
const BOLT_WORK = { cant: 0.13, dip: 0.05, pull: 0.012, nod: 0.05 };
/**
 * Balanço lateral da arma na marcha (19/12): amplitudes no pico do apoio (rad e u), corte na corrida e mirando, e a
 * frequência da mola em relação à da arma (`WEAPON_PROFILES.freq`). A maleta do espião pende do braço esticado e balança
 * menos (`hanging`), senão a mão sai do alcance. Só visual.
 */
export const SWAY = { yaw: 0.18, cant: 0.12, slide: 0.016, runCut: 0.4, aiming: 0.3, freq: 1.3, hanging: 0.45 };

/**
 * Tiro de um soldado: boca e direção da arma no mundo, a arma (perfil) e a posição dele na esquadra. Quem desenha uma
 * rajada devolve quantos tiros e o intervalo (s): cada um dá o seu coice.
 */
export type SquadShot = (pos: THREE.Vector3, dir: THREE.Vector3, weapon: WeaponProfile, index: number) => { rounds: number; gap: number } | void;

/** Força do coice de cada tiro da rajada depois do primeiro (o corpo já está empurrado). */
const BURST_KICK = 0.6;
/** Quanto a arma recua no ombro, no máximo (rajadas somam). */
const MAX_BACK = 0.055;

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const footW = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const plateAt = { x: 0, y: 0, angle: 0 };
const steerQ = new THREE.Quaternion();
/** Comprimento de um ciclo de passada dos soldados (unidades do mundo). */
const STRIDE = 1.1;
/** Rascunhos da pose dos soldados (sem criar objetos a cada quadro). A passada sai da velocidade: `squadGait.ts`. */
const gait = {} as Gait;
/**
 * Joelho no chão (sniper e observador, 17/12): pé esquerdo à frente (tornozelo em `front`), o direito atrás apoiado na
 * ponta (`back`, a `toeY` do chão, `toePitch` com o calcanhar para cima) e o quadril em `hip`: a perna direita dobra até
 * o joelho quase tocar o chão (a mesma cinemática inversa da marcha).
 */
const KNEEL = { front: 0.2, back: -0.27, toeY: 0.088, toePitch: -1.05, hip: 0.335 };
/** Sentado atrás da metralhadora (23/12): quadril no chão, joelhos meio dobrados e as pernas abertas em volta do tripé. */
const SIT = { hip: 0.105, foot: 0.4, splay: 0.36, lean: 0.12 };
const splayM = new THREE.Matrix4();
const placeM = new THREE.Matrix4();
/** Municiador da metralhadora: joelho no chão e sentado no calcanhar, mais baixo que o `KNEEL` (a arma aparece por cima dele). */
const HEEL: typeof KNEEL = { front: 0.19, back: -0.12, toeY: 0.072, toePitch: -1.2, hip: 0.27 };

/** Segundos em que os caídos ficam no campo antes de sumir na terra (Grande Guerra). */
const BODY_REST = 7;
/** Queda de um soldado (25/12): espera, para onde ele cai (rad, no rumo dele), quanto dura e o que já passou. */
interface SoldierFall {
  t: number;
  delay: number;
  dir: number;
  secs: number;
  /** Jogado pela explosão: para onde (chão, no referencial do corpo), a que altura e em quanto tempo. */
  toss?: { x: number; z: number; h: number; secs: number };
}
const soldierFall = (heavy = false): SoldierFall => {
  // cede para a frente ou de lado (de costas, o fuzil ficava apontado para o céu). Nunca dois no mesmo instante. Quem leva a metralhadora
  // no ombro (`heavy`) cai de lado, para a arma deitar no chão com ele
  const r = Math.random();
  const side = Math.random() < 0.5 ? -1 : 1;
  return { t: 0, delay: Math.random() * 0.55, dir: heavy ? side * (1.4 + Math.random() * 0.3) : r < 0.5 ? side * Math.random() * 0.6 : side * (1.1 + Math.random() * 0.7), secs: 0.75 + Math.random() * 0.3 };
};
/** Primeiro os joelhos dobram; já no chão, as pernas se estendem quase todas. */
const kneesGive = (f: SoldierFall): number => {
  const u = (f.t - f.delay) / f.secs;
  if (f.toss) return 0.35 * smoothstep(0, 0.5, u);
  return 0.85 * smoothstep(0, 0.45, u) * (1 - 0.72 * smoothstep(0.6, 1.25, u));
};
/**
 * Apanhado por uma explosão (26/12): sai do chão empurrado para longe dela, e não cede sobre os joelhos. `angle` é a direção
 * para onde vai, no referencial do corpo; `power` 0..1. Curto e baixo de propósito: é peso, não acrobacia.
 */
export const soldierThrown = (angle: number, power: number): SoldierFall => {
  const a = angle + (Math.random() - 0.5) * 1.3;
  const k = power * (0.6 + Math.random() * 0.5);
  return { t: 0, delay: Math.random() * 0.05, dir: a, secs: 0.5 + 0.2 * k, toss: { x: Math.cos(a) * 1.3 * k, z: Math.sin(a) * 1.3 * k, h: 0.75 * k, secs: 0.42 + 0.3 * k } };
};
const fallM = new THREE.Matrix4();
const fallQ = new THREE.Quaternion();
const fallAxis = new THREE.Vector3();
/** O corpo gira em torno dos joelhos, devagar no começo e depressa no fim, e assenta com um tremor pequeno. */
function layDown(f: SoldierFall, x: number, z: number): THREE.Matrix4 {
  const u = Math.max(0, (f.t - f.delay) / f.secs - 0.18) / 0.82;
  const down = u < 1 ? u ** 2.3 : 1 - 0.045 * Math.exp(-(u - 1) * 7) * Math.sin((u - 1) * 16);
  // eixo deitado no chão, perpendicular à direção da queda (cair para +x é girar em −z)
  fallAxis.set(Math.sin(f.dir), 0, -Math.cos(f.dir));
  fallQ.setFromAxisAngle(fallAxis, down * 1.5);
  let [ox, oz, oy] = [0, 0, 0];
  if (f.toss) {
    const k = Math.min(1, Math.max(0, f.t - f.delay) / f.toss.secs);
    // no fim ainda escorrega um palmo
    const slide = 0.82 * k + 0.18 * (1 - Math.exp(-Math.max(0, f.t - f.delay - f.toss.secs * 0.8) * 5));
    [ox, oz, oy] = [f.toss.x * slide, f.toss.z * slide, f.toss.h * 4 * k * (1 - k)];
  }
  return fallM
    .makeTranslation(x + ox, 0.075 * Math.min(1, down) + oy, z + oz)
    .multiply(tmpM.makeRotationFromQuaternion(fallQ))
    .multiply(legM.makeTranslation(-x, 0, -z));
}

const feet: [FootPose, FootPose] = [{ x: 0, y: 0, pitch: 0, planted: true }, { x: 0, y: 0, pitch: 0, planted: true }];
const leg: LegAngles = { thigh: 0, shin: 0 };
const tmpE = new THREE.Euler();
const torsoM = new THREE.Matrix4();
const armsM = new THREE.Matrix4();
const shoulderM = new THREE.Matrix4();
const headM = new THREE.Matrix4();
const pelvisM = new THREE.Matrix4();
const legM = new THREE.Matrix4();
const upperM = new THREE.Matrix4();
const foreM = new THREE.Matrix4();
const handM = new THREE.Matrix4();
// pano dos trajes largos: chão, peça e osso seguinte; o lugar mais solto de cada peça, no referencial dela
const groundM = new THREE.Matrix4();
const clothM = new THREE.Matrix4();
const limbM = new THREE.Matrix4();
const thighAt: [number, number] = [0, 0];
const CLOTH_AT = { torso: [0, -0.1, 0], head: [-0.07, 0.12, 0], arm: [0.1, 0, 0], knee: [0, -0.18, 0], shin: [0, -0.1, 0] } as const;
const clav = { x: 0, y: 0, z: 0 };

/**
 * Jeito de um soldado (13/12): variação pequena e fixa, tirada de uma semente (o mesmo soldado é sempre igual). Ombro
 * mais caído ou mais alto, cabeça um pouco de lado, base mais aberta, arma um tanto mais alta ou baixa na marcha e o
 * próprio tempo da respiração e da troca de apoio. Todos dentro do mesmo padrão: nenhum fica torto ou inquieto.
 */
function personaOf(seed: number): { slump: number; tilt: number; width: number; carry: number; tempo: number; shrug: number } {
  const r = (k: number) => {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
  };
  return { slump: r(1) * 0.03, tilt: r(2) * 0.06, width: r(3) * 0.012, carry: r(4) * 0.06, tempo: 1 + r(5) * 0.12, shrug: r(6) * 0.006 };
}

/**
 * Peças visíveis de cada pacote de modernização (Fase 5): saias de blindagem, mastro de rádio,
 * cabeça de mira térmica, escapamento do motor novo e telêmetro. O equipamento de cada unidade
 * fica reconhecível em campo, mesmo sem selecioná-la.
 * 06/12: as peças são montadas com o kit (cores de vértice, material da era, como o casco) e assentam nas medidas
 * reais do veículo: as saias por fora das esteiras, colando no para-lama; as placas na lateral do casco; o rádio e o
 * escapamento no teto. Antes, a caixa do casco contava retrovisores e antenas e as placas ficavam soltas no ar.
 * Esquadras de infantaria não ganham peça (os soldados já usam colete e rádio; uma peça fixa no meio da esquadra
 * flutuaria entre eles).
 */
function equipmentParts(type: UnitType, mods: readonly ModId[], fit: EquipmentFit, era: number): THREE.Object3D[] {
  const vehicle = UNITS[type].armor === 'vehicle';
  if (!vehicle || !mods.length) return [];
  const key = `${unitModelKey(type, era)}|${[...mods].sort().join(',')}`;
  let built = equipmentCache.get(key);
  if (!built) {
    const hull = layers();
    const tur = layers();
    const plate = '#4b5143';
    const dark = '#2b2f2c';
    const { min, max } = fit.hull;
    const len = max.x - min.x;
    // na torre (gira com ela); sem torre, sobre o convés
    const top = fit.turretTop;
    const onTop = top ? tur : hull;
    const [tx, ty] = top ?? [max.x * 0.3, fit.deck, 0];
    for (const id of mods) {
      // navios: só rádio e sensores (placas e escapamento de veículo terrestre não cabem no casco)
      if (UNITS[type].naval && (id === 'composite_armor' || id === 'efficient_engine')) continue;
      if (id === 'composite_armor') {
        if (fit.tracks) {
          // saias aparafusadas por fora das esteiras, presas na borda do para-lama, cobrindo o ramo de cima
          const tr = fit.tracks;
          const L = tr.length * 0.86;
          const n = Math.max(3, Math.round(L / 0.36));
          const w = L / n - 0.025;
          const z = tr.gauge + tr.width / 2 + 0.07;
          for (const sz of [-1, 1]) {
            hull.body.box(L + 0.04, 0.035, 0.1, dark, [0, tr.height + 0.02, sz * (z - 0.03)]);
            for (let k = 0; k < n; k++) {
              const x = -L / 2 + (k + 0.5) * (L / n);
              hull.body.box(w, 0.2, 0.04, k % 2 ? plate : '#555c4a', [x, tr.height - 0.08, sz * z]);
              for (const dx of [-w / 2 + 0.04, w / 2 - 0.04]) hull.body.box(0.024, 0.024, 0.02, dark, [x + dx, tr.height - 0.01, sz * (z + 0.025)]);
            }
          }
        } else {
          // blocos de blindagem reativa colados na lateral do casco, numa fileira acima das rodas
          const n = Math.max(3, Math.round((len * 0.7) / 0.2));
          const x0 = min.x + len * 0.12;
          const step = (len * 0.7) / n;
          const y = fit.deck - 0.22;
          for (let k = 0; k < n; k++) {
            const x = x0 + (k + 0.5) * step;
            const z = fit.hullSide(x, y);
            if (z === null) continue;
            for (const sz of [-1, 1]) hull.body.box(step - 0.025, 0.12, 0.06, k % 2 ? plate : '#555c4a', [x, y, sz * (z + 0.028)]);
          }
        }
      } else if (id === 'digital_radio') {
        // mastro de rádio na base, na quina de trás do teto
        const x = min.x + len * 0.12;
        const z = fit.deckSide * 0.72;
        const y = fit.hullTop(x, z) ?? fit.deck;
        hull.body.box(0.1, 0.07, 0.1, dark, [x, y + 0.035, z]);
        hull.body.cyl(0.012, 0.018, 0.72, dark, [x, y + 0.42, z], undefined, 5);
        hull.body.sphere(0.022, dark, [x, y + 0.79, z], undefined, 5);
      } else if (id === 'thermal_optics') {
        // cabeça da mira térmica no pedestal, com a janela voltada para a frente
        const y = (top ? fit.turretRoof(tx + 0.1, 0) : fit.hullTop(tx + 0.1, 0)) ?? ty;
        onTop.body.cyl(0.045, 0.05, 0.08, dark, [tx + 0.1, y + 0.04, 0], undefined, 8);
        onTop.body.box(0.2, 0.13, 0.17, dark, [tx + 0.1, y + 0.14, 0]);
        onTop.body.box(0.04, 0.03, 0.19, plate, [tx + 0.1, y + 0.22, 0]);
        onTop.glass.box(0.02, 0.07, 0.11, '#9fe3ff', [tx + 0.205, y + 0.14, 0]);
      } else if (id === 'efficient_engine') {
        // escapamentos novos: abafador no teto de trás e dois canos para cima
        for (const sz of [-1, 1]) {
          const z = sz * fit.deckSide * 0.55;
          const y = fit.hullTop(min.x + 0.2, z) ?? fit.deck;
          hull.body.box(0.22, 0.09, 0.12, dark, [min.x + 0.2, y + 0.045, z]);
          hull.body.cyl(0.035, 0.035, 0.16, '#3a3632', [min.x + 0.13, y + 0.15, z], undefined, 7);
        }
      } else if (id === 'guided_munitions') {
        // telêmetro a laser do lado do canhão
        const y = (top ? fit.turretRoof(tx + 0.32, -0.3) : fit.hullTop(tx + 0.32, -0.3)) ?? ty;
        onTop.body.box(0.16, 0.1, 0.12, dark, [tx + 0.32, y + 0.05, -0.3]);
        onTop.glass.box(0.02, 0.05, 0.05, '#ff9a6b', [tx + 0.405, y + 0.05, -0.3]);
      }
    }
    built = { hull: hull.build(), turret: tur.build() };
    equipmentCache.set(key, built);
  }
  const out: THREE.Object3D[] = [];
  for (const [l, onTurret] of [
    [built.hull, false],
    [built.turret, true],
  ] as const)
    for (const [geo, mat, isBody] of [
      [l.body, eraUnitBodyMaterial(era), true],
      [l.glass, unitGlassMaterial(), false],
    ] as const) {
      if (!geo.getAttribute('position')) continue;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.onTurret = onTurret && fit.turretTop !== null;
      if (isBody) m.userData.unitBody = true;
      out.push(m);
    }
  return out;
}

function epochEquipmentParts(type: UnitType, mods: readonly ModId[], era: number): THREE.Object3D[] {
  if (!hasEpochEquipment(type)) return [];
  const key = `${type}~w|${[...mods].sort().join(',')}`;
  let built = equipmentCache.get(key);
  if (!built) equipmentCache.set(key, (built = epochEquipment(type, mods)!));
  const out: THREE.Object3D[] = [];
  for (const [l, onTurret] of [
    [built.hull, false],
    [built.turret, true],
  ] as const)
    for (const m of layerMeshes(l, 0, era, false, onTurret)) {
      m.userData.onTurret = onTurret;
      out.push(m);
    }
  return out;
}

const equipmentCache = new Map<string, { hull: ModelLayers; turret: ModelLayers }>();

/** Libera as peças de modernização montadas (fim da partida, junto com os modelos). */
export function disposeEquipmentModels(): void {
  for (const e of equipmentCache.values()) for (const l of [e.hull, e.turret]) for (const g of [l.body, l.accent, l.glass]) g.dispose();
  equipmentCache.clear();
  fits.clear();
}

/**
 * Medidas reais do modelo para assentar o equipamento: caixa do casco (sem antenas), altura do
 * convés, lateral do casco e do teto, esteiras e topo da torre (no referencial do corpo).
 */
interface EquipmentFit {
  hull: THREE.Box3;
  deck: number;
  /** Lateral do casco (|z|) na faixa entre as rodas e o teto, sem retrovisores nem antenas. */
  side: number;
  /** Meia largura do teto (|z| dos pontos no alto do casco). */
  deckSide: number;
  /** Esteiras: distância do centro, largura, altura do ramo de cima e comprimento. */
  tracks: { gauge: number; width: number; height: number; length: number } | null;
  /** Topo da torre no referencial da própria torre (null sem torre). */
  turretTop: [number, number, number] | null;
  /** Altura da superfície do casco em (x, z), por um raio de cima (null se não toca). */
  hullTop: (x: number, z: number) => number | null;
  /** Lateral do casco (|z|) na altura y e na posição x, por um raio de fora (null se não toca). */
  hullSide: (x: number, y: number) => number | null;
  /** Altura do teto da torre em (x, z), no referencial da torre. */
  turretRoof: (x: number, z: number) => number | null;
}

const ray = new THREE.Raycaster();
const rayMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
function probe(geo: THREE.BufferGeometry): { down: (x: number, z: number) => number | null; inward: (x: number, y: number) => number | null } {
  const mesh = new THREE.Mesh(geo, rayMat);
  mesh.updateMatrixWorld();
  const cast = (o: THREE.Vector3, d: THREE.Vector3) => {
    ray.set(o, d);
    return ray.intersectObject(mesh, false)[0]?.point ?? null;
  };
  return {
    down: (x, z) => cast(new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0))?.y ?? null,
    inward: (x, y) => cast(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1))?.z ?? null,
  };
}

function percentile(values: number[], p: number, fallback: number): number {
  if (!values.length) return fallback;
  values.sort((a, b) => a - b);
  return values[Math.min(values.length - 1, Math.floor(values.length * p))]!;
}

const fits = new Map<string, EquipmentFit>();
function equipmentFit(type: UnitType, era = 1): EquipmentFit {
  const key = unitModelKey(type, era);
  let f = fits.get(key);
  if (f) return f;
  const model = unitModel(type, era);
  // casco sem geometria (não deveria chegar aqui): medidas vazias em vez de derrubar a cena
  const pos = (model.hull.body.getAttribute('position') as THREE.BufferAttribute | undefined) ?? new THREE.BufferAttribute(new Float32Array(3), 3);
  // convés: a altura mais comum do topo (ignora antenas e mastros finos pelo percentil)
  const ys: number[] = [];
  for (let i = 0; i < pos.count; i++) ys.push(pos.getY(i));
  const deck = percentile(ys, 0.92, 0.7);
  // caixa do casco sem as peças finas e altas (antenas, mastros, retrovisores): só até um pouco acima do convés
  const hull = new THREE.Box3();
  const sides: number[] = [];
  const tops: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.y <= deck + 0.12) hull.expandByPoint(v);
    if (v.y > 0.35 && v.y < deck - 0.03) sides.push(Math.abs(v.z));
    if (v.y > deck - 0.04 && v.y < deck + 0.06) tops.push(Math.abs(v.z));
  }
  const side = percentile(sides, 0.9, hull.max.z);
  const deckSide = percentile(tops, 0.85, side * 0.8);
  let tracks: EquipmentFit['tracks'] = null;
  const tr = model.motion.treads;
  if (tr) {
    const top = tr.links[0]!.top;
    top.computeBoundingBox();
    tracks = { gauge: tr.gauge, width: tr.width, height: (top.boundingBox?.max.y ?? 0.47) - 0.016, length: tr.length };
  }
  let turretTop: [number, number, number] | null = null;
  if (model.turret?.body.getAttribute('position')) {
    const tb = new THREE.Box3().setFromBufferAttribute(model.turret.body.getAttribute('position') as THREE.BufferAttribute);
    // teto da torre: só o miolo (perto do pivô), sem o cano, o radar ou o casulo elevados
    const tys: number[] = [];
    const tp = model.turret.body.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) if (Math.abs(tp.getX(i)) < 0.4 && Math.abs(tp.getZ(i)) < 0.45) tys.push(tp.getY(i));
    const topY = Math.min(percentile(tys, 0.7, tb.max.y), 0.7);
    // no referencial da torre (as peças ali giram com ela)
    turretTop = [0, topY, 0];
  }
  const hp = probe(model.hull.body);
  const tp = model.turret ? probe(model.turret.body) : null;
  f = { hull, deck, side, deckSide, tracks, turretTop, hullTop: hp.down, hullSide: hp.inward, turretRoof: (x, z) => tp?.down(x, z) ?? null };
  fits.set(key, f);
  return f;
}

/** Divisas em V (uma por patente), douradas e sempre por cima, no estilo das barras de vida. */
function rankChevrons(rank: number): THREE.Group {
  const g = new THREE.Group();
  const geo = sharedGeometry('rank-bar', () => new THREE.PlaneGeometry(0.3, 0.07));
  const mat = sharedMaterial('rank-gold', () => new THREE.MeshBasicMaterial({ color: '#f0c24a', depthTest: false, transparent: true }));
  for (let i = 0; i < rank; i++) {
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(side * 0.11, i * 0.13, 0);
      m.rotation.z = side * -0.55;
      m.renderOrder = 12;
      g.add(m);
    }
  }
  return g;
}

/**
 * Corpo de um veículo na era: o do padrão novo (camuflado, `aCamo`) ou o de sempre. `raised`: peça da torre (torre,
 * canhão, casulo), sem a lama pela altura local (ver `eraUnitCamoMaterial`).
 */
function unitBodyMaterial(geo: THREE.BufferGeometry, era: number, naval: boolean, raised = false): THREE.Material {
  return geo.getAttribute('aCamo') ? eraUnitCamoMaterial(era, raised) : eraUnitBodyMaterial(era, naval);
}

function layerMeshes(l: ModelLayers, owner: number, era = 1, naval = false, raised = false): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  for (const [geo, mat] of [
    [l.body, unitBodyMaterial(l.body, era, naval, raised)],
    [l.accent, accentMaterial(owner)],
    [l.glass, unitGlassMaterial()],
  ] as const) {
    if (!geo.getAttribute('position')) continue;
    const m = new THREE.Mesh(geo, mat);
    if (geo === l.body) {
      m.userData.unitBody = true;
      if (raised) m.userData.raised = true;
    }
    m.castShadow = true;
    m.receiveShadow = true;
    out.push(m);
  }
  return out;
}

/** Representação visual de uma unidade, ligada ao id da simulação. Sem estado de jogo próprio. */
/** Segundos que a carcaça de um veículo destruído fica no chão antes de afundar. */
export const WRECK_SINK = 18;
/** Altura do chão acima da água que já conta como praia para a rampa. */
const SHORE = 0.05;

const tmpDir = new THREE.Vector3();
const towedFrame: TowedFrame = { truck: new THREE.Matrix4(), parent: new THREE.Matrix4(), ground: FLAT_GROUND, aim: null as number | null, hp: 1, era: 1 };

/** Tempo (s) que o submarino de 1914 segue mergulhado depois do último alvo ou torpedo. */
const SUB_ALARM = 5;

/** Duração do pulso do anel ao receber uma ordem (s). */
const ACK_S = 0.28;

export class UnitVisual {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  private turret: THREE.Group | null = null;
  private readonly ring: THREE.Mesh;
  readonly hp: HealthBar;
  private recoil = 0;
  private bob = Math.random() * 10;
  /** Tempo das ondas sob o navio de transporte. */
  /** Navio: flutuação na onda desenhada e esteira (14/12, `water/ShipFloat.ts`). */
  private float: ShipFloat | null = null;
  /** Submarino de 1914: quanto falta (s) para voltar à superfície depois do último alvo ou torpedo. */
  private subAlarm = 0;
  /** Navio: rumo desenhado (mola atrás do rumo da simulação: inércia na guinada) e luzes de navegação. */
  private yawS: { x: number; v: number } | null = null;
  private navLights: THREE.Group | null = null;
  private navLevel = -1;
  /** Tampa do tubo de mísseis (Submarino Lançador): dobradiça, abertura atual (0..1) e a pedida. */
  private tube: THREE.Group | null = null;
  private tubeOpen = 0;
  private tubeWant = false;
  /** Paraquedas (C-5): fração da descida que falta (1 → 0), segundos totais e se já pousou (`parachute.ts`). */
  private chute: SquadChutes | CargoChutes | null = null;
  private fall = 0;
  private fallSecs = 3;
  private landed = false;
  /** Pouso da tropa a pé: 1 no toque, some em meio segundo (os joelhos dobram e absorvem a queda). */
  private touch = 0;
  private readonly hangSway = { x: 0, z: 0 };
  private readonly muzzleLocal: THREE.Vector3;
  /** Posição renderizada (interpolada) no plano. */
  readonly renderPos = new THREE.Vector2();
  facing = 0;
  turretAngle = 0;
  /** Obuseiro Rebocado: a peça e a guarnição (o casco é o caminhão). */
  private towed: TowedRig | null = null;
  private mg: MgRig | null = null;
  /** Peça do Obuseiro Rebocado (D-30 clássico ou M777 moderno), para o som do tiro. */
  get towedVariant(): 'classic' | 'modern' | null {
    return this.towed?.variant ?? null;
  }

  /** Rumo desenhado: no navio e nos veículos, segue o da simulação com inércia; na infantaria, é o mesmo. */
  get drawnFacing(): number {
    return this.yawS ? this.yawS.x : this.vm ? this.vm.pose.yaw : this.facing;
  }
  /**
   * Veículo motorizado (14/12, `vehicleMotion.ts`): rumo com inércia, chassi em molas, suspensão por roda, esteira
   * por lado e esterço. Null na infantaria, nos navios e nas aeronaves.
   */
  private vm: VehicleMotion | null = null;
  /** Rodas na ordem dos contatos do `vm` (índice do primeiro contato de cada conjunto). */
  private contactBase: number[] = [];
  /** Chão consultado pelos veículos (altura do terreno desenhado e superfície); o jogo troca pelo do mapa. */
  ground: VehicleGround = FLAT_GROUND;
  /** Poeira e respingo dos veículos (o jogo liga nos efeitos): posição no mundo, intensidade e se é lama. */
  dust: ((x: number, y: number, z: number, strength: number, mud: boolean, back?: { x: number; z: number }) => void) | null = null;
  /** Fumaça das chaminés (navio a vapor): boca no mundo e a força (0 parado, 1 a toda). */
  smoke: ((x: number, y: number, z: number, strength: number) => void) | null = null;
  /** Escapamento dos motores de 1914 (x, y, z, sopro para trás, força 0..1). */
  fumes: ((x: number, y: number, z: number, vx: number, vz: number, strength: number) => void) | null = null;
  /** Vapor da camisa de água da metralhadora (x, y, z, força 0..1). */
  vapor: ((x: number, y: number, z: number, strength: number) => void) | null = null;
  private fumesDue = Math.random();
  private load = 0;
  private smokeDue = 0;
  private smokeNext = 0;
  /** Torres do encouraçado. */
  /** Rampa de proa (lancha de desembarque): peça, abertura 0..1 e há quanto tempo o barco está parado. */
  private ramp: THREE.Group | null = null;
  private rampOpen = 0;
  /** Rumo da praia para onde a lancha parada vira a proa; null = segue a simulação. */
  private beachYaw: number | null = null;
  private rampStill = 0;
  private readonly batteries: { house: THREE.Group; guns: THREE.Group; def: MainBattery['mounts'][number]; yaw: number; age: number }[] = [];
  private equipment = new THREE.Group();
  /** Equipamento montado na torre (mira térmica, direção de tiro). */
  private readonly turretEquipment = new THREE.Group();
  private equipmentKey = '';
  private readonly refitRing: THREE.Mesh;
  private refitPulse = 0;
  /** Esteiras, rodas e pernas (giram/balançam com a distância percorrida). */
  private readonly treadSets: { top: THREE.Mesh; bottom: THREE.Mesh; positive: boolean }[] = [];
  /** Esteiras que circulam inteiras (Grande Guerra): uma malha instanciada por lado. */
  private readonly loopSets: { mesh: THREE.InstancedMesh; path: TrackLoop; z: number }[] = [];
  private readonly wheelSets: { mesh: THREE.InstancedMesh; at: [number, number, number][]; r: number; kind: 'road' | 'drive' | 'tire' }[] = [];
  /**
   * Soldados articulados (06/12, `models/soldiers.ts`): uma malha em lote por peça (tronco, braços com a arma, coxa,
   * canela) e, por soldado, a vaga de cada peça e o estado da pose (arma baixa ou à frente, giro do tronco, coice).
   */
  private squad: {
    parts: THREE.InstancedMesh[][];
    thighs: THREE.InstancedMesh[];
    shins: THREE.InstancedMesh[];
    feet: THREE.InstancedMesh[];
    men: {
      def: SoldierPose;
      torsoSlot: number;
      headSlot: number;
      armsSlot: number;
      /** Vagas do braço e do antebraço (direito, esquerdo). */
      upperSlot: [number, number];
      foreSlot: [number, number];
      legSlot: number;
      /** Giro do quadril e das pernas (parado, a base vira para o alvo) e da cabeça (rumo e aceno), molas. */
      pelvis: { x: number; v: number };
      headYaw: { x: number; v: number };
      nod: { x: number; v: number };
      /** Jeito de cada soldado (13/12): pequenas diferenças fixas de postura e de tempo, dentro do mesmo padrão. */
      persona: { slump: number; tilt: number; width: number; carry: number; tempo: number; shrug: number };
      /** Caimento do traje largo (atiradores da Grande Guerra). */
      drape: SoldierDrape | null;
      /** Molas: giro dos braços com a arma, recuo no ombro, giro dos ombros no passo, giro para o alvo, inclinação. */
      arm: { x: number; v: number };
      back: { x: number; v: number };
      twist: { x: number; v: number };
      aim: { x: number; v: number };
      lean: { x: number; v: number };
      /**
       * Controles do tiro (19/12, extensão do rig): `flip` é o salto rápido do cano (pico em ~40 ms, somado ao giro da
       * arma) e `recoil` o coice que chega ao corpo (0–~1: o ombro da coronha cede junto com a arma e o tronco balança
       * para trás e volta). Os braços continuam pela IK, presos na arma: o cotovelo de apoio absorve o recuo.
       */
      flip: { x: number; v: number };
      recoil: { x: number; v: number };
      /** Fuzil de ferrolho: fração do ciclo do ferrolho (1 = a mão está no punho) e a espera depois do tiro (s). */
      bolt: number;
      chamber: number;
      /**
       * Balanço lateral da arma (19/12): segue a troca de apoio das pernas (o peso vai de um pé para o outro) com o
       * atraso da massa da arma; o cano varre para os lados, a arma inclina e desliza de leve (`SWAY`).
       */
      sway: { x: number; v: number };
      /** Base de tiro (0–1), altura e velocidade vertical do quadril no quadro anterior. */
      stance: number;
      /** Ajoelhado (0–1; sniper e observador, 17/12). */
      kneel: number;
      hy: number;
      hyVel: number;
      shot: number;
      /** Tiros da rajada que ainda faltam sair e o tempo até o próximo coice. */
      burst: number;
      burstIn: number;
      burstGap: number;
      /** Tiro esperando o instante do disparo deste soldado (sai da boca da arma dele, `releaseShot`). */
      fire: boolean;
      seed: number;
    }[];
    clock: number;
    /** Fase do ciclo da passada (0–1), andada na cadência da velocidade suavizada. */
    phase: number;
    /** Velocidade para a frente suavizada (os trancos da interpolação não viram tropeço) e a sua aceleração. */
    pace: number;
    accel: number;
    /** Rumo desenhado (segue o da tropa com atraso) e a velocidade de giro. */
    yaw: number;
    turn: number;
    /** Posição desenhada no mundo: anda na velocidade suavizada e é corrigida aos poucos para a da tropa. */
    sx: number;
    sy: number;
  } | null = null;
  /** Distância percorrida (para frente, em unidades do mundo) e ritmo atual da passada. */
  private travel = 0;
  private gait = 0;
  private readonly lastPos = new THREE.Vector2(NaN, NaN);
  /** Entrada em cena (0→1) e queda ao ser destruída (segundos desde a destruição; null = viva). */
  private appear = 0;
  private death: { t: number; tilt: number; side: number } | null = null;
  /** Rastros de esteira no chão (veículos de lagartas): distância desde a última marca. */
  treadMarks: TrackMarks | null = null;
  /** Areia do Deserto (1.8.43, `sandField.ts`): sulcos dos veículos e pisadas da infantaria. */
  sand: SandField | null = null;
  private sandAcc = 0;
  /** Pé no chão, por soldado e perna (para achar o instante em que pousa). */
  private readonly footDown = new Uint8Array(32);
  /** Areia levantada por uma pisada (x, y, z, força 0..1); só no Deserto. */
  kick: ((x: number, y: number, z: number, strength: number) => void) | null = null;
  /** Bitola e largura dos pneus (veículo de rodas), medidas no modelo na primeira vez. */
  private tireTrack: { gauge: number; width: number } | null = null;
  /** Tempo de animação adiado (unidade longe da câmera, animada a cada 2 quadros). */
  private skippedDt = 0;
  private markAcc = 0;
  /** Suspensão: velocidade e rumo do quadro anterior e a inclinação atual (rolagem e arfagem). */
  private lastSpeed = 0;
  private lastFacing = NaN;
  private roll = 0;
  private pitchTilt = 0;
  /** Coice do disparo na suspensão (1 no tiro, decai). */
  private fireKick = 0;
  /**
   * Coice do disparo nos veículos (19/12), em molas: o chassi balança contra o rumo do cano (arfagem com a torre à
   * frente, rolagem com ela de lado) e assenta em duas ou três oscilações; a torre levanta o cano um pouco e escorrega
   * para trás no anel. A força sai do recuo do cano (`guns[].recoil`): canhão de tanque forte, automático leve.
   */
  private readonly hullPitch = { x: 0, v: 0 };
  private readonly hullRoll = { x: 0, v: 0 };
  private readonly turretRock = { x: 0, v: 0 };
  private kickAmp = 0;
  /** Escorregão do chassi no tiro, no eixo do cano (`slideAngle`, no referencial do casco). */
  private readonly hullSlide = { x: 0, v: 0 };
  private slideAngle = 0;
  /** Canos: o recuo de cada um (1 no disparo, volta a 0) e o próximo a atirar (antiaérea alterna). */
  private readonly guns: { barrel: THREE.Group; recoil: number; age: number; def: NonNullable<ReturnType<typeof unitModel>['guns']>[number] }[] = [];
  private nextGun = 0;
  /** O alvo está no ar (zepelim): a antiaérea da época gira para ele sem abaixar os canos. */
  aimHigh = false;
  /** Ogivas dos foguetes nos tubos do casulo (somem na saída e voltam na recarga). */
  private noses: THREE.InstancedMesh | null = null;
  private readonly loaded: boolean[] = [];
  private reloadAt = 0;
  private reloadClock = 0;
  /** Barra de recarga (lança-foguetes). */
  private reloadBar: HealthBar | null = null;

  /** Recarga da salva: fração pronta (0..1) ou null quando pronta/oculta. */
  setReload(fraction: number | null, camera: THREE.Camera): void {
    if (!this.reloadBar) return;
    this.reloadBar.group.visible = fraction !== null && !this.death;
    if (fraction === null) return;
    this.reloadBar.set(fraction);
    this.reloadBar.face(camera);
  }

  /** Insígnia de patente (veterania): divisas douradas sobre a barra de vida. */
  private rankBadge: THREE.Group | null = null;
  private rankShown = 0;

  setRank(rank: number, show: boolean, camera: THREE.Camera): void {
    if (rank !== this.rankShown) {
      this.rankShown = rank;
      if (this.rankBadge) this.group.remove(this.rankBadge);
      this.rankBadge = rank > 0 ? rankChevrons(rank) : null;
      if (this.rankBadge) {
        this.rankBadge.position.y = this.hp.group.position.y + 0.34;
        this.group.add(this.rankBadge);
      }
    }
    const badge = this.rankBadge;
    if (!badge) return;
    badge.visible = show && !this.death;
    if (!badge.visible) return;
    badge.quaternion.copy(camera.quaternion);
    this.group.getWorldQuaternion(tmpQ);
    badge.quaternion.premultiply(tmpQ.invert());
  }

  /** Tropa com história (27/12, `docs/DIARIO_DA_PARTIDA.md`): flâmula com uma faixa por feito. */
  private pennant: Pennant | null = null;

  setHonours(feats: number, now: number, camYaw: number): void {
    if (!feats && !this.pennant) return;
    if (!this.pennant) {
      const def = UNITS[this.type];
      if (def.armor !== 'vehicle' && !def.naval) return;
      this.pennant = new Pennant(this.modelKey, this.model, this.owner, !!def.naval);
      this.body.add(this.pennant.group);
    }
    this.pennant.setFeats(feats);
    this.pennant.wave(now, this.drawnFacing, camYaw);
  }

  /** Casulo de foguetes articulado (lança-foguetes) e sua elevação atual. */
  private pod: THREE.Group | null = null;
  private podElev = 0;
  private podKick = 0;

  /** Era da pintura (a do dono quando a unidade saiu da fábrica ou foi modernizada). */
  private era = 1;
  /** Modelo (a era pode trocar o veículo inteiro, ver `unitModelKey`). */
  readonly model: UnitModel;
  readonly modelKey: string;

  /** Troca a pintura do corpo para a era dada (modernização numa era nova). */
  /**
   * Descida de paraquedas (03/11): o servidor manda a fração que falta; aqui ela corre suave a cada quadro. A tropa
   * fica pendurada sob a cúpula (soldado) ou sobre um palete com três cúpulas (veículo) e, no pouso, a lona murcha.
   */
  /** Sniper camuflado (17/12, do snapshot): a dupla fica ajoelhada, mesmo sem alvo. */
  private camoHold = false;
  setCamo(v: boolean): void {
    this.camoHold = v;
  }

  setDescent(frac: number | undefined, secs: number | undefined, dt: number): void {
    if (frac !== undefined) {
      if (!this.chute || this.landed) {
        this.chute?.dispose();
        const since = (1 - frac) * (secs ?? this.fallSecs);
        if (this.squad) {
          // uma cúpula por soldado, presa nos ombros dele (referencial do corpo)
          this.chute = new SquadChutes(
            this.owner,
            this.squad.men.map((m) => ({ x: m.def.hip[0], y: m.def.hip[1] + m.def.shoulder[1], z: m.def.hip[2], seed: m.seed })),
            since,
          );
          this.body.add(this.chute.group);
        } else {
          this.chute = new CargoChutes(this.owner, since);
          this.group.add(this.chute.group);
        }
        this.fall = frac;
        this.landed = false;
      }
      this.fallSecs = secs ?? this.fallSecs;
      this.fall = Math.max(0, this.fall - dt / Math.max(0.5, this.fallSecs));
      // o snapshot manda a fração certa: o relógio local se aproxima dela sem salto
      this.fall += (frac - this.fall) * (1 - Math.exp(-dt * (Math.abs(this.fall - frac) > 0.12 ? 8 : 1)));
      if (this.chute instanceof CargoChutes) {
        // a carga balança como um pêndulo preso no anel dos tirantes
        const s = this.chute.fall(this.fall, dt, this.id, this.hangSway);
        this.chute.group.rotation.y = -this.facing;
        this.group.rotation.set(s.x, 0, s.z);
      } else this.chute.fall(this.fall, dt);
      return;
    }
    if (!this.chute) return;
    if (!this.landed) {
      this.landed = true;
      this.fall = 0;
      this.touch = 1;
      this.group.rotation.set(0, 0, 0);
      this.group.position.y -= this.dropY;
      this.group.updateMatrixWorld(true);
      // a lona fica onde caiu: sai da tropa, que já pode andar
      this.group.parent?.attach(this.chute.group);
    }
    if (!this.chute.ground(dt)) {
      this.chute.dispose();
      this.chute = null;
    }
  }

  private dropY = 0;
  /** Altura de queda que o paraquedas soma à posição (0 no chão). */
  private get airborne(): number {
    if (!this.chute || this.landed) return (this.dropY = 0);
    // cai depressa até a cúpula encher; daí em diante desce firme até o chão
    const f = this.fall;
    return (this.dropY = DROP_HEIGHT * (f * (0.35 + 0.65 * f)));
  }

  /** Submarino Lançador (03/11): abre a tampa do tubo da frente na preparação e fecha depois da saída do míssil. */
  setTubeOpen(open: boolean): void {
    if (this.type !== 'missile_submarine') return;
    this.tubeWant = open;
    if (this.tube || !open) return;
    // dobradiça na borda de fora da tampa da frente da corcova (posições do modelo em naval.ts)
    this.tube = new THREE.Group();
    this.tube.position.set(0.5, 0.476, 0.18);
    const lid = new THREE.Mesh(
      sharedGeometry('sub-tube-lid', () => new THREE.BoxGeometry(0.15, 0.016, 0.15)),
      sharedMaterial('sub-tube-lid', () => new THREE.MeshStandardMaterial({ color: '#3a3e42', roughness: 0.6, metalness: 0.3, flatShading: true })),
    );
    lid.position.set(0, 0, -0.075);
    this.tube.add(lid);
    const hole = new THREE.Mesh(
      sharedGeometry('sub-tube-hole', () => new THREE.BoxGeometry(0.13, 0.004, 0.13)),
      sharedMaterial('sub-tube-hole', () => new THREE.MeshBasicMaterial({ color: '#050607' })),
    );
    hole.position.set(0.5, 0.468, 0.11);
    hole.name = 'tube-hole';
    this.body.add(hole, this.tube);
  }

  /** Obuseiro Rebocado: montagem vinda do snapshot (`UnitSnapshot.lay`/`aim`). */
  setLay(lay: number | undefined, aim: number | undefined): void {
    this.towed?.setLay(lay, aim);
    this.mg?.setLay(lay, aim);
  }

  /** Era do tom da lataria: os veículos da Segunda têm a tinta desenhada no modelo e não a seguem. */
  private get tone(): number {
    return this.modelKey.endsWith('~w2') ? 1 : this.era;
  }

  setEra(era: number): void {
    if (era === this.era) return;
    this.era = era;
    this.group.traverse((o) => {
      if (o.userData.unitBody && (o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = unitBodyMaterial((o as THREE.Mesh).geometry, this.tone, !!UNITS[this.type].naval, !!o.userData.raised);
      else if (o.userData.gear && (o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = eraUnitCamoMaterial(era, 'gear');
      else if (o.userData.unitPart && (o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = unitPartMaterial(era);
    });
    for (const m of this.squadSource?.meshes ?? []) if (m.userData.unitPart) m.material = unitPartMaterial(era);
  }

  constructor(
    readonly id: number,
    readonly type: UnitType,
    readonly owner: number,
    friendly: boolean,
    era = 1,
  ) {
    this.era = era;
    const model = unitModel(type, era, owner);
    this.model = model;
    this.modelKey = unitModelKey(type, era, owner);
    this.group.add(this.body);
    // veículos de 1914: pintura à mão que se lê até a viga de baixo (sem a lama que cobre o casco dos outros)
    const epochBuilt = this.modelKey.includes('~w1') || this.modelKey.endsWith('~w2');
    // os da Segunda (25/12) têm a tinta desenhada no modelo: o tom da era não entra
    const tone = this.tone;
    for (const m of layerMeshes(model.hull, owner, tone, !!UNITS[type].naval, epochBuilt)) this.body.add(m);
    if (model.turret) {
      this.turret = new THREE.Group();
      this.turret.position.set(...model.turretPivot);
      for (const m of layerMeshes(model.turret, owner, tone, !!UNITS[type].naval, true)) this.turret.add(m);
      this.body.add(this.turret);
    }
    // lentes acesas (Shtora do tanque do Futuro Próximo): disco brilhante e halo aditivo, sem sombra
    for (const g of model.glow ?? []) {
      if (!this.turret) break;
      const color = g.color === 'faction' ? factionColor(owner) : g.color;
      const n = new THREE.Vector3(...g.normal).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      const disc = new THREE.Mesh(
        sharedGeometry(`glow-disc-${g.r}`, () => new THREE.CircleGeometry(g.r, 20)),
        sharedMaterial(`glow-core-${color}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), toneMapped: false })),
      );
      const halo = new THREE.Mesh(
        sharedGeometry(`glow-halo-${g.r}`, () => new THREE.CircleGeometry(g.r * 2.1, 24)),
        sharedMaterial(
          `glow-halo-${color}`,
          () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
        ),
      );
      for (const [m, off] of [
        [disc, 0.004],
        [halo, 0.008],
      ] as const) {
        m.quaternion.copy(q);
        m.position.set(...g.at).addScaledVector(n, off);
        m.castShadow = false;
        this.turret.add(m);
      }
    }
    for (const def of model.guns ?? []) {
      if (!this.turret) break;
      // suporte na culatra com a elevação; o cano dentro dele recua ao longo do próprio eixo
      const mount = new THREE.Group();
      mount.position.set(...def.pivot);
      mount.rotation.z = def.elev;
      const barrel = new THREE.Group();
      for (const m of layerMeshes(def.layers, owner, tone, false, true)) barrel.add(m);
      mount.add(barrel);
      this.turret.add(mount);
      this.guns.push({ barrel, recoil: 0, age: 1, def });
    }
    if (model.battery) {
      const B = model.battery;
      for (const def of B.mounts) {
        const part = turretOf(B, def);
        const house = new THREE.Group();
        house.position.set(...def.at);
        house.rotation.y = def.rest;
        for (const m of layerMeshes(part.house, owner, era, true, true)) house.add(m);
        const guns = new THREE.Group();
        guns.position.set(...B.gunPivot);
        guns.rotation.z = B.elev.rest;
        for (const m of layerMeshes(part.guns, owner, era, true, true)) guns.add(m);
        house.add(guns);
        this.body.add(house);
        this.batteries.push({ house, guns, def, yaw: def.rest, age: 9 });
      }
    }
    if (model.ramp) {
      this.ramp = new THREE.Group();
      this.ramp.position.set(...model.ramp.hinge);
      this.ramp.rotation.z = model.ramp.up;
      for (const m of layerMeshes(model.ramp.layers, owner, era, true, true)) this.ramp.add(m);
      this.body.add(this.ramp);
    }
    if (model.pod && this.turret) {
      this.pod = new THREE.Group();
      this.pod.position.set(...model.pod.hinge);
      for (const m of layerMeshes(model.pod.layers, owner, era, false, true)) this.pod.add(m);
      this.podElev = model.pod.stowed;
      this.pod.rotation.z = this.podElev;
      this.turret.add(this.pod);
      // ogivas brancas com faixa: uma por tubo, na boca, visíveis enquanto o foguete está carregado
      const noseGeo = sharedGeometry('rocket-nose', () => new THREE.CylinderGeometry(0.004, 0.034, 0.07, 8).rotateZ(-Math.PI / 2));
      const tint = model.pod.nose ?? '#ece7d6';
      this.noses = new THREE.InstancedMesh(noseGeo, sharedMaterial(`rocket-nose${model.pod.nose ?? ''}`, () => new THREE.MeshStandardMaterial({ color: tint, roughness: 0.5, metalness: 0.2 })), model.pod.tubes.length);
      this.noses.castShadow = false;
      this.noses.frustumCulled = false;
      model.pod.tubes.forEach((t, i) => {
        this.noses!.setMatrixAt(i, tmpM.makeTranslation(t[0] - 0.01, t[1], t[2]));
        this.loaded.push(true);
      });
      this.pod.add(this.noses);
    }
    if (model.towed) {
      // Obuseiro Rebocado (19/12): a peça engatada atrás do caminhão, com a guarnição (`towedRig.ts`)
      const t = model.towed;
      this.towed = new TowedRig(t.gun, t.pintle, t.tailgate, t.modern, owner, era, (l) => layerMeshes(l, owner, era, false, true), model.size);
      this.group.add(this.towed.root);
    }
    this.muzzleLocal = new THREE.Vector3(...model.muzzle);
    this.ring = selectionRing(UNITS[type].radius * (model.size ?? 1) + 0.3, friendly ? '#8fe0a4' : '#ff8a7a');
    this.group.add(this.ring);
    // anel âmbar pulsante: unidade parada na instalação recebendo um pacote
    this.refitRing = selectionRing(UNITS[type].radius * (model.size ?? 1) + 0.55, '#f0b84a');
    this.group.add(this.refitRing);
    // ordem de giro: rolagem e arfagem no referencial do veículo, depois o rumo
    this.body.rotation.order = 'YZX';
    this.body.add(this.equipment);
    this.turret?.add(this.turretEquipment);
    this.buildMotion(model.motion);
    const army = model.driver ? epochArmyOf(owner, era) : null;
    if (model.driver && army) {
      this.driver = new DriverRig(model.driver, army, id, (l) => layerMeshes(l, owner, tone, false, true));
      this.body.add(this.driver.group);
    }
    // veículos da época ampliados (`enlarge.ts`): as peças de modernização, medidas no tamanho antigo, crescem junto
    const size = model.size ?? 1;
    this.equipment.scale.setScalar(size);
    this.turretEquipment.scale.setScalar(size);
    const vehicle = UNITS[type].armor === 'vehicle';
    this.hp = new HealthBar(vehicle ? 1.8 : 1.2, (type === 'artillery' || type === 'towed_artillery' || type === 'rocket_artillery' ? 2.4 : type === 'mbt' ? 2.3 : vehicle ? 2.1 : 1.6) * size);
    // a barra fina não aparece nas tropas (2.5.6): só anima por baixo da placa (`UnitPlate`)
    this.hp.suppressed = true;
    this.group.add(this.hp.group);
    if (UNITS[type].weapon.salvo) {
      // barra de recarga da salva, logo abaixo da de vida (só enquanto recarrega)
      this.reloadBar = new HealthBar(vehicle ? 1.5 : 1, (type === 'rocket_artillery' ? 2.4 : 2.1) - 0.3, '#f0b84a', 0.6);
      this.group.add(this.reloadBar.group);
    }
    this.group.userData.entityId = id;
  }

  private buildMotion(motion: ReturnType<typeof unitModel>['motion']): void {
    // rodas e elos do padrão novo (19/12, `vehicleKit.ts`): o material da era, com a borracha e o aço pela superfície
    const mat = (g: THREE.BufferGeometry) => (g.getAttribute('aCamo') ? eraUnitCamoMaterial(this.era, 'gear') : bodyMaterial());
    const gear = (m: THREE.Mesh) => {
      if (m.geometry.getAttribute('aCamo')) m.userData.gear = true;
    };
    for (const l of motion.treads?.links ?? []) {
      const top = new THREE.Mesh(l.top, mat(l.top));
      const bottom = new THREE.Mesh(l.bottom, mat(l.bottom));
      for (const m of [top, bottom]) {
        m.castShadow = true;
        gear(m);
        this.body.add(m);
      }
      this.treadSets.push({ top, bottom, positive: l.z > 0 });
    }
    const loop = motion.treads?.loop;
    // rodagem própria da época
    const own = (this.modelKey.includes('~w1') || this.modelKey.endsWith('~w2')) && UNITS[this.type].armor === 'vehicle';
    const tone = this.tone;
    if (loop)
      for (const z of [loop.z, -loop.z]) {
        const mesh = new THREE.InstancedMesh(loop.plate, eraUnitCamoMaterial(tone, true), loop.path.count);
        // placas e rodas sem a lama por igual da rodagem: ela apagava os furos das garras e clareava os raios
        mesh.userData.unitBody = mesh.userData.raised = true;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        this.body.add(mesh);
        this.loopSets.push({ mesh, path: loop.path, z });
      }
    const contacts: { x: number; z: number }[] = [];
    for (const w of motion.wheels) {
      const mesh = new THREE.InstancedMesh(w.geo, own ? eraUnitCamoMaterial(tone, true) : mat(w.geo), w.at.length);
      mesh.castShadow = true;
      if (own) mesh.userData.unitBody = mesh.userData.raised = true;
      else gear(mesh);
      mesh.frustumCulled = false;
      this.body.add(mesh);
      this.wheelSets.push({ mesh, at: w.at, r: w.r, kind: w.kind });
      this.contactBase.push(contacts.length);
      if (w.kind !== 'drive') for (const a of w.at) contacts.push({ x: a[0], z: a[2] });
    }
    const cls = vehicleClass(this.type, this.era, this.modelKey);
    if (cls && contacts.length) {
      const prof = VEHICLE_PROFILES[cls];
      this.vm = new VehicleMotion(prof, contactsFor(contacts, prof.steerAxles), motion.treads?.gauge ?? 0);
    }
    if (motion.soldiers) this.buildSquad(motion.soldiers);
    this.poseMotion();
  }

  /**
   * Posiciona esteiras, rodas e pernas para a distância percorrida: o ramo superior da esteira
   * corre para a frente e o inferior para trás (fica parado em relação ao chão), cada roda gira
   * d/r e as pernas alternam a passada (soldados da mesma esquadra levemente fora de sincronia).
   */
  private poseMotion(): void {
    const pitch = this.model.motion.treads?.pitch ?? 1;
    const vp = this.vm?.pose;
    for (const t of this.treadSets) {
      // cada lado anda o seu tanto (no giro no lugar, um para a frente e o outro para trás)
      const d = vp ? (t.positive ? vp.travelPos : vp.travelNeg) : this.travel;
      const shift = ((d % pitch) + pitch) % pitch;
      t.top.position.x = shift;
      t.bottom.position.x = -shift;
    }
    for (const l of this.loopSets) {
      const d = vp ? (l.z > 0 ? vp.travelPos : vp.travelNeg) : this.travel;
      for (let i = 0; i < l.path.count; i++) {
        platePose(l.path, i, d, plateAt);
        l.mesh.setMatrixAt(i, tmpM.compose(tmpV.set(plateAt.x, plateAt.y, l.z), tmpQ.setFromAxisAngle(Z_AXIS, plateAt.angle), ONE));
      }
      l.mesh.instanceMatrix.needsUpdate = true;
    }
    const contacts = this.vm ? this.vm.contactList : null;
    for (let k = 0; k < this.wheelSets.length; k++) {
      const w = this.wheelSets[k]!;
      const base = this.contactBase[k] ?? 0;
      for (let i = 0; i < w.at.length; i++) {
        const at = w.at[i]!;
        const d = vp ? (at[2] > 0 ? vp.travelPos : vp.travelNeg) : this.travel;
        tmpQ.setFromAxisAngle(Z_AXIS, -d / w.r);
        tmpV.set(at[0], at[1], at[2]);
        if (vp && contacts && w.kind !== 'drive') {
          // suspensão (a roda sobe e desce no eixo) e esterço dos eixos da frente (giro em torno do vertical)
          const c = contacts[base + i];
          tmpV.y += vp.wheelY[base + i] ?? 0;
          if (c && c.steer > 0) tmpQ.premultiply(steerQ.setFromAxisAngle(Y_AXIS, -vp.steer * c.steer));
        }
        w.mesh.setMatrixAt(i, tmpM.compose(tmpV, tmpQ, ONE));
      }
      w.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private buildSquad(m: SoldierMotion): void {
    const uses = new Array<number>(m.parts.length).fill(0);
    const legUses = new Array<number>(m.legs.length).fill(0);
    for (const s of m.soldiers) {
      uses[s.torso]!++;
      uses[s.arms]!++;
      uses[s.head]!++;
      for (const k of [...s.upper, ...s.fore]) uses[k]!++;
      legUses[s.legs]! += 2;
    }
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, body: boolean): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
      mesh.count = count;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if (body) mesh.userData.unitPart = true;
      this.body.add(mesh);
      return mesh;
    };
    const bodyMat = unitPartMaterial(this.era);
    // peças de pano solto: as malhas da mesma peça (corpo e cor da nação) leem o mesmo movimento
    const loose = (meshes: THREE.InstancedMesh[], count: number): void => {
      const soft = meshes.filter((q) => q.geometry.getAttribute('aCloth'));
      if (!soft.length) return;
      const data = new DrapeData(count);
      for (const q of soft) {
        q.userData.drape = data;
        if (!q.userData.unitPart) q.userData.drapeMaterial = accentMaterial(this.owner, true);
      }
    };
    const parts = m.parts.map((p, i) => {
      const out: THREE.InstancedMesh[] = [];
      if (!uses[i]) return out;
      if (p.body.getAttribute('position')) out.push(inst(p.body, bodyMat, uses[i]!, true));
      if (p.accent.getAttribute('position')) out.push(inst(p.accent, accentMaterial(this.owner), uses[i]!, false));
      if (p.glass.getAttribute('position')) out.push(inst(p.glass, unitGlassMaterial(), uses[i]!, false));
      loose(out, uses[i]!);
      return out;
    });
    if (this.model.mg)
      this.mg = new MgRig(this.model.mg, (l, count) => {
        const out = [inst(l.body, bodyMat, count, true)];
        if (l.accent.getAttribute('position')) out.push(inst(l.accent, accentMaterial(this.owner), count, false));
        return out;
      });
    const thighs = m.legs.map((l, i) => inst(l.thigh, bodyMat, legUses[i]!, true));
    const shins = m.legs.map((l, i) => inst(l.shin, bodyMat, legUses[i]!, true));
    const feet = m.legs.map((l, i) => inst(l.foot, bodyMat, legUses[i]!, true));
    m.legs.forEach((_, i) => {
      loose([thighs[i]!], legUses[i]!);
      loose([shins[i]!], legUses[i]!);
    });
    const next = new Array<number>(m.parts.length).fill(0);
    const nextLeg = new Array<number>(m.legs.length).fill(0);
    const men = m.soldiers.map((def, i) => {
      const legSlot = nextLeg[def.legs]!;
      nextLeg[def.legs]! += 2;
      return {
        def,
        torsoSlot: next[def.torso]!++,
        headSlot: next[def.head]!++,
        armsSlot: next[def.arms]!++,
        upperSlot: [next[def.upper[0]]!++, next[def.upper[1]]!++] as [number, number],
        foreSlot: [next[def.fore[0]]!++, next[def.fore[1]]!++] as [number, number],
        legSlot,
        pelvis: { x: 0, v: 0 },
        headYaw: { x: 0, v: 0 },
        nod: { x: 0, v: 0 },
        persona: personaOf(i * 7.31 + this.id * 1.618),
        drape: def.fabric ? new SoldierDrape(def.fabric) : null,
        arm: { x: def.carry * def.weapon.rest, v: 0 },
        back: { x: 0, v: 0 },
        twist: { x: 0, v: 0 },
        aim: { x: 0, v: 0 },
        lean: { x: 0, v: 0 },
        flip: { x: 0, v: 0 },
        recoil: { x: 0, v: 0 },
        bolt: 1,
        chamber: 0,
        sway: { x: 0, v: 0 },
        stance: 0,
        kneel: 0,
        hy: def.hip[1],
        hyVel: 0,
        shot: 1,
        burst: 0,
        burstIn: 0,
        burstGap: 0,
        fire: false,
        // cada soldado tem o seu ritmo de respiração e de troca de apoio (não se mexem todos juntos)
        seed: i * 2.39 + (this.id % 7) * 0.61,
      };
    });
    this.squad = { parts, thighs, shins, feet, men, clock: Math.random() * 10, phase: Math.random(), pace: 0, accel: 0, yaw: -this.facing, turn: 0, sx: NaN, sy: NaN };
    this.poseSquad(0, 0, null, false);
  }

  /**
   * Pose de cada soldado (14/12, refeita): a passada sai da velocidade real (`squadGait.ts`): cadência e comprimento
   * mudam do passo ao trote e à corrida, o pé de apoio fica plantado no chão (cinemática inversa da perna até o
   * tornozelo, pé em peça própria que toca com o calcanhar e sai na ponta) e o quadril sobe e desce pouco. O corpo
   * responde à inércia: inclina ao arrancar, volta um pouco ao parar e assenta; vira para o novo rumo com atraso e
   * inclina na curva; os ombros giram contra o passo. Braços e arma são uma peça só (as mãos nunca soltam a arma) e se
   * movem como uma mola com o peso de cada arma (`WEAPON_PROFILES`): pronto baixo parado, arma baixa na marcha, sobem
   * para mirar, balançam com o sobe-e-desce do quadril e dão o coice no tiro. Parado: respiração, troca de apoio e um
   * olhar em volta, cada um no seu tempo; com alvo, base de tiro (pés afastados, joelhos dobrados, peso à frente).
   */
  private poseSquad(dt: number, step: number, aimRel: number | null, moving: boolean): void {
    const sq = this.squad;
    if (!sq) return;
    // pendurado no paraquedas (22/12): pernas juntas e soltas; no toque, os joelhos dobram
    const jump = this.chute instanceof SquadChutes && !this.landed ? this.chute : null;
    this.touch = Math.max(0, this.touch - dt * 1.8);
    const touchSoak = Math.sin(Math.min(1, this.touch) * Math.PI * 0.5) * this.touch;
    const fallsNow = this.falls !== null;
    if (jump) aimRel = null;
    this.shock.age += dt;
    sq.clock += dt;
    // rumo do corpo: segue o da tropa com atraso (a simulação vira de uma vez); a velocidade de giro inclina na curva
    // furtivo (espião, 14/12): tudo mais macio (vira em arco, arranca e para sem tranco)
    const sneak = sq.men[0]?.def.stealth ?? 0;
    const mg = this.mg;
    if (mg) {
      // Equipe de Metralhadora: quem mira é a arma no tripé (`mgRig.ts`); os soldados ficam nos postos
      mg.step(dt, aimRel === null ? null : this.facing - aimRel);
      aimRel = null;
    }
    const wantYaw = mg ? -mg.heading(this.facing) : -this.facing;
    const dYaw = Math.atan2(Math.sin(wantYaw - sq.yaw), Math.cos(wantYaw - sq.yaw));
    const yawStep = dt > 0 ? dYaw * (1 - Math.exp(-dt * (mg && mg.d > 0.1 ? 3.5 : 9 - 4.5 * sneak))) : dYaw;
    sq.yaw += yawStep;
    if (dt > 0) sq.turn += (yawStep / dt - sq.turn) * (1 - Math.exp(-dt * 6));
    this.body.rotation.y = sq.yaw;
    if (dt > 0) {
      // ritmo suavizado: a passada segue a velocidade média, não cada tranco da interpolação entre snapshots
      const before = sq.pace;
      sq.pace += (step / dt - sq.pace) * (1 - Math.exp(-dt * (5 - 2 * sneak)));
      if (!moving && Math.abs(step) < 1e-4) sq.pace *= Math.exp(-dt * 6);
      sq.accel += ((sq.pace - before) / dt - sq.accel) * (1 - Math.exp(-dt * 8));
    }
    // posição desenhada: a interpolação entre snapshots chega aos trancos (quadro parado, quadro dobrado), o que faria o
    // pé plantado pular no chão; a esquadra anda na velocidade suavizada e corrige o resto aos poucos, sem atraso fixo
    if (Number.isNaN(sq.sx) || Math.hypot(this.renderPos.x - sq.sx, this.renderPos.y - sq.sy) > 0.6) {
      sq.sx = this.renderPos.x;
      sq.sy = this.renderPos.y;
    } else {
      sq.sx += Math.cos(this.facing) * sq.pace * dt;
      sq.sy += Math.sin(this.facing) * sq.pace * dt;
      const kc = 1 - Math.exp(-dt * 4);
      sq.sx += (this.renderPos.x - sq.sx) * kc;
      sq.sy += (this.renderPos.y - sq.sy) * kc;
    }
    this.body.position.x = sq.sx - this.renderPos.x;
    this.body.position.z = sq.sy - this.renderPos.y;
    const v = Math.abs(sq.pace);
    const dir = sq.pace < 0 ? -1 : 1;
    // virando parado (13/12): a esquadra dá passinhos no lugar em vez de girar como uma peça só (os pés levantam e
    // pousam onde estão; sem andar, o contato é zero e nada escorrega)
    const turning = (1 - smoothstep(0.04, 0.5, v)) * smoothstep(0.35, 1.4, Math.abs(sq.turn));
    const vGait = Math.max(v, 0.55 * Math.max(turning, mg ? mg.shuffle : 0));
    const g = gaitFor(vGait, gait, sneak);
    if (vGait > v) g.contact *= v / vGait;
    sq.phase = (sq.phase + g.cadence * dt) % 1;
    // peso da marcha: 0 parado, 1 andando (os pés vão da base parada para o ciclo)
    const gwSquad = jump ? 0 : Math.max(smoothstep(0.04, 0.5, v), turning, mg ? mg.shuffle : 0);
    const roll = THREE.MathUtils.clamp(-sq.turn * v * 0.035, -0.14, 0.14);
    const L1 = LEG.thigh;
    for (let i = 0; i < sq.men.length; i++) {
      const man = sq.men[i]!;
      const d = man.def;
      const w = d.weapon;
      const pr = man.persona;
      const phase = (sq.phase + i * 0.37) % 1;
      // encolhido pela explosão: abaixa num instante, cada um no seu tempo, e levanta em cerca de um segundo
      const sa = this.shock.age - (Math.sin(man.seed * 5.1) * 0.5 + 0.5) * 0.12;
      const duck = sa < 0 || sa > 2.2 || fallsNow ? 0 : this.shock.k * smoothstep(0, 0.12, sa) * (1 - smoothstep(0.45 + 0.25 * Math.sin(man.seed), 1.6, sa));
      const soak = Math.max(touchSoak, duck * 1.5);
      // base de tiro: com alvo e parado, pés afastados (esquerdo à frente), joelhos dobrados e o peso à frente
      // sniper e observador (17/12): ajoelham (mirando ou camuflados) em vez da base de tiro em pé
      const wantStance = aimRel !== null && gwSquad < 0.5 && !d.kneel ? 1 : 0;
      man.stance += (wantStance - man.stance) * (1 - Math.exp(-dt * 5));
      const st = man.stance;
      const wantKneel = d.kneel && (aimRel !== null || this.camoHold) && gwSquad < 0.5 ? 1 : 0;
      man.kneel += (wantKneel - man.kneel) * (1 - Math.exp(-dt * (wantKneel ? 4 : 6)));
      if (mg && i === 1) man.kneel = mg.low(1);
      const fall = this.falls?.[i];
      if (fall) {
        fall.t += dt;
        man.kneel = kneesGive(fall);
      }
      const kn = smoothstep(0, 1, man.kneel);
      const knee = mg ? HEEL : KNEEL;
      // quadril e pernas (13/12): parado com alvo, a base vira para ele (o tronco só completa); andando, as pernas
      // seguem o rumo. Ao girar a base, os pés dão passos (não escorregam no chão)
      const pelvisWant = aimRel !== null ? THREE.MathUtils.clamp(aimRel, -0.9, 0.9) * 0.6 * (1 - smoothstep(0.04, 0.5, v)) : 0;
      spring(man.pelvis, pelvisWant, 6, 1, dt);
      // postos da metralhadora: o atirador senta (`sit`), o municiador ajoelha
      const seat = mg ? mg.low(i) : 0;
      const sit = i === 0 ? seat : 0;
      const gw = Math.max(gwSquad, smoothstep(0.25, 1.1, Math.abs(man.pelvis.v)) * (1 - smoothstep(0.04, 0.5, v))) * (1 - seat);
      // troca de apoio parado: o quadril vai devagar de uma perna para a outra
      const shift = Math.sin(sq.clock * 0.31 * pr.tempo + man.seed) * 0.011 * (1 - gw) * (1 - st) * (1 - 0.5 * sneak);
      for (let j = 0; j < 2; j++) {
        const f = feet[j]!;
        footAt(g, (phase + j * 0.5) % 1, dir, f);
        // base parada: pés sob o quadril, ou em base de tiro (esquerdo à frente, direito atrás)
        const restX = (j === 0 ? 0.07 : -0.055) * st + (j === 0 ? 0.012 : -0.012) * (1 - st);
        f.x = restX + (f.x - restX) * gw;
        f.y = LEG.sole + (f.y - LEG.sole) * gw;
        f.pitch *= gw;
        // ajoelhado: pé esquerdo plantado à frente, joelho direito no chão com o pé atrás apoiado na ponta
        if (kn > 0) {
          f.x += ((j === 0 ? knee.front : knee.back) - f.x) * kn;
          f.y += ((j === 0 ? LEG.sole : knee.toeY) - f.y) * kn;
          f.pitch += ((j === 0 ? 0 : knee.toePitch) - f.pitch) * kn;
        }
        if (sit > 0) {
          f.x += (SIT.foot - (j === 0 ? 0 : 0.03) - f.x) * sit;
          f.y += (LEG.sole - f.y) * sit;
          f.pitch += (0.12 - f.pitch) * sit;
        }
        if (jump) {
          // perto do chão as pernas se juntam à frente, prontas para o toque
          const ready = 1 - smoothstep(0.05, 0.3, this.fall);
          f.x = 0.02 + 0.05 * ready + 0.025 * Math.sin(sq.clock * 2.1 + man.seed + j * 0.7) * (1 - ready);
          f.y = LEG.sole + 0.012 + 0.03 * ready;
          f.pitch = -0.45 * (1 - ready);
        }
      }
      // quadril: desce com a velocidade (joelhos dobrados) e na base de tiro; sobe e desce pouco no ciclo; nunca
      // acima do que os pés de apoio alcançam
      const mid = (phase - g.duty / 2) * Math.PI * 4;
      // furtivo parado: joelhos um pouco dobrados, pronto para sair
      let hy = d.hip[1] - g.crouch * gw - (0.004 + 0.018 * sneak) * (1 - gw) - 0.022 * st + Math.cos(mid) * g.bob * gw;
      hy += (knee.hip - hy) * kn;
      hy += (SIT.hip - hy) * sit;
      hy -= 0.13 * soak;
      hy += Math.sin(sq.clock * 1.6 * pr.tempo + man.seed) * 0.0025 * (1 - gw);
      for (const f of feet) if (f.planted || gw < 1) hy = Math.min(hy, hipReach(f.x, f.y));
      // aceleração vertical do quadril (empurra a arma: a massa à frente do ombro balança com o corpo)
      const hyVel = dt > 0 ? (hy - man.hy) / dt : 0;
      const hyAcc = dt > 0 ? THREE.MathUtils.clamp((hyVel - man.hyVel) / dt, -30, 30) : 0;
      man.hy = hy;
      man.hyVel = hyVel;
      const hx = d.hip[0];
      // no passo, o quadril passa para o lado da perna de apoio
      const hz = d.hip[2] + LEG_SIDE[0]! * Math.cos((phase - g.duty / 2) * Math.PI * 2) * 0.16 * gw * (1 - g.run) * (1 - 0.6 * sneak) + shift;
      const thighs = sq.thighs[d.legs]!;
      const shins = sq.shins[d.legs]!;
      const footMesh = sq.feet[d.legs]!;
      // pernas no referencial do quadril girado (centro do quadril do soldado)
      pelvisM.makeTranslation(hx, 0, d.hip[2]).multiply(tmpM.makeRotationY(man.pelvis.x)).multiply(legM.makeTranslation(-hx, 0, -d.hip[2]));
      for (let j = 0; j < 2; j++) {
        const f = feet[j]!;
        solveLeg(hy, f.x, f.y, leg);
        const z = hz + LEG_SIDE[j]! * (jump ? 0.8 : 1 + pr.width * 4 * (1 - gw));
        // cada perna gira no próprio quadril (abertas em volta do tripé)
        splayM.copy(pelvisM);
        if (sit > 0) splayM.multiply(tmpM.makeTranslation(hx, 0, z)).multiply(tmpM.makeRotationY(-Math.sign(LEG_SIDE[j]!) * SIT.splay * sit)).multiply(tmpM.makeTranslation(-hx, 0, -z));
        tmpQ.setFromAxisAngle(Z_AXIS, leg.thigh);
        thighs.setMatrixAt(man.legSlot + j, legM.compose(tmpV.set(hx, hy, z), tmpQ, ONE).premultiply(splayM));
        const kx = hx + Math.sin(leg.thigh) * L1;
        const ky = hy - Math.cos(leg.thigh) * L1;
        tmpQ.setFromAxisAngle(Z_AXIS, leg.shin);
        shins.setMatrixAt(man.legSlot + j, legM.compose(tmpV.set(kx, ky, z), tmpQ, ONE).premultiply(splayM));
        tmpQ.setFromAxisAngle(Z_AXIS, f.pitch);
        footMesh.setMatrixAt(man.legSlot + j, legM.compose(tmpV.set(hx + f.x, f.y, z), tmpQ, ONE).premultiply(splayM));
        // pisada na areia (1.8.43): o pé que pousa (andando) deixa a marca e levanta um pouco de areia
        if (this.sand && i < 16) {
          const k = i * 2 + j;
          const down = f.planted && gw > 0.5 ? 1 : 0;
          if (down && !this.footDown[k]) this.footfall(this.body, legM, v);
          this.footDown[k] = down;
        }
      }
      // tronco: inclina com a velocidade e a base de tiro, mais ao arrancar e para trás ao frear (mola que assenta);
      // gira para o alvo (o que o quadril não girou); ombros contra o passo
      const leanWant = 0.45 * soak + g.lean * gw + 0.13 * st + 0.09 * kn + SIT.lean * sit + (mg && i === 1 ? 0.4 * kn : 0) + 0.06 * sneak * (1 - gw) + pr.slump * (1 - st) + THREE.MathUtils.clamp(sq.accel * 0.03 * dir, -0.12, 0.16) * (1 - 0.5 * sneak);
      spring(man.lean, leanWant, 7 - 2.5 * sneak, 0.65 + 0.2 * sneak, dt);
      // olhar em volta (parado sem alvo; o furtivo mais e mais vezes, e andando dá uma olhada para trás de vez em
      // quando): agora é a cabeça que olha, e o tronco só acompanha um pouco
      const look =
        aimRel === null
          ? Math.sin(sq.clock * (0.23 + 0.2 * sneak) * pr.tempo + man.seed * 1.7) * (0.32 + 0.3 * sneak) * (1 - gw) * Math.max(0, Math.sin(sq.clock * (0.11 + 0.1 * sneak) + man.seed)) +
            sneak * gw * 0.35 * Math.max(0, Math.sin(sq.clock * 0.45 + man.seed)) ** 6
          : 0;
      const aimYaw = aimRel === null ? look * 0.3 : THREE.MathUtils.clamp(aimRel, -0.9, 0.9);
      spring(man.aim, aimYaw, 5.5, 0.9, dt);
      // o tronco gira sobre o quadril só o que falta (no máximo ~30° de torção na cintura)
      const torsoRel = THREE.MathUtils.clamp(man.aim.x - man.pelvis.x, -0.55, 0.55);
      const swing = Math.sin(phase * Math.PI * 2) * (0.07 + 0.06 * g.run) * gw * (1 - 0.55 * sneak);
      spring(man.twist, swing, 18, 0.8, dt);
      const breath = Math.sin(sq.clock * 1.6 * pr.tempo + man.seed) * 0.01 * (1 - gw);
      // tiro (19/12): o disparo dá três impulsos, cada um na sua mola: o cano salta rápido (`flip`) e segue subindo
      // devagar com o peso da arma (`arm`), a arma recua no ombro (`back`) e o coice chega ao corpo (`recoil`)
      const before = man.shot;
      man.shot += dt;
      let kick = before < 0 && man.shot >= 0 ? 1 : 0;
      if (man.burst > 0 && (man.burstIn -= dt) <= 0) {
        man.burst--;
        man.burstIn += man.burstGap;
        kick += BURST_KICK;
      }
      if (kick) {
        if (mg && i === 0) mg.shot();
        if (d.bolt) man.chamber = BOLT_DELAY;
        man.flip.v += w.kick * 0.9 * kick;
        man.arm.v += w.kick * 0.55 * kick;
        man.back.v -= w.back * 28 * kick;
        man.recoil.v += w.shove * 26 * kick;
      }
      const releasing = man.fire && man.shot >= 0;
      // fuzil de ferrolho: assentado o coice, a mão direita maneja o ferrolho; um tiro novo no meio apressa o que falta
      const bolt = d.bolt;
      if (bolt) {
        if (man.bolt < 1) man.bolt = Math.min(1, man.bolt + ((dt * (0.75 + pr.tempo * 0.25)) / bolt.secs) * (man.chamber > 0 ? 1.8 : 1));
        if (man.chamber > 0 && (man.chamber -= dt) <= 0) {
          if (man.bolt >= 1) man.bolt = 0;
          else man.chamber = 1e-3;
        }
      }
      const work = bolt && man.bolt < 1 ? boltGrip(man.bolt) : 0;
      const drawn = work ? boltOpen(man.bolt) : 0;
      spring(man.flip, 0, 30, 0.5, dt);
      spring(man.recoil, 0, 15, 0.62, dt);
      // o tronco balança para trás com o coice (~1,4° no fuzil), menos ajoelhado (o corpo apoiado segura mais)
      const rock = man.recoil.x * 0.025 * (1 - 0.4 * kn);
      tmpE.set(roll + shift * 1.5 + pr.tilt * 0.15 * (1 - gw), man.pelvis.x + torsoRel - man.twist.x * 0.6, -man.lean.x + breath + rock, 'YZX');
      tmpQ.setFromEuler(tmpE);
      // e o peso vai para trás com ele (os pés seguem plantados)
      torsoM.compose(tmpV.set(hx - man.recoil.x * 0.008 * Math.cos(man.pelvis.x + torsoRel), hy, hz + man.recoil.x * 0.008 * Math.sin(man.pelvis.x + torsoRel)), tmpQ, ONE);
      for (const mesh of sq.parts[d.torso]!) mesh.setMatrixAt(man.torsoSlot, torsoM);
      // cabeça (pescoço): olha em volta, fica firme contra o giro dos ombros no passo, segue a mira e desce o queixo
      // até a arma no ombro; compensa parte da inclinação do tronco (o olhar fica no horizonte)
      const aiming = aimRel !== null ? 1 : 0;
      const headWant = THREE.MathUtils.clamp((aimRel === null ? look * 0.7 : man.aim.x - man.pelvis.x - torsoRel) + man.twist.x * 0.5, -0.95, 0.95);
      spring(man.headYaw, headWant, 7, 0.85, dt);
      // no coice a cabeça desfaz metade do balanço do tronco (o rosto fica na coronha, o olhar no alvo)
      const nodWant = man.lean.x * 0.6 - 0.07 * aiming * (1 - gw * 0.5) + Math.cos(mid) * 0.02 * gw * g.run - pr.slump * 0.5 - rock * 0.5 - 0.07 * sit + BOLT_WORK.nod * work;
      spring(man.nod, nodWant, 9, 0.8, dt, -hyAcc * 0.04);
      tmpE.set(pr.tilt * (1 - aiming), man.headYaw.x, man.nod.x + breath * 0.5, 'YZX');
      headM.makeTranslation(NECK[0], NECK[1], NECK[2]).multiply(tmpM.makeRotationFromEuler(tmpE)).premultiply(torsoM);
      for (const mesh of sq.parts[d.head]!) mesh.setMatrixAt(man.headSlot, headM);
      // arma (mola com o peso da arma): pronto baixo parado, arma baixa na marcha, à frente com alvo; o tiro dá a
      // subida do cano e o recuo no ombro, cada soldado no seu tempo
      const wantArm = aimRel !== null ? 0 : d.carry * (moving || gw > 0.3 ? 1 : w.rest) + pr.carry * Math.sign(d.carry);
      spring(man.arm, wantArm + Math.sin(sq.clock * 0.7 * pr.tempo + man.seed) * 0.012 * (1 - gw), w.freq, w.damp, dt, -hyAcc * w.heave * 0.9);
      spring(man.back, 0, 26, 0.55, dt);
      man.back.x = Math.max(-MAX_BACK, man.back.x);
      shoulderM.makeTranslation(d.shoulder[0], d.shoulder[1], d.shoulder[2]).premultiply(torsoM);
      // arma baixa (13/12): além de girar, a arma desce e vem um pouco à frente (a coronha sai do ombro), e os
      // cotovelos dobram para acompanhar (IK); com o tubo no ombro (carga positiva) ela só gira
      const low = THREE.MathUtils.clamp(-man.arm.x / 0.6, 0, 1.4);
      // balanço lateral (19/12): o alvo é o lado do pé de apoio (o mesmo cosseno que leva o quadril para o lado), e a
      // mola com a frequência da arma dá o atraso da massa: arma leve acompanha o passo, a pesada vai atrás e passa um
      // pouco do ponto. Menor na corrida (o quadril quase não vai para o lado), bem menor mirando, nada ajoelhado
      const side = Math.sign(LEG_SIDE[0]!) * Math.cos((phase - g.duty / 2) * Math.PI * 2);
      const swayAmp = gw * (1 - SWAY.runCut * g.run) * (1 - 0.5 * sneak) * (aimRel !== null ? SWAY.aiming : 1) * (1 - kn) * (0.85 + pr.tempo * 0.15) * (w === WEAPON_PROFILES.briefcase ? SWAY.hanging : 1);
      spring(man.sway, side * swayAmp, w.freq * SWAY.freq, w.damp, dt);
      const sw = man.sway.x;
      armsM.makeTranslation(0.018 * low, -0.022 * low, -0.006 * low + sw * SWAY.slide);
      // a arma fica mais firme que o tronco: desfaz parte do giro dos ombros (estabiliza a mira na marcha); o cano
      // varre para o lado do apoio
      armsM.multiply(tmpM.makeRotationY(man.twist.x * 0.45 - sw * SWAY.yaw));
      armsM.multiply(tmpM.makeRotationZ(man.arm.x + man.flip.x + man.lean.x * 0.35 - BOLT_WORK.dip * work));
      // inclinação em torno do próprio cano (depois do giro para baixo: não desvia para onde ele aponta)
      armsM.multiply(tmpM.makeRotationX(sw * SWAY.cant - BOLT_WORK.cant * work));
      armsM.multiply(tmpM.makeTranslation(man.back.x - BOLT_WORK.pull * drawn, 0, 0));
      armsM.premultiply(shoulderM);
      let place: THREE.Matrix4 | null = fall ? layDown(fall, d.hip[0], d.hip[2]) : null;
      const air = jump?.matrixOf(i);
      if (mg) {
        const post = mg.place(i, d.hip, placeM);
        if (place) post.premultiply(place);
        place = post;
        if (air) place.premultiply(air);
        mg.hold(i, armsM, torsoM, place);
      } else if (air) place = air;
      for (const mesh of sq.parts[d.arms]!) mesh.setMatrixAt(man.armsSlot, armsM);
      if (releasing) {
        if (mg) this.releaseShot(i, mg.gunM, this.body, mg.model.muzzle);
        else this.releaseShot(i, armsM, this.body);
      }
      // braços (IK): do ombro, que sobe e avança um pouco com a arma no ombro (clavícula) e acompanha o passo, até o
      // pulso preso na arma
      const shouldered = 1 - THREE.MathUtils.clamp(Math.abs(man.arm.x) / 0.5, 0, 1);
      for (let j = 0; j < 2; j++) {
        // no coice o ombro da coronha cede junto com a arma (a coronha nunca entra no ombro) e o outro um pouco
        clav.x = (j === 0 ? 0.008 : 0.004) * shouldered + man.back.x * (j === 0 ? 0.85 : 0.25) * shouldered;
        clav.y = (j === 0 ? 0.008 : 0.004) * shouldered + breath * 0.4 + pr.shrug + Math.sin((phase + j * 0.5) * Math.PI * 2) * 0.005 * gw;
        clav.z = 0;
        let hold = armsM;
        if (work && j === 0) {
          boltHand(bolt!, man.bolt, tmpV);
          hold = handM.makeTranslation(tmpV.x, tmpV.y, tmpV.z).premultiply(armsM);
        }
        poseArm(d.bones[j]!, shoulderM, hold, clav, upperM, foreM, undefined, Math.min(1, low));
        for (const mesh of sq.parts[d.upper[j]!]!) mesh.setMatrixAt(man.upperSlot[j]!, upperM);
        for (const mesh of sq.parts[d.fore[j]!]!) mesh.setMatrixAt(man.foreSlot[j]!, foreM);
      }
      if (place) {
        const to = place;
        // tudo que é deste soldado vai junto: para o ar, preso à cúpula dele, ou para o posto na metralhadora
        const lift = (list: THREE.InstancedMesh[], slot: number) => {
          for (const mesh of list) {
            mesh.getMatrixAt(slot, legM);
            mesh.setMatrixAt(slot, legM.premultiply(to));
          }
        };
        for (let j = 0; j < 2; j++) {
          lift([thighs, shins, footMesh], man.legSlot + j);
          lift(sq.parts[d.upper[j]!]!, man.upperSlot[j]!);
          lift(sq.parts[d.fore[j]!]!, man.foreSlot[j]!);
        }
        lift(sq.parts[d.torso]!, man.torsoSlot);
        lift(sq.parts[d.head]!, man.headSlot);
        lift(sq.parts[d.arms]!, man.armsSlot);
      }
      if (man.drape) this.hangCloth(sq, man, man.drape, dt);
    }
    mg?.write();
    if (mg && this.vapor && dt > 0) {
      const k = mg.steam(dt);
      if (k > 0) {
        this.body.updateWorldMatrix(true, false);
        // ponta da camisa, logo atrás da boca
        tmpV.set(mg.model.muzzle[0] - 0.1, mg.model.muzzle[1] + 0.04, mg.model.muzzle[2]).applyMatrix4(mg.gunM).applyMatrix4(this.body.matrixWorld);
        this.vapor(tmpV.x, tmpV.y, tmpV.z, k);
      }
    }
    for (const list of sq.parts) for (const mesh of list) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of sq.thighs) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of sq.shins) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of sq.feet) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Pano dos trajes largos (`drape.ts`): depois da pose pronta, cada peça solta segue o osso dela no seu tempo. */
  private hangCloth(sq: NonNullable<UnitVisual['squad']>, man: NonNullable<UnitVisual['squad']>['men'][number], drape: SoldierDrape, dt: number): void {
    const d = man.def;
    const read = (list: THREE.InstancedMesh[], slot: number, out: THREE.Matrix4): DrapeData | undefined => {
      list[0]!.getMatrixAt(slot, out);
      return list[0]!.userData.drape as DrapeData | undefined;
    };
    groundM.makeRotationY(sq.yaw).setPosition(sq.sx, 0, sq.sy);
    let data = read(sq.parts[d.torso]!, man.torsoSlot, clothM);
    const thigh = sq.thighs[d.legs]!;
    const shin = sq.shins[d.legs]!;
    if (data) {
      const plumb = plumbAngle(groundM, clothM);
      drape.hang(LOOSE.torso, groundM, clothM, CLOTH_AT.torso, THREE.MathUtils.clamp(plumb * 1.8 + Math.abs(man.twist.x) * 2 + man.kneel * 0.35, 0, 1), dt, data, man.torsoSlot);
      for (let j = 0; j < 2; j++) {
        thigh.getMatrixAt(man.legSlot + j, limbM);
        thighAt[j] = thighAngle(clothM, limbM);
      }
      drape.skirt(thighAt, plumb, sq.accel, dt, data, man.torsoSlot);
    }
    data = read(sq.parts[d.head]!, man.headSlot, clothM);
    if (data) drape.hang(LOOSE.head, groundM, clothM, CLOTH_AT.head, Math.min(1, Math.abs(man.headYaw.x) * 1.6), dt, data, man.headSlot);
    for (let j = 0; j < 2; j++) {
      data = read(sq.parts[d.upper[j]!]!, man.upperSlot[j]!, clothM);
      const fore = read(sq.parts[d.fore[j]!]!, man.foreSlot[j]!, limbM);
      const flex = bend(clothM, limbM, 0);
      if (data) drape.hang(LOOSE.upper + j, groundM, clothM, CLOTH_AT.arm, flex, dt, data, man.upperSlot[j]!);
      if (fore) drape.hang(LOOSE.fore + j, groundM, limbM, CLOTH_AT.arm, flex, dt, fore, man.foreSlot[j]!);
      // calça larga (1914): coxa e canela dividem o ponto do joelho
      const slot = man.legSlot + j;
      data = thigh.userData.drape as DrapeData | undefined;
      const low = shin.userData.drape as DrapeData | undefined;
      if (data && low) {
        thigh.getMatrixAt(slot, clothM);
        shin.getMatrixAt(slot, limbM);
        const knee = bend(clothM, limbM, 1);
        drape.hang(LOOSE.leg + j, groundM, clothM, CLOTH_AT.knee, knee, dt, data, slot);
        drape.hang(LOOSE.leg + 2 + j, groundM, limbM, CLOTH_AT.shin, knee, dt, low, slot);
      }
    }
  }

  /** Ordem dada pelo jogador: o anel de seleção abre e volta (1 → 0 em `ACK_S`). */
  private ack = 0;

  ackOrder(): void {
    this.ack = 1;
  }

  setSelected(v: boolean): void {
    this.ring.visible = v;
    this.towed?.setSelected(v);
  }

  /** Mostra as peças dos pacotes instalados e se a unidade está em modernização. */
  setEquipment(mods: readonly ModId[], refitting: boolean): void {
    this.refitRing.visible = refitting;
    const key = mods.join(',');
    if (key === this.equipmentKey) return;
    this.equipmentKey = key;
    this.equipment.clear();
    this.turretEquipment.clear();
    // peças à vista só nos veículos e navios. A infantaria (soldados articulados desde a 1.8.7) tem o casco vazio e
    // medir esse casco quebrava a cena inteira: a partida travava e, ao voltar, a tela de "WebGL" só deixava
    // abandonar (relato de 09/12). Os pacotes da infantaria continuam valendo; só não têm peça no modelo.
    if (!mods.length || UNITS[this.type].armor !== 'vehicle') return;
    // veículo da Grande Guerra: peças da época no lugar das de hoje; os navios e o obuseiro ficam sem peça
    // os da Segunda (25/12) seguem sem peça até as melhorias de 1939 serem escolhidas
    if (this.modelKey.endsWith('~w2')) return;
    if (this.modelKey.includes('~w')) {
      for (const part of epochEquipmentParts(this.type, mods, this.era)) (part.userData.onTurret && this.turret ? this.turretEquipment : this.equipment).add(part);
      return;
    }
    for (const part of equipmentParts(this.type, mods, equipmentFit(this.type, this.era), this.era)) (part.userData.onTurret && this.turret ? this.turretEquipment : this.equipment).add(part);
  }

  /** Tiros da esquadra (19/12): cada soldado armado dispara no seu tempo, da boca da própria arma. */
  private volley: { cb: SquadShot; age: number } | null = null;

  /** Quantos da esquadra levam o lança-rojão ou o fuzil antitanque (os três, em 1939). */
  get tubes(): number {
    return this.squad?.men.filter((m) => m.def.weapon === WEAPON_PROFILES.at || m.def.weapon === WEAPON_PROFILES.schreck).length ?? 0;
  }

  /**
   * Disparo da esquadra: igual a `onFire` (cada soldado dá o coice no seu tempo), e `cb` recebe a boca e a direção da
   * arma de cada soldado armado no quadro em que ele atira. `who` diz quem atira desta vez (quem fica de fora não dá
   * coice). Devolve falso quando a unidade não é uma esquadra.
   */
  fireSquad(cb: SquadShot, rate = 1, who?: (w: WeaponProfile, i: number) => boolean): boolean {
    if (!this.squad) return false;
    this.onFire();
    if (who) this.squad.men.forEach((man, i) => void (who(man.def.weapon, i) || (man.shot = 1)));
    // partida acelerada: os coices também se apertam (o dano chega no relógio da simulação)
    if (rate !== 1) for (const man of this.squad.men) if (man.shot < 0) man.shot /= rate;
    // um tiro ainda pendente sai agora, do jeito que der (nova rajada antes da anterior terminar)
    this.flushVolley();
    let any = false;
    for (const man of this.squad.men) if ((man.fire = man.shot <= 0 && man.def.weapon.kick > 0)) any = true;
    this.volley = any ? { cb, age: 0 } : null;
    return true;
  }

  private releaseShot(i: number, arms: THREE.Matrix4, mesh: THREE.Object3D | undefined, muzzle?: [number, number, number]): void {
    const man = this.squad!.men[i]!;
    man.fire = false;
    const v = this.volley;
    if (!v) return;
    const pos = new THREE.Vector3(...(muzzle ?? man.def.muzzle)).applyMatrix4(arms);
    const dir = new THREE.Vector3(1, 0, 0).transformDirection(arms);
    if (mesh) {
      mesh.updateWorldMatrix(true, false);
      pos.applyMatrix4(mesh.matrixWorld);
      dir.transformDirection(mesh.matrixWorld);
    }
    const burst = v.cb(pos, dir, man.def.weapon, i);
    if (burst && burst.rounds > 1) {
      man.burst = burst.rounds - 1;
      man.burstIn = man.burstGap = burst.gap;
    }
    if (!this.squad!.men.some((m) => m.fire)) this.volley = null;
  }

  /** Solta o que sobrou da rajada pela boca da esquadra (unidade sem pose por um tempo: longe ou escondida). */
  private flushVolley(): void {
    const v = this.volley;
    if (!v || !this.squad) return;
    this.volley = null;
    const dir = new THREE.Vector3(Math.cos(this.drawnFacing), 0, Math.sin(this.drawnFacing));
    this.squad.men.forEach((man, i) => {
      if (!man.fire) return;
      man.fire = false;
      v.cb(this.muzzleWorld(), dir.clone(), man.def.weapon, i);
    });
  }

  onFire(): void {
    this.recoil = 1;
    this.subAlarm = SUB_ALARM;
    this.towed?.fire();
    // esquadra: cada soldado dá o seu tiro, um pouco depois do outro
    if (this.squad) for (const man of this.squad.men) man.shot = -man.def.delay - Math.random() * 0.04;
    // veículo de rodas: o tiro empurra o chassi para trás na suspensão (a traseira afunda e volta)
    if (!this.model.motion.treads) this.fireKick = 1;
    // veículo sem projétil desenhado: o coice vem aqui (com projétil, a cada tiro em `fireGun`)
    if (!this.model.shot) this.shotKick(0.2);
  }

  /** Impulso do tiro no chassi e na torre (veículos), na direção do cano; `recoil` é o recuo do cano do modelo. */
  private shotKick(recoil: number): void {
    if (UNITS[this.type].armor !== 'vehicle' || UNITS[this.type].naval || this.squad) return;
    // (22/12) cresce mais que o curso do cano: o canhão automático só treme, o obus sacode o veículo inteiro
    const amp = THREE.MathUtils.clamp(Math.pow(recoil / 0.4, 1.3), 0.3, 1.7);
    this.kickAmp = amp;
    // mais massa nas lagartas: o tanque balança menos que o blindado de rodas com o mesmo tiro
    const mass = this.model.motion.treads ? 0.75 : 1;
    const a = this.turret ? this.turretAngle : 0;
    this.hullPitch.v += amp * 0.76 * mass * Math.cos(a);
    this.hullRoll.v += amp * 0.76 * mass * Math.sin(a);
    this.turretRock.v += amp * 0.8;
    // o veículo inteiro escorrega um pouco para trás nas lagartas ou nos pneus e volta
    this.hullSlide.v -= amp * 1.5 * mass;
    this.slideAngle = a;
  }

  /** Cada foguete que sai sacode o casulo um pouco (sem mexer no chassi). */
  rocketKick(index = -1): void {
    this.podKick = 1;
    const pod = this.model.pod;
    if (!this.noses || !pod) return;
    const i = index >= 0 ? index % pod.tubes.length : this.loaded.indexOf(true);
    if (i < 0 || !this.loaded[i]) return;
    this.loaded[i] = false;
    this.noses.setMatrixAt(i, tmpM.makeScale(0, 0, 0));
    this.noses.instanceMatrix.needsUpdate = true;
    // a guarnição recarrega o casulo pouco depois da salva, tubo a tubo
    this.reloadAt = this.reloadClock + 2.8;
  }

  /** Rumo (rotação Y do modelo) em que a torre alcança `want` sem sair do setor, ou null se o alvo fica no ponto cego. */
  private static bearing(def: { min: number; max: number }, want: number, from: number): number | null {
    let best: number | null = null;
    for (const w of [want - Math.PI * 2, want, want + Math.PI * 2])
      if (w >= def.min - 0.02 && w <= def.max + 0.02 && (best === null || Math.abs(w - from) < Math.abs(best - from))) best = w;
    return best;
  }

  /**
   * Rampa da lancha. Ela chega contornando a costa e para de lado; parada junto da terra, vira a proa para a praia mais
   * próxima (`steer`) e baixa a rampa devagar; ao sair, recolhe mais depressa. Só visual: a regra não usa o rumo dela.
   */
  private updateRamp(dt: number, moving: boolean): void {
    const R = this.model.ramp!;
    if (moving || this.death !== null) {
      this.rampStill = 0;
      this.beachYaw = null;
    } else {
      const before = this.rampStill;
      this.rampStill += dt;
      if (before <= 0.5 && this.rampStill > 0.5) this.beachYaw = this.findBeach(R.reach);
    }
    const off = this.beachYaw === null ? 9 : this.beachYaw - this.drawnFacing;
    const down = Math.cos(off) > 0.985 && this.beachYaw !== null;
    this.rampOpen = THREE.MathUtils.clamp(this.rampOpen + dt * (down ? 0.8 : -1.1), 0, 1);
    this.ramp!.rotation.z = THREE.MathUtils.lerp(R.up, R.down, smoothstep(0, 1, this.rampOpen));
  }

  /** Rumo da terra mais próxima do centro do barco, até `reach` (o meio da faixa mais próxima; entre iguais, a que pede menos giro). */
  private findBeach(reach: number): number | null {
    const dist: number[] = [];
    let best = -1;
    for (let k = 0; k < 24; k++) {
      const a = this.drawnFacing + (k * Math.PI) / 12;
      dist[k] = Infinity;
      for (let d = 1; d <= reach; d += 0.25)
        if (this.ground.height(this.renderPos.x + Math.cos(a) * d, this.renderPos.y + Math.sin(a) * d) > WATER.level + SHORE) {
          dist[k] = d;
          break;
        }
      const turn = (n: number) => Math.min(n, 24 - n);
      if (dist[k]! < Infinity && (best < 0 || dist[k]! < dist[best]! || (dist[k] === dist[best] && turn(k) < turn(best)))) best = k;
    }
    if (best < 0) return null;
    // abre para os dois lados enquanto a terra continua à mesma distância e aponta para o meio
    const near = (k: number) => dist[(k + 24) % 24]! <= dist[best]! + 0.25;
    let [lo, hi] = [best, best];
    while (hi - lo < 10 && (near(lo - 1) || near(hi + 1))) {
      if (near(lo - 1)) lo--;
      if (near(hi + 1)) hi++;
    }
    return this.drawnFacing + (((lo + hi) / 2) * Math.PI) / 12;
  }

  /** Torres do encouraçado: cada uma segue o alvo no próprio setor, ergue os canos e recua no disparo. */
  private updateBatteries(dt: number, aimAngle: number | null): void {
    const B = this.model.battery;
    if (!B) return;
    const want = aimAngle === null ? null : Math.atan2(Math.sin(this.drawnFacing - aimAngle), Math.cos(this.drawnFacing - aimAngle));
    for (const t of this.batteries) {
      const to = want === null ? null : UnitVisual.bearing(t.def, want, t.yaw);
      const goal = to ?? t.def.rest;
      const step = B.slew * dt * (to === null ? 0.45 : 1);
      t.yaw += THREE.MathUtils.clamp((goal - t.yaw) * Math.min(1, dt * 5), -step, step);
      t.house.rotation.y = t.yaw;
      t.guns.rotation.z += ((to === null ? B.elev.rest : B.elev.fire) - t.guns.rotation.z) * Math.min(1, dt * 1.8);
      // recuo curto e volta lenta (freio hidráulico)
      t.age += dt;
      const back = smoothstep(0, 0.05, t.age) * (1 - smoothstep(0.12, 1.5, t.age));
      t.guns.position.x = B.gunPivot[0] - back * B.recoil;
    }
  }

  /** Torres que alcançam o rumo `aim` (mundo) agora, da mais alinhada para a menos; sempre ao menos uma. */
  batteriesOn(aim: number): number[] {
    const want = Math.atan2(Math.sin(this.drawnFacing - aim), Math.cos(this.drawnFacing - aim));
    const off = this.batteries.map((t, i) => {
      const to = UnitVisual.bearing(t.def, want, t.yaw);
      return { i, d: to === null ? Infinity : Math.abs(to - t.yaw) };
    });
    off.sort((p, q) => p.d - q.d || p.i - q.i);
    const ready = off.filter((o) => o.d < 0.3);
    return (ready.length ? ready : off.slice(0, 1)).map((o) => o.i);
  }

  /** Quantos canos tem a torre `i`. */
  barrelsOf(i: number): number {
    return turretOf(this.model.battery!, this.batteries[i]!.def).muzzles.length;
  }

  /** Disparo de um cano da torre `i`: recuo, coice no casco e a boca no mundo. */
  fireBattery(i: number, barrel: number, outPos: THREE.Vector3, outDir: THREE.Vector3): void {
    const t = this.batteries[i]!;
    const { muzzles } = turretOf(this.model.battery!, t.def);
    if (t.age > 0.2) {
      t.age = 0;
      this.shotKick(0.2);
    }
    t.guns.updateWorldMatrix(true, false);
    outPos.set(...muzzles[barrel % muzzles.length]!).applyMatrix4(t.guns.matrixWorld);
    outDir.set(1, 0, 0).transformDirection(t.guns.matrixWorld);
  }

  /** Fumaça de carvão das chaminés: grossa andando, um fio parado. */
  private steam(dt: number, speed: number): void {
    const F = this.model.funnels;
    if (!F || !this.smoke || this.death !== null) return;
    const k = Math.min(1, Math.abs(speed) / UNITS[this.type].speed);
    this.smokeDue = Math.min(4, this.smokeDue + dt * (1.6 + 5.5 * k) * F.length * (this.model.oilFired ? 0.3 : 1));
    if (this.smokeDue < 1) return;
    this.body.updateWorldMatrix(true, false);
    while (this.smokeDue >= 1) {
      this.smokeDue--;
      tmpDir.set(...F[this.smokeNext++ % F.length]!).applyMatrix4(this.body.matrixWorld);
      this.smoke(tmpDir.x, tmpDir.y, tmpDir.z, this.model.oilFired ? k * 0.4 : k);
    }
  }

  /** Escapamento do motor de 1914: um fio parado, mais andando e um sopro escuro quando arranca. */
  private exhaust(dt: number, speed: number): void {
    const E = this.model.exhaust;
    if (!E || !this.fumes || this.death !== null) return;
    const v = Math.min(1, Math.abs(speed) / UNITS[this.type].speed);
    // esforço do motor: sobe com a aceleração e cai devagar
    this.load = Math.max(this.load * Math.exp(-dt * 1.6), Math.min(1, Math.max(0, (this.vm?.effort ?? 0) / 2.2)));
    this.fumesDue = Math.min(3, this.fumesDue + dt * (1.6 + 4.5 * v + 9 * this.load));
    if (this.fumesDue < 1) return;
    this.fumesDue--;
    this.body.updateWorldMatrix(true, false);
    tmpDir.set(...E).applyMatrix4(this.body.matrixWorld);
    const a = this.drawnFacing;
    this.fumes(tmpDir.x, tmpDir.y, tmpDir.z, -Math.cos(a) * 0.5, -Math.sin(a) * 0.5, Math.min(1, 0.12 + 0.28 * v + 0.6 * this.load));
  }

  /** Recarga visual do casulo: um tubo a cada 0,3 s, depois da pausa da salva. */
  private reloadPod(dt: number): void {
    this.reloadClock += dt;
    const pod = this.model.pod;
    if (!this.noses || !pod || this.reloadClock < this.reloadAt) return;
    const i = this.loaded.indexOf(false);
    if (i < 0) return;
    this.loaded[i] = true;
    const t = pod.tubes[i]!;
    this.noses.setMatrixAt(i, tmpM.makeTranslation(t[0] - 0.01, t[1], t[2]));
    this.noses.instanceMatrix.needsUpdate = true;
    this.reloadAt = this.reloadClock + 0.3;
  }

  /**
   * Disparo de um cano: recua, e devolve a boca e a direção de saída em coordenadas de mundo
   * (a antiaérea alterna os dois canos). Sem canos próprios, usa a boca da torre.
   */
  fireGun(outPos: THREE.Vector3, outDir: THREE.Vector3): void {
    if (this.towed) {
      this.towed.fire();
      this.towed.muzzleWorld(outPos, outDir);
      return;
    }
    if (!this.guns.length) {
      this.recoil = 1;
      this.shotKick(0.2);
      this.muzzleWorld(outPos);
      outDir.set(Math.cos(this.drawnFacing), 0, Math.sin(this.drawnFacing)).normalize();
      return;
    }
    const g = this.guns[this.nextGun % this.guns.length]!;
    this.nextGun++;
    g.recoil = 1;
    g.age = 0;
    this.recoil = 1;
    this.shotKick(g.def.recoil);
    const mount = g.barrel.parent!;
    mount.updateWorldMatrix(true, false);
    outPos.set(...g.def.muzzle).applyMatrix4(mount.matrixWorld);
    outDir.set(1, 0, 0).transformDirection(mount.matrixWorld);
  }

  /**
   * Boca de um tubo do casulo e a direção de saída, em coordenadas de mundo (lança-foguetes).
   * Sem casulo, usa a boca do cano.
   */
  tubeWorld(index: number, outPos: THREE.Vector3, outDir: THREE.Vector3): void {
    const pod = this.model.pod;
    if (!this.pod || !pod) {
      this.muzzleWorld(outPos);
      outDir.set(Math.cos(this.drawnFacing), 0.6, Math.sin(this.drawnFacing)).normalize();
      return;
    }
    this.pod.updateWorldMatrix(true, false);
    const tube = pod.tubes[index % pod.tubes.length]!;
    outPos.set(...tube).applyMatrix4(this.pod.matrixWorld);
    outDir.set(1, 0, 0).transformDirection(this.pod.matrixWorld);
  }

  /** Casulo já erguido o bastante para a salva sair na direção certa. */
  get podReady(): boolean {
    const pod = this.model.pod;
    return !pod || this.podElev > pod.raised - 0.08;
  }

  /** Boca do tubo de míssil interceptador `index` (antiaérea do Futuro Próximo) e a direção dele, no mundo. */
  launcherWorld(index: number, outPos: THREE.Vector3, outDir: THREE.Vector3): void {
    const l = this.model.launchers;
    if (!l?.length || !this.turret) {
      this.muzzleWorld(outPos);
      outDir.set(0, 1, 0);
      return;
    }
    this.turret.updateWorldMatrix(true, false);
    outPos.set(...l[index % l.length]!).applyMatrix4(this.turret.matrixWorld);
    outDir.set(0.6, 0.8, 0).transformDirection(this.turret.matrixWorld);
  }

  /** Posição de mundo da boca do cano (para efeitos de disparo). */
  muzzleWorld(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.towed) {
      this.towed.muzzleWorld(out, tmpDir);
      return out;
    }
    const parent = this.turret ?? this.body;
    parent.updateWorldMatrix(true, false);
    if (this.mg) return out.set(...this.mg.model.muzzle).applyMatrix4(this.mg.gunM).applyMatrix4(parent.matrixWorld);
    return out.copy(this.muzzleLocal).applyMatrix4(parent.matrixWorld);
  }

  /**
   * Destruída: em vez de sumir, o veículo tomba de lado e afunda devagar (os destroços ficam um
   * pouco no chão) e o soldado cai. Sem barra de vida nem anel de seleção.
   */
  /** Topo da carcaça de um veículo destruído (onde o fogo dela se apoia), ou 0 quando não há carcaça. */
  get wreckTop(): number {
    if (!this.death || UNITS[this.type].armor !== 'vehicle' || UNITS[this.type].naval) return 0;
    return Math.max(0, 0.42 + this.body.position.y);
  }

  /**
   * Fora do quadro (24/12): a tropa inteira deixa de ser desenhada. As malhas em lote dos soldados, rodas e esteiras não
   * têm corte próprio (a caixa delas não acompanha a pose), então antes todas as tropas do mapa iam para a placa.
   */
  offscreen = false;

  /**
   * Peças da esquadra para o lote da cena (`SquadBatch`, 24/12), ou null quando a tropa não é de soldados. Quem chama
   * passa a desenhá-las: as malhas daqui saem da cena e só guardam a pose.
   */
  private squadSource: SquadSource | null = null;
  toBatch(): SquadSource | null {
    if (!this.squad) return null;
    if (!this.squadSource) {
      const sq = this.squad;
      const meshes = [...sq.parts.flat(), ...sq.thighs, ...sq.shins, ...sq.feet, ...(this.mg?.meshes ?? [])];
      // fora da árvore da cena: nada a percorrer nem a mandar para a placa (a matriz delas é a do corpo)
      for (const m of meshes) m.removeFromParent();
      const era = () => this.era;
      this.squadSource = {
        get era() {
          return era();
        },
        meshes,
        body: this.body,
      };
    }
    return this.squadSource;
  }

  setOffscreen(v: boolean): void {
    if (v === this.offscreen) return;
    this.offscreen = v;
    this.group.visible = !v;
  }

  beginDeath(): void {
    if (this.death) return;
    this.setOffscreen(false);
    // Grande Guerra (25/12): tom mais sério. Cada soldado cai no seu tempo e a carcaça do veículo cede no lugar
    if (epochArmyOf(this.owner, this.era)) {
      const hit = this.shock.age < 0.9 && this.shock.k > 0.35 ? this.shock : null;
      if (this.squad) this.falls = this.squad.men.map(() => (hit ? soldierThrown(hit.dir - this.facing, hit.k) : soldierFall(this.type === 'machine_gun')));
      this.wreck = { lift: { x: 0, v: 0.9 }, roll: { x: 0, v: 0 }, sag: 0.05 + Math.random() * 0.05, yaw: 0.35 + Math.random() * 0.5, charred: false };
    }
    this.death = { t: 0, tilt: 0.25 + Math.random() * 0.25, side: Math.random() < 0.5 ? -1 : 1 };
    this.ring.visible = false;
    this.refitRing.visible = false;
    if (this.driver && !UNITS[this.type].naval) this.driver.group.visible = false;
    // a barra esvazia até o fim e some junto com a queda (`updateDeath`)
    this.hp.kill();
    if (this.reloadBar) this.reloadBar.group.visible = false;
  }

  /** Comprimento do casco (navios); null em terra. */
  get hullLength(): number | null {
    return this.float?.hull.length ?? null;
  }

  get dying(): boolean {
    return this.death !== null;
  }

  /** Última explosão perto da esquadra (só na Grande Guerra): para onde empurrou, com que força e há quanto tempo. */
  private readonly shock = { dir: 0, k: 0, age: 99 };

  /** Explosão perto: a esquadra se encolhe na hora e levanta aos poucos. (dx, dz) aponta da explosão para a tropa. */
  flinch(dx: number, dz: number, power: number): void {
    if (this.shock.age < 0.9 && this.shock.k > power) return;
    this.shock.dir = Math.atan2(dz, dx);
    this.shock.k = Math.min(1, power);
    this.shock.age = 0;
    // a notícia da queda chegou um instante antes do estouro na tela: quem mal começou a cair é jogado
    if (this.falls && this.death && this.death.t < 0.3 && this.shock.k > 0.35)
      for (let i = 0; i < this.falls.length; i++) if (!this.falls[i]!.toss) this.falls[i] = soldierThrown(this.shock.dir - this.facing, this.shock.k);
  }

  /** Queda de cada soldado (só na Grande Guerra; ver `soldierFall`). */
  private falls: SoldierFall[] | null = null;
  /** Carcaça do veículo da Grande Guerra: salto curto, balanço da suspensão, o canto que cedeu e a torre fora do lugar. */
  private wreck: { lift: { x: number; v: number }; roll: { x: number; v: number }; sag: number; yaw: number; charred: boolean } | null = null;

  /**
   * Veículo destruído na Grande Guerra: a explosão o levanta um palmo e o joga de volta, a suspensão balança e cede de um
   * lado, a torre sai do eixo, o cano pende e a pintura queima. Nada de tombar: máquina de várias toneladas fica onde está.
   */
  private slump(dt: number, t: number, side: number): void {
    const w = this.wreck!;
    w.lift.v -= 9 * dt;
    w.lift.x += w.lift.v * dt;
    if (w.lift.x < 0) {
      w.lift.x = 0;
      if (w.lift.v < -0.3) w.roll.v += side * -w.lift.v * 0.9;
      w.lift.v *= -0.18;
    }
    const sag = smoothstep(0.1, 0.9, t);
    spring(w.roll, side * w.sag * sag, 11, 0.32, dt);
    this.body.rotation.x = w.roll.x;
    this.body.rotation.z = -w.sag * 0.7 * sag;
    this.body.position.y = w.lift.x - 0.045 * sag - Math.max(0, t - WRECK_SINK) * 0.35;
    if (this.turret) {
      const off = 1 - (1 - Math.min(1, t / 0.5)) ** 3;
      this.turret.rotation.y = this.turretAngle + side * w.yaw * off;
      this.turret.rotation.x = side * 0.07 * off;
      this.turret.rotation.z = -0.05 * off;
    }
    for (const g of this.guns) g.barrel.rotation.z = -0.16 * smoothstep(0.15, 0.7, t);
    if (!w.charred && t > 0.12) {
      // a troca acontece dentro do clarão: ninguém vê a pintura virar fuligem de um quadro para o outro
      w.charred = true;
      this.body.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.geometry.getAttribute('color')) m.material = charredMaterial();
      });
    }
  }

  /** Anima a queda; devolve false quando terminou (o chamador descarta a unidade). */
  updateDeath(dt: number): boolean {
    const d = this.death;
    if (!d) return false;
    d.t += dt;
    this.hp.tick(dt, false);
    const vehicle = UNITS[this.type].armor === 'vehicle';
    if (UNITS[this.type].naval) {
      // naufrágio (14/12): aderna, embica e afunda devagar; a água ferve com o ar saindo e a espuma fica no lugar
      const k = Math.min(1, d.t / 2.5);
      const ease = 1 - (1 - k) * (1 - k);
      this.body.rotation.x = d.side * d.tilt * 0.9 * ease;
      this.body.rotation.z = d.side * 0.14 * ease;
      const sink = Math.max(0, d.t - 1) * 0.2 * (1 + Math.max(0, d.t - 4) * 0.25);
      this.body.position.y = -sink;
      const fx = waterField.fx;
      const L = this.float?.hull.length ?? 2;
      if (fx && d.t < 8 && Math.random() < dt * 5) {
        const c = Math.cos(this.drawnFacing);
        const s2 = Math.sin(this.drawnFacing);
        const along = (Math.random() - 0.5) * L * 0.8;
        const x = this.renderPos.x + c * along;
        const z = this.renderPos.y + s2 * along;
        fx.bubbles(x, z, 3, 0.3);
        fx.stamp({ x, z, life: 6, r0: 0.25, r1: 0.8, foam: 0.5, rough: 0.7 });
      }
      return d.t < 9;
    }
    if (vehicle && this.wreck) {
      this.slump(Math.min(dt, 0.05), d.t, d.side);
      return d.t < WRECK_SINK + 2.5;
    }
    if (vehicle) {
      // tomba de lado, a torre fica torta e os destroços afundam no fim
      const k = Math.min(1, d.t / 0.6);
      const ease = 1 - (1 - k) * (1 - k);
      this.body.rotation.x = d.side * d.tilt * ease;
      if (this.turret) this.turret.rotation.y = this.turretAngle + d.side * 0.5 * ease;
      // 16/12: a carcaça fica enquanto queima (o fogo dela dura 16–28 s); antes sumia em 6 s e o fogo ficava no ar
      this.body.position.y = -Math.max(0, d.t - WRECK_SINK) * 0.35;
      return d.t < WRECK_SINK + 2.5;
    }
    if (this.falls) {
      // depois que todos assentaram, ninguém mais se mexe: a pose não é refeita
      if (d.t < 2.6) this.poseSquad(dt, 0, null, false);
      this.body.position.y = -Math.max(0, d.t - BODY_REST) * 0.12;
      return d.t < BODY_REST + 2.5;
    }
    // soldados caem para trás e somem na grama
    const k = Math.min(1, d.t / 0.45);
    this.body.rotation.z = (Math.PI / 2) * k * k * 0.95;
    this.body.position.y = 0.05 * k - Math.max(0, d.t - 2) * 0.3;
    return d.t < 3.2;
  }

  /**
   * Atualiza transformações a cada frame. Com `animate` falso (unidade longe da câmera, KAICS
   * Adaptables+ · K-08), só posição e rumo andam neste quadro; o resto da animação (marcha,
   * suspensão, torre, recuo, barra de vida) fica para o próximo, com o tempo acumulado.
   */
  update(dt: number, moving: boolean, aimAngle: number | null, hpFraction: number, showHp: boolean, camera: THREE.Camera, deployed = false, animate = true): void {
    // navio (14/12): senta na onda desenhada (sondagem do casco no WaterField), com inércia e esteira
    const naval = UNITS[this.type].naval;
    if (naval && this.death === null) this.steer(dt);
    if (naval && this.float?.cruises) {
      this.subAlarm = aimAngle !== null ? SUB_ALARM : Math.max(0, this.subAlarm - dt);
      this.float.alarm = this.subAlarm > 0;
    }
    const fp = naval ? this.floatPose(dt) : null;
    // veículo: a posição desenhada vem do motorista (`VehicleMotion.drive`); nos quadros sem animação, a mesma folga
    this.group.position.set(this.renderPos.x + this.vmOffX, (fp ? fp.y : this.vm ? this.vmY : 0) + this.airborne, this.renderPos.y + this.vmOffZ);
    if (fp && this.death === null) {
      this.body.rotation.x = fp.roll;
      this.body.rotation.z = fp.pitch + this.kickAngle();
    }
    if (this.tube) {
      // a tampa gira na dobradiça até ficar quase de pé
      this.tubeOpen += ((this.tubeWant ? 1 : 0) - this.tubeOpen) * Math.min(1, dt * 3);
      this.tube.rotation.x = this.tubeOpen * 1.9;
    }
    if (this.volley && (this.volley.age += dt) > 0.6) this.flushVolley();
    if (!animate) {
      // soldados: o rumo desenhado segue com atraso (poseSquad); não volta ao da tropa nos quadros sem animação
      if (!this.squad) this.body.rotation.y = -this.drawnFacing;
      this.skippedDt += dt;
      // a guarnição é desenhada em lote a cada quadro: sem animar, fica no lugar (passo zero)
      if (this.towed) this.updateTowed(0, aimAngle, hpFraction);
      return;
    }
    dt += this.skippedDt;
    this.skippedDt = 0;
    // veículo: rumo com inércia e chassi nas molas (antes de tudo que usa o rumo desenhado)
    // (o caminhão do obuseiro rebocado sai da frente da peça ao montar: `park`)
    const park = this.towed?.park;
    const vp =
      this.vm && this.death === null ? this.vm.step(dt, this.renderPos.x + (park?.x ?? 0), this.renderPos.y + (park?.y ?? 0), this.facing, moving || !!this.towed?.parking, this.ground) : null;
    // entrada em cena: cresce um pouco ao sair da fábrica ou aparecer na visão
    if (this.appear < 1) {
      this.appear = Math.min(1, this.appear + dt * 3.2);
      const e = 1 - Math.pow(1 - this.appear, 3);
      this.group.scale.setScalar(0.78 + 0.22 * e);
    }
    // facing da simulação: ângulo no plano (x, y) → rotação em torno do eixo Y (x, z)
    this.body.rotation.y = -this.drawnFacing;
    if (this.batteries.length) this.updateBatteries(dt, aimAngle);
    if (this.ramp) this.updateRamp(dt, moving);
    if (this.turret) {
      const target = aimAngle === null ? 0 : -(aimAngle - this.drawnFacing);
      let diff = target - this.turretAngle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.turretAngle += diff * Math.min(1, dt * (this.model.turretSlew ?? 5));
      this.turret.rotation.y = this.turretAngle;
      // a torre escorrega um pouco para trás no anel, no eixo do cano (não no do chassi), e o cano sobe no coice
      const slide = this.recoil * this.recoil * (this.guns.length ? 0.045 : 0.06) * Math.max(0.4, this.kickAmp);
      this.turret.position.x = this.model.turretPivot[0] - Math.cos(this.turretAngle) * slide;
      this.turret.position.z = this.model.turretPivot[2] + Math.sin(this.turretAngle) * slide;
      spring(this.turretRock, 0, 15, 0.42, dt);
      this.turret.rotation.z = this.turretRock.x * 0.5;
    }
    spring(this.hullPitch, 0, this.model.motion.treads ? 11 : 9, this.model.motion.treads ? 0.32 : 0.26, dt);
    spring(this.hullRoll, 0, this.model.motion.treads ? 12 : 10, 0.3, dt);
    if (!this.squad && !naval) {
      spring(this.hullSlide, 0, 9, 0.7, dt);
      // `turretAngle` gira em Y como o casco (−rumo)
      const yaw = this.body.rotation.y + this.slideAngle;
      this.body.position.x = this.hullSlide.x * Math.cos(yaw);
      this.body.position.z = -this.hullSlide.x * Math.sin(yaw);
    }
    this.recoil = Math.max(0, this.recoil - dt * 4);
    // recuo do cano: volta rápida no disparo e retorno amortecido (sistema hidráulico)
    for (const g of this.guns) {
      // o cano corre para trás em ~45 ms (o clarão nasce na boca antes de ela sair do lugar), segura e volta
      g.age += dt;
      // canhão antiaéreo de 1914: em repouso aponta para o céu; com alvo no chão, abaixa
      if (g.def.level !== undefined) {
        const m = g.barrel.parent!;
        m.rotation.z += ((aimAngle === null || this.aimHigh ? g.def.elev : g.def.level) - m.rotation.z) * Math.min(1, dt * (aimAngle === null ? 1.2 : 6));
      }
      const travel = g.def.recoil > 0.05 ? smoothstep(0, 0.045, g.age) : 1;
      g.barrel.position.x = -g.def.recoil * travel * (g.recoil > 0.85 ? 1 : Math.pow(g.recoil / 0.85, 2));
      g.recoil = Math.max(0, g.recoil - dt * (g.def.recoil > 0.3 ? 1.6 : 6));
    }
    this.reloadPod(dt);
    const podDef = this.model.pod;
    if (this.pod && podDef) {
      // ergue para atirar e só baixa depois de parado o disparo; movimento suave (hidráulico)
      const want = deployed && !moving ? podDef.raised : podDef.stowed;
      const k = 1 - Math.exp(-dt * (want > this.podElev ? 2.6 : 3.4));
      this.podElev += (want - this.podElev) * k;
      this.podKick = Math.max(0, this.podKick - dt * 9);
      this.pod.rotation.z = this.podElev + Math.sin(this.podKick * Math.PI) * 0.025;
    }
    if (this.refitRing.visible) {
      this.refitPulse += dt * 3;
      (this.refitRing.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(this.refitPulse);
    }
    // deslocamento real neste quadro, no sentido da frente da unidade (dá ré: valor negativo)
    let step = 0;
    if (!Number.isNaN(this.lastPos.x)) {
      const dx = this.renderPos.x - this.lastPos.x;
      const dy = this.renderPos.y - this.lastPos.y;
      if (dx * dx + dy * dy < 9) step = dx * Math.cos(this.facing) + dy * Math.sin(this.facing);
    }
    this.lastPos.copy(this.renderPos);
    if (this.model.funnels && dt > 0) this.steam(dt, step / dt);
    if (this.model.exhaust && dt > 0) this.exhaust(dt, step / dt);
    const treads = this.model.motion.treads;
    if (vp) step = vp.speed * dt;
    if (treads && this.treadMarks && step !== 0) {
      // um par de marcas a cada trecho do comprimento de uma "pegada" da esteira
      this.markAcc += Math.abs(step);
      const spacing = 0.34;
      if (this.markAcc >= spacing) {
        this.markAcc %= spacing;
        this.treadMarks.add(vp ? vp.x : this.renderPos.x, vp ? vp.z : this.renderPos.y, this.drawnFacing, treads.gauge, treads.width * 0.95, spacing * 1.08);
      }
    }
    if (this.sand && vp && step !== 0) this.rutSand(vp.x, vp.z, Math.abs(step));
    const going = moving && Math.abs(step) > 1e-4;
    this.gait += ((going ? 1 : 0) - this.gait) * Math.min(1, dt * 8);
    if (vp) {
      if (vp.changed) this.poseMotion();
    }
    else if (step !== 0 || this.gait > 0.01) {
      this.travel += step;
      this.poseMotion();
    }
    if (this.squad) {
      // soldados articulados: cada um faz a própria pose (ver poseSquad)
      this.poseSquad(dt, step, aimAngle === null ? null : Math.atan2(Math.sin(-(aimAngle - this.facing)), Math.cos(-(aimAngle - this.facing))), moving);
    } else if (UNITS[this.type].armor === 'infantry') {
      // marcha: o corpo sobe a cada passo e inclina um pouco para a frente
      const stride = (this.travel / STRIDE) * Math.PI * 2;
      this.body.position.y = Math.abs(Math.sin(stride)) * 0.06 * this.gait;
      this.body.rotation.z = -0.08 * this.gait;
    } else if (vp && this.vm) {
      // veículo (14/12): pose das molas + vibração do motor e da marcha + coice do tiro (rodas)
      const vib = this.vm.vibration();
      this.fireKick *= Math.exp(-dt * 6);
      this.vmY = vp.y + vib.y;
      this.vmOffX = vp.x - this.renderPos.x;
      this.vmOffZ = vp.z - this.renderPos.y;
      this.group.position.set(vp.x, this.vmY + this.airborne, vp.z);
      this.body.rotation.x = vp.roll + this.hullRoll.x;
      this.body.rotation.z = vp.pitch + vib.pitch + this.hullPitch.x;
      this.emitDust(vp.speed);
    } else {
      // suspensão: o chassi inclina para fora nas curvas, afunda a traseira ao acelerar e a
      // frente ao frear; tudo amortecido (mola), mais um leve balanço do terreno em movimento
      const speed = dt > 0 ? step / dt : 0;
      let turn = 0;
      if (!Number.isNaN(this.lastFacing) && dt > 0) turn = Math.atan2(Math.sin(this.facing - this.lastFacing), Math.cos(this.facing - this.lastFacing)) / dt;
      this.lastFacing = this.facing;
      // velocidade filtrada: a interpolação entre snapshots tem pequenos trancos que não são aceleração
      const smoothSpeed = this.lastSpeed + (speed - this.lastSpeed) * (1 - Math.exp(-dt * 4));
      const accel = dt > 0 ? (smoothSpeed - this.lastSpeed) / dt : 0;
      this.lastSpeed = smoothSpeed;
      const tracked = !!this.model.motion.treads;
      const wantRoll = THREE.MathUtils.clamp(-turn * smoothSpeed * (tracked ? 0.006 : 0.012), -0.07, 0.07);
      const wantPitch = THREE.MathUtils.clamp(accel * (tracked ? 0.006 : 0.009), -0.06, 0.06);
      const k = 1 - Math.exp(-dt * 7);
      this.roll += (wantRoll - this.roll) * k;
      this.pitchTilt += (wantPitch - this.pitchTilt) * k;
      if (moving) this.bob += dt * 9;
      const rumble = moving ? Math.sin(this.bob) * 0.012 + Math.sin(this.bob * 2.3) * 0.006 : 0;
      this.fireKick *= Math.exp(-dt * 6);
      // coice nas molas (`shotKick`): afunda a traseira no tiro e volta passando um pouco do ponto
      if (!fp) {
        this.body.rotation.x = this.roll + this.hullRoll.x;
        this.body.rotation.z = this.pitchTilt + rumble + this.hullPitch.x;
      }
    }
    if (this.driver && dt > 0) this.updateDriver(dt, step);
    if (this.towed) this.updateTowed(dt, aimAngle, hpFraction);
    this.hp.set(hpFraction);
    if (this.ack > 0) {
      this.ack = Math.max(0, this.ack - dt / ACK_S);
      this.ring.scale.setScalar(1 + 0.22 * this.ack * this.ack);
    }
    this.hp.tick(dt, showHp, this.ring.visible);
    if (this.hp.group.visible) this.hp.face(camera);
  }

  /** Condutor à vista (veículo aberto da Grande Guerra). */
  private driver: DriverRig | null = null;
  private readonly driverIn = { steer: 0, speed: 0, jolt: 0 };
  private lastLift = 0;
  private lastLiftV = 0;
  private lastYaw = Number.NaN;

  /** O condutor vê o que o veículo faz: esterço (ou giro, nas esteiras e na lancha), velocidade e solavanco. */
  private updateDriver(dt: number, step: number): void {
    const f = this.driverIn;
    const vp = this.vm?.pose;
    f.speed = vp ? vp.speed : step / dt;
    if (vp && !this.model.motion.treads) f.steer = vp.steer;
    else {
      const yaw = this.drawnFacing;
      const rate = Number.isNaN(this.lastYaw) ? 0 : Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) / dt;
      this.lastYaw = yaw;
      f.steer = THREE.MathUtils.clamp(rate * 0.9, -0.6, 0.6);
    }
    const y = this.group.position.y + Math.sin(this.body.rotation.z) * 0.4;
    const v = (y - this.lastLift) / dt;
    f.jolt = Math.abs(v) < 4 ? (v - this.lastLiftV) / dt : 0;
    this.lastLift = y;
    this.lastLiftV = Math.abs(v) < 4 ? v : 0;
    this.driver!.update(dt, f);
  }

  /** Altura do chassi do veículo (chão + mola), mantida nos quadros sem animação. */
  private vmY = 0;
  /**
   * Onde a tropa está desenhada no plano (x, y da simulação). Igual a `renderPos`, menos nos veículos, que dirigem
   * um pouco atrás dela (`VehicleMotion.drive`): tiro, clique e seleção miram aqui.
   */
  get drawnXY(): THREE.Vector2 {
    return this.drawnV.set(this.renderPos.x + this.vmOffX, this.renderPos.y + this.vmOffZ);
  }
  private readonly drawnV = new THREE.Vector2();

  /**
   * Veículo novo saindo da fábrica (14/12): nasce atrás do portão e sai dirigindo (`VehicleMotion.rollOut`), sem o
   * "crescer" da entrada em cena. Pontos no plano x, y da simulação. Sem motorista (não é veículo), nada muda.
   */
  rollOut(from: { x: number; y: number }, heading: number, waypoints: readonly { x: number; y: number }[], speed: number, wait = 0): boolean {
    if (!this.vm) return false;
    this.vm.rollOut(
      from.x,
      from.y,
      heading,
      waypoints.map((w) => ({ x: w.x, z: w.y })),
      speed,
      this.ground,
      wait,
    );
    this.appear = 1;
    this.group.scale.setScalar(1);
    this.vmOffX = from.x - this.renderPos.x;
    this.vmOffZ = from.y - this.renderPos.y;
    this.body.rotation.y = -heading;
    return true;
  }

  /** Folga do veículo desenhado em relação à posição da simulação (motorista). */
  private vmOffX = 0;
  private vmOffZ = 0;

  /** Pé que pousou: carimba a pisada no lugar do pé no mundo (matriz da peça × posição do pé) e solta a areia. */
  private footfall(body: THREE.Object3D, local: THREE.Matrix4, speed: number): void {
    // fora do quadro a tropa não entra na volta das matrizes (`updateVisibleWorld`)
    if (this.offscreen) body.updateWorldMatrix(true, false);
    footW.setFromMatrixPosition(local).applyMatrix4(body.matrixWorld);
    this.sand!.step(footW.x, footW.z, 0.13);
    if (this.kick && speed > 0.25 && Math.random() < 0.3) this.kick(footW.x, footW.y, footW.z, Math.min(1, speed / 2));
  }

  /**
   * Sulcos na areia (1.8.43): a cada trecho, um par de faixas afundadas sob as esteiras ou os pneus, com a areia
   * empurrada para os lados. Esteira é mais larga e funda que pneu; mais peso (tanque) afunda mais.
   */
  private rutSand(x: number, z: number, step: number): void {
    const sand = this.sand!;
    this.sandAcc += step;
    const len = 0.32;
    if (this.sandAcc < len) return;
    this.sandAcc %= len;
    const treads = this.model.motion.treads;
    let gauge: number;
    let width: number;
    let depth: number;
    if (treads) {
      gauge = treads.gauge;
      width = treads.width;
      depth = 0.75;
    } else {
      if (!this.tireTrack) {
        let g = 0;
        let r = 0.15;
        for (const w of this.model.motion.wheels)
          for (const a of w.at) {
            g = Math.max(g, Math.abs(a[2]));
            r = w.r;
          }
        this.tireTrack = { gauge: g || 0.4, width: Math.max(0.1, r * 0.75) };
      }
      gauge = this.tireTrack.gauge;
      width = this.tireTrack.width;
      depth = 0.45;
    }
    sand.ruts(x, z, this.drawnFacing, gauge, width, len * 1.15, depth);
  }

  /** Poeira (ou respingo na lama) atrás das rodas/esteiras, no ritmo do andado (ver `VehicleMotion.dustDue`). */
  private emitDust(speed: number): void {
    const vm = this.vm;
    if (!vm || !this.dust || vm.dustDue < 1) return;
    const n = Math.min(3, Math.floor(vm.dustDue));
    vm.dustDue -= n;
    const back = speed >= 0 ? -1 : 1;
    const half = (this.model.motion.treads?.length ?? 1.6) / 2;
    const gauge = this.model.motion.treads?.gauge ?? 0.5;
    const c = Math.cos(this.drawnFacing);
    const sn = Math.sin(this.drawnFacing);
    const strength = Math.min(1, Math.abs(speed) / 3);
    // a roda joga a areia para trás na velocidade em que gira (rabo de galo na areia do Deserto)
    const kickV = Math.min(3, Math.abs(speed)) * back * 0.7;
    const kickBack = { x: kickV * c, z: kickV * sn };
    for (let i = 0; i < n; i++) {
      // atrás de uma das esteiras/rodas de trás, alternando o lado
      const lz = (i % 2 === 0 ? 1 : -1) * gauge * (0.9 + Math.random() * 0.2);
      const lx = back * half * (0.9 + Math.random() * 0.15);
      this.dust(this.group.position.x + lx * c - lz * sn, this.vmY + 0.08, this.group.position.z + lx * sn + lz * c, strength, vm.surface === 'mud', kickBack);
    }
  }

  /** Navio: cria a flutuação na primeira vez (casco medido pelo modelo) e avança um quadro. */
  private floatPose(dt: number): ReturnType<ShipFloat['update']> {
    if (!this.float) {
      // medidas do casco pelo modelo (sem rumo), antes de qualquer giro
      const box = new THREE.Box3().setFromObject(this.body);
      const size = box.getSize(new THREE.Vector3());
      this.float = new ShipFloat(this.model.waterline ?? { length: Math.max(0.6, size.x), beam: Math.max(0.3, size.z) }, !!UNITS[this.type].submarine, waterField, this.modelKey.startsWith('frigate~w') ? 'destroyer' : shipClass(this.type));
      this.float.cruises = this.type === 'submarine' && this.modelKey.includes('~w');
      // guinada por fora, depois jogo no eixo do casco e caturro: o navio não "roda" em torno do x do mundo
      this.body.rotation.order = 'YXZ';
    }
    const fl = this.float;
    if (this.death !== null) return fl.pose;
    const yaw = this.drawnFacing;
    const pose = fl.update(dt, this.renderPos.x, this.renderPos.y, yaw);
    if (fl.submarine && pose.depth > 0.02) waterField.markSub(this.renderPos.x, this.renderPos.y, yaw, fl.hull.length, fl.hull.beam, pose.depth);
    // casco na superfície: a água em volta se deforma (o submarino submerso só risca a água com a vela)
    if (pose.depth < 0.5) waterField.markShip(this.renderPos.x, this.renderPos.y, yaw, fl.hull.length, fl.hull.beam * (1 - pose.depth), fl.velocity * (1 - pose.depth * 2));
    this.updateNavLights(pose.depth);
    return pose;
  }

  /**
   * Guinada com inércia (14/12): o rumo desenhado persegue o da simulação numa mola (rápida no barco, lenta e sem
   * passar do ponto no porta-aviões). O navio gira em arco em vez de virar no lugar.
   */
  private steer(dt: number): void {
    const P = SHIP_PROFILES[shipClass(this.type)];
    if (!this.yawS) this.yawS = { x: this.facing, v: 0 };
    const y = this.yawS;
    const goal = this.beachYaw ?? this.facing;
    const diff = Math.atan2(Math.sin(goal - y.x), Math.cos(goal - y.x));
    spring(y, y.x + diff, 4 / P.yawTime, P.yawDamp, dt);
    // mantém o ângulo perto de zero (sem acumular voltas)
    if (Math.abs(y.x) > Math.PI * 4) y.x = Math.atan2(Math.sin(y.x), Math.cos(y.x));
  }

  /** Luzes de navegação: acendem com a noite (e no submarino, só na superfície). */
  private updateNavLights(depth: number): void {
    const defs = this.model.navLights;
    if (!defs?.length) return;
    if (!this.navLights) {
      this.navLights = new THREE.Group();
      for (const d of defs) {
        const halo = new THREE.Sprite(navHaloMaterial(d.color));
        halo.position.set(...d.at);
        halo.scale.setScalar(0.42);
        halo.renderOrder = 3;
        const core = new THREE.Mesh(
          sharedGeometry('nav-core', () => new THREE.SphereGeometry(0.022, 6, 4)),
          sharedMaterial(`nav-core-${d.color}`, () => new THREE.MeshBasicMaterial({ color: d.color, toneMapped: false })),
        );
        core.position.set(...d.at);
        this.navLights.add(core, halo);
      }
      this.body.add(this.navLights);
    }
    // degraus de 1/8 (o brilho não muda a cada quadro por um fio)
    const on = Math.round(THREE.MathUtils.smoothstep(climateUniforms.uNight.value, 0.12, 0.55) * 8) / 8;
    const level = depth > 0.3 ? 0 : on;
    if (level === this.navLevel) return;
    this.navLevel = level;
    for (const o of this.navLights.children) {
      if ((o as THREE.Sprite).isSprite) {
        o.visible = level > 0;
        o.scale.setScalar(0.25 + 0.2 * level);
      } else o.visible = depth <= 0.3;
    }
  }

  /** Coice do tiro no casco (mola amortecida), o mesmo dos veículos. */
  private kickAngle(): number {
    return this.fireKick * Math.sin((1 - this.fireKick) * Math.PI * 1.6) * 0.035 * 0.5;
  }

  /** Obuseiro Rebocado: a peça segue o gancho do caminhão (já posado neste quadro) e a guarnição vai aos postos. */
  private updateTowed(dt: number, aim: number | null, hp: number): void {
    const rig = this.towed!;
    this.group.updateMatrix();
    this.body.updateMatrix();
    towedFrame.truck.multiplyMatrices(this.group.matrix, this.body.matrix);
    towedFrame.parent.copy(this.group.matrix);
    towedFrame.ground = this.ground;
    towedFrame.aim = aim;
    towedFrame.hp = hp;
    towedFrame.era = this.era;
    rig.update(dt, towedFrame, this.death === null);
  }

  dispose(): void {
    this.chute?.dispose();
    this.towed?.dispose();
    this.mg?.dispose();
    for (const w of this.wheelSets) w.mesh.dispose();
    for (const l of this.loopSets) l.mesh.dispose();
    this.dust = null;
    this.smoke = null;
    this.sand = null;
    this.kick = null;
    this.noses?.dispose();
    if (this.squad) for (const m of [...this.squad.parts.flat(), ...this.squad.thighs, ...this.squad.shins, ...this.squad.feet]) m.dispose();
    this.hp.dispose();
    this.reloadBar?.dispose();
    this.group.removeFromParent();
  }
}

/** Classe de movimento do navio (perfil em `SHIP_PROFILES`). */
export function shipClass(type: UnitType): ShipClass {
  if (UNITS[type].submarine) return 'sub';
  if (type === 'aircraft_carrier') return 'carrier';
  if (type === 'battleship') return 'capital';
  if (type === 'fishing_boat') return 'boat';
  return 'ship';
}

let navHalo: THREE.DataTexture | null = null;

/** Halo das luzes de navegação: mancha radial aditiva (textura gerada, sem arquivo). */
function navHaloMaterial(color: string): THREE.SpriteMaterial {
  return sharedMaterial(`nav-halo-${color}`, () => {
    if (!navHalo) {
      const n = 32;
      const data = new Uint8Array(n * n * 4);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
          const a = Math.max(0, 1 - r) ** 2.2;
          const i = (y * n + x) * 4;
          data[i] = data[i + 1] = data[i + 2] = 255;
          data[i + 3] = Math.round(a * 255);
        }
      navHalo = new THREE.DataTexture(data, n, n);
      navHalo.needsUpdate = true;
    }
    return new THREE.SpriteMaterial({ map: navHalo, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  }) as THREE.SpriteMaterial;
}

/** Altura (mundo) de onde as tropas saem do C-5. */
const DROP_HEIGHT = 12;
