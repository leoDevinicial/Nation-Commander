/**
 * Abertura jogável (29/12, `docs/ABERTURA_JOGAVEL.md`): a cena (o General Henderson, a cabo do rádio e o sargento, com o mapa entre eles), o cartão de cada ordem com a seta no
 * mapa e a escolha do fim. O passo vem do servidor; daqui só saem "cena vista", "mapa movido" e "continuar".
 */
import { Crosshair, GraduationCap, House, MouseRight, Pointer, Swords, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { countryName } from '../../../shared/data/countries.ts';
import { geoOf } from '../../../shared/data/geography.ts';
import { OPENING_STEPS, type OpeningStep, type OpeningView, type SceneShot } from '../../../shared/skirmish/opening.ts';
import { leaveMatch } from '../../app/nextMatch.ts';
import { audio, type Clip } from '../../game/audio/AudioService.ts';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { useLangStore } from '../../i18n/index.ts';
import { gameClient } from '../../net/client.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { markOpening, useOpeningStore } from '../../state/useOpeningStore.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { useSkirmishStore } from '../../state/useSkirmishStore.ts';
import { Frame } from '../components/Frame.tsx';
import { FieldPointer } from './FieldPointer.tsx';
import { OpeningSkip } from './OpeningSkip.tsx';
import { SCENE_CUE, SCENE_SPEAKER, sceneSecs, sceneVoice, stepSpeaker, stepVoice, type Speaker } from './openingVoice.ts';
import { Spotlight } from './Spotlight.tsx';

/** Ordens do meio: as que contam na barra do cartão. */
const ORDERS: readonly OpeningStep[] = OPENING_STEPS.filter((s) => s !== 'scene' && s !== 'choice');
/** `cue`: a legenda espera a voz. */
const SHOTS: { id: SceneShot; line: string; cue?: number }[] = [
  { id: 'greet', line: 'Comandante, bem-vindo.', cue: SCENE_CUE.greet },
  { id: 'home', line: 'Esta é sua nação.' },
  { id: 'alarm', line: 'Declararam guerra contra nós!', cue: SCENE_CUE.alarm },
  { id: 'enemy', line: '' },
  { id: 'post', line: 'Unidade pronta para o combate. Às ordens, comandante.', cue: SCENE_CUE.post },
  { id: 'army', line: '' },
];

/** Espera máxima pelos quadros firmes antes de começar a cena. */
const SETTLE_MS = 3000;

/** Toca a fala agora ou, com o som ainda travado pelo navegador, logo depois do primeiro toque. O rosto a diz de qualquer jeito. */
function useVoice(runtime: GameRuntime, key: string, clips: () => Clip[]): void {
  useEffect(() => {
    const list = clips();
    runtime.aideSay(list, useLangStore.getState().lang);
    if (audio.narrate(list.length ? list : null)) return;
    let spoke = false;
    let gone = false;
    const speak = () => (spoke ||= gone || audio.narrate(list));
    const retry = () => window.setTimeout(speak, 80);
    // o som pode estar acabando de ligar; se o navegador ainda não deixou, o próximo toque resolve
    const soon = window.setTimeout(speak, 350);
    window.addEventListener('pointerdown', retry, { once: true });
    window.addEventListener('keydown', retry, { once: true });
    return () => {
      gone = true;
      window.clearTimeout(soon);
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
    };
    // uma fala por passo: trocar de idioma no meio não a repete
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

export function OpeningOverlay({ runtime, view }: { runtime: GameRuntime; view: OpeningView }) {
  useEffect(() => markOpening(), []);
  useEffect(() => {
    runtime.wakeAudio();
    // o navegador liga o som logo depois do pedido: aí entram a música e o ambiente
    const id = window.setTimeout(() => runtime.wakeAudio(), 400);
    return () => window.clearTimeout(id);
  }, [runtime]);
  useEffect(
    () => () => {
      audio.narrate(null);
      runtime.aideSay([], '');
    },
    [runtime],
  );
  const onward = useCallback(() => leaveMatch(useOpeningStore.getState().battle ? 'skirmish' : null), []);
  return (
    <>
      {view.step === 'scene' ? view.scene && <Scene runtime={runtime} scene={view.scene} /> : view.step === 'choice' ? <Choice runtime={runtime} /> : <Order runtime={runtime} view={view} step={view.step} />}
      <div className={`op-bars ${view.step === 'scene' ? 'is-on' : ''}`} aria-hidden />
      {view.step !== 'choice' && <OpeningSkip onSkip={onward} place={view.step === 'scene' ? 'bar' : view.step === 'order' || view.step === 'look' ? 'top' : 'low'} />}
    </>
  );
}

/** O General Henderson recebe, a capital, a cabo avisa da guerra, o inimigo a caminho, o sargento responde e as tropas, com a câmera subindo até a vista de comando. */
function Scene({ runtime, scene }: { runtime: GameRuntime; scene: NonNullable<OpeningView['scene']> }) {
  const [shot, setShot] = useState(0);
  const country = useAppStore((s) => s.match?.players.find((p) => p.slot === s.match?.yourSlot)?.countryId ?? '');
  const done = useRef(false);
  const armed = useRef(false);
  const finish = useCallback(() => {
    if (done.current || !armed.current) return;
    done.current = true;
    runtime.endFilm();
    runtime.selectArmy();
    gameClient.send({ t: 'tutorial', skip: 'step' });
  }, [runtime]);

  // a cena começa quando a imagem já está andando: os primeiros quadros depois do carregamento ainda preparam o vídeo
  const [rolling, setRolling] = useState(false);
  useEffect(() => {
    let raf = 0;
    let quick = 0;
    let prev = performance.now();
    const since = prev;
    const frame = (now: number) => {
      quick = now - prev < 90 ? quick + 1 : 0;
      prev = now;
      if (quick >= 4 || now - since > SETTLE_MS) return setRolling(true);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!rolling) return;
    const secs = sceneSecs(useLangStore.getState().lang);
    runtime.openingFilm(scene, secs);
    gameClient.send({ t: 'tutorial', fact: 'scene_on' });
    let at = 0;
    const timers = SHOTS.map((s, i) => {
      const id = window.setTimeout(() => (i ? setShot(i) : undefined), at * 1000);
      at += secs[s.id];
      return id;
    });
    timers.push(window.setTimeout(finish, at * 1000));
    // o toque que fechou a tela anterior ainda pode estar chegando
    timers.push(window.setTimeout(() => (armed.current = true), 600));
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      // o servidor também encerra a cena que demora: o mapa volta de qualquer jeito
      runtime.endFilm();
    };
    // as tomadas saem do primeiro retrato da cena
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, finish, rolling]);
  const s = SHOTS[shot]!;
  // a fala entra um instante depois da imagem; a do cumprimento segue por cima do corte para a capital
  const [spoken, setSpoken] = useState<SceneShot | null>(null);
  useEffect(() => {
    if (!rolling || s.cue === undefined) return;
    const id = window.setTimeout(() => setSpoken(s.id), s.cue * 1000);
    return () => window.clearTimeout(id);
  }, [rolling, s]);
  useVoice(runtime, spoken ?? 'espera', () => (spoken ? sceneVoice(spoken) : []));

  // Enter ou espaço também assumem o comando; as outras teclas esperam a cena acabar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') return;
      e.stopPropagation();
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [finish]);

  return (
    <div className="op-scene pointer-events-auto absolute inset-0 z-[34]" onPointerDown={(e) => e.stopPropagation()} onClick={finish}>
      {/* com os rostos, só a primeira tomada abre do preto: daí em diante uma imagem se desfaz na outra */}
      <div key={runtime.smoothAide ? 0 : shot} className={`absolute inset-0 bg-ink-950 ${rolling ? 'op-cut' : ''}`} aria-hidden />
      {rolling && s.id === 'home' && (
        <div className="op-place absolute">
          <b>{geoOf(country)?.capital.name ?? countryName(country)}</b>
          <span>{countryName(country)}</span>
        </div>
      )}
      {rolling && s.line && (s.cue === undefined || spoken === s.id) && (
        <p key={s.id} className="op-line absolute" role="status">
          {s.cue !== undefined && SCENE_SPEAKER[s.id] && <SpeakerTag who={SCENE_SPEAKER[s.id]!} />}
          <span>{s.line}</span>
        </p>
      )}
    </div>
  );
}

function howTo(step: OpeningStep, touch: boolean, tapOrders: boolean): string {
  if (step === 'look') return touch ? 'Arraste o mapa com um dedo.' : 'Use W, A, S, D ou as setas do teclado.';
  if (step === 'reinforce') return touch ? 'Toque na Base Militar e, duas vezes, em Infantaria.' : 'Clique na Base Militar e, duas vezes, em Infantaria.';
  return !touch ? 'Clique no anel com o botão direito.' : tapOrders ? 'Toque no anel.' : 'Segure o dedo no anel.';
}

function Order({ runtime, view, step }: { runtime: GameRuntime; view: OpeningView; step: OpeningStep }) {
  const touch = useHudStore((s) => s.touchUi);
  const tapOrders = useSettingsStore((s) => s.tapOrders);
  const picked = useHudStore((s) => s.selectedUnits.length > 0);
  const atBarracks = useHudStore((s) => s.selectedBuilding?.type === 'barracks');
  const main = useSkirmishStore((s) => s.view);
  const mark = main?.marks[0] ?? null;
  const fights = step === 'order' || step === 'stand';
  useVoice(runtime, step, () => stepVoice(step, touch));

  // a câmera volta à base para os reforços e, com eles pedidos, às tropas
  const seen = useRef<OpeningStep | null>(null);
  useEffect(() => {
    if (!mark || seen.current === step) return;
    seen.current = step;
    if (step === 'reinforce') runtime.showPlace(mark.x, mark.y);
    if (step === 'stand') {
      runtime.selectArmy();
      runtime.frameArmy(mark.x, mark.y);
    }
  }, [step, mark, runtime]);

  // o mapa andou até o anel: o servidor só aceita isto neste passo
  const markRef = useRef(mark);
  useEffect(() => {
    markRef.current = mark;
  }, [mark]);
  useEffect(() => {
    if (step !== 'look') return;
    const cam = runtime.cameraCtl;
    const from = { x: cam.target.x, z: cam.target.z };
    const id = window.setInterval(() => {
      const m = markRef.current;
      if (!m || Math.hypot(cam.target.x - from.x, cam.target.z - from.z) < 5) return;
      const p = runtime.fieldPoint(m.x, m.y);
      if (Math.abs(p.x / window.innerWidth - 0.5) < 0.4 && Math.abs(p.y / window.innerHeight - 0.5) < 0.36) gameClient.send({ t: 'tutorial', fact: 'camera_moved' });
    }, 200);
    return () => window.clearInterval(id);
  }, [step, runtime]);

  if (!main) return null;
  const n = ORDERS.indexOf(step);
  const Hand: LucideIcon = touch ? Pointer : MouseRight;
  return (
    <>
      {mark && !(step === 'reinforce' && atBarracks) && <FieldPointer runtime={runtime} at={mark} label={step === 'look' ? 'Leve o mapa até aqui' : step === 'reinforce' ? 'Base Militar' : 'Mande as tropas para cá'} />}
      {step === 'reinforce' && atBarracks && <Spotlight anchors={['Infantaria']} />}
      <div className={`op-card absolute z-30 ${step === 'reinforce' || step === 'stand' ? 'is-low' : ''}`}>
        <Frame className="pointer-events-auto" innerClassName="space-y-2 p-3.5 [@media(max-height:520px)]:p-2.5" onPointerDown={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between gap-3">
            <span key={step} className="nc-title text-lg leading-tight">
              {main.title}
            </span>
            <span className="flex shrink-0 gap-1" role="img" aria-label={`${n + 1} de ${ORDERS.length}`}>
              {ORDERS.map((o, i) => (
                <span key={o} className={`h-2.5 w-1.5 -skew-x-12 ${i <= n ? 'bg-brass-400' : 'bg-white/15'}`} />
              ))}
            </span>
          </div>
          <p className="text-[15px] leading-snug text-ink-100" role="status">
            {main.text}
          </p>
          <p className={`flex items-center gap-2 text-[13px] leading-snug ${view.stuck ? 'text-signal-amber' : 'text-ink-300'}`}>
            {step === 'look' && !touch ? <Keys /> : <Hand size={18} className="shrink-0 text-brass-400" aria-hidden />}
            <span>{howTo(step, touch, tapOrders)}</span>
            {view.progress && (
              <span className="nc-num ml-auto text-ink-100">
                {view.progress.have}/{view.progress.need}
              </span>
            )}
          </p>
          {fights && !picked && (
            <button className="btn btn-primary min-h-9 w-full px-2 text-xs" onClick={() => runtime.selectArmy()}>
              <Crosshair size={14} aria-hidden /> Selecionar todas as tropas
            </button>
          )}
        </Frame>
        {runtime.hasAide && <Portrait runtime={runtime} who={stepSpeaker(step)} />}
      </div>
    </>
  );
}

/** Nome e posto de quem fala. */
function SpeakerTag({ who }: { who: Speaker }) {
  return (
    <span className="op-who">
      <b>{who.name}</b>
      <i>{who.post}</i>
    </span>
  );
}

/** Moldura do retrato de quem fala: vazada, porque o rosto é desenhado no canvas do mapa, embaixo dela. Só aparece enquanto ele fala. */
function Portrait({ runtime, who, hold = false }: { runtime: GameRuntime; who: Speaker; hold?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    runtime.aideFrame(ref.current, hold);
    return () => runtime.aideFrame(null);
  }, [runtime, hold]);
  return (
    <div ref={ref} className={`op-aide ${hold ? 'is-held' : ''}`} data-open="false" aria-hidden>
      <b>{who.name}</b>
    </div>
  );
}

/** As quatro teclas da câmera, desenhadas. */
function Keys() {
  return (
    <span className="op-keys" aria-hidden translate="no">
      {['W', 'A', 'S', 'D'].map((k) => (
        <b key={k}>{k}</b>
      ))}
    </span>
  );
}

/** Fim da abertura: seguir lutando, aprender a construir ou ir ao menu. */
function Choice({ runtime }: { runtime: GameRuntime }) {
  const main = useSkirmishStore((s) => s.view);
  useVoice(runtime, 'choice', () => stepVoice('choice', false));
  return (
    <div className={`op-choice pointer-events-auto absolute inset-0 z-40 flex items-center justify-center gap-3 p-4 ${runtime.hasAide ? 'has-aide' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      {runtime.hasAide && <Portrait runtime={runtime} who={stepSpeaker('choice')} hold />}
      <Frame className="relative w-full max-w-md" innerClassName="space-y-3 p-5 text-center">
        <div role="dialog" aria-label="Linha mantida" className="space-y-1.5">
          <h2 className="font-display text-3xl font-bold tracking-wider text-ink-100 uppercase">{main?.title}</h2>
          <p className="text-[15px] text-ink-200">{main?.text}</p>
        </div>
        <button className="btn btn-primary min-h-12 w-full text-base" onClick={() => gameClient.send({ t: 'tutorial', skip: 'step' })} autoFocus>
          <Swords size={18} aria-hidden /> Continuar a batalha
        </button>
        <div className="flex gap-2">
          <button className="btn min-h-11 flex-1 px-2 text-sm" onClick={() => leaveMatch('tutorial')}>
            <GraduationCap size={16} aria-hidden /> Aprender a construir
          </button>
          <button className="btn min-h-11 flex-1 px-2 text-sm" onClick={() => leaveMatch()}>
            <House size={16} aria-hidden /> Ir para o menu
          </button>
        </div>
      </Frame>
    </div>
  );
}
