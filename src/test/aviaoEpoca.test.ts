import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AirLayer } from '../game/render/AirLayer.ts';
import { AirRig, NEUTRAL } from '../game/render/airRig.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { setModelDetail } from '../game/render/models/kit.ts';
import { airframe } from '../game/render/models/military.ts';

const tris = (g: THREE.BufferGeometry) => (g.getAttribute('position') ? (g.index ? g.index.count : g.getAttribute('position').count) / 3 : 0);
const box = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);

describe('Caça da Primeira Guerra (Sopwith Snipe, 23/12)', () => {
  setModelDetail('standard');
  const af = airframe('snipe');

  it('cabe no orçamento de triângulos e leva a cor da nação', () => {
    let n = 0;
    for (const l of [af.fixed, ...af.parts.map((p) => p.layers), ...af.legs.map((p) => p.layers)]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    expect(n).toBeGreaterThan(2500);
    expect(n).toBeLessThan(6500);
    expect(tris(af.layers.accent)).toBeGreaterThan(0);
  });

  it('é um biplano: duas asas, uma acima da outra, com vão livre entre elas na altura do montante', () => {
    const p = af.fixed.body.getAttribute('position');
    const ys: number[] = [];
    for (let i = 0; i < p.count; i++) if (Math.abs(Math.abs(p.getZ(i)) - 0.87 * af.scale) < 0.02) ys.push(p.getY(i));
    expect(Math.min(...ys)).toBeLessThan(0);
    expect(Math.max(...ys)).toBeGreaterThan(0.3);
    expect(ys.some((y) => y > 0.02 && y < 0.3)).toBe(false);
  });

  it('trem fixo, ailerons nas quatro asas, hélice que gira; o arame não entra na malha de longe', () => {
    expect(af.legs).toHaveLength(1);
    expect(af.legs[0]!.travel).toBe(0);
    const roles = af.parts.map((q) => q.role);
    expect(roles.filter((r) => r === 'ailL' || r === 'ailR')).toHaveLength(4);
    for (const r of ['stabL', 'stabR', 'rudder', 'prop', 'wire'] as const) expect(roles).toContain(r);
    const all = tris(af.fixed.body) + af.parts.filter((q) => q.role !== 'wire').reduce((s, q) => s + tris(q.layers.body), 0);
    expect(tris(af.layers.body)).toBe(all);
    const rig = new AirRig(af, () => new THREE.Group());
    rig.pose({ ...NEUTRAL, gear: 0, spin: 40 }, 0.02);
    // trem recolhido não some: é fixo
    expect(rig.group.children.at(-1)!.visible).toBe(true);
  });

  it('parado, encosta as rodas e o patim no mesmo chão', () => {
    const t = af.anchors.tail!;
    expect(t.pitch).toBeGreaterThan(0.15);
    expect(t.pitch).toBeLessThan(0.36);
    const h = t.r - t.axle[0] * Math.sin(t.pitch) - t.axle[1] * Math.cos(t.pitch);
    const low = (g: THREE.BufferGeometry) => {
      const b = g.clone().rotateZ(t.pitch).translate(0, h, 0);
      return box(b).min.y;
    };
    expect(Math.abs(low(af.gear.body))).toBeLessThan(0.02);
    expect(Math.abs(low(af.fixed.body))).toBeLessThan(0.03);
  });

  it('só voa na Grande Guerra (em 1939 também, até ter o próprio): no jogo normal o caça segue o jato', () => {
    const layer = Object.create(AirLayer.prototype) as AirLayer;
    layer.eras = [];
    setEpochArmies(['W1-GBR', 'W2-GBR', null]);
    expect(layer.vintage(0)).toBe(true);
    expect(layer.vintage(1)).toBe(true);
    expect(layer.vintage(2)).toBe(false);
    layer.eras = [2];
    expect(layer.vintage(0)).toBe(true);
    setEpochArmies([]);
    layer.eras = [];
    expect(layer.vintage(0)).toBe(false);
  });
});

describe('Bombardeiro da Primeira Guerra (Handley Page V/1500, 23/12)', () => {
  setModelDetail('standard');
  const af = airframe('handley');

  it('cabe no orçamento de triângulos e leva a cor da nação', () => {
    let n = 0;
    for (const l of [af.fixed, ...af.parts.map((p) => p.layers), ...af.legs.map((p) => p.layers)]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    expect(n).toBeGreaterThan(4000);
    expect(n).toBeLessThan(6700);
    expect(tris(af.layers.accent)).toBeGreaterThan(0);
  });

  it('quatro hélices em duas naceles: as de trás giram ao contrário das da frente, e nenhuma raspa na fuselagem', () => {
    const props = af.parts.filter((p) => p.role === 'prop');
    expect(props).toHaveLength(4);
    for (const p of props) {
      expect(Math.sign(p.axis[0])).toBe(Math.sign(p.pivot[0]));
      const b = box(p.layers.body);
      expect(Math.abs(p.pivot[2]) - Math.max(b.max.y, -b.min.y, b.max.z, -b.min.z)).toBeGreaterThan(0.11 * af.scale);
    }
  });

  it('quatro lemes, trem fixo nivelado (sem patim no chão) e maior que o caça', () => {
    expect(af.parts.filter((p) => p.role === 'rudder')).toHaveLength(4);
    expect(af.legs).toHaveLength(1);
    expect(af.legs[0]!.travel).toBe(0);
    expect(af.anchors.tail).toBeUndefined();
    expect(Math.abs(box(af.gear.body).min.y + af.anchors.gearDrop)).toBeLessThan(0.01);
    expect(box(af.fixed.body).min.y).toBeGreaterThan(-af.anchors.gearDrop + 0.1);
    expect(af.anchors.tipZ).toBeGreaterThan(airframe('snipe').anchors.tipZ * 2);
  });
});

describe('Reconhecimento da Primeira Guerra (R.E.8, 23/12)', () => {
  setModelDetail('standard');
  const af = airframe('re8');

  it('cabe no orçamento de triângulos, leva a cor da nação e é maior que o Snipe', () => {
    let n = 0;
    for (const l of [af.fixed, ...af.parts.map((p) => p.layers), ...af.legs.map((p) => p.layers)]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    expect(n).toBeGreaterThan(4000);
    expect(n).toBeLessThan(6700);
    expect(tris(af.layers.accent)).toBeGreaterThan(0);
    expect(af.anchors.tipZ / airframe('snipe').anchors.tipZ).toBeCloseTo(1.78 / 1.3, 2);
  });

  it('a asa de cima passa bem da de baixo e os escapamentos sobem acima dela, à frente', () => {
    const p = af.fixed.body.getAttribute('position');
    let low = 0;
    let stack = 0;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i) / af.scale, p.getY(i) / af.scale, Math.abs(p.getZ(i)) / af.scale];
      if (y < 0) low = Math.max(low, z);
      if (z < 0.15 && x > 0.37) stack = Math.max(stack, y);
    }
    expect(low).toBeLessThan(1.45);
    expect(af.anchors.tipZ / af.scale - low).toBeGreaterThan(0.3);
    expect(stack).toBeGreaterThan(0.5);
  });

  it('hélice livre do chão, trem fixo e o patim no mesmo chão das rodas', () => {
    const t = af.anchors.tail!;
    const h = t.r - t.axle[0] * Math.sin(t.pitch) - t.axle[1] * Math.cos(t.pitch);
    const low = (g: THREE.BufferGeometry) => box(g.clone().rotateZ(t.pitch).translate(0, h, 0)).min.y;
    expect(Math.abs(low(af.gear.body))).toBeLessThan(0.02);
    expect(Math.abs(low(af.fixed.body))).toBeLessThan(0.03);
    expect(low(af.parts.find((q) => q.role === 'prop')!.layers.body)).toBeGreaterThan(0.1);
    expect(af.legs[0]!.travel).toBe(0);
  });
});

