"""A física da água do filme, em unidades reais (metro, quilo, segundo), antes de virar imagem.
`gota`: a gota que cresce na boca da torneira, forma pescoço, arrebenta e cai tremendo (fatias de volume fixo, tensão superficial, peso e viscosidade: Fontelos e outros, "The evolution of thin filaments").
`anel`: a superfície em que ela cai: cratera, jato que volta e as ondas em anel, cada comprimento de onda na sua velocidade (ondas de capilaridade e gravidade)."""
import numpy as np
from numba import njit

RHO, GAMA, MU, G = 998., .0722, 1.0e-3, 9.81


@njit(cache=True)
def _forca(z, v, V, n, R0, preso, mu, f):
    """Força em cada nó: menos o gradiente da energia de superfície (tronco de cone entre fatias vizinhas), peso e atrito interno."""
    r = np.empty(n - 1); h = np.empty(n - 1)
    for i in range(n - 1):
        h[i] = max(z[i + 1] - z[i], 1e-9); r[i] = np.sqrt(V[i] / (np.pi * h[i]))
    dEr = np.zeros(n - 1); dEh = np.zeros(n - 1)
    for i in range(n - 2):
        H = .5 * (h[i] + h[i + 1]); d = r[i + 1] - r[i]; s = r[i] + r[i + 1]; L = np.sqrt(H * H + d * d); dEr[i] += np.pi * (L - s * d / L); dEr[i + 1] += np.pi * (L + s * d / L); q = np.pi * s * H / L * .5; dEh[i] += q; dEh[i + 1] += q
    dEr[n - 2] += 2 * np.pi * r[n - 2]; dEh[n - 2] += np.pi * r[n - 2]
    if preso:
        H = .5 * h[0]; d = r[0] - R0; s = R0 + r[0]; L = np.sqrt(H * H + d * d); dEr[0] += np.pi * (L + s * d / L); dEh[0] += np.pi * s * H / L * .5
    else:
        dEr[0] += 2 * np.pi * r[0]; dEh[0] += np.pi * r[0]
    for i in range(n):
        f[i] = 0.
    for i in range(n - 1):
        t = GAMA * (dEh[i] - dEr[i] * r[i] / (2 * h[i])) + 3 * mu * V[i] / h[i] * (v[i + 1] - v[i]) / h[i]; f[i] += t; f[i + 1] -= t; p = .5 * RHO * G * V[i]; f[i] += p; f[i + 1] += p
    return r


@njit(cache=True)
def _anda(z, v, V, n, R0, preso, mu, dt, passos, atrito, entra, corte):
    f = np.empty(len(z))
    for k in range(passos):
        r = _forca(z, v, V, n, R0, preso, mu, f)
        for i in range(n):
            m = .5 * RHO * ((V[i - 1] if i > 0 else 0.) + (V[i] if i < n - 1 else 0.)); v[i] = (v[i] + dt * f[i] / m) * (1 - atrito * dt)
        if preso:
            v[0] = 0.; V[0] += entra * dt
        for i in range(n):
            z[i] += dt * v[i]
        if k % 20 == 0:
            i = 0
            while i < n - 1:  # fatia que esticou demais vira duas
                h = z[i + 1] - z[i]; ra = np.sqrt(V[i] / (np.pi * max(h, 1e-9)))
                if h > min(1.1e-4, max(.45 * ra, 3.2e-5)) and n < len(z) - 1:
                    for j in range(n, i + 1, -1):
                        z[j] = z[j - 1]; v[j] = v[j - 1]
                    for j in range(n - 1, i + 1, -1):
                        V[j] = V[j - 1]
                    z[i + 1] = .5 * (z[i] + z[i + 2]); v[i + 1] = .5 * (v[i] + v[i + 2]); V[i] *= .5; V[i + 1] = V[i]; n += 1
                elif i < n - 2 and z[i + 2] - z[i] < 2.4e-5:  # e as que encolheram se juntam
                    V[i] += V[i + 1]
                    for j in range(i + 1, n - 1):
                        z[j] = z[j + 1]; v[j] = v[j + 1]
                    for j in range(i + 1, n - 2):
                        V[j] = V[j + 1]
                    n -= 1
                i += 1
            a = 4; b = n - 5; m = 1.; c = -1
            for i in range(a, b):
                h = z[i + 1] - z[i]; ra = np.sqrt(V[i] / (np.pi * max(h, 1e-9)))
                if ra < m:
                    m = ra; c = i
            if m < corte:
                return n, c, k + 1
    return n, -1, passos


