"""Alarcón chega ao QG debaixo da garoa da madrugada. `python chegada.py veste` anda e costura a roupa (pano simulado sobre o corpo em movimento) e guarda; as tomadas estão em `cenas.py`.
Unidade: 10 cm. No corpo guardado, alto em +y e frente em +z, chão em y = 0."""
import os, sys
import numpy as np
import bpy
import corpo, cozinha as cz, fardas, gesto, medalhao as md
from elenco import ELENCO
from pessoa import CACHE, F, forma, no, ss
from roupa import folgado, pano

ARQ = CACHE + '/chegada.npz'; N, QUIETO = 126, 20


def divide(V, W, fs):
    """Cada quadrado em quatro, levando os pesos junto."""
    V, W = list(V), list(W); m = {}; G = []
    def meio(*i):
        k = tuple(sorted(i))
        if k not in m:
            m[k] = len(V); V.append(np.mean([V[j] for j in i], 0)); W.append(np.mean([W[j] for j in i], 0))
        return m[k]
    for f in fs:
        c = meio(*f); e = [meio(a, b) for a, b in zip(f, (*f[1:], f[0]))]
        for k, a in enumerate(f):
            G.append((a, e[k], c, e[k - 1]))
    return np.array(V), np.array(W), G


def parte(E, X, regra):
    fs = [tuple(i for i, _ in f) for f in F['body']]; fs = [f for f in fs if regra(X[list(f)])]; u = sorted({i for f in fs for i in f}); de = {i: k for k, i in enumerate(u)}; return X[u], E.W[u], [tuple(de[i] for i in f) for f in fs], u


def alisa(V, fs, n, w=None):
    e = np.concatenate([np.array(fs)[:, [a, b]] for a, b in ((0, 1), (1, 2), (2, 3), (3, 0))]); g = np.maximum(1, np.bincount(e.ravel(), minlength=len(V)))[:, None]; w = 1 if w is None else w[:, None]; V = V.copy()
    for _ in range(n):
        s = np.zeros_like(V); np.add.at(s, e[:, 0], V[e[:, 1]]); np.add.at(s, e[:, 1], V[e[:, 0]]); V = V * (1 - w) + s / g * w
    return V


def costura(nome, V, W, fs, M, E, prende, colide, massa=.4, dobra=2.2, folga=0.):
    """Pano simulado: parte do corpo parado e segue o andar."""
    o = fardas.objeto(nome, V, fs); g = o.vertex_groups.new(name='preso')
    for i, k in enumerate(prende):
        k > .01 and g.add([i], float(min(1, k)), 'REPLACE')
    corpo.animada(o, f'{CACHE}/{nome}.pc2', [E.pele(m, V, W) for m in M]); c = o.modifiers.new('p', 'CLOTH'); q = c.settings; q.quality = 5; q.mass = massa; q.tension_stiffness = q.compression_stiffness = 22; q.shear_stiffness = 8; q.bending_stiffness = dobra; q.air_damping = 1.5; q.tension_damping = q.compression_damping = 8; q.vertex_group_mass = 'preso'; q.shrink_min = -folga; k = c.collision_settings; k.distance_min = .035; k.use_self_collision = False; k.collision_quality = 2; c.point_cache.frame_end = len(M); r = []; sc = bpy.context.scene
    for i in range(1, len(M) + 1):
        sc.frame_set(i); r.append(fardas.leitura(o)[0])
    o.modifiers.remove(c); c = o.modifiers.get('anda'); return o, np.array(r, np.float32)


