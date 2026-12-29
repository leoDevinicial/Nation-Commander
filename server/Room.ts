import { countriesOf, countryInEpoch, countryName, type RoomEpoch } from '../shared/data/countries.ts';
import { afterTurn, epochOf, turnOptions } from '../shared/data/greatWar.ts';
import type {
  BalanceMode,
  EndReason,
  GameSpeed,
  NationalCommand,
  NationalSummary,
  NationView,
  MatchEndInfo,
  MatchStartInfo,
  RoomInfo,
  PublicRoomSummary,
  RoomMode,
  RoomPlayerInfo,
  ServerMessage,
  VictoryMode,
} from '../shared/protocol.ts';
import { isNationColorId, resolveColors, type NationColorId } from '../shared/colors.ts';
import { EPOCH_TURN, SAVED_MATCHES, type ChatChannel, type VoiceMember, type VoiceSignal } from '../shared/protocol.ts';
import { GAME_VERSION } from '../shared/version.ts';
import type { Command } from '../shared/sim/commands.ts';
import { BUILDINGS, TICK_RATE, Terrain, UNITS, isTunnel, type BuildingType } from '../shared/sim/config.ts';
import { MAP_TYPE_INFO, MAX_NATIONS_FREE, MAX_NATIONS_SUBSCRIBER, generateMatchMap, mapTypesOf, type MapType } from '../shared/sim/matchMap.ts';
import { EPOCH_CLOCK, turnsByTime } from '../shared/sim/epochClock.ts';
import { navalStart } from '../shared/sim/europeMap.ts';
import { Simulation } from '../shared/sim/Simulation.ts';
import { FogMemory, makeSnapshot, type Snapshot } from '../shared/sim/snapshot.ts';
import { SnapshotDeltaEncoder, type DeferFn } from '../shared/net/delta.ts';
import { encodeSnapshotFrame } from '../shared/net/wire.ts';
import { Chronicle, type ChronicleSave } from '../shared/sim/chronicle.ts';
import { REPORT_EVERY_TICKS, medalsFor, pushSample, reportSample, type MatchReport, type ReportSample } from '../shared/sim/report.ts';
import { AI_THINK_TICKS, AI_HARASS_SECONDS, TacticalAI, type TacticalAISave } from '../shared/sim/TacticalAI.ts';
import { DIFFICULTY, type Difficulty, difficultyText } from '../shared/sim/difficulty.ts';
import { policyEffects, type TheaterStats } from '../shared/strategic/policies.ts';
import { SERVICE_BUILDINGS, TREASURY, type TreasuryInputs } from '../shared/strategic/treasury.ts';
import { opUsdOf } from '../shared/sim/upgrades.ts';
import type { BuildingSnapshot } from '../shared/sim/snapshot.ts';
import type { EntityId, SimEvent, Slot } from '../shared/sim/types.ts';
import { NationalAI } from '../shared/strategic/NationalAI.ts';
import { globalFx } from '../shared/strategic/globalEvents.ts';
import { matchTally, recentMatches } from './stats.ts';
import type { DiplomaticAction } from '../shared/strategic/Diplomacy.ts';
import { NationalSimulation, type NationalEvent, type NationalSave } from '../shared/strategic/NationalSimulation.ts';
import { HISTORY_EVERY_DAYS, SCENARIO_START, TICKS_PER_DAY, militaryResearchSpeed } from '../shared/strategic/params.ts';
import { TECHNOLOGIES, type TechId } from '../shared/strategic/technologies.ts';
import { OperationsSystem, operationsView, type Operation, type OperationsSave } from '../shared/strategic/operations.ts';
import { sectorById } from '../shared/data/sectors.ts';
import type { Connection } from './Connection.ts';
import { log } from './logger.ts';
import { kacJournal, type KacEvent } from './kac/journal.ts';
import { publicId } from './kac/identity.ts';
import { BehaviorMonitor } from './kac/behavior.ts';
import { buildIntegrity, type IntegrityCounters, type MatchIntegrity } from './kac/integrity.ts';
import { DISCONNECT_POLICY, PAUSE_POLICY } from './kac/policy.ts';
import { idCipher, newIdKey } from './kac/entityIds.ts';
import type { MatchRecord } from './supabase.ts';
import type { RankGain, RankMatch } from '../shared/rank.ts';
import type { RankDesk } from './ranks.ts';
import { DROP_EVENTS_MAX, type BackDetail, type CutDetail } from '../shared/kap/telemetry.ts';
import { KnpsRoomStats } from './knps/stats.ts';
import { TutorialDirector } from './tutorial/Director.ts';
import { SkirmishDirector } from './skirmish/Director.ts';
import { SKIRMISH } from '../shared/skirmish/script.ts';
import type { TutorialFact } from '../shared/tutorial/script.ts';

export const SNAPSHOT_EVERY = 2; // 10 snapshots/s
type SnapshotMsg = Extract<ServerMessage, { t: 'snapshot' }>;
/** Tropa fora da área da câmera: 1 atualização a cada tantos envios (21/11; com 10/s, 2,5 por segundo). */
export const VIEW_DEFER_EVERY = 4;
/** Folga em volta da área da câmera (células): quem entra na tela ao arrastar já chega em dia. */
export const VIEW_MARGIN_CELLS = 8;
const MAX_COMMANDS_PER_TICK = 20;
/** Semente fixa do mapa do tutorial (Continental, 3 nações). */
const TUTORIAL_SEED = 2026;
/** Partida retomada de um salvamento: tempo extra para os jogadores reconectarem antes do abandono. */
export const RESTORE_GRACE_MS = 5 * 60_000;
/** Lobby em que não sobrou ninguém conectado: espera por este tempo (ms) antes de sumir (24/12). */
export const LOBBY_ALONE_MS = 5 * 60_000;
/** Torneio: quem caiu há menos que isto (ms) quando a hora chega ainda começa a partida. */
const START_ABSENT_MS = 60_000;

/**
 * Estado completo de uma partida em andamento (JSON), para gravar e retomar depois de um
 * reinício do servidor: sala, simulação tática, camada nacional, operações, IA e névoa.
 */
export interface RoomSave {
  format: 1;
  gameVersion: string;
  savedAt: number;
  code: string;
  mode: RoomMode;
  hostUserId: string;
  balanceMode: BalanceMode;
  seed: number;
  startedAt: number;
  speed: GameSpeed;
  /** `color` (2.4.0): cor da nação na partida; salvamento antigo sem ela usa a ordem automática. */
  players: { slot: Slot; userId: string | null; name: string; countryId: string; isAI: boolean; color?: NationColorId; team?: number | null }[];
  /** `Simulation.serialize()` (preserva ±Infinity). */
  sim: string;
  national: NationalSave;
  ops: OperationsSave | null;
  ais: { slot: Slot; state: TacticalAISave }[];
  gdpStart: [Slot, number][];
  fog: [Slot, [EntityId, BuildingSnapshot][]][];
  /** Estradas que cada jogador conhece, inclusive as alheias já vistas (24/12): [célula, rodovia, própria]. */
  fogRoads?: [Slot, [number, boolean, boolean][]][];
  /** Relatório pós-partida em construção (amostras e maior patente por jogador). */
  report?: { samples: ReportSample[]; bestRank: [Slot, number][] };
  /** Diário da partida (27/12). */
  chronicle?: ChronicleSave;
  /** KAC-06: chave da permutação dos ids (só no servidor). Salvamentos antigos não têm: ids seguem sequenciais. */
  idKey?: string;
  /** Partida salva reaberta, ainda esperando todos os comandantes (24/11). */
  suspendWait?: true;
  /** Partida do torneio diário (07/12): o dia ('AAAA-MM-DD' em Washington). */
  tournament?: string;
  /** Grande Guerra: dia de jogo da virada para a Segunda (25/12). */
  epochSince?: number;
  /** KNPS Fase 3: última ordem numerada recebida de cada jogador (24/12; sem ela, a volta reaplicava ordens já feitas). */
  orderSeq?: [Slot, number][];
  /** Patentes (27/12): tick em que cada um saiu da disputa por conta própria ou por queda. */
  quitAt?: [Slot, number][];
  /**
   * Servidor que tem a partida viva (24/12, `RoomManager.serverId`): o principal e a reserva usam o mesmo banco, e sem
   * dono os dois abriam a mesma partida. `released`: ele a gravou ao desligar e não a tem mais.
   */
  host?: string;
  released?: true;
}

interface RoomPlayer extends RoomPlayerInfo {
  /** Cor escolhida no lobby (2.4.0); sem ela, a primeira livre (`resolveColors`). */
  pickedColor?: NationColorId;
  conn: Connection | null;
  disconnectedAt: number | null;
  /** De quando conta o prazo para voltar, descontado o tempo em que a partida ficou vazia (26/12). */
  graceFrom?: number;
  /** Caiu há instantes e ninguém foi avisado ainda (`DISCONNECT_POLICY.quietMs`). */
  quiet?: boolean;
  /** Estava pronto quando caiu no lobby: volta pronto. */
  wasReady?: boolean;
}

/** Quedas de um jogador numa partida (motivo: `Connection.closeCause` ou o código de fechamento). */
interface DropStats {
  count: number;
  longestOfflineS: number;
  causes: Record<string, number>;
  /** Cada queda com o que se sabia na hora (KAP, 24/12; as primeiras `DROP_EVENTS_MAX`). */
  events: DropEvent[];
}
/** Quedas de um jogador com registro na hora (`RoomDeps.onDrop`), por sala: quem cai sem parar não enche o banco. */
const DROP_NOTES_MAX = 40;
/** Por que a conexão fechou, como o servidor viu. */
const causeOf = (conn: Connection): string => conn.closeCause ?? `codigo ${conn.closeCode ?? '?'}`;
interface DropEvent {
  /** Hora, segundos de partida e de conexão. */
  at: string;
  s: number;
  cause: string;
  code: number | null;
  age: number;
  rtt: number | null;
  missed: number;
  /** Maior atraso recente do laço do servidor (ms): separa a culpa do servidor da culpa da rede. */
  lag: number;
  /** Segundos fora (null: não voltou). */
  off: number | null;
}

/** Queda ou volta de um jogador, no instante em que acontece. */
export interface DropNote {
  userId: string;
  name: string;
  room: string;
  inMatch: boolean;
  detail: CutDetail | BackDetail;
}

export interface RoomDeps {
  reconnectGraceMs: number;
  /** Prazo para voltar nas partidas com dois ou mais humanos (padrão: `reconnectGraceMs`). */
  reconnectGracePvpMs?: number;
  /**
   * Prazo quando não sobrou ninguém conectado na partida (26/12; ela espera pausada). Sem ele, valem os dois de cima. Com
   * alguém ainda jogando, o prazo entre humanos continua: ninguém fica preso a quem sumiu.
   */
  reconnectAwayMs?: number;
  /** Registra na hora cada queda e cada volta (26/12, para o KAP): quem nunca volta também conta. */
  onDrop?: (note: DropNote) => void;
  /**
   * Tempo que a vaga no lobby espera por quem caiu (24/12); sem ele, a queda no lobby tira o jogador na hora. Sozinho na
   * sala, a espera é `LOBBY_ALONE_MS`.
   */
  lobbyGraceMs?: number;
  /** Partida encerrada com um jogador fora: o resultado fica guardado para a volta dele. */
  onMissedEnd?: (userId: string, seed: number, end: MatchEndInfo) => void;
  record: (rec: MatchRecord) => Promise<boolean>;
  onEmpty: (room: Room) => void;
  /** Partida encerrada (o salvamento em andamento deixa de valer). */
  onEnded?: (room: Room) => void;
  now?: () => number;
  /** Seed opcional (testes). */
  seed?: number;
  /** Sorteio do país dos bots (padrão: aleatório; com `seed`, o primeiro país livre, como nos testes). */
  random?: () => number;
  /** Controla o laço (testes chamam `advance` manualmente). */
  autoLoop?: boolean;
  /**
   * Partidas salvas (24/11): guarda a partida para continuar depois e fecha a sala (`RoomManager.suspend`). Sem ele
   * (testes, partida sem armazenamento), "salvar e sair" é recusado.
   */
  onSuspend?: (room: Room) => Promise<boolean>;
  /**
   * Salva sozinha a partida contra a IA de quem caiu e não voltou (22/12): `saved`; `back`, o jogador voltou durante a
   * gravação e a partida continua; `full`, sem vaga nas partidas salvas. Erro de gravação: exceção (tenta de novo).
   */
  onAutoSuspend?: (room: Room) => Promise<'saved' | 'back' | 'full'>;
  /** Torneio diário (07/12): fim de uma partida do torneio, com os nomes dos vencedores ("IA" para bot). */
  onTournamentEnd?: (day: string, winners: string[]) => void;
  /** Patentes (27/12): conta a experiência no fim da partida entre jogadores e diz a patente de cada um. */
  ranks?: RankDesk;
  /** Entrega a patente nova ao dono, onde ele estiver (na tela de resultado ou já no menu). */
  onRank?: (userId: string, msg: Extract<ServerMessage, { t: 'rank' }>) => void;
}

/** Quem aparece como autor da pausa enquanto a virada de era está na tela. */
const EPOCH_TURN_LABEL = 'Virada de era';

/**
 * Sala de partida: lobby → partida → fim. O servidor é a autoridade: clientes enviam
 * apenas intenções (comandos), validadas e aplicadas no início do próximo tick.
 */
export class Room {
  status: 'lobby' | 'playing' | 'ended' = 'lobby';
  readonly players: RoomPlayer[] = [];
  hostUserId = '';
  /** Sala pública (lista do menu); só multijogador. */
  isPublic = false;
  /** Nome escolhido pelo anfitrião ('' = padrão "Sala de <anfitrião>"). */
  name = '';
  /** Nações na sala (o anfitrião escolhe de 2 até `nationLimit`). */
  maxPlayers = 2;
  /** Teto de nações: 4 na versão grátis, 6 com o anfitrião assinante; 2 no Sandbox. */
  nationLimit = MAX_NATIONS_FREE;
  mapType: MapType | 'random' = 'continental';
  /** Como se vence (16/11): também por território (padrão) ou só por eliminação. */
  victoryMode: VictoryMode = 'territory';
  /** Época (22/12): 1 = Grande Guerra (os 24 países de 1914, vitória só por eliminação). Só multijogador e contra a IA. */
  epoch: RoomEpoch = 0;
  /** Eventos globais (23/11): o anfitrião liga ou desliga na sala. */
  globalEvents = true;
  /**
   * Torneio diário (07/12, `server/tournament.ts`): a sala não tem anfitrião de verdade. Ninguém muda a operação, adiciona
   * bots ou inicia; o servidor completa com bots e começa sozinho em `startsAt`. Só se entra pelo botão do torneio.
   */
  tournament: { day: string; startsAt: number } | null = null;
  balanceMode: BalanceMode = 'parity';
  difficulty: Difficulty = 'normal';
  national: NationalSimulation | null = null;
  private nationalAIs: NationalAI[] = [];
  private pendingNational: { slot: Slot; cmd: NationalCommand; conn: Connection | null }[] = [];
  private nationalEvents: NationalEvent[] = [];
  private gdpStart = new Map<Slot, number>();
  /** Relatório pós-partida: amostras do teatro e a maior patente alcançada por jogador. */
  private reportSamples: ReportSample[] = [];
  /** Diário da partida (27/12, `shared/sim/chronicle.ts`); nulo no tutorial. */
  private chronicle: Chronicle | null = null;
  private chronicleNational: NationalEvent[] = [];
  private bestRank = new Map<Slot, number>();
  private fogMemory = new Map<Slot, FogMemory>();
  /** Snapshots delta (15/11): último estado enviado a cada jogador (`shared/net/delta.ts`). */
  private deltas = new Map<Slot, SnapshotDeltaEncoder>();
  /** Última versão de território enviada a cada jogador (o mapa só vai quando muda). */
  private territorySent = new Map<Slot, number>();

  sim: Simulation | null = null;
  private ais: TacticalAI[] = [];
  private pending: { slot: Slot; cmd: Command; conn: Connection | null }[] = [];
  /** Ordens às tropas nas batalhas locais das operações (Fase 8). */
  private pendingBattle: { slot: Slot; cmd: Command; conn: Connection | null }[] = [];
  private ops: OperationsSystem | null = null;
  private battleFog = new Map<number, FogMemory>();
  private opsDirty = new Set<Slot>();
  private events: SimEvent[] = [];
  /** KNPS-02: eventos de um jogador cujo snapshot foi pulado por congestionamento (vão no próximo). */
  private carryEvents = new Map<Slot, SimEvent[]>();
  /** KNPS: medições de rede e de tick desta partida (sem dados pessoais). */
  readonly knps = new KnpsRoomStats();
  /**
   * KNPS Fase 1 (13/12): ordem → resultado. Hora (relógio real) em que a primeira ordem ainda não aplicada do jogador
   * entrou na fila; depois do tick que a aplica, passa para `orderApplied` até sair o primeiro snapshot dele.
   */
  private readonly orderQueued = new Map<Slot, number>();
  private readonly orderApplied = new Map<Slot, number>();
  /**
   * KNPS Fase 3 (13/12): última ordem numerada (`seq`) recebida de cada jogador nesta partida. Repetida ou mais velha é
   * ignorada; na volta de uma queda, o jogador recebe esse número (`orders_seen`) e reenvia só as seguintes. Não vai no
   * salvamento: depois de um reinício do servidor, as ordens dos últimos segundos reenviadas valem (o estado voltou ao
   * salvamento, de antes delas).
   */
  private readonly orderSeq = new Map<Slot, number>();
  paused = false;
  pausedBy: string | null = null;
  speed: GameSpeed = 1;
  private seed = 0;
  private startedAt = 0;
  private loop: ReturnType<typeof setInterval> | null = null;
  private lastLoopTime = 0;
  private accumulator = 0;
  private endReason: EndReason | null = null;
  /** Tick em que cada um se rendeu, saiu ou caiu de vez (patentes: a presença conta até ali). */
  private readonly quitAt = new Map<Slot, number>();
  private readonly now: () => number;
  /** Até quando ninguém perde por abandono (partida retomada após reinício do servidor). */
  private graceUntil = 0;
  /** A pausa foi automática, pela queda da conexão (volta sozinha na reconexão). */
  private pausedForDisconnect = false;
  /** Início da pausa automática por queda numa partida entre humanos (null: não há; a da retomada não expira). */
  private disconnectPausedAt: number | null = null;
  /** Pausas automáticas por queda já usadas por jogador (`DISCONNECT_POLICY.pausesPerPlayer`). */
  private readonly disconnectPauses = new Map<Slot, number>();
  /** Quedas de cada jogador na partida: vão para o log do servidor e para o histórico (`report.connection`). */
  private readonly drops = new Map<Slot, DropStats>();
  /** Quedas já registradas na hora, por usuário (inclui a sala de espera). */
  private readonly dropNotes = new Map<string, number>();
  /** Desde quando não há ninguém conectado na partida (só com `reconnectAwayMs`; null: há alguém). */
  private emptySince: number | null = null;
  /** Rodízio do envio por área da câmera, por jogador (`viewDefer`). */
  private readonly viewRound = new Map<Slot, number>();
  /** KAC-02: pausas já usadas por jogador, quem pausou e quando (partidas entre humanos). */
  private readonly pausesUsed = new Map<Slot, number>();
  private pausedSlot: Slot | null = null;
  private pausedAt = 0;
  /** KAC: ordens aceitas e recusadas e alertas por jogador (relatório de integridade) e o monitor de automação. */
  private readonly kacCounters = new Map<Slot, IntegrityCounters>();
  private readonly behavior = new BehaviorMonitor();
  /** Eventos de segurança relevantes (média ou maior) desta sala durante a partida. */
  private kacEvents = 0;
  /** Diretor do tutorial (só no modo `tutorial`). */
  private tutorial: TutorialDirector | null = null;
  /** Diretor da Batalha Rápida (só no modo `skirmish`). */
  private skirmish: SkirmishDirector | null = null;
  /** Batalha Rápida pedida com a abertura de quem nunca jogou (29/12). */
  private withOpening = false;
  /** KAC-06: chave secreta da permutação dos ids desta partida (nunca vai para o cliente). */
  private idKey: string | null = null;

