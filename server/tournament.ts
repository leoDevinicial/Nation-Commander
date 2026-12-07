import type { SupabaseClient } from '@supabase/supabase-js';
import { dayLabel, nextTournament, previousTournamentDay, startOfDay, TOURNAMENT, zonedDay, type TournamentInfo } from '../shared/tournament.ts';
import { DIFFICULTY, type Difficulty } from '../shared/sim/difficulty.ts';
import type { Connection } from './Connection.ts';
import { log } from './logger.ts';
import type { Room } from './Room.ts';
import type { RoomManager } from './RoomManager.ts';

/**
 * Torneio diário (07/12, `docs/TORNEIO_DIARIO.md`): todo dia às 20h de Washington. Durante o dia, quem passa pelo site
 * se inscreve (a lista fica no Supabase, `tournament_signups`, e sobrevive a reinícios); 15 min antes a sala abre e os
 * inscritos entram pelo botão do menu (até 4 por sala; passando disso, abre a Sala 2...). No horário, bots completam a
 * sala e a partida começa sozinha, sem anfitrião. O resultado vai para o histórico com `report.tournament` e conta no
 * ranking como qualquer partida.
 *
 * O cliente só pede: inscrição, desistência e entrada são decididas aqui, pela identidade da conexão (KAC).
 */

export interface TournamentBackend {
  /** Inscritos do dia, na ordem de inscrição. */
  load(day: string): Promise<{ userId: string; name: string }[]>;
  add(day: string, userId: string, name: string): Promise<boolean>;
  remove(day: string, userId: string): Promise<boolean>;
  /** Vencedores das partidas do torneio do dia (null: não deu para consultar). */
  winners(day: string): Promise<string[] | null>;
}

/** Inscrições no Supabase (tabela sem políticas de RLS: só o servidor lê e grava). */
export function supabaseTournamentBackend(sb: () => SupabaseClient | null): TournamentBackend {
  const client = () => {
    const c = sb();
    if (!c) throw new Error('sem Supabase');
    return c;
  };
  return {
    async load(day) {
      const { data, error } = await client().from('tournament_signups').select('user_id, display_name').eq('day', day).order('created_at').limit(TOURNAMENT.maxSignups);
      if (error) throw new Error(error.message);
      return (data as { user_id: string; display_name: string }[]).map((r) => ({ userId: r.user_id, name: r.display_name }));
    },
    async add(day, userId, name) {
      const { error } = await client().from('tournament_signups').upsert({ day, user_id: userId, display_name: name.slice(0, 64) }, { onConflict: 'day,user_id', ignoreDuplicates: true });
      if (error) log.warn('Falha ao gravar inscrição no torneio', { error: error.message });
      return !error;
    },
    async remove(day, userId) {
      const { error } = await client().from('tournament_signups').delete().eq('day', day).eq('user_id', userId);
      if (error) log.warn('Falha ao apagar inscrição no torneio', { error: error.message });
      return !error;
    },
    async winners(day) {
      const c = client();
      const { data: matches, error } = await c.from('matches').select('id').eq('report->>tournament', day).limit(50);
      if (error) return null;
      const ids = (matches as { id: string }[]).map((m) => m.id);
      if (!ids.length) return [];
      const { data, error: e2 } = await c.from('match_players').select('display_name, is_ai').in('match_id', ids).eq('result', 'win');
      if (e2) return null;
      return (data as { display_name: string; is_ai: boolean }[]).map((r) => (r.is_ai ? 'IA' : r.display_name));
    },
  };
}

/** Dia de Washington anterior a `day`. */
const zonedDayBefore = (day: string): string => zonedDay(startOfDay(day) - 24 * 3600_000);

interface DeskDeps {
  rooms: RoomManager;
  /** Conexões ativas por usuário (as do menu recebem as mudanças). */
  sessions: Map<string, Connection>;
  /** Sem armazenamento (testes, desenvolvimento): as inscrições ficam só na memória. */
  backend: TournamentBackend | null;
  now?: () => number;
  /** Sorteio (dificuldade da IA); os testes fixam. */
  random?: () => number;
}

/** Quanto tempo vale a consulta dos vencedores do último torneio. */
const WINNERS_CACHE_MS = 5 * 60_000;

