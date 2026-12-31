"""Pintura fosca dos painéis (menu e HUD): uma chapa de 256 px que se repete. Uso: python scripts/menu/chapa.py [saída.webp]"""
import sys
import numpy as np
from PIL import Image

g = np.random.default_rng(11); n = 256


def borra(a, s):
    f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None] ** 2
    b = np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * s) ** 2 * f)).real
    return b / b.std()


# grão da tinta em pó, com luz vindo de cima, e manchas largas quase invisíveis de uso
grao = borra(g.normal(size=(n, n)), .7); luz = grao - np.roll(grao, 1, 0)
v = 1.1 * luz / luz.std() + .7 * grao + 1.3 * borra(g.normal(size=(n, n)), 22)
im = np.array([24, 25, 20])[None, None] + v[..., None] * [1, 1, .92]
Image.fromarray(im.clip(0, 255).round().astype('u1')).save(sys.argv[1] if len(sys.argv) > 1 else 'public/menu/chapa.webp', quality=97, method=6)
