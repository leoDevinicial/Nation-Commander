"""Lugar dos nomes no mapa da Grande Guerra: para cada país, a maior caixa de texto que cabe dentro do desenho dele.
Uso: python3 scripts/epoca-nomes.py public/epoca src/ui/epoch/mapLabels.json   (shapely, numpy)
Caixa = [x, y, largura, altura, giro em graus], em unidades do mapa (`project` de worldMap.ts)."""
import json, math, re, sys
from multiprocessing import Pool
import numpy as np
from shapely import affinity
from shapely.geometry import Polygon, Point, box
from shapely.ops import unary_union
from shapely.prepared import prep

LON0 = 11


def project(lon, lat):
    l = lon - LON0
    if l < -180: l += 360
    st = .90631 * math.sin(math.radians(lat)); ct = math.sqrt(1 - st * st); a = math.radians(l) / 3
    d = math.sqrt(2 / (1 + ct * math.cos(a)))
    return 2.66723 * ct * math.sin(a) * d, -1.24104 * st * d


# peças do mapa, nome, degrau (0 o maior, 3 os que não jogam), giro máximo, folga para ilhas e penínsulas finas
WAF = 'MRT MLI NER BFA SEN GIN CIV BEN'; IND = 'IND PAK BGD'
BOTH = [('ALB', 'Albânia', 2, 80, 0), ('USA', 'Estados Unidos', 1, 0, 0), ('CAN', 'Canadá', 1, 0, 0), ('BRA', 'Brasil', 1, 0, 0), ('CHN', 'China', 1, 0, 0), ('AUS', 'Austrália', 1, 0, 0),
        ('FRA', 'França', 2, 0, 0), ('GBR', 'Reino Unido', 2, 65, .004), ('ITA', 'Itália', 2, 60, .002), ('JPN', 'Japão', 2, 60, .002), ('FIN', 'Finlândia', 2, 75, 0), ('POL', 'Polônia', 2, 0, 0),
        ('PRT', 'Portugal', 2, 90, 0), ('GRC', 'Grécia', 2, 60, .002), ('BGR', 'Bulgária', 2, 0, 0), ('ROU', 'Romênia', 2, 20, 0), ('BEL', 'Bélgica', 2, 30, 0),
        ('ESP', 'Espanha', 2, 0, 0), ('ARG', 'Argentina', 3, 90, 0), ('MEX', 'México', 3, 40, 0), (IND, 'Índia Britânica', 3, 0, 0), ('SWE', 'Suécia', 3, 80, 0), (WAF, 'África Ocidental Francesa', 3, 0, 0),
        ('COD', 'Congo Belga', 3, 0, 0), ('ZAF', 'África do Sul', 3, 0, 0), ('ETH', 'Etiópia', 3, 0, 0), ('LBY', 'Líbia', 3, 0, 0)]
SPEC = {1914: [('RUS', 'Império Russo', 0, 0, 0), ('OTT', 'Império Otomano', 2, 0, 0), ('DEU', 'Império Alemão', 2, 0, 0), ('AUH', 'Áustria-Hungria', 2, 0, 0), ('SRB', 'Sérvia', 2, 80, 0), ('THA', 'Sião', 2, 0, 0), ('IRN', 'Pérsia', 3, 0, 0)] + BOTH,
        1939: [('SUN', 'União Soviética', 0, 0, 0), ('TUR', 'Turquia', 2, 0, 0), ('DEU', 'Alemanha', 2, 0, 0), ('HUN', 'Hungria', 2, 25, 0), ('AUT', 'Áustria', 2, 25, 0), ('YUG', 'Iugoslávia', 2, 50, 0), ('THA', 'Tailândia', 2, 30, 0), ('IRN', 'Irã', 3, 0, 0), ('_MCK', 'Manchúria', 3, 0, 0)] + BOTH}


def load(year):
    J = json.load(open(f'{sys.argv[1]}/world-{year}.json')); s = J['scale']; out = {}
    for f in J['features']:
        ps = []
        for p in f['p']:
            rings = []
            for r in p:
                a = np.array(r, float).reshape(-1, 2).cumsum(0) / s
                rings.append([project(x, y) for x, y in a])
            g = Polygon(rings[0], rings[1:]); ps.append(g if g.is_valid else g.buffer(0))
        out[f['k']] = ps
    return out


# maior corpo de cada degrau na visão inteira (px em ~290 px por unidade): caixa maior que isso não ajuda, melhor centrar
CAP = [23, 19, 12.5, 10]
# folga em volta do ponto da capital: a menor só nos países em que a maior deixaria o nome ilegível (Bélgica, Albânia)
DOTS, KEEP = (.0065, .004), .6

TILT = -8


