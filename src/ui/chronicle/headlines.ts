/**
 * Manchetes do diário da partida (27/12, `docs/DIARIO_DA_PARTIDA.md`), escritas à mão nas quatro línguas. O servidor manda
 * só o fato; aqui ele vira frase. Dizem o quê, nunca onde nem quantos (números só na edição do fim).
 *
 * `{A}` e `{B}` são os países, `{x}` o alvo. Em português `[um|dois]` troca o verbo para país no plural ("Estados Unidos").
 */
import { countryName } from '../../../shared/data/countries.ts';
import type { Fact, FactKind, Feat, FeatKind, Legend } from '../../../shared/sim/chronicle.ts';
import { t } from '../../i18n/index.ts';
import type { Lang } from '../../i18n/translate.ts';
import { say, type Quad } from '../epoch/quad.ts';

/** País que pede verbo no plural em português (nas outras línguas a manchete fica no singular). */
const PLURAL = /^(Estados|Países|Emirados|Filipinas|Maldivas|Bahamas|Ilhas)/;

type Lines = readonly Quad[];

const SHIPS: Partial<Record<string, Quad>> = {
  battleship: ['um encouraçado', 'a battleship', 'un acorazado', 'un cuirassé'],
  aircraft_carrier: ['um porta-aviões', 'an aircraft carrier', 'un portaaviones', 'un porte-avions'],
  missile_submarine: ['um submarino lançador', 'a missile submarine', 'un submarino lanzamisiles', 'un sous-marin lanceur d’engins'],
  submarine: ['um submarino', 'a submarine', 'un submarino', 'un sous-marin'],
  frigate: ['uma fragata', 'a frigate', 'una fragata', 'une frégate'],
  destroyer: ['um contratorpedeiro', 'a destroyer', 'un destructor', 'un contre-torpilleur'],
  transport_ship: ['um navio de desembarque', 'a landing ship', 'un buque de desembarco', 'un navire de débarquement'],
  cargo_ship: ['um cargueiro', 'a cargo ship', 'un carguero', 'un cargo'],
  fishing_boat: ['um pesqueiro', 'a fishing boat', 'un pesquero', 'un bateau de pêche'],
};
const shipOf = (x: string | undefined, war: number | undefined, lang: Lang): string => say(SHIPS[x === 'frigate' && war ? 'destroyer' : (x ?? '')] ?? ['um navio', 'a ship', 'un barco', 'un navire'], lang);

