/**
 * Que histórias uma partida só de IAs conta (`docs/DIARIO_DA_PARTIDA.md`): as notícias na hora em que saem e a edição do fim.
 *
 *   npx tsx scripts/sim-diario.ts <1914 | hoje> <seed> <minutos> [easy|normal|hard|brutal]
 */
import type { WebSocket } from 'ws';
import { Connection } from '../server/Connection.ts';
import type { Room } from '../server/Room.ts';
import { RoomManager } from '../server/RoomManager.ts';
import { handleMessage, type HandlerDeps } from '../server/handler.ts';
import { NetworkGuard } from '../server/kac/network.ts';
import { parseClientMessage } from '../server/messages.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { TacticalAI } from '../shared/sim/TacticalAI.ts';
import { NationalAI } from '../shared/strategic/NationalAI.ts';

const [mode = '1914', seed = '5', minutes = '25', difficulty = 'hard'] = process.argv.slice(2);
const sock = { readyState: 1, OPEN: 1, bufferedAmount: 0, send: () => undefined, close: () => undefined } as unknown as WebSocket;
const conn = new Connection(sock);
let clock = '';
const rooms = new RoomManager({ reconnectGraceMs: 1000, record: async () => true, autoLoop: false, seed: Number(seed), now: () => 0 }, 10);
const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: t }) };
for (const raw of [
  { t: 'hello', protocol: PROTOCOL_VERSION, token: 'teste' },
  { t: 'create_room', mode: 'vs_ai', countryId: 'BRA' },
  { t: 'set_room', maxPlayers: 4, ...(mode === '1914' ? { epoch: 1 } : {}) },
  { t: 'set_difficulty', difficulty },
  { t: 'add_bot' },
  { t: 'add_bot' },
  { t: 'start' },
])
  await handleMessage(conn, parseClientMessage(JSON.stringify(raw))!, deps);
const room = [...(rooms as unknown as { rooms: Map<string, Room> }).rooms.values()][0]!;
const inner = room as unknown as { ais: TacticalAI[]; nationalAIs: NationalAI[]; chronicle: import('../shared/sim/chronicle.ts').Chronicle };
// a vaga do humano também joga sozinha, para haver partida dos dois lados
const me = room.players.find((p) => !p.isAI)!.slot;
inner.ais.push(new TacticalAI(me));
inner.nationalAIs.push(new NationalAI(me, true));
const chron = inner.chronicle as unknown as { tick: (...a: unknown[]) => import('../shared/sim/chronicle.ts').ChronicleOut };
const tick = chron.tick.bind(inner.chronicle);
chron.tick = (...a) => {
  const out = tick(...a);
  for (const { to, fact } of out.news) if (to === 'all' || to === me) console.log(clock, to, JSON.stringify(fact));
  return out;
};
for (let t = 0; t < Number(minutes) * 1200 && room.status === 'playing'; t++) {
  clock = `${Math.floor(t / 1200)}:${String(Math.floor((t / 20) % 60)).padStart(2, '0')}`;
  room.advance();
}
const end = inner.chronicle.final();
console.log(`\n== edição do fim (${clock}, ${room.status}; salvamento do diário: ${JSON.stringify(inner.chronicle.toSave()).length} bytes)`);
for (const f of end.facts) console.log(JSON.stringify(f));
for (const l of end.legends) console.log('TROPA', JSON.stringify(l));
process.exit(0);
