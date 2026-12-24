import * as THREE from 'three';
import type { ShipmentView } from '../../../shared/sim/snapshot.ts';
import { accentMaterial, aircraftBodyMaterial, aircraftGlassMaterial, bodyMaterial, unitGlassMaterial } from './materials.ts';
import { lerpAngle } from '../net/interp.ts';
import type { ModelLayers } from './models/kit.ts';
import { epochLoadingBay } from './models/epochIndustry.ts';
import { epochCargoShip, epochCargoTruck } from './models/epochStreet.ts';
import { cargoVehicle, loadingBay } from './models/logistics.ts';
import { dockPose, TRUCK_HALF, type Dock, type DockMem } from './caravanDock.ts';
import { aircraftModel } from './models/military.ts';

/** Máximo de veículos desenhados ao mesmo tempo (os mais próximos da câmera). */
const MAX_VEHICLES = 24;
const ALTITUDE = { road: 0, rail: 0, sea: 0.05, air: 4.5, caravan: 0 } as const;

/** Modal do comércio ou caminhão-baú das caravanas internas. */
type Mode = ShipmentView['mode'] | 'caravan';

/** O que a camada desenha: um embarque do comércio ou uma caravana interna. */
export type CargoItem = Pick<ShipmentView, 'id' | 'state' | 'x' | 'y' | 'heading' | 'seller' | 'buyer'> & {
  mode: Mode;
  /** Caravana: o QG e a prefeitura das pontas (o caminhão estaciona na vaga, nunca dentro do prédio). */
  docks?: Dock[];
};

interface Tracked {
  group: THREE.Group;
  prev: THREE.Vector2;
  curr: THREE.Vector2;
  prevHeading: number;
  currHeading: number;
  mode: Mode;
  bob: number;
  docks: Dock[];
}

const dockKey = (d: Dock): string => `${d.x.toFixed(2)},${d.y.toFixed(2)}`;

const modelCache = new Map<string, ModelLayers>();
/** Comércio aéreo: o cargueiro da era de quem despacha (turboélice nas eras 1 e 2, o pesado depois). */
function model(mode: Mode, era: number, epoch: boolean): ModelLayers {
  const key = mode === 'air' ? `air${era >= 3 ? 2 : 1}` : epoch ? `1914|${mode}` : mode;
  let m = modelCache.get(key);
  if (!m) {
    m = mode === 'air' ? aircraftModel(era >= 3 ? 'transport2' : 'transport') : epoch ? (mode === 'sea' ? epochCargoShip() : epochCargoTruck()) : cargoVehicle(mode);
    modelCache.set(key, m);
  }
  return m;
}

/**
 * Logística visível (Fase 6): um veículo por embarque em trânsito no mapa — comboio de
 * caminhões, composição ferroviária, navio porta-contêineres ou helicóptero de carga — com a cor
 * da nação que despacha. Cada embarque já é um lote agregado (até a capacidade do veículo), e só
 * os mais próximos da câmera são desenhados. A rota inspecionada aparece como linha tracejada.
 */
export class CargoLayer {
  readonly group = new THREE.Group();
  /** Grande Guerra: caminhão e navio de 1914 (posto pelo `GameRuntime`). */
  epoch = false;
  private readonly tracked = new Map<number, Tracked>();
  private routeLine: THREE.Line | null = null;
  private routeFor: number | null = null;
  /** Lado da vaga de cada doca (por prédio) e a vaga desenhada. */
  private readonly sides = new Map<string, DockMem>();
  private readonly bays = new Map<string, { group: THREE.Group; side: string }>();
  private bayModel: ModelLayers | null = null;
  private dockSet: Dock[] = [];

  /** `a0`: fração do trecho já desenhada quando o snapshot chegou (a carga parte dali, sem salto). */
  update(a0: number, shipments: CargoItem[], camTarget: THREE.Vector3, eraOf: (slot: number) => number = () => 1): void {
    const onMap = shipments.filter((s) => s.state === 'moving' || s.state === 'loading' || s.state === 'waiting_capacity');
    onMap.sort((a, b) => Math.hypot(a.x - camTarget.x, a.y - camTarget.z) - Math.hypot(b.x - camTarget.x, b.y - camTarget.z));
    const shown = new Set(onMap.slice(0, MAX_VEHICLES).map((s) => s.id));
    for (const s of onMap) {
      if (!shown.has(s.id)) continue;
      let t = this.tracked.get(s.id);
      const p = new THREE.Vector2(s.x, s.y);
      if (!t) {
        const group = new THREE.Group();
        const l = model(s.mode, eraOf(s.seller < 100 ? s.seller : s.buyer), this.epoch);
        for (const [geo, mat] of [
          [l.body, s.mode === 'air' ? aircraftBodyMaterial() : bodyMaterial()],
          [l.accent, accentMaterial(s.seller < 100 ? s.seller : s.buyer)],
          [l.glass, s.mode === 'air' ? aircraftGlassMaterial() : unitGlassMaterial()],
        ] as const) {
          if (!geo.getAttribute('position')) continue;
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = s.mode !== 'air';
          group.add(mesh);
        }
        group.userData.shipmentId = s.id;
        this.group.add(group);
        t = { group, prev: p.clone(), curr: p.clone(), prevHeading: s.heading, currHeading: s.heading, mode: s.mode, bob: Math.random() * 6, docks: s.docks ?? [] };
        this.tracked.set(s.id, t);
      } else {
        t.docks = s.docks ?? [];
        t.prev.lerp(t.curr, a0);
        t.curr.copy(p);
        t.prevHeading = lerpAngle(t.prevHeading, t.currHeading, a0);
        t.currHeading = s.heading;
      }
    }
    for (const [id, t] of this.tracked) {
      if (shown.has(id)) continue;
      t.group.removeFromParent();
      this.tracked.delete(id);
    }
    // docas das caravanas que existem agora (vagas de prédio que caiu ou mudou de dono somem)
    const docks = new Map<string, Dock>();
    for (const s of shipments)
      for (const d of s.docks ?? []) {
        docks.set(dockKey(d), d);
        this.bayOwner.set(dockKey(d), s.seller);
      }
    this.dockSet = [...docks.values()];
    for (const [k, bay] of this.bays)
      if (!docks.has(k)) {
        bay.group.removeFromParent();
        this.bays.delete(k);
      }
  }