const BUILDS: Partial<Record<string, Lines>> = {
  hospital: [['{A} abre as portas do primeiro grande hospital', '{A} opens the first great hospital', '{A} abre las puertas del primer gran hospital', '{A} : le premier grand hôpital ouvre ses portes']],
  university: [['{A} [inaugura|inauguram] universidade e [aposta|apostam] no saber', '{A} opens a university and bets on knowledge', '{A} inaugura una universidad y apuesta por el saber', '{A} : une université ouvre, pari sur le savoir']],
  school: [['Toca o sino: {A} [abre|abrem] a primeira escola', 'The bell rings: {A} opens the first school', 'Suena la campana: {A} abre la primera escuela', '{A} : la cloche sonne à la première école']],
  port: [['{A} [se volta|se voltam] para o mar e [ergue|erguem] um porto', '{A} turns to the sea and builds a port', '{A} mira al mar y levanta un puerto', '{A} : cap sur la mer, un port sort de terre']],
  airbase: [['{A} [abre|abrem] pista: o país agora voa', '{A} opens a runway: the nation takes wing', '{A} abre pista: el país ya vuela', '{A} : une piste ouvre, le pays prend son envol']],
  refinery: [['{A} [transforma|transformam] petróleo em combustível próprio', '{A} starts refining its own fuel', '{A} refina ya su propio combustible', '{A} : le pays raffine son propre carburant']],
  steel_mill: [['Alto-forno aceso: {A} [produz|produzem] o próprio aço', 'Furnaces lit: {A} now makes its own steel', 'Alto horno encendido: {A} produce su propio acero', '{A} : hauts fourneaux allumés, l’acier est national']],
  factory: [['{A} [liga|ligam] as máquinas da primeira fábrica de veículos', '{A} starts up the first vehicle factory', '{A} pone en marcha la primera fábrica de vehículos', '{A} : la première usine de véhicules démarre']],
  market: [['{A} [abre|abrem] mercado e [chama|chamam] os comerciantes', '{A} opens a market and calls in the traders', '{A} abre mercado y llama a los comerciantes', '{A} : un marché ouvre et attire les négociants']],
  city_hall: [['{A} [funda|fundam] uma nova cidade', '{A} founds a new city', '{A} funda una nueva ciudad', '{A} : une nouvelle ville est fondée']],
  rail_station: [['O trem chegou: {A} [inaugura|inauguram] a ferrovia', 'The train is here: {A} opens its railway', 'Llegó el tren: {A} inaugura el ferrocarril', '{A} : le train est arrivé, la gare ouvre']],
  nuclear_plant: [['{A} [domina|dominam] o átomo e [liga|ligam] uma usina nuclear', '{A} masters the atom and powers up a nuclear plant', '{A} domina el átomo y enciende una central nuclear', '{A} : l’atome maîtrisé, une centrale nucléaire démarre']],
  solar_farm: [['{A} [passa|passam] a tirar luz do sol', '{A} begins drawing power from the sun', '{A} empieza a sacar luz del sol', '{A} : le soleil éclaire désormais les foyers']],
  wind_farm: [['{A} [põe|põem] o vento para trabalhar', '{A} puts the wind to work', '{A} pone el viento a trabajar', '{A} : le vent se met au travail']],
  hydro_dam: [['{A} [fecha|fecham] a barragem e a água vira energia', '{A} closes its dam and turns water into power', '{A} cierra la presa y el agua se vuelve energía', '{A} : le barrage est fermé, l’eau devient énergie']],
  diamond_mine: [['{A}: febre dos diamantes', 'Diamond fever in {A}', 'Fiebre del diamante en {A}', '{A} : la fièvre du diamant']],
  oil_platform: [['{A} [busca|buscam] petróleo no fundo do mar', '{A} goes to sea for its oil', '{A} busca petróleo en el fondo del mar', '{A} : cap au large, une plateforme cherche le pétrole']],
  jade_quarry: [['{A} [encontra|encontram] fortuna no jade', '{A} strikes a fortune in jade', '{A} halla fortuna en el jade', '{A} : une fortune dans le jade']],
  research_center: [['{A} [reúne|reúnem] cientistas para fins militares', '{A} gathers scientists for military work', '{A} reúne científicos con fines militares', '{A} : les savants réunis pour l’armée']],
  financial_center: [['Dinheiro atrai dinheiro: {A} [abre|abrem] centro financeiro', 'Money draws money: {A} opens a financial centre', 'El dinero llama al dinero: {A} abre un centro financiero', '{A} : un centre financier ouvre, l’argent afflue']],
  honor_commander: [['{A} [ergue|erguem] estátua ao Comandante', '{A} raises a statue to the Commander', '{A} levanta una estatua al Comandante', '{A} : une statue pour le Commandant']],
  honor_knight: [['{A} [ergue|erguem] estátua ao Cavaleiro', '{A} raises a statue to the Knight', '{A} levanta una estatua al Caballero', '{A} : une statue pour le Chevalier']],
  honor_seaman: [['{A} [ergue|erguem] estátua a Poseidon', '{A} raises a statue to Poseidon', '{A} levanta una estatua a Poseidón', '{A} : une statue pour Poséidon']],
};

const COAST: Record<string, readonly [now: Quad, great: Quad]> = {
  base: [
    ['{A} [arma|armam] a costa com canhões', '{A} arms its coast with heavy guns', '{A} arma la costa con cañones', '{A} : des canons pour défendre la côte'],
    ['{A} [arma|armam] a costa com canhão de 6 polegadas', '{A} arms its coast with a 6-inch gun', '{A} arma la costa con un cañón de 6 pulgadas', '{A} : un canon de 6 pouces garde la côte'],
  ],
  raided: [
    ['Depois do ataque ao porto, {A} [arma|armam] a costa', 'After the raid on its port, {A} arms the coast', 'Tras el ataque al puerto, {A} arma la costa', '{A} : après l’attaque du port, la côte s’arme'],
    ['Depois do ataque ao porto, {A} [instala|instalam] canhão de costa', 'After the raid on its port, {A} mounts a coastal gun', 'Tras el ataque al puerto, {A} instala un cañón de costa', '{A} : après l’attaque du port, un canon de côte'],
  ],
  peace: [
    ['Em plena paz, {A} [aponta|apontam] canhões para o mar', 'In time of peace, {A} points guns at the sea', 'En plena paz, {A} apunta cañones al mar', '{A} : en pleine paix, des canons vers la mer'],
    ['Em plena paz, {A} [aponta|apontam] canhões para o mar', 'In time of peace, {A} points guns at the sea', 'En plena paz, {A} apunta cañones al mar', '{A} : en pleine paix, des canons vers la mer'],
  ],
};
const COAST_1939: Quad = ['{A} [arma|armam] a costa com canhão de 16 polegadas', '{A} arms its coast with a 16-inch gun', '{A} arma la costa con un cañón de 16 pulgadas', '{A} : un canon de 16 pouces garde la côte'];