export class TournamentDesk {
  /** Inscritos por dia: id → nome, na ordem de inscrição. */
  private readonly days = new Map<string, Map<string, string>>();
  private readonly loading = new Map<string, Promise<Map<string, string>>>();
  /** Dias cuja leitura do armazenamento falhou, com a hora da última tentativa. */
  private readonly unsynced = new Map<string, number>();
  /** Salas do torneio de cada dia (códigos), enquanto não começam. */
  private readonly roomsOf = new Map<string, string[]>();
  /** Partidas do dia já começadas, enquanto ainda aceitam quem chega atrasado. */
  private readonly started = new Map<string, string[]>();
  /** Número de cada sala ("Sala 2") pelo código. */
  private readonly numberOf = new Map<string, number>();
  /** Vencedores conhecidos por dia (das salas que terminaram aqui ou da consulta ao banco). */
  private readonly results = new Map<string, { winners: string[]; at: number; local: boolean }>();
  private openedDay: string | null = null;
  private readonly now: () => number;
  private readonly random: () => number;

  constructor(private readonly deps: DeskDeps) {
    this.now = deps.now ?? Date.now;
    this.random = deps.random ?? Math.random;
  }

  /**
   * Inscritos do dia (carrega do armazenamento na primeira vez). Se o armazenamento falhar, a lista segue na memória
   * do servidor e o `tick` tenta carregar de novo a cada minuto, somando o que vier do banco.
   */
  private async signups(day: string): Promise<Map<string, string>> {
    const have = this.days.get(day);
    if (have) return have;
    let pending = this.loading.get(day);
    if (!pending) {
      pending = (async () => {
        const map = new Map<string, string>();
        this.days.set(day, map);
        await this.sync(day, map);
        return map;
      })().finally(() => this.loading.delete(day));
      this.loading.set(day, pending);
    }
    return pending;
  }

  /** Soma à lista do dia o que está no armazenamento. Falhou: o dia fica marcado para nova tentativa. */
  private async sync(day: string, map: Map<string, string>): Promise<void> {
    if (!this.deps.backend) return;
    try {
      const rows = await this.deps.backend.load(day);
      const stored = new Set(rows.map((r) => r.userId));
      for (const r of rows) if (!map.has(r.userId)) map.set(r.userId, r.name);
      // o banco voltou: grava quem se inscreveu só na memória enquanto ele estava fora
      if (this.unsynced.delete(day)) for (const [id, name] of map) if (!stored.has(id)) await this.deps.backend.add(day, id, name);
    } catch (err) {
      if (!this.unsynced.has(day)) log.warn('Falha ao carregar inscrições do torneio', { day, err: String(err) });
      this.unsynced.set(day, this.now());
    }
  }

  /** Estado do torneio para um jogador. */
  async info(userId: string | null): Promise<TournamentInfo> {
    const now = this.now();
    const next = nextTournament(now);
    const list = await this.signups(next.day);
    return {
      day: next.day,
      scheduledAt: next.scheduledAt,
      startsAt: next.startsAt,
      opensAt: next.opensAt,
      lateUntil: next.lateUntil,
      phase: next.phase,
      count: list.size,
      names: [...list.values()].slice(0, TOURNAMENT.namesShown),
      signedUp: userId !== null && list.has(userId),
      last: await this.last(now),
    };
  }

  /** Vencedores do último torneio que já tem resultado (o de hoje, enquanto é jogado, ainda não tem: vale o de ontem). */
  private async last(now: number): Promise<TournamentInfo['last']> {
    const day = previousTournamentDay(now);
    return (await this.lastOf(day, now)) ?? (await this.lastOf(zonedDayBefore(day), now));
  }

  private async lastOf(day: string, now: number): Promise<TournamentInfo['last']> {
    const known = this.results.get(day);
    if (known && (known.local || now - known.at < WINNERS_CACHE_MS)) return known.winners.length ? { day, winners: known.winners } : null;
    if (!this.deps.backend) return null;
    const winners = await this.deps.backend.winners(day).catch(() => null);
    if (winners === null) return known?.winners.length ? { day, winners: known.winners } : null;
    this.results.set(day, { winners, at: now, local: false });
    return winners.length ? { day, winners: [...new Set(winners)] } : null;
  }

  /** Uma partida do torneio terminou neste servidor (o banco pode demorar a mostrar). */
  recordResult(day: string, winners: string[]): void {
    const prev = this.results.get(day);
    const all = [...new Set([...(prev?.local ? prev.winners : []), ...winners])];
    this.results.set(day, { winners: all, at: this.now(), local: true });
    void this.broadcast();
  }

