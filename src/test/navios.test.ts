import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setModelDetail } from '../game/render/models/kit.ts';
import {
  buildCargoShip,
  buildCarrier,
  buildFishingBoat,
  buildFrigateEra1,
  buildFrigateEra2,
  buildFrigateEra4,
  buildL402,
  buildMissileSubmarine,
  buildSubmarine,
  SSBN_FRONT_TUBE,
  type ShipModel,
} from '../game/render/models/naval.ts';
import { shipHull, stations, type Lines } from '../game/render/models/navalKit.ts';
import { PartBuilder } from '../game/render/models/kit.ts';
import { SHIP_PROFILES, ShipFloat } from '../game/render/water/ShipFloat.ts';
import type { WaterField } from '../game/render/water/WaterField.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';

const SHIPS: Record<string, () => ShipModel> = {
  fishing: buildFishingBoat,
  cargo: buildCargoShip,
  l402: buildL402,
  frigate1: buildFrigateEra1,
  frigate2: buildFrigateEra2,
  frigate4: buildFrigateEra4,
  sub: buildSubmarine,
  ssbn: buildMissileSubmarine,
  carrier: buildCarrier,
};

const tris = (m: ShipModel) =>
  [m.hull, m.turret].reduce((n, l) => n + (l ? [l.body, l.accent, l.glass].reduce((k, g) => k + (g.getAttribute('position')?.count ?? 0) / 3, 0) : 0), 0);
const size = (m: ShipModel) => {
  m.hull.body.computeBoundingBox();
  return m.hull.body.boundingBox!.clone();
};

describe('navios redesenhados (14/12)', () => {
  it('cabem no orçamento de triângulos no detalhe padrão e no Ultra+', () => {
    for (const [d, max] of [
      ['standard', 6200],
      ['cinematic', 9000],
    ] as const) {
      setModelDetail(d);
      for (const [k, b] of Object.entries(SHIPS)) expect(tris(b()), `${k} ${d}`).toBeLessThan(max);
    }
    setModelDetail('standard');
  });

  it('o corpo grava as superfícies (costado, convés, obras vivas, metal) para o material naval', () => {
    for (const [k, b] of Object.entries(SHIPS)) {
      const s = b().hull.body.getAttribute('aSurf');
      expect(s, k).toBeTruthy();
      const rough = new Set<number>();
      for (let i = 0; i < s.count; i++) rough.add(Math.round(s.getX(i) * 100));
      // pelo menos três superfícies diferentes em cada navio
      expect(rough.size, k).toBeGreaterThanOrEqual(3);
    }
  });

  it('assentam na linha d’água: casco abaixo de y = 0 e a obra morta acima', () => {
    for (const [k, b] of Object.entries(SHIPS)) {
      const box = size(b());
      expect(box.min.y, k).toBeLessThan(-0.15);
      expect(box.max.y, k).toBeGreaterThan(0.25);
    }
  });

  it('silhuetas distintas: nenhum par com as mesmas proporções, e o porta-aviões é o maior', () => {
    const dims = Object.entries(SHIPS).map(([k, b]) => {
      const s = size(b()).getSize(new THREE.Vector3());
      return { k, s };
    });
    for (let i = 0; i < dims.length; i++)
      for (let j = i + 1; j < dims.length; j++) {
        const a = dims[i]!.s;
        const c = dims[j]!.s;
        const same = Math.abs(a.x - c.x) / a.x < 0.02 && Math.abs(a.y - c.y) / a.y < 0.02 && Math.abs(a.z - c.z) / a.z < 0.02;
        expect(same, `${dims[i]!.k} × ${dims[j]!.k}`).toBe(false);
      }
    const cv = dims.find((d) => d.k === 'carrier')!.s;
    for (const d of dims) if (d.k !== 'carrier') expect(cv.x, d.k).toBeGreaterThan(d.s.x * 1.4);
  });

  it('casco em seções: a proa da fragata do Futuro Próximo é invertida e a da Guerra Fria é lançada', () => {
    const base: Lines = { L: 4.8, B: 1, D: 0.45, T: 0.22, bow: 0.36, bowFull: 1.8, flare: 1, rake: 0.3, sheerFwd: 0.15, stern: 0.1, transom: 0.8, flat: 0.5 };
    const raked = shipHull(new PartBuilder(), base, { topside: '#808080', deck: '#606060' });
    const inverted = shipHull(new PartBuilder(), { ...base, rake: -0.24 }, { topside: '#808080', deck: '#606060' });
    expect(raked.bowX).toBeGreaterThan(base.L / 2 + 0.2);
    expect(inverted.bowX).toBeLessThan(base.L / 2 - 0.15);
    // tosamento: o convés sobe na proa; alargamento: o convés fica mais largo que a linha d'água perto da proa
    expect(raked.deckY(2.2)).toBeGreaterThan(raked.deckY(0) + 0.05);
    const st = stations(base).find((s) => s.x > 1.6 && s.x < 2.1)!;
    expect(st.wd).toBeGreaterThan(st.w);
  });

  it('a tampa do tubo do Lançador (UnitVisual) fica sobre a corcova do modelo', () => {
    const box = size(buildMissileSubmarine());
    expect(box.max.x).toBeGreaterThan(SSBN_FRONT_TUBE.x);
    const v = new UnitVisual(1, 'missile_submarine', 0, true);
    v.setTubeOpen(true);
    const hole = v.group.getObjectByName('tube-hole')!;
    expect(Math.abs(hole.position.y - SSBN_FRONT_TUBE.top)).toBeLessThan(0.02);
    v.dispose();
  });

  it('todo navio tem as luzes de navegação: encarnada a bombordo, verde a boreste', () => {
    for (const [k, b] of Object.entries(SHIPS)) {
      const l = b().navLights ?? [];
      expect(l.length, k).toBe(4);
      const red = l.find((n) => n.color === '#ff3b2f')!;
      const green = l.find((n) => n.color === '#3dff7a')!;
      expect(red.at[2], k).toBeLessThan(green.at[2]);
    }
  });
});

