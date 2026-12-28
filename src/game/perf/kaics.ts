/**
 * KAICS (Kaiser Adaptive Integration & Compatibility System), parte que roda no jogo.
 *
 * O KGPS nunca mexe direto no renderizador: ele pede ao KAICS para mudar um "botão" (knob) que o
 * jogo declarou. O KAICS:
 * - descobre o que o aparelho e o navegador oferecem (capacidades);
 * - só aceita botões cujo estado atual pode ser lido e bate com o declarado;
 * - aplica cada mudança como uma transação: aplica, lê de volta e, se não bater, desfaz;
 * - bloqueia mudanças quando o momento não é seguro (contexto gráfico perdido, teatro oculto,
 *   aba em segundo plano, câmera de entrada da batalha);
 * - desliga tudo e devolve a qualidade escolhida pelo jogador quando pedido (kill switch).
 *
 * O jogo continua dono das regras e do laço de renderização; o KAICS só arbitra o acesso aos
 * parâmetros gráficos que o jogo expôs.
 *
 * v2 (KAICS Adaptables+, ver docs/KAICS_ADAPTABLES_PLUS.md):
 * - níveis de emergência abaixo do piso normal, liberados só na descida rápida do KGPS;
 * - auditoria: um botão mudado por fora do KAICS vira incidente e o novo nível é adotado;
 * - portões de carregamento e de compilação de shaders;
 * - classe do aparelho (celular, PC, renderização por software) derivada das capacidades;
 * - bloqueio por evidência (Onda 2, R-SHD-03): um recurso com defeito visual comprovado numa
 *   família de GPU fica num nível fixo, com motivo e data — nunca por suposição.
 */
import type { Bottleneck } from './stats.ts';
import { classifyDevice, type DeviceClass, type Observed } from './device.ts';

export interface KnobSpec {
  id: string;
  label: string;
  /** Descrição de cada nível, do mais barato (0) ao mais caro. */
  levels: readonly string[];
  /** Nível da qualidade escolhida pelo jogador (o KGPS nunca passa disso). */
  baseline: number;
  /**
   * Nível de partida e de descanso (≤ `baseline`; ausente = `baseline`). Os níveis acima dele são um extra que o KGPS só alcança subindo com
   * folga e só mantém se o ritmo dos quadros não cair; com a qualidade adaptativa desligada, o botão fica aqui.
   */
  rest?: number;
  /** Nível mais baixo que o KGPS pode usar no ajuste normal (piso de qualidade). */
  floor: number;
  /**
   * Piso da descida rápida (≤ `floor`): níveis entre ele e o piso normal só são usados quando o jogo
   * está muito abaixo da meta. Ausente = sem níveis de emergência.
   */
  emergencyFloor?: number;
  /**
   * Piso do colapso (≤ piso de emergência): só na descida rápida que começa abaixo de ~15 quadros por segundo
   * (`KGPS_CONFIG.collapseMs`), em qualquer aparelho. Ausente = o piso de emergência.
   */
  collapseFloor?: number;
  /** Gargalos que reduzir este botão alivia. */
  helps: readonly Exclude<Bottleneck, 'unknown'>[];
  /** Custo visual (1 = imperceptível … 5 = muito visível) de descer do nível `from` para `from - 1`. */
  stepCost: (from: number) => number;
  apply: (level: number) => void;
  /** Nível realmente em vigor, lido do renderizador (-1 se não corresponder a nenhum nível). */
  read: () => number;
  /** Ligar/desligar recursos do adaptador (chamados no máximo uma vez cada). */
  attach?: () => void;
  detach?: () => void;
}

/** Nível mais baixo que o botão pode ter em qualquer situação. */
export const restLevel = (s: Pick<KnobSpec, 'rest' | 'baseline'>): number => s.rest ?? s.baseline;
export const lowestLevel = (s: Pick<KnobSpec, 'floor' | 'emergencyFloor' | 'collapseFloor'>): number => s.collapseFloor ?? s.emergencyFloor ?? s.floor;

