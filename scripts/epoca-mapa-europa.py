# Mapa Europa da Grande Guerra: a costa real (Natural Earth 50m, domínio público) em projeção cônica, deformada para o
# jogo (ilhas e penínsulas mais largas, para caber uma base). Saída: shared/data/europeShape.ts em milésimos do lado do
# mapa. Uso: python -I scripts/epoca-mapa-europa.py PASTA_COM_ne_50m_land.zip shared/data/europeShape.ts [previa.png]
import io, math, sys, zipfile
import numpy as np
import shapefile
from shapely import make_valid
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import unary_union
from shapely import transform

D, OUT = sys.argv[1], sys.argv[2]
# ---------- projeção cônica conforme de Lambert (paralelos 42 e 60, meridiano 16 E)
R = 6371.0
f1, f2, lon0 = math.radians(42), math.radians(60), math.radians(16)
T = lambda f: np.tan(math.pi / 4 + f / 2)
N = math.log(math.cos(f1) / math.cos(f2)) / math.log(T(f2) / T(f1))
F = math.cos(f1) * T(f1) ** N / N
def lcc(lon, lat):
    lat = np.radians(np.clip(np.asarray(lat, float), 5, 88)); lon = np.radians(np.asarray(lon, float))
    r = R * F / T(lat) ** N
    return r * np.sin(N * (lon - lon0)), r * np.cos(N * (lon - lon0))
# quadro: lado (km) e centro
SIDE = 4350.0
CX, CY = lcc(16.3, 49.6)
CX -= 0.078 * SIDE  # mais Atlântico: por fora de Portugal passa a rota até Gibraltar
# lentes: (lon, lat, raio km, ampliação no meio). Dentro do raio tudo cresce; na borda volta ao normal.
LENS = [(-3.2, 53.6, 1050, 1.62), (13.6, 41.4, 800, 1.45), (23.2, 38.2, 640, 1.3), (10.4, 56.2, 520, 1.35), (15.5, 63.0, 900, 1.12), (33.5, 45.6, 600, 1.15), (19.3, 58.4, 430, 1.3)]
def warp(x, y):
    x = np.asarray(x, float); y = np.asarray(y, float); dx = np.zeros_like(x); dy = np.zeros_like(y)
    for lon, lat, rad, m in LENS:
        cx, cy = lcc(lon, lat); ux, uy = x - cx, y - cy; r = np.hypot(ux, uy); t = np.clip(r / rad, 0, 1)
        k = (m - 1) * (1 - t * t) ** 2
        dx += ux * k; dy += uy * k
    return x + dx, y + dy
def place(lon, lat, z=None):
    x, y = warp(*lcc(lon, lat))
    return (x - CX) / SIDE * 1000 + 500, (y - CY) / SIDE * 1000 + 500
