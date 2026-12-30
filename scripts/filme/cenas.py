"""As tomadas do filme (docs/FILME.md), cada uma com o cenário, a luz e a câmera. Uso: python cenas.py tomada[,tomada] [largura] [amostras]
FILME_CACHE guarda as pessoas montadas (`gente.py`, `provas.py`); cada tomada vira uma pasta em FILME_SAIDA/tomadas, com a imagem inteira e os pedaços vivos (`vivo.py`)."""
import json, os, sys
import numpy as np
from pessoa import CACHE, bpy, camera, no, simples
from mathutils import Vector
import cenarios as ce, cozinha as cz, fardas, provas as pr
from bronzes import bronze
from elenco import ELENCO
from vivo import _tamanho as _tam, par, prepara, tomada

SAIDA = os.environ.get('FILME_SAIDA', CACHE) + '/tomadas'; W = int(sys.argv[2]) if len(sys.argv) > 2 else 1400; AM = int(sys.argv[3]) if len(sys.argv) > 3 else 26
area, mundo = pr.area, pr.mundo
Q = {'henderson': 'henderson', 'alarcon': 'alarcon', 'alarcon-civil': 'alarcon', 'alarcon-frente': 'alarcon', 'wufei': 'wufei', 'amanda': 'amanda', 'karl': 'karl'}
FICHA = {**par('eyeLookDown', .74), **par('eyeBlink', .20)}
BAIXO = {**par('eyeLookDown', .62), **par('eyeBlink', .16)}


def abre(blend, giro=0., incl=.02, tomba=0.):
    bpy.ops.wm.open_mainfile(filepath=f'{CACHE}/{blend}.blend'); q = Q[blend]; bpy.data.objects[q].rotation_euler = (np.pi / 2 + incl, tomba, giro); return q


def lugar(f, esc=9.5, onde=(0, 0, 0), giro=0., luz=1., espelha=False, so_malha=False):
    """Monta um cenário (scripts/rostos/cenarios.py, em metros, ou os do filme) e o põe no tamanho e no lugar da cena. Não traz a câmera dele."""
    antes = set(bpy.data.objects); w0 = bpy.context.scene.world; w = bpy.data.worlds.get('W') or bpy.data.worlds.new('W'); w.use_nodes = True; bpy.context.scene.world = w; f(); bpy.context.view_layer.update(); e = bpy.data.objects.new('lugar', None); bpy.context.scene.collection.objects.link(e)
    for o in set(bpy.data.objects) - antes - {e}:
        if o.type == 'CAMERA' or (so_malha and o.type == 'LIGHT'):
            bpy.data.objects.remove(o); continue
        if o.type == 'LIGHT':
            o.data.energy *= esc ** 2 * luz
        if o.parent is None:
            o.parent = e
    e.scale = (-esc if espelha else esc, esc, esc); e.location = onde; e.rotation_euler = (0, 0, giro); bpy.context.view_layer.update(); return e


def olho(p, w=4200, t=1.2, cor=(1, .97, .92)):
    pr.luz_de_olho(p, (0, 0, 0), w, t, cor)


def vai(nome, quem, **k):
    tomada(nome, Q[quem], ELENCO[Q[quem]], W, AM, saida=SAIDA, **k)


def parada(nome, exp=0., amostras=None):
    """Tomada sem rosto."""
    d = f'{SAIDA}/{nome}'; os.makedirs(d, exist_ok=True); h = int(round(W / 2.39 / 2)) * 2; prepara(W, h, amostras or AM + 6, exp, int(os.environ.get('FIOS', 0)) or None); bpy.context.scene.render.use_border = False; bpy.context.scene.render.filepath = f'{d}/base.png'; bpy.ops.render.render(write_still=True); json.dump(dict(w=W, h=h, pedacos={}), open(f'{d}/info.json', 'w')); print(nome, 'pronta', flush=True)


# ---- 1 e 8. cozinha
def coz_larga():
    abre('amanda', .42, .03, .02); cz.cozinha(); cz.luzes(); olho((-2.4, -13, 2.3)); camera((-1.6, -16.5, .12), (-1.75, 0, 0), 75, .22, (.05, -.12, 0)); vai('coz-larga', 'amanda', exp=.3, olhares=[((-1.2, -6, 6), BAIXO)])


def coz_perto():
    abre('amanda', .30, .03, .02); cz.cozinha(); cz.luzes(); olho((-2.4, -13, 2.3)); camera((.9, -13.5, 0), (-.62, 0, -.10), 86, .26, (.05, -.12, 0)); vai('coz-perto', 'amanda', exp=.25, extra={'mouthSmileLeft': .14, 'mouthSmileRight': .06, **par('cheekSquint', .10)}, olhares=[((-1.6, -5.5, 6), BAIXO)])


def coz_alarcon():
    abre('alarcon-civil', -.36, .05); lugar(cz.cozinha, 1., (4.5, 0, 1.4), espelha=True); cz.luzes((-5.5, -6.5, 6.5), 1050., 620.); area((9, 5, 4), (.40, .60, 1.), 420, 5); olho((2.6, -13, 2.4)); camera((-1.0, -14.5, -.1), (.85, 0, -.22), 80, .24, (-.05, -.12, 0)); vai('coz-alarcon', 'alarcon-civil', exp=.35, olhar=(2.2, -1.0, 9), olhares=[((1.0, -6.5, 6), BAIXO)])


def agua_mat():
    """Água: vidro para o olho, transparente para a sombra (o fundo não fica preto)."""
    m = bpy.data.materials.new('agua'); m.use_nodes = True; t = m.node_tree; L = t.links.new; t.nodes.remove(t.nodes['Principled BSDF']); g = no(t, 'BsdfGlass', IOR=1.333, Roughness=0.); tr = no(t, 'BsdfTransparent'); lp = no(t, 'LightPath'); mi = no(t, 'MixShader'); L(lp.outputs['Is Shadow Ray'], mi.inputs[0]); L(g.outputs[0], mi.inputs[1]); L(tr.outputs[0], mi.inputs[2]); L(mi.outputs[0], t.nodes['Material Output'].inputs['Surface']); return m


def filmada(nome, n, quadro, exp=0., amostras=14, corte=None, passo=1):
    """Tomada desenhada quadro a quadro. `corte`: só este pedaço da imagem muda (fração x0, y0, x1, y1). Retoma de onde parou."""
    d = f'{SAIDA}/{nome}'; os.makedirs(d, exist_ok=True); h = int(round(W / 2.39 / 2)) * 2; s = bpy.context.scene; so = [int(i) for i in os.environ['QUADROS'].split(',')] if os.environ.get('QUADROS') else range(0, n, passo); prepara(W, h, int(os.environ.get('AMOSTRAS', amostras)), exp); s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.adaptive_threshold = 5, 2, .06; s.render.use_border = False; quadro(0)
    if corte and not os.path.exists(d + '/base.png'):
        s.render.filepath = d + '/base.png'; bpy.ops.render.render(write_still=True)
    if corte:
        x0, y0, x1, y1 = [int(round(a)) for a in np.array(corte) * (W, h, W, h)]; s.render.use_border = s.render.use_crop_to_border = True; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = x0 / W, x1 / W, 1 - y1 / h, 1 - y0 / h
    for i in so:
        f = f'{d}/q{i:03d}.png'
        if os.path.exists(f) and not os.environ.get('QUADROS'):
            continue
        quadro(i); s.render.filepath = f; bpy.ops.render.render(write_still=True)
        if corte and _tam(f) != (x1 - x0, y1 - y0):
            bpy.ops.render.render(write_still=True)
    json.dump(dict(w=W, h=h, pedacos={}, quadros=n, passo=passo, canto=[x0, y0] if corte else None), open(f'{d}/info.json', 'w')); print(nome, 'pronta', flush=True)


def _malha(nome, m):
    me = bpy.data.meshes.new(nome); me.materials.append(m); o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o); return o


def _troca(o, V, F_):
    m = o.data.materials[0]; velha = o.data; me = bpy.data.meshes.new(o.name); me.from_pydata([tuple(v) for v in V], [], F_); me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(F_)); o.data = me; bpy.data.meshes.remove(velha)


BICA = (-2.6, 15.0, -1.6)


