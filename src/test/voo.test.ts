import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../game/render/textures.ts', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  const { Texture } = await import('three');
  const tex = () => new Texture();
  return Object.fromEntries(Object.entries(real).map(([k, v]) => [k, typeof v === 'function' ? tex : v]));
});

import { AIRCRAFT } from '../../shared/sim/air.ts';
import { DRONE } from '../../shared/sim/drones.ts';
import type { AirView } from '../../shared/sim/snapshot.ts';
import { AirLayer } from '../game/render/AirLayer.ts';
import { FLIGHT_PROFILE, NEUTRAL, bankFor, partAngle, steer, type Steering } from '../game/render/airRig.ts';
import type { Effects } from '../game/render/Effects.ts';
import { airframe, type AirKind } from '../game/render/models/military.ts';
import { CHUTE, SquadChutes, inflation, sway } from '../game/render/parachute.ts';

const DT = 1 / 60;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Voa uma missão de ida e volta e devolve, a cada quadro, a pose de cada avião. */
function fly(plane: 'fighter' | 'bomber' | 'recon' | 'airlifter', gen: number, count: number, L = 60) {
  const fx = { keepers: () => new THREE.Group() } as unknown as Effects;
  const air = new AirLayer(fx, 0, () => null, 0);
  const V = AIRCRAFT[plane].speed;
  const kind = plane === 'recon' ? 'recon' : plane === 'airlifter' ? 'paradrop' : 'strike';
  const log: { t: number; i: number; p: THREE.Vector3; roll: number; yaw: number; pitch: number; gear: number; far: number }[] = [];
  let tick = 0;
  let acc = 0;
  const snap = (t: number) => {
    const d = t * V;
    if (d >= 2 * L) {
      // o servidor encerra o voo na chegada
      air.update({ aircraft: [], launches: [], drones: [], flights: [] } as unknown as AirView, (tick += 2));
      return;
    }
    const back = d > L;
    tick += 2;
    const h = back ? Math.PI : 0;
    air.update(
      {
        aircraft: [],
        launches: [],
        drones: [],
        flights: [{ id: 3, owner: 0, kind, state: back ? 'returning' : 'outbound', x: back ? 2 * L - d : d, y: 0, heading: h, count, gen, plane, bx: 0, by: 0, tx: L, ty: 0, vx: Math.cos(h) * V, vy: 0 }],
      } as unknown as AirView,
      tick,
    );
  };
  snap(0);
  for (let t = 0; t < (2 * L) / V + 16; t += DT) {
    acc += DT;
    if (acc >= 0.1) {
      acc -= 0.1;
      snap(t);
    }
    air.frame(acc / 0.1, DT);
    const planes = (air as unknown as { flights: Map<number, { planes: { group: THREE.Group; ctl: { gear: number } }[] }> }).flights.get(3)?.planes ?? [];
    planes.forEach((pl, i) => log.push({ t, i, p: pl.group.position.clone(), roll: pl.group.rotation.x, yaw: -pl.group.rotation.y, pitch: pl.group.rotation.z, gear: pl.ctl.gear, far: pl.group.position.distanceTo(new THREE.Vector3(t * V > L ? 2 * L - t * V : t * V, pl.group.position.y, 0)) }));
  }
  return log;
}

