"""Gente no fundo do pátio: soldados inteiros, com movimento de captura (`gesto.py`), correndo com caixas de munição e fuzis, abaixando e chamando com o braço. Nunca de rosto à mostra: longe, fora de foco, de capacete e de costas.
Os dois homens da história também têm corpo inteiro aqui (`homem`), para os planos abertos. Unidade: 10 cm; no corpo guardado, alto em +y e frente em +z; na cena, alto em +z e frente em -y."""
import hashlib, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro
import bpy
import chegada as cg, corpo, cozinha as cz, fardas, gesto
from corpo import Esqueleto, rot, un
from elenco import ELENCO
from pessoa import CACHE, F, forma, ss
from roupa import folgado, pano

CHAO = -17.25; VERSAO = 2  # muda quando muda o corte da farda


def caixa_(c, d):
    x, y, z = np.array(d) / 2; return np.array([(a * x, b * y, e * z) for a in (-1, 1) for b in (-1, 1) for e in (-1, 1)]) + c, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def junta(L):
    V, W, f, m, n = [], [], [], [], 0
    for v, w, fs, k in L:
        V.append(v); W.append(w); f += [tuple(i + n for i in q) for q in fs]; m += [k] * len(fs); n += len(v)
    return np.concatenate(V), np.concatenate(W), f, np.array(m)


def fuzil():
    """O fuzil simplificado, deitado em +z, com o punho na origem."""
    L = [((0, .05, 1.2), (.42, .75, 3.6)), ((0, .15, 4.2), (.36, .45, 2.6)), ((0, .25, 6.4), (.16, .16, 2.4)), ((0, -.25, -2.0), (.34, .9, 3.2)), ((0, -.75, 0), (.32, 1.1, .5)), ((0, -1.2, 2.3), (.26, 2.0, .75)), ((0, .62, 6.9), (.1, .5, .15))]; V, f = [], []
    for c, d in L:
        v, q = caixa_(np.array(c, float), d); f += [tuple(i + 8 * len(V) for i in a) for a in q]; V.append(v)
    return np.concatenate(V), f


def cunhete():
    """Caixa de munição de madeira, com alças de corda."""
    L = [((0, 0, 0), (4.4, 2.2, 2.5)), ((0, .55, 0), (4.5, .16, 2.6)), ((2.35, .2, 0), (.25, .3, 1.3)), ((-2.35, .2, 0), (.25, .3, 1.3))]; V, f = [], []
    for c, d in L:
        v, q = caixa_(np.array(c, float), d); f += [tuple(i + 8 * len(V) for i in a) for a in q]; V.append(v)
    return np.concatenate(V), f


