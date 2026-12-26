import * as THREE from 'three';
import type { ModelLayers } from './models/kit.ts';
import { COAST_1914, type CoastSpec } from './models/epochCoastGun.ts';
import { COAST_1939 } from './models/epochCoastGun16.ts';
import type { TowedCrewLayer } from './towedRig.ts';
import { newWalkerState, type WalkerState } from './walkers.ts';

/** Giro da peça (rad/s) voltando ao descanso; segundos que ela segue o último alvo. */
const REST = 0.2;
const HOLD = 9;
/** Velocidade da guarnição ao acompanhar o giro pelo degrau. */
const CREW_SPEED = 1.3;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

interface Gun {
  root: THREE.Group;
  upper: THREE.Group;
  cradle: THREE.Group;
  barrel: THREE.Group;
  owner: number;
  spec: CoastSpec;
  aim: number;
  rest: number;
  lift: number;
  target: number | null;
  left: number;
  shot: number;
  seen: boolean;
  crew: { x: number; z: number; walk: WalkerState }[];
}

/**
 * Peças dos Canhões de Costa prontos e à vista (24/12, só visual): giram para o navio em que atiraram, elevam pela distância,
 * recuam no tiro e têm a guarnição em volta, que acompanha o giro. Uma peça por guerra (`CoastSpec`). O rumo vem do evento `shot`; o servidor não manda nada novo.
 */
export class CoastGuns {
  private readonly guns = new Map<number, Gun>();
  private readonly parts = new Map<CoastSpec, { upper: ModelLayers; cradle: ModelLayers; tube: ModelLayers }>();

  constructor(private readonly scene: THREE.Scene, private readonly mesh: (l: ModelLayers, owner: number) => THREE.Mesh[], private readonly crew: TowedCrewLayer) {}

  begin(): void {
    for (const g of this.guns.values()) g.seen = false;
  }

  keep(id: number, owner: number, at: THREE.Vector3, rest: number, war: 1 | 2): void {
    const spec = war === 2 ? COAST_1939 : COAST_1914;
    let g = this.guns.get(id);
    if (g && (g.spec !== spec || g.owner !== owner)) {
      // virada de 1914 para 1939 (ou troca de dono): a peça é montada de novo
      g.root.removeFromParent();
      g = undefined;
    }
    if (!g) {
      let p = this.parts.get(spec);
      if (!p) this.parts.set(spec, (p = { upper: spec.upper(), cradle: spec.cradle(), tube: spec.tube() }));
      const [root, upper, cradle, barrel] = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
      upper.add(...this.mesh(p.upper, owner), cradle);
      cradle.add(...this.mesh(p.cradle, owner), barrel);
      barrel.add(...this.mesh(p.tube, owner));
      cradle.position.set(...spec.trunnion);
      root.add(upper);
      this.scene.add(root);
      const crew = spec.stations.map(([x, z], i) => ({ x: Math.cos(rest) * x - Math.sin(rest) * z, z: Math.sin(rest) * x + Math.cos(rest) * z, walk: newWalkerState(id * 5 + i * 3 + 1, 0) }));
      this.guns.set(id, (g = { root, upper, cradle, barrel, owner, spec, aim: rest, rest, lift: spec.rest, target: null, left: 0, shot: 10, seen: true, crew }));
    }
    g.root.position.copy(at);
    g.seen = true;
  }

  end(): void {
    for (const [id, g] of this.guns) {
      if (g.seen) continue;
      g.root.removeFromParent();
      this.guns.delete(id);
    }
  }

  has(id: number): boolean {
    return this.guns.has(id);
  }

