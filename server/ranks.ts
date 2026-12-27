import type { SupabaseClient } from '@supabase/supabase-js';
import {
  awardFor,
  RANK_RULES,
  rankProgress,
  skillAfter,
  type RankAward,
  type RankEntry,
  type RankGain,
  type RankMatch,
  type RankRest,
  type RankResult,
  type RankSeat,
  type RankView,
} from '../shared/rank.ts';
import { log } from './logger.ts';

/**
 * Livro das patentes (27/12, `docs/PATENTES.md`). A patente não é um número guardado que alguém possa mudar: é a soma do que
 * cada partida gravada rendeu. O servidor lê as partidas entre humanos (`matches`, sem tabela nova), refaz a conta na ordem
 * em que aconteceram e guarda na memória. O que cada partida rendeu fica gravado junto dela (`matches.report.rank`), então
 * mudar as regras depois não tira experiência de ninguém; as de antes das patentes são calculadas aqui, pela mesma regra.
 */

/** O que vai em `matches.report.rank`: o que só a sala sabe (time, tempo na disputa) e a experiência dada. */
export interface RankRecord {
  v: 1;
  players: {
    slot: number;
    team: number | null;
    stay: number;
    quit: boolean;
    exp?: number;
    skip?: string;
  }[];
}

/** Uma partida gravada, já com o que interessa à patente. */
export interface RankRow {
  id: string;
  createdAt: string;
  endedAt: string;
  seconds: number;
  verdict: string | null;
  tournament: boolean;
  rank: RankRecord | null;
  players: {
    slot: number;
    userId: string | null;
    isAI: boolean;
    result: RankResult;
    activity: number;
  }[];
}

export interface RankBackend {
  /** Partidas entre jogadores gravadas de `since` em diante (inclusive), da mais antiga para a mais nova. */
  load(since: string | null): Promise<RankRow[]>;
}

interface Account {
  exp: number;
  skill: number;
  /** Partidas com adversário humano (calibra o nível) e as que renderam experiência. */
  rated: number;
  games: number;
  wins: number;
  /** Fim (ms) das partidas que contaram para o descanso. */
  counted: number[];
  recent: RankEntry[];
}

const RECENT = 6;
/** Folga (ms) ao reler: a hora de gravação de duas partidas ao mesmo tempo pode chegar fora de ordem. */
const OVERLAP_MS = 5 * 60_000;
const fresh = (): Account => ({
  exp: 0,
  skill: RANK_RULES.skill.start,
  rated: 0,
  games: 0,
  wins: 0,
  counted: [],
  recent: [],
});

export class RankBook {
  private readonly accounts = new Map<string, Account>();
  /** Partidas já somadas perto do fim da leitura (id → hora de gravação). */
  private readonly seen = new Map<string, string>();
  private cursor: string | null = null;
  private loaded = false;
  private pending: Promise<boolean> | null = null;
  private readAt = 0;

  constructor(
    private readonly backend: RankBackend,
    private readonly now: () => number = Date.now,
  ) {}

  /** As partidas já foram lidas ao menos uma vez. */
  get ready(): boolean {
    return this.loaded;
  }

  /** Lê o que foi gravado desde a última vez (por este servidor ou por outro). Falhou: fica como estava. */
  sync(): Promise<boolean> {
    // quem pede durante uma leitura espera uma leitura nova: a partida dele pode não estar na que já saiu
    const run = async (): Promise<boolean> => {
      try {
        const since = this.cursor === null ? null : new Date(Date.parse(this.cursor) - OVERLAP_MS).toISOString();
        for (const row of await this.backend.load(since)) this.add(row);
        this.loaded = true;
        this.readAt = this.now();
        return true;
      } catch (err) {
        log.warn('Patentes: leitura das partidas falhou', { err: String(err) });
        return false;
      }
    };
    const next = this.pending ? this.pending.then(run) : run();
    this.pending = next;
    void next.finally(() => {
      if (this.pending === next) this.pending = null;
    });
    return next;
  }

  /** Como `sync`, mas aproveita uma leitura recente (o outro servidor também grava partidas). */
  refresh(maxAgeMs = 60_000): Promise<boolean> {
    if (this.loaded && this.now() - this.readAt < maxAgeMs) return Promise.resolve(true);
    return this.pending ?? this.sync();
  }

