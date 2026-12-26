import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { geoOf } from '../../../shared/data/geography.ts';
import { greatWarByKey, greatWarId, greatWarOf, keyInEpoch } from '../../../shared/data/greatWar.ts';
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
import { EpochFacts, EpochStudy, FlagBefore } from './EpochFacts.tsx';
import { EpochFlag } from './EpochFlag.tsx';
import { EpochIcon, type EpochIconName } from './EpochIcon.tsx';
import { LABELS, say } from './historia.ts';
import { TURN_LABELS } from './turnScript.ts';
import { useTurnStore } from './turnStore.ts';
import { usePaperStore } from './paperStore.ts';
import { MapSurface } from './MapSurface.ts';
import type { Sheet } from './mapSheet.ts';
import { printer } from './sheetPrinter.ts';
import { drawMap, drawSelected, drawWriting, forgetWidths, loadWorldMap, pick, pickCapital, project, selectedParts, type View, type WorldMap } from './worldMap.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';

const MENU: { label: string; icon: EpochIconName; tab: string }[] = [
  { label: 'Nação', icon: 'nation', tab: 'overview' },
  { label: 'Governo', icon: 'scale', tab: 'policy' },
  { label: 'Diplomacia', icon: 'treaty', tab: 'diplomacy' },
  { label: 'Orçamento', icon: 'budget', tab: 'budget' },
  { label: 'Pesquisa', icon: 'research', tab: 'research' },
  { label: 'Comércio', icon: 'trade', tab: 'trade' },
];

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
  const surface = useRef<MapSurface | null>(null);
  const [map, setMap] = useState<WorldMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [names, setNames] = useState(true);
  const [relations, setRelations] = useState(false);
  const [fontReady, setFontReady] = useState(false);
  const [europe, setEurope] = useState<Sheet | null>(null);
  const calm = useSettingsStore((s) => s.reducedMotion);

  const lang = useLangStore((s) => s.lang);
  const match = useAppStore((s) => s.match);
  const mySlot = match?.yourSlot ?? 0;
  const myCountry = match?.players.find((p) => p.slot === mySlot)?.countryId ?? '';
  const diplomacy = useNationalStore((s) => s.diplomacy);
  const me = useNationalStore((s) => s.nations.find((n) => n.slot === mySlot));
  const day = useNationalStore((s) => s.day);
  const focus = useNationalStore((s) => s.globeFocus);
  const nameOf = useMemo(() => makeNameOf(match?.players ?? [], diplomacy?.nations ?? []), [match, diplomacy]);
  const keyOf = useCallback((id: string) => keyInEpoch(id, epoch) ?? null, [epoch]);
  const [selected, setSelected] = useState<string | null>(() => keyOf(focus ?? myCountry));

  // relações com cada país, só do que o servidor deixa ver
  const states = useMemo(() => {
    const out: Record<string, PoliticalState> = {};
    if (diplomacy)
      for (const f of diplomacy.nations) {
        const key = keyOf(f.countryId);
        if (key) out[key] = politicalState(diplomacy, mySlot, f.id);
      }
    const own = keyOf(myCountry);
    if (own && diplomacy) out[own] = 'self';
    return out;
  }, [diplomacy, keyOf, mySlot, myCountry]);
  const colors = useMemo(() => (relations ? Object.fromEntries(Object.entries(states).map(([k, s]) => [k, POLITICAL_COLORS[s]])) : null), [relations, states]);

  const look = useMemo(() => ({ selected, names, colors, translate: t, lang, fontReady }), [selected, names, colors, lang, fontReady]);
  const first = useRef(look);

  /** Miniatura: a carta simples fica guardada; a cada quadro só muda o retângulo da vista. */
  const small = useRef<{ img: HTMLCanvasElement; w: number; h: number; k: number; dpr: number } | null>(null);
  const paintMini = useCallback((v: View) => {
    const m = mini.current;
    const s = small.current;
    const r = main.current;
    if (!m || !s || !r) return;
    const g = m.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, m.width, m.height);
    g.drawImage(s.img, 0, 0);
    g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    const [w, h] = [r.width / s.dpr / v.k, r.height / s.dpr / v.k];
    g.strokeStyle = '#efe2c6';
    g.lineWidth = 1.2;
    g.strokeRect(s.w / 2 + (v.x - w / 2) * s.k, s.h / 2 + (v.y - h / 2) * s.k, w * s.k, h * s.k);
  }, []);

  useEffect(() => {
    const c = main.current;
    const box = host.current;
    if (!c || !box) return;
    let off = false;
    const s = (surface.current = new MapSurface(c, epoch, first.current));
    s.onView = paintMini;
    const cap = geoOf(focus ?? myCountry)?.capital;
    s.setHome(cap ? project(cap.lon, cap.lat)[0] : 0);
    const load = () =>
      void loadWorldMap(epoch)
        .then((m) => {
          if (off) return;
          s.setMap(m);
          setMap(m);
        })
        .catch(() => !off && setFailed(true));
    // os contornos servem para tocar num país: esperam a primeira folha aparecer (ou meio segundo)
    const late = setTimeout(load, 500);
    s.onFirst = () => {
      clearTimeout(late);
      load();
    };
    const ro = new ResizeObserver(() => s.resize(box.clientWidth, box.clientHeight));
    ro.observe(box);
    s.resize(box.clientWidth, box.clientHeight);
    void document.fonts?.load('700 20px Besley').then(() => {
      if (off) return;
      forgetWidths();
      setFontReady(true);
    });
    return () => {
      off = true;
      clearTimeout(late);
      ro.disconnect();
      s.dispose();
      surface.current = null;
    };
    // a vista inicial é a do momento em que o mapa abre: mudar de foco depois não refaz a carta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epoch, paintMini]);

  useEffect(() => {
    first.current = look;
    surface.current?.setLook(look);
  }, [look]);
  useEffect(() => {
    if (surface.current) surface.current.calm = calm;
  }, [calm]);

  // miniatura: refeita só quando as cores mudam
  useEffect(() => {
    const m = mini.current;
    if (!m || !map || !m.clientWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [m.clientWidth, m.clientHeight];
    const img = document.createElement('canvas');
    m.width = img.width = Math.round(w * dpr);
    m.height = img.height = Math.round(h * dpr);
    const k = Math.min(w / 5.6, h / 3.3);
    drawMap(img.getContext('2d')!, map, { x: 0, y: 0, k }, { width: w, height: h, dpr, zoom: 1, plain: true, colors });
    small.current = { img, w, h, k, dpr };
    if (surface.current) paintMini(surface.current.view);
  }, [map, colors, paintMini]);

  // Europa ampliada: a carta vem pronta de fora da página; aqui só o país escolhido e os nomes
  useEffect(() => {
    const c = inset.current;
    if (!c?.clientWidth || !map) return;
    let off = false;
    const [x, y] = project(EUROPE.lon, EUROPE.lat);
    const [width, height] = [c.clientWidth, c.clientHeight];
    void printer
      .print({ epoch, x, y, k: width / EUROPE.span, width, height, dpr: Math.min(2, window.devicePixelRatio || 1), zoom: 2.75, colors })
      .then((img) => !off && img && setEurope(img));
    return () => {
      off = true;
    };
  }, [epoch, map, colors]);
  useEffect(() => {
    const c = inset.current;
    if (!c || !europe || !map) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [c.clientWidth, c.clientHeight];
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.drawImage(europe, 0, 0, c.width, c.height);
    const [x, y] = project(EUROPE.lon, EUROPE.lat);
    const k = w / EUROPE.span;
    if (selected) {
      const s = k * dpr;
      g.setTransform(s, 0, 0, s, c.width / 2 - x * s, c.height / 2 - y * s);
      g.lineJoin = 'round';
      drawSelected(g, selectedParts(map, selected), 3.6 / k);
    }
    // os nomes da carta ampliada usam o corte dos países médios: os pequenos aparecem ao aproximar o mapa grande
    drawWriting(g, epoch, { x, y, k }, { width: w, height: h, dpr, zoom: 2.75, text: 0.62, selected, labels: names, translate: t });
  }, [europe, map, selected, names, lang, fontReady, epoch]);

  const flyTo = (lon: number, lat: number, zoom: number) => {
    const [x, y] = project(lon, lat);
    surface.current?.flyTo(x, y, zoom);
  };

  /** Ponto da página medido do centro do mapa. */
  const fromCenter = (e: { clientX: number; clientY: number }) => {
    const r = host.current!.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };

  // arrastar move (e desliza ao soltar), dois dedos aproximam, toque curto escolhe
  const ptr = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const speed = useRef({ vx: 0, vy: 0, t: 0 });
  const choose = (canvas: HTMLCanvasElement, x: number, y: number, k: number) => {
    if (!map) return;
    const capital = pickCapital(epoch, x, y, 5 / k);
    if (capital) return setSelected(capital);
    const f = pick(canvas.getContext('2d')!, map, x, y);
    // peça com ficha própria (a Áustria, na Segunda) vale por ela; colônia abre a do dono
    const key = f && (greatWarByKey(epoch, f.key) ? f.key : (f.owner ?? f.key));
    setSelected(key && greatWarByKey(epoch, key) ? key : null);
  };

  const nation = selected ? greatWarByKey(epoch, selected) : undefined;
  const alt = epoch === 2 && nation?.choice?.key === selected ? nation?.choice : undefined;
  const stage = alt ?? nation?.stages[epoch - 1];
  const state = selected ? states[selected] : undefined;
  const foreign = selected && state !== 'self' ? diplomacy?.nations.find((n) => keyOf(n.countryId) === selected) : undefined;
  /** Revê a cena da virada, com o país de antes e o de agora. */
  const replay = () => {
    const g = greatWarOf(myCountry);
    if (g) useTurnStore.setState({ phase: 'replay', options: [], until: 0, from: greatWarId(1, g.nation.id), to: myCountry });
  };
  const act = (action: DiplomaticAction) => gameClient.send({ t: 'national', cmd: { type: 'diplomacy', action } });

  return (
    <div className="ep-screen absolute inset-0 z-20">
      <div ref={host} className="absolute inset-0">
        <canvas
          ref={main}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label={epoch === 1 ? 'Mapa-múndi de 1914: arraste para mover, roda ou pinça para aproximar, toque num país' : 'Mapa-múndi de 1939: arraste para mover, roda ou pinça para aproximar, toque num país'}
          onWheel={(e) => {
            const p = fromCenter(e);
            // mouse que conta em linhas ou páginas (Firefox): o mesmo passo do que conta em pixels
            const step = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
            surface.current?.zoomBy(Math.exp(-step * 0.0014), p.x, p.y);
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (ptr.current.size === 1) moved.current = 0;
            speed.current = { vx: 0, vy: 0, t: e.timeStamp };
            surface.current?.grab();
          }}
          onPointerMove={(e) => {
            const p = ptr.current.get(e.pointerId);
            const s = surface.current;
            if (!p || !s) return;
            const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
            const rest = [...ptr.current].find(([id]) => id !== e.pointerId)?.[1];
            if (rest) {
              const d0 = Math.hypot(p.x - rest.x, p.y - rest.y);
              const d1 = Math.hypot(e.clientX - rest.x, e.clientY - rest.y);
              const c = fromCenter({ clientX: (e.clientX + rest.x) / 2, clientY: (e.clientY + rest.y) / 2 });
              // cada dedo leva metade do arraste
              s.drag(dx / 2, dy / 2);
              if (d0 > 8) s.zoomBy(d1 / d0, c.x, c.y, true);
              moved.current = 99;
            } else {
              moved.current += Math.abs(dx) + Math.abs(dy);
              s.drag(dx, dy);
              // velocidade média dos últimos instantes, para o deslize ao soltar
              const v = speed.current;
              const dt = Math.max(1, e.timeStamp - v.t);
              const f = 1 - Math.exp(-dt / 40);
              speed.current = { vx: v.vx + (dx / dt - v.vx) * f, vy: v.vy + (dy / dt - v.vy) * f, t: e.timeStamp };
            }
            p.x = e.clientX;
            p.y = e.clientY;
          }}
          onPointerUp={(e) => {
            ptr.current.delete(e.pointerId);
            const s = surface.current;
            if (!s || ptr.current.size) return;
            const v = speed.current;
            // parou antes de soltar: não desliza
            const still = moved.current < 6 || e.timeStamp - v.t > 60;
            s.release(still ? 0 : v.vx, still ? 0 : v.vy);
            if (moved.current < 6) {
              const p = fromCenter(e);
              choose(e.currentTarget, s.view.x + p.x / s.view.k, s.view.y + p.y / s.view.k, s.view.k);
            }
          }}
          onPointerCancel={(e) => {
            ptr.current.delete(e.pointerId);
            if (!ptr.current.size) surface.current?.release();
          }}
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
            choose(e.currentTarget, x + (e.clientX - r.left - r.width / 2) / k, y + (e.clientY - r.top - r.height / 2) / k, k);
          }}
        />
      </Frame>

      <div className="ep-corner">
        <div className="ep-keys" role="group" aria-label="Camadas do mapa">
          <button className="nc-icon-btn" onClick={() => surface.current?.showWorld()} title="Ver o mundo inteiro" aria-label="Ver o mundo inteiro">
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
              const s = surface.current;
              if (s) s.flyTo((e.clientX - r.left - r.width / 2) / k, (e.clientY - r.top - r.height / 2) / k, s.view.k / s.fitK);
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

      {nation && stage && (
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
            {epoch === 2 && <FlagBefore nation={nation} stage={stage} />}
            {epoch === 2 && state === 'self' && match?.epochSince !== undefined && (
              <button className="btn mt-3 flex w-full items-center justify-center gap-2" onClick={replay} translate="no">
                <EpochIcon name="era" size={19} />
                {say(TURN_LABELS.replay, lang)}
              </button>
            )}
            <p className="my-3.5 text-[15px] leading-snug text-ink-200 empty:hidden">{stage.official !== stage.name && stage.official}</p>
            <div className="ep-rule my-3.5" />
            <EpochFacts epoch={epoch} nation={nation} stage={stage} />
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
            <div className="ep-rule my-3.5" />
            <EpochStudy epoch={epoch} stage={stage} />
          </div>
        </Frame>
      )}
    </div>
  );
}
