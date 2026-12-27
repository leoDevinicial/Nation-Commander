"""Ferramentas da forja das patentes (Blender/Cycles): ligas de metal, chapas facetadas, peças do jogo, luz e câmera.
A insígnia fica no plano x/y, de frente para a câmera (+z), em cerca de 2,8 unidades."""
import math, os, random
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

PECAS = os.environ.get('PECAS', 'pecas')
TAU = math.tau
S = None


def begin(res=900, samples=64):
    global S
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S = bpy.context.scene
    S.render.engine = 'CYCLES'
    S.cycles.samples = samples
    S.cycles.use_denoising = True
    S.cycles.max_bounces = 5
    S.cycles.sample_clamp_indirect = 4
    S.render.resolution_x = S.render.resolution_y = res
    S.render.film_transparent = True
    S.render.image_settings.color_mode = 'RGBA'
    S.view_settings.view_transform = 'AgX'
    S.view_settings.look = 'AgX - High Contrast'
    S.view_settings.exposure = 0.25
    MATS.clear()
    random.seed(7)


# ---------------------------------------------------------------- ligas
MATS = {}
LIGAS = {  # cor, aspereza, cor do fundo dos sulcos, quanto a quina clareia, grão
    'ferro': ((.165, .148, .135), .50, (.060, .026, .012), .55, .5),
    'ferroesc': ((.085, .080, .078), .52, (.030, .014, .008), .5, .5),
    'aco': ((.31, .325, .35), .34, (.035, .035, .040), .6, .3),
    'acoesc': ((.105, .115, .132), .36, (.012, .013, .016), .7, .3),
    'bronze': ((.46, .235, .105), .34, (.030, .022, .012), .6, .35),
    'bronzeesc': ((.17, .088, .045), .40, (.014, .010, .007), .6, .35),
    'latao': ((.70, .47, .20), .32, (.050, .028, .010), .5, .45),
    'latesc': ((.27, .17, .075), .40, (.022, .013, .006), .6, .45),
    'prata': ((.56, .575, .60), .27, (.030, .031, .036), .4, .2),
    'prataesc': ((.20, .212, .235), .30, (.014, .015, .018), .6, .25),
    'ouro': ((.80, .50, .165), .27, (.060, .026, .006), .4, .25),
    'negro': ((.040, .043, .051), .30, (.004, .004, .005), 1.0, .2),
}


