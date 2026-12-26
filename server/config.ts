function bool(v: string | undefined): boolean {
  return v === '1' || v?.toLowerCase() === 'true';
}

export const config = {
  port: Number(process.env.PORT ?? 8787),
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  /** service_role: necessária para validar sessões e gravar partidas. */
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  allowGuests: bool(process.env.ALLOW_GUESTS),
  /** Tempo para um jogador desconectado voltar antes de perder por abandono. */
  reconnectGraceMs: Number(process.env.RECONNECT_GRACE_MS ?? 60_000),
  /** O mesmo prazo nas partidas com dois ou mais humanos (20/11: quedas em partidas longas entre amigos). */
  reconnectGracePvpMs: Number(process.env.RECONNECT_GRACE_PVP_MS ?? 180_000),
  /** Ninguém da partida conectado (26/12): ela espera pausada este tempo; quem volta entra direto, sem passar pelo menu. */
  reconnectAwayMs: Number(process.env.RECONNECT_AWAY_MS ?? 10 * 60_000),
  /** Tempo que a vaga no lobby espera por quem caiu (24/12: antes a piscada da rede desfazia a sala). */
  lobbyGraceMs: Number(process.env.LOBBY_GRACE_MS ?? 90_000),
  maxRooms: Number(process.env.MAX_ROOMS ?? 200),
  /** Intervalo de gravação das partidas em andamento (para retomar após reinício). */
  saveIntervalMs: Number(process.env.SAVE_INTERVAL_MS ?? 30_000),
  /** Sem Supabase: diretório onde gravar as partidas (vazio = não grava). */
  matchStoreDir: process.env.MATCH_STORE_DIR ?? '',
  /** Moderadores do chat da Comunidade: ids de usuário do Supabase, separados por vírgula. */
  communityModerators: (process.env.COMMUNITY_MODERATORS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  /** KAC: token do painel de leitura `/kac` (mínimo 24 caracteres; vazio = painel desligado). */
  kacAdminToken: process.env.KAC_ADMIN_TOKEN ?? '',
  /** Painel de números (`/stats`, página `/painel#token` do site): mínimo 24 caracteres; vazio = desligado. */
  statsToken: process.env.STATS_TOKEN ?? '',
};

export type ServerConfig = typeof config;
