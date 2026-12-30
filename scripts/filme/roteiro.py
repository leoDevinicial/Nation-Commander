"""A linha do tempo do filme (docs/FILME.md): cortes, falas, silêncios, olhares e sons, na ordem em que acontecem. Quem monta e mistura é `montagem.py`.
A regra dos cortes: a câmera fica em quem está sofrendo a fala, não só em quem fala. Cada silêncio tem um motivo escrito ao lado."""


class Tempo:
    def __init__(s):
        s.t = 0.; s.cortes = []; s.falas = []; s.gestos = []; s.sons = []; s.lacos = []; s.preto = []; s.titulo = []

    def corte(s, tom, em=0., **k):
        s.cortes.append((s.t + em, tom, k)); return s

    def p(s, d):
        s.t += d; return s

    def f(s, voz, i, depois=.35, ganho=1., **k):
        """Fala: entra agora; o relógio anda até o fim dela e mais `depois` (negativo: o próximo atropela)."""
        d = s.F[voz]['falas'][i]; s.falas.append((s.t, voz, i, ganho, k)); s.t += d['fim'] - d['ini'] + depois; return s

    def g(s, quem, pose, dur, em=0., forca=1., sobe=.12, desce=.20):
        """Gesto: olhar (o0, o1), sobrancelha (s, t), pálpebra (b1). `quem`: a tomada."""
        s.gestos.append((s.t + em, quem, pose, dur, forca, sobe, desce)); return s

    def som(s, nome, ganho=1., em=0., pan=0.):
        s.sons.append((s.t + em, nome, ganho, pan)); return s

    def laco(s, nome, ini, fim, ganho, entra=.6, sai=.6):
        s.lacos.append((ini, fim, nome, ganho, entra, sai))


PISA_POCA = [.71, 1.33, 2.0]; PISA_CHEGA = [.21, .83, 1.50, 2.08, 2.79, 3.38, 4.08]  # o calcanhar no chão em `gesto.manca` (`python chegada.py veste` escreve os quadros); a direita, que manca, abre as duas listas


