/* INKBOT · STENCIL — motor (corre en segundo plano, dentro del celular: la foto nunca se sube)
   PUNTILLISMO (estilo principal): la sombra sale solo de la densidad de puntos negros, calculada directo de la foto.
     No usa redes para eso: tarda ~1 s y casi no ocupa memoria.
   CONTORNO FINO: red TEED (MIT, 250 KB). QUITAR FONDO: U²-Net-p (Apache-2.0, 4.5 MB) a 224 px.
   SOLO LÍNEAS: «Informative Drawings» (MIT, 8.6 MB) en pedazos chicos (dibujos: a tamaño completo; fotos: copia suavizada, sin grano); luego se entinta (limpia()): pluma fina + trazo continuo.
   MEMORIA: un celular cierra la página si pasa de cierto límite. Por eso: nada de GPU ni dos redes distintas a la vez,
     pedazos de máximo 320 px, dos ayudantes como mucho (solo para las líneas), y se cierran al terminar para devolver la memoria. */
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const SELF = self.location.href, CACHE_M = 'inkbot-stencil-modelos-v1';
const MODELS = { arte: new URL('vendor/lineart/lineart.onnx', SELF).href, borde: new URL('vendor/teed/teed.onnx', SELF).href, sujeto: new URL('vendor/u2netp/u2netp-224.onnx', SELF).href };
let P = null, job = 0;

/* ── utilidades de imagen (Float32, 0..1) ── */
let TMP = null; // hoja de borrador que se reutiliza: menos memoria
function box(src, w, h, r, o = new Float32Array(w * h)) { // promedio en ventana (2r+1)², O(n)
  if (!TMP || TMP.length < w * h) TMP = new Float32Array(w * h); const t = TMP;
  for (let y = 0; y < h; y++) {
    let s = 0, n = 0; const b = y * w;
    for (let x = 0; x <= r && x < w; x++) { s += src[b + x]; n++; }
    for (let x = 0; x < w; x++) { t[b + x] = s / n; if (x + r + 1 < w) { s += src[b + x + r + 1]; n++; } if (x - r >= 0) { s -= src[b + x - r]; n--; } }
  }
  const s = new Float64Array(w); let n = 0;
  for (let y = 0; y <= r && y < h; y++) { for (let x = 0; x < w; x++) s[x] += t[y * w + x]; n++; }
  for (let y = 0; y < h; y++) {
    const b = y * w; for (let x = 0; x < w; x++) o[b + x] = s[x] / n;
    if (y + r + 1 < h) { const c = (y + r + 1) * w; for (let x = 0; x < w; x++) s[x] += t[c + x]; n++; }
    if (y - r >= 0) { const c = (y - r) * w; for (let x = 0; x < w; x++) s[x] -= t[c + x]; n--; }
  }
  return o;
}
function blur(src, w, h, sg) { const r = Math.max(1, Math.round(sg * 0.95)); const o = box(src, w, h, r); box(o, w, h, r, o); return box(o, w, h, r, o); }
function guided(I, w, h, r, eps) { // suaviza respetando los bordes
  const m = box(I, w, h, r), q = new Float32Array(w * h); for (let i = 0; i < q.length; i++) q[i] = I[i] * I[i];
  const c = box(q, w, h, r), a = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) { const v = Math.max(0, c[i] - m[i] * m[i]); a[i] = v / (v + eps); b[i] = m[i] * (1 - a[i]); }
  const A = box(a, w, h, r), B = box(b, w, h, r), o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = A[i] * I[i] + B[i];
  return o;
}
function resize(src, w, h, W, H) { // bilineal; si reduce mucho, promedia antes
  const k = Math.max(w / W, h / H); if (k > 1.6) src = box(src, w, h, Math.round(k / 2));
  const o = new Float32Array(W * H), xs = new Int32Array(W), xf = new Float32Array(W);
  for (let x = 0; x < W; x++) { const u = Math.min(w - 1, Math.max(0, (x + .5) * w / W - .5)); xs[x] = Math.min(w - 2, u | 0); xf[x] = u - xs[x]; }
  for (let y = 0; y < H; y++) {
    const v = Math.min(h - 1, Math.max(0, (y + .5) * h / H - .5)), y0 = Math.min(h - 2, v | 0), f = v - y0, a = y0 * w, b = a + w;
    for (let x = 0; x < W; x++) { const i = xs[x], g = xf[x]; o[y * W + x] = (src[a + i] * (1 - g) + src[a + i + 1] * g) * (1 - f) + (src[b + i] * (1 - g) + src[b + i + 1] * g) * f; }
  }
  return o;
}
function hist(g) { const H = new Float64Array(256); for (let i = 0; i < g.length; i++) H[Math.min(255, Math.max(0, g[i] * 255 | 0))]++; return H; }

/* ── 1 · ajustes de la foto ── */
function autoAdj(g) { // luz y contraste sugeridos según la foto
  const H = hist(g), n = g.length, q = (p) => { let s = 0; for (let i = 0; i < 256; i++) { s += H[i]; if (s >= p * n) return i / 255; } return 1; };
  const lo = q(.02), hi = q(.98), rg = Math.max(.15, hi - lo); // solo toca fotos apagadas u oscuras de verdad: mover de más la luz borra detalle fino
  return { luz: hi < .62 ? Math.round(Math.min(40, (.62 - hi) * 110)) : 0, con: rg < .7 ? Math.round(Math.min(45, (.7 - rg) * 90)) : 0, def: 0 };
}
function adjust(a) {
  const { w, h, rgba } = P, n = w * h, R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), L = new Float32Array(n);
  const gam = Math.pow(2, -a.luz / 60), k = a.con >= 0 ? 1 + a.con / 45 : 1 + a.con / 130, lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) { let v = Math.pow(i / 255, gam); // curva en S alrededor del medio
    v = k >= 1 ? (() => { const s = (t) => 1 / (1 + Math.exp(-(k - 1) * 4.2 * (t - .5))), lo = s(0), hi = s(1); return k < 1.01 ? v : (s(v) - lo) / (hi - lo); })() : .5 + (v - .5) * k; lut[i] = v; }
  for (let i = 0, j = 0; i < n; i++, j += 4) { R[i] = lut[rgba[j]]; G[i] = lut[rgba[j + 1]]; B[i] = lut[rgba[j + 2]]; L[i] = .299 * R[i] + .587 * G[i] + .114 * B[i]; }
  if (a.def > 0) { // definición = contraste local
    const d = a.def / 100, big = blur(L, w, h, 26 * P.u), sm = blur(L, w, h, 2.2 * P.u);
    for (let i = 0; i < n; i++) { const e = (L[i] - big[i]) * d * .75 + (L[i] - sm[i]) * d * 1.1; R[i] = cl(R[i] + e); G[i] = cl(G[i] + e); B[i] = cl(B[i] + e); L[i] = cl(L[i] + e); }
  }
  P.R = R; P.G = G; P.B = B; P.L = L; P.sm = {};
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0, j = 0; i < n; i++, j += 4) { out[j] = R[i] * 255; out[j + 1] = G[i] * 255; out[j + 2] = B[i] * 255; out[j + 3] = 255; }
  return out;
}
const cl = (v) => v < 0 ? 0 : v > 1 ? 1 : v;

/* ── 2 · redes neuronales (papel «red») ── */
async function bytes(url, onp) { // se guardan aparte: no se vuelven a bajar con cada versión de la app
  let c = null; try { c = await caches.open(CACHE_M); const h = await c.match(url); if (h) return new Uint8Array(await h.arrayBuffer()); } catch (e) {}
  const r = await fetch(url); if (!r.ok) throw new Error('modelo ' + r.status);
  const tot = +r.headers.get('content-length') || 8.7e6, rd = r.body.getReader(), ch = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; if (onp) onp(Math.min(1, n / tot)); }
  const u = new Uint8Array(n); let o = 0; for (const x of ch) { u.set(x, o); o += x.length; }
  try { if (c) await c.put(url, new Response(u.slice(0))); } catch (e) {} return u;
}
const RED = { p: {} };
function loadOrt() { if (!RED.o) RED.o = import(ORT + 'ort.wasm.min.mjs').then((ort) => { ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; return ort; }).catch((e) => { RED.o = null; throw e; }); return RED.o; }
async function sess(k) { // solo una red cargada a la vez
  if (RED.k === k) return RED.s; if (RED.s) { try { await RED.s.release(); } catch (e) {} } RED.k = RED.s = null;
  const ort = await loadOrt(), b = await bytes(MODELS[k], k === 'arte' ? (v) => postMessage({ t: 'down', v }) : null); RED.s = await ort.InferenceSession.create(b, { executionProviders: ['wasm'], enableCpuMemArena: false, enableMemPattern: false }); RED.k = k; return RED.s;
}
async function subject(m) { // máscara del personaje (chica → tamaño de trabajo)
  const s = await sess('sujeto'), ort = await RED.o, N = m.area, n = N * N, x = new Float32Array(3 * n), A = [[m.R, .485, .229], [m.G, .456, .224], [m.B, .406, .225]];
  A.forEach((c, j) => { const r = resize(c[0], m.w, m.h, N, N); for (let i = 0; i < n; i++) x[j * n + i] = (r[i] - c[1]) / c[2]; });
  const y = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, N, N]) }))[s.outputNames[0]].data; return resize(Float32Array.from(y), N, N, m.w, m.h);
}
async function infer(m) { // m: {k, w, h, R, G, B, area}
  const s = await sess(m.k), ort = await RED.o, { w, h } = m, q = m.area / Math.sqrt(w * h), W = Math.max(64, Math.round(w * q / 8) * 8), H = Math.max(64, Math.round(h * q / 8) * 8), n = W * H, x = new Float32Array(3 * n), art = m.k === 'arte';
  (art ? [[m.R, 1, 0], [m.G, 1, 0], [m.B, 1, 0]] : [[m.B, 255, 103.939], [m.G, 255, 116.779], [m.R, 255, 123.68]]).forEach((c, j) => { const r = resize(c[0], w, h, W, H); for (let i = 0; i < n; i++) x[j * n + i] = r[i] * c[1] - c[2]; });
  const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) }), y = r[s.outputNames[0]].data, o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = art ? cl((1 - y[i]) * 1.4 - .03) : cl((y[i] - .4379) / .55);
  if (!m.borde) for (let yy = 0; yy < H; yy++) for (let e = 0; e < 3; e++) o[yy * W + e] = o[yy * W + W - 1 - e] = 0; // la red suele marcar un marco falso
  if (!m.borde) for (let xx = 0; xx < W; xx++) for (let e = 0; e < 3; e++) o[e * W + xx] = o[(H - 1 - e) * W + xx] = 0;
  return resize(o, W, H, w, h);
}
/* el motor le pide las líneas a la red */
let red = null, pend = new Map(), rid = 0; // red = [ayudantes]; las líneas usan dos a la vez si el aparato puede
const cierraRed = () => { if (red) red.forEach((r) => r.terminate()); red = null; };
const crop = (F, c) => { const o = new Float32Array(c[2] * c[3]); for (let y = 0; y < c[3]; y++) { const a = (c[1] + y) * P.w + c[0]; o.set(F.subarray(a, a + c[2]), y * c[2]); } return o; };
function suelta() { if (!pend.size) cierraRed(); } // devuelve la memoria
function net(k, area, c, S = P) { // c = [x, y, ancho, alto]: solo ese pedazo
  if (!red) red = []; let r = red.find((x) => !x.n) || (red.length && (red.length > 1 || k !== 'arte' || nivel > 0 || (self.navigator.hardwareConcurrency || 2) < 4) ? red.reduce((a, b) => b.n < a.n ? b : a) : null);
  if (!r) { r = new Worker(SELF, { type: 'module', name: 'red' }); r.n = 0; red.push(r); const yo = r;
    r.onmessage = (e) => { const m = e.data; if (m.t === 'down') { if (m.v < 1) postMessage({ t: 'prog', v: .1 + m.v * .3, down: true }); return; } yo.n--; const q = pend.get(m.id); if (!q) return; pend.delete(m.id); if (m.err) q[1](new Error(m.err)); else q[0](m.y); };
    r.onerror = (e) => { pend.forEach((q) => q[1](new Error(e.message || 'red'))); pend.clear(); cierraRed(); }; }
  r.n++;
  return new Promise((ok, ko) => { const id = ++rid, X = c ? [crop(S.R, c), crop(S.G, c), crop(S.B, c)] : [S.R.slice(), S.G.slice(), S.B.slice()]; pend.set(id, [ok, ko]); r.postMessage({ id, k, area, w: c ? c[2] : P.w, h: c ? c[3] : P.h, R: X[0], G: X[1], B: X[2], borde: !!c }, X.map((x) => x.buffer)); });
}
function gradEdges(sg) { // respaldo sin internet la primera vez: bordes clásicos
  const { w, h } = P, g = blur(P.L, w, h, sg), o = new Float32Array(w * h);
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) { const i = y * w + x; o[i] = Math.hypot(g[i + 1] - g[i - 1], g[i + w] - g[i - w]); }
  const s = Float32Array.from(o.filter((_, i) => i % 37 === 0)).sort(), m = s[(s.length * .965) | 0] || 1e-3;
  for (let i = 0; i < o.length; i++) o[i] = cl(o[i] / m * .62);
  return o;
}

