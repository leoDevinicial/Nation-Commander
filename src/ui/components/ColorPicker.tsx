import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Palette, X } from "lucide-react";
import {
  NATION_COLORS,
  nationColor,
  type NationColorId,
} from "../../../shared/colors.ts";
import type { RoomPlayerInfo } from "../../../shared/protocol.ts";

/**
 * Escolha da cor da nação no lobby (2.4.0, sugestão de Fireknight886). As nove amostras com o nome (a cor nunca é a única
 * pista), a escolhida marcada, as escolhidas por outra nação riscadas com o nome de quem usa, e uma prévia com a
 * bandeira e um soldado de braçadeira na cor. Pode trocar até o início; o servidor confere tudo.
 */
export function ColorPicker({
  player,
  players,
  onPick,
}: {
  player: RoomPlayerInfo;
  players: readonly RoomPlayerInfo[];
  onPick: (color: NationColorId | null) => void;
}) {
  const [open, setOpen] = useState(false);
  // a vaga tem canto chanfrado (clip-path), que cortaria o painel: ele abre por cima da página, preso ao botão
  const btn = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      const w = 280;
      const h = 250;
      setAt({
        left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)),
        top:
          r.bottom + h + 8 > window.innerHeight
            ? Math.max(8, r.top - h - 4)
            : r.bottom + 4,
      });
    };
    place();
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", close);
    };
  }, [open]);
  const current = player.color ? nationColor(player.color) : null;
  const takenBy = new Map<NationColorId, string>();
  for (const x of players)
    if (x.slot !== player.slot && x.color && x.colorPicked)
      takenBy.set(x.color, x.name);
  return (
    <div className="relative">
      <button
        ref={btn}
        type="button"
        className="field flex w-auto items-center gap-1.5 py-1 text-[12px]"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Cor de ${player.name}`}
        title="Cor da nação"
      >
        <Palette size={13} aria-hidden />
        <Swatch id={player.color} size={12} />
        <span>{current ? current.label : "Automática"}</span>
      </button>
      {open &&
        at &&
        createPortal(
          <div
            style={{ position: "fixed", left: at.left, top: at.top }}
            className="z-[60] w-[17.5rem] border border-ink-600 bg-ink-950/95 p-2.5 shadow-lg backdrop-blur"
            role="dialog"
            aria-label="Cor da nação"
          >
            <div className="flex items-start gap-3">
              <ColorPreview id={player.color} />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold tracking-wider text-ink-400 uppercase">
                  Cor da nação
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-400">
                  Aparece nas insígnias, bandeiras e fronteiras. Não diz quem é
                  aliado ou inimigo.
                </p>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {NATION_COLORS.map((c) => {
                const owner = takenBy.get(c.id);
                const selected = player.colorPicked && player.color === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!!owner}
                    aria-pressed={!!selected}
                    title={
                      owner ? `Escolhida por ${owner}: ${c.label}` : c.label
                    }
                    onClick={() => {
                      onPick(c.id);
                      setOpen(false);
                    }}
                    className={`flex items-center gap-1.5 border px-1.5 py-1 text-left text-[11.5px] ${selected ? "border-brass-400 bg-brass-400/10" : "border-ink-700 hover:border-ink-500"} ${owner ? "cursor-not-allowed opacity-45" : ""}`}
                  >
                    <Swatch id={c.id} size={14} crossed={!!owner} />
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    {selected && (
                      <Check size={12} className="text-brass-300" aria-hidden />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                className="text-[11.5px] text-ink-400 hover:text-ink-200"
                onClick={() => {
                  onPick(null);
                  setOpen(false);
                }}
              >
                Automática (primeira livre)
              </button>
              <button
                type="button"
                className="btn min-h-6 px-1.5 py-0 text-xs"
                onClick={() => setOpen(false)}
                aria-label="Fechar"
              >
                <X size={13} aria-hidden />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Amostra da cor com contorno de contraste (preto, branco, cinza e amarelo). */
export function Swatch({
  id,
  size = 12,
  crossed = false,
}: {
  id?: NationColorId;
  size?: number;
  crossed?: boolean;
}) {
  const c = id ? nationColor(id) : null;
  return (
    <span
      className="relative inline-block shrink-0 rounded-[2px]"
      style={{
        width: size,
        height: size,
        background: c?.hex ?? "transparent",
        boxShadow: `inset 0 0 0 1px ${c ? c.outline : "#8b9199"}`,
      }}
      aria-hidden
    >
      {crossed && (
        <span className="absolute top-1/2 left-[-2px] h-[1.5px] w-[calc(100%+4px)] -rotate-45 bg-ink-100" />
      )}
    </span>
  );
}

/** Prévia low poly: bandeira no mastro e um soldado com braçadeira e patch na cor (o uniforme continua o mesmo). */
function ColorPreview({ id }: { id?: NationColorId }) {
  const c = id ? nationColor(id) : nationColor("blue");
  return (
    <svg
      width="64"
      height="56"
      viewBox="0 0 64 56"
      aria-hidden
      className="shrink-0 border border-ink-700 bg-[#5a6b4a]"
    >
      <rect x="0" y="40" width="64" height="16" fill="#4b5a3d" />
      <rect x="8" y="6" width="2" height="40" fill="#d7d3c8" />
      <polygon
        points="10,7 30,9 28,15 30,21 10,19"
        fill={c.hex}
        stroke={c.outline}
        strokeWidth="0.8"
      />
      {/* soldado: capacete, tronco e pernas em oliva; braçadeira e patch na cor */}
      <polygon points="44,14 50,12 55,14 54,18 45,18" fill="#3e4a33" />
      <polygon points="44,18 55,18 57,33 42,33" fill="#56643f" />
      <polygon points="40,20 44,19 44,30 40,30" fill="#56643f" />
      <rect
        x="40"
        y="23"
        width="4"
        height="3"
        fill={c.hex}
        stroke={c.outline}
        strokeWidth="0.5"
      />
      <rect
        x="51"
        y="21"
        width="3"
        height="3"
        fill={c.hex}
        stroke={c.outline}
        strokeWidth="0.5"
      />
      <polygon points="43,33 49,33 48,46 43,46" fill="#4a5637" />
      <polygon points="50,33 56,33 56,46 51,46" fill="#4a5637" />
    </svg>
  );
}
