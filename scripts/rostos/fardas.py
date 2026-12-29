"""Farda das pessoas da abertura: o pano é simulado no Blender sobre o próprio corpo (as dobras caem sozinhas) e as peças assentam nele.
Nenhum símbolo, nenhuma insígnia real: só a cor da nação, discreta, em abas de gola e passadeiras.
Uso: ANNY=<anny/data> python scripts/rostos/fardas.py vidal|moreno|lin"""
import gzip, json, os, struct, sys
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from malha import *
from pessoas import PESSOAS

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
un = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)
# pano, trama (0 liso, 1 lã, 2 tricô, 3 lona, 4 aço pintado, 5 couro), aspereza, metal
MAT = {'la': (1, .92, 0), 'trico': (2, .95, 0), 'lona': (3, .88, 0), 'aco': (4, .55, .35), 'couro': (5, .5, 0), 'latao': (0, .38, .9), 'preto': (0, .45, .1), 'nacao': (1, .85, 0)}
COR = dict(vidal=dict(la=(.085, .083, .070), couro=(.05, .025, .013), latao=(.42, .30, .13), camisa=(.40, .37, .29)),
           lin=dict(la=(.155, .130, .082), trico=(.115, .105, .080), couro=(.045, .024, .014), preto=(.02, .02, .021), latao=(.35, .26, .13)),
           moreno=dict(la=(.105, .098, .062), lona=(.20, .165, .105), trico=(.10, .085, .062), aco=(.066, .072, .047), couro=(.06, .032, .017), latao=(.2, .16, .09)))


V, VT, F = base()


class Peca:
    def __init__(self, nome, V, F, mat, cor, grupo='corpo', liso=True):
        self.nome, self.V, self.F, self.mat, self.cor, self.grupo = nome, np.asarray(V, float), F, mat, cor, grupo


def corpo(P):
    X = V + macro(P['idade'], P['origem'], P['musculo'], P['peso'])
    for k, w in P['formas'].items():
        X = X + w * alvo(k)
    c = X[[i for g in ('helper-l-eye', 'helper-r-eye') for f in F[g] for i, _ in f]].mean(0); X = X - c
    # braços ao longo do corpo
    x = np.abs(X[:, 0]); w = ss(1.35, 2.5, x) * ss(-7, -5.5, X[:, 1] + 0 * x); a = np.radians(33) * w; s = np.sign(X[:, 0]); px, py = x - 1.75, X[:, 1] + 2.2
    X[:, 0] = s * (1.75 + px * np.cos(a) + py * np.sin(a)); X[:, 1] = -2.2 - px * np.sin(a) + py * np.cos(a)
    return X


def objeto(nome, V, F):
    m = bpy.data.meshes.new(nome); m.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in f) for f in F]); m.update(); o = bpy.data.objects.new(nome, m); bpy.context.scene.collection.objects.link(o); return o


def leitura(o):
    d = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = d.to_mesh(); V = np.array([v.co[:] for v in m.vertices]); F = [tuple(p.vertices) for p in m.polygons]; d.to_mesh_clear(); return V, F


def recorte(X, faces):
    ids = sorted({i for f in faces for i in f}); de = {i: k for k, i in enumerate(ids)}; return X[ids], [tuple(de[i] for i in f) for f in faces], ids


def normais(V, F):
    n = np.zeros_like(V)
    for f in F:
        for i in range(1, len(f) - 1):
            t = np.cross(V[f[i]] - V[f[0]], V[f[i + 1]] - V[f[0]]); n[list(f)] += t
    return un(n)


