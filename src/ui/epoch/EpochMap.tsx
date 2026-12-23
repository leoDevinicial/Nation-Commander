import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { geoOf } from '../../../shared/data/geography.ts';
import { GREAT_WAR_NATIONS, greatWarByIso, greatWarByKey } from '../../../shared/data/greatWar.ts';
import type { DiplomaticAction } from '../../../shared/strategic/Diplomacy.ts';
import { makeNameOf } from '../../game/nationalText.ts';
import { POLITICAL_COLORS, POLITICAL_LABELS, politicalState, type PoliticalState } from '../../globe/political.ts';
import { t, useLangStore } from '../../i18n/index.ts';
import { gameClient } from '../../net/client.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useNationalStore } from '../../state/useNationalStore.ts';
import { useOpsStore } from '../../state/useOpsStore.ts';
import { Frame } from '../components/Frame.tsx';
import { NationActions } from '../geo/NationActions.tsx';
import { localDate } from './epoch.ts';
import { EpochFlag } from './EpochFlag.tsx';
import { EpochIcon, type EpochIconName } from './EpochIcon.tsx';
import { FIGURES, FIGURE_YEAR, LABELS, STUDY, gdpText, peopleText, say } from './historia.ts';
import { usePaperStore } from './paperStore.ts';
import { GLOBE, drawMap, loadWorldMap, pick, project, type View, type WorldMap } from './worldMap.ts';

const MENU: { label: string; icon: EpochIconName; tab: string }[] = [
  { label: 'Nação', icon: 'nation', tab: 'overview' },
  { label: 'Governo', icon: 'scale', tab: 'policy' },
  { label: 'Diplomacia', icon: 'treaty', tab: 'diplomacy' },
  { label: 'Orçamento', icon: 'budget', tab: 'budget' },
  { label: 'Pesquisa', icon: 'research', tab: 'research' },
  { label: 'Comércio', icon: 'trade', tab: 'trade' },
];

const image = (src: string): Promise<HTMLImageElement> =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  });

/** Cantos da Europa na carta ampliada (lon/lat do centro e largura em graus, aproximada). */
const EUROPE = { lon: 15, lat: 49, span: 0.7 };

/**
 * Mapa-múndi da época, no lugar do globo: países da Grande Guerra coloridos, colônias na cor do dono e o resto em
 * cinza. À esquerda, os painéis da nação; à direita, a ficha do país (única tela com bandeira); embaixo, a Europa
 * ampliada e a miniatura. A diplomacia é a mesma do globo (`NationActions`).
 */
