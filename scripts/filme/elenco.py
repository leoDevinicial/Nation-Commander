"""Elenco do filme (docs/FILME.md). Mesmo formato de scripts/rostos/pessoas.py. Gente inventada, sem relação com pessoa real."""
import os, sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'rostos'))
par = lambda n, a, b=None: {n.replace('*', 'l'): a, n.replace('*', 'r'): a if b is None else b}

ELENCO = {
    # Amanda Winston, 41: rosto comprido e macio, nariz de verdade, boca séria, olho cinza-esverdeado de quem dormiu pouco, sardas, um dente-de-leão de fios soltos.
    # Cabelo comprido e solto. Sem maquiagem, sem glamour: alguém que levantou às quatro para fazer café
    'amanda': dict(
        sexo='female', idade=43, origem={'caucasian': 1}, musculo=.45, peso=.5,
        formas={
            'head/head-invertedtriangular': .42, 'head/head-oval': .12, 'head/head-fat-decr': .38, 'head/head-scale-horiz-decr': .16,
            'nose/nose-hump-incr': .16, 'nose/nose-scale-vert-incr': .15, 'nose/nose-width2-incr': .06, 'nose/nose-point-down': .1, 'nose/nose-volume-incr': .1,
            'mouth/mouth-scale-horiz-incr': .1, 'mouth/mouth-lowerlip-volume-incr': .38, 'mouth/mouth-upperlip-volume-incr': .3, 'mouth/mouth-cupidsbow-incr': .3, 'mouth/mouth-angles-up': .15,
            'chin/chin-prominent-incr': .14, 'chin/chin-width-decr': .38, 'chin/chin-bones-decr': .3, 'chin/chin-height-decr': .1,
            'forehead/forehead-scale-vert-decr': .22, 'eyebrows/eyebrows-angle-up': .15,
            **par('eyes/*-eye-bag-incr', .36, .28), **par('eyes/*-eye-corner1-down', .2, .3), **par('eyes/*-eye-eyefold-up', .2, .25), **par('eyes/*-eye-height2-incr', .35, .4), **par('eyes/*-eye-scale-incr', .1), **par('eyes/*-eye-trans-in', .22),
            **par('cheek/*-cheek-bones-incr', .42, .36), **par('cheek/*-cheek-volume-decr', .36, .30), **par('ears/*-ear-lobe-incr', .2),
            'asym/asym-nose-1-r': .3, 'asym/asym-mouth-1-l': .35, 'asym/asym-brown-1-r': .2, 'asym/asym-jaw-1-r': .25, 'asym/asym-eye-3-l': .25,
        },
        # cara em repouso: cansada, sem tristeza de novela
        cara={'browInnerUp': .08, 'eyeSquintLeft': .06, 'eyeSquintRight': .04, 'eyeWideLeft': .02, 'eyeWideRight': .04, 'mouthPressLeft': .06},
        pele=dict(velho=.46, semente=12, torto=.4, tom=[.62, .445, .355], labio=[.46, .235, .195], fio=[.34, .235, .17], raiz=[.17, .11, .08], corado=.8, vasos=.3, sardas=.42, olheira=.40, cenho=.5,
                  testa=7.88, entrada=.0, grossa=.78, firme=.1, pintas=[(.245, 6.77, .013), (-.44, 6.98, .010)]),
        olhos=dict(cor=[.115, .135, .105], borda=[.05, .065, .06], cansaco=.55),
        cabelo=dict(melanina=.66, vermelho=.45, brancos=.03)),
    # Karl Mckanne, 32: 1,82 m, esguio sem ser magro. Escocês: rosto comprido e ossudo, testa que faz sombra no olho, nariz alto que já quebrou uma vez, queixo com furo, boca que já vem com a piada pronta de um lado só.
    # Olho verde quase preto, cabelo preto curto caído para a frente com gel. Dormiu mal; barba de dois dias
    'karl': dict(
        idade=36, origem={'caucasian': 1}, musculo=.62, peso=.43,
        formas={
            'head/head-rectangular': .14, 'head/head-oval': .32, 'head/head-fat-decr': .34, 'head/head-scale-horiz-decr': .1, 'head/head-scale-vert-incr': .03, 'head/head-scale-depth-incr': .15,
            'nose/nose-hump-incr': .34, 'nose/nose-scale-vert-incr': .08, 'nose/nose-width1-decr': .25, 'nose/nose-width3-decr': .25, 'nose/nose-scale-depth-incr': .45, 'nose/nose-point-down': .12, 'nose/nose-nostrils-angle-up': .15,
            'mouth/mouth-scale-horiz-incr': .12, 'mouth/mouth-upperlip-volume-decr': .15, 'mouth/mouth-lowerlip-volume-incr': .15, 'mouth/mouth-laugh-lines-in': .2,
            'chin/chin-width-incr': .06, 'chin/chin-prominent-incr': .28, 'chin/chin-bones-incr': .42, 'chin/chin-cleft-incr': .3,
            'eyebrows/eyebrows-trans-down': .34, 'eyebrows/eyebrows-trans-forward': .5, 'forehead/forehead-temple-decr': .1,
            # olho fundo sob a testa, com o canto de fora mais baixo. Na malha, corner1 é o canto de fora e corner2 o de dentro
            **par('eyes/*-eye-push1-in', .45), **par('eyes/*-eye-corner1-down', .42, .52), **par('eyes/*-eye-corner2-up', .25, .2), **par('eyes/*-eye-epicanthus-in', .5), **par('eyes/*-eye-height2-incr', .35, .28), **par('eyes/*-eye-height3-incr', .2, .15), **par('eyes/*-eye-bag-incr', .34, .42),
            **par('cheek/*-cheek-bones-incr', .22, .18), **par('cheek/*-cheek-volume-decr', .54, .60), **par('cheek/*-cheek-inner-decr', .25), **par('ears/*-ear-wing-incr', .12, .18),
            'asym/asym-nose-2-l': .8, 'asym/asym-mouth-2-r': .35, 'asym/asym-brown-1-l': .4, 'asym/asym-jaw-1-l': .35, 'asym/asym-eye-3-r': .25, 'asym/asym-ear-1-r': .3,
        },
        # um canto da boca sobe antes dele decidir
        cara={'mouthSmileLeft': .34, 'mouthSmileRight': .06, 'mouthDimpleLeft': .28, 'browOuterUpRight': .06, 'browDownLeft': .16, 'eyeWideLeft': .14, 'eyeWideRight': .10, 'mouthPressRight': .06},
        pele=dict(velho=.32, semente=21, torto=-.4, tom=[.575, .388, .285], labio=[.40, .20, .155], fio=[.035, .03, .03], raiz=[.10, .078, .066], corado=1.15, vasos=.3, sardas=.12, manchas=.06, olheira=.38, cenho=.95, barba=.44,
                  testa=7.96, entrada=.09, grossa=1.25, firme=.9, sujo=.12, pintas=[(-.30, 6.93, .010), (.47, 6.80, .012)]),
        olhos=dict(cor=[.028, .064, .030], borda=[.009, .017, .010], cansaco=.55),
        cabelo=dict(melanina=.95, vermelho=.2, brancos=.0, gel=.55, sobr=.95, sobr_raio=.00092)),
}
_A = ELENCO['amanda']
# a foto do medalhão: dez anos antes, molhada de chuva, pega no meio de uma risada. A foto que ela detesta
ELENCO['amanda-foto'] = {**_A, 'idade': 34, 'formas': {**_A['formas'], 'head/head-fat-decr': .5, 'cheek/l-cheek-volume-decr': .5, 'cheek/r-cheek-volume-decr': .44, 'mouth/mouth-angles-up': .6, 'mouth/mouth-cupidsbow-incr': 0, 'mouth/mouth-upperlip-volume-incr': .12, 'mouth/mouth-lowerlip-volume-incr': .2}, 'pele': {**_A['pele'], 'velho': .22, 'olheira': .2, 'cenho': .3},
    'cara': {'mouthSmileLeft': .74, 'mouthSmileRight': .60, 'jawOpen': .22, 'mouthUpperUpLeft': .10, 'mouthUpperUpRight': .04, 'eyeSquintLeft': .30, 'eyeSquintRight': .36, 'cheekSquintLeft': .42, 'cheekSquintRight': .5, 'browInnerUp': .25}}


