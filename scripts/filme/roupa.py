"""Roupa do filme: pano simulado sobre o corpo (scripts/rostos/fardas.py) com material de Cycles. Ninguém entra em cena sem ela: `vestida` devolve
também a altura da gola, e `pessoa(..., gola=)` nem chega a montar a pele de baixo."""
import bpy
import numpy as np
import fardas
from fardas import Chao, Pescoco, alisa, botao, curva, gola, remendo, simular, tubo, ss, un

GOLA = -1.40


def pano(nome, cor, trama='algodao', risca=None, fina=1.):
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new
    def no(tipo, **k):
        n = t.nodes.new('ShaderNode' + tipo)
        for a, v in k.items():
            setattr(n, a[1:], v) if a[0] == '_' else setattr(n.inputs[a.replace('_', ' ')], 'default_value', v)
        return n
    g = no('TexCoord'); sp = no('SeparateXYZ'); L(g.outputs['Object'], sp.inputs[0])
    # lavada muitas vezes: a cor não é a mesma em lugar nenhum
    r = no('TexNoise', Scale=1.6 * fina, Detail=8., Roughness=.62); L(g.outputs['Object'], r.inputs['Vector']); mr = no('MapRange'); L(r.outputs['Fac'], mr.inputs['Value']); mr.inputs['From Min'].default_value = .3; mr.inputs['From Max'].default_value = .7; mr.inputs['To Min'].default_value = .74; mr.inputs['To Max'].default_value = 1.16
    base = no('RGB'); base.outputs[0].default_value = (*cor, 1); saida = base.outputs[0]
    if risca:
        w = no('Math', _operation='MULTIPLY'); L(sp.outputs[0], w.inputs[0]); w.inputs[1].default_value = 2 * np.pi / .085; s = no('Math', _operation='SINE'); L(w.outputs[0], s.inputs[0]); q = no('MapRange'); L(s.outputs[0], q.inputs['Value']); q.inputs['From Min'].default_value = .72; q.inputs['From Max'].default_value = .86
        mx = no('Mix', _data_type='RGBA'); L(q.outputs[0], mx.inputs[0]); L(saida, mx.inputs[6]); mx.inputs[7].default_value = (*risca, 1); saida = mx.outputs[2]
    v = no('VectorMath', _operation='SCALE'); L(saida, v.inputs[0]); L(mr.outputs[0], v.inputs['Scale']); L(v.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .92; b.inputs['Specular IOR Level'].default_value = .18; b.inputs['Sheen Weight'].default_value = .35 if trama == 'trico' else .12; b.inputs['Sheen Roughness'].default_value = .45
    if trama == 'trico':
        # ponto meia: colunas em V, com o fio irregular
        def onda(k, x):
            n = no('Math', _operation='MULTIPLY'); L(x, n.inputs[0]); n.inputs[1].default_value = k; return n.outputs[0]
        c = no('Math', _operation='PINGPONG'); L(sp.outputs[0], c.inputs[0]); c.inputs[1].default_value = .017; d = no('Math', _operation='MULTIPLY_ADD'); L(c.outputs[0], d.inputs[0]); d.inputs[1].default_value = 1.1; L(sp.outputs[1], d.inputs[2]); s = no('Math', _operation='SINE'); L(onda(2 * np.pi / .024, d.outputs[0]), s.inputs[0])
        f = no('Math', _operation='SINE'); L(onda(np.pi / .017, sp.outputs[0]), f.inputs[0]); a = no('Math', _operation='ABSOLUTE'); L(f.outputs[0], a.inputs[0]); h = no('Math', _operation='MULTIPLY_ADD'); L(s.outputs[0], h.inputs[0]); h.inputs[1].default_value = .5; L(a.outputs[0], h.inputs[2]); z = no('TexNoise', Scale=26., Detail=5.); L(g.outputs['Object'], z.inputs['Vector']); e = no('Math', _operation='ADD'); L(h.outputs[0], e.inputs[0]); L(z.outputs['Fac'], e.inputs[1]); alt, dist = e.outputs[0], .0075
    else:
        z = no('TexNoise', Scale=60., Detail=3.); L(g.outputs['Object'], z.inputs['Vector']); alt, dist = z.outputs['Fac'], .003
        am = no('TexNoise', Scale=4.5, Detail=4., Distortion=1.1); L(g.outputs['Object'], am.inputs['Vector']); bm = no('Bump', Strength=.5, Distance=.05); L(am.outputs['Fac'], bm.inputs['Height'])
    bu = no('Bump', Strength=.8, Distance=dist); L(alt, bu.inputs['Height'])
    if trama != 'trico':
        L(bm.outputs[0], bu.inputs['Normal'])
    L(bu.outputs[0], b.inputs['Normal']); return m


def peca(nome, vf, mat, pai, subd=1, esp=0.):
    o = fardas.objeto(nome, vf[0], vf[1]); me = o.data; me.materials.append(mat); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    import bmesh
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free()
    if esp:
        s = o.modifiers.new('e', 'SOLIDIFY'); s.thickness = esp; s.offset = 1
    if subd:
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = 0; s.render_levels = subd
    o.parent = pai; return o


def folgado(X):
    """Corpo de prova sem detalhe: pano grosso cai do ombro, não desenha o que está embaixo."""
    fs = np.array([[i for i, _ in f] for f in fardas.F['body']]); X = X.copy(); w = ss(-1.9, -2.7, X[:, 1])[:, None] * .6; e = np.concatenate([fs[:, [0, 1]], fs[:, [1, 2]], fs[:, [2, 3]], fs[:, [3, 0]]]); n = len(X); g = np.maximum(1, np.bincount(e.ravel(), minlength=n))[:, None]
    # a frente do tronco vira uma superfície só, por fora do que havia
    for _ in range(60):
        s = np.zeros_like(X); np.add.at(s, e[:, 0], X[e[:, 1]]); np.add.at(s, e[:, 1], X[e[:, 0]]); X = X * (1 - w) + s / g * w
    return X


def solta(X, *a, **k):
    """`simular` deixa o corpo de prova na cena: some com ele."""
    antes = set(bpy.data.objects); r = simular(X, *a, **k)
    for o in set(bpy.data.objects) - antes:
        bpy.data.objects.remove(o)
    bpy.context.scene.frame_set(1); return r


def vestida(X, pai, blusa=(.36, .40, .42), risca=(.17, .20, .24), la=(.20, .115, .085)):
    """Blusa de algodão riscado abotoada até em cima e cardigã de tricô por cima."""
    pe = Pescoco(X); topo = GOLA; Vb, Fb = solta(folgado(X), .15, .05, 1.2, topo); ma, mk = pano('algodao', blusa, 'algodao', risca), pano('trico', la, 'trico'); cb = Chao(Vb, Fb)
    peca('blusa', (Vb, Fb), ma, pai)
    base = lambda th: topo + .02 - .22 * np.exp(-((min(th, 2 * np.pi - th)) / .75) ** 2) + .1 * (1 - np.cos(th)) / 2
    def perfil(t):
        b = .22 * np.exp(-((t - .12) / .42) ** 2); return [(-.06, .035), (.06, .035), (.18, .04), (.25, .06), (.26, .1), (.21, .145), (.08, .19 + .2 * b), (-.08 - .7 * b, .22 + .55 * b)]
    peca('gola', alisa(*gola(pe, base, perfil, .10, esp=.014)), ma, pai)
    peca('vista', remendo(cb, lambda u, v: (.0 + .13 * (1 - 2 * v), topo - .26 - u * 3.4, 0), 40, 7, .012, .014), ma, pai)
    ms = bpy.data.materials.new('madreperola'); ms.use_nodes = True; q = ms.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value = (.55, .50, .42, 1); q.inputs['Roughness'].default_value = .3; q.inputs['Coat Weight'].default_value = .4
    for i in range(5):
        peca('botao', botao(cb, .0, topo - .42 - i * .62, .05), ms, pai)
    # cardigã aberto: a mesma simulação com mais folga, cortada em V na frente
    Vc, Fc = solta(folgado(X), .27, .05, 2.4, topo - .04); abre = lambda y: .30 + .16 * ss(topo - 2.6, topo - .4, y)
    cen = np.array([Vc[list(f)].mean(0) for f in Fc]); fica = ~((np.abs(cen[:, 0]) < abre(cen[:, 1])) & (cen[:, 2] > -.6)); Fc = [f for f, k in zip(Fc, fica) if k]; Vc, beira = _beira(Vc, Fc, topo - 5.2); peca('cardiga', (Vc, Fc), mk, pai, esp=.05)
    # a barra corre inteira na beira do corte, da frente à nuca
    peca('barra', _fita(beira, .115, .042, np.array([0, topo - 2., -.4])), mk, pai)


def _gravata(Vt, topo):
    """Lâmina e nó com forma própria (não seguem as dobras do peito): só a linha do meio do corpo é que os assenta."""
    ys = np.linspace(topo - .30, topo - 1.5, 14); z = [Vt[(np.abs(Vt[:, 0]) < .22) & (np.abs(Vt[:, 1] - y) < .09)][:, 2].max(initial=-9) for y in ys]; ok = np.array(z) > -5; k = np.polyfit(ys[ok], np.array(z)[ok], 2); f = lambda y: np.polyval(k, y) + .055
    nu, nv = 13, 26; V = []; F = []
    for j in range(nv):
        v = j / (nv - 1); y = topo - .50 - 1.0 * v; w = .070 + .055 * v ** .8 + .006 * np.sin(v * 6)
        for i in range(nu):
            u = 2 * i / (nu - 1) - 1; V.append((w * u, y, f(y) + .035 * (1 - u * u) + .012 * np.cos(u * 4.5 + v * 2)))
    F = [(j * nu + i, (j + 1) * nu + i, (j + 1) * nu + i + 1, j * nu + i + 1) for j in range(nv - 1) for i in range(nu - 1)]; N = 28; m = 9; A = []; B = []; y0 = topo - .40
    for j in range(m):
        t = j / (m - 1); a = 1 - .30 * abs(2 * t - 1) ** 3.2; w, d = (.098 - .028 * t) * a, .062 * a; y = y0 + .105 - .21 * t
        for i in range(N):
            q = 2 * np.pi * i / N; c, s = np.cos(q), np.sin(q); A.append((w * np.sign(c) * abs(c) ** .75, y + .018 * c * (1 - 2 * t), f(y0) + .03 + d * np.sign(s) * abs(s) ** .85))
    B = [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(m - 1) for i in range(N)] + [tuple(range(N))[::-1], tuple((m - 1) * N + i for i in range(N))]
    return (np.array(V), F), (np.array(A), B)


def farda(X, pai, la=(.088, .086, .058), camisa=(.17, .155, .115), couro=(.045, .024, .013), alca=True, civil=False, gravata=None):
    """Farda de campanha: jaqueta de sarja grossa com a gola deitada e camisa de lã por baixo. Nenhum símbolo, nenhuma divisa."""
    pe = Pescoco(X); topo = GOLA; ms, mc, mk = pano('sarja', la), pano('camisa', camisa), pano('lona', (.155, .135, .09)); Vt, Ft = solta(folgado(X), .20, .06, 2.0, topo - .02); ch = Chao(Vt, Ft); peca('tunica', (Vt, Ft), ms, pai)
    base = lambda th: topo + .02 - .26 * np.exp(-((min(th, 2 * np.pi - th)) / .75) ** 2) + .1 * (1 - np.cos(th)) / 2
    def cam(t):
        b = .2 * np.exp(-((t - .1) / .4) ** 2); return [(-.12, .03), (.04, .03), (.18, .035), (.27, .05), (.285, .085), (.24, .12), (.12, .16 + .2 * b), (-.05 - .7 * b, .20 + .5 * b)]
    peca('gola', alisa(*gola(pe, base, cam, .12, esp=.016)), mc, pai)
    def jaq(t):
        b = .24 * np.exp(-((t - .5) / .42) ** 2); return [(-.2, .20), (-.02, .20), (.10, .225), (.15, .27), (.12, .33), (.0, .375), (-.16, .42 + .3 * b), (-.34 - b, .46 + .95 * b)]
    peca('gola2', alisa(*gola(pe, base, jaq, .46, esp=.03)), ms, pai)
    ini = 1.15 if gravata else .42
    peca('vista', remendo(ch, lambda u, v: (.0 + .17 * (1 - 2 * v) + .015 * np.sin(u * 7), topo - ini - u * (4.02 - ini), 0), 44, 7, .015, .022), ms, pai)
    if gravata:
        # gravata de lã, nó pequeno, metida para dentro da jaqueta: enche o vão da gola
        mg = pano('gravata', gravata); peca('peitilho', remendo(ch, lambda u, v: ((.30 - .12 * v) * (1 - 2 * u), topo - .24 - .95 * v, 0), 24, 18, .012, .012), mc, pai)
        peca('gravata', *_gravata(Vt, topo)[0:1], mg, pai, esp=.02); peca('no', _gravata(Vt, topo)[1], mg, pai)
    chifre = bpy.data.materials.new('chifre'); chifre.use_nodes = True; q = chifre.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value = (.035, .022, .014, 1); q.inputs['Roughness'].default_value = .38
    for i in range(1 if gravata else 0, 5):
        peca('botao', botao(ch, .02, topo - .66 - i * .62, .062), chifre, pai)
    for s in (1, -1):
        civil or peca('passadeira', remendo(ch, lambda u, v: (s * (.95 + .95 * u), 0, -1.0 + (.15 - .03 * u) * (1 - 2 * v)), 16, 6, .03, .025, (0, -1, 0), 3), ms, pai)
        peca('bolso', remendo(ch, lambda u, v: (s * (.60 + .84 * u), -2.95 - .34 * v - .1 * v * (1 - abs(2 * u - 1)) + .03 * s, 0), 14, 8, .025, .028), ms, pai); peca('botao', botao(ch, s * 1.02, -3.24, .055), chifre, pai)
    # a alça da mochila, de um lado só
    if not alca or civil:
        return
    peca('alca', remendo(ch, lambda u, v: (1.10 - .12 * u + .15 * (1 - 2 * v), topo - .62 - 3.2 * u, 0), 34, 7, .04, .03), mk, pai); peca('alca', remendo(ch, lambda u, v: (1.10 + .15 * (1 - 2 * v), 0, -.30 - 1.2 * u), 16, 7, .04, .03, (0, -1, 0), 3), mk, pai)


def _beira(V, F, baixo):
    """Acha a beira aberta de cima e da frente, alisa e encosta os vértices nela."""
    from collections import defaultdict
    V = np.array(V, float); c = defaultdict(int)
    for f in F:
        for a, b in zip(f, (*f[1:], f[0])):
            c[(min(a, b), max(a, b))] += 1
    viz = defaultdict(list)
    for (a, b), n in c.items():
        if n == 1:
            viz[a].append(b); viz[b].append(a)
    # a corrente que passa pelo ponto mais alto da nuca
    ini = max(viz, key=lambda i: V[i, 1] - .5 * abs(V[i, 0]) - .3 * V[i, 2]); lados = []
    for prox in viz[ini][:2]:
        ant, at, l = ini, prox, []
        while V[at, 1] > baixo and at != ini and len(l) < 4000:
            l.append(at); s = [q for q in viz[at] if q != ant]
            if not s:
                break
            ant, at = at, s[0]
        lados.append(l)
    ids = lados[0][::-1] + [ini] + (lados[1] if len(lados) > 1 else []); P = V[ids]; Q = P.copy()
    for _ in range(90):
        Q[1:-1] = Q[1:-1] * .5 + (Q[:-2] + Q[2:]) * .25
    V[ids] = Q; return V, Q


def _fita(P, larg, alt, centro):
    """Fita grossa e arredondada ao longo de uma linha, deitada sobre o corpo."""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = 260; u = np.linspace(0, s[-1], n); P = np.stack([np.interp(u, s, P[:, i]) for i in range(3)], 1); T = un(np.gradient(P, axis=0)); eixo = np.stack([P[:, 0] * 0, P[:, 1] * .8 + centro[1] * .2, P[:, 0] * 0 + centro[2]], 1); N = P - eixo; N = un(N - T * (N * T).sum(1, keepdims=True)); B = np.cross(T, N); m = 14; V = []
    for i in range(n):
        for j in range(m):
            a = 2 * np.pi * j / m; c, d = np.cos(a), np.sin(a); V.append(P[i] + B[i] * larg * np.sign(c) * abs(c) ** .75 + N[i] * (alt * d + .035))
    return np.array(V), [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]
