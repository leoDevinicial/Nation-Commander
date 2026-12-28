import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { FlaskConical, Globe, Hammer, Handshake, Landmark, LayoutGrid, type LucideIcon, Ship, X, Zap } from 'lucide-react';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { useEpoch } from '../epoch/epoch.ts';
import { EpochIcon, type EpochIconName } from '../epoch/EpochIcon.tsx';
import { useNationalStore } from '../../state/useNationalStore.ts';
import { haptic } from '../../lib/haptics.ts';

/**
 * Roda de ferramentas (HUD compacta, 21/11; maquete em `docs/ui_maquete`, imagens 12 a 19). Um botão no canto de
 * baixo à direita que abre, num arco, as ferramentas que antes ficavam espalhadas (Construir, Pesquisa, Nação,
 * Diplomacia, Comércio e Globo). Com algo selecionado, o cartão da seleção ocupa a parte de baixo e a roda recolhe (fica
 * menor e fechada). No toque (28/12) ela abre quando o dedo encosta, e dá para escorregar até a ferramenta e soltar, num gesto só. Os atalhos de teclado continuam (B constrói, G abre o painel nacional, Tab o globo).
 */
interface Tool {
  id: string;
  label: string;
  icon: LucideIcon;
  key?: string;
  tour?: string;
  run: (runtime: GameRuntime) => void;
}

const TOOLS: Tool[] = [
  { id: 'build', label: 'Construir', icon: Hammer, key: 'B', tour: 'build-button', run: (rt) => rt.openBuildMenu() },
  // 23/11: visão da rede elétrica (tecla P; era E até 06/12): estradas e construções com e sem luz, e o saldo de cada rede
  { id: 'power', label: 'Rede elétrica', icon: Zap, key: 'P', run: (rt) => void rt.togglePowerView() },
  { id: 'research', label: 'Pesquisa', icon: FlaskConical, run: () => useNationalStore.getState().openPanelAt('research') },
  { id: 'nation', label: 'Nação', icon: Landmark, key: 'G', run: () => useNationalStore.getState().openPanelAt('overview') },
  { id: 'diplomacy', label: 'Diplomacia', icon: Handshake, run: () => useNationalStore.getState().openPanelAt('diplomacy') },
  { id: 'trade', label: 'Comércio', icon: Ship, run: () => useNationalStore.getState().openPanelAt('trade') },
  // 22/11: o globo também na roda (no celular ele ficava atrás do botão da barra de cima, a dois toques)
  { id: 'globe', label: 'Globo', icon: Globe, key: 'Tab', run: () => useNationalStore.getState().openGlobe() },
];

/** Ferramenta → ícone maciço da interface de época (Grande Guerra). */
const EPOCH_TOOL: Record<string, EpochIconName> = { build: 'build', power: 'power', research: 'research', nation: 'nation', diplomacy: 'treaty', trade: 'trade', globe: 'globe' };

/** Posição de cada botão no arco de 90° (da esquerda para cima), a partir do centro do botão principal. */
function arc(k: number, n: number, r: number): { dx: number; dy: number } {
  const a = Math.PI + (k / (n - 1)) * (Math.PI / 2);
  return { dx: r * Math.cos(a), dy: r * Math.sin(a) };
}

