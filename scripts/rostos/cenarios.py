"""Lugares da abertura, renderizados no Blender e desfocados como fundo de retrato: sala do estado-maior, abrigo do rádio e linha de frente.
Nenhuma escrita, nenhum símbolo, nenhum lugar real. Uso: ANNY=<anny/data> python scripts/rostos/cenarios.py vidal|lin|moreno [amostras] [largura]"""
import os, sys
import bpy
import numpy as np
from mathutils import Vector, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

R = np.random.default_rng(5)


def mat(nome, cor, asp=.7, metal=0., emite=0., ruido=0., escala=6., relevo=0.):
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*cor, 1); b.inputs['Roughness'].default_value = asp; b.inputs['Metallic'].default_value = metal
    if emite:
        b.inputs['Emission Color'].default_value = (*cor, 1); b.inputs['Emission Strength'].default_value = emite
    if ruido or relevo:
        c = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = escala; n.inputs['Detail'].default_value = 8; t.links.new(c.outputs['Object'], n.inputs['Vector'])
        if ruido:
            r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; r.inputs['To Min'].default_value = 1 - ruido; r.inputs['To Max'].default_value = 1 + ruido
            x = t.nodes.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; x.inputs[0].default_value = cor; t.links.new(n.outputs['Fac'], r.inputs['Value']); t.links.new(r.outputs['Result'], x.inputs['Scale']); t.links.new(x.outputs['Vector'], b.inputs['Base Color'])
        if relevo:
            u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = relevo; t.links.new(n.outputs['Fac'], u.inputs['Height']); t.links.new(u.outputs['Normal'], b.inputs['Normal'])
    return m


def caixa(c, d, m, rot=(0, 0, 0), chanfro=.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.scale = d; o.data.materials.append(m)
    if chanfro:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); q = o.modifiers.new('b', 'BEVEL'); q.width = chanfro; q.segments = 2
    return o


def cil(c, r, h, m, rot=(0, 0, 0), n=24, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h, location=c, rotation=rot); o = bpy.context.object; o.data.materials.append(m); return o


def luz(tipo, c, cor, w, tam=.5, alvo=None):
    d = bpy.data.lights.new('l', tipo); d.color = cor; d.energy = w
    if tipo == 'AREA':
        d.size = tam
    elif tipo != 'SUN':
        d.shadow_soft_size = tam
    o = bpy.data.objects.new('l', d); o.location = c; bpy.context.scene.collection.objects.link(o)
    if alvo is not None:
        o.rotation_euler = (Vector(alvo) - Vector(c)).to_track_quat('-Z', 'Y').to_euler()
    return o


def cabo(pts, r, m):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 3
    for p, q in zip(s.points, pts):
        p.co = (*q, 1)
    o = bpy.data.objects.new('c', c); o.data.materials.append(m); bpy.context.scene.collection.objects.link(o)


def pessoa(c, giro, m, mp, escala=.105):
    """Vulto ao fundo: o corpo com farda, só para o desfoque."""
    import fardas
    from pessoas import PESSOAS
    X = fardas.corpo(PESSOAS['vidal']); fs = [tuple(i for i, _ in f) for f in fardas.F['body']]; n = fardas.normais(X, fs); Y = X + n * (.14 * (X[:, 1:2] < -1.3))
    o = fardas.objeto('vulto', np.stack([Y[:, 0], -Y[:, 2], Y[:, 1]], 1) * escala, fs); o.location = c; o.rotation_euler = (0, 0, giro); o.data.materials.append(m); o.data.materials.append(mp)
    for p, f in zip(o.data.polygons, fs):
        p.use_smooth = True; p.material_index = int(X[list(f), 1].min() > -1.3 and X[list(f), 1].min() < .45)


