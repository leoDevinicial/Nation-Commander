import { parseClientMessage } from '../messages.ts';
import type { ClientDiagRecord } from '../supabase.ts';

/**
 * Último aviso da página que fecha (KAP, 24/12): `POST /diag`, mandado pelo `sendBeacon` do navegador. Cobre o que a
 * conexão do jogo não cobre: a partida contra a IA roda no aparelho, sem conexão, e quem fecha a aba no meio não deixava
 * rastro.
 *
 * KAC: quem manda não está identificado, então nunca vira ação nenhuma e grava como convidado, sem conta. Só passa o que
 * a mensagem `client_diag` já aceitaria de qualquer convidado, com teto por IP e geral; o IP não é guardado.
 */
export const BEACON_POLICY = {
  maxBytes: 24_000,
  maxItems: 6,
  perIp: 6,
  total: 120,
  windowMs: 60_000,
};

export class BeaconGate {
  private windowAt = 0;
  private total = 0;
  private readonly byIp = new Map<string, number>();
  constructor(private readonly now: () => number = Date.now) {}

  allow(ip: string): boolean {
    const now = this.now();
    if (now - this.windowAt >= BEACON_POLICY.windowMs) {
      this.windowAt = now;
      this.total = 0;
      this.byIp.clear();
    }
    const n = this.byIp.get(ip) ?? 0;
    if (n >= BEACON_POLICY.perIp || this.total >= BEACON_POLICY.total) return false;
    this.byIp.set(ip, n + 1);
    this.total++;
    return true;
  }
}

/** Registros válidos do corpo recebido (vazio: nada aproveitável). */
export function parseBeacon(body: string, gameVersion: string): ClientDiagRecord[] {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return [];
  }
  const items = raw && typeof raw === 'object' ? (raw as { items?: unknown }).items : null;
  if (!Array.isArray(items)) return [];
  const out: ClientDiagRecord[] = [];
  for (const it of items.slice(0, BEACON_POLICY.maxItems)) {
    const msg = parseClientMessage(JSON.stringify(it));
    if (msg?.t !== 'client_diag') continue;
    out.push({
      user_id: null,
      guest: true,
      display_name: 'página fechada',
      room_code: null,
      in_match: msg.inMatch === true,
      kind: msg.kind,
      detail: msg.detail ?? null,
      device: msg.device ?? null,
      game_version: gameVersion,
    });
  }
  return out;
}
