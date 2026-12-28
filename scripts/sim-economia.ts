/**
 * Simulação de economia e ritmo (docs/RECALIBRAGEM_RECURSOS.md, seção 5): duas IAs táticas no mapa das partidas, com a
 * camada nacional ligada como no servidor (orçamento, pesquisa nacional, verba de obras, governo da IA a cada 30 dias e
 * guerra declarada pela diplomacia). Mede quanto tempo cada recurso fica escasso (< 40) ou com o armazém quase cheio
 * (≥ 95%), quando a IA pesquisa e se ela trava (sem coleta nova nem cidadão novo empregado), e o ritmo da IA: primeira
 * ofensiva, era 3 e tamanho do exército.
 *
 *   npx tsx scripts/sim-economia.ts 7 25                      # seed 7, 25 minutos, relatório detalhado (Normal)
 *   npx tsx scripts/sim-economia.ts 1,2,3,4,5 25              # várias seeds, uma tabela de critérios
 *   npx tsx scripts/sim-economia.ts 1,2,3 25 easy,hard,brutal # outras dificuldades (só os critérios de ritmo)
 */
import { Simulation } from '../shared/sim/Simulation.ts';
import { navalStart } from '../shared/sim/europeMap.ts';
import { generateMatchMap, isMapType } from '../shared/sim/matchMap.ts';
import { AI_HARASS_SECONDS, TacticalAI } from '../shared/sim/TacticalAI.ts';
import { BUILDINGS, RESOURCE_TYPES, TICK_RATE, UNITS, isGem, type ResourceType } from '../shared/sim/config.ts';
import { DIFFICULTY, isDifficulty, type Difficulty } from '../shared/sim/difficulty.ts';
import { NationalSimulation } from '../shared/strategic/NationalSimulation.ts';
import { NationalAI } from '../shared/strategic/NationalAI.ts';
import { policyEffects } from '../shared/strategic/policies.ts';
import { TICKS_PER_DAY, militaryResearchSpeed } from '../shared/strategic/params.ts';
import { authoritarianOf, theaterStats } from '../server/Room.ts';
import { afterTurn } from '../shared/data/greatWar.ts';
import { EPOCH_CLOCK } from '../shared/sim/epochClock.ts';

/** EPOCH=1: Grande Guerra, com a virada para 1939 na hora da partida (`EPOCH_CLOCK`); os dois países podem ser trocados (WAR=GBR,DEU). */
const [warA = 'DEU', warB = 'FRA'] = (process.env.WAR ?? 'DEU,FRA').split(',');
const W1: [string, string] = [`W1-${warA}`, `W1-${warB}`];
const seeds = (process.argv[2] ?? '7').split(',').map(Number);
const minutes = Number(process.argv[3] ?? 25);
const difficulties = (process.argv[4] ?? 'normal').split(',').filter(isDifficulty);
const verbose = seeds.length === 1 && difficulties.length === 1;
const MIN = 60 * TICK_RATE;
const fmt = (t: number) => `${Math.floor(t / MIN)}:${String(Math.floor((t % MIN) / TICK_RATE)).padStart(2, '0')}`;
const GATHER = Object.keys(BUILDINGS).filter((k) => BUILDINGS[k as keyof typeof BUILDINGS].gather) as string[];

/**
 * Ritmo esperado da IA por dificuldade: primeira ofensiva da partida (min, com 1 min de folga antes e 2 depois), era 3
 * até (min) e tropas formadas até os 15 min (as duas IAs brigam entre si: o exército vivo aos 15 min depende das
 * baixas, as tropas formadas medem a produção).
 */
const PACE: Record<Difficulty, { firstAttack: number; era3: number; trained15: number }> = {
  easy: { firstAttack: 14, era3: 24, trained15: 6 },
  normal: { firstAttack: 10, era3: 22, trained15: 10 },
  hard: { firstAttack: 8, era3: 23, trained15: 11 },
  brutal: { firstAttack: 6, era3: 20, trained15: 11 },
};