Z = zipfile.ZipFile(f'{D}/ne_50m_land.zip')
rd = shapefile.Reader(**{e: io.BytesIO(Z.read(f'ne_50m_land.{e}')) for e in ('shp', 'dbf', 'shx')})
win = box(-45, 18, 75, 82)
land = unary_union([make_valid(shape(s.__geo_interface__)).intersection(win) for s in rd.iterShapes() if s.bbox[0] < 75 and s.bbox[2] > -45 and s.bbox[3] > 18])
land = make_valid(transform(land.segmentize(0.25), lambda c: np.column_stack(place(c[:, 0], c[:, 1]))))
frame = box(-40, -40, 1040, 1040)
land = land.intersection(frame)
# baías finas fecham e pontas finas somem: abaixo de ~1 célula nada disso se lê no jogo
land = land.buffer(4).buffer(-7).buffer(3).simplify(1.6)
polys = [p for p in (land.geoms if hasattr(land, 'geoms') else [land]) if p.area > 170]
polys.sort(key=lambda p: -p.area)
line = lambda pts: [tuple(float(v) for v in place(*p)) for p in pts]
# braços de mar que precisam deixar navio passar (e que separam terras): largura mínima garantida no gerador
STRAITS = {
    'mancha': [(-1.5, 50.2), (0.6, 50.55), (1.6, 51.05), (2.4, 51.6)],
    'irlanda': [(-5.6, 55.6), (-5.4, 54.6), (-5.4, 53.2), (-6.0, 51.8)],
    'gibraltar': [(-7.5, 35.9), (-5.6, 35.95), (-3.5, 36.1)],
    'dinamarca': [(8.5, 58.0), (10.8, 57.9), (11.3, 56.6), (12.2, 56.15), (12.75, 55.7), (12.7, 55.2), (13.6, 54.95), (15.5, 55.3)],
    'mar_negro': [(25.6, 39.9), (26.4, 40.2), (27.4, 40.65), (28.5, 40.8), (29.05, 41.1), (29.3, 41.6)],
    'messina': [(15.0, 38.6), (15.6, 38.2), (15.7, 37.6)],
    'otranto': [(18.8, 40.9), (18.95, 40.3), (18.9, 39.6)],
    'adriatico': [(13.0, 45.0), (14.7, 43.5), (16.6, 42.4), (18.5, 41.2)],
    'bonifacio': [(8.2, 41.33), (9.9, 41.33)],
    'tunis': [(10.5, 37.6), (11.7, 37.2), (12.4, 36.6)],
    'kerch': [(36.2, 44.6), (36.6, 45.3), (36.9, 45.9)],
    'aland': [(18.6, 59.3), (19.6, 60.0), (19.4, 61.0)],
}
# cordilheiras: (linha, largura em milésimos)
RANGES = {
    'pireneus': ([(-1.2, 43.05), (0.6, 42.65), (2.2, 42.45)], 11),
    'cantabria': ([(-6.4, 43.0), (-4.2, 43.05)], 8),
    'iberica': ([(-5.6, 40.3), (-3.6, 40.95)], 8),
    'nevada': ([(-3.9, 37.1), (-2.6, 37.4)], 8),
    'macico_central': ([(2.8, 45.4), (3.4, 44.6)], 9),
    'alpes': ([(6.9, 44.3), (6.9, 45.6), (8.2, 46.4), (10.5, 46.8), (12.8, 47.1), (14.6, 46.8)], 15),
    'apeninos': ([(10.3, 44.35), (12.6, 43.2), (13.7, 42.2), (15.2, 40.9)], 8),
    'dinaricos': ([(15.4, 44.9), (17.6, 43.7), (19.6, 42.6), (20.6, 41.0), (21.4, 39.6)], 10),
    'carpatos': ([(19.4, 49.3), (22.4, 49.0), (24.6, 47.7), (25.7, 46.3), (24.6, 45.4), (22.8, 45.3)], 11),
    'balcas': ([(23.2, 42.8), (25.6, 42.75)], 8),
    'boemia': ([(12.9, 50.3), (15.4, 50.75)], 7),
    'escandinavos': ([(7.6, 60.4), (9.0, 61.8), (12.2, 63.4), (14.2, 65.2), (16.2, 67.2)], 13),
    'escocia': ([(-5.0, 57.6), (-3.9, 56.9)], 9),
    'gales': ([(-3.8, 53.0), (-3.6, 52.2)], 7),
    'caucaso': ([(40.2, 43.7), (43.0, 43.0), (46.0, 42.3)], 13),
    'ponticas': ([(35.6, 40.9), (38.6, 40.6), (41.0, 40.7)], 9),
    'tauro': ([(30.4, 37.0), (32.6, 36.9), (35.2, 37.6)], 9),
    'atlas': ([(-5.4, 33.4), (-2.0, 34.4), (3.0, 36.1), (6.6, 35.6)], 11),
    'corsega': ([(9.1, 42.3), (9.1, 41.95)], 5),
}
# regiões de partida (ponto da base; o gerador encosta no melhor chão perto dele)
SITES = {
    'britain': (-1.7, 53.0), 'iberia': (-6.0, 39.6), 'france': (-0.1, 45.7), 'lowlands': (5.2, 50.9), 'germany': (12.6, 52.9),
    'scandinavia': (14.9, 59.0), 'finland': (24.8, 62.0), 'petersburg': (30.4, 58.8), 'poland': (20.6, 53.2), 'adriatic': (16.6, 45.9),
    'italy': (13.4, 41.9), 'balkans': (21.2, 43.4), 'greece': (22.3, 39.6), 'blacksea': (26.6, 44.6), 'ukraine': (32.6, 47.9),
    'anatolia': (31.6, 40.0), 'egypt': (28.6, 31.0), 'maghreb': (2.6, 35.4),
}
# riquezas em terra neutra (fora das bases): petróleo onde havia poço ou exsudação conhecida na época, na medida do possível
OIL = [(26.4, 45.9), (23.0, 49.6), (43.4, 44.0), (39.5, 37.4), (8.0, 48.6), (0.4, 36.0), (14.4, 37.4), (-8.2, 53.4), (-1.6, 43.6), (10.0, 53.9), (15.6, 40.6), (24.0, 55.8), (12.5, 64.0), (30.6, 53.0), (38.5, 49.0), (34.0, 32.0), (20.4, 31.6), (-3.4, 56.4), (17.6, 48.2), (-3.4, 38.6)]
GEMS = [(4.4, 48.4), (17.0, 51.0), (-7.6, 52.6), (9.1, 40.1), (14.0, 37.7), (28.0, 56.6), (30.0, 50.6), (22.0, 47.4), (20.8, 41.4), (35.0, 38.8), (-2.6, 41.8), (24.9, 35.2), (9.4, 34.4), (24.4, 31.0), (15.4, 61.6), (40.0, 46.6), (9.4, 56.0), (33.2, 35.1), (-4.0, 34.6)]
inside = lambda l: [q for q in l if all(12 < v < 988 for v in place(*q))]
OIL, GEMS = inside(OIL), inside(GEMS)
enc = lambda pts: '[' + ', '.join(f'{round(v)}' for p in pts for v in p) + ']'
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    k = 1.0; im = Image.new('RGB', (1000, 1000), (40, 70, 90)); d = ImageDraw.Draw(im)
    for p in polys:
        d.polygon([c for c in p.exterior.coords], fill=(110, 130, 80))
        for h in p.interiors: d.polygon(list(h.coords), fill=(40, 70, 90))
    for l, w in RANGES.values(): d.line(line(l), fill=(170, 160, 150), width=int(w * 1.6))
    for l in STRAITS.values(): d.line(line(l), fill=(70, 130, 170), width=17)
    S = {k: place(*v) for k, v in SITES.items()}
    for n, (x, y) in S.items(): d.ellipse([x - 33, y - 33, x + 33, y + 33], outline=(255, 90, 60), width=2); d.text((x - 20, y - 5), n, fill='white')
    for l, c in ((OIL, 'black'), (GEMS, 'cyan')):
        for q in l: x, y = place(*q); d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=c)
    im.save(sys.argv[3]); print(sum(len(p.exterior.coords) for p in polys), 'pontos', len(polys), 'terras')
    ks = list(S)
    for a in ks: print(a, [round(v) for v in S[a]], sorted((round(math.dist(S[a], S[b])), b) for b in ks if b != a)[:4])
