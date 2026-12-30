/**
 * Leitura calma da placa de vídeo (Mobile Update, 28/12). O three.js lê pixels de volta (medida da luz da cena, miniaturas) perguntando
 * "já terminou?" a cada 4 ms por leitura, e cada pergunta empurra a fila de comandos; na entrada são dezenas de leituras ao mesmo tempo.
 * No painel, essa espera ocupou 23 s de uma partida de 149 s num celular com a placa cheia. Aqui a pergunta espera dois quadros, sai no
 * máximo uma vez por quadro e nunca empurra a fila (o three.js já a empurrou ao pedir a leitura). O resultado é o mesmo.
 */
type SyncGl = Pick<WebGL2RenderingContext, 'clientWaitSync' | 'getSyncParameter' | 'SYNC_STATUS' | 'SIGNALED' | 'CONDITION_SATISFIED' | 'TIMEOUT_EXPIRED' | 'WAIT_FAILED' | 'isContextLost'>;

/** Quadros antes da primeira pergunta, e o tempo que vale por eles quando a cena está parada. */
const FRAMES = 2;
const IDLE_MS = 60;

export class CalmReads {
  private frameNo = 0;
  private readonly seen = new WeakMap<WebGLSync, { frame: number; at: number }>();
  private readonly original: SyncGl['clientWaitSync'];

  constructor(
    private readonly gl: SyncGl,
    private readonly clock: () => number = () => performance.now(),
  ) {
    this.original = gl.clientWaitSync;
    gl.clientWaitSync = (sync) => this.ask(sync);
  }

  /** Uma vez por quadro. */
  frame(): void {
    this.frameNo++;
  }

  private ask(sync: WebGLSync): number {
    const { gl } = this;
    if (gl.isContextLost()) return gl.WAIT_FAILED;
    const now = this.clock();
    const s = this.seen.get(sync);
    if (!s) {
      this.seen.set(sync, { frame: this.frameNo + FRAMES, at: now + IDLE_MS });
      return gl.TIMEOUT_EXPIRED;
    }
    if (this.frameNo < s.frame && now < s.at) return gl.TIMEOUT_EXPIRED;
    const status = gl.getSyncParameter(sync, gl.SYNC_STATUS) as number | null;
    if (status === gl.SIGNALED) return gl.CONDITION_SATISFIED;
    // pedido de antes de o contexto cair (30/12): não existe mais e nunca ficaria pronto
    if (status === null) return gl.WAIT_FAILED;
    s.frame = this.frameNo + 1;
    s.at = now + IDLE_MS;
    return gl.TIMEOUT_EXPIRED;
  }

  dispose(): void {
    this.gl.clientWaitSync = this.original;
  }
}
