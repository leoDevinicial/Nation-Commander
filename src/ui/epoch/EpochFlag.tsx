import type { ReactNode } from 'react';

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
const v3 = (a: string, b: string, c: string): ReactNode => (
  <>
    <path fill={a} d="M0 0h20.1v40H0z" />
    <path fill={b} d="M20 0h20.1v40H20z" />
    <path fill={c} d="M40 0h20v40H40z" />
  </>
);
const star = (cx: number, cy: number, r: number, points = 5, inner = 0.4, rot = -90): string => {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = ((rot + (i * 180) / points) * Math.PI) / 180;
    const k = i % 2 ? r * inner : r;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * k).toFixed(2)} ${(cy + Math.sin(a) * k).toFixed(2)}`;
  }
  return `${d}z`;
};
const RED = '#c8142f';
const BLUE = '#0b2a78';
const WHITE = '#fbfbf8';
const GOLD = '#fccb1a';
const BLACK = '#0d0d0d';
const GREEN = '#00854a';

const germany = h3(BLACK, WHITE, RED);
const shieldAt = (x: number, y: number, k: number, fill: string, inner: ReactNode): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-5-6h10v6.5C5 4.5 2.5 6.6 0 8c-2.5-1.4-5-3.5-5-7.5z" fill={fill} stroke={GOLD} strokeWidth=".7" />
    {inner}
  </g>
);

const FLAGS: Record<string, [ReactNode, ReactNode]> = {
  DEU: [germany, germany],
  BGR: [h3(WHITE, GREEN, RED), h3(WHITE, GREEN, RED)],
  JPN: [<><path fill={WHITE} d="M0 0h60v40H0z" /><circle cx="30" cy="20" r="11.6" fill={RED} /></>, <><path fill={WHITE} d="M0 0h60v40H0z" /><circle cx="30" cy="20" r="11.6" fill={RED} /></>],
  SRB: [h3(RED, BLUE, WHITE), h3(BLUE, WHITE, RED)],
  ROU: [v3(BLUE, GOLD, RED), v3(BLUE, GOLD, RED)],
  PRT: [
    <Portugal key="a" />,
    <Portugal key="b" />,
  ],
  CHN: [
    // cinco faixas (1912–1928)
    <>{[RED, GOLD, BLUE, WHITE, BLACK].map((c, i) => <path key={c} fill={c} d={`M0 ${i * 8}h60v8.1H0z`} />)}</>,
    // céu azul, sol branco e terra vermelha (desde 1928)
    <>
      <path fill={RED} d="M0 0h60v40H0z" />
      <path fill={BLUE} d="M0 0h30v20H0z" />
      <path fill={WHITE} d={star(15, 10, 7.4, 12, 0.62)} />
      <circle cx="15" cy="10" r="4.4" fill={BLUE} />
      <circle cx="15" cy="10" r="3.7" fill={WHITE} />
    </>,
  ],
  POL: [<><path fill={WHITE} d="M0 0h60v20H0z" /><path fill={RED} d="M0 20h60v20H0z" /></>, <><path fill={WHITE} d="M0 0h60v20H0z" /><path fill={RED} d="M0 20h60v20H0z" /></>],
  FIN: [<><path fill={WHITE} d="M0 0h60v40H0z" /><path stroke="#0f3c86" strokeWidth="9.6" d="M21.6 0v40M0 20h60" /></>, <><path fill={WHITE} d="M0 0h60v40H0z" /><path stroke="#0f3c86" strokeWidth="9.6" d="M21.6 0v40M0 20h60" /></>],
};

function Portugal() {
  return (
    <>
      <path fill={GREEN} d="M0 0h24.1v40H0z" />
      <path fill={RED} d="M24 0h36v40H24z" />
      <circle cx="24" cy="20" r="9.2" fill="none" stroke={GOLD} strokeWidth="1.8" />
      <path d="M14.8 20h18.4M24 10.8v18.4" stroke={GOLD} strokeWidth="1" />
      {shieldAt(24, 19.2, 1.05, RED, <><path fill={WHITE} d="M-3.2-4h6.4v4.6C3.2 3.4 1.6 4.8 0 5.8c-1.6-1-3.2-2.4-3.2-5.2z" /><path fill={BLUE} d="M-.8-3h1.6v1.8H-.8zM-.8-.3h1.6v1.8H-.8zM-.8 2.4h1.6v1.8H-.8zM-2.7-.3h1.5v1.8h-1.5zM1.2-.3h1.5v1.8H1.2z" /></>)}
    </>
  );
}

/** Bandeiras enviadas pelo responsável: [arquivo da Primeira, da Segunda] e a proporção de cada uma. */
const PHOTO: Record<string, readonly [readonly [string, number], readonly [string, number]]> = {
  ALB: [['ALB-1', 1.401], ['ALB-2', 1.51]],
  AUH: [['AUH-1', 1.644], ['AUH-2', 1.499]],
  AUS: same('AUS', 1.531),
  // só na Segunda, para quem escolher a Áustria na virada de era
  AUT: same('AUT', 1.5),
  BEL: same('BEL', 1.719),
  BRA: same('BRA', 1.429),
  CAN: [['CAN-1', 2], ['CAN-2', 2]],
  FRA: same('FRA', 1.508),
  GBR: same('GBR', 2),
  GRC: same('GRC', 1.503),
  ITA: same('ITA', 1.5),
  OTT: same('OTT', 1.5),
  RUS: [['RUS-1', 1.5], ['RUS-2', 1.5]],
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

export const flagIds = [...Object.keys(FLAGS), ...Object.keys(PHOTO)];
export const flagFiles = Object.values(PHOTO).flatMap((p) => p.map((x) => x[0]));
