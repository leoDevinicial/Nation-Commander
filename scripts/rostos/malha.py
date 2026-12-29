"""Malha e formas humanas CC0 (MakeHuman/MPFB2 e Face Units, no pacote `anny` do PyPI) para os rostos da abertura.
A pasta com os dados vem em ANNY=<.../anny/data>. Ver docs/AJUDANTE_DE_ORDENS.md."""
import collections, glob, gzip, os
import numpy as np

DATA = os.environ.get('ANNY', '')
PARTES = ['body', 'helper-l-eye', 'helper-r-eye', 'helper-upper-teeth', 'helper-lower-teeth', 'helper-tongue', 'helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2']


def base():
    """Vértices, UVs e faces (por parte) da malha neutra."""
    g, V, VT, F = None, [], [], collections.defaultdict(list)
    for l in open(f'{DATA}/mpfb2/3dobjs/base.obj'):
        p = l.split()
        if not p:
            continue
        if p[0] == 'v':
            V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt':
            VT.append([float(x) for x in p[1:3]])
        elif p[0] == 'g':
            g = p[1]
        elif p[0] == 'f' and g in PARTES:
            F[g].append([tuple(int(a) - 1 for a in q.split('/')[:2]) for q in p[1:]])
    return np.array(V), np.array(VT), F


_cache = {}


def alvo(nome):
    """Deslocamento de uma forma: `pasta/nome` do MakeHuman, ou só o nome de uma unidade de expressão."""
    if nome in _cache:
        return _cache[nome]
    if '/' in nome:
        txt = gzip.open(f'{DATA}/mpfb2/targets/{nome}.target.gz', 'rt').read()
    else:
        txt = open(f'{DATA}/faceunits01/targets/faceunits/{nome}.target').read()
    d = np.zeros((19158, 3))
    for l in txt.splitlines():
        p = l.split()
        if len(p) == 4 and p[0][0] != '#':
            d[int(p[0])] = [float(x) for x in p[1:]]
    _cache[nome] = d
    return d


def macro(idade, origem, musculo, peso, sexo='male'):
    """Corpo (`male` ou `female`) de `idade` anos: mistura do jovem (25) com o velho (90), das origens e do porte (0 a 1)."""
    velho = np.clip((idade - 25) / 65, 0, 1)
    d = np.zeros((19158, 3))
    par = lambda x, n: [(f'min{n}', max(0, 1 - 2 * x)), (f'average{n}', 1 - abs(2 * x - 1)), (f'max{n}', max(0, 2 * x - 1))]
    for fase, w in (('young', 1 - velho), ('old', velho)):
        for o, k in origem.items():
            d += w * k * alvo(f'macrodetails/{o}-{sexo}-{fase}')
        for m, a in par(musculo, 'muscle'):
            for p, b in par(peso, 'weight'):
                if w * a * b > 0:
                    d += w * a * b * alvo(f'macrodetails/universal-{sexo}-{fase}-{m}-{p}')
    return d


UNIDADES = sorted(os.path.basename(f)[:-7] for f in glob.glob(f'{DATA}/faceunits01/targets/faceunits/*.target')) if DATA else []