/* ── 3 · repasar el dibujo ── */
function flow(F, w, h, sg, L, es = 5, ea = .9) { // promedia cada línea A LO LARGO de su dirección: une cortes y quita temblor sin cambiar la forma
  const n = w * h, g = box(F, w, h, 1), a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, u = g[i + 1] - g[i - 1], v = g[i + w] - g[i - w]; a[i] = u * u; b[i] = u * v; c[i] = v * v; }
  const A = blur(a, w, h, sg), B = blur(b, w, h, sg), C = blur(c, w, h, sg), act = box(F, w, h, 3), tx = a, ty = b, co = c, o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const d = A[i] - C[i], t = .5 * Math.atan2(2 * B[i], d) + Math.PI / 2; tx[i] = Math.cos(t); ty[i] = Math.sin(t); co[i] = Math.sqrt(d * d + 4 * B[i] * B[i]) / (A[i] + C[i] + 1e-6); }
  L = Math.round(L); const G = []; for (let k = 1; k <= L; k++) G.push(Math.exp(-k * k / (L * L / 2)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (act[i] < .012) continue; let s = F[i], q = 1; const cc = co[i];
    for (let d = -1; d < 2; d += 2) { let X = x, Y = y, px = tx[i] * d, py = ty[i] * d;
      for (let k = 0; k < L; k++) { X += px; Y += py; if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1) break; const xi = X | 0, yi = Y | 0, f = X - xi, e = Y - yi, j = yi * w + xi, v = (F[j] * (1 - f) + F[j + 1] * f) * (1 - e) + (F[j + w] * (1 - f) + F[j + w + 1] * f) * e, m = G[k] * cc; s += v * m; q += m; const jj = ((Y + .5) | 0) * w + ((X + .5) | 0), ux = tx[jj], uy = ty[jj], sg2 = ux * px + uy * py < 0 ? -1 : 1; px = ux * sg2; py = uy * sg2; } }
    o[i] = s / q;
  }
  const bl = blur(o, w, h, es); for (let i = 0; i < n; i++) o[i] = cl(o[i] + (o[i] - bl[i]) * ea); return o;
}
function grow(F, w, h, r) { // máximo en ventana
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const b = y * w; for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - r), e = Math.min(w - 1, x + r); k <= e; k++) { const v = F[b + k]; if (v > m) m = v; } t[b + x] = m; } }
  for (let y = 0; y < h; y++) for (let k = Math.max(0, y - r), e = Math.min(h - 1, y + r); k <= e; k++) { const b = y * w, c = k * w; for (let x = 0; x < w; x++) if (t[c + x] > o[b + x]) o[b + x] = t[c + x]; }
  return o;
}
function suave(F, w, h) { // 1-2-1: quita el escalón sin borrar las líneas finas
  const t = new Float32Array(F.length), o = new Float32Array(F.length); for (let y = 0; y < h; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) t[i] = F[i] * .5 + (F[i - 1] + F[i + 1]) * .25; for (let i = w; i < F.length - w; i++) o[i] = t[i] * .5 + (t[i - w] + t[i + w]) * .25; return o;
}
function fina(F, w, h, sp) { // deja solo el filo central de cada línea: trazo de pluma fina
  const n = w * h, g = blur(F, w, h, 1), o = new Float32Array(n), m = Math.ceil(sp) + 2;
  for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) { const i = y * w + x, v = g[i]; if (v < .05) continue; let best = 0; for (const [a, b] of [[1, 0], [0, 1], [.707, .707], [.707, -.707], [.924, .383], [.383, .924], [.924, -.383], [.383, -.924]]) { const dx = Math.round(a * sp), dy = Math.round(b * sp), d = Math.min(v - g[i + dy * w + dx], v - g[i - dy * w - dx]); if (d > best) best = d; } o[i] = best; }
  return o;
}
const q8 = (F, k = 1) => { const o = new Uint8Array(F.length); for (let i = 0; i < o.length; i++) o[i] = cl(F[i] * k) * 255; return o; };
const ss = (x, a, b) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function coher(F, w, h, sg) { // ¿hay dirección clara? pelo y contornos sí; grano y ruido no
  const n = w * h, g = box(F, w, h, 1), a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, u = g[i + 1] - g[i - 1], v = g[i + w] - g[i - w]; a[i] = u * u; b[i] = u * v; c[i] = v * v; }
  const A = blur(a, w, h, sg), B = blur(b, w, h, sg), C = blur(c, w, h, sg); for (let i = 0; i < n; i++) { const d = A[i] - C[i]; a[i] = Math.sqrt(d * d + 4 * B[i] * B[i]) / (A[i] + C[i] + 1e-6); } return a;
}
function marks() { // manchitas y líneas oscuras chiquitas (puntos de los bigotes, pupilas, poros grandes): salen directo de la foto
  const { w, h, L, u } = P, n = w * h, a = blur(L, w, h, 1.2 * u), b = blur(L, w, h, 2.1 * u), c = blur(L, w, h, 3.6 * u), far = blur(L, w, h, 6.4 * u), D = new Float32Array(n), ab = new Float32Array(n), m = blur(L, w, h, 14 * u); for (let i = 0; i < n; i++) ab[i] = Math.abs(L[i] - m[i]);
  const loc = blur(ab, w, h, 14 * u), dk = new Float32Array(n); for (let i = 0; i < n; i++) { dk[i] = cl((far[i] - a[i] - .05) / .08); D[i] = cl((Math.max(0, b[i] - a[i]) + Math.max(0, c[i] - b[i])) / (.03 + loc[i] * .9) * 1.1 - .15); }
  const F = flow(D, w, h, 1.7 * u, 3.5 * u, 4.2 * u, .5); for (let i = 0; i < n; i++) F[i] *= dk[i] * .8; P.dk = q8(dk); return q8(F);
}
function inkOf() { // modo dibujo: la tinta que YA está en el diseño, tal cual
  const { w, h, L, u } = P, n = w * h, a = blur(L, w, h, .6), bg = blur(grow(a, w, h, Math.round(9 * u)), w, h, 4 * u), F = new Float32Array(n); for (let i = 0; i < n; i++) F[i] = ss((bg[i] - a[i]) / Math.max(.14, bg[i] * .62), .22, .78);
  return flow(F, w, h, 1.3 * u, 2.5 * u, 4 * u, .4);
}
const suj = () => P.ok && P.tipo !== 'dibujo';
function realce(S) { // copia con luz, contraste y definición subidos: solo para encontrar la silueta y el personaje
  const { w, h, u } = P, { L, R, G, B } = S, n = w * h, H = hist(L), q = (p) => { let s = 0; for (let i = 0; i < 256; i++) { s += H[i]; if (s >= p * n) return i / 255; } return 1; }, lo = q(.02), hi = Math.max(lo + .15, q(.98)), g = Math.pow(2, -Math.max(-35, Math.min(45, (.46 - q(.5)) * 110)) / 60), k = 1 + Math.max(0, Math.min(55, (1 - hi + lo) * 90)) / 45, f = (t) => 1 / (1 + Math.exp(-(k - 1) * 4.2 * (t - .5))), a = f(0), b = f(1), c = (v) => { v = Math.pow(cl(v), g); return k < 1.01 ? v : (f(v) - a) / (b - a); };
  const o = { R: new Float32Array(n), G: new Float32Array(n), B: new Float32Array(n) }, Y = new Float32Array(n); for (let i = 0; i < n; i++) { o.R[i] = c(R[i]); o.G[i] = c(G[i]); o.B[i] = c(B[i]); Y[i] = .299 * o.R[i] + .587 * o.G[i] + .114 * o.B[i]; }
  const big = blur(Y, w, h, 26 * u), sm = blur(Y, w, h, 2.2 * u); for (let i = 0; i < n; i++) { const e = (Y[i] - big[i]) * .15 + (Y[i] - sm[i]) * .22; o.R[i] = cl(o.R[i] + e); o.G[i] = cl(o.G[i] + e); o.B[i] = cl(o.B[i] + e); } return o;
}
const pres = (F, r) => { const b = box(F, P.w, P.h, Math.round(r * P.u)); return q8(b, 9); };
function medio(E) { // escala media: el grano sin dirección baja, lo apoyado por la escala gruesa se queda
  const { w, h, u } = P, f = flow(E, w, h, 2.5 * u, 6 * u, 4.6 * u, .9), co = coher(E, w, h, 5.6 * u), g = box(P.f1f, w, h, Math.round(4 * u)); for (let i = 0; i < f.length; i++) f[i] *= Math.max(.3 + .7 * cl((co[i] - .25) / .2), cl((g[i] - .03) / .09)); return f;
}
function liso(L, x, y, a, b) { let lo = 1, hi = 0; for (let v = y; v < y + b; v += 2) for (let t = x; t < x + a; t += 2) { const q = L[v * P.w + t]; if (q < lo) lo = q; if (q > hi) hi = q; } return hi - lo < .06; } // papel vacío: no se gasta tiempo ahí
async function tiles(area, me, txt, v0, v1) { // recorre la foto por pedazos chicos (320 px de red): poca memoria, mismo detalle
  const { w, h } = P, z = area / Math.sqrt(w * h), S = Math.round(312 / z), ov = Math.round((P.tipo === 'dibujo' ? 32 : 48) / z), o = new Float32Array(w * h), W = new Float32Array(w * h), L = [];
  const ax = (N) => { const r = []; if (N <= S * 1.05) return [[0, N]]; const k = Math.ceil((N - ov) / (S - ov)); for (let i = 0; i < k; i++) r.push([Math.round(i * (N - S) / (k - 1)), S]); return r; };
  for (const [y, b] of ax(h)) for (const [x, a] of ax(w)) { if (P.ok) { let m = 0; for (let v = y; v < y + b; v += 9) for (let t = x; t < x + a; t += 9) m += P.Mw[v * w + t]; if (m * 81 < .01 * a * b) continue; } if (liso(P.S.L || P.L, x, y, a, b)) continue; L.push([x, y, a, b]); }
  let sig = 0, hechos = 0; const di = () => postMessage({ t: 'prog', v: v0 + (v1 - v0) * hechos / L.length, txt: txt + ' ' + Math.min(L.length, hechos + 1) + ' de ' + L.length + '…' }), va = async () => { while (sig < L.length) { const q = sig++; if (me !== job) return; di();
    const c = L[q], E = await net('arte', z * Math.sqrt(c[2] * c[3]), c, P.S); if (me !== job) return; hechos++; for (let y = 0; y < c[3]; y++) { const wy = Math.min(c[1] ? y + 1 : 1e9, c[1] + c[3] < h ? c[3] - y : 1e9); for (let x = 0; x < c[2]; x++) { const k = Math.max(.01, Math.min(1, Math.min(wy, c[0] ? x + 1 : 1e9, c[0] + c[2] < w ? c[2] - x : 1e9) / ov)), i = (c[1] + y) * w + c[0] + x; o[i] += E[y * c[2] + x] * k; W[i] += k; } } } };
  const uno = va(); if (nivel < 1 && (self.navigator.hardwareConcurrency || 2) > 3) { while (!hechos && me === job && L.length) await Promise.race([uno, new Promise((r) => setTimeout(r, 120))]); await Promise.all([uno, va()]); } else await uno; // el segundo ayudante entra cuando la red ya está bajada y guardada
  if (me !== job) return null;
  for (let i = 0; i < o.length; i++) if (W[i]) o[i] /= W[i]; return o;
}
/* ── 3b · herramientas del entintador ── */
function gauss(F, w, h, sg) { // gaussiana exacta (separable): para radios chicos el box se queda corto
  const r = Math.max(1, Math.ceil(sg * 3)), K = new Float32Array(2 * r + 1); let s = 0; for (let k = -r; k <= r; k++) s += K[k + r] = Math.exp(-k * k / (2 * sg * sg)); for (let k = 0; k < K.length; k++) K[k] /= s;
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const b = y * w; for (let x = 0; x < w; x++) { let v = 0; for (let k = -r; k <= r; k++) { const X = x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k; v += F[b + X] * K[k + r]; } t[b + x] = v; } }
  for (let y = 0; y < h; y++) { const b = y * w; for (let k = -r; k <= r; k++) { const Y = y + k < 0 ? 0 : y + k >= h ? h - 1 : y + k, c = Y * w, q = K[k + r]; for (let x = 0; x < w; x++) o[b + x] += t[c + x] * q; } }
  return o;
}
function chamfer(B, w, h) { // distancia a la orilla, dentro de la tinta (aprox. euclidiana); fuera de la tinta = 0
  const D = new Float32Array(w * h), q = 1.4142; for (let i = 0; i < D.length; i++) D[i] = B[i] ? 1e6 : 0;
  for (let x = 0; x < w; x++) { if (D[x]) D[x] = 1; const j = (h - 1) * w + x; if (D[j]) D[j] = 1; } for (let y = 0; y < h; y++) { const i = y * w; if (D[i]) D[i] = 1; if (D[i + w - 1]) D[i + w - 1] = 1; }
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) { let v = D[i]; if (!v) continue; let t = D[i - 1] + 1; if (t < v) v = t; t = D[i - w] + 1; if (t < v) v = t; t = D[i - w - 1] + q; if (t < v) v = t; t = D[i - w + 1] + q; if (t < v) v = t; D[i] = v; }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2, i = y * w + x; x > 0; x--, i--) { let v = D[i]; if (!v) continue; let t = D[i + 1] + 1; if (t < v) v = t; t = D[i + w] + 1; if (t < v) v = t; t = D[i + w + 1] + q; if (t < v) v = t; t = D[i + w - 1] + q; if (t < v) v = t; D[i] = v; }
  return D;
}
function thin(B, w, h) { // esqueleto (Zhang-Suen): el centro de cada línea, de 1 px
  const S = B.slice(); let cand = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (S[i]) cand.push(i); }
  for (let it = 0; it < 60 && cand.length; it++) { let any = false;
    for (let pass = 0; pass < 2; pass++) { const del = [];
      for (const i of cand) { if (!S[i]) continue; const p2 = S[i - w], p3 = S[i - w + 1], p4 = S[i + 1], p5 = S[i + w + 1], p6 = S[i + w], p7 = S[i + w - 1], p8 = S[i - 1], p9 = S[i - w - 1], N = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (N < 2 || N > 6) continue;
        const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2); if (A !== 1) continue;
        if (pass ? (p2 && p4 && p8) || (p2 && p6 && p8) : (p2 && p4 && p6) || (p4 && p6 && p8)) continue; del.push(i); }
      for (const i of del) S[i] = 0; if (del.length) any = true; }
    if (!any) break; const nc = []; for (const i of cand) if (S[i]) { const y = (i / w) | 0, x = i % w; if (x > 1 && y > 1 && x < w - 2 && y < h - 2) nc.push(i); } cand = nc; }
  return S;
}
function pelaje() { // pelo y melena: los surcos oscuros finos entre mechones, con dirección clara, unidos a lo largo
  if (P.fur) return P.fur; const { w, h, u, L } = P, n = w * h, sg = 2 * u, G = gauss(L, w, h, sg), V = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, xx = G[i + 1] - 2 * G[i] + G[i - 1], yy = G[i + w] - 2 * G[i] + G[i - w], xy = (G[i + w + 1] - G[i + w - 1] - G[i - w + 1] + G[i - w - 1]) / 4, t = (xx + yy) / 2, d = Math.sqrt((xx - yy) * (xx - yy) / 4 + xy * xy); V[i] = Math.max(0, t + d) * sg * sg; }
  const co = coher(G, w, h, 4 * u); for (let i = 0; i < n; i++) V[i] *= cl((co[i] - .15) / .4);
  const F = flow(V, w, h, 2 * u, 6 * u, 3 * u, .3), sm = []; for (let i = 0; i < n; i += 13) sm.push(F[i]); sm.sort((a, b) => a - b); const m = sm[(sm.length * .993) | 0] || 1e-3;
  for (let i = 0; i < n; i++) F[i] = cl(F[i] / m); P.fur = F; return F;
}
const lkey = (L) => { if (!L || !L.length) return '0'; let s = 0; for (const x of L) s += x.p.length * 7 + x.s * 3 + x.w; return L.length + ':' + s.toFixed(1); };
/* ── 3c · ENTINTADOR: cada línea se sigue por su centro y se vuelve a dibujar como trazo de pluma ──
   Nada de umbrales sobre manchas: se busca la cresta de cada línea (Hessiano), se recorre punto por punto, se unen los cortes
   y se pinta con grosor según su fuerza: contorno firme, vetas y pelo finos, puntas afiladas. */
