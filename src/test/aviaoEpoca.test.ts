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

  it('só entra na Primeira Guerra: o jogo normal e 1939 seguem com o jato', () => {
    const layer = Object.create(AirLayer.prototype) as AirLayer;
    layer.eras = [];
    setEpochArmies(['W1-GBR', 'W2-GBR', null]);
    expect(layer.vintage(0)).toBe(true);
    expect(layer.vintage(1)).toBe(false);
    expect(layer.vintage(2)).toBe(false);
    layer.eras = [2];
    expect(layer.vintage(0)).toBe(false);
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
