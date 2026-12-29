"""Som da cena 3 (docs/FILME.md): dentro do caminhão de tropas. Uso: python scripts/filme/som_caminhao.py saida.mp3 [voz.mp3]
Motor: o caminhão do obuseiro de 1939 do jogo (gravação CC0 de caminhão antigo), abafado pela lona; por baixo, só o grave do blindado, que dá o peso do chassi;
chuva fina na lona. A voz entra como foi gravada: só volume, nunca filtro, altura ou andamento."""
import subprocess, sys
import numpy as np
SR = 44100; SFX = 'public/sfx/'


def le(f):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)


def laco(x, n, emenda=1.2):
    """Repete com emenda cruzada, sem clique nem buraco."""
    e = int(min(emenda * SR, len(x) / 3)); s = np.zeros(n + 2 * len(x)); r = np.sin(np.linspace(0, np.pi / 2, e)); y = x.copy(); y[:e] *= r; y[-e:] *= r[::-1]; i = 0
    while i < n + e:
        s[i:i + len(y)] += y; i += len(y) - e
    return s[e:e + n]


def faixa(x, baixo=None, alto=None, ordem=2):
    f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-6; g = np.ones_like(f)
    if alto:
        g /= np.sqrt(1 + (f / alto) ** (2 * ordem))
    if baixo:
        g /= np.sqrt(1 + (baixo / f) ** (2 * ordem))
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


db = lambda v: 10 ** (v / 20)
nivel = lambda x, v: x * db(v) / np.sqrt((x ** 2).mean())
voz = le(sys.argv[2]) if len(sys.argv) > 2 else np.zeros(0); ini = int(3.2 * SR); n = max(int(20 * SR), ini + len(voz) + int(2.5 * SR)); t = np.arange(n) / SR; rng = np.random.default_rng(5)
motor = nivel(faixa(laco(le(SFX + 'guerra2-motor-caminhao.mp3'), n), 45, 850), -29); chassi = nivel(faixa(laco(le(SFX + 'motor-rodas-1.mp3'), n, .9), 32, 130), -33); chuva = nivel(faixa(laco(le(SFX + 'chuva-1.mp3'), n), 300, 3200, 1), -44)
# a estrada: a carga do motor respira devagar
sob = np.interp(t, np.arange(0, n / SR + 3, 2.6), 1 + .13 * rng.normal(0, 1, len(np.arange(0, n / SR + 3, 2.6))).clip(-1.6, 1.6)); s = (motor + chassi) * sob + chuva
f = int(1.5 * SR); s[:f] *= np.linspace(0, 1, f) ** 2; s[-f:] *= np.linspace(1, 0, f) ** 2
if len(voz):
    fala = np.sqrt((voz[np.abs(voz) > .02] ** 2).mean()); s[ini:ini + len(voz)] += voz * db(-17) / fala
s *= min(1, db(-1.5) / np.abs(s).max()); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '192k', sys.argv[1]], input=s.astype(np.float32).tobytes(), check=True)
amb = np.sqrt((s[int(1.6 * SR):ini] ** 2).mean()); print(f'{n / SR:.1f} s, ambiente {20 * np.log10(amb):.1f} dB, pico {20 * np.log10(np.abs(s).max()):.1f} dB')