function crestas(D) { // → trazos crudos {p:[x,y…], s:[fuerza…], a, b: ¿la punta toca otra línea?}
  const { w, h, u } = P, n = w * h, sg = Math.max(.85, 1.05 * u), G = gauss(D, w, h, sg), S = new Float32Array(n), M = new Uint8Array(n), gn = sg * sg * 2.6;
  const at = (X, Y) => { const x = X | 0, y = Y | 0, f = X - x, e = Y - y, i = y * w + x; return (G[i] * (1 - f) + G[i + 1] * f) * (1 - e) + (G[i + w] * (1 - f) + G[i + w + 1] * f) * e; };
  const OX = new Int8Array(n), OY = new Int8Array(n); // corrimiento al centro exacto (en 1/100 de pixel)
  for (let y = 3; y < h - 3; y++) for (let x = 3, i = y * w + 3; x < w - 3; x++, i++) { if (G[i] < .025) continue;
    const xx = G[i + 1] - 2 * G[i] + G[i - 1], yy = G[i + w] - 2 * G[i] + G[i - w], xy = (G[i + w + 1] - G[i + w - 1] - G[i - w + 1] + G[i - w - 1]) / 4, t = (xx + yy) / 2, d = Math.sqrt((xx - yy) * (xx - yy) / 4 + xy * xy), l = t - d; if (l >= 0) continue;
    const s = Math.min(1, -l * gn) * .6 + Math.min(1, G[i] * 1.5) * .4 * Math.min(1, -l * gn * 6); if (s < .045) continue;
    const an = .5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2, nx = Math.cos(an), ny = Math.sin(an), a = at(x + nx, y + ny), b = at(x - nx, y - ny), c = G[i]; // normal = dirección de más curvatura
    const q = a + b - 2 * c; if (q > -1e-7) continue; const o = (b - a) / (2 * q); if (Math.abs(o) > .8) continue; M[i] = 1; S[i] = s; OX[i] = o * nx * 100; OY[i] = o * ny * 100; }
  const K = thin(M, w, h); for (let i = w + 1; i < n - w - 1; i++) if (K[i]) { const N = K[i - w], E = K[i + 1], S2 = K[i + w], W = K[i - 1]; if ((N && E && !K[i + w - 1] && !S2 && !W) || (E && S2 && !K[i - w - 1] && !N && !W) || (S2 && W && !K[i - w + 1] && !N && !E) || (W && N && !K[i + w + 1] && !S2 && !E)) K[i] = 0; } // sin escalones
  const N8 = [1, w + 1, w, w - 1, -1, -w - 1, -w, -w + 1], J = new Int32Array(n), cl0 = [];
  const deg = (i) => { let k = 0; for (let q = 0; q < 8; q++) if (!K[i + N8[q]] && K[i + N8[(q + 1) & 7]]) k++; return k; }; // cuántas líneas salen de aquí
  const jun = []; for (let i = w + 1; i < n - w - 1; i++) if (K[i] && deg(i) > 2) { J[i] = -1; jun.push(i); }
  for (const i0 of jun) { if (J[i0] !== -1) continue; const id = cl0.length + 1, st = [i0]; let sx = 0, sy = 0, k = 0; J[i0] = id; while (st.length) { const i = st.pop(); sx += i % w + OX[i] / 100; sy += ((i / w) | 0) + OY[i] / 100; k++; for (const d of N8) if (J[i + d] === -1) { J[i + d] = id; st.push(i + d); } } cl0.push({ x: sx / k, y: sy / k, e: [] }); }
  const V = new Uint8Array(n), C = [];
  const walk = (i0) => { const L = [i0]; V[i0] = 1; let i = i0; for (;;) { let j = -1; for (const d of N8) { const q = i + d; if (K[q] && !V[q] && !J[q]) { j = q; if (d === 1 || d === -1 || d === w || d === -w) break; } } if (j < 0) break; V[j] = 1; L.push(j); i = j; } return L; };
  const jn = (i) => { for (const d of N8) if (J[i + d] > 0) return J[i + d]; return 0; };
  const mk = (L, loop) => { const p = [], s = []; for (const i of L) { p.push(i % w + OX[i] / 100, ((i / w) | 0) + OY[i] / 100); s.push(S[i]); } const c = { p, s, a: 0, b: 0, loop }; if (loop) { p.push(p[0], p[1]); s.push(s[0]); } else { const ja = jn(L[0]), jb = jn(L[L.length - 1]); if (ja && (L.length > 1 || !jb || ja !== jb)) { c.a = ja; p.unshift(cl0[ja - 1].x, cl0[ja - 1].y); s.unshift(s[0]); } if (jb && (L.length > 1 || !ja)) { c.b = jb; p.push(cl0[jb - 1].x, cl0[jb - 1].y); s.push(s[s.length - 1]); } } return c; };
  for (let i = w + 1; i < n - w - 1; i++) if (K[i] && !V[i] && !J[i]) { let k = 0; for (const d of N8) if (K[i + d] && !J[i + d]) k++; if (k < 2) C.push(mk(walk(i), false)); }
  for (let i = w + 1; i < n - w - 1; i++) if (K[i] && !V[i] && !J[i]) { const L = walk(i), e = L[L.length - 1], dx = Math.abs(e % w - i % w), dy = Math.abs(((e / w) | 0) - ((i / w) | 0)); C.push(mk(L, L.length > 6 && dx < 2 && dy < 2)); }
  // en cada cruce, las dos puntas que siguen derecho son la misma línea
  C.forEach((c, k) => { if (c.a) cl0[c.a - 1].e.push([k, 0]); if (c.b) cl0[c.b - 1].e.push([k, 1]); });
  return une(C, cl0.map((j) => j.e), .55);
}
const rumbo = (c, end, r) => { const p = c.p, n = p.length / 2, m = Math.min(n - 1, r), a = end ? n - 1 : 0, b = end ? n - 1 - m : m, x = p[2 * a] - p[2 * b], y = p[2 * a + 1] - p[2 * b + 1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }; // hacia afuera de la punta
function une(C, G, cs) { // junta de dos en dos las puntas mejor alineadas de cada grupo
  const lk = C.map(() => [null, null]), dead = new Uint8Array(C.length), out = [];
  for (const E of G) { const q = []; for (let a = 0; a < E.length; a++) for (let b = a + 1; b < E.length; b++) { if (E[a][0] === E[b][0]) continue; const u = rumbo(C[E[a][0]], E[a][1], 9), v = rumbo(C[E[b][0]], E[b][1], 9), d = -(u[0] * v[0] + u[1] * v[1]); if (d > cs) q.push([d, E[a], E[b]]); }
    q.sort((x, y) => y[0] - x[0]); for (const [, a, b] of q) if (!lk[a[0]][a[1]] && !lk[b[0]][b[1]]) { lk[a[0]][a[1]] = b; lk[b[0]][b[1]] = a; } }
  for (let k = 0; k < C.length; k++) { if (dead[k]) continue; let c = k, e = 0, g = 0, loop = false; while (lk[c][e] && g++ < C.length) { const t = lk[c][e]; c = t[0]; e = 1 - t[1]; if (c === k && e === 0) { loop = true; break; } }
    const p = [], s = []; let A = C[c][e ? 'b' : 'a'], B = 0, end = e; for (;;) { dead[c] = 1; const o = C[c], n = o.s.length; for (let i = 0; i < n; i++) { const j = end ? n - 1 - i : i; if (i || !p.length) { p.push(o.p[2 * j], o.p[2 * j + 1]); s.push(o.s[j]); } } const t = lk[c][1 - end]; B = C[c][end ? 'a' : 'b']; if (!t || dead[t[0]]) break; c = t[0]; end = t[1]; }
    out.push({ p, s, a: loop ? 0 : A, b: loop ? 0 : B, loop: loop || C[k].loop }); }
  return out;
}
function largo(p) { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; }
function elige(C, p) { // qué trazos entran: cuenta la fuerza Y el largo (una veta tenue pero larga es dibujo; una rayita suelta es ruido)
  const { w, h, u } = P, M = p.fon && suj() ? P.Mw : null, Q = localG(p), d = p.det / 100, c = p.lim / 100, T0 = .50 - .36 * d, gap = (3 + (p.flu || 0) / 100 * 14) * u, mn = (4 + c * 16) * u, o = [], pq = ((p.pts == null ? 50 : p.pts) - 50) / 250;
  for (const k of C) { const n = k.s.length, x = [], sm = new Float32Array(n); { let a = 0; const r = Math.round(3 * u); for (let i = 0; i < n; i++) { let s = 0, q = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { s += k.s[j]; q++; } sm[i] = s / q; } }
    const T = (i) => { if (!Q) return T0; const v = Q[(k.p[2 * i + 1] | 0) * w + (k.p[2 * i] | 0)]; return T0 * (v > 0 ? 1 - .75 * v : 1 - 1.6 * v); };
    let a = -1, z = -1; const runs = []; for (let i = 0; i < n; i++) { const ok = sm[i] > T(i) * .55 && !(M && M[(k.p[2 * i + 1] | 0) * w + (k.p[2 * i] | 0)] < .5); if (ok) { if (a < 0) a = i; else if (i - z > gap) { runs.push([a, z]); a = i; } z = i; } } if (a >= 0) runs.push([a, z]);
    for (const [i, j] of runs) { const m = j - i + 1; if (m < 2) continue; const pt = k.p.slice(2 * i, 2 * j + 2), L = largo(pt), all = m > n - 2; let s = 0, t = 0; for (let v = i; v <= j; v++) { s += sm[v]; t += T(v); } s /= m; t /= m;
      const A = i < 2 ? k.a : 0, B = j > n - 3 ? k.b : 0, tie = (A ? 1 : 0) + (B ? 1 : 0), loop = k.loop && all; if (!loop && L < mn * (tie === 2 ? .5 : tie ? .8 : 1) && !(s > .62 - pq && L > 2.5 * u)) continue;
      const sc = s * Math.min(1.5, Math.pow(Math.max(L, 1) / (26 * u), .4)) * (1 + .12 * tie) * (loop ? 1.3 : 1); if (sc < t) continue; o.push({ p: pt, s: Array.from(sm.subarray(i, j + 1)), a: A, b: B, loop }); } }
  return o;
}
function cierra(C, r) { // puntas sueltas: siguen su dirección hasta la línea o punta más cercana (cierra pétalos, capullos y ramas cortadas)
  const { w, h } = P, id = new Int32Array(w * h), put = (c, k) => { for (let i = 0; i < c.p.length; i += 2) { const x = Math.round(c.p[i]), y = Math.round(c.p[i + 1]); if (x >= 0 && y >= 0 && x < w && y < h) id[y * w + x] = (k + 1) * 4 + (i < 6 ? 1 : i > c.p.length - 8 ? 2 : 0); } }; C.forEach(put);
  const G = [], R = Math.ceil(r); C.forEach((c, k) => { if (c.loop) return; const n = c.p.length; for (let e = 0; e < 2; e++) { if (e ? c.b : c.a) continue; const d = rumbo(c, e, 8), x = e ? c.p[n - 2] : c.p[0], y = e ? c.p[n - 1] : c.p[1]; let best = 1e9, bj = 0, bx = 0, by = 0;
    for (let v = -R; v <= R; v++) for (let t = -R; t <= R; t++) { const X = Math.round(x) + t, Y = Math.round(y) + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = id[Y * w + X]; if (!j) continue; const q = Math.hypot(t, v); if (q > r || q < .5) continue; const o = (j >> 2) - 1, co = (t * d[0] + v * d[1]) / q, tip = j & 3; if (o === k && (n < 40 || (e ? !(tip === 1) : !(tip === 2)))) continue; if (co < (q < 3 ? 0 : tip ? .5 : .72)) continue; const f = q * (1.9 - co) * (tip ? .75 : 1); if (f < best) { best = f; bj = j; bx = X; by = Y; } }
    if (best < 1e9) { const m = Math.max(1, Math.round(Math.hypot(bx - x, by - y))), s = e ? c.s[c.s.length - 1] : c.s[0]; for (let i = 1; i <= m; i++) { const X = x + (bx - x) * i / m, Y = y + (by - y) * i / m; if (e) { c.p.push(X, Y); c.s.push(s); } else { c.p.unshift(X, Y); c.s.unshift(s); } } if (e) c.b = -1; else c.a = -1; if (bj & 3) { const o = C[(bj >> 2) - 1]; if ((bj & 3) === 1) o.a = o.a || -1; else o.b = o.b || -1; } } } });
  return C;
}
function pinta(C, F, w, h) { // campo de distancia: orilla exacta, nítida a cualquier tamaño de impresión
  for (const c of C) { const p = c.q, r = c.r; for (let i = 0; i + 3 < p.length; i += 2) { const x0 = p[i], y0 = p[i + 1], dx = p[i + 2] - x0, dy = p[i + 3] - y0, l2 = dx * dx + dy * dy || 1e-6, a = r[i >> 1], b = r[(i >> 1) + 1], m = Math.max(a, b) + 1.4, X0 = Math.max(0, Math.ceil(Math.min(x0, x0 + dx) - m)), X1 = Math.min(w - 1, Math.floor(Math.max(x0, x0 + dx) + m)), Y0 = Math.max(0, Math.ceil(Math.min(y0, y0 + dy) - m)), Y1 = Math.min(h - 1, Math.floor(Math.max(y0, y0 + dy) + m));
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2)), v = .5 + (a + (b - a) * t - Math.hypot(x - x0 - dx * t, y - y0 - dy * t)) * .36, j = y * w + x; if (v > F[j]) F[j] = v; } } }
}
function boceto() { // mientras llega la red (o sin internet): las orillas del dibujo, no manchas rellenas
  const { w, h, u, L } = P, n = w * h, a = gauss(L, w, h, .8 * u), b = blur(L, w, h, 3.2 * u), D = new Float32Array(n); for (let i = 0; i < n; i++) D[i] = cl((b[i] - a[i]) * 5.5); return D;
}
function vetas() { // dibujos a color: las rayas tenues y largas del coloreado (vetas de pétalo, hojas, plumas) que la red no marca; salen de la propia imagen
  if (P.vt) return P.vt; const { w, h, u, L } = P, n = w * h, a = gauss(L, w, h, .8 * u), b = blur(L, w, h, 4.5 * u), D = new Float32Array(n); for (let i = 0; i < n; i++) D[i] = b[i] > .3 ? cl((b[i] - a[i]) * 17) : 0;
  const F = flow(D, w, h, 2.4 * u, 7 * u, 3 * u, 0), C = crestas(F), o = []; P.vt = o;
  for (const c of C) { const l = largo(c.p), m = c.p.length; if (l < 24 * u) continue; const r = Math.hypot(c.p[m - 2] - c.p[0], c.p[m - 1] - c.p[1]); if (r < l * .82) continue; let s = 0; for (const v of c.s) s += v; o.push({ p: c.p, s: s / c.s.length, l }); }
  return o;
}
function limpia(p) { // → campo 0..255 (128 = orilla de la tinta)
  const { w, h, u } = P, n = w * h, g = p.gro / 100, sv = p.sil == null ? .5 : p.sil / 100, pe = (p.pelo || 0) / 100, kr = pe > .02 ? pe : 0;
  if (!P.rg || P.rg.k !== kr) { let D = P.ln || (P.lp = P.lp || boceto()); if (kr) { const Fu = pelaje(); D = D.slice(); for (let i = 0; i < n; i++) { const v = Fu[i] * (.35 + pe * .75); if (v > D[i]) D[i] = v; } } P.rg = { k: kr, D: kr ? D : null, C: crestas(D) }; P.lc = null; }
  const k1 = [p.det, p.lim, p.flu || 0, p.pts, p.glob || 0, !!(p.fon && suj()), lkey(p.loc)].join('|');
  if (!P.lc || P.lc.k !== k1) { let C = cierra(elige(P.rg.C, p), (4 + (p.flu || 0) / 100 * 14) * u); for (const c of C) { if (c.loop) { const m = c.p.length; if (c.p[0] !== c.p[m - 2] || c.p[1] !== c.p[m - 1]) { c.p.push(c.p[0], c.p[1]); c.s.push(c.s[0]); } } c.q = smooth(Float32Array.from(c.p), 1.7 * u); }
    // ¿qué parte del trazo es la silueta? lo que mira hacia afuera del diseño
    const B = new Uint8Array(n), T = new Float32Array(n); for (const c of C) c.r = new Float32Array(c.s.length).fill(.8 * u); pinta(C, T, w, h); const f = new Uint8Array(n); for (let i = 0; i < n; i++) f[i] = T[i] > .5 ? 0 : 1; const dx = chamfer(f, w, h), st = new Int32Array(n); let a = 0, b = 0; const push = (j) => { if (!B[j] && dx[j] > 4 * u) { B[j] = 1; st[b++] = j; } }; for (let x = 0; x < w; x++) { push(w + x); push((h - 2) * w + x); } for (let y = 1; y < h - 1; y++) { push(y * w + 1); push(y * w + w - 2); }
    while (a < b) { const q = st[a++], x = q % w, y = (q / w) | 0; if (x > 1) push(q - 1); if (x < w - 2) push(q + 1); if (y > 1) push(q - w); if (y < h - 2) push(q + w); } for (let i = 0; i < n; i++) f[i] = B[i] ? 0 : 1; const de = chamfer(f, w, h); // distancia al «afuera»
    for (const c of C) { c.o = new Float32Array(c.s.length); for (let i = 0; i < c.o.length; i++) c.o[i] = de[Math.max(0, Math.min(h - 1, Math.round(c.q[2 * i + 1]))) * w + Math.max(0, Math.min(w - 1, Math.round(c.q[2 * i])))] < 6.5 * u ? 1 : 0; }
    P.lc = { k: k1, C }; }
  // capa 1 · PLUMA FINA: el detalle tal como lo dibuja la red, afilado contra lo que tiene alrededor (así una zona oscura no se vuelve mancha)
  const kf = [kr, p.flu || 0].join('|'); if (!P.pf || P.pf.k !== kf) { const D = P.rg.D || P.ln || P.lp, A = gauss(D, w, h, .42 * u); P.pf = { k: kf, E: flow(A, w, h, 1.05 * u, (1 + (p.flu || 0) / 100 * 4) * u, 3 * u, 0), H: gauss(D, w, h, 3.2 * u) }; P.pf.X = gauss(grow(P.pf.E, w, h, Math.max(1, Math.round(2 * u))), w, h, 1.6 * u); }
  const { E, H, X } = P.pf, M = p.fon && suj() ? P.Mw : null, Q = localG(p), d = p.det / 100, c1 = p.lim / 100, F = new Float32Array(n), C = P.lc.C, rel = .50 - g * .46, t0 = .165 - .185 * d;
  for (let i = 0; i < n; i++) { if (X[i] < .06 || (M && M[i] < .5)) continue; const t = Q ? t0 * (Q[i] > 0 ? 1 - .7 * Q[i] : 1 - 2.4 * Q[i]) : t0, v = .5 + (E[i] - .5 * H[i] - t - rel * Math.max(0, X[i] - .5 * H[i] - t)) * 2.3; if (v > 0) F[i] = v > 1 ? 1 : v; }
  { const V = new Uint8Array(n), st = new Int32Array(n), mn = (3.5 + c1 * 22) * u, pq = ((p.pts == null ? 50 : p.pts) - 50) / 200; // fuera motitas y rayitas sueltas; un punto bien marcado (pupila, perla) se queda
    for (let s0 = 0; s0 < n; s0++) { if (V[s0] || F[s0] < .5) continue; let a = 0, b = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, top = 0; st[b++] = s0; V[s0] = 1; while (a < b) { const q = st[a++], x = q % w, y = (q / w) | 0; if (E[q] > top) top = E[q]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let v = -1; v < 2; v++) for (let t = -1; t < 2; t++) { const X2 = x + t, Y2 = y + v; if (X2 < 0 || Y2 < 0 || X2 >= w || Y2 >= h) continue; const j = Y2 * w + X2; if (!V[j] && F[j] >= .5) { V[j] = 1; st[b++] = j; } } }
      const dg = Math.hypot(x1 - x0, y1 - y0); if (dg < mn && !(top > .5 - pq && b > 5 * u * u)) for (let k = 0; k < b; k++) V[st[k]] = 2; }
    for (let i = 0; i < n; i++) if (V[i] === 2) F[i] = 0; else if (!V[i] && F[i] > 0) { let k = 0; if (V[i - 1] === 1 || V[i + 1] === 1 || V[i - w] === 1 || V[i + w] === 1) k = 1; if (!k) F[i] = Math.min(F[i], .3); } }
  // capa 2 · TRAZO CONTINUO: contornos completos y vetas largas de punta afilada; donde el dibujo es denso manda la pluma fina
  const base = (.5 + g * 1.35) * u, Z = [];
  for (const c of C) { const m = c.s.length, r = c.r, L = [0]; for (let i = 1; i < m; i++) L.push(L[i - 1] + Math.hypot(c.q[2 * i] - c.q[2 * i - 2], c.q[2 * i + 1] - c.q[2 * i - 1])); if (L[m - 1] < 12 * u && !c.loop) continue; const R = Math.round(8 * u); let s = 0, o = 0, k = 0, a = 0, b = -1, i0 = -1; const ok = new Uint8Array(m);
    for (let i = 0; i < m; i++) { while (b < Math.min(m - 1, i + R)) { b++; s += c.s[b]; o += c.o[b]; k++; } while (a < i - R) { s -= c.s[a]; o -= c.o[a]; a++; k--; } const f = ss(s / k, .12, .62), e = o / k, j = Math.max(0, Math.min(h - 1, Math.round(c.q[2 * i + 1]))) * w + Math.max(0, Math.min(w - 1, Math.round(c.q[2 * i]))); let v = base * (.40 + .68 * f) * (1 + e * sv * .9);
      const tp = 12 * u; if (!c.loop) { if (!c.a) v *= .35 + .65 * Math.min(1, L[i] / tp); if (!c.b) v *= .35 + .65 * Math.min(1, (L[m - 1] - L[i]) / tp); } r[i] = Math.max(.4 * u, v); ok[i] = e > .5 || H[j] < .2 ? 1 : 0; }
    for (let i = 0; i <= m; i++) { if (i < m && ok[i]) { if (i0 < 0) i0 = i; } else if (i0 >= 0) { if (L[i - 1] - L[i0] > 7 * u || i - i0 === m) Z.push({ q: c.q.subarray(2 * i0, 2 * i), r: r.subarray(i0, i) }); i0 = -1; } } }
  if (P.tipo === 'dibujo' && d > .45 && !p.fino) { const N = grow(F, w, h, Math.round(2.6 * u)), tv = .56 - .5 * d; // una veta solo entra donde no hay ya línea
    for (const c of vetas()) { if (c.s < tv) continue; const q = smooth(Float32Array.from(c.p), 4 * u), m = q.length / 2; let i0 = -1; for (let i = 0; i <= m; i++) { const j = i < m ? (q[2 * i + 1] | 0) * w + (q[2 * i] | 0) : 0, ok = i < m && N[j] < .5 && H[j] < .16 && !(M && M[j] < .5) && !(Q && Q[j] < -.3); if (ok) { if (i0 < 0) i0 = i; } else if (i0 >= 0) { const k = i - i0; if (k > 18 * u) { const r = new Float32Array(k); for (let z = 0; z < k; z++) r[z] = Math.max(.42 * u, base * .62 * Math.min(1, .35 + 2.2 * Math.min(z, k - 1 - z) / k)); Z.push({ q: q.subarray(2 * i0, 2 * i), r }); } i0 = -1; } } } }
  pinta(Z, F, w, h); const o = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) o[i] = F[i] * 255;
  if (p.neg) { const tg = tonal(10), k = Math.min(.24, cuts(tg, 6)[0]); for (let i = 0; i < n; i++) { const v = cl(.5 + (k - tg[i]) * 14) * 255; if (v > o[i] && !(M && M[i] < .5)) o[i] = v; } }
  return o;
}
async function lineaLimpia(me) { // la red sobre una copia suavizada (sin grano), una sola pasada a ~1024 px (modo ligero: ~760)
  const Q = P, { w, h, u, L, R, G, B } = Q, n = w * h, Ls = Q.tipo === 'dibujo' ? L : guided(L, w, h, Math.max(2, Math.round(3.2 * u)), .002), S = { R: new Float32Array(n), G: new Float32Array(n), B: new Float32Array(n) };
  for (let i = 0; i < n; i++) { const e = Ls[i] - L[i]; S.R[i] = cl(R[i] + e); S.G[i] = cl(G[i] + e); S.B[i] = cl(B[i] + e); } Q.S = S; // solo se suaviza la luz: el color queda igual
  const dib = Q.tipo === 'dibujo', side = Math.min(nivel > 0 ? 760 : dib ? 1600 : 1100, Math.max(w, h)), area = side * Math.sqrt(w * h) / Math.max(w, h);
  const E = await tiles(area, me, 'Dibujando las líneas:', .3, 1); if (!E) return null; Q.ln = E; Q.lp = null; Q.lc = Q.rg = Q.pf = null; return E;
}
function localG(p) { // pincel de detalle + «a todo el diseño»
  let Q = local(p.loc); const g = (p.glob || 0) / 100; if (!g) return Q; if (!Q) Q = new Float32Array(P.w * P.h);
  for (let i = 0; i < Q.length; i++) Q[i] = Math.max(-1, Math.min(1, Q[i] + g)); return Q;
}
function local(S) { // mapa del pincel de detalle: +1 más, −1 menos (en cuadritos de 8 px, con orilla suave)
  if (!S || !S.length) return null; const { w, h } = P, W = Math.ceil(w / 8), H = Math.ceil(h / 8), m = new Float32Array(W * H);
  for (const s of S) { const r = s.w / 16, q = s.p, dot = (cx, cy) => { for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x++) if (Math.hypot(x - cx, y - cy) <= r) m[y * W + x] = s.s; };
    for (let k = 0; k < q.length; k += 2) { const a = q[Math.max(0, k - 2)] / 8, b = q[Math.max(1, k - 1)] / 8, n = Math.max(1, Math.ceil(Math.hypot(q[k] / 8 - a, q[k + 1] / 8 - b))); for (let t = 0; t <= n; t++) dot(a + (q[k] / 8 - a) * t / n, b + (q[k + 1] / 8 - b) * t / n); } }
  return resize(box(m, W, H, 1), W, H, w, h);
}
function lines(p) { // → campo 0..255: 128 es la orilla de la tinta (al imprimir se agranda y sigue nítido)
  const pt = p.est === 'puntos', { w, h, fd, p2, u } = P, p3 = P.tipo === 'dibujo' ? P.pi : P.p3, f1 = pt || !P.f1 ? P.t1 : P.f1, f2 = pt ? null : P.f2, f3 = P.tipo === 'dibujo' ? P.ink : pt ? null : P.f3, sil = pt ? null : P.sil, d = p.det / 100, n = w * h, c = p.lim / 100, T = (x) => .36 - .30 * Math.pow(x, .75), t = T(d), F = new Float32Array(n), M = p.fon && suj() ? P.Mw : null, Q = localG(p), dib = P.tipo === 'dibujo', K2 = [], K3 = [], KD = [], KT = [];
  for (let i = 0; i <= 100; i++) { const x = i / 100; K2.push(f2 ? ss(x, .18, .42) : 0); K3.push(f3 ? (dib ? 1 : ss(x, .4, .66)) : 0); KD.push(fd ? ss(x, .35, .65) : 0); KT.push(t / T(x)); }
  for (let i = 0; i < n; i++) { const x = Q ? Math.max(0, Math.min(100, Math.round((d + Q[i] * .55) * 100))) : p.det | 0, a2 = K2[x], a3 = K3[x]; let v;
    if (dib) v = Math.max(f3 ? f3[i] : 0, f2 ? f2[i] * a2 * .8 * (1 - (p3 ? p3[i] / 255 : 0)) : 0);
    else { v = f1[i] * (a2 ? 1 - .85 * a2 * p2[i] / 255 : 1); if (a2) v = Math.max(v, f2[i] * a2 * (a3 ? 1 - .85 * a3 * p3[i] / 255 : 1)); if (a3) v = Math.max(v, f3[i] * a3); if (KD[x]) v = Math.max(v, fd[i] * KD[x]); if (sil) v = Math.max(v, sil[i]); }
    v = Math.min(1, v / 255 * KT[x]); F[i] = M ? v * M[i] : v; }
  // componentes: se quita lo suelto y chiquito según «Limpieza»
  const lab = new Uint8Array(n), st = new Int32Array(n), min = (8 + c * c * 110 + (1 - d) * 8) * u, lo = t * .6;
  for (let s0 = 0; s0 < n; s0++) { if (lab[s0] || F[s0] < t) continue; let a = 0, b = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, sum = 0, top = 0; st[b++] = s0; lab[s0] = 1;
    while (a < b) { const q = st[a++], x = q % w, y = (q / w) | 0; sum += F[q]; if (F[q] > top) top = F[q]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!lab[j] && F[j] > lo) { lab[j] = 1; st[b++] = j; } } }
    if (Math.max(Math.hypot(x1 - x0, y1 - y0), b > 140 * u * u ? Math.sqrt(b) * 4.5 : 0) * (.6 + sum / b) + (top > .34 ? 6 * u * (1 - c) : 0) < min) for (let k = 0; k < b; k++) lab[st[k]] = 2; }
  const K = new Float32Array(n); for (let i = 0; i < n; i++) if (lab[i] === 1) K[i] = F[i]; else if (lab[i] === 2) F[i] = 0;
  // grosor parejo: se compara cada punto con lo más fuerte de su propia línea
  const g = p.gro / 100, mx = grow(K, w, h, Math.round((P.f3 && d > .5 ? 3 : 4) * u)), R = .80 - .52 * Math.min(1, g / .7), S = new Float32Array(n), fat = g > .7 ? Math.round((g - .7) / .3 * 3 * u) : 0;
  for (let i = 0; i < n; i++) { const m = mx[i]; if (m < lo) continue; const inc = Math.min(1, (m - lo) / (t * .5 + .01)), v = .5 + (F[i] / m - R) * 2.1; S[i] = cl(v) * Math.min(1, .25 + inc); if (F[i] < lo * .6) S[i] *= F[i] / (lo * .6); }
  const Z = suave(fat ? grow(S, w, h, fat) : S, w, h), o = new Uint8ClampedArray(n);
  if (p.neg) { const g = tonal(10), k = Math.min(.24, cuts(g, 6)[0]); for (let i = 0; i < n; i++) { const v = cl(.5 + (k - g[i]) * 14); if (v > Z[i] && !(p.fon && suj() && P.Mw[i] < .5)) Z[i] = v; } } // negros sólidos
  for (let i = 0; i < n; i++) o[i] = Z[i] * 255; return o;
}

