import * as THREE from 'three';

/**
 * Flare de lente dos lançamentos (VFX, 13/12): o silo de mísseis e o Programa Espacial acendem um flare preso à câmera
 * (reflexos ao longo da linha fonte → centro da tela, raio anamórfico e brilho na fonte). É um efeito de lente, não do
 * mundo: só aparece com a fonte na tela, some se algo (terreno, prédio) a tapa, é discreto de dia e marcante à noite, e
 * nunca fica ligado: cada fonte precisa ser renovada a cada quadro (`feed`); sem renovação, apaga em fração de segundo.
 *
 * Tudo é alocado uma vez (um conjunto fixo de quads por vaga); o quadro só move, escala e muda a opacidade.
 */

export type FlarePresetName = 'silo' | 'space' | 'blast';

interface Ghost {
  /** Posição na linha fonte → centro: 1 = na fonte, 0 = no centro, negativo = do outro lado. */
  at: number;
  /** Tamanho em fração da altura da tela. */
  size: number;
  color: string;
  alpha: number;
  /** 'hex' (abertura do diafragma, facetada como o resto do jogo) ou 'disc'. */
  shape: 'hex' | 'disc';
}

export interface FlarePreset {
  /** Brilho na fonte (fração da altura da tela). */
  glare: { size: number; color: string; alpha: number };
  /** Raio anamórfico horizontal (largura em fração da largura da tela). */
  streak: { width: number; thick: number; color: string; alpha: number };
  /** Anel em volta da fonte (só o do espaço). */
  ring?: { size: number; color: string; alpha: number };
  ghosts: Ghost[];
  /** Pico extra no acendimento: multiplica o brilho no início e cai em `kickTime` segundos. */
  kick: number;
  kickTime: number;
  /** Ritmos (1/s) de subida e de queda da intensidade suavizada. */
  attack: number;
  release: number;
  /** Quanto os reflexos valem de dia (0..1; à noite valem 1). */
  dayGhosts: number;
}

export const FLARE_PRESETS: Record<FlarePresetName, FlarePreset> = {
  // silo: quente, curto e violento: um pico forte na ignição que assenta logo, poucos reflexos âmbar
  silo: {
    glare: { size: 0.24, color: '#ffb36b', alpha: 0.9 },
    streak: { width: 1.15, thick: 0.035, color: '#ffa25a', alpha: 0.75 },
    ghosts: [
      { at: 0.55, size: 0.05, color: '#ff8a3c', alpha: 0.35, shape: 'hex' },
      { at: 0.18, size: 0.09, color: '#ffc27a', alpha: 0.22, shape: 'hex' },
      { at: -0.35, size: 0.06, color: '#d2ff9a', alpha: 0.2, shape: 'disc' },
      { at: -0.8, size: 0.14, color: '#ff9b52', alpha: 0.16, shape: 'hex' },
    ],
    kick: 1.9,
    kickTime: 0.7,
    attack: 18,
    release: 7,
    dayGhosts: 0.35,
  },
  // espaço: frio e longo: cadeia de reflexos azulados e violeta, anel de halo e queda lenta conforme o foguete sobe
  space: {
    glare: { size: 0.26, color: '#e4eeff', alpha: 0.85 },
    streak: { width: 1.35, thick: 0.028, color: '#bcd6ff', alpha: 0.6 },
    ring: { size: 0.3, color: '#9fc2ff', alpha: 0.16 },
    ghosts: [
      { at: 0.72, size: 0.03, color: '#ffe6c2', alpha: 0.3, shape: 'disc' },
      { at: 0.45, size: 0.06, color: '#a8c8ff', alpha: 0.24, shape: 'hex' },
      { at: 0.2, size: 0.04, color: '#c9a8ff', alpha: 0.22, shape: 'hex' },
      { at: -0.1, size: 0.1, color: '#8fb4ff', alpha: 0.14, shape: 'hex' },
      { at: -0.42, size: 0.05, color: '#b2fff0', alpha: 0.2, shape: 'disc' },
      { at: -0.7, size: 0.17, color: '#7f9fff', alpha: 0.1, shape: 'hex' },
      { at: -1.05, size: 0.08, color: '#d7c2ff', alpha: 0.16, shape: 'hex' },
    ],
    kick: 1.25,
    kickTime: 1.6,
    attack: 6,
    release: 1.6,
    dayGhosts: 0.45,
  },
  // explosão grande (16/12): clarão quente de fração de segundo, brilho pequeno, risco curto e só dois reflexos fracos;
  // sobe quase na hora e cai rápido (a bola de fogo esfria em menos de um segundo)
  blast: {
    glare: { size: 0.14, color: '#ffc285', alpha: 0.7 },
    streak: { width: 0.55, thick: 0.02, color: '#ffb070', alpha: 0.45 },
    ghosts: [
      { at: 0.4, size: 0.035, color: '#ff9b52', alpha: 0.18, shape: 'hex' },
      { at: -0.5, size: 0.07, color: '#ffc27a', alpha: 0.1, shape: 'hex' },
    ],
    kick: 1.3,
    kickTime: 0.25,
    attack: 30,
    release: 5,
    dayGhosts: 0.2,
  },
};

