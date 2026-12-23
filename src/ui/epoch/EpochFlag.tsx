import type { ReactNode } from 'react';

/**
 * Bandeiras da época (só na ficha do país; tropas e prédios nunca levam símbolo). Desenho próprio em 60 × 40, com os
 * brasões reduzidos ao que se lê nesse tamanho. A Alemanha usa a tricolor imperial, sem símbolo, nas duas eras.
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
const RED = '#a92a2c';
const BLUE = '#22386b';
const WHITE = '#ece4d2';
const GOLD = '#d9a840';
const BLACK = '#1d1a18';
const GREEN = '#33683f';

/** A Union Jack em 60 × 40 (ou reduzida ao cantão dos domínios). */
const union = (
  <>
    <path fill={BLUE} d="M0 0h60v40H0z" />
    <path stroke={WHITE} strokeWidth="8" d="M0 0l60 40M60 0L0 40" />
    <path stroke={RED} strokeWidth="2.7" d="M-1.2 1.4L28.8 21.4M31.2 18.6L61.2 38.6M58.8 -1.4L30 18M30 22L1.2 41.4" />
    <path stroke={WHITE} strokeWidth="13.4" d="M30 0v40M0 20h60" />
    <path stroke={RED} strokeWidth="8" d="M30 0v40M0 20h60" />
  </>
);
const canton = <svg x="0" y="0" width="30" height="20" viewBox="0 0 60 40">{union}</svg>;

/** Metade esquerda da águia albanesa; a outra é o espelho dela. */
const EAGLE = 'M0-6.4C-1.4-9.6-2.6-13-5.6-13.2L-7.4-12.4-9.6-10.8-6.4-10.4C-5-9.4-4.6-7.6-5-5.8L-8-8.4-14-11.6-12.8-8.4-16-7.2-13-4.8-15.8-2.8-12.6-1.2-14.6 1.4-11.2 1.8-12 4.8-8.4 3.8-5 2.4-5.2 5.8-10 8.2-9.6 9.6-7.4 9.3-7.8 11.4-6 11.2-3.4 7.8-4.6 13-2.4 11.8 0 15.4z';
const eagle = (y: number, k: number): ReactNode => (
  <g fill={BLACK}>
    <path transform={`translate(30.1 ${y}) scale(${k})`} d={EAGLE} />
    <path transform={`translate(29.9 ${y}) scale(${-k} ${k})`} d={EAGLE} />
  </g>
);

const germany = h3(BLACK, WHITE, RED);
const crescent = (cx: number, r: number, bite: number, sx: number, sr: number): ReactNode => (
  <>
    <path fill={RED} d="M0 0h60v40H0z" />
    <circle cx={cx} cy="20" r={r} fill={WHITE} />
    <circle cx={cx + bite} cy="20" r={r * 0.8} fill={RED} />
    <path fill={WHITE} d={star(sx, 20, sr, 5, 0.4, 180)} />
  </>
);

const brazil = (
  <>
    <path fill="#2f6b3c" d="M0 0h60v40H0z" />
    <path fill={GOLD} d="M30 4.6 54.6 20 30 35.4 5.4 20z" />
    <circle cx="30" cy="20" r="9.6" fill={BLUE} />
    <path d="M20.6 18.4a20 20 0 0 1 18.6 5.2" stroke={WHITE} strokeWidth="1.9" fill="none" />
    <path fill={WHITE} d={[[33, 14.8], [25.4, 24.6], [28.6, 26.2], [31.4, 23.6], [31.4, 27.4], [34.6, 25.6], [35.6, 22.6], [23.4, 22.4], [29.4, 23]].map(([x, y]) => star(x!, y!, 0.75)).join('')} />
  </>
);
const siam1917 = (
  <>
    <path fill={RED} d="M0 0h60v40H0z" />
    <path fill={WHITE} d="M0 6.7h60v26.6H0z" />
    <path fill={BLUE} d="M0 13.3h60v13.4H0z" />
  </>
);
/** 48 estrelas em seis fileiras alinhadas (1912–1959). */
const usa = (
  <>
    <path fill={WHITE} d="M0 0h60v40H0z" />
    <path stroke={RED} strokeWidth="3.08" d={Array.from({ length: 7 }, (_, i) => `M0 ${(1.54 + i * 6.154).toFixed(2)}h60`).join('')} />
    <path fill={BLUE} d="M0 0h25v21.5H0z" />
    <path fill={WHITE} d={Array.from({ length: 48 }, (_, i) => star(2.2 + (i % 8) * 2.94, 2.3 + Math.floor(i / 8) * 3.4, 1.05)).join('')} />
  </>
);
const shieldAt = (x: number, y: number, k: number, fill: string, inner: ReactNode): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-5-6h10v6.5C5 4.5 2.5 6.6 0 8c-2.5-1.4-5-3.5-5-7.5z" fill={fill} stroke={GOLD} strokeWidth=".7" />
    {inner}
  </g>
);