def simular(X, folga, sobra, peso, topo, baixo=-5.6, quadros=34):
    """Costura a túnica em volta do corpo e deixa cair."""
    fs = [tuple(i for i, _ in f) for f in F['body']]; tronco = [f for f in fs if all(baixo < X[i, 1] < topo + .02 for i in f) and all(abs(X[i, 0]) < 3.6 for i in f)]
    col = [f for f in fs if all(baixo - 1 < X[i, 1] < -.6 for i in f) and all(abs(X[i, 0]) < 4.4 for i in f)]
    Vc, Fc, _ = recorte(X, col); co = objeto('corpo', Vc, Fc); co.modifiers.new('c', 'COLLISION'); co.collision.thickness_outer = .03; co.collision.cloth_friction = 12
    Vt, Ft, _ = recorte(X, tronco); n = normais(Vt, Ft); o = objeto('tunica', Vt + n * folga, Ft)
    md = o.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = 1; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='s')
    Vs = np.array([v.co[:] for v in o.data.vertices]); g = o.vertex_groups.new(name='preso')
    for i, v in enumerate(Vs):
        k = float(ss(topo - .5, topo - .16, v[1]) * (abs(v[0]) < 1.6)) + float(v[1] < baixo + .25)
        if k > 0:
            g.add([i], min(1, k), 'REPLACE')
    c = o.modifiers.new('p', 'CLOTH'); q = c.settings; q.quality = 7; q.mass = .35; q.tension_stiffness = q.compression_stiffness = 18; q.shear_stiffness = 6; q.bending_stiffness = peso; q.air_damping = 2; q.vertex_group_mass = 'preso'; q.shrink_min = -sobra
    c.collision_settings.distance_min = .03; c.collision_settings.use_self_collision = False; c.collision_settings.collision_quality = 3
    sc = bpy.context.scene; sc.gravity = (0, -60, 0); c.point_cache.frame_end = quadros
    for k in range(1, quadros + 1):
        sc.frame_set(k)
    m = o.modifiers.new('l', 'SMOOTH'); m.factor = .5; m.iterations = 2
    return leitura(o)


class Chao:
    """Uma superfície em que as peças assentam."""

    def __init__(self, V, F):
        self.t = BVHTree.FromPolygons([Vector(v) for v in V], F)

    def raio(self, o, d):
        h = self.t.ray_cast(Vector(o), Vector(d)); return None if h[0] is None else (np.array(h[0]), np.array(h[1]))

    def perto(self, p):
        h = self.t.find_nearest(Vector(p)); return np.array(h[0]), np.array(h[1])


def grade(P, esp, fecha=(False, False)):
    """Chapa com espessura e borda arredondada a partir de uma grade de pontos (n×m×3) e da normal de cada um."""
    p, nn = P; n, m = p.shape[:2]; u = np.linspace(0, 1, n)[:, None]; v = np.linspace(0, 1, m)[None]
    b = np.minimum(1, np.minimum(np.minimum(u, 1 - u) * (n - 1) if not fecha[0] else 9, np.minimum(v, 1 - v) * (m - 1) if not fecha[1] else 9)); b = np.sqrt(1 - (1 - np.clip(b, 0, 1)) ** 2)
    cima = p + nn * (esp * (.25 + .75 * b))[..., None]; baixo = p - nn * esp * .4; Vv = np.concatenate([cima.reshape(-1, 3), baixo.reshape(-1, 3)]); id = lambda i, j, k: k * n * m + (i % n) * m + j % m; Ff = []
    for i in range(n - (0 if fecha[0] else 1)):
        for j in range(m - (0 if fecha[1] else 1)):
            Ff.append((id(i, j, 0), id(i + 1, j, 0), id(i + 1, j + 1, 0), id(i, j + 1, 0)))
    for i in range(n - (0 if fecha[0] else 1)):
        for j in ([] if fecha[1] else [0, m - 1]):
            q = (id(i, j, 0), id(i, j, 1), id(i + 1, j, 1), id(i + 1, j, 0)); Ff.append(q if j == 0 else q[::-1])
    for j in range(m - (0 if fecha[1] else 1)):
        for i in ([] if fecha[0] else [0, n - 1]):
            q = (id(i, j, 0), id(i, j + 1, 0), id(i, j + 1, 1), id(i, j, 1)); Ff.append(q if i == 0 else q[::-1])
    return Vv, Ff


def orienta(p, nn, Ff_ref=None):
    return p, nn


def remendo(chao, xy, n, m, alt, esp, d=(0, 0, -1), o=4.):
    """Peça costurada: `xy(u, v)` dá o ponto no plano visto pela direção `d`; ela segue as dobras."""
    p = np.zeros((n, m, 3)); nn = np.zeros((n, m, 3)); d = np.array(d, float)
    for i in range(n):
        for j in range(m):
            q = np.array(xy(i / (n - 1), j / (m - 1)), float); h = chao.raio(q - d * o, d)
            if h is None:
                h = chao.perto(q)
            p[i, j], nn[i, j] = h
    # tira o tremido da malha de baixo
    for _ in range(2):
        for a in (p, nn):
            a[1:-1] = (a[:-2] + 2 * a[1:-1] + a[2:]) / 4; a[:, 1:-1] = (a[:, :-2] + 2 * a[:, 1:-1] + a[:, 2:]) / 4
    nn = un(nn); t = np.cross(p[1, 0] - p[0, 0], p[0, 1] - p[0, 0])
    if t @ nn[0, 0] < 0:
        p, nn = p[::-1], nn[::-1]
    return grade((p + nn * alt, nn), esp)


