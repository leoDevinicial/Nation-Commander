#!/usr/bin/env python3
"""Vozes da abertura (29/12, docs/AJUDANTE_DE_ORDENS.md): cada pessoa fala com uma voz gravada de verdade, nas quatro línguas.

**Nunca mudar altura, garganta (formantes) ou ritmo da voz**: a primeira versão fazia isso e soava como testemunha com a voz disfarçada no
jornal (recusada em 29/12). Aqui só há recorte, volume e um pouco do lugar onde a pessoa está.
- General Henderson: gravação própria nas quatro línguas (`henderson-<língua>.mp3`, ElevenLabs v4), homem idoso de voz grave: "Sergio" (pt), "Victor" (en),
  "Augusto" (es) e "Alain" (fr).
- Cabo Wùfēi: a voz do rádio de 1914, antes do efeito.
- Sargento Alarcón: a voz militar do rádio das tropas ("Jerry B."), antes do efeito. Não existe em francês: lá é a voz de Wùfēi.
Saída: public/narration/<idioma>/abertura-<fala>.mp3. Depois, rodar scripts/labios.py. Uso: python3 scripts/abertura-vozes.py [--ver]
"""
import importlib.util, json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
SRC, OUT = 'assets/narration/originais', 'public/narration'
# sala: (atraso do primeiro eco, duração da cauda, quanto se ouve); graves e agudos em dB, só o do lugar
GENTE = {
    'vidal': dict(sala=(0.012, 0.35, 0.05), graves=0.5, agudos=0.0),
    # a gravação dele em português veio com menos grave que as outras: a prateleira só iguala o microfone, o tom é o gravado
    'henderson': dict(sala=(0.012, 0.35, 0.05), graves=4.0, agudos=0.0),
    'lin': dict(sala=(0.005, 0.14, 0.05), graves=-1.0, agudos=0.0),
    'moreno': dict(sala=(0.07, 0.4, 0.015), graves=0.0, agudos=0.0),
}
# gravação própria do General (início e fim de cada fala)
HENDERSON = {
    'pt': {'bemvindo': (0.02, 3.8), 'patrulha': (4.88, 7.56), 'atacar': (8.7, 13.18), 'eliminada': (14.26, 17.1), 'camera': (17.98, 23.0), 'reforcos': (23.9, 26.3), 'vitoria': (27.1, 29.6), 'final': (30.4, 36.14)},
    'en': {'bemvindo': (0.02, 3.8), 'patrulha': (4.8, 7.6), 'atacar': (8.42, 11.68), 'eliminada': (12.52, 15.35), 'camera': (16.05, 21.4), 'reforcos': (22.1, 24.26), 'vitoria': (25.02, 27.96), 'final': (28.64, 33.84)},
    'es': {'bemvindo': (0.02, 3.55), 'patrulha': (4.6, 7.65), 'atacar': (8.88, 12.85), 'eliminada': (14.0, 17.1), 'camera': (18.1, 23.1), 'reforcos': (24.19, 26.8), 'vitoria': (27.7, 30.15), 'final': (31.15, 36.72)},
    'fr': {'bemvindo': (0.02, 3.12), 'patrulha': (4.01, 6.72), 'atacar': (7.77, 11.25), 'eliminada': (12.32, 15.05), 'camera': (16.21, 21.45), 'reforcos': (22.36, 24.45), 'vitoria': (25.42, 28.25), 'final': (29.09, 34.64)},
}
RADIO = {'guerra': ('lin', [15]), 'ataque': ('lin', [13])}
# rádio das tropas (`radio2-<língua>-a.mp3`, 7 falas): "Unidade pronta para o combate." e a resposta ao comandante
TROPA = {'pronto': dict(pt=[3, 0], en=[3, 2], es=[3, 0])}
TROPA_FR = {'pronto': [7, 6]}

spec = importlib.util.spec_from_file_location('vozes', 'scripts/vozes-preparar.py')
vozes = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vozes)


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


def corta(src: str, a: float, b: float) -> np.ndarray:
    """Recorta a fala como foi gravada."""
    af = f"atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={b - a - 0.08}:d=0.08"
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


def grava(x: np.ndarray, dst: str) -> None:
    af = 'acompressor=threshold=-20dB:ratio=1.6:attack=12:release=160,loudnorm=I=-17:TP=-2:LRA=7'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '80k', dst], input=x.astype(np.float32).tobytes(), check=True)


def main() -> None:
    cortes = json.load(open('assets/sfx/originais/radio-1914/cortes.json'))
    palavras: dict = {}
    for lang in ('pt', 'en', 'es', 'fr'):
        rng = np.random.default_rng(11)

        def fala(quem: str, partes: list, nome: str) -> float:
            """Grava a fala e devolve o segundo da gravação original em que ela começa."""
            g = GENTE[quem]
            falas, comeco = [], None
            for s, a, b in partes:
                y = corta(s, a, b)
                on = np.where(np.abs(y) > 0.02 * np.abs(y).max())[0]
                comeco = a + max(0, on[0] / SR - 0.03) if comeco is None else comeco
                falas += [y[max(0, on[0] - int(0.03 * SR)) : on[-1] + int(0.05 * SR)], np.zeros(int(0.3 * SR))]
            x = np.concatenate(falas[:-1])
            x = sala(prateleira(prateleira(x, 260, g['graves'], False), 4200, g['agudos'], True), g, rng)
            grava(x, f'{OUT}/{lang}/abertura-{nome}.mp3')
            return comeco

        for nome, (a, b) in HENDERSON[lang].items():
            t0 = fala('henderson' if lang == 'pt' else 'vidal', [(f'{SRC}/henderson-{lang}.mp3', a, b)], nome)
            # quando começa cada palavra do clipe: a boca (`labios.py`) se guia por isso
            inicio = json.load(open(f'{SRC}/henderson-{lang}.palavras.json'))
            palavras.setdefault(lang, {})[f'abertura-{nome}'] = [round(w - t0, 3) for w in inicio if a <= w < b]
        src = f'assets/sfx/originais/radio-1914/tts-{lang}.mp3'
        linhas = RADIO | ({nome: ('moreno', q) for nome, q in TROPA_FR.items()} if lang == 'fr' else {})
        for nome, (quem, quais) in linhas.items():
            fala(quem, [(src, max(0, cortes[lang][i][0] - 0.04), cortes[lang][i][1] + 0.1) for i in quais], nome)
        if lang != 'fr':
            src, cs = vozes.pick(f'assets/sfx/originais/radio/radio2-{lang}', len(vozes.RADIO))
            for nome, quais in TROPA.items():
                fala('moreno', [(src, max(0, cs[i][0] - 0.04), cs[i][1] + 0.1) for i in quais[lang]], nome)
    json.dump(palavras, open('scripts/abertura-palavras.json', 'w'), indent=1)


def ver() -> None:
    for nome in [*HENDERSON['pt'], *RADIO, *TROPA]:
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
