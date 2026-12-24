import { globalFx, newGlobalEvents, stepGlobalEvents, type GlobalEventId, type GlobalEventState } from './globalEvents.ts';
import { TREASURY, treasuryDay, type TreasuryDay, type TreasuryInputs } from './treasury.ts';
import { AREA_FX, AREA_KEYS, AREA_LABEL, averageTax, clampAreas, level, taxApproval, type AreaKey, type Areas } from './areas.ts';
import { Random } from '../sim/Random.ts';
import { POWER } from '../sim/power.ts';
import { decodeNonFinite, encodeNonFinite } from '../sim/json.ts';
import type { SimEvent, Slot } from '../sim/types.ts';
import {
  COEF,
  DAYS_PER_YEAR,
  FALLBACKS,
  FALLBACK_DEFICIT_PCT,
  HISTORY_EVERY_DAYS,
  HISTORY_MAX_POINTS,
  LIMITS,
  BASE_INFRASTRUCTURE_PCT,
  PUBLIC_RESEARCH_SHARE,
  SCENARIO_START,
  WORKS_LEDGER_MAX,
  WORKS_SHARE_OF_INFRA,
  WORKS_START_FRACTION,
  NUCLEAR_SHOCK,
  ROAD_APPROVAL,
  theaterSupply,
  CAIXA_DAYS,
  NEUTRAL_NATION,
  PRICE_BASE_USD,
  MAP_APPROVAL,
  MAP_GDP_LOT_OUTPUT,
  diploSize,
  MAP_IDLE_REF_PCT,
} from './params.ts';
import { countryReference, type ReferenceKey } from './reference.ts';
import { techLabel, techKnowledge, techDailyUsd, techDays, combineEffects, researchBlocker, TECH_IDS, type TechEffects, type TechId } from './technologies.ts';
import { countriesOf, countryName } from '../data/countries.ts';
import { epochOf } from '../data/greatWar.ts';
import { DIPLO, Diplomacy, warPreview, type DiplomacySave, type DiplomaticAction, type DiplomaticEvent, type NationId, type PactOffer, type RelationView, type Treaty, type WarPreview } from './Diplomacy.ts';
import { BUILDINGS, PROJECT_FX, SERVICES, type BuildingType, type Cost, type ResourceType, type Stockpile } from '../sim/config.ts';
import {
  DECREE_MIN_DAYS,
  DECREES,
  FACTION,
  FACTION_IDS,
  FACTIONS,
  REQUEST,
  createPolicies,
  demandText,
  policyEffects,
  requestText,
  type DecreeId,
  type Demand,
  type PolicyState,
  type PowerRequest,
  type RequestState,
  type TheaterStats,
} from './policies.ts';

/**
 * Ligação com o teatro de operações (a simulação tática). A declaração de guerra cobra
 * suprimentos do teatro e só passa a valer no combate através daqui.
 */
export interface TheaterLink {
  resources(slot: Slot): Stockpile | null;
  spend(slot: Slot, cost: Cost): void;
  setWar(a: Slot, b: Slot): void;
  /** O que as facções observam no teatro (edifícios prontos, tropas, trabalhadores, comida). */
  stats?(slot: Slot): TheaterStats | null;
  /** Recompensa de uma facção entregue no teatro (limitada pela capacidade de armazenamento). */
  grant?(slot: Slot, cost: Cost): void;
  /** Era da nação no teatro (pesquisas de era mínima). */
  era?(slot: Slot): number;
  /** Pontos de conhecimento (02/11): saldo e débito (false sem saldo). */
  knowledge?(slot: Slot): number;
  spendKnowledge?(slot: Slot, kp: number): boolean;
  /** Pactos (06/11): liga/desliga no teatro e faz a paz entre as partes. */
  setPact?(a: Slot, b: Slot, kind: 'alliance' | 'nonaggression' | null): void;
  setPeace?(a: Slot, b: Slot): void;
}

/** O que um país sabe de outro. `intel` só existe com missão diplomática ativa (ou para si mesmo). */
export interface ForeignView {
  id: NationId;
  countryId: string;
  isPlayer: boolean;
  known: boolean;
  /** Dia previsto para concluir a missão de contato do observador, se houver. */
  contactDueDay: number | null;
  intel: { gdpUsd: number; realGrowthPct: number; approval: number; defensePct: number; deficitPctGdp: number } | null;
}

export interface GeopoliticalView {
  /** Todos os demais países do cenário (existem para todos; dados só se houver contato). */
  nations: ForeignView[];
  relations: RelationView[];
  /** Tratados públicos entre países que o observador conhece (ou dos quais participa). */
  treaties: Treaty[];
  /** Missões diplomáticas do observador ("de>para"). */
  missions: string[];
  /** Guerras entre países que o observador conhece. */
  wars: [NationId, NationId][];
  /** Países com satélite em órbita (públicos: aparecem orbitando o globo). */
  satellites?: NationId[];
  /** Pactos no teatro (06/11): convites em que o observador é parte, custos dele e se a partida é de times. */
  pacts?: {
    offers: PactOffer[];
    napFeeUsd: number;
    allianceFeeUsd: number;
    napIndemnityUsd: number;
    allianceIndemnityUsd: number;
    teamMode: boolean;
    /** Nações do teatro controladas pela IA (respondem na hora). */
    bots: NationId[];
  };
}

/** Nações não jogadoras recebem ids a partir deste valor. */
export const NPC_BASE_ID = 100;

export type BalanceMode = 'parity' | 'realistic';

/** Alocação orçamentária anual, em % do PIB. */
export interface Budget {
  taxPct: number;
  defensePct: number;
  educationPct: number;
  healthPct: number;
  infrastructurePct: number;
  researchPct: number;
  /** Previdência, assistência, administração e demais despesas. */
  socialPct: number;
}

export const BUDGET_KEYS = ['taxPct', 'defensePct', 'educationPct', 'healthPct', 'infrastructurePct', 'researchPct', 'socialPct'] as const;

export interface Factor {
  key: string;
  label: string;
  /** Contribuição em pontos (positiva ou negativa). */
  value: number;
}

export interface HistoryPoint {
  day: number;
  gdpUsd: number;
  growthPct: number;
  inflationPct: number;
  unemploymentPct: number;
  /** Saldo do orçamento (% do PIB; positivo = déficit). Antes de 02/11 era a dívida. */
  deficitPctGdp: number;
  approval: number;
}

/**
 * Verba de obras do teatro: parcela do orçamento de infraestrutura que paga as melhorias de
 * construções. Repõe-se diariamente até o teto anual; todo débito e devolução fica no extrato.
 */
export interface WorksFund {
  /** Disponível agora (US$). */
  fundUsd: number;
  /** Base dos preços em US$ (no mapa, fixa: `PRICE_BASE_USD`; nos países de fora, o antigo teto anual). */
  capUsd: number;
  /** O que faltou pagar no último dia, depois dos cortes (o caixa não fica negativo; 16/11). */
  shortUsd?: number;
  /** Total gasto em obras na partida (US$, líquido de devoluções). */
  spentUsd: number;
  /** Lançamentos mais recentes (dia, valor; negativo = devolução). */
  ledger: { day: number; usd: number; description: string }[];
  /**
   * Caixa do país (01/11): receitas e despesas do último dia (`treasury.ts`). Com ele, o fundo não tem mais teto e
   * pode ficar negativo; `capUsd` segue como o repasse anual do orçamento (base dos preços de projetos e eras).
   */
  today?: TreasuryDay;
  /** Comércio do dia ainda não fechado no extrato (02/11: tudo pelo caixa, sem dívida). */
  tradePending?: { inUsd: number; outUsd: number; freightUsd: number };
  /**
   * Produção por segundo suavizada (23/11, média móvel de ~7 dias): a coleta liga e desliga a toda hora (armazém
   * cheio, falta de luz, de trabalhador), e o saldo do dia pulava de +US$ 170 mil para −US$ 60 mil de um segundo
   * para o outro. O caixa recebe a média, que no total dá o mesmo.
   */
  prodAvg?: Partial<Record<ResourceType, number>>;
}

/**
 * Estado da pesquisa nacional (Fase 5). O orçamento de P&D é gasto todo dia (compete com as
 * outras despesas); com um projeto ativo ele vira investimento naquele projeto, sem projeto é
 * gasto sem retorno tecnológico (`idleUsd`). Pausar ou trocar de projeto mantém o progresso e o
 * investido; nada é devolvido.
 */
export interface ResearchState {
  current: TechId | null;
  progress: Record<TechId, number>;
  done: TechId[];
  /** US$ investidos em cada projeto até agora. */
  invested: Record<TechId, number>;
  /** US$ do orçamento de P&D gastos sem projeto ativo. */
  idleUsd: number;
  /** Dia em que cada pesquisa foi concluída. */
  doneDay: Partial<Record<TechId, number>>;
  /** Pesquisas cujo conhecimento já foi pago (02/11). */
  kpPaid?: TechId[];
  /** A pesquisa atual parou hoje: o caixa não tinha saldo para o dia (02/11). */
  stalled?: boolean;
  /** Escala dos preços em US$ do país (PIB / PIB de referência), para o painel mostrar o custo por dia. */
  usdScale?: number;
}

export interface NationState {
  slot: Slot;
  countryId: string;
  population: number;
  gdpUsd: number;
  realGrowthPct: number;
  trendGrowthPct: number;
  inflationPct: number;
  unemploymentPct: number;
  naturalUnemploymentPct: number;
  budget: Budget;
  referenceBudget: Budget;
  /** Fluxos anuais correntes (US$) — derivados do orçamento e do PIB atuais. */
  revenueUsd: number;
  spendingUsd: number;
  /** Um dia do repasse de referência (US$): mede no caixa os gastos que antes viravam dívida (`CAIXA_DAYS`). */
  dayUsd: number;
  deficitPctGdp: number;
  infrastructureIndex: number;
  humanCapitalIndex: number;
  approval: number;
  approvalFactors: Factor[];
  stability: number;
  growthFactors: Factor[];
  research: ResearchState;
  /** Verba de obras do teatro (melhorias de construções). */
  works: WorksFund;
  /** Comércio internacional (Fase 6): totais acumulados em US$. */
  trade: { exportsUsd: number; importsUsd: number; freightUsd: number };
  /** Suprimentos/s que a logística nacional entrega ao teatro (inclui ajuda de aliados). */
  theaterSupplyPerSec: number;
  /** Parte da logística vinda de aliados por acordos de defesa. */
  allianceAidPerSec: number;
  casualties30d: number[];
  victories30d: number[];
  /** Campos cujo valor inicial veio de estimativa de jogo por falta de dado confiável. */
  estimatedFields: ReferenceKey[];
  /** Ajuste (p.p. do PIB) somado à receita do governo central para cobrir gastos subnacionais. */
  taxAdjustmentPct: number;
  history: HistoryPoint[];
  /** Decretos, facções e pedidos das potências (ausente em salvamentos antigos). */
  policies?: PolicyState;
  /** Grandes Projetos Nacionais prontos no teatro (atualizado todo dia). */
  projects?: BuildingType[];
  /**
   * Orçamento do país do cenário (16/11, `areas.ts`): nível de 50% a 150% de cada área. Só as nações do mapa;
   * `budget` passa a ser derivado dele (referência × nível) para quem ainda lê as % (facções, pedidos, logística).
   */
  areas?: Areas;
  /** Áreas cortadas hoje por falta de caixa (nível efetivo abaixo do escolhido). */
  areasCut?: Partial<Areas>;
  /** PIB lento (média de ~30 dias), para o crescimento do cenário. */
  gdpSlowUsd?: number;
  /** Primeiro PIB do cenário (dia 1), para a variação no fim da partida. */
  gdpFirstUsd?: number;
  /** Linha de base (valores de referência) para medir desvios. */
  base: { inflationPct: number; growthPct: number; taxPct: number; servicesPct: number; totalSpendPct: number; deficitPctGdp: number };
}