def torneira():
    """A torneira que pinga, de muito perto e em câmera lenta: a gota pesa, afina no pescoço, arrebenta e cai tremendo. O movimento é o de `agua.gota`."""
    import agua
    from scipy.ndimage import gaussian_filter1d
    pr.zera(); cz.cozinha(); cz.luzes(); tx, y, z = BICA
    for o in list(bpy.data.objects):  # a torneira de fundo de cena sai; entra a de perto
        if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('latao') and abs(o.matrix_world.translation.x - tx) < 2.5:
            bpy.data.objects.remove(o)
    la = cz.mat('latao-velho', (.36, .25, .115), .26, 1., .010, 26., var=.6); cr = cz.mat('calcario', (.46, .44, .37), .8, rel=.02, esc=60.); R = .023
    cz.torno([(R * .9, .30), (R * .9, .012), (R, .0), (.031, -.001), (.0335, .003), (.034, .010), (.034, .050), (.040, .058), (.050, .062), (.054, .070), (.054, .092), (.050, .099), (.046, .104), (.046, .30), (.062, .34), (.062, .9), (R * .9, .9)], (tx, y, z), la, 128)
    cz.torno([(R, .0005), (.0305, -.0020), (.0338, .001), (.0345, .007), (.0338, .009)], (tx, y, z), cr, 96)
    luz = np.array([tx, y, z]); area(tuple(luz + (.9, -.5, .35)), (1, .76, .48), 5.0, .35, tuple(luz)); area(tuple(luz + (-1.1, .7, .1)), (.42, .62, 1.), 8., 1.0, tuple(luz + (0, 0, -.06))); area(tuple(luz + (.8, .9, -.3)), (.46, .64, 1.), 5., .4, tuple(luz + (0, 0, -.06)))
    d = np.array([-4.6, 3.6, -.10]); d /= np.linalg.norm(d); al = luz + (.035, .02, -.066); camera(tuple(al - d * 2.6), tuple(al), 190, .42, tuple(luz + (0, 0, -.06)))
    f = bpy.data.materials.new('azul-longe'); f.use_nodes = True; b = f.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (.10, .19, .36, 1); b.inputs['Emission Strength'].default_value = .30; e = cz.caixa(tuple(luz + d * 3.2 + (.55, .3, .25)), (.02, 1.3, 1.1), f, 0); e.rotation_euler = (0, 0, np.arctan2(d[1], d[0]))
    Q = agua.gota(antes=.75, depois=.20); ts = np.array([q[0] for q in Q]); n = 84; u = np.arange(n) / 24; S = lambda a, b: np.clip((u - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((u - a) / (b - a), 0, 1)); v = .021 + .40 * (1 - S(.2, 1.55)) + .020 * S(2.3, 3.2); t = np.cumsum(v) / 24; t -= np.interp(1.95, u, t); o = _malha('gota', agua_mat())
    def quadro(i):
        V, F_ = [], []; m = 64
        for zz, r in Q[int(np.argmin(abs(ts - t[i])))][1]:
            zz, r = np.array(zz) * 10, np.array(r) * 10; s = np.r_[0, np.cumsum(np.hypot(np.diff(zz), np.diff(r)))]; k = max(24, min(220, int(s[-1] / .0009))); q = np.linspace(0, s[-1], k); a, b = np.interp(q, s, zz), np.interp(q, s, r); f = np.pad(b, 8, 'reflect', reflect_type='odd'); g = np.pad(a, 8, 'reflect', reflect_type='odd'); b2, a2 = gaussian_filter1d(f, 2.2)[8:-8], gaussian_filter1d(g, 2.2)[8:-8]; b2[0], b2[-1], a2[0], a2[-1] = b[0], b[-1], a[0], a[-1]; b = np.maximum(b2, 0); a = a2; j0 = len(V)
            for h_, r_ in zip(a, b):
                V += [(tx + max(r_, 1e-6) * np.cos(p), y + max(r_, 1e-6) * np.sin(p), z - h_) for p in np.linspace(0, 2 * np.pi, m, endpoint=False)]
            F_ += [(j0 + e * m + c, j0 + e * m + (c + 1) % m, j0 + (e + 1) * m + (c + 1) % m, j0 + (e + 1) * m + c) for e in range(len(a) - 1) for c in range(m)]
        _troca(o, V, F_)
    filmada('torneira', n, quadro, .25, 24, (.30, .0, .72, 1.))


def bacia():
    """Onde a gota cai: bacia esmaltada com dois dedos de água, a janela azul no reflexo."""
    import agua
    pr.zera(); cz.cozinha(); cz.luzes(forca=260., azul=300.); x, y, z = BICA[0], BICA[1], -3.6; esm = cz.mat('esmalte-b', (.17, .175, .17), .16, rel=.004, esc=4., var=.3, coat=.6); bor = cz.mat('borda-b', (.030, .040, .070), .2, rel=.004, esc=6., coat=.6)
    cz.torno([(.001, -.52), (.80, -.52), (1.02, -.40), (1.25, .10), (1.30, .30), (1.38, .32), (1.42, .29)], (x, y, z), esm, 160); cz.torno([(1.42, .29), (1.40, .335), (1.35, .335), (1.32, .32)], (x, y, z), bor, 160)
    luz = np.array([x, y, z]); [area(tuple(luz + (-2.45 + i * .92, 3.0, 1.12 + k * .92)), (.40, .60, 1.), 3.8, .74, tuple(luz), 'SQUARE') for i in (0, 1) for k in (0, 1)]; area(tuple(luz + (3, -2.5, 3.2)), (1, .74, .46), 46, 1.0, tuple(luz)); d = np.array([-.50, .80, -.44]); d /= np.linalg.norm(d); camera(tuple(luz + (-.02, .02, -.01) - d * 4.2), tuple(luz + (-.05, .06, .0)), 128, .9, tuple(luz + (0, -.02, 0)))
    n = 62; u = np.arange(n) / 24; q = np.clip((u - .1) / 1.1, 0, 1); v = .040 + .15 * q * q * (3 - 2 * q); t = np.cumsum(v) / 24; t -= np.interp(.17, u, t); r = np.r_[np.linspace(0, .030, 110), np.linspace(.0304, .118, 200)[1:]]; E, D = agua.anel(t, r); m = 200; w = _malha('agua', agua_mat()); g = _malha('gota', w.data.materials[0]); me = g.data; beira = 1 - np.clip((r - .10) / .017, 0, 1)
    import bmesh
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=48, v_segments=32, radius=.025); b.to_mesh(me); b.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); g.scale = (.96, .96, 1.06)
    F_ = [(i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(len(r) - 1) for j in range(m)]; c, s_ = np.cos(np.linspace(0, 2 * np.pi, m, endpoint=False)), np.sin(np.linspace(0, 2 * np.pi, m, endpoint=False)); sc = bpy.context.scene
    def quadro(i):
        R_ = np.maximum.accumulate((r + D[i] * beira) * 10); H = E[i] * beira * 10; R_[0] = 1e-5; V = np.stack([x + np.outer(R_, c), y + np.outer(R_, s_), z + np.repeat(H[:, None], m, 1)], -1).reshape(-1, 3); _troca(w, V, F_); g.animation_data_clear(); cai = lambda q: z + .02 - q * 1.55 * 10; g.hide_render = t[i] > .0015
        if t[i] < .004:  # ainda no ar: rastro do próprio movimento
            for f, dt in ((0, -v[i] / 48), (2, v[i] / 48)):
                g.location = (x, y, cai(t[i] + dt)); g.keyframe_insert('location', frame=f)
            sc.frame_set(1); sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = 1.
        else:
            sc.render.use_motion_blur = False
    filmada('bacia', n, quadro, .15, 18)


def borracha():
    """A peça nova em cima da mesa: ela não trocou."""
    import mesa as ms
    pr.zera(); ms.mesa(); bo = cz.mat('borracha', (.022, .021, .020), .55, rel=.02, esc=6., var=.3)
    from pessoa import CACHE as _
    v, f = fardas.torno([(.32, 0), (.78, 0), (.85, .06), (.85, .26), (.78, .32), (.32, .32), (.27, .26), (.27, .06), (.32, 0)], 0, 0, 0, n=96); o = fardas.objeto('borracha', np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), f); o.data.materials.append(bo); o.data.polygons.foreach_set('use_smooth', [True] * len(f)); o.location = (0, 0, .02)
    esm, az = cz.mat('esmalte', (.50, .49, .43), .16, esc=.5, var=.3, coat=.5), cz.mat('azul', (.03, .05, .11), .2, coat=.5); c = (5.6, 9.5, 0); cz.torno([(.001, .05), (3.4, .05), (3.75, .4), (3.95, 7.2)], c, esm, 96); cz.torno([(3.95, 7.2), (4.12, 7.32), (4.1, 7.5), (3.9, 7.5), (3.8, 7.2), (3.6, .6), (.001, .5)], c, az, 96)
    area((22, 24, 46), (1, .67, .36), 30000, 9); area((-60, 55, 28), (.40, .60, 1.), 90000, 45, forma='SQUARE'); mundo((.010, .012, .016)); camera((-3.6, -13.5, 6.8), (1.25, .9, .30), 82, .13, (0, -.7, .3)); parada('borracha', -.2)


def medalhoes():
    """Aberto e fechado na cozinha; aberto no frio do caminhão; fechado e molhado na trincheira."""
    import shutil
    for n, ang in (('med-aberto', 118.), ('med-fechado', 0.)):
        d = f'{SAIDA}/{n}'; os.makedirs(d, exist_ok=True); pr.SAIDA = os.environ['FILME_SAIDA']; pr.medalhao(ang, W, AM); shutil.copy(f'{pr.SAIDA}/{"aberto" if ang > 10 else "fechado"}.png', d + '/base.png'); json.dump(dict(w=W, h=int(W / 2.39), pedacos={}), open(d + '/info.json', 'w'))


def med_molhado():
    """A foto que a chuva alcança: madeira do parapeito, luz de noite."""
    import medalhao as md, mesa as ms
    pr.zera(); ms.mesa(); e = md.medalhao(os.environ['FILME_SAIDA'] + '/foto.png', 118.); e.location = (0, 0, .31); e.rotation_euler = (0, 0, -.12); bpy.context.view_layer.update(); r = np.random.default_rng(6)
    for m in bpy.data.materials:
        if m.name.startswith('tampo'):
            m.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = .9; m.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value = .06
    g = bpy.data.materials.new('agua'); g.use_nodes = True; b = g.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .02; b.inputs['IOR'].default_value = 1.333; b.inputs['Transmission Weight'].default_value = 1; bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); V, F = [], []
    for _ in range(420):
        x, y = r.normal(0, 3.4), r.normal(.4, 3.2); a = bpy.context.scene.ray_cast(dg, Vector((x, y, 9)), Vector((0, 0, -1)))
        if not a[0]:
            continue
        R = .03 + .15 * r.random() ** 2.5; k = len(V); nn, mm = 14, 6; N = a[2]; u = N.orthogonal().normalized(); w = N.cross(u); s = r.uniform(.8, 1.25)
        for i in range(mm + 1):
            t = i / mm * np.pi / 2
            for j in range(nn):
                q = 2 * np.pi * j / nn; V.append(a[1] + u * (R * s * np.cos(t) * np.cos(q)) + w * (R * np.cos(t) * np.sin(q)) + N * (R * .5 * np.sin(t) - .004))
        F += [(k + i * nn + j, k + i * nn + (j + 1) % nn, k + (i + 1) * nn + (j + 1) % nn, k + (i + 1) * nn + j) for i in range(mm) for j in range(nn)]
    o = fardas.objeto('gotas', V, F); o.data.materials.append(g); o.data.polygons.foreach_set('use_smooth', [True] * len(F)); o.visible_shadow = False
    area((-50, 60, 40), (.52, .68, 1.), 120000, 40, forma='SQUARE'); area((30, 30, 14), (1, .50, .20), 16000, 8); area((-10, -26, 26), (.6, .74, 1.), 7000, 14); mundo((.004, .006, .010)); camera((1.8, -14.5, 15.5), (-.75, .85, .3), 88, .07, (0, -.1, .28)); parada('med-molhado', .1)


