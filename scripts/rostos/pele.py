"""Pele pintada por código, no espaço do rosto neutro: cada texel sabe em que ponto do rosto está. Nada de fotografia.
Cor = tom da pessoa com mais ou menos sangue e melanina; relevo = rugas em traços, poros e marcas."""
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt

_rng = np.random.default_rng(7)
_G = _rng.normal(size=(4096, 3)); _G /= np.linalg.norm(_G, axis=1, keepdims=True)
_P = _rng.permutation(4096)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def ruido(P, f, s=0):
    """Ruído de gradiente em 3D, entre −1 e 1."""
    Q = P * f + s * 17.31; I = np.floor(Q).astype(int); U = Q - I; W = U * U * U * (U * (U * 6 - 15) + 10); o = 0
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1):
                h = _P[(_P[(_P[(I[:, 0] + i) & 4095] + I[:, 1] + j) & 4095] + I[:, 2] + k) & 4095]
                g = ((U - [i, j, k]) * _G[h]).sum(1)
                o = o + g * (W[:, 0] if i else 1 - W[:, 0]) * (W[:, 1] if j else 1 - W[:, 1]) * (W[:, 2] if k else 1 - W[:, 2])
    return o * 1.6


def fbm(P, f, n=4, s=0):
    return sum(ruido(P, f * 2**i, s + i) * .5**i for i in range(n)) / 1.6


def pontos(P, cel, s=0):
    """Distância ao grão mais perto (Worley), em células de lado `cel`: poros, pelos, sardas. Devolve também o sorteio do grão."""
    Q = P / cel + s * 9.7; I = np.floor(Q).astype(int); best = np.full(len(P), 9.); rnd = np.zeros(len(P))
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for k in (-1, 0, 1):
                C = I + [i, j, k]; h = _P[(_P[(_P[C[:, 0] & 4095] + C[:, 1]) & 4095] + C[:, 2]) & 4095]
                d = np.linalg.norm(Q - C - (_G[h] * .35 + .5), axis=1); m = d < best
                best = np.where(m, d, best); rnd = np.where(m, h / 4096, rnd)
    return best, rnd


def manta(P, c, r):
    """Mancha macia em volta de `c` com raios `r`."""
    return np.exp(-(((P - c) / r) ** 2).sum(1))


def traco(P, pts, larg, tremor=.012, s=0, lado=0):
    """Ruga: 1 no fundo do traço, some nas pontas. Só na frente do rosto. `lado`: −1 ou 1 espelha."""
    pts = np.array(pts, float)
    if lado:
        pts[:, 0] *= lado
    X = P[:, :2] + tremor * np.stack([ruido(P, 7, s), ruido(P, 7, s + 5)], 1)
    best = np.full(len(P), 9.); tt = np.zeros(len(P)); n = len(pts) - 1
    for i in range(n):
        a, b = pts[i], pts[i + 1]; ab = b - a; t = np.clip(((X - a) @ ab) / (ab @ ab), 0, 1)
        d = np.linalg.norm(X - a - t[:, None] * ab, axis=1); m = d < best; best = np.where(m, d, best); tt = np.where(m, (i + t) / n, tt)
    # fundo estreito numa dobra larga: é carne que cede, não um risco
    irr = .75 + .45 * ruido(P, 9, s + 11)
    return irr * (.42 * np.exp(-(best / larg) ** 2) + .58 * np.exp(-(best / (larg * 2.6)) ** 2)) * ss(0, .3, tt) * ss(1, .6, tt) * (P[:, 2] > .35)


OLHO = np.array([.308, 7.284, 1.3])


def lados(f):
    return f(1) + f(-1)


def labio(P):
    """1 dentro do vermelho dos lábios."""
    x, y = np.abs(P[:, 0]), P[:, 1]; k = np.clip(x / .275, 0, 1)
    cima = 6.605 + .082 * (1 - k**2.1) - .014 * np.exp(-(x / .035) ** 2); baixo = 6.605 - .1 * (1 - k**2.6)
    return ss(.012, -.006, np.maximum(y - cima, baixo - y)) * (x < .275) * (P[:, 2] > 1.1)