/** `blocked`: fixado por evidência de incompatibilidade com a GPU (ver `INCOMPATIBILITIES`). */
export type KnobStatus = 'ok' | 'quarantined' | 'faulted' | 'blocked';

/**
 * Incompatibilidade comprovada (R-SHD-03): numa GPU cujo nome casa com `gpu`, o botão `knob` fica
 * fixo em `level` (abaixo do preset), fora do controle automático. Só entra aqui com evidência de
 * campo (print + relatório), registrada em `reason` e `since`. Nunca por suposição.
 */
export interface Incompatibility {
  knob: string;
  gpu: RegExp;
  level: number;
  reason: string;
  /** Data da evidência (AAAA-MM-DD). */
  since: string;
}

/**
 * Lista explícita de incompatibilidades comprovadas. Vazia: o único artefato investigado (E3, as
 * manchas azuis no território) era um defeito do jogo em qualquer aparelho e foi corrigido.
 */
export const INCOMPATIBILITIES: readonly Incompatibility[] = [];

export interface KnobEntry {
  spec: KnobSpec;
  status: KnobStatus;
  reason?: string;
  /** Último nível confirmado pelo KAICS (a auditoria compara com o lido). */
  last: number;
  attached?: boolean;
}

export interface Capabilities {
  webgl2: boolean;
  maxTextureSize: number;
  /** Extensão de temporização de GPU (raramente disponível no navegador). */
  gpuTimer: boolean;
  gpu: string | null;
  devicePixelRatio: number;
  cores: number | null;
  memoryGb: number | null;
  touch: boolean;
  /** Lado curto da tela em px CSS (para separar celular de tablet grande/PC com toque). */
  shortSide?: number;
}

export type Condition = 'contextLost' | 'suspended' | 'hidden' | 'intro' | 'loading' | 'compiling';

const CONDITION_TEXT: Record<Condition, string> = {
  contextLost: 'contexto gráfico perdido',
  suspended: 'cena oculta (globo ou outra cena aberta)',
  hidden: 'jogo em segundo plano',
  intro: 'câmera de entrada em andamento',
  loading: 'cena carregando',
  compiling: 'preparando shaders de modelos novos',
};

/** Mudança de nível feita por fora do KAICS, detectada na auditoria. */
export interface ExternalChange {
  id: string;
  from: number;
  to: number;
}

export type SetResult = { ok: true } | { ok: false; reason: string };

export type Verdict = { mode: 'adaptive' | 'observe' | 'blocked'; reasons: string[] };

export class Kaics {
  readonly knobs = new Map<string, KnobEntry>();
  private readonly conditions = new Set<Condition>();
  private userEnabled: boolean;
  /** Incidentes de integração (leitura que não bate, restauração que falhou). */
  readonly incidents: string[] = [];
  /** Classe do aparelho (celular, PC ou renderização por software), com a fonte da conclusão. */
  readonly device: Observed<DeviceClass>;

  constructor(
    readonly capabilities: Capabilities,
    adaptive: boolean,
    private readonly incompatible: readonly Incompatibility[] = INCOMPATIBILITIES,
  ) {
    this.userEnabled = adaptive;
    this.device = classifyDevice(capabilities);
  }

  /** Aceita um botão só se a declaração for coerente e o estado lido bater com o nível base. */
  register(spec: KnobSpec): boolean {
    // nada a adaptar (ex.: sombra já no tamanho mínimo): fica de fora, sem ser incidente
    const lowest = lowestLevel(spec);
    if (spec.levels.length < 2 || lowest === spec.baseline) return false;
    let problem: string | null = null;
    if (!(spec.floor >= 0 && spec.floor <= restLevel(spec) && restLevel(spec) <= spec.baseline && spec.baseline < spec.levels.length)) problem = 'piso/nível base fora dos limites';
    else if (!(lowest >= 0 && lowest <= (spec.emergencyFloor ?? spec.floor) && (spec.emergencyFloor ?? spec.floor) <= spec.floor)) problem = 'piso de emergência acima do piso normal';
    else {
      let current: number;
      try {
        current = spec.read();
      } catch {
        current = -1;
      }
      if (current !== restLevel(spec)) problem = `estado lido (${current}) diferente do declarado (${restLevel(spec)})`;
    }
    this.knobs.set(spec.id, problem ? { spec, status: 'quarantined', reason: problem, last: -1 } : { spec, status: 'ok', last: restLevel(spec) });
    if (problem) {
      this.incidents.push(`${spec.label}: em quarentena (${problem})`);
      return false;
    }
    const entry = this.knobs.get(spec.id)!;
    try {
      spec.attach?.();
      entry.attached = true;
    } catch {
      entry.status = 'quarantined';
      entry.reason = 'falha ao ligar o adaptador';
      this.incidents.push(`${spec.label}: em quarentena (falha ao ligar o adaptador)`);
      return false;
    }
    return this.applyIncompatibility(entry);
  }

