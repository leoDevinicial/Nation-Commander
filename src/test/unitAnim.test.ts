import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UnitVisual, WRECK_SINK } from '../game/render/UnitVisuals.ts';
import { unitModel } from '../game/render/models/unitModels.ts';
import { TrackMarks } from '../game/render/TrackMarks.ts';
import { LEG } from '../game/render/models/soldiers.ts';
import { UNITS, type UnitType } from '../../shared/sim/config.ts';
import { modsFor } from '../../shared/sim/modernization.ts';

const cam = new THREE.PerspectiveCamera();

describe('animações das unidades', () => {
  // relato de 09/12: infantaria modernizada (casco vazio desde os soldados articulados) quebrava a cena da partida
  // inteira; ao reconectar, a tela de "WebGL" só deixava abandonar
  it('qualquer tropa com todos os pacotes de modernização monta sem erro, em todas as eras', () => {
    for (const type of Object.keys(UNITS) as UnitType[]) {
      const mods = modsFor(type);
      if (!mods.length) continue;
      for (const era of [1, 2, 3, 4]) {
        const v = new UnitVisual(1, type, 0, true, era);
        expect(() => v.setEquipment(mods, true), `${type} era ${era}`).not.toThrow();
        v.dispose();
      }
    }
  });

  it('entram em cena crescendo até o tamanho real', () => {
    const v = new UnitVisual(1, 'tank', 0, true);
    v.update(1 / 60, false, null, 1, false, cam);
    expect(v.group.scale.x).toBeLessThan(0.9);
    for (let i = 0; i < 40; i++) v.update(1 / 60, false, null, 1, false, cam);
    expect(v.group.scale.x).toBeCloseTo(1, 5);
    v.dispose();
  });

  it('veículo destruído tomba e afunda antes de sumir; soldado cai', () => {
    const tank = new UnitVisual(2, 'tank', 0, true);
    tank.beginDeath();
    let alive = true;
    let t = 0;
    // 16/12: a carcaça fica no chão enquanto o fogo dela queima (WRECK_SINK) e só então afunda
    while (alive && t < WRECK_SINK + 10) {
      alive = tank.updateDeath(1 / 30);
      t += 1 / 30;
    }
    expect(t).toBeGreaterThan(WRECK_SINK);
    expect(Math.abs(tank.body.rotation.x)).toBeGreaterThan(0.2);
    expect(tank.body.position.y).toBeLessThan(-0.3);
    tank.dispose();
    const inf = new UnitVisual(3, 'infantry', 0, true);
    inf.beginDeath();
    for (let i = 0; i < 30; i++) inf.updateDeath(1 / 30);
    expect(inf.body.rotation.z).toBeGreaterThan(1.3);
    inf.dispose();
  });

  it('tanque andando deixa rastros; parado não', () => {
    const marks = new TrackMarks(64);
    const v = new UnitVisual(4, 'tank', 0, true);
    v.treadMarks = marks;
    const fade = marks.mesh.geometry.getAttribute('aFade');
    const count = () => Array.from({ length: 64 }, (_, i) => fade.getX(i)).filter((x) => x > 0).length;
    for (let i = 0; i < 30; i++) v.update(1 / 30, false, null, 1, false, cam);
    expect(count()).toBe(0);
    for (let i = 0; i < 60; i++) {
      v.renderPos.x += 0.1;
      v.update(1 / 30, true, null, 1, false, cam);
    }
    // o veículo desenhado vem um pouco atrás (motorista, 1.8.24): parado, ele alcança
    for (let i = 0; i < 45; i++) v.update(1 / 30, false, null, 1, false, cam);
    // 6 de distância a cada 0,34: ~17 pares
    expect(count()).toBeGreaterThanOrEqual(30);
    v.dispose();
    marks.dispose();
  });
});

describe('animações das construções', () => {
  it('as máquinas param devagar quando o prédio para de funcionar e voltam quando ele volta', async () => {
    const { BuildingVisual } = await import('../game/render/BuildingVisuals.ts');
    const b = new BuildingVisual(9, 'sawmill', 0, true, { center: new THREE.Vector2(10, 10), cellSize: 2, mapWidth: 64 });
    const speed = (active: boolean) => {
      const w = (b as unknown as { workT: number }).workT;
      b.update(0.1, 1, 1, false, cam, null, false, false, active);
      return (b as unknown as { workT: number }).workT - w;
    };
    for (let i = 0; i < 10; i++) speed(true);
    expect(speed(true)).toBeCloseTo(0.1, 3);
    const first = speed(false);
    expect(first).toBeGreaterThan(0.05); // desacelera, não trava de uma vez
    for (let i = 0; i < 60; i++) speed(false);
    expect(speed(false)).toBe(0);
    for (let i = 0; i < 60; i++) speed(true);
    expect(speed(true)).toBeCloseTo(0.1, 3);
    b.dispose();
  });
});

