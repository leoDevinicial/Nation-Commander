"""Quem só existe no filme (docs/FILME.md). Mesmo formato de scripts/rostos/pessoas.py. Gente inventada, sem relação com pessoa real."""
par = lambda n, a, b=None: {n.replace('*', 'l'): a, n.replace('*', 'r'): a if b is None else b}

ELENCO = {
    # Amanda Winston, 41: rosto comprido e macio, nariz de verdade, boca séria, olho cinza-esverdeado de quem dormiu pouco, sardas, um dente-de-leão de fios soltos.
    # Cabelo comprido e solto. Sem maquiagem, sem glamour: alguém que levantou às quatro para fazer café
    'amanda': dict(
        sexo='female', idade=43, origem={'caucasian': 1}, musculo=.45, peso=.5,
        formas={
            'head/head-oval': .45, 'head/head-rectangular': .08, 'head/head-scale-vert-incr': .1, 'head/head-fat-decr': .22,
            'nose/nose-hump-incr': .16, 'nose/nose-scale-vert-incr': .15, 'nose/nose-width2-incr': .06, 'nose/nose-point-down': .1, 'nose/nose-volume-incr': .1,
            'mouth/mouth-scale-horiz-incr': .15, 'mouth/mouth-lowerlip-volume-incr': .1, 'mouth/mouth-angles-up': .15,
            'chin/chin-prominent-incr': .08,
            'forehead/forehead-scale-vert-incr': .1, 'eyebrows/eyebrows-trans-down': .1,
            **par('eyes/*-eye-bag-incr', .36, .28), **par('eyes/*-eye-corner2-down', .2, .3), **par('eyes/*-eye-eyefold-down', .25, .15), **par('eyes/*-eye-scale-decr', .12),
            **par('cheek/*-cheek-bones-incr', .2, .15), **par('cheek/*-cheek-volume-decr', .32, .26), **par('ears/*-ear-lobe-incr', .2),
            'asym/asym-nose-1-r': .3, 'asym/asym-mouth-1-l': .35, 'asym/asym-brown-1-r': .2, 'asym/asym-jaw-1-r': .25, 'asym/asym-eye-3-l': .25,
        },
        # cara em repouso: cansada, sem tristeza de novela
        cara={'browInnerUp': .08, 'eyeSquintLeft': .12, 'eyeSquintRight': .08, 'eyeBlinkLeft': 0, 'eyeBlinkRight': .04, 'mouthPressLeft': .06},
        pele=dict(velho=.46, semente=12, torto=.4, tom=[.62, .445, .355], labio=[.46, .235, .195], fio=[.34, .235, .17], raiz=[.17, .11, .08], corado=.8, vasos=.3, sardas=.42, olheira=.40, cenho=.5,
                  testa=7.97, entrada=.04, grossa=.95, firme=.1, pintas=[(.245, 6.77, .013), (-.44, 6.98, .010)]),
        olhos=dict(cor=[.115, .135, .105], borda=[.05, .065, .06], cansaco=.55),
        cabelo=dict(melanina=.66, vermelho=.45, brancos=.03)),
}
_A = ELENCO['amanda']
# a foto do medalhão: dez anos antes, molhada de chuva, pega no meio de uma risada. A foto que ela detesta
ELENCO['amanda-foto'] = {**_A, 'idade': 34, 'formas': {**_A['formas'], 'head/head-fat-decr': .6, 'cheek/l-cheek-volume-decr': .7, 'cheek/r-cheek-volume-decr': .62, 'mouth/mouth-angles-up': .6, 'mouth/mouth-upperlip-volume-incr': .55, 'mouth/mouth-lowerlip-volume-incr': .3}, 'pele': {**_A['pele'], 'velho': .22, 'olheira': .2, 'cenho': .3},
    'cara': {'mouthSmileLeft': .74, 'mouthSmileRight': .60, 'jawOpen': .30, 'mouthUpperUpLeft': .10, 'mouthUpperUpRight': .04, 'eyeSquintLeft': .30, 'eyeSquintRight': .36, 'cheekSquintLeft': .42, 'cheekSquintRight': .5, 'browInnerUp': .25}}