  /** Vaga de carga desenhada no lado já conhecido de cada doca (refeita se a estrada usada mudou de lado). */
  private syncBays(): void {
    for (const d of this.dockSet) {
      const k = dockKey(d);
      const bay = this.sides.get(k)?.bay;
      if (!bay) continue;
      const sk = `${bay.x.toFixed(2)},${bay.y.toFixed(2)},${bay.heading.toFixed(2)}`;
      const had = this.bays.get(k);
      if (had?.side === sk) continue;
      had?.group.removeFromParent();
      const l = (this.bayModel ??= (this.epoch ? epochLoadingBay : loadingBay)(TRUCK_HALF * 2 + 0.15));
      const group = new THREE.Group();
      for (const [geo, mat] of [
        [l.body, bodyMaterial()],
        [l.accent, accentMaterial(this.bayOwner.get(k) ?? 0)],
      ] as const) {
        if (!geo.getAttribute('position')) continue;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      group.position.set(bay.x, 0, bay.y);
      // +x do modelo aponta para o prédio
      group.rotation.y = -bay.heading;
      this.group.add(group);
      this.bays.set(k, { group, side: sk });
    }
  }
  /** Dono de cada doca (cor da faixa da vaga). */
  private readonly bayOwner = new Map<string, number>();

  /** Interpola as posições entre snapshots (alpha 0..1) e anima balanço/rotores. */
  frame(alpha: number, dt: number): void {
    this.syncBays();
    for (const t of this.tracked.values()) {
      const x = t.prev.x + (t.curr.x - t.prev.x) * alpha;
      const y = t.prev.y + (t.curr.y - t.prev.y) * alpha;
      let dh = t.currHeading - t.prevHeading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      t.bob += dt;
      const lift = t.mode === 'sea' ? Math.sin(t.bob * 1.4) * 0.04 : t.mode === 'air' ? Math.sin(t.bob * 0.6) * 0.06 : 0;
      let px = x;
      let py = y;
      let heading = t.prevHeading + dh * alpha;
      // caravana no terreno do QG ou da prefeitura: estacionada na vaga de carga (ver caravanDock.ts)
      for (const d of t.docks) {
        const k = dockKey(d);
        let mem = this.sides.get(k);
        if (!mem) this.sides.set(k, (mem = { bay: null }));
        const pose = dockPose(x, y, t.currHeading, d, mem);
        if (!pose) continue;
        px = pose.x;
        py = pose.y;
        heading = pose.heading;
        break;
      }
      t.group.position.set(px, ALTITUDE[t.mode] + lift, py);
      t.group.rotation.y = -heading;
      if (t.mode === 'sea') t.group.rotation.z = Math.sin(t.bob * 1.1) * 0.03;
    }
  }

  /** Linha tracejada do trajeto restante da rota inspecionada (ou nenhuma). */
  showRoute(s: ShipmentView | null): void {
    const id = s?.id ?? null;
    if (id === this.routeFor && (!s || !s.path)) return;
    this.routeLine?.geometry.dispose();
    this.routeLine?.removeFromParent();
    this.routeLine = null;
    this.routeFor = id;
    if (!s?.path || s.path.length < 2) return;
    const pts = s.path.map((p) => new THREE.Vector3(p.x, 0.35, p.y));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: '#f2c94c', dashSize: 0.8, gapSize: 0.5, depthTest: false, transparent: true }));
    line.computeLineDistances();
    line.renderOrder = 20;
    this.group.add(line);
    this.routeLine = line;
  }

  dispose(): void {
    this.routeLine?.geometry.dispose();
    for (const b of this.bays.values()) b.group.removeFromParent();
    this.bays.clear();
    if (this.bayModel) for (const g of [this.bayModel.body, this.bayModel.accent, this.bayModel.glass]) g.dispose();
    this.bayModel = null;
    for (const t of this.tracked.values()) t.group.removeFromParent();
    this.tracked.clear();
    this.group.removeFromParent();
  }
}

export function disposeCargoModels(): void {
  for (const m of modelCache.values()) for (const g of [m.body, m.accent, m.glass]) g.dispose();
  modelCache.clear();
}
