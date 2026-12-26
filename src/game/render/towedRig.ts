import * as THREE from 'three';
import { TOWED, towedCrew, unitWeapon, type TowedVariant } from '../../../shared/sim/config.ts';
import { accentMaterial, eraUnitCamoMaterial, unitGlassMaterial, walkerPartMaterial } from './materials.ts';
import { layers, type ModelLayers } from './models/kit.ts';
import { epochArmyOf, withArmy } from './models/epochSoldier.ts';
import { beginSoldiers, disposeSoldierMotion, endSoldiers, soldier, type Kit, type SoldierMotion } from './models/soldiers.ts';
import type { TowedGun } from './models/towedGuns.ts';
import type { V3 } from './models/soldierPrims.ts';
import { smoothstep, spring } from './squadGait.ts';
import type { VehicleGround } from './vehicleMotion.ts';
import { newWalkerState, WalkerBatch, type WalkerState } from './walkers.ts';

/**
 * Obuseiro Rebocado (19/12): a peça puxada pelo caminhão da tropa, montada e desmontada, e a guarnição. Só visual: a
 * simulação diz quando a peça está montando (`lay` de 0 a 1), montada (1) ou desmontando (de -1 a 0) e para onde a
 * carreta aponta (`aim`); o desenho faz o resto.
 *
 * - Na marcha a peça segue o gancho do caminhão como um reboque de verdade (o eixo das rodas corre atrás do gancho
 *   pela curva de perseguição: `tow`), arfando para o olhal ficar na altura do gancho.
 * - Montando (`d` de 0 a 1): o caminhão solta e anda um pouco para a frente (`park`, a `UnitVisual` dirige até lá), a
 *   carreta gira para o rumo de tiro, as pernas abrem, as rodas sobem e a sapata desce, e por fim o cano vira para o
 *   alvo e eleva; as caixas de munição aparecem no chão. Desmontando, o mesmo ao contrário, e o caminhão volta de ré.
 * - A guarnição (3 na clássica, 4 na moderna) desce pela traseira do caminhão, vai a pé aos postos e volta ao
 *   desmontar; quando a peça perde vida, perde gente (`towedCrew`): os primeiros postos ficam vazios.
 *
 * Tudo no referencial do mundo; a raiz (`root`) fica dentro do grupo da tropa com a matriz já descontada dele.
 */

/** Trechos da montagem (fração de `d`): caminhão sai, carreta gira, pernas abrem, cano aponta. */
const PARK = { from: 0.03, to: 0.3, dist: 0.9 };
const SWING = { from: 0.2, to: 0.55 };
const UNFOLD = { from: 0.45, to: 0.82 };
const LAYGUN = { from: 0.7, to: 1 };
/** Velocidade da guarnição a pé (u/s) e escala dos bonecos (a peça é desenhada a ~0,42 u/m; o soldado, a ~0,61). */
const CREW_SPEED = 1.15;
const CREW_SCALE = 0.72;
/** Giro do cano em volta da carreta montada (rad/s). */
const TRAVERSE_RATE = 0.9;
/** Giro da carreta inteira pela guarnição (rad/s). */
const SHIFT_RATE = 1.1;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const tmpV = new THREE.Vector3();
const tmpM = new THREE.Matrix4();
const tmpM2 = new THREE.Matrix4();
const tmpV2 = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ guarnição em lote (todas as peças do mapa)

/**
 * Lotes da guarnição: um `WalkerBatch` por aparência (posto da esquadra e cor da nação), compartilhado por todas as
 * peças. O `GameRuntime` abre (`begin`) antes de atualizar as tropas e fecha (`end`) depois.
 */
export class TowedCrewLayer {
  readonly group = new THREE.Group();
  private readonly batches = new Map<string, { batch: WalkerBatch; motion: SoldierMotion }>();

  begin(): void {
    for (const b of this.batches.values()) b.batch.begin();
  }

