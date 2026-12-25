import * as THREE from 'three';
import { cap, quads, ringFace } from './epochPershing.ts';
import { PartBuilder } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { ALONG_Z, box, fine, finishGear, VOID } from './vehicleKit.ts';

/**
 * Rodagem dos veículos de lagarta da Segunda Grande Guerra (25/12, `docs/VEICULOS_EPOCA.md`): a placa da esteira que circula,
 * a roda de apoio, a roda raiada das pontas e o rolete. Divididos pelo Wirbelwind e pelo Whizbang; cada um passa a sua tinta.
 */
export interface WheelTones {
  base: string;
  dark: string;
  light: string;
  /** Lado de dentro do aro, que se vê entre os raios. */
  shade: string;
}

const TREAD = paint('#54504b', 'tread');
const TREAD_DK = paint('#403c38', 'tread');
const TYRE = paint('#33342f', 'rubber');

/** Placa estreita da esteira, com a travessa saliente e o dente de guia (face de fora em −y). */
export function trackPlate(pitch: number, width: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const h = pitch / 2 + 0.001;
  const w = width / 2;
  const [lo, hi] = [-0.01, 0.008];
  b.add(
    quads([
      [
        [-h, lo, -w],
        [h, lo, -w],
        [h, lo, w],
        [-h, lo, w],
      ],
      [
        [-h, hi, w],
        [h, hi, w],
        [h, hi, -w],
        [-h, hi, -w],
      ],
      [
        [-h, lo, w],
        [h, lo, w],
        [h, hi, w],
        [-h, hi, w],
      ],
      [
        [h, lo, -w],
        [-h, lo, -w],
        [-h, hi, -w],
        [h, hi, -w],
      ],
    ]),
    TREAD,
  );
  // travessa: a barra baixa que marca cada elo de lado
  const [r0, r1, top] = [0.03, 0.016, -0.032];
  const z = w + 0.004;
  b.add(
    quads([
      [
        [-r1, top, -z],
        [r1, top, -z],
        [r1, top, z],
        [-r1, top, z],
      ],
      [
        [-r0, lo, -z],
        [-r1, top, -z],
        [-r1, top, z],
        [-r0, lo, z],
      ],
      [
        [r1, top, -z],
        [r0, lo, -z],
        [r0, lo, z],
        [r1, top, z],
      ],
      [
        [-r1, top, z],
        [r1, top, z],
        [r0, lo, z],
        [-r0, lo, z],
      ],
      [
        [r1, top, -z],
        [-r1, top, -z],
        [-r0, lo, -z],
        [r0, lo, -z],
      ],
    ]),
    TREAD_DK,
  );
  b.add(new THREE.ConeGeometry(0.02, 0.036, 3, 1, true), TREAD_DK, { pos: [0, 0.024, 0] });
  return finishGear(b.build());
}

/** Roda pequena com aro de borracha, disco recuado e cubo saliente. `side` = lado de fora. */
export function bogieWheel(side: number, r: number, f: number, tone: WheelTones): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 14 : 10;
  b.add(new THREE.CylinderGeometry(r, r, f * 2, n, 1, true), TYRE, { rot: ALONG_Z });
  b.add(ringFace(r, f, r * 0.78, f + 0.002, side, n), TYRE);
  b.add(ringFace(r * 0.78, f + 0.002, r * 0.36, f - 0.018, side, n), tone.base);
  b.add(ringFace(r * 0.4, f - 0.016, r * 0.26, f + 0.02, side, 6), tone.dark);
  cap(b, r * 0.26, 6, tone.light, f + 0.02, side);
  const holes = fine() ? 6 : 3;
  for (let k = 0; k < holes; k++) {
    const a = (k / holes) * Math.PI * 2;
    cap(b, 0.013, 3, VOID, f - 0.003, side, Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
  }
  return finishGear(b.build());
}

/** Roda vazada das pontas: aro, raios e cubo; a motriz tem os dentes. */
export function spokedWheel(side: number, r: number, spokes: number, teeth: number, hub: number, tone: WheelTones): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 18 : 14;
  const f = 0.05;
  b.add(new THREE.CylinderGeometry(r, r, f * 2, n, 1, true), tone.dark, { rot: ALONG_Z });
  // o lado de dentro do aro, que se vê entre os raios
  b.add(
    quads(
      Array.from({ length: n }, (_, k): [V3, V3, V3, V3] => {
        const at = (i: number, z: number): V3 => [Math.cos((i / n) * Math.PI * 2) * r * 0.84, Math.sin((i / n) * Math.PI * 2) * r * 0.84, z];
        return [at(k, f), at(k + 1, f), at(k + 1, -f), at(k, -f)];
      }),
    ),
    tone.shade,
  );
  b.add(ringFace(r, f, r * 0.84, f, side, n), tone.base);
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    const m = (hub + r * 0.86) / 2;
    box(b, r * 0.86 - hub + 0.02, 0.018, 0.028, tone.base, [Math.cos(a) * m, Math.sin(a) * m, side * (f - 0.02)], [0, 0, a]);
  }
  b.add(ringFace(hub, f - 0.01, hub * 0.72, f + 0.018, side, 6), tone.base);
  cap(b, hub * 0.72, 6, tone.light, f + 0.018, side);
  for (let k = 0; k < teeth; k++) {
    const a = ((k + 0.5) / teeth) * Math.PI * 2;
    box(b, 0.034, 0.026, 0.024, TREAD_DK, [Math.cos(a) * (r + 0.01), Math.sin(a) * (r + 0.01), side * (f - 0.012)], [0, 0, a]);
  }
  return finishGear(b.build());
}

export function returnRoller(side: number, r: number, tone: WheelTones): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 10 : 8;
  b.add(new THREE.CylinderGeometry(r, r, 0.11, n, 1, true), TYRE, { rot: ALONG_Z });
  cap(b, r, n, tone.light, 0.055, side);
  return finishGear(b.build());
}
