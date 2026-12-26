#!/usr/bin/env python3
"""
Nível dos sons da Segunda Guerra: calcula o ganho que deixa cada `guerra2-*` tão alto, ao ouvido, quanto o som que ele
substituiu (volume percebido: filtro K da ITU-R BS.1770, maior trecho de 0,4 s). Só imprime; os ganhos ficam no
`SAMPLES` e no `ENGINE_GAIN` do `AudioService`. Rodar da raiz: `python3 scripts/sfx-nivel-guerra2.py`.
"""
import glob
import subprocess

import numpy as np

SR = 44100
# som novo: (arquivos, referência, ganho da referência, fator)
SHOTS = {
    'browning_m2': ('browning-m2-?', 'epoca-vickers-?', 0.45, 1.15),
    'garand': ('garand-?', 'epoca-mannlicher-m1895', 1.3, 0.85),
    'mosin': ('mosin-?', 'epoca-mannlicher-m1895', 1.3, 1.05),
    'bar': ('bar-?', 'epoca-vickers-?', 0.45, 1.0),
    'stg44': ('stg44-?', 'epoca-vickers-?', 0.45, 0.95),
    'panzerschreck': ('panzerschreck', 'epoca-godsal', 1.25, 1.05),
    'humber_gun': ('humber-?', 'epoca-belleville-?', 0.35, 1.2),
    'lefh_gun': ('obuseiro-105-?', 'epoca-obuseiro-9-2', 5, 0.85),
    'yukikaze_gun': ('canhao-127-?', 'canhao-naval-?', 1, 1.1),
    'king_george_gun': ('canhao-356-?', 'epoca-minas-geraes-?', 3, 1.05),
    'coast_gun_16': ('canhao-406', 'epoca-canhao-costa', 2, 1.15),
    'flak_quad': ('flak-quadruplo-?', 'antiaerea-rajada-?', 5.4, 1.0),
    'warbird_mg': ('caca-mg-?', 'epoca-aviao-mg-?', 0.6, 1.0),
    'zero_takeoff': ('zero-decolando', 'epoca-snipe-decolando', 1.75, 1.1),
    'zero': ('zero-passando', 'epoca-re8-passagem', 1.25, 1.15),
    'p38_takeoff': ('p38-decolando', 'epoca-snipe-decolando', 1.75, 1.1),
    'p38': ('p38-passando', 'epoca-re8-passagem', 1.25, 1.1),
    'whizbang': ('whizbang-?', 'foguete-lancamento-?', 0.1, 1.4),
    'v2_launch': ('v2-lancamento', 'missil-lancamento-?', 1.5, 1.1),
    'v2_impact': ('v2-impacto', 'missil-impacto-?', 2.6, 1.1),
}
ENGINES = {
    'tracks39': ('motor-lagartas', 'epoca-pershing-esteira', 0.5, 0.9),
    'lorry39': ('motor-caminhao', 'epoca-motor-m1914', 0.55, 1.0),
    'uboat39': ('motor-tipo-xxi', 'epoca-u35-motor', 0.45, 0.9),
    'destroyer39': ('motor-yukikaze', 'epoca-wickes-motor', 0.45, 1.0),
    'battleship39': ('motor-king-george', 'epoca-minas-geraes-motor', 0.6, 1.0),
    'steamer39': ('thistlegorm', 'epoca-minas-geraes-motor', 0.45, 0.9),
    'trawler39': ('motor-changrila', 'epoca-wickes-motor', 0.45, 0.8),
    'higgins': ('motor-higgins', 'epoca-wickes-motor', 0.45, 0.95),
}


def loud(path: str, whole: bool) -> float:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1e-3)
    k = 1 / np.sqrt(1 + (60 / f) ** 4) * (1 + 0.585 / np.sqrt(1 + (1700 / f) ** 4))
    x = np.fft.irfft(np.fft.rfft(x) * k, len(x))
    n = int(0.4 * SR)
    c = np.r_[0, np.cumsum(x**2)]
    return float(np.sqrt(c[-1] / len(x))) if whole or len(x) <= n else float(np.sqrt((c[n:] - c[:-n]).max() / n))


def level(pattern: str, whole: bool) -> float:
    files = sorted(glob.glob(f'public/sfx/{pattern}.mp3'))
    assert files, pattern
    return float(np.mean([loud(p, whole) for p in files]))


for table, whole in ((SHOTS, False), (ENGINES, True)):
    for name, (new, ref, gain, factor) in table.items():
        print(f'{name:16s} {gain * factor * level(ref, whole) / level("guerra2-" + new, whole):.2f}')
