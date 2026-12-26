import { useCallback, useEffect, useRef, useState } from 'react';
import { CAPITALS, greatWarByKey, greatWarOf } from '../../../shared/data/greatWar.ts';
import { t, useLangStore } from '../../i18n/index.ts';
import { gameClient } from '../../net/client.ts';
import { useNationalStore } from '../../state/useNationalStore.ts';
import { prefersReducedMotion } from '../../lib/graphics.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { Frame } from '../components/Frame.tsx';
import { markSceneSeen, prepareFilm } from './cinema.ts';
import { EpochCinema } from './EpochCinema.tsx';
import { EpochFacts } from './EpochFacts.tsx';
import { EpochFlag, flagIdOf } from './EpochFlag.tsx';
import { EpochSkip } from './EpochSkip.tsx';
import { LAST, TURN_SECONDS, TurnFilm, stepAt } from './turnFilm.ts';
import { say } from './historia.ts';
import { TURN_LABELS, TURN_STEPS } from './turnScript.ts';
import { endTurn, useMaySkip, useTurnStore } from './turnStore.ts';
import { loadWorldMap } from './worldMap.ts';

/**
 * Virada de 1914 para 1939 (25/12): escolha do país, quando há dois caminhos, e o filme de arquivo que se abre no jogo.
 * A cena no mapa-múndi entra no lugar dele com movimento reduzido, se o vídeo não tocar, e na revisão pela ficha do país.
 */
export default function EpochTurn() {
  const phase = useTurnStore((s) => s.phase);
  const [byMap, setByMap] = useState(() => useSettingsStore.getState().reducedMotion || prefersReducedMotion());
  const fail = useCallback(() => setByMap(true), []);
  // o filme já vem enquanto o jogador escolhe
  useEffect(() => {
    if (phase === 'choice' && !byMap) prepareFilm();
  }, [phase, byMap]);
  if (!phase) return null;
  if (phase === 'choice') return <Choice />;
  return phase === 'show' && !byMap ? <EpochCinema onFail={fail} /> : <Film key={phase} />;
}

function Choice() {
  const lang = useLangStore((s) => s.lang);
  const { options, until } = useTurnStore();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  if (!options.length)
    return (
      <div className="ep-turn-veil" translate="no">
        <Frame innerClassName="px-6 py-5">
          <p role="status" className="text-[15px] text-ink-200">
            {say(TURN_LABELS.wait, lang)} <span className="nc-num">{left} s</span>
          </p>
        </Frame>
      </div>
    );
  return (
    <div className="ep-turn-veil">
      <div role="dialog" aria-modal="true" aria-labelledby="ep-turn-ask" className="ep-choice scroll-thin">
        <h2 id="ep-turn-ask" translate="no">
          {say(TURN_LABELS.ask, lang)}
        </h2>
        <p className="ep-choice-why" translate="no">
          {say(TURN_LABELS.why, lang)}
        </p>
        <div className="ep-choice-two">
          {options.map((key) => {
            const nation = greatWarByKey(2, key)!;
            const stage = nation.choice?.key === key ? nation.choice : nation.stages[1];
            return (
              <Frame key={key} innerClassName="flex h-full flex-col p-5">
                <div className="flex items-start gap-4">
                  <EpochFlag id={flagIdOf(key)} epoch={2} width={118} />
                  <div className="min-w-0">
                    <h3 className="ep-name">{stage.name}</h3>
                    {stage.official !== stage.name && <p className="mt-1 text-sm text-ink-300">{stage.official}</p>}
                  </div>
                </div>
                <div className="ep-rule my-4" />
                <EpochFacts epoch={2} nation={nation} stage={stage} className="ep-choice-facts grid flex-1 content-start gap-x-5 gap-y-3 sm:grid-cols-2" />
                <button className="btn btn-primary mt-5 min-h-11 w-full" translate="no" onClick={() => gameClient.send({ t: 'epoch_path', key })}>
                  {say(key === 'AUT' ? TURN_LABELS.pickAUT : TURN_LABELS.pickHUN, lang)}
                </button>
              </Frame>
            );
          })}
        </div>
        <p className="ep-choice-left" translate="no">
          {say(TURN_LABELS.left, lang)} <span className="nc-num">{left} s</span>
        </p>
      </div>
    </div>
  );
}

const image = (src: string): Promise<HTMLImageElement> =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  });

/** Quanto a ficha final espera pelo jogador antes de abrir o mapa sozinha (a partida está parada para todos). */
const CARD_SECONDS = 14;

