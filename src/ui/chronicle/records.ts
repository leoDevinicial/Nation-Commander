/**
 * Fichas reais dos veículos e armas da Grande Guerra (27/12): história de verdade, pesquisada, sempre à parte da história que a tropa
 * faz na partida. Fontes em `docs/DIARIO_DA_PARTIDA.md`. Número em que as fontes divergem não entra.
 */
import type { Quad } from '../epoch/quad.ts';

export interface RealRecord {
  name: string;
  text: Quad;
}

const FIRST: Record<string, RealRecord> = {
  tank: {
    name: 'Renault FT',
    text: [
      'França, 1917. O primeiro tanque feito em série com torre que gira por inteiro. Motor atrás, motorista na frente: quase todo tanque segue esse desenho até hoje.',
      'France, 1917. The first mass-produced tank with a fully rotating turret. Engine at the back, driver up front: almost every tank still follows that layout.',
      'Francia, 1917. El primer tanque fabricado en serie con torreta de giro completo. Motor atrás, conductor delante: casi todos los tanques siguen ese diseño.',
      'France, 1917. Le premier char de série à tourelle entièrement pivotante. Moteur à l’arrière, conducteur à l’avant : presque tous les chars suivent encore ce plan.',
    ],
  },
  apc: {
    name: 'Delaunay-Belleville',
    text: [
      'Um carro de luxo francês que ganhou blindagem e torre em 1914 para o serviço aéreo da Marinha britânica. Conhecem-se só três.',
      'A French luxury car given armour and a turret in 1914 for the British naval air service. Only three are known.',
      'Un coche de lujo francés al que en 1914 pusieron blindaje y torreta para el servicio aéreo naval británico. Solo se conocen tres.',
      'Une voiture de luxe française dotée d’un blindage et d’une tourelle en 1914 pour l’aéronavale britannique. On n’en connaît que trois.',
    ],
  },
  mobile_aa: {
    name: 'Krupp-Daimler 7,7 cm',
    text: [
      'Alemanha, projeto aprovado em 1913. Canhão de campanha sobre caminhão, para alcançar balões e aviões e sair dali antes da resposta.',
      'Germany, design approved in 1913. A field gun on a lorry, made to reach balloons and aircraft and leave before the reply came.',
      'Alemania, diseño aprobado en 1913. Un cañón de campaña sobre camión, para alcanzar globos y aviones y marcharse antes de la respuesta.',
      'Allemagne, projet approuvé en 1913. Un canon de campagne sur camion, pour atteindre ballons et avions et repartir avant la riposte.',
    ],
  },
  towed_artillery: {
    name: 'BL 9,2"',
    text: [
      'Reino Unido, 1914. Obuseiro de cerco que lançava granadas de 130 kg. Pesado demais para andar inteiro: viajava desmontado, em três cargas.',
      'United Kingdom, 1914. A siege howitzer that threw 130 kg shells. Too heavy to move whole, it travelled in three loads.',
      'Reino Unido, 1914. Obús de asedio que lanzaba granadas de 130 kg. Demasiado pesado para moverse entero, viajaba en tres cargas.',
      'Royaume-Uni, 1914. Un obusier de siège tirant des obus de 130 kg. Trop lourd pour bouger entier, il voyageait en trois charges.',
    ],
  },
  battleship: {
    name: 'Minas Geraes',
    text: [
      'Brasil, 1910. Ao entrar em serviço, era um dos navios mais poderosos do mundo. No mesmo ano foi palco da Revolta da Chibata, contra os castigos físicos na Marinha.',
      'Brazil, 1910. One of the most powerful ships in the world when it entered service. That same year it was the stage of the Revolt of the Lash, against flogging in the navy.',
      'Brasil, 1910. Al entrar en servicio era uno de los buques más poderosos del mundo. Ese mismo año fue escenario de la Revuelta del Látigo, contra los castigos físicos.',
      'Brésil, 1910. À son entrée en service, l’un des navires les plus puissants du monde. La même année, il fut le théâtre de la révolte contre le fouet dans la marine.',
    ],
  },
  submarine: {
    name: 'U-35',
    text: [
      'Alemanha, 1914. O submarino que mais navios afundou na história: mais de 200, quase todos mercantes, no Mediterrâneo.',
      'Germany, 1914. The submarine that sank more ships than any other in history: over 200, nearly all merchantmen, in the Mediterranean.',
      'Alemania, 1914. El submarino que más barcos hundió en la historia: más de 200, casi todos mercantes, en el Mediterráneo.',
      'Allemagne, 1914. Le sous-marin qui a coulé le plus de navires de l’histoire : plus de 200, presque tous marchands, en Méditerranée.',
    ],
  },
  frigate: {
    name: 'Wickes',
    text: [
      'Estados Unidos, 1918. Quatro chaminés e convés corrido. Vários ainda lutaram na guerra seguinte: em 1940, parte da classe foi cedida ao Reino Unido em troca de bases.',
      'United States, 1918. Four funnels and a flush deck. Many fought in the next war too: in 1940 some went to the United Kingdom in exchange for bases.',
      'Estados Unidos, 1918. Cuatro chimeneas y cubierta corrida. Varios lucharon también en la guerra siguiente: en 1940 parte de la clase fue al Reino Unido a cambio de bases.',
      'États-Unis, 1918. Quatre cheminées et un pont continu. Plusieurs ont servi à la guerre suivante : en 1940, une partie fut cédée au Royaume-Uni contre des bases.',
    ],
  },
  transport_ship: {
    name: 'X-Lighter',
    text: [
      'Reino Unido, 1915. Barcaça blindada pensada para um desembarque no Báltico que nunca houve. Estreou em Suvla, Galípoli. Os marinheiros a chamavam de "besouro".',
      'United Kingdom, 1915. An armoured lighter meant for a Baltic landing that never came. It debuted at Suvla, Gallipoli. Sailors called it the "beetle".',
      'Reino Unido, 1915. Barcaza blindada pensada para un desembarco en el Báltico que nunca ocurrió. Se estrenó en Suvla, Galípoli. Los marineros la llamaban "escarabajo".',
      'Royaume-Uni, 1915. Une barge blindée prévue pour un débarquement en Baltique qui n’eut jamais lieu. Débuts à Suvla, Gallipoli. Les marins l’appelaient « scarabée ».',
    ],
  },
  cargo_ship: {
    name: 'SS River Clyde',
    text: [
      'Reino Unido, 1905. Carvoeiro encalhado de propósito em Galípoli, em 25 de abril de 1915, com soldados escondidos no porão. Sobreviveu e navegou por mais meio século.',
      'United Kingdom, 1905. A collier run aground on purpose at Gallipoli on 25 April 1915, with soldiers hidden in its holds. It survived and sailed for another half century.',
      'Reino Unido, 1905. Carbonero encallado a propósito en Galípoli el 25 de abril de 1915, con soldados ocultos en la bodega. Sobrevivió y navegó medio siglo más.',
      'Royaume-Uni, 1905. Un charbonnier échoué exprès à Gallipoli le 25 avril 1915, des soldats cachés dans ses cales. Il survécut et navigua encore un demi-siècle.',
    ],
  },
  machine_gun: {
    name: 'Vickers',
    text: [
      'Reino Unido, 1912. Refrigerada a água, atirava por horas se houvesse água e canos de troca. Ficou em serviço por mais de cinquenta anos.',
      'United Kingdom, 1912. Water-cooled, it could fire for hours given water and spare barrels. It stayed in service for more than fifty years.',
      'Reino Unido, 1912. Refrigerada por agua, disparaba durante horas si había agua y cañones de repuesto. Sirvió más de cincuenta años.',
      'Royaume-Uni, 1912. Refroidie à l’eau, elle tirait des heures tant qu’il y avait de l’eau et des canons de rechange. En service plus de cinquante ans.',
    ],
  },
};