def tropa(T, ini, fim):
    """Os gritos do fundo entram nos vãos da conversa; em cima de fala, só muito baixos. Depois do tiro, silêncio."""
    fala = [(t, t + T.F[v]['falas'][i]['fim'] - T.F[v]['falas'][i]['ini']) for t, v, i, *_ in T.falas]; tiro = [t for t, n, *_ in T.sons if n.startswith('stg')]; ordem = [1, 5, 6, 4, 8, 3, 7, 0, 2]; t, k = ini, 0
    while t < fim - 2.:
        ocupa = lambda x: any(a < x + .9 and b > x for a, b in fala); livre = next((t + .1 * i for i in range(20) if not ocupa(t + .1 * i)), None); cheio = livre is None; t = t if cheio else livre; perto = any(-1.6 < t - q < 1.8 for q in tiro)
        if not perto:
            T.sons.append((t, f'grito{ordem[k % 9]}', .28 if cheio else .62, (-.6, .5, .2, -.3)[k % 4])); k % 2 and T.sons.append((t + .9, 'baque', .35, (.5, -.5)[k // 2 % 2])); k += 1
        t += 2.3 + .7 * (k % 3)


def filme(F):
    T = Tempo(); T.F = F; H, A, K, W, M, M0, K0, W0, R = 'henderson', 'alarcon', 'karl', 'wufei', 'amanda', 'amanda0', 'karl0', 'wufei0', 'rapaz'

    # ---------------- 0. preto: a torneira antes da imagem
    T.corte('preto').p(1.2).som('pingo', .9).p(1.5).som('pingo', .9).p(1.35); c0 = .3
    T.corte('torneira').p(3.40).corte('bacia').som('pingo', 1., .20).p(2.45)

    # ---------------- 1. a cozinha
    T.corte('coz-larga').p(.9).g('coz-larga', 'o0', 1.1).p(.6)
    T.f(M0, 0, .30); T.corte('coz-alarcon').g('coz-alarcon', 'o0', 1.0, .05).p(.85).f(A, 0, .45, sorri=.16, olhos=.3)  # ele bebe a mentira antes de dizer
    T.corte('coz-larga', -.15).f(M0, 1, .75, sorri=.4)
    T.corte('coz-alarcon', -.35).f(A, 1, .30, olhos=.25); T.g('coz-larga', 'cu', 1.4, -.7, .45).corte('coz-larga', -.9).p(.35).f(M0, 2, .55)
    T.corte('coz-alarcon', -.2).f(A, 2, .30, sorri=.30); T.corte('coz-perto').p(.25).f(M0, 3, 1.0, sorri=.5).g('coz-perto', 'o0', 1.0, -.45)
    T.som('fecho', .8).corte('med-aberto').p(2.3).g('coz-alarcon', 'cu', 2.2, -.7, .4).corte('coz-alarcon', -.35).f(A, 3, .55, sorri=.34)
    T.corte('coz-perto', -.35).f(M0, 4, .55).corte('coz-alarcon', -.25).g('coz-alarcon', 'o0', 1.0, -.2).p(.45).f(A, 4, .40, amolece=.35, olhos=.35)
    T.corte('coz-perto').g('coz-perto', 'du', 1.6, .2, .45).g('coz-perto', 'su', .5, 1.0, .18).p(1.35).f(M, 0, 1.5, sorri=.3)  # ela poderia dizer; ele também
    T.corte('coz-alarcon', -.95).p(.2).som('fecho', .8).corte('med-fechado').p(1.7)
    T.corte('coz-larga').g('coz-larga', 'du', 2.4, .1, .4).p(.55).f(M0, 5, 1.0).corte('coz-alarcon', -.45).g('coz-alarcon', 'o0', .9, .6).g('coz-alarcon', 'du', 2.2, .3, .5).g('coz-alarcon', 't', .7, 1.15, .28).p(1.9)
    # a despedida fica nela: ele só existe na voz e no passo que manca
    T.corte('coz-perto').som('roupa', .8, .0).g('coz-perto', 'd', 1.6, .5, .45).p(1.1).som('passo', .5, -.75).som('passo2', .5, -.12).f(A, 5, .75, .8)
    T.f(M, 1, .30, sorri=.75); T.g('coz-perto', 'c', .9, -.3, .55).g('coz-perto', 'd', 6., .65, .75).som('passo', .46, .2).som('passo2', .42, .84).som('passo', .36, 1.42).som('passo2', .30, 2.06).som('passo', .22, 2.64).som('trinco', .5, 3.05).som('passo2', .12, 3.55)
    T.g('coz-perto', 'fixo', 1.5, .1).g('coz-perto', 'o0', 6., 3.35).g('coz-perto', 'nod', 6., 3.4, 2.).g('coz-perto', 'ombro', .8, 2.5, .8).p(4.75).corte('coz-mao').p(3.0); c1 = T.t  # o café que ele não terminou

    # ---------------- a chegada
    x0 = T.t; T.corte('poca'); [T.som(('pedra2', 'pedra')[i % 2], (.75, .75)[i % 2], e) for i, e in enumerate(PISA_POCA)]; T.p(2.45)
    T.corte('chegada'); [T.som(('pedra2', 'pedra')[i % 2], .55 * (1 - .05 * i), e) for i, e in enumerate(PISA_CHEGA)]; T.p(4.6); x1 = T.t

    # ---------------- 2. o QG
    q0 = T.t
    T.corte('qg-larga').som('carimbo', .8, .35).p(1.5).f(H, 0, .22).f(R, 0, .30, .8).f(H, 1, .30).f(R, 1, 1.0, .8)  # o olhar sobe da ficha
    T.g('qg-larga', 'o0', 6., -.7).f(H, 2, .95)
    T.corte('qg-alarcon', -.7).som('passo', .5, -.55).som('passo2', .5, .1).som('passo', .5, .62).p(1.3)
    T.corte('qg-henderson', -.05).g('qg-henderson', 'o0', 1.5, -.2).p(.1).f(H, 3, .30, seco=.4).corte('qg-alarcon', -.2).f(A, 6, .28, olhos=.2)
    T.corte('qg-henderson', -.1).f(H, 4, .30).corte('qg-alarcon', -.15).p(.35).f(A, 7, .85, sorri=.10, olhos=.3)
    T.corte('qg-henderson', -.55).f(H, 5, .40).corte('qg-alarcon', -.2).f(A, 8, .75, amolece=.25)
    T.corte('qg-henderson', -.35).g('qg-henderson', 'o0', 1.4, -.1).f(H, 6, .55).corte('qg-alarcon', -.45).p(.45).f(A, 9, .40, amolece=.35, olhos=.4)
    T.corte('qg-henderson', -.2).f(H, 7, .30).corte('qg-alarcon', -.1).f(A, 10, .8, sorri=.16)
    T.corte('qg-henderson', -.45).g('qg-henderson', 'o1', .9, -.1).f(H, 8, .5).corte('qg-alarcon', -.7).p(.3).g('qg-alarcon', 'cu', 2.6, .2, .35).g('qg-alarcon', 'o0', 3.0).p(.9)
    T.corte('qg-larga', rosto='o0').p(2.0).corte('qg-henderson', -.0).f(H, 9, .55, seco=.3).corte('qg-alarcon', -.3).g('qg-alarcon', 'o0', 1.2, -.3).p(.3).f(A, 11, .75)
    # SeaMan
    t = T.t; T.corte('qg-henderson', -.35).g('qg-henderson', 'o1', 2.4, .1).corte('bronze-seaman', 3.3).corte('qg-henderson', 7.6).f(H, 10, .85); T.corte('qg-alarcon', -.95).p(.35).f(A, 12, .50, olhos=.3)
    T.corte('qg-henderson', -.25, perto=1.16).f(H, 11, 1.1); T.corte('bronze-seaman', -.55).p(.8)
    # Fire Knight
    T.corte('qg-henderson', -.05).g('qg-henderson', 'o1', 1.6, .1).corte('bronze-knight', 3.1).corte('qg-henderson', 7.3).f(H, 12, .75); T.corte('qg-alarcon', -.6).p(.15).f(A, 13, .55)
    T.corte('qg-henderson', -.3, perto=1.16).f(H, 13, .9).corte('qg-alarcon', -.7).p(.2).f(A, 14, .45, olhos=.25)
    T.corte('qg-henderson', -.2).g('qg-henderson', 't', .9, .1, .5).f(H, 14, .30).corte('qg-alarcon', -.15).f(A, 15, 1.0)
    # Commander Chad
    T.corte('qg-henderson', -.75).g('qg-henderson', 'o1', 1.6, .2).corte('bronze-chad', .5).f(H, 15, .45).corte('qg-alarcon', -.1).f(A, 16, .5)
    T.corte('qg-henderson', -.25, perto=1.10).f(H, 16, 1.15, seco=.3).corte('bronze-chad', -.55).p(1.1).corte('qg-alarcon', -.2).f(A, 17, .45, amolece=.35)
    T.corte('qg-henderson', -.2).f(H, 17, 1.2, amolece=.5).corte('qg-henderson', -.0).g('qg-henderson', 'o0', 2.2, -.2).f(H, 18, .8)
    T.corte('qg-larga', -.35).som('passo', .55).som('passo2', .55, .62).som('passo', .5, 1.12).som('passo2', .5, 1.74).som('passo', .45, 2.24).som('passo2', .4, 2.86).g('qg-larga', 'o0', 7., .9).p(2.9)  # o passo manco: ele ouve antes de lembrar
    T.corte('qg-henderson').g('qg-henderson', 't', 1.2, .2, .45).g('qg-henderson', 'su', .9, .75, .30).g('qg-henderson', 'du', 1.0, 1.1, .22).p(1.5).f(H, 19, .45).corte('qg-alarcon', -.2).f(A, 18, 1.1)
    T.corte('qg-henderson', -.8, perto=1.18).p(.4).g('qg-henderson', 'cu', 2.2, .3, .22).f(H, 20, 1.0, .95).f(H, 21, .55).corte('qg-alarcon', -.3).f(A, 19, .7)
    T.corte('qg-henderson', -.4, perto=1.18).f(H, 22, .45, seco=.4).corte('qg-alarcon', -.35, perto=1.16).f(A, 20, .7, sorri=.12, olhos=.3).corte('qg-henderson', -.35, perto=1.18).f(H, 23, .35).corte('qg-alarcon', -.15, perto=1.18).p(.3).f(A, 21, 1.0)
    T.corte('qg-henderson', -.6, perto=1.20).p(1.5).g('qg-henderson', 'o0', 3., -.35).f(H, 24, .10).corte('carimbo').som('carimbo', .9, .47).p(1.55); q1 = T.t

    # ---------------- 3. o caminhão
    c = T.t; T.corte('cam-alarcon', entra=.5).p(2.4).corte('cam-karl', -.4).p(.3).f(K0, 0, .55).corte('cam-alarcon', -.2).f(A, 22, .45, sorri=.22)
    T.corte('cam-karl', -.2).f(K0, 1, 1.5, sorri=.3).f(K0, 2, .40).g('cam-alarcon', 'cu', 1.6, -.5, .4).corte('cam-alarcon', -.2).f(A, 23, .35, olhos=.35).corte('cam-karl', -.1).f(K0, 3, 1.2, sorri=.2)
    T.corte('cam-alarcon', -.95).f(A, 24, .55, amolece=.2, olhos=.3).corte('cam-karl', -.35).g('cam-karl', 'o0', 1.3, .5).f(K0, 4, .8).corte('cam-alarcon', -.45).p(.3).corte('cam-karl').f(K0, 5, .45)
    T.corte('cam-alarcon', -.25).f(A, 25, .55, sorri=.18).corte('cam-karl', -.3).g('cam-karl', 'o0', .9, -.2).f(K0, 6, 1.5).f(K0, 7, 1.9)  # a graça acaba aqui
    T.corte('cam-alarcon', -.95).g('cam-alarcon', 'du', 1.8, -.9, .35).g('cam-alarcon', 'o0', 2., -.5).p(.5).som('fecho', .8).corte('med-aberto', frio=1).p(2.2)
    T.corte('cam-karl', -.05).g('cam-karl', 'o0', 1.6, -.05).f(K, 0, .55, sorri=.5).corte('cam-alarcon', -.3).f(A, 26, .50, sorri=.38).corte('cam-karl', -.2).f(K, 1, .35).corte('cam-alarcon', -.1).f(A, 27, .75, sorri=.30)
    T.corte('cam-karl', -.45).f(K, 2, .55, sorri=.5).corte('cam-alarcon', -.25).f(A, 28, 1.5, sorri=.46)
    T.corte('cam-karl', -.6).f(K, 3, .55).corte('cam-alarcon', -.3).p(.55).f(A, 29, 1.2, dor=.30).corte('cam-karl', -.9).g('cam-karl', 'o0', 1.6, -.4).g('cam-karl', 'cu', 1.1, -.6, .4).g('cam-karl', 'du', 2.4, .2, .5).p(1.7)
    T.som('fecho', .8).corte('med-fechado', frio=1).p(1.3).corte('cam-karl').som('freio', .5, .2).p(1.6); cf = T.t

    # ---------------- 4. o pátio
    y = T.t; T.corte('pat-larga'); [T.som(('pedra', 'pedra2')[i % 2], .5 - .03 * i, .2 + .54 * i) for i in range(5)]; T.som('grito0', 1., .15, -.5).som('grito3', .8, 1.55, .6).som('baque', 1., 1.3, -.4).som('grito7', .7, 2.2, .3).p(2.9)
    T.som('grito2', .55, .3, -.5).som('baque', .8, 1.7, .5); T.corte('arma').som('mao', .5, .78).p(2.2).corte('pat-karl', -.0).p(.5).f(K, 5, .9, sorri=.2).corte('pat-alarcon', -.6).g('pat-alarcon', 'o0', 1.1, -.4).p(.9)
    T.corte('pat-karl', -.05).f(K, 6, .45).corte('pat-alarcon', -.2).g('pat-alarcon', 'o0', 1.6, -.1).f(A, 30, .7, amolece=.2).corte('pat-karl', -.35).f(K, 7, 1.3).corte('maos-arma', -2.05).som('mao', .4, -1.85)
    T.corte('pat-alarcon', -.10).p(.4).som('stg', 1.).g('pat-alarcon', 'b2', .06, .02).p(.62).som('stg2', 1.).g('pat-alarcon', 'b2', .05, .02).p(1.75).som('stg3', 1.).p(1.6)  # dois, pausa, um
    T.f(A, 31, .60, ergue=.18, olhos=.3).corte('pat-karl', -.25).f(K, 8, 1.1, sorri=.4)
    T.corte('pat-alarcon', -.45).f(H, 25, .55, .55).corte('pat-karl', -.9).p(.3).f(K, 9, 1.3).f(K, 10, .7, sorri=.4).corte('pat-alarcon', -.4).p(1.9); yf = T.t; tropa(T, y + 5.1, yf)

    # ---------------- 5. o rádio
    r = T.t; T.corte('rad-wufei').som('chave', .5, .3).p(.9).f(W0, 0, .65).corte('rad-alarcon', -.35).f(A, 32, .30).corte('rad-wufei', -.1).f(W0, 1, .35).f(W0, 2, .8)
    T.corte('rad-alarcon', -.45).p(.5).f(A, 33, .75).corte('rad-wufei', -.35).g('rad-wufei', 'o0', 1.6, -.2).f(W0, 3, .25).f(W0, 4, .7)
    T.corte('rad-alarcon', -.35).g('rad-alarcon', 'o0', 1.2, 0).p(.35).f(A, 34, .8).corte('rad-wufei', -.4).f(W0, 5, .6).f(W0, 6, 1.0, sorri=.3)
    T.corte('rad-henderson', -.6).p(.1).f(H, 26, 1.5, seco=.4).corte('rad-alarcon', -.8).p(1.3).som('passo', .35).p(1.4); rf = T.t

    # ---------------- 6. a frente
    n = T.t; T.corte('ponte', entra=.8).p(3.4).corte('fre-alarcon', -.0).g('fre-alarcon', 'o1', 1.6, .9).som('chiado', .5, 1.3).p(1.9).f(W0, 7, .35, .62).f(W0, 8, .55, .62).f(A, 35, .45).f(W0, 9, .45, .62).f(W0, 10, .75, .62)
    T.g('fre-alarcon', 'o0', 1.4).som('fecho', .6, .3).corte('med-molhado', .5).p(3.0).corte('fre-alarcon', -.2).f(A, 36, 1.7)
    tiro = T.t; T.g('fre-alarcon', 'o1', 8., .15, sobe=.05).som('stg-longe', 1., 0).som('stg-longe', .95, .62).corte('ponte', .30, tiros=[.32, 2.37]).p(2.37 + .30).som('stg-longe', .9, -.30).p(1.3)  # Ruth, sou eu
    T.corte('fre-alarcon', perto=1.16).g('fre-alarcon', 's', 2.2, 0, .5).p(1.1).f(A, 37, 1.6).g('fre-alarcon', 'o0', 1.0, -1.1).f(A, 38, .55).f(W0, 11, 1.0, .62).som('fecho', .8, -.35)
    T.corte('fre-vazia', -.2).p(1.9).f(W0, 12, 1.5, .62); nf = T.t

    # ---------------- 7. o abrigo
    a = T.t; T.corte('abr-wufei').p(.8).f(W, 0, .8).corte('abr-henderson', -.55).g('abr-henderson', 'o0', 7., .2).p(.5).f(H, 27, .45).corte('abr-wufei', -.2).f(W, 1, .7)
    T.corte('abr-henderson', -.45).f(H, 28, .35).corte('abr-wufei', -.1).f(W, 2, 1.5)
    T.corte('abr-henderson', -.95).p(1.1).f(H, 29, 1.5, amolece=.6).corte('abr-wufei', -.8).f(W, 3, 1.2).corte('abr-henderson', -.8).p(1.0).f(W, 4, 1.0).corte('abr-wufei', -.45).f(W, 5, 1.5)
    T.corte('abr-henderson', -1.1, perto=1.12).som('stg-longe', .62, 0).som('stg-longe', .60, .62).som('stg-longe', .58, 2.67).g('abr-henderson', 'o1', 9., .12, sobe=.05).g('abr-henderson', 's', 5., .6, .7).p(4.2).f(W, 6, 1.15)
    T.g('abr-henderson', 'm1n', .8, -.42, .8, .3); T.corte('preto', -.12); af = T.t

    # ---------------- 8. a cozinha, sem ninguém
    T.p(1.5); z = T.t; T.corte('borracha', entra=.7).p(1.4).som('pingo', .9).p(.62).som('pingo', .9).corte('torneira', .6).p(2.05).som('pingo', 1.).p(1.35)
    T.corte('preto'); zf = T.t; T.titulo.append((T.t + 1.3, T.t + 7.2, 'NATIONS COMMANDER', 'THE NEXT ORDER')); T.som('tema', .5, .9); T.p(9.2); T.corte('preto')

    L = T.laco; L('quarto', c0, c1 + .3, .5); L('chuva-leve', c0, c1 + .1, .15); L('chuva', x0 - .25, x1 + .15, .42, .5, .25); L('chuva-leve', q0 - .1, q1 + .1, .10); L('escritorio', q0 - .4, q1 + .1, .16); L('quarto', q0 - .4, q1, .6); L('caminhao', c - .5, cf + .4, 1., .7, .5); L('correria', y - .2, y + 5.0, .9, .3, .8); L('correria', y + 4.6, yf + .2, .42, .8, .8); L('vento', y, yf + .3, .22); L('patio-longe', y, yf, .12); L('chuva-leve', r - .2, rf, .22); L('zumbido', r - .2, rf, .07)
    L('chuva', n - .8, nf + .15, .34, 1.4, .05); L('vento', n, nf, .13); L('chuva-leve', a, af, .30, .1, .02); L('zumbido', a, af, .06, .1, .02); L('chuva-leve', z - .6, zf, .10); L('quarto', z - .6, zf, .5)
    for t, g in ((n + 1.2, .5), (n + 9., .35), (n + 17., .42), (a + 5., .22), (a + 16., .2)):
        T.sons.append((t, 'canhoes', g, -.2))
    for t, g in ((n + 5.2, .35), (r + 9., .16)):
        T.sons.append((t, 'trovao', g, .3))
    T.fim = T.t; return T