const PROJECTS: Partial<Record<string, Quad>> = {
  nuclear_plant: BUILDS.nuclear_plant![0]!,
  solar_farm: BUILDS.solar_farm![0]!,
  wind_farm: BUILDS.wind_farm![0]!,
  hydro_dam: BUILDS.hydro_dam![0]!,
  financial_center: BUILDS.financial_center![0]!,
  airship_hangar: ['{A} [abre|abrem] hangar de gigantes: vêm aí os zepelins', '{A} opens a hangar for giants: the zeppelins are coming', '{A} abre un hangar de gigantes: llegan los zepelines', '{A} : un hangar de géants, les zeppelins arrivent'],
  space_center: ['{A} [olha|olham] para cima: programa espacial está pronto', '{A} looks up: its space programme is ready', '{A} mira hacia arriba: su programa espacial está listo', '{A} : le programme spatial est prêt'],
};
const PROJECT: Quad = ['{A} [conclui|concluem] obra que levará gerações para esquecer', '{A} completes a work generations will remember', '{A} concluye una obra que recordarán generaciones', '{A} : un chantier dont on se souviendra des générations'];

const ERA: Record<string, Quad> = {
  2: ['{A} [vira|viram] a página da Guerra Fria antes de todos', '{A} is first to turn the page on the Cold War', '{A} pasa antes que nadie la página de la Guerra Fría', '{A} : premier pays à tourner la page de la guerre froide'],
  3: ['{A} [entra|entram] primeiro na Era Digital', '{A} is first into the Digital Age', '{A} entra primero en la Era Digital', '{A} : premier pays à entrer dans l’ère numérique'],
  4: ['{A}: o futuro começa aqui', 'The future begins in {A}', 'El futuro empieza en {A}', '{A} : le futur commence ici'],
};

