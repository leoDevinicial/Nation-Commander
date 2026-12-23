import * as THREE from "three";
import { greatWarOf } from "../../../../shared/data/greatWar.ts";
import type { ArchStyle } from "../../../../shared/sim/architecture.ts";
import {
  K,
  bush,
  clothesline,
  fence,
  garden,
  hedge,
  hipRoof,
  mix,
  tree,
} from "./archKit.ts";
import { layers, type ModelLayers, type PartBuilder } from "./kit.ts";

/**
 * Moradias europeias de 1914 a 1945 (Grande Guerra, 23/12, referências do responsável; `docs/ARQUITETURA_EPOCA.md`).
 * Seis famílias regionais, cada uma com casa do campo, casa da cidade, prédio de apartamentos e o entreguerras:
 * - `france`: pedra clara, mansarda de ardósia com lucarnas, janelas altas com guarda-corpo de ferro;
 * - `flanders`: tijolo com faixas claras, fachada estreita de empena em degraus, janela de sacada em madeira;
 * - `central`: bloco de aluguel alto, base rusticada, frontões nas janelas, portal em arco e pátio; no campo, enxaimel;
 * - `britain`: fileira de tijolo vermelho, vergas brancas, janela saliente, chaminés com potes e jardinzinho;
 * - `east`: casa de troncos com janelas entalhadas; na cidade, reboco ocre e telhado de chapa;
 * - `med`: reboco claro, cantos de pedra, venezianas verdes, telha cerâmica baixa, sacadas.
 * Estágio 1 e 2 = 1914 (campo/popular e cidade); 3 em diante = 1939 (liso, janelas largas, casa de subúrbio).
 * Nada de símbolo, letreiro ou bandeira. Frente para +z, chão em y = 0. Só aparência.
 */
export type EpochStyle =
  | "france"
  | "flanders"
  | "central"
  | "britain"
  | "east"
  | "med";
export const EPOCH_STYLES: readonly EpochStyle[] = [
  "france",
  "flanders",
  "central",
  "britain",
  "east",
  "med",
];

/** Quem não é europeu segue a família mais próxima da própria tradição de construir ou da região onde começa no mapa Europa. */
const COUNTRY_STYLE: Record<string, EpochStyle> = {
  FRA: "france",
  BEL: "flanders",
  DEU: "central",
  AUH: "central",
  AUT: "central",
  HUN: "central",
  GBR: "britain",
  USA: "britain",
  CAN: "britain",
  AUS: "britain",
  RUS: "east",
  SUN: "east",
  POL: "east",
  FIN: "east",
  ROU: "east",
  BGR: "east",
  SRB: "east",
  YUG: "east",
  JPN: "east",
  CHN: "east",
  ITA: "med",
  GRC: "med",
  PRT: "med",
  ALB: "med",
  OTT: "med",
  TUR: "med",
  BRA: "med",
  THA: "med",
};

export function epochStyleOf(countryId: string | undefined): EpochStyle | null {
  const g = countryId ? greatWarOf(countryId) : undefined;
  return g ? (COUNTRY_STYLE[g.nation.id] ?? "central") : null;
}
export const isEpochStyle = (s: string | null | undefined): s is EpochStyle =>
  !!s && (EPOCH_STYLES as readonly string[]).includes(s);

interface Pal {
  wall: string;
  trim: string;
  roof: string;
  base: string;
}
/** Quatro tons por região, na ordem do cartão Arquitetura: areia, terra, claro, grafite. */
const PAL: Record<EpochStyle, readonly Pal[]> = {
  france: [
    { wall: "#d9c9a3", trim: "#eee4cb", roof: "#4e5b69", base: "#b5a684" },
    { wall: "#c8ab85", trim: "#e8dcc2", roof: "#5a6069", base: "#9d8668" },
    { wall: "#e4dcc8", trim: "#f5efe0", roof: "#566473", base: "#bdb39c" },
    { wall: "#b9b2a2", trim: "#ddd6c6", roof: "#3f4852", base: "#918b7e" },
  ],
  flanders: [
    { wall: "#c79f56", trim: "#eadfc4", roof: "#a4513a", base: "#8f867a" },
    { wall: "#a0523a", trim: "#e6d8bc", roof: "#8d4634", base: "#857b70" },
    { wall: "#ddd5c2", trim: "#b46a4a", roof: "#a9573f", base: "#96907f" },
    { wall: "#7f4334", trim: "#d9cbb0", roof: "#4b5058", base: "#6f6962" },
  ],
  central: [
    { wall: "#c9b184", trim: "#e9dfc6", roof: "#8a4a38", base: "#a08d6c" },
    { wall: "#b08362", trim: "#e2d3b8", roof: "#7a4334", base: "#8b6a52" },
    { wall: "#d6d2c4", trim: "#f0ece0", roof: "#94513d", base: "#a7a294" },
    { wall: "#8f8c84", trim: "#d2cdc0", roof: "#5d4a44", base: "#716e68" },
  ],
  britain: [
    { wall: "#b98a5c", trim: "#ece5d4", roof: "#58606a", base: "#8d6a4b" },
    { wall: "#9c4a36", trim: "#eee6d6", roof: "#505863", base: "#7c3d2e" },
    { wall: "#ad5a43", trim: "#f6f1e4", roof: "#66707a", base: "#8a4838" },
    { wall: "#73392d", trim: "#dcd4c4", roof: "#40464e", base: "#5a3026" },
  ],
  east: [
    { wall: "#d3ab5c", trim: "#f0e8d3", roof: "#56705c", base: "#a59a86" },
    { wall: "#b9795a", trim: "#ecdfc8", roof: "#7d4537", base: "#94836f" },
    { wall: "#c4d0c0", trim: "#f5f1e4", roof: "#6d7a80", base: "#a3a596" },
    { wall: "#a3a79f", trim: "#dedbd0", roof: "#4c5a52", base: "#7e8079" },
  ],
  med: [
    { wall: "#e7d3a6", trim: "#f4ead2", roof: "#b8603f", base: "#a79c88" },
    { wall: "#dda277", trim: "#f0e2c8", roof: "#ab5638", base: "#9b8c78" },
    { wall: "#efe8d8", trim: "#d9cdb4", roof: "#c06a48", base: "#aaa292" },
    { wall: "#c9b9a2", trim: "#ebe1cf", roof: "#9a5239", base: "#8f8676" },
  ],
};
const LOG = "#8a6139";
const TIMBER = "#54392a";
const IRON = "#2f3335";
const STONE = "#9c968a";
const BRICK = "#8d4a38";
const SHUTTER: Record<EpochStyle, string> = {
  france: "#7d97a6",
  flanders: "#3f6350",
  central: "#5c6b4c",
  britain: "#ece5d4",
  east: "#4f7d96",
  med: "#356047",
};
const dark = (c: string, k = 0.25) => mix(c, "#000000", k);
const light = (c: string, k = 0.2) => mix(c, "#ffffff", k);

type T = ReturnType<typeof layers>;
type V3 = [number, number, number];
type Face = "+z" | "-z" | "+x" | "-x";

/** Uma parede: o centro dela no chão e para onde olha. `u` corre ao longo da parede. */
interface Wall {
  x: number;
  z: number;
  face: Face;
}
const ANG: Record<Face, number> = {
  "+z": 0,
  "+x": Math.PI / 2,
  "-z": Math.PI,
  "-x": -Math.PI / 2,
};

/** Peça encostada na parede: `u` ao longo, `y` altura, `o` para fora, `roll` gira no plano da parede. Sem o verso, que ninguém vê. */
function put(
  b: PartBuilder,
  w: Wall,
  u: number,
  y: number,
  o: number,
  bw: number,
  bh: number,
  bt: number,
  color: string,
  roll = 0,
): void {
  const a = ANG[w.face];
  const c = Math.round(Math.cos(a));
  const s = Math.round(Math.sin(a));
  if (bt <= 0.02) {
    // vidro e travessa: só a face da frente
    const f = o + bt / 2;
    b.add(new THREE.PlaneGeometry(bw, bh), color, {
      pos: [w.x + u * c + f * s, y, w.z - u * s + f * c],
      rot: [0, a, roll],
    });
    return;
  }
  const g = new THREE.BoxGeometry(bw, bh, bt).toNonIndexed();
  // a última das seis faces da caixa (−z) é o verso
  for (const k of Object.keys(g.attributes)) {
    const at = g.getAttribute(k) as THREE.BufferAttribute;
    g.setAttribute(
      k,
      new THREE.BufferAttribute(
        (at.array as Float32Array).slice(0, 30 * at.itemSize),
        at.itemSize,
      ),
    );
  }
  g.clearGroups();
  b.add(g, color, {
    pos: [w.x + u * c + o * s, y, w.z - u * s + o * c],
    rot: [0, a, roll],
  });
}
/** Meio disco em relevo (a metade de baixo fica sempre atrás da moldura): arcos e frontões curvos. */
function disc(
  b: PartBuilder,
  w: Wall,
  u: number,
  y: number,
  o: number,
  r: number,
  t: number,
  color: string,
): void {
  const a = ANG[w.face];
  const c = Math.round(Math.cos(a));
  const s = Math.round(Math.sin(a));
  const at = (k: number): V3 => [w.x + u * c + k * s, y, w.z - u * s + k * c];
  b.add(new THREE.CircleGeometry(r, 7, 0, Math.PI), color, {
    pos: at(o + t / 2),
    rot: [0, a, 0],
  });
  const rim = new THREE.CylinderGeometry(
    r,
    r,
    t,
    7,
    1,
    true,
    -Math.PI / 2,
    Math.PI,
  );
  rim.rotateX(Math.PI / 2);
  rim.rotateZ(Math.PI);
  b.add(rim, color, { pos: at(o), rot: [0, a, 0] });
}

