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


def mechas(P, f, s):
    """Desvio que os fios vizinhos têm em comum: o cabelo se junta em mechas, não se espalha fio a fio."""
    return np.stack([pele.ruido(P, f, s + i) for i in range(3)], 1)


def couro(P, q):
    """Onde nasce cabelo, menos atrás do lóbulo da orelha."""
    x = np.abs(P[:, 0]); return pele.cabelo(P, q) * ~((x > .69) & (P[:, 1] > 6.6) & (P[:, 1] < 7.42) & (P[:, 2] > 0) & (P[:, 2] < .78))


def lote(nome, S, R, tom, larg, move):
    return dict(nome=nome, S=S, R=R, tom=tom, larg=larg, move=move)


def pentear(quem, q, X, N0, tri, olhos):
    c = Couro(X, N0, tri); rng = np.random.default_rng(q.get('semente', 1)); L = []; lado = lambda Q: np.where(Q[:, 0] >= 0, 1., -1.)
    # sobrancelha: sobe no começo, deita no meio, desce na ponta; alguns fios rebeldes
    n = int(520 * q.get('grossa', 1)); P, Q, N, R = c.raizes(rng, n, lambda p: pele.sobrancelha(p, q)); s = lado(Q); k = np.clip((np.abs(Q[:, 0]) - .1) / .4, 0, 1); b = rng.normal(0, .13 + .12 * q['velho'], n)
    ang = np.interp(k, [0, .18, .5, 1], [1.1, .62, .16, -.42]) + b; D = np.stack([s * np.cos(ang), np.sin(ang), np.full(n, .1)], 1)
    comp = (.05 + .028 * rng.random(n)) * np.interp(k, [0, .3, 1], [.75, 1.1, .8]) * (1 + .4 * q['velho'] * rng.random(n))
    L.append(lote('sobrancelha', fio(c, P, N, lambda p, m: D, comp, 4, lambda t: .003 + .009 * t), R, rng.random(n), .0021, True))
    # cílios: um atrás do outro ao longo da beira da pálpebra, saindo para fora e virando para cima; os de baixo, curtos e ralos
    fr = N0[:, 2] > 1.15; ids = np.where(fr)[0]; kd = cKDTree(N0[ids][:, :2]); roots, tip = [], []
    for s in (1, -1):
        o = np.array(olhos[0 if s > 0 else 1][:3])
        for cima, m in ((1, 120), (-1, 26)):
            beira = []
            for a in np.linspace(.2 if cima > 0 else .42, .97, 70) * np.pi:
                _, i = kd.query([s * .312 + s * .158 * -np.cos(a), 7.283 + cima * .052 * np.sin(a)], k=4); i = ids[i]; i = i[N0[i, 2].argmax()]
                if i not in beira:
                    beira.append(i)
            B = X[beira]; ac = np.r_[0, np.cumsum(np.linalg.norm(np.diff(B, axis=0), axis=1))]
            for u in (np.arange(m) + rng.random(m)) / m:
                p = np.array([np.interp(u * ac[-1], ac, B[:, k]) for k in range(3)]); r = beira[np.abs(ac - u * ac[-1]).argmin()]; fora = u - .5
                f = un(p - o); g = (.05 if cima > 0 else .026) * (.7 + .5 * rng.random()) * (.62 + .5 * ss(.05, .8, u))
                junta = .12 * np.sin(u * m * .9); f0 = un(f * .8 + [s * .5 * fora, -.3 * cima, .35]); f1 = un(f * .5 + [s * (1.1 * fora + junta), .95 * cima, .5]); q0 = p + f * .001
                roots.append(r); tip.append([q0, q0 + f0 * g * .38, q0 + f0 * g * .38 + un(f0 + f1) * g * .34, q0 + f0 * g * .38 + un(f0 + f1) * g * .34 + f1 * g * .32])
    L.append(lote('cilio', np.array(tip), np.array(roots), rng.random(len(roots)) * .3, .0022, True))
    if quem == 'vidal':
        # bigode aparado, grisalho, penteado para os lados
        def m(p):
            x = np.abs(p[:, 0]); return ss(.265, .21, x) * ss(6.70 - .05 * ss(.1, .26, x), 6.725 - .05 * ss(.1, .26, x), p[:, 1]) * ss(6.845 - .13 * ss(.06, .26, x), 6.81 - .13 * ss(.06, .26, x), p[:, 1]) * (p[:, 2] > 1) * (.6 + .4 * ss(0, .03, x))
        n = 2300; P, Q, N, R = c.raizes(rng, n, m); s = lado(Q); x = np.abs(Q[:, 0]); D = np.stack([s * (.35 + 3. * x) + rng.normal(0, .1, n), -1. + 1.2 * x + rng.normal(0, .08, n), np.full(n, .25)], 1) + .38 * mechas(Q, 16, 20)
        L.append(lote('bigode', fio(c, P, N, lambda p, m: D, (.05 + .05 * rng.random(n)) * (.8 + .5 * np.clip(x / .2, 0, 1)), 5, lambda t: .006 + .024 * np.sin(min(1, t * 1.2) * np.pi * .66), .05), R, np.where(rng.random(n) < .22, .1 * rng.random(n), .35 + .65 * rng.random(n)), .0023, True))
        # cabelo grisalho para trás, risca de lado
        n = 5600; P, Q, N, R = c.raizes(rng, n, lambda p: couro(p, q) ** 1.5 * (.4 + .6 * ss(-.7, .5, p[:, 2]))); s = lado(Q); risca = .32
        alto = ss(7.6, 8.1, Q[:, 1]); onda = mechas(Q, 5.5, 30); beira = couro(Q, q); solto = rng.random(n) > .965; torto = rng.normal(0, .035, (n, 3)) + rng.normal(0, .16, (n, 3)) * solto[:, None]
        def d(p, m):
            r = np.where(p[:, 0] > risca, 1., -1.); a = ss(.25, .8, p[:, 1])
            return np.stack([r * (.32 * a + .05), .2 * a - .8 * (1 - a), -1.1 * np.ones(len(p))], 1) + .3 * onda + torto
        comp = np.interp(alto, [0, .3, 1], [.13, .28, .85]) * (.75 + .4 * rng.random(n)) * ss(6.55, 7.05, Q[:, 1]).clip(.35, 1) * (.45 + .55 * ss(.2, .95, beira)) * (1 + .3 * onda[:, 0]); som = (.35 + 1.2 * onda[:, 1].clip(-.25, .5) + .5 * rng.random(n)).clip(0, 1)
        S = fio(c, P, N, d, comp, 7, lambda t: .012 + .055 * np.sin(min(1, t * 1.3) * np.pi * .5))
        L.append(lote('cabelo', S, R, (som * .8 + .2 * (np.abs(Q[:, 0]) > .55)).clip(0, 1), .0046, False))
    if quem == 'moreno':
        n = 15000; P, Q, N, R = c.raizes(rng, n, lambda p: couro(p, q) ** 2 * ss(.95, .4, p[:, 2] - .0) * (p[:, 1] < 7.75))
        L.append(lote('cabelo', fio(c, P, N, lambda p, m: np.tile([0, -1., -.6], (len(p), 1)) + rng.normal(0, .16, (len(p), 3)), .013 + .012 * rng.random(n), 3, lambda t: .002 + .004 * t), R, rng.random(n), .0013, False))
        zona = lambda p: ss(6.72, 6.55, p[:, 1] - .8 * np.clip(np.abs(p[:, 0]) - .33, 0, .3)) * ss(6.12, 6.24, p[:, 1]) * (1 - pele.labio(p)) * ss(.35, .75, p[:, 2]) + .8 * pele.manta(p, [0, 6.76, 1.45], [.2, .045, .3])
        # barba curta aparada à mão: mais cheia no queixo, rala na bochecha, branqueando no queixo e nos cantos da boca
        buco = lambda p: 1.6 * pele.manta(np.stack([np.abs(p[:, 0]), p[:, 1] + .25 * np.abs(p[:, 0]), p[:, 2]], 1), [.1, 6.79, 1.45], [.15, .045, .35]) * (1 - pele.labio(p)) * (p[:, 1] < 6.87)
        n = 11500; P, Q, N, R = c.raizes(rng, n, lambda p: np.clip(zona(p) * (.45 + .55 * ss(.62, .3, np.abs(p[:, 0]))) + buco(p), 0, 1)); D = np.stack([.45 * Q[:, 0], np.full(n, -1.), np.full(n, .25)], 1) + rng.normal(0, .28, (n, 3))
        queixo = pele.manta(Q, [0, 6.36, 1.45], [.2, .17, .5]) + .6 * (pele.manta(Q, [.27, 6.5, 1.35], [.06, .1, .3]) + pele.manta(Q, [-.27, 6.5, 1.35], [.06, .1, .3]))
        branco = rng.random(n) < .12 + .75 * queixo
        L.append(lote('barba', fio(c, P, N, lambda p, m: D, (.028 + .03 * rng.random(n)) * (.7 + .7 * np.clip(queixo + buco(Q) * .5, 0, 1)), 3, lambda t: .004 + .018 * t), R, np.where(branco, .75 + .25 * rng.random(n), .3 * rng.random(n)), .0021, True))
    if quem == 'lin':
        # corte de quartel já crescido: curto dos lados, o topo penteado para o lado com os dedos, testa à mostra
        n = 7600; P, Q, N, R = c.raizes(rng, n, lambda p: couro(p, q) ** 1.5 * (.42 + .58 * ss(-.7, .5, p[:, 2]))); topo = ss(7.72, 8.08, Q[:, 1]); frente = ss(.45, 1.05, Q[:, 2]) * topo
        onda = mechas(Q, 5.5, 40); beira = couro(Q, q); s = lado(Q)
        fim = ss(.1, .6, Q[:, 0])
        cima = np.stack([.8 - .65 * fim, .05 + .3 * frente - .7 * fim, -.1 + .45 * frente], 1); lados = np.stack([.08 * s, np.full(n, -1.), np.full(n, -.42)], 1)
        D = lados + (cima - lados) * topo[:, None] + .6 * onda * [.8, .45, .8] + rng.normal(0, .08, (n, 3))
        comp = (.045 + .025 * rng.random(n) + (.14 + .07 * rng.random(n)) * topo + .05 * frente) * (.45 + .55 * ss(.2, .95, beira)) * (1 + .6 * onda[:, 1]).clip(.6, 1.4)
        L.append(lote('cabelo', fio(c, P, N, lambda p, m: D + (.1 + (.06 * topo + .3 * frente)[:, None]) * m, comp, 6, lambda t: .012 + .066 * np.sin(t * np.pi * .75), .03, .2), R, (.5 + .9 * onda[:, 2] + .5 * (rng.random(n) - .5)).clip(0, 1), .0042, False))
    return L
