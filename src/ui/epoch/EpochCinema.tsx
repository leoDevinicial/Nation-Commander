import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../../game/audio/AudioService.ts';
import { useLangStore } from '../../i18n/index.ts';
import { gameClient } from '../../net/client.ts';
import { CUES, FACETS, FILM_SOUND, GRAIN_END, STALL_MS, STILL, cueAt, drawFacets, dropFilm, facetsFor, markSceneSeen, takeFilm, type Facet } from './cinema.ts';
import { say } from './historia.ts';
import { TURN_LABELS } from './turnScript.ts';
import { endTurn, useMaySkip, useTurnStore } from './turnStore.ts';

/**
 * O filme da virada (25/12): imagens de arquivo de 1918 a 1939 que viram low poly e se abrem na capital do jogador. Se o
 * vídeo não tocar, `onFail` põe a cena do mapa-múndi no lugar.
 */
export function EpochCinema({ onFail }: { onFail: () => void }) {
  const lang = useLangStore((s) => s.lang);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  const [src] = useState(takeFilm);
  const [cue, setCue] = useState(-1);
  const [part, setPart] = useState<'grain' | 'clean' | 'facets' | 'open'>('grain');

  const maySkip = useMaySkip('film');
  const cut = useRef(false);

  /** Direto às facetas: o jogador pulou ou o vídeo travou no meio. */
  const skip = useCallback(() => {
    if (clock.current >= FACETS.from) return;
    cut.current = true;
    clock.current = FACETS.from;
    video.current?.pause();
    audio.endFilm(0.5);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // com o jogo já aberto, as teclas são dele de novo
      if (clock.current >= FACETS.full) return;
      e.stopPropagation();
      if (e.code === 'Escape' || (e.code === 'Space' && !(e.target instanceof HTMLButtonElement))) {
        e.preventDefault();
        if (maySkip) skip();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [skip, maySkip]);

  useEffect(() => {
    const v = video.current!;
    const c = canvas.current!;
    let raf = 0;
    let prev = performance.now();
    let moved = prev;
    let seen = 0;
    let opened = false;
    let facets: Facet[] = [];
    audio.beginFilm(FILM_SOUND);
    const play = () => void v.play().catch(() => undefined);
    play();
    // aba escondida: o navegador pode parar o vídeo; na volta ele segue de onde estava
    const back = () => {
      moved = performance.now();
      if (!document.hidden && clock.current < FACETS.from) play();
    };
    document.addEventListener('visibilitychange', back);

    const open = () => {
      opened = true;
      useTurnStore.setState({ open: true, still: false });
      gameClient.send({ t: 'epoch_ready' });
    };
    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
      prev = now;
      let t = clock.current;
      if (t < FACETS.from) {
        // o vídeo manda no relógio até as facetas; parado (rede), tudo espera por ele
        const at = v.currentTime;
        if (at !== seen) moved = now;
        else if (!document.hidden && now - moved > STALL_MS) {
          if (t < 5) return onFail();
          skip();
        }
        seen = at;
        t = Math.max(t, Math.abs(at - t) > 0.25 ? at : v.paused || v.readyState < 3 ? t : Math.min(at + 0.1, t + dt));
        if (clock.current < FACETS.from) clock.current = t;
        audio.syncFilm(v.paused || v.readyState < 3 ? null : at);
      } else clock.current += dt;
      t = clock.current;

      setCue(cueAt(t));
      setPart(t >= FACETS.full ? 'open' : t >= FACETS.from ? 'facets' : t >= GRAIN_END ? 'clean' : 'grain');
      const still = t >= STILL.from && t < STILL.to;
      if (!opened && useTurnStore.getState().still !== still) useTurnStore.setState({ still });
      if (t >= FACETS.from) {
        if (!facets.length) {
          if (!cut.current) markSceneSeen('film');
          const k = Math.min(1.5, devicePixelRatio);
          c.width = Math.round(innerWidth * k);
          c.height = Math.round(innerHeight * k);
          facets = facetsFor(c.width, c.height);
        }
        drawFacets(c.getContext('2d')!, facets, t);
        if (!opened && t >= FACETS.full) open();
        if (t >= FACETS.gone) {
          dropFilm();
          return endTurn();
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __film?: unknown }).__film = { clock, video: v };
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', back);
      v.pause();
      // terminou por inteiro: a cauda do som acaba já dentro do jogo
      audio.endFilm(clock.current >= FACETS.gone ? FILM_TAIL : 0.4);
      useTurnStore.setState({ still: false });
    };
  }, [onFail, skip]);

  const c = CUES[cue];
  return (
    <div
      className="ep-cinema"
      data-part={part}
      role={part === 'open' ? undefined : 'dialog'}
      aria-modal={part !== 'open'}
      aria-label={say(TURN_LABELS.replay, lang)}
      translate="no"
    >
      {part !== 'open' && (
        <div className="ep-cinema-box">
          <video ref={video} src={src} muted playsInline preload="auto" disablePictureInPicture aria-hidden tabIndex={-1} />
          {part === 'grain' && <div className="ep-cinema-grain" aria-hidden />}
          {c && (
            <div key={cue} className={`ep-cinema-say is-${c.at}`} style={{ '--d': `${c.to - c.from}s` } as React.CSSProperties} role="status">
              <h2>{say(c.text, lang)}</h2>
              {c.sub && <p>{say(c.sub, lang)}</p>}
            </div>
          )}
        </div>
      )}
      <canvas ref={canvas} aria-hidden />
      {maySkip && (part === 'grain' || part === 'clean') && (
        <button className="ep-film-skip" onClick={skip}>
          {say(TURN_LABELS.skip, lang)}
        </button>
      )}
    </div>
  );
}

/** Segundos de som que passam por cima do jogo já aberto. */
const FILM_TAIL = 60.5 - FACETS.gone;
