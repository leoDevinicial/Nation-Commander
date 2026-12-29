"""Rosto vivo sem renderizar o filme quadro a quadro: a tomada sai inteira uma vez e, por cima, só os pedaços que mexem (boca em 5 aberturas x 3 larguras, pálpebra,
olhar, sobrancelha), com a mesma luz e a mesma câmera. A montagem (`montagem.py`) escolhe e mistura os pedaços pelo som de cada fala. Nada é deformado na imagem do rosto."""
import json, os
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view as proj
from mathutils import Vector
from scipy.spatial import cKDTree
from pessoa import CORPO, F, bolas, forma, un
from dentes import rigido
from malha import alvo

ABRE = (0., .22, .45, .72, 1.)
par = lambda n, a, b=None: {n + 'Left': a, n + 'Right': a if b is None else b}
LARGA = {**par('mouthStretch', .16, .12), **par('mouthSmile', .07, .05), **par('mouthLowerDown', .16), **par('mouthUpperUp', .07)}
REDONDA = {'mouthFunnel': .34, 'mouthPucker': .30}


def boca(a, r, forca=.30):
    """Fala de gente: mandíbula contida, lábio de baixo descobrindo os dentes de baixo."""
    c = {'jawOpen': forca * a, **{k: v * a * .55 for k, v in par('mouthLowerDown', .30, .24).items()}, **{k: v * a * .5 for k, v in par('mouthUpperUp', .10, .14).items()}}
    for k, v in (LARGA if r < 0 else REDONDA).items():
        c[k] = c.get(k, 0) + v * abs(r)
    return c


def poses(olhares=()):
    P = {f'm{i}{"eno"[j]}': boca(a, r) for i, a in enumerate(ABRE) for j, r in enumerate((-1, 0, 1)) if (i, j) != (0, 1)}
    P['f'] = {'jawOpen': .05, 'mouthRollLower': .42, **par('mouthUpperUp', .12, .10), **par('mouthLowerDown', -.1)}; P['p'] = {**par('mouthPress', .30), 'mouthRollUpper': .10, 'mouthRollLower': .12}
    for k, v in (('b1', .35), ('b2', .72), ('b3', 1.)):
        P[k] = {**par('eyeBlink', v, v * .97), **par('browDown', .06 * v)}
    P['s'] = {'browInnerUp': .30, **par('browOuterUp', .20, .30), **par('eyeWide', .05)}; P['t'] = {**par('browDown', .34, .42), **par('eyeSquint', .16, .20)}
    for k, (al, c) in enumerate(olhares):
        P[f'o{k}'] = c
    return P


class Vivo:
    def __init__(self, nome, P, extra=None):
        self.nome, self.P, self.base = nome, P, {**P.get('cara', {}), **(extra or {})}; self.X0 = forma(P); self.obs = {}
        fs = [tuple(i for i, _ in f) for f in CORPO]; ve = [f for f in fs if min(self.X0[i, 1] for i in f) > -1.95 and max(abs(self.X0[i, 0]) for i in f) < 1.35]; self.ids = np.array(sorted({i for f in ve for i in f})); self.lids = np.array(sorted({i for f in F['helper-tongue'] for i, _ in f}))
        self.baixo = np.array(sorted({i for f in F['helper-lower-teeth'] for i, _ in f})); kd = cKDTree(self.X0[self.ids])
        for o in bpy.data.objects:
            n = o.name
            if n == nome + '-pele' or n == nome + '-lingua':
                self.obs[o] = ('malha', self.le(o), None)
            elif n in (nome + '-dentesl', nome + '-dentesgengiva.001'):
                self.obs[o] = ('osso', self.le(o), None)
            elif any(n == nome + '-' + s for s in ('sobr', 'cil', 'barba', 'barbona', 'bigode', 'penugem')):
                p = self.le(o); of = np.zeros(len(o.data.curves) + 1, np.int32); o.data.curve_offset_data.foreach_get('value', of); d, i = kd.query(p[of[:-1]], k=3); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True); dono = np.repeat(np.arange(len(of) - 1), np.diff(of)); self.obs[o] = ('fio', p, (i[dono], w[dono]))
            elif n.startswith('gotas'):
                p = self.le(o); m = p.reshape(-1, 84, 3).mean(1); d, i = kd.query(m, k=3); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True); self.obs[o] = ('fio', p, (np.repeat(i, 84, 0), np.repeat(w, 84, 0)))
        self.olhos = [(o, bolas(self.X0)[int(o.name.split('-olho')[1][0])][:3]) for o in bpy.data.objects if o.name.startswith(nome + '-olho')]; self.giro0 = {o: o.rotation_quaternion.copy() for o, _ in self.olhos}
        self.eixo = bpy.data.objects[nome]

    def le(self, o):
        d = o.data; a = d.attributes['position'].data; p = np.zeros(3 * len(a), np.float32); a.foreach_get('vector', p); return p.reshape(-1, 3)

    def desloca(self, c):
        soma = dict(self.base)
        for k, v in c.items():
            soma[k] = soma.get(k, 0) + v
        D = forma(self.P, soma) - self.X0; return D - np.median(D[self.ids], 0)  # `forma` centra pelos olhos: o olhar para baixo não pode levantar a cabeça

    def pose(self, c):
        D = self.desloca(c); d = D[self.ids]
        for o, (t, p, w) in self.obs.items():
            if t == 'malha':
                q = p + (d if o.name.endswith('pele') else D[self.lids])
            elif t == 'osso':
                q = rigido(self.X0[self.baixo], self.X0[self.baixo] + D[self.baixo])(p)
            else:
                q = p + (d[w[0]] * w[1][..., None]).sum(1)
            o.data.attributes['position'].data.foreach_set('vector', np.asarray(q, np.float32).ravel()); o.data.update_tag()
            if t != 'fio' and hasattr(o.data, 'update'):
                o.data.update()
        return D

    def olha(self, al):
        for o, c in self.olhos:
            o.rotation_quaternion = self.giro0[o] if al is None else Vector((0, 0, 1)).rotation_difference(Vector(un(np.array(al, float) - np.array(c))))

    def caixa(self, Ds, w, h, folga):
        """Retângulo da imagem que contém tudo o que se mexe."""
        cena = bpy.context.scene; cam = cena.camera; M = self.eixo.matrix_world; mexe = np.max([np.linalg.norm(D[self.ids], axis=1) for D in Ds], 0) > .007; pts = []
        if mexe.sum() < 40:  # só o globo gira: a caixa são os dois olhos
            mexe = np.min([np.linalg.norm(self.X0[self.ids] - np.array(c), axis=1) for _, c in self.olhos], 0) < .30
        for D in Ds:
            for p in (self.X0 + D)[self.ids[mexe]][::3]:
                q = proj(cena, cam, M @ Vector(p)); pts.append((q.x * w, (1 - q.y) * h))
        a = np.array(pts); x0, y0 = np.floor(a.min(0) - folga).astype(int); x1, y1 = np.ceil(a.max(0) + folga).astype(int); return [int(max(0, x0)), int(max(0, y0)), int(min(w, x1)), int(min(h, y1))]