describe('modelos dos soldados', () => {
  it('recruta (desenhado em lote, sem animação) tem pernas até o chão', async () => {
    const { recruitModel, unitModel, disposeCitizenModel } = await import('../game/render/models/unitModels.ts');
    disposeCitizenModel();
    const geo = recruitModel().body;
    geo.computeBoundingBox();
    expect(geo.boundingBox!.min.y).toBeLessThan(0.05);
    // na infantaria (animada) cada soldado é articulado: tronco, braços com a arma e pernas em peças à parte
    const inf = unitModel('infantry').motion.soldiers;
    expect(inf?.soldiers.length).toBe(3);
    // duas pernas: a do soldado-piloto da ponta (19/12, docs/SOLDADO_PILOTO.md) e a dos outros dois
    expect(inf?.legs.length).toBe(2);
  });
});

describe('canos e casulo', () => {
  it('o cano recua no disparo e volta; a antiaérea alterna os dois canos', () => {
    const tank = new UnitVisual(5, 'tank', 0, true);
    tank.update(1 / 60, false, 0, 1, false, cam);
    const p = new THREE.Vector3();
    const d = new THREE.Vector3();
    tank.fireGun(p, d);
    // a boca fica à frente do tanque e a saída aponta para a frente
    expect(p.x).toBeGreaterThan(1.8);
    expect(d.x).toBeGreaterThan(0.95);
    // o cano corre para trás em ~45 ms (19/12): no primeiro quadro já saiu do lugar, no terceiro está todo atrás
    tank.update(1 / 60, false, 0, 1, false, cam);
    const barrel = (tank as unknown as { guns: { barrel: THREE.Group }[] }).guns[0]!.barrel;
    expect(barrel.position.x).toBeLessThan(-0.05);
    tank.update(1 / 60, false, 0, 1, false, cam);
    tank.update(1 / 60, false, 0, 1, false, cam);
    expect(barrel.position.x).toBeLessThan(-0.25);
    for (let i = 0; i < 90; i++) tank.update(1 / 60, false, 0, 1, false, cam);
    expect(barrel.position.x).toBeCloseTo(0, 3);
    tank.dispose();
    const aa = new UnitVisual(6, 'mobile_aa', 0, true);
    aa.update(1 / 60, false, 0, 1, false, cam);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    aa.fireGun(a, d);
    aa.fireGun(b, d);
    expect(Math.abs(a.z - b.z)).toBeGreaterThan(0.8);
    aa.dispose();
    // antiaérea do Futuro Próximo: dois tiros fortes, um de cada canhão gêmeo (não rajada)
    expect(unitModel('mobile_aa', 4).shot).toBe('twin');
    const aa4 = new UnitVisual(9, 'mobile_aa', 0, true, 4);
    aa4.update(1 / 60, false, 0, 1, false, cam);
    aa4.fireGun(a, d);
    aa4.fireGun(b, d);
    expect(Math.abs(a.z - b.z)).toBeGreaterThan(0.1);
    aa4.dispose();
    // Gatling do CIWS: a boca sai à frente e acima da cúpula baixa, e o feixe de canos gira na rajada
    const ciws = new UnitVisual(8, 'ciws', 0, true, 3);
    ciws.update(1 / 60, false, 0, 1, false, cam);
    ciws.fireGun(a, d);
    expect(a.y).toBeGreaterThan(1.5);
    expect(d.y).toBeGreaterThan(0.3);
    const gat = (ciws as unknown as { guns: { barrel: THREE.Group }[] }).guns[0]!.barrel;
    for (let i = 0; i < 10; i++) ciws.update(1 / 60, false, 0, 1, false, cam);
    expect(gat.rotation.x).toBeGreaterThan(5);
    // a torre do CIWS vira quase na hora (um tanque leva bem mais)
    ciws.update(0.1, false, Math.PI / 2, 1, false, cam);
    expect(ciws.turretAngle).toBeLessThan(-1.4);
    ciws.dispose();
  });

  it('cada foguete que sai esvazia um tubo; a guarnição recarrega depois', () => {
    const rl = new UnitVisual(7, 'rocket_artillery', 0, true);
    const loaded = () => (rl as unknown as { loaded: boolean[] }).loaded.filter(Boolean).length;
    expect(loaded()).toBe(12);
    for (let i = 0; i < 12; i++) rl.rocketKick(i);
    expect(loaded()).toBe(0);
    for (let i = 0; i < 60; i++) rl.update(1 / 30, false, 0, 1, false, cam, true);
    expect(loaded()).toBe(0); // ainda na pausa da salva
    for (let i = 0; i < 6 * 30; i++) rl.update(1 / 30, false, 0, 1, false, cam, true);
    expect(loaded()).toBe(12);
    rl.dispose();
  });
});