class Pescoco:
    """Raio do pescoço em cada direção (θ = 0 na frente) e altura."""

    def __init__(self, X):
        fs = [tuple(i for i, _ in f) for f in F['body'] if max(X[i, 1] for i, _ in f) < -.55]; self.c = Chao(X, fs)

    def ponto(self, th, y):
        o = np.array([0, y, -.72 - .12 * (y + 1.4)]); d = np.array([np.sin(th), 0, np.cos(th)]); h = self.c.raio(o, d); r = 1.1 if h is None else np.linalg.norm(h[0] - o); return o, d, min(r, 1.25)


def gola(pe, base, perfil, frente, n=72, esp=.035):
    """Gola: `perfil(θ)` → lista de (altura sobre a base, afastamento). `frente`: meia abertura em radianos."""
    ths = np.linspace(frente, 2 * np.pi - frente, n); p = []
    for th in ths:
        o, d, r = pe.ponto(th, base(th)); linha = []
        for h, a in perfil(min(th, 2 * np.pi - th)):
            linha.append([*(o + d * (r + a))[[0]], base(th) + h, (o + d * (r + a))[2]])
        p.append(linha)
    p = np.array(p); du = np.gradient(p, axis=0); dv = np.gradient(p, axis=1); nn = un(np.cross(dv, du)); m = p.shape[1]
    fora = un(p - np.array([0, 0, -.75])[None, None] * [1, 0, 1] - p * [0, 1, 0])
    if (nn[:, -1] * fora[:, -1]).sum() < 0:
        nn = -nn; return grade((p[::-1], nn[::-1]), esp)
    return grade((p, nn), esp)


