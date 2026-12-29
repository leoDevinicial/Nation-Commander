"""Cabelo, sobrancelha, cílio e barba em fios: cada fio nasce num ponto da pele e segue um penteado. O jogo engrossa cada um em mechas."""
import numpy as np
from scipy.spatial import cKDTree
import pele

ss = pele.ss
un = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)


class Couro:
    """A pele em repouso: sorteia raízes e mantém os fios rentes a ela."""

    def __init__(self, X, N0, tri):
        self.X, self.N0, self.tri = X, N0, tri
        n = np.zeros_like(X); c = np.cross(X[tri[:, 1]] - X[tri[:, 0]], X[tri[:, 2]] - X[tri[:, 0]])
        for i in range(3):
            np.add.at(n, tri[:, i], c)
        self.n = un(n); self.area = np.linalg.norm(c, axis=1) / 2
        rng = np.random.default_rng(1); t, w = self.sorteio(rng, 60000); T = tri[t]
        self.nuvem = (X[T] * w[..., None]).sum(1); self.nn = un((self.n[T] * w[..., None]).sum(1)); self.kd = cKDTree(self.nuvem)

    def sorteio(self, rng, n):
        t = rng.choice(len(self.tri), n, p=self.area / self.area.sum()); a, b = rng.random(n), rng.random(n); m = a + b > 1; a[m], b[m] = 1 - a[m], 1 - b[m]
        return t, np.stack([1 - a - b, a, b], 1)

    def raizes(self, rng, n, mascara):
        """n raízes onde a máscara (no rosto neutro) deixa."""
        P, Q, R, M = [], [], [], []
        while sum(map(len, P)) < n:
            t, w = self.sorteio(rng, max(4000, n * 6)); T = self.tri[t]; q = (self.N0[T] * w[..., None]).sum(1); k = rng.random(len(t)) < mascara(q)
            if k.sum() == 0:
                continue
            P.append((self.X[T] * w[..., None]).sum(1)[k]); Q.append(q[k]); M.append(un((self.n[T] * w[..., None]).sum(1))[k]); R.append(T[np.arange(len(t)), w.argmax(1)][k])
        return [np.concatenate(a)[:n] for a in (P, Q, M, R)]

    def rente(self, p, alt):
        """Empurra para fora o que entrou na cabeça."""
        _, i = self.kd.query(p); n = self.nn[i]; d = ((p - self.nuvem[i]) * n).sum(1); return p + n * np.maximum(0, alt - d)[:, None], n


def fio(couro, P, N, dire, comp, pts, alt, cai=0., solto=None):
    """Caminha pela pele: `dire(p, n)` diz o rumo; `alt` é a altura sobre a pele em cada passo (0 a 1 do fio)."""
    out = [P - N * .006]; p = P.copy(); n = N; passo = comp / (pts - 1); v = None
    for k in range(1, pts):
        d = dire(p, n); d = un(d - n * (d * n).sum(1, keepdims=True)) if solto is None else un(d - n * (d * n).sum(1, keepdims=True) * (1 - solto))
        d[:, 1] -= cai * k; v = d if v is None else un(v * .45 + d * .55); p = p + un(v) * passo[:, None]; p, n = couro.rente(p, alt(k / (pts - 1))); out.append(p.copy())
    return np.stack(out, 1)


def lote(nome, S, R, tom, larg, move):
    return dict(nome=nome, S=S, R=R, tom=tom, larg=larg, move=move)