/* contornos de sombra: curvas suaves */
function plen(l) { let s = 0; for (let i = 2; i < l.length; i += 2) s += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); return s; }
const closed = (l) => l.length > 12 && Math.hypot(l[0] - l[l.length - 2], l[1] - l[l.length - 1]) < 1.6;
function smooth(l, sg) { // suaviza a lo largo del trazo, sin mover las puntas
  const n = l.length / 2; if (n < 4 || sg <= 0) return l; const c = closed(l), r = Math.ceil(sg * 2.2), K = []; for (let k = -r; k <= r; k++) K.push(Math.exp(-k * k / (2 * sg * sg)));
  const o = new Float32Array(l.length), m = c ? n - 1 : n;
  for (let i = 0; i < n; i++) { let x = 0, y = 0, s = 0; const rr = c ? r : Math.min(r, i, n - 1 - i); for (let k = -rr; k <= rr; k++) { const j = c ? ((i + k) % m + m) % m : i + k, q = K[k + r]; x += l[2 * j] * q; y += l[2 * j + 1] * q; s += q; } o[2 * i] = x / s; o[2 * i + 1] = y / s; }
  return o;
}
function simplify(l, tol) { // Douglas-Peucker
  const n = l.length / 2; if (n < 3) return l; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]]; if (closed(l)) { const m = n >> 1; keep[m] = 1; st[0] = [0, m]; st.push([m, n - 1]); }
  while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; const ax = l[2 * a], ay = l[2 * a + 1], dx = l[2 * b] - ax, dy = l[2 * b + 1] - ay, L = Math.hypot(dx, dy) || 1; let md = 0, mi = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((l[2 * i] - ax) * dy - (l[2 * i + 1] - ay) * dx) / L; if (d > md) { md = d; mi = i; } } if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(l[2 * i], l[2 * i + 1]); return Float32Array.from(o);
}
/* ── 4 · sombras y tonos ── */
function tonal(simp) { // luminancia simplificada (se guarda por nivel)
  const k = Math.round(simp / 5) * 5; if (P.sm[k]) return P.sm[k]; const { w, h } = P, q = k / 100;
  let g = guided(P.L, w, h, Math.round((6 + q * 22) * P.u), .002 + q * q * .03); g = blur(g, w, h, (1.6 + q * 7) * P.u); P.sm[k] = g; return g;
}
function cuts(g, k) { // separa en k tonos según la propia foto (k-medias sobre el histograma)
  const H = hist(g), c = []; let n = g.length, s = 0, i = 0; for (let j = 0; j < k; j++) { const t = (j + .5) / k * n; while (i < 255 && s + H[i] < t) s += H[i++]; c.push((i + (j + .5) * 255 / k) / 2); }
  for (let it = 0; it < 40; it++) { const a = new Float64Array(k), b = new Float64Array(k); let j = 0; for (let v = 0; v < 256; v++) { while (j < k - 1 && Math.abs(v - c[j + 1]) < Math.abs(v - c[j])) j++; a[j] += v * H[v]; b[j] += H[v]; } for (j = 0; j < k; j++) if (b[j]) c[j] = a[j] / b[j]; c.sort((x, y) => x - y); }
  const o = []; for (let j = 1; j < k; j++) o.push((c[j - 1] + c[j]) / 510); return o;
}
function tones(p) { const g = tonal(p.simp), t = cuts(g, p.n), o = new Uint8Array(g.length), A = new Float64Array(p.n); for (let i = 0; i < o.length; i++) { let j = 0; while (j < t.length && g[i] > t[j]) j++; o[i] = j; A[j]++; } return { lab: o, pct: Array.from(A, (v) => v / o.length) }; }
function iso(g, w, h, lv) { // contornos de nivel
  const A = new Int32Array(w * h * 4).fill(-1), ids = [];
  const link = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (A[2 * p] < 0) { A[2 * p] = q; ids.push(p); } else A[2 * p + 1] = q; } };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x, a = g[i] > lv, b = g[i + 1] > lv, c = g[i + w + 1] > lv, d = g[i + w] > lv; if (a === b && b === c && c === d) continue;
    const T = 2 * i, Bt = 2 * (i + w), Lf = 2 * i + 1, Rt = 2 * (i + 1) + 1, e = []; if (a !== b) e.push(T); if (b !== c) e.push(Rt); if (c !== d) e.push(Bt); if (d !== a) e.push(Lf);
    link(e[0], e[1]); if (e.length > 2) link(e[2], e[3]);
  }
  const V = new Uint8Array(w * h * 2), out = [];
  const pos = (e, o) => { const i = e >> 1, j = e & 1 ? i + w : i + 1, f = (lv - g[i]) / ((g[j] - g[i]) || 1e-6), x = i % w, y = (i / w) | 0; o.push(x + (e & 1 ? 0 : f), y + (e & 1 ? f : 0)); };
  const go = (s) => { const o = []; let c = s, pv = -1, loop = false; for (;;) { V[c] = 1; pos(c, o); const a = A[2 * c], b = A[2 * c + 1]; let n = a >= 0 && !V[a] ? a : b >= 0 && !V[b] ? b : -1; if (n < 0) { loop = o.length > 12 && (a === s || b === s) && pv !== s; break; } pv = c; c = n; } if (loop) o.push(o[0], o[1]); return Float32Array.from(o); };
  for (const e of ids) if (!V[e] && A[2 * e + 1] < 0) out.push(go(e)); for (const e of ids) if (!V[e]) out.push(go(e)); return out;
}
function shade(p, ink) {
  const { w, h, u } = P, res = { dash: [], dots: null, hatch: [] }; if (!p.som || p.som === 'no') return res;
  const ab = Math.pow(2, ((p.sep == null ? 50 : p.sep) - 50) / 50); // «Separación»: la mitad … el doble
  const g = tonal(30), K = p.zonas + 1, sh = (p.int - 50) / 50 * .16, t = cuts(g, K).map((v) => Math.min(.97, Math.max(.02, v + sh)));
  const line = p.som === 'linea' || p.som === 'fina', bin = new Float32Array(w * h); for (let i = 0; i < bin.length; i++) bin[i] = ink[i] > 110 ? 1 : 0;
  const near = box(bin, w, h, Math.round(2 * u)), Mk = p.fon && suj() ? P.Mw : null; for (let i = 0; i < near.length; i++) near[i] = near[i] > .02 || (Mk && Mk[i] < .5) ? 1 : 0; // junto a una línea, o en el fondo, no se repite la sombra
  if (line) {
    const W = w >> 1, H = h >> 1, s = resize(g, w, h, W, H);
    t.forEach((lv) => { for (let l of iso(s, W, H, lv)) {
      for (let k = 0; k < l.length; k++) l[k] = l[k] * 2 + .5; if (plen(l) < 60 * u) continue; l = smooth(l, 5 * u); let cur = [];
      const end = () => { if (cur.length > 8) { const f = Float32Array.from(cur); if (plen(f) > 22 * u) res.dash.push(simplify(f, .4)); } cur = []; };
      for (let k = 0; k < l.length; k += 2) { const x = l[k], y = l[k + 1]; if (x < 5 || y < 5 || x > w - 6 || y > h - 6 || near[(y | 0) * w + (x | 0)]) end(); else cur.push(x, y); } end();
    } });
  } else {
    const lev = (i) => { let j = 0; while (j < t.length && g[i] > t[j]) j++; return t.length - j; }; // 0 = claro … n = más oscuro
    if (p.som === 'puntos') {
      const o = [], s = 7 * u * ab; for (let r = 0, y = 4; y < h - 4; y += s * .87, r++) for (let c = 0, x = 4 + (r & 1) * s / 2; x < w - 4; x += s, c++) {
        const jx = Math.sin(r * 127.1 + c * 311.7) * 43758.5453, jy = Math.sin(r * 269.5 + c * 183.3) * 43758.5453, X = x + (jx - Math.floor(jx) - .5) * s * .75, Y = y + (jy - Math.floor(jy) - .5) * s * .75; if (X < 2 || Y < 2 || X > w - 3 || Y > h - 3) continue;
        const i = (Y | 0) * w + (X | 0), v = lev(i); if (!v || near[i]) continue; const th = (c * .7548777 + r * .5698403) % 1, dens = .10 + .62 * Math.pow(v / t.length, 1.5); if (th < dens) o.push(X, Y);
      } res.dots = Float32Array.from(o);
    } else {
      // rayado: líneas rectas al ángulo elegido; más juntas en lo más oscuro. «Cruzado» suma otra dirección solo en las sombras profundas
      const step = 7.78 * u * ab, N = t.length, raya = (deg, desde) => {
        const an = deg * Math.PI / 180, dx = Math.cos(an), dy = Math.sin(an), nx = dy, ny = -dx, co = [0, w * nx, h * ny, w * nx + h * ny], al = [0, w * dx, h * dy, w * dx + h * dy], c0 = Math.min(...co), c1 = Math.max(...co), a0 = Math.min(...al), a1 = Math.max(...al);
        for (let q = 0, c = c0; c < c1; c += step, q++) { let a = null; const push = (e) => { if (a !== null && e - a > 12.7) res.hatch.push(Float32Array.from([c * nx + a * dx, c * ny + a * dy, c * nx + e * dx, c * ny + e * dy])); a = null; };
          for (let m = a0; m <= a1; m++) { const x = c * nx + m * dx, y = c * ny + m * dy; if (x < 2 || y < 2 || x > w - 3 || y > h - 3) { push(m); continue; }
            const i = (y | 0) * w + (x | 0), v = lev(i), need = v < desde ? 0 : v >= N ? 1 : (q % (N - v + 1) === 0 ? 1 : 0); if (need && !near[i]) { if (a === null) a = m; } else push(m); } push(a1); } };
      const ang = p.ang == null ? 45 : p.ang; raya(ang, 1); if (p.som === 'cruz') raya(ang + 90, Math.floor(N / 2) + 1);
    }
  }
  return res;
}

