/**
 * Esteira que circula inteira (Grande Guerra, 23/12, Renault FT-17). Nos tanques de hoje a saia lateral cobre a esteira e
 * bastam dois ramos que correm e uma volta parada nas pontas. Nos de 1917 ela fica toda à vista: aqui cada placa é uma
 * peça que anda pela volta completa, dobrando nas rodas, com as placas rígidas entre um pino e outro.
 *
 * A volta é a correia esticada em torno das rodas (`circles`, no plano x/y do lado do carro), no sentido anti-horário:
 * embaixo ela corre para a frente (+x) e em cima volta. `s` = distância ao longo da volta.
 */
export interface TrackLoop {
  /** Pontos da correia e a distância acumulada até cada um. */
  pts: readonly (readonly [number, number])[];
  acc: readonly number[];
  length: number;
  /** Placas na volta e o passo exato (a volta fecha sem sobra). */
  count: number;
  pitch: number;
}

/** Correia em torno das rodas (`[x, y, raio]`), com placas de passo próximo a `pitch`. */
export function trackLoop(circles: readonly (readonly [number, number, number])[], pitch: number): TrackLoop {
  const all: [number, number][] = [];
  for (const [x, y, r] of circles) for (let k = 0; k < 48; k++) all.push([x + Math.cos((k / 48) * Math.PI * 2) * r, y + Math.sin((k / 48) * Math.PI * 2) * r]);
  all.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  // envoltória convexa (cadeia monótona), anti-horária
  const half = (src: [number, number][]) => {
    const h: [number, number][] = [];
    for (const p of src) {
      while (h.length > 1) {
        const a = h[h.length - 2]!;
        const b = h[h.length - 1]!;
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break;
        h.pop();
      }
      h.push(p);
    }
    h.pop();
    return h;
  };
  const pts = [...half(all), ...half([...all].reverse())];
  const acc = [0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    acc.push(acc[i]! + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = acc[pts.length]!;
  const count = Math.round(length / pitch);
  return { pts, acc, length, count, pitch: length / count };
}

/** Ponto da correia na distância `s` (qualquer valor: dá a volta). */
export function loopPoint(l: TrackLoop, s: number, out: { x: number; y: number }): { x: number; y: number } {
  const d = ((s % l.length) + l.length) % l.length;
  let lo = 0;
  let hi = l.pts.length;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (l.acc[m]! <= d) lo = m;
    else hi = m;
  }
  const a = l.pts[lo]!;
  const b = l.pts[(lo + 1) % l.pts.length]!;
  const k = (d - l.acc[lo]!) / Math.max(1e-9, l.acc[lo + 1]! - l.acc[lo]!);
  out.x = a[0] + (b[0] - a[0]) * k;
  out.y = a[1] + (b[1] - a[1]) * k;
  return out;
}

const p0 = { x: 0, y: 0 };
const p1 = { x: 0, y: 0 };
/**
 * Placa `i` com o carro tendo andado `travel`: centro e ângulo em torno de z. A placa é modelada com a face de fora em −y.
 * Andar para a frente leva as placas de baixo para trás na mesma medida, então elas ficam paradas no chão.
 */
export function platePose(l: TrackLoop, i: number, travel: number, out: { x: number; y: number; angle: number }): void {
  const s = i * l.pitch - travel;
  loopPoint(l, s, p0);
  loopPoint(l, s + l.pitch, p1);
  out.x = (p0.x + p1.x) / 2;
  out.y = (p0.y + p1.y) / 2;
  out.angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
}
