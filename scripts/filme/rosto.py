"""Desenha o rosto vivo: move cada ponto da imagem pelo caminho da geometria (`campos.npz`, de `vivo.py`) e só então mistura as imagens vizinhas, que já estão no mesmo lugar.
Uma reamostragem só, da câmera até a pele."""
import json, os
from functools import lru_cache
import cv2
import numpy as np
from PIL import Image

cv2.setNumThreads(1)
NG, NB = 7, 5
G = (0., .22, .45, .72, 1.)


def pena(h, w, f):
    rx = np.clip(np.minimum(np.arange(w) + .5, w - np.arange(w) - .5) / f, 0, 1); ry = np.clip(np.minimum(np.arange(h) + .5, h - np.arange(h) - .5) / f, 0, 1); return ((rx * rx * (3 - 2 * rx))[None] * (ry * ry * (3 - 2 * ry))[:, None]).astype(np.float32)


def pega(im, x, y, borda=cv2.BORDER_REPLICATE, i=cv2.INTER_LINEAR):
    return cv2.remap(im, x, y, i, borderMode=borda)


def cenario_novo(d, info, ler):
    """O cenário atrás mudou depois de desenhada a tomada: troca o que havia (`velho`) pelo de agora (`limpo`) fora do recorte da pessoa, em todas as imagens dela, sem redesenhar o rosto."""
    if not os.path.exists(d + '/fundo/velho.png'):
        return ler
    wh = (info['w'], info['h']); f = lambda n: cv2.resize(np.asarray(Image.open(f'{d}/fundo/{n}.png').convert('RGB'), np.float32), wh, interpolation=cv2.INTER_CUBIC); D = (f('limpo') - f('velho')) * (1 - cv2.resize(np.asarray(Image.open(d + '/fundo/alfa.png').convert('RGBA'), np.float32)[..., 3] / 255, wh)[..., None])
    def le(n):
        q = ler(n); x, y = info['pedacos'][n][:2] if n in info['pedacos'] else (0, 0); h, w = q.shape[:2]; return q + D[y:y + h, x:x + w]
    return le


