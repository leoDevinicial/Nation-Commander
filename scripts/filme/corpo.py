"""O corpo inteiro andando: esqueleto e pesos CC0 do MakeHuman (`rig.game_engine`), passo de quem manca da perna direita e roupa de pano simulada em cima do corpo em movimento.
Ângulos de quadril, joelho e tornozelo são os da marcha humana medida; o pé de apoio fica preso no chão e é ele que leva o corpo para a frente. Corpo com o alto em +y, frente em +z."""
import json, os, struct
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from pessoa import F, V, bpy

RIG = os.path.join(os.environ.get('ANNY', ''), 'mpfb2', 'rigs', 'standard'); un = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)


def _juntas():
    g, J = '', {}
    for l in open(os.path.join(RIG, '..', '..', '3dobjs', 'base.obj')):
        if l[:2] == 'g ':
            g = l.split()[1]
        elif l[:2] == 'f ' and g.startswith('joint'):
            J.setdefault(g, set()).update(int(a.split('/')[0]) - 1 for a in l.split()[1:])
    return {k: sorted(v) for k, v in J.items()}


class Esqueleto:
    def __init__(s, X):
        r = json.load(open(RIG + '/rig.game_engine.json')); w = json.load(open(RIG + '/weights.game_engine.json')); w = w.get('weights', w); s.X = X; J = _juntas(); s.nomes = []; s.pai = {k: v['parent'] for k, v in r.items()}
        def p(q):
            if q['strategy'] == 'CUBE':
                return X[J[q['cube_name']]].mean(0)
            if q['strategy'] == 'VERTEX':
                return X[q['vertex_index']]
            if q['strategy'] == 'MEAN':
                return X[q['vertex_indices']].mean(0)
            raise ValueError(q['strategy'])
        s.a = {k: p(v['head']) for k, v in r.items()}; s.b = {k: p(v['tail']) for k, v in r.items()}
        def poe(k):
            if k and k not in s.nomes:
                poe(s.pai[k]); s.nomes.append(k)
        for k in r:
            poe(k)
        s.W = np.zeros((len(X), len(s.nomes)), np.float32)
        for k, L in w.items():
            if k in s.nomes and isinstance(L, list):
                for i, q in L:
                    if i < len(X):
                        s.W[i, s.nomes.index(k)] = q
        t = s.W.sum(1, keepdims=True); s.W = np.where(t > 1e-4, s.W / np.maximum(t, 1e-4), 0)

    def matrizes(s, giros, raiz=(0, 0, 0)):
        """`giros`: {osso: rotação 3x3 no espaço do corpo parado}. Devolve por osso (R, t) para levar do repouso à pose."""
        M = {'': (np.eye(3), np.array(raiz, float))}
        for k in s.nomes:
            R, t = M[s.pai[k]]; g = giros.get(k)
            if g is not None:
                a = s.a[k]; t = R @ (a - g @ a) + t; R = R @ g
            M[k] = (R, t)
        return M

    def pele(s, M, X=None, W=None):
        X = s.X if X is None else X; W = s.W if W is None else W; R = np.stack([M[k][0] for k in s.nomes]); t = np.stack([M[k][1] for k in s.nomes]); return np.einsum('ikl,il->ik', (W @ R.reshape(-1, 9)).reshape(-1, 3, 3), X) + W @ t


# comprimento de cada falange (raiz, meio, ponta) e grossura: a malha de origem tem a ponta 25% comprida e a mão toda, 8%. Medida de gente: mão = 10,8% da altura, dedo do meio = 43% da mão
DEDO = dict(thumb=((.96, .88, .84), 1.05), index=((.92, .90, .78), 1.06), middle=((.90, .88, .77), 1.06), ring=((.91, .89, .77), 1.06), pinky=((.95, .95, .82), 1.05))