const SECOND: Record<string, RealRecord> = {
  tank: {
    name: 'T26 Pershing',
    text: [
      'Estados Unidos. Os primeiros vinte chegaram à Europa em janeiro de 1945, quando a guerra já acabava. Um deles ficou famoso no duelo diante da catedral de Colônia.',
      'United States. The first twenty reached Europe in January 1945, with the war nearly over. One became famous in the duel before Cologne cathedral.',
      'Estados Unidos. Los primeros veinte llegaron a Europa en enero de 1945, con la guerra casi terminada. Uno se hizo famoso en el duelo ante la catedral de Colonia.',
      'États-Unis. Les vingt premiers arrivèrent en Europe en janvier 1945, la guerre presque finie. L’un d’eux est resté célèbre pour son duel devant la cathédrale de Cologne.',
    ],
  },
  apc: {
    name: 'Humber',
    text: [
      'Reino Unido, 1941. Carro de reconhecimento que correu o deserto do Norte da África e depois a Itália e a França.',
      'United Kingdom, 1941. A scouting car that ranged over the North African desert, then Italy and France.',
      'Reino Unido, 1941. Coche de reconocimiento que recorrió el desierto del norte de África y luego Italia y Francia.',
      'Royaume-Uni, 1941. Une voiture de reconnaissance qui parcourut le désert d’Afrique du Nord, puis l’Italie et la France.',
    ],
  },
  towed_artillery: {
    name: '10,5 cm leFH 18M',
    text: [
      'Alemanha. O obuseiro leve comum do exército alemão; o "M" é do freio de boca, que o deixou atirar mais longe. Muitos ainda eram puxados por cavalos.',
      'Germany. The standard light howitzer of the German army; the "M" stands for the muzzle brake that let it fire farther. Many were still pulled by horses.',
      'Alemania. El obús ligero habitual del ejército alemán; la "M" es del freno de boca, que le dio más alcance. Muchos aún iban tirados por caballos.',
      'Allemagne. L’obusier léger courant de l’armée allemande ; le « M » désigne le frein de bouche, qui allongea sa portée. Beaucoup étaient encore tirés par des chevaux.',
    ],
  },
  submarine: {
    name: 'Tipo XXI',
    text: [
      'Alemanha, 1944. O primeiro submarino feito para viver debaixo d’água, e não só para mergulhar. Chegou tarde demais, mas serviu de modelo para os do pós-guerra.',
      'Germany, 1944. The first submarine made to live underwater rather than just dive. It came too late, but became the model for post-war boats.',
      'Alemania, 1944. El primer submarino hecho para vivir bajo el agua y no solo para sumergirse. Llegó tarde, pero sirvió de modelo en la posguerra.',
      'Allemagne, 1944. Le premier sous-marin fait pour vivre sous l’eau et pas seulement plonger. Arrivé trop tard, il servit de modèle après la guerre.',
    ],
  },
  mobile_aa: {
    name: 'Wirbelwind',
    text: [
      'Alemanha, 1944. Quatro canhões de 20 mm numa torre aberta, sobre Panzer IV danificados que voltavam da frente para a oficina.',
      'Germany, 1944. Four 20 mm guns in an open turret, on damaged Panzer IVs sent back from the front for repair.',
      'Alemania, 1944. Cuatro cañones de 20 mm en una torreta abierta, sobre Panzer IV dañados que volvían del frente al taller.',
      'Allemagne, 1944. Quatre canons de 20 mm dans une tourelle ouverte, sur des Panzer IV endommagés revenus du front.',
    ],
  },
  rocket_artillery: {
    name: 'T40 Whizbang',
    text: [
      'Estados Unidos, 1944. Vinte foguetes de 7,2 polegadas sobre um Sherman, pensados para abrir as defesas das praias da França. Combateu pouco.',
      'United States, 1944. Twenty 7.2-inch rockets on a Sherman, meant to breach the beach defences of France. It saw little combat.',
      'Estados Unidos, 1944. Veinte cohetes de 7,2 pulgadas sobre un Sherman, pensados para abrir las defensas de las playas de Francia. Combatió poco.',
      'États-Unis, 1944. Vingt roquettes de 7,2 pouces sur un Sherman, prévues pour percer les défenses des plages de France. Il combattit peu.',
    ],
  },
  frigate: {
    name: 'Yukikaze',
    text: [
      'Japão, 1940. O único da sua classe a sobreviver à guerra, depois de mais de dez grandes batalhas. Em 1947 foi entregue à China e virou Tan Yang.',
      'Japan, 1940. The only ship of its class to survive the war, after more than ten major battles. In 1947 it was handed to China and became Tan Yang.',
      'Japón, 1940. El único de su clase que sobrevivió a la guerra, tras más de diez grandes batallas. En 1947 pasó a China y se llamó Tan Yang.',
      'Japon, 1940. Le seul de sa classe à survivre à la guerre, après plus de dix grandes batailles. Remis à la Chine en 1947, il devint le Tan Yang.',
    ],
  },
  cargo_ship: {
    name: 'SS Thistlegorm',
    text: [
      'Reino Unido, 1940. Afundado por aviões alemães no mar Vermelho em 6 de outubro de 1941; nove pessoas morreram. Ainda está lá, com locomotivas e caminhões ao redor.',
      'United Kingdom, 1940. Sunk by German aircraft in the Red Sea on 6 October 1941; nine people died. It still lies there, with locomotives and lorries around it.',
      'Reino Unido, 1940. Hundido por aviones alemanes en el mar Rojo el 6 de octubre de 1941; murieron nueve personas. Sigue allí, con locomotoras y camiones alrededor.',
      'Royaume-Uni, 1940. Coulé par des avions allemands en mer Rouge le 6 octobre 1941 ; neuf morts. Il y repose encore, entouré de locomotives et de camions.',
    ],
  },
  battleship: {
    name: 'HMS King George V',
    text: [
      'Reino Unido, 1940. Esteve no cerco final ao Bismarck, em 27 de maio de 1941, e na baía de Tóquio quando a guerra terminou.',
      'United Kingdom, 1940. It took part in the final action against the Bismarck on 27 May 1941, and was in Tokyo Bay when the war ended.',
      'Reino Unido, 1940. Participó en el combate final contra el Bismarck, el 27 de mayo de 1941, y estaba en la bahía de Tokio cuando acabó la guerra.',
      'Royaume-Uni, 1940. Présent au combat final contre le Bismarck le 27 mai 1941, et en baie de Tokyo quand la guerre s’acheva.',
    ],
  },
  transport_ship: {
    name: 'LCVP Higgins',
    text: [
      'Estados Unidos. Barco de madeira com rampa na proa, nascido de lanchas para pântanos da Luisiana. Foram feitos mais de 20 mil; levaram soldados às praias da Normandia.',
      'United States. A wooden boat with a bow ramp, born from Louisiana swamp boats. More than 20,000 were built; they carried soldiers to the Normandy beaches.',
      'Estados Unidos. Barco de madera con rampa en la proa, nacido de lanchas para los pantanos de Luisiana. Se hicieron más de 20 mil; llevaron soldados a Normandía.',
      'États-Unis. Un bateau en bois à rampe avant, né des barques des marais de Louisiane. Plus de 20 000 exemplaires ; ils portèrent les soldats sur les plages de Normandie.',
    ],
  },
  machine_gun: {
    name: 'Browning M2',
    text: [
      'Estados Unidos, 1933. Desenho de John Browning do fim da Primeira Guerra. Quase um século depois, continua em uso.',
      'United States, 1933. A John Browning design from the end of the First World War. Almost a century later, it is still in use.',
      'Estados Unidos, 1933. Diseño de John Browning de finales de la Primera Guerra. Casi un siglo después, sigue en uso.',
      'États-Unis, 1933. Conçue par John Browning à la fin de la Première Guerre. Près d’un siècle plus tard, elle sert toujours.',
    ],
  },
};