/** Mar de mentira: ondas cruzadas, curtas o bastante para o barco sentir e o porta-aviões filtrar. */
function fakeSea(): WaterField {
  let t = 0;
  return {
    get time() {
      return t;
    },
    set time(v: number) {
      t = v;
    },
    height: (x: number, z: number) => 0.06 * Math.sin(x * 2.1 + t * 2.3) + 0.05 * Math.sin(z * 2.7 - t * 1.9),
    fx: null,
    debugProbes: null,
  } as unknown as WaterField;
}

describe('movimento por classe (14/12)', () => {
  it('barco balança mais que navio, e navio mais que porta-aviões, no mesmo mar e casco', () => {
    const amp = (cls: 'boat' | 'ship' | 'carrier') => {
      const f = fakeSea();
      const fl = new ShipFloat({ length: 3, beam: 0.9 }, false, f, cls);
      let m = 0;
      for (let i = 0; i < 900; i++) {
        (f as unknown as { time: number }).time += 1 / 60;
        const p = fl.update(1 / 60, 10, 10, 0.4);
        if (i > 120) m = Math.max(m, Math.abs(p.roll), Math.abs(p.pitch));
      }
      return m;
    };
    const boat = amp('boat');
    const ship = amp('ship');
    const carrier = amp('carrier');
    expect(boat).toBeGreaterThan(ship);
    expect(ship).toBeGreaterThan(carrier * 1.2);
  });

  it('mergulho em curva suave: começa devagar, acelera no meio e assenta sem tranco', () => {
    const f = fakeSea();
    f.fx = { diving: () => {}, surfacing: () => {}, bubbles: () => {}, stamp: () => {} } as unknown as WaterField['fx'];
    const fl = new ShipFloat({ length: 3.8, beam: 0.6 }, true, f);
    const depths: number[] = [];
    let x = 10;
    for (let i = 0; i < 60 * 6; i++) {
      x += 2.5 / 60;
      depths.push(fl.update(1 / 60, x, 10, 0).depth);
    }
    const start = depths.findIndex((d) => d > 0);
    const rate = (i: number) => depths[i + 1]! - depths[i]!;
    // logo depois de começar, desce bem mais devagar que no meio
    expect(rate(start + 3)).toBeLessThan(rate(start + 84) * 0.25);
    expect(depths.at(-1)).toBe(1);
  });

  it('guinada com inércia: o rumo desenhado segue o da simulação, mais rápido no barco que no porta-aviões', () => {
    const cam = new THREE.PerspectiveCamera();
    const lag = (type: 'fishing_boat' | 'aircraft_carrier') => {
      const v = new UnitVisual(1, type, 0, true);
      v.facing = 0;
      v.update(1 / 60, false, null, 1, false, cam);
      v.facing = 1;
      for (let i = 0; i < 15; i++) v.update(1 / 60, true, null, 1, false, cam);
      const after = v.drawnFacing;
      for (let i = 0; i < 400; i++) v.update(1 / 60, true, null, 1, false, cam);
      const settled = v.drawnFacing;
      v.dispose();
      return { after, settled };
    };
    const boat = lag('fishing_boat');
    const cv = lag('aircraft_carrier');
    expect(boat.after).toBeGreaterThan(cv.after);
    expect(cv.after).toBeLessThan(0.5);
    expect(boat.settled).toBeCloseTo(1, 2);
    expect(cv.settled).toBeCloseTo(1, 2);
    expect(SHIP_PROFILES.carrier.yawTime).toBeGreaterThan(SHIP_PROFILES.boat.yawTime);
  });
});
