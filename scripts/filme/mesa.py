"""A mesa da cozinha de perto, para o medalhão. Unidade: 1 cm; tampo em z = 0."""
import bpy
import numpy as np
from mathutils import Vector
from medalhao import no


def tabua(nome='tampo'):
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; g = no(t, 'TexCoord'); O = g.outputs['Object']; i = no(t, 'ObjectInfo')
    off = no(t, 'VectorMath', _operation='ADD'); L(O, off.inputs[0]); mul = no(t, 'Math', _operation='MULTIPLY'); L(i.outputs['Random'], mul.inputs[0]); mul.inputs[1].default_value = 90; cb = no(t, 'CombineXYZ'); L(mul.outputs[0], cb.inputs[0]); L(mul.outputs[0], cb.inputs[1]); L(cb.outputs[0], off.inputs[1]); P = off.outputs[0]
    # veios: anéis esticados ao longo da tábua, entortados por um ruído largo
    mp = no(t, 'Mapping'); L(P, mp.inputs[0]); mp.inputs['Scale'].default_value = (.035, .55, .5); lg = no(t, 'TexNoise', Scale=1., Detail=3., Distortion=.6); L(mp.outputs[0], lg.inputs['Vector']); an = no(t, 'Math', _operation='MULTIPLY'); L(lg.outputs['Fac'], an.inputs[0]); an.inputs[1].default_value = 34; fr = no(t, 'Math', _operation='PINGPONG'); L(an.outputs[0], fr.inputs[0]); fr.inputs[1].default_value = 1.
    mf = no(t, 'Mapping'); L(P, mf.inputs[0]); mf.inputs['Scale'].default_value = (.35, 14, 14); fi = no(t, 'TexNoise', Scale=1., Detail=7., Roughness=.7); L(mf.outputs[0], fi.inputs['Vector'])
    s = no(t, 'Math', _operation='MULTIPLY_ADD'); L(fr.outputs[0], s.inputs[0]); s.inputs[1].default_value = .45; q = no(t, 'Math', _operation='MULTIPLY'); L(fi.outputs['Fac'], q.inputs[0]); q.inputs[1].default_value = .75; L(q.outputs[0], s.inputs[2]); c = no(t, 'ValToRGB'); L(s.outputs[0], c.inputs[0]); e = c.color_ramp.elements; e[0].position, e[0].color = .22, (.030, .014, .007, 1); e[1].position, e[1].color = .78, (.20, .105, .048, 1)
    su = no(t, 'TexNoise', Scale=.35, Detail=8.); L(P, su.inputs['Vector']); mr = no(t, 'MapRange'); L(su.outputs['Fac'], mr.inputs['Value']); mr.inputs['From Min'].default_value = .3; mr.inputs['From Max'].default_value = .7; mr.inputs['To Min'].default_value = .62; mr.inputs['To Max'].default_value = 1.15; v = no(t, 'VectorMath', _operation='SCALE'); L(c.outputs[0], v.inputs[0]); L(mr.outputs[0], v.inputs['Scale']); L(v.outputs[0], b.inputs['Base Color'])
    # verniz comido no meio da mesa, riscos de faca
    ro = no(t, 'MapRange'); L(su.outputs['Fac'], ro.inputs['Value']); ro.inputs['From Min'].default_value = .35; ro.inputs['From Max'].default_value = .65; ro.inputs['To Min'].default_value = .62; ro.inputs['To Max'].default_value = .34; L(ro.outputs[0], b.inputs['Roughness'])
    mk = no(t, 'Mapping'); L(P, mk.inputs[0]); mk.inputs['Rotation'].default_value = (0, 0, .7); mk.inputs['Scale'].default_value = (.06, 2.6, 1); kn = no(t, 'TexNoise', Scale=1., Detail=1.); L(mk.outputs[0], kn.inputs['Vector']); kr = no(t, 'MapRange'); L(kn.outputs['Fac'], kr.inputs['Value']); kr.inputs['From Min'].default_value = .70; kr.inputs['From Max'].default_value = .73
    b1 = no(t, 'Bump', Strength=.5, Distance=.03); L(fi.outputs['Fac'], b1.inputs['Height']); b2 = no(t, 'Bump', Strength=.6, Distance=.035, _invert=True); L(kr.outputs[0], b2.inputs['Height']); L(b1.outputs[0], b2.inputs['Normal']); L(b2.outputs[0], b.inputs['Normal']); return m


def mesa():
    m = tabua()
    for k in range(-3, 9):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, k * 9.04 - 1.2, -1.5)); o = bpy.context.object; o.scale = (120, 9., 3); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m); b = o.modifiers.new('b', 'BEVEL'); b.width = .12; b.segments = 3