  /** Soma uma partida gravada. */
  private add(row: RankRow): void {
    if (this.seen.has(row.id)) return;
    this.seen.set(row.id, row.createdAt);
    if (this.cursor === null || row.createdAt > this.cursor) this.cursor = row.createdAt;
    if (this.seen.size > 4000) {
      const old = Date.parse(this.cursor) - 2 * OVERLAP_MS;
      for (const [id, at] of this.seen) if (Date.parse(at) < old) this.seen.delete(id);
    }
    // resultado que veio do aparelho do jogador não é verificável
    if (row.verdict === 'local') return;
    const match: RankMatch = {
      seconds: row.seconds,
      tournament: row.tournament,
      seats: row.players.map((p): RankSeat => {
        const r = row.rank?.players.find((x) => x.slot === p.slot);
        // partidas de antes das patentes não guardavam os times: mais de um vencedor quer dizer um time vencedor
        const team = r ? r.team : p.result === 'win' && row.players.filter((x) => x.result === 'win').length > 1 ? 1 : null;
        return {
          ...p,
          team,
          stay: r?.stay ?? row.seconds,
          quit: r?.quit ?? false,
        };
      }),
    };
    if (match.seats.filter((s) => !s.isAI).length < 2) return;
    const ended = Date.parse(row.endedAt);
    const awards = match.seats
      .filter((s) => s.userId)
      .map((s) => {
        const saved = row.rank?.players.find((x) => x.slot === s.slot);
        const award: RankAward =
          saved?.exp !== undefined
            ? {
                exp: saved.exp,
                parts: [],
                ...(saved.skip ? { skip: saved.skip as RankAward['skip'] } : {}),
              }
            : this.award(match, s.slot, ended);
        return { seat: s, award };
      });
    const skills = skillAfter(
      match,
      (u) => this.skillOf(u),
      (u) => this.accounts.get(u)?.rated ?? 0,
    );
    for (const { seat, award } of awards) {
      const a = this.account(seat.userId!);
      a.exp += Math.max(0, award.exp);
      if (award.exp > 0) {
        a.games++;
        if (seat.result === 'win') a.wins++;
        if (!row.tournament) a.counted = [...a.counted.filter((t) => t > ended - RANK_RULES.rest.windowMs), ended];
      }
      a.recent = [
        {
          at: row.endedAt,
          result: seat.result,
          exp: award.exp,
          ...(award.skip ? { skip: award.skip } : {}),
          ...(row.tournament ? { tournament: true as const } : {}),
        },
        ...a.recent,
      ].slice(0, RECENT);
    }
    for (const [user, skill] of skills) {
      const a = this.account(user);
      a.skill = skill;
      a.rated++;
    }
  }

  private account(userId: string): Account {
    let a = this.accounts.get(userId);
    if (!a) this.accounts.set(userId, (a = fresh()));
    return a;
  }

  private skillOf(userId: string | null): number {
    return (userId ? this.accounts.get(userId)?.skill : undefined) ?? RANK_RULES.skill.start;
  }

  private recentCount(userId: string, at: number): number {
    return this.accounts.get(userId)?.counted.filter((t) => t > at - RANK_RULES.rest.windowMs && t <= at).length ?? 0;
  }

  /** Quanto a partida rende a este lugar da mesa, com o que se sabe agora. */
  award(match: RankMatch, slot: number, at: number): RankAward {
    const user = match.seats.find((s) => s.slot === slot)?.userId;
    return awardFor(match, slot, (u) => this.skillOf(u), user ? this.recentCount(user, at) : 0);
  }

  /** Patente (0 a 25) da conta; nulo enquanto as partidas não foram lidas. */
  rankOf(userId: string): number | null {
    return this.loaded ? rankProgress(this.accounts.get(userId)?.exp ?? 0).rank.index : null;
  }

  view(userId: string): RankView | null {
    if (!this.loaded) return null;
    const a = this.accounts.get(userId) ?? fresh();
    const n = this.recentCount(userId, this.now());
    const rest: RankRest = n < RANK_RULES.rest.full ? 'full' : n < RANK_RULES.rest.full + RANK_RULES.rest.half ? 'half' : 'rest';
    return { exp: a.exp, games: a.games, wins: a.wins, rest, recent: a.recent };
  }
}

