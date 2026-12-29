"""Dentes de verdade, um por um, na arcada da malha CC0 (que traz só uma faixa lisa). Unidade: 10 cm."""
import bpy
import numpy as np
import exportar as ex
import fardas

F = ex.F
# largura, altura e quanto a ponta afina, do meio para o fundo
CIMA = [(.086, .122, .97), (.066, .106, .90), (.077, .118, .55), (.070, .100, .72), (.067, .092, .80), (.098, .076, .95), (.094, .070, .95)]
BAIXO = [(.054, .088, .98), (.059, .090, .95), (.069, .104, .58), (.070, .086, .72), (.071, .080, .82), (.106, .074, .96), (.100, .070, .96)]


def _arcada(P, cima):
    """Metade direita da faixa: curva (x, z) por comprimento, com a altura da gengiva e do corte."""
    c = np.array([0, -.27]); r = np.hypot(P[:, 0] - c[0], P[:, 2] - c[1]); a = np.arctan2(-P[:, 0], P[:, 2] - c[1]); h = P[:, 0] < .002; P, r, a = P[h], r[h], a[h]
    fora = np.array([r[i] > r[np.abs(a - a[i]) < .13].max() - .035 for i in range(len(P))]); P, a = P[fora], a[fora]; o = np.argsort(a); P, a = P[o], a[o]; n = len(P) // 3; T = P[:3 * n].reshape(n, 3, 3); A = a[:3 * n].reshape(n, 3).mean(1)
    m = T.mean(1); ys = np.sort(T[:, :, 1], 1); u = np.linspace(0, A[-1], 60); x, z = (np.polyval(np.polyfit(np.r_[-A, A], np.r_[-m[:, 0], m[:, 0]], 5), u), np.polyval(np.polyfit(np.r_[-A, A], np.r_[m[:, 2], m[:, 2]], 6), u)); s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]
    lin = lambda y: np.polyval(np.polyfit(A, y, 3), u)
    return s, np.stack([x, z], 1), lin(ys[:, 2 if cima else 0]), lin(ys[:, 0 if cima else 2])


def _dente(w, h, fina, k, cima, prof):
    """Um dente em pé: x = largura, y = 0 na gengiva e 1 no corte, z = para fora."""
    n, m = 28, 14; V = []
    for j in range(m + 1):
        v = j / m; frente = k < 3; W = w * .5 * np.interp(v, [0, .25, .7, .9, 1], [.80, .92, 1.0, .5 + .5 * fina, (.94 if k < 2 else .55) * fina]); D = prof * (np.interp(v, [0, .3, .7, 1], [1, .92, .52, .16]) if frente else np.interp(v, [0, .4, .85, 1], [.95, 1, .92, .55])); y = v * h
        if j == m:
            W, D = W * .86, D * .6
        for i in range(n):
            t = 2 * np.pi * i / n; c, s = np.cos(t), np.sin(t); e = 2 / 2.7; px = np.sign(c) * abs(c) ** e; pz = np.sign(s) * abs(s) ** e
            V.append((W * px, y - (.010 * (1 - px * px) if k == 2 and j > m - 3 else 0), D * pz * (1 if s < 0 else .62) - .35 * D + .012 * np.sin(np.pi * v)))
    f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m) for i in range(n)]; V.append((0, h * 1.004 if frente else h * .97, -.35 * D)); f += [(m * n + i, m * n + (i + 1) % n, len(V) - 1) for i in range(n)]
    return np.array(V), f


def rigido(A, B):
    a, b = A.mean(0), B.mean(0); U, _, Vt = np.linalg.svd((A - a).T @ (B - b)); d = np.sign(np.linalg.det(Vt.T @ U.T)); R = Vt.T @ np.diag([1, 1, d]) @ U.T; return lambda p: (p - a) @ R.T + b


