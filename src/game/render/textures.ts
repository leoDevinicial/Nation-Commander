import * as THREE from 'three';
import { Random } from '../../../shared/sim/Random.ts';

/**
 * Texturas procedurais geradas no próprio cliente (sem downloads de terceiros). Todas são
 * repetíveis sem emenda (ruído periódico) e ficam em cache enquanto a partida existir.
 */

/** Ruído de valor periódico (tileável) em [0, 1], com oitavas. */
function tileableFbm(size: number, period: number, octaves: number, seed: number): Float32Array {
  const rng = new Random(seed);
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  let p = period;
  for (let o = 0; o < octaves; o++) {
    const grid = new Float32Array(p * p);
    for (let i = 0; i < grid.length; i++) grid[i] = rng.next();
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * p;
      const y0 = Math.floor(gy);
      const ty = smooth(gy - y0);
      const y1 = (y0 + 1) % p;
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * p;
        const x0 = Math.floor(gx);
        const tx = smooth(gx - x0);
        const x1 = (x0 + 1) % p;
        const a = grid[y0 * p + x0]!;
        const b = grid[y0 * p + x1]!;
        const c = grid[y1 * p + x0]!;
        const d = grid[y1 * p + x1]!;
        const i = y * size + x;
        out[i] = out[i]! + amp * (a + (b - a) * tx + (c + (d - c) * tx - (a + (b - a) * tx)) * ty);
      }
    }
    total += amp;
    amp *= 0.5;
    p *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] = out[i]! / total;
  return out;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function toTexture(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function canvasOf(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

/** Pinta pixels a partir de uma função (x, y, i) → [r, g, b]. */
function paint(ctx: CanvasRenderingContext2D, size: number, fn: (i: number) => [number, number, number]): void {
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [r, g, b] = fn(i);
    img.data[i * 4] = clamp255(r);
    img.data[i * 4 + 1] = clamp255(g);
    img.data[i * 4 + 2] = clamp255(b);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Riscos finos repetidos nas bordas opostas (para manter a textura tileável). */
function strokeWrapped(size: number, draw: (ox: number, oy: number) => void): void {
  for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) draw(ox, oy);
}

const cache = new Map<string, THREE.Texture>();

function cached(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
}

export function disposeTextures(): void {
  for (const t of cache.values()) t.dispose();
  cache.clear();
}

/**
 * Desgaste (tons de cinza, ~0.55–1.0): manchado irregular, sujeira acumulada e escorridos verticais.
 * Multiplicado sobre as cores dos modelos para dar aparência de concreto e metal usados.
 */
export function grimeTexture(size = 512): THREE.Texture {
  return cached(`grime-${size}`, () => {
    const [canvas, ctx] = canvasOf(size);
    const big = tileableFbm(size, 4, 5, 11);
    const fine = tileableFbm(size, 32, 3, 12);
    const streak = tileableFbm(size, 6, 3, 13);
    paint(ctx, size, (i) => {
      const x = i % size;
      const y = (i - x) / size;
      // escorridos: ruído esticado na vertical (eixo v = y da textura)
      const s = streak[((y >> 3) % size) * size + x]!;
      let v = 0.84 + (big[i]! - 0.5) * 0.4 + (fine[i]! - 0.5) * 0.2;
      v -= Math.max(0, s - 0.52) * 1.3;
      return [v * 255, v * 255, v * 255];
    });
    // 19/12 (pedido do responsável pelo projeto): sem a grade de juntas e sem as manchas redondas. A grade era
    // projetada no modelo inteiro e cortava parede, janela e telhado sem lógica, e os círculos perfeitos pareciam
    // bolhas; fica só o manchado do ruído e os escorridos, irregulares como sujeira de verdade. O canal verde (antes
    // com as juntas) é igual ao vermelho.
    return toTexture(canvas, false);
  });
}

interface GroundSpec {
  base: [number, number, number];
  /** Variação de cor (amplitude por canal) do ruído grosso e fino. */
  vary: number;
  fineVary: number;
  seed: number;
}

function groundTexture(key: string, size: number, spec: GroundSpec, extra?: (ctx: CanvasRenderingContext2D, rng: Random) => void): THREE.Texture {
  return cached(`${key}-${size}`, () => {
    const [canvas, ctx] = canvasOf(size);
    const big = tileableFbm(size, 4, 4, spec.seed);
    const fine = tileableFbm(size, 48, 2, spec.seed + 1);
    const [r, g, b] = spec.base;
    paint(ctx, size, (i) => {
      const k = (big[i]! - 0.5) * spec.vary + (fine[i]! - 0.5) * spec.fineVary;
      return [r + k * 1.0, g + k * 1.05, b + k * 0.8];
    });
    extra?.(ctx, new Random(spec.seed + 7));
    return toTexture(canvas, true);
  });
}

/** Grama: tufos claros e escuros, áreas mais secas. */
export function grassTexture(size = 512): THREE.Texture {
  return groundTexture('grass', size, { base: [98, 118, 64], vary: 30, fineVary: 34, seed: 21 }, (ctx, rng) => {
    for (let k = 0; k < size * 3; k++) {
      const x = rng.next() * size;
      const y = rng.next() * size;
      const light = rng.next() < 0.5;
      ctx.strokeStyle = light ? `rgba(190,200,120,${0.15 + rng.next() * 0.2})` : `rgba(30,45,20,${0.15 + rng.next() * 0.25})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng.next() - 0.5) * 3, y - 2 - rng.next() * 4);
      ctx.stroke();
    }
  });
}

/** Terra batida com pedriscos (solo fértil, lama e chão de obra usam a mesma base, com tons diferentes). */
export function dirtTexture(size = 512): THREE.Texture {
  return groundTexture('dirt', size, { base: [118, 94, 66], vary: 60, fineVary: 40, seed: 31 }, (ctx, rng) => {
    for (let k = 0; k < size * 1.5; k++) {
      const x = rng.next() * size;
      const y = rng.next() * size;
      const s = 0.8 + rng.next() * 2.2;
      ctx.fillStyle = rng.next() < 0.6 ? `rgba(165,150,128,${0.35 + rng.next() * 0.35})` : `rgba(45,35,25,${0.3 + rng.next() * 0.3})`;
      ctx.fillRect(x, y, s, s * (0.6 + rng.next() * 0.6));
    }
  });
}

/** Asfalto: grão fino, remendos, rachaduras e manchas de óleo. */
export function asphaltTexture(size = 512): THREE.Texture {
  return groundTexture('asphalt', size, { base: [100, 95, 86], vary: 26, fineVary: 40, seed: 41 }, (ctx, rng) => {
    // remendos
    for (let k = 0; k < 8; k++) {
      const x = rng.next() * size;
      const y = rng.next() * size;
      const w = size * (0.08 + rng.next() * 0.12);
      const h = size * (0.05 + rng.next() * 0.1);
      strokeWrapped(size, (ox, oy) => {
        ctx.fillStyle = `rgba(30,32,34,${0.18 + rng.next() * 0.12})`;
        ctx.fillRect(x + ox, y + oy, w, h);
      });
    }
    // rachaduras
    ctx.lineCap = 'round';
    for (let k = 0; k < 26; k++) {
      let x = rng.next() * size;
      let y = rng.next() * size;
      const pts: [number, number][] = [[x, y]];
      let a = rng.next() * Math.PI * 2;
      for (let s = 0; s < 8; s++) {
        a += (rng.next() - 0.5) * 1.2;
        x += Math.cos(a) * (6 + rng.next() * 14);
        y += Math.sin(a) * (6 + rng.next() * 14);
        pts.push([x, y]);
      }
      strokeWrapped(size, (ox, oy) => {
        ctx.strokeStyle = 'rgba(20,20,22,0.55)';
        ctx.lineWidth = 0.8 + rng.next() * 1.2;
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px + ox, py + oy) : ctx.moveTo(px + ox, py + oy)));
        ctx.stroke();
      });
    }
    // manchas de óleo
    for (let k = 0; k < 6; k++) {
      const x = rng.next() * size;
      const y = rng.next() * size;
      const r = size * (0.02 + rng.next() * 0.04);
      strokeWrapped(size, (ox, oy) => {
        const grad = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grad.addColorStop(0, 'rgba(15,15,18,0.45)');
        grad.addColorStop(1, 'rgba(15,15,18,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      });
    }
  });
}

/** Rocha: faixas, fissuras e liquens. */
export function rockTexture(size = 512): THREE.Texture {
  return cached(`rock-${size}`, () => {
    const [canvas, ctx] = canvasOf(size);
    const big = tileableFbm(size, 4, 5, 51);
    const warp = tileableFbm(size, 5, 4, 53);
    const fine = tileableFbm(size, 40, 3, 52);
    paint(ctx, size, (i) => {
      const y = Math.floor(i / size) / size;
      const w = warp[i]! - 0.5;
      // camadas deitadas, entortadas e de espessura irregular
      const bed = Math.sin((y * 7 + w * 3.2) * Math.PI * 2) * 0.6 + Math.sin((y * 17 + w * 5 + big[i]!) * Math.PI * 2) * 0.4;
      // fendas: a crista do ruído, fina e escura, com um fio claro na borda
      const r = Math.abs(big[i]! - 0.5) + Math.abs(fine[i]! - 0.5) * 0.05;
      const crack = Math.max(0, 1 - r / 0.018);
      const lip = Math.max(0, 1 - Math.abs(r - 0.03) / 0.014);
      const k = (big[i]! - 0.5) * 96 + (fine[i]! - 0.5) * 74 + bed * 11 + lip * 13 - crack * 62;
      // tom que muda devagar entre o cinza frio e o pardo
      const warm = w * 34;
      return [127 + k + warm, 122 + k, 115 + k * 0.94 - warm * 0.8];
    });
    return toTexture(canvas, true);
  });
}

/** Ruído da neve no chão: placas grandes (r) e o grão da beirada (g), já esticados para ocupar 0..1. */
export function snowTexture(): THREE.Texture {
  return cached('snow-noise', () => {
    const size = 256;
    const [canvas, ctx] = canvasOf(size);
    const big = tileableFbm(size, 5, 4, 71);
    const fine = tileableFbm(size, 32, 3, 72);
    const wide = (v: number) => Math.max(0, Math.min(255, 127 + (v - 0.5) * 560));
    paint(ctx, size, (i) => [wide(big[i]!), wide(fine[i]!), 0]);
    return toTexture(canvas, false);
  });
}

/** Partícula de fumaça (difusa, branca; a cor vem do material). */
export function smokeTexture(): THREE.Texture {
  return cached('smoke', () => {
    const [canvas, ctx] = canvasOf(64);
    const rng = new Random(61);
    for (let k = 0; k < 9; k++) {
      const x = 20 + rng.next() * 24;
      const y = 20 + rng.next() * 24;
      const r = 12 + rng.next() * 14;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/**
 * Fumaça volumétrica (Ultra): nuvem com volume em ruído fractal, borda irregular e sombreamento
 * próprio — clara do lado do sol (alto/esquerda) e escura embaixo, como fumaça densa real.
 */
export function volumetricSmokeTexture(): THREE.Texture {
  return cached('smoke-vol', () => {
    const size = 128;
    const [canvas, ctx] = canvasOf(size);
    const n = tileableFbm(size, 4, 5, 71);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const dx = (x - size / 2) / (size / 2);
        const dy = (y - size / 2) / (size / 2);
        const r = Math.hypot(dx, dy);
        const density = Math.max(0, n[i]! * 1.35 - 0.2 - r * r * 0.95);
        // luz vinda de cima à esquerda: amostra a densidade deslocada em direção ao sol
        const sx = Math.min(size - 1, Math.max(0, x - 6));
        const sy = Math.min(size - 1, Math.max(0, y - 8));
        const occl = Math.max(0, n[sy * size + sx]! * 1.35 - 0.2 - r * r * 0.95);
        const light = 0.62 + 0.38 * Math.max(0, 1 - occl * 1.4) - dy * 0.12;
        const v = Math.round(Math.min(1, light) * 255);
        img.data[i * 4] = v;
        img.data[i * 4 + 1] = v;
        img.data[i * 4 + 2] = v;
        img.data[i * 4 + 3] = Math.round(Math.min(1, density * 1.6) * 255);
      }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/**
 * Fumaça do Ultra+: 256 px, bordas bem difusas (densidade em curva suave, sem recorte) e
 * iluminação de cima com autossombreamento — partículas grandes e translúcidas que se fundem
 * numa pluma contínua em vez de "bolinhas".
 */
export function cinematicSmokeTexture(): THREE.Texture {
  return cached('smoke-cine', () => {
    const size = 256;
    const [canvas, ctx] = canvasOf(size);
    const n = tileableFbm(size, 4, 6, 83);
    const m = tileableFbm(size, 8, 4, 97);
    const img = ctx.createImageData(size, size);
    const dens = (x: number, y: number) => {
      const i = y * size + x;
      const dx = (x - size / 2) / (size / 2);
      const dy = (y - size / 2) / (size / 2);
      const r2 = dx * dx + dy * dy;
      const falloff = Math.max(0, 1 - r2) ** 1.6;
      return Math.max(0, (n[i]! * 0.75 + m[i]! * 0.45) * falloff * 1.5 - 0.12);
    };
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const d = dens(x, y);
        // autossombreamento: densidade na direção da luz (cima à esquerda)
        const occl = dens(Math.max(0, x - 10), Math.max(0, y - 14));
        const dy = (y - size / 2) / (size / 2);
        const light = 0.58 + 0.42 * Math.exp(-occl * 2.2) - dy * 0.1;
        const v = Math.round(Math.min(1, light) * 255);
        img.data[i * 4] = v;
        img.data[i * 4 + 1] = v;
        img.data[i * 4 + 2] = v;
        // curva suave (smoothstep) em vez de corte: as bordas somem sem serrilhado
        const a = Math.min(1, d * 1.4);
        img.data[i * 4 + 3] = Math.round(a * a * (3 - 2 * a) * 255);
      }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/** Brilho radial macio (fogo e clarões do Ultra+): branco no centro, some sem borda. */
export function glowTexture(): THREE.Texture {
  return cached('glow', () => {
    const size = 128;
    const [canvas, ctx] = canvasOf(size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,240,210,0.85)');
    g.addColorStop(0.6, 'rgba(255,190,120,0.3)');
    g.addColorStop(1, 'rgba(255,160,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/**
 * Flare de lente (08/12): raio horizontal fino e brilhante com halo curto, como o de uma lente anamórfica diante de
 * um clarão forte. Branco com o degradê na transparência, para ser tingido pela cor do sprite.
 */
export function streakTexture(): THREE.Texture {
  return cached('streak', () => {
    const w = 256;
    const h = 32;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = Math.abs(x / (w - 1) - 0.5) * 2;
        const v = Math.abs(y / (h - 1) - 0.5) * 2;
        // raio: cai devagar no comprimento e rápido na altura; núcleo: um ponto mais largo no centro
        const ray = Math.pow(1 - u, 2.2) * Math.exp(-v * v * 40);
        const core = Math.exp(-(u * u * 30 + v * v * 6));
        const a = Math.min(1, ray * 0.9 + core * 0.8);
        const i = (y * w + x) * 4;
        img.data[i] = 255;
        img.data[i + 1] = 255;
        img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(a * 255);
      }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/**
 * Pétala do clarão de boca (19/12): chama vista de lado, larga e quente na boca (esquerda, u = 0) e afinando em ponta
 * irregular para a frente. Branca com o degradê na transparência (o material dá a cor); usada em quads cruzados.
 */
export function muzzleFlameTexture(): THREE.Texture {
  return cached('muzzle-flame', () => {
    const w = 128;
    const h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1);
        const v = Math.abs(y / (h - 1) - 0.5) * 2;
        // perfil: abre logo depois da boca e afina até a ponta, com duas línguas (ondulação no comprimento)
        const width = Math.sin(Math.min(1, u * 3.2) * Math.PI * 0.5) * Math.pow(1 - u, 0.9) * (0.82 + 0.18 * Math.sin(u * 19));
        const edge = width > 0 ? 1 - Math.min(1, v / Math.max(width, 1e-3)) : 0;
        const a = Math.pow(Math.max(0, edge), 1.4) * Math.pow(1 - u, 0.6) + Math.exp(-(u * u * 60 + v * v * 8)) * 0.8;
        const i = (y * w + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(Math.min(1, a) * 255);
      }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/** Estrela do clarão de boca (19/12): o clarão visto de frente, núcleo redondo com cinco pontas finas e desiguais. */
export function muzzleStarTexture(): THREE.Texture {
  return cached('muzzle-star', () => {
    const size = 128;
    const [canvas, ctx] = canvasOf(size);
    const img = ctx.createImageData(size, size);
    const rays = [1, 0.7, 0.92, 0.6, 0.85];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = x / (size - 1) - 0.5;
        const dy = y / (size - 1) - 0.5;
        const r = Math.hypot(dx, dy) * 2;
        const ang = Math.atan2(dy, dx) + Math.PI;
        const k = (ang / (Math.PI * 2)) * rays.length;
        const ray = rays[Math.floor(k) % rays.length]!;
        const f = Math.abs((k % 1) - 0.5) * 2;
        const spike = Math.pow(f, 10) * Math.max(0, 1 - r / ray);
        const a = Math.min(1, Math.exp(-r * r * 22) + spike * 0.9 + Math.exp(-r * r * 5) * 0.25);
        const i = (y * size + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(a * 255);
      }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/**
 * Sombra macia no chão (07/12), para usar como `alphaMap`: o WebGL lê a máscara pelo canal verde, então o degradê é
 * de cinza sobre fundo preto opaco. A `glowTexture` (branca, com o degradê só na transparência) dava verde quase 1 em
 * todo o disco: a sombra dos aviões e do drone saía uma mancha escura uniforme, de borda dura.
 */
export function softShadowTexture(): THREE.Texture {
  return cached('soft-shadow', () => {
    const size = 64;
    const [canvas, ctx] = canvasOf(size);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgb(255,255,255)');
    g.addColorStop(0.35, 'rgb(225,225,225)');
    g.addColorStop(0.7, 'rgb(90,90,90)');
    g.addColorStop(1, 'rgb(0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
  });
}

/**
 * Sombras de nuvens do Ultra+: manchas grandes e macias, repetíveis, deslocadas pelo vento sobre
 * o mapa (canal R: 1 = sombra máxima).
 */
export function cloudShadowTexture(): THREE.Texture {
  return cached('cloud-shadow', () => {
    const size = 256;
    const [canvas, ctx] = canvasOf(size);
    const n = tileableFbm(size, 3, 5, 131);
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const t = Math.min(1, Math.max(0, (n[i]! - 0.52) / 0.22));
      const v = Math.round(t * t * (3 - 2 * t) * 255);
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  });
}

/**
 * Janelas industriais: caixilhos escuros em grade, vidros com reflexo variado, alguns
 * sujos ou quebrados. Multiplicado sobre o material de vidro (aplicação triplanar).
 */
export function windowTexture(size = 256): THREE.Texture {
  return cached(`window-${size}`, () => {
    const [canvas, ctx] = canvasOf(size);
    const rng = new Random(71);
    const n = 4;
    const cell = size / n;
    const frame = Math.max(2, size / 64);
    ctx.fillStyle = 'rgb(70,72,74)';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const r = rng.next();
        // vidro: tom claro (reflexo), médio, sujo ou quebrado (escuro)
        const v = r < 0.08 ? 40 : r < 0.25 ? 150 : r < 0.6 ? 205 : 235;
        const g = ctx.createLinearGradient(x * cell, y * cell, (x + 1) * cell, (y + 1) * cell);
        g.addColorStop(0, `rgb(${v},${v + 6},${v + 12})`);
        g.addColorStop(1, `rgb(${v * 0.78},${v * 0.82},${v * 0.88})`);
        ctx.fillStyle = g;
        ctx.fillRect(x * cell + frame, y * cell + frame, cell - frame * 2, cell - frame * 2);
        if (r < 0.08) {
          // estilhaços
          ctx.strokeStyle = 'rgba(200,205,210,0.6)';
          ctx.lineWidth = 1;
          for (let k = 0; k < 4; k++) {
            ctx.beginPath();
            ctx.moveTo(x * cell + cell / 2, y * cell + cell / 2);
            ctx.lineTo(x * cell + rng.next() * cell, y * cell + rng.next() * cell);
            ctx.stroke();
          }
        }
      }
    return toTexture(canvas, true);
  });
}