def folha_mapa(w=1500, h=1000):
    """Carta inventada: curvas de nível, um rio, estradas e a linha da frente em lápis."""
    from scipy.ndimage import gaussian_filter
    g = np.random.default_rng(3); z = sum(gaussian_filter(g.normal(size=(h, w)), s) * s * k for s, k in ((90, 1.), (40, .45), (18, .16))); z = (z - z.min()) / (z.max() - z.min()); im = np.ones((h, w, 3)) * [.80, .72, .55]
    im = im * (1 - .22 * np.clip(.5 - z, 0, 1)[..., None] * [1.2, .6, .9]); q = z * 26; d = np.abs(q - np.round(q)) / (np.hypot(*np.gradient(q)) + 1e-6); im *= 1 - .45 * np.clip(1.6 - d, 0, 1)[..., None] * [.5, .8, 1]
    im = np.where((z < .2)[..., None], [.42, .55, .58], im); X, Y = np.meshgrid(np.arange(w), np.arange(h))
    for k in range(1, 12):
        im[:, k * w // 12] *= .82
    for k in range(1, 8):
        im[k * h // 8] *= .82
    fr = w * .56 + 90 * np.sin(Y / 140) + 50 * np.sin(Y / 57 + 1); im = np.where((np.abs(X - fr) < 6)[..., None], [.55, .10, .07], im); im = np.where((np.abs(X - fr + 46) < 5)[..., None], [.10, .16, .32], im)
    for _ in range(26):
        x, y = g.integers(80, w - 80), g.integers(60, h - 60); im[y - 9 : y + 9, x - 15 : x + 15] = [.5, .09, .07] if x > fr[y, 0] else [.1, .16, .33]
    i = bpy.data.images.new('mapa', w, h); i.pixels.foreach_set(np.concatenate([im[::-1].clip(0, 1), np.ones((h, w, 1))], 2).astype('f4').ravel()); i.pack(); return i


def cam(pos, alvo, foco, f=1.0, fov=24):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); o.location = pos; o.rotation_euler = (Vector(alvo) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); c.sensor_fit = 'VERTICAL'; c.angle_y = np.radians(fov); c.dof.use_dof = True; c.dof.focus_distance = foco; c.dof.aperture_fstop = f; c.dof.aperture_blades = 7
    bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o; return c


def estado_maior():
    painel = mat('painel', (.060, .036, .021), .5, ruido=.5, escala=5, relevo=.15); reboco = mat('reboco', (.17, .165, .135), .9, ruido=.25, escala=3); ferro = mat('ferro', (.05, .055, .05), .45, .4, ruido=.2); papel = mat('papel', (.62, .55, .42), .9, ruido=.12)
    latao = mat('latao', (.45, .30, .12), .3, 1); la = mat('la', (.075, .072, .058), .95); pele = mat('pele', (.36, .22, .15), .6); verde = mat('verde', (.03, .11, .06), .25)
    caixa((0, 4.2, .6), (12, .1, 5), reboco); caixa((0, 4.1, -.55), (12, .08, 1.5), painel); caixa((0, 4.03, .23), (12, .1, .07), painel)
    for x in np.arange(-6, 6, .55):
        caixa((x, 4.05, -.55), (.03, .04, 1.4), painel, chanfro=0)
    # mapa na parede, com moldura e a luz própria
    bpy.ops.mesh.primitive_plane_add(size=1, location=(-.95, 4.0, .98), rotation=(np.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (2.7, 1.72, 1); mm = mat('mapa', (1, 1, 1), .85); t = mm.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = folha_mapa(); t.links.new(n.outputs['Color'], t.nodes['Principled BSDF'].inputs['Base Color']); o.data.materials.append(mm)
    for c, d in (((-.95, 3.98, 1.87), (2.82, .06, .06)), ((-.95, 3.98, .09), (2.82, .06, .06)), ((-2.33, 3.98, .98), (.06, .06, 1.8)), ((.43, 3.98, .98), (.06, .06, 1.8))):
        caixa(c, d, painel)
    luz('AREA', (-.95, 3.1, 2.5), (1, .74, .45), 38, 1.1, (-.95, 4, .9))
    # janela com persiana, noite azulada lá fora
    caixa((2.2, 4.06, 1.0), (1.5, .06, 1.9), mat('noite', (.055, .095, .16), 1, emite=.62), chanfro=0)
    for z in np.arange(.1, 1.95, .085):
        caixa((2.2, 3.97, z), (1.5, .07, .012), mat('ripa', (.05, .045, .035), .6), (.7, 0, 0), 0)
    for x in (1.42, 2.98):
        caixa((x, 3.98, 1.0), (.09, .1, 2.0), painel)
    # arquivos, caixas, pastas e abajur
    for k, x in enumerate((-3.9, -3.25)):
        caixa((x, 3.6, -.2), (.6, .7, 2.0), ferro)
        for z in (-.85, -.35, .15, .62):
            caixa((x, 3.24, z), (.5, .03, .43), ferro); caixa((x, 3.2, z + .08), (.16, .04, .03), latao)
    for i in range(9):
        caixa((-4.1 + i * .115, 3.5, .97 + .03 * R.random()), (.07 + .03 * R.random(), .3, .34), papel if i % 3 else painel, (0, .06 * R.normal(), 0))
    caixa((1.2, 2.7, -.75), (3.4, 1.2, .08), painel); caixa((1.9, 2.6, -.68), (.8, .6, .03), papel, (0, 0, .2)); caixa((1.0, 2.8, -.66), (.5, .4, .06), papel, (0, 0, -.3))
    cil((1.45, 2.65, -.45), .02, .55, latao); cil((1.45, 2.65, -.13), .21, .15, verde, r2=.1); luz('POINT', (1.45, 2.65, -.24), (1, .70, .38), 26, .05); cil((1.45, 2.65, -.69), .11, .03, latao)
    pessoa((2.32, 3.35, .82), 2.6, la, pele)
    luz('AREA', (0, 1.5, 3), (.75, .82, 1), 22, 3, (0, 3.5, 0)); cam((0, -4.4, .15), (0, 4, .18), 4.0, .42)


def abrigo():
    concreto = mat('concreto', (.115, .115, .105), .95, ruido=.4, escala=2.4, relevo=.5); viga = mat('viga', (.10, .065, .038), .8, ruido=.45, escala=4, relevo=.4); rack = mat('rack', (.045, .055, .045), .42, .3, ruido=.25); escuro = mat('escuro', (.012, .012, .012), .4)
    ambar = mat('ambar', (1, .50, .14), 1, emite=9); verde = mat('verdel', (.25, .9, .42), 1, emite=5); rubro = mat('rubro', (1, .10, .04), 1, emite=9); vidro = mat('mostrador', (.42, .24, .08), .3, emite=.55); metal = mat('metal', (.35, .34, .30), .35, .9); papel = mat('papel', (.55, .49, .37), .9)
    caixa((0, 3.7, .5), (10, .2, 5), concreto); caixa((-3.4, 1.5, .5), (.2, 6, 5), concreto); caixa((0, 1.5, 2.15), (10, 6, .1), concreto)
    for x in (-2.9, -.2, 2.6):
        caixa((x, 3.45, .5), (.22, .22, 3.6), viga)
    for y in (1.2, 2.4, 3.4):
        caixa((0, y, 1.98), (8, .24, .24), viga)
    # estantes de rádio
    for bx, larg, n in ((-1.75, 1.15, 5), (-.75, .85, 5), (1.35, 1.25, 5)):
        z = -1.1
        for k in range(n):
            h = .36 + .22 * R.random(); caixa((bx, 3.05, z + h / 2), (larg, .6, h - .03), rack, chanfro=.015)
            for _ in range(R.integers(1, 3)):
                x = bx + larg * (R.random() - .5) * .7; r = min(.085, h * .26); cil((x, 2.73, z + h * .58), r, .03, escuro, (np.pi / 2, 0, 0)); cil((x, 2.71, z + h * .58), r * .84, .03, vidro, (np.pi / 2, 0, 0)); caixa((x, 2.69, z + h * .58), (.008, .01, r * 1.2), escuro, (0, R.normal() * .7, 0), 0)
            for _ in range(R.integers(4, 9)):
                cil((bx + larg * (R.random() - .5) * .86, 2.72, z + h * (.14 + .2 * R.random())), .02, .06, metal if R.random() < .5 else escuro, (np.pi / 2, 0, 0), 12)
            for _ in range(R.integers(1, 4)):
                m = [ambar, ambar, verde, rubro][R.integers(4)]; bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=.016, location=(bx + larg * (R.random() - .5) * .86, 2.72, z + h * .85)); bpy.context.object.data.materials.append(m)
            z += h
    for _ in range(11):
        a, b = R.uniform(-2.3, 1.9), R.uniform(-2.3, 1.9); za, zb = R.uniform(-.4, 1.3, 2); cabo([(a, 2.7, za), (a + .1, 2.45, za - .3), ((a + b) / 2, 2.4, min(za, zb) - .5), (b, 2.45, zb - .3), (b, 2.7, zb)], .013, escuro)
    for i in range(7):
        caixa((.25 + .2 * (i % 3) + R.normal() * .03, 3.57, .35 + .3 * (i // 3)), (.17, .01, .24), papel, (0, R.normal() * .07, 0), 0)
    caixa((0, 2.4, -1.05), (6, 1.0, .08), viga)
    # lâmpada nua pendurada
    cabo([(.55, 2.0, 2.1), (.56, 2.0, 1.6), (.55, 2.0, 1.3)], .012, escuro); bpy.ops.mesh.primitive_uv_sphere_add(radius=.055, location=(.55, 2.0, 1.22)); bpy.context.object.data.materials.append(mat('bulbo', (1, .72, .38), 1, emite=26)); luz('POINT', (.55, 1.95, 1.15), (1, .69, .36), 34, .06)
    luz('AREA', (-3, .2, 1.2), (.45, .62, .75), 10, 1.5, (-1, 3, 0)); cam((0, -4.4, .15), (0, 4, .18), 4.0, .42)


def frente():
    terra = mat('terra', (.052, .040, .029), .95, ruido=.5, escala=3, relevo=.8); saco = mat('saco', (.155, .125, .082), .95, ruido=.3, escala=14, relevo=.4); viga = mat('viga', (.075, .052, .034), .85, ruido=.4, escala=5, relevo=.4); arame = mat('arame', (.06, .045, .035), .6, .7); la = mat('la', (.05, .048, .034), .95); pele = mat('pele', (.25, .15, .10), .6)
    # céu do fim da tarde, com fumaça e o clarão baixo no horizonte
    w = bpy.data.worlds['W']; t = w.node_tree; bg = t.nodes['Background']; g = t.nodes.new('ShaderNodeTexCoord'); s = t.nodes.new('ShaderNodeSeparateXYZ'); r = t.nodes.new('ShaderNodeValToRGB'); no = t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 2.6; no.inputs['Detail'].default_value = 9; no.inputs['Distortion'].default_value = .5; so = t.nodes.new('ShaderNodeMath'); so.operation = 'MULTIPLY_ADD'; so.inputs[1].default_value = .26; mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 3.2)
    t.links.new(g.outputs['Generated'], s.inputs[0]); t.links.new(g.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], no.inputs['Vector']); t.links.new(no.outputs['Fac'], so.inputs[0]); t.links.new(s.outputs['Z'], so.inputs[2]); t.links.new(so.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], bg.inputs['Color']); bg.inputs['Strength'].default_value = 1.0
    e = r.color_ramp.elements; e[0].position = .05; e[0].color = (.30, .115, .045, 1); e[1].position = .62; e[1].color = (.028, .036, .045, 1)
    for p, c in ((.13, (.40, .21, .105, 1)), (.19, (.235, .165, .12, 1)), (.27, (.115, .108, .10, 1)), (.38, (.062, .070, .078, 1))):
        e.new(p).color = c
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=160, y_subdivisions=120, size=1, location=(0, 26, -.75)); o = bpy.context.object; o.scale = (60, 46, 1); bpy.ops.object.transform_apply(scale=True)
    for v in o.data.vertices:
        v.co.z += .35 * np.sin(v.co.x * .7 + v.co.y * .5) * np.sin(v.co.y * .61) + .16 * R.normal() * .5 + max(0, v.co.y - 4) * .035
    o.data.materials.append(terra)
    # parapeito de sacos, com a terra por trás
    caixa((0, 3.35, -1.0), (12, .5, 1.0), terra)
    for fila in range(4):
        for i in range(17):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=10, radius=1, location=(-5.2 + i * .64 + .32 * (fila % 2) + R.normal() * .03, 3.0 + R.normal() * .05, -1.15 + fila * .27 + R.normal() * .015)); o = bpy.context.object; o.scale = (.36, .24, .16); o.rotation_euler = Euler((0, R.normal() * .06, R.normal() * .12)); o.data.materials.append(saco); bpy.ops.object.shade_smooth()
    for x in (-3.3, -1.9, 2.1, 3.5):
        caixa((x, 2.6, -.3), (.16, .14, 2.3), viga, (0, R.normal() * .04, 0)); 
    for z in (-1.0, -.72):
        caixa((-2.7, 2.66, z), (2.2, .06, .22), viga); caixa((3.0, 2.66, z), (2.2, .06, .22), viga)
    # estacas e arame
    for k, y in enumerate((6, 8.2)):
        pp = [(-7 + i * 1.7 + R.normal() * .2, y + R.normal() * .3) for i in range(9)]
        for x, q in pp:
            caixa((x, q, .1), (.07, .07, 1.3), viga, (R.normal() * .12, R.normal() * .16, 0), 0)
        for z in (.2, .42, .62):
            cabo([(x, q, z + .06 * R.normal()) for x, q in pp], .011, arame)
    # árvores partidas e uma casa sem telhado
    for i in range(26):
        x, y = R.uniform(-15, 15), R.uniform(15, 30); h = R.uniform(1.5, 4.2); cil((x, y, h / 2 - .1), .12, h + .6, viga, (R.normal() * .07, R.normal() * .07, 0), 8, .04)
        for _ in range(R.integers(0, 4)):
            z = h * R.uniform(.5, 1); cil((x + .2, y, z), .04, .9, viga, (0, R.choice([-1, 1]) * R.uniform(.6, 1.1), 0), 6, .01)
    for c, d in (((7.4, 21, 1.2), (.3, 3, 3.2)), ((9.6, 22, .9), (4.2, .3, 2.6)), ((11.5, 21, 1.7), (.3, 3, 4.2))):
        caixa(c, d, mat('ruina', (.09, .08, .068), .95, ruido=.3), chanfro=0)
    fogo = mat('fogo', (1, .27, .05), 1, emite=7)
    for i in range(16):
        k = R.random(); cil((-6.5 + R.normal() * .55, 27 + R.normal() * .2, .35 + .5 * k), .09 + .1 * R.random(), .5 + .9 * k, fogo, (R.normal() * .2, R.normal() * .25, 0), 7, .01)
    luz('POINT', (-6.5, 26, 1.4), (1, .42, .13), 2600, 1.2)
    # fumaça: véus com ruído
    for x, y, larg, alt, k in ((-6, 28, 7, 13, .8), (4.5, 31, 9, 14, .6), (0, 13, 40, 3.2, .35)):
        m = bpy.data.materials.new('fumo'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); mx = t.nodes.new('ShaderNodeMixShader'); tr = t.nodes.new('ShaderNodeBsdfTransparent'); di = t.nodes.new('ShaderNodeEmission'); di.inputs['Color'].default_value = (.050, .044, .041, 1); c = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3.2; n.inputs['Detail'].default_value = 9; n.inputs['Distortion'].default_value = 1.1
        gr = t.nodes.new('ShaderNodeTexGradient'); gr.gradient_type = 'QUADRATIC_SPHERE'; mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (-1, -1, 0); mp.inputs['Scale'].default_value = (2, 2, 2); mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; m2 = t.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; m2.inputs[1].default_value = 5 * k; m2.use_clamp = True
        t.links.new(c.outputs['Generated'], n.inputs['Vector']); t.links.new(c.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], gr.inputs[0]); t.links.new(n.outputs['Fac'], mu.inputs[0]); t.links.new(gr.outputs['Fac'], mu.inputs[1]); t.links.new(mu.outputs[0], m2.inputs[0]); t.links.new(m2.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(di.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs['Surface'])
        bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y, alt / 2 - .6), rotation=(np.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (larg, alt, 1); o.data.materials.append(m)
    pessoa((-2.25, 2.1, .02), 3.3, la, pele); luz('AREA', (-4, -1, 3.5), (.62, .72, .85), 60, 3, (0, 3, -.5)); cam((0, -4.4, .15), (0, 4, .30), 4.0, .38)


if __name__ == '__main__':
    quem = sys.argv[1]; am = int(sys.argv[2]) if len(sys.argv) > 2 else 64; w = int(sys.argv[3]) if len(sys.argv) > 3 else 1280
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; W = bpy.data.worlds.new('W'); W.use_nodes = True; W.node_tree.nodes['Background'].inputs['Color'].default_value = (.010, .012, .016, 1); sc.world = W
    {'vidal': estado_maior, 'lin': abrigo, 'moreno': frente}[quem]()
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = am; c.use_denoising = True; c.max_bounces = 5; c.transparent_max_bounces = 8; c.sample_clamp_indirect = 4; sc.render.resolution_x = w; sc.render.resolution_y = w * 9 // 16; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('FIOS', 4))
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = float(os.environ.get('LUZ', 1.1)); sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = 86; sc.render.filepath = os.path.abspath(f'public/rostos/{quem}-lugar.webp'); bpy.ops.render.render(write_still=True); print(quem, os.path.getsize(sc.render.filepath) // 1024, 'KB')
