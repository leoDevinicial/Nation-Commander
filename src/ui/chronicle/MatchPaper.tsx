import { useEffect } from 'react';
import { Newspaper, X } from 'lucide-react';
import type { Fact } from '../../../shared/sim/chronicle.ts';
import { factionColor } from '../../game/factions.ts';
import { useLangStore, type Lang } from '../../i18n/index.ts';
import { useChronicleStore } from '../../state/useChronicleStore.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { usePaperStore } from '../epoch/paperStore.ts';
import { say } from '../epoch/quad.ts';
import { factDate } from './date.ts';
import { headline, LABELS, sectionOf, SECTIONS } from './headlines.ts';
import './chronicle.css';

const SHOW_MS = 13_000;
/** Com outra na fila, esta fica menos tempo. */
const QUEUED_MS = 8_000;

/**
 * Jornalzinho da partida (27/12): uma manchete por vez ao lado do minimapa, de 1 a 2 minutos depois do fato. Nunca pausa
 * nem cobre alerta; clicar abre as anteriores. No jogo normal é um boletim da Sala de Situação; na Grande Guerra, papel.
 */
export function MatchPaper({ quiet, epoch }: { quiet: boolean; epoch: number }) {
  const lang = useLangStore((s) => s.lang);
  const fresh = useChronicleStore((s) => s.queue[0]);
  const waiting = useChronicleStore((s) => s.queue.length > 1);
  const any = useChronicleStore((s) => s.facts.length > 0);
  const open = useChronicleStore((s) => s.open);
  const { next, setOpen } = useChronicleStore.getState();
  // o jornal histórico e o da partida nunca aparecem um por cima do outro
  const historic = usePaperStore((s) => s.showing);
  const shown = !!fresh && !quiet && !historic && !open;

  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(next, waiting ? QUEUED_MS : SHOW_MS);
    return () => clearTimeout(id);
  }, [shown, fresh, waiting, next]);

  if (open) return <Archive lang={lang} epoch={epoch} onClose={() => setOpen(false)} />;
  if (quiet || historic) return null;
  if (!shown)
    return any ? (
      <button className={`mp-tab ${epoch ? 'is-paper' : ''}`} onClick={() => setOpen(true)} aria-label={say(LABELS.open, lang)} title={say(LABELS.open, lang)} translate="no">
        <Newspaper size={16} aria-hidden />
      </button>
    ) : null;
  return (
    <div key={fresh.id} className={`mp-new ${epoch ? 'is-paper' : ''}`} style={{ ['--nation' as string]: factionColor(fresh.s) }} role="status" translate="no">
      <button className="mp-hit" onClick={() => setOpen(true)} title={say(LABELS.open, lang)}>
        <span className="mp-mast">
          <b>{say(LABELS.paper, lang)}</b>
          <i>{factDate(fresh.day, fresh.e, lang)}</i>
        </span>
        <strong>{headline(fresh, lang)}</strong>
        <span className="mp-sec">{say(fresh.own ? LABELS.onlyYou : SECTIONS[sectionOf(fresh.k, fresh.x)], lang)}</span>
      </button>
      <button className="mp-x" onClick={next} aria-label={say(LABELS.close, lang)}>
        <X size={14} aria-hidden />
      </button>
    </div>
  );
}

/** Fecha com Escape sem deixar a tecla chegar ao jogo. */
export function useEscape(onClose: () => void): void {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [onClose]);
}

function Archive({ lang, epoch, onClose }: { lang: Lang; epoch: number; onClose: () => void }) {
  const facts = useChronicleStore((s) => s.facts);
  const notify = useSettingsStore((s) => s.matchNews);
  useEscape(onClose);
  const list = [...facts].reverse();
  return (
    <div className="mp-veil" onClick={onClose}>
      <section className={`mp-archive scroll-thin ${epoch ? 'is-paper' : ''}`} role="dialog" aria-label={say(LABELS.paper, lang)} translate="no" onClick={(e) => e.stopPropagation()}>
        <button className="mp-x" onClick={onClose} aria-label={say(LABELS.close, lang)}>
          <X size={18} aria-hidden />
        </button>
        <h2>{say(LABELS.paper, lang)}</h2>
        <p className="mp-note">{say(list.length ? LABELS.note : LABELS.empty, lang)}</p>
        <ol>
          {list.map((f) => (
            <Row key={f.id} f={f} lang={lang} />
          ))}
        </ol>
        <label className="mp-opt">
          <input type="checkbox" checked={notify} onChange={(e) => useSettingsStore.getState().update({ matchNews: e.target.checked })} />
          {say(LABELS.notify, lang)}
        </label>
      </section>
    </div>
  );
}

function Row({ f, lang }: { f: Fact; lang: Lang }) {
  return (
    <li style={{ ['--nation' as string]: factionColor(f.s) }}>
      <time>{factDate(f.day, f.e, lang)}</time>
      <h3>{headline(f, lang)}</h3>
      <span className="mp-sec">{say(f.own ? LABELS.onlyYou : SECTIONS[sectionOf(f.k, f.x)], lang)}</span>
    </li>
  );
}