/* ── 5 · puntillismo ──
   Discos de Poisson con radio variable: donde la foto es oscura los puntos van juntos, donde es clara van separados y lo blanco queda limpio.
   Se colocan del tono más oscuro al más claro para que los detalles chicos (ojos, pelo, rayas) manden. */
function puntos(p, ink) {
  const { w, h, L, u } = P, n = w * h, Q = localG(p), M = p.fon && suj() ? P.Mw : null, dt = p.det / 100, pu = p.pun / 100, d = (.95 + p.tam / 100 * 3.3) * u * (M && P.caja ? Math.max(.7, Math.min(1, Math.sqrt(P.caja[2] * P.caja[3]) * 1.15)) : 1);
  const kT = [p.det, p.cs, lkey(p.loc), p.glob || 0, !!M].join('|'); let T;
  if (P.pc && P.pc.k === kT) T = P.pc.T; else {
  const g = guided(L, w, h, Math.round(3 * u), .0035 - .003 * dt), wl = (p.cs == null ? 50 : p.cs) / 100 * .85; // «Contraste»: iguala la luz por zonas (lo oscuro deja ver su textura, lo claro no se pierde)
  if (wl > .02) { const m = blur(g, w, h, 16 * u), q2 = new Float32Array(n); for (let i = 0; i < n; i++) q2[i] = (g[i] - m[i]) * (g[i] - m[i]); const sd = blur(q2, w, h, 16 * u); for (let i = 0; i < n; i++) g[i] = g[i] * (1 - wl) + cl(.5 + (g[i] - m[i]) / (Math.sqrt(Math.max(0, sd[i])) * 3.2 + .035) * .5 + (m[i] - .5) * .45) * wl; }
  const b1 = blur(g, w, h, 22 * u), b2 = blur(g, w, h, 3.2 * u), k1 = .25 + .5 * dt, k2 = .1 + 1.7 * dt; T = new Float32Array(n);
  for (let i = 0; i < n; i++) { const q = Q ? 1 + Q[i] * .9 : 1; T[i] = g[i] + ((g[i] - b1[i]) * k1 + (g[i] - b2[i]) * k2) * q; } P.pc = { k: kT, T }; }
  const H = new Float64Array(256); let N = 0; for (let i = 0; i < n; i += 3) if (!M || M[i] > .6) { H[cl(T[i]) * 255 | 0]++; N++; } // negros y blancos según el personaje, no según el fondo
  const q = (x) => { let s = 0; for (let i = 0; i < 256; i++) { s += H[i]; if (s >= x * N) return i / 255; } return 1; }, lo = q(.03), hi = Math.max(lo + .12, q(.97 - .22 * (1 - pu))), ga = 2.5 - 1.9 * pu, amp = pu < .5 ? Math.pow(pu * 2, 1.25) : 1 + (pu - .5) * .2, RM = 9, K = p.rapido ? 9 : 22, rmin = d * .66, lg = Math.log(d * RM / rmin);
  const R = new Float32Array(n), bk = new Uint8Array(n).fill(255), ct = new Int32Array(K + 1);
  for (let i = 0; i < n; i++) { let D = Math.pow(1 - cl((T[i] - lo) / (hi - lo)), ga) * .86 * amp; if (M) D *= M[i]; if (D < .022 + (p.lz == null ? 0 : p.lz / 100 * .3)) continue; if (ink[i] > 140 || (P.tipo === 'dibujo' && L[i] > .975)) continue; const e = Q ? 1 - Q[i] * (Q[i] > 0 ? .42 : .25) : 1, r = d * e * Math.sqrt(.547 / D); if (r > d * RM) continue; R[i] = r; const k = Math.max(0, Math.min(K - 1, Math.floor(Math.log(r / rmin) / lg * K))); bk[i] = k; ct[k + 1]++; }
  for (let k = 1; k <= K; k++) ct[k] += ct[k - 1]; const or = new Uint32Array(ct[K]), po = ct.slice(); for (let i = 0; i < n; i++) if (bk[i] < K) or[po[bk[i]]++] = i;
  const vr = (p.vr == null ? 30 : p.vr) / 100 * .9; let sd = 12345; const rn = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
  const cov = new Uint8Array(n), DT = new Float32Array(n).fill(1e9), o = [];
  const dist = () => { const b = 1.4142; for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) { let v = DT[i]; if (x && DT[i - 1] + 1 < v) v = DT[i - 1] + 1; if (y) { if (DT[i - w] + 1 < v) v = DT[i - w] + 1; if (x && DT[i - w - 1] + b < v) v = DT[i - w - 1] + b; if (x < w - 1 && DT[i - w + 1] + b < v) v = DT[i - w + 1] + b; } DT[i] = v; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1, i = y * w + x; x >= 0; x--, i--) { let v = DT[i]; if (x < w - 1 && DT[i + 1] + 1 < v) v = DT[i + 1] + 1; if (y < h - 1) { if (DT[i + w] + 1 < v) v = DT[i + w] + 1; if (x && DT[i + w - 1] + b < v) v = DT[i + w - 1] + b; if (x < w - 1 && DT[i + w + 1] + b < v) v = DT[i + w + 1] + b; } DT[i] = v; } };
  for (let k = 0; k < K; k++) { const a = ct[k], b = ct[k + 1]; if (a === b) continue; if (o.length) dist(); for (let j = b - 1; j > a; j--) { const m = a + Math.floor(rn() * (j - a + 1)), t = or[j]; or[j] = or[m]; or[m] = t; }
    for (let j = a; j < b; j++) { const i = or[j], r = R[i]; if (cov[i] || DT[i] < r * .92) continue; const x = i % w, y = (i / w) | 0, X = x + rn() - .5, Y = y + rn() - .5, e = Q ? 1 - Q[i] * (Q[i] > 0 ? .42 : .25) : 1; o.push(X, Y, d * e / 2 * (1 - vr / 2 + rn() * vr)); DT[i] = 0; const m = Math.ceil(r), r2 = r * r; for (let v = Math.max(0, y - m); v <= Math.min(h - 1, y + m); v++) for (let t = Math.max(0, x - m), c = v * w + t; t <= Math.min(w - 1, x + m); t++, c++) if ((t - X) * (t - X) + (v - Y) * (v - Y) < r2) cov[c] = 1; }
    cov.fill(0); }
  return Float32Array.from(o);
}

