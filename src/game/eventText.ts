import type { WorldAlert } from '../state/useHudStore.ts';
import { modText } from '../../shared/sim/modernization.ts';
import { AIRCRAFT, type AircraftType } from '../../shared/sim/air.ts';
import { CARAVAN, RESOURCE_LABELS, SPY, TICK_RATE, VICTORY, type BuildingType, type UnitType } from '../../shared/sim/config.ts';
import type { BuildingStatus } from '../../shared/sim/types.ts';

const HALT_TEXT: Partial<Record<BuildingStatus, string>> = {
  no_workers: 'sem trabalhadores, produção parada',
  storage_full: 'armazenamento cheio, produção pausada',
  no_tank: 'sem tanque de petróleo com espaço ao alcance',
  outside_territory: 'recursos fora do território',
  unpaid: 'manutenção não paga',
  no_input: 'sem matéria-prima',
};
import type { SimEvent } from '../../shared/sim/types.ts';
import { SPRING } from '../../shared/sim/spring.ts';
import { specDef, type SpecId } from '../../shared/sim/upgrades.ts';
import { RANK_DAMAGE, RANK_HP, RANKS } from '../../shared/sim/veterancy.ts';
import { ERAS } from '../../shared/sim/eras.ts';
import { buildingName, isGreatWarMatch, militaryResearchText, specText, unlockedBy, unitName } from '../ui/epoch/arsenal.ts';

function specLabel(type: BuildingType, spec: SpecId): string {
  const def = specDef(type, spec);
  return def ? specText(type, def, isGreatWarMatch()).label : spec;
}

/**
 * Avisos de produção parada sem repetição (28/12): um armazém no limite enche e esvazia a cada gasto, e cada volta era um
 * aviso novo. O mesmo motivo no mesmo tipo de construção só avisa de novo depois de `HALT_REPEAT_MIN`; armazém cheio também
 * espera entre tipos diferentes. O painel da construção e a barra de recursos continuam mostrando o estado na hora.
 */
export const HALT_REPEAT_MIN = { storage_full: 10, other: 4, storageGap: 3 };

export class HaltNotices {
  private readonly last = new Map<string, number>();

  /** Já avisado há pouco? Se não, conta como avisado agora. */
  muted(e: { tick: number; buildingType: BuildingType; reason: BuildingStatus }): boolean {
    const min = 60 * TICK_RATE;
    const full = e.reason === 'storage_full';
    const key = `${e.reason}:${e.buildingType}`;
    const within = (k: string, minutes: number) => e.tick - (this.last.get(k) ?? -Infinity) < minutes * min;
    if (within(key, full ? HALT_REPEAT_MIN.storage_full : HALT_REPEAT_MIN.other) || (full && within('storage', HALT_REPEAT_MIN.storageGap))) return true;
    this.last.set(key, e.tick);
    if (full) this.last.set('storage', e.tick);
    return false;
  }
}

