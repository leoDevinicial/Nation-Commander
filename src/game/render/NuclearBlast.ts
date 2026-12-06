import * as THREE from 'three';
import { smokeTexture } from './textures.ts';

/**
 * Detonação nuclear em low poly (bolhas facetadas e cores chapadas), com cerca de 32 s de linha do tempo. Revisto em
 * 06/12 para ficar mais perto de um cogumelo de verdade (antes era um bloco único rosado):
 * - 0 s: clarão branco; 0 a 2 s: a bola de fogo cresce, do branco ao amarelo e ao laranja-vermelho;
 * - 1 a 12 s: a bola sobe e vira o chapéu. O chapéu é um anel de fumaça que rola (sobe por dentro, abre por cima, desce
 *   por fora e volta por baixo): as bolhas giram em volta do tubo do anel, então a borda "ferve" como nas filmagens;
 * - cor por posição no anel: o topo, que pega o sol, esfria do laranja-ferrugem ao cinza-areia; a parte de baixo fica
 *   escura e guarda o brilho alaranjado do fogo por mais tempo; nada de rosa (o brilho é laranja-vermelho sobre cinza);
 * - a coluna é fumaça subindo em espiral do chão até o chapéu, com a poeira do chão sugada para dentro;
 * - colar de condensação (nuvem de Wilson) em volta da coluna logo abaixo do chapéu, de 1,5 a 6 s;
 * - onda de poeira rasteira correndo pelo chão;
 * - 16 a 32 s: o chapéu se espalha, achata, é levado pelo vento e se desfaz.
 * `radius` é o raio de dano; o chapéu para em ~2,2 × raio de altura.
 */

interface CapPuff {
  mesh: THREE.Mesh;
  /** ângulo em volta do eixo vertical */
  theta: number;
  /** ângulo em volta do tubo do anel (0 = fora, π/2 = topo, π = dentro, −π/2 = baixo) */
  phi: number;
  /** velocidade do giro no tubo (rad/s, negativo = rola para fora por cima) */
  spin: number;
  /** distância extra do tubo (camadas) */
  layer: number;
  s: number;
  seed: number;
}

interface StemPuff {
  mesh: THREE.Mesh;
  theta: number;
  /** posição na coluna (0 chão, 1 chapéu), avança com o tempo */
  u: number;
  speed: number;
  s: number;
}

const WIND = new THREE.Vector3(1, 0, 0.35).normalize();

