/**
 * KNPS — linha de base da Fase 0 (13/12, `docs/knps/KNPS_FASE0_13_12.md`). Mede, no servidor real (sem rede), quatro
 * coisas que a auditoria apontou, para comparar antes e depois de cada mudança:
 *
 *   npx tsx scripts/knps-fase0.ts ordem [amostras=300]   ordem chega → sai o snapshot com o resultado (relógio real,
 *                                                         laço de verdade de 10 ms)
 *   npx tsx scripts/knps-fase0.ts nacional               "Aplicar orçamento" → chega a mensagem `national` com o valor novo
 *   npx tsx scripts/knps-fase0.ts trafego [minutos=12]   bytes por tipo de mensagem no fio (compressão do WebSocket com
 *                                                         contexto e limiar de 512 bytes, como o servidor)
 *   npx tsx scripts/knps-fase0.ts salvamento [tropas=250] quanto o salvamento periódico trava o laço numa partida pesada
 */
import { createDeflateRaw, constants } from 'node:zlib';
import type { WebSocket } from 'ws';
import { Connection } from '../server/Connection.ts';
import { handleMessage, type HandlerDeps } from '../server/handler.ts';
import { NetworkGuard } from '../server/kac/network.ts';
import { encodeSave, encodeSaveAsync } from '../server/matchStore.ts';
import { parseClientMessage } from '../server/messages.ts';
import type { Room } from '../server/Room.ts';
import { RoomManager } from '../server/RoomManager.ts';
import { TICK_RATE } from '../shared/sim/config.ts';
import { TacticalAI } from '../shared/sim/TacticalAI.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';

