import '@fontsource/michroma/latin-400.css';
import { takeInvite } from '../../lib/invite.ts';
import { LanguagePicker } from '../components/LanguagePicker.tsx';
import { ArrowRight, BookOpen, FileDown, Info, LogOut, Megaphone, MessagesSquare, Settings, Trophy, type LucideIcon } from 'lucide-react';
import { whenNext } from '../../app/nextMatch.ts';
import { skirmishSeen } from '../../state/useSkirmishStore.ts';
import { markTutorial, tutorialSeen } from '../../state/useTutorialStore.ts';
import { useEffect, useRef, useState } from 'react';
import { useSkirmishStore } from '../../state/useSkirmishStore.ts';
import { preloadAide } from '../../game/render/aide/preload.ts';
import { openingDue, openingOnBattle, useOpeningStore } from '../../state/useOpeningStore.ts';
import { askEasy, matchesPlayed } from '../../lib/firstGoals.ts';
import { gameClient } from '../../net/client.ts';
import { localAdvisorStore, type Advice } from '../../game/perf/advisor.ts';
import { PRESET_LABELS } from '../../lib/graphics.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { preferredCountry, signOut } from '../../app/session.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { countryName } from '../../../shared/data/countries.ts';
import { ConnectionBadge } from '../components/ConnectionBadge.tsx';
import { RegionPicker } from '../components/RegionPicker.tsx';
import { prepareJoin, prepareNewRoom } from '../../net/regionFlow.ts';
import { ensureRemote, goLocal, wantsLocal } from '../../net/localMode.ts';
import { MusicButton } from '../components/MusicButton.tsx';
import { NationBadge } from '../components/NationBadge.tsx';
import { CHANGELOG } from '../changelog.ts';
import { guideUrl } from '../manual.ts';
import { useLangStore } from '../../i18n/index.ts';
import { ChangelogPopup, changelogPending, playerKeys } from '../components/ChangelogPopup.tsx';
import { DISCORD_URL, DiscordInvite, DiscordLogo } from '../components/DiscordInvite.tsx';
import { SupportCard } from '../components/SupportCard.tsx';
import { StopQuestion } from '../components/StopQuestion.tsx';
import { SavedMatches } from '../components/SavedMatches.tsx';
import { TournamentCard } from '../components/TournamentCard.tsx';
import { RankPlaque } from '../ranks/RankPlaque.tsx';
import { MatchCover } from '../components/MatchCover.tsx';
import { autoFullscreen, FullscreenButton } from '../components/FullscreenButton.tsx';

/** Com conexão, a folga para o servidor avisar de uma partida em andamento; sem ela, a espera até abrir assim mesmo (roda no aparelho). */
const OPENING_AFTER_MS = 350;
const OPENING_OFFLINE_MS = 3500;
const OPENING_GIVE_UP_MS = 14_000;

/**
 * Menu inicial (31/12, `docs/IDENTIDADE_CAMPANHA.md`): a sala de operações à noite, com o planeta projetado sobre a mesa de situação. As
 * partidas são uma lista de ordens, com a principal acesa; embaixo, sobre a mesa, o torneio, o apoio ao jogo e a folha das novidades.
 */
