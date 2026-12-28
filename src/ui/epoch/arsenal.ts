import { epochOf } from '../../../shared/data/greatWar.ts';
import { AIRCRAFT, type AircraftType } from '../../../shared/sim/air.ts';
import { BUILDINGS, MILITARY_RESEARCH, UNITS, projectOf, researchLabelIn, unitLabelIn, type BuildingType, type MilitaryResearchId, type UnitType } from '../../../shared/sim/config.ts';
import { ARMORED_CAR_1914, TECH_LABEL_1914, epochHasUnit, type EpochWar } from '../../../shared/sim/epochArsenal.ts';
import type { SpecDef } from '../../../shared/sim/upgrades.ts';
import { TECHNOLOGIES, type TechDef, type TechId } from '../../../shared/strategic/technologies.ts';
import { useAppStore } from '../../state/useAppStore.ts';

/**
 * Arsenal da Grande Guerra na interface (23/12; o de 1939, 25/12): as regras estão em `shared/sim/epochArsenal.ts`; aqui, os
 * textos do que muda de cara em 1914. Fora do modo, tudo devolve o texto de sempre.
 */
export const isGreatWarMatch = (): 0 | 1 | 2 => epochOf(useAppStore.getState().match?.players[0]?.countryId);
/** Guerra da partida (1 = 1914, 2 = 1939, 0 = jogo normal): muda na virada e os painéis acompanham. */
export const useGreatWarMatch = (): 0 | 1 | 2 => useAppStore((s) => epochOf(s.match?.players[0]?.countryId));

interface Text {
  label: string;
  description: string;
}