/** Mensagens do painel de eventos, derivadas exclusivamente de eventos da simulação. */
export function describeEvent(e: SimEvent, mySlot: number, lostUsd = 0): { text: string; tone: 'info' | 'good' | 'warn' | 'bad' } | null {
  switch (e.type) {
    case 'ally_aid':
      return e.from === mySlot
        ? { text: `${e.units} ${e.units === 1 ? 'tropa a caminho' : 'tropas a caminho'} para auxiliar o aliado`, tone: 'info' }
        : { text: `Um aliado enviou ${e.units} ${e.units === 1 ? 'tropa' : 'tropas'} em nosso auxílio`, tone: 'good' };
    case 'gift_sent': {
      const what = e.items.map((i) => `${i.quantity} ${(RESOURCE_LABELS as Record<string, string>)[i.resource]?.toLowerCase() ?? i.resource}`).join(', ');
      const how = e.mode === 'road' ? 'caminhão' : e.mode === 'sea' ? 'navio' : 'avião';
      return e.from === mySlot
        ? { text: `Carga enviada ao aliado por ${how}: ${what} (frete de US$ ${(e.freightUsd / 1e6).toFixed(2).replace('.', ',')} mi)`, tone: 'info' }
        : { text: `Um aliado enviou ${what} por ${how}: chega ao nosso terminal em breve`, tone: 'good' };
    }
    case 'construction_started':
      return e.owner === mySlot ? { text: `Construção iniciada: ${buildingName(e.buildingType)}`, tone: 'info' } : null;
    case 'construction_completed':
      return e.owner === mySlot ? { text: `Construção concluída: ${buildingName(e.buildingType)}`, tone: 'good' } : null;
    case 'repaired':
      return e.owner === mySlot ? { text: `Reparo concluído: ${buildingName(e.buildingType)}`, tone: 'good' } : null;
    case 'unit_produced':
      return e.owner === mySlot ? { text: `Pronta para o combate: ${unitName(e.unitType)}`, tone: 'good' } : null;
    case 'demolished':
      if (e.owner !== mySlot) return null;
      return e.buildingType
        ? { text: `Demolido: ${buildingName(e.buildingType)}`, tone: 'info' }
        : { text: `${e.roads ?? 1} célula(s) de estrada demolida(s)`, tone: 'info' };
    case 'world':
      return null; // alerta mundial: faixa própria no topo (GameRuntime)
    case 'under_attack':
      return e.owner === mySlot ? { text: 'Nossas forças estão sob ataque!', tone: 'bad' } : null;
    case 'destroyed': {
      const label = e.entity === 'unit' ? unitName(e.entityType as UnitType) : buildingName(e.entityType as BuildingType);
      if (e.owner === mySlot) return { text: e.entity === 'unit' ? `Unidade perdida: ${label}` : `Estrutura destruída: ${label}`, tone: 'bad' };
      if (e.killerOwner === mySlot && e.entity === 'building') return { text: `Estrutura inimiga destruída: ${label}`, tone: 'good' };
      return null;
    }
    case 'citizen_trained':
      return e.owner === mySlot ? { text: 'Novo cidadão na força de trabalho', tone: 'good' } : null;
    case 'recruit_trained':
      return e.owner === mySlot ? { text: 'Novo recruta na reserva militar', tone: 'good' } : null;
    case 'production_halted':
      if (e.owner === mySlot && e.reason === 'storage_full' && lostUsd >= 1000)
        return { text: `${buildingName(e.buildingType)}: armazém cheio, você deixa de ganhar US$ ${Math.round(lostUsd / 1000)} mil por dia`, tone: 'warn' };
      return e.owner === mySlot ? { text: `${buildingName(e.buildingType)}: ${HALT_TEXT[e.reason] ?? 'produção parada'}`, tone: 'warn' } : null;
    case 'deposit_depleted':
      return e.owner === mySlot ? { text: `${buildingName(e.buildingType)}: depósito esgotado`, tone: 'warn' } : null;
    case 'plunder':
      if (e.owner === mySlot)
        return e.kept > 0
          ? { text: `Saque: ${e.kept} de ${RESOURCE_LABELS[e.resource].toLowerCase()} do inimigo no nosso cofre`, tone: 'good' }
          : { text: `Saque: o cofre está cheio e ${e.amount} de ${RESOURCE_LABELS[e.resource].toLowerCase()} do inimigo se perderam`, tone: 'warn' };
      return e.from === mySlot ? { text: `Saquearam ${e.amount} de ${RESOURCE_LABELS[e.resource].toLowerCase()} do nosso cofre`, tone: 'bad' } : null;
    case 'storage_lost':
      return e.owner === mySlot
        ? { text: `Perda de ${e.amount} de ${RESOURCE_LABELS[e.resource].toLowerCase()} (${e.reason === 'destroyed' ? 'depósito destruído' : e.reason === 'attack' ? 'depósito atingido por ataque' : 'sem espaço de armazenamento'})`, tone: 'bad' }
        : null;
    case 'blackout':
      return e.owner === mySlot
        ? {
            text:
              e.reason === 'supply'
                ? `Apagão: ${e.dark} construção(ões) parada(s) por falta de energia — construa outra usina ou mais carvão`
                : `Sem energia: ${e.dark} construção(ões) longe da rede — ligue com estrada a uma usina ou ao QG`,
            tone: 'bad',
          }
        : null;
    case 'fuel':
      return e.owner === mySlot
        ? e.state === 'out'
          ? { text: 'Sem combustível ⛽: veículos e navios andam a meia velocidade — produza petróleo ou combustível na Refinaria', tone: 'bad' }
          : { text: 'Combustível restabelecido ⛽: veículos e navios voltam à velocidade normal', tone: 'good' }
        : null;
    case 'shortage':
      return e.owner === mySlot
        ? {
            text:
              e.resource === 'food'
                ? 'Fome: sem comida em estoque, a produção cai pela metade'
                : e.resource === 'oil'
                  ? 'Falta petróleo para a manutenção: edifícios mecanizados pararam'
                  : 'Faltam suprimentos para a manutenção: edifícios com manutenção em atraso pararam',
            tone: 'bad',
          }
        : null;
    case 'upgrade_started':
      return e.owner === mySlot ? { text: `Obra de melhoria iniciada: ${buildingName(e.buildingType)} → nível ${e.toLevel}${e.spec ? ` (${specLabel(e.buildingType, e.spec)})` : ''}`, tone: 'info' } : null;
    case 'upgrade_completed':
      return e.owner === mySlot
        ? { text: `Melhoria concluída: ${buildingName(e.buildingType)} agora no nível ${e.level}${e.spec ? ` · ${specLabel(e.buildingType, e.spec)}` : ''}`, tone: 'good' }
        : null;
    case 'military_research_completed': {
      if (e.owner !== mySlot) return null;
      const epoch = isGreatWarMatch();
      const unit = unlockedBy(e.researchId, epoch)[0];
      return { text: `Pesquisa militar concluída: ${militaryResearchText(e.researchId, epoch).label}${unit ? ` — ${unitName(unit)} liberado` : ''}`, tone: 'good' };
    }
    case 'upgrade_cancelled':
      return e.owner === mySlot ? { text: `Obra de melhoria cancelada: ${buildingName(e.buildingType)} (devolução parcial)`, tone: 'warn' } : null;
    case 'attrition':
      return e.owner === mySlot ? { text: 'Tropas sofrendo atrito em território inimigo: leve um blindado de transporte para manter o suprimento', tone: 'warn' } : null;
    case 'trade_listed':
      return e.seller !== mySlot ? { text: `Novo anúncio ${e.kind === 'sale' ? 'de venda' : 'de contrato'} no comércio (Nação → Comércio)`, tone: 'info' } : null;
    case 'trade_sold':
      if (e.seller === mySlot) return { text: e.kind === 'sale' ? 'Seu anúncio foi comprado: a carga está saindo' : 'Seu contrato foi assinado: a primeira entrega está saindo', tone: 'good' };
      return null;
    case 'contract_update':
      if (e.seller !== mySlot && e.buyer !== mySlot) return null;
      return { text: `Contrato de ${e.seller === mySlot ? 'fornecimento' : 'compra'} encerrado: ${e.text}`, tone: 'warn' };
    case 'shipment_delivered': {
      const r = RESOURCE_LABELS[e.resource as keyof typeof RESOURCE_LABELS] ?? e.resource;
      const usd = e.usd >= 1e6 ? `US$ ${(e.usd / 1e6).toFixed(1).replace('.', ',')} mi` : `US$ ${Math.round(e.usd / 1000)} mil`;
      if (e.buyer === mySlot) return { text: `Carga recebida: ${e.quantity} de ${r} (pago ${usd})`, tone: 'good' };
      if (e.seller === mySlot) return { text: `Carga entregue: ${e.quantity} de ${r} (recebido ${usd})`, tone: 'good' };
      return null;
    }
    case 'shipment_lost':
      return e.seller === mySlot || e.buyer === mySlot ? { text: `Carga perdida: ${e.reason}`, tone: 'bad' } : null;
    case 'embarked':
      return null; // um por tropa: o painel do navio já mostra a carga
    case 'unloaded':
      if (e.owner === mySlot) return { text: `${e.count} ${e.count === 1 ? 'tropa desembarcou' : 'tropas desembarcaram'} na costa`, tone: 'good' };
      return { text: 'Desembarque inimigo avistado na costa!', tone: 'bad' };
    case 'road_destroyed': {
      const what = e.highway ? 'Rodovia' : 'Estrada';
      if (e.owner === mySlot) return { text: `${what} cortada por forças inimigas: energia, caravanas e cargas que passavam por ali param`, tone: 'bad' };
      if (e.by === mySlot) return { text: `${what} inimiga destruída`, tone: 'good' };
      return null;
    }
    case 'caravan_lost':
      return e.owner === mySlot
        ? { text: `Caravana de ${e.city} destruída por forças inimigas; outra sai do Centro de Comando em ${CARAVAN.respawnSeconds} s`, tone: 'bad' }
        : { text: `Caravana inimiga destruída perto de ${e.city}`, tone: 'good' };
    case 'modernize_started':
      return e.owner === mySlot ? { text: `Modernização iniciada: ${unitName(e.unitType)} recebendo ${modText(e.mod, isGreatWarMatch()).label}`, tone: 'info' } : null;
    case 'unit_modernized':
      return e.owner === mySlot ? { text: `Modernização pronta: ${unitName(e.unitType)} com ${modText(e.mod, isGreatWarMatch()).label}`, tone: 'good' } : null;
    case 'modernize_cancelled':
      return e.owner === mySlot
        ? {
            text:
              e.reason === 'facility_lost'
                ? `Modernização interrompida: a instalação foi destruída (${modText(e.mod, isGreatWarMatch()).label}, devolução parcial)`
                : `Modernização cancelada: ${modText(e.mod, isGreatWarMatch()).label} (devolução parcial)`,
            tone: 'warn',
          }
        : null;
    case 'air_mission':
      return e.owner === mySlot ? { text: e.phase === 'launched' ? e.text : `Missão aérea: ${e.text}`, tone: e.phase === 'launched' ? 'info' : 'good' } : null;
    case 'airships_retired':
      return e.owner === mySlot
        ? { text: e.count ? 'Os zepelins saíram de serviço: metade do custo voltou para o país' : 'A obra do Hangar de Zepelins foi cancelada: o material voltou para o país', tone: 'info' }
        : null;
    case 'sabotage':
      return e.owner === mySlot
        ? { text: `Sabotagem concluída: ${buildingName(e.buildingType)} inimiga parada por ${SPY.outageSeconds} s`, tone: 'good' }
        : e.victim === mySlot
          ? { text: `Sabotagem! Nossa ${buildingName(e.buildingType)} parou por ${SPY.outageSeconds} s`, tone: 'bad' }
          : null;
    case 'drone': {
      if (e.owner !== mySlot) return e.phase === 'impact' || e.phase === 'detonated' ? { text: 'Drone inimigo explodiu perto das nossas posições', tone: 'warn' } : null;
      if (e.phase === 'launched') return { text: 'Drone lançado: clique nele ou aperte T nos próximos segundos para pilotar em primeira pessoa', tone: 'info' };
      if (e.phase === 'shot_down') return { text: 'Drone derrubado pela antiaérea inimiga', tone: 'bad' };
      if (e.phase === 'battery') return { text: 'Drone caiu sem bateria', tone: 'warn' };
      const hit = (e.damage ?? 0) > 0;
      return hit
        ? { text: `Drone atingiu o alvo: ${e.damage} de dano${e.kills ? `, ${e.kills} destruído(s)` : ''}`, tone: 'good' }
        : { text: 'Drone explodiu sem atingir inimigos', tone: 'warn' };
    }
    case 'aircraft_lost':
      return e.owner === mySlot ? { text: `Aeronave perdida: ${AIRCRAFT[e.aircraftType as AircraftType]?.label ?? e.aircraftType}`, tone: 'bad' } : null;
    case 'city_captured':
      if (e.owner === mySlot) return { text: `Cidade conquistada: ${e.city}${e.buildings ? ` e mais ${e.buildings} edifício(s)` : ''} agora são nossos`, tone: 'good' };
      if (e.victim === mySlot) return { text: `Cidade perdida: ${e.city} foi tomada pelo inimigo${e.buildings ? ` com mais ${e.buildings} edifício(s)` : ''}`, tone: 'bad' };
      return null;
    case 'dogfight':
      if (!e.kill) return null;
      if (e.owner === mySlot) return { text: 'Combate aéreo: aeronave inimiga abatida', tone: 'good' };
      return null;
    case 'air_strike':
      if (e.victim === mySlot)
        return { text: `Ataque aéreo inimigo: ${buildingName(e.buildingType)} atingido (${e.damage} de dano${e.oilLost ? `, ${e.oilLost} de petróleo perdidos` : ''}${e.destroyed ? ', destruído' : ''})`, tone: 'bad' };
      return null;
    case 'missile':
      if (e.owner === mySlot) return { text: e.text, tone: e.state === 'impact' ? 'good' : e.state === 'intercepted' || e.state === 'aborted' ? 'warn' : 'info' };
      if (e.targetOwner === mySlot)
        return e.state === 'flight'
          ? { text: 'ALERTA: míssil inimigo lançado contra o nosso território!', tone: 'bad' }
          : e.state === 'intercepted'
            ? { text: 'Míssil inimigo interceptado pela nossa antiaérea', tone: 'good' }
            : { text: 'Impacto de míssil inimigo no nosso território', tone: 'bad' };
      return null;
    case 'era': {
      const label = ERAS[e.era].label;
      if (e.owner === mySlot) {
        if (e.state === 'started') return { text: `Avanço para a era ${label} iniciado no Centro de Comando`, tone: 'info' };
        if (e.state === 'cancelled') return { text: `Avanço para a era ${label} cancelado (devolução parcial)`, tone: 'warn' };
        return { text: `Nova era: ${label}! As construções ganham o visual da era e novas tropas e construções foram liberadas`, tone: 'good' };
      }
      return e.state === 'completed' ? { text: `O inimigo entrou na era ${label}`, tone: 'warn' } : null;
    }
    case 'space':
      if (e.state === 'countdown') return { text: e.owner === mySlot ? 'Programa Espacial: lançamento autorizado, contagem regressiva iniciada' : 'Alerta: o inimigo iniciou a contagem de um lançamento espacial', tone: e.owner === mySlot ? 'info' : 'warn' };
      if (e.state === 'ascent') return { text: e.owner === mySlot ? 'Ignição! O foguete deixou a plataforma' : 'Um foguete inimigo decolou', tone: e.owner === mySlot ? 'good' : 'warn' };
      return null;
    case 'victory_progress': {
      const mine = e.slot === mySlot;
      if (e.kind === 'territory') {
        if (e.state === 'started')
          return mine
            ? { text: `Domínio territorial: controlamos ${Math.round(VICTORY.territoryShare * 100)}% do território. Mantenha por ${VICTORY.territorySeconds / 60} min para vencer`, tone: 'good' }
            : { text: `Alerta: o inimigo domina ${Math.round(VICTORY.territoryShare * 100)}% do território. Retome fronteiras em ${VICTORY.territorySeconds / 60} min ou perde a guerra`, tone: 'bad' };
        if (e.state === 'lost') return { text: mine ? 'Perdemos o domínio territorial: a contagem parou' : 'O domínio territorial do inimigo foi quebrado', tone: mine ? 'warn' : 'good' };
        return null;
      }
      if (e.state === 'started')
        return mine
          ? { text: `Crise política: estabilidade abaixo de ${VICTORY.politicalStability}. Em ${VICTORY.politicalDays} dias o governo cai`, tone: 'bad' }
          : { text: 'O governo inimigo entrou em colapso de estabilidade', tone: 'good' };
      if (e.state === 'lost') return mine ? { text: 'A crise política foi contida', tone: 'good' } : null;
      return { text: mine ? 'Nosso governo caiu: colapso político' : 'O governo inimigo caiu: colapso político', tone: mine ? 'bad' : 'good' };
    }
    case 'mine':
      if (e.state === 'laid') return e.owner === mySlot ? { text: 'Mina antitanque instalada', tone: 'info' } : null;
      if (e.state === 'cleared')
        return e.by === mySlot ? { text: 'Engenheiro removeu uma mina inimiga', tone: 'good' } : e.owner === mySlot ? { text: 'Uma das nossas minas foi removida pelo inimigo', tone: 'warn' } : null;
      return e.owner === mySlot
        ? { text: 'Mina antitanque detonada sob um veículo inimigo', tone: 'good' }
        : e.by === mySlot
          ? { text: 'Um veículo nosso passou sobre uma mina inimiga', tone: 'bad' }
          : null;
    case 'unit_promoted':
      return e.owner === mySlot ? { text: `Promoção (${unitName(e.unitType)} → ${RANKS[e.rank]?.label ?? 'veterano'}): +${Math.round(RANK_DAMAGE * e.rank * 100)}% de dano e +${Math.round(RANK_HP * e.rank * 100)}% de vida`, tone: 'good' } : null;
    case 'border_incident': {
      const secs = Math.round((e.untilTick - e.tick) / TICK_RATE);
      if (e.victim === mySlot) return { text: `Incidente de fronteira: tropas inimigas atacam a nossa borda. Podemos revidar por ${secs} s, sem guerra declarada.`, tone: 'bad' };
      if (e.aggressor === mySlot) return { text: `Incidente de fronteira provocado: troca de tiros por ${secs} s, sem guerra declarada.`, tone: 'warn' };
      return null;
    }
    case 'capital': {
      const mins = Math.max(0, Math.round((e.deadline - e.tick) / TICK_RATE));
      const left = `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;
      if (e.phase === 'needs_ground') return { text: `Sem infantaria por perto, o inimigo não cai: bombardeio, míssil e ataque aéreo não tomam QG nem prefeitura`, tone: 'warn' };
      if (e.phase === 'retaken') return e.owner === mySlot ? { text: 'Capital retomada! O QG voltou a funcionar', tone: 'good' } : { text: 'O inimigo retomou a capital', tone: 'bad' };
      if (e.owner === mySlot) return { text: `Nossa capital foi ocupada! Retome o QG com tropas em ${left} ou seremos eliminados`, tone: 'bad' };
      return { text: `Capital inimiga ocupada! Mantenha a infantaria no QG por ${left} para eliminar o país`, tone: 'good' };
    }
    case 'player_defeated':
      return { text: e.slot === mySlot ? 'Nosso QG caiu.' : 'Forças inimigas derrotadas!', tone: e.slot === mySlot ? 'bad' : 'good' };
    default:
      return null;
  }
}

/**
 * Alerta mundial (03/11): título, texto e tom da faixa do topo. `nameOf` dá o nome do país de cada jogador.
 * Do ponto de vista de quem recebe: "nós" quando é o próprio país, o nome dele nos outros casos.
 */
export function worldAlertText(
  e: Extract<SimEvent, { type: 'world' }>,
  mySlot: number,
  nameOf: (slot: number) => string,
): Omit<WorldAlert, 'id' | 'at'> {
  const mine = e.slot === mySlot;
  const who = mine ? 'Nosso país' : nameOf(e.slot);
  switch (e.kind) {
    case 'war': {
      const target = e.other === mySlot ? 'nós' : nameOf(e.other ?? -1);
      const againstUs = e.other === mySlot;
      return {
        icon: 'war',
        title: 'Declaração de guerra',
        text: againstUs ? `${nameOf(e.slot)} declarou guerra a nós` : `${who} declarou guerra a ${target}`,
        tone: againstUs ? 'bad' : 'warn',
        ...(againstUs ? { big: true, sub: 'Prepare as defesas: a partir de agora as tropas deles podem entrar no nosso território.' } : {}),
      };
    }
    case 'era': {
      const label = ERAS[(e.era ?? 1) as keyof typeof ERAS]?.label ?? String(e.era);
      return mine
        ? { icon: 'era', title: 'Nova era', text: label, tone: 'info', big: true, sub: 'Novas tropas e construções liberadas; as construções ganham a aparência da era.' }
        : { icon: 'era', title: 'Nova era', text: `${who} entrou na era ${label}`, tone: 'warn' };
    }
    case 'nuclear':
      return e.phase === 'started'
        ? { icon: 'nuclear', title: 'Programa nuclear', text: `${who} começou a pesquisar armas nucleares`, tone: mine ? 'info' : 'bad' }
        : mine
          ? { icon: 'nuclear', title: 'Potência nuclear', text: 'Armas nucleares prontas', tone: 'info', big: true, sub: 'O lançamento abala a economia de todos os países, inclusive a nossa.' }
          : { icon: 'nuclear', title: 'Potência nuclear', text: `${who} agora tem armas nucleares`, tone: 'bad' };
    case 'project': {
      const label = e.buildingType ? buildingName(e.buildingType) : 'Grande Projeto';
      return e.phase === 'started'
        ? { icon: 'project', title: 'Grande Projeto', text: `${who} começou a construir: ${label}`, tone: mine ? 'info' : 'warn' }
        : mine
          ? { icon: 'project', title: 'Grande Projeto concluído', text: label, tone: 'info', big: true, sub: 'O projeto já vale para o país inteiro.' }
          : { icon: 'project', title: 'Grande Projeto concluído', text: `${who} concluiu: ${label}`, tone: 'warn' };
    }
  }
}

/** Fonte Central (2.1.0): o que vai para a faixa mundial (posse e manutenção, públicas) e o que fica só no registro. */
export function springAlertText(
  e: Extract<SimEvent, { type: 'spring' }>,
  mySlot: number,
  nameOf: (slot: number) => string,
): { world: Omit<WorldAlert, 'id' | 'at'> | null; log: { text: string; tone: 'info' | 'good' | 'warn' | 'bad' } } | null {
  const mine = e.owner === mySlot;
  switch (e.phase) {
    case 'captured': {
      if (e.owner < 0) {
        const log = { text: 'A Fonte Central ficou sem dono', tone: 'info' as const };
        return { world: { icon: 'spring', title: 'Fonte Central', text: log.text, tone: 'info' }, log };
      }
      const lost = e.prev === mySlot;
      const text = mine
        ? 'Tomamos a Fonte Central: a comida dela agora abastece nossas cidades'
        : lost
          ? `Perdemos a Fonte Central para ${nameOf(e.owner)}`
          : `${nameOf(e.owner)} tomou a Fonte Central`;
      const tone = mine ? 'good' : lost ? 'bad' : 'warn';
      return { world: { icon: 'spring', title: 'Fonte Central', text, tone }, log: { text, tone } };
    }
    case 'threatened':
      return mine ? { world: null, log: { text: 'A Fonte Central está sendo disputada: mande tropas para segurá-la', tone: 'bad' } } : null;
    case 'maintenance': {
      const cause = e.cause === 'nuclear' ? 'uma ogiva nuclear' : e.cause === 'sabotage' ? 'uma sabotagem' : 'um míssil';
      const minutes = Math.round((e.cause === 'nuclear' ? SPRING.nuclearSeconds : SPRING.maintSeconds) / 60);
      const byUs = e.by === mySlot;
      const text = byUs
        ? `Nosso ataque parou a Fonte Central: em manutenção por ${minutes} min`
        : mine
          ? `A Fonte Central foi atingida por ${cause}: em manutenção por ${minutes} min (mande cidadãos para acelerar)`
          : e.by !== undefined && e.by >= 0
            ? `${nameOf(e.by)} atingiu a Fonte Central com ${cause}: em manutenção por ${minutes} min`
            : `A Fonte Central foi atingida por ${cause}: em manutenção por ${minutes} min`;
      const tone = byUs ? 'good' : mine ? 'bad' : 'warn';
      return { world: { icon: 'spring', title: 'Fonte Central em manutenção', text, tone }, log: { text, tone } };
    }
    case 'restored':
      return mine ? { world: null, log: { text: 'A Fonte Central voltou a funcionar', tone: 'good' } } : null;
  }
}
