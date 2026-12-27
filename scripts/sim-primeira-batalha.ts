/**
 * Joga a Primeira Batalha inteira com jogadores simulados (27/12, `docs/PRIMEIRA_BATALHA.md`): duração, ondas e perdas.
 * `npx tsx scripts/sim-primeira-batalha.ts [atento|distraido|parado] [BRA,USA,...]`
 */
import type { WebSocket } from 'ws';
import { TICK_RATE, UNITS } from '../shared/sim/config.ts';
import { decodedMessages } from '../shared/net/delta.ts';
import type { ServerMessage } from '../shared/protocol.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { NetworkGuard } from '../server/kac/network.ts';
import { Connection } from '../server/Connection.ts';
import { handleMessage, type HandlerDeps } from '../server/handler.ts';
import { MemoryMatchStore } from '../server/matchStore.ts';
import { parseClientMessage } from '../server/messages.ts';
import { RoomManager } from '../server/RoomManager.ts';
import type { SkirmishView } from '../shared/skirmish/script.ts';

/** De quantos em quantos segundos cada tipo de jogador dá ordens, com que parte das tropas. */
const PLAYERS = { atento: { every: 5, part: 1 }, distraido: { every: 25, part: 0.6 }, parado: { every: Infinity, part: 0 } } as const;

async function play(kind: keyof typeof PLAYERS, country: string) {
  const got: ServerMessage[] = [];
  const dec = decodedMessages<ServerMessage>();
  let view: SkirmishView | null = null;
  const ws = {
    readyState: 1,
    OPEN: 1,
    send: (s: string) => {
      const m = dec(JSON.parse(s) as ServerMessage);
      if (m?.t === 'skirmish') view = m.view;
      if (m?.t === 'room') got.push(m);
    },
    close: () => undefined,
  } as unknown as WebSocket;
  const conn = new Connection(ws);
  const now = { t: 0 };
  const rooms = new RoomManager({ reconnectGraceMs: 1000, record: async () => true, autoLoop: false, now: () => now.t }, 10, new MemoryMatchStore(() => now.t));
  const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: 'Teste' }) };
  const send = (raw: object) => handleMessage(conn, parseClientMessage(JSON.stringify(raw))!, deps);
  await send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'u1' });
  await send({ t: 'create_room', mode: 'skirmish', countryId: country });
  const room = rooms.get((got.at(-1) as Extract<ServerMessage, { t: 'room' }>).room!.code)!;
  const sim = room.sim!;
  const log: string[] = [];
  let last = '';
  const { every, part } = PLAYERS[kind];
  while (!sim.ended && sim.tick < 18 * 60 * TICK_RATE) {
    room.advance();
    const s = sim.tick / TICK_RATE;
    const v = view as SkirmishView | null;
    const count = (o: number) => sim.units.filter((u) => u.owner === o && u.hp > 0).length;
    if (v && v.title !== last) {
      last = v.title;
      log.push(`${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')} ${v.title} (${count(0)}×${count(1)}, QG ${Math.round(v.health.own * 100)}%)`);
    }
    if (v && s % every === 0 && v.marks[0]) {
      const mine = sim.units.filter((u) => u.owner === 0 && UNITS[u.type].weapon);
      const go = mine.slice(0, Math.ceil(mine.length * part)).map((u) => u.id);
      if (go.length) sim.applyCommand(0, { type: 'attack_move', unitIds: go.slice(0, 60), x: v.marks[0].x, y: v.marks[0].y });
    }
  }
  const s = Math.floor(sim.tick / TICK_RATE);
  const st = sim.players[0]!.stats;
  console.log(`\n${kind} ${country}: ${sim.ended ? (sim.winner === 0 ? 'VITÓRIA' : 'DERROTA') : 'não acabou'} em ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}, abates ${st.unitsKilled}, perdas ${st.unitsLost}\n  ${log.join('\n  ')}`);
}

const only = process.argv[2] as keyof typeof PLAYERS | undefined;
for (const k of only ? [only] : (Object.keys(PLAYERS) as (keyof typeof PLAYERS)[])) for (const c of (process.argv[3] ?? 'BRA').split(',')) await play(k, c);
process.exit(0);