type Hood =
  | "none"
  | "flat"
  | "tri"
  | "arc"
  | "arch"
  | "band"
  | "shutter"
  | "carved";

/** Janela com a moldura da região; `y` é o centro. */
function opening(
  t: T,
  w: Wall,
  u: number,
  y: number,
  ww: number,
  h: number,
  hood: Hood,
  trim: string,
  extra: string,
  lite = false,
): void {
  const b = t.body;
  if (lite) {
    // fundos: só moldura e vidro, para sobrar triângulo na fachada
    put(b, w, u, y, 0.008, ww + 0.05, h + 0.05, 0.03, trim);
    put(t.glass, w, u, y, 0.022, ww, h, 0.02, "#ffffff");
    return;
  }
  if (hood === "arch") {
    disc(b, w, u, y + h / 2, 0.008, ww / 2 + 0.025, 0.03, trim);
    disc(t.glass, w, u, y + h / 2, 0.02, ww / 2, 0.03, "#ffffff");
  }
  put(b, w, u, y, 0.008, ww + 0.05, h + 0.05, 0.03, trim);
  put(t.glass, w, u, y, 0.022, ww, h, 0.02, "#ffffff");
  // travessa da janela: escura de longe, dá a escala da época
  put(b, w, u, y + h * 0.16, 0.034, ww, 0.016, 0.01, trim);
  put(b, w, u, y - h / 2 - 0.03, 0.03, ww + 0.09, 0.028, 0.07, trim);
  const top = y + h / 2;
  if (hood === "flat")
    put(b, w, u, top + 0.055, 0.035, ww + 0.12, 0.035, 0.08, trim);
  else if (hood === "band")
    put(b, w, u, top + 0.035, 0.012, ww + 0.1, 0.06, 0.035, extra);
  else if (hood === "tri") {
    put(b, w, u, top + 0.045, 0.03, ww + 0.13, 0.025, 0.07, trim);
    for (const s of [-1, 1])
      put(
        b,
        w,
        u + s * (ww + 0.1) * 0.25,
        top + 0.085,
        0.03,
        (ww + 0.12) * 0.56,
        0.026,
        0.07,
        trim,
        -s * 0.42,
      );
  } else if (hood === "arc") {
    // frontão curvo: arco claro com o fundo na cor do barrado
    disc(b, w, u, top + 0.005, 0.02, ww * 0.5 + 0.02, 0.05, trim);
    disc(b, w, u, top + 0.012, 0.028, ww * 0.5 - 0.02, 0.05, extra);
    put(b, w, u, y, 0.03, ww + 0.05, h, 0.012, trim);
    put(t.glass, w, u, y, 0.036, ww, h, 0.02, "#ffffff");
  } else if (hood === "shutter")
    for (const s of [-1, 1])
      put(
        b,
        w,
        u + s * (ww * 0.78 + 0.03),
        y,
        0.022,
        ww * 0.5,
        h + 0.03,
        0.025,
        extra,
      );
  else if (hood === "carved") {
    // moldura entalhada: tábuas pintadas dos lados e o topo recortado
    for (const s of [-1, 1])
      put(
        b,
        w,
        u + s * (ww / 2 + 0.045),
        y,
        0.024,
        0.045,
        h + 0.08,
        0.03,
        extra,
      );
    put(b, w, u, top + 0.055, 0.028, ww + 0.19, 0.05, 0.04, extra);
    put(b, w, u, top + 0.1, 0.028, ww * 0.55, 0.05, 0.035, trim);
  }
}

/** Sacada com guarda-corpo de ferro. */
function balcony(
  b: PartBuilder,
  w: Wall,
  u: number,
  y: number,
  bw: number,
  out = 0.16,
  slab = "#cfc6b2",
): void {
  put(b, w, u, y, out / 2, bw, 0.03, out, slab);
  put(b, w, u, y + 0.15, out - 0.01, bw, 0.016, 0.016, IRON);
  const n = Math.max(3, Math.round(bw / 0.1));
  for (let i = 0; i <= n; i++)
    put(
      b,
      w,
      u - bw / 2 + 0.008 + (i * (bw - 0.016)) / n,
      y + 0.08,
      out - 0.01,
      0.01,
      0.14,
      0.01,
      IRON,
    );
  for (const s of [-1, 1])
    put(
      b,
      w,
      u + s * (bw / 2 - 0.008),
      y + 0.15,
      out / 2,
      0.014,
      0.016,
      out,
      IRON,
    );
}

/** Chaminé de tijolo com potes de barro. */
function chimney(
  b: PartBuilder,
  x: number,
  y: number,
  z: number,
  h: number,
  pots = 2,
  color = BRICK,
  w = 0.13,
): void {
  const len = Math.max(w, pots * 0.085 + 0.04);
  b.box(w, h, len, color, [x, y + h / 2, z]);
  b.box(w + 0.04, 0.035, len + 0.04, dark(color, 0.12), [x, y + h, z]);
  for (let i = 0; i < pots; i++)
    b.cyl(
      0.022,
      0.03,
      0.09,
      "#b5704e",
      [x, y + h + 0.06, z + (i - (pots - 1) / 2) * 0.085],
      undefined,
      6,
    );
}

/** Lucarna: janelinha em pé no telhado, com o seu telhadinho. */
function dormer(
  t: T,
  x: number,
  y: number,
  z: number,
  trim: string,
  roof: string,
  w = 0.2,
): void {
  t.body.box(w, 0.24, 0.2, trim, [x, y + 0.1, z - 0.08]);
  t.body.gable(
    0.26,
    w + 0.07,
    0.09,
    roof,
    [x, y + 0.22, z - 0.08],
    Math.PI / 2,
  );
  t.glass.box(w * 0.6, 0.15, 0.02, "#ffffff", [x, y + 0.11, z + 0.026]);
}

type RoofKind = "gable" | "front" | "hip" | "mansard" | "steps" | "flat";

interface Block {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  fh: number;
  /** Altura extra do térreo (loja, porão alto). */
  ground?: number;
  p: Pal;
  roof: RoofKind;
  pitch: number;
  bays: number;
  sideBays?: number;
  /** Janela por andar (0 = térreo); o último vale para os de cima. */
  hoods: readonly Hood[];
  extra?: string;
  /** Lado com vizinho encostado: parede cega. */
  blind?: "x" | "none";
  winW?: number;
  winH?: number;
  rustic?: boolean;
  quoins?: boolean;
  bands?: boolean;
  door?: "arch" | "plain" | "shop" | null;
  doorBay?: number;
  back?: boolean;
  eave?: number;
}