def afasta(S, C, Cf, folga=.12):
    """A saia do sobretudo por fora da calça em todos os quadros: onde a coxa a atravessou, o pano sai pela frente dela e arrasta a vizinhança."""
    from scipy.spatial import cKDTree
    from scipy.ndimage import gaussian_filter
    n, v, _ = S.shape; NA = 88; D = np.zeros((n, v // NA, NA, 3))
    for k in range(n):
        nor = fardas.normais(C[k].astype(float), [tuple(f) for f in Cf]); a = cKDTree(C[k]); P = S[k].astype(float).copy()
        for _ in range(4):
            d, i = a.query(P, k=3); q = ((P[:, None] - C[k][i]) * nor[i]).sum(2).min(1); m = (d[:, 0] < 1.6) & (q < folga); P += nor[i[:, 0]] * (np.where(m, folga - q, 0) * 1.02)[:, None]
        D[k] = (P - S[k]).reshape(-1, NA, 3)
    L = gaussian_filter(D, (1., 1.2, 1.2, 0), mode=('nearest', 'nearest', 'wrap', 'nearest')); g = np.linalg.norm(D, axis=3, keepdims=True); L = np.where(np.linalg.norm(L, axis=3, keepdims=True) > g, L, D); return (S + L.reshape(n, v, 3)).astype(np.float32)


def veste():
    import time
    t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.gravity = (0, -80, 0); sc.frame_end = N + QUIETO; X = forma(ELENCO['alarcon']); E = corpo.Esqueleto(X); M, p = gesto.manca(E, N, QUIETO); sai_pe = gesto.pisadas(E, M[QUIETO:]); print('pisadas', sai_pe); iw = E.nomes.index; sai = {'p': p, 'nomes': np.array(E.nomes), 'pisadas': np.array([k for k, _ in sai_pe])}
    mao = E.W[:, [i for i, k in enumerate(E.nomes) if k[:-2].split('_')[0] in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')]].sum(1); usa = sorted({i for f in F['body'] for i, _ in f}); ch = X[usa, 1].min()
    # corpo de prova (não aparece)
    Vc, Wc, Fc, _ = parte(E, X, lambda q: q[:, 1].max() < -.9 and np.abs(q[:, 0]).max() < 9); co = fardas.objeto('corpo', Vc, Fc); corpo.animada(co, CACHE + '/corpo.pc2', [E.pele(m, Vc, Wc) for m in M]); co.modifiers.new('c', 'COLLISION'); co.collision.thickness_outer = .035; co.collision.cloth_friction = 10
    # calça
    V, W, fs, u = parte(E, X, lambda q: q[:, 1].max() < -5.4 and q[:, 1].min() > ch + .62 and np.abs(q[:, 0]).max() < 2.9 and True); m_ = mao[u]; fs = [f for f in fs if m_[list(f)].max() < .05]; V, W, fs = _limpa(V, W, fs); V = alisa(V, fs, 6); V, W, fs = divide(V, W, fs); y = V[:, 1]; n = fardas.normais(V, fs); V2 = V + n * (.13 + .19 * ss(-6.4, -8.5, y) + .16 * ss(-11, -15, y))[:, None]; o, r = costura('calca', V2, W, fs, M, E, ss(-6.6, -5.9, y), co, .45, 2.6, .02); sai['calca'], sai['calca_f'] = r[QUIETO:], np.array(fs); print('calça', len(V), round(time.time() - t0), 's', flush=True)
    # sobretudo: o tronco com as mangas até a cintura; dali para baixo uma saia de pano solta, que balança com o passo; cinto e gola levantada por cima das emendas
    cin = float(E.a['spine_01'][1]) + .25; joe = float(E.a['calf_l'][1]); Y = folgado(X); V, W, fs, u = parte(E, Y, lambda q: q[:, 1].max() < -1.30 and q[:, 1].min() > -7.75); m_ = mao[u]; perna = E.W[u][:, [iw('thigh_l'), iw('thigh_r')]].sum(1); fs = [f for f in fs if m_[list(f)].max() < .35 and perna[list(f)].max() < .25 and not (V[list(f)][:, 1].min() < cin - .7 and np.abs(V[list(f)][:, 0]).max() < 2.1)]; V, W, fs = _limpa(V, W, fs); V, W, fs = divide(V, W, fs); y = V[:, 1]; n = fardas.normais(V, fs); braco = W[:, [iw('lowerarm_l'), iw('lowerarm_r')]].sum(1); V2 = V + n * (.28 + .05 * braco)[:, None]; tronco = np.abs(V[:, 0]) < 2.1
    o, r = costura('paleto', V2, W, fs, M, E, np.maximum(ss(-1.95, -1.55, y) * (np.abs(V[:, 0]) < 1.9), ss(cin + .35, cin - .1, y) * tronco), co, .5, 4., .04); sai['paleto'], sai['paleto_f'] = r[QUIETO:], np.array(fs); print('paletó', len(V), round(time.time() - t0), 's', flush=True)
    quem = E.W[:, [iw(k) for k in ('pelvis', 'spine_01', 'spine_02', 'thigh_l', 'thigh_r')]].sum(1) > .7; usa_ = np.zeros(len(X), bool); usa_[usa] = True; T_ = X[quem & usa_]; NA = 88; an = np.linspace(0, 2 * np.pi, NA, endpoint=False); dr = np.stack([np.sin(an), np.cos(an)], 1); cz_ = T_[np.abs(T_[:, 1] - cin) < .4][:, 2].mean()
    def anel(alt, folga):  # o contorno esticado em volta do corpo naquela altura
        q = T_[np.abs(T_[:, 1] - alt) < .22][:, [0, 2]] - [0, cz_]; h = (q @ dr.T).max(0) + folga; h = np.convolve(np.r_[h[-6:], h, h[:6]], np.hanning(9) / np.hanning(9).sum(), 'same')[6:-6]; d = np.gradient(np.r_[h[-1], h, h[0]])[1:-1] / (an[1] - an[0]); t_ = np.stack([np.cos(an), -np.sin(an)], 1); return dr * h[:, None] + t_ * d[:, None] + [0, cz_]
    def tubo(alts, folgas, pesos):
        L = [anel(max(a, joe + 1.6), f) for a, f in zip(alts, folgas)]; V = np.concatenate([np.c_[q[:, 0], np.full(NA, a), q[:, 1]] for q, a in zip(L, alts)]); W = np.zeros((len(V), len(E.nomes)))
        for k, w in pesos.items():
            W[:, iw(k)] = np.repeat(w, NA)
        return V, W, [(a * NA + b, a * NA + (b + 1) % NA, (a + 1) * NA + (b + 1) % NA, (a + 1) * NA + b) for a in range(len(alts) - 1) for b in range(NA)]
    alts = np.linspace(cin + .12, joe + .9, 44); v = np.linspace(0, 1, 44); px = np.clip((cin - alts) / 2.4, 0, 1) * .5; V, W, fs = tubo(alts, .42 + .55 * v ** 1.2, {'spine_01': np.clip(1 - v * 8, 0, 1) * .5, 'pelvis': 1 - px - np.clip(1 - v * 8, 0, 1) * .5, 'thigh_l': px / 2, 'thigh_r': px / 2}); V += np.repeat(v, NA)[:, None] * .07 * np.sin(np.tile(an, 44) * 7 + 1.3)[:, None] * np.c_[np.tile(dr[:, 0], 44), np.zeros(len(V)), np.tile(dr[:, 1], 44)]
    o, r = costura('saia', V, W, fs, M, E, ss(cin - .45, cin - .05, V[:, 1]), co, .45, 2.4, .0); sai['saia'], sai['saia_f'] = afasta(r[QUIETO:], sai['calca'], sai['calca_f']), np.array(fs); print('saia', len(V), round(time.time() - t0), 's', flush=True)
    V, W, fs = tubo(np.linspace(cin + .24, cin - .22, 7), .50 + .03 * np.sin(np.linspace(0, np.pi, 7)), {'spine_01': np.full(7, .5), 'pelvis': np.full(7, .5)}); sai['cinto'], sai['cinto_f'] = np.array([E.pele(m, V, W) for m in M[QUIETO:]], np.float32), np.array(fs)
    # gola: a de trás em pé contra a chuva, as pontas caídas na frente; por baixo, a pala que cobre a emenda dos ombros
    V, W, fs, u = parte(E, X, lambda q: q[:, 1].max() < -.95 and q[:, 1].min() > -2.35 and np.abs(q[:, 0]).max() < 1.75); V, W, fs = _limpa(V, W, fs); V = alisa(V, fs, 8); V, W, fs = divide(V, W, fs); V = alisa(V, fs, 4); n = fardas.normais(V, fs); V = V + n * (.40 - .06 * ss(-1.9, -2.35, V[:, 1]))[:, None]; pal = [E.pele(m, V, W) for m in M[QUIETO:]]; Vg, fg = list(V), [tuple(f) for f in fs]
    pe = E.a['neck_01']; pes = E.X[usa]; a_ = np.linspace(.42, 2 * np.pi - .42, 61); R_ = []
    for h, k, ab in ((-.35, .28, 0.), (0., .26, .0), (.34, .30, .02), (.62, .40, .06), (.70, .46, .09), (.60, .50, .10), (.30, .47, .08), (.02, .46, .05)):
        cai = .5 - .5 * np.cos(np.clip((np.minimum(a_, 2 * np.pi - a_) - .42) / 1.5, 0, 1) * np.pi); alt = pe[1] + .10 + h * (.35 + .65 * cai); d = np.stack([np.sin(a_), np.cos(a_)], 1); q = pes[np.abs(pes[:, 1] - pe[1] - .35) < .25]; q = q[np.abs(q[:, 0]) < 1.1][:, [0, 2]]; ce = q.mean(0); s_ = ((q - ce) @ d.T).max(0) + k + ab; fr_ = 1 - cai; R_.append(np.stack([ce[0] + d[:, 0] * s_, alt - .55 * fr_, ce[1] + d[:, 1] * s_ + .10 * fr_], 1))
    V = np.concatenate(R_); m_ = 61; W = np.zeros((len(V), len(E.nomes))); W[:, iw('spine_03')] = .8; W[:, iw('neck_01')] = .2; fs = [(a * m_ + b, a * m_ + b + 1, (a + 1) * m_ + b + 1, (a + 1) * m_ + b) for a in range(len(R_) - 1) for b in range(m_ - 1)]; k0 = len(Vg); sai['gola'] = np.array([np.concatenate([p_, E.pele(m, V, W)]) for p_, m in zip(pal, M[QUIETO:])], np.float32); sai['gola_f'] = np.array(fg + [tuple(i + k0 for i in f) for f in fs])
    # mãos e botinas: seguem o osso
    V, W, fs, u = parte(E, X, lambda q: True); m_ = mao[u]; fs = [f for f in fs if m_[list(f)].min() > .02]; V, W, fs = _limpa(V, W, fs); sai['maos'], sai['maos_f'] = np.array([E.pele(m, V, W) for m in M[QUIETO:]], np.float32), np.array(fs)
    V, W, fs, u = parte(E, X, lambda q: q[:, 1].max() < ch + 1.75 and np.abs(q[:, 0]).max() < 3); V = alisa(V, fs, 14); V, W, fs = divide(V, W, fs); V = alisa(V, fs, 3); n = fardas.normais(V, fs); baixo = V[:, 1] < ch + .32; V = V + n * np.where(baixo, .10, .13)[:, None]; V[:, 1] = np.maximum(V[:, 1], ch - .02); sai['bota'], sai['bota_f'] = np.array([E.pele(m, V, W) for m in M[QUIETO:]], np.float32), np.array(fs)
    for k in ('head', 'spine_03', 'hand_r', 'neck_01'):
        sai['R_' + k], sai['t_' + k] = np.array([m[k][0] for m in M[QUIETO:]]), np.array([m[k][1] for m in M[QUIETO:]])
    q = [iw(f'{a}_02_r') for a in ('index', 'middle', 'ring', 'pinky')]; i = np.where(E.W[:, q].sum(1) > .6)[0]; sai['punho'] = np.array([E.pele(m, X[i], E.W[i]).mean(0) for m in M[QUIETO:]]); np.savez(ARQ, **sai); print('vestiu', round(time.time() - t0), 's', flush=True)


def chuva_anel(n, lado=512, tam=3.2, semente=2, por_s=170):
    """n quadros da superfície de uma poça na garoa: cada pingo abre o próprio anel (`agua.anel`). Repete para os lados."""
    import agua
    r = np.random.default_rng(semente); rr = np.linspace(0, .055, 500); at = np.arange(0, .42, 1 / 96); Z, _ = agua.anel(at, rr, a=.9e-3, u=2.2, ganho=.45); Z *= ss(.055, .046, rr)[None] * np.exp(-at / .16)[:, None]; tot = int(por_s * (tam / 10) ** 2 * (n / 24 + .5)) + 1; x, y, t = r.random(tot) * lado, r.random(tot) * lado, r.random(tot) * (n / 24 + .45) - .43; g = r.uniform(.4, 1., tot); px = tam / 10 / lado; m = int(.055 / px); d = np.arange(-m, m + 1); D = np.hypot(*np.meshgrid(d, d)) * px; I = np.clip(D / .055 * 499, 0, 499).astype(int); H = np.zeros((n, lado, lado), np.float32)
    for k in range(n):
        for a, b, c, f in zip(x, y, k / 24 - t, g):
            if 0 < c < .41:
                H[k][np.ix_((int(b) + d) % lado, (int(a) + d) % lado)] += f * Z[int(c * 96)][I] * 1000  # milímetros
    return H


def riscos(k, camera, n=2600, semente=5, perto=5., longe=95., vento=(.55, .1), larg=.011):
    """Pingos no ar durante a abertura do obturador: finos, caindo na velocidade de um pingo de garoa (5 a 7 m/s)."""
    r = np.random.default_rng(semente); M = np.array(camera.matrix_world); o = M[:3, 3]; dr, up, fr = M[:3, 0], M[:3, 1], -M[:3, 2]; d = perto * (longe / perto) ** r.random(n); a = (r.random(n) - .5) * 1.0 * d; v = r.uniform(48, 68, n); alt = r.random(n) * 40; P = o + fr * d[:, None] + dr * a[:, None]; z = 22 - (alt + v * k / 24) % 40; P = np.stack([P[:, 0], P[:, 1], z], 1); c = v / 62.; q = np.stack([np.full(n, vento[0]), np.full(n, vento[1]), -v / 8.], 1) / 1. * (1 / 7.); q *= c[:, None]; s = dr * (larg * (.6 + d / 40.))[:, None] * .5; V = np.stack([P - s, P + s, P + q * .5 + s, P + q * .5 - s], 1).reshape(-1, 3); return V, [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(n)]


def caixa(c, d, m, bis=.04):
    """Como `cozinha.caixa`, sem passar pelos operadores do Blender: são centenas de pedras."""
    x, y, z = np.array(d) / 2; V = [(a * x, b * y, e * z) for a in (-1, 1) for b in (-1, 1) for e in (-1, 1)]; o = fardas.objeto('c', np.array(V), [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); o.location = c; o.data.materials.append(m)
    if bis:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bis; b.segments = 3
    return o


def fachada(H, tam=3.2):
    """O QG por fora: pedra velha, uma porta com luz por cima, degraus gastos, sacos de areia; paralelepípedo molhado com poças. Devolve a função que troca a chuva das poças."""
    r = np.random.default_rng(3); ped = cz.mat('pedra', (.115, .105, .092), .82, rel=.22, esc=.55, var=.5); ped2 = cz.mat('pedra2', (.15, .138, .12), .75, rel=.12, esc=.9, var=.4); mad = cz.mat('porta-qg', (.055, .040, .026), .45, rel=.03, esc=1.6, var=.4, coat=.2); fer = cz.mat('ferro-qg', (.03, .032, .03), .4, .8, .02, 3.); sac = cz.mat('saco', (.135, .118, .085), .95, rel=.10, esc=2.2, var=.35); D = 98.
    def acesa(nome, cor, f):
        m = bpy.data.materials.new(nome); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*cor, 1); b.inputs['Emission Strength'].default_value = f; b.inputs['Base Color'].default_value = (.05, .04, .03, 1); return m
    # parede em fiadas de pedra, com o vão da porta
    z = 0.
    while z < 78:
        a = r.uniform(2.5, 3.5); x = -96 + r.uniform(0, 6)
        while x < 96:
            l = r.uniform(4, 9.5); p, q = x, x + l; x += l
            for p, q in ([(p, min(q, -8.2)), (max(p, 8.2), q)] if z < 27 else [(p, q)]):  # a pedra que chega na ombreira é cortada nela
                if q - p > .5:
                    o = caixa(((p + q) / 2, D + r.uniform(0, .45), z + a / 2), (q - p - .12, 5, a - .12), ped if r.random() < .6 else ped2, .13); o.rotation_euler = (0, r.normal() * .004, 0)
        z += a
    caixa((0, D + 2.4, 45), (200, 3, 92), cz.mat('junta', (.075, .068, .058), .95), 0)
    for s in (-1, 1):
        caixa((s * 7.3, D - .7, 13.5), (2.4, 6, 27), ped2, .25)
    caixa((0, D - .7, 28.2), (17.4, 6.4, 2.8), ped2, .3); caixa((0, D - 3.6, 30.2), (20, 9, .9), ped2, .25)
    for i in range(3):
        caixa((0, D - 5.4 - i * 3.2, 2.1 - i * .95), (17 + i * 2.4, 7.2, .95), ped2, .22)
    for s in (-1, 1):  # folha dupla, com vidro em cima de onde sai a luz de dentro
        caixa((s * 3.0, D + .1, 11.5), (5.7, .7, 18), mad, .12); caixa((s * 3.0, D - .25, 7.6), (3.9, .3, 6.6), mad, .15); caixa((s * 3.0, D - .25, 16.2), (3.6, .25, 5.6), acesa('vidro-p%d' % s, (1, .60, .26), 2.4), 0); cz.torno([(.001, 0), (.42, 0), (.42, .5), (.001, .6)], (s * .75, D - .6, 11.), fer, 24)
        for k in (-1, 0, 1):
            caixa((s * 3.0 + k * .95, D - .42, 16.2), (.14, .2, 5.6), mad, 0)
    caixa((0, D + .1, 23.4), (11.6, .3, 4.6), acesa('bandeira', (1, .58, .25), 1.5), 0)
    for k in range(-2, 3):
        caixa((k * 2.3, D - .1, 23.4), (.18, .3, 4.6), mad, 0)
    # luminária de parede sobre a porta
    cz.torno([(.001, 0), (.5, .0), (.9, -.5), (2.3, -1.3), (2.4, -1.35), (2.2, -1.2), (.8, -.35), (.001, -.2)], (0, D - 9.2, 36.), fer, 48); caixa((0, D - 5.5, 36.6), (.35, 7.6, .35), fer, .1); cz.torno([(.001, -.55), (.5, -.45), (.7, 0), (.5, .45), (.001, .55)], (0, D - 9.2, 34.7), acesa('lampada', (1, .70, .38), 60.), 24)
    for x, z in ((-34, 40), (36, 40), (-62, 40), (64, 40)):  # janelas: uma acesa, as outras não
        caixa((x, D - .9, z), (11.5, 1.6, 17), ped2, .2); caixa((x, D - 1.8, z), (8.6, .3, 14), acesa('jan%d' % x, (1, .60, .28) if x == 36 else (.16, .24, .36), .55 if x == 36 else .05), 0); caixa((x, D - 2, z), (.4, .3, 14), mad, 0); caixa((x, D - 2, z + 1.5), (8.6, .3, .4), mad, 0)
    # sacos de areia dos dois lados da porta: cheios, quadrados nas pontas, chatos em cima
    a, q = np.meshgrid(np.linspace(0, 2 * np.pi, 29)[:-1], np.linspace(0, np.pi, 17), indexing='ij'); B = np.stack([np.cos(a) * np.sin(q), np.sin(a) * np.sin(q), np.cos(q)], -1).reshape(-1, 3); B = np.sign(B) * np.abs(B) ** np.array([.62, .8, .72]); Fs = [(i * 17 + j, i * 17 + j + 1, (i + 1) % 28 * 17 + j + 1, (i + 1) % 28 * 17 + j) for i in range(28) for j in range(16)]; me = fardas.objeto('saco', B, Fs); me.data.materials.append(sac); me.data.polygons.foreach_set('use_smooth', [True] * len(Fs)); me.location = (0, 0, -50)
    for s in (-1, 1):
        for f in range(6):
            for k in range(4 - (f > 3)):
                o = bpy.data.objects.new('saco', me.data); bpy.context.scene.collection.objects.link(o); o.location = (s * (12.6 + k * 4.7 + (f % 2) * 2.2), D - 9 + r.uniform(-.4, .4), 1.05 + f * 1.75); o.scale = (2.6 * r.uniform(.94, 1.05), 1.75, 1.02 * r.uniform(.92, 1.05)); o.rotation_euler = (r.normal() * .05, r.normal() * .05, r.normal() * .10)
    # chão: paralelepípedo, com água onde ele afunda
    m = bpy.data.materials.new('calcamento'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; co = no(t, 'TexCoord'); tj = no(t, 'TexBrick', Scale=1.); L(co.outputs['Object'], tj.inputs['Vector']); tj.offset = .5
    for k, v in (('Brick Width', 2.1), ('Row Height', 1.35), ('Mortar Size', .16), ('Mortar Smooth', .8), ('Bias', 0.)):
        tj.inputs[k].default_value = v
    tj.inputs['Color1'].default_value = (.060, .056, .052, 1); tj.inputs['Color2'].default_value = (.092, .086, .078, 1); tj.inputs['Mortar'].default_value = (.022, .020, .018, 1); vor = no(t, 'TexNoise', Scale=1.1, Detail=5.); L(co.outputs['Object'], vor.inputs['Vector']); mx = no(t, 'Mix', _data_type='RGBA', _blend_type='MULTIPLY'); mx.inputs[0].default_value = .7; L(tj.outputs['Color'], mx.inputs[6]); L(vor.outputs['Fac'], mx.inputs[7]); po = no(t, 'TexNoise', Scale=.075, Detail=2.2, Roughness=.45); L(co.outputs['Object'], po.inputs['Vector']); poca = no(t, 'MapRange', _interpolation_type='SMOOTHSTEP'); L(po.outputs['Fac'], poca.inputs['Value']); poca.inputs['From Min'].default_value = .50; poca.inputs['From Max'].default_value = .545
    alt = no(t, 'Math', _operation='MULTIPLY'); L(tj.outputs['Fac'], alt.inputs[0]); alt.inputs[1].default_value = -.14; fin = no(t, 'Math', _operation='MULTIPLY_ADD'); L(vor.outputs['Fac'], fin.inputs[0]); fin.inputs[1].default_value = .10; L(alt.outputs[0], fin.inputs[2]); im = bpy.data.images.new('aneis', *H.shape[1:], float_buffer=True, is_data=True); esc = no(t, 'Mapping'); esc.inputs['Scale'].default_value = (1 / tam,) * 3; L(co.outputs['Object'], esc.inputs[0]); ti = no(t, 'TexImage'); ti.image = im; ti.interpolation = 'Cubic'; L(esc.outputs[0], ti.inputs[0]); an = no(t, 'Math', _operation='MULTIPLY'); L(ti.outputs['Color'], an.inputs[0]); an.inputs[1].default_value = .010
    mi = no(t, 'Mix', _data_type='FLOAT'); L(poca.outputs[0], mi.inputs[0]); L(fin.outputs[0], mi.inputs[2]); L(an.outputs[0], mi.inputs[3]); bu = no(t, 'Bump', Strength=1., Distance=1.); L(mi.outputs[0], bu.inputs['Height']); L(bu.outputs[0], b.inputs['Normal']); ro = no(t, 'MapRange'); L(poca.outputs[0], ro.inputs['Value']); ro.inputs['To Min'].default_value = .30; ro.inputs['To Max'].default_value = .015; L(ro.outputs[0], b.inputs['Roughness']); esc2 = no(t, 'Mix', _data_type='RGBA'); L(poca.outputs[0], esc2.inputs[0]); L(mx.outputs[2], esc2.inputs[6]); esc2.inputs[7].default_value = (.012, .012, .012, 1); L(esc2.outputs[2], b.inputs['Base Color']); b.inputs['Specular IOR Level'].default_value = .55
    bpy.ops.mesh.primitive_plane_add(size=520, location=(0, 0, 0)); o = bpy.context.object; o.data.materials.append(m)
    def troca(k):
        h = H[k % len(H)]; q = np.repeat(h[..., None], 4, 2); q[..., 3] = 1; im.pixels.foreach_set(q.astype(np.float32).ravel()); im.update()
    return troca


def boneco(D):
    """Alarcón de roupa civil: cabeça e gola do filme, corpo andando. Devolve (eixo, função que o põe no quadro k)."""
    from mathutils import Matrix
    fica = ('alarcon-pele', 'alarcon-dentes', 'alarcon-lingua', 'alarcon-olho', 'alarcon-sobr', 'alarcon-cil', 'alarcon-cabelo', 'alarcon-barba', 'gola'); eixo = bpy.data.objects['alarcon']
    for o in list(bpy.data.objects):
        if o != eixo and not o.name.startswith(fica):
            bpy.data.objects.remove(o)
    eixo.rotation_euler = (np.pi / 2, 0, np.pi); cab, col = bpy.data.objects.new('cabeca', None), bpy.data.objects.new('colarinho', None)
    for e in (cab, col):
        bpy.context.scene.collection.objects.link(e); e.parent = eixo
    for o in list(bpy.data.objects):
        if o.parent == eixo and o not in (cab, col):
            o.parent = col if o.name.startswith('gola') else cab
    la = pano('paleto-la', (.052, .040, .030)); cin = pano('cinto-la', (.036, .028, .021)); PI = D['pisadas']; cal = pano('calca-la', (.050, .048, .044)); cou = cz.mat('couro-bota', (.030, .018, .011), .34, rel=.02, esc=8., var=.4, coat=.3); pl = bpy.data.materials.new('mao'); pl.use_nodes = True; b = pl.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.34, .19, .125, 1); b.inputs['Roughness'].default_value = .5; b.inputs['Subsurface Weight'].default_value = .2; b.inputs['Subsurface Scale'].default_value = .05; O = {}
    for k, m in (('calca', cal), ('paleto', la), ('saia', la), ('cinto', cin), ('gola', la), ('maos', pl), ('bota', cou)):
        if k in ('calca', 'paleto'):  # só a peça: retalhos soltos da malha (dedos que passaram no filtro) saem
            from scipy.sparse import coo_matrix
            from scipy.sparse.csgraph import connected_components
            f = np.array([list(q)[:4] if len(q) > 3 else [*q, q[0]] for q in D[k + '_f']]); n = len(D[k][0]); r = connected_components(coo_matrix((np.ones(3 * len(f)), (np.repeat(f[:, 0], 3), f[:, 1:].ravel())), (n, n)), directed=False)[1]; D[k + '_f'] = f[r[f[:, 0]] == np.bincount(r).argmax()]
        o = fardas.objeto(k, D[k][0], [tuple(f) for f in D[k + '_f']]); o.parent = eixo; o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = 1; O[k] = o
        if k in ('calca', 'paleto', 'saia', 'cinto', 'gola'):
            q = o.modifiers.new('e', 'SOLIDIFY'); q.thickness = .05; q.offset = -1
    # a mala: papelão duro com cantoneiras de couro
    mala = bpy.data.objects.new('mala', None); bpy.context.scene.collection.objects.link(mala); pa = cz.mat('mala', (.075, .042, .022), .5, rel=.015, esc=9., var=.4, coat=.15); fe = cz.mat('fecho-mala', (.30, .22, .12), .35, 1.); L = [caixa((0, 0, -2.35), (1.35, 4.9, 3.3), pa, .16)] + [caixa((0, y, -2.35), (1.41, .28, 3.36), cou, .1) for y in (-1.45, 1.45)] + [caixa((0, s * 1.45, -.68), (.5, .4, .3), fe, .05) for s in (-1, 1)]; v, f = fardas.tubo(fardas.curva([(0, -.85, -.72), (0, -.7, -.12), (0, 0, .02), (0, .7, -.12), (0, .85, -.72)], 30), .13, 12); a = fardas.objeto('alca-mala', v, f); a.data.materials.append(cou); L.append(a)
    for o in L:
        o.parent = mala
    p = D['p']; ang = np.arctan2(p[-1, 0] - p[0, 0], p[-1, 2] - p[0, 2]); eixo.rotation_euler = (np.pi / 2, 0, np.pi + ang)
    def poe(k, x, y):
        eixo.location = (x, y, 0); bpy.context.view_layer.update()
        for n, o in O.items():
            o.data.vertices.foreach_set('co', D[n][k].astype(np.float32).ravel()); o.data.update()
        for e, n in ((cab, 'head'), (col, 'spine_03')):
            R, t = D['R_' + n][k], D['t_' + n][k]; e.matrix_basis = Matrix([[*R[i], t[i]] for i in range(3)] + [[0, 0, 0, 1]])
        bpy.context.view_layer.update(); q = eixo.matrix_world @ __import__('mathutils').Vector(D['punho'][k]); c = np.pi * (np.interp(k, PI, np.arange(len(PI))) if k >= PI[0] else (k - PI[0]) / 15.4); mala.location = q + __import__('mathutils').Vector((0, 0, .1)); mala.rotation_euler = (np.radians(3.4) * np.sin(c - .6), np.radians(-3), .08 + .05 * np.sin(c)); return q
    return eixo, poe


def _limpa(V, W, fs):
    u = sorted({i for f in fs for i in f}); de = {i: k for k, i in enumerate(u)}; return V[u], W[u], [tuple(de[i] for i in f) for f in fs]


if __name__ == '__main__':
    veste()
