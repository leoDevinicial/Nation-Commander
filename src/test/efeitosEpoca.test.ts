import * as THREE from 'three';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { blastShakeAmount, epochShakeAmount } from '../game/render/CameraController.ts';
import { CraterField } from '../game/render/CraterField.ts';
import { Effects } from '../game/render/Effects.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels } from '../game/render/models/unitModels.ts';
import { EPOCH_LAYERS, EPOCH_SWAP } from '../game/render/vfx/epochBlast.ts';
import { EXPLOSIONS } from '../game/render/vfx/explosions.ts';

// as texturas dos clarões são pintadas num canvas: aqui basta um de mentira
beforeAll(() => {
  const paint: unknown = new Proxy(() => paint, { get: (_t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 512 * 512) : k === Symbol.toPrimitive ? () => 0 : paint), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => paint }) });
});
afterAll(() => vi.unstubAllGlobals());

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});
const at = (x = 0, z = 0) => new THREE.Vector3(x, 0, z);
/** Partículas vivas ou marcadas para nascer. */
const load = (fx: Effects) => fx.smokeField.capacity - fx.smokeField.free;

describe('explosões da Grande Guerra', () => {
  it('toda troca leva a um preset que existe e tem camadas próprias', () => {
    for (const [from, to] of Object.entries(EPOCH_SWAP)) {
      expect(EXPLOSIONS[from as keyof typeof EXPLOSIONS], from).toBeDefined();
      expect(EXPLOSIONS[to], to).toBeDefined();
      expect(EPOCH_LAYERS[to], to).toBeDefined();
    }
  });

  it('no jogo normal nada muda: sem camadas, sem cratera e sem o exagero da câmera alta', () => {
    const run = (epoch: boolean) => {
      const fx = new Effects(new THREE.Scene(), 300, 0, 'cinematic');
      fx.epoch = epoch;
      fx.craters = new CraterField(8, () => 0, { x: 1, z: 0 });
      fx.burst(at(), 'big');
      const r = [load(fx), fx.craters.count];
      fx.dispose();
      return r;
    };
    const normal = run(false);
    const war = run(true);
    expect(normal[1]).toBe(0);
    expect(war[1]).toBe(1);
    expect(war[0]!).toBeGreaterThan(normal[0]! * 2);
    // ~2 s sozinho; com a máquina cheia, mais que o prazo padrão de 5 s
  }, 20_000);

  it('bombardeio longo: as explosões rareiam sozinhas e nunca passam da capacidade', () => {
    const fx = new Effects(new THREE.Scene(), 300, 0, 'cinematic');
    fx.epoch = true;
    fx.burst(at(), 'shell_big');
    const first = load(fx);
    for (let i = 0; i < 40; i++) fx.burst(at(i, i % 5), 'shell_big');
    const before = load(fx);
    fx.burst(at(3, 3), 'shell_big');
    expect(before).toBeLessThanOrEqual(fx.smokeField.capacity);
    expect(load(fx) - before).toBeLessThan(first * 0.6);
    fx.dispose();
  });

  it('encouraçado: as explosões vêm em sequência, com o paiol no meio', () => {
    const fx = new Effects(new THREE.Scene(), 300, 0, 'cinematic');
    fx.epoch = true;
    let n = 0;
    fx.onExplosion = () => n++;
    fx.shipBlast(at(), 0, 7, true);
    expect(n).toBe(1);
    for (let i = 0; i < 60; i++) fx.update(1 / 30);
    expect(n).toBe(4);
    for (let i = 0; i < 90; i++) fx.update(1 / 30);
    expect(n).toBe(6);
    fx.dispose();
  });
});

describe('crateras', () => {
  it('tiro no mesmo buraco não empilha; sem vaga, a mais antiga cede a dela', () => {
    const f = new CraterField(4, () => 0, { x: 1, z: 0 });
    f.add(0, 0, 2, 100);
    f.add(0.5, 0, 1, 100);
    expect(f.count).toBe(1);
    // maior por cima: ocupa a mesma vaga
    f.add(0.5, 0, 3, 100);
    expect(f.count).toBe(1);
    for (let i = 1; i < 9; i++) f.add(i * 10, 0, 1, 100);
    expect(f.count).toBe(4);
    f.dispose();
  });
});

describe('a explosão sentida em volta', () => {
  it('o tranco chega à câmera alta, mais fraco com a distância, e some longe', () => {
    expect(epochShakeAmount(50, true)).toBeGreaterThan(blastShakeAmount(50, true));
    expect(epochShakeAmount(50, true)).toBeLessThan(epochShakeAmount(20, true));
    expect(epochShakeAmount(130, true)).toBe(0);
    expect(epochShakeAmount(5, false)).toBeGreaterThan(0);
  });

  it('a esquadra se encolhe e volta; quem morre no estouro é jogado para longe dele e acaba no chão', () => {
    setEpochArmies(['W1-GBR', 'W1-DEU']);
    const cam = new THREE.PerspectiveCamera();
    const live = new UnitVisual(1, 'infantry', 0, false, 1);
    const step = (v: UnitVisual, s: number) => {
      for (let i = 0; i < s * 60; i++) v.update(1 / 60, false, null, 1, false, cam);
    };
    const hips = (v: UnitVisual) => (v as unknown as { squad: { men: { hipY?: number }[] } }).squad.men.length;
    expect(hips(live)).toBeGreaterThan(0);
    step(live, 1);
    live.flinch(1, 0, 1);
    step(live, 3);
    expect(live.dying).toBe(false);

    const dead = new UnitVisual(2, 'infantry', 0, false, 1);
    step(dead, 0.5);
    dead.flinch(1, 0, 1);
    dead.beginDeath();
    const falls = (dead as unknown as { falls: { toss?: { x: number; h: number } }[] }).falls;
    expect(falls.every((f) => f.toss && f.toss.h > 0 && f.toss.h < 0.9)).toBe(true);
    expect(falls.reduce((a, f) => a + f.toss!.x, 0)).toBeGreaterThan(0);
    // sem explosão por perto, cai como antes
    const shot = new UnitVisual(3, 'infantry', 0, false, 1);
    step(shot, 0.2);
    shot.beginDeath();
    expect((shot as unknown as { falls: { toss?: object }[] }).falls.some((f) => f.toss)).toBe(false);
    for (const v of [live, dead, shot]) v.dispose();
  });
});