  draw(kit: Kit, slot: number, owner: number, s: WalkerState, x: number, y: number, z: number, heading: number, speed: number, dt: number, size = 1): void {
    const key = `${kit}:${slot}:${owner}:${size}`;
    let b = this.batches.get(key);
    if (!b) {
      beginSoldiers();
      const l = layers();
      withArmy(epochArmyOf(owner), () => soldier(l, 0, 0, kit, 0, slot));
      const merged = l.build();
      for (const g of [merged.body, merged.accent, merged.glass]) g.dispose();
      const motion = endSoldiers()!;
      const batch = new WalkerBatch(motion, { body: walkerPartMaterial(), accent: accentMaterial(owner), glass: unitGlassMaterial() }, 24, 'drill', CREW_SCALE * size);
      this.group.add(batch.group);
      b = { batch, motion };
      this.batches.set(key, b);
    }
    b.batch.draw(s, x, y, z, heading, speed, dt);
  }

  end(): void {
    for (const b of this.batches.values()) b.batch.end();
  }

  dispose(): void {
    for (const b of this.batches.values()) {
      b.batch.dispose();
      disposeSoldierMotion(b.motion);
    }
    this.batches.clear();
    this.group.removeFromParent();
  }
}

let crewLayer: TowedCrewLayer | null = null;
/** Liga (ou desliga, `null`) a camada da guarnição da partida. Sem ela, as peças aparecem sem gente. */
export function setTowedCrewLayer(layer: TowedCrewLayer | null): void {
  crewLayer = layer;
}

interface CrewMember {
  kit: Kit;
  slot: number;
  station: [number, number, number];
  walk: WalkerState;
  aboard: boolean;
  x: number;
  z: number;
  heading: number;
  speed: number;
}

// ------------------------------------------------------------------ a peça

/** Impulso do tiro na carreta (unidades/s para trás): o 155 mm leve pula mais que o 122 mm. */
const JOLT = { classic: 2.2, modern: 3 } as const;

/** Contexto de um quadro: o caminhão (matriz de mundo do casco), o chão, e a matriz do grupo da tropa. */
export interface TowedFrame {
  truck: THREE.Matrix4;
  parent: THREE.Matrix4;
  ground: VehicleGround;
  /** Direção do alvo no plano (ângulo da simulação) ou null. */
  aim: number | null;
  hp: number;
  era: number;
}

export class TowedRig {
  readonly root = new THREE.Group();
  private readonly carriage = new THREE.Group();
  private readonly wheels: THREE.Mesh[] = [];
  private readonly trails: THREE.Group[] = [];
  private readonly upper = new THREE.Group();
  private readonly cradle = new THREE.Group();
  private readonly barrel = new THREE.Group();
  private readonly foot: THREE.Group | null = null;
  private readonly ammo = new THREE.Group();
  readonly variant: TowedVariant;
  private readonly crew: CrewMember[];
  /** Comprimento do eixo das rodas ao olhal (reboque) e o lado do olhal (+1 à frente da peça, -1 atrás). */
  private readonly ell: number;
  private readonly hitchSide: number;

  /** Eixo das rodas no plano (mundo) e o rumo da carreta (ângulo da simulação). */
  private ax = Number.NaN;
  private az = 0;
  private phi = 0;
  /** Arfagem no reboque (rad) e a lembrada ao soltar. */
  private pitch = 0;
  /** Montagem desenhada (0 = marcha, 1 = montada) e a pedida pela simulação. */
  private d = 0;
  /** Leque do setor de tiro (só a moderna, que não gira inteira): aparece com a peça selecionada e montada. */
  private fan: THREE.Group | null = null;
  private selected = false;
  private lay: number | undefined;
  private layAim: number | undefined;
  /** Onde a carreta ficou ao soltar: centro, rumo de marcha e o rumo do caminhão. */
  private dropX = 0;
  private dropZ = 0;
  private dropPhi = 0;
  private dropTruck = 0;
  private hooked = true;
  /** Giro do cano em volta da carreta montada (rad, convenção da simulação) e o recuo. */
  private rel = 0;
  private shot = 10;
  private struck = false;
  private readonly jolt = { x: 0, v: 0 };
  private wheelTurn = 0;
  private started = false;
  /** Deslocamento pedido ao caminhão (plano x, y da simulação): sai da frente da peça ao montar. */
  readonly park = new THREE.Vector2();
  /** O caminhão está manobrando por causa da peça (a `UnitVisual` trata como andando). */
  parking = false;

