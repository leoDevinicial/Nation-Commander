import { useEffect, useState } from 'react';
import { CAPITALS, greatWarOf } from '../../../shared/data/greatWar.ts';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { t, useLangStore } from '../../i18n/index.ts';
import { useNationalStore } from '../../state/useNationalStore.ts';
import { openingDate, useEpochStore } from './epoch.ts';

const SECONDS = 6.5;
/** Um dia de jogo dura cerca de um segundo: passado isso, a partida já andou e a abertura não cabe mais. */
const OPENING_DAYS = 40;
/** Aberturas já mostradas nesta visita (partida e época). */
const shown = new Set<string>();

/**
 * Abertura de cada guerra (25/12): faixas de cinema, a data, a capital e a câmera descendo devagar até ela. Só no
 * começo da época (quem volta no meio da partida cai direto no jogo) e some a qualquer toque ou tecla.
 */
export default function EpochOpening({ runtime, epoch, seed, countryId }: { runtime: GameRuntime; epoch: 1 | 2; seed: number; countryId: string }) {
  const lang = useLangStore((s) => s.lang);
  const since = useEpochStore((s) => s.since);
  const loaded = useNationalStore((s) => s.nations.length > 0);
  const [on, setOn] = useState(false);
  const key = `${seed}:${epoch}`;

  useEffect(() => {
    if (!loaded || shown.has(key)) return;
    if (useNationalStore.getState().day - since > OPENING_DAYS) return void shown.add(key);
    const close = () => setOn(false);
    const start = window.setTimeout(() => {
      shown.add(key);
      setOn(true);
      runtime.openingShot(SECONDS - 0.5);
    }, 30);
    const end = window.setTimeout(close, SECONDS * 1000);
    const skip = () => {
      runtime.endOpening();
      close();
    };
    // o clique que abriu a partida ainda pode estar chegando: a pele só escuta depois de um instante
    const events = ['pointerdown', 'keydown', 'wheel'] as const;
    const listen = window.setTimeout(() => events.forEach((e) => window.addEventListener(e, skip, { once: true, passive: true })), 500);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
      clearTimeout(listen);
      events.forEach((e) => window.removeEventListener(e, skip));
      close();
    };
  }, [loaded, key, since, runtime]);

  const g = greatWarOf(countryId);
  const place = CAPITALS[epoch].find((c) => c.key === g?.stage.key);
  return (
    <div className={`ep-opening ${on ? 'is-on' : ''}`} translate="no" aria-hidden={!on}>
      {on && (
        <div className="ep-opening-text" role="status">
          <p>{openingDate(epoch, lang)}</p>
          {g && place && (
            <span>
              {t(place.name)}, {t(g.stage.name)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