def dedos_de_gente(X):
    """Encurta os dedos osso a osso, a partir do nó, e engrossa de leve; as juntas vão junto. Vale para todo mundo (chamado por `pessoa.forma`)."""
    E = Esqueleto(X); r = json.load(open(RIG + '/rig.game_engine.json')); J = _juntas(); D = np.zeros_like(X); alvo = {}
    for l in 'lr':
        for q, (S, g) in DEDO.items():
            novo = E.a[f'{q}_01_{l}'].copy()
            for i, s in enumerate(S):
                k = f'{q}_0{i + 1}_{l}'; a, b = E.a[k], E.b[k]; e = un(b - a); M = np.eye(3) * g + np.outer(e, e) * (s - g); w = E.W[:, E.nomes.index(k)]; m = w > 0; D[m] += w[m, None] * ((X[m] - a) @ M.T + novo - X[m]); alvo[k, 'head'] = novo - a; novo = novo + M @ (b - a); alvo[k, 'tail'] = novo - b
    Y = X + D
    for (k, lado), d in alvo.items():
        q = r[k][lado]
        if q['strategy'] == 'CUBE':
            i = J[q['cube_name']]; Y[i] = X[i] + d
    return Y


def rot(eixo, graus):
    a = np.radians(graus); u = un(np.array(eixo, float)); K = np.array([[0, -u[2], u[1]], [u[2], 0, -u[0]], [-u[1], u[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def _curva(p):
    x, y = np.array(p, float).T; x = np.r_[x - 100, x, x + 100]; y = np.r_[y, y, y]; x, i = np.unique(x, return_index=True); return PchipInterpolator(x, y[i])


QUADRIL = _curva([(0, 27), (12, 24), (30, 6), (48, -11), (55, -9), (65, 6), (76, 24), (88, 31), (97, 28)]); JOELHO = _curva([(0, 4), (14, 19), (28, 10), (42, 5), (52, 16), (62, 40), (72, 60), (82, 42), (92, 10), (98, 3)]); TORNO = _curva([(0, 1), (7, -6), (18, 1), (42, 11), (52, 2), (62, -17), (74, -2), (86, 1), (96, 2)])


def andar(E, n, fps=24, passo=1.06, semente=4, mala=True, quieto=0):
    """n quadros andando em +z, sem deslizar. `passo`: segundos do ciclo inteiro. Devolve as matrizes por quadro."""
    if quieto:  # do corpo parado, como a roupa foi cortada, até o primeiro passo
        from scipy.spatial.transform import Rotation as Ro, Slerp
    # mãos soltas: dedos na linha do antebraço e meio fechados; a da mala fecha na alça
    hm = {}; ei = {}; palma = {}; ante = {}; junta = {}
    for l in 'lr':
        fr = un(E.a['middle_01_' + l] - E.a['hand_' + l]); br = un(E.a['hand_' + l] - E.a['lowerarm_' + l]); lat = un(E.a['index_01_' + l] - E.a['pinky_01_' + l]); nn = np.cross(fr, lat); nn = un(nn * (-1 if l == 'r' else 1)); c_ = np.cross(fr, br); hm[l] = rot(c_, np.degrees(np.arctan2(np.linalg.norm(c_), fr @ br)) * .92); palma[l] = hm[l] @ nn; ante[l] = br
        for q in ('index', 'middle', 'ring', 'pinky'):
            j = un(E.b[f'{q}_01_{l}'] - E.a[f'{q}_01_{l}']); j = j - nn * (j @ nn); w_ = un(E.b['middle_01_' + l] - E.a['middle_01_' + l]); w_ = w_ - nn * (w_ @ nn); junta[f'{q}_01_{l}'] = rot(nn, .75 * np.degrees(np.arctan2(np.cross(j, w_) @ nn, j @ w_)))
            for a in ('01', '02', '03'):
                ei[f'{q}_{a}_{l}'] = un(np.cross(un(E.b[f'{q}_{a}_{l}'] - E.a[f'{q}_{a}_{l}']), nn))
    f = (np.arange(n + 24) - 12) / fps / passo; r = np.random.default_rng(semente); lento = lambda k, a: a * np.sin(2 * np.pi * (f * k + r.random())) ; G = []; ap = .56  # a direita apoia menos tempo
    def dobra(u, dentro):  # o ciclo da direita anda mais depressa no apoio
        u = u % 1 * 100; return np.interp(u, [0, 60 * dentro, 100], [0, 60, 100])
    e, d = dobra(f, 1.08), dobra(f + .52, .90)
    for i in range(len(f)):
        g = {}; x, z, y = (1, 0, 0), (0, 0, 1), (0, 1, 0); fe, fd = f[i], f[i] + .52
        for lado, u, kq, kj, ks in (('l', e[i], 1., 1., 1), ('r', d[i], .84, .66, -1)):
            q, j, t = QUADRIL(u) * kq, JOELHO(u) * kj + (3 if lado == 'r' else 0), TORNO(u) * (1 if lado == 'l' else .7); g['thigh_' + lado] = rot(x, -q) @ rot(z, -ks * 5.5) @ rot(y, ks * 5); g['calf_' + lado] = rot(x, j); g['foot_' + lado] = rot(x, -t + (q * 0)); g['ball_' + lado] = rot(x, -np.interp(u, [40, 56, 64, 70], [0, 24, 10, 0]))
        c = 2 * np.pi * fe; manca = .5 + .5 * np.cos(2 * np.pi * (fd - .22)); g['pelvis'] = rot(y, 4.5 * np.sin(c + 1.35)) @ rot(z, -2.4 * np.sin(c + .2) - 2.0 * manca ** 2) @ rot(x, 3.5 + 1.2 * np.cos(2 * c))
        g['spine_01'] = rot(y, -3. * np.sin(c + 1.35)) @ rot(z, 2.2 * np.sin(c + .2) - 1.5 * manca ** 2); g['spine_02'] = rot(y, -4.2 * np.sin(c + 1.25)) @ rot(x, 3.5 + 1.0 * np.cos(2 * c + .5)); g['spine_03'] = rot(y, -2. * np.sin(c + 1.15)) @ rot(z, 2.6 * manca ** 2 + .8) @ rot(x, 2.0); g['neck_01'] = rot(y, 2.6 * np.sin(c + 1.2)) @ rot(x, 3 + lento(.23, 1.2)[i]); g['head'] = rot(y, 2.2 * np.sin(c + 1.1) + lento(.17, 2.)[i]) @ rot(x, -2.5 + 1.2 * np.cos(2 * c + 1.) + lento(.31, 1.2)[i]) @ rot(z, -1.4 * manca ** 2)
        s = np.sin(c + 1.25)
        # braços: a direita leva a mala e quase não balança; a esquerda solta, cotovelo atrasado
        g['upperarm_l'] = rot(x, -(13 * -s - 7)) @ rot(z, 1.) ; g['lowerarm_l'] = rot(x, 27 - (9 * np.sin(c + 1.25 + np.pi - .45))); g['hand_l'] = rot(x, -4 + 4 * np.sin(c + .2)) @ hm['l']
        g['upperarm_r'] = rot(x, -(3.0 * s - 3)) @ rot(z, -4.5); g['hand_r'] = hm['r']; g['lowerarm_r'] = rot(x, 38 - 2 * s); g['clavicle_r'] = rot(z, 2.5)
        for k, v in ei.items():
            q, a, l = k.split('_'); g[k] = junta.get(k, np.eye(3)) @ rot(v, {'01': 64, '02': 86, '03': 52}[a] if l == 'r' and mala else {'01': 9, '02': 20, '03': 9}[a] + 3 * ('index', 'middle', 'ring', 'pinky').index(q))
        G.append(g)
    # a palma vira para a coxa: o antebraço gira metade, o pulso a outra metade
    for l, k in (('l', 1), ('r', -1)):
        meio = G[len(G) // 2]; R = E.matrizes({q: v for q, v in meio.items() if q[:4] != 'hand'})['lowerarm_' + l][0]; alvo = R.T @ np.array([-k, 0, -.25 if l == 'l' else 0.]); e_ = ante[l]; p0 = palma[l] - e_ * (palma[l] @ e_); p1 = alvo - e_ * (alvo @ e_); a = np.degrees(np.arctan2(np.cross(p0, p1) @ e_, p0 @ p1)); print('giro da mão', l, round(a))
        for g in G:
            g['lowerarm_' + l] = g['lowerarm_' + l] @ rot(e_, a * .5); g['hand_' + l] = rot(e_, a * .5) @ g['hand_' + l]
    # pé de apoio no chão: o deslocamento do corpo é o contrário do que o pé faria no ar
    sola = {l: np.where((E.W[:, E.nomes.index('foot_' + l)] + E.W[:, E.nomes.index('ball_' + l)] > .8) & (E.X[:, 1] < E.X[:, 1].min() + .25))[0] for l in 'lr'}; P = {}; M0 = [E.matrizes(g) for g in G]
    for l in 'lr':
        P[l] = np.stack([E.pele(M, E.X[sola[l]], E.W[sola[l]]) for M in M0])
    baixo = np.minimum(P['l'][..., 1].min(1), P['r'][..., 1].min(1)); H = {l: P[l][..., 1].min(1) for l in 'lr'}; dx = np.zeros((len(f), 3))
    for i in range(1, len(f)):
        v = np.zeros(3); t = 0
        for l in 'lr':
            y = P[l][i, :, 1]; w = np.exp(-(y - baixo[i]) / .05) + np.exp(-(P[l][i - 1, :, 1] - baixo[i - 1]) / .05); v += ((P[l][i - 1] - P[l][i]) * w[:, None]).sum(0); t += w.sum()
        dx[i] = v / t
    p = np.cumsum(dx, 0); p[:, 2] = gaussian_filter1d(p[:, 2], .8); p[:, 0] = gaussian_filter1d(p[:, 0], 1.6); p[:, 1] = -gaussian_filter1d(baixo, .7) ; p -= [p[12, 0], 0, p[12, 2]]; q = [E.matrizes(g, a) for g, a in zip(G[12:], p[12:])][:n]
    if quieto:
        S = {k: Slerp([0, 1], Ro.from_matrix(np.stack([np.eye(3), G[12][k]]))) for k in G[12]}; y0 = -E.X[:, 1].min(); q = [E.matrizes({k: a([u])[0].as_matrix() for k, a in S.items()}, (0, y0 * (1 - u) + p[12, 1] * u, 0)) for u in (.5 - .5 * np.cos(np.linspace(0, np.pi, quieto)))] + q
    return q, p[12:12 + n]


def pc2(arq, q):
    """Uma malha quadro a quadro, para o Blender ler (MESH_CACHE)."""
    q = np.asarray(q, np.float32)
    with open(arq, 'wb') as f:
        f.write(b'POINTCACHE2\0' + struct.pack('<iiffi', 1, q.shape[1], 0., 1., q.shape[0]) + q.tobytes())


def animada(o, arq, q, ini=1):
    pc2(arq, q); m = o.modifiers.new('anda', 'MESH_CACHE'); m.cache_format = 'PC2'; m.filepath = arq; m.frame_start = ini; m.forward_axis = 'POS_Y'; m.up_axis = 'POS_Z'; return m


if __name__ == '__main__':
    import sys
    from PIL import Image, ImageDraw
    from elenco import ELENCO
    from pessoa import forma
    X = forma(ELENCO['alarcon']); E = Esqueleto(X); print({k: np.round(E.a[k], 2).tolist() for k in ('pelvis', 'thigh_l', 'calf_l', 'foot_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'neck_01', 'head')}, X[:13380].min(0), X[:13380].max(0)); n = 48; M, p = andar(E, n); print('andou', p[-1], 'velocidade m/s', p[-1][2] / 10 / (n / 24)); im = Image.new('RGB', (1280, 720), (240, 240, 240)); d = ImageDraw.Draw(im); fs = [[i for i, _ in f] for f in F['body']][::3]; B = sorted({i for f in fs for i in f})
    for k in range(12):
        Y = E.pele(M[k * 3])
        for lin, (a, s) in enumerate(((2, 1), (0, 1))):
            cx = 55 + k * 106 - (Y[:, 2].mean() * 17 if a == 2 else 0); q = np.stack([cx + Y[:, a] * 17, 350 + lin * 360 - Y[:, 1] * 17 + X[:13380, 1].min() * 0], -1)
            for i in B:
                d.point(tuple(q[i]), fill=(40, 60, 90))
            d.line((cx - 50, 350 + lin * 360, cx + 60, 350 + lin * 360), fill=(200, 60, 60))
    im.save(sys.argv[1])
