import { describe, expect, it } from 'vitest';
import { buildInsights, DbInsightsCache, type InsightsInput } from './insights.ts';

/** Indicadores do painel (19/12): tendência, retenção, partidas e saúde técnica a partir das linhas do banco. */
const NOW = Date.parse('2026-12-19T15:00:00Z');
const D = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

function input(): InsightsInput {
  return {
    profiles: [
      { id: 'a', username: 'ana', created_at: iso(NOW - 20 * D) },
      { id: 'b', username: 'bia', created_at: iso(NOW - 10 * D) },
      { id: 'c', username: 'caio', created_at: iso(NOW - 2 * D) },
      { id: 'd', username: 'duda', created_at: iso(NOW - 60 * D) },
    ],
    matches: [
      {
        id: 'm1',
        started_at: iso(NOW - D - 600_000),
        ended_at: iso(NOW - D),
        duration_seconds: 600,
        mode: 'vs_ai',
        end_reason: 'hq_destroyed',
        game_version: '2.5.7',
        conn: [{ slot: 0, drops: 2, longestOfflineS: 5, causes: { timeout: 2 } }],
        tour: null,
      },
      { id: 'm2', started_at: iso(NOW - 3600_000), ended_at: iso(NOW - 1000), duration_seconds: 2400, mode: 'pvp', end_reason: 'forfeit', game_version: '2.5.7', conn: [], tour: '2026-12-18' },
      { id: 'old', started_at: iso(NOW - 50 * D), ended_at: iso(NOW - 50 * D), duration_seconds: 60, mode: 'pvp', end_reason: 'draw', game_version: '2.0.0' },
    ],
    players: [
      { match_id: 'm1', player_id: 'a', is_ai: false, country_id: 'BRA', result: 'win' },
      { match_id: 'm1', player_id: null, is_ai: true, country_id: 'USA', result: 'loss' },
      { match_id: 'm2', player_id: 'a', is_ai: false, country_id: 'BRA', result: 'loss' },
      { match_id: 'm2', player_id: 'b', is_ai: false, country_id: 'ARG', result: 'win' },
    ],
    plays: [
      { player_id: 'a', ended_at: iso(NOW - 1000) },
      { player_id: 'b', ended_at: iso(NOW - 10 * D + 3600_000) },
    ],
    diags: [
      {
        kind: 'perf',
        detail: JSON.stringify({ avgFps: 58, low1Fps: 30, pingP50: 80, hitchesPerMin: 1 }),
        device: { gpu: 'Intel UHD', quality: 'high' },
        game_version: '2.5.7',
        created_at: iso(NOW - 2000),
        user_id: 'a',
        guest: false,
      },
      { kind: 'perf', detail: JSON.stringify({ avgFps: 120 }), device: { gpu: 'RTX 3060' }, game_version: '2.5.7', created_at: iso(NOW - 3000), user_id: null, guest: true },
      { kind: 'error', detail: 'TypeError: x', device: null, game_version: '2.5.6', created_at: iso(NOW - 4000), user_id: null, guest: true },
      { kind: 'perf', detail: 'quebrado', device: null, game_version: '2.5.7', created_at: iso(NOW - 5000), user_id: null, guest: true },
    ],
    feedback: [{ created_at: iso(NOW - 5000), rating: 4, category: 'bug' }],
    signups: [{ day: '2026-12-18' }, { day: '2026-12-18' }],
  };
}

describe('indicadores do painel', () => {
  it('série de 30 dias com contas, partidas, ativos e duração', () => {
    const r = buildInsights(input(), NOW);
    expect(r.series).toHaveLength(30);
    expect(r.series.at(-1)!.day).toBe('2026-12-19');
    expect(r.totals).toMatchObject({ accounts: 4, newAccounts: 3, matches: 2, activePlayers: 2, wau: 2, dau: 2, avgSeconds: 1500 });
    expect(r.series.at(-1)!.matches).toBe(1);
    expect(r.series.at(-1)!.activePlayers).toBe(2);
    expect(r.hours.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it('retenção só conta contas com idade para o marco; quem nunca jogou aparece', () => {
    const r = buildInsights(input(), NOW);
    const d1 = r.retention.find((x) => x.day === 1)!;
    const d7 = r.retention.find((x) => x.day === 7)!;
    // D1: a, b, c, d têm idade; a voltou (20 dias depois), b não (jogou 1 h depois de criar)
    expect(d1).toEqual({ day: 1, eligible: 4, returned: 1 });
    expect(d7.eligible).toBe(3);
    expect(r.totals.neverPlayed).toBe(2);
  });

  it('partidas: modos, motivos, IA, países, torneio e quedas', () => {
    const r = buildInsights(input(), NOW);
    expect(r.modes).toEqual({ vs_ai: 1, pvp: 1 });
    expect(r.vsAi).toEqual({ matches: 1, humanWins: 1 });
    expect(r.countries[0]).toEqual({ id: 'BRA', picks: 2, wins: 1 });
    expect(r.topPlayers[0]).toEqual({ name: 'ana', matches: 2, wins: 1 });
    expect(r.tournament).toEqual({ signups: 2, days: 1, matches: 1 });
    expect(r.health.drops).toMatchObject({ matches: 2, withDrops: 1, drops: 2, causes: { timeout: 2 } });
  });

  it('saúde técnica: FPS, placas, erros e relatório quebrado ignorado', () => {
    const r = buildInsights(input(), NOW);
    expect(r.health.perf).toMatchObject({ reports: 2, avgFps: 89, low1Fps: 30, pingP50: 80 });
    expect(r.health.gpus.map((g) => g.name).sort()).toEqual(['Intel UHD', 'RTX 3060']);
    expect(r.health.recentErrors[0]!.detail).toBe('TypeError: x');
    expect(r.health.diag).toEqual({ perf: 3, error: 1 });
    expect(r.feedback).toMatchObject({ count: 1, avgRating: 4 });
  });

  it('sem Supabase devolve vazio com o motivo', async () => {
    const r = await new DbInsightsCache(() => null).get(NOW);
    expect(r.error).toBe('Sem Supabase neste servidor');
    expect(r.series).toHaveLength(30);
  });
});
