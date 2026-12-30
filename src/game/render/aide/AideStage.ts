/**
 * Os rostos da abertura em cena (29/12, `docs/AJUDANTE_DE_ORDENS.md`): três pessoas, cada uma no seu lugar e com a sua luz, desenhadas pelo mesmo
 * renderizador do jogo (nenhum contexto a mais). Em tela cheia ocupam o quadro do mapa; no retrato, entram num retângulo por cima do quadro pronto.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Clip } from '../../audio/AudioService.ts';
import { Acting, readLips, SCORES, type Direction, type Track } from './acting.ts';
import { weigh, type Weights, MANNERS, type Who } from './express.ts';
import { LIPS } from './lips.ts';
import { Passage } from './passage.ts';
import { Person, picture } from './Person.ts';

/** Tomadas de tela cheia: o General Henderson recebe, o cabo avisa da guerra, o sargento responde da linha. */
export type AideShot = 'greet' | 'alarm' | 'post';
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const SHOT_WHO: Record<AideShot, Who> = {
  greet: 'vidal',
  alarm: 'lin',
  post: 'moreno',
};
/** O estrondo espera a imagem abrir depois do corte (s). */
const FLASH_AT = 0.42;
/** Pausa entre duas falas em sequência, quando o som está travado e só a legenda corre. */
const GAP = 0.18;
/** A carta na parede do estado-maior, atrás do general: centro dela na imagem do lugar (0 a 1, de baixo para cima). */
const WALL_MAP = { x: 0.35, y: 0.72 };
/** Quanto dura a saída de cada rosto para o mapa (s), a poeira na passagem e a luz com que o mapa começa. */
const LEAVE: Record<AideShot, { secs: number; dust: number; tint: V3 }> = {
  greet: { secs: 1.4, dust: 0, tint: [1, 0.84, 0.58] },
  alarm: { secs: 1, dust: 0, tint: [0.56, 0.64, 0.62] },
  post: { secs: 1, dust: 0.75, tint: [1, 0.76, 0.58] },
};
/** Chegada de um rosto por cima do mapa, e quanto tempo a luz do lugar leva para sair dele (s). */
const ARRIVE_S = 0.3;
/** Só com o lugar já inteiro na tela a câmera encontra a pessoa, até este segundo. */
const FOUND_S = 0.78;
/** Parte da saída em que a pessoa deixa o quadro; o mapa só aparece no fim dela. */
const AWAY = 0.5;
const TINT_S = 1.7;
/** O retrato abre e fecha em tanto (s) e fica mais um pouco depois da fala. */
const OPEN_S = 0.22;
const LINGER_S = 0.7;
const FOV = 24;
const HALF = Math.tan((FOV * Math.PI) / 360);

type V3 = readonly [number, number, number];
interface Place {
  key: { at: V3; color: string; k: number };
  rim: { at: V3; color: string; k: number };
  sky: readonly [string, string, number];
  /** O que se reflete no olho e na pele: placas de luz (cor, força, posição, tamanho). */
  around: readonly (readonly [string, number, V3, number])[];
  /** Parte do fundo que fica atrás do rosto quando a tela está em pé (0 a 1). */
  focus: number;
  plate: number;
  dust: string;
}
// prettier-ignore
const PLACES: Record<Who, Place> = {
  // sala do estado-maior: abajur de um lado, a noite na janela do outro
  vidal: { key: { at: [-4.6, 3.4, 6], color: '#ffdcae', k: 2.9 }, rim: { at: [6, 2.6, -4], color: '#9dbce6', k: 2.3 }, sky: ['#6f7a88', '#4a3423', 0.95], focus: 0.36, plate: 0.92, dust: '#d9b98a',
    around: [['#ffd6a0', 11, [-5, 3, 5], 2.6], ['#8fb4e0', 4, [7, 2, -1], 4], ['#5a4029', 0.8, [0, -6, 2], 9]] },
  // abrigo do rádio: uma lâmpada nua e os mostradores
  lin: { key: { at: [4.4, 4.2, 5.2], color: '#ffd29a', k: 2.8 }, rim: { at: [-6, 1.4, -3.4], color: '#7fb6a8', k: 2 }, sky: ['#56605e', '#33261a', 0.85], focus: 0.62, plate: 0.95, dust: '#c9b694',
    around: [['#ffce90', 16, [4.4, 4.6, 5], 1.5], ['#74b3a2', 3, [-7, 0, 1], 4], ['#ff9a4a', 2, [-3, -1, 6], 1.2]] },
  // linha de frente no fim da tarde: céu frio de cima, fogo no horizonte
  moreno: { key: { at: [-4.2, 1.5, 6.6], color: '#dcdcd6', k: 2.9 }, rim: { at: [-5.4, 0.6, -4.4], color: '#ff9550', k: 3.2 }, sky: ['#a8a59c', '#6a4e36', 1.45], focus: 0.3, plate: 0.9, dust: '#8d8478',
    around: [['#c3d2e2', 4.5, [-3, 5, 5], 5], ['#ff8a44', 6, [-7, -0.5, -2], 2.6], ['#3a2c20', 0.8, [0, -6, 2], 9]] },
};
const WHO = Object.keys(PLACES) as Who[];

