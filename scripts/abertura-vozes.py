#!/usr/bin/env python3
"""Vozes da abertura (29/12, docs/AJUDANTE_DE_ORDENS.md): cada pessoa fala com a própria voz, nas quatro línguas.

Nada é sintetizado aqui: são as gravações limpas que o jogo já tem (o narrador do tutorial e a voz do rádio de 1914 antes do efeito),
recortadas e levadas ao corpo de cada um: tamanho da garganta (`corpo`), altura (`alvo`, em Hz: o grito vira voz firme), ritmo e a sala onde está.
- Coronel Vidal: o narrador, mais grave e sem pressa, numa sala de madeira.
- Cabo Lin: a voz do rádio, mais leve e rápida, num abrigo apertado, com o som de quem fala num microfone de campanha.
- Sargento Moreno: a mesma voz do rádio num peito grande, rouca, ao ar livre.
Saída: public/narration/<idioma>/abertura-<fala>.mp3. Depois, rodar scripts/labios.py. Uso: python3 scripts/abertura-vozes.py [--ver]
"""
import importlib.util, json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
OUT = 'public/narration'
GENTE = {
    'vidal': dict(corpo=0.965, alvo=118, faixa=(-3, 0), ritmo=0.94, sala=(0.012, 0.42, 0.10), graves=2.5, agudos=-1.5, grao=0.0),
    'lin': dict(corpo=1.05, alvo=192, faixa=(-9, 2), ritmo=0.98, sala=(0.005, 0.16, 0.10), graves=-2.0, agudos=0.5, grao=0.0, microfone=True),
    'moreno': dict(corpo=0.90, alvo=132, faixa=(-9, -2), ritmo=0.94, sala=(0.09, 0.5, 0.035), graves=2.0, agudos=-1.0, grao=0.35),
}
# fala: (quem, de onde, até que segundo da gravação original do tutorial, por língua)
CORTE = {'bemvindo': dict(pt=3, en=3.12, es=2.95, fr=2.6), 'atacar': dict(pt=4.25, en=3.05, es=4.03), 'vitoria': dict(pt=2.6, en=2.8, es=2.6, fr=3.18)}
NARRADOR = {'bemvindo': '1.1', 'patrulha': '5.1', 'atacar': '5.2', 'eliminada': '5.3', 'camera': '1.2', 'reforcos': '4.3', 'vitoria': '9.4', 'final': '9.1'}
RADIO = {'guerra': ('lin', [15], 0), 'pronto': ('moreno', [7, 6], 0), 'ataque': ('moreno', [13], 4), 'ordens': ('moreno', [8], 0)}

spec = importlib.util.spec_from_file_location('preparar', 'scripts/narracao-preparar.py')
preparar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(preparar)


def altura(x: np.ndarray, sr: int) -> np.ndarray:
    """Altura da voz a cada 10 ms, por autocorrelação."""
    n, out = int(0.04 * sr), []
    for i in range(0, len(x) - n, int(0.01 * sr)):
        q = x[i : i + n] * np.hanning(n)
        r = np.fft.irfft(np.abs(np.fft.rfft(q, 2 * n)) ** 2)[: n]
        a, b = sr // 420, sr // 65
        k = a + int(r[a:b].argmax())
        if r[0] > 1e-3 * n * 0.02 and r[k] > 0.5 * r[0]:
            out.append(sr / k)
    return np.array(out or [0])


def corta(src: str, a: float, b: float, g: dict, sobe: float = 0) -> np.ndarray:
    """Recorta e muda o corpo da voz: a garganta maior baixa tudo junto; o resto da altura muda sem mexer no timbre."""
    cru = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a), '-to', str(b), '-i', src, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    tom = np.clip(12 * np.log2(g['alvo'] / np.median(altura(np.frombuffer(cru, np.float32).astype(float), 16000))) + sobe, *g['faixa'])
    f, p = g['corpo'], 2 ** (tom / 12)
    af = f"atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={b - a - 0.08}:d=0.08,aresample={SR},asetrate={SR * f},aresample={SR},rubberband=pitch={p / f}:tempo={g['ritmo'] / f}:formant=preserved:transients=smooth:detector=soft:window=long:pitchq=quality"
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-af', af, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def sala(x: np.ndarray, g: dict, rng: np.random.Generator) -> np.ndarray:
    """Primeiros ecos e a cauda curta do lugar."""
    atraso, cauda, quanto = g['sala']
    n = int(cauda * SR)
    r = rng.normal(size=n) * np.exp(-np.arange(n) / SR * 6.9 / cauda)
    r = sosfilt(butter(2, [180, 3200], 'band', fs=SR, output='sos'), r)
    r[: int(atraso * SR)] = 0
    r /= np.sqrt((r**2).sum()) + 1e-9
    y = np.concatenate([x, np.zeros(int(0.25 * SR))])
    N = 1 << int(np.ceil(np.log2(len(y) + n)))
    wet = np.fft.irfft(np.fft.rfft(y, N) * np.fft.rfft(r, N), N)[: len(y)]
    return y + quanto * 2.2 * wet