const UNIT_TEXT: Partial<Record<UnitType, Partial<Text>>> = {
  apc: { description: 'Carro blindado com uma metralhadora na torre: rápido e bom para reconhecer e perseguir. A chapa é fina: vários soldados juntos, a metralhadora e o fuzil antitanque o param.' },
  at_infantry: { description: 'Fuzil antitanque de grosso calibre: perfura blindados e tanques (dano triplo contra veículos), mas é fraco contra infantaria.' },
  engineer: { description: 'Engenharia de combate: instala minas antitanque, detecta e remove as minas inimigas por perto e pavimenta estradas fora do território. Fraco em combate.' },
  mobile_aa: { description: 'Canhão antiaéreo sobre caminhão: acompanha as tropas e derruba aeronaves inimigas por perto.' },
  frigate: {
    description:
      'Navio rápido de escolta: combate outros navios, bombardeia construções na costa e é o único navio de superfície que atinge submarinos, com cargas de profundidade lançadas de perto. Tem defesa antiaérea própria e leva até 15 soldados a pé. Não atira em tropas em terra.',
  },
  submarine: { description: 'Navega na superfície e mergulha para atacar navios com torpedos. Só outro submarino e as cargas de profundidade do contratorpedeiro o atingem; não ataca construções nem tropas em terra.' },
  transport_ship: {
    description:
      'Barco baixo a motor, com prancha na proa para a praia: leva até 10 tropas a pé e 10 veículos pelo mar. Selecione as tropas e clique com o botão direito no lanchão para embarcar; com ele selecionado, botão direito na terra para desembarcar na costa. Sem arma: escolte-o. Afundado, a carga se perde.',
  },
  cargo_ship: {
    description:
      'Navio mercante movido a vapor: as vendas e compras por navio entre as nações só saem com cargueiros (cada cargueiro pronto leva uma remessa por vez, do Porto do vendedor ao do comprador). Sem arma.',
  },
  fishing_boat: {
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

/** O que muda na descrição em 1939 (25/12), por cima do texto de 1914. */
const UNIT_TEXT_1939: Partial<Record<UnitType, Partial<Text>>> = {
  apc: { description: UNITS.apc.description },
  machine_gun: {
    description:
      'Dois soldados com a metralhadora pesada Browning M2, refrigerada a ar, sobre tripé. Atira em rajadas e segura a infantaria que vem de frente, mas só depois de montada, e só cobre um setor à frente. Parada, monta sozinha virada para onde andou por último; para andar, desmonta antes. O ponto fraco são os lados: quem dá a volta obriga a equipe a virar o tripé. Quase não fere veículos nem construções.',
  },
  at_infantry: { description: 'Lança-rojão de ombro com escudo: perfura blindados e tanques (dano triplo contra veículos), mas é fraco contra infantaria.' },
  special_forces: { description: 'Tropa de elite com fuzil automático: rápida, com visão longa e fogo contínuo. Ótima para reconhecimento e para destruir edifícios.' },
  rocket_artillery: {
    description:
      'Tanque com uma caixa de foguetes sobre a torre: salvas de 12 foguetes com dano em área, que arrasam construções e grupos de tropas de longe. Não atira em alvos a menos de 7 de distância e não se aproxima das construções inimigas. Frágil e lento para recarregar.',
  },
  mobile_aa: { description: 'Chassi de lagartas com quatro canhões de 20 mm numa torre aberta: acompanha as tropas e derruba aeronaves inimigas por perto.' },
  transport_ship: {
    label: 'Lancha de Desembarque',
    description:
      'Lancha de desembarque de costado baixo, com a rampa inteira na proa: leva até 10 tropas a pé e 10 veículos pelo mar e, parada junto da costa, vira para a praia e baixa a rampa. Selecione as tropas e clique com o botão direito na lancha para embarcar; com ela selecionada, botão direito na terra para desembarcar na costa. Não ataca: escolte-a. Afundada, a carga se perde. Inspirada na LCVP Higgins, usada nos desembarques de 1943 a 1945.',
  },
  battleship: {
    description:
      'O navio mais forte da Segunda Grande Guerra: dez canhões pesados em três torres (duas quádruplas e uma dupla), blindagem grossa e longo alcance. Afunda outros navios e bombardeia construções na costa (não atira em tropas em terra). Lento e caro; não atinge submarinos nem aviões: leve escolta. Inspirado no King George V, encouraçado britânico de 1940.',
  },
  cargo_ship: {
    description:
      'Navio mercante movido a vapor, com cinco porões, paus de carga e vagões amarrados no convés: as vendas e compras por navio entre as nações só saem com cargueiros (cada cargueiro pronto leva uma remessa por vez, do Porto do vendedor ao do comprador). Sem arma. Inspirado no Thistlegorm, cargueiro britânico afundado no mar Vermelho em outubro de 1941, com nove mortos.',
  },
  fishing_boat: {
    label: 'Pesqueiro a motor',
    description:
      'Barco de pesca de madeira, com motor e uma pequena vela na popa: sai sozinho do Porto, pesca perto da costa e volta para descarregar comida (precisa de silo com espaço). Até 3 por Porto; cada um novo custa 18% a mais. Sem arma: em guerra, o inimigo pode afundá-lo. Inspirado no Changri-lá, pesqueiro brasileiro afundado em julho de 1943, com dez pescadores mortos.',
  },
  towed_artillery: {
    description:
      'Obuseiro de campanha de 105 mm puxado por caminhão, com a guarnição a bordo. Para atirar, para e abre as pernas da peça; para andar, desmonta antes. Alcance longo e pouca visão: precisa de outras unidades para enxergar os alvos. A guarnição cai com a vida: com menos gente, a recarga fica mais lenta.',
  },
};
const RESEARCH_TEXT_1939: Partial<Record<MilitaryResearchId, Partial<Text>>> = {
  rocket_systems: { description: 'Salvas de foguetes sobre chassi de tanque: libera o Lança-Foguetes.' },
  special_operations: { description: 'Comandos, atiradores e agentes infiltrados: libera as Forças Especiais, o Franco Atirador e o Espião.' },
  mobile_air_defense: { description: 'Canhões automáticos em torre sobre lagartas: libera a Antiaérea Móvel.' },
  antitank_weapons: { description: 'Foguetes de carga oca disparados do ombro: libera a Infantaria Antitanque.' },
};
const isSecondWar = (): boolean => isGreatWarMatch() === 2;

const BUILDING_TEXT: Partial<Record<BuildingType, Partial<Text>>> = {
  research_center: {
    description:
      'Oficinas e campo de provas: pesquisa o que libera tropas novas (tanque, antitanque, engenheiro, antiaérea, franco atirador e espião). A pesquisa anda com os 3 pesquisadores e acelera com o orçamento nacional de P&D.',
  },
  // o mesmo texto de hoje, com a ronda no lugar da viatura (o raio vem da regra)
  police_station: { description: BUILDINGS.police_station.description.replace('a viatura vigia', 'a ronda a pé e de bicicleta vigia') },
  port: { description: 'Construído na margem da água. Despacha e recebe as cargas do comércio por navio (600 por viagem) e produz os navios: lanchão de desembarque, cargueiro, pesqueiro, contratorpedeiro, submarino e encouraçado.' },
  airbase: { description: 'Campo de grama e hangares de lona para 4 aeronaves. Produz caças, aviões de reconhecimento e bombardeiros; com um zepelim inimigo à vista, os caças prontos decolam sozinhos. Cada aeronave exige um piloto (recruta) e consome petróleo por missão e manutenção.' },
};

/** O que muda nas construções em 1939. */
const BUILDING_TEXT_1939: Partial<Record<BuildingType, Partial<Text>>> = {
  research_center: {
    description:
      'Oficinas e campo de provas: pesquisa o que libera tropas novas (tanque, antitanque, engenheiro, antiaérea, lança-foguetes, Forças Especiais, franco atirador e espião). A pesquisa anda com os 3 pesquisadores e acelera com o orçamento nacional de P&D.',
  },
  airbase: { description: 'Pista pavimentada, hangar duplo e alojamentos para 4 aeronaves. Produz caças, aviões de reconhecimento e bombardeiros. Cada aeronave exige um piloto (recruta) e consome petróleo por missão e manutenção.' },
  coast_gun: {
    description:
      'Canhão de 16 polegadas (406 mm) sobre uma laje redonda de concreto à beira da água. Só atira em navios, e de mais longe que o contratorpedeiro; o encouraçado ainda alcança mais que ele, então use dois ou mais juntos. Não atinge submarinos, tropas nem aviões: proteja a retaguarda.',
  },
  airship_hangar: { description: 'Hangar desativado: os zepelins saíram de serviço. Pode ficar de pé ou ser demolido.' },
  missile_silo: {
    label: projectOf('missile_silo', 2)!.label!,
    description:
      'Grande Projeto Nacional: o V-2 foi o primeiro míssil balístico de longo alcance. Constrói e guarda até 2 foguetes (produção cara e lenta). A carreta ergue o foguete na mesa de lançamento; lançar exige pesquisa, guerra com o dono do alvo e confirmação: preparar → autorizar → lançar. Em voo, nenhuma defesa o derruba: só destruindo a base antes. Um por nação. Na história, estima-se que os ataques com o V-2 mataram cerca de 9 mil pessoas, e outras 12 mil morreram no trabalho forçado de fabricá-lo.',
  },
};

const RESEARCH_TEXT: Partial<Record<MilitaryResearchId, Partial<Text>>> = {
  antitank_weapons: { description: 'Fuzis de grosso calibre contra blindados: libera a Infantaria Antitanque.' },
  mobile_air_defense: { description: 'Canhão de tiro alto sobre caminhão: libera a Antiaérea Móvel.' },
  special_operations: { description: 'Seleção de atiradores e agentes infiltrados: libera o Franco Atirador e o Espião.' },
};

/** Nomes em `TECH_LABEL_1914` (o servidor também os usa); aqui, as descrições e o que cada uma libera. */
const TECH_TEXT: Partial<Record<TechId, Partial<TechDef>>> = {
  digital_comms: { description: 'Aparelhos de centelha em código Morse, levados até a trincheira.', unlocks: ['Melhoria "Telégrafo sem fio" (todas as tropas): +2 de visão e disparo 8% mais rápido'] },
  sensor_optics: { description: 'Telêmetros de coincidência e lunetas de pontaria.', unlocks: ['Melhoria "Telêmetro óptico" (veículos e navios): +2 de visão e +1 de alcance'] },
  composite_armor: {
    description: 'Aços especiais para proteger homens e máquinas.',
    unlocks: ['Melhoria "Chapas de aço reforçadas" (veículos e navios): +25% de vida', 'Melhoria "Couraça de trincheira" (infantaria): +15% de vida'],
  },
  guided_munitions: { description: 'Balas com núcleo de aço endurecido e granadas perfurantes.', unlocks: ['Melhoria "Munição de núcleo de aço" (todas as tropas): +15% de dano', 'Melhorias da torre a partir do nível 4'] },
  efficient_propulsion: {
    description: 'Motores mais fortes, com menos fumaça e menos panes.',
    unlocks: ['Melhoria "Motor reforçado" (veículos e navios): +12% de velocidade e −30% de desgaste fora de linha de suprimento'],
  },
  logistics: { description: 'Trens, depósitos e caminhões coordenados com a frente.' },
  rapid_training: { description: 'Campos de instrução e manuais que encurtam a formação das tropas.' },
  modular_construction: { description: 'Vigas e painéis cortados na fábrica e montados no local.' },
  agricultural_mechanization: { description: 'Tratores, debulhadoras e silos no lugar da enxada.' },
  mechanized_extraction: { description: 'Perfuratrizes a ar comprimido, britadores e guinchos a vapor.' },
  automation: { description: 'Linha de montagem móvel e peças intercambiáveis.' },
  advanced_drilling: { description: 'Broca rotativa e lama de perfuração para poços mais fundos.' },
  territorial_administration: { unlocks: ['+20% no raio de território das construções (fronteiras maiores)'] },
  road_engineering: { description: 'Terraplenagem, macadame e pontes fora das cidades.' },
  foreign_trade: { description: 'Alfândega, câmbio e contratos de fornecimento com outros países.' },
  naval_logistics: { description: 'Cais, guindastes a vapor e embarque de tropas pelo mar.', unlocks: ['Porto: cargas do comércio por navio', 'Lanchão de Desembarque: tropas pelo mar até outra costa'] },
  urban_planning: { description: 'Ruas planejadas, bondes e redes de água e esgoto.' },
  public_health: { description: 'Hospitais, vacinação e enfermeiras formadas.' },
  public_security: { description: 'Delegacias, rondas a pé e telefone nos postos de polícia.' },
  higher_education: { description: 'Universidades, bibliotecas e laboratórios.' },
  steelmaking: { description: 'Altos-fornos, aciaria e laminação.' },
  oil_refining: { description: 'Destilação e tanques de gasolina e óleo combustível.' },
  military_aviation: { description: 'Biplanos de combate, pilotos e campos de pouso.', unlocks: ['Base Aérea: caças, reconhecimento e bombardeiros', 'Hangar de Zepelins (Grande Projeto)'] },
  submarine_warfare: { description: 'Casco duplo, tanques de lastro, periscópio e torpedos.', unlocks: ['Submarino de Ataque: afunda navios; só outro submarino e as cargas de profundidade do contratorpedeiro o atingem'] },
  naval_warfare: { unlocks: ['Contratorpedeiro: combate navios e submarinos, bombardeia a costa, tem antiaérea e leva 15 soldados', 'Encouraçado: o navio mais forte contra a costa e contra outros navios'] },
};
/** O que muda no texto das pesquisas em 1939. */
const TECH_TEXT_1939: Partial<Record<TechId, Partial<TechDef>>> = {
  ballistic_missiles: {
    description: 'Motor de álcool e oxigênio líquido, giroscópios e lemes no jato.',
    unlocks: ['Base de Foguetes V-2 (Grande Projeto): até 2 foguetes', 'Lançamento com preparação e autorização; em voo, nenhuma defesa o derruba'],
  },
  military_aviation: { description: 'Caças de asa única, pilotos e campos de pouso.' },
};

const text = (epoch: EpochWar, base: Text, over: Partial<Text> | undefined): Text => (epoch && over ? { label: over.label ?? base.label, description: over.description ?? base.description } : base);

export const unitText = (u: UnitType, epoch: EpochWar): Text => ({ ...text(epoch, UNITS[u], (isSecondWar() && UNIT_TEXT_1939[u]) || UNIT_TEXT[u]), label: (epoch && isSecondWar() && UNIT_TEXT_1939[u]?.label) || unitLabelIn(u, epoch) });
/** Dano mostrado no cartão: o blindado de 1914 bate menos (`ARMORED_CAR_1914`). */
export const unitDamage = (u: UnitType, epoch: EpochWar): number => Math.round(UNITS[u].weapon.damage * (u === 'apc' && epoch && !isSecondWar() ? ARMORED_CAR_1914.damageMul : 1) * 10) / 10;
/** Nome da tropa na partida atual. */
export const unitName = (u: UnitType): string => unitText(u, isGreatWarMatch()).label;
export const buildingText = (b: BuildingType, epoch: EpochWar): Text => text(epoch, BUILDINGS[b], (isSecondWar() && BUILDING_TEXT_1939[b]) || BUILDING_TEXT[b]);
/** Nome da construção na partida atual. */
export const buildingName = (b: BuildingType): string => buildingText(b, isGreatWarMatch()).label;
/** O míssil da partida: o V-2 em 1939, o balístico de hoje no resto. */
export const isV2 = isSecondWar;
export const militaryResearchText = (id: MilitaryResearchId, epoch: EpochWar): Text => ({ ...text(epoch, MILITARY_RESEARCH[id], (isSecondWar() && RESEARCH_TEXT_1939[id]) || RESEARCH_TEXT[id]), label: researchLabelIn(id, epoch) });
export const techText = (id: TechId, epoch: EpochWar): TechDef => (epoch ? { ...TECHNOLOGIES[id], ...TECH_TEXT[id], ...(isSecondWar() ? TECH_TEXT_1939[id] : {}), label: TECH_LABEL_1914[id] ?? TECHNOLOGIES[id].label } : TECHNOLOGIES[id]);

/** Especializações citando máquinas de hoje: em 1914, o mesmo efeito com outra explicação. */
const SPEC_TEXT: Record<string, Partial<Pick<SpecDef, 'label' | 'summary'>>> = {
  'farm:intensive': { summary: 'Adubo, irrigação e rotação de culturas.' },
  'oil_well:enhanced': { label: 'Bombeamento reforçado', summary: 'Mais bombas a vapor trabalhando no mesmo campo.' },
  'oil_well:lean': { summary: 'Uma só casa de máquinas move várias bombas, com menos gente.' },
  'residential:self_sufficient': { label: 'Vila com hortas', summary: 'Cisternas, hortas e lavanderia comum.' },
  'factory:energy': { summary: 'Fornos e prensas que aproveitam melhor o calor.' },
  'factory:advanced': { label: 'Aço de melhor qualidade', summary: 'Chapas e peças escolhidas uma a uma.' },
};
export function specText(type: BuildingType, spec: SpecDef, epoch: EpochWar): SpecDef {
  return epoch ? { ...spec, ...SPEC_TEXT[`${type}:${spec.id}`] } : spec;
}
export const aircraftLabel = (a: AircraftType, epoch: EpochWar): string => (epoch && a === 'fighter' ? (isSecondWar() ? 'Caça' : 'Caça biplano') : AIRCRAFT[a].label);

/** Tropas que uma pesquisa militar libera nesta partida (em 1914, só as da época). */
export const unlockedBy = (id: MilitaryResearchId, epoch: EpochWar): UnitType[] => (Object.keys(UNITS) as UnitType[]).filter((u) => UNITS[u].requires === id && (!epoch || epochHasUnit(u, epoch)));
