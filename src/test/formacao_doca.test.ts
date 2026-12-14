import { describe, expect, it } from "vitest";
import { formationSlots } from "../game/render/CitizenLayer.ts";
import {
  chooseBay,
  dockPose,
  TRUCK_HALF,
  type Dock,
  type DockMem,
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
  // QG 3×3 (células 12..14) com centro em (27, 27): terreno de 24 a 30; estrada chegando do leste na linha 13
  const road = Array.from({ length: 5 }, (_, k) => ({ x: 31 + k * CS, y: 27 }));
  const isRoad = (x: number, y: number) =>
    road.some((r) => Math.abs(r.x - x) < 0.5 && Math.abs(r.y - y) < 0.5);
  const inHq = (x: number, y: number) => x > 24 && x < 30 && y > 24 && y < 30;
  const hq: Dock = {
    x: 27,
    y: 27,
    half: 3,
    cell: CS,
    roads: road.filter((r) => r.x < 32),
    free: (x, y) => !isRoad(x, y) && !inHq(x, y),
  };

  it("a vaga fica ao lado da estrada, encostada no prédio e de frente para ele", () => {
    const bay = chooseBay(hq, 31, 27);
    // célula vizinha da estrada, na borda norte ou sul do prédio, fora do terreno dele
    expect(Math.abs(bay.x - 31) > 0.5 || Math.abs(bay.y - 27) > 0.5).toBe(true);
    const fx = bay.x + Math.cos(bay.heading) * TRUCK_HALF;
    const fy = bay.y + Math.sin(bay.heading) * TRUCK_HALF;
    expect(inHq(fx, fy)).toBe(false);
    expect(Math.max(Math.abs(fx - 27), Math.abs(fy - 27))).toBeCloseTo(3.08);
    expect(isRoad(bay.x, bay.y)).toBe(false);
  });

  it("sem chão livre, a vaga fica sobre a própria estrada", () => {
    const bay = chooseBay({ ...hq, free: () => false }, 31, 27);
    expect(bay.y).toBeCloseTo(27);
    expect(Math.cos(bay.heading)).toBeCloseTo(-1);
  });

  it("chega pela estrada, estaciona na vaga e sai de volta à estrada, sem salto", () => {
    const mem: DockMem = { bay: null };
    // simulação: desce a estrada até (31, 27), vai reto ao centro, volta e sobe a estrada
    const path: [number, number, number][] = [];
    for (let x = 39; x >= 27; x -= 0.02) path.push([x, 27, Math.PI]);
    for (let k = 0; k < 20; k++) path.push([27, 27, Math.PI]);
    for (let x = 27; x <= 39; x += 0.02) path.push([x, 27, 0]);
    let prev: { x: number; y: number; heading: number } | null = null;
    let maxStep = 0;
    let maxTurn = 0;
    let parked = false;
    for (const [x, y, h] of path) {
      const p = dockPose(x, y, h, hq, mem) ?? { x, y, heading: h };
      // nunca dentro do prédio (nem o para-choque)
      if (
        inHq(
          p.x + Math.cos(p.heading) * TRUCK_HALF * 0.7,
          p.y + Math.sin(p.heading) * TRUCK_HALF * 0.7,
        )
      )
        throw new Error(`dentro do prédio: sim ${x} ${h} desenho ${JSON.stringify(p)}`);
      if (
        mem.bay &&
        Math.abs(p.x - mem.bay.x) < 1e-6 &&
        Math.abs(p.y - mem.bay.y) < 1e-6
      )
        parked = true;
      if (prev) {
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
      }
      prev = p;
    }
    expect(parked).toBe(true);
    expect(maxStep).toBeLessThan(0.2);
    expect(maxTurn).toBeLessThan(0.25);
  });
});
