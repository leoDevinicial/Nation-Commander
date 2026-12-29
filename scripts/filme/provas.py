"""Provas de aparência do filme (docs/FILME.md). Uso: python provas.py monta-amanda|monta-foto|monta-karl|karl|arma|cozinha|perto|foto|aberto|fechado [largura] [amostras]
Precisa do bpy e de ANNY (dados CC0, ver docs/AJUDANTE_DE_ORDENS.md). `monta-karl 768` é o rascunho rápido. FILME_CACHE guarda as pessoas montadas; FILME_SAIDA recebe as imagens."""
import os, sys
import numpy as np
from pessoa import CACHE, bpy, camera, gel, longo, pessoa, render, simples, solto
from mathutils import Vector

SAIDA = os.environ.get('FILME_SAIDA', CACHE); os.makedirs(SAIDA, exist_ok=True); os.makedirs(CACHE, exist_ok=True)


def zera():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def monta(q, px=2048):
    from elenco import ELENCO
    import roupa
    zera()
    if q == 'amanda':
        pessoa('amanda', ELENCO['amanda'], 2048, veste=roupa.vestida, olhar=(-2.6, -.2, 10), cabelo=longo)
    elif q == 'karl':
        pessoa('karl', ELENCO['karl'], px, veste=roupa.farda, olhar=(3.0, -.1, 10), cabelo=gel)
    else:
        pessoa('amanda-foto', ELENCO['amanda-foto'], 1024, veste=lambda X, p: roupa.vestida(X, p, blusa=(.62, .60, .55), risca=(.52, .50, .46), la=(.055, .05, .05)), cabelo=solto, molhado=1., olhar=(1.8, .2, 10))
    bpy.ops.wm.save_as_mainfile(filepath=f'{CACHE}/{q}.blend')


def area(p, cor, w, t, al=(0, 0, 0), forma='DISK'):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = w; l.color = cor; l.size = t; l.shape = forma; o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(al) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()


def luz_de_olho(p, al, w=4500, t=1.3, cor=(1, .97, .92)):
    """O ponto de luz no olho, como no cinema: ligado só às córneas, não clareia o rosto. Sem ele o olhar fica apagado."""
    area(p, cor, w, t, al); o = bpy.context.scene.collection.objects[-1]; o.visible_diffuse = False; o.visible_transmission = False; o.visible_volume_scatter = False; o.name = 'luz-de-olho'; k = bpy.data.collections.new('corneas'); o.light_linking.receiver_collection = k
    for c in bpy.data.objects:
        if '-olho' in c.name and c.name.endswith('v'):
            k.objects.link(c)


def mundo(cor):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*cor, 1)


def amanda(perto, w, a):
    """Unidade 10 cm: o diafragma vai dividido por 10 (.26 = f/2.6). O foco é no olho, sempre."""
    import cozinha as cz
    bpy.ops.wm.open_mainfile(filepath=f'{CACHE}/amanda.blend'); bpy.data.objects['amanda'].rotation_euler = (np.pi / 2 + .03, .02, .30 if perto else .42); cz.cozinha(); cz.luzes()
    luz_de_olho((-2.4, -13, 2.3), (0, 0, 0))
    if perto:
        camera((.9, -13.5, 0), (-.62, 0, -.10), 86, .26, (.05, -.12, 0))
    else:
        camera((-1.6, -16.5, .12), (-1.75, 0, 0), 75, .22, (.05, -.12, 0))
    render(f'{SAIDA}/{"perto" if perto else "cozinha"}.png', w, int(w / 2.39), a, exp=.25 if perto else .3)


def karl(w, a):
    import caminhao as cm
    bpy.ops.wm.open_mainfile(filepath=f'{CACHE}/karl.blend'); bpy.data.objects['karl'].rotation_euler = (np.pi / 2 + .02, -.03, -.20); cm.caminhao(); cm.luzes()
    luz_de_olho((-2.6, -13, 2.6), (0, 0, 0))
    camera((-1.2, -15.5, .35), (1.05, 0, -.25), 78, .22, (-.05, -.12, 0)); render(f'{SAIDA}/karl.png', w, int(w / 2.39), a, exp=.2)


