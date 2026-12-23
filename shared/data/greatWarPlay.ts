import type { CountryBonus } from '../sim/countryBonus.ts';
import type { RegionProfile } from '../sim/matchMap.ts';
import type { CountryGeo } from './geography.ts';
import type { Biome, SectorDef } from './sectors.ts';
import { GREAT_WAR_FIGURES, GREAT_WAR_NATIONS, greatWarId, greatWarOf } from './greatWar.ts';

/**
 * Os 24 países da Grande Guerra dentro da partida (Primeira, 1914): capital, cidades com o nome e as fronteiras da época,
 * região inicial e bônus. Todos começam iguais, como no jogo normal; o bônus é pequeno e só usa ganchos que não
 * dependem de tropa (coleta, obra, formação), para continuar valendo quando as tropas de época entrarem.
 * A Segunda ganha a própria tabela junto com a virada de era.
 */
interface Play {
  region: CountryGeo['region'];
  isoNumeric: string;
  capital: [name: string, lat: number, lon: number];
  profile: RegionProfile;
  biome: Biome;
  coast?: true;
  bonus: CountryBonus;
  cities: string[];
}

const c = (list: string): string[] => list.split(', ');

const PLAY_1914: Record<string, Play> = {
  DEU: { region: 'europe', isoNumeric: '276', capital: ['Berlim', 52.52, 13.4], profile: 'mountains', biome: 'temperate', bonus: { title: 'Indústria do Ruhr', description: '+15% de ferro e +15% de carvão extraídos.', gatherMul: { iron: 1.15, coal: 1.15 } }, cities: c('Hamburgo, Munique, Leipzig, Dresden, Colônia, Breslau, Frankfurt, Düsseldorf, Nuremberg, Hanôver, Essen, Stuttgart, Königsberg, Danzig, Estrasburgo, Kiel') },
  AUH: { region: 'europe', isoNumeric: '040', capital: ['Viena', 48.21, 16.37], profile: 'balanced', biome: 'temperate', bonus: { title: 'Minas da Boêmia', description: '+20% de carvão e +10% de ferro extraídos.', gatherMul: { coal: 1.2, iron: 1.1 } }, cities: c('Budapeste, Praga, Trieste, Lemberg, Cracóvia, Graz, Brno, Zagreb, Sarajevo, Pressburgo, Linz, Innsbruck, Szeged, Debrecen, Kolozsvár, Fiume') },
  OTT: { region: 'middle_east', isoNumeric: '792', capital: ['Constantinopla', 41.01, 28.98], profile: 'mountains', biome: 'arid', coast: true, bonus: { title: 'Reservistas da Anatólia', description: 'Recrutas 20% mais baratos.', recruitCostMul: 0.8 }, cities: c('Esmirna, Bagdá, Damasco, Alepo, Beirute, Jerusalém, Bursa, Angorá, Edirne, Basra, Mossul, Konya, Trebizonda, Erzurum, Adana, Medina') },
  BGR: { region: 'europe', isoNumeric: '100', capital: ['Sófia', 42.7, 23.32], profile: 'fertile', biome: 'temperate', bonus: { title: 'Mobilização geral', description: 'Tropas produzidas 15% mais rápido.', unitTimeMul: 0.85 }, cities: c('Plovdiv, Varna, Ruse, Burgas, Stara Zagora, Pleven, Sliven, Shumen, Haskovo, Gabrovo, Vidin, Veliko Tarnovo, Pazardzhik, Yambol, Vratsa, Kyustendil') },
  GBR: { region: 'europe', isoNumeric: '826', capital: ['Londres', 51.51, -0.13], profile: 'balanced', biome: 'temperate', coast: true, bonus: { title: 'Carvão de Gales', description: '+25% de carvão extraído.', gatherMul: { coal: 1.25 } }, cities: c('Glasgow, Birmingham, Liverpool, Manchester, Dublin, Belfast, Sheffield, Leeds, Edimburgo, Bristol, Cardiff, Newcastle, Portsmouth, Southampton, Nottingham, Aberdeen') },
  FRA: { region: 'europe', isoNumeric: '250', capital: ['Paris', 48.86, 2.35], profile: 'fertile', biome: 'temperate', bonus: { title: 'Trigo da Beauce', description: '+15% de comida e +10% de pedra.', gatherMul: { food: 1.15, stone: 1.1 } }, cities: c('Marselha, Lyon, Bordeaux, Lille, Nantes, Toulouse, Saint-Étienne, Nice, Le Havre, Rouen, Reims, Nancy, Toulon, Verdun, Amiens, Brest') },
  RUS: { region: 'europe', isoNumeric: '643', capital: ['São Petersburgo', 59.94, 30.31], profile: 'forest', biome: 'cold', coast: true, bonus: { title: 'Taiga e grandes reservas', description: 'Recrutas 10% mais baratos e +15% de madeira.', recruitCostMul: 0.9, gatherMul: { wood: 1.15 } }, cities: c('Moscou, Kiev, Odessa, Riga, Tiflis, Kazan, Baku, Carcóvia, Saratov, Minsk, Vilna, Tsaritsyn, Rostov do Don, Samara, Omsk, Vladivostok') },
  ITA: { region: 'europe', isoNumeric: '380', capital: ['Roma', 41.9, 12.5], profile: 'mountains', biome: 'temperate', bonus: { title: 'Engenharia alpina', description: 'Obras 10% mais rápidas e +10% de pedra.', buildTimeMul: 0.9, gatherMul: { stone: 1.1 } }, cities: c('Nápoles, Milão, Turim, Palermo, Gênova, Florença, Veneza, Bolonha, Catânia, Messina, Bari, Verona, Livorno, Pádua, Ancona, Cagliari') },
  USA: { region: 'americas', isoNumeric: '840', capital: ['Washington', 38.9, -77.04], profile: 'fertile', biome: 'temperate', bonus: { title: 'Linha de montagem', description: 'Tropas produzidas 15% mais rápido.', unitTimeMul: 0.85 }, cities: c('Nova York, Chicago, Filadélfia, Saint Louis, Boston, Cleveland, Baltimore, Pittsburgh, Detroit, São Francisco, Buffalo, Los Angeles, Nova Orleans, Milwaukee, Cincinnati, Seattle') },
  JPN: { region: 'asia_pacific', isoNumeric: '392', capital: ['Tóquio', 35.68, 139.69], profile: 'mountains', biome: 'temperate', coast: true, bonus: { title: 'Industrialização acelerada', description: 'Obras 15% mais rápidas.', buildTimeMul: 0.85 }, cities: c('Osaka, Kyoto, Nagoya, Kobe, Yokohama, Nagasaki, Hiroshima, Kanazawa, Sendai, Kure, Fukuoka, Sapporo, Sasebo, Kagoshima, Hakodate, Niigata') },
  SRB: { region: 'europe', isoNumeric: '688', capital: ['Belgrado', 44.79, 20.45], profile: 'mountains', biome: 'temperate', bonus: { title: 'Guerra nas montanhas', description: 'Metade do atrito em território inimigo e +10% de pedra.', attritionMul: 0.5, gatherMul: { stone: 1.1 } }, cities: c('Niš, Kragujevac, Skopje, Bitola, Šabac, Valjevo, Leskovac, Užice, Požarevac, Pristina, Smederevo, Kruševac, Čačak, Vranje, Pirot, Zaječar') },
  BEL: { region: 'europe', isoNumeric: '056', capital: ['Bruxelas', 50.85, 4.35], profile: 'balanced', biome: 'temperate', bonus: { title: 'Siderurgia da Valônia', description: '+15% de ferro e +10% de carvão extraídos.', gatherMul: { iron: 1.15, coal: 1.1 } }, cities: c('Antuérpia, Gand, Liège, Charleroi, Bruges, Namur, Lovaina, Mons, Ostende, Malinas, Ypres, Tournai, Verviers, Courtrai, Dinant, Hasselt') },
  ROU: { region: 'europe', isoNumeric: '642', capital: ['Bucareste', 44.43, 26.1], profile: 'oil', biome: 'grassland', bonus: { title: 'Petróleo de Ploiești', description: '+25% de petróleo extraído.', gatherMul: { oil: 1.25 } }, cities: c('Iași, Galați, Brăila, Ploiești, Craiova, Constança, Botoșani, Buzău, Bacău, Focșani, Pitești, Bârlad, Turnu Severin, Giurgiu, Târgoviște, Roman') },
  GRC: { region: 'europe', isoNumeric: '300', capital: ['Atenas', 37.98, 23.73], profile: 'mountains', biome: 'arid', coast: true, bonus: { title: 'Mármore do Pentélico', description: '+25% de pedra extraída.', gatherMul: { stone: 1.25 } }, cities: c('Tessalônica, Pireu, Patras, Volos, Larissa, Cavala, Janina, Heraclião, Chania, Corfu, Calamata, Serres, Trípoli, Lâmia, Corinto, Ermópolis') },
  PRT: { region: 'europe', isoNumeric: '620', capital: ['Lisboa', 38.72, -9.14], profile: 'forest', biome: 'temperate', coast: true, bonus: { title: 'Cortiça e pinhais', description: '+20% de madeira e +5% de comida.', gatherMul: { wood: 1.2, food: 1.05 } }, cities: c('Porto, Coimbra, Braga, Setúbal, Funchal, Évora, Covilhã, Aveiro, Faro, Viseu, Guimarães, Santarém, Ponta Delgada, Beja, Bragança, Leiria') },
  ESP: { region: 'europe', isoNumeric: '724', capital: ['Madri', 40.42, -3.7], profile: 'mountains', biome: 'arid', bonus: { title: 'Ferro de Biscaia', description: '+20% de ferro extraído.', gatherMul: { iron: 1.2 } }, cities: c('Barcelona, Valência, Sevilha, Saragoça, Málaga, Bilbau, Múrcia, Granada, Valladolid, Cádiz, Cartagena, Oviedo, Santander, Corunha, Córdoba, Palma') },
  BRA: { region: 'americas', isoNumeric: '076', capital: ['Rio de Janeiro', -22.91, -43.17], profile: 'forest', biome: 'tropical', coast: true, bonus: { title: 'Café e floresta', description: '+15% de comida e tropas 15% mais rápidas na floresta.', gatherMul: { food: 1.15 }, forestSpeedMul: 1.15 }, cities: c('São Paulo, Salvador, Recife, Belém, Porto Alegre, Manaus, Belo Horizonte, Fortaleza, Curitiba, Santos, São Luís, Maceió, Niterói, Natal, Florianópolis, Teresina') },
  CAN: { region: 'americas', isoNumeric: '124', capital: ['Ottawa', 45.42, -75.7], profile: 'forest', biome: 'cold', bonus: { title: 'Madeira e trigo', description: '+15% de madeira e +10% de comida.', gatherMul: { wood: 1.15, food: 1.1 } }, cities: c('Montreal, Toronto, Winnipeg, Vancouver, Hamilton, Quebec, Halifax, Calgary, Edmonton, London, Victoria, Regina, Saskatoon, Saint John, Kingston, Sherbrooke') },
  AUS: { region: 'asia_pacific', isoNumeric: '036', capital: ['Melbourne', -37.81, 144.96], profile: 'mountains', biome: 'arid', coast: true, bonus: { title: 'Minas de Broken Hill', description: '+20% de ferro e +10% de pedra extraídos.', gatherMul: { iron: 1.2, stone: 1.1 } }, cities: c('Sydney, Adelaide, Brisbane, Perth, Newcastle, Ballarat, Bendigo, Hobart, Geelong, Broken Hill, Launceston, Fremantle, Rockhampton, Townsville, Kalgoorlie, Darwin') },
  CHN: { region: 'asia_pacific', isoNumeric: '156', capital: ['Pequim', 39.9, 116.41], profile: 'fertile', biome: 'temperate', bonus: { title: 'País mais populoso', description: 'Recrutas 25% mais baratos.', recruitCostMul: 0.75 }, cities: c("Xangai, Cantão, Tianjin, Hankou, Nanquim, Chongqing, Chengdu, Suzhou, Hangzhou, Mukden, Xi'an, Changsha, Fuzhou, Harbin, Kunming, Jinan") },
  THA: { region: 'asia_pacific', isoNumeric: '764', capital: ['Bangcoc', 13.75, 100.5], profile: 'fertile', biome: 'tropical', bonus: { title: 'Arroz do Chao Phraya', description: '+25% de comida colhida.', gatherMul: { food: 1.25 } }, cities: c('Chiang Mai, Ayutthaya, Nakhon Ratchasima, Songkhla, Phitsanulok, Lampang, Lopburi, Phuket, Ubon, Udon, Nakhon Si Thammarat, Ratchaburi, Chonburi, Sukhothai, Lamphun, Phetchaburi') },
  POL: { region: 'europe', isoNumeric: '616', capital: ['Varsóvia', 52.23, 21.01], profile: 'fertile', biome: 'temperate', bonus: { title: 'Bacia de Dąbrowa', description: '+15% de carvão e +10% de comida.', gatherMul: { coal: 1.15, food: 1.1 } }, cities: c('Łódź, Lublin, Częstochowa, Radom, Kalisz, Płock, Kielce, Sosnowiec, Siedlce, Piotrków, Włocławek, Łomża, Suwałki, Zamość, Chełm, Białystok') },
  FIN: { region: 'europe', isoNumeric: '246', capital: ['Helsinque', 60.17, 24.94], profile: 'forest', biome: 'cold', coast: true, bonus: { title: 'Guerra na floresta', description: 'Tropas 25% mais rápidas na floresta e +10% de madeira.', forestSpeedMul: 1.25, gatherMul: { wood: 1.1 } }, cities: c('Turku, Tampere, Viborg, Vaasa, Oulu, Pori, Kuopio, Hämeenlinna, Lahti, Kotka, Rauma, Kokkola, Jyväskylä, Mikkeli, Hanko, Tornio') },
  ALB: { region: 'europe', isoNumeric: '008', capital: ['Durrës', 41.32, 19.45], profile: 'mountains', biome: 'temperate', coast: true, bonus: { title: 'Terras altas', description: 'Metade do atrito em território inimigo e +10% de madeira.', attritionMul: 0.5, gatherMul: { wood: 1.1 } }, cities: c('Tirana, Shkodër, Vlorë, Elbasan, Korçë, Berat, Gjirokastër, Lezhë, Fier, Krujë, Lushnjë, Kavajë, Pogradec, Sarandë, Peshkopi, Kukës') },
};