class Tomada:
    def __init__(s, d):
        s.d = d; s.info = json.load(open(d + '/info.json')); s.n = s.info.get('quadros'); ler = lambda n: np.asarray(Image.open(f'{d}/{n}.png').convert('RGB'), np.float32); ler = cenario_novo(d, s.info, ler); s.base = ler('base') if not s.n or s.info['canto'] else None; s.fixa = s.base; s.vivo = False; P = s.info['pedacos']
        if os.path.exists(d + '/fundo/q287.png'):  # a tropa que se mexe atrás: some a diferença para o pátio vazio, fora do recorte da pessoa
            f_ = lambda n: np.asarray(Image.open(f'{d}/fundo/{n}.png').convert('RGB'), np.float32); wh = (s.info['w'], s.info['h']); s.limpo = f_('limpo'); s.vazio = 1 - cv2.resize(np.asarray(Image.open(d + '/fundo/alfa.png').convert('RGBA'), np.float32)[..., 3] / 255, wh)[..., None]; s.tropa = lambda k: s.fixa + cv2.resize(f_(f'q{k % 288:03d}') - s.limpo, wh, interpolation=cv2.INTER_CUBIC) * s.vazio
        else:
            s.tropa = None
        try:
            s.f = {k: v.astype(np.float32) for k, v in np.load(d + '/campos.npz').items()}
        except FileNotFoundError:
            return
        s.vivo = True; h, w = s.base.shape[:2]; Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
        # expressões: o que muda de cor depois de desfeito o movimento
        s.res = {}
        for n in 'stcd':
            if n in P:
                x0, y0 = P[n][:2]; im = ler(n); hh, ww = im.shape[:2]; f = s.f['e_' + n]; al = pega(im, X[y0:y0 + hh, x0:x0 + ww] + f[y0:y0 + hh, x0:x0 + ww, 0] - x0, Y[y0:y0 + hh, x0:x0 + ww] + f[y0:y0 + hh, x0:x0 + ww, 1] - y0, i=cv2.INTER_CUBIC); s.res[n] = (x0, y0, cv2.GaussianBlur(al - s.base[y0:y0 + hh, x0:x0 + ww], (0, 0), .7) * pena(hh, ww, 14)[..., None])
        # olhos: todas as imagens na mesma caixa
        x0, y0, x1, y1 = P['b5']; s.olho = (x0, y0); base = s.base[y0:y1, x0:x1]; s.ol = {'0': base}
        for n in P:
            if n[0] in 'bgq':
                im = ler(n); a, b = x0 - P[n][0], y0 - P[n][1]; im = im[b:b + y1 - y0, a:a + x1 - x0] if a > 0 or b > 0 else im; s.ol[n] = im if im.shape == base.shape else cv2.resize(im, base.shape[1::-1])
        s.mo = pena(*base.shape[:2], 12)[..., None]
        if 'boca_caixa' in s.info:
            x0, y0, x1, y1 = s.info['boca_caixa']; s.bc = (x0, y0, x1, y1); s.bo = {}
            for n in [k for k in P if k[0] in 'mfp']:
                q = s.base[y0:y1, x0:x1].copy(); a, b = P[n][0] - x0, P[n][1] - y0; im = ler(n); hh, ww = im.shape[:2]; hh, ww = min(hh, q.shape[0] - b), min(ww, q.shape[1] - a); m = pena(hh, ww, 10)[..., None]; q[b:b + hh, a:a + ww] = q[b:b + hh, a:a + ww] * (1 - m) + im[:hh, :ww] * m; s.bo[n] = q
            s.bo['m0n'] = s.base[y0:y1, x0:x1]; s.mb = pena(y1 - y0, x1 - x0, 16)

    def passa(s, u, t0=0.):
        """Tomada feita quadro a quadro: põe a imagem do instante u."""
        if s.tropa:
            s.base = s.tropa(int(u * 24 + .5) + int(t0 * 18.5) % 140)
        if s.n:
            p = s.info.get('passo', 1); wh = (s.info['w'], s.info['h']); ab_ = lambda k: Image.open(f'{s.d}/q{min(s.n - 1, max(0, k)) // p * p:03d}.png').convert('RGB'); ler_ = lambda k: np.asarray((lambda i: i if s.info['canto'] or i.size == wh else i.resize(wh, Image.LANCZOS))(ab_(k)), np.float32); k = int(u * 24 + .5); q = ler_(k)
            if p > 1 and k % p:  # movimento muito lento, desenhado de `passo` em `passo`: o quadro do meio é a mistura dos vizinhos
                q = q + (ler_(k // p * p + p) - q) * (k % p / p)
            if s.info['canto']:
                x, y = s.info['canto']; h, w = q.shape[:2]; m = pena(h, w, 8)[..., None]; y == 0 and m.__setitem__(slice(0, 8), m[8:9]); m[-8:] = m[-9:-8] if y + h >= s.fixa.shape[0] else m[-8:]; s.base = s.fixa.copy(); s.base[y:y + h, x:x + w] += (q - s.base[y:y + h, x:x + w]) * m
            else:
                s.base = q

    def expressao(s, C):
        """Força de cada expressão ponto a ponto: a metade de cima e a de baixo do rosto separadas, e um lado um pouco mais que o outro."""
        if not hasattr(s, 'm_cima'):
            h, w = s.base.shape[:2]; X0, Y0, X1, Y1 = s.info.get('boca_caixa') or (s.olho[0], s.olho[1] + 90, s.olho[0] + s.ol['0'].shape[1], s.olho[1] + 160); oy = s.olho[1] + s.ol['0'].shape[0] / 2; by = (Y0 + Y1) / 2; cx = (X0 + X1) / 2 * .5 + (s.olho[0] + s.ol['0'].shape[1] / 2) * .5; e = s.ol['0'].shape[1] * .22
            u = np.clip((np.arange(h, dtype=np.float32) - oy - .22 * (by - oy)) / (.42 * (by - oy)), 0, 1); u = 1 - u * u * (3 - 2 * u); s.m_cima = np.repeat(u[:, None], w, 1); s.m_lado = np.tanh((np.arange(w, dtype=np.float32) - cx) / e)[None]
        r = {}
        for n in s.res:
            a, b = C[n], C.get(n + 'u', C[n])
            if max(a, b) > .01:
                r[n] = ((s.m_cima * (b - a) + a) * (1 + s.m_lado * C.get('torto', 0.) * (.5 if n in 'sd' else 1.))).astype(np.float32)
        return r

    def olhos(s, C):
        """Mistura só entre passos vizinhos do caminho do olho e da pálpebra."""
        g = C['olhar']; k = max(g, key=g.get) if g else 0; u = g.get(k, 0) if g else 0; tem = f'g{k}{NG}' in s.ol; u = min(1., u) * NG if tem else 0; u = max(u, min(C['micro'], NG)) if f'g{k}1' in s.ol else 0; b = min(1., C['b']); i = min(NG - 1, int(u)); a = u - i; nome = lambda j: f'g{k}{j}' if j else '0'; aberto = s.ol[nome(i)] * (1 - a) + s.ol[nome(i + 1)] * a if a > .01 else s.ol[nome(i)]
        if b < .01:
            return aberto
        def fecha(lista):
            x = b * (len(lista) - 1); j = min(len(lista) - 2, int(x)); return j, x - j, lista
        v = u / NG; j, a, L = fecha(['0'] + [f'b{q}' for q in range(1, NB + 1)]); A = [s.ol[n] for n in L]; r = (aberto if j == 0 else A[j]) * (1 - a) + A[j + 1] * a
        if v > .05 and f'q{k}1' in s.ol:
            j, a, L = fecha([nome(NG), f'q{k}1', f'q{k}2', f'b{NB}']); r2 = (aberto if j == 0 else s.ol[L[j]]) * (1 - a) + s.ol[L[j + 1]] * a; r = r * (1 - v) + r2 * v
        return r

    def pesos_boca(s, est):
        a, r, f, p, _ = est; a = min(1., a); r = float(np.clip(r, -1, 1)); i = min(3, max(j for j in range(4) if G[j] <= a)); u = (a - G[i]) / (G[i + 1] - G[i]); fala = min(1., a * 4); W = {}
        for j, w in ((i, 1 - u), (i + 1, u)):
            for c, v in (('e', max(0, -r)), ('n', 1 - abs(r)), ('o', max(0, r))):
                k = f'm{j}{c}'; W[k] = W.get(k, 0) + w * v * (1 if j or c == 'n' else fala)
        W['m0n'] = W.get('m0n', 0) + max(0, 1 - sum(W.values())); f, p = f * .85, p * .75; q = 1 - min(1, f + p); W = {k: v * q for k, v in W.items()}; W['f'] = f; W['p'] = p; t = sum(W.values()); return {k: v / t for k, v in W.items() if v > .004}

    def desenha(s, px, py, C, est):
        """Cor em cada ponto (px, py) da imagem, com a pessoa na pose C e a boca `est`."""
        if not s.vivo:
            return pega(s.base, px, py, i=cv2.INTER_CUBIC)
        F = np.zeros_like(s.f['c_nod']); seg = max(C['segue'].values(), default=0) * C.get('pende', 6.) * C.get('sinal', 1)
        for n, v in (('c_nod', (C['nod'] + seg) / 4.), ('c_vira', C['vira'] / 4.), ('c_tomba', C['tomba'] / 4.), ('t_frente', C['frente']), ('t_lado', C['lado']), ('t_vira', C['corpo']), ('t_ar', C['ar']), ('t_ombro', C['ombro'])):
            if abs(v) > .002:
                F += s.f[n] * v
        E = np.zeros_like(F); expr = s.expressao(C)
        for n, v in expr.items():
            E += s.f['e_' + n] * v[..., None]
        def desfaz(F, x, y, n=3):
            a, b = x, y
            for _ in range(n):
                d = pega(F, a, b); a, b = x - d[..., 0], y - d[..., 1]
            return a, b
        x1, y1 = desfaz(F, px, py); x0, y0 = desfaz(E, x1, y1, 3) if expr else (x1, y1); aberta = min(1., est[0] * 2.5) if est else 0.; R = s.base.copy(); dif = np.zeros_like(R)
        for n, v in expr.items():
            a, b, q = s.res[n]; dif[b:b + q.shape[0], a:a + q.shape[1]] += q * v[b:b + q.shape[0], a:a + q.shape[1], None]
        a, b = s.olho; o = s.olhos(C)
        if abs(C.get('b2', C['b']) - C['b']) > .01:
            o2 = s.olhos({**C, 'b': C['b2']}); x_ = np.clip((np.arange(o.shape[1], dtype=np.float32) / o.shape[1] - .44) / .12, 0, 1)[None, :, None]; o = o * (1 - x_) + o2 * x_
        hh, ww = o.shape[:2]; calma = 1 - .75 * max(min(1, C['b']), max(C['olhar'].values(), default=0)); dif[b:b + hh, a:a + ww] *= 1 - (1 - calma) * s.mo; R[b:b + hh, a:a + ww] += (o - R[b:b + hh, a:a + ww]) * s.mo; R += dif; im = pega(R, x0, y0, i=cv2.INTER_CUBIC)
        W = s.pesos_boca(est) if est and hasattr(s, 'bo') else None
        if W and not (len(W) == 1 and 'm0n' in W):
            X0, Y0, X1, Y1 = s.bc; d = (x0 > X0 - 1) & (x0 < X1) & (y0 > Y0 - 1) & (y0 < Y1); li, co = np.where(d.any(1))[0], np.where(d.any(0))[0]
            if len(li) and len(co):
                z = np.s_[li[0]:li[-1] + 1, co[0]:co[-1] + 1]; bx, by = x0[z] - X0, y0[z] - Y0; D = sum(s.f['b_' + n] * v for n, v in W.items()); a, b = bx, by
                for _ in range(9):
                    q = pega(D, a, b); a, b = a + .7 * (bx - q[..., 0] - a), b + .7 * (by - q[..., 1] - b)
                M = 0
                for n, v in W.items():
                    q = pega(s.f['b_' + n] - D, a, b); M = M + v * pega(s.bo[n], bx + q[..., 0], by + q[..., 1], i=cv2.INTER_CUBIC)
                m = pega(s.mb, bx, by, cv2.BORDER_CONSTANT)[..., None]; extra = pega(dif[Y0:Y1, X0:X1], bx, by) * (1 - .6 * aberta); im[z] = im[z] * (1 - m) + (M + extra) * m
        return im


@lru_cache(4)
def tomada(d):
    return Tomada(d)