# ---- mãos
def coz_mao():
    """Depois que ele sai: a mão dela na caneca que esfriou."""
    import mesa as ms
    from maos import Mao
    from roupa import pano
    pr.zera(); ms.mesa(); esm = cz.mat('esmalte-c', (.46, .455, .41), .2, rel=.004, esc=6., var=.35, coat=.5); bor = cz.mat('borda-c', (.020, .030, .055), .22, esc=8., coat=.5); caf = cz.mat('cafe', (.012, .006, .003), .04); z = .0
    cz.torno([(.001, .03), (.36, .03), (.41, .07), (.43, .14), (.435, .82), (.455, .85), (.45, .875), (.425, .87), (.41, .82), (.405, .12), (.001, .10)], (0, 0, z), esm, 128); cz.torno([(.436, .835), (.462, .85), (.455, .885), (.422, .88), (.418, .84)], (0, 0, z), bor, 128); cz.torno([(.001, .46), (.406, .46), (.412, .475)], (0, 0, z), caf, 96)
    v, f = fardas.tubo(fardas.curva([(-.42, -.10, z + .70), (-.66, -.20, z + .72), (-.76, -.24, z + .48), (-.64, -.20, z + .24), (-.42, -.10, z + .22)], 40), .045, 14); o = fardas.objeto('asa', v, f); o.data.materials.append(esm); o.data.polygons.foreach_set('use_smooth', [True] * len(f))
    m = Mao('amanda', 'r').monta(); m.manga(pano('trico-m', (.20, .115, .085), 'trico'), .50, .36, 5., 4, .07); m.manga(pano('algodao-m', (.36, .40, .42), 'algodao', (.17, .20, .24)), .36, .30, 1.2, 5, .02)
    area((-5, 6, 5), (.42, .62, 1.), 260, 3.5, (0, 0, .5), 'SQUARE'); area((3.4, -3.6, 4.6), (1, .74, .46), 210, 1.6, (.4, 0, .5)); area((-5, -5, 3), (.55, .70, 1.), 60, 3., (0, 0, .5)); mundo((.010, .012, .016)); camera((-3.0, -7.8, 4.3), (.22, .02, .42), 86, .24, (.30, -.25, .6))
    from maos import DEDOS
    onde, dd, pp = [.80, -.60, z + .46], (-.34, .94, .06), (-.94, -.34, 0.); fora = lambda P: np.where((P[:, 2] < z + .885) & (P[:, 2] > z), np.hypot(P[:, 0], P[:, 1]) - .452, 1.); PO = (58., -14., 2., 4.)
    while fora(m.pose(onde, dd, pp, (0, 4, 3), PO, 0., (-14, 4))).min() < 0:
        onde[0] += .01
    base, pol = m.agarra(fora, (0., 4., 3.), (75., 80., 50.), (PO, (58., 30., 40., 30.)), onde=onde, dedos=dd, palma=pp, abre=0., pulso=(-14, 4)); print('pegou', {k: np.round(v) for k, v in base.items()}, np.round(pol), 'folga', round(float(fora(m.pose(onde, dd, pp, base, pol, 0., (-14, 4))).min()), 3), flush=True)
    def quadro(k):
        t = k / 24; a = .5 - .5 * np.cos(np.clip((t - .5) / 1.3, 0, 1) * np.pi); b = .5 - .5 * np.cos(np.clip((t - 2.0) / 1.0, 0, 1) * np.pi); ar = np.sin(2 * np.pi * t * .24)
        D = {d: base[d] - np.array([5., 7, 4]) * (1 - a) * (.6 + .2 * i) for i, d in enumerate(DEDOS)}; m.poe((onde[0], onde[1] + .004 * ar, onde[2] + .006 * ar), (dd[0], dd[1], dd[2] + .008 * ar), pp, D, pol - np.array([0, 3 + 3 * np.sin(2.2 * t), 3, 0]) * (1 - .5 * a) - np.array([3., 0, 0, 0]) * b, 0., (-14, 4))
    filmada('coz-mao', 76, quadro, .25, 16, passo=3)


def carimbo():
    """A mão do Comandante carimba a ficha: sobe, desce com peso, pressiona e larga."""
    from maos import Mao
    from roupa import pano
    pr.zera(); z, _, _ = mesa_qg(); luzes_qg(.5); x, y, h = .6, -4.6, z + .11
    for o in list(bpy.data.objects):  # o carimbo pousado na mesa é o que ele está segurando
        if o.type == 'MESH' and abs(o.matrix_world.translation.x - 2.4) < .06 and abs(o.matrix_world.translation.y + 5.0) < .06:
            bpy.data.objects.remove(o)
    mad = cz.mat('cabo', (.10, .045, .020), .3, rel=.004, esc=10., var=.4, coat=.4); lat = cz.mat('latao-c', (.40, .27, .12), .32, 1., .004, 12.); bor = cz.mat('borracha-c', (.09, .015, .012), .7); e = bpy.data.objects.new('carimbo', None); bpy.context.scene.collection.objects.link(e); tin = cz.mat('tinta', (.13, .006, .006), .95, var=.7, esc=16.)
    for o in (cz.caixa((0, 0, .03), (.92, .50, .06), bor, .01), cz.caixa((0, 0, .13), (.96, .54, .14), lat, .03), cz.torno([(.001, .20), (.17, .20), (.18, .26), (.10, .36), (.085, .62), (.13, .84), (.20, 1.0), (.21, 1.12), (.15, 1.24), (.001, 1.28)], (0, 0, 0), mad, 64)):
        o.parent = e
    e.rotation_euler = (0, 0, .10); marca = [cz.caixa((x + a, y + b, h + .0015), (c, d, .001), tin, 0) for a, b, c, d in ((0, .20, .84, .028), (0, -.20, .84, .028), (-.41, 0, .028, .42), (.41, 0, .028, .42), (0, .04, .62, .075), (0, -.08, .44, .03))]
    m = Mao('henderson', 'r').monta(); m.manga(pano('sarja-m', (.070, .069, .054)), .62, .47, 5.5, 6, .06); m.manga(pano('camisa-m', (.30, .275, .21), 'camisa'), .46, .38, 1.2, 7, .03)
    area((x + 4, y - 4, z + 5), (1, .82, .58), 210, 1.4, (x, y, z)); area((x - 6, y + 4, z + 4), (.60, .76, 1.), 170, 3., (x, y, z)); camera((x + 7.4, y - 4.6, z + 4.6), (x + .15, y - .25, z + .80), 80, .22, (x + .3, y - .1, z + .8)); S = lambda a: np.clip(a, 0, 1) ** 2 * (3 - 2 * np.clip(a, 0, 1))
    def quadro(k):
        t = k / 24; cai = np.clip((t - .10) / .38, 0, 1) ** 2.2; vai_ = S((t - .86) / .75); alto = 1.45 * (1 - cai) + 1.7 * vai_; bate = np.exp(-max(0, t - .48) * 16) * .035 * np.sin(max(0, t - .48) * 60); px = .16 * (1 - cai) + .9 * vai_; a = .10 * (1 - cai) + .16 * vai_; p = np.array([x + px, y + .10 * (1 - cai) - .25 * vai_, h + alto + bate]); e.location = p; e.rotation_euler = (-.6 * a, a, .10); ap = 3 * S((t - .42) / .1) * (1 - S((t - .8) / .2))
        for q in marca:
            q.hide_render = t < .5
        m.poe(p + (.50, -.80, .80 - .1 * a), (-.20, .95, .10 - a), (-.95, -.22, -.12), {'index': (42 + ap, 74 + ap, 40), 'middle': (48 + ap, 80 + ap, 44), 'ring': (52 + ap, 80 + ap, 44), 'pinky': (55 + ap, 74 + ap, 42)}, (46, 6, 22, 34), 0., (-10, 6))
    filmada('carimbo', 40, quadro, .3, 16)


# ---- a chegada ao QG
def _garoa(m=None):
    m = bpy.data.materials.new('risco'); m.use_nodes = True; t = m.node_tree; t.nodes.remove(t.nodes['Principled BSDF']); a = no(t, 'BsdfTranslucent'); a.inputs[0].default_value = (.85, .9, 1, 1); d = no(t, 'BsdfDiffuse'); d.inputs[0].default_value = (.7, .8, .95, 1); s = no(t, 'AddShader'); tr = no(t, 'BsdfTransparent'); x = no(t, 'MixShader'); x.inputs[0].default_value = .30; t.links.new(a.outputs[0], s.inputs[0]); t.links.new(d.outputs[0], s.inputs[1]); t.links.new(tr.outputs[0], x.inputs[1]); t.links.new(s.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], t.nodes['Material Output'].inputs['Surface']); o = _malha('riscos', m); o.visible_shadow = o.visible_glossy = False; return o


