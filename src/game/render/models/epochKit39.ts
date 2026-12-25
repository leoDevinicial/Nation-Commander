import * as THREE from 'three';
import { PartBuilder } from './kit.ts';
import { paint } from './soldierPrims.ts';
import { ALONG_Z, box, cyl, fine, finishGear, VOID } from './vehicleKit.ts';

/**
 * O que os veículos de rodas da Segunda Grande Guerra dividem (25/12, `docs/VEICULOS_EPOCA.md`): os tons de tinta lisa e
 * a roda de aço estampado com pneu de garras. Um só lugar, para o blindado e o caminhão lerem como a mesma família.
 */

/** Verde-bronze liso do blindado, e o mesmo tom em peça de outra fornada. */
export const GREEN = paint('#6b7855', 'armor');
export const GREEN_DK = paint('#566246', 'armor');
export const GREEN_LT = paint('#7a8763', 'armor');
/** Cinza-esverdeado de campanha (obuseiro e caminhão). */
export const FIELD = paint('#7f8880', 'armor');
export const FIELD_DK = paint('#667067', 'armor');
export const FIELD_LT = paint('#929b91', 'armor');
export const TYRE39 = paint('#33322f', 'rubber');
export const GUNMETAL = paint('#383a37', 'gunmetal');
export const BOLT = paint('#474d40', 'armor');

/** Anel de revolução em torno do eixo da roda (z): `profile` = [raio, z]. */
export function ring(b: PartBuilder, profile: [number, number][], n: number, color: string): void {
  const g = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    n,
  );
  g.rotateX(Math.PI / 2);
  b.add(g, color);
}

/**
 * Roda de campanha com o eixo em z: pneu de ombro arredondado com garras em espinha, aro de aço fundo e o cubo com as
 * porcas. `side` = lado de fora (±z); `dish` = quanto o disco afunda (as rodas gêmeas de trás mostram o prato fundo).
 */
export function combatTyre(r: number, w: number, side: number, rim: string, hub: string, dish = 0.3): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 24 : 18;
  const h = w / 2;
  const bead = r * 0.6;
  // pneu: flanco cheio, ombro e banda; por dentro fecha reto
  ring(
    b,
    [
      [0, -h * 0.86],
      [bead, -h * 0.86],
      [r * 0.82, -h],
      [r * 0.95, -h * 0.74],
      [r * 0.95, h * 0.74],
      [r * 0.82, h],
      [bead, h * 0.86],
    ],
    n,
    TYRE39,
  );
  const lugs = fine() ? 20 : 16;
  for (let k = 0; k < lugs; k++)
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(r * 0.07, r * 0.15, w * 0.5);
      g.rotateX(s * 0.36);
      g.translate(0, 0, s * w * 0.25);
      g.rotateZ(((k + (s > 0 ? 0.5 : 0)) / lugs) * Math.PI * 2);
      const a = ((k + (s > 0 ? 0.5 : 0)) / lugs) * Math.PI * 2;
      g.translate(Math.cos(a) * r * 0.963, Math.sin(a) * r * 0.963, 0);
      b.add(g, TYRE39);
    }
  // aro: a borda clara, a parede que afunda e o disco
  const face = h * 0.86;
  const floor = face - w * dish;
  ring(
    b,
    [
      [bead, face],
      [bead * 0.9, face + w * 0.04],
      [bead * 0.84, face - w * 0.02],
      [bead * 0.74, floor],
      [bead * 0.42, floor + w * 0.1],
      [0, floor + w * 0.1],
    ],
    n,
    rim,
  );
  // cubo com o tampão e as porcas; furos do disco (mostram o giro)
  cyl(b, bead * 0.24, bead * 0.3, w * 0.24, hub, [0, 0, floor + w * 0.2], ALONG_Z, 8);
  const holes = 6;
  for (let k = 0; k < holes; k++) {
    const a = (k / holes) * Math.PI * 2 + 0.3;
    box(b, bead * 0.15, bead * 0.2, 0.008, VOID, [Math.cos(a) * bead * 0.58, Math.sin(a) * bead * 0.58, floor + w * 0.055], [0, 0, a]);
    if (fine()) box(b, 0.013, 0.013, 0.012, hub, [Math.cos(a + 0.5) * bead * 0.38, Math.sin(a + 0.5) * bead * 0.38, floor + w * 0.11], [0, 0, a]);
  }
  const g = b.build();
  if (side < 0) g.rotateY(Math.PI);
  return finishGear(g);
}
