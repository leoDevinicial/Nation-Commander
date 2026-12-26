import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GREAT_WAR_NATIONS } from '../../shared/data/greatWar.ts';
import { ARCH_STYLE_COUNT } from '../../shared/sim/architecture.ts';
import { FACTORY_BAY, buildingModel } from '../game/render/models/buildingModels.ts';
import { EPOCH_STYLES, epochHome, epochLotModel, epochStyleOf } from '../game/render/models/europeHomes.ts';
import { COAST_1914 } from '../game/render/models/epochCoastGun.ts';
import { COAST_1939 } from '../game/render/models/epochCoastGun16.ts';
import { AIRBASE_RUNWAY, AIRBASE_SLOTS } from '../game/render/models/military.ts';
import { epochUniforms, gradeGlsl } from '../game/render/materials.ts';
import { setModelDetail, type ModelLayers } from '../game/render/models/kit.ts';

const tris = (m: ModelLayers) => [m.body, m.accent, m.glass].reduce((n, g) => n + (g.getAttribute('position')?.count ?? 0) / 3, 0);
const box = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('moradias da Grande Guerra (23/12)', () => {
  it('todo país da época tem a sua região; país do jogo normal não muda', () => {
    for (const n of GREAT_WAR_NATIONS) for (const key of [`W1-${n.stages[0].key}`, `W2-${n.stages[1].key}`, ...(n.choice ? [`W2-${n.choice.key}`] : [])]) expect(epochStyleOf(key), key).not.toBeNull();
    expect(epochStyleOf('W1-BEL')).toBe('flanders');
    expect(epochStyleOf('W1-FRA')).toBe('france');
    expect(epochStyleOf('W1-DEU')).toBe('central');
    expect(epochStyleOf('W1-ITA')).toBe('med');
    // fora da Europa, cada país tem a própria casa, nas duas épocas (23/12)
    for (const [key, style] of [
      ['W1-JPN', 'japan'],
      ['W1-CHN', 'china'],
      ['W1-THA', 'siam'],
      ['W1-OTT', 'ottoman'],
      ['W2-TUR', 'ottoman'],
      ['W1-BRA', 'brazil'],
      ['W2-BRA', 'brazil'],
    ] as const)
      expect(epochStyleOf(key), key).toBe(style);
    expect(epochStyleOf('DEU')).toBeNull();
    expect(epochStyleOf(undefined)).toBeNull();
  });

  it('fábrica de veículos: igual para todos os países, saída livre, no mesmo terreno; a de 1939 é um pouco maior', () => {
    setModelDetail('standard');
    const F = FACTORY_BAY;
    const size: number[] = [];
    for (const era of [1, 2]) {
      const m = buildingModel('factory', 1, null, 'france', null, era);
      for (const st of EPOCH_STYLES) expect(buildingModel('factory', 1, null, st, null, era)).toBe(m);
      expect(m.shutter!.height).toBe(F.doorH);
      expect(m.smokeWhenProducing).toBe(true);
      for (const level of [1, 3, 6, 9]) {
        const v = buildingModel('factory', level, null, 'france', null, era);
        let n = 0;
        for (const l of [v.base, v.detail!])
          for (const g of [l.body, l.accent, l.glass]) {
            const p = g.getAttribute('position');
            if (!p) continue;
            n += p.count / 3;
            const b = box(g);
            expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), `era ${era} nível ${level}`).toBeLessThanOrEqual(3);
            // nada no caminho do veículo: do portão até o fim da laje
            for (let i = 0; i < p.count; i++) {
              const inWay = Math.abs(p.getX(i) - F.doorX) < F.doorW / 2 - 0.03 && p.getY(i) > 0.25 && p.getY(i) < 2.6 && p.getZ(i) > F.front - 1;
              expect(inWay).toBe(false);
            }
          }
        expect(n, `era ${era} nível ${level}`).toBeLessThan(6000);
      }
      const b = box(m.base.body);
      size.push(m.height * (b.max.x - b.min.x));
      expect(m.base.accent.getAttribute('position').count).toBeGreaterThan(0);
    }
    expect(size[1]!).toBeGreaterThan(size[0]!);
    // o jogo normal segue com a fábrica de sempre
    expect(buildingModel('factory').smokeWhenProducing).toBeUndefined();
  }, 30_000);

  it('Base Militar: a mesma para todos os países, no terreno de 3×3, com o portão livre e sem peça moderna', () => {
    setModelDetail('standard');
    for (const era of [1, 2]) {
      const m = buildingModel('barracks', 1, null, 'france', null, era);
      for (const st of EPOCH_STYLES) expect(buildingModel('barracks', 1, null, st, null, era)).toBe(m);
      expect(m.tone).toBe('epoch');
      expect(m.base.accent.getAttribute('position').count).toBeGreaterThan(0);
      for (const level of [1, 3, 6, 9]) {
        const v = buildingModel('barracks', level, null, 'france', null, era);
        let n = 0;
        for (const l of [v.base, v.detail!])
          for (const g of [l.body, l.accent, l.glass]) {
            const p = g.getAttribute('position');
            if (!p) continue;
            n += p.count / 3;
            const b = box(g);
            expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), `era ${era} nível ${level}`).toBeLessThanOrEqual(3);
            for (let i = 0; i < p.count; i++) {
              const inWay = p.getX(i) > -0.36 && p.getX(i) < 0.44 && p.getY(i) > 0.2 && p.getY(i) < 0.9 && p.getZ(i) > 1.5;
              expect(inWay).toBe(false);
            }
          }
        expect(n, `era ${era} nível ${level}`).toBeLessThan(6000);
      }
    }
    expect(buildingModel('barracks').tone).toBeUndefined();
  }, 30_000);

  it('Centro de Comando: o mesmo para todos os países, em 3×3, com a entrada livre e o holofote que gira em 1939', () => {
    setModelDetail('standard');
    for (const era of [1, 2]) {
      const m = buildingModel('hq', 1, null, 'france', null, era);
      for (const st of EPOCH_STYLES) expect(buildingModel('hq', 1, null, st, null, era)).toBe(m);
      expect(m.tone).toBe('epoch');
      expect(m.moving?.kind).toBe(era === 1 ? undefined : 'spin');
      for (const level of [1, 3, 6, 9]) {
        const v = buildingModel('hq', level, null, 'france', null, era);
        let n = 0;
        for (const l of [v.base, v.detail!])
          for (const g of [l.body, l.accent, l.glass]) {
            const p = g.getAttribute('position');
            if (!p) continue;
            n += p.count / 3;
            const b = box(g);
            expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), `era ${era} nível ${level}`).toBeLessThanOrEqual(3);
            for (let i = 0; i < p.count; i++) {
              // escadaria e porta sem nada no caminho
              const inWay = Math.abs(p.getX(i)) < 0.36 && p.getY(i) > 0.5 && p.getY(i) < 1.2 && p.getZ(i) > 1.25;
              expect(inWay).toBe(false);
            }
          }
        expect(n, `era ${era} nível ${level}`).toBeLessThan(6000);
      }
    }
    expect(buildingModel('hq').tone).toBeUndefined();
  }, 30_000);

  it('cidade, comércio e indústria: iguais para todos os países, no terreno, com as peças que se mexem', () => {
    setModelDetail('standard');
    const half = { tower: 1, research_center: 2, city_hall: 2, hospital: 2, market: 3, warehouse: 3, refinery: 2, police_station: 1, school: 2, coal_plant: 2, farm: 2, oil_well: 2, steel_mill: 2, silo: 2, oil_tank: 2, sawmill: 2, quarry: 2, mine: 2, diamond_mine: 2 } as const;
    for (const type of Object.keys(half) as (keyof typeof half)[]) {
      const m = buildingModel(type, 1, null, 'france', null, 1);
      for (const st of EPOCH_STYLES) for (const era of [1, 2]) expect(buildingModel(type, 1, null, st, null, era)).toBe(m);
      expect(m.tone).toBe('epoch');
      expect(tris(m.base) + tris(m.detail!)).toBeLessThan(tris(buildingModel(type, 9, null, 'france', null, 1).base) + tris(buildingModel(type, 9, null, 'france', null, 1).detail!));
      for (const level of [1, 3, 6, 9]) {
        const v = buildingModel(type, level, null, 'france', null, 1);
        expect(tris(v.base) + tris(v.detail!), `${type} nível ${level}`).toBeLessThan(5000);
        for (const l of [v.base, v.detail!])
          for (const g of [l.body, l.accent, l.glass]) {
            if (!g.getAttribute('position')) continue;
            const b = box(g);
            expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), `${type} nível ${level}`).toBeLessThanOrEqual(half[type] + 0.02);
            expect(b.max.y).toBeLessThanOrEqual(v.height + 0.05);
          }
      }
      // o jogo normal segue com o modelo dele
      expect(buildingModel(type).tone).toBeUndefined();
    }
    const uni = buildingModel('university', 1, null, 'france');
    for (const st of EPOCH_STYLES) expect(buildingModel('university', 1, null, st)).toBe(uni);
    expect(uni.tone).toBe('epoch');
    expect(tris(uni.base)).toBeLessThan(6300);
    expect(box(uni.base.body).max.y).toBeLessThanOrEqual(uni.height);
    expect(buildingModel('university').tone).toBeUndefined();
    // a talha do armazém e o sino da escola também se mexem
    for (const type of ['warehouse', 'school'] as const) expect(buildingModel(type, 1, null, 'france').anims).toHaveLength(1);
    // hélice do túnel de vento sempre; as conchas da estação do tempo a partir do nível 6
    expect(buildingModel('research_center', 1, null, 'france').anims).toHaveLength(1);
    expect(buildingModel('research_center', 6, null, 'france').anims).toHaveLength(2);
  }, 30_000);

  it('porto: o mesmo para todos os países, cais virado para +z, sem passar muito da margem', () => {
    setModelDetail('standard');
    for (const era of [1, 2]) {
      const m = buildingModel('port', 1, null, 'france', null, era);
      for (const st of EPOCH_STYLES) expect(buildingModel('port', 1, null, st, null, era)).toBe(m);
      expect(m.tone).toBe('epoch');
      // a lente do farol gira dentro da lanterna, na ponta do cais
      expect(m.moving!.kind).toBe('spin');
      expect(m.moving!.pivot[2]).toBeGreaterThan(1.2);
      for (const level of [1, 3, 6, 9]) {
        const v = buildingModel('port', level, null, 'france', null, era);
        let n = 0;
        for (const l of [v.base, v.detail!])
          for (const g of [l.body, l.accent, l.glass]) {
            const p = g.getAttribute('position');
            if (!p) continue;
            n += p.count / 3;
            const b = box(g);
            // só a lança sai do terreno, e só para a água (o guindaste do jogo normal vai até 3,0)
            expect(Math.max(-b.min.x, b.max.x, -b.min.z), `era ${era} nível ${level}`).toBeLessThanOrEqual(4);
            expect(b.max.z).toBeLessThan(5);
            for (let i = 0; i < p.count; i++) if (p.getZ(i) > 4.1) expect(p.getY(i)).toBeGreaterThan(0.5);
          }
        expect(n, `era ${era} nível ${level}`).toBeLessThan(7000); // terreno de 4×4, quatro vezes a área
      }
    }
    expect(buildingModel('port').tone).toBeUndefined();
  }, 30_000);

  it('Base Aérea de 1914: a mesma para todos os países, gramado na altura das rodas, pouso e vagas livres', () => {
    setModelDetail('standard');
    for (const level of [1, 3, 5]) {
      const m = buildingModel('airbase', level, null, 'france', null, 1);
      for (const st of EPOCH_STYLES) expect(buildingModel('airbase', level, null, st, null, 1)).toBe(m);
      expect(m.tone).toBe('epoch');
      expect(tris(m.base) + tris(m.detail!) + tris(m.ground!)).toBeLessThan(8300);
      for (const l of [m.base, m.detail!, m.ground!])
        for (const g of [l.body, l.accent, l.glass]) {
          const pos = g.getAttribute('position');
          for (let i = 0; i < (pos?.count ?? 0); i++) {
            const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
            expect(Number.isFinite(x + y + z)).toBe(true);
            expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(5.06);
            // eixo do pouso: só o chão, sem nada acima das rodas
            if (Math.abs(z - AIRBASE_RUNWAY.z) < 1 && Math.abs(x) < 4.95) expect(y).toBeLessThan(0.09);
            // vagas: nada mais alto que um calço onde o avião fica
            for (const s of AIRBASE_SLOTS) if (Math.abs(x - s.x) < 0.9 && Math.abs(z - s.z) < 0.7) expect(y).toBeLessThan(0.14);
          }
        }
    }
    // o jogo normal segue com a base de sempre
    expect(buildingModel('airbase', 1).tone).toBeUndefined();
    expect(buildingModel('airbase', 1).ground).toBeUndefined();
  });

  it('Base Aérea de 1939: pista e vagas livres nas mesmas medidas, igual para todos e diferente da de 1914', () => {
    setModelDetail('standard');
    for (const level of [1, 3, 5]) {
      const m = buildingModel('airbase', level, null, 'france', null, 2);
      expect(m).not.toBe(buildingModel('airbase', level, null, 'france', null, 1));
      for (const st of EPOCH_STYLES) expect(buildingModel('airbase', level, null, st, null, 2)).toBe(m);
      expect(m.tone).toBe('epoch');
      const all = [m.base, m.detail, m.ground].filter((l): l is ModelLayers => !!l);
      expect(all.reduce((n, l) => n + tris(l), 0)).toBeLessThan(8300);
      expect(all.some((l) => tris({ ...l, body: l.accent, glass: l.accent }) > 0)).toBe(true);
      for (const l of all)
        for (const g of [l.body, l.accent, l.glass]) {
          const pos = g.getAttribute('position');
          for (let i = 0; i < (pos?.count ?? 0); i++) {
            const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
            expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(5.06);
            if (Math.abs(z - AIRBASE_RUNWAY.z) < 1 && Math.abs(x) < 4.95) expect(y, `${level}: ${x} ${z}`).toBeLessThan(0.09);
            for (const s of AIRBASE_SLOTS) if (Math.abs(x - s.x) < 0.9 && Math.abs(z - s.z) < 0.7) expect(y, `${level}: vaga ${x} ${z}`).toBeLessThan(0.14);
          }
        }
    }
  });

  it('Canhão de Costa: uma peça por guerra, no orçamento e com a guarnição sobre a laje', () => {
    setModelDetail('standard');
    const [old, big] = [buildingModel('coast_gun', 1, null, 'france', null, 1), buildingModel('coast_gun', 1, null, 'japan', null, 2)];
    expect(big).not.toBe(old);
    expect(big).toBe(buildingModel('coast_gun', 1, null, 'france', null, 2));
    for (const spec of [COAST_1914, COAST_1939]) {
      expect(spec.muzzle[0]).toBeGreaterThan(1);
      const gun = tris(spec.upper()) + tris(spec.cradle()) + tris(spec.tube());
      const m = spec === COAST_1914 ? old : big;
      expect(gun + tris(m.base) + (m.detail ? tris(m.detail) : 0)).toBeLessThan(6500);
    }
    expect(COAST_1939.muzzle[0]).toBeGreaterThan(COAST_1914.muzzle[0]);
  });

  it('cores envelhecidas em todas as regiões (nem vivas nem cinza), e o tom da época desligado no jogo normal', () => {
    const c = new THREE.Color();
    const hsl = { h: 0, s: 0, l: 0 };
    for (const st of EPOCH_STYLES)
      for (const type of ['house', 'residential'] as const) {
        const col = epochHome(type, st, 2, { f: 0, r: 0, p: 0 }).base.body.getAttribute('color')!;
        let sum = 0;
        for (let i = 0; i < col.count; i++) sum += c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).getHSL(hsl, THREE.SRGBColorSpace).s;
        expect(sum / col.count, `${st} ${type}`).toBeLessThan(0.36);
        expect(sum / col.count, `${st} ${type}`).toBeGreaterThan(0.12);
      }
    expect(epochUniforms.uEpoch.value).toBe(0);
    expect(gradeGlsl(0.3)).toContain('uEpoch * 0.30');
  });

  it('casa e residencial de cada região cabem no lote, no chão e no orçamento de triângulos', () => {
    setModelDetail('standard');
    for (const st of EPOCH_STYLES)
      for (const type of ['house', 'residential'] as const)
        for (let stage = 1; stage <= 3; stage++)
          for (let f = 0; f < ARCH_STYLE_COUNT.f; f++)
            for (let r = 0; r < ARCH_STYLE_COUNT.r; r++) {
              const id = `${st} ${type} ${stage} ${f}${r}`;
              const m = buildingModel(type, 1, null, st, {
                stage,
                style: { f, r, p: (f + r) % 4 },
              });
              const n = tris(m.base);
              expect(n, id).toBeGreaterThan(500);
              expect(n, id).toBeLessThan(6300);
              for (const g of [m.base.body, m.base.accent, m.base.glass]) {
                const b = box(g);
                expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), id).toBeLessThanOrEqual((type === 'house' ? 1 : 2) + 0.02);
                expect(b.min.y, id).toBeGreaterThanOrEqual(-0.05);
              }
              // a altura (barra de vida, fogo) acompanha o telhado
              expect(m.height, id).toBeGreaterThan(box(m.base.body).max.y - 0.6);
              expect(m.height, id).toBeLessThan(box(m.base.body).max.y + 0.5);
            }
    // monta 108 modelos: prazo folgado para quando a suíte inteira roda em paralelo
  }, 30_000);

  it('cada região tem o próprio modelo, e os outros prédios seguem os de sempre', () => {
    const seen = new Set(
      EPOCH_STYLES.map(
        (s) =>
          buildingModel('house', 1, null, s, {
            stage: 2,
            style: { f: 0, r: 0, p: 0 },
          }).base.body,
      ),
    );
    expect(seen.size).toBe(EPOCH_STYLES.length);
    expect(buildingModel('jade_quarry', 3, null, 'france')).toBe(buildingModel('jade_quarry', 3, null, null));
    // a escola da época não depende do estágio da arquitetura evolutiva
    const arch = { stage: 2, style: { f: 0, r: 0, p: 0 } };
    expect(buildingModel('school', 1, null, 'med', arch)).toBe(buildingModel('school', 1, null, 'med'));
  });

  it('lotes: frente dentro da célula, fundos atrás, leves para desenhar em lote', () => {
    for (const s of EPOCH_STYLES)
      for (const level of [1, 2])
        for (let stage = 1; stage <= 3; stage++)
          for (let v = 0; v < 4; v++) {
            const id = `${s} L${level} ${stage} ${v}`;
            const front = epochLotModel(s, v, level, stage, false);
            const back = epochLotModel(s, v, level, stage, true);
            expect(tris(front) + tris(back), id).toBeLessThan(4500);
            const b = box(front.body);
            expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), id).toBeLessThanOrEqual(1.06);
            expect(box(back.body).max.z, id).toBeLessThanOrEqual(-0.9);
            expect(epochLotModel(s, v, level, stage, false)).toBe(front);
          }
  });
});