/** Cada tipo tem uma ou mais frases; a escolha sai do número do fato, igual para todos os jogadores. */
const LINES: Partial<Record<FactKind, Lines>> = {
  war: [
    ['Guerra: {A} contra {B}', 'War: {A} against {B}', 'Guerra: {A} contra {B}', 'Guerre : {A} contre {B}'],
    ['Acabou a conversa: {A} e {B} em guerra', 'The talking is over: {A} and {B} at war', 'Se acabó el diálogo: {A} y {B} en guerra', 'Fin des pourparlers : {A} et {B} en guerre'],
  ],
  pact: [['{A} e {B} prometem não se atacar', '{A} and {B} promise not to attack each other', '{A} y {B} prometen no atacarse', '{A} et {B} promettent de ne pas s’attaquer']],
  alliance: [['Lado a lado: {A} e {B} firmam aliança', 'Side by side: {A} and {B} seal an alliance', 'Codo a codo: {A} y {B} sellan una alianza', 'Côte à côte : {A} et {B} scellent une alliance']],
  broken: [['{A} [rasga|rasgam] o acordo com {B}', '{A} tears up its deal with {B}', '{A} rompe el acuerdo con {B}', '{A} : l’accord avec {B} est déchiré']],
  capital_fallen: [['{A} [perde|perdem] a capital', '{A} loses its capital', '{A} pierde su capital', '{A} : la capitale est tombée']],
  capital_retaken: [['{A} [retoma|retomam] a capital quando ninguém mais acreditava', '{A} retakes its capital when no one still believed', '{A} recupera la capital cuando ya nadie lo creía', '{A} : la capitale reprise, contre toute attente']],
  defeated: [['{A} [capitula|capitulam]', '{A} capitulates', '{A} capitula', '{A} : la capitulation']],
  city: [['{x} muda de bandeira: {A} [toma|tomam] a cidade', '{x} changes flags: {A} takes a city from {B}', '{x} cambia de bandera: {A} toma una ciudad de {B}', '{A} : {x} est prise']],
  battle: [
    ['{A} e {B} travam a grande batalha', '{A} and {B} fight a great battle', '{A} y {B} libran una gran batalla', 'Grande bataille entre {A} et {B}'],
    ['O chão tremeu entre {A} e {B}', 'The ground shook between {A} and {B}', 'Tembló la tierra entre {A} y {B}', 'La terre a tremblé entre {A} et {B}'],
    ['{A} e {B} medem forças até o fim do dia', '{A} and {B} trade blows until nightfall', '{A} y {B} miden fuerzas hasta el anochecer', '{A} et {B} s’affrontent jusqu’à la nuit'],
  ],
  nuclear: [['O dia em que o céu acendeu: {A} [usa|usam] a bomba contra {B}', 'The day the sky lit up: {A} drops the bomb on {B}', 'El día en que ardió el cielo: {A} lanza la bomba contra {B}', 'Le jour où le ciel s’embrasa : {A} frappe {B} avec la bombe']],
  missile: [['{A} [dispara|disparam] míssil contra {B}', '{A} fires a missile at {B}', '{A} dispara un misil contra {B}', '{A} : un missile tiré contre {B}']],
  tsunami: [['O mar se levanta e castiga todas as costas', 'The sea rises and punishes every coast', 'El mar se levanta y castiga todas las costas', 'La mer se dresse et frappe toutes les côtes']],
  silo: [['{A} [conclui|concluem], em segredo, a base de foguetes', '{A} secretly completes its rocket base', '{A} concluye en secreto su base de cohetes', '{A} : la base de fusées achevée en secret']],
  turn: [['Um mundo acaba, outro começa: é 1939', 'One world ends, another begins: it is 1939', 'Un mundo acaba y otro empieza: es 1939', 'Un monde s’achève, un autre commence : c’est 1939']],
  satellite: [['{A} [põe|põem] satélite em órbita', '{A} puts a satellite in orbit', '{A} pone un satélite en órbita', '{A} : un satellite en orbite']],
  spring: [['{A} [toma|tomam] a Fonte Central', '{A} takes the Central Spring', '{A} toma la Fuente Central', '{A} : la Source centrale est prise']],
  coast_sinks: [['{A} [afunda|afundam] {x} com canhão de costa', 'Coastal guns of {A} sink {x}', 'El cañón de costa de {A} hunde {x}', '{A} : le canon de côte coule {x}']],
  ship_sunk: [['{A} [manda|mandam] para o fundo {x}', '{A} sends {x} to the bottom', '{A} manda al fondo {x}', '{A} : {x} envoyé par le fond']],
  zeppelin: [['O gigante caiu: {A} [perde|perdem] um zepelim', 'The giant is down: {A} loses a zeppelin', 'Cayó el gigante: {A} pierde un zepelín', '{A} : le géant est tombé, un zeppelin perdu']],
  first_air: [['{A} [vence|vencem] o primeiro duelo no ar', 'First victory in the air goes to {A}', 'La primera victoria aérea es de {A}', '{A} : première victoire aérienne']],
  raid: [['{A} [ataca|atacam] {B} pelo ar', 'Planes from {A} strike {B}', 'Aviones de {A} golpean a {B}', '{A} : raid aérien contre {B}']],
  sabotage: [['Ninguém viu nada: {A} [sabota|sabotam] {B}', 'Nobody saw a thing: an agent of {A} cripples a site in {B}', 'Nadie vio nada: un agente de {A} paraliza un edificio en {B}', '{A} : un agent sabote un site, personne n’a rien vu ({B})']],
  trade: [['{A} e {B} fazem o primeiro negócio', '{A} and {B} strike their first deal', '{A} y {B} cierran su primer negocio', '{A} et {B} concluent leur première affaire']],
  cargo_lost: [['{A} [perde|perdem] uma carga no caminho', 'Cargo from {A} never arrives', 'La carga de {A} no llega a su destino', '{A} : une cargaison n’arrivera jamais']],
  broke: [['Caixa vazio: {A} [conta|contam] moedas', 'Empty coffers: {A} counts its coins', 'Caja vacía: {A} cuenta monedas', '{A} : caisses vides, on compte les pièces']],
  fuel_out: [['Tanques secos: {A} [avança|avançam] devagar', 'Dry tanks: the army of {A} slows to a crawl', 'Depósitos secos: el ejército de {A} avanza lento', '{A} : plus de carburant, l’armée ralentit']],
  fuel_back: [['Combustível volta e {A} [respira|respiram]', 'Fuel is back and {A} breathes again', 'Vuelve el combustible y {A} respira', '{A} : le carburant revient, on respire']],
  hunger: [['{A}: filas pelo pão', 'Queues for bread in {A}', 'Colas por el pan en {A}', '{A} : la queue pour le pain']],
  blackout: [['{A}: noite sem luz em parte do país', 'A night without lights in parts of {A}', 'Noche sin luz en parte de {A}', '{A} : une nuit sans lumière']],
  power_back: [['{A}: as luzes voltam', 'The lights come back on in {A}', 'Vuelve la luz en {A}', '{A} : la lumière est revenue']],
  unrest: [['{A}: as ruas pedem mudança', 'The streets of {A} demand change', 'Las calles de {A} piden un cambio', '{A} : la rue réclame du changement']],
  recovery: [['{A}: o governo recupera a confiança do povo', 'The government of {A} wins back its people', 'El gobierno de {A} recupera la confianza del pueblo', '{A} : le peuple reprend confiance']],
  growth: [
    ['{A} [cresce|crescem] mais rápido que os vizinhos', '{A} is growing faster than its neighbours', '{A} crece más rápido que sus vecinos', '{A} : le pays grandit plus vite que ses voisins'],
    ['Casas novas, ruas cheias: {A} em expansão', 'New homes, busy streets: {A} is booming', 'Casas nuevas, calles llenas: {A} en expansión', '{A} : maisons neuves, rues pleines, le pays s’étend'],
  ],
  legend_lost: [['{u} não voltou', '{u} did not come back', '{u} no volvió', '{u} : ils ne sont pas revenus']],
};
const ROUT: Quad = ['{A} [atropela|atropelam] {B} no campo', '{A} rolls over the forces of {B}', '{A} arrolla a las fuerzas de {B}', '{A} écrase les forces adverses ({B})'];
const DARK_ATTACK: Quad = ['Usina atingida: {A} no escuro', 'Power plant hit: {A} goes dark', 'Central alcanzada: {A} a oscuras', '{A} : centrale touchée, le pays dans le noir'];

