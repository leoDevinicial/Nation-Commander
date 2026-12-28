/**
 * Justiça da IA (28/12, `docs/IA_JUSTA.md`): a sala de verdade com jogadores simulados no ritmo medido das pessoas, contra as IAs.
 * O jogador simulado usa as decisões da IA, mas pensa devagar (`every`), só tem o exército da curva do perfil e nunca sai para atacar.
 *
 *   npx tsx scripts/sim-jogador.ts <easy|normal|hard|brutal> <novato|comum|bom> <seed> <minutos> [humanos=2] [1 = Grande Guerra] [nações=4]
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
import { UNITS } from '../shared/sim/config.ts';

const [difficulty = 'normal', profile = 'comum', seed = '5', minutes = '45', humans = '2', epoch = '0', nations = '4'] = process.argv.slice(2);
const MIN = 1200;
/** Exército e construções do perfil por minuto (interpolados; medidos nas partidas entre pessoas) e segundos entre uma decisão e outra. */
const PROFILES: Record<string, { every: number; army: [number, number][]; built: [number, number][] }> = {
  novato: { every: 9, army: [[0, 1], [10, 2], [15, 3], [20, 5], [30, 9], [45, 16]], built: [[0, 4], [5, 8], [10, 12], [15, 15], [20, 18], [30, 26], [45, 36]] },
  comum: { every: 5, army: [[0, 1], [8, 2], [12, 5], [15, 7], [20, 11], [30, 18], [45, 28]], built: [[0, 4], [5, 9], [10, 16], [15, 22], [20, 28], [30, 38], [45, 48]] },
  bom: { every: 2, army: [[0, 1], [6, 3], [10, 7], [15, 12], [20, 18], [30, 30], [45, 45]], built: [[0, 99], [45, 99]] },
};
const P = PROFILES[profile]!;
const at = (curve: [number, number][], m: number): number => {
  const i = curve.findIndex(([t]) => t > m);
  if (i < 0) return curve.at(-1)![1];
  const [a, b] = [curve[i - 1]!, curve[i]!];
  return a[1] + ((b[1] - a[1]) * (m - a[0])) / (b[0] - a[0]);
};

/** Relógio da sala: anda com a partida (o filme da virada de era usa hora de verdade). */
let clock = 0;
const conn = new Connection({ readyState: 1, OPEN: 1, send: () => undefined, close: () => undefined } as unknown as WebSocket);
const rooms = new RoomManager({ reconnectGraceMs: 1000, record: async () => true, autoLoop: false, seed: Number(seed), now: () => clock }, 10);
const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: t }) };
const send = async (raw: unknown) => handleMessage(conn, parseClientMessage(JSON.stringify(raw))!, deps);
await send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'teste' });
await send({ t: 'create_room', mode: 'vs_ai', countryId: 'RUS' });
await send({ t: 'set_room', ...(epoch === '1' ? { epoch: 1 } : {}), maxPlayers: Number(nations) });
await send({ t: 'set_difficulty', difficulty });
if (epoch === '1') await send({ t: 'set_country', countryId: 'W1-DEU' });
for (let i = 2; i < Number(nations); i++) await send({ t: 'add_bot' });
await send({ t: 'start' });

