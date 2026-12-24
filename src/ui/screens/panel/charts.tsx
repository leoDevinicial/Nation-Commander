import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Gráficos do painel (19/12): SVG próprio, sem biblioteca. Marcas finas, grade discreta, um eixo só, tooltip no hover e
 * cores fixas por série (validadas para o fundo escuro do painel: `node scripts/validate_palette.js` do guia de
 * visualização, CVD ΔE ≥ 12,8). Texto sempre nas tintas do tema, nunca na cor da série.
 */
export const SERIES = ['#338ced', '#e76624', '#00a888'] as const;
export const STATUS = { good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d' } as const;
const GRID = '#252d37';
const AXIS = '#3a4450';
const INK2 = '#9aa6b2';

/** Largura do contêiner (para o SVG ocupar o card). */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.floor(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Escala "bonita" do eixo: topo e 4 marcas redondas. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

const fmt = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10} mil` : String(Math.round(v * 10) / 10).replace('.', ','));

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = x > width - 170 ? x - 162 : x + 12;
  return (
    <div className="pointer-events-none absolute z-10 min-w-36 rounded-sm border border-white/10 bg-ink-950/95 px-2.5 py-1.5 text-xs shadow-lg" style={{ left, top: Math.max(0, y - 10) }}>
      {children}
    </div>
  );
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-300">
      {items.map((s) => (
        <span key={s.name} className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 rounded-full" style={{ background: s.color }} aria-hidden />
          {s.name}
        </span>
      ))}
    </div>
  );
}

export interface LineSeries {
  name: string;
  color: string;
  values: (number | null)[];
  /** Formata o valor no tooltip. */
  format?: (v: number) => string;
}

/** Linhas no tempo (um eixo só), com área leve quando há uma série e cursor com tooltip. */
export function LineChart({ labels, series, height = 190, area = series.length === 1 }: { labels: string[]; series: LineSeries[]; height?: number; area?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 36, r: 10, t: 10, b: 22 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const max = Math.max(0, ...series.flatMap((s) => s.values.filter((v): v is number => v !== null)));
  const ticks = niceTicks(max);
  const top = ticks.at(-1)!;
  const n = labels.length;
  const x = (i: number) => pad.l + (n <= 1 ? w / 2 : (i / (n - 1)) * w);
  const y = (v: number) => pad.t + h - (v / top) * h;
  const path = (vals: (number | null)[]) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null) return void (pen = false);
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 70))));
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - pad.l) / Math.max(1, w)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={series.map((s) => s.name).join(', ')}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={pad.l + w} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10.5} fill={INK2} className="nc-num">
              {fmt(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i === n - 1 || (i % every === 0 && n - 1 - i >= every * 0.7) ? (
            <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fontSize={10.5} fill={INK2}>
              {l}
            </text>
          ) : null,
        )}
        {area &&
          series.map((s) => {
            const pts = s.values.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean);
            if (pts.length < 2) return null;
            const first = s.values.findIndex((v) => v !== null);
            const last = s.values.length - 1 - [...s.values].reverse().findIndex((v) => v !== null);
            return <path key={s.name} d={`M${x(first)},${y(0)}L${pts.join('L')}L${x(last)},${y(0)}Z`} fill={s.color} opacity={0.12} />;
          })}
        {series.map((s) => (
          <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + h} stroke={INK2} strokeWidth={1} strokeDasharray="2 3" />
            {series.map((s) =>
              s.values[hover] === null || s.values[hover] === undefined ? null : <circle key={s.name} cx={x(hover)} cy={y(s.values[hover]!)} r={4} fill={s.color} stroke="#12171e" strokeWidth={2} />,
            )}
          </g>
        )}
      </svg>
      {hover !== null && (
        <Tooltip x={x(hover)} y={pad.t} width={width}>
          <div className="mb-1 text-ink-400">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-ink-300">
                <span className="inline-block size-2 rounded-full" style={{ background: s.color }} aria-hidden />
                {s.name}
              </span>
              <span className="nc-num text-ink-100">{s.values[hover] === null ? '—' : (s.format ?? fmt)(s.values[hover]!)}</span>
            </div>
          ))}
        </Tooltip>
      )}
    </div>
  );
}

/** Barras verticais (uma série), topo arredondado, 2 px de vão, tooltip por barra. */
export function BarChart({
  labels,
  values,
  color = SERIES[0],
  height = 170,
  format = fmt,
  labelEvery,
}: {
  labels: string[];
  values: number[];
  color?: string;
  height?: number;
  format?: (v: number) => string;
  labelEvery?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 36, r: 6, t: 10, b: 22 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const ticks = niceTicks(Math.max(0, ...values));
  const top = ticks.at(-1)!;
  const n = values.length;
  const slot = w / Math.max(1, n);
  const bw = Math.max(2, slot - 2);
  const y = (v: number) => pad.t + h - (v / top) * h;
  const every = labelEvery ?? Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 46))));
  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={height} onPointerLeave={() => setHover(null)} role="img">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={pad.l + w} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} />
            <text x={pad.l - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10.5} fill={INK2} className="nc-num">
              {fmt(t)}
            </text>
          </g>
        ))}
        {values.map((v, i) => {
          const x0 = pad.l + i * slot + 1;
          const bh = Math.max(0, y(0) - y(v));
          const r = Math.min(4, bw / 2, bh);
          return (
            <g key={i} onPointerEnter={() => setHover(i)}>
              <rect x={pad.l + i * slot} y={pad.t} width={slot} height={h} fill="transparent" />
              {bh > 0 && (
                <path
                  d={`M${x0},${y(0)}V${y(v) + r}Q${x0},${y(v)} ${x0 + r},${y(v)}H${x0 + bw - r}Q${x0 + bw},${y(v)} ${x0 + bw},${y(v) + r}V${y(0)}Z`}
                  fill={color}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              )}
              {(i % every === 0 || i === n - 1) && (
                <text x={x0 + bw / 2} y={height - 6} textAnchor="middle" fontSize={10.5} fill={INK2}>
                  {labels[i]}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <Tooltip x={pad.l + hover * slot + slot / 2} y={y(values[hover]!)} width={width}>
          <div className="text-ink-400">{labels[hover]}</div>
          <div className="nc-num text-ink-100">{format(values[hover]!)}</div>
        </Tooltip>
      )}
    </div>
  );
}

/** Lista com barra horizontal: rótulo, barra proporcional e valor (países, placas, motivos). */
export function BarList({
  rows,
  color = SERIES[0],
  format = fmt,
  empty = 'Sem dados no período.',
  wide = false,
}: {
  rows: { label: ReactNode; value: number; note?: string; color?: string }[];
  color?: string;
  format?: (v: number) => string;
  empty?: string;
  /** Rótulos longos: o nome ocupa mais espaço e quebra a linha em vez de cortar. */
  wide?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-xs text-ink-400">{empty}</p>;
  return (
    <ul className={`grid gap-x-3 gap-y-1.5 ${wide ? 'grid-cols-[minmax(0,15rem)_minmax(3rem,1fr)_auto]' : 'grid-cols-[minmax(0,10rem)_1fr_auto]'}`}>
      {rows.map((r, i) => (
        <li key={i} className="col-span-3 grid grid-cols-subgrid items-center text-xs">
          <span className={`text-ink-200 ${wide ? 'break-words' : 'truncate'}`} title={typeof r.label === 'string' ? r.label : undefined}>
            {r.label}
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-ink-800">
            <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? color }} />
          </span>
          <span className="nc-num text-right text-ink-100">
            {format(r.value)}
            {r.note && <span className="ml-1.5 text-ink-400">{r.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Linha mínima para o card de número (sem eixo; só a forma da tendência). */
export function Sparkline({ values, color = SERIES[0], width = 96, height = 28 }: { values: (number | null)[]; color?: string; width?: number; height?: number }) {
  const v = values.map((x) => x ?? 0);
  const max = Math.max(1, ...v);
  if (v.length < 2) return null;
  const pts = v.map((x, i) => `${((i / (v.length - 1)) * (width - 2) + 1).toFixed(1)},${(height - 2 - (x / max) * (height - 4)).toFixed(1)}`);
  return (
    <svg width={width} height={height} aria-hidden>
      <path d={`M1,${height - 1}L${pts.join('L')}L${width - 1},${height - 1}Z`} fill={color} opacity={0.14} />
      <path d={`M${pts.join('L')}`} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}
