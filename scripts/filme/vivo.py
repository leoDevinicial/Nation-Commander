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

# para onde cada um olha quando a tomada não diz (o mesmo de `gente.py`)
OLHAR = {'henderson': (2.4, -.9, 10), 'alarcon': (-2.4, -.3, 10), 'wufei': (2.2, -.2, 10), 'amanda': (-2.6, -.2, 10), 'karl': (3.0, -.1, 10)}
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


GRAU = 26.  # o globo de uma pessoa gira até uns 25 graus antes de a cabeça ir junto; além disso o branco do olho aparece
NG, NB = 7, 5


def poses(olhares=()):
    """Boca, sobrancelha e expressão. Olhos à parte (`olhos`): lá cada passo do caminho é uma imagem."""
    P = {f'm{i}{"eno"[j]}': boca(a, r) for i, a in enumerate(ABRE) for j, r in enumerate((-1, 0, 1)) if (i, j) != (0, 1)}
    P['f'] = {'jawOpen': .05, 'mouthRollLower': .42, **par('mouthUpperUp', .12, .10), **par('mouthLowerDown', -.1)}; P['p'] = {**par('mouthPress', .30), 'mouthRollUpper': .10, 'mouthRollLower': .12}
    P['s'] = {'browInnerUp': .30, **par('browOuterUp', .20, .30), **par('eyeWide', .05)}; P['t'] = {**par('browDown', .34, .42), **par('eyeSquint', .16, .20)}
    P['c'] = {**par('mouthSmile', .34, .26), **par('cheekSquint', .34, .28), **par('eyeSquint', .12, .10), **par('mouthDimple', .08)}  # sorriso que chega ao olho
    P['d'] = {'browInnerUp': .62, **par('browDown', .10), **par('mouthFrown', .20, .16), **par('eyeSquint', .20, .16), 'mouthShrugLower': .14, **par('mouthPress', .10)}  # segurar o choro
    return P


def olhos(olhar, olhares, eixo_olho):
    """{nome: (alvo do olhar, unidades)}: o caminho até cada olhar em NG passos com a pálpebra junto, e o piscar em NB passos (do olhar de descanso e do de chegada)."""
    c = np.array(eixo_olho, float); d0 = un(np.array(olhar or (0, 0, 12), float) - c); P = {}
    for i in range(1, NB + 1):
        v = i / NB; P[f'b{i}'] = (None, {**par('eyeBlink', v, v * .98), **par('browDown', .05 * v)})
    for k, (al, _) in enumerate(olhares):
        d1 = un(np.array(al, float) - c); ang = np.degrees(np.arccos(np.clip(d0 @ d1, -1, 1))); u1 = min(1., GRAU / max(ang, 1e-3)); fim = {}
        for i in range(1, NG + 1):
            u = u1 * i / NG; d = un(d0 * (1 - u) + d1 * u); baixa = np.degrees(np.arcsin(d0[1]) - np.arcsin(d[1])); L = {**par('eyeLookDown', max(0, baixa) / 30.), **par('eyeBlink', .0095 * baixa)} if baixa > 0 else {**par('eyeLookDown', baixa / 34.), **par('eyeBlink', .0045 * baixa), **par('eyeWide', -.004 * baixa)}
            P[f'g{k}{i}'] = (tuple(c + d * 12), L); fim = L
        for i in (1, 2):
            v = i / 3; r = 1 - fim.get('eyeBlinkLeft', 0); P[f'q{k}{i}'] = (tuple(c + d * 12), {q: w * (1 - v) if 'LookDown' in q or 'Wide' in q else w + r * v for q, w in fim.items()})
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

    def folga(self, D, al):
        """A pálpebra passa por cima do olho, com a córnea na frente do olhar: sem isto o vidro fura a pele."""
        D = D.copy(); X = self.X0[self.ids] + D[self.ids]; mexeu = np.clip((np.linalg.norm(D[self.ids], axis=1) - .003) / .010, 0, 1)
        for c in {tuple(c) for _, c in self.olhos}:
            R = next(b[3] for b in bolas(self.X0) if abs(b[0] - c[0]) < 1e-6); r = X - np.array(c); q = np.linalg.norm(r, axis=1); u = r / (q[:, None] + 1e-9); g = un(np.array(al, float) - np.array(c)); t = np.arccos(np.clip(u @ g, -1, 1)); s = np.clip((.80 - t) / .55, 0, 1); alto = R * (1.004 + .060 * s * s * (3 - 2 * s)) + .013
            falta = np.where((q < R * 1.5) & (u[:, 2] > .1), np.clip(alto - q, 0, .06), 0) * mexeu; D[self.ids] += u * falta[:, None]
        return D

    def pose(self, c, al=None):
        D = self.desloca(c)
        if any(k.startswith('eye') for k in c):
            D = self.folga(D, al or self.descanso)
        d = D[self.ids]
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

    def caixa_olhos(self, w, h, folga):
        bpy.context.view_layer.update(); cena = bpy.context.scene; cam = cena.camera; M = self.eixo.matrix_world; q = np.min([np.linalg.norm((self.X0[self.ids] - np.array(c)) * (1, 1.05, 1), axis=1) for _, c in self.olhos], 0) < .30; a = np.array([(lambda r: (r.x * w, (1 - r.y) * h))(proj(cena, cam, M @ Vector(p))) for p in self.X0[self.ids[q]]]); x0, y0 = np.floor(a.min(0) - folga).astype(int); x1, y1 = np.ceil(a.max(0) + folga).astype(int); return [int(max(0, x0)), int(max(0, y0)), int(min(w, x1)), int(min(h, y1))]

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


