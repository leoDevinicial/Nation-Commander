"""Metal da interface da Grande Guerra (docs/GRANDE_GUERRA_INTERFACE.md): bronze (1914) e aço (1939).

Nada de foto nem degradê: cada peça é um mapa de altura (perfil da moldura, rebites, riscos, corrosão) iluminado de cima
à esquerda; o gasto aparece onde a mão pega (quinas) e a sujeira onde ela se junta (vãos).
Uso: python3 scripts/epoca-texturas.py public/epoca   (numpy, scipy, pillow)
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, map_coordinates

OUT = sys.argv[1]
S = 3  # pixels por px de CSS


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fbm(rng, h, w, base, octaves=5, wrap=True):
    out = np.zeros((h, w))
    amp = 1.0
    for o in range(octaves):
        n = rng.standard_normal((h, w))
        n = G(n, base / 2**o, mode='wrap' if wrap else 'reflect')
        out += amp * n / (n.std() + 1e-9)
        amp *= 0.55
    return out / out.std()


def scratches(rng, h, w, count, length, angle, spread, wrap=True):
    """Riscos finos e tortos, cada um com peso próprio (o mesmo risco nunca se repete)."""
    m = np.zeros((h, w))
    for _ in range(count):
        L = rng.gamma(2.0, length / 2)
        a = np.deg2rad(rng.normal(angle, spread))
        n = int(max(8, L))
        t = np.linspace(0, 1, n)
        bend = rng.normal(0, 0.05) * L
        x = rng.uniform(0, w) + np.cos(a) * L * t - np.sin(a) * bend * t * (1 - t) * 4
        y = rng.uniform(0, h) + np.sin(a) * L * t + np.cos(a) * bend * t * (1 - t) * 4
        v = rng.uniform(0.25, 1) * np.sin(np.pi * np.clip(t * rng.uniform(1, 1.6), 0, 1)) ** 0.6
        xi, yi = np.round(x).astype(int), np.round(y).astype(int)
        if wrap:
            xi, yi = xi % w, yi % h
        ok = (xi >= 0) & (xi < w) & (yi >= 0) & (yi < h)
        np.maximum.at(m, (yi[ok], xi[ok]), v[ok])
    return m


ERAS = {
    # base, metal vivo (quina gasta), sujeira, oxidação, luz, espessura
    'bronze': dict(base=(88, 76, 62), bare=(190, 163, 124), grime=(20, 15, 11), stain=(66, 70, 56), stain_k=0.28, warm=(255, 241, 218), cool=(120, 128, 140), T=7.0, cut_out=3.0, cut_in=19.0, rivet=2.15, seed=1914, wear=1.0),
    'aco': dict(base=(88, 88, 86), bare=(190, 190, 184), grime=(14, 14, 15), stain=(96, 70, 50), stain_k=0.34, warm=(250, 246, 236), cool=(120, 134, 152), T=9.0, cut_out=5.0, cut_in=24.0, rivet=2.7, seed=1939, wear=0.8),
}


def shade(H, e, rng, mask_cavity=None, wrap=False, base_scale=1.0):
    """Luz rasante sobre o relevo e a cor de cada ponto (vivo na quina, sujo no vão, manchado ao acaso)."""
    h, w = H.shape
    mode = 'wrap' if wrap else 'nearest'
    gy = np.roll(H, -1, 0) - np.roll(H, 1, 0) if wrap else np.gradient(H, axis=0) * 2
    gx = np.roll(H, -1, 1) - np.roll(H, 1, 1) if wrap else np.gradient(H, axis=1) * 2
    nz = 1.0
    ln = np.sqrt(gx**2 + gy**2 + nz)
    nx, ny, nz = -gx / ln, -gy / ln, nz / ln
    L = np.array([-0.38, -0.72, 0.58])
    dif = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
    fill = np.clip(nx * 0.5 + ny * 0.55 + nz * 0.35, 0, 1)
    hv = np.array([-0.21, -0.40, 0.89])
    spec = np.clip(nx * hv[0] + ny * hv[1] + nz * hv[2], 0, 1) ** 26
    curv = H - G(H, 2.4, mode=mode)
    big = fbm(rng, h, w, 60, 4, wrap)
    fine = fbm(rng, h, w, 5, 4, wrap)
    wear = np.clip(curv * 1.5 * e['wear'] + 0.18 * fine + 0.12 * big - 0.28, 0, 1)
    cav = np.clip(-curv * 1.7 + 0.10 * big - 0.02, 0, 1)
    if mask_cavity is not None:
        cav = np.maximum(cav, mask_cavity)
    stain = np.clip(0.5 * big + 0.35 * fine - 0.35, 0, 1) * e['stain_k']
    c = np.array(e['base'], float) * base_scale
    col = np.ones((h, w, 1)) * c
    col *= (1 + 0.055 * big + 0.05 * fine)[..., None]
    col = col * (1 - stain[..., None]) + np.array(e['stain']) * stain[..., None]
    col = col * (1 - wear[..., None] * 0.78) + np.array(e['bare']) * wear[..., None] * 0.78
    col = col * (1 - cav[..., None] * 0.85) + np.array(e['grime']) * cav[..., None] * 0.85
    lit = 0.34 + 0.98 * dif
    out = col * lit[..., None] * (np.array(e['warm']) / 255)
    out += np.array(e['cool']) * (fill * 0.045)[..., None]
    out += np.array(e['bare']) * (spec * (0.10 + 0.32 * wear))[..., None]
    return np.clip(out, 0, 255)


def dome(H, x, y, r, height, slot=None):
    """Rebite (cabeça redonda) ou parafuso de fenda, com o assento escuro em volta."""
    h, w = H.shape
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.hypot(xx - x, yy - y)
    H -= 0.9 * np.exp(-((d - r * 1.12) / (r * 0.16)) ** 2) * (d > r * 0.9)
    k = np.clip(1 - (d / r) ** 2, 0, 1)
    if slot is None:
        H += height * np.sqrt(k)
    else:
        H += height * smooth(0, 0.35, k)
        u = np.abs(-(xx - x) * np.sin(slot) + (yy - y) * np.cos(slot))
        H -= height * 0.9 * (u < r * 0.17) * (d < r * 0.86)
    return H


def frame(name, e):
    """Moldura em nove fatias: cantos com cantoneira e rebite, miolo transparente (a chapa do painel vem de outro arquivo)."""
    rng = np.random.default_rng(e['seed'])
    N = 1260
    yy, xx = np.mgrid[0:N, 0:N] + 0.5
    # a borda não é régua: a chapa cortada à mão ondula menos de meio pixel
    wob = lambda: G(rng.standard_normal((N, N)), 26) * 26
    dx = np.minimum(xx, N - xx) / S + 0.24 * wob()
    dy = np.minimum(yy, N - yy) / S + 0.24 * wob()
    T = e['T']
    outer = np.minimum(np.minimum(dx, dy), (dx + dy - e['cut_out']) / np.sqrt(2))
    inner = np.minimum(np.minimum(dx, dy) - T, (dx + dy - e['cut_in']) / np.sqrt(2))  # > 0: dentro do painel
    H = np.zeros((N, N))
    if name == 'bronze':
        # perfil torneado: quina de fora, face larga, sulco e filete fino junto da chapa
        H += 3.6 * smooth(0, 1.3, outer)
        H -= 1.9 * smooth(-3.0, -2.4, inner)
        H += 1.7 * smooth(-1.9, -1.35, inner)
        H -= 3.4 * smooth(-0.7, 0.1, inner)
    else:
        # aço laminado: chapa grossa, chanfro largo e degrau seco
        H += 4.6 * smooth(0, 1.0, outer)
        H -= 1.5 * smooth(-4.2, -3.6, inner)
        H -= 3.1 * smooth(-1.7, 0.1, inner)
    # cantoneiras: cada uma com o seu rebite (o de baixo à direita, no aço, foi trocado por parafuso)
    r = e['rivet'] * S
    p = e['cut_in'] * 0.335 * S
    for k, (cx, cy) in enumerate([(p, p), (N - p, p), (p, N - p), (N - p, N - p)]):
        jx, jy = rng.normal(0, 0.5, 2)
        H = dome(H, cx + jx, cy + jy, r, 2.6, slot=(0.7 + k * 1.1) if name == 'aco' else None)
    H = G(H, 0.8)
    H += 0.055 * fbm(rng, N, N, 3, 3, False)
    H -= 0.32 * G(scratches(rng, N, N, 1100, 46, 8, 26, False), 0.55)
    pits = fbm(rng, N, N, 3.2, 2, False)
    H -= 0.5 * np.clip(pits - 2.1, 0, 1)
    rgb = shade(H, e, rng)
    a = smooth(-0.15, 0.35, outer) * (1 - smooth(-0.35, 0.25, inner))
    # sombra que a moldura joga na chapa
    sh = np.clip(1 - inner / 4.5, 0, 1) ** 2 * 0.62 * (inner > -0.4)
    alpha = np.maximum(a, sh * (outer > 0.2))
    rgb = rgb * a[..., None] + np.array([4, 3, 3]) * (1 - a[..., None])
    img = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    Image.fromarray(img, 'RGBA').save(f'{OUT}/{name}-moldura.webp', quality=86, method=6)


def plate(name, e):
    """Chapa escura do miolo dos painéis: quase preta, com marcas de pano e riscos que só aparecem de perto."""
    rng = np.random.default_rng(e['seed'] + 7)
    N = 1024
    big, mid, fine = fbm(rng, N, N, 90, 3), fbm(rng, N, N, 16, 4), fbm(rng, N, N, 1.6, 2)
    sc = G(scratches(rng, N, N, 240, 90, 18, 40), 0.7, mode='wrap')
    base = np.array([23, 21, 19] if name == 'bronze' else [21, 22, 24], float)
    v = 1 + 0.10 * big + 0.055 * mid + 0.05 * fine + 0.55 * sc
    rgb = base * np.clip(v, 0.55, 1.9)[..., None]
    warm = np.clip(big * 0.5 - 0.4, 0, 1)[..., None]
    rgb = rgb + warm * (np.array([7, 4, 1]) if name == 'bronze' else np.array([5, 2, 0]))
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).resize((768, 768), Image.LANCZOS).save(f'{OUT}/{name}-chapa.webp', quality=80, method=6)


def rail(name, e):
    """Trilho do alto da tela: chapas emendadas de larguras diferentes, com a aba de baixo dobrada."""
    rng = np.random.default_rng(e['seed'] + 21)
    s = 2
    W, Hh = 1500 * s, 62 * s
    yy, xx = np.mgrid[0:Hh, 0:W]
    y = yy / s
    H = np.zeros((Hh, W))
    H += 2.6 * smooth(0, 1.5, y) - 1.4 * smooth(54.2, 55.4, y) + 1.2 * smooth(56.4, 57.2, y) - 3.6 * smooth(60.2, 61.8, y)
    seams = [96, 402, 655, 1010, 1268]
    for q in seams:
        d = np.abs(xx / s - q - 0.6 * np.sin(y / 9 + q))
        H -= 2.4 * np.exp(-((d / 0.75) ** 2)) * (y < 54)
        for side in (-1, 1):
            for ry in (9, 27, 45):
                if rng.random() < 0.07:
                    continue  # rebite que caiu
                cx, cy = (q + side * 7.5 + rng.normal(0, 0.25)) * s, (ry + rng.normal(0, 0.3)) * s
                x0, x1 = int(cx - 14), int(cx + 14)
                H[:, x0:x1] = dome(H[:, x0:x1].copy(), cx - x0, cy, 1.9 * s, 1.7)
    # amassados rasos
    for _ in range(9):
        cx, cy, r = rng.uniform(0, W), rng.uniform(8, 48) * s, rng.uniform(10, 34) * s
        H -= rng.uniform(0.4, 1.5) * np.exp(-(((xx - cx) / r) ** 2 + ((yy - cy) / (r * rng.uniform(0.3, 0.7))) ** 2))
    H = G(H, 0.7, mode=('nearest', 'wrap'))
    H += 0.06 * fbm(rng, Hh, W, 2.4, 3) - 0.24 * G(scratches(rng, Hh, W, 420, 90, 3, 12), 0.6, mode='wrap')
    H -= 0.5 * np.clip(fbm(rng, Hh, W, 2.6, 2) - 2.0, 0, 1)
    rgb = shade(H, e, rng, wrap=False, base_scale=0.74)
    Image.fromarray(rgb.astype(np.uint8)).save(f'{OUT}/{name}-trilho.webp', quality=84, method=6)


def key(name, e):
    """Pele das teclas e botões: metal escovado em cinza médio, multiplicado pela cor de cada botão no CSS."""
    rng = np.random.default_rng(e['seed'] + 33)
    N = 384
    H = 0.10 * fbm(rng, N, N, 2.0, 3) - 0.5 * G(scratches(rng, N, N, 420, 60, 2, 9), 0.55, mode='wrap')
    g = 128 + 62 * (np.roll(H, 1, 0) - np.roll(H, -1, 0)) + 7 * fbm(rng, N, N, 34, 3) - 26 * G(scratches(rng, N, N, 60, 40, 30, 50), 0.6, mode='wrap')
    Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).save(f'{OUT}/{name}-tecla.webp', quality=78, method=6)


def chart():
    """Papel do mapa-múndi: couro amassado em relevo (cinza médio, luz suave) e poucas nuvens esgarçadas (só o alfa)."""
    rng = np.random.default_rng(1900)
    N = 640
    a, b = fbm(rng, N, N, 9, 3), fbm(rng, N, N, 14, 3)
    H = -1.5 * np.abs(a) - 0.9 * np.abs(b) + 0.30 * fbm(rng, N, N, 1.6, 2)
    H = G(H, 0.8, mode='wrap')
    g = 128 + 46 * (np.roll(H, 1, 0) - np.roll(H, -1, 0)) + 24 * (np.roll(H, 1, 1) - np.roll(H, -1, 1)) + 9 * fbm(rng, N, N, 70, 3)
    Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).save(f'{OUT}/mapa-grao.webp', quality=78, method=6)
    w, h = 1400, 700
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    n1, n2 = fbm(rng, h, w, 120, 4), fbm(rng, h, w, 40, 5)
    m = np.zeros((h, w))
    # quatro frentes sobre o mar, nenhuma igual à outra
    for cx, cy, L, wd, ang, k in [(470, 250, 150, 26, -38, 0.9), (250, 470, 190, 34, 14, 0.75), (640, 560, 170, 24, -24, 0.8), (1010, 505, 130, 22, -30, 0.6)]:
        t = np.deg2rad(ang)
        u = (xx - cx) * np.cos(t) + (yy - cy) * np.sin(t)
        v = -(xx - cx) * np.sin(t) + (yy - cy) * np.cos(t) + 22 * n1
        m += k * np.exp(-((u / L) ** 2) - (v / wd) ** 2)
    al = np.clip(m * (0.62 + 0.42 * n2) - 0.10, 0, 1) ** 1.25
    im = np.dstack([np.full((h, w), c) for c in (206, 203, 194)] + [al * 200]).astype(np.uint8)
    Image.fromarray(im, 'RGBA').save(f'{OUT}/nuvens.webp', quality=70, method=6)


only = [a for a in sys.argv[2:] if a in ERAS] or list(ERAS)
if len(sys.argv) < 3 or 'mapa' in sys.argv:
    chart()
for n in only:
    for f in (frame, plate, rail, key):
        f(n, ERAS[n])