def _chegada(nome, n, ini, cam, exp, am, pinga=2600):
    """O mesmo lugar e o mesmo passo, de dois pontos de vista. `cam(k)`: posição, alvo, lente, abertura e foco no quadro k."""
    import chegada as cg
    bpy.ops.wm.open_mainfile(filepath=CACHE + '/alarcon-civil.blend'); D = np.load(cg.ARQ); D = {k: D[k] for k in D.files}; H = cg.chuva_anel(n); eixo, poe = cg.boneco(D); troca = cg.fachada(H); garoa = _garoa(); area((0, 88.8, 33.6), (1, .68, .36), 9000, 1.6, (0, 78, 0)); area((-30, -10, 120), (.40, .56, 1.), 90000, 90, (0, 60, 0), 'SQUARE'); area((0, 94, 16), (1, .60, .28), 2600, 9, (0, 60, 2), 'SQUARE'); mundo((.016, .026, .046)); c = camera((0, 0, 10), (0, 90, 10), 50, 1., (0, 50, 10))
    def quadro(k):
        ps, al, mm, ab, fo = cam(k); c.location = ps; c.rotation_euler = (Vector(al) - Vector(ps)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = mm; c.data.dof.aperture_fstop = ab; c.data.dof.focus_distance = (Vector(fo) - Vector(ps)).length; poe(ini + k, 0., 38.); bpy.context.view_layer.update(); troca(k); _troca(garoa, *cg.riscos(k, c, pinga))
    filmada(nome, n, quadro, exp, am)


def chegada():
    """De costas, andando para a única luz da rua."""
    def cam(k):
        u = k / 24; y = -27. + 3.2 * u; return (6.4 - .15 * u, y, 7.4), (1.0, 60, 11.2), 44, .9, (0, 38 + 6 * u, 10)
    _chegada('chegada', 112, 12, cam, .9, 16)


def poca():
    """Rente ao chão: a garoa nas poças, a luz da porta tremendo nelas, e o passo que manca."""
    def cam(k):
        return (7.5, 24., 1.9), (-1.2, 60, 3.4), 60, .5, (0, 44, 1)
    _chegada('poca', 60, 0, cam, 1.0, 16, 900)


# ---- 2. QG
def mesa_qg():
    """A mesa do Comandante: couro gasto, fichas em pilhas, carimbo, e três bronzes segurando papel."""
    r = np.random.default_rng(7); mad = cz.mat('mogno', (.050, .022, .011), .32, rel=.012, esc=2.4, var=.4, coat=.35); cou = cz.mat('couro-mesa', (.020, .034, .024), .55, rel=.02, esc=9., var=.3); pap = cz.mat('papel', (.33, .28, .19), .9, rel=.004, esc=5., var=.12); esc = cz.mat('papel2', (.25, .20, .13), .9, rel=.004, esc=5., var=.12); lat = cz.mat('latao-m', (.40, .27, .12), .32, 1., .01, 6.); pre = cz.mat('preto-m', (.012, .012, .013), .3)
    z = -4.35; cz.caixa((-1.5, -4.6, z - .25), (15.5, 6.6, .5), mad, .08); cz.caixa((-1.5, -4.9, z + .005), (11.5, 4.4, .02), cou, .005); cz.caixa((-1.5, -7.6, z - 3.6), (14.8, .3, 6.6), mad, .05)
    def pilha(x, y, n, g, m=pap):
        for i in range(n):
            cz.caixa((x + r.normal() * .035, y + r.normal() * .035, z + .03 + i * .022), (2.1, 2.97, .018), m if i % 5 else esc, 0, g + r.normal() * .025)
        return z + .03 + n * .022
    B = [(-6.05, -3.5), (-4.15, -3.15), (-2.35, -3.4)]; H = [pilha(-6.1, -3.7, 11, .12), pilha(-4.2, -3.5, 7, -.16), pilha(-2.3, -3.7, 14, .07)]
    bronze('seaman', (*B[0], H[0]), 1.30, .35, (.19, .11, .052)); bronze('knight', (*B[1], H[1]), 1.12, -.55, (.22, .115, .045)); bronze('chad', (*B[2], H[2]), 1.42, .15, (.20, .118, .055)); pilha(.6, -4.6, 3, -.04); pilha(3.6, -3.6, 26, .2, esc)
    cz.torno([(.001, 0), (.42, 0), (.44, .05), (.44, .5), (.36, .62), (.20, .66), (.20, .80), (.001, .80)], (2.35, -2.9, z + .02), pre, 48); cz.torno([(.001, 0), (.30, 0), (.30, .10), (.12, .18), (.09, .55), (.17, .72), (.15, .92), (.001, .98)], (2.4, -5.0, z + .02), lat, 48)
    return z, B, H


def luzes_qg(k=1.):
    area((5.5, -7, 6), (1, .82, .60), 680 * k, 2.2, (0, 0, -.6)); area((-10, -3, 4), (.62, .76, 1.), 900 * k, 5, (0, 0, -.6)); area((1.5, 7, 6), (1, .74, .48), 520 * k, 2.4, (0, 0, .6)); area((-3.6, -1, 3.2), (1, .80, .55), 130 * k, 1.2, (-4.2, -3.4, -4)); mundo((.012, .013, .016))


def qg_larga():
    abre('henderson', .10, .02); lugar(ce.estado_maior, 9.5, (4, -2, -1.2)); mesa_qg(); luzes_qg(); olho((-2, -14, 2.6)); camera((-.6, -18.5, 2.5), (-1.7, 0, -1.75), 37, .10, (.05, -.12, 0)); vai('qg-larga', 'henderson', exp=.35, olhar=(1.4, -4.0, 9), extra=FICHA, olhares=[((-1.6, .6, 10), {})])


def qg_henderson():
    abre('henderson', .20, .0); lugar(ce.estado_maior, 9.5, (3, -2, -1.2)); luzes_qg(); olho((-2.4, -13, 2.6)); camera((-.4, -15.5, .15), (-.85, 0, -.10), 80, .24, (.05, -.12, 0)); vai('qg-henderson', 'henderson', exp=.3, olhar=(-2.0, .5, 10), olhares=[((-.6, -5.5, 6), BAIXO), ((-3.2, -3.4, 7), {**par('eyeLookDown', .40), **par('eyeBlink', .08)})])


def qg_alarcon():
    abre('alarcon-civil', -.24, .06); lugar(ce.estado_maior, 9.5, (16, -4, 1.4), luz=.8); area((-6.5, -7, 4), (1, .80, .56), 620, 2.4, (0, 0, -.6)); area((10, 2, 5), (.62, .76, 1.), 1100, 4, (0, 0, -.4)); area((-3, 7, 6), (1, .74, .48), 380, 2.4, (0, 0, .6)); mundo((.012, .013, .016)); olho((2.6, -13, 2.4))
    camera((.6, -15.5, .5), (.95, 0, -.20), 82, .24, (-.05, -.12, 0)); vai('qg-alarcon', 'alarcon-civil', exp=.3, olhar=(1.7, -1.6, 10), olhares=[((3.0, -4.8, 7), {**par('eyeLookDown', .5), **par('eyeBlink', .1)})])


def _bronze(k, nome, lado):
    abre('henderson', .10, .02); lugar(ce.estado_maior, 9.5, (4, -2, -1.2)); z, B, H = mesa_qg(); luzes_qg(); x, y = B[k]; b = H[k]; area((x + 2.4, y - 2.6, b + 2.6), (1, .84, .64), 20, .7, (x, y, b + .6)); area((x - 3, y + 1.5, b + 1.6), (.60, .75, 1.), 60, 1., (x, y, b + .7))
    camera((x + 1.1 * lado, y - 8.6, b + 1.7), (x + .62 * lado, y, b + .74), 96, .19, (x, y - .1, b + .85)); parada(nome, .3)


def patio():
    """Pátio de manhã nublada: lama, barracas, caminhões parados, tudo longe do foco."""
    r = np.random.default_rng(9); lama = cz.mat('lama', (.060, .046, .033), .5, rel=.25, esc=.5, var=.5, coat=.2); lon = cz.mat('lona-p', (.10, .095, .060), .9, rel=.05, esc=.8, var=.3); fer = cz.mat('ferro-p', (.035, .040, .026), .5, .2, .02, 2.); mad = cz.mat('madeira-p', (.12, .085, .052), .8, rel=.03, esc=1.5); vid = cz.mat('vidro-p', (.03, .035, .04), .1); nev = cz.mat('muro', (.105, .095, .080), .9, rel=.1, esc=.6)
    cz.caixa((0, 90, -17.5), (400, 300, .5), lama, 0); cz.caixa((0, 190, -4), (400, 4, 27), nev, 0)
    def prisma(x, y, l, p, h):
        v = [(x - l, y - p, -17), (x + l, y - p, -17), (x + l, y - p, -9), (x - l, y - p, -9), (x, y - p, -9 + h), (x - l, y + p, -17), (x + l, y + p, -17), (x + l, y + p, -9), (x - l, y + p, -9), (x, y + p, -9 + h)]; o = fardas.objeto('barraca', v, [(0, 1, 2, 4, 3), (5, 8, 9, 7, 6), (0, 3, 8, 5), (3, 4, 9, 8), (4, 2, 7, 9), (2, 1, 6, 7)]); o.data.materials.append(lon)
    for x, y in ((-62, 120), (-22, 128), (22, 124), (66, 130)):
        prisma(x, y, 15, 20, 13)
    import caminhao as cm
    cm.do_jogo(-32, 66, 152); cm.do_jogo(29, 74, 28)  # um de traseira e um de frente, meio de lado: dá para ver que é o caminhão do jogo
    for i in range(7):
        cz.caixa((-15 + 5.2 * i + r.normal() * .4, 27 + r.normal(), -14.95), (4.8, 4, 4.6), mad, .1, r.normal() * .06); i % 2 and cz.caixa((-14 + 5.2 * i, 27, -10.5), (4.6, 4, 4.2), mad, .1, .1)
    for x in (-48, -4, 47):
        cz.caixa((x, 100, 6), (.9, .9, 48), mad, 0)


def luzes_patio(lado=1):
    area((-14 * lado, -10, 16), (.86, .93, 1.), 4300, 10, (0, 0, -.5), 'SQUARE'); area((12 * lado, 6, 8), (.95, .97, 1.), 2600, 6, (0, 0, 0)); area((0, 40, 70), (.88, .94, 1.), 330000, 80, (0, 80, -17), 'SQUARE'); mundo((.12, .135, .15))


def cena_karl():
    abre('karl', -.16, .0, -.02); patio(); luzes_patio(1); olho((-2.6, -13, 2.8)); camera((-.9, -15.5, -.5), (.95, 0, -.22), 80, .20, (-.05, -.12, 0))


def pat_karl():
    cena_karl(); vai('pat-karl', 'karl', exp=-.55, olhar=(2.6, -.2, 10), extra={'mouthSmileLeft': -.12}, olhares=[((.6, -5.5, 6), BAIXO)])


def cena_alarcon():
    abre('alarcon', .22, .03); lugar(patio, 1., (9, 0, 0), espelha=True); luzes_patio(-1); olho((2.4, -13, 2.8)); camera((.8, -15.5, -.3), (-.85, 0, -.22), 80, .20, (.05, -.12, 0))


def pat_alarcon():
    cena_alarcon(); vai('pat-alarcon', 'alarcon', exp=-.55, olhar=(-2.6, -.3, 10), olhares=[((-.8, -6, 6), BAIXO)])


# a tropa atrás deles: ninguém em foco, ninguém de rosto à mostra
# quem passa atrás de cada um: (desempenho, quadro em que entra, onde, rumo). Poucos, cada um com o seu serviço; quem carrega peso anda, só corre quem vai leve
TROPA = {
    1: (('pega', 0, (-1.5, 31.5), 200), ('caixa1', -30, (27, 52), 262), ('trilha1', 6, (-14, 60), 97), ('latas1', 40, (-13, 46), 101), ('costas1', 78, (34, 66), 263), ('caixa2', 104, (-13, 55), 96), ('porte1', 138, (27, 50), 260), ('trilha2', 170, (-14, 63), 99), ('latas2', 196, (30, 56), 265), ('caixa1', 226, (-12, 49), 97), ('costas2', 250, (32, 62), 262)),
    2: (('pega', -20, (-3.5, 33), 160), ('trilha2', -26, (-13, 56), 98), ('caixa2', 4, (28, 50), 264), ('costas2', 46, (-14, 64), 97), ('latas2', 74, (28, 47), 259), ('trilha1', 112, (33, 65), 262), ('caixa1', 140, (-13, 53), 100), ('latas1', 178, (31, 60), 264), ('porte1', 204, (-12, 48), 96), ('costas1', 236, (33, 66), 262)),
    3: (('caixa1', -30, (-9.5, 24), 176), ('trilha1', -8, (12, 24), 187), ('latas1', 4, (-24, 14), 174), ('costas1', -26, (-44, 92), 97), ('porte1', -20, (-40, 60), 100), ('caixa2', -8, (38, 58), 258), ('trilha2', -2, (-23, -31), 97))}


def tropa(total=288, semente=1, aberto=False):
    """A companhia carregando os caminhões: caixas e latas de munição, fuzis buscados e levados, um que abaixa e confere o fuzil, outro que espera a ordem."""
    import soldados as so
    for i, (q, cedo, onde, rumo) in enumerate(TROPA[semente]):
        so.poe(f'corre{semente}-{i}', q, onde=onde, rumo=rumo, comeca=cedo, total=total, **({'para': 1} if q == 'pega' else {}))
    so.poe(f'chama{semente}', 'espera', rumo=212, onde=(17.5, 51) if not aberto else (21, 40), total=total, para=1)


def fundo(nome, espelha):
    """Só o que se mexe atrás do rosto: o pátio com e sem a tropa, e o recorte da pessoa. A montagem soma a diferença (`rosto.Tomada`)."""
    import soldados as so
    d = f'{SAIDA}/{nome}/fundo'; os.makedirs(d, exist_ok=True); n = 288; s = bpy.context.scene
    if not os.path.exists(d + '/alfa.png'):
        T[nome + '-cena'](); s = bpy.context.scene; q = nome[4:]
        for o in bpy.data.objects:
            if o.type != 'EMPTY' and o.type != 'CAMERA' and o.type != 'LIGHT' and not (o.parent and o.parent.name == q):
                o.hide_render = True
        i = json.load(open(f'{SAIDA}/{nome}/info.json')); prepara(i['w'], i['h'], 24, 0.); s.render.use_border = False; s.render.film_transparent = True; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = d + '/alfa.png'; bpy.ops.render.render(write_still=True)
    pr.zera(); s = bpy.context.scene; faz = lambda: (patio(), tropa(n, 2 if espelha else 1)); lugar(faz, 1., (9, 0, 0), espelha=True) if espelha else faz(); luzes_patio(-1 if espelha else 1); camera(*(((.8, -15.5, -.3), (-.85, 0, -.22)) if espelha else ((-.9, -15.5, -.5), (.95, 0, -.22))), 80, .20, (.05 if espelha else -.05, -.12, 0)); prepara(W, int(round(W / 2.39 / 2)) * 2, AM, -.55); s.render.use_border = False; s.render.image_settings.color_mode = 'RGB'; s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.adaptive_threshold = 3, 1, .08; s.render.use_motion_blur = True; s.render.motion_blur_shutter = .5; gente = [o for o in bpy.data.objects if o.name.startswith(('corre', 'chama', 'pega'))]
    if not os.path.exists(d + '/limpo.png') or os.environ.get('SO') == 'limpo':
        for o in gente:
            o.hide_render = True
        s.render.filepath = d + '/limpo.png'; bpy.ops.render.render(write_still=True)
        for o in gente:
            o.hide_render = False
    for k in ([int(i) for i in os.environ['QUADROS'].split(',')] if os.environ.get('QUADROS') else range(n)):
        f = f'{d}/q{k:03d}.png'
        if not os.path.exists(f):
            s.frame_set(k); s.render.filepath = f; bpy.ops.render.render(write_still=True)
    print(nome, 'fundo pronta', flush=True)


def troca(nome):
    """O cenário novo de uma tomada de rosto já desenhada: o recorte da pessoa, o fundo antigo (módulo em CENARIO_VELHO) e o novo, com a mesma câmera e a mesma luz (`rosto.cenario_novo`)."""
    import importlib.util, caminhao as cm
    d = f'{SAIDA}/{nome}/fundo'; os.makedirs(d, exist_ok=True); novo = cm.caminhao
    def cena(f, so_pessoa=False):
        g = globals(); v, cm.caminhao, g['vai'] = g['vai'], f, lambda *a, **k: g.update(EXP=k.get('exp', 0.))
        try:
            T[nome]()
        finally:
            g['vai'], cm.caminhao = v, novo
        q = nome[4:]; s = bpy.context.scene; i = json.load(open(f'{SAIDA}/{nome}/info.json')); prepara(i['w'], i['h'], 40, 0. if so_pessoa else EXP); s.render.use_border = False
        for o in bpy.data.objects:
            if o.type not in ('EMPTY', 'CAMERA', 'LIGHT') and bool(o.parent and o.parent.name == q) != so_pessoa:
                o.hide_render = True
        s.render.film_transparent = so_pessoa; s.render.image_settings.color_mode = 'RGBA' if so_pessoa else 'RGB'
    sp = importlib.util.spec_from_file_location('velho', os.environ['CENARIO_VELHO']); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
    for f, c, so in (('alfa', novo, True), ('velho', m.caminhao, False), ('limpo', novo, False)):
        if not os.path.exists(f'{d}/{f}.png'):
            cena(c, so); bpy.context.scene.render.filepath = f'{d}/{f}.png'; bpy.ops.render.render(write_still=True)
    print(nome, 'cenário pronta', flush=True)


def _mesa():
    """Balcão de caixotes com os fuzis, no meio do pátio."""
    import soldados as so
    mad = cz.mat('madeira-b', (.13, .092, .056), .8, rel=.03, esc=1.5); lon = cz.mat('lona-b', (.10, .095, .060), .9, rel=.05, esc=.8); M_ = so.materiais()
    for x in (-3.2, 3.2):
        cz.caixa((x, 0, so.CHAO + 4), (5.4, 4.6, 8), mad, .12, .03 * x)
    cz.caixa((0, 0, so.CHAO + 8.25), (13.5, 5.4, .5), lon, .1); objs = []
    for i in range(3):
        v, f = so.fuzil(); o = fardas.objeto('fuzil-m', v, f); o.data.materials.append(M_[5]); o.rotation_euler = (np.pi / 2, np.pi / 2, .08 * (i - 1)); o.location = (-3.2 + 3. * i, 2.6, so.CHAO + 8.8)
    for i in range(3):
        v, f = so.cunhete(); o = fardas.objeto('cunhete-m', v, f); o.data.materials.append(M_[6]); o.rotation_euler = (np.pi / 2, 0, .1 * i); o.location = (9.5 + .4 * i, .5 + 2.4 * (i % 2), so.CHAO + 1.4 + (2.6 if i == 2 else 0))


def pat_larga():
    """Plano aberto: os dois atravessam o pátio até o balcão dos fuzis, vistos por trás, com a tropa cruzando na frente e no fundo."""
    import soldados as so
    pr.zera(); patio(); s = bpy.context.scene; n = 70; e = bpy.data.objects.new('balcao', None); s.collection.objects.link(e); antes = set(bpy.data.objects); _mesa()
    for o in set(bpy.data.objects) - antes:
        o.parent = e
    e.location = (3, 22.3, 0)
    so.poe('karl-i', 'karl', rumo=177, onde=(5.2, -13), total=n + 2); so.poe('alarcon-i', 'alarcon', rumo=173, onde=(-4.8, -18), total=n + 2); tropa(n + 2, 3, aberto=True); _chuvisco(s, n, 'pat-larga', ((-6.5, -47, -5.5), (1.4, 0, -7.2), 45, .15, (0, 0, -8)))


def _chuvisco(s, n, nome, cam):
    area((-60, -30, 60), (.86, .93, 1.), 60000, 40, (0, 0, -8), 'SQUARE'); area((0, 40, 70), (.88, .94, 1.), 330000, 80, (0, 80, -17), 'SQUARE'); mundo((.16, .18, .20)); camera(*cam); s.render.use_motion_blur = True; s.render.motion_blur_shutter = .5
    filmada(nome, n, s.frame_set, -.35, 12)


# ---- 3. caminhão
def cam_karl():
    import caminhao as cm
    abre('karl', -.20, .02, -.03); cm.caminhao(); cm.luzes(); olho((-2.6, -13, 2.6)); camera((-1.2, -15.5, .35), (1.05, 0, -.25), 78, .22, (-.05, -.12, 0)); vai('cam-karl', 'karl', exp=.2, olhares=[((.8, -5.5, 6.5), BAIXO)])


def cam_alarcon():
    import caminhao as cm
    abre('alarcon', .24, .03, .02); lugar(cm.caminhao, 1., espelha=True); area((32, -2.5, 4), (.90, .95, 1.), 17000, 13, (0, 0, 0), 'SQUARE'); area((-9, -15, -8), (1., .86, .70), 1000, 9, (0, 0, -1)); area((0, 14, 26), (.86, .92, 1.), 16000, 34, (0, 0, 6), 'SQUARE'); mundo((.020, .023, .026)); olho((2.6, -13, 2.6))
    camera((1.2, -15.5, .2), (-.95, 0, -.25), 78, .22, (.05, -.12, 0)); vai('cam-alarcon', 'alarcon', exp=.35, olhar=(-2.6, -.2, 10), olhares=[((-.8, -6, 6.5), BAIXO)])


# ---- 5 e 7. rádio e abrigo
def luzes_radio(noite=False, lado=1):
    q = .72 if noite else 1.; area((5 * lado, -8, 4.6), (1, .72, .42), 700 * q, 1.4, (0, 0, -.5)); area((-3 * lado, -14, 1), (1, .80, .60), 150 * q, 5, (0, 0, 0)); area((-9 * lado, 2, 3), (.46, .64, .86), (560 if noite else 760), 4, (0, 0, -.3)); area((-2 * lado, 8, 6.5), (1, .66, .34), 420, 2, (0, 0, .5)); mundo((.008, .010, .012)); olho((-2.4 * lado, -13, 2.5))


def rad_wufei():
    abre('wufei', -.26, .06); lugar(ce.abrigo, 9.5, (5, -4, 0)); luzes_radio(); camera((-.8, -15, -.1), (1.0, 0, -.18), 80, .22, (-.05, -.12, 0)); vai('rad-wufei', 'wufei', exp=.35, olhares=[((3.4, -3.6, 6), {**par('eyeLookDown', .36), **par('eyeBlink', .08)})])


def rad_alarcon():
    abre('alarcon', .30, .02); lugar(ce.abrigo, 9.5, (-9, -4, .6)); luzes_radio(lado=-1); camera((.9, -15, .1), (-.95, 0, -.20), 80, .22, (.05, -.12, 0)); area((1.5, -13, .2), (1, .82, .62), 150, 3, (0, 0, .2)); vai('rad-alarcon', 'alarcon', exp=.4, olhar=(-2.2, -1.2, 10), olhares=[((-1.0, -6, 6), BAIXO)])


def rad_henderson():
    """Na porta: metade no escuro do corredor."""
    abre('henderson', .34, .02); mad = cz.mat('batente', (.075, .048, .028), .8, rel=.05, esc=1.6, var=.4); con = cz.mat('parede-c', (.10, .10, .092), .95, rel=.1, esc=.8, var=.4)
    for x in (-5.6, 5.0):
        cz.caixa((x, 3.2, -4), (1.4, 1.6, 40), mad, .12)
    cz.caixa((-26, 4, 0), (40, 1, 60), con, 0); cz.caixa((25.6, 4, 0), (40, 1, 60), con, 0); cz.caixa((0, 40, 0), (60, 1, 60), con, 0); area((9, -9, 5), (1, .72, .42), 1000, 1.6, (0, 0, -.5)); area((-4, 30, 14), (.55, .68, .9), 3600, 4, (-2, 12, -6)); area((-7, 6, 5), (.5, .66, .9), 520, 2, (0, 0, 0)); mundo((.004, .005, .006)); olho((-2.2, -13, 2.5)); camera((.4, -16.5, .3), (-1.0, 0, -.3), 70, .18, (.05, -.12, 0)); vai('rad-henderson', 'henderson', exp=.3, olhar=(-2.0, -.2, 10))


def abr_henderson():
    abre('henderson', .16, .04); lugar(ce.abrigo, 9.5, (-6, -3, 0), luz=.8); luzes_radio(True, -1); camera((-.2, -13.5, -.1), (-.62, 0, -.12), 90, .28, (.05, -.12, 0)); vai('abr-henderson', 'henderson', exp=.35, olhar=(-1.4, -4.6, 7), extra={'browInnerUp': .16, **par('browDown', -.10), 'mouthPressLeft': -.12, **BAIXO}, olhares=[((-2.6, .4, 10), {**par('eyeLookDown', -.62), **par('eyeBlink', -.16)}), ((1.8, .8, 11), {**par('eyeLookDown', -.62), **par('eyeBlink', -.18)})])


def abr_wufei():
    abre('wufei', -.20, .03); lugar(ce.abrigo, 9.5, (5, -4, 0), luz=.8); luzes_radio(True); camera((-.5, -15, .1), (.85, 0, -.18), 82, .22, (-.05, -.12, 0)); vai('abr-wufei', 'wufei', exp=.4, olhar=(1.9, -.7, 10), extra={'browInnerUp': .16}, olhares=[((3.4, -1.6, 9), {})])


# ---- 6. linha de frente
def fre_alarcon():
    abre('alarcon-frente', -.22, .03); lugar(ce.frente, 9.5, (3, 4, 0), luz=.35); w = bpy.context.scene.world; w.node_tree.nodes['Background'].inputs['Strength'].default_value = .10
    area((-10, 3, 8), (.52, .68, 1.), 1500, 4, (0, 0, 0)); area((8, -7, 3), (.55, .70, 1.), 420, 5, (0, 0, -.4)); area((5, 9, 1.5), (1, .46, .17), 380, 2.5, (0, 0, 0)); olho((-2.4, -13, 2.6), 3600, 1.2, (.75, .86, 1.)); camera((-.8, -14.5, -.3), (.92, 0, -.10), 80, .22, (-.05, -.12, 0)); vai('fre-alarcon', 'alarcon-frente', exp=.55, olhar=(2.4, -.4, 10), extra={'browInnerUp': .10}, olhares=[((.6, -6, 6), BAIXO), ((5.5, .6, 9), {})])


def fre_vazia():
    """O mesmo enquadramento, sem ele."""
    bpy.ops.wm.read_factory_settings(use_empty=True); lugar(ce.frente, 9.5, (3, 4, 0), luz=.35); w = bpy.context.scene.world; w.node_tree.nodes['Background'].inputs['Strength'].default_value = .10; area((-10, 3, 8), (.52, .68, 1.), 1500, 4, (0, 0, 0)); area((-14, 20, 16), (.52, .68, 1.), 2600, 5, (0, 32, -6)); camera((-.8, -14.5, -.3), (.92, 0, -.10), 80, .12, (0, 26, 0)); parada('fre-vazia', .45)


def ponte():
    """A ponte do Karl, de longe, à noite. Os tiros entram na montagem, no ponto `boca` do info.json."""
    pr.zera(); r = np.random.default_rng(3); ter = cz.mat('margem', (.012, .014, .012), .95, rel=.4, esc=.15, var=.5); fer = cz.mat('trelica', (.010, .012, .014), .6, .3); agua = bpy.data.materials.new('rio'); agua.use_nodes = True; t = agua.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.006, .010, .014, 1); b.inputs['Roughness'].default_value = .10; g = no(t, 'TexCoord'); mp = no(t, 'Mapping'); mp.inputs['Scale'].default_value = (.35, 1.2, 1); n = no(t, 'TexNoise', Scale=1.1, Detail=6.); u = no(t, 'Bump', Strength=.35, Distance=.25); t.links.new(g.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], n.inputs['Vector']); t.links.new(n.outputs['Fac'], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
    cz.caixa((0, 60, -.5), (400, 300, 1), agua, 0)
    def terra(x0, x1, y0, y1, alt, s):
        """Morro coberto de mata: silhueta macia com a serrilha das copas."""
        nx, ny = 300, 60; q = np.random.default_rng(s); f = q.uniform(.02, .11, 7); a = q.uniform(0, 6.28, 7); X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny), indexing='ij'); u = (Y - y0) / (y1 - y0); on = sum(np.sin(X * f[i] + a[i] + Y * .03) / (i * .4 + 1.6) for i in range(7)); Z = -1.2 + alt * np.clip(u * 2.2, 0, 1) ** .7 * (1 + .30 * on) + np.clip(u * 5, 0, 1) * .022 * alt * q.random(X.shape); o = fardas.objeto('margem', np.stack([X, Y, Z], -1).reshape(-1, 3), [(i * ny + j, (i + 1) * ny + j, (i + 1) * ny + j + 1, i * ny + j + 1) for i in range(nx - 1) for j in range(ny - 1)]); o.data.materials.append(ter); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return X, Y, Z
    TX, TY, TZ = terra(-150, 150, 92, 190, 9, 4); terra(-170, 170, 150, 300, 24, 5); terra(-160, -34, 38, 95, 5, 6); terra(38, 160, 44, 95, 6, 7)
    # mata de pinheiros: copa em saias tortas, tudo numa malha só
    V, F, n0 = [], [], 0; na, ns = 8, 6; a = np.linspace(0, 2 * np.pi, na, endpoint=False)
    for q in range(2600):
        perto = q < 700; y = r.uniform(97, 135) if perto else r.uniform(135, 189); x = r.uniform(-120, 120); zc = TZ[int((x + 150) / 300 * 299), int((y - 92) / 98 * 59)] - .3; h = r.uniform(3.4, 8.5) * (1 if perto else .9); lx, ly = r.normal(0, .03, 2)
        for k in range(ns):
            z0, z1 = h * (.10 + .15 * k), h * (.10 + .15 * k + .26); rr = h * .17 * (1 - k / (ns + .4)) * r.uniform(.75, 1.25, na); V += [(x + lx * z0 + c * w, y + ly * z0 + s_ * w, zc + z0 - .25 * w) for c, s_, w in zip(np.cos(a), np.sin(a), rr)] + [(x + lx * z1, y, zc + min(z1, h))]; F += [(n0 + m, n0 + (m + 1) % na, n0 + na) for m in range(na)]; n0 += na + 1
    o = fardas.objeto('mata', V, F); o.data.materials.append(ter)
    # névoa da chuva: o que está longe vai para a cor do céu
    for mt, k in ((ter, 1.), (fer, .8)):
        t = mt.node_tree; b = t.nodes['Principled BSDF']; cd = no(t, 'CameraData'); mr = no(t, 'MapRange'); t.links.new(cd.outputs['View Distance'], mr.inputs['Value']); mr.inputs['From Min'].default_value = 60; mr.inputs['From Max'].default_value = 250; mr.inputs['To Max'].default_value = .80 * k; em = no(t, 'Emission'); em.inputs['Color'].default_value = (.034, .044, .056, 1); mx = no(t, 'MixShader'); t.links.new(mr.outputs[0], mx.inputs[0]); t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes['Material Output'].inputs['Surface'])
    # treliça sobre três pilares
    zt, y0 = 6.2, 78.; pr_ = lambda a, b_, e=.28: _barra(a, b_, e, fer)
    for y in (y0, y0 + 5):
        pr_((-46, y, zt), (48, y, zt), .55); pr_((-30, y, zt + 6), (32, y, zt + 6), .4)
        for k in range(-5, 6):
            x = k * 6.2 + 1; pr_((x, y, zt), (x, y, zt + 6)); k < 5 and pr_((x, y, zt + (6 if k % 2 else 0)), (x + 6.2, y, zt + (0 if k % 2 else 6)))
        pr_((-36, y, zt), (-30, y, zt + 6), .4); pr_((39, y, zt), (32, y, zt + 6), .4)
    for x in np.arange(-46, 48, 1.55):
        pr_((x, y0 - .3, zt + .2), (x, y0 - .3, zt + 1.5), .09)
    pr_((-46, y0 - .3, zt + 1.5), (48, y0 - .3, zt + 1.5), .10); pr_((-46, y0 - .3, zt + .9), (48, y0 - .3, zt + .9), .07)
    for x in (-31, 1, 33):
        cz.caixa((x, y0 + 2.5, 2.2), (2.6, 7.5, 8), ter, .1)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; g = no(t, 'TexCoord'); s = no(t, 'SeparateXYZ'); n = no(t, 'TexNoise', Scale=2.2, Detail=9., Distortion=.4); mp = no(t, 'Mapping'); mp.inputs['Scale'].default_value = (1, 1, 3.4); m = no(t, 'Math', _operation='MULTIPLY_ADD'); m.inputs[1].default_value = .30; ra = no(t, 'ValToRGB'); L = t.links.new; L(g.outputs['Generated'], s.inputs[0]); L(g.outputs['Generated'], mp.inputs[0]); L(mp.outputs[0], n.inputs['Vector']); L(n.outputs['Fac'], m.inputs[0]); L(s.outputs['Z'], m.inputs[2]); L(m.outputs[0], ra.inputs[0]); e = ra.color_ramp.elements; e[0].position = .10; e[0].color = (.060, .074, .092, 1); e[1].position = .62; e[1].color = (.010, .014, .021, 1); q = e.new(.24); q.color = (.040, .052, .068, 1); L(ra.outputs[0], t.nodes['Background'].inputs['Color']); t.nodes['Background'].inputs['Strength'].default_value = 1.
    area((-90, 175, 60), (.55, .70, 1.), 150000, 40, (0, 78, 4)); c = camera((-5, -14, 4.6), (3, 78, 9.5), 62, 0); parada('ponte', 1.0, 40)
    from bpy_extras.object_utils import world_to_camera_view as proj
    s = bpy.context.scene; q = proj(s, c, Vector((13.5, y0 - .5, zt + 1.4))); d = f'{SAIDA}/ponte/info.json'; i = json.load(open(d)); i['boca'] = [q.x * i['w'], (1 - q.y) * i['h']]; json.dump(i, open(d, 'w'))


