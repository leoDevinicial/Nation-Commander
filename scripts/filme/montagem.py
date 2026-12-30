"""Monta o filme: escolhe e mistura os pedaços vivos de cada tomada pelo som das falas, mexe a câmera e a cabeça, põe chuva, grão e título, e mistura o som.
Uso: python montagem.py saida.mp4 [de] [ate] [--som]   (FILME_SAIDA: pasta das tomadas). As vozes entram como foram gravadas: só volume, corte e lugar na mistura."""
import json, os, subprocess, sys
from functools import lru_cache
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from scipy.signal import butter, sosfilt
import roteiro
from atuacao import Atuacao
from rosto import tomada

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); VOZES = RAIZ + '/assets/filme/vozes/'; SAIDA = os.environ['FILME_SAIDA'] + '/tomadas'; SR, FPS, LW, LH = 44100, 24, 1280, 536
F = json.load(open(VOZES + 'fones.json')); T = roteiro.filme(F); CACHE = os.environ['FILME_SAIDA'] + '/voz'; os.makedirs(CACHE, exist_ok=True)
DONO = {'amanda0': 'amanda', 'karl0': 'karl', 'wufei0': 'wufei'}; ROSTO = {'coz-larga': 'amanda', 'coz-perto': 'amanda', 'coz-alarcon': 'alarcon', 'qg-larga': 'henderson', 'qg-henderson': 'henderson', 'qg-alarcon': 'alarcon', 'cam-karl': 'karl', 'cam-alarcon': 'alarcon', 'pat-karl': 'karl', 'pat-alarcon': 'alarcon', 'rad-wufei': 'wufei', 'rad-alarcon': 'alarcon', 'rad-henderson': 'henderson', 'fre-alarcon': 'alarcon', 'abr-henderson': 'henderson', 'abr-wufei': 'wufei'}
CORTES = sorted(T.cortes, key=lambda c: c[0])


def ler(f, sr=SR):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)


@lru_cache(None)
def voz(v):
    p = f'{CACHE}/{v}.npy'
    if not os.path.exists(p):
        np.save(p, ler(VOZES + F[v]['arq']))
    return np.load(p, mmap_mode='r')


# ---------------- boca
FONE = dict(AA=(1., 0), AE=(.85, -.5), AH=(.55, 0), AO=(.72, .7), AW=(.85, .1), AY=(.85, -.3), EH=(.60, -.45), ER=(.35, .45), EY=(.50, -.6), IH=(.34, -.45), IY=(.24, -.85), OW=(.52, .85), OY=(.55, .7), UH=(.34, .6), UW=(.24, 1.), W=(.18, 1.), R=(.24, .5), L=(.32, -.1), TH=(.24, 0), DH=(.24, 0), S=(.10, -.35), Z=(.12, -.35), SH=(.16, .65), CH=(.16, .6), JH=(.18, .6), ZH=(.16, .6), T=(.20, -.1), D=(.20, -.1), N=(.20, -.1), K=(.30, 0), G=(.30, 0), NG=(.28, 0), Y=(.20, -.6), HH=(.40, 0), P=(0, 0), B=(0, 0), M=(0, 0), F=(.06, 0), V=(.08, 0))
HZ = 200


@lru_cache(None)
def boca(v, i):
    """Abertura, largura, dente no lábio, lábio fechado e força da voz, a 200 por segundo, com 0,3 s de folga de cada lado."""
    d = F[v]['falas'][i]; ini, fim = d['ini'], d['fim']; n = int((fim - ini + .6) * HZ); a, r, f, p = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n); x = np.array(voz(v)[max(0, int((ini - .3) * SR)):int((fim + .3) * SR)]); q = SR / HZ; e = np.array([np.sqrt(np.mean(x[int(k * q):int((k + 1) * q)] ** 2) + 1e-12) if int(k * q) < len(x) else 0 for k in range(n)]); e = gaussian_filter1d(e, 3); e = np.clip(e / (np.percentile(e, 95) + 1e-9), 0, 1.2)
    for nome, t0, t1 in d['fones']:
        k0, k1 = int((t0 - ini + .3) * HZ), max(int((t0 - ini + .3) * HZ) + 1, int((t1 - ini + .3) * HZ)); A, R = FONE.get(nome.rstrip('012'), (.2, 0)); a[k0:k1] = A; r[k0:k1] = R
        if nome[0] in 'FV' and len(nome) == 1:
            f[k0:k1] = 1
        if nome in ('P', 'B', 'M'):
            p[max(0, k0 - 2):k1 + 1] = 1
    a = a * np.clip(e, .02, 1) ** .45; som = gaussian_filter1d((e > .06).astype(float), 5); a = gaussian_filter1d(a, 6.) * som; r = gaussian_filter1d(r, 9.); f = np.clip(gaussian_filter1d(f, 5.) * 1.35, 0, 1); p = np.clip(gaussian_filter1d(p, 4.) * 1.45, 0, 1); return a * (1 - p) * (1 - .8 * f), r * (1 - .6 * p), f * (1 - p), p, gaussian_filter1d(e, 14)


