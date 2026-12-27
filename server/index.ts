import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { kacJournal } from './kac/journal.ts';
import { clientIp, networkGuard } from './kac/network.ts';
import { KacEventStore, STORE_POLICY } from './kac/store.ts';
import { KacAdmin } from './kac/admin.ts';
import { GAME_VERSION } from '../shared/version.ts';
import { BEACON_POLICY, BeaconGate, parseBeacon } from './kap/beacon.ts';
import { saveClientDiag } from './supabase.ts';
import { config } from './config.ts';
import { Connection } from './Connection.ts';
import { handleClose, handleMessage, type HandlerDeps } from './handler.ts';
import { log } from './logger.ts';
import { MAX_CLIENT_MESSAGE, parseClientMessage } from './messages.ts';
import { isOriginAllowed } from './origins.ts';
import { FileMatchStore, SupabaseMatchStore, type MatchStore } from './matchStore.ts';
import { RoomManager } from './RoomManager.ts';
import { KNPS_DEFLATE } from './knps/transport.ts';
import { noteRateLimited, rateLimited } from './knps/stats.ts';
import { RegionTelemetry, regionFromEnv } from './knps/region.ts';
import { DropNotes } from './kap/dropNotes.ts';
import { getSupabase, kacSupabaseBackend, recordMatch, verifyAccessToken } from './supabase.ts';
import { LeaderboardCache } from './leaderboard.ts';
import { supabaseTournamentBackend, TournamentDesk } from './tournament.ts';
import { RankBook, rankDesk, supabaseRankBackend } from './ranks.ts';
import { DbDetailsCache, DbStatsCache, DETAILS_KEY_SHA256, PROVISIONAL_STATS_TOKEN, StatsGate, matchTally, recentMatches } from './stats.ts';
import { DbInsightsCache } from './insights.ts';

// partidas em andamento sobrevivem a reinícios: Supabase em produção, arquivos no desenvolvimento
const sb = getSupabase();
const store: MatchStore | null = sb ? new SupabaseMatchStore(sb) : config.matchStoreDir ? new FileMatchStore(config.matchStoreDir) : null;
// torneio diário (07/12): o fim de cada partida do torneio vai para o cartão do menu na hora (o banco demora um pouco)
let tournament: TournamentDesk | null = null;
// 26/12: cada queda vai para o banco na hora, também a de quem nunca volta (Kaiser Analysis Panel)
const dropNotes = new DropNotes(saveClientDiag);
// patentes (27/12): refeitas das partidas gravadas; sem banco não existem
const rankBook = sb ? new RankBook(supabaseRankBackend(getSupabase)) : null;
const ranks = rankBook ? rankDesk(rankBook) : undefined;
void rankBook?.sync();
const rooms = new RoomManager(
  { reconnectGraceMs: config.reconnectGraceMs, reconnectGracePvpMs: config.reconnectGracePvpMs, reconnectAwayMs: config.reconnectAwayMs, lobbyGraceMs: config.lobbyGraceMs, onDrop: (n) => dropNotes.push(n), record: recordMatch, onTournamentEnd: (day, winners) => tournament?.recordResult(day, winners), ...(ranks ? { ranks, onRank: (userId, msg) => deps.sessions.get(userId)?.send(msg) } : {}) },
  config.maxRooms,
  store,
);
const deps: HandlerDeps = {
  rooms,
  allowGuests: config.allowGuests,
  verify: verifyAccessToken,
  sessions: new Map(),
  ...(ranks ? { ranks } : {}),
};
tournament = new TournamentDesk({ rooms, sessions: deps.sessions, backend: sb ? supabaseTournamentBackend(getSupabase) : null });
deps.tournament = tournament;
// relógio do torneio: abre a sala 15 min antes e começa as partidas às 20h de Washington
setInterval(() => void tournament?.tick().catch((err: unknown) => log.error('Erro no relógio do torneio', { err: String(err) })), 5_000).unref();

log.info(store ? 'Partidas em andamento são salvas' : 'Partidas em andamento NÃO são salvas (sem Supabase nem MATCH_STORE_DIR)', { store: store?.kind ?? null });

