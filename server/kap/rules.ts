import type { KapConfidence } from '../../shared/kap/report.ts';
import type { DropDetail, HitchCause, PerfDetail } from '../../shared/kap/telemetry.ts';
import type { GpuKind } from '../../shared/gpu.ts';

/**
 * O que se sabe sobre cada tipo de problema (KAP, 24/12): sinal → causa provável, confiança e onde mexer. Regra de
 * honestidade: `alta` só quando o próprio sinal prova a causa; sem prova, a causa diz o que falta para saber.
 */
export interface Verdict {
  id: string;
  title: string;
  cause: string;
  confidence: KapConfidence;
  why: string;
  action: string;
  where: string[];
  /** 1 (incômodo) a 5 (acaba com a partida). */
  severity: number;
}

const DECODE = 'npx tsx scripts/kap-decodifica.ts "<trecho>" --versao <versão>';

const ERROR_RULES: { re: RegExp; v: Verdict }[] = [
  {
    re: /página alterada por fora|removeChild|insertBefore|NotFoundError/i,
    v: {
      id: 'dom-externo',
      title: 'Tradutor ou extensão mexeu na página',
      cause: 'O tradutor do navegador (ou uma extensão) trocou textos que a interface controla, e o jogo não achou mais o que tinha desenhado.',
      confidence: 'alta',
      why: 'esse erro só acontece quando algo de fora altera a página',
      action: 'Conferir se a tela do erro está protegida contra tradução (translate="no" / notranslate) e se o idioma do jogador existe no jogo.',
      where: ['src/lib/domGuard.ts', 'src/ui/components/ErrorBoundary.tsx'],
      severity: 3,
    },
  },
  {
    re: /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Unable to preload CSS/i,
    v: {
      id: 'arquivo-antigo',
      title: 'Página aberta durante uma atualização',
      cause: 'O jogador estava com o site aberto quando saiu versão nova: o arquivo antigo que a página pediu não existe mais.',
      confidence: 'alta',
      why: 'a mensagem diz que o arquivo do jogo não foi encontrado',
      action: 'Conferir se a recarga automática cobre esse caminho e publicar em horário de pouco movimento.',
      where: ['src/lib/freshPage.ts'],
      severity: 3,
    },
  },
  {
    re: /Error creating WebGL context|WebGL.*(not supported|unavailable)|getContext/i,
    v: {
      id: 'sem-webgl',
      title: 'O navegador não abriu os gráficos 3D',
      cause: 'A aceleração de vídeo está desligada, bloqueada pelo driver, ou o navegador esgotou as cenas 3D que consegue abrir.',
      confidence: 'media',
      why: 'a mensagem diz que a cena não abriu, mas não diz qual dos três motivos',
      action: 'Mostrar ao jogador como ligar a aceleração de hardware; se vier logo depois de "gráficos perdidos", a causa é a mesma daquele problema.',
      where: ['src/game/GameRuntime.ts', 'src/lib/gpuInfo.ts'],
      severity: 5,
    },
  },
  {
    re: /out of memory|allocation failed|Invalid array length/i,
    v: {
      id: 'memoria',
      title: 'Acabou a memória do aparelho',
      cause: 'O jogo pediu mais memória do que o navegador tinha para dar.',
      confidence: 'alta',
      why: 'o próprio navegador disse que faltou memória',
      action: 'Olhar a memória usada nas amostras: se cresce com os minutos de partida, é vazamento; se já começa alta, o pacote gráfico é pesado demais para o aparelho.',
      where: ['src/lib/graphics.ts', 'src/game/perf/'],
      severity: 5,
    },
  },
  {
    re: /React error #185|Maximum update depth/i,
    v: {
      id: 'react-185',
      title: 'Tela entrou em atualização sem fim',
      cause: 'Um componente da interface muda o próprio estado a cada desenho e nunca termina.',
      confidence: 'alta',
      why: 'é exatamente o que o erro 185 do React significa',
      action: `Achar o componente pela pilha: ${DECODE}.`,
      where: ['src/ui/'],
      severity: 4,
    },
  },
  {
    re: /React error #(418|423|425)|Hydration/i,
    v: {
      id: 'react-hidratacao',
      title: 'Interface divergente',
      cause: 'A tela desenhada não bate com a esperada.',
      confidence: 'media',
      why: 'mensagem do React',
      action: `Decodificar a pilha: ${DECODE}.`,
      where: ['src/ui/'],
      severity: 3,
    },
  },
  {
    re: /fora do site|chrome-extension|moz-extension|safari-web-extension|^(Uncaught )?Script error\.?/i,
    v: {
      id: 'extensao',
      title: 'Erro de extensão do navegador',
      cause: 'O código que falhou não é do jogo.',
      confidence: 'alta',
      why: 'o endereço do código é de fora do site',
      action: 'Nada a consertar no jogo, a não ser que o mesmo jogador relate um problema.',
      where: [],
      severity: 1,
    },
  },
  {
    re: /NotAllowedError|play\(\)|AudioContext|The request is not allowed by the user agent/i,
    v: {
      id: 'audio',
      title: 'Navegador barrou o som',
      cause: 'Som ou voz pedidos antes de um clique, ou permissão negada.',
      confidence: 'media',
      why: 'mensagem de permissão do navegador',
      action: 'Conferir se o som espera o primeiro clique e se a voz avisa quando o microfone é negado.',
      where: ['src/game/audio/AudioService.ts', 'src/net/voice.ts'],
      severity: 1,
    },
  },
  {
    re: /Failed to fetch|NetworkError|Load failed/i,
    v: {
      id: 'pedido-falhou',
      title: 'Pedido à internet falhou',
      cause: 'Um pedido do site (conta, ranking, som) não chegou ao destino.',
      confidence: 'media',
      why: 'a mensagem é a mesma para internet caída, bloqueador e servidor fora',
      action: 'Cruzar com as quedas do mesmo horário; sem quedas, suspeitar de bloqueador de anúncios.',
      where: ['src/app/session.ts'],
      severity: 2,
    },
  },
  {
    re: /ResizeObserver loop/i,
    v: {
      id: 'resize',
      title: 'Aviso inofensivo do navegador',
      cause: 'Aviso de medição de tela; não afeta o jogo.',
      confidence: 'alta',
      why: 'comportamento conhecido do navegador',
      action: 'Pode ser ignorado na coleta.',
      where: ['src/lib/clientDiag.ts'],
      severity: 1,
    },
  },
];