def _tamanho(arq):
    with open(arq, 'rb') as f:
        c = f.read(24)
    return int.from_bytes(c[16:20], 'big'), int.from_bytes(c[20:24], 'big')


def _posicoes(arq, w, h, v):
    """Ponto (no corpo) e dono de cada pixel: 0 fundo, 1 pele e pelo, 2 dente e gengiva de baixo, 3 língua, 4 dente de cima, 5 roupa, 6 olho."""
    import OpenEXR
    s = bpy.context.scene; vl = bpy.context.view_layer; antes = (s.cycles.samples, s.cycles.use_denoising, s.render.image_settings.file_format, s.camera.data.dof.use_dof); vl.use_pass_position = vl.use_pass_object_index = True; n = v.nome
    for o in bpy.data.objects:
        q = o.name; pai = o.parent == v.eixo; o.pass_index = 0 if not pai else 2 if q in (n + '-dentesl', n + '-dentesgengiva.001') else 3 if q == n + '-lingua' else 4 if '-dentes' in q else 6 if '-olho' in q else 1 if q.startswith(n + '-') or q.startswith('gotas') else 5
    s.cycles.samples = 1; s.cycles.use_denoising = False; s.camera.data.dof.use_dof = False; s.render.use_border = False; s.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; s.render.image_settings.color_depth = '32'; s.render.filepath = arq; bpy.ops.render.render(write_still=True)
    s.cycles.samples, s.cycles.use_denoising, s.render.image_settings.file_format, s.camera.data.dof.use_dof = antes; s.render.image_settings.color_depth = '8'; vl.use_pass_position = vl.use_pass_object_index = False
    f = OpenEXR.File(arq); c = {k: q.pixels for p in f.parts for k, q in p.channels.items()}; os.remove(arq); pega = lambda t: next(q for k, q in c.items() if k.endswith(t))
    if any(k.endswith('Position') for k in c):
        pos = pega('Position')
    else:
        pos = np.stack([pega('Position.' + a) for a in 'XYZ'], -1)
    dono = pega('IndexOB.X') if any(k.endswith('IndexOB.X') for k in c) else pega('Object Index.X'); M = np.array(v.eixo.matrix_world.inverted()); return (pos.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]).reshape(h, w, 3).astype(np.float32), np.round(dono).astype(np.uint8).reshape(h, w)


