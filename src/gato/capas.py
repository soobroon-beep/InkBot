"""Separa logo.png en capas para el gato 3D (gato.js). Es el dibujo de Víctor tal cual: aquí solo se recorta y se rellena lo que
quedaba escondido detrás de otra parte. El casco nunca se quita: la cabeza empieza justo debajo de él. Uso: python3 src/gato/capas.py → guia-gato3d.webp, guia-gato.webp y la tabla CAPAS de gato.js."""
import json, os, re, sys, numpy as np, cv2
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); S = 1000; K = .6  # coordenadas en 1000×1000; el atlas a su tamaño original
im = cv2.imread(R + '/logo.png', cv2.IMREAD_UNCHANGED); im = cv2.resize(im, (S, S), interpolation=cv2.INTER_CUBIC); rgb = im[:, :, :3].astype(np.float32)
yy, xx = np.mgrid[0:S, 0:S]; rad = np.hypot(xx - 500, yy - 500)

def curva(pts, n=14):  # Catmull-Rom cerrada; un punto con 3 valores es esquina
    P = [np.array(p[:2], float) for p in pts]; E = [len(p) > 2 for p in pts]; o = []
    for i in range(len(P)):
        a, b, c, d = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        m0 = (c - b) * .5 if E[i] else (c - a) * .5; m1 = (c - b) * .5 if E[(i + 1) % len(P)] else (d - b) * .5
        for t in np.arange(n) / n: o.append((2*t**3 - 3*t*t + 1)*b + (t**3 - 2*t*t + t)*m0 + (-2*t**3 + 3*t*t)*c + (t**3 - t*t)*m1)
    return np.array(o)
def masc(*ps):
    m = np.zeros((S * 2, S * 2), np.uint8)
    for p in ps: cv2.fillPoly(m, [np.round(curva(p) * 2).astype(np.int32)], 255)
    return cv2.resize(m, (S, S), interpolation=cv2.INTER_AREA)
esp = lambda ps: [(1000 - p[0],) + tuple(p[1:]) for p in ps][::-1]

GARRA = [(160,500),(162,480),(178,463),(200,449),(228,438),(262,434),(300,439),(332,455),(350,477),(357,503),(356,530),(350,543),(340,549),(338,562),(332,581),(318,593),(296,598),(276,601),(250,607),(226,601),(212,590),(190,595),(166,588),(150,573),(144,550),(148,530),(158,519)]
MANGA = [(168,585,1),(335,585,1),(331,612),(318,634),(296,652),(268,662),(238,669),(210,688),(196,715),(195,742),(207,768),(232,787),(262,799),(289,816),(306,840),(313,866),(307,890),(292,908),(268,925,1),(170,900,1),(60,780,1),(92,760),(98,735),(112,706),(132,670),(154,632)]
CARA = [(247,690),(249,722),(263,757),(286,790),(318,820),(355,836),(383,843),(404,867),(442,890),(500,900),(560,893),(604,871),(628,845),(667,831),(706,801),(736,764),(757,720),(760,660),(742,632),(715,600),(694,552),(704,520),(688,480),(640,454),(570,438),(500,434),(430,438),(360,454),(352,480),(344,520),(324,562),(288,602),(258,646)]
OREJA_I = [(243,470,1),(243,400),(255,345),(268,306,1),(302,306),(350,318),(400,360),(450,440),(455,474,1)]
OREJA_D = [(545,474,1),(550,440),(600,360),(650,318),(698,306),(730,306,1),(745,345),(757,400),(757,470,1)]
CUERNO_D = [(884,288,1),(893,322),(892,352),(880,395),(853,440),(815,480),(778,508),(735,530),(690,546,1),(600,548),(600,472),(632,470),(690,474),(748,462),(800,430),(843,385),(870,335)]
CUERNO_I = [(124,286,1),(131,318),(142,350),(163,390),(190,424),(230,448),(300,468),(400,472),(400,548),(310,546),(250,528),(200,498),(160,462),(130,420),(112,370),(109,325)]
ALA = [(620,540),(690,536),(748,520),(782,498),(806,515),(828,555),(840,600),(848,655),(851,706,1),(832,702),(851,752,1),(790,778),(722,794),(660,790),(650,640)]
COPA = [(440,300),(452,287),(458,262),(476,244),(500,238),(524,244),(542,262),(548,287),(560,300),(562,345),(556,395),(545,438),(590,448),(632,470),(668,508),(694,556,1),(650,556),(610,566),(560,590),(500,606),(440,594),(400,570),(362,556),(318,552,1),(345,505),(380,472),(420,452),(455,438),(444,395),(438,345)]
CRESTA_I = [(243,108,1),(290,102),(338,117),(378,150),(400,195),(410,225),(424,238),(438,226),(444,205),(432,190),(434,178),(448,181),(461,205),(465,235),(456,285),(449,330),(452,380),(470,425),(500,440),(500,480),(470,478),(440,448),(395,425),(355,378),(338,330),(326,265),(314,205),(290,155)]
CRESTA = [CRESTA_I, esp(CRESTA_I), [(500,419),(530,430),(543,460),(530,491),(500,502),(470,491),(457,460),(470,430)]]
CUERPO = [(150,1000,1),(120,820),(165,720),(230,650),(330,600),(500,590),(660,620),(730,740),(770,776),(792,784),(815,812),(838,858),(860,1000,1)]