  constructor(
    readonly gun: TowedGun,
    private readonly pintle: V3,
    private readonly tailgate: V3,
    modern: boolean,
    private readonly owner: number,
    era: number,
    mesh: (l: ModelLayers) => THREE.Mesh[],
    /** Ampliação do modelo (`enlarge.ts`): a guarnição e as distâncias da manobra crescem com a peça. */
    private readonly size = 1,
  ) {
    this.variant = modern ? 'modern' : 'classic';
    this.root.matrixAutoUpdate = false;
    this.root.add(this.carriage);
    for (const m of mesh(gun.base)) this.carriage.add(m);
    if (gun.foot) {
      this.foot = new THREE.Group();
      for (const m of mesh(gun.foot.layers)) this.foot.add(m);
      this.carriage.add(this.foot);
    }
    gun.wheels.tires.forEach((geo, i) => {
      // rodas da época sem a lama da rodagem, que clareava os raios (como nos outros veículos de 1914)
      const own = !!gun.wheels.aside || !!gun.wheels.painted;
      const w = new THREE.Mesh(geo, eraUnitCamoMaterial(era, own ? true : 'gear'));
      if (own) w.userData.unitBody = w.userData.raised = true;
      else w.userData.gear = true;
      w.castShadow = true;
      w.position.set(gun.wheels.axle[0], gun.wheels.axle[1], (i === 0 ? -1 : 1) * gun.wheels.z);
      this.wheels.push(w);
      this.carriage.add(w);
    });
    for (const t of gun.trails) {
      const g = new THREE.Group();
      g.position.set(...t.hinge);
      g.rotation.order = 'YZX';
      for (const m of mesh(t.layers)) g.add(m);
      this.trails.push(g);
      this.carriage.add(g);
    }
    this.upper.position.set(...gun.upper.pivot);
    for (const m of mesh(gun.upper.layers)) this.upper.add(m);
    this.cradle.position.set(...gun.cradle.pivot);
    for (const m of mesh(gun.cradle.layers)) this.cradle.add(m);
    for (const m of mesh(gun.barrel.layers)) this.barrel.add(m);
    this.cradle.add(this.barrel);
    this.upper.add(this.cradle);
    this.carriage.add(this.upper);
    for (const m of mesh(gun.ammo)) this.ammo.add(m);
    this.ammo.visible = false;
    this.carriage.add(this.ammo);
    this.ell = Math.abs(gun.hitch[0] - gun.wheels.axle[0]);
    if (gun.arc < Math.PI - 1e-3 && !gun.shift) this.fan = sectorFan(unitWeapon('towed_artillery', modern ? 4 : 1).range, gun.arc);
    if (this.fan) {
      this.fan.visible = false;
      this.carriage.add(this.fan);
    }
    this.hitchSide = Math.sign(gun.hitch[0] - gun.wheels.axle[0]) || 1;
    this.rel = gun.upper.travel;
    // guarnição: os últimos postos (o chefe da peça por último, com o binóculo); os outros com a granada
    const full = TOWED[this.variant].crew[0]!.crew;
    const stations = gun.stations.slice(-full);
    this.crew = stations.map((st, i) => ({
      kit: i === stations.length - 1 ? 'spotter' : 'gunner',
      slot: i,
      station: st,
      walk: newWalkerState(owner * 7 + i * 3 + 1, 0),
      aboard: true,
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
    }));
    this.pose(0);
  }