  /** Tiro da peça `id` contra `to`: vira na hora para o alvo e recua; devolve a boca e a direção em `pos` e `dir`. */
  fire(id: number, targetId: number, to: { x: number; y: number }, pos: THREE.Vector3, dir: THREE.Vector3): void {
    const g = this.guns.get(id);
    if (!g) return;
    g.target = targetId;
    g.left = HOLD;
    g.shot = 0;
    g.aim = Math.atan2(to.y - g.root.position.z, to.x - g.root.position.x);
    g.lift = this.liftFor(g, to);
    this.pose(g);
    g.barrel.updateWorldMatrix(true, false);
    pos.set(...g.spec.muzzle).applyMatrix4(g.barrel.matrixWorld);
    dir.set(1, 0, 0).transformDirection(g.barrel.matrixWorld);
  }

  private liftFor(g: Gun, to: { x: number; y: number }): number {
    return g.spec.lift(Math.hypot(to.x - g.root.position.x, to.y - g.root.position.z));
  }

  /** `watch`: navio de outra nação à vista perto da peça; ela o acompanha antes de atirar, para não virar num salto. */
  update(dt: number, where: (id: number) => { x: number; y: number } | null, watch: (at: THREE.Vector3, owner: number) => { x: number; y: number } | null, visible: (at: THREE.Vector3) => boolean): void {
    for (const g of this.guns.values()) {
      g.left = Math.max(0, g.left - dt);
      g.shot += dt;
      const p = (g.left > 0 && g.target !== null ? where(g.target) : null) ?? watch(g.root.position, g.owner);
      const want = p ? Math.atan2(p.y - g.root.position.z, p.x - g.root.position.x) : g.left > 0 ? g.aim : g.rest;
      const max = (p ? g.spec.traverse : REST) * dt;
      g.aim = wrap(g.aim + THREE.MathUtils.clamp(wrap(want - g.aim), -max, max));
      g.lift += ((p ? this.liftFor(g, p) : g.left > 0 ? g.lift : g.spec.rest) - g.lift) * Math.min(1, dt * 2);
      this.pose(g);
      if (visible(g.root.position)) this.men(g, dt);
    }
  }

  private pose(g: Gun): void {
    g.upper.rotation.y = -g.aim;
    // corre para trás em ~50 ms, segura um instante e volta devagar no freio
    const t = g.shot;
    const back = t < 0.05 ? t / 0.05 : t < 0.12 ? 1 : Math.max(0, 1 - (t - 0.12) / 0.9);
    g.barrel.position.x = -g.spec.recoil * back * back * (3 - 2 * back);
    g.cradle.rotation.z = g.lift + (t < 0.5 ? Math.sin((t / 0.5) * Math.PI) * (1 - t / 0.5) * 0.02 : 0);
  }

  private men(g: Gun, dt: number): void {
    const [c, s] = [Math.cos(g.aim), Math.sin(g.aim)];
    g.spec.stations.forEach(([sx, sz, yaw], i) => {
      const m = g.crew[i]!;
      const dx = c * sx - s * sz - m.x;
      const dz = s * sx + c * sz - m.z;
      const d = Math.hypot(dx, dz);
      const step = Math.min(d, CREW_SPEED * dt);
      let heading = g.aim + yaw;
      if (d > 0.05) {
        // anda em volta da peça, nunca por cima dela
        m.x += (dx / d) * step;
        m.z += (dz / d) * step;
        const r = Math.hypot(m.x, m.z) || 1;
        const keep = Math.max(g.spec.keep, Math.hypot(sx, sz) - 0.02);
        if (r < keep) {
          m.x *= keep / r;
          m.z *= keep / r;
        }
        heading = Math.atan2(dz, dx);
      }
      const at = g.root.position;
      this.crew.draw(i === g.spec.stations.length - 1 ? 'spotter' : 'gunner', i, g.owner, m.walk, at.x + m.x, at.y + g.spec.ledge, at.z + m.z, -heading, d > 0.05 && dt > 0 ? step / dt : 0, dt);
    });
  }

  dispose(): void {
    for (const g of this.guns.values()) g.root.removeFromParent();
    this.guns.clear();
    for (const p of this.parts.values()) for (const l of Object.values(p)) for (const k of ['body', 'accent', 'glass'] as const) l[k].dispose();
    this.parts.clear();
  }
}
