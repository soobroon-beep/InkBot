/* INKBOT · STENCIL — motor (corre en segundo plano, dentro del celular: la foto nunca se sube)
   1. Ajusta la foto (luz, contraste, definición)
   2. Tres redes neuronales encuentran las líneas:
      · «Informative Drawings» (MIT, 8.6 MB) dibuja como a mano: ojos, pelo, rayas, pliegues. Se usa a dos escalas.
      · TEED (MIT, 250 KB) refuerza las siluetas donde hay poco contraste
      · U²-Net-p (Apache-2.0, 2.4 MB) separa al personaje del fondo
   3. El dibujo se repasa siguiendo la dirección de cada línea: quedan continuas y limpias, sin mover nada de su lugar
   4. Contornos de sombra (cada cambio de tono) y mapa de tonos
   El mismo archivo hace dos papeles: «red» (pesado) y el motor; así los controles responden aunque la red siga trabajando. */
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const SELF = self.location.href, CACHE_M = 'inkbot-stencil-modelos-v1';
const MODELS = { arte: new URL('vendor/lineart/lineart.onnx', SELF).href, borde: new URL('vendor/teed/teed.onnx', SELF).href, sujeto: new URL('vendor/u2netp/u2netp.onnx', SELF).href };
let P = null, job = 0;

