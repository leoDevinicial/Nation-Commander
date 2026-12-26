import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { unitEra } from '../../shared/sim/eras.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';
import { WHIZBANG_LOOP } from '../game/render/models/epochWhizbang.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import type { Effects } from '../game/render/Effects.ts';
import { RocketLayer } from '../game/render/RocketLayer.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { VEHICLE_PROFILES, vehicleClass } from '../game/render/vehicleMotion.ts';

// sem tela no teste: texturas vazias no lugar das desenhadas em canvas
vi.mock('../game/render/textures.ts', async (original) => ({ ...(await original<object>()), glowTexture: () => null, volumetricSmokeTexture: () => null }));

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
const all = (l: ModelLayers) => tris(l.body) + tris(l.accent) + tris(l.glass);
const boxOf = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('T40 Whizbang (Segunda Grande Guerra)', () => {
  it('é o lança-foguetes de 1939 para todos os países, sobre lagartas; o do jogo normal não muda', () => {
    const normal = unitModelKey('rocket_artillery', 1);
    setEpochArmies(['BRA', 'W1-DEU', 'W2-USA', 'W2-SUN']);
    expect(unitModelKey('rocket_artillery', 1, 0)).toBe(normal);
    expect(unitModelKey('rocket_artillery', 1, 2)).toBe('rocket_artillery~w2');
    expect(unitModelKey('rocket_artillery', 2, 1)).toBe('rocket_artillery~w2');
    expect(unitModel('rocket_artillery', 1, 2)).toBe(unitModel('rocket_artillery', 1, 3));
    expect(VEHICLE_PROFILES[vehicleClass('rocket_artillery', 1, 'rocket_artillery~w2')!].drive).toBe('tracks');
    expect(VEHICLE_PROFILES[vehicleClass('rocket_artillery', 1, normal)!].drive).toBe('wheels');
  });

  it('em 1914 ele não existe na partida', () => {
    expect(unitEra('rocket_artillery', true)).toBeGreaterThan(1);
  });

  it('cabe no orçamento, pisa no chão e a esteira passa por baixo do casco', () => {
    setEpochArmies(['W2-USA']);
    const m = unitModel('rocket_artillery', 1, 0);
    const loop = m.motion.treads!.loop!;
    let n = tris(loop.plate) * loop.path.count * 2 + all(m.hull) + all(m.turret!) + all(m.pod!.layers);
    for (const w of m.motion.wheels) n += tris(w.geo) * w.at.length;
    expect(n).toBeLessThanOrEqual(6900);
    const ys = loop.path.pts.map((p) => p[1]);
    const thick = -boxOf(loop.plate).min.y;
    expect(Math.min(...ys)).toBeGreaterThan(0.03);
    expect(Math.min(...ys)).toBeLessThan(0.06 * m.size!);
    expect(Math.max(...ys) + thick).toBeLessThan(0.5 * m.size!);
    expect(WHIZBANG_LOOP.count * WHIZBANG_LOOP.pitch).toBeCloseTo(WHIZBANG_LOOP.length, 9);
    // três truques de duas rodas por lado
    expect(m.motion.wheels.filter((w) => w.kind === 'road').map((w) => w.at.length)).toEqual([6, 6]);
    for (const l of [m.hull, m.pod!.layers]) expect(tris(l.accent)).toBeGreaterThan(0);
  });

  it('tem vinte bocas, uma por foguete, e a caixa nunca bate na torre nem no convés', () => {
    setEpochArmies(['W2-USA']);
    const m = unitModel('rocket_artillery', 1, 0);
    const pod = m.pod!;
    expect(new Set(pod.tubes.map((t) => t.map((v) => v.toFixed(3)).join())).size).toBe(20);
    // o canto de baixo da caixa, na traseira, com ela erguida: acima do teto da torre naquele ponto
    const b = boxOf(pod.layers.body);
    const [c, s] = [Math.cos(pod.raised), Math.sin(pod.raised)];
    const tail = pod.hinge[1] + b.min.x * s + b.min.y * c;
    expect(m.turretPivot[1] + tail).toBeGreaterThan(boxOf(m.hull.body).max.y + 0.05);
    expect(pod.hinge[1] + b.min.y * Math.cos(pod.stowed)).toBeGreaterThan(0.29);
  });

  it('o foguete de 1939 é mais curto e verde; o do jogo normal segue igual', () => {
    const fx = new Proxy({}, { get: () => () => undefined }) as unknown as Effects;
    const layer = new RocketLayer(
      fx,
      () => {},
      () => {},
      4,
      0,
    );
    const mesh = layer.group.children.find((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh)!;
    const fly = (slot: number, old: boolean) => {
      layer.salvo({
        attackerId: slot,
        count: 1,
        flight: 3,
        target: { x: 10, y: 0 },
        spread: 0,
        tube: (_i, pos, dir) => (pos.set(0, 1, 0), dir.set(1, 0, 0)),
        onLaunch: () => {},
        old,
      });
      layer.update(0.1);
      const m = new THREE.Matrix4();
      const c = new THREE.Color();
      mesh.getMatrixAt(slot, m);
      mesh.getColorAt(slot, c);
      return { long: new THREE.Vector3().setFromMatrixColumn(m, 1).length(), white: c.r === 1 && c.g === 1 && c.b === 1 };
    };
    const now = fly(0, false);
    expect(now.long).toBeCloseTo(1, 5);
    expect(now.white).toBe(true);
    const then = fly(1, true);
    expect(then.long).toBeLessThan(0.75);
    expect(then.white).toBe(false);
  });

  it('ergue a caixa para atirar e os foguetes saem para a frente e para cima', () => {
    setEpochArmies(['W2-USA']);
    const v = new UnitVisual(1, 'rocket_artillery', 0, true, 1);
    const cam = new THREE.PerspectiveCamera();
    const at = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (let i = 0; i < 60; i++) v.update(1 / 60, false, null, 1, false, cam);
    expect(v.podReady).toBe(false);
    for (let i = 0; i < 240; i++) v.update(1 / 60, false, 0, 1, false, cam, true);
    expect(v.podReady).toBe(true);
    v.group.updateMatrixWorld(true);
    v.tubeWorld(0, at, dir);
    expect(dir.x).toBeGreaterThan(0.8);
    expect(dir.y).toBeGreaterThan(0.4);
    expect(at.y).toBeGreaterThan(1.3);
    v.dispose();
  });
});