if (!sb) {
  log.warn('SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY ausentes: login e gravação de partidas desativados.', {
    allowGuests: config.allowGuests,
  });
}

// KAC-08: eventos de gravidade média ou maior vão para a tabela kac_events do Supabase (em lotes)
const kacStore = sb ? new KacEventStore(kacSupabaseBackend) : null;
if (kacStore) {
  kacJournal.setSink((e) => kacStore.push(e));
  setInterval(() => void kacStore.flush(), STORE_POLICY.flushMs).unref();
}
// KAC: painel de leitura da equipe (GET /kac com Authorization: Bearer KAC_ADMIN_TOKEN); sem token, não existe
const kacAdmin = new KacAdmin(config.kacAdminToken || undefined, { journal: kacJournal, store: kacStore, network: networkGuard, startedAt: Date.now() });
if (config.kacAdminToken && !kacAdmin.enabled) log.warn('KAC_ADMIN_TOKEN curto demais (mínimo 24 caracteres): painel /kac desligado');

// painel de números (06/11): GET /stats com Authorization: Bearer STATS_TOKEN; sem token, não existe
// sem STATS_TOKEN no Render, vale a chave provisória (stats.ts)
// detalhes (07/11: feedbacks e últimas partidas com o nome dos comandantes): só o STATS_TOKEN de verdade ou, sem ele, a
// chave de detalhes provisória (no código fica só o hash). A chave de detalhes também abre os números.
const detailsHashes = [Buffer.from(DETAILS_KEY_SHA256, 'hex')];
const beaconGate = new BeaconGate();
const statsGate = new StatsGate(config.statsToken || PROVISIONAL_STATS_TOKEN, Date.now, config.statsToken ? [] : detailsHashes);
const detailsGate = config.statsToken ? new StatsGate(config.statsToken) : new StatsGate(undefined, Date.now, detailsHashes);
const dbStats = new DbStatsCache(getSupabase);
const dbDetails = new DbDetailsCache(getSupabase);
// indicadores do painel (19/12): tendência, retenção, partidas e saúde técnica, só com a chave de detalhes
const dbInsights = new DbInsightsCache(getSupabase);
const leaderboard = new LeaderboardCache(getSupabase);
if (config.statsToken && !statsGate.enabled) log.warn('STATS_TOKEN curto demais (mínimo 24 caracteres): painel /stats desligado');

// KNPS-08: região deste servidor (letra no início dos códigos de sala) e o agregado do ping de rede dos jogadores
const region = regionFromEnv(process.env);
rooms.codePrefix = region.letter;
// 24/12: dono das partidas salvas (o principal no Railway e a reserva no Render usam o mesmo banco). É o serviço, não o
// processo: o mesmo serviço reiniciado retoma as próprias partidas na hora
rooms.serverId = process.env.RAILWAY_SERVICE_ID || process.env.RENDER_SERVICE_ID || '';
const regionTelemetry = new RegionTelemetry();
if (region.id) log.info('Região do servidor', { region: region.id, letter: region.letter || null });

