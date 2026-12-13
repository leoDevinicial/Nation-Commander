import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EXPLOSIONS, airExplosion, buildingExplosion, vehicleExplosion } from '../game/render/vfx/explosions.ts';
import { ParticleField } from '../game/render/vfx/ParticleField.ts';
import { FLARE_PRESETS, LensFlares, MAX_FLARES, hexAlpha } from '../game/render/vfx/LensFlares.ts';
import { heatSources, projectHeat, addHeat, stepHeat, MAX_HEAT } from '../game/render/vfx/heat.ts';
import { wind } from '../game/render/vfx/wind.ts';

const base = { r: 1, g: 1, b: 1, alpha: 1, s0: 1, s1: 1, windK: 0, spin: 0, rot: 0 };

/** Posição desenhada da partícula `i` (atributo `aP`). */
function drawn(f: ParticleField, i = 0): THREE.Vector4 {
  const a = f.mesh.geometry.getAttribute('aP') as THREE.InstancedBufferAttribute;
  return new THREE.Vector4(a.getX(i), a.getY(i), a.getZ(i), a.getW(i));
}

describe('VFX: presets de explosão (13/12)', () => {
  it('cada categoria tem preset próprio, e eles não são cópias um do outro', () => {
    const names = [
      'building_s',
      'building_m',
      'building_l',
      'vehicle_l',
      'vehicle_h',
      'rocket_vehicle',
      'salvo',
      'bazooka',
      'air_drone',
      'air_uav',
      'air_plane',
      'air_bomber',
      'air_crash',
    ] as const;
    const seen = new Set<string>();
    for (const n of names) {
      expect(EXPLOSIONS[n], n).toBeDefined();
      const key = JSON.stringify(EXPLOSIONS[n]);
      expect(seen.has(key), n).toBe(false);
      seen.add(key);
    }
  });

  it('o tamanho do prédio escolhe pequeno, médio ou grande', () => {
    expect(buildingExplosion(1.5)).toBe('building_s');
    expect(buildingExplosion(3)).toBe('building_m');
    expect(buildingExplosion(5)).toBe('building_l');
  });

  it('veículos, lança-foguetes e aeronaves têm o seu preset', () => {
    expect(vehicleExplosion('rocket_artillery')).toBe('rocket_vehicle');
    expect(vehicleExplosion('tank')).toBe('vehicle_h');
    expect(vehicleExplosion('jeep')).toBe('vehicle_l');
    expect(airExplosion('drone')).toBe('air_drone');
    expect(airExplosion('recon')).toBe('air_uav');
    expect(airExplosion('bomber')).toBe('air_bomber');
    expect(airExplosion('fighter')).toBe('air_plane');
  });

  it('prédios e veículos deixam fogo depois; drone e bazuca não', () => {
    for (const n of ['building_s', 'building_m', 'building_l', 'vehicle_l', 'vehicle_h', 'rocket_vehicle'] as const) expect(EXPLOSIONS[n]!.residual, n).toBeDefined();
    expect(EXPLOSIONS.bazooka!.residual).toBeUndefined();
    expect(EXPLOSIONS.air_drone!.residual).toBeUndefined();
    // ruína de prédio grande queima mais que a de um pequeno
    expect(EXPLOSIONS.building_l!.residual!.life).toBeGreaterThan(EXPLOSIONS.building_s!.residual!.life);
  });
});

describe('VFX: campo de partículas', () => {
  it('espera o atraso, vive a vida e some', () => {
    const f = new ParticleField('smoke', 8);
    f.emit({ ...base, x: 0, y: 1, z: 0, life: 1, delay: 0.5 });
    f.update(0.25, 0);
    expect(f.count).toBe(1);
    // ainda no atraso: não desenha
    expect(drawn(f).w).toBe(0);
    f.update(0.5, 0);
    expect(drawn(f).w).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) f.update(0.1, 0);
    expect(f.count).toBe(0);
    f.dispose();
  });

  it('cheio, a nova toma o lugar de uma que está acabando (nunca passa da capacidade)', () => {
    const f = new ParticleField('fire', 4);
    for (let i = 0; i < 10; i++) f.emit({ ...base, x: i, y: 0, z: 0, life: 2 });
    expect(f.count).toBe(4);
    f.dispose();
  });

  it('o movimento não depende da taxa de quadros', () => {
    const saved = { ...wind };
    wind.speed = 0;
    const run = (fps: number): THREE.Vector4 => {
      const f = new ParticleField('smoke', 2);
      f.emit({ ...base, x: 0, y: 1, z: 0, vx: 3, vy: 2, life: 5, drag: 1.4, lift: 0.5 });
      for (let i = 0; i < fps; i++) f.update(1 / fps, i / fps);
      const p = drawn(f);
      f.dispose();
      return p;
    };
    const a = run(30);
    const b = run(144);
    expect(Math.abs(a.x - b.x)).toBeLessThan(0.08);
    expect(Math.abs(a.y - b.y)).toBeLessThan(0.08);
    Object.assign(wind, saved);
  });
});