def liga(n):
    if n in MATS:
        return MATS[n]
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    bsdf = N['Principled BSDF']
    if n.startswith(('brasa', 'luz')):  # brasa: do vermelho escuro ao laranja vivo, em manchas; luz: âmbar
        fogo = n.startswith('brasa')
        k = float(n[5 if fogo else 3:] or 1)
        co, no, ra = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeTexNoise'), N.new('ShaderNodeValToRGB')
        no.inputs['Scale'].default_value = 14 if fogo else 5
        no.inputs['Detail'].default_value = 5
        L.new(co.outputs['Position'], no.inputs['Vector']); L.new(no.outputs['Fac'], ra.inputs['Fac'])
        e = ra.color_ramp.elements
        e[0].position, e[1].position = .34, .66
        e[0].color, e[1].color = ((.30, .012, .001, 1), (1, .30, .02, 1)) if fogo else ((.95, .22, .012, 1), (1, .40, .04, 1))
        bsdf.inputs['Base Color'].default_value = (.03, .01, .005, 1)
        bsdf.inputs['Roughness'].default_value = .6
        L.new(ra.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = k
        MATS[n] = m
        return m
    cor, asp, fundo, quina, grao = LIGAS[n]
    bsdf.inputs['Metallic'].default_value = 1
    # quina gasta: onde a normal arredondada foge da normal da face
    bev = N.new('ShaderNodeBevel'); bev.samples = 4; bev.inputs['Radius'].default_value = .014
    geo = N.new('ShaderNodeNewGeometry')
    dot = N.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
    L.new(bev.outputs[0], dot.inputs[0]); L.new(geo.outputs['True Normal'], dot.inputs[1])
    edge = N.new('ShaderNodeMapRange'); edge.inputs[1].default_value = .995; edge.inputs[2].default_value = .86; edge.inputs[3].default_value = 0; edge.inputs[4].default_value = 1
    L.new(dot.outputs['Value'], edge.inputs[0])
    # sulco escurecido
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 4; ao.inputs['Distance'].default_value = .16
    aor = N.new('ShaderNodeMapRange'); aor.inputs[1].default_value = .25; aor.inputs[2].default_value = .85
    L.new(ao.outputs['AO'], aor.inputs[0])
    co = N.new('ShaderNodeTexCoord')
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 3.2; n1.inputs['Detail'].default_value = 6; n1.inputs['Roughness'].default_value = .62
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 1; n2.inputs['Detail'].default_value = 4
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (70, 5, 30); mp.inputs['Rotation'].default_value = (0, 0, .5)
    src = co.outputs['Object']
    L.new(src, n1.inputs['Vector']); L.new(src, mp.inputs['Vector']); L.new(mp.outputs[0], n2.inputs['Vector'])
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'tom'

    def mix(kind, f, a, b):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = kind
        for s, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, 'is_output'):
                L.new(v, x.inputs[s])
            else:
                x.inputs[s].default_value = v
        return x.outputs[2]

    def mth(op, a, b, clamp=False):
        x = N.new('ShaderNodeMath'); x.operation = op; x.use_clamp = clamp
        for s, v in ((0, a), (1, b)):
            if hasattr(v, 'is_output'):
                L.new(v, x.inputs[s])
            else:
                x.inputs[s].default_value = v
        return x.outputs[0]
    base = mix('MULTIPLY', 1.0, (*cor, 1), at.outputs['Color'])
    mot = N.new('ShaderNodeMapRange'); mot.inputs[1].default_value = .3; mot.inputs[2].default_value = .7; mot.inputs[3].default_value = 1 - .55 * grao; mot.inputs[4].default_value = 1 + .25 * grao
    L.new(n1.outputs['Fac'], mot.inputs[0])
    comb = N.new('ShaderNodeCombineColor')
    for i in range(3):
        L.new(mot.outputs[0], comb.inputs[i])
    base = mix('MULTIPLY', 1.0, base, comb.outputs[0])
    claro = tuple(min(1, c * 1.5 + .10) for c in cor)
    ef = mth('MULTIPLY', edge.outputs[0], quina)
    base = mix('MIX', ef, base, (*claro, 1))
    base = mix('MIX', mth('SUBTRACT', 1.0, aor.outputs[0]), base, (*fundo, 1))
    L.new(base, bsdf.inputs['Base Color'])
    r = mth('ADD', asp, mth('MULTIPLY', mth('SUBTRACT', n1.outputs['Fac'], .5), .55 * grao + .12))
    r = mth('ADD', r, mth('MULTIPLY', mth('SUBTRACT', n2.outputs['Fac'], .5), .16))
    r = mth('ADD', r, mth('MULTIPLY', mth('SUBTRACT', 1.0, aor.outputs[0]), .3), True)
    L.new(r, bsdf.inputs['Roughness'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .10 + .25 * grao; bp.inputs['Distance'].default_value = .012
    L.new(n1.outputs['Fac'], bp.inputs['Height']); L.new(bev.outputs[0], bp.inputs['Normal'])
    L.new(bp.outputs[0], bsdf.inputs['Normal'])
    MATS[n] = m
    return m


# ---------------------------------------------------------------- malhas
def obj(verts, faces, mat, tom=None, name='p'):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.materials.append(liga(mat))
    a = me.color_attributes.new('tom', 'FLOAT_COLOR', 'CORNER')
    n = len(me.loops)
    if tom is None:
        a.data.foreach_set('color', np.ones(n * 4, 'f4'))
    else:
        a.data.foreach_set('color', np.asarray(tom, 'f4').ravel())
    me.validate()
    o = bpy.data.objects.new(name, me)
    S.collection.objects.link(o)
    return o


def area(p):
    return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2


def offset(pts, d):
    """Recuo com quina viva (o mesmo número de pontos). d > 0 = para dentro."""
    n = len(pts)
    out = []
    for i in range(n):
        a, b, c = (Vector(pts[i - 1][:2]), Vector(pts[i][:2]), Vector(pts[(i + 1) % n][:2]))
        e1, e2 = (b - a).normalized(), (c - b).normalized()
        n1, n2 = Vector((-e1.y, e1.x)), Vector((-e2.y, e2.x))
        m = n1 + n2
        k = m.length_squared
        m = m * (2 / k) if k > .15 else n1
        out.append(tuple(b + m * d))
    return out


def loft(pts, prof, mat, cap=True, back=True):
    """Contorno que sobe por (recuo, z): é a chapa com moldura, o anel, a lâmina."""
    if area(pts) < 0:
        pts = pts[::-1]
    n = len(pts)
    V, F = [], []
    for d, z in prof:
        V += [(x, y, z) for x, y in (offset(pts, d) if d else pts)]
    for k in range(len(prof) - 1):
        for i in range(n):
            j = (i + 1) % n
            F.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    if cap:
        F.append(tuple(range((len(prof) - 1) * n, len(prof) * n)))
    elif back:  # anel fechado
        k = len(prof) - 1
        for i in range(n):
            j = (i + 1) % n
            F.append((k * n + i, k * n + j, j, i))
    if back and cap:
        F.append(tuple(range(n - 1, -1, -1)))
    return obj(V, F, mat)


def plate(pts, z0, z1, mat, b=.02):
    return loft(pts, [(0, z0), (0, z1 - b), (b, z1)], mat)


def circle(r, n=48, a0=0., x=0., y=0., ry=None):
    return [(x + r * math.cos(a0 + TAU * i / n), y + (ry or r) * math.sin(a0 + TAU * i / n)) for i in range(n)]


def ring(r0, r1, z0, z1, mat, n=64, b=.025, x=0, y=0, a0=0.):
    """Anel de seção chanfrada (r0 dentro, r1 fora)."""
    w = r1 - r0
    k = math.cos(math.pi / n)
    return loft(circle(r1, n, a0, x, y), [(0, z0), (0, z1 - b), (b * k, z1), ((w - b) * k, z1), (w * k, z1 - b), (w * k, z0)], mat, cap=False)


def blade(L, w, h, mat, tip=.35, tail=.0, x=0, y=0, rot=0., z=0., sulco=0.):
    """Lâmina facetada ao longo de +y (a base em 0): espinha alta, ponta e, com `tail`, a base também afiada."""
    if sulco:
        V = [(0, 0), (w, tail), (w * .92, L - tip), (0, L), (-w * .92, L - tip), (-w, tail)]
    y0 = 0
    P = [(0, y0, 0), (w, tail, 0), (w * .94, L - tip, 0), (0, L, 0), (-w * .94, L - tip, 0), (-w, tail, 0)]
    if not tail:
        P[0] = (0, 0, 0); P[1] = (w, 0, 0); P[5] = (-w, 0, 0)
    n = 6
    V = [(a, b, 0) for a, b, _ in P] + [(0, max(tail, 0), h), (0, L - tip, h)]
    F = [(5, 4, 3, 2, 1, 0), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6), (0, 1, 6)]
    o = obj(V, F, mat)
    o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z')
    return o


def box(w, h, d, mat, at=(0, 0, 0), rot=(0, 0, 0), b=.015):
    o = loft([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], [(b, -d / 2), (0, -d / 2 + b), (0, d / 2 - b), (b, d / 2)], mat)
    o.matrix_world = Matrix.Translation(at) @ eul(rot)
    return o


def eul(r):
    return Matrix.Rotation(r[2], 4, 'Z') @ Matrix.Rotation(r[1], 4, 'Y') @ Matrix.Rotation(r[0], 4, 'X')


def rivet(x, y, z, r=.045, mat='aco', n=8):
    return loft(circle(r, n, .2, x, y), [(0, z - .03), (0, z + r * .25), (r * .35, z + r * .75), (r * .72, z + r * .95)], mat)


def bolt(x, y, z, r=.055, mat='aco'):
    loft(circle(r * 1.35, 12, 0, x, y), [(0, z - .02), (0, z + r * .2), (.008, z + r * .3)], mat)
    return loft(circle(r, 6, random.random(), x, y), [(0, z), (0, z + r * .75), (r * .2, z + r * .95)], mat)


def cyl(r0, r1, L, mat, M, n=16):
    """Tronco de cone de n lados ao longo de +x, com a matriz M."""
    V = [(0, r0 * math.cos(TAU * i / n), r0 * math.sin(TAU * i / n)) for i in range(n)] + [(L, r1 * math.cos(TAU * i / n), r1 * math.sin(TAU * i / n)) for i in range(n)]
    F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    o = obj(V, F, mat)
    o.matrix_world = M
    return o


def cut(alvos, cutter):
    """Tira `cutter` de cada alvo e some com ele."""
    for t in alvos if isinstance(alvos, (list, tuple)) else [alvos]:
        m = t.modifiers.new('c', 'BOOLEAN')
        m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = cutter
        bpy.context.view_layer.objects.active = t
        bpy.ops.object.modifier_apply(modifier='c')
    bpy.data.objects.remove(cutter)


def prisma(pts, z0, z1, mat='negro'):
    return loft(pts, [(0, z0), (0, z1)], mat)


def furo(alvos, x, y, z, r=.10, mat='ferro', fundo='ferroesc', brasa=None, seed=3):
    """O furo de bala da Sentinela: atravessa a chapa, com a borda virada para fora em pétalas."""
    rnd = random.Random(seed)
    n = 11
    rr = [r * (.86 + .28 * rnd.random()) for _ in range(n)]
    P = [(x + rr[i] * math.cos(TAU * i / n), y + rr[i] * math.sin(TAU * i / n)) for i in range(n)]
    if alvos:
        cut(alvos, prisma(P, z - .6, z + .4))
    V, F = [], []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        k = .035 + .05 * rnd.random()
        V += [(x + rr[i] * 1.75 * c, y + rr[i] * 1.75 * s, z - .004), (x + rr[i] * 1.18 * c, y + rr[i] * 1.18 * s, z + k), (x + rr[i] * .98 * c, y + rr[i] * .98 * s, z + k * .8), (x + rr[i] * .93 * c, y + rr[i] * .93 * s, z - .12)]
    for i in range(n):
        j = (i + 1) % n
        for q in range(3):
            F.append((i * 4 + q, j * 4 + q, j * 4 + q + 1, i * 4 + q + 1))
    obj(V, F, mat)
    if brasa:
        obj([(px, py, z - .11) for px, py in P], [tuple(range(n))], brasa)


def peca(nome, mat, M, tom=.55, mats=None):
    """Modelo do jogo em metal: a cor original vira claro e escuro da mesma liga."""
    a = np.fromfile(f'{PECAS}/{nome}.bin', '<f4').reshape(-1, 6).astype('f8')
    p, c = a[:, :3], a[:, 3:]
    t0 = p.reshape(-1, 3, 3)
    ok = np.linalg.norm(np.cross(t0[:, 1] - t0[:, 0], t0[:, 2] - t0[:, 0]), axis=1) > 1e-9
    p, c = p[np.repeat(ok, 3)], c[np.repeat(ok, 3)]
    lum = (c @ [.3, .55, .15]) ** .5
    ref = np.median(lum)
    k = np.clip(1 + (lum / max(ref, .05) - 1) * tom, .28, 1.22)
    tomv = np.ones((len(p), 4)); tomv[:, :3] = k[:, None]
    o = obj(p.tolist(), np.arange(len(p)).reshape(-1, 3).tolist(), mat, tomv, nome)
    o.matrix_world = M
    return o


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(a, ax):
    return Matrix.Rotation(math.radians(a), 4, ax)


def E(x, y=None, z=None):
    return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


def junto(objs, M):
    for o in objs:
        o.matrix_world = M @ o.matrix_world


def novos(f):
    """Roda f e devolve o que ela criou."""
    antes = set(S.collection.objects)
    f()
    return [o for o in S.collection.objects if o not in antes]


# ---------------------------------------------------------------- formas
def escudo(w=1.05, top=1.12, bot=-1.35, ombro=.12, meio=.1):
    """Escudo de quinas, um pouco côncavo em cima."""
    r = [(0, top - ombro * .55), (w * .55, top), (w, top - ombro), (w * 1.0, meio), (w * .86, -.45), (w * .52, -.98), (0, bot)]
    return r + [(-x, y) for x, y in r[-2:0:-1]]


def chanfrada(w, h, c, y=0):
    w, h = w / 2, h / 2
    return [(x, yy + y) for x, yy in [(-w + c, -h), (w - c, -h), (w, -h + c), (w, h - c), (w - c, h), (-w + c, h), (-w, h - c), (-w, -h + c)]]


def grau(n, y=-1.64, mat='acoesc', risca='latao'):
    """Plaqueta de baixo: um, dois ou três frisos. É o que diz o grau de longe."""
    w = .30 + .17 * n
    P = [(-w, y + .10), (-w + .10, y - .10), (w - .10, y - .10), (w, y + .10)]
    loft(P, [(0, -.04), (0, .13), (.022, .16), (.05, .16), (.062, .14)], mat)
    for i in range(n):
        x = (i - (n - 1) / 2) * .2
        o = loft([(-.036, -.062), (.036, -.062), (.036, .062), (-.036, .062)], [(0, .1), (0, .175), (.03, .215)], risca)
        o.matrix_world = T(x, y + .002, 0)


# ---------------------------------------------------------------- luz e câmera
def luz(tipo, at, mira, forca, size, size_y=None, cor=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA')
    l.energy = forca; l.color = cor
    l.shape = 'RECTANGLE'; l.size = size; l.size_y = size_y or size
    o = bpy.data.objects.new('l', l)
    o.location = at
    o.rotation_euler = (Vector(mira) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    S.collection.objects.link(o)


def render(path, cy=-.13, alt=3.62):
    luz('chave', (-3.4, 4.6, 4.4), (0, 0, 0), 430, 2.2, cor=(1, .95, .88))
    luz('topo', (.6, 5.2, 1.0), (0, .2, 0), 300, 4.4, .7)
    luz('recorte', (4.6, .4, 1.3), (0, 0, 0), 330, .9, 4.6, cor=(.78, .88, 1))
    luz('recorte2', (-4.6, -1.0, .9), (0, 0, 0), 150, .7, 4.2, cor=(.85, .92, 1))
    luz('frente', (1.6, -.6, 8.0), (0, 0, 0), 62, 3.0, cor=(1, .97, .93))
    luz('baixo', (.4, -4.4, 2.8), (0, -.3, 0), 75, 3.6, .8, cor=(1, .82, .62))
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.055, .062, .075, 1)
    c = bpy.data.cameras.new('c'); c.lens = 85; c.sensor_width = 36
    o = bpy.data.objects.new('c', c); S.collection.objects.link(o)
    d = alt / 2 / math.tan(c.angle / 2)
    o.location = (0, cy, d); S.camera = o
    S.render.filepath = path
    bpy.ops.render.render(write_still=True)


def montanha(x, y, w, h, z, mat, neve=0., seed=1, prof=.34):
    """Pico facetado de base em y; `neve` cobre essa fração de cima, com a borda em dentes."""
    rnd = random.Random(seed)
    n = 7
    topo = Vector((x + w * .06 * (rnd.random() - .5), y + h, z + prof * .25))
    # crista que desce para a frente, um pouco torta, e a silhueta dos dois lados
    crista = [topo.lerp(Vector((x + w * (.10 - .22 * rnd.random()), y, z + prof)), k) + Vector((w * .045 * (1 if i % 2 else -1) * (k > 0), 0, 0)) for i, k in enumerate([0, .28, .52, .78, 1])]
    esq = [topo.lerp(Vector((x - w / 2, y, z)), k) + Vector((0, h * .05 * (1 if i % 2 else -1) * (0 < k < 1), 0)) for i, k in enumerate([0, .28, .52, .78, 1])]
    dire = [topo.lerp(Vector((x + w / 2, y, z)), k) + Vector((0, h * .05 * (-1 if i % 2 else 1) * (0 < k < 1), 0)) for i, k in enumerate([0, .24, .52, .74, 1])]
    meioe = [a.lerp(b, .5) + Vector((0, h * .02 * (1 if i % 2 else -1), -.05 * (i % 2) * prof)) for i, (a, b) in enumerate(zip(crista, esq))]
    meiod = [a.lerp(b, .45) + Vector((0, h * .02 * (1 if i % 2 else -1), .10 * (i % 2) * prof)) for i, (a, b) in enumerate(zip(crista, dire))]
    faixas = [esq, meioe, crista, meiod, dire]
    V = [v for f in faixas for v in f]
    F = []
    for a in range(4):
        for i in range(4):
            p, q = a * 5 + i, (a + 1) * 5 + i
            if (a + i) % 2:
                F += [(p, p + 1, q), (q, p + 1, q + 1)]
            else:
                F += [(p, p + 1, q + 1), (p, q + 1, q)]
    ok = [f for f in F if (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).length > 1e-6]
    obj(V, ok, mat)
    if neve:
        G = []
        k = [neve * (.8 + .5 * rnd.random() + (.35 if i in (1, 3) else 0)) for i in range(5)]
        base = [topo.lerp(f[-1], min(k[i], .9)) for i, f in enumerate(faixas)]
        fora = Vector((0, 0, .035))
        VV = [topo + Vector((0, .02, .03))] + [b + fora for b in base] + [b for b in base]
        for i in range(4):
            G += [(0, 1 + i, 2 + i), (1 + i, 6 + i, 7 + i), (1 + i, 7 + i, 2 + i)]
        obj(VV, G, 'prata')
