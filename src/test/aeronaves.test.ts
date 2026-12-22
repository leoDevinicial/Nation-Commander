import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setModelDetail } from '../game/render/models/kit.ts';
import { airframe, type AirKind } from '../game/render/models/military.ts';

const KINDS: AirKind[] = ['fighter', 'gripen', 'recon', 'bomber', 'transport', 'transport2', 'airlifter'];
const tris = (g: THREE.BufferGeometry | undefined) => {
  if (!g?.getAttribute('position')) return 0;
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
};
const box = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!.clone();
};

describe('Força aérea redesenhada (13/12)', () => {
  setModelDetail('standard');

  it('cada aeronave monta dentro do orçamento de triângulos, com o atributo de superfície', () => {
    for (const k of KINDS) {
      const af = airframe(k);
      const n = tris(af.layers.body) + tris(af.layers.accent) + tris(af.layers.glass) + tris(af.gear.body) + tris(af.gear.accent);
      expect(n, k).toBeGreaterThan(600);
      expect(n, k).toBeLessThan(6500);
      const surf = af.layers.body.getAttribute('aSurf');
      expect(surf, k).toBeTruthy();
      expect(surf.count, k).toBe(af.layers.body.getAttribute('position').count);
      // a cor da nação aparece em toda aeronave
      expect(tris(af.layers.accent), k).toBeGreaterThan(0);
    }
    const drone = airframe('drone');
    expect(tris(drone.layers.body) + tris(drone.layers.accent) + tris(drone.gear.body)).toBeLessThan(6500);
  });

  it('âncoras coerentes com o modelo: bocais atrás, ponta da asa e luz da deriva dentro do contorno', () => {
    for (const k of KINDS) {
      const af = airframe(k);
      // corpo + cor da nação (no turboélice a deriva inteira é da cor da nação)
      const bb = box(af.layers.body).union(box(af.layers.accent));
      expect(af.anchors.nozzles.length, k).toBeGreaterThan(0);
      for (const [x, , z] of af.anchors.nozzles) {
        // atrás do terço dianteiro (nos cargueiros, o escape sai dos motores sob a asa)
        expect(x, k).toBeLessThan(bb.max.x - (bb.max.x - bb.min.x) / 3);
        expect(Math.abs(z), k).toBeLessThan(bb.max.z);
      }
      expect(Math.abs(af.anchors.tipZ - bb.max.z) / bb.max.z, k).toBeLessThan(0.2);
      const [fx, fy] = af.anchors.fin;
      expect(fx, k).toBeLessThan(0);
      expect(fy, k).toBeGreaterThan(0);
      expect(fy, k).toBeLessThanOrEqual(bb.max.y + 0.05);
      expect(af.tipX, k).toBeLessThan(bb.max.x);
    }
  });

  it('trem de pouso: o modelo assenta pelas rodas (gearDrop = do eixo até o fundo do trem)', () => {
    for (const k of KINDS) {
      const af = airframe(k);
      expect(af.anchors.gearDrop, k).toBeGreaterThan(0);
      // o drone de reconhecimento tem trem fixo no próprio corpo; os outros têm trem recolhível
      const g = af.gear.body.getAttribute('position') ? af.gear.body : af.layers.body;
      const low = box(g).min.y;
      expect(Math.abs(-low - af.anchors.gearDrop) / af.anchors.gearDrop, k).toBeLessThan(0.12);
    }
  });

  it('o vidro da cabine dos caças fica sobre a banheira, sem passar da carenagem (2.7.1)', () => {
    for (const k of ['fighter', 'gripen'] as const) {
      const af = airframe(k);
      const glass = box(af.layers.glass);
      const body = box(af.layers.body);
      expect(glass.max.y, k).toBeLessThan(body.max.y);
      expect(glass.max.x - glass.min.x, k).toBeLessThan((body.max.x - body.min.x) * 0.3);
    }
  });

  it('silhuetas distintas: nenhuma aeronave é cópia escalada de outra', () => {
    const shape = KINDS.map((k) => {
      const b = box(airframe(k).layers.body);
      const len = b.max.x - b.min.x;
      return { k, span: (b.max.z - b.min.z) / len, height: (b.max.y - b.min.y) / len };
    });
    for (let i = 0; i < shape.length; i++)
      for (let j = i + 1; j < shape.length; j++) {
        const a = shape[i]!;
        const b = shape[j]!;
        const d = Math.abs(a.span - b.span) + Math.abs(a.height - b.height);
        expect(d, `${a.k} × ${b.k}`).toBeGreaterThan(0.03);
      }
  });
});