def campos(d, v, P, info, w, h):
    """O caminho de cada pixel: quanto ele anda na imagem em cada pose, com a cabeça que gira e o tronco que respira. É o que faz mover em vez de fundir."""
    from scipy.ndimage import distance_transform_edt, gaussian_filter
    s = bpy.context.scene; cam = s.camera; bpy.context.view_layer.update(); mw = np.array(v.eixo.matrix_world); dg = bpy.context.evaluated_depsgraph_get(); C = np.array(cam.calc_matrix_camera(dg, x=w, y=h)) @ np.array(cam.matrix_world.inverted()) @ mw
    def pj(p):
        q = p @ C[:3, :3].T + C[:3, 3]; k = p @ C[3, :3] + C[3, 3]; return np.stack([(q[:, 0] / k * .5 + .5) * w, (.5 - q[:, 1] / k * .5) * h], -1)
    sai = {}
    # 1. repouso: expressões, cabeça e tronco
    v.pose({}); v.olha(None); pos, dono = _posicoes(d + '/pos.exr', w, h, v); m = dono > 0; p = pos[m].astype(float); q0 = pj(p); X = v.X0[v.ids]; kd = cKDTree(X)
    def pesos_(kd, p, corte):
        dd, i = kd.query(p, k=3); k = 1 / (dd + 1e-4) ** 2; return i, (k / k.sum(1, keepdims=True)) * np.clip((corte - dd[:, :1]) / (corte * .6), 0, 1)
    i, k = pesos_(kd, p, .5); rosto = np.isin(dono[m], (1, 6))
    def cheio(f):
        """Espalha o caminho para fora da silhueta, sumindo aos poucos: o fundo desfocado acompanha a beira em vez de rasgar."""
        F = np.zeros((h, w, 2), np.float32); F[m] = f; dt, (iy, ix) = distance_transform_edt(~m, return_indices=True); G = F[iy, ix]; G = np.where(m[..., None], F, G * np.exp(-(dt / (w * .035)) ** 2)[..., None]); return np.stack([gaussian_filter(G[..., 0], 1.6), gaussian_filter(G[..., 1], 1.6)], -1)
    zero = v.desloca({})
    for n in 'std' + 'c':
        D = (v.desloca(P[n]) - zero)[v.ids]; sai['e_' + n] = cheio(np.where(rosto[:, None], pj(p + (D[i] * k[..., None]).sum(1)) - q0, 0)).astype(np.float16)
    y = p[:, 1]; gola = -1.5; pe = np.array([0, -1.75, -1.15]); wc = np.clip((y - (gola - .45)) / 1.0, 0, 1); wc = wc * wc * (3 - 2 * wc); roupa = dono[m] == 5; wc = np.where(roupa, wc * .35, wc)[:, None]; a = np.radians(4.)
    def gira(q, eixo, ang):
        c, s_ = np.cos(ang), np.sin(ang); i1, i2 = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[eixo]; r = q.copy(); r[:, i1] = c * q[:, i1] - s_ * q[:, i2]; r[:, i2] = s_ * q[:, i1] + c * q[:, i2]; return r
    for n, e in (('nod', 'x'), ('vira', 'y'), ('tomba', 'z')):
        sai['c_' + n] = cheio(pj(p + wc * (pe + gira(p - pe, e, a) - p)) - q0).astype(np.float16)
    base = np.array([0, -6., -1.]); pt = np.clip((y + 6) / 4., 0, 1)[:, None]
    sai['t_frente'] = cheio(pj(base + gira(p - base, 'x', np.radians(2.))) - q0).astype(np.float16); sai['t_lado'] = cheio(pj(base + gira(p - base, 'z', np.radians(1.6))) - q0).astype(np.float16); sai['t_vira'] = cheio(pj(gira(p - (0, 0, -1.2), 'y', np.radians(4.)) + (0, 0, -1.2)) - q0).astype(np.float16)
    peito = np.clip((-1.2 - y) / 1.6, 0, 1); omb = np.clip((np.abs(p[:, 0]) - .6) / 1.2, 0, 1) * np.clip((-1.1 - y) / .8, 0, 1); f = np.zeros_like(p); f[:, 1] = .035 + .05 * omb; f[:, 2] = .06 * peito; sai['t_ar'] = cheio(pj(p + f) - q0).astype(np.float16); f = np.zeros_like(p); f[:, 1] = .20 * omb; sai['t_ombro'] = cheio(pj(p + f) - q0).astype(np.float16)
    # 2. boca: a referência é a boca meio aberta, a única em que lábio, dente e língua existem ao mesmo tempo
    if 'm2n' in P:
        cx = np.array([info['pedacos'][n] for n in info['pedacos'] if n[0] in 'mfp']); x0, y0, x1, y1 = [int(t) for t in (*cx[:, :2].min(0), *cx[:, 2:].max(0))]; info['boca_caixa'] = [x0, y0, x1, y1]; v.pose(P['m2n']); pos, dono = _posicoes(d + '/pos.exr', w, h, v); pos, dono = pos[y0:y1, x0:x1], dono[y0:y1, x0:x1]; D2 = v.desloca(P['m2n']); X2 = v.X0 + D2; m = (dono > 0) & (dono != 5); p = pos[m].astype(float); q0 = pj(p); dn = dono[m]; i, k = pesos_(cKDTree(X2[v.ids]), p, .5); il, kl = pesos_(cKDTree(X2[v.lids]), p, 9.)
        todas = {'m0n': {}, **{n: c for n, c in P.items() if n[0] in 'mfp'}}; volta = rigido(X2[v.baixo], v.X0[v.baixo])
        for n, c in todas.items():
            D = v.desloca(c); f = ((D - D2)[v.ids][i] * k[..., None]).sum(1); b = dn == 2
            if b.any():
                f[b] = rigido(v.X0[v.baixo], v.X0[v.baixo] + D[v.baixo])(volta(p[b])) - p[b]
            b = dn == 3
            if b.any():
                f[b] = ((D - D2)[v.lids][il[b]] * kl[b][..., None]).sum(1)
            f[dn == 4] = 0; F = np.zeros((*m.shape, 2), np.float32); F[m] = pj(p + f) - q0; iy, ix = distance_transform_edt(~m, return_indices=True)[1]; F = F[iy, ix]; sai['b_' + n] = np.stack([gaussian_filter(F[..., 0], 1.1), gaussian_filter(F[..., 1], 1.1)], -1).astype(np.float16)
    np.savez(d + '/campos.npz', **sai)


