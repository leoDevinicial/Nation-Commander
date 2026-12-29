"""Rostos da abertura: junta a malha, as expressões e a pele pintada e grava em public/rostos/.
Uso: ANNY=<anny/data> python scripts/rostos/exportar.py [vidal,moreno,lin] [px]
Só o cabelo e os pelos (segundos, sem Blender): ... exportar.py vidal,moreno,lin pelos"""
import gzip, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from malha import *
from pessoas import PESSOAS
import pele
import pelos

SAIDA = 'public/rostos'
V, VT, F = base()
corpo = [f for f in F['body'] if min(V[i][1] for i, _ in f) > 5.7]


def ilha(f):
    u, v = VT[f[0][1]]
    return 'rosto' if u > .64 and v > .1486 else 'boca' if u > .7 else 'orbita' if u < .2 else 'pescoco'


def uv(f):
    """Atlas próprio: o rosto ganha espaço (o couro cabeludo, que o cabelo cobre, cede) e o pescoço vai numa faixa."""
    k = ilha(f); o = []
    for _, t in f:
        u, v = VT[t]
        if k == 'rosto':
            s = np.clip((v - .4833) / .338, -1, 1)
            o.append(((u - .64) / .355 * .98 + .01, .43 + .425 * np.sign(s) * abs(s) ** .66))
        elif k == 'pescoco':
            o.append(((u - .256) / .249 * .85 + .01, .885 + (v - .883) / .091 * .105))
        else:
            o.append((.90, .95) if k == 'boca' else (.96, .95))
    return o


# ---- topologia: um vértice por (ponto, uv); os pontos seguem os do MakeHuman
extra = {'dentes': F['helper-upper-teeth'] + F['helper-lower-teeth'], 'lingua': F['helper-tongue']}
pts = sorted({i for f in corpo + extra['dentes'] + extra['lingua'] for i, _ in f}); de = {i: k for k, i in enumerate(pts)}
VU, quads, vu = {}, [], []
for f in corpo:
    q = []
    for (i, _), c in zip(f, uv(f)):
        key = (de[i], round(c[0], 5), round(c[1], 5)) if ilha(f) in ('rosto', 'pescoco') else (de[i], c[0], c[1])
        if key not in VU:
            VU[key] = len(vu); vu.append(key)
        q.append(VU[key])
    quads.append(q)
quads = np.array(quads); vu = np.array(vu)
N0 = V[pts]


def aplainar(X, quads_p, n=1):
    return X


def montar(P):
    X = V + macro(P['idade'], P['origem'], P['musculo'], P['peso'])
    for k, w in P['formas'].items():
        X = X + w * alvo(k)
    c = X[[i for g in ('helper-l-eye', 'helper-r-eye') for f in F[g] for i, _ in f]].mean(0)
    olho = [X[[i for f in F[g] for i, _ in f]] - c for g in ('helper-l-eye', 'helper-r-eye')]
    Y = X[pts] - c
    # ao falar aparece a ponta dos dentes de cima; a língua descansa atrás dos de baixo
    for g, d in (('helper-upper-teeth', [0, -.078, .02]), ('helper-lower-teeth', [0, -.055, -.015]), ('helper-tongue', [0, -.115, -.08])):
        Y[sorted({de[i] for f in F[g] for i, _ in f})] += d
    # o que a gola cobre entra para dentro dela
    y = Y[:, 1]; f = pele.ss(-1.12, -1.3, y); ez = -.72 - .12 * (y + 1.4); r = np.hypot(Y[:, 0], Y[:, 2] - ez); k = 1 - f * (1 - np.minimum(1, (.56 - .16 * pele.ss(-1.3, -1.55, y)) / np.maximum(r, 1e-6)))
    Y[:, 0] *= k; Y[:, 2] = ez + (Y[:, 2] - ez) * k
    return Y, olho


def raster(px):
    """Para cada texel: triângulo e pesos."""
    tri = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]); uvp = vu[:, 1:3].astype(float) * px
    dono = np.full((px, px), -1); peso = np.zeros((px, px, 3))
    for k, t in enumerate(tri):
        a, b, c = uvp[t]; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-6:
            continue
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 1).astype(int).clip(0, px - 1); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 1).astype(int).clip(0, px)
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        w1 = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / d; w2 = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2
        m = (w0 >= -.001) & (w1 >= -.001) & (w2 >= -.001); s = np.s_[y0:y1, x0:x1]
        dono[s][m] = k; peso[s][m] = np.stack([w0, w1, w2], -1)[m]
    return tri, dono, peso


def cheio(img, m):
    """Estende a tinta para fora das ilhas: a filtragem da placa não puxa preto."""
    i = distance_transform_edt(~m, return_distances=False, return_indices=True)
    return img[tuple(i)]