# ---- os três da abertura, em qualidade de filme: o mesmo rosto de scripts/rostos/pessoas.py, com expressão de repouso e cabelo próprios
def _da_abertura():
    from pessoas import PESSOAS
    extra = {
        # Henderson, 61: a cara de quem lê fichas há trinta anos e não gostou de nenhuma
        'vidal': dict(cara={'browDownLeft': .30, 'browDownRight': .22, 'mouthFrownLeft': .20, 'mouthFrownRight': .26, 'mouthPressLeft': .22, 'mouthPressRight': .14, 'eyeSquintLeft': .10, 'eyeSquintRight': .06},
                      cabelo=dict(melanina=.52, vermelho=.0, brancos=.70, prata=.035, sobr=.52, sobr_ver=.0, sobr_brancos=.45, sobr_raio=.00095)),
        # Alarcón, 45: cansado e atento, sem dureza de cartaz
        'moreno': dict(cara={'browInnerUp': .14, 'browDownLeft': .10, 'eyeSquintLeft': .08, 'eyeSquintRight': .05, 'mouthPressRight': .08, 'mouthFrownLeft': .05},
                       cabelo=dict(melanina=.90, vermelho=.25, brancos=.10, sobr=.92, sobr_raio=.00095)),
        # Wùfēi, 25: escuta antes de falar
        'lin': dict(cara={'browInnerUp': .10, 'browDownRight': .06, 'mouthPressLeft': .06, 'eyeWideLeft': .04, 'eyeWideRight': .04},
                    cabelo=dict(melanina=.97, vermelho=.1, brancos=0, sobr=.95, sobr_raio=.0009)),
    }
    return {nome: {**PESSOAS[q], **extra[q], 'abertura': q} for nome, q in (('henderson', 'vidal'), ('alarcon', 'moreno'), ('wufei', 'lin'))}


ELENCO.update(_da_abertura())
