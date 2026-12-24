import { AlertTriangle, CheckCircle2, Download, TrendingDown, TrendingUp, XCircle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Sparkline, STATUS } from './charts.tsx';

/** Peças comuns do Kaiser Analysis Panel: cards, números, estados e CSV. */
export const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** Número com uma casa e vírgula; "—" sem dado. */
export const dec = (v: number | null | undefined, unit = '') => (v === null || v === undefined ? '—' : `${String(Math.round(v * 10) / 10).replace('.', ',')}${unit}`);

export function duration(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min ${String(s).padStart(2, '0')} s`;
}

export const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('pt-BR'));
export const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');
export const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

/** Card do painel: fundo grafite, borda fina, título pequeno e ação opcional à direita. */
export function Card({
  title,
  icon: Icon,
  action,
  className = '',
  children,
  note,
}: {
  title?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
  note?: ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-md border border-white/[0.07] bg-ink-900/80 p-4 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex flex-wrap items-center gap-2">
          {Icon && <Icon size={15} className="text-ink-400" aria-hidden />}
          {title && <h2 className="text-[13px] font-semibold tracking-wide text-ink-100">{title}</h2>}
          {action && <div className="ml-auto flex items-center gap-2">{action}</div>}
        </header>
      )}
      {note && <p className="-mt-1.5 mb-3 text-xs text-ink-400">{note}</p>}
      {children}
    </section>
  );
}

/** Número principal com variação contra o período anterior e a forma da tendência. */
export function Kpi({
  label,
  value,
  note,
  delta,
  unit = '%',
  spark,
  color,
}: {
  label: string;
  value: string;
  note?: string;
  delta?: number | null;
  unit?: string;
  spark?: (number | null)[];
  color?: string;
}) {
  const up = delta !== null && delta !== undefined && delta > 0;
  const down = delta !== null && delta !== undefined && delta < 0;
  return (
    <section className="flex min-w-0 flex-col gap-1 rounded-md border border-white/[0.07] bg-ink-900/80 px-4 py-3">
      <span className="text-[11px] font-semibold tracking-[0.08em] text-ink-400 uppercase">{label}</span>
      <div className="flex items-end justify-between gap-2">
        <span className="nc-num text-[28px] leading-none font-semibold text-ink-100">{value}</span>
        {spark && <Sparkline values={spark} color={color} />}
      </div>
      <span className="flex items-center gap-1.5 text-xs text-ink-400">
        {delta !== null && delta !== undefined && (
          <span className={`flex items-center gap-0.5 font-semibold ${up ? 'text-[#53c556]' : down ? 'text-[#f18a59]' : 'text-ink-300'}`}>
            {up ? <TrendingUp size={12} aria-hidden /> : down ? <TrendingDown size={12} aria-hidden /> : null}
            {delta > 0 ? '+' : ''}
            {Math.round(delta)}
            {unit}
          </span>
        )}
        {note}
      </span>
    </section>
  );
}

/** Estado com ícone e rótulo (nunca só a cor). */
export function StatusPill({ level, children }: { level: 'good' | 'warning' | 'critical'; children: ReactNode }) {
  const Icon = level === 'good' ? CheckCircle2 : level === 'warning' ? AlertTriangle : XCircle;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-200">
      <Icon size={13} style={{ color: STATUS[level] }} aria-hidden />
      {children}
    </span>
  );
}

/** Baixa um CSV (separador ";" para abrir direto no Excel em português). */
export function downloadCsv(name: string, rows: (string | number | null)[][]): void {
  const csv = rows.map((r) => r.map((c) => (c === null ? '' : /[;"\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(';')).join('\n');
  const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CsvButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="flex items-center gap-1 rounded-sm border border-white/10 px-2 py-1 text-xs text-ink-300 hover:text-ink-100" onClick={onClick}>
      <Download size={12} aria-hidden />
      CSV
    </button>
  );
}
