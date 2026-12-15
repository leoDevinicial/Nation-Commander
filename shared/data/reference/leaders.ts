/**
 * Chefes de Estado e de governo na data de referência do cenário (2026-01-01).
 * Registro editorial verificado manualmente contra fontes oficiais de cada governo; deve ser
 * revisado sempre que a data de referência mudar. Não descreve orientação política nem
 * atribui características aos líderes — apenas cargo e nome.
 */
export interface LeaderRecord {
  headOfState: { title: string; name: string };
  headOfGovernment: { title: string; name: string } | null; // null quando acumulado pelo chefe de Estado
  system: string;
}

export const LEADERS_REFERENCE_DATE = '2026-01-01';

export const LEADERS: Record<string, LeaderRecord> = {
  BRA: { system: 'República presidencialista', headOfState: { title: 'Presidente', name: 'Luiz Inácio Lula da Silva' }, headOfGovernment: null },
  ARG: { system: 'República presidencialista', headOfState: { title: 'Presidente', name: 'Javier Milei' }, headOfGovernment: null },
  USA: { system: 'República presidencialista federal', headOfState: { title: 'Presidente', name: 'Donald Trump' }, headOfGovernment: null },
  MEX: { system: 'República presidencialista federal', headOfState: { title: 'Presidenta', name: 'Claudia Sheinbaum' }, headOfGovernment: null },
  DEU: {
    system: 'República parlamentarista federal',
    headOfState: { title: 'Presidente federal', name: 'Frank-Walter Steinmeier' },
    headOfGovernment: { title: 'Chanceler', name: 'Friedrich Merz' },
  },
  FRA: {
    system: 'República semipresidencialista',
    headOfState: { title: 'Presidente', name: 'Emmanuel Macron' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Sébastien Lecornu' },
  },
  IND: {
    system: 'República parlamentarista federal',
    headOfState: { title: 'Presidenta', name: 'Droupadi Murmu' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Narendra Modi' },
  },
  JPN: {
    system: 'Monarquia constitucional parlamentarista',
    headOfState: { title: 'Imperador', name: 'Naruhito' },
    headOfGovernment: { title: 'Primeira-ministra', name: 'Sanae Takaichi' },
  },
  ZAF: { system: 'República parlamentarista (presidente eleito pelo parlamento)', headOfState: { title: 'Presidente', name: 'Cyril Ramaphosa' }, headOfGovernment: null },
  AUS: {
    system: 'Monarquia constitucional parlamentarista federal',
    headOfState: { title: 'Rei', name: 'Charles III' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Anthony Albanese' },
  },
  GBR: {
    system: 'Monarquia constitucional parlamentarista',
    headOfState: { title: 'Rei', name: 'Charles III' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Keir Starmer' },
  },
  CHN: {
    system: 'República socialista de partido único',
    headOfState: { title: 'Presidente', name: 'Xi Jinping' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Li Qiang' },
  },
  ITA: {
    system: 'República parlamentarista',
    headOfState: { title: 'Presidente', name: 'Sergio Mattarella' },
    headOfGovernment: { title: 'Presidenta do Conselho de Ministros', name: 'Giorgia Meloni' },
  },
  CAN: {
    system: 'Monarquia constitucional parlamentarista federal',
    headOfState: { title: 'Rei', name: 'Charles III' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Mark Carney' },
  },
  SAU: {
    system: 'Monarquia absoluta',
    headOfState: { title: 'Rei', name: 'Salman bin Abdulaziz Al Saud' },
    headOfGovernment: { title: 'Príncipe herdeiro e primeiro-ministro', name: 'Mohammed bin Salman' },
  },
  ESP: {
    system: 'Monarquia constitucional parlamentarista',
    headOfState: { title: 'Rei', name: 'Felipe VI' },
    headOfGovernment: { title: 'Presidente do Governo', name: 'Pedro Sánchez' },
  },
  EGY: {
    system: 'República semipresidencialista',
    headOfState: { title: 'Presidente', name: 'Abdel Fattah el-Sisi' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Mostafa Madbouly' },
  },
  RUS: {
    system: 'República semipresidencialista federal',
    headOfState: { title: 'Presidente', name: 'Vladimir Putin' },
    headOfGovernment: { title: 'Presidente do Governo (primeiro-ministro)', name: 'Mikhail Mishustin' },
  },
  TUR: { system: 'República presidencialista', headOfState: { title: 'Presidente', name: 'Recep Tayyip Erdoğan' }, headOfGovernment: null },
  KOR: { system: 'República presidencialista', headOfState: { title: 'Presidente', name: 'Lee Jae-myung' }, headOfGovernment: null },
  PRK: {
    system: 'Estado socialista de partido único',
    headOfState: { title: 'Presidente dos Assuntos de Estado', name: 'Kim Jong Un' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Pak Thae-song' },
  },
  KGZ: {
    system: 'República presidencialista',
    headOfState: { title: 'Presidente', name: 'Sadyr Japarov' },
    headOfGovernment: { title: 'Presidente do Gabinete de Ministros', name: 'Adylbek Kasymaliev' },
  },
  TJK: {
    system: 'República presidencialista',
    headOfState: { title: 'Presidente', name: 'Emomali Rahmon' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Kokhir Rasulzoda' },
  },
  LBY: {
    system: 'Governo de transição (país dividido; governo reconhecido pela ONU)',
    headOfState: { title: 'Presidente do Conselho Presidencial', name: 'Mohamed al-Menfi' },
    headOfGovernment: { title: 'Primeiro-ministro (Governo de Unidade Nacional)', name: 'Abdul Hamid Dbeibah' },
  },
  BRN: { system: 'Monarquia absoluta (sultanato)', headOfState: { title: 'Sultão', name: 'Hassanal Bolkiah' }, headOfGovernment: null },
  BHR: {
    system: 'Monarquia constitucional',
    headOfState: { title: 'Rei', name: 'Hamad bin Isa Al Khalifa' },
    headOfGovernment: { title: 'Príncipe herdeiro e primeiro-ministro', name: 'Salman bin Hamad Al Khalifa' },
  },
  OMN: { system: 'Monarquia absoluta (sultanato)', headOfState: { title: 'Sultão', name: 'Haitham bin Tariq' }, headOfGovernment: null },
  AZE: {
    system: 'República presidencialista',
    headOfState: { title: 'Presidente', name: 'Ilham Aliyev' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Ali Asadov' },
  },
  TKM: { system: 'República presidencialista', headOfState: { title: 'Presidente', name: 'Serdar Berdimuhamedov' }, headOfGovernment: null },
  KWT: {
    system: 'Monarquia hereditária (emirado)',
    headOfState: { title: 'Emir', name: 'Mishal Al-Ahmad Al-Jaber Al-Sabah' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Ahmad Abdullah Al-Ahmad Al-Sabah' },
  },
  YEM: {
    system: 'Governo de transição (país dividido; governo reconhecido pela ONU)',
    headOfState: { title: 'Presidente do Conselho de Liderança Presidencial', name: 'Rashad al-Alimi' },
    headOfGovernment: { title: 'Primeiro-ministro', name: 'Salem bin Breik' },
  },
  SYR: { system: 'República presidencialista (governo de transição)', headOfState: { title: 'Presidente', name: 'Ahmed al-Sharaa' }, headOfGovernment: null },
  IRQ: {
    system: 'República parlamentarista federal',
    headOfState: { title: 'Presidente', name: 'Abdul Latif Rashid' },
    headOfGovernment: { title: 'Primeiro-ministro (interino após as eleições de novembro de 2025)', name: 'Mohammed Shia al-Sudani' },
  },
};
