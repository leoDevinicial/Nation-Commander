/**
 * Parâmetros do modelo nacional. São HIPÓTESES DE JOGO (quality: game_parameter), escolhidas
 * para serem legíveis e jogáveis, não estimativas econométricas. Cada efeito é linear e
 * limitado, para que o jogador consiga entender a causa de cada variação.
 */

/** Data inicial do cenário. Tudo após ela é linha histórica alternativa. */
export const SCENARIO_START = '2026-01-01';
/** Ticks táticos por dia de jogo (20 ticks = 1 s → 1 dia por segundo a 1×). */
export const TICKS_PER_DAY = 20;
export const DAYS_PER_YEAR = 365;
/** Intervalo de registro do histórico para gráficos. */
export const HISTORY_EVERY_DAYS = 30;
export const HISTORY_MAX_POINTS = 60;

/** Valores usados quando não há dado confiável — exibidos como "estimativa de jogo". */
export const FALLBACKS = {
  gdpGrowthPct: 2,
  inflationPct: 3,
  unemploymentPct: 6,
  govDebtPctGdp: 60,
  govRevenuePctGdp: 25,
  govExpensePctGdp: 27,
  militaryPctGdp: 1.5,
  educationPctGdp: 4.5,
  healthPctGdp: 5,
  researchPctGdp: 1,
} as const;

/** Parcela pública do gasto total em P&D (hipótese de jogo). */
export const PUBLIC_RESEARCH_SHARE = 0.3;
/** Gasto inicial em infraestrutura, % do PIB (sem série comparável no WDI). */
export const BASE_INFRASTRUCTURE_PCT = 2.5;

/**
 * Verba de obras do teatro (Fase 4): parcela do orçamento anual de infraestrutura reservada às
 * melhorias de construções no teatro de operações. Hipótese de jogo. A parcela já faz parte do gasto
 * público contabilizado (não cria despesa nova); para ter mais verba, aumenta-se o orçamento de
 * infraestrutura, com os efeitos normais sobre o déficit.
 */
export const WORKS_SHARE_OF_INFRA = 0.003;
/**
 * 02/11 — sem dívida pública: gastos de governo antes financiados por dívida (mobilização, missão de contato, ajuda
 * externa) saem do caixa do país, medidos em dias do repasse de referência (`NationState.dayUsd`: PIB de referência ×
 * infraestrutura-base × parcela do teatro ÷ 365). Na paridade todos pagam o mesmo.
 */
export const CAIXA_DAYS = {
  /** Declaração de guerra. */
  war: 60,
  /** Missão de contato. */
  contact: 3,
  /** Ajuda externa: dias por 1% do PIB escolhido no painel (0,2% → 60 dias). */
  aidPerPctGdp: 300,
  /** Pedido de uma potência cumprido: ajuda recebida. */
  requestAid: 30,
} as const;
/** A verba começa a partida com esta fração do teto anual (o resto chega dia a dia). Rebalanceamento
 * da economia: começa com pouco dinheiro, para a primeira melhoria ser uma escolha. */
export const WORKS_START_FRACTION = 0.4;
/** Lançamentos mais recentes guardados no extrato de obras. */
export const WORKS_LEDGER_MAX = 12;

export const LIMITS = {
  taxPct: [5, 60] as const,
  categoryPct: [0, 30] as const,
  defensePct: [0, 10] as const,
  researchPct: [0, 4] as const,
};

/** Déficit inicial presumido quando não há dado de receita. */
export const FALLBACK_DEFICIT_PCT = 3;

/** Coeficientes do modelo (efeitos anuais em pontos percentuais). */
export const COEF = {
  /**
   * Inflação em dólar usada para o PIB nominal em US$. A inflação doméstica alta é compensada
   * pela desvalorização cambial, então não infla o PIB medido em dólares.
   */
  usdInflation: 2.5,
  /** Crescimento tendencial é limitado a esta faixa. */
  trendGrowthRange: [-1, 6] as const,
  /** Multiplicador fiscal de curto prazo sobre o desvio do gasto total. */
  fiscalMultiplier: 0.3,
  /** Arrasto do aumento de carga tributária. */
  taxDrag: 0.2,
  /** Efeito do estoque de infraestrutura sobre o crescimento. */
  infrastructureGrowth: 1.5,
  /** Velocidade de acumulação do estoque de infraestrutura (por ano, por p.p. acima da base). */
  infrastructureAccumulation: 0.04,
  /** Efeito do capital humano (educação) sobre o crescimento, com defasagem. */
  educationGrowth: 1.2,
  educationLagYears: 4,
  /** Arrasto da instabilidade abaixo de 40 pontos. */
  instabilityDrag: 0.03,
  /** Lei de Okun: variação do desemprego por p.p. de crescimento acima da tendência. */
  okun: 0.4,
  /** Retorno do desemprego à taxa de referência (fração por ano). */
  unemploymentReversion: 0.5,
  /** Desinflação: constante de tempo (anos) para a âncora de inflação convergir a 3%. */
  disinflationYears: 2,
  inflationAnchor: 3,
  /** Inflação adicional por p.p. de déficit acima de 3% do PIB. */
  deficitInflation: 0.8,
  /** Ajuste da inflação em direção ao alvo (fração por ano). */
  inflationAdjust: 1.5,
  /** Aprovação: constante de tempo (dias) e pesos dos fatores. */
  approvalDays: 60,
  approvalBase: 50,
  approvalInflation: -0.8,
  approvalUnemployment: -1.5,
  approvalServices: 3,
  approvalTax: -2.5,
  approvalGrowth: 2,
  approvalCasualties: -0.25,
  approvalVictories: 0.6,
  /** Estabilidade: constante de tempo (dias). */
  stabilityDays: 90,
  /** Probabilidade diária máxima de protesto quando a aprovação chega a zero. */
  protestMaxDailyChance: 0.02,
  protestApprovalThreshold: 35,
  /**
   * Logística do teatro: x = k · √(gasto de defesa anual em US$ bi), com saturação suave em
   * `theaterSupplyMax` (suprimentos/s = máx · (1 − e^(−x/máx))). A raiz (no lugar do log₁₀) faz a
   * decisão de orçamento aparecer no campo: na paridade, de 1% para 10% do PIB a logística vai de
   * ~1,3 para ~3,6 suprimentos/s; na escala real, as maiores economias se aproximam do teto.
   */
  theaterSupplyK: 0.45,
  theaterSupplyMax: 10,
  /** PIB usado no modo paridade (todos os países com a mesma escala econômica). */
  parityGdpUsd: 1e12,
} as const;