def estado_boca(quem, t):
    t += .030
    for t0, v, i, g, k in T.falas:
        if DONO.get(v, v) == quem:
            d = F[v]['falas'][i]; u = t - t0 + .3
            if 0 <= u < d['fim'] - d['ini'] + .59:
                return tuple(float(np.interp(u * HZ, np.arange(len(c)), c)) for c in boca(v, i)), k
    return None, {}


# ---------------- imagem
def ruido(t, s, f=1.):
    """Ruído lento e contínuo, entre -1 e 1."""
    return float(sum(np.sin(2 * np.pi * f * k * t + (s * 12.9898 * (j + 1)) % 6.283) * w for j, (k, w) in enumerate(((.21, .5), (.37, .3), (.83, .16), (1.57, .06)))))


SOBE = lambda x: x * x * (3 - 2 * x)


def hash_(s):
    return sum(ord(c) * 31 ** i for i, c in enumerate(s)) % 100003


@lru_cache(None)
def ator(tom):
    return Atuacao(T, F, boca, tom, ROSTO[tom], DONO)


def chuva(q, t, w, h, dens=170, longe=False):
    r = np.random.default_rng(5); im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im); n = dens; x = r.random(n) * 1.2 - .1; v = r.uniform(2.6, 4.6, n) * (.45 if longe else 1); f = r.random(n); z = r.random(n)
    for i in range(n):
        y = ((f[i] + v[i] * t) % 1.3 - .15) * h; k = (.5 if longe else 1.) * (12 + 46 * z[i] ** 2); X = (x[i] + .05 * np.sin(np.floor(f[i] + v[i] * t) * 7.1 + i)) * w; d.line((X, y, X - k * .10, y + k), fill=int(26 + 60 * z[i] ** 2 * (.5 if longe else 1)), width=1 + (z[i] > .82 and not longe))
    a = gaussian_filter(np.asarray(im, np.float32), .8)[..., None]; return q + a * np.array([.62, .74, .92], np.float32) * (.75 if longe else .85)


def quadro(n):
    t = n / FPS; i = max(j for j, c in enumerate(CORTES) if c[0] <= t + 1e-6); t0, tom, kw = CORTES[i]; t1 = CORTES[i + 1][0] if i + 1 < len(CORTES) else T.fim; rg = np.random.default_rng(n)
    if tom == 'preto':
        q = np.zeros((LH, LW, 3), np.float32)
        for a, b, x, y in T.titulo:
            if a <= t < b:
                q = titulo(x, y) * SOBE(np.clip(min((t - a) / 1.6, (b - t) / 1.4), 0, 1))
    else:
        tm = tomada(f'{SAIDA}/{tom}'); info = tm.info; tm.passa(t - t0, t0); im = desenha(tm, tom, t, t0, kw)
        if 'tiros' in kw and 'boca' in info:
            for c in kw['tiros']:
                d = t - t0 - c
                if 0 <= d < .10:
                    X, Y = info['boca']; g = np.exp(-(((np.arange(info['w']) - X) / 3.2) ** 2))[None] * np.exp(-(((np.arange(info['h']) - Y) / 2.4) ** 2))[:, None]; hal = np.exp(-(((np.arange(info['w']) - X) / 34) ** 2))[None] * np.exp(-(((np.arange(info['h']) - Y) / 22) ** 2))[:, None]; im += ((g * 420 + hal * 34) * (1 - d / .13))[..., None] * np.array([1, .72, .36], np.float32)
        if tom.startswith('fre-'):
            im = chuva(im, t, LW, LH)
        elif tom == 'ponte':
            im = chuva(im, t, LW, LH, 260, True)
        q = im
        if tom in REVELA:  # revelação por tomada: a água pedia sombra mais funda
            g_, k_ = REVELA[tom]; q = 255 * k_ * np.clip(q / 255, 0, 1) ** g_
        if kw.get('frio'):
            l = q.mean(-1, keepdims=True); q = (l + (q - l) * .62) * np.array([.86, .97, 1.08], np.float32)
        if kw.get('entra'):
            q = q * SOBE(np.clip((t - t0) / kw['entra'], 0, 1))
        q *= VINH
    g = gaussian_filter(rg.normal(0, 1, (LH, LW)).astype(np.float32), .55); l = q.mean(-1, keepdims=True) / 255; q = q + g[..., None] * (1.6 + 7. * np.sqrt(np.clip(l, 0, 1)) * (1.15 - np.clip(l, 0, 1))); return np.clip(q, 0, 255).astype(np.uint8).tobytes()


