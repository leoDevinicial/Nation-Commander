"""Quem são: a forma do rosto de cada um. Pares l/r desiguais de propósito: ninguém é simétrico."""
par = lambda n, a, b=None: {n.replace('*', 'l'): a, n.replace('*', 'r'): a if b is None else b}

PESSOAS = {
    # 61 anos: rosto comprido, nariz grande e curvo, pálpebra pesada, papada leve, orelha grande
    'vidal': dict(
        idade=66, origem={'caucasian': 1}, musculo=.5, peso=.52,
        formas={
            'head/head-rectangular': .35, 'head/head-oval': .25, 'head/head-scale-vert-incr': .25, 'head/head-age-incr': .35,
            'nose/nose-hump-incr': .45, 'nose/nose-scale-vert-incr': .3, 'nose/nose-point-down': .35, 'nose/nose-width2-incr': .2, 'nose/nose-volume-incr': .25,
            'mouth/mouth-upperlip-volume-decr': .45, 'mouth/mouth-lowerlip-volume-decr': .25, 'mouth/mouth-angles-down': .25, 'mouth/mouth-scale-horiz-incr': .15,
            'chin/chin-width-incr': .25, 'chin/chin-cleft-incr': .3, 'chin/chin-jaw-drop-incr': .3, 'neck/neck-double-incr': .25,
            'forehead/forehead-temple-decr': .35, 'forehead/forehead-scale-vert-incr': .15,
            **par('eyes/*-eye-bag-incr', .7, .5), **par('eyes/*-eye-eyefold-down', .5, .75), **par('eyes/*-eye-corner2-down', .3, .4), **par('eyes/*-eye-height2-decr', .25, .4),
            **par('ears/*-ear-scale-incr', .5), **par('ears/*-ear-lobe-incr', .8, .6), **par('cheek/*-cheek-volume-decr', .35, .45), **par('cheek/*-cheek-bones-decr', .15),
            'asym/asym-nose-1-l': .35, 'asym/asym-mouth-1-r': .4, 'asym/asym-brown-1-l': .5, 'asym/asym-jaw-1-l': .3,
        },
        pele=dict(velho=.95, semente=1, torto=.6, tom=[.60, .435, .35], labio=[.40, .20, .16], fio=[.42, .41, .40], raiz=[.36, .31, .27], barba=.28, corado=.9, vasos=.8, manchas=.4, olheira=.3,
                  testa=8.02, entrada=.2, grossa=1.25, firme=1, pintas=[(-.41, 6.86, .02)]),
        olhos=dict(cor=[.20, .27, .32], borda=[.05, .07, .09], cansaco=.7),
        fios=dict(sobrancelha=['#6b645c', '#b4ada2'], cilio=['#4a3f38', '#6a5d54'], bigode=['#a39b8f', '#e2dcd2'], cabelo=['#6b655e', '#cfcac2'])),
    # 43 anos: rosto largo e cheio, nariz quebrado, testa forte, pescoço grosso
    'moreno': dict(
        idade=48, origem={'african': .5, 'caucasian': .5}, musculo=.8, peso=.62,
        formas={
            'head/head-square': .3, 'head/head-round': .3, 'head/head-scale-horiz-incr': .45, 'head/head-fat-incr': .25,
            'nose/nose-width2-incr': .4, 'nose/nose-width3-incr': .25, 'nose/nose-width1-incr': .3, 'nose/nose-flaring-incr': .2, 'nose/nose-curve-concave': .15,
            'mouth/mouth-scale-horiz-incr': .2, 'mouth/mouth-upperlip-volume-decr': .15,
            'chin/chin-width-incr': .5, 'chin/chin-prominent-decr': .2, 'chin/chin-height-incr': .15, 'neck/neck-scale-horiz-incr': .5,
            'eyebrows/eyebrows-trans-down': .3, 'head/head-scale-depth-decr': .15,
            **par('eyes/*-eye-scale-decr', .2, .25), **par('eyes/*-eye-bag-incr', .35, .5), **par('eyes/*-eye-corner2-up', .15, 0), **par('eyes/*-eye-eyefold-down', .3, .15),
            **par('ears/*-ear-scale-decr', .2), **par('ears/*-ear-lobe-decr', .4), **par('cheek/*-cheek-volume-incr', .2, .1),
            'asym/asym-nose-2-r': .9, 'asym/asym-nose-4-r': .6, 'asym/asym-mouth-2-l': .4, 'asym/asym-eye-3-r': .4, 'asym/asym-jaw-2-r': .3,
        },
        pele=dict(velho=.55, semente=4, torto=-.8, tom=[.40, .25, .168], labio=[.25, .115, .09], fio=[.03, .025, .022], raiz=[.06, .045, .04], barba=.75, corado=.55, vasos=.1, olheira=.35, cenho=1.5,
                  testa=7.98, entrada=.08, grossa=1.1, firme=.7, sujo=.45,
                  cicatrizes=[dict(pts=[(.33, 7.56), (.355, 7.45), (.38, 7.36)], larg=.014, cor=[.46, .29, .22]), dict(pts=[(-.47, 7.02), (-.38, 6.93), (-.33, 6.9)], larg=.011, cor=[.44, .27, .2], fundo=.6)]),
        olhos=dict(cor=[.13, .065, .03], borda=[.03, .018, .012], cansaco=.55),
        fios=dict(sobrancelha=['#2a201a', '#54443a'], cilio=['#1a120e', '#2c1f19'], cabelo=['#0e0b0a', '#231b17'], barba=['#120e0c', '#4a413b'])),
    # 23 anos: magro, rosto oval, orelha de abano, lábio cheio, olho atento
    'lin': dict(
        idade=25, origem={'asian': .6, 'caucasian': .4}, musculo=.42, peso=.36,
        formas={
            'head/head-oval': .4, 'head/head-round': .2, 'head/head-scale-horiz-decr': .1,
            'nose/nose-scale-vert-decr': .1, 'nose/nose-point-up': .2, 'nose/nose-width3-incr': .1,
            'mouth/mouth-scale-horiz-decr': .1, 'mouth/mouth-lowerlip-volume-incr': .2, 'mouth/mouth-cupidsbow-incr': .3,
            'chin/chin-width-incr': .15, 'chin/chin-prominent-decr': .25, 'chin/chin-jaw-drop-decr': .1, 'neck/neck-scale-horiz-decr': .2,
            **par('eyes/*-eye-scale-incr', .15, .1), **par('eyes/*-eye-height2-incr', .15), **par('eyes/*-eye-bag-incr', .3, .4),
            **par('ears/*-ear-wing-incr', .5, .35), **par('cheek/*-cheek-bones-decr', .2), **par('cheek/*-cheek-volume-decr', .15),
            'asym/asym-mouth-1-l': .3, 'asym/asym-ear-1-l': .4, 'asym/asym-brown-2-r': .4, 'asym/asym-nose-3-l': .3,
        },
        pele=dict(velho=.08, semente=9, torto=.3, tom=[.535, .40, .315], labio=[.45, .22, .18], fio=[.025, .02, .02], raiz=[.09, .07, .06], barba=.08, corado=.8, sardas=.55, olheira=.55,
                  testa=7.93, entrada=.03, grossa=.9, pintas=[(.36, 6.72, .016)]),
        olhos=dict(cor=[.11, .06, .03], borda=[.025, .016, .012], cansaco=.45),
        fios=dict(sobrancelha=['#3a2d25', '#66544a'], cilio=['#221813', '#3a2a22'], cabelo=['#0f0c0b', '#33271f'])),
}
