import type { Fact, Legend, MatchChronicle } from './sim/chronicle.ts';
import type { DiagContext } from './kap/telemetry.ts';
import type { RoomEpoch } from './data/countries.ts';
import type { NationColorId } from './colors.ts';
import type { GemNode } from './sim/types.ts';
import type { TournamentInfo } from './tournament.ts';
import type { RankGain, RankView } from './rank.ts';
import type { SkirmishView } from './skirmish/script.ts';
import type { TutorialFact, TutorialView } from './tutorial/script.ts';
import type { Command } from './sim/commands.ts';
import type { MatchReport } from './sim/report.ts';
import type { MapType } from './sim/matchMap.ts';
import type { SpringSite } from './sim/spring.ts';
import type { Areas } from './strategic/areas.ts';
import type { BalanceMode, Budget, ForeignView, GeopoliticalView, HistoryPoint, NationalEvent, NationState } from './strategic/NationalSimulation.ts';
import type { TechId } from './strategic/technologies.ts';
import type { DiplomaticAction } from './strategic/Diplomacy.ts';
import type { PlayerStats, Slot } from './sim/types.ts';
import type { Snapshot } from './sim/snapshot.ts';
import type { OperationResult, OperationsView, SectorView } from './strategic/operations.ts';
import type { Difficulty } from './sim/difficulty.ts';
import type { DecreeId } from './strategic/policies.ts';

/** `sandbox`: modo livre contra uma IA (recursos ilimitados, tudo liberado, ferramentas de teste). */
/** `tutorial` (07/11): partida roteirizada e narrada para quem joga pela primeira vez (`server/tutorial/`). */
/** `skirmish` (27/12): a Batalha Rápida, pronta e curta, para quem acabou de chegar (`server/skirmish/`). */
export type RoomMode = 'pvp' | 'vs_ai' | 'sandbox' | 'tutorial' | 'skirmish';

/** Mensagem do chat da Comunidade (menu). */
export interface CommunityMessage {
  id: number;
  /** Identificador público do autor (não é o id da conta): serve para silenciar e para moderar. */
  uid: string;
  from: string;
  text: string;
  /** Hora do servidor (ms). */
  at: number;
  guest?: boolean;
  /** Parte do texto foi ocultada pelo filtro de ofensas. */
  filtered?: boolean;
}

/** Motivo de uma denúncia no chat da Comunidade. */
export type ReportReason = 'offense' | 'hate' | 'spam' | 'cheat' | 'other';
export const REPORT_REASONS: readonly ReportReason[] = ['offense', 'hate', 'spam', 'cheat', 'other'];

/**
 * Diagnóstico do navegador (21/11): o que aconteceu com os gráficos ou a página de um jogador, para entender quedas
 * que o servidor só vê como "conexão perdida". Nada de identidade além da conta (o servidor põe o id pela conexão).
 */
export const CLIENT_DIAG_KINDS = ['abrupt_end', 'context_lost', 'context_restored', 'context_failed', 'error', 'safe_mode', 'perf'] as const;
export type ClientDiagKind = (typeof CLIENT_DIAG_KINDS)[number];
export interface ClientDevice {
  /** Placa de vídeo informada pelo navegador (pode vir vazia). */
  gpu?: string;
  /** Memória do aparelho em GB (só alguns navegadores informam; arredondada). */
  memoryGb?: number;
  cores?: number;
  /** Tela em pixels CSS e densidade. */
  screen?: string;
  touch?: boolean;
  /** Qualidade gráfica em uso (preset). */
  quality?: string;
  userAgent?: string;
  /** Contexto do Kaiser Analysis Panel (24/12): versão do site, tela, últimas ações. */
  ctx?: DiagContext;
}

/** Tipo de feedback enviado na área Comunidade e Feedback do menu. */
export type FeedbackCategory = 'bug' | 'suggestion' | 'balance' | 'praise' | 'other';
export const FEEDBACK_CATEGORIES: readonly FeedbackCategory[] = ['bug', 'suggestion', 'balance', 'praise', 'other'];
export type { BalanceMode };