  /** `host` nulo: sala retomada de um salvamento (ver `Room.restore`). */
  private readonly rand: () => number;

  constructor(
    readonly code: string,
    readonly mode: RoomMode,
    host: { conn: Connection; countryId: string } | null,
    private readonly deps: RoomDeps,
  ) {
    this.now = deps.now ?? Date.now;
    this.rand = deps.random ?? (deps.seed !== undefined ? () => 0 : Math.random);
    if (!host) return;
    const countryId = this.countryHere(host.countryId);
    this.hostUserId = host.conn.user!.id;
    this.nationLimit = mode === 'sandbox' || mode === 'skirmish' ? 2 : mode === 'tutorial' ? 3 : host.conn.user!.subscriber ? MAX_NATIONS_SUBSCRIBER : MAX_NATIONS_FREE;
    this.addHuman(host.conn, countryId);
    if (mode === 'tutorial') {
      // tutorial (07/11): o aliado e a Força Vermelha, ambos parados até o diretor mandar
      const ally = randomFreeCountry([countryId], this.rand, this.epoch);
      const enemy = randomFreeCountry([countryId, ally], this.rand, this.epoch);
      for (const [slot, name, country] of [
        [1, 'Nação Aliada', ally],
        [2, 'Força Vermelha', enemy],
      ] as const)
        this.players.push({ slot, userId: null, name, countryId: country, ready: true, isAI: true, connected: true, conn: null, disconnectedAt: null });
      this.maxPlayers = 3;
      this.mapType = 'continental';
    } else if (mode !== 'pvp') {
      this.players.push({
        slot: 1,
        userId: null,
        name: mode === 'skirmish' ? 'Força Vermelha' : 'IA Tática',
        countryId: randomFreeCountry([countryId], this.rand, this.epoch),
        ready: true,
        isAI: true,
        connected: true,
        conn: null,
        disconnectedAt: null,
      });
      if (mode === 'skirmish') this.mapType = 'continental';
    }
  }

  // ------------------------------------------------------------ lobby

  info(): RoomInfo {
    return {
      code: this.code,
      mode: this.mode,
      // KAC-05: os outros jogadores recebem só ids públicos
      hostUserId: publicId(this.hostUserId),
      status: this.status,
      players: this.publicPlayers(),
      maxPlayers: this.maxPlayers,
      balanceMode: this.balanceMode,
      mapType: this.mapType,
      victoryMode: this.victoryMode,
      globalEvents: this.globalEvents,
      ...(this.epoch ? { epoch: this.epoch } : {}),
      nationLimit: this.nationLimit,
      ...(this.isPublic ? { isPublic: true } : {}),
      name: this.displayName(),
      ...(this.mode !== 'pvp' || this.players.some((p) => p.isAI) ? { difficulty: this.difficulty } : {}),
      ...(this.tournament ? { tournament: { ...this.tournament } } : {}),
    };
  }

  /** Linha da lista pública (null quando a sala não deve aparecer: privada, em jogo ou cheia). */
  publicSummary(): PublicRoomSummary | null {
    if (!this.isPublic || this.mode !== 'pvp' || this.status !== 'lobby' || this.players.length >= this.maxPlayers) return null;
    const host = this.players.find((p) => p.userId === this.hostUserId);
    if (!host?.connected) return null;
    return { code: this.code, name: this.displayName(), hostName: host.name, players: this.players.length, maxPlayers: this.maxPlayers, mapType: this.mapType, countries: this.players.map((p) => p.countryId), ...(this.epoch ? { epoch: this.epoch } : {}), ...this.publicRanks() };
  }

  /** Patentes de quem já está na sala, para a lista pôr perto as do nível de quem procura. */
  private publicRanks(): { ranks?: number[] } {
    const ranks = this.players.map((p) => this.rankOf(p)).filter((r) => r !== null);
    return ranks.length ? { ranks } : {};
  }

  private rankOf(p: RoomPlayer): number | null {
    return p.isAI || !p.userId ? null : (this.deps.ranks?.rankOf(p.userId) ?? null);
  }

  /** Nome mostrado: o escolhido pelo anfitrião ou "Sala de <anfitrião>". */
  displayName(): string {
    if (this.name) return this.name;
    const host = this.players.find((p) => p.userId === this.hostUserId);
    return host ? `Sala de ${host.name}` : `Sala ${this.code}`;
  }

  hasUser(userId: string): boolean {
    return this.players.some((p) => p.userId === userId);
  }

  get humanCount(): number {
    return this.players.filter((p) => !p.isAI).length;
  }

  join(conn: Connection, countryId: string): string | null {
    if (this.status !== 'lobby') return 'A partida já começou';
    if (this.hasUser(conn.user!.id)) return null;
    if (this.players.length >= this.maxPlayers) return 'Sala cheia';
    this.addHuman(conn, countryId);
    this.system(`${conn.user!.name} entrou na sala.`);
    this.broadcastRoom();
    return null;
  }

  /** O país pedido na época da sala (Turquia vira Império Otomano); sem correspondente, um livre. */
  private countryHere(id: string): string {
    return countryInEpoch(id, this.epoch) ?? randomFreeCountry(this.players.map((p) => p.countryId), this.rand, this.epoch);
  }

