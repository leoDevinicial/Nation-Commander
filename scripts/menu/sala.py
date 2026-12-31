"""Fundo do menu: a sala de operações à noite, com a mesa de situação acesa. O planeta do menu é desenhado por cima, sobre a mesa de situação.
Nenhuma escrita, nenhum símbolo, nenhum lugar real; as pessoas são vultos de longe, desfocados.
Uso: ANNY=<anny/data> python scripts/menu/sala.py [amostras] [largura] [saída.webp]"""
import os, sys
import bpy
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'rostos'))
from cenarios import mat, caixa, cil, luz, cabo, pessoa, folha_mapa, cam, R

# a mesa de situação fica embaixo do planeta: 70% da largura da tela (`globeFraming`), perto da câmera
MX, MY, MR = 1.02, -.85, 1.32


def sala():
    reboco = mat('reboco', (.105, .104, .088), .92, ruido=.3, escala=1.6, relevo=.2); painel = mat('painel', (.040, .031, .022), .5, ruido=.4, escala=3, relevo=.15); aco = mat('aco', (.045, .050, .042), .45, .35, ruido=.25)
    piso = mat('piso', (.030, .030, .027), .30, ruido=.35, escala=2.2); papel = mat('papel', (.58, .53, .42), .9, ruido=.10); la = mat('la', (.055, .054, .044), .95); pele = mat('pele', (.30, .19, .13), .6); escuro = mat('escuro', (.012, .012, .011), .4)
    esmalte = mat('esmalte', (.028, .050, .036), .28); lampada = mat('lampada', (1, .80, .56), 1, emite=11); vidro = mat('vidro', (.10, .095, .080), .35, emite=.55); mostrador = mat('mostrador', (.62, .48, .28), .3, emite=.55); rubro = mat('rubro', (1, .13, .06), 1, emite=8); verde = mat('verdel', (.35, .85, .50), 1, emite=4)
    caixa((0, 4, -.05), (22, 20, .1), piso, chanfro=0); caixa((0, 11, 2.6), (22, .2, 5.6), reboco); caixa((0, 10.86, .75), (22, .1, 1.5), painel)
    for s in (-1, 1):
        caixa((9.4 * s, 4, 2.6), (.2, 20, 5.6), reboco)
    caixa((0, 4, 5.3), (22, 20, .2), reboco)
    for y in np.arange(-3, 11, 2.3):
        caixa((0, y, 5.02), (22, .28, .42), painel)
    for x in (-6.6, -2.2, 2.2, 6.6):
        caixa((x, 10.75, 2.6), (.34, .34, 5.4), painel)
    # cartas na parede do fundo, cada uma com a sua luz
    img = folha_mapa()
    for k, (x, w) in enumerate(((-4.4, 3.5), (0, 3.6), (4.4, 3.5))):
        bpy.ops.mesh.primitive_plane_add(size=1, location=(x, 10.68, 2.75), rotation=(np.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (w, 2.2, 1); m = mat('carta', (1, 1, 1), .9); t = m.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = img; q = t.nodes.new('ShaderNodeTexCoord'); u = t.nodes.new('ShaderNodeMapping'); u.inputs['Location'].default_value = (.31 * k, .22 * k, 0); u.inputs['Scale'].default_value = (.62 + .14 * k, .62 + .14 * k, 1); u.inputs['Rotation'].default_value = (0, 0, np.pi * (k == 1)); t.links.new(q.outputs['UV'], u.inputs[0]); t.links.new(u.outputs[0], n.inputs['Vector']); hs = t.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = .32; hs.inputs['Value'].default_value = .62
        t.links.new(n.outputs['Color'], hs.inputs['Color']); t.links.new(hs.outputs['Color'], t.nodes['Principled BSDF'].inputs['Base Color']); o.data.materials.append(m)
        for dz in (-1.14, 1.14):
            caixa((x, 10.66, 2.75 + dz), (w + .14, .08, .08), aco)
        luz('AREA', (x, 9.6, 4.75), (1, .86, .68), (13, 30, 24)[k], 1.3, (x, 10.7, 2.7))
    # bancadas de rádio ao longo das paredes, com mostradores e operadores
    for lado, y0 in ((-1, 5.6), (-1, 8.0), (1, 7.6)):
        x = 8.5 * lado
        caixa((x - .5 * lado, y0, .78), (1.2, 2.1, .07), aco)
        for k in range(3):
            y = y0 - .7 + k * .7; h = .55 + .35 * R.random(); caixa((x, y, .82 + h / 2), (.55, .62, h), aco, chanfro=.015)
            for _ in range(3):
                z = .95 + (h - .2) * R.random(); cil((x - .29 * lado, y + R.uniform(-.2, .2), z), .055, .02, mostrador, (0, np.pi / 2, 0), 16)
            for _ in range(3):
                bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=.016, location=(x - .30 * lado, y + R.uniform(-.25, .25), .9 + (h - .1) * R.random())); bpy.context.object.data.materials.append([lampada, rubro, verde][R.integers(3)])
        cil((x - .75 * lado, y0 + .9, 1.05), .012, .5, aco); cil((x - .75 * lado, y0 + .9, 1.32), .15, .11, esmalte, r2=.06); luz('POINT', (x - .75 * lado, y0 + .9, 1.23), (1, .74, .46), 16, .04)
    # mesa de situação: tampo redondo de vidro fosco aceso por baixo, com aro de aço graduado
    vt = vidro.node_tree; c = vt.nodes.new('ShaderNodeTexCoord'); g = vt.nodes.new('ShaderNodeTexGradient'); g.gradient_type = 'SPHERICAL'; mp = vt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / MR, 1 / MR, 1); r = vt.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = .004; r.inputs['To Max'].default_value = .075
    vt.links.new(c.outputs['Object'], mp.inputs[0]); vt.links.new(mp.outputs[0], g.inputs[0]); vt.links.new(g.outputs['Fac'], r.inputs['Value']); vt.links.new(r.outputs['Result'], vt.nodes['Principled BSDF'].inputs['Emission Strength']); vt.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, .88, .70, 1)
    cil((MX, MY, .42), MR - .3, .84, aco, n=72, r2=MR - .1); cil((MX, MY, .86), MR + .16, .06, aco, n=128); cil((MX, MY, .895), MR, .012, vidro, n=128)
    for i, a in enumerate(np.arange(0, 2 * np.pi, np.pi / 60)):
        k = .10 if i % 5 == 0 else .05; caixa((MX + (MR + .13 - k / 2) * np.cos(a), MY + (MR + .13 - k / 2) * np.sin(a), .892), (k, .006, .004), papel, (0, 0, a), 0)
    luz('AREA', (MX, MY, 1.0), (1, .90, .76), 40, 1.8, (MX, MY, 5))
    # quem está de serviço: em volta da mesa e perto das cartas
    for c, g in (((MX - 1.62, MY + 2.7, 1.08), 2.6), ((MX - .95, MY + 4.4, 1.08), 3.0), ((MX + 2.15, MY + 1.5, 1.08), 4.1), ((-3.3, 9.4, 1.08), .5), ((-5.2, 9.2, 1.08), -.3), ((-7.1, 6.0, 1.08), 1.5), ((-7.2, 8.3, 1.08), 1.7), ((5.6, 8.9, 1.08), .2)):
        pessoa(c, g, la, pele)
    # luminárias penduradas
    for x, y in ((-5.6, 3.2), (-1.4, 6.6), (6.8, 6.4), (-5.6, 7.6)):
        cabo([(x, y, 5.1), (x, y, 4.4), (x, y, 3.75)], .012, escuro); cil((x, y, 3.68), .36, .2, esmalte, n=32, r2=.09); bpy.ops.mesh.primitive_uv_sphere_add(radius=.06, location=(x, y, 3.58)); bpy.context.object.data.materials.append(lampada); luz('SPOT', (x, y, 3.56), (1, .76, .50), 150, .06, (x, y, 0)).data.spot_size = 2.0
    luz('AREA', (-1, 1, 5), (.80, .86, .92), 60, 7, (-1, 4, 0))
    c = cam((0, -5.0, 1.95), (0, 6.5, 1.55), 10.5, .55, 38)
    c.dof.aperture_fstop = .55


if __name__ == '__main__':
    am = int(sys.argv[1]) if len(sys.argv) > 1 else 96; w = int(sys.argv[2]) if len(sys.argv) > 2 else 1920; para = sys.argv[3] if len(sys.argv) > 3 else 'public/menu/sala.webp'
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; W = bpy.data.worlds.new('W'); W.use_nodes = True; W.node_tree.nodes['Background'].inputs['Color'].default_value = (.008, .009, .009, 1); sc.world = W
    sala()
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = am; c.use_denoising = True; c.max_bounces = 5; c.sample_clamp_indirect = 4; sc.render.resolution_x = w; sc.render.resolution_y = w * 9 // 16; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('FIOS', 3))
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = float(os.environ.get('LUZ', .85)); sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = 84; sc.render.filepath = os.path.abspath(para); bpy.ops.render.render(write_still=True); print('sala', os.path.getsize(sc.render.filepath) // 1024, 'KB')