body = ['// Gerado por scripts/epoca-mapa-europa.py (costa: Natural Earth, domínio público). Não editar à mão.',
        '// Unidade: milésimo do lado do mapa; pares x, y em sequência.', '',
        '/** Terras (anel de fora e, se houver, os lagos e mares internos). */',
        'export const EUROPE_LAND: readonly (readonly (readonly number[])[])[] = [']
for p in polys: body.append('  [' + ', '.join(enc(list(r.coords)[:-1]) for r in [p.exterior] + [h for h in p.interiors if Polygon(h).area > 170]) + '],')
body += ['];', '', '/** Braços de mar com passagem garantida para navios. */', 'export const EUROPE_STRAITS: readonly (readonly number[])[] = [']
body += [f'  {enc(line(l))}, // {n}' for n, l in STRAITS.items()]
body += ['];', '', '/** Cordilheiras: linha e meia largura. */', 'export const EUROPE_RANGES: readonly { line: readonly number[]; w: number }[] = [']
body += [f'  {{ line: {enc(line(l))}, w: {w} }}, // {n}' for n, (l, w) in RANGES.items()]
body += ['];', '', '/** Regiões de partida (centro da base). */', 'export const EUROPE_SITES = {']
body += [f'  {n}: [{round(place(*p)[0])}, {round(place(*p)[1])}],' for n, p in SITES.items()]
body += ['} as const satisfies Record<string, readonly [number, number]>;', '',
         '/** Pontos de riqueza em terra neutra: petróleo e diamante. */', f'export const EUROPE_OIL: readonly number[] = {enc([place(*p) for p in OIL])};', f'export const EUROPE_GEMS: readonly number[] = {enc([place(*p) for p in GEMS])};', '']
open(OUT, 'w').write('\n'.join(body))