  /** Bloqueio por evidência: fixa o botão no nível seguro para esta GPU (R-SHD-03). */
  private applyIncompatibility(entry: KnobEntry): boolean {
    const gpu = this.capabilities.gpu;
    const rule = gpu ? this.incompatible.find((r) => r.knob === entry.spec.id && r.gpu.test(gpu)) : undefined;
    if (!rule) return true;
    const level = Math.max(0, Math.min(entry.spec.baseline, rule.level));
    try {
      entry.spec.apply(level);
    } catch {
      // verificado pela leitura abaixo
    }
    entry.status = 'blocked';
    entry.reason = `${rule.reason} (evidência de ${rule.since})`;
    entry.last = this.level(entry.spec.id);
    this.incidents.push(`${entry.spec.label}: bloqueado nesta GPU por evidência — ${rule.reason} (desde ${rule.since}); fica em "${entry.spec.levels[level] ?? level}"`);
    return false;
  }

  /** Nível mais baixo permitido agora para o botão (o de emergência só na descida rápida). */
  minLevel(id: string, emergency = false, collapse = false): number {
    const k = this.knobs.get(id);
    if (!k) return 0;
    if (emergency && collapse) return lowestLevel(k.spec);
    return emergency ? (k.spec.emergencyFloor ?? k.spec.floor) : k.spec.floor;
  }

  /**
   * Auditoria (R-CORE-03): compara o nível lido de cada botão com o último confirmado. Se alguém
   * mudou o botão por fora do KAICS, registra o incidente e adota o nível lido (não briga).
   */
  audit(): ExternalChange[] {
    const out: ExternalChange[] = [];
    for (const [id, k] of this.knobs) {
      if (k.status !== 'ok') continue;
      const now = this.level(id);
      if (now < 0 || now === k.last) continue;
      out.push({ id, from: k.last, to: now });
      this.incidents.push(`${k.spec.label}: alterado fora do KAICS (${k.spec.levels[k.last] ?? k.last} → ${k.spec.levels[now] ?? now}); novo nível adotado`);
      k.last = now;
    }
    return out;
  }

  /** Fim da cena: desliga os adaptadores (uma vez só, mesmo se chamado de novo). */
  dispose(): void {
    for (const k of this.knobs.values()) {
      if (!k.attached) continue;
      k.attached = false;
      try {
        k.spec.detach?.();
      } catch {
        // o adaptador já não existe; nada a fazer
      }
    }
  }

  setCondition(c: Condition, on: boolean): void {
    if (on) this.conditions.add(c);
    else this.conditions.delete(c);
  }

  /** Motivo pelo qual nenhuma mudança pode ser aplicada agora (null = liberado). */
  gate(): string | null {
    for (const c of this.conditions) return CONDITION_TEXT[c];
    return null;
  }

  verdict(): Verdict {
    if (this.conditions.has('contextLost')) return { mode: 'blocked', reasons: [CONDITION_TEXT.contextLost] };
    const usable = [...this.knobs.values()].filter((k) => k.status === 'ok');
    if (!this.userEnabled) return { mode: 'observe', reasons: ['qualidade adaptativa desligada nas configurações'] };
    if (!usable.length) return { mode: 'observe', reasons: ['nenhum ajuste validado neste aparelho/preset'] };
    return { mode: 'adaptive', reasons: [] };
  }

