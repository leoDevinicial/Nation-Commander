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
    'abertura-ordens': { secs: 1.52, sounds: '_awartAntuOrtAjs_', gaps: [0,3,9,8,9,6,5,11,6,3,11,10,7,5,7,8,19], force: '7xumvzuupnzzzyxzyzyxqqjomhchjha1000000' },
  },
  en: {
    'abertura-bemvindo': { secs: 3.14, sounds: '_wenkom_komAntr_TisisjorkOntri_', gaps: [0,3,6,8,7,5,10,9,3,8,15,8,11,8,8,4,36,7,19,12,14,5,12,12,7,6,10,8,7,8,10], force: '7zzxvoovsqokdmtttuusrxurg844425022258hoxysmtrrmnvspqstyzzvnmoqqjfokqkkeb3000000' },
    'abertura-guerra': { secs: 1.78, sounds: '_workaspinteknertOnAs_', gaps: [0,0,6,11,6,3,9,4,7,16,9,6,11,4,5,8,6,3,6,5,8,18], force: 'vzzzzyyztf4wyvvvbtoxzzzzwzzutrmkpsrpl60000000' },
    'abertura-patrulha': { secs: 2.73, sounds: '_atenSon_enemipatronaprowtSin_', gaps: [0,3,7,6,11,8,8,6,8,50,6,5,5,5,8,5,9,6,7,14,8,6,6,6,10,7,4,4,8,7], force: '6vkoxzvrmomojfb500000000009wtxuvuqhwxronzzxturrpfqxyvpnnpknf971000000' },
    'abertura-atacar': { secs: 3.12, sounds: '_senektjortrups_AntrajtknikTienemituatak_', gaps: [0,3,10,5,4,8,5,5,4,7,6,6,7,11,9,11,6,9,7,5,5,9,4,5,6,5,8,5,4,10,10,5,5,5,5,7,7,7,8,13,8], force: '2hptxyumjmuzunopszvskblpnidsqponszzulfopyoibtxzwtustsrbnlwtjeqrrtlgc4fa3000000' },
    'abertura-eliminada': { secs: 2.86, sounds: '_patronenimineitet_kutworkkomAntr_', gaps: [0,0,5,10,7,7,15,8,9,6,7,5,5,5,6,6,8,9,7,41,5,5,5,7,10,6,6,5,6,6,8,6,5,7], force: '6vptqozzzxvsqtxyvxtsrnpnhajjmhc71112201220jvptvzztpgiiooppmhfold90000000' },
    'abertura-camera': { secs: 5.20, sounds: '_muvTakamera_taponju_ej_Es_ti_OnTakiport_ortrakwiTwOnfinkr_', gaps: [0,3,6,8,6,4,6,7,13,7,3,6,9,46,5,7,4,6,7,8,3,3,15,8,3,15,10,7,6,17,3,5,5,4,6,10,13,6,17,9,9,17,15,8,8,6,13,8,7,6,4,7,10,8,8,9,8,7,9], force: '7zzwullykptyxppmqpjea21230120312vxnstvvspouyywsltwqnsp63kxurtsrtnmpcgkqyyplyxyyvpiba3210wzwuslbjwytuogftwsuuuvqpjbdxusrjqlh92000000' },
    'abertura-reforcos': { secs: 1.95, sounds: '_nawtrejntuinfAntri_', gaps: [0,3,7,11,6,6,7,11,7,10,11,9,20,11,8,6,7,8,9,10], force: '6wzzxwnlorzyvtsraasruzyyvmsvsmdhpnhokomlfb1000000' },
    'abertura-ataque': { secs: 1.96, sounds: '_komAntr_wirAntratak_', gaps: [0,0,5,7,6,14,9,7,8,10,8,9,8,9,7,3,6,10,11,17,12], force: 'hwxzzyxxtwrjle208qxzvtltxsttxzwfmmszyui6fd1000000' },
    'abertura-vitoria': { secs: 2.89, sounds: '_viktori_junawnowTiesenSans_', gaps: [0,3,9,14,8,7,12,8,14,39,11,8,6,12,6,6,9,5,4,8,7,9,10,7,7,9,10,14], force: '4qurxynljuxzzzwtokf840000000cuwvvwzzyxwuyzzxtszzutsvxplhknnlkefge50000000' },
    'abertura-pronto': { secs: 3.03, sounds: '_junitretiforakSn_awejtinOrters_', gaps: [0,3,8,8,6,9,7,8,10,3,10,7,10,5,11,5,10,12,41,8,5,12,7,3,10,10,18,10,10,3,6,19], force: '3ozzzzywfemsxxyvzulozzzxvtknpmsmid300000000pyuwyzyxzzytrzxzwstrofdih80000000' },
    'abertura-ordens': { secs: 1.34, sounds: '_awejtinOrters_', gaps: [0,3,8,5,10,6,3,11,7,11,6,4,10,7,17], force: '7yxuzzyyyzyyqwyyztvtrjdgjf30000000' },
  },
  es: {
    'abertura-bemvindo': { secs: 3.07, sounds: '_pjenvenito_komAntAnte_esteessupais_', gaps: [0,0,4,6,7,5,4,7,6,10,4,10,3,5,13,7,9,7,5,3,5,3,5,38,13,10,4,9,11,4,5,9,5,10,14,16], force: '6wyywxwzyzzywzwmduxyxxuxzxqestqi820000000gyxvuobryzzzvuvypkzzyxuprttob2000000' },
    'abertura-guerra': { secs: 1.71, sounds: '_nosanteknaratonakera_', gaps: [0,0,7,7,8,9,7,3,8,5,5,6,5,9,4,13,7,9,6,10,7,7], force: 'svtppwzuwuxvipzxpwzuqzwztkzztsvvrnla0000000' },
    'abertura-patrulha': { secs: 3.03, sounds: '_atensjon_patrunaenemikaaserkAntose_', gaps: [0,3,9,4,8,6,5,9,10,9,30,5,10,5,5,8,7,8,8,5,8,6,10,4,9,9,6,8,6,5,9,6,3,6,9,11], force: '6ywoywywwzxwvqpie7300000nyshvywxuzwyzzzxyzzvqvzxxxuxzvtkyvwxsupsrokd91000000' },
    'abertura-atacar': { secs: 4.14, sounds: '_seneksjonesustropas_iakaknikteretSoenenenemikoparaatakar_', gaps: [0,1,9,6,4,7,3,7,4,5,4,6,7,8,7,5,5,10,6,12,12,4,12,9,5,11,8,6,11,5,5,8,5,9,5,4,5,7,5,6,5,7,5,7,5,9,4,11,5,8,4,7,8,5,8,6,12,8], force: '3qxwwzsquxxyyxsuzvrhlxywneyzxuqg7vzzyytwzwjdezyxqnnyxvzyqkuzyyzzwwzwxyyzywrxyskyzwzzyqhzthnyvpkf81000000' },
    'abertura-eliminada': { secs: 3.16, sounds: '_patrunaeniminata_pwentrapakokomAntAnte_', gaps: [0,0,4,11,6,6,9,7,8,9,5,8,6,9,6,11,6,10,25,7,6,10,6,3,5,7,4,12,3,12,6,6,5,7,5,3,8,6,5,12], force: '6zynhvxyyuuyyzzyzyyzzyyxuqqopkc30000dowyxyzlwxyuyzxtyztldwwwvxuyyuofvrkc4000000' },
    'abertura-camera': { secs: 5.14, sounds: '_mwevanakamara_uvetopne_a_ese_te_enenteknato_oarastekonunteto_', gaps: [0,3,6,4,6,4,7,4,8,5,9,6,7,7,7,28,4,6,14,5,14,4,8,3,4,19,12,12,10,13,3,4,12,3,7,6,8,6,4,8,6,7,12,4,14,15,14,10,7,14,8,3,12,7,10,9,8,7,3,11,4,4], force: '7zyyyxzyzxnkzwxvsorpg5000002pyyxzzzzyzyxod9tzyzsid5yzwuvtzyuuzzzwwwwzzxpfyuhuzyxyxzyrib51kzywxzvvyzzxsjuwyodwxxzyzxyyywtpf6000000' },
    'abertura-reforcos': { secs: 2.62, sounds: '_aoraentrenetosinfAnterias_', gaps: [0,4,9,13,7,15,16,10,5,7,11,7,14,6,13,8,7,7,3,9,7,3,9,7,14,6,20], force: '3xzwyywzywre95yzzxnkxwyxzzzwurrywvttwzzoszyvlxwuzwuslfipnf50000000' },
    'abertura-ataque': { secs: 1.81, sounds: '_komAntAnte_nosatakan_', gaps: [0,0,4,6,5,7,6,4,10,8,5,9,15,7,8,6,6,5,9,6,11,9], force: '6wsqwoozxskmytnj65d6xxyqrwojzxjpztkhd950000000' },
    'abertura-vitoria': { secs: 2.64, sounds: '_viktorja_jasapenoesensjan_', gaps: [0,3,6,11,6,5,15,8,10,16,25,11,14,10,11,3,9,5,4,8,7,8,6,7,8,11,9], force: '4rzxohajyvwuzzywusnkb30000pqvyvyxwvzxyvzyzzzxsuzyyvtyxwurof4000000' },
    'abertura-pronto': { secs: 3.79, sounds: '_unitatnistaparaenkOpate_asusOrteneskomAntAnte_', gaps: [0,3,7,6,9,4,12,6,8,12,7,5,9,6,6,4,6,7,5,4,10,6,12,7,9,41,9,8,5,8,10,5,4,7,5,8,9,6,5,5,6,5,3,7,6,5,9], force: '6xwxxvxzyxqtyzzzypmjxxmlyuywwtfqysuuwuibllf7000000004vunoxsoxzzvsyuvsnmm76vvvtuvwsmcpog90000000' },
    'abertura-ordens': { secs: 1.48, sounds: '_esperAntoOrtenes_', gaps: [0,4,7,6,7,7,5,8,5,3,9,11,6,4,9,6,8,16], force: '2xuoc3wxwxyzzzzzzzutturnkfilia1000000' },
  },
  fr: {
    'abertura-bemvindo': { secs: 2.66, sounds: '_pjEvny_komAntA_vwasivotrpei_', gaps: [0,0,6,8,11,7,9,15,3,6,15,7,6,6,3,3,33,7,7,7,11,5,5,8,8,7,7,12,11], force: '4rtwyyvrrzyyvpekwwuutmspnj51000000bpszxqonowsypmgrmenxupmg830000000' },
    'abertura-guerra': { secs: 2.08, sounds: '_Onusateknarenaker_', gaps: [0,2,7,6,5,6,8,6,8,7,4,11,7,10,6,14,6,8,7], force: 'dywxxvvzogxukuzztxxwytkzyyxslkki5000000000009g000000' },
    'abertura-camera': { secs: 5.97, sounds: '_tepnasenakamera_tupnave_a_Es_te_oknavje_ufEtniseEtwa_', gaps: [0,0,5,16,7,6,7,10,13,7,3,3,11,7,8,9,6,29,8,5,6,11,14,11,17,18,20,19,17,10,3,9,22,12,8,9,5,7,7,10,14,31,20,18,13,4,7,9,12,11,11,6,10,7], force: '3usuxnjrywnohzvxtilyzzyvqltqlf60000000cstyvuxzytqpyvurg6023mwvtqf6100hwvsokfimpzzwuoe65kuemgvvtpnsxxumd4000000wzytkdfjijztrrtxwppnexyyxwosupmh92000000' },
    'abertura-reforcos': { secs: 2.31, sounds: '_mEtnA_formet2fAtasE_', gaps: [0,3,7,8,7,10,17,21,13,10,6,8,16,6,12,9,8,6,10,11,12], force: '4zyvkewzzzytke8109eilnzxvzzzxtptqxztoksxnnxvpphvpka4000000' },
    'abertura-ataque': { secs: 2.32, sounds: '_komAntA_nusomatake_', gaps: [0,0,5,16,5,10,6,5,3,3,7,6,10,6,6,11,7,8,8,21], force: 'hysrzsrzvxnhcbrxvopypnqwvcsyjixxyqid10000000000000bk100000' },
    'abertura-vitoria': { secs: 3.29, sounds: '_viktwar_vukOnesemEtnAnesAsjEn_', gaps: [0,3,7,11,7,8,9,21,13,42,5,4,3,8,9,19,10,10,6,10,8,8,8,6,8,9,11,12,7,9,10], force: '3lquzpk7myzxruwuomlige700000000jtvummuyyzxppmzzzxxrhftzxyxuxpqlxwqomcurnjhf70000000' },
    'abertura-pronto': { secs: 2.56, sounds: '_trupAposisjO_avosOrtrkomAntA_', gaps: [0,0,7,7,7,6,10,7,9,6,6,11,5,9,36,7,4,9,6,12,5,5,7,7,8,6,10,6,5,3], force: 'cmwztjozxjfvzutwuutvumd61000000gzkvztqzyuqhlkc7uvrxuowngb4000000' },
    'abertura-ordens': { secs: 1.17, sounds: '_AnatAttOrtr_', gaps: [0,2,8,5,7,8,12,5,4,12,8,8,8], force: 'gzwuzogvztunpzyrmfjgie1000000' },
  },
};