/** Corpo de um prédio: base, paredes, janelas dos quatro lados, cornija e telhado. Devolve a altura da parede e a do cume. */
function block(t: T, o: Block): { eave: number; top: number; front: Wall } {
  const { body: b, accent: a, glass: g } = t;
  const { x, z, w, d, p, fh } = o;
  const g0 = o.ground ?? 0;
  const y0 = 0.05;
  const H = o.floors * fh + g0;
  const wall = o.p.wall;
  b.box(w, H, d, wall, [x, y0 + H / 2, z]);
  b.box(w + 0.04, 0.1, d + 0.04, p.base, [x, y0 + 0.05, z]);
  const front: Wall = { x, z: z + d / 2, face: "+z" };
  const rear: Wall = { x, z: z - d / 2, face: "-z" };
  const right: Wall = { x: x + w / 2, z, face: "+x" };
  const left: Wall = { x: x - w / 2, z, face: "-x" };
  if (o.rustic) {
    b.box(w + 0.025, fh + g0 - 0.04, d + 0.025, p.base, [
      x,
      y0 + (fh + g0 - 0.04) / 2,
      z,
    ]);
    for (let i = 1; i < 4; i++)
      b.box(w + 0.034, 0.014, d + 0.034, dark(p.base, 0.22), [
        x,
        y0 + (i * (fh + g0)) / 4,
        z,
      ]);
  }
  // cintas entre os andares e a cornija
  for (let f = 1; f < o.floors; f++)
    if (o.bands || f === 1)
      b.box(w + 0.05, 0.028, d + 0.05, p.trim, [x, y0 + g0 + f * fh, z]);
  const eave = y0 + H;
  if (o.roof !== "gable" && o.roof !== "front")
    b.box(w + 0.1, 0.05, d + 0.1, p.trim, [x, eave - 0.02, z]);
  if (o.quoins)
    for (const sx of [-1, 1])
      for (let y = y0 + 0.12, i = 0; y < eave - 0.06; y += 0.11, i++)
        b.box(
          i % 2 ? 0.1 : 0.15,
          0.085,
          i % 2 ? 0.15 : 0.1,
          light(p.base, 0.12),
          [x + sx * (w / 2 - 0.035), y, z + d / 2 - 0.035],
        );
  const ww = o.winW ?? 0.16;
  const wh = o.winH ?? 0.27;
  const doorBay = o.doorBay ?? Math.floor(o.bays / 2);
  const hood = (f: number) => {
    const h = o.hoods[Math.min(f, o.hoods.length - 1)] ?? "none";
    // no último andar o frontão bateria na cornija
    return f > 0 && f === o.floors - 1 && (h === "tri" || h === "arc")
      ? "none"
      : h;
  };
  const at = (n: number, len: number, i: number) =>
    -len / 2 + ((i + 0.5) * len) / n;
  for (let f = 0; f < o.floors; f++) {
    const y = y0 + (f ? g0 : g0 / 2) + f * fh + fh * 0.53;
    for (let i = 0; i < o.bays; i++) {
      if (f === 0 && o.door !== null && (i === doorBay || o.door === "shop"))
        continue;
      opening(
        t,
        front,
        at(o.bays, w, i),
        y,
        ww,
        wh,
        hood(f),
        p.trim,
        o.extra ?? p.base,
      );
    }
    if (o.back !== false)
      for (let i = 0; i < Math.max(1, o.bays - 1); i++)
        opening(
          t,
          rear,
          at(Math.max(1, o.bays - 1), w, i),
          y,
          ww,
          wh * 0.9,
          "none",
          p.trim,
          p.base,
          true,
        );
    if (o.blind !== "x")
      for (let i = 0; i < (o.sideBays ?? 2); i++)
        for (const s of [right, left])
          opening(
            t,
            s,
            at(o.sideBays ?? 2, d, i),
            y,
            ww,
            wh,
            f === 0 ? hood(0) : hood(f),
            p.trim,
            o.extra ?? p.base,
          );
  }
  // porta: a folha leva a cor da nação
  const du = at(o.bays, w, doorBay);
  const dh = Math.min(fh + g0 - 0.12, 0.4);
  if (o.door === "shop") {
    // vitrine de esquina: vidro largo, moldura de madeira e toldo na cor da nação, sem letreiro
    put(b, front, 0, y0 + 0.24, 0.02, w - 0.12, 0.4, 0.05, dark(p.base, 0.45));
    put(g, front, -w * 0.13, y0 + 0.26, 0.05, w * 0.56, 0.26, 0.02, "#ffffff");
    put(b, front, w * 0.32, y0 + 0.2, 0.05, 0.17, 0.34, 0.02, "#4a3324");
    put(a, front, -w * 0.1, y0 + 0.45, 0.11, w * 0.68, 0.03, 0.2, "#ffffff");
  } else if (o.door === "arch") {
    disc(b, front, du, y0 + 0.05 + dh * 0.72, 0.02, 0.17, 0.06, p.trim);
    put(
      b,
      front,
      du,
      y0 + 0.05 + dh * 0.36,
      0.02,
      0.34,
      dh * 0.72,
      0.06,
      p.trim,
    );
    disc(b, front, du, y0 + 0.05 + dh * 0.72, 0.03, 0.125, 0.06, "#2b2622");
    put(
      a,
      front,
      du,
      y0 + 0.05 + dh * 0.36,
      0.04,
      0.25,
      dh * 0.72,
      0.05,
      "#ffffff",
    );
  } else if (o.door === "plain") {
    put(b, front, du, y0 + 0.05 + dh / 2, 0.01, 0.24, dh + 0.04, 0.035, p.trim);
    put(
      a,
      front,
      du,
      y0 + 0.05 + dh / 2 - 0.03,
      0.028,
      0.17,
      dh - 0.06,
      0.03,
      "#ffffff",
    );
    put(b, front, du, y0 + 0.035, 0.08, 0.3, 0.07, 0.16, light(p.base, 0.15));
  }
  // telhado
  const e = o.eave ?? 0.07;
  let top = eave + o.pitch;
  const r = p.roof;
  if (o.roof === "gable") {
    // empena na cor da parede e as duas águas por cima
    b.gable(w, d, o.pitch, wall, [x, eave, z]);
    const run = d / 2 + e;
    const ang = Math.atan2(o.pitch, d / 2);
    for (const s of [-1, 1])
      b.box(
        w + (o.blind === "x" ? 0.0 : e * 2),
        0.045,
        run / Math.cos(ang),
        r,
        [
          x,
          eave + o.pitch + 0.02 - (Math.tan(ang) * run) / 2,
          z + (s * run) / 2,
        ],
        [s * ang, 0, 0],
      );
    b.box(w + (o.blind === "x" ? 0 : e * 2), 0.04, 0.07, dark(r, 0.18), [
      x,
      top + 0.035,
      z,
    ]);
  } else if (o.roof === "front" || o.roof === "steps") {
    b.gable(d, w, o.pitch, wall, [x, eave, z], Math.PI / 2);
    const over = o.roof === "steps" ? 0 : e;
    const run = w / 2 + (o.blind === "x" ? 0 : e);
    const ang = Math.atan2(o.pitch, w / 2);
    for (const s of [-1, 1])
      b.box(
        run / Math.cos(ang),
        0.045,
        d + over * 2 - (o.roof === "steps" ? 0.08 : 0),
        r,
        [
          x + (s * run) / 2,
          eave + o.pitch + 0.02 - (Math.tan(ang) * run) / 2,
          z - (o.roof === "steps" ? 0.04 : 0),
        ],
        [0, 0, -s * ang],
      );
    if (o.roof === "steps") {
      // empena em degraus, com capas claras e o pináculo
      const n = 4;
      const sh = (o.pitch + 0.1) / n;
      for (let i = 0; i < n; i++) {
        const sw = w * (1 - i / n);
        put(b, front, 0, eave + sh * (i + 0.5), -0.03, sw, sh, 0.09, wall);
        for (const s of [-1, 1])
          put(
            b,
            front,
            s * (sw / 2 - w / n / 4),
            eave + sh * (i + 1) + 0.012,
            -0.03,
            w / n / 2 + 0.02,
            0.028,
            0.12,
            p.trim,
          );
      }
      put(b, front, 0, eave + sh * n + 0.07, -0.03, 0.06, 0.14, 0.07, p.trim);
      top = eave + sh * n + 0.14;
    }
    opening(
      t,
      front,
      0,
      eave + o.pitch * 0.34,
      ww * 0.9,
      wh * 0.62,
      o.roof === "steps" ? "arch" : "none",
      p.trim,
      p.base,
    );
  } else if (o.roof === "hip") {
    // encostado nos vizinhos, o beiral não passa da divisa
    const ex = o.blind === "x" ? 0.02 : e * 2;
    hipRoof(b, w + ex, d + e * 2, o.pitch, r, [x, eave + 0.005, z]);
    if (e > 0.1)
      b.box(w + ex * 0.85, 0.03, d + e * 1.7, dark(p.trim, 0.3), [
        x,
        eave - 0.005,
        z,
      ]);
  } else if (o.roof === "mansard") {
    const h1 = o.pitch * 0.72;
    const inset = 0.13;
    const pts: V3[] = [];
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        pts.push(
          [x + sx * (w / 2 + 0.03), eave, z + sz * (d / 2 + 0.03)],
          [
            x + sx * (w / 2 - (o.blind === "x" ? 0.02 : inset)),
            eave + h1,
            z + sz * (d / 2 - inset),
          ],
        );
    b.convex(pts, r);
    hipRoof(
      b,
      w - (o.blind === "x" ? 0.02 : inset * 2) + 0.04,
      d - inset * 2 + 0.04,
      o.pitch - h1,
      light(r, 0.1),
      [x, eave + h1, z],
    );
    for (let i = 0; i < o.bays; i++)
      if (o.bays < 4 || i % 2 === 0 || o.bays % 2 === 0)
        dormer(
          t,
          x + at(o.bays, w, i),
          eave + (o.pitch < 0.4 ? -0.04 : 0.01),
          z + d / 2 - 0.02,
          p.trim,
          dark(r, 0.1),
          0.18,
        );
  } else {
    b.box(w + 0.06, 0.1, d + 0.06, p.trim, [x, eave + 0.03, z]);
    b.box(w - 0.06, 0.02, d - 0.06, "#77746d", [x, eave + 0.08, z]);
    top = eave + 0.1;
  }
  return { eave, top, front };
}

