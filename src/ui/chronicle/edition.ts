import type { MatchEndInfo } from '../../../shared/protocol.ts';
import { countryName } from '../../../shared/data/countries.ts';
import { factionColor } from '../../game/factions.ts';
import { t } from '../../i18n/index.ts';
import type { Lang } from '../../i18n/translate.ts';
import { say } from '../epoch/quad.ts';
import { factDate } from './date.ts';
import { detail, headline, label, LABELS, legendLine, legendName, winLine } from './headlines.ts';

export interface Edition {
  title: string;
  date: string;
  duration: string;
  lead: string;
  troopsTitle: string;
  photoCaption: string;
  items: { id: number; date: string; head: string; body: string | null }[];
  troops: { id: number; slot: number; name: string; country: string; text: string }[];
}

/** Texto da primeira página: a mesma folha vai para a tela e para a imagem salva. */
export function buildEdition(end: MatchEndInfo, lang: Lang, duration: string): Edition {
  const c = end.chronicle ?? { facts: [], legends: [] };
  const last = c.facts.at(-1);
  const winners = end.players.filter((p) => p.result === 'win');
  return {
    title: say(LABELS.paper, lang),
    date: last ? factDate(last.day, last.e, lang) : '',
    duration,
    lead: winLine(winners.map((p) => p.countryId), lang),
    troopsTitle: say(LABELS.troops, lang),
    photoCaption: say(LABELS.photo, lang),
    items: c.facts.map((f) => ({ id: f.id, date: factDate(f.day, f.e, lang), head: headline(f, lang), body: detail(f, lang) })),
    troops: [...c.legends]
      .sort((a, b) => b.feats.length - a.feats.length || b.kills - a.kills)
      .slice(0, 6)
      .map((l) => ({
        id: l.id,
        slot: l.s,
        name: legendName(l, lang),
        country: `${t(countryName(l.c))} · ${label(LABELS.kills, lang, { n: l.kills })}${l.lost !== undefined ? ` · ${label(LABELS.lost, lang, { d: factDate(l.lost, l.e, lang) })}` : ''}`,
        text: legendLine(l, lang),
      })),
  };
}

const W = 1200;
const M = 64;
const INK = '#1f1a14';
const FADE = '#61543f';
const SERIF = 'Besley, Rockwell, Georgia, serif';
const SANS = '"Barlow Semi Condensed", "Segoe UI", sans-serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/ +/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Desenha a folha num canvas (altura conforme o texto): é a imagem que o jogador salva e compartilha. */
export function drawEdition(ed: Edition, photo: HTMLCanvasElement | null): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const paint = (H: number): number => {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    const bg = ctx.createLinearGradient(0, 0, W * 0.2, H);
    bg.addColorStop(0, '#e9e0c8');
    bg.addColorStop(0.6, '#ded2b3');
    bg.addColorStop(1, '#d0c199');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'top';
    const text = (s: string, x: number, y: number, font: string, lh: number, width: number, color = INK): number => {
      ctx.font = font;
      ctx.fillStyle = color;
      for (const l of wrap(ctx, s, width)) {
        ctx.fillText(l, x, y);
        y += lh;
      }
      return y;
    };
    const rule = (y: number, h = 1.5) => {
      ctx.fillStyle = INK;
      ctx.fillRect(M, y, W - 2 * M, h);
    };
    const inner = W - 2 * M;
    ctx.textAlign = 'center';
    let y = text(ed.title, W / 2, 48, `700 76px ${SERIF}`, 84, inner);
    ctx.textAlign = 'left';
    rule((y += 12));
    text(ed.date, M, y + 11, `500 21px ${SANS}`, 24, inner);
    ctx.textAlign = 'right';
    text(ed.duration, W - M, y + 11, `500 21px ${SANS}`, 24, inner);
    ctx.textAlign = 'center';
    text('Nations Commander', W / 2, y + 11, `600 21px ${SANS}`, 24, inner);
    ctx.textAlign = 'left';
    y += 46;
    rule(y);
    rule(y + 5);
    y = text(ed.lead, M, y + 30, `700 58px ${SERIF}`, 64, inner) + 14;
    if (photo) {
      const h = Math.round((inner * photo.height) / photo.width);
      ctx.drawImage(photo, M, y, inner, h);
      y = text(ed.photoCaption, M, y + h + 8, `500 19px ${SANS}`, 24, inner, FADE) + 20;
    }
    // colunas: cada notícia vai para a mais curta
    const gap = 34;
    const columns = (n: number, top: number, list: { mark?: string; time: string; head: string; body: string | null }[]): number => {
      const cw = (inner - gap * (n - 1)) / n;
      const at = Array.from({ length: n }, () => top);
      for (const it of list) {
        const k = at.indexOf(Math.min(...at));
        const x = M + k * (cw + gap) + (it.mark ? 14 : 0);
        const width = cw - (it.mark ? 14 : 0);
        const from = at[k]!;
        let yy = it.time ? text(it.time, x, from, `500 18px ${SANS}`, 23, width, FADE) : from;
        yy = text(it.head, x, yy, `700 26px ${SERIF}`, 31, width);
        if (it.body) yy = text(it.body, x, yy + 3, `500 20px ${SANS}`, 26, width);
        if (it.mark) {
          ctx.fillStyle = it.mark;
          ctx.fillRect(x - 14, from, 5, yy - from);
        }
        at[k] = yy + 24;
      }
      return Math.max(...at);
    };
    y = columns(3, y, ed.items.map((i) => ({ time: i.date, head: i.head, body: i.body })));
    if (ed.troops.length) {
      rule(y);
      rule(y + 5);
      y = text(ed.troopsTitle, M, y + 22, `700 34px ${SERIF}`, 40, inner) + 12;
      y = columns(ed.troops.length === 1 ? 1 : 2, y, ed.troops.map((l) => ({ mark: factionColor(l.slot), time: '', head: l.name, body: `${l.country}. ${l.text}` })));
    }
    return y + 30;
  };
  // a primeira passada só mede; a segunda desenha na altura certa
  paint(paint(200));
  return canvas;
}