def rugas(P, q):
    """Relevo de repouso (negativo = fundo)."""
    v = q['velho']; h = 0
    for i, (y, l) in enumerate([(7.55, .3), (7.625, .42), (7.7, .44), (7.785, .36)]):
        j = q.get('semente', 0) + i
        h = h - v * (.55 + .3 * np.sin(j * 2.3)) * traco(P, [(-l * (.8 + .2 * np.sin(j)), y - .02), (-l * .5, y + .012), (0, y - .008), (l * .55, y + .014), (l, y - .025)], .011, .02, j)
    for l in (1, -1):
        a = 1 + .25 * l * q.get('torto', .5)
        h = h - a * (.12 + .5 * v) * q.get('cenho', 1) * traco(P, [(.05, 7.34), (.062, 7.42), (.05, 7.51)], .012, .008, 3, l)
        for i, (dx, dy) in enumerate([(.13, .075), (.16, .015), (.14, -.05), (.1, -.1)]):
            h = h - a * .75 * v * traco(P, [(.475, 7.275 - i * .012), (.475 + dx * .5, 7.275 + dy * .45), (.475 + dx, 7.275 + dy)], .008, .012, 7 + i, l)
        h = h - a * (.3 + .6 * v) * traco(P, [(.17, 7.21), (.25, 7.145), (.36, 7.125), (.46, 7.18)], .012, .012, 13, l)
        h = h - .5 * v * traco(P, [(.19, 7.16), (.28, 7.08), (.4, 7.06)], .014, .016, 15, l)
        h = h - a * (.12 + .8 * v) * traco(P, [(.165, 6.99), (.235, 6.88), (.3, 6.74), (.335, 6.6), (.33, 6.5)], .022, .014, 17, l)
        h = h - a * .8 * v * traco(P, [(.285, 6.58), (.3, 6.49), (.29, 6.38)], .013, .012, 19, l)
        h = h - .45 * v * traco(P, [(.42, 6.86), (.47, 6.7), (.45, 6.52)], .014, .03, 21, l)
        h = h - .4 * v * traco(P, [(.52, 7.02), (.56, 6.84), (.54, 6.66)], .013, .03, 23, l)
        h = h - .35 * v * traco(P, [(.2, 7.375), (.31, 7.4), (.42, 7.37)], .009, .008, 25, l)
    for i, y in enumerate((6.13, 6.03, 5.93)):
        h = h - (.1 + .3 * v) * (.6 + .6 * ruido(P, 4, 90 + i)) * np.exp(-((P[:, 1] - y + .06 * np.abs(P[:, 0]) + .015 * ruido(P, 5, 31 + i)) / .012) ** 2) * (P[:, 2] > -.2)
    return h


