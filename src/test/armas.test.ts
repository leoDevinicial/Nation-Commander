import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setModelDetail, type ModelDetail } from '../game/render/models/kit.ts';
import { RPG_Y, RPG_Z, weaponGeometry } from '../game/render/models/weapons.ts';

/** Redesenho das armas (13/12): forma das referências, material por superfície, boca no mesmo lugar e orçamento. */

const KINDS = ['hk416', 'bren2', 'launcher'] as const;
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;

function at<T>(d: ModelDetail, f: () => T): T {
  setModelDetail(d);
  try {
    return f();
  } finally {
    setModelDetail('standard');
  }
}

describe('armas da infantaria', () => {
  it('a boca fica onde as poses e o clarão do tiro esperam', () => {
    expect(weaponGeometry('hk416').muzzle).toEqual([0.514, -0.002, 0]);
    expect(weaponGeometry('bren2').muzzle).toEqual([0.472, 0, 0]);
    expect(weaponGeometry('launcher').muzzle).toEqual([0.605, RPG_Y, RPG_Z]);
  });

  it('a boca é a ponta da frente da arma', () => {
    for (const k of KINDS) {
      const { geo, muzzle } = weaponGeometry(k);
      geo.computeBoundingBox();
      expect(geo.boundingBox!.max.x).toBeCloseTo(muzzle[0], 3);
    }
  });

  it('material separado: metal fosco, polímero, empunhadura, borracha e ferragens', () => {
    for (const k of KINDS) {
      const s = weaponGeometry(k).geo.getAttribute('aSurf');
      const kinds = new Set<string>();
      for (let i = 0; i < s.count; i++) kinds.add(`${s.getX(i).toFixed(2)},${s.getY(i).toFixed(2)}`);
      // pelo menos 4 superfícies e um metal de verdade (desvio de metal positivo)
      expect(kinds.size, k).toBeGreaterThanOrEqual(4);
      expect(
        [...kinds].some((v) => Number(v.split(',')[1]) > 0.2),
        k,
      ).toBe(true);
    }
  });

  it('cabem no orçamento: padrão perto das antigas, Ultra e Ultra+ com o detalhe a mais', () => {
    const limit: Record<ModelDetail, number> = {
      standard: 560,
      ultra: 1200,
      cinematic: 1700,
    };
    for (const d of ['standard', 'ultra', 'cinematic'] as ModelDetail[])
      for (const k of KINDS)
        expect(
          at(d, () => tris(weaponGeometry(k).geo)),
          `${k} ${d}`,
        ).toBeLessThan(limit[d]);
  });

  it('o HK416 e a BREN 2 não são a mesma arma recolorida', () => {
    const hk = weaponGeometry('hk416').geo;
    const br = weaponGeometry('bren2').geo;
    hk.computeBoundingBox();
    br.computeBoundingBox();
    // a BREN 2 leva a mira holográfica e a lupa (mais alta); o HK416 é mais comprido, só com as miras rebatíveis
    expect(br.boundingBox!.max.y - hk.boundingBox!.max.y).toBeGreaterThan(0.01);
    expect(hk.boundingBox!.max.x - br.boundingBox!.max.x).toBeGreaterThan(0.03);
  });
});