/** Enxaimel: travessas, montantes e escoras de madeira escura sobre o reboco. */
function timber(
  b: PartBuilder,
  w: Wall,
  len: number,
  y0: number,
  h: number,
  bays: number,
): void {
  for (const y of [y0 + 0.02, y0 + h - 0.02])
    put(b, w, 0, y, 0.012, len, 0.04, 0.03, TIMBER);
  for (let i = 0; i <= bays; i++)
    put(
      b,
      w,
      -len / 2 + 0.02 + (i * (len - 0.04)) / bays,
      y0 + h / 2,
      0.012,
      0.035,
      h,
      0.03,
      TIMBER,
    );
  for (const s of [-1, 1])
    put(
      b,
      w,
      s * (len / 2 - len / bays / 2),
      y0 + h / 2,
      0.011,
      0.03,
      h * 1.08,
      0.026,
      TIMBER,
      s * 0.5,
    );
}

/** Troncos encaixados: linhas horizontais e as pontas cruzadas nos cantos. */
function logs(
  b: PartBuilder,
  x: number,
  z: number,
  w: number,
  d: number,
  y0: number,
  h: number,
  color: string,
): void {
  const n = Math.round(h / 0.085);
  for (let i = 0; i < n; i++) {
    const y = y0 + ((i + 0.5) * h) / n;
    if (i % 2) b.box(w + 0.025, 0.03, d + 0.025, dark(color, 0.22), [x, y, z]);
    for (const s of [-1, 1]) {
      if (i % 2)
        b.box(w + 0.16, 0.05, 0.06, light(color, 0.12), [
          x,
          y,
          z + s * (d / 2 - 0.03),
        ]);
      else
        b.box(0.06, 0.05, d + 0.16, light(color, 0.12), [
          x + s * (w / 2 - 0.03),
          y,
          z,
        ]);
    }
  }
}

/** Janela saliente (bay window) de um ou mais andares, com três faces. */
function bay(
  t: T,
  front: Wall,
  u: number,
  y0: number,
  h: number,
  w: number,
  out: number,
  color: string,
  trim: string,
  cap: string | null,
): void {
  const b = t.body;
  const x = front.x + u;
  const z = front.z;
  const prof = (k: number): [number, number][] => [
    [-w / 2 - k, 0],
    [-w * 0.28 - k * 0.6, out + k],
    [w * 0.28 + k * 0.6, out + k],
    [w / 2 + k, 0],
  ];
  b.plan(prof(0), h, color, [x, y0, z]);
  const floors = Math.max(1, Math.round(h / 0.42));
  for (let f = 0; f < floors; f++) {
    const y = y0 + ((f + 0.55) * h) / floors;
    t.glass.plan(prof(0.008), (h / floors) * 0.56, "#ffffff", [
      x,
      y - (h / floors) * 0.28,
      z,
    ]);
    for (const s of [-1, 1]) {
      b.box(0.035, (h / floors) * 0.6, 0.035, trim, [
        x + s * w * 0.28,
        y,
        z + out + 0.002,
      ]);
    }
    b.plan(prof(0.02), 0.03, trim, [x, y + (h / floors) * 0.3, z]);
    b.plan(prof(0.025), 0.03, trim, [x, y - (h / floors) * 0.31, z]);
  }
  if (cap)
    b.convex(
      [
        ...prof(0.04).map(([px, pz]): V3 => [x + px, y0 + h, z + pz]),
        [x - w * 0.24, y0 + h + 0.13, z],
        [x + w * 0.24, y0 + h + 0.13, z],
      ],
      cap,
    );
}

function yard(b: PartBuilder, half: number, color: string = K.lawnDark): void {
  b.box(half * 2, 0.05, half * 2, color, [0, 0.025, 0]);
}

// ------------------------------------------------------------------ casa do campo (estágio 1)

function cottage(t: T, r: EpochStyle, s: ArchStyle, x = 0): number {
  const { body: b, accent: a } = t;
  const P = PAL[r][s.p % 4]!;
  const hip = s.r === 1;
  const base = {
    x,
    z: -0.18,
    w: 1.24,
    d: 0.82,
    floors: 1,
    fh: 0.5,
    bays: 3,
    sideBays: 1,
    doorBay: 1,
    door: "plain" as const,
    winW: 0.16,
    winH: 0.2,
  };
  let k: { eave: number; top: number; front: Wall };
  if (r === "central") {
    const p = { ...P, wall: "#e6dcc4", base: STONE };
    k = block(t, {
      ...base,
      d: 0.86,
      p,
      roof: hip ? "hip" : "gable",
      pitch: 0.56,
      hoods: ["none"],
      eave: 0.1,
    });
    for (const w of [k.front, { x, z: base.z - 0.43, face: "-z" as const }])
      timber(b, w, 1.24, 0.15, 0.4, 6);
    for (const f of [-1, 1])
      timber(
        b,
        { x: x + f * 0.62, z: base.z, face: f > 0 ? "+x" : "-x" },
        0.86,
        0.15,
        0.4,
        4,
      );
    chimney(b, x + 0.28, k.top - 0.16, base.z, 0.3, 1);
  } else if (r === "east") {
    const p = {
      ...P,
      wall: LOG,
      trim: "#efe7d4",
      base: STONE,
      roof: s.p === 2 ? "#7c7263" : "#6b5a45",
    };
    k = block(t, {
      ...base,
      w: 1.12,
      d: 0.86,
      p,
      roof: hip ? "hip" : "front",
      pitch: 0.52,
      hoods: ["carved"],
      extra: SHUTTER.east,
      eave: 0.11,
    });
    logs(b, x, base.z, 1.12, 0.86, 0.15, 0.38, LOG);
    chimney(b, x + 0.2, k.top - 0.2, base.z - 0.14, 0.3, 1, "#d9d2c2");
    // varandinha de entrada
    b.gable(0.3, 0.42, 0.13, p.roof, [x, 0.5, base.z + 0.55], Math.PI / 2);
    for (const q of [-1, 1])
      b.box(0.035, 0.44, 0.035, "#a87d50", [x + q * 0.16, 0.28, base.z + 0.66]);
    // pilha de lenha
    for (let i = 0; i < 6; i++)
      b.cyl(
        0.035,
        0.035,
        0.26,
        i % 2 ? "#a87d50" : "#8a6139",
        [x - 0.72, 0.09 + Math.floor(i / 3) * 0.065, -0.3 + (i % 3) * 0.07],
        [0, 0, Math.PI / 2],
        6,
      );
  } else if (r === "med") {
    // casa rebocada com barrado e cantos de pedra, telhado baixo de beiral largo e venezianas (foto de referência)
    k = block(t, {
      ...base,
      w: 1.28,
      p: { ...P, base: STONE },
      roof: hip ? "hip" : "gable",
      pitch: 0.27,
      hoods: ["shutter"],
      extra: SHUTTER.med,
      quoins: true,
      eave: 0.13,
    });
    b.box(1.33, 0.17, base.d + 0.05, STONE, [x, 0.13, base.z]);
    chimney(b, x + 0.34, k.top - 0.12, base.z - 0.1, 0.24, 1, P.wall);
    b.box(1.5, 0.012, 0.3, "#bfb7a5", [x, 0.056, 0.42]);
  } else if (r === "france") {
    k = block(t, {
      ...base,
      p: { ...P, wall: mix(P.wall, STONE, 0.35) },
      roof: hip ? "hip" : "gable",
      pitch: 0.55,
      hoods: ["shutter"],
      extra: SHUTTER.france,
      quoins: true,
    });
    dormer(t, x - 0.3, k.eave + 0.08, base.z + 0.34, P.trim, P.roof);
    dormer(t, x + 0.3, k.eave + 0.08, base.z + 0.34, P.trim, P.roof);
    for (const q of [-1, 1])
      chimney(b, x + q * 0.55, k.top - 0.12, base.z, 0.26, 1, STONE);
  } else if (r === "flanders") {
    // fazenda caiada: barrado preto, telha vermelha, empenas de tijolo
    k = block(t, {
      ...base,
      w: 1.36,
      d: 0.76,
      p: { ...P, wall: "#ece6d8", base: "#3b3a38", roof: "#a4513a" },
      roof: hip ? "hip" : "gable",
      pitch: 0.48,
      hoods: ["shutter"],
      extra: SHUTTER.flanders,
    });
    if (!hip)
      for (const q of [-1, 1])
        b.gable(0.05, 0.84, 0.54, BRICK, [x + q * 0.69, k.eave, base.z]);
    chimney(b, x + 0.42, k.top - 0.1, base.z, 0.26, 1);
  } else {
    // chalé de tijolo: portal com telhadinho, chaminés nas pontas
    k = block(t, {
      ...base,
      p: P,
      roof: hip ? "hip" : "gable",
      pitch: 0.46,
      hoods: ["band"],
      extra: P.trim,
    });
    b.gable(0.2, 0.36, 0.13, P.roof, [x, 0.47, base.z + 0.5], Math.PI / 2);
    for (const q of [-1, 1])
      chimney(b, x + q * (hip ? 0.36 : 0.52), k.top - 0.14, base.z, 0.3, 2);
    hedge(b, [x + 0.2, 0.84], [x + 0.84, 0.84], 0.15, 0.1, 0.05);
  }
  // quintal: caminho, horta, varal, cerca
  b.box(0.22, 0.012, 0.62, K.path, [x, 0.057, 0.58]);
  garden(b, x - 0.52, 0.58, 0.5, 0.36);
  clothesline(b, a, x + 0.52, 0.5, 0.42);
  if (r !== "britain")
    fence(
      b,
      r === "med" || r === "france" ? "wall" : "picket",
      [x - 0.86, 0.86],
      [x - 0.16, 0.86],
      r === "med" || r === "france" ? "#a9a08e" : "#8d7352",
      0.05,
    );
  tree(b, x + 0.7, -0.72, 0.8, K.leaf, 0.05);
  return k.top + 0.2;
}