def pintar(P, q):
    """P: pontos no rosto neutro. Devolve cor linear (n,3), relevo (n) e aspereza (n)."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; v = q['velho']; frente = ss(.2, .75, z)
    grande, medio, fino = fbm(P, 2.2, 3, 1), fbm(P, 6, 4, 2), fbm(P, 22, 3, 3)
    boca = labio(P); orelha = ss(.66, .76, x) * ss(6.75, 6.9, y) * ss(7.5, 7.35, y)
    # sangue: onde a pele é fina e há vaso perto
    hem = .10 + .3 * lados(lambda l: manta(P, [.4 * l, 6.95, 1.1], [.2, .16, .5])) * q.get('corado', 1) + .42 * manta(P, [0, 6.93, 1.6], [.13, .1, .3]) * q.get('corado', 1)
    hem += .22 * lados(lambda l: manta(P, [.17 * l, 6.9, 1.35], [.07, .08, .3])) + .38 * orelha + .16 * manta(P, [0, 6.32, 1.4], [.17, .11, .4])
    hem += .2 * lados(lambda l: manta(P, OLHO * [l, 1, 1] - [0, .06, 0], [.2, .075, .3])) + .1 * grande + .12 * medio + .05 * fino
    # vasinhos
    w = P + .03 * np.stack([ruido(P, 14, 41), ruido(P, 14, 42), ruido(P, 14, 43)], 1)
    vaso = ss(.055, .0, np.abs(ruido(w, 17, 44))) * ss(0, .35, ruido(P, 6, 45) + .25)
    hem += vaso * q.get('vasos', 0) * (lados(lambda l: manta(P, [.36 * l, 6.95, 1.2], [.17, .13, .5])) + 1.1 * manta(P, [0, 6.95, 1.6], [.15, .1, .3]))
    # melanina: testa e contorno queimados de sol, olheira, manchas e sardas
    mel = .06 * ss(7.3, 7.9, y) + .05 * grande + .06 * medio + .1 * ss(.45, .8, x) * (1 - orelha) + q.get('olheira', .2) * lados(lambda l: manta(P, [.25 * l, 7.17, 1.35], [.16, .065, .3]))
    mel += .12 * lados(lambda l: manta(P, [.32 * l, 7.37, 1.4], [.18, .05, .3]))
    if q.get('manchas'):
        d, r = pontos(P + .05 * np.stack([fino] * 3, 1), .16, 3); mel += q['manchas'] * ss(.42, .24, d + .1 * medio) * (r > .62) * ss(7.35, 7.7, y + .5 * ss(.4, .7, x)) * .5
    if q.get('sardas'):
        zona = np.clip(lados(lambda l: manta(P, [.3 * l, 7.02, 1.2], [.24, .13, .6])) + manta(P, [0, 7.05, 1.5], [.16, .13, .5]), 0, 1)
        for c, s in ((.05, 5), (.033, 6)):
            d, r = pontos(P, c, s); mel += q['sardas'] * ss(.45, .2, d) * (r < .75 * zona) * (.35 + .65 * ((r * 97) % 1))
    for px, py, tam in q.get('pintas', []):
        mel += 1.5 * ss(tam, tam * .55, np.hypot(P[:, 0] - px, y - py) + .003 * fino) * (z > .5)
    h = rugas(P, q)
    mel += .16 * np.clip(-h, 0, 1); hem += .1 * np.clip(-h, 0, 1)
    tom = np.array(q['tom']); cor = tom * np.exp(-(hem[:, None] * [.10, .82, .72] + mel[:, None] * [.55, .85, 1.15]))
    # lábio
    corl = np.array(q['labio']) * (1 + .16 * medio + .1 * fino)[:, None] * (1 - .3 * np.exp(-((y - 6.605) / .012) ** 2))[:, None]
    cor = cor * (1 - boca[:, None] * .85) + corl * boca[:, None] * .85
    # barba feita ou por fazer: sombra fria e fios
    b = q.get('barba', 0)
    zona = np.clip(ss(6.75, 6.6, y - .9 * np.clip(x - .33, 0, .3) - .02 * medio) + manta(P, [0, 6.76, 1.45], [.21, .05, .3]) * 1.1, 0, 1) * ss(6.08, 6.22, y) * (1 - boca) * frente * ss(.8, .7, x)
    zona *= 1 - .75 * lados(lambda l: manta(P, [.16 * l, 6.46, 1.5], [.06, .045, .3]))
    fio = np.maximum(*[ss(.34, .1, pontos(P * [1, .7, 1], .0125, s)[0]) for s in (8, 9)])
    sombra = zona * (.5 + .5 * ss(-.5, .4, medio))
    cor = cor * (1 - b * sombra * .5)[:, None] + np.array(q.get('fio', [.05, .045, .045])) * (b * sombra * .5)[:, None] * .75
    cor = cor * (1 - np.clip(b * 1.1, 0, .85) * fio * ss(.15, .7, zona))[:, None] + np.array(q.get('fio', [.05, .045, .045])) * (np.clip(b * 1.1, 0, .85) * fio * ss(.15, .7, zona))[:, None]
    # couro sob o cabelo
    c = cabelo(P, q); cor = cor * (1 - c[:, None] * .78) + np.array(q['raiz']) * c[:, None] * .78
    # beira da pálpebra
    beira = lados(lambda l: np.exp(-((np.hypot((P[:, 0] - .31 * l) / .175, (y - 7.283) / .062) - 1) / .2) ** 2)) * (z > 1.2)
    cor = cor * (1 - beira[:, None] * [.22, .42, .42])
    cor = cor * (1 + .05 * medio + .04 * fino)[:, None]
    # relevo fino
    d1, _ = pontos(P, .017, 1); d2, _ = pontos(P, .026, 2); poro = ss(.42, .1, d1) * (.35 + lados(lambda l: manta(P, [.25 * l, 6.98, 1.3], [.2, .14, .4])) + manta(P, [0, 6.96, 1.6], [.16, .14, .4])) * frente
    h = h + .16 * fbm(P, 9, 3, 95) * (.35 + .65 * v) - .13 * poro - .1 * v * ss(.5, .15, d2) * frente * .5 + .07 * fino + .1 * medio * (.4 + v)
    h = h - boca * .35 * ss(.05, 0, np.abs(ruido(P * [1, .18, 1], 42, 51))) - .12 * vaso * 0
    h = h + .05 * b * fio * zona
    asp = .62 - .12 * manta(P, [0, 7.0, 1.6], [.12, .35, .4]) - .08 * manta(P, [0, 7.62, 1.4], [.35, .2, .5]) + .06 * medio - .2 * boca + .1 * b * zona + .2 * c
    for f in q.get('cicatrizes', []):
        m = traco(P, f['pts'], f['larg'], .01, 60); cor = cor * (1 - m[:, None] * .75) + np.array(f['cor']) * m[:, None] * .75; h = h - f.get('fundo', .8) * m; asp = asp - .15 * m
    if q.get('sujo'):
        s = ss(.0, .5, fbm(P * [1, .7, 1], 4.5, 4, 70) + .1) * ss(.02, .4, fbm(P, 11, 3, 71) + .25) * q['sujo']; s = s * (1 - boca) * (1 - beira.clip(0, 1))
        cor = cor * (1 - s[:, None] * .6) + np.array([.055, .043, .034]) * s[:, None] * .6; asp = asp + .15 * s
    return cor.clip(.002, 1), h, asp.clip(.25, .95)


def cabelo(P, q):
    """Onde nasce cabelo (0 a 1), no rosto neutro. `testa` sobe a linha; `entrada` abre as laterais dela."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; t = q.get('testa', 7.95); e = q.get('entrada', .1)
    linha = t + e * np.exp(-((x - .42) / .13) ** 2) - .75 * ss(.44, .8, x) + .05 * ruido(P, 9, 80)
    alto = ss(linha - .05, linha + .09, y)
    costa = ss(.62, .38, z) * ss(6.62, 6.85, y + .35 * ss(.1, -.6, z))
    lado = ss(.6, .69, x) * ss(7.02, 7.12, y) * (z > .25) * ss(.98, .86, z)
    orelha = (x > .7) * (y > 6.75) * (y < 7.42) * (z > .05) * (z < .55)
    return np.clip(np.maximum(alto, np.maximum(costa, lado)), 0, 1) * (1 - orelha)


def sobrancelha(P, q):
    x, y = np.abs(P[:, 0]), P[:, 1]; k = np.clip((x - .1) / .4, 0, 1)
    meio = 7.425 + .07 * np.sin(np.clip(k * 1.15, 0, 1) * np.pi * .62) - .055 * ss(.7, 1, k) - .034 * q.get('firme', 0) * ss(.55, 0, k); larg = (.05 - .032 * k) * q.get('grossa', 1)
    return ss(1, .35, np.abs(y - meio) / larg) * ss(.075, .12, x) * ss(.54, .47, x) * (P[:, 2] > .8)