/**
 * Choque econômico global de um lançamento nuclear (lote 2, item 14): vale para todas as nações,
 * inclusive quem lançou, e decai em ~90 dias. Lançamentos seguidos se somam (até 2×).
 */
/** Lote 3: aprovação por bairros ligados à estrada (máximo com todas as moradias) e por minas esquecidas em paz. */
export const ROAD_APPROVAL = { pavedMax: 4, perMine: 0.25, minesMax: 5 };

export const NUCLEAR_SHOCK = {
  decayDays: 90,
  maxLevel: 2,
  /** Por nível: p.p. de crescimento a menos, p.p. de inflação-alvo a mais, aprovação e renda no teatro. */
  growth: 6,
  inflation: 4,
  approval: -4,
  theaterMul: 0.3,
};

/** Suprimentos/s enviados ao teatro por um gasto de defesa anual (US$ bi), antes dos bônus. */
export function theaterSupply(defenseBn: number): number {
  const x = COEF.theaterSupplyK * Math.sqrt(Math.max(0, defenseBn));
  return COEF.theaterSupplyMax * (1 - Math.exp(-x / COEF.theaterSupplyMax));
}

/**
 * Ritmo da pesquisa militar (Centro de Pesquisa) pelo orçamento nacional de P&D (% do PIB):
 * ×0,8 sem verba, ×1 com ~0,35% (Brasil), até ×2 com 2% ou mais (Coreia do Sul, EUA no máximo).
 */
export function militaryResearchSpeed(researchPct: number): number {
  return Math.max(0.8, Math.min(2, 0.8 + researchPct * 0.6));
}

/**
 * 16/11 — país do mapa: todos começam iguais. Valores de partida neutros (não vêm de nenhum país real); os países de
 * fora da partida seguem com os dados reais só para o tamanho relativo na diplomacia.
 */
export const NEUTRAL_NATION = {
  gdpUsd: 1e12,
  population: 50e6,
  gdpGrowthPct: 2.5,
  inflationPct: 3,
  unemploymentPct: 6,
  govRevenuePctGdp: 25,
  govExpensePctGdp: 27,
  militaryPctGdp: 2,
  educationPctGdp: 4.5,
  healthPctGdp: 5,
  researchPctGdp: 1,
} as const;

/**
 * Base dos preços em US$ do mapa (16/11): o antigo teto anual da verba de obras no orçamento de referência (PIB de
 * US$ 1 tri × 2,5% de infraestrutura × 0,3%). Estradas, pesquisas militares, eras, Grandes Projetos e taxas de obra
 * custam frações dela; os gastos de governo em "dias" (`CAIXA_DAYS`) usam 1/365 dela.
 */
export const PRICE_BASE_USD = 75_000_000;

/** PIB do mapa: a produção privada de um lote vale este múltiplo do imposto que ele paga a 10%. */
export const MAP_GDP_LOT_OUTPUT = 10;

/** Aprovação do país do mapa (16/11), em pontos. */
export const MAP_APPROVAL = {
  /** Cobertura completa de um serviço (Saúde, Educação ou Segurança) a 100%: 4 pontos (6 a 150%). */
  servicePerArea: 4,
  /**
   * Cidadãos ociosos: só depois dos primeiros 3 minutos (no começo todos esperam emprego) e com 10 ou mais cidadãos;
   * até −6 (toda a população ociosa pesa 15).
   */
  idleFromDay: 180,
  idleMin: 10,
  idleWeight: 15,
  idleMax: 6,
  /** Crescimento do PIB do cenário (% sobre a média de 30 dias) × peso. */
  growth: 0.4,
  /** Contas do dia sem pagar e cortes por falta de caixa. */
  unpaid: 8,
  cuts: 3,
  /**
   * Gemas (2.5.0, ideia de CommanderChad). Cada trabalhador das pedreiras de jade vale +0,25 (até +3): emprego e
   * desenvolvimento na região mineradora. A mina de diamante produzindo divide o país: com a Assistência a 110% ou mais
   * a renda chega às regiões (+1,5 por mina, até +3); abaixo de 90% ela fica com poucos (−2 por mina, até −4).
   */
  jadePerWorker: 0.25,
  jadeMax: 3,
  diamondShared: 1.5,
  diamondConcentrated: 2,
  diamondMax: { shared: 3, concentrated: 4 },
  diamondSocial: { shared: 1.1, concentrated: 0.9 },
} as const;

/** Tamanho para a diplomacia: as nações do mapa contam como o PIB de referência (paridade); as de fora, o real. */
export function diploSize(n: { slot: number; gdpUsd: number }): number {
  return n.slot < 100 ? COEF.parityGdpUsd : n.gdpUsd;
}

/** Facções (16/11): os Sindicatos pedem no máximo esta parcela de cidadãos ociosos (+0,5 ponto). */
export const MAP_IDLE_REF_PCT = 10;
