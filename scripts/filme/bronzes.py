"""Os três bronzes da mesa do Henderson: as estátuas dos fundadores do jogo (`bronzes.ts`, assets/filme/bronzes/bronzes.npz) em miniatura, gastas nas pontas por anos de papel."""
import os
import bpy
import numpy as np
import fardas
from medalhao import no

ARQ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'filme', 'bronzes', 'bronzes.npz')


def bronze_mat(nome, cor=(.21, .115, .048), verde=.35):
    """Bronze velho: polido onde a mão pega, escuro e esverdeado no fundo das dobras."""
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; g = no(t, 'NewGeometry'); ao = no(t, 'AmbientOcclusion', Distance=.09); n = no(t, 'TexNoise', Scale=9., Detail=8.); tc = no(t, 'TexCoord'); L(tc.outputs['Object'], n.inputs['Vector'])
    po = no(t, 'MapRange'); L(g.outputs['Pointiness'], po.inputs['Value']); po.inputs['From Min'].default_value = .46; po.inputs['From Max'].default_value = .60; fu = no(t, 'MapRange'); L(ao.outputs['AO'], fu.inputs['Value']); fu.inputs['From Min'].default_value = .45; fu.inputs['From Max'].default_value = .9
    r = no(t, 'ValToRGB'); s = no(t, 'Math', _operation='MULTIPLY_ADD'); L(n.outputs['Fac'], s.inputs[0]); s.inputs[1].default_value = .5; q = no(t, 'Math', _operation='MULTIPLY_ADD'); L(fu.outputs[0], q.inputs[0]); q.inputs[1].default_value = .55; q.inputs[2].default_value = -.20; L(q.outputs[0], s.inputs[2]); L(s.outputs[0], r.inputs[0])
    c = np.array(cor); e = r.color_ramp.elements; e[0].position = .12; e[0].color = (.018 + .02 * verde, .022 + .035 * verde, .016 + .02 * verde, 1); e[1].position = .85; e[1].color = (*(c * 1.25), 1); x = e.new(.45); x.color = (*(c * .42), 1)
    mi = no(t, 'Mix', _data_type='RGBA'); L(po.outputs[0], mi.inputs[0]); L(r.outputs[0], mi.inputs[6]); mi.inputs[7].default_value = (.36, .215, .095, 1); L(mi.outputs[2], b.inputs['Base Color']); b.inputs['Metallic'].default_value = .92
    ro = no(t, 'MapRange'); L(fu.outputs[0], ro.inputs['Value']); ro.inputs['To Min'].default_value = .72; ro.inputs['To Max'].default_value = .40; L(ro.outputs[0], b.inputs['Roughness']); bu = no(t, 'Bump', Strength=.25, Distance=.008); L(n.outputs['Fac'], bu.inputs['Height']); L(bu.outputs[0], b.inputs['Normal']); return m


def bronze(nome, onde, altura=1.15, giro=0., cor=(.21, .115, .048)):
    """Unidade: 10 cm. `onde`: o ponto do tampo em que a base assenta."""
    from cozinha import mat, torno
    P = np.load(ARQ)[nome].astype(float) / 20000; P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1) * altura; Q = np.round(P, 5); U, inv = np.unique(Q, axis=0, return_inverse=True); F = inv.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    o = fardas.objeto('bronze-' + nome, U, F); me = o.data; me.materials.append(bronze_mat('bronze-' + nome, cor)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); w = o.modifiers.new('n', 'EDGE_SPLIT'); w.split_angle = .7
    raio = {'chad': .30, 'knight': .44, 'seaman': .36}[nome]; base = .13; o.location = (onde[0], onde[1], onde[2] + base); o.rotation_euler = (0, 0, giro)
    torno([(.001, 0), (raio * 1.08, 0), (raio * 1.12, .02), (raio * 1.08, .05), (raio, .065), (raio * .97, base - .015), (raio * .93, base), (.001, base)], onde, mat('peanha-' + nome, (.030, .017, .010), .35, rel=.01, esc=5., coat=.3), 72)
    return o