const AIR: Record<1 | 2, Partial<Record<string, RealRecord>>> = {
  1: {
    fighter: {
      name: 'Sopwith Snipe',
      text: [
        'Reino Unido, 1918. Chegou nas últimas semanas da guerra. Em 27 de outubro, William Barker lutou sozinho num deles contra um grupo inteiro e sobreviveu.',
        'United Kingdom, 1918. It arrived in the last weeks of the war. On 27 October, William Barker fought a whole formation alone in one, and lived.',
        'Reino Unido, 1918. Llegó en las últimas semanas de la guerra. El 27 de octubre, William Barker luchó solo en uno contra una formación entera y sobrevivió.',
        'Royaume-Uni, 1918. Arrivé dans les dernières semaines de la guerre. Le 27 octobre, William Barker y affronta seul toute une formation, et survécut.',
      ],
    },
    bomber: {
      name: 'Handley Page V/1500',
      text: [
        'Reino Unido, 1918. Feito para alcançar Berlim; o armistício veio antes. Um deles bombardeou Cabul em maio de 1919.',
        'United Kingdom, 1918. Built to reach Berlin; the armistice came first. One of them bombed Kabul in May 1919.',
        'Reino Unido, 1918. Hecho para alcanzar Berlín; el armisticio llegó antes. Uno de ellos bombardeó Kabul en mayo de 1919.',
        'Royaume-Uni, 1918. Construit pour atteindre Berlin ; l’armistice arriva avant. L’un d’eux bombarda Kaboul en mai 1919.',
      ],
    },
    recon: {
      name: 'R.E.8',
      text: [
        'Reino Unido, 1916. Os olhos da artilharia: o observador, de costas para o piloto, corrigia o tiro dos canhões.',
        'United Kingdom, 1916. The eyes of the artillery: the observer, back to back with the pilot, corrected the fire of the guns.',
        'Reino Unido, 1916. Los ojos de la artillería: el observador, de espaldas al piloto, corregía el tiro de los cañones.',
        'Royaume-Uni, 1916. Les yeux de l’artillerie : l’observateur, dos au pilote, corrigeait le tir des canons.',
      ],
    },
  },
  2: {
    fighter: {
      name: 'Mitsubishi A6M Zero',
      text: [
        'Japão, 1940. Leve, ágil e de alcance enorme, porque quase não tinha proteção. Foi o caça japonês mais produzido da guerra.',
        'Japan, 1940. Light, agile and very long-ranged, because it had almost no protection. The most produced Japanese fighter of the war.',
        'Japón, 1940. Ligero, ágil y de enorme alcance, porque casi no tenía protección. Fue el caza japonés más producido de la guerra.',
        'Japon, 1940. Léger, agile et d’un rayon d’action énorme, car presque sans protection. Le chasseur japonais le plus produit de la guerre.',
      ],
    },
    bomber: {
      name: 'B-17 Flying Fortress',
      text: [
        'Estados Unidos. Voava de dia, em formação cerrada, para que cada avião cobrisse o outro. Famoso por voltar muito danificado; milhares não voltaram.',
        'United States. It flew by day in tight formation, so each plane covered the next. Famous for coming home badly damaged; thousands did not come home.',
        'Estados Unidos. Volaba de día en formación cerrada, para que cada avión cubriera al otro. Famoso por volver muy dañado; miles no volvieron.',
        'États-Unis. Il volait de jour en formation serrée, chaque avion couvrant l’autre. Célèbre pour rentrer très endommagé ; des milliers ne rentrèrent pas.',
      ],
    },
    recon: {
      name: 'P-38 Lightning',
      text: [
        'Estados Unidos. Dois motores e duas caudas. A versão de fotografia trocou as armas por câmeras; numa delas desapareceu, em 1944, Antoine de Saint-Exupéry.',
        'United States. Two engines and two tails. The photo version swapped guns for cameras; Antoine de Saint-Exupéry disappeared in one in 1944.',
        'Estados Unidos. Dos motores y dos colas. La versión fotográfica cambió armas por cámaras; en una desapareció, en 1944, Antoine de Saint-Exupéry.',
        'États-Unis. Deux moteurs et deux queues. La version photo remplaça les armes par des caméras ; Antoine de Saint-Exupéry disparut à bord de l’une d’elles en 1944.',
      ],
    },
  },
};

/** Ficha real da tropa na guerra em que ela saiu (0 = jogo normal, sem ficha: são modelos genéricos). */
export const realRecord = (type: string, war: 0 | 1 | 2): RealRecord | null => (war === 1 ? FIRST[type] : war === 2 ? SECOND[type] : undefined) ?? null;
export const realAircraft = (type: string, war: 0 | 1 | 2): RealRecord | null => (war ? AIR[war][type] : undefined) ?? null;
