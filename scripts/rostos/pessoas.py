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
        fios=dict(sobrancelha=['#4a433d', '#a8a096'], cilio=['#4a3f38', '#6a5d54'], bigode=['#59524b', '#cbc4b9'], cabelo=['#55524e', '#bcbab6'])),
    # 45 anos, vinte de tropa: rosto de osso, maçã alta, bochecha funda, nariz curvo quebrado duas vezes, olho fundo cor de mel escuro, pele queimada de sol,
    # barba curta que já branqueia no queixo
    'moreno': dict(
        idade=47, origem={'caucasian': .5, 'asian': .25, 'african': .25}, musculo=.78, peso=.48,
        formas={
            'head/head-rectangular': .35, 'head/head-square': .2, 'head/head-fat-decr': .3, 'head/head-scale-horiz-incr': .15, 'head/head-age-incr': .2,
            'nose/nose-hump-incr': .5, 'nose/nose-width2-incr': .3, 'nose/nose-width1-incr': .2, 'nose/nose-scale-vert-incr': .15, 'nose/nose-point-down': .2, 'nose/nose-volume-incr': .15,
            'mouth/mouth-scale-horiz-incr': .2, 'mouth/mouth-upperlip-volume-decr': .35, 'mouth/mouth-angles-down': .2,
            'chin/chin-width-incr': .35, 'chin/chin-prominent-incr': .25, 'chin/chin-bones-incr': .45, 'chin/chin-cleft-incr': .35, 'neck/neck-scale-horiz-incr': .4,
            'eyebrows/eyebrows-trans-down': .4, 'eyebrows/eyebrows-trans-forward': .4,
            **par('eyes/*-eye-push1-in', .25), **par('eyes/*-eye-bag-incr', .5, .65), **par('eyes/*-eye-corner2-down', .2, .35), **par('eyes/*-eye-eyefold-down', .45, .3),
            **par('ears/*-ear-lobe-decr', .3), **par('cheek/*-cheek-bones-incr', .45, .4), **par('cheek/*-cheek-volume-decr', .6, .5), **par('cheek/*-cheek-inner-decr', .3),
            'asym/asym-nose-2-r': 1, 'asym/asym-nose-4-r': .7, 'asym/asym-mouth-2-l': .4, 'asym/asym-eye-3-r': .35, 'asym/asym-jaw-2-r': .3,
        },
        pele=dict(velho=.72, semente=4, torto=-.8, tom=[.325, .185, .112], labio=[.225, .105, .08], fio=[.05, .043, .038], raiz=[.07, .055, .05], barba=.6, corado=.8, vasos=.25, manchas=.3, olheira=.4, cenho=1.5,
                  testa=7.98, entrada=.08, grossa=1.15, firme=.25, sujo=.45,
                  cicatrizes=[dict(pts=[(.33, 7.56), (.355, 7.45), (.38, 7.36)], larg=.014, cor=[.42, .25, .185]), dict(pts=[(-.6, 7.02), (-.5, 6.9), (-.43, 6.76), (-.4, 6.62)], larg=.013, cor=[.41, .24, .175], fundo=.6)]),
        olhos=dict(cor=[.115, .058, .024], borda=[.03, .018, .012], cansaco=.55),
        fios=dict(sobrancelha=['#221a16', '#5d5048'], cilio=['#1a120e', '#2c1f19'], cabelo=['#1a1614', '#5a524c'], barba=['#1d1815', '#b3aaa0'])),
    # 25 anos, sério além da idade: rosto longo e seco, maçã e mandíbula definidas, nariz reto, sobrancelha cheia e reta, pálpebra lisa. Os olhos são os
    # da malha, sem puxar canto nenhum: o que o marca é o osso, o olhar e o cansaço, nunca um traço exagerado
    'lin': dict(
        idade=27, origem={'asian': .85, 'caucasian': .15}, musculo=.6, peso=.4,
        formas={
            'head/head-rectangular': .2, 'head/head-oval': .3, 'head/head-fat-decr': .5, 'head/head-scale-horiz-decr': .15,
            'nose/nose-hump-incr': .22, 'nose/nose-greek-incr': .3, 'nose/nose-width1-decr': .15, 'nose/nose-scale-depth-incr': .25, 'nose/nose-scale-vert-incr': .15, 'nose/nose-point-width-decr': .2,
            'mouth/mouth-scale-horiz-incr': .15, 'mouth/mouth-upperlip-volume-decr': .15, 'mouth/mouth-angles-down': .15, 'mouth/mouth-cupidsbow-incr': .2,
            'chin/chin-width-incr': .2, 'chin/chin-prominent-incr': .4, 'chin/chin-bones-incr': .6,
            'eyebrows/eyebrows-trans-down': .2, 'eyebrows/eyebrows-trans-forward': .15,
            **par('eyes/*-eye-bag-incr', .3, .4), **par('eyes/*-eye-height2-decr', .1, .18),
            **par('ears/*-ear-wing-incr', .15, .1), **par('cheek/*-cheek-bones-incr', .45, .4), **par('cheek/*-cheek-volume-decr', .65, .75), **par('cheek/*-cheek-inner-decr', .3),
            'asym/asym-mouth-1-l': .3, 'asym/asym-ear-1-l': .3, 'asym/asym-brown-2-r': .4, 'asym/asym-nose-3-l': .4, 'asym/asym-jaw-1-r': .3,
        },
        pele=dict(velho=.12, semente=9, torto=.5, tom=[.515, .365, .265], labio=[.37, .19, .15], fio=[.03, .026, .026], raiz=[.075, .06, .053], barba=.24, corado=.55, olheira=.38, cenho=1.1,
                  testa=7.93, entrada=.09, grossa=.95, firme=.05, sujo=.1, pintas=[(.36, 6.72, .016)],
                  cicatrizes=[dict(pts=[(-.5, 7.1), (-.44, 7.02), (-.4, 6.93)], larg=.007, cor=[.5, .34, .27], fundo=.35)]),
        olhos=dict(cor=[.10, .055, .028], borda=[.025, .016, .012], cansaco=.35),
        fios=dict(sobrancelha=['#1d1613', '#4a3c34'], cilio=['#15100d', '#2a201b'], cabelo=['#120f0e', '#3b312b'])),
}
