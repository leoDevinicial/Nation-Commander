import * as THREE from 'three';
import type { BuildingType } from '../../../../shared/sim/config.ts';
import type { DesertTradition } from './desertStyle.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';

/**
 * Toque do Deserto (16/12, 2.0.9): a Fábrica de Veículos e o Centro de Pesquisa Militar ficam com o desenho de sempre
 * (silhueta, portão, dentes de serra, radome, módulos de melhoria), só adaptados ao clima no mapa Deserto:
 *
 * - **cor**: o concreto e o metal neutros puxam para o tom da terra da tradição da nação e clareiam um pouco (prédio de
 *   clima quente, queimado de sol); cores fortes (pórtico amarelo, oliva, laranja), a faixa da nação, o vidro e o branco
 *   ficam como são;
 * - **clima**: brises horizontais sobre as janelas de fachada e areia que o vento juntou no pé das paredes.
 *
 * Nada de ornamento cultural (nenhuma ameia, arco ou padrão): é o mesmo prédio industrial de qualquer mapa, feito para o
 * sol e a poeira. Só visual.
 */
export const DESERT_DRESSED: readonly BuildingType[] = ['factory', 'research_center'];

/** Tom da terra para onde o neutro puxa: Golfo (gesso e calcário claros) e tajique (adobe, mais quente). */
const TONE: Record<DesertTradition, { h: number; s: number; lift: number }> = {
  gulf: { h: 0.11, s: 0.06, lift: 0.5 },
  tajik: { h: 0.085, s: 0.075, lift: 0.42 },
};

/** Saturação abaixo da qual a cor conta como neutra (concreto, aço, piche). */
const NEUTRAL = 0.2;
/** Claridade acima da qual a cor fica (branco do radome, das antenas e das placas). */
const KEEP_LIGHT = 0.72;

const tmp = new THREE.Color();
const hsl = { h: 0, s: 0, l: 0 };

/** Cor (sRGB 0–1) depois do toque do Deserto. Exportada para o teste. */
export function desertTone(r: number, g: number, b: number, tradition: DesertTradition): [number, number, number] {
  tmp.setRGB(r, g, b, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.s >= NEUTRAL || hsl.l >= KEEP_LIGHT) return [r, g, b];
  const t = TONE[tradition];
  // o escuro (paredes, piche, ferragens) fica quase como é; os tons médios (telhado, chapas) clareiam como chapa
  // queimada de sol, e o contraste entre as peças continua
  const k = THREE.MathUtils.smoothstep(hsl.l, 0.12, 0.42);
  const l = hsl.l + (0.66 - hsl.l) * t.lift * k;
  tmp.setHSL(t.h, t.s, Math.min(KEEP_LIGHT, l), THREE.SRGBColorSpace);
  const out = tmp.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  return [out.r, out.g, out.b];
}

/** Cópia da geometria com as cores de vértice no tom do Deserto (as cores da malha estão em linear). */
function toned(src: THREE.BufferGeometry, tradition: DesertTradition): THREE.BufferGeometry {
  const g = src.clone();
  const col = g.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!col) return g;
  const c = new THREE.Color();
  const memo = new Map<string, [number, number, number]>();
  for (let i = 0; i < col.count; i++) {
    const key = `${col.getX(i).toFixed(4)},${col.getY(i).toFixed(4)},${col.getZ(i).toFixed(4)}`;
    let out = memo.get(key);
    if (!out) {
      c.setRGB(col.getX(i), col.getY(i), col.getZ(i));
      const s = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
      const [r, gg, b] = desertTone(s.r, s.g, s.b, tradition);
      c.setRGB(r, gg, b, THREE.SRGBColorSpace);
      memo.set(key, (out = [c.r, c.g, c.b]));
    }
    col.setXYZ(i, out[0], out[1], out[2]);
  }
  col.needsUpdate = true;
  return g;
}

/** As três camadas no tom do Deserto (só o corpo muda: faixa da nação e vidro são de material próprio). */
export function tonedLayers(l: ModelLayers, tradition: DesertTradition): ModelLayers {
  return { body: toned(l.body, tradition), accent: l.accent.clone(), glass: l.glass.clone() };
}

