import { setFactionColors } from '../game/factions.ts';
import { onVoiceSignal, onVoiceState } from '../net/voice.ts';
import { DEFAULT_COUNTRY } from '../../shared/data/countries.ts';
import { currentMatch, gameClient, isSameMatch } from '../net/client.ts';
import '../net/localMode.ts'; // partida contra a IA no aparelho: ouvintes prontos antes da primeira mensagem (22/11)
import '../net/failover.ts'; // servidor principal (Railway) com o da Vercel de reserva (22/11)
import { supabase, type Profile } from '../lib/supabase.ts';
import { reloadForUpdate } from '../lib/freshPage.ts';
import { useAppStore } from '../state/useAppStore.ts';
import { screenAfterLogin } from '../ui/manual.ts';
import { applyNationalMessage, useNationalStore } from '../state/useNationalStore.ts';
import { applyOpsMessage, useOpsStore } from '../state/useOpsStore.ts';
import { onRankMessage, useRankStore } from '../state/useRankStore.ts';
import { useChronicleStore } from '../state/useChronicleStore.ts';
import { useSkirmishStore } from '../state/useSkirmishStore.ts';
import { useTutorialStore } from '../state/useTutorialStore.ts';
import { useSavedStore } from '../state/useSavedStore.ts';
import { onTournamentInfo, serverKnowsTournament, useTournamentStore } from '../state/useTournamentStore.ts';
import { refreshLocalSaved } from '../net/savedLocal.ts';
import { endTurn, epochChoice, epochTurn, withCountries } from '../ui/epoch/turnStore.ts';

/**
 * Última sessão conhecida do Supabase (24/12). Reconectar usava a biblioteca a cada vez, e ela espera uma trava dividida
 * entre as abas e renova o token pela rede: numa rede instável, a volta ao jogo ficava presa nisso.
 */
let session: { access_token: string; expires_at?: number | undefined } | null = null;
/** A biblioteca do Supabase tem este tempo (ms) para responder; passou, o GameClient tenta de novo. */
const TOKEN_TIMEOUT_MS = 6000;

