import { MENU_CHUNKS, placeChunk } from '../ui/menuMusic.ts';
import { describe, expect, it } from 'vitest';
import { AudioService, DEFAULT_VOLUMES, ENGINE_CLASSES, EPOCH_ANNOUNCE, epochRadioFiles, EPOCH_FILE, EXTRA_SAMPLES, FILM_SYNC, MUSIC_CEIL, MUSIC_LEVEL, MUSIC_SETS, PRODUCTION_SOUND, SAMPLES, TRACKS, audioLatency, combatPost, musicPathGain, nextTrack, pickVictim, spatialMix } from '../game/audio/AudioService.ts';
import { parseSettings, type Settings } from '../state/useSettingsStore.ts';

const L = { x: 50, y: 50, dist: 30, yaw: 0 };

describe('áudio contextual (Fase 7)', () => {
  it('atenua com a distância, silencia longe demais e põe à direita o que está à direita na tela', () => {
    const near = spatialMix(L, 52, 50)!;
    const far = spatialMix(L, 100, 50)!;
    expect(near.gain).toBeGreaterThan(far.gain);
    expect(spatialMix(L, 50 + 200, 50)).toBeNull();
    // yaw 0: a direita da câmera é +x
    expect(spatialMix(L, 70, 50)!.pan).toBeGreaterThan(0);
    expect(spatialMix(L, 30, 50)!.pan).toBeLessThan(0);
    // câmera afastada: ouve mais longe, porém mais baixo de perto
    const zoomedOut = { ...L, dist: 120 };
    expect(spatialMix(zoomedOut, 50 + 150, 50)).not.toBeNull();
    expect(spatialMix(zoomedOut, 52, 50)!.gain).toBeLessThan(near.gain);
  });

  it('pós-processamento: longe, o tiro perde agudo, ganha reverberação e eco e chega atrasado; explosão tem subgrave', () => {
    const nearF = spatialMix(L, 52, 50)!.far;
    const farF = spatialMix(L, 100, 50)!.far;
    expect(nearF).toBeLessThan(0.15);
    expect(farF).toBeGreaterThan(0.5);
    const a = combatPost('rifle', nearF)!;
    const b = combatPost('rifle', farF)!;
    expect(b.cutoff).toBeLessThan(a.cutoff / 2);
    expect(b.wet).toBeGreaterThan(a.wet);
    expect(b.echo).toBeGreaterThan(a.echo);
    expect(b.delay).toBeGreaterThan(a.delay);
    expect(a.sub).toBe(0);
    expect(combatPost('explosion_big', farF)!.sub).toBeGreaterThan(0.4);
    // passagem de avião não atrasa; som sem posição (nuclear, foguete espacial) não passa pelo tratamento
    expect(combatPost('jet', 1)!.delay).toBe(0);
    expect(combatPost('nuclear_blast', 0.5)).toBeNull();
  });

  it('limite de vozes: descarta a de menor prioridade; som menos importante fica de fora', () => {
    const voices = [{ priority: 1 }, { priority: 3 }, { priority: 2 }];
    expect(pickVictim(voices, 1, 4)).toBe(-1);
    expect(pickVictim(voices, 6, 3)).toBe(0); // impacto de míssil corta um tiro de fuzil
    expect(pickVictim(voices, 1, 3)).toBeNull(); // outro fuzil não corta nada
  });

  it('toda gravação citada pelos sons existe em public/sfx (gerada por scripts/sfx-preparar.py)', () => {
    const sets = Object.values(SAMPLES).flatMap((s) => (Array.isArray(s) ? s : [s]));
    const names = new Set([...sets.flatMap((x) => [...x.files, ...(x.layer?.files ?? [])]), ...EXTRA_SAMPLES]);
    expect(names.size).toBeGreaterThan(100);
    const files = new Set(Object.keys(import.meta.glob('../../public/sfx/*.mp3')).map((f) => f.split('/').pop()!.replace('.mp3', '')));
    const missing = [...names].filter((n) => !files.has(n));
    expect(missing).toEqual([]);
    // contagem falada em inglês, português e espanhol (lote 33), e a versão sem voz para os outros idiomas
    const space = SAMPLES.space_prelaunch;
    expect(Array.isArray(space) && space.map((x) => x.lang).sort()).toEqual(['en', 'es', 'outros', 'pt']);
  });

  it('Segunda Guerra: cada arma e motor tem gravação própria, e o jogo normal não baixa nenhuma', () => {
    const own = ['browning_m2', 'garand', 'bar', 'stg44', 'mosin', 'panzerschreck', 'humber_gun', 'lefh_gun', 'yukikaze_gun', 'king_george_gun', 'coast_gun_16', 'flak_quad', 'warbird_mg', 'zero', 'zero_takeoff', 'p38', 'p38_takeoff', 'whizbang', 'v2_launch', 'v2_impact'] as const;
    for (const k of own) {
      const set = SAMPLES[k];
      const files = (Array.isArray(set) ? set : [set!]).flatMap((x) => x.files);
      expect(files.length, k).toBeGreaterThan(0);
      for (const f of files) expect(f, k).toMatch(/^guerra2-/);
      // tiro e motor passam pelo tratamento de distância, como os outros
      expect(combatPost(k, 0.5), k).not.toBeNull();
    }
    for (const k of ['tracks39', 'lorry39', 'uboat39', 'destroyer39', 'battleship39', 'steamer39', 'trawler39', 'higgins'] as const) expect(ENGINE_CLASSES).toContain(k);
    // sons do jogo normal nunca dependem de um arquivo do modo (que só baixa com `loadEpochSounds`)
    for (const k of ['rifle', 'sniper', 'tank_gun', 'apc_gun', 'aa_gun', 'towed_d30', 'naval_gun', 'rocket', 'missile_launch', 'missile_impact', 'jet', 'bomber', 'explosion', 'torpedo', 'torpedo_hit'] as const) {
      const set = SAMPLES[k]!;
      for (const f of (Array.isArray(set) ? set : [set]).flatMap((x) => x.files)) expect(EPOCH_FILE.test(f), `${k}: ${f}`).toBe(false);
    }
  });

  it('Grande Guerra: toda fala do rádio e todo aviso do modo tem gravação nas quatro línguas', () => {
    const files = [...(['move', 'attack', 'select', 'ready', 'built'] as const).flatMap(epochRadioFiles), ...[...EPOCH_ANNOUNCE].map((id) => `1914-aviso-${id}`)];
    expect(files).toHaveLength(24);
    const made = new Set(Object.keys(import.meta.glob('/public/narration/*/1914-*.mp3')));
    for (const l of ['pt', 'en', 'es', 'fr']) for (const f of files) expect(made.has(`/public/narration/${l}/${f}.mp3`), `${l}/${f}`).toBe(true);
  });

  it('uma voz de cada vez: o aviso do Grande Projeto cala o rádio da obra, e o rádio espera o aviso', () => {
    const a = new AudioService();
    const started: string[] = [];
    let stopped = 0;
    const gain = { gain: { value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} } };
    const source = () => ({ buffer: null as { id: string } | null, connect() {}, start() { started.push(this.buffer!.id); }, stop: () => void stopped++ });
    Object.defineProperty(a, 'ready', { value: true });
    Object.assign(a, { ctx: { currentTime: 100, createBufferSource: source }, useSamples: true, musicTheater: 'epoch', out: () => gain, loadEpochRadio() {}, narrationBuf: () => new Promise(() => undefined) });
    (a as unknown as { epochRadio: { get: (k: string) => unknown } }).epochRadio = { get: (k) => ({ id: k, duration: 2 }) };
    a.radio('built');
    expect(started).toHaveLength(1);
    a.announce('project_zeppelin');
    expect(stopped).toBe(1);
    a.radio('ready');
    expect(started).toHaveLength(1);
  });

  it('sem contexto de áudio (antes do primeiro gesto) nada quebra', () => {
    const a = new AudioService();
    expect(a.ready).toBe(false);
    a.playAt('rifle', 1, 1);
    a.ui('click');
    a.missileCue('armed', 1);
    a.rocketSalvo(1, 1, 1);
    a.startAmbient();
    a.setProduction('saw');
    a.stopAll();
  });

  it('só edifícios de trabalho têm som de produção; volumes são salvos e validados', () => {
    expect(PRODUCTION_SOUND.sawmill).toBe('saw');
    expect(PRODUCTION_SOUND.house).toBeUndefined();
    const base = {
      quality: 'low',
      shadows: true,
      panSpeed: 1,
      edgeScroll: false,
      showFps: false,
      reducedMotion: false,
      autoFullscreen: false,
      lockLandscape: false,
      volumes: { ...DEFAULT_VOLUMES },
      muted: false,
      musicMuted: false,
    } as Settings;
    const s = parseSettings(JSON.stringify({ volumes: { master: 0.3, combat: 2, music: 'x' }, muted: true }), base);
    expect(s.volumes.master).toBe(0.3);
    expect(s.volumes.combat).toBe(DEFAULT_VOLUMES.combat);
    expect(s.volumes.music).toBe(DEFAULT_VOLUMES.music);
    expect(s.muted).toBe(true);
  });

  it('trilha: toda faixa existe em public/music; o Deserto tem as cinco próprias e reveza as calmas', () => {
    const files = new Set(Object.keys(import.meta.glob('../../public/music/*.{mp3,wav}')).map((f) => f.split('/').pop()!));
    for (const t of Object.values(TRACKS)) expect(files.has(t.file), t.file).toBe(true);
    const d = MUSIC_SETS.desert;
    expect(d.calm).toEqual(['mahtob', 'zufar', 'uzaq']);
    expect([...d.combat, d.massive]).toEqual(['zawal', 'rihla']);
    for (const id of d.calm) expect(TRACKS[id].calm).toBe(true);
    for (const id of [...d.combat, d.massive]) expect(TRACKS[id].calm).toBe(false);
    // nenhuma faixa do Deserto aparece fora dele, e vice-versa
    const def = MUSIC_SETS.default;
    const defIds = [...def.calm, ...def.combat, def.massive];
    for (const id of [...d.calm, ...d.combat, d.massive]) expect(defIds).not.toContain(id);
    expect(nextTrack(d.calm, 'mahtob')).toBe('zufar');
    expect(nextTrack(d.calm, 'uzaq')).toBe('mahtob');
    expect(nextTrack(d.calm, 'horizon')).toBe('mahtob');
    expect(nextTrack(def.calm, 'horizon')).toBe('perimeter');
  });

  it('trilha da Grande Guerra: sete faixas próprias, quatro na construção, duas no combate e uma no ataque massivo', () => {
    const g = MUSIC_SETS.epoch;
    const ids = [...g.calm, ...g.combat, g.massive];
    expect([g.calm.length, g.combat.length, new Set(ids).size]).toEqual([4, 2, 7]);
    for (const id of g.calm) expect(TRACKS[id].calm).toBe(true);
    for (const id of [...g.combat, g.massive]) expect(TRACKS[id].calm).toBe(false);
    const others = [MUSIC_SETS.default, MUSIC_SETS.desert].flatMap((s) => [...s.calm, ...s.combat, s.massive]);
    for (const id of ids) expect(others).not.toContain(id);
    expect(nextTrack(g.combat, g.combat[1]!)).toBe(g.combat[0]);
  });

  it('celular pede folga no bloco de som; computador fica no mínimo', () => {
    expect(audioLatency(true)).toBeGreaterThanOrEqual(0.05);
    expect(audioLatency(false)).toBe('interactive');
  });

  it('som do filme: salto curto do vídeo não recomeça o som; desvio que dura corrige com fade', () => {
    const starts: number[] = [];
    const stops: number[] = [];
    const ramps: number[] = [];
    const gain = () => ({ gain: { setValueAtTime: () => 0, linearRampToValueAtTime: (v: number) => ramps.push(v) }, connect: (n: unknown) => n });
    const ctx = {
      currentTime: 0,
      state: 'running',
      createGain: gain,
      createBufferSource: () => ({ buffer: null, connect: (n: unknown) => n, start: (_t: number, at: number) => starts.push(at), stop: (t: number) => stops.push(t) }),
    };
    const a = new AudioService();
    Object.assign(a, { ctx, film: { gain: gain(), buf: { duration: 60 }, src: null, from: 0, offSince: null } });
    const run = (from: number, to: number, video: (t: number) => number | null) => {
      for (let t = from; t < to; t += 1 / 30) {
        ctx.currentTime = t;
        a.syncFilm(video(t));
      }
    };
    run(0, 5, (t) => t);
    // o relógio do vídeo anda aos saltos de 0,25 s e a imagem falta por 0,2 s
    run(5, 10, (t) => Math.floor(t * 4) / 4);
    run(10, 10.2, () => null);
    run(10.2, 12, (t) => t);
    expect(starts).toEqual([0]);
    expect(stops).toEqual([]);
    // vídeo travado de verdade: o som some em fade e volta no ponto certo
    run(12, 14, () => null);
    expect(stops).toHaveLength(1);
    expect(stops[0]).toBeGreaterThan(12 + FILM_SYNC.hold);
    expect(ramps.at(-1)).toBe(0);
    run(14, 16, (t) => t - 2);
    expect(starts).toHaveLength(2);
    expect(starts[1]).toBeCloseTo(12, 0);
  });

  it('sem contexto de áudio, trocar o teatro da trilha não quebra', () => {
    const a = new AudioService();
    a.setMusicTheater('desert');
    a.startMusic();
    a.setThreat('combat');
    a.setMusicTheater('default');
  });

  it('música limpa: o volume nunca leva a faixa além de −1 dB e a emenda do Deserto não corta a introdução', () => {
    // volumes padrão: o caminho repõe o ganho que o compressor antigo dava
    expect(musicPathGain(0.8, 0.35)).toBeCloseTo(0.8 * MUSIC_LEVEL);
    // tudo no máximo: o total (caminho × volume da música × ganho da faixa ≤ 1) fica no teto
    for (const [m, v] of [[1, 1], [1, 0.6], [0.5, 1], [0.8, 0.35]] as const) expect(musicPathGain(m, v) * v).toBeLessThanOrEqual(MUSIC_CEIL + 1e-9);
    for (const id of [MUSIC_SETS.desert, MUSIC_SETS.epoch].flatMap((s) => [...s.calm, ...s.combat, s.massive])) {
      expect(TRACKS[id].gain).toBeLessThanOrEqual(1);
      // a emenda começa só no finalzinho mudo da faixa
      expect(TRACKS[id].tail).toBeGreaterThan(0);
      expect(TRACKS[id].tail).toBeLessThanOrEqual(3);
    }
  });
});

describe('música do menu', () => {
  it('todos os pedaços do laço existem', () => {
    const files = Object.keys(import.meta.glob('../../public/music/menu/*.flac'));
    expect(files).toHaveLength(MENU_CHUNKS);
  });
  it('cada pedaço começa onde o anterior termina; atrasado, entra logo e com fade', () => {
    expect(placeChunk(12.5, 3)).toEqual({ at: 12.5, late: false });
    const late = placeChunk(12.5, 14);
    expect(late.late).toBe(true);
    expect(late.at).toBeGreaterThan(14);
  });
});
