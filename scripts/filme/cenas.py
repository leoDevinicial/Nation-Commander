"""As tomadas do filme (docs/FILME.md), cada uma com o cenário, a luz e a câmera. Uso: python cenas.py tomada[,tomada] [largura] [amostras]
FILME_CACHE guarda as pessoas montadas (`gente.py`, `provas.py`); cada tomada vira uma pasta em FILME_SAIDA/tomadas, com a imagem inteira e os pedaços vivos (`vivo.py`)."""
import json, os, sys
import numpy as np
from pessoa import CACHE, bpy, camera, no, simples
from mathutils import Vector
import cenarios as ce, cozinha as cz, fardas, provas as pr
from bronzes import bronze
from elenco import ELENCO
from vivo import par, prepara, tomada

SAIDA = os.environ.get('FILME_SAIDA', CACHE) + '/tomadas'; W = int(sys.argv[2]) if len(sys.argv) > 2 else 1400; AM = int(sys.argv[3]) if len(sys.argv) > 3 else 26
area, mundo = pr.area, pr.mundo
Q = {'henderson': 'henderson', 'alarcon': 'alarcon', 'alarcon-civil': 'alarcon', 'alarcon-frente': 'alarcon', 'wufei': 'wufei', 'amanda': 'amanda', 'karl': 'karl'}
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


def _porta(nome, com):
    """A porta da casa aberta para a rua antes do amanhecer. `com`: ele parado no vão, de costas; sem ele, só o vão."""
    if com:
        abre('alarcon-civil', np.pi - .20, .0)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    par = cz.mat('parede-p', (.30, .285, .215), .85, rel=.12, esc=.35, var=.4); mad = cz.mat('batente-p', (.13, .075, .040), .5, rel=.03, esc=1.6, var=.4, coat=.2); rua = cz.mat('rua', (.045, .045, .045), .35, rel=.12, esc=.8, var=.4); casa = cz.mat('casa', (.075, .070, .062), .9, rel=.1, esc=.5, var=.4); tel = cz.mat('telha', (.045, .030, .026), .8, rel=.1, esc=2.); lat = cz.mat('macaneta', (.40, .28, .13), .3, 1., .01, 6.)
    cz.caixa((-26.2, 5, 0), (42, 1.4, 60), par, 0); cz.caixa((26.2, 5, 0), (42, 1.4, 60), par, 0); cz.caixa((0, 5, 16), (12, 1.4, 22), par, 0)
    for x in (-5.0, 5.0):
        cz.caixa((x, 4.2, -5), (.75, 1.0, 21), mad, .08)
    cz.caixa((0, 4.2, 5.2), (10.8, 1.0, .75), mad, .08); cz.caixa((4.4, 9.2, -5), (.42, 8.6, 20), mad, .06); cz.torno([(.001, -.3), (.26, -.2), (.30, 0), (.26, .2), (.001, .3)], (4.0, 12.6, -5.6), lat, 32)
    cz.caixa((0, 160, -17.5), (400, 300, .5), rua, 0)
    for x, l, h in ((-46, 34, 24), (-8, 30, 19), (30, 34, 26), (72, 36, 21)):
        cz.caixa((x, 130, -17 + h / 2), (l, 24, h), casa, .3); o = fardas.objeto('telhado', [(x - l / 2 - 1, 116, -17 + h), (x + l / 2 + 1, 116, -17 + h), (x + l / 2 + 1, 144, -17 + h), (x - l / 2 - 1, 144, -17 + h), (x - l / 2 - 1, 130, -7 + h), (x + l / 2 + 1, 130, -7 + h)], [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5)]); o.data.materials.append(tel)
    v = bpy.data.materials.new('janela-acesa'); v.use_nodes = True; b = v.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, .55, .20, 1); b.inputs['Emission Strength'].default_value = 1.1
    cz.caixa((-14, 117.8, -8), (3.2, .3, 4.6), v, 0); cz.caixa((26, 117.8, -5), (3.2, .3, 4.6), v, 0); cz.caixa((-24, 80, -4), (.7, .7, 27), tel, 0); cz.caixa((-24, 80, 9.6), (2, 2, 2.4), v, .3)
    area((-7, -6, 8), (1, .66, .34), 300, 2.4, (0, 2, -3)); area((7, 26, 10), (.42, .60, 1.), 5200, 9, (0, 0, -1)); area((0, 60, 60), (.42, .58, 1.), 90000, 50, (0, 125, -10), 'SQUARE'); mundo((.050, .078, .125))
    camera((-1.6, -19, .3), (.4, 4, -1.0), 50, .16, (0, 0 if com else 4, 0)); parada(nome, .4)