def texturas(nome, P, X, tri, dono, peso):
    px = len(dono); m = dono >= 0; T = tri[dono[m]]; W = peso[m]; p = vu[:, 0].astype(int)
    N = (N0[p[T]] * W[..., None]).sum(1)
    cor, h, asp = pele.pintar(N, P['pele'])
    dentro = vu[T[:, 0], 1] > .885; dentro &= vu[T[:, 0], 2] > .94
    H = np.zeros((px, px)); H[m] = h; H = cheio(H, m); H = gaussian_filter(H, .6 * px / 1024)
    # relevo em espaço de objeto: gradiente da altura levado da folha para a superfície de cada triângulo
    gv, gu = np.gradient(H); gu, gv = gu[m] * px, gv[m] * px
    A, B, C = (X[p[tri[:, i]]] for i in range(3)); Ua, Ub, Uc = (vu[tri[:, i], 1:3].astype(float) for i in range(3))
    e1, e2, n = B - A, C - A, np.cross(B - A, C - A); a2 = (n * n).sum(1, keepdims=True) + 1e-12
    # gradiente de cada coordenada da folha na superfície
    g1 = np.cross(e2, n) / a2; g2 = np.cross(n, e1) / a2
    du = g1 * (Ub - Ua)[:, :1] + g2 * (Uc - Ua)[:, :1]; dv = g1 * (Ub - Ua)[:, 1:] + g2 * (Uc - Ua)[:, 1:]
    k = dono[m]; g = -(du[k] * gu[:, None] + dv[k] * gv[:, None]) * P['pele'].get('relevo', .021)
    l = np.linalg.norm(g, axis=1, keepdims=True); g = g / np.maximum(1, l / .95)
    img = np.zeros((px, px, 3)); img[m] = cor ** (1 / 2.2); img = cheio(img, m)
    nor = np.full((px, px, 3), .5); nor[m] = .5 + .5 * g; nor = cheio(nor, m)
    # quadradinhos lisos: dentro da boca e a pele atrás do olho
    a, b = int(.88 * px), int(.93 * px); img[int(.93 * px):int(.97 * px), a:int(.92 * px)] = np.array([.30, .10, .09]); img[int(.93 * px):int(.97 * px), int(.94 * px):int(.98 * px)] = np.array(P['pele']['labio']) ** (1 / 2.2) * [1.05, .9, .85]
    nor[int(.93 * px):int(.97 * px), a:int(.98 * px)] = .5
    r = np.full((px, px), .6); r[m] = asp; r = cheio(r, m)
    Image.fromarray((img[::-1] * 255 + .5).astype('u1')).save(f'{SAIDA}/{nome}-cor.webp', quality=88, method=6)
    # a aspereza vai no canal azul do relevo? não: o relevo usa os três. Vai no alfa da cor seria caro; fica por região, na malha
    Image.fromarray((nor[::-1] * 255 + .5).astype('u1')).save(f'{SAIDA}/{nome}-relevo.webp', quality=86, method=6)
    return r


def i16(a, k):
    return np.round(a * k).clip(-32767, 32767).astype('<i2').tobytes()


