/**
 * Diferença entre dois valores JSON (27/12, `docs/knps/KNPS_COLUNAS_E_DIFERENCAS.md`). O estado do país (~28 KB por segundo) e o do comércio
 * iam inteiros porque dois ou três números mudavam; agora vai só o que mudou, em qualquer profundidade.
 *
 * `s` campos com valor novo, `n` campos que mudaram por dentro, `r` campos que sumiram. Lista do mesmo tamanho é
 * comparada item a item (o campo é o índice); de outro tamanho, vai inteira.
 */
export interface JsonPatch {
  s?: Record<string, unknown>;
  n?: Record<string, JsonPatch>;
  r?: string[];
}

type Rec = Record<string, unknown>;
const isObj = (v: unknown): v is Rec => typeof v === 'object' && v !== null;
/** Campo que mudaria o protótipo do objeto: nunca entra por diferença. */
const unsafe = (k: string) => k === '__proto__';

/** Dá para descrever `b` como mudança de `a`? (dois objetos, ou duas listas do mesmo tamanho) */
const comparable = (a: unknown, b: unknown): boolean =>
  isObj(a) && isObj(b) && Array.isArray(a) === Array.isArray(b) && (!Array.isArray(a) || a.length === (b as unknown as unknown[]).length);

/**
 * O que muda de `a` para `b`: null se são iguais, undefined se não dá para descrever (mande inteiro). Os dois já devem ter passado pelo
 * JSON (sem `undefined` nem `NaN`), porque é assim que o navegador os tem.
 */
export function diffJson(a: unknown, b: unknown): JsonPatch | null | undefined {
  if (!comparable(a, b)) return a === b ? null : undefined;
  const out: JsonPatch = {};
  let any = false;
  for (const [k, v] of Object.entries(b as Rec)) {
    const old = Object.hasOwn(a as Rec, k) ? (a as Rec)[k] : undefined;
    if (old === v) continue;
    const d = diffJson(old, v);
    if (d === null) continue;
    if (d) (out.n ??= {})[k] = d;
    else (out.s ??= {})[k] = v;
    any = true;
  }
  for (const k of Object.keys(a as Rec))
    if (!Object.hasOwn(b as Rec, k)) {
      (out.r ??= []).push(k);
      any = true;
    }
  return any ? out : null;
}

/** Aplica a diferença sem mexer no original; o que não mudou continua sendo o mesmo objeto. */
export function applyJson<T>(a: T, p: JsonPatch): T {
  const out = (Array.isArray(a) ? a.slice() : { ...a }) as Rec;
  for (const k of p.r ?? []) delete out[k];
  for (const [k, v] of Object.entries(p.s ?? {})) if (!unsafe(k)) out[k] = v;
  for (const [k, d] of Object.entries(p.n ?? {})) if (!unsafe(k)) out[k] = applyJson(out[k], d);
  return out as T;
}

/** A cada tantas mensagens vai uma inteira: se uma se perder na leitura, o navegador se acerta sozinho. */
export const NATIONAL_FULL_EVERY = 30;

/** Estado do país como diferença da mensagem anterior desta conexão; `i` numera as mensagens. */
export interface NationalDelta {
  t: 'national';
  i: number;
  p?: JsonPatch;
}

/** Servidor: um por conexão. */
export class NationalEncoder {
  private base: unknown = null;
  private i = 0;

  /** Texto a mandar: a mensagem inteira (com `i`) ou só a diferença. */
  encode(msg: object): string {
    const i = this.i++;
    // cópia de verdade: a mensagem aponta para objetos vivos da partida
    const json = JSON.stringify(msg);
    const next = JSON.parse(json) as Rec;
    const p = this.base && i % NATIONAL_FULL_EVERY ? diffJson(this.base, next) : undefined;
    this.base = next;
    if (p === undefined) return JSON.stringify({ ...next, i });
    return JSON.stringify({ t: 'national', i, p: p ?? {} } satisfies NationalDelta);
  }
}

/** Navegador: remonta a mensagem inteira; null quando falta a anterior (a próxima inteira resolve). */
export class NationalDecoder {
  private base: Rec | null = null;
  private i = -1;

  reset(): void {
    this.base = null;
    this.i = -1;
  }

  apply<T extends object>(msg: T): T | null {
    const { i, p, ...full } = msg as Rec & { i?: number; p?: JsonPatch };
    // servidor antigo: sempre inteira e sem número
    if (i === undefined) return msg;
    if (!p) this.base = full;
    else if (!this.base || i !== this.i + 1) {
      this.base = null;
      return null;
    } else this.base = applyJson(this.base, p);
    this.i = i;
    return this.base as T;
  }
}
