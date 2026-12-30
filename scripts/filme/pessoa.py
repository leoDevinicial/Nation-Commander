"""Pessoa do filme no Blender (Cycles): corpo inteiro, pele, olhos e cabelo fio a fio, a partir da mesma malha CC0 dos rostos da abertura.
Tudo é montado com o alto em +y (unidade: 10 cm, origem entre os olhos) e entra na cena preso a um eixo que põe de pé."""
import hashlib, json, os, sys
from multiprocessing import Pool
import bpy
import numpy as np
from mathutils import Vector
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [AQUI, os.path.join(AQUI, '..', 'rostos')]
import exportar as ex
import fardas
import pele, pelos
from dentes import dentes
from malha import alvo, macro
from pelos import un

ss = pele.ss
V, VT, F = ex.V, ex.VT, ex.F
CACHE = os.environ.get('FILME_CACHE', '/tmp/filme-cache')
CORPO = [f for f in F['body'] if min(V[i][1] for i, _ in f) > -9.5]
CABECA = np.array([min(V[i][1] for i, _ in f) > 5.7 for f in CORPO])


def forma(P, cara=None):
    X = V + macro(P['idade'], P['origem'], P['musculo'], P['peso'], P.get('sexo', 'male'))
    for k, w in {**P['formas'], **(P.get('cara', {}) if cara is None else cara)}.items():
        X = X + w * alvo(k)
    c = X[[i for g in ('helper-l-eye', 'helper-r-eye') for f in F[g] for i, _ in f]].mean(0); X = X - c
    x = np.abs(X[:, 0]); w = ss(1.35, 2.5, x) * np.maximum(ss(-7, -5.5, X[:, 1]), ss(2.3, 2.9, x)); a = np.radians(33) * w; s = np.sign(X[:, 0]); px, py = x - 1.75, X[:, 1] + 2.2
    X[:, 0] = s * (1.75 + px * np.cos(a) + py * np.sin(a)); X[:, 1] = -2.2 - px * np.sin(a) + py * np.cos(a)
    from corpo import dedos_de_gente
    return dedos_de_gente(X)


def bolas(X):
    es = []
    for g in ('helper-l-eye', 'helper-r-eye'):
        O = X[sorted({i for f in F[g] for i, _ in f})]; A = np.c_[2 * O, np.ones(len(O))]; s = np.linalg.lstsq(A, (O**2).sum(1), rcond=None)[0]; es.append([*s[:3], float(np.sqrt(s[3] + (s[:3] ** 2).sum()))])
    return es


# ---- pele: duas folhas (cabeça com mais espaço; corpo, a folha original), pintadas pelo mesmo programa no ponto neutro
def _pinta(a):
    return pele.pintar(*a)


def _folha(tri, uvp, px):
    dono = np.full((px, px), -1, np.int32); peso = np.zeros((px, px, 3), np.float32); U = uvp * px
    for k, t in enumerate(tri):
        a, b, c = U[t]; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-6:
            continue
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 1).astype(int).clip(0, px - 1); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 1).astype(int).clip(0, px)
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); w1 = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / d; w2 = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2
        m = (w0 >= -.001) & (w1 >= -.001) & (w2 >= -.001); s = np.s_[y0:y1, x0:x1]; dono[s][m] = k; peso[s][m] = np.stack([w0, w1, w2], -1)[m]
    return dono, peso


