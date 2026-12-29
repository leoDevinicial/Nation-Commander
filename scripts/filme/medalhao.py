"""O medalhão do Alarcón: duas metades de latão dourado gasto, dobradiça que gira de verdade, foto sob o aro e corrente. Unidade: 1 cm. Sem letra nem símbolo.
`medalhao(foto, abre)` devolve o eixo; `abre` em graus (0 fechado). A tampa gira no pino da dobradiça, à esquerda."""
import os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

A, B = 1.12, 1.42  # meio-eixos do oval
un = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)


def no(t, tipo, **k):
    n = t.nodes.new('ShaderNode' + tipo)
    for a, v in k.items():
        setattr(n, a[1:], v) if a[0] == '_' else setattr(n.inputs[a.replace('_', ' ')], 'default_value', v)
    return n


def ouro(nome='ouro', gravado=False, gasto=1.):
    """Latão com banho de ouro de décadas: escuro no fundo do lavrado, claro onde o dedo passa, riscos finos em toda direção."""
    m = bpy.data.materials.new(nome); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; g = no(t, 'TexCoord'); O = g.outputs['Object']
    b.inputs['Metallic'].default_value = 1
    s1 = no(t, 'TexNoise', Scale=3.2, Detail=9., Roughness=.66); L(O, s1.inputs['Vector'])
    ao = no(t, 'AmbientOcclusion', Distance=.09, _samples=12); f = no(t, 'MapRange'); L(ao.outputs['AO'], f.inputs['Value']); f.inputs['From Min'].default_value = .45; f.inputs['From Max'].default_value = .97
    pt = no(t, 'Math', _operation='MULTIPLY_ADD'); L(s1.outputs['Fac'], pt.inputs[0]); pt.inputs[1].default_value = .9 * gasto; pt.inputs[2].default_value = -.28 * gasto; mi = no(t, 'Math', _operation='SUBTRACT', _use_clamp=True); L(f.outputs[0], mi.inputs[0]); L(pt.outputs[0], mi.inputs[1])
    c = no(t, 'ValToRGB'); L(mi.outputs[0], c.inputs[0]); e = c.color_ramp.elements; e[0].position, e[0].color = .0, (.055, .030, .014, 1); e[1].position, e[1].color = 1., (.80, .56, .27, 1); x = e.new(.45); x.color = (.42, .255, .10, 1); L(c.outputs[0], b.inputs['Base Color'])
    # riscos: ruído muito esticado, em três direções
    soma = None
    for ang, esc in ((.3, 38.), (1.4, 46.), (2.5, 33.)):
        mp = no(t, 'Mapping'); L(O, mp.inputs[0]); mp.inputs['Rotation'].default_value = (0, 0, ang); mp.inputs['Scale'].default_value = (1, .03, 1); r = no(t, 'TexNoise', Scale=esc, Detail=2.); L(mp.outputs[0], r.inputs['Vector']); q = no(t, 'MapRange'); L(r.outputs['Fac'], q.inputs['Value']); q.inputs['From Min'].default_value = .62; q.inputs['From Max'].default_value = .72
        if soma is None:
            soma = q.outputs[0]
        else:
            a = no(t, 'Math', _operation='MAXIMUM'); L(soma, a.inputs[0]); L(q.outputs[0], a.inputs[1]); soma = a.outputs[0]
    rg = no(t, 'Math', _operation='MULTIPLY_ADD'); L(s1.outputs['Fac'], rg.inputs[0]); rg.inputs[1].default_value = .34; rg.inputs[2].default_value = .10; rr = no(t, 'Math', _operation='MULTIPLY_ADD'); L(soma, rr.inputs[0]); rr.inputs[1].default_value = .12; L(rg.outputs[0], rr.inputs[2]); L(rr.outputs[0], b.inputs['Roughness'])
    b1 = no(t, 'Bump', Strength=.35, Distance=.004, _invert=True); L(soma, b1.inputs['Height']); b2 = no(t, 'Bump', Strength=.25, Distance=.02); am = no(t, 'TexNoise', Scale=2.1, Detail=3.); L(O, am.inputs['Vector']); L(am.outputs['Fac'], b2.inputs['Height']); L(b1.outputs[0], b2.inputs['Normal']); L(b2.outputs[0], b.inputs['Normal']); return m


def obj(nome, V, F, mats, pai, mi=None, subd=0):
    m = bpy.data.meshes.new(nome); m.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(int(i) for i in f) for f in F]); m.update(); o = bpy.data.objects.new(nome, m); bpy.context.scene.collection.objects.link(o)
    for a in mats if isinstance(mats, list) else [mats]:
        m.materials.append(a)
    m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    if mi is not None:
        m.polygons.foreach_set('material_index', mi)
    if subd:
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = 0; s.render_levels = subd
    o.parent = pai; return o