interface Result {
  seed: number;
  difficulty: Difficulty;
  low: Record<ResourceType, number>[];
  full: Record<ResourceType, number>[];
  lowEarly: boolean[];
  firstResearch: (number | null)[];
  maxStall: number[];
  firstAttack: (number | null)[];
  waves: number[];
  era2: (number | null)[];
  era3: (number | null)[];
  hqMax: number[];
  army10: number[];
  army15: number[];
  trained: number[];
  lost: number[];
  war: number | null;
  winner: number | null;
  end: number;
  armies: number[];
}

function run(seed: number, difficulty: Difficulty): Result {
  // MAP_TYPE=islands (ou outro tipo): roda no mapa pedido; NAVAL_LOG=1 mostra portos, navios e desembarques
  const mapType = isMapType(process.env.MAP_TYPE) ? process.env.MAP_TYPE : undefined;
  const sim = new Simulation({ map: generateMatchMap(seed, { nations: 2, ...(mapType ? { type: mapType } : {}), ...(process.env.EPOCH === '1' ? { countries: [W1[0], W1[1]] } : {}) }), playerCount: 2 });
  sim.difficulty = difficulty;
  sim.eras = true;
  // EPOCH=1: Grande Guerra (1914), com a era travada
  const war1914 = process.env.EPOCH === '1';
  if (war1914) sim.countries = [...W1];
  // camada nacional ligada como em server/Room.ts (wire, advanceNational e applyNationalModifiers)
  const national = new NationalSimulation(
    [
      { slot: 0, countryId: war1914 ? W1[0] : 'BRA' },
      { slot: 1, countryId: war1914 ? W1[1] : 'ARG' },
    ],
    seed,
    'parity',
  );
  national.attachTheater({
    resources: (s) => sim.players[s]?.resources ?? null,
    spend: (s, c) => void sim.spendResources(s, c),
    setWar: (a, b) => sim.setWar(a, b, true),
    stats: (s) => theaterStats(sim, s),
    grant: (s, c) => sim.grantResources(s, c),
    era: (s) => sim.eraOf(s),
    knowledge: (s) => sim.players[s]?.knowledge ?? 0,
    spendKnowledge: (s, kp) => sim.spendKnowledge(s, kp),
  });
  // comércio (02/11) ligado como no servidor: caixa do país e diplomacia
  sim.setTradeLink({
    atWar: (a, b) => national.diplomacy.atWar(a, b),
    sanctioned: (a, b) => !!national.diplomacy.active('sanctions', a, b),
    spendable: (s) => national.spendableUsd(s),
    pay: (s, usd, kind) => national.tradePayment(s, usd, kind),
    partnerName: (s) => `P${s}`,
  });
  sim.national = {
    techs: (s) => national.nation(s)?.research.done ?? [],
    infrastructureIndex: (s) => national.nation(s)?.infrastructureIndex ?? 1,
    stability: (s) => national.nation(s)?.stability ?? 0,
    worksFundUsd: (s) => national.nation(s)?.works.fundUsd ?? 0,
    chargeWorks: (s, usd, d) => national.chargeWorks(s, usd, d),
    refundWorks: (s, usd, d) => national.refundWorks(s, usd, d),
    researchSpeed: (s) => militaryResearchSpeed(national.nation(s)?.budget.researchPct ?? 0),
    worksCapUsd: (s) => national.nation(s)?.works.capUsd ?? 0,
    approval: (s) => national.nation(s)?.approval ?? 50,
    growth: (s) => national.nation(s)?.realGrowthPct ?? 2,
    authoritarian: (s) => authoritarianOf(national.nation(s)?.policies?.decrees ?? []),
  };
  const applyModifiers = () => {
    for (const n of national.nations) {
      const fx = national.effects(n.slot);
      const am = national.areaModifiers(n.slot);
      const pol = policyEffects(n.policies);
      const shock = national.shockTheaterMul();
      sim.setModifiers(n.slot, {
        // orçamento do país (16/11): Infraestrutura acelera as obras, Educação o conhecimento, Saúde os cidadãos
        constructionTimeMul: fx.constructionTimeMul / am.buildSpeed,
        knowledgeMul: am.knowledgeMul,
        citizenTimeMul: 1 / am.citizenSpeed,
        productionTimeMul: fx.productionTimeMul * pol.productionTimeMul,
        recruitCostMul: pol.recruitCostMul,
        foodUpkeepMul: pol.foodUpkeepMul,
        externalIncome: n.theaterSupplyPerSec * shock,
        territoryMul: fx.territoryMul,
        gatherMul: (1 + DIFFICULTY[difficulty].gatherBonus) * pol.gatherMul * shock,
      });
    }
  };
  applyModifiers();
  const ais = [new TacticalAI(0), new TacticalAI(1)];
  const naval = navalStart(sim.map, 0);
  const nais = [new NationalAI(0, DIFFICULTY[difficulty].missiles, DIFFICULTY[difficulty].defenseBudgetMul, naval, !!sim.map.seaNodes?.length), new NationalAI(1, DIFFICULTY[difficulty].missiles, DIFFICULTY[difficulty].defenseBudgetMul, naval, !!sim.map.seaNodes?.length)];
  const zero = () => Object.fromEntries(RESOURCE_TYPES.map((r) => [r, 0])) as Record<ResourceType, number>;
  const made: Record<string, number>[] = [{}, {}];
  const planesSeen = new Set<unknown>();
  const tally = (s: number, k: string) => (made[s]![k] = (made[s]![k] ?? 0) + 1);
  const low = [zero(), zero()];
  const full = [zero(), zero()];
  const lowEarly = [false, false];
  const firstResearch: (number | null)[] = [null, null];
  // trava: tempo sem coleta nova e sem cidadão novo empregado, antes dos 15 min. Com até 6 trabalhadores por
  // coleta, a economia cresce também enchendo os postos das coletas que já existem
  const lastGrowth = [0, 0];
  const maxStall = [0, 0];
  const gatherCount = [0, 0];
  const employedMax = [0, 0];
  const firstAttack: (number | null)[] = [null, null];
  const lastWave: (number | null)[] = [null, null];
  const waves = [0, 0];
  const era2: (number | null)[] = [null, null];
  const era3: (number | null)[] = [null, null];
  const hqMax = [1, 1];
  const army10 = [0, 0];
  const army15 = [0, 0];
  const trained = [0, 0];
  const lost = [0, 0];
  let samples = 0;
  let war: number | null = null;
  let turned = false;
  const end = minutes * MIN;
  let t = 0;
  for (; t < end && !sim.ended; t++) {
    if (t % TICK_RATE === 0)
      for (const ai of ais) {
        const cmds = ai.think(sim);
        if (ai.wantsIncident) {
          sim.startIncident(ai.slot, ai.wantsIncident.victim, AI_HARASS_SECONDS, ai.wantsIncident.pos);
          ai.wantsIncident = null;
        }
        for (const c of cmds) sim.applyCommand(ai.slot, c);
        if (ai.wantsWarWith !== null && national.diplomaticAction(ai.slot, { type: 'declare_war', target: ai.wantsWarWith })) ai.wantsWarWith = null;
        if (war === null && sim.formalWar(0, 1)) war = t;
        const w = ai.toSave().lastWaveTick;
        if (w !== null && w !== lastWave[ai.slot]) {
          lastWave[ai.slot] = w;
          waves[ai.slot]!++;
          firstAttack[ai.slot] ??= w;
        }
      }
    // a virada de era, como em server/Room.ts (`epochClock` e `applyEpochTurn`), sem o filme
    if (war1914 && !turned && sim.tick >= EPOCH_CLOCK.armisticeTick) {
      if (!sim.truceUntil) sim.startTruce(EPOCH_CLOCK.ceasefireTicks);
      else if (!sim.truce) {
        turned = true;
        for (const n of [...national.nations, ...national.npcs]) {
          n.countryId = afterTurn(n.countryId);
          if (n.slot < 2) sim.changeCountry(n.slot, n.countryId);
        }
        sim.rebuild();
        sim.retireAirships();
        sim.startTruce(EPOCH_CLOCK.mobilizeTicks);
        const alive = (s: number) => `${sim.units.filter((u) => u.owner === s).length} tropas, ${sim.buildings.filter((b) => b.owner === s).length} prédios`;
        console.log(`  ${fmt(t)} virada para 1939 (seed ${seed}) | P0 ${alive(0)} | P1 ${alive(1)}`);
      }
    }
    sim.step();
    // POWER_LOG=1: rede elétrica de cada IA a cada minuto (diagnóstico)
    if (process.env.POWER_LOG && t % MIN === 0)
      for (const s of [0, 1]) {
        const p = sim.powerInfo[s];
        const plants = sim.buildings.filter((b) => b.owner === s && ['coal_plant', 'wind_farm', 'solar_farm'].includes(b.type)).map((b) => b.type.split('_')[0]).join('+');
        const dark = sim.buildings.filter((b) => b.owner === s && b.progress >= 1 && !sim.hasLight(b)).map((b) => b.type);
        console.log(`${t / MIN}min P${s} oferta ${p?.supply} demanda ${p?.demand} apagados ${dark.join(',') || '-'} isolados ${p?.isolated} usinas ${plants} carvão ${Math.round(sim.players[s]!.resources.coal)}`);
      }
    // ZONE_LOG=1: zoneamento de cada IA a cada 3 minutos (diagnóstico)
    if (process.env.ZONE_LOG && t % (3 * MIN) === 0)
      for (const s of [0, 1]) {
        const c = sim.zones.cityStats(s);
        const lots = [...sim.zones.lots.values()].filter((l) => l.owner === s);
        console.log(`${t / MIN}min P${s} zonas ${[...sim.zones.zones.values()].filter((z) => z.owner === s).length} lotes ${lots.length} (abandonados ${lots.filter((l) => l.abandoned).length}) | ${c.map((x) => `${x.name}: R ${x.demand.res.toFixed(2)} C ${x.demand.com.toFixed(2)} I ${x.demand.ind.toFixed(2)} mor ${x.residents} emp ${x.jobs} serv ${[x.services.police ? "D" : "", x.services.school ? "E" : "", x.services.hospital ? "H" : ""].join("")}`).join(' · ')}`);
      }
    // TREASURY_LOG=1: caixa do país de cada IA a cada 2 minutos (diagnóstico)
    if (process.env.TREASURY_LOG && t % (2 * MIN) === 0)
      for (const s of [0, 1]) {
        const w = national.nation(s)?.works;
        const d = w?.today;
        const k = (v: number) => (v / 1e3).toFixed(0) + 'k';
        if (d) console.log(`${t / MIN}min P${s} caixa ${(w!.fundUsd / 1e6).toFixed(1)}mi líquido ${k(d.net)}/dia | ${d.income.map((l) => `${l.key} ${k(l.usd)}`).join(' ')} | ${d.expense.map((l) => `${l.key} ${k(l.usd)}`).join(' ')}`);
      }
    // TRADE_LOG=1: comércio de cada IA a cada 5 minutos (anúncios, cargas e mercado mundial)
    if (process.env.TRADE_LOG && t % (5 * MIN) === 0) {
      const tr = sim.trade;
      const by = (st: string) => tr.shipments.filter((x) => x.state === st).length;
      console.log(`  terminais: ${[0, 1].map((s) => `P${s} ${sim.buildings.filter((b) => b.owner === s && b.type === "market" && b.progress >= 1).length} (era ${sim.eraOf(s)}) estoque ${["food", "wood", "stone", "iron", "oil", "coal"].map((r) => Math.round(tr.sellable(s, r as never))).join("/")} cap ${["food", "wood", "stone", "iron", "oil", "coal"].map((r) => Math.round(sim.capacity(s)[r as never])).join("/")}`).join(" · ")}`);
      console.log(`${t / MIN}min comércio: anúncios ${tr.listings.length} (abertos ${tr.listings.filter((l) => l.status === 'open').length}, vendidos ${tr.listings.filter((l) => l.status === 'sold').length}) | cargas entregues ${by('delivered')} perdidas ${by('lost')} a caminho ${by('moving') + by('offmap') + by('loading')} | ${[0, 1].map((s) => `P${s} vendas ${((national.nation(s)?.trade.exportsUsd ?? 0) / 1e6).toFixed(1)}mi compras ${((national.nation(s)?.trade.importsUsd ?? 0) / 1e6).toFixed(1)}mi`).join(' · ')}`);
    }
    // ARMY_LOG=1: a cada minuto, exército, reserva, quartéis e a fase da ofensiva de cada IA (Grande Guerra)
    if (process.env.ARMY_LOG && t % MIN === 0)
      console.log(
        `  ${fmt(t)} ${[0, 1]
          .map((s) => {
            const p = sim.players[s]!;
            const us = sim.units.filter((u) => u.owner === s && !UNITS[u.type].naval);
            const kinds = us.reduce((m: Record<string, number>, u) => ((m[u.type] = (m[u.type] ?? 0) + 1), m), {});
            const n = (k: string) => sim.buildings.filter((b) => b.owner === s && b.type === k && b.progress >= 1).length;
            const op = ais[s]!.toSave().op;
            return `P${s} ${us.length} tropas (${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(', ')}) rec ${sim.population(s).recruits} q${n('barracks')} f${n('factory')} QG${sim.hqLevel(s)} ${op ? `${op.phase}:${op.units.length}` : '-'} | ${(['supplies', 'food', 'wood', 'iron'] as const).map((r) => Math.round(p.resources[r])).join('/')}`;
          })
          .join('  ||  ')}`,
      );
    const events = sim.drainEvents();
    // encontro no mapa (06/11), como no servidor: só depois dele há diplomacia (e guerra) entre as nações
    for (const e of events) if (e.type === 'nations_met') { national.meetInTheater(e.a, e.b); if (process.env.NAVAL_LOG) console.log(`  ${fmt(t)} encontro ${e.a} x ${e.b}`); }
    // SPRING_LOG=1 (MAP_TYPE=desert): Fonte Central (tomadas, manutenção e a cada 5 min o dono e a comida entregue)
    if (process.env.SPRING_LOG) {
      for (const e of events) if (e.type === 'spring' && e.phase !== 'threatened') console.log(`  ${fmt(t)} fonte ${e.phase} dono P${e.owner}${e.prev !== undefined ? ` (era P${e.prev})` : ''}${e.cause ? ` ${e.cause}` : ''}`);
      if (t % (5 * MIN) === 0 && sim.spring.active)
        console.log(`  ${fmt(t)} fonte: dono P${sim.spring.owner} ${sim.spring.state} entregue ${sim.spring.delivered} | renda de comida ${[0, 1].map((s) => sim.incomePerSecond(s).food.toFixed(2)).join(' / ')}`);
    }
    if (process.env.CAPITAL_LOG) for (const e of events) if (e.type === 'capital') console.log(`  ${fmt(t)} capital P${e.owner} ${e.phase} por ${e.by}`);
    if (process.env.CAPITAL_LOG && t % (60 * TICK_RATE) === 0 && t > 25 * MIN) {
      for (const s of [0, 1]) {
        const hq = sim.hqOf(s);
        if (!hq) continue;
        const near = sim.units.filter((u) => u.owner !== s && sim.distanceToEdge(u.pos, hq) < 12 * sim.map.cellSize).map((u) => u.type);
        console.log(`  ${fmt(t)} P${s} hq ${Math.round(hq.hp)} perto: ${near.join(',')}`);
      }
    }
    if (process.env.NAVAL_LOG) {
      for (const e of events) if (e.type === 'unloaded') console.log(`  ${fmt(t)} desembarque IA ${e.owner}: ${e.count} tropas`);
      if (t % (5 * MIN) === 0)
        for (const p of sim.players)
          console.log(
            `  ${fmt(t)} IA ${p.slot}: portos ${sim.buildings.filter((b) => b.owner === p.slot && b.type === 'port').length}, navios ${sim.units.filter((u) => u.owner === p.slot && u.type === 'transport_ship').length}, exército ${sim.units.filter((u) => u.owner === p.slot).length}, era ${p.era ?? 1}`,
          );
    }
    // ARSENAL_LOG=1: tropas formadas por tipo, pesquisas, aviões e ataques aéreos de cada IA (no fim)
    if (process.env.ARSENAL_LOG) {
      for (const e of events) {
        if (e.type === 'unit_produced') tally(e.owner, turned ? `1939:${e.unitType}` : e.unitType);
        else if (e.type === 'military_research_completed') tally(e.owner, `pesquisa:${e.researchId}@${fmt(t)}`);
        else if (e.type === 'construction_completed') tally(e.owner, `obra:${e.buildingType}@${fmt(t)}`);
      }
      for (const a of sim.air.aircraft) {
        if (planesSeen.has(a.id)) continue;
        planesSeen.add(a.id);
        tally(a.owner, `avião:${a.type}@${fmt(t)}`);
      }
      for (const m of sim.air.missions) {
        if (planesSeen.has(m.id)) continue;
        planesSeen.add(m.id);
        tally(m.owner, `missão:${m.kind}`);
      }
    }
    if (t < 15 * MIN) for (const e of events) if (e.type === 'unit_produced') trained[e.owner]!++;
    if (t < 15 * MIN) for (const e of events) if (e.type === 'destroyed' && e.entity === 'unit') lost[e.owner]!++;
    national.registerTacticalEvents(events);
    if (sim.tick % TICKS_PER_DAY === 0) {
      if (national.day % 30 === 0)
        for (const nai of nais) {
          const r = nai.think(national);
          if (r.areas) national.setAreasUncapped(nai.slot, r.areas, nai.defenseMax);
          for (const d of r.decrees) national.setDecree(nai.slot, d.id, d.active);
          if (r.research !== undefined) national.setResearch(nai.slot, r.research);
          for (const action of r.diplomacy) national.diplomaticAction(nai.slot, action);
        }
      national.stepDay();
      for (const s of [0, 1]) sim.politicalPressure(s, national.nation(s)?.stability ?? 0);
      applyModifiers();
    }
    if (t % TICK_RATE !== 0) continue;
    samples++;
    for (const s of [0, 1]) {
      const p = sim.players[s]!;
      const cap = sim.capacity(s);
      for (const r of RESOURCE_TYPES) {
        if (p.resources[r] < 40) low[s]![r]++;
        if (cap[r] > 0 && p.resources[r] >= cap[r] * 0.95) full[s]![r]++;
        if (t < 8 * MIN && p.resources[r] < 40 && (r === 'food' || r === 'wood' || r === 'supplies')) lowEarly[s] = true;
      }
      if (firstResearch[s] === null && ((p.militaryResearch ?? []).length > 0 || sim.buildings.some((b) => b.owner === s && b.research))) firstResearch[s] = t;
      const g = sim.buildings.filter((b) => b.owner === s && GATHER.includes(b.type)).length;
      const employed = sim.population(s).employed;
      if (g > gatherCount[s]! || employed > employedMax[s]!) {
        gatherCount[s] = Math.max(g, gatherCount[s]!);
        employedMax[s] = Math.max(employed, employedMax[s]!);
        lastGrowth[s] = t;
      }
      if (t < 15 * MIN) maxStall[s] = Math.max(maxStall[s]!, t - lastGrowth[s]!);
      if ((p.era ?? 1) >= 2) era2[s] ??= t;
      if ((p.era ?? 1) >= 3) era3[s] ??= t;
      hqMax[s] = Math.max(hqMax[s]!, sim.hqLevel(s));
      const army = sim.units.filter((u) => u.owner === s).length;
      if (t === 10 * MIN) army10[s] = army;
      if (t === 15 * MIN) army15[s] = army;
    }
    if (verbose && (t + TICK_RATE) % (150 * TICK_RATE) === 0) {
      const s = 0;
      const p = sim.players[s]!;
      const inc = sim.incomePerSecond(s);
      const pop = sim.population(s);
      const bs = sim.buildings.filter((b) => b.owner === s && b.progress >= 1);
      const g = (k: string) => bs.filter((b) => b.type === k).length;
      console.log(
        `${fmt(t + TICK_RATE)} P${s} | estoque ${RESOURCE_TYPES.map((r) => `${r.slice(0, 3)} ${Math.round(p.resources[r])}`).join(', ')} | renda/s ${RESOURCE_TYPES.map((r) => inc[r].toFixed(1)).join('/')} | pop ${pop.total}/${pop.cap} exército ${sim.units.filter((u) => u.owner === s).length} | QG nv${bs.find((b) => b.type === 'hq')?.level ?? '-'} era ${p.era ?? 1} | faz ${g('farm')} serr ${g('sawmill')} pedr ${g('quarry')} mina ${g('mine')} poço ${g('oil_well')} plat ${g('oil_platform')} gemas ${g('diamond_mine') + g('jade_quarry')} porto ${g('port')} torres ${g('tower')} pref ${g('city_hall')} naval ${(national.nation(s)?.research.done ?? []).includes('naval_logistics') ? 1 : 0} caixa ${Math.round((national.nation(s)?.works.fundUsd ?? 0) / 1e6)}mi (${Math.round((national.nation(s)?.works.today?.net ?? 0) / 1e3)}k/dia) | pesq ${(p.militaryResearch ?? []).length} | nac ${(national.nation(s)?.research.done ?? []).length} | QG→ ${(() => { const hq = sim.hqOf(s); if (!hq) return '-'; const up = sim.upgradePlan(hq); return hq.upgrade ? 'em obra' : (up.blocker ?? `pronto (${RESOURCE_TYPES.filter((r) => up.cost[r]).map((r) => `${r.slice(0, 3)} ${up.cost[r]}`).join(' ')})`); })()} | era→ ${sim.eraBlocker(s) ?? 'livre'} | coletas ${bs.filter((b) => GATHER.includes(b.type)).map((b) => `${b.type.slice(0, 4)} ${b.workers}/${sim.fx(b).workers}·${b.claims.length}c`).join(' ')}`,
      );
    }
  }
  if (process.env.ARSENAL_LOG) made.forEach((m, s) => console.log(`P${s} ${Object.entries(m).map(([k, n]) => `${k} ${n}`).join(' · ')} | nacionais: ${(national.nation(s)?.research.done ?? []).join(', ')}`));
  const pct = (o: Record<ResourceType, number>) => Object.fromEntries(RESOURCE_TYPES.map((r) => [r, Math.round((100 * o[r]) / samples)])) as Record<ResourceType, number>;
  return {
    seed,
    difficulty,
    low: low.map(pct),
    full: full.map(pct),
    lowEarly,
    firstResearch,
    maxStall,
    firstAttack,
    waves,
    era2,
    era3,
    hqMax,
    army10,
    army15,
    trained,
    lost,
    war,
    winner: sim.ended ? (sim.winner ?? null) : null,
    end: t,
    ...(process.env.CAPITAL_LOG && !sim.ended ? (() => {
      for (const s of [0, 1]) {
        const hq = sim.hqOf(s);
        const foes = sim.units.filter((u) => u.owner !== s);
        const near = hq ? foes.filter((u) => sim.distanceToEdge(u.pos, hq) < 12 * sim.map.cellSize).map((u) => u.type) : [];
        const types = foes.reduce((m: Record<string, number>, u) => ((m[u.type] = (m[u.type] ?? 0) + 1), m), {});
        console.log(`P${s} hq hp ${hq?.hp}/${hq?.maxHp} fallen ${hq?.fallenUntil} halls ${sim.buildings.filter((b) => b.owner === s && b.type === 'city_hall').length} perto: ${near.join(',')} | inimigo: ${JSON.stringify(types)}`);
      }
      return {};
    })() : {}),
    armies: [0, 1].map((s) => sim.units.filter((u) => u.owner === s).length),
  };
}

