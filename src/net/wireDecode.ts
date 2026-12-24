import type { ServerMessage } from '../../shared/protocol.ts';
import { decodeSnapshotFrame, isWireFrame } from '../../shared/net/wire.ts';

/**
 * Leitura das mensagens do servidor (21/11): texto JSON, texto comprimido pelo servidor (`inflate` no hello) ou quadro
 * binário de snapshot (`shared/net/wire.ts`, comprimido ou não). A mesma função roda no Web Worker
 * (`wire.worker.ts`) e, sem ele, na própria página.
 */
export async function decodeData(data: string | ArrayBuffer, inflate: boolean): Promise<ServerMessage> {
  if (typeof data === 'string') return JSON.parse(data) as ServerMessage;
  const bytes = inflate ? await inflateRaw(data) : new Uint8Array(data);
  if (isWireFrame(bytes)) return decodeSnapshotFrame<ServerMessage>(bytes);
  return JSON.parse(new TextDecoder().decode(bytes)) as ServerMessage;
}

/** Descomprime uma mensagem do servidor (deflate-raw, ver `Connection.sendRaw` e `sendBinary`). */
async function inflateRaw(buf: ArrayBuffer): Promise<Uint8Array> {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export interface WireDecoder {
  decode(data: string | ArrayBuffer, inflate: boolean): Promise<ServerMessage>;
  /** Onde a leitura roda (painel de conexão). */
  readonly where: 'worker' | 'página';
}

/** Sem resposta do worker por este tempo (ms), mais a folga: ele parou. */
const STUCK_MS = 4000;
const STUCK_GRACE_MS = 600;

const inline: WireDecoder = { decode: decodeData, where: 'página' };

/**
 * Leitura num Web Worker: descomprimir, ler o JSON e montar as tropas do bloco binário saem da thread que desenha o
 * jogo (no celular fraco, tudo isso disputava com o 3D 10 vezes por segundo). Se o worker falhar, volta para a página
 * sem perder mensagem (cada uma guarda o dado até a resposta).
 */
export class WorkerDecoder implements WireDecoder {
  private seq = 0;
  private readonly pending = new Map<
    number,
    { data: string | ArrayBuffer; inflate: boolean; resolve: (m: ServerMessage) => void; reject: (e: unknown) => void }
  >();
  private broken = false;
  private watch: ReturnType<typeof setTimeout> | null = null;
  where: 'worker' | 'página' = 'worker';

  constructor(private readonly worker: Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>) {
    worker.onmessage = (e: MessageEvent<{ id: number; msg?: ServerMessage; error?: string }>) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      this.pending.delete(e.data.id);
      if (e.data.error !== undefined) p.reject(new Error(e.data.error));
      else p.resolve(e.data.msg!);
    };
    worker.onerror = () => this.fail();
  }

  /**
   * Worker que parou calado (24/12): o celular mata o worker sem avisar, as mensagens ficavam na fila para sempre e o
   * jogo congelava com a conexão aberta. A mais antiga sem resposta por `STUCK_MS` (e mais uma folga, para a página que
   * travou ler o que já chegou): passa a ler na página.
   */
  private arm(): void {
    if (this.watch || this.broken || !this.pending.size) return;
    const oldest = this.pending.keys().next().value!;
    const answered = () => {
      this.watch = null;
      if (this.pending.has(oldest)) return false;
      this.arm();
      return true;
    };
    this.watch = setTimeout(() => {
      if (answered()) return;
      this.watch = setTimeout(() => {
        if (!answered()) this.fail();
      }, STUCK_GRACE_MS);
    }, STUCK_MS);
  }

  private fail(): void {
    if (this.broken) return;
    this.broken = true;
    if (this.watch) clearTimeout(this.watch);
    this.watch = null;
    this.where = 'página';
    this.worker.terminate();
    for (const [id, p] of this.pending) {
      this.pending.delete(id);
      decodeData(p.data, p.inflate).then(p.resolve, p.reject);
    }
  }

  decode(data: string | ArrayBuffer, inflate: boolean): Promise<ServerMessage> {
    if (this.broken) return decodeData(data, inflate);
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      this.pending.set(id, { data, inflate, resolve, reject });
      try {
        // cópia (não transferência): o dado fica aqui para o caso de o worker falhar
        this.worker.postMessage({ id, data, inflate });
        this.arm();
      } catch {
        this.fail();
      }
    });
  }
}

/** Worker quando o navegador tem; senão, na página (testes, navegadores antigos). */
export function createWireDecoder(): WireDecoder {
  if (typeof Worker === 'undefined' || typeof window === 'undefined') return inline;
  try {
    return new WorkerDecoder(new Worker(new URL('./wire.worker.ts', import.meta.url), { type: 'module' }));
  } catch {
    return inline;
  }
}
