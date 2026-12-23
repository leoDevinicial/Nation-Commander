import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEPTH_CHARGE } from '../../shared/sim/ballistics.ts';
import { wickes } from '../game/render/models/epochDestroyer.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';
import { unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { DepthCharges } from '../game/render/water/DepthCharges.ts';

const cam = new THREE.PerspectiveCamera();
const tris = (l: ModelLayers) => [l.body, l.accent, l.glass].reduce((n, g) => n + (g.getAttribute('position')?.count ?? 0) / 3, 0);

describe('contratorpedeiro Wickes', () => {
  afterEach(() => setEpochArmies([]));

  it('tem quatro chaminés, quatro canhões e a cor da nação, dentro do orçamento', () => {
    const m = wickes();
    expect(m.funnels).toHaveLength(4);
    expect(m.battery.mounts).toHaveLength(4);
    expect(m.battery.muzzles).toHaveLength(1);
    expect(m.hull.accent.getAttribute('position').count).toBeGreaterThan(0);
    expect(tris(m.hull) + 4 * (tris(m.battery.house) + tris(m.battery.guns))).toBeLessThan(7000);
  });

  it('só aparece no modo', () => {
    setEpochArmies(['W1-USA', null]);
    expect(unitModelKey('frigate', 1, 0)).toBe('frigate~w1');
    expect(unitModelKey('frigate', 1, 1)).not.toContain('~w');
  });

  it('pelo través atiram três canhões, sempre apontados para o alvo', () => {
    for (let a = -Math.PI; a < Math.PI; a += Math.PI / 6) {
      setEpochArmies(['W1-USA']);
      const v = new UnitVisual(1, 'frigate', 0, true, 1);
      for (let t = 0; t < 5; t += 0.05) v.update(0.05, false, a, 1, false, cam);
      const on = v.batteriesOn(a);
      expect(on.length).toBeGreaterThan(0);
      if (Math.abs(Math.abs(a) - Math.PI / 2) < 0.01) expect(on).toHaveLength(3);
      const pos = new THREE.Vector3();
      const dir = new THREE.Vector3();
      for (const i of on) {
        v.fireBattery(i, 0, pos, dir);
        expect(dir.x * Math.cos(a) + dir.z * Math.sin(a), `rumo ${a.toFixed(2)} canhão ${i}`).toBeGreaterThan(0.85);
      }
    }
  });

  it('as cargas caem em volta do alvo e a do meio explode quando o dano entra', () => {
    const scene = new THREE.Scene();
    const splash = vi.fn();
    const booms: { t: number; x: number; z: number }[] = [];
    let t = 0;
    const fx = { splash, underwaterBlast: (x: number, z: number) => booms.push({ t, x, z }) };
    const d = new DepthCharges(scene, { height: () => 0 } as never, fx as never);
    d.drop(0, 0.4, 0, 4, 0, 1);
    expect(d.count).toBe(3);
    for (; t < 4; t += 0.02) d.update(0.02);
    expect(splash).toHaveBeenCalledTimes(3);
    expect(booms).toHaveLength(3);
    const mid = booms.find((b) => Math.abs(b.z) < 0.01)!;
    expect(mid.t).toBeCloseTo(DEPTH_CHARGE.flight, 1);
    expect(d.count).toBe(0);
    expect(scene.children).toHaveLength(0);
    d.dispose();
  });
});