describe('VFX: ar quente', () => {
  it('projeta no máximo MAX_HEAT fontes e esvazia a lista', () => {
    const cam = new THREE.PerspectiveCamera(40, 2, 0.5, 600);
    cam.position.set(0, 10, 15);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    for (let i = 0; i < 10; i++) heatSources.push({ x: i - 5, y: 1, z: 0, radius: 1.5, strength: 0.5 });
    const out = Array.from({ length: MAX_HEAT }, () => new THREE.Vector4());
    expect(projectHeat(cam, 2, out)).toBe(MAX_HEAT);
    expect(heatSources.length).toBe(0);
  });

  it('o calor da explosão se apaga sozinho', () => {
    addHeat(0, 0, 0, 2, 1, 1);
    stepHeat(0.5);
    expect(heatSources.length).toBeGreaterThan(0);
    heatSources.length = 0;
    stepHeat(0.6);
    expect(heatSources.length).toBe(0);
  });
});

describe('VFX: flare dos lançamentos', () => {
  const cam = new THREE.PerspectiveCamera(40, 2, 0.5, 600);
  cam.position.set(0, 10, 20);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  const at = new THREE.Vector3(0, 1, 0);

  it('silo e espaço são presets diferentes (cor, reflexos, ritmo)', () => {
    expect(FLARE_PRESETS.silo.glare.color).not.toBe(FLARE_PRESETS.space.glare.color);
    expect(FLARE_PRESETS.space.ghosts.length).toBeGreaterThan(FLARE_PRESETS.silo.ghosts.length);
    expect(FLARE_PRESETS.space.release).toBeLessThan(FLARE_PRESETS.silo.release);
    expect(FLARE_PRESETS.space.ring).toBeDefined();
    // o reflexo é um hexágono: cheio perto do centro, vazio fora
    expect(hexAlpha(0.2, 0)).toBeGreaterThan(0.3);
    expect(hexAlpha(0.49, 0.49)).toBe(0);
  });

  it('acende com a fonte, nunca fica ligado sem renovação e respeita a oclusão', () => {
    const scene = new THREE.Scene();
    const fl = new LensFlares(scene);
    for (let i = 0; i < 20; i++) {
      fl.feed('silo:1', 'silo', at, 1);
      fl.update(1 / 60, cam, 1);
    }
    expect(fl.levelOf('silo:1')).toBeGreaterThan(0.5);
    // a fonte para de ser renovada: some em menos de 2 s
    for (let i = 0; i < 120; i++) fl.update(1 / 60, cam, 1);
    expect(fl.active).toBe(0);
    // tapada: não acende
    fl.occluder = () => true;
    for (let i = 0; i < 30; i++) {
      fl.feed('space:2', 'space', at, 1);
      fl.update(1 / 60, cam, 0);
    }
    expect(fl.levelOf('space:2')).toBeLessThan(0.05);
    // atrás da câmera: não acende
    fl.occluder = null;
    for (let i = 0; i < 30; i++) {
      fl.feed('space:3', 'space', new THREE.Vector3(0, 10, 40), 1);
      fl.update(1 / 60, cam, 0);
    }
    expect(fl.levelOf('space:3')).toBeLessThan(0.05);
    fl.dispose();
  });

  it('no máximo MAX_FLARES fontes ao mesmo tempo', () => {
    const fl = new LensFlares(new THREE.Scene());
    for (let i = 0; i < MAX_FLARES + 3; i++) fl.feed(`k${i}`, 'silo', at, 0.5);
    fl.update(1 / 60, cam, 1);
    expect(fl.active).toBeLessThanOrEqual(MAX_FLARES);
    fl.dispose();
  });
});