// ------------------------------------------------------------------ fachadas da cidade

interface Row {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  /** Popular (sem enfeite) ou ornamentada. */
  fine: boolean;
  s: ArchStyle;
  seed: number;
  shop?: boolean;
  open?: boolean;
}

/** Um prédio de rua no jeito da região, com vizinhos encostados dos dois lados (salvo `open`). */
function rowHouse(t: T, r: EpochStyle, o: Row): number {
  const { body: b } = t;
  const P = PAL[r][o.s.p % 4]!;
  const balc = o.s.f === 1;
  const n = (k: number) => Math.max(1, Math.round(o.w / k));
  const blind = o.open ? ("none" as const) : ("x" as const);
  const common = {
    x: o.x,
    z: o.z,
    w: o.w,
    d: o.d,
    floors: o.floors,
    blind,
    sideBays: Math.max(1, Math.round(o.d / 0.45)),
  };
  const door = o.shop ? ("shop" as const) : ("plain" as const);
  if (r === "france") {
    const bays = n(0.34);
    const k = block(t, {
      ...common,
      fh: 0.44,
      ground: 0.06,
      p: P,
      roof: o.s.r === 1 || o.fine ? "mansard" : "gable",
      pitch: o.fine ? 0.44 : 0.36,
      bays,
      hoods: o.fine ? ["none", "flat", "flat", "none"] : ["none", "none"],
      winW: 0.15,
      winH: 0.3,
      bands: o.fine,
      door: o.shop ? "shop" : o.w > 1 ? "arch" : "plain",
      rustic: o.fine && !o.shop,
    });
    // varanda corrida no segundo e no último andar (Paris); guarda-corpo nas outras janelas
    if (o.fine || balc)
      for (const f of o.floors > 3 ? [1, o.floors - 1] : [1])
        balcony(
          b,
          k.front,
          0,
          0.05 + 0.06 + f * 0.44 + 0.06,
          o.w - 0.1,
          0.12,
          P.trim,
        );
    for (const q of [-1, 1])
      chimney(
        b,
        o.x + q * (o.w / 2 - 0.09),
        k.top - 0.2,
        o.z - 0.05,
        0.36,
        3,
        mix(P.base, BRICK, 0.4),
      );
    return k.top + 0.25;
  }
  if (r === "flanders") {
    const bays = Math.max(2, n(0.36));
    const k = block(t, {
      ...common,
      fh: 0.42,
      ground: 0.04,
      p: P,
      roof: o.s.r === 1 && !o.fine ? "gable" : "steps",
      pitch: Math.min(0.72, o.w * 0.62),
      bays,
      hoods: o.fine ? ["arch", "arch", "band"] : ["band"],
      extra: P.trim,
      winW: 0.15,
      winH: 0.23,
      door,
      doorBay: 0,
    });
    // faixas claras no tijolo
    const front = k.front;
    for (let f = 0; f < o.floors; f++)
      for (const y of o.fine ? [0.2, 0.33] : [0.33])
        put(b, front, 0, 0.09 + f * 0.42 + y, 0.004, o.w, 0.02, 0.012, P.trim);
    if (balc || (o.fine && o.seed % 2))
      bay(
        t,
        front,
        0,
        0.05 + 0.04 + 0.42 + 0.08,
        0.4 * Math.max(1, o.floors - 2),
        o.w * 0.5,
        0.14,
        "#6a3527",
        "#8a4a35",
        "#6a3527",
      );
    chimney(
      b,
      o.x + o.w / 2 - 0.1,
      k.eave + 0.1,
      o.z - o.d * 0.3,
      0.55,
      2,
      dark(P.wall, 0.12),
    );
    return k.top + 0.05;
  }
  if (r === "central") {
    const bays = n(0.33);
    const k = block(t, {
      ...common,
      fh: 0.43,
      ground: 0.05,
      p: P,
      roof: o.s.r === 1 && o.open ? "hip" : "gable",
      pitch: 0.4,
      bays,
      hoods: o.fine
        ? ["none", "arc", "tri", "flat", "none"]
        : ["none", "flat", "none"],
      winW: 0.15,
      winH: 0.27,
      bands: o.fine,
      rustic: o.fine && !o.shop,
      door: o.shop ? "shop" : o.w > 0.9 ? "arch" : "plain",
    });
    put(b, k.front, 0, k.eave - 0.05, 0.05, o.w + 0.02, 0.07, 0.12, P.trim);
    if (o.fine)
      for (let i = 0; i < Math.round(o.w / 0.1); i++)
        put(
          b,
          k.front,
          -o.w / 2 + 0.05 + i * 0.1,
          k.eave - 0.11,
          0.045,
          0.035,
          0.05,
          0.07,
          P.trim,
        );
    if (balc)
      for (let f = 1; f < o.floors - 1; f++)
        balcony(b, k.front, 0, 0.1 + f * 0.43 + 0.06, 0.42, 0.16, P.trim);
    for (const [q, zz] of [
      [-0.32, -0.12],
      [0.3, 0.1],
    ] as const)
      chimney(b, o.x + q * o.w, k.top - 0.22, o.z + zz, 0.38, 2);
    return k.top + 0.25;
  }
  if (r === "britain") {
    const bays = Math.max(2, n(0.42));
    const k = block(t, {
      ...common,
      fh: 0.44,
      p: P,
      roof: o.s.r === 1 && o.open ? "hip" : "gable",
      pitch: 0.36,
      bays,
      hoods: ["band"],
      extra: P.trim,
      winW: 0.17,
      winH: 0.26,
      door,
      doorBay: bays - 1,
    });
    // janela saliente ao lado da porta; nos prédios altos sobe todos os andares
    if (!o.shop)
      bay(
        t,
        k.front,
        -o.w / 2 + o.w / bays / 2 + 0.02,
        0.05,
        o.floors > 2 || balc ? 0.43 * Math.min(o.floors, 4) - 0.04 : 0.42,
        Math.min(0.42, o.w * 0.44),
        0.13,
        o.fine ? P.trim : P.wall,
        P.trim,
        P.roof,
      );
    if (o.fine)
      put(
        b,
        k.front,
        o.w / 2 - o.w / bays / 2,
        0.52,
        0.07,
        0.32,
        0.035,
        0.16,
        P.trim,
      );
    for (const zz of [0.02])
      chimney(b, o.x + o.w / 2 - 0.08, k.top - 0.16, o.z + zz, 0.36, 4);
    return k.top + 0.28;
  }
  if (r === "east") {
    const bays = n(0.38);
    const k = block(t, {
      ...common,
      fh: 0.45,
      p: P,
      roof: o.s.r === 1 || o.open ? "hip" : "gable",
      pitch: 0.3,
      bays,
      hoods: o.fine ? ["arch", "flat", "none"] : ["none"],
      winW: 0.16,
      winH: 0.25,
      bands: o.fine,
      door: o.shop ? "shop" : o.w > 1.2 ? "arch" : "plain",
    });
    // pilastras brancas sobre o reboco colorido
    if (o.fine)
      for (const q of [-1, 1])
        put(
          b,
          k.front,
          q * (o.w / 2 - 0.05),
          0.05 + (k.eave - 0.05) / 2,
          0.015,
          0.09,
          k.eave - 0.08,
          0.04,
          P.trim,
        );
    if (balc) balcony(b, k.front, 0, 0.05 + 0.45 + 0.07, 0.5, 0.17, P.trim);
    // frontãozinho no meio do beiral
    if (o.fine && o.w > 0.9) {
      put(b, k.front, 0, k.eave + 0.07, -0.02, 0.5, 0.16, 0.08, P.wall);
      b.gable(
        0.12,
        0.58,
        0.14,
        P.trim,
        [o.x, k.eave + 0.15, k.front.z - 0.03],
        Math.PI / 2,
      );
    }
    chimney(b, o.x - o.w * 0.28, k.top - 0.2, o.z, 0.32, 1, "#cfc8b8", 0.15);
    return k.top + 0.15;
  }
  const bays = n(0.42);
  const k = block(t, {
    ...common,
    fh: 0.46,
    p: P,
    roof: o.s.r === 1 || o.open ? "hip" : "gable",
    pitch: 0.24,
    bays,
    hoods: ["none", "shutter"],
    extra: o.seed % 3 === 2 ? "#7a5236" : SHUTTER.med,
    winW: 0.15,
    winH: 0.27,
    quoins: o.fine,
    door: o.shop ? "shop" : o.w > 0.9 ? "arch" : "plain",
    eave: 0.1,
  });
  for (let f = 1; f < o.floors; f++)
    if (balc || f === 1)
      balcony(
        b,
        k.front,
        balc ? 0 : ((o.seed % 2) - 0.5) * 0.3,
        0.05 + f * 0.46 + 0.07,
        balc ? o.w * 0.62 : 0.4,
        0.17,
        P.trim,
      );
  if (o.fine)
    put(
      b,
      k.front,
      0,
      k.eave - 0.04,
      0.05,
      o.w + 0.04,
      0.05,
      0.12,
      dark(P.trim, 0.12),
    );
  chimney(b, o.x + o.w * 0.3, k.top - 0.14, o.z - 0.1, 0.22, 1, P.wall);
  return k.top + 0.1;
}

