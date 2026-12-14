import { describe, expect, it } from 'vitest';
import { unitModel } from '../game/render/models/unitModels.ts';
import { contactsFor, FLAT_GROUND, PIVOT_GAIN, VEHICLE_PROFILES, VehicleMotion, vehicleClass, type VehicleClass, type VehicleGround } from '../game/render/vehicleMotion.ts';
import type { UnitType } from '../../shared/sim/config.ts';

/** Todos os veículos motorizados em cada era em que o modelo muda (14/12, `docs/VEICULOS_ANIMACAO.md`). */
const ROSTER: [UnitType, number][] = [
  ['tank', 1],
  ['mbt', 1],
  ['mbt', 4],
  ['apc', 1],
  ['artillery', 1],
  ['artillery', 4],
  ['rocket_artillery', 1],
  ['rocket_artillery', 4],
  ['mobile_aa', 1],
  ['mobile_aa', 4],
  ['ciws', 1],
];

function motionFor(type: UnitType, era: number): VehicleMotion {
  const m = unitModel(type, era);
  const contacts = m.motion.wheels.filter((w) => w.kind !== 'drive').flatMap((w) => w.at.map((a) => ({ x: a[0], z: a[2] })));
  const prof = VEHICLE_PROFILES[vehicleClass(type, era)!];
  return new VehicleMotion(prof, contactsFor(contacts, prof.steerAxles), m.motion.treads?.gauge ?? 0);
}

/** Chão plano de asfalto (sem o relevo miúdo da terra): mede só a resposta à aceleração e à curva. */
const ROAD: VehicleGround = { height: () => 0, surface: () => 'road' };

/** Anda `secs` segundos a 60 quadros por segundo com a posição dada por `at(t)` e o rumo `heading(t)`. */
function drive(vm: VehicleMotion, secs: number, at: (t: number) => [number, number], heading: (t: number) => number, ground: VehicleGround = FLAT_GROUND, t0 = 0, moving = true, record?: (t: number) => void): void {
  const dt = 1 / 60;
  for (let t = t0; t < t0 + secs - 1e-9; t += dt) {
    const [x, z] = at(t + dt);
    vm.step(dt, x, z, heading(t + dt), moving, ground);
    record?.(t + dt);
  }
}

describe('veículos: estrutura dos modelos', () => {
  it('cada veículo tem perfil próprio e o tipo de tração do modelo (esteira ↔ rodas)', () => {
    for (const [type, era] of ROSTER) {
      const cls = vehicleClass(type, era);
      expect(cls, `${type}@${era}`).not.toBeNull();
      const m = unitModel(type, era);
      expect(VEHICLE_PROFILES[cls!].drive, `${type}@${era}`).toBe(m.motion.treads ? 'tracks' : 'wheels');
    }
    expect(vehicleClass('infantry')).toBeNull();
    expect(vehicleClass('frigate')).toBeNull();
  });

  it('nenhuma classe repete o perfil de outra', () => {
    const seen = new Map<string, VehicleClass>();
    for (const [cls, p] of Object.entries(VEHICLE_PROFILES) as [VehicleClass, (typeof VEHICLE_PROFILES)[VehicleClass]][]) {
      const key = JSON.stringify(p);
      expect(seen.get(key), `${cls} igual a ${seen.get(key)}`).toBeUndefined();
      seen.set(key, cls);
    }
  });

  it('rodas de apoio, motriz e tensora são peças animadas com o pivô no eixo, uma por lado', () => {
    for (const [type, era] of ROSTER) {
      const m = unitModel(type, era);
      if (!m.motion.treads) {
        const tires = m.motion.wheels.filter((w) => w.kind === 'tire').flatMap((w) => w.at);
        expect(tires.length, `${type}@${era}`).toBeGreaterThanOrEqual(6);
        // pares simétricos: cada roda de um lado tem a do outro
        for (const a of tires) expect(tires.some((b) => Math.abs(b[0] - a[0]) < 1e-6 && Math.abs(b[2] + a[2]) < 1e-6), `${type}@${era}`).toBe(true);
        continue;
      }
      expect(m.motion.treads.links.map((l) => Math.sign(l.z)).sort(), `${type}@${era}`).toEqual([-1, 1]);
      const road = m.motion.wheels.filter((w) => w.kind === 'road').flatMap((w) => w.at);
      expect(road.filter((a) => a[2] > 0).length, `${type}@${era}`).toBe(road.filter((a) => a[2] < 0).length);
      expect(road.length, `${type}@${era}`).toBeGreaterThanOrEqual(10);
      const drive = m.motion.wheels.filter((w) => w.kind === 'drive').flatMap((w) => w.at);
      expect(drive.length, `${type}@${era}`).toBe(4);
      // a geometria de cada roda está centrada no próprio eixo (gira no lugar, não em volta do casco)
      for (const w of m.motion.wheels) {
        w.geo.computeBoundingBox();
        const b = w.geo.boundingBox!;
        expect(Math.abs((b.max.x + b.min.x) / 2), `${type}@${era} ${w.kind}`).toBeLessThan(0.01);
        expect(Math.abs((b.max.y + b.min.y) / 2), `${type}@${era} ${w.kind}`).toBeLessThan(0.01);
      }
    }
  });
});