def folhas(nome, P, px):
    """Cor linear, relevo e aspereza das duas folhas; guarda em disco porque demora."""
    ch = hashlib.md5((json.dumps(P['pele'], sort_keys=True) + open(pele.__file__).read() + str(px)).encode()).hexdigest()[:10]; arq = f'{CACHE}/{nome}-{ch}.npz'
    if os.path.exists(arq):
        d = np.load(arq); return [d['a'], d['b']]
    os.makedirs(CACHE, exist_ok=True); r = []
    for cab in (True, False):
        fs = [f for f, c in zip(CORPO, CABECA) if c == cab]; uv = np.array([ex.uv(f) if cab else [VT[t] for _, t in f] for f in fs], float); n = len(fs); p = px if cab else px // 2
        pos = np.array([[V[i] for i, _ in f] for f in fs]).reshape(-1, 3); q = np.arange(4 * n).reshape(-1, 4); tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        dono, peso = _folha(tri, uv.reshape(-1, 2), p); m = dono >= 0; N = (pos[tri[dono[m]]] * peso[m][..., None]).sum(1); k = max(1, len(N) // 200000)
        with Pool(4) as po:
            o = po.map(_pinta, [(a, P['pele']) for a in np.array_split(N, k)])
        im = np.zeros((p, p, 5), np.float32); im[m] = np.c_[np.concatenate([a[0] for a in o]), np.concatenate([a[1] for a in o]), np.concatenate([a[2] for a in o])]; im = ex.cheio(im, m)
        if cab:  # dentro da boca e atrás do olho
            a, b = int(.93 * p), int(.97 * p); im[a:b, int(.88 * p):int(.92 * p)] = [.30, .10, .09, 0, .5]; im[a:b, int(.94 * p):int(.98 * p)] = [*P['pele']['labio'], 0, .5]
        r.append(im)
    np.savez(arq, a=r[0], b=r[1]); return r


def imagem(nome, a):
    h, w = a.shape[:2]; i = bpy.data.images.new(nome, w, h, float_buffer=True, alpha=False); i.colorspace_settings.name = 'Non-Color'
    q = np.ones((h, w, 4), np.float32); q[..., :a.shape[2]] = a; i.pixels.foreach_set(q.ravel()); i.pack(); return i


def no(t, tipo, **k):
    n = t.nodes.new('ShaderNode' + tipo)
    for a, v in k.items():
        if a.startswith('_'):
            setattr(n, a[1:], v)
        else:
            n.inputs[a.replace('_', ' ')].default_value = v
    return n


def pele_mat(nome, im, molhada=0.):
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new
    c = no(t, 'TexImage', _image=imagem(nome + 'c', im[..., :3]), _interpolation='Cubic'); e = no(t, 'TexImage', _image=imagem(nome + 'e', np.stack([im[..., 3] * .25 + .5, im[..., 4], im[..., 4]], -1)), _interpolation='Cubic')
    s = no(t, 'SeparateColor'); L(e.outputs[0], s.inputs[0]); L(c.outputs[0], b.inputs['Base Color'])
    # o que a folha não alcança: a trama fina da pele, que quebra o brilho
    g = no(t, 'TexCoord'); v = no(t, 'TexVoronoi', Scale=55., _feature='DISTANCE_TO_EDGE'); r = no(t, 'TexNoise', Scale=30., Detail=5.); L(g.outputs['Object'], v.inputs['Vector']); L(g.outputs['Object'], r.inputs['Vector'])
    f = no(t, 'MapRange'); f.inputs['From Max'].default_value = .12; L(v.outputs['Distance'], f.inputs['Value'])
    b1 = no(t, 'Bump', Strength=.35, Distance=.0045); L(f.outputs[0], b1.inputs['Height']); b2 = no(t, 'Bump', Strength=1., Distance=.021 / .25); L(s.outputs[0], b2.inputs['Height']); L(b1.outputs[0], b2.inputs['Normal']); L(b2.outputs[0], b.inputs['Normal'])
    k = no(t, 'Math', _operation='MULTIPLY_ADD'); k.inputs[1].default_value = .82 - .22 * molhada; L(s.outputs[1], k.inputs[0]); q = no(t, 'MapRange'); q.inputs['To Min'].default_value = -.08; q.inputs['To Max'].default_value = .08; L(r.outputs['Fac'], q.inputs['Value']); L(q.outputs[0], k.inputs[2]); L(k.outputs[0], b.inputs['Roughness'])
    b.subsurface_method = 'RANDOM_WALK_SKIN'; b.inputs['Subsurface Weight'].default_value = 1; b.inputs['Subsurface Radius'].default_value = (1, .36, .19); b.inputs['Subsurface Scale'].default_value = .035; b.inputs['Subsurface IOR'].default_value = 1.4; b.inputs['Subsurface Anisotropy'].default_value = .8
    b.inputs['Specular IOR Level'].default_value = .5; b.inputs['Coat Weight'].default_value = .06 + .20 * molhada; b.inputs['Coat Roughness'].default_value = .32 - .12 * molhada
    return m


def simples(nome, cor, asp=.5, sss=0., coat=0., metal=0.):
    m = bpy.data.materials.new(nome); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*cor, 1); b.inputs['Roughness'].default_value = asp; b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Scale'].default_value = .02; b.inputs['Coat Weight'].default_value = coat; b.inputs['Metallic'].default_value = metal
    return m


def malha(nome, X, fs, mats, uv=None, mi=None, subd=2, pai=None):
    ids = sorted({i for f in fs for i in f}); de = {i: k for k, i in enumerate(ids)}; o = fardas.objeto(nome, X[ids], [[de[i] for i in f] for f in fs]); me = o.data
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [True] * len(fs))
    if mi is not None:
        me.polygons.foreach_set('material_index', mi)
    if uv is not None:
        u = me.uv_layers.new(name='uv'); u.data.foreach_set('uv', np.array([c for f in uv for c in f], np.float32).ravel())
    if subd:
        q = o.modifiers.new('s', 'SUBSURF'); q.levels = 0; q.render_levels = subd
    o.parent = pai; return o


