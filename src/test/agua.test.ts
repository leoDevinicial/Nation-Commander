import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WATER, disturbanceHeight, gerstnerOffset, shipsGlsl, wavesGlsl } from '../game/render/water/waves.ts';
import { WATER_FLASHES, WATER_SHIPS, WaterField } from '../game/render/water/WaterField.ts';
import { ShipFloat, FLOAT } from '../game/render/water/ShipFloat.ts';
import { WaterFx } from '../game/render/water/WaterFx.ts';
import type { FoamField, Stamp } from '../game/render/water/FoamField.ts';
import { groundHeightTexture, shoreTexture } from '../game/render/Water.ts';

/** Mar de 40×40 u: fundo a −0,9 (fundo, ondas inteiras) ou solo a `land` (raso), costa longe. */
function sea(o: { land?: number; waves?: boolean } = {}): WaterField {
  const f = new WaterField();
  const n = 21;
  const g = groundHeightTexture(new Array(n * n).fill(o.land ?? -0.9), n, n);
  const shore = shoreTexture({ width: 20, height: 20, terrain: new Array(400).fill(2) }, 2);
  f.attach({ W: 40, H: 40, wavesOn: o.waves ?? true, ground: g.texture, groundRes: g.res, shore });
  f.setMap({ width: 20, height: 20, cellSize: 2, terrain: new Array(400).fill(2) }, 2);
  f.time = 100;
  return f;
}

/** Espuma de mentira: só conta os carimbos. */
function foamSink(): { foam: FoamField; stamps: Stamp[] } {
  const stamps: Stamp[] = [];
  return { foam: { add: (s: Stamp) => (stamps.push(s), true) } as unknown as FoamField, stamps };
}