/** O que o resto do servidor usa das patentes. */
export interface RankDesk {
  /** Patente (0 a 25) da conta; nulo para convidado ou enquanto as partidas não foram lidas. */
  rankOf(userId: string): number | null;
  view(userId: string): Promise<RankView | null>;
  /** Antes de gravar: quanto cada conta ganha (e o que vai no registro). */
  settle(match: RankMatch, at: number): Promise<{ record: RankRecord; gains: Map<number, RankGain> }>;
  /** Depois de gravada: a patente nova de cada conta. */
  after(userId: string): Promise<RankView | null>;
}

const isGuestId = (userId: string): boolean => userId.startsWith('guest:');

const within = async (p: Promise<unknown>, ms: number): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([p, new Promise((r) => (timer = setTimeout(r, ms)))]);
  clearTimeout(timer);
};

export function rankDesk(book: RankBook, waitMs = 3000): RankDesk {
  return {
    rankOf: (u) => (isGuestId(u) ? null : book.rankOf(u)),
    async view(userId) {
      if (isGuestId(userId)) return null;
      await within(book.refresh(), waitMs);
      return book.view(userId);
    },
    async settle(match, at) {
      // o outro servidor pode ter gravado partidas destes jogadores; sem resposta do banco, vale o que já se sabe
      await within(book.sync(), waitMs);
      const gains = new Map<number, RankGain>();
      const players = match.seats
        .filter((s) => !s.isAI)
        .map((s) => {
          const base = {
            slot: s.slot,
            team: s.team,
            stay: Math.round(s.stay),
            quit: s.quit,
          };
          // sem ter lido nenhuma partida, não há como dar a experiência certa: ela sai da leitura seguinte
          if (!s.userId || !book.ready) return base;
          const award = book.award(match, s.slot, at);
          gains.set(s.slot, {
            ...award,
            before: book.view(s.userId)?.exp ?? 0,
          });
          return {
            ...base,
            exp: award.exp,
            ...(award.skip ? { skip: award.skip } : {}),
          };
        });
      return { record: { v: 1, players }, gains };
    },
    async after(userId) {
      await within(book.sync(), waitMs);
      return book.view(userId);
    },
  };
}

/** Só as partidas entre jogadores interessam; o Supabase devolve no máximo mil linhas por pedido. */
const PAGE = 500;

export function supabaseRankBackend(get: () => SupabaseClient | null): RankBackend {
  return {
    async load(since) {
      const sb = get();
      if (!sb) throw new Error('sem banco');
      const out: RankRow[] = [];
      for (let from = 0; ; from += PAGE) {
        let q = sb
          .from('matches')
          .select(
            'id, created_at, ended_at, duration_seconds, rank:report->rank, verdict:report->integrity->>verdict, tournament:report->>tournament, match_players(slot, player_id, is_ai, result, units_produced, structures_built)',
          )
          .eq('mode', 'pvp');
        if (since) q = q.gte('created_at', since);
        const { data, error } = await q
          .order('created_at')
          .order('id')
          .range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        for (const m of (data ?? []) as unknown as DbMatch[]) out.push(rowOf(m));
        if ((data ?? []).length < PAGE) return out;
      }
    },
  };
}

interface DbMatch {
  id: string;
  created_at: string;
  ended_at: string;
  duration_seconds: number;
  rank: RankRecord | null;
  verdict: string | null;
  tournament: string | null;
  match_players: {
    slot: number;
    player_id: string | null;
    is_ai: boolean;
    result: RankResult;
    units_produced: number;
    structures_built: number;
  }[];
}

function rowOf(m: DbMatch): RankRow {
  return {
    id: m.id,
    createdAt: new Date(m.created_at).toISOString(),
    endedAt: m.ended_at,
    seconds: m.duration_seconds,
    verdict: m.verdict,
    tournament: !!m.tournament,
    rank: m.rank?.v === 1 && Array.isArray(m.rank.players) ? m.rank : null,
    players: m.match_players.map((p) => ({
      slot: p.slot,
      userId: p.player_id,
      isAI: p.is_ai,
      result: p.result,
      activity: p.units_produced + p.structures_built,
    })),
  };
}
