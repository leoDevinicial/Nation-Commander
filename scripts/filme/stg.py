"""STG 44 do filme (docs/FILME.md), com o contorno da arma do jogo (`stg44` em src/game/render/models/epochSoldier.ts) e o acabamento de perto: chapa estampada e fosfatada,
gasta nas quinas, madeira oleada. Nenhuma marca, número ou símbolo. Unidade: 1 cm; a arma deitada ao longo de x (boca em +x), de pé em z, espessura em y."""
import bmesh
import bpy
import numpy as np
import fardas
from medalhao import no

K = .0503
p = lambda x, y: ((x - 1000) * K, (177 - y) * K)


def aco(nome, cor, asp=.42, gasto=1., pont=True):
    """Fosfato escuro: a quina e o meio da chapa clareiam onde a mão e a bandoleira roçam; óleo e poeira no fundo."""
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; g = no(t, 'TexCoord'); O = g.outputs['Object']; b.inputs['Metallic'].default_value = 1
    r = no(t, 'TexNoise', Scale=.9, Detail=10., Roughness=.7); L(O, r.inputs['Vector']); fi = no(t, 'TexNoise', Scale=14., Detail=5.); L(O, fi.inputs['Vector'])
    # quina: a normal arredondada discorda da normal de verdade
    bv = no(t, 'Bevel', Radius=.10, _samples=6); ge = no(t, 'NewGeometry'); d = no(t, 'VectorMath', _operation='DOT_PRODUCT'); L(bv.outputs[0], d.inputs[0]); L(ge.outputs['Normal'], d.inputs[1]); q = no(t, 'MapRange'); L(d.outputs['Value'], q.inputs['Value']); q.inputs['From Min'].default_value = .985; q.inputs['From Max'].default_value = .90
    k = no(t, 'MapRange'); L(r.outputs['Fac'], k.inputs['Value']); k.inputs['From Min'].default_value = .40; k.inputs['From Max'].default_value = .60; w = no(t, 'Math', _operation='MULTIPLY'); L(q.outputs[0], w.inputs[0]); L(k.outputs[0], w.inputs[1]); wg = no(t, 'Math', _operation='MULTIPLY', _use_clamp=True); L(w.outputs[0], wg.inputs[0]); wg.inputs[1].default_value = gasto
    v = no(t, 'MapRange'); L(r.outputs['Fac'], v.inputs['Value']); v.inputs['From Min'].default_value = .3; v.inputs['From Max'].default_value = .7; v.inputs['To Min'].default_value = .62; v.inputs['To Max'].default_value = 1.25; c = no(t, 'RGB'); c.outputs[0].default_value = (*cor, 1); s = no(t, 'VectorMath', _operation='SCALE'); L(c.outputs[0], s.inputs[0]); L(v.outputs[0], s.inputs['Scale'])
    x = no(t, 'Mix', _data_type='RGBA'); L(wg.outputs[0], x.inputs[0]); L(s.outputs[0], x.inputs[6]); x.inputs[7].default_value = (.36, .35, .33, 1); L(x.outputs[2], b.inputs['Base Color'])
    ro = no(t, 'MapRange'); L(r.outputs['Fac'], ro.inputs['Value']); ro.inputs['From Min'].default_value = .3; ro.inputs['From Max'].default_value = .7; ro.inputs['To Min'].default_value = asp + .16; ro.inputs['To Max'].default_value = asp - .06; L(ro.outputs[0], b.inputs['Roughness'])
    b1 = no(t, 'Bump', Strength=.25, Distance=.006); L(fi.outputs['Fac'], b1.inputs['Height']); am = no(t, 'TexNoise', Scale=.35, Detail=2.); L(O, am.inputs['Vector']); b2 = no(t, 'Bump', Strength=.35, Distance=.05); L(am.outputs['Fac'], b2.inputs['Height']); L(b1.outputs[0], b2.inputs['Normal']); L(b2.outputs[0], b.inputs['Normal']); return m