def sombra(X, olho):
    """Luz do ambiente que chega a cada ponto: raios contra a própria cabeça (e um ombro largo embaixo)."""
    import bpy  # noqa: F401  (traz o mathutils)
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    qs = [[int(vu[i, 0]) for i in q] for q in quads]; Y = X.copy()
    n = np.zeros_like(X)
    for a, b, c, d in np.array(qs):
        t = np.cross(X[c] - X[a], X[d] - X[b]); n[[a, b, c, d]] += t
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    chao = [[-6, -2.4, -4], [6, -2.4, -4], [6, -2.4, 4], [-6, -2.4, 4]]; k = len(Y)
    bolas = []; bq = []
    for s in (0, 1):
        c = olho[s].mean(0); r = np.linalg.norm(olho[s] - c, axis=1).mean(); g = [[c[0] + r * np.sin(a) * np.cos(b), c[1] + r * np.cos(a), c[2] + r * np.sin(a) * np.sin(b)] for a in np.linspace(.05, 3.09, 9) for b in np.linspace(0, 2 * np.pi, 13)[:-1]]
        o = k + 4 + len(bolas); bolas += g; bq += [[o + i * 12 + j, o + i * 12 + (j + 1) % 12, o + (i + 1) * 12 + (j + 1) % 12, o + (i + 1) * 12 + j] for i in range(8) for j in range(12)]
    arv = BVHTree.FromPolygons([Vector(p) for p in np.concatenate([Y, chao, bolas])], qs + [[k, k + 1, k + 2, k + 3]] + bq)
    rng = np.random.default_rng(3); D = rng.normal(size=(72, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); o = np.ones(len(X))
    for i in range(len(X)):
        if not n[i].any():
            continue
        w = D @ n[i]; dd = np.where(w[:, None] < 0, D - 2 * w[:, None] * n[i], D); w = np.abs(w); p = Vector(X[i] + n[i] * .006); s = 0
        for d, q in zip(dd, w):
            hit = arv.ray_cast(p, Vector(d), 2.5)
            s += q * (1 if hit[0] is None else min(1, hit[3] / 1.1) ** .8)
        o[i] = s / w.sum()
    return (np.clip(o, 0, 1) * 255).astype('u1').tobytes() + b'\0' * (len(X) % 2)


def cabeca():
    """O que é comum a todos: faces, folha e expressões (só os pontos que mexem)."""
    b = []; nomes = []
    for n in UNIDADES:
        d = alvo(n)[pts]; m = np.where(np.abs(d).max(1) > .0012)[0]; k = np.abs(d).max() / 127
        nomes.append([n, len(m), float(k)]); b.append(m.astype('<u2').tobytes() + np.round(d[m] / k).astype('i1').tobytes() + b'\0' * (len(m) % 2))
    dentes = np.array([[de[i] for i, _ in f] for f in extra['dentes']]); lingua = np.array([[de[i] for i, _ in f] for f in extra['lingua']])
    ns = N0; reg = np.stack([ss(7.42, 7.55, ns[:, 1]) * ss(.5, .9, ns[:, 2]), np.exp(-(ns[:, 0] / .13) ** 2 - ((ns[:, 1] - 7.42) / .12) ** 2) * (ns[:, 2] > 1), np.zeros(len(ns)), np.zeros(len(ns))], 1)
    cab = dict(pontos=len(pts), vertices=len(vu), quads=len(quads), dentes=len(dentes), lingua=len(lingua), formas=nomes)
    corpo_b = quads.astype('<u2').tobytes() + vu[:, 0].astype('<u2').tobytes() + (vu[:, 1:3].astype(float) * 65535).round().astype('<u2').tobytes() + dentes.astype('<u2').tobytes() + lingua.astype('<u2').tobytes() + b''.join(b)
    grava('cabeca', cab, corpo_b)


ss = pele.ss


def grava(nome, cab, corpo_b):
    j = json.dumps(cab, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(f'{SAIDA}/{nome}.bin', 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + corpo_b, 9, mtime=0))


def ja_feita(nome, n):
    """A sombra que já está gravada: penteado novo não muda a cabeça."""
    b = gzip.open(f'{SAIDA}/{nome}.bin').read(); k = 4 + struct.unpack('<I', b[:4])[0]
    return b[k + n * 6:k + n * 7 + n % 2]


def main():
    os.makedirs(SAIDA, exist_ok=True); quem = (sys.argv[1] if len(sys.argv) > 1 else ','.join(PESSOAS)).split(','); so = sys.argv[2:] == ['pelos']; px = int(sys.argv[2]) if len(sys.argv) > 2 and not so else 1024
    if not so:
        tri, dono, peso = raster(px); cabeca()
    for n in quem:
        P = PESSOAS[n]; X, olho = montar(P)
        if not so:
            texturas(n, P, X, tri, dono, peso)
        # olho: esfera que melhor cabe nos pontos
        es = []
        for O in olho:
            A = np.c_[2 * O, np.ones(len(O))]; s = np.linalg.lstsq(A, (O**2).sum(1), rcond=None)[0]; es.append([*s[:3], float(np.sqrt(s[3] + (s[:3] ** 2).sum()))])
        qp = np.array([[vu[i, 0] for i in q] for q in quads], int); tp = np.concatenate([qp[:, [0, 1, 2]], qp[:, [0, 2, 3]]])
        fora = np.array([ilha(f) in ('rosto', 'pescoco') for f in corpo]); L = pelos.pentear(n, P['pele'], X, N0, tp[np.concatenate([fora, fora])], es)
        lots = [dict(name=l['nome'], strands=len(l['S']), points=l['S'].shape[1], width=l['larg'], moves=l['move']) for l in L]
        raiz = np.concatenate([l['R'] for l in L]).astype('<u2').tobytes(); des = b''.join(i16(l['S'] - X[l['R']][:, None], 8192) for l in L); tom = np.concatenate([(l['tom'] * 255).clip(0, 255) for l in L]).astype('u1').tobytes()
        grava(n, dict(olhos=es, iris=P['olhos'], pelos=lots, fios=P['fios']), i16(X, 8192) + (ja_feita(n, len(X)) if so else sombra(X, olho)) + raiz + des + tom)
        print(n, X.min(0).round(2), X.max(0).round(2), np.round(es, 3).tolist(), os.path.getsize(f'{SAIDA}/{n}-cor.webp') // 1024, os.path.getsize(f'{SAIDA}/{n}-relevo.webp') // 1024, 'KB')


if __name__ == '__main__':
    main()
