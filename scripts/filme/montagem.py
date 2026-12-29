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
@lru_cache(4)
def pecas(tom):
    d = f'{SAIDA}/{tom}'; info = json.load(open(d + '/info.json')); base = np.asarray(Image.open(d + '/base.png').convert('RGB'), np.float32); P = {}
    for k, (x0, y0, x1, y1) in info['pedacos'].items():
        im = np.asarray(Image.open(f'{d}/{k}.png').convert('RGB'), np.float32); h, w = im.shape[:2]; m = np.ones((h, w), np.float32); f = 12; rx = np.clip(np.minimum(np.arange(w) + .5, w - np.arange(w) - .5) / f, 0, 1); ry = np.clip(np.minimum(np.arange(h) + .5, h - np.arange(h) - .5) / f, 0, 1); m = (rx * rx * (3 - 2 * rx))[None] * (ry * ry * (3 - 2 * ry))[:, None]; b = base[y0:y0 + h, x0:x0 + w]; dif = im - b; q = gaussian_filter(np.abs(dif).max(-1), 3.); m = m * np.clip((q - 1.2) / 2.5, 0, 1); P[k] = (x0, y0, dif * gaussian_filter(m, 1.5)[..., None])
    return info, base, P


def ruido(t, s, f=1.):
    """Ruído lento e contínuo, entre -1 e 1."""
    return float(sum(np.sin(2 * np.pi * f * k * t + (s * 12.9898 * (j + 1)) % 6.283) * w for j, (k, w) in enumerate(((.21, .5), (.37, .3), (.83, .16), (1.57, .06)))))


def piscadas(tom, t0, t1):
    r = np.random.default_rng(abs(hash_(tom)) + int(t0 * 10)); q = t0 + r.uniform(.5, 2.4); L = []
    while q < t1:
        L.append(q); q += r.choice([.42, 1.]) * r.uniform(2.2, 5.2) + .3
    return L


def hash_(s):
    return sum(ord(c) * 31 ** i for i, c in enumerate(s)) % 100003


SOBE = lambda x: x * x * (3 - 2 * x)


def pesos(tom, t, t0, t1, P, kw):
    """Quanto de cada pedaço entra neste instante."""
    W = {}; soma = lambda k, v: W.__setitem__(k, W.get(k, 0) + v); quem = ROSTO.get(tom); est, k = estado_boca(quem, t) if quem else (None, {}); forca = 0.
    if est and 'm1n' in P:
        a, r, f, p, e = est; forca = e; a = min(1., a); r = np.clip(r, -1, 1); g = (0, .22, .45, .72, 1.); i = min(3, max(j for j in range(4) if g[j] <= a)); u = (a - g[i]) / (g[i + 1] - g[i]); fala = min(1., a * 4)
        for j, w in ((i, 1 - u), (i + 1, u)):
            for c, v in (('e', max(0, -r)), ('n', 1 - abs(r)), ('o', max(0, r))):
                (j, c) != (0, 'n') and soma(f'm{j}{c}', w * v * (1 if j else fala))
        soma('f', f * .9); soma('p', p * .75)
    ab = 0
    for q in piscadas(tom, t0, t1):
        d = t - q; ab = max(ab, d / .085 if 0 <= d < .085 else 1 - (d - .085) / .19 if .085 <= d < .275 else 0)
    ge = {}
    for q0, quando, pose, dur, fo, so, de in T.gestos:
        if quando == tom and q0 - .001 <= t < q0 + dur + de:
            d = t - q0; ge[pose] = max(ge.get(pose, 0), fo * SOBE(np.clip(d / so, 0, 1)) * SOBE(np.clip((dur + de - d) / de, 0, 1)))
    if kw.get('rosto'):
        ge[kw['rosto']] = 1
    for pose, v in ge.items():
        if pose[0] == 'b':
            ab = max(ab, v * .72)
        elif pose[0] == 'o':
            ab = max(ab, .30 * 4 * v * (1 - v))  # o olho que muda de alvo quase pisca
    ab = SOBE(np.clip(ab, 0, 1)); g = (0, .35, .72, 1.); i = min(2, max(j for j in range(3) if g[j] <= ab)); u = (ab - g[i]) / (g[i + 1] - g[i]); i and soma(f'b{i}', 1 - u); soma(f'b{i + 1}', u); cheio = 1 - ab
    for pose, v in ge.items():
        if pose[0] != 'b':
            soma(pose, v * (cheio if pose[0] == 'o' else 1))
    if quem:
        soma('s', max(0, .10 + .12 * ruido(t, hash_(tom), 1.1) + .42 * max(0, forca - .55) * (1 - k.get('seco', 0)) + .35 * k.get('amolece', 0) * min(1, forca * 3))); soma('t', .55 * k.get('seco', 0) * min(1, forca * 3))
    return {k: v for k, v in W.items() if k in P and v > .004}, forca


