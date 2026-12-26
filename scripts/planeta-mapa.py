#!/usr/bin/env python3
"""
Mapa do planeta do menu (docs/PLANETA_CARTOGRAFICO.md): gera src/ui/intro/planet-map.webp, em cinza e equiretangular:
em cima, a distância até a costa (128 = costa, acima = terra); embaixo, a distância até a fronteira e a altura do relevo.
Entradas: node_modules/world-atlas/countries-50m.json (Natural Earth 1:50m, domínio público) e uma pasta com os 64 blocos
de elevação do zoom 3 (x-y.png; ETOPO1 da NOAA, domínio público) de https://elevation-tiles-prod.s3.amazonaws.com/terrarium/3/{x}/{y}.png.
Uso: python3 scripts/planeta-mapa.py <pasta-dos-blocos>
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
W, H = 2048, 1024
COAST_DEG = 2.4  # alcance da distância à costa, para cada lado
BORDER_DEG = 1.2

topo = json.loads((ROOT / 'node_modules/world-atlas/countries-50m.json').read_text())
sx, sy = topo['transform']['scale']
tx, ty = topo['transform']['translate']
arcs = [np.cumsum(np.array(a), axis=0) * [sx, sy] + [tx, ty] for a in topo['arcs']]

# arco usado por um país só = costa; por dois = fronteira
uses = {}
rings = []
for g in topo['objects']['countries']['geometries']:
    polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs'] if g['type'] == 'MultiPolygon' else []
    for poly in polys:
        for ring in poly:
            pts = []
            for i in ring:
                uses.setdefault(~i if i < 0 else i, set()).add(id(g))
                a = arcs[~i][::-1] if i < 0 else arcs[i]
                pts.append(a if not pts else a[1:])
            rings.append(np.concatenate(pts))


def dense(lines, step=0.05):
    out = []
    for p in lines:
        for a, b in zip(p[:-1], p[1:]):
            # as emendas artificiais do mapa plano (±180° e o polo sul) não são litoral
            if (abs(a[0]) > 179.9 and abs(b[0]) > 179.9) or (a[1] < -89.5 and b[1] < -89.5):
                continue
            n = max(1, int(np.hypot(*(b - a)) / step))
            out.append(a + (b - a) * (np.arange(n) / n)[:, None])
    return np.concatenate(out)


def unit(lon, lat):
    lon, lat = np.radians(lon), np.radians(lat)
    return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1)


lon = (np.arange(W) + 0.5) / W * 360 - 180
lat = 90 - (np.arange(H) + 0.5) / H * 180
grid = unit(*np.meshgrid(lon, lat)).reshape(-1, 3)


def distance(points):
    d, _ = cKDTree(unit(points[:, 0], points[:, 1])).query(grid, workers=-1)
    return np.degrees(2 * np.arcsin(np.minimum(1, d / 2))).reshape(H, W)


coast = distance(dense([arcs[i] for i, u in uses.items() if len(u) == 1]))
border = distance(dense([arcs[i] for i, u in uses.items() if len(u) > 1]))

# terra firme: regra do par-ímpar nos anéis, em resolução dobrada
mask = np.zeros((H * 2, W * 2), bool)
for r in rings:
    # anel que atravessa o antimeridiano: longitude contínua, desenhado também uma volta para cada lado
    x = r[:, 0] + 360 * np.cumsum(np.concatenate([[0], -np.round(np.diff(r[:, 0]) / 360)]))
    ring = np.stack([x, r[:, 1]], -1)
    if abs(x[-1] - x[0]) > 180:  # dá a volta no polo sul
        ring = np.concatenate([ring, [[x[-1], -90], [x[0], -90]]])
    im = Image.new('1', (W * 2, H * 2))
    for off in (-360, 0, 360):
        ImageDraw.Draw(im).polygon([((x + off + 180) / 360 * W * 2, (90 - y) / 180 * H * 2) for x, y in ring], fill=1)
    mask ^= np.array(im)
land = mask[::2, ::2] | mask[1::2, 1::2]
signed = np.where(land, coast, -coast)

# elevação: mosaico Mercator -> equiretangular
tiles = Path(sys.argv[1])
merc = np.zeros((2048, 2048), np.float32)
for x in range(8):
    for y in range(8):
        t = np.array(Image.open(tiles / f'{x}-{y}.png').convert('RGB')).astype(np.float32)
        merc[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
rad = np.radians(np.clip(lat, -85, 85))
row = (1 - np.arcsinh(np.tan(rad)) / np.pi) / 2 * 2048 - 0.5
elev = map_coordinates(merc, np.meshgrid(row, (np.arange(W) + 0.5) - 0.5, indexing='ij'), order=1, mode='nearest')
elev = gaussian_filter(np.maximum(elev, 0), (2.2, 2.2), mode=('nearest', 'wrap'))
h = np.clip(elev / 5600, 0, 1) ** 0.62
h *= np.clip(signed / 1.0, 0, 1)

def small(v):
    return v.reshape(H // 2, 2, W // 2, 2).mean((1, 3))


border[signed < -0.4] = BORDER_DEG  # no mar a fronteira não aparece
# uma imagem só, em cinza: costa em cima (2048x1024); embaixo, fronteira e altura (1024x512 cada)
img = np.zeros((H * 3 // 2, W))
img[:H] = np.clip(128 + signed / COAST_DEG * 127, 0, 255)
img[H:, :W // 2] = np.clip(small(border) / BORDER_DEG * 255, 0, 255)
img[H:, W // 2:] = small(h) * 255
out = ROOT / 'src/ui/intro/planet-map.webp'
Image.fromarray(img.round().astype(np.uint8)).save(out, quality=82, method=6)
print(out, out.stat().st_size // 1024, 'KB')
