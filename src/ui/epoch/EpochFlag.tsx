import type { ReactNode } from 'react';
import { greatWarByKey } from '../../../shared/data/greatWar.ts';

/**
 * Bandeiras da época (só na ficha do país; tropas e prédios nunca levam símbolo). As que o
 * responsável enviou (23/12) são imagens em `public/epoca/bandeiras`, na proporção de cada uma; as outras são desenho
 * próprio em 60 × 40, nas mesmas cores vivas. A Alemanha usa a tricolor imperial, sem símbolo, nas duas eras.
 */
const W = 60;
const H = 40;
const h3 = (a: string, b: string, c: string): ReactNode => (
  <>
    <path fill={a} d="M0 0h60v13.4H0z" />
    <path fill={b} d="M0 13.3h60v13.4H0z" />
    <path fill={c} d="M0 26.6h60V40H0z" />
  </>
);
const RED = '#c8142f';
const WHITE = '#fbfbf8';
const BLACK = '#0d0d0d';

const germany = h3(BLACK, WHITE, RED);
const FLAGS: Record<string, [ReactNode, ReactNode]> = {
  DEU: [germany, germany],
  JPN: [<><path fill={WHITE} d="M0 0h60v40H0z" /><circle cx="30" cy="20" r="11.6" fill={RED} /></>, <><path fill={WHITE} d="M0 0h60v40H0z" /><circle cx="30" cy="20" r="11.6" fill={RED} /></>],
  // só a da Primeira (branca e vermelha, no tom da outra); a da Segunda, com a águia, é imagem
  POL: [<><path fill={WHITE} d="M0 0h60v20H0z" /><path fill="#e44335" d="M0 20h60v20H0z" /></>, null],
};

/** Bandeiras enviadas pelo responsável: [arquivo da Primeira, da Segunda] e a proporção de cada uma. */
const PHOTO: Record<string, readonly [readonly [string, number] | null, readonly [string, number]]> = {
  ALB: [['ALB-1', 1.401], ['ALB-2', 1.51]],
  AUH: [['AUH-1', 1.644], ['AUH-2', 1.499]],
  AUS: same('AUS', 1.531),
  // só na Segunda, para quem escolher a Áustria na virada de era
  AUT: same('AUT', 1.5),
  BEL: same('BEL', 1.719),
  BGR: same('BGR', 1.646),
  // 21 estrelas, como de 1889 a 1960
  BRA: same('BRA', 1.429),
  CAN: [['CAN-1', 2], ['CAN-2', 2]],
  CHN: [['CHN-1', 1.667], ['CHN-2', 1.5]],
  ESP: [['ESP-1', 1.521], ['ESP-2', 1.499]],
  FIN: same('FIN', 1.639),
  FRA: same('FRA', 1.508),
  GBR: same('GBR', 2.016),
  GRC: same('GRC', 1.503),
  ITA: same('ITA', 1.5),
  OTT: same('OTT', 1.5),
  POL: [null, ['POL-2', 1.6]],
  PRT: same('PRT', 1.5),
  ROU: same('ROU', 1.502),
  RUS: [['RUS-1', 1.5], ['RUS-2', 1.5]],
  SRB: [['SRB-1', 1.5], ['SRB-2', 1.501]],
  THA: [['THA-1', 1.667], ['THA-2', 1.499]],
  USA: same('USA', 1.903),
};
function same(file: string, ratio: number): readonly [readonly [string, number], readonly [string, number]] {
  return [[file, ratio], [file, ratio]];
}

export function EpochFlag({ id, epoch, width = 96, className = '' }: { id: string; epoch: 1 | 2; width?: number; className?: string }) {
  const photo = PHOTO[id]?.[epoch - 1];
  const art = FLAGS[id]?.[epoch - 1];
  if (!photo && !art) return null;
  return (
    <span className={`ep-flag ${className}`} style={{ width, height: photo ? width / photo[1] : (width * H) / W }} aria-hidden>
      {photo ? (
        <img key={photo[0]} src={`/epoca/bandeiras/${photo[0]}.webp`} alt="" draggable={false} />
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="none">
          {art}
        </svg>
      )}
    </span>
  );
}

/** Desenho da bandeira de uma peça do mapa de 1939: a Hungria usa a da vaga da Áustria-Hungria; a Áustria tem a própria. */
export const flagIdOf = (key: string): string => (PHOTO[key] ? key : (greatWarByKey(2, key)?.id ?? key));

/** A bandeira do país mudou entre as duas guerras? */
export const flagChanged = (nationId: string, key: string): boolean => {
  const id = flagIdOf(key);
  return PHOTO[id]?.[1][0] !== PHOTO[nationId]?.[0]?.[0] || (!PHOTO[id] && FLAGS[id]?.[0] !== FLAGS[id]?.[1]);
};

export const flagIds = [...new Set([...Object.keys(FLAGS), ...Object.keys(PHOTO)])];
export const flagFiles = Object.values(PHOTO).flatMap((p) => p.flatMap((x) => (x ? [x[0]] : [])));