def arma(w, a):
    """A STG 44 no balcão de caixotes do pátio, manhã nublada. Unidade 1 cm."""
    import mesa as ms, roupa, stg
    zera(); ms.mesa(); g = stg.stg(); g.rotation_euler = (-np.pi / 2, 0, .07); g.location = (0, 0, 2.6)
    # manta de lona embaixo, com pregas
    X, Y = np.meshgrid(np.linspace(-62, 66, 260), np.linspace(-46, 26, 120), indexing='ij'); Z = .12 + .22 * np.clip(np.sin(X * .16 + Y * .11 + 1.6 * np.sin(Y * .09)), 0, 1) ** 3 + .3 * np.clip(np.sin(X * .07 - Y * .21 + 2), 0, 1) ** 6; from fardas import objeto
    o = objeto('manta', np.stack([X, Y, Z], -1).reshape(-1, 3), [(i * 120 + j, (i + 1) * 120 + j, (i + 1) * 120 + j + 1, i * 120 + j + 1) for i in range(259) for j in range(119)]); m = roupa.pano('manta', (.115, .105, .070), fina=.07); o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); e = o.modifiers.new('e', 'SOLIDIFY'); e.thickness = .25
    stg.bandoleira([(30.4, .1, 2.7), (31.5, -4, 1.3), (30, -11, .6), (22, -18, .6), (8, -22, .6), (-8, -25, .6), (-22, -22, .6), (-29, -14, 1.0), (-27.6, -5.6, 2.7)], roupa.pano('alca', (.17, .14, .085), fina=.1))
    area((-95, 25, 60), (.82, .91, 1.), 420000, 50, forma='SQUARE'); area((60, 30, 40), (1, .80, .58), 26000, 20); area((0, -60, 50), (.85, .92, 1.), 14000, 50); mundo((.020, .023, .027))
    camera((14, -78, 84), (1.2, -7.0, 1.5), 38, .14, (4, -2, 4)); render(f'{SAIDA}/arma.png', w, int(w / 2.39), a, exp=0)


def foto(w, a):
    """A foto do medalhão: render de estúdio, quintal na chuva por trás e o tempo por cima."""
    from PIL import Image
    from scipy.ndimage import gaussian_filter
    bpy.ops.wm.open_mainfile(filepath=f'{CACHE}/foto.blend'); bpy.data.objects['amanda-foto'].rotation_euler = (np.pi / 2 - .05, .15, -.24); mundo((.10, .105, .11)); bpy.context.scene.render.film_transparent = True
    area((6, -7, 9), (1, 1, 1), 1500, 7); area((-7, 5, 4), (1, 1, 1), 350, 5); camera((0, -18, .2), (0, .35, -.1), 182, 0); render(f'{SAIDA}/foto-crua.png', 560, 710, a)
    im = np.asarray(Image.open(f'{SAIDA}/foto-crua.png').convert('RGBA'), float) / 255; h, l = im.shape[:2]; rng = np.random.default_rng(3); g = im[..., :3] @ [.25, .6, .15]; al = im[..., 3]; y, x = np.mgrid[-1:1:h * 1j, -1:1:l * 1j]
    f = .52 - .10 * y + gaussian_filter(rng.normal(0, 1, (h, l)), 26) * 5.5 - .20 * np.clip((y - .05) * 6, 0, 1) + gaussian_filter((rng.random((h, l)) > .99975) * 1., 9) * 28

    def chuva(n, comp, forca, esp, sem):
        r = np.random.default_rng(sem); c = np.zeros((h + 200, l + 200))
        for _ in range(n):
            a0, b, L = r.integers(0, h + 100), r.integers(0, l + 190), int(comp * r.uniform(.6, 1.4)); k = np.arange(L); i, j = a0 + k, (b - k * .13).astype(int); m = (i < h + 200) & (j >= 0) & (j < l + 200); c[i[m], j[m]] += np.sin(np.pi * k / L)[m]
        return gaussian_filter(c, esp)[100:100 + h, 100:100 + l] * forca
    f = np.clip(f, 0, 1) * .8 + chuva(500, 60, .7, 1.6, 5); g = np.clip((g - .03) / 1.02, 0, 1) ** .82; g = gaussian_filter(g * al + f * (1 - al) + chuva(46, 95, .5, 1.2, 21), .9); g = .10 + .80 * np.clip(g, 0, 1)
    r = np.hypot(x, y); g = g * (1 - .36 * np.clip(r - .55, 0, 1) ** 1.4) + .05 * np.clip(r - .85, 0, 1) + gaussian_filter(rng.normal(0, 1, g.shape), .8) * .05 + gaussian_filter(rng.normal(0, 1, g.shape), 60) * 1.6; c = np.stack([g ** .92 * .93, g ** 1.02 * .83, g ** 1.16 * .65], -1)
    for _ in range(7):  # riscos
        a0 = rng.uniform(-1, 1, 2); t = rng.uniform(0, 6.28); d = np.abs((x - a0[0]) * np.sin(t) - (y - a0[1]) * np.cos(t)); q = np.abs((x - a0[0]) * np.cos(t) + (y - a0[1]) * np.sin(t)) < rng.uniform(.03, .13); c[(d < .0022) & q] += .09
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('u1')).save(f'{SAIDA}/foto.png')