export function ToolWheel({ runtime }: { runtime: GameRuntime }) {
  const [open, setOpen] = useState(false);
  const touch = useHudStore((s) => s.touchUi);
  const epoch = useEpoch();
  const busy = useHudStore((s) => s.selectedUnits.length > 0 || s.selectedBuilding !== null || s.inspected !== null || s.selectedCitizens !== null || s.mode.kind !== 'normal');
  // seleção nova recolhe a roda (o cartão aparece embaixo); ajuste durante a renderização, sem efeito
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (busy) setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const core = touch ? 54 : 64;
  const btn = touch ? 44 : 52;
  // raio que separa os rótulos (os de cima não se cruzam) e ainda cabe na altura de um celular deitado
  const radius = touch ? 174 : 204;
  const run = (t: Tool) => {
    setOpen(false);
    t.run(runtime);
  };

  // toque: encostar abre na hora; soltar em cima de uma ferramenta a escolhe; soltar no próprio botão deixa a roda aberta
  const [hot, setHot] = useState<number | null>(null);
  const press = useRef<{ wasOpen: boolean; hot: number | null } | null>(null);
  const swallow = useRef(false);
  const under = (e: ReactPointerEvent<HTMLButtonElement>): number | null => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    let best: number | null = null;
    let near = btn * 0.85;
    TOOLS.forEach((_, k) => {
      const { dx, dy } = arc(k, TOOLS.length, radius);
      const d = Math.hypot(x - dx, y - dy);
      if (d < near) {
        near = d;
        best = k;
      }
    });
    return best;
  };
  const slide = {
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      swallow.current = false;
      if (e.pointerType !== 'touch' || !e.isPrimary) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      press.current = { wasOpen: open, hot: null };
      if (!open) {
        setOpen(true);
        haptic('select');
      }
    },
    onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const p = press.current;
      if (!p) return;
      const k = under(e);
      if (k === p.hot) return;
      p.hot = k;
      setHot(k);
      if (k !== null) haptic('step');
    },
    onPointerUp: () => {
      const p = press.current;
      if (!p) return;
      press.current = null;
      swallow.current = true;
      setHot(null);
      if (p.hot !== null) run(TOOLS[p.hot]!);
      else if (p.wasOpen) setOpen(false);
    },
    onPointerCancel: () => {
      press.current = null;
      setHot(null);
    },
  };

  return (
    <div
      className={`tool-wheel pointer-events-auto absolute right-2 bottom-2 z-20 sm:right-3 sm:bottom-3 ${busy ? 'max-sm:portrait:bottom-[calc(var(--dock-h,0px)+0.75rem)]' : ''} ${busy && !open ? 'is-tucked' : ''}`}
      style={{ width: core, height: core }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {open && <div className="tool-wheel-scrim" onClick={() => setOpen(false)} aria-hidden />}
      {/* as ferramentas vêm antes do botão principal: com a roda aberta, o tutorial destaca o Construir */}
      {open &&
        TOOLS.map((t, k) => {
          const { dx, dy } = arc(k, TOOLS.length, radius);
          // os dois de cima levam o rótulo para cima (à esquerda, o do Comércio cairia sobre o ícone vizinho)
          const up = k >= TOOLS.length - 2;
          return (
            // o rótulo fica fora do botão: o recorte octogonal cortaria o texto
            <div key={t.id} className="tool-wheel-slot" style={{ width: btn, height: btn, left: core / 2 - btn / 2 + dx, top: core / 2 - btn / 2 + dy }}>
              <button className={`tool-wheel-item ${hot === k ? 'is-hot' : ''}`} onClick={() => run(t)} aria-label={t.label} title={t.key ? `${t.label} (${t.key})` : t.label} data-tour={t.tour}>
                {epoch ? <EpochIcon name={EPOCH_TOOL[t.id]!} size={touch ? 22 : 26} /> : <t.icon size={touch ? 20 : 22} aria-hidden />}
              </button>
              <span className={`tool-wheel-label ${up ? 'is-up' : ''}`} aria-hidden>
                {epoch && t.id === 'globe' ? 'Mapa' : t.label}
                {t.key && !touch && <kbd>{t.key}</kbd>}
              </span>
            </div>
          );
        })}
      <button
        className={`tool-wheel-core touch-none ${open ? 'is-open' : ''}`}
        {...slide}
        onClick={() => {
          // o clique que o navegador gera depois do toque já foi tratado ao soltar o dedo
          if (swallow.current) swallow.current = false;
          else setOpen(!open);
        }}
        aria-expanded={open}
        aria-label={open ? 'Fechar ferramentas' : 'Ferramentas: construir, pesquisa, nação, diplomacia, comércio e globo'}
        title={open ? 'Fechar' : 'Ferramentas'}
        data-tour={open ? undefined : 'build-button'}
      >
        {open ? <X size={touch ? 22 : 26} aria-hidden /> : epoch ? <EpochIcon name="tools" size={touch ? 28 : 34} /> : <LayoutGrid size={touch ? 24 : 28} strokeWidth={2.2} aria-hidden />}
      </button>
    </div>
  );
}
