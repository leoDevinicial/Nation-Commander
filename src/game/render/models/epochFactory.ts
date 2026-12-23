import type { BuildingModel } from './buildingModels.ts';
import { layers, type PartBuilder } from './kit.ts';

/**
 * Fábrica de veículos da Grande Guerra (23/12, pela imagem de exemplo do responsável, `docs/ARQUITETURA_EPOCA.md`): o mesmo
 * modelo para todos os países, só a cor da nação muda. 1914: tijolo, janela em arco, chaminé quadrada. 1939: a mesma
 * fábrica ampliada em concreto, um pouco maior dentro do mesmo terreno, com chaminé redonda e vidro no telhado.
 * O portão, a fachada (z) e a laje têm as medidas de `FACTORY_BAY`: é por ali que o veículo novo sai.
 */
export interface FactoryBay {
  doorX: number;
  doorW: number;
  doorH: number;
  front: number;
}

type V3 = [number, number, number];
type P2 = [number, number];

interface Look {
  /** Bloco principal: lados, fundo, altura da parede e do telhado. */
  x0: number;
  x1: number;
  z0: number;
  top: number;
  rise: number;
  /** Puxado da direita: largura, fundo, frente e altura junto da parede. */
  annex: { w: number; z0: number; z1: number; h: number };
  chimneyTop: number;
  wall: string;
  wallDark: string;
  pier: string;
  plinth: string;
  sill: string;
  roof: string;
  seam: string;
  gate: string;
}

const LOOK: Record<1 | 2, Look> = {
  1: {
    x0: -2.72,
    x1: 1.72,
    z0: -2.55,
    top: 3.08,
    rise: 0.58,
    annex: { w: 0.98, z0: -1.7, z1: 0.75, h: 1.75 },
    chimneyTop: 5.7,
    wall: '#a4613f',
    wallDark: '#864a33',
    pier: '#94573b',
    plinth: '#857c6d',
    sill: '#b3a184',
    roof: '#716d66',
    seam: '#504d49',
    gate: '#a3946f',
  },
  2: {
    x0: -2.82,
    x1: 1.98,
    z0: -2.82,
    top: 3.3,
    rise: 0.7,
    annex: { w: 0.88, z0: -2.1, z1: 0.8, h: 1.95 },
    chimneyTop: 5.35,
    wall: '#a99c82',
    wallDark: '#80786a',
    pier: '#b9ac90',
    plinth: '#756e62',
    sill: '#8b8170',
    roof: '#696b6b',
    seam: '#4a4c4e',
    gate: '#9c8250',
  },
};
const FLOOR = 0.165;
const FRAME = '#33322f';
const IRON = '#3a3937';
const WOOD = '#8a6b47';
const WOOD_DARK = '#5f4932';

export function crate(b: PartBuilder, x: number, z: number, s: number, y = FLOOR, turn = 0): void {
  b.box(s, s * 0.82, s * 0.86, WOOD, [x, y + s * 0.41, z], [0, turn, 0]);
  for (const k of [0.1, 0.72]) b.box(s + 0.02, s * 0.1, s * 0.86 + 0.02, WOOD_DARK, [x, y + s * k, z], [0, turn, 0]);
}

function barrel(b: PartBuilder, x: number, z: number, color = '#6d5a40', y = FLOOR): void {
  b.cyl(0.12, 0.12, 0.34, color, [x, y + 0.17, z], undefined, 9);
  for (const k of [0.08, 0.26]) b.cyl(0.13, 0.13, 0.025, IRON, [x, y + k, z], undefined, 9);
}

/** Vão da janela: arco abatido em 1914, verga reta em 1939. */
function windowShape(w: number, h: number, arched: boolean): P2[] {
  const base: P2[] = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
  ];
  if (arched) for (const k of [0.28, 0, -0.28]) base.push([k * w, h / 2 + w * (k ? 0.17 : 0.22)]);
  base.push([-w / 2, h / 2]);
  return base;
}