/** Assinatura estável de um erro: sem endereço, número de linha nem o código que muda a cada publicação. */
export function signature(detail: string): string {
  return detail
    .replace(/https?:\/\/[^/\s]+\/(assets\/)?/g, '')
    .replace(/-[\w-]{8}\.(js|css)/g, '.$1')
    .replace(/^(Uncaught|promessa:|cena da partida:)\s*/i, '')
    .replace(/\s*\|.*$/s, '')
    .replace(/:\d+:\d+\)?/g, '')
    .replace(/\b0x[\da-f]+\b/gi, '#')
    .replace(/\d{3,}/g, (n, i: number, s: string) => (/#$/.test(s.slice(0, i)) ? n : '#'))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

export function explainError(detail: string): Verdict {
  for (const r of ERROR_RULES) if (r.re.test(detail)) return r.v;
  const sig = signature(detail);
  const file = /[\w-]+\.js/.exec(sig)?.[0];
  const empty = sig === '' || /^(@ ?[\w.]+|\w{1,3}|\[object \w+\]|undefined)$/.test(sig);
  if (empty)
    return {
      id: `vazio:${sig.replace(/^@ ?/, '') || '-'}`,
      title: `Erro sem mensagem${file ? ` (${file})` : ''}`,
      cause: 'O navegador entregou o erro sem texto, então a causa não dá para saber por este registro.',
      confidence: 'baixa',
      why: 'só sobrou a posição no código',
      action: `Decodificar a posição: ${DECODE}. Relatórios novos já trazem o tipo do erro e os passos do jogador.`,
      where: [],
      severity: 3,
    };
  const undef = /Cannot read propert(?:y|ies) of (undefined|null)(?: \(reading '([^']+)'\))?|(undefined|null) is not an object/i.exec(detail);
  return {
    id: `erro:${sig}`,
    title: undef?.[2] ? `Código leu "${undef[2]}" de algo que não existia${file ? ` (${file})` : ''}` : sig.slice(0, 90),
    cause: undef
      ? `O código esperava um dado que não estava lá${undef[2] ? ` (campo "${undef[2]}")` : ''}: em geral algo que sumiu do mapa ou uma tela aberta antes de o dado chegar.`
      : 'Erro de código ainda sem causa conhecida.',
    confidence: undef ? 'media' : 'baixa',
    why: undef ? 'a mensagem diz o que faltou, mas não quem deixou faltar' : 'nenhuma regra conhecida bate com a mensagem',
    action: `Achar a linha de verdade: ${DECODE}. Os passos antes do erro mostram como repetir.`,
    where: [],
    severity: 3,
  };
}

// ---------------------------------------------------------------------------------- quedas

export type Side = 'jogador' | 'servidor' | 'caminho' | 'incerto';
export type DropVerdict = Verdict & { side: Side };
const D = (id: string, side: Side, severity: number, confidence: KapConfidence, title: string, cause: string, why: string, action: string, where: string[]): DropVerdict => ({
  id: `queda-${id}`,
  side,
  severity,
  confidence,
  title,
  cause,
  why,
  action,
  where,
});

export const DROP_VERDICTS = {
  restart: D(
    'reinicio',
    'servidor',
    3,
    'alta',
    'Queda por reinício do servidor',
    'O servidor reiniciou (publicação ou manutenção) e derrubou todos juntos.',
    'o servidor avisou o reinício ao fechar',
    'Publicar com menos gente online e manter o tempo de despedida do Railway (RAILWAY_DEPLOYMENT_DRAINING_SECONDS).',
    ['server/index.ts (shutdown)'],
  ),
  crowd: D(
    'coletiva',
    'servidor',
    5,
    'media',
    'Várias pessoas caíram ao mesmo tempo',
    'Quem estava jogando caiu junto, então o problema está no servidor ou no caminho até ele, não na internet de cada um.',
    'pessoas diferentes caíram com menos de 15 s de diferença',
    'Olhar o registro do Railway nesse horário (memória, reinício, laço travado).',
    ['server/index.ts', 'server/Room.ts'],
  ),
  lag: D(
    'laco',
    'servidor',
    5,
    'media',
    'Queda com o servidor travado',
    'O laço do servidor ficou parado mais de 2 s perto da queda, tempo bastante para parecer morto.',
    'atraso do laço medido na própria partida',
    'Ver o que rodava no servidor nessa partida (salvamento, IA pesada, muitas tropas).',
    ['server/Room.ts', 'server/knps/stats.ts'],
  ),
  otherTab: D(
    'outra-aba',
    'jogador',
    1,
    'alta',
    'Jogo aberto em outro lugar',
    'A mesma conta entrou em outra aba ou aparelho.',
    'o servidor fechou com o código 4001',
    'Nada a consertar.',
    ['server/Room.ts (reattach)'],
  ),
  hidden: D(
    'segundo-plano',
    'jogador',
    2,
    'alta',
    'Aba em segundo plano',
    'O jogador trocou de aba ou de aplicativo (ou o aparelho dormiu) e o sistema cortou a conexão.',
    'a aba estava escondida na queda ou logo antes',
    'Se for frequente em celular, avisar que a partida continua e retomar sem tela de espera.',
    ['src/net/GameClient.ts (hookWake)'],
  ),
  offline: D(
    'sem-internet',
    'jogador',
    3,
    'alta',
    'A internet do jogador caiu',
    'O aparelho ficou sem internet.',
    'o próprio aparelho avisou que estava sem rede',
    'Nada no servidor; conferir se a volta foi rápida e sem perder ordens.',
    [],
  ),
  swap: D(
    'troca-rede',
    'jogador',
    2,
    'alta',
    'Troca de rede (Wi-Fi e 4G)',
    'O aparelho mudou de rede e a conexão antiga morreu.',
    'o navegador avisou a troca de rede',
    'Conferir o tempo fora: a volta deve ser em 1 a 2 s.',
    ['src/net/GameClient.ts'],
  ),
  stall: D(
    'pagina-travada',
    'jogador',
    4,
    'media',
    'A página travou e perdeu a conexão',
    'O jogo ficou tanto tempo sem responder que a conexão foi dada como morta: é problema de desempenho, não de rede.',
    'a página ficou parada por mais de 1,5 s logo antes',
    'Tratar como desempenho: ver as causas dos engasgos no aparelho afetado.',
    ['src/lib/perfProbe.ts', 'src/game/GameRuntime.ts'],
  ),
  starved: D(
    'lentidao',
    'jogador',
    5,
    'alta',
    'Queda porque o jogo estava lento demais',
    'O aparelho rodava a tão poucos quadros por segundo que não conseguia nem responder ao servidor. Parece queda de rede, mas é desempenho.',
    'os relatórios de FPS da mesma pessoa, na mesma hora, estavam abaixo de 15 quadros',
    'Não mexer na rede: resolver a lentidão do aparelho (ver os problemas de desempenho dessas pessoas).',
    ['src/lib/graphics.ts', 'src/game/perf/kgps.ts'],
  ),
  weak: D(
    'rede-ruim',
    'caminho',
    3,
    'media',
    'Rede instável até o servidor',
    'O ping já estava alto ou oscilando antes de cair.',
    'ping do pior momento acima de 400 ms ou variação acima de 80 ms',
    'Se os afetados forem de uma mesma região, avaliar um servidor mais perto.',
    ['docs/knps/'],
  ),
  unreadable: D(
    'mensagem-ruim',
    'servidor',
    4,
    'alta',
    'Mensagem do servidor chegou ilegível',
    'O jogo recebeu um estado que não conseguiu ler e refez a conexão de propósito.',
    'o cliente registrou a leitura que falhou',
    'Defeito nosso de formato: conferir o binário e o delta na versão do jogador.',
    ['shared/net/wire.ts', 'shared/net/delta.ts'],
  ),
  opening: D(
    'entrada',
    'incerto',
    4,
    'baixa',
    'Dificuldade para entrar no servidor',
    'A página precisou de várias tentativas para conectar a primeira vez.',
    'sabe-se quantas tentativas, não o motivo de cada uma',
    'Cruzar com o horário de publicações e com o estado do servidor.',
    ['src/net/failover.ts', 'src/net/servers.ts'],
  ),
  refused: D(
    'recusada',
    'servidor',
    3,
    'media',
    'O servidor fechou a conexão',
    'O servidor encerrou por regra dele (limite, identificação ou mensagem inválida).',
    'código de fechamento próprio do servidor',
    'Procurar o código nas constantes de fechamento e ver qual regra disparou.',
    ['server/index.ts', 'server/handler.ts'],
  ),
  cut: D(
    'corte',
    'caminho',
    3,
    'baixa',
    'Conexão cortada sem aviso',
    'A conexão sumiu no meio do caminho com tudo normal dos dois lados: provedor, roteador ou o proxy da hospedagem.',
    'nenhum sinal aponta para o jogador nem para o servidor',
    'Ver se as quedas se repetem no mesmo tempo de conexão (limite de proxy) ou num mesmo provedor.',
    ['server/index.ts (heartbeat)'],
  ),
  left: D(
    'saiu',
    'jogador',
    2,
    'media',
    'O jogador fechou ou recarregou a página',
    'A página foi fechada, recarregada ou trocada.',
    'o navegador fechou a conexão de forma limpa',
    'Ver em que minuto saem: concentração no começo é desistência.',
    [],
  ),
  oldCut: D(
    'corte-antigo',
    'incerto',
    3,
    'baixa',
    'Queda sem detalhes (relatório antigo)',
    'O servidor viu a conexão sumir, mas a versão da época não contava o que cercou a queda.',
    'essa versão guardava só o código de fechamento',
    'Esperar os relatórios da versão nova, que dizem de que lado foi.',
    [],
  ),
} as const;

const RESTART = new Set([1012]);

/** Queda contada pelo jogador, com o que o servidor sabia dela (atraso do laço) e se outros caíram junto. */
export function explainDrop(d: DropDetail, ctx: { crowd: boolean; lag: number | null; slow?: boolean }): DropVerdict {
  const V = DROP_VERDICTS;
  if (d.how === 'opening') return V.opening;
  if (d.code !== undefined && RESTART.has(d.code)) return V.restart;
  if (d.code === 4001) return V.otherTab;
  if (d.how === 'unreadable') return V.unreadable;
  // página a poucos quadros: explica até as quedas que parecem coletivas (dois aparelhos fracos na mesma sala)
  if (ctx.slow && !d.hid && !d.noNet) return V.starved;
  if (ctx.crowd) return V.crowd;
  if (d.hid) return V.hidden;
  if (d.swap) return V.swap;
  if (d.noNet) return V.offline;
  if ((d.stall ?? 0) >= 1500) return V.stall;
  if ((ctx.lag ?? 0) > 2000) return V.lag;
  if ((d.rtt95 ?? 0) > 400 || (d.jit ?? 0) > 80) return V.weak;
  if (d.code !== undefined && d.code >= 4000) return V.refused;
  return V.cut;
}

/** Queda que só o servidor viu (o jogador não voltou, ou estava numa versão antiga). */
export function explainServerDrop(
  e: {
    cause: string;
    code?: number | null;
    lag?: number | null;
    rtt?: number | null;
    /** O navegador tinha avisado que a página estava escondida (26/12). */
    hid?: 'now' | 'recent' | null;
  },
  ctx: { crowd: boolean; old: boolean; slow?: boolean },
): DropVerdict {
  const V = DROP_VERDICTS;
  if (/cliente saiu/i.test(e.cause)) return V.left;
  if (e.code === 4001 || /outro lugar/i.test(e.cause)) return V.otherTab;
  if (e.code && RESTART.has(e.code)) return V.restart;
  if (ctx.slow && !e.hid) return V.starved;
  if (ctx.crowd) return V.crowd;
  if (e.hid) return V.hidden;
  if ((e.lag ?? 0) > 2000) return V.lag;
  if (ctx.old) return V.oldCut;
  if ((e.rtt ?? 0) > 400) return V.weak;
  return V.cut;
}

// ------------------------------------------------------------------------------- desempenho

export const HITCH_LABEL: Record<HitchCause, string> = {
  open: 'Abertura da partida',
  shader: 'Efeito novo sendo preparado',
  scene: 'Cena 3D (processador)',
  state: 'Estado vindo do servidor',
  ui: 'Interface sendo refeita',
  script: 'Outro código da página',
  gpu: 'Espera da placa de vídeo',
};

const HITCH: Record<HitchCause, { cause: string; action: string; where: string[]; confidence: KapConfidence }> = {
  open: {
    cause: 'Os engasgos se concentram nos 20 primeiros segundos, com mapa, modelos e sons ainda chegando.',
    action: 'Adiantar o preparo para a tela de carregamento.',
    where: ['src/game/GameRuntime.ts (prewarm)'],
    confidence: 'alta',
  },
  shader: {
    cause: 'O jogo para enquanto a placa prepara um efeito ou modelo que aparece pela primeira vez.',
    action: 'Incluir no pré-aquecimento o que apareceu nessa hora (os passos antes ajudam a achar).',
    where: ['src/game/GameRuntime.ts (shaderKeepers, precompile)', 'src/game/perf/programKeeper.ts'],
    confidence: 'alta',
  },
  scene: {
    cause: 'O processador não dá conta de animar a cena no tempo do quadro.',
    action: 'Ver tropas e chamadas de desenho nas amostras: se crescem junto, é quantidade; se não, procurar o trecho nos códigos mais pesados.',
    where: ['src/game/GameRuntime.ts (frame)', 'src/game/render/UnitVisuals.ts'],
    confidence: 'alta',
  },
  state: {
    cause: 'Aplicar cada estado que chega do servidor demora demais.',
    action: 'Dividir o trabalho entre quadros (território, prédios e névoa são os suspeitos).',
    where: ['src/game/GameRuntime.ts (onSnapshot)', 'src/net/GameClient.ts'],
    confidence: 'alta',
  },
  ui: {
    cause: 'O navegador refaz a interface inteira em vez de só o que mudou.',
    action: 'Procurar painel que redesenha a cada estado.',
    where: ['src/ui/hud/', 'src/state/useHudStore.ts'],
    confidence: 'alta',
  },
  script: {
    cause: 'Outro código da página ocupou o quadro: interface, som, coleta de memória ou extensão.',
    action: 'Olhar os códigos mais pesados na aba Desempenho.',
    where: ['src/ui/', 'src/game/audio/AudioService.ts'],
    confidence: 'media',
  },
  gpu: {
    cause: 'A página terminou o trabalho dela e ficou esperando a placa de vídeo ou o sistema.',
    action: 'Aliviar sombras, água e pós-processamento nos aparelhos afetados; no computador, conferir se o navegador usa a placa dedicada.',
    where: ['src/lib/graphics.ts', 'src/game/perf/kgps.ts'],
    confidence: 'media',
  },
};

/** `starvedFps`: abaixo disso a página não dá conta nem da rede; o ping medido ali é da página, não da internet. */
export const PERF_POLICY = { slowFps: 40, hitchesPerMin: 4, pingMs: 180, starvedFps: 15, decay: 0.65 };

/** Os problemas de um relatório de FPS (pode ter mais de um; nenhum = partida lisa). */
export function explainPerf(r: PerfDetail, gpu: GpuKind): Verdict[] {
  const out: Verdict[] = [];
  const slow = r.avgFps < PERF_POLICY.slowFps;
  if (slow) {
    const base = {
      severity: r.avgFps < 20 ? 5 : 4,
      where: ['src/lib/graphics.ts', 'src/game/perf/kgps.ts'],
    };
    const gpuBound = r.gpu50 !== undefined && r.gpu50 !== null && r.cpu50 !== undefined ? r.gpu50 > r.cpu50 : null;
    if (r.cap30)
      out.push({
        ...base,
        severity: 2,
        id: 'lento-economia',
        title: 'Navegador segurando em 30 quadros',
        cause: 'A economia de energia do navegador ou do aparelho limita os quadros por fora do jogo.',
        confidence: 'alta',
        why: 'os quadros saem travados em 30, com folga no processador',
        action: 'Avisar o jogador para desligar a economia de energia ou ligar na tomada.',
      });
    else if (gpu === 'software')
      out.push({
        ...base,
        id: 'lento-software',
        title: 'Jogo rodando sem placa de vídeo',
        cause: 'O navegador desenha pelo processador: aceleração de hardware desligada ou driver bloqueado.',
        confidence: 'alta',
        why: 'o navegador informa um desenhista por software',
        action: 'Mostrar como ligar a aceleração de hardware.',
        where: ['src/lib/gpuInfo.ts', 'src/ui/hud/GpuSlowAlert.tsx'],
      });
    else if (gpuBound === true)
      out.push({
        ...base,
        id: 'lento-gpu',
        title: 'Placa de vídeo no limite',
        cause: 'O tempo da placa de vídeo passa do tempo do processador em cada quadro.',
        confidence: 'alta',
        why: 'os dois tempos foram medidos no aparelho',
        action: 'Baixar o preset inicial desse tipo de placa.',
      });
    else if (gpuBound === false || (r.cpu50 !== undefined && r.cpu50 * 1.4 > 1000 / r.avgFps))
      out.push({
        ...base,
        id: 'lento-cpu',
        title: 'Processador no limite',
        cause: 'O processador ocupa quase todo o tempo do quadro com a cena e o estado do jogo.',
        confidence: 'alta',
        why: 'o tempo de processador foi medido no aparelho',
        action: 'Ver as causas dos engasgos e a quantidade de tropas nas amostras.',
        where: ['src/game/GameRuntime.ts (frame)'],
      });
    else if (gpu === 'integrated')
      out.push({
        ...base,
        id: 'lento-integrada',
        title: 'Lento em placa integrada',
        cause: 'Placa de vídeo integrada, fraca para o preset em uso (ou o navegador ignorando a placa dedicada do notebook).',
        confidence: 'media',
        why: 'o tipo de placa explica, mas o tempo dela não foi medido',
        action: 'Conferir se o aviso de trocar de placa apareceu e se o preset inicial é o Mobile/Baixo.',
        where: ['src/ui/hud/GpuSlowAlert.tsx', 'src/lib/graphics.ts'],
      });
    else if (gpu === 'mobile')
      out.push({
        ...base,
        id: 'lento-celular',
        title: 'Lento no celular',
        cause: 'Celular sem força para o preset em uso.',
        confidence: 'media',
        why: 'o tipo de aparelho explica, mas o tempo da placa não foi medido',
        action: 'Conferir o preset inicial no celular e o aquecimento em partidas longas.',
      });
    else
      out.push({
        ...base,
        id: 'lento-indefinido',
        title: 'Lento sem causa medida',
        cause: 'Poucos quadros num aparelho que deveria dar conta; o relatório não traz os tempos.',
        confidence: 'baixa',
        why: 'relatório sem tempo de processador nem de placa',
        action: 'Esperar relatórios da versão nova, que medem os dois.',
      });
  }
  // lento o tempo todo já é o problema de cima: só conta engasgo à parte quando a causa foi medida
  if (r.hitchesPerMin >= PERF_POLICY.hitchesPerMin && (!slow || r.why)) {
    const top = Object.entries(r.why ?? {}).sort((a, b) => b[1] - a[1])[0] as [HitchCause, number] | undefined;
    if (top) {
      const h = HITCH[top[0]];
      out.push({
        id: `engasgo-${top[0]}`,
        title: `Engasgos: ${HITCH_LABEL[top[0]].toLowerCase()}`,
        cause: h.cause,
        confidence: h.confidence,
        why: 'cada engasgo teve a causa medida no aparelho',
        action: h.action,
        where: h.where,
        severity: r.hitchesPerMin > 15 ? 4 : 3,
      });
    } else
      out.push({
        id: 'engasgo-indefinido',
        title: 'Engasgos sem causa medida',
        cause: 'O jogo engasga, mas esses relatórios são de versões que só contavam os engasgos.',
        confidence: 'baixa',
        why: 'relatório sem a causa de cada engasgo',
        action: 'Esperar relatórios da versão nova, que dizem a causa de cada um.',
        where: ['src/lib/perfProbe.ts'],
        severity: 3,
      });
  }
  if ((r.frz ?? 0) > 0)
    out.push({
      id: 'congelou',
      title: 'Jogo congelou por mais de 1 s',
      cause: 'A página ficou parada por mais de um segundo com o jogador olhando.',
      confidence: 'media',
      why: 'o congelamento foi medido; a causa sai do engasgo dominante de cada amostra',
      action: 'Ver na amostra os códigos mais pesados e os passos antes.',
      where: ['src/game/GameRuntime.ts', 'src/lib/perfProbe.ts'],
      severity: 4,
    });
  return out;
}

export const DECAY_VERDICT: Verdict = {
  id: 'piora-com-o-tempo',
  title: 'O jogo fica mais lento conforme a partida avança',
  cause: 'O FPS da mesma pessoa, na mesma partida, cai a cada relatório: algo se acumula (tropas, prédios, efeitos, memória) ou o aparelho esquenta e perde força.',
  confidence: 'media',
  why: 'a queda aparece em relatórios seguidos da mesma partida; o que se acumula ainda precisa ser visto nas amostras',
  action: 'Repetir a partida longa e comparar o começo com o fim: se as tropas crescem junto, é quantidade; se só a memória cresce, é vazamento; se nada cresce, é calor.',
  where: ['src/game/GameRuntime.ts (frame, watchMemory)', 'src/game/perf/kgps.ts (thermalHold)', 'scripts/sim-escala.ts'],
  severity: 5,
};

export const PING_VERDICT: Verdict = {
  id: 'ping-longe',
  title: 'Ping alto o tempo todo',
  cause: 'O servidor fica longe do jogador: o ping é alto mesmo no melhor momento, então é distância, não instabilidade.',
  confidence: 'media',
  why: 'ping mediano alto e estável na partida',
  action: 'Ver de onde são os afetados; se forem a maioria, um servidor na região deles (KNPS-08) resolve.',
  where: ['src/net/regionState.ts', 'docs/knps/'],
  severity: 2,
};

/** Perda da imagem com o jogo escondido (30/12): é o sistema tomando a placa do que não está na tela, não um defeito. */
export const GFX_HIDDEN: Verdict = {
  id: 'graficos-escondido',
  title: 'Imagem solta com o jogo escondido',
  cause: 'O celular tomou a placa de vídeo do jogo porque ele estava em segundo plano. A imagem é montada de novo quando a pessoa volta.',
  confidence: 'alta',
  why: 'o jogo estava escondido no instante da perda',
  action: 'Nada a fazer, a não ser que a imagem não volte ("Gráficos caíram e não voltaram").',
  where: ['src/game/perf/contextGuard.ts'],
  severity: 1,
};

/** O jogo estava escondido na perda? O navegador diz desde a 3.10.4; antes, pelo último passo de esconder ou voltar. */
export function lostWhileHidden(detail: string | null | undefined, trail: readonly string[] | undefined): boolean {
  if (detail) return detail.startsWith('escondido');
  const last = (trail ?? []).filter((s) => /esconde a aba|volta para a aba/.test(s)).at(-1);
  return !!last && last.includes('esconde a aba');
}

export const GFX: Record<'context_lost' | 'context_failed' | 'abrupt_end', Verdict> = {
  context_lost: {
    id: 'graficos-perdidos',
    title: 'Gráficos caíram e voltaram',
    cause: 'O driver de vídeo reiniciou a cena: falta de memória de vídeo, driver com defeito ou o sistema tomando a placa.',
    confidence: 'baixa',
    why: 'o navegador avisa a perda, mas não o motivo',
    action: 'Comparar memória e placa dos afetados com os grupos abaixo.',
    where: ['src/lib/clientDiag.ts (gfxEvents)', 'src/game/GameRuntime.ts'],
    severity: 3,
  },
  context_failed: {
    id: 'graficos-nao-voltaram',
    title: 'Gráficos caíram e não voltaram',
    cause: 'O navegador tirou a cena 3D do jogo e não devolveu: quase sempre memória de vídeo esgotada.',
    confidence: 'media',
    why: 'a cena não voltou em 6 s, o que não é um reinício simples do driver',
    action: 'Baixar texturas e sombras no aparelho afetado e conferir se a memória cresce com o tempo de partida.',
    where: ['src/lib/graphics.ts', 'src/lib/clientDiag.ts'],
    severity: 5,
  },
  abrupt_end: {
    id: 'pagina-morreu',
    title: 'A página morreu no meio da partida',
    cause: 'O navegador derrubou a aba com o jogador nela: em geral falta de memória, às vezes travamento da placa.',
    confidence: 'media',
    why: 'a página sumiu sem se despedir, com a aba à vista',
    action: 'Olhar a memória e o minuto de partida das amostras: se só acontece tarde, é vazamento.',
    where: ['src/lib/clientDiag.ts', 'src/game/perf/'],
    severity: 5,
  },
};