export type NationalCommand =
  | { type: 'set_budget'; budget: Budget }
  /** Orçamento do país do cenário (16/11): nível de cada área, de 50% a 150%. */
  | { type: 'set_areas'; areas: Partial<Areas> }
  | { type: 'set_research'; techId: TechId | null }
  | { type: 'diplomacy'; action: DiplomaticAction }
  /** Decreta ou revoga (política interna). */
  | { type: 'decree'; id: DecreeId; active: boolean }
  /** Responde ao pedido de uma potência (recusar custa relação). */
  | { type: 'request_respond'; accept: boolean };

/** Visão geopolítica do jogador: só países com quem tem contato trazem dados (ver `viewFor`). */
export type DiplomacyView = GeopoliticalView;
export type { ForeignView };

/** Estado nacional enviado ao cliente. `history` só vem quando muda (a cada registro mensal). */
export type NationView = Omit<NationState, 'history' | 'casualties30d' | 'victories30d'> & {
  history?: HistoryPoint[];
  casualties30d: number;
};

/** Resumo nacional gravado ao fim da partida. */
export interface NationalSummary {
  countryId: string;
  days: number;
  gdpStartUsd: number;
  gdpEndUsd: number;
  realGrowthAvgPct: number;
  approvalEnd: number;
  /** Caixa do país no fim (02/11: substitui a dívida/PIB). */
  fundEndUsd: number;
  inflationEndPct: number;
  unemploymentEndPct: number;
  researchDone: TechId[];
}
export type GameSpeed = 1 | 2 | 4;
export const GAME_SPEEDS: readonly GameSpeed[] = [1, 2, 4];

export interface PublicUser {
  id: string;
  name: string;
  guest: boolean;
  /** Assinante: partidas com até 6 nações (a versão grátis vai até 4). */
  subscriber?: boolean;
}

export interface RoomPlayerInfo {
  slot: Slot;
  userId: string | null;
  name: string;
  countryId: string;
  ready: boolean;
  isAI: boolean;
  connected: boolean;
  /** Time (1 a 3) nas partidas com mais nações: o mesmo time começa aliado. Ausente = todos contra todos. */
  team?: number | null;
  /** KNPS: ping de rede até o servidor (ms, medido pelo servidor, arredondado a 5 ms). Ausente para bots e antes da 1ª medida. */
  ping?: number;
  /** Perdeu por abandono: ficou desconectado além do prazo (21/11; a tela de derrota diz o motivo). */
  abandoned?: true;
  /** Cor da nação (2.4.0, `shared/colors.ts`): a escolhida ou a primeira livre. Ausente só em servidor antigo. */
  color?: NationColorId;
  /** A cor foi escolhida (não é a automática): as outras nações não podem pegá-la. */
  colorPicked?: true;
  /** Patente da conta (27/12, `shared/rank.ts`, 0 a 25). Ausente para bots e convidados. */
  rank?: number;
}

export interface RoomInfo {
  code: string;
  mode: RoomMode;
  hostUserId: string;
  status: 'lobby' | 'playing' | 'ended';
  players: RoomPlayerInfo[];
  maxPlayers: number;
  balanceMode: BalanceMode;
  /** Dificuldade da IA (contra a IA e no Sandbox). */
  difficulty?: Difficulty;
  /** Tipo de mapa escolhido pelo anfitrião ou sorteado no início. */
  mapType?: MapType | 'random';
  /** Teto de nações desta sala (4 na versão grátis, 6 com o anfitrião assinante). */
  nationLimit?: number;
  /** Sala pública: aparece na lista do menu para qualquer jogador entrar. */
  isPublic?: boolean;
  /** Nome escolhido pelo anfitrião (padrão "Sala de <anfitrião>"). */
  name?: string;
  /** Como se vence (16/11): por eliminação ou também por domínio territorial (padrão). */
  victoryMode?: VictoryMode;
  /** Época (22/12): 1 = Grande Guerra, a partir de 1914; ausente = o jogo de hoje. */
  epoch?: RoomEpoch;
  /** Eventos globais ligados (23/11). */
  globalEvents?: boolean;
  /** Sala do torneio diário (07/12): sem anfitrião de verdade, começa sozinha em `startsAt`. */
  tournament?: { day: string; startsAt: number };
}