describe('veículos: movimento', () => {
  it('rumo com inércia: não vira no quadro e respeita o giro máximo da classe (giro do motorista)', () => {
    for (const [type, era] of ROSTER) {
      const vm = motionFor(type, era);
      vm.place(0, 0, 0, FLAT_GROUND);
      let maxRate = 0;
      let prev = 0;
      drive(vm, 3, () => [0, 0], () => Math.PI / 2, FLAT_GROUND, 0, false, () => {
        maxRate = Math.max(maxRate, Math.abs(vm.pose.yaw - prev) * 60);
        prev = vm.pose.yaw;
      });
      expect(maxRate, `${type}@${era}`).toBeLessThanOrEqual(vm.profile.yawRate * PIVOT_GAIN + 1e-6);
      expect(Math.abs(vm.pose.yaw - Math.PI / 2), `${type}@${era}`).toBeLessThan(0.01);
    }
  });

  it('esteira: no giro no lugar os dois lados andam em sentidos opostos; em reta, juntos', () => {
    const vm = motionFor('mbt', 1);
    vm.place(0, 0, 0, FLAT_GROUND);
    drive(vm, 1, () => [0, 0], () => 1);
    expect(vm.pose.travelPos * vm.pose.travelNeg).toBeLessThan(0);
    const a = motionFor('mbt', 1);
    a.place(0, 0, 0, FLAT_GROUND);
    drive(a, 3, (t) => [Math.min(6, t * 3), 0], () => 0);
    expect(Math.abs(a.pose.travelPos - a.pose.travelNeg)).toBeLessThan(1e-6);
    expect(a.pose.travelPos).toBeGreaterThan(5);
  });

  it('acelerar afunda a traseira, frear mergulha a frente, e o chassi assenta sem passar do limite', () => {
    for (const [type, era] of ROSTER) {
      const vm = motionFor(type, era);
      vm.place(0, 0, 0, ROAD);
      // arranca (0 → 3 u/s em 0,5 s), anda, freia em 0,4 s e para
      const x = (t: number): number => (t < 0.5 ? 3 * t * t : t < 2 ? 0.75 + 3 * (t - 0.5) : t < 2.4 ? 5.25 + 3 * (t - 2) - 3.75 * (t - 2) ** 2 : 5.25 + 1.2 - 0.6);
      let maxUp = 0;
      let maxDown = 0;
      let maxAbs = 0;
      drive(vm, 6, (t) => [x(t), 0], () => 0, ROAD, 0, true, (t) => {
        if (t < 1) maxUp = Math.max(maxUp, vm.pose.pitch);
        if (t > 2 && t < 3) maxDown = Math.min(maxDown, vm.pose.pitch);
        maxAbs = Math.max(maxAbs, Math.abs(vm.pose.pitch));
      });
      expect(maxUp, `${type}@${era} arranque`).toBeGreaterThan(0.004);
      expect(maxDown, `${type}@${era} frenagem`).toBeLessThan(-0.004);
      expect(maxAbs, `${type}@${era}`).toBeLessThanOrEqual(vm.profile.maxPitch + 0.01);
      // parado há 3,6 s: assentado (só a vibração do motor, que não entra na pose)
      expect(Math.abs(vm.pose.pitch), `${type}@${era} assentado`).toBeLessThan(0.002);
    }
  });

  it('o pesado responde mais devagar que o leve (MBT × blindado sobre rodas)', () => {
    const peak = (type: UnitType): number => {
      const vm = motionFor(type, 1);
      vm.place(0, 0, 0, FLAT_GROUND);
      let first = -1;
      let best = 0;
      drive(vm, 1.5, (t) => [Math.min(3, t * 6) * t, 0], () => 0, FLAT_GROUND, 0, true, (t) => {
        if (vm.pose.pitch > best) {
          best = vm.pose.pitch;
          first = t;
        }
      });
      return first;
    };
    expect(peak('mbt')).toBeGreaterThan(peak('apc'));
  });

  it('na curva o chassi inclina para fora e as rodas da frente esterçam para o lado da curva', () => {
    const vm = motionFor('apc', 1);
    vm.place(0, 0, 0, ROAD);
    // círculo de raio 4 no sentido do rumo crescente
    const R = 4;
    const w = 0.6;
    drive(vm, 4, (t) => [R * Math.sin(w * t), R * (1 - Math.cos(w * t))], (t) => w * t, ROAD);
    expect(vm.pose.steer).toBeGreaterThan(0.05);
    // curva para o lado +z: o lado de fora (−z) desce, rolagem negativa nesta convenção
    expect(vm.pose.roll).toBeLessThan(-0.003);
    const straight = motionFor('apc', 1);
    straight.place(0, 0, 0, ROAD);
    drive(straight, 3, (t) => [t * 3, 0], () => 0, ROAD);
    expect(Math.abs(straight.pose.steer)).toBeLessThan(1e-6);
    expect(Math.abs(straight.pose.roll)).toBeLessThan(0.002);
  });

  it('esteiras não esterçam', () => {
    const vm = motionFor('tank', 1);
    vm.place(0, 0, 0, FLAT_GROUND);
    drive(vm, 3, (t) => [4 * Math.sin(0.6 * t), 4 * (1 - Math.cos(0.6 * t))], (t) => 0.6 * t);
    expect(vm.pose.steer).toBe(0);
  });

  it('na rampa acompanha o chão (arfagem do declive, sem flutuar nem enterrar)', () => {
    const slope = 0.08;
    const ramp: VehicleGround = { height: (x) => x * slope, surface: () => 'road' };
    for (const [type, era] of ROSTER) {
      const vm = motionFor(type, era);
      vm.place(0, 0, 0, ramp);
      drive(vm, 4, (t) => [t * 2, 0], () => 0, ramp);
      expect(vm.pose.pitch, `${type}@${era}`).toBeCloseTo(Math.atan(slope), 2);
      // a mola da altura vem um pouco atrás do chão que sobe (poucos centímetros)
      // (no ponto desenhado: o veículo vem um pouco atrás da posição da simulação)
      expect(Math.abs(vm.pose.y - vm.pose.x * slope), `${type}@${era}`).toBeLessThan(0.03);
    }
  });

  it('ordem para o lado: vira e anda para a frente, sem ser arrastado de lado, e chega na posição real', () => {
    for (const [type, era] of ROSTER) {
      const vm = motionFor(type, era);
      vm.place(0, 0, 0, FLAT_GROUND);
      // a simulação sai na hora a 3 u/s para +z (90° do rumo do veículo) e para em z = 6
      const at = (t: number): [number, number] => [0, Math.min(6, t * 3)];
      let px = 0;
      let pz = 0;
      let side = 0;
      let total = 0;
      let maxLag = 0;
      drive(vm, 6, at, () => Math.PI / 2, FLAT_GROUND, 0, true, (t) => {
        const dx = vm.pose.x - px;
        const dz = vm.pose.z - pz;
        px = vm.pose.x;
        pz = vm.pose.z;
        // parte do andado que é de lado em relação à frente desenhada
        side += Math.abs(-dx * Math.sin(vm.pose.yaw) + dz * Math.cos(vm.pose.yaw));
        total += Math.hypot(dx, dz);
        const [x, z] = at(t);
        maxLag = Math.max(maxLag, Math.hypot(x - vm.pose.x, z - vm.pose.z));
      });
      expect(side / total, `${type}@${era} de lado`).toBeLessThan(0.15);
      expect(maxLag, `${type}@${era} folga`).toBeLessThan(3.5);
      expect(Math.hypot(vm.pose.x, vm.pose.z - 6), `${type}@${era} chegou`).toBeLessThan(0.15);
      expect(Math.abs(vm.pose.yaw - Math.PI / 2), `${type}@${era} rumo`).toBeLessThan(0.05);
    }
  });

  it('parado atirando e empurrado pelos vizinhos: ajeita no lugar, sem girar nem dar voltas', () => {
    for (const [type, era] of ROSTER) {
      const vm = motionFor(type, era);
      vm.place(0, 0, 0.4, FLAT_GROUND);
      // a simulação fica parada, mas a cada meio segundo um empurrão de até 0,5 desloca a unidade para um lado qualquer
      let seed = 7;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let jx = 0;
      let jz = 0;
      let next = 0;
      let turned = 0;
      let prev = vm.pose.yaw;
      drive(vm, 10, (t) => {
        if (t >= next) {
          next = t + 0.5;
          const a = r() * Math.PI * 2;
          const d = r() * 0.5;
          jx = Math.cos(a) * d;
          jz = Math.sin(a) * d;
        }
        return [jx, jz];
      }, () => 0.4, FLAT_GROUND, 0, false, () => {
        turned += Math.abs(Math.atan2(Math.sin(vm.pose.yaw - prev), Math.cos(vm.pose.yaw - prev)));
        prev = vm.pose.yaw;
      });
      expect(turned, `${type}@${era} giro total`).toBeLessThan(0.3);
      expect(Math.abs(vm.pose.yaw - 0.4), `${type}@${era} rumo`).toBeLessThan(0.05);
    }
  });

  it('saída da fábrica: nasce atrás do portão, sai em linha reta, contorna a quina e chega no lugar da simulação', () => {
    // fábrica com centro em (0, 0), meia largura 2; portão em x = −0,575 na face +z (espera 0,8 s o portão subir)
    const spawn: [number, number] = [3, 1];
    for (const [type, era] of ROSTER) {
      const vm = motionFor(type, era);
      vm.rollOut(-0.575, 1.5 - 1.65, Math.PI / 2, [{ x: -0.575, z: 3.5 }, { x: 3.2, z: 3.5 }], 2, FLAT_GROUND, 0.8);
      let leftDoor = false;
      let maxSide = 0;
      let inside = 0;
      drive(vm, 12, () => spawn, () => 0, FLAT_GROUND, 0, true, () => {
        const { x, z } = vm.pose;
        // pelo portão: em linha reta (rumo +z, x parado) até sair da laje
        if (vm.rollingOut && !leftDoor && z < 2) maxSide = Math.max(maxSide, Math.abs(x + 0.575), Math.abs(vm.pose.yaw - Math.PI / 2));
        else leftDoor = true;
        // nunca atravessa o anexo da direita nem a quina (x > 0,55 dentro do prédio)
        if (x > 0.6 && z < 1.6 && z > -1.6 && x < 2.2) inside++;
      });
      expect(leftDoor, `${type}@${era}`).toBe(true);
      expect(maxSide, `${type}@${era} reto no portão`).toBeLessThan(0.02);
      expect(inside, `${type}@${era} atravessou o anexo`).toBe(0);
      expect(vm.rollingOut).toBe(false);
      expect(Math.hypot(vm.pose.x - spawn[0], vm.pose.z - spawn[1]), `${type}@${era} chegou`).toBeLessThan(0.15);
    }
  });

  it('na lama afunda um pouco e levanta respingo; parado não solta poeira', () => {
    const mud: VehicleGround = { height: () => -0.08, surface: () => 'mud' };
    const vm = motionFor('apc', 1);
    vm.place(0, 0, 0, mud);
    drive(vm, 3, (t) => [t * 3, 0], () => 0, mud);
    expect(vm.pose.y).toBeLessThan(-0.08);
    expect(vm.dustDue).toBeGreaterThan(1);
    const still = motionFor('mbt', 1);
    still.place(0, 0, 0, FLAT_GROUND);
    drive(still, 3, () => [0, 0], () => 0, FLAT_GROUND, 0, false);
    expect(still.dustDue).toBe(0);
  });

  it('suspensão: cada roda segue o chão dentro do curso da mola', () => {
    for (const [type, era] of ROSTER) {
      const vm = motionFor(type, era);
      const rough: VehicleGround = { height: () => 0, surface: () => 'mud' };
      vm.place(0, 0, 0, rough);
      let moved = 0;
      drive(vm, 3, (t) => [t * 2.5, 0], () => 0, rough, 0, true, () => {
        for (const y of vm.pose.wheelY) {
          expect(Math.abs(y), `${type}@${era}`).toBeLessThanOrEqual(vm.profile.travel + 1e-6);
          moved = Math.max(moved, Math.abs(y));
        }
      });
      expect(moved, `${type}@${era}`).toBeGreaterThan(0.001);
    }
  });

  it('parado: a vibração do motor é sutil (abaixo de 0,003 rad)', () => {
    for (const [type, era] of ROSTER) {
      const vm = motionFor(type, era);
      vm.place(0, 0, 0, FLAT_GROUND);
      let max = 0;
      drive(vm, 2, () => [0, 0], () => 0, FLAT_GROUND, 0, false, () => {
        max = Math.max(max, Math.abs(vm.vibration().pitch));
      });
      expect(max, `${type}@${era}`).toBeGreaterThan(0);
      expect(max, `${type}@${era}`).toBeLessThan(0.003);
    }
  });

  it('salto de posição (reconexão) assenta de novo em vez de voar', () => {
    const vm = motionFor('mbt', 1);
    vm.place(0, 0, 0, FLAT_GROUND);
    vm.step(1 / 60, 50, 50, 2, true, ROAD);
    expect(vm.pose.yaw).toBe(2);
    expect(Math.abs(vm.pose.pitch)).toBeLessThan(0.001);
  });
});
