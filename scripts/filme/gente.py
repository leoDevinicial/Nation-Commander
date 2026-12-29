"""Monta e guarda as pessoas do filme. Uso: python gente.py henderson|alarcon|alarcon-civil|alarcon-frente|wufei [pixels da pele]"""
import os, sys
import numpy as np
import bpy
import pessoa as _caminhos  # põe scripts/rostos no caminho
import cabelos, fardas, roupa
from elenco import ELENCO
from pessoa import CABECA, CACHE, CORPO, V, pessoa, simples


def malha_cabeca(X):
    q = np.array([tuple(i for i, _ in f) for f, c in zip(CORPO, CABECA) if c]); tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); usa = np.unique(tri); de = np.zeros(len(X), int); de[usa] = np.arange(len(usa)); return X[usa], V[usa], de[tri]


def na_cabeca(quem, pai, molhado=0.):
    """Capacete do Alarcón ou fone do Wùfēi: as peças da farda da abertura que vão na cabeça."""
    antes = set(bpy.data.objects); _, L = fardas.vestir(quem)
    for o in set(bpy.data.objects) - antes:
        bpy.data.objects.remove(o)
    from cozinha import mat
    M = {'aco': mat('aco', (.050, .055, .036), .42 - .2 * molhado, .25, .03, 7., .5, .3 * molhado), 'couro': mat('couro', (.045, .024, .013), .5, rel=.03, esc=12.), 'preto': mat('baquelite', (.014, .014, .015), .28, rel=.005, esc=4.), 'latao': mat('latao', (.30, .22, .11), .35, 1.), 'trico': None}
    for p in L:
        if p.grupo == 'cabeca' and M.get(p.mat):
            roupa.peca('cab-' + p.nome, (p.V, p.F), M[p.mat], pai)
    bpy.context.scene.frame_set(1)


def monta(q, px=2048):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if q == 'henderson':
        P = ELENCO['henderson']; e, X = pessoa(q, P, px, veste=lambda X, p: roupa.farda(X, p, (.070, .069, .054), (.30, .275, .21), alca=False, gravata=(.050, .046, .030)), olhar=(2.4, -.9, 10), cabelo=cabelos.grisalho); cabelos.bigode(q, P, X=malha_cabeca(X)[0], N0=malha_cabeca(X)[1], tri=malha_cabeca(X)[2], eixo=e)
    elif q.startswith('alarcon'):
        P = ELENCO['alarcon']; frente = q.endswith('frente'); civil = q.endswith('civil')
        veste = (lambda X, p: roupa.farda(X, p, (.052, .040, .030), (.24, .225, .19), civil=True)) if civil else (lambda X, p: roupa.farda(X, p, (.050, .049, .032) if frente else (.088, .086, .058)))
        e, X = pessoa('alarcon', P, px, veste=veste, olhar=(-2.4, -.3, 10), cabelo=None if frente else cabelos.rente, molhado=.8 if frente else 0.); cabelos.barba('alarcon', P, *malha_cabeca(X), e)
        if frente:
            na_cabeca('moreno', e, 1.)
    else:
        P = ELENCO['wufei']; e, X = pessoa('wufei', P, px, veste=lambda X, p: roupa.farda(X, p, (.125, .108, .070), (.115, .105, .080), alca=False), olhar=(2.2, -.2, 10), cabelo=cabelos.quartel); na_cabeca('lin', e)
    bpy.ops.wm.save_as_mainfile(filepath=f'{CACHE}/{q}.blend'); print('montou', q, flush=True)


if __name__ == '__main__':
    monta(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 2048)