const room = [...(rooms as unknown as { rooms: Map<string, Room> }).rooms.values()][0]!;
const inner = room as unknown as { ais: TacticalAI[]; humansOut: () => boolean; checkEpochTurn: () => void };
// a queda do primeiro não encerra a partida: os dois são medidos até o fim
inner.humansOut = () => false;
const sim = room.sim!;
const me = room.players.find((p) => !p.isAI)!.slot;
const mine = [me, ...room.players.filter((p) => p.isAI).map((p) => p.slot)].slice(0, Number(humans));
inner.ais = inner.ais.filter((a) => !mine.includes(a.slot));
const bots = mine.map((s) => new TacticalAI(s));
const fmt = (t: number) => `${Math.floor(t / MIN)}:${String(Math.floor((t / 20) % 60)).padStart(2, '0')}`;
const army = (s: number) => sim.units.filter((u) => u.owner === s && UNITS[u.type].weapon.damage > 0).length;
const out = new Map<number, number>();
const rows: string[] = [];
const waves: string[] = [];
const was = new Map<number, boolean>();
let ganged = 0;
for (let t = 0; t < Number(minutes) * MIN && room.status === 'playing' && mine.some((s) => !sim.players[s]!.defeated); t++) {
  clock += 50;
  room.advance();
  inner.checkEpochTurn(); // na sala, quem confere é o relógio
  if (t % (P.every * 20) === 0)
    for (const b of bots) {
      if (sim.players[b.slot]!.defeated) continue;
      const hq = sim.hqOf(b.slot);
      let room2 = Math.ceil(at(P.army, t / MIN)) - army(b.slot) - sim.buildings.filter((x) => x.owner === b.slot).reduce((n, x) => n + x.queue.filter((q) => q.unitType !== 'recruit').length, 0);
      let site = Math.floor(at(P.built, t / MIN)) - sim.buildings.filter((x) => x.owner === b.slot).length;
      for (const c of b.think(sim)) {
        if (c.type === 'build' && site-- <= 0) continue;
        if (c.type === 'attack_move' && (!hq || Math.hypot(c.x - hq.pos.x, c.y - hq.pos.y) > 45)) continue;
        if (c.type === 'produce' && c.unitType !== 'recruit' && ((UNITS as Record<string, { weapon: { damage: number } }>)[c.unitType]?.weapon.damage ?? 0) > 0 && room2-- <= 0) continue;
        sim.applyCommand(b.slot, c);
      }
      b.wantsIncident = b.wantsWarWith = null;
    }
  if (t % 20) continue;
  const on = new Map<number, number>();
  for (const ai of inner.ais) {
    const hit = sim.units.filter((u) => u.owner === ai.slot && UNITS[u.type].weapon.damage > 0).map((u) => mine.find((s) => { const h = sim.hqOf(s); return h && sim.formalWar(ai.slot, s) && Math.hypot(u.pos.x - h.pos.x, u.pos.y - h.pos.y) < 40; })).filter((s) => s !== undefined);
    const now = hit.length >= 3;
    if (now) on.set(hit[0]!, (on.get(hit[0]!) ?? 0) + 1);
    if (now && !was.get(ai.slot)) waves.push(`${fmt(sim.tick)} IA${ai.slot}→J${hit[0]} ${hit.length}`);
    was.set(ai.slot, now);
  }
  if ([...on.values()].some((n) => n > 1)) ganged++;
  for (const p of sim.players) if (p.defeated && !out.has(p.slot)) out.set(p.slot, sim.tick);
  if (t % (5 * MIN) === 0 && t) {
    rows.push(`${t / MIN}m ${sim.players.map((p) => `${mine.includes(p.slot) ? 'J' : 'IA'}${p.slot} ${Math.round(p.stats.resourcesGathered / 100) / 10}k/${army(p.slot)}t/${sim.buildings.filter((b) => b.owner === p.slot).length}p`).join('  ')}`);
  }
}
for (const p of sim.players) if (p.defeated && !out.has(p.slot)) out.set(p.slot, sim.tick);
console.log(`${difficulty} ${profile} ×${humans} seed ${seed} ${epoch === '1' ? 'GG' : 'normal'}: ${mine.map((s) => `J${s} ${out.has(s) ? 'caiu ' + fmt(out.get(s)!) : 'vivo'}`).join(', ')} | IAs fora: ${[...out.keys()].filter((s) => !mine.includes(s)).length} | duas IAs juntas ${ganged} s | fim ${fmt(sim.tick)}${room.status === 'playing' ? '' : ` (${sim.victory ?? 'eliminação'})`}`);
if (process.env.LOG) console.log(rows.join('\n') + '\n  ' + waves.join(' · '));
process.exit(0);