  private addHuman(conn: Connection, countryId: string): void {
    const used = new Set(this.players.map((p) => p.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    this.players.push({
      slot,
      userId: conn.user!.id,
      name: conn.user!.name,
      countryId: this.countryHere(countryId),
      ready: false,
      isAI: false,
      connected: true,
      conn,
      disconnectedAt: null,
    });
    this.players.sort((a, b) => a.slot - b.slot);
    conn.roomCode = this.code;
  }

  /** Saída voluntária. Durante a partida equivale a render-se. */
  leave(conn: Connection): void {
    const p = this.playerOf(conn);
    if (!p) return;
    conn.roomCode = null;
    if (this.voice.delete(p.slot)) queueMicrotask(() => this.broadcastVoice());
    if (this.status === 'playing') {
      p.conn = null;
      p.connected = false;
      this.forfeit(p.slot, 'forfeit');
      return;
    }
    this.removeSeat(p);
  }

  /** Tira o jogador da sala fora da partida (saiu, ou não voltou a tempo) e passa a sala adiante. */
  private removeSeat(p: RoomPlayer): void {
    const idx = this.players.indexOf(p);
    this.players.splice(idx, 1);
    if (this.humanCount === 0) {
      this.dispose();
      this.deps.onEmpty(this);
      return;
    }
    if (this.hostUserId === p.userId) {
      const next = this.players.find((x) => !x.isAI && x.connected) ?? this.players.find((x) => !x.isAI);
      if (next) this.hostUserId = next.userId!;
    }
    if (this.status === 'lobby') this.players.forEach((x) => !x.isAI && (x.ready = false));
    this.system(`${p.name} saiu da sala.`);
    this.broadcastRoom();
  }

  /**
   * Lobby: libera a vaga de quem caiu e não voltou no prazo (24/12). Com alguém esperando, `lobbyGraceMs`; sem ninguém
   * conectado (o anfitrião trocou de aplicativo para mandar o convite), `LOBBY_ALONE_MS`.
   */
  sweepLobby(): void {
    if (this.status !== 'lobby') return;
    const now = this.now();
    const alone = !this.players.some((p) => !p.isAI && p.connected);
    const wait = alone ? LOBBY_ALONE_MS : (this.deps.lobbyGraceMs ?? 0);
    for (const p of this.players.filter((x) => !x.isAI && !x.connected && x.disconnectedAt !== null && now - x.disconnectedAt > wait)) this.removeSeat(p);
  }

  setCountry(conn: Connection, countryId: string): void {
    const p = this.playerOf(conn);
    if (!p || this.status !== 'lobby' || epochOf(countryId) !== this.epoch) return;
    p.countryId = countryId;
    p.ready = false;
    // a IA sempre comanda um país diferente do jogador
    for (const ai of this.players.filter((x) => x.isAI && x.countryId === countryId)) ai.countryId = randomFreeCountry(this.players.map((x) => x.countryId), this.rand, this.epoch);
    this.broadcastRoom();
  }

  setReady(conn: Connection, ready: boolean): void {
    const p = this.playerOf(conn);
    if (!p || this.status !== 'lobby') return;
    p.ready = ready;
    this.broadcastRoom();
  }

  /** Pode mexer na operação: o anfitrião, fora do torneio (lá ninguém muda nada). */
  private hostCan(conn: Connection): boolean {
    return this.status === 'lobby' && !this.tournament && conn.user?.id === this.hostUserId;
  }

  setBalance(conn: Connection, mode: BalanceMode): void {
    if (!this.hostCan(conn)) return;
    this.balanceMode = 'parity';
    void mode;
    // mudar a regra exige nova confirmação dos demais
    this.players.forEach((p) => !p.isAI && p.userId !== this.hostUserId && (p.ready = false));
    this.broadcastRoom();
  }

  setDifficulty(conn: Connection, difficulty: Difficulty): void {
    if (!this.hostCan(conn) || (this.mode === 'pvp' && !this.players.some((p) => p.isAI))) return;
    this.difficulty = difficulty;
    this.system(`Dificuldade da IA: ${DIFFICULTY[difficulty].label} — ${difficultyText(difficulty, this.epoch)}`);
    this.broadcastRoom();
  }

  /** Anfitrião: número de nações e tipo de mapa. */
  setRoom(conn: Connection, opts: { maxPlayers?: number; mapType?: MapType | 'random'; isPublic?: boolean; name?: string; victoryMode?: VictoryMode; globalEvents?: boolean; epoch?: RoomEpoch }): void {
    if (!this.hostCan(conn)) return;
    // Sandbox (03/11): só o tipo de mapa e a época (26/12) mudam (um inimigo fixo, sala privada)
    if (this.mode === 'sandbox') opts = { ...(opts.mapType !== undefined ? { mapType: opts.mapType } : {}), ...(opts.epoch !== undefined ? { epoch: opts.epoch } : {}) };
    if (opts.name !== undefined && opts.name !== this.name) {
      this.name = opts.name;
      this.system(`Sala renomeada: ${this.displayName()}.`);
    }
    if (opts.isPublic !== undefined && this.mode === 'pvp' && opts.isPublic !== this.isPublic) {
      this.isPublic = opts.isPublic;
      this.system(opts.isPublic ? 'Sala pública: aparece na lista do menu.' : 'Sala privada: só entra quem tiver o código.');
    }
    if (opts.maxPlayers !== undefined) this.maxPlayers = Math.max(2, this.players.length, Math.min(this.nationLimit, opts.maxPlayers));
    if (opts.epoch !== undefined && opts.epoch !== this.epoch) this.setEpoch(opts.epoch);
    // na Grande Guerra só se vence eliminando
    if (!this.epoch && opts.victoryMode !== undefined && opts.victoryMode !== this.victoryMode) {
      this.victoryMode = opts.victoryMode;
      this.system(opts.victoryMode === 'elimination' ? 'Vitória só por eliminação.' : 'Vitória por eliminação ou por domínio territorial.');
    }
    if (opts.globalEvents !== undefined && opts.globalEvents !== this.globalEvents) {
      this.globalEvents = opts.globalEvents;
      this.system(opts.globalEvents ? 'Eventos globais ligados: crises e mudanças no mundo durante a partida.' : 'Eventos globais desligados.');
    }
    // o mapa Europa só existe na Grande Guerra
    if (opts.mapType !== undefined && (opts.mapType === 'random' || mapTypesOf(this.epoch).includes(opts.mapType))) {
      this.mapType = opts.mapType;
      this.system(`Mapa: ${opts.mapType === 'random' ? 'sorteado no início' : MAP_TYPE_INFO[opts.mapType].label}.`);
    }
    this.broadcastRoom();
  }

  /** Troca a época da sala: cada comandante segue com o mesmo país na outra época e os demais confirmam de novo. */
  private setEpoch(epoch: RoomEpoch): void {
    this.epoch = epoch;
    this.victoryMode = epoch ? 'elimination' : 'territory';
    if (epoch) this.mapType = 'europe';
    else if (this.mapType === 'europe') this.mapType = 'continental';
    const taken: string[] = [];
    for (const p of [...this.players].sort((a, b) => Number(a.isAI) - Number(b.isAI))) {
      const same = countryInEpoch(p.countryId, epoch);
      // bot nunca repete país; humano sem correspondente recebe um livre
      p.countryId = same && !(p.isAI && taken.includes(same)) ? same : randomFreeCountry(taken, this.rand, epoch);
      taken.push(p.countryId);
      if (!p.isAI && p.userId !== this.hostUserId) p.ready = false;
    }
    this.system(epoch ? 'Época: Grande Guerra, a partir de 1914. Vitória só por eliminação.' : 'Época: hoje.');
  }

  /** Anfitrião: acrescenta uma nação comandada pela IA (bot), com um país ainda livre. */
  addBot(conn: Connection): string | null {
    if (this.status !== 'lobby') return 'A partida já começou';
    if (this.tournament) return 'No torneio, os bots entram sozinhos no horário para completar a sala';
    if (conn.user?.id !== this.hostUserId) return 'Apenas o anfitrião adiciona bots';
    if (this.mode === 'sandbox') return 'O Sandbox tem um único inimigo';
    if (this.players.length >= this.maxPlayers) {
      if (this.maxPlayers >= this.nationLimit)
        return this.nationLimit < MAX_NATIONS_SUBSCRIBER ? `Limite de ${this.nationLimit} nações na versão grátis (assinantes: até ${MAX_NATIONS_SUBSCRIBER})` : `Limite de ${this.nationLimit} nações`;
      this.maxPlayers++;
    }
    const used = new Set(this.players.map((p) => p.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const bots = this.players.filter((p) => p.isAI).length;
    this.players.push({
      slot,
      userId: null,
      name: bots === 0 ? 'IA Tática' : `IA Tática ${bots + 1}`,
      countryId: randomFreeCountry(this.players.map((p) => p.countryId), this.rand, this.epoch),
      ready: true,
      isAI: true,
      connected: true,
      conn: null,
      disconnectedAt: null,
      team: null,
    });
    this.players.sort((a, b) => a.slot - b.slot);
    this.broadcastRoom();
    return null;
  }

  removeBot(conn: Connection, slot: Slot): void {
    if (!this.hostCan(conn)) return;
    const i = this.players.findIndex((p) => p.slot === slot && p.isAI);
    // contra a IA, sempre sobra pelo menos um bot
    if (i < 0 || (this.mode !== 'pvp' && this.players.filter((p) => p.isAI).length <= 1)) return;
    this.players.splice(i, 1);
    this.broadcastRoom();
  }

  /** Anfitrião: país de um bot, ou sorteado entre os que ninguém da sala usa. Dois bots não repetem país. */
  setBotCountry(conn: Connection, slot: Slot, countryId: string | 'random'): void {
    if (!this.hostCan(conn)) return;
    const bot = this.players.find((p) => p.slot === slot && p.isAI);
    if (!bot || (countryId !== 'random' && epochOf(countryId) !== this.epoch)) return;
    const taken = this.players.filter((p) => p !== bot).map((p) => p.countryId);
    if (countryId === 'random') bot.countryId = randomFreeCountry([...taken, bot.countryId], this.rand, this.epoch);
    else if (!taken.includes(countryId)) bot.countryId = countryId;
    else return;
    this.broadcastRoom();
  }

  /**
   * Cor da nação (2.4.0, sugestão de Fireknight886): a própria vaga, ou a de um bot pelo anfitrião, só no lobby. Cor
   * escolhida por outra nação não pode ser pega; a automática de quem não escolheu pode (ela passa para a próxima livre).
   */
  setColor(conn: Connection, slot: Slot, color: NationColorId | null): string | null {
    if (this.status !== 'lobby') return 'A cor só muda antes do início';
    const p = this.players.find((x) => x.slot === slot);
    if (!p) return null;
    const own = !p.isAI && p.userId === conn.user?.id;
    const host = p.isAI && conn.user?.id === this.hostUserId;
    if (!own && !host) return null;
    if (color && this.players.some((x) => x !== p && x.pickedColor === color)) return 'Essa cor já foi escolhida por outra nação';
    if (color) p.pickedColor = color;
    else delete p.pickedColor;
    this.broadcastRoom();
    return null;
  }

  publicPlayers(): RoomPlayerInfo[] {
    const colors = this.colors();
    return this.players.map((p) => {
      const rank = this.rankOf(p);
      return { ...publicPlayer(p, colors.get(p.slot)), ...(rank !== null ? { rank } : {}) };
    });
  }

  /** Cor de cada vaga nesta sala (escolhidas primeiro, depois a primeira livre pela ordem das vagas). */
  colors(): Map<Slot, NationColorId> {
    return resolveColors(this.players.map((p) => ({ slot: p.slot, color: p.pickedColor ?? null })));
  }

  /** Time do próprio jogador, ou de um bot pelo anfitrião (1 a 3; null = sem time). */
  setTeam(conn: Connection, slot: Slot, team: number | null): void {
    // torneio: todos contra todos (sem times)
    if (this.status !== 'lobby' || this.mode === 'sandbox' || this.tournament) return;
    const p = this.players.find((x) => x.slot === slot);
    if (!p) return;
    const own = !p.isAI && p.userId === conn.user?.id;
    const host = p.isAI && conn.user?.id === this.hostUserId;
    if (!own && !host) return;
    p.team = team;
    if (!p.isAI && p.userId !== this.hostUserId) p.ready = false;
    this.broadcastRoom();
  }

  /**
   * Torneio diário: no horário, bots completam a sala até `minNations` nações (com países livres) e a partida começa,
   * sem esperar o "pronto" de ninguém. Sala sem nenhum comandante conectado não começa (false: o chamador a descarta).
   */
  beginTournament(minNations: number, difficulty: Difficulty = 'normal'): boolean {
    if (!this.tournament || this.status !== 'lobby') return false;
    // quem caiu há instantes começa a partida e volta direto para ela (24/12); quem sumiu há mais tempo libera a vaga
    // (até 20h12 ainda dá para assumir um bot)
    const now = this.now();
    for (const p of this.players.filter((x) => !x.isAI && !x.connected)) {
      if (p.disconnectedAt !== null && now - p.disconnectedAt < START_ABSENT_MS) p.quiet = true;
      else this.removeSeat(p);
    }
    if (this.humanCount === 0) return false;
    while (this.players.length < minNations) {
      const used = new Set(this.players.map((p) => p.slot));
      let slot = 0;
      while (used.has(slot)) slot++;
      const bots = this.players.filter((p) => p.isAI).length;
      this.players.push({
        slot,
        userId: null,
        name: bots === 0 ? 'IA Tática' : `IA Tática ${bots + 1}`,
        countryId: randomFreeCountry(this.players.map((p) => p.countryId), this.rand, this.epoch),
        ready: true,
        isAI: true,
        connected: true,
        conn: null,
        disconnectedAt: null,
        team: null,
      });
      this.players.sort((a, b) => a.slot - b.slot);
    }
    this.maxPlayers = Math.max(this.maxPlayers, this.players.length);
    for (const p of this.players) p.ready = true;
    this.difficulty = difficulty;
    this.system(`Torneio: a operação começou. IA: ${DIFFICULTY[difficulty].label}.`);
    this.beginMatch();
    return true;
  }

  /** Torneio em andamento com um bot ainda no jogo (quem chega atrasado pode assumir o país dele). */
  hasLiveBot(): boolean {
    return this.status === 'playing' && !!this.sim && this.players.some((p) => p.isAI && !this.sim!.players[p.slot]?.defeated);
  }

  /**
   * Torneio (07/12): quem chega até `lateJoinMs` depois do início assume o país de um bot, com o que ele já construiu.
   * A IA daquele país para na hora; a partida segue sem pausa. O servidor escolhe o bot (o primeiro ainda no jogo).
   */
  takeOverBot(conn: Connection): string | null {
    if (!this.tournament || this.status !== 'playing' || !this.sim) return 'A partida do torneio não está em andamento.';
    if (this.hasUser(conn.user!.id)) return this.reattach(conn) ? null : 'Não foi possível voltar à partida.';
    const bot = this.players.find((p) => p.isAI && !this.sim!.players[p.slot]?.defeated);
    if (!bot) return 'Todas as nações do torneio de hoje já têm comandante. Até amanhã!';
    const was = bot.name;
    bot.isAI = false;
    bot.userId = conn.user!.id;
    bot.name = conn.user!.name;
    bot.ready = true;
    bot.connected = true;
    bot.disconnectedAt = null;
    bot.conn = conn;
    conn.roomCode = this.code;
    this.ais = this.ais.filter((a) => a.slot !== bot.slot);
    this.nationalAIs = this.nationalAIs.filter((a) => a.slot !== bot.slot);
    this.national?.bots.delete(bot.slot);
    this.sendMatchStart(bot);
    this.system(`${bot.name} chegou e assumiu ${countryName(bot.countryId) || 'a nação'} no lugar de ${was}.`);
    this.broadcastRoom();
    this.resync(bot, conn);
    return null;
  }

  /** Partida conduzida por um diretor (tutorial, Batalha Rápida): não se salva, não conta e a IA fica parada. */
  private get scripted(): boolean {
    return this.mode === 'tutorial' || this.mode === 'skirmish';
  }

  /** Tutorial e Batalha Rápida: a partida começa na hora, sem lobby. */
  beginScripted(opening = false): void {
    if (!this.scripted || this.status !== 'lobby') return;
    this.withOpening = opening;
    this.beginMatch();
  }

  /** Tutorial e abertura: fato da tela ou pedido de pular, só do jogador humano da sala. */
  tutorialInput(conn: Connection, msg: { fact?: TutorialFact; skip?: 'step' | 'chapter' }): void {
    const p = this.playerOf(conn);
    if (this.skirmish && p?.slot === this.skirmish.human) return this.skirmish.input(msg);
    if (!this.tutorial || !p || p.slot !== this.tutorial.human) return;
    if (msg.skip) this.tutorial.skip(msg.skip);
    else if (msg.fact) this.tutorial.fact(msg.fact);
  }

  start(conn: Connection): string | null {
    if (this.status !== 'lobby') return 'A partida já começou';
    if (this.tournament) return 'A partida do torneio começa sozinha no horário';
    if (conn.user!.id !== this.hostUserId) return 'Apenas o anfitrião pode iniciar';
    if (this.players.length < 2) return 'Aguardando outro jogador ou adicione um bot';
    // pelo menos dois lados: times iguais para todos não fazem uma guerra
    const sides = new Set(this.players.map((p) => (p.team ? `t${p.team}` : `s${p.slot}`)));
    if (sides.size < 2) return 'Todos no mesmo time: deixe pelo menos dois lados';
    if (this.players.some((p) => !p.isAI && !p.connected)) return 'Um jogador está reconectando: aguarde ele voltar ou a vaga ser liberada';
    if (!this.players.every((p) => p.ready || p.userId === this.hostUserId)) return 'Nem todos estão prontos';
    this.beginMatch();
    return null;
  }

  // ------------------------------------------------------------ partida

  private beginMatch(): void {
    // tutorial: sempre o mesmo mapa (base com solo fértil, floresta, rocha e minério por perto; ver docs/TUTORIAL.md)
    this.seed = this.deps.seed ?? (this.mode === 'tutorial' ? TUTORIAL_SEED : this.mode === 'skirmish' ? SKIRMISH.seed : (Math.random() * 0xffffffff) >>> 0);
    // slots contínuos (0..n-1) na ordem do lobby: a simulação indexa nações por slot
    this.players.sort((a, b) => a.slot - b.slot).forEach((p, i) => (p.slot = i));
    // a cor fica fixa na partida (quem sair depois não muda a cor de ninguém)
    const colors = this.colors();
    for (const p of this.players) p.pickedColor = colors.get(p.slot);
    const types = mapTypesOf(this.epoch);
    const type = this.mapType === 'random' ? types[this.seed % types.length]! : this.mapType;
    const map = generateMatchMap(this.seed, { nations: this.players.length, type, countries: this.players.map((p) => p.countryId) });
    this.idKey = newIdKey();
    // Batalha Rápida: sem rede elétrica nem combustível (ali só importam as tropas)
    this.sim = new Simulation({ map, playerCount: this.players.length, idCipher: idCipher(this.idKey), ...(this.mode === 'skirmish' ? { power: false, fuel: false } : {}) });
    this.sim.difficulty = this.difficulty;
    // progressão por eras (no Sandbox tudo fica liberado, mas o visual pode avançar)
    this.sim.eras = true;
    // os nomes das cidades (prefeituras e capital) vêm do país de cada jogador
    for (const p of this.players) this.sim.countries[p.slot] = p.countryId;
    this.ais = this.players.filter((p) => p.isAI).map((p) => new TacticalAI(p.slot));
    this.national = new NationalSimulation(
      this.players.map((p) => ({ slot: p.slot, countryId: p.countryId })),
      this.seed,
      this.balanceMode,
    );
    this.nationalAIs = this.players.filter((p) => p.isAI).map((p) => new NationalAI(p.slot, DIFFICULTY[this.difficulty].missiles, DIFFICULTY[this.difficulty].defenseBudgetMul, navalStart(map, p.slot), !!map.seaNodes?.length));
    if (this.mode === 'sandbox' || this.mode === 'skirmish') this.national.policiesActive = false;
    if (this.mode === 'sandbox') this.sim.sandbox = { slots: this.players.filter((p) => !p.isAI).map((p) => p.slot), instant: true, aiActive: false, reveal: false };
    this.wire();
    const sim = this.sim;
    const national = this.national;
    if (sim.sandbox) this.startSandbox();
    // times: quem está no mesmo time começa aliado (no teatro e na diplomacia); vitória do time (06/11)
    this.setupPactRules();
    for (const a of this.players)
      for (const b of this.players)
        if (a.slot < b.slot && a.team && a.team === b.team) {
          sim.setAlliance(a.slot, b.slot, true);
          sim.setMet(a.slot, b.slot);
          national.diplomacy.teamAlliance(a.slot, b.slot, national.day);
        }
    if (this.mode === 'tutorial') {
      sim.tutorial = { slot: 0, timeDiv: 3 };
      // o tutorial termina ao destruir o QG inimigo com qualquer tropa (sem a regra do domínio terrestre)
      sim.groundRule = false;
      this.tutorial = new TutorialDirector(sim, national, 0, 1, 2, (view) => this.playerBySlot(0)?.conn?.send({ t: 'tutorial', view }));
      this.tutorial.setup();
    }
    if (this.mode === 'skirmish') {
      // `sim.tutorial`: obras e treinos mais rápidos e sem vitória territorial ou política
      sim.tutorial = { slot: 0, timeDiv: SKIRMISH.timeDiv };
      sim.groundRule = false;
      this.skirmish = new SkirmishDirector(sim, national, 0, 1, (view) => this.playerBySlot(0)?.conn?.send({ t: 'skirmish', view }), this.withOpening);
      this.skirmish.setup();
    }
    // eventos globais (23/11): só nas partidas normais, se o anfitrião deixou ligados
    national.globalEvents.on = this.globalEvents && (this.mode === 'pvp' || this.mode === 'vs_ai');
    // operações expedicionárias contra governos fora do teatro (Fase 8)
    this.ops = new OperationsSystem(sim, national, this.seed);
    for (const n of this.national.nations) this.gdpStart.set(n.slot, n.gdpUsd);
    this.reportSamples = [this.sampleReport()];
    if (!this.scripted) this.chronicle = new Chronicle(sim, this.seed ^ 0x4a0);
    this.applyNationalModifiers();
    this.status = 'playing';
    this.orderSeq.clear();
    this.startedAt = this.now();
    this.paused = false;
    this.speed = 1;
    for (const p of this.players) if (p.conn) this.sendMatchStart(p);
    this.tutorial?.publish(true);
    this.skirmish?.publish(true);
    this.broadcastRoom();
    this.broadcastSnapshot();
    this.broadcastNational(true);
    log.info('Partida iniciada', { room: this.code, mode: this.mode, seed: this.seed });
    this.startLoop();
  }

  /**
   * Liga as camadas da partida (a guerra nacional libera o combate no teatro; melhorias, pesquisa,
   * verba de obras e comércio consultam a nação). Vale para a partida nova e para a retomada.
   */
  private wire(): void {
    const sim = this.sim!;
    const national = this.national!;
    // a guerra declarada na camada nacional é o que libera o combate no teatro
    national.attachTheater({
      resources: (slot) => sim.players[slot]?.resources ?? null,
      spend: (slot, cost) => void sim.spendResources(slot, cost),
      setWar: (a, b) => sim.setWar(a, b, true),
      stats: (slot) => theaterStats(sim, slot),
      grant: (slot, cost) => sim.grantResources(slot, cost),
      era: (slot) => (sim.isSandbox(slot) ? 4 : sim.eraOf(slot)),
      knowledge: (slot) => (sim.isSandbox(slot) ? Infinity : (sim.players[slot]?.knowledge ?? 0)),
      spendKnowledge: (slot, kp) => sim.spendKnowledge(slot, kp),
      // pactos (06/11): aliança liga a visão compartilhada e libera envio; os dois impedem o ataque
      setPact: (a, b, kind) => {
        sim.setAlliance(a, b, kind === 'alliance');
        sim.setPact(a, b, kind === 'nonaggression');
      },
      setPeace: (a, b) => sim.setWar(a, b, false),
    });
    // melhorias de construções consultam pesquisas, condições nacionais e a verba de obras
    // Sandbox: tudo pesquisado, estabilidade máxima e verba de obras ilimitada (sem mexer no orçamento)
    const free = (slot: Slot) => sim.isSandbox(slot);
    const allTechs = Object.keys(TECHNOLOGIES) as TechId[];
    sim.national = {
      techs: (slot) => (free(slot) ? allTechs : (national.nation(slot)?.research.done ?? [])),
      infrastructureIndex: (slot) => national.nation(slot)?.infrastructureIndex ?? 1,
      humanCapitalIndex: (slot) => national.nation(slot)?.humanCapitalIndex ?? 1,
      stability: (slot) => (free(slot) ? 100 : (national.nation(slot)?.stability ?? 0)),
      worksFundUsd: (slot) => (free(slot) ? 1e15 : (national.nation(slot)?.works.fundUsd ?? 0)),
      chargeWorks: (slot, usd, description) => free(slot) || national.chargeWorks(slot, usd, description),
      refundWorks: (slot, usd, description) => (free(slot) ? undefined : national.refundWorks(slot, usd, description)),
      researchSpeed: (slot) => militaryResearchSpeed(national.nation(slot)?.budget.researchPct ?? 0),
      worksCapUsd: (slot) => national.nation(slot)?.works.capUsd ?? 0,
      approval: (slot) => national.nation(slot)?.approval ?? 50,
      growth: (slot) => national.nation(slot)?.realGrowthPct ?? 2,
      authoritarian: (slot) => authoritarianOf(national.nation(slot)?.policies?.decrees ?? []),
      researching: (slot) => national.nation(slot)?.research.current ?? null,
    };
    // comércio internacional: diplomacia, países da IA e tesouro nacional
    const d = national.diplomacy;
    sim.setTradeLink({
      atWar: (a, b) => d.atWar(a, b),
      knows: (a, b) => d.knows(a, b) && d.knows(b, a),
      sanctioned: (a, b) => !!d.active('sanctions', a, b),
      spendable: (slot) => national.spendableUsd(slot),
      pay: (slot, usd, kind) => national.tradePayment(slot, usd, kind),
      partnerName: (id) => countryName(national.nation(id)?.countryId ?? '') || `Jogador ${id + 1}`,
    });
  }

  /** Times (vitória do time), bots (respondem a pactos na hora) e o modo time na diplomacia (06/11). */
  private setupPactRules(): void {
    const sim = this.sim!;
    const national = this.national!;
    sim.teams = sim.players.map((sp) => this.players.find((p) => p.slot === sp.slot)?.team ?? null);
    sim.territoryVictory = this.victoryMode !== 'elimination';
    national.diplomacy.teamMode = sim.teams.some((t) => t !== null);
    national.bots.clear();
    for (const p of this.players) if (p.isAI) national.bots.add(p.slot);
  }

  /** Sandbox: contato e guerra com a IA desde o início (o combate fica liberado na hora). */
  private startSandbox(): void {
    const sim = this.sim!;
    const national = this.national!;
    sim.sandboxTopUp();
    for (const me of sim.sandbox!.slots)
      for (const ai of this.players.filter((p) => p.isAI)) {
        national.diplomacy.discover(me, ai.slot, 'contato', national.day, undefined, true);
        national.diplomacy.discover(ai.slot, me, 'contato', national.day, undefined, true);
        sim.setMet(me, ai.slot);
        if (national.declareWar(me, ai.slot)) sim.setWar(me, ai.slot, true);
      }
  }

  private startLoop(): void {
    this.lastLoopTime = this.now();
    // KNPS-04: o laço acorda a cada 10 ms (antes 25 ms): o tick sai no máximo ~10 ms depois da hora, em vez de ~25 ms
    if (this.deps.autoLoop !== false) this.loop = setInterval(() => this.onLoop(), 1000 / TICK_RATE / 5);
  }

  // ------------------------------------------------------------ salvar e retomar

  /** Ids dos jogadores humanos (para achar a partida salva quando um deles volta). */
  userIds(): string[] {
    return this.players.filter((p) => !p.isAI && p.userId).map((p) => p.userId!);
  }

  get tick(): number {
    return this.sim?.tick ?? 0;
  }

  /** Estado completo da partida em andamento (null fora da partida). */
  toSave(): RoomSave | null {
    // o tutorial e a Batalha Rápida não são retomados (o diretor não vai no salvamento): curto, recomeça do menu
    if (this.status !== 'playing' || !this.sim || !this.national || this.scripted) return null;
    const colors = this.colors();
    return {
      format: 1,
      gameVersion: GAME_VERSION,
      savedAt: this.now(),
      code: this.code,
      mode: this.mode,
      hostUserId: this.hostUserId,
      balanceMode: this.balanceMode,
      seed: this.seed,
      startedAt: this.startedAt,
      speed: this.speed,
      players: this.players.map((p) => ({ slot: p.slot, userId: p.userId, name: p.name, countryId: p.countryId, isAI: p.isAI, color: colors.get(p.slot), ...(p.team ? { team: p.team } : {}) })),
      sim: this.sim.serialize(),
      national: this.national.toSave(),
      ops: this.ops?.toSave() ?? null,
      ais: this.ais.map((a) => ({ slot: a.slot, state: a.toSave() })),
      gdpStart: [...this.gdpStart],
      fog: [...this.fogMemory].map(([slot, m]) => [slot, [...m.known]]),
      fogRoads: [...this.fogMemory].map(([slot, m]) => [slot, [...m.roads].map(([i, r]) => [i, r.hw, r.own])]),
      report: { samples: this.reportSamples, bestRank: [...this.bestRank] },
      ...(this.chronicle ? { chronicle: this.chronicle.toSave() } : {}),
      ...(this.idKey ? { idKey: this.idKey } : {}),
      ...(this.awaitingAll ? { suspendWait: true as const } : {}),
      ...(this.tournament ? { tournament: this.tournament.day } : {}),
      ...(this.epochSince !== null ? { epochSince: this.epochSince } : {}),
      ...(this.orderSeq.size ? { orderSeq: [...this.orderSeq] } : {}),
      ...(this.quitAt.size ? { quitAt: [...this.quitAt] } : {}),
    };
  }

  /**
   * Retoma uma partida salva: todos começam desconectados; os humanos têm RESTORE_GRACE_MS para
   * voltar (contra a IA a partida fica pausada até lá). Continuar daqui é idêntico a continuar da
   * partida original.
   */
  static restore(save: RoomSave, deps: RoomDeps, opts: { fromSaved?: boolean } = {}): Room {
    if (save.format !== 1) throw new Error(`Formato de salvamento não suportado: ${String(save.format)}`);
    const room = new Room(save.code, save.mode, null, deps);
    const now = room.now();
    room.hostUserId = save.hostUserId;
    if (save.tournament) room.tournament = { day: save.tournament, startsAt: save.startedAt };
    room.balanceMode = 'parity';
    room.seed = save.seed;
    room.startedAt = save.startedAt;
    room.speed = save.speed;
    for (const { color, ...p } of save.players) room.players.push({ ...p, ...(isNationColorId(color) ? { pickedColor: color } : {}), ready: true, connected: p.isAI, conn: null, disconnectedAt: p.isAI ? null : now });
    room.players.sort((a, b) => a.slot - b.slot);
    room.epoch = epochOf(room.players[0]?.countryId) ? 1 : 0;
    room.epochSince = save.epochSince ?? null;
    room.sim = Simulation.deserialize(save.sim);
    // KAC-06: a mesma chave, para os ids seguintes continuarem únicos e iguais aos da partida original
    if (save.idKey) {
      room.idKey = save.idKey;
      room.sim.idCipher = idCipher(save.idKey);
    }
    room.difficulty = room.sim.difficulty;
    room.victoryMode = room.sim.territoryVictory ? 'territory' : 'elimination';
    room.national = new NationalSimulation(
      room.players.map((p) => ({ slot: p.slot, countryId: p.countryId })),
      save.seed,
      save.balanceMode,
    );
    room.national.load(save.national);
    room.globalEvents = room.national.globalEvents.on;
    // times (24/12: não iam no salvamento da sala e a partida em times voltava sem eles); nos de antes, o da simulação
    for (const p of room.players) p.team ??= room.sim.teams[p.slot] ?? null;
    if (save.mode === 'sandbox') room.national.policiesActive = false;
    room.wire();
    room.setupPactRules();
    // salvamentos de antes do encontro no mapa (06/11): quem já se conhecia continua se conhecendo
    for (const a of room.players)
      for (const b of room.players) if (a.slot < b.slot && room.national.diplomacy.knows(a.slot, b.slot) && room.national.diplomacy.knows(b.slot, a.slot)) room.sim.setMet(a.slot, b.slot);
    room.ops = new OperationsSystem(room.sim, room.national, save.seed);
    if (save.ops) room.ops.load(save.ops);
    room.ais = room.players.filter((p) => p.isAI).map((p) => new TacticalAI(p.slot));
    for (const a of room.ais) {
      const st = save.ais.find((x) => x.slot === a.slot);
      if (st) a.load(st.state);
    }
    room.nationalAIs = room.players.filter((p) => p.isAI).map((p) => new NationalAI(p.slot, DIFFICULTY[room.difficulty].missiles, DIFFICULTY[room.difficulty].defenseBudgetMul, !!room.sim && navalStart(room.sim.map, p.slot), !!room.sim?.map.seaNodes?.length));
    for (const [slot, usd] of save.gdpStart) room.gdpStart.set(slot, usd);
    room.reportSamples = save.report?.samples ?? [];
    // salvamento de antes do diário: ele começa agora
    room.chronicle = save.chronicle ? Chronicle.load(room.sim, save.chronicle) : new Chronicle(room.sim, save.seed ^ 0x4a0);
    for (const [slot, r] of save.report?.bestRank ?? []) room.bestRank.set(slot, r);
    for (const [slot, seq] of save.orderSeq ?? []) room.orderSeq.set(slot, seq);
    for (const [slot, tick] of save.quitAt ?? []) room.quitAt.set(slot, tick);
    for (const [slot, known] of save.fog) {
      const m = new FogMemory();
      for (const [id, b] of known) m.known.set(id, b);
      for (const [i, hw, own] of save.fogRoads?.find(([s]) => s === slot)?.[1] ?? []) m.roads.set(i, { hw, own });
      room.fogMemory.set(slot, m);
    }
    room.applyNationalModifiers();
    room.status = 'playing';
    room.graceUntil = now + RESTORE_GRACE_MS;
    if (opts.fromSaved || save.suspendWait) {
      // partida salva reaberta: ninguém perde por ausência; fica pausada até todos os comandantes voltarem
      room.awaitingAll = true;
      room.awaitingSince = now;
      room.paused = true;
      room.pausedBy = 'Aguardando os comandantes';
    } else if (save.mode !== 'pvp') {
      room.paused = true;
      room.pausedBy = room.players.find((p) => !p.isAI)?.name ?? null;
      room.pausedForDisconnect = true;
    } else {
      // entre humanos (24/12): antes a partida andava com quem voltasse primeiro. Espera todos; o teto da pausa
      // (`DISCONNECT_POLICY.pauseMs`) conta a partir do primeiro que voltar
      room.paused = true;
      room.pausedBy = 'Aguardando os comandantes';
      room.pausedForDisconnect = true;
    }
    room.markEmpty();
    room.startLoop();
    return room;
  }

  /**
   * Terreno do mapa para um jogador (névoa de guerra): estrada alheia que ele ainda não viu volta ao terreno de antes
   * (importa ao reconectar ou retomar, quando o mapa já tem estradas). As que ele conhece chegam pelo snapshot.
   */
  private terrainFor(slot: Slot): string {
    const sim = this.sim!;
    if (!sim.roads.length) return sim.map.terrain.join('');
    const known = this.fogMemory.get(slot)?.roads;
    const t = [...sim.map.terrain];
    // túnel (23/11): vai sempre com a rocha de antes (o cliente desenha a montanha por cima e as bocas do túnel)
    for (const r of sim.roads) if (isTunnel(r) || (!sim.ended && r.owner !== slot && !known?.has(r.i))) t[r.i] = r.prev ?? Terrain.Plains;
    return t.join('');
  }

  private sendMatchStart(p: RoomPlayer): void {
    this.deltas.get(p.slot)?.reset();
    const sim = this.sim!;
    const match: MatchStartInfo = {
      seed: this.seed,
      yourSlot: p.slot,
      players: this.publicPlayers(),
      terrain: this.terrainFor(p.slot),
      width: sim.map.width,
      height: sim.map.height,
      cellSize: sim.map.cellSize,
      resourceNodes: sim.map.resourceNodes,
      ...(sim.map.gemNodes?.length ? { gemNodes: sim.map.gemNodes } : {}),
      ...(sim.map.seaNodes?.length ? { seaNodes: sim.map.seaNodes } : {}),
      spawns: sim.map.spawns,
      ...(sim.map.kind ? { mapKind: sim.map.kind } : {}),
      ...(sim.map.spring ? { spring: sim.map.spring } : {}),
      ...(this.epochSince !== null ? { epochSince: this.epochSince } : {}),
      tickRate: TICK_RATE,
      snapshotEvery: SNAPSHOT_EVERY,
      canControlSpeed: this.mode !== 'pvp',
      mode: this.mode,
      difficulty: this.difficulty,
      balanceMode: this.balanceMode,
      scenarioStart: SCENARIO_START,
      ticksPerDay: TICKS_PER_DAY,
    };
    p.conn?.send({ t: 'match_start', match });
    this.sendChronicle(p);
  }

  /** Laço com acumulador: mantém exatamente TICK_RATE ticks/s × velocidade. */
  private onLoop(): void {
    const now = this.now();
    const elapsed = Math.min(now - this.lastLoopTime, 250); // limita saltos após travamentos
    this.lastLoopTime = now;
    this.checkQuietDrops(now);
    this.checkDisconnects();
    this.checkSuspendTimers();
    this.checkEpochTurn();
    // KAC-02: pausa de jogador nas partidas entre humanos volta sozinha depois do limite
    if (this.paused && this.pausedSlot !== null && now - this.pausedAt >= PAUSE_POLICY.maxMs) {
      this.paused = false;
      this.pausedBy = null;
      this.pausedSlot = null;
      this.system(`Pausa encerrada automaticamente (máximo de ${PAUSE_POLICY.maxMs / 1000} s).`);
      this.broadcastSnapshot();
    }
    if (this.paused && this.disconnectPausedAt !== null && now - this.disconnectPausedAt >= DISCONNECT_POLICY.pauseMs) {
      // ninguém conectado: não há por quem continuar; segue parada até alguém voltar ou o prazo da queda vencer
      if (!this.activeHumans().some((p) => p.connected)) this.disconnectPausedAt = null;
      else this.dropPauseOver();
    }
    // a pausa de alguém acabou (ou nem houve) e não há humano conectado: espera em vez de andar sozinha
    if (this.status === 'playing' && !this.paused) {
      const humans = this.activeHumans();
      if (humans.length && !humans.some((p) => p.connected)) this.waitForHumans(humans[0]!.name);
    }
    if (this.status !== 'playing' || this.paused || this.turn) {
      // KNPS Fase 1: ordem dada antes da pausa não conta o tempo parado como atraso (sai da medida)
      if ((this.paused || this.turn) && (this.orderQueued.size || this.orderApplied.size)) {
        this.orderQueued.clear();
        this.orderApplied.clear();
      }
      return;
    }
    this.accumulator += elapsed * this.speed;
    const tickMs = 1000 / TICK_RATE;
    let steps = 0;
    try {
      // KNPS: atraso do laço = quanto do tempo de tick já tinha passado quando o tick saiu
      if (this.accumulator >= tickMs) this.knps.loopLag.push((this.accumulator - tickMs) / Math.max(0.25, this.speed));
      while (this.accumulator >= tickMs && steps < 8 && this.status === 'playing') {
        this.accumulator -= tickMs;
        const t0 = performance.now();
        this.advance();
        this.knps.tickMs.push(performance.now() - t0);
        steps++;
      }
    } catch (err) {
      // um erro na simulação não pode derrubar o servidor (nem as outras partidas): congela esta
      log.error('Erro na simulação; partida pausada', { room: this.code, tick: this.sim?.tick, err: String(err), stack: (err as Error)?.stack });
      this.paused = true;
      this.pausedBy = 'Servidor';
      this.system('Erro interno na simulação: partida pausada. Ela foi salva e pode ser retomada.');
    }
  }

  /** O teto da pausa por queda venceu com alguém ainda jogando: a partida continua sem quem caiu. */
  private dropPauseOver(): void {
    this.endDisconnectPause();
    this.system(`Pausa por queda encerrada (máximo de ${DISCONNECT_POLICY.pauseMs / 1000} s). A partida continua.`);
    this.broadcastRoom();
    this.broadcastSnapshot();
  }

  /** Executa exatamente um tick da simulação (exposto para testes). */
  advance(): void {
    const sim = this.sim;
    if (!sim || this.status !== 'playing' || this.turn) return;
    // voz: as alianças mudam na partida (pacto, rompimento); a lista de quem se ouve é refeita a cada 5 s
    if (this.voice.size && sim.tick % (TICK_RATE * 5) === 0) this.broadcastVoice();
    // Sandbox: a IA inimiga só age quando o jogador liga (senão a base fica parada como alvo)
    if (sim.tick % AI_THINK_TICKS === 0 && !this.scripted && (!sim.sandbox || sim.sandbox.aiActive)) {
      for (const ai of this.ais) {
        const cmds = ai.think(sim);
        // incidente de fronteira (assédio no preparo): abre antes das ordens, para as tropas entrarem
        if (ai.wantsIncident) {
          sim.startIncident(ai.slot, ai.wantsIncident.victim, AI_HARASS_SECONDS, ai.wantsIncident.pos);
          ai.wantsIncident = null;
        }
        for (const cmd of cmds) sim.applyCommand(ai.slot, cmd);
        // a IA pede a guerra pelo mesmo caminho validado do jogador; se faltar algo, tenta depois
        if (ai.wantsWarWith !== null && this.national && !this.national.diplomaticAction(ai.slot, { type: 'declare_war', target: ai.wantsWarWith })) {
          ai.wantsWarWith = null;
          this.broadcastNational();
        }
      }
    }
    const batch = this.pending.splice(0, this.pending.length);
    // KNPS-03: quem deu ordem neste tick recebe o resultado já neste tick (sem esperar a cadência de 100 ms)
    const commanded = new Set<Slot>();
    for (const { slot, cmd, conn } of batch) {
      // a pilotagem do drone (10 por segundo) não precisa: a câmera do piloto já prevê o voo
      if (conn && cmd.type !== 'drone_steer') commanded.add(slot);
      const err =
        cmd.type === 'launch_operation'
          ? this.ops
            ? this.ops.launch(slot, cmd.target, cmd.sectorId, cmd.unitIds)
            : 'Indisponível'
          : cmd.type === 'operation_retreat'
            ? this.ops
              ? this.ops.retreat(slot, cmd.opId)
              : 'Indisponível'
            : sim.applyCommand(slot, cmd);
      if (err) {
        this.counter(slot).rejected++;
        conn?.send({ t: 'cmd_rejected', reason: err });
        this.kac({ category: 'command.rejected', severity: 'info', user: this.players.find((x) => x.slot === slot)?.userId ?? undefined, detail: `${cmd.type}: ${err}` });
      } else {
        this.counter(slot).accepted++;
      }
      if (!err && (cmd.type === 'launch_operation' || cmd.type === 'operation_retreat')) this.opsDirty.add(slot);
    }
    for (const slot of commanded) {
      const t = this.orderQueued.get(slot);
      if (t === undefined) continue;
      this.orderQueued.delete(slot);
      if (!this.orderApplied.has(slot)) this.orderApplied.set(slot, t);
    }
    for (const { slot, cmd, conn } of this.pendingBattle.splice(0, this.pendingBattle.length)) {
      const err = this.ops ? this.ops.battleCommand(slot, cmd) : 'Indisponível';
      if (err) conn?.send({ t: 'cmd_rejected', reason: err });
    }
    sim.step();
    this.stepOperations();
    const tickEvents = sim.drainEvents();
    // encontro no mapa (06/11): só agora as duas nações têm contato diplomático
    for (const e of tickEvents) if (e.type === 'nations_met' && this.national) this.national.meetInTheater(e.a, e.b);
    // depois de uma eliminação, se só sobraram nações com pacto entre si (sem times), os pactos caem e a guerra
    // continua (06/11). Fora disso, um pacto entre os dois últimos vale até alguém romper.
    const last = !this.scripted && tickEvents.some((e) => e.type === 'player_defeated') ? sim.lastPactPairs() : null;
    if (last && this.national) {
      const nations = [...new Set(last.flat())];
      this.national.diplomacy.dissolvePacts(nations, this.national.day);
      for (const [a, b] of last) sim.setWar(a, b, true);
    }
    this.events.push(...tickEvents);
    for (const e of tickEvents) if (e.type === 'unit_promoted' && e.rank > (this.bestRank.get(e.owner) ?? 0)) this.bestRank.set(e.owner, e.rank);
    if (sim.tick % REPORT_EVERY_TICKS === 0) this.reportSamples = pushSample(this.reportSamples, this.sampleReport());
    this.advanceNational(tickEvents);
    this.stepChronicle(tickEvents);
    this.tutorial?.tick(tickEvents);
    if (this.tutorial?.done && !sim.ended) {
      // tutorial concluído: vitória do jogador e do aliado
      sim.ended = true;
      sim.winner = this.tutorial.human;
      sim.winners = [this.tutorial.human, this.tutorial.ally];
    }
    this.skirmish?.tick();
    if (!sim.ended) this.epochClock();
    if (sim.tick % SNAPSHOT_EVERY === 0 || sim.ended) this.broadcastSnapshot();
    else for (const slot of commanded) this.sendQuickSnapshot(slot);
    if (sim.ended) void this.finish(this.endReason ?? sim.victory ?? (sim.winner === null ? 'draw' : 'hq_destroyed'));
    else if (this.humansOut()) void this.finish(this.endReason ?? 'hq_destroyed');
  }

  /** Diário da partida (27/12): anota os fatos do tick e entrega as notícias que venceram o atraso. */
  private stepChronicle(events: SimEvent[]): void {
    const out = this.chronicle?.tick(events, this.chronicleNational.splice(0));
    if (!out) return;
    for (const { to, fact } of out.news)
      if (to === 'all') this.broadcast({ t: 'news', facts: [fact] });
      else this.playerBySlot(to)?.conn?.send({ t: 'news', facts: [fact] });
    for (const l of out.legends) this.playerBySlot(l.s)?.conn?.send({ t: 'legends', list: [l] });
  }

  /** O jornal e as tropas com história até agora (entrada, reconexão e retomada). */
  private sendChronicle(p: RoomPlayer): void {
    if (!this.chronicle) return;
    p.conn?.send({ t: 'news', facts: this.chronicle.archiveFor(p.slot), all: true });
    p.conn?.send({ t: 'legends', list: this.chronicle.legendsOf(p.slot), all: true });
  }

  /** Operações: viagem, batalhas locais (snapshots só para o dono), reconciliação e volta. */
  private stepOperations(): void {
    const ops = this.ops;
    const sim = this.sim;
    if (!ops || !sim) return;
    const before = new Map(ops.ops.map((o) => [o.id, o.state]));
    ops.step();
    for (const op of ops.ops) {
      const prev = before.get(op.id);
      if (prev !== op.state) this.opsDirty.add(op.owner);
      if (prev === 'transit' && op.state === 'battle') this.sendBattleStart(op);
    }
    if (sim.tick % SNAPSHOT_EVERY === 0) for (const [id, battle] of ops.battles) this.sendBattleSnapshot(id, battle);
    for (const [id, battle] of ops.finishedBattles) {
      const op = ops.ops.find((o) => o.id === id)!;
      this.sendBattleSnapshot(id, battle);
      this.playerBySlot(op.owner)?.conn?.send({ t: 'battle_end', opId: id, result: op.result! });
      this.battleFog.delete(id);
      ops.battleEvents.delete(id);
    }
    ops.finishedBattles.clear();
    if (sim.tick % TICKS_PER_DAY === 0) for (const p of this.players) if (!p.isAI) this.opsDirty.add(p.slot);
    for (const slot of this.opsDirty) this.sendOperations(slot);
    this.opsDirty.clear();
  }

  private playerBySlot(slot: Slot): RoomPlayer | undefined {
    return this.players.find((p) => p.slot === slot);
  }

  private sendOperations(slot: Slot): void {
    const p = this.playerBySlot(slot);
    if (!p?.conn || p.isAI || !this.ops || !this.national || !this.sim) return;
    p.conn.send({ t: 'operations', ops: operationsView(this.ops, this.national, slot, this.sim.tick) });
  }

  private sendBattleStart(op: Operation): void {
    const p = this.playerBySlot(op.owner);
    const battle = this.ops?.battles.get(op.id);
    if (!p?.conn || !battle || !this.national) return;
    const def = sectorById(op.sectorId)!;
    const view = operationsView(this.ops!, this.national, op.owner, this.sim!.tick)
      .wars.find((w) => w.target === op.target)
      ?.sectors.find((s) => s.id === op.sectorId);
    const target = this.national.nation(op.target);
    p.conn.send({
      t: 'battle_start',
      battle: {
        opId: op.id,
        target: op.target,
        targetCountryId: target?.countryId ?? '',
        sector: view ?? { ...def, control: 'enemy', garrison: 0 },
        match: {
          seed: op.seed,
          yourSlot: 0,
          players: [
            { slot: 0, userId: p.userId, name: p.name, countryId: p.countryId, ready: true, isAI: false, connected: true },
            { slot: 1, userId: null, name: countryName(target?.countryId ?? '') || 'Defensor', countryId: target?.countryId ?? '', ready: true, isAI: true, connected: true },
          ],
          terrain: battle.map.terrain.join(''),
          width: battle.map.width,
          height: battle.map.height,
          cellSize: battle.map.cellSize,
          resourceNodes: battle.map.resourceNodes,
          spawns: battle.map.spawns,
          tickRate: TICK_RATE,
          snapshotEvery: SNAPSHOT_EVERY,
          canControlSpeed: false,
          balanceMode: this.balanceMode,
          scenarioStart: SCENARIO_START,
          ticksPerDay: TICKS_PER_DAY,
        },
      },
    });
    this.sendBattleSnapshot(op.id, battle);
  }

  private sendBattleSnapshot(opId: number, battle: Simulation): void {
    const op = this.ops?.ops.find((o) => o.id === opId);
    const p = op ? this.playerBySlot(op.owner) : undefined;
    const events = this.ops?.battleEvents.get(opId)?.splice(0) ?? [];
    if (!p?.conn) return;
    let memory = this.battleFog.get(opId);
    if (!memory) this.battleFog.set(opId, (memory = new FogMemory()));
    p.conn.sendRaw(
      JSON.stringify({
        t: 'snapshot',
        s: makeSnapshot(battle, events, { slot: 0, memory }, true),
        paused: this.paused || this.turn !== null,
        speed: this.speed,
        pausedBy: this.turn ? EPOCH_TURN_LABEL : this.pausedBy,
        scope: 'battle',
        opId,
      } satisfies ServerMessage),
    );
  }

  /** Camada nacional: comandos pendentes, um dia a cada TICKS_PER_DAY ticks e modificadores táticos. */
  private advanceNational(tickEvents: SimEvent[]): void {
    const national = this.national;
    const sim = this.sim;
    if (!national || !sim) return;
    national.registerTacticalEvents(tickEvents);
    let diplomacyChanged = false;
    // KNPS Fase 2a (13/12): quem mexeu no orçamento ou na pesquisa recebe o estado novo já neste tick (antes esperava a
    // virada do dia, até 1 s, e o painel voltava ao valor antigo nesse meio-tempo)
    const decided = new Set<Slot>();
    for (const { slot, cmd, conn } of this.pendingNational.splice(0, this.pendingNational.length)) {
      const err =
        cmd.type === 'set_budget'
          ? national.setBudget(slot, cmd.budget)
          : cmd.type === 'set_areas'
            ? national.setAreas(slot, cmd.areas)
            : cmd.type === 'set_research'
            ? national.setResearch(slot, cmd.techId)
            : cmd.type === 'decree'
              ? national.setDecree(slot, cmd.id, cmd.active)
              : cmd.type === 'request_respond'
                ? national.respondRequest(slot, cmd.accept)
                : national.diplomaticAction(slot, cmd.action);
      if (err) conn?.send({ t: 'cmd_rejected', reason: err });
      else if (cmd.type === 'diplomacy' || cmd.type === 'decree' || cmd.type === 'request_respond') diplomacyChanged = true;
      else if (conn) decided.add(slot);
      if (!err && (cmd.type === 'decree' || cmd.type === 'set_areas' || cmd.type === 'set_budget')) this.applyNationalModifiers();
    }
    if (sim.tick % TICKS_PER_DAY !== 0) {
      // decisões diplomáticas (contato, guerra, tratados) aparecem na hora, sem esperar o dia virar
      if (diplomacyChanged) this.broadcastNational();
      // só para quem decidiu e sem eventos (eles continuam na fila e vão no próximo envio a todos, sem repetir)
      else for (const slot of decided) this.playerBySlot(slot)?.conn?.send(this.nationalMessage(slot, [], false));
      return;
    }
    // Sandbox com a IA pausada: o governo inimigo também não mexe em orçamento nem diplomacia
    // (senão poderia propor paz e desligar o combate no meio do teste)
    if (national.day % 30 === 0 && !this.scripted && (!sim.sandbox || sim.sandbox.aiActive)) {
      for (const ai of this.nationalAIs) {
        // governo de nação derrotada não decide mais nada (antes declarava guerra e propunha tratados depois de cair)
        if (sim.players[ai.slot]?.defeated) continue;
        const r = ai.think(national);
        if (r.areas) national.setAreasUncapped(ai.slot, r.areas, ai.defenseMax);
        for (const d of r.decrees) national.setDecree(ai.slot, d.id, d.active);
        if (r.research !== undefined) national.setResearch(ai.slot, r.research);
        for (const action of r.diplomacy) if (!this.targetsDefeated(action)) national.diplomaticAction(ai.slot, action);
      }
    }
    national.stepDay();
    // vitória política: governo em colapso de estabilidade por tempo demais cai
    for (const p of this.players) {
      const n = national.nation(p.slot);
      if (n) sim.politicalPressure(p.slot, n.stability);
    }
    this.applyNationalModifiers();
    this.broadcastNational();
  }

  /** A ação diplomática mira uma nação que já foi derrotada? */
  private targetsDefeated(action: DiplomaticAction): boolean {
    const sim = this.sim;
    if (!sim) return false;
    const dead = (slot: unknown) => typeof slot === 'number' && !!sim.players[slot]?.defeated;
    const a = action as { partner?: unknown; target?: unknown };
    return dead(a.partner) || dead(a.target);
  }

  private applyNationalModifiers(): void {
    if (!this.national || !this.sim) return;
    for (const n of this.national.nations) {
      const fx = this.national.effects(n.slot);
      const am = this.national.areaModifiers(n.slot);
      const pol = policyEffects(n.policies);
      // choque nuclear global: a coleta e a logística de todos caem enquanto durar
      const shock = this.national.shockTheaterMul();
      this.sim.setModifiers(n.slot, {
        // orçamento do país (16/11): Infraestrutura acelera as obras, Educação o conhecimento, Saúde os cidadãos
        constructionTimeMul: fx.constructionTimeMul / am.buildSpeed,
        knowledgeMul: am.knowledgeMul,
        citizenTimeMul: 1 / am.citizenSpeed,
        productionTimeMul: fx.productionTimeMul * pol.productionTimeMul,
        recruitCostMul: pol.recruitCostMul,
        foodUpkeepMul: pol.foodUpkeepMul,
        externalIncome: n.theaterSupplyPerSec * shock,
        territoryMul: fx.territoryMul,
        // bônus declarado de coleta da IA (só no Brutal)
        gatherMul: (this.players.find((p) => p.slot === n.slot)?.isAI ? 1 + DIFFICULTY[this.difficulty].gatherBonus : 1) * pol.gatherMul * shock,
        // evento global (23/11): inverno rigoroso nas fazendas, crise do petróleo no combustível
        foodGatherMul: globalFx(this.national.globalEvents).foodGatherMul,
        fuelMul: globalFx(this.national.globalEvents).fuelMul,
      });
    }
  }

  /** Relatório nacional por jogador: cada um recebe só a própria nação e o que conhece das outras. */
  private broadcastNational(fullHistory = false): void {
    if (!this.national) return;
    const fresh = this.national.drainEvents();
    this.nationalEvents.push(...fresh);
    if (this.chronicle) this.chronicleNational.push(...fresh);
    const events = this.nationalEvents.splice(0, this.nationalEvents.length);
    const withHistory = fullHistory || this.national.day % HISTORY_EVERY_DAYS === 0;
    for (const p of this.players) p.conn?.send(this.nationalMessage(p.slot, events, withHistory));
  }

  private nationalMessage(slot: Slot, events: NationalEvent[], withHistory: boolean): ServerMessage {
    const national = this.national!;
    return {
      t: 'national',
      day: national.day,
      date: national.date(),
      nations: this.nationViews(slot, withHistory),
      events: national.eventsFor(slot, events),
      diplomacy: national.viewFor(slot),
    };
  }

  private nationViews(slot: Slot, withHistory: boolean): NationView[] {
    return (this.national?.nations ?? [])
      .filter((n) => n.slot === slot)
      .map(({ history, casualties30d, victories30d: _v, ...rest }) => ({
        ...rest,
        casualties30d: casualties30d.reduce((a, c) => a + c, 0),
        ...(withHistory ? { history } : {}),
      }));
  }

  nationalCommand(conn: Connection, cmd: NationalCommand, seq?: number): void {
    const p = this.playerOf(conn);
    if (!p || this.status !== 'playing' || !this.national) return;
    if (seq !== undefined && !this.freshOrder(p, seq, `national:${cmd.type}`)) return;
    // KAC-11: a mesma regra da pausa vale para as decisões nacionais (orçamento, pesquisa, diplomacia, decretos)
    if (this.paused && this.competitive) {
      conn.send({ t: 'cmd_rejected', reason: 'A partida está pausada.' });
      this.kac({ category: 'match.command_while_paused', severity: 'info', user: p.userId ?? undefined, detail: `national:${cmd.type}` });
      return;
    }
    // nação derrotada não governa mais; e não dá para negociar com quem já caiu
    if (this.sim?.players[p.slot]?.defeated) {
      conn.send({ t: 'cmd_rejected', reason: 'Sua nação foi derrotada.' });
      return;
    }
    if (cmd.type === 'diplomacy' && this.targetsDefeated(cmd.action)) {
      conn.send({ t: 'cmd_rejected', reason: 'Essa nação já foi derrotada.' });
      return;
    }
    if (this.pendingNational.filter((x) => x.slot === p.slot).length >= 10) return;
    this.pendingNational.push({ slot: p.slot, cmd, conn });
  }

  /**
   * KNPS Fase 3: a ordem numerada é nova? A repetida (reenvio de algo que já tinha chegado) é ignorada sem resposta: o
   * jogador já recebeu o resultado da primeira. O número vale ao chegar, mesmo que a ordem seja recusada depois.
   */
  private freshOrder(p: RoomPlayer, seq: number, what: string): boolean {
    const last = this.orderSeq.get(p.slot) ?? 0;
    if (seq <= last) {
      this.kac({ category: 'protocol.order_repeated', severity: 'info', user: p.userId ?? undefined, detail: `${what} seq ${seq} <= ${last}` });
      return false;
    }
    this.orderSeq.set(p.slot, seq);
    return true;
  }

  command(conn: Connection, cmd: Command, scope?: 'battle', seq?: number): void {
    const p = this.playerOf(conn);
    if (!p || this.status !== 'playing' || !this.sim) return;
    if (seq !== undefined && scope !== 'battle' && !this.freshOrder(p, seq, cmd.type)) return;
    // KAC-02: ordens com o jogo pausado não entram na fila nas partidas entre humanos (sem planejar com o tempo parado)
    if (this.paused && this.competitive) {
      conn.send({ t: 'cmd_rejected', reason: 'A partida está pausada.' });
      this.kac({ category: 'match.command_while_paused', severity: 'info', user: p.userId ?? undefined, detail: cmd.type });
      return;
    }
    if (scope === 'battle') {
      if (this.pendingBattle.filter((x) => x.slot === p.slot).length >= MAX_COMMANDS_PER_TICK) return;
      this.pendingBattle.push({ slot: p.slot, cmd, conn });
      return;
    }
    if (this.pending.filter((x) => x.slot === p.slot).length >= MAX_COMMANDS_PER_TICK) {
      conn.send({ t: 'cmd_rejected', reason: 'Comandos demais' });
      return;
    }
    this.pending.push({ slot: p.slot, cmd, conn });
    // KNPS Fase 1: com a partida parada o tempo da pausa não é atraso de rede nem do servidor (fica fora da medida)
    if (cmd.type !== 'drone_steer' && !this.paused && !this.orderQueued.has(p.slot)) this.orderQueued.set(p.slot, performance.now());
    // KAC-09: ritmo das ordens no relógio do servidor (só alerta; nunca bloqueia nem pune). A pilotagem do drone chega
    // de propósito num ritmo fixo (o cliente manda o manche ~10 vezes por segundo) e fica fora dessa conta.
    if (cmd.type === 'drone_steer') return;
    const signal = this.behavior.record(String(p.slot), this.now());
    if (signal) {
      this.counter(p.slot).automationAlerts++;
      this.kac({ category: 'behavior.automation_suspected', severity: 'medium', user: p.userId ?? undefined, detail: JSON.stringify(signal) });
    }
  }

  /** Partida entre dois ou mais humanos: vale a política de pausa e de ordens do KAC. */
  get competitive(): boolean {
    return this.players.filter((x) => !x.isAI).length >= 2;
  }

  // ------------------------------------------------------------ salvar e sair (24/11)

  /** Votação para salvar e sair: quem pediu, quem ainda falta aceitar e o prazo. */
  private suspendVote: { by: Slot; waiting: Set<Slot>; until: number; heldPause: boolean } | null = null;
  /** Recusa recente: novo pedido só depois disso. */
  private suspendCooldownUntil = 0;
  private suspending = false;
  /** Partida salva reaberta: pausada até todos os comandantes voltarem (ou salva de novo depois de `waitMs`). */
  awaitingAll = false;
  private awaitingSince = 0;

  /** Humanos que ainda estão na disputa (não derrotados), menos `except`. */
  private activeHumans(except?: Slot): RoomPlayer[] {
    return this.players.filter((p) => !p.isAI && p.slot !== except && !this.sim?.players[p.slot]?.defeated && !p.abandoned);
  }

  /** Pedir, aceitar ou recusar salvar a partida para continuar depois. */
  suspendAction(conn: Connection, action: 'request' | 'accept' | 'decline'): void {
    const p = this.playerOf(conn);
    if (!p || this.status !== 'playing' || !this.sim || this.suspending) return;
    const reject = (reason: string) => conn.send({ t: 'cmd_rejected', reason });
    if (action === 'request') {
      if (this.scripted) return reject(this.mode === 'tutorial' ? 'O tutorial não pode ser salvo.' : 'A Batalha Rápida não pode ser salva.');
      if (!this.deps.onSuspend) return reject('Este servidor não guarda partidas.');
      if (this.suspendVote) return reject('Já há um pedido para salvar em votação.');
      if (this.awaitingAll) return reject('Aguardando os comandantes voltarem.');
      const now = this.now();
      if (now < this.suspendCooldownUntil) return reject(`Pedido recusado há pouco; tente de novo em ${Math.ceil((this.suspendCooldownUntil - now) / 1000)} s.`);
      const others = this.activeHumans(p.slot);
      if (!others.length) return void this.doSuspend();
      const away = others.filter((o) => !o.connected);
      if (away.length) return reject(`Para salvar, todos precisam estar conectados (falta: ${away.map((o) => o.name).join(', ')}).`);
      const heldPause = !this.paused;
      this.paused = true;
      this.pausedBy = p.name;
      this.suspendVote = { by: p.slot, waiting: new Set(others.map((o) => o.slot)), until: now + SAVED_MATCHES.voteMs, heldPause };
      this.system(`${p.name} quer salvar a partida para continuar outro dia. Todos precisam aceitar.`);
      this.broadcastSuspendVote();
      this.broadcastSnapshot();
      return;
    }
    const v = this.suspendVote;
    if (!v || !v.waiting.has(p.slot)) return;
    if (action === 'decline') return this.endSuspendVote(`${p.name} recusou salvar a partida. Ela continua.`);
    v.waiting.delete(p.slot);
    if (v.waiting.size) return this.broadcastSuspendVote();
    this.suspendVote = null;
    void this.doSuspend();
  }

  private broadcastSuspendVote(): void {
    const v = this.suspendVote;
    if (!v) return;
    const by = this.players.find((x) => x.slot === v.by)?.name ?? '';
    const waiting = this.players.filter((x) => v.waiting.has(x.slot)).map((x) => x.name);
    const secondsLeft = Math.max(0, Math.ceil((v.until - this.now()) / 1000));
    for (const x of this.players) x.conn?.send({ t: 'suspend_vote', by, waiting, secondsLeft });
  }

  private endSuspendVote(reason: string): void {
    const v = this.suspendVote;
    if (!v) return;
    this.suspendVote = null;
    this.suspendCooldownUntil = this.now() + 60_000;
    if (v.heldPause) {
      this.paused = false;
      this.pausedBy = null;
    }
    for (const x of this.players) x.conn?.send({ t: 'suspend_vote_end', reason });
    this.system(reason);
    this.broadcastSnapshot();
  }

  /** Grava a partida como salva pelo jogador e fecha a sala (o `RoomManager` faz a gravação e tira a sala da memória). */
  private async doSuspend(): Promise<void> {
    if (this.suspending || !this.deps.onSuspend) return;
    this.suspending = true;
    let ok = false;
    try {
      ok = await this.deps.onSuspend(this);
    } catch (err) {
      log.error('Falha ao salvar a partida', { room: this.code, err: String(err) });
    }
    this.suspending = false;
    if (!ok) {
      for (const x of this.players) x.conn?.send({ t: 'cmd_rejected', reason: 'Não foi possível salvar a partida agora. Tente de novo em instantes.' });
      if (this.paused && !this.pausedForDisconnect && this.pausedSlot === null && !this.awaitingAll) {
        this.paused = false;
        this.pausedBy = null;
        this.broadcastSnapshot();
      }
    }
  }

  /** Avisa os humanos conectados de que a partida foi salva e solta as conexões (a sala sai da memória em seguida). */
  notifySuspended(): void {
    for (const x of this.players) {
      const c = x.conn;
      if (!c) continue;
      c.send({ t: 'suspended', code: this.code });
      c.roomCode = null;
      c.send({ t: 'room', room: null });
      x.conn = null;
      x.connected = false;
    }
  }

  /** Prazos da votação e da espera pelos comandantes (no laço da sala). */
  private checkSuspendTimers(): void {
    const now = this.now();
    if (this.suspendVote && now >= this.suspendVote.until) this.endSuspendVote('Nem todos aceitaram salvar a tempo. A partida continua.');
    if (this.awaitingAll && !this.suspending && now - this.awaitingSince >= SAVED_MATCHES.waitMs) {
      this.system(`Nem todos os comandantes voltaram em ${SAVED_MATCHES.waitMs / 60_000} minutos: a partida foi salva de novo.`);
      void this.doSuspend();
    }
  }

  /** Reaberta: todos os comandantes na disputa voltaram? Então a partida continua. */
  private checkAllBack(): void {
    if (!this.awaitingAll) return;
    if (this.activeHumans().some((p) => !p.connected)) {
      const away = this.activeHumans().filter((p) => !p.connected).map((p) => p.name);
      this.system(`Partida salva reaberta. Aguardando: ${away.join(', ')}.`);
      return;
    }
    this.awaitingAll = false;
    this.paused = false;
    this.pausedBy = null;
    this.pausedForDisconnect = false;
    this.disconnectPausedAt = null;
    this.system('Todos os comandantes voltaram. A partida continua!');
    this.broadcastRoom();
    this.broadcastSnapshot();
  }

  // ------------------------------------------------------------ virada de era da Grande Guerra (25/12)

  /** Dia de jogo em que a partida passou para a Segunda (null = ainda na Primeira ou no jogo normal). */
  epochSince: number | null = null;
  /**
   * Virada em curso, com a partida parada: primeiro quem tem dois caminhos escolhe (`choice`), depois todos veem a cena
   * no mapa-múndi (`show`). `waiting`: quem ainda falta responder; o prazo impede que alguém segure a partida.
   */
  private turn: { phase: 'choice' | 'show'; until: number; waiting: Set<Slot>; picks: Map<Slot, string> } | null = null;

  /**
   * Relógio da época, a cada tick: no dia do armistício o fogo cessa em todas as frentes; passado o silêncio, a partida
   * vai para 1939 (`EPOCH_CLOCK`). Tudo sai do tick e da trégua salva: retomar a partida no meio continua dali.
   */
  private epochClock(): void {
    const sim = this.sim;
    if (!sim || this.epochSince !== null || this.status !== 'playing' || sim.tick < EPOCH_CLOCK.armisticeTick || !turnsByTime(this.mode) || epochOf(this.players[0]?.countryId) !== 1) return;
    if (!sim.truceUntil) {
      sim.startTruce(EPOCH_CLOCK.ceasefireTicks);
      this.broadcastSnapshot();
    } else if (!sim.truce) this.startEpochTurn();
  }

  /** Leva a partida de 1914 a 1939 (`epochClock`). Devolve o motivo da recusa, ou null. */
  startEpochTurn(): string | null {
    if (this.status !== 'playing' || !this.sim || !this.national) return 'Fora da partida';
    if (epochOf(this.players[0]?.countryId) !== 1) return 'Só numa partida da Primeira Guerra';
    if (this.turn) return 'A virada já começou';
    const choosing = this.activeHumans().filter((p) => turnOptions(p.countryId).length > 1);
    this.turn = { phase: 'choice', until: this.now() + EPOCH_TURN.choiceMs, waiting: new Set(choosing.map((p) => p.slot)), picks: new Map() };
    if (choosing.length) {
      for (const p of this.players) this.sendEpochChoice(p);
      this.broadcastSnapshot();
    } else this.applyEpochTurn();
    return null;
  }

  /** Sandbox (26/12): o jogador leva a partida a 1939 quando quiser, sem esperar o armistício. */
  sandboxEpoch(conn: Connection): void {
    if (!this.playerOf(conn) || this.mode !== 'sandbox') return;
    const reason = this.startEpochTurn();
    if (reason) conn.send({ t: 'cmd_rejected', reason });
  }

  private sendEpochChoice(p: RoomPlayer): void {
    const t = this.turn!;
    p.conn?.send({ t: 'epoch_choice', options: t.waiting.has(p.slot) ? turnOptions(p.countryId) : [], secondsLeft: Math.max(0, Math.ceil((t.until - this.now()) / 1000)) });
  }

  /** O jogador escolheu o país da Segunda (dono pela conexão; só vale o que a virada ofereceu a ele). */
  epochPath(conn: Connection, key: string): void {
    const p = this.playerOf(conn);
    const t = this.turn;
    if (!p || t?.phase !== 'choice' || !t.waiting.has(p.slot) || !turnOptions(p.countryId).includes(key)) return;
    t.picks.set(p.slot, key);
    t.waiting.delete(p.slot);
    if (t.waiting.size) this.sendEpochChoice(p);
    else this.applyEpochTurn();
  }

  /** A cena terminou (ou foi pulada) para este jogador. */
  epochReady(conn: Connection): void {
    const p = this.playerOf(conn);
    if (!p || this.turn?.phase !== 'show') return;
    this.turn.waiting.delete(p.slot);
    this.checkEpochTurn();
  }

  /** Prazos da virada (no laço da sala): sem resposta, vale o primeiro caminho; quem caiu não segura a cena. */
  private checkEpochTurn(): void {
    const t = this.turn;
    if (!t) return;
    const late = this.now() >= t.until;
    if (t.phase === 'choice') {
      if (late) this.applyEpochTurn();
      return;
    }
    if (!late && [...t.waiting].some((s) => this.playerBySlot(s)?.connected)) return;
    this.turn = null;
    this.broadcastSnapshot();
  }

  /** Troca o país de todas as nações de uma vez, na partida e fora dela, e avisa quem está jogando. */
  private applyEpochTurn(): void {
    const { sim, national, turn } = this;
    if (!sim || !national || !turn) return;
    // o bot fica com o caminho que nenhum humano pegou
    const taken = new Set(turn.picks.values());
    const pickOf = (id: string, slot?: Slot): string | undefined => {
      const own = slot !== undefined ? turn.picks.get(slot) : undefined;
      if (own || !this.players.find((p) => p.slot === slot)?.isAI) return own;
      const free = turnOptions(id).filter((k) => !taken.has(k));
      const pick = free[this.seed % Math.max(1, free.length)];
      if (pick) taken.add(pick);
      return pick;
    };
    for (const p of this.players) {
      const to = afterTurn(p.countryId, pickOf(p.countryId, p.slot));
      this.ops?.renameCountry(p.slot, p.countryId, to);
      sim.changeCountry(p.slot, to);
      const n = national.nation(p.slot);
      if (n) n.countryId = to;
      p.countryId = to;
    }
    for (const n of national.npcs) {
      // de fora da partida: a Hungria, a não ser que um jogador já seja ela
      const free = turnOptions(n.countryId).filter((k) => !taken.has(k));
      const to = afterTurn(n.countryId, free.at(-1));
      this.ops?.renameCountry(n.slot, n.countryId, to);
      n.countryId = to;
    }
    // vinte anos de reconstrução; e a trégua segue até todos terem chegado a 1939 e se armado
    sim.rebuild();
    sim.retireAirships();
    if (this.mode !== 'sandbox') sim.startTruce(EPOCH_CLOCK.mobilizeTicks);
    this.epochSince = national.day;
    this.chronicle?.turned();
    this.turn = { phase: 'show', until: this.now() + EPOCH_TURN.showMs, waiting: new Set(this.players.filter((p) => !p.isAI && p.connected).map((p) => p.slot)), picks: new Map() };
    this.broadcast({ t: 'epoch_turn', players: this.players.map((p) => ({ slot: p.slot, countryId: p.countryId })), day: national.day });
    this.broadcastRoom();
    this.broadcastNational(true);
    this.broadcastSnapshot();
  }

  setPaused(conn: Connection, paused: boolean): void {
    const p = this.playerOf(conn);
    if (!p || this.status !== 'playing') return;
    if (this.turn) return conn.send({ t: 'cmd_rejected', reason: 'A partida continua quando a virada de era terminar.' });
    if (this.awaitingAll || this.suspendVote) {
      conn.send({ t: 'cmd_rejected', reason: this.awaitingAll ? 'Aguardando todos os comandantes voltarem.' : 'Votação para salvar a partida em andamento.' });
      return;
    }
    if (this.competitive && paused !== this.paused) {
      const now = this.now();
      if (paused) {
        const used = this.pausesUsed.get(p.slot) ?? 0;
        if (used >= PAUSE_POLICY.perPlayer) {
          conn.send({ t: 'cmd_rejected', reason: `Você já usou as ${PAUSE_POLICY.perPlayer} pausas desta partida.` });
          this.kac({ category: 'match.pause_denied', severity: 'low', user: p.userId ?? undefined, detail: 'sem pausas' });
          return;
        }
        this.pausesUsed.set(p.slot, used + 1);
        this.pausedSlot = p.slot;
        this.pausedAt = now;
      } else if (this.pausedSlot !== null && this.pausedSlot !== p.slot && now - this.pausedAt < PAUSE_POLICY.ownerOnlyMs) {
        conn.send({ t: 'cmd_rejected', reason: `Só quem pausou pode retomar nos primeiros ${PAUSE_POLICY.ownerOnlyMs / 1000} s.` });
        this.kac({ category: 'match.pause_denied', severity: 'info', user: p.userId ?? undefined, detail: 'pausa de outro jogador' });
        return;
      } else this.pausedSlot = null;
    }
    this.paused = paused;
    this.pausedBy = paused ? p.name : null;
    this.pausedForDisconnect = false;
    this.disconnectPausedAt = null;
    if (paused && this.competitive) {
      const left = PAUSE_POLICY.perPlayer - (this.pausesUsed.get(p.slot) ?? 0);
      this.system(`${p.name} pausou a partida (até ${PAUSE_POLICY.maxMs / 1000} s; restam ${left} ${left === 1 ? 'pausa' : 'pausas'}).`);
      this.broadcastSnapshot();
      return;
    }
    this.system(paused ? `${p.name} pausou a partida.` : `${p.name} retomou a partida.`);
    this.broadcastSnapshot();
  }

  setSpeed(conn: Connection, speed: GameSpeed): void {
    const p = this.playerOf(conn);
    if (!p || this.status !== 'playing') return;
    if (this.mode === 'pvp') {
      conn.send({ t: 'cmd_rejected', reason: 'Velocidade fixa em partidas entre jogadores' });
      return;
    }
    this.speed = speed;
    this.broadcastSnapshot();
  }

  surrender(conn: Connection): void {
    const p = this.playerOf(conn);
    if (!p || this.status !== 'playing') return;
    // já derrotado: o pedido não muda nada, mas quem tocou no botão precisa de uma resposta (28/12)
    if (this.sim?.players[p.slot]?.defeated) conn.send({ t: 'cmd_rejected', reason: 'Seu país já foi derrotado nesta partida: não há mais o que render.' });
    this.forfeit(p.slot, 'forfeit');
  }

  private forfeit(slot: Slot, reason: EndReason): void {
    if (!this.sim || this.status !== 'playing') return;
    // já derrotado (saiu da partida depois de perder): nada a render; só confere se ainda sobra humano jogando
    if (this.sim.players[slot]?.defeated) {
      if (this.humansOut()) void this.finish(reason);
      return;
    }
    this.endReason = reason;
    this.quitAt.set(slot, this.sim.tick);
    const p = this.players.find((x) => x.slot === slot);
    if (reason === 'disconnect') {
      log.warn('Abandono por queda', { room: this.code, slot, tick: this.sim.tick, drops: this.drops.get(slot) ?? null });
      if (p) p.abandoned = true;
      // a tela de derrota de quem volta diz o motivo
      this.broadcastRoom();
    }
    // quem caiu não volta mais: a pausa automática por causa dele termina
    if (this.disconnectPausedAt !== null) this.endDisconnectPause();
    this.system(reason === 'disconnect' ? `${p?.name} abandonou a partida.` : `${p?.name} se rendeu.`);
    this.sim.surrender(slot);
    this.events.push(...this.sim.drainEvents());
    this.broadcastSnapshot();
    if (this.sim.ended || this.humansOut()) void this.finish(reason);
  }

  /**
   * Todos os humanos já perderam (rendição, abandono ou derrota) e só sobraram bots: a partida acaba aqui. Antes ela
   * seguia com os bots lutando entre si e quem se rendeu ficava sem a tela de resultado ("Encerrando…" parado).
   */
  private humansOut(): boolean {
    const sim = this.sim;
    if (!sim || sim.ended) return false;
    const humans = this.players.filter((p) => !p.isAI);
    return humans.length > 0 && humans.every((p) => sim.players[p.slot]?.defeated);
  }

  // ------------------------------------------------------------ conexões

  onDisconnect(conn: Connection): void {
    const p = this.playerOf(conn);
    // conexão antiga fechando depois que o jogador já voltou por outra (20/11): antes ela o marcava como caído, a
    // partida parava de chegar na conexão nova e, passado o prazo, ele "abandonava" sem ter saído
    if (!p || (p.conn !== null && p.conn !== conn)) return;
    if (this.status === 'lobby') {
      // 24/12: antes a piscada da rede (ou trocar de aplicativo no celular para mandar o convite) tirava o jogador da
      // sala, e a do anfitrião sozinho sumia. A vaga espera por ele (`sweepLobby`)
      if (!this.deps.lobbyGraceMs) return this.leave(conn);
      conn.roomCode = null;
      p.conn = null;
      p.connected = false;
      p.disconnectedAt = this.now();
      this.noteCut(p, conn);
      p.wasReady = p.ready;
      p.ready = false;
      if (this.voice.delete(p.slot)) this.broadcastVoice();
      this.broadcastRoom();
      return;
    }
    p.conn = null;
    p.connected = false;
    p.disconnectedAt = this.now();
    this.orderQueued.delete(p.slot);
    this.orderApplied.delete(p.slot);
    if (this.voice.delete(p.slot)) this.broadcastVoice();
    if (this.status === 'playing') {
      const drop = this.drops.get(p.slot) ?? { count: 0, longestOfflineS: 0, causes: {}, events: [] };
      const cause = causeOf(conn);
      this.noteCut(p, conn);
      drop.count++;
      drop.causes[cause] = (drop.causes[cause] ?? 0) + 1;
      this.drops.set(p.slot, drop);
      if (drop.events.length < DROP_EVENTS_MAX)
        drop.events.push({
          at: new Date(this.now()).toISOString(),
          s: Math.round((this.now() - this.startedAt) / 1000),
          cause,
          code: conn.closeCode,
          age: conn.ageSeconds(),
          rtt: conn.rtt.median === null ? null : Math.round(conn.rtt.median),
          missed: conn.rtt.missed,
          lag: Math.round(this.knps.loopLag.max()),
          off: null,
        });
      log.info('Jogador caiu', { room: this.code, slot: p.slot, tick: this.sim?.tick, cause, code: conn.closeCode, connectedS: conn.ageSeconds(), rttMs: conn.rtt.median, missedPings: conn.rtt.missed, drops: drop.count });
      // entre humanos, a queda curta passa sem aviso, e sem parar a partida se outro segue jogando (24/12; `checkQuietDrops`)
      p.quiet = this.competitive;
      if (!this.activeHumans(p.slot).some((x) => x.connected)) {
        this.waitForHumans(p.name);
        this.markEmpty();
        this.broadcastRoom();
      }
    }
    if (this.humanCount === this.players.filter((x) => !x.isAI && !x.connected).length && this.status === 'ended') {
      this.dispose();
      this.deps.onEmpty(this);
    }
  }

  /** Registro da queda na hora (26/12): `s` e `at` iguais aos do relatório da partida. */
  private noteCut({ userId, name }: RoomPlayer, conn: Connection): void {
    if (!this.deps.onDrop || !userId) return;
    const n = (this.dropNotes.get(userId) ?? 0) + 1;
    this.dropNotes.set(userId, n);
    if (n > DROP_NOTES_MAX) return;
    const now = this.now();
    const inMatch = this.status === 'playing';
    const hid = conn.hidden();
    const detail: CutDetail = {
      ev: 'cut',
      at: new Date(now).toISOString(),
      n,
      ...(inMatch ? { s: Math.round((now - this.startedAt) / 1000) } : {}),
      cause: causeOf(conn).slice(0, 80),
      code: conn.closeCode,
      age: conn.ageSeconds(),
      rtt: conn.rtt.median === null ? null : Math.round(conn.rtt.median),
      missed: conn.rtt.missed,
      lag: inMatch ? Math.round(this.knps.loopLag.max()) : 0,
      mode: this.mode,
      ...(hid ? { hid } : {}),
    };
    this.deps.onDrop({ userId, name, room: this.code, inMatch, detail });
  }

  /** Não sobrou ninguém conectado: o prazo é o longo. O torneio tem hora para acabar, e lá ele não estica. */
  private markEmpty(): void {
    if (this.deps.reconnectAwayMs !== undefined && !this.tournament) this.emptySince ??= this.now();
  }

  /** Até quando quem caiu pode voltar, antes de a partida ser salva ou perdida. */
  private returnBy(p: RoomPlayer, droppedAt: number): number {
    const { reconnectGraceMs, reconnectGracePvpMs, reconnectAwayMs } = this.deps;
    const by = (p.graceFrom ?? droppedAt) + (this.competitive ? (reconnectGracePvpMs ?? reconnectGraceMs) : reconnectGraceMs);
    if (reconnectAwayMs === undefined || this.emptySince === null) return by;
    return Math.max(by, this.emptySince + reconnectAwayMs);
  }

  /** Ninguém na disputa está conectado: a partida espera, sem teto (o prazo da queda continua valendo; 24/12). */
  private waitForHumans(name: string): void {
    if (!this.paused) {
      this.paused = true;
      this.pausedBy = name;
      this.pausedForDisconnect = true;
    }
    if (this.pausedForDisconnect) this.disconnectPausedAt = null;
  }

  /** Quem caiu e não voltou em `quietMs`: agora sim os outros são avisados e a partida pausa. */
  private checkQuietDrops(now: number): void {
    if (this.status !== 'playing') return;
    for (const p of this.players) {
      if (!p.quiet || p.connected || p.disconnectedAt === null || now - p.disconnectedAt < DISCONNECT_POLICY.quietMs) continue;
      p.quiet = false;
      if (!this.paused && (this.disconnectPauses.get(p.slot) ?? 0) < DISCONNECT_POLICY.pausesPerPlayer) {
        // entre humanos: pausa curta enquanto ele volta (com teto de vezes e de duração; os outros podem retomar antes)
        this.disconnectPauses.set(p.slot, (this.disconnectPauses.get(p.slot) ?? 0) + 1);
        this.paused = true;
        this.pausedBy = p.name;
        this.pausedForDisconnect = true;
        this.disconnectPausedAt = now;
        this.system(`${p.name} perdeu a conexão. Partida pausada por até ${DISCONNECT_POLICY.pauseMs / 1000} s, aguardando a reconexão.`);
        this.broadcastSnapshot();
      } else this.system(`${p.name} perdeu a conexão. Aguardando reconexão...`);
      this.broadcastRoom();
    }
  }

  /** Reassocia um usuário que voltou. */
  reattach(conn: Connection): boolean {
    const p = this.players.find((x) => x.userId === conn.user!.id);
    if (!p) return false;
    if (p.conn && p.conn !== conn) p.conn.close(4001, 'Sessão aberta em outro lugar');
    const offlineS = p.disconnectedAt !== null ? Math.round((this.now() - p.disconnectedAt) / 1000) : null;
    const drop = this.drops.get(p.slot);
    if (drop && offlineS !== null) {
      drop.longestOfflineS = Math.max(drop.longestOfflineS, offlineS);
      const ev = drop.events.at(-1);
      if (ev && ev.off === null) ev.off = offlineS;
      log.info('Jogador reconectou', { room: this.code, slot: p.slot, offlineS });
    }
    const userId = conn.user!.id;
    if (offlineS !== null && (this.dropNotes.get(userId) ?? 0) <= DROP_NOTES_MAX)
      this.deps.onDrop?.({ userId, name: p.name, room: this.code, inMatch: this.status === 'playing', detail: { ev: 'back', at: new Date(this.now()).toISOString() } });
    // o tempo em que não havia ninguém não corre contra quem ainda está fora
    if (this.emptySince !== null) {
      for (const x of this.players) if (x.disconnectedAt !== null) x.graceFrom = (x.graceFrom ?? x.disconnectedAt) + this.now() - Math.max(this.emptySince, x.disconnectedAt);
      this.emptySince = null;
    }
    p.graceFrom = undefined;
    // quem voltou em instantes não foi anunciado como caído: a volta também não é
    const unseen = p.quiet === true || p.connected;
    p.quiet = false;
    p.conn = conn;
    p.connected = true;
    p.disconnectedAt = null;
    conn.roomCode = this.code;
    if (this.status === 'lobby') {
      p.ready ||= p.wasReady === true;
      p.wasReady = false;
      this.broadcastRoom();
    } else conn.send({ t: 'room', room: this.info() });
    if (this.status === 'playing' && this.sim) {
      // a pausa automática da queda termina quando todos os humanos estão de volta
      if (!this.awaitingAll && this.pausedForDisconnect) {
        if (this.activeHumans().every((x) => x.connected)) this.endDisconnectPause();
        // o primeiro a voltar espera os outros, com o teto contando daqui
        else this.disconnectPausedAt ??= this.now();
      }
      this.sendMatchStart(p);
      if (!unseen) this.system(`${p.name} reconectou.`);
      this.checkAllBack();
      if (this.suspendVote) this.broadcastSuspendVote();
      if (this.turn?.phase === 'choice') this.sendEpochChoice(p);
      this.broadcastRoom();
      this.resync(p, conn);
    }
    // KNPS Fase 3: a última ordem numerada que chegou dele (0 fora da partida); o navegador reenvia só as seguintes
    conn.send({ t: 'orders_seen', seq: this.status === 'playing' ? (this.orderSeq.get(p.slot) ?? 0) : 0 });
    // voz: quem caiu saiu do canal aqui; a lista diz ao navegador se ele precisa entrar de novo (24/12)
    this.broadcastVoice();
    return true;
  }

  /** Manda o estado da partida para a conexão, depois do `match_start` (volta de queda ou entrada no lugar de um bot). */
  private resync(p: RoomPlayer, conn: Connection): void {
    {
      this.territorySent.delete(p.slot); // reconexão: reenvia as fronteiras
      // conexão nova: o primeiro snapshot vai completo, a não ser que o navegador ainda tenha um ponto de retomada desta
      // partida que o servidor guarda (21/11): aí vai só a diferença a partir dele
      const enc = this.deltas.get(p.slot);
      const resume = conn.resume;
      conn.resume = null;
      const resumed = !!enc && !!resume && resume.key === String(this.seed) && enc.resumeFrom(resume.tick);
      if (!resumed) enc?.reset();
      if (resume) log.info('Retomada da conexão', { room: this.code, slot: p.slot, tick: resume.tick, resumed });
      this.deliver(conn, this.snapshotMsg([], p.slot));
      if (this.national) conn.send(this.nationalMessage(p.slot, [], true));
      if (this.tutorial && p.slot === this.tutorial.human) this.tutorial.publish(true);
      if (this.skirmish && p.slot === this.skirmish.human) this.skirmish.publish(true);
      // operação em combate: o cliente reabre a batalha local
      const battle = this.ops?.battleOf(p.slot);
      if (battle) {
        this.battleFog.delete(battle.op.id);
        this.sendBattleStart(battle.op);
      }
      this.sendOperations(p.slot);
    }
  }

  private checkDisconnects(): void {
    if (this.status !== 'playing' || this.awaitingAll) return;
    const now = this.now();
    if (now < this.graceUntil) return;
    for (const p of this.players) {
      if (p.isAI || p.connected || p.disconnectedAt === null) continue;
      const by = this.returnBy(p, p.disconnectedAt);
      if (now > by) {
        if (this.autoSave(p, now, by)) return;
        p.disconnectedAt = null;
        this.forfeit(p.slot, 'disconnect');
        return;
      }
    }
  }

  private autoSaveRetryAt = 0;

  /**
   * Um jogador só contra a IA caiu e o prazo venceu (22/12): a partida vai para "Partidas salvas" em vez de virar
   * derrota. Entre humanos continua o abandono (os outros não podem ficar presos), e o tutorial e o torneio não se
   * salvam. Devolve se cuidou do caso; falso: vale a regra antiga.
   */
  private autoSave(p: RoomPlayer, now: number, dueAt: number): boolean {
    const save = this.deps.onAutoSuspend;
    // entre humanos: só quando não sobrou ninguém conectado (24/12, queda do lado do servidor ou da borda da rede)
    if (!save || (this.competitive && this.activeHumans().some((x) => x.connected)) || this.scripted || this.tournament || this.sim?.players[p.slot]?.defeated) return false;
    if (this.suspending || now < this.autoSaveRetryAt) return true;
    if (now - dueAt > SAVED_MATCHES.autoGiveUpMs) return false;
    this.suspending = true;
    this.autoSaveRetryAt = now + SAVED_MATCHES.autoRetryMs;
    save(this)
      .catch((err: unknown) => {
        log.error('Falha ao salvar a partida de quem caiu; nova tentativa em instantes', { room: this.code, err: String(err) });
        return 'retry' as const;
      })
      .then((r) => {
        this.suspending = false;
        if (r !== 'full' || p.connected || this.status !== 'playing') return;
        p.disconnectedAt = null;
        this.forfeit(p.slot, 'disconnect');
      })
      .catch((err: unknown) => log.error('Falha ao encerrar a partida de quem caiu', { room: this.code, err: String(err) }));
    return true;
  }

  /** Termina a pausa automática por queda (todos voltaram, o prazo dela venceu ou quem caiu abandonou). */
  private endDisconnectPause(): void {
    this.paused = false;
    this.pausedBy = null;
    this.pausedForDisconnect = false;
    this.disconnectPausedAt = null;
  }

  /** Números técnicos da partida para o Kaiser Analysis Panel (24/12): mapa e saúde do servidor. */
  private techReport() {
    const k = this.knps.summary();
    return { map: this.mapType, tick95: k.tickMs.p95, lag95: k.loopLagMs, lagMax: k.loopLagMaxMs, order95: k.orderMs?.p95 ?? null, queueMax: k.queueBytes.max, skipped: k.skipped, snapshots: k.snapshots };
  }

  /** Quedas por jogador para o histórico (só quem caiu; não vai para a tela dos jogadores). */
  private connectionReport(): { slot: Slot; drops: number; longestOfflineS: number; causes: Record<string, number>; events: DropEvent[] }[] {
    return [...this.drops].map(([slot, d]) => ({ slot, drops: d.count, longestOfflineS: d.longestOfflineS, causes: { ...d.causes }, events: d.events.map((e) => ({ ...e })) }));
  }

  // ------------------------------------------------------------ fim

  private finishing = false;

  /** Registra no diário do KAC com o código da sala; os de gravidade média ou maior contam no relatório de integridade. */
  private kac(e: Omit<KacEvent, 'at' | 'room'>): void {
    if (e.severity === 'medium' || e.severity === 'high') this.kacEvents++;
    kacJournal.record({ ...e, room: this.code });
  }

  private counter(slot: Slot): IntegrityCounters {
    let c = this.kacCounters.get(slot);
    if (!c) this.kacCounters.set(slot, (c = { accepted: 0, rejected: 0, automationAlerts: 0 }));
    return c;
  }

  /** Relatório de integridade do KAC (hash do estado final e sinais por jogador). */
  integrityReport(sim: Simulation): MatchIntegrity {
    return buildIntegrity({
      serialized: sim.serialize(),
      ticks: sim.tick,
      competitive: this.competitive,
      slots: this.players.filter((p) => !p.isAI).map((p) => p.slot),
      counters: (slot) => this.kacCounters.get(slot),
      pausesUsed: (slot) => this.pausesUsed.get(slot) ?? 0,
      securityEvents: this.kacEvents,
    });
  }

  private async finish(reason: EndReason): Promise<void> {
    if (this.finishing || !this.sim) return;
    this.finishing = true;
    this.status = 'ended';
    this.stopLoop();
    this.deps.onEnded?.(this);
    const sim = this.sim;
    const winnerSlot = sim.winner;
    const endedAt = this.now();
    const durationSeconds = Math.round(sim.tick / TICK_RATE);
    // partida encerrada porque todos os humanos perderam (sobraram só bots): quem já caiu perdeu, não empatou
    // modo time (06/11): o time inteiro vence, inclusive quem caiu antes
    const winners = sim.winners.length ? sim.winners : winnerSlot === null ? [] : [winnerSlot];
    const result = (slot: Slot): 'win' | 'loss' | 'draw' =>
      sim.ended && winners.includes(slot) ? 'win' : !sim.ended && sim.players[slot]?.defeated ? 'loss' : winnerSlot === null ? 'draw' : winners.includes(slot) ? 'win' : 'loss';
    const winner = this.players.find((p) => p.slot === winnerSlot);

    // relatório pós-partida: vai na tela de resultado e também no histórico do Supabase
    this.reportSamples = pushSample(this.reportSamples, this.sampleReport());
    const report: MatchReport = {
      samples: this.reportSamples,
      medals: this.players.map((p) => {
        const nat = this.nationalSummary(p.slot);
        return {
          slot: p.slot,
          medals: medalsFor({
            result: result(p.slot),
            reason,
            durationSeconds,
            stats: sim.players[p.slot]!.stats,
            gdpStartUsd: nat?.gdpStartUsd ?? null,
            gdpEndUsd: nat?.gdpEndUsd ?? null,
            bestRank: this.bestRank.get(p.slot) ?? 0,
          }),
        };
      }),
    };
    // o Sandbox não conta no histórico nem no ranking
    const practice = this.mode === 'sandbox' || this.scripted;
    const realUsers = practice ? [] : this.players.filter((p) => !p.isAI && p.userId && !p.userId.startsWith('guest:'));
    // painel de números (06/11): conta toda partida de verdade, inclusive só de convidados (o banco grava só as com conta)
    if (!practice) {
      matchTally.record(endedAt, durationSeconds, realUsers.length > 0);
      recentMatches.record({
        endedAt: new Date(endedAt).toISOString(),
        durationSeconds,
        mode: this.mode,
        map: sim.map.kind ?? null,
        reason,
        players: this.players.map((p) => {
          const guest = !p.isAI && (!p.userId || p.userId.startsWith('guest:'));
          // id da conta só para o painel trocar pelo e-mail (não sai na resposta)
          return { name: p.name, ai: p.isAI, guest, country: p.countryId, result: result(p.slot), ...(!p.isAI && !guest && p.userId ? { uid: p.userId } : {}) };
        }),
      });
    }
    let recorded = false;
    // patentes (27/12): só entre jogadores; o que cada um ganhou vai gravado junto da partida
    const ranked = this.mode === 'pvp' && realUsers.length > 0 ? await this.settleRanks(result, durationSeconds, endedAt) : null;
    if (realUsers.length > 0) {
      try {
        // a gravação nunca segura o fim da partida: sem resposta do banco em 8 s, o resultado sai assim mesmo
        recorded = await withTimeout(
          this.deps.record({
            room_code: this.code,
            mode: this.mode,
            map_seed: this.seed,
            started_at: new Date(this.startedAt).toISOString(),
            ended_at: new Date(endedAt).toISOString(),
            duration_seconds: durationSeconds,
            end_reason: reason,
            winner_id: winner && !winner.isAI && winner.userId && !winner.userId.startsWith('guest:') ? winner.userId : null,
            game_version: GAME_VERSION,
            players: this.players.map((p) => ({
              slot: p.slot,
              player_id: p.isAI || !p.userId || p.userId.startsWith('guest:') ? null : p.userId,
              is_ai: p.isAI,
              display_name: p.name,
              country_id: p.countryId,
              result: result(p.slot),
              stats: sim.players[p.slot]!.stats,
              national: this.nationalSummary(p.slot),
            })),
            balance_mode: this.balanceMode,
            // KAC: integridade da partida vai junto no histórico (não vai para a tela dos jogadores)
            report: { ...report, integrity: this.integrityReport(sim), connection: this.connectionReport(), tech: this.techReport(), ...(this.tournament ? { tournament: this.tournament.day } : {}), ...(ranked ? { rank: ranked.record } : {}) },
          }),
          RECORD_TIMEOUT_MS,
          false,
        );
      } catch (err) {
        log.error('Erro ao gravar partida', { err: String(err) });
      }
    }

    if (this.tournament) this.deps.onTournamentEnd?.(this.tournament.day, this.players.filter((p) => result(p.slot) === 'win').map((p) => (p.isAI ? 'IA' : p.name)));

    const end: MatchEndInfo = {
      winnerSlot,
      reason,
      durationSeconds,
      recorded,
      report,
      ...(this.chronicle ? { chronicle: this.chronicle.final() } : {}),
      players: this.players.map((p) => ({
        ...publicPlayer(p, p.pickedColor),
        stats: { ...sim.players[p.slot]!.stats },
        result: result(p.slot),
        national: this.nationalSummary(p.slot),
      })),
    };
    this.broadcast({ t: 'match_end', end });
    for (const p of this.players) if (!p.isAI && p.userId && !p.conn) this.deps.onMissedEnd?.(p.userId, this.seed, end);
    this.broadcastRoom();
    log.info('Partida encerrada', { room: this.code, reason, winnerSlot, recorded, durationSeconds });
    if (ranked) await this.sendRanks(ranked.gains, recorded);
  }

  /** Quanto cada conta ganha de patente (nulo sem o livro das patentes). Um erro aqui nunca segura o fim da partida. */
  private async settleRanks(result: (slot: Slot) => 'win' | 'loss' | 'draw', seconds: number, endedAt: number): Promise<Awaited<ReturnType<RankDesk['settle']>> | null> {
    if (!this.deps.ranks || !this.sim) return null;
    const sim = this.sim;
    const match: RankMatch = {
      seconds,
      tournament: !!this.tournament,
      seats: this.players.map((p) => {
        const { structuresBuilt, unitsProduced } = sim.players[p.slot]!.stats;
        const quitAt = this.quitAt.get(p.slot);
        return {
          slot: p.slot,
          userId: p.isAI || !p.userId || p.userId.startsWith('guest:') ? null : p.userId,
          isAI: p.isAI,
          team: p.team ?? null,
          result: result(p.slot),
          activity: structuresBuilt + unitsProduced,
          stay: quitAt === undefined ? seconds : quitAt / TICK_RATE,
          quit: quitAt !== undefined,
        };
      }),
    };
    try {
      return await this.deps.ranks.settle(match, endedAt);
    } catch (err) {
      log.error('Patentes: conta da partida falhou', { room: this.code, err: String(err) });
      return null;
    }
  }

  private async sendRanks(gains: Map<Slot, RankGain>, recorded: boolean): Promise<void> {
    for (const p of this.players) {
      const gain = gains.get(p.slot);
      if (!gain || !p.userId) continue;
      const view = await this.deps.ranks!.after(p.userId).catch(() => null);
      if (!view) continue;
      if (!recorded) this.deps.onRank?.(p.userId, { t: 'rank', view, gain: { ...gain, exp: 0, parts: [], unsaved: true } });
      // gravada, mas a releitura falhou: a experiência já é do jogador e entra na conta na próxima leitura
      else this.deps.onRank?.(p.userId, { t: 'rank', view: { ...view, exp: Math.max(view.exp, gain.before + gain.exp) }, gain });
    }
  }

  private sampleReport(): ReportSample {
    return reportSample(
      this.sim!,
      (slot) => this.national?.nation(slot)?.gdpUsd ?? null,
      (slot) => this.national?.nation(slot)?.works.fundUsd ?? null,
    );
  }

  private nationalSummary(slot: Slot): NationalSummary | null {
    const n = this.national?.nation(slot);
    if (!n || !this.national) return null;
    // nação do mapa (16/11): o PIB nasce no 1º dia, do que o cenário produz
    const start = n.gdpFirstUsd ?? this.gdpStart.get(slot) ?? n.gdpUsd;

    const avg = n.history.length > 0 ? n.history.reduce((a, h) => a + h.growthPct, 0) / n.history.length : n.realGrowthPct;
    return {
      countryId: n.countryId,
      days: this.national.day,
      gdpStartUsd: Math.round(start),
      gdpEndUsd: Math.round(n.gdpUsd),
      realGrowthAvgPct: Math.round(avg * 100) / 100,
      approvalEnd: Math.round(n.approval * 10) / 10,
      fundEndUsd: Math.round(n.works.fundUsd),
      inflationEndPct: Math.round(n.inflationPct * 10) / 10,
      unemploymentEndPct: Math.round(n.unemploymentPct * 10) / 10,
      researchDone: [...n.research.done],
    };
  }

  // ------------------------------------------------------------ envio

  /**
   * Snapshot com névoa de guerra para um jogador. Ao fim da partida o mapa é revelado (sem filtro).
   */
  private snapshotMsg(events: SimEvent[], slot: Slot, send = true, regular = false): SnapshotMsg | null {
    const sim = this.sim!;
    let memory = this.fogMemory.get(slot);
    if (!memory) this.fogMemory.set(slot, (memory = new FogMemory()));
    // snapshot que não vai sair (jogador desconectado ou fila cheia): só atualiza a memória da névoa
    if (!send) {
      if (!sim.ended) makeSnapshot(sim, events, { slot, memory }, false);
      return null;
    }
    const withTerritory = this.territorySent.get(slot) !== sim.territoryVersion;
    this.territorySent.set(slot, sim.territoryVersion);
    const full = sim.ended ? makeSnapshot(sim, events, undefined, withTerritory) : makeSnapshot(sim, events, { slot, memory }, withTerritory);
    let enc = this.deltas.get(slot);
    if (!enc) this.deltas.set(slot, (enc = new SnapshotDeltaEncoder()));
    // fim da partida: mapa revelado, vai completo; no resto, só a diferença sobre o último enviado
    if (sim.ended) enc.reset();
    const defer = sim.ended ? undefined : this.viewDefer(slot, regular);
    return {
      t: 'snapshot',
      // o cliente (GameClient) remonta o snapshot completo antes de entregar ao jogo
      s: (sim.ended ? full : enc.encode(full, defer, this.playerBySlot(slot)?.conn?.wire2)) as Snapshot,
      paused: this.paused || this.turn !== null,
      speed: this.speed,
      pausedBy: this.turn ? EPOCH_TURN_LABEL : this.pausedBy,
    } satisfies ServerMessage;
  }

  /** Manda um snapshot: binário para quem pediu (`hello.bin`) quando compensa, texto no resto. Devolve os bytes. */
  private deliver(conn: Connection, msg: SnapshotMsg | null): number {
    if (!msg) return 0;
    if (conn.binary) {
      const frame = encodeSnapshotFrame(msg, conn.wire2);
      if (frame) return conn.sendBinary(frame);
    }
    const json = JSON.stringify(msg);
    conn.sendRaw(json);
    return json.length;
  }

  /**
   * Envio por área da câmera (21/11): a tropa longe da área que o jogador está olhando (e que já estava longe no
   * último envio) é atualizada 1 vez a cada `VIEW_DEFER_EVERY` envios, em rodízio pelo id para espalhar o trabalho.
   * Só muda a frequência: o que entra no snapshot (névoa de guerra) continua decidido aqui, igual para todos.
   */
  private viewDefer(slot: Slot, regular: boolean): DeferFn | undefined {
    const view = this.players.find((p) => p.slot === slot)?.conn?.view;
    if (!view || !this.sim) return undefined;
    let round = this.viewRound.get(slot) ?? 0;
    if (regular) this.viewRound.set(slot, ++round);
    const m = VIEW_MARGIN_CELLS * this.sim.map.cellSize;
    const [x0, y0, x1, y1] = [view[0] - m, view[1] - m, view[2] + m, view[3] + m];
    const inside = (r: Record<string, unknown>) => {
      const x = r.x as number;
      const y = r.y as number;
      return x >= x0 && x <= x1 && y >= y0 && y <= y1;
    };
    return (u, prev) => !inside(u) && !inside(prev) && (((u.id as number) >>> 0) + round) % VIEW_DEFER_EVERY !== 0;
  }

  private broadcastSnapshot(): void {
    if (!this.sim) return;
    const events = this.events.splice(0, this.events.length);
    // gera para todo humano (mesmo desconectado) para manter a memória da névoa atualizada
    for (const p of this.players) {
      if (p.isAI) continue;
      const carried = this.carryEvents.get(p.slot);
      const mine = carried ? carried.concat(events) : events;
      // KNPS-02: conexão com a fila de saída cheia: este snapshot não entra na fila (o próximo traz o estado inteiro);
      // os eventos dele ficam guardados para o próximo e o território é mandado de novo
      // 24/12: também com o ping sem resposta (a fila está na borda da rede ou no navegador), aí sai 1 por segundo
      const congested = !!p.conn && !this.sim.ended && (p.conn.congested() || p.conn.lagging(Date.now()));
      const msg = this.snapshotMsg(mine, p.slot, !!p.conn && !congested, true);
      if (congested) {
        this.carryEvents.set(p.slot, mine.length > 4000 ? mine.slice(-4000) : mine);
        this.territorySent.delete(p.slot);
        this.knps.skipped++;
        continue;
      }
      this.carryEvents.delete(p.slot);
      if (p.conn) {
        p.conn.snapshotAt = Date.now();
        this.knps.queueBytes.push(p.conn.queuedBytes());
        this.knps.sent(this.deliver(p.conn, msg));
        this.orderDelivered(p.slot);
      }
    }
  }

  /** KNPS Fase 1: saiu para o jogador o primeiro snapshot com a ordem dele aplicada: registra ordem → resultado. */
  private orderDelivered(slot: Slot): void {
    const t = this.orderApplied.get(slot);
    if (t === undefined) return;
    this.orderApplied.delete(slot);
    this.knps.orderMs.push(performance.now() - t);
  }

  /**
   * KNPS-03: snapshot extra só para quem deu ordem neste tick, fora da cadência. Sem eventos: eles continuam na fila e
   * vão no snapshot normal seguinte (nada se perde nem se repete). No máximo um por tick por jogador.
   */
  private sendQuickSnapshot(slot: Slot): void {
    const p = this.players.find((x) => x.slot === slot && !x.isAI);
    if (!p?.conn || !this.sim || p.conn.congested()) return;
    this.knps.sent(this.deliver(p.conn, this.snapshotMsg([], slot)), true);
    this.orderDelivered(slot);
  }

  broadcast(msg: ServerMessage): void {
    const json = JSON.stringify(msg);
    for (const p of this.players) p.conn?.sendRaw(json);
  }

  broadcastRoom(): void {
    this.broadcast({ t: 'room', room: this.info() });
  }

  /**
   * Chat (05/12): canal de todos ou só dos aliados (no modo time, o time). A mensagem aos aliados vai só para quem é
   * aliado de quem escreveu (e para ele mesmo): o servidor decide pela conexão, nunca pelo que o cliente diz.
   */
  chat(conn: Connection, text: string, channel: ChatChannel = 'all'): void {
    const p = this.playerOf(conn);
    if (!p) return;
    if (channel === 'all') {
      this.broadcast({ t: 'chat', from: p.name, text });
      return;
    }
    const json = JSON.stringify({ t: 'chat', from: p.name, text, channel: 'allies' } satisfies ServerMessage);
    for (const o of this.players) if (o.conn && (o.slot === p.slot || this.alliedSlots(p.slot, o.slot))) o.conn.sendRaw(json);
  }

  /** Aliados na partida (aliança ou time) ou, no lobby, do mesmo time. */
  private alliedSlots(a: Slot, b: Slot): boolean {
    if (a === b) return false;
    if (this.sim && this.status === 'playing') return this.sim.allied(a, b);
    const pa = this.players.find((p) => p.slot === a);
    const pb = this.players.find((p) => p.slot === b);
    return !!pa?.team && pa.team === pb?.team;
  }

  // ------------------------------------------------------------ voz (05/12)

  /** Canal de voz de cada jogador conectado (o áudio vai direto entre os navegadores; aqui só a sinalização). */
  private readonly voice = new Map<Slot, ChatChannel>();

  voiceJoin(conn: Connection, channel: ChatChannel): void {
    const p = this.playerOf(conn);
    if (!p || p.isAI || this.status === 'ended') return;
    this.voice.set(p.slot, channel);
    this.broadcastVoice();
  }

  voiceLeave(conn: Connection): void {
    const p = this.playerOf(conn);
    if (!p || !this.voice.delete(p.slot)) return;
    this.broadcastVoice();
  }

  /** Dois jogadores podem se ouvir: os dois no canal de todos, ou os dois no dos aliados e aliados entre si. */
  private sameVoice(a: Slot, b: Slot): boolean {
    const ca = this.voice.get(a);
    const cb = this.voice.get(b);
    if (!ca || ca !== cb || a === b) return false;
    return ca === 'all' || this.alliedSlots(a, b);
  }

  /** Repassa a sinalização WebRTC só entre quem pode se ouvir (o remetente é o dono da conexão). */
  voiceSignal(conn: Connection, to: Slot, data: VoiceSignal): void {
    const p = this.playerOf(conn);
    if (!p || !this.sameVoice(p.slot, to)) return;
    this.players.find((o) => o.slot === to)?.conn?.send({ t: 'voice_signal', from: p.slot, data });
  }

  /** Cada um recebe os membros que pode ver: os do canal de todos e, no dos aliados, só os próprios aliados. */
  broadcastVoice(): void {
    for (const [slot] of this.voice) if (!this.players.some((p) => p.slot === slot && p.conn)) this.voice.delete(slot);
    for (const viewer of this.players) {
      if (!viewer.conn) continue;
      const members: VoiceMember[] = [];
      for (const [slot, channel] of this.voice) {
        if (channel === 'allies' && slot !== viewer.slot && !this.alliedSlots(viewer.slot, slot)) continue;
        members.push({ slot, name: this.players.find((p) => p.slot === slot)?.name ?? '?', channel });
      }
      viewer.conn.send({ t: 'voice_state', members });
    }
  }

  private system(text: string): void {
    this.broadcast({ t: 'chat', from: 'Sistema', text, system: true });
  }

  private playerOf(conn: Connection): RoomPlayer | undefined {
    return this.players.find((p) => p.userId === conn.user?.id);
  }

  private stopLoop(): void {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
  }

  /** Congela a simulação (encerramento do servidor: o estado gravado é o último). */
  freeze(): void {
    this.stopLoop();
  }

  dispose(): void {
    this.stopLoop();
    for (const p of this.players) if (p.conn?.roomCode === this.code) p.conn.roomCode = null;
  }
}

function publicPlayer(p: RoomPlayer, color?: NationColorId): RoomPlayerInfo {
  const ping = p.conn?.rtt.median;
  return {
    slot: p.slot,
    userId: publicId(p.userId),
    name: p.name,
    countryId: p.countryId,
    ready: p.ready,
    isAI: p.isAI,
    connected: p.connected,
    ...(p.team ? { team: p.team } : {}),
    ...(ping !== null && ping !== undefined && !p.isAI ? { ping: Math.round(ping / 5) * 5 } : {}),
    ...(p.abandoned ? { abandoned: true as const } : {}),
    ...(color ? { color } : {}),
    ...(p.pickedColor ? { colorPicked: true as const } : {}),
  };
}

/** País sorteado entre os que ninguém da sala usa (bots variam de partida para partida). */
function randomFreeCountry(taken: readonly string[], rand: () => number, epoch: RoomEpoch): string {
  const all = countriesOf(epoch);
  const free = all.filter((c) => !taken.includes(c.id));
  const pool = free.length ? free : all.filter((c) => c.id !== taken[0]);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]!.id;
}

const RECORD_TIMEOUT_MS = 8000;

/** Espera a promessa até `ms`; depois disso, segue com `fallback` (a promessa continua por conta própria). */
function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      log.warn('Gravação da partida demorou demais; resultado enviado sem confirmação');
      resolve(fallback);
    }, ms);
  });
  return Promise.race([p.finally(() => clearTimeout(timer)), late]);
}

