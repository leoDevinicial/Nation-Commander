import { useEffect, useRef } from 'react';
import { Compass } from 'lucide-react';
import { Frame } from '../components/Frame.tsx';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { factionColor } from '../../game/render/palette.ts';
import { factionInfo, factionOutline } from '../../game/factions.ts';
import { MINIMAP_COLORS } from '../../game/render/TerrainFactory.ts';
import { MinimapCells } from './minimapCells.ts';

const SIZE = 180;

/** Gota da Fonte Central: cor do dono (cinza sem dono), contorno âmbar piscando na manutenção, pulso na disputa. */
function drawSpring(ctx: CanvasRenderingContext2D, s: { cx: number; cy: number; owner: number; maint: boolean; contested: boolean }, cellPx: number, now: number): void {
  const x = s.cx * cellPx;
  const y = s.cy * cellPx;
  const r = 5.5;
  if (s.contested) {
    const k = (now / 900) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y + 1, r + 2 + k * 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.9);
  ctx.bezierCurveTo(x + r * 0.35, y - r * 1.1, x + r, y - r * 0.35, x + r, y + r * 0.25);
  ctx.arc(x, y + r * 0.25, r, 0, Math.PI);
  ctx.bezierCurveTo(x - r, y - r * 0.35, x - r * 0.35, y - r * 1.1, x, y - r * 1.9);
  ctx.closePath();
  ctx.fillStyle = s.owner >= 0 ? factionColor(s.owner) : '#c9c4b5';
  ctx.fill();
  const blink = s.maint && Math.floor(now / 400) % 2 === 0;
  ctx.strokeStyle = blink ? '#ffb21e' : '#0a0b09';
  ctx.lineWidth = blink ? 2 : 1.2;
  ctx.stroke();
  // reflexo branco: lê como água mesmo na cor de qualquer nação
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(x - r * 0.38, y + r * 0.05, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
}

export function Minimap({ runtime }: { runtime: GameRuntime }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Toque no minimapa: o quadro da vista acompanha o dedo, sem esperar a próxima passada (28/12). */
  const redraw = useRef<(() => void) | null>(null);
  const goTo = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = toWorld(e);
    runtime.lookAt(p.x, p.y);
    requestAnimationFrame(() => redraw.current?.());
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const map = runtime.map;
    const worldW = map.width * map.cellSize;
    const scale = SIZE / worldW;

    // terreno desenhado uma única vez
    const bg = document.createElement('canvas');
    bg.width = SIZE;
    bg.height = SIZE;
    const bctx = bg.getContext('2d')!;
    const cellPx = SIZE / map.width;
    for (let cy = 0; cy < map.height; cy++) {
      // células iguais em seguida viram um traço só (são dezenas de milhares, e o minimapa volta sempre que um painel fecha)
      let end: number;
      for (let cx = 0; cx < map.width; cx = end) {
        const color = MINIMAP_COLORS[map.terrain[cy * map.width + cx]!];
        end = cx + 1;
        while (end < map.width && MINIMAP_COLORS[map.terrain[cy * map.width + end]!] === color) end++;
        bctx.fillStyle = color;
        bctx.fillRect(cx * cellPx, cy * cellPx, (end - cx) * cellPx + 0.5, cellPx + 0.5);
      }
    }
    // Grande Guerra: o mesmo tom apagado do mapa (as nações continuam na cor delas)
    if (runtime.isEpoch) {
      bctx.globalCompositeOperation = 'saturation';
      bctx.fillStyle = 'rgba(128, 128, 128, 0.55)';
      bctx.fillRect(0, 0, SIZE, SIZE);
      bctx.globalCompositeOperation = 'source-over';
    }
    bctx.fillStyle = '#111';
    for (const n of map.resourceNodes) bctx.fillRect(n.cx * cellPx, n.cy * cellPx, cellPx * 2, cellPx * 2);
    // campos de petróleo no mar (3.6.0): preto com aro âmbar, para aparecer sobre a água
    for (const n of map.seaNodes ?? []) {
      bctx.fillStyle = '#e0a63a';
      bctx.fillRect((n.cx - 0.7) * cellPx, (n.cy - 0.7) * cellPx, cellPx * 3.4, cellPx * 3.4);
      bctx.fillStyle = '#111';
      bctx.fillRect(n.cx * cellPx, n.cy * cellPx, cellPx * 2, cellPx * 2);
    }
    // jazidas de gemas (2.5.0): azul-gelo (diamante) e verde-jade
    for (const n of map.gemNodes ?? []) {
      bctx.fillStyle = n.gem === 'diamond' ? '#bfe6f2' : '#3fbf98';
      bctx.fillRect(n.cx * cellPx, n.cy * cellPx, cellPx * 2, cellPx * 2);
    }

    // uma célula por pixel; o canvas amplia (ou reduz, nos mapas maiores que o quadro)
    const over = document.createElement('canvas');
    over.width = map.width;
    over.height = map.height;
    const octx = over.getContext('2d')!;
    const image = octx.createImageData(map.width, map.height);
    const cells = new MinimapCells(map.width, map.height, Array.from({ length: 8 }, (_, i) => factionColor(i)), image.data.buffer);
    ctx.imageSmoothingQuality = 'high';

    const draw = () => {
      const d = runtime.minimapData();
      ctx.drawImage(bg, 0, 0);
      // território (tom da nação, borda mais forte onde o dono muda) e névoa de guerra, numa imagem só
      if (cells.update(d.territory, d.fog)) octx.putImageData(image, 0, 0);
      ctx.drawImage(over, 0, 0, SIZE, SIZE);
      for (const b of d.buildings) {
        ctx.fillStyle = factionColor(b.owner);
        ctx.fillRect(b.cx * cellPx, b.cy * cellPx, b.size * cellPx, b.size * cellPx);
        // contorno da própria cor (escuro nas claras, claro no preto): o prédio não some no terreno
        ctx.strokeStyle = factionInfo(b.owner).lowContrast ? factionOutline(b.owner) : '#0a0b09';
        ctx.strokeRect(b.cx * cellPx, b.cy * cellPx, b.size * cellPx, b.size * cellPx);
      }
      if (d.spring) drawSpring(ctx, d.spring, cellPx, performance.now());
      for (const u of d.units) {
        // seleção pelo tamanho e pela moldura, nunca só pela cor (a nação pode ser branca)
        const info = factionInfo(u.owner);
        if (u.selected) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(u.x * scale - 2.5, u.y * scale - 2.5, 5, 5);
          ctx.fillStyle = '#0a0b09';
          ctx.fillRect(u.x * scale - 1.5, u.y * scale - 1.5, 3, 3);
        } else if (info.lowContrast) {
          ctx.fillStyle = info.outline;
          ctx.fillRect(u.x * scale - 2, u.y * scale - 2, 4, 4);
        }
        ctx.fillStyle = info.hex;
        ctx.fillRect(u.x * scale - (u.selected ? 1 : 1.5), u.y * scale - (u.selected ? 1 : 1.5), u.selected ? 2 : 3, u.selected ? 2 : 3);
      }
      // sob ataque (03/11): anéis vermelhos que se expandem a partir do lugar do ataque, por 4 s
      const now = performance.now();
      for (const p of runtime.attackPings) {
        const age = (now - p.at) / 1000;
        if (age > 4) continue;
        const cx = p.x * scale;
        const cy = p.y * scale;
        for (const off of [0, 0.5]) {
          const k = ((age + off) % 1) / 1;
          ctx.strokeStyle = `rgba(255,70,50,${(1 - k) * (1 - age / 4)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 3 + k * 14, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(255,60,40,${0.9 - age * 0.2})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      const pts = d.view.filter((p): p is NonNullable<typeof p> => p !== null);
      if (pts.length === 4) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * scale, p.y * scale) : ctx.lineTo(p.x * scale, p.y * scale)));
        ctx.closePath();
        ctx.stroke();
      }
    };
    draw();
    // 10 quadros por segundo: o bastante para o pulso do alerta de ataque andar suave
    const id = setInterval(draw, 100);
    redraw.current = draw;
    return () => {
      clearInterval(id);
      redraw.current = null;
    };
  }, [runtime]);

  const toWorld = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const worldW = runtime.map.width * runtime.map.cellSize;
    const worldH = runtime.map.height * runtime.map.cellSize;
    return { x: ((e.clientX - r.left) / r.width) * worldW, y: ((e.clientY - r.top) / r.height) * worldH };
  };

  return (
    <Frame className="pointer-events-auto shrink-0 self-end max-sm:portrait:self-start" innerClassName="p-1 sm:p-1.5" onPointerDown={(e) => e.stopPropagation()}>
      {/* o Construir saiu daqui para a roda de ferramentas (HUD compacta, 21/11; ToolWheel.tsx) */}
      <div className="relative border border-white/10">
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        className="block h-auto w-[104px] cursor-pointer touch-none sm:w-[180px] [@media(max-height:520px)]:w-[112px]"
        aria-label="Minimapa: toque ou clique para mover a câmera; botão direito move as unidades selecionadas"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button === 2) {
            const p = toWorld(e);
            runtime.orderMoveTo(p.x, p.y);
          } else {
            goTo(e);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) goTo(e);
        }}
      />
        {/* bússola: o norte do mapa (a câmera gira; o minimapa não) */}
        <span className="nc-kicker pointer-events-none absolute bottom-1 left-1 flex items-center gap-0.5 text-[9px] text-ink-300" aria-hidden>
          <Compass size={11} />N
        </span>
      </div>
    </Frame>
  );
}
