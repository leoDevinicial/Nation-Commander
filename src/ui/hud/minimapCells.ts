/**
 * Território e névoa do minimapa numa imagem de uma célula por pixel (24/12). Antes cada célula era um `fillRect`, dez
 * vezes por segundo: num mapa de 288×288, mais de 80 mil retângulos por desenho. Aqui a conta é uma passada num vetor,
 * com as cores já prontas por dono, borda e névoa; o canvas só amplia a imagem.
 */
const FOG_RGB = [8, 12, 17] as const;
/** Opacidade da névoa: inexplorado, explorado, visível agora. */
const FOG_ALPHA = [0.92, 0.5, 0] as const;
const LAND_ALPHA = 0.18;
const EDGE_ALPHA = 0.85;

/** Cor (0xAABBGGRR, a ordem dos bytes de `ImageData`) do tom da nação com a névoa por cima. */
export function cellColor(rgb: readonly [number, number, number] | null, edge: boolean, fog: number): number {
  const a = rgb ? (edge ? EDGE_ALPHA : LAND_ALPHA) : 0;
  const f = FOG_ALPHA[fog] ?? 0;
  const out = f + a * (1 - f);
  if (out <= 0) return 0;
  const ch = (i: 0 | 1 | 2) => Math.round((FOG_RGB[i] * f + (rgb ? rgb[i] : 0) * a * (1 - f)) / out);
  return ((Math.round(out * 255) << 24) | (ch(2) << 16) | (ch(1) << 8) | ch(0)) >>> 0;
}

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export class MinimapCells {
  readonly pixels: Uint32Array;
  /** Por célula: 0 sem dono; senão 1 + dono × 2 + (1 na borda). */
  private readonly kind: Uint8Array;
  private seen: ArrayLike<number> | null = null;
  private readonly lut: Uint32Array;

  constructor(
    private readonly width: number,
    private readonly height: number,
    colors: readonly string[],
    buffer: ArrayBufferLike = new ArrayBuffer(width * height * 4),
  ) {
    this.pixels = new Uint32Array(buffer);
    this.kind = new Uint8Array(width * height);
    this.lut = new Uint32Array((1 + colors.length * 2) * 3);
    for (let f = 0; f < 3; f++) {
      this.lut[f] = cellColor(null, false, f);
      colors.forEach((c, o) => {
        for (const e of [0, 1]) this.lut[(1 + o * 2 + e) * 3 + f] = cellColor(hexRgb(c), e === 1, f);
      });
    }
  }

  /** `territory` é um vetor novo a cada mudança (ver `GameRuntime`), então a borda só é refeita quando ele troca. Devolve se algum pixel mudou. */
  update(territory: ArrayLike<number>, fog: ArrayLike<number>): boolean {
    const { width: w, height: h, kind, lut, pixels } = this;
    let changed = false;
    if (territory !== this.seen) {
      this.seen = territory;
      for (let y = 0, i = 0; y < h; y++)
        for (let x = 0; x < w; x++, i++) {
          const o = territory[i]!;
          if (o < 0) {
            kind[i] = 0;
            continue;
          }
          const edge = (x > 0 && territory[i - 1] !== o) || (x < w - 1 && territory[i + 1] !== o) || (y > 0 && territory[i - w] !== o) || (y < h - 1 && territory[i + w] !== o);
          kind[i] = 1 + o * 2 + (edge ? 1 : 0);
        }
    }
    for (let i = 0; i < pixels.length; i++) {
      const v = lut[kind[i]! * 3 + fog[i]!]!;
      if (pixels[i] === v) continue;
      pixels[i] = v;
      changed = true;
    }
    return changed;
  }
}
