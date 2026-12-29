"""Cabelo, barba e bigode dos três da abertura em qualidade de filme: os penteados de scripts/rostos/pelos.py, com dez vezes mais fios e na grossura certa."""
import numpy as np
import pele, pelos
from pessoa import fios, fios_mat, ss


def grisalho(P, X, N0, tri, rng, molhado=0.):
    """Henderson: para trás, com risca de lado, ralo na têmpora."""
    q = P['pele']; c = pelos.Couro(X, N0, tri); n = 27000; k = 12; R0, Q, N, _ = c.raizes(rng, n, lambda p: pelos.couro(p, q) ** 1.5 * (.4 + .6 * ss(-.7, .5, p[:, 2]))); s = np.where(Q[:, 0] >= 0, 1., -1.); risca = .32
    alto = ss(7.6, 8.1, Q[:, 1]); onda = pelos.mechas(Q, 5.5, 30); fina = pelos.mechas(Q, 14, 33); beira = pelos.couro(Q, q); torto = rng.normal(0, .035, (n, 3)) + rng.normal(0, .2, (n, 3)) * (rng.random(n) > .97)[:, None]
    def d(p, m):
        r = np.where(p[:, 0] > risca, 1., -1.); a = ss(.25, .8, p[:, 1]); return np.stack([r * (.32 * a + .05), .2 * a - .8 * (1 - a), -1.1 * np.ones(len(p))], 1) + .26 * onda + .16 * fina + torto
    comp = np.interp(alto, [0, .3, 1], [.13, .28, .85]) * (.75 + .4 * rng.random(n)) * ss(6.55, 7.05, Q[:, 1]).clip(.35, 1) * (.45 + .55 * ss(.2, .95, beira)) * (1 + .3 * onda[:, 0]); vol = .010 + .045 * alto + .02 * rng.random(n)
    S = pelos.fio(c, R0, N, d, comp, k, lambda t: .006 + vol * np.sin(min(1, t * 1.3) * np.pi * .5)); branco = rng.random(n) < P['cabelo']['brancos'] + .25 * (np.abs(Q[:, 0]) > .5)
    return [(S, np.where(branco, 2., rng.random(n)), .00120)]


def rente(P, X, N0, tri, rng, molhado=0.):
    """Alarcón: máquina baixa, o topo um pouco maior; branco na têmpora."""
    q = P['pele']; c = pelos.Couro(X, N0, tri); n = 52000; R0, Q, N, _ = c.raizes(rng, n, lambda p: pelos.couro(p, q) ** 1.6); topo = ss(7.6, 8.05, Q[:, 1]); onda = pelos.mechas(Q, 6, 71)
    D = np.stack([.25 * onda[:, 0], -.75 + .65 * topo, .35 + .5 * topo], 1) + rng.normal(0, .17, (n, 3)); S = pelos.fio(c, R0, N, lambda p, m: D + .75 * m, (.022 + .012 * rng.random(n)) * (1 + 1.6 * topo), 5, lambda t: .001 + .02 * t, 0, .7)
    return [(S, np.where(rng.random(n) < P['cabelo']['brancos'] + .30 * ss(.55, .7, np.abs(Q[:, 0])), 2., rng.random(n)), .00085)]


def quartel(P, X, N0, tri, rng, molhado=0.):
    """Wùfēi: corte de quartel já crescido, o topo jogado para o lado com os dedos."""
    q = P['pele']; c = pelos.Couro(X, N0, tri); n = 34000; k = 11; R0, Q, N, _ = c.raizes(rng, n, lambda p: pelos.couro(p, q) ** 1.5 * (.42 + .58 * ss(-.7, .5, p[:, 2]))); topo = ss(7.72, 8.08, Q[:, 1]); frente = ss(.45, 1.05, Q[:, 2]) * topo
    onda = pelos.mechas(Q, 5.5, 40); fina = pelos.mechas(Q, 13, 44); beira = pelos.couro(Q, q); s = np.where(Q[:, 0] >= 0, 1., -1.); fim = ss(.1, .6, Q[:, 0])
    cima = np.stack([.8 - .65 * fim, .05 + .3 * frente - .7 * fim, -.1 + .45 * frente], 1); lados = np.stack([.08 * s, np.full(n, -1.), np.full(n, -.42)], 1); D = lados + (cima - lados) * topo[:, None] + .5 * onda * [.8, .45, .8] + .22 * fina + rng.normal(0, .08, (n, 3))
    comp = (.045 + .025 * rng.random(n) + (.16 + .08 * rng.random(n)) * topo + .06 * frente) * (.45 + .55 * ss(.2, .95, beira)) * (1 + .6 * onda[:, 1]).clip(.6, 1.4); vol = .012 + .055 * topo
    S = pelos.fio(c, R0, N, lambda p, m: D + (.1 + (.06 * topo + .3 * frente)[:, None]) * m, comp, k, lambda t: .006 + vol * np.sin(t * np.pi * .75), .02, .2)
    return [(S, (.5 + .9 * onda[:, 2] + .5 * (rng.random(n) - .5)).clip(0, 1), .00115)]