// ------------------------------------------------------------------ casa da cidade (estágio 2)

function townHouse(t: T, r: EpochStyle, s: ArchStyle): number {
  const { body: b } = t;
  let top: number;
  if (r === "britain") {
    // par de casas geminadas, espelhadas em cor
    const p2 = { ...s, p: s.p };
    top = rowHouse(t, r, {
      x: -0.41,
      z: -0.2,
      w: 0.82,
      d: 0.92,
      floors: 2,
      fine: true,
      s: p2,
      seed: 1,
      open: false,
    });
    rowHouse(t, r, {
      x: 0.41,
      z: -0.2,
      w: 0.82,
      d: 0.92,
      floors: 2,
      fine: true,
      s: p2,
      seed: 2,
      open: false,
    });
    for (const x of [-0.41, 0.41]) {
      b.box(0.18, 0.012, 0.5, K.path, [x + 0.2, 0.057, 0.6]);
      hedge(b, [x - 0.38, 0.84], [x + 0.08, 0.84], 0.15, 0.09, 0.05);
      bush(b, x - 0.2, 0.62, 0.08, K.leaf2, 0.05);
    }
    fence(b, "wall", [0, 0.34], [0, 0.84], PAL.britain[s.p % 4]!.wall, 0.05);
  } else if (r === "flanders") {
    top = rowHouse(t, r, {
      x: -0.36,
      z: -0.1,
      w: 0.72,
      d: 1.0,
      floors: 3,
      fine: true,
      s,
      seed: 1,
    });
    rowHouse(t, r, {
      x: 0.36,
      z: -0.1,
      w: 0.72,
      d: 1.0,
      floors: 2,
      fine: true,
      s: { ...s, f: 0, p: (s.p + 1) % 3 },
      seed: 2,
    });
    b.box(1.5, 0.02, 0.36, K.paving, [0, 0.06, 0.66]);
  } else {
    const floors = r === "france" || r === "central" ? 3 : 2;
    top = rowHouse(t, r, {
      x: -0.1,
      z: -0.16,
      w: 1.22,
      d: 0.92,
      floors,
      fine: true,
      s,
      seed: s.p,
      open: true,
    });
    b.box(0.26, 0.012, 0.56, K.path, [-0.1, 0.057, 0.58]);
    fence(b, "metal", [-0.86, 0.86], [-0.26, 0.86], IRON, 0.05);
    fence(b, "metal", [0.06, 0.86], [0.86, 0.86], IRON, 0.05);
    for (const x of [-0.6, 0.3]) bush(b, x, 0.6, 0.09, K.hedge, 0.05);
    tree(b, 0.72, 0.35, 0.85, r === "east" ? K.leaf2 : K.leaf, 0.05);
  }
  return top;
}

// ------------------------------------------------------------------ entreguerras (estágio 3 em diante)

/** Casa de subúrbio dos anos 1930: menos enfeite, telhado marcado, janela larga e garagem nenhuma. */
function suburban(t: T, r: EpochStyle, s: ArchStyle): number {
  const { body: b } = t;
  const P = PAL[r][s.p % 4]!;
  const smooth: Pal = {
    ...P,
    wall: r === "britain" || r === "flanders" ? P.wall : light(P.wall, 0.3),
    trim: "#efebe0",
    base: r === "britain" || r === "flanders" ? dark(P.wall, 0.15) : P.base,
  };
  const flat = r === "flanders" || (r === "med" && s.f === 1);
  const w = 1.36;
  const k = block(t, {
    x: 0,
    z: -0.2,
    w,
    d: 0.84,
    floors: 2,
    fh: 0.42,
    p: smooth,
    roof: flat ? "flat" : r === "central" && s.r === 0 ? "gable" : "hip",
    pitch: r === "med" ? 0.24 : r === "central" ? 0.46 : 0.42,
    bays: 4,
    sideBays: 1,
    hoods: r === "med" ? ["none", "shutter"] : ["none"],
    extra: SHUTTER.med,
    winW: 0.22,
    winH: 0.2,
    door: "plain",
    doorBay: 1,
    eave: r === "central" ? 0.03 : 0.09,
  });
  if (r === "britain") {
    // par geminado: reboco branco em cima, duas janelas salientes de dois andares e enxaimel fingido na empena
    b.box(w + 0.012, 0.4, 0.852, "#ece6d8", [0, 0.05 + 0.42 + 0.21, -0.2]);
    for (let i = 0; i < 4; i++)
      opening(
        t,
        { ...k.front, z: k.front.z + 0.006 },
        -w / 2 + ((i + 0.5) * w) / 4,
        0.7,
        0.2,
        0.2,
        "none",
        "#ffffff",
        "",
      );
    for (const x of [-0.48, 0.48]) {
      bay(t, k.front, x, 0.05, 0.84, 0.44, 0.15, P.wall, "#f2eee4", null);
      b.gable(
        0.3,
        0.5,
        0.26,
        "#ece6d8",
        [x, 0.89, k.front.z + 0.02],
        Math.PI / 2,
      );
      for (const q of [-1, 1])
        b.box(
          0.36,
          0.035,
          0.36,
          P.roof,
          [x + q * 0.13, 1.05, k.front.z + 0.02],
          [0, 0, -q * 0.8],
        );
      for (const q of [-0.08, 0, 0.08])
        b.box(0.022, 0.13 - Math.abs(q), 0.02, TIMBER, [
          x + q,
          0.95,
          k.front.z + 0.18,
        ]);
    }
    chimney(b, 0, k.top - 0.14, -0.2, 0.36, 4);
    hedge(b, [-0.85, 0.84], [-0.1, 0.84], 0.16, 0.1, 0.05);
    hedge(b, [0.1, 0.84], [0.85, 0.84], 0.16, 0.1, 0.05);
  } else {
    // canto envidraçado ou sacada lisa: o toque moderno
    put(b, k.front, w * 0.25, 0.55, 0.1, 0.56, 0.035, 0.22, smooth.trim);
    put(b, k.front, w * 0.25, 0.63, 0.2, 0.56, 0.12, 0.025, smooth.trim);
    if (r === "flanders")
      for (const y of [0.2, 0.34, 0.76])
        put(b, k.front, 0, y, 0.004, w, 0.02, 0.014, P.trim);
    if (r === "east")
      b.box(0.4, 0.95, 0.12, light(P.wall, 0.45), [
        -0.17,
        0.52,
        k.front.z + 0.02,
      ]);
    if (r === "east")
      for (const y of [0.3, 0.55, 0.8])
        t.glass.box(0.12, 0.16, 0.02, "#ffffff", [
          -0.17,
          y + 0.02,
          k.front.z + 0.085,
        ]);
    if (!flat) chimney(b, 0.4, k.top - 0.22, -0.3, 0.3, 1);
    fence(b, "wall", [-0.86, 0.86], [-0.3, 0.86], P.base, 0.05);
    fence(b, "wall", [-0.05, 0.86], [0.86, 0.86], P.base, 0.05);
  }
  b.box(0.2, 0.012, 0.6, K.path, [-0.17, 0.057, 0.56]);
  garden(b, 0.5, 0.56, 0.5, 0.3);
  tree(b, -0.68, 0.54, 0.8, K.leaf2, 0.05);
  return k.top + 0.2;
}