/** Como a tropa ganhou o nome (manchete do dono). */
const NAMED: Record<FeatKind, Quad> = {
  outnumbered: ['{u} enfrenta muitos e fica de pé', '{u} faces many and still stands', '{u} se enfrenta a muchos y sigue en pie', '{u} : seuls contre tous, et debout'],
  last: ['Só restou {u}, e a linha não caiu', 'Only {u} was left, and the line held', 'Solo quedó {u}, y la línea aguantó', '{u} : les derniers debout ont tenu la ligne'],
  brink: ['{u} volta do fogo por um triz', '{u} makes it back by a hair', '{u} vuelve del fuego por un pelo', '{u} : revenus du feu d’un cheveu'],
  ace: ['O nome que o inimigo já conhece: {u}', 'The name the enemy already knows: {u}', 'El nombre que el enemigo ya conoce: {u}', '{u} : un nom que l’ennemi connaît déjà'],
  capital: ['{u} é a primeira a entrar na capital inimiga', '{u} is first into the enemy capital', '{u} es la primera en entrar en la capital enemiga', '{u} : première entrée dans la capitale ennemie'],
  city: ['{u} abre o caminho em {x}', '{u} leads the way into {x}', '{u} abre camino en {x}', '{u} ouvre la voie à {x}'],
  giant: ['Pequeno contra gigante: {u} derruba {x}', 'Small against giant: {u} brings down {x}', 'Pequeño contra gigante: {u} derriba {x}', 'Petit contre géant : {u} abat {x}'],
  air: ['O céu tem dono: {u}', 'The sky has an owner: {u}', 'El cielo tiene dueño: {u}', '{u} : maîtres du ciel'],
  zeppelin: ['{u} derruba um zepelim', '{u} brings down a zeppelin', '{u} derriba un zepelín', '{u} abat un zeppelin'],
  raid: ['{u} cruza a fronteira e acerta o alvo', '{u} crosses the border and hits the mark', '{u} cruza la frontera y da en el blanco', '{u} passe la frontière et touche au but'],
};