const http = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  // KNPS: sonda leve de ping por HTTP (o cliente mede cada região antes de criar a sala). Sem dados, sem cache.
  if (path === '/knps/ping') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'cache-control': 'no-store', 'timing-allow-origin': '*' });
    res.end();
    return;
  }
  // KNPS-08: salas públicas desta região, para a lista que junta todas as regiões (as mesmas que o list_rooms mostra
  // a qualquer jogador conectado). Só para as origens do jogo.
  if (path === '/knps/rooms' && req.method === 'GET') {
    const origin = req.headers.origin;
    const allowed = isOriginAllowed(origin, config.allowedOrigins);
    res.writeHead(allowed ? 200 : 403, {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      ...(allowed && origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}),
    });
    res.end(allowed ? JSON.stringify({ region: region.id, rooms: rooms.listPublic() }) : '{}');
    return;
  }
  // ranking da temporada (23/11): público, só para as origens do jogo, com cache de 5 min
  if (path === '/leaderboard' && req.method === 'GET') {
    const origin = req.headers.origin;
    const allowed = isOriginAllowed(origin, config.allowedOrigins);
    const cors = allowed && origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
    if (!allowed) {
      res.writeHead(403, { 'cache-control': 'no-store' }).end('{}');
      return;
    }
    void leaderboard.get(Date.now()).then((board) => {
      res.writeHead(board ? 200 : 503, { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=60' });
      res.end(JSON.stringify(board ?? { error: 'unavailable' }));
    });
    return;
  }
  if (path === '/stats' || path === '/stats/details' || path === '/stats/insights') {
    // a página /painel do site chama daqui: CORS só para as origens do jogo, com o cabeçalho Authorization
    const origin = req.headers.origin;
    const allowed = isOriginAllowed(origin, config.allowedOrigins);
    const cors = allowed && origin ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization', 'access-control-allow-methods': 'GET', vary: 'Origin' } : {};
    const gate = path === '/stats' ? statsGate : detailsGate;
    if (req.method === 'OPTIONS') {
      res.writeHead(allowed && gate.enabled ? 204 : 404, { ...cors, 'cache-control': 'no-store' });
      res.end();
      return;
    }
    const status = req.method === 'GET' ? gate.check(req.headers.authorization, clientIp(req)) : 404;
    if (status !== 200) {
      res.writeHead(status, { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ error: status === 404 ? 'not_found' : status === 429 ? 'too_many_attempts' : 'unauthorized' }));
      return;
    }
    const now = Date.now();
    if (path === '/stats/insights') {
      void dbInsights.get(now).then((insights) => {
        res.writeHead(200, { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ region: region.id || null, ...insights }));
      });
      return;
    }
    if (path === '/stats/details') {
      void dbDetails.get(now).then(({ emails, ...db }) => {
        // e-mail de quem tem conta nas partidas da memória (11/11); o id da conta não sai daqui
        const recent = recentMatches.all().map((m) => ({
          ...m,
          players: m.players.map(({ uid, ...p }) => ({ ...p, ...(uid && emails?.has(uid) ? { email: emails.get(uid)! } : {}) })),
        }));
        res.writeHead(200, { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ now: new Date(now).toISOString(), region: region.id || null, recent, db }));
      });
      return;
    }
    void dbStats.get(now).then((db) => {
      res.writeHead(200, { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(
        JSON.stringify({
          now: new Date(now).toISOString(),
          region: region.id || null,
          online: deps.sessions.size,
          inMatches: rooms.humansInMatches(),
          matchesRunning: rooms.stats().playing,
          db,
          server: { since: new Date(matchTally.startedAt).toISOString(), today: matchTally.today(now) },
        }),
      );
    });
    return;
  }
  if (path === '/diag') {
    // KAP: último aviso da página que fecha (`navigator.sendBeacon`); sem resposta útil a quem chama
    const ok = req.method === 'POST' && isOriginAllowed(req.headers.origin, config.allowedOrigins) && beaconGate.allow(clientIp(req));
    if (!ok) {
      res.writeHead(req.method === 'POST' ? 429 : 404, { 'cache-control': 'no-store' }).end();
      req.resume();
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > BEACON_POLICY.maxBytes) req.destroy();
      else chunks.push(c);
    });
    req.on('end', () => {
      for (const rec of parseBeacon(Buffer.concat(chunks).toString('utf8'), GAME_VERSION)) void saveClientDiag(rec);
      res.writeHead(204, { 'cache-control': 'no-store' }).end();
    });
    req.on('error', () => undefined);
    return;
  }
  if (path === '/kac' && req.method === 'GET') {
    const reply = kacAdmin.handle(new URL(req.url ?? '/kac', 'http://local'), req.headers.authorization, clientIp(req));
    res.writeHead(reply.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(reply.body));
    return;
  }
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    const stats = rooms.stats();
    res.end(
      JSON.stringify({
        ok: true,
        version: GAME_VERSION,
        ...stats,
        // KNPS Fase 1: mensagens descartadas pelo limite de ritmo desde que o processo subiu (e em quantas conexões)
        knps: { ...stats.knps, rateLimitedMsgs: rateLimited.messages, rateLimitedConns: rateLimited.connections },
        players: deps.sessions.size,
        // como as conexões abertas estão comprimidas (15/11): se "nenhuma" aparecer, o navegador não sabe descomprimir
        compression: [...deps.sessions.values()].reduce((a, c) => ((a[c.compression] = (a[c.compression] ?? 0) + 1), a), {} as Record<string, number>),
        region: region.id || null,
        letter: region.letter || null,
        rttBuckets: regionTelemetry.summary(),
      }),
    );
    return;
  }
  res.writeHead(404).end();
});