def medalhao(abre, w, a):
    """Unidade 1 cm."""
    import cozinha as cz, medalhao as md, mesa as ms
    from fardas import curva
    zera(); ms.mesa(); e = md.medalhao(f'{SAIDA}/foto.png', abre); e.location = (0, 0, .31); e.rotation_euler = (0, 0, .16); bpy.context.view_layer.update(); t = e.matrix_world @ Vector((0, md.B + .42, -.05)); ouro = bpy.data.materials['ouro']
    md.corrente(curva([tuple(t), (t.x + .1, t.y + .35, .12), (1.2, 3.6, .08), (3.2, 3.9, .08), (4.4, 2.6, .08), (3.3, 1.3, .08), (3.0, -.4, .08), (4.6, -1.6, .08), (7.5, -1.3, .08), (10, .6, .08)], 300), ouro)
    md.corrente(curva([tuple(t), (t.x - .15, t.y + .4, .12), (-1.6, 3.5, .08), (-3.6, 4.9, .08), (-6.5, 5.0, .08), (-10, 7.5, .08)], 300), ouro)
    esm, az = cz.mat('esmalte', (.50, .49, .43), .16, esc=.5, var=.3, coat=.5), cz.mat('azul', (.03, .05, .11), .2, coat=.5); c = (7.6, 13, 0); cz.torno([(.001, .05), (3.4, .05), (3.75, .4), (3.95, 7.2)], c, esm, 96); cz.torno([(3.95, 7.2), (4.12, 7.32), (4.1, 7.5), (3.9, 7.5), (3.8, 7.2), (3.6, .6), (.001, .5)], c, az, 96); cz.torno([(.001, 5.6), (3.75, 5.6)], c, simples('cafe', (.018, .008, .004), .08), 64)
    area((22, 24, 46), (1, .67, .36), 50000, 9); area((-60, 55, 28), (.40, .60, 1.), 60000, 45, forma='SQUARE'); area((-14, -22, 20), (1, .74, .5), 3200, 14); mundo((.010, .012, .016))
    if abre > 10:
        camera((1.8, -14.5, 15.5), (-.75, .85, .3), 88, .07, (0, -.1, .28))
    else:
        camera((-2.6, -13.5, 10.2), (.35, .95, .4), 88, .13, (-.1, -.6, .8))
    render(f'{SAIDA}/{"aberto" if abre > 10 else "fechado"}.png', w, int(w / 2.39), a, exp=-.35)


if __name__ == '__main__':
    q = sys.argv[1]; w = int(sys.argv[2]) if len(sys.argv) > 2 else 1000; a = int(sys.argv[3]) if len(sys.argv) > 3 else 24
    {'monta-amanda': lambda: monta('amanda'), 'monta-foto': lambda: monta('foto'), 'monta-karl': lambda: monta('karl', int(sys.argv[2]) if len(sys.argv) > 2 else 2048), 'karl': lambda: karl(w, a), 'arma': lambda: arma(w, a), 'cozinha': lambda: amanda(False, w, a), 'perto': lambda: amanda(True, w, a), 'foto': lambda: foto(w, a), 'aberto': lambda: medalhao(118., w, a), 'fechado': lambda: medalhao(0., w, a)}[q]()