/** Vagas simultâneas (mais que isso, a fonte mais fraca fica sem flare). */
export const MAX_FLARES = 4;
const MAX_GHOSTS = 8;
/** Distância dos quads à câmera (além do plano próximo, 0,5). */
const DEPTH = 1;
/** Intervalo entre os testes de oclusão de cada fonte. */
const OCCLUDE_EVERY = 0.12;

interface Slot {
  key: string;
  preset: FlarePresetName;
  pos: THREE.Vector3;
  /** Intensidade pedida neste quadro (0 se a fonte não foi renovada). */
  target: number;
  fed: boolean;
  /** Intensidade suavizada. */
  level: number;
  /** Visibilidade suavizada (tela e oclusão). */
  vis: number;
  blocked: boolean;
  occAcc: number;
  age: number;
  used: boolean;
  glare: THREE.Mesh;
  streak: THREE.Mesh;
  ring: THREE.Mesh;
  ghosts: THREE.Mesh[];
}

let hexTex: THREE.Texture | null = null;
let discTex: THREE.Texture | null = null;
let ringTex: THREE.Texture | null = null;
let glareTex: THREE.Texture | null = null;
let streakTex: THREE.Texture | null = null;

/** Textura gerada em memória (sem canvas): branca com o desenho na transparência. */
function dataTexture(size: number, alpha: (u: number, v: number) => number, height = size): THREE.Texture {
  const data = new Uint8Array(size * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5;
      const v = (y + 0.5) / height - 0.5;
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(Math.max(0, Math.min(1, alpha(u, v))) * 255);
    }
  const t = new THREE.DataTexture(data, size, height);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Hexágono de borda macia e miolo mais ralo (o reflexo da íris). */
export function hexAlpha(u: number, v: number): number {
  const x = Math.abs(u) * 2;
  const y = Math.abs(v) * 2;
  // distância ao hexágono regular de "raio" 1 (vértices no eixo x)
  const d = Math.max(y / 0.866, (x + y / Math.sqrt(3)) / 1);
  const edge = 1 - smooth(0.82, 0.96, d);
  return edge * (0.45 + 0.55 * smooth(0.3, 0.92, d));
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function textures(): { hex: THREE.Texture; disc: THREE.Texture; ring: THREE.Texture; glare: THREE.Texture; streak: THREE.Texture } {
  // raio anamórfico: cai devagar no comprimento e depressa na altura, com um ponto mais largo no centro
  streakTex ??= dataTexture(
    256,
    (u, v) => {
      const x = Math.abs(u) * 2;
      const y = Math.abs(v) * 2;
      return Math.pow(1 - x, 2.2) * Math.exp(-y * y * 40) * 0.9 + Math.exp(-(x * x * 30 + y * y * 6)) * 0.8;
    },
    32,
  );
  // brilho neutro (a cor vem do preset): miolo duro e cauda curta
  glareTex ??= dataTexture(64, (u, v) => {
    const d = Math.hypot(u, v) * 2;
    return Math.max(0, Math.exp(-d * d * 9) * 0.85 + Math.exp(-d * 3.2) * 0.3 - 0.012) * (1 - smooth(0.85, 1, d));
  });
  hexTex ??= dataTexture(64, hexAlpha);
  discTex ??= dataTexture(64, (u, v) => {
    const d = Math.hypot(u, v) * 2;
    return (1 - smooth(0.7, 1, d)) * (0.5 + 0.5 * d);
  });
  ringTex ??= dataTexture(128, (u, v) => {
    const d = Math.hypot(u, v) * 2;
    return Math.exp(-Math.pow((d - 0.86) / 0.05, 2));
  });
  return { hex: hexTex, disc: discTex, ring: ringTex, glare: glareTex, streak: streakTex };
}

const quad = new THREE.PlaneGeometry(1, 1);
const ndc = new THREE.Vector3();
const toSrc = new THREE.Vector3();
const look = new THREE.Vector3();

/** Diz se algo do mundo tapa o caminho entre a câmera e a fonte. */
export type FlareOccluder = (from: THREE.Vector3, to: THREE.Vector3) => boolean;

export class LensFlares {
  /** Grupo que segue a câmera (os quads ficam no espaço dela, a `DEPTH` à frente). */
  readonly group = new THREE.Group();
  private readonly slots: Slot[] = [];
  /** Teste de oclusão (o runtime liga ao terreno e aos prédios); sem ele, nada tapa. */
  occluder: FlareOccluder | null = null;

  constructor(private readonly scene: THREE.Scene) {
    this.group.name = 'lens-flares';
    this.group.matrixAutoUpdate = false;
    this.group.frustumCulled = false;
    scene.add(this.group);
    // uma vaga pronta e apagada desde o início (19/12): o pré-aquecimento compila os materiais dela e o primeiro
    // foguete, silo ou explosão grande só acende o que já existe, sem travada
    this.makeSlot();
  }

  /** Quantas fontes estão acesas (para os testes e o painel). */
  get active(): number {
    let n = 0;
    for (const s of this.slots) if (s.used) n++;
    return n;
  }

  /** Brilho atual de uma fonte (0 se não existe): para os testes. */
  levelOf(key: string): number {
    const s = this.slots.find((x) => x.used && x.key === key);
    return s ? s.level * s.vis : 0;
  }

  /**
   * Pede o flare da fonte `key` neste quadro, em `at` (mundo), com intensidade 0..1. Chame a cada quadro enquanto a
   * fonte brilha; se parar de chamar, o flare se apaga sozinho.
   */
  feed(key: string, preset: FlarePresetName, at: THREE.Vector3, intensity: number): void {
    let s = this.slots.find((x) => x.used && x.key === key);
    if (!s) {
      if (intensity <= 0.01) return;
      s = this.slots.find((x) => !x.used);
      if (!s && this.slots.length < MAX_FLARES) s = this.makeSlot();
      if (!s) {
        // todas ocupadas: toma a vaga da mais fraca, se esta for mais forte
        const weakest = this.slots.reduce((a, b) => (a.level < b.level ? a : b));
        if (weakest.level >= intensity) return;
        s = weakest;
      }
      s.used = true;
      s.key = key;
      s.level = 0;
      s.vis = 0;
      s.blocked = false;
      s.occAcc = OCCLUDE_EVERY;
      s.age = 0;
    }
    s.preset = preset;
    s.pos.copy(at);
    s.target = Math.max(s.fed ? s.target : 0, Math.min(1, Math.max(0, intensity)));
    s.fed = true;
  }

  private makeSlot(): Slot {
    const tex = textures();
    const mat = (map: THREE.Texture): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
    const mesh = (map: THREE.Texture): THREE.Mesh => {
      const m = new THREE.Mesh(quad, mat(map));
      m.renderOrder = 998;
      m.frustumCulled = false;
      m.visible = false;
      this.group.add(m);
      return m;
    };
    const s: Slot = {
      key: '',
      preset: 'silo',
      pos: new THREE.Vector3(),
      target: 0,
      fed: false,
      level: 0,
      vis: 0,
      blocked: false,
      occAcc: 0,
      age: 0,
      used: false,
      glare: mesh(tex.glare),
      streak: mesh(tex.streak),
      ring: mesh(tex.ring),
      ghosts: Array.from({ length: MAX_GHOSTS }, () => mesh(tex.hex)),
    };
    this.slots.push(s);
    return s;
  }

  /** Avança um quadro: suaviza, testa a oclusão de tempos em tempos e posiciona os quads diante da câmera. */
  update(dt: number, camera: THREE.PerspectiveCamera, night: number): void {
    camera.updateMatrixWorld();
    this.group.matrix.copy(camera.matrixWorld);
    this.group.matrixWorld.copy(camera.matrixWorld);
    this.group.updateMatrixWorld(true);
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * DEPTH;
    const halfW = halfH * camera.aspect;
    const tex = textures();
    for (const s of this.slots) {
      if (!s.used) continue;
      const p = FLARE_PRESETS[s.preset];
      s.age += dt;
      const fed = s.fed;
      const target = fed ? s.target : 0;
      s.fed = false;
      s.target = 0;
      // sem renovação apaga mais depressa: o flare nunca fica ligado sozinho
      const rate = target > s.level ? p.attack : p.release * (fed ? 1 : 1.8);
      s.level += (target - s.level) * (1 - Math.exp(-rate * dt));
      // tela: na frente da câmera e perto do quadro (some aos poucos na borda)
      toSrc.subVectors(s.pos, camera.position);
      const inFront = toSrc.dot(camera.getWorldDirection(look)) > 0;
      ndc.copy(s.pos).project(camera);
      const edge = Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
      const onScreen = inFront ? 1 - smooth(0.92, 1.12, edge) : 0;
      // oclusão: um raio da câmera até a fonte, poucas vezes por segundo
      s.occAcc += dt;
      if (s.occAcc >= OCCLUDE_EVERY && onScreen > 0) {
        s.occAcc = 0;
        s.blocked = this.occluder ? this.occluder(camera.position, s.pos) : false;
      }
      const visTarget = s.blocked ? 0 : onScreen;
      s.vis += (visTarget - s.vis) * (1 - Math.exp(-14 * dt));
      const kick = 1 + (p.kick - 1) * Math.max(0, 1 - s.age / p.kickTime);
      const k = Math.min(1.6, s.level * s.vis * kick);
      if (s.level < 0.004 && target === 0) {
        this.release(s);
        continue;
      }
      // dia: o sol compete, o flare encolhe no brilho e nos reflexos; noite: é a coisa mais clara da cena
      const day = 1 - night;
      const glareK = k * (0.55 + 0.45 * night);
      const ghostK = k * (p.dayGhosts * day + night);
      const sx = ndc.x * halfW;
      const sy = ndc.y * halfH;
      const H = halfH * 2;
      place(s.glare, sx, sy, p.glare.size * H * (0.8 + 0.4 * k), p.glare.size * H * (0.8 + 0.4 * k), p.glare.color, p.glare.alpha * glareK);
      place(s.streak, sx, sy, p.streak.width * halfW * 2 * (0.7 + 0.3 * k), p.streak.thick * H * 2, p.streak.color, p.streak.alpha * glareK * (0.5 + 0.5 * night));
      if (p.ring) place(s.ring, sx, sy, p.ring.size * H, p.ring.size * H, p.ring.color, p.ring.alpha * ghostK);
      else s.ring.visible = false;
      for (let i = 0; i < MAX_GHOSTS; i++) {
        const g = p.ghosts[i];
        const m = s.ghosts[i]!;
        if (!g) {
          m.visible = false;
          continue;
        }
        (m.material as THREE.MeshBasicMaterial).map = g.shape === 'hex' ? tex.hex : tex.disc;
        // os reflexos mais longe da fonte crescem um pouco quando ela vai para a borda
        const spread = 1 + Math.abs(g.at - 1) * edge * 0.25;
        place(m, sx * g.at, sy * g.at, g.size * H * spread, g.size * H * spread, g.color, g.alpha * ghostK);
        m.rotation.z = 0.3;
      }
    }
  }

  private release(s: Slot): void {
    s.used = false;
    s.level = 0;
    s.vis = 0;
    s.glare.visible = s.streak.visible = s.ring.visible = false;
    for (const g of s.ghosts) g.visible = false;
  }

  dispose(): void {
    for (const s of this.slots) for (const m of [s.glare, s.streak, s.ring, ...s.ghosts]) (m.material as THREE.Material).dispose();
    // as texturas geradas são do módulo (uma só para todas as vagas) e ficam para a próxima partida
    this.scene.remove(this.group);
    this.slots.length = 0;
  }
}

const tmpColor = new THREE.Color();

function place(m: THREE.Mesh, x: number, y: number, w: number, h: number, color: string, alpha: number): void {
  const mat = m.material as THREE.MeshBasicMaterial;
  if (alpha <= 0.003) {
    m.visible = false;
    return;
  }
  m.visible = true;
  m.position.set(x, y, -DEPTH);
  m.scale.set(w, h, 1);
  mat.color.copy(tmpColor.set(color));
  mat.opacity = Math.min(1, alpha);
}
