/**
 * Kaiser Analysis Panel (KAP), lado da coleta (24/12): o que o navegador conta ao servidor além do que já contava.
 *
 * Tudo viaja no `client_diag` que já existe. As medições em JSON usam o tipo `perf` e dizem o que são no campo `ev`
 * (sem `ev` = relatório de FPS), então um servidor ainda na versão anterior as aceita e o banco não precisa mudar. O
 * contexto (versão do site, tela, últimas ações) vai em `device.ctx`.
 *
 * Nada de identidade aqui: nem nome, nem conta, nem IP, nem texto digitado. `ses` é um número sorteado a cada abertura da
 * página, só para saber que dois relatórios vieram da mesma visita.
 */
export interface DiagContext {
  /** Versão do site que mandou (a gravada na tabela é a do servidor). */
  v?: string;
  /** Visita (sorteado a cada abertura da página). */
  ses?: string;
  /** Segundos com a página aberta. */
  up?: number;
  /** Há quantos segundos aconteceu (o que ficou guardado sem conexão chega depois). */
  ago?: number;
  /** Tela do jogo, modo e mapa da partida, minuto dela. */
  scr?: string;
  mode?: string;
  map?: string;
  min?: number;
  /** Partida no aparelho (contra a IA, sem rede). */
  local?: boolean;
  /** Servidor em uso (etiqueta curta). */
  srv?: string;
  /** Idioma do jogo; página traduzida pelo navegador (mexe no DOM e causa erros). */
  lang?: string;
  tr?: boolean;
  /** Memória usada pelo JavaScript (MB; só no Chrome e parentes). */
  heap?: number;
  /** Tipo de rede informado pelo navegador (4g, 3g, slow-2g...). */
  net?: string;
  /** Últimos passos antes do problema, do mais velho ao mais novo: "-12s ordem build". */
  trail?: string[];
}

export const TRAIL_MAX = 12;
const TEXT = /[^\p{L}\p{N} _.,:;()+\-/@#%]/gu;
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,4}$/;

const text = (v: unknown, max: number): string | undefined => (typeof v === 'string' ? v.replace(TEXT, '').trim().slice(0, max) || undefined : undefined);
const count = (v: unknown, max: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : undefined);