describe('Air Update: voo (22/12)', () => {
  it('primeiro inclina, depois vira, e chega ao rumo sem passar do ponto', () => {
    for (const p of Object.values(FLIGHT_PROFILE)) {
      const s: Steering = { load: { x: 0, v: 0 }, turn: 0 };
      let h = 0;
      let over = 0;
      for (let t = 0; t < 12; t += DT) {
        h += steer(s, 1.5 - h, p.turnMin, p, DT);
        if (t < 0.25) expect(Math.abs(bankFor(s.load.x, 8, p))).toBeGreaterThanOrEqual(Math.abs(bankFor(s.turn, 8, p)));
        over = Math.max(over, h - 1.5);
      }
      expect(h).toBeCloseTo(1.5, 1);
      expect(over).toBeLessThan(0.12);
    }
  });

  it('superfícies: rolar para a direita sobe o aileron direito e desce o esquerdo; o trem fecha e abre', () => {
    const c = { ...NEUTRAL, roll: 1, gear: 1 };
    expect(partAngle({ role: 'ailR', travel: 0.4 }, c)).toBeLessThan(0);
    expect(partAngle({ role: 'ailL', travel: 0.4 }, c)).toBeGreaterThan(0);
    expect(partAngle({ role: 'gear', travel: 1.5 }, c)).toBe(0);
    expect(partAngle({ role: 'gear', travel: 1.5 }, NEUTRAL)).toBe(1.5);
    for (const k of ['fighter', 'gripen', 'bomber', 'recon', 'airlifter', 'drone'] as AirKind[]) {
      const roles = airframe(k).parts.map((x) => x.role);
      expect(roles, k).toContain('ailL');
      expect(roles, k).toContain('ailR');
      expect(airframe(k).legs.length, k).toBeGreaterThan(2);
    }
  });

  it('missão inteira sem tranco: posição, rolagem e arfagem contínuas, e a curva com as asas inclinadas', () => {
    for (const [plane, gen, n] of [['fighter', 1, 4], ['fighter', 2, 2], ['bomber', 1, 3], ['recon', 1, 1], ['airlifter', 1, 1]] as const) {
      const log = fly(plane, gen, n);
      const tag = `${plane} ${gen}`;
      let maxRoll = 0;
      for (let i = 0; i < n; i++) {
        const mine = log.filter((l) => l.i === i);
        for (let k = 2; k < mine.length; k++) {
          const a = mine[k - 1]!;
          const b = mine[k]!;
          expect(b.p.distanceTo(a.p) / DT, `${tag} #${i} velocidade em ${b.t.toFixed(2)}`).toBeLessThan(AIRCRAFT[plane].speed * 3.6 + 8);
          expect(Math.abs(wrap(b.roll - a.roll)) / DT, `${tag} #${i} rolagem em ${b.t.toFixed(2)}`).toBeLessThan(6);
          expect(Math.abs(b.pitch - a.pitch) / DT, `${tag} #${i} arfagem em ${b.t.toFixed(2)}`).toBeLessThan(4);
          maxRoll = Math.max(maxRoll, Math.abs(b.roll));
        }
        // sobe com o trem recolhido
        expect(Math.min(...mine.map((m) => m.gear)), tag).toBe(0);
        // faz uma meia-volta só (nada de girar em volta do ponto) e termina parado na pista, com o trem baixado
        const end = mine[mine.length - 1]!;
        expect(Math.abs(Math.abs(end.yaw) - Math.PI), `${tag} #${i} voltas`).toBeLessThan(0.1);
        expect(end.p.distanceTo(mine[mine.length - 10]!.p), tag).toBeLessThan(0.05);
        expect(end.p.y, tag).toBeLessThan(1);
        expect(Math.abs(end.p.x), tag).toBeLessThan(5);
        expect(end.gear, tag).toBe(1);
      }
      expect(maxRoll, tag).toBeGreaterThan(0.2);
    }
  });

  it('abatido: o nariz cai e ele desce em espiral até o chão, sem girar como pião', () => {
    const stub: unknown = new Proxy(() => undefined, { get: (_, k) => (k === 'keepers' ? () => new THREE.Group() : stub), apply: () => undefined });
    const fx = stub as Effects;
    const air = new AirLayer(fx, 0, () => null, 0);
    const base = { aircraft: [], launches: [], drones: [] };
    air.update({ ...base, flights: [{ id: 3, owner: 0, kind: 'strike', state: 'outbound', x: 30, y: 0, heading: 0, count: 1, gen: 1, plane: 'fighter', vx: 8, vy: 0 }] } as unknown as AirView, 2);
    for (let i = 0; i < 30; i++) air.frame(0, DT);
    air.update({ ...base, flights: [] } as unknown as AirView, 4);
    air.planeDown({ x: 34, y: 0 }, 0);
    const wrecks = (air as unknown as { wrecks: { group: THREE.Group }[] }).wrecks;
    expect(wrecks.length).toBe(1);
    const g = wrecks[0]!.group;
    let y = g.position.y;
    let roll = g.rotation.x;
    let pitch = 0;
    let t = 0;
    for (; wrecks.length && t < 8; t += DT) {
      air.frame(0, DT);
      expect(g.position.y).toBeLessThanOrEqual(y + 0.02);
      expect(Math.abs(wrap(g.rotation.x - roll)) / DT).toBeLessThan(3);
      y = g.position.y;
      roll = g.rotation.x;
      pitch = Math.min(pitch, g.rotation.z);
    }
    expect(wrecks.length).toBe(0);
    expect(t).toBeGreaterThan(1);
    expect(pitch).toBeLessThan(-0.35);
  });

  it('+15% de velocidade em todas as aeronaves', () => {
    const before = { fighter: 7.25, recon: 7.5, transport: 5, airlifter: 5.5 } as const;
    for (const [k, v] of Object.entries(before)) expect(AIRCRAFT[k as keyof typeof before].speed / v, k).toBeCloseTo(1.15, 2);
    // bombardeiro: mais 25% sobre a 2.7.0 (pedido do responsável, 2.7.1); segue atrás do caça
    expect(AIRCRAFT.bomber.speed / 5.9).toBeCloseTo(1.25, 2);
    expect(AIRCRAFT.bomber.speed).toBeLessThan(AIRCRAFT.fighter.speed);
    expect(DRONE.cruiseSpeed / 5.4).toBeCloseTo(1.15, 2);
  });
});

describe('Air Update: paraquedas (22/12)', () => {
  it('sai fechado, infla com um tranco pequeno e o balanço perde força', () => {
    expect(inflation(CHUTE.stream)).toBeLessThan(0.1);
    expect(inflation(CHUTE.stream + CHUTE.inflate * 1.05)).toBeGreaterThan(0.9);
    let last = 0;
    for (let t = 0; t < 6; t += DT) {
      const v = inflation(t);
      expect(Math.abs(v - last)).toBeLessThan(0.06);
      expect(v).toBeLessThan(1.12);
      last = v;
    }
    const peak = (a: number, b: number) => {
      let m = 0;
      for (let t = a; t < b; t += DT) m = Math.max(m, Math.abs(sway(t, 1, { x: 0, z: 0 }).x));
      return m;
    };
    expect(peak(4, 7)).toBeLessThan(peak(0.8, 3.8) * 0.75);
  });

  it('cada soldado fica preso à sua cúpula, chega ao próprio lugar no chão, e a lona some depois', () => {
    const men = [0, 1, 2].map((i) => ({ x: i * 0.4, y: 0.8, z: i * 0.2, seed: i }));
    const c = new SquadChutes(0, men);
    for (let t = 0; t < 3.2; t += DT) c.fall(1 - t / 3.2, DT);
    c.fall(0, DT);
    men.forEach((m, i) => {
      const p = new THREE.Vector3(m.x, m.y, m.z).applyMatrix4(c.matrixOf(i)!);
      expect(p.distanceTo(new THREE.Vector3(m.x, m.y, m.z))).toBeLessThan(0.02);
    });
    let alive = 0;
    while (c.ground(DT)) alive += DT;
    expect(alive).toBeGreaterThan(CHUTE.fall);
    expect(c.matrixOf(0)).toBeNull();
  });
});