/** O que as facções observam no teatro de um jogador. */
export function theaterStats(sim: Simulation, slot: Slot): TheaterStats {
  const buildings: TheaterStats['buildings'] = {};
  for (const b of sim.buildings) if (b.owner === slot && b.progress >= 1 && b.hp > 0) buildings[b.type] = (buildings[b.type] ?? 0) + 1;
  const pop = sim.population(slot);
  const homes = sim.pavedHomes(slot);
  const leftoverMines = sim.atWarAny(slot) ? 0 : sim.mines.mines.filter((m) => m.owner === slot).length;
  let jadeWorkers = 0;
  let diamondMines = 0;
  for (const b of sim.buildings) {
    if (b.owner !== slot || b.progress < 1 || b.hp <= 0) continue;
    if (b.type === 'jade_quarry') jadeWorkers += b.workers;
    else if (b.type === 'diamond_mine' && b.status === 'ok') diamondMines++;
  }
  return {
    buildings,
    military: sim.population(slot).military,
    workers: pop.employed,
    idle: pop.idle,
    citizens: pop.citizens,
    food: sim.players[slot]?.resources.food ?? 0,
    homes: homes.homes,
    pavedHomes: homes.paved,
    ...(sim.power ? { litHomes: sim.litHomesOf(slot).lit } : {}),
    leftoverMines,
    services: sim.serviceCoverage(slot),
    economy: treasuryInputs(sim, slot),
    ...(jadeWorkers || diamondMines ? { gems: { jadeWorkers, diamondMines } } : {}),
  };
}

