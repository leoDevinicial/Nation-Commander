import * as THREE from 'three';

/**
 * Terreno comum dos lotes (31/12, `docs/OTIMIZACAO_31_12.md`). Cada lote (as rodas de todos os tanques, os capacetes de todas as
 * tropas) tinha o próprio buffer de matrizes, e uma partida longa mandava uns 250 pedacinhos à placa em todo quadro. No celular
 * cada um custa caro: a placa ainda está desenhando o quadro anterior com aquele buffer, e o driver precisa esperar ou fazer uma
 * cópia escondida dele. Aqui os lotes moram lado a lado em poucas páginas; a página que mudou vai inteira, num envio só, para uma
 * memória nova (`replaceWhole`), sem esperar ninguém.
 *
 * Nada muda na imagem: são as mesmas matrizes, na mesma ordem, lidas pelo mesmo programa. Só o endereço delas é outro.
 */

/** Registros da primeira página; cada página nova tem o dobro, até `PAGE_MAX`: partida no começo manda pouco, a longa manda poucas vezes. */
const PAGE = 1024;
const PAGE_MAX = 4096;

/** Até onde cada página está ocupada: o que passa disso não precisa ir à placa. */
const filled = new WeakMap<ArrayBufferView, () => number>();

class Page {
  readonly data: THREE.InstancedInterleavedBuffer;
  private top = 0;
  /** Vagas devolvidas, por tamanho (sempre potência de dois). */
  private readonly free = new Map<number, number[]>();

  constructor(
    readonly stride: number,
    readonly size: number,
  ) {
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(size * stride), stride).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
    filled.set(this.data.array as Float32Array, () => this.top * stride);
  }

  /** Começo de uma vaga de `cap` registros, ou -1. */
  take(cap: number): number {
    const same = this.free.get(cap)?.pop();
    if (same !== undefined) return same;
    if (this.top + cap <= this.size) {
      this.top += cap;
      return this.top - cap;
    }
    // divide uma vaga maior: metade serve, as outras voltam para a lista
    for (let big = cap * 2; big <= this.size; big *= 2) {
      const at = this.free.get(big)?.pop();
      if (at === undefined) continue;
      for (let half = big / 2; half >= cap; half /= 2) this.give(at + half, half);
      return at;
    }
    return -1;
  }

  give(at: number, cap: number): void {
    const list = this.free.get(cap);
    if (list) list.push(at);
    else this.free.set(cap, [at]);
  }
}

/** Vaga de um lote: `view` é o trecho dele, começando em zero. */
export class Slot {
  readonly view: Float32Array;

  constructor(
    readonly page: Page,
    readonly at: number,
    readonly cap: number,
  ) {
    const s = page.stride;
    this.view = (page.data.array as Float32Array).subarray(at * s, (at + cap) * s);
  }

  /** Atributo novo apontando para a vaga (a cada troca de vaga, outro objeto: é por ele que o three.js percebe a troca). */
  attribute(itemSize: number, offset = 0): THREE.InterleavedBufferAttribute {
    return new THREE.InterleavedBufferAttribute(this.page.data, itemSize, this.at * this.page.stride + offset);
  }

  /** Alguma coisa mudou: a página vai no próximo desenho. */
  touch(): void {
    this.page.data.needsUpdate = true;
  }
}

export class InstanceArena {
  private readonly pages: Page[] = [];

  /** Vaga para pelo menos `need` registros de `stride` números. */
  take(stride: number, need: number): Slot {
    const cap = THREE.MathUtils.ceilPowerOfTwo(Math.max(1, need));
    let size = PAGE;
    for (const p of this.pages) {
      if (p.stride !== stride) continue;
      size = Math.min(PAGE_MAX, p.size * 2);
      const at = p.take(cap);
      if (at >= 0) return new Slot(p, at, cap);
    }
    const p = new Page(stride, Math.max(size, cap));
    this.pages.push(p);
    return new Slot(p, p.take(cap), cap);
  }

  give(s: Slot): void {
    s.page.give(s.at, s.cap);
  }

  /** Vaga maior com o começo da antiga (`used` registros) já copiado; a antiga volta para a lista. */
  grow(s: Slot, need: number, used: number): Slot {
    const next = this.take(s.page.stride, Math.max(need, s.cap * 2));
    next.view.set(s.view.subarray(0, used * s.page.stride));
    next.touch();
    this.give(s);
    return next;
  }

  /** Páginas e memória (diagnóstico). */
  get size(): { pages: number; bytes: number } {
    return { pages: this.pages.length, bytes: this.pages.reduce((n, p) => n + (p.data.array as Float32Array).byteLength, 0) };
  }
}

/** Malha instanciada que lê as matrizes da vaga `s`. */
export function pointAt(mesh: THREE.InstancedMesh, s: Slot): void {
  // o three.js aceita atributo intercalado aqui (`setupVertexAttributes`); só o tipo não diz
  mesh.instanceMatrix = s.attribute(16) as unknown as THREE.InstancedBufferAttribute;
  // as da classe contam do começo do buffer, que aqui é de todos
  mesh.setMatrixAt = (i, m) => {
    m.toArray(s.view, i * 16);
    return mesh;
  };
  mesh.getMatrixAt = (i, m) => m.fromArray(s.view, i * 16);
}

/** Tira a malha do terreno antes de devolvê-la: o three.js apagaria a página inteira, que é de todos. */
export function letGo(mesh: THREE.InstancedMesh): void {
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16), 16);
}

/**
 * Malha de tamanho fixo que muda todo quadro e se desenha sozinha (tem cor por instância, então não entra no `SolidBatch`): as
 * matrizes dela passam a morar no terreno. Quem a move segue usando `setMatrixAt` e `needsUpdate` como antes.
 */
export function moveIn(mesh: THREE.InstancedMesh, arena: InstanceArena): void {
  const own = mesh.instanceMatrix.array as Float32Array;
  const s = arena.take(16, own.length / 16);
  s.view.set(own);
  s.touch();
  pointAt(mesh, s);
  const dispose = mesh.dispose.bind(mesh);
  mesh.dispose = () => {
    letGo(mesh);
    arena.give(s);
    return dispose();
  };
}

/**
 * Buffer de vértices reescrito por inteiro: o three.js escreve por cima do que a placa pode estar usando. Trocar a memória dele
 * (`bufferData` do mesmo tamanho) dá o mesmo resultado sem espera. Trecho parcial segue como era: o resto precisa ficar.
 */
export function replaceWhole(gl: WebGL2RenderingContext & { ncWhole?: boolean }): void {
  if (gl.ncWhole) return;
  gl.ncWhole = true;
  const part = gl.bufferSubData.bind(gl) as (target: number, at: number, data: ArrayBufferView, from?: number, n?: number) => void;
  // o three.js só escreve do zero, sem trecho, quando manda o vetor inteiro, e confere que o tamanho é o da criação
  (gl as { bufferSubData: unknown }).bufferSubData = (target: number, at: number, data: ArrayBufferView, from?: number, n?: number) => {
    if (target === gl.ARRAY_BUFFER && at === 0 && from === undefined) {
      const used = filled.get(data)?.();
      gl.bufferData(target, used === undefined ? data : (data as Float32Array).subarray(0, used), gl.DYNAMIC_DRAW);
    } else if (from === undefined) part(target, at, data);
    else part(target, at, data, from, n);
  };
}
