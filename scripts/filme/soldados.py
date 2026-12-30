"""Gente no fundo do pátio: soldados inteiros, com movimento de captura (`gesto.py`), correndo com caixas de munição e fuzis, abaixando e chamando com o braço. Nunca de rosto à mostra: longe, fora de foco, de capacete e de costas.
Os dois homens da história também têm corpo inteiro aqui (`homem`), para os planos abertos. Unidade: 10 cm; no corpo guardado, alto em +y e frente em +z; na cena, alto em +z e frente em -y."""
import os
import numpy as np
from scipy.ndimage import gaussian_filter1d
import bpy
import chegada as cg, corpo, cozinha as cz, fardas, gesto
from corpo import Esqueleto, rot, un
from elenco import ELENCO
from pessoa import CACHE, F, forma, ss
from roupa import folgado, pano

CHAO = -17.25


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
    def __init__(s, quem='karl', capacete=True, mochila=True, fino=False, cabeca=True):
        X = forma(ELENCO[quem]); E = s.E = Esqueleto(X); iw = E.nomes.index; mao = E.W[:, [i for i, k in enumerate(E.nomes) if k[:-2].split('_')[0] in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')]].sum(1); pe = E.W[:, [iw(k) for k in ('foot_l', 'foot_r', 'ball_l', 'ball_r')]].sum(1); usa = sorted({i for f in F['body'] for i, _ in f}); ch = s.ch = X[usa, 1].min(); fs = [tuple(i for i, _ in f) for f in F['body']]; ba = E.W[:, [iw(f'{k}_{l}') for k in ('upperarm', 'lowerarm', 'hand') for l in 'lr']].sum(1)[:, None]; so_ = cg.alisa(np.concatenate([X, ba.repeat(3, 1)], 1), fs, 14); ba = np.clip(cg.alisa(np.repeat(ba, 3, 1), fs, 60), 0, 1); Y = (.55 * folgado(X) + .45 * so_[:, :3]) * (1 - ba) + so_[:, :3] * ba; L = []
        def pedaco(X, regra, k, folga, n=0, div=False):
            f = [q for q in fs if regra(list(q))]; u = sorted({i for q in f for i in q}); de = {i: j for j, i in enumerate(u)}; V, W, f = X[u], E.W[u], [tuple(de[i] for i in q) for q in f]
            if div:
                V, W, f = cg.divide(V, W, f)
            V = cg.alisa(V, f, n) if n else V; nn = fardas.normais(V, f); L.append((V + nn * (folga(V, W) if callable(folga) else folga)[:, None] if callable(folga) else V + nn * folga, W, f, k))
        cin = float(E.a['spine_01'][1]) - .1; perna = E.W[:, [iw(k) for k in ('thigh_l', 'thigh_r', 'calf_l', 'calf_r')]].sum(1)
        # calça, folgada na coxa e presa na polaina
        pedaco(Y, lambda q: X[q, 1].max() < cin and X[q, 1].min() > ch + 1.9 and mao[q].max() < .05 and np.abs(X[q, 0]).max() < 2.9, 0, lambda V, W: .20 + .30 * ss(-5.6, -8.2, V[:, 1]) * ss(ch + 1.9, ch + 4.4, V[:, 1]) + .035 * np.sin(V[:, 1] * 5 + 2.4 * V[:, 0] + 1.7 * V[:, 2]) * ss(-8, -10, V[:, 1]), 12, fino)
        # jaqueta: cai do ombro, junta no cinto e abre por cima do quadril
        brc = E.W[:, [iw(f'{k}_{l}') for k in ('upperarm', 'lowerarm', 'hand') for l in 'lr']].sum(1); bar = float(E.a['thigh_l'][1]) - .55; pedaco(Y, lambda q: X[q, 1].max() < -.95 and mao[q].max() < .4 and X[q, 1].min() > (bar if brc[q].max() < .4 else -9), 0, lambda V, W: .30 - .12 * W[:, [iw(f'{k}_{l}') for k in ('upperarm', 'lowerarm') for l in 'lr']].sum(1) + .30 * ss(cin - .1, cin - 1.3, V[:, 1]) * (1 - W[:, [iw(f'{k}_{l}') for k in ('upperarm', 'lowerarm', 'hand') for l in 'lr']].sum(1)).clip(0, 1), 6, fino)
        pedaco(X, lambda q: mao[q].min() > .3, 1, .0); cabeca and pedaco(X, lambda q: X[q, 1].min() > -1.6 and mao[q].max() < .1 and np.abs(X[q, 0]).max() < 1.4, 1, .0)
        pedaco(X, lambda q: X[q, 1].max() < ch + 3.4 and pe[q].max() + perna[q].max() > .5, 2, lambda V, W: .06 + .13 * (V[:, 1] < ch + .3) + .06 * (V[:, 1] < ch + 1.6), 3, fino)
        def preso(vf, osso, k):
            v, f = vf; W = np.zeros((len(v), len(E.nomes)), np.float32); W[:, iw(osso)] = 1; L.append((np.asarray(v, float), W, f, k))
        tr = np.array(usa)[E.W[usa][:, [iw(k) for k in ('pelvis', 'spine_01', 'spine_02')]].sum(1) > .75]; T = X[tr][np.abs(X[tr, 1] - cin) < .35]; cx, cz_ = 0, T[:, 2].mean(); rx, rz = np.abs(T[:, 0]).max() + .36, np.ptp(T[:, 2]) / 2 + .36; a = np.linspace(0, 2 * np.pi, 41)[:-1]
        V = np.array([(rx * np.cos(t), cin + y, cz_ + rz * np.sin(t)) for y in (-.27, .27) for t in a]); preso((V, [(i, (i + 1) % 40, 40 + (i + 1) % 40, 40 + i) for i in range(40)]), 'pelvis', 4)
        for t in (.9, 1.3, 1.85, 2.25):
            v, f = caixa_(np.zeros(3), (.75, .95, .42)); v = v @ rot((0, 1, 0), np.degrees(np.pi / 2 - t)).T + (rx * 1.04 * np.cos(t), cin - .15, cz_ + rz * 1.1 * np.sin(t)); preso((v, f), 'pelvis', 4)
        v, f = caixa_(np.zeros(3), (1.2, 1.35, .7)); preso((v + (rx * .62, cin - .75, cz_ - rz * 1.05), f), 'pelvis', 4)
        if mochila:
            D = X[usa]; D = D[(np.abs(D[:, 0]) < .6) & (D[:, 1] < -2) & (D[:, 1] > -5)]; v, f = caixa_(np.zeros(3), (2.7, 3.1, 1.2)); preso((v + (0, -3.5, D[:, 2].min() - .75), f), 'spine_03', 4)
        if capacete:
            H = X[usa]; H = H[H[:, 1] > E.a['head'][1] + .5]; c = np.array([0, H[:, 1].max(), (H[:, 2].max() + H[:, 2].min()) / 2]); rx, rz = np.abs(H[:, 0]).max() + .16, np.ptp(H[:, 2]) / 2 + .16; V, f = [], []; n = 28; perf = [(.02, .18), (.35, .15), (.70, -.05), (.92, -.42), (1.0, -.85), (1.03, -1.02), (1.17, -1.14), (1.17, -1.18), (1.0, -1.05)]
            for r, y in perf:
                V += [(rx * r * np.cos(t), c[1] + y, c[2] + rz * r * np.sin(t)) for t in np.linspace(0, 2 * np.pi, n + 1)[:-1]]
            f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(perf) - 1) for j in range(n)]; preso((np.array(V), f), 'head', 3)
        s.V, s.W, s.f, s.m = junta(L)
        # a torção do braço cresce do ombro ao cotovelo: cada ponto gira só a sua parte
        s.Wt = []
        for l in 'lr':
            a, b = E.a['upperarm_' + l], E.a['lowerarm_' + l]; u = np.clip((s.V - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1); j = iw('upperarm_' + l); s.Wt.append((s.W[:, j].copy(), ss(.0, 1., u))); s.W[:, j] = 0
        s.eu = gesto.meu_eixo(E)

    def pele(s, M):
        E = s.E; P = E.pele(M, s.V, s.W)
        for l, (w, f_) in zip('lr', s.Wt):
            k = 'upperarm_' + l; Rp, R = M[E.pai[k]][0], M[k][0]; e = un(E.a['lowerarm_' + l] - E.a[k]); f = Rp.T @ R @ e; c = np.cross(e, f); n = np.linalg.norm(c); g = rot(c, np.degrees(np.arctan2(n, e @ f))) if n > 1e-6 else np.eye(3); A = Rp @ g; T = g.T @ Rp.T @ R; an = np.arctan2(np.array([T[2, 1] - T[1, 2], T[0, 2] - T[2, 0], T[1, 0] - T[0, 1]]) @ e / 2, (np.trace(T) - 1) / 2); i = np.where(w > 0)[0]; v = s.V[i] - E.a[k]; q = an * f_[i, None]; v = v * np.cos(q) + np.cross(e, v) * np.sin(q) + e * (v @ e)[:, None] * (1 - np.cos(q)); P[i] += w[i, None] * (v @ A.T + R @ E.a[k] + M[k][1])
        return P

    def bracos(s, D):
        """Braços postos no referencial do tronco: {'upperarm_l': (direção, eixo da dobra)...} para giros locais."""
        R = {k: gesto.quadro_de(np.array(d, float), np.array(b, float)) @ gesto.quadro_de(*s.eu[k]).T for k, (d, b) in D.items()}; r = {}
        for l in 'lr':
            if 'upperarm_' + l in R:
                r['upperarm_' + l] = R['upperarm_' + l]; r['lowerarm_' + l] = R['upperarm_' + l].T @ R['lowerarm_' + l]; r['hand_' + l] = R['lowerarm_' + l].T @ R['hand_' + l]
        return r


X_ = (-1, 0, 0)
CARGA = {**{f'upperarm_{l}': ((k * .16, -.93, .32), (-1, 0, 0)) for l, k in (('l', 1), ('r', -1))}, **{f'lowerarm_{l}': ((k * .10, -.12, .98), (-1, 0, 0)) for l, k in (('l', 1), ('r', -1))}, **{f'hand_{l}': ((-k * .15, .05, .98), (0, k, 0)) for l, k in (('l', 1), ('r', -1))}}
PORTE = {'upperarm_r': ((-.30, -.93, -.18), X_), 'lowerarm_r': ((.42, .06, .90), X_), 'hand_r': ((.35, .15, .92), (0, -1, 0)), 'upperarm_l': ((.34, -.82, .46), X_), 'lowerarm_l': ((-.52, .42, .74), X_), 'hand_l': ((-.75, .45, .45), (0, 1, 0))}


def ator(C, nome, clipe, ini=0., fim=None, dura=None, vel=1., onde=(0, 0), rumo=0., leva=None, comeca=0, total=288, para=None, reto=True):
    """Um soldado do quadro `comeca` em diante. `rumo` em graus: 0 vem para a câmera, 180 vai embora, 90 atravessa para a direita. `leva`: 'fuzil', 'caixa' ou nada. Devolve a malha animada."""
    E = C.E; B = C.bracos(CARGA if leva == 'caixa' else PORTE) if leva else {}
    def mexe(i, u, g):
        for k in ('clavicle_l', 'clavicle_r'):
            if leva:
                g[k] = np.eye(3)
        g.update(B)
        if leva == 'caixa':  # o peso na frente joga o tronco para trás
            g['spine_01'] = g['spine_01'] @ rot((1, 0, 0), -7)
    def pronto(G, p):
        if reto and dura:  # a emenda dos ciclos não faz curva
            d = p - p[0]; k = np.arctan2(d[-1, 0], d[-1, 2]); q = p.copy(); L = np.arange(len(p)) / (len(p) - 1); q[:, 0] = gaussian_filter1d(p[:, 0] - L * d[-1, 0], 1.) * .5; q[:, 2] = p[:, 2]; return G, q
        return G, p
    M, c = gesto.veste(E, clipe, ini, fim, vel, mexe=mexe if leva else None, dura=dura, pronto=pronto, dedos={'l': (40, 50, 30), 'r': (45, 55, 30)}); n = len(M); P = np.array([C.pele(m) for m in M], np.float32); f, mt = list(C.f), list(C.m)
    if leva:
        O, fo = fuzil() if leva == 'fuzil' else cunhete(); mao = {l: np.array([m['hand_' + l][0] @ (E.a['hand_' + l] * .45 + E.a['middle_01_' + l] * .55) + m['hand_' + l][1] for m in M]) for l in 'lr'}; Q = np.zeros((n, len(O), 3), np.float32)
        for i, m in enumerate(M):
            a, b = mao['r'][i], mao['l'][i]; up = m['spine_03'][0] @ np.array([0, 1., 0])
            if leva == 'fuzil':
                z = un(b - a); x = un(np.cross(up, z)); Q[i] = O @ np.stack([x, np.cross(z, x), z]) + a + np.cross(z, x) * .55
            else:
                x = un(b - a); z = un(np.cross(x, up)); Q[i] = O @ np.stack([x, np.cross(z, x), z]) + (a + b) / 2 + z * .15 + up * .35
        P = np.concatenate([P, Q], 1); f += [tuple(i + len(C.V) for i in q) for q in fo]; mt += [5 if leva == 'fuzil' else 6] * len(fo)
    P[..., [0, 2]] -= c[0, [0, 2]]; h = np.radians(rumo); R = np.array([[np.cos(h), -np.sin(h)], [np.sin(h), np.cos(h)]]); W = np.stack([P[..., 0], -P[..., 2]], -1) @ R.T + np.array(onde); W = np.stack([W[..., 0], W[..., 1], P[..., 1] + CHAO], -1).astype(np.float32)
    k = np.arange(total) - comeca; T = W[np.clip(k, 0, n - 1)]; fora = (k < 0) | (k >= n); T[fora] = T[fora] * 0 + np.array([0, -900, -900]) if para is None else T[fora]
    o = fardas.objeto(nome, T[0], f)
    for q in materiais():
        o.data.materials.append(q)
    o.data.polygons.foreach_set('material_index', mt); o.data.polygons.foreach_set('use_smooth', [q < 4 for q in mt]); m = corpo.animada(o, f'{CACHE}/sold-{nome}.pc2', T, 0); m.forward_axis = 'POS_Y'; m.up_axis = 'POS_Z'; q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = 0; return o, dict(M=M, c=c, R=R, onde=np.array(onde), c0=c[0].copy())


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
        if a and a.name.startswith('tunica'):  # da túnica de perto fica só o ombro, que fecha a gola
            import bmesh
            b = bmesh.new(); b.from_mesh(a.data); bmesh.ops.delete(b, geom=[v for v in b.verts if abs(v.co.x) > 1.12 or v.co.y < -1.75], context='VERTS'); b.to_mesh(a.data); b.free(); o.data.materials[0] = a.data.materials[0]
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
        _M.clear(); _M.update(pano=pano('farda-f', (.105, .098, .064)), pele=cz.mat('pele-f', (.30, .19, .135), .55), couro=cz.mat('couro-f', (.035, .023, .015), .5), capa=cz.mat('capacete-f', (.055, .058, .040), .55, .1), lona=cz.mat('lona-f', (.15, .135, .09), .9), ferro=cz.mat('ferro-f', (.03, .031, .033), .4, .6), mad=cz.mat('cunhete-f', (.16, .115, .068), .8))
    return list(_M.values())