class Corpo:
    """Uniforme, botina, mãos, capacete e correame num corpo só, presos ao esqueleto. Materiais: 0 pano, 1 pele, 2 couro, 3 capacete, 4 lona."""
    def __init__(s, quem='karl', capacete=True, mochila=True, fino=False, cabeca=True, larga=0.):
        s.id = (quem, larga) if larga else (quem,); s.larga = larga; s.mochila = mochila; X = forma(ELENCO[quem]); E = s.E = Esqueleto(X); iw = E.nomes.index; mao = E.W[:, [i for i, k in enumerate(E.nomes) if k[:-2].split('_')[0] in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')]].sum(1); pe = E.W[:, [iw(k) for k in ('foot_l', 'foot_r', 'ball_l', 'ball_r')]].sum(1); usa = sorted({i for f in F['body'] for i, _ in f}); ch = s.ch = X[usa, 1].min(); fs = [tuple(i for i, _ in f) for f in F['body']]; ba = E.W[:, [iw(f'{k}_{l}') for k in ('upperarm', 'lowerarm', 'hand') for l in 'lr']].sum(1)[:, None]; so_ = cg.alisa(np.concatenate([X, ba.repeat(3, 1)], 1), fs, 14); ba = np.clip(cg.alisa(np.repeat(ba, 3, 1), fs, 60), 0, 1); Y = (.55 * folgado(X) + .45 * so_[:, :3]) * (1 - ba) + so_[:, :3] * ba; L = []
        def pedaco(X, regra, k, folga, n=0, div=False):
            f = [q for q in fs if regra(list(q))]; u = sorted({i for q in f for i in q}); de = {i: j for j, i in enumerate(u)}; V, W, f = X[u], E.W[u], [tuple(de[i] for i in q) for q in f]
            if div:
                V, W, f = cg.divide(V, W, f)
            V = cg.alisa(V, f, n) if n else V; nn = fardas.normais(V, f); L.append((V + nn * (folga(V, W) if callable(folga) else folga)[:, None] if callable(folga) else V + nn * folga, W, f, k))
        cin = float(E.a['spine_01'][1]) - .1; perna = E.W[:, [iw(k) for k in ('thigh_l', 'thigh_r', 'calf_l', 'calf_r')]].sum(1)
        s.X, s.Y, s.fs, s.mao, s.cin = X, Y, fs, mao, cin; s.tras = X[usa][(np.abs(X[usa, 0]) < .8) & (X[usa, 1] < -2) & (X[usa, 1] > -5)][:, 2].min(); s.corta()
        pedaco(X, lambda q: mao[q].min() > .3, 1, .0); cabeca and pedaco(X, lambda q: X[q, 1].min() > -1.6 and mao[q].max() < .1 and np.abs(X[q, 0]).max() < 1.4, 1, .0)
        pedaco(X, lambda q: X[q, 1].max() < ch + 3.4 and pe[q].max() + perna[q].max() > .5, 2, lambda V, W: .06 + .13 * (V[:, 1] < ch + .3) + .06 * (V[:, 1] < ch + 1.6), 3, fino)
        def preso(vf, osso, k):
            v, f = vf; W = np.zeros((len(v), len(E.nomes)), np.float32); W[:, iw(osso)] = 1; L.append((np.asarray(v, float), W, f, k))
        tr = np.array(usa)[E.W[usa][:, [iw(k) for k in ('pelvis', 'spine_01', 'spine_02')]].sum(1) > .75]; T = X[tr][np.abs(X[tr, 1] - cin) < .35]; cx, cz_ = 0, T[:, 2].mean(); rx, rz = np.abs(T[:, 0]).max() + .30, np.ptp(T[:, 2]) / 2 + .30; a = np.linspace(0, 2 * np.pi, 41)[:-1]
        V = np.array([(rx * np.cos(t), cin + y, cz_ + rz * np.sin(t)) for y in (-.27, .27) for t in a]); preso((V, [(i, (i + 1) % 40, 40 + (i + 1) % 40, 40 + i) for i in range(40)]), 'pelvis', 4)
        for t in (.9, 1.3, 1.85, 2.25):
            v, f = caixa_(np.zeros(3), (.75, .95, .42)); v = v @ rot((0, 1, 0), np.degrees(np.pi / 2 - t)).T + (rx * 1.04 * np.cos(t), cin - .15, cz_ + rz * 1.1 * np.sin(t)); preso((v, f), 'pelvis', 4)
        v, f = caixa_(np.zeros(3), (.95, 1.0, .5)); preso((v + (rx * .62, cin - .75, cz_ - rz * 1.05), f), 'pelvis', 4)
        if mochila:
            D = X[usa]; D = D[(np.abs(D[:, 0]) < .6) & (D[:, 1] < -2) & (D[:, 1] > -5)]; v, f = caixa_(np.zeros(3), (2.5, 2.7, 1.0)); preso((v + (0, -3.6, D[:, 2].min() - .85), f), 'spine_03', 4); t = np.linspace(0, 2 * np.pi, 13)[:-1]; v = np.array([(x, -2.02 + .40 * np.cos(a), D[:, 2].min() - .85 + .40 * np.sin(a)) for x in (-1.5, -1.42, 1.42, 1.5) for a in t]); v[:12, 1:] = (v[:12, 1:] - v[:12, 1:].mean(0)) * .7 + v[:12, 1:].mean(0); v[36:, 1:] = (v[36:, 1:] - v[36:, 1:].mean(0)) * .7 + v[36:, 1:].mean(0); preso((v, [(12 * a + b, 12 * a + (b + 1) % 12, 12 * a + 12 + (b + 1) % 12, 12 * a + 12 + b) for a in range(3) for b in range(12)] + [tuple(range(12)), tuple(range(47, 35, -1))]), 'spine_03', 4)
        if capacete:
            H = X[usa]; H = H[H[:, 1] > E.a['head'][1] + .5]; c = np.array([0, H[:, 1].max(), (H[:, 2].max() + H[:, 2].min()) / 2]); rx, rz = np.abs(H[:, 0]).max() + .16, np.ptp(H[:, 2]) / 2 + .16; V, f = [], []; n = 28; perf = [(.02, .18), (.35, .15), (.70, -.05), (.92, -.42), (1.0, -.85), (1.03, -1.02), (1.17, -1.14), (1.17, -1.18), (1.0, -1.05)]
            for r, y in perf:
                V += [(rx * r * np.cos(t), c[1] + y, c[2] + rz * r * np.sin(t)) for t in np.linspace(0, 2 * np.pi, n + 1)[:-1]]
            f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(perf) - 1) for j in range(n)]; preso((np.array(V), f), 'head', 3)
        s.V, s.W, s.f, s.m = junta(L)
        s.p = Pele(E, s.V, s.W); s.eu = gesto.meu_eixo(E)

    def pele(s, M):
        return s.p(M)

    def corta(s):
        """O molde da farda no corpo parado: calça presa na cintura e enfiada na botina; jaqueta franzida no cinto, solta embaixo; suspensórios por cima."""
        E, X, Y, ch, cin, mao = s.E, s.X, s.Y, s.ch, s.cin, s.mao; iw = E.nomes.index; brc = E.W[:, [iw(f'{k}_{l}') for k in ('upperarm', 'lowerarm', 'hand') for l in 'lr']].sum(1); bar = float(E.a['thigh_l'][1]) - .75 - 2 * s.larga
        def molde(regra, n):
            fs = [q for q in s.fs if regra(list(q))]; V, W, fs = cg._limpa(Y, E.W, fs); V = cg.alisa(V, fs, n); V, W, fs = cg.divide(V, W, fs); return cg.alisa(V, fs, 2), W, fs
        V, W, f = molde(lambda q: X[q, 1].max() < cin + .35 and X[q, 1].min() > ch + 2.5 and mao[q].max() < .05 and np.abs(X[q, 0]).max() < 2.9, 8); y = V[:, 1]; V = V + fardas.normais(V, f) * (.06 + .24 * ss(cin - .3, cin - 1.8, y) * ss(ch + 2.9, ch + 4.2, y))[:, None]; s.calca = (V, W, f, np.maximum(ss(cin - .5, cin - .1, y), ss(ch + 3.7, ch + 3.0, y)))
        V, W, f = molde(lambda q: X[q, 1].max() < -.95 and mao[q].max() < .4 and X[q, 1].min() > (bar if brc[q].max() < .4 else -9), 5); y = V[:, 1]; b = W[:, [iw(f'{k}_{l}') for k in ('upperarm', 'lowerarm', 'hand') for l in 'lr']].sum(1); t = b < .5; pu = W[:, [iw('hand_l'), iw('hand_r')]].sum(1); aperta = np.exp(-((y - cin) / .30) ** 2) * t
        V = V + fardas.normais(V, f) * (.24 + s.larga * (1 - .8 * aperta) * ss(.6, 0., pu) - .12 * aperta + .16 * ss(cin - .2, cin - 1.2, y) * t)[:, None]; s.jaqueta = (V, W, f, np.clip(np.maximum.reduce([ss(-2.0, -1.6, y) * (np.abs(V[:, 0]) < 1.7), aperta ** 2, ss(.02, .25, pu)]), 0, 1)); s.b_jaq = b
        # suspensórios: fita que acompanha o pano
        Lp, Lf, i = [], [], 0
        for k in (1, -1):
            x0 = .95 * k; q = V[t & (np.abs(V[:, 0] - x0) < .22)]; topo = q[:, 1].max(); pts = []
            for a in np.linspace(cin, topo - .35, 12):
                r = q[np.abs(q[:, 1] - a) < .3]; pts.append((x0, a, r[:, 2].max()))
            r = q[q[:, 1] > topo - .5]; zf, zt = pts[-1][2], q[np.abs(q[:, 1] - topo + .35) < .3][:, 2].min(); pts += [(x0, r[np.argmin(np.abs(r[:, 2] - z))][1], z) for z in np.linspace(zf, zt, 6)[1:-1]]
            for a in np.linspace(topo - .35, cin, 12):
                r = q[np.abs(q[:, 1] - a) < .3]; pts.append((x0 * (.35 + .65 * (a - cin) / (topo - cin)), a, r[:, 2].min()))
            for p in pts:
                Lp += [(p[0] - .19, p[1], p[2]), (p[0] + .19, p[1], p[2])]
            Lf += [(i + 2 * a, i + 2 * a + 1, i + 2 * a + 3, i + 2 * a + 2) for a in range(len(pts) - 1)]; i += 2 * len(pts)
        s.alca, s.alca_f = np.array(Lp), Lf; s.alca_i = cKDTree(V).query(s.alca, k=6)[1]; nc, nj = len(s.calca[0]), len(V); s.rf = list(s.calca[2]) + [tuple(a + nc for a in q) for q in f] + [tuple(a + nc + nj for a in q) for q in Lf]; s.rm = [7] * len(s.calca[2]) + [0] * len(f) + [4] * len(Lf)

    def farda(s, M, nome):
        """O pano sobre o corpo em movimento. Roda sozinho, num Blender vazio (`python soldados.py veste`)."""
        E = s.E; sc = bpy.context.scene; sc.gravity = (0, -85, 0); sc.frame_end = len(M); fs = [q for q in s.fs if s.X[list(q), 1].max() < -.9 and s.mao[list(q)].max() < .6]; Vc, Wc, fc = cg._limpa(s.X, E.W, fs); pc = Pele(E, Vc, Wc); co = fardas.objeto('corpo', Vc, fc); corpo.animada(co, f'{CACHE}/{nome}-c.pc2', [pc(m) for m in M]); co.modifiers.new('c', 'COLLISION'); co.collision.thickness_outer = .05; co.collision.cloth_friction = 12; R = []
        for q, (V, W, f, pr), dobra, sobra in (('calca', s.calca, 1.6, .05), ('jaqueta', s.jaqueta, 2.2, .05 + s.larga * .3)):
            pv = Pele(E, V, W); guia = np.array([pv(m) for m in M]); r = costura(f'{nome}-{q}', V, guia, f, pr, .4, dobra, sobra); d = r - guia; g = np.linalg.norm(d, axis=2, keepdims=True); print('  ', q, len(V), 'pontos; afastamento médio e máximo', round(float(g.mean()), 2), round(float(g.max()), 2), flush=True); R.append(guia + d * np.minimum(1, 1.25 / np.maximum(g, 1e-6)))
        J = R[1]
        baixo = np.where((s.jaqueta[0][:, 1] < s.cin - .15) & (s.b_jaq < .5))[0]; e = np.concatenate([np.array(s.jaqueta[2])[:, [a, b]] for a, b in ((0, 1), (1, 2), (2, 3), (3, 0))])
        for k in range(len(M)):  # a aba da jaqueta por fora da calça
            C_ = R[0][k]; nn = fardas.normais(C_, s.calca[2]); a = cKDTree(C_); D = np.zeros_like(J[k])
            for _ in range(3):
                P = J[k][baixo] + D[baixo]; w, i = a.query(P, k=3); q = ((P[:, None] - C_[i]) * nn[i]).sum(2).min(1); D[baixo] += nn[i[:, 0]] * np.where((w[:, 0] < 1.) & (q < .09), .09 - q, 0)[:, None]
            L = D.copy(); g = np.maximum(1, np.bincount(e.ravel(), minlength=len(D)))[:, None]
            for _ in range(4):
                z = np.zeros_like(L); np.add.at(z, e[:, 0], L[e[:, 1]]); np.add.at(z, e[:, 1], L[e[:, 0]]); L = np.where(np.linalg.norm(D, axis=1, keepdims=True) > 1e-4, L, z / g)
            J[k] = J[k] + L
        J0 = s.jaqueta[0]; al = []
        for q in J:
            nn = fardas.normais(q, s.jaqueta[2]); al.append(s.alca + (q[s.alca_i] - J0[s.alca_i]).mean(1) + nn[s.alca_i].mean(1) * .10)
        return np.concatenate([R[0], J, np.array(al)], 1)


