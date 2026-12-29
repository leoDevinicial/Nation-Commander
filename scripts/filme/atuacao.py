"""A atuação: o que o rosto, a cabeça e o tronco de cada pessoa fazem a cada instante, a partir das falas, dos silêncios e dos gestos do roteiro.
Nada aqui salta: tudo passa por mola ou por arranco mínimo. Os olhos vão primeiro, a pálpebra com eles, a cabeça chega depois; o ar entra antes da frase e a expressão começa antes da palavra."""
from functools import lru_cache
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

HZ = 96
NG = 7
JEITO = {  # como cada um é: (quanto a cabeça mexe, inclinação de base, respiração, pisca a cada ... s, rosto em repouso)
    'amanda': dict(cabeca=1.0, tomba=1.6, ar=1.0, pisca=3.2, base={'d': .10}), 'alarcon': dict(cabeca=.75, tomba=-.6, ar=1.1, pisca=3.8, base={'t': .06, 'd': .06}),
    'henderson': dict(cabeca=.62, tomba=.4, ar=.9, pisca=4.6, base={'t': .10}), 'karl': dict(cabeca=1.35, tomba=1.0, ar=1.0, pisca=2.8, base={}), 'wufei': dict(cabeca=.9, tomba=.5, ar=.9, pisca=3.2, base={'d': .05})}


def arranco(t, t0, dur):
    """Passagem de 0 a 1 com o menor solavanco possível: a curva da mão e do olho humanos."""
    u = np.clip((t - t0) / dur, 0, 1); return u ** 3 * (10 - 15 * u + 6 * u * u)


def mola(alvo, w, z=1., x0=None):
    """Segue o alvo como massa presa por mola: `w` a pressa (rad/s), `z` < 1 passa um pouco e volta."""
    x = float(alvo[0] if x0 is None else x0); v = 0.; r = np.empty(len(alvo)); d = 1 / HZ
    for i, a in enumerate(alvo):
        v += (w * w * (a - x) - 2 * z * w * v) * d; x += v * d; r[i] = x
    return r


def ruido(t, s, f=1.):
    return sum(np.sin(2 * np.pi * f * k * t + (s * 12.9898 * (j + 1)) % 6.283) * w for j, (k, w) in enumerate(((.13, .5), (.29, .32), (.61, .18))))


def semente(s):
    return sum(ord(c) * 31 ** i for i, c in enumerate(s)) % 100003


