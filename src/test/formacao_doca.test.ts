import { describe, expect, it } from "vitest";
import { formationSlots } from "../game/render/CitizenLayer.ts";
import {
  bayPoint,
  dockPose,
  TRUCK_HALF,
  type Dock,
  type DockSide,
} from "../game/render/caravanDock.ts";

const CS = 2;
/** Quartel 2×2 nas células (10..11, 10..11). */
const barracks = { cx: 10, cy: 10, size: 2, x: 11 * CS, y: 11 * CS };
const occupied =
  (cells: [number, number, number, number][]) => (cx: number, cy: number) =>
    !cells.some(
      ([x0, y0, x1, y1]) => cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1,
    );
const cellOf = (v: { x: number; y: number }) =>
  [Math.floor(v.x / CS), Math.floor(v.y / CS)] as const;

describe("formação dos recrutas", () => {
  it("chão livre: fileiras na frente do quartel (+y), de frente para ele", () => {
    const free = occupied([[10, 10, 11, 11]]);
    const slots = formationSlots(barracks, CS, free);
    expect(slots).toHaveLength(40);
    for (const s of slots.slice(0, 5)) {
      expect(s.pos.y).toBeGreaterThan(barracks.y + CS);
      expect(s.heading).toBeCloseTo(-Math.PI / 2);
    }
  });

  it("prédio colado na frente: ninguém pisa nele, e a formação vai para um lado livre", () => {
    // quartel em 10..11 e um prédio 3×3 logo abaixo (12..14), cobrindo toda a frente
    const blocks: [number, number, number, number][] = [
      [10, 10, 11, 11],
      [9, 12, 13, 14],
    ];
    const free = occupied(blocks);
    const slots = formationSlots(barracks, CS, free);
    expect(slots.length).toBeGreaterThanOrEqual(30);
    for (const s of slots) {
      for (const [ox, oy] of [
        [0, 0],
        [-0.3, -0.3],
        [0.3, 0.3],
      ]) {
        const [cx, cy] = cellOf({ x: s.pos.x + ox!, y: s.pos.y + oy! });
        expect(free(cx, cy), `${s.pos.x},${s.pos.y}`).toBe(true);
      }
    }
    // o primeiro lugar não está do lado bloqueado (+y)
    expect(slots[0]!.pos.y).toBeLessThan(barracks.y + CS);
  });

  it("cercado por todos os lados: um lugar na porta (nunca lista vazia)", () => {
    const slots = formationSlots(barracks, CS, () => false);
    expect(slots).toHaveLength(1);
  });
});

describe("doca de carga das caravanas", () => {
  // QG 3×3 com centro em (30, 30): terreno de 27..33
  const hq: Dock = { x: 30, y: 30, half: 3, cell: CS };

  it("a vaga fica na estrada colada ao prédio: o caminhão inteiro fora do terreno dele", () => {
    for (const u of [
      { ux: 0, uy: 1 },
      { ux: -1, uy: 0 },
      { ux: Math.SQRT1_2, uy: Math.SQRT1_2 },
    ]) {
      const p = bayPoint(hq, u);
      // para-choque da frente (a ponta mais perto do prédio)
      const fx = p.x - u.ux * TRUCK_HALF;
      const fy = p.y - u.uy * TRUCK_HALF;
      const cheb = Math.max(Math.abs(fx - 30), Math.abs(fy - 30));
      expect(cheb).toBeGreaterThan(hq.half);
      expect(cheb).toBeLessThan(hq.half + 0.2);
    }
  });

  it("dentro do prédio o caminhão é desenhado na vaga, de frente para a porta; fora, segue a simulação", () => {
    const mem: { side: DockSide | null } = { side: null };
    // chegando pela estrada de baixo (+y), rumo para o centro
    expect(dockPose(30, 40, -Math.PI / 2, hq, mem)).toBeNull();
    const a = dockPose(30, 33, -Math.PI / 2, hq, mem)!;
    expect(a.x).toBeCloseTo(30);
    expect(a.y).toBeCloseTo(34.4);
    expect(a.heading).toBeCloseTo(-Math.PI / 2);
    // no centro (descarregando, rumo 0 da simulação): continua na vaga, sem girar
    const c = dockPose(30, 30, 0, hq, mem)!;
    expect(c.x).toBeCloseTo(30);
    expect(c.y).toBeCloseTo(34.4);
    expect(c.heading).toBeCloseTo(-Math.PI / 2);
  });

  it("na saída dá ré girando e termina na vaga, apontando para a estrada (sem salto)", () => {
    const mem: { side: DockSide | null } = { side: { ux: 0, uy: 1 } };
    let prev = dockPose(30, 30, Math.PI / 2, hq, mem)!;
    let maxStep = 0;
    for (let k = 1; k <= 40; k++) {
      const y = 30 + (4.4 * k) / 40;
      const p = dockPose(30, y, Math.PI / 2, hq, mem)!;
      maxStep = Math.max(
        maxStep,
        Math.hypot(p.x - prev.x, p.y - prev.y),
        Math.abs(p.heading - prev.heading),
      );
      prev = p;
    }
    expect(prev.x).toBeCloseTo(30);
    expect(prev.y).toBeCloseTo(34.4);
    expect(Math.cos(prev.heading - Math.PI / 2)).toBeCloseTo(1);
    // passos pequenos: nenhum salto de posição nem de rumo
    expect(maxStep).toBeLessThan(0.2);
  });

  it("baia ao lado da estrada: o caminhão sai da pista, estaciona fora dela e volta, sem salto", () => {
    const side: Dock = { ...hq, free: (x) => x < 29 }; // só o lado oeste da estrada é livre
    const mem: { side: DockSide | null } = { side: null };
    const pose = (y: number, h: number) =>
      dockPose(30, y, h, side, mem) ?? { x: 30, y, heading: h };
    let prev = pose(42, -Math.PI / 2);
    let maxStep = 0;
    let maxTurn = 0;
    const walk = (y: number, h: number) => {
      const p = pose(y, h);
      maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.y - prev.y));
      maxTurn = Math.max(
        maxTurn,
        Math.abs(
          Math.atan2(
            Math.sin(p.heading - prev.heading),
            Math.cos(p.heading - prev.heading),
          ),
        ),
      );
      prev = p;
      return p;
    };
    for (let y = 42; y >= 30; y -= 0.02) walk(y, -Math.PI / 2);
    // estacionado fora da pista (meia pista + meio caminhão), do lado livre, de frente para a porta
    expect(mem.side!.lat).toBe(1);
    expect(prev.x).toBeLessThan(30 - CS / 2 - 0.5);
    expect(Math.cos(prev.heading + Math.PI / 2)).toBeCloseTo(1);
    for (let y = 30; y <= 42; y += 0.02) walk(y, Math.PI / 2);
    // de volta à estrada, seguindo a simulação
    expect(prev.x).toBeCloseTo(30);
    expect(maxStep).toBeLessThan(0.2);
    expect(maxTurn).toBeLessThan(0.15);
  });

  it("sem chão livre ao lado, a vaga continua sobre a estrada", () => {
    const mem: { side: DockSide | null } = { side: null };
    const p = dockPose(
      30,
      33,
      -Math.PI / 2,
      { ...hq, free: () => false },
      mem,
    )!;
    expect(p.x).toBeCloseTo(30);
  });
});