yy, xx = np.mgrid[0:LH, 0:LW].astype(np.float32); VINH = (1 - .20 * np.clip(((xx / LW - .5) / .5) ** 2 * .8 + ((yy / LH - .5) / .5) ** 2 * .45, 0, 1.2) ** 1.5).astype(np.float32)[..., None]


def desenha(tm, tom, t, t0, kw):
    """A câmera (na mão, ou no caminhão) e a pessoa, numa reamostragem só."""
    info = tm.info; w, h = info['w'], info['h']; s = hash_(tom); u = t - t0; perto = kw.get('perto', 1.); esc = min(w / LW, h / LH) / (1.020 + .0032 * u) / perto; mao = {'cam': .8, 'fre': 1.4, 'pat': 1.1}.get(tom[:3], .7); cx = w / 2 + mao * 3.0 * ruido(t, s, .8); cy = h / 2 + mao * 2.2 * ruido(t, s + 7, .9)
    if perto > 1:  # plano mais fechado na mesma tomada: anda para o rosto sem sair do quadro
        c = info['cabeca'][0]; fx, fy = (w - LW * esc) / 2 - 8, (h - LH * esc) / 2 - 6; cx += np.clip((c[0] - w / 2) * .5, -fx, fx); cy += np.clip((c[1] + 20 - h / 2) * .8, -fy, fy)
    if tom[:3] == 'cam':
        cy += 1.5 * solavanco(t); cx += .5 * solavanco(t + 3.7)
    ang = np.radians(.10 * mao * ruido(t, s + 13, .7)); X = (xx - LW / 2) * esc; Y = (yy - LH / 2) * esc; px = (cx + X * np.cos(ang) - Y * np.sin(ang)).astype(np.float32); py = (cy + X * np.sin(ang) + Y * np.cos(ang)).astype(np.float32); C = est = None
    if tm.vivo:
        C = ator(tom).em(t); est, _ = estado_boca(ROSTO[tom], t); C['sinal'] = -1. if tom in SOBE_OLHAR else 1.; C['pende'] = 5. if tom in SOBE_OLHAR else 6.5
        for p, v in kw.get('fica', {}).items():
            C[p] = v
        if kw.get('rosto'):
            C['olhar'] = {int(kw['rosto'][1]): 1.}; C['segue'] = {0: 1.}
        if tom not in SOBE_OLHAR:  # olhar baixo com a íris à vista: até o fim do caminho, a pálpebra de alguns fecha
            C['olhar'] = {k: v * ATE[ROSTO[tom]] for k, v in C['olhar'].items()}
        if tom[:3] == 'cam':  # o corpo responde ao buraco da estrada um instante depois da câmera
            C['lado'] += .16 * solavanco(t - .09); C['nod'] += .35 * solavanco(t - .14); C['tomba'] += .30 * solavanco(t + 3.6)
    return tm.desenha(px, py, C, est)


REVELA = {'bacia': (1.45, 1.12)}
ATE = {'amanda': .56, 'alarcon': .58, 'henderson': .58, 'karl': .66, 'wufei': .62}
SOBE_OLHAR = ('qg-larga', 'abr-henderson')


def solavanco(t):
    """Estrada ruim: baque curto que a suspensão amortece, sobre um tremor fino."""
    r = 0.; k = int(t / .9)
    for j in range(k - 3, k + 1):
        q = np.random.default_rng(j * 7 + 5); d = t - (j + q.random()) * .9
        if d > 0:
            r += q.uniform(.4, 1.9) * q.choice([-1, 1]) * np.exp(-d * 4.2) * np.sin(2 * np.pi * 2.3 * d)
    return r + .16 * ruido(t, 3, 6.)