/** `territory`: vence quem eliminar os outros ou dominar o território; `elimination`: só eliminando. */
export type VictoryMode = 'territory' | 'elimination';

/** Linha da lista de salas públicas do menu (só salas multijogador no lobby, com vaga). */
export interface PublicRoomSummary {
  code: string;
  name: string;
  hostName: string;
  /** Nações ocupadas (humanos e bots) e o teto da sala. */
  players: number;
  maxPlayers: number;
  mapType: MapType | 'random';
  epoch?: RoomEpoch;
  /** Países já escolhidos (bandeiras na lista). */
  countries: string[];
  /** Patentes dos jogadores com conta que já estão na sala (27/12). */
  ranks?: number[];
}

export interface MatchStartInfo {
  seed: number;
  yourSlot: Slot;
  players: RoomPlayerInfo[];
  /** Terreno codificado como string de dígitos (um por célula). */
  terrain: string;
  width: number;
  height: number;
  cellSize: number;
  resourceNodes: { cx: number; cy: number }[];
  /** Jazidas de gemas (2.5.0); ausente no servidor antigo. */
  gemNodes?: GemNode[];
  /** Campos de petróleo no mar (3.6.0; ausente em mapas sem mar). */
  seaNodes?: { cx: number; cy: number }[];
  spawns: { cx: number; cy: number }[];
  tickRate: number;
  /** Mensagem enviada a cada N ticks de simulação. */
  snapshotEvery: number;
  canControlSpeed: boolean;
  balanceMode: BalanceMode;
  scenarioStart: string;
  ticksPerDay: number;
  /** Modo da sala (o cliente esconde a economia e mostra as ferramentas no Sandbox). */
  mode?: RoomMode;
  /** Dificuldade da IA (o cliente mostra o preparo certo). */
  difficulty?: Difficulty;
  /** Tipo de mapa (bioma e tons do terreno). */
  mapKind?: MapType;
  /** Fonte Central (2.1.0, só no Deserto): onde fica o bloco no centro do mapa. */
  spring?: SpringSite;
  /** Grande Guerra (25/12): dia de jogo em que a partida virou para a Segunda; o calendário recomeça nele. */
  epochSince?: number;
}

export interface BattleInfo {
  opId: number;
  target: number;
  targetCountryId: string;
  sector: SectorView;
  match: MatchStartInfo;
}

export type EndReason = 'hq_destroyed' | 'forfeit' | 'disconnect' | 'draw' | 'territory' | 'political';

export interface MatchEndInfo {
  winnerSlot: Slot | null;
  reason: EndReason;
  durationSeconds: number;
  players: (RoomPlayerInfo & { stats: PlayerStats; result: 'win' | 'loss' | 'draw'; national: NationalSummary | null })[];
  recorded: boolean;
  /** Relatório pós-partida: séries do teatro e medalhas (ausente em versões antigas). */
  report?: MatchReport;
  /** Jornal do fim da partida (27/12): os fatos marcantes, já com os segredos, e as tropas com história. */
  chronicle?: MatchChronicle;
}

