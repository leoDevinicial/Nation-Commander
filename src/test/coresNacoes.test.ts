import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { factionColor, factionColorId, setFactionColors } from '../game/factions.ts';
import { accentMaterial, eraAccentMaterial } from '../game/render/materials.ts';
import { nationColor } from '../../shared/colors.ts';

describe('cores das nações no desenho (2.4.0)', () => {
  afterEach(() => setFactionColors([]));

  it('sem cor da partida, a ordem automática pela vaga', () => {
    expect(factionColorId(0)).toBe('blue');
    expect(factionColorId(1)).toBe('red');
  });

  it('a cor escolhida vale para a vaga, e o material é um por cor (nunca vaza para outra nação)', () => {
    setFactionColors([
      { slot: 0, color: 'white' },
      { slot: 1, color: 'black' },
    ]);
    expect(factionColor(0)).toBe(nationColor('white').hex);
    const a = accentMaterial(0) as THREE.MeshStandardMaterial;
    const b = accentMaterial(1) as THREE.MeshStandardMaterial;
    expect(a).not.toBe(b);
    expect('#' + a.color.getHexString()).toBe(new THREE.Color(nationColor('white').hex).getHexString().replace(/^/, '#'));
    // outra partida em que a vaga 0 é preta: o material dela é o do preto, não o branco de antes
    setFactionColors([{ slot: 0, color: 'black' }]);
    expect(accentMaterial(0)).toBe(b);
    expect(eraAccentMaterial(0, 4)).not.toBe(eraAccentMaterial(1, 4));
  });
});
