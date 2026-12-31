import { Gamepad2, MessageSquare } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { GameRuntime } from '../../game/GameRuntime.ts';
import { gameClient, snapshotBuffer } from '../../net/client.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { turnsByTime } from '../../../shared/sim/epochClock.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { PROFILES, isTouchDevice, resolveFx } from '../../lib/graphics.ts';
import { keepAwake } from '../../lib/wakeLock.ts';
import { CommandPanel } from '../hud/CommandPanel.tsx';
import { MatchPaper } from '../chronicle/MatchPaper.tsx';
import { EventLog } from '../hud/EventLog.tsx';
import { Minimap } from '../hud/Minimap.tsx';
import { WorldAlerts } from '../hud/WorldAlerts.tsx';
import { GLOBAL_EVENTS } from '../../../shared/strategic/globalEvents.ts';
import { PauseMenu } from '../hud/PauseMenu.tsx';
import { ResultsOverlay } from '../hud/ResultsOverlay.tsx';
import { DefeatedOverlay } from '../hud/DefeatedOverlay.tsx';
import { TopBar } from '../hud/TopBar.tsx';
import { TouchToolbar } from '../hud/TouchToolbar.tsx';
import { RouteInspector } from '../hud/RouteInspector.tsx';
import { UpgradePanel } from '../hud/UpgradePanel.tsx';
import { FirstGoals } from '../hud/FirstGoals.tsx';
import { useGoalsShown } from '../../lib/firstGoals.ts';
import { MatchCover } from '../components/MatchCover.tsx';
import { SkirmishOverlay } from '../hud/SkirmishOverlay.tsx';
import { useSkirmishStore } from '../../state/useSkirmishStore.ts';
import { useOpeningStore } from '../../state/useOpeningStore.ts';
import { OPENING_STEPS } from '../../../shared/skirmish/opening.ts';
import { TutorialOverlay } from '../hud/TutorialOverlay.tsx';
import { GlobePanel } from '../geo/GlobePanel.tsx';
import { useEpoch } from '../epoch/epoch.ts';
import { useTurnStore } from '../epoch/turnStore.ts';
import { GiftDialog } from '../geo/GiftDialog.tsx';
import { WarDialog } from '../geo/WarDialog.tsx';
import { ChatBox } from '../components/ChatBox.tsx';
import { VoiceMini } from '../components/VoiceBar.tsx';
import { NationalPanel } from '../national/NationalPanel.tsx';
import { useNationalStore } from '../../state/useNationalStore.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { FullscreenPrompt } from '../components/FullscreenButton.tsx';
import { isGreatWarMatch, techText } from '../epoch/arsenal.ts';
import { audio } from '../../game/audio/AudioService.ts';
import { describeNationalEvent, makeNameOf } from '../../game/nationalText.ts';
import { battleSnapshotBuffer, useOpsStore } from '../../state/useOpsStore.ts';
import { OperationalMap } from '../geo/OperationalMap.tsx';
import { ToolWheel } from '../hud/ToolWheel.tsx';
import { PeaceAlert } from '../hud/PeaceAlert.tsx';
import { PowerAlert } from '../hud/PowerAlert.tsx';
import { GpuSlowAlert } from '../hud/GpuSlowAlert.tsx';
import { SpringPanel } from '../hud/SpringPanel.tsx';
import { CapitalAlert } from '../hud/CapitalAlert.tsx';
import { SuspendVote } from '../hud/SuspendVote.tsx';
import { reportDiag, setInMatch, useGfxHealth } from '../../lib/clientDiag.ts';
import { BattleBar, BattleLoading, BattlePrompt, OperationChip, OutcomeDialog } from '../hud/BattleHud.tsx';

/** Mapa-múndi da Grande Guerra (só baixado por quem usa a interface de época). */
const EpochMap = lazy(() => import('../epoch/EpochMap.tsx'));
const EpochPaper = lazy(() => import('../epoch/EpochPaper.tsx'));
const EpochOpening = lazy(() => import('../epoch/EpochOpening.tsx'));
const EpochTurn = lazy(() => import('../epoch/EpochTurn.tsx'));
const EpochCountdown = lazy(() => import('../epoch/EpochCountdown.tsx'));
const EpochArsenal = lazy(() => import('../epoch/EpochArsenal.tsx'));