/* ── utilidades de imagen (Float32, 0..1) ── */
function box(src, w, h, r) { // promedio en ventana (2r+1)², O(n)
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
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
function blur(src, w, h, sg) { const r = Math.max(1, Math.round(sg * 0.95)); return box(box(box(src, w, h, r), w, h, r), w, h, r); }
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
  const lo = q(.02), hi = q(.98), m = q(.5), rg = Math.max(.15, hi - lo);
  return { luz: Math.round(Math.max(-35, Math.min(45, (.46 - m) * 110))), con: Math.round(Math.max(0, Math.min(55, (1 - rg) * 90))), def: 20 };
}
function adjust(a) {
  const { w, h, rgba } = P, n = w * h, R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), L = new Float32Array(n);
  const gam = Math.pow(2, -a.luz / 60), k = a.con >= 0 ? 1 + a.con / 45 : 1 + a.con / 130, lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) { let v = Math.pow(i / 255, gam); // curva en S alrededor del medio
    v = k >= 1 ? (() => { const s = (t) => 1 / (1 + Math.exp(-(k - 1) * 4.2 * (t - .5))), lo = s(0), hi = s(1); return k < 1.01 ? v : (s(v) - lo) / (hi - lo); })() : .5 + (v - .5) * k; lut[i] = v; }
  for (let i = 0, j = 0; i < n; i++, j += 4) { R[i] = lut[rgba[j]]; G[i] = lut[rgba[j + 1]]; B[i] = lut[rgba[j + 2]]; L[i] = .299 * R[i] + .587 * G[i] + .114 * B[i]; }
  if (a.def > 0) { // definición = contraste local
    const d = a.def / 100, big = blur(L, w, h, 26), sm = blur(L, w, h, 2.2);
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
const RED = { gpu: false, p: {}, fila: Promise.resolve() };
function loadOrt() {
  if (!RED.o) RED.o = (async () => {
    let gpu = false; try { const a = !self.name.includes('cpu') && self.navigator.gpu && await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); gpu = !!a && !a.isFallbackAdapter && !(a.info && a.info.isFallbackAdapter); } catch (e) {}
    const ort = await import(ORT + (gpu ? 'ort.webgpu.min.mjs' : 'ort.wasm.min.mjs')); ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; RED.gpu = gpu; return ort;
  })().catch((e) => { RED.o = null; throw e; });
  return RED.o;
}
function sess(k, onp) {
  if (!RED.p[k]) RED.p[k] = (async () => {
    const ort = await loadOrt(), b = await bytes(MODELS[k], onp), mk = (ep) => { const go = () => ort.InferenceSession.create(b, { executionProviders: [ep], graphOptimizationLevel: 'all' }); return (RED.fila = RED.fila.then(go, go)); }; // de una en una: el motor no acepta dos arranques a la vez
    if (RED.gpu && k === 'arte') try { // la GPU es mucho más rápida; antes de confiar en ella se prueba con un círculo
      const s = await mk('webgpu'), n = 128, x = new Float32Array(3 * n * n); for (let i = 0; i < n * n; i++) x[i] = x[i + n * n] = x[i + 2 * n * n] = Math.hypot(i % n - 64, (i / n | 0) - 64) < 36 ? .1 : .95;
      const go = async () => (await s.run({ input: new ort.Tensor('float32', x, [1, 3, n, n]) })).output.data; postMessage({ t: 'gpu', on: 1 }); await go(); const t0 = performance.now(), y = await go(), ms = performance.now() - t0; postMessage({ t: 'gpu' });
      let bg = 0, ink = 1; for (let i = 0; i < 12; i++) bg += y[(i + 8) * n + 8 + i] / 12; for (let t = 22; t < 36; t++) ink = Math.min(ink, y[64 * n + 64 + t], y[64 * n + 64 - t - 1]);
      if (bg > .8 && ink < .7 && ms < 900) return s; console.warn('[Stencil] GPU descartada', bg, ink, ms); RED.gpu = false;
    } catch (e) { console.warn('[Stencil] GPU no disponible', e.message); RED.gpu = false; postMessage({ t: 'gpu' }); }
    return mk('wasm');
  })().catch((e) => { RED.p[k] = null; throw e; });
  return RED.p[k];
}
async function subject(m) { // máscara del personaje (320×320 → tamaño de trabajo)
  const s = await sess('sujeto'), ort = await RED.o, n = 320 * 320, x = new Float32Array(3 * n), A = [[m.R, .485, .229], [m.G, .456, .224], [m.B, .406, .225]];
  A.forEach((c, j) => { const r = resize(c[0], m.w, m.h, 320, 320); for (let i = 0; i < n; i++) x[j * n + i] = (r[i] - c[1]) / c[2]; });
  const y = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, 320, 320]) }))[s.outputNames[0]].data; return resize(Float32Array.from(y), 320, 320, m.w, m.h);
}
async function infer(m) { // m: {k, w, h, R, G, B, area}
  const s = await sess(m.k, (v) => postMessage({ t: 'down', v })), ort = await RED.o, { w, h } = m, q = m.area / Math.sqrt(w * h), W = Math.max(64, Math.round(w * q / 8) * 8), H = Math.max(64, Math.round(h * q / 8) * 8), n = W * H, x = new Float32Array(3 * n), art = m.k === 'arte';
  (art ? [[m.R, 1, 0], [m.G, 1, 0], [m.B, 1, 0]] : [[m.B, 255, 103.939], [m.G, 255, 116.779], [m.R, 255, 123.68]]).forEach((c, j) => { const r = resize(c[0], w, h, W, H); for (let i = 0; i < n; i++) x[j * n + i] = r[i] * c[1] - c[2]; });
  if (art && RED.gpu) postMessage({ t: 'gpu', on: 1 });
  const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) }), y = r[s.outputNames[0]].data, o = new Float32Array(n); if (art && RED.gpu) postMessage({ t: 'gpu' });
  for (let i = 0; i < n; i++) o[i] = art ? cl((1 - y[i]) * 1.4 - .03) : cl((y[i] - .4379) / .55);
  for (let yy = 0; yy < H; yy++) for (let e = 0; e < 3; e++) o[yy * W + e] = o[yy * W + W - 1 - e] = 0; // la red suele marcar un marco falso
  for (let xx = 0; xx < W; xx++) for (let e = 0; e < 3; e++) o[e * W + xx] = o[(H - 1 - e) * W + xx] = 0;
  return resize(o, W, H, w, h);
}
/* el motor le pide las líneas a la red */
let red = null, pend = new Map(), rid = 0, cpu = false, perro = 0;
function arranca() {
  red = new Worker(SELF, { type: 'module', name: cpu ? 'red-cpu' : 'red' });
  red.onmessage = (e) => { const m = e.data;
    if (m.t === 'down') { if (m.v < 1) postMessage({ t: 'prog', v: .1 + m.v * .25, down: true }); return; }
    if (m.t === 'gpu') { clearTimeout(perro); if (m.on) perro = setTimeout(sinGpu, 15000); return; } // si la GPU se traba, se sigue con el procesador
    const q = pend.get(m.id); if (!q) return; pend.delete(m.id); if (m.err) q[1](new Error(m.err)); else q[0](m.y); };
  red.onerror = (e) => { clearTimeout(perro); pend.forEach((q) => q[1](new Error(e.message || 'red'))); pend.clear(); red = null; };
}
async function sinGpu() { console.warn('[Stencil] la GPU no respondió'); red.terminate(); cpu = true; arranca(); pend.forEach((q) => red.postMessage(q[2])); try { await (await caches.open(CACHE_M)).put('./__sin-gpu', new Response('1')); } catch (e) {} }
async function net(k, area) {
  if (!red) { try { const c = await caches.open(CACHE_M); cpu = cpu || !!(await c.match('./__sin-gpu')); } catch (e) {} if (!red) arranca(); }
  return new Promise((ok, ko) => { const id = ++rid, m = k ? { id, k, area, w: P.w, h: P.h, R: P.R, G: P.G, B: P.B } : { id, warm: 1 }; pend.set(id, [ok, ko, m]); red.postMessage(m); });
}
function gradEdges(sg) { // respaldo sin internet la primera vez: bordes clásicos
  const { w, h } = P, g = blur(P.L, w, h, sg), o = new Float32Array(w * h);
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) { const i = y * w + x; o[i] = Math.hypot(g[i + 1] - g[i - 1], g[i + w] - g[i - w]); }
  const s = Float32Array.from(o.filter((_, i) => i % 37 === 0)).sort(), m = s[(s.length * .965) | 0] || 1e-3;
  for (let i = 0; i < o.length; i++) o[i] = cl(o[i] / m * .62);
  return o;
}

