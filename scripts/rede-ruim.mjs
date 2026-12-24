/**
 * Rede ruim simulada contra o servidor de verdade (24/12): dois jogadores (o `GameClient` do jogo) por um proxy que corta
 * ou trava a conexão. Mede avisos, pausas e o tempo de volta.
 *   node scripts/rede-ruim.mjs ondas|umlado|trava|lobby [porta=9100]     (~45 s)
 */
import net from 'node:net'; import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { build } from 'esbuild';
const [, , cen = 'ondas', portS = '9100'] = process.argv; const PORT = Number(portS);
const dir = mkdtempSync(join(tmpdir(), 'nc-rede-')); const store = dir;
await build({ entryPoints: ['src/net/GameClient.ts'], bundle: true, platform: 'node', format: 'esm', define: { 'import.meta.env': '{}' }, outfile: `${dir}/client.mjs`, logLevel: 'error' });
const { GameClient } = await import(`${dir}/client.mjs`);
const srv = spawn('npx', ['tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), ALLOW_GUESTS: 'true', MATCH_STORE_DIR: store, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: 'ignore', detached: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/health`)).ok) break; } catch {} await sleep(100); }
const LAT = 60;
/** proxy por jogador: latência e controle de corte */
function proxy(port) {
  const pairs = new Set(); const st = { down: false, halfOpen: false, freeze: false };
  const s = net.createServer(c => {
    if (st.down) return c.destroy();
    const u = net.connect(PORT, 'localhost'); const p = { c, u }; pairs.add(p);
    const pipe = (a, b) => a.on('data', d => setTimeout(() => { if (!st.freeze && !b.destroyed) b.write(d); }, LAT));
    pipe(c, u); pipe(u, c);
    c.on('error', () => {}); u.on('error', () => {});
    c.on('close', () => { if (!p.half) u.destroy(); }); u.on('close', () => { pairs.delete(p); c.destroy(); });
  }).listen(port);
  return { st, cut(half = false) { for (const p of [...pairs]) { p.half = half; p.c.destroy(); if (!half) u(p); } function u(p) { p.u.destroy(); } }, close: () => s.close() };
}
const pa = proxy(PORT + 1), pb = proxy(PORT + 2);
const mk = (name, port) => { const c = new GameClient(`ws://localhost:${port}`); const m = { c, name, chat: [], room: undefined, ticks: 0, first: 0, paused: 0, n: 0, end: null, gaps: [], downAt: 0, kicked: 0 };
  let seed = null; c.resumeKey = () => seed;
  c.onStatus(s => { if (s === 'connected') { if (m.downAt) m.gaps.push(Math.round(performance.now() - m.downAt)); m.downAt = 0; } else if (!m.downAt) m.downAt = performance.now(); });
  c.on(x => { if (x.t === 'chat') m.chat.push(x.text); if (x.t === 'room') { if (m.room && !x.room) m.kicked++; m.room = x.room; } if (x.t === 'match_start') seed = String(x.match.seed); if (x.t === 'snapshot' && !x.scope) { m.first ||= x.s.tick; m.ticks = x.s.tick; m.n++; if (x.paused) m.paused++; } if (x.t === 'match_end') m.end = x.end.reason; });
  c.connect({ getToken: async () => null, guestId: 'g-' + name + '-' + PORT, guestName: name }); return m; };
const A = mk('Ana', PORT + 1), B = mk('Bia', PORT + 2);
const until = async (f, ms = 8000) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await sleep(20); return f(); };
await until(() => A.c.status === 'connected' && B.c.status === 'connected');
A.c.send({ t: 'create_room', mode: 'pvp', countryId: 'BRA' }); await until(() => A.room);
const code = A.room.code;
if (cen === 'lobby') {
  // o anfitrião sai 8 s para mandar o código; o amigo entra
  pa.st.down = true; pa.cut(); await sleep(4000);
  B.c.send({ t: 'join_room', code, countryId: 'ARG' }); let err = null; B.c.on(x => x.t === 'error' && (err = x.message)); await sleep(1000);
  pa.st.down = false; A.c.retry?.(); await until(() => A.room && B.room, 4000);
  console.log(JSON.stringify({ cen, amigoEntrou: !!B.room, erro: err, anfitriaoVoltou: !!A.room && A.room?.code === code }));
} else {
  B.c.send({ t: 'join_room', code, countryId: 'ARG' }); await until(() => B.room); B.c.send({ t: 'set_ready', ready: true }); await sleep(300);
  A.c.send({ t: 'start' }); await until(() => A.n > 5 && B.n > 5, 15000);
  A.chat.length = 0; const t0 = performance.now(), k0 = A.ticks;
  if (cen === 'ondas') for (let i = 0; i < 8; i++) { await sleep(5000); pa.cut(); pb.cut(); }
  if (cen === 'umlado') for (let i = 0; i < 8; i++) { await sleep(5000); pb.cut(); }
  if (cen === 'trava') { await sleep(3000); pb.st.freeze = true; await sleep(12000); pb.st.freeze = false; pb.cut(); await sleep(8000); }
  await sleep(2000);
  const s = (performance.now() - t0) / 1000; const q = B.gaps.slice(1).sort((a, b) => a - b);
  console.log(JSON.stringify({ cen, segundos: Math.round(s), ticksPorSeg: +((A.ticks - k0) / s).toFixed(2), snapsPausadosAna: A.paused, avisosNaTelaDaAna: A.chat.length, exemplo: A.chat.slice(0, 2), voltaMediaMs: q.length ? Math.round(q.reduce((a, b) => a + b) / q.length) : null, voltaMaxMs: q.at(-1) ?? null, quedasBia: q.length, fim: A.end, jogadosAoMenu: A.kicked + B.kicked }));
}
process.kill(-srv.pid, 'SIGKILL'); rmSync(dir, { recursive: true, force: true }); process.exit(0);
