"""A cozinha da despedida, antes do amanhecer. Unidade: 10 cm, com os olhos de quem está em cena na origem e a câmera do lado de y negativo.
Uma lâmpada só, quente; a janela traz o azul da madrugada."""
import bpy
import numpy as np
from mathutils import Vector
import fardas
from medalhao import no


def mat(nome, cor, asp=.6, metal=0., rel=.0, esc=3., var=.25, coat=0.):
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; g = no(t, 'TexCoord'); r = no(t, 'TexNoise', Scale=esc, Detail=9., Roughness=.62); L(g.outputs['Object'], r.inputs['Vector']); q = no(t, 'MapRange'); L(r.outputs['Fac'], q.inputs['Value']); q.inputs['From Min'].default_value = .3; q.inputs['From Max'].default_value = .7; q.inputs['To Min'].default_value = 1 - var; q.inputs['To Max'].default_value = 1 + var * .6
    c = no(t, 'RGB'); c.outputs[0].default_value = (*cor, 1); v = no(t, 'VectorMath', _operation='SCALE'); L(c.outputs[0], v.inputs[0]); L(q.outputs[0], v.inputs['Scale']); L(v.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = asp; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
    if rel:
        u = no(t, 'Bump', Strength=.6, Distance=rel); L(r.outputs['Fac'], u.inputs['Height']); L(u.outputs[0], b.inputs['Normal'])
    return m


def caixa(c, d, m, bis=.04, giro=0.):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=(0, 0, giro)); o = bpy.context.object; o.scale = d; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m)
    if bis:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bis; b.segments = 3
    return o


def torno(perfil, c, m, n=48):
    v, f = fardas.torno(perfil, 0, 0, 0, n=n); o = fardas.objeto('t', np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), f); o.location = c; o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(f)); return o


def cozinha():
    par = mat('parede', (.30, .285, .215), .85, rel=.12, esc=.35, var=.4); az = mat('azulejo', (.42, .43, .38), .22, rel=.01, esc=.8, var=.2, coat=.4); mad = mat('madeira', (.105, .058, .030), .5, rel=.03, esc=2.); esm = mat('esmalte', (.50, .49, .43), .18, esc=1.2, var=.35, coat=.5); fer = mat('ferro', (.18, .17, .16), .4, .9, .02, 4.); lat = mat('latao', (.42, .29, .13), .35, 1., .01, 5.)
    y = 19.
    # parede em volta da janela
    jx, jz, jw, jh = -9.5, 1.6, 8.2, 11.
    for c, d in (((jx - 14 - jw / 2, y, 0), (28, .8, 60)), ((jx + 26 + jw / 2, y, 0), (52, .8, 60)), ((jx, y, jz + 15 + jh / 2), (jw, .8, 30)), ((jx, y, jz - 15 - jh / 2), (jw, .8, 30))):
        caixa(c, d, par, 0)
    for x in np.arange(jx + jw / 2 + .9, 24, 1.52):  # azulejo atrás da pia
        for k in range(4):
            caixa((x, y - .45, -3.4 + k * 1.52), (1.48, .12, 1.48), az, .04)
    for c, d in (((jx, y - .3, jz + jh / 2), (jw + 1.2, .9, .7)), ((jx, y - .5, jz - jh / 2), (jw + 1.6, 1.5, .5)), ((jx - jw / 2, y - .3, jz), (.7, .9, jh)), ((jx + jw / 2, y - .3, jz), (.7, .9, jh)), ((jx, y, jz + 1.4), (jw, .35, .35)), ((jx, y, jz - 2.6), (jw, .35, .3)), ((jx, y, jz), (.35, .35, jh))):
        caixa(c, d, mad, .06)
    # lá fora: azul de antes do sol
    ceu = bpy.data.materials.new('ceu'); ceu.use_nodes = True; t = ceu.node_tree; t.nodes.remove(t.nodes['Principled BSDF']); e = no(t, 'Emission', Strength=1.5); g = no(t, 'TexCoord'); s = no(t, 'SeparateXYZ'); r = no(t, 'ValToRGB'); t.links.new(g.outputs['Generated'], s.inputs[0]); t.links.new(s.outputs[2], r.inputs[0]); t.links.new(r.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs['Surface']); el = r.color_ramp.elements; el[0].position = .3; el[0].color = (.17, .20, .25, 1); el[1].position = .75; el[1].color = (.035, .075, .16, 1); caixa((jx - 3, y + 14, 2), (50, .1, 40), ceu, 0)
    caixa((jx - 5, y + 9, -5), (12, 4, 9), mat('casa', (.02, .022, .026), .9), 0)
    # pia e torneira que pinga: entre a janela e quem está sentada
    caixa((4.6, y - 3.2, -4.6), (18, 6.2, 1.1), esm, .3); caixa((4.6, y - 3.2, -11), (18, 6, 11.6), mad, .1)
    from fardas import curva, tubo
    def cano(p, r_, m):
        v, f = tubo(curva(p, 40), r_, 14); o = fardas.objeto('c', v, f); o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(f))
    tx, tz = -2.6, -1.3
    cano([(tx, y - .4, tz), (tx, y - 1.5, tz + .5), (tx, y - 2.9, tz + .45), (tx, y - 3.6, tz - .75)], .24, lat); torno([(.001, .5), (.55, .45), (.6, .2), (.3, .0), (.3, -.5)], (tx, y - 1.4, tz + 1.0), lat); torno([(.001, .1), (.55, .1), (.6, 0), (.001, 0)], (tx, y - .5, tz), lat)
    caixa((9.5, y - 1.7, 4.4), (15, 3.2, .45), mad, .06); pan = lambda r_, h: [(.001, 0), (r_ * .95, 0), (r_, .12), (r_, h), (r_ * 1.05, h + .05), (r_ * .97, h + .05), (r_ * .95, .2)]
    for x, r_, h, m in ((3.6, 1.1, 1.9, esm), (6.4, .75, 1.3, lat), (8.9, 1.25, 1.5, fer), (12, .9, 2.4, esm)):
        torno(pan(r_, h), (x, y - 1.8, 4.65), m)
    for x, z in ((3.4, 1.4), (5.2, 1.1), (7.4, 1.5)):  # canecas penduradas
        torno(pan(.42, .85), (x, y - 1.2, z + .6), esm); cano([(x, y - 1.2, z + 3.1), (x, y - 1.2, z + 2.2), (x, y - 1.2, z + 1.5)], .03, fer)


def luzes(lampada=(5.5, -6.5, 7.5), forca=950., azul=520.):
    def area(p, cor, w, t, alvo):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = w; l.color = cor; l.size = t; l.shape = 'DISK'; o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(alvo) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); return o
    area(lampada, (1, .67, .36), forca, 1.5, (0, 0, -.6)); area((-11, 13, 4), (.40, .60, 1.), azul, 7, (0, 0, -.3))
    # o que o tampo da mesa devolve: abre a sombra debaixo do nariz e acende o olho
    area((1.2, -6.5, -5.5), (1, .70, .44), forca * .06, 4, (0, 0, -.4))
    # a mesma lâmpada, na parede e nas panelas
    area((7, 4, 11), (1, .66, .36), 420., 2, (9, 19, -3))
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.006, .008, .012, 1)
