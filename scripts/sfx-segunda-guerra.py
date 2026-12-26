#!/usr/bin/env python3
"""
Sons da Segunda Guerra (Grande Guerra, 1939): monta `public/sfx/guerra2-*.mp3` a partir das gravações livres (CC0) de
`assets/sfx/originais/segunda-guerra/` (autores e endereços em `assets/sfx/CATALOGO.md`). Rodar da raiz:
`python3 scripts/sfx-segunda-guerra.py [parte do nome]`. Precisa do ffmpeg e do numpy.

Cada som é uma soma de camadas gravadas: o estalo de perto, o corpo grave e a cauda do campo aberto. Nada é sintetizado.
"""
import os
import subprocess
import sys

import numpy as np

SRC = 'assets/sfx/originais/segunda-guerra'
OUT = 'public/sfx'
SR = 44100
_cache: dict = {}


def src(name: str) -> np.ndarray:
    if name not in _cache:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{name}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        _cache[name] = np.frombuffer(raw, np.float32).astype(np.float64)
    return _cache[name]


def cut(name, a, b, rate=1.0, fade=0.03, fin=0.002):
    """Trecho [a, b] s da gravação; `rate` < 1 deixa mais grave e longo."""
    x = src(name)[int(a * SR) : int(b * SR)]
    if rate != 1:
        # passa-baixa antes de acelerar, para o agudo não dobrar sobre o grave
        if rate > 1:
            x = band(x, 0, SR / 2 / rate)
        x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    return env(x, fin, fade)


def env(x, fin, fade):
    x = x.copy()
    i, f = max(1, int(fin * SR)), max(1, min(len(x), int(fade * SR)))
    x[:i] *= np.linspace(0, 1, i)
    x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
    return x


def band(x, lo, hi):
    """Passa-faixa suave (meia oitava em cada borda), sem mudar a fase."""
    n = len(x) + SR // 4
    f = np.fft.rfftfreq(n, 1 / SR)
    g = np.ones_like(f)
    if lo:
        g *= 1 / (1 + (lo / np.maximum(f, 1e-3)) ** 8) ** 0.5
    if hi and hi < SR / 2:
        g *= 1 / (1 + (f / hi) ** 8) ** 0.5
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[: len(x)]


def peak(x, p=1.0):
    return x * (p / max(1e-9, np.abs(x).max()))


def mix(*layers):
    """Soma de camadas (atraso s, volume, som)."""
    out = np.zeros(max(int(t * SR) + len(x) for t, _, x in layers))
    for t, g, x in layers:
        k = int(t * SR)
        out[k : k + len(x)] += g * x
    return out


def tilt(x, f0, db):
    """Realce suave dos agudos acima de `f0` Hz (gravações antigas ou de vídeo são abafadas)."""
    n = len(x) + SR // 4
    f = np.fft.rfftfreq(n, 1 / SR)
    g = 1 + (10 ** (db / 20) - 1) / (1 + (f0 / np.maximum(f, 1e-3)) ** 4) ** 0.5
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[: len(x)]


def tiro(x, at=(0,), snap=9.0, ms=14, body=0.0, lo=48):
    """
    Acabamento de um disparo: tira o ronco que caixinha nenhuma toca, devolve o estalo (`snap` dB nos primeiros `ms`
    milésimos de cada tiro em `at`) e, com `body` > 0, faz a cauda cair mais depressa (constante em segundos).
    """
    x = peak(band(x, lo, 0))
    t = np.arange(len(x)) / SR
    g = np.ones_like(x)
    for a in at:
        k = t >= a
        g[k] = np.maximum(g[k], 1 + (10 ** (snap / 20) - 1) * np.exp(-((t[k] - a) / (ms / 1000)) ** 1.5))
    if body:
        a = max(at)
        g *= np.where(t > a, 0.22 + 0.78 * np.exp(-(t - a) / body), 1)
    return x * g