/** Entradas do caixa do país (`treasury.ts`): produção, tropas, energia, construções, estradas e serviços. */
export function treasuryInputs(sim: Simulation, slot: Slot): TreasuryInputs {
  const production: TreasuryInputs['production'] = {};
  const capped: NonNullable<TreasuryInputs['capped']> = {};
  let buildingCells = 0;
  let services = 0;
  let operations = 0;
  const serviceCounts: Partial<Record<BuildingType, number>> = {};
  for (const b of sim.buildings) {
    if (b.owner !== slot || b.progress < 1 || b.hp <= 0) continue;
    const def = BUILDINGS[b.type];
    if (b.type !== 'hq') buildingCells += def.size * def.size;
    if (SERVICE_BUILDINGS.has(b.type)) {
      services++;
      serviceCounts[b.type] = (serviceCounts[b.type] ?? 0) + 1;
    }
    if (def.gather && b.status === 'ok') production[def.gather.resource] = (production[def.gather.resource] ?? 0) + sim.buildingRate(b);
    else if (def.gather && b.status === 'storage_full') capped[def.gather.resource] = (capped[def.gather.resource] ?? 0) + sim.buildingRate(b);
    const op = opUsdOf(b.type, b.level);
    if (op) operations += op * (b.status === 'ok' ? 1 : TREASURY.idleOpShare);
  }
  let infantry = 0;
  let vehicles = 0;
  // as tropas a bordo dos navios de transporte também recebem soldo (03/11)
  for (const u of sim.units.flatMap((x) => [x, ...(x.cargo ?? [])])) {
    if (u.owner !== slot) continue;
    const def = UNITS[u.type];
    // navios (03/11): pagam como veículos, um por cada 3 tripulantes (o porta-aviões, 3 veículos; antes pagavam soldo de soldado).
    // Barco civil sem tripulação militar (pesqueiro, crew 0) não entra no exército (08/11: três por porto pesavam como 3 tanques)
    if (def.naval) vehicles += def.crew === 0 ? 0 : Math.max(1, Math.ceil((def.crew ?? 1) / 3));
    else if (def.producedBy === 'factory') vehicles++;
    else infantry++;
  }
  const power = sim.power ? sim.powerInfo[slot] : undefined;
  return {
    production,
    ...(Object.keys(capped).length ? { capped } : {}),
    infantry,
    vehicles,
    aircraft: sim.air.aircraft.filter((a) => a.owner === slot).length,
    energy: power ? Math.min(power.supply, power.demand) : 0,
    buildingCells,
    roads: sim.roads.filter((r) => r.owner === slot).length,
    services,
    serviceCounts,
    ...(operations ? { operations } : {}),
    citizens: sim.population(slot).citizens,
    zoning: { base: sim.zones.taxBase(slot), tax: { ...sim.zones.taxOf(slot) } },
  };
}

/**
 * Quão autoritário está o governo (0..1), para o zoneamento: lei marcial pesa muito; recrutamento obrigatório,
 * racionamento e economia de guerra, um pouco cada.
 */
export function authoritarianOf(decrees: readonly { id: string }[]): number {
  const w: Record<string, number> = { martial_law: 0.7, conscription: 0.2, rationing: 0.15, war_economy: 0.15 };
  return Math.min(1, decrees.reduce((a, d) => a + (w[d.id] ?? 0), 0));
}