def prateleira(x: np.ndarray, hz: float, db: float, alto: bool) -> np.ndarray:
    f = np.fft.rfftfreq(len(x), 1 / SR)
    k = 1 / (1 + (hz / np.maximum(f, 1)) ** 2) if alto else 1 / (1 + (f / hz) ** 2)
    return np.fft.irfft(np.fft.rfft(x) * 10 ** (db * k / 20), len(x))


def rouca(x: np.ndarray, k: float, rng: np.random.Generator) -> np.ndarray:
    """Garganta gasta: ar que acompanha a voz e um pouco de saturação, só no grave e no meio."""
    env = np.sqrt(np.maximum(0, sosfilt(butter(2, 30, fs=SR, output='sos'), x * x)))
    ar = sosfilt(butter(2, [900, 4200], 'band', fs=SR, output='sos'), rng.normal(size=len(x))) * env
    d = 3.0
    pico = np.abs(x).max() + 1e-9
    sat = np.tanh(d * x / pico) / np.tanh(d) * pico
    return x * (1 - 0.3 * k) + 0.3 * k * sat + 0.16 * k * ar


def grava(x: np.ndarray, dst: str) -> None:
    af = 'acompressor=threshold=-20dB:ratio=2.2:attack=8:release=140:makeup=1.5,loudnorm=I=-17:TP=-2:LRA=7'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '80k', dst], input=x.astype(np.float32).tobytes(), check=True)


def main() -> None:
    caps = preparar.steps_by_chapter()
    cortes = json.load(open('assets/sfx/originais/radio-1914/cortes.json'))
    for lang in ('pt', 'en', 'es', 'fr'):
        rng = np.random.default_rng(11)
        segs = {}

        def fala(quem: str, partes: list, nome: str, sobe: float = 0) -> None:
            g = GENTE[quem]
            falas = []
            for s, a, b in partes:
                y = corta(s, a, b, g, sobe)
                on = np.where(np.abs(y) > 0.02 * np.abs(y).max())[0]
                falas += [y[max(0, on[0] - int(0.03 * SR)) : on[-1] + int(0.05 * SR)], np.zeros(int(0.3 * SR))]
            x = np.concatenate(falas[:-1])
            if g['grao']:
                x = rouca(x, g['grao'], rng)
            x = sala(prateleira(prateleira(x, 260, g['graves'], False), 4200, g['agudos'], True), g, rng)
            if g.get('microfone'):
                x = 0.35 * x + 0.65 * sosfilt(butter(1, [170, 5200], 'band', fs=SR, output='sos'), x)
            grava(x, f'{OUT}/{lang}/abertura-{nome}.mp3')

        for nome, sid in NARRADOR.items():
            ch = int(sid.split('.')[0])
            for take in ('a', 'b'):
                src = f'{preparar.SRC}/{lang}-{ch}-{take}.mp3'
                if os.path.exists(src) and (src in segs or segs.setdefault(src, preparar.segments(src, len(caps[ch])))):
                    a, b = segs[src][caps[ch].index(sid)]
                    a, b = max(0.0, a - 0.05), b + 0.15
                    if nome in CORTE:
                        b = a + CORTE[nome][lang]
                    fala('vidal', [(src, a, b)], nome)
                    break
            else:
                print(f'{lang}: sem {nome}')
        src = f'assets/sfx/originais/radio-1914/tts-{lang}.mp3'
        for nome, (quem, quais, sobe) in RADIO.items():
            fala(quem, [(src, max(0, cortes[lang][i][0] - 0.04), cortes[lang][i][1] + 0.1) for i in quais], nome, sobe)


def ver() -> None:
    for nome in [*NARRADOR, *RADIO]:
        for lang in ('pt', 'en', 'es', 'fr'):
            p = f'{OUT}/{lang}/abertura-{nome}.mp3'
            if os.path.exists(p):
                x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ar', '16000', '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(float)
                f0 = altura(x, 16000)
                print(nome, lang, f'{len(x) / 16000:.2f}s', f'{np.median(f0):.0f} Hz ({np.percentile(f0, 10):.0f}-{np.percentile(f0, 90):.0f})')


if '--ver' in sys.argv:
    ver()
else:
    main()
