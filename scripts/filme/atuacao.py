"""A atuação: o que o rosto, a cabeça e o tronco de cada pessoa fazem a cada instante, a partir das falas, dos silêncios e dos gestos do roteiro.
Nada aqui salta: tudo passa por mola ou por arranco mínimo. Os olhos vão primeiro, a pálpebra com eles, a cabeça chega depois; o ar entra antes da frase e a expressão começa antes da palavra."""
from functools import lru_cache
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

HZ = 96
NG = 7
# Como cada um é. cabeca: quanto mexe; tomba: inclinação de base; ar: respiração; pisca: a cada tantos segundos; base: rosto em repouso ('cu' = só os olhos do sorriso, 'du' = só a testa da tristeza);
# torto: para que lado e quanto a expressão nasce torta; acena: quanto responde com a cabeça ao escutar; foge: quanto desvia o olhar ao pensar; some: pressa com que a expressão vai embora
# `graca`: quanto o sorriso rende; `eco`: quanto do sorriso (ou da dor) do outro passa para ele enquanto escuta; `marca`: quantas palavras fortes levam a sobrancelha
JEITO = {
    'amanda': dict(cabeca=1.0, tomba=1.6, ar=1.0, pisca=3.4, base={'cu': .10, 'du': .08}, torto=.16, acena=.8, foge=.8, some=1.9, graca=1.15, eco=.80, marca=.32), 'alarcon': dict(cabeca=.78, tomba=-.6, ar=1.1, pisca=3.9, base={'tu': .03, 'cu': .13, 'c': .03, 'du': .06}, torto=-.34, acena=.9, foge=1., some=1.7, graca=1.22, eco=.62, marca=.34),
    'henderson': dict(cabeca=.58, tomba=.4, ar=.9, pisca=4.9, base={'tu': .10}, torto=.30, acena=.12, foge=.35, some=3.0, graca=1., eco=.10, marca=.30), 'karl': dict(cabeca=1.35, tomba=1.0, ar=1.05, pisca=2.7, base={}, torto=.42, acena=1., foge=1.2, some=2.4, graca=1.25, eco=.90, marca=.40), 'wufei': dict(cabeca=.95, tomba=.5, ar=.95, pisca=3.1, base={'du': .05}, torto=-.12, acena=1., foge=.7, some=2.6, graca=1.1, eco=.45, marca=.32)}
CARAS = ('s', 't', 'c', 'd', 'su', 'tu', 'cu', 'du')


def arranco(t, t0, dur):
    """Passagem de 0 a 1 com o menor solavanco possível: a curva da mão e do olho humanos."""
    u = np.clip((t - t0) / dur, 0, 1); return u ** 3 * (10 - 15 * u + 6 * u * u)


def mola(alvo, w, z=1., x0=None):
    """Segue o alvo como massa presa por mola: `w` a pressa (rad/s), `z` < 1 passa um pouco e volta."""
    x = float(alvo[0] if x0 is None else x0); v = 0.; r = np.empty(len(alvo)); d = 1 / HZ; W = np.broadcast_to(np.asarray(w, float), (len(alvo),)).tolist()
    for i, a in enumerate(alvo):
        w = W[i]; v += (w * w * (a - x) - 2 * z * w * v) * d; x += v * d; r[i] = x
    return r


