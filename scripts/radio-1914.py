#!/usr/bin/env python3
"""Rádio da Grande Guerra (26/12): todas as falas do modo, nas quatro línguas, com o som de um telégrafo sem fio de 1917.

- Enviadas pelo responsável (assets/sfx/originais/radio-1914/enviadas/<fala>-<idioma>.wav): já trazem o efeito; só são
  recortadas e niveladas.
- As outras (tts-<idioma>.mp3, ElevenLabs Eleven v4, 20 falas na ordem de FALAS; `cortes.json` traz o começo e o fim de
  cada uma) recebem aqui o mesmo efeito, com a curva de frequência medida nas enviadas: banda de ~280 a 2.600 Hz,
  ressonância de caixa, saturação leve, chiado contínuo, estalos, e o sinal que oscila e falha por instantes.
Saída: public/narration/<idioma>/1914-<fala>.mp3, mono. Uso: python3 scripts/radio-1914.py
"""
import json, os, subprocess, zlib
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, iirpeak, lfilter

SR = 44100
SRC = 'assets/sfx/originais/radio-1914'
LANGS = ('pt', 'en', 'es', 'fr')
ENVIADAS = {'unidade': 'pronta-1', 'reforcos': 'pronta-2', 'obra': 'obra-1', 'zepelim': 'aviso-project_zeppelin'}
FALAS = ['movendo-1', 'movendo-2', 'movendo-3', 'atacando-1', 'atacando-2', 'atacando-3', 'selecao-1', 'selecao-2', 'selecao-3', 'obra-2',
         'aviso-project', 'aviso-project_v2', 'aviso-research', 'aviso-attack', 'aviso-contact', 'aviso-war_us', 'aviso-pact_offer', 'aviso-cash', 'aviso-armistice', 'aviso-war_back']


def load(path: str) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def level(x: np.ndarray) -> np.ndarray:
    w = int(0.02 * SR)
    return 20 * np.log10(np.sqrt((x[: len(x) // w * w].reshape(-1, w) ** 2).mean(1)) + 1e-9)


def trim(x: np.ndarray, before: float, after: float, floor: float) -> np.ndarray:
    """Só o trecho falado (acima de `floor` dB do pico), com uma sobra de cada lado."""
    e = level(x)
    on = np.where(e > np.percentile(e, 97) - floor)[0]
    # um estalo solto bem depois da fala (mais de 1,2 s de silêncio) não conta
    far = np.where(np.diff(on) > 60)[0]
    if len(far):
        on = on[: far[0] + 1]
    return x[max(0, int((on[0] * 0.02 - before) * SR)) : int((on[-1] * 0.02 + 0.02 + after) * SR)].copy()


def finish(x: np.ndarray, rms: float, dst: str) -> float:
    """Nivela pela voz (os 60% mais fortes), segura os picos e grava."""
    e = level(x)
    x = x * 10 ** ((rms - 10 * np.log10(np.mean(10 ** (e[e >= np.percentile(e, 40)] / 10)))) / 20)
    peak = 0.8
    x = np.where(np.abs(x) > 0.55, np.sign(x) * (0.55 + (peak - 0.55) * np.tanh((np.abs(x) - 0.55) / (peak - 0.55))), x)
    a, b = int(0.03 * SR), int(0.12 * SR)
    x[:a] *= np.linspace(0, 1, a)
    x[-b:] *= np.linspace(1, 0, b)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', dst], input=x.astype(np.float32).tobytes(), check=True)
    return len(x) / SR


def slow(rng: np.random.Generator, n: int, hz: float) -> np.ndarray:
    """Ruído lento, entre −1 e 1: o sinal que vai e volta."""
    k = max(4, int(n / SR * hz) + 3)
    p = np.linspace(0, k - 1, n)
    return np.interp(p, np.arange(k), rng.uniform(-1, 1, k))


def wireless(x: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    x = np.concatenate([np.zeros(int(0.22 * SR)), x, np.zeros(int(0.3 * SR))])
    n = len(x)
    x = x / (np.abs(x).max() + 1e-9)
    x = sosfilt(butter(4, [300, 3000], 'bandpass', fs=SR, output='sos'), x)
    # caixa e corneta: duas ressonâncias, a voz fina e meio oca
    for f, q, g in ((520, 2.2, 0.35), (1500, 1.6, 0.9)):
        b, a = iirpeak(f, q, fs=SR)
        x = x + g * lfilter(b, a, x)
    # compressão rápida e microfone de carvão (saturação assimétrica)
    env = np.sqrt(sosfiltfilt(butter(1, 14, fs=SR, output='sos'), x**2).clip(1e-9))
    x = x / (env + 0.06)
    x = np.tanh(1.5 * x + 0.22) - np.tanh(0.22)
    # recepção que oscila, com uma ou duas falhas de um instante, sempre curtas para não comer sílaba
    gain = 1 + 0.16 * slow(rng, n, 2.6) + 0.07 * slow(rng, n, 17)
    for _ in range(1 + (rng.random() < 0.5)):
        c = int(rng.uniform(0.3, 0.9) * n)
        w = int(rng.uniform(0.018, 0.035) * SR)
        gain[c : c + w] *= 0.3
    x = x * sosfiltfilt(butter(1, 120, fs=SR, output='sos'), gain)
    # chiado contínuo e estalos irregulares
    hiss = sosfilt(butter(2, [500, 3400], 'bandpass', fs=SR, output='sos'), rng.normal(0, 1, n)) * (0.05 + 0.014 * slow(rng, n, 3))
    crack = np.zeros(n)
    for _ in range(int(rng.poisson(9 * n / SR))):
        c = rng.integers(0, n - 400)
        k = int(rng.uniform(30, 260))
        crack[c : c + k] += rng.choice([-1, 1]) * rng.uniform(0.1, 0.6) ** 2 * np.exp(-np.arange(k) / (k / 5)) * rng.uniform(0.4, 1, k)
    y = x + hiss + crack
    return sosfilt(butter(4, [240, 3300], 'bandpass', fs=SR, output='sos'), y)


def main() -> None:
    cuts = json.load(open(f'{SRC}/cortes.json'))
    for lang in LANGS:
        out = f'public/narration/{lang}'
        secs = []
        for name, ident in ENVIADAS.items():
            secs.append(finish(trim(load(f'{SRC}/enviadas/{name}-{lang}.wav'), 0.3, 0.45, 15), -18.5, f'{out}/1914-{ident}.mp3'))
        voice = load(f'{SRC}/tts-{lang}.mp3')
        assert len(cuts[lang]) == len(FALAS)
        for i, (ident, (a, b, _)) in enumerate(zip(FALAS, cuts[lang])):
            # entre uma fala e outra há silêncio: a janela abre um pouco e o recorte final é pela voz
            lo = 0 if i == 0 else (cuts[lang][i - 1][1] + a) / 2
            hi = len(voice) / SR if i == len(FALAS) - 1 else (b + cuts[lang][i + 1][0]) / 2
            x = trim(voice[int(lo * SR) : int(hi * SR)], 0.04, 0.1, 34)
            secs.append(finish(wireless(x, np.random.default_rng(zlib.crc32(f'{lang}{ident}'.encode()))), -18.5, f'{out}/1914-{ident}.mp3'))
        print(lang, len(secs), 'falas', ' '.join(f'{s:.1f}' for s in secs))


if __name__ == '__main__':
    main()