def level(x, win=1.2):
    """Tira o vaivém lento de volume de um motor que passa pelo microfone."""
    w = np.hanning(int(win * SR))
    e = np.sqrt(np.maximum(0, np.fft.irfft(np.fft.rfft(x**2, len(x) + len(w)) * np.fft.rfft(w / w.sum(), len(x) + len(w)))[len(w) // 2 : len(w) // 2 + len(x)]))
    return x / np.maximum(e, 0.15 * e.max())


def loop(x, cross=0.8):
    """Laço sem emenda: o fim se mistura (potência constante) com o que vem antes do começo."""
    n = int(cross * SR)
    body = x[n:].copy()
    k = np.linspace(0, np.pi / 2, n)
    body[-n:] = body[-n:] * np.cos(k) + x[:n] * np.sin(k)
    return body


def save(name, x, target):
    """Volume médio `target` dB; pico limitado com joelho suave em −1 dB."""
    x = x * 10 ** (target / 20) / np.sqrt((x**2).mean())
    a = np.abs(x)
    knee = 0.7
    x = np.where(a > knee, np.sign(x) * (knee + (0.89 - knee) * np.tanh((a - knee) / (0.89 - knee))), x)
    p = f'{OUT}/guerra2-{name}.mp3'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', p], input=x.astype(np.float32).tobytes(), check=True)
    print(f'{p}: {len(x) / SR:.2f} s, pico {np.abs(x).max():.2f}, {os.path.getsize(p) // 1024} KB')


def rounds(shots, times, tail_cut=0.0, fade=0.03):
    """Rajada: um tiro gravado por vez em `times`; os do meio são cortados em `tail_cut` s e o último leva a cauda inteira."""
    out = []
    for i, t in enumerate(times):
        x = shots[i % len(shots)]
        if tail_cut and i < len(times) - 1:
            x = env(x[: int(tail_cut * SR)], 0.001, fade)
        out.append((t, 1 - 0.12 * (i % 3 == 1), x))
    return mix(*out)


def jitter(n, gap, seed, k=0.05):
    """Tempos de `n` tiros a cada `gap` s, com a irregularidade de uma arma de verdade."""
    r = np.random.default_rng(seed)
    return np.maximum(0, np.arange(n) * gap + np.r_[0, r.normal(0, gap * k, n - 1)])


# ---------------------------------------------------------------- armas de mão
def hits(x, n):
    """Começo de cada tiro de uma rajada: os `n` maiores saltos de energia, separados por pelo menos 80 ms."""
    h = int(0.004 * SR)
    e = np.sqrt((x[: len(x) // h * h].reshape(-1, h) ** 2).mean(1))
    d = np.maximum(0, np.r_[e[0], np.diff(e)])
    at: list = []
    for i in np.argsort(-d):
        if all(abs(i - j) > 20 for j in at):
            at.append(int(i))
        if len(at) == n:
            break
    return sorted(i * h / SR for i in at)


# começo de cada tiro nas rajadas da M2 gravada
M2_AT = (0.002, 0.118, 0.233, 0.345, 1.140, 1.264, 1.379, 1.491, 2.724, 2.852, 2.963)


def m2(order, seed):
    """Browning M2: os tiros de rajadas de verdade, postos no ritmo de `MG_BURST` (8 tiros, 0,115 s), e a cauda real no fim."""
    snap = band(cut('m3-rajadas-160355', 0.625, 0.69, fade=0.03), 1800, 9000)
    x = 'm2-rajadas-239138'
    at = jitter(8, 0.115, seed, 0.035)
    one = [(t, 1, cut(x, M2_AT[i], M2_AT[i] + 0.135, 1, 0.03, 0.001)) for t, i in zip(at, order)]
    # a cauda da gravação: o fim da rajada mais longa, por baixo do último tiro
    tail = cut(x, 1.605, 2.72, 1, 0.7, 0.001)
    out = mix(*one[:-1], (at[-1], 1, tail))
    # a gravação é abafada: o estalo vem da mesma munição .50 gravada em treino
    return tiro(mix((0, 1, peak(tilt(out, 900, 9))), *[(t, 0.35, peak(snap)) for t in at]), at, 8, 12, 0.4)


def arma_m2_1():
    save('browning-m2-1', m2((8, 9, 10, 4, 5, 6, 7, 0), 1), -20)


def arma_m2_2():
    save('browning-m2-2', m2((4, 5, 6, 7, 0, 1, 2, 3), 2), -20)


def arma_m2_3():
    save('browning-m2-3', m2((0, 1, 2, 3, 8, 9, 10, 5), 3), -20)


def garand(rate=1.0, end=1.7):
    body = peak(cut('garand-386842', 0.0, end, rate, 0.8))
    crack = peak(band(cut('garand-385785', 0.036, 0.5, rate, 0.35), 900, 0))
    return tiro(mix((0, 1, body), (0, 0.45, crack)), snap=6, lo=60)


def arma_garand_1():
    save('garand-1', garand(1.0), -20)


def arma_garand_2():
    save('garand-2', garand(0.96), -20)


def bar(seed, rate):
    # BAR: o mesmo cartucho .30-06 do Garand, 7 tiros no ritmo de `BAR_FIRE`; a arma é mais pesada e grave
    a, b = garand(rate), garand(rate * 0.97)
    t = jitter(7, 0.12, seed, 0.03)
    return tiro(rounds([a, b], t, 0.2, 0.12), t, 6, 12, 0.5, 60)


def arma_bar_1():
    save('bar-1', bar(1, 0.93), -20)


def arma_bar_2():
    save('bar-2', bar(2, 0.9), -20)


def stg(n, seed):
    # STG44: tiros soltos do AK-47 (cartucho curto parecido), no ritmo do desenho (0,11 s)
    near = [peak(cut('ak47-perto', t, t + 0.6, 0.95, 0.4)) for t in (0.106, 2.756, 5.526)]
    mid = [peak(cut('ak47-medio', t, t + 1.5, 0.95, 0.9)) for t in (0.131, 4.206)]
    low = peak(band(cut('garand-386842', 0, 0.5, 0.95, 0.35), 0, 420))
    one = [mix((0, 0.75, near[i]), (0, 0.8, mid[i % 2]), (0, 0.55, low)) for i in range(3)]
    t = jitter(n, 0.11, seed, 0.03)
    return tiro(tilt(rounds(one, t, 0.2, 0.12), 1200, 5), t, 7, 12, 0.5, 70)


def arma_stg_1():
    save('stg44-1', stg(3, 3), -20)


def arma_stg_2():
    save('stg44-2', stg(4, 4), -20)


def arma_stg_3():
    save('stg44-3', stg(3, 5), -20)


def mosin(t, end):
    a = peak(cut('mosin-medio', t, t + end, 1, 1.2))
    c = peak(cut('mosin-perto', 0.131, 0.9, 1, 0.5))
    low = peak(band(cut('garand-386842', 0, 0.9, 0.9, 0.6), 0, 380))
    return tiro(tilt(mix((0, 1, a), (0, 0.6, c), (0, 0.4, low)), 1200, 7), snap=9, body=0.8, lo=60)


def arma_mosin_1():
    save('mosin-1', mosin(0.136, 2.6), -21)


def arma_mosin_2():
    save('mosin-2', mosin(5.111, 2.6), -21)


def arma_panzerschreck():
    # o disparo com o eco (bazuca) e o sopro do foguete saindo
    boom = peak(cut('bazuca-438531', 0.19, 3.0, 1, 1.4))
    whoosh = peak(band(cut('foguete-182794', 0.53, 2.6, 1.25, 1.1, 0.02), 250, 0))
    save('panzerschreck', tiro(mix((0, 0.8, tilt(boom, 900, 6)), (0, 0.6, peak(cut('foguete-182794', 0.18, 0.5, 1.1, 0.2))), (0.05, 0.8, whoosh)), snap=8, ms=25, body=0.9), -20)


# ---------------------------------------------------------------- canhões
def shell(t, end, rate=1.0, low=0.5, tail=0.35, tail_len=3.2):
    """Peça de artilharia: disparo de treino gravado de perto, o empurrão grave do encouraçado e o eco do campo."""
    a = peak(cut('artilharia-182822', t, end, rate, 0.7))
    s = peak(band(cut('encouracado-162365', 2.16, 3.7, 0.9, 1.0), 0, 130))
    r = peak(cut('canhoes-longe-675613', 0.13, 0.13 + tail_len, 0.9, 2.0, 0.1))
    return tiro(tilt(mix((0, 1, a), (0, low * 0.45, s), (0.12, tail * 0.7, r)), 900, 4), snap=9, ms=30, body=0.9)


def canhao_lefh_1():
    save('obuseiro-105-1', shell(0.64, 2.05), -20)


def canhao_lefh_2():
    save('obuseiro-105-2', shell(7.41, 9.3, 0.96), -20)


def canhao_yuki_1():
    save('canhao-127-1', shell(4.195, 5.3, 1.0, 0.7, 0.25, 2.4), -20)


def canhao_yuki_2():
    save('canhao-127-2', shell(15.445, 17.0, 1.0, 0.7, 0.25, 2.4), -20)


def big(rate, end, roll, roll_at=0.35):
    # os canhões do encouraçado da gravação, com o estalo do ar rasgando e o trovão que rola longe
    b = peak(cut('encouracado-162365', 2.155, end, rate, 1.6))
    c = peak(band(cut('artilharia-182822', 7.41, 8.9, rate * 0.95, 0.9), 150, 0))
    r = peak(cut('canhoes-longe-675613', 0.13, 4.0, 1, 2.4, 0.3))
    return tiro(mix((0, 0.8, band(b, 45, 0)), (0, 0.8, c), (roll_at, roll, r)), snap=9, ms=45, body=1.2, lo=42)


def canhao_kgv_1():
    save('canhao-356-1', big(0.95, 4.9, 0.3), -20)


def canhao_kgv_2():
    save('canhao-356-2', big(0.88, 4.7, 0.35, 0.25), -20)


def canhao_costa():
    save('canhao-406', big(0.76, 5.6, 0.6), -20)


def quad(seed):
    """Wirbelwind: quatro canos de 20 mm fora de compasso, 13 tiros em ~0,95 s."""
    x = 'm2-rajadas-239138'
    one = [peak(cut(x, t, t + 0.112, 0.86, 0.05)) for t in (2.725, 1.137, 0.0)]
    snap = peak(band(cut('anticarro-37mm-675587', 0.2, 0.42, 1.25, 0.15), 500, 0))
    t = jitter(13, 0.073, seed, 0.16)
    end = peak(cut(x, 3.235, 3.69, 0.86, 0.4))
    tail = peak(cut('anticarro-37mm-675587', 0.2, 2.0, 1, 1.2))
    return tiro(mix(*[(a, 0.9, tilt(one[i % 3], 900, 7)) for i, a in enumerate(t)], *[(a, 0.35, snap) for a in t], (t[-1], 0.9, end), (t[-1], 0.5, tail)), t, 7, 12, 0.5)


def canhao_quad_1():
    save('flak-quadruplo-1', quad(11), -20)


def canhao_quad_2():
    save('flak-quadruplo-2', quad(12), -20)


def canhao_quad_3():
    save('flak-quadruplo-3', quad(13), -20)


def humber(seed):
    """Humber: três disparos secos a 0,3 s (`APC_BURST`)."""
    a = peak(cut('m2-rajadas-239138', 2.725, 2.838, 0.8, 0.05))
    b = peak(cut('anticarro-37mm-675587', 0.2, 1.8, 1.12, 1.1))
    s = peak(band(cut('m3-rajadas-160355', 0.625, 0.69, 0.9, 0.03), 1500, 0))
    one = mix((0, 0.9, a), (0, 0.8, b), (0, 0.3, s))
    t = jitter(3, 0.3, seed, 0.02)
    return tiro(rounds([tilt(one, 1000, 4)], t, 0.4, 0.25), t, 9, 18, 0.6)


def canhao_humber_1():
    save('humber-1', humber(21), -20)


def canhao_humber_2():
    save('humber-2', humber(22), -20)


# ---------------------------------------------------------------- aviões
def ar_mg_1():
    x = 'm3-rajadas-160355'
    y = np.concatenate([cut(x, 0.622, 1.571, 1, 0.004), cut(x, 2.277, 3.05, 1, 0.5)])
    save('caca-mg-1', tiro(y, hits(y, 14), 5, 9), -21)


def ar_mg_2():
    x = 'm3-rajadas-160355'
    y = np.concatenate([cut(x, 1.096, 2.03, 0.97, 0.004), cut(x, 2.277, 3.05, 0.97, 0.5)])
    save('caca-mg-2', tiro(y, hits(y, 14), 5, 9), -21)


def ar_zero_decola():
    save('zero-decolando', cut('p47-437795', 2.9, 13.4, 1.06, 3.5, 0.4), -20)


def ar_zero_passa():
    save('zero-passando', cut('caca-437796', 5.4, 17.6, 1.0, 3.0, 1.2), -20)


def ar_p38_decola():
    save('p38-decolando', cut('spitfire-160242', 8.0, 18.5, 0.94, 3.5, 0.8), -20)


def ar_p38_passa():
    # dois motores: a mesma passagem somada a ela mesma um pouco mais grave, que bate como os motores em par
    a, b = cut('spitfire-160242', 18.0, 30.0, 0.97, 3.0, 1.5), cut('spitfire-160242', 18.0, 30.0, 0.955, 3.0, 1.5)
    save('p38-passando', mix((0, 1, a), (0.03, 0.8, b)), -20)


# ---------------------------------------------------------------- foguetes
def foguete_whizbang(i, t, rate):
    a = peak(cut('foguete-182794', t, t + 2.4 * rate, rate, 1.3, 0.004))
    h = peak(band(cut('bazuca-438531', 0.19, 1.6, 1.15, 0.9), 0, 500))
    save(f'whizbang-{i}', tiro(mix((0, 1, a), (0, 0.5, h)), snap=7, ms=30, body=1.2), -20)


def foguete_whizbang_1():
    foguete_whizbang(1, 0.53, 1.12)


def foguete_whizbang_2():
    foguete_whizbang(2, 7.21, 1.2)


def foguete_whizbang_3():
    foguete_whizbang(3, 19.45, 1.15)


def foguete_v2():
    # a gravação de um V-2 partindo, com o ronco de um lançamento de verdade por baixo
    a = peak(cut('v2-675751', 3.7, 14.7, 1, 5.0, 0.35))
    r = peak(cut('foguete-longe-613855', 2.0, 13.0, 1, 5.0, 0.6))
    c = peak(band(cut('foguete-182794', 0.18, 4.6, 0.85, 3.0), 700, 0))
    save('v2-lancamento', band(mix((0, 1, tilt(a, 900, 5)), (0, 0.45, r), (0.35, 0.35, c)), 38, 0), -18)


def foguete_v2_impacto():
    # chegava mais rápido que o som: primeiro o estalo e a explosão, só depois o ronco da descida
    crack = peak(band(cut('mosin-medio', 0.136, 0.5, 0.6, 0.3), 300, 0))
    boom = big(0.82, 5.4, 0.6, 0.2)
    fall = peak(band(cut('v2-675751', 16.0, 21.5, 0.9, 4.2, 0.5), 60, 1400))
    save('v2-impacto', mix((0, 0.5, crack), (0.09, 1, peak(boom)), (0.9, 0.12, fall)), -19)


# ---------------------------------------------------------------- motores (laços)
def motor(name, source, a, b, rate=1.0, even=True, cross=0.8, lo=0, hi=0, target=-20):
    x = cut(source, a, b, rate, 0.001, 0.001)
    if lo or hi:
        x = band(x, lo, hi)
    if even:
        x = level(x)
    e = int(0.05 * SR)
    save(f'motor-{name}', loop(x[e:-e], cross), target)


def motor_lagartas():
    motor('lagartas', 't26-329800', 0.7, 13.2)


def motor_caminhao():
    motor('caminhao', 'caminhao-438079', 34.0, 48.0)


def motor_submarino():
    motor('tipo-xxi', 'submarino-438721', 1.0, 17.0, even=False)


def motor_contratorpedeiro():
    motor('yukikaze', 'balsa-74914', 6.0, 24.0, 1.06, lo=35)


def motor_encouracado():
    motor('king-george', 'balsa-74915', 3.0, 21.0, 0.85, lo=60)


def motor_vapor():
    """Máquina a vapor: o laço fecha num número inteiro de voltas (a batida se repete a cada ~2,06 s)."""
    x = src('vapor-587171')
    e = np.sqrt(np.convolve(band(x, 1500, 8000) ** 2, np.ones(2205) / 2205, 'same'))[::441]
    e = e - e.mean()
    lags = range(150, 260)
    period = max(lags, key=lambda k: float((e[:-k] * e[k:]).mean())) / 100
    n = int(0.5 * SR)
    turns = int((len(x) / SR - 0.7) // period)
    save('thistlegorm', loop(np.concatenate([x[int(0.1 * SR) : int((0.6 + turns * period) * SR)]]), n / SR), -20)
    print(f'   volta de {period:.2f} s, {turns} voltas')


def motor_pesqueiro():
    motor('changrila', 'pesqueiro-35499', 6.0, 22.0)


def motor_lancha():
    motor('higgins', 'diesel-264864', 4.0, 18.0, 1.12, lo=55)


if __name__ == '__main__':
    only = sys.argv[1] if len(sys.argv) > 1 else ''
    for name, fn in list(globals().items()):
        if name.startswith(('arma_', 'canhao_', 'ar_', 'foguete_', 'motor_')) and callable(fn) and fn.__code__.co_argcount == 0 and only in name:
            fn()
