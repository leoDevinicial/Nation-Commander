import { OUT, PLAY, hitTime, pings } from './radarScore.ts';

/**
 * Som da abertura (`docs/ABERTURA_RADAR.md`), todo sintetizado e sutil: um leito grave de sala de comando, o feixe que passa de um
 * ouvido ao outro, um toque para cada contato e uma nota quando o título se completa. Usa os instantes da partitura
 * (`radarScore`). Tem contexto próprio, e não o `AudioService`: aquele baixa todas as gravações do combate ao abrir.
 */

/** Pico de saída com o volume geral em 100% (o jogo parte de volumes menores; ver `DEFAULT_VOLUMES`). */
export const INTRO_LEVEL = 0.9;

/** Sala e ruído já calculados (dependem só da taxa de amostragem): prontos quando o som é liberado, sem conta no meio da abertura. */
let made: { rate: number; room: AudioBuffer; noise: AudioBuffer } | null = null;
function buffers(ctx: BaseAudioContext): { room: AudioBuffer; noise: AudioBuffer } {
  if (made?.rate !== ctx.sampleRate) made = { rate: ctx.sampleRate, room: room(ctx), noise: noiseBuffer(ctx) };
  return made;
}

/** Contexto aberto durante a espera, com a tela ainda preta: abrir o áudio leva alguns quadros. */
let early: AudioContext | null = null;
export function warmIntroSound(volume: number): void {
  if (early || volume <= 0 || typeof AudioContext === 'undefined') return;
  try {
    early = new AudioContext();
    buffers(early);
  } catch {
    early = null;
  }
}

/** Sala pequena e escura: a cauda perde os agudos enquanto apaga. */
function room(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 2.6);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      low += (Math.random() * 2 - 1 - low) * (0.5 * (1 - k) ** 2 + 0.03);
      d[i] = low * (1 - k) ** 2.4 * Math.min(1, i / 400);
    }
  }
  return buf;
}

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/**
 * Agenda a abertura em `ctx` a partir do segundo `from` dela (o som pode chegar com ela já andando). Devolve a função de encerrar: o
 * leito some e, com `chime`, o acorde final acompanha a passagem para o planeta do menu.
 */
