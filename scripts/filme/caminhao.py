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


ESC = 30.  # uma unidade do jogo em unidades do filme (10 cm): o caminhão fica com 7,3 m
BED, HALF, LADO, ARCO = .52, .47, .24, ((.464, .24), (.458, .48), (.34, .63), (0., .69))  # as medidas de `fieldTruck` (src/game/render/models/epochFieldHowitzer.ts)
COR = {k: tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)) for k, h in dict(chapa='667067', clara='7f8880', tabua='8a7655', tabua2='8d7c5c', lona='7f795c').items()}


def _tinta(nome, rug, metal=0., rel=.02, esc=2., sujo=.35):
    """A cor de cada face é a do jogo; por cima, só poeira e desgaste de coisa usada."""
    m = mat(nome, (.2, .2, .2), rug, metal, rel, esc, .3); t = m.node_tree; b = t.nodes['Principled BSDF']; a = no(t, 'VertexColor'); a.layer_name = 'cor'; r = no(t, 'TexNoise'); r.inputs['Scale'].default_value = .35; r.inputs['Detail'].default_value = 9; mp = no(t, 'MapRange'); mp.inputs[1].default_value, mp.inputs[2].default_value, mp.inputs[3].default_value, mp.inputs[4].default_value = .35, .75, .42, .42 + sujo; t.links.new(r.outputs[0], mp.inputs[0]); x = no(t, 'VectorMath'); x.operation = 'SCALE'; t.links.new(a.outputs[0], x.inputs[0]); t.links.new(mp.outputs[0], x.inputs[3]); t.links.new(x.outputs[0], b.inputs['Base Color']); return m


def do_jogo(x, y, rumo=0., chao=-17.25, semente=0):
    """O caminhão de 1939 do jogo, a mesma malha e as mesmas cores (`caminhao_jogo.ts` exporta). `rumo` 0: de frente para a câmera; graus."""
    import gzip, json, os
    import bmesh
    D = json.load(gzip.open(os.path.join(os.path.dirname(__file__), '../../assets/filme/caminhao-jogo.json.gz'))); a = np.radians(rumo - 90); R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); lonas = np.array(COR['lona'])
    for k, d in D.items():
        P = np.array(d['p']).reshape(-1, 3) * ESC; c = np.array(d['c']).reshape(-1, 3); V = np.c_[np.stack([P[:, 0], -P[:, 2]], 1) @ R.T + (x, y), P[:, 1] + chao]; n = len(c)
        if k == 'nacao':  # os painéis da cor da nação, sem cor de ninguém: a tinta do próprio caminhão, um tom abaixo
            c = np.tile(np.array(COR['chapa']) * .8, (n, 1))
        o = fardas.objeto(f'caminhao-{k}', V, [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(n)]); me = o.data; at = me.color_attributes.new('cor', 'FLOAT_COLOR', 'CORNER'); at.data.foreach_set('color', np.repeat(np.c_[c, np.ones(n)], 3, 0).ravel()); lo = (np.abs(c - lonas).sum(1) < .09) & (P.reshape(-1, 3, 3)[:, :, 1].min(1) > (BED + LADO - .03) * ESC) & (P.reshape(-1, 3, 3)[:, :, 0].max(1) < 0)
        bm = bmesh.new(); bm.from_mesh(me); [setattr(f, 'material_index', int(q)) for f, q in zip(bm.faces, lo)]; bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        me.materials.append(_tinta('chapa-' + k, .16 if k == 'vidro' else .85 if k == 'roda' else .55, 0., .015, 3.) if k != 'vidro' else mat('vidro-c', (.03, .036, .04), .08)); me.materials.append(_tinta('lona-c', .92, 0., .05, 1.4)); b = o.modifiers.new('b', 'BEVEL'); b.width = .10; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = .5


