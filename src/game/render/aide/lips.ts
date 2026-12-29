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
    '1.1': { secs: 3.00, sounds: '_komAntAtSipeInvIntu_estSiEusewpais_', gaps: [0,4,4,7,6,9,6,4,10,7,11,11,12,9,9,6,5,11,6,4,6,37,14,4,3,4,3,3,5,9,4,5,7,11,13,15], force: '0dyyzzzxzyxvkeifd710000muzyzvtyxtrdpe540000043wzznjdjzpgkozcauyxtkffggb3000' },
    'aviso-war_us': { secs: 1.87, sounds: '_teknararAwkErakOntranOs_', gaps: [0,5,5,7,6,5,9,5,8,5,8,6,5,9,6,12,6,4,7,4,5,9,8,17,17], force: '05lzdbtxxrrxtxvtsopzvywuwh7ovimwwsqwvztniedb400' },
    '5.1': { secs: 2.66, sounds: '_atesAw_patrunainimikasiaprosimAntu_', gaps: [0,5,7,6,12,9,11,7,39,5,7,7,6,9,6,6,7,4,6,5,7,4,6,7,3,3,5,4,6,9,8,6,8,6,5,3], force: '0hxelxulkkwurmd1000000102vp33nwzvtxttvuuxztpynktj8syllquuwvtmff3000' },
    '5.2': { secs: 4.25, sounds: '_senesjoniassuastrOpasiknikikowupotAwtSirejtunuinimikuparaatakar_', gaps: [0,2,10,6,4,6,10,5,11,6,9,8,7,7,8,8,3,5,4,7,4,4,9,11,8,6,11,6,7,5,7,4,7,4,8,6,8,5,3,3,7,4,7,5,5,6,4,6,9,5,6,5,7,3,7,6,8,5,8,9,6,9,4,4,5], force: '2bhvzzwnmmzyuwvkgtymnc3swzzr8jzskh17yb008rywo3ku5exyxtszn8nxxwrywtzzp7kwvywvwvvxyyqwj7yyuxbjxd2kwnlda200000' },
    '5.3': { secs: 2.66, sounds: '_patrunaeniminata_powtrapanukomAntAtSi_', gaps: [0,1,5,8,7,6,10,6,6,8,5,7,5,7,6,11,6,8,30,5,8,5,4,4,7,5,11,5,7,5,10,6,7,4,3,3,5,6,3], force: '0lwg3dpzzxxzzwuwvvvuvxwrocll91000000lvyxjrytpzzzxveausutvytm7ed7000' },
    '1.2': { secs: 4.90, sounds: '_mOvaakAmera_tapniu_a_Esi_te_nuteknatu_owakastSikowutetu_', gaps: [0,5,6,9,6,7,7,10,10,7,7,6,8,22,8,15,5,6,6,10,8,21,9,17,9,10,3,4,13,3,4,6,5,9,10,8,14,6,10,16,13,8,9,6,15,4,3,4,5,9,7,6,8,4,12,7,7], force: '0kwzzruzwd1fizyqqtloif70000bqtzzyurswyuj11xzzyti1cuzrqigspnmxzzxuvj3uq389wxyxxsowo6100mzywuuvotzzxpjahq1fourrrqtxumdgh75000' },
    '4.3': { secs: 2.20, sounds: '_akOratrejnituasIfAntarias_', gaps: [0,6,10,7,13,6,9,9,6,11,7,6,8,7,11,9,3,10,8,6,5,4,9,7,11,4,17], force: '0awtoozzzxrym20qtyvttvrnomvxwzyrtvl9gwrhvxtsqpllae96200' },
    'aviso-attack': { secs: 2.09, sounds: '_komAntAtSi_istAmossopataki_', gaps: [0,4,4,5,5,8,6,4,8,4,6,7,27,5,9,4,8,5,4,6,4,17,10,12,5,3,6,9], force: '0bxuxvswywvejkn4000121toj1mxtqtljypsyoa6yzug5akti5000' },
    '9.4': { secs: 2.60, sounds: '_vitOria_voseSasapiuesesjaw_', gaps: [0,6,7,11,9,14,7,9,10,29,5,8,9,10,3,12,12,9,3,3,8,10,8,10,10,6,9,7], force: '09osyd94wzzzztzvmg70000007oyrijyytvxonklqzzwoxzzplovrjknyxtkj0000' },
  },
  en: {
    '1.1': { secs: 3.12, sounds: '_wenkom_komAntr_TisisjorkOntri_', gaps: [0,6,6,7,7,6,9,9,4,9,14,8,9,6,5,3,44,7,13,17,14,6,12,11,7,7,8,8,9,8,10], force: '0eyywodluomkbclqrqsqoruql5304012001216kmywokropjltpnoprzzxrfklolffnhljha410100' },
    'aviso-war_us': { secs: 1.81, sounds: '_workaspinteknertOnAs_', gaps: [0,6,8,13,7,5,12,5,7,7,11,7,4,6,7,9,6,5,14,7,6,18], force: '07kntwyzzuppmf1bupjnm1igjtvuvvnxtloid9ggfd5000' },
    '5.1': { secs: 2.56, sounds: '_atenSon_enemipatronaprowtSin_', gaps: [0,7,5,8,11,7,9,5,7,51,7,4,5,5,7,6,9,7,7,14,7,6,6,5,9,6,6,6,8,6], force: '09tapxzvrjmkmfc820000000000cwtxwwulavwpnmzzzsunqi1rzzvnllnjkb820' },
    '5.2': { secs: 3.05, sounds: '_senektjortrups_AntrajtknikTienemituatak_', gaps: [0,3,11,5,4,7,5,5,5,7,6,6,7,11,8,11,6,9,7,5,5,9,4,6,5,5,7,5,4,9,7,5,6,6,7,8,7,7,9,14,7], force: '0gqszzwkahtzwanqrzyul3lppiatqppnqzzwi5lnypd7oyzyuusssr9mkvujbrqsungb2d9300000' },
    '5.3': { secs: 2.70, sounds: '_patronenimineitet_kutworkkomAntr_', gaps: [0,4,5,8,7,7,15,8,9,6,8,5,5,5,6,6,8,6,6,45,5,5,5,7,10,6,6,6,6,6,7,6,6,6], force: '08skonlzzywtojrvvtvpomkkib5eiha510001000100lskotzzrh3bfjkmkhbbjf8200' },
    '1.2': { secs: 5.10, sounds: '_muvTakamera_taponju_ej_Es_ti_OnTakiport_ortrakwiTwOnfinkr_', gaps: [0,5,6,8,6,6,6,8,12,7,3,5,6,50,5,6,5,4,8,8,4,3,14,8,3,16,9,7,7,15,3,7,8,8,3,6,12,6,14,8,6,25,14,8,8,6,13,8,7,6,4,7,9,8,9,8,8,7,7], force: '1azzvqfiwboryxmljplea400010000104vvjqrttpmltxwtnhrtmkql21kvroqpoqkil3fhpvvigvvwvtib561001xxsrof3ivxrsi2brsnurtslld7cysqnhnja3200' },
    '4.3': { secs: 1.78, sounds: '_nawtrejntuinfAntri_', gaps: [0,6,6,10,7,7,6,9,7,11,13,12,18,10,8,4,8,9,8,6], force: '0duzzvsdjktzurqpk0dqovywvrjrrneailidnfljh8500' },
    'aviso-attack': { secs: 1.73, sounds: '_komAntr_wirAntratak_', gaps: [0,6,4,6,5,11,8,6,7,21,7,3,4,7,5,4,5,7,11,15,8], force: '05pyxzyvmjohc910008uzxysklrto1iouwuphb097200' },
    '9.4': { secs: 2.80, sounds: '_viktori_junawnowTiesenSans_', gaps: [0,5,9,13,9,8,11,8,12,42,10,6,7,13,6,6,9,5,5,7,7,10,8,8,7,9,10,14], force: '0eqspzqebmszzzyupjf7400000000ntvstwzyuxtuyzywmwxvpspxriehgnjhf9dd71000' },
  },
  es: {
    '1.1': { secs: 2.95, sounds: '_pjenvenito_komAntAnte_esteessupais_', gaps: [0,0,5,5,8,5,4,6,6,10,4,10,6,6,10,7,9,6,5,3,5,3,4,40,12,10,5,8,11,5,5,7,6,10,14,16], force: '1twyvwuzxzzyuyvk3nvvxvtvyvq7oqoh4000000009yxusn9lyzzyutszn9yyxvtmmqqm90000' },
    'aviso-war_us': { secs: 1.75, sounds: '_nosanteknaratonakera_', gaps: [0,5,6,9,8,10,7,3,9,6,5,8,5,9,3,9,5,8,6,17,8,15], force: '0kzyvtvzxvyszuhpzzyuzzvuzzzzwtzzywxxyuome300' },
    '5.1': { secs: 2.83, sounds: '_atensjon_patrunaenemikaaserkAntose_', gaps: [0,4,8,5,7,6,7,8,8,9,32,5,10,5,5,8,7,8,8,5,8,6,9,5,9,9,6,8,6,5,10,5,3,6,9,10], force: '0rxmryyvuyxwtqlgd6100000czrekxxwsvwxyyzywzzwpqzyvxsuzuuetwuwqtnoonib700' },
    '5.2': { secs: 4.03, sounds: '_seneksjonesustropas_iakaknikteretSoenenenemikoparaatakar_', gaps: [0,3,9,6,4,6,4,7,4,5,4,6,7,8,9,4,5,9,7,11,8,9,11,9,6,10,8,6,11,5,5,8,5,9,5,4,5,6,5,7,5,7,5,7,5,9,5,10,6,7,4,7,7,6,8,7,10,6], force: '07rxtvwlpqyvvxrpuyrk8rvvpdhxxtrj47yzxwtoxxo70jyxrlinyrwxthjtywvxxtvwsxvxzxqoyuhgzwwxxwcixi5svqhd91000' },
    '5.3': { secs: 3.00, sounds: '_patrunaeniminata_pwentrapakokomAntAnte_', gaps: [0,1,6,10,7,5,10,8,7,9,5,7,5,8,6,10,7,10,28,7,5,9,6,4,5,7,4,11,5,12,8,13,8,10,6,5,4,5,4,3], force: '0dzxd8xxywtuyyzzyyxzzzyywtmnlne300000fnwyxywgzwxtzywryyr96xvvwxtzxsidsoe500' },
    '1.2': { secs: 5.02, sounds: '_mwevanakamara_uvetopne_a_ese_te_enenteknato_oarastekonunteto_', gaps: [0,5,6,4,5,5,7,4,7,6,8,7,7,7,6,29,3,6,13,5,13,4,7,3,8,18,13,12,10,13,3,4,11,3,8,6,8,5,5,8,5,7,12,4,13,16,15,10,7,13,9,3,11,7,8,6,5,8,4,13,4,6], force: '0pzyxuyyyzqdsyvvrnooi4000000dszwyzzzzzywrb2bzzywe10izytuqyyvqxzzyvvuxxysajxihzyxxvxzul5004zzxwyyuvyzysmixyscizwxyzyvzywsoh2000' },
    '4.3': { secs: 2.48, sounds: '_aoraentrenetosinfAnterias_', gaps: [0,5,9,14,7,15,15,9,6,7,11,7,14,7,12,9,6,6,4,9,6,4,9,7,13,7,19], force: '0mzyxzzwzyqd20ozzzl5wvzzyzzztspuxwtrtzztjzyyiozryyuslfcmmg7000' },
    'aviso-attack': { secs: 1.75, sounds: '_komAntAnte_nosatakan_', gaps: [0,2,4,6,5,8,6,3,8,6,5,12,20,6,8,6,8,6,12,8,16,9], force: '0kyvywwvwwvncxwsh5000nzvrsxvhdywnetxtutnj400' },
    '9.4': { secs: 2.60, sounds: '_viktorja_jasapenoesensjan_', gaps: [0,3,6,11,7,5,14,8,9,16,26,11,15,9,12,3,8,5,5,8,6,9,6,7,8,9,9], force: '1myypd29zuusyzywtqlia10000inszvwxvuxyxtzyxzzzsrzzzutwywtoke200000' },
  },
  fr: {
    '1.1': { secs: 2.60, sounds: '_pjEvny_komAntA_vwasivotrpei_', gaps: [0,2,6,7,12,7,8,14,5,6,14,7,5,5,4,3,34,7,6,7,12,5,5,7,9,7,7,9,10], force: '0ioszyvppwzyxo5csutsrkmmjg400000003lmwyrllhuqwrfcho8dwtojd6100000' },
    'aviso-war_us': { secs: 1.49, sounds: '_Onusateknarenaker_', gaps: [0,6,7,7,7,4,8,6,10,6,4,7,5,7,4,7,7,16,9], force: '09yzzzwsysnqyjgtzxmvxuzsktzutrlgbc5000' },
    '1.2': { secs: 5.84, sounds: '_tepnasenakamera_tupnave_a_Es_te_oknavje_ufEtniseEtwa_', gaps: [0,5,6,12,8,5,6,11,13,8,8,3,9,9,5,8,3,29,8,5,7,11,14,10,15,23,17,23,14,10,3,9,20,15,7,9,5,6,8,8,13,34,17,21,10,6,7,9,13,10,10,5,7,10], force: '0gpnzp3gvxokfouuuhcpyzzvsfnoie500000000mmvtsswyupjrxsne1000arwuqf10006nsqlhdbghtzzso9105ri8elssljjtvvn40000000fzzvf04debtupnlrsolkgkvywvqkqpig80000' },
    '4.3': { secs: 2.16, sounds: '_mEtnA_formet2fAtasE_', gaps: [0,5,6,8,8,9,15,25,13,8,6,8,14,9,12,9,8,6,10,11,11], force: '0iyyk0hzzzzvm400027dggtzpyzzyvnmoozwoifyq9rvpljhqhb100' },
    'aviso-attack': { secs: 1.73, sounds: '_komAntA_nusomatake_', gaps: [0,2,4,7,5,8,5,4,13,28,6,4,9,7,8,10,6,8,8,16], force: '0jzxyytuyvvm9001020qztpryvwlwu3mwg9twwti5000' },
    '9.4': { secs: 3.18, sounds: '_viktwar_vukOnesemEtnAnesAsjEn_', gaps: [0,5,7,11,7,8,8,17,10,54,8,9,7,5,6,9,10,9,6,8,10,6,9,7,9,9,10,13,7,5,8], force: '0aimws908syyppurmgfda93000000004qpsk9mywzyoljryyyws50dywxvruokjlunhi9gmida850000' },
  },
};