// 24/12: o proxy do provedor reaproveita as conexões por até 60 s; com os 5 s padrão do Node, ele mandava o pedido de
// reconexão por uma que o servidor acabara de fechar e o navegador recebia 502
http.keepAliveTimeout = 65_000;
http.headersTimeout = 66_000;

const wss = new WebSocketServer({
  server: http,
  // aceita /ws e também a raiz, para tolerar VITE_GAME_SERVER_URL sem o sufixo
  path: undefined,
  // 24/12: era 16 KB, menos do que o resultado de uma partida longa e a sinalização da voz podem ter; passar disso fecha a
  // conexão (1009), e o resultado, reenviado a cada volta, derrubava o jogador de novo. O ritmo segue limitado
  maxPayload: MAX_CLIENT_MESSAGE,
  // KNPS-01: snapshots comprimidos com contexto (~5% do tamanho); ver server/knps/transport.ts. KNPS_NO_DEFLATE=1 (só
  // para teste) desliga, como um proxy que tira a extensão: o navegador pede a compressão pelo servidor (`inflate`)
  perMessageDeflate: process.env.KNPS_NO_DEFLATE === '1' ? false : KNPS_DEFLATE,
  verifyClient: ({ origin }, done) => {
    if (isOriginAllowed(origin, config.allowedOrigins)) done(true);
    else {
      log.warn('Origem recusada', { origin });
      done(false, 403, 'Origem não permitida');
    }
  },
});

let xffMaxHops = 0;
wss.on('connection', (ws, req) => {
  const conn = new Connection(ws);
  // KAC-03: teto de conexões simultâneas por IP
  conn.ip = clientIp(req);
  // KAC-04: quantos endereços vêm no X-Forwarded-For (só a contagem, sem IPs), para confirmar o proxy do Render
  const xff = req.headers['x-forwarded-for'];
  xffMaxHops = Math.max(xffMaxHops, (Array.isArray(xff) ? xff.join(',') : (xff ?? '')).split(',').filter((x) => x.trim()).length);
  if (!networkGuard.connect(conn.ip)) {
    kacJournal.record({ category: 'network.connection_limit', severity: 'medium', detail: 'conexões demais do mesmo IP' });
    ws.close(4009, 'too many connections');
    return;
  }
  // KNPS: ping de protocolo a cada 5 s. O navegador responde sozinho (sem passar pela página): é o ping de rede real.
  // Sem resposta e sem nenhuma mensagem por 20 s (`DEAD_SILENCE_MS`), o socket está morto.
  ws.on('pong', () => {
    const rtt = conn.rtt.pong(Date.now());
    if (rtt !== null && conn.user) conn.send({ t: 'net', rtt: Math.round(rtt), region: region.label });
  });
  const heartbeat = setInterval(() => {
    if (conn.rtt.dead(Date.now())) {
      conn.closeCause = 'ping sem resposta';
      return ws.terminate();
    }
    conn.rtt.sent(Date.now());
    ws.ping();
  }, 5_000);

  // a conexão precisa se identificar rapidamente
  const helloTimeout = setTimeout(() => {
    if (!conn.user) conn.close(4002, 'hello timeout');
  }, 10_000);

  ws.on('message', (data, isBinary) => {
    conn.rtt.heard(Date.now());
    if (isBinary) return;
    if (!conn.allowMessage()) {
      const v = conn.violate();
      noteRateLimited(v);
      // KAC: registra a 1ª, a 10ª e a 50ª violação (sem inundar o diário)
      if (v === 1 || v === 10 || v === 50) kacJournal.record({ category: 'protocol.rate_limited', severity: v >= 50 ? 'medium' : 'low', ...(conn.user ? { user: conn.user.id } : {}), detail: `${v} mensagens acima do limite` });
      if (v > 50) conn.close(4008, 'rate limit');
      return;
    }
    const msg = parseClientMessage(data.toString());
    if (!msg) {
      kacJournal.record({ category: 'protocol.malformed', severity: 'low', ...(conn.user ? { user: conn.user.id } : {}) });
      conn.send({ t: 'error', code: 'bad_message', message: 'Mensagem inválida.' });
      return;
    }
    handleMessage(conn, msg, deps).catch((err) => log.error('Erro ao processar mensagem', { err: String(err), t: msg.t }));
  });

  ws.on('close', (code, reason) => {
    conn.closeCode = code;
    // 1000/1001: o navegador fechou a página ou saiu dela; 1006: a conexão sumiu sem aviso (rede ou proxy)
    // 1005: o navegador fechou sem código (o GameClient faz isso quando percebe a conexão morta e abre outra)
    conn.closeCause ??=
      code === 1001 || code === 1000 ? 'cliente saiu' : code === 1006 ? 'conexão perdida' : code === 1005 ? 'cliente refez a conexão' : reason.toString() || null;
    if (conn.user) log.info('Conexão encerrada', { code, cause: conn.closeCause, room: conn.roomCode, ageS: conn.ageSeconds(), rttMs: conn.rtt.median, missedPings: conn.rtt.missed });
    if (conn.rtt.count >= 3) regionTelemetry.record(conn.rtt.median!);
    networkGuard.disconnect(conn.ip);
    clearInterval(heartbeat);
    clearTimeout(helloTimeout);
    handleClose(conn, deps);
  });
  ws.on('error', (err) => log.warn('Erro de WebSocket', { err: err.message }));
});