@lru_cache(None)
def forcas(quem):
    """Força da voz ao longo do filme inteiro, macia: a cabeça acompanha a frase, não a sílaba."""
    n = int(T.fim * FPS) + 60; x = np.zeros(n)
    for i in range(n):
        e, _ = estado_boca(quem, i / FPS); x[i] = e[4] if e else 0
    return gaussian_filter1d(x, 2.2), gaussian_filter1d(x, 9.)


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
        info, base, P = pecas(tom); im = base.copy(); W, _ = pesos(tom, t, t0, t1, P, kw)
        for k, v in W.items():
            x, y, d = P[k]; im[y:y + d.shape[0], x:x + d.shape[1]] += d * v
        if tom == 'torneira' and 'g0' in P:
            C = [c for c, nome, *_ in T.sons if nome == 'pingo']; prox = min((c - t for c in C if c - t > -.02), default=9.); fase = 1.15 - prox  # a gota cai ~0,13 s antes do som
            k = 'g5' if .06 > prox >= 0 else 'g4' if .10 > prox >= .06 else 'g3' if .145 > prox >= .10 else None
            if k:
                x, y, d = P[k]; im[y:y + d.shape[0], x:x + d.shape[1]] += d
            else:
                u = np.clip(fase / 1.0, 0, 1) ** 1.4 * 2; a = int(min(1, u)); x, y, d = P[f'g{a}']; im[y:y + d.shape[0], x:x + d.shape[1]] += d * (1 - (u - a)); x, y, d = P[f'g{a + 1}']; im[y:y + d.shape[0], x:x + d.shape[1]] += d * (u - a)
        if 'tiros' in kw and 'boca' in info:
            for c in kw['tiros']:
                d = t - t0 - c
                if 0 <= d < .10:
                    X, Y = info['boca']; g = np.exp(-(((np.arange(info['w']) - X) / 3.2) ** 2))[None] * np.exp(-(((np.arange(info['h']) - Y) / 2.4) ** 2))[:, None]; hal = np.exp(-(((np.arange(info['w']) - X) / 34) ** 2))[None] * np.exp(-(((np.arange(info['h']) - Y) / 22) ** 2))[:, None]; im += ((g * 420 + hal * 34) * (1 - d / .13))[..., None] * np.array([1, .72, .36], np.float32)
        im = desenha(im, info, tom, t, t0, kw.get('perto', 1.))
        if tom.startswith('fre-'):
            im = chuva(im, t, LW, LH)
        elif tom == 'ponte':
            im = chuva(im, t, LW, LH, 260, True)
        q = im
        if kw.get('frio'):
            l = q.mean(-1, keepdims=True); q = (l + (q - l) * .62) * np.array([.86, .97, 1.08], np.float32)
        if kw.get('entra'):
            q = q * SOBE(np.clip((t - t0) / kw['entra'], 0, 1))
        q *= VINH
    g = gaussian_filter(rg.normal(0, 1, (LH, LW)).astype(np.float32), .55); l = q.mean(-1, keepdims=True) / 255; q = q + g[..., None] * (1.6 + 7. * np.sqrt(np.clip(l, 0, 1)) * (1.15 - np.clip(l, 0, 1))); return np.clip(q, 0, 255).astype(np.uint8).tobytes()


yy, xx = np.mgrid[0:LH, 0:LW]; VINH = (1 - .20 * np.clip(((xx / LW - .5) / .5) ** 2 * .8 + ((yy / LH - .5) / .5) ** 2 * .45, 0, 1.2) ** 1.5).astype(np.float32)[..., None]