/** Linha do registro da tropa. */
const FEATS: Record<FeatKind, Quad> = {
  outnumbered: ['Lutou contra {n} de uma vez', 'Fought {n} at once', 'Luchó contra {n} a la vez', 'A combattu {n} ennemis à la fois'],
  last: ['Seguiu lutando depois de {n} perdas ao lado', 'Fought on after {n} losses beside it', 'Siguió luchando tras {n} bajas a su lado', 'A continué après {n} pertes à ses côtés'],
  brink: ['Escapou com {n}% das forças', 'Got away with {n}% of its strength', 'Escapó con el {n}% de sus fuerzas', 'S’en est sortie avec {n} % de ses forces'],
  ace: ['Chegou a {n} abates', 'Reached {n} kills', 'Llegó a {n} bajas enemigas', 'A atteint {n} victoires'],
  capital: ['Entrou na capital: {x}', 'Entered the capital: {x}', 'Entró en la capital: {x}', 'Entrée dans la capitale : {x}'],
  city: ['Tomou {x}', 'Took {x}', 'Tomó {x}', 'A pris {x}'],
  giant: ['Derrubou {x}', 'Brought down {x}', 'Derribó {x}', 'A abattu {x}'],
  air: ['{n} vitórias no ar', '{n} victories in the air', '{n} victorias en el aire', '{n} victoires en vol'],
  zeppelin: ['Derrubou um zepelim', 'Brought down a zeppelin', 'Derribó un zepelín', 'A abattu un zeppelin'],
  raid: ['Destruiu um alvo em território inimigo', 'Destroyed a target in enemy territory', 'Destruyó un objetivo en territorio enemigo', 'A détruit une cible en territoire ennemi'],
};

// ------------------------------------------------------------- nomes das tropas

/** `#` é o número ordinal. */
const CORPS: Partial<Record<string, Quad>> = {
  infantry: ['# de Infantaria', '# Infantry', '# de Infantería', '# d’infanterie'],
  apc: ['# Motorizada', '# Motorised', '# Motorizada', '# motorisée'],
  tank: ['# Blindada', '# Armoured', '# Blindada', '# blindée'],
  mbt: ['# Blindada Pesada', '# Heavy Armoured', '# Blindada Pesada', '# blindée lourde'],
  artillery: ['# de Artilharia', '# Artillery', '# de Artillería', '# d’artillerie'],
  towed_artillery: ['# Bateria de Obuses', '# Howitzer Battery', '# Batería de Obuses', '# batterie d’obusiers'],
  at_infantry: ['# Antitanque', '# Anti-Tank', '# Antitanque', '# antichar'],
  special_forces: ['# de Comandos', '# Commando', '# de Comandos', '# de commandos'],
  rocket_artillery: ['# de Foguetes', '# Rocket Battery', '# de Cohetes', '# de roquettes'],
  mobile_aa: ['# Antiaérea', '# Anti-Air', '# Antiaérea', '# antiaérienne'],
  sniper: ['# de Atiradores', '# Sharpshooters', '# de Tiradores', '# de tireurs d’élite'],
  machine_gun: ['# de Metralhadoras', '# Machine Gun', '# de Ametralladoras', '# de mitrailleuses'],
  airbase: ['# Esquadrilha', '# Squadron', '# Escuadrilla', '# escadrille'],
  airship_hangar: ['# de Zepelins', '# Airship Squadron', '# de Zepelines', '# de zeppelins'],
};
/** Navio tem nome, não número. */
const SHIP_NAMES: Lines = [
  ['Intrépido', 'Intrepid', 'Intrépido', 'Intrépide'],
  ['Vigilante', 'Vigilant', 'Vigilante', 'Vigilant'],
  ['Tenaz', 'Tenacious', 'Tenaz', 'Tenace'],
  ['Resoluto', 'Resolute', 'Resuelto', 'Résolu'],
  ['Audaz', 'Audacious', 'Audaz', 'Audacieux'],
  ['Constante', 'Constant', 'Constante', 'Constant'],
  ['Valente', 'Valiant', 'Valiente', 'Vaillant'],
  ['Indomável', 'Indomitable', 'Indomable', 'Indomptable'],
  ['Temerário', 'Dauntless', 'Temerario', 'Téméraire'],
  ['Altivo', 'Proud', 'Altivo', 'Fier'],
  ['Leal', 'Loyal', 'Leal', 'Loyal'],
  ['Sereno', 'Serene', 'Sereno', 'Serein'],
];