export type ClientMessage =
  /**
   * `inflate` (15/11): o navegador não negociou a compressão do WebSocket (proxy no caminho) e sabe descomprimir; o
   * servidor manda snapshots e relatórios grandes comprimidos por ele mesmo, em mensagem binária (deflate-raw).
   */
  | {
      t: 'hello';
      protocol: number;
      token: string | null;
      guestId?: string;
      guestName?: string;
      inflate?: true;
      /** O navegador lê snapshots no formato binário (`shared/net/wire.ts`, 21/11). */
      bin?: true;
      /** Lê também as tropas em colunas e as diferenças por dentro dos campos (`shared/net/patch.ts`, 27/12). */
      wire?: 2;
      /** Reconexão: último ponto de retomada montado (`tick`) da partida `key` (seed); o servidor manda só a diferença. */
      resume?: { tick: number; key: string };
    }
  /** Área da câmera em coordenadas do mundo [x0, y0, x1, y1] (null: tudo); só muda a frequência do envio (21/11). */
  | { t: 'view'; rect: [number, number, number, number] | null }
  /** A página foi escondida ou voltou (26/12): só para o registro de quedas. O navegador manda com `awayNotes` no `welcome`. */
  | { t: 'away'; on: boolean }
  /** `opening` (29/12): a Batalha Rápida com a abertura de quem nunca jogou. */
  | { t: 'create_room'; mode: RoomMode; countryId: string; isPublic?: boolean; opening?: boolean }
  | { t: 'list_rooms' }
  | { t: 'community_join' }
  | { t: 'community_leave' }
  | { t: 'community_say'; text: string }
  | { t: 'community_report'; id: number; reason: ReportReason }
  | { t: 'community_mod'; action: 'delete' | 'mute'; id: number; minutes?: number }
  | { t: 'feedback'; category: FeedbackCategory; message: string; rating?: number }
  | { t: 'client_diag'; kind: ClientDiagKind; detail?: string; device?: ClientDevice; inMatch?: boolean }
  | { t: 'join_room'; code: string; countryId: string }
  | { t: 'leave_room' }
  | { t: 'set_country'; countryId: string }
  | { t: 'set_ready'; ready: boolean }
  | { t: 'start' }
  /** `scope: 'battle'`: ordem às tropas na batalha local de uma operação (Fase 8). */
  /**
   * `seq` (KNPS Fase 3, 13/12): número crescente da ordem, para o servidor ignorar a repetida e dizer, na volta de uma
   * queda, a última que recebeu (`orders_seen`). Opcional: o navegador só manda com o servidor anunciando `orderSeq`.
   */
  | { t: 'cmd'; cmd: Command; scope?: 'battle'; seq?: number }
  | { t: 'national'; cmd: NationalCommand; seq?: number }
  | { t: 'set_balance'; mode: BalanceMode }
  | { t: 'set_difficulty'; difficulty: Difficulty }
  /** Anfitrião: número de nações da sala e tipo de mapa. */
  | { t: 'set_room'; maxPlayers?: number; mapType?: MapType | 'random'; isPublic?: boolean; name?: string; victoryMode?: VictoryMode; globalEvents?: boolean; epoch?: RoomEpoch }
  | { t: 'add_bot' }
  | { t: 'remove_bot'; slot: Slot }
  /** Anfitrião: país de um bot (ou sorteado entre os livres). */
  | { t: 'set_bot_country'; slot: Slot; countryId: string | 'random' }
  /** Time de um jogador (o próprio, ou de um bot pelo anfitrião); null = sem time. */
  | { t: 'set_team'; slot: Slot; team: number | null }
  /** Cor da nação (2.4.0): a própria vaga, ou a de um bot pelo anfitrião; null volta à automática. */
  | { t: 'set_color'; slot: Slot; color: NationColorId | null }
  | { t: 'pause'; paused: boolean }
  | { t: 'speed'; speed: GameSpeed }
  | { t: 'surrender' }
  /** Tutorial: fato da tela do jogador ou pedido de pular (07/11). */
  | { t: 'tutorial'; fact?: TutorialFact; skip?: 'step' | 'chapter' }
  /** `channel` (05/12): 'all' para todos, 'allies' só para aliados (no modo time, o time). Sem o campo, 'all'. */
  | { t: 'chat'; text: string; channel?: ChatChannel }
  /** Voz (05/12): entrar num canal, sair, e a sinalização WebRTC para outro jogador do mesmo canal. */
  | { t: 'voice_join'; channel: ChatChannel }
  | { t: 'voice_leave' }
  | { t: 'voice_signal'; to: Slot; data: VoiceSignal }
  | { t: 'ping'; n: number }
  /**
   * Resultado de uma partida contra a IA que rodou no navegador (22/11, `server/local/`): o servidor confere a forma e
   * grava no histórico como partida local (sem a garantia do anticheat; a partida contra a IA não é competitiva).
   */
  | { t: 'local_match'; id: string; rec: unknown }
  /**
   * Partidas salvas (24/11, `docs/PARTIDAS_SALVAS.md`): salvar e sair (contra a IA na hora; entre humanos, todos
   * aceitam), listar, retomar e apagar.
   */
  | { t: 'suspend'; action: 'request' | 'accept' | 'decline' }
  /** Virada de era da Grande Guerra (25/12): o caminho escolhido (`AUT` ou `HUN`) e o aviso de que a cena acabou. */
  | { t: 'epoch_path'; key: string }
  | { t: 'sandbox_epoch' }
  | { t: 'epoch_ready' }
  | { t: 'saved_list' }
  | { t: 'saved_resume'; code: string }
  | { t: 'saved_delete'; code: string }
  /**
   * Torneio diário (07/12, `docs/TORNEIO_DIARIO.md`): pedir o estado, inscrever-se (ou desistir) e, com a sala aberta,
   * entrar na partida do dia.
   */
  | { t: 'tournament' }
  | { t: 'tournament_signup'; on: boolean }
  | { t: 'tournament_enter'; countryId: string }
  /** Patente (27/12): pede a própria, em dia (o servidor também a manda sozinho na entrada e no fim da partida). */
  | { t: 'rank' };