def best(poly, aspect, turn, limit, tilt=0):
    """Maior caixa de proporção `aspect` dentro do polígono; prefere o texto na horizontal e perto do meio do país."""
    x0, y0, x1, y1 = poly.bounds; ok = prep(poly); c = poly.centroid; diag = math.hypot(x1 - x0, y1 - y0)
    def size(x, y, a, lo=0.0, floor=0.0):
        hi = limit
        fit = lambda w: ok.contains(affinity.translate(affinity.rotate(box(-w / 2, -w / aspect / 2, w / 2, w / aspect / 2), a, origin=(0, 0)), x, y))
        if floor > limit or floor and not fit(floor): return 0
        lo = floor
        for _ in range(9):
            m = (lo + hi) / 2
            if fit(m): lo = m
            else: hi = m
        return lo
    top = (0, None); weight = lambda x, y, a: (1 - .0045 * abs(a)) * (1 - .55 * math.hypot(x - c.x, y - c.y) / diag)
    def scan(xs, ys, angs):
        nonlocal top
        for x in xs:
            for y in ys:
                if not ok.contains(Point(x, y)): continue
                for a in angs:
                    k = weight(x, y, a); w = size(x, y, a, floor=top[0] / k)
                    if w * k > top[0]: top = (w * k, (x, y, w, w / aspect, a))
    scan(np.linspace(x0, x1, 23)[1:-1], np.linspace(y0, y1, 23)[1:-1], sorted(range(-turn, turn + 1, 10), key=abs) if turn else [tilt])
    if not top[1]: return None
    for step in (1 / 40, 1 / 110):
        x, y, _, _, a = top[1]; dx, dy = (x1 - x0) * step, (y1 - y0) * step
        scan(np.linspace(x - dx, x + dx, 5), np.linspace(y - dy, y + dy, 5), [a + t for t in ((-4, 0, 4) if turn else (0,))])
    return [round(float(v), 4) for v in top[1][:4]] + [int(top[1][4])]


def one(job):
    free = layout((*job[:6], ()))
    if not job[6]: return free
    for dot in DOTS:
        clear = layout(job, dot)
        ok = [c if c and c[2] > f[2] * KEEP else None for c, f in zip(clear['boxes'], free['boxes'])]
        if ok[-1]: break
    clear['boxes'] = [o or c or f for o, c, f in zip(ok, clear['boxes'], free['boxes'])]
    return clear


def layout(job, dot=0):
    ps, key, text, rank, turn, loose, caps = job
    big = unary_union([p.buffer(.004, quad_segs=1) for p in ps]) if ' ' in key else max(ps, key=lambda p: p.area)
    if big.geom_type != 'Polygon': big = max(big.geoms, key=lambda p: p.area)
    # lagos e baías fechadas não contam como borda
    poly = Polygon(big.exterior).buffer(loose).simplify(.0015)
    for c in caps: poly = poly.difference(Point(*c).buffer(dot, quad_segs=3))
    if poly.geom_type != 'Polygon': poly = max(poly.geoms, key=lambda p: p.area)
    em = .92 if rank < 2 else .66
    lim = lambda n: n * em * CAP[rank] / 290 / .86
    words = text.split(' '); boxes = [best(poly, len(text) * em / .95, turn, lim(len(text)))]
    if rank == 0:
        # Rússia e URSS: uma linha só, deitada no eixo do território (sobe para o leste)
        # largura fixa (texto no teto + folga nas pontas): sobra para a busca escolher o lugar mais central
        boxes = [best(poly, len(text) * em / .95, 0, .0755 * len(text), TILT)]
    elif len(words) > 1:
        cut = min(range(1, len(words)), key=lambda i: max(len(' '.join(words[:i])), len(' '.join(words[i:]))))
        n = max(len(' '.join(words[:cut])), len(' '.join(words[cut:])))
        boxes.append(best(poly, n * em / 2.1, turn, lim(n)))
    return {'key': key if ' ' not in key else '', 'text': text, 'rank': rank, 'boxes': boxes}


if __name__ == '__main__':
    src = open('shared/data/greatWar.ts').read(); num = r'([A-Z]{3}), [^,;`\']+, (-?[\d.]+), (-?[\d.]+)'
    lines = {k: re.findall(num, re.search(p, src).group(1)) for k, p in (('same', r"const SAME = '([^']+)'"), (1914, r'  1: at\(`([^`]+)`'), (1939, r'  2: at\(`([^`]+)`'))}
    dots = lambda y, k: [project(float(a), float(b)) for c, a, b in lines['same'] + lines[y] if c == k]
    out = {}
    with Pool(4) as pool:
        for y in SPEC:
            F = load(y)
            out[y] = pool.map(one, [(sum((F.get(k, []) for k in s[0].split()), []), *s, dots(y, s[0])) for s in SPEC[y] if any(k in F for k in s[0].split())], 1)
    open(sys.argv[2], 'w').write('{\n' + ',\n'.join(f'  "{y}": [\n' + ',\n'.join('    ' + json.dumps(l, ensure_ascii=False) for l in L) + '\n  ]' for y, L in out.items()) + '\n}\n')
    for y in out:
        for l in out[y]: print(y, l['text'], l['boxes'])
