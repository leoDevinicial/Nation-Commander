import type { ClientMessage } from '../../shared/protocol.ts';
import { TRAIL_MAX, type PlayDetail } from '../../shared/kap/telemetry.ts';

/**
 * Trilha e jornada (KAP, 24/12): os últimos passos do jogador antes de um problema (só o tipo da ação, nunca posição,
 * alvo ou texto) e os marcos da partida (primeira imagem, primeira ordem, primeira obra, primeira tropa).
 */
export class Trail {
  private items: { at: number; label: string; n: number }[] = [];

  add(label: string, at: number): void {
    const last = this.items.at(-1);
    // a mesma ação repetida vira uma linha com a contagem
    if (last && last.label === label && at - last.at < 30_000) {
      last.n++;
      last.at = at;
      return;
    }
    this.items.push({ at, label, n: 1 });
    if (this.items.length > TRAIL_MAX) this.items.shift();
  }

  list(now: number): string[] {
    return this.items.map((i) => `-${Math.max(0, Math.round((now - i.at) / 1000))}s ${i.label}${i.n > 1 ? ` x${i.n}` : ''}`.slice(0, 48));
  }
}

/** Mensagem do jogador → nome curto do passo (null: não interessa). */
export function stepOf(msg: ClientMessage): string | null {
  if (msg.t === 'cmd') return msg.cmd.type === 'drone_steer' ? null : `ordem ${msg.cmd.type}`;
  if (msg.t === 'national') return `governo ${msg.cmd.type}`;
  if (msg.t === 'create_room') return `cria sala ${msg.mode}`;
  if (msg.t === 'join_room' || msg.t === 'leave_room' || msg.t === 'start' || msg.t === 'surrender') return msg.t;
  return null;
}

export class Journey {
  private first: { order?: number; build?: number; unit?: number } = {};
  private orders = 0;
  constructor(
    private readonly startedAt: number,
    private readonly visit: number,
    private readonly match: number,
  ) {}

  note(msg: ClientMessage, now: number): void {
    if (msg.t !== 'cmd' && msg.t !== 'national') return;
    if (msg.t === 'cmd' && msg.cmd.type === 'drone_steer') return;
    this.orders++;
    const s = this.secs(now);
    this.first.order ??= s;
    if (msg.t !== 'cmd') return;
    if (msg.cmd.type === 'build') this.first.build ??= s;
    if (msg.cmd.type === 'produce' && msg.cmd.unitType !== 'citizen') this.first.unit ??= s;
  }

  secs(now: number): number {
    return Math.max(0, Math.round((now - this.startedAt) / 1000));
  }

  report(now: number, firstFrameAt: number, end: PlayDetail['end']): PlayDetail {
    return {
      ev: 'play',
      visit: this.visit,
      match: this.match,
      ...(firstFrameAt
        ? {
            load: Math.max(0, Math.round((firstFrameAt - this.startedAt) / 100) / 10),
          }
        : {}),
      ...this.first,
      orders: this.orders,
      secs: this.secs(now),
      end,
    };
  }
}