describe('água: modelo único das ondas (14/12)', () => {
  it('o GLSL das ondas sai das mesmas constantes que o jogo consulta', () => {
    const glsl = wavesGlsl();
    for (const w of WATER.waves) {
      const k = (Math.PI * 2) / w.length;
      expect(glsl).toContain(String(k));
      expect(glsl).toContain(String(Math.sqrt(WATER.gravity * k)));
      expect(glsl).toContain(String(w.amp));
    }
    expect(glsl.match(/ {4}gerstner\(vec2\(/g)?.length).toBe(WATER.waves.length);
  });

  it('a altura consultada é a do vértice desenhado (Gerstner com o deslocamento horizontal desfeito)', () => {
    const f = sea();
    const off = { x: 0, y: 0, z: 0 };
    let worst = 0;
    for (let i = 0; i < 60; i++) {
      // um vértice da malha em repouso e para onde a onda o leva, na escala do lugar
      const x0 = 8 + ((i * 7.3) % 22);
      const z0 = 8 + ((i * 3.7) % 22);
      f.time = 100 + i * 0.37;
      gerstnerOffset(x0, z0, f.time, f.waveScale(x0, z0), off);
      const h = f.height(x0 + off.x, z0 + off.z);
      worst = Math.max(worst, Math.abs(h - (WATER.level + off.y)));
    }
    expect(worst).toBeLessThan(0.002);
  });

  it('as ondas morrem no raso e crescem com a tempestade', () => {
    const deep = sea();
    const shallow = sea({ land: WATER.level - 0.02 });
    let a = 0;
    let b = 0;
    for (let i = 0; i < 40; i++) {
      deep.time = shallow.time = 100 + i * 0.21;
      a = Math.max(a, Math.abs(deep.height(20, 20) - WATER.level));
      b = Math.max(b, Math.abs(shallow.height(20, 20) - WATER.level));
    }
    expect(a).toBeGreaterThan(0.03);
    expect(b).toBeLessThan(0.002);
    const calm = deep.waveScale(20, 20);
    for (let i = 0; i < 400; i++) deep.setWeather(0, 1, 0.5);
    expect(deep.waveScale(20, 20)).toBeGreaterThan(calm * 1.8);
  });

  it('perturbação local: anel que se abre, some sozinho e tem vagas limitadas', () => {
    const f = sea();
    const def = WATER.disturbance.medium;
    expect(Math.abs(disturbanceHeight(0, 0.05, 0.1, def))).toBeGreaterThan(0);
    // a frente anda: perto do centro cedo, longe depois
    expect(Math.abs(disturbanceHeight(def.speed * 1, 1, 0.1, def))).toBeGreaterThan(Math.abs(disturbanceHeight(def.speed * 1 + 3, 1, 0.1, def)));
    expect(Math.abs(disturbanceHeight(2, 12, 0.1, def))).toBeLessThan(1e-4);
    for (let i = 0; i < 40; i++) f.disturb(5 + i * 0.5, 5, 'small', 0.05);
    expect(f.activeDisturbances().length).toBeLessThanOrEqual(WATER.maxDisturbances);
    f.time += 30;
    expect(f.activeDisturbances().length).toBe(0);
  });
});

describe('água: flutuação dos navios', () => {
  const run = (f: WaterField, fl: ShipFloat, secs: number, speed = 0, turn = 0, x0 = 20, z0 = 20) => {
    const dt = 1 / 60;
    let x = x0;
    let z = z0;
    let facing = 0;
    const out: { y: number; pitch: number; roll: number; surf: number; depth: number }[] = [];
    for (let t = 0; t < secs; t += dt) {
      f.time += dt;
      facing += turn * dt;
      x += Math.cos(facing) * speed * dt;
      z += Math.sin(facing) * speed * dt;
      const p = fl.update(dt, x, z, facing);
      out.push({ y: p.y, pitch: p.pitch, roll: p.roll, surf: f.height(x, z), depth: p.depth });
    }
    return out;
  };

  it('o casco acompanha a onda desenhada, sem descolar nem afundar', () => {
    const f = sea();
    const fl = new ShipFloat({ length: 2, beam: 0.6 }, false, f);
    const s = run(f, fl, 12).slice(120);
    const gap = Math.max(...s.map((p) => Math.abs(p.y - p.surf)));
    const heave = Math.max(...s.map((p) => p.y)) - Math.min(...s.map((p) => p.y));
    expect(heave).toBeGreaterThan(0.02);
    expect(gap).toBeLessThan(0.06);
  });

  it('casco grande mexe menos que barco pequeno, e nenhum passa dos limites', () => {
    const f = sea();
    const small = new ShipFloat({ length: 1.4, beam: 0.5 }, false, f);
    const big = new ShipFloat({ length: 8, beam: 2 }, false, f);
    const dt = 1 / 60;
    let ps = 0;
    let pb = 0;
    for (let t = 0; t < 15; t += dt) {
      f.time += dt;
      const a = small.update(dt, 20, 20, 0.3);
      const b = big.update(dt, 20, 20, 0.3);
      if (t > 2) {
        ps = Math.max(ps, Math.abs(a.pitch), Math.abs(a.roll));
        pb = Math.max(pb, Math.abs(b.pitch), Math.abs(b.roll));
      }
      expect(Math.abs(a.pitch)).toBeLessThanOrEqual(FLOAT.maxPitch);
      expect(Math.abs(a.roll)).toBeLessThanOrEqual(FLOAT.maxRoll);
    }
    expect(pb).toBeLessThan(ps * 0.6);
  });

  it('explosão perto mexe o casco; longe, não', () => {
    const calm = (d: number) => {
      const f = sea({ waves: false });
      f.uniforms.uSea.value = 0;
      const fl = new ShipFloat({ length: 2, beam: 0.6 }, false, f);
      run(f, fl, 2);
      f.disturb(20 + d, 20, 'large', 0.25);
      const s = run(f, fl, 3);
      return Math.max(...s.map((p) => Math.abs(p.y - WATER.level)));
    };
    expect(calm(2)).toBeGreaterThan(0.01);
    expect(calm(2)).toBeGreaterThan(calm(25) * 5);
  });

  it('submarino mergulha andando, volta à superfície parado e avisa as duas transições', () => {
    const f = sea();
    const calls: string[] = [];
    f.fx = { diving: () => calls.push('mergulho'), surfacing: () => calls.push('emersão'), bubbles: () => {}, stamp: () => {} } as unknown as WaterFx;
    const fl = new ShipFloat({ length: 3.8, beam: 0.6 }, true, f);
    run(f, fl, 2);
    expect(fl.submerged).toBe(0);
    const moving = run(f, fl, 6, 2.5);
    expect(moving.at(-1)!.depth).toBe(1);
    expect(moving.at(-1)!.y).toBeLessThan(WATER.level - FLOAT.sub.depth * 0.7);
    const stop = run(f, fl, 7, 0, 0, 40, 20);
    expect(stop.at(-1)!.depth).toBe(0);
    expect(calls).toEqual(['mergulho', 'emersão']);
  });

  it('esteira: espuma pelo caminho só andando; parado não deixa rastro novo', () => {
    const f = sea();
    const { foam, stamps } = foamSink();
    f.fx = new WaterFx(new THREE.Scene(), f, foam, null, 64);
    const fl = new ShipFloat({ length: 4, beam: 0.8 }, false, f);
    run(f, fl, 4, 3, 0.4, 10, 10);
    const moving = stamps.length;
    expect(moving).toBeGreaterThan(20);
    // a esteira fica atrás do navio, pelo caminho em curva (não numa reta fixa)
    const ang = stamps.map((s) => Math.atan2(s.z - 10, s.x - 10));
    expect(Math.max(...ang) - Math.min(...ang)).toBeGreaterThan(0.3);
    run(f, fl, 3, 0, 0, 30, 10);
    stamps.length = 0;
    run(f, fl, 3, 0, 0, 30, 10);
    // parado: só a água batendo no costado de vez em quando
    expect(stamps.length).toBeLessThan(5);
  });
});

describe('água: efeitos com limite', () => {
  it('borrifo e bolhas nunca passam da capacidade e somem sozinhos', () => {
    const f = sea();
    const { foam } = foamSink();
    const fx = new WaterFx(new THREE.Scene(), f, foam, null, 120);
    fx.setView(20, 20);
    for (let i = 0; i < 30; i++) {
      fx.surfaceBlast(20, 20, 2);
      fx.underwaterBlast(22, 20, 1.5);
      fx.splash(18, 20, 'large');
      fx.update(1 / 60);
      expect(fx.alive).toBeLessThanOrEqual(120);
    }
    for (let i = 0; i < 60 * 8; i++) {
      f.time += 1 / 60;
      fx.update(1 / 60);
    }
    expect(fx.alive).toBe(0);
    fx.dispose();
  });

  it('torpedo corre até o alvo e explode embaixo d’água', () => {
    const f = sea();
    const { foam, stamps } = foamSink();
    const fx = new WaterFx(new THREE.Scene(), f, foam, null, 120);
    let hit = false;
    fx.torpedo(5, 20, 25, 20, 1, () => (hit = true));
    for (let i = 0; i < 70; i++) {
      f.time += 1 / 60;
      fx.update(1 / 60);
    }
    expect(hit).toBe(true);
    expect(stamps.some((s) => s.x > 10 && s.x < 20)).toBe(true);
    expect(f.activeDisturbances().some((d) => d.def === WATER.disturbance.underwater)).toBe(true);
  });
});

describe('água: superfície, navios e impacto no mar (13/12)', () => {
  it('as ondas andam em grupos: a mesma onda é alta num lugar e baixa noutro', () => {
    const off = { x: 0, y: 0, z: 0 };
    let lo = Infinity;
    let hi = 0;
    for (let i = 0; i < 400; i++) {
      // amplitude local: o maior pico de altura num pequeno trecho de tempo
      let peak = 0;
      for (let j = 0; j < 24; j++) {
        gerstnerOffset((i % 20) * 9.1, Math.floor(i / 20) * 9.1, 100 + j * 0.21, 1, off);
        peak = Math.max(peak, Math.abs(off.y));
      }
      lo = Math.min(lo, peak);
      hi = Math.max(hi, peak);
    }
    expect(hi / lo).toBeGreaterThan(1.6);
  });

  it('o casco empurra a água só andando, com vagas limitadas e o mais perto da câmera primeiro', () => {
    const f = sea();
    f.viewX = 0;
    f.viewZ = 0;
    f.markShip(10, 10, 0, 3, 0.6, 0);
    f.endFrame();
    expect(f.uniforms.uShipCount.value).toBe(0);
    for (let i = 0; i < WATER_SHIPS + 5; i++) f.markShip(40 - i, 40 - i, 0, 3, 0.6, 3);
    f.markShip(1, 1, 0, 3, 0.6, 3);
    expect(f.uniforms.uShips.value.slice(0, WATER_SHIPS).some((v: THREE.Vector4) => v.x === 1 && v.y === 1)).toBe(true);
    f.endFrame();
    expect(f.uniforms.uShipCount.value).toBe(WATER_SHIPS);
    // sem pow() de base negativa (indefinido no GLSL: a deformação sumia)
    expect(shipsGlsl(WATER_SHIPS)).not.toMatch(/pow\(/);
  });

  it('impacto no mar: clarão na água, ondas de impacto e de recaída, espuma, peças com limite que somem', () => {
    const f = sea();
    const { foam, stamps } = foamSink();
    const fx = new WaterFx(new THREE.Scene(), f, foam, null, 200);
    fx.setView(20, 20);
    for (let i = 0; i < WATER_FLASHES + 2; i++) fx.strike(20, 20, 2.5);
    expect(f.uniforms.uFlash.value.filter((v: THREE.Vector4) => v.w > 0).length).toBe(WATER_FLASHES);
    expect(f.activeDisturbances().some((d) => d.def === WATER.disturbance.impact)).toBe(true);
    expect(stamps.length).toBeGreaterThan(6);
    let collapse = false;
    for (let i = 0; i < 60 * 14; i++) {
      f.time += 1 / 60;
      fx.update(1 / 60);
      expect(fx.alive).toBeLessThanOrEqual(200);
      collapse ||= f.activeDisturbances().some((d) => d.def === WATER.disturbance.collapse);
    }
    expect(collapse).toBe(true);
    expect(fx.alive).toBe(0);
    fx.dispose();
  });
});
