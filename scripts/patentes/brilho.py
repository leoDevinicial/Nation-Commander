"""Halo da brasa e da luz (só nas insígnias que acendem). Uso: python brilho.py <entrada> <saida>"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
ent, sai = sys.argv[1:3]
os.makedirs(sai, exist_ok=True)
ACESAS = {'soberano-2': 1.0, 'nations-commander-1': 1.0, 'sentinela-2': 1.1, 'uzaq-yollar-2': .7, 'armisticio-2': .9}
for f in sorted(os.listdir(ent)):
    n = f[:-4]
    im = Image.open(f'{ent}/{f}').convert('RGBA')
    k = ACESAS.get(n)
    if k:
        a = np.asarray(im).astype('f4') / 255
        r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
        m = np.clip((r - .74) / .2, 0, 1) * np.clip((r - g - .22) / .15, 0, 1) * np.clip((r - b - .42) / .12, 0, 1) * al
        s = Image.fromarray((m * 255).astype('u1'))
        w = im.width
        h = sum(np.asarray(s.filter(ImageFilter.GaussianBlur(w * q))).astype('f4') / 255 * p for q, p in ((.006, .5), (.018, .8), (.05, .9)))
        h = np.clip(h * k, 0, 1)[..., None]
        cor = np.array([1, .42, .10])
        ao = al[..., None] + (1 - al[..., None]) * h * .9
        rgb = 1 - (1 - a[..., :3] * al[..., None]) * (1 - cor * h * .9)
        out = np.concatenate([np.clip(rgb / np.maximum(ao, 1e-4), 0, 1), ao], -1)
        im = Image.fromarray((out * 255 + .5).astype('u1'), 'RGBA')
    im.save(f'{sai}/{f}')