/** Conjunto habitacional do entreguerras: barras lisas em volta do jardim, sacadas de canto e faixa de janelas. */
function estate(t: T, r: EpochStyle, s: ArchStyle): number {
  const { body: b, glass: g } = t;
  const P = PAL[r][s.p % 4]!;
  const brick = r === "britain" || r === "flanders";
  const wall = brick ? P.wall : light(P.wall, 0.42);
  yard(b, 1.9, K.lawn);
  const floors = 4;
  const fh = 0.42;
  let top = 0;
  const bar = (x: number, z: number, w: number, d: number, main: Face) => {
    const H = floors * fh;
    b.box(w, H, d, wall, [x, 0.05 + H / 2, z]);
    b.box(w + 0.03, 0.12, d + 0.03, dark(P.base, 0.1), [x, 0.11, z]);
    const tiled = !brick && s.r === 1;
    if (tiled) hipRoof(b, w + 0.14, d + 0.14, 0.28, P.roof, [x, 0.05 + H, z]);
    else {
      b.box(w + 0.1, 0.06, d + 0.1, "#e9e5da", [x, 0.05 + H + 0.03, z]);
      b.box(w - 0.02, 0.02, d - 0.02, "#77746d", [x, 0.05 + H + 0.07, z]);
    }
    top = Math.max(top, 0.05 + H + (tiled ? 0.28 : 0.1));
    const long = main === "+x" || main === "-x" ? d : w;
    const walls: [Wall, number][] = [
      [{ x, z: z + d / 2, face: "+z" }, w],
      [{ x, z: z - d / 2, face: "-z" }, w],
      [{ x: x + w / 2, z, face: "+x" }, d],
      [{ x: x - w / 2, z, face: "-x" }, d],
    ];
    for (const [wl, len] of walls) {
      const n = Math.max(1, Math.round(len / 0.5));
      for (let f = 0; f < floors; f++) {
        const y = 0.05 + f * fh + fh * 0.56;
        for (let i = 0; i < n; i++)
          opening(
            t,
            wl,
            -len / 2 + ((i + 0.5) * len) / n,
            y,
            len === long ? 0.27 : 0.2,
            0.2,
            r === "med" ? "shutter" : "none",
            "#efebe0",
            SHUTTER.med,
            wl.face !== "+z" && wl.face !== main,
          );
      }
      // escada com janela corrida e as sacadas brancas empilhadas no lado principal
      if (wl.face === main) {
        for (const u of len > 2.4 ? [-len * 0.25, len * 0.25] : [0]) {
          put(
            b,
            wl,
            u,
            0.05 + H / 2,
            0.03,
            0.26,
            H,
            0.08,
            brick ? "#e4dcc8" : P.wall,
          );
          put(
            g,
            wl,
            u,
            0.05 + H * 0.58,
            0.075,
            0.12,
            H * 0.66,
            0.02,
            "#ffffff",
          );
          put(t.accent, wl, u, 0.05 + 0.17, 0.08, 0.17, 0.3, 0.02, "#ffffff");
          put(b, wl, u, 0.42, 0.13, 0.36, 0.03, 0.2, "#efebe0");
        }
        for (let f = 1; f < floors; f++)
          for (const q of [-1, 1]) {
            const u = q * (len / 2 - 0.27);
            put(
              b,
              wl,
              u,
              0.05 + f * fh + 0.03,
              0.12,
              0.54,
              0.035,
              0.24,
              "#e9e5da",
            );
            put(
              b,
              wl,
              u,
              0.05 + f * fh + 0.12,
              0.23,
              0.54,
              0.15,
              0.025,
              "#efebe0",
            );
          }
      }
    }
  };
  bar(-0.05, 1.18, 3.2, 0.78, "+z");
  bar(-1.38, -0.55, 0.78, 2.3, "+x");
  if (s.f !== 2) bar(1.2, -0.75, 0.78, 1.9, "+x");
  for (const [x, z] of [
    [-0.35, 0.25],
    [0.35, -0.5],
    [-0.3, -1.3],
  ] as const)
    tree(b, x, z, 1.1, K.leaf, 0.05);
  b.box(0.2, 0.012, 2.3, K.path, [0.05, 0.057, -0.5]);
  clothesline(b, t.accent, 0.3, 0.35, 0.5);
  return top;
}

// ------------------------------------------------------------------ prédio de apartamentos (2×2 células)

/** Quarteirão de aluguel: três prédios encostados na rua, uma ala lateral e o pátio atrás. */
function tenement(t: T, r: EpochStyle, s: ArchStyle, fine: boolean): number {
  const { body: b, accent: a } = t;
  yard(b, 1.92, "#a39a88");
  const floors =
    { france: 5, flanders: 4, central: 5, britain: 4, east: 3, med: 4 }[r] -
    (fine ? 0 : 1);
  const d = 1.05;
  const z = 1.15;
  // larguras e alturas desiguais: a rua não sai de uma régua só
  const cuts: [number, number, number][] =
    r === "flanders"
      ? [
          [-1.4, 0.78, 0],
          [-0.62, 0.78, -1],
          [0.16, 0.78, 0],
          [0.95, 0.8, 0],
        ]
      : r === "britain"
        ? [
            [-1.32, 0.96, 0],
            [-0.36, 0.96, 0],
            [0.6, 0.96, 0],
          ]
        : [
            [-1.15, 1.36, 0],
            [0.2, 1.34, r === "central" ? 0 : -1],
          ];
  let top = 0;
  cuts.forEach(([x, w, df], i) => {
    const p = r === "britain" ? s.p : (s.p + i) % (r === "flanders" ? 3 : 4);
    top = Math.max(
      top,
      rowHouse(t, r, {
        x,
        z,
        w,
        d,
        floors: Math.max(2, floors + df),
        fine,
        s: { f: i === 1 ? 1 - Math.min(1, s.f) : s.f, r: s.r, p },
        seed: i + s.p,
        shop: i === 0,
      }),
    );
  });
  // esquina e ala que desce a rua do lado, com janelas para fora e para o pátio
  const P =
    PAL[r][(s.p + (r === "britain" ? 0 : 2)) % (r === "flanders" ? 3 : 4)]!;
  const cx = r === "flanders" ? 1.52 : r === "britain" ? 1.45 : 1.33;
  const fh = 0.44;
  const hoods: readonly Hood[] =
    r === "med"
      ? ["none", "shutter"]
      : r === "britain" || r === "flanders"
        ? ["band"]
        : fine
          ? ["none", "flat", "none"]
          : ["none"];
  const cw =
    1.85 - (cx - (r === "flanders" ? 0.17 : r === "britain" ? 0.37 : 0.46));
  const wx = 1.85 - cw / 2;
  const wing = block(t, {
    x: wx,
    z: -0.32,
    w: cw,
    d: 1.9,
    floors: Math.max(2, floors - 1),
    fh,
    p: P,
    roof: r === "france" ? "mansard" : "hip",
    pitch: r === "med" || r === "east" ? 0.24 : 0.36,
    bays: 1,
    sideBays: 4,
    hoods,
    extra: r === "med" ? SHUTTER.med : P.trim,
    winW: 0.16,
    winH: 0.27,
    door: null,
    bands: fine,
  });
  // a esquina: mais alta que os vizinhos, com cunhais
  const corner = block(t, {
    x: wx,
    z,
    w: cw,
    d: d + 0.04,
    floors,
    fh,
    ground: 0.05,
    p: P,
    roof: r === "france" ? "mansard" : "hip",
    pitch: r === "med" || r === "east" ? 0.26 : 0.42,
    bays: cw > 0.7 ? 2 : 1,
    sideBays: 2,
    hoods,
    extra: r === "med" ? SHUTTER.med : P.trim,
    winW: 0.16,
    winH: 0.27,
    door: null,
    quoins: fine,
    rustic: fine && (r === "central" || r === "france"),
    back: false,
  });
  chimney(
    b,
    wx,
    wing.top - 0.16,
    -0.7,
    0.32,
    2,
    r === "med" || r === "east" ? P.wall : BRICK,
  );
  if (r === "central" && fine) {
    // torreão de esquina da foto: um andar a mais, cornija larga
    b.box(cw * 0.7, 0.36, 0.62, P.wall, [
      1.85 - cw * 0.35,
      corner.eave + 0.16,
      z + d / 2 - 0.29,
    ]);
    b.box(cw * 0.7 + 0.14, 0.05, 0.76, P.trim, [
      1.85 - cw * 0.35,
      corner.eave + 0.36,
      z + d / 2 - 0.29,
    ]);
    opening(
      t,
      { x: 1.85 - cw * 0.35, z: z + d / 2 + 0.02, face: "+z" },
      0,
      corner.eave + 0.18,
      0.14,
      0.14,
      "arch",
      P.trim,
      "",
    );
    opening(
      t,
      { x: 1.85, z: z + d / 2 - 0.29, face: "+x" },
      0,
      corner.eave + 0.18,
      0.14,
      0.14,
      "arch",
      P.trim,
      "",
    );
    hipRoof(b, cw * 0.7 + 0.12, 0.74, 0.3, P.roof, [
      1.85 - cw * 0.35,
      corner.eave + 0.385,
      z + d / 2 - 0.29,
    ]);
    top = Math.max(top, corner.eave + 0.7);
  }
  // pátio: galpão baixo, varal, bomba de água e árvores
  const p0 = PAL[r][s.p % 4]!;
  block(t, {
    x: -1.35,
    z: -1.35,
    w: 0.95,
    d: 0.7,
    floors: 1,
    fh: 0.42,
    p: { ...p0, wall: mix(p0.wall, BRICK, 0.35) },
    roof: "gable",
    pitch: 0.2,
    bays: 2,
    sideBays: 1,
    hoods: ["none"],
    winW: 0.14,
    winH: 0.16,
    door: "plain",
    doorBay: 0,
  });
  clothesline(b, a, -0.4, -0.35, 0.7);
  tree(b, -0.1, -1.25, 1.2, K.leaf, 0.05);
  tree(b, -1.45, -0.2, 1, K.leaf2, 0.05);
  b.cyl(0.03, 0.04, 0.26, IRON, [-0.75, 0.18, -0.9], undefined, 6);
  fence(b, "wall", [-1.86, -1.84], [1.2, -1.84], p0.base, 0.05);
  fence(b, "wall", [-1.86, -1.84], [-1.86, 0.6], p0.base, 0.05);
  return Math.max(top, corner.top);
}