  /** Manda o estado ao jogador e passa a avisá-lo das mudanças enquanto estiver no menu. */
  async send(conn: Connection): Promise<void> {
    conn.tournamentWatch = true;
    conn.send({ t: 'tournament', info: await this.info(conn.user?.id ?? null) });
  }

  /** Avisa quem está no menu (e já pediu o estado) de uma mudança: inscrição, abertura da sala, início, resultado. */
  async broadcast(): Promise<void> {
    for (const conn of this.deps.sessions.values()) {
      if (!conn.tournamentWatch || !conn.user) continue;
      const room = conn.roomCode ? this.deps.rooms.get(conn.roomCode) : undefined;
      if (room && room.status === 'playing') continue;
      conn.send({ t: 'tournament', info: await this.info(conn.user.id) });
    }
  }

  /** Inscreve (ou tira da lista) o jogador da conexão no próximo torneio. Retorna o erro ou null. */
  async signup(conn: Connection, on: boolean, quiet = false): Promise<string | null> {
    const user = conn.user;
    if (!user) return 'Conectando ao servidor, tente de novo em instantes.';
    const { day } = nextTournament(this.now());
    const list = await this.signups(day);
    if (on === list.has(user.id)) {
      await this.send(conn);
      return null;
    }
    if (on) {
      if (list.size >= TOURNAMENT.maxSignups) return 'As inscrições de hoje estão completas.';
      list.set(user.id, user.name);
      // falha ao gravar não tira a inscrição: ela vale na memória do servidor (só se perde se ele reiniciar)
      if (this.deps.backend) await this.deps.backend.add(day, user.id, user.name);
      log.info('Inscrição no torneio', { day, count: list.size });
    } else {
      list.delete(user.id);
      if (this.deps.backend) await this.deps.backend.remove(day, user.id);
    }
    if (quiet) return null;
    await this.broadcast();
    if (!conn.tournamentWatch) await this.send(conn);
    return null;
  }

  /**
   * Entrada no torneio. Com a sala aberta: vai para a primeira sala do dia com vaga, ou abre uma nova. Depois do início
   * (até `lateJoinMs`): entra na partida no lugar de um bot, com o país dele. Quem não se inscreveu antes entra assim
   * mesmo (e fica inscrito): o que importa é juntar comandantes.
   */
  async enter(conn: Connection, countryId: string): Promise<string | null> {
    const user = conn.user;
    if (!user) return 'Conectando ao servidor, tente de novo em instantes.';
    const now = this.now();
    const next = nextTournament(now);
    if (next.phase === 'signup') return `A sala do torneio abre ${Math.round(TOURNAMENT.openBeforeMs / 60_000)} minutos antes do horário.`;
    const current = this.deps.rooms.findByUser(user.id);
    if (current) {
      // já está numa sala do torneio de hoje (no lobby ou jogando): volta para ela
      if (current.tournament?.day === next.day && current.status !== 'ended') {
        current.reattach(conn);
        return null;
      }
      if (current.status !== 'lobby') return 'Termine ou saia da partida atual antes de entrar no torneio.';
      current.leave(conn);
    }
    if (next.phase === 'late') {
      const room = this.lateRoom(next.day);
      if (!room) return 'Todas as nações do torneio de hoje já têm comandante. Até amanhã!';
      let joined = false;
      if (!(await this.signups(next.day)).has(user.id)) {
        await this.signup(conn, true, true);
        joined = true;
      }
      const err = room.takeOverBot(conn);
      if (!err) log.info('Torneio: entrada atrasada no lugar de um bot', { day: next.day, room: room.code });
      if (joined) await this.broadcast();
      return err;
    }
    // a inscrição automática só avisa o menu depois da entrada (senão o próprio jogador recebe "a sala abriu")
    let joined = false;
    if (!(await this.signups(next.day)).has(user.id)) {
      const err = await this.signup(conn, true, true);
      if (err) return err;
      joined = true;
    }
    const result = this.place(conn, countryId, next.day, next.startsAt);
    if (joined) await this.broadcast();
    return result;
  }

