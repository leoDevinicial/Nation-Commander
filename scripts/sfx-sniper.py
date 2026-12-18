"""Tiro de sniper a partir das gravações reais do fuzil (lote 6, `assets/sfx/originais/metralhadora-tiro/`).

Nada é sintetizado do zero: cada camada sai da própria gravação.
  1. estampido: a gravação original, com o transiente intacto;
  2. estalo: a faixa aguda da gravação (acima de ~2 kHz) nos primeiros 70 ms, um pouco realçada;
  3. corpo: a mesma gravação tocada mais devagar (calibre maior: o "tum" grave vem do disparo real, não de um seno),
     filtrada abaixo de ~1 kHz;
  4. ar livre: resposta de impulso de campo aberto (reflexo do chão, linha de árvores, morro e serra ao longe) com
     cauda difusa cujos agudos morrem antes dos graves (absorção do ar), descorrelacionada entre os canais;
  5. leve saturação, decaimento natural e pico em -1 dBFS.

Saídas: `assets/sfx/gerados/sniper-tiro-N.wav` (48 kHz, 24 bits, estéreo, a versão de estúdio) e
`public/sfx/sniper-tiro-N.mp3` (o que o jogo baixa: mono, cauda mais curta, sem a reverberação longa, que o
`AudioService` aplica pela distância). Rodar da raiz: `python3 scripts/sfx-sniper.py`.
"""
import os
import subprocess

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt, sosfiltfilt

SR = 48000
SRC = 'assets/sfx/originais/metralhadora-tiro'
OUT_WAV = 'assets/sfx/gerados'
OUT_MP3 = 'assets/sfx/gerados'  # reserva: a gravação do responsável é a que toca (18/12)
# (gravação de origem, semente, velocidade do corpo, distância das reflexões)
VARIANTS = [(2, 11, 0.70, 1.0), (1, 23, 0.74, 0.85), (4, 37, 0.68, 1.15)]


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)


def band(x, kind, f, order=4):
    sos = butter(order, f, btype=kind, fs=SR, output='sos')
    return sosfiltfilt(sos, x, axis=0)


def onset(x):
    env = np.abs(x).max(axis=1)
    i = int(np.argmax(env > env.max() * 0.25))
    return max(0, i - int(0.002 * SR))


def env(n, attack, hold, decay):
    t = np.arange(n) / SR
    e = np.where(t < attack, t / max(attack, 1e-6), 1.0)
    return e * np.where(t < hold, 1.0, np.exp(-(t - hold) / decay))


def fit(x, n):
    out = np.zeros((n, 2))
    m = min(n, len(x))
    out[:m] = x[:m]
    return out


def field_ir(rng, dist, n):
    """Resposta de impulso de campo aberto (estéreo, normalizada)."""
    ir = np.zeros((n, 2))
    ir[0] = 1.0
    # reflexo do chão (atrás do atirador deitado/ajoelhado): quase colado, filtrado
    g = int(0.0032 * SR)
    ir[g] += [0.42, 0.38]
    # reflexões discretas: árvores, morro, serra; cada uma mais fraca, mais escura e mais espalhada
    for delay, gain, lp, spread, pan in [(0.16, 0.30, 5200, 0.025, 0.25), (0.47, 0.22, 2600, 0.05, -0.35),
                                         (0.93, 0.15, 1500, 0.09, 0.4), (1.62, 0.09, 900, 0.16, -0.2)]:
        d = int(delay * dist * SR)
        m = int(spread * SR)
        burst = rng.standard_normal((m, 2)) * np.hanning(m)[:, None]
        burst = band(burst, 'low', lp, 2)
        burst /= np.abs(burst).max() + 1e-9
        burst *= gain * np.array([1 + pan, 1 - pan]) / np.sqrt(m / 400)
        if d + m < n:
            ir[d:d + m] += burst
    # cauda difusa: ruído em três faixas, cada uma com seu tempo de queda (agudo morre primeiro)
    t = np.arange(n)[:, None] / SR
    pre = int(0.03 * SR)
    for lo, hi, t60, gain in [(40, 400, 3.2, 0.020), (400, 2500, 2.2, 0.016), (2500, 9000, 0.9, 0.010)]:
        noise = rng.standard_normal((n, 2))
        noise = band(noise, 'band', [lo, hi], 2)
        tail = noise * np.exp(-6.91 * t / t60) * gain
        tail[:pre] *= np.linspace(0, 1, pre)[:, None]
        ir += tail
    return ir / np.abs(ir).max()