def gota(R0=2.3e-3, antes=.16, depois=.16, fps=2400):
    """[(t, [perfil])]: cada perfil é (z, r) de um pedaço de água, z para baixo a partir da boca. t = 0 quando arrebenta."""
    N = 6000; z = np.zeros(N); v = np.zeros(N); V = np.zeros(N); n = 60; z[:n] = np.linspace(0, 2.2e-3, n); x = (z[1:n] + z[:n - 1]) / 2 / 2.2e-3; V[:n - 1] = np.pi * (R0 * np.sqrt(np.clip(1 - x ** 2, .002, 1))) ** 2 * np.diff(z[:n]); dt = 2e-7; q = []; t = 0.
    # enche devagar, quieta, até perto de não aguentar o próprio peso
    crit = 3.9e-3
    while z[n - 1] < crit:
        n, c, _ = _anda(z, v, V, n, R0, True, MU * 30, 1e-6, 2000, 220., 5.5e-7, 0.)
    v[:n] = 0; vivos = [(z.copy(), v.copy(), V.copy(), n, True)]; dq = 1 / fps; quebra = None; prox = 0.
    while quebra is None or t < quebra + depois:
        q.append((t, [_perfil(a, c, m, R0 if p else None) for a, b, c, m, p in vivos])); novos = []
        for z, v, V, n, p in vivos:
            fila = [(z, v, V, n, p, int(dq / dt))]
            while fila:
                z, v, V, n, p, k = fila.pop(); n, c, feitos = _anda(z, v, V, n, R0, p, MU * 1.6, dt, k, 0., 1.2e-7 if p else 0., 4.5e-5 if n > 40 else 0.)
                if c < 0:
                    novos.append((z, v, V, n, p)); continue
                quebra = quebra if quebra is not None else t; z2, v2, V2 = np.zeros(N), np.zeros(N), np.zeros(N); m = n - (c + 1); z2[:m] = z[c + 1:n]; v2[:m] = v[c + 1:n]; V2[:m - 1] = V[c + 1:n - 1]; fila += [(z, v, V, c + 1, p, k - feitos)] if k > feitos else []; fila += [(z2, v2, V2, m, False, k - feitos)] if k > feitos else []
        vivos = [a for a in novos if a[3] > 3 and a[0][0] < .06]; t += dq
        if t > 3:
            raise RuntimeError('não arrebentou')
    return [(a - quebra, b) for a, b in q if a > quebra - antes]


def _perfil(z, V, n, R0):
    z = z[:n]; h = np.diff(z); r = np.sqrt(V[:n - 1] / (np.pi * h)); m = (z[1:] + z[:-1]) / 2; a, b = ([0.], [R0]) if R0 else ([z[0]], [0.]); return np.r_[a, m, z[-1]], np.r_[b, r, 0.]


def anel(ts, r, a=2.5e-3, u=1.5, prof=.05, ganho=.62):
    """Altura e deslocamento para o lado da superfície em cada tempo e raio, depois que a gota entra em r = 0."""
    from scipy.special import j0, j1
    k = np.linspace(4, 5200, 2600); dk = k[1] - k[0]; w = np.sqrt((G * k + GAMA / RHO * k ** 3) * np.tanh(k * prof)); s = 1.15 * a
    # empurrão para baixo no centro, com o que sobe em volta (volume zero)
    vk = -u * s * s / 2 * np.exp(-(k * s) ** 2 / 4) * (k * s) ** 2 / 4 * 2.2; J0, J1 = j0(np.outer(r, k)) * k * dk, j1(np.outer(r, k)) * k * dk; eta, lado = [], []
    for t in ts:
        e = ganho * vk * np.sin(w * max(t, 0)) / w * np.exp(-2 * MU / RHO * k * k * max(t, 0) * 1.5); eta.append(J0 @ e); lado.append(-.62 * (J1 @ e))
    return np.array(eta), np.array(lado)


if __name__ == '__main__':
    import sys, time
    from PIL import Image, ImageDraw
    t0 = time.time(); q = gota(); print(len(q), 'quadros', round(time.time() - t0, 1), 's'); im = Image.new('RGB', (1280, 700), (20, 20, 24)); d = ImageDraw.Draw(im); pega = [-.12, -.06, -.03, -.015, -.008, -.004, -.0015, 0, .001, .002, .004, .006, .009, .012, .016, .02]
    for i, t in enumerate(pega):
        _, P = min(q, key=lambda a: abs(a[0] - t)); cx = 40 + i * 80; esc = 6500; d.text((cx - 20, 2), f'{t*1000:.0f}ms', fill=(255, 255, 255))
        for z, r in P:
            pts = [(cx + a * esc, 20 + b * esc) for a, b in zip(r, z)] + [(cx - a * esc, 20 + b * esc) for a, b in zip(r[::-1], z[::-1])]; d.polygon(pts, fill=(120, 170, 220))
    ts = np.array([.002, .005, .008, .012, .018, .025, .035, .05]); r = np.linspace(0, .06, 400); e, l = anel(ts, r)
    for i in range(8):
        x = 160 + (i % 4) * 320; y = 420 + (i // 4) * 170; p = [(x + s * (a + c) * 2500, y - b * 2500) for s in (-1, 1) for a, b, c in zip(r, e[i], l[i])]; d.line(p[:400], fill=(200, 220, 255)); d.line(p[400:], fill=(200, 220, 255)); d.text((x, y + 50), f'{ts[i]*1000:.0f}ms {e[i].min()*1000:.1f}/{e[i].max()*1000:.1f}mm', fill=(255, 255, 255))
    im.save(sys.argv[1])