export function playIntro(ctx: BaseAudioContext, dest: AudioNode, from: number, reduced = false): (chime: boolean) => void {
  // `Infinity` = a abertura já acabou: nada dela soa, só a nota final
  const zero = ctx.currentTime + 0.03 - Math.min(from, 1e4);
  const now = ctx.currentTime + 0.03;
  const dry = ctx.createGain();
  dry.connect(dest);
  const verb = ctx.createConvolver();
  verb.buffer = buffers(ctx).room;
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  verb.connect(wet).connect(dest);
  const noise = buffers(ctx).noise;
  const open: AudioScheduledSourceNode[] = [];
  /** Já agendados (início de cada um): os que ainda não soaram são cancelados se o jogador pular. */
  const ahead: { node: AudioScheduledSourceNode; at: number }[] = [];

  /** Uma parcial com ataque e queda; `send` = quanto vai para a sala. */
  const tone = (at: number, f: number, peak: number, attack: number, decay: number, pan = 0, send = 0.5, type: OscillatorType = 'sine', bend = 1) => {
    if (at < now - 0.05) return;
    const t = Math.max(now, at);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const p = ctx.createStereoPanner();
    o.type = type;
    o.frequency.setValueAtTime(f * bend, t);
    if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    p.pan.value = pan;
    o.connect(g).connect(p);
    p.connect(dry);
    const s = ctx.createGain();
    s.gain.value = send;
    p.connect(s).connect(verb);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
    ahead.push({ node: o, at: t });
  };

  /** Sopro filtrado que cruza o estéreo. */
  const air = (at: number, len: number, f0: number, f1: number, peak: number, panFrom: number, panTo: number) => {
    if (at + len * 0.5 < now) return;
    const t = Math.max(now, at);
    const n = ctx.createBufferSource();
    n.buffer = noise;
    n.loop = true;
    const b = ctx.createBiquadFilter();
    b.type = 'bandpass';
    b.Q.value = 0.9;
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(f1, t + len * 0.5);
    b.frequency.exponentialRampToValueAtTime(f0, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + len * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const p = ctx.createStereoPanner();
    p.pan.setValueAtTime(panFrom, t);
    p.pan.linearRampToValueAtTime(panTo, t + len);
    n.connect(b).connect(g).connect(p);
    p.connect(dry);
    const s = ctx.createGain();
    s.gain.value = 0.35;
    p.connect(s).connect(verb);
    n.start(t);
    n.stop(t + len + 0.05);
    ahead.push({ node: n, at: t });
  };

  // leito: ré grave com a quinta, batendo devagar, e o ar da sala
  const bed = ctx.createGain();
  bed.gain.setValueAtTime(0.02, now);
  bed.gain.exponentialRampToValueAtTime(1, now + (from < 0.5 ? 0.9 : 0.7));
  bed.connect(dry);
  const dark = ctx.createBiquadFilter();
  dark.type = 'lowpass';
  dark.frequency.setValueAtTime(140, now);
  dark.frequency.linearRampToValueAtTime(620, now + 5);
  dark.connect(bed);
  for (const [f, level, type] of [
    [36.71, 0.05, 'sine'],
    [73.42, 0.085, 'triangle'],
    [73.78, 0.07, 'triangle'],
    [110.1, 0.06, 'triangle'],
    [146.6, 0.05, 'sawtooth'],
    [220.4, 0.03, 'sawtooth'],
    [293.2, 0.018, 'sawtooth'],
  ] as const) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.value = level;
    o.connect(g).connect(dark);
    o.start(now);
    open.push(o);
  }
  const hall = ctx.createBufferSource();
  hall.buffer = noise;
  hall.loop = true;
  const hallTone = ctx.createBiquadFilter();
  hallTone.type = 'lowpass';
  hallTone.frequency.value = 520;
  const hallGain = ctx.createGain();
  hallGain.gain.value = 0.035;
  hall.connect(hallTone).connect(hallGain).connect(bed);
  hall.start(now);
  open.push(hall);

  // a mesa liga
  tone(zero + 0.08, 55, 0.2, 0.02, 1.3, 0, 0.3, 'sine', 1.5);
  if (!reduced) {
    // o feixe cruza o fundo da mesa, da esquerda para a direita, a cada volta
    for (let turn = 0; ; turn++) {
      const mid = hitTime(0, turn);
      if (mid > PLAY) break;
      air(zero + mid - 0.75, 1.5, 260, turn ? 900 : 1500, turn ? 0.055 : 0.12, -0.8, 0.8);
    }
    // contatos: avião mais agudo, navio mais grave; na segunda volta, mais baixo
    for (const p of pings(PLAY - 0.15)) {
      const f = p.air ? 1174.7 : 783.99;
      const v = (p.turn ? 0.042 : 0.075) * (0.7 + 0.5 * p.near);
      tone(zero + p.at, f, v, 0.004, 0.55, p.pan, 1.1);
      tone(zero + p.at, f * 2.003, v * 0.22, 0.003, 0.16, p.pan, 0.6);
      tone(zero + p.at + 0.19, f, v * 0.3, 0.004, 0.4, -p.pan * 0.6, 1.2);
    }
  }
  // o título se completa: acorde aberto de ré, sem terça
  const full = zero + (reduced ? 0.5 : hitTime(0.95) + 0.25);
  for (const [f, v] of [[73.42, 0.1], [146.8, 0.07], [220, 0.06], [293.7, 0.05], [440.5, 0.026]] as const) tone(full, f, v, 0.35, 2.9, 0, 0.8);

  return (chime) => {
    const t = ctx.currentTime;
    bed.gain.cancelScheduledValues(t);
    bed.gain.setTargetAtTime(0.0001, t, 0.32);
    for (const o of open) o.stop(t + 2);
    for (const a of ahead) if (a.at > t) a.node.stop();
    if (!chime) return;
    // o grave sai com a mesa; as notas de cima chegam uma a uma e o acorde se completa quando a esfera se fecha
    air(t, reduced ? 1.3 : OUT * 0.85, 220, 700, 0.05, 0, 0);
    const k = reduced ? 0.12 : 1;
    for (const [f, v, d] of [[73.42, 0.11, 0], [146.8, 0.08, 0.1], [293.7, 0.06, 0.75], [369.99, 0.04, 1.2], [587.3, 0.022, 1.65]] as const) tone(t + d * k + 0.03, f, v, 0.09, 2.2, 0, 0.9);
  };
}

/**
 * Dono do contexto de áudio da abertura. O navegador só deixa tocar sem gesto em sites que a pessoa já usa com som; nos outros, `blocked`
 * vira verdadeiro e o som entra no primeiro toque, no ponto em que a abertura estiver.
 */
export class IntroSound {
  private ctx: AudioContext | null = null;
  private stop: ((chime: boolean) => void) | null = null;
  private ended = false;

  constructor(
    private readonly volume: number,
    private readonly clock: () => number,
    private readonly reduced: boolean,
    private readonly onChange: (blocked: boolean) => void,
  ) {
    if (volume <= 0 || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = early ?? new AudioContext();
      early = null;
    } catch {
      return;
    }
    buffers(this.ctx);
    this.ctx.addEventListener('statechange', this.begin);
    this.begin();
  }

  /** Há som para tocar, mas o navegador espera um gesto. */
  get blocked(): boolean {
    return !!this.ctx && !this.ended && this.ctx.state !== 'running';
  }

  /** Chamar de dentro de um gesto (toque, clique, tecla). */
  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  private readonly begin = (): void => {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.stop) {
      const out = ctx.createGain();
      out.gain.value = this.volume * INTRO_LEVEL;
      // segurança: somas de toques nunca estouram
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -6;
      limit.ratio.value = 12;
      out.connect(limit).connect(ctx.destination);
      this.stop = playIntro(ctx, out, this.ended ? Infinity : this.clock(), this.reduced);
      // liberado só pelo toque de pular: fica a nota final
      if (this.ended) this.stop(true);
    }
    this.onChange(this.blocked);
  };

  /** Fim da abertura: a nota final toca por cima do fade e o contexto se fecha sozinho. */
  end(): void {
    if (this.ended) return;
    this.ended = true;
    this.stop?.(true);
    const ctx = this.ctx;
    if (ctx) window.setTimeout(() => void ctx.close().catch(() => undefined), OUT * 1000 + 2600);
  }

  /** Desmontada no meio: cala na hora. */
  dispose(): void {
    if (this.ended) return;
    this.ended = true;
    void this.ctx?.close().catch(() => undefined);
  }
}