const check = (label: string, ok: boolean) => console.log(`${ok ? '✓' : '✗'} ${label}`);
const at = (t: number | null) => (t === null ? 'nunca' : fmt(t));
for (const difficulty of difficulties) {
  const results = seeds.map((seed) => run(seed, difficulty));
  const label = DIFFICULTY[difficulty].label;
  console.log(`\n=== ${label} ===`);
  for (const r of results) {
    const short = (o: Record<ResourceType, number>) => RESOURCE_TYPES.map((k) => `${k.slice(0, 3)} ${o[k]}`).join(' ');
    console.log(
      `seed ${r.seed} | guerra ${at(r.war)} | fim ${r.winner === null ? 'em andamento' : `vitória P${r.winner} aos ${fmt(r.end)}`} | exércitos ${r.armies.join(' x ')}`,
    );
    for (const s of [0, 1])
      console.log(
        `  P${s} estoque<40 %: ${short(r.low[s]!)} | armazém≥95% %: ${short(r.full[s]!)} | escassez antes de 8 min: ${r.lowEarly[s] ? 'sim' : 'não'} | 1ª pesquisa ${at(r.firstResearch[s]!)} | maior pausa (até 15 min) ${fmt(r.maxStall[s]!)}\n` +
          `     1ª ofensiva ${at(r.firstAttack[s]!)} (${r.waves[s]} ondas) | era 2 ${at(r.era2[s]!)}, era 3 ${at(r.era3[s]!)} | QG máx nv${r.hqMax[s]} | exército 10 min ${r.army10[s]}, 15 min ${r.army15[s]} (até 15 min: ${r.trained[s]} formadas, ${r.lost[s]} perdidas)`,
      );
  }
  const all = results.flatMap((r) => [0, 1].map((s) => ({ r, s })));
  // critérios de economia (seção 5): medidos no Normal
  if (difficulty === 'normal') {
    check(
      'comida, madeira e suprimentos com armazém ≥ 95% abaixo de 20% do tempo',
      all.every(({ r, s }) => (['food', 'wood', 'supplies'] as const).every((k) => r.full[s]![k] < 20)),
    );
    check(
      'algum recurso abaixo de 40 nos primeiros 8 minutos',
      all.every(({ r, s }) => r.lowEarly[s]),
    );
    check(
      'nenhum recurso abaixo de 40 por mais de 60% do tempo',
      // gemas (2.5.0) ficam de fora: só existem para quem tem jazida e não são gastas na produção
      all.every(({ r, s }) => RESOURCE_TYPES.every((k) => isGem(k) || r.low[s]![k] <= 60)),
    );
    check(
      'IA nunca travada (sem coleta nova nem cidadão novo empregado por mais de 5 min antes dos 15:00)',
      all.every(({ r, s }) => r.maxStall[s]! <= 5 * MIN),
    );
    // com a camada nacional, o Centro de Pesquisa espera a era 2 (QG 3 e a pesquisa nacional), por volta dos 9:30
    check(
      'primeira pesquisa militar antes dos 13:00 (em pelo menos 90% das IAs)',
      all.filter(({ r, s }) => r.firstResearch[s] !== null && r.firstResearch[s]! < 13 * MIN).length >= 0.9 * all.length,
    );
    check('menos da metade das partidas decididas antes dos 25:00', results.filter((r) => r.winner !== null && r.end < 25 * MIN).length < results.length / 2);
  }
  // critérios de ritmo da IA: a primeira ofensiva de cada partida (depois dela, a outra IA está em guerra e defende) e,
  // para era e tropas, as duas IAs (a que perdeu cedo não conta para a era)
  const pace = PACE[difficulty];
  const firsts = results.map((r) => Math.min(...r.firstAttack.map((x) => x ?? Infinity)));
  check(
    `${label}: primeira ofensiva da partida entre ${pace.firstAttack - 1}:00 e ${pace.firstAttack + 2}:00`,
    firsts.every((t) => t >= (pace.firstAttack - 1) * MIN && t <= (pace.firstAttack + 2) * MIN),
  );
  const alive = (r: Result, s: number, until: number) => r.winner === null || r.winner === s || r.end > until;
  if (minutes >= pace.era3)
    check(
      `${label}: era 3 até ${pace.era3}:00 (em pelo menos metade das IAs ainda vivas)`,
      (() => {
        const xs = all.filter(({ r, s }) => alive(r, s, pace.era3 * MIN));
        return xs.filter(({ r, s }) => r.era3[s] !== null && r.era3[s]! <= pace.era3 * MIN).length * 2 >= xs.length;
      })(),
    );
  if (minutes >= 15)
    check(
      `${label}: pelo menos ${pace.trained15} tropas formadas até 15:00 (média das IAs)`,
      all.reduce((a, { r, s }) => a + r.trained[s]!, 0) / all.length >= pace.trained15,
    );
}
