import * as THREE from 'three';
import { unitModelKey } from './models/unitModels.ts';
import { UnitVisual } from './UnitVisuals.ts';

/** Quanto tempo (s) a guarnição segue o alvo depois do último tiro, e a velocidade do giro (rad/s). */
const HOLD = 4;
const TURN = 7;
/** Piso do ninho acima do chão. */
const FLOOR = 0.1;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

interface Crew {
  visual: UnitVisual;
  aim: number;
  rest: number;
  target: number | null;
  left: number;
  seen: boolean;
}

/**
 * Guarnição do Ninho de Metralhadora (24/12, só visual): a dupla e a arma da equipe móvel (Vickers em 1914, Browning M2 em 1939), sempre montadas, dentro dos
 * sacos de areia. O rumo vem dos tiros que o jogador vê (evento `shot`); nada novo sai do servidor.
 */
export class NestCrews {
  private readonly crews = new Map<number, Crew>();

  constructor(private readonly scene: THREE.Scene, private readonly wire: (v: UnitVisual) => void) {}

  begin(): void {
    for (const c of this.crews.values()) c.seen = false;
  }

  /** Ninho pronto e à vista neste snapshot; `rest` é o rumo de descanso. */
  keep(id: number, owner: number, friendly: boolean, x: number, y: number, rest: number): void {
    let c = this.crews.get(id);
    // virada para 1939: outra farda e outra arma
    if (c && c.visual.modelKey !== unitModelKey('machine_gun', 1, owner)) {
      c.visual.dispose();
      this.crews.delete(id);
      c = undefined;
    }
    if (!c) {
      const visual = new UnitVisual(id, 'machine_gun', owner, friendly);
      this.wire(visual);
      visual.renderPos.set(x, y);
      visual.facing = rest;
      visual.hp.suppressed = true;
      this.scene.add(visual.group);
      this.crews.set(id, (c = { visual, aim: rest, rest, target: null, left: 0, seen: true }));
    }
    c.seen = true;
  }

  end(): void {
    for (const [id, c] of this.crews) {
      if (c.seen) continue;
      c.visual.dispose();
      this.crews.delete(id);
    }
  }

  /** Tiro do ninho `id`: a guarnição vira para o alvo; devolve quem atira. */
  fire(id: number, targetId: number): UnitVisual | null {
    const c = this.crews.get(id);
    if (!c) return null;
    c.target = targetId;
    c.left = HOLD;
    return c.visual;
  }

  update(dt: number, camera: THREE.Camera, where: (id: number) => { x: number; y: number } | null, ground: (x: number, y: number) => number): void {
    for (const c of this.crews.values()) {
      const v = c.visual;
      c.left = Math.max(0, c.left - dt);
      const p = c.left > 0 && c.target !== null ? where(c.target) : null;
      // sem alvo, espera um pouco e volta devagar ao rumo de descanso
      const want = p ? Math.atan2(p.y - v.renderPos.y, p.x - v.renderPos.x) : c.left > 0 ? c.aim : c.rest;
      const max = TURN * (p ? 1 : 0.08) * dt;
      c.aim = wrap(c.aim + THREE.MathUtils.clamp(wrap(want - c.aim), -max, max));
      v.facing = c.aim;
      v.setLay(1, c.aim);
      v.update(dt, false, p ? want : null, 1, false, camera);
      v.group.position.y = ground(v.renderPos.x, v.renderPos.y) + FLOOR;
    }
  }

  get visuals(): Iterable<UnitVisual> {
    return [...this.crews.values()].map((c) => c.visual);
  }

  dispose(): void {
    for (const c of this.crews.values()) c.visual.dispose();
    this.crews.clear();
  }
}