export class NuclearBlast {
  readonly group = new THREE.Group();
  private t = 0;
  private readonly fireMat = new THREE.MeshBasicMaterial({ color: '#fff4d6', transparent: true, toneMapped: false });
  private readonly coronaMat = new THREE.MeshBasicMaterial({ color: '#ff7a1e', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  /** três faixas do anel: topo (pega sol), meio e baixo (escuro, com o brilho do fogo) */
  private readonly topMat = smokeMat('#a89a8a');
  private readonly midMat = smokeMat('#86776a');
  private readonly underMat = smokeMat('#4f4239');
  private readonly stemMat = smokeMat('#7a6b5f');
  private readonly collarMat = new THREE.MeshStandardMaterial({ color: '#eef0f2', roughness: 1, flatShading: true, transparent: true, opacity: 0, depthWrite: false });
  private readonly dustMat = smokeMat('#9c8c74');
  private readonly hazeMat: THREE.SpriteMaterial;
  private readonly fireball: THREE.Mesh;
  private readonly corona: THREE.Mesh;
  private readonly cap = new THREE.Group();
  private readonly capPuffs: CapPuff[] = [];
  private readonly crown: { mesh: THREE.Mesh; a: number; r: number; s: number }[] = [];
  private readonly stemCore: THREE.Mesh;
  private readonly stemPuffs: StemPuff[] = [];
  private readonly collar: { mesh: THREE.Mesh; a: number; s: number }[] = [];
  private readonly dust: { mesh: THREE.Mesh; angle: number; s: number; rise: number }[] = [];
  private readonly haze: THREE.Sprite[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private shocked = false;

  constructor(
    at: THREE.Vector3,
    private readonly radius: number,
    /** Chamado quando a onda de choque "chega" (som e tremor forte vêm depois do clarão). */
    private readonly onShock: () => void,
    private readonly shockDelay = 0.8,
  ) {
    this.group.position.copy(at);
    const rnd = mulberry(Math.floor(at.x * 31 + at.z * 17) | 0);
    const ball = this.geo(new THREE.IcosahedronGeometry(1, 1));
    const puff = this.geo(new THREE.IcosahedronGeometry(1, 1));
    const rough = this.geo(new THREE.IcosahedronGeometry(1, 0));

    this.fireball = new THREE.Mesh(ball, this.fireMat);
    this.fireball.scale.setScalar(0.01);
    this.corona = new THREE.Mesh(ball, this.coronaMat);
    this.group.add(this.fireball, this.corona);

    // chapéu: 20 colunas em volta do eixo × 4 bolhas no tubo do anel, mais uma camada de fora menor
    const cols = 20;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < 4; j++) {
        const outer = j === 3;
        this.capPuffs.push({
          mesh: new THREE.Mesh(outer ? rough : puff, this.topMat),
          theta: ((i + (j % 2) * 0.5) / cols) * Math.PI * 2 + rnd() * 0.12,
          phi: (j / 4) * Math.PI * 2 + rnd() * 0.5,
          spin: -(0.32 + rnd() * 0.12),
          layer: outer ? 0.25 : 0,
          s: (outer ? 0.2 : 0.3) + rnd() * 0.08,
          seed: rnd() * 10,
        });
      }
    // coroa: bolhas no alto do miolo (o chapéu não fica oco por cima)
    for (let i = 0; i < 7; i++) this.crown.push({ mesh: new THREE.Mesh(puff, this.topMat), a: (i / 7) * Math.PI * 2 + rnd(), r: i ? 0.22 : 0, s: i ? 0.3 : 0.38 });
    for (const p of this.capPuffs) this.cap.add(p.mesh);
    for (const c of this.crown) this.cap.add(c.mesh);
    this.cap.visible = false;
    this.group.add(this.cap);

    // coluna: miolo facetado (perfil girado, fino no meio) coberto de bolhas que sobem em espiral
    const profile = [
      [0.34, 0],
      [0.2, 0.06],
      [0.12, 0.2],
      [0.095, 0.5],
      [0.11, 0.8],
      [0.2, 0.97],
      [0.26, 1],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    this.stemCore = new THREE.Mesh(this.geo(new THREE.LatheGeometry(profile, 10)), this.stemMat);
    this.stemCore.visible = false;
    this.group.add(this.stemCore);
    for (let i = 0; i < 30; i++) {
      const mesh = new THREE.Mesh(i % 3 ? puff : rough, this.stemMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.stemPuffs.push({ mesh, theta: rnd() * Math.PI * 2, u: i / 30, speed: 0.09 + rnd() * 0.05, s: 0.11 + rnd() * 0.06 });
    }
    // colar de condensação em volta da coluna
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(rough, this.collarMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.collar.push({ mesh, a: (i / 14) * Math.PI * 2 + rnd() * 0.2, s: 0.8 + rnd() * 0.4 });
    }
    // onda de poeira rasteira: bolhas achatadas que correm para fora; as de dentro são sugadas e sobem um pouco
    for (let i = 0; i < 44; i++) {
      const mesh = new THREE.Mesh(i % 3 ? puff : rough, this.dustMat);
      mesh.visible = false;
      mesh.rotation.y = rnd() * Math.PI;
      this.group.add(mesh);
      this.dust.push({ mesh, angle: (i / 44) * Math.PI * 2 + rnd() * 0.15, s: (i % 2 ? 0.75 : 1.05) + rnd() * 0.35, rise: i % 4 === 0 ? 1 : 0 });
    }
    // véu: poucas manchas macias de fumaça em volta do chapéu (tiram o recorte duro da silhueta de longe)
    this.hazeMat = new THREE.SpriteMaterial({ map: smokeTexture(), color: '#9a8c7e', transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Sprite(this.hazeMat);
      s.visible = false;
      s.userData.a = (i / 12) * Math.PI * 2 + rnd() * 0.3;
      s.userData.k = 0.9 + rnd() * 0.3;
      this.group.add(s);
      this.haze.push(s);
    }
  }

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  /** Avança a animação; devolve false quando acabou (o chamador remove e descarta). */
  update(dt: number): boolean {
    this.t += dt;
    const t = this.t;
    const R = this.radius;
    if (!this.shocked && t >= this.shockDelay) {
      this.shocked = true;
      this.onShock();
    }
    // esfriamento: 1 (branco-quente) → 0 (fumaça fria) em ~12 s; o de baixo do chapéu esfria mais devagar
    const heat = Math.max(0, 1 - t / 12);
    const underHeat = Math.max(0, 1 - t / 18);
    const fade = 1 - smooth(18, 32, t);
    // vento leva o chapéu (e menos a coluna) depois dos primeiros segundos
    const drift = R * 0.9 * smooth(8, 32, t);

    // bola de fogo: cresce em 2 s, sobe e se funde ao chapéu; a coroa aditiva dá o halo laranja
    const grow = 1 - Math.exp(-t * 2.4);
    const rise = smooth(0.6, 13, t);
    const height = R * (0.35 + 1.85 * rise);
    const fireS = R * (0.1 + 0.42 * grow) * (1 - 0.5 * smooth(2, 7, t));
    this.fireball.position.y = height;
    this.fireball.scale.setScalar(fireS);
    const ft = 1 - heat;
    this.fireMat.color.setRGB(1, 0.96 - 0.5 * ft, 0.86 - 0.8 * Math.min(1, ft * 1.6));
    this.fireMat.opacity = Math.min(1, heat * 1.8) * (1 - smooth(4, 8, t));
    this.fireball.visible = this.fireMat.opacity > 0.01;
    this.corona.position.y = height;
    this.corona.scale.setScalar(fireS * 1.35);
    this.coronaMat.opacity = 0.55 * Math.min(1, t * 3) * (1 - smooth(2, 7, t));
    this.corona.visible = this.coronaMat.opacity > 0.01;

    // chapéu: anel que rola, abre e achata enquanto sobe; no fim espalha com o vento
    this.cap.visible = t > 0.5;
    if (this.cap.visible) {
      const k = smooth(0.5, 10, t);
      const late = smooth(14, 32, t);
      const ringR = R * (0.22 + 0.48 * k + 0.35 * late); // raio do anel (até o centro do tubo)
      const tubeR = R * (0.12 + 0.2 * k + 0.08 * late); // raio do tubo
      const flat = 0.85 - 0.25 * late; // achata no fim
      this.cap.position.set(WIND.x * drift, height + R * 0.08, WIND.z * drift);
      const grow2 = 1 + 0.5 * late;
      for (const p of this.capPuffs) {
        p.phi += p.spin * dt * (0.4 + 0.6 * (1 - late));
        const ph = p.phi;
        const rr = ringR + (tubeR + p.layer * tubeR) * Math.cos(ph);
        const wob = Math.sin(t * 1.3 + p.seed) * 0.05;
        p.mesh.position.set(Math.cos(p.theta) * rr, (tubeR * (1 + p.layer)) * Math.sin(ph) * flat + wob * R * 0.1, Math.sin(p.theta) * rr);
        const sz = p.s * (tubeR / R) * R * 2.6 * grow2 * (1 + wob);
        p.mesh.scale.set(sz, sz * 0.86, sz);
        p.mesh.rotation.set(p.seed + t * 0.07, p.theta, 0);
        const sn = Math.sin(ph);
        p.mesh.material = sn > 0.35 ? this.topMat : sn > -0.35 ? this.midMat : this.underMat;
      }
      for (const c of this.crown) {
        c.mesh.position.set(Math.cos(c.a) * c.r * ringR, tubeR * 0.75 * flat, Math.sin(c.a) * c.r * ringR);
        const sz = c.s * ringR * 1.5 * grow2;
        c.mesh.scale.set(sz, sz * 0.7, sz);
        c.mesh.rotation.y = c.a + t * 0.05;
      }
    }
    // cores: do laranja-ferrugem quente ao cinza-areia; o brilho é laranja-vermelho, só no começo e mais embaixo
    const warm = heat * heat;
    tint(this.topMat, mix3([0.52, 0.3, 0.18], [0.55, 0.51, 0.47], 1 - warm), '#ff5010', 0.9 * warm * warm, fade);
    tint(this.midMat, mix3([0.4, 0.21, 0.12], [0.43, 0.39, 0.35], 1 - warm), '#ff4008', 1.2 * warm, fade);
    tint(this.underMat, mix3([0.24, 0.12, 0.07], [0.27, 0.24, 0.22], 1 - underHeat), '#ff3a00', 1.3 * underHeat * underHeat, fade);
    tint(this.stemMat, mix3([0.36, 0.22, 0.14], [0.42, 0.38, 0.34], 1 - underHeat), '#ff4a08', 0.5 * underHeat * underHeat * underHeat, fade);

    // coluna: sobe do chão até o chapéu; bolhas sobem em espiral e engrossam perto do topo
    const stemOn = t > 0.9;
    const stemH = height * Math.min(1, Math.max(0, (t - 0.9) / 3));
    this.stemCore.visible = stemOn;
    if (stemOn) {
      const w = R * (0.85 + 0.45 * smooth(1, 10, t));
      this.stemCore.scale.set(w, Math.max(0.01, stemH), w);
      this.stemCore.position.set(WIND.x * drift * 0.35, 0, WIND.z * drift * 0.35);
      this.stemCore.rotation.z = Math.atan2(drift * 0.35, Math.max(1, stemH)) * -WIND.x * 0.6;
    }
    for (const p of this.stemPuffs) {
      p.mesh.visible = stemOn;
      if (!stemOn) continue;
      p.u = (p.u + p.speed * dt) % 1;
      p.theta += dt * 0.6;
      const u = p.u;
      // largura do perfil: larga na base, fina no meio, abre no alto
      const prof = 0.1 + 0.18 * Math.exp(-u * 9) + 0.12 * u * u * u;
      const r = R * prof * (0.85 + 0.45 * smooth(1, 10, t));
      const y = u * stemH;
      p.mesh.position.set(Math.cos(p.theta) * r + WIND.x * drift * 0.35 * u, y, Math.sin(p.theta) * r + WIND.z * drift * 0.35 * u);
      const sz = R * p.s * (0.7 + 0.8 * u) * (0.7 + 0.5 * smooth(1, 10, t));
      p.mesh.scale.set(sz, sz * 1.2, sz);
      p.mesh.rotation.y = p.theta;
    }

    // colar de condensação: abre em volta da coluna logo abaixo do chapéu e some
    const ck = (t - 1.5) / 4.5;
    const collarOn = ck > 0 && ck < 1;
    this.collarMat.opacity = collarOn ? 0.85 * Math.sin(ck * Math.PI) * fade : 0;
    for (const c of this.collar) {
      c.mesh.visible = collarOn;
      if (!collarOn) continue;
      const r = R * (0.3 + 0.55 * ck);
      c.mesh.position.set(Math.cos(c.a) * r, height * 0.72 + R * 0.05 * Math.sin(c.a * 3), Math.sin(c.a) * r);
      c.mesh.scale.set(R * 0.16 * c.s, R * 0.05 * c.s, R * 0.16 * c.s);
      c.mesh.rotation.y = c.a;
    }

    // poeira rasteira: corre até ~2,6 × raio e fica baixa; uma em cada quatro é sugada para a base da coluna
    const dk = smooth(0.3, 7, t);
    for (const d of this.dust) {
      d.mesh.visible = t > 0.3;
      const pull = d.rise * smooth(4, 14, t);
      const r = R * (0.3 + 2.3 * dk) * (d.s > 1 ? 1 : 0.82) * (1 - 0.7 * pull);
      d.mesh.position.set(Math.cos(d.angle) * r, R * (0.07 * d.s + 0.35 * pull), Math.sin(d.angle) * r);
      d.mesh.scale.set(R * 0.24 * d.s * (0.5 + dk), R * 0.16 * d.s * (1 + pull) * (0.8 + 0.4 * dk), R * 0.24 * d.s * (0.5 + dk));
    }
    this.dustMat.opacity = 0.92 * (1 - smooth(10, 26, t));

    // véu macio em volta do chapéu
    const hk = smooth(2, 8, t);
    this.hazeMat.opacity = 0.35 * hk * fade;
    this.hazeMat.color.setRGB(0.6 + 0.1 * (1 - warm), 0.5 + 0.12 * (1 - warm), 0.44 + 0.12 * (1 - warm), THREE.SRGBColorSpace);
    for (const s of this.haze) {
      s.visible = hk > 0;
      if (!s.visible) continue;
      const k = smooth(0.5, 14, t);
      const rr = R * (0.55 + 0.7 * k) * s.userData.k;
      s.position.set(Math.cos(s.userData.a) * rr + WIND.x * drift, height + R * 0.1, Math.sin(s.userData.a) * rr + WIND.z * drift);
      s.scale.setScalar(R * (0.6 + 0.5 * k) * s.userData.k);
    }

    return t < 32;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const g of this.geos) g.dispose();
    for (const m of [this.fireMat, this.coronaMat, this.topMat, this.midMat, this.underMat, this.stemMat, this.collarMat, this.dustMat, this.hazeMat]) m.dispose();
  }
}

function smokeMat(color: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, emissive: '#ff5a14', emissiveIntensity: 0, roughness: 1, flatShading: true, transparent: true });
}

function tint(m: THREE.MeshStandardMaterial, rgb: [number, number, number], glow: string, glowK: number, opacity: number): void {
  m.color.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
  m.emissive.set(glow);
  m.emissiveIntensity = glowK;
  m.opacity = opacity;
}

function mix3(a: [number, number, number], b: [number, number, number], k: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function smooth(a: number, b: number, x: number): number {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

/** Sorteio determinístico por ponto de impacto (a mesma explosão tem a mesma forma em todos os clientes). */
function mulberry(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let r = Math.imul(a ^ (a >>> 15), 1 | a);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