def _barra(a, b, e, m):
    a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cube_add(size=1, location=(a + b) / 2); o = bpy.context.object; o.scale = (e, e, (b - a).length); o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(m)


PUNHO = ((-.54, 0, -.84), (.84, 0, -.54), (0, 1, 0))


def telha(P):
    """Distância à telha do fuzil, nas coordenadas da arma em 10 cm (boca em +x, alto em +z)."""
    from maos import bloco
    return bloco(P, (1.9, 0, .10), np.eye(3), (1.0, .225, .235), .10)


def punho(P):
    from maos import bloco
    return np.minimum(bloco(P, (-1.79, 0, -.96), PUNHO, (.46, .21, .18), .075), bloco(P, (-1.0, 0, -.12), np.eye(3), (1.4, .22, .37), .05))


def _em_centimetros(antes, mats):
    """Tudo que veio depois de `antes` (unidade 10 cm) entra num pai de escala 10; o relevo e a luz por dentro da pele acompanham."""
    e = bpy.data.objects.new('escala', None); bpy.context.scene.collection.objects.link(e); e.scale = (10, 10, 10)
    for o in set(bpy.data.objects) - antes - {e}:
        if o.parent is None:
            o.parent = e
    for q in set(bpy.data.materials) - mats:
        for n in q.node_tree.nodes:
            if n.type == 'BUMP':
                n.inputs['Distance'].default_value *= 10
            if n.type == 'BSDF_PRINCIPLED':
                n.inputs['Subsurface Scale'].default_value *= 10
    return e