export class AideStage {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
  private readonly key = new THREE.DirectionalLight();
  private readonly rim = new THREE.DirectionalLight();
  private readonly sky = new THREE.HemisphereLight();
  private readonly plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
    }),
  );
  private readonly motes: THREE.InstancedMesh;
  private readonly cast = {} as Record<
    Who,
    {
      person: Person;
      acting: Acting;
      plate: THREE.Texture;
      env: THREE.Texture;
      weights: Weights;
    }
  >;
  private readonly envs: THREE.WebGLRenderTarget[] = [];
  private readonly turn = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tracks = new Map<string, Track>();
  private readonly dir: Direction = {
    line: null,
    track: null,
    at: 0,
    stage: null,
    shock: Infinity,
    lens: { x: 0, y: 0 },
    soon: false,
    still: false,
  };

  shot: AideShot | null = null;
  /** Retrato aberto também em silêncio. */
  hold = false;
  /** Quem está em cena agora. */
  who: Who = 'vidal';
  private shotAt = 0;
  private readonly passage: Passage;
  /** Rosto saindo de cena por cima do mapa: desde quando, em quanto tempo e se a câmera entra na carta. */
  private leaving: { at: number; secs: number; dive: boolean; from: number } | null = null;
  private arriving = false;
  private left: { at: number; tint: V3 } | null = null;
  private line: {
    clips: readonly Clip[];
    since: number;
    heard: number;
  } | null = null;
  private quietAt = -Infinity;
  private open = 0;
  private odd = false;

  /** Baixa as três pessoas e os lugares delas. `voice`: a gravação que se ouve agora e o segundo dela. */
  static async load(gl: THREE.WebGLRenderer, accent: string, voice: () => { id: string; at: number } | null, still: boolean): Promise<AideStage> {
    const got = await Promise.all(WHO.map(async (w) => [w, await Person.load(w, accent), await picture(`${w}-lugar.webp`, true)] as const));
    return new AideStage(gl, got, voice, still);
  }

  private constructor(
    private readonly gl: THREE.WebGLRenderer,
    got: readonly (readonly [Who, Person, THREE.Texture])[],
    private readonly voice: () => { id: string; at: number } | null,
    private readonly still: boolean,
  ) {
    this.passage = new Passage(gl);
    const { scene, key, rim, sky, cam, plate } = this;
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, {
      left: -2.6,
      right: 2.6,
      top: 2.2,
      bottom: -4,
      near: 1,
      far: 18,
    });
    key.shadow.bias = -0.0012;
    key.shadow.normalBias = 0.018;
    key.shadow.radius = 3;
    plate.renderOrder = -10;
    plate.frustumCulled = false;
    plate.position.z = -40;
    cam.add(plate);
    scene.add(key, rim, sky, cam);
    const pm = new THREE.PMREMGenerator(gl);
    this.with(() => {
      for (const [who, person, tex] of got) {
        const env = pm.fromScene(room(PLACES[who]), 0.02);
        this.envs.push(env);
        person.root.visible = false;
        scene.add(person.root);
        this.cast[who] = {
          person,
          acting: new Acting(who),
          plate: tex,
          env: env.texture,
          weights: {},
        };
      }
    });
    pm.dispose();
    this.motes = new THREE.InstancedMesh(
      new THREE.TetrahedronGeometry(0.012),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      34,
    );
    this.motes.frustumCulled = false;
    scene.add(this.motes);
    this.enter('vidal');
  }

  /** Contexto gráfico devolvido (30/12): a luz de cada lugar foi desenhada pela placa uma vez só e se perdeu. */
  relight(): void {
    const pm = new THREE.PMREMGenerator(this.gl);
    for (const e of this.envs.splice(0)) e.dispose();
    this.with(() => {
      for (const who of Object.keys(this.cast) as (keyof typeof this.cast)[]) {
        const env = pm.fromScene(room(PLACES[who]), 0.02);
        this.envs.push(env);
        const was = this.cast[who].env;
        this.cast[who].env = env.texture;
        if (this.scene.environment === was) this.scene.environment = env.texture;
      }
    });
    pm.dispose();
  }

  /** Prepara tudo atrás da cobertura de carregamento: programas da placa e o primeiro desenho de cada pessoa, num canto de um pixel. */
  async warm(): Promise<void> {
    this.motes.visible = true;
    if (!this.still) await this.passage.warm();
    for (const who of WHO) {
      this.enter(who);
      this.update(performance.now(), 1 / 60, who);
      this.frame(1, 1);
      await this.with(() => this.gl.compileAsync(this.scene, this.cam));
      this.paint({ x: 0, y: 0, w: 1, h: 1 }, 1);
    }
    this.enter('vidal');
  }

  /** Começa a dizer as falas, na ordem. A voz é tocada por quem chama; aqui entra o rosto. */
  say(clips: readonly Clip[], lang: string): void {
    this.line = clips.length ? { clips, since: performance.now(), heard: 0 } : null;
    for (const c of clips) {
      const l = LIPS[lang]?.[c.id];
      if (l) this.tracks.set(c.id, readLips(l));
      else this.tracks.delete(c.id);
    }
    // o retrato já abre com a pessoa certa
    const first = clips[0] && SCORES[clips[0].id];
    if (first && !this.shot) this.enter(first.who);
  }

  play(shot: AideShot | null): void {
    // da primeira tomada não há mapa de onde vir
    this.arriving = shot !== null && shot !== 'greet' && !this.still;
    this.leaving = this.left = null;
    this.shot = shot;
    this.shotAt = performance.now();
    if (!shot) return;
    this.cast[SHOT_WHO[shot]].acting.reset();
    this.enter(SHOT_WHO[shot]);
    // de onde a câmera olha, já no primeiro quadro
    this.frame(this.last.w, this.last.h);
  }

  /** O rosto dá lugar ao mapa. `quick`: a pessoa pulou a cena. */
  leave(quick = false): void {
    // já saindo: termina como começou, sem pulo da câmera
    if (!this.shot || (quick && this.leaving)) return;
    if (this.still) return this.play(null);
    const at = performance.now();
    const { secs, tint } = LEAVE[this.shot];
    const from = this.away(at);
    this.arriving = false;
    this.leaving = { from, at, secs: quick ? 0.6 : secs, dive: !quick && this.shot === 'greet' };
    this.left = quick ? null : { at, tint };
  }

  /** Quanto a pessoa está fora do quadro (0 a 1): um rosto transparente em cima do mapa seria assombração, então ela nunca está nele quando os dois se misturam. */
  private away(now: number): number {
    const { leaving: l } = this;
    if (l) return l.from + (1 - l.from) * smooth(Math.min(1, (now - l.at) / 1000 / l.secs / AWAY));
    if (this.still || !this.shot || this.shot === 'greet') return 0;
    const s = (now - this.shotAt) / 1000;
    return 1 - smooth(Math.min(1, Math.max(0, (s - ARRIVE_S * 0.8) / (FOUND_S - ARRIVE_S * 0.8))));
  }

  /** O mapa também precisa ser desenhado, embaixo do rosto. */
  get passing(): boolean {
    return this.leaving !== null || this.arriving;
  }

  /** Guarda o rosto recém-desenhado, antes de o mapa entrar no lugar dele. */
  keep(): void {
    this.passage.keep();
  }

  /** Por cima do mapa: a luz do lugar de onde a câmera veio e o que resta do rosto. */
  layOver(now: number): void {
    const { shot, leaving, left } = this;
    let tint: V3 | null = null;
    if (left) {
      const k = 1 - (now - left.at) / 1000 / TINT_S;
      if (k > 0) tint = left.tint.map((v) => 1 + (v - 1) * smooth(k)) as unknown as V3;
      else this.left = null;
    }
    let gone = 1;
    if (shot && leaving) {
      const t = (now - leaving.at) / 1000 / leaving.secs;
      gone = (t - 0.46) / 0.54;
    } else if (shot && this.arriving) gone = 1 - (now - this.shotAt) / 1000 / ARRIVE_S;
    if (!tint && gone >= 1) return;
    this.passage.lay(tint, Math.min(1, Math.max(0, gone)), shot ? LEAVE[shot].dust : 0, now / 1000);
  }

  /** Falando agora, ou acabou de falar. */
  get talking(): boolean {
    return this.hold || this.line !== null || performance.now() - this.quietAt < LINGER_S * 1000;
  }

  /** Troca quem está em cena, com o lugar e a luz. */
  private enter(who: Who): void {
    this.who = who;
    const { key, rim, sky, scene, plate } = this;
    const p = PLACES[who];
    for (const w of WHO) if (this.cast[w]) this.cast[w].person.root.visible = w === who;
    key.position.set(...p.key.at);
    key.color.set(p.key.color);
    rim.position.set(...p.rim.at);
    rim.color.set(p.rim.color);
    sky.color.set(p.sky[0]);
    sky.groundColor.set(p.sky[1]);
    sky.intensity = p.sky[2];
    scene.environment = this.cast[who].env;
    const m = plate.material as THREE.MeshBasicMaterial;
    m.map = this.cast[who].plate;
    (this.motes?.material as THREE.MeshBasicMaterial | undefined)?.color.set(p.dust);
  }

  /** Duração média do quadro (s). */
  private lag = 1 / 60;

  update(now: number, dt: number, only?: Who): void {
    const said = this.speech(now);
    if (this.leaving && now - this.leaving.at >= this.leaving.secs * 1000) this.shot = this.leaving = null;
    if (now - this.shotAt >= ARRIVE_S * 1000) this.arriving = false;
    const { dir, shot } = this;
    // fora de cena, nada a calcular
    const step = Math.min(dt, 0.1);
    this.open = Math.min(1, Math.max(0, this.open + (this.talking && !shot ? step : -step) / OPEN_S));
    if (said && !shot && SCORES[said.id] && SCORES[said.id]!.who !== this.who) this.enter(SCORES[said.id]!.who);
    if (!shot && this.open <= 0 && !only) return;
    const s = shot ? (now - this.shotAt) / 1000 : Infinity;
    const track = said ? (this.tracks.get(said.id) ?? null) : null;
    dir.still = this.still;
    dir.line = track ? said!.id : null;
    dir.track = track;
    // o quadro calculado agora só aparece na tela um pouco depois, e mais ainda em aparelho lento: a boca é a daquele instante
    this.lag += (Math.min(dt, 0.1) - this.lag) * 0.1;
    dir.at = said ? said.at + Math.min(0.06, 1.5 * this.lag) : 0;
    dir.soon = !said && this.line !== null && !this.line.heard;
    dir.stage = null;
    dir.shock = Infinity;
    // apresenta a nação: olha para a carta na parede
    if (this.leaving?.dive) dir.stage = { yaw: -0.75, gazeX: -0.16, gazeY: 0.06, pitch: -0.05 };
    // estudava o mapa; percebe quem chegou e levanta os olhos
    else if (shot === 'greet' && s < 0.42)
      dir.stage = {
        yaw: 0.55,
        gazeX: 0.12,
        gazeY: -0.16,
        pitch: 0.1,
        frown: 0.35,
      };
    else if (shot === 'alarm') {
      dir.shock = s - FLASH_AT;
      // escutava o fone; o abrigo treme, procura o teto e só então encara e avisa
      if (s < FLASH_AT)
        dir.stage = {
          yaw: -0.42,
          gazeX: -0.1,
          gazeY: -0.2,
          pitch: 0.1,
          roll: 0.08,
          frown: 0.4,
        };
      else if (s < FLASH_AT + 0.42)
        dir.stage = {
          yaw: -0.2,
          gazeY: 0.2,
          pitch: -0.08,
          worry: 0.6,
          lid: 1.15,
        };
    } else if (shot === 'post' && s < 0.3) dir.stage = { yaw: -0.7, gazeX: -0.12, squint: 0.4, frown: 0.4 };
    const { acting: a, person, weights } = this.cast[this.who];
    a.step(step, dir);
    const h = a.head;
    this.turn.set(h.pitch, h.yaw, h.roll);
    // a cabeça gira na base do crânio, e o pescoço se inclina junto (a cabeça anda um pouco para o lado que olha); o tronco tem o próprio tempo
    const { skull, body, root } = person;
    skull.rotation.copy(this.turn);
    skull.position.set(0, -0.9, -0.62).add(this.pivot.set(0, 0.9, 0.62).applyEuler(this.turn));
    skull.position.x += h.yaw * 0.07 - h.roll * 0.28;
    skull.position.z += h.pitch * 0.22;
    skull.position.y += h.lift * 0.35 + h.lung * 0.012;
    body.position.y = h.lift + h.lung * 0.035;
    body.rotation.set(-0.014 * h.lung, h.turn, h.roll * 0.12);
    root.position.set(h.sway, 0, h.lean);
    root.rotation.set(h.lean * 0.1, 0, -h.sway * 0.22);
    // no retrato, com o jogo acima de 45 quadros, o rosto muda quadro sim, quadro não, e o mapa segue leve; abaixo disso, em todos, senão engasga
    this.odd = !this.odd;
    if (shot || only || this.odd || dt > 1 / 45) person.pose(weigh(a.mouth, a.look, MANNERS[this.who], weights), a.look.gazeX, a.look.gazeY, a.look.pupil);

    const p = PLACES[this.who];
    const boom = shot === 'alarm' && s > FLASH_AT ? Math.exp(-(s - FLASH_AT) * 2.4) : 0;
    // no abrigo a lâmpada falha com o tremor; na linha, o horizonte pisca
    const lamp = boom && !this.still ? 1 - boom * (0.45 + 0.4 * Math.sin(now / 31) * Math.sin(now / 47)) : 1;
    const guns = this.who === 'moreno' && !this.still ? 0.8 + 0.35 * Math.max(0, Math.sin(now / 410) * Math.sin(now / 173)) : 1;
    this.key.intensity = p.key.k * lamp;
    this.rim.intensity = p.rim.k * guns;
    this.scene.environmentIntensity = 0.8 * (0.4 + 0.6 * lamp);
    (this.plate.material as THREE.MeshBasicMaterial).color.setScalar(p.plate * (0.3 + 0.7 * lamp) * (0.96 + 0.04 * guns));
    this.shake = this.still ? 0 : boom * 0.05;
    this.drift(now / 1000, boom);
  }

  private readonly pivot = new THREE.Vector3();
  private readonly last = { w: 16, h: 9 };
  private shake = 0;

  /** Desenha em tela cheia, no lugar do mapa. `w`, `h` em px da página. */
  drawFull(now: number, w: number, h: number): void {
    const s = (now - this.shotAt) / 1000;
    this.frame(w, h, s);
    this.paint(null, h);
  }

  /** Desenha o retrato por cima do quadro do mapa, abrindo do meio como um obturador. Devolve se há o que ver. */
  drawInset(box: Box, h: number): boolean {
    if (this.open <= 0.01 || box.w < 8) return false;
    const k = this.open * this.open * (3 - 2 * this.open);
    this.frame(box.w, box.h);
    this.paint(box, h, k);
    return true;
  }

  get insetOpen(): number {
    return this.open;
  }

  dispose(): void {
    for (const w of WHO) {
      this.cast[w].person.dispose();
      this.cast[w].plate.dispose();
    }
    for (const e of this.envs) e.dispose();
    for (const o of [this.plate, this.motes]) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    this.motes.dispose();
    this.passage.dispose();
    this.soft?.to.dispose();
    (this.soft?.quad.material as THREE.Material | undefined)?.dispose();
    this.soft?.quad.dispose();
    this.key.shadow.map?.dispose();
  }

  /** O que se ouve agora; com o som travado, a fala corre pelo relógio, junto com a legenda. */
  private speech(now: number): { id: string; at: number } | null {
    const v = this.voice();
    const l = this.line;
    if (!l) return null;
    if (v && l.clips.some((c) => c.id === v.id)) {
      // já tem hora para sair: a boca espera por ela, fechada
      if (v.at < 0) return null;
      l.heard = now;
      return v;
    }
    let at = (now - l.since) / 1000 - 0.45;
    const all = l.clips.reduce((n, c) => n + (this.tracks.get(c.id)?.secs ?? 0) + GAP, 0);
    if (l.heard ? now - l.heard > 600 : at > all) {
      this.line = null;
      this.quietAt = now;
      return null;
    }
    // já se ouviu a voz: entre uma fala e outra, a boca espera fechada. Antes disso, dá um instante para o som chegar
    if (l.heard || at < 0) return null;
    for (const c of l.clips) {
      const secs = this.tracks.get(c.id)?.secs ?? 0;
      if (at < secs) return { id: c.id, at };
      at -= secs + GAP;
    }
    return null;
  }

  /** Enquadra a pessoa na proporção pedida: em pé, mais longe; deitado, fora do centro, com o lugar ao lado. */
  private frame(w: number, h: number, s = 0): void {
    if (this.shot && w > 1) Object.assign(this.last, { w, h });
    const { cam, shot } = this;
    const aspect = w / h;
    const full = shot !== null;
    // em tela cheia cabe o capacete com folga; no retrato, só o rosto
    const wide = full ? 2.7 : 2.25;
    const tall = full ? 3.5 : 2.75;
    let d = Math.max(tall / (2 * HALF), wide / (2 * HALF * aspect));
    let ang = full ? 0 : this.who === 'lin' ? 0.28 : -0.28;
    let tx = 0;
    let ty = full ? -0.42 : -0.12;
    const side = shot === 'alarm' ? -1 : 1;
    if (full) {
      const k = this.still ? 0.5 : Math.min(1, s / 4);
      d *= shot === 'greet' ? 1.06 - 0.07 * k : 1.02 - 0.05 * k;
      ang = -side * (0.42 - 0.1 * k);
      // deitado, as faixas de cinema comem um pouco de cima e de baixo
      if (aspect > 1.2) {
        tx = 0.75 * side;
        d *= 1.23;
        ty += 0.1;
      }
      // em pé sobra altura: o rosto fica acima do meio, com a farda embaixo
      ty -= Math.max(0, d * 2 * HALF - tall) * 0.1;
    }
    cam.position.set(tx + Math.sin(ang) * d + Math.sin(s * 71) * this.shake, ty + 0.12 + Math.sin(s * 83 + 1) * this.shake, Math.cos(ang) * d);
    cam.lookAt(tx, ty, -0.1);
    this.dir.lens.x = Math.atan2(cam.position.x, cam.position.z);
    this.dir.lens.y = Math.atan2(cam.position.y, d);
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    // o fundo cobre a tela toda e anda menos que o rosto: longe
    const p = this.plate;
    const back = -p.position.z * 2 * HALF * 1.12;
    const size = Math.max(back, (back * aspect) / (16 / 9));
    p.scale.set((size * 16) / 9, size, 1);
    const spare = ((size * 16) / 9 - back * aspect) / 2;
    p.position.x = Math.max(-spare, Math.min(spare, (0.5 - PLACES[this.who].focus) * ((size * 16) / 9))) + (ang + side * 0.37) * 5;
    p.position.y = -this.shake * 6;
    if (full && this.leaving?.dive) {
      // passa pelo ombro dele e entra na carta
      const t = Math.min(1, (performance.now() - this.leaving.at) / 1000 / this.leaving.secs);
      const e = smooth(t);
      // ele sai de lado primeiro
      const by = 4.1 * smooth(Math.min(1, t / 0.62));
      const on = d * 0.5 * e;
      cam.position.x -= Math.cos(ang) * by + Math.sin(ang) * on;
      cam.position.z += Math.sin(ang) * by - Math.cos(ang) * on;
      const wide = p.scale.x * (1 + 1.1 * e);
      p.scale.multiplyScalar(1 + 1.1 * e);
      p.position.x += ((0.5 - WALL_MAP.x) * wide - p.position.x) * e;
      p.position.y += ((0.5 - WALL_MAP.y) * p.scale.y - p.position.y) * e;
    } else if (full) {
      // a câmera desliza para o lado vazio e a pessoa sai pela borda mais perto; o fundo, longe, anda menos
      const out = this.away(performance.now());
      const by = side * (d * HALF * aspect - Math.abs(tx) + 2.5) * out;
      cam.position.x += Math.cos(ang) * by;
      cam.position.z -= Math.sin(ang) * by;
      const wide = p.scale.x;
      p.scale.multiplyScalar(1 + 0.3 * out);
      p.position.x -= side * 0.12 * wide * out;
    }
    this.cast[this.who].person.detail(full ? (h < 520 || w < 520 ? 0.67 : 1) : 0.34, (2 * HALF) / (h * this.gl.getPixelRatio()));
  }

  /** Roda com as sombras e o tom deste estúdio, e devolve o renderizador como o jogo deixou. */
  private with<R>(run: () => R): R {
    const { gl } = this;
    const keep = {
      on: gl.shadowMap.enabled,
      due: gl.shadowMap.needsUpdate,
      exp: gl.toneMappingExposure,
      map: gl.toneMapping,
      clear: gl.autoClear,
      to: gl.getRenderTarget(),
    };
    gl.shadowMap.enabled = true;
    gl.shadowMap.needsUpdate = true;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.74;
    gl.setRenderTarget(null);
    try {
      return run();
    } finally {
      gl.setRenderTarget(keep.to);
      gl.shadowMap.enabled = keep.on;
      gl.shadowMap.needsUpdate = keep.due;
      gl.toneMappingExposure = keep.exp;
      gl.toneMapping = keep.map;
      gl.autoClear = keep.clear;
    }
  }

  private readonly view = new THREE.Vector4();
  /** Onde o jogo desenha sem suavizar bordas (qualidade baixa), o rosto passa por um quadro suavizado: fio de cabelo serrilhado estraga tudo. */
  private soft: { to: THREE.WebGLRenderTarget; quad: FullScreenQuad } | null = null;

  private smooth(w: number, h: number): NonNullable<AideStage['soft']> {
    this.soft ??= {
      to: new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        samples: 4,
      }),
      quad: new FullScreenQuad(
        new THREE.ShaderMaterial({
          uniforms: { map: { value: null } },
          vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
          fragmentShader:
            'uniform sampler2D map; varying vec2 vAt; void main() { gl_FragColor = vec4( texture2D( map, vAt ).rgb, 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
          depthTest: false,
          depthWrite: false,
        }),
      ),
    };
    this.soft.to.setSize(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    return this.soft;
  }

  private paint(box: Box | null, h: number, k = 1): void {
    const { gl, view } = this;
    this.with(() => {
      const draw = this.crisp(box ? box.w : this.gl.domElement.width / gl.getPixelRatio(), box ? box.h : h);
      if (!box) return draw();
      gl.getViewport(view);
      const y = h - box.y - box.h;
      gl.setViewport(box.x, y, box.w, box.h);
      gl.setScissor(box.x, y + (box.h * (1 - k)) / 2, box.w, box.h * k);
      gl.setScissorTest(true);
      gl.autoClear = true;
      draw();
      gl.setScissorTest(false);
      gl.setViewport(view);
    });
  }

  /** Deixa pronto o que vai para a tela, antes de recortar o retrato nela. */
  private crisp(w: number, h: number): () => void {
    const { gl } = this;
    if (gl.getContextAttributes().antialias) return () => gl.render(this.scene, this.cam);
    const k = gl.getPixelRatio();
    const { to, quad } = this.smooth(w * k, h * k);
    gl.setRenderTarget(to);
    gl.render(this.scene, this.cam);
    gl.setRenderTarget(null);
    (quad.material as THREE.ShaderMaterial).uniforms.map!.value = to.texture;
    return () => quad.render(gl);
  }

  private readonly spot = new THREE.Object3D();
  /** Poeira no ar; com o estrondo, a que cai do teto. */
  private drift(t: number, boom: number): void {
    this.motes.visible = !this.still && this.shot !== null;
    if (!this.motes.visible) return;
    const o = this.spot;
    const wind = this.who === 'moreno' ? 0.5 : 0.05;
    for (let i = 0; i < this.motes.count; i++) {
      const r = (k: number): number => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
      const fall = (r(2) * 5 + t * (0.05 + 0.06 * r(1))) % 5;
      o.position.set(((r(3) * 7 + t * wind * (0.6 + r(4))) % 7) - 3.5, 2.3 - fall - boom * (1 - boom) * 2 * r(6), -2.2 + r(5) * 3.4);
      o.rotation.set(t * 0.7 + i, t * 0.4, i);
      o.scale.setScalar(0.5 + r(6) + (this.who === 'lin' ? boom * 1.4 : 0));
      o.updateMatrix();
      this.motes.setMatrixAt(i, o.matrix);
    }
    this.motes.instanceMatrix.needsUpdate = true;
  }
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Sala vazia com as placas de luz do lugar: só para o reflexo. */
function room(p: Place): THREE.Scene {
  const s = new THREE.Scene();
  s.background = new THREE.Color(p.sky[1]).multiplyScalar(0.12);
  for (const [color, k, at, size] of p.around) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(k),
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    s.add(m);
  }
  return s;
}
