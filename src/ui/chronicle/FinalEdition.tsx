import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { MatchEndInfo } from '../../../shared/protocol.ts';
import { factionColor } from '../../game/factions.ts';
import { useLangStore } from '../../i18n/index.ts';
import { formatDuration } from '../../lib/format.ts';
import { useChronicleStore } from '../../state/useChronicleStore.ts';
import { say } from '../epoch/quad.ts';
import { buildEdition, drawEdition } from './edition.ts';
import { LABELS } from './headlines.ts';
import { useEscape } from './MatchPaper.tsx';
import './chronicle.css';

/** Edição do fim (27/12): a primeira página da partida, com os segredos de todos, feita para guardar e mostrar. */
export default function FinalEdition({ end, onClose }: { end: MatchEndInfo; onClose: () => void }) {
  const lang = useLangStore((s) => s.lang);
  const photo = useChronicleStore((s) => s.photo);
  const ed = useMemo(() => buildEdition(end, lang, formatDuration(end.durationSeconds)), [end, lang]);
  const [busy, setBusy] = useState(false);
  const pic = useRef<HTMLCanvasElement>(null);
  useEscape(onClose);
  // a letra do jornal só é baixada na Grande Guerra; aqui ela vale para qualquer partida
  useEffect(() => void import('@fontsource/besley/latin-700.css'), []);
  useEffect(() => {
    const c = pic.current;
    if (c && photo) c.getContext('2d')!.drawImage(photo, 0, 0);
  }, [photo]);

  const save = async () => {
    setBusy(true);
    try {
      await document.fonts.load('700 40px Besley').catch(() => undefined);
      const blob = await new Promise<Blob | null>((ok) => drawEdition(ed, photo).toBlob(ok, 'image/png'));
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'nations-commander-jornal.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fe-veil" onClick={onClose}>
      <div className="fe-wrap" role="dialog" aria-label={say(LABELS.final, lang)} translate="no" onClick={(e) => e.stopPropagation()}>
        <div className="fe-bar">
          <button className="btn inline-flex items-center gap-1.5" onClick={() => void save()} disabled={busy}>
            <Download size={16} aria-hidden /> {say(LABELS.save, lang)}
          </button>
          <button className="btn px-3" onClick={onClose} aria-label={say(LABELS.close, lang)}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="fe-sheet scroll-thin">
          <h1>{ed.title}</h1>
          <div className="fe-line">
            <span>{say(LABELS.final, lang)}</span>
            <span>{ed.date}</span>
            <span>{ed.duration}</span>
          </div>
          <h2 className="fe-lead">{ed.lead}</h2>
          {photo && (
            <>
              <canvas ref={pic} className="fe-photo" width={photo.width} height={photo.height} role="img" aria-label={say(LABELS.photo, lang)} />
              <p className="fe-cap">{say(LABELS.photo, lang)}</p>
            </>
          )}
          <div className="fe-cols">
            {ed.items.map((f) => (
              <article key={f.id}>
                <time>{f.date}</time>
                <h3>{f.head}</h3>
                {f.body && <p>{f.body}</p>}
              </article>
            ))}
          </div>
          {ed.troops.length > 0 && (
            <section className="fe-troops">
              <h2>{say(LABELS.troops, lang)}</h2>
              <ul>
                {ed.troops.map((l) => (
                  <li key={l.id} style={{ ['--nation' as string]: factionColor(l.slot) }}>
                    <b>{l.name}</b>
                    <p>{l.country}</p>
                    <p>{l.text}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