  /** Estado da montagem vindo do snapshot (fração com sinal, ver `UnitSnapshot.lay`) e o rumo da carreta montada. */
  setLay(lay: number | undefined, aim: number | undefined): void {
    this.lay = lay;
    if (aim !== undefined) this.layAim = aim;
  }

  /** Disparo: o cano corre para trás e volta (o clarão sai de `muzzleWorld`). */
  fire(): void {
    // o mesmo tiro chega por `onFire` e por `fireGun`: um coice só
    if (this.shot > 0.2) this.struck = true;
    this.shot = 0;
  }

  private get laySeconds(): number {
    return TOWED[this.variant].laySeconds;
  }

  update(dt: number, f: TowedFrame, draw: boolean): void {
    const g = this.gun;
    const target = this.lay === undefined ? 0 : Math.abs(this.lay);
    if (!this.started) this.d = target;
    else {
      const rate = (1.35 / this.laySeconds) * dt;
      this.d += THREE.MathUtils.clamp(target - this.d, -rate, rate);
    }
    const d = this.d;
    if (this.fan) this.fan.visible = this.selected && d > 0.6;
    // gancho do caminhão no mundo e o rumo dele
    const e = f.truck.elements;
    const truckYaw = Math.atan2(e[2]!, e[0]!);
    tmpV.set(...this.pintle).applyMatrix4(f.truck);
    const hx = tmpV.x;
    const hy = tmpV.y;
    const hz = tmpV.z;
    const deployed = d > 1e-3 || this.lay !== undefined;

    if (!this.started || Number.isNaN(this.ax)) {
      // primeira vez: atrás do gancho, alinhada com o caminhão
      this.ax = hx - Math.cos(truckYaw) * this.ell;
      this.az = hz - Math.sin(truckYaw) * this.ell;
    }
    if (!deployed || !this.started) {
      // reboque: o eixo corre atrás do gancho mantendo a distância (curva de perseguição); se o caminhão ainda não
      // chegou de volta ao engate, a peça vai até ele sem saltar
      const dx = hx - this.ax;
      const dz = hz - this.az;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      const wantX = hx - ux * this.ell;
      const wantZ = hz - uz * this.ell;
      const err = Math.hypot(wantX - this.ax, wantZ - this.az);
      const step = this.hooked || !this.started ? err : Math.min(err, dt * 2.5);
      if (err > 1e-6) {
        this.ax += ((wantX - this.ax) * step) / err;
        this.az += ((wantZ - this.az) * step) / err;
      }
      if (err < 0.02) this.hooked = true;
      const rolled = Math.hypot(this.ax - (this.lastAx ?? this.ax), this.az - (this.lastAz ?? this.az));
      const dir = Math.sign((this.ax - (this.lastAx ?? this.ax)) * ux + (this.az - (this.lastAz ?? this.az)) * uz) || 1;
      this.wheelTurn += rolled * dir;
      this.phi = Math.atan2(uz, ux) + (this.hitchSide > 0 ? 0 : Math.PI);
      // arfagem: o olhal sobe (ou desce) até a altura do gancho, girando em volta do eixo das rodas
      const gy = f.ground.height(this.ax, this.az);
      const hitchY = g.hitch[1] - g.wheels.axle[1];
      const want = hy - gy - g.wheels.axle[1] - (g.lift ?? 0);
      this.pitch = Math.asin(THREE.MathUtils.clamp((want - hitchY) / (this.ell * this.hitchSide), -0.45, 0.45));
      this.dropX = this.ax - Math.cos(this.phi) * g.wheels.axle[0];
      this.dropZ = this.az - Math.sin(this.phi) * g.wheels.axle[0];
      this.dropPhi = this.phi;
      this.dropTruck = truckYaw;
      this.park.set(0, 0);
      this.turned = 0;
      this.turning = false;
    } else {
      this.hooked = false;
    }
    this.lastAx = this.ax;
    this.lastAz = this.az;
    let pitch = this.pitch;
    let cx = this.dropX;
    let cz = this.dropZ;
    if (deployed) {
      // solta: o olhal desce ao chão, a carreta gira para o rumo de tiro (em volta do centro) e o caminhão sai
      pitch = this.pitch * (1 - smoothstep(0, 0.18, d));
      const aimPhi = this.layAim ?? this.dropPhi;
      const s1 = smoothstep(SWING.from, SWING.to, d);
      // alvo fora do setor do cano: a guarnição ergue as pernas e gira a carreta, devagar, até ele caber
      if (g.shift && f.aim !== null && d > 0.98) {
        const over = wrap(f.aim - aimPhi - this.turned);
        const past = Math.abs(over) > g.arc * 0.9 ? over : 0;
        if (past) this.turning = true;
        if (Math.abs(over) < 0.05) this.turning = false;
        if (this.turning) this.turned += THREE.MathUtils.clamp(over, -SHIFT_RATE * dt, SHIFT_RATE * dt);
      }
      this.phi = this.dropPhi + (wrap(aimPhi - this.dropPhi) + this.turned) * s1;
      const p = smoothstep(PARK.from, PARK.to, d) * PARK.dist * this.size;
      const parkWas = this.park.length();
      this.park.set(Math.cos(this.dropTruck) * p, Math.sin(this.dropTruck) * p);
      this.parking = Math.abs(p - parkWas) > 1e-4;
      // o eixo acompanha o giro (para o reboque partir dali)
      this.ax = cx + Math.cos(this.phi) * g.wheels.axle[0];
      this.az = cz + Math.sin(this.phi) * g.wheels.axle[0];
      this.lastAx = this.ax;
      this.lastAz = this.az;
    } else this.parking = false;
    cx = this.dropX;
    cz = this.dropZ;
    if (!deployed) {
      cx = this.ax - Math.cos(this.phi) * g.wheels.axle[0];
      cz = this.az - Math.sin(this.phi) * g.wheels.axle[0];
    }
    const gy = f.ground.height(cx, cz);

    // cano: gira para o alvo dentro do setor (montada); na marcha, travado
    const s3 = smoothstep(LAYGUN.from, LAYGUN.to, d);
    let want = 0;
    if (f.aim !== null && d > 0.5) want = THREE.MathUtils.clamp(wrap(f.aim - this.phi), -g.arc, g.arc);
    const relNow = this.relAim ?? 0;
    const step = TRAVERSE_RATE * dt;
    this.relAim = relNow + THREE.MathUtils.clamp(wrap(want - relNow), -step, step);
    this.rel = g.upper.travel + wrap(this.relAim - g.upper.travel) * s3;
    if (s3 <= 0) this.relAim = 0;
    this.shot += dt;
    this.pose(d);

    // coice (22/12): a carreta inteira pula para trás contra as sapatas, as rodas saem do chão, e ela assenta de volta
    if (this.struck) {
      this.struck = false;
      this.jolt.v += this.gun.jolt ?? JOLT[this.variant];
    }
    spring(this.jolt, 0, 10, 0.5, dt);
    const push = this.jolt.x * d;
    cx -= Math.cos(this.phi + this.rel) * push;
    cz -= Math.sin(this.phi + this.rel) * push;
    const hop = Math.max(0, push) * 0.45;
    // matriz da carreta no mundo: centro no chão, rumo, arfagem em volta do eixo das rodas
    const ax = g.wheels.axle;
    const lift = (g.lift ?? 0) * (1 - smoothstep(UNFOLD.from, UNFOLD.to, d));
    tmpM.makeTranslation(cx, gy + hop + lift, cz);
    tmpM.multiply(tmpM2.makeRotationY(-this.phi));
    tmpM.multiply(tmpM2.makeTranslation(ax[0], ax[1], 0));
    tmpM.multiply(tmpM2.makeRotationZ(pitch + push * 0.4 * Math.cos(this.rel)));
    tmpM.multiply(tmpM2.makeTranslation(-ax[0], -ax[1], 0));
    this.root.matrix.copy(tmpM2.copy(f.parent).invert()).multiply(tmpM);
    this.root.matrixWorldNeedsUpdate = true;
    this.started = true;
    if (draw) this.updateCrew(dt, f, d);
  }

