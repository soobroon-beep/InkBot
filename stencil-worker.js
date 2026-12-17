/* INKBOT · STENCIL — motor (corre en segundo plano, dentro del celular: la foto nunca se sube)
   1. Ajusta la foto (luz, contraste, definición)
   2. Una red neuronal chiquita (TEED, licencia MIT, 250 KB) encuentra las líneas a dos escalas
   3. Las líneas se adelgazan, se unen, se limpian y se convierten en trazos vectoriales
   4. Sombras (punteada / puntos / rayado) y mapa de tonos */
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const MODEL = new URL('vendor/teed/teed.onnx', self.location.href).href;
let P = null, sesP = null, job = 0;

function session() {
  if (!sesP) sesP = (async () => {
    const ort = await import(ORT + 'ort.wasm.min.mjs');
    ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
    const r = await fetch(MODEL); if (!r.ok) throw new Error('modelo ' + r.status);
    const s = await ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] });
    return { ort, s };
  })().catch((e) => { sesP = null; throw e; });
  return sesP;
}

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

/* ── 2 · líneas con la red neuronal ── */
const pause = () => new Promise((r) => setTimeout(r, 0));
async function net(long) {
  const { ort, s } = await session(), { w, h } = P, k = long / Math.max(w, h), W = Math.max(64, Math.round(w * k / 8) * 8), H = Math.max(64, Math.round(h * k / 8) * 8), n = W * H;
  const x = new Float32Array(3 * n), ch = [[P.B, 103.939], [P.G, 116.779], [P.R, 123.68]];
  ch.forEach((c, j) => { const r = resize(c[0], w, h, W, H); for (let i = 0; i < n; i++) x[j * n + i] = r[i] * 255 - c[1]; });
  const r = await s.run({ x: new ort.Tensor('float32', x, [1, 3, H, W]) }), y = r.y.data, o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = cl((y[i] - .4379) / .55);
  // orilla de la foto: la red suele marcar un marco falso
  for (let yy = 0; yy < H; yy++) for (let m = 0; m < 3; m++) { o[yy * W + m] = 0; o[yy * W + W - 1 - m] = 0; }
  for (let xx = 0; xx < W; xx++) for (let m = 0; m < 3; m++) { o[m * W + xx] = 0; o[(H - 1 - m) * W + xx] = 0; }
  return resize(o, W, H, w, h);
}
function gradEdges(sg) { // respaldo sin internet la primera vez: bordes clásicos
  const { w, h } = P, g = blur(P.L, w, h, sg), o = new Float32Array(w * h);
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) { const i = y * w + x; o[i] = Math.hypot(g[i + 1] - g[i - 1], g[i + w] - g[i - w]); }
  const s = Float32Array.from(o.filter((_, i) => i % 37 === 0)).sort(), m = s[(s.length * .965) | 0] || 1e-3;
  for (let i = 0; i < o.length; i++) o[i] = cl(o[i] / m * .62);
  return o;
}

