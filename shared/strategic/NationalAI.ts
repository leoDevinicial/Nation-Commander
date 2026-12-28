import type { Slot } from '../sim/types.ts';
import type { NationalSimulation } from './NationalSimulation.ts';
import { AREA_LIMITS, DEFAULT_AREAS, type Areas } from './areas.ts';
import { researchBlocker, techKnowledge, TECH_IDS, type TechId } from './technologies.ts';

/** Conhecimento que a IA não gasta na pesquisa nacional (fica para as pesquisas militares do teatro). */
const AI_KNOWLEDGE_RESERVE = 20;
/** Pesquisas de base antes de a IA da Grande Guerra juntar conhecimento para a aviação. */
const AI_1914_BASE_TECHS = 4;
import { DIPLO, MONEY_GIFT, type DiplomaticAction } from './Diplomacy.ts';

/** Ajuda da IA a aliados (23/11): socorre quem tem menos de 40% do caixa dela, com 15% do caixa por revisão. */
export const AI_ALLY_AID = { poorShare: 0.4, giveShare: 0.15 };
import type { DecreeId } from './policies.ts';
import { INFRA_GATE_MIN } from '../sim/upgrades.ts';

/** Ordem de pesquisa da IA: primeiro o que ajuda no teatro, depois a economia. */
const AI_RESEARCH_ORDER: TechId[] = [
  'logistics',
  // 03/11: a eólica cedo (o carvão das térmicas acaba); depois o que a IA tática constrói no meio da partida
  'wind_power',
  'agricultural_mechanization',
  'territorial_administration',
  'mechanized_extraction',
  // 3.6.0: refino (pede a siderurgia) mais cedo, para a Refinaria mover os veículos e a termelétrica converter para o Combustível
  'steelmaking',
  'oil_refining',
  'foreign_trade',
  'urban_planning',
  'air_defense',
  'rapid_training',
  'public_security',
  'public_health',
  'digital_comms',
  'naval_logistics',
  'naval_warfare',
  'road_engineering',
  'higher_education',
  'composite_armor',
  'military_aviation',
  'guided_munitions',
  'advanced_drilling',
  'modular_construction',
  'solar_power',
  'sensor_optics',
  'automation',
  'efficient_propulsion',
  'nuclear_power',
  'financial_markets',
];

/**
 * Governo controlado pela IA. Revisa o orçamento uma vez por mês com regras explícitas e
 * limitadas — nada de recursos ocultos: usa os mesmos comandos do jogador.
 */
/** Com a força aérea e os mísseis na dificuldade: munição guiada e mísseis vêm primeiro. */
const AI_MILITARY_FIRST: TechId[] = ['logistics', 'digital_comms', 'military_aviation', 'guided_munitions', 'ballistic_missiles'];

/** Arquipélago (03/11): Porto (Logística naval) e escolta (Guerra naval) logo no começo. */
const AI_NAVAL_FIRST: TechId[] = ['naval_logistics', 'logistics', 'wind_power', 'naval_warfare'];

/** Petróleo no mar (3.6.0): com campos no mapa, o Porto entra depois destas primeiras pesquisas da economia. */
const AI_SEA_OIL_TECHS = 3;
/** Pesquisas prontas antes de a IA guardar conhecimento para o Refino de petróleo (3.6.0). */
const AI_REFINING_TECHS = 5;

/** Dia (1 dia = 1 s de partida) a partir do qual o governo da IA puxa o índice de infraestrutura. */
export const AI_INFRA_FROM_DAY = 720;

export class NationalAI {
  constructor(
    readonly slot: Slot,
    /** Prioriza as pesquisas que liberam ataques aéreos e mísseis (dificuldade Difícil ou Brutal). */
    private readonly militaryFirst = false,
    /**
     * Orçamento de defesa desejado, em múltiplos do de referência (dificuldade): a defesa rende os suprimentos do
     * teatro. Sobe 0,2 ponto por mês, só com o déficit sob controle.
     */
    private readonly defenseMul = 1,
    /** Mapa em ilhas (Arquipélago): sem Porto não há como chegar ao inimigo, então a marinha vem cedo. */
    private readonly naval = false,
    /** O mapa tem campos de petróleo no mar (3.6.0): o Porto abre a plataforma. */
    private readonly seaOil = false,
  ) {}

  /** Defesa que a IA busca com folga no caixa (dificuldade): Fácil e Normal 100%, Difícil 150%, Brutal 200%+. */
  get defenseTarget(): number {
    return Math.round(100 * this.defenseMul);
  }

  /** Teto da defesa da IA (sob ataque sobe até aqui): 150% ou a da dificuldade, o que for maior. */
  get defenseMax(): number {
    return Math.max(AREA_LIMITS[1], this.defenseTarget);
  }