def dentes(nome, X0, X, pai, cor=(.66, .57, .43), torto=1., semente=5):
    """`X0`: a pessoa de boca fechada; `X`: com a expressão. Cada arcada vai rígida atrás do osso."""
    from pessoa import no
    rng = np.random.default_rng(semente); md = bpy.data.materials.new(nome); md.use_nodes = True; t = md.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new
    # mais amarelo junto da gengiva, quase transparente no corte
    at = no(t, 'Attribute', _attribute_name='v'); ra = no(t, 'ValToRGB'); L(at.outputs['Fac'], ra.inputs[0]); e = ra.color_ramp.elements; c = np.array(cor); e[0].color = (*(c * [.92, .80, .62]), 1); e[1].color = (*(c * [.80, .84, .92]), 1); q = e.new(.45); q.color = (*c, 1)
    g = no(t, 'TexCoord'); nz = no(t, 'TexNoise', Scale=9., Detail=4.); L(g.outputs['Object'], nz.inputs['Vector']); mr = no(t, 'MapRange'); L(nz.outputs['Fac'], mr.inputs['Value']); mr.inputs['To Min'].default_value = .80; mr.inputs['To Max'].default_value = 1.12; sc = no(t, 'VectorMath', _operation='SCALE'); L(ra.outputs[0], sc.inputs[0]); L(mr.outputs[0], sc.inputs['Scale']); L(sc.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .20; b.inputs['Subsurface Weight'].default_value = .6; b.inputs['Subsurface Scale'].default_value = .012; b.inputs['Coat Weight'].default_value = .5; b.inputs['Coat Roughness'].default_value = .06
    mg = bpy.data.materials.new(nome + 'g'); mg.use_nodes = True; b = mg.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.50, .19, .17, 1); b.inputs['Roughness'].default_value = .28; b.inputs['Subsurface Weight'].default_value = .7; b.inputs['Subsurface Scale'].default_value = .025; b.inputs['Coat Weight'].default_value = .4
    for grupo, lista, cima in (('helper-upper-teeth', CIMA, True), ('helper-lower-teeth', BAIXO, False)):
        ids = sorted({i for f in F[grupo] for i, _ in f}); s, xz, yg, yc = _arcada(X0[ids], cima); leva = rigido(X0[ids], X[ids]); V, f, vv, base = [], [], [], 0; sinal = -1 if cima else 1; gx = []
        esc = (s[-1] - .03) / sum(l[0] for l in lista); d = 0.
        for k, (w, h, fina) in enumerate(lista):
            w = w * min(1.05, esc); m = d + w / 2; d += w
            for lado in (1, -1):
                j = lambda a: rng.normal(0, a) * torto; p = np.array([np.interp(m, s, xz[:, i]) for i in (0, 1)]); q = np.array([np.interp(min(m + .02, s[-1]), s, xz[:, i]) for i in (0, 1)]) - np.array([np.interp(max(m - .02, 0), s, xz[:, i]) for i in (0, 1)]); q /= np.hypot(*q); nr = np.array([q[1], -q[0]]); nr = nr * np.sign(nr @ (p - [0, -.27]))
                U, ff = _dente(w * 1.03, h, fina, k, cima, .042 if k < 3 else .058); a = j(.07) + (.20 * torto if cima and k == 1 and lado == 1 else 0); inc = j(.035); U = np.stack([U[:, 0] * np.cos(a) - U[:, 2] * np.sin(a) + U[:, 1] * inc, U[:, 1], U[:, 0] * np.sin(a) + U[:, 2] * np.cos(a)], 1); y0 = np.interp(m, s, yc) - sinal * h * (1 + j(.02))
                P = np.stack([p[0] + q[0] * U[:, 0] + nr[0] * U[:, 2], y0 + sinal * U[:, 1], p[1] + q[1] * U[:, 0] + nr[1] * U[:, 2]], 1); P[:, 0] *= lado; V.append(leva(P)); f += [tuple(base + i for i in (x if (lado * sinal > 0) else x[::-1])) for x in ff]; vv.append(U[:, 1] / h); base += len(P); gx.append((lado * m, y0, w))
        o = fardas.objeto(nome + grupo[7], np.concatenate(V), f); me = o.data; me.materials.append(md); me.polygons.foreach_set('use_smooth', [True] * len(f)); at_ = me.attributes.new('v', 'FLOAT', 'POINT'); at_.data.foreach_set('value', np.concatenate(vv).clip(0, 1).astype(np.float32)); o.parent = pai
        # gengiva: um rolo que desce entre um dente e outro
        gx.sort(); G = np.array(gx); u = np.linspace(-s[-1], s[-1], 260); au = np.abs(u); x, z = np.interp(au, s, xz[:, 0]) * np.where(u < 0, -1, 1), np.interp(au, s, xz[:, 1]); y0 = np.interp(u, G[:, 0], G[:, 1]); i = np.abs(u[:, None] - G[:, 0]).argmin(1); pap = np.clip(np.abs(u - G[i, 0]) / (G[i, 2] / 2), 0, 1) ** 2.2
        tx, tz = np.gradient(x), np.gradient(z); l = np.hypot(tx, tz); nx, nz_ = tz / l, -tx / l; sg = np.sign(nx * x + nz_ * (z + .27)); nx, nz_ = nx * sg, nz_ * sg; M = 16; R = []
        for m in range(M):
            a = 2 * np.pi * m / M; ca, sa = np.cos(a), np.sin(a); alt = -.075 * sa if sa > 0 else -sa * (.020 + .032 * pap); fora = ca * (.040 if ca > 0 else .055) - .012 - (.010 * pap if ca > 0 else 0); R.append(leva(np.stack([x + nx * fora, y0 + sinal * alt, z + nz_ * fora], 1)))
        R = np.stack(R, 1); n = len(u); ff = [(i * M + m, i * M + (m + 1) % M, (i + 1) * M + (m + 1) % M, (i + 1) * M + m) for i in range(n - 1) for m in range(M)]; o = fardas.objeto(nome + 'gengiva', R.reshape(-1, 3), ff); o.data.materials.append(mg); o.data.polygons.foreach_set('use_smooth', [True] * len(ff)); o.parent = pai