def tomada(nome, quem, P, w=1400, amostras=26, exp=.25, extra=None, olhar=None, olhares=(), fala=True, saida='.', am_pedaco=10):
    """Base + pedaços de uma tomada já montada (luz e câmera prontas). `olhares`: [(alvo, unidades)]."""
    import time
    h = int(round(w / 2.39 / 2)) * 2; t0 = time.time(); prepara(w, h, amostras, exp, int(os.environ.get('FIOS', 0)) or None); s = bpy.context.scene; d = f'{saida}/{nome}'; os.makedirs(d, exist_ok=True); v = Vivo(quem, P, extra); v.descanso = olhar or OLHAR[quem]; v.pose({}); v.olha(olhar); s.render.use_border = False
    s.render.filepath = f'{d}/base.png'; so = os.environ.get('PEDACOS', '').split(',') if os.environ.get('PEDACOS') else None; so or bpy.ops.render.render(write_still=True); print(nome, 'base', round(time.time() - t0), 's', flush=True)
    if os.environ.get('SO_BASE'):
        return
    info = dict(w=w, h=h, pedacos={}, versao=2)
    # onde está a cabeça, para o balanço
    q = [proj(s, s.camera, v.eixo.matrix_world @ Vector(p)) for p in ((0, 0, 1), (0, 1.1, 0), (0, -1.3, .3), (0, -1.7, 0))]; info['cabeca'] = [[p.x * w, (1 - p.y) * h] for p in q]
    v.pose({}); todas = {k: (None, c) for k, c in poses().items() if fala or k[0] in 'stcd'}; todas.update(olhos(olhar or OLHAR[quem], olhares, np.mean([c for _, c in v.olhos], 0)))
    if so:
        velho = json.load(open(f'{d}/info.json')); info = {**velho, 'pedacos': {k: q for k, q in velho['pedacos'].items() if k in todas and (k[0] != 'b' or velho.get('versao') == 2)}}; todas = {k: c for k, c in todas.items() if (k not in info['pedacos'] if so == ['novos'] else k in so)}
    info['versao'] = 2; zero = v.desloca({}); s.cycles.samples = am_pedaco
    for k, (al, c) in todas.items():
        D = v.desloca(c); x0, y0, x1, y1 = v.caixa_olhos(w, h, 16) if k[0] in 'bgq' else v.caixa([zero, D], w, h, 14); s.render.use_border = s.render.use_crop_to_border = True; s.render.border_min_x, s.render.border_max_x = x0 / w, x1 / w; s.render.border_min_y, s.render.border_max_y = 1 - y1 / h, 1 - y0 / h
        v.pose(c, al); v.olha(al or olhar); s.render.filepath = f'{d}/{k}.png'; bpy.ops.render.render(write_still=True); info['pedacos'][k] = [x0, y0, x1, y1]
        if _tamanho(s.render.filepath) != (x1 - x0, y1 - y0):  # o primeiro recorte às vezes sai com o quadro inteiro
            bpy.ops.render.render(write_still=True)
    json.dump(info, open(f'{d}/info.json', 'w')); campos(d, v, poses() if fala else {k: c for k, c in poses().items() if k[0] in 'stcd'}, info, w, h); json.dump(info, open(f'{d}/info.json', 'w')); print(nome, 'pronta', round(time.time() - t0), 's', flush=True)