@lru_cache(None)
def titulo(a, b):
    f = RAIZ + '/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-'; im = Image.new('RGB', (LW, LH)); d = ImageDraw.Draw(im)
    def linha(txt, arq, px, y, cor, esp):
        F_ = ImageFont.truetype(f + arq, px); W = [d.textlength(c, font=F_) + esp for c in txt]; x = (LW - sum(W) + esp) / 2
        for c, w in zip(txt, W):
            d.text((x, y), c, font=F_, fill=cor); x += w
    linha(a, '600-normal.woff', 66, 212, (226, 219, 203), 13); linha(b, '500-normal.woff', 25, 302, (166, 140, 92), 11); return np.asarray(im, np.float32)


# ---------------- som
def filtra(x, tipo, f, o=2):
    return sosfilt(butter(o, f, tipo, fs=SR, output='sos'), x)


def efeitos():
    r = np.random.default_rng(1); S = RAIZ + '/public/sfx/'; O = RAIZ + '/assets/sfx/originais/'; E = {}; t = lambda d: np.arange(int(d * SR)) / SR
    G = RAIZ + '/assets/filme/sons/'
    def corta(arq, ini, dur, pico, grave=None, agudo=None, sai=.35):
        """Um som gravado, sem nenhum tratamento além do corte, da beira macia e do volume."""
        x = ler(G + arq + '.mp3')[int(ini * SR):int((ini + dur) * SR)].copy(); x = filtra(x, 'highpass', grave) if grave else x; x = filtra(x, 'lowpass', agudo) if agudo else x; x[:int(.004 * SR)] *= np.linspace(0, 1, int(.004 * SR)); k = int(sai * SR); x[-k:] *= np.linspace(1, 0, k) ** 2; return pico * x / np.abs(x).max()
    E['pingo'] = [corta('gota', a - .06, .85, .085) for a in (.70, 2.74, 12.08, 4.77, 14.19)]; md, pd = (.49, 1.35, 2.01, 2.74, 3.35, 3.99, 4.66, 5.34, 5.98, 6.67), (.90, 1.58, 2.27, 2.97, 3.69, 4.32, 5.01, 5.67, 6.37, 7.05)
    E['passo'] = [corta('passos-madeira', a - .05, .52, .15, sai=.2) for a in md[::2]]; E['passo2'] = [corta('passos-madeira', a - .05, .52, .10, sai=.2) for a in md[1::2]]; E['pedra'] = [corta('passos-pedra', a - .05, .55, .15, sai=.2) for a in pd[::2]]; E['pedra2'] = [corta('passos-pedra', a - .05, .55, .10, sai=.2) for a in pd[1::2]]
    E['fecho'] = corta('fecho', .33, .5, .12, sai=.2); E['trinco'] = corta('fecho', .33, .5, .10, agudo=1800, sai=.2); E['chave'] = E['fecho'] * .8; E['carimbo'] = corta('carimbo', .62, .95, .22, sai=.4); E['roupa'] = corta('roupa', .5, 2.6, .05, sai=.8); E['mao'] = corta('roupa', 1.95, 1.0, .06, sai=.4)
    # a tropa: gritos gravados, só cortados e baixos; passos de gente correndo e caixas batendo
    for i, (arq, a, b) in enumerate(((1, 0., 1.72), (1, 2.10, 2.30), (1, 4.90, 1.98), (2, .18, 1.42), (2, 2.42, 1.28), (2, 4.28, 1.25), (3, 0., 1.78), (3, 2.42, 1.55), (3, 4.66, 1.15))):
        x = ler(f'{VOZES}fundo-{arq}.mp3')[int(a * SR):int((a + b) * SR)].copy(); k = int(.03 * SR); x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k); E[f'grito{i}'] = .30 * x / np.abs(x).max()
    E['baque'] = [corta('carimbo', .62, .8, .16, agudo=1500, sai=.4), corta('passos-madeira', .44, .5, .14, agudo=1800, sai=.25)]
    q = t(1.6); n = r.normal(0, 1, len(q)); E['chiado'] = .05 * filtra(n, 'bandpass', (900, 3400)) * np.exp(-q * 2.2) * np.clip(q / .02, 0, 1); E['freio'] = .035 * filtra(n, 'bandpass', (1900, 2500), 3) * np.sin(np.pi * q / 1.6) ** 2
    # a STG 44 do jogo (public/sfx/guerra2-stg44-*.mp3): o último tiro de cada rajada, com a cauda da própria gravação
    for nome, arq, i in (('stg', 1, .205), ('stg2', 3, .206), ('stg3', 2, .338)):
        x = ler(f'{S}guerra2-stg44-{arq}.mp3')[int(i * SR):]; x[:60] *= np.linspace(0, 1, 60); E[nome] = .95 * x / np.abs(x).max()
    x = E['stg3']; l = filtra(filtra(x, 'lowpass', 900), 'highpass', 90); y = np.zeros(len(l) + int(2.4 * SR)); y[:len(l)] += l
    for d, g in ((.31, .42), (.58, .30), (.97, .20), (1.46, .12)):
        k = int(d * SR); y[k:k + len(l)] += g * filtra(l, 'lowpass', 520)
    E['stg-longe'] = .30 * y / np.abs(y).max(); x = ler(O + 'segunda-guerra/canhoes-longe-675613.mp3'); x = filtra(x, 'lowpass', 420)[:int(9 * SR)]; x *= np.clip(np.minimum(np.arange(len(x)), len(x) - np.arange(len(x))) / (1.2 * SR), 0, 1); E['canhoes'] = .42 * x / np.abs(x).max(); x = filtra(ler(S + 'trovao-1.mp3'), 'lowpass', 900); E['trovao'] = .45 * x / np.abs(x).max()
    m = ler(RAIZ + '/public/music/grey-skies.wav')[:int(8.6 * SR)]; m *= np.clip(np.arange(len(m)) / (2.4 * SR), 0, 1) * np.clip((len(m) - np.arange(len(m))) / (3. * SR), 0, 1); E['tema'] = .8 * m / np.abs(m).max(); return E