def _mistura(A, B, f):
    return {d: np.array(A[d], float) * (1 - f[d]) + np.array(B[d], float) * f[d] for d in A}


def arma():
    """A STG 44 no balcão; a mão do Karl chega aberta, pousa, fecha dedo a dedo até encostar, e a arma sai do balcão com o peso dela."""
    from mathutils import Matrix
    from maos import DEDOS, Mao, un
    from roupa import pano
    pr.SAIDA = os.environ['FILME_SAIDA']; monta = pr.render; pr.render = lambda *a, **k: None; pr.arma(W, AM); pr.render = monta; g = bpy.data.objects['stg']; bpy.context.view_layer.update(); M0 = np.array(g.matrix_world); antes = set(bpy.data.objects); mats = set(bpy.data.materials); tira = next(o for o in antes if o.name.startswith('bandoleira')); V0 = np.array([v.co for v in tira.data.vertices])
    m = Mao('karl', 'r').monta(tom=(.62, .56, .50)); m.manga(pano('sarja-k', (.115, .105, .070)), 1.02, .37, 5.2, 8, .05, .05); m.manga(pano('camisa-k', (.27, .25, .18), 'camisa'), .88, .325, 1.2, 9, .025, .04); _em_centimetros(antes, mats)
    R0, t0 = M0[:3, :3], M0[:3, 3] / 10; mesa_ = lambda P: P[:, 2] - .045; fuzil = lambda P: telha((P - t0) @ R0); junto = lambda P: np.minimum(fuzil(P), mesa_(P)) + .012
    dd, pp = un(np.array((-.12, .985, .06))), un(np.array((.04, .06, -1.))); aberta, PO = (8., 14., 8.), (14., -6., 4., 6.); 
    c0 = R0 @ np.array((1.86, 0, .10)) + t0; alto = c0[2] + .24; onde, dd, pp = m.assenta(junto, np.array((c0[0], c0[1] - .34, alto + .10)) - dd * .84 * m.esc, dd, pp, (22., 12., 6.), (24., 4., 6., 8.), {'dedos': 1.2, 'palma': .6, 'vao': .4}, em=lambda P: fuzil(P) + .012, abre=2.5); print('telha em', np.round(c0, 2)); pul = m.braco_para(dd, pp, (.16, -.86, .42)); k_ = dict(dedos=dd, palma=pp, abre=2.5, pulso=pul); PO = (24., 4., 6., 8.); d1, p1 = m.molda(junto, (8., 10., 6.), PO, minimo=(4, 16, 10), onde=onde, **k_)
    d2, p2 = m.molda(lambda P: fuzil(P) + .012, d1, p1, minimo=(4, 16, 10), onde=onde, **k_); print('pegou', np.round(onde, 2), 'pulso', np.round(pul), {d: (np.round(d1[d]), np.round(d2[d])) for d in DEDOS}, np.round(p1), np.round(p2), flush=True)
    S = lambda a: np.clip(a, 0, 1) ** 3 * (10 - 15 * np.clip(a, 0, 1) + 6 * np.clip(a, 0, 1) ** 2); larga = {d: np.array((10. + 2 * i, 22. + 3 * i, 14.)) for i, d in enumerate(DEDOS)}; cabo = np.array((-46., 0, 0))
    def quadro(k):
        t = k / 24; v = S(t / .78); h = S((t - .12) / .72); fecha = {d: S((t - .66 - .045 * i) / .34) for i, d in enumerate(DEDOS)}; sai = S((t - 1.18) / 1.25); ap = {d: S((t - 1.16 - .03 * i) / .30) for i, d in enumerate(DEDOS)}
        D = _mistura(_mistura(larga, d1, fecha), d2, ap); f = S((t - .70) / .36); a_ = S((t - 1.16) / .3); P = np.array((30., -4., 8., 6.)) * (1 - f) + p1 * f * (1 - a_) + p2 * a_
        # a boca sobe primeiro, em volta da coronha; depois a arma inteira, um pouco torta para o lado do punho
        ang = -.150 * sai + .004 * np.sin(5.2 * t) * sai; piv = M0[:3, :3] @ cabo + M0[:3, 3]; Q = Matrix.Translation(piv + np.array((0, 0, 1.2 * S((t - 1.7) / .8)))) @ Matrix.Rotation(ang, 4, 'Y') @ Matrix.Rotation(.16 * sai, 4, 'X') @ Matrix.Translation(-piv); g.matrix_world = Q @ Matrix(M0); q = np.array(Q); L = (V0 @ q[:3, :3].T + q[:3, 3]) - V0
        peso = np.exp(-np.minimum(np.linalg.norm(V0 - V0[0], axis=1), np.linalg.norm(V0 - V0[-1], axis=1)) / 7.); tira.data.vertices.foreach_set('co', (V0 + L * peso[:, None]).astype(np.float32).ravel()); tira.data.update()
        w = np.array(onde) + np.array((.10, -1.35, .10)) * (1 - v) + np.array((0, 0, .46)) * (1 - h); w = (w * 10 @ q[:3, :3].T + q[:3, 3]) / 10; x = 1 - S((t - .25) / .6); m.poe(w, q[:3, :3] @ un(dd + np.array((0, 0, .05)) * x), q[:3, :3] @ pp, D, P, 2.5 + 3 * (1 - f), (pul[0] - 6 * x + 5 * sai, pul[1]))
    filmada('arma', 58, quadro, -.30, 16)