C = {'cuerpo': ([CUERPO],), 'ala': ([ALA],), 'cara': ([CARA],), 'orejaI': ([OREJA_I],), 'orejaD': ([OREJA_D],), 'cuernos': ([CUERNO_I, CUERNO_D],), 'copa': ([COPA],), 'cresta': (CRESTA,), 'brazo': ([GARRA, MANGA],)}
ORDEN = list(C); M = {k: masc(*v[0]) for k, v in C.items()}
todo = np.max([M[k] for k in ORDEN], 0)
negro = rgb.max(2) < 62

def rellena(col, sabe):  # difunde lo conocido hacia lo escondido, de grueso a fino
    def baja(c, w, n):
        if n == 0 or min(w.shape) < 4: return c / np.maximum(w, 1e-4)[..., None]
        s = (w.shape[1] // 2, w.shape[0] // 2); g = baja(cv2.resize(c, s, interpolation=cv2.INTER_AREA), cv2.resize(w, s, interpolation=cv2.INTER_AREA), n - 1)
        g = cv2.GaussianBlur(cv2.resize(g, (w.shape[1], w.shape[0]), interpolation=cv2.INTER_LINEAR), (0, 0), 1.2); a = np.clip(w, 0, 1)[..., None]; return c + g * (1 - a)
    w = sabe.astype(np.float32); return baja(col * w[..., None], w, 8)
rng = np.random.default_rng(7); grano = cv2.GaussianBlur(rng.normal(0, 1, (S, S)).astype(np.float32), (0, 0), .9)[..., None] * 9
def capa(k):
    m = M[k]; tapa = np.zeros((S, S), np.uint8)
    for j in ORDEN[ORDEN.index(k) + 1:]: tapa = np.maximum(tapa, M[j])
    if k == 'cara': tapa = np.maximum(tapa, np.maximum(masc([(280,530,1),(380,540,1),(384,562),(338,616),(280,650,1)]), masc([(625,540,1),(720,540,1),(724,600),(690,606),(650,585),(622,562)])))
    ve = (m > 200) & (tapa < 20) & (rad < 468); limpio = cv2.erode((ve & ~negro).astype(np.uint8), np.ones((5, 5))) > 0; c = rgb.copy()
    if k == 'cara': limpio &= yy > 628  # la frente no toma la sombra del casco
    if k == 'cuernos':  # el izquierdo queda detrás de la garra: se completa con el espejo del derecho
        e = rgb[:, ::-1]; ev = ve[:, ::-1]; z = (~ve) & ev & (xx < 500) & (xx > 180); c[z] = e[z]; ve = ve | z; limpio = limpio | (cv2.erode((z & (e.max(2) >= 62)).astype(np.uint8), np.ones((5, 5))) > 0)
    r = rellena(rgb if k != 'cuernos' else c, limpio) + grano
    borde = np.zeros((S, S), np.uint8)
    for p in C[k][0]: cv2.polylines(borde, [np.round(curva(p)).astype(np.int32)], True, 255, 20, cv2.LINE_AA)
    r = r * (1 - borde[..., None] / 255.); a = cv2.GaussianBlur(ve.astype(np.float32), (0, 0), 1.6)[..., None]; a = np.clip(a * 2 - 1, 0, 1)
    if k == 'cara':  # la frente sigue el color del pelaje de abajo (blanco a un lado, naranja al otro) y no la sombra del casco
        z = (limpio & (yy > 628) & (yy < 672)).astype(np.float32); s1 = lambda v: cv2.GaussianBlur(v, (0, 0), 26, borderType=cv2.BORDER_REPLICATE)
        pf = np.stack([s1((rgb[:, :, i] * z).sum(0)[None])[0] / np.maximum(s1(z.sum(0)[None])[0], 1e-3) for i in range(3)], 1)
        pf[:300] = pf[300]; pf[720:] = pf[719]; f = np.repeat(pf[None], S, 0) * (1.03 - .10 * np.clip((560 - yy) / 130, 0, 1))[..., None] + grano; q = np.clip((yy - 590) / 55., 0, 1)[..., None]; r = (r * q + f * (1 - q)) * (1 - borde[..., None] / 255.)
        raya = cv2.GaussianBlur((cv2.dilate((negro & ve).astype(np.uint8), np.ones((3, 3))) > 0).astype(np.float32), (0, 0), 1.2)[..., None]; a = a * np.maximum(q, np.clip(raya * 1.4, 0, 1))
    c = c * a + r * (1 - a)
    if k == 'brazo':  # las letras del fondo caían sobre la garra: ella se mueve, las letras no
        t = np.zeros((S, S), np.uint8); zona = masc([(196,452),(250,448),(285,470),(282,494),(250,496),(228,480),(214,504),(196,500)]) > 0; t[zona & (rgb.max(2) < 105)] = 255; t = cv2.dilate(t, np.ones((7, 7))); c8 = np.clip(c, 0, 255).astype(np.uint8); c = cv2.inpaint(c8, t, 9, cv2.INPAINT_TELEA).astype(np.float32)
    return np.dstack([np.clip(c, 0, 255), m]).astype(np.uint8)
def fondo():
    hueco = cv2.dilate(todo, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (47, 47))) > 0; sabe = (~hueco) & (rad < 462); letra = negro & (((xx > 110) & (xx < 335) & (yy > 140) & (yy < 450)) | ((xx > 755) & (yy > 370) & (yy < 840))) & (rad < 462) & (cv2.dilate(todo, np.ones((9, 9))) < 20); limpio = sabe & (cv2.dilate(letra.astype(np.uint8), np.ones((7, 7))) == 0)
    r = rellena(rgb, limpio) + grano * .6; a = cv2.GaussianBlur(((cv2.dilate(letra.astype(np.uint8), np.ones((3, 3))) > 0) | limpio).astype(np.float32), (0, 0), 2)[..., None]
    return np.dstack([np.clip(rgb * a + r * (1 - a), 0, 255), np.full((S, S), 255)]).astype(np.uint8)

