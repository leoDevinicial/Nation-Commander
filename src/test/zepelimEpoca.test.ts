import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AirView } from '../../shared/sim/snapshot.ts';
import { AIRSHIP_ALT, AIRSHIP_BIG, Airships } from '../game/render/Airships.ts';
import type { Effects } from '../game/render/Effects.ts';
import { AIRSHIP, airshipModel } from '../game/render/models/epochAirship.ts';
import { HANGAR_MOORS, SHED } from '../game/render/models/epochAirshipHangar.ts';
import { buildingModel } from '../game/render/models/buildingModels.ts';
import { EPOCH_STYLES } from '../game/render/models/europeHomes.ts';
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
  afterEach(() => vi.restoreAllMocks());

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

  it('pré-aquecimento: o casco opaco e o translúcido ficam prontos antes, sem entrar na frota', () => {
    const { a, run } = layer();
    const w = a.warmer(0);
    const passes = new Set<boolean>();
    w.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m?.customProgramCacheKey().includes('airship')) passes.add(m.forceSinglePass);
    });
    expect(passes).toEqual(new Set([true, false]));
    expect(a.count).toBe(0);
    // antes, a amostra sumia sozinha em 1,6 s
    run(3, () => [], []);
    expect(w.children.length).toBeGreaterThan(0);
  });

  it.each([0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 0.999])('balanço %f: espera dentro do hangar, sai pela boca, voa acima dos aviões, volta e o mesmo dirigível entra de ré, sem atravessar parede', (luck) => {
    vi.spyOn(Math, 'random').mockReturnValue(luck);
    const { a, run } = layer();
    run(1, () => [], craft('ready'));
    expect(a.count).toBe(1);
    expect(a.group.children[0]!.position.y).toBeLessThan(2.2);
    // amarrado, de motores parados: nenhum som
    expect(a.engines()).toHaveLength(0);
    let x = 0;
    const ship = a.group.children[0]!;
    const jumps: number[] = [];
    const last = new THREE.Vector3().copy(ship.position);
    const watch = () => {
      jumps.push(last.distanceTo(ship.position));
      last.copy(ship.position);
      // proa, meio e cauda: dentro do volume do galpão, só no corredor do meio e abaixo do teto
      ship.updateMatrixWorld();
      for (const k of [-4.6, -2.3, 0, 2.3, 4.6]) {
        const p = ship.localToWorld(new THREE.Vector3(k, 0, 0));
        if (Math.abs(p.x - SHED.x) > SHED.half + 0.3 || p.z < SHED.back - 0.3 || p.z > SHED.mouth || p.y > SHED.top + 0.8) continue;
        expect(Math.abs(p.x - SHED.x), `x em ${p.z.toFixed(1)}`).toBeLessThan(0.7);
        expect(p.y, `altura em ${p.z.toFixed(1)}`).toBeLessThan(3.6);
        expect(p.z).toBeGreaterThan(SHED.back + 0.2);
      }
    };
    run(14, () => [flight({ x: (x += 0.33) })], craft('mission'), watch);
    expect(a.of(7)).toBe(ship);
    expect(ship.position.y).toBeGreaterThan(AIRSHIP_ALT - 1.5);
    expect(a.engines()[0]!.power).toBe(1);
    // no céu é quase o tamanho cheio; no galpão, a medida da porta
    expect(ship.scale.x).toBeGreaterThan(AIRSHIP_BIG * 0.95);
    run(16, () => [flight({ state: 'returning', x: Math.max(0, (x -= 0.33)), vx: -3.3, heading: Math.PI })], craft('mission'), watch);
    run(45, () => [], craft('maintenance'), watch);
    expect(a.count).toBe(1);
    expect(a.group.children[0]).toBe(ship);
    const m = HANGAR_MOORS[0]!;
    expect(ship.position.y).toBeLessThan(m.alt + 0.4);
    expect(Math.hypot(ship.position.x - m.x, ship.position.z - m.z)).toBeLessThan(0.3);
    expect(ship.scale.x).toBe(1);
    // de proa para a boca
    expect(ship.localToWorld(new THREE.Vector3(4, 0, 0)).z).toBeGreaterThan(m.z + 3.8);
    // nunca salta nem corre
    expect(Math.max(...jumps)).toBeLessThan(0.45);
  });

  it('o segundo mora no mastro e não vai para o galpão quando o primeiro sai', () => {
    const { a, run } = layer();
    const two = (first: 'ready' | 'mission'): AirView['aircraft'] => [...craft(first), { id: 4, type: 'zeppelin', baseId: 50, state: 'ready', progress: 1, gen: 1 }];
    run(2, () => [], two('ready'));
    expect(a.count).toBe(2);
    const second = a.group.children.filter((c) => c instanceof THREE.Group)[1]!;
    const home = second.position.clone();
    expect(home.x).toBeCloseTo(HANGAR_MOORS[1]!.x, 0);
    let x = 0;
    run(12, () => [flight({ x: (x += 0.33) })], two('mission'));
    expect(second.position.distanceTo(home)).toBeLessThan(0.4);
  });

  it('hangar: cabe no terreno de 6×6, no orçamento, e o mesmo para todos os países', () => {
    const m = buildingModel('airship_hangar', 1, null, 'france', null, 1);
    for (const st of EPOCH_STYLES) expect(buildingModel('airship_hangar', 1, null, st, null, 1)).toBe(m);
    let n = 0;
    for (const l of [m.base, m.detail!, m.ground!])
      for (const g of [l.body, l.accent, l.glass]) {
        const p = g.getAttribute('position');
        if (!p) continue;
        n += tris(g);
        g.computeBoundingBox();
        const b = g.boundingBox!;
        expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z)).toBeLessThan(6.1);
        expect(b.max.y).toBeLessThan(5.4);
        // o vão da boca fica livre para o dirigível passar
        for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - SHED.mouth) < 1.2 && Math.abs(p.getX(i) - SHED.x) < 1.4) expect(p.getY(i) < 0.3 || p.getY(i) > 3.4).toBe(true);
      }
    expect(n).toBeLessThan(8300);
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
