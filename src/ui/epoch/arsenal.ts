import { epochOf } from '../../../shared/data/greatWar.ts';
import { AIRCRAFT, type AircraftType } from '../../../shared/sim/air.ts';
import { BUILDINGS, MILITARY_RESEARCH, UNITS, type BuildingType, type MilitaryResearchId, type UnitType } from '../../../shared/sim/config.ts';
import { inUnits1914 } from '../../../shared/sim/epochArsenal.ts';
import { TECHNOLOGIES, type TechDef, type TechId } from '../../../shared/strategic/technologies.ts';
import { useAppStore } from '../../state/useAppStore.ts';

/**
 * Arsenal da Primeira Grande Guerra na interface (23/12): as regras estão em `shared/sim/epochArsenal.ts`; aqui, os
 * textos do que muda de cara em 1914. Fora do modo, tudo devolve o texto de sempre.
 */
export const isGreatWarMatch = (): boolean => !!epochOf(useAppStore.getState().match?.players[0]?.countryId);
export const useGreatWarMatch = (): boolean => useAppStore((s) => !!epochOf(s.match?.players[0]?.countryId));

interface Text {
  label: string;
  description: string;
}

const UNIT_TEXT: Partial<Record<UnitType, Partial<Text>>> = {
  at_infantry: { description: 'Fuzil antitanque de grosso calibre: perfura blindados e tanques (dano triplo contra veículos), mas é fraco contra infantaria.' },
  mobile_aa: { description: 'Canhão antiaéreo sobre caminhão: acompanha as tropas e derruba aeronaves inimigas por perto.' },
  frigate: {
    label: 'Contratorpedeiro',
    description:
      'Navio rápido de escolta: combate outros navios, bombardeia construções na costa e é o único navio de superfície que atinge submarinos, com cargas de profundidade lançadas de perto. Tem defesa antiaérea própria e leva até 15 soldados a pé. Não atira em tropas em terra.',
  },
  submarine: { description: 'Navega na superfície e mergulha para atacar navios com torpedos. Só outro submarino e as cargas de profundidade do contratorpedeiro o atingem; não ataca construções nem tropas em terra.' },
  transport_ship: {
    label: 'Lanchão de Desembarque',
    description:
      'Barco baixo a motor, com prancha na proa para a praia: leva até 10 tropas a pé e 10 veículos pelo mar. Selecione as tropas e clique com o botão direito no lanchão para embarcar; com ele selecionado, botão direito na terra para desembarcar na costa. Sem arma: escolte-o. Afundado, a carga se perde.',
  },
  cargo_ship: {
    label: 'Cargueiro a vapor',
    description:
      'Navio mercante movido a vapor: as vendas e compras por navio entre as nações só saem com cargueiros (cada cargueiro pronto leva uma remessa por vez, do Porto do vendedor ao do comprador). Sem arma.',
  },
  fishing_boat: {
    label: 'Pesqueiro a vapor',
    description:
      'Barco de pesca civil: sai sozinho do Porto, pesca no mar perto da costa e volta para descarregar comida (precisa de silo com espaço). Até 3 por Porto; cada um novo custa 18% a mais. Sem arma: em guerra, o inimigo pode afundá-lo.',
  },
  sniper: {
    description:
      'Dupla de atirador e observador, com fuzil de luneta: longo alcance, dois tiros derrubam um soldado. Parado e sem atirar, se camufla; o tiro o revela por alguns segundos. Quase não fere veículos. Até 3 por nação.',
  },
  towed_artillery: {
    description:
      'Obuseiro pesado puxado por caminhão, com a guarnição a bordo. Para atirar, para e monta a peça; para andar, desmonta antes. Alcance longo e pouca visão: precisa de outras unidades para enxergar os alvos. A guarnição cai com a vida: com menos gente, a recarga fica mais lenta.',
  },
};

const BUILDING_TEXT: Partial<Record<BuildingType, Partial<Text>>> = {
  research_center: {
    description:
      'Oficinas e campo de provas: pesquisa o que libera tropas novas (tanque, antitanque, engenheiro, antiaérea, franco atirador e espião). A pesquisa anda com os 3 pesquisadores e acelera com o orçamento nacional de P&D.',
  },
  airbase: { description: 'Campo de grama e hangares de lona para 4 aeronaves. Produz caças, aviões de reconhecimento e bombardeiros; com um zepelim inimigo à vista, os caças prontos decolam sozinhos. Cada aeronave exige um piloto (recruta) e consome petróleo por missão e manutenção.' },
};

const RESEARCH_TEXT: Partial<Record<MilitaryResearchId, Partial<Text>>> = {
  antitank_weapons: { description: 'Fuzis de grosso calibre contra blindados: libera a Infantaria Antitanque.' },
  mobile_air_defense: { description: 'Canhão de tiro alto sobre caminhão: libera a Antiaérea Móvel.' },
  special_operations: { label: 'Atiradores e espionagem', description: 'Seleção de atiradores e agentes infiltrados: libera o Franco Atirador e o Espião.' },
};

const TECH_TEXT: Partial<Record<TechId, Partial<TechDef>>> = {
  military_aviation: { description: 'Biplanos de combate, pilotos e campos de pouso.', unlocks: ['Base Aérea: caças, reconhecimento e bombardeiros', 'Hangar de Zepelins (Grande Projeto)'] },
  submarine_warfare: { description: 'Casco duplo, tanques de lastro, periscópio e torpedos.' },
  naval_warfare: { unlocks: ['Contratorpedeiro: combate navios e submarinos, bombardeia a costa, tem antiaérea e leva 15 soldados', 'Encouraçado: o navio mais forte contra a costa e contra outros navios'] },
};

const text = (epoch: boolean, base: Text, over: Partial<Text> | undefined): Text => (epoch && over ? { label: over.label ?? base.label, description: over.description ?? base.description } : base);

export const unitText = (u: UnitType, epoch: boolean): Text => text(epoch, UNITS[u], UNIT_TEXT[u]);
/** Nome da tropa na partida atual. */
export const unitName = (u: UnitType): string => unitText(u, isGreatWarMatch()).label;
export const buildingText = (b: BuildingType, epoch: boolean): Text => text(epoch, BUILDINGS[b], BUILDING_TEXT[b]);
export const militaryResearchText = (id: MilitaryResearchId, epoch: boolean): Text => text(epoch, MILITARY_RESEARCH[id], RESEARCH_TEXT[id]);
export const techText = (id: TechId, epoch: boolean): TechDef => (epoch && TECH_TEXT[id] ? { ...TECHNOLOGIES[id], ...TECH_TEXT[id] } : TECHNOLOGIES[id]);
export const aircraftLabel = (a: AircraftType, epoch: boolean): string => (epoch && a === 'fighter' ? 'Caça biplano' : AIRCRAFT[a].label);

/** Tropas que uma pesquisa militar libera nesta partida (em 1914, só as da época). */
export const unlockedBy = (id: MilitaryResearchId, epoch: boolean): UnitType[] => (Object.keys(UNITS) as UnitType[]).filter((u) => UNITS[u].requires === id && (!epoch || inUnits1914(u)));