/* ── mensajes ── */
function pack(arrs) { let n = 0; for (const a of arrs) n += a.length; const d = new Float32Array(n), o = new Uint32Array(arrs.length + 1); let k = 0; arrs.forEach((a, i) => { d.set(a, k); k += a.length; o[i + 1] = k; }); return { d, o }; }
function negros(p, F) { const g = tonal(10), k = Math.min(.24, cuts(g, 6)[0]), M = p.fon && suj() ? P.Mw : null; for (let i = 0; i < F.length; i++) { const v = cl(.5 + (k - g[i]) * 14) * 255; if (v > F[i] && !(M && M[i] < .5)) F[i] = v; } }
function sendLines(p, id) {
  let F, sh = { dash: [], hatch: [], dots: null }, pts = null; if (!P.fd) P.fd = marks();
  // en Sombra la marca se elige: puntillismo (pun), o las mismas de Línea (som), o las dos juntas
  if (p.est === 'puntos') { const c = p.con / 100; F = c < .03 ? new Uint8ClampedArray(P.w * P.h) : P.ln || P.tipo === 'dibujo' ? limpia({ ...p, det: 20 + c * 75, fino: true, neg: false }) : lines({ ...p, det: 15 + c * 60, gro: 6 + c * 50, lim: 34, neg: false }); if (p.neg) negros(p, F); sh = shade(p, F); }
  else { F = P.ln || P.tipo === 'dibujo' ? limpia(p) : lines(p); sh = shade(p, F); }
  if (p.pun > 0) pts = puntos(p, F);
  if (!P.ln) P.rg = P.lc = P.pf = P.vt = P.pc = null; // la red sigue trabajando: se le deja la memoria
  const D = pack(sh.dash), H = pack(sh.hatch), dots = sh.dots || new Float32Array(0); pts = pts || new Float32Array(0);
  postMessage({ t: 'lines', id, F: F.buffer, D, H, dots, pts, sujeto: !!suj(), caja: suj() ? P.caja : null, limpio: !!P.ln }, [F.buffer, D.d.buffer, D.o.buffer, H.d.buffer, H.o.buffer, pts.buffer]);
}
function personaje(A, B, L) { // une las dos miradas y ajusta la orilla al pelo real de la foto
  const { w, h, u } = P, n = w * h; for (let i = 0; i < n; i++) A[i] = A[i] * .6 + B[i] * .4; let a = 0, s = 0; for (let i = 0; i < n; i++) if (A[i] > .5) { a++; s += A[i]; } P.ok = a > (P.rec ? .3 : .04) * n && /* si él ya recortó, lo que encuadró es el diseño: un detalle chico (un ojo) no cuenta como personaje */ a < .94 * n && s / a > .74; if (!P.ok) return;
  const r = Math.round(9 * u), mI = box(L, w, h, r), mA = box(A, w, h, r), x = new Float32Array(n), y = new Float32Array(n); for (let i = 0; i < n; i++) { x[i] = L[i] * L[i]; y[i] = L[i] * A[i]; } const vI = box(x, w, h, r), c = box(y, w, h, r);
  for (let i = 0; i < n; i++) { x[i] = (c[i] - mI[i] * mA[i]) / (vI[i] - mI[i] * mI[i] + 4e-4); y[i] = mA[i] - x[i] * mI[i]; } const X = box(x, w, h, r), Y = box(y, w, h, r); let x0 = w, x1 = 0, y0 = h, y1 = 0; for (let i = 0; i < n; i++) { X[i] = ss(X[i] * L[i] + Y[i], .3, .62); if (A[i] > .5) { const a = i % w, b = (i / w) | 0; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; } } P.Mw = X; P.caja = [x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h];
}
function contorno(T) { // filo + continuidad; conserva la fuerza original para que «Contorno» decida cuántas líneas entran
  const { w, h, u } = P, f = flow(T, w, h, 3 * u, 8 * u, 4 * u), k = fina(f, w, h, 3.4 * u), z = flow(k, w, h, 2 * u, 6 * u, 3 * u, .6); for (let i = 0; i < z.length; i++) z[i] = cl(z[i] * 3.2) * Math.min(1, .25 + f[i]); return q8(z);
}
let nivel = 0; // 0 normal · 1 sin la red grande · 2 sin redes (si el celular se quedó sin memoria antes)
function tinta() { const F = inkOf(); P.ink = q8(F); P.pi = pres(F, 4.2); } // modo dibujo
function foto(a, user) { const img = adjust(a); P.fd = null; P.fur = P.pc = P.vt = null; if (!P.ln) P.lp = P.rg = P.lc = P.pf = null; if (P.rg && P.rg.k) P.rg = P.lc = P.pf = null; if (P.tipo === 'dibujo') tinta(); postMessage({ t: 'photo', adj: a, user, img: img.buffer, w: P.w, h: P.h }, [img.buffer]); }
/* Todo el dibujo se hace UNA vez, al subir la foto, en segundo plano. Luz, contraste y puntos no lo repiten.
   keep = volver a mirar (cambió mucho la luz) sin quitar lo que ya se ve. */
