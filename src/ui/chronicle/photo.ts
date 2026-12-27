const W = 1072;
const H = 460;

/** Foto de jornal do quadro que acabou de ser desenhado: recorte do meio em retícula de tinta sobre papel. */
export function newsPhoto(frame: HTMLCanvasElement): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx || !frame.width || !frame.height) return null;
  const k = Math.max(W / frame.width, H / frame.height);
  const w = W / k;
  const h = H / k;
  ctx.drawImage(frame, (frame.width - w) / 2, (frame.height - h) / 2, w, h, 0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  // contraste pelo que a cena tem (à noite a foto não sai toda preta)
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(d[i]! * 77 + d[i + 1]! * 150 + d[i + 2]! * 29) >> 8]!++;
  const at = (q: number): number => {
    let n = q * W * H;
    for (let v = 0; v < 256; v++) if ((n -= hist[v]!) <= 0) return v;
    return 255;
  };
  const lo = at(0.01);
  const span = Math.max(24, at(0.99) - lo);
  const dot = (Math.PI * 2) / 5.2;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const v = Math.min(1, Math.max(0, (((d[i]! * 77 + d[i + 1]! * 150 + d[i + 2]! * 29) >> 8) - lo) / span)) ** 0.85;
      // retícula a 45°
      const s = 0.25 * (Math.sin((x + y) * 0.7071 * dot) + Math.sin((x - y) * 0.7071 * dot)) + 0.5;
      const p = Math.min(1, Math.max(0, v * 1.15 + (s - 0.5) * 0.42 - 0.04));
      d[i] = 34 + p * 192;
      d[i + 1] = 29 + p * 187;
      d[i + 2] = 23 + p * 166;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}