/** Partida salva para continuar depois (lista do menu). */
export interface SavedMatchInfo {
  code: string;
  mode: RoomMode;
  savedAt: number;
  /** Dia do cenário quando foi salva. */
  day: number;
  players: { name: string; countryId: string; isAI: boolean; me?: boolean }[];
  /** Já reaberta por outro comandante e esperando os demais. */
  waiting?: boolean;
}

/** Regras das partidas salvas. */
export const SAVED_MATCHES = {
  /** Uma partida salva vale por 30 dias. */
  maxAgeMs: 30 * 24 * 60 * 60_000,
  /** Partidas salvas por jogador. */
  maxPerUser: 5,
  /** Prazo para os outros comandantes aceitarem salvar. */
  voteMs: 30_000,
  /** Reaberta: prazo para todos os comandantes voltarem antes de ela ser salva de novo. */
  waitMs: 10 * 60_000,
  /** Salvamento automático por queda (22/12): vagas além do limite, para não perder a partida por falta de espaço. */
  autoExtra: 3,
  /** Banco fora do ar na hora de salvar sozinha: nova tentativa a cada tanto, até desistir. */
  autoRetryMs: 30_000,
  autoGiveUpMs: 10 * 60_000,
} as const;

/** Virada de era: prazo da escolha do país e teto da cena (quem não responde não segura a partida). */
export const EPOCH_TURN = { choiceMs: 45_000, showMs: 95_000 } as const;

