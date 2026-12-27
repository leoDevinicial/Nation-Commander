import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useLangStore } from '../../i18n/index.ts';
import type { Lang } from '../../i18n/translate.ts';
import { useNationalStore } from '../../state/useNationalStore.ts';
import { dayOf, epochDate, localDate, useEpochStore } from './epoch.ts';
import { LABELS, NEWS, say, type Issue } from './historia.ts';
import { usePaperStore } from './paperStore.ts';

const dateText = (epoch: 1 | 2, date: string, lang: Lang): string => {
  const d = epochDate(epoch, dayOf(epoch, date), 0);
  return localDate(`${d.day} ${d.month} ${d.year}`, lang);
};

/** Edições que já saíram até o dia de hoje da época. */
const issued = (epoch: 1 | 2, day: number): Issue[] => NEWS[epoch].filter((n) => dayOf(epoch, n.date) <= day);

const SHOW_MS = 14_000;
/** Com outra edição esperando, esta fica menos tempo (nunca o bastante para não dar para ler). */
const QUEUED_MS = 8_000;

/**
 * Jornal da época: quando o calendário da partida chega à data de um fato histórico, a edição aparece por alguns segundos
 * acima do minimapa. Nunca pausa nem cobre alerta; clicar abre o arquivo com todas as edições. São fatos da história real,
 * e a folha diz isso: o que acontece na partida continua nos avisos de sempre.
 */
export default function EpochPaper({ epoch, quiet }: { epoch: 1 | 2; quiet: boolean }) {
  const lang = useLangStore((s) => s.lang);
  const since = useEpochStore((s) => s.since);
  const day = useNationalStore((s) => s.day) - since;
  const { open, notify, setOpen, setNotify } = usePaperStore();
  const [queue, setQueue] = useState<readonly Issue[]>([]);
  const fresh = queue[0];
  const waiting = queue.length > 1;
  const next = () => setQueue((q) => q.slice(1));
  const last = useRef<{ epoch: number; day: number } | null>(null);

  useEffect(() => {
    const before = last.current;
    last.current = { epoch, day };
    // entrou no meio da partida ou trocou de época: o que já passou fica só no arquivo
    if (before && before.epoch !== epoch) setQueue([]);
    if (!before || before.epoch !== epoch || day <= before.day) return;
    const out = issued(epoch, day).filter((n) => dayOf(epoch, n.date) > before.day);
    // salto grande de datas (reconexão): só as duas últimas, o resto fica no arquivo
    if (out.length && usePaperStore.getState().notify) setQueue((q) => [...q, ...out.slice(-2)]);
  }, [epoch, day]);

  useEffect(() => {
    if (!fresh) return;
    const id = setTimeout(() => setQueue((q) => q.slice(1)), waiting ? QUEUED_MS : SHOW_MS);
    return () => clearTimeout(id);
  }, [fresh, waiting]);

  const showing = !!fresh && !quiet && !open;
  useEffect(() => {
    usePaperStore.setState({ showing });
    return () => usePaperStore.setState({ showing: false });
  }, [showing]);

  if (open) return <Archive epoch={epoch} day={day} lang={lang} notify={notify} setNotify={setNotify} onClose={() => setOpen(false)} />;
  if (!fresh || quiet) return null;
  return (
    <div key={fresh.date} className="ep-paper ep-paper-new" role="status" translate="no">
      <button className="ep-paper-hit" onClick={() => (setQueue([]), setOpen(true))} title={say(LABELS.open, lang)}>
        <Masthead date={dateText(epoch, fresh.date, lang)} lang={lang} />
        <strong>{say(fresh.head, lang)}</strong>
        <span>{say(fresh.body, lang)}</span>
      </button>
      <button className="ep-paper-x" onClick={next} aria-label={say(LABELS.close, lang)}>
        <X size={14} aria-hidden />
      </button>
    </div>
  );
}

function Masthead({ date, lang }: { date: string; lang: Lang }) {
  return (
    <span className="ep-mast">
      <b>{say(LABELS.masthead, lang)}</b>
      <i>
        <span>{say(LABELS.archive, lang)}</span>
        <span>{date}</span>
      </i>
    </span>
  );
}

function Archive({ epoch, day, lang, notify, setNotify, onClose }: { epoch: 1 | 2; day: number; lang: Lang; notify: boolean; setNotify: (v: boolean) => void; onClose: () => void }) {
  const list = useMemo(() => issued(epoch, day).reverse(), [epoch, day]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [onClose]);
  const [first, ...rest] = list;
  return (
    <div className="ep-paper-veil" onClick={onClose}>
      <section className="ep-paper ep-paper-full scroll-thin" role="dialog" aria-label={say(LABELS.paper, lang)} translate="no" onClick={(e) => e.stopPropagation()}>
        <button className="ep-paper-x" onClick={onClose} aria-label={say(LABELS.close, lang)}>
          <X size={18} aria-hidden />
        </button>
        <Masthead date={first ? dateText(epoch, first.date, lang) : ''} lang={lang} />
        <p className="ep-paper-note">{say(LABELS.notMatch, lang)}</p>
        {first ? (
          <article className="ep-lead">
            <h2>{say(first.head, lang)}</h2>
            <p>{say(first.body, lang)}</p>
          </article>
        ) : (
          <p className="ep-paper-none">{say(LABELS.empty, lang)}</p>
        )}
        {rest.length > 0 && (
          <div className="ep-cols">
            {rest.map((n) => (
              <article key={n.date + n.head[0]}>
                <time dateTime={n.date}>{dateText(epoch, n.date, lang)}</time>
                <h3>{say(n.head, lang)}</h3>
                <p>{say(n.body, lang)}</p>
              </article>
            ))}
          </div>
        )}
        <label className="ep-paper-opt">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          {say(LABELS.notify, lang)}
        </label>
      </section>
    </div>
  );
}