def laco(x, n, emenda=1.2):
    """Repete com emenda cruzada, sem clique nem buraco."""
    e = int(min(emenda * SR, len(x) / 3)); s = np.zeros(n + 2 * len(x)); r = np.sin(np.linspace(0, np.pi / 2, e)); y = x.copy(); y[:e] *= r; y[-e:] *= r[::-1]; i = 0
    while i < n + e:
        s[i:i + len(y)] += y; i += len(y) - e
    return s[e:e + n]


def correria(dur=14.):
    """Botinas de vários homens correndo longe e perto, cada um no seu ritmo, chegando e sumindo."""
    r = np.random.default_rng(11); G = ler(RAIZ + '/assets/filme/sons/passos-pedra.mp3'); P = [G[int((a - .03) * SR):int((a + .24) * SR)].copy() for a in (.90, 1.58, 2.27, 2.97, 3.69, 4.32, 5.01, 5.67, 6.37, 7.05)]; k = int(.06 * SR); y = np.zeros(int((dur + 1) * SR))
    for x in P:
        x[:60] *= np.linspace(0, 1, 60); x[-k:] *= np.linspace(1, 0, k); x /= np.abs(x).max()
    for _ in range(9):
        a, d, p, g = r.uniform(-1, dur - 1), r.uniform(2.2, 4.), r.uniform(.30, .36), r.uniform(.4, 1.); u = 0.
        while u < d:
            i = int((a + u) * SR); x = filtra(P[r.integers(10)], 'lowpass', 1200 + 2600 * g)
            if i > 0 and i + len(x) < len(y):
                y[i:i + len(x)] += x * g * np.sin(np.pi * u / d) * r.uniform(.8, 1.)
            u += p * r.uniform(.95, 1.05)
    y = y[:int(dur * SR)]; return .055 * y / np.abs(y).max()