/* ── 3 · de mapa de líneas a trazos ── */
function thin(b, w, h) { // Zhang-Suen
  let act = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (b[y * w + x]) act.push(y * w + x);
  const N = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1], p = new Uint8Array(8); let ch = true, it = 0;
  while (ch && it++ < 60) {
    ch = false;
    for (let st = 0; st < 2; st++) {
      const del = [];
      for (let q = 0; q < act.length; q++) {
        const i = act[q]; let s = 0, t = 0; for (let k = 0; k < 8; k++) { p[k] = b[i + N[k]]; s += p[k]; }
        if (s < 2 || s > 6) continue;
        for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) & 7]) t++;
        if (t !== 1) continue;
        if (st === 0 ? (p[0] & p[2] & p[4]) || (p[2] & p[4] & p[6]) : (p[0] & p[2] & p[6]) || (p[0] & p[4] & p[6])) continue;
        del.push(i);
      }
      if (del.length) { ch = true; for (const i of del) b[i] = 0; act = act.filter((i) => b[i]); }
    }
  }
  return act;
}
function trace(b, act, w) { // esqueleto → polilíneas
  const N4 = [-w, 1, w, -1], N8 = [-w + 1, w + 1, w - 1, -w - 1], R = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1], lines = [];
  const J = new Uint8Array(b.length), E = [], Js = [];
  for (const i of act) { let s = 0, t = 0; for (let k = 0; k < 8; k++) { const a = b[i + R[k]]; s += a; if (!a && b[i + R[(k + 1) & 7]]) t++; } if (t >= 3) { J[i] = 1; Js.push(i); } else if (t <= 1 && s <= 2) E.push(i); }
  const V = new Uint8Array(b.length);
  const step = (i, from) => { for (const L of [N4, N8]) for (const d of L) { const j = i + d; if (b[j] && J[j] && j !== from) return j; } for (const L of [N4, N8]) for (const d of L) { const j = i + d; if (b[j] && !V[j] && !J[j]) return j; } return -1; };
  const walk = (s, first) => {
    const l = [s]; V[s] = 1; let pv = s, c = first; if (c < 0) return l;
    for (;;) { l.push(c); if (J[c]) break; V[c] = 1; const n = step(c, l.length > 2 ? -2 : pv); if (n < 0 || (n === pv)) break; pv = c; c = n; }
    return l;
  };
  for (const i of E) if (!V[i]) lines.push(walk(i, step(i, -2)));
  for (const i of Js) for (const L of [N4, N8]) for (const d of L) { const j = i + d; if (b[j] && !V[j] && !J[j]) lines.push(walk(i, j)); }
  for (const i of act) if (!V[i] && !J[i]) {
    const l = walk(i, step(i, -2)), z = l[l.length - 1], dx = Math.abs(z % w - i % w), dy = Math.abs(((z / w) | 0) - ((i / w) | 0));
    if (l.length > 8 && dx < 2 && dy < 2) l.push(i); // círculo cerrado
    else { const j = step(i, -2); if (j >= 0 && j !== l[1]) { const k = walk(i, j); l.unshift(...k.slice(1).reverse()); } } // arrancó a la mitad: sigue hacia el otro lado
    lines.push(l);
  }
  return lines.filter((l) => l.length > 1).map((l) => { const o = new Float32Array(l.length * 2); for (let k = 0; k < l.length; k++) { o[2 * k] = l[k] % w; o[2 * k + 1] = (l[k] / w) | 0; } return o; });
}
function plen(l) { let s = 0; for (let i = 2; i < l.length; i += 2) s += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); return s; }
const closed = (l) => l.length > 12 && Math.hypot(l[0] - l[l.length - 2], l[1] - l[l.length - 1]) < 1.6;
function join(lines, gap) { // une trazos que siguen la misma dirección (cruces y huecos chicos)
  const n = lines.length, ends = [], C = Math.max(4, gap), grid = new Map();
  const dir = (l, e) => { const m = l.length / 2, k = Math.min(m - 1, 9), a = e ? m - 1 : 0, b = e ? m - 1 - k : k, dx = l[2 * a] - l[2 * b], dy = l[2 * a + 1] - l[2 * b + 1], d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; };
  lines.forEach((l, i) => { if (closed(l)) return; for (let e = 0; e < 2; e++) { const m = e ? l.length - 2 : 0, o = { i, e, x: l[m], y: l[m + 1], d: dir(l, e), to: null }; ends.push(o); const k = ((o.x / C) | 0) + ',' + ((o.y / C) | 0); (grid.get(k) || grid.set(k, []).get(k)).push(o); } });
  const cand = [];
  ends.forEach((a, ai) => { a.id = ai; });
  for (const a of ends) { const gx = (a.x / C) | 0, gy = (a.y / C) | 0;
    for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const b of grid.get((gx + u) + ',' + (gy + v)) || []) {
      if (b.id <= a.id || b.i === a.i) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d > gap) continue;
      const al = -(a.d[0] * b.d[0] + a.d[1] * b.d[1]); if (al < .55) continue;
      if (d > 3 && ((a.d[0] * dx + a.d[1] * dy) / d < .72 || (-b.d[0] * dx - b.d[1] * dy) / d < .72)) continue;
      cand.push([(1 - al) * 6 + d * .5, a, b]);
    } }
  cand.sort((p, q) => p[0] - q[0]);
  const par = new Int32Array(n).map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (const [, a, b] of cand) { if (a.to || b.to) continue; const p = find(a.i), q = find(b.i); if (p === q) continue; par[p] = q; a.to = b; b.to = a; }
  const byl = new Map(); ends.forEach((o) => { (byl.get(o.i) || byl.set(o.i, []).get(o.i))[o.e] = o; });
  const used = new Uint8Array(n), out = [];
  for (let i = 0; i < n; i++) { if (used[i]) continue; const es = byl.get(i); if (!es) { used[i] = 1; out.push(lines[i]); continue; }
    if (es[0].to && es[1].to) continue; // se arranca desde una punta libre
    let c = i, e = es[0].to ? 1 : 0; const parts = []; // se entra por la punta e
    for (;;) { used[c] = 1; const l = lines[c]; if (e === 0) for (let k = 0; k < l.length; k++) parts.push(l[k]); else for (let k = l.length - 2; k >= 0; k -= 2) parts.push(l[k], l[k + 1]); const nx = byl.get(c)[1 - e].to; if (!nx || used[nx.i]) break; c = nx.i; e = nx.e; }
    out.push(Float32Array.from(parts)); }
  for (let i = 0; i < n; i++) if (!used[i]) out.push(lines[i]);
  return out;
}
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
function lines(p) {
  const { w, h, E1, E2 } = P, d = p.det / 100, n = w * h, c = p.lim / 100;
  const mix = .12 + .78 * d, hi = d < .5 ? .80 - d * .72 : .44 - (d - .5) * .56, lo = hi * .5, F = new Float32Array(n);
  for (let i = 0; i < n; i++) F[i] = Math.max(E1[i] * (1 - mix) + E2[i] * mix, E2[i] * (.42 + .5 * d));
  // histéresis: una línea débil se queda solo si toca una fuerte
  const b = new Uint8Array(n), st = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (F[i] > hi && !b[i]) { b[i] = 1; st.push(i); while (st.length) { const q = st.pop(), qx = q % w, qy = (q / w) | 0; if (qx < 2 || qy < 2 || qx > w - 3 || qy > h - 3) continue; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const j = q + v * w + u; if (!b[j] && F[j] > lo) { b[j] = 1; st.push(j); } } } } }
  const act = thin(b, w, h); let ls = trace(b, act, w);
  ls = ls.filter((l) => plen(l) > 2.5); ls = join(ls, 4); ls = join(ls, 7 + 9 * c);
  const min = 7 + c * c * 130, out = [];
  for (const l of ls) {
    const L = plen(l); let s = 0, s1 = 0, m = 0; for (let k = 0; k < l.length; k += 2) { const i = (l[k + 1] | 0) * w + (l[k] | 0); s += F[i]; s1 += E1[i]; m++; } s /= m; s1 /= m;
    if (L * (.45 + .9 * s) < min) continue;
    out.push({ p: simplify(smooth(l, 2.2 + 2.4 * c), .32), s: s1, L });
  }
  return out;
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
function shade(p, ls) {
  const { w, h } = P, res = { dash: [], dots: null, hatch: [] }; if (!p.som || p.som === 'no') return res;
  const g = tonal(45), K = p.zonas + 1, sh = (p.int - 50) / 50 * .16, t = cuts(g, K).map((v) => Math.min(.97, Math.max(.02, v + sh)));
  const near = new Uint8Array(w * h); // zona pegada a las líneas principales: ahí no se repite la sombra
  const R = p.som === 'linea' ? 7 : 3;
  for (const l of ls) { const q = l.p; for (let k = 2; k < q.length; k += 2) { const dx = q[k] - q[k - 2], dy = q[k + 1] - q[k - 1], m = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3)); for (let s = 0; s <= m; s++) { const cx = (q[k - 2] + dx * s / m) | 0, cy = (q[k - 1] + dy * s / m) | 0; for (let y = Math.max(0, cy - R); y <= Math.min(h - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(w - 1, cx + R); x++) near[y * w + x] = 1; } } }
  if (p.som === 'linea') {
    const W = w >> 1, H = h >> 1, s = resize(g, w, h, W, H);
    t.forEach((lv) => { for (let l of iso(s, W, H, lv)) {
      for (let k = 0; k < l.length; k++) l[k] = l[k] * 2 + .5; if (plen(l) < 70) continue; l = smooth(l, 4); let cur = [];
      const end = () => { if (cur.length > 8) { const f = Float32Array.from(cur); if (plen(f) > 46) res.dash.push(simplify(f, .4)); } cur = []; };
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
  const ls = lines(p), sh = shade(p, ls), L = pack(ls.map((l) => l.p)), D = pack(sh.dash), H = pack(sh.hatch), S = Float32Array.from(ls, (l) => l.s);
  postMessage({ t: 'lines', id, L, S, D, H, dots: sh.dots || new Float32Array(0) }, [L.d.buffer, L.o.buffer, S.buffer, D.d.buffer, D.o.buffer, H.d.buffer, H.o.buffer]);
}
async function analyse(m) {
  const me = ++job, a = m.adj || autoAdj(P.L0), img = adjust(a); postMessage({ t: 'photo', adj: a, img: img.buffer, w: P.w, h: P.h }, [img.buffer]);
  let basic = false; P.ready = false;
  try {
    postMessage({ t: 'prog', v: .15 }); await session(); if (me !== job) return;
    postMessage({ t: 'prog', v: .35 }); await pause(); const a1 = await net(576); await pause(); if (me !== job) return;
    postMessage({ t: 'prog', v: .5 }); await pause(); const a2 = await net(1152); await pause(); if (me !== job) return; P.E1 = a1; P.E2 = a2;
  } catch (e) { if (me !== job) return; console.warn('[Stencil] red neuronal', e); basic = true; P.E1 = gradEdges(3.2); P.E2 = gradEdges(1.5); }
  P.ready = true; postMessage({ t: 'ready', basic });
}
onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.t === 'warm') { session().catch(() => {}); return; }
    if (m.t === 'photo') { P = { w: m.w, h: m.h, rgba: new Uint8ClampedArray(m.rgba), sm: {} }; const n = m.w * m.h, g = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (.299 * P.rgba[j] + .587 * P.rgba[j + 1] + .114 * P.rgba[j + 2]) / 255; P.L0 = g; await analyse(m); }
    else if (m.t === 'adj') await analyse(m);
    else if (m.t === 'auto') await analyse({});
    else if (m.t === 'lines') { if (P && P.ready) sendLines(m.p, m.id); else postMessage({ t: 'lines', id: m.id, skip: true }); }
    else if (m.t === 'tones') { const r = tones(m.p); postMessage({ t: 'tones', id: m.id, lab: r.lab.buffer, pct: r.pct, n: m.p.n }, [r.lab.buffer]); }
  } catch (e) { console.error('[Stencil]', e); postMessage({ t: 'error', id: m.id, of: m.t, msg: e.message }); }
};