setInterval(() => {
  rooms.sweep();
  networkGuard.sweep();
}, 30_000).unref();
// KNPS: o lobby mostra o ping de cada jogador; atualiza a cada 5 s enquanto a partida não começa
setInterval(() => rooms.refreshLobbies(), 5_000).unref();
// KAC: resumo do diário de segurança a cada 10 min (quando houve evento ou há jogadores conectados)
setInterval(() => {
  const summary = kacJournal.summary();
  const net = networkGuard.stats();
  // busiestIp alto com muitos jogadores = vários jogadores atrás de um IP só (proxy na frente do Render?): rever KAC-04
  if (Object.keys(summary).length || net.connections) log.info('KAC resumo', { ...summary, rede: net, xffMaxHops, fila: kacStore ? { pendente: kacStore.pending, descartados: kacStore.dropped } : null });
}, 10 * 60_000).unref();
let saving = false;
setInterval(() => {
  if (saving) return;
  saving = true;
  void rooms.persistAll().finally(() => (saving = false));
}, config.saveIntervalMs).unref();

http.listen(config.port, () => {
  log.info('Servidor de jogo ativo', { port: config.port, version: GAME_VERSION, origins: config.allowedOrigins });
});

let shuttingDown = false;
const shutdown = async () => {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info('Encerrando servidor');
  // grava o estado final de cada partida ANTES de derrubar as conexões: quando os jogadores
  // reconectam (no servidor novo), a partida é retomada exatamente daqui
  const saved = await Promise.race([rooms.shutdown(), new Promise<number>((r) => setTimeout(() => r(-1), 10_000))]);
  log.info('Partidas salvas no encerramento', { saved });
  // KAC-08: grava o que ainda estava na fila do diário
  if (kacStore) await Promise.race([kacStore.drain(), new Promise((r) => setTimeout(r, 2_000))]);
  wss.clients.forEach((c) => c.close(1012, 'Servidor reiniciando'));
  // as quedas deste reinício ainda estão a caminho do banco
  http.close(() => void Promise.race([dropNotes.drain(), new Promise((r) => setTimeout(r, 1_500))]).then(() => process.exit(0)));
  setTimeout(() => process.exit(0), 3000).unref();
};
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
