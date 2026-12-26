import { GAME_VERSION } from '../../shared/version.ts';
import type { DropNote } from '../Room.ts';
import type { ClientDiagRecord } from '../supabase.ts';

/**
 * Quedas e voltas gravadas no instante em que acontecem (26/12), na tabela `client_diagnostics` (tipo `perf`, `ev` `cut`
 * ou `back`), sem migração. Antes só havia o relato do navegador, que chega na volta, e o relatório da partida, que só
 * existe se ela termina: quem caía e desistia do jogo não deixava rastro.
 */
export class DropNotes {
  private readonly pending = new Set<Promise<unknown>>();
  constructor(private readonly save: (rec: ClientDiagRecord) => Promise<boolean>) {}

  push(n: DropNote): void {
    const guest = n.userId.startsWith('guest:');
    const job: Promise<unknown> = this.save({
      user_id: guest ? null : n.userId,
      guest,
      display_name: n.name,
      room_code: n.room,
      in_match: n.inMatch,
      kind: 'perf',
      detail: JSON.stringify(n.detail),
      device: null,
      game_version: GAME_VERSION,
    })
      // o registro é só para o painel: falhar nunca atrapalha a partida
      .catch(() => false)
      .finally(() => this.pending.delete(job));
    this.pending.add(job);
  }

  /** Espera o que ainda está a caminho (desligamento do servidor). */
  async drain(): Promise<void> {
    await Promise.all(this.pending);
  }
}
