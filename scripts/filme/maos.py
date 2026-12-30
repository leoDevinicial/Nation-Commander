"""Mãos do filme em plano fechado: a mão da própria pessoa (mesma malha e mesma pele), com o antebraço vestido, pousada numa posição dada por três direções e com os dedos dobrados junta a junta."""
import numpy as np
import bpy
import fardas
from corpo import Esqueleto, rot, un
from elenco import ELENCO
from pessoa import F, VT, folhas, forma, malha, pele_mat

DEDOS = ('index', 'middle', 'ring', 'pinky')



def bloco(P, c, eixos, meio, r):
    """Distância (negativa dentro) a um bloco de quinas arredondadas: centro, eixos em linhas, meias medidas e raio."""
    q = np.abs((P - np.array(c)) @ np.array(eixos, float).T) - (np.array(meio) - r); return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r


class Mao:
    lado = {}  # quanto cada dedo se afasta para o lado do indicador, em graus

    def __init__(s, quem, lado='r', px=2048):
        s.X = forma(ELENCO[quem]); s.E = Esqueleto(s.X); s.l = lado; E, l = s.E, lado; a, b = E.a, E.b; s.pulso = a['hand_' + l]; fr = un(a['middle_01_' + l] - s.pulso); lat = un(a['index_01_' + l] - a['pinky_01_' + l]); n = np.cross(fr, lat); n = un(n * (-1 if l == 'r' else 1)); lat = un(lat - fr * (lat @ fr)); s.base = np.stack([fr, lat, n], 1)  # dedos, lado do indicador, palma
        s.braco = un(a['lowerarm_' + l] - s.pulso); s.eixo = {}; s.junta = {}; s.V = []
        for d in DEDOS:
            for k in ('01', '02', '03'):
                o = f'{d}_{k}_{l}'; s.eixo[o] = un(np.cross(un(b[o] - a[o]), n))
            f_ = lambda k: (lambda j: un(j - n * (j @ n)))(un(b[k] - a[k])); j, w_ = f_(f'{d}_01_{l}'), f_(f'middle_01_{l}'); s.junta[d] = np.degrees(np.arctan2(np.cross(j, w_) @ n, j @ w_))
        t = un(b['thumb_02_' + l] - a['thumb_01_' + l]); s.eixo['polegar'] = un(np.cross(t, n)); s.eixo['fecha'] = un(np.cross(t, -lat)); i = [E.nomes.index(k) for k in E.nomes if k.endswith('_' + l) and k.split('_')[0] in ('hand', 'thumb', *DEDOS, 'lowerarm')]; w = E.W[:, i].sum(1); longe = (s.X - s.pulso) @ s.braco; s.fs = [f for f in F['body'] if min(w[j] for j, _ in f) > .55 and max(longe[j] for j, _ in f) < 1.35]; s.ids = np.array(sorted({j for f in s.fs for j, _ in f})); s.quem, s.px = quem, px; s._apara(quem != 'amanda')
        s.esc = min(1., .1075 * np.ptp(s.X[:, 1]) / np.linalg.norm(b['middle_03_' + l] - s.pulso))  # a mão humana tem perto de 10,8% da altura: nenhuma passa disso

    def monta(s, mat=None, tom=(.90, .84, .80)):
        if mat is None:
            _, b = folhas(s.quem, ELENCO[s.quem], s.px); mat = pele_mat(s.quem + '-mao', s._beira(b), 0.)
        s.o = malha(s.quem + '-mao', s.X, [tuple(i for i, _ in f) for f in s.fs], [mat], [[VT[t] for _, t in f] for f in s.fs], None, 2); s._detalhe(mat, tom)
        # a pose é uma forma por cima do repouso, para o acerto de dobra saber como o dedo era (sem ele a junta dobrada murcha)
        s.o.shape_key_add(name='repouso'); s.chave = s.o.shape_key_add(name='pose'); s.chave.value = 1.; q = s.o.modifiers.new('dobra', 'CORRECTIVE_SMOOTH'); q.show_render = not __import__('os').environ.get('SEMDOBRA'); q.rest_source, q.smooth_type, q.factor, q.iterations = 'ORCO', 'LENGTH_WEIGHTED', .5, 10; s.o.modifiers.move(len(s.o.modifiers) - 1, 0); return s

    def _apara(s, curta):
        """A malha tem unhas compridas de quina viva; aqui a ponta do dedo é arredondada."""
        viz = {}
        for f in s.fs:
            q = [i for i, _ in f]
            for a, b in zip(q, q[1:] + q[:1]):
                viz.setdefault(a, set()).add(b); viz.setdefault(b, set()).add(a)
        X = s.X.copy(); E, l = s.E, s.l
        # dobra repartida por mais pele: com o peso duro da malha a junta vira quina
        W = E.W.copy(); nz = [(i, list(viz[i])) for i in s.ids]; k_ = max(len(v) for _, v in nz); I_ = np.array([i for i, _ in nz]); Q = np.array([(v * k_)[:k_] for _, v in nz])
        for _ in range(4):
            W[I_] = .45 * W[I_] + .55 * W[Q].mean(1)
        E.W = W / W.sum(1, keepdims=True).clip(1e-6)
        for d in (*DEDOS, 'thumb'):
            o = f'{d}_03_{l}'; p, c = E.a[o], np.linalg.norm(E.b[o] - E.a[o]); e = un(E.b[o] - p); w = E.W[:, E.nomes.index(o)]; I = [i for i in s.ids if w[i] > .5 and (X[i] - p) @ e > .55 * c]
            for _ in range(10 if curta else 4):
                N = {i: X[i] + .5 * (X[list(viz[i])].mean(0) - X[i]) for i in I}
                for i, v in N.items():
                    X[i] = v
        s.X = X

    def _detalhe(s, mat, tom=(.90, .84, .80)):
        """O que faz mão parecer mão de perto: nós avermelhados e enrugados, unhas, veias e tendões leves no dorso."""
        E, l, n = s.E, s.l, s.base[:, 2]; X = s.X[s.ids]; no_, un_, te = np.zeros(len(X)), np.zeros(len(X)), np.zeros(len(X))
        for d in (*DEDOS, 'thumb'):
            for k, r_ in (('01', .15), ('02', .105), ('03', .085)):
                o = f'{d}_{k}_{l}'; p = E.a[o]; e = un(E.b[o] - p); fora = -n if d != 'thumb' else un(np.cross(e, s.base[:, 0]) * -np.sign(np.cross(e, s.base[:, 0]) @ n)); fora = un(fora - e * (fora @ e)); q = X - p; no_ = np.maximum(no_, np.exp(-((q @ e) / (r_ * .55)) ** 2 - ((np.linalg.norm(q, axis=1) / r_ / 1.5) ** 4)) * np.clip(q @ fora / .05, 0, 1) * (.6 if d == 'thumb' and k == '01' else 1))
            if d != 'thumb':
                q = X - E.a[f'{d}_01_{l}']; e = un(s.pulso - E.a[f'{d}_01_{l}']); t = q @ e; lat = np.linalg.norm(q - np.outer(t, e) - np.outer(q @ -n, -n), axis=1); te = np.maximum(te, np.exp(-(lat / .045) ** 2) * np.clip(t / .15, 0, 1) * np.clip((.85 - t) / .3, 0, 1) * np.clip(q @ -n / .04, 0, 1))
            o = f'{d}_03_{l}'; p = E.a[o]; c = np.linalg.norm(E.b[o] - p); e = un(E.b[o] - p); q = X - p; t = q @ e / c; alto = q @ fora; un_ = np.maximum(un_, np.clip((t - .42) / .10, 0, 1) * np.clip(alto / .022 - .2, 0, 1) * (np.linalg.norm(q, axis=1) < c * 1.5))
        me = s.o.data
        for nome, v in (('nos', no_), ('unha', un_), ('tendao', te)):
            me.attributes.new(nome, 'FLOAT', 'POINT').data.foreach_set('value', v.astype(np.float32))
        t = mat.node_tree; L = t.links.new; b = t.nodes['Principled BSDF']; N = lambda k: t.nodes.new('ShaderNode' + k)
        def at(nome):
            a = N('Attribute'); a.attribute_name = nome; return a.outputs['Fac']
        cor = b.inputs['Base Color'].links[0].from_socket; nor = b.inputs['Normal'].links[0].from_socket; asp = b.inputs['Roughness'].links[0].from_socket; velha = cor
        def mistura(fator, para, modo='MIX'):
            nonlocal cor
            m = N('MixRGB'); m.blend_type = modo; m.inputs[2].default_value = (*para, 1); L(cor, m.inputs[1]); L(fator, m.inputs[0]) if not isinstance(fator, float) else setattr(m.inputs[0], 'default_value', fator); cor = m.outputs[0]
        g = N('TexCoord'); z = N('TexNoise'); z.inputs['Scale'].default_value = 5.; z.inputs['Detail'].default_value = 4.; L(g.outputs['UV'], z.inputs['Vector']); z.inputs['Scale'].default_value = 60.
        mistura(1., tom, 'MULTIPLY'); r = N('MapRange'); r.inputs['From Min'].default_value = .35; r.inputs['From Max'].default_value = .7; r.inputs['To Max'].default_value = .55; L(z.outputs['Fac'], r.inputs['Value']); mistura(r.outputs[0], (.96, .80, .76), 'MULTIPLY'); h = N('Math'); h.operation = 'MULTIPLY'; h.inputs[1].default_value = .75; L(at('nos'), h.inputs[0]); mistura(h.outputs[0], (.93, .66, .60), 'MULTIPLY'); u = at('unha'); h = N('Math'); h.operation = 'MULTIPLY'; h.inputs[1].default_value = .7; L(u, h.inputs[0]); mistura(h.outputs[0], (.52, .30, .24)); L(cor, b.inputs['Base Color'])
        q = N('MixRGB'); L(u, q.inputs[0]); L(asp, q.inputs[1]); q.inputs[2].default_value = (.28, .28, .28, 1); L(q.outputs[0], b.inputs['Roughness'])
        w = N('TexNoise'); w.inputs['Scale'].default_value = 150.; w.inputs['Detail'].default_value = 3.; L(g.outputs['UV'], w.inputs['Vector']); h = N('Math'); h.operation = 'MULTIPLY'; L(w.outputs['Fac'], h.inputs[0]); L(at('nos'), h.inputs[1]); j = N('Math'); j.operation = 'MULTIPLY_ADD'; j.inputs[1].default_value = .55; L(at('tendao'), j.inputs[0]); L(h.outputs[0], j.inputs[2]); k = N('Math'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = .9; L(u, k.inputs[0]); L(j.outputs[0], k.inputs[2]); bp = N('Bump'); bp.inputs['Strength'].default_value = .8; bp.inputs['Distance'].default_value = .035; L(k.outputs[0], bp.inputs['Height']); L(nor, bp.inputs['Normal']); L(bp.outputs[0], b.inputs['Normal'])

    def _beira(s, b):
        """Estende a cor da mão para fora da ilha do mapa: sem isso a costura do polegar aparece escura."""
        from PIL import Image, ImageDraw
        from scipy.ndimage import distance_transform_edt, binary_erosion
        h, w = b.shape[:2]; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im)
        for f in s.fs:
            d.polygon([(VT[t][0] * w, VT[t][1] * h) for _, t in f], fill=1)
        m = binary_erosion(np.asarray(im) > 0, iterations=2); i = distance_transform_edt(~m, return_distances=False, return_indices=True); return b[i[0], i[1]]

    def pose(s, onde, dedos, palma, dobra, polegar=(20, 15, 20, 10), abre=0., pulso=(0, 0)):
        """`onde`: o pulso; `dedos` e `palma`: para onde apontam no mundo; `dobra`: (3 juntas) por dedo ou uma só para todos; `pulso`: (dobra, desvio) do antebraço em relação à mão."""
        E, l = s.E, s.l; g = {}; D = dobra if isinstance(dobra, dict) else {d: dobra for d in DEDOS}; mao = np.sign(np.linalg.det(s.base))
        for q, d in enumerate(DEDOS):
            for k, v in zip(('01', '02', '03'), D[d]):
                o = f'{d}_{k}_{l}'; g[o] = rot(s.eixo[o], v)
            o = f'{d}_01_{l}'; g[o] = rot(s.base[:, 2], .8 * s.junta[d] + (abre * (1.5 - q) + s.lado.get(d, 0.)) * mao) @ g[o]
        g['thumb_01_' + l] = rot(s.eixo['polegar'], polegar[0]) @ rot(s.eixo['fecha'], polegar[1]); g['thumb_02_' + l] = rot(s.eixo['fecha'], polegar[2]); g['thumb_03_' + l] = rot(s.eixo['fecha'], polegar[3])
        d = un(np.array(dedos, float)); p = np.array(palma, float); p = un(p - d * (p @ d)); R = np.stack([d, np.cross(p, d) * mao, p], 1) @ s.base.T
        # o antebraço gira no pulso; a mão é quem manda
        a = s.pulso; gb = rot(s.base[:, 1], pulso[0]) @ rot(s.base[:, 2], pulso[1]); M = E.matrizes(g); W = E.W[s.ids]; wb = W[:, E.nomes.index('lowerarm_' + l)][:, None]; Z = E.pele(M, s.X[s.ids], W) - a; Z = Z * (1 - wb) + (Z @ gb.T) * wb; Z = Z * s.esc; s.R, s.t, s.gb = R, np.array(onde, float), gb; return Z @ R.T + s.t

    def poe(s, *a, **k):
        P = s.pose(*a, **k); s.chave.data.foreach_set('co', P.astype(np.float32).ravel()); s.o.data.update()
        for o, V in s.V:
            Z = (V - s.pulso) @ s.gb.T @ s.R.T * s.esc + s.t; o.data.vertices.foreach_set('co', Z.astype(np.float32).ravel()); o.data.update()
        return P

    def braco_para(s, dedos, palma, alvo, dobra=(-38, 38), desvio=(-26, 26)):
        """A (dobra, desvio) do pulso que leva o antebraço para a direção `alvo`, dentro do que um pulso faz."""
        s.pose((0, 0, 0), dedos, palma, 0. * np.ones(3)); alvo = un(np.array(alvo, float)); m = (-9, None)
        for x in np.linspace(*dobra, 39):
            for y in np.linspace(*desvio, 27):
                v = (s.R @ rot(s.base[:, 1], x) @ rot(s.base[:, 2], y) @ s.braco) @ alvo - 2e-5 * (x * x + y * y)
                if v > m[0]:
                    m = (v, (float(x), float(y)))
        return m[1]

    def encosta(s, fora, onde, rumo, dobra, polegar, passo=.01, aperta=.012, sem=('thumb', *DEDOS), **k):
        """Traz a mão aberta de longe, na direção `rumo`, até a palma encostar (a carne cede `aperta`)."""
        p = np.array(onde, float) - np.array(rumo, float) * .5; vale = s.E.W[s.ids][:, [i for i, o in enumerate(s.E.nomes) if o.split('_')[0] in sem]].sum(1) < .3
        for _ in range(120):
            if fora(s.pose(p, dobra=dobra, polegar=polegar, **k))[vale].min() < -aperta:
                break
            p = p + np.array(rumo, float) * passo
        return p

    def regioes(s):
        """Onde a mão encosta em quem segura: base dos dedos, meio da palma, base do polegar e a dobra entre o polegar e o indicador."""
        E, l, B = s.E, s.l, s.base; W = E.W[s.ids]; X = (s.X[s.ids] - s.pulso) @ B; c = np.linalg.norm(E.a['middle_01_' + l] - s.pulso); m = W[:, E.nomes.index('hand_' + l)] > .5; po = (E.a['thumb_02_' + l] - s.pulso) @ B; i1 = (E.a['index_01_' + l] - s.pulso) @ B; frente = X[:, 2] > np.median(X[m, 2]); perto = lambda p, r: np.linalg.norm(X - p, axis=1) < r
        return {'dedos': m & frente & (X[:, 0] > .74 * c), 'palma': m & frente & (X[:, 0] > .35 * c) & (X[:, 0] < .7 * c) & (np.abs(X[:, 1]) < .22), 'polegar': frente & perto(po * .75, .18), 'vao': perto(po * .45 + i1 * .55, .20) & (W[:, [E.nomes.index(f'{d}_{q}_{l}') for d in DEDOS[1:] for q in ('01', '02', '03')]].sum(1) < .3)}

    def assenta(s, fora, onde, dedos, palma, dobra, polegar, quer, gira=.004, em=None, **k):
        """Leva a mão inteira (lugar e giro) até as regiões de `quer` {nome: peso} encostarem ao mesmo tempo, sem a carne entrar. Devolve (onde, dedos, palma)."""
        from scipy.optimize import minimize
        from scipy.spatial.transform import Rotation as Ro
        R = s.regioes(); nd = s.E.W[s.ids][:, [i for i, o in enumerate(s.E.nomes) if o.split('_')[0] in DEDOS or o.startswith('thumb_02') or o.startswith('thumb_03') or o.startswith('lowerarm')]].sum(1) < .35; o0, d0, n0 = (np.array(v, float) for v in (onde, dedos, palma))
        def monta(x):
            r = Ro.from_rotvec(x[3:] * np.pi / 180).as_matrix(); return o0 + x[:3] / 40, r @ d0, r @ n0
        def f(x):
            o, d, n = monta(x); P = s.pose(o, d, n, dobra, polegar, **k); c = fora(P); e = em(P) if em else c; return sum(w * abs(np.sort(e[R[q]])[:max(3, R[q].sum() // 5)].mean()) for q, w in quer.items()) + 30 * np.clip(-c[nd] - .015, 0, None).max() + 2 * np.clip(-c[nd] - .015, 0, None).sum() + gira * np.linalg.norm(x[3:] / 6) ** 2
        m = None
        for semente in (0, 1, 2):
            x0 = np.zeros(6) if not semente else np.random.default_rng(semente).normal(0, 3, 6); r = minimize(f, x0, method='Nelder-Mead', options=dict(maxfev=700, xatol=.02, fatol=1e-5, initial_simplex=x0 + np.vstack([np.zeros(6), np.diag([8., 8, 8, 9, 9, 9])]), adaptive=True)); m = r if m is None or r.fun < m.fun else m
        o, d, n = monta(m.x); c = fora(s.pose(o, d, n, dobra, polegar, **k)); print('assentou', round(m.fun, 3), {q: round(float(c[R[q]].min()), 3) for q in R}, 'mais fundo', round(float(c[nd].min()), 3), 'giro', np.round(m.x[3:]), flush=True); return o, d, n

    def agarra(s, fora, aberta, fechada, polegar, livre=(), **k):
        """Fecha junta por junta até a pele encostar. `fora(P)`: folga de cada ponto até o objeto (negativa: entrou). Devolve a dobra por dedo e o polegar."""
        D = {d: list(aberta[d] if isinstance(aberta, dict) else aberta) for d in DEDOS}; T = list(polegar[0]); W = s.E.W[s.ids]; dono = lambda d, a: W[:, [s.E.nomes.index(f'{d}_{q}_{s.l}') for q in ('01', '02', '03')[a:]]].sum(1) > .5
        for d in DEDOS:
            if d in livre:
                continue
            for a in range(3):
                I = dono(d, a); q0 = D[d][a]
                for q in np.arange(q0, fechada[a] + .1, 3.):
                    D[d][a] = q
                    if fora(s.pose(dobra=D, polegar=T, **k)[I]).min() < 0:
                        D[d][a] = max(q0, q - 3.); break
        I = dono('thumb', 0)
        for a in range(4):
            q0 = T[a]
            for q in np.linspace(q0, polegar[1][a], 14):
                v, T[a] = T[a], q
                if fora(s.pose(dobra=D, polegar=T, **k)[I]).min() < 0:
                    T[a] = v; break
        return {d: np.array(v) for d, v in D.items()}, np.array(T, float)

    def molda(s, fora, inicio, polegar, alvo=None, livre=(), minimo=(-4, 2, 2), **k):
        """Assenta os dedos no objeto como a mão faz: cada falange procura encostar, sem entrar, com as juntas perto da proporção natural (a ponta dobra ~0,6 da do meio).
        `alvo`: onde a polpa do polegar deve ficar. Devolve (dobra por dedo, polegar)."""
        from scipy.optimize import minimize
        W = s.E.W[s.ids]; D = {d: np.array(inicio[d] if isinstance(inicio, dict) else inicio, float) for d in DEDOS}; T = np.array(polegar, float); parte = lambda o: W[:, s.E.nomes.index(f'{o}_{s.l}')] > .5; lim = lambda x, a, b: np.sum(np.clip(a - x, 0, None) ** 2 + np.clip(x - b, 0, None) ** 2)
        def custo(q, I):
            c = 0.
            for i, p in zip(I, (.5, 1., 1.)):
                m = q[i].min(); c += p * min(abs(m), .5) + 14 * max(0, -m - .006) + (4 * abs(m) if m < 0 else 0)
            return c
        for d in DEDOS:
            if d in livre:
                continue
            I = [parte(f'{d}_{q}') for q in ('01', '02', '03')]; m = None
            for x0 in ((25., 40., 24.), (55., 60., 36.), (70., 30., 20.)):
                def f(x):
                    D[d] = x; return custo(fora(s.pose(dobra=D, polegar=T, **k)), I) + .02 * lim(x, np.array(minimo), np.array((88, 105, 68))) + 2.5e-5 * (x[2] - .6 * x[1]) ** 2
                r = minimize(f, x0, method='Nelder-Mead', options=dict(maxfev=130, xatol=.5, fatol=1e-4, initial_simplex=np.array(x0) + np.vstack([np.zeros(3), np.eye(3) * 16])))
                if m is None or r.fun < m[0]:
                    m = (r.fun, r.x)
            D[d] = m[1].copy()
        I = [parte('thumb_01'), parte('thumb_02'), parte('thumb_03')]; m = None
        def f(x):
            P = s.pose(dobra=D, polegar=x, **k); c = custo(fora(P), I) + .02 * lim(x, np.array((-15, -25, -8, -12)), np.array((78, 45, 50, 60))); return c + (.7 * np.linalg.norm(P[I[2]].mean(0) - alvo) if alvo is not None else 0)
        for x0 in (T, T + np.array((20., 15, 10, 10)), np.array((45., 10., 15., 15.))):
            r = minimize(f, x0, method='Nelder-Mead', options=dict(maxfev=220, xatol=.5, fatol=1e-4, initial_simplex=x0 + np.vstack([np.zeros(4), np.eye(4) * 14])))
            if m is None or r.fun < m[0]:
                m = (r.fun, r.x)
        return D, m[1]

    def manga(s, mat, ini=.42, r0=.40, comp=5.0, semente=3, esp=.055, abre=.11):
        """Manga em volta do antebraço, com as rugas de quem dobra o cotovelo. Vai junto com o antebraço."""
        r = np.random.default_rng(semente); m, n = 96, int(90 * max(1, comp / 5.2)); V = []; eixo = s.braco; u = un(np.cross(eixo, s.base[:, 2])); v = np.cross(eixo, u); fase = r.random(9) * 6.28
        for i in range(n):
            t = i / (n - 1); c = eixo * (ini + comp * t)
            for j in range(m):
                q = 2 * np.pi * j / m; ru = sum(np.sin(k * 2.1 * t * comp + fase[k] + 1.6 * np.sin(q + fase[k + 1]) + q * (k % 3 - 1)) / (k + 2) for k in range(1, 7)) * .035 * min(1, t * comp / 1.04 + .15); R = (r0 * (1 + abre * comp * t) + ru + .025 * np.sin(2 * q + 4 * t)) * (1 if i else .94); V.append(s.pulso + c + (u * np.cos(q) * 1.08 + v * np.sin(q) * .92) * R)
        o = fardas.objeto('manga', np.array(V), [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]); o.data.materials.append(mat); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); q = o.modifiers.new('e', 'SOLIDIFY'); q.thickness = esp; q.offset = -1; q = o.modifiers.new('s', 'SUBSURF'); q.render_levels = 1; s.V.append((o, np.array(V))); return o
