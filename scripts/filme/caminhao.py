"""Dentro do caminhão de tropas (cena 3): lona sobre arcos de ferro, ripas na lateral, a traseira aberta para a estrada. Unidade: 10 cm, com os olhos de quem está
sentado na origem, encostado na lateral (+y); a traseira do caminhão fica em -x."""
import bpy
import numpy as np
from mathutils import Vector
import fardas
from cozinha import caixa, mat
from medalhao import no
import roupa


def tubo(pts, r, m, n=14):
    v, f = fardas.tubo(fardas.curva(pts, 60), r, n); o = fardas.objeto('tubo', v, f); o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(f)); return o


def lona_mat():
    m = roupa.pano('lona-teto', (.105, .098, .062)); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = 0; t = m.node_tree
    # a claridade de fora atravessa um pouco o pano
    tr = no(t, 'BsdfTranslucent'); tr.inputs['Color'].default_value = (.20, .17, .085, 1); mi = no(t, 'MixShader'); mi.inputs[0].default_value = .30; t.links.new(b.outputs[0], mi.inputs[1]); t.links.new(tr.outputs[0], mi.inputs[2]); t.links.new(mi.outputs[0], t.nodes['Material Output'].inputs['Surface']); return m


def caminhao():
    mad = mat('ripa', (.13, .085, .05), .75, rel=.05, esc=1.2, var=.5); fer = mat('arco', (.055, .058, .045), .5, .6, .02, 3.); lo = lona_mat(); cor = mat('corda', (.24, .19, .11), .9, rel=.03, esc=9.)
    y0, larg = 3.6, 21.   # lateral atrás dele e largura da caçamba
    # ripas da lateral, com fresta
    for k in range(-3, 5):
        caixa((0, y0 + .15 * np.sin(k * 5), -6.6 + k * 1.75), (70, .35, 1.55), mad, .06)
    # perfil da lona: sobe reta, dobra e fecha em arco
    def perfil(u):
        a = np.clip(u, 0, 1); z = 1.6 + 9.4 * a if u <= 1 else 11.; y = y0 + .35
        if u > 1:
            t = (u - 1) * np.pi; y = y0 + .35 - larg / 2 * (1 - np.cos(t)); z = 11. + 3.2 * np.sin(t)
        return y, z
    arcos = np.arange(-27, 40, 9.); rng = np.random.default_rng(4); nx, nu = 300, 120; X = np.linspace(-31, 34, nx); U = np.linspace(-.25, 2, nu); V = np.zeros((nx, nu, 3)); f1, f2 = rng.random(8) * 6, rng.random(8) * 6
    for i, x in enumerate(X):
        k = np.abs(x - arcos).min() / 4.5
        for j, u in enumerate(U):
            y, z = perfil(max(0, u)); z += min(0, u) * 9; barr = .85 * (1 - (1 - k) ** 2) * np.clip(u * 1.4, .15, 1)
            dobra = sum(.10 / (q + 1) * np.sin(x * (.5 + .37 * q) + u * (4 + 2.3 * q) + f1[q]) for q in range(6)) * k + .16 * np.exp(-((u - .1) / .2) ** 2) * np.sin(x * 1.9 + f2[0]) * k
            if u <= 1:
                y += -barr * .55 + dobra; V[i, j] = (x, y, z)
            else:
                c = np.array([y0 + .35 - larg / 2, 9.]); d = np.array([y, z]) - c; d = d / np.linalg.norm(d); V[i, j] = (x, y - d[0] * (barr * .7 - dobra), z - d[1] * (barr * .7 - dobra))
    F = [(i * nu + j, (i + 1) * nu + j, (i + 1) * nu + j + 1, i * nu + j + 1) for i in range(nx - 1) for j in range(nu - 1)]; o = fardas.objeto('teto', V.reshape(-1, 3), F); o.data.materials.append(lo); o.data.polygons.foreach_set('use_smooth', [True] * len(F))
    for x in arcos:
        tubo([(x, *(np.array(perfil(u)) - [.22, .0 if u < 1 else .22])) for u in np.linspace(-.25, 2, 40)], .17, fer)
    # a corda que amarra a lona na ripa, passando pelos ilhoses
    pts = []
    for k, x in enumerate(np.arange(-30, 33, 2.6)):
        pts += [(x, y0 - .24, 1.18 - .10 * np.sin(k * 2.1)), (x + 1.1, y0 - .26, 1.02 + .1 * np.sin(k * 1.3)), (x + 1.25, y0 - .12, 1.62), (x + 1.4, y0 - .24, 1.05)]
    v, f = fardas.tubo(np.array(pts), .075, 8); r = fardas.objeto('corda', v, f); r.data.materials.append(cor)
    # a barra de segurar no alto, na frente
    tubo([(-31, y0 - larg + .8, 9.6), (34, y0 - larg + .8, 9.6)], .16, fer)


def luzes(fora=17000., dentro=900.):
    def area(p, cor, w, t, alvo, ty=None):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = w; l.color = cor; l.size = t; l.shape = 'RECTANGLE' if ty else 'DISK'; o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(alvo) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
        if ty:
            l.size_y = ty
        return o
    # a traseira aberta: a única luz de verdade, branca e fria, de manhã nublada
    area((-32, -2.5, 4), (.90, .95, 1.), fora, 13, (0, 0, 0), 13); area((9, -15, -8), (1., .86, .70), dentro, 9, (0, 0, -1))
    area((0, 14, 26), (.86, .92, 1.), 16000, 34, (0, 0, 6), 34)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.020, .023, .026, 1)
