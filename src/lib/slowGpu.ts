/**
 * Aviso de jogo lento na placa integrada (19/12, 2.5.1).
 *
 * Em notebooks com duas placas, o Windows costuma deixar o navegador na integrada, e o jogo roda a 25–40 FPS num
 * computador que daria 165 na dedicada. O aviso antigo (06/12) passava 4 s no registro de eventos e quase ninguém via.
 * Agora o cartão só aparece quando há sinal claro: placa integrada (ou sem aceleração) **e** partida lenta de verdade
 * (média abaixo de `SLOW_FPS` num bloco de `WINDOW_MS`, depois do aquecimento). Quem fecha não vê de novo na sessão;
 * "Não mostrar de novo" vale para o aparelho.
 */
import type { GpuKind } from './gpuInfo.ts';

/** Abaixo disso, na média do bloco, a partida conta como lenta. */
export const SLOW_FPS = 40;
/** Os primeiros segundos não contam: shaders compilando, mapa montando. */
export const WARMUP_MS = 15_000;
/** Tamanho do bloco medido. */
export const WINDOW_MS = 20_000;

const KEY = 'nc.slowGpu.never';

/** Só a placa integrada e o desenho por software têm o conselho de trocar de placa. */
export function slowGpuApplies(kind: GpuKind): boolean {
  return kind === 'integrated' || kind === 'software';
}

/**
 * Observa os quadros da partida e diz, uma vez, quando ela está lenta. Quadro acima de 1 s não conta (aba em segundo
 * plano, computador suspenso). Bloco rápido recomeça a contagem.
 */
export class SlowGpuWatch {
  private elapsed = 0;
  private sum = 0;
  private frames = 0;
  private fired = false;

  /** Um quadro de `ms`; devolve true no quadro em que a partida passa a contar como lenta (só uma vez). */
  add(ms: number): boolean {
    if (this.fired || !(ms > 0) || ms > 1000) return false;
    this.elapsed += ms;
    if (this.elapsed < WARMUP_MS) return false;
    this.sum += ms;
    this.frames++;
    if (this.sum < WINDOW_MS) return false;
    const fps = (this.frames * 1000) / this.sum;
    this.sum = 0;
    this.frames = 0;
    if (fps >= SLOW_FPS) return false;
    this.fired = true;
    return true;
  }
}

/** Abaixo disso a partida não é só lenta: a página não dá conta do que recebe (22/12). */
export const VERY_SLOW_FPS = 12;
/** Blocos seguidos nesse estado para agir (~40 s): um combate pesado isolado não troca a qualidade de ninguém. */
export const VERY_SLOW_BLOCKS = 2;

/** Diz, uma vez, que a partida roda a pouquíssimos quadros por segundo de forma sustentada. */
export class VerySlowWatch {
  private elapsed = 0;
  private sum = 0;
  private frames = 0;
  private bad = 0;
  private fired = false;

  add(ms: number): boolean {
    if (this.fired || !(ms > 0) || ms > 1000) return false;
    this.elapsed += ms;
    if (this.elapsed < WARMUP_MS) return false;
    this.sum += ms;
    this.frames++;
    if (this.sum < WINDOW_MS) return false;
    this.bad = (this.frames * 1000) / this.sum < VERY_SLOW_FPS ? this.bad + 1 : 0;
    this.sum = 0;
    this.frames = 0;
    return (this.fired = this.bad >= VERY_SLOW_BLOCKS);
  }
}

export function slowGpuMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function muteSlowGpu(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // sem armazenamento: vale só nesta visita
  }
}