  private lastAx: number | undefined;
  private lastAz: number | undefined;
  private relAim: number | undefined;
  /** Quanto a guarnição já girou a carreta montada além do rumo da montagem (`TowedGun.shift`). */
  private turned = 0;
  private turning = false;

  /** Pose das partes para a montagem `d` (pernas, rodas, sapata, cano, munição, recuo). */
  private pose(d: number): void {
    const g = this.gun;
    const s2 = smoothstep(UNFOLD.from, UNFOLD.to, d);
    const s3 = smoothstep(LAYGUN.from, LAYGUN.to, d);
    g.trails.forEach((t, i) => {
      const tr = this.trails[i]!;
      tr.rotation.y = t.travel[0] + wrap(t.fired[0] - t.travel[0]) * s2;
      tr.rotation.z = t.travel[1] + (t.fired[1] - t.travel[1]) * s2;
      tr.position.x = t.hinge[0] - (t.stow ?? 0) * s2;
    });
    const wy = g.wheels.axle[1] + g.wheels.raise * s2;
    // peça sem rodas próprias: a carreta desce, a roda sai de lado e tomba no chão
    const out = g.wheels.aside ? smoothstep(0.15, 0.6, s2) : 0;
    const tip = g.wheels.aside ? smoothstep(0.55, 1, s2) : 0;
    this.wheels.forEach((w, i) => {
      const side = i === 0 ? -1 : 1;
      w.position.y = wy;
      if (g.wheels.aside) {
        const stand = g.wheels.axle[1] + (g.lift ?? 0) * s2;
        w.position.set(
          g.wheels.axle[0] + (g.wheels.aside[0] - g.wheels.axle[0]) * out,
          stand + (g.wheels.w / 2 - stand) * tip,
          side * (g.wheels.z + (g.wheels.aside[1] - g.wheels.z) * out),
        );
        w.rotation.x = side * (Math.PI / 2) * tip;
      }
      w.rotation.z = -this.wheelTurn / g.wheels.r;
    });
    if (this.foot && g.foot) this.foot.position.y = g.foot.travel * (1 - s2);
    this.upper.rotation.y = -this.rel;
    // recuo: corre para trás em ~50 ms, segura um instante e volta no freio hidráulico
    const t = this.shot;
    const back = t < 0.05 ? t / 0.05 : t < 0.12 ? 1 : Math.max(0, 1 - (t - 0.12) / 0.75);
    const kick = t < 0.6 ? Math.sin((t / 0.6) * Math.PI) * (1 - t / 0.6) : 0;
    this.barrel.position.x = -g.barrel.recoil * back * back * (3 - 2 * back);
    this.cradle.rotation.z = g.cradle.travel + (g.cradle.fired - g.cradle.travel) * s3 + kick * 0.06;
    this.ammo.visible = d > 0.85;
  }

