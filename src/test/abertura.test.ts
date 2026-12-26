import { describe, expect, it } from 'vitest';
import { globeFraming } from '../globe/framing.ts';
import { landHeight } from '../ui/intro/radarScene.ts';
import { CONTACTS, PLAY, TAU, contactAt, hitTime, letterTime, pings, sinceHit, swept } from '../ui/intro/radarScore.ts';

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