L = {'fondo': fondo()}; L.update({k: capa(k) for k in ORDEN}); PAD = 14; caja = {}; piez = {}
for k, i in L.items():
    q = .4 if k == 'fondo' else K; ys, xs = np.nonzero(i[:, :, 3]); x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1; g = 0 if k == 'fondo' else 26; x0 -= g; y0 -= g; x1 += g; y1 += g
    b = cv2.copyMakeBorder(i, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))[y0 + 40:y1 + 40, x0 + 40:x1 + 40].astype(np.float32); al = b[:, :, 3:] / 255
    col = rellena(b[:, :, :3], al[..., 0] > .9) if k != 'fondo' else b[:, :, :3]; b[:, :, :3] = b[:, :, :3] * al + col * (1 - al)
    w, h = round((x1 - x0) * q), round((y1 - y0) * q); piez[k] = np.clip(cv2.resize(b, (w, h), interpolation=cv2.INTER_AREA), 0, 255).astype(np.uint8); caja[k] = [int(x0), int(y0), int(x1), int(y1), w, h]
A = 1024; AH = 1152; at = np.zeros((AH, A, 4), np.uint8); x = y = fila = 0; sal = {}
for k in sorted(piez, key=lambda k: -piez[k].shape[0]):
    p = piez[k]; h, w = p.shape[:2]
    if x + w > A: x = 0; y += fila; fila = 0
    assert y + h <= AH, ('no cabe', k, y + h); at[y:y + h, x:x + w] = p; sal[k] = caja[k][:4] + [x, y, w, h]; x += w + 2; fila = max(fila, h + 2)
cv2.imwrite(R + '/guia-gato3d.webp', at, [cv2.IMWRITE_WEBP_QUALITY, 86]); cv2.imwrite(R + '/guia-gato.webp', cv2.resize(im, (216, 216), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 88])
t = json.dumps(sal, separators=(',', ':')); print(t); g = R + '/gato.js'
if os.path.exists(g): s = open(g, encoding='utf8').read(); s = re.sub(r'/\*CAPAS\*/.*?/\*FIN\*/', '/*CAPAS*/' + t + '/*FIN*/', s, flags=re.S); open(g, 'w', encoding='utf8').write(s)
if len(sys.argv) > 1:
    for k, i in L.items(): cv2.imwrite(sys.argv[1] + '/capa-' + k + '.png', i)