class Pele:
    """Malha presa ao esqueleto; a torção do braço cresce do ombro ao cotovelo, cada ponto gira só a sua parte."""
    def __init__(s, E, V, W):
        s.E, s.V, s.W, s.Wt = E, V, W.copy(), []
        for l in 'lr':
            a, b = E.a['upperarm_' + l], E.a['lowerarm_' + l]; u = np.clip((V - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1); j = E.nomes.index('upperarm_' + l); s.Wt.append((s.W[:, j].copy(), ss(.0, 1., u))); s.W[:, j] = 0

    def __call__(s, M):
        E = s.E; P = E.pele(M, s.V, s.W)
        for l, (w, f_) in zip('lr', s.Wt):
            k = 'upperarm_' + l; Rp, R = M[E.pai[k]][0], M[k][0]; e = un(E.a['lowerarm_' + l] - E.a[k]); f = Rp.T @ R @ e; c = np.cross(e, f); n = np.linalg.norm(c); g = rot(c, np.degrees(np.arctan2(n, e @ f))) if n > 1e-6 else np.eye(3); A = Rp @ g; T = g.T @ Rp.T @ R; an = np.arctan2(np.array([T[2, 1] - T[1, 2], T[0, 2] - T[2, 0], T[1, 0] - T[0, 1]]) @ e / 2, (np.trace(T) - 1) / 2); i = np.where(w > 0)[0]; v = s.V[i] - E.a[k]; q = an * f_[i, None]; v = v * np.cos(q) + np.cross(e, v) * np.sin(q) + e * (v @ e)[:, None] * (1 - np.cos(q)); P[i] += w[i, None] * (v @ A.T + R @ E.a[k] + M[k][1])
        return P


def costura(nome, V, guia, fs, prende, massa, dobra, folga):
    o = fardas.objeto(nome, V, fs); g = o.vertex_groups.new(name='preso')
    for i, k in enumerate(prende):
        k > .01 and g.add([i], float(min(1, k)), 'REPLACE')
    corpo.animada(o, f'{CACHE}/{nome}.pc2', guia); c = o.modifiers.new('p', 'CLOTH'); q = c.settings; q.quality = 5; q.mass = massa; q.tension_stiffness = q.compression_stiffness = 18; q.shear_stiffness = 6; q.bending_stiffness = dobra; q.air_damping = 1.5; q.tension_damping = q.compression_damping = 8; q.vertex_group_mass = 'preso'; q.shrink_min = -folga; k = c.collision_settings; k.distance_min = .035; k.use_self_collision = False; k.collision_quality = 2; c.point_cache.frame_end = len(guia); r = []
    for i in range(1, len(guia) + 1):
        bpy.context.scene.frame_set(i); r.append(fardas.leitura(o)[0])
    bpy.data.objects.remove(o); return np.array(r, np.float32)


def _ombro(E, m):
    return (m['upperarm_l'][0] @ E.a['upperarm_l'] + m['upperarm_l'][1] + m['upperarm_r'][0] @ E.a['upperarm_r'] + m['upperarm_r'][1]) / 2


def carrega(C, M, leva):
    """As mãos na carga. O corpo é o da captura; a carga pesa (`gesto.pesa`) e os braços vão atrás dela. Devolve as malhas da carga por quadro e as faces.
    'caixa': cunhete nas duas mãos, junto da barriga; 'porte': fuzil atravessado no peito; 'trilha': fuzil numa mão, ao lado da perna; 'latas': uma lata de munição em cada mão; 'costas': fuzil a tiracolo, braços soltos."""
    E = C.E; n = len(M); O = [_ombro(E, m) for m in M]; Rt = np.stack([m['spine_03'][0] for m in M]); Rt = np.stack([Ro.from_matrix(Rt[max(0, i - 3):i + 2]).mean().as_matrix() for i in range(n)]); y = np.array([0, 1., 0])
    # referencial do tronco sem a inclinação toda: a carga fica no prumo
    fr = Rt[:, :, 2] * [1, .35, 1]; fr = np.array([un(f) for f in fr]); la = np.array([un(np.cross(y, f)) for f in fr]); ci = np.cross(fr, la); P = lambda v: np.array([o + la[i] * v[0] + ci[i] * v[1] + fr[i] * v[2] for i, o in enumerate(O)]); K = []
    def poe(malha, c, x_, y_, z_):
        K.append(np.stack([malha @ np.stack([x_[i], y_[i], z_[i]]) + c[i] for i in range(n)]))
    if leva == 'caixa':
        v, f = cunhete(); c = gesto.pesa(P((0, -4.0, 3.15)), 13., .5); poe(v, c, la, ci, fr)
        for i, m in enumerate(M):
            for l, k in (('l', 1), ('r', -1)):
                gesto.leva_mao(E, m, C.eu, l, c[i] + la[i] * k * 2.55 + ci[i] * .28 - fr[i] * .95, fr[i] * .92 - ci[i] * .30 - la[i] * k * .12, -la[i] * k + ci[i] * .35, -ci[i] * .8 - fr[i] * .6 + la[i] * k * .35)
    elif leva == 'porte':
        v, f = fuzil(); a = gesto.pesa(P((-1.0, -3.05, 2.45)), 14., .5); b = gesto.pesa(P((1.75, -.95, 2.75)), 11., .5); z = np.array([un(q) for q in b - a]); x = np.array([un(np.cross(ci[i] * .5 + fr[i], z[i])) for i in range(n)]); h = np.cross(z, x); poe(v, a + h * .75, x, h, z)
        for i, m in enumerate(M):
            gesto.leva_mao(E, m, C.eu, 'r', a[i] - z[i] * .62 - h[i] * .15 - x[i] * .30, z[i] * .75 - h[i] * .55, x[i], -ci[i] * .7 - fr[i] * .8 - la[i] * .5); g = a[i] + z[i] * 3.9; gesto.leva_mao(E, m, C.eu, 'l', g - h[i] * .12 - la[i] * -.15 - ci[i] * .55, x[i] * -.45 + ci[i] * .55 + z[i] * .55, h[i] * .9 + z[i] * .1, -ci[i] - fr[i] * .3 + la[i] * .55)
    elif leva in ('trilha', 'latas'):
        v, f = fuzil() if leva == 'trilha' else lata(); lados = 'r' if leva == 'trilha' else 'rl'; f_ = f; f = []
        for l in lados:
            k = 1 if l == 'l' else -1; mao = np.array([m['hand_' + l][0] @ E.a['hand_' + l] + m['hand_' + l][1] for m in M]); solto = P((k * 2.35, -5.05, .25)); solta = .42 if leva == 'trilha' else .26; c = gesto.pesa(solto * (1 - solta) + mao * solta, 11., .45); z = gesto.pesa(fr + ci * (.10 if leva == 'trilha' else 0), 9., .45); z = np.array([un(q) for q in z]); x = np.array([un(np.cross(y, q)) for q in z]); h = np.cross(z, x)
            for i, m in enumerate(M):
                gesto.leva_mao(E, m, C.eu, l, c[i], -ci[i] * .97 + fr[i] * .12, -la[i] * k, -fr[i] - la[i] * -k * .25); m_ = m['hand_' + l]; c[i] = m_[0] @ (E.a['hand_' + l] * .12 + E.a['middle_01_' + l] * .88) + m_[1] - la[i] * k * .30 - h[i] * .22
            poe(v, c - z * 1.9 - h * .1 if leva == 'trilha' else c, x, h, z); f += [tuple(i + len(v) * (len(K) - 1) for i in q) for q in f_]
    elif leva == 'costas':
        v, f = fuzil(); tr = [m['spine_03'] for m in M]; z = un(np.array([-.42, .90, -.08])); x = un(np.cross(np.array([0, 0, -1.]), z)); h = np.cross(z, x); v = v @ np.stack([x, h, z]) + np.array([.55, -4.6, C.tras - (1.9 if C.mochila else .62)]); K.append(np.stack([v @ R.T + t for R, t in tr]))
    return np.concatenate(K, 1).astype(np.float32), f


def lata():
    """Lata de munição com alça, pendurada pela mão (a origem é a alça)."""
    L = [((0, -1.35, 0), (.95, 1.75, 2.7)), ((0, -.42, 0), (1.02, .14, 2.78)), ((0, .0, 0), (.16, .16, 1.3)), ((0, -.2, .62), (.12, .45, .12)), ((0, -.2, -.62), (.12, .45, .12))]; V, f = [], []
    for c, d in L:
        v, q = caixa_(np.array(c, float), d); f += [tuple(i + 8 * len(V) for i in a) for a in q]; V.append(v)
    return np.concatenate(V), f


def aquece(E, M, n):
    """Do corpo parado, como a roupa foi cortada, até o primeiro quadro do movimento."""
    S = {k: Ro.from_matrix(M[0][k][0] if not E.pai[k] else M[0][E.pai[k]][0].T @ M[0][k][0]).as_rotvec() for k in E.nomes}; fim = M[0]['pelvis'][0] @ E.a['pelvis'] + M[0]['pelvis'][1] - E.a['pelvis']; r = []
    for u in .5 - .5 * np.cos(np.linspace(0, np.pi, n)):
        m = E.matrizes({k: Ro.from_rotvec(v * u).as_matrix() for k, v in S.items()}); t = m['pelvis'][0] @ E.a['pelvis'] + m['pelvis'][1] - E.a['pelvis']; r.append({k: (a, b + fim * u - t) for k, (a, b) in m.items()})
    return r


QUIETO, VESTINDO = 16, False


def acao(C, clipe, leva=None, dura=78, vel=1., ini=0., fim=None, reto=True):
    """Um desempenho pronto (corpo, farda simulada e carga), guardado: serve a várias tomadas. Devolve (malha por quadro, faces, materiais, caminho, matrizes)."""
    ch = hashlib.md5(repr((VERSAO, C.id, clipe, leva, dura, vel, ini, fim)).encode()).hexdigest()[:10]; arq = f'{CACHE}/acao-{ch}.npz'; E = C.E
    def mexe(i, u, g):
        if leva is None:  # braço solto cai junto do corpo
            g['upperarm_r'] = rot((0, 0, 1), 7) @ g['upperarm_r']
        if leva in ('caixa', 'latas'):  # o peso na frente joga o tronco para trás; a cabeça devolve o olhar
            k = 8 if leva == 'caixa' else 2; g['spine_01'] = g['spine_01'] @ rot((1, 0, 0), -k); g['neck_01'] = g['neck_01'] @ rot((1, 0, 0), k * .6)
    def pronto(G, p):
        if reto:  # a emenda dos ciclos não faz curva
            d = p - p[0]; L = np.arange(len(p)) / (len(p) - 1); q = p.copy(); q[:, 0] = gaussian_filter1d(p[:, 0] - L * d[-1, 0], 1.) * .6; return G, q
        return G, p
    aberta = (20, 32, 18); punho = (62, 78, 45); M, c = gesto.veste(E, clipe, ini, fim, vel, mexe=mexe, dura=dura, pronto=pronto, dedos={'l': punho if leva in ('caixa', 'latas', 'porte') else aberta, 'r': punho if leva in ('caixa', 'latas', 'porte', 'trilha') else aberta}); K, fk = carrega(C, M, leva) if leva else (None, [])
    if os.path.exists(arq):
        R = np.load(arq)['R']
    else:
        assert VESTINDO, f'farda sem simular: rode soldados.py veste ({clipe}, {leva})'
        R = C.farda(aquece(E, M, QUIETO) + M, ch)[QUIETO:]; np.savez_compressed(arq, R=R.astype(np.float32))
    P = np.concatenate([np.stack([C.pele(m) for m in M]), R], 1); f, mt = list(C.f) + [tuple(i + len(C.V) for i in q) for q in C.rf], list(C.m) + [int(k) for k in C.rm]
    if leva:
        f += [tuple(i + P.shape[1] for i in q) for q in fk]; mt += [6 if leva == 'caixa' else 3 if leva == 'latas' else 5] * len(fk); P = np.concatenate([P, K], 1)
    return P.astype(np.float32), f, mt, c, M


def ator(C, nome, clipe, onde=(0, 0), rumo=0., comeca=0, total=288, para=None, corta=None, **k):
    """Põe um desempenho na cena, do quadro `comeca` em diante. `rumo` em graus: 0 vem para a câmera, 180 vai embora, 90 atravessa para a direita. Devolve a malha animada."""
    P, f, mt, c, M = acao(C, clipe, **k); P = P.copy(); n = len(P); P[..., [0, 2]] -= c[0, [0, 2]]; h = np.radians(rumo); R = np.array([[np.cos(h), -np.sin(h)], [np.sin(h), np.cos(h)]]); W = np.stack([P[..., 0], -P[..., 2]], -1) @ R.T + np.array(onde); W = np.stack([W[..., 0], W[..., 1], P[..., 1] + CHAO], -1).astype(np.float32)
    k = np.arange(total) - comeca; T = W[np.clip(k, 0, n - 1)]; fora = (k < 0) | (k >= n); T[fora] = T[fora] * 0 + np.array([0, -900, -900]) if para is None else T[fora]; o = fardas.objeto(nome, T[0], f)
    for q in materiais():
        o.data.materials.append(q)
    o.data.polygons.foreach_set('material_index', mt); o.data.polygons.foreach_set('use_smooth', [q < 4 or q == 7 for q in mt]); m = corpo.animada(o, f'{CACHE}/sold-{nome}-{os.getpid()}.pc2', T, 0); m.forward_axis = 'POS_Y'; m.up_axis = 'POS_Z'; return o, dict(M=M, c=c, R=R, onde=np.array(onde), c0=c[0].copy())


def homem(q, C, nome, clipe, **k):
    """Karl ou Alarcón de corpo inteiro: a cabeça, o cabelo e a gola das tomadas de perto sobre o corpo que anda."""
    from mathutils import Matrix
    o, d = ator(C, nome, clipe, para=1, **k); com = (q + '-', 'gola', 'tunica')
    with bpy.data.libraries.load(f'{CACHE}/{q}.blend') as (de, pa):
        pa.objects = [n for n in de.objects if n.startswith(com)]
    es = {}
    for osso in ('head', 'spine_03'):
        e = es[osso] = bpy.data.objects.new(f'{nome}-{osso}', None); bpy.context.scene.collection.objects.link(e); e.rotation_mode = 'QUATERNION'
    for a in pa.objects:
        if a and a.name.startswith(q + '-pele'):  # a pele do peito não aparece
            import bmesh
            b = bmesh.new(); b.from_mesh(a.data); bmesh.ops.delete(b, geom=[v for v in b.verts if v.co.y < -.62 or abs(v.co.x) > 1.], context='VERTS'); b.to_mesh(a.data); b.free()
        if a and a.name == q + '-pele':  # por trás, o fio sozinho deixa ver o couro: uma base de cabelo rente, da nuca ao alto
            P = np.array([v.co[:] for v in a.data.vertices]); fs = [tuple(f.vertices) for f in a.data.polygons]; nn = fardas.normais(P, fs); x, y, z = P.T; tem = ((z < -.62) & (y > -.42 - .10 * np.abs(x))) | ((y > .62) & (z < .15)); fs = [f for f in fs if tem[list(f)].all()]; u = sorted({i for f in fs for i in f}); de = {i: k for k, i in enumerate(u)}; b = fardas.objeto(nome + '-base', P[u] + nn[u] * .035, [tuple(de[i] for i in f) for f in fs]); b.data.materials.append(cz.mat('base-cabelo', (.013, .010, .008) if q == 'karl' else (.020, .013, .009), .7)); b.data.polygons.foreach_set('use_smooth', [True] * len(fs)); b.parent = es['head']; b.matrix_parent_inverse = Matrix.Identity(4); print('nuca', len(fs), P.min(0).round(2), P.max(0).round(2))
        if a and a.name.startswith('tunica'):  # da túnica de perto fica só o ombro, que fecha a gola
            import bmesh
            b = bmesh.new(); b.from_mesh(a.data); bmesh.ops.delete(b, geom=[v for v in b.verts if abs(v.co.x) > 1.12 or v.co.y < -1.75], context='VERTS'); b.to_mesh(a.data); b.free(); o.data.materials[0] = a.data.materials[0]
        if a and 'cabelo' in a.name and 'radius' in getattr(a.data, 'attributes', {}):  # de longe o fio fino some e a cabeça parece raspada
            v = np.empty(len(a.data.attributes['radius'].data), np.float32); a.data.attributes['radius'].data.foreach_get('value', v); a.data.attributes['radius'].data.foreach_set('value', v * 2.6)
        if a and not a.name.startswith((q + '-dentes', q + '-lingua')):
            bpy.context.scene.collection.objects.link(a); a.parent = es['spine_03' if a.name.startswith(('gola', 'tunica')) else 'head']; a.matrix_parent_inverse = Matrix.Identity(4)
    A = np.eye(4); A[:2, :2] = d['R']; A[:3, 3] = (*d['onde'], CHAO); B = np.array([[1, 0, 0, -d['c0'][0]], [0, 0, -1, d['c0'][2]], [0, 1, 0, 0], [0, 0, 0, 1.]]); ini = k.get('comeca', 0); velho = None
    for i, m in enumerate(d['M']):
        for osso, e in es.items():
            H = np.eye(4); H[:3, :3], H[:3, 3] = m[osso]; l, r, _ = Matrix(A @ B @ H).decompose(); e.location = l; e.rotation_quaternion = r if i == 0 or r.dot(e.rotation_quaternion) >= 0 else -r; e.keyframe_insert('location', frame=i + ini); e.keyframe_insert('rotation_quaternion', frame=i + ini)
    return o, d


_M = {}


def materiais():
    if 'pano' not in _M or _M['pano'].name not in bpy.data.materials:
        _M.clear(); _M.update(pano=pano('farda-f', (.105, .098, .064)), pele=cz.mat('pele-f', (.30, .19, .135), .55), couro=cz.mat('couro-f', (.035, .023, .015), .5), capa=cz.mat('capacete-f', (.040, .042, .029), .85), lona=cz.mat('lona-f', (.15, .135, .09), .9), ferro=cz.mat('ferro-f', (.03, .031, .033), .4, .6), mad=cz.mat('cunhete-f', (.16, .115, .068), .8), calca=pano('calca-f', (.118, .106, .070)))
    return list(_M.values())


# os desempenhos da tropa: (corpo, trecho, carga, ritmo). Caixa pesada se leva andando; correndo, só fuzil ou nada
CORPOS = {'a': dict(quem='karl'), 'b': dict(quem='henderson', mochila=False), 'c': dict(quem='alarcon')}
DOIS = {'karl': dict(quem='karl', capacete=False, mochila=False, cabeca=False, larga=.17), 'alarcon': dict(quem='alarcon', capacete=False, mochila=False, cabeca=False, larga=.17)}
ACOES = {
    'caixa1': ('b', 'CMU_008_02', 'caixa', {}), 'caixa2': ('a', 'CMU_016_21', 'caixa', {}), 'latas1': ('c', 'CMU_008_09', 'latas', {}), 'latas2': ('b', 'CMU_007_01', 'latas', {}), 'trilha1': ('a', 'CMU_008_08', 'trilha', {}), 'trilha2': ('c', 'CMU_035_22', 'trilha', {}),
    'porte1': ('b', 'CMU_035_23', 'porte', {}), 'costas1': ('a', 'CMU_035_26', 'costas', {}), 'costas2': ('b', 'CMU_007_09', 'costas', {}), 'pega': ('a', 'CMU_014_20', None, dict(ini=15., fim=21.4, dura=130, reto=False)), 'espera': ('b', 'CMU_040_10', 'costas', dict(ini=6., fim=14.2, dura=196, reto=False)), 'karl': ('karl', 'CMU_035_01', None, {}), 'alarcon': ('alarcon', 'CMU_035_29', None, {})}


def corpo_de(q, _g={}):
    if q not in _g:
        _g[q] = Corpo(**(CORPOS.get(q) or DOIS[q]))
    return _g[q]


def poe(nome, q, **k):
    """`ator` pelo nome do desempenho."""
    b, clipe, leva, kw = ACOES[q]; return (homem if b in DOIS else ator)(*((b,) if b in DOIS else ()), corpo_de(b), nome, clipe, **{'leva': leva, **kw, **k})


if __name__ == '__main__' and sys.argv[1] == 'veste':
    import time
    VESTINDO = True
    for q in sys.argv[2].split(',') if len(sys.argv) > 2 else ACOES:
        t = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); b, clipe, leva, kw = ACOES[q]; P, *_ = acao(corpo_de(b), clipe, leva, **kw); print(q, P.shape, round(time.time() - t), 's', flush=True)
