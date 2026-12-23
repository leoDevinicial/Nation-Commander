import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { u35 } from '../game/render/models/epochSubmarine.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';
import { unitModel } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';

const cam = new THREE.PerspectiveCamera();
const tris = (l: ModelLayers) => [l.body, l.accent, l.glass].reduce((n, g) => n + (g.getAttribute('position')?.count ?? 0) / 3, 0);
const height = (l: ModelLayers) => {
  l.body.computeBoundingBox();
  return l.body.boundingBox!;
};

/** Um submarino que anda para +x a 3 u/s; devolve a altura do casco no fim. */
function sail(army: 'W1-DEU' | null, aim: number | null, seconds = 8, v?: UnitVisual): { v: UnitVisual; y: number } {
  setEpochArmies([army]);
  v ??= new UnitVisual(1, 'submarine', 0, true, 1);
  for (let t = 0; t < seconds; t += 0.05) {
    v.renderPos.x += 0.15;
    v.update(0.05, true, aim, 1, false, cam);
  }
  return { v, y: v.group.position.y };
}

describe('U-35 (Primeira Grande Guerra)', () => {
  afterEach(() => setEpochArmies([]));

  it('fica no orçamento, tem a cor da nação e é mais comprido do que alto', () => {
    const m = u35();
    expect(tris(m.hull)).toBeLessThan(6000);
    expect(m.hull.accent.getAttribute('position').count).toBeGreaterThan(0);
    const b = height(m.hull);
    expect(b.max.x - b.min.x).toBeGreaterThan(3.4);
    expect(b.max.x - b.min.x).toBeLessThan(4);
  });

  it('só aparece no modo: o jogo normal segue com o submarino de hoje', () => {
    setEpochArmies([null]);
    const today = tris(unitModel('submarine', 1, 0).hull);
    setEpochArmies(['W1-DEU']);
    expect(tris(unitModel('submarine', 1, 0).hull)).not.toBe(today);
  });

  it('viaja na superfície, mergulha com alvo na mira e volta à tona', () => {
    const cruise = sail('W1-DEU', null);
    const attack = sail('W1-DEU', 0, 8, cruise.v);
    expect(attack.y).toBeLessThan(cruise.y - 0.25);
    expect(sail('W1-DEU', null, 14, cruise.v).y).toBeGreaterThan(attack.y + 0.25);
    // o de hoje continua mergulhando para andar
    expect(sail(null, null).y).toBeLessThan(cruise.y - 0.25);
  });
});