function Film() {
  const lang = useLangStore((s) => s.lang);
  const { phase, from, to } = useTurnStore();
  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  const [step, setStep] = useState(0);
  const [year, setYear] = useState(1914);
  const [failed, setFailed] = useState(false);
  const maySkip = useMaySkip('map');
  const cut = useRef(false);

  const finish = useCallback(() => {
    const live = useTurnStore.getState().phase === 'show';
    endTurn();
    if (!live) return;
    gameClient.send({ t: 'epoch_ready' });
    useNationalStore.getState().openGlobe(to);
  }, [to]);

  const skip = useCallback(() => {
    cut.current = true;
    clock.current = Math.max(clock.current, TURN_SECONDS);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a partida está parada: nenhum atalho dela responde por baixo da cena
      e.stopPropagation();
      if (e.code === 'Escape' || (e.code === 'Space' && !(e.target instanceof HTMLButtonElement))) {
        e.preventDefault();
        // na ficha do fim a tecla fecha; antes dela, quem cuida é o botão de pular
        if (!e.repeat && stepAt(clock.current).step === LAST) finish();
      } else if (e.repeat) e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [finish]);

  useEffect(() => {
    let raf = 0;
    let off = false;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    void Promise.all([
      loadWorldMap(1),
      loadWorldMap(2),
      image('/epoca/mapa-grao.webp').catch(() => null),
      image('/epoca/nuvens.webp').catch(() => null),
      document.fonts?.load('700 20px Besley'),
    ])
      .then(([old, now, grain, clouds]) => {
        const c = canvas.current;
        if (off || !c) return;
        const film = new TurnFilm(c, old, now, { grain: grain && c.getContext('2d')!.createPattern(grain, 'repeat'), clouds }, greatWarOf(to)?.stage.key ?? '', t, still);
        let prev = performance.now();
        const frame = (at: number) => {
          // aba escondida ou engasgo: a cena espera, sem pular
          clock.current += Math.min(0.1, Math.max(0, (at - prev) / 1000));
          prev = at;
          film.draw(clock.current);
          const s = stepAt(clock.current);
          setStep(s.step);
          if (s.step === LAST && !cut.current && useTurnStore.getState().phase === 'show') markSceneSeen('map');
          const [a, b] = [TURN_STEPS[Math.max(0, s.step - 1)]!.year, TURN_STEPS[Math.min(LAST - 1, s.step)]!.year];
          setYear(Math.round(a + (b - a) * Math.min(1, s.at / 1.3)));
          if (s.step === LAST && s.at > CARD_SECONDS) return finish();
          raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        if (import.meta.env.DEV) (window as unknown as { __turnClock?: typeof clock }).__turnClock = clock;
      })
      .catch(() => {
        // sem o mapa, fica só a ficha do país
        if (off) return;
        setFailed(true);
        setStep(LAST);
      });
    return () => {
      off = true;
      cancelAnimationFrame(raf);
    };
  }, [finish, to]);

  const s = TURN_STEPS[step];
  return (
    <div className="ep-film" role="dialog" aria-modal="true" aria-label={say(TURN_LABELS.replay, lang)} translate="no" data-phase={phase}>
      {!failed && <canvas ref={canvas} aria-hidden />}
      <div className="ep-film-shade" aria-hidden />
      {s ? (
        <>
          <div className="ep-film-text">
            <div className="ep-film-year">{year}</div>
            <div key={step} className="ep-film-say" aria-live="polite">
              <h2>{say(s.title, lang)}</h2>
              <p>{say(s.text, lang)}</p>
            </div>
          </div>
          {s.flag && (
            <div key={`f${step}`} className="ep-film-flags">
              <figure className="is-old">
                <EpochFlag id={s.flag.from[0]} epoch={1} width={112} />
                <figcaption>{t(s.flag.from[1])}</figcaption>
              </figure>
              <div className="is-new">
                {s.flag.to.map(([id, name]) => (
                  <figure key={name}>
                    <EpochFlag id={id} epoch={2} width={112} />
                    <figcaption>{t(name)}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          )}
          {maySkip && <EpochSkip onSkip={skip} />}
        </>
      ) : (
        <OwnNation from={from} to={to} onGo={finish} />
      )}
    </div>
  );
}

/** Fim da cena: o que mudou no país do jogador (nome, bandeira e capital). */
function OwnNation({ from, to, onGo }: { from: string; to: string; onGo: () => void }) {
  const lang = useLangStore((s) => s.lang);
  const [a, b] = [greatWarOf(from), greatWarOf(to)];
  if (!a || !b) return null;
  const capital = (e: 1 | 2, key: string) =>
    CAPITALS[e]
      .filter((c) => c.key === key)
      .map((c) => t(c.name))
      .join(', ');
  return (
    <div className="ep-own">
      <h2>{say(TURN_LABELS.yours, lang)}</h2>
      <div className="ep-own-two">
        <figure>
          <EpochFlag id={a.nation.id} epoch={1} width={150} />
          <figcaption>
            <span>1914</span>
            <b>{t(a.stage.name)}</b>
            <i>{capital(1, a.stage.key)}</i>
          </figcaption>
        </figure>
        <figure className="is-now">
          <EpochFlag id={flagIdOf(b.stage.key)} epoch={2} width={186} />
          <figcaption>
            <span>1939</span>
            <b>{t(b.stage.name)}</b>
            <i>{capital(2, b.stage.key)}</i>
          </figcaption>
        </figure>
      </div>
      <button className="btn btn-primary min-h-11 px-6" autoFocus onClick={onGo}>
        {say(TURN_LABELS.go, lang)}
      </button>
    </div>
  );
}
