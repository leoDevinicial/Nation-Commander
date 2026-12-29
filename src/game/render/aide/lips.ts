/** Gerado por `scripts/labios.py`: não editar. Sons de cada fala da abertura e quando saem. */
export interface Lips {
  secs: number;
  /** Um som por letra (a lista está no script); `_` é silêncio. */
  sounds: string;
  /** Centésimos de segundo entre o começo de um som e o do anterior. */
  gaps: number[];
  /** Força da voz a cada 40 ms, de 0 a z. */
  force: string;
}

// prettier-ignore
export const LIPS: Record<string, Record<string, Lips>> = {
  pt: {
    'abertura-bemvindo': { secs: 3.95, sounds: '_komAntAtSi_peInvIntu_EstaEsuanasAw_', gaps: [0,3,4,13,7,9,6,3,3,3,5,7,31,6,7,7,6,6,10,8,6,5,52,19,13,8,22,17,18,12,7,6,6,13,9,7], force: '4uwxzxrzzyrllpgc60000000ewzzxonuvqmg3c70000000000007zzzwqrqb2mzwsi934vqlonpkwzzzxwxrstrqojf98000000' },
    'abertura-guerra': { secs: 2.19, sounds: '_teknararAwkErakOntranOs_', gaps: [0,1,5,9,5,4,10,5,12,5,7,6,4,14,10,20,5,13,6,3,6,12,8,4,13], force: 'arzqkyzzywzzwyyxtqyzzzxyyolywsqwzwvyyyxwvrnnkie50000000' },
    'abertura-patrulha': { secs: 2.86, sounds: '_atesAw_patrunainimikasiaprosimAntu_', gaps: [0,3,9,5,11,8,11,7,37,6,11,6,6,11,6,7,10,6,6,4,6,3,7,7,3,5,4,4,6,7,5,6,8,6,6,5], force: '7yulwzwrqyzumg8100000002yxofhuzzywzzyzyxyzzuvzsouvkkxtoqxxwtog9a60000000' },
    'abertura-atacar': { secs: 4.65, sounds: '_senesjoniassuastrOpasiknikikowupotAwtSirejtunuinimikuparaatakar_', gaps: [0,0,11,6,5,8,10,4,8,5,3,5,5,4,6,7,6,6,7,13,7,12,16,14,9,7,11,6,9,5,9,6,10,8,12,5,7,3,3,3,8,4,5,5,4,8,6,5,7,6,7,5,5,3,8,5,10,4,5,6,5,9,7,10,6], force: '2eoytyyropxzxuxxpmozxpjaeuyzztjmzvpma2eysd54kzzxqfmuhcxyusuykcwzxprzvuzzzoeuuxxywwyuuvyyossffzuxxwnenwlclsqkc41000000' },
    'abertura-eliminada': { secs: 3.02, sounds: '_patrunaeniminata_powtrapanukomAntAtSi_', gaps: [0,0,5,12,7,6,11,6,8,7,5,6,5,7,6,13,7,6,33,5,8,6,4,5,8,5,13,6,5,6,6,5,6,5,3,10,6,6,3], force: '5yvke9wvzzuuzzywyzwwywwwtqhaid30000001hxzxlqwypuzzxqph9mpotttytndbf520000000' },
    'abertura-camera': { secs: 5.18, sounds: '_mOvaakAmera_tapniu_a_Esi_te_nuteknatu_owakastSikowutetu_', gaps: [0,3,8,11,6,8,8,6,11,7,6,6,6,33,5,17,5,6,6,13,9,24,15,14,13,10,3,5,12,3,5,6,6,9,6,6,15,6,13,19,11,7,11,6,13,5,3,4,6,5,8,5,7,3,7,5,3], force: '4tyzztqzyskeqzvpnmghj81000000cnzzzzrpquzwhc41wyyyvnha36wzxpqqntmhjwwunoqb7xofgyzzywnpujc3000ezyzyzvpmwywojhqk4swwtmnsoj81641000000' },
    'abertura-reforcos': { secs: 2.55, sounds: '_akOratrejnituasIfAntarias_', gaps: [0,3,8,7,16,8,16,13,8,13,8,7,7,5,13,8,5,9,5,6,5,4,11,7,11,7,18], force: '6upjtzzztyvoia2003wuzxuuxwlihqwvxztmuuihwukryronkhfa7ecc50000000' },
    'abertura-ataque': { secs: 2.12, sounds: '_komAntAtSi_istAmossopataki_', gaps: [0,0,3,10,5,8,3,3,3,3,5,10,13,10,6,3,7,4,7,4,4,7,4,12,6,18,10,14], force: 'tzzwzzzyqnptk710cxwqjzzwywrtzrwzvlfzzzwlgfspke2000000' },
    'abertura-vitoria': { secs: 2.65, sounds: '_vitOria_voseSasapiuesesjaw_', gaps: [0,3,6,11,6,14,8,7,6,35,3,6,8,9,4,10,13,12,6,5,7,6,8,10,9,6,9,6], force: '5oyvldozzyunnjf630000000ownpwzswztsrrwzzspxzzyqssyrqqtvrljc61000000' },
    'abertura-pronto': { secs: 3.58, sounds: '_unitatSiprOtaparaukOpatSi_asOrtAjskomAntAtSi_', gaps: [0,3,7,5,8,4,12,5,3,8,7,6,10,3,6,4,8,6,9,8,5,10,6,13,7,7,4,37,11,8,12,6,5,7,6,8,8,11,6,7,3,3,3,3,7,4], force: '5vvwwqrwxyqtxka5eyzzzrlyoeyxwznpywtuxurgakd5000000005xxsquzzwtpnspll6jvvxvtywtkgke40000000' },
  },
  en: {
    'abertura-bemvindo': { secs: 3.70, sounds: '_wenkOm_komAntr_TisisjornejSn_', gaps: [0,3,9,8,9,6,10,11,6,7,15,9,10,7,5,5,61,6,20,32,14,10,12,19,9,3,4,6,12,13], force: '9zzzzvnpvspkha54jtwuvstqqqnkjc3000000000000008pzzzyvtrpme200dxvoommwzzzzzzzywulurkjhjd2000000' },
    'abertura-guerra': { secs: 1.78, sounds: '_workaspinteknertOnAs_', gaps: [0,0,6,11,6,3,9,4,7,16,9,6,11,4,5,8,6,3,6,5,8,18], force: 'vzzzzyyztf4wyvvvbtoxzzzzwzzutrmkpsrpl60000000' },
    'abertura-patrulha': { secs: 2.90, sounds: '_atenSon_enemipatronaprowtSin_', gaps: [0,3,9,5,12,6,6,7,7,55,7,5,6,6,9,5,10,8,9,20,9,6,6,6,8,6,4,6,8,6], force: '4wtoyzzynsqnhc4000000000000izzzzzyzskyvmtnzzzzyywmerkaiuzwoepkiec71000000' },
    'abertura-atacar': { secs: 3.37, sounds: '_senektjortrups_AntrajtknikTienemituatak_', gaps: [0,1,13,4,6,9,6,5,4,8,6,5,6,12,6,13,13,9,7,5,5,8,6,7,7,5,7,6,5,13,7,4,7,6,10,8,9,7,7,14,7], force: '2jrqyyzymfkzzvmqpvzzynjroh200qvvrpvzyzte9kjzth8rztlyzzzxtqrm7qoxynipvxsmg907930000000' },
    'abertura-eliminada': { secs: 2.92, sounds: '_patronenimineitet_kutworkkomAntr_', gaps: [0,3,3,8,8,9,18,9,8,6,7,6,4,5,5,6,5,4,5,46,4,12,4,6,10,6,6,6,9,6,9,7,5,6], force: '2trjtozzzzyxshlzzzzzzyvuqnfgf826100000000cyywzzzyvof8eluvsrpnospha3000000' },
    'abertura-camera': { secs: 5.47, sounds: '_muvTakamera_taponju_ej_Es_ti_OnTakiport_ortrakwiTwOnfinkr_', gaps: [0,3,7,12,7,3,8,8,13,7,3,7,4,45,5,3,3,9,7,8,11,3,19,10,5,14,13,3,8,19,3,8,8,6,3,6,13,6,8,7,6,25,20,10,7,9,16,7,7,5,8,7,9,5,8,10,7,7,7], force: '3wzzzxurysknyzxtqmkfa51000000004kyzvyzzzzvnetzzzzwldmyyusqfbltzzxxwtuwwsdhityxskpmmig640000ewxzxwrropyzzxwvomsymfcwyyypifxxrmgifc82000000' },
    'abertura-reforcos': { secs: 2.29, sounds: '_nawtrejntuinfAntri_', gaps: [0,3,11,23,17,15,10,14,9,9,9,21,9,7,7,5,7,7,7,5], force: '5vzzywplf81000000appzzyzzzvapozzzwmixzwiftphkhkga730000000' },
    'abertura-ataque': { secs: 1.96, sounds: '_komAntr_wirAntratak_', gaps: [0,0,5,7,6,14,9,7,8,10,8,9,8,9,7,4,5,10,11,17,12], force: 'hwxzzyxxtwrjle208qxzvtltxsttxzwfmmszyui6fd1000000' },
    'abertura-vitoria': { secs: 3.03, sounds: '_viktori_junawnowTiesenSans_', gaps: [0,3,8,14,6,5,9,7,9,55,8,11,7,13,8,7,11,7,3,10,5,10,9,8,7,6,10,19], force: '3ovzztmgsyxsqkhb6100000000000qzzxzzzzzzzzzzzzzxvzzzxusyxrlonmhc9gkmi70000000' },
    'abertura-pronto': { secs: 3.03, sounds: '_junitretiforakSn_awejtinOrters_', gaps: [0,3,8,8,6,9,7,8,10,3,10,7,10,5,11,5,10,12,41,8,5,12,7,3,10,10,18,10,10,3,6,19], force: '3ozzzzywfemsxxyvzulozzzxvtknpmsmid300000000pyuwyzyxzzytrzxzwstrofdih80000000' },
  },
  es: {
    'abertura-bemvindo': { secs: 3.53, sounds: '_pjenvenito_komAntAnte_estaessunasjon_', gaps: [0,3,5,6,8,6,4,10,6,11,5,12,10,6,11,6,7,6,3,8,6,6,10,55,14,7,7,12,10,6,5,9,5,6,8,8,9,8], force: '5mwzzzzyzzzzzwxvrnhb4b3uxywvvswutl9eomh7100000000000lzywuf6nzxwxwturwyzwqrvtrohgf71000000' },
    'abertura-guerra': { secs: 1.71, sounds: '_nosanteknaratonakera_', gaps: [0,0,7,7,8,9,7,3,8,5,5,6,5,9,4,13,7,9,6,10,7,7], force: 'svtppwzuwuxvipzxpwzuqzwztkzztsvvrnla0000000' },
    'abertura-patrulha': { secs: 3.12, sounds: '_atensjon_patrunaenemikaaserkAntose_', gaps: [0,4,7,4,8,6,6,7,12,7,45,6,8,5,5,11,6,8,7,5,8,6,9,4,9,8,7,8,6,5,10,6,3,7,8,11], force: '2xtozyywxzzyvrna400000000002yxpkwyyvwzzyyzxzzzysyzzyvuvytldxywvrqkonjkd2000000' },
    'abertura-atacar': { secs: 4.03, sounds: '_seneksjonesustropas_iakaknikteretSoenenenemikoparaatakar_', gaps: [0,0,11,6,4,7,3,6,5,6,4,6,6,8,5,7,6,11,6,10,7,6,10,8,5,12,7,6,9,5,4,9,5,10,5,3,6,7,5,6,5,6,5,7,5,9,3,11,6,8,5,7,5,5,8,7,12,6], force: '2mwzyzsowwzvyxtvyvpdcwxzrmqywsqajzzzwpyxnf8wxxnjqyyvzyuktyyxzxxwwxwwyyzzwyyriuxuxwvhjwmcswrkga3000000' },
    'abertura-eliminada': { secs: 3.17, sounds: '_patrunaeniminata_pwentrapakokomAntAnte_', gaps: [0,0,4,11,7,6,11,8,9,8,5,7,5,8,6,11,6,9,34,5,7,8,6,3,5,9,3,11,5,13,7,15,8,8,6,5,3,3,3,3], force: '7zwnelwzywuyyxzyzzzzzzzxvtpomne60000000ctzzwrkxyyzzzwsyxrjfuuuvvsvtqcdmh40000000' },
    'abertura-camera': { secs: 5.04, sounds: '_mwevanakamara_uvetopne_a_ese_te_enenteknato_oarastekonunteto_', gaps: [0,3,7,5,6,4,9,3,7,6,11,7,7,7,5,22,12,5,8,3,9,3,6,7,11,20,6,12,10,11,3,4,12,3,8,6,7,5,3,7,6,6,13,5,14,15,11,9,6,12,7,4,12,5,8,6,8,9,3,10,5,8], force: '6wzzyyzyzzshvyvxtqlmje30000hwzxyzyyzzzxqf83rzzzvhfzxtwvvywwzzzsqzzyxukixlcwyywwwyvpf600pzzzutwzxspfruwkkywzzzyvxwsqomg50000000' },
    'abertura-reforcos': { secs: 2.66, sounds: '_aoraentrenetosinfAnterias_', gaps: [0,3,11,15,10,21,13,9,5,6,11,8,16,3,13,7,7,6,3,9,6,4,10,6,11,8,16], force: '7wyzzzxxzxujc612yyzujlxxzxxzzprutzzwuuxzupzyvjuxuxvsmiheljc40000000' },
    'abertura-ataque': { secs: 1.81, sounds: '_komAntAnte_nosatakan_', gaps: [0,0,4,6,5,7,6,4,10,8,5,9,15,7,8,6,6,5,9,6,11,9], force: '6wsqwoozxskmytnj65d6xxyqrwojzxjpztkhd950000000' },
    'abertura-vitoria': { secs: 2.50, sounds: '_viktorja_jasapenoesensjan_', gaps: [0,3,6,11,7,6,13,7,8,11,31,10,12,12,12,3,9,5,5,3,6,8,5,7,5,10,7], force: '3oxxph54xzyvvtqpmkb300000gmuzzxuwvxzzyzxxyxqsvvutsvvtmha3000000' },
    'abertura-pronto': { secs: 3.79, sounds: '_unitatnistaparaenkOpate_asusOrteneskomAntAnte_', gaps: [0,3,7,6,9,4,12,6,8,12,7,5,9,6,6,4,6,7,5,4,10,6,12,7,9,41,9,8,5,8,10,5,4,6,5,9,9,6,5,5,6,5,3,7,6,5,9], force: '6xwxxvxzyxqtyzzzypmjxxmlyuywwtfqysuuwuibllf7000000004vunoxsoxzzvsyuvsnmm76vvvtuvwsmcpog90000000' },
  },
  fr: {
    'abertura-bemvindo': { secs: 3.24, sounds: '_pjEvny_komAntA_vwasivotrnasjO_', gaps: [0,2,6,9,15,9,10,14,14,5,17,7,7,6,5,3,58,7,6,9,13,7,4,7,7,5,5,7,12,7,11], force: 'brtyzzzyyxyzyurnfeb7txvtumluqmmh920000000000007styzyvvvwytyqrqxxvsuutpqkie7000000' },
    'abertura-patrulha': { secs: 2.78, sounds: '_atAsjO_patrujenemiAaprOS_', gaps: [0,3,10,4,10,12,5,9,56,6,9,5,7,12,10,14,8,10,6,3,7,3,6,6,10,16], force: '7yvmywuqsqwpkb40000000000000fzumsqzzxvnpzyyzyzzuuvwrfjosmlqqpk71000000' },
    'abertura-atacar': { secs: 3.54, sounds: '_seneksjonevotrup_efEtEkniktrwasyrnenemipuratake_', gaps: [0,2,12,6,4,6,3,7,4,4,5,7,5,10,7,7,13,8,8,9,8,9,5,12,8,7,9,4,4,5,5,9,8,4,6,5,9,5,6,5,8,7,13,7,10,8,5,5,3], force: '3ortzvzursuyzzyuzxoqquzujeob4hyskmzrjxyohrtxrqqytxzzwssvxxyyxwxzywlasxvxokvnakojh91000000' },
    'abertura-eliminada': { secs: 2.77, sounds: '_patrujenimine_potravajkomAntA_', gaps: [0,0,4,10,6,7,13,10,10,5,8,6,9,7,8,43,7,13,4,6,7,5,13,9,6,14,6,6,4,4,3], force: '8zxosuvzzyxqhnzwwzzyyvtrkf81000000009qryzrvvzxtxxtrl9otsrrjrpg91000000' },
    'abertura-guerra': { secs: 2.08, sounds: '_Onusateknarenaker_', gaps: [0,2,7,6,5,6,8,6,8,6,3,10,7,12,7,14,6,8,7], force: 'dywvxuuzpgxukuzzsxxwyslyyyxskjki5000000000008f100000' },
    'abertura-camera': { secs: 5.27, sounds: '_tepnasenakamera_tupnave_a_Es_te_oknavje_ufEtniseEtwa_', gaps: [0,3,4,11,5,5,7,9,12,7,7,3,10,6,6,7,3,32,3,7,6,10,14,8,13,17,20,14,13,14,3,10,16,6,7,6,7,8,6,8,12,32,9,11,13,3,6,8,11,10,9,5,7,8], force: '5rwyplyzvrozwzpluwywunstmfb1000000enryxvvzzvqsxuoe6006wwvskf50nwwtrqhmqowywpddqfbpwyvstvzvqca000000rxupnwurstxyvsqrwuutnqrmfc4000000' },
    'abertura-reforcos': { secs: 2.16, sounds: '_mEtnA_formet2fAtasE_', gaps: [0,3,5,9,7,8,17,16,14,9,6,8,17,5,11,8,8,6,8,11,10], force: '7wzwkfxzzzyog943jnopzxvzzyztqpnzyvqnzsiwvrsoqkd8000000' },
    'abertura-ataque': { secs: 2.32, sounds: '_komAntA_nusomatake_', gaps: [0,0,5,16,5,10,6,5,3,3,7,6,10,6,6,11,7,8,8,21], force: 'gytszurzvxnhdcrxvopyqoqxvesyjjxyzrjd10000000000000bk100000' },
    'abertura-vitoria': { secs: 2.87, sounds: '_viktwar_vukOnesemEtnAnesAsjEn_', gaps: [0,3,6,12,6,6,8,14,10,46,4,8,4,6,6,9,9,8,4,8,6,5,7,4,6,8,7,13,6,9,9], force: '5ptzxqkmxzzywsolhb2000000000oxpgyyyyyrrwyxzujizxwvwsrttqqoornhffb0000000' },
    'abertura-pronto': { secs: 2.56, sounds: '_trupAposisjO_avosOrtrkomAntA_', gaps: [0,0,7,7,7,6,10,7,9,6,6,11,5,8,37,7,4,9,6,10,6,6,6,7,8,7,13,5,5,3], force: 'cmwzthnzxiiuzuswuttvtmd50000000gzkvztqzytqhlkb7uvrxuownfa2000000' },
  },
};
