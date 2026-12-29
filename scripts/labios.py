#!/usr/bin/env python3
"""Boca das pessoas da abertura (29/12, docs/AJUDANTE_DE_ORDENS.md): acha em cada gravação da abertura quando sai cada som.

A fala de cada clipe está escrita aqui em sons (não em letras). O programa casa essa lista com o áudio: cada som tem um retrato aproximado
(força, chiado, grave, abertura) e uma duração usual, e a melhor divisão do tempo sai por programação dinâmica. Uma segunda opinião puxa o
resultado: o espeak-ng fala a mesma frase dizendo quando sai cada som, e as duas vozes são casadas quadro a quadro. Trocar uma gravação
(`scripts/abertura-vozes.py`) pede rodar de novo. Escreve src/game/render/aide/lips.ts.
Uso: apt-get install espeak-ng && python3 scripts/labios.py [--ver]

Sons: a A(ã) e E(é, ẽ) i I(ĩ) o O(ó) u y(u francês) 2(eu francês) | m, p = p b, f v, t = t d, n = n l, s = s z, S = ch j, k = k g h, r, T = th, w, j = i curto
"""
import ctypes as C, json, re, subprocess, sys
import numpy as np

SR, HOP = 24000, 0.01
SAY = {
    'pt': {
        'abertura-bemvindo': 'komAntAtSi | peInvIntu | Esta E sua nasAw',
        'abertura-guerra': 'teklararAw kEra kOntra nOs',
        'abertura-patrulha': 'atesAw | patruna inimika si aprosimAntu',
        'abertura-atacar': 'selesjoni as suas trOpas i kniki kow u potAw tSirejtu nu inimiku para atakar',
        'abertura-eliminada': 'patruna eniminata | pow trapanu komAntAtSi',
        'abertura-camera': 'mOva a kAmera | tapniu | a | Esi | te | nu teknatu | ow ahastSi kow u tetu',
        'abertura-reforcos': 'akOra trejni tuas IfAntarias',
        'abertura-ataque': 'komAntAtSi | istAmos sop ataki',
        'abertura-vitoria': 'vitOria | vose Sa sapi u esesjaw',
        'abertura-pronto': 'unitatSi prOta para u kOpatSi | as OrtAjs komAntAtSi',
    },
    'en': {
        'abertura-bemvindo': 'welkOm | komAntr | Tis is jor nejSn',
        'abertura-guerra': 'wor has pin teknert On As',
        'abertura-patrulha': 'atenSon | enemi patrol aprowtSin',
        'abertura-atacar': 'selekt jor trups | Ant rajtknik Ti enemi tu atak',
        'abertura-eliminada': 'patrol enimineitet | kut work komAntr',
        'abertura-camera': 'muv Ta kamera | tapolju | ej | Es | ti | On Ta kipord | or trak wiT wOn finkr',
        'abertura-reforcos': 'naw trejn tu infAntri',
        'abertura-ataque': 'komAntr | wir Antr atak',
        'abertura-vitoria': 'viktori | ju naw now Ti esenSals',
        'abertura-pronto': 'junit reti for akSn | awejtin Orters',
    },
    'es': {
        'abertura-bemvindo': 'pjenvenito | komAntAnte | esta es su nasjon',
        'abertura-guerra': 'nos an teknarato na kera',
        'abertura-patrulha': 'atensjon | patruna enemika aserkAntose',
        'abertura-atacar': 'seneksjone sus tropas | i aka knik teretSo en en enemiko para atakar',
        'abertura-eliminada': 'patruna eniminata | pwen trapako komAntAnte',
        'abertura-camera': 'mweva na kamara | uvetopne | a | ese | te | en en teknato | o araste kon un teto',
        'abertura-reforcos': 'aora entrene tos infAnterias',
        'abertura-ataque': 'komAntAnte | nos atakan',
        'abertura-vitoria': 'viktorja | ja sape no esensjan',
        'abertura-pronto': 'unitat nista para en kOpate | a sus Ortenes komAntAnte',
    },
    'fr': {
        'abertura-bemvindo': 'pjEvny | komAntA | vwasi votr nasjO',
        'abertura-patrulha': 'atAsjO | patruj enemi A aprOS',
        'abertura-atacar': 'seneksjone vo trup | e fEt E knik trwa syr nenemi pur atake',
        'abertura-eliminada': 'patruj enimine | po travaj komAntA',
        'abertura-guerra': 'O nu sa teknare na ker',
        'abertura-camera': 'tepnase na kamera | tuplave | a | Es | te | o knavje | u fEt nise E twa',
        'abertura-reforcos': 'mEtnA | forme t2 fAtasE',
        'abertura-ataque': 'komAntA | nu som atake',
        'abertura-vitoria': 'viktwar | vu kOnese mEtnA nesAsjEn',
        'abertura-pronto': 'trup A posisjO | a vo sOrtr komAntA',
    },
}
# as mesmas falas em letras, para o espeak-ng
TEXT = {
    'pt': {'abertura-bemvindo': 'Comandante, bem-vindo. Esta é sua nação.', 'abertura-guerra': 'Declararam guerra contra nós!', 'abertura-patrulha': 'Atenção! Patrulha inimiga se aproximando.', 'abertura-atacar': 'Selecione as suas tropas e clique com o botão direito no inimigo para atacar.', 'abertura-eliminada': 'Patrulha eliminada. Bom trabalho, comandante!', 'abertura-camera': 'Mova a câmera: W, A, S, D no teclado, ou arraste com o dedo.', 'abertura-reforcos': 'Agora, treine duas infantarias.', 'abertura-ataque': 'Comandante, estamos sob ataque!', 'abertura-vitoria': 'Vitória! Você já sabe o essencial.', 'abertura-pronto': 'Unidade pronta para o combate. Às ordens, comandante.'},
    'en': {'abertura-bemvindo': 'Welcome, Commander. This is your nation.', 'abertura-guerra': 'War has been declared on us!', 'abertura-patrulha': 'Attention! Enemy patrol approaching.', 'abertura-atacar': 'Select your troops and right-click the enemy to attack.', 'abertura-eliminada': 'Patrol eliminated. Good work, Commander!', 'abertura-camera': 'Move the camera: W, A, S, D on the keyboard, or drag with one finger.', 'abertura-reforcos': 'Now, train two infantry.', 'abertura-ataque': "Commander, we're under attack!", 'abertura-vitoria': 'Victory! You now know the essentials.', 'abertura-pronto': 'Unit ready for action. Awaiting orders.'},
    'es': {'abertura-bemvindo': 'Bienvenido, comandante. Esta es su nación.', 'abertura-guerra': '¡Nos han declarado la guerra!', 'abertura-patrulha': '¡Atención! Patrulla enemiga acercándose.', 'abertura-atacar': 'Seleccione sus tropas y haga clic derecho en el enemigo para atacar.', 'abertura-eliminada': 'Patrulla eliminada. ¡Buen trabajo, comandante!', 'abertura-camera': 'Mueva la cámara: W, A, S, D en el teclado, o arrastre con un dedo.', 'abertura-reforcos': 'Ahora, entrene dos infanterías.', 'abertura-ataque': '¡Comandante, nos atacan!', 'abertura-vitoria': '¡Victoria! Ya sabe lo esencial.', 'abertura-pronto': 'Unidad lista para el combate. A sus órdenes, comandante.'},
    'fr': {'abertura-bemvindo': 'Bienvenue, commandant. Voici votre nation.', 'abertura-patrulha': 'Attention ! Patrouille ennemie en approche.', 'abertura-atacar': 'Sélectionnez vos troupes et faites un clic droit sur l’ennemi pour attaquer.', 'abertura-eliminada': 'Patrouille éliminée. Beau travail, commandant !', 'abertura-guerra': 'On nous a déclaré la guerre !', 'abertura-camera': 'Déplacez la caméra : W, A, S, D au clavier, ou faites glisser un doigt.', 'abertura-reforcos': 'Maintenant, formez deux fantassins.', 'abertura-ataque': 'Commandant, nous sommes attaqués !', 'abertura-vitoria': 'Victoire ! Vous connaissez maintenant l’essentiel.', 'abertura-pronto': 'Troupe en position. À vos ordres, commandant.'},
}
VOICE = {'pt': 'pt-br', 'en': 'en-us', 'es': 'es-419', 'fr': 'fr-fr'}
VOWELS = 'aAeEiIoOuUy2'
# força (0 a 1), chiado (0 a 1), grave (0 a 1), agudo da vogal (0 = u, 1 = i); None não conta
LOOK = {
    'a': (0.95, 0.1, 0.35, 0.45), 'A': (0.9, 0.1, 0.5, 0.45), 'e': (0.9, 0.15, 0.6, 0.75), 'E': (0.92, 0.15, 0.45, 0.68), 'i': (0.8, 0.25, 0.75, 1.0), 'I': (0.8, 0.2, 0.8, 0.9),
    'o': (0.9, 0.05, 0.6, 0.15), 'O': (0.95, 0.05, 0.4, 0.25), 'u': (0.8, 0.05, 0.85, 0.08), 'U': (0.8, 0.05, 0.85, 0.08), 'y': (0.8, 0.15, 0.8, 0.7), '2': (0.85, 0.1, 0.65, 0.4),
    'm': (0.6, 0.0, 0.95, None), 'p': (0.3, 0.1, 0.7, None), 'f': (0.4, 0.55, 0.4, None), 't': (0.4, 0.35, 0.6, None), 'n': (0.65, 0.05, 0.9, None), 's': (0.5, 1.0, 0.05, None),
    'S': (0.6, 0.85, 0.05, None), 'k': (0.4, 0.3, 0.5, None), 'r': (0.65, 0.2, 0.6, None), 'v': (0.55, 0.15, 0.8, None), 'T': (0.45, 0.4, 0.6, None), 'w': (0.75, 0.05, 0.8, 0.08), 'j': (0.75, 0.2, 0.8, 0.95), '|': (0.0, 0.2, 0.4, None),
}
# quanto a voz passa pela boca aberta (faixa de 450 a 1300 Hz) em cada som: fechado, a faixa some
OPEN = dict(zip('aAEeiIOo2uUymptnkrwjfvTsS|', (1, 0.85, 0.9, 0.62, 0.35, 0.42, 0.95, 0.7, 0.6, 0.4, 0.45, 0.3, 0.15, 0.0, 0.12, 0.25, 0.18, 0.5, 0.45, 0.4, 0.05, 0.3, 0.1, 0.0, 0.05, 0.0)))
DUR = {'v': (0.095, 0.045), 'c': (0.065, 0.03), 'p': (0.07, 0.03), 's': (0.09, 0.035), '|': (0.3, 0.4)}