def maos_arma():
    """As mãos do Alarcón no fuzil, doze anos depois: a esquerda sustenta por baixo, a direita acha o punho sozinha, o indicador fica fora do gatilho."""
    from mathutils import Euler, Matrix
    import stg
    from maos import DEDOS, Mao, un
    from roupa import pano
    pr.zera(); G = bpy.data.objects.new('G', None); bpy.context.scene.collection.objects.link(G); g = stg.stg(); g.parent = G; antes = set(bpy.data.objects); mats = set(bpy.data.materials); H = {}
    for l in 'rl':
        m = H[l] = Mao('alarcon', l).monta(tom=(.61, .52, .44)); m.manga(pano('sarja-' + l, (.115, .105, .070)), .55, .40, 5.5, 8, .06); m.manga(pano('camisa-' + l, (.27, .25, .18), 'camisa'), .40, .33, 1.2, 9, .03)
    _em_centimetros(antes, mats).parent = G; antes = set(bpy.data.objects); mats = set(bpy.data.materials); patio(); f_ = _em_centimetros(antes, mats); f_.location = (0, 60, 30)
    c = lambda F_: lambda P: F_(P) + .014
    # direita: a palma envolve o dorso do punho, os dedos fecham pela frente, o indicador corre reto por fora do guarda-mato
    r = H['r']; r.lado = {'index': 17.}; d_r = un(np.array((.90, .16, -.40))); n_r = un(np.array((-.12, .98, .12))); ab = {'index': (10., 14., 8.), **{d: (34., 34., 18.) for d in DEDOS[1:]}}; PO = (30., -8., 6., 6.); o_r = np.array((-1.66, -.24, -.86)) - d_r * .62 * r.esc
    o_r, d_r, n_r = r.assenta(c(punho), o_r, d_r, n_r, ab, PO, {'vao': 1.2, 'palma': 1., 'polegar': .8, 'dedos': .8}, abre=0.); r.lado = {'index': 46.}; pr_ = r.braco_para(d_r, n_r, (-.84, -.26, -.42)); k_ = dict(dedos=d_r, palma=n_r, abre=0., pulso=pr_); F0 = un(np.array((.45, .89, 0))); dr, pr2 = r.molda(c(punho), ab, PO, np.array((-1.36, .27, -.66)), ('index',), onde=o_r, **k_)
    # esquerda: a telha deita na palma, os dedos sobem pelo lado de lá, o polegar corre para a frente pelo de cá
    q = H['l']; d_l = un(np.array((.40, -.90, .06))); n_l = un(np.array((0, .06, 1.))); ab2, PO2 = (22., 14., 8.), (6., -8., 4., 6.); o_l = np.array((1.80, .36, -.30)) - d_l * .70 * q.esc; o_l, d_l, n_l = q.assenta(c(telha), o_l, d_l, n_l, ab2, PO2, {'dedos': .5, 'palma': 1., 'polegar': .8}, abre=2.); pl_ = q.braco_para(d_l, n_l, (-.72, .34, -.60)); k2 = dict(dedos=d_l, palma=n_l, abre=2., pulso=pl_); dl, pl2 = q.molda(c(telha), ab2, PO2, np.array((2.42, .27, .02)), minimo=(10, 38, 30), onde=o_l, **k2)
    print('maos', np.round(o_r, 2), np.round(pr_), {d: np.round(dr[d]) for d in DEDOS}, np.round(pr2), '|', np.round(o_l, 2), np.round(pl_), {d: np.round(dl[d]) for d in DEDOS}, np.round(pl2), flush=True)
    area((-120, -60, 130), (.82, .91, 1.), 520000, 80, (0, 0, 0), 'SQUARE'); area((110, -50, 40), (1, .82, .62), 60000, 30); area((0, 160, 120), (.8, .9, 1.), 300000, 90); area((0, -200, 900), (.82, .9, 1.), 3.2e7, 700, (0, 900, 0), 'SQUARE'); mundo((.20, .225, .25)); camera((-14, -108, 20), (1.5, 0, -3.0), 58, .16, (2, -3, -3)); bpy.context.scene.camera.data.clip_end = 1e5
    S = lambda a: np.clip(a, 0, 1) ** 3 * (10 - 15 * np.clip(a, 0, 1) + 6 * np.clip(a, 0, 1) ** 2)
    def quadro(k):
        t = k / 24; ar = np.sin(2 * np.pi * t * .27 + .5); sobe = S((t - .35) / 1.1); assenta = np.exp(-max(0, t - 1.35) * 4.5) * np.sin(max(0, t - 1.35) * 13) * .010; chega = S((t + .15) / .62)
        G.matrix_world = Matrix.Translation((0, 0, -4.5 + 4.2 * sobe + .22 * ar)) @ Euler((.05 * (1 - sobe), .30 - .17 * sobe + assenta + .004 * ar, np.pi + .16 - .06 * sobe)).to_matrix().to_4x4()
        # a direita chega ao punho e fecha do mindinho para o médio; o indicador desce por último e fica reto
        D = {d: np.array(dr[d]) * S((t + .02 - .05 * (3 - i)) / .40) + np.array((14., 18., 10.)) * (1 - S((t + .02 - .05 * (3 - i)) / .40)) for i, d in enumerate(DEDOS)}; D['index'] = np.array(dr['index']) + np.array((12., 12., 8.)) * (1 - S((t - .55) / .5)); f = S((t - .10) / .45)
        r.poe(o_r - F0 * .42 * (1 - chega), d_r, n_r, D, np.array(PO) * (1 - f) + pr2 * f, 1.5 * (1 - f), (pr_[0] - 5 * sobe + 3, pr_[1]))
        # a esquerda já sustenta; cede ao peso e reacomoda dois dedos
        a = .5 - .5 * np.cos(2 * np.pi * np.clip((t - 1.15) / .75, 0, 1)); E_ = {d: np.array(dl[d]) - np.array((9., 7., 4.)) * a * (.2, .5, 1., 1.)[i] for i, d in enumerate(DEDOS)}
        q.poe(o_l, d_l, n_l, E_, pl2 - np.array((0, 5., 3., 0)) * a, 2., (pl_[0] + 4 * sobe - 2, pl_[1]))
    filmada('maos-arma', 54, quadro, -.2, 14)