def bigode(nome, P, X, N0, tri, eixo):
    q = P['pele']; c = pelos.Couro(X, N0, tri); rng = np.random.default_rng(12)
    def m(p):
        x = np.abs(p[:, 0]); return ss(.265, .21, x) * ss(6.70 - .05 * ss(.1, .26, x), 6.725 - .05 * ss(.1, .26, x), p[:, 1]) * ss(6.845 - .13 * ss(.06, .26, x), 6.81 - .13 * ss(.06, .26, x), p[:, 1]) * (p[:, 2] > 1) * (.6 + .4 * ss(0, .03, x))
    n = 7500; R0, Q, N, _ = c.raizes(rng, n, m); s = np.where(Q[:, 0] >= 0, 1., -1.); x = np.abs(Q[:, 0]); D = np.stack([s * (.35 + 3. * x) + rng.normal(0, .12, n), -1. + 1.2 * x + rng.normal(0, .1, n), np.full(n, .25)], 1) + .38 * pelos.mechas(Q, 16, 20)
    S = pelos.fio(c, R0, N, lambda p, k: D, (.05 + .05 * rng.random(n)) * (.8 + .5 * np.clip(x / .2, 0, 1)), 7, lambda t: .004 + .024 * np.sin(min(1, t * 1.2) * np.pi * .66), .05); fios(nome + '-bigode', [(S, np.where(rng.random(n) < .70, 2., rng.random(n)), .00105)], fios_mat('bigode', .55, .0, .34, prata=.035), eixo)


def barba(nome, P, X, N0, tri, eixo):
    """Barba curta aparada à mão, branqueando no queixo e nos cantos da boca."""
    c = pelos.Couro(X, N0, tri); rng = np.random.default_rng(14); aqui = lambda p: np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
    zona = lambda p: ss(6.72, 6.55, p[:, 1] - .8 * np.clip(np.abs(p[:, 0]) - .33, 0, .3)) * ss(6.12, 6.24, p[:, 1]) * (1 - pele.labio(p)) * ss(.35, .75, p[:, 2]) + .8 * pele.manta(p, [0, 6.76, 1.45], [.2, .045, .3])
    buco = lambda p: 1.6 * pele.manta(np.stack([np.abs(p[:, 0]), p[:, 1] + .25 * np.abs(p[:, 0]), p[:, 2]], 1), [.1, 6.79, 1.45], [.15, .045, .35]) * (1 - pele.labio(p)) * (p[:, 1] < 6.87)
    n = 30000; R0, Q, N, _ = c.raizes(rng, n, lambda p: np.clip(zona(p) * (.45 + .55 * ss(.62, .3, np.abs(p[:, 0]))) + buco(p), 0, 1)); D = np.stack([.45 * Q[:, 0], np.full(n, -1.), np.full(n, .25)], 1) + rng.normal(0, .28, (n, 3))
    queixo = pele.manta(Q, [0, 6.36, 1.45], [.2, .17, .5]) + .6 * pele.manta(aqui(Q), [.27, 6.5, 1.35], [.06, .1, .3]); S = pelos.fio(c, R0, N, lambda p, m: D + .35 * m, (.022 + .026 * rng.random(n)) * (.7 + .7 * np.clip(queixo + buco(Q) * .5, 0, 1)), 5, lambda t: .002 + .016 * t, 0, .3)
    fios(nome + '-barbona', [(S, np.where(rng.random(n) < .08 + .55 * queixo, 2., rng.random(n)), .00080)], fios_mat('barbona', .90, .25, .36), eixo)
