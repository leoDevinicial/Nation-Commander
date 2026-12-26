import '@fontsource/michroma/latin-400.css';
import { Volume2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { GAME_VERSION } from '../../../shared/version.ts';
import { globeFraming } from '../../globe/framing.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { PROFILES } from '../../lib/graphics.ts';
import { IntroSound } from '../intro/introSound.ts';
import { CONTACTS, OUT, PLAY, PLAY_REDUCED, START_AZ, TAU, letterTime, swept } from '../intro/radarScore.ts';
import { RadarScene } from '../intro/radarScene.ts';

const TITLE = ['NATIONS', 'COMMANDER'];
const LETTERS = TITLE.join('').length;
const STATUS = ['Estabelecendo enlace seguro…', 'Sincronizando teatro de operações…', 'Carregando dados nacionais…', 'Comando pronto'];

/**
 * Abertura do jogo, antes da tela de login/registro (26/12, `docs/ABERTURA_RADAR.md`): uma mesa de radar em 3D, no low poly do jogo. O
 * feixe ergue o relevo na primeira volta, acende os contatos e, ao cruzar o fundo, escreve "NATIONS COMMANDER" (fonte Michroma); no fim
 * a câmera sobe, a mesa se curva como o planeta e o globo do menu entra por baixo. Imagem, letras e som seguem o mesmo relógio
 * (`radarScore`). Toque, clique ou tecla pula; se o navegador ainda não deixou o site tocar som, o primeiro toque liga o som e o
 * segundo pula (o botão "Pular" sempre pula). Toca uma vez por sessão; com a opção "Reduzir animações" do jogo, é curta e sem
 * deslocamentos. A preferência de movimento do sistema não a desliga: no Windows ela vem ligada sempre que "Mostrar animações" está
 * desativado, e a abertura ficava parada no PC. Sem WebGL 2, fica o radar simples em CSS.
 */
export function IntroOverlay() {
  const phase = useAppStore((s) => s.intro);
  const reduced = useSettingsStore((s) => s.reducedMotion);
  const [status, setStatus] = useState(0);
  const [flat, setFlat] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  const skipButton = useRef<HTMLButtonElement>(null);
  const letters = useRef<(HTMLSpanElement | null)[]>([]);
  const tags = useRef<(HTMLSpanElement | null)[]>([]);
  const outAt = useRef<number | null>(null);
  const total = reduced ? PLAY_REDUCED : PLAY;

  const finish = useCallback(() => {
    if (useAppStore.getState().intro !== 'play') return;
    outAt.current = performance.now();
    useAppStore.setState({ intro: 'out' });
    window.setTimeout(() => useAppStore.setState({ intro: 'off' }), OUT * 1000);
  }, []);

  // cada letra nasce quando o feixe passa atrás dela (o título pode ocupar uma ou duas linhas)
  useLayoutEffect(() => {
    if (reduced) return;
    const box = letters.current.map((el) => (el ? el.offsetLeft + el.offsetWidth / 2 : 0));
    const [lo, hi] = [Math.min(...box), Math.max(...box)];
    letters.current.forEach((el, i) => el && (el.style.animationDelay = `${Math.round(letterTime((box[i]! - lo) / Math.max(1, hi - lo)) * 1000 - 180)}ms`));
  }, [reduced]);

  useEffect(() => {
    const started = performance.now();
    const clock = () => (performance.now() - started) / 1000;
    const end = window.setTimeout(finish, total * 1000);
    const steps = STATUS.map((_, i) => window.setTimeout(() => setStatus(i), (total * 850 * i) / (STATUS.length - 1)));

    const { volumes, muted, quality } = useSettingsStore.getState();
    const sound = new IntroSound(muted ? 0 : volumes.master * Math.sqrt(volumes.ambient), clock, reduced, setBlocked);
    // onde o som é liberado o contexto começa a correr em poucos ms; só depois disso vale pedir o toque
    const ask = window.setTimeout(() => setBlocked(sound.blocked), 350);

    // pular: toque, clique ou tecla (ignora toques acidentais nos primeiros 400 ms)
    let asked = false;
    const press = (e: PointerEvent) => {
      if (clock() < 0.4) return;
      const skip = skipButton.current?.contains(e.target as Node);
      if (!skip && !asked && sound.blocked && clock() < total - 1) {
        asked = true;
        sound.resume();
        return;
      }
      finish();
    };
    const key = () => {
      sound.resume();
      if (clock() > 0.4) finish();
    };
    // no toque, o navegador só aceita o gesto quando o dedo sai da tela
    const gesture = () => sound.resume();
    window.addEventListener('pointerdown', press);
    window.addEventListener('keydown', key);
    window.addEventListener('pointerup', gesture);
    window.addEventListener('click', gesture);

    let scene: RadarScene | null = null;
    let fallback = 0;
    /** Roda algo da cena; se a placa falhar em qualquer ponto, entra o radar simples. */
    const draw = <T,>(run: () => T): T | null => {
      try {
        return run();
      } catch (err) {
        console.warn('Abertura sem a mesa de radar', err);
        scene?.dispose();
        scene = null;
        fallback = window.setTimeout(() => setFlat(true));
        return null;
      }
    };
    scene = draw(() => new RadarScene(stage.current!, Math.min(2, PROFILES[quality].pixelRatioCap)));
    const resize = () => scene?.resize();
    window.addEventListener('resize', resize);
    let raf = 0;
    let shown = '';
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = clock();
      const out = outAt.current === null ? 0 : Math.min(1, (performance.now() - outAt.current) / (OUT * 1000));
      if (out > 0) sound.end();
      const { screen } = useAppStore.getState();
      const land = globeFraming(screen === 'menu' || screen === 'auth' ? 'hero' : 'center', window.innerWidth, window.innerHeight);
      const f = scene && draw(() => scene!.render(t, out, reduced, land));
      // o azimute do feixe no canto, no lugar das coordenadas sorteadas de antes
      const deg = Math.floor((((((START_AZ + swept(t)) / TAU) * 360) % 360) + 360) % 360);
      const text = `AZ ${String(deg).padStart(3, '0')}° · RNG 240 NM`;
      if (text !== shown && readout.current) readout.current.textContent = shown = text;
      if (!f) return;
      f.tags.forEach((tag, i) => {
        const el = tags.current[i];
        if (!el) return;
        el.style.transform = `translate(${(tag.x + 14).toFixed(1)}px, ${(tag.y - 16).toFixed(1)}px)`;
        el.style.opacity = tag.glow.toFixed(2);
      });
      if (reduced) return;
      // o feixe doura as letras quando volta a passar por trás delas
      letters.current.forEach((el) => {
        if (!el) return;
        const r = f.beamX === null ? 9 : (f.beamX * window.innerWidth - el.getBoundingClientRect().left - el.offsetWidth / 2) / window.innerWidth;
        // rastro mais longo atrás do feixe que à frente dele
        const hot = Math.exp(-((r / (r > 0 ? 0.16 : 0.035)) ** 2));
        const c = hot < 0.02 ? '' : `rgb(255 ${Math.round(255 - 38 * hot)} ${Math.round(255 - 130 * hot)})`;
        if (el.dataset.c !== c) el.style.color = el.dataset.c = c;
      });
    };
    frame();
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(end);
      window.clearTimeout(ask);
      window.clearTimeout(fallback);
      steps.forEach((s) => window.clearTimeout(s));
      window.removeEventListener('pointerdown', press);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerup', gesture);
      window.removeEventListener('click', gesture);
      window.removeEventListener('resize', resize);
      sound.dispose();
      scene?.dispose();
    };
  }, [finish, reduced, total]);

  let n = 0;
  return (
    <div
      className={`intro-root fixed inset-0 z-[70] overflow-hidden bg-black text-white select-none ${phase === 'out' ? 'intro-out' : ''} ${reduced ? 'intro-reduced' : ''}`}
      style={{ ['--intro-out' as string]: `${OUT}s`, ['--intro-full' as string]: `${letterTime(1) + 0.25}s` } as CSSProperties}
    >
      {flat && (
        <>
          <div className="intro-grid absolute inset-0" aria-hidden />
          <div className="intro-radar absolute" aria-hidden>
            <div className="intro-sweep absolute inset-0 rounded-full" />
          </div>
        </>
      )}
      <div ref={stage} className="absolute inset-0" aria-hidden />
      <div className="intro-vignette absolute inset-0" aria-hidden />
      <div className="intro-tags absolute inset-0 hidden font-mono sm:block" translate="no" aria-hidden>
        {CONTACTS.map((c, i) => c.tag && (
          <span key={c.tag} ref={(el) => void (tags.current[i] = el)} className="absolute top-0 left-0 text-[10px] tracking-[0.08em] whitespace-nowrap" style={{ opacity: 0 }}>
            {c.tag}
          </span>
        ))}
      </div>
      <div className="intro-chrome absolute inset-0">
        {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
          <span key={c} className={`intro-corner intro-corner-${c}`} aria-hidden />
        ))}
  
        <div className="intro-hud absolute top-[max(1.25rem,env(safe-area-inset-top))] left-5 text-[10px] tracking-[0.3em] text-white/45 sm:left-8" aria-hidden>
          SISTEMA DE COMANDO · v{GAME_VERSION}
        </div>
        <div ref={readout} translate="no" className="intro-hud absolute top-[max(1.25rem,env(safe-area-inset-top))] right-5 hidden font-mono text-[10px] tracking-[0.15em] text-white/45 sm:right-8 sm:block" aria-hidden />
      </div>

      <div className="intro-head absolute inset-x-0 flex flex-col items-center px-4 text-center">
        <h1 aria-label="Nations Commander" translate="no" className="intro-title relative flex flex-wrap justify-center gap-x-[0.5em] gap-y-1 font-normal text-white" style={{ fontFamily: '"Michroma", var(--font-display)' }}>
          {TITLE.map((word) => (
            <span key={word} className="whitespace-nowrap" aria-hidden>
              {[...word].map((ch) => {
                const i = n++;
                return (
                  <span key={i} ref={(el) => void (letters.current[i] = el)} className="intro-letter inline-block" style={{ animationDelay: `${Math.round(letterTime(i / (LETTERS - 1)) * 1000 - 180)}ms` }}>
                    {ch}
                  </span>
                );
              })}
            </span>
          ))}
        </h1>
        <div className="intro-line mt-4 h-px w-[min(34rem,80vw)]" aria-hidden />
        <div className="intro-sub mt-3 text-[10px] tracking-[0.45em] text-white/60 sm:text-xs">3D MODERN GEOPOLITICAL RTS</div>
      </div>

      <div className="intro-chrome absolute inset-0">
        <div className="intro-status absolute bottom-[max(2.25rem,env(safe-area-inset-bottom))] left-1/2 w-[min(20rem,70vw)] -translate-x-1/2 text-center" aria-hidden>
          <div className="mb-2 text-[10px] tracking-[0.25em] whitespace-nowrap text-white/60 uppercase">{STATUS[status]}</div>
          <div className="h-[2px] overflow-hidden rounded bg-white/10">
            <div className="intro-progress h-full" style={{ animationDuration: `${total * 950}ms` }} />
          </div>
        </div>
        {blocked && phase === 'play' && (
          <div className="intro-ask absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-5 flex items-center gap-2 text-[10px] tracking-[0.2em] sm:left-8" aria-hidden>
            <Volume2 size={13} strokeWidth={1.75} />
            <span>TOQUE PARA LIGAR O SOM</span>
          </div>
        )}
        <button ref={skipButton} type="button" className="intro-hint absolute right-3 bottom-[max(0.25rem,env(safe-area-inset-bottom))] cursor-pointer p-2 text-[10px] tracking-[0.2em] text-white/45 hover:text-white/80 sm:right-6">
          {blocked ? <span key="skip">PULAR</span> : <span key="tap">TOQUE PARA PULAR</span>}
        </button>
      </div>
    </div>
  );
}
