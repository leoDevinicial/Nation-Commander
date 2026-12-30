"""Movimento de gente de verdade no corpo dos personagens: captura do laboratório da Carnegie Mellon (mocap.cs.cmu.edu, livre para copiar, modificar e redistribuir), na versão já limpa que o dm_control distribui.
`python gesto.py separa` tira do arquivo grande (MOCAP) só os trechos de `TRECHOS` e guarda em assets/filme/movimento/; `veste(E, nome)` leva o trecho para o esqueleto de `corpo.py`. Corpo com o alto em +y, frente em +z."""
import json, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as Ro, Slerp
from corpo import Esqueleto, rot, un

PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'filme', 'movimento'); DT = .03
TRECHOS = ('CMU_035_29', 'CMU_035_01', 'CMU_035_26', 'CMU_035_22', 'CMU_035_23', 'CMU_008_08', 'CMU_008_02', 'CMU_007_01', 'CMU_007_09', 'CMU_008_09', 'CMU_016_21', ('CMU_014_20', 30.), ('CMU_040_10', 26.))  # os que o filme usa (e até que segundo)
OSSOS = 'root lfemur ltibia lfoot ltoes rhipjoint rfemur rtibia rfoot rtoes lowerback upperback thorax lowerneck upperneck head nariz lclavicle lhumerus lradius lwrist lhand lfingers lthumb rclavicle rhumerus rradius rwrist rhand rfingers rthumb'.split(); I = OSSOS.index
MUNDO = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # de z para cima a y para cima


def bruto(nome):
    """(posições em metros, rotações) de cada osso, por quadro da captura."""
    p = f'{PASTA}/{nome}.npz'
    if os.path.exists(p):
        d = np.load(p); return d['P'].astype(float), d['Q'].astype(float)
    import h5py
    w = h5py.File(os.environ['MOCAP'], 'r')[nome]['walkers/walker_0']; return w['body_positions'][:].T.reshape(-1, 31, 3), w['body_quaternions'][:].T.reshape(-1, 31, 4)