/* ── 3 · repasar el dibujo ── */
function flow(F, w, h, sg, L) { // promedia cada línea A LO LARGO de su dirección: une cortes y quita temblor sin cambiar la forma
  const n = w * h, g = box(F, w, h, 1), a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, u = g[i + 1] - g[i - 1], v = g[i + w] - g[i - w]; a[i] = u * u; b[i] = u * v; c[i] = v * v; }
  const A = blur(a, w, h, sg), B = blur(b, w, h, sg), C = blur(c, w, h, sg), act = box(F, w, h, 3), tx = a, ty = b, co = c, o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const d = A[i] - C[i], t = .5 * Math.atan2(2 * B[i], d) + Math.PI / 2; tx[i] = Math.cos(t); ty[i] = Math.sin(t); co[i] = Math.sqrt(d * d + 4 * B[i] * B[i]) / (A[i] + C[i] + 1e-6); }
  const G = []; for (let k = 1; k <= L; k++) G.push(Math.exp(-k * k / (L * L / 2)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (act[i] < .012) continue; let s = F[i], q = 1; const cc = co[i];
    for (let d = -1; d < 2; d += 2) { let X = x, Y = y, px = tx[i] * d, py = ty[i] * d;
      for (let k = 0; k < L; k++) { X += px; Y += py; if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1) break; const xi = X | 0, yi = Y | 0, f = X - xi, e = Y - yi, j = yi * w + xi, v = (F[j] * (1 - f) + F[j + 1] * f) * (1 - e) + (F[j + w] * (1 - f) + F[j + w + 1] * f) * e, m = G[k] * cc; s += v * m; q += m; const jj = ((Y + .5) | 0) * w + ((X + .5) | 0), ux = tx[jj], uy = ty[jj], sg2 = ux * px + uy * py < 0 ? -1 : 1; px = ux * sg2; py = uy * sg2; } }
    o[i] = s / q;
  }
  const bl = blur(o, w, h, 5); for (let i = 0; i < n; i++) o[i] = cl(o[i] + (o[i] - bl[i]) * .9); return o;
}
function grow(F, w, h, r) { // máximo en ventana
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const b = y * w; for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - r), e = Math.min(w - 1, x + r); k <= e; k++) { const v = F[b + k]; if (v > m) m = v; } t[b + x] = m; } }
  for (let y = 0; y < h; y++) for (let k = Math.max(0, y - r), e = Math.min(h - 1, y + r); k <= e; k++) { const b = y * w, c = k * w; for (let x = 0; x < w; x++) if (t[c + x] > o[b + x]) o[b + x] = t[c + x]; }
  return o;
}
function lines(p) { // → campo 0..255: 128 es la orilla de la tinta (al imprimir se agranda y sigue nítido)
  const { w, h, E1, E2, T } = P, d = p.det / 100, n = w * h, c = p.lim / 100, t = .40 - .34 * Math.pow(d, .75), mix = E2 ? Math.min(.85, Math.max(0, (d - .25) / .75)) : 0, F = new Float32Array(n), M = p.fon && P.ok ? P.Mw : null;
  for (let i = 0; i < n; i++) { let v = mix ? Math.max(E1[i] * (1 - .3 * mix), E2[i] * mix) : E1[i]; if (T && P.Tw[i]) v = Math.max(v, T[i] * T[i] * P.Tw[i]); F[i] = M ? v * M[i] : v; }
  // componentes: se quita lo suelto y chiquito según «Limpieza»
  const lab = new Uint8Array(n), st = new Int32Array(n), min = 9 + c * c * 110 + (1 - d) * 8, lo = t * .62;
  for (let s0 = 0; s0 < n; s0++) { if (lab[s0] || F[s0] < t) continue; let a = 0, b = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, sum = 0; st[b++] = s0; lab[s0] = 1;
    while (a < b) { const q = st[a++], x = q % w, y = (q / w) | 0; sum += F[q]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!lab[j] && F[j] > lo) { lab[j] = 1; st[b++] = j; } } }
    if (Math.max(Math.hypot(x1 - x0, y1 - y0), b > 140 ? Math.sqrt(b) * 4.5 : 0) * (.6 + sum / b) < min) for (let k = 0; k < b; k++) lab[st[k]] = 2; }
  const K = new Float32Array(n); for (let i = 0; i < n; i++) if (lab[i] === 1) K[i] = F[i]; else if (lab[i] === 2) F[i] = 0;
  // grosor parejo: se compara cada punto con lo más fuerte de su propia línea
  const g = p.gro / 100, mx = grow(K, w, h, 4), R = .80 - .52 * Math.min(1, g / .7), S = new Float32Array(n), fat = g > .7 ? Math.round((g - .7) / .3 * 3) : 0;
  for (let i = 0; i < n; i++) { const m = mx[i]; if (m < lo) continue; const inc = Math.min(1, (m - lo) / (t * .5 + .01)), v = .5 + (F[i] / m - R) * 2.1; S[i] = cl(v) * Math.min(1, .25 + inc); if (F[i] < lo * .6) S[i] *= F[i] / (lo * .6); }
  const Z = blur(fat ? grow(S, w, h, fat) : S, w, h, 1), o = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) o[i] = Z[i] * 255; return o;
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
  let g = guided(P.L, w, h, 6 + Math.round(q * 22), .002 + q * q * .03); g = blur(g, w, h, 1.6 + q * 7); P.sm[k] = g; return g;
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
  const { w, h } = P, res = { dash: [], dots: null, hatch: [] }; if (!p.som || p.som === 'no') return res;
  const g = tonal(30), K = p.zonas + 1, sh = (p.int - 50) / 50 * .16, t = cuts(g, K).map((v) => Math.min(.97, Math.max(.02, v + sh)));
  const line = p.som === 'linea' || p.som === 'fina', bin = new Float32Array(w * h); for (let i = 0; i < bin.length; i++) bin[i] = ink[i] > 110 ? 1 : 0;
  const near = box(bin, w, h, 2), Mk = P.ok ? P.Mw : null; for (let i = 0; i < near.length; i++) near[i] = near[i] > .02 || (Mk && Mk[i] < .5) ? 1 : 0; // junto a una línea, o en el fondo, no se repite la sombra
  if (line) {
    const W = w >> 1, H = h >> 1, s = resize(g, w, h, W, H);
    t.forEach((lv) => { for (let l of iso(s, W, H, lv)) {
      for (let k = 0; k < l.length; k++) l[k] = l[k] * 2 + .5; if (plen(l) < 60) continue; l = smooth(l, 5); let cur = [];
      const end = () => { if (cur.length > 8) { const f = Float32Array.from(cur); if (plen(f) > 22) res.dash.push(simplify(f, .4)); } cur = []; };
      for (let k = 0; k < l.length; k += 2) { const x = l[k], y = l[k + 1]; if (x < 5 || y < 5 || x > w - 6 || y > h - 6 || near[(y | 0) * w + (x | 0)]) end(); else cur.push(x, y); } end();
    } });
  } else {
    const lev = (i) => { let j = 0; while (j < t.length && g[i] > t[j]) j++; return t.length - j; }; // 0 = claro … n = más oscuro
    if (p.som === 'puntos') {
      const o = [], s = 7; for (let r = 0, y = 4; y < h - 4; y += s * .87, r++) for (let c = 0, x = 4 + (r & 1) * s / 2; x < w - 4; x += s, c++) {
        const jx = Math.sin(r * 127.1 + c * 311.7) * 43758.5453, jy = Math.sin(r * 269.5 + c * 183.3) * 43758.5453, X = x + (jx - Math.floor(jx) - .5) * s * .75, Y = y + (jy - Math.floor(jy) - .5) * s * .75; if (X < 2 || Y < 2 || X > w - 3 || Y > h - 3) continue;
        const i = (Y | 0) * w + (X | 0), v = lev(i); if (!v || near[i]) continue; const th = (c * .7548777 + r * .5698403) % 1, dens = .10 + .62 * Math.pow(v / t.length, 1.5); if (th < dens) o.push(X, Y);
      } res.dots = Float32Array.from(o);
    } else {
      const step = 11; for (let q = 0, o = -h; o < w; o += step, q++) { let a = -1; const push = (e) => { if (a >= 0 && e - a > 9) res.hatch.push(Float32Array.from([o + a, a, o + e, e])); a = -1; };
        for (let y = 2; y < h - 2; y++) { const x = o + y; if (x < 2 || x > w - 3) { push(y); continue; } const i = y * w + (x | 0), v = lev(i), need = v === 0 ? 0 : v >= t.length ? 1 : (q % (t.length - v + 1) === 0 ? 1 : 0); if (need && !near[i]) { if (a < 0) a = y; } else push(y); } push(h - 2); }
    }
  }
  return res;
}

