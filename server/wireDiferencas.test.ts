import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../shared/net/delta.ts';
import { NationalDecoder, NationalEncoder, applyJson, diffJson } from '../shared/net/patch.ts';
import { decodeSnapshotFrame, encodeSnapshotFrame } from '../shared/net/wire.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { Connection } from './Connection.ts';
import { handleMessage, type HandlerDeps } from './handler.ts';
import { NetworkGuard } from './kac/network.ts';
import { parseClientMessage } from './messages.ts';
import type { Room } from './Room.ts';
import { RoomManager } from './RoomManager.ts';

/** Diferenças por dentro dos campos e tropas em colunas (27/12, `docs/knps/KNPS_COLUNAS_E_DIFERENCAS.md`). */

type Msg = { t: string; s?: { n?: object }; scope?: string; p?: object; i?: number };

/** Uma partida vista por um navegador novo ou antigo: `truth` é o que o servidor tinha na mão, `got` o que o navegador remontou. */
async function play(wire2: boolean, ticks: number) {
  const raw: (string | Uint8Array)[] = [];
  const got: string[] = [];
  const truth: string[] = [];
  const text = (v: unknown) => JSON.stringify(sorted(JSON.parse(JSON.stringify(v))));
  let bytes = 0;
  let nested = 0;
  let patched = 0;
  const conn = new Connection({ readyState: 1, OPEN: 1, send: (d: string | Uint8Array) => raw.push(d), close: () => {} } as unknown as WebSocket);
  let now = 0;
  const rooms = new RoomManager({ reconnectGraceMs: 60_000, record: async () => true, autoLoop: false, seed: 9, now: () => now }, 10);
  const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: t }) };
  const send = (m: object) => handleMessage(conn, parseClientMessage(JSON.stringify(m))!, deps);
  await send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'a', bin: true, ...(wire2 ? { wire: 2 } : {}) });
  await send({ t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
  await send({ t: 'start' });
  const room = [...(rooms as unknown as { rooms: Map<string, Room> }).rooms.values()][0]!;
  const plain = conn.send.bind(conn);
  conn.send = (m) => {
    if (m.t === 'national') truth.push(text(m));
    plain(m);
  };
  const encode = SnapshotDeltaEncoder.prototype.encode;
  const spy = vi.spyOn(SnapshotDeltaEncoder.prototype, 'encode').mockImplementation(function (this: SnapshotDeltaEncoder, s, defer, nested) {
    truth.push(text(s));
    return encode.call(this, s, defer, nested);
  });
  const snaps = new SnapshotDeltaDecoder();
  const nat = new NationalDecoder();
  for (let i = 0; i < ticks; i++) {
    now += 50;
    room.advance();
    for (const d of raw.splice(0)) {
      bytes += d.length;
      const m = (typeof d === 'string' ? JSON.parse(d) : decodeSnapshotFrame(d)) as Msg;
      if (m.t === 'snapshot' && !m.scope) {
        if (m.s!.n) nested++;
        got.push(text(snaps.apply(m.s as never)));
      } else if (m.t === 'national') {
        if (m.p) patched++;
        got.push(text(nat.apply(m)));
      }
    }
  }
  spy.mockRestore();
  // as mensagens de abertura saíram antes de anotar
  return { got: got.slice(2), truth, bytes, nested, patched };
}
/** A ordem dos campos dentro de um objeto não importa. */
function sorted(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)]));
  return v;
}

describe('diferenças por dentro dos campos', () => {
  it('o navegador novo remonta exatamente o que o servidor tinha, com menos da metade dos bytes do antigo', async () => {
    const novo = await play(true, 1500);
    const antigo = await play(false, 1500);
    expect(novo.got.length).toBeGreaterThan(500);
    expect(novo.got).toEqual(novo.truth);
    expect(antigo.got).toEqual(antigo.truth);
    expect(novo.nested).toBeGreaterThan(20);
    expect(novo.patched).toBeGreaterThan(20);
    expect([antigo.nested, antigo.patched]).toEqual([0, 0]);
    expect(novo.bytes).toBeLessThan(antigo.bytes * 0.5);
  });

  it('valor que nasce, some, muda de tipo ou de tamanho', () => {
    const cases: [unknown, unknown][] = [
      [{ a: 1, b: { c: [1, 2], d: null } }, { a: 1, b: { c: [1, 3], d: {} }, e: 0 }],
      [{ a: { x: 1 } }, { a: [1] }],
      [{ a: [1, 2] }, { a: [1] }],
      [{ a: 1, b: 2 }, {}],
      [[{ id: 1, v: 1 }], [{ id: 1, v: 2 }]],
      [{ a: null }, { a: { b: 1 } }],
    ];
    for (const [a, b] of cases) {
      const before = JSON.stringify(a);
      expect(applyJson(a, JSON.parse(JSON.stringify(diffJson(a, b))))).toEqual(b);
      expect(JSON.stringify(a)).toBe(before);
    }
    expect(diffJson({ a: [1] }, { a: [1] })).toBeNull();
  });

  it('estado do país: o que não mudou segue o mesmo objeto; mensagem perdida espera a próxima inteira', () => {
    const enc = new NationalEncoder();
    const dec = new NationalDecoder();
    const live = { t: 'national', day: 1, nations: [{ cash: 1, big: { x: 'y' } }] };
    const step = () => (live.day++, live.nations[0]!.cash++, JSON.parse(enc.encode(live)) as object);
    const one = dec.apply(step()) as typeof live;
    const two = dec.apply(step()) as typeof live;
    expect(two).toEqual(live);
    expect(two.nations[0]!.big).toBe(one.nations[0]!.big);
    step(); // esta se perdeu
    expect(dec.apply(step())).toBeNull();
    let back: object | null = null;
    for (let i = 0; i < 30 && !back; i++) back = dec.apply(step());
    expect(back).toEqual(live);
    // servidor antigo: mensagem inteira, sem número
    expect(dec.apply({ ...live })).toEqual(live);
  });

  it('tropas em colunas: mesmos dados que em registros', () => {
    const u = Array.from({ length: 40 }, (_, i) => ({ id: (i * 104729 + 4e9) >>> 0, ...(i % 3 ? { x: i / 4, y: 655.35 } : {}), ...(i % 2 ? { facing: -3.14 + i / 100 } : {}), ...(i % 5 ? {} : { hp: 300 + i }) }));
    const msg = { t: 'snapshot' as const, s: { d: 1, tick: 4, events: [], u: u.map((p) => ({ ...p, ...('x' in p || 'facing' in p || 'hp' in p ? {} : { hp: 1 }) })) } };
    const columns = encodeSnapshotFrame(msg, true)!;
    expect(columns[1]).toBe(2);
    expect(decodeSnapshotFrame(columns)).toEqual(decodeSnapshotFrame(encodeSnapshotFrame(msg)!));
  });
});