def nogueira(nome='nogueira'):
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; g = no(t, 'TexCoord'); O = g.outputs['Object']
    mp = no(t, 'Mapping'); L(O, mp.inputs[0]); mp.inputs['Scale'].default_value = (.05, 1.1, .7); mp.inputs['Rotation'].default_value = (0, .12, 0); a = no(t, 'TexNoise', Scale=1., Detail=3., Distortion=.8); L(mp.outputs[0], a.inputs['Vector']); an = no(t, 'Math', _operation='MULTIPLY'); L(a.outputs['Fac'], an.inputs[0]); an.inputs[1].default_value = 22; pp = no(t, 'Math', _operation='PINGPONG'); L(an.outputs[0], pp.inputs[0]); pp.inputs[1].default_value = 1.
    mf = no(t, 'Mapping'); L(O, mf.inputs[0]); mf.inputs['Scale'].default_value = (.6, 22, 22); f = no(t, 'TexNoise', Scale=1., Detail=6., Roughness=.7); L(mf.outputs[0], f.inputs['Vector']); s = no(t, 'Math', _operation='MULTIPLY_ADD'); L(pp.outputs[0], s.inputs[0]); s.inputs[1].default_value = .38; q = no(t, 'Math', _operation='MULTIPLY'); L(f.outputs['Fac'], q.inputs[0]); q.inputs[1].default_value = .8; L(q.outputs[0], s.inputs[2])
    c = no(t, 'ValToRGB'); L(s.outputs[0], c.inputs[0]); e = c.color_ramp.elements; e[0].position, e[0].color = .22, (.022, .009, .004, 1); e[1].position, e[1].color = .82, (.20, .082, .030, 1)
    su = no(t, 'TexNoise', Scale=.4, Detail=8.); L(O, su.inputs['Vector']); mr = no(t, 'MapRange'); L(su.outputs['Fac'], mr.inputs['Value']); mr.inputs['From Min'].default_value = .3; mr.inputs['From Max'].default_value = .7; mr.inputs['To Min'].default_value = .55; mr.inputs['To Max'].default_value = 1.2; v = no(t, 'VectorMath', _operation='SCALE'); L(c.outputs[0], v.inputs[0]); L(mr.outputs[0], v.inputs['Scale']); L(v.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .55; b.inputs['Specular IOR Level'].default_value = .32
    # amassados e riscos de quem já carregou isto antes
    vo = no(t, 'TexVoronoi', Scale=.8); L(O, vo.inputs['Vector']); am = no(t, 'MapRange'); L(vo.outputs['Distance'], am.inputs['Value']); am.inputs['From Min'].default_value = .05; am.inputs['From Max'].default_value = .16; b1 = no(t, 'Bump', Strength=.4, Distance=.012); L(f.outputs['Fac'], b1.inputs['Height']); b2 = no(t, 'Bump', Strength=.5, Distance=.03); L(am.outputs[0], b2.inputs['Height']); L(b1.outputs[0], b2.inputs['Normal']); L(b2.outputs[0], b.inputs['Normal']); return m


def poe(o, m, pai, bis=0., seg=4):
    o.data.materials.append(m); o.parent = pai
    if bis:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bis; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = np.radians(28); b.harden_normals = False
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); e = o.modifiers.new('n', 'WEIGHTED_NORMAL'); e.keep_sharp = False; return o


def lado(pts, esp, m, pai, bis=.18, y=0., suave=False, seg=4):
    """Contorno na vista de lado (pixels da referência), com espessura em y."""
    q = np.array([p(*a) for a in pts])
    if suave:
        from scipy.interpolate import splprep, splev
        t, _ = splprep(np.vstack([q, q[:1]]).T, s=0, per=True); q = np.stack(splev(np.linspace(0, 1, 90, endpoint=False), t), 1)
    n = len(q); V = [(a, y - esp / 2, b) for a, b in q] + [(a, y + esp / 2, b) for a, b in q]; F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    o = fardas.objeto('chapa', V, F); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return poe(o, m, pai, bis, seg)