async function analyse(keep) {
  const me = ++job, old = () => me !== job, Q = P, { w, h, u } = Q, n = w * h; if (red) { cierraRed(); pend.clear(); } Q.hecho = true;
  if (!keep) { Q.t1 = contorno(gradEdges(2.2 * u)); Q.ready = true; } // 1) al instante, sin redes
  const mas = nivel < 2; postMessage({ t: 'ready', more: mas }); if (!mas) return;
  const S = Q.S = { R: Q.R, G: Q.G, B: Q.B, L: Q.L }, z = () => new Promise((r) => setTimeout(r, 40));
  try { // 2) personaje y contorno fino
    if (nivel < 1) { let Z = realce(S); const A = await net('sujeto', 224, null, S); if (old()) return; const B = await net('sujeto', 224, null, Z); if (old()) return; suelta(); personaje(A, B, S.L); postMessage({ t: 'ready', more: true }); await z(); if (old()) return;
      const T = await net('borde', 640, null, Z); Z = null; if (old()) return; Q.t1 = contorno(T); suelta(); postMessage({ t: 'ready', more: true }); await z(); if (old()) return; }
    postMessage({ t: 'etapa', v: 'lineas' }); // 3) SOLO LÍNEAS: una pasada limpia (antes eran dos, con grano)
    if (!(await lineaLimpia(me))) return; postMessage({ t: 'ready' });
  } catch (e) { if (old()) return; console.warn('[Stencil] redes', e); postMessage({ t: 'ready', basic: true }); } finally { if (me === job) { Q.S = null; suelta(); } }
}
async function soloDibujo() { // en un dibujo no hace falta buscar al personaje: solo la pasada de líneas limpias
  if (nivel > 1 || P.ln) return; const me = ++job, Q = P; if (red) { cierraRed(); pend.clear(); }
  try { postMessage({ t: 'etapa', v: 'lineas' }); if (await lineaLimpia(me)) postMessage({ t: 'ready' }); }
  catch (e) { if (me === job) { console.warn('[Stencil] redes', e); postMessage({ t: 'ready', basic: true }); } } finally { if (me === job) { Q.S = null; suelta(); } }
}
if (self.name === 'red') { let cola = Promise.resolve(); self.onmessage = (ev) => { const m = ev.data; cola = cola.then(async () => { try { const y = await (m.k === 'sujeto' ? subject(m) : infer(m)); postMessage({ id: m.id, y }, [y.buffer]); } catch (e) { postMessage({ id: m.id, err: String(e && e.message || e) }); } }); }; }
else self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.t === 'nivel') { nivel = m.v; return; }
    if (m.t === 'photo') { P = { w: m.w, h: m.h, nat: m.nat || 1000, tipo: m.tipo, rec: m.rec, u: Math.max(m.w, m.h) / 1400, rgba: new Uint8ClampedArray(m.rgba), sm: {} }; const n = m.w * m.h, g = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (.299 * P.rgba[j] + .587 * P.rgba[j + 1] + .114 * P.rgba[j + 2]) / 255; P.L0 = g; foto(m.adj || autoAdj(g), false); if (P.tipo === 'dibujo') { P.t1 = P.ink; P.ready = true; postMessage({ t: 'ready', more: nivel < 2 }); await soloDibujo(); } else await analyse(); }
    else if (m.t === 'adj') foto(m.adj, true);
    else if (m.t === 'auto') foto(autoAdj(P.L0), false);
    else if (m.t === 'rehace') await analyse(true);
    else if (m.t === 'tipo') { P.tipo = m.tipo; if (m.tipo === 'dibujo') { tinta(); postMessage({ t: 'ready', solo: true }); if (!P.ln) await soloDibujo(); } else if (!P.hecho) await analyse(); else postMessage({ t: 'ready', solo: true }); }
    else if (m.t === 'lines') { if (P && P.ready) sendLines(m.p, m.id); else postMessage({ t: 'lines', id: m.id, skip: true }); }
    else if (m.t === 'tones') { const r = tones(m.p); postMessage({ t: 'tones', id: m.id, lab: r.lab.buffer, pct: r.pct, n: m.p.n }, [r.lab.buffer]); }
  } catch (e) { console.error('[Stencil]', e); postMessage({ t: 'error', id: m.id, of: m.t, msg: e.message }); }
};