def torno(perfil, ox, oy, oz, sx=1., sz=1., n=48):
    """Sólido de revolução em volta de y; perfil: (raio, altura)."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); Vv = [[ox + r * np.cos(t) * sx, oy + h, oz + r * np.sin(t) * sz] for r, h in perfil for t in a]; k = len(perfil)
    return np.array(Vv), [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(k - 1) for j in range(n)]


def alisa(V, F, niveis=1):
    o = objeto('x', V, F); m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = niveis; r = leitura(o); bpy.data.objects.remove(o); return r


def tubo(pts, r, n=8):
    pts = np.array(pts, float); t = un(np.gradient(pts, axis=0)); u = un(np.cross(t, [0.01, .2, 1.])); w = np.cross(t, u); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    r = np.broadcast_to(r, len(pts)); Vv = np.concatenate([p + (np.cos(a)[:, None] * uu + np.sin(a)[:, None] * ww) * rr for p, uu, ww, rr in zip(pts, u, w, r)]); return Vv, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(pts) - 1) for j in range(n)]


def curva(pts, n=26):
    from scipy.interpolate import CubicSpline
    return [tuple(p) for p in CubicSpline(np.linspace(0, 1, len(pts)), np.array(pts, float))(np.linspace(0, 1, n))]


def botao(chao, x, y, r=.075):
    h = chao.raio((x, y, 4), (0, 0, -1)); V0, F0 = torno([(.001, .045), (r * .55, .043), (r * .85, .03), (r, .008), (r, -.03)], 0, 0, 0, n=18); n = h[1]; a = un(np.cross([0, 1, 0], n)); b = np.cross(n, a); return h[0] + n * .055 + V0[:, [0]] * a + V0[:, [1]] * n - V0[:, [2]] * b, [f[::-1] for f in F0]


def vestir(quem):
    P = PESSOAS[quem]; X = corpo(P); pe = Pescoco(X); C = COR[quem]; L = []; add = lambda nome, vf, mat, cor=None, grupo='corpo': L.append(Peca(nome, vf[0], vf[1], mat, cor or C[mat], grupo))
    topo = {'vidal': -1.32, 'lin': -1.38, 'moreno': -1.4}[quem]
    Vt, Ft = simular(X, .10, .05 if quem == 'vidal' else .075, 2.2 if quem == 'vidal' else .9, topo); add('tunica', (Vt, Ft), 'la'); ch = Chao(Vt, Ft)
    base = lambda th: topo + .02 - .26 * np.exp(-((min(th, 2 * np.pi - th)) / .75) ** 2) + .1 * (1 - np.cos(th)) / 2
    # abotoamento, passadeiras, bolsos
    add('vista', remendo(ch, lambda u, v: (.0 + .19 * (1 - 2 * v) * 1. + .02 * np.sin(u * 7), topo - .33 - u * 3.6, 0), 40, 7, .02, .03), 'la')
    for i in range(5):
        add('botao', botao(ch, .03, topo - .62 - i * .62), 'latao' if quem != 'moreno' else 'couro')
    for s in (1, -1):
        add('passadeira', remendo(ch, lambda u, v: (s * (.95 + 1.0 * u), 0, -1.0 + (.17 - .03 * u) * (1 - 2 * v)), 16, 6, .035, .035, (0, -1, 0), 3), 'la')
        add('faixa', remendo(ch, lambda u, v: (s * (1.72 + .1 * u), 0, -1.0 + .155 * (1 - 2 * v)), 4, 6, .07, .02, (0, -1, 0), 3), 'nacao', (1, 1, 1))
        add('bolso', remendo(ch, lambda u, v: (s * (.62 + .82 * u), -3.0 - .34 * v - .1 * v * (1 - abs(2 * u - 1)) + .03 * s, 0), 14, 8, .03, .035), 'la')
        add('botao', botao(ch, s * 1.03, -3.32, .06), 'latao' if quem != 'moreno' else 'couro')
    if quem == 'vidal':
        # gola fechada: em pé por dentro, aba caída por fora, com bico
        def perfil(t):
            b = .17 * np.exp(-(t / .42) ** 2); return [(-.05, .05), (.1, .05), (.25, .055), (.33, .075), (.35, .115), (.31, .16), (.2, .2), (.06, .235 + .3 * b), (-.09 - b, .26 + .6 * b)]
        add('gola', alisa(*gola(pe, base, perfil, .07)), 'la'); add('colarinho', alisa(*gola(pe, base, lambda t: [(.1, .025), (.3, .025), (.385, .03), (.4, .045), (.36, .055)], .03, esp=.012)), 'la', C['camisa'])
        gg = Chao(L[-2].V, L[-2].F)
        for s in (1, -1):
            add('aba', remendo(gg, lambda u, v: (s * (.17 + .24 * u), topo - .02 - .075 * u - .2 * v, 0), 8, 6, .012, .014), 'nacao', (1, 1, 1))
    if quem == 'lin':
        def rolo(t):
            return [(-.12, .1), (.02, .06), (.16, .045), (.29, .05), (.36, .09), (.35, .15), (.25, .185), (.1, .19), (-.04, .17), (-.1, .12)]
        add('trico', alisa(*gola(pe, lambda th: base(th) + .02, rolo, .0001, esp=.02)), 'trico')
        def perfil(t):
            b = .2 * np.exp(-((t - .55) / .4) ** 2); return [(-.12, .17), (0, .2), (.1, .235), (.13, .28), (.1, .33), (0, .37), (-.14, .41 + .3 * b), (-.3 - b, .44 + .9 * b)]
        add('gola', alisa(*gola(pe, base, perfil, .5)), 'la')
        # fone de campanha: arco de couro, conchas e fio; a almofada aperta a orelha, sem folga
        cr = Chao(X, [tuple(i for i, _ in f) for f in F['body'] if min(X[i, 1] for i, _ in f) > -1.2]); arco = []
        for a in np.linspace(-1.42, 1.42, 40):
            d = np.array([np.sin(a), np.cos(a), .02]); h = cr.raio(np.array([0, .05, -.55]) + d * 3, -d); arco.append(h[0] + d * .085)
        arco = np.array(arco); w = np.array([0, 0, 1.]); nn = un(np.gradient(arco, axis=0)); up = un(np.cross(w, nn)); up *= np.sign((up * (arco - [0, 0, -.55])).sum(1, keepdims=True)); p = np.stack([arco + w * k for k in np.linspace(-.13, .13, 5)], 1); q = np.repeat(up[:, None], 5, 1)
        add('arco', grade((p[::-1], q[::-1]), .045), 'couro', None, 'cabeca')
        for s in (1, -1):
            e = cr.raio((s * 3, -.12, -.52), (-s, 0, 0))[0]; x0 = .83
            def deita(vf, s=s):
                v, f = vf; return np.stack([s * (x0 + v[:, 1]), -.14 + v[:, 2] * 1.12, -.5 + v[:, 0]], 1), ([g[::-1] for g in f] if s > 0 else f)
            add('almofada', deita(alisa(*torno([(.12, -.02), (.25, -.05), (.34, -.02), (.36, .06), (.3, .13), (.2, .14)], 0, 0, 0, n=24))), 'couro', None, 'cabeca')
            add('concha', deita(alisa(*torno([(.31, .1), (.33, .13), (.32, .22), (.27, .26), (.12, .27), (.1, .3), (.05, .31), (.001, .31)], 0, 0, 0, n=24))), 'preto', None, 'cabeca')
            add('haste', tubo([(s * (x0 + .2), -.02, -.5), (s * (x0 + .2), .2, -.5), (s * (x0 + .12), .4, -.52), tuple(arco[-3 if s > 0 else 2])], .022), 'latao', None, 'cabeca')
        add('fio', tubo(curva([(x0 + .2, -.44, -.5), (x0 + .22, -.7, -.42), (x0 + .1, -.98, -.2), (.96, -1.2, .06), (.86, -1.42, .3)]), .018), 'preto', None, 'cabeca')
        add('fio', remendo(ch, lambda u, v: (.86 - .3 * u - .1 * np.sin(u * 3) + .02 * (1 - 2 * v), -1.4 - 3 * u, 0), 40, 3, .03, .035), 'preto')
    if quem == 'moreno':
        # cachecol de tricô em duas voltas, gola levantada
        for k, (h, a, r) in enumerate([(.02, .15, .15), (.2, .1, .125)]):
            def volta(t, h=h, a=a, r=r, k=k):
                m = r * (1 + .12 * np.sin(5 * t + k * 2)); return [(h + m * np.cos(q) * 1.05 + .03 * np.sin(3 * t + k), a + m * np.sin(q) + .02 * np.sin(4 * t + 2 * k)) for q in np.linspace(np.pi * 1.05, -np.pi * .35, 11)]
            add('cachecol', alisa(*gola(pe, lambda th: base(th) + .02, volta, .0001, n=60, esp=.015)), 'trico')
        def perfil(t):
            return [(-.1, .24), (.06, .28), (.2, .31 + .06 * ss(1.4, .5, t)), (.32 - .12 * ss(1.3, .5, t), .33 + .14 * ss(1.4, .5, t)), (.36 - .2 * ss(1.3, .5, t), .37 + .2 * ss(1.4, .5, t))]
        add('gola', alisa(*gola(pe, base, perfil, .62)), 'la')
        # correias e alça
        for s in (1, -1):
            add('correia', remendo(ch, lambda u, v: (s * (1.02 - .1 * u) + .13 * (1 - 2 * v), topo - .75 - 2.9 * u, 0), 30, 6, .045, .03), 'lona')
            add('correia', remendo(ch, lambda u, v: (s * 1.02 + .13 * (1 - 2 * v), 0, -.35 - 1.2 * u), 16, 6, .045, .03, (0, -1, 0), 3), 'lona')
        # capacete de aço, sem marca nenhuma
        t = np.linspace(0, 1, 13)[1:]; dome = [(.001, .93)] + [(1.02 * np.sin(q * np.pi / 2) ** .92, .93 * np.cos(q * np.pi / 2) ** .9) for q in t[:-1]]
        per = dome + [(1.035, -.02), (1.06, -.11), (1.1, -.17), (1.15, -.215), (1.165, -.22), (1.165, -.24), (1.14, -.235), (1.09, -.21), (1.0, -.08), (.96, .1), (.7, .6), (.001, .8)]
        topo_c = X[X[:, 1] > .3][:, 1].max(); lx = np.abs(X[(X[:, 1] > .35)][:, 0]).max(); zc = X[X[:, 1] > .4][:, 2]
        v, f = alisa(*torno(per, 0, 0, 0, 1, 1, 40)); zz = (zc.max() - zc.min()) / 2 + .16; v = v * [(lx + .13) / 1.02, 1.0, zz / 1.02]; fr = v[:, 2] / zz
        v[:, 1] += np.where(v[:, 1] < .1, .07 * np.clip(fr, -1, 1.3) - .09 * np.clip(-fr, 0, 1.3), 0); a = -.10; v = v @ np.array([[1, 0, 0], [0, np.cos(a), np.sin(a)], [0, -np.sin(a), np.cos(a)]]); v += [.0, topo_c - .75, (zc.max() + zc.min()) / 2]
        # amassados
        for c, r, k in (((.5, .75, .5), .35, .05), ((-.8, .5, -.1), .3, .035)):
            d = np.linalg.norm(v - (np.array(c) + [0, topo_c - .85, -.3]), axis=1); v -= un(v - [0, 0, -.5]) * (k * np.exp(-(d / r) ** 2))[:, None]
        add('capacete', (v, [g[::-1] for g in f]), 'aco', None, 'cabeca'); hc = Chao(v, f)
        cinta = []
        for a in np.linspace(-1.3, 1.3, 40):
            y = topo_c - .8 - .02 + .09 * np.cos(a * 1.1); d = np.array([np.sin(a), 0, np.cos(a)]); h = hc.raio(np.array([0, y, -.55]) + d * 4, -d); cinta.append(h[0] + d * .02)
        cinta = np.array(cinta); fora = un(cinta - np.array([0, 0, -.55]) - cinta * [0, 1, 0]); p = np.stack([cinta + [0, k, 0] for k in np.linspace(-.045, .045, 4)], 1); add('cinta', grade((p, np.repeat(fora[:, None], 4, 1)), .02), 'couro', None, 'cabeca')
    return X, L


def orientar(L):
    """Toda face para fora da peça (normal contra o centro do volume mais perto): usa o próprio Blender."""
    import bmesh
    for p in L:
        if p.nome == 'tunica':
            continue
        o = objeto('n', p.V, p.F); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); p.F = [tuple(q.vertices) for q in o.data.polygons]; bpy.data.objects.remove(o)


def gravar(quem, X, L, baixo=-4.6):
    cab = X[:, 1] > -1.4; pele_f = [tuple(i for i, _ in f) for f in F['body'] if min(X[i, 1] for i, _ in f) > -2.2]
    tudo, faces, k = [X], list(pele_f), len(X)
    for p in L:
        tudo.append(p.V); faces += [tuple(i + k for i in f) for f in p.F]; k += len(p.V)
    arv = BVHTree.FromPolygons([Vector(v) for v in np.concatenate(tudo)], faces); rng = np.random.default_rng(2); D = un(rng.normal(size=(40, 3))); grupos = {}
    for p in L:
        v, n = p.V, normais(p.V, p.F); f = [t for q in p.F if min(v[i, 1] for i in q) > baixo for t in ([q] if len(q) == 3 else [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if len(q) == 4 else [])]
        us = sorted({i for t in f for i in t}); de = {i: j for j, i in enumerate(us)}; v, n = v[us], n[us]; ao = []
        for a, m in zip(v, n):
            w = D @ m; dd = np.where(w[:, None] < 0, D - 2 * w[:, None] * m, D); w = np.abs(w); s = 0
            for d, q in zip(dd, w):
                h = arv.ray_cast(Vector(a + m * .02), Vector(d), 1.6); s += q * (1 if h[0] is None else min(1, h[3] / 1.0) ** .7)
            ao.append(s / w.sum())
        t, asp, met = MAT[p.mat]; g = grupos.setdefault(p.grupo, dict(pos=[], nor=[], cor=[], sup=[], tri=[], n=0)); g['tri'].append(np.array([[de[i] for i in q] for q in f]) + g['n']); g['n'] += len(v)
        g['pos'].append(v); g['nor'].append(n); g['cor'].append(np.c_[np.tile(p.cor, (len(v), 1)) ** (1 / 2.2), np.array(ao)]); g['sup'].append(np.tile([t / 8, asp, met, 1. if p.mat == 'nacao' else 0], (len(v), 1)))
    cab, b = [], b''
    for nome, g in grupos.items():
        c = lambda q: np.concatenate(g[q]); tri = c('tri'); assert g['n'] < 65536; cab.append([nome, g['n'], len(tri)])
        b += np.round(c('pos') * 6000).clip(-32767, 32767).astype('<i2').tobytes() + tri.astype('<u2').tobytes() + np.round(c('nor') * 127).astype('i1').tobytes() + b'\0' * (g['n'] % 2) + np.round(c('cor').clip(0, 1) * 255).astype('u1').tobytes() + np.round(c('sup').clip(0, 1) * 255).astype('u1').tobytes()
    j = json.dumps(cab, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); raw = struct.pack('<I', len(j)) + j + b; open(f'public/rostos/{quem}-farda.bin', 'wb').write(gzip.compress(raw, 9, mtime=0)); print(quem, cab, len(raw) // 1024, 'KB', len(gzip.compress(raw)) // 1024, 'KB gz')


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for quem in sys.argv[1].split(','):
        X, L = vestir(quem); orientar(L); gravar(quem, X, L)