/** Areia: Golfo mais clara, tajique mais ocre (a mesma terra da tradição). */
const SAND: Record<DesertTradition, string> = { gulf: '#d6c29a', tajik: '#c9ad82' };
const LOUVER: Record<DesertTradition, string> = { gulf: '#cdc2a9', tajik: '#bfae94' };

/** Areia que o vento juntou no pé de uma parede: cunha baixa ao longo de `ax`, encostada em `fixed`, para o lado `out`. */
function drift(b: PartBuilder, ax: 'x' | 'z', from: number, to: number, fixed: number, out: 1 | -1, y: number, color: string, h = 0.12, w = 0.32): void {
  const len = to - from;
  // perfil triangular (alto na parede, some no chão), em dois trechos de alturas diferentes para não parecer régua
  for (const [f0, f1, k] of [
    [0, 0.55, 1],
    [0.5, 1, 0.7],
  ] as const) {
    const a = from + len * f0;
    const c = from + len * f1;
    const geo = new THREE.ExtrudeGeometry(
      new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(out * w * k, 0), new THREE.Vector2(0, h * k)]),
      { depth: c - a, bevelEnabled: false },
    );
    geo.deleteAttribute('uv');
    // perfil no plano (para fora, para cima; o lado `out` vai no próprio perfil, sem espelhar a malha); extrusão ao
    // longo da parede
    if (ax === 'x') {
      geo.rotateY(-Math.PI / 2);
      b.add(geo, color, { pos: [c, y, fixed] });
    } else {
      b.add(geo, color, { pos: [fixed, y, a] });
    }
  }
}

/** Brise: lâminas horizontais finas sobre uma faixa de janelas da fachada (frente em +z). */
function louvers(b: PartBuilder, x0: number, x1: number, y: number, z: number, color: string, n = 3): void {
  for (let k = 0; k < n; k++) b.box(x1 - x0, 0.02, 0.12, color, [(x0 + x1) / 2, y - k * 0.075, z + 0.06]);
  for (const x of [x0, x1]) b.box(0.03, 0.075 * n, 0.12, color, [x, y - (0.075 * (n - 1)) / 2, z + 0.06]);
}

/** Peças de clima do tipo (coordenadas do modelo pronto), na camada `body`. */
export function desertExtras(type: BuildingType, tradition: DesertTradition): ModelLayers {
  const l = layers();
  const b = l.body;
  const sand = SAND[tradition];
  const lv = LOUVER[tradition];
  if (type === 'factory') {
    // fachada do escritório (frente em z = 1.35): brises sobre as duas fileiras de janelas e a alta da esquerda
    louvers(b, 0.4, 2.1, 1.99, 1.37, lv);
    louvers(b, 1.06, 2.1, 1.25, 1.37, lv, 2);
    louvers(b, -2.4, -1.92, 2.2, 1.37, lv, 2);
    // areia no pé das paredes, sobre a laje (o caminho do portão fica livre para os veículos)
    const y = 0.165;
    drift(b, 'x', 0.25, 2.55, 1.36, 1, y, sand, 0.1, 0.3);
    drift(b, 'z', -2.7, 1.2, 2.62, 1, y, sand, 0.12, 0.3);
    drift(b, 'x', -2.8, 2.55, -2.86, -1, y, sand, 0.07, 0.09);
    drift(b, 'z', -2.7, 1.2, -2.86, -1, y, sand, 0.07, 0.09);
  } else if (type === 'research_center') {
    // laboratório (frente em z = −0.51): brises sobre as duas faixas de vidro
    louvers(b, -1.85, 0.35, 0.6, -0.5, lv, 2);
    louvers(b, -1.85, 0.35, 1.1, -0.5, lv, 2);
    // areia no pé da cerca do fundo (à direita do laboratório) e do lado esquerdo (à frente dele)
    drift(b, 'x', 0.45, 1.85, -1.86, 1, 0.06, sand, 0.09, 0.28);
    drift(b, 'z', -0.42, 1.85, -1.86, 1, 0.06, sand, 0.09, 0.28);
    drift(b, 'z', -1.85, 1.85, 1.86, -1, 0.06, sand, 0.07, 0.2);
  }
  return l.build();
}