  /** Guarnição: desce do caminhão, vai aos postos e volta; quem a vida da peça já levou não aparece. */
  private updateCrew(dt: number, f: TowedFrame, d: number): void {
    const layer = crewLayer;
    if (!layer) return;
    const alive = towedCrew(f.era, f.hp).crew;
    const n = this.crew.length;
    const toStations = this.lay !== undefined && this.lay >= 0 && d > 0.02;
    // traseira do caminhão (onde sobem e descem)
    tmpV.set(...this.tailgate).applyMatrix4(f.truck);
    const tx = tmpV.x;
    const tz = tmpV.z;
    const g = this.gun;
    for (let i = 0; i < n; i++) {
      const m = this.crew[i]!;
      if (i < n - alive) {
        m.aboard = true;
        continue;
      }
      if (m.aboard) {
        if (!toStations) continue;
        m.aboard = false;
        m.x = tx;
        m.z = tz + (i - (n - 1) / 2) * 0.01;
      }
      let gx: number;
      let gz: number;
      let face: number | null = null;
      if (toStations) {
        // posto no referencial da parte de cima (gira com o cano)
        const [sx, sz, syaw] = m.station;
        tmpV
          .set(sx, 0, sz)
          .applyAxisAngle(Y_AXIS, -this.rel)
          .add(tmpV2.set(...g.upper.pivot));
        tmpV.y = 0;
        tmpV.applyMatrix4(tmpM.makeRotationY(-this.phi));
        gx = this.dropX + tmpV.x;
        gz = this.dropZ + tmpV.z;
        face = this.phi + this.rel + syaw;
      } else {
        gx = tx;
        gz = tz;
      }
      const dx = gx - m.x;
      const dz = gz - m.z;
      const dist = Math.hypot(dx, dz);
      const stepLen = CREW_SPEED * this.size * dt;
      if (dist > 0.04) {
        const k = Math.min(1, stepLen / dist);
        m.x += dx * k;
        m.z += dz * k;
        m.heading = Math.atan2(dz, dx);
        m.speed = dt > 0 ? (Math.min(dist, stepLen) / dt / this.size) * CREW_SCALE : 0;
      } else {
        m.x = gx;
        m.z = gz;
        m.speed = 0;
        if (face !== null) m.heading = face;
        else {
          m.aboard = true;
          continue;
        }
      }
      layer.draw(m.kit, m.slot, this.owner, m.walk, m.x, f.ground.height(m.x, m.z), m.z, -m.heading, m.speed / CREW_SCALE, dt, this.size);
    }
  }

