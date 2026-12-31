import { useEffect, useRef, useState } from 'react';
import { PROFILES, prefersReducedMotion } from '../../lib/graphics.ts';
import { PaceGuard, menuSharpness } from '../../lib/sharpness.ts';
import { preferredCountry } from '../../app/session.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { globeFraming } from '../../globe/framing.ts';
import { RadarScene } from '../intro/radarScene.ts';
import { stage } from '../intro/stage.ts';

/** Sem abertura (volta de uma partida, troca de qualidade), a cena entra com o planeta já formado. */
const FORMED = -60;

/**
 * Fundo das telas fora da partida: a mesa de radar da abertura, que se fecha no planeta cartográfico do menu e continua girando
 * (`docs/PLANETA_CARTOGRAFICO.md`). Uma cena só, sem troca. Sem WebGL 2 fica um fundo escuro em CSS; os menus nunca esperam por ela.
 */
export function GlobeBackdrop({ dim }: { dim: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  /** sobe quando a placa devolve o contexto gráfico: a cena é refeita */
  const [life, setLife] = useState(0);
  const quality = useSettingsStore((s) => s.quality);
  const reducedSetting = useSettingsStore((s) => s.reducedMotion);
  const intro = useAppStore((s) => s.intro);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const profile = PROFILES[quality];
    const sharp = menuSharpness(profile).ratio;
    // celular: se a nitidez extra pesar, volta para a densidade do preset, uma vez só
    const guard = sharp > profile.pixelRatioCap ? new PaceGuard() : null;
    const still = reducedSetting;
    let scene: RadarScene | null = null;
    let raf = 0;
    const stop = (err: unknown) => {
      console.warn('Planeta indisponível; usando fundo estático', err);
      cancelAnimationFrame(raf);
      scene?.dispose();
      scene = null;
      stage.failed = true;
      stage.ready = null;
      stage.onFail?.();
    };
    try {
      scene = new RadarScene(el, { maxRatio: Math.min(2, sharp), facet: profile.globe.textureWidth >= 2048 ? 1.5 : 2.2, home: preferredCountry(), still, calm: still || prefersReducedMotion() });
    } catch (err) {
      stop(err);
      return;
    }
    if (useAppStore.getState().intro === 'play' && stage.start === null) {
      stage.ready = scene.prepare(globeFraming(window.innerWidth, window.innerHeight)).catch((err: unknown) => {
        if (scene) stop(err);
      });
    }
    const born = performance.now();
    // o planeta desliza de um lugar para o outro quando a tela muda de formato
    let at: ReturnType<typeof globeFraming> | null = null;
    let last = born;
    const minStep = 1000 / profile.globe.maxFps;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // na abertura, um quadro a cada atualização da tela, seja ela de 60, 75, 144 Hz…; no menu, o limite do perfil com folga, para
      // que telas de 75 a 100 Hz não caiam para a metade
      const phase = useAppStore.getState().intro;
      if (!scene || (phase === 'off' && now - last < minStep * 0.55)) return;
      // a abertura ainda não começou (`prepare`): a tela fica preta
      if (phase === 'play' && stage.start === null) return;
      const dt = Math.max(0, now - last) / 1000;
      last = now;
      if (guard?.slow(dt * 1000)) scene.maxRatio = profile.pixelRatioCap;
      const goal = globeFraming(window.innerWidth, window.innerHeight);
      const from = stage.start;
      const out = stage.out;
      const free = from !== null && out === null;
      const g = 1 - Math.exp(-dt * 5);
      at = !at || free || still ? goal : { radiusPx: at.radiusPx + (goal.radiusPx - at.radiusPx) * g, offsetX: at.offsetX + (goal.offsetX - at.offsetX) * g, offsetY: at.offsetY + (goal.offsetY - at.offsetY) * g };
      try {
        const f = from === null ? scene.render((now - born) / 1000, FORMED, at) : scene.render(Math.max(0, now - from) / 1000, out === null ? Infinity : (out - from) / 1000, at);
        if (f) stage.onFrame?.(f);
      } catch (err) {
        stop(err);
      }
    };
    const resize = () => {
      scene?.resize();
      at = null;
    };
    const canvas = scene.canvas;
    const lost = (e: Event) => e.preventDefault();
    const back = () => setLife((n) => n + 1);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', back);
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(frame);
    const show = window.setTimeout(() => setReady(true), 30);
    return () => {
      window.clearTimeout(show);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', back);
      scene?.dispose();
      setReady(false);
    };
  }, [quality, reducedSetting, life]);

  // com o menu já na tela, adianta o three.js (a partida e o globo diplomático usam), sem disputar com a abertura
  useEffect(() => {
    if (intro !== 'off') return;
    const t = window.setTimeout(() => void import('../../globe/GlobeView.ts').catch(() => undefined), 1500);
    return () => window.clearTimeout(t);
  }, [intro]);

  const opening = intro === 'play';
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black">
      <div className="backdrop-atmosphere absolute inset-0 transition-opacity duration-[2400ms]" style={{ opacity: opening ? 0 : 1 }} />
      <img className="backdrop-room absolute inset-0" src="/menu/sala.webp" alt="" draggable={false} style={{ opacity: opening ? 0 : 1 }} />
      <div className={`absolute inset-0 transition-opacity duration-[2400ms] ${opening ? '' : 'backdrop-planet'}`}>
        <div
          ref={ref}
          className={`absolute inset-0 ${intro === 'play' ? '' : 'transition-opacity duration-700'}`}
          style={{ opacity: ready || opening ? 1 : 0 }}
        />
      </div>
      <div className="absolute inset-0 bg-black transition-opacity duration-700" style={{ opacity: dim && !opening ? 0.52 : 0 }} />
      <div className="backdrop-vignette absolute inset-0 transition-opacity duration-[2400ms]" style={{ opacity: opening ? 0 : 1 }} />
    </div>
  );
}