/* ── mensajes ── */
function pack(arrs) { let n = 0; for (const a of arrs) n += a.length; const d = new Float32Array(n), o = new Uint32Array(arrs.length + 1); let k = 0; arrs.forEach((a, i) => { d.set(a, k); k += a.length; o[i + 1] = k; }); return { d, o }; }
function sendLines(p, id) {
  const F = lines(p), sh = shade(p, F), D = pack(sh.dash), H = pack(sh.hatch);
  postMessage({ t: 'lines', id, F: F.buffer, D, H, dots: sh.dots || new Float32Array(0), sujeto: !!P.ok }, [F.buffer, D.d.buffer, D.o.buffer, H.d.buffer, H.o.buffer]);
}
async function analyse(m) {
  if (red) red.postMessage({ min: rid + 1 }); const me = ++job, a = m.adj || autoAdj(P.L0), img = adjust(a), old = () => me !== job; postMessage({ t: 'photo', adj: a, img: img.buffer, w: P.w, h: P.h }, [img.buffer]);
  P.ready = false; P.E2 = null; const Q = P;
  try {
    postMessage({ t: 'prog', v: .1 }); await net(); if (old()) return; postMessage({ t: 'prog', v: .4 });
    const M = await net('sujeto', 320).catch(() => null), T = await net('borde', 560); if (old()) return; postMessage({ t: 'prog', v: .5 });
    const E1 = await net('arte', 544); if (old()) return; const { w, h } = Q, n = w * h;
    Q.ok = false; if (M) { let a = 0, s = 0; for (let i = 0; i < n; i++) if (M[i] > .5) { a++; s += M[i]; } Q.ok = a > .05 * n && a < .93 * n && s / a > .85; const g = blur(grow(M, w, h, 8), w, h, 4); for (let i = 0; i < n; i++) g[i] = cl((g[i] - .2) / .5); Q.Mw = g; }
    const near = box(E1, w, h, 9), Tw = new Float32Array(n); for (let i = 0; i < n; i++) Tw[i] = near[i] > .13 || (Q.ok && Q.Mw[i] < .5) ? 0 : .8 * (1 - near[i] / .13); // la silueta solo entra donde el dibujo no puso línea
    Q.T = flow(T, w, h, 4, 10); Q.Tw = Tw; Q.E1 = flow(E1, w, h, 3.4, 8); if (old()) return;
    Q.ready = true; postMessage({ t: 'ready', more: true });
    const E2 = await net('arte', 820).catch(() => null); if (old()) return; if (E2) Q.E2 = flow(E2, w, h, 3, 7); postMessage({ t: 'ready' });
  } catch (e) { if (old()) return; console.warn('[Stencil] red neuronal', e); if (!Q.ready) { Q.T = null; Q.E1 = gradEdges(2.4); Q.ready = true; postMessage({ t: 'ready', basic: true }); } else postMessage({ t: 'ready' }); }
}
if (self.name.startsWith('red')) { let cola = Promise.resolve(), min = 0; self.onmessage = (ev) => { const m = ev.data; if (m.min) { min = m.min; return; } cola = cola.then(async () => { await new Promise((r) => setTimeout(r, 0)); try { if (m.id < min) throw new Error('viejo'); if (m.warm) { await Promise.all([sess('borde'), sess('sujeto'), sess('arte', (v) => postMessage({ t: 'down', v }))]); postMessage({ id: m.id }); return; } let y; try { y = await (m.k === 'sujeto' ? subject(m) : infer(m)); } catch (e) { if (!RED.gpu || m.k !== 'arte') throw e; console.warn('[Stencil] GPU falló, sigo con el procesador', e.message); RED.gpu = false; RED.p.arte = null; y = await infer(m); } postMessage({ id: m.id, y }, [y.buffer]); } catch (e) { postMessage({ id: m.id, err: String(e && e.message || e) }); } }); }; }
else self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.t === 'warm') { net().catch(() => {}); return; }
    if (m.t === 'photo') { P = { w: m.w, h: m.h, rgba: new Uint8ClampedArray(m.rgba), sm: {} }; const n = m.w * m.h, g = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (.299 * P.rgba[j] + .587 * P.rgba[j + 1] + .114 * P.rgba[j + 2]) / 255; P.L0 = g; await analyse(m); }
    else if (m.t === 'adj') await analyse(m);
    else if (m.t === 'auto') await analyse({});
    else if (m.t === 'lines') { if (P && P.ready) sendLines(m.p, m.id); else postMessage({ t: 'lines', id: m.id, skip: true }); }
    else if (m.t === 'tones') { const r = tones(m.p); postMessage({ t: 'tones', id: m.id, lab: r.lab.buffer, pct: r.pct, n: m.p.n }, [r.lab.buffer]); }
  } catch (e) { console.error('[Stencil]', e); postMessage({ t: 'error', id: m.id, of: m.t, msg: e.message }); }
};