def torneira():
    """A torneira que pinga: a gota cresce, estica e cai (seis pedaços)."""
    from scipy.interpolate import make_interp_spline
    import medalhao as md
    pr.zera(); cz.cozinha(); cz.luzes(); tx, y, z = -2.6, 15.4, -2.12
    for o in list(bpy.data.objects):  # a torneira de fundo de cena sai; entra a de perto
        if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('latao') and abs(o.matrix_world.translation.x - tx) < 2.5:
            bpy.data.objects.remove(o)
    la = cz.mat('latao-velho', (.34, .235, .11), .30, 1., .012, 7., var=.55); cr = cz.mat('calcario', (.46, .44, .36), .85, rel=.03, esc=11.); q = np.array([(tx, y + 3.4, z + 1.35), (tx, y + 2.0, z + 1.75), (tx, y + .9, z + 1.85), (tx, y + .22, z + 1.45), (tx, y, z + .75), (tx, y, z + .10)])
    def liso(V, F_, m):
        o = fardas.objeto('bica', V, F_); o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(F_)); return o
    liso(*md.tubo(make_interp_spline(np.linspace(0, 1, 6), q, 3)(np.linspace(0, 1, 90)), .30, 48), la)
    for a, b in ((.0, .36), (.62, .345)):
        cz.torno([(.20, a), (b, a), (b + .025, a + .03), (b + .025, a + .13), (b, a + .16), (.28, a + .17)], (tx, y, z), la, 96)
    cz.torno([(.19, -.004), (.27, -.018), (.31, .0), (.30, .02), (.19, .012)], (tx, y, z), cr, 96); cz.torno([(.001, .02), (.21, .02)], (tx, y, z), cz.mat('escuro', (.01, .01, .01), .6), 48)
    area((tx - 4, y - 4, z + 3), (1, .76, .48), 260, 1.6, (tx, y, z)); area((tx + 4.5, y + 1, z + 1), (.42, .62, 1.), 260, 2.2, (tx, y, z)); camera((tx - 2.4, y - 9.0, z + .9), (tx + .75, y, z - .20), 92, .15, (tx, y - .25, z)); parada('torneira', .2)
    g = bpy.data.materials.new('agua'); g.use_nodes = True; b = g.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .01; b.inputs['IOR'].default_value = 1.333; b.inputs['Transmission Weight'].default_value = 1
    s = bpy.context.scene; bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, location=(tx, y, z)); o = bpy.context.object; o.data.materials.append(g); bpy.ops.object.shade_smooth(); d = f'{SAIDA}/torneira'; info = json.load(open(d + '/info.json')); w, h = info['w'], info['h']
    from bpy_extras.object_utils import world_to_camera_view as proj
    q = [proj(s, s.camera, Vector(p)) for p in ((tx - .5, y, z + .25), (tx + .5, y, z - 3.4))]; x0, x1 = int(q[0].x * w), int(q[1].x * w); y0, y1 = int((1 - q[0].y) * h), min(h, int((1 - q[1].y) * h))
    for k, (dz, rx, rz) in enumerate(((.02, .07, .05), (-.01, .09, .09), (-.04, .10, .125), (-.30, .085, .11), (-.80, .080, .125), (-1.5, .076, .145))):
        o.location.z = z + dz; o.scale = (rx, rx, rz); s.render.use_border = s.render.use_crop_to_border = True; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = x0 / w, x1 / w, 1 - y1 / h, 1 - y0 / h; s.render.filepath = f'{d}/g{k}.png'; bpy.ops.render.render(write_still=True); info['pedacos'][f'g{k}'] = [x0, y0, x1, y1]
    json.dump(info, open(d + '/info.json', 'w'))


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
    abre('henderson', .10, .02); lugar(ce.estado_maior, 9.5, (4, -2, -1.2)); mesa_qg(); luzes_qg(); olho((-2, -14, 2.6)); camera((-.6, -18.5, 2.5), (-1.7, 0, -1.75), 37, .10, (.05, -.12, 0)); vai('qg-larga', 'henderson', exp=.35, olhar=(1.6, -4.6, 7), extra=BAIXO, olhares=[((-1.6, .6, 10), {**par('eyeLookDown', -.62), **par('eyeBlink', -.16)})])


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
    for x, y in ((-34, 62), (30, 70)):
        cz.caixa((x, y, -4), (24, 40, 17), lon, 2.); cz.caixa((x, y - 24, -7), (19, 9, 12), fer, 1.); cz.caixa((x, y - 28.6, -3.4), (16, .3, 4), vid, .1); cz.caixa((x, y - 31, -10.5), (17, 7, 5), fer, .8)
        for s in (-1, 1):
            cz.torno([(.001, -1.6), (4, -1.6), (4.6, -.8), (4.6, .8), (4, 1.6), (.001, 1.6)], (x + s * 10, y - 26, -13), fer, 32).rotation_euler = (0, np.pi / 2, 0)
    for i in range(7):
        cz.caixa((-15 + 5.2 * i + r.normal() * .4, 27 + r.normal(), -13.4), (4.8, 4, 4.6), mad, .1, r.normal() * .06); i % 2 and cz.caixa((-14 + 5.2 * i, 27, -9), (4.6, 4, 4.2), mad, .1, .1)
    for x in (-48, -4, 47):
        cz.caixa((x, 100, 6), (.9, .9, 48), mad, 0)


