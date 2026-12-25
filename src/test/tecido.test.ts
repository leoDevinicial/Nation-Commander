import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitType } from '../../shared/sim/config.ts';
import { DrapeData, FABRICS, SLACK, SoldierDrape, type Fabric } from '../game/render/drape.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels, unitModel } from '../game/render/models/unitModels.ts';
import { SquadBatch } from '../game/render/SquadBatch.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';

const DT = 1 / 60;
const ground = new THREE.Matrix4();
const part = new THREE.Matrix4();

/** Anda para a frente a 1,3 por `go` s e para de uma vez; devolve o atraso do pano (x, z da peça) a cada quadro. */
function walkAndStop(f: Fabric, go = 1, rest = 2) {
  const d = new SoldierDrape(f);
  const out = new DrapeData(1);
  const lag: number[] = [];
  let x = 0;
  for (let t = 0; t < go + rest; t += DT) {
    if (t < go) x += 1.3 * DT;
    ground.makeTranslation(x, 0, 0);
    d.hang(0, ground, part.identity(), [0, 0.5, 0], 0, DT, out, 0);
    lag.push(out.lag[0]!);
  }
  const stop = Math.ceil(go / DT);
  return { walking: lag.slice(0, stop), after: lag.slice(stop) };
}
/** Quadros até o pano ficar quieto depois de parar. */
const settle = (l: number[]) => l.reduce((last, v, i) => (Math.abs(v) > 0.0006 ? i : last), 0);

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('caimento dos trajes de pano', () => {
  it('fica para trás ao sair, passa à frente ao parar e só depois assenta', () => {
    for (const f of [FABRICS.canvas, FABRICS.cotton, FABRICS.wool]) {
      const { walking, after } = walkAndStop(f);
      expect(Math.min(...walking)).toBeLessThan(-0.004);
      expect(Math.max(...after)).toBeGreaterThan(0.001);
      expect(settle(after)).toBeGreaterThan(5);
      expect(Math.abs(after.at(-1)!)).toBeLessThan(0.0006);
      for (const v of [...walking, ...after]) expect(Math.abs(v)).toBeLessThanOrEqual(f.reach + 1e-6);
    }
  });

  it('cada material se comporta do seu jeito', () => {
    const [canvas, cotton, wool] = [FABRICS.canvas, FABRICS.cotton, FABRICS.wool].map((f) => walkAndStop(f).after) as [number[], number[], number[]];
    // a lona armada assenta primeiro; o algodão passa mais longe do lugar; a lã quase não volta para trás
    expect(settle(canvas)).toBeLessThan(settle(cotton));
    expect(settle(canvas)).toBeLessThan(settle(wool));
    expect(Math.max(...cotton)).toBeGreaterThan(Math.max(...canvas));
    const back = (l: number[]) => -Math.min(...l.slice(l.indexOf(Math.max(...l))));
    expect(back(cotton)).toBeGreaterThan(back(wool) * 2);
  });

  it('a coxa que sobe leva a frente da saia; ao descer, o pano cai no tempo dele e nunca entra na perna', () => {
    const d = new SoldierDrape(FABRICS.cotton);
    const out = new DrapeData(1);
    const run = (r: number, l: number, secs: number) => {
      for (let t = 0; t < secs; t += DT) {
        d.skirt([r, l], 0, 0, DT, out, 0);
        for (const [i, th] of [r, l].entries()) {
          expect(out.sway[i]!).toBeGreaterThanOrEqual(th - SLACK.front - 1e-5);
          expect(out.sway[2 + i]!).toBeLessThanOrEqual(th + SLACK.back + 1e-5);
        }
      }
    };
    run(0, 0, 1);
    const still = out.sway[1]!;
    run(0, 1, 0.5);
    expect(out.sway[1]!).toBeGreaterThan(0.7);
    // o outro lado do pano vem um pouco junto
    expect(out.sway[0]!).toBeGreaterThan(still + 0.05);
    // coxa na horizontal: o pano deita nela
    run(0, Math.PI / 2, 0.5);
    expect(out.sway[1]!).toBeGreaterThan(Math.PI / 2 - 0.02);
    d.skirt([0, 0], 0, 0, DT, out, 0);
    expect(out.sway[1]!).toBeGreaterThan(0.5);
    run(0, 0, 3);
    expect(out.sway[1]!).toBeCloseTo(still, 2);
  });

  it('aguenta quadro lento e salto sem estourar', () => {
    for (const f of Object.values(FABRICS))
      for (const dt of [1 / 144, 1 / 10, 0.5]) {
        const d = new SoldierDrape(f);
        const out = new DrapeData(1);
        for (let i = 0; i < 200; i++) {
          ground.makeRotationY(i * 0.7).setPosition(i % 50 === 49 ? 80 : i * 1.3 * dt, 0, 0);
          d.hang(0, ground, part.identity(), [0.1, 0.5, 0], 1, dt, out, 0);
          d.skirt([Math.sin(i), -Math.sin(i)], 0.3, i % 2 ? 9 : -9, dt, out, 0);
          expect([...out.lag, ...out.sway].every(Number.isFinite)).toBe(true);
          expect(Math.hypot(out.lag[0]!, out.lag[1]!, out.lag[2]!)).toBeLessThanOrEqual(f.reach + f.sag + 1e-6);
          for (const a of out.sway) expect(Math.abs(a)).toBeLessThan(2.2);
        }
      }
  });

  it('só os trajes dos atiradores da Grande Guerra têm costura de pano, em todas as peças e com medidas válidas', () => {
    setEpochArmies(['W1-FRA', 'W2-DEU', 'BRA']);
    const cloths = (t: UnitType, o: number) => {
      const m = unitModel(t, 1, o).motion.soldiers!;
      return [...m.parts.flatMap((p) => [p.body, p.accent]), ...m.legs.flatMap((l) => [l.thigh, l.shin])].filter((g) => g.getAttribute('aCloth'));
    };
    for (const o of [0, 1]) {
      const list = cloths('sniper', o);
      expect(list.length).toBeGreaterThan(8);
      let skirt = 0;
      for (const g of list) {
        const a = g.getAttribute('aCloth');
        expect(a.count).toBe(g.getAttribute('position').count);
        expect((a.array as Float32Array).every(Number.isFinite)).toBe(true);
        for (let i = 0; i < a.count; i++) if (a.getZ(i) > 0.9) skirt++;
      }
      // saia só na túnica de 1939; o macacão de 1914 não tem
      expect(skirt > 0).toBe(o === 1);
    }
    expect(cloths('sniper', 2)).toHaveLength(0);
    for (const o of [0, 1, 2]) expect(cloths('infantry', o)).toHaveLength(0);
  });

  it('na tropa, o movimento chega ao lote e o jogo normal segue sem nada disso', () => {
    setEpochArmies(['W1-FRA', 'W2-DEU', 'BRA']);
    const cam = new THREE.PerspectiveCamera();
    const rows = (o: number) => {
      const u = new UnitVisual(1, 'sniper', o, true, 1);
      const batch = new SquadBatch();
      for (let i = 0; i < 40; i++) {
        u.renderPos.set(i * 1.3 * DT, 0);
        u.update(DT, true, null, 1, false, cam);
      }
      batch.begin();
      batch.add(u.toBatch()!);
      batch.end();
      const r = batch.group.children.map((c) => (c as THREE.Mesh).geometry).filter((g) => g.getAttribute('aLag'));
      const moved = r.filter((g) => (g.getAttribute('aLag').array as Float32Array).some((v) => Math.abs(v) > 1e-4)).length;
      u.dispose();
      return { r: r.length, moved };
    };
    for (const o of [0, 1]) {
      const { r, moved } = rows(o);
      expect(r).toBeGreaterThan(5);
      expect(moved).toBe(r);
    }
    expect(rows(2).r).toBe(0);
  });
});