export type NationalEvent =
  | { type: 'research_completed'; day: number; slot: Slot; techId: TechId }
  /** Evento global (23/11): começou ou acabou, para todas as nações. */
  | { type: 'global_event'; day: number; id: GlobalEventId; phase: 'start' | 'end'; endDay: number }
  | { type: 'protest'; day: number; slot: Slot; approval: number; causes: Factor[] }
  | { type: 'threshold'; day: number; slot: Slot; indicator: 'inflation' | 'approval' | 'growth'; value: number; threshold: number; direction: 'up' | 'down' }
  | { type: 'budget_changed'; day: number; slot: Slot; deficitPctGdp: number }
  /** Ataque aéreo ou de míssil registrado (Fase 7): custo, dano, petróleo perdido e alvo. */
  /** Operação expedicionária concluída (Fase 8): resultado reconciliado uma única vez. */
  | {
      type: 'operation';
      day: number;
      slot: Slot;
      target: NationId;
      sector: string;
      outcome: 'victory' | 'defeat' | 'retreat' | 'stalemate';
      sent: number;
      lost: number;
      enemyLost: number;
      usd: number;
      occupied: boolean;
    }
  /** Decretos, exigências das facções e pedidos das potências. */
  | { type: 'policy'; day: number; slot: Slot; text: string; tone: 'good' | 'bad' | 'info' }
  /** Satélite posto em órbita pelo Programa Espacial (todas as nações sabem). */
  | { type: 'satellite'; day: number; slot: Slot }
  /** Lançamento nuclear: choque econômico global (todas as nações sabem). */
  | { type: 'nuclear_shock'; day: number; slot: Slot; victim: Slot; level: number }
  | { type: 'military_strike'; day: number; slot: Slot; victim: Slot; kind: 'air' | 'missile'; target: string; damage: number; oilLost: number; destroyed: number; intercepted: boolean }
  | { type: 'diplomacy'; day: number; event: DiplomaticEvent };

export interface NationalSave {
  day: number;
  rng: number;
  /** Lançamentos nucleares (choque econômico global). */
  shocks?: { day: number; by: number }[];
  satellites?: number[];
  /** Eventos globais (23/11) e o sorteio deles. */
  globalEvents?: GlobalEventState;
  globalRng?: number;
  nations: NationState[];
  npcs: NationState[];
  events: NationalEvent[];
  diplomacy: DiplomacySave;
}

/** Simulação nacional de cada jogador, avançando um dia por vez. Determinística dada a seed. */
/** Fração da produção de uma região ocupada que o país perde (choque único no PIB). */
export const OCCUPATION_GDP_LOSS = 0.3;

export class NationalSimulation {
  day = 0;
  readonly nations: NationState[];
  /** Países fora da partida, governados pela IA, com economia própria e diplomacia. */
  readonly npcs: NationState[];
  readonly diplomacy: Diplomacy;
  private readonly rng: Random;
  /** Eventos globais (23/11): o anfitrião liga na sala; sorteio próprio, para não mexer no resto da partida. */
  globalEvents: GlobalEventState = newGlobalEvents(false);
  private globalRng: Random;
  private events: NationalEvent[] = [];
  private theater: TheaterLink | null = null;
  /** Lançamentos nucleares da partida (dia e autor). */
  shocks: { day: number; by: number }[] = [];
  /** Nações com satélite em órbita. */
  satellites: number[] = [];
  /** Facções e pedidos das potências ativos (desligados no Sandbox). */
  policiesActive = true;