const ordinal = (n: number, lang: Lang): string => {
  if (lang === 'pt') return `${n}ª`;
  if (lang === 'es') return `${n}.ª`;
  if (lang === 'fr') return n === 1 ? '1re' : `${n}e`;
  const s = n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
};

export function legendName(u: { no: number; t: string }, lang: Lang): string {
  const corps = CORPS[u.t];
  return corps ? say(corps, lang).replace('#', ordinal(u.no, lang)) : say(SHIP_NAMES[(u.no - 1) % SHIP_NAMES.length]!, lang);
}

// ------------------------------------------------------------- montagem

const countryIn = (id: string): string => t(countryName(id));

function fill(q: Quad, lang: Lang, v: { a?: string; b?: string; x?: string; u?: string; n?: number }): string {
  const plural = !!v.a && PLURAL.test(countryName(v.a));
  const text = say(q, lang)
    .replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, one: string, many: string) => (plural ? many : one))
    .replace('{A}', v.a ? countryIn(v.a) : '')
    .replace('{B}', v.b ? countryIn(v.b) : '')
    .replace('{x}', v.x ?? '')
    .replace('{u}', v.u ?? '')
    .replace('{n}', String(v.n ?? ''));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function template(f: Fact): Quad {
  const pick = (l: Lines): Quad => l[f.id % l.length]!;
  switch (f.k) {
    case 'build':
      if (f.x === 'coast_gun') return f.e === 2 && !f.v ? COAST_1939 : (COAST[f.v ?? 'base'] ?? COAST.base!)[f.e ? 1 : 0];
      return pick(BUILDS[f.x ?? ''] ?? [PROJECT]);
    case 'project':
      return PROJECTS[f.x ?? ''] ?? PROJECT;
    case 'era':
      return ERA[f.x ?? ''] ?? ERA[4]!;
    case 'legend':
      return NAMED[f.v as FeatKind] ?? NAMED.ace;
    case 'battle':
      return f.v === 'rout' ? ROUT : pick(LINES.battle!);
    case 'blackout':
      return f.v === 'attack' ? DARK_ATTACK : pick(LINES.blackout!);
    default:
      return pick(LINES[f.k]!);
  }
}

export function headline(f: Fact, lang: Lang): string {
  const ship = f.k === 'ship_sunk' || f.k === 'coast_sinks' || (f.k === 'legend' && f.v === 'giant');
  return fill(template(f), lang, { a: f.c, ...(f.oc ? { b: f.oc } : {}), ...(f.x ? { x: ship ? shipOf(f.x, f.e, lang) : f.x } : {}), ...(f.u ? { u: legendName(f.u, lang) } : {}), ...(f.n ? { n: f.n } : {}) });
}

/** Linha de apoio da edição do fim: números e segredos que ninguém leu durante a partida. */
export function detail(f: Fact, lang: Lang): string | null {
  if (f.k === 'battle' && f.n) return fill(['{n} unidades ficaram no campo.', '{n} units were left on the field.', '{n} unidades quedaron en el campo.', '{n} unités sont restées sur le terrain.'], lang, { n: f.n });
  if (f.k === 'growth' && f.n) return fill(['O país passou de {n} cidadãos.', 'The country passed {n} citizens.', 'El país superó los {n} ciudadanos.', 'Le pays a dépassé {n} citoyens.'], lang, { n: f.n });
  if (f.own && f.k !== 'legend' && f.k !== 'legend_lost') return say(LABELS.secret, lang);
  return null;
}

export const featText = (f: Feat, war: number | undefined, lang: Lang): string =>
  fill(FEATS[f.k], lang, { ...(f.n ? { n: f.n } : {}), ...(f.x ? { x: f.k === 'giant' ? shipOf(f.x, war, lang) : f.k === 'capital' ? countryIn(f.x) : f.x } : {}) });

export type Section = 'military' | 'economy' | 'society' | 'world';
export const sectionOf = (k: FactKind, x?: string): Section => {
  if (k === 'build') return x === 'coast_gun' || x === 'airbase' || x === 'research_center' ? 'military' : x === 'hospital' || x === 'school' || x === 'university' || x === 'city_hall' || x?.startsWith('honor') ? 'society' : 'economy';
  if (['project', 'trade', 'cargo_lost', 'broke', 'fuel_out', 'fuel_back', 'blackout', 'power_back', 'spring'].includes(k)) return 'economy';
  if (['hunger', 'unrest', 'recovery', 'growth'].includes(k)) return 'society';
  if (['era', 'turn', 'satellite', 'tsunami', 'pact', 'alliance', 'broken', 'defeated'].includes(k)) return 'world';
  return 'military';
};
export const SECTIONS: Record<Section, Quad> = {
  military: ['Militar', 'Military', 'Militar', 'Armée'],
  economy: ['Economia', 'Economy', 'Economía', 'Économie'],
  society: ['Sociedade', 'Society', 'Sociedad', 'Société'],
  world: ['Mundo', 'World', 'Mundo', 'Monde'],
};