def desenha(im, info, tom, t, t0, perto=1.):
    """Uma reamostragem só: aproximação lenta, câmera na mão e a cabeça que acompanha a fala, presa no pescoço."""
    w, h = info['w'], info['h']; s = hash_(tom); u = t - t0; esc = min(w / LW, h / LH) / (1.018 + .0032 * u) / perto; mao = {'cam': 1.0, 'fre': 1.5, 'pat': 1.2}.get(tom[:3], .75); cx = w / 2 + mao * 3.0 * ruido(t, s, 1.); cy = h / 2 + mao * 2.2 * ruido(t, s + 7, 1.15)
    if perto > 1:  # plano mais fechado na mesma tomada: anda para o rosto sem sair do quadro
        c = info['cabeca'][0]; fx, fy = (w - LW * esc) / 2 - 8, (h - LH * esc) / 2 - 6; cx += np.clip((c[0] - w / 2) * .5, -fx, fx); cy += np.clip((c[1] + 20 - h / 2) * .8, -fy, fy)
    if tom[:3] == 'cam':
        cy += 1.5 * ruido(t, 3, 5.) + 1.0 * ruido(t, 4, 9.); cx += .7 * ruido(t, 5, 6.)
    nx, ny = 32, 14; X, Y = np.meshgrid(np.linspace(0, LW, nx + 1), np.linspace(0, LH, ny + 1)); x = cx + (X - LW / 2) * esc; y = cy + (Y - LH / 2) * esc
    if tom in ROSTO:
        q = np.array(info['cabeca']); c, topo, qx, pe = q; R = np.hypot(*(topo - qx)); f1, f2 = forcas(ROSTO[tom]); k = t * FPS; e1, e2 = np.interp(k, np.arange(len(f1)), f1), np.interp(k, np.arange(len(f2)), f2); cal = .55 + .9 * e2; gi = .0085 * cal * ruido(t, s + 1, 1.7) + .004 * e1; dy = R * (.012 * cal * ruido(t, s + 2, 1.9) + .018 * (e1 - e2)); dx = R * .010 * cal * ruido(t, s + 3, 1.3); resp = R * .0035 * np.sin(2 * np.pi * t * .24 + s)
        d = np.hypot((x - c[0]) / (R * .95), (y - c[1]) / (R * 1.0)); m = SOBE(np.clip((1.45 - d) / .75, 0, 1)) * SOBE(np.clip((pe[1] + R * .30 - y) / (R * .55), 0, 1)); corpo = SOBE(np.clip((y - qx[1]) / (R * .6), 0, 1)); rx, ry = x - pe[0], y - pe[1]; x = x - m * (dx - gi * ry); y = y - m * (dy + gi * rx) - corpo * resp
    P = []; xs, ys = np.linspace(0, LW, nx + 1).round().astype(int), np.linspace(0, LH, ny + 1).round().astype(int)
    for j in range(ny):
        for i in range(nx):
            P.append(((xs[i], ys[j], xs[i + 1], ys[j + 1]), (x[j, i], y[j, i], x[j + 1, i], y[j + 1, i], x[j + 1, i + 1], y[j + 1, i + 1], x[j, i + 1], y[j, i + 1])))
    return np.asarray(Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).transform((LW, LH), Image.MESH, P, Image.BICUBIC), np.float32)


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
    q = t(.5); f = 780 + 900 * np.clip(q / .035, 0, 1) ** 1.5; E['pingo'] = .15 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-q * 46) * np.clip(q / .002, 0, 1) + .05 * np.sin(2 * np.pi * 412 * q) * np.exp(-q * 24) + .025 * filtra(r.normal(0, 1, len(q)), 'highpass', 3000) * np.exp(-q * 190)
    def passo(g, s):
        q = t(.4); n = np.random.default_rng(s).normal(0, 1, len(q)); return g * (.6 * np.sin(2 * np.pi * (82 - 40 * q) * q) * np.exp(-q * 32) + 1.4 * filtra(n, 'lowpass', 420) * np.exp(-q * 38) + .10 * filtra(n, 'bandpass', (1200, 3200)) * np.exp(-q * 85)) * np.clip(q / .004, 0, 1)
    E['passo'], E['passo2'] = passo(.72, 2), passo(.40, 3); q = t(1.2); n = r.normal(0, 1, len(q)); E['porta'] = .9 * np.sin(2 * np.pi * (64 - 12 * q) * q) * np.exp(-q * 11) + 1.5 * filtra(n, 'lowpass', 300) * np.exp(-q * 16) + .16 * filtra(n, 'bandpass', (900, 2600)) * np.exp(-q * 55); k = int(.10 * SR); E['porta'][k:] += .10 * (filtra(n, 'bandpass', (2200, 5200)) * np.exp(-q * 70))[:-k]; E['porta'] *= .30
    q = t(.35); E['fecho'] = sum(a * np.sin(2 * np.pi * f * q) * np.exp(-q * d) for f, a, d in ((2310, .04, 46), (3890, .032, 60), (5720, .02, 85), (1190, .025, 70))) + .04 * filtra(r.normal(0, 1, len(q)), 'highpass', 2500) * np.exp(-q * 260); q = t(.5); n = r.normal(0, 1, len(q)); E['carimbo'] = .5 * np.sin(2 * np.pi * 96 * q) * np.exp(-q * 30) + .9 * filtra(n, 'lowpass', 700) * np.exp(-q * 45); E['carimbo'] *= .34; E['mao'] = .22 * filtra(n, 'bandpass', (500, 2600)) * np.exp(-q * 36); E['chave'] = E['fecho'] * .8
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