def luzes_patio(lado=1):
    area((-14 * lado, -10, 16), (.86, .93, 1.), 4300, 10, (0, 0, -.5), 'SQUARE'); area((12 * lado, 6, 8), (.95, .97, 1.), 2600, 6, (0, 0, 0)); area((0, 40, 70), (.88, .94, 1.), 330000, 80, (0, 80, -17), 'SQUARE'); mundo((.12, .135, .15))


def pat_karl():
    abre('karl', -.16, .0, -.02); patio(); luzes_patio(1); olho((-2.6, -13, 2.8)); camera((-.9, -15.5, -.5), (.95, 0, -.22), 80, .20, (-.05, -.12, 0)); vai('pat-karl', 'karl', exp=-.55, olhar=(2.6, -.2, 10), extra={'mouthSmileLeft': -.12}, olhares=[((.6, -5.5, 6), BAIXO)])


def pat_alarcon():
    abre('alarcon', .22, .03); lugar(patio, 1., (9, 0, 0), espelha=True); luzes_patio(-1); olho((2.4, -13, 2.8)); camera((.8, -15.5, -.3), (-.85, 0, -.22), 80, .20, (.05, -.12, 0)); vai('pat-alarcon', 'alarcon', exp=-.55, olhar=(-2.6, -.3, 10), olhares=[((-.8, -6, 6), BAIXO)])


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


def arma():
    pr.SAIDA = os.environ['FILME_SAIDA']; pr.arma(W, AM); import shutil; d = f'{SAIDA}/arma'; os.makedirs(d, exist_ok=True); shutil.copy(f'{pr.SAIDA}/arma.png', d + '/base.png'); json.dump(dict(w=W, h=int(W / 2.39), pedacos={}), open(d + '/info.json', 'w'))


T = {'porta': lambda: _porta('porta', True), 'porta-vazia': lambda: _porta('porta-vazia', False), 'coz-larga': coz_larga, 'coz-perto': coz_perto, 'coz-alarcon': coz_alarcon, 'torneira': torneira, 'borracha': borracha, 'medalhoes': medalhoes, 'med-molhado': med_molhado, 'qg-larga': qg_larga, 'qg-henderson': qg_henderson, 'qg-alarcon': qg_alarcon,
     'bronze-seaman': lambda: _bronze(0, 'bronze-seaman', 1), 'bronze-knight': lambda: _bronze(1, 'bronze-knight', 1), 'bronze-chad': lambda: _bronze(2, 'bronze-chad', -1), 'pat-karl': pat_karl, 'pat-alarcon': pat_alarcon, 'arma': arma, 'cam-karl': cam_karl, 'cam-alarcon': cam_alarcon,
     'rad-wufei': rad_wufei, 'rad-alarcon': rad_alarcon, 'rad-henderson': rad_henderson, 'abr-henderson': abr_henderson, 'abr-wufei': abr_wufei, 'fre-alarcon': fre_alarcon, 'fre-vazia': fre_vazia, 'ponte': ponte}

if __name__ == '__main__':
    os.makedirs(SAIDA, exist_ok=True)
    for q in sys.argv[1].split(','):
        T[q]()