/** Fábrica da época: `war` 1 (1914) ou 2 (1939); `level` acrescenta equipamento da época, nunca peça moderna. */
export function epochFactory(war: 1 | 2, level: number, bay: FactoryBay): BuildingModel {
  const L = LOOK[war];
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const F = bay;
  const H = L.top - FLOOR;
  const midY = FLOOR + H / 2;
  const depth = F.front - L.z0;
  const cz = (F.front + L.z0) / 2;
  const width = L.x1 - L.x0;
  const cx = (L.x0 + L.x1) / 2;
  const dl = F.doorX - F.doorW / 2;
  const dr = F.doorX + F.doorW / 2;
  const doorTop = FLOOR + F.doorH;
  const arched = war === 1;

  // laje e pátio, com as duas linhas da saída
  b.box(5.9, 0.12, 5.9, '#766e60', [0, 0.06, 0]);
  b.box(5.78, 0.05, 5.78, '#92886f', [0, 0.14, 0]);
  for (const x of [dl - 0.08, dr + 0.08]) b.box(0.045, 0.012, 2.95 - F.front - 0.1, '#c9bd9e', [x, 0.17, (2.9 + F.front) / 2 + 0.02]);

  // bloco com o vão do portão
  b.box(dl - L.x0, H, depth, L.wall, [(L.x0 + dl) / 2, midY, cz]);
  b.box(L.x1 - dr, H, depth, L.wall, [(dr + L.x1) / 2, midY, cz]);
  b.box(F.doorW, H, 0.2, L.wall, [F.doorX, midY, L.z0 + 0.1]);
  b.box(F.doorW, L.top - doorTop, depth - 0.2, L.wall, [F.doorX, (doorTop + L.top) / 2, cz + 0.1]);
  // interior: paredes escuras, piso, bancada no fundo e lâmpadas
  const inZ = cz + 0.1;
  for (const s of [-1, 1]) b.box(0.02, F.doorH, depth - 0.2, '#57493d', [F.doorX + s * (F.doorW / 2 - 0.011), FLOOR + F.doorH / 2, inZ]);
  b.box(F.doorW, 0.02, depth - 0.2, '#453c34', [F.doorX, doorTop - 0.011, inZ]);
  b.box(F.doorW - 0.04, 0.012, depth - 0.2, '#756c5d', [F.doorX, 0.168, inZ]);
  b.box(1.3, 0.06, 0.32, WOOD, [F.doorX, 0.72, L.z0 + 0.4]);
  for (const s of [-1, 1]) b.box(0.08, 0.54, 0.26, WOOD_DARK, [F.doorX + s * 0.55, 0.43, L.z0 + 0.4]);
  for (const z of [cz - 0.9, cz + 0.7]) g.box(0.34, 0.03, 0.1, '#ffffff', [F.doorX, doorTop - 0.04, z]);

  // rodapé de pedra nas faces à vista
  const plinth = (x: number, z: number, w: number, dz: number) => b.box(w, 0.3, dz, L.plinth, [x, FLOOR + 0.15, z]);
  plinth((L.x0 + dl) / 2 - 0.03, F.front + 0.02, dl - L.x0 + 0.02, 0.07);
  plinth((dr + L.x1) / 2 + 0.03, F.front + 0.02, L.x1 - dr + 0.02, 0.07);
  for (const x of [L.x0 - 0.02, L.x1 + 0.02]) plinth(x, cz, 0.07, depth);

  // pilares da fachada e dos lados
  const pier = (x: number, z: number, w: number, dz: number) => {
    b.box(w, H, dz, L.pier, [x, midY, z]);
    if (war === 2) b.box(w + 0.05, 0.09, dz + 0.05, L.sill, [x, FLOOR + 0.33, z]);
  };
  for (const x of [L.x0 + 0.09, L.x1 - 0.09]) pier(x, F.front + 0.03, 0.2, 0.1);
  if (war === 2) pier((dr + L.x1) / 2 + 0.04, F.front + 0.03, 0.16, 0.1);
  const bays = 4;
  const pz = (k: number) => L.z0 + 0.1 + (k * (depth - 0.2)) / bays;
  for (let k = 0; k <= bays; k++) for (const s of [-1, 1]) pier(s < 0 ? L.x0 - 0.03 : L.x1 + 0.03, pz(k), 0.1, 0.18);

  // janelas: `ang` 0 = frente, ±90° = lados
  const win = (x: number, y: number, z: number, ang: number, w: number, h: number) => {
    const at = (o: number): V3 => [x + Math.sin(ang) * o, y, z + Math.cos(ang) * o];
    const rot: V3 = [0, ang, 0];
    b.side(windowShape(w + 0.12, h + 0.08, arched), 0.05, arched ? L.wallDark : L.sill, at(0.012), rot);
    g.side(windowShape(w, h, arched), 0.02, '#ffffff', at(0.036), rot);
    b.box(0.022, h, 0.016, FRAME, at(0.05), rot);
    for (const k of [-0.18, 0.18]) {
      const p = at(0.05);
      b.box(w, 0.02, 0.016, FRAME, [p[0], y + k * h, p[2]], rot);
    }
    const p = at(0.05);
    b.box(w + 0.18, 0.05, 0.11, L.sill, [p[0], y - h / 2 - 0.06, p[2]], rot);
  };
  const wy = war === 1 ? 1.62 : 1.72;
  const wh = war === 1 ? 0.95 : 1.35;
  if (war === 1) {
    win((L.x0 + 0.19 + dl - 0.21) / 2, wy, F.front, 0, 0.24, wh);
    win(0.68, wy, F.front, 0, 0.46, wh);
    // cunhal: tijolos em relevo nos cantos
    for (let i = 0; i < 7; i++) for (const x of [L.x0 + 0.12, L.x1 - 0.12]) b.box(i % 2 ? 0.3 : 0.2, 0.15, 0.13, i % 2 ? '#b27050' : L.wallDark, [x, 0.62 + i * 0.33, F.front + 0.035]);
    // porta de pessoal sob uma janelinha
    b.box(0.34, 0.82, 0.05, WOOD_DARK, [1.32, FLOOR + 0.41, F.front + 0.02]);
    b.box(0.27, 0.75, 0.03, '#5a6257', [1.32, FLOOR + 0.39, F.front + 0.045]);
    win(1.32, 1.72, F.front, 0, 0.2, 0.55);
  } else {
    win((L.x0 + dl) / 2 + 0.02, wy, F.front, 0, 0.42, wh);
    for (const x of [0.52, 1.52]) win(x, wy, F.front, 0, 0.46, wh);
  }
  for (let k = 0; k < bays; k++) {
    const z = (pz(k) + pz(k + 1)) / 2;
    win(L.x0, wy, z, -Math.PI / 2, 0.42, wh);
    // à direita, as janelas de trás ficam acima do puxado
    const behind = z > L.annex.z0 - 0.2 && z < L.annex.z1 + 0.2;
    win(L.x1, behind ? 2.45 : wy, z, Math.PI / 2, 0.42, behind ? 0.42 : wh);
  }

  // fundos: janelas altas e simples
  for (const x of [cx - width * 0.1, cx + width * 0.14, cx + width * 0.36]) win(x, 1.9, L.z0, Math.PI, 0.42, 0.7);

  // moldura do portão: a cor da nação fica na viga (1914) ou na faixa da fachada (1939)
  for (const x of [dl - 0.11, dr + 0.11]) {
    b.box(0.2, F.doorH + 0.02, 0.16, L.gate, [x, FLOOR + F.doorH / 2, F.front + 0.06]);
    b.box(0.26, 0.16, 0.22, L.plinth, [x, FLOOR + 0.08, F.front + 0.07]);
  }
  const lintel = war === 1 ? a : b;
  b.box(F.doorW + 0.46, 0.2, 0.17, L.gate, [F.doorX, doorTop + 0.06, F.front + 0.06]);
  lintel.box(F.doorW + 0.3, 0.09, 0.03, war === 1 ? '#ffffff' : '#8b6f38', [F.doorX, doorTop + 0.06, F.front + 0.155]);
  b.cyl(0.1, 0.1, F.doorW, IRON, [F.doorX, doorTop - 0.05, F.front - 0.12], [0, 0, Math.PI / 2], 8);
  // lampião sobre o portão
  b.box(0.03, 0.03, 0.34, IRON, [F.doorX, L.top + 0.2, F.front + 0.2]);
  b.cyl(0.03, 0.12, 0.09, IRON, [F.doorX, L.top + 0.13, F.front + 0.35], undefined, 8);
  g.cyl(0.05, 0.05, 0.05, '#ffffff', [F.doorX, L.top + 0.07, F.front + 0.35], undefined, 6);
  if (war === 2) {
    // faixa da nação no alto da fachada e dos lados
    a.box(width + 0.04, 0.12, 0.03, '#ffffff', [cx, L.top - 0.1, F.front + 0.09]);
    for (const x of [L.x0 - 0.09, L.x1 + 0.09]) a.box(0.03, 0.12, depth, '#ffffff', [x, L.top - 0.1, cz]);
  } else {
    // cornija de tijolo em dente
    b.box(width + 0.12, 0.09, 0.1, L.wallDark, [cx, L.top - 0.07, F.front + 0.04]);
    for (const x of [L.x0 - 0.04, L.x1 + 0.04]) b.box(0.1, 0.09, depth, L.wallDark, [x, L.top - 0.07, cz]);
  }

  // telhado: três telhados de duas águas lado a lado, com a cumeeira da frente ao fundo
  const n = 3;
  const tw = width / n;
  const ang = Math.atan2(L.rise, tw / 2);
  const slope = Math.hypot(L.rise, tw / 2);
  const roofD = depth + 0.26;
  for (let k = 0; k < n; k++) {
    const rx = L.x0 + tw * (k + 0.5);
    // o frontão segue a parede; em 1939 é chapa escura, recuada
    b.side(
      [
        [-tw / 2, 0],
        [tw / 2, 0],
        [0, L.rise],
      ],
      depth,
      war === 1 ? L.wall : '#6b675e',
      [rx, L.top, cz],
    );
    if (war === 1) {
      const eye = F.front + 0.012;
      b.box(0.24, 0.24, 0.04, L.wallDark, [rx, L.top + 0.3, eye]);
      b.box(0.15, 0.15, 0.04, FRAME, [rx, L.top + 0.3, eye + 0.012]);
    }
    for (const s of [-1, 1]) {
      const mid = (t: number, up: number): [number, number] => [rx + s * (tw / 2) * (1 - t) + s * Math.sin(ang) * up, L.top + L.rise * t + Math.cos(ang) * up];
      const tilt = -s * ang;
      const outer = (k === 0 && s < 0) || (k === n - 1 && s > 0) ? 0.14 : 0;
      const [sx, sy] = mid(0.5 - outer / 2 / slope, 0.035);
      b.box(slope + outer, 0.07, roofD, L.roof, [sx, sy, cz], [0, 0, tilt]);
      // juntas da chapa
      for (let i = 0; i < 5; i++) {
        const [jx, jy] = mid(0.5, 0.078);
        b.box(slope - 0.06, 0.02, 0.03, L.seam, [jx, jy, cz + (i - 2) * (roofD / 5.2)], [0, 0, tilt]);
      }
      if (war === 1) {
        // claraboia em caixa, alternada entre as águas
        if ((k + (s > 0 ? 1 : 0)) % 2 === 0) {
          for (const z of [cz + 0.8, cz - 0.85]) {
            const [qx, qy] = mid(0.52, 0.13);
            b.box(0.42, 0.16, 0.5, IRON, [qx, qy, z], [0, 0, tilt]);
            const [vx, vy] = mid(0.52, 0.215);
            g.box(0.32, 0.02, 0.4, '#ffffff', [vx, vy, z], [0, 0, tilt]);
          }
        }
      } else if (s > 0) {
        // faixa de vidro ao longo da água: acende à noite
        const [qx, qy] = mid(0.55, 0.085);
        b.box(slope * 0.56, 0.05, roofD - 0.7, IRON, [qx, qy, cz], [0, 0, tilt]);
        const [vx, vy] = mid(0.55, 0.115);
        g.box(slope * 0.48, 0.02, roofD - 0.8, '#ffffff', [vx, vy, cz], [0, 0, tilt]);
        const [mx, my] = mid(0.55, 0.13);
        for (let i = 0; i < 6; i++) b.box(slope * 0.5, 0.02, 0.03, IRON, [mx, my, cz + (i - 2.5) * ((roofD - 0.8) / 6)], [0, 0, tilt]);
      } else {
        for (const z of [cz + 1.1, cz, cz - 1.1]) {
          const [qx, qy] = mid(0.52, 0.12);
          b.cyl(0.13, 0.15, 0.14, IRON, [qx, qy, z], undefined, 10);
          b.cyl(0.18, 0.18, 0.05, '#4d4b47', [qx, qy + 0.09, z], undefined, 10);
        }
      }
    }
    b.box(0.13, 0.07, roofD + 0.03, L.seam, [rx, L.top + L.rise + 0.07, cz]);
  }

  // puxado da direita, com o telhado caindo para fora
  const A = L.annex;
  const ax = L.x1 + A.w / 2;
  const ad = A.z1 - A.z0;
  const az = (A.z0 + A.z1) / 2;
  const low = A.h - 0.55;
  b.side(
    [
      [-A.w / 2, 0],
      [A.w / 2, 0],
      [A.w / 2, low],
      [-A.w / 2, A.h],
    ],
    ad,
    L.wall,
    [ax, FLOOR, az],
  );
  const at = -Math.atan2(A.h - low, A.w);
  b.box(Math.hypot(A.w, A.h - low) + 0.1, 0.06, ad + 0.16, L.roof, [ax + 0.03, FLOOR + (A.h + low) / 2 + 0.035, az], [0, 0, at]);
  for (let i = 0; i < 4; i++) b.box(Math.hypot(A.w, A.h - low), 0.02, 0.03, L.seam, [ax + 0.03, FLOOR + (A.h + low) / 2 + 0.075, az + (i - 1.5) * (ad / 4)], [0, 0, at]);
  b.box(A.w + 0.03, 0.22, ad + 0.06, L.plinth, [ax + 0.005, FLOOR + 0.11, az]);
  win(ax - 0.05, FLOOR + 0.78, A.z1, 0, 0.4, 0.42);
  for (const z of [az - ad * 0.28, az + ad * 0.28]) win(L.x1 + A.w, FLOOR + 0.72, z, Math.PI / 2, 0.36, 0.36);
  b.cyl(0.045, 0.045, 0.7, IRON, [ax + 0.12, FLOOR + A.h + 0.1, A.z0 + 0.3], undefined, 7);

  // chaminé no canto do fundo à esquerda
  const smoke: V3[] = [];
  const chx = L.x0 + 0.36;
  const chz = L.z0 + 0.36;
  const c0 = L.top - 0.1;
  const cTop = L.chimneyTop;
  if (war === 1) {
    // quadrada, de tijolo, afinando para o alto
    b.cyl(0.4, 0.42, 0.55, L.wallDark, [chx, c0 + 0.28, chz], [0, Math.PI / 4, 0], 4);
    b.cyl(0.27, 0.36, cTop - c0 - 0.5, L.wall, [chx, (c0 + 0.5 + cTop) / 2, chz], [0, Math.PI / 4, 0], 4);
    b.cyl(0.35, 0.3, 0.12, L.wallDark, [chx, cTop - 0.32, chz], [0, Math.PI / 4, 0], 4);
    b.cyl(0.37, 0.37, 0.16, L.wall, [chx, cTop - 0.02, chz], [0, Math.PI / 4, 0], 4);
    b.cyl(0.22, 0.22, 0.02, '#26211d', [chx, cTop + 0.065, chz], [0, Math.PI / 4, 0], 4);
    a.cyl(0.318, 0.326, 0.12, '#ffffff', [chx, cTop - 0.75, chz], [0, Math.PI / 4, 0], 4);
  } else {
    b.box(0.72, 0.6, 0.72, L.wallDark, [chx + 0.02, c0 + 0.3, chz + 0.02]);
    b.cyl(0.24, 0.31, cTop - c0 - 0.4, L.wall, [chx, (c0 + 0.4 + cTop) / 2, chz], undefined, 12);
    b.cyl(0.29, 0.27, 0.12, L.sill, [chx, cTop, chz], undefined, 12);
    b.cyl(0.19, 0.19, 0.02, '#26211d', [chx, cTop + 0.065, chz], undefined, 12);
    a.cyl(0.262, 0.268, 0.2, '#ffffff', [chx, cTop - 0.42, chz], undefined, 12);
  }
  smoke.push([chx, cTop + 0.12, chz]);

  // pátio: caixotes e barris, longe da saída
  crate(d, L.x0 + 0.2, 1.72, 0.32);
  crate(d, L.x0 + 0.62, 1.8, 0.27, FLOOR, 0.3);
  barrel(d, 0.62, 1.68);
  crate(d, 1.02, 1.72, 0.36, FLOOR, -0.15);
  crate(d, 1.5, 1.7, 0.33);
  crate(d, 1.28, 2.1, 0.26, FLOOR, 0.5);
  barrel(d, 1.95, 1.62, '#5c6058');
  if (war === 1) {
    // carroça de mão junto do puxado
    d.box(0.42, 0.06, 0.62, WOOD, [2.35, 0.42, 1.55]);
    for (const s of [-1, 1]) {
      d.box(0.03, 0.14, 0.62, WOOD_DARK, [2.35 + s * 0.2, 0.5, 1.55]);
      d.cyl(0.17, 0.17, 0.04, WOOD_DARK, [2.35 + s * 0.25, 0.335, 1.55], [0, 0, Math.PI / 2], 9);
      d.box(0.03, 0.03, 0.5, WOOD, [2.35 + s * 0.14, 0.4, 2.05], [0.35, 0, 0]);
    }
  } else {
    crate(d, 2.35, 1.35, 0.36);
    crate(d, 2.33, 1.35, 0.26, FLOOR + 0.3, 0.3);
    barrel(d, 2.7, 1.32, '#5c6058');
  }

  // melhorias com peças da época: nível 3 mais carga, 6 segunda chaminé, 9 caixa-d'água
  if (level >= 3) {
    crate(d, 1.03, 1.72, 0.28, FLOOR + 0.3, 0.2);
    crate(d, 1.75, 2.12, 0.34, FLOOR, -0.3);
    barrel(d, 2.12, 2.1);
    barrel(d, 2.38, 2.24, '#5c6058');
  }
  if (level >= 6) {
    const x = L.x1 - 0.4;
    const z = L.z0 + 0.34;
    const y1 = cTop - 0.7;
    b.cyl(0.14, 0.18, y1 - L.top, war === 1 ? L.wallDark : IRON, [x, (y1 + L.top) / 2, z], undefined, 9);
    b.cyl(0.18, 0.16, 0.08, L.seam, [x, y1, z], undefined, 9);
    smoke.push([x, y1 + 0.1, z]);
  }
  if (level >= 9) {
    const x = 2.38;
    const z = -2.42;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.box(0.06, 2.1, 0.06, IRON, [x + sx * 0.28, FLOOR + 1.05, z + sz * 0.28]);
    b.box(0.76, 0.06, 0.76, WOOD_DARK, [x, FLOOR + 2.12, z]);
    b.cyl(0.38, 0.38, 0.72, war === 1 ? WOOD : '#6b706c', [x, FLOOR + 2.5, z], undefined, 11);
    b.cyl(0.02, 0.44, 0.24, L.roof, [x, FLOOR + 2.98, z], undefined, 11);
  }

  // portão de enrolar: tábuas em 1914, chapa pintada em 1939
  const sh = layers();
  const leaf = war === 1 ? '#6d5338' : '#5d645c';
  sh.body.box(F.doorW - 0.02, F.doorH, 0.03, leaf, [0, -F.doorH / 2, 0]);
  if (war === 1) for (let i = 1; i < 9; i++) sh.body.box(0.018, F.doorH, 0.04, '#523d29', [-F.doorW / 2 + (i * F.doorW) / 9, -F.doorH / 2, 0]);
  else for (let y = 0.18; y < F.doorH; y += 0.2) sh.body.box(F.doorW - 0.02, 0.025, 0.045, '#4b514a', [0, -y, 0]);
  sh.body.box(F.doorW - 0.02, 0.09, 0.05, IRON, [0, -F.doorH + 0.05, 0]);

  return {
    base: l.build(),
    detail: small.build(),
    moving: null,
    shutter: { layers: sh.build(), pivot: [F.doorX, doorTop, F.front - 0.06], height: F.doorH },
    height: L.top + L.rise + 0.12,
    smoke,
    smokeWhenProducing: true,
    tone: 'epoch',
  };
}