  /** Boca do cano no mundo e a direção do tiro. */
  muzzleWorld(outPos: THREE.Vector3, outDir: THREE.Vector3): void {
    this.barrel.updateWorldMatrix(true, false);
    outPos.set(...this.gun.barrel.muzzle).applyMatrix4(this.barrel.matrixWorld);
    outDir.set(1, 0, 0).transformDirection(this.barrel.matrixWorld);
  }

  /** Centro da carreta no plano (x, y da simulação). */
  center(out: THREE.Vector2): THREE.Vector2 {
    return out.set(this.dropX, this.dropZ);
  }

  /** Seleção da tropa: mostra o leque do setor de tiro (peça moderna montada). */
  setSelected(v: boolean): void {
    this.selected = v;
  }

  dispose(): void {
    if (this.fan) for (const c of this.fan.children) (c as THREE.Mesh).geometry.dispose();
    this.root.removeFromParent();
  }
}

const fanFill = new THREE.MeshBasicMaterial({ color: '#d9b45a', transparent: true, opacity: 0.1, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true });
const fanEdge = new THREE.MeshBasicMaterial({ color: '#d9b45a', transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true });

/**
 * Leque do setor de tiro no chão, no referencial da carreta (+x para onde o cano aponta com a parte de cima centrada):
 * preenchimento claro e a borda (arco e os dois raios) em latão, a cor das ordens. Só visual.
 */
function sectorFan(range: number, arc: number): THREE.Group {
  const g = new THREE.Group();
  const flat = (geo: THREE.BufferGeometry) => geo.rotateX(-Math.PI / 2);
  const fill = new THREE.Mesh(flat(new THREE.CircleGeometry(range, 40, -arc, arc * 2)), fanFill);
  const rim = new THREE.Mesh(flat(new THREE.RingGeometry(range - 0.25, range, 40, 1, -arc, arc * 2)), fanEdge);
  g.add(fill, rim);
  for (const a of [-arc, arc]) {
    const ray = new THREE.Mesh(flat(new THREE.PlaneGeometry(range, 0.14).translate(range / 2, 0, 0)), fanEdge);
    ray.rotation.y = a;
    g.add(ray);
  }
  g.position.y = 0.12;
  for (const c of g.children) c.renderOrder = 6;
  return g;
}