  /**
   * Retorna as áreas do orçamento a aplicar (ou null para manter) e a pesquisa desejada. 16/11: as mesmas regras do
   * jogador, sobre o caixa do país do mapa (não há mais déficit fictício): com o caixa apertado ou cortes, alivia
   * Assistência, Segurança e Pesquisa; com folga, sobe a Defesa até a da dificuldade, a Infraestrutura até o índice
   * passar a exigência do QG alto e a Assistência quando a aprovação cai.
   */
  think(sim: NationalSimulation): { areas: Areas | null; research: TechId | null | undefined; diplomacy: DiplomaticAction[]; decrees: { id: DecreeId; active: boolean }[] } {
    const n = sim.nation(this.slot);
    if (!n) return { areas: null, research: undefined, diplomacy: [], decrees: [] };
    const a: Areas = { ...DEFAULT_AREAS, ...n.areas };
    const before = JSON.stringify(a);
    const step = (k: keyof Areas, d: number, min: number, max: number) => (a[k] = Math.max(min, Math.min(max, a[k] + d)));
    const today = n.works.today;
    const spend = today ? today.expense.reduce((x, l) => x + l.usd, 0) : 0;
    const net = today?.net ?? 0;
    // aperto: o dia não fecha e o caixa dura menos de 2 minutos, ou o orçamento já está sendo cortado
    const tight = !!n.areasCut || (net < 0 && n.works.fundUsd < -net * 120);
    // folga: o dia rende ou o caixa paga uns 5 minutos de despesas
    const comfy = !tight && (net > 0 || n.works.fundUsd > spend * 300);
    const infraLow = sim.day >= AI_INFRA_FROM_DAY && n.infrastructureIndex < INFRA_GATE_MIN + 0.05;
    if (tight) {
      step('social', -10, 80, 150);
      step('security', -10, 80, 150);
      step('research', -10, 80, 150);
      if (!infraLow) step('infrastructure', -10, 90, 150);
      if (a.defense > 100) step('defense', -10, 100, this.defenseMax);
    } else if (comfy) {
      if (a.defense < this.defenseTarget) step('defense', 10, 50, this.defenseTarget);
      if (infraLow) step('infrastructure', 10, 50, 140);
      else if (n.infrastructureIndex > INFRA_GATE_MIN + 0.1 && a.infrastructure > 110) step('infrastructure', -10, 110, 150);
      if (n.approval < 45) step('social', 10, 50, 130);
      if (a.research < 100) step('research', 10, 50, 100);
    }
    // aprovação baixa: Assistência mesmo sem folga (a queda de governo custa mais que o caixa)
    if (n.approval < 35 && !tight) step('social', 10, 50, 130);
    // sob pressão militar: defesa primeiro
    const casualties = n.casualties30d.reduce((x, c) => x + c, 0);
    if (casualties >= 5 && !tight) step('defense', 10, 50, this.defenseMax);
    const areas = JSON.stringify(a) !== before ? a : null;

    let research: TechId | null | undefined;
    if (!n.research.current) {
      // a primeira da lista cujos pré-requisitos já estão prontos (mesma regra do jogador)
      // 02/11: a pesquisa nacional custa conhecimento; a IA guarda uma reserva para as pesquisas militares do teatro
      const kp = sim.theaterKnowledge(n.slot);
      const era = sim.theaterEra(n.slot);
      const ready = (t: TechId) =>
        researchBlocker(t, n.research.done, { ...(era !== null ? { era } : {}), epoch: sim.greatWar }) === null &&
        (kp === null || (n.research.kpPaid ?? []).includes(t) || kp >= techKnowledge(t, sim.greatWar) + AI_KNOWLEDGE_RESERVE);
      // Grande Guerra: a aviação não tem pré-requisito; com a base da economia pronta, guarda o conhecimento
      // para ela em vez de gastar em pesquisas baratas (senão nunca junta o bastante e a partida acaba sem aviões)
      const saving = sim.greatWar && this.militaryFirst && n.research.done.length >= AI_1914_BASE_TECHS && !n.research.done.includes('military_aviation');
      // 1939 (25/12): pelo mesmo motivo, guarda o conhecimento para a Base de Foguetes V-2
      const rocket = (['steelmaking', 'guided_munitions', 'ballistic_missiles'] as const).find((t) => !n.research.done.includes(t));
      // país cercado de mar (26/12): o Porto antes de tudo. No Difícil o conhecimento ia para as pesquisas de tropa e depois para a
      // aviação, e a IA passava a partida com 25 tropas em casa e nenhum navio
      if (sim.greatWar && this.naval && !n.research.done.includes('naval_logistics')) research = ready('naval_logistics') ? 'naval_logistics' : null;
      else if (saving) research = ready('military_aviation') ? 'military_aviation' : null;
      // refino (3.6.0): custa o dobro das pesquisas simples e ficava sempre para depois; com a base pronta, junta o conhecimento para ele
      else if (!sim.greatWar && !this.militaryFirst && n.research.done.length >= AI_REFINING_TECHS && n.research.done.includes('steelmaking') && !n.research.done.includes('oil_refining'))
        research = ready('oil_refining') ? 'oil_refining' : null;
      else if (sim.greatWar === 2 && this.militaryFirst && rocket) research = ready(rocket) ? rocket : null;
      else
        research =
          (this.naval ? AI_NAVAL_FIRST.find(ready) : undefined) ?? (this.seaOil && n.research.done.length >= AI_SEA_OIL_TECHS && ready('naval_logistics') ? ('naval_logistics' as const) : undefined) ?? (this.militaryFirst ? AI_MILITARY_FIRST.find(ready) : undefined) ?? AI_RESEARCH_ORDER.find(ready) ?? TECH_IDS.find(ready) ?? null;
    }
    return { areas, research, diplomacy: this.diplomacy(sim), decrees: this.decrees(sim, n) };
  }

