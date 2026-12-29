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
    'abertura-bemvindo': { secs: 3.32, sounds: '_komAntAtSipeInvIntu_estSiEusewpais_', gaps: [0,3,5,12,6,9,6,3,11,7,10,10,14,12,11,7,6,12,8,4,7,30,19,4,3,3,4,5,5,6,7,7,5,13,14,17], force: '4ixyyyyyyzxwvqlkigc72102ryzzzzwyzywvrqqja7200029qyyxupnpzwuoszxvqyzyvtnmkjhc30000000' },
    'abertura-guerra': { secs: 2.24, sounds: '_teknararAwkErakOntranOs_', gaps: [0,2,5,9,4,6,11,7,11,5,5,6,3,11,6,13,5,7,7,4,7,12,8,22,14], force: '5rvvotyzzyzzzzuvvpvyzzzyzxruyurszzxwzzzzywqqnlifa2000000' },
    'abertura-patrulha': { secs: 2.98, sounds: '_atesAw_patrunainimikasiaprosimAntu_', gaps: [0,3,12,5,14,7,15,9,35,6,10,5,7,12,7,8,8,6,9,6,10,5,9,3,4,9,5,7,14,3,3,6,5,5,4,3], force: 'dpzupxwvtquwvtqid840000026rzwmmrzxxryyuwyxyyzxwywsxxrvyvrsxxyxyusqoh9500000' },
    'abertura-atacar': { secs: 4.59, sounds: '_senesjoniassuastrOpasiknikikowupotAwtSirejtunuinimikuparaatakar_', gaps: [0,0,11,8,5,7,7,6,12,7,10,11,5,5,10,10,3,5,7,12,7,6,3,11,6,7,11,5,10,5,11,7,12,6,13,4,9,5,3,3,9,6,10,5,3,5,6,5,9,6,8,7,5,4,12,4,8,6,7,8,4,4,4,3,3], force: '2ckwzwyuprvyxtxuqozxrpoguxzzzvqxzxroeryxmhdqyzwvptvtqyxwvvzzrqxyzyyzwyzzyopxyzxvwxywvwzvwyqwzyxwrtxtjqxuslje7000000' },
    'abertura-eliminada': { secs: 3.01, sounds: '_patrunaeniminata_powtrapanukomAntAtSi_', gaps: [0,0,6,11,5,7,12,6,6,8,6,7,5,7,6,14,6,11,25,6,11,7,4,6,12,4,14,8,13,3,9,5,5,5,4,3,3,3,3], force: 'hrzxqntwzwvyzyywxzxyyyyzzwurrskd941008oxzzxxxzyyzzzyxwrwxyyyzzyuolkhb4000000' },
    'abertura-camera': { secs: 5.32, sounds: '_mOvaakAmera_tapniu_a_Esi_te_nuteknatu_owakastSikowutetu_', gaps: [0,1,9,11,6,9,11,5,11,7,8,7,11,16,9,19,5,8,5,16,3,27,3,19,7,10,3,5,14,3,7,9,3,10,8,9,17,5,19,7,18,11,12,3,14,3,4,3,9,6,9,7,9,3,15,6,14], force: 'bzzzytxzztopqxzyxwyuttpk8511aluyzyytutuyytkqxzyxxuomtwuvrnsurpszzzwuxsnuxslltyzzyzwsyypld9fyzzywyzxwzzzysrmpwomszxuvzwzywwnoqjh500000' },
    'abertura-reforcos': { secs: 2.52, sounds: '_akOratrejnituasIfAntarias_', gaps: [0,6,11,6,14,6,12,7,7,14,8,7,9,4,11,10,3,14,4,9,7,3,10,6,11,8,18], force: '4gxzusyzyzxywrmlzzzzzzzyvssxvywzzyxzyrtywuwzzwywtsunkhd91000000' },
    'abertura-ataque': { secs: 2.21, sounds: '_komAntAtSi_istAmossopataki_', gaps: [0,0,5,15,8,18,11,11,8,4,7,14,3,8,4,3,8,6,11,3,3,17,7,13,8,7,7,3], force: 'zyutyzxxxrpsumfb9nxuuqxxywyxqxxwxzxrqyyyytppovvhgge51000' },
    'abertura-vitoria': { secs: 2.86, sounds: '_vitOria_voseSasapiuesesjaw_', gaps: [0,1,9,14,6,17,7,10,14,24,7,14,3,15,3,14,8,18,6,9,9,14,8,12,3,3,6,7], force: 'butywqotyzzyxyzvtqjf810007lvzwrtxxuxywtrntzzzxwyzztquxyonqwyxvsqib510000' },
    'abertura-pronto': { secs: 3.10, sounds: '_trOpaAjposisAw_asOrtAjskomAntAtSi_', gaps: [0,0,5,8,12,5,10,13,6,5,13,8,5,3,13,9,34,17,3,14,7,5,9,7,3,7,15,8,14,8,7,3,3,3,3], force: 'rwxyzwrxyyvqsyzxwvvtrwvutpniha3100000jtxxutxzyxxvtwtploxxzyuyxxtollhghc3000000' },
    'abertura-ordens': { secs: 1.51, sounds: '_awartAntuOrtAjs_', gaps: [0,0,10,7,8,6,4,9,7,3,12,12,8,6,10,8,9], force: 'qvvuyyuvvzxxyyzzyywtrpplghfgeb60000000' },
  },
  en: {
    'abertura-bemvindo': { secs: 3.32, sounds: '_wenkom_komAntr_TisisjorkOntri_', gaps: [0,0,10,9,8,4,11,10,3,8,15,9,12,9,9,6,33,8,18,16,15,5,13,13,7,4,12,9,8,9,13], force: 'ezzyywttxvronnosqssrrstwsngc44723312226htuzzxrrrrnptsqossxzzyusrqsqnjoorpqmkb410000' },
    'abertura-guerra': { secs: 1.83, sounds: '_workaspinteknertOnAs_', gaps: [0,1,6,10,6,3,10,5,7,13,7,4,12,5,6,11,6,4,7,5,6,20], force: 'rzzzxxxwumgvyqtzsrvtxzzzxxzxutsllopomi60000000' },
    'abertura-patrulha': { secs: 2.92, sounds: '_atenSon_enemipatronaprowtSin_', gaps: [0,4,11,6,13,7,9,8,10,47,9,5,8,5,8,4,9,6,7,15,8,8,5,6,11,7,5,5,11,8], force: '4kzrswzyvtqqoqlgf932000000009uywzzyyxuwzwtryzzyvxtvuovyzzxsnqppmheb200000' },
    'abertura-atacar': { secs: 3.29, sounds: '_senektjortrups_AntrajtknikTienemituatak_', gaps: [0,0,14,4,5,10,5,4,6,9,6,5,7,14,7,12,3,12,8,4,7,11,4,5,5,6,8,5,4,10,8,5,7,6,8,6,9,8,9,21,11], force: '2foszzzxtoruvvoprwzzxtmmopmhmusosstzzzuonswysllvxzzwsvuwtplorwtmkrptxuqkdchb4000000' },
    'abertura-eliminada': { secs: 3.07, sounds: '_patronenimineitet_kutworkkomAntr_', gaps: [0,1,7,12,7,8,16,8,9,7,8,6,5,5,6,7,8,11,8,39,5,9,5,8,14,8,7,7,14,8,8,4,4,4], force: '3fxuxtsyzyxywtrxzuwyxvtsrqojjjlojfc5100100140hsvrwzzywupmnrqrrsollomie7100000' },
    'abertura-camera': { secs: 5.58, sounds: '_muvTakamera_taponju_ej_Es_ti_OnTakiport_ortrakwiTwOnfinkr_', gaps: [0,3,8,11,7,4,8,7,14,6,5,7,10,42,7,10,3,8,8,8,4,3,14,9,3,17,13,3,6,17,3,8,6,4,6,9,15,7,18,10,10,15,14,11,9,8,15,7,8,5,5,9,9,8,8,15,10,6,8], force: '4izzzytmttnryzzurpsrqkfa3124123113fyzvwvzzxtppxyxtqnswsnqqh4fuwtrurstpnnhgjqtuvrsywxxvtlgc7205qzywstjgmvzyywqjpvtsuvtvtqmeiwyuspormjc7100000' },
    'abertura-reforcos': { secs: 2.10, sounds: '_nawtrejntuinfAntri_', gaps: [0,3,9,14,8,5,8,11,8,10,11,8,21,13,8,7,8,8,10,11], force: '4fyzzywvpprwwxutsohgqsvywystrurolhmpokmmoqmkea2000000' },
    'abertura-ataque': { secs: 2.08, sounds: '_komAntr_wirAntratak_', gaps: [0,0,4,9,6,16,11,7,11,7,12,10,9,17,15,9,8,12,5,10,9], force: 'nyxzwyxxzwwtpqkebcvzzytrsvxwxwyzxsttwzyytonojb940000' },
    'abertura-vitoria': { secs: 3.04, sounds: '_viktori_junawnowTiesenSans_', gaps: [0,1,11,18,7,7,14,10,13,37,11,4,10,16,7,6,10,6,3,9,8,8,13,8,5,11,11,14], force: 'esyvzzvrnsxzzyzwvrngc83000000drwwwwwzzyxzyxzzzyuyzztutxxuokkmrklkfghc6000000' },
    'abertura-pronto': { secs: 3.19, sounds: '_trupsinposiSn_atjorOrterskomAntr_', gaps: [0,0,8,6,12,5,12,14,8,5,11,3,11,10,16,36,13,6,6,9,6,7,7,3,10,6,8,9,17,9,12,7,5,4], force: 'ppxzwvpnuukdtxwvrtzxwywttutnmje51000000myzrsvzzzxwxzywvvsormnoqrrrtqqrrqia620000' },
    'abertura-ordens': { secs: 1.20, sounds: '_awejtinOrters_', gaps: [0,0,10,4,11,7,5,8,6,9,6,5,3,5,14], force: 'zzysyzwyuuzyzvsplhjoqog6200000' },
  },
  es: {
    'abertura-bemvindo': { secs: 3.25, sounds: '_pjenvenito_komAntAnte_esteessupais_', gaps: [0,0,4,6,8,6,4,9,6,11,4,13,3,5,11,7,8,6,3,8,7,4,6,36,15,10,4,10,12,5,5,10,6,12,16,21], force: 'ayyyxywzyzzzyxzxtoqyyyxyuyywskqtsne73000001fuwvvtomtuwvvvuuvsqswwtvqlqsspi93000000' },
    'abertura-guerra': { secs: 1.76, sounds: '_nosanteknaratonakera_', gaps: [0,0,7,8,7,10,7,3,9,5,6,7,5,9,4,12,6,10,4,12,7,8], force: 'txvsqwyvuzyzrnzzwvzyvxzyzuvzzwxxxuomd2000000' },
    'abertura-patrulha': { secs: 3.22, sounds: '_atensjon_patrunaenemikaaserkAntose_', gaps: [0,1,12,3,10,8,3,10,12,11,29,6,11,4,7,10,8,8,9,6,8,6,8,4,10,10,6,10,6,4,12,7,4,5,7,14], force: 'itzwtzyzwwxwvtsqlhd740000fwzsrvxyyrxyyxwzzxxyyysvzyxxvvzyvwtywvwsutqrqniea3000000' },
    'abertura-atacar': { secs: 4.42, sounds: '_seneksjonesustropas_iakaknikteretSoenenenemikoparaatakar_', gaps: [0,0,12,6,5,8,4,4,6,7,5,6,5,10,7,5,7,11,6,14,9,4,16,13,4,11,6,8,12,5,4,9,5,10,3,4,7,8,5,7,5,7,6,8,6,9,4,11,4,9,5,8,8,3,10,6,15,9], force: '1bsywxyusuywwyxwtzytqjtyyxuouywxsohrzyyxyzxzyrnmwzxwsqtywwzwvntwyyyxzxxyxwyvyzuuxyyuuxyvyxywtyxqqyxsonhb3000000' },
    'abertura-eliminada': { secs: 3.38, sounds: '_patrunaeniminata_pwentrapakokomAntAnte_', gaps: [0,1,7,12,5,7,12,7,8,9,5,7,6,8,7,12,7,14,20,7,6,13,7,3,5,9,3,13,4,13,7,16,9,12,7,4,7,6,5,3], force: '4jzzvquyyzyvwzwxxzzyxzzxyxyvsrqqkg73002iprzxxxxuyyyvyyxuyywqlvyzzyyyzzwtottpjd5000000' },
    'abertura-camera': { secs: 5.44, sounds: '_mwevanakamara_uvetopne_a_ese_te_enenteknato_oarastekonunteto_', gaps: [0,3,7,4,6,5,8,6,7,4,11,6,7,7,9,25,3,5,8,3,12,5,10,18,4,25,8,15,9,14,3,4,12,3,10,6,9,6,3,10,4,8,15,5,17,10,17,12,7,14,7,3,14,6,9,7,7,8,3,14,6,8], force: '6zyzxxzzzzwpsyxxytstsne920000bszzyzzzyzyyyuqkizyyzwoiexzxwvtzyyvxzzyxxwxyyyvqsytnzyyyyyzzupjf6dzxwyyzxxxyzytqtxyvopxxwyzzwyxyxusld9200000' },
    'abertura-reforcos': { secs: 2.79, sounds: '_aoraentrenetosinfAnterias_', gaps: [0,2,11,16,8,17,16,11,4,7,12,7,16,6,15,7,8,7,3,10,7,3,11,7,15,7,25], force: 'grzyyyzwxzxrojjwzzzuswyzzzzzzvwvpzyyvtuzzyvyzzwtzzxzxywspikpnha3000000' },
    'abertura-ataque': { secs: 1.93, sounds: '_komAntAnte_nosatakan_', gaps: [0,0,4,8,5,8,7,3,14,9,5,14,3,11,12,5,12,4,18,4,11,8], force: 'hwzuxxrvzzsuvzxtrpjfjswzzvvywtzzvqzyuromhb6200000' },
    'abertura-vitoria': { secs: 2.81, sounds: '_viktorja_jasapenoesensjan_', gaps: [0,1,8,13,7,5,15,8,10,21,22,12,18,8,14,3,10,6,5,8,4,10,7,7,10,11,10], force: 'cmzzvtmkvyuuvxyyxvurnkd6000iqqyyxxxwvyzxxyzyxzzytwzzyyvxzywttokb6000000' },
    'abertura-pronto': { secs: 3.34, sounds: '_tropaenposisjon_asusOrteneskomAntAnte_', gaps: [0,1,4,6,12,4,8,8,6,4,10,5,11,3,7,15,8,41,12,8,6,7,14,7,3,9,4,3,9,6,15,7,10,6,4,9,6,5,3], force: 'btzzzwszzzyytwzvtyusyzwusojhb620000005lzxrvwxwyzyvtywwwrrrqlwwxzstyyrustpnkfa5200000' },
    'abertura-ordens': { secs: 1.53, sounds: '_esperAntoOrtenes_', gaps: [0,0,10,6,5,7,5,9,6,3,12,10,5,4,7,7,10,17], force: 'uysplsyxzzyyyzzzzyvqrqjkhhipomh41000000' },
  },
  fr: {
    'abertura-bemvindo': { secs: 2.76, sounds: '_pjEvny_komAntA_vwasivotrpei_', gaps: [0,0,6,7,11,9,11,19,3,6,14,6,6,7,5,5,30,9,10,9,9,17,9,11,6,10,4,5,7], force: 'aqxwzzyxuwyzxxwrruuuwwrrrojhd4200000asvxzzvsrqzyzyqqtwqmxuvspic220000' },
    'abertura-guerra': { secs: 2.12, sounds: '_Onusateknarenaker_', gaps: [0,0,11,6,4,5,10,5,10,6,6,12,7,14,6,12,6,6,7], force: 'pyztvuuzvlvyqsxzyxzyzystzyyyumlki8000000000018g500000' },
    'abertura-camera': { secs: 6.36, sounds: '_tepnasenakamera_tupnave_a_Es_te_oknavje_ufEtniseEtwa_', gaps: [0,1,6,18,3,8,11,5,10,6,8,5,8,8,13,10,11,25,7,7,8,12,17,11,19,16,25,18,16,12,3,9,27,7,12,7,8,8,8,12,21,21,28,13,14,5,9,9,11,14,13,5,11,9], force: '8mxuxyurpzwuqqtxvtrouxyxwtrrtsqmf92000005puvuwuuxxwvpwwxurld823nyyvtpje617pwrpllhdgmwywxvpgcbtummnuwxtqqxwxvrlfc40007tywysnmjkksxvqppptrppmpyxyxwtsuvqojc5100000' },
    'abertura-reforcos': { secs: 2.47, sounds: '_mEtnA_formet2fAtasE_', gaps: [0,2,10,10,7,12,20,19,12,13,6,8,16,7,17,4,10,6,13,9,16], force: '8ozzxootxyyxsrjd824cfilwzwwxzzywstquzrxqnxyrpwwvonptqlf6100000' },
    'abertura-ataque': { secs: 2.45, sounds: '_komAntA_nusomatake_', gaps: [0,0,4,15,7,10,5,3,8,3,7,10,8,12,8,21,7,16,7,8], force: 'tzysyywzyvwsokjrzyrqywttuztlyxnoxyyxpnid9510000000000aqb394000' },
    'abertura-vitoria': { secs: 3.52, sounds: '_viktwar_vukOnesemEtnAnesAsjEn_', gaps: [0,1,9,17,7,6,12,26,15,38,7,14,5,10,7,13,3,11,7,8,5,9,13,8,11,6,14,10,9,12,11], force: '7grtxztumuxyzvwxxurpnljhb50000002nuwwtqswywzxsvvzwzyzwsqszxzzyxyutqwyvrqlpttsqmlh4000000' },
    'abertura-pronto': { secs: 2.64, sounds: '_trupAposisjO_avosOrtrkomAntA_', gaps: [0,0,6,6,9,6,13,7,11,4,9,9,6,14,32,8,5,11,3,16,7,5,7,7,14,8,7,5,6,4], force: 'hnuzvonvwumluytpurnpswrjgd7300000vtnuxuqyxvtnmmhcjwuqtvossiee94000' },
    'abertura-ordens': { secs: 1.24, sounds: '_AnatAttOrtr_', gaps: [0,0,10,5,11,5,17,5,3,12,9,8,9], force: 'qzzwzzouzywxqwzzvromlkkc5420000' },
  },
};