# ---- olhos
def olho(nome, e, q, alvo_, pai):
    """Globo com íris funda e córnea de vidro por cima; `alvo_`: ponto para onde olha, no espaço da pessoa."""
    c, r = np.array(e[:3]), e[3]; n, k = 96, 64; th = np.linspace(0, np.pi, k + 1); ph = np.linspace(0, 2 * np.pi, n, endpoint=False)
    def giro(R):
        Vv = np.array([[a * np.sin(t) * np.cos(p), a * np.sin(t) * np.sin(p), a * np.cos(t) + z] for t, (a, z) in zip(th, R) for p in ph]); return Vv, [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(k) for j in range(n)]
    iris = .50; ri = r * np.sin(iris)
    dentro = []
    for t in th:
        if t < iris:  # disco da íris, um pouco fundo
            z = r * np.cos(iris) - .10 * r * (1 - (np.sin(t) / np.sin(iris)) ** 2); dentro.append((r, z - r * np.cos(t)))
        else:
            dentro.append((r, 0))
    fora = [(r * 1.004, .055 * r * ss(.62, .2, t)) for t in th]
    g = un(np.array(alvo_, float) - c); z = Vector((0, 0, 1)); rot = z.rotation_difference(Vector(g))
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; co = no(t, 'TexCoord'); sp = no(t, 'SeparateXYZ'); L(co.outputs['Object'], sp.inputs[0])
    cx = no(t, 'CombineXYZ'); L(sp.outputs[0], cx.inputs[0]); L(sp.outputs[1], cx.inputs[1]); ln = no(t, 'VectorMath', _operation='LENGTH'); L(cx.outputs[0], ln.inputs[0]); rad = no(t, 'Math', _operation='DIVIDE'); L(ln.outputs['Value'], rad.inputs[0]); rad.inputs[1].default_value = ri
    # fibras: ruído esticado do centro para fora
    nr = no(t, 'VectorMath', _operation='NORMALIZE'); L(cx.outputs[0], nr.inputs[0]); mis = no(t, 'VectorMath', _operation='SCALE'); L(cx.outputs[0], mis.inputs[0]); mis.inputs['Scale'].default_value = 2.2; som = no(t, 'VectorMath', _operation='ADD'); L(nr.outputs[0], som.inputs[0]); L(mis.outputs[0], som.inputs[1])
    fb = no(t, 'TexNoise', Scale=11., Detail=7., Roughness=.68); L(som.outputs[0], fb.inputs['Vector']); pert = no(t, 'Math', _operation='MULTIPLY_ADD'); L(fb.outputs['Fac'], pert.inputs[0]); pert.inputs[1].default_value = .16; som2 = no(t, 'Math', _operation='ADD'); L(rad.outputs[0], som2.inputs[0]); som2.inputs[1].default_value = -.08; L(som2.outputs[0], pert.inputs[2])
    cor = np.array(q['cor']); ra = no(t, 'ValToRGB'); L(pert.outputs[0], ra.inputs[0]); el = ra.color_ramp.elements; pup = q.get('pupila', .33)
    pares = [(pup - .03, (.002, .002, .002)), (pup + .02, tuple(cor * .55 + [.035, .018, .0])), (pup + .16, tuple(cor * 1.1 + [.04, .02, 0])), (.76, tuple(cor)), (.93, q['borda']), (1.0, tuple(np.array(q['borda']) * .8)), (1.05, (.62, .53, .49))]
    el[0].position, el[0].color = pares[0][0], (*pares[0][1], 1); el[1].position, el[1].color = pares[-1][0] if pares[-1][0] <= 1 else 1, (*pares[-1][1], 1)
    for p, cc in pares[1:-1]:
        x = el.new(min(p, .999)); x.color = (*cc, 1)
    claro = no(t, 'MapRange'); L(fb.outputs['Fac'], claro.inputs['Value']); claro.inputs['From Min'].default_value = .3; claro.inputs['From Max'].default_value = .72; claro.inputs['To Min'].default_value = .30; claro.inputs['To Max'].default_value = 2.3; fi = no(t, 'VectorMath', _operation='SCALE'); L(ra.outputs[0], fi.inputs[0]); L(claro.outputs[0], fi.inputs['Scale'])
    # branco do olho: nunca branco; rosado para os cantos, com vasos finos
    vs = no(t, 'TexNoise', Scale=7., Detail=6., Distortion=1.4); L(co.outputs['Object'], vs.inputs['Vector']); vv = no(t, 'ValToRGB'); L(vs.outputs['Fac'], vv.inputs[0]); ce = vv.color_ramp.elements; ce[0].position = .455; ce[0].color = (.70, .60, .55, 1); ce[1].position = .545; ce[1].color = (.70, .60, .55, 1); w = ce.new(.5); w.color = (.70 - .02, .60 - .16 * q.get('cansaco', .4), .55 - .16 * q.get('cansaco', .4), 1)
    canto = no(t, 'MapRange'); L(rad.outputs[0], canto.inputs['Value']); canto.inputs['From Min'].default_value = 1.2; canto.inputs['From Max'].default_value = 2.0; mx = no(t, 'Mix', _data_type='RGBA'); L(canto.outputs[0], mx.inputs[0]); L(vv.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (.60, .36, .30, 1)
    lim = no(t, 'MapRange', _interpolation_type='SMOOTHSTEP'); L(rad.outputs[0], lim.inputs['Value']); lim.inputs['From Min'].default_value = .86; lim.inputs['From Max'].default_value = 1.15; fim = no(t, 'Mix', _data_type='RGBA'); L(lim.outputs[0], fim.inputs[0]); L(fi.outputs[0], fim.inputs[6]); L(mx.outputs[2], fim.inputs[7]); L(fim.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .6; b.inputs['Specular IOR Level'].default_value = .1; b.inputs['Subsurface Weight'].default_value = .25; b.inputs['Subsurface Scale'].default_value = .02
    v = bpy.data.materials.new(nome + 'cornea'); v.use_nodes = True; t = v.node_tree; L = t.links.new; t.nodes.remove(t.nodes['Principled BSDF']); gl = no(t, 'BsdfGlass', IOR=1.376, Roughness=0.); tr = no(t, 'BsdfTransparent'); lp = no(t, 'LightPath'); mi = no(t, 'MixShader'); mm = no(t, 'Math', _operation='MAXIMUM'); L(lp.outputs['Is Shadow Ray'], mm.inputs[0]); L(lp.outputs['Is Diffuse Ray'], mm.inputs[1])
    nz = no(t, 'TexNoise', Scale=5.); bu = no(t, 'Bump', Strength=.08, Distance=.01); L(nz.outputs['Fac'], bu.inputs['Height']); L(bu.outputs[0], gl.inputs['Normal']); L(mm.outputs[0], mi.inputs[0]); br = no(t, 'BsdfGlossy', Roughness=.045); br.inputs['Color'].default_value = (.045, .045, .045, 1); L(bu.outputs[0], br.inputs['Normal']); so = no(t, 'AddShader'); L(gl.outputs[0], so.inputs[0]); L(br.outputs[0], so.inputs[1]); L(so.outputs[0], mi.inputs[1]); L(tr.outputs[0], mi.inputs[2]); L(mi.outputs[0], t.nodes['Material Output'].inputs['Surface'])
    for nn, R, mt in ((nome, [(a * .985, z_ * .985) for a, z_ in dentro], m), (nome + 'v', fora, v)):
        Vv, Ff = giro(R); o = malha(nn, Vv, Ff, [mt], subd=0, pai=pai); o.location = c; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = rot


# ---- cabelo
def fios_mat(nome, mel, ver, asp=.28, brancos=0., molhado=0., prata=.13):
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; L = t.links.new; t.nodes.remove(t.nodes['Principled BSDF']); h = no(t, 'BsdfHairPrincipled', _parametrization='MELANIN'); a = no(t, 'Attribute', _attribute_name='tom')
    r = no(t, 'MapRange'); L(a.outputs['Fac'], r.inputs['Value']); r.inputs['To Min'].default_value = min(1, mel + .09); r.inputs['To Max'].default_value = mel - .13
    # tom acima de 1 = fio branco
    g = no(t, 'Math', _operation='GREATER_THAN'); L(a.outputs['Fac'], g.inputs[0]); g.inputs[1].default_value = 1.5; x = no(t, 'Mix'); L(g.outputs[0], x.inputs[0]); L(r.outputs[0], x.inputs[2]); x.inputs[3].default_value = prata; L(x.outputs[0], h.inputs['Melanin'])
    h.inputs['Melanin Redness'].default_value = ver; h.inputs['Roughness'].default_value = asp - .1 * molhado; h.inputs['Radial Roughness'].default_value = .42; h.inputs['Coat'].default_value = .5 * molhado; h.inputs['Random Roughness'].default_value = .2
    L(h.outputs[0], t.nodes['Material Output'].inputs['Surface']); return m


def fios(nome, lotes, mat, pai):
    """`lotes`: (S nxkx3, tom n, raio)."""
    c = bpy.data.hair_curves.new(nome); c.add_curves([S.shape[1] for S, _, _ in lotes for _ in range(len(S))]); P = np.concatenate([S.reshape(-1, 3) for S, _, _ in lotes]).astype(np.float32); c.attributes['position'].data.foreach_set('vector', P.ravel())
    R = np.concatenate([(r * np.interp(np.linspace(0, 1, S.shape[1]), [0, .1, .6, 1], [.7, 1, .95, .25])[None] * np.ones((len(S), 1))).ravel() for S, _, r in lotes]).astype(np.float32); a = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT'); a.data.foreach_set('value', R)
    a = c.attributes.new('tom', 'FLOAT', 'CURVE'); a.data.foreach_set('value', np.concatenate([t for _, t, _ in lotes]).astype(np.float32)); c.materials.append(mat); o = bpy.data.objects.new(nome, c); bpy.context.scene.collection.objects.link(o); o.parent = pai; return o


def raiz(p, q):
    """Onde nasce o cabelo dela: sem costeleta de homem; na frente da orelha ele rareia até sumir."""
    x = np.abs(p[:, 0]); return pelos.couro(p, q) * (1 - ss(.10, .32, p[:, 2]) * ss(7.62, 7.34, p[:, 1]) * ss(.45, .6, x))


def solto(P, X, N0, tri, rng, molhado=0.):
    """Cabelo solto e encharcado: junta em mechas grossas, cola na testa e escorre."""
    q = P['pele']; c = pelos.Couro(X, N0, tri); n = 30000; R0, Q, N, _ = c.raizes(rng, n, lambda p: raiz(p, q) ** 1.3); g = pelos.mechas(np.round(Q * 9) / 9, 5, 41); onda = pelos.mechas(Q, 2.6, 47); s = np.where(Q[:, 0] > .16, 1., -1.); k = 18; passo = [0]
    def d(p, m):
        # jogado para trás com a mão; passa por trás da orelha e cai
        passo[0] += 1; z = passo[0]; alto = ss(.1, .9, p[:, 1]); f = ss(-.35, .35, p[:, 2]); return np.stack([s * (.42 * alto) + .16 * np.sin(z * .7 + g[:, 0] * 9), .10 * alto * f - 1.05 * (1 - alto), -1.15 * f - .40 * (1 - f) * alto + .14 * np.cos(z * .6 + g[:, 1] * 9)], 1) + .42 * g + .34 * onda
    S = pelos.fio(c, R0, N, d, 1.75 + .4 * rng.random(n) + .8 * g[:, 2], k, lambda t: .006 + (.008 + .05 * np.maximum(0, g[:, 0]) + .010 * rng.random(n)), .02)
    # as pontas de cada mecha se colam
    ch = np.round((Q + .06 * onda) * [6.5, 7.5, 6.5]).astype(int); _, inv = np.unique(ch, axis=0, return_inverse=True); inv = inv.ravel(); cont = np.bincount(inv); w = ss(.05, .5, np.linspace(0, 1, k))[None, :, None] * .97 * molhado
    m = np.stack([np.stack([np.bincount(inv, S[:, i, j]) / cont for j in range(3)], 1) for i in range(k)], 1); S = S * (1 - w) + m[inv] * w
    # mechas que a chuva colou na testa, na têmpora e no pescoço
    m = 2600; R1, Q1, N1, _ = c.raizes(rng, m, lambda p: raiz(p, q) * (1 - raiz(p, q)) * 3 * (p[:, 2] > .25)); feixe = np.floor((np.arctan2(Q1[:, 0], Q1[:, 1] - 7.3)) * 6.5); s1 = np.where(Q1[:, 0] > .1, 1., -1.); ps = [0]; fica = np.isin(feixe.astype(int) % 5, (0, 3))
    def d1(p, mm):
        ps[0] += 1; z = ps[0]; return np.stack([s1 * (.75 - .05 * z) + .3 * np.sin(z * .55 + feixe * 1.9), -.7 - .04 * z * np.ones(m), np.full(m, -.12)], 1) + rng.normal(0, .02, (m, 3))
    S1 = pelos.fio(c, R1, N1, d1, .75 + .35 * np.sin(feixe * 2.3), 14, lambda t: .010); 
    # cada mecha fecha numa ponta
    fe = feixe.astype(int); fe = fe - fe.min(); ct = np.maximum(1, np.bincount(fe)); w = ss(.0, .6, np.linspace(0, 1, 14))[None, :, None] * .93; md = np.stack([np.stack([np.bincount(fe, S1[:, i, j]) / ct for j in range(3)], 1) for i in range(14)], 1); S1 = (S1 * (1 - w) + md[fe] * w)[fica]
    return [(S, np.clip(.45 + .5 * onda[:, 1] + rng.normal(0, .14, n), 0, 1), .00125), (S1, np.full(len(S1), .4), .0013)]


def longo(P, X, N0, tri, rng, molhado=0.):
    """Cabelo comprido, seco e solto: risca de lado, passa por trás de uma orelha e cai sobre o casaco."""
    q = P['pele']; c = pelos.Couro(X, N0, tri); k = 30; n = 32000
    # o pano também segura o fio
    Vs, Ns = [c.nuvem], [c.nn]
    for o in bpy.data.objects:
        if o.name.split('.')[0] in ('cardiga', 'blusa', 'gola', 'barra'):
            m = o.data; v = np.zeros(3 * len(m.vertices), np.float32); m.vertices.foreach_get('co', v); w = np.array([a.vector for a in m.vertex_normals]); v = v.reshape(-1, 3); e = np.array([a.vertices for a in m.edges]); v2 = np.concatenate([v, v[e].mean(1)]); w2 = np.concatenate([w, w[e].mean(1)]); f = v2 - [0, 0, -.5]; f[:, 1] = np.where(v2[:, 1] < -1.3, .8, 0); w2 = un(w2 * np.sign((w2 * f).sum(1, keepdims=True) + 1e-9)); Vs.append(v2 + .07 * w2); Ns.append(w2)
    c.nuvem, c.nn = np.concatenate(Vs), np.concatenate(Ns); c.kd = pelos.cKDTree(c.nuvem)
    R0, Q, N, _ = c.raizes(rng, n, lambda p: raiz(p, q) ** 1.3); onda = pelos.mechas(Q, 3.0, 47); fina = pelos.mechas(Q, 12, 53); s = np.where(Q[:, 0] > .16, 1., -1.); fase = onda[:, 0] * 5 + 3 * s; tras = .75 * ss(.45, .1, Q[:, 2] + .15 * onda[:, 2]); passo = [0]
    def d(p, m):
        passo[0] += 1; z = passo[0]; alto = ss(.0, 1.0, p[:, 1]); f = ss(-.2, .5, p[:, 2]); on = .30 * np.sin(z * .46 + fase) * min(1, z / 8)
        return np.stack([s * (.75 * alto + .10) + on, .10 * alto * f - 1.15 * (1 - alto) - .15, -.85 * f * ss(-1.4, -.2, p[:, 1]) - .12 - tras * ss(-.4, -1.3, p[:, 1]) + .7 * on], 1) + .24 * onda + .15 * fina
    vol = .035 + .05 * rng.random(n) + .05 * np.maximum(0, onda[:, 1]); S = pelos.fio(c, R0, N, d, 2.85 + .35 * rng.random(n) + .7 * onda[:, 2], k, lambda t: .008 + vol * min(1, t * 3.5), .012)
    ch = np.round((Q + .05 * onda) * 11).astype(int); _, inv = np.unique(ch, axis=0, return_inverse=True); inv = inv.ravel(); ct = np.bincount(inv); w = ss(.25, 1, np.linspace(0, 1, k))[None, :, None] * .5; md = np.stack([np.stack([np.bincount(inv, S[:, i, j]) / ct for j in range(3)], 1) for i in range(k)], 1); S = S * (1 - w) + md[inv] * w
    m = 260; R1, Q1, N1, _ = c.raizes(rng, m, lambda p: raiz(p, q) ** 2); s1 = np.where(Q1[:, 0] > .16, 1., -1.); D = np.stack([s1 * .5, np.full(m, -.7), np.full(m, -.4)], 1) + rng.normal(0, .25, (m, 3))
    return [(S, np.where(rng.random(n) < P['cabelo']['brancos'], 2., np.clip(.48 + .45 * onda[:, 1] + rng.normal(0, .15, n), 0, 1)), .00125), (pelos.fio(c, R1, N1, lambda p, mm: D + .2 * mm, .5 + .6 * rng.random(m), 12, lambda t: .07 + .08 * t, .03, .4), np.full(m, .5), .0008)]


def gel(P, X, N0, tri, rng, molhado=0.):
    """Cabelo de homem, curto, penteado para a frente com gel: lados rentes, o topo cai na testa em mechas pontudas de tamanhos diferentes."""
    q = P['pele']; c = pelos.Couro(X, N0, tri); n = 30000; k = 14; R0, Q, N, _ = c.raizes(rng, n, lambda p: pelos.couro(p, q) ** 1.4 * (.45 + .55 * ss(7.35, 7.95, p[:, 1]))); onda = pelos.mechas(Q, 3.2, 61); fina = pelos.mechas(Q, 11, 67)
    topo = ss(7.74, 8.10, Q[:, 1] + .10 * onda[:, 0]) * (1 - .72 * ss(.36, .62, np.abs(Q[:, 0]))); frente = ss(.15, .95, Q[:, 2]) * topo; s = np.where(Q[:, 0] > .22, 1., -1.); lado = np.sign(Q[:, 0])
    # um pouco para a esquerda dele, nunca uma franja reta
    cai = np.stack([.42 + .5 * onda[:, 0], np.full(n, -.62), .95 + .2 * onda[:, 2]], 1); baixo = np.stack([.05 * lado, np.full(n, -1.), .32 * ss(-.7, .3, Q[:, 2])], 1); D = baixo + (cai - baixo) * topo[:, None] + .30 * fina + .28 * onda * topo[:, None] + rng.normal(0, .06, (n, 3))
    comp = (.075 + .035 * rng.random(n) + topo * (.50 + .20 * onda[:, 1] + .07 * rng.random(n)) + .16 * frente * onda[:, 2]).clip(.05) * (.55 + .45 * ss(.2, .9, pelos.couro(Q, q)))
    alt = .006 + topo * (.052 + .05 * np.maximum(0, onda[:, 1]) + .03 * rng.random(n))
    S = pelos.fio(c, R0, N, lambda p, m: D, comp, k, lambda t: .006 + alt * np.sin(min(1, t * 1.25) * np.pi * .62), .012, .18)
    # o gel junta o topo em mechas que fecham em ponta; nos lados quase nada
    ch = np.round((Q + .07 * onda + .03 * fina) * [7.5, 6., 5.5]).astype(int); _, inv = np.unique(ch, axis=0, return_inverse=True); inv = inv.ravel(); ct = np.bincount(inv); w = ss(.12, 1., np.linspace(0, 1, k))[None, :, None] * (.12 + .74 * topo)[:, None, None]
    md = np.stack([np.stack([np.bincount(inv, S[:, i, j]) / ct for j in range(3)], 1) for i in range(k)], 1); S = S * (1 - w) + md[inv] * w
    m = 220; R1, Q1, N1, _ = c.raizes(rng, m, lambda p: pelos.couro(p, q) ** 2 * ss(7.8, 8.1, p[:, 1])); D1 = np.array([.3, -.4, .9]) + rng.normal(0, .35, (m, 3))
    return [(S, np.clip(.5 + .5 * onda[:, 1] + rng.normal(0, .22, n), 0, 1), .00115), (pelos.fio(c, R1, N1, lambda p, mm: D1 + .3 * mm, .25 + .3 * rng.random(m), 9, lambda t: .05 + .06 * t, .02, .4), np.full(m, .5), .0009)]


def coque(P, X, N0, tri, rng, molhado=0.):
    """Cabelo comprido preso às pressas num coque baixo, com fios que escapam na têmpora e na nuca."""
    q = P['pele']; c = pelos.Couro(X, N0, tri); brancos = P['cabelo']['brancos']; tras = X[(np.abs(X[:, 0]) < .2) & (np.abs(X[:, 1] + .12) < .2)][:, 2].min(); T = np.array([.05, -.10, tras - .17]); L = []
    tom = lambda n, onda: np.where(rng.random(n) < brancos, 2., np.clip(.45 + .5 * onda + rng.normal(0, .16, n), 0, 1))
    n = 26000; R0, Q, N, _ = c.raizes(rng, n, lambda p: raiz(p, q) ** 1.4); onda = pelos.mechas(Q, 3.6, 21); fina = pelos.mechas(Q, 13, 27); s = np.where(Q[:, 0] > .13, 1., -1.)
    frente = ss(-.1, .95, Q[:, 2]); alto = ss(7.3, 8.05, Q[:, 1]); D = T - R0; dist = np.linalg.norm(D, axis=1)
    def d(p, m):
        a = un(T - p); f = ss(.1, .95, p[:, 2]) ; g = np.stack([s * .95 * f * ss(.95, .2, np.abs(p[:, 0])), -.18 * f, -.55 * f], 1); return a * (1 - .45 * f)[:, None] + g + .2 * onda * [1, .6, .6] + .1 * fina
    vol = (.05 + .075 * alto + .035 * onda[:, 0] + .02 * fina[:, 1] + .03 * rng.random(n) ** 2).clip(.02, .3)
    comp = dist * (1.02 + .33 * frente + .12 * alto); k = 15; est = [0.]
    def alt(t):
        return .006 + vol * np.sin(min(1, t * 1.15 + .06) * np.pi * .62)
    # `rente` aceita altura por fio
    S = pelos.fio(c, R0, N, d, comp, k, alt); w = ss(.62, .97, np.linspace(0, 1, k))[None, :, None]; fim = T + un(R0 - T) * .20 + rng.normal(0, .035, (n, 3)); S = S * (1 - w) + fim[:, None] * w; L.append((S, tom(n, onda[:, 1]), .00135))
    # o coque: voltas de mecha em torno de um eixo que aponta para trás e um pouco para baixo
    m = 13000; eixo = un(np.array([.05, -.25, -1.])); u = un(np.cross([0, 1, 0], eixo)); v = np.cross(eixo, u); g = rng.integers(0, 26, m); a0 = rng.random(26)[g] * 6.28 + rng.normal(0, .25, m); r = (.10 + .19 * rng.random(26)[g] ** .7) + rng.normal(0, .016, m); h = rng.normal(0, .07, 26)[g] + rng.normal(0, .018, m); tt = np.linspace(0, 1, 18); incl = rng.normal(0, .35, 26)[g]; volta = 2.6 + 2.2 * rng.random(26)[g]
    A = a0[:, None] + volta[:, None] * tt; rr = r[:, None] * (1 + .10 * np.sin(A * 2 + g[:, None])); H = h[:, None] + (.13 * np.sqrt(np.clip(1 - (rr / .33) ** 2, 0, 1))) + .05 * np.sin(A + incl[:, None] * 5)
    S = T + rr[..., None] * (np.cos(A)[..., None] * u * 1.08 + np.sin(A)[..., None] * v) + H[..., None] * eixo; L.append((S, tom(m, np.sin(g * 1.7) * .6), .0014))
    # os que escaparam
    m = 120; R1, Q1, N1, _ = c.raizes(rng, m, lambda p: pelos.couro(p, q) * (np.exp(-((np.abs(p[:, 0]) - .62) / .07) ** 2) * ss(.45, .7, p[:, 2]) * ss(7.5, 7.7, p[:, 1]) + .25 * ss(6.95, 6.75, p[:, 1]))); s1 = np.sign(Q1[:, 0]); gr = np.floor(Q1[:, 1] * 9) + 10 * s1; fase = gr * 2.4; comp = .55 + .75 * rng.random(m) + .25 * np.sin(gr)
    passo = [0]
    def d2(p, mm):
        passo[0] += 1; z = passo[0]; return np.stack([s1 * (.28 * np.cos(z * .55 + fase) + .12), np.full(m, -1.), .22 * np.sin(z * .5 + fase) + .05], 1) + rng.normal(0, .05, (m, 3))
    S = pelos.fio(c, R1, N1, d2, comp, 14, lambda t: .02 + .05 * np.sin(t * 3), 0, .55); L.append((S, tom(m, np.zeros(m)), .0013))
    # penugem na linha da testa e fios arrepiados
    m = 900; R2, Q2, N2, _ = c.raizes(rng, m, lambda p: raiz(p, q) ** .5 * (1 - raiz(p, q)) * 3 * (p[:, 2] > .05)); D2 = un(T - R2) + rng.normal(0, .14, (m, 3)); L.append((pelos.fio(c, R2, N2, lambda p, mm: D2 + .12 * mm, .05 + .08 * rng.random(m), 6, lambda t: .003 + .012 * t, 0, .1), rng.random(m) * .5 + .4, .0007))
    m = 420; R3, Q3, N3, _ = c.raizes(rng, m, lambda p: raiz(p, q) ** 2); D3 = un(T - R3) + rng.normal(0, .28, (m, 3)); L.append((pelos.fio(c, R3 + N3 * .06, N3, lambda p, mm: D3 + .35 * mm + rng.normal(0, .1, (m, 3)), .25 + .5 * rng.random(m), 10, lambda t: .10 + .10 * t, .02, .5), tom(m, np.zeros(m)), .0009))
    return L


def gotas(X, X0, tri, pai, quantas=420, semente=8):
    """Água de chuva no rosto: gotas achatadas contra a pele e as que já escorreram."""
    rng = np.random.default_rng(semente); c = pelos.Couro(X, X0, tri); R, Q, N, _ = c.raizes(rng, quantas, lambda p: ss(-.1, .3, p[:, 2]) * (np.hypot((np.abs(p[:, 0]) - .31) / .22, (p[:, 1] - 7.283) / .13) > 1) * ((np.abs(p[:, 0]) > .42) | (p[:, 1] > 7.12) | (p[:, 1] < 6.42))); V, f = [], []; n, m = 12, 6
    for k in range(quantas):
        r = .007 + .015 * rng.random() ** 3; u = un(np.cross(N[k], [1, 0, 0])); w = np.cross(N[k], u); corre = 1 + (3.5 * rng.random() if r > .014 else 0); u = u * np.sign(-u[1] or 1); b = len(V)
        for i in range(m + 1):
            a = i / m * np.pi / 2
            for j in range(n):
                t = 2 * np.pi * j / n; cu, cw = np.cos(t), np.sin(t); V.append(R[k] + r * np.cos(a) * (u * cu * (corre if cu < 0 else 1) + w * cw) + N[k] * (r * .55 * np.sin(a) - .001))
        f += [(b + i * n + j, b + i * n + (j + 1) % n, b + (i + 1) * n + (j + 1) % n, b + (i + 1) * n + j) for i in range(m) for j in range(n)]
    o = fardas.objeto('gotas', np.array(V), f); g = bpy.data.materials.new('agua'); g.use_nodes = True; b = g.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (1, 1, 1, 1); b.inputs['Roughness'].default_value = .02; b.inputs['IOR'].default_value = 1.333; b.inputs['Transmission Weight'].default_value = 1; o.data.materials.append(g); o.data.polygons.foreach_set('use_smooth', [True] * len(f)); o.visible_shadow = False; o.parent = pai


def pessoa(nome, P, px=2048, olhar=(0, 0, 12), cara=None, cabelo=coque, molhado=0., semente=3, veste=None):
    """Monta e devolve (eixo, X). Sempre vestida: abaixo da gola a pele não é montada, e quem não traz `veste` acaba no pescoço."""
    X = forma(P, cara); eixo = bpy.data.objects.new(nome, None); bpy.context.scene.collection.objects.link(eixo); eixo.rotation_euler = (np.pi / 2, 0, 0)
    if veste:
        veste(X, eixo)
    a, b = folhas(nome, P, px); fs = [tuple(i for i, _ in f) for f in CORPO]; uv = [ex.uv(f) if c else [VT[t] for _, t in f] for f, c in zip(CORPO, CABECA)]
    ve = [k for k, f in enumerate(fs) if min(X[i, 1] for i in f) > -1.95 and max(abs(X[i, 0]) for i in f) < 1.35]
    malha(nome + '-pele', X, [fs[k] for k in ve], [pele_mat(nome + '-a', a, molhado), pele_mat(nome + '-b', b, molhado)], [uv[k] for k in ve], [0 if CABECA[k] else 1 for k in ve], pai=eixo)
    den = X.copy(); calma = forma(P, {})
    for g, d in (('helper-upper-teeth', [0, -.078, .02]), ('helper-lower-teeth', [0, -.055, -.015]), ('helper-tongue', [0, -.115, -.08])):
        den[sorted({i for f in F[g] for i, _ in f})] += d
    dentes(nome + '-dentes', calma, den, eixo, P.get('dente', (.66, .57, .43)), P.get('dente_torto', 1.)); malha(nome + '-lingua', den, [tuple(i for i, _ in f) for f in F['helper-tongue']], [simples('lingua', (.42, .15, .13), .35, .5)], pai=eixo)
    es = bolas(X)
    for k, e in enumerate(es):
        olho(f'{nome}-olho{k}', e, P['olhos'], olhar, eixo)
    q = np.array([f for f, c in zip(fs, CABECA) if c]); tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); usa = np.unique(tri); de = np.zeros(len(X), int); de[usa] = np.arange(len(usa)); rng = np.random.default_rng(semente)
    lt = {l['nome']: l for l in pelos.pentear(nome, P['pele'], X[usa], V[usa], de[tri], es)}; h = P['cabelo']
    fios(nome + '-sobr', [(lt['sobrancelha']['S'], np.where(np.random.default_rng(8).random(len(lt['sobrancelha']['tom'])) < h.get('sobr_brancos', 0), 2., np.clip(lt['sobrancelha']['tom'], 0, 1)), h.get('sobr_raio', .00085))], fios_mat('sobr', h.get('sobr', .80), h.get('sobr_ver', .3), .45, prata=h.get('prata', .13)), eixo); fios(nome + '-cil', [(lt['cilio']['S'], lt['cilio']['tom'] * 0, .0009)], fios_mat('cil', .9, .3, .4), eixo)
    if cabelo:
        fios(nome + '-cabelo', cabelo(P, X[usa], V[usa], de[tri], rng, molhado), fios_mat('cab', h['melanina'], h['vermelho'], .26, molhado=max(molhado, h.get('gel', 0)), prata=h.get('prata', .13)), eixo)
    if molhado > .3:
        gotas(X[usa], V[usa], de[tri], eixo)
    if P['pele'].get('barba', 0) > .2:  # barba de dois dias: ponta de fio mesmo, não só sombra
        c = pelos.Couro(X[usa], V[usa], de[tri]); m = int(16000 * min(1, P['pele']['barba'] * 2)); q_ = P['pele']
        zona = lambda p: np.clip(ss(6.74, 6.58, p[:, 1] - .9 * np.clip(np.abs(p[:, 0]) - .33, 0, .3)) + pele.manta(p, [0, 6.76, 1.45], [.21, .05, .3]), 0, 1) * ss(6.05, 6.25, p[:, 1]) * (1 - pele.labio(p)) * ss(.2, .75, p[:, 2]) * (1 - .6 * pele.manta(np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1), [.16, 6.46, 1.5], [.06, .045, .3])) * (.35 + .65 * ss(.62, .25, np.abs(p[:, 0])))
        R, Q, N, _ = c.raizes(rng, m, zona); D = np.stack([.3 * Q[:, 0], np.full(m, -1.), np.full(m, .1)], 1) + rng.normal(0, .3, (m, 3)); fios(nome + '-barba', [(pelos.fio(c, R, N, lambda p, mm: D + .9 * mm, .007 + .009 * rng.random(m), 3, lambda t: .001 + .008 * t, 0, .5), rng.random(m) * .6, .00055)], fios_mat('barba', .93, .3, .4), eixo)
    # penugem do rosto: contra a luz, é ela que tira a cara de cera
    c = pelos.Couro(X[usa], V[usa], de[tri]); m = 9000 if molhado < .3 else 2500; R, Q, N, _ = c.raizes(rng, m, lambda p: ss(.3, .7, p[:, 2]) * (1 - pele.labio(p)) * (1 - pele.cabelo(p, P['pele'])) * (np.hypot((np.abs(p[:, 0]) - .31) / .2, (p[:, 1] - 7.283) / .1) > 1) * (.35 + .65 * ss(.35, .7, np.abs(p[:, 0]))))
    D = np.stack([np.sign(Q[:, 0]) * .5, np.full(m, -1.), np.full(m, -.2)], 1) + rng.normal(0, .25, (m, 3)); fios(nome + '-penugem', [(pelos.fio(c, R, N, lambda p, mm: D + .5 * mm, .013 + .013 * rng.random(m), 4, lambda t: .002 + .008 * t, 0, .35), np.full(m, .5), .00028)], fios_mat('penugem', .16, .2, .4), eixo)
    return eixo, X


# ---- câmera e render
def camera(pos, alvo_, mm=85, f=2.0, foco=None):
    c = bpy.data.cameras.new('c'); c.lens = mm; c.sensor_width = 36; o = bpy.data.objects.new('c', c); bpy.context.scene.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector(alvo_) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.camera = o
    if f:
        c.dof.use_dof = True; c.dof.aperture_fstop = f / 10 if False else f; c.dof.focus_distance = (Vector(foco or alvo_) - Vector(pos)).length
    return o


def render(arq, w, h, amostras=64, exp=0., look='AgX - Medium High Contrast'):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = amostras; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .02; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 8; s.cycles.transparent_max_bounces = 16; s.cycles.sample_clamp_indirect = 4; s.cycles.caustics_refractive = False; s.cycles.caustics_reflective = False; s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 100
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = look; s.view_settings.exposure = exp; s.render.filepath = arq; s.render.image_settings.file_format = 'PNG'; s.cycles_curves.shape = 'THICK' if False else 'RIBBONS'
    import time
    t = time.time(); bpy.ops.render.render(write_still=True); print('render', os.path.basename(arq), round(time.time() - t, 1), 's', flush=True)
