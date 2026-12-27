/** Pranchas das patentes: uma por patente e o quadro geral. Uso: node pranchas.mjs <pasta das insígnias> <saida> [id,id] */
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const [ent, sai, so] = process.argv.slice(2);
mkdirSync(sai, { recursive: true });
const root = new URL('../../node_modules/@fontsource/', import.meta.url).pathname;
const font = (fam, dir, w) => {
  const d = `${root}${dir}/files/`;
  const f = readdirSync(d).filter((x) => new RegExp(`latin(-ext)?-${w}-normal\\.woff2$`).test(x));
  return f.map((x) => `@font-face{font-family:'${fam}';font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(d + x).toString('base64')}) format('woff2');${x.includes('latin-ext') ? 'unicode-range:U+0100-02AF,U+1E00-1EFF;' : 'unicode-range:U+0000-00FF,U+2013-2014,U+2018-201D,U+2026;'}}`).join('');
};
const P = [
  ['sentinela', 'Sentinela', 2, 'Ferro bruto', 'Antes de haver uma nação, havia alguém de vigia.', 'Torre de guarda · o furo de bala do Primeiro Aço', 'A luz da torre acende'],
  ['guardiao', 'Guardião', 2, 'Aço e ferro', 'O que chegou até aqui não passou.', 'Obstáculo antitanque sobre o escudo', 'O cruzamento das vigas ganha uma chapa rebitada'],
  ['veterano', 'Veterano', 2, 'Aço riscado', 'Toda esteira deixa marca. Algumas ficam em quem avança.', 'T26 Pershing, 1939 · elos de esteira', 'Um elo partido é trocado por um novo, de latão'],
  ['baluarte', 'Baluarte', 3, 'Aço em camadas', 'Muralha não é a que nunca foi atingida. É a que continua de pé.', 'Canhão de Costa de 16 polegadas · mapa Montanhoso', 'A muralha racha; no III, é remendada'],
  ['capitao', 'Capitão', 2, 'Aço temperado', 'Alguém tem que ser o primeiro a romper a linha.', 'Renault FT-17, 1914 · lâmina e divisas', 'Mais uma divisa'],
  ['armisticio', 'Armistício', 2, 'Bronze de canhão', '11 de novembro de 1918, 11 horas. As armas se calam.', 'Zepelim · metralhadoras Vickers baixadas · as horas no aro', 'A marca das 11 horas acende'],
  ['versalhes', 'Versalhes', 2, 'Bronze e prata', '1919. A paz foi assinada. A rachadura ficou.', 'Obuseiro BL de 9,2 polegadas · mapa Europa', 'Mais um grampo segura as duas metades'],
  ['marechal', 'Marechal', 2, 'Prata escura', 'Terra, mar e ar sob uma só voz.', 'Encouraçado King George V · B-17 · dois canos de M777', 'Cintas de ouro nos canos'],
  ['uzaq-yollar', 'Uzaq Yollar', 2, 'Latão lixado pela areia', 'Caminhos distantes. A guerra se ganha antes, na estrada.', 'Caminhão com o obuseiro M777 · mapa Deserto', 'O aro do sol entra em brasa'],
  ['grao-mestre', 'Grão-Mestre', 2, 'Latão e aço negro', 'Ele não procura o norte. Ele o define.', 'Obuseiro D-30 visto de cima: o cano é a agulha', 'As lanças de aço viram ouro'],
  ['vestfalia', 'Vestfália', 2, 'Prata maciça', '1648. Duas espadas no chão e, entre elas, uma fronteira.', 'As duas metades da ponte · mapa Rios e Pontes', 'A pedra de ouro fecha a ponte'],
  ['soberano', 'Soberano', 2, 'Ouro velho', 'O peso de uma coroa é o que ela pode destruir.', 'Oito foguetes V-2 · as cinzas do que sobrou', 'O fogo volta a arder nas fendas'],
  ['nations-commander', 'Nations Commander', 1, 'Aço negro e ouro', 'Todas as forjas. Todas as guerras. Um só comando.', 'O planeta · o satélite do Programa Espacial · doze lâminas, uma por patente', ''],
];
const N = ['', 'I', 'II', 'III'];
const img = (id, g) => `data:image/png;base64,${readFileSync(`${ent}/${id}-${g}.png`).toString('base64')}`;
const css = `${[['BC', 'barlow-condensed', 500], ['BC', 'barlow-condensed', 600], ['BC', 'barlow-condensed', 700], ['BS', 'barlow-semi-condensed', 400], ['BS', 'barlow-semi-condensed', 500], ['JM', 'jetbrains-mono', 400]].map((a) => font(...a)).join('')}
*{margin:0;box-sizing:border-box}body{background:#0b0e13;color:#dfe5ec;font-family:BS}
.c{position:relative;overflow:hidden;background:radial-gradient(60% 62% at 50% 40%,#27303b 0,#151b23 48%,#0a0d12 100%)}
.c svg.m{position:absolute;inset:0;width:100%;height:100%}
.b{position:absolute;width:26px;height:26px;border:2px solid #e2b54d;opacity:.85}
.k{font:600 17px BC;letter-spacing:.2em;text-transform:uppercase;color:#e2b54d}
.g{font:600 24px BC;letter-spacing:.16em;color:#aab5c2;text-align:center}
img{display:block;filter:drop-shadow(0 26px 26px rgb(0 0 0/.62)) drop-shadow(0 5px 5px rgb(0 0 0/.5))}`;
const mesa = (w, h, cy) => {
  let s = '';
  for (let r = 130; r < w; r += 130) s += `<circle cx="${w / 2}" cy="${cy}" r="${r}"/>`;
  for (let i = 0; i < 24; i++) s += `<line x1="${w / 2}" y1="${cy}" x2="${w / 2 + Math.cos((i / 12) * Math.PI) * w}" y2="${cy + Math.sin((i / 12) * Math.PI) * w}"/>`;
  return `<svg class="m" viewBox="0 0 ${w} ${h}" fill="none" stroke="#a9bccf" stroke-opacity=".055" stroke-width="1">${s}</svg><div class="b" style="top:22px;right:22px;border-width:2px 2px 0 0"></div><div class="b" style="bottom:22px;left:22px;border-width:0 0 2px 2px"></div>`;
};
const b = await chromium.launch();
const shot = async (html, w, h, path, dsf) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  await p.setContent(`<style>${css}</style>${html}`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path });
  await p.close();
};
let n = 1;
for (const [i, [id, nome, k, liga, frase, jogo, muda]] of P.entries()) {
  const de = n;
  n += k;
  if (so && !so.split(',').includes(id)) continue;
  const px = k === 3 ? 520 : k === 1 ? 860 : 680;
  const fig = Array.from({ length: k }, (_, j) => `<div><img src="${img(id, j + 1)}" width="${px}" height="${px}">${k > 1 ? `<div class="g" style="margin-top:2px">${nome.toUpperCase()} ${N[j + 1]}</div>` : ''}</div>`).join('');
  const mini = [96, 48, 24].map((s) => `<img style="filter:none" src="${img(id, k)}" width="${s}" height="${s}">`).join('');
  await shot(
    `<div class="c" style="width:1600px;height:1100px">${mesa(1600, 1100, 440)}
    <div style="position:absolute;top:40px;left:56px;right:56px;display:flex;justify-content:space-between"><span class="k">Patentes</span><span class="k" style="color:#8d99a7;margin-right:22px">${k > 1 ? `${de} a ${n - 1}` : de} de 26</span></div>
    <div style="position:absolute;top:${k === 3 ? 160 : k === 1 ? 6 : 78}px;left:0;right:0;display:flex;justify-content:center;gap:${k === 3 ? 0 : 30}px">${fig}</div>
    <div style="position:absolute;left:56px;right:56px;bottom:50px;display:flex;justify-content:space-between;align-items:flex-end;gap:40px">
      <div style="max-width:960px"><div style="font:700 88px/.95 BC;letter-spacing:.03em;text-transform:uppercase;color:#f3f6f9">${nome}</div>
      <div style="font:500 27px/1.3 BS;color:#d7c69a;margin-top:12px">${frase}</div></div>
      <div style="width:430px;font:400 17px/1.42 BS;color:#aab5c2"><div style="display:flex;align-items:flex-end;gap:20px;margin-bottom:16px">${mini}</div>
      <div><b style="color:#e2b54d;font-weight:500">Metal</b> ${liga}</div><div><b style="color:#e2b54d;font-weight:500">Do jogo</b> ${jogo}</div>${muda ? `<div><b style="color:#e2b54d;font-weight:500">Muda no grau</b> ${muda}</div>` : ''}</div>
    </div></div>`, 1600, 1100, `${sai}/${String(i + 1).padStart(2, '0')}-${id}.png`, 1.5);
}
if (!so || so.includes('quadro')) {
  const cel = (id, nome, k, px) => `<div style="text-align:center"><div style="display:flex">${Array.from({ length: k }, (_, j) => `<img src="${img(id, j + 1)}" width="${px}" height="${px}">`).join('')}</div><div style="font:600 25px BC;letter-spacing:.14em;color:#e8edf2;text-transform:uppercase;margin-top:2px;position:relative;z-index:2">${nome}</div></div>`;
  const linhas = [[0, 1, 2], [3, 4], [5, 6, 7], [8, 9, 10], [11, 12]];
  const H = 1960;
  await shot(
    `<div class="c" style="width:1800px;height:${H}px;background:radial-gradient(75% 60% at 50% 45%,#242c36 0,#141a22 55%,#0a0d12 100%)">${mesa(1800, H, 1040)}
    <div style="position:relative;padding:54px 60px"><div style="text-align:center"><div class="k">Nations Commander</div><div style="font:700 74px/1 BC;letter-spacing:.06em;color:#f3f6f9;margin-top:8px">AS PATENTES</div></div>
    ${linhas.map((l) => `<div style="display:flex;justify-content:center;gap:34px;margin-top:30px;align-items:flex-end">${l.map((i) => cel(P[i][0], P[i][1], P[i][2], i === 12 ? 340 : 268)).join('')}</div>`).join('')}</div></div>`, 1800, H, `${sai}/00-quadro.png`, 1.34);
}
await b.close();