def oval(perfil, n=360, lavra=None):
    """Perfil (k do oval 0..1+, z) girado no oval; `lavra(k, ang)` soma altura."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); V = []
    for k, z in perfil:
        zz = np.full(n, float(z)) + (lavra(k, a) if lavra is not None else 0); V.append(np.stack([A * k * np.cos(a), B * k * np.sin(a), zz], 1))
    P = len(perfil); return np.concatenate(V), [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(P - 1) for j in range(n)]


def lavrado(k, a):
    """Lavra à mão: raios finos que nascem no centro e um rebordo de folhas, um pouco desiguais."""
    ss = lambda p, q, x: np.clip((x - p) / (q - p), 0, 1) ** 2 * (3 - 2 * np.clip((x - p) / (q - p), 0, 1)); rng = np.random.default_rng(5); d = np.interp(a, np.linspace(0, 2 * np.pi, 40), rng.normal(0, .5, 40), period=2 * np.pi)
    raio = -.016 * ss(.86, 1., np.abs(np.cos(a * 22 + 1.6 * k + .15 * d))) * ss(.24, .34, k) * ss(.70, .62, k)
    folha = .020 * np.abs(np.sin(a * 17 + 3.4 * np.abs(k - .81) * 8 + .2 * d)) ** .7 * ss(.72, .76, k) * ss(.90, .86, k) - .006 * (.72 < k < .90)
    anel = -.022 * (np.exp(-((k - .71) / .008) ** 2) + np.exp(-((k - .915) / .008) ** 2) + np.exp(-((k - .225) / .009) ** 2)); return raio + folha + anel


def tubo(pts, r, n=12, fecha=False):
    p = np.array(pts, float); t = un(np.roll(p, -1, 0) - np.roll(p, 1, 0)) if fecha else un(np.gradient(p, axis=0)); u = un(np.cross(t, [.013, .021, 1.])); w = np.cross(t, u); a = np.linspace(0, 2 * np.pi, n, endpoint=False); m = len(p)
    V = (p[:, None] + r * (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None])).reshape(-1, 3); return V, [(i * n + j, i * n + (j + 1) % n, (i + 1) % m * n + (j + 1) % n, (i + 1) % m * n + j) for i in range(m if fecha else m - 1) for j in range(n)]


def foto_mat(arq):
    m = bpy.data.materials.new('foto'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; g = no(t, 'TexCoord'); mp = no(t, 'Mapping'); t.links.new(g.outputs['Object'], mp.inputs[0]); mp.inputs['Scale'].default_value = (.5 / A / .93, .5 / B / .93, 1); mp.inputs['Location'].default_value = (.5, .5, 0)
    i = no(t, 'TexImage', _image=bpy.data.images.load(arq), _extension='EXTEND', _interpolation='Cubic'); t.links.new(mp.outputs[0], i.inputs[0]); t.links.new(i.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .42; b.inputs['Specular IOR Level'].default_value = .4
    r = no(t, 'TexNoise', Scale=2.4, Detail=4.); t.links.new(g.outputs['Object'], r.inputs['Vector']); u = no(t, 'Bump', Strength=.35, Distance=.03); t.links.new(r.outputs['Fac'], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal']); return m


def medalhao(foto, abre=0.):
    e = bpy.data.objects.new('medalhao', None); bpy.context.scene.collection.objects.link(e); mo, mg = ouro(), ouro('lavrado')
    K = np.linspace(.002, .955, 170); dom = lambda k: .10 + .20 * np.sqrt(np.clip(1 - (k / 1.03) ** 2, 0, 1))
    # fundo: casca por fora (para baixo), parede, berço da foto
    fora = [(k, -dom(k)) for k in K] + [(.985, -.13), (1., -.105), (1.004, -.08), (1.0, -.012), (.992, 0.)]; dentro = [(.955, 0.), (.95, -.006), (.948, -.05), (.93, -.055), (.002, -.055)]
    v, f = oval(fora + dentro); obj('fundo', v, f, mo, e)
    v, f = oval([(k, -.047) for k in (.002, .5, .9, .925)]); obj('foto', v, f, foto_mat(foto), e)
    v, f = oval([(.945, -.05), (.94, -.020), (.925, -.008), (.905, -.006), (.888, -.014), (.884, -.030), (.886, -.05)]); obj('aro', v, f, mo, e)
    # vidro fino de mica por cima da foto
    vd = bpy.data.materials.new('mica'); vd.use_nodes = True; t = vd.node_tree; t.nodes.remove(t.nodes['Principled BSDF']); tr, gl, mx, fr = no(t, 'BsdfTransparent'), no(t, 'BsdfGlossy', Roughness=.05), no(t, 'MixShader'), no(t, 'Fresnel', IOR=1.35); t.links.new(fr.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(gl.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes['Material Output'].inputs['Surface'])
    v, f = oval([(k, -.030) for k in (.002, .5, .886)]); obj('mica', v, f, vd, e)
    # tampa, presa ao pino
    pino = Vector((-A - .045, 0, .0)); p = bpy.data.objects.new('pino', None); bpy.context.scene.collection.objects.link(p); p.parent = e; p.location = pino; p.rotation_euler = (0, -np.radians(abre), 0); desl = Matrix.Translation(-pino)
    v, f = oval([(k, dom(k)) for k in K] + [(.985, .13), (1., .105), (1.004, .08), (1.0, .012), (.992, .002)] + [(.955, .002), (.95, .01), (.945, .055)] + [(k, dom(k) - .045 if k < .9 else .06) for k in (.93, .85, .7, .5, .3, .002)], lavra=None)
    n = 360; r = (np.hypot(v[:, 0] / A, v[:, 1] / B)); nk = len(K); an = np.arctan2(v[:, 1] / B, v[:, 0] / A)
    for i in range(nk):
        v[i * n:(i + 1) * n, 2] += lavrado(float(K[i]), np.linspace(0, 2 * np.pi, n, endpoint=False))
    o = obj('tampa', v, f, mg, p); o.matrix_local = desl
    # dobradiça: cinco gomos alternados e o pino
    for i, y in enumerate(np.linspace(-.30, .30, 5)):
        dono = e if i % 2 == 0 else p; vv, ff = tubo([(0, y - .070, 0), (0, y - .066, 0), (0, y + .066, 0), (0, y + .070, 0)], .052, 20); o = obj('gomo', vv, ff, mo, dono); o.location = pino if dono == e else (0, 0, 0)
        c = [(0, y + s * .068, 0) for s in (-1, 1)]
        for s, cc in zip((-1, 1), c):
            a = np.linspace(0, 2 * np.pi, 20, endpoint=False); o = obj('tampinha', [cc] + [(.052 * np.cos(q), cc[1], .052 * np.sin(q)) for q in a], [(0, 1 + k, 1 + (k + 1) % 20) for k in range(20)], mo, dono); o.location = pino if dono == e else (0, 0, 0)
    # fecho à direita, argola em cima
    vv, ff = oval([(.002, .035), (.06, .033), (.085, .015), (.085, -.045), (.002, -.05)], 40); o = obj('fecho', vv, ff, mo, p); o.matrix_local = desl @ Matrix.Translation((A + .035, 0, .045))
    q = np.linspace(0, 2 * np.pi, 48, endpoint=False); vv, ff = tubo([(.115 * np.cos(x), B + .10 + .115 * np.sin(x), -.05) for x in q], .034, 12, True); obj('argola', vv, ff, mo, e)
    vv, ff = tubo([(.0 + .02 * np.sin(x), B + .33 + .17 * np.cos(x), -.05 + .125 * np.sin(x)) for x in q], .028, 12, True); obj('argola2', vv, ff, mo, e); return e


def corrente(pts, mat, pai=None, passo=.17, chao=None):
    """Elos torcidos ao longo de um caminho; cada um deitado para um lado."""
    p = np.array(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; u = np.arange(0, s[-1], passo); c = np.stack([np.interp(u, s, p[:, k]) for k in range(3)], 1); t = un(np.gradient(c, axis=0)); q = np.linspace(0, 2 * np.pi, 22, endpoint=False); base = np.stack([.135 * np.cos(q), .078 * np.sin(q), .018 * np.sin(2 * q)], 1); V, F, k = [], [], 0; rng = np.random.default_rng(4)
    for i, (a, b) in enumerate(zip(c, t)):
        x = b; y = un(np.cross([0, 0, 1.], x)); z = np.cross(x, y); g = np.radians(38 if i % 2 else -38) + rng.normal(0, .12); y2 = y * np.cos(g) + z * np.sin(g); z2 = -y * np.sin(g) + z * np.cos(g); v, f = tubo(a + base[:, [0]] * x + base[:, [1]] * y2 + base[:, [2]] * z2, .021, 8, True); V.append(v); F += [tuple(j + k for j in ff) for ff in f]; k += len(v)
    return obj('corrente', np.concatenate(V), F, mat, pai)