def caminhao():
    """Por dentro: a carroceria do jogo na mesma seção. Duas tábuas claras de cada lado, montantes de chapa, lona de faces retas esticada em quatro arcos."""
    tab = mat('ripa', tuple(.55 * v for v in COR['tabua']), .75, rel=.05, esc=1.2, var=.5); tab2 = mat('ripa2', tuple(.55 * v for v in COR['tabua2']), .75, rel=.05, esc=1.2, var=.5); fer = mat('arco', tuple(.6 * v for v in COR['chapa']), .5, .2, .02, 3.); lo = lona_mat(); cor = mat('corda', (.24, .19, .11), .9, rel=.03, esc=9.)
    y0 = 3.6; meio = y0 + .35 - HALF * ESC; piso = -12.6; Z = lambda h: piso + h * ESC
    for s in (1, -1):
        y = meio + s * (HALF - .014) * ESC
        for h, m in ((.07, tab2), (.18, tab)):
            caixa((0, y, Z(h)), (72, .70, .098 * ESC), m, .10)
        for x in np.arange(-28, 40, 11.):
            caixa((x, meio + s * (HALF - .034) * ESC, Z(.125)), (1.05, .35, (LADO + .03) * ESC), fer, .06)
            for h in (.07, .18):  # parafusos da tábua
                for d in (-.25, .25):
                    caixa((x + d, meio + s * (HALF - .041) * ESC, Z(h) + d * 2), (.22, .12, .22), fer, .05)
    # a seção da lona: os quatro pontos do jogo de cada lado, com a quina amaciada só no raio do cano do arco
    pts = np.array([(meio + z * ESC, Z(h)) for z, h in ARCO] + [(meio - z * ESC, Z(h)) for z, h in ARCO[-2::-1]]); s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; u = np.linspace(0, s_[-1], 400); S = np.stack([np.interp(u, s_, pts[:, k]) for k in range(2)], 1); from scipy.ndimage import gaussian_filter1d; S = gaussian_filter1d(S, 5, axis=0, mode='nearest'); T_ = np.gradient(S, axis=0); N_ = np.stack([-T_[:, 1], T_[:, 0]], 1); N_ /= np.linalg.norm(N_, axis=1, keepdims=True); N_ *= np.sign(((np.array([meio, Z(.35)]) - S) * N_).sum(1))[:, None]  # para dentro
    arcos = np.arange(-28, 40, 11.); r = np.random.default_rng(4); X = np.linspace(-31, 36, 300); jj = np.linspace(0, 399, 150).astype(int); f1, f2 = r.random(8) * 6, r.random(8) * 6; V = np.zeros((300, 150, 3)); w = u[jj] / u[-1]; livre = np.min(np.abs(u[jj][:, None] - s_[None]), 1) / 3.2; livre = np.clip(livre, 0, 1)
    for i, x in enumerate(X):
        k = np.abs(x - arcos).min() / 5.5; vao = 1 - (1 - k) ** 2; barr = (.12 + .40 * livre) * vao; dobra = sum(.075 / (q + 1) * np.sin(x * (.45 + .37 * q) + w * (6 + 5.3 * q) + f1[q]) for q in range(6)) * k + .10 * np.sin(x * 1.9 + f2[0]) * k * np.exp(-(np.minimum(w, 1 - w) / .05) ** 2); V[i, :, 0] = x; V[i, :, 1:] = S[jj] + N_[jj] * (barr + dobra)[:, None]
    F = [(i * 150 + j, (i + 1) * 150 + j, (i + 1) * 150 + j + 1, i * 150 + j + 1) for i in range(299) for j in range(149)]; o = fardas.objeto('teto', V.reshape(-1, 3), F); o.data.materials.append(lo); o.data.polygons.foreach_set('use_smooth', [True] * len(F))
    for x in arcos:
        tubo([(x, *(S[k] + N_[k] * .24)) for k in range(0, 400, 8)], .19, fer)
    # a corda que prende a barra da lona na tábua de cima, pelos ilhoses
    pts = []; yb, zb = meio + (HALF - .034) * ESC, Z(LADO)
    for k, x in enumerate(np.arange(-30, 33, 2.6)):
        pts += [(x, yb, zb - .55 - .10 * np.sin(k * 2.1)), (x + 1.1, yb - .02, zb - .70 + .1 * np.sin(k * 1.3)), (x + 1.25, yb + .12, zb + .35), (x + 1.4, yb, zb - .66)]
    v, f = fardas.tubo(np.array(pts), .075, 8); q = fardas.objeto('corda', v, f); q.data.materials.append(cor); caixa((0, meio, piso - .3), (72, 2 * HALF * ESC, .6), tab, .05)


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