describe('tampa do silo de mísseis', () => {
  it('abre em menos de 1 s quando o lançamento é preparado e fecha depois', async () => {
    const { BuildingVisual } = await import('../game/render/BuildingVisuals.ts');
    const silo = new BuildingVisual(11, 'missile_silo', 0, true, { center: new THREE.Vector2(0, 0), cellSize: 2, mapWidth: 64, level: 2 });
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) silo.update(1 / 30, 1, 1, false, cam, null, false, false, true);
    };
    tick(10);
    expect(silo.hatchOpen).toBe(0);
    silo.setHatch(true);
    tick(24); // 0,8 s
    expect(silo.hatchOpen).toBe(1);
    silo.setHatch(false);
    tick(15);
    expect(silo.hatchOpen).toBeGreaterThan(0); // fecha mais devagar
    tick(60);
    expect(silo.hatchOpen).toBe(0);
    silo.dispose();
  });
});

describe('soldados articulados', () => {
  it('na marcha o joelho dobra e a arma desce; parado com alvo, a arma sobe e o tiro dá coice', () => {
    const u = new UnitVisual(21, 'infantry', 0, true);
    type Sq = { men: { arm: { x: number }; aim: { x: number }; shot: number }[]; thighs: THREE.InstancedMesh[]; shins: THREE.InstancedMesh[] };
    const sq = (u as unknown as { squad: Sq }).squad;
    const angle = (mesh: THREE.InstancedMesh, i: number) => {
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(i, m);
      return new THREE.Euler().setFromRotationMatrix(m).z;
    };
    let bent = 0;
    for (let i = 0; i < 60; i++) {
      u.renderPos.x += 0.025;
      u.update(1 / 60, true, null, 1, false, cam);
      bent = Math.max(bent, Math.abs(angle(sq.thighs[0]!, 0) - angle(sq.shins[0]!, 0)));
    }
    expect(bent).toBeGreaterThan(0.4);
    expect(sq.men[0]!.arm.x).toBeLessThan(-0.3);
    // parado mirando para o lado: arma à frente e tronco virado para o alvo
    for (let i = 0; i < 90; i++) u.update(1 / 60, false, 0.6, 1, false, cam);
    expect(Math.abs(sq.men[0]!.arm.x)).toBeLessThan(0.05);
    expect(Math.abs(sq.men[0]!.aim.x)).toBeGreaterThan(0.4);
    // tiro: cada soldado no seu tempo
    u.onFire();
    expect(sq.men[0]!.shot).toBeLessThanOrEqual(0);
    expect(sq.men[2]!.shot).toBeLessThan(sq.men[0]!.shot);
    u.dispose();
  });

  // 19/12: a arma balança para os lados no ritmo das pernas (o peso passa de um pé para o outro), com o atraso da massa
  it('a arma balança para os lados no ritmo da passada, menos mirando e nada parado', () => {
    const u = new UnitVisual(23, 'infantry', 0, true);
    type Man = { sway: { x: number }; torsoSlot: number; armsSlot: number; def: { torso: number; arms: number } };
    const sq = (u as unknown as { squad: { men: Man[]; parts: THREE.InstancedMesh[][] } }).squad;
    const man = sq.men[0]!;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const walk = (aim: number | null, frames: number) => {
      const sway: number[] = [];
      const hip: number[] = [];
      const yaw: number[] = [];
      for (let i = 0; i < frames; i++) {
        u.renderPos.x += 1.6 / 60;
        u.update(1 / 60, true, aim, 1, false, cam);
        if (i < 90) continue;
        sway.push(man.sway.x);
        sq.parts[man.def.torso]![0]!.getMatrixAt(man.torsoSlot, m);
        hip.push(p.setFromMatrixPosition(m).z);
        sq.parts[man.def.arms]![0]!.getMatrixAt(man.armsSlot, m);
        // direção do cano (eixo x da peça da arma) no plano: o lado para onde ela aponta
        p.set(1, 0, 0).transformDirection(m);
        yaw.push(Math.atan2(p.z, p.x));
      }
      return { sway, hip, yaw };
    };
    const range = (a: number[]) => Math.max(...a) - Math.min(...a);
    const free = walk(null, 330);
    expect(range(free.sway)).toBeGreaterThan(0.8);
    // o cano varre para os lados (bem mais que só o giro dos ombros já dava)
    expect(range(free.yaw)).toBeGreaterThan(0.14);
    // vai e volta no ritmo da passada: troca de lado a cada passo
    let flips = 0;
    for (let i = 1; i < free.sway.length; i++) if (Math.sign(free.sway[i]!) !== Math.sign(free.sway[i - 1]!)) flips++;
    expect(flips).toBeGreaterThanOrEqual(6);
    // sincronizado com o quadril indo para o lado do pé de apoio (com atraso pequeno, a correlação fica positiva)
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    const ms = mean(free.sway);
    const mh = mean(free.hip);
    let num = 0;
    let da = 0;
    let db = 0;
    free.sway.forEach((x, i) => {
      num += (x - ms) * (free.hip[i]! - mh);
      da += (x - ms) ** 2;
      db += (free.hip[i]! - mh) ** 2;
    });
    expect(num / Math.sqrt(da * db)).toBeGreaterThan(0.5);
    // mirando andando: o atirador segura a arma
    const aimed = walk(0, 240);
    expect(range(aimed.sway)).toBeLessThan(range(free.sway) * 0.5);
    // parado: assenta
    for (let i = 0; i < 120; i++) u.update(1 / 60, false, null, 1, false, cam);
    expect(Math.abs(man.sway.x)).toBeLessThan(0.03);
    u.dispose();
  });

  // 07/12: "andam pulando"; 14/12: o pé de apoio escorregava ~0,5 a cada passo (passada fixa de 1,9 com as pernas
  // balançando ±0,42 rad, alcance de ~0,44): agora a passada sai da velocidade e o pé fica plantado
  // 15/12: o explorador (5,2 u/s) corria com a passada de 2,6 u e as pernas varrendo só ±0,17 sob o quadril: os dois
  // pés no ar 72% do tempo e a coxa abrindo 0,75 rad ("goofy"); agora a cadência sobe e a perna trabalha
  for (const [type, speed] of [['infantry', 3.2], ['infantry', 1.6], ['infantry', 0.8], ['scout', 5.2]] as const) {
    it(`marcham sem pular e sem escorregar o pé de apoio (${type}, ${speed} u/s, com trancos de interpolação)`, () => {
      const u = new UnitVisual(22, type, 0, true);
      type Sq = { feet: THREE.InstancedMesh[]; thighs: THREE.InstancedMesh[] };
      const sq = (u as unknown as { squad: Sq }).squad;
      const m = new THREE.Matrix4();
      const p = new THREE.Vector3();
      const hips: number[] = [];
      const thighs: number[] = [];
      let air = 0;
      let frames = 0;
      const touches = [0, 0];
      const touched = [false, false];
      // calcanhar e ponta de cada pé: enquanto um deles está no chão, não pode andar no mundo
      const contactX: (number | null)[] = [null, null, null, null];
      let slide = 0;
      let lowest = Infinity;
      for (let i = 0; i < 360; i++) {
        u.renderPos.x += i % 7 === 3 ? 0 : i % 7 === 4 ? (2 * speed) / 60 : speed / 60;
        u.update(1 / 60, true, null, 1, false, cam);
        u.group.updateMatrixWorld(true);
        if (i < 90) continue;
        sq.thighs[0]!.getMatrixAt(0, m);
        hips.push(p.setFromMatrixPosition(m).y);
        thighs.push(new THREE.Euler().setFromRotationMatrix(m).z);
        frames++;
        if (!touched[0] && !touched[1]) air++;
        for (const j of [0, 1]) {
          sq.feet[0]!.getMatrixAt(j, m);
          let down = false;
          [LEG.heel, LEG.toe].forEach((along, k) => {
            p.set(along, -LEG.sole, 0).applyMatrix4(m).applyMatrix4(u.body.matrixWorld);
            const x = p.x;
            lowest = Math.min(lowest, p.y);
            const c = j * 2 + k;
            if (p.y < 0.003) {
              down = true;
              if (contactX[c] !== null) slide = Math.max(slide, Math.abs(x - contactX[c]!));
              contactX[c] ??= x;
            } else contactX[c] = null;
          });
          if (down && !touched[j]) touches[j]!++;
          touched[j] = down;
        }
      }
      expect(Math.max(...hips) - Math.min(...hips)).toBeLessThan(0.03);
      // nunca abaixo do chão, os dois pés tocam o chão a cada passada e o de apoio não escorrega
      expect(lowest).toBeGreaterThan(-0.006);
      expect(Math.min(...touches)).toBeGreaterThanOrEqual(3);
      expect(slide).toBeLessThan(0.06);
      if (type === 'scout') {
        // corrida rápida: a coxa abre de verdade e o corpo não fica voando a maior parte do tempo
        expect(Math.max(...thighs) - Math.min(...thighs)).toBeGreaterThan(1.1);
        expect(air / frames).toBeLessThan(0.62);
      }
      u.dispose();
    });
  }
});