T = {'maos-arma': maos_arma, 'coz-larga': coz_larga, 'coz-perto': coz_perto, 'coz-alarcon': coz_alarcon, 'torneira': torneira, 'bacia': bacia, 'coz-mao': coz_mao, 'carimbo': carimbo, 'chegada': chegada, 'poca': poca, 'borracha': borracha, 'medalhoes': medalhoes, 'med-molhado': med_molhado, 'qg-larga': qg_larga, 'qg-henderson': qg_henderson, 'qg-alarcon': qg_alarcon,
     'bronze-seaman': lambda: _bronze(0, 'bronze-seaman', 1), 'bronze-knight': lambda: _bronze(1, 'bronze-knight', 1), 'bronze-chad': lambda: _bronze(2, 'bronze-chad', -1), 'pat-karl-cena': cena_karl, 'pat-alarcon-cena': cena_alarcon, 'pat-larga': pat_larga, 'fundo-karl': lambda: fundo('pat-karl', False), 'fundo-alarcon': lambda: fundo('pat-alarcon', True), 'pat-karl': pat_karl, 'pat-alarcon': pat_alarcon, 'arma': arma, 'cam-karl': cam_karl, 'cam-alarcon': cam_alarcon,
     'troca-karl': lambda: troca('cam-karl'), 'troca-alarcon': lambda: troca('cam-alarcon'), 'rad-wufei': rad_wufei, 'rad-alarcon': rad_alarcon, 'rad-henderson': rad_henderson, 'abr-henderson': abr_henderson, 'abr-wufei': abr_wufei, 'fre-alarcon': fre_alarcon, 'fre-vazia': fre_vazia, 'ponte': ponte}

if __name__ == '__main__':
    os.makedirs(SAIDA, exist_ok=True)
    for q in sys.argv[1].split(','):
        T[q]()