  /**
   * Decretos pela mesma regra do jogador: em guerra, economia de guerra e (com aprovação folgada)
   * alistamento; lei marcial se a estabilidade desabar. Com a aprovação baixa, revoga o que pesa nela.
   */
  private decrees(sim: NationalSimulation, n: NonNullable<ReturnType<NationalSimulation['nation']>>): { id: DecreeId; active: boolean }[] {
    const on = new Set((n.policies?.decrees ?? []).map((d) => d.id));
    const out: { id: DecreeId; active: boolean }[] = [];
    const atWar = sim.nations.some((x) => x.slot !== this.slot && sim.diplomacy.atWar(this.slot, x.slot));
    if (atWar && !on.has('war_economy')) out.push({ id: 'war_economy', active: true });
    if (atWar && !on.has('conscription') && n.approval > 52) out.push({ id: 'conscription', active: true });
    if (!on.has('martial_law') && n.stability < 25) out.push({ id: 'martial_law', active: true });
    if (n.approval < 35) for (const id of ['conscription', 'rationing'] as const) if (on.has(id)) out.push({ id, active: false });
    if (on.has('martial_law') && n.stability > 45) out.push({ id: 'martial_law', active: false });
    if (on.has('war_economy') && !atWar) out.push({ id: 'war_economy', active: false });
    return out;
  }

  /**
   * Política externa, sob as mesmas regras de informação do jogador: só negocia com quem conhece
   * e abre missões de contato (com custo e prazo) para os demais. Comércio com todos que
   * aceitarem, missões com as três maiores economias conhecidas, aliança quando a relação
   * permitir e pedidos de sanção contra quem está em guerra com ela.
   */
  private diplomacy(sim: NationalSimulation): DiplomaticAction[] {
    const d = sim.diplomacy;
    const me = this.slot;
    const out: DiplomaticAction[] = [];
    const npcs = [...sim.npcs].sort((a, b) => b.gdpUsd - a.gdpUsd || a.slot - b.slot);
    const known = npcs.filter((n) => d.knows(me, n.slot));
    const pending = [...d.pendingContacts.keys()].filter((k) => k.startsWith(`${me}>`)).length;
    for (const n of npcs.filter((x) => !d.knows(me, x.slot) && !d.pendingContacts.has(`${me}>${x.slot}`)).slice(0, Math.max(0, 2 - pending))) {
      out.push({ type: 'establish_contact', partner: n.slot });
    }
    const enemies = sim.nations.filter((x) => x.slot !== me && d.atWar(me, x.slot));
    // comércio (16/11): só até o limite e só com quem deve aceitar (antes propunha a todos os conhecidos todo mês)
    let deals = d.tradeCount(me);
    const partners = [...known].sort((a, b) => d.relation(me, b.slot) - d.relation(me, a.slot) || a.slot - b.slot);
    for (const npc of partners) {
      if (deals >= DIPLO.tradeMax) break;
      if (d.active('trade', me, npc.slot) || d.onCooldown(me, npc.slot, 'trade', sim.day)) continue;
      if (!d.evaluate(me, npc.slot, 'trade').accept) continue;
      out.push({ type: 'propose', treaty: 'trade', partner: npc.slot });
      deals++;
    }
    for (const [i, npc] of known.entries()) {
      if (i < 3 && !d.missions.has(`${me}>${npc.slot}`)) out.push({ type: 'set_mission', partner: npc.slot, active: true });
      const rel = d.relation(me, npc.slot);
      if (rel >= 55 && !d.active('alliance', me, npc.slot)) out.push({ type: 'propose', treaty: 'alliance', partner: npc.slot });
      if (rel >= 45)
        for (const e of enemies) if (d.knows(npc.slot, e.slot) && !d.active('sanctions', npc.slot, e.slot, true)) out.push({ type: 'request_sanctions', partner: npc.slot, target: e.slot });
    }
    // aliado do mapa em guerra e com o caixa bem menor que o nosso (23/11): manda dinheiro (até 15% do caixa por mês)
    const mine = sim.nation(me);
    if (mine) {
      for (const ally of sim.nations) {
        if (ally.slot === me || !d.inTheater(me, ally.slot) || !d.active('alliance', me, ally.slot)) continue;
        const allyAtWar = sim.nations.some((x) => x.slot !== ally.slot && d.atWar(ally.slot, x.slot));
        if (!allyAtWar || ally.works.fundUsd >= mine.works.fundUsd * AI_ALLY_AID.poorShare) continue;
        const usd = Math.floor(mine.works.fundUsd * AI_ALLY_AID.giveShare);
        if (usd >= MONEY_GIFT.minUsd) out.push({ type: 'send_money', partner: ally.slot, usd });
      }
    }
    return out;
  }
}