const play = (countryId: string | undefined): Play | undefined => {
  const g = countryId ? greatWarOf(countryId) : undefined;
  return g?.epoch === 1 ? PLAY_1914[g.nation.id] : undefined;
};

export const greatWarBonus = (id: string | undefined): CountryBonus | undefined => play(id)?.bonus;
export const greatWarProfile = (id: string | undefined): RegionProfile | undefined => play(id)?.profile;
export const greatWarCities = (id: string | undefined): readonly string[] | undefined => play(id)?.cities;

export function greatWarGeo(id: string): CountryGeo | undefined {
  const p = play(id);
  return p && { id, region: p.region, isoNumeric: p.isoNumeric, capital: { name: p.capital[0], lat: p.capital[1], lon: p.capital[2] } };
}

/** Operações contra país de fora da partida: por ora, só a região da capital (nada de polos e bases de hoje em 1914). */
export const GREAT_WAR_SECTORS: readonly SectorDef[] = GREAT_WAR_NATIONS.map((n) => {
  const p = PLAY_1914[n.id]!;
  const id = greatWarId(1, n.id);
  return { id: `${id}-capital`, countryId: id, name: p.capital[0], lat: p.capital[1], lon: p.capital[2], biome: p.biome, coast: !!p.coast, river: false, mountains: p.profile === 'mountains', infra: ['road', 'rail', 'industry'], share: 0.4 };
});

/**
 * População e PIB para o tamanho dos países de fora na diplomacia. Cinco países não têm PIB nas fontes: ali vale uma
 * conta do jogo (US$ 1.500 por habitante), marcada como `guess` e nunca mostrada como dado.
 */
export function greatWarScale(id: string): { population: number; gdpUsd: number; guess: boolean } | undefined {
  const g = greatWarOf(id);
  const f = g && GREAT_WAR_FIGURES[g.epoch][g.stage.key];
  return f && { population: f[0] * 1e6, gdpUsd: f[1] ? f[1] * 1e9 : f[0] * 1.5e9, guess: !f[1] };
}