def lacos():
    S = RAIZ + '/public/sfx/'; r = np.random.default_rng(2); q = filtra(filtra(r.normal(0, 1, SR * 20), 'lowpass', 260), 'highpass', 40); L = {'quarto': .010 * q / q.std()}
    for n, a, c, g in (('chuva', 'chuva-1', None, .10), ('chuva-leve', 'chuva-2', 1900, .10), ('vento', 'vento-1', 900, .10), ('escritorio', 'producao-escritorio-1', 1500, .10), ('zumbido', 'producao-zumbido-1', 600, .10), ('patio-longe', 'producao-fabrica-1', 600, .10)):
        x = ler(S + a + '.mp3'); x = x if c is None else filtra(x, 'lowpass', c); L[n] = g * x / x.std()
    x = ler(S + 'guerra2-motor-caminhao.mp3'); x = filtra(x, 'lowpass', 1100); L['caminhao'] = .040 * x / x.std(); return L, laco


def mistura(arq):
    n = int(T.fim * SR) + SR; est = np.zeros((n, 2)); vz = np.zeros(n); E = efeitos(); L, laco = lacos(); r = np.random.default_rng(3)
    for t, v, i, g, k in T.falas:
        d = F[v]['falas'][i]; a, b = max(0, d['ini'] - .10), d['fim'] + .16; x = np.array(voz(v)[int(a * SR):int(b * SR)]); m = int(.03 * SR); x[:m] *= np.linspace(0, 1, m); x[-2 * m:] *= np.linspace(1, 0, 2 * m); x *= g * .105 / nivel(v); p = int((t - (d['ini'] - a)) * SR); p = max(0, p); vz[p:p + len(x)] += x
    for ini, fim, nome, g, en, sa in T.lacos:
        a = int(max(0, ini) * SR); m = int((fim - max(0, ini)) * SR); x = laco(L[nome], m); u = np.arange(m) / SR; x = g * x[:m] * np.sin(np.clip(u / en, 0, 1) * np.pi / 2) * np.sin(np.clip((m / SR - u) / sa, 0, 1) * np.pi / 2); y = np.roll(x, int(.011 * SR)); est[a:a + m, 0] += x; est[a:a + m, 1] += .55 * x + .45 * y
    duck = 1 - .30 * np.clip(gaussian_filter1d(np.abs(vz[::441]), 14) / .03, 0, 1); est *= np.interp(np.arange(n), np.arange(len(duck)) * 441, duck)[:, None]
    for t, nome, g, pan in T.sons:
        x = E[nome] * g * r.uniform(.93, 1.0); p = int(t * SR); x = x[:n - p]; est[p:p + len(x), 0] += x * (1 - max(0, pan)); est[p:p + len(x), 1] += x * (1 + min(0, pan))
    est += vz[:, None]; pico = np.abs(est).max(); est = np.tanh(est * 1.15) / 1.05 if pico > .95 else est; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s16le', arq], input=est.astype(np.float32).tobytes(), check=True); print('som', round(T.fim, 1), 's, pico', round(pico, 2))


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