export default function EpochMap({ epoch, onClose }: { epoch: 1 | 2; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const inset = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ x: 0, y: 0, k: 0 });
  const art = useRef<{ grain: CanvasPattern | null; clouds: HTMLImageElement | null }>({ grain: null, clouds: null });
  const [map, setMap] = useState<WorldMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [names, setNames] = useState(true);
  const [relations, setRelations] = useState(false);
  const [artReady, setArtReady] = useState(false);

  const lang = useLangStore((s) => s.lang);
  const match = useAppStore((s) => s.match);
  const mySlot = match?.yourSlot ?? 0;
  const myCountry = match?.players.find((p) => p.slot === mySlot)?.countryId ?? '';
  const diplomacy = useNationalStore((s) => s.diplomacy);
  const me = useNationalStore((s) => s.nations.find((n) => n.slot === mySlot));
  const day = useNationalStore((s) => s.day);
  const focus = useNationalStore((s) => s.globeFocus);
  const nameOf = useMemo(() => makeNameOf(match?.players ?? [], diplomacy?.nations ?? []), [match, diplomacy]);
  const keyOf = useCallback((iso: string) => greatWarByIso(iso)?.stages[epoch - 1]!.key ?? null, [epoch]);
  const [selected, setSelected] = useState<string | null>(() => keyOf(focus ?? myCountry));

  // relações com cada país, só do que o servidor deixa ver
  const states = useMemo(() => {
    const out: Record<string, PoliticalState> = {};
    if (diplomacy)
      for (const n of GREAT_WAR_NATIONS) {
        const f = diplomacy.nations.find((x) => x.countryId === n.iso);
        if (n.iso === myCountry) out[n.stages[epoch - 1]!.key] = 'self';
        else if (f) out[n.stages[epoch - 1]!.key] = politicalState(diplomacy, mySlot, f.id);
      }
    return out;
  }, [diplomacy, epoch, mySlot, myCountry]);
  const colors = useMemo(() => (relations ? Object.fromEntries(Object.entries(states).map(([k, s]) => [k, POLITICAL_COLORS[s]])) : null), [relations, states]);

  useEffect(() => {
    let off = false;
    loadWorldMap(epoch)
      .then((m) => !off && setMap(m))
      .catch(() => !off && setFailed(true));
    void Promise.all([image('/epoca/mapa-grao.webp'), image('/epoca/nuvens.webp'), document.fonts?.load('700 20px Besley')])
      .then(([g, c]) => {
        if (off) return;
        art.current = { grain: main.current?.getContext('2d')?.createPattern(g, 'repeat') ?? null, clouds: c };
        setArtReady(true);
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [epoch]);

  /** Escala da visão inteira: a borda do mundo sangra um pouco para fora, como na carta de referência. */
  const fitK = useCallback(() => {
    const r = host.current!.getBoundingClientRect();
    return Math.max(r.width / (GLOBE[0] * 2), (r.height - 62) / 3.05);
  }, []);

  const paint = useCallback(() => {
    const c = main.current;
    const r = host.current?.getBoundingClientRect();
    if (!c || !map || !r || !r.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(r.width * dpr), Math.round(r.height * dpr)];
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const v = view.current;
    if (!v.k) {
      v.k = fitK();
      const cap = geoOf(focus ?? myCountry)?.capital;
      const p = cap ? project(cap.lon, cap.lat) : [0, 0];
      v.x = p[0]! * 0.25;
      v.y = -9; // encosta no alto: o arco do globo aparece logo abaixo da barra
    }
    // não deixa o mundo sair da tela
    // não deixa o mundo sair da tela; no lado das fichas sobra folga para tirar um país de trás delas
    const mx = Math.max(0, GLOBE[0] - r.width / 2 / v.k) + Math.min(300, r.width * 0.2) / v.k;
    v.x = Math.max(-mx, Math.min(mx, v.x));
    const top = -GLOBE[1] - 14 / v.k + (r.height / 2 - (r.width < 1024 || r.height < 520 ? 48 : 62)) / v.k;
    const low = GLOBE[1] - r.height / 2 / v.k;
    v.y = low < top ? top : Math.max(top, Math.min(low, v.y));
    drawMap(c.getContext('2d')!, map, v, { width: r.width, height: r.height, dpr, zoom: v.k / fitK(), selected, labels: names, colors, translate: t, ...art.current });
    const m = mini.current;
    if (m) {
      const mw = m.clientWidth;
      const mh = m.clientHeight;
      m.width = mw * dpr;
      m.height = mh * dpr;
      const g = m.getContext('2d')!;
      const mv = { x: 0, y: 0, k: Math.min(mw / 5.6, mh / 3.3) };
      drawMap(g, map, mv, { width: mw, height: mh, dpr, zoom: 1, plain: true, colors });
      g.strokeStyle = '#efe2c6';
      g.lineWidth = 1.2;
      g.strokeRect(mw / 2 + (v.x - r.width / 2 / v.k) * mv.k, mh / 2 + (v.y - r.height / 2 / v.k) * mv.k, (r.width / v.k) * mv.k, (r.height / v.k) * mv.k);
    }
  }, [map, selected, names, colors, fitK, focus, myCountry]);

  const queued = useRef(0);
  const redraw = useCallback(() => {
    if (queued.current) return;
    queued.current = requestAnimationFrame(() => {
      queued.current = 0;
      paint();
    });
  }, [paint]);

  useEffect(() => {
    redraw();
    const c = inset.current;
    if (c && map && c.clientWidth) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [c.clientWidth, c.clientHeight];
      c.width = w * dpr;
      c.height = h * dpr;
      const [x, y] = project(EUROPE.lon, EUROPE.lat);
      // os nomes da carta ampliada usam o corte dos países médios: os pequenos aparecem ao aproximar o mapa grande
      drawMap(c.getContext('2d')!, map, { x, y, k: w / EUROPE.span }, { width: w, height: h, dpr, zoom: 2.75, text: 0.62, selected, labels: names, colors, translate: t, grain: art.current.grain });
    }
    const ro = new ResizeObserver(redraw);
    if (host.current) ro.observe(host.current);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(queued.current);
      queued.current = 0;
    };
  }, [redraw, map, selected, names, colors, artReady, lang]);

  const flyTo = useCallback(
    (lon: number, lat: number, zoom: number) => {
      const [x, y] = project(lon, lat);
      view.current = { x, y, k: fitK() * zoom };
      redraw();
    },
    [fitK, redraw],
  );

  const toMap = (e: { clientX: number; clientY: number }) => {
    const r = host.current!.getBoundingClientRect();
    const v = view.current;
    return { x: v.x + (e.clientX - r.left - r.width / 2) / v.k, y: v.y + (e.clientY - r.top - r.height / 2) / v.k };
  };
  const zoomAt = (e: { clientX: number; clientY: number }, f: number) => {
    const before = toMap(e);
    const v = view.current;
    v.k = Math.max(fitK(), Math.min(fitK() * 9, v.k * f));
    const after = toMap(e);
    v.x += before.x - after.x;
    v.y += before.y - after.y;
    redraw();
  };

  // arrastar move, dois dedos aproximam, toque curto escolhe
  const ptr = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const choose = (canvas: HTMLCanvasElement, x: number, y: number) => {
    if (!map) return;
    const f = pick(canvas.getContext('2d')!, map, x, y);
    // peça com ficha própria (a Áustria anexada) vale por ela; colônia abre a do dono
    const k = f && (greatWarByKey(epoch, f.key) ? f.key : (f.owner ?? f.key));
    setSelected(k && greatWarByKey(epoch, k) ? k : null);
  };

  const nation = selected ? greatWarByKey(epoch, selected) : undefined;
  const alt = epoch === 2 && nation?.choice?.key === selected ? nation?.choice : undefined;
  const stage = alt ?? nation?.stages[epoch - 1];
  const other = nation?.stages[epoch === 1 ? 1 : 0];
  const figures = stage && FIGURES[epoch][stage.key];
  const study = stage && STUDY[epoch][stage.key];
  const foreign = nation && diplomacy?.nations.find((n) => n.countryId === nation.iso);
  const state = selected ? states[selected] : undefined;
  const act = (action: DiplomaticAction) => gameClient.send({ t: 'national', cmd: { type: 'diplomacy', action } });

  return (
    <div className="ep-screen absolute inset-0 z-20">
      <div ref={host} className="absolute inset-0">
        <canvas
          ref={main}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label={epoch === 1 ? 'Mapa-múndi de 1914: arraste para mover, roda ou pinça para aproximar, toque num país' : 'Mapa-múndi de 1939: arraste para mover, roda ou pinça para aproximar, toque num país'}
          onWheel={(e) => zoomAt(e, Math.exp(-e.deltaY * 0.0014))}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (ptr.current.size === 1) moved.current = 0;
          }}
          onPointerMove={(e) => {
            const p = ptr.current.get(e.pointerId);
            if (!p) return;
            const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
            const rest = [...ptr.current].find(([id]) => id !== e.pointerId)?.[1];
            if (rest) {
              const d0 = Math.hypot(p.x - rest.x, p.y - rest.y);
              const d1 = Math.hypot(e.clientX - rest.x, e.clientY - rest.y);
              if (d0 > 8) zoomAt({ clientX: (e.clientX + rest.x) / 2, clientY: (e.clientY + rest.y) / 2 }, d1 / d0);
              moved.current = 99;
            } else {
              moved.current += Math.abs(dx) + Math.abs(dy);
              view.current.x -= dx / view.current.k;
              view.current.y -= dy / view.current.k;
              redraw();
            }
            p.x = e.clientX;
            p.y = e.clientY;
          }}
          onPointerUp={(e) => {
            ptr.current.delete(e.pointerId);
            if (moved.current < 6) {
              const p = toMap(e);
              choose(e.currentTarget, p.x, p.y);
            }
          }}
          onPointerCancel={(e) => ptr.current.delete(e.pointerId)}
        />
      </div>
      <div className="ep-bezel" aria-hidden />
      {failed && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-ink-300">Não foi possível carregar o mapa. A diplomacia continua no painel Nação.</p>}

      <Frame className="ep-menu ep-at-left">
        {MENU.map((m) => (
          <button key={m.tab} onClick={() => useNationalStore.getState().openPanelAt(m.tab)}>
            <EpochIcon name={m.icon} size={23} />
            {m.label}
          </button>
        ))}
        <button onClick={() => usePaperStore.getState().setOpen(true)} translate="no">
          <EpochIcon name="news" size={23} />
          {say(LABELS.paper, lang)}
        </button>
        <button onClick={onClose} title="Voltar ao teatro de operações (Tab)">
          <EpochIcon name="helmet" size={23} />
          Campo de batalha
        </button>
      </Frame>

      <Frame className="ep-europe">
        <canvas
          ref={inset}
          className="h-full w-full cursor-pointer"
          aria-label="Europa ampliada: toque num país para ver a ficha"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const [x, y] = project(EUROPE.lon, EUROPE.lat);
            const k = r.width / EUROPE.span;
            choose(e.currentTarget, x + (e.clientX - r.left - r.width / 2) / k, y + (e.clientY - r.top - r.height / 2) / k);
          }}
        />
      </Frame>

      <div className="ep-corner">
        <div className="ep-keys" role="group" aria-label="Camadas do mapa">
          <button className="nc-icon-btn" onClick={() => ((view.current.k = 0), redraw())} title="Ver o mundo inteiro" aria-label="Ver o mundo inteiro">
            <EpochIcon name="globe" size={19} />
          </button>
          <button className="nc-icon-btn" onClick={() => flyTo(EUROPE.lon, EUROPE.lat - 1, 4.6)} title="Aproximar a Europa" aria-label="Aproximar a Europa">
            <EpochIcon name="europe" size={19} />
          </button>
          <button className="nc-icon-btn" aria-pressed={relations} onClick={() => setRelations(!relations)} title="Cores pelas relações: aliados, guerras e neutros" aria-label="Relações">
            <EpochIcon name="flag" size={19} />
          </button>
          <button className="nc-icon-btn" aria-pressed={names} onClick={() => setNames(!names)} title="Mostrar ou esconder os nomes" aria-label="Nomes">
            <EpochIcon name="letters" size={19} />
          </button>
        </div>
        <Frame className="ep-mini">
          <canvas
            ref={mini}
            className="h-full w-full cursor-pointer"
            aria-label="Miniatura: toque para mover o mapa"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const k = Math.min(r.width / 5.6, r.height / 3.3);
              view.current.x = (e.clientX - r.left - r.width / 2) / k;
              view.current.y = (e.clientY - r.top - r.height / 2) / k;
              redraw();
            }}
          />
        </Frame>
      </div>

      {relations && (
        <Frame className="ep-legend" innerClassName="flex flex-wrap gap-x-4 gap-y-1 px-3 py-2 text-xs">
          {(Object.keys(POLITICAL_LABELS) as PoliticalState[]).map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-2.5" style={{ background: POLITICAL_COLORS[k] }} aria-hidden />
              {POLITICAL_LABELS[k]}
            </span>
          ))}
        </Frame>
      )}

      {nation && stage && other && (
        <Frame className="ep-card" innerClassName="scroll-thin overflow-y-auto">
          <div role="dialog" aria-label="Ficha do país" className="p-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="ep-name">{stage.name}</h2>
              <button className="nc-icon-btn -mt-1 -mr-1.5 shrink-0" onClick={() => setSelected(null)} aria-label="Fechar a ficha">
                <X size={16} aria-hidden />
              </button>
            </div>
            <div className="ep-rule mt-2.5 mb-4" />
            <EpochFlag id={alt?.key ?? nation.id} epoch={epoch} width={138} />
            <p className="my-3.5 text-[15px] leading-snug text-ink-200 empty:hidden">{stage.official !== stage.name && stage.official}</p>
            <div className="ep-rule my-3.5" />
            <dl className="space-y-3">
              <Fact icon="flag" label="Capital" value={stage.capital} />
              <Fact icon="nation" label="Governo" value={stage.government} />
              {figures && <Fact raw icon="people" label={`${say(LABELS.people, lang)} (${FIGURE_YEAR[epoch].people})`} value={peopleText(figures[0], lang)} />}
              {figures?.[1] && <Fact raw icon="money" label={`${say(LABELS.gdp, lang)} (${FIGURE_YEAR[epoch].gdp})`} value={gdpText(figures[1], lang)} />}
              <Fact icon="helmet" label="Entrada na guerra" value={localDate(stage.entry, lang)} />
              {other.name !== stage.name && <Fact icon="era" label={epoch === 1 ? 'Na Segunda Guerra' : 'Na Primeira Guerra'} value={epoch === 1 && nation.choice ? 'Áustria ou Hungria, à sua escolha' : other.name} />}
            </dl>
            <div className="ep-rule my-3.5" />
            {state === 'self' ? (
              <p className="text-[13px] text-ink-300">Este é o seu país.</p>
            ) : foreign && me && diplomacy ? (
              <>
                <h3 className="mb-2 text-[15px] font-semibold text-brass-400">Relações diplomáticas</h3>
                <NationActions f={foreign} me={me} view={diplomacy} day={day} nameOf={nameOf} onAction={act} onDeclareWar={(id) => useNationalStore.getState().setWarTarget(id)} onOpenOperations={(id) => useOpsStore.getState().set({ opMap: id })} />
              </>
            ) : (
              <p className="text-[13px] text-ink-300">Fora desta partida.</p>
            )}
            {study && (
              <div translate="no">
                <div className="ep-rule my-3.5" />
                <h3 className="mb-1.5 text-[15px] font-semibold text-brass-400">{say(LABELS.study, lang)}</h3>
                <p className="ep-study">{say(study, lang)}</p>
              </div>
            )}
          </div>
        </Frame>
      )}
    </div>
  );
}

/** `raw`: texto já na língua da tela (fora do tradutor do DOM). */
function Fact({ icon, label, value, raw }: { icon: EpochIconName; label: string; value: string; raw?: boolean }) {
  return (
    <div className="ep-fact" translate={raw ? 'no' : undefined}>
      <EpochIcon name={icon} size={22} className="row-span-2" />
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
