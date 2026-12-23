import type { UnitType } from '../../../../shared/sim/config.ts';
import type { ModId } from '../../../../shared/sim/modernization.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { BARE, DARK, HARD, ID, IRON_DK, PLATE, finish1917, rivet } from './epochVehicleKit.ts';
import { ALONG_Z, WOOD, box, crate, cyl, finishLayers } from './vehicleKit.ts';

/**
 * Melhorias de tropa à vista nos veículos de 1914 (23/12, `docs/VEICULOS_EPOCA.md`, seção 14): chapas rebitadas,
 * telégrafo sem fio com o mastro curto, telêmetro em tubo, silencioso novo e caixote de munição. Cada peça tem o lugar
 * marcado à mão no carro (nada de sondar o casco), sem fios esticados e sem nenhuma marca. Só visual.
 */
const GREY = paint('#7c8272', 'armor');
const BRASS = paint('#b8924a', 'metal');

interface Spots {
  tone: string;
  /** Pintura de 1917 com manchas (o caminhão é liso). */
  camo?: number;
  /** Chapas em volta da torre (raio no meio da chapa, altura, tamanho e inclinação da parede) ou nas bordas da carroceria. */
  plates: { ring: [r: number, y: number, h: number, w: number, tilt: number]; at: number[] } | { sides: [z: number, y: number, h: number, w: number]; at: number[] };
  mast: V3;
  /** Telêmetro atravessado; `turret`: gira com a torre. */
  finder: V3;
  finderOnTurret?: boolean;
  stack: V3;
  ammo: V3;
}

const SPOTS: Partial<Record<UnitType, Spots>> = {
  tank: { tone: PLATE, camo: 0, plates: { ring: [0.341, 0.118, 0.19, 0.2, 0.316], at: [1.05, 1.57, 2.09, -1.05, -1.57, -2.09] }, mast: [-0.88, 0.755, -0.13], finder: [-0.17, 0.33, 0], finderOnTurret: true, stack: [-0.68, 0.9, 0.315], ammo: [-0.5, 0.835, -0.31] },
  apc: { tone: PLATE, camo: 0.2, plates: { ring: [0.316, 0.14, 0.2, 0.18, 0], at: [1.0, 1.57, 2.14, -1.0, -1.57, -2.14] }, mast: [-1.02, 0.73, -0.02], finder: [-0.17, 0.34, 0], finderOnTurret: true, stack: [0.24, 0.36, -0.435], ammo: [-0.98, 0.875, 0.2] },
  mobile_aa: { tone: GREY, plates: { sides: [0.462, 0.745, 0.2, 0.25], at: [-0.42, -0.69, -0.96] }, mast: [-1.16, 0.84, -0.24], finder: [0.12, 1.06, 0], stack: [0.66, 0.5, -0.272], ammo: [-0.46, 0.665, -0.33] },
};

function plate(b: PartBuilder, at: V3, w: number, h: number, yaw: number, tilt: number, tone: string): void {
  const p = layers().body;
  box(p, w, h, 0.034, tone, [0, 0, 0]);
  for (const x of [-1, 1]) for (const y of [-1, 1]) rivet(p, [x * (w / 2 - 0.022), y * (h / 2 - 0.022), 0.017], [0, 0, 1], 0.012, HARD);
  const g = p.build();
  g.rotateX(-tilt);
  g.rotateY(yaw);
  g.translate(...at);
  b.merge(g, ID);
}

export const hasEpochEquipment = (type: UnitType): boolean => !!SPOTS[type];

/** Peças dos pacotes instalados num veículo de 1914, no casco e na torre. */
export function epochEquipment(type: UnitType, mods: readonly ModId[]): { hull: ModelLayers; turret: ModelLayers } | null {
  const s = SPOTS[type];
  if (!s) return null;
  const hull = layers();
  const turret = layers();
  const b = hull.body;
  if (mods.includes('composite_armor')) {
    if ('ring' in s.plates) {
      const [r, y, h, w, tilt] = s.plates.ring;
      for (const a of s.plates.at) plate(turret.body, [Math.cos(a) * r, y, Math.sin(a) * r], w, h, Math.PI / 2 - a, tilt, s.tone);
    } else {
      const [z, y, h, w] = s.plates.sides;
      for (const x of s.plates.at) for (const k of [-1, 1]) plate(b, [x, y, k * z], w, h, k > 0 ? 0 : Math.PI, 0, s.tone);
    }
  }
  if (mods.includes('digital_radio')) {
    // caixa do aparelho e o mastro curto com os isoladores na ponta (nunca uma travessa: de longe viraria uma cruz)
    const [x, y, z] = s.mast;
    crate(b, 0.15, 0.13, 0.17, 0.01, WOOD, [x, y + 0.065, z]);
    cyl(b, 0.016, 0.016, 0.03, BRASS, [x + 0.03, y + 0.14, z + 0.04], undefined, 6);
    cyl(b, 0.011, 0.016, 0.62, DARK, [x - 0.04, y + 0.42, z], undefined, 5);
    for (const d of [0.6, 0.64, 0.68]) cyl(b, 0.03, 0.03, 0.014, BRASS, [x - 0.04, y + d, z], undefined, 6);
  }
  if (mods.includes('thermal_optics')) {
    const f = s.finderOnTurret ? turret : hull;
    const [x, y, z] = s.finder;
    box(f.body, 0.03, 0.05, 0.04, HARD, [x, y - 0.03, z]);
    cyl(f.body, 0.025, 0.025, 0.42, IRON_DK, [x, y + 0.015, z], ALONG_Z, 8);
    for (const k of [-1, 1]) {
      cyl(f.body, 0.033, 0.033, 0.05, BRASS, [x, y + 0.015, z + k * 0.2], ALONG_Z, 8);
      f.glass.box(0.008, 0.03, 0.03, '#9fb6bd', [x + 0.032, y + 0.015, z + k * 0.2]);
    }
    cyl(f.body, 0.013, 0.016, 0.05, BRASS, [x - 0.045, y + 0.015, z], [0, 0, Math.PI / 2], 6);
  }
  if (mods.includes('efficient_engine')) {
    const [x, y, z] = s.stack;
    cyl(b, 0.045, 0.045, 0.17, IRON_DK, [x, y + 0.07, z], undefined, 8);
    for (const d of [0.0, 0.14]) cyl(b, 0.05, 0.05, 0.014, HARD, [x, y + d, z], undefined, 8);
    cyl(b, 0.022, 0.022, 0.12, IRON_DK, [x - 0.02, y + 0.19, z], [0, 0, 0.35], 6);
  }
  if (mods.includes('guided_munitions')) {
    const [x, y, z] = s.ammo;
    crate(b, 0.15, 0.085, 0.12, 0.008, WOOD, [x, y, z]);
    for (const d of [-0.05, 0.05]) box(b, 0.014, 0.09, 0.126, BARE, [x + d, y, z]);
  }
  const done = (l: ModelLayers) => (s.camo !== undefined ? finish1917(l, s.camo) : finishLayers(l));
  return { hull: done(hull.build()), turret: done(turret.build()) };
}