const FLAGS: Record<string, [ReactNode, ReactNode]> = {
  DEU: [germany, germany],
  // só na Segunda, para quem escolher a Áustria na virada de era
  AUT: [h3(RED, WHITE, RED), h3(RED, WHITE, RED)],
  AUH: [
    // bandeira civil comum (1869–1918): Áustria e Hungria lado a lado, cada uma com o seu escudo
    <>
      <path fill={RED} d="M0 0h60v13.4H0zM0 26.6h30V40H0z" />
      <path fill={WHITE} d="M0 13.3h60v13.4H0z" />
      <path fill={GREEN} d="M30 26.6h30V40H30z" />
      {shieldAt(19, 19.4, 1, RED, <path fill={WHITE} d="M-4.7-1.6h9.4v3H-4.7z" />)}
      {shieldAt(41, 19.4, 1, RED, <path stroke={WHITE} strokeWidth="1.1" d="M-4.6-3.6H0M-4.6-1H0M-4.4 1.7H0M2.5-4v8M.9-2.2h3.2M.6.2h3.8" />)}
    </>,
    h3(RED, WHITE, GREEN),
  ],
  OTT: [crescent(24.5, 10.4, 3.4, 39.4, 5.2), crescent(21.5, 9.6, 2.6, 34.2, 4.6)],
  BGR: [h3(WHITE, GREEN, RED), h3(WHITE, GREEN, RED)],
  GBR: [union, union],
  FRA: [v3(BLUE, WHITE, RED), v3(BLUE, WHITE, RED)],
  RUS: [
    h3(WHITE, BLUE, RED),
    <>
      <path fill="#a3211f" d="M0 0h60v40H0z" />
      <g stroke={GOLD} fill="none" strokeLinecap="round">
        <path strokeWidth="1.7" d="M13.6 8.2a5.6 5.6 0 1 1-6.6 8.2" />
        <path strokeWidth="1.5" d="M9 10.2l8.4 8.4" />
        <path strokeWidth="2.6" strokeLinecap="butt" d="M7.6 11.8l3.4-3.4" />
      </g>
      <path fill="none" stroke={GOLD} strokeWidth=".7" d={star(11.6, 4.2, 2)} />
    </>,
  ],
  ITA: [
    <>
      {v3(GREEN, WHITE, RED)}
      {shieldAt(30, 19.6, 1.25, BLUE, <><path fill={RED} d="M-4.2-5.2h8.4v5.6C4.2 3.8 2 5.6 0 6.8c-2-1.2-4.2-3-4.2-6.4z" /><path stroke={WHITE} strokeWidth="2" d="M0-5.2V6.6M-4.2-.4h8.4" /></>)}
    </>,
    <>
      {v3(GREEN, WHITE, RED)}
      {shieldAt(30, 19.6, 1.25, BLUE, <><path fill={RED} d="M-4.2-5.2h8.4v5.6C4.2 3.8 2 5.6 0 6.8c-2-1.2-4.2-3-4.2-6.4z" /><path stroke={WHITE} strokeWidth="2" d="M0-5.2V6.6M-4.2-.4h8.4" /></>)}
    </>,
  ],
  USA: [usa, usa],
  JPN: [<><path fill={WHITE} d="M0 0h60v40H0z" /><circle cx="30" cy="20" r="11.6" fill={RED} /></>, <><path fill={WHITE} d="M0 0h60v40H0z" /><circle cx="30" cy="20" r="11.6" fill={RED} /></>],
  SRB: [h3(RED, BLUE, WHITE), h3(BLUE, WHITE, RED)],
  BEL: [v3(BLACK, GOLD, RED), v3(BLACK, GOLD, RED)],
  ROU: [v3(BLUE, GOLD, RED), v3(BLUE, GOLD, RED)],
  GRC: [<><path fill="#2f5c94" d="M0 0h60v40H0z" /><path stroke={WHITE} strokeWidth="8" d="M30 0v40M0 20h60" /></>, <><path fill="#2f5c94" d="M0 0h60v40H0z" /><path stroke={WHITE} strokeWidth="8" d="M30 0v40M0 20h60" /></>],
  PRT: [
    <Portugal key="a" />,
    <Portugal key="b" />,
  ],
  BRA: [brazil, brazil],
  CAN: [
    <><path fill={RED} d="M0 0h60v40H0z" />{canton}{shieldAt(45, 20, 1.15, WHITE, <><path fill={RED} d="M-4.6-5.6H0V-.6h-4.6z" /><path fill={GOLD} d="M0-5.6h4.6v5H0z" /><path fill={GREEN} d="M-3-.0h6v3.8L0 6.4-3 3.8z" /></>)}</>,
    <><path fill={RED} d="M0 0h60v40H0z" />{canton}{shieldAt(45, 20, 1.15, WHITE, <><path fill={RED} d="M-4.6-5.6H0V-.6h-4.6z" /><path fill={BLUE} d="M0-5.6h4.6v5H0z" /><path fill={GREEN} d="M-2-.0h4v3.8L0 6-2 3.8z" /></>)}</>,
  ],
  AUS: [<Australia key="a" />, <Australia key="b" />],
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
  // a águia de duas cabeças; em 1939 é a do reino, sem os fasces que a ocupação italiana pôs
  ALB: [<><path fill={RED} d="M0 0h60v40H0z" />{eagle(22, 0.95)}<path fill={WHITE} d={star(30, 4.6, 2.6)} /></>, <><path fill={RED} d="M0 0h60v40H0z" />{eagle(19.4, 1.08)}</>],
  THA: [siam1917, siam1917],
  POL: [<><path fill={WHITE} d="M0 0h60v20H0z" /><path fill={RED} d="M0 20h60v20H0z" /></>, <><path fill={WHITE} d="M0 0h60v20H0z" /><path fill={RED} d="M0 20h60v20H0z" /></>],
  FIN: [<><path fill={WHITE} d="M0 0h60v40H0z" /><path stroke="#2b4d86" strokeWidth="9.6" d="M21.6 0v40M0 20h60" /></>, <><path fill={WHITE} d="M0 0h60v40H0z" /><path stroke="#2b4d86" strokeWidth="9.6" d="M21.6 0v40M0 20h60" /></>],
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

function Australia() {
  return (
    <>
      <path fill={BLUE} d="M0 0h60v40H0z" />
      {canton}
      <path fill={WHITE} d={[star(15, 30, 5.2, 7, 0.45), star(45, 33.4, 2.6, 7, 0.45), star(37.6, 18.6, 2.6, 7, 0.45), star(45, 6.8, 2.6, 7, 0.45), star(51.8, 15, 2.6, 7, 0.45), star(47.8, 22.2, 1.4)].join('')} />
    </>
  );
}

export function EpochFlag({ id, epoch, width = 96, className = '' }: { id: string; epoch: 1 | 2; width?: number; className?: string }) {
  const art = FLAGS[id]?.[epoch - 1];
  if (!art) return null;
  return (
    <span className={`ep-flag ${className}`} style={{ width, height: (width * H) / W }} aria-hidden>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="none">
        {art}
      </svg>
    </span>
  );
}

export const flagIds = Object.keys(FLAGS);