def features(path: str):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32)
    n, h = 512, int(HOP * SR)
    pad = np.concatenate([np.zeros(n // 2), x, np.zeros(n)])
    T = len(x) // h
    S = np.abs(np.fft.rfft(np.stack([pad[i * h : i * h + n] for i in range(T)]) * np.hanning(n))) ** 2 + 1e-10
    f = np.fft.rfftfreq(n, 1 / SR)
    tot = S.sum(1)
    db = 10 * np.log10(tot)
    db = np.maximum(db, db.max() - 50)
    force = np.clip((db - (db.max() - 38)) / 34, 0, 1)
    band = lambda a, b: S[:, (f >= a) & (f < b)].sum(1)
    hiss = np.clip(band(3500, 11000) / tot * 1.6, 0, 1)
    low = np.clip(band(0, 500) / tot, 0, 1)
    m = (f > 750) & (f < 3000)
    cen = (S[:, m] * f[m]).sum(1) / S[:, m].sum(1)
    sharp = np.clip((cen - 1000) / 1100, 0, 1)
    o = 10 * np.log10(band(450, 1300))
    # comparada com a sílaba forte vizinha: no fim da frase a voz baixa, mas a boca segue articulando
    top = np.percentile(o, 97)
    near = np.array([o[max(0, i - 45) : i + 46].max() for i in range(T)])
    opened = np.clip((o - (np.clip(near, top - 12, top) - 28)) / 28, 0, 1)
    return np.stack([force, hiss, low, sharp, opened], 1), len(x) / SR, x


class Event(C.Structure):
    _fields_ = [('type', C.c_int), ('uid', C.c_uint), ('text', C.c_int), ('len', C.c_int), ('ms', C.c_int), ('sample', C.c_int), ('user', C.c_void_p), ('id', C.c_char * 8)]


class Espeak:
    """A frase falada pelo espeak-ng, com o segundo de cada som."""

    def __init__(self) -> None:
        self.lib = C.CDLL('libespeak-ng.so.1')
        self.sr = self.lib.espeak_Initialize(2, 500, None, 1)
        self.wave, self.sounds = [], []
        kind = C.CFUNCTYPE(C.c_int, C.POINTER(C.c_short), C.c_int, C.POINTER(Event))

        def got(w, n, e) -> int:
            if w and n:
                self.wave.append(np.ctypeslib.as_array(w, (n,)).copy())
            i = 0
            while e[i].type:
                if e[i].type == 7:
                    self.sounds.append((e[i].ms / 1000, bytes(e[i].id).split(b'\0')[0].decode('utf8', 'ignore')))
                i += 1
            return 0

        self.keep = kind(got)
        self.lib.espeak_SetSynthCallback(self.keep)

    def say(self, lang: str, text: str):
        self.wave.clear(), self.sounds.clear()
        self.lib.espeak_SetVoiceByName(VOICE[lang].encode())
        b = text.encode()
        self.lib.espeak_Synth(b, len(b) + 1, 0, 0, 0, 1, None, None)
        self.lib.espeak_Synchronize()
        return np.concatenate(self.wave).astype(float) / 32768, list(self.sounds)


def timbre(x: np.ndarray, sr: int) -> np.ndarray:
    """Timbre por quadro de 10 ms (cepstro mel), normalizado: compara vozes diferentes."""
    n, h, N = int(0.025 * sr), int(HOP * sr), 1024
    x = np.append(x[0], x[1:] - 0.95 * x[:-1])
    P = np.abs(np.fft.rfft(np.stack([x[i * h : i * h + n] for i in range((len(x) - n) // h)]) * np.hanning(n), N)) ** 2
    m = lambda q: 2595 * np.log10(1 + q / 700)
    f, e = m(np.fft.rfftfreq(N, 1 / sr)), np.linspace(m(100), m(7000), 27)
    B = np.stack([np.clip(np.minimum((f - e[i]) / (e[i + 1] - e[i]), (e[i + 2] - f) / (e[i + 2] - e[i + 1])), 0, None) for i in range(25)])
    c = np.log(P @ B.T + 1e-7 * P.max()) @ np.cos(np.pi / 25 * (np.arange(25) + 0.5)[:, None] * np.arange(13)[None])
    c = (c - c.mean(0)) / c.std(0)
    c[:, 0] *= 1.5
    d = np.gradient(c, axis=0)
    return np.hstack([c, d / d.std(0) * 0.6])


def same(p: str, q: str) -> float:
    """Quanto o nosso som `p` e o do espeak `q` diferem (0 a 1)."""
    if p == '|' or q.startswith('_'):
        return 0.0 if p == '|' and q.startswith('_') else 1.0
    groups = [('m', 'm'), ('p', 'pbBβ'), ('fv', 'fv'), ('n', 'nNlLɲŋ'), ('t', 'tdDTð'), ('sS', 'szSZʃʒC'), ('k', 'kgxhQɣ'), ('r', 'r*Rʁ'), ('wuU', 'wuU'), ('jiIy', 'jiIyY'), ('aA', 'aAV@&3'), ('eE2', 'eE@2WY'), ('oO', 'oO0'), ('T', 'TDðθ')]
    if any(p in a and q[0] in b for a, b in groups):
        return 0.0
    vowel = lambda c: c in 'aAeEiIoOuUyY2@&03VW'
    return 0.45 if vowel(p) == vowel(q[0]) else 1.0


def hint(P: list[str], x: np.ndarray, voice: np.ndarray, sr: int, sounds) -> list[float | None]:
    """Quando cada som de `P` começa na gravação, segundo o espeak."""
    A, B = timbre(x.astype(float), SR), timbre(voice, sr)
    D = np.sqrt(((A[:, None] - B[None]) ** 2).sum(2))
    n, m = D.shape
    G = np.full((n + 1, m + 1), 1e9)
    G[0, 0] = 0
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            G[i, j] = D[i - 1, j - 1] + min(G[i - 1, j - 1], G[i - 1, j] + 2, G[i, j - 1] + 2)
    i, j, pair = n, m, {}
    while i > 0 and j > 0:
        pair.setdefault(j - 1, []).append(i - 1)
        k = int(np.argmin([G[i - 1, j - 1], G[i - 1, j] + 2, G[i, j - 1] + 2]))
        i, j = (i - 1, j - 1) if k == 0 else (i - 1, j) if k == 1 else (i, j - 1)
    when = lambda s: float(np.median(pair[min(pair, key=lambda q: abs(q - s / HOP))])) * HOP
    Q = [(t, q) for t, q in sounds if q]
    E = np.zeros((len(P) + 1, len(Q) + 1))
    E[:, 0], E[0] = np.arange(len(P) + 1) * 0.7, np.arange(len(Q) + 1) * 0.7
    for a in range(1, len(P) + 1):
        for b in range(1, len(Q) + 1):
            E[a, b] = min(E[a - 1, b - 1] + same(P[a - 1], Q[b - 1][1]), E[a - 1, b] + 0.7, E[a, b - 1] + 0.7)
    out: list[float | None] = [None] * len(P)
    a, b = len(P), len(Q)
    while a and b:
        c = same(P[a - 1], Q[b - 1][1])
        if E[a, b] == E[a - 1, b - 1] + c:
            if c < 0.5 and P[a - 1] != '|':
                out[a - 1] = when(Q[b - 1][0])
            a, b = a - 1, b - 1
        elif E[a, b] == E[a - 1, b] + 0.7:
            a -= 1
        else:
            b -= 1
    return out


def sounds_of(phones: str) -> list[str]:
    phones = phones.replace('l', 'n').replace('h', 'k').replace('d', 't').replace('z', 's')
    return ['|'] + [c for c in re.sub(r'\s*\|\s*', '|', phones).replace(' ', '')] + ['|']


KNOWN = json.load(open('scripts/abertura-palavras.json'))


def words_of(phones: str, starts: list[float] | None) -> dict[int, float]:
    """Posição do primeiro som de cada palavra e o segundo em que ela começa, quando a gravação veio com isso."""
    if not starts:
        return {}
    out, i, k = {}, 1, 0
    for word in phones.split():
        if word != '|':
            out[i] = starts[k]
            k += 1
        i += len(word)
    assert k == len(starts), (phones, k, len(starts))
    return out


def align(P: list[str], F: np.ndarray, near: list[float | None], first: dict[int, float]) -> list[tuple[str, float, float]]:
    T, W = len(F), np.array([3.0, 2.2, 0.8, 1.3])
    cost = np.zeros((len(P), T))
    for i, p in enumerate(P):
        for k, v in enumerate(LOOK[p]):
            if v is not None:
                cost[i] += W[k] * (F[:, k] - v) ** 2 * (1 if k < 3 or p in VOWELS + 'wj' else 0)
        cost[i] += 3.2 * (F[:, 4] - OPEN[p]) ** 2
        if p == '|':
            cost[i] *= 1.6
    C = np.concatenate([np.zeros((len(P), 1)), np.cumsum(cost, 1)], 1)
    # ritmo da gravação: durações usuais esticadas para caber no tempo falado
    kind = lambda p: '|' if p == '|' else 'v' if p in VOWELS else 'p' if p in 'pm' else 's' if p in 'sSf' else 'c'
    spoken = float((F[:, 0] > 0.25).sum()) * HOP
    usual = sum(DUR[kind(p)][0] for p in P if p != '|')
    pace = np.clip(spoken / usual, 0.6, 1.6)
    best = np.full((len(P) + 1, T + 1), np.inf)
    back = np.zeros((len(P) + 1, T + 1), int)
    best[0, 0] = 0
    for i, p in enumerate(P):
        mu, sd = DUR[kind(p)]
        if p != '|':
            mu, sd = mu * pace, sd * pace
        edge = i in (0, len(P) - 1)
        for d in range(0 if edge else 3, 90 if p == '|' else 34):
            pen = 0 if edge else 1.1 * ((d * HOP - mu) / sd) ** 2 * (0.3 if p == '|' else 1)
            end = np.arange(d, T + 1)
            v = best[i, end - d] + C[i, end] - C[i, end - d] + pen
            if i in first:
                # o começo da palavra veio com a gravação: vale mais que as duas opiniões
                v = v + np.minimum(30, 0.5 * (((end - d) * HOP - first[i]) / 0.035) ** 2)
            elif near[i] is not None:
                # discordar da segunda opinião custa, mas até um limite: ela também erra
                v = v + np.minimum(3, 0.5 * (((end - d) * HOP - near[i]) / 0.045) ** 2)
            up = v < best[i + 1, end]
            best[i + 1, end[up]] = v[up]
            back[i + 1, end[up]] = d
    out, t = [], T
    for i in range(len(P), 0, -1):
        d = back[i, t]
        out.append((P[i - 1], (t - d) * HOP, t * HOP))
        t -= d
    return out[::-1]


def main() -> None:
    rows, other, dips = [], Espeak(), []
    b36 = '0123456789abcdefghijklmnopqrstuvwxyz'
    for lang, clips in SAY.items():
        rows.append(f'  {lang}: {{')
        for cid, phones in clips.items():
            F, dur, x = features(f'public/narration/{lang}/{cid}.mp3')
            P = sounds_of(phones)
            voice, sounds = other.say(lang, TEXT[lang][cid])
            seg = align(P, F, hint(P, x, voice, other.sr, sounds), words_of(phones, KNOWN.get(lang, {}).get(cid)))
            if '--ver' in sys.argv:
                # lábio fechado pede queda de voz: quanto a força no meio de cada m/p/f fica abaixo da vizinhança
                for p, a, b in seg:
                    if p in 'mpfv':
                        c, k = int((a + b) / 2 / HOP), F[:, 0] * (1 - 0.8 * F[:, 2])
                        dips.append(float(k[max(0, c - 1) : c + 2].mean() - k[max(0, c - 12) : c + 13].mean()))
            if '--ver' in sys.argv:
                print(lang, cid, f'{dur:.2f}', ' '.join(f'{p}{a:.2f}' for p, a, _ in seg))
            # começo de cada som em centésimos; a força a cada 40 ms, de 0 a z
            sounds = ''.join('_' if p == '|' else p for p, *_ in seg)
            at = ','.join(str(round((b - (seg[i - 1][1] if i else 0)) * 100)) for i, (_, b, _) in enumerate(seg))
            e = F[:, 0]
            force = ''.join(b36[int(round(float(e[i : i + 4].mean()) * 35))] for i in range(0, len(e), 4))
            # abertura medida na voz, a cada 20 ms: é ela que manda no queixo
            g = np.convolve(np.pad(F[:, 4], 4, 'edge'), np.exp(-0.5 * (np.arange(-4, 5) / 1.6) ** 2) / 4.01, 'valid')
            opened = ''.join(b36[int(round(min(1.0, float(v)) * 35))] for v in g[::2])
            rows.append(f"    '{cid}': {{ secs: {dur:.2f}, sounds: '{sounds}', gaps: [{at}], force: '{force}', open: '{opened}' }},")
        rows.append('  },')
    if dips:
        print(f'{len(dips)} lábios fechados, {sum(d < 0 for d in dips)} em queda de voz, média {np.mean(dips):.3f}')
    open('src/game/render/aide/lips.ts', 'w', encoding='utf8').write(
        "/** Gerado por `scripts/labios.py`: não editar. Sons de cada fala da abertura e quando saem. */\n"
        'export interface Lips {\n  secs: number;\n  /** Um som por letra (a lista está no script); `_` é silêncio. */\n  sounds: string;\n'
        '  /** Centésimos de segundo entre o começo de um som e o do anterior. */\n  gaps: number[];\n  /** Força da voz a cada 40 ms, de 0 a z. */\n  force: string;\n  /** Quanto a boca está aberta, medido na própria voz, a cada 20 ms. */\n  open: string;\n}\n\n'
        '// prettier-ignore\nexport const LIPS: Record<string, Record<string, Lips>> = {\n' + '\n'.join(rows) + '\n};\n')


main()
