import * as THREE from 'three';

type Params = THREE.SpriteMaterialParameters & THREE.MeshBasicMaterialParameters;
type Pooled = THREE.SpriteMaterial | THREE.MeshBasicMaterial | THREE.LineBasicMaterial;

/**
 * Materiais dos efeitos curtos, reaproveitados (26/12). Cada tiro cria um clarão, uma estrela, uma chama, um risco: materiais novos
 * que vivem décimos de segundo. O three.js trata cada um como desconhecido e escolhe o programa de vídeo do zero (~0,1 ms), e
 * numa batalha eram mais de dez por quadro. O material volta para a fila quando o efeito acaba e o próximo do mesmo
 * tipo o usa com outra cor, opacidade e giro.
 */
export class EffectMaterials {
  private readonly idle = new Map<string, Pooled[]>();
  private readonly keys = new WeakMap<THREE.Material, string>();

  private take<T extends Pooled>(key: string, make: () => T): T {
    const m = (this.idle.get(key)?.pop() as T | undefined) ?? make();
    this.keys.set(m, key);
    return m;
  }

  private set<T extends THREE.SpriteMaterial | THREE.MeshBasicMaterial>(m: T, p: Params): T {
    m.color.set(p.color ?? '#ffffff');
    m.opacity = p.opacity ?? 1;
    if ((m as THREE.SpriteMaterial).isSpriteMaterial) (m as THREE.SpriteMaterial).rotation = p.rotation ?? 0;
    return m;
  }

  sprite(p: THREE.SpriteMaterialParameters): THREE.SpriteMaterial {
    return this.set(this.take(`s${kind(p)}`, () => new THREE.SpriteMaterial(p)), p);
  }

  basic(p: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
    return this.set(this.take(`b${kind(p)}`, () => new THREE.MeshBasicMaterial(p)), p);
  }

  /** Cópia de um material de risco (a cor é a do modelo; a opacidade, de cada tiro). */
  line(like: THREE.LineBasicMaterial): THREE.LineBasicMaterial {
    return this.take(`l${like.uuid}`, () => like.clone());
  }

  free(m: THREE.Material): void {
    const key = this.keys.get(m);
    if (key === undefined) return m.dispose();
    // devolvido uma vez só: o mesmo material nunca serve a dois efeitos
    this.keys.delete(m);
    let l = this.idle.get(key);
    if (!l) this.idle.set(key, (l = []));
    l.push(m as Pooled);
  }

  dispose(): void {
    for (const l of this.idle.values()) for (const m of l) m.dispose();
    this.idle.clear();
  }
}

/** Tudo o que muda o programa ou o estado de desenho; cor, opacidade e giro ficam de fora. */
function kind(p: Params): string {
  return `${p.map?.uuid ?? '-'}|${p.blending ?? 1}|${p.side ?? 0}|${p.fog ?? true}|${p.depthTest ?? true}|${p.depthWrite ?? true}|${p.transparent ?? false}|${p.forceSinglePass ?? false}`;
}