def nasce(alvo, sobe, some):
    """Expressão: nasce numa pressa e se desfaz noutra, bem mais devagar; nunca liga nem desliga."""
    x, y = float(alvo[0]), float(alvo[0]); r = np.empty(len(alvo)); d = 1 / HZ
    for i, a in enumerate(alvo):
        w = sobe if a > x else some; x += (a - x) * w * d; y += (x - y) * w * 1.6 * d; r[i] = y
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
                k = int(pose[1]); g = olhar.setdefault(k, np.zeros(n)); g[:] = np.maximum(g, fo * arranco(t, q0, .26 + .12 * fo) * (1 - arranco(t, q0 + dur, .24 + .12 * fo)))
        outros = [(a, a + F[v]['falas'][i]['fim'] - F[v]['falas'][i]['ini']) for a, v, i, _, k in T.falas if dono.get(v, v) != quem]; preso = [(g[0] - .5, g[0] + g[3] + .6) for g in gest if g[2][0] == 'o' and g[2] != 'ombro'] + [(g[0], g[0] + g[3]) for g in gest if g[2] == 'fixo']; solto = lambda a, d: not any(a < y and a + d > x for x, y in preso)
        # quem procura a palavra tira o olho do outro um instante; quem escuta também descansa o olhar, menos
        if olhar or tom in ('cam-alarcon', 'cam-karl'):
            g = olhar.setdefault(min(olhar) if olhar else 0, np.zeros(n))
            for a, p, m_ in sorted([(a + r.uniform(-.35, .10), .42, .34) for a, d, _, _ in falas if d['fim'] - d['ini'] > .7] + [(a + (b_ - a) * r.uniform(.3, .8), .20, .22) for a, b_ in outros if b_ - a > 1.2]):
                d = r.uniform(.35, 1.0)
                if r.random() < p * J['foge'] and solto(a, d):
                    f = m_ * r.uniform(.55, 1.15); g[:] = np.maximum(g, f * arranco(t, a, .16 + .2 * f) * (1 - arranco(t, a + d, .15 + .2 * f)))
        micro = np.zeros(n); q = 0.
        while q < T.fim:  # o olho parado não é parado: pequenos saltos entre um olho e outro de quem está à frente
            d = r.uniform(.5, 1.9); micro[int(q * HZ):int((q + d) * HZ)] = r.choice([0, 0, .35, .7, .9]) * r.random(); q += d
        s.olhar = {k: g for k, g in olhar.items()}; s.micro = gaussian_filter1d(micro, .018 * HZ)
        # ---- piscar: fecha em 90 ms, abre em 200; vem no fim da frase e junto com a troca de olhar
        P = []; q = r.uniform(.6, 2.); fixo = [(g[0], g[0] + g[3]) for g in gest if g[2] == 'fixo']
        while q < T.fim:
            P.append((q, 1.)); q += max(.7, r.gamma(4., J['pisca'] / 4.)); r.random() < .10 and P.append((q - .3 + .02, .9))
        P += [(a + d['fim'] - d['ini'] + r.uniform(.05, .25), 1.) for a, d, _, _ in falas if r.random() < .5] + [(b_ + r.uniform(.0, .3), 1.) for a, b_ in outros if r.random() < .28] + [(g[0] + .02, .85) for g in gest if g[2][0] == 'o' and g[2] != 'ombro' and r.random() < .6] + [(g[0], g[4]) for g in gest if g[2][0] == 'b']; b = np.zeros(n); ult = -9
        for a, f in sorted(P):
            if a - ult < .42 or any(x - .1 < a < y for x, y in fixo):
                continue
            ult = a; u = t - a; lenta = r.random() < .13; fe, ab = r.uniform(.080, .115) * (1.5 if lenta else 1), r.uniform(.17, .29) * (1.6 if lenta else 1); b = np.maximum(b, f * np.where(u < fe, arranco(t, a, fe), 1 - arranco(t, a + fe + (.06 if lenta else .02), ab)))
        s.c['b'] = b; s.c['b2'] = np.concatenate([[0.], b[:-1]]) * .985  # um olho chega um nada depois do outro
        # ---- expressão: começa 0,2 s antes da palavra e demora a ir embora
        # 's' 't' 'c' 'd' movem a boca e a bochecha; com 'u', a testa e os olhos: sorriso de olho, testa triste e canto de boca andam separados, como na gente
        for x in CARAS:
            s.c[x] = np.full(n, J['base'].get(x, 0.))
        def soma(x, a, b_, f, u=1., antes=.10):
            for y_, g_, q_ in ((x, f, 0.), (x + 'u', f * u, antes)):  # o olho começa antes da boca
                m = (t >= a - q_) & (t < b_ + q_); s.c[y_][m] = np.maximum(s.c[y_][m], 0) + g_
        for a, d, _, k in falas:
            fim = a + d['fim'] - d['ini']; dv = r.uniform(.8, 1.15)
            for chave, x, f, u in (('sorri', 'c', J['graca'], 1.32), ('seco', 't', .8, 1.), ('amolece', 'd', .55, 1.3), ('dor', 'd', .9, 1.15), ('ergue', 's', 1., 1.), ('duro', 't', 1., 1.), ('olhos', 'c', .25, 3.)):
                k.get(chave) and soma(x, a - .28 * dv, fim + (.55 if chave != 'seco' else .2) * dv, k[chave] * f, u)
        # reação: o sorriso e a dor do outro chegam a quem escuta, menores e com o atraso de gente (0,25 a 0,5 s); ficam um pouco depois
        gesto = []  # (início, fim, nod, vira, tomba) que a cabeça faz junto com a expressão
        for a, v, i, _, k in T.falas:
            if dono.get(v, v) != quem and v in F:
                fim = a + F[v]['falas'][i]['fim'] - F[v]['falas'][i]['ini']; at = r.uniform(.25, .5)
                for chave, x, f, u in (('sorri', 'c', .72, 1.5), ('amolece', 'd', .35, 1.4), ('dor', 'd', .55, 1.4), ('olhos', 'c', .20, 3.)):
                    if k.get(chave):
                        soma(x, max(a + at, fim - .9), fim + r.uniform(.5, 1.1), k[chave] * f * J['eco'], u); chave == 'sorri' and k[chave] * J['eco'] > .12 and gesto.append((max(a + at, fim - .8), fim + .7, .5, 0., 1.1))
            elif dono.get(v, v) == quem:
                fim = a + F[v]['falas'][i]['fim'] - F[v]['falas'][i]['ini']; f = k.get('sorri', 0) * J['graca']
                f and gesto.append((a - .1, fim + .4, -.9 * min(1, f * 2.4), 0., 1.5 * min(1, f * 2.4)))
                if k.get('seco'):  # a ironia: depois da palavra seca, o queixo sobe um nada e fica um canto de boca, só de um lado
                    soma('c', fim - .15, fim + r.uniform(.7, 1.1), .16 * min(1., k['seco'] * 1.6), 1.2); gesto.append((fim - .25, fim + .9, -1.3, 0., -.8))
                (k.get('amolece') or k.get('dor')) and gesto.append((a, fim + .5, 1.1, 0., .9))
        for q0, _, pose, dur, fo, so, de in gest:
            if pose in CARAS:
                soma(pose[0], q0, q0 + dur, fo) if len(pose) == 1 else s.c[pose].__setitem__((t >= q0) & (t < q0 + dur), fo)
        for i in picos:  # a sobrancelha marca a palavra forte, uma em cada quatro
            if r.random() < J['marca']:
                j = max(0, i - int(.06 * HZ)); s.c['su'][j:j + int(.26 * HZ)] += .36 * r.uniform(.4, 1.) * min(1.2, J['cabeca'])
        for a, b_ in outros:  # escutar: a atenção mexe pouco e atrasada, e nem sempre
            if r.random() < .34:
                j = a + (b_ - a) * r.uniform(.35, 1.) + r.uniform(.15, .45); y_, f = [('su', .22), ('tu', .20), ('du', .24), ('t', .0)][r.integers(0, 4)]; m = (t >= j) & (t < j + r.uniform(.5, 1.3)); s.c[y_][m] += f * r.uniform(.5, 1.)
        for x, w, v in (('s', 13., 4.5), ('t', 8., 2.6), ('c', 5.2, J['some']), ('d', 4., 1.7)):
            for y_ in (x, x + 'u'):
                y0 = np.clip(nasce(s.c[y_], w, v) + .030 * ruido(t, semente(tom + y_), 1.6), 0, 1.4); s.c[y_] = np.where(y0 > .5, .5 + .3 * np.tanh((y0 - .5) / .3), y0) if x == 'c' else np.minimum(y0, 1.1)  # o sorriso cresce cada vez menos: nunca vira careta
        s.c['torto'] = J['torto'] + .16 * ruido(t, semente(tom) % 83, .5)
        # ---- cabeça: postura nova a cada frase, batida na sílaba forte, e vai atrás dos olhos
        nod, vira, tomba = np.zeros(n), np.zeros(n), np.full(n, J['tomba']); q = 0.; marcos = sorted([(a - .15, 1.) for a, *_ in falas] + [(a + (d['fim'] - d['ini']) * .55, .7) for a, d, *_ in falas if d['fim'] - d['ini'] > 2.4]); i = 0
        while q < T.fim:
            prox = next((m for m in marcos if m[0] > q + .4), (T.fim, 0)); d = min(prox[0] - q, r.uniform(1.8, 3.8)); f = J['cabeca'] * (1. if fala[min(n - 1, int((q + .4) * HZ))] else .62); m = slice(int(max(0, q) * HZ), int((q + d) * HZ) + 1); nod[m] = r.normal(0, 1.0) * f; vira[m] = r.normal(0, 1.7) * f; tomba[m] = J['tomba'] + r.normal(0, 1.1) * f; q += max(d, .2)
        for q0, _, pose, dur, fo, so, de in gest:
            m = (t >= q0) & (t < q0 + dur)
            if pose in ('nod', 'vira', 'tomba'):
                {'nod': nod, 'vira': vira, 'tomba': tomba}[pose][m] = fo
        pr = np.ones(n); q = 0.
        while q < T.fim:  # cada mudança tem a sua velocidade: umas decididas, outras arrastadas
            d = r.uniform(1.2, 4.); pr[int(q * HZ):int((q + d) * HZ)] = r.uniform(.62, 1.3); q += d
        pr = gaussian_filter1d(pr, .2 * HZ); quieta = gaussian_filter1d((ruido(t, semente(tom) % 61, .45) > .05).astype(float), .5 * HZ) * .55 + .45  # há trechos de quase nenhum movimento
        nod, vira, tomba = mola(nod * quieta, 5.0 * pr, .90), mola(vira * quieta, 4.4 * pr, .93), mola(J['tomba'] + (tomba - J['tomba']) * quieta, 3.6 * pr, 1.); bat = np.zeros(n); sim = np.zeros(n)
        for a, b_ in outros:
            if r.random() < .30 * J['acena']:
                j = b_ - r.uniform(0, .5) if b_ - a > 1. else b_ + r.uniform(.1, .4); m = (t >= j) & (t < j + r.uniform(.22, .34)); sim[m] = r.uniform(1.2, 2.4)
        nod += mola(sim, 7.5, .72); lado_ = 1. if J['tomba'] >= 0 else -1.
        for x, k in ((nod, 2), (vira, 3), (tomba, 4)):
            g = np.zeros(n)
            for q in gesto:
                g[(t >= q[0]) & (t < q[1])] = q[k] * (lado_ if k == 4 else 1.)
            x += mola(g, 4.6, .95)
        for i in picos:
            j = slice(i - 2, i + int(.10 * HZ)); bat[max(0, i - 2):j.stop] += r.uniform(.5, 1.5) * J['cabeca']
        nod += mola(bat, 13., .8) * 1.5; desce = {}
        for q0, _, pose, dur, fo, so, de in gest:
            if pose[0] == 'o' and pose[1:].isdigit():
                a = np.zeros(n); a[(t >= q0 + .07) & (t < q0 + dur + .05)] = fo; desce[int(pose[1])] = desce.get(int(pose[1]), 0) + a
        s.segue = {k: mola(a, 6.2, .95) for k, a in desce.items()}; s.c['nod'], s.c['vira'], s.c['tomba'] = nod + .35 * ruido(t, 3, 2.1), vira + .4 * ruido(t, 4, 1.7), tomba + .3 * ruido(t, 5, 1.5)
        # ---- tronco: respira, e puxa o ar antes de cada fala
        ar = np.zeros(n); q = -r.uniform(0, 3.)
        while q < T.fim:  # cada fôlego tem a sua duração, a sua fundura e a sua pausa; de vez em quando, um mais fundo
            d = 4.1 / J['ar'] * r.lognormal(0, .16); fu = r.uniform(.65, 1.05) * (1.45 if r.random() < .07 else 1); i_, x_ = d * r.uniform(.32, .40), d * r.uniform(.44, .52); ar = np.maximum(ar, fu * arranco(t, q, i_) * (1 - arranco(t, q + i_ + .04 * d, x_))); q += d
        ar = ar * (1 - .7 * np.clip(frase * 2, 0, 1)); puxa = np.zeros(n)
        for a, d, *_ in falas:
            puxa[(t > a - .42) & (t < a - .04)] = .75 + .25 * min(1, (d['fim'] - d['ini']) / 3)
        s.c['ar'] = gaussian_filter1d(ar, .08 * HZ) * .85 + mola(puxa, 7., 1.); fr, la, tv, om = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n)
        for q0, _, pose, dur, fo, so, de in gest:
            m = (t >= q0) & (t < q0 + dur)
            for nome, v in (('frente', fr), ('lado', la), ('corpo', tv), ('ombro', om)):
                if pose == nome:
                    v[m] = fo
        q = r.uniform(3., 8.)
        vivo = 1.5 if tom[:3] == 'pat' else 1.15  # no pátio os dois estão em pé, com gente correndo em volta: o corpo troca mais de apoio
        while q < T.fim:  # de tempos em tempos o peso troca de lado: o tronco vai, o ombro acompanha, a cabeça compensa
            d = r.uniform(3.5, 9.); m = (t >= q) & (t < q + d); la[m] += r.normal(0, .42) * J['cabeca'] * vivo; fr[m] += r.normal(0, .26) * vivo; tv[m & (t > q + .12)] += r.normal(0, .30) * vivo; om[(t >= q + .05) & (t < q + .5)] += r.uniform(.05, .22); q += d + r.uniform(1., 5.)
        s.c['frente'], s.c['lado'], s.c['corpo'] = mola(fr, 3., 1.) + .16 * ruido(t, 6 + semente(tom) % 9, 1.3) + .22 * gaussian_filter1d(frase, .3 * HZ), mola(la, 2.8, 1.) + .30 * ruido(t, 8 + semente(tom) % 7, 1.), mola(tv, 3., 1.) + .22 * ruido(t, 9 + semente(tom) % 5, .9); s.c['ombro'] = mola(om, 8., .9); s.c['tomba'] -= .55 * np.concatenate([np.zeros(12), s.c['lado'][:-12]]); s.c['nod'] -= .35 * np.concatenate([np.zeros(9), s.c['frente'][:-9]]); s.c['vira'] -= .30 * np.concatenate([np.zeros(10), s.c['corpo'][:-10]]); s.c['nod'] -= .30 * s.c['ar']  # o pescoço segura o rosto quando o tronco anda e quando o peito enche

    def em(s, t):
        x = t * HZ; i = int(x); u = x - i; f = lambda a: float(a[i] * (1 - u) + a[i + 1] * u); r = {k: f(a) for k, a in s.c.items()}; r['olhar'] = {k: f(a) for k, a in s.olhar.items()}; r['segue'] = {k: f(a) for k, a in s.segue.items()}; r['micro'] = f(s.micro); return r