  constructor(
    players: { slot: Slot; countryId: string }[],
    seed: number,
    mode: BalanceMode = 'parity',
  ) {
    // 16/11: "Escala real" saiu do jogo; salvamentos antigos com ela voltam em paridade
    void mode;
    this.rng = new Random(seed ^ 0x5bd1e995);
    this.globalRng = new Random(seed ^ 0x2c1b3c6d);
    // 16/11: as nações do mapa começam iguais (sem PIB, impostos ou gastos reais); os países de fora seguem com os
    // dados reais só para o tamanho relativo na diplomacia
    this.nations = players.map((p) => createNation(p.slot, p.countryId, true));
    const used = new Set(players.map((p) => p.countryId));
    // na Grande Guerra, o mundo de fora são os outros países da época
    this.npcs = countriesOf(epochOf(players[0]?.countryId) ? 1 : 0).filter((c) => !used.has(c.id)).map((c, i) => createNation(NPC_BASE_ID + i, c.id));
    // os jogadores da partida têm forças no mesmo teatro: rivais, mas sem guerra até a declaração
    const theaterPairs: [NationId, NationId][] = [];
    for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) theaterPairs.push([players[i]!.slot, players[j]!.slot]);
    this.diplomacy = new Diplomacy(() => [...this.nations, ...this.npcs], theaterPairs);
    for (const n of this.npcs) {
      this.recompute(n, 0);
      n.base.deficitPctGdp = n.deficitPctGdp;
    }
    for (const n of this.nations) {
      this.recompute(n, 0);
      // o déficit inicial faz parte da situação de referência; só desvios pressionam a inflação
      n.base.deficitPctGdp = n.deficitPctGdp;
      n.works.fundUsd = Math.round(n.works.capUsd * WORKS_START_FRACTION);
    }
  }

  /** Sempre paridade (16/11): todos os países do mapa jogam com a mesma escala. */
  readonly mode: BalanceMode = 'parity';

  /**
   * Orçamento do país do cenário (16/11): níveis de 50% a 150% por área. O `budget` em % do PIB vira derivado
   * (referência × nível), para facções, pedidos das potências e a logística seguirem lendo a mesma coisa.
   */
  setAreas(slot: Slot, areas: Partial<Areas>): string | null {
    const n = this.nations.find((x) => x.slot === slot);
    if (!n) return 'Nação inválida';
    n.areas = clampAreas({ ...n.areas, ...areas });
    this.syncBudget(n);
    this.recompute(n, 0);
    this.events.push({ type: 'budget_changed', day: this.day, slot, deficitPctGdp: round2(n.deficitPctGdp) });
    return null;
  }

  /** IA (dificuldade): a defesa pode passar de 150% (Difícil e Brutal investem mais na logística, e pagam por isso). */
  setAreasUncapped(slot: Slot, areas: Areas, defenseMax: number): void {
    const n = this.nations.find((x) => x.slot === slot);
    if (!n) return;
    n.areas = { ...clampAreas(areas), defense: Math.round(Math.max(50, Math.min(defenseMax, areas.defense))) };
    this.syncBudget(n);
    this.recompute(n, 0);
  }

  private syncBudget(n: NationState): void {
    const a = (n.areas ??= clampAreas(undefined));
    const ref = n.referenceBudget;
    const eff = { ...a, ...n.areasCut };
    n.budget = {
      taxPct: ref.taxPct,
      defensePct: ref.defensePct * level(eff, 'defense'),
      educationPct: ref.educationPct * level(eff, 'education'),
      healthPct: ref.healthPct * level(eff, 'health'),
      infrastructurePct: ref.infrastructurePct * level(eff, 'infrastructure'),
      researchPct: ref.researchPct * level(eff, 'research'),
      socialPct: ref.socialPct * level(eff, 'social'),
    };
  }

  /** Nível efetivo de hoje (com os cortes por falta de caixa). */
  areaLevel(slot: Slot, k: AreaKey): number {
    const n = this.nations.find((x) => x.slot === slot);
    if (!n?.areas) return 1;
    return (n.areasCut?.[k] ?? n.areas[k]) / 100;
  }

  /** Multiplicadores que as áreas aplicam no teatro (obras, conhecimento, formação de cidadãos). */
  areaModifiers(slot: Slot): { buildSpeed: number; knowledgeMul: number; citizenSpeed: number } {
    if (!this.nations.some((x) => x.slot === slot)) return { buildSpeed: 1, knowledgeMul: 1, citizenSpeed: 1 };
    return {
      buildSpeed: AREA_FX.buildSpeed(this.areaLevel(slot, 'infrastructure')),
      knowledgeMul: AREA_FX.knowledge(this.areaLevel(slot, 'education')),
      citizenSpeed: AREA_FX.citizens(this.areaLevel(slot, 'health')),
    };
  }

  nation(slot: Slot): NationState | undefined {
    return this.nations.find((n) => n.slot === slot) ?? this.npcs.find((n) => n.slot === slot);
  }

  isNpc(id: NationId): boolean {
    return id >= NPC_BASE_ID;
  }

  attachTheater(link: TheaterLink): void {
    this.theater = link;
    this.diplomacy.pactHooks = {
      isBot: (id) => this.bots.has(id),
      dayUsd: (id) => this.nation(id)?.dayUsd ?? 0,
      fund: (id) => this.nation(id)?.works.fundUsd ?? 0,
      pay: (from, to, usd, label) => {
        const a = this.nation(from);
        if (!a) return;
        a.works.fundUsd -= usd;
        this.ledger(a, usd, label);
        const b = to === null ? undefined : this.nation(to);
        if (b) {
          b.works.fundUsd += usd;
          this.ledger(b, -usd, `${label} (recebida)`);
        }
      },
      strength: (id) => this.theater?.stats?.(id)?.military ?? 0,
      setPact: (a, b, kind) => this.theater?.setPact?.(a, b, kind),
      setPeace: (a, b) => this.theater?.setPeace?.(a, b),
    };
  }

  /** Encontro no mapa (06/11): contato mútuo, anunciado aos dois (evento `discovered` com 'teatro'). */
  meetInTheater(a: Slot, b: Slot): void {
    this.diplomacy.discover(a, b, 'teatro', this.day);
    this.diplomacy.discover(b, a, 'teatro', this.day);
  }

  /** Vagas controladas pela IA (respondem a propostas de pacto na hora). */
  readonly bots = new Set<Slot>();

  /** Estado completo (JSON) para salvar a partida; o vínculo com o teatro é refeito por quem carrega. */
  toSave(): NationalSave {
    return JSON.parse(
      JSON.stringify(
        {
          day: this.day,
          rng: this.rng.seedState,
          nations: this.nations,
          npcs: this.npcs,
          events: this.events,
          diplomacy: this.diplomacy.toSave(),
          ...(this.shocks.length ? { shocks: this.shocks } : {}),
          ...(this.satellites.length ? { satellites: this.satellites } : {}),
          globalEvents: this.globalEvents,
          globalRng: this.globalRng.seedState,
        },
        encodeNonFinite,
      ),
      decodeNonFinite,
    ) as NationalSave;
  }

  /** Aplica um estado salvo sobre uma simulação criada com os mesmos jogadores, seed e regra. */
  load(s: NationalSave): void {
    const c = JSON.parse(JSON.stringify(s, encodeNonFinite), decodeNonFinite) as NationalSave;
    this.day = c.day;
    (this as unknown as { rng: Random }).rng = new Random(c.rng);
    // os vetores são os mesmos objetos vistos pela diplomacia: troca o conteúdo, não a referência
    this.nations.splice(0, this.nations.length, ...c.nations);
    this.npcs.splice(0, this.npcs.length, ...c.npcs);
    this.events = c.events;
    this.shocks = c.shocks ?? [];
    this.satellites = c.satellites ?? [];
    if (c.globalEvents) this.globalEvents = c.globalEvents;
    if (c.globalRng !== undefined) this.globalRng = new Random(c.globalRng);
    this.diplomacy.load(c.diplomacy);
  }

  /** Ação diplomática de um jogador (ou da IA de um jogador). */
  diplomaticAction(slot: Slot, action: DiplomaticAction): string | null {
    if (!this.nations.some((n) => n.slot === slot)) return 'Nação inválida';
    if (action.type === 'declare_war') return this.declareWar(slot, action.target);
    const err = this.diplomacy.act(slot, action, this.day, (id) => this.isNpc(id));
    if (!err) for (const n of [...this.nations, ...this.npcs]) this.recompute(n, 0);
    return err;
  }

  /** Consequências previstas de `actor` declarar guerra a `target`, com informação completa. */
  warPreview(actor: Slot, target: NationId): WarPreview {
    const me = this.nation(actor);
    const d = this.diplomacy;
    return warPreview({
      actor,
      target,
      actorDayUsd: me?.dayUsd ?? 0,
      actorFundUsd: me?.works.fundUsd ?? 0,
      theaterStock: this.theater?.resources(actor) ?? null,
      targetInTheater: !!this.nation(target) && d.inTheater(actor, target),
      known: !!this.nation(target) && d.knows(actor, target),
      atWar: d.atWar(actor, target),
      treaties: d.treaties,
      isNpc: (id) => this.isNpc(id),
      relationWith: (id) => d.relation(actor, id),
    });
  }

  /**
   * Declaração formal de guerra. Validada por completo antes de qualquer efeito; se algo
   * impedir (alvo desconhecido, fora do teatro, recursos insuficientes), nada muda. Os custos são
   * cobrados uma única vez.
   */
  declareWar(actor: Slot, target: NationId): string | null {
    const me = this.nation(actor);
    if (!me || this.isNpc(actor)) return 'Nação inválida';
    const preview = this.warPreview(actor, target);
    if (preview.blockers.length) return preview.blockers[0]!;
    this.theater!.spend(actor, { supplies: preview.costs.supplies, oil: preview.costs.oil });
    me.works.fundUsd -= preview.costs.usd;
    this.ledger(me, preview.costs.usd, 'Mobilização para a guerra');
    me.approval = Math.max(0, me.approval + preview.costs.approval);
    this.diplomacy.applyWar(actor, target, this.day, preview);
    this.theater!.setWar(actor, target);
    for (const n of [...this.nations, ...this.npcs]) this.recompute(n, 0);
    return null;
  }

  /** Visão geopolítica de um país: só o que ele conhece. */
  viewFor(viewer: NationId): GeopoliticalView {
    const d = this.diplomacy;
    const knows = (id: NationId) => d.knows(viewer, id);
    const all = [...this.nations, ...this.npcs];
    return {
      nations: all
        .filter((n) => n.slot !== viewer)
        .map((n) => {
          const known = knows(n.slot);
          const intel = known && d.missions.has(`${viewer}>${n.slot}`);
          return {
            id: n.slot,
            countryId: n.countryId,
            isPlayer: !this.isNpc(n.slot),
            known,
            contactDueDay: d.pendingContacts.get(`${viewer}>${n.slot}`) ?? null,
            intel: intel
              ? {
                  gdpUsd: Math.round(n.gdpUsd),
                  realGrowthPct: round2(n.realGrowthPct),
                  approval: Math.round(n.approval * 10) / 10,
                  defensePct: round2(n.budget.defensePct),
                  deficitPctGdp: round2(n.deficitPctGdp),
                }
              : null,
          };
        }),
      relations: d.relationsOf(viewer),
      treaties: d.treaties.filter((t) => knows(t.a) && knows(t.b)).map((t) => ({ ...t })),
      missions: [...d.missions].filter((m) => m.startsWith(`${viewer}>`)),
      ...(this.nations.length > 1 && this.nations.some((n) => n.slot === viewer)
        ? {
            pacts: {
              offers: d.offers.filter((o) => o.from === viewer || o.to === viewer).map((o) => ({ ...o })),
              napFeeUsd: d.pactFeeUsd(viewer, 'nonaggression'),
              allianceFeeUsd: d.pactFeeUsd(viewer, 'alliance'),
              napIndemnityUsd: d.pactIndemnityUsd(viewer, 'nonaggression'),
              allianceIndemnityUsd: d.pactIndemnityUsd(viewer, 'alliance'),
              teamMode: d.teamMode,
              bots: [...this.bots],
            },
          }
        : {}),
      wars: d.warPairs().filter(([a, b]) => knows(a) && knows(b)),
      ...(this.satellites.length ? { satellites: [...this.satellites] } : {}),
    };
  }

  /** Eventos que chegam ao conhecimento de `viewer` (os próprios, e os públicos sobre quem ele conhece). */
  eventsFor(viewer: NationId, events: NationalEvent[]): NationalEvent[] {
    const knows = (id: NationId) => this.diplomacy.knows(viewer, id);
    return events.filter((e) => {
      if (e.type === 'protest') return knows(e.slot);
      if (e.type === 'operation') return e.slot === viewer || e.target === viewer || (knows(e.slot) && knows(e.target));
      if (e.type === 'military_strike') return e.slot === viewer || e.victim === viewer || (knows(e.slot) && knows(e.victim));
      if (e.type === 'nuclear_shock' || e.type === 'satellite' || e.type === 'global_event') return true;
      if (e.type !== 'diplomacy') return e.slot === viewer;
      const ev = e.event;
      switch (ev.type) {
        case 'discovered':
          return ev.by === viewer;
        case 'contact_started':
          return ev.from === viewer || ev.to === viewer;
        case 'proposal_rejected':
          return ev.from === viewer || ev.to === viewer;
        case 'treaty_signed':
        case 'treaty_ended':
          return knows(ev.treaty.a) && knows(ev.treaty.b);
        case 'aid_sent':
          return knows(ev.from) && knows(ev.to);
        case 'money_sent':
          return ev.from === viewer || ev.to === viewer;
        case 'war_declared':
          return knows(ev.by) && knows(ev.target);
        case 'pact_offered':
          return ev.offer.from === viewer || ev.offer.to === viewer;
        case 'pact_declined':
          return ev.from === viewer || ev.to === viewer;
        case 'pact_broken':
          return knows(ev.treaty.a) && knows(ev.treaty.b);
        case 'pacts_dissolved':
          return ev.nations.includes(viewer);
      }
    });
  }

  // ------------------------------------------------------------ verba de obras do teatro

  /** Debita uma obra da verba do país. Recusa (false) sem saldo — nada é cobrado. */
  chargeWorks(slot: Slot, usd: number, description: string): boolean {
    const n = this.nations.find((x) => x.slot === slot);
    if (!n || usd < 0 || n.works.fundUsd + 1e-6 < usd) return false;
    n.works.fundUsd -= usd;
    n.works.spentUsd += usd;
    this.ledger(n, usd, description);
    return true;
  }

  /** Devolução (obra cancelada): volta à verba, sem passar do teto anual. */
  refundWorks(slot: Slot, usd: number, description: string): void {
    const n = this.nations.find((x) => x.slot === slot);
    if (!n || usd <= 0) return;
    n.works.fundUsd = this.isNpc(n.slot) ? Math.min(n.works.capUsd, n.works.fundUsd + usd) : n.works.fundUsd + usd;
    n.works.spentUsd = Math.max(0, n.works.spentUsd - usd);
    this.ledger(n, -usd, description);
  }

  private ledger(n: NationState, usd: number, description: string): void {
    n.works.ledger.push({ day: this.day, usd: Math.round(usd), description });
    if (n.works.ledger.length > WORKS_LEDGER_MAX) n.works.ledger.shift();
  }

  effects(slot: Slot): TechEffects {
    return combineEffects(this.nation(slot)?.research.done ?? []);
  }

  /**
   * Lançamento de comércio no caixa do país (02/11: sem dívida): venda entra, compra e frete saem, na hora da
   * entrega ou do despacho. `kind` separa os totais para o painel.
   */
  tradePayment(slot: Slot, usd: number, kind: 'export' | 'import' | 'freight'): void {
    const n = this.nations.find((x) => x.slot === slot);
    if (!n) return;
    // entra no extrato do dia (fechado no próximo passo diário); a compra já reserva o dinheiro (`spendableUsd`)
    const t = (n.works.tradePending ??= { inUsd: 0, outUsd: 0, freightUsd: 0 });
    if (kind === 'export') {
      n.trade.exportsUsd += usd;
      t.inUsd += usd;
    } else if (kind === 'import') {
      n.trade.importsUsd += -usd;
      t.outUsd += -usd;
    } else {
      n.trade.freightUsd += -usd;
      t.freightUsd += -usd;
    }
    if (this.isNpc(n.slot)) n.works.fundUsd += usd;
  }

  /** Dinheiro livre do caixa agora: o saldo menos as compras e fretes ainda não fechados no dia. */
  spendableUsd(slot: Slot): number {
    const n = this.nation(slot);
    if (!n) return 0;
    const t = n.works.tradePending;
    return n.works.fundUsd + (t ? t.inUsd - t.outUsd - t.freightUsd : 0);
  }


  /** Estado de pesquisa de todas as nações (JSON) — parte do salvar/carregar da partida. */
  saveResearch(): Record<number, ResearchState> {
    const out: Record<number, ResearchState> = {};
    for (const n of [...this.nations, ...this.npcs]) out[n.slot] = JSON.parse(JSON.stringify(n.research)) as ResearchState;
    return out;
  }

  /** Restaura o estado de pesquisa salvo (nações ausentes no salvamento ficam como estão). */
  loadResearch(saved: Record<number, ResearchState>): void {
    for (const n of [...this.nations, ...this.npcs]) {
      const r = saved[n.slot];
      if (!r) continue;
      n.research = JSON.parse(JSON.stringify(r)) as ResearchState;
      // salvamentos antigos (antes da Fase 5) não tinham investimento nem data de conclusão
      n.research.invested ??= Object.fromEntries(TECH_IDS.map((id) => [id, 0])) as Record<TechId, number>;
      n.research.idleUsd ??= 0;
      n.research.doneDay ??= {};
      for (const id of TECH_IDS) {
        n.research.progress[id] ??= 0;
        n.research.invested[id] ??= 0;
      }
      this.recompute(n, 0);
    }
  }

  drainEvents(): NationalEvent[] {
    for (const ev of this.diplomacy.drainEvents()) this.events.push({ type: 'diplomacy', day: this.day, event: ev });
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Data ISO do dia atual do cenário. */
  date(day = this.day): string {
    const d = new Date(`${SCENARIO_START}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + day);
    return d.toISOString().slice(0, 10);
  }

  // ------------------------------------------------------------ comandos

  setBudget(slot: Slot, budget: Budget): string | null {
    // 16/11: no mapa o orçamento é por área; o comando antigo vira níveis (% sobre a referência)
    const own = this.nations.find((x) => x.slot === slot);
    if (own) {
      const ref = own.referenceBudget;
      const lv = (v: number, r: number) => (r > 0 ? (v / r) * 100 : 100);
      return this.setAreas(slot, {
        defense: lv(budget.defensePct, ref.defensePct),
        education: lv(budget.educationPct, ref.educationPct),
        health: lv(budget.healthPct, ref.healthPct),
        infrastructure: lv(budget.infrastructurePct, ref.infrastructurePct),
        research: lv(budget.researchPct, ref.researchPct),
        social: lv(budget.socialPct, ref.socialPct),
      });
    }
    const n = this.nation(slot);
    if (!n) return 'Nação inválida';
    const clamped = clampBudget(budget);
    n.budget = clamped;
    this.recompute(n, 0);
    this.events.push({ type: 'budget_changed', day: this.day, slot, deficitPctGdp: round2(n.deficitPctGdp) });
    return null;
  }

  /** Pontos de conhecimento da nação no teatro (null sem teatro ligado). */
  theaterKnowledge(slot: Slot): number | null {
    return this.theater?.knowledge ? this.theater.knowledge(slot) : null;
  }

  /** Partida da Grande Guerra (países com código de época). */
  get greatWar(): boolean {
    return !!epochOf(this.nations[0]?.countryId);
  }

  /** Era da nação no teatro (null sem teatro ligado). */
  theaterEra(slot: Slot): number | null {
    return this.theater?.era ? this.theater.era(slot) : null;
  }

  setResearch(slot: Slot, techId: TechId | null): string | null {
    const n = this.nation(slot);
    if (!n) return 'Nação inválida';
    if (techId) {
      const kpPaid = (n.research.kpPaid ?? []).includes(techId);
      const t = this.theater;
      const blocker = researchBlocker(techId, n.research.done, {
        ...(t?.era ? { era: t.era(slot) } : {}),
        ...(t?.knowledge ? { knowledge: t.knowledge(slot) } : {}),
        kpPaid,
        epoch: this.greatWar,
      });
      if (blocker) return blocker;
      // o conhecimento é pago uma vez, ao começar (pausar e retomar não cobra de novo)
      if (!kpPaid && t?.spendKnowledge) {
        if (!t.spendKnowledge(slot, techKnowledge(techId, this.greatWar))) return 'Conhecimento insuficiente';
        (n.research.kpPaid ??= []).push(techId);
      }
    }
    n.research.current = techId;
    return null;
  }

  // ------------------------------------------------------------ operações (Fase 8)

  /** Gasto militar extraordinário (operação expedicionária): sai do caixa do país. */
  militarySpend(slot: Slot, usd: number): void {
    const n = this.nation(slot);
    if (!n || usd <= 0) return;
    n.works.fundUsd -= usd;
    this.ledger(n, usd, 'Operação expedicionária');
  }

  /** Caixa do país (para validar gastos fora do teatro). */
  fundOf(slot: Slot): number {
    return this.nation(slot)?.works.fundUsd ?? 0;
  }

  /** Baixas de uma operação contam na opinião pública como as do teatro. */
  registerCasualties(slot: Slot, count: number): void {
    const n = this.nation(slot);
    if (n && count > 0) n.casualties30d[0] = (n.casualties30d[0] ?? 0) + count;
  }

  /** Orçamento anual de defesa (US$) — base do tamanho das guarnições dos governos da IA. */
  defenseBudgetUsd(id: NationId): number {
    const n = this.nation(id);
    return n ? (n.budget.defensePct / 100) * diploSize(n) : 0;
  }

  /**
   * Ocupação de uma região: o país atingido perde parte da produção da região (choque único no
   * PIB) e o ocupante paga em reputação. Retorna a perda de PIB (US$).
   */
  applyOccupation(actor: Slot, target: NationId, share: number): number {
    const t = this.nation(target);
    if (!t) return 0;
    const loss = t.gdpUsd * share * OCCUPATION_GDP_LOSS;
    t.gdpUsd -= loss;
    this.diplomacy.recordAttack(actor, target, 'occupation');
    this.recompute(t, 0);
    return loss;
  }

  pushEvent(e: NationalEvent): void {
    this.events.push(e);
  }

  /**
   * Lançamento nuclear: choque econômico global para todas as nações (inclusive quem lançou) e
   * perda enorme de reputação. O efeito decai em ~90 dias; lançamentos seguidos se somam.
   */
  nuclearShock(by: Slot, victim: Slot): void {
    this.shocks.push({ day: this.day, by });
    this.diplomacy.recordAttack(by, victim, 'nuclear');
    this.events.push({ type: 'nuclear_shock', day: this.day, slot: by, victim, level: round2(this.shockLevel()) });
    for (const n of [...this.nations, ...this.npcs]) this.recompute(n, 0);
  }

  /** Intensidade atual do choque nuclear global (0 = nenhum; 1 = um lançamento recente). */
  shockLevel(day = this.day): number {
    let s = 0;
    for (const x of this.shocks) if (day >= x.day) s += Math.exp(-(day - x.day) / NUCLEAR_SHOCK.decayDays);
    return Math.min(NUCLEAR_SHOCK.maxLevel, s);
  }

  /** Multiplicador da renda no teatro sob o choque nuclear (coleta e logística). */
  shockTheaterMul(): number {
    return Math.max(0.2, 1 - NUCLEAR_SHOCK.theaterMul * this.shockLevel());
  }

  /** Contabiliza baixas e vitórias táticas para a opinião pública e registra ataques estratégicos. */
  registerTacticalEvents(events: SimEvent[]): void {
    for (const e of events) {
      if (e.type === 'aircraft_lost') {
        const n = this.nation(e.owner);
        if (n) n.casualties30d[0] = (n.casualties30d[0] ?? 0) + 1;
        continue;
      }
      if (e.type === 'air_strike') {
        // demais passagens do mesmo zepelim: o ataque já foi contado
        if (e.repeat) continue;
        this.diplomacy.recordAttack(e.owner, e.victim, 'air');
        this.events.push({
          type: 'military_strike',
          day: this.day,
          slot: e.owner,
          victim: e.victim,
          kind: 'air',
          target: e.buildingType,
          damage: e.damage,
          oilLost: e.oilLost,
          destroyed: e.destroyed ? 1 : 0,
          intercepted: false,
        });
        continue;
      }
      if (e.type === 'space' && e.state === 'orbit') {
        if (!this.satellites.includes(e.owner)) this.satellites.push(e.owner);
        const n = this.nation(e.owner);
        // orgulho nacional: aprovação extra que decai como a das facções
        if (n?.policies) n.policies.favor = Math.min(10, n.policies.favor + 5);
        this.events.push({ type: 'satellite', day: this.day, slot: e.owner });
        continue;
      }
      if (e.type === 'missile' && e.nuclear && e.state === 'flight') {
        this.nuclearShock(e.owner, e.targetOwner);
        continue;
      }
      if (e.type === 'missile' && (e.state === 'impact' || e.state === 'intercepted')) {
        // o lançamento custa reputação mesmo interceptado
        this.diplomacy.recordAttack(e.owner, e.targetOwner, 'missile');
        this.events.push({
          type: 'military_strike',
          day: this.day,
          slot: e.owner,
          victim: e.targetOwner,
          kind: 'missile',
          target: 'área',
          damage: e.damage ?? 0,
          oilLost: 0,
          destroyed: e.destroyed ?? 0,
          intercepted: e.state === 'intercepted',
        });
        continue;
      }
      if (e.type !== 'destroyed') continue;
      const victim = this.nation(e.owner);
      if (victim && e.entity === 'unit') victim.casualties30d[0] = (victim.casualties30d[0] ?? 0) + 1;
      if (e.killerOwner !== null && e.entity === 'building') {
        const killer = this.nation(e.killerOwner);
        if (killer) killer.victories30d[0] = (killer.victories30d[0] ?? 0) + 1;
      }
    }
  }

  // ------------------------------------------------------------ passo diário

  stepDay(): void {
    this.day++;
    const ge = stepGlobalEvents(this.globalEvents, this.day, () => this.globalRng.next());
    if (ge.started) this.events.push({ type: 'global_event', day: this.day, id: ge.started, phase: 'start', endDay: this.globalEvents.active?.endDay ?? this.day });
    if (ge.ended) this.events.push({ type: 'global_event', day: this.day, id: ge.ended, phase: 'end', endDay: this.day });
    this.diplomacy.stepDay(this.day);
    for (const n of this.nations) this.stepNation(n);
    for (const n of this.npcs) this.stepNation(n);
  }

  private stepNation(n: NationState): void {
    const dt = 1 / DAYS_PER_YEAR;
    const fx = combineEffects(n.research.done);
    // 16/11: nação do mapa: o orçamento é por área (o `budget` em % sai dele) e a economia é a do cenário
    const onMap = !this.isNpc(n.slot);
    if (onMap) this.syncBudget(n);
    const b = n.budget;
    const totalSpendPct = spendPct(b);
    const diplo = this.diplomacy.growthEffects(n.slot);

    // --- crescimento real (efeitos anuais em p.p.)
    const growthFactors: Factor[] = [
      { key: 'trend', label: 'Tendência de referência', value: n.trendGrowthPct },
      { key: 'fiscal', label: 'Impulso fiscal (gasto vs. referência)', value: COEF.fiscalMultiplier * (totalSpendPct - n.base.totalSpendPct) },
      { key: 'tax', label: 'Carga tributária vs. referência', value: -COEF.taxDrag * (b.taxPct - n.base.taxPct) },
      { key: 'infra', label: 'Estoque de infraestrutura', value: COEF.infrastructureGrowth * (n.infrastructureIndex - 1) },
      { key: 'education', label: 'Capital humano (educação, com defasagem)', value: COEF.educationGrowth * (n.humanCapitalIndex - 1) },
      { key: 'stability', label: 'Instabilidade política', value: -COEF.instabilityDrag * Math.max(0, 40 - n.stability) },
      { key: 'tech', label: 'Pesquisas concluídas', value: fx.growthBonus },
      { key: 'trade', label: 'Acordos comerciais', value: diplo.trade },
      { key: 'sanctions', label: 'Sanções (sofridas e aplicadas)', value: diplo.sanctions },
    ];
    const shock = this.shockLevel();
    if (shock > 0.01) growthFactors.push({ key: 'nuclear', label: 'Choque global de lançamento nuclear', value: -NUCLEAR_SHOCK.growth * shock });
    // Grandes Projetos Nacionais prontos no teatro
    if (!this.isNpc(n.slot)) {
      const stats = this.theater?.stats?.(n.slot);
      if (stats) n.projects = (Object.keys(stats.buildings) as BuildingType[]).filter((t) => BUILDINGS[t].project && (stats.buildings[t] ?? 0) > 0);
      const g = (n.projects ?? []).reduce((s, t) => s + (BUILDINGS[t].project?.growth ?? 0), 0);
      if (g > 0) growthFactors.push({ key: 'projects', label: 'Grandes Projetos Nacionais', value: g });
    }
    const prevGrowth = n.realGrowthPct;
    n.realGrowthPct = clamp(sum(growthFactors), -15, 15);
    n.growthFactors = growthFactors.map((f) => ({ ...f, value: round2(f.value) }));

    // --- estoques de longo prazo
    if (onMap) {
      // índice de infraestrutura: segue o nível da área (100% → 1,0; 150% → 1,3) em uns dois meses de jogo
      const target = AREA_FX.infraIndexTarget(level(n.areas!, 'infrastructure') * ((n.areasCut?.infrastructure ?? n.areas!.infrastructure) / n.areas!.infrastructure));
      n.infrastructureIndex = clamp(n.infrastructureIndex + (target - n.infrastructureIndex) / 60, 0.5, 1.6);
    } else n.infrastructureIndex = clamp(n.infrastructureIndex + COEF.infrastructureAccumulation * (b.infrastructurePct - BASE_INFRASTRUCTURE_PCT) * dt, 0.5, 1.6);
    const eduTarget = b.educationPct / Math.max(0.5, n.referenceBudget.educationPct);
    n.humanCapitalIndex += ((clamp(eduTarget, 0.5, 1.5) - n.humanCapitalIndex) * dt) / COEF.educationLagYears;

    const pol = policyEffects(n.policies);
    const prevInflation = n.inflationPct;
    if (!onMap) {
      // --- inflação: âncora que converge para 3% + pressão do déficit e do aquecimento
      const years = this.day / DAYS_PER_YEAR;
      const anchor = COEF.inflationAnchor + (n.base.inflationPct - COEF.inflationAnchor) * Math.exp(-years / COEF.disinflationYears);
      const deficitExcess = Math.max(0, n.deficitPctGdp - Math.max(3, n.base.deficitPctGdp));
      const target = anchor + COEF.deficitInflation * deficitExcess + 0.3 * (n.realGrowthPct - n.trendGrowthPct) + pol.inflation + NUCLEAR_SHOCK.inflation * shock;
      n.inflationPct += (target - n.inflationPct) * Math.min(1, COEF.inflationAdjust * dt);

      // --- desemprego (Okun + reversão à taxa de referência)
      n.unemploymentPct = clamp(n.unemploymentPct + (-COEF.okun * (n.realGrowthPct - n.trendGrowthPct) + COEF.unemploymentReversion * (n.naturalUnemploymentPct - n.unemploymentPct)) * dt, 0.5, 50);

      // --- PIB nominal, contas públicas e dívida
      n.gdpUsd *= 1 + ((n.realGrowthPct + COEF.usdInflation) / 100) * dt;
    }
    this.recompute(n, dt);
    // --- caixa do país: receitas menos despesas do dia (NPCs: só o repasse, até o teto, como antes)
    // a pesquisa nacional do jogador sai do caixa, por dia, enquanto corre; sem saldo, ela espera (NPCs: sempre anda)
    let researchPaid = this.isNpc(n.slot);
    if (this.isNpc(n.slot)) n.works.fundUsd = Math.min(n.works.capUsd, n.works.fundUsd + n.works.capUsd / DAYS_PER_YEAR);
    else this.treasuryStep(n, diplo, (paid) => (researchPaid = paid));
    if (onMap) this.mapEconomy(n, diplo.sanctions);

    // --- opinião pública
    this.updateApproval(n);
    const stabilityTarget = clamp(30 + pol.stability + 0.7 * n.approval - Math.min(20, 0.3 * Math.max(0, n.inflationPct - 20)), 0, 100);
    n.stability += ((stabilityTarget - n.stability) * 1) / COEF.stabilityDays;

    // --- protesto: risco probabilístico com causas registradas
    if (n.approval < COEF.protestApprovalThreshold) {
      const chance = COEF.protestMaxDailyChance * ((COEF.protestApprovalThreshold - n.approval) / COEF.protestApprovalThreshold) * pol.protestMul;
      if (this.rng.next() < chance) {
        // delegacias cobrindo os bairros: protestos pesam até metade na estabilidade
        const policed = 1 - 0.5 * (this.theater?.stats?.(n.slot)?.services?.security ?? 0);
        n.approval = Math.max(0, n.approval - 2);
        n.stability = Math.max(0, n.stability - 4 * policed);
        const causes = [...n.approvalFactors]
          .filter((f) => f.value < 0)
          .sort((a, c) => a.value - c.value)
          .slice(0, 3);
        this.events.push({ type: 'protest', day: this.day, slot: n.slot, approval: round2(n.approval), causes });
      }
    }

    // --- pesquisa: com o dia pago pelo caixa, avança 1/prazo (no mapa, no ritmo da área Pesquisa)
    const cur = n.research.current;
    if (cur && researchPaid) {
      n.research.progress[cur] = Math.min(1, n.research.progress[cur] + (onMap ? AREA_FX.research(this.areaLevel(n.slot, 'research')) : 1) / techDays(cur));
      if (n.research.progress[cur] >= 1 - 1e-9) {
        n.research.progress[cur] = 1;
        n.research.done.push(cur);
        n.research.doneDay[cur] = this.day;
        n.research.current = null;
        this.events.push({ type: 'research_completed', day: this.day, slot: n.slot, techId: cur });
      }
    }

    // --- janelas de 30 dias de baixas/vitórias
    n.casualties30d.unshift(0);
    n.victories30d.unshift(0);
    n.casualties30d.length = Math.min(n.casualties30d.length, 30);
    n.victories30d.length = Math.min(n.victories30d.length, 30);

    // --- limiares (geram eventos uma vez ao cruzar)
    this.crossing(n, 'inflation', prevInflation, n.inflationPct, [10, 25]);
    this.crossing(n, 'growth', prevGrowth, n.realGrowthPct, [0]);

    if (this.day % HISTORY_EVERY_DAYS === 0) this.pushHistory(n);
    if (!this.isNpc(n.slot) && this.policiesActive) this.stepPolicies(n);
  }

  // ------------------------------------------------------------ decretos, facções e pedidos

  /** Decreta ou revoga. Revogar exige o tempo mínimo de vigência. */
  setDecree(slot: Slot, id: DecreeId, active: boolean): string | null {
    const n = this.nations.find((x) => x.slot === slot);
    if (!n) return 'Nação inválida';
    const p = (n.policies ??= createPolicies());
    const cur = p.decrees.find((d) => d.id === id);
    if (active) {
      if (cur) return 'Decreto já em vigor';
      p.decrees.push({ id, sinceDay: this.day });
      this.events.push({ type: 'policy', day: this.day, slot, text: `Decreto em vigor: ${DECREES[id].label} — ${DECREES[id].gain}; ${DECREES[id].cost}`, tone: 'info' });
    } else {
      if (!cur) return 'Decreto não está em vigor';
      const left = DECREE_MIN_DAYS - (this.day - cur.sinceDay);
      if (left > 0) return `O decreto precisa vigorar mais ${left} dias antes de ser revogado`;
      p.decrees = p.decrees.filter((d) => d.id !== id);
      this.events.push({ type: 'policy', day: this.day, slot, text: `Decreto revogado: ${DECREES[id].label}`, tone: 'info' });
    }
    return null;
  }

  /** Recusa o pedido de uma potência (custa relação) ou confirma que vai cumprir. */
  respondRequest(slot: Slot, accept: boolean): string | null {
    const n = this.nations.find((x) => x.slot === slot);
    const r = n?.policies?.request;
    if (!n || !r) return 'Nenhum pedido em aberto';
    if (accept) return null;
    this.diplomacy.adjustRelation(slot, r.from, REQUEST.relationDecline);
    this.events.push({ type: 'policy', day: this.day, slot, text: `Pedido recusado: ${countryOf(this, r.from)} não gostou (relação ${REQUEST.relationDecline})`, tone: 'bad' });
    n.policies!.request = null;
    n.policies!.nextRequestDay = this.day + REQUEST.gapDays;
    return null;
  }

  private stepPolicies(n: NationState): void {
    const p = (n.policies ??= createPolicies());
    const day = this.day;
    const stats = this.theater?.stats?.(n.slot) ?? null;
    p.favor = Math.max(0, p.favor - FACTION.favor / FACTION.favorDays);
    // satisfação: volta devagar a 50 e deriva com os decretos em vigor
    for (const id of FACTION_IDS) {
      const f = p.factions[id];
      let drift = (50 - f.satisfaction) * FACTION.drift * 0.1;
      for (const d of p.decrees) drift += DECREES[d.id].factions[id] ?? 0;
      const before = f.satisfaction;
      f.satisfaction = clamp(f.satisfaction + drift, 0, 100);
      if (before >= FACTION.unrestBelow && f.satisfaction < FACTION.unrestBelow)
        this.events.push({ type: 'policy', day, slot: n.slot, text: `${FACTIONS[id].label} em protesto: ${FACTIONS[id].unrest} até a satisfação voltar a ${FACTION.unrestBelow}`, tone: 'bad' });
      // exigência em curso: cumpriu, falhou ou o prazo venceu
      if (f.demand) {
        const st = this.demandStatus(n, f.demand.demand, stats);
        const due = day >= f.demand.dueDay;
        if (st === 'met' && (f.demand.demand.kind !== 'casualties_max' || due)) {
          f.satisfaction = clamp(f.satisfaction + FACTION.win, 0, 100);
          p.favor = Math.min(10, p.favor + FACTION.favor);
          this.theater?.grant?.(n.slot, FACTIONS[id].reward);
          this.events.push({ type: 'policy', day, slot: n.slot, text: `Exigência cumprida (${FACTIONS[id].label}): ${demandText(f.demand.demand)} (+aprovação e recursos no teatro)`, tone: 'good' });
          f.demand = null;
          f.nextDay = day + FACTION.gapDays;
        } else if (st === 'failed' || due) {
          f.satisfaction = clamp(f.satisfaction - FACTION.loss, 0, 100);
          this.events.push({ type: 'policy', day, slot: n.slot, text: `Exigência não cumprida (${FACTIONS[id].label}): ${demandText(f.demand.demand)}`, tone: 'bad' });
          f.demand = null;
          f.nextDay = day + FACTION.gapDays;
        }
      } else if (day >= f.nextDay) {
        if (FACTION_IDS.filter((o) => p.factions[o].demand).length >= FACTION.maxActive) {
          f.nextDay = day + FACTION.waitDays;
          continue;
        }
        // 16/11: exigências sobre o orçamento do país do mapa (Defesa em % de nível; ociosos em % dos cidadãos)
        const options = FACTIONS[id].demands({ refDefensePct: 100, naturalUnemploymentPct: MAP_IDLE_REF_PCT }).filter((d) => this.demandStatus(n, d, stats) !== 'met' && (stats || !needsTheater(d)));
        if (options.length) {
          const demand = options[Math.floor(this.rng.next() * options.length)]!;
          f.demand = { demand, startDay: day, dueDay: day + FACTION.deadlineDays };
          this.events.push({ type: 'policy', day, slot: n.slot, text: `Nova exigência (${FACTIONS[id].label}, prazo de ${FACTION.deadlineDays} dias): ${demandText(demand)}`, tone: 'info' });
        } else f.nextDay = day + FACTION.gapDays;
      }
    }
    // pedido de uma potência
    const r = p.request;
    if (r) {
      const st = this.requestStatus(n, r);
      if (st === 'met') {
        this.diplomacy.adjustRelation(n.slot, r.from, REQUEST.relationWin);
        const aid = CAIXA_DAYS.requestAid * n.dayUsd;
        n.works.fundUsd += aid;
        this.events.push({ type: 'policy', day, slot: n.slot, text: `Pedido cumprido (${countryOf(this, r.from)}): relação +${REQUEST.relationWin} e ajuda de US$ ${(aid / 1e6).toFixed(1).replace('.', ',')} mi no caixa`, tone: 'good' });
        p.request = null;
        p.nextRequestDay = day + REQUEST.gapDays;
      } else if (st === 'failed' || day >= r.dueDay) {
        this.diplomacy.adjustRelation(n.slot, r.from, REQUEST.relationLoss);
        this.events.push({ type: 'policy', day, slot: n.slot, text: `Pedido não cumprido (${countryOf(this, r.from)}): relação ${REQUEST.relationLoss}`, tone: 'bad' });
        p.request = null;
        p.nextRequestDay = day + REQUEST.gapDays;
      }
    } else if (day >= p.nextRequestDay) {
      const powers = [...this.npcs].filter((x) => this.diplomacy.knows(n.slot, x.slot) && !this.diplomacy.atWar(n.slot, x.slot)).sort((a, b) => b.gdpUsd - a.gdpUsd || a.slot - b.slot).slice(0, 3);
      const rivals = this.nations.filter((x) => x.slot !== n.slot && !this.diplomacy.atWar(n.slot, x.slot));
      if (!powers.length) {
        p.nextRequestDay = day + REQUEST.gapDays;
        return;
      }
      const from = powers[Math.floor(this.rng.next() * powers.length)]!.slot;
      const kinds: PowerRequest[] = [
        { kind: 'export_usd', usd: REQUEST.exportUsd, baseUsd: n.trade.exportsUsd },
        { kind: 'defense', pct: Math.min(150, Math.round(((n.areas?.defense ?? 100) + 15) / 10) * 10) },
        { kind: 'research', baseDone: n.research.done.length },
        ...rivals.map((x): PowerRequest => ({ kind: 'no_war', target: x.slot })),
      ];
      const request = kinds[Math.floor(this.rng.next() * kinds.length)]!;
      p.request = { from, request, startDay: day, dueDay: day + REQUEST.deadlineDays };
      this.events.push({ type: 'policy', day, slot: n.slot, text: `Novo pedido (${countryOf(this, from)}, prazo de ${REQUEST.deadlineDays} dias): ${requestText(request, (id) => countryOf(this, id))}`, tone: 'info' });
    }
  }

  /** Situação de uma exigência agora: cumprida, ainda em aberto ou já impossível. */
  demandStatus(n: NationState, d: Demand, stats: TheaterStats | null): 'met' | 'open' | 'failed' {
    const casualties = n.casualties30d.reduce((a, c) => a + c, 0);
    switch (d.kind) {
      case 'buildings':
        return stats && (stats.buildings[d.building] ?? 0) >= d.count ? 'met' : 'open';
      case 'army':
        return stats && stats.military >= d.count ? 'met' : 'open';
      case 'food':
        return stats && stats.food >= d.amount ? 'met' : 'open';
      case 'workers':
        return stats && stats.workers >= d.count ? 'met' : 'open';
      case 'casualties_max':
        return casualties > d.count ? 'failed' : 'met';
      case 'services': {
        const a = n.areas ?? clampAreas(undefined);
        return (a.education + a.health + a.social) / 3 >= 100 - 1e-9 ? 'met' : 'open';
      }
      case 'defense':
        return (n.areas?.defense ?? 100) >= d.pct - 1e-9 ? 'met' : 'open';
      case 'unemployment':
        return n.unemploymentPct <= d.pct ? 'met' : 'open';
    }
  }

  private requestStatus(n: NationState, r: RequestState): 'met' | 'open' | 'failed' {
    const q = r.request;
    switch (q.kind) {
      case 'export_usd':
        return n.trade.exportsUsd - q.baseUsd >= q.usd ? 'met' : 'open';
      case 'defense':
        return (n.areas?.defense ?? 100) >= q.pct - 1e-9 ? 'met' : 'open';
      case 'research':
        return n.research.done.length > q.baseDone ? 'met' : 'open';
      case 'no_war':
        if (this.diplomacy.atWar(n.slot, q.target)) return 'failed';
        return this.day >= r.dueDay ? 'met' : 'open';
    }
  }

  private updateApproval(n: NationState): void {
    const services = n.budget.educationPct + n.budget.healthPct + n.budget.socialPct;
    const casualties = sum(n.casualties30d.map((v) => ({ value: v })));
    const victories = sum(n.victories30d.map((v) => ({ value: v })));
    if (!this.isNpc(n.slot)) return this.updateMapApproval(n, casualties, victories);
    const factors: Factor[] = [
      { key: 'inflation', label: 'Inflação', value: clamp(COEF.approvalInflation * (n.inflationPct - COEF.inflationAnchor), -25, 5) },
      { key: 'unemployment', label: 'Desemprego acima da taxa de referência', value: clamp(COEF.approvalUnemployment * (n.unemploymentPct - n.naturalUnemploymentPct), -20, 8) },
      { key: 'services', label: 'Serviços públicos vs. referência', value: clamp(COEF.approvalServices * (services - n.base.servicesPct), -20, 15) },
      { key: 'tax', label: 'Impostos vs. referência', value: clamp(COEF.approvalTax * (n.budget.taxPct - n.base.taxPct), -20, 15) },
      { key: 'growth', label: 'Crescimento vs. tendência', value: clamp(COEF.approvalGrowth * (n.realGrowthPct - n.trendGrowthPct), -15, 10) },
      { key: 'casualties', label: 'Baixas militares (30 dias)', value: clamp(COEF.approvalCasualties * casualties, -15, 0) },
      { key: 'victories', label: 'Vitórias militares (30 dias)', value: clamp(COEF.approvalVictories * victories, 0, 8) },
      { key: 'sanctions', label: 'Sanções internacionais contra o país', value: Math.max(-10, DIPLO.sanctionsApproval * this.diplomacy.sanctionsAgainst(n.slot)) },
    ];
    const pol = policyEffects(n.policies);
    if (Math.abs(pol.approval) >= 0.01) factors.push({ key: 'policy', label: 'Decretos e facções', value: pol.approval });
    // lote 3: bairros ligados à estrada agradam; minas esquecidas depois da guerra assustam
    const stats = this.theater?.stats?.(n.slot);
    if (stats?.homes && stats.pavedHomes) factors.push({ key: 'paved', label: 'Bairros pavimentados', value: ROAD_APPROVAL.pavedMax * (stats.pavedHomes / stats.homes) });
    const svc = stats?.services;
    if (svc && svc.health + svc.education + svc.security > 0)
      factors.push({ key: 'services_coverage', label: 'Hospitais, escolas e delegacias cobrindo os bairros', value: SERVICES.approvalMax * (svc.health + svc.education + svc.security) });
    // rede elétrica: casas com luz agradam; bairros no escuro (apagão, estrada cortada) pesam mais
    if (stats?.homes && stats.litHomes !== undefined) {
      const lit = stats.litHomes / stats.homes;
      factors.push({ key: 'power', label: lit >= 0.999 ? 'Bairros com energia elétrica' : 'Bairros sem energia elétrica', value: POWER.approvalLit * lit - POWER.approvalDark * (1 - lit) });
    }
    if (stats?.leftoverMines) factors.push({ key: 'mines', label: 'Minas esquecidas no território', value: Math.max(-ROAD_APPROVAL.minesMax, -ROAD_APPROVAL.perMine * stats.leftoverMines) });
    const shock = this.shockLevel();
    if (shock > 0.01) factors.push({ key: 'nuclear', label: 'Medo e crise do lançamento nuclear', value: NUCLEAR_SHOCK.approval * shock });
    const target = clamp(COEF.approvalBase + sum(factors), 0, 100);
    const prev = n.approval;
    n.approval += (target - n.approval) / COEF.approvalDays;
    n.approvalFactors = factors.map((f) => ({ ...f, value: round2(f.value) }));
    this.crossing(n, 'approval', prev, n.approval, [30]);
  }

  /**
   * Aprovação do país do mapa (16/11): sai do que acontece no cenário. Impostos dos lotes, Assistência, serviços
   * cobrindo os bairros (pesam pelo nível da área), cidadãos ociosos, crescimento do PIB do cenário, contas sem pagar e
   * cortes, guerra (baixas e vitórias), sanções, decretos e facções, estradas, energia, minas e o choque nuclear.
   */
  private updateMapApproval(n: NationState, casualties: number, victories: number): void {
    const stats = this.theater?.stats?.(n.slot);
    const tax = stats?.economy?.zoning?.tax;
    const lv = (k: AreaKey) => this.areaLevel(n.slot, k);
    const factors: Factor[] = [];
    if (tax) factors.push({ key: 'tax', label: `Impostos dos lotes (média ${round1(averageTax(tax))}%)`, value: taxApproval(averageTax(tax)) });
    factors.push({ key: 'social', label: `Assistência e administração (${Math.round(lv('social') * 100)}%)`, value: AREA_FX.socialApproval(lv('social')) });
    const svc = stats?.services;
    if (svc && svc.health + svc.education + svc.security > 0)
      factors.push({ key: 'services_coverage', label: 'Hospitais, escolas e delegacias cobrindo os bairros', value: MAP_APPROVAL.servicePerArea * (svc.health * lv('health') + svc.education * lv('education') + svc.security * lv('security')) });
    if (this.day >= MAP_APPROVAL.idleFromDay && (stats?.citizens ?? 0) >= MAP_APPROVAL.idleMin && stats?.citizens) factors.push({ key: 'idle', label: 'Cidadãos sem trabalho', value: -Math.min(MAP_APPROVAL.idleMax, MAP_APPROVAL.idleWeight * ((stats.idle ?? 0) / stats.citizens)) });
    if (Math.abs(n.realGrowthPct) >= 0.5) factors.push({ key: 'growth', label: 'Economia do cenário (PIB nos últimos 30 dias)', value: clamp(MAP_APPROVAL.growth * n.realGrowthPct, -6, 4) });
    if ((n.works.shortUsd ?? 0) > 0) factors.push({ key: 'unpaid', label: 'Contas do dia sem pagar', value: -MAP_APPROVAL.unpaid });
    else if (n.areasCut) factors.push({ key: 'cuts', label: 'Cortes no orçamento por falta de caixa', value: -MAP_APPROVAL.cuts });
    factors.push(
      { key: 'casualties', label: 'Baixas militares (30 dias)', value: clamp(COEF.approvalCasualties * casualties, -15, 0) },
      { key: 'victories', label: 'Vitórias militares (30 dias)', value: clamp(COEF.approvalVictories * victories, 0, 8) },
    );
    const sanctions = DIPLO.sanctionsApproval * this.diplomacy.sanctionsAgainst(n.slot);
    if (sanctions < -0.01) factors.push({ key: 'sanctions', label: 'Sanções internacionais contra o país', value: Math.max(-10, sanctions) });
    const pol = policyEffects(n.policies);
    if (Math.abs(pol.approval) >= 0.01) factors.push({ key: 'policy', label: 'Decretos e facções', value: pol.approval });
    if (stats?.homes && stats.pavedHomes) factors.push({ key: 'paved', label: 'Bairros pavimentados', value: ROAD_APPROVAL.pavedMax * (stats.pavedHomes / stats.homes) });
    if (stats?.homes && stats.litHomes !== undefined) {
      const lit = stats.litHomes / stats.homes;
      factors.push({ key: 'power', label: lit >= 0.999 ? 'Bairros com energia elétrica' : 'Bairros sem energia elétrica', value: POWER.approvalLit * lit - POWER.approvalDark * (1 - lit) });
    }
    if (stats?.leftoverMines) factors.push({ key: 'mines', label: 'Minas esquecidas no território', value: Math.max(-ROAD_APPROVAL.minesMax, -ROAD_APPROVAL.perMine * stats.leftoverMines) });
    // gemas (2.5.0): o jade emprega; o diamante agrada ou divide conforme a renda chega (ou não) às regiões
    const gems = stats?.gems;
    if (gems?.jadeWorkers) factors.push({ key: 'jade_jobs', label: 'Empregos nas pedreiras de jade', value: Math.min(MAP_APPROVAL.jadeMax, MAP_APPROVAL.jadePerWorker * gems.jadeWorkers) });
    if (gems?.diamondMines) {
      const social = lv('social');
      if (social >= MAP_APPROVAL.diamondSocial.shared - 1e-9)
        factors.push({ key: 'diamond_shared', label: 'Renda do diamante distribuída às regiões', value: Math.min(MAP_APPROVAL.diamondMax.shared, MAP_APPROVAL.diamondShared * gems.diamondMines) });
      else if (social < MAP_APPROVAL.diamondSocial.concentrated - 1e-9)
        factors.push({ key: 'diamond_concentrated', label: 'Concentração da renda do diamante (Assistência baixa)', value: -Math.min(MAP_APPROVAL.diamondMax.concentrated, MAP_APPROVAL.diamondConcentrated * gems.diamondMines) });
    }
    const shock = this.shockLevel();
    if (shock > 0.01) factors.push({ key: 'nuclear', label: 'Medo e crise do lançamento nuclear', value: NUCLEAR_SHOCK.approval * shock });
    const target = clamp(COEF.approvalBase + sum(factors), 0, 100);
    const prev = n.approval;
    n.approval += (target - n.approval) / COEF.approvalDays;
    n.approvalFactors = factors.filter((f) => Math.abs(f.value) >= 0.005).map((f) => ({ ...f, value: round2(f.value) }));
    this.crossing(n, 'approval', prev, n.approval, [30]);
  }

  /** Receita a mais dos Grandes Projetos (16/11: o antigo "+p.p. de crescimento") e do Centro Financeiro. */
  private incomeMul(n: NationState): number {
    const ps = n.projects ?? [];
    return 1 + ps.reduce((a, t) => a + (BUILDINGS[t].project?.growth ?? 0) * PROJECT_FX.incomePerGrowth, 0) + (ps.includes('financial_center') ? PROJECT_FX.financialIncomeBonus : 0);
  }

  /**
   * Caixa do dia da nação do mapa: receitas e despesas do cenário com as áreas do orçamento. Se o dia não fecha, as
   * áreas são cortadas por igual (até 50%) e o aviso diz quais; o caixa nunca fica negativo (o que faltar fica sem
   * pagar e pesa na aprovação).
   */
  private treasuryStep(n: NationState, diplo: { trade: number; sanctions: number }, setPaid: (paid: boolean) => void): void {
    const inputs = smoothProduction(n.works, this.theater?.stats?.(n.slot)?.economy ?? null);
    const areas = (n.areas ??= clampAreas(undefined));
    const ctx = {
      scale: 1,
      productivity: clamp(n.infrastructureIndex * n.humanCapitalIndex - 1, -0.4, 0.6),
      tradeGrowthPct: diplo.trade,
      // evento global (23/11): preços no caixa e custo da energia
      priceMul: globalFx(this.globalEvents).priceMul,
      energyMul: globalFx(this.globalEvents).energyCostMul,
      // sanções sofridas: cada ponto de "crescimento" perdido tira 10% da receita (até 40%)
      // decretos com inflação (economia de guerra): cada ponto tira 5% da receita
      incomeMul: this.incomeMul(n) * (1 - Math.min(0.4, Math.max(0, -diplo.sanctions) * 0.1)) * (1 - 0.05 * Math.max(0, policyEffects(n.policies).inflation)),
      ...(n.works.tradePending ? { trade: n.works.tradePending } : {}),
      // missões diplomáticas ativas: custo por dia, no caixa (antes eram % de um PIB fictício)
      extra: (() => {
        const c = this.diplomacy.costCounts(n.slot);
        return [
          { key: 'missions', label: 'Missões diplomáticas', usd: c.missions * DIPLO.missionDayUsd },
          { key: 'alliances', label: 'Alianças com países de fora', usd: c.alliances * DIPLO.allianceDayUsd },
        ];
      })(),
    };
    n.works.tradePending = undefined;
    const cur = n.research.current;
    let eff: Areas = areas;
    let day = treasuryDay(inputs, { ...ctx, areas: eff });
    if (n.works.fundUsd + day.net < 0) {
      for (let f = 0.9; f >= 0.3 - 1e-9; f -= 0.1) {
        eff = Object.fromEntries(AREA_KEYS.map((k) => [k, Math.max(50, Math.min(areas[k], Math.round(areas[k] * f)))])) as Areas;
        day = treasuryDay(inputs, { ...ctx, areas: eff });
        if (n.works.fundUsd + day.net >= 0) break;
      }
    }
    const cut = AREA_KEYS.filter((k) => eff[k] < areas[k]);
    const wasCut = !!n.areasCut;
    n.areasCut = cut.length ? (Object.fromEntries(cut.map((k) => [k, eff[k]])) as Partial<Areas>) : undefined;
    if (n.areasCut && !wasCut)
      this.events.push({ type: 'policy', day: this.day, slot: n.slot, text: `Caixa sem saldo para o dia: o orçamento cortou ${cut.map((k) => AREA_LABEL[k]).join(', ')} até fechar a conta`, tone: 'bad' });
    n.research.usdScale = 1;
    let paid = false;
    if (cur) {
      // a pesquisa custa por dia o preço da tecnologia × o nível da área Pesquisa (mais verba, mais rápida)
      const cost = Math.round(techDailyUsd(cur) * level(eff, 'research'));
      if (n.works.fundUsd + day.net >= cost) {
        day.expense.push({ key: 'research', label: `Pesquisa: ${techLabel(cur, this.greatWar)} (${eff.research}%)`, usd: cost });
        day.net -= cost;
        n.research.invested[cur] = (n.research.invested[cur] ?? 0) + cost;
        paid = true;
      }
    }
    n.research.stalled = !!cur && !paid;
    setPaid(paid);
    n.works.today = day;
    const after = n.works.fundUsd + day.net;
    n.works.shortUsd = after < 0 ? Math.round(-after) : undefined;
    n.works.fundUsd = Math.max(0, after);
  }

  /**
   * PIB, crescimento, desemprego e contas do país do mapa (16/11): o PIB é o valor do que o cenário produz por dia
   * (coletas, indústrias e a produção privada dos lotes) × 365; cresce porque a cidade cresce.
   */
  private mapEconomy(n: NationState, sanctions: number): void {
    const t = n.works.today;
    const stats = this.theater?.stats?.(n.slot);
    const line = (k: string) => t?.income.find((l) => l.key === k)?.usd ?? 0;
    const z = stats?.economy?.zoning;
    const lots = z ? (['res', 'com', 'ind'] as const).reduce((a, k) => a + z.base[k] * TREASURY.lotTax[k] * MAP_GDP_LOT_OUTPUT, 0) * this.incomeMul(n) : 0;
    const target = (line('production') + line('productivity') + lots) * DAYS_PER_YEAR;
    if (!n.gdpSlowUsd || n.gdpUsd <= 0) {
      n.gdpUsd = target;
      n.gdpSlowUsd = target;
      n.gdpFirstUsd ??= target;
    } else {
      n.gdpUsd += (target - n.gdpUsd) * 0.2;
      n.gdpSlowUsd += (n.gdpUsd - n.gdpSlowUsd) / HISTORY_EVERY_DAYS;
    }
    n.realGrowthPct = n.gdpSlowUsd > 0 ? clamp((n.gdpUsd / n.gdpSlowUsd - 1) * 100, -15, 15) : 0;
    n.trendGrowthPct = 0;
    n.growthFactors = [{ key: 'map', label: 'PIB do cenário vs. a média dos últimos 30 dias', value: round2(n.realGrowthPct) }];
    if (sanctions < -0.01) n.growthFactors.push({ key: 'sanctions', label: `Sanções: receita ${Math.round(Math.min(0.4, -sanctions * 0.1) * 100)}% menor`, value: round2(sanctions) });
    if (stats?.citizens) n.unemploymentPct = round2(((stats.idle ?? 0) / stats.citizens) * 100);
    if (stats?.citizens !== undefined) n.population = stats.citizens + stats.military;
    if (t) {
      n.revenueUsd = t.income.reduce((a, l) => a + l.usd, 0) * DAYS_PER_YEAR;
      n.spendingUsd = t.expense.reduce((a, l) => a + l.usd, 0) * DAYS_PER_YEAR;
      n.deficitPctGdp = n.gdpUsd > 0 ? ((n.spendingUsd - n.revenueUsd) / n.gdpUsd) * 100 : 0;
    }
    if (this.day === 1 || n.history.length === 0) this.pushHistory(n);
  }

  /** Recalcula fluxos anuais e a logística do teatro a partir do orçamento e do PIB atuais. */
  private recompute(n: NationState, _dt: number): void {
    const b = n.budget;
    const onMap = !this.isNpc(n.slot);
    // no mapa, receita, despesa e saldo saem do caixa do dia (`mapEconomy`)
    if (!onMap) {
      n.revenueUsd = (b.taxPct / 100) * n.gdpUsd;
      n.spendingUsd = ((spendPct(b) + this.diplomacy.costPct(n.slot)) / 100) * n.gdpUsd;
      n.deficitPctGdp = ((n.spendingUsd - n.revenueUsd) / n.gdpUsd) * 100;
    }
    const fx = combineEffects(n.research.done);
    const gdpFor = (_x: NationState) => COEF.parityGdpUsd;
    const defenseBn = ((b.defensePct / 100) * gdpFor(n)) / 1e9;
    // base dos preços em US$ (estradas, pesquisas militares, eras, Grandes Projetos, taxas de obra) e dos gastos de
    // governo medidos em dias (`CAIXA_DAYS`): fixa e igual para todos no mapa (16/11; antes seguia a verba de
    // infraestrutura, e subir o orçamento encarecia tudo)
    n.dayUsd = Math.round(PRICE_BASE_USD / DAYS_PER_YEAR);
    n.works.capUsd = onMap ? PRICE_BASE_USD : Math.round((b.infrastructurePct / 100) * gdpFor(n) * WORKS_SHARE_OF_INFRA);
    if (this.isNpc(n.slot) && n.works.fundUsd > n.works.capUsd) n.works.fundUsd = n.works.capUsd;
    n.allianceAidPerSec = this.diplomacy.allianceAid(n.slot, gdpFor);
    n.theaterSupplyPerSec = theaterSupply(defenseBn) * fx.theaterSupplyMul + n.allianceAidPerSec;
  }

  private crossing(n: NationState, indicator: 'inflation' | 'approval' | 'growth', before: number, after: number, thresholds: number[]): void {
    for (const t of thresholds) {
      if (before < t && after >= t) this.events.push({ type: 'threshold', day: this.day, slot: n.slot, indicator, value: round2(after), threshold: t, direction: 'up' });
      else if (before >= t && after < t) this.events.push({ type: 'threshold', day: this.day, slot: n.slot, indicator, value: round2(after), threshold: t, direction: 'down' });
    }
  }

  private pushHistory(n: NationState): void {
    n.history.push({
      day: this.day,
      gdpUsd: Math.round(n.gdpUsd),
      growthPct: round2(n.realGrowthPct),
      inflationPct: round2(n.inflationPct),
      unemploymentPct: round2(n.unemploymentPct),
      deficitPctGdp: round2(n.deficitPctGdp),
      approval: round2(n.approval),
    });
    if (n.history.length > HISTORY_MAX_POINTS) n.history.shift();
  }
}

// ------------------------------------------------------------ criação a partir dos dados de referência

export function createNation(slot: Slot, countryId: string, neutral = false): NationState {
  const ref = countryReference(countryId);
  const estimated: ReferenceKey[] = [];
  const pick = (key: ReferenceKey, fallback: number): number => {
    // 16/11: nação do mapa começa com os valores neutros, iguais para todos
    if (neutral) return key in NEUTRAL_NATION ? NEUTRAL_NATION[key as keyof typeof NEUTRAL_NATION] : fallback;
    const v = ref.values[key].value;
    if (v === null || !Number.isFinite(v)) {
      estimated.push(key);
      return fallback;
    }
    return v;
  };
  // PIB e população são indispensáveis; sem eles usamos uma escala neutra declarada
  const gdpUsd = pick('gdpUsd', 1e12);
  const population = pick('population', 50e6);
  const growth = clamp(pick('gdpGrowthPct', FALLBACKS.gdpGrowthPct), COEF.trendGrowthRange[0], COEF.trendGrowthRange[1]);
  const inflation = pick('inflationPct', FALLBACKS.inflationPct);
  const unemployment = pick('unemploymentPct', FALLBACKS.unemploymentPct);
  const revenuePct = pick('govRevenuePctGdp', FALLBACKS.govRevenuePctGdp);
  const expensePct = pick('govExpensePctGdp', FALLBACKS.govExpensePctGdp);
  const defensePct = pick('militaryPctGdp', FALLBACKS.militaryPctGdp);
  const educationPct = pick('educationPctGdp', FALLBACKS.educationPctGdp);
  const healthPct = pick('healthPctGdp', FALLBACKS.healthPctGdp);
  const researchPct = pick('researchPctGdp', FALLBACKS.researchPctGdp) * PUBLIC_RESEARCH_SHARE;

  // "social" fecha a despesa total de referência (descontados juros estimados e demais rubricas)
  // 02/11: sem dívida pública (todos começam iguais); os juros que a despesa real incluía ficam no "social"
  const named = defensePct + educationPct + healthPct + BASE_INFRASTRUCTURE_PCT + researchPct;
  const socialPct = clamp(expensePct - named, 2, 40);
  const modelSpend = named + socialPct;

  // Receita/despesa do WDI cobrem só o governo central, enquanto saúde e educação cobrem todos
  // os níveis de governo. A receita do modelo é ajustada para preservar o déficit observado
  // (despesa − receita do governo central); sem dado de receita, presume-se déficit de 3%.
  let taxPct: number;
  let taxAdjustmentPct = 0;
  if (neutral || estimated.includes('govRevenuePctGdp')) {
    taxPct = modelSpend - FALLBACK_DEFICIT_PCT;
  } else {
    // saldo do governo geral (FMI) quando houver; senão despesa − receita
    const balance = countryReference(countryId).values.govBalancePctGdp.value;
    const observedDeficit = balance !== null ? -balance : estimated.includes('govExpensePctGdp') ? FALLBACK_DEFICIT_PCT : expensePct - revenuePct;
    taxPct = modelSpend - observedDeficit;
    taxAdjustmentPct = taxPct - revenuePct;
  }

  const budget = clampBudget({
    taxPct,
    defensePct,
    educationPct,
    healthPct,
    infrastructurePct: BASE_INFRASTRUCTURE_PCT,
    researchPct,
    socialPct,
  });
  const progress = Object.fromEntries(TECH_IDS.map((id) => [id, 0])) as Record<TechId, number>;
  return {
    slot,
    countryId,
    population,
    // nação do mapa: o PIB nasce no 1º dia, do que o cenário produz (`mapEconomy`)
    gdpUsd: neutral ? 0 : gdpUsd,
    realGrowthPct: growth,
    trendGrowthPct: growth,
    inflationPct: inflation,
    unemploymentPct: unemployment,
    naturalUnemploymentPct: unemployment,
    budget,
    referenceBudget: { ...budget },
    revenueUsd: 0,
    spendingUsd: 0,
    dayUsd: 0,
    deficitPctGdp: 0,
    infrastructureIndex: 1,
    humanCapitalIndex: 1,
    approval: COEF.approvalBase,
    approvalFactors: [],
    stability: 60,
    growthFactors: [],
    trade: { exportsUsd: 0, importsUsd: 0, freightUsd: 0 },
    research: { current: null, progress, done: [], invested: Object.fromEntries(TECH_IDS.map((id) => [id, 0])) as Record<TechId, number>, idleUsd: 0, doneDay: {} },
    works: { fundUsd: 0, capUsd: 0, spentUsd: 0, ledger: [] },
    ...(neutral ? { areas: clampAreas(undefined) } : {}),
    policies: createPolicies(),
    theaterSupplyPerSec: 0,
    allianceAidPerSec: 0,
    casualties30d: [0],
    victories30d: [0],
    estimatedFields: estimated,
    taxAdjustmentPct: round2(taxAdjustmentPct),
    history: [],
    base: {
      inflationPct: inflation,
      growthPct: growth,
      taxPct: budget.taxPct,
      servicesPct: budget.educationPct + budget.healthPct + budget.socialPct,
      totalSpendPct: spendPct(budget),
      deficitPctGdp: 0,
    },
  };
}


export function clampBudget(b: Budget): Budget {
  return {
    taxPct: clamp(b.taxPct, ...LIMITS.taxPct),
    defensePct: clamp(b.defensePct, ...LIMITS.defensePct),
    educationPct: clamp(b.educationPct, ...LIMITS.categoryPct),
    healthPct: clamp(b.healthPct, ...LIMITS.categoryPct),
    infrastructurePct: clamp(b.infrastructurePct, ...LIMITS.categoryPct),
    researchPct: clamp(b.researchPct, ...LIMITS.researchPct),
    socialPct: clamp(b.socialPct, ...LIMITS.categoryPct),
  };
}

export function spendPct(b: Budget): number {
  return b.defensePct + b.educationPct + b.healthPct + b.infrastructurePct + b.researchPct + b.socialPct;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function sum(fs: { value: number }[]): number {
  return fs.reduce((s, f) => s + f.value, 0);
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Exigência que só se mede no teatro (sem teatro ligado, não é sorteada). */
function needsTheater(d: Demand): boolean {
  return d.kind === 'buildings' || d.kind === 'army' || d.kind === 'food' || d.kind === 'workers';
}

function countryOf(sim: NationalSimulation, id: number): string {
  const c = sim.nation(id)?.countryId ?? '';
  return countryName(c);
}

/** Peso do dia novo na média da produção (`WorksFund.prodAvg`): ~7 dias para assentar. */
export const PROD_SMOOTH = 0.15;

/** Troca a produção do instante pela média móvel guardada na nação (e atualiza a média). */
export function smoothProduction(works: WorksFund, inputs: TreasuryInputs | null): TreasuryInputs | null {
  if (!inputs) return null;
  const avg = (works.prodAvg ??= { ...inputs.production });
  const out: Partial<Record<ResourceType, number>> = {};
  for (const r of new Set([...Object.keys(avg), ...Object.keys(inputs.production)]) as Set<ResourceType>) {
    const v = (avg[r] ?? 0) + ((inputs.production[r] ?? 0) - (avg[r] ?? 0)) * PROD_SMOOTH;
    if (v > 1e-4) out[r] = Math.round(v * 1e4) / 1e4;
  }
  works.prodAvg = out;
  return { ...inputs, production: { ...out } };
}