def build(num, seed, body_rate, dist):
    rng = np.random.default_rng(seed)
    x = load(f'{SRC}/metralhadora-tiro-{num}.mp3')
    x = x[onset(x):]
    x = x[: int(1.2 * SR)]
    x /= np.abs(x).max()
    n = int(4.2 * SR)

    blast = fit(x, n)
    crack = fit(band(x, 'high', 2000) * env(len(x), 0.0, 0.012, 0.035)[:, None], n)
    # corpo: a gravação tocada mais devagar (resample) e filtrada no grave
    up, down = 100, int(round(100 * body_rate))
    slow = resample_poly(x, up, down, axis=0)
    slow = band(slow, 'low', 1000)
    slow = band(slow, 'high', 38, 2)
    body = fit(slow * env(len(slow), 0.003, 0.05, 0.22)[:, None], n)
    body /= np.abs(body).max() + 1e-9

    dry = blast * 0.9 + crack * 0.45 + body * 0.75
    # leve saturação: adensa o estampido sem achatar o transiente
    dry = np.tanh(dry * 1.25) / np.tanh(1.25)
    # pequena irregularidade natural: o ar mexe o reflexo (variação lenta e mínima de nível entre canais)
    wobble = 1 + 0.03 * np.sin(2 * np.pi * np.arange(n)[:, None] / SR * np.array([1.3, 1.7]) + rng.uniform(0, 6, 2))

    ir = field_ir(rng, dist, int(3.6 * SR))
    wet = np.stack([fftconvolve(dry[:, c], ir[:, c])[:n] for c in range(2)], axis=1)
    wet = band(wet, 'high', 60, 2)
    wet *= np.abs(dry).max() / (np.abs(wet).max() + 1e-9)

    mix = dry + wet * 0.42 * wobble
    # decaimento natural até o silêncio, sem corte
    tail = int(0.6 * SR)
    mix[-tail:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, tail)))[:, None]
    mix *= 10 ** (-1 / 20) / np.abs(mix).max()
    return mix, dry


def main():
    os.makedirs(OUT_WAV, exist_ok=True)
    for i, (num, seed, rate, dist) in enumerate(VARIANTS, start=1):
        mix, dry = build(num, seed, rate, dist)
        wav = f'{OUT_WAV}/sniper-tiro-{i}.wav'
        sf.write(wav, mix, SR, subtype='PCM_24')
        # versão do jogo: mono, 2,4 s, com só um terço da cauda (o resto vem do AudioService pela distância)
        g = mix[: int(2.4 * SR)].mean(axis=1)
        f = int(0.5 * SR)
        g[-f:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, f))
        g *= 10 ** (-1 / 20) / np.abs(g).max()
        tmp = f'/tmp/sniper-{i}.wav'
        sf.write(tmp, g, SR, subtype='PCM_24')
        mp3 = f'{OUT_MP3}/sniper-tiro-{i}.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-ar', '44100', '-ac', '1', '-b:a', '128k', mp3], check=True)
        os.remove(tmp)
        rms = 20 * np.log10(np.sqrt((mix ** 2).mean()))
        print(f'{wav}: pico -1,0 dBFS, média {rms:.1f} dBFS | {mp3}')


if __name__ == '__main__':
    main()