  /** Partida do dia em andamento com um bot ainda vivo (a com mais comandantes primeiro: junta quem chegou). */
  private lateRoom(day: string): Room | null {
    let best: Room | null = null;
    for (const code of this.started.get(day) ?? []) {
      const room = this.deps.rooms.get(code);
      if (!room || room.status !== 'playing' || room.tournament?.day !== day || !room.hasLiveBot()) continue;
      if (!best || room.humanCount > best.humanCount) best = room;
    }
    return best;
  }

  /** Põe o jogador na primeira sala do dia com vaga, ou abre a próxima (com o menor número livre). */
  private place(conn: Connection, countryId: string, day: string, startsAt: number): string | null {
    const codes = (this.roomsOf.get(day) ?? []).filter((c) => this.deps.rooms.get(c)?.tournament?.day === day);
    for (const code of codes) {
      const room = this.deps.rooms.get(code)!;
      if (room.status !== 'lobby' || room.humanCount >= TOURNAMENT.maxPerRoom) continue;
      return room.join(conn, countryId);
    }
    const created = this.deps.rooms.create(conn, 'pvp', countryId);
    if (typeof created === 'string') return created;
    const used = new Set(codes.map((c) => this.numberOf.get(c)));
    let n = 1;
    while (used.has(n)) n++;
    this.setup(created, day, startsAt, n);
    this.numberOf.set(created.code, n);
    this.roomsOf.set(day, [...codes, created.code]);
    log.info('Sala do torneio aberta', { day, room: created.code, number: n });
    created.broadcastRoom();
    return null;
  }

  /** Regras fixas da sala do torneio: todos contra todos, mapa sorteado, até `maxPerRoom` comandantes. */
  private setup(room: Room, day: string, startsAt: number, n: number): void {
    room.tournament = { day, startsAt };
    room.isPublic = false;
    room.maxPlayers = TOURNAMENT.maxPerRoom;
    room.mapType = 'random';
    // só eliminação (07/12, pedido do responsável); a IA é sorteada entre Fácil e Normal no início (`beginTournament`)
    room.victoryMode = 'elimination';
    room.globalEvents = true;
    room.difficulty = 'normal';
    room.name = `Torneio ${dayLabel(day)} · Sala ${n}`;
  }

  /** Relógio do torneio (a cada poucos segundos): abre a sala, começa as partidas no horário e avisa o menu. */
  async tick(): Promise<void> {
    const now = this.now();
    const next = nextTournament(now);
    let changed = false;
    if (next.phase === 'open' && this.openedDay !== next.day) {
      this.openedDay = next.day;
      log.info('Torneio: sala aberta', { day: next.day, signups: (await this.signups(next.day)).size });
      changed = true;
    }
    for (const [day, codes] of this.roomsOf) {
      if (now < startOfDay(day)) continue;
      this.roomsOf.delete(day);
      const started: string[] = [];
      for (const code of codes) {
        this.numberOf.delete(code);
        const room = this.deps.rooms.get(code);
        if (!room || room.status !== 'lobby' || room.tournament?.day !== day) continue;
        const humans = room.humanCount;
        const difficulty: Difficulty = this.random() < 0.5 ? 'easy' : 'normal';
        if (room.beginTournament(TOURNAMENT.minNations, difficulty)) {
          started.push(code);
          log.info('Torneio: partida começou', { day, room: code, humans, nations: room.players.length, difficulty: DIFFICULTY[difficulty].label });
        } else log.info('Torneio: sala sem comandantes conectados', { day, room: code });
      }
      this.started.set(day, started);
      changed = true;
    }
    // fim da entrada no lugar de bot: o cartão passa para o torneio de amanhã
    for (const day of this.started.keys())
      if (now >= startOfDay(day) + TOURNAMENT.lateJoinMs) {
        this.started.delete(day);
        changed = true;
      }
    // armazenamento fora do ar: tenta ler de novo a cada minuto (o que vier soma ao que já está na memória)
    for (const [day, at] of this.unsynced) {
      const map = this.days.get(day);
      if (!map) this.unsynced.delete(day);
      else if (now - at >= 60_000) {
        const before = map.size;
        await this.sync(day, map);
        if (map.size !== before) changed = true;
      }
    }
    // inscrições de dias que já passaram não servem mais
    for (const day of this.days.keys()) if (day < previousTournamentDay(now)) this.days.delete(day);
    if (changed) await this.broadcast();
  }
}