// ------------------------------------------------------------------ entradas usadas pelo jogo

/** Casa ou residencial da época (`stage`: 1 e 2 = 1914; 3 em diante = 1939). */
export function epochHome(
  type: "house" | "residential",
  r: EpochStyle,
  stage: number,
  s: ArchStyle,
): { base: ModelLayers; height: number } {
  const t = layers();
  let height: number;
  if (type === "house") {
    yard(t.body, 0.92, stage === 1 ? K.lawnDark : K.lawn);
    height =
      stage <= 1
        ? cottage(t, r, s)
        : stage === 2
          ? townHouse(t, r, s)
          : suburban(t, r, s);
  } else height = stage <= 2 ? tenement(t, r, s, stage === 2) : estate(t, r, s);
  return { base: t.build(), height };
}

const lots = new Map<string, ModelLayers>();

/** Lote residencial do zoneamento: ocupa a frente toda da rua, então vizinhos formam fileira. */
export function epochLotModel(
  r: EpochStyle,
  variant: number,
  level: number,
  stage: number,
  back: boolean,
): ModelLayers {
  const v = ((variant % 4) + 4) % 4;
  const st = Math.max(1, Math.min(3, Math.round(stage)));
  const tall = level >= 2;
  const key = `${r}|${v}|${tall ? 2 : 1}|${st}|${back ? 1 : 0}`;
  const hit = lots.get(key);
  if (hit) return hit;
  const t = layers();
  const { body: b } = t;
  const s: ArchStyle = { f: v % 2, r: v >> 1, p: (v + (tall ? 1 : 0)) % 4 };
  const P = PAL[r][s.p]!;
  if (back) {
    // fundos: quintal murado com anexo baixo (z de −1 a −3)
    b.box(1.96, 0.04, 1.96, tall ? "#a39a88" : K.lawnDark, [0, 0.02, -2]);
    block(t, {
      x: v % 2 ? 0.45 : -0.45,
      z: -2.35,
      w: 0.95,
      d: 0.85,
      floors: tall ? 2 : 1,
      fh: 0.42,
      p: { ...P, wall: mix(P.wall, BRICK, 0.25) },
      roof: "gable",
      pitch: 0.24,
      bays: 2,
      sideBays: 1,
      hoods: ["none"],
      winW: 0.14,
      winH: 0.18,
      door: "plain",
      doorBay: 0,
    });
    tree(b, v % 2 ? -0.5 : 0.5, -1.7, 1, K.leaf, 0.04);
    clothesline(b, t.accent, v % 2 ? -0.5 : 0.5, -2.5, 0.5);
    for (const q of [-1, 1])
      fence(b, "wall", [q * 0.95, -1.05], [q * 0.95, -2.95], P.base, 0.04);
  } else {
    b.box(1.98, 0.04, 1.98, K.paving, [0, 0.02, 0]);
    if (st === 3) {
      if (tall) {
        // prédio liso dos anos 1930 encostado nos vizinhos
        const wall =
          r === "britain" || r === "flanders" ? P.wall : light(P.wall, 0.4);
        const k = block(t, {
          x: 0,
          z: -0.05,
          w: 1.96,
          d: 1.3,
          floors: 4,
          fh: 0.42,
          p: { ...P, wall, trim: "#e9e5da" },
          roof: "flat",
          pitch: 0.1,
          bays: 4,
          hoods: r === "med" ? ["none", "shutter"] : ["none"],
          extra: SHUTTER.med,
          blind: "x",
          winW: 0.26,
          winH: 0.2,
          door: "plain",
          doorBay: 1,
        });
        for (let f = 1; f < 4; f++) {
          put(
            b,
            k.front,
            0.73,
            0.08 + f * 0.42,
            0.1,
            0.46,
            0.035,
            0.2,
            "#e9e5da",
          );
          put(
            b,
            k.front,
            0.73,
            0.17 + f * 0.42,
            0.19,
            0.46,
            0.14,
            0.025,
            "#efebe0",
          );
        }
      } else suburban(t, r, s);
    } else if (tall) {
      const floors =
        { france: 4, flanders: 4, central: 4, britain: 3, east: 3, med: 3 }[r] +
        (st === 2 && v === 0 ? 1 : 0);
      if (r === "flanders" || r === "britain") {
        rowHouse(t, r, {
          x: -0.49,
          z: -0.05,
          w: 0.98,
          d: 1.3,
          floors,
          fine: st === 2,
          s,
          seed: v,
          shop: v === 1,
        });
        rowHouse(t, r, {
          x: 0.49,
          z: -0.05,
          w: 0.98,
          d: 1.3,
          floors: floors - (r === "flanders" ? 1 : 0),
          fine: st === 2,
          s: { ...s, p: r === "flanders" ? (s.p + 1) % 4 : s.p, f: 0 },
          seed: v + 1,
        });
      } else
        rowHouse(t, r, {
          x: 0,
          z: -0.05,
          w: 1.96,
          d: 1.3,
          floors,
          fine: st === 2,
          s,
          seed: v,
          shop: v % 2 === 1,
        });
    } else if (v === 3 || (r === "east" && st === 1)) {
      // uma casa solta com quintal quebra a fileira
      b.box(1.9, 0.02, 1.9, K.lawnDark, [0, 0.045, 0]);
      cottage(t, r, { ...s, f: 0 });
    } else {
      const two = r === "britain" || r === "flanders" || v === 0;
      const floors = st === 2 && r !== "britain" ? 3 : 2;
      if (two) {
        rowHouse(t, r, {
          x: -0.49,
          z: -0.12,
          w: 0.98,
          d: 1.1,
          floors: r === "east" ? 2 : floors,
          fine: st === 2,
          s,
          seed: v,
        });
        rowHouse(t, r, {
          x: 0.49,
          z: -0.12,
          w: 0.98,
          d: 1.1,
          floors: r === "britain" ? floors : 2,
          fine: st === 2,
          s: { f: 0, r: s.r, p: r === "britain" ? s.p : (s.p + 1) % 4 },
          seed: v + 1,
        });
      } else
        rowHouse(t, r, {
          x: 0,
          z: -0.12,
          w: 1.96,
          d: 1.1,
          floors: 2,
          fine: st === 2,
          s,
          seed: v,
          shop: v === 2,
        });
      if (r === "britain") {
        hedge(b, [-0.9, 0.84], [-0.1, 0.84], 0.14, 0.09, 0.04);
        hedge(b, [0.1, 0.84], [0.9, 0.84], 0.14, 0.09, 0.04);
      }
    }
  }
  const m = t.build();
  lots.set(key, m);
  return m;
}

export function disposeEpochLots(): void {
  for (const m of lots.values())
    for (const g of [m.body, m.accent, m.glass]) g.dispose();
  lots.clear();
}