export const LABELS = {
  paper: ['Diário da Partida', 'Match Dispatch', 'Diario de la Partida', 'Journal de la partie'],
  final: ['Edição do fim', 'Final edition', 'Edición final', 'Édition finale'],
  open: ['Ver as notícias da partida', 'See the match news', 'Ver las noticias de la partida', 'Voir les nouvelles de la partie'],
  close: ['Fechar', 'Close', 'Cerrar', 'Fermer'],
  onlyYou: ['Só você leu', 'For your eyes only', 'Solo lo leíste tú', 'Vous seul l’avez lu'],
  secret: ['Só se soube agora.', 'Only now revealed.', 'Solo ahora se supo.', 'Révélé seulement maintenant.'],
  note: [
    'O que aconteceu nesta partida. As notícias saem de 1 a 2 minutos depois, sem dizer onde nem quantos.',
    'What happened in this match. News comes out 1 to 2 minutes later, without saying where or how many.',
    'Lo que pasó en esta partida. Las noticias salen 1 o 2 minutos después, sin decir dónde ni cuántos.',
    'Ce qui s’est passé dans cette partie. Les nouvelles sortent 1 à 2 minutes plus tard, sans dire où ni combien.',
  ],
  empty: ['Ainda não há notícias. Elas começam quando a partida esquentar.', 'No news yet. It starts when the match heats up.', 'Aún no hay noticias. Empezarán cuando la partida se anime.', 'Pas encore de nouvelles. Elles arriveront quand la partie s’animera.'],
  notify: ['Mostrar as notícias novas durante a partida', 'Show new items during the match', 'Mostrar las noticias nuevas durante la partida', 'Afficher les nouvelles pendant la partie'],
  read: ['Ler o jornal da partida', 'Read the match newspaper', 'Leer el periódico de la partida', 'Lire le journal de la partie'],
  save: ['Salvar imagem', 'Save image', 'Guardar imagen', 'Enregistrer l’image'],
  troops: ['Tropas que ficaram na história', 'Units that made history', 'Tropas que hicieron historia', 'Les unités entrées dans l’histoire'],
  day: ['dia {n}', 'day {n}', 'día {n}', 'jour {n}'],
  kills: ['{n} abates', '{n} kills', '{n} bajas enemigas', '{n} victoires'],
  since: ['em campo desde {d}', 'in the field since {d}', 'en el campo desde {d}', 'en campagne depuis le {d}'],
  lost: ['perdida em {d}', 'lost on {d}', 'perdida el {d}', 'perdue le {d}'],
  record: ['Feitos', 'Record', 'Hazañas', 'Faits d’armes'],
  real: ['Na história real', 'In real history', 'En la historia real', 'Dans l’histoire réelle'],
  wins: ['{A} [vence|vencem] a guerra', '{A} wins the war', '{A} gana la guerra', '{A} : la victoire'],
  draw: ['A guerra termina sem vencedor', 'The war ends without a winner', 'La guerra termina sin vencedor', 'La guerre s’achève sans vainqueur'],
  photo: ['O campo no último instante', 'The field at the last moment', 'El campo en el último instante', 'Le terrain au dernier instant'],
} as const satisfies Record<string, Quad>;

export const label = (q: Quad, lang: Lang, v: { n?: number; d?: string } = {}): string => say(q, lang).replace('{n}', String(v.n ?? '')).replace('{d}', v.d ?? '');
/** Manchete da edição do fim: quem venceu. */
export const winLine = (countries: string[], lang: Lang): string =>
  countries.length ? fill(LABELS.wins, lang, { a: countries[0]! }).replace(countryIn(countries[0]!), countries.map(countryIn).join(' + ')) : say(LABELS.draw, lang);

export const legendLine = (l: Legend, lang: Lang): string => l.feats.map((f) => featText(f, l.e, lang)).join(' · ');
