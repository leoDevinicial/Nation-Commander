import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { boltGrip, boltHand, boltOpen } from '../game/render/boltCycle.ts';
import { HORSE, hoofAt, horseLeg, horseStride } from '../game/render/horseGait.ts';
import { CityTraffic } from '../game/render/CityTraffic.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels, unitModel } from '../game/render/models/unitModels.ts';

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('ferrolho do fuzil (Grande Guerra)', () => {
  it('a mão sai do punho, abre e fecha o ferrolho e volta ao punho, sem pulo', () => {
    setEpochArmies(['W1-GBR']);
    for (const t of ['infantry', 'sniper', 'at_infantry'] as const) {
      const b = unitModel(t, 1, 0).motion.soldiers!.soldiers[0]!.bolt!;
      expect(b, t).toBeDefined();
      const p = { x: 0, y: 0, z: 0 };
      const last = { x: 0, y: 0, z: 0 };
      let back = 0;
      for (let i = 0; i <= 200; i++) {
        boltHand(b, i / 200, p);
        expect(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z), `${t} ${i}`).toBeLessThan(0.012);
        back = Math.min(back, p.x - b.reach[0] * boltGrip(i / 200));
        Object.assign(last, p);
        if (boltOpen(i / 200) > 0) expect(boltGrip(i / 200)).toBe(1);
      }
      expect(Math.hypot(p.x, p.y, p.z)).toBeLessThan(1e-9);
      expect(back).toBeCloseTo(-b.throw, 3);
    }
  });

  it('no jogo normal ninguém tem ferrolho', () => {
    for (const s of unitModel('infantry', 1).motion.soldiers!.soldiers) expect(s.bolt).toBeUndefined();
  });

  it('na equipe antitanque só quem atira dá o coice', () => {
    setEpochArmies(['W1-GBR']);
    const u = new UnitVisual(3, 'at_infantry', 0, true);
    const cam = new THREE.PerspectiveCamera();
    const step = (n: number) => {
      for (let i = 0; i < n; i++) u.update(1 / 60, false, 0, 1, false, cam);
    };
    step(30);
    const shots: number[] = [];
    u.fireSquad((_p, _d, _w, i) => void shots.push(i), 1, (_w, i) => i === 1);
    step(40);
    expect(shots).toEqual([1]);
    const men = (u as unknown as { squad: { men: { bolt: number }[] } }).squad.men;
    expect(men.map((m) => m.bolt < 1)).toEqual(men.map((_, i) => i === 1));
    u.dispose();
  });
});

describe('cavalos e rodas da rua de 1914', () => {
  it('a pata no chão não escorrega e a perna alcança a pata', () => {
    for (const v of [0.4, 0.8, 1.5]) {
      const stride = horseStride(v);
      const a = { x: 0, y: 0, planted: false };
      const b = { x: 0, y: 0, planted: false };
      for (let i = 0; i < 100; i++) {
        hoofAt(i / 100, stride, a);
        hoofAt((i + 1) / 100, stride, b);
        // pata plantada: recua em relação ao corpo exatamente o que o corpo anda
        if (a.planted && b.planted) expect(a.x - b.x).toBeCloseTo(stride / 100, 6);
        expect(Math.abs(a.x - b.x)).toBeLessThan(0.02);
        for (const front of [true, false]) {
          const l = { upper: 0, lower: 0 };
          horseLeg(HORSE.hip, a.x, a.y, front, l);
          const x = Math.sin(l.upper) * HORSE.upper + Math.sin(l.lower) * HORSE.lower;
          const y = HORSE.hip - Math.cos(l.upper) * HORSE.upper - Math.cos(l.lower) * HORSE.lower;
          expect(Math.hypot(x - a.x, y - a.y)).toBeLessThan(0.004);
        }
      }
    }
  });

  it('só a rua da época tem cavalos e rodas à parte, em cinco malhas', () => {
    const roads = new Set([10, 11, 12, 13, 14]);
    const make = (epoch: boolean) => {
      const t = new CityTraffic(2, 10, 3, () => 0, 12, epoch);
      t.setRoads(roads, new Set());
      t.setActivity(40, 30, 30);
      for (let i = 0; i < 40; i++) t.update(0.05);
      return t;
    };
    const now = make(false);
    const old = make(true);
    expect(now.group.children).toHaveLength(12);
    expect(old.group.children).toHaveLength(17);
    const m = new THREE.Matrix4();
    for (const c of old.group.children as THREE.InstancedMesh[])
      for (let i = 0; i < c.count; i++) {
        c.getMatrixAt(i, m);
        expect(m.elements.every(Number.isFinite)).toBe(true);
      }
    expect((old.group.children as THREE.InstancedMesh[]).slice(12).reduce((n, c) => n + c.count, 0)).toBeGreaterThan(0);
    now.dispose();
    old.dispose();
  });
});

describe('quem cai em combate (25/12)', () => {
  type Inner = { body: THREE.Group; turret: THREE.Group | null };
  const cam = new THREE.PerspectiveCamera();
  const fallen = (type: 'infantry' | 'tank', owner = 0) => {
    const u = new UnitVisual(5, type, owner, true);
    for (let i = 0; i < 20; i++) u.update(1 / 60, false, 0, 1, false, cam);
    u.beginDeath();
    return u;
  };

  it('os soldados caem cada um no seu tempo e ficam deitados, sem o corpo inteiro girar em bloco', () => {
    setEpochArmies(['W1-GBR']);
    const u = fallen('infantry');
    const inner = u as unknown as Inner;
    let alive = true;
    for (let i = 0; i < 150; i++) alive = u.updateDeath(1 / 60);
    expect(alive).toBe(true);
    expect(inner.body.rotation.z).toBe(0);
    for (const f of (u as unknown as { falls: { t: number; delay: number }[] }).falls) expect(f.t).toBeGreaterThan(f.delay + 1);
    const delays = (u as unknown as { falls: { delay: number }[] }).falls.map((f) => f.delay);
    expect(new Set(delays).size).toBe(delays.length);
    for (let i = 0; i < 60 * 9; i++) alive = u.updateDeath(1 / 60);
    expect(alive).toBe(false);
    u.dispose();
  });

  it('o tanque cede no lugar, com a torre fora do eixo, e não tomba', () => {
    for (const country of ['W1-FRA', 'W2-FRA']) {
      setEpochArmies([country]);
      const u = fallen('tank');
      const inner = u as unknown as Inner;
      const before = inner.turret!.rotation.y;
      for (let i = 0; i < 240; i++) {
        u.updateDeath(1 / 60);
        expect(Math.abs(inner.body.rotation.x), country).toBeLessThan(0.3);
      }
      expect(Math.abs(inner.turret!.rotation.y - before), country).toBeGreaterThan(0.3);
      u.dispose();
      setEpochArmies([]);
      disposeUnitModels();
    }
  });

  it('no jogo normal nada muda', () => {
    const u = fallen('infantry');
    expect((u as unknown as { falls: unknown }).falls).toBeNull();
    for (let i = 0; i < 60; i++) u.updateDeath(1 / 60);
    expect(Math.abs((u as unknown as Inner).body.rotation.z)).toBeGreaterThan(1.2);
    u.dispose();
  });
});
