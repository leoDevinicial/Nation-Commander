import { describe, expect, it } from 'vitest';
import { globeFraming } from '../globe/framing.ts';
import { landHeight } from '../ui/intro/radarScene.ts';
import { PLANET_RADIUS, buildEarth, wrapOf, wrapPoint } from '../ui/intro/planet.ts';
import { CONTACTS, OUT, PLAY, TAU, beamAngle, contactAt, hitTime, letterTime, pings, sinceHit, swept, worldFrom } from '../ui/intro/radarScore.ts';

describe('abertura: partitura do radar', () => {
  it('o feixe só anda para a frente e dá ao menos uma volta e meia antes do fim', () => {
    for (let t = 0; t < PLAY; t += 0.05) expect(swept(t + 0.05)).toBeGreaterThanOrEqual(swept(t));
    expect(swept(0)).toBe(0);
    expect(swept(PLAY)).toBeGreaterThan(TAU * 1.5);
  });

  it('as letras nascem da esquerda para a direita e o título fica inteiro cedo, com tempo de ser lido', () => {
    for (let i = 1; i < 16; i++) expect(letterTime(i / 15)).toBeGreaterThan(letterTime((i - 1) / 15));
    expect(letterTime(0)).toBeGreaterThan(0.8);
    expect(letterTime(1)).toBeLessThan(PLAY / 2);
    // a mesma passagem do feixe que atravessa o fundo da mesa
    expect(letterTime(0.5)).toBeCloseTo(hitTime(0), 5);
  });

  it('cada toque soa no instante em que o feixe acende o contato', () => {
    const list = pings(PLAY);
    expect(list.length).toBeGreaterThanOrEqual(4);
    for (const p of list) {
      const lit = CONTACTS.filter((c) => c.tag).some((c) => sinceHit(c, p.at + 0.01) < 0.03);
      expect(lit, `toque em ${p.at.toFixed(2)} s`).toBe(true);
      expect(Math.abs(p.pan)).toBeLessThanOrEqual(1);
    }
  });

  it('todos os contatos aparecem e ficam dentro da mesa; os navios, sempre na água', () => {
    for (const c of CONTACTS) {
      expect(sinceHit(c, 0)).toBe(Infinity);
      expect(sinceHit(c, PLAY)).toBeLessThan(TAU);
      for (let t = 0; t <= PLAY + 1.2; t += 0.2) {
        const p = contactAt(c, t);
        expect(Math.hypot(p.x, p.z)).toBeLessThan(0.95);
        if (c.alt === 0) expect(landHeight(p.x, p.z), `navio em ${t.toFixed(1)} s`).toBeLessThan(0);
        else expect(landHeight(p.x, p.z), `avião em ${t.toFixed(1)} s`).toBeLessThan(c.alt - 0.02);
      }
    }
  });

  it('a mesa pousa no enquadramento do globo do menu em qualquer tela', () => {
    for (const [w, h] of [[1920, 1080], [844, 390], [390, 844], [820, 1180]] as const) expect(globeFraming('hero', w, h).radiusPx).toBeGreaterThan(50);
  });
});

describe('da mesa de radar ao planeta do menu', () => {
  it('o feixe é um só: nunca volta nem salta, e completa a volta que revela o mundo antes do fim da passagem', () => {
    for (const out of [0.4, 2, PLAY]) {
      let before = beamAngle(0, out);
      let speed = 0;
      for (let t = 0.01; t < out + 30; t += 0.01) {
        const a = beamAngle(t, out);
        const v = (a - before) / 0.01;
        expect(v).toBeGreaterThanOrEqual(0);
        expect(Math.abs(v - speed), `tranco em ${t.toFixed(2)} s (saída em ${out})`).toBeLessThan(0.25);
        before = a;
        speed = v;
      }
      expect(beamAngle(out + OUT * 0.8, out) - worldFrom(out)).toBeGreaterThanOrEqual(TAU);
    }
  });

  it('a mesa começa plana, fica presa ao aro até virar meia esfera e termina na esfera do planeta', () => {
    for (const r of [0.1, 0.5, 1]) expect(wrapPoint(wrapOf(0), r, 0, 0)).toEqual([r, 0, 0]);
    for (const k of [0.05, 0.2, 0.35, 0.5]) {
      const [x, y] = wrapPoint(wrapOf(k), 1, 0, 0);
      expect(x).toBeCloseTo(1, 5);
      expect(y).toBeCloseTo(0, 5);
    }
    for (const r of [0.05, 0.3, 0.5, 0.8, 1]) expect(Math.hypot(...wrapPoint(wrapOf(1), r * 0.6, r * 0.8, 0))).toBeCloseTo(PLANET_RADIUS, 5);
    // sem pulo em nenhum ponto do caminho
    for (let k = 0.005; k < 1; k += 0.005) {
      const [a, b] = [wrapPoint(wrapOf(k), 0.4, 0.5, 0), wrapPoint(wrapOf(k + 0.005), 0.4, 0.5, 0)];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.03);
    }
  });

  it('a malha do planeta cobre o disco inteiro, sem buraco e dentro do orçamento', () => {
    const m = buildEarth(1.5, () => 0);
    expect(m.length / 9).toBeLessThan(40_000);
    let area = 0;
    for (let i = 0; i < m.length; i += 9) area += Math.abs((m[i + 3]! - m[i]!) * (m[i + 7]! - m[i + 1]!) - (m[i + 6]! - m[i]!) * (m[i + 4]! - m[i + 1]!)) / 2;
    // no plano (longitude, raio) a área total é 2π × 1; a primeira faixa, em leque, cobre metade dela
    expect(area).toBeGreaterThan(TAU * 0.99);
    expect(area).toBeLessThan(TAU * 1.01);
  });
});