  get enabled(): boolean {
    return this.userEnabled;
  }

  level(id: string): number {
    const k = this.knobs.get(id);
    if (!k) return -1;
    try {
      return k.spec.read();
    } catch {
      return -1;
    }
  }

  /**
   * Muda um botão em transação: confere permissão e limites, aplica, lê de volta e, se o
   * renderizador não ficou no nível pedido, tenta voltar ao anterior. Se nem a volta funcionar,
   * o botão é marcado com defeito e sai do controle automático.
   */
  set(id: string, level: number, opts: { force?: boolean; emergency?: boolean } = {}): SetResult {
    const k = this.knobs.get(id);
    if (!k) return { ok: false, reason: 'botão desconhecido' };
    if (k.status !== 'ok') return { ok: false, reason: `botão ${k.status === 'faulted' ? 'com defeito' : k.status === 'blocked' ? 'bloqueado por incompatibilidade' : 'em quarentena'}` };
    if (!opts.force) {
      const blocked = this.gate();
      if (blocked) return { ok: false, reason: blocked };
      if (!this.userEnabled) return { ok: false, reason: 'qualidade adaptativa desligada' };
    }
    const min = opts.force || opts.emergency ? lowestLevel(k.spec) : k.spec.floor;
    if (!Number.isInteger(level) || level < min || level > k.spec.baseline) return { ok: false, reason: 'nível fora dos limites permitidos' };
    const before = this.level(id);
    if (before === level) {
      k.last = level;
      return { ok: true };
    }
    let threw = false;
    try {
      k.spec.apply(level);
    } catch {
      // segue para a verificação: a leitura decide se algo mudou
      threw = true;
    }
    if (this.level(id) === level) {
      k.last = level;
      return { ok: true };
    }
    // não aplicou como esperado: restaura
    try {
      if (before >= 0) k.spec.apply(before);
    } catch {
      // verificado abaixo
    }
    if (before >= 0 && this.level(id) === before) {
      k.last = before;
      if (threw) {
        // o adaptador quebrou (exceção): só este botão sai do controle, o resto segue (R-CORE-05)
        k.status = 'quarantined';
        k.reason = 'exceção no adaptador';
        this.incidents.push(`${k.spec.label}: exceção ao aplicar; estado anterior restaurado e botão em quarentena`);
        return { ok: false, reason: 'exceção no adaptador (restaurado)' };
      }
      this.incidents.push(`${k.spec.label}: mudança não confirmada pela leitura; estado anterior restaurado`);
      return { ok: false, reason: 'mudança não confirmada (restaurado)' };
    }
    k.status = 'faulted';
    k.reason = 'restauração falhou';
    this.incidents.push(`${k.spec.label}: falha ao aplicar e ao restaurar; botão retirado do controle automático`);
    return { ok: false, reason: 'falha ao restaurar' };
  }

  /** Kill switch: desliga a adaptação e devolve cada botão à qualidade escolhida pelo jogador. */
  disable(): void {
    this.userEnabled = false;
    this.restoreAll();
  }

  enable(): void {
    this.userEnabled = true;
  }

  restoreAll(): void {
    for (const [id, k] of this.knobs) if (k.status === 'ok') this.set(id, restLevel(k.spec), { force: true });
  }
}

/** Capacidades do aparelho e do contexto WebGL (só leitura). */
export function probeCapabilities(gl: WebGLRenderingContext | WebGL2RenderingContext, maxTextureSize: number): Capabilities {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as Navigator & { deviceMemory?: number };
  let gpu: string | null;
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '') || null;
  } catch {
    gpu = null;
  }
  return {
    webgl2: typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext,
    maxTextureSize,
    gpuTimer: !!(gl.getExtension('EXT_disjoint_timer_query_webgl2') ?? gl.getExtension('EXT_disjoint_timer_query')),
    gpu,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    cores: nav.hardwareConcurrency || null,
    memoryGb: nav.deviceMemory ?? null,
    touch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    shortSide: typeof window !== 'undefined' ? Math.min(window.screen?.width ?? window.innerWidth, window.screen?.height ?? window.innerHeight) : undefined,
  };
}