describe('Bombardeiro da Segunda Guerra (B-17, 25/12)', () => {
  setModelDetail('standard');
  const af = airframe('b17');

  it('cabe no orçamento de triângulos e leva a cor da nação', () => {
    let n = 0;
    for (const l of [af.fixed, ...af.parts.map((p) => p.layers), ...af.legs.map((p) => p.layers)]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    expect(n).toBeGreaterThan(4000);
    expect(n).toBeLessThan(6500);
    expect(tris(af.layers.accent)).toBeGreaterThan(0);
  });

  it('nas proporções do desenho: 31,6 m de envergadura para ~22,7 m de comprimento', () => {
    const b = box(af.layers.body).union(box(af.layers.glass));
    const span = af.anchors.tipZ * 2;
    // as metralhadoras do queixo e da cauda passam um pouco do casco
    expect(span / (b.max.x - b.min.x)).toBeGreaterThan(1.28);
    expect(span / (b.max.x - b.min.x)).toBeLessThan(1.42);
  });

  it('quatro hélices que não se tocam nem raspam na fuselagem ou no chão', () => {
    const props = af.parts.filter((p) => p.role === 'prop');
    expect(props).toHaveLength(4);
    const r = 0.174 * af.scale;
    const zs = props.map((p) => p.pivot[2]).sort((a, b) => a - b);
    expect(zs[1]! - zs[0]!).toBeGreaterThan(r * 2);
    expect(zs[2]! - r).toBeGreaterThan(0.115 * af.scale);
    const t = af.anchors.tail!;
    for (const p of props) expect(p.pivot[1] - r + af.anchors.gearDrop).toBeGreaterThan(0.05 * af.scale);
    expect(t.pitch).toBeGreaterThan(0.08);
    expect(t.pitch).toBeLessThan(0.2);
  });

  it('o trem recolhe (rodas e bequilha no mesmo chão) e as duas portas de bombas abrem', () => {
    expect(af.legs).toHaveLength(3);
    for (const l of af.legs) expect(Math.abs(l.travel)).toBeGreaterThan(1);
    const t = af.anchors.tail!;
    const h = t.r - t.axle[0] * Math.sin(t.pitch) - t.axle[1] * Math.cos(t.pitch);
    expect(Math.abs(box(af.gear.body.clone().rotateZ(t.pitch).translate(0, h, 0)).min.y)).toBeLessThan(0.03);
    expect(box(af.fixed.body.clone().rotateZ(t.pitch).translate(0, h, 0)).min.y).toBeGreaterThan(0.02);
    const roles = af.parts.map((p) => p.role);
    expect(roles).toContain('bayL');
    expect(roles).toContain('bayR');
  });

  it('é o bombardeiro de 1939; 1914 e o jogo normal seguem com os seus', () => {
    const layer = Object.create(AirLayer.prototype) as AirLayer;
    layer.eras = [];
    setEpochArmies(['W1-GBR', 'W2-GBR', null]);
    expect([0, 1, 2].map((o) => layer.bomberSound(o, false))).toEqual(['epoch_bomber', 'b17', 'bomber']);
    expect([0, 1, 2].map((o) => layer.bomberSound(o, true))).toEqual(['epoch_bomber_takeoff', 'b17_takeoff', 'bomber']);
    // o país de 1914 que avança passa a usar o de 1939
    layer.eras = [2];
    expect(layer.bomberSound(0, false)).toBe('b17');
    setEpochArmies([]);
    layer.eras = [];
  });
});

describe('Caça e reconhecimento da Segunda Guerra (Zero e P-38, 25/12)', () => {
  setModelDetail('standard');
  const zero = airframe('zero');
  const p38 = airframe('p38');
  const count = (af: typeof zero) => [af.fixed, ...af.parts.map((p) => p.layers), ...af.legs.map((p) => p.layers)].reduce((n, l) => n + tris(l.body) + tris(l.accent) + tris(l.glass), 0);

  it('cabem no orçamento de triângulos e levam a cor da nação', () => {
    for (const af of [zero, p38]) {
      expect(count(af)).toBeGreaterThan(3000);
      expect(count(af)).toBeLessThan(6500);
      expect(tris(af.layers.accent)).toBeGreaterThan(0);
    }
  });

  it('nas proporções reais, um em relação ao outro', () => {
    const size = (af: typeof zero) => box(af.layers.body).getSize(new THREE.Vector3());
    expect(size(zero).z / size(zero).x).toBeCloseTo(12 / 9.06, 1);
    expect(size(p38).z / size(p38).x).toBeCloseTo(15.85 / 11.53, 1);
    expect(size(p38).z / size(zero).z).toBeCloseTo(15.85 / 12, 1);
  });

  it('o P-38 tem duas hélices em sentidos contrários que não raspam na gôndola nem no chão', () => {
    const props = p38.parts.filter((p) => p.role === 'prop');
    expect(props).toHaveLength(2);
    expect(props[0]!.axis[0] * props[1]!.axis[0]).toBe(-1);
    for (const p of props) {
      expect(Math.abs(p.pivot[2]) - 0.4375 * p38.scale).toBeGreaterThan(0.12 * p38.scale);
      expect(p.pivot[1] - 0.4375 * p38.scale + p38.anchors.gearDrop).toBeGreaterThan(0.05);
    }
    expect(p38.anchors.tail).toBeUndefined();
    expect(p38.parts.filter((p) => p.role === 'rudder')).toHaveLength(2);
  });

  it('o trem recolhe; no Zero as rodas e a bequilha ficam no mesmo chão, no P-38 as três rodas', () => {
    for (const af of [zero, p38]) {
      expect(af.legs).toHaveLength(3);
      for (const l of af.legs) expect(Math.abs(l.travel)).toBeGreaterThan(1);
    }
    const t = zero.anchors.tail!;
    const h = t.r - t.axle[0] * Math.sin(t.pitch) - t.axle[1] * Math.cos(t.pitch);
    const low = (g: THREE.BufferGeometry) => box(g.clone().rotateZ(t.pitch).translate(0, h, 0)).min.y;
    expect(Math.abs(low(zero.gear.body))).toBeLessThan(0.03);
    expect(low(zero.fixed.body)).toBeGreaterThan(0);
    expect(low(zero.parts.find((q) => q.role === 'prop')!.layers.body)).toBeGreaterThan(0.05);
    for (const l of p38.legs) expect(box(l.layers.body).min.y + l.pivot[1] + p38.anchors.gearDrop).toBeCloseTo(0, 1);
  });

  it('são os de 1939; 1914 e o jogo normal seguem com os seus', () => {
    const layer = Object.create(AirLayer.prototype) as AirLayer;
    layer.eras = [];
    setEpochArmies(['W1-GBR', 'W2-GBR', null]);
    expect([0, 1, 2].map((o) => layer.fighterKind(o, 1))).toEqual(['snipe', 'zero', 'fighter']);
    expect([0, 1, 2].map((o) => layer.reconKind(o))).toEqual(['re8', 'p38', 'recon']);
    layer.eras = [2];
    expect(layer.fighterKind(0, 2)).toBe('zero');
    setEpochArmies([]);
  });
});