def lacos():
    S = RAIZ + '/public/sfx/'; r = np.random.default_rng(2); q = filtra(filtra(r.normal(0, 1, SR * 20), 'lowpass', 260), 'highpass', 40); L = {'quarto': .010 * q / q.std()}
    for n, a, c, g in (('vento', 'vento-1', 900, .10), ('escritorio', 'producao-escritorio-1', 1500, .10), ('zumbido', 'producao-zumbido-1', 600, .10), ('patio-longe', 'producao-fabrica-1', 600, .10)):
        x = ler(S + a + '.mp3'); x = x if c is None else filtra(x, 'lowpass', c); L[n] = g * x / x.std()
    for n, a, c in (('chuva', 'chuva-patio', 7500), ('chuva-leve', 'chuva-janela', 4200)):  # a chuva é gravação de garoa, só mais escura nas pontas
        x = ler(RAIZ + '/assets/filme/sons/' + a + '.mp3'); x = filtra(filtra(x, 'lowpass', c, 1), 'highpass', 60); L[n] = .10 * x / x.std()
    x = ler(S + 'guerra2-motor-caminhao.mp3'); x = filtra(x, 'lowpass', 1100); L['caminhao'] = .040 * x / x.std(); L['correria'] = correria(); return L, laco


def mistura(arq):
    n = int(T.fim * SR) + SR; est = np.zeros((n, 2)); vz = np.zeros(n); E = efeitos(); L, laco = lacos(); r = np.random.default_rng(3)
    for t, v, i, g, k in T.falas:
        d = F[v]['falas'][i]; a, b = max(0, d['ini'] - .10), d['fim'] + .16; x = np.array(voz(v)[int(a * SR):int(b * SR)]); m = int(.03 * SR); x[:m] *= np.linspace(0, 1, m); x[-2 * m:] *= np.linspace(1, 0, 2 * m); x *= g * .105 / nivel(v); p = int((t - (d['ini'] - a)) * SR); p = max(0, p); vz[p:p + len(x)] += x
    for ini, fim, nome, g, en, sa in T.lacos:
        a = int(max(0, ini) * SR); m = int((fim - max(0, ini)) * SR); x = laco(L[nome], m); u = np.arange(m) / SR; x = g * x[:m] * np.sin(np.clip(u / en, 0, 1) * np.pi / 2) * np.sin(np.clip((m / SR - u) / sa, 0, 1) * np.pi / 2); y = np.roll(x, int(.011 * SR)); est[a:a + m, 0] += x; est[a:a + m, 1] += .55 * x + .45 * y
    duck = 1 - .30 * np.clip(gaussian_filter1d(np.abs(vz[::441]), 14) / .03, 0, 1); est *= np.interp(np.arange(n), np.arange(len(duck)) * 441, duck)[:, None]
    vez = {}
    for t, nome, g, pan in sorted(T.sons):
        x = E[nome]
        if isinstance(x, list):  # nunca o mesmo pingo nem o mesmo passo duas vezes seguidas
            vez[nome] = vez.get(nome, -1) + 1; x = x[vez[nome] % len(x)]
        x = x * g * r.uniform(.93, 1.0); p = int(t * SR); x = x[:n - p]; est[p:p + len(x), 0] += x * (1 - max(0, pan)); est[p:p + len(x), 1] += x * (1 + min(0, pan))
    est = np.where(np.abs(est) > .5, np.sign(est) * (.5 + .35 * np.tanh((np.abs(est) - .5) / .35)), est); est += vz[:, None]; pico = np.abs(est).max(); est *= min(1., .95 / pico);  # o limite é só dos efeitos: a voz passa inteira
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s16le', arq], input=est.astype(np.float32).tobytes(), check=True); print('som', round(T.fim, 1), 's, pico', round(pico, 2))


@lru_cache(None)
def nivel(v):
    x = np.concatenate([np.array(voz(v)[int(d['ini'] * SR):int(d['fim'] * SR)]) for d in F[v]['falas']]); return np.sqrt(np.mean(x[np.abs(x) > .01] ** 2))


if __name__ == '__main__':
    saida = sys.argv[1]; num = [float(a) for a in sys.argv[2:] if not a.startswith('--')]; a, b = (num + [0, T.fim])[:2] if num else (0, T.fim); som = saida.rsplit('.', 1)[0] + '.wav'; mistura(som); print('tomadas', sorted({c[1] for c in CORTES}))
    if '--som' in sys.argv:
        sys.exit()
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{LW}x{LH}', '-r', str(FPS), '-i', '-', '-ss', str(a), '-t', str(b - a), '-i', som, '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', saida], stdin=subprocess.PIPE)
    with Pool(int(os.environ.get('PROCS', 4))) as p:
        for k, q in enumerate(p.imap(quadro, range(int(a * FPS), int(b * FPS)), chunksize=12)):
            ff.stdin.write(q); k % 720 == 0 and print('quadro', k, flush=True)
    ff.stdin.close(); ff.wait(); print('fim', flush=True)