/** Contexto vindo do navegador (KAC: só os campos conhecidos, cada um curto e com limite). */
export function parseDiagContext(raw: unknown): DiagContext | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: DiagContext = {};
  if (typeof r.v === 'string' && VERSION.test(r.v)) out.v = r.v;
  for (const [k, max] of [
    ['ses', 12],
    ['scr', 20],
    ['mode', 16],
    ['map', 16],
    ['srv', 20],
    ['lang', 8],
    ['net', 12],
  ] as const) {
    const t = text(r[k], max);
    if (t) out[k] = t;
  }
  for (const [k, max] of [
    ['up', 604_800],
    ['ago', 2_592_000],
    ['min', 100_000],
    ['heap', 65_536],
  ] as const) {
    const n = count(r[k], max);
    if (n !== undefined) out[k] = n;
  }
  if (r.local === true) out.local = true;
  if (r.tr === true) out.tr = true;
  if (Array.isArray(r.trail)) {
    const trail = r.trail
      .slice(-TRAIL_MAX)
      .map((x) => text(x, 48))
      .filter((x): x is string => !!x);
    if (trail.length) out.trail = trail;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Por que um quadro demorou (ver `src/lib/perfProbe.ts`). */
export const HITCH_CAUSES = ['open', 'shader', 'scene', 'state', 'ui', 'script', 'gpu'] as const;
export type HitchCause = (typeof HITCH_CAUSES)[number];

/** Relatório de FPS (sem `ev`). Os campos depois de `unsent` só vêm de sites a partir de 24/12. */
export interface PerfDetail {
  secs: number;
  frames: number;
  avgFps: number;
  low1Fps: number;
  worstMs: number;
  hitchesPerMin: number;
  final?: boolean;
  quality?: string;
  shadows?: boolean;
  pingP50?: number | null;
  pingP95?: number | null;
  unsent?: number;
  /** Engasgos (quadros acima de 50 ms) por causa. */
  why?: Partial<Record<HitchCause, number>>;
  /** Congelamentos (mais de 1 s com a página à vista). */
  frz?: number;
  /** Trabalho do quadro na CPU (mediana e p95, ms), na placa de vídeo (mediana) e chamadas de desenho. */
  cpu50?: number;
  cpu95?: number;
  gpu50?: number | null;
  calls?: number;
  units?: number;
  /** O navegador segura em 30 quadros por fora (economia de energia). */
  cap30?: boolean;
  /** Os trechos de código que mais pesaram nos engasgos (só no Chrome e parentes). */
  top?: string[];
}

/** Como o jogo percebeu a queda. */
export const DROP_HOW = ['close', 'silence', 'probe', 'unreadable', 'opening'] as const;
export type DropHow = (typeof DROP_HOW)[number];

/** Queda de conexão contada por quem caiu (`ev: 'drop'`), mandada na volta. */
export interface DropDetail {
  ev: 'drop';
  how: DropHow;
  /** Código do fechamento do WebSocket, quando houve. */
  code?: number;
  /** Tempo de conexão antes da queda (s), tempo sem ouvir o servidor (ms) e tempo até voltar (ms). */
  age: number;
  quiet: number;
  off: number;
  tries: number;
  rtt50?: number | null;
  rtt95?: number | null;
  jit?: number | null;
  /** Aba escondida na queda (`now`) ou nos 60 s antes dela (`recent`). */
  hid?: 'now' | 'recent';
  /** O aparelho disse estar sem internet durante a queda. */
  noNet?: boolean;
  /** A rede do aparelho mudou (Wi-Fi ↔ 4G) nos 20 s em volta. */
  swap?: boolean;
  /** A própria página ficou parada (ms) pouco antes. */
  stall?: number;
}

/**
 * Queda registrada pelo servidor na hora em que acontece (`ev: 'cut'`, 26/12): também conta quem nunca volta, que não manda
 * `drop`. A volta é outro registro (`ev: 'back'`). Só o servidor grava os dois: vindos do navegador, são recusados.
 */
export interface CutDetail {
  ev: 'cut';
  /** Hora da queda (a mesma do `report.connection` da partida, para não contar duas vezes). */
  at: string;
  /** Quantas quedas do jogador nesta sala, contando esta. */
  n: number;
  /** Segundos desde o começo da partida; na sala de espera, não vai. */
  s?: number;
  cause: string;
  code: number | null;
  age: number;
  rtt: number | null;
  missed: number;
  lag: number;
  mode: string;
  /** O navegador avisou que a página estava escondida (`now`) ou esteve há menos de 60 s (`recent`). */
  hid?: 'now' | 'recent';
}
export interface BackDetail {
  ev: 'back';
  at: string;
}
/** Quedas de cada jogador com detalhe no relatório da partida (`report.connection`). */
export const DROP_EVENTS_MAX = 12;
export const SERVER_EVENTS: readonly string[] = ['cut', 'back'];

/** Como foi a partida para quem jogou (`ev: 'play'`): mostra onde os novatos desistem. */
export interface PlayDetail {
  /** Qualidade gráfica durante a partida. */
  q?: string;
  ev: 'play';
  /** Visitas e partidas deste aparelho, contando esta. */
  visit: number;
  match: number;
  /** Segundos até a primeira imagem da partida, a primeira ordem, a primeira obra e a primeira tropa. */
  load?: number;
  order?: number;
  build?: number;
  unit?: number;
  orders: number;
  /** Segundos de partida até sair ou acabar. */
  secs: number;
  /**
   * `win`/`loss`/`draw`: acabou; `left`: saiu pelo menu ou se rendeu; `saved`: salvou e saiu; `closed`: fechou a página; `gone`: a página sumiu
   * sem avisar (o celular encerra abas assim).
   */
  end: 'win' | 'loss' | 'draw' | 'left' | 'saved' | 'closed' | 'gone';
  /** Os últimos momentos (28/12): o que estava aberto, segundos sem tocar em nada na saída, a maior pausa da partida e os quadros por segundo. */
  at?: string;
  idle?: number;
  gap?: number;
  fps?: number;
}

/** Resposta de quem largou uma das primeiras partidas (`ev: 'why'`, 28/12); `skip` = fechou sem responder. */
export const STOP_WHY = ['lost', 'slow', 'dull', 'busy', 'skip'] as const;
export type StopWhy = (typeof STOP_WHY)[number];
export interface WhyDetail {
  ev: 'why';
  why: StopWhy;
  match: number;
  secs: number;
  end: PlayDetail['end'];
  mode?: string;
}