/** Liga mensagens do servidor de jogo ao estado da aplicação. Chamar uma vez. */
export function wireGameClient(): void {
  gameClient.onStatus((status, detail) => {
    useAppStore.setState({ connStatus: status, connDetail: detail ?? null });
  });

  // reconexão (21/11): o ponto de retomada só vale para a mesma partida (o seed dela)
  gameClient.resumeKey = () => {
    const m = useAppStore.getState().match;
    return m ? String(m.seed) : null;
  };
  // KNPS Fase 3 (13/12): ordens da queda velhas demais para reenviar (as recentes voltam a ser mandadas sozinhas)
  gameClient.onOrdersLost(() => useAppStore.getState().pushToast('error', 'Ordens dadas durante a queda da conexão não chegaram ao servidor. Confira as tropas e repita as ordens.'));
  gameClient.on((msg) => {
    const app = useAppStore.getState();
    applyOpsMessage(msg);
    switch (msg.t) {
      case 'welcome':
        useAppStore.setState({ serverUser: msg.user });
        useRankStore.setState({ serverHas: false });
        useTournamentStore.getState().set({ serverHas: serverKnowsTournament(msg.serverVersion) });
        break;
      // partidas salvas (24/11)
      case 'saved_list':
        useSavedStore.getState().set({ remote: msg.items });
        break;
      case 'suspend_vote':
        useSavedStore.getState().set({ vote: { by: msg.by, waiting: msg.waiting, until: Date.now() + msg.secondsLeft * 1000 } });
        break;
      // virada de era da Grande Guerra (25/12)
      case 'epoch_choice':
        epochChoice(msg.options, msg.secondsLeft);
        break;
      case 'epoch_turn':
        epochTurn(msg.players, msg.day);
        break;
      case 'suspend_vote_end':
        useSavedStore.getState().set({ vote: null });
        app.pushToast('info', msg.reason);
        break;
      case 'suspended':
        useSavedStore.getState().set({ vote: null });
        app.pushToast(
          'info',
          msg.auto
            ? 'Sua conexão caiu e a partida contra a IA foi salva. Para continuar, abra "Partidas salvas" no menu.'
            : 'Partida salva. Para continuar, abra "Partidas salvas" no menu.',
        );
        void refreshLocalSaved();
        break;
      case 'saved_invite':
        useSavedStore.getState().set({ invite: { code: msg.code, by: msg.by } });
        break;
      // torneio diário (07/12)
      case 'tournament':
        onTournamentInfo(msg.info);
        break;
      // patentes (27/12)
      case 'rank':
        onRankMessage(msg);
        break;
      case 'room': {
        useAppStore.setState({ room: msg.room });
        if (msg.room) useSavedStore.getState().set({ invite: null });
        else useSavedStore.getState().set({ vote: null });
        if (!msg.room) {
          if (app.screen === 'lobby' || (app.screen === 'game' && !app.matchEnd)) useAppStore.setState({ screen: 'menu', match: null });
        } else if (msg.room.status === 'lobby' && app.screen !== 'lobby') {
          useAppStore.setState({ screen: 'lobby', match: null, matchEnd: null });
        }
        break;
      }
      case 'match_start': {
        if (app.match?.seed !== msg.match.seed) {
          useNationalStore.getState().reset();
          useOpsStore.getState().reset();
          useChronicleStore.getState().reset();
          useRankStore.setState({ gain: null });
        }
        if (msg.match.mode !== 'tutorial') useTutorialStore.getState().set(null);
        if (msg.match.mode !== 'skirmish') useSkirmishStore.getState().set(null);
        // mesma partida (reconexão): mantém o objeto, e com ele a cena 3D montada
        const same = isSameMatch(currentMatch(), msg.match);
        // cores das nações (2.4.0): antes de a cena montar os materiais
        setFactionColors(msg.match.players);
        // a virada de era pode ter acontecido enquanto a conexão estava fora: mesma cena, países novos
        const turned = same && msg.match.epochSince !== app.match?.epochSince;
        if (turned || !same) endTurn();
        useAppStore.setState({ match: turned ? withCountries(app.match!, msg.match.players, msg.match.epochSince) : same ? app.match : msg.match, matchEnd: null, screen: 'game' });
        break;
      }
      case 'news':
        useChronicleStore.getState().onNews(msg.facts, msg.all === true);
        break;
      case 'legends':
        useChronicleStore.getState().onLegends(msg.list, msg.all === true);
        break;
      case 'tutorial':
        useTutorialStore.getState().set(msg.view);
        break;
      case 'skirmish':
        useSkirmishStore.getState().set(msg.view);
        break;
      case 'national':
        applyNationalMessage(msg.day, msg.date, msg.nations, msg.events, msg.diplomacy);
        break;
      case 'match_end':
        if (msg.end.players.some((p) => p.color)) setFactionColors(msg.end.players);
        useAppStore.setState({ matchEnd: msg.end });
        break;
      case 'chat':
        app.pushChat({ from: msg.from, text: msg.text, system: Boolean(msg.system), ...(msg.channel === 'allies' ? { channel: 'allies' as const } : {}) });
        break;
      case 'voice_state':
        onVoiceState(msg.members);
        break;
      case 'voice_signal':
        void onVoiceSignal(msg.from, msg.data);
        break;
      case 'error':
        // página de antes da atualização: recarrega uma vez (a partida continua). Já recarregou: é o servidor que ainda
        // está atualizando, e o GameClient segue tentando sozinho
        if (msg.code === 'protocol') {
          reloadForUpdate('protocolo');
          break;
        }
        app.pushToast('error', msg.message);
        if (msg.code === 'auth' && supabase) void signOut();
        break;
    }
  });
}

/**
 * Token para o `hello`. `null` só quando não há sessão (convidado ou saiu da conta). Se a renovação do token falhar
 * (rede voltando, aba que ficou em segundo plano mais de 1 h), lança: o GameClient tenta de novo em vez de mandar o
 * `hello` sem token, que o servidor recusa com "auth" e tirava o jogador da conta no meio da partida (20/11).
 */
