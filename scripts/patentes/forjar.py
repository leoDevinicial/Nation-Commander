"""As 13 patentes (26 com os graus), forjadas com os modelos do jogo.
Uso: PECAS=<pasta do exportar.ts> TERRA=<pasta dos continentes> python forjar.py <saida> <id,id..|todas> [px] [amostras]"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Matrix, Vector
import kit
from kit import *

FRENTE = R(-90, 'Y')  # modelo do jogo (frente = +x) olhando para a câmera


def terra(res):
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    P = json.load(open(os.path.join(os.environ['TERRA'], f'terra{res}.json')))
    # fora o polígono que cruza a linha da data (Fiji): aberto no plano, ele vira um risco em volta do mundo
    P = [p for p in P if not (max(x for x, _ in p[0]) - min(x for x, _ in p[0]) > 300 and max(y for _, y in p[0]) - min(y for _, y in p[0]) < 8)]
    return unary_union([Polygon(p[0], p[1:]).buffer(0) for p in P])


# ------------------------------------------------------------------ 1
def sentinela(g):
    P = chanfrada(1.86, 2.56, .34, .02)
    c = loft(P, [(0, -.06), (0, .13), (.05, .19), (.15, .19), (.19, .10)], 'ferro')
    # aurora: raios baixos que saem de trás da torre
    for i in range(9):
        a = math.radians(-68 + 17 * i)
        blade(min(1.5 if i % 2 == 0 else 1.2, .70 / max(.01, abs(math.sin(a)))), .045, .035, 'ferroesc', tip=.3, x=0, y=-.52, rot=-a, z=.10)
    for k, (y, h, z, m) in enumerate([(-.52, .16, .17, 'ferroesc'), (-.72, .13, .23, 'ferro'), (-.92, .10, .29, 'ferroesc')]):
        rnd = random.Random(k + 4)
        xs = [-.74, -.5, -.27, -.05, .2, .46, .74]
        top = [(x, y + h * (rnd.random() - .35)) for x in xs]
        low = [(.74, -.93), (.60, -1.07), (-.60, -1.07), (-.74, -.93)]
        loft(top + low if False else low[::-1][:1] + low[::-1][1:] + top[::-1], [(0, .08), (0, z), (.03, z + .045)], m)
    TO = T(0, -.80, .42) @ R(8, 'X') @ R(33, 'Y') @ E(.455, .455, .33)
    peca('torre', 'acoesc', TO, .35)
    peca('torrejanela', 'luz1.5' if g == 2 else 'negro', TO @ T(0, 3.5, 0) @ E(1.012) @ T(0, -3.5, 0), 0)  # no grau II, a luz acende
    for x in (-.70, .70):
        for y in (-.62, 1.08):
            rivet(x * 1.0, y * .98 - .0, .19, .042, 'aco') if abs(y) > .9 else None
    furo([c], .53, .30, .10, .10, 'aco')
    if g == 2:
        kit.luz('lampada', (.05, .86, 1.15), (0, .3, .3), 5, .3, cor=(1, .42, .10))


# ------------------------------------------------------------------ 2
def viga(L, w, h, mat, M):
    def f():
        box(L, w, .05, mat, (0, 0, h / 2), b=.012)
        box(L, w, .05, mat, (0, 0, -h / 2), b=.012)
        box(L, .055, h, mat, (0, 0, 0), b=.004)
    junto(novos(f), M)


def guardiao(g):
    P = escudo(1.08, 1.14, -1.36)
    c = loft(P, [(0, -.08), (0, .12), (.06, .20), (.16, .20), (.21, .09)], 'aco')
    loft(offset(P, .27), [(0, .05), (0, .115), (.03, .135)], 'acoesc')
    # martelado: facetas largas no campo
    for x, y in [(-.8, .92), (.8, .92), (-.93, .15), (.93, .15), (-.62, -.72), (.62, -.72)]:
        rivet(x * .985, y, .19, .05, 'aco')
    furo([], .60, -.06, .15, .10, 'aco')
    loft(circle(.085, 11, 0, .60, -.06), [(0, .13), (0, .152)], 'negro')
    # obstáculo antitanque: três vigas em ângulo reto, vistas pela diagonal
    olho = Matrix(((1 / math.sqrt(2), -1 / math.sqrt(2), 0, 0), (-1 / math.sqrt(6), -1 / math.sqrt(6), 2 / math.sqrt(6), 0), (1 / math.sqrt(3), 1 / math.sqrt(3), 1 / math.sqrt(3), 0), (0, 0, 0, 1)))
    C = T(0, -.06, .62) @ E(1, 1, .5) @ olho
    for M in (R(0, 'Z'), R(90, 'Z'), R(-90, 'Y')):
        viga(2.92, .27, .25, 'ferro', C @ M @ R(45 if False else 0, 'X'))
        for s in (-1, 1):
            junto(novos(lambda: [bolt(s * (1.32 - k * .16), (k % 2 - .5) * .12, .15, .032, 'aco') for k in range(3)]), C @ M)
    if g == 2:
        loft(circle(.34, 6, math.pi / 6, 0, -.06), [(0, .72), (0, .93), (.03, .97), (.09, .97), (.11, .95)], 'latao')
        for i in range(6):
            a = TAU * i / 6 + math.pi / 6
            bolt(.225 * math.cos(a), -.06 + .225 * math.sin(a), .95, .036, 'aco')


# ------------------------------------------------------------------ 3
def veterano(g):
    n = 26
    r = 1.20
    for i in range(n):
        a = TAU * (i + .5) / n
        M = T(0, -.02) @ Matrix.Rotation(a, 4, 'Z') @ T(r, 0, .10)
        novo = g == 2 and i == 3
        m = 'latao' if novo else ('acoesc' if i % 2 else 'acoesc')

        def elo():
            box(.115, .262, .36, m, (0, 0, 0), b=.016)
            box(.075, .06, .30, m, (.085, 0, 0), b=.012)          # garra de fora
            box(.10, .075, .10, m, (-.085, 0, .02), b=.02)         # dente de guia
            for z in (-.10, .10):
                box(.05, .33, .05, 'aco' if not novo else 'latao', (0, 0, z), b=.01)  # pino
            rivet(0, .075, .18, .026, 'aco'); rivet(0, -.075, .18, .026, 'aco')
        junto(novos(elo), M)
    D = circle(1.02, 40, 0, 0, -.02)
    c = loft(D, [(0, -.10), (0, .04), (.05, .10), (.11, .10), (.15, .04)], 'aco')
    cortes = []
    for k, (x, y) in enumerate([(-.56, .52), (-.22, .64), (.12, .76)]):
        L, w = [.62, .74, .60][k], .052
        a = math.radians(-32)
        q = [(0, -L), (w, -.1), (w * .7, L * .6), (0, L), (-w * .8, .2), (-w * .6, -L * .5)]
        cortes.append([(x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a)) for px, py in q])
    for q in cortes:
        cut([c], prisma(q, -.03, .4))
        loft(q, [(-.028, .036), (-.004, .075), (.004, .03)], 'aco', cap=False)
    peca('pershing', 'aco', T(.08, -.78, .10) @ R(12, 'X') @ R(-24, 'Y') @ FRENTE @ E(.80), .5)
    P = [(-.92, -.70), (.92, -.70), (.66, -.98), (-.66, -.98)]
    loft(P, [(0, -.02), (0, .42), (.03, .47)], 'acoesc')


# ------------------------------------------------------------------ 4
def ameias(w0, w1, y0, y1, n, h):
    """Muro em talude com ameias em cima."""
    top = []
    k = 2 * n - 1
    for i in range(k):
        a, b = w1 - 2 * w1 * i / k, w1 - 2 * w1 * (i + 1) / k
        yy = y1 if i % 2 == 0 else y1 - h
        top += [(a, yy), (b, yy)]
    return [(-w0, y0), (w0, y0)] + top


def baluarte(g):
    # a serra atrás
    for x, w, h, z, nv, sd in [(-.60, 1.10, 1.12, -.12, .24, 3), (.64, 1.00, .98, -.12, .20, 5), (.06, 1.55, 1.52, -.05, .27, 8)]:
        montanha(x, -.10, w, h, z, 'acoesc', nv, sd)
    A = ameias(1.36, 1.14, -1.34, .28, 4, .20)
    a1 = loft(A, [(0, -.10), (0, .20), (.04, .26)], 'acoesc')
    B = ameias(1.22, 1.00, -1.34, -.02, 3, .16)
    a2 = loft(B, [(0, .1), (0, .38), (.04, .44)], 'aco')
    C = [(-1.10, -1.34), (1.10, -1.34), (.94, -.42), (.52, -.26), (-.52, -.26), (-.94, -.42)]
    a3 = loft(C, [(0, .3), (0, .54), (.05, .61), (.13, .61), (.16, .57)], 'aco')
    # embrasura e o canhão de costa
    O = circle(.40, 8, math.pi / 8, 0, -.42)
    cut([a1, a2, a3], prisma(O, -.05, 1))
    loft(circle(.50, 8, math.pi / 8, 0, -.42), [(0, .5), (0, .66), (.03, .70), (.075, .70), (.10, .5)], 'latesc', cap=False)
    loft(circle(.47, 8, math.pi / 8, 0, -.42), [(0, -.05), (0, .06)], 'negro')
    peca('costacano', 'prata', T(-.10, -.50, .10) @ R(20, 'Z') @ R(-42, 'Y') @ E(.60), .4)
    for s in (-1, 1):  # emendas das chapas
        cut([a3], prisma([(s * .60 - .012, -1.4), (s * .60 + .012, -1.4), (s * .60 + .012, -.2), (s * .60 - .012, -.2)], .55, 1))
    cut([a3], prisma([(-1.2, -.985), (1.2, -.985), (1.2, -.961), (-1.2, -.961)], .55, 1))
    for x in (-.80, -.68, -.50, -.25, 0, .25, .50, .68, .80):
        for y in (-1.20, -1.06):
            rivet(x, y, .585, .032, 'aco')
    for x in (-.78, .78):
        rivet(x, -.52, .59, .05, 'aco')
    for x in (-.92, .92):
        rivet(x * 1.02, -.22, .42, .045, 'aco')
    if g >= 2:
        r = [(.46, -.12), (.60, -.40), (.52, -.56), (.70, -.80), (.60, -.98), (.76, -1.40)]
        w = [.012, .045, .055, .06, .05, .035]
        q = [(x - k, y) for (x, y), k in zip(r, w)] + [(x + k, y + .02) for (x, y), k in list(zip(r, w))[::-1]]
        cut([a2, a3], prisma(q, .2, 1))
        loft(q, [(0, .2), (0, .24)], 'negro')
    if g == 3:
        for (x, y, a) in [(.60, -.64, 14), (.67, -1.02, -10)]:
            def f():
                loft([(-.25, -.10), (.25, -.10), (.25, .10), (-.25, .10)], [(0, 0), (0, .05), (.02, .07)], 'latao')
                for s in (-.18, .18):
                    bolt(s, 0, .06, .04, 'aco')
            junto(novos(f), T(x, y, .60) @ R(a, 'Z'))


# ------------------------------------------------------------------ 5
def capitao(g):
    P = [(0, -1.36), (.62, -.92), (1.02, -.30), (1.10, .55), (.86, .98), (.30, .84), (-.30, .84), (-.86, .98), (-1.10, .55), (-1.02, -.30), (-.62, -.92)]
    c = loft(P, [(0, -.10), (0, .08), (.06, .16), (.15, .16)], 'acoesc', cap=False)
    loft(offset(P, .145), [(0, -.05), (0, .05)], 'negro')
    blade(2.42, .20, .20, 'aco', tip=.55, x=0, y=-1.0, z=.05)
    for s in (-1, 1):
        blade(1.9, .11, .11, 'acoesc', tip=.4, x=s * .16, y=-.95, rot=-s * .36, z=.06)
    # chão rasgado por onde o tanque sobe
    ch = [(-1.22, -.84), (1.10, -.16), (1.24, -.30), (1.06, -.50), (.74, -.50), (.44, -.68), (.10, -.66), (-.24, -.84), (-.62, -.82), (-1.0, -1.0)]
    loft(ch, [(0, .10), (0, .34), (.07, .44)], 'ferroesc')
    peca('ft17', 'aco', T(-.04, -.58, .60) @ R(17, 'Z') @ R(10, 'X') @ R(-27, 'Y') @ E(.80), .30)
    for i in range(1 + g):  # divisas na ponta do escudo
        y = -1.24 + i * .135
        w = .30 + i * .15
        q = [(0, y - .045), (w, y + w * .62 - .045), (w, y + w * .62 + .035), (0, y + .035), (-w, y + w * .62 + .035), (-w, y + w * .62 - .045)]
        loft(q, [(0, .05), (0, .46), (.02, .50)], 'latao')


# ------------------------------------------------------------------ 6
def armisticio(g):
    y0 = -.25
    ring(.90, 1.16, -.05, .16, 'bronze', 72, .05, y=y0)
    loft(circle(.92, 72, 0, 0, y0), [(0, -.06), (0, .02)], 'bronzeesc')
    ring(.80, .84, 0, .06, 'bronze', 72, .01, y=y0)
    for i in range(1, 12):  # as onze marcas; o 12 fica atrás do zepelim
        a = math.pi / 2 - TAU * i / 12
        acesa = i == 11 and g == 2
        o = loft([(-.04, -.085), (.04, -.085), (.055, .085), (-.055, .085)], [(0, .10), (0, .20), (.022, .24)], 'brasa1.6' if acesa else 'latao')
        o.matrix_world = T(1.03 * math.cos(a), y0 + 1.03 * math.sin(a), 0) @ Matrix.Rotation(a - math.pi / 2, 4, 'Z') @ E(1.25 if acesa else 1)
        if acesa:
            kit.luz('onze', (1.0 * math.cos(a), y0 + 1.0 * math.sin(a), .7), (.9 * math.cos(a), y0 + .9 * math.sin(a), 0), 2.5, .15, cor=(1, .35, .06))
    # as armas baixadas
    for s in (-1, 1):
        peca('vickersarma', 'acoesc', T(s * .16, .16, .24) @ R(-90 + s * 38, 'Z') @ R(s * 90 - 90 + 20 * s, 'X') @ E(2.25), .25)
    # a lâmina para baixo
    blade(1.78, .135, .13, 'prata', tip=.5, x=0, y=.34, rot=math.pi, z=.34)
    box(.62, .10, .16, 'bronze', (0, .36, .40), b=.03)
    box(.12, .34, .13, 'bronzeesc', (0, .56, .40), b=.03)
    for x in (-.30, .30):
        rivet(x, .36, .46, .055, 'latao')
    peca('zepelim', 'prataesc', T(0, 1.13, .52) @ R(2, 'Z') @ R(-20, 'Y') @ R(10, 'X') @ E(.305), .5)


# ------------------------------------------------------------------ 7
RAIO = [(.10, 1.6), (-.02, .98), (.14, .66), (-.10, .30), (.09, .02), (-.12, -.34), (.06, -.66), (-.05, -1.0), (.03, -1.7)]


def europa():
    from shapely.geometry import box as sbox
    t = terra('50m').intersection(sbox(-11, 34.5, 52, 64))
    from shapely.affinity import affine_transform
    k = .0415
    t = affine_transform(t, [k, 0, 0, k * 1.62, -11.0 * k, -48.2 * k * 1.62]).simplify(.007)
    return [p for p in (t.geoms if hasattr(t, 'geoms') else [t]) if p.area > .0025]


def versalhes(g):
    from shapely.geometry import Polygon
    E0 = Polygon(escudo(1.12, 1.14, -1.36))
    gap = .035
    mapa = europa()
    for s, m, m2 in ((-1, 'bronze', 'bronzeesc'), (1, 'prata', 'prataesc')):
        lado = [(x + s * gap, y) for x, y in RAIO] + [(s * 3, -1.7), (s * 3, 1.6)]
        H = E0.intersection(Polygon(lado).buffer(0))
        H = max(H.geoms, key=lambda q: q.area) if hasattr(H, 'geoms') else H
        campo = H.intersection(Polygon(offset(escudo(1.12, 1.14, -1.36), .20))).buffer(-.001)

        def f():
            q = list(H.exterior.coords)[:-1]
            b = loft(q, [(0, -.08), (0, .17), (.022, .195)], m)
            c = max(campo.geoms, key=lambda q: q.area) if hasattr(campo, 'geoms') else campo
            cp = c.buffer(-.02, join_style=2)
            cp = max(cp.geoms, key=lambda q: q.area) if hasattr(cp, 'geoms') else cp
            cut([b], prisma(list(cp.simplify(.004).exterior.coords)[:-1], .10, .5, m2))
            for p in mapa:
                r = p.intersection(cp.buffer(-.02))
                for w in (r.geoms if hasattr(r, 'geoms') else [r]):
                    if w.geom_type == 'Polygon' and w.area > .002:
                        w = w.simplify(.006)
                        o = loft(list(w.exterior.coords)[:-1], [(0, .06), (0, .165)], m)
        junto(novos(f), T(s * .035, -s * .02, 0) @ R(-s * 1.6, 'Z'))
    # grampos de aço de canhão
    for i, (x, y, a) in enumerate([(.06, .78, 8), (-.03, .30, -8), (0, -1.02, 6)][: 2 + 1]):
        if i == 1 and g == 1:
            continue
        mm = 'latao' if (i == 1) else 'acoesc'

        def grampo():
            loft([(-.30, -.062), (.30, -.062), (.30, .062), (-.30, .062)], [(0, .16), (0, .26), (.028, .29)], mm)
            for sx in (-.23, .23):
                bolt(sx, 0, .28, .04, 'aco')
        junto(novos(grampo), T(x, y) @ R(a, 'Z'))
    # o obuseiro de cerco de 1914, de boca erguida
    peca('cerco', 'acoesc', T(-.12, -1.02, .55) @ R(8, 'X') @ R(-34, 'Y') @ E(.60), .5)


# ------------------------------------------------------------------ 8
def marechal(g):
    n = 8
    for i in range(16):
        a = TAU * i / 16
        L = 1.42 if i % 4 == 0 else 1.28 if i % 2 == 0 else 1.08
        blade(L, .20, .10, 'prataesc' if i % 2 == 0 else 'acoesc', tip=.95, x=0, y=-.10, rot=a, z=-.06)
    # os bastões: dois canos de M777 cruzados
    for s in (-1, 1):
        peca('m777reto', 'prata' if False else 'aco', T(-s * 1.10, -1.16, .20) @ Matrix.Rotation(math.radians(90 - s * 43), 4, 'Z') @ E(1.32) @ T(-.0, -.62, 0) @ T(0, 0, 0), .4) if False else peca('m777cano', 'aco', T(-s * 1.14, -1.10, .22) @ R(90 - s * 45, 'Z') @ E(1.24, 1.7, 1.7), .4)
        if g == 2:
            for d in (.55, 2.35):
                a = math.radians(90 - s * 45)
                cyl(.135, .135, .12, 'ouro', T(-s * 1.14 + math.cos(a) * d, -1.10 + math.sin(a) * d, .22) @ R(90 - s * 45, 'Z'), 12)
    ring(.70, .84, -.02, .16, 'prata', 56, .04, y=-.10)
    loft(circle(.72, 56, 0, 0, -.10), [(0, -.05), (0, .05)], 'negro')
    # a proa do encouraçado
    peca('rei', 'prataesc', T(0, -.72, .10) @ R(9, 'X') @ FRENTE @ E(.21, .84, .84), .5)
    for k, (y, z, w) in enumerate([(-.80, .62, .70), (-.94, .74, .88)]):  # o mar cortado
        q = []
        m = 7
        for i in range(m):
            x = -w + 2 * w * i / (m - 1)
            q.append((x, y + (.10 if i % 2 else -.03) + .05 * (1 - abs(x) / w)))
        loft([(w * .8, y - .22), (-w * .8, y - .22)][::-1] + q[::-1], [(0, .1), (0, z - .12), (.05, z)], 'aco' if k == 0 else 'acoesc')
    peca('b17', 'prata', T(0, .80, .36) @ R(34, 'X') @ FRENTE @ E(.86), .45)


# ------------------------------------------------------------------ 9
def uzaq(g):
    P = [(-.66, -1.36), (.66, -1.36), (1.16, -.70), (1.16, .42), (.62, 1.10), (0, 1.34), (-.62, 1.10), (-1.16, .42), (-1.16, -.70)]
    loft(P, [(0, -.10), (0, .12), (.06, .20), (.14, .20), (.19, .04)], 'latao')
    c0 = loft(offset(P, .185), [(0, -.02), (0, .04)], 'latesc')
    loft(circle(.27, 24, 0, .02, .70), [(0, 0), (0, .08), (.03, .11), (.07, .11), (.09, .09)], 'ouro')
    if g == 2:  # o sol acende: um aro em brasa em volta do disco
        ring(.262, .318, .02, .085, 'brasa1.5', 48, .012, x=.02, y=.70)
        kit.luz('sol', (.02, .55, 1.0), (.02, .3, 0), 7, .5, cor=(1, .42, .10))
    for i in range(24):
        a = TAU * i / 24
        blade(.16 if i % 2 else .24, .022, .02, 'latao', tip=.1, x=.02 + .32 * math.cos(a), y=.70 + .32 * math.sin(a), rot=a - math.pi / 2, z=.045)
    # montanhas dos dois lados e o passo no meio
    for q, z, m in [
        ([(-.97, -.3), (-.05, -.3), (-.14, .02), (-.30, .22), (-.40, .52), (-.54, .74), (-.68, .50), (-.80, .56), (-.97, .30)], .16, 'latesc'),
        ([(.12, -.3), (.97, -.3), (.97, .42), (.84, .64), (.70, .46), (.55, .58), (.38, .22), (.24, .10)], .16, 'latesc'),
        ([(-.97, -.5), (-.2, -.5), (-.34, -.12), (-.56, .10), (-.72, .28), (-.97, -.02)], .26, 'latao'),
        ([(.3, -.5), (.97, -.5), (.97, .08), (.80, .24), (.62, .02), (.46, -.12)], .26, 'latao')]:
        loft(q, [(0, 0), (0, z - .08), (.075, z)], m)
    # dunas: cristas compridas, cada uma na frente da outra
    for (y, z, s, m) in [(-.30, .22, 1, 'latao'), (-.50, .30, -1, 'latesc'), (-.78, .38, 1, 'latao')]:
        def meia(yy):
            return .965 if yy > -.62 else .965 - (-.62 - yy) * .74
        ys = [y + .07 * s * math.sin(math.pi * i / 12 * 1.6 + .6) for i in range(13)]
        t = [(meia(yy) * math.cos(math.pi * i / 12), yy) for i, yy in enumerate(ys)]
        d = ([(-.965, -.62)] if y > -.6 else []) + [(-.56, -1.165), (.56, -1.165)] + ([(.965, -.62)] if y > -.6 else [])
        loft(d + t, [(0, 0), (0, z - .07), (.055, z)], m)
    # a estrada em S, da frente até o passo
    cen = []
    for i in range(41):
        k = i / 40
        cen.append((.02 + (.34 * (1 - k) ** 1.1 + .03) * math.sin(k * 9.2 + .4) , -1.14 + 1.36 * (1 - (1 - k) ** 1.75), .20 * (1 - k) ** 1.5 + .022))
    q = [(x - w, y) for x, y, w in cen] + [(x + w, y) for x, y, w in cen[::-1]]
    q2 = [(x - w * 1.22 - .006, y) for x, y, w in cen] + [(x + w * 1.22 + .006, y) for x, y, w in cen[::-1]]
    loft(q2, [(0, .1), (0, .415)], 'ouro')
    loft(q, [(0, .1), (0, .43)], 'negro')
    for i in range(3, 38, 4):
        (x, y, w), (x2, y2, _) = cen[i], cen[i + 2]
        loft([(x - w * .10, y), (x + w * .10, y), (x2 + w * .08, y2), (x2 - w * .08, y2)], [(0, .42), (0, .437)], 'ouro')
    peca('comboio', 'aco', T(.52, -1.00, .74) @ R(13, 'X') @ R(-24, 'Y') @ E(.50), .55)
    if g == 2:
        for x in (-.86, .86):
            rivet(x, .64 if False else -.98 if abs(x) < .8 else .52, .2, .05, 'ouro')


# ------------------------------------------------------------------ 10
def graomestre(g):
    y0 = -.06
    ring(.86, 1.10, -.06, .16, 'negro', 72, .045, y=y0)
    ring(1.09, 1.15, -.04, .20, 'latao', 72, .018, y=y0)
    ring(.82, .87, -.04, .20, 'latao', 72, .015, y=y0)
    loft(circle(.84, 72, 0, 0, y0), [(0, -.06), (0, .03)], 'latesc')
    for i in range(72):
        if i % 18 == 0:
            continue
        a = TAU * i / 72
        L = .085 if i % 6 == 0 else .045
        o = box(L, .016, .03, 'latao', b=.003)
        o.matrix_world = T(0, y0) @ Matrix.Rotation(a, 4, 'Z') @ T(1.045 - L / 2, 0, .165)
    # dunas gravadas no fundo
    for i, r in enumerate([.74, .62, .50]):
        ring(r - .02, r, .02, .055, 'latao', 40, .008, y=y0)
    for i in range(4):  # as lanças
        a = TAU * i / 4
        ouro = 'ouro' if g == 2 else 'aco'
        blade(.98 if i else 1.12, .16, .15, ouro, tip=.74, x=0, y=y0, rot=a, z=.20)
        for p in (.0,):
            M = T(0, y0) @ Matrix.Rotation(a, 4, 'Z')
            o = blade(.56 if i else .60, .15, .13, 'aco', tip=.40, tail=.12) if g == 1 else blade(.56 if i else .60, .15, .13, 'ouro', tip=.40, tail=.12); o.matrix_world = M @ T(0, .92, .19)
        b = a + TAU / 8
        blade(.78, .085, .08, 'negro', tip=.6, x=0, y=y0, rot=b, z=.14)
    # o D-30 visto de cima: o cano é a agulha
    ring(.30, .40, .2, .36, 'negro', 32, .02, y=y0)
    peca('d30', 'acoesc', T(0, y0, .34) @ R(90, 'Z') @ R(90, 'X') @ E(.70), .55)


# ------------------------------------------------------------------ 11
def espada(m, cabo, M):
    def f():
        blade(2.0, .092, .085, m, tip=.40, x=0, y=0, rot=math.pi)
        box(.030, 1.15, .02, 'negro', (0, -.66, .082), b=.006)
        q = [(-.36, .03), (-.30, -.05), (0, -.03), (.30, -.05), (.36, .03), (.30, .10), (0, .08), (-.30, .10)]
        loft(q, [(0, -.06), (0, .09), (.025, .13)], cabo)
        for i in range(5):
            box(.105, .062, .13, 'negro', (0, .125 + i * .07, .03), b=.018)
        loft(circle(.105, 8, math.pi / 8, 0, .53), [(0, -.05), (0, .07), (.03, .12), (.06, .12)], cabo)
    junto(novos(f), M)


def vestfalia(g):
    # a placa entre as espadas
    P = [(0, 1.18), (.38, .98), (.74, .92), (.74, -.24), (.54, -.62), (0, -.94), (-.54, -.62), (-.74, -.24), (-.74, .92), (-.38, .98)]
    c = loft(P, [(0, -.10), (0, .10), (.05, .17), (.12, .17), (.16, .08)], 'prata')
    F = offset(P, .20)
    for s, m in ((-1, 'acoesc'), (1, 'prataesc')):  # duas nações, uma linha entre elas
        q = [(x, y) for x, y in F if x * s > .001]
        q = sorted(q, key=lambda p: -p[1] * 1000 + abs(p[0]))
        q = [(s * .022, max(y for _, y in F))] + sorted([p for p in q], key=lambda p: (-round(p[1], 3), abs(p[0]))) + [(s * .022, min(y for _, y in F) + .02)]
        loft(q, [(0, .05), (0, .115), (.018, .135)], m)
    from shapely.geometry import Polygon
    campo = Polygon(F)
    for i in range(24):
        a, da = TAU * (i + .5) / 24, TAU / 24 * .27
        lado = -1 if math.cos(a) < 0 else 1
        w = Polygon([(.17 * math.cos(a), .46 + .17 * math.sin(a)), (3 * math.cos(a - da), .46 + 3 * math.sin(a - da)), (3 * math.cos(a + da), .46 + 3 * math.sin(a + da))])
        w = w.intersection(Polygon([(lado * .035, 3), (lado * 3, 3), (lado * 3, -3), (lado * .035, -3)])).intersection(campo.buffer(-.045, join_style=2))
        for q in (w.geoms if hasattr(w, 'geoms') else [w]):
            if q.geom_type == 'Polygon' and q.area > .002:
                loft(list(q.exterior.coords)[:-1], [(0, .10), (0, .152), (.008, .165)], 'aco' if lado < 0 else 'prata')
    box(.034, 1.46, .05, 'latao', (0, -.0, .13), b=.010)
    ring(.155, .20, .10, .21, 'latao', 24, .012, y=.46)
    loft(circle(.16, 24, 0, 0, .46), [(0, .1), (0, .165)], 'prataesc')
    furo([], 0, .46, .175, .088, 'prata')
    loft(circle(.076, 11, 0, 0, .46), [(0, .10), (0, .180)], 'negro')
    # rio e margens
    loft([(-1.16, -.98), (1.16, -.98), (.92, -1.30), (-.92, -1.30)], [(0, -.05), (0, .20), (.05, .26)], 'prataesc')
    for k in range(3):
        y = -1.06 - k * .075
        w = 1.0 - k * .1
        q = [(-w, y)]
        m = 12
        up = [(-w + 2 * w * i / m, y + (.022 if i % 2 else -.012)) for i in range(m + 1)]
        loft(up + [(x, yy - .025) for x, yy in up[::-1]], [(0, .2), (0, .285)], 'prata')
    # as duas metades da ponte
    def arco(x):
        return -.56 - .30 * (abs(x) / 1.06) ** 2
    for s in (-1, 1):
        fim = .0 if g == 2 else .085
        xs = [fim + (1.10 - fim) * i / 10 for i in range(11)]
        top = [(s * x, arco(x)) for x in xs]
        q = top + [(s * 1.10, -1.06), (s * .96, -1.06)] + [(s * x, arco(x) - .15 - .20 * (x / .96) ** 3) for x in [.9, .74, .56, .38, .20, fim]]
        loft(q, [(0, .16), (0, .46), (.02, .485)], 'aco')
        for i in range(10):  # tabuleiro
            x0, x1 = xs[i], xs[i + 1]
            a = math.atan2(arco(x1) - arco(x0), (x1 - x0)) * s
            box(math.hypot(x1 - x0, arco(x1) - arco(x0)) + .01, .05, .42, 'prata', (s * (x0 + x1) / 2, (arco(x0) + arco(x1)) / 2 + .02, .33), (0, 0, a), b=.008)
            box(.022, .11, .03, 'prata', (s * x1, arco(x1) + .08, .50), b=.004)
        for i in range(10):
            x0, x1 = xs[i], xs[i + 1]
            a = math.atan2(arco(x1) - arco(x0), (x1 - x0)) * s
            box(math.hypot(x1 - x0, arco(x1) - arco(x0)) + .01, .022, .03, 'prata', (s * (x0 + x1) / 2, (arco(x0) + arco(x1)) / 2 + .135, .50), (0, 0, a), b=.004)
    if g == 2:  # a pedra que fecha
        loft([(-.085, -.74), (.085, -.74), (.13, -.50), (-.13, -.50)], [(0, .2), (0, .53), (.025, .57)], 'ouro')
    for s in (-1, 1):
        espada('prata', 'ouro' if False else 'latao', T(s * 1.03, .74, .60) @ R(-s * 6, 'Z'))


# ------------------------------------------------------------------ 12
def soberano(g):
    n = 16
    TI = T(0, -.42, 0) @ R(15, 'X')

    def f():
        def faixa(r0, r1, y0, y1, m, k=n, b=.03, a0=math.pi / n):
            o = ring(r0, r1, y0, y1, m, k, b, a0=a0)
            o.matrix_world = R(-90, 'X')
            return o
        faixa(.92, 1.10, -.36, .08, 'ouro')
        faixa(.90, 1.16, -.42, -.32, 'latesc')
        faixa(.90, 1.15, .02, .11, 'latao')
        for i in range(8):  # as pontas são mísseis
            a = TAU * i / 8 + math.pi / 2 + TAU / 16 * 0
            frente = math.sin(a)
            M = Matrix.Rotation(-a + math.pi / 2, 4, 'Y') @ T(0, 0, 1.02)
            L = 1.18 if i % 2 == 0 else .95
            junto(novos(lambda: (
                loft([(-.20, -.36), (.20, -.36), (.17, .14), (.09, .26), (-.09, .26), (-.17, .14)], [(0, -.06), (0, .10), (.03, .135)], 'ouro'),
                peca('v2', 'ouro' if i % 2 == 0 else 'aco', T(0, .20 + L * .5, .0) @ R(90, 'Z') @ R(45, 'X') @ E(L, L * 1.25, L * 1.25), .35),
            )), M)
            if i % 1 == 0:
                junto(novos(lambda: bolt(0, .10, .13, .035, 'latesc')), M)
        # travessas entre as pontas
        for i in range(8):
            a = TAU * (i + .5) / 8 + math.pi / 2
            M = Matrix.Rotation(-a + math.pi / 2, 4, 'Y') @ T(0, 0, 1.03)
            junto(novos(lambda: blade(.34, .13, .07, 'latao', tip=.22, x=0, y=.08, z=0)), M)
        # o furo, no centro da faixa
        q = circle(.17, 8, math.pi / 8, 0, -.13)
        junto(novos(lambda: loft(q, [(0, .0), (0, .10), (.03, .14), (.06, .14)], 'latao')), T(0, 0, 1.08))
        junto(novos(lambda: furo([], 0, -.13, .145, .075, 'ouro')), T(0, 0, 1.08))
        junto(novos(lambda: loft(circle(.06, 11, 0, 0, -.13), [(0, .1), (0, .155)], 'brasa1.3' if g == 2 else 'negro')), T(0, 0, 1.08))
        # rachaduras na faixa
        for a, seed in ((38, 1), (-41, 2), (68, 4), (-70, 5)):
            rnd = random.Random(seed)
            pts = [((rnd.random() - .5) * .09, .06 - .10 * k) for k in range(5)]
            w = [.008, .02, .026, .02, .008]
            q = [(x - k, y) for (x, y), k in zip(pts, w)] + [(x + k, y - .01) for (x, y), k in list(zip(pts, w))[::-1]]
            junto(novos(lambda: loft(q, [(0, 0), (0, .035)], 'brasa1.3' if g == 2 else 'negro')), R(a, 'Y') @ T(0, 0, 1.085))
    junto(novos(f), TI)
    # as cinzas em que ela pousa
    rnd = random.Random(11)
    for k in range(46):
        a = rnd.random() * TAU
        d = .35 + .85 * rnd.random() ** .6
        x, z = d * math.cos(a) * 1.12, d * math.sin(a) * .9 + .25
        s = .10 + .17 * rnd.random()
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=s)
        V = [(v.co.x * (1 + .5 * rnd.random()), v.co.y * (.55 + .4 * rnd.random()), v.co.z * (1 + .4 * rnd.random())) for v in bm.verts]
        F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
        o = obj(V, F, 'ferroesc' if rnd.random() < .7 else 'negro')
        o.matrix_world = T(x, -1.12 + .10 * (1 - d) - .05 * rnd.random(), z)
    if g == 2:
        for k in range(9):
            a = rnd.random() * math.pi
            o = box(.10, .05, .08, 'brasa1.3', (1.0 * math.cos(a), -1.06, .25 + .8 * math.sin(a)), (rnd.random(), rnd.random(), rnd.random()), b=.01)


# ------------------------------------------------------------------ 13
def globo(r, lon0, lat0):
    import shapely
    t = terra('110m')
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=7, radius=1)
    M = R(lat0, 'X') @ R(-lon0, 'Y')
    lon, lat = [], []
    bm.faces.ensure_lookup_table()
    for f in bm.faces:
        c = f.calc_center_median().normalized()
        lon.append(math.degrees(math.atan2(c.x, c.z))); lat.append(math.degrees(math.asin(c.y)))
    shapely.prepare(t)
    dentro = shapely.contains_xy(t, lon, lat)
    borda = {}
    for e in bm.edges:
        if len(e.link_faces) == 2 and dentro[e.link_faces[0].index] != dentro[e.link_faces[1].index]:
            a, b = e.verts
            borda.setdefault(a, []).append(b); borda.setdefault(b, []).append(a)
    for _ in range(5):
        novo = {v: (v.co * .4 + sum((w.co for w in viz), Vector()) * (.6 / len(viz))).normalized() for v, viz in borda.items()}
        for v, co_ in novo.items():
            v.co = co_
    for solo, mat, r0, r1 in ((False, 'negro', r * .985, r * .985), (True, 'ouro', r * .97, r * 1.035)):
        V, F, idx = [], [], {}

        def vid(v, h):
            k = (v.index, h)
            if k not in idx:
                idx[k] = len(V); V.append(tuple(v.co.normalized() * (r1 if h else r0)))
            return idx[k]
        for f, d in zip(bm.faces, dentro):
            if solo and not d:
                continue
            F.append([vid(v, 1) for v in f.verts])
            if solo:
                for e in f.edges:
                    if any(not dentro[g.index] for g in e.link_faces):
                        a, b = e.verts
                        lo = [v for v in f.verts]
                        i = lo.index(a)
                        if lo[(i + 1) % 3] != b:
                            a, b = b, a
                        F.append([vid(a, 0), vid(b, 0), vid(b, 1), vid(a, 1)])
        o = obj(V, F, mat); o.matrix_world = M
    # paralelos e meridianos em friso
    for k in range(12):
        def m():
            ring(r * .97, r * 1.003, -.004, .004, 'latesc', 128, .001)
        junto(novos(m), M @ R(15 * k, 'Y'))
    for la in (-60, -30, 0, 30, 60):
        c = math.cos(math.radians(la)) * r
        junto(novos(lambda: ring(c * .985, c + .003, -.0045, .0045, 'latesc', 128, .001)), M @ T(0, math.sin(math.radians(la)) * r, 0) @ R(90, 'X'))
    bm.free()


def comandante(g):
    y0 = -.04
    metais = ['ferro', 'aco', 'acoesc', 'aco', 'bronze', 'prata', 'prataesc', 'latao', 'negro', 'prata', 'ouro', 'ouro']
    for i in range(12):  # as doze patentes anteriores, cada lâmina no seu metal
        a = -TAU * i / 12
        k = i % 3 == 0
        o = blade(.74 if k else .60, .20 if k else .17, .17, metais[i], tip=.50 if k else .40, tail=.10)
        o.matrix_world = T(0, y0) @ Matrix.Rotation(a, 4, 'Z') @ T(0, .88, .0)
    ring(.96, 1.13, -.10, .14, 'negro', 96, .035, y=y0)
    ring(1.125, 1.16, -.06, .17, 'ouro', 96, .012, y=y0)
    ring(.93, .965, -.06, .17, 'ouro', 96, .012, y=y0)
    for i in range(72):
        a = TAU * i / 72
        L = .09 if i % 6 == 0 else .045
        o = box(L, .014, .03, 'ouro', b=.003); o.matrix_world = T(0, y0) @ Matrix.Rotation(a, 4, 'Z') @ T(1.105 - L / 2, 0, .14)
    junto(novos(lambda: globo(.86, -22, 14)), T(0, y0, .06))
    # o furo da Sentinela no centro do mundo
    z = .06 + .86
    furo([], 0, y0, z - .012, .10, 'ouro')
    loft(circle(.088, 11, 0, 0, y0), [(0, z - .05), (0, z + .006)], 'brasa1.3')
    # a órbita e o satélite
    O = T(0, y0, .06) @ R(24, 'Z') @ R(72, 'X')
    junto(novos(lambda: ring(1.235, 1.255, -.010, .010, 'prata', 128, .003)), O)
    a = math.radians(16)
    S0 = O @ T(1.245 * math.cos(a), 1.245 * math.sin(a), 0)
    at = S0.translation

    def sat():
        box(.15, .17, .15, 'ouro', b=.012)
        for s in (-1, 1):
            box(.10, .02, .02, 'aco', (s * .12, 0, 0), b=.004)
            box(.32, .15, .016, 'prataesc', (s * .32, 0, 0), b=.004)
            for i in range(5):
                box(.010, .15, .022, 'prata', (s * (.17 + i * .075), 0, 0), b=.002)
            box(.32, .008, .022, 'prata', (s * .32, 0, 0), b=.002)
        loft(circle(.085, 14, 0, 0, 0), [(0, .13), (.03, .10), (.075, .085)], 'prata')
    junto(novos(sat), T(*at) @ R(-26, 'Z') @ R(-22, 'Y') @ R(14, 'X') @ E(1.35))


NOMES = {'sentinela': (sentinela, 2), 'guardiao': (guardiao, 2), 'veterano': (veterano, 2), 'baluarte': (baluarte, 3), 'capitao': (capitao, 2), 'armisticio': (armisticio, 2), 'versalhes': (versalhes, 2), 'marechal': (marechal, 2), 'uzaq-yollar': (uzaq, 2), 'grao-mestre': (graomestre, 2), 'vestfalia': (vestfalia, 2), 'soberano': (soberano, 2), 'nations-commander': (comandante, 1)}
if __name__ == '__main__':
    saida, ids = sys.argv[1], sys.argv[2]
    px, am = int((sys.argv + ['', '900'])[3] if len(sys.argv) > 3 else 900), int(sys.argv[4]) if len(sys.argv) > 4 else 64
    os.makedirs(saida, exist_ok=True)
    fila = [(n, g) for n, (_, k) in NOMES.items() for g in range(1, k + 1)] if ids == 'todas' else [(i.split(':')[0], int((i.split(':') + ['1'])[1])) for i in ids.split(',')]
    for n, g in fila:
        begin(px, am)
        NOMES[n][0](g)
        if n != 'nations-commander':
            grau(g)
        render(f'{saida}/{n}-{g}.png')
        print('FEITO', n, g, flush=True)