def pentear(quem, q, X, N0, tri, olhos):
    c = Couro(X, N0, tri); rng = np.random.default_rng(q.get('semente', 1)); L = []; lado = lambda Q: np.where(Q[:, 0] >= 0, 1., -1.)
    # sobrancelha: sobe no começo, deita no meio, desce na ponta; alguns fios rebeldes
    n = int(330 * q.get('grossa', 1)); P, Q, N, R = c.raizes(rng, n, lambda p: pele.sobrancelha(p, q)); s = lado(Q); k = np.clip((np.abs(Q[:, 0]) - .1) / .4, 0, 1); b = rng.normal(0, .13 + .12 * q['velho'], n)
    ang = np.interp(k, [0, .18, .5, 1], [1.1, .62, .16, -.42]) + b; D = np.stack([s * np.cos(ang), np.sin(ang), np.full(n, .1)], 1)
    comp = (.05 + .028 * rng.random(n)) * np.interp(k, [0, .3, 1], [.75, 1.1, .8]) * (1 + .4 * q['velho'] * rng.random(n))
    L.append(lote('sobrancelha', fio(c, P, N, lambda p, m: D, comp, 4, lambda t: .003 + .009 * t), R, rng.random(n), .0027, True))
    # cílios: na beira da pálpebra, para fora e curvados
    fr = N0[:, 2] > 1.15; ids = np.where(fr)[0]; kd = cKDTree(N0[ids][:, :2]); roots, tip = [], []
    for s in (1, -1):
        for cima, m in ((1, 96), (-1, 30)):
            for a in np.linspace(.12, .95, m) * np.pi:
                alvo = [s * .312 + s * .158 * -np.cos(a), 7.283 + cima * .052 * np.sin(a)]; _, i = kd.query(alvo, k=4); i = ids[i]; i = i[N0[i, 2].argmax()]
                o = X[i] - olhos[0 if s > 0 else 1][:3]; f = un(o); g = (.027 if cima > 0 else .01) * (.75 + .5 * rng.random()) * (.7 + .5 * (1 - np.cos(a)) / 2)
                f0 = un(f + [s * -.25 * np.cos(a), -.25 * cima, .5]); f1 = un(f + [s * -.45 * np.cos(a) + rng.normal(0, .12), .9 * cima, .55])
                roots.append(i); tip.append([X[i] + f * .002, X[i] + f0 * g * .4, X[i] + f0 * g * .4 + un(f0 + f1) * g * .35, X[i] + f0 * g * .4 + un(f0 + f1) * g * .35 + f1 * g * .3])
    L.append(lote('cilio', np.array(tip), np.array(roots), rng.random(len(roots)) * .3, .0014, True))
    if quem == 'vidal':
        # bigode aparado, grisalho, penteado para os lados
        def m(p):
            x = np.abs(p[:, 0]); return ss(.265, .21, x) * ss(6.70 - .05 * ss(.1, .26, x), 6.725 - .05 * ss(.1, .26, x), p[:, 1]) * ss(6.845 - .13 * ss(.06, .26, x), 6.81 - .13 * ss(.06, .26, x), p[:, 1]) * (p[:, 2] > 1) * (.6 + .4 * ss(0, .03, x))
        n = 1250; P, Q, N, R = c.raizes(rng, n, m); s = lado(Q); x = np.abs(Q[:, 0]); D = np.stack([s * (.3 + 2.4 * x) + rng.normal(0, .12, n), -.9 + 1.7 * x + rng.normal(0, .1, n), np.full(n, .25)], 1)
        L.append(lote('bigode', fio(c, P, N, lambda p, m: D, .055 + .035 * rng.random(n), 5, lambda t: .008 + .026 * np.sin(min(1, t * 1.2) * np.pi * .62), .05), R, rng.random(n), .0032, True))
        # cabelo grisalho para trás, risca de lado
        n = 4200; P, Q, N, R = c.raizes(rng, n, lambda p: pele.cabelo(p, q) * (.45 + .55 * ss(-.7, .5, p[:, 2]))); s = lado(Q); risca = .32
        alto = ss(7.6, 8.1, Q[:, 1])
        def d(p, m):
            r = np.where(p[:, 0] > risca, 1., -1.); a = ss(.25, .8, p[:, 1])
            return np.stack([r * (.55 * a + .05), .18 * a - .85 * (1 - a), -1.0 * np.ones(len(p))], 1) + rng.normal(0, .035, (len(p), 3))
        comp = np.interp(alto, [0, .3, 1], [.13, .28, .85]) * (.75 + .4 * rng.random(n)) * ss(6.55, 7.05, Q[:, 1]).clip(.35, 1); cr = 1 + .8 * alto
        S = fio(c, P, N, d, comp, 7, lambda t: .012 + .055 * np.sin(min(1, t * 1.3) * np.pi * .5))
        L.append(lote('cabelo', S, R, rng.random(n) * .8 + .2 * (np.abs(Q[:, 0]) > .55), .0058, False))
    if quem == 'moreno':
        n = 4200; P, Q, N, R = c.raizes(rng, n, lambda p: pele.cabelo(p, q) * ss(.95, .4, p[:, 2] - .0) * (p[:, 1] < 7.75))
        L.append(lote('cabelo', fio(c, P, N, lambda p, m: np.tile([0, -1., -.6], (len(p), 1)) + rng.normal(0, .3, (len(p), 3)), .02 + .014 * rng.random(n), 3, lambda t: .003 + .006 * t), R, rng.random(n), .0019, False))
        zona = lambda p: ss(6.72, 6.55, p[:, 1] - .8 * np.clip(np.abs(p[:, 0]) - .33, 0, .3)) * ss(6.12, 6.24, p[:, 1]) * (1 - pele.labio(p)) * ss(.35, .75, p[:, 2]) + .8 * pele.manta(p, [0, 6.76, 1.45], [.2, .045, .3])
        n = 3800; P, Q, N, R = c.raizes(rng, n, zona); D = np.stack([.5 * Q[:, 0], np.full(n, -1.), np.full(n, .2)], 1) + rng.normal(0, .35, (n, 3))
        L.append(lote('barba', fio(c, P, N, lambda p, m: D, .014 + .013 * rng.random(n), 3, lambda t: .002 + .008 * t), R, rng.random(n), .0017, True))
    if quem == 'lin':
        # curto e desalinhado, caído para a frente
        n = 5400; P, Q, N, R = c.raizes(rng, n, lambda p: pele.cabelo(p, q) * (.4 + .6 * ss(-.7, .5, p[:, 2]))); topo = ss(7.6, 8.05, Q[:, 1]); s = lado(Q)
        D = np.stack([.35 * Q[:, 0] + .45 + rng.normal(0, .16, n), -.35 - .9 * (1 - topo), .1 + .9 * topo + rng.normal(0, .12, n)], 1)
        frente = ss(.5, 1.05, Q[:, 2]) * topo
        L.append(lote('cabelo', fio(c, P, N, lambda p, m: D + .1 * m, (.09 + .06 * rng.random(n)) * (1 + 1.5 * topo) + .04 * frente, 5, lambda t: .012 + .045 * np.sin(t * np.pi * .5), .02, .1), R, rng.random(n), .0055, False))
    return L
