/**
 * Partida de verdade na sala do servidor (Grande Guerra): um humano que não faz nada, com ou sem uma defesa básica, contra três IAs.
 * Mostra quando ele é atacado, por quantas IAs ao mesmo tempo e quem cai (`docs/IA_GRANDE_GUERRA.md`).
 *
 *   npx tsx scripts/sim-sala.ts <easy|normal|hard|brutal> <país, ex.: DEU> <seed> <minutos> [1 = defesa básica aos 9 min]
 */
import type { WebSocket } from 'ws';
import { Connection } from '../server/Connection.ts';
import type { Room } from '../server/Room.ts';
import { RoomManager } from '../server/RoomManager.ts';
import { handleMessage, type HandlerDeps } from '../server/handler.ts';
import { NetworkGuard } from '../server/kac/network.ts';
import { parseClientMessage } from '../server/messages.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import type { TacticalAI } from '../shared/sim/TacticalAI.ts';
import type { UnitType } from '../shared/sim/config.ts';

const [difficulty = 'normal', country = 'DEU', seed = '5', minutes = '20', defend] = process.argv.slice(2);
const MIN = 1200;
const DEFENSE: UnitType[] = ['infantry', 'infantry', 'infantry', 'infantry', 'machine_gun', 'machine_gun'];

const conn = new Connection({ readyState: 1, OPEN: 1, send: () => undefined, close: () => undefined } as unknown as WebSocket);
const rooms = new RoomManager({ reconnectGraceMs: 1000, record: async () => true, autoLoop: false, seed: Number(seed), now: () => 0 }, 10);
const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: t }) };
for (const raw of [
  { t: 'hello', protocol: PROTOCOL_VERSION, token: 'teste' },
  { t: 'create_room', mode: 'vs_ai', countryId: 'RUS' },
  { t: 'set_room', epoch: 1, maxPlayers: 4 },
  { t: 'set_difficulty', difficulty },
  { t: 'set_country', countryId: `W1-${country}` },
  { t: 'add_bot' },
  { t: 'add_bot' },
  { t: 'start' },
])
  await handleMessage(conn, parseClientMessage(JSON.stringify(raw))!, deps);

const room = [...(rooms as unknown as { rooms: Map<string, Room> }).rooms.values()][0]!;
const ais = (room as unknown as { ais: TacticalAI[] }).ais;
const sim = room.sim!;
const me = room.players.find((p) => !p.isAI)!.slot;
const fmt = (t: number) => `${Math.floor(t / MIN)}:${String(Math.floor((t / 20) % 60)).padStart(2, '0')}`;
const fighting = new Set<number>();
const offensives: string[] = [];
const out = new Map<number, number>();
let first = 0;
let most = 0;
let alone = 0;
let ganged = 0;
for (let t = 0; t < Number(minutes) * MIN && room.status === 'playing'; t++) {
  room.advance();
  if (t % 20) continue;
  if (t === 9 * MIN && defend === '1') {
    const hq = sim.hqOf(me)!;
    DEFENSE.forEach((k, i) => sim.addUnit(k, me, { x: hq.pos.x + 6 + i, y: hq.pos.y + 6 }));
  }
  let on = 0;
  for (const ai of ais) {
    const op = ai.toSave().op;
    if (op?.slot === me) on++;
    if (op && !fighting.has(ai.slot)) offensives.push(`${fmt(sim.tick)} P${ai.slot}→P${op.slot} ${op.units.length}`);
    if (op) fighting.add(ai.slot);
    else fighting.delete(ai.slot);
  }
  if (on && !first) first = sim.tick;
  if (on === 1) alone++;
  if (on > 1) ganged++;
  most = Math.max(most, on);
  for (const p of sim.players) if (p.defeated && !out.has(p.slot)) out.set(p.slot, sim.tick);
}
console.log(
  `${difficulty} ${room.players.map((p) => p.countryId.slice(3)).join(',')} seed ${seed}${defend === '1' ? ' com defesa' : ''}: atacado ${first ? fmt(first) : 'nunca'}, até ${most} IA(s) juntas (${alone} s com uma, ${ganged} s com mais) | eliminados ${[...out].map(([s, t]) => `P${s} ${fmt(t)}`).join(', ') || '-'} | fim ${fmt(sim.tick)} ${room.status}`,
);
console.log(`   ${offensives.join(' · ')}`);
process.exit(0);