/** Cobertura do carregamento: mesma frase de quando a tela do jogo é baixada, e esmaece quando a cena está pronta. */
function MatchLoading({ stage }: { stage: 'build' | 'warm' | 'open' }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (stage !== 'open') return;
    const id = window.setTimeout(() => setGone(true), 400);
    return () => window.clearTimeout(id);
  }, [stage]);
  if (gone && stage === 'open') return null;
  return <MatchCover part={stage === 'open' ? 1 : stage === 'warm' ? 0.9 : 0.33} done={stage === 'open'} />;
}

/** Cena que não abriu ou não voltou: de quanto em quanto tempo tentar de novo, e quantas vezes remontá-la. */
const SCENE_RETRY_MS = 4000;
const SCENE_TRIES = 3;

export function GameScreen() {
  const match = useAppStore((s) => s.match);
  const matchEnd = useAppStore((s) => s.matchEnd);
  const containerRef = useRef<HTMLDivElement>(null);
  const [runtime, setRuntime] = useState<GameRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  // a cena só aparece pronta (28/12): o carregamento pesado termina atrás desta cobertura, não com o jogo à vista
  const [openFor, setOpenFor] = useState<GameRuntime | null>(null);
  useEffect(() => runtime?.whenOpen(() => setOpenFor(runtime)), [runtime]);
  const open = runtime !== null && openFor === runtime;
  // o navegador recusou o 3D (30/12): tenta de novo sozinho, sem recarregar a página
  const [blocked, setBlocked] = useState(false);
  const [sceneTry, setSceneTry] = useState(0);
  const gfxFailed = useGfxHealth((s) => s.failed);
  const gfxReturning = useGfxHealth((s) => s.returning);
  const retry = (blocked || gfxFailed) && !matchEnd && sceneTry < SCENE_TRIES;
  useEffect(() => {
    if (!retry) return;
    const id = window.setInterval(() => {
      if (document.hidden || !webglAvailable()) return;
      useGfxHealth.setState({ failed: false, returning: false });
      setBlocked(false);
      setError(null);
      setSceneTry((n) => n + 1);
    }, SCENE_RETRY_MS);
    return () => window.clearInterval(id);
  }, [retry]);
  const [quitConfirm, setQuitConfirm] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const nationalOpen = useNationalStore((s) => s.panelOpen);
  const setNationalOpen = useNationalStore((s) => s.setPanelOpen);
  const nationalTab = useNationalStore((s) => s.panelTab);
  const touchUi = useHudStore((s) => s.touchUi);
  const goalsShown = useGoalsShown((s) => s.on);
  const globeOpen = useNationalStore((s) => s.globeOpen);
  // abertura de quem nunca jogou (29/12): a interface entra aos poucos, só o que o passo usa; 99 = partida comum, tudo à vista
  const inOpening = useOpeningStore((s) => s.on);
  const openingAt = useSkirmishStore((s) => (s.view ? (s.view.opening ? OPENING_STEPS.indexOf(s.view.opening.step) : 99) : 0));
  const stage = inOpening && match?.mode === 'skirmish' ? openingAt : 99;
  const epoch = useEpoch();
  const turning = useTurnStore((s) => s.phase !== null);
  // filme da virada: a abertura de 1939 já começa atrás dele, e a cena 3D para enquanto ele cobre a tela
  const filmOpen = useTurnStore((s) => s.open);
  const filmStill = useTurnStore((s) => s.still);
  const warTarget = useNationalStore((s) => s.warTarget);
  const giftTarget = useNationalStore((s) => s.giftTarget);
  // partida encerrada no meio da pilotagem do drone: volta para a câmera do mapa (e solta o cursor)
  useEffect(() => {
    if (matchEnd && runtime) runtime.matchOver();
  }, [matchEnd, runtime]);
  // o globo só é montado na primeira abertura e depois fica pausado em segundo plano
  const [globeMounted, setGlobeMounted] = useState(false);
  if (globeOpen && !globeMounted) setGlobeMounted(true);

  // batalha local de uma operação (Fase 8): segunda cena tática, criada ao entrar e mantida até o fim
  const battle = useOpsStore((s) => s.battle);
  const inBattle = useOpsStore((s) => s.inBattle);
  const opMap = useOpsStore((s) => s.opMap);
  const battleRef = useRef<HTMLDivElement>(null);
  const [battleRt, setBattleRt] = useState<GameRuntime | null>(null);
  const battleId = battle?.opId ?? null;
  const wantBattle = battleId !== null && (inBattle || battleRt !== null);
  useEffect(() => {
    if (!wantBattle || !battle || !battleRef.current) return;
    const settings = useSettingsStore.getState();
    let rt: GameRuntime | null = null;
    try {
      rt = new GameRuntime(
        battleRef.current,
        battle.match,
        gameClient,
        {
          profile: PROFILES[settings.quality],
          shadows: settings.shadows && PROFILES[settings.quality].shadows,
          panSpeed: settings.panSpeed,
          edgeScroll: settings.edgeScroll,
          adaptive: settings.adaptiveQuality,
          preset: settings.quality,
          fx: resolveFx(settings.quality, settings.imageFx),
          battle: { opId: battle.opId, biome: battle.sector.biome },
        },
        battleSnapshotBuffer.last?.opId === battle.opId ? battleSnapshotBuffer.last : null,
      );
      setBattleRt(rt);
      if (import.meta.env.DEV) (window as unknown as { __battle?: GameRuntime }).__battle = rt;
    } catch (err) {
      console.error(err);
      useOpsStore.getState().set({ inBattle: false });
    }
    return () => {
      rt?.dispose();
      setBattleRt(null);
    };
    // a cena depende só da batalha (não de cada atualização do resumo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battleId, wantBattle]);
  const battleActive = inBattle && battleRt !== null;
  // efeitos de imagem trocados nas Configurações durante a partida: o acabamento muda na hora (06/12)
  useEffect(
    () =>
      useSettingsStore.subscribe((s, prev) => {
        if (s.imageFx === prev.imageFx && s.quality === prev.quality) return;
        const fx = resolveFx(s.quality, s.imageFx);
        runtime?.setImageFx(fx);
        battleRt?.setImageFx(fx);
      }),
    [runtime, battleRt],
  );
  useEffect(() => {
    runtime?.setHudActive(!battleActive);
    runtime?.setSuspended(globeOpen || battleActive || filmStill);
    battleRt?.setHudActive(battleActive);
    battleRt?.setSuspended(!battleActive || globeOpen);
  }, [runtime, battleRt, battleActive, globeOpen, filmStill]);
  const active = battleActive ? battleRt : runtime;
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const fpv = useHudStore((s) => s.fpv);
  const droneTakeover = useHudStore((s) => s.droneTakeover);

  // eventos nacionais entram no painel de eventos da operação
  useEffect(() => {
    let seen = useNationalStore.getState().log.at(-1)?.id ?? 0;
    return useNationalStore.subscribe((s) => {
      const fresh = s.log.filter((l) => l.id > seen);
      if (!fresh.length) return;
      seen = fresh.at(-1)!.id;
      const match = useAppStore.getState().match;
      if (!match) return;
      const nameOf = makeNameOf(match.players, s.diplomacy?.nations ?? []);
      for (const l of fresh) {
        const d = describeNationalEvent(l.event, match.yourSlot, nameOf);
        if (d) useHudStore.getState().pushEvent({ tick: 0, text: d.text, tone: d.tone });
        // pesquisa própria concluída (08/11, feedback: "não ter que ficar abrindo a aba toda hora"): aviso no topo da tela
        if (l.event.type === 'research_completed' && l.event.slot === match.yourSlot) {
          const tech = techText(l.event.techId, isGreatWarMatch());
          useHudStore.getState().pushWorldAlert({ icon: 'research', title: 'Pesquisa concluída', text: tech.unlocks[0] ? `${tech.label} · ${tech.unlocks[0]}` : tech.label, tone: 'good' });
          audio.ui('success');
          audio.announce('research');
        }
        // evento global (23/11): faixa no topo para todos
        if (l.event.type === 'global_event' && l.event.phase === 'start') {
          const g = GLOBAL_EVENTS[l.event.id];
          useHudStore.getState().pushWorldAlert({ icon: 'global', title: g.label, text: g.description, tone: 'warn' });
          audio.ui('alert');
        }
        // encontro no mapa (06/11): primeira vez que vemos essa nação — a diplomacia com ela fica liberada
        if (l.event.type === 'diplomacy' && l.event.event.type === 'discovered' && l.event.event.via === 'teatro' && l.event.event.by === match.yourSlot) {
          audio.announce('contact');
          useHudStore.getState().pushWorldAlert({
            icon: 'contact',
            title: 'Contato estabelecido',
            text: `Você estabeleceu contato com ${nameOf(l.event.event.target)}`,
            tone: 'info',
            sub: 'Agora dá para negociar, propor pacto ou aliança — ou declarar guerra.',
          });
        }
        // satélite próprio em órbita: grande momento na faixa cinematográfica (Sala de Situação, 05/11)
        if (l.event.type === 'satellite' && l.event.slot === match.yourSlot) {
          audio.announce('satellite');
          useHudStore.getState().pushWorldAlert({
            icon: 'satellite',
            title: 'Programa Espacial',
            text: 'Satélite em órbita',
            tone: 'info',
            big: true,
            sub: 'O mapa inteiro fica visível em tempo real — só as minas continuam escondidas. Aprovação em alta.',
          });
        }
      }
    });
  }, []);

  // assessor (08/11): proposta de pacto recebida e caixa do país entrando no vermelho
  useEffect(() => {
    const mineSlot = () => useAppStore.getState().match?.yourSlot ?? -1;
    const offersTo = (s: ReturnType<typeof useNationalStore.getState>) => new Set((s.diplomacy?.pacts?.offers ?? []).filter((o) => o.to === mineSlot()).map((o) => o.id));
    const fundOf = (s: ReturnType<typeof useNationalStore.getState>) => s.nations.find((n) => n.slot === mineSlot())?.works.fundUsd ?? null;
    let offers = offersTo(useNationalStore.getState());
    let fund = fundOf(useNationalStore.getState());
    return useNationalStore.subscribe((s) => {
      const now = offersTo(s);
      if ([...now].some((id) => !offers.has(id))) audio.announce('pact_offer');
      offers = now;
      const f = fundOf(s);
      if (f !== null && f < 0 && (fund === null || fund >= 0)) audio.announce('cash');
      fund = f;
    });
  }, []);

  useEffect(() => {
    if (!match || !containerRef.current) return;
    const settings = useSettingsStore.getState();
    let rt: GameRuntime | null = null;
    try {
      rt = new GameRuntime(
        containerRef.current,
        match,
        gameClient,
        {
          profile: PROFILES[settings.quality],
          shadows: settings.shadows && PROFILES[settings.quality].shadows,
          panSpeed: settings.panSpeed,
          edgeScroll: settings.edgeScroll,
          adaptive: settings.adaptiveQuality,
          preset: settings.quality,
          fx: resolveFx(settings.quality, settings.imageFx),
        },
        snapshotBuffer.last,
      );
      setRuntime(rt);
      if (import.meta.env.DEV) (window as unknown as { __runtime?: GameRuntime }).__runtime = rt;
    } catch (err) {
      console.error(err);
      // 09/12: qualquer falha ao montar a cena aparecia como "WebGL" (e o único botão rendia a nação). Agora o erro vai
      // ao diagnóstico e só culpa o WebGL quando o navegador de fato não abre um contexto.
      reportDiag('error', `cena da partida: ${err instanceof Error ? `${err.message} ${err.stack?.split('\n')[1]?.trim() ?? ''}` : String(err)}`);
      const works = webglAvailable();
      setBlocked(!works);
      setError(
        works
          ? 'A cena da partida falhou ao carregar. Recarregue para voltar à mesma partida: sua nação continua no jogo.'
          : 'O navegador não abriu os gráficos 3D. Isso acontece por um ou dois minutos quando a placa de vídeo reinicia: o jogo tenta de novo sozinho, e sua nação continua na partida. Se não voltar, verifique se a aceleração de hardware está ativa.',
      );
    }
    return () => {
      rt?.dispose();
      setRuntime(null);
    };
    // a virada de era troca os países da mesma partida: a cena continua, só as fardas e os veículos mudam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.spawns, sceneTry]);
  const players = match?.players;
  useEffect(() => {
    if (runtime && players) runtime.setCountries(players);
  }, [runtime, players]);

  // atalhos da tela: F10 menu, M liga/desliga a música, Enter chat, G painel nacional, Tab globo (Esc fica com a cena: cancela o modo ou a seleção)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'F10') {
        e.preventDefault();
        setMenuOpen((v) => !v);
      } else if (e.code === 'Enter' && !(e.target instanceof HTMLInputElement) && useHudStore.getState().mode.kind !== 'road') {
        setChatOpen(true);
      } else if (e.code === 'KeyM' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        const st = useSettingsStore.getState();
        st.update({ musicMuted: !st.musicMuted });
      } else if (e.code === 'KeyG' && !(e.target instanceof HTMLInputElement)) {
        const st = useNationalStore.getState();
        st.setPanelOpen(!st.panelOpen);
      } else if (e.code === 'Tab' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        const st = useNationalStore.getState();
        if (st.globeOpen) st.closeGlobe();
        else st.openGlobe();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Esc fecha a camada de cima (menu → globo → painel nacional) antes de chegar à cena; o mapa
  // operacional trata o próprio Esc. Fase de captura: a cena não cancela a seleção ao mesmo tempo.
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useOpsStore.getState().opMap !== null) return;
      const st = useNationalStore.getState();
      if (menuOpen) setMenuOpen(false);
      else if (st.globeOpen) st.closeGlobe();
      else if (st.panelOpen) st.setPanelOpen(false);
      else return;
      e.stopPropagation();
    };
    window.addEventListener('keydown', onEsc, true);
    return () => window.removeEventListener('keydown', onEsc, true);
  }, [menuOpen]);

  // diagnóstico (21/11): marca a partida aberta nesta página, para saber se ela morrer no meio
  useEffect(() => {
    setInMatch(true);
    const sleep = isTouchDevice() ? keepAwake() : null;
    return () => {
      setInMatch(false);
      sleep?.();
    };
  }, []);

  if (!match) return null;

  return (
    // `notranslate`: o tradutor do navegador congelava os números do painel e quebrava a tela (22/12); o jogo tem os
    // próprios idiomas. Não usar `translate="no"` aqui: desligaria a tradução do próprio jogo (`i18n/dom.ts`)
    <div className={`notranslate in-match relative h-full w-full overflow-hidden ${reducedMotion ? 'reduce-motion' : ''}`}>
      <div ref={containerRef} className="absolute inset-0" />
      <div ref={battleRef} className={`absolute inset-0 ${battleActive ? '' : 'pointer-events-none invisible'}`} aria-hidden={!battleActive} />
      {/* troca de cena (teatro ↔ batalha): esmaecimento curto, sem salto brusco */}
      {battleRt && <div key={battleActive ? 'battle' : 'theater'} className="scene-fade pointer-events-none absolute inset-0 z-[35] bg-ink-950" aria-hidden />}
      {inBattle && battle && <BattleLoading runtime={battleRt} />}
      {!error && <MatchLoading stage={open ? 'open' : runtime ? 'warm' : 'build'} />}
      {/* de volta à tela sem a imagem (30/12): cobre até ela voltar inteira */}
      {gfxReturning && !error && !gfxFailed && <MatchCover part={0.9} />}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink-950/90 p-8 text-center">
          <div className="panel max-w-md p-6">
            <p className="mb-4">{error}</p>
            <button className="btn btn-primary w-full" onClick={() => location.reload()} autoFocus>
              Recarregar
            </button>
            {/* abandonar rende a nação: só depois de confirmar (antes era o único botão da tela) */}
            {quitConfirm ? (
              <div className="mt-3 flex gap-2">
                <button
                  className="btn btn-danger flex-1"
                  onClick={() => (gameClient.send({ t: 'surrender' }) ? undefined : useAppStore.setState({ screen: 'menu', match: null, matchEnd: null, room: null, chat: [] }))}
                >
                  Sim, abandonar
                </button>
                <button className="btn flex-1" onClick={() => setQuitConfirm(false)}>
                  Cancelar
                </button>
              </div>
            ) : (
              <button className="btn mt-3 w-full" onClick={() => setQuitConfirm(true)}>
                Abandonar partida (conta como derrota)
              </button>
            )}
          </div>
        </div>
      )}
      {runtime && !fpv && droneTakeover && !battleActive && (
        <button
          className="btn btn-primary absolute top-28 left-1/2 z-30 -translate-x-1/2 px-3 py-2 text-sm shadow-lg"
          onClick={() => runtime.takeDrone(droneTakeover.id)}
          title="Pilote o drone em primeira pessoa até o alvo"
        >
          <Gamepad2 size={16} className="inline-block align-[-3px]" aria-hidden /> Assumir o drone (T) · {droneTakeover.left}s
        </button>
      )}
      {runtime && active && !fpv && (
        <>
          {open && epoch > 0 && !globeOpen && (!turning || filmOpen) && !battleActive && (
            <Suspense fallback={null}>
              <EpochOpening runtime={runtime} epoch={epoch as 1 | 2} seed={match.seed} countryId={match.players.find((p) => p.slot === match.yourSlot)?.countryId ?? ''} />
            </Suspense>
          )}
          {epoch > 0 && turnsByTime(match.mode) && (
            <Suspense fallback={null}>
              <EpochCountdown epoch={epoch as 1 | 2} quiet={globeOpen || nationalOpen || battleActive} turning={turning} />
              {epoch === 2 && !turning && !globeOpen && !nationalOpen && !battleActive && <EpochArsenal seed={match.seed} />}
            </Suspense>
          )}
          {battleActive && !globeOpen ? <BattleBar runtime={active} /> : stage >= 3 && <TopBar runtime={runtime} onMenu={() => setMenuOpen(true)} canControlSpeed={match.canControlSpeed} />}
          {!battleActive && !globeOpen && !nationalOpen && <OperationChip />}
          {!battleActive && !opMap && <BattlePrompt />}
          {epoch ? (
            globeOpen && (
              <Suspense fallback={null}>
                <EpochMap key={epoch} epoch={epoch} onClose={() => useNationalStore.getState().closeGlobe()} />
              </Suspense>
            )
          ) : (
            globeMounted && <GlobePanel visible={globeOpen} onClose={() => useNationalStore.getState().closeGlobe()} />
          )}
          {epoch > 0 && (
            <Suspense fallback={null}>
              <EpochPaper epoch={epoch as 1 | 2} quiet={globeOpen || nationalOpen || battleActive} />
            </Suspense>
          )}
          {turning && (
            <Suspense fallback={null}>
              <EpochTurn />
            </Suspense>
          )}
          {match.mode !== 'tutorial' && match.mode !== 'skirmish' && <MatchPaper epoch={epoch} quiet={globeOpen || nationalOpen || battleActive || turning || matchEnd !== null} />}
          {stage === 99 && <EventLog low={match.mode === 'skirmish' || goalsShown} />}
          {stage === 99 && <WorldAlerts />}
          <SuspendVote />
          {/* na escolha final o painel sai: no celular deitado ele cobria o retrato de quem fala */}
          {!globeOpen && stage >= 1 && stage !== OPENING_STEPS.indexOf('choice') && (
            // HUD compacta (21/11): minimapa à esquerda, cartão da seleção ao lado (só com algo selecionado) e a roda de
            // ferramentas no canto direito (a folga à direita é dela)
            <div className="hud-dock pointer-events-none absolute right-[4.5rem] bottom-2 left-2 flex items-end gap-2 max-sm:portrait:right-2 max-sm:portrait:flex-col max-sm:portrait:items-stretch sm:right-[5.5rem] sm:bottom-3 sm:left-3 sm:gap-3">
              {stage >= 2 && <Minimap key={battleActive ? 'b' : 't'} runtime={active} />}
              <CommandPanel runtime={active} />
              {!battleActive && <SpringPanel runtime={runtime} />}
            </div>
          )}
          {!globeOpen && !nationalOpen && !battleActive && stage === 99 && <ToolWheel runtime={runtime} />}
          {!globeOpen && !nationalOpen && !battleActive && !fpv && (
            <div className="pointer-events-none absolute top-28 right-2 z-20 flex w-[min(20rem,calc(100vw-1rem))] flex-col gap-2 sm:top-24 sm:right-3">
              <PeaceAlert mySlot={match.yourSlot} nameOf={makeNameOf(match.players, [])} />
              <PowerAlert runtime={runtime} />
            </div>
          )}
          {!globeOpen && !nationalOpen && stage === 99 && <GpuSlowAlert runtime={runtime} />}
          {!globeOpen && !battleActive && <CapitalAlert runtime={runtime} />}
          {touchUi && !nationalOpen && !globeOpen && stage === 99 && <TouchToolbar runtime={active} />}
          {!nationalOpen && !globeOpen && !battleActive && <RouteInspector />}
          {touchUi && !nationalOpen && !globeOpen && !menuOpen && stage === 99 && <FullscreenPrompt lowRoom={match.mode === 'skirmish'} />}
          {!globeOpen && !nationalOpen && !battleActive && <UpgradePanel runtime={runtime} />}
          {opMap !== null && <OperationalMap runtime={runtime} target={opMap} />}
          <OutcomeDialog />
          {nationalOpen && <NationalPanel key={nationalTab ?? 'painel'} onClose={() => setNationalOpen(false)} />}
          {chatOpen && (
            <div className="absolute top-15 right-2 z-30 w-72 max-w-[calc(100vw-16px)] sm:top-14 sm:right-3">
              <ChatBox compact />
              <button className="btn mt-1 px-2 py-1 text-xs" onClick={() => setChatOpen(false)}>
                Fechar Chat
              </button>
            </div>
          )}
          {warTarget !== null && (
            <WarDialog
              target={warTarget}
              mySlot={match.yourSlot}
              nameOf={makeNameOf(match.players, useNationalStore.getState().diplomacy?.nations ?? [])}
              onClose={() => useNationalStore.getState().setWarTarget(null)}
              onConfirm={() => {
                gameClient.send({ t: 'national', cmd: { type: 'diplomacy', action: { type: 'declare_war', target: warTarget } } });
                useNationalStore.getState().setWarTarget(null);
              }}
            />
          )}
          {giftTarget !== null && (
            <GiftDialog
              ally={giftTarget}
              mySlot={match.yourSlot}
              nameOf={makeNameOf(match.players, useNationalStore.getState().diplomacy?.nations ?? [])}
              onClose={() => useNationalStore.getState().setGiftTarget(null)}
              onSend={(items, mode) => {
                runtime.send({ type: 'trade_gift', to: giftTarget, items, mode });
                useNationalStore.getState().setGiftTarget(null);
              }}
              onSendMoney={(usd) => {
                gameClient.send({ t: 'national', cmd: { type: 'diplomacy', action: { type: 'send_money', partner: giftTarget, usd } } });
                useNationalStore.getState().setGiftTarget(null);
              }}
            />
          )}
          {!chatOpen && !nationalOpen && !globeOpen && stage === 99 && (
            <div className="absolute top-15 right-2 flex items-center gap-1 sm:top-14 sm:right-3">
              <VoiceMini />
              <button className="btn hud-chat px-2 py-1 text-xs" onClick={() => setChatOpen(true)} title="Chat (Enter)" aria-label="Chat">
                <MessageSquare size={15} aria-hidden />
              </button>
            </div>
          )}
          {open && match.mode === 'tutorial' && !matchEnd && !battleActive && <TutorialOverlay runtime={runtime} />}
          {open && match.mode === 'skirmish' && !matchEnd && !battleActive && <SkirmishOverlay runtime={runtime} />}
          {open && match.mode === 'vs_ai' && !matchEnd && !battleActive && !globeOpen && !nationalOpen && <FirstGoals runtime={runtime} />}
          {menuOpen && !matchEnd && <PauseMenu runtime={runtime} onClose={() => setMenuOpen(false)} />}
        </>
      )}
      {match && <DefeatedOverlay mySlot={match.yourSlot} />}
      {matchEnd && <ResultsOverlay />}
      {gfxFailed && !matchEnd && (
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-ink-950/85 p-4">
          <div className="panel w-full max-w-md p-6 text-center" role="alertdialog" aria-labelledby="gfx-failed-title">
            <div id="gfx-failed-title" className="font-display text-xl font-bold tracking-wide text-ink-100 uppercase">
              Os gráficos pararam
            </div>
            <p className="mt-3 text-sm text-ink-200">
              O navegador liberou a placa de vídeo e a imagem do mapa ainda não voltou. O jogo passou para o modo leve e tenta de novo sozinho. Se demorar, recarregue: a partida é a mesma.
            </p>
            <button className="btn btn-primary mt-5 w-full" onClick={() => location.reload()} autoFocus>
              Recarregar no modo leve
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** O navegador abre um contexto WebGL? (para a tela de erro não culpar o WebGL por outra falha) */
function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}