class Atuacao:
    """Canais de uma pessoa numa tomada, do começo ao fim do filme, a HZ por segundo."""

    def __init__(s, T, F, boca, tom, quem, dono):
        n = int(T.fim * HZ) + HZ; t = np.arange(n) / HZ; r = np.random.default_rng(semente(tom) + 11); J = JEITO[quem]; s.t = t; s.c = {}; falas = [(a, F[v]['falas'][i], b, k) for a, v, i, _, k in T.falas for b in [boca(v, i)] if dono.get(v, v) == quem]
        e = np.zeros(n); fala = np.zeros(n)
        for a, d, b, _ in falas:  # voz: energia da fala nesta linha do tempo
            u = (t - a + .3) * 200; m = (u >= 0) & (u < len(b[4]) - 1); e[m] = np.interp(u[m], np.arange(len(b[4])), b[4]); fala[(t > a) & (t < a + d['fim'] - d['ini'])] = 1
        frase = gaussian_filter1d(e, .30 * HZ); silaba = gaussian_filter1d(e, .06 * HZ); picos, _ = find_peaks(silaba, distance=int(.28 * HZ), prominence=.16)
        C = [(a, b_[0]) for a, b_ in zip([c[0] for c in T.cortes], [c[1:] for c in T.cortes])]; gest = [g for g in T.gestos if g[1] == tom]
        # ---- olhos: caminho até o alvo; `g` por alvo, de 0 a NG
        olhar = {}
        for q0, _, pose, dur, fo, so, de in gest:
            if pose[0] == 'o' and pose[1:].isdigit():
                k = int(pose[1]); g = olhar.setdefault(k, np.zeros(n)); g[:] = np.maximum(g, fo * arranco(t, q0, .27) * (1 - arranco(t, q0 + dur, .25)))
        micro = np.zeros(n); q = 0.
        while q < T.fim:  # o olho parado não é parado: pequenos saltos entre um olho e outro de quem está à frente
            d = r.uniform(.5, 1.9); micro[int(q * HZ):int((q + d) * HZ)] = r.choice([0, 0, .35, .7, .9]) * r.random(); q += d
        s.olhar = {k: g for k, g in olhar.items()}; s.micro = gaussian_filter1d(micro, .018 * HZ)
        # ---- piscar: fecha em 90 ms, abre em 200; vem no fim da frase e junto com a troca de olhar
        P = []; q = r.uniform(.6, 2.); fixo = [(g[0], g[0] + g[3]) for g in gest if g[2] == 'fixo']
        while q < T.fim:
            P.append((q, 1.)); q += max(.7, r.gamma(4., J['pisca'] / 4.)); r.random() < .10 and P.append((q - .3 + .02, .9))
        P += [(a + d['fim'] - d['ini'] + r.uniform(.05, .25), 1.) for a, d, _, _ in falas if r.random() < .5] + [(g[0] + .02, .85) for g in gest if g[2][0] == 'o' and g[2] != 'ombro' and r.random() < .6] + [(g[0], g[4]) for g in gest if g[2][0] == 'b']; b = np.zeros(n); ult = -9
        for a, f in sorted(P):
            if a - ult < .42 or any(x - .1 < a < y for x, y in fixo):
                continue
            ult = a; u = t - a; b = np.maximum(b, f * np.where(u < .10, arranco(t, a, .10), 1 - arranco(t, a + .125, .22)))
        s.c['b'] = b
        # ---- expressão: começa 0,2 s antes da palavra e demora a ir embora
        for x in 'stcd':
            alvo = np.full(n, J['base'].get(x, 0.)); s.c[x] = alvo
        def soma(x, a, b_, f):
            s.c[x][(t >= a) & (t < b_)] = np.maximum(s.c[x][(t >= a) & (t < b_)], 0) + f
        for a, d, _, k in falas:
            fim = a + d['fim'] - d['ini']
            for chave, x, f in (('sorri', 'c', 1.), ('seco', 't', .8), ('amolece', 'd', .8), ('dor', 'd', 1.), ('ergue', 's', 1.), ('duro', 't', 1.)):
                k.get(chave) and soma(x, a - .28, fim + (.55 if chave != 'seco' else .2), k[chave] * f)
        for q0, _, pose, dur, fo, so, de in gest:
            if pose in ('s', 't', 'c', 'd'):
                soma(pose, q0, q0 + dur, fo)
        for i in picos:  # a sobrancelha marca a palavra forte, uma em cada três
            if r.random() < .34:
                j = max(0, i - int(.06 * HZ)); s.c['s'][j:j + int(.26 * HZ)] += .34 * r.uniform(.5, 1.)
        for x, w in (('s', 13.), ('t', 9.), ('c', 6.5), ('d', 5.)):
            s.c[x] = np.clip(mola(s.c[x], w, 1.) + .035 * ruido(t, semente(tom + x), 1.6), 0, 1.1)
        # ---- cabeça: postura nova a cada frase, batida na sílaba forte, e vai atrás dos olhos
        nod, vira, tomba = np.zeros(n), np.zeros(n), np.full(n, J['tomba']); q = 0.; marcos = sorted([(a - .15, 1.) for a, *_ in falas] + [(a + (d['fim'] - d['ini']) * .55, .7) for a, d, *_ in falas if d['fim'] - d['ini'] > 2.4]); i = 0
        while q < T.fim:
            prox = next((m for m in marcos if m[0] > q + .4), (T.fim, 0)); d = min(prox[0] - q, r.uniform(1.8, 3.8)); f = J['cabeca'] * (1. if fala[min(n - 1, int((q + .4) * HZ))] else .62); m = slice(int(max(0, q) * HZ), int((q + d) * HZ) + 1); nod[m] = r.normal(0, 1.0) * f; vira[m] = r.normal(0, 1.7) * f; tomba[m] = J['tomba'] + r.normal(0, 1.1) * f; q += max(d, .2)
        for q0, _, pose, dur, fo, so, de in gest:
            m = (t >= q0) & (t < q0 + dur)
            if pose in ('nod', 'vira', 'tomba'):
                {'nod': nod, 'vira': vira, 'tomba': tomba}[pose][m] = fo
        nod, vira, tomba = mola(nod, 5.2, .92), mola(vira, 4.6, .95), mola(tomba, 3.8, 1.); bat = np.zeros(n)
        for i in picos:
            j = slice(i - 2, i + int(.10 * HZ)); bat[max(0, i - 2):j.stop] += r.uniform(.5, 1.5) * J['cabeca']
        nod += mola(bat, 13., .8) * 1.5; desce = {}
        for q0, _, pose, dur, fo, so, de in gest:
            if pose[0] == 'o' and pose[1:].isdigit():
                a = np.zeros(n); a[(t >= q0 + .07) & (t < q0 + dur + .05)] = fo; desce[int(pose[1])] = desce.get(int(pose[1]), 0) + a
        s.segue = {k: mola(a, 6.2, .95) for k, a in desce.items()}; s.c['nod'], s.c['vira'], s.c['tomba'] = nod + .35 * ruido(t, 3, 2.1), vira + .4 * ruido(t, 4, 1.7), tomba + .3 * ruido(t, 5, 1.5)
        # ---- tronco: respira, e puxa o ar antes de cada fala
        fase = np.cumsum(np.full(n, .235 * J['ar'] / HZ)) + .02 * np.sin(t * .7); u = fase % 1; ar = np.where(u < .38, arranco(u, 0, .38), 1 - arranco(u, .42, .58)) * (1 - .7 * np.clip(frase * 2, 0, 1)); puxa = np.zeros(n)
        for a, d, *_ in falas:
            puxa[(t > a - .42) & (t < a - .04)] = .75 + .25 * min(1, (d['fim'] - d['ini']) / 3)
        s.c['ar'] = gaussian_filter1d(ar, .08 * HZ) * .85 + mola(puxa, 7., 1.); fr, la, tv, om = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n)
        for q0, _, pose, dur, fo, so, de in gest:
            m = (t >= q0) & (t < q0 + dur)
            for nome, v in (('frente', fr), ('lado', la), ('corpo', tv), ('ombro', om)):
                if pose == nome:
                    v[m] = fo
        s.c['frente'], s.c['lado'], s.c['corpo'] = mola(fr, 3., 1.) + .16 * ruido(t, 6 + semente(tom) % 9, 1.3) + .22 * gaussian_filter1d(frase, .3 * HZ), mola(la, 2.8, 1.) + .30 * ruido(t, 8 + semente(tom) % 7, 1.), mola(tv, 3., 1.) + .22 * ruido(t, 9 + semente(tom) % 5, .9); s.c['ombro'] = mola(om, 8., .9)

    def em(s, t):
        x = t * HZ; i = int(x); u = x - i; f = lambda a: float(a[i] * (1 - u) + a[i + 1] * u); r = {k: f(a) for k, a in s.c.items()}; r['olhar'] = {k: f(a) for k, a in s.olhar.items()}; r['segue'] = {k: f(a) for k, a in s.segue.items()}; r['micro'] = f(s.micro); return r