def eixo_x(perfil, y, z, m, pai, n=48):
    """Peça torneada ao longo do cano: perfil (x em cm, raio)."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); V = [(x, y + r * np.cos(t), z + r * np.sin(t)) for x, r in perfil for t in a]; k = len(perfil); return poe(fardas.objeto('torno', V, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(k - 1) for j in range(n)]), m, pai)


def pino(x, y, r, esp, m, pai, fenda=None):
    X, Z = p(x, y)
    for s in (1, -1):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r, depth=.5, location=(X, s * (esp / 2 - .19), Z), rotation=(np.pi / 2, 0, 0)); poe(bpy.context.object, m, pai, .04, 3)
        if fenda:
            bpy.ops.mesh.primitive_cube_add(size=1, location=(X, s * (esp / 2 + .055), Z), rotation=(0, .5, 0)); o = bpy.context.object; o.scale = (r * 1.7, .02, .07); poe(o, fenda, pai)


def stg():
    pai = bpy.data.objects.new('stg', None); bpy.context.scene.collection.objects.link(pai)
    A, E, C, W = aco('fosfato', (.115, .112, .105)), aco('escuro', (.045, .047, .052), .38), aco('claro', (.135, .130, .122), .42, 1.2), nogueira(); preto = aco('fundo', (.008, .008, .009), .6, 0.); G = nogueira('punho')
    # coronha
    lado([[74, 147], [245, 144], [300, 153], [400, 150], [485, 112], [522, 110], [522, 246], [470, 256], [300, 330], [160, 396], [98, 404], [72, 400]], 4.3, W, pai, .85, seg=7); lado([[66, 146], [78, 145], [78, 404], [70, 404]], 4.35, A, pai, .12); pino(430, 200, .42, 4.3, E, pai, preto); pino(150, 330, .35, 4.3, E, pai, preto)
    # caixa em chapa estampada: tubo de cima, corpo e a dobra que corre pelo lado
    lado([[518, 108], [646, 108], [646, 246], [518, 246]], 4.5, C, pai, .55, seg=6); lado([[640, 112], [912, 108], [912, 192], [640, 192]], 4.1, A, pai, .95, seg=7); lado([[640, 186], [912, 186], [938, 302], [870, 306], [652, 274]], 3.5, E, pai, .22)
    lado([[904, 106], [1200, 108], [1200, 212], [1122, 216], [1100, 238], [1100, 294], [920, 294], [904, 262]], 4.7, A, pai, .55, seg=6)
    lado([[660, 176], [900, 174], [900, 186], [660, 188]], 4.35, A, pai, .13); lado([[925, 196], [1190, 196], [1190, 205], [925, 205]], 4.95, A, pai, .12); lado([[700, 206], [880, 206], [896, 262], [710, 246]], 3.72, E, pai, .12)
    for x in (955, 1000, 1045):  # estampas em pé no alojamento do carregador
        lado([[x, 218], [x + 14, 218], [x + 14, 284], [x, 284]], 4.98, A, pai, .14)
    # janela de ejeção com a tampa aberta (lado direito, -y) e alavanca de manejo
    lado([[968, 134], [1092, 134], [1092, 172], [968, 172]], .3, preto, pai, .06, -2.26); lado([[962, 172], [1098, 172], [1098, 180], [962, 180]], .75, E, pai, .1, -2.55); lado([[962, 178], [1098, 178], [1098, 212], [962, 212]], .16, E, pai, .06, -2.72); lado([[700, 134], [900, 134], [900, 146], [700, 146]], .12, preto, pai, .03, -2.03)
    X, Z = p(880, 140); bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=.52, depth=2.6, location=(X, 3.1, Z), rotation=(np.pi / 2, 0, 0)); poe(bpy.context.object, E, pai, .2)
    # punho em duas talas, guarda-mato, gatilho, trava
    lado([[662, 274], [752, 284], [715, 350], [652, 452], [626, 462], [564, 424], [566, 402], [620, 340]], 3.6, G, pai, .7, seg=7); lado([[655, 278], [664, 276], [572, 424], [562, 418]], 1.9, E, pai, .1); pino(655, 372, .42, 3.6, E, pai, preto)
    g = [(*p(752, 286),), p(748, 330), p(765, 358), p(820, 366), p(858, 360), p(872, 330), p(880, 300)]; cv = np.array(fardas.curva([(a, 0, b) for a, b in g], 50)); V, F = [], []
    for i, c in enumerate(cv):
        t = np.gradient(cv, axis=0)[i]; t = t / np.linalg.norm(t); nn = np.array([-t[2], 0, t[0]]); V += [c + nn * .11 + [0, .75, 0], c + nn * .11 - [0, .75, 0], c - nn * .11 - [0, .75, 0], c - nn * .11 + [0, .75, 0]]
        if i:
            F += [(4 * i - 4 + j, 4 * i - 4 + (j + 1) % 4, 4 * i + (j + 1) % 4, 4 * i + j) for j in range(4)]
    poe(fardas.objeto('guarda', V, F), E, pai, .05); lado([[792, 296], [806, 296], [800, 326], [788, 344], [780, 342], [790, 322]], .8, C, pai, .12); pino(690, 262, .5, 3.7, C, pai); pino(745, 226, .36, 3.7, C, pai); pino(850, 240, .36, 3.7, C, pai); pino(668, 214, .55, 3.7, A, pai)
    # carregador curvo, com as estrias
    lado([[978, 286], [1092, 286], [1097, 345], [1107, 402], [1122, 460], [1142, 520], [1166, 582], [1194, 640], [1090, 690], [1058, 625], [1030, 560], [1008, 495], [992, 430], [983, 360]], 3.0, E, pai, .32, seg=5)
    for a, b in ((.16, .27), (.42, .53), (.70, .81)):
        f = np.array([[980, 330], [987, 400], [1000, 465], [1022, 530], [1046, 590], [1072, 645]], float); t = np.array([[1095, 325], [1106, 395], [1121, 456], [1141, 516], [1163, 574], [1180, 612]], float); lado([*(f + (t - f) * a), *(f + (t - f) * b)[::-1]], 3.22, E, pai, .1)
    lado([[1084, 684], [1196, 632], [1206, 652], [1094, 704]], 3.5, A, pai, .16); lado([[1106, 250], [1122, 250], [1124, 292], [1108, 292]], 1.5, C, pai, .1)
    # alça de mira
    lado([[956, 110], [956, 92], [1112, 88], [1142, 110]], 2.4, E, pai, .15); lado([[966, 84], [1118, 80], [1118, 88], [966, 92]], 1.5, A, pai, .06); lado([[958, 62], [976, 62], [978, 92], [956, 92]], 1.7, E, pai, .1); pino(1108, 92, .3, 2.6, C, pai)
    # telha de chapa com os furos, braçadeira, tubo do gás, cano, massa de mira com protetor
    lado([[1195, 112], [1565, 112], [1565, 197], [1500, 197], [1240, 220], [1195, 204]], 4.5, A, pai, 1.05, seg=8)
    for s in (1, -1):
        for x in (1262, 1330, 1398, 1466, 1534):
            X, Z = p(x, 172); bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=.62, depth=.10, location=(X, s * 2.225, Z), rotation=(np.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (1.5, 1, 1); poe(o, preto, pai); bpy.ops.mesh.primitive_torus_add(major_radius=.64, minor_radius=.075, major_segments=48, minor_segments=10, location=(X, s * 2.25, Z), rotation=(np.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (1.48, 1, 1); poe(o, A, pai)
    lado([[1560, 108], [1642, 108], [1642, 202], [1560, 202]], 4.0, C, pai, .7, seg=6); xx = lambda v: (v - 1000) * K; gz, cz = (177 - 127) * K, 0.
    eixo_x([(xx(1600), .62), (xx(1738), .62), (xx(1738), .78), (xx(1756), .78), (xx(1760), .5), (xx(1790), .5), (xx(1794), .001)], 0, gz, A, pai); eixo_x([(xx(1600), .92), (xx(1700), .92), (xx(1704), .80), (xx(1900), .80), (xx(1901), .98), (xx(1940), .98), (xx(1943), .9), (xx(1943), .42), (xx(1900), .40)], 0, cz, E, pai)
    for k in range(9):  # recartilho da porca da boca
        x = xx(1905 + k * 3.8); eixo_x([(x, .98), (x + .03, 1.03), (x + .10, 1.03), (x + .13, .98)], 0, cz, E, pai)
    lado([[1840, 200], [1912, 200], [1904, 150], [1896, 96], [1864, 96], [1856, 150]], 2.1, A, pai, .3); lado([[1872, 60], [1886, 60], [1888, 98], [1870, 98]], .35, E, pai, .05); X, Z = p(1879, 66); bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.05, depth=2.2, end_fill_type='NOTHING', location=(X, 0, Z), rotation=(0, np.pi / 2, 0)); o = bpy.context.object; s = o.modifiers.new('e', 'SOLIDIFY'); s.thickness = .13; poe(o, E, pai)
    # argola e bandoleira de lona, frouxa no caixote
    for x, y in ((1600, 214), (470, 262)):
        X, Z = p(x, y); bpy.ops.mesh.primitive_torus_add(major_radius=.85, minor_radius=.13, major_segments=40, minor_segments=12, location=(X, 0, Z - .55), rotation=(.2, .0, 0)); poe(bpy.context.object, E, pai)
    return pai


def bandoleira(pts, m, larg=1.5):
    """Tira de lona pelos pontos (x, y, z), deitada no chão."""
    c = np.array(fardas.curva(pts, 220)); t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; up = np.array([0, 0, 1.]); l = np.cross(up, t); l /= np.linalg.norm(l, axis=1)[:, None]; P = np.stack([c + l * larg * k + up * .04 * np.sin(np.arange(220) * .22)[:, None] for k in np.linspace(-1, 1, 7)], 1); v, f = fardas.grade((P, np.tile(up, (220, 7, 1))), .16); o = fardas.objeto('bandoleira', v, f); o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(f)); return o