const mode = process.argv[2] ?? 'ordem';
const arg = process.argv[3] !== undefined ? Number(process.argv[3]) : undefined;
let tick = 0;
let onSend: (data: string | Uint8Array) => void = () => {};
const ws = { readyState: 1, OPEN: 1, bufferedAmount: 0, send: (d: string | Uint8Array) => onSend(d), close: () => {} } as unknown as WebSocket;
const conn = new Connection(ws);
// `ordem` usa o laço e o relógio de verdade; os outros avançam os ticks à mão
const realLoop = mode === 'ordem';
const rooms = new RoomManager(
  realLoop ? { reconnectGraceMs: 600_000, record: async () => true, seed: 11 } : { reconnectGraceMs: 600_000, record: async () => true, autoLoop: false, seed: 11, now: () => tick * 50 },
  10,
);
const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: t, subscriber: true }) };
const send = async (raw: object) => {
  const m = parseClientMessage(JSON.stringify(raw));
  if (m) await handleMessage(conn, m, deps);
};
await send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'fase0', bin: true });
await send({ t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
await send({ t: 'set_room', maxPlayers: 4 });
for (let i = 1; i < (mode === 'ordem' || mode === 'nacional' ? 2 : 4); i++) await send({ t: 'add_bot' });
await send({ t: 'start' });
const room = [...(rooms as unknown as { rooms: Map<string, Room> }).rooms.values()][0]!;
const sim = room.sim!;
const me = room.info().players.find((p) => !p.isAI)!.slot;

const quant = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const q = (p: number) => +s[Math.min(s.length - 1, Math.floor(s.length * p))]!.toFixed(1);
  return { amostras: s.length, min: q(0), p50: q(0.5), media: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(1), p95: q(0.95), max: s.length ? +s[s.length - 1]!.toFixed(1) : 0 };
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

if (mode === 'ordem') {
  // a ordem passa pelo mesmo caminho da mensagem do WebSocket (leitura + handler + fila do tick); qualquer snapshot que
  // sai depois dela já tem o resultado (as ordens entram no começo do tick, antes do envio)
  let waiting: number | null = null;
  const lat: number[] = [];
  onSend = () => {
    if (waiting === null) return;
    lat.push(performance.now() - waiting);
    waiting = null;
  };
  await sleep(1500);
  for (let i = 0; i < (arg ?? 300); i++) {
    await sleep(37 + Math.random() * 80);
    const ids = sim.units.filter((u) => u.owner === me).map((u) => u.id).slice(0, 3);
    if (!ids.length) break;
    waiting = performance.now();
    await send({ t: 'cmd', cmd: { type: 'move', unitIds: ids, x: 40 + (i % 20), y: 40 } });
    while (waiting !== null) await sleep(1);
  }
  // Fase 1 (13/12): a mesma medida feita pelo próprio servidor (a que vai para o /health), para conferir uma com a outra
  console.log(JSON.stringify({ ordemAteResultadoMs: quant(lat), servidor: { orderMs: room.knps.summary().orderMs, tickMs: room.knps.summary().tickMs } }));
  process.exit(0);
}

if (mode === 'nacional') {
  let want: number | null = null;
  let sentAt = 0;
  const lat: number[] = [];
  onSend = (d) => {
    if (typeof d !== 'string' || want === null || !d.startsWith('{"t":"national"')) return;
    const m = JSON.parse(d) as { nations?: { slot: number; areas?: { education?: number } }[] };
    if (m.nations?.find((n) => n.slot === me)?.areas?.education === want) {
      lat.push((tick - sentAt) * (1000 / TICK_RATE));
      want = null;
    }
  };
  const base = { defense: 100, infrastructure: 100, education: 100, health: 100, security: 100, research: 100, welfare: 100 };
  for (tick = 0; tick < TICK_RATE * 120; tick++) {
    if (want === null && tick > 40 && Math.random() < 0.15) {
      want = 60 + (tick % 80);
      sentAt = tick;
      await send({ t: 'national', cmd: { type: 'set_areas', areas: { ...base, education: want } } });
    }
    room.advance();
  }
  console.log(JSON.stringify({ orcamentoAteConfirmarMsA1x: quant(lat) }));
  process.exit(0);
}

if (mode === 'trafego') {
  const sent: { t: string; buf: Buffer }[] = [];
  onSend = (d) => sent.push({ t: typeof d === 'string' ? (JSON.parse(d) as { t: string }).t : 'snapshot (binário)', buf: Buffer.from(d) });
  // o humano é jogado pela IA: partida que se mexe, não um jogador parado
  const pilot = new TacticalAI(me);
  const total = (arg ?? 12) * 60 * TICK_RATE;
  for (tick = 0; tick < total; tick++) {
    if (tick % 10 === 0) for (const cmd of pilot.think(sim)) await send({ t: 'cmd', cmd });
    room.advance();
  }
  const z = createDeflateRaw({ level: 1, windowBits: 15, memLevel: 8 });
  let out = 0;
  z.on('data', (c: Buffer) => (out += c.length));
  const rows = new Map<string, { msgs: number; cru: number; fio: number }>();
  for (const m of sent) {
    const r = rows.get(m.t) ?? { msgs: 0, cru: 0, fio: 0 };
    r.msgs++;
    r.cru += m.buf.length;
    if (m.buf.length >= 512) {
      out = 0;
      await new Promise<void>((res) => z.write(m.buf, () => z.flush(constants.Z_SYNC_FLUSH, () => res())));
      r.fio += out;
    } else r.fio += m.buf.length;
    rows.set(m.t, r);
  }
  const secs = total / TICK_RATE;
  const kbps = (b: number) => +((b * 8) / secs / 1000).toFixed(1);
  console.table([...rows].map(([tipo, r]) => ({ tipo, msgs: r.msgs, cruKB: Math.round(r.cru / 1024), fioKB: Math.round(r.fio / 1024), fioKbps: kbps(r.fio) })));
  const wire = [...rows.values()].reduce((a, r) => a + r.fio, 0);
  console.log(JSON.stringify({ minutos: secs / 60, tropas: sim.units.length, fioKbpsTotal: kbps(wire), fioMBporHora: +(((wire / secs) * 3600) / 1e6).toFixed(1) }));
  process.exit(0);
}

if (mode === 'salvamento') {
  // dois exércitos grandes entre as bases (como o knps-banda), 1 minuto de partida e então o salvamento
  const foe = (me + 1) % 4;
  const hqA = sim.hqOf(me)!.pos;
  const hqB = sim.hqOf(foe)!.pos;
  const types = ['infantry', 'tank', 'apc', 'infantry', 'rocket_artillery'];
  const army = arg ?? 250;
  for (let i = 0; i < army; i++) {
    sim.addUnit(types[i % types.length] as never, me, { x: hqA.x + (hqB.x - hqA.x) * 0.25 + (i % 20) * 0.6, y: hqA.y + (hqB.y - hqA.y) * 0.25 + Math.floor(i / 20) * 0.6 });
    sim.addUnit(types[i % types.length] as never, foe, { x: hqA.x + (hqB.x - hqA.x) * 0.75 + (i % 20) * 0.6, y: hqA.y + (hqB.y - hqA.y) * 0.75 + Math.floor(i / 20) * 0.6 });
  }
  for (tick = 0; tick < 60 * TICK_RATE; tick++) room.advance();
  const toSave: number[] = [];
  const encode: number[] = [];
  const serialize: number[] = [];
  // Fase 2c (13/12): o que o servidor faz agora (gzip fora do laço); "laço" é o tempo que a sala fica parada
  const loop: number[] = [];
  let kb = 0;
  for (let i = 0; i < 8; i++) {
    const t0 = performance.now();
    const s = sim.serialize();
    serialize.push(performance.now() - t0);
    const t1 = performance.now();
    const save = room.toSave()!;
    const t2 = performance.now();
    kb = Math.round(encodeSave(save).length / 1024);
    encode.push(performance.now() - t2);
    toSave.push(t2 - t1);
    void s;
    const t3 = performance.now();
    const pending = encodeSaveAsync(room.toSave()!);
    loop.push(performance.now() - t3);
    await pending;
  }
  // a primeira volta aquece o JIT: fica de fora
  console.log(JSON.stringify({ tropas: sim.units.length, simSerializeMs: quant(serialize.slice(1)), toSaveMs: quant(toSave.slice(1)), gzipBase64Ms: quant(encode.slice(1)), salvamentoKB: kb, lacoParadoMs: quant(loop.slice(1)) }));
  process.exit(0);
}

console.error(`modo desconhecido: ${mode} (ordem | nacional | trafego | salvamento)`);
process.exit(1);