async function currentToken(renew = false): Promise<string | null> {
  if (!supabase) return null;
  if (!renew && session?.expires_at && session.expires_at * 1000 - Date.now() > 60_000) return session.access_token;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('Sessão sem resposta')), TOKEN_TIMEOUT_MS)));
  return Promise.race([freshToken(renew), late]).finally(() => clearTimeout(timer));
}

async function freshToken(renew: boolean): Promise<string | null> {
  const { data, error } = await supabase!.auth.getSession();
  if (error) throw error;
  if (!data.session) return null;
  // recusado pelo servidor, expirado ou a menos de 30 s de expirar: renova agora (o relógio da aba em segundo plano atrasa
  // a renovação automática)
  if (renew || (data.session.expires_at && data.session.expires_at * 1000 - Date.now() < 30_000)) {
    const refreshed = await supabase!.auth.refreshSession();
    if (refreshed.error || !refreshed.data.session) {
      // 4xx: a sessão acabou de vez (senha trocada, saiu em todos os aparelhos); sem token, o servidor pede novo login.
      // O resto é rede: lança e tenta de novo
      const status = refreshed.error?.status ?? 0;
      if (status >= 400 && status < 500 && status !== 408 && status !== 429) return null;
      throw refreshed.error ?? new Error('Sessão não renovada');
    }
    session = refreshed.data.session;
    return refreshed.data.session.access_token;
  }
  session = data.session;
  return data.session.access_token;
}

export async function loadProfile(userId: string): Promise<Profile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) {
    // voltou à aba com a rede caída: o perfil já carregado continua valendo (antes o nome e o país sumiam; 24/12)
    const have = useAppStore.getState().profile;
    if (have?.id === userId) return have;
    useAppStore.getState().pushToast('error', `Não foi possível carregar o perfil: ${error.message}`);
    return null;
  }
  return data as Profile | null;
}

/** Após login: carrega o perfil e conecta ao servidor de jogo. */
export async function onSignedIn(userId: string, email: string | null): Promise<void> {
  const profile = await loadProfile(userId);
  useAppStore.setState({ authUserId: userId, authEmail: email, profile, guest: null });
  if (useAppStore.getState().screen === 'auth') useAppStore.setState({ screen: screenAfterLogin() });
  if (gameClient.status === 'idle' || gameClient.status === 'failed') gameClient.connect({ getToken: currentToken });
}

export function playAsGuest(name: string): void {
  let id: string;
  try {
    id = localStorage.getItem('nc.guestId') ?? crypto.randomUUID();
    localStorage.setItem('nc.guestId', id);
  } catch {
    id = crypto.randomUUID();
  }
  useAppStore.setState({ guest: { id, name }, screen: screenAfterLogin() });
  gameClient.connect({ getToken: async () => null, guestId: id, guestName: name });
}

export async function signOut(): Promise<void> {
  gameClient.disconnect();
  session = null;
  // só neste aparelho (24/12): o padrão da biblioteca encerra a conta em todos, e derrubava a partida aberta em outro
  if (supabase) await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  useAppStore.setState({
    authUserId: null,
    authEmail: null,
    profile: null,
    guest: null,
    serverUser: null,
    room: null,
    match: null,
    matchEnd: null,
    chat: [],
    screen: 'auth',
  });
}

/** Restaura a sessão salva e acompanha mudanças de autenticação. */
export function initAuth(): void {
  if (!supabase) return;
  supabase.auth.onAuthStateChange((event, next) => {
    session = next;
    if (event === 'SIGNED_OUT') return;
    if (next?.user && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
      // evita chamadas ao Supabase dentro do callback (recomendação da biblioteca)
      setTimeout(() => void onSignedIn(next.user.id, next.user.email ?? null), 0);
    }
  });
}

export function preferredCountry(): string {
  return useAppStore.getState().profile?.preferred_country ?? DEFAULT_COUNTRY;
}