def separa():
    """Os trechos usados, pequenos, para dentro do repositório: o arquivo inteiro tem quase 500 MB."""
    import h5py
    f = h5py.File(os.environ['MOCAP'], 'r'); os.makedirs(PASTA, exist_ok=True)
    for t in TRECHOS:
        t, fim = (t, 1e9) if isinstance(t, str) else t; w = f[t]['walkers/walker_0']; n = int(min(w['body_positions'].shape[1], fim / DT)); np.savez_compressed(f'{PASTA}/{t}.npz', P=w['body_positions'][:, :n].T.reshape(n, 31, 3).astype(np.float32), Q=w['body_quaternions'][:, :n].T.reshape(n, 31, 4).astype(np.float32)); print(t, n, os.path.getsize(f'{PASTA}/{t}.npz') // 1024, 'KB')


def quadro_de(a, b):
    """Base (a, b tornado perpendicular, a x b), por linha."""
    a = un(a); b = un(b - a * (a * b).sum(-1, keepdims=True)); return np.stack([a, b, np.cross(a, b)], -1)


def meu_eixo(E):
    """Em cada osso meu parado: direção e eixo da dobra, com o mesmo sentido dos da captura."""
    X = np.array([1., 0, 0]); r = {}
    for l in 'lr':
        co, jo, to, ba, om, ct, pu = (E.a[k + l] for k in ('thigh_', 'calf_', 'foot_', 'ball_', 'upperarm_', 'lowerarm_', 'hand_')); r['thigh_' + l] = (jo - co, X); r['calf_' + l] = (to - jo, X); r['foot_' + l] = (np.array([ba[0] - to[0], 0, ba[2] - to[2]]), X)
        fr = un(E.a['middle_01_' + l] - pu); lat = un(E.a['index_01_' + l] - E.a['pinky_01_' + l]); nn = un(np.cross(fr, lat)) * (-1 if l == 'r' else 1)
        # MakeHuman: palma para dentro do corpo na pose de repouso
        d = un(np.cross(ct - om, pu - ct)); q = un(np.cross(fr, nn)); d = d if d @ q > 0 else -d; r['upperarm_' + l] = (ct - om, d); r['lowerarm_' + l] = (pu - ct, d); r['hand_' + l] = (fr, q)
    return r


def global_de(E, nome, ini=0., fim=None, fps=24, vel=1.):
    """Rotação de cada osso meu no mundo, por quadro do filme, e o caminho da bacia em metros. O trecho sai andando para +z."""
    P, Q = bruto(nome); t = np.arange(len(P)) * DT; fim = t[-1] if fim is None else min(fim, t[-1]); T = np.arange(ini, fim + 1e-6, vel / fps); P = P @ MUNDO.T; W = [Ro.from_matrix(MUNDO @ Ro.from_quat(Q[:, i][:, [1, 2, 3, 0]]).as_matrix()) for i in range(31)]
    P = gaussian_filter1d(P, .8, axis=0); p = np.stack([np.interp(T, t, P[:, 0, k]) for k in range(3)], -1); R = [Slerp(t, w)(T).as_matrix() for w in W]
    d = p[-1] - p[0]; f = R[0][:, :, 2].mean(0) if np.hypot(d[0], d[2]) < .8 else d; g = rot((0, 1, 0), -np.degrees(np.arctan2(f[0], f[2]))); p = (p - p[0] * [1, 0, 1]) @ g.T; R = [g @ r for r in R]; B = np.array([0., -1, 0]); X = np.array([1., 0, 0]); eu = meu_eixo(E); G = {}
    def leva(k, r, a, b=X):
        G[k] = np.einsum('nij,jk->nik', r, quadro_de(a, b) @ quadro_de(*eu[k]).T)
    for l in 'lr':
        leva('thigh_' + l, R[I(l + 'femur')], B); leva('calf_' + l, R[I(l + 'tibia')], B); r = R[I(l + 'foot')]
        # a sola chata é a do apoio: o pé com menos movimento define o zero
        q = np.linalg.norm(np.diff(P[:, I(l + 'toes')], axis=0), axis=1); para = np.where(q < np.percentile(q, 25))[0] * DT; para = para[(para > ini) & (para < fim)]; j = np.unique(np.clip(((para - ini) * fps / vel).astype(int), 0, len(T) - 1)) if len(para) else np.arange(len(T)); a = np.median(np.arcsin(np.clip(-(r @ B)[j, 1], -1, 1))); leva('foot_' + l, r, rot(X, np.degrees(a)) @ B if abs((r[j[0]] @ rot(X, np.degrees(a)) @ B)[1]) < abs((r[j[0]] @ rot(X, -np.degrees(a)) @ B)[1]) else rot(X, -np.degrees(a)) @ B); G['ball_' + l] = np.einsum('nij,njk->nik', G['foot_' + l], np.stack([rot(X, np.degrees(-v)) for v in np.clip(_dobra(R[I(l + 'toes')], r), -.7, .1)]))
        leva('upperarm_' + l, R[I(l + 'humerus')], B); leva('lowerarm_' + l, R[I(l + 'radius')], B); leva('hand_' + l, R[I(l + 'hand')], B); c = Ro.from_matrix(np.einsum('nji,njk->nik', R[I('thorax')], R[I(l + 'clavicle')])).as_rotvec() * .7; G['clavicle_' + l] = R[I('thorax')] @ Ro.from_rotvec(c).as_matrix()
        # a mão solta: a captura quase não a vê (treme e abre). Ela segue o antebraço, com a palma para a coxa e um pouco para trás
        an = np.einsum('nij,j->ni', R[I(l + 'radius')], B); to = R[I('thorax')]; m_ = to @ np.array([-1. if l == 'l' else 1., 0, 0]); tr = to @ np.array([0, 0, -1.]); fr = np.einsum('nij,j->ni', R[I(l + 'hand')], B); fr = an + .30 * np.stack([gaussian_filter1d(fr[:, j] - an[:, j], 2.) for j in range(3)], -1); fr /= np.linalg.norm(fr, axis=1, keepdims=True); pa = m_ * .9 + tr * .42; pa -= (pa * fr).sum(1, keepdims=True) * fr; pa /= np.linalg.norm(pa, axis=1, keepdims=True) + 1e-9
        G['hand_' + l] = np.stack([quadro_de(f, np.cross(f, q)) @ quadro_de(*eu['hand_' + l]).T for f, q in zip(fr, pa)])
    for k, b in (('pelvis', 'root'), ('spine_01', 'lowerback'), ('spine_02', 'upperback'), ('spine_03', 'thorax'), ('neck_01', 'upperneck'), ('head', 'head')):
        G[k] = R[I(b)]
    return G, p, dict(perna=float(np.linalg.norm(P[0, I('lfemur')] - P[0, I('ltibia')]) + np.linalg.norm(P[0, I('ltibia')] - P[0, I('lfoot')])))


def prolonga(G, p, n, mistura=9):
    """O trecho com n quadros: volta para o instante de mesma pose e mesma passada, com os dois misturados na emenda."""
    curto = len(p) < 45; mistura = 6 if curto else mistura; vao = 14 if curto else 18; m = len(p); ks = [k for k in G if k[:4] in ('thig', 'calf', 'uppe', 'spin')]; Z = np.concatenate([G[k].reshape(m, -1) for k in ks], 1); V = np.gradient(Z, axis=0) * 6; Z = np.concatenate([Z, V], 1); v = np.gradient(p, axis=0)
    while len(p) < n:
        m = len(p); b0 = m - mistura - 1; c = [(np.linalg.norm(Z[a] - Z[b]) + .002 * (m - b) - .001 * (b - a), a, b) for b in range(max(0, b0 - 26), b0 + 1) for a in range(1 if curto else 2, b - vao) if a < len(Z)]; _, a, b = min(c); w = (.5 - .5 * np.cos(np.linspace(0, np.pi, mistura))); H = {}
        for k in G:
            A, B = G[k][b:b + mistura], G[k][a:a + mistura]; d = Ro.from_matrix(np.einsum('nji,njk->nik', A, B)).as_rotvec(); H[k] = np.concatenate([G[k][:b], A @ Ro.from_rotvec(d * w[:, None]).as_matrix(), G[k][a + mistura:]])
        vm = v[b:b + mistura] * (1 - w[:, None]) + v[a:a + mistura] * w[:, None]; v = np.concatenate([v[:b], vm, v[a + mistura:]]); y = np.concatenate([p[:b, 1], p[b:b + mistura, 1] * (1 - w) + p[a:a + mistura, 1] * w, p[a + mistura:, 1]]); Z = np.concatenate([Z[:b + mistura], Z[a + mistura:]]); G = H; p = np.cumsum(v, 0); p[:, 1] = y
    return {k: q[:n] for k, q in G.items()}, p[:n]


def _dobra(a, b):
    r = np.einsum('nji,njk->nik', b, a); return Ro.from_matrix(r).as_rotvec()[:, 0]


def locais(E, G, n):
    """Do mundo para o giro de cada osso sobre o pai."""
    S = []
    for i in range(n):
        g, M = {}, {'': np.eye(3)}
        for k in E.nomes:
            pai = M[E.pai[k]]
            if k in G:
                g[k] = pai.T @ G[k][i]; M[k] = G[k][i]
            else:
                M[k] = pai
        S.append(g)
    return S


def veste(E, nome, ini=0., fim=None, vel=1., mexe=None, fps=24, dedos=None, dura=None, pronto=None, segue_pe=False):
    """Matrizes por quadro e o caminho. `mexe(i, u, g)`: ajuste por cima do gesto (g = giros locais). `dedos`: {'l': (raiz, meio, ponta), 'r': ...} em graus."""
    G, p, inf = global_de(E, nome, ini, fim, fps, vel)
    if dura:
        G, p = prolonga(G, p, dura)
    if pronto:
        G, p = pronto(G, p)
    n = len(p); g = locais(E, G, n); perna = np.linalg.norm(E.a['thigh_l'] - E.a['calf_l']) + np.linalg.norm(E.a['calf_l'] - E.a['foot_l']); esc = perna / inf['perna']; F = fecha(E, dedos or {})
    for i, q in enumerate(g):
        for l in 'lr':  # quase todo o giro da mão acontece no antebraço, e o pulso não passa do que um pulso dobra
            h = Ro.from_matrix(q['hand_' + l]).as_rotvec(); e = un(E.a['hand_' + l] - E.a['lowerarm_' + l]); tw = h @ e; q['lowerarm_' + l] = q['lowerarm_' + l] @ rot(e, np.degrees(np.clip(tw, -1.9, 1.9) * .82)); h2 = Ro.from_matrix(rot(e, -np.degrees(np.clip(tw, -1.9, 1.9) * .82)) @ q['hand_' + l]).as_rotvec(); m = np.linalg.norm(h2); q['hand_' + l] = Ro.from_rotvec(h2 * min(1, .75 / max(m, 1e-6))).as_matrix()
        q.update(F)
        if mexe:
            mexe(i, i / max(1, n - 1), q)
    return planta(E, g, p * esc) if segue_pe else pisa(E, g, p * esc)


def pisadas(E, M):
    """Instantes (em quadros) em que cada calcanhar chega ao chão."""
    r = []
    for l in 'lr':
        s = np.where((E.W[:, E.nomes.index('foot_' + l)] > .8) & (E.X[:, 1] < E.X[:, 1].min() + .3))[0]; h = np.array([E.pele(m, E.X[s], E.W[s])[:, 1].min() for m in M]); no = h < h.min() + .22; r += [(i, l) for i in range(1, len(M)) if no[i] and not no[max(0, i - 4):i].any()]
    return sorted(r)


def manca(E, n, quieto=0):
    """Alarcón: o andar de um homem de verdade (CMU_035_29), com a perna direita ferida e a mala na mão direita."""
    def tempo(G, p):  # sobre a perna ruim ele fica menos tempo
        m = len(p); z = np.array([(g[:, 2, 1]) for g in (G['thigh_r'], G['thigh_l'])]); apoio = ((G['calf_r'] @ [0, 1, 0])[:, 1] > .9) & (np.gradient(np.arcsin(np.clip(z[0], -1, 1))) > 0); ritmo = 1 + .13 * gaussian_filter1d(np.where(apoio, 1., -.55), 3); u = np.r_[0, np.cumsum(ritmo)[:-1]]; u = u[u < m - 1]; q = {}
        for k in G:
            q[k] = Slerp(np.arange(m), Ro.from_matrix(G[k]))(u).as_matrix()
        return q, np.stack([np.interp(u, np.arange(m), p[:, j]) for j in range(3)], -1)
    pena = []
    def mexe(i, u, g):
        d = pena[i]; g['spine_01'] = g['spine_01'] @ rot((0, 0, 1), 1.6 - 2.2 * d); g['spine_03'] = g['spine_03'] @ rot((0, 0, 1), .8 + 1.2 * d); g['calf_r'] = Ro.from_rotvec(Ro.from_matrix(g['calf_r']).as_rotvec() * .90).as_matrix(); g['neck_01'] = g['neck_01'] @ rot((1, 0, 0), -5)
    G, p, inf = global_de(E, 'CMU_035_29'); G, p = tempo(*prolonga(G, p, n + 24)); eu = meu_eixo(E); bal = G['spine_03'][:, 0, 2]; bal = (bal - bal.mean()) / (np.abs(bal - bal.mean()).max() + 1e-6)
    for k in ('upperarm_l', 'lowerarm_l', 'hand_l'):
        G[k] = rot((0, 0, 1), -7) @ G[k]
    for k, d, b in (('upperarm_r', (-.13, -.99, .02), (-1, 0, -.35)), ('lowerarm_r', (-.02, -.985, .17), (-1, 0, -.35)), ('hand_r', (0, -1, .05), (0, 0, 1.))):  # a mala puxa o braço para baixo: ele quase não balança
        A = quadro_de(np.array(d, float), np.array(b, float)) @ quadro_de(*eu[k]).T; G[k] = np.stack([rot((1, 0, 0), 3.2 * v) @ A for v in bal])
    pena[:] = gaussian_filter1d(((G['calf_r'] @ [0, 1, 0])[:, 1] > .93).astype(float) * (G['thigh_r'][:, 2, 1] > -.25), 2.5)
    def usa(*_):
        return {k: v[:n] for k, v in G.items()}, p[:n]
    M, c = veste(E, 'CMU_035_29', segue_pe=True, mexe=mexe, pronto=usa, dedos={'l': (12, 26, 14), 'r': (62, 84, 48)})
    if quieto:  # do corpo parado, como a roupa foi cortada, até o primeiro quadro
        y0 = -E.X[:, 1].min(); K = E.nomes; S = {}
        for k in K:
            pai = E.pai[k]; a = M[0][k][0] if not pai else M[0][pai][0].T @ M[0][k][0]; S[k] = Ro.from_matrix(a).as_rotvec()
        fim = M[0]['pelvis'][0] @ E.a['pelvis'] + M[0]['pelvis'][1] - E.a['pelvis'] - [0, y0, 0]; Q = []
        for u in .5 - .5 * np.cos(np.linspace(0, np.pi, quieto)):
            m = E.matrizes({k: Ro.from_rotvec(v * u).as_matrix() for k, v in S.items()}); t = m['pelvis'][0] @ E.a['pelvis'] + m['pelvis'][1] - E.a['pelvis']; d = np.array([0, y0, 0]) + fim * u - t; Q.append({k: (a, b + d) for k, (a, b) in m.items()})
        M = Q + M
    return M, c


def fecha(E, D):
    """Dedos: raiz, meio e ponta em graus."""
    r = {}
    for l in 'lr':
        a = D.get(l, (12, 24, 12)); pu = E.a['hand_' + l]; fr = un(E.a['middle_01_' + l] - pu); lat = un(E.a['index_01_' + l] - E.a['pinky_01_' + l]); nn = un(np.cross(fr, lat)) * (-1 if l == 'r' else 1)
        for k, q in enumerate(('index', 'middle', 'ring', 'pinky')):
            for s, j in zip(a, ('01', '02', '03')):
                e = un(E.b[f'{q}_{j}_{l}'] - E.a[f'{q}_{j}_{l}']); r[f'{q}_{j}_{l}'] = rot(np.cross(e, nn), s + (3 * k if s < 40 else 0))
            e = E.b[f'{q}_01_{l}'] - E.a[f'{q}_01_{l}']; m = E.b['middle_01_' + l] - E.a['middle_01_' + l]; e, m = (un(v - (v @ nn) * nn) for v in (e, m)); r[f'{q}_01_{l}'] = rot(nn, .8 * np.degrees(np.arctan2(np.cross(e, m) @ nn, e @ m))) @ r[f'{q}_01_{l}']  # em repouso os dedos se encostam: a malha parada os tem em leque
    return r


def leva_mao(E, m, eu, l, onde, dedos, palma, polo):
    """Põe a mão num ponto do mundo sem desmontar o corpo: o cotovelo dobra para o lado de `polo`, o ombro acompanha um pouco. Muda as matrizes `m`."""
    ua, la, ha = 'upperarm_' + l, 'lowerarm_' + l, 'hand_' + l; velha = m[ha]; S = m[ua][0] @ E.a[ua] + m[ua][1]; L1, L2 = np.linalg.norm(E.a[la] - E.a[ua]), np.linalg.norm(E.a[ha] - E.a[la]); d = onde - S; D = np.linalg.norm(d); u = d / D; D = np.clip(D, abs(L1 - L2) + .1, (L1 + L2) * .992); c = (L1 ** 2 + D ** 2 - L2 ** 2) / (2 * L1 * D); q = polo - (polo @ u) * u; q = un(q); J = S + u * L1 * c + q * L1 * np.sqrt(max(0, 1 - c * c)); H = S + u * D; ex = un(np.cross(J - S, H - J)); de = un(dedos); br = un(H - J); an = np.arccos(np.clip(de @ br, -1, 1)); de = un(br + un(de - (de @ br) * br) * np.tan(min(an, .60))) if an > .60 else de; pa = palma - (palma @ de) * de; Rh = quadro_de(de, np.cross(de, un(pa))) @ quadro_de(*eu[ha]).T
    Ru = quadro_de(J - S, ex) @ quadro_de(*eu[ua]).T; Rl = quadro_de(H - J, ex) @ quadro_de(*eu[la]).T; e = un(H - J); g = Ro.from_matrix(Rh @ Rl.T).as_rotvec(); Rl = Ro.from_rotvec(e * np.clip(g @ e, -1.6, 1.6) * .55).as_matrix() @ Rl
    for k, R, P in ((ua, Ru, S), (la, Rl, J), (ha, Rh, H)):
        m[k] = (R, P - R @ E.a[k])
    A = m[ha][0] @ velha[0].T; t = m[ha][1] - A @ velha[1]
    for k in E.nomes:
        if k.endswith('_' + l) and k.split('_')[0] in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            m[k] = (A @ m[k][0], A @ m[k][1] + t)


def pisa(E, G, p):
    """O corpo anda pelo caminho gravado, sem tranco; o pé que apoia fica onde pisou e é a perna que se dobra para isso (duas juntas, quadril e joelho)."""
    n = len(G); M = [E.matrizes(g) for g in G]; rz = np.array([m['pelvis'][0] @ E.a['pelvis'] + m['pelvis'][1] for m in M]); c = np.stack([gaussian_filter1d(p[:, j], 1.1, mode='nearest') for j in range(3)], -1); c[:, [0, 2]] -= c[0, [0, 2]]; D = c - rz; eu = meu_eixo(E); pe = {}; baixo = []
    for l in 'lr':
        s = np.where((E.W[:, E.nomes.index('foot_' + l)] + E.W[:, E.nomes.index('ball_' + l)] > .8) & (E.X[:, 1] < E.X[:, 1].min() + .25))[0]; S = np.stack([E.pele(m, E.X[s], E.W[s]) for m in M]) + D[:, None]; B = np.array([m['ball_' + l][0] @ E.a['ball_' + l] + m['ball_' + l][1] for m in M]) + D; pe[l] = [S[..., 1].min(1), B]; baixo.append(pe[l][0])
    chao = np.percentile(np.minimum(*baixo), 18)
    for l in 'lr':
        h, B = pe[l]; h = h - chao; v = np.linalg.norm(np.gradient(gaussian_filter1d(B[:, [0, 2]], .7, axis=0), axis=0), axis=1); vc = np.linalg.norm(np.gradient(c[:, [0, 2]], axis=0), axis=1).mean(); no = (h < .75) & (v < max(.10, .38 * vc)); no = np.convolve(np.r_[no[:1], no, no[-1:]].astype(int), [1, 1, 1], 'valid') >= 2; T = np.zeros((n, 3)); feito = np.zeros(n, bool); i = 0
        while i < n:
            if no[i]:
                j = i
                while j < n and no[j]:
                    j += 1
                m_ = B[i:j].mean(0); T[i:j, 0], T[i:j, 2], T[i:j, 1] = m_[0] - B[i:j, 0], m_[2] - B[i:j, 2], -h[i:j]; feito[i:j] = True; i = j
            else:
                i += 1
        k = np.where(feito)[0]
        if len(k):
            for j in range(3):  # no ar, a correção passa de uma pisada para a outra
                T[:, j] = np.interp(np.arange(n), k, T[k, j])
        T[:, 1] = np.maximum(T[:, 1], -h); T = np.stack([gaussian_filter1d(T[:, j], .8, mode='nearest') for j in range(3)], -1); pe[l].append(T)
    for i, m in enumerate(M):
        for k in m:
            m[k] = (m[k][0], m[k][1] + D[i] - [0, chao, 0])
        for l in 'lr':
            co, jo, to, ba = (k + l for k in ('thigh_', 'calf_', 'foot_', 'ball_')); H = m[co][0] @ E.a[co] + m[co][1]; K = m[jo][0] @ E.a[jo] + m[jo][1]; A = m[to][0] @ E.a[to] + m[to][1]; alvo = A + pe[l][2][i]; L1, L2 = np.linalg.norm(E.a[jo] - E.a[co]), np.linalg.norm(E.a[to] - E.a[jo]); d = alvo - H; q = np.linalg.norm(d); u = d / q; q = min(q, (L1 + L2) * .997); alvo2 = H + u * q; a = (L1 ** 2 + q ** 2 - L2 ** 2) / (2 * L1 * q); lado = K - H - ((K - H) @ u) * u; fr = m['pelvis'][0] @ np.array([0, 0, 1.]); fr = fr - (fr @ u) * u; lado = un(lado + un(fr) * .12); J = H + u * L1 * a + lado * L1 * np.sqrt(max(0, 1 - a * a))
            for k, P0, P1, V0, V1 in ((co, H, J, H, K), (jo, J, alvo2, K, A)):
                x, y = un(V1 - V0), un(P1 - P0); w = np.cross(x, y); s = np.linalg.norm(w); R = (rot(w, np.degrees(np.arctan2(s, x @ y))) if s > 1e-7 else np.eye(3)) @ m[k][0]; m[k] = (R, P0 - R @ E.a[k])
            t_ = alvo2 - A
            for k in (to, ba):
                m[k] = (m[k][0], m[k][1] + t_)
    return M, c - [0, chao, 0]


def pesa(alvo, w=12., z=.55, fps=24, sub=12):
    """Coisa carregada: vai atrás do ponto que o corpo pede como massa presa por mola, então afunda na pisada e chega depois."""
    a = np.stack([gaussian_filter1d(alvo[:, j], .6) for j in range(alvo.shape[1])], -1); n = len(a); h = 1 / fps / sub; T = np.arange((n - 1) * sub + 1) / sub; A = np.stack([np.interp(T, np.arange(n), a[:, j]) for j in range(a.shape[1])], -1); V = np.gradient(A, h, axis=0); V = gaussian_filter1d(V, sub * .8, axis=0); x, v = A[0].copy(), V[0].copy(); r = [x.copy()]
    for i in range(1, len(T)):
        v = v + (w * w * (A[i] - x) + 2 * z * w * (V[i] - v)) * h; x = x + v * h; i % sub == 0 and r.append(x.copy())
    return np.array(r)


def planta(E, G, p):
    """O pé que apoia não escorrega nem afunda: o corpo segue o pé; no ar (corrida), segue o caminho gravado."""
    M0 = [E.matrizes(g) for g in G]; n = len(G); P = {}
    for l in 'lr':
        s = np.where((E.W[:, E.nomes.index('foot_' + l)] + E.W[:, E.nomes.index('ball_' + l)] > .8) & (E.X[:, 1] < E.X[:, 1].min() + .25))[0]; P[l] = np.stack([E.pele(M, E.X[s], E.W[s]) for M in M0])
    raiz = np.array([M['pelvis'][0] @ E.a['pelvis'] + M['pelvis'][1] for M in M0]); alt = p[:, 1] - raiz[:, 1]; baixo = np.minimum(P['l'][..., 1].min(1), P['r'][..., 1].min(1)); chao = np.percentile(baixo + alt, 12); folga = baixo + alt - chao; ar = np.clip((folga - .25) / .35, 0, 1); y = np.where(ar > 0, alt - chao, -baixo); y = gaussian_filter1d(y, .8); dx = np.zeros((n, 3)); vp = np.diff(p, axis=0, prepend=p[:1]) - np.diff(raiz, axis=0, prepend=raiz[:1])
    for i in range(1, n):
        v = np.zeros(3); t = 0
        for l in 'lr':
            a = P[l][i, :, 1]; u = P[l][i - 1] - P[l][i]; w = np.exp(-(a - baixo[i]) / .05) * np.exp(-(P[l][i - 1, :, 1] - baixo[i - 1]) / .08) * (np.exp(-((u - vp[i])[:, [0, 2]] ** 2).sum(1) / .10 ** 2) + 1e-3); v += (u * w[:, None]).sum(0); t += w.sum()
        dx[i] = v / t * (1 - ar[i]) + vp[i] * ar[i]
    c = np.cumsum(dx, 0); c[:, [0, 2]] = gaussian_filter1d(c[:, [0, 2]], .7, axis=0); c[:, 1] = y; c[:, [0, 2]] -= (c + raiz)[0, [0, 2]]; return [E.matrizes(g, a) for g, a in zip(G, c)], c + raiz


def espia(arq, lista, quem='alarcon', cada=3, col=16):
    """Folha de conferência: de lado e de frente, em pontos."""
    from PIL import Image, ImageDraw
    from elenco import ELENCO
    from pessoa import F, forma
    X = forma(ELENCO[quem]); E = Esqueleto(X); B = np.array(sorted({i for f in F['body'] for i, _ in f}))[::4]; im = Image.new('RGB', (110 * col, 400 * len(lista)), 'white'); d = ImageDraw.Draw(im)
    for j, (nome, a, b) in enumerate(lista):
        M, c = manca(E, 126) if nome == 'manca' else veste(E, nome, a, b); nome == 'manca' and print(pisadas(E, M)); print(nome, len(M), 'quadros, m/s', np.round(np.linalg.norm(c[-1, [0, 2]] - c[0, [0, 2]]) / 10 / (len(M) / 24), 2))
        for k in range(min(col, (len(M) + cada - 1) // cada)):
            Y = E.pele(M[k * cada], X[B], E.W[B])
            for s, e in ((0, 2), (1, 0)):
                q = np.stack([55 + k * 110 + (Y[:, e] - c[k * cada, e]) * 9, 400 * j + 190 + s * 200 - Y[:, 1] * 9], -1); d.point([tuple(v) for v in q], fill=(30, 50, 90)); d.line((k * 110, 400 * j + 190 + s * 200, k * 110 + 110, 400 * j + 190 + s * 200), fill=(210, 90, 90))
        d.text((4, 400 * j + 4), f'{nome} {a}-{b}', fill=(0, 0, 0))
    im.save(arq)


if __name__ == '__main__' and sys.argv[1] == 'espia':
    espia(sys.argv[2], [(a.split(':')[0], *(float(x) for x in (a.split(':')[1:] + ['0', '9'])[:2])) for a in sys.argv[3:]])
if __name__ == '__main__' and sys.argv[1] == 'separa':
    separa()