export function MenuScreen() {
  const setScreen = useAppStore((s) => s.setScreen);
  const status = useAppStore((s) => s.connStatus);
  const user = useAppStore((s) => s.serverUser);
  const profile = useAppStore((s) => s.profile);
  const guest = useAppStore((s) => s.guest);
  const [code, setCode] = useState('');
  const online = status === 'connected';
  const offlineHint = online ? undefined : 'Aguardando conexão com o servidor de jogo';
  // contra a IA no aparelho (15/12): roda num Web Worker e não depende do servidor; com ele fora do ar ou atualizando,
  // o botão ficava desabilitado à toa
  const localAi = useSettingsStore((s) => s.localAi);
  const aiReady = online || (localAi && wantsLocal());
  const name = user?.name ?? profile?.display_name ?? guest?.name ?? '—';
  const country = preferredCountry();

  // primeira visita (07/11): convite para o tutorial, até jogar ou dispensar
  const [invite, setInvite] = useState(() => !tutorialSeen());
  // quem ainda não jogou a Batalha Rápida (27/12) é chamado para ela; depois, para o tutorial
  const [fresh] = useState(() => !skirmishSeen());
  // nunca abriu partida neste aparelho (29/12): o botão grande é a Batalha Rápida, não a partida longa
  const [firstTime] = useState(() => !skirmishSeen() && matchesPlayed() === 0);
  const [asking, setAsking] = useState(false);
  const [changelogClosed, setChangelogClosed] = useState(false);
  const keys = playerKeys(profile, guest, user);
  const create = async (mode: 'pvp' | 'vs_ai' | 'sandbox' | 'tutorial' | 'skirmish', asOpening = false) => {
    const met = mode === 'skirmish' && !asOpening && openingOnBattle();
    const opening = asOpening || met;
    if (opening) preloadAide();
    autoFullscreen();
    useOpeningStore.setState({ on: opening, battle: met });
    if (mode === 'skirmish') useSkirmishStore.getState().set(null);
    if (mode === 'vs_ai') askEasy();
    // 22/11: contra a IA, a partida roda no próprio aparelho (servidor local num Web Worker); se não der, no remoto
    if ((mode === 'vs_ai' || mode === 'skirmish') && wantsLocal() && (await goLocal())) {
      gameClient.send({ t: 'create_room', mode, countryId: country, ...(opening ? { opening: true } : {}) });
      return;
    }
    if (!(await ensureRemote())) return;
    // KNPS-08: a sala nasce na região de menor ping (com várias regiões configuradas)
    if (!(await prepareNewRoom())) return;
    gameClient.send({ t: 'create_room', mode, countryId: country, ...(opening ? { opening: true } : {}) });
  };
  /**
   * Abertura jogável (29/12): quem nunca jogou sai do login direto para ela, atrás da mesma cobertura do carregamento da partida. O menu
   * espera um instante pela conexão (uma partida em andamento tem preferência) e, se ela não abrir, aparece no lugar.
   */
  const [opening, setOpening] = useState(() => openingDue(profile?.created_at ?? null, { guest: !!guest, known: !!profile }));
  const asked = useRef(false);
  const startOpening = () => {
    if (asked.current) return;
    asked.current = true;
    setOpening(true);
    void create('skirmish', true);
  };
  useEffect(() => {
    if (!opening) return;
    const wait = asked.current ? 0 : window.setTimeout(startOpening, online ? OPENING_AFTER_MS : OPENING_OFFLINE_MS);
    return () => window.clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening, online]);
  useEffect(() => {
    if (!opening) return;
    const give = window.setTimeout(() => setOpening(false), OPENING_GIVE_UP_MS);
    return () => window.clearTimeout(give);
  }, [opening]);
  // partida pedida na tela de resultado (27/12): nasce assim que o menu volta ao servidor remoto
  useEffect(() => {
    return whenNext((mode) => (mode === 'opening' ? startOpening() : void create(mode)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const join = async () => {
    const c = code.trim().toUpperCase();
    if (c.length !== 5) return;
    autoFullscreen();
    if (!(await ensureRemote())) return;
    if (!(await prepareJoin(c))) return;
    gameClient.send({ t: 'join_room', code: c, countryId: country });
  };
  // convite direto (23/11): chegou por /sala/ABCDE e já está no menu com conexão: entra na sala
  useEffect(() => {
    if (!online) return;
    const c = takeInvite();
    if (!c) return;
    void (async () => {
      if (!(await ensureRemote())) return;
      if (!(await prepareJoin(c))) return;
      gameClient.send({ t: 'join_room', code: c, countryId: country });
    })();
  }, [online, country]);
  const latest = CHANGELOG[0];
  const sinceLast = CHANGELOG.slice(
    0,
    Math.max(
      1,
      CHANGELOG.findIndex((v) => v.version === '1.2'),
    ),
  ).reduce((a, v) => a + v.items.length, 0);

  return (
    <div className="menu relative z-10 h-full w-full overflow-y-auto">
      {opening && <MatchCover />}
      {/* novidades: uma vez por jogador a cada versão (16/11) */}
      {/* a chave vem do login no aparelho: aparece mesmo com o servidor de jogo fora do ar ou reiniciando (20/11) */}
      {/* quem nunca jogou não tem o que mudou para ler: as duas janelas ficam para a visita seguinte (29/12) */}
      {!firstTime && !opening && <ChangelogPopup players={keys} onOpenAll={() => setScreen('feedback')} onClosed={() => setChangelogClosed(true)} />}
      {/* convite para o Discord: uma vez no aparelho, depois das novidades (21/11) */}
      <DiscordInvite ready={!firstTime && (changelogClosed || !changelogPending(keys))} />
      {/* a sala e o planeta são do GlobeBackdrop; aqui só a sombra que deixa o texto legível por cima */}
      <div aria-hidden className="menu-shade pointer-events-none fixed inset-0" />
      <div className="relative mx-auto flex min-h-full max-w-[1760px] flex-col gap-4 px-4 py-3 sm:px-8 sm:py-4 xl:px-12 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:py-2">
        {/* em cima: quem comanda, à esquerda; o resto do jogo, à direita */}
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            className="flex items-center gap-2.5 text-left disabled:cursor-default"
            onClick={() => setScreen('profile')}
            disabled={!profile}
            title={profile ? 'Perfil e estatísticas' : 'Perfil disponível para contas registradas'}
          >
            <NationBadge slot={0} countryId={country} />
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold" translate="no">
                {name}
              </span>
              <span className="block text-xs text-ink-400 [@media(max-height:520px)]:hidden">
                {guest ? 'Convidado' : 'Perfil'} · {countryName(country)}
              </span>
            </span>
          </button>
          <nav className="ml-auto flex flex-wrap items-center gap-0.5 max-sm:order-last max-sm:ml-0 max-sm:w-full max-sm:justify-between" aria-label="Atalhos do menu">
            <NavItem
              icon={MessagesSquare}
              label="Comunidade"
              disabled={!online}
              title={online ? 'Converse com outros comandantes que gostam do jogo' : offlineHint}
              onClick={() => setScreen('community')}
            />
            <a className="menu-nav" href={DISCORD_URL} target="_blank" rel="noopener noreferrer" title="Entre no servidor do Nations Commander no Discord" aria-label="Discord">
              <DiscordLogo size={15} />
              <span className="max-xl:hidden" translate="no">
                Discord
              </span>
            </a>
            <NavItem icon={Trophy} label="Ranking" disabled={!online} title={online ? 'Temporada do mês: quem mais venceu' : offlineHint} onClick={() => setScreen('ranking')} />
            <NavItem icon={Megaphone} label="Novidades" dot title="O que mudou no jogo e o espaço para mandar a sua opinião" onClick={() => setScreen('feedback')} />
            <NavItem icon={BookOpen} label="Manual" title="O básico do jogo em 8 cartões curtos" onClick={() => setScreen('manual')} />
            <GuideDownload />
            <NavItem icon={Settings} label="Configurações" onClick={() => setScreen('settings')} />
            <NavItem icon={Info} label="Créditos" onClick={() => setScreen('credits')} />
          </nav>
          <div className="flex items-center gap-1.5 max-sm:ml-auto">
            <LanguagePicker compact short />
            <FullscreenButton />
            <MusicButton />
            <button className="nc-icon-btn" onClick={() => void signOut()} title="Sair da conta" aria-label="Sair da conta">
              <LogOut size={15} aria-hidden />
            </button>
          </div>
        </header>

        <section className="flex w-full max-w-[640px] flex-1 flex-col justify-center py-2">
          <h1 className="menu-title" translate="no" aria-label="Nations Commander">
            <span>Nations</span> <span>Commander</span>
          </h1>
          {/* as ordens: uma lista só, a principal acesa; o que cada uma é aparece ao lado, sem cartão */}
          <div className="menu-orders">
            {firstTime && <Order main title="Batalha Rápida" text="Base e tropas prontas: segure o ataque e contra-ataque, em menos de 10 minutos." disabled={!aiReady} onClick={() => void create('skirmish')} />}
            <Order main={!firstTime} title="Contra a IA" text="Você contra governos da IA, do Fácil ao Brutal." disabled={!aiReady} onClick={() => void create('vs_ai')} />
            {!firstTime && <Order title="Batalha Rápida" text="Base e tropas prontas: segure o ataque e contra-ataque, em menos de 10 minutos." disabled={!aiReady} onClick={() => void create('skirmish')} />}
            <Order
              title="Multijogador"
              text="Salas públicas ou privadas, com amigos e bots."
              disabled={!online}
              onClick={() => {
                void ensureRemote();
                setScreen('rooms');
              }}
            />
            <Order title="Tutorial" text="Partida guiada e narrada: aprenda em 15 minutos." disabled={!online} onClick={() => void create('tutorial')} />
            <Order title="Sandbox" text="Recursos ilimitados e tudo liberado para testar." disabled={!online} onClick={() => void create('sandbox')} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                void join();
              }}
            >
              <input
                className="field w-28 py-1 text-center font-mono text-sm tracking-[0.12em] uppercase placeholder:tracking-normal"
                placeholder="CÓDIGO"
                aria-label="Código da sala"
                value={code}
                maxLength={5}
                autoCapitalize="characters"
                onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
              />
              <button className="btn shrink-0 px-3" disabled={!online || code.length !== 5} title={offlineHint}>
                Entrar
              </button>
            </form>
            <button className="btn px-3" disabled={!online} title="Gera um código para convidar outro comandante" onClick={() => void create('pvp')}>
              Criar sala privada
            </button>
            <RankPlaque />
          </div>
          <StopQuestion canTutorial={online} canBattle={aiReady} onBattle={() => void create('skirmish')} onTutorial={() => void create('tutorial')} onSettings={() => setScreen('settings')} onOpen={setAsking} />
          {invite && !asking && (
            <div className="panel mt-3 flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="min-w-[180px] flex-1 text-sm text-ink-200">{firstTime ? 'Primeira vez no comando? Comece pela Batalha Rápida: base e tropas prontas, menos de 10 minutos.' : fresh ? 'Primeira vez no comando? Entre numa batalha já montada, de menos de 10 minutos.' : 'Primeira vez no comando? Um tutorial narrado de uns 15 minutos.'}</span>
              {fresh && !firstTime && (
                <button className="btn btn-primary min-h-8 px-3 text-xs" disabled={!aiReady} title={aiReady ? undefined : offlineHint} onClick={() => void create('skirmish')}>
                  Entrar na batalha
                </button>
              )}
              <button className={`btn min-h-8 px-3 text-xs ${fresh ? '' : 'btn-primary'}`} disabled={!online} title={offlineHint} onClick={() => void create('tutorial')}>
                {fresh ? 'Tutorial' : 'Começar o tutorial'}
              </button>
              <button
                className="btn min-h-8 px-3 text-xs"
                onClick={() => {
                  markTutorial('skipped');
                  setInvite(false);
                }}
              >
                Agora não
              </button>
            </div>
          )}
          <PresetAdvice />
          <div className="mt-3 empty:hidden">
            <SavedMatches />
          </div>
        </section>

        {/* sobre a mesa: o torneio, o apoio ao jogo e a folha do que mudou */}
        <section className="grid items-stretch gap-2.5 sm:grid-cols-2 xl:grid-cols-[minmax(0,310px)_minmax(0,310px)_1fr_minmax(0,360px)]">
          <TournamentCard />
          <SupportCard />
          {latest && (
            <article className="menu-sheet col-start-4 max-xl:hidden [@media(max-height:620px)]:hidden">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold">Novidades</span>
                <span className="nc-num text-xs font-bold">{latest.version}</span>
                <span className="ml-auto text-xs opacity-70">{latest.date}</span>
              </div>
              {latest.title && (
                <h2 className="notranslate" translate="no">
                  {latest.title}
                </h2>
              )}
              <ul>
                {latest.items.slice(0, 2).map((it) => (
                  <li key={it}>
                    <span className="line-clamp-2">{it}</span>
                  </li>
                ))}
              </ul>
              <button onClick={() => setScreen('feedback')}>
                {`Ver tudo o que mudou (${sinceLast} novidades)`} <ArrowRight size={13} className="inline-block align-[-2px]" aria-hidden />
              </button>
            </article>
          )}
        </section>
        <div className="flex items-center gap-4 text-xs text-ink-400">
          <ConnectionBadge />
          <RegionPicker />
        </div>
      </div>
    </div>
  );
}

/** Uma ordem da lista do menu: o nome grande e, na mesma linha, o que ela é. */
function Order({ title, text, onClick, disabled, main }: { title: string; text: string; onClick: () => void; disabled?: boolean; main?: boolean }) {
  return (
    <button className={`menu-order ${main ? 'is-main' : ''}`} disabled={disabled} title={disabled ? 'Aguardando conexão com o servidor de jogo' : undefined} onClick={onClick}>
      <b>{title}</b>
      <span>{text}</span>
    </button>
  );
}

/** Baixa o Guia do Comandante (PDF) no idioma da tela. */
function GuideDownload() {
  const lang = useLangStore((s) => s.lang);
  const url = guideUrl(lang);
  return (
    <a
      className="menu-nav"
      href={url}
      download={url.split('/').pop()}
      title="Baixar o Guia do Comandante completo (PDF)"
      aria-label="Guia em PDF"
    >
      <FileDown size={15} aria-hidden />
      <span className="max-xl:hidden">Guia em PDF</span>
    </a>
  );
}

function NavItem({ icon: Icon, label, onClick, disabled, title, dot }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean; title?: string; dot?: boolean }) {
  return (
    <button
      className="menu-nav"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
    >
      <Icon size={15} aria-hidden />
      <span className="max-xl:hidden">{label}</span>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-signal-amber" aria-hidden />}
    </button>
  );
}

/**
 * Consultor de preset (KAICS Adaptables+ · C6): depois de uma partida que passou a maior parte do
 * tempo abaixo da meta, recomenda outro preset com motivo e números. Nunca troca sozinho.
 */
function PresetAdvice() {
  const quality = useSettingsStore((s) => s.quality);
  const update = useSettingsStore((s) => s.update);
  const [advice, setAdvice] = useState<Advice | null>(() => localAdvisorStore().advice());
  // o jogador já trocou de preset por conta própria: a recomendação perdeu o sentido
  if (!advice || advice.from !== quality) return null;
  const close = () => {
    localAdvisorStore().saveAdvice(null);
    setAdvice(null);
  };
  return (
    <div className="panel mt-3 p-3 text-sm" role="status">
      <div className="font-semibold">Desempenho na última partida</div>
      <p className="mt-1 text-xs text-ink-200">{advice.reason}</p>
      <p className="mt-1 text-xs text-ink-200">
        Recomendado para a próxima: <b className="text-ink-100">{PRESET_LABELS[advice.to]}</b> — {advice.basis}. Os presets mudam só o visual, nunca as regras.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          className="btn btn-primary min-h-9 px-3"
          onClick={() => {
            update({ quality: advice.to });
            close();
          }}
        >
          Usar {PRESET_LABELS[advice.to]}
        </button>
        <button className="btn min-h-9 px-3" onClick={close}>
          Manter {PRESET_LABELS[advice.from]}
        </button>
      </div>
    </div>
  );
}
