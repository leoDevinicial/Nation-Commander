import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { AirView } from '../../shared/sim/snapshot.ts';
import { AIRSHIP_ALT, Airships } from '../game/render/Airships.ts';
import type { Effects } from '../game/render/Effects.ts';
import { AIRSHIP, airshipModel } from '../game/render/models/epochAirship.ts';
import { airframe } from '../game/render/models/military.ts';
import { minasGeraes } from '../game/render/models/epochBattleship.ts';

vi.mock('../game/render/textures.ts', async (importOriginal) => {
  const { Texture } = await import('three');
  return { ...(await importOriginal<typeof import('../game/render/textures.ts')>()), softShadowTexture: () => new Texture() };
});

const len = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!.max.x - g.boundingBox!.min.x;
};
const tris = (g: THREE.BufferGeometry) => (g.getAttribute('position')?.count ?? 0) / 3;

type Flight = AirView['flights'][number];
const flight = (o: Partial<Flight> = {}): Flight => ({ id: 7, owner: 0, kind: 'strike', state: 'outbound', x: 0, y: 0, heading: 0, count: 1, gen: 1, plane: 'zeppelin', vx: 3.3, vy: 0, bx: 0, by: 0, hull: 1, ...o });
const craft = (state: 'ready' | 'mission' | 'maintenance'): AirView['aircraft'] => [{ id: 3, type: 'zeppelin', baseId: 50, state, progress: 1, gen: 1 }];

function layer() {
  const bursts: string[] = [];
  const none = { emit: () => undefined };
  const fx = { fire: none, smokeField: none, flash: () => undefined, burst: (_: unknown, n: string) => bursts.push(n) } as unknown as Effects;
  const a = new Airships(fx, 0, (id) => (id === 50 ? { x: 0, y: 0 } : null), () => 0);
  let T = 0;
  const run = (secs: number, flights: () => Flight[], list: AirView['aircraft'], each?: () => void) => {
    for (let i = 0; i < secs * 20; i++) {
      T += 0.05;
      if (i % 2 === 0) a.update(flights(), list, T);
      a.frame(0.05, T);
      each?.();
    }
  };
  return { a, run, bursts };
}

describe('zepelim no mapa', () => {
  it('é a maior coisa que se move: maior que o Minas Geraes, várias vezes o Snipe, dentro do orçamento', () => {
    const m = airshipModel();
    const L = len(m.hull.body);
    expect(L).toBeGreaterThan(len(minasGeraes().hull.body) * 1.15);
    expect(L).toBeGreaterThan(len(airframe('snipe').layers.body) * 5);
    expect(L).toBeLessThan(AIRSHIP.length + 0.3);
    const n = [m.hull, m.rudder, m.elevator, ...m.props.map(() => m.prop)].reduce((s, l) => s + tris(l.body) + tris(l.accent) + tris(l.glass), 0);
    expect(n).toBeLessThan(6000);
    expect(tris(m.hull.accent)).toBeGreaterThan(0);
    expect(m.props).toHaveLength(4);
  });

  it('espera amarrado sobre a base, sobe, voa acima dos aviões, volta e o mesmo dirigível amarra de novo', () => {
    const { a, run } = layer();
    run(1, () => [], craft('ready'));
    expect(a.count).toBe(1);
    expect(a.group.children[0]!.position.y).toBeLessThan(7);
    // amarrado, de motores parados: nenhum som
    expect(a.engines()).toHaveLength(0);
    let x = 0;
    const ship = a.group.children[0]!;
    const jumps: number[] = [];
    const last = new THREE.Vector3().copy(ship.position);
    const watch = () => {
      jumps.push(last.distanceTo(ship.position));
      last.copy(ship.position);
    };
    run(14, () => [flight({ x: (x += 0.33) })], craft('mission'), watch);
    expect(a.of(7)).toBe(ship);
    expect(ship.position.y).toBeGreaterThan(AIRSHIP_ALT - 1.5);
    expect(a.engines()[0]!.power).toBe(1);
    run(16, () => [flight({ state: 'returning', x: Math.max(0, (x -= 0.33)), vx: -3.3, heading: Math.PI })], craft('mission'), watch);
    run(30, () => [], craft('maintenance'), watch);
    expect(a.count).toBe(1);
    expect(a.group.children[0]).toBe(ship);
    expect(ship.position.y).toBeLessThan(7);
    expect(Math.hypot(ship.position.x, ship.position.z)).toBeLessThan(5);
    // nunca salta nem corre
    expect(Math.max(...jumps)).toBeLessThan(0.45);
  });

  it('fica translúcido só quando tapa o que o jogador comanda', () => {
    const { a, run } = layer();
    const op = () => ((a.group.children[0]!.children[0]!.children[0] as THREE.Mesh).material as THREE.Material).opacity;
    const cam = new THREE.Vector3(0, 40, 30);
    const still = () => [flight({ x: 40, y: 0, vx: 0, bx: undefined, by: undefined })];
    a.setFocus(new THREE.Vector3(40, 40, 30), [{ x: 40, z: -17 }]);
    run(3, still, []);
    expect(op()).toBeLessThan(0.4);
    a.setFocus(cam, [{ x: -20, z: 10 }]);
    run(3, still, []);
    expect(op()).toBeGreaterThan(0.95);
  });

  it('abatido, cai em chamas até o chão, fica o esqueleto e some depois', () => {
    const { a, run, bursts } = layer();
    run(2, () => [flight({ x: 30, bx: undefined, by: undefined })], []);
    const at = a.shotDown({ x: 30, y: 0 }, 0)!;
    expect(at.y).toBeGreaterThan(AIRSHIP_ALT - 3);
    expect(a.shotDown({ x: 30, y: 0 }, 0)).toBeNull();
    const ship = a.group.children[0]!;
    expect(a.engines()).toHaveLength(0);
    run(8, () => [], []);
    expect(bursts.length).toBeGreaterThan(0);
    expect(ship.position.y).toBeLessThan(3);
    expect(ship.children[1]!.visible).toBe(true);
    run(10, () => [], []);
    expect(a.count).toBe(0);
  });

  it('inimigo que some na névoa desaparece aos poucos, sem cair', () => {
    const { a, run, bursts } = layer();
    run(2, () => [flight({ owner: 1, x: 30, bx: undefined, by: undefined })], []);
    run(3, () => [], []);
    expect(a.count).toBe(0);
    expect(bursts).toHaveLength(0);
  });
});