def prepara(w, h, amostras, exp, fios=None):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = amostras; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 7; c.transparent_max_bounces = 14; c.sample_clamp_indirect = 4; c.caustics_refractive = c.caustics_reflective = False
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = exp; s.render.image_settings.file_format = 'PNG'; s.render.use_persistent_data = True; s.cycles_curves.shape = 'RIBBONS'
    if fios:
        s.render.threads_mode = 'FIXED'; s.render.threads = fios


def tomada(nome, quem, P, w=1400, amostras=26, exp=.25, extra=None, olhar=None, olhares=(), fala=True, saida='.', am_pedaco=10):
    """Base + pedaços de uma tomada já montada (luz e câmera prontas). `olhares`: [(alvo, unidades)]."""
    import time
    h = int(round(w / 2.39 / 2)) * 2; t0 = time.time(); prepara(w, h, amostras, exp, int(os.environ.get('FIOS', 0)) or None); s = bpy.context.scene; d = f'{saida}/{nome}'; os.makedirs(d, exist_ok=True); v = Vivo(quem, P, extra); v.pose({}); v.olha(olhar); s.render.use_border = False
    s.render.filepath = f'{d}/base.png'; so = os.environ.get('PEDACOS', '').split(',') if os.environ.get('PEDACOS') else None; so or bpy.ops.render.render(write_still=True); print(nome, 'base', round(time.time() - t0), 's', flush=True)
    if os.environ.get('SO_BASE'):
        return
    info = dict(w=w, h=h, pedacos={})
    # onde está a cabeça, para o balanço
    q = [proj(s, s.camera, v.eixo.matrix_world @ Vector(p)) for p in ((0, 0, 1), (0, 1.1, 0), (0, -1.3, .3), (0, -1.7, 0))]; info['cabeca'] = [[p.x * w, (1 - p.y) * h] for p in q]
    todas = poses(olhares) if fala else {k: c for k, c in poses(olhares).items() if k[0] in 'bost'}
    if so:
        info = json.load(open(f'{d}/info.json')); todas = {k: c for k, c in todas.items() if k in so}
    zero = v.desloca({}); s.cycles.samples = am_pedaco
    for k, c in todas.items():
        D = v.desloca(c); x0, y0, x1, y1 = v.caixa([zero, D], w, h, 14 if k[0] != 'o' else 20); s.render.use_border = s.render.use_crop_to_border = True; s.render.border_min_x, s.render.border_max_x = x0 / w, x1 / w; s.render.border_min_y, s.render.border_max_y = 1 - y1 / h, 1 - y0 / h
        v.pose(c); v.olha(olhares[int(k[1])][0] if k[0] == 'o' else olhar); s.render.filepath = f'{d}/{k}.png'; bpy.ops.render.render(write_still=True); info['pedacos'][k] = [x0, y0, x1, y1]
    json.dump(info, open(f'{d}/info.json', 'w')); print(nome, 'pronta', round(time.time() - t0), 's', flush=True)