export type ServerMessage =
  /** `orderSeq`: o servidor numera as ordens e reenviadas não se repetem (KNPS Fase 3); ausente nos servidores antigos. */
  | { t: 'welcome'; user: PublicUser; serverVersion: string; orderSeq?: true; awayNotes?: true }
  /** Última ordem numerada recebida deste jogador na partida (na volta de uma queda); o navegador reenvia as seguintes. */
  | { t: 'orders_seen'; seq: number }
  /** KNPS: ping de rede medido pelo servidor (ms) e a região deste servidor (vazia sem configuração). */
  | { t: 'net'; rtt: number; region: string }
  | { t: 'error'; code: string; message: string }
  | { t: 'room'; room: RoomInfo | null }
  | { t: 'room_list'; rooms: PublicRoomSummary[] }
  /** Partidas salvas (24/11). */
  | { t: 'saved_list'; items: SavedMatchInfo[] }
  /** Um comandante pediu para salvar e sair: faltam os nomes em `waiting` aceitarem. */
  | { t: 'suspend_vote'; by: string; waiting: string[]; secondsLeft: number }
  /** Votação encerrada sem salvar (recusa ou prazo). */
  | { t: 'suspend_vote_end'; reason: string }
  /** Virada de era: este jogador escolhe o país da Segunda (`options`); sem opções, só espera quem está escolhendo. */
  | { t: 'epoch_choice'; options: string[]; secondsLeft: number }
  /** Virada de era feita: o país de cada vaga na Segunda e o dia em que ela começou. */
  | { t: 'epoch_turn'; players: { slot: Slot; countryId: string }[]; day: number }
  /** A partida foi salva e a sala fechada: volta ao menu. */
  /** `auto`: a partida contra a IA foi salva sozinha porque o jogador caiu e não voltou no prazo (22/12). */
  | { t: 'suspended'; code: string; auto?: true }
  /** Outro comandante reabriu uma partida salva de que você participa. */
  | { t: 'saved_invite'; code: string; by: string }
  /** Torneio diário (07/12): o estado para este jogador (pedido, mudança na lista ou abertura da sala). */
  | { t: 'tournament'; info: TournamentInfo }
  /** Patente do próprio jogador (27/12); `view` nulo para convidado. `gain`: o que a partida que acabou rendeu. */
  | { t: 'rank'; view: RankView | null; gain?: RankGain }
  | { t: 'feedback_ok' }
  /** Resultado da partida local recebido (o navegador apaga a cópia guardada). */
  | { t: 'local_match_ok'; id: string }
  | { t: 'community_history'; messages: CommunityMessage[]; online: number; you: string; moderator?: boolean }
  | { t: 'community_remove'; id: number }
  | { t: 'community_notice'; text: string }
  | { t: 'community_msg'; msg: CommunityMessage }
  | { t: 'community_online'; online: number }
  | { t: 'match_start'; match: MatchStartInfo }
  | { t: 'snapshot'; s: Snapshot; paused: boolean; speed: GameSpeed; pausedBy: string | null; scope?: 'battle'; opId?: number }
  /** Batalha local de uma operação começou: mapa e contexto da região (o jogador é o slot 0). */
  | { t: 'battle_start'; battle: BattleInfo }
  /** Batalha local encerrada: resultado já reconciliado com a campanha. */
  | { t: 'battle_end'; opId: number; result: OperationResult }
  /** Operações expedicionárias do jogador: setores dos países em guerra e operações. */
  | { t: 'operations'; ops: OperationsView }
  | { t: 'match_end'; end: MatchEndInfo }
  /** Jornal da partida (27/12): notícia nova, ou (`all`) o arquivo de quem entrou ou voltou. */
  | { t: 'news'; facts: Fact[]; all?: true }
  /** Tropas com história deste jogador que nasceram ou mudaram (`all`: a lista inteira). */
  | { t: 'legends'; list: Legend[]; all?: true }
  /** `nations` traz só a nação do próprio jogador; as demais vêm filtradas em `diplomacy`. */
  | { t: 'national'; day: number; date: string; nations: NationView[]; events: NationalEvent[]; diplomacy: DiplomacyView }
  | { t: 'cmd_rejected'; reason: string }
  | { t: 'tutorial'; view: TutorialView }
  | { t: 'skirmish'; view: SkirmishView }
  | { t: 'chat'; from: string; text: string; system?: boolean; channel?: ChatChannel }
  /** Quem está em cada canal de voz que o jogador pode ver (o canal dos aliados só aparece para os aliados). */
  | { t: 'voice_state'; members: VoiceMember[] }
  | { t: 'voice_signal'; from: Slot; data: VoiceSignal }
  | { t: 'pong'; n: number };

export const MAX_CHAT_LENGTH = 200;

/** Canal do chat e da voz (05/12): todos ou só os aliados (no modo time, o time). */
export type ChatChannel = 'all' | 'allies';
export interface VoiceMember {
  slot: Slot;
  name: string;
  channel: ChatChannel;
}
/** Mensagem de sinalização WebRTC (oferta/resposta ou candidato ICE), repassada pelo servidor sem interpretar. */
export type VoiceSignal = { sdp: { type: 'offer' | 'answer'; sdp: string } } | { candidate: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null } };
/** Tamanho máximo de uma mensagem do chat da Comunidade. */
export const MAX_COMMUNITY_LENGTH = 300;
