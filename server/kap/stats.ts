/** Contas do Kaiser Analysis Panel (puras): mediana, comparação de versões e teste de grupo. */
export function quantile(v: readonly number[], p = 0.5): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo]! + (s[Math.min(s.length - 1, lo + 1)]! - s[lo]!) * (i - lo);
}
export const round = (v: number | null, d = 1): number | null => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);

const LF: number[] = [0];
function logFact(n: number): number {
  for (let i = LF.length; i <= n; i++) LF[i] = LF[i - 1]! + Math.log(i);
  return LF[n]!;
}
const logChoose = (n: number, k: number) => logFact(n) - logFact(k) - logFact(n - k);

/**
 * Teste exato de Fisher, um lado: a chance de um grupo de `size` pessoas ter `hit` ou mais afetados por puro acaso, se
 * `hits` dos `total` foram afetados. Vale para amostra pequena, que é o caso do jogo hoje.
 */
export function fisher(hit: number, size: number, hits: number, total: number): number {
  let p = 0;
  for (let k = hit; k <= Math.min(size, hits); k++) if (hits - k <= total - size) p += Math.exp(logChoose(size, k) + logChoose(total - size, hits - k) - logChoose(total, hits));
  return Math.min(1, p);
}

/** Chance de um problema que aparecia em `rate` dos relatórios ficar `n` relatórios sem aparecer, se ainda existisse. */
export const silence = (rate: number, n: number): number => (1 - Math.min(0.95, Math.max(0, rate))) ** n;

/** Mann-Whitney (aproximação normal): os valores de `b` são diferentes dos de `a`? Devolve o p de dois lados. */
export function mannWhitney(a: readonly number[], b: readonly number[]): number {
  const n = a.length;
  const m = b.length;
  if (!n || !m) return 1;
  const all = [...a.map((v) => ({ v, a: true })), ...b.map((v) => ({ v, a: false }))].sort((x, y) => x.v - y.v);
  let ra = 0;
  let ties = 0;
  for (let i = 0; i < all.length; ) {
    let j = i;
    while (j < all.length && all[j]!.v === all[i]!.v) j++;
    const rank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (all[k]!.a) ra += rank;
    ties += (j - i) ** 3 - (j - i);
    i = j;
  }
  const u = ra - (n * (n + 1)) / 2;
  const t = n + m;
  const sd = Math.sqrt(((n * m) / 12) * (t + 1 - ties / (t * (t - 1))));
  if (!(sd > 0)) return 1;
  const z = Math.max(0, Math.abs(u - (n * m) / 2) - 0.5) / sd;
  // cauda da normal (Abramowitz e Stegun 7.1.26)
  const x = z / Math.SQRT2;
  const q = 1 / (1 + 0.3275911 * x);
  return ((((1.061405429 * q - 1.453152027) * q + 1.421413741) * q - 0.284496736) * q + 0.254829592) * q * Math.exp(-x * x);
}
