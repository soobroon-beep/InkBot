/* INKBOT · STENCIL — sube una foto y sale el stencil listo para imprimir.
   Todo corre en el celular (stencil-worker.js): no usa cuentas, llaves ni sube la foto a ningún lado. */
(function () {
'use strict';
var ST = window.STENCIL = {}, root, $ = {}, wk = null, hist = false;
var INK = [['#111111', 'Negro'], ['#4B2AA8', 'Morado'], ['#C4122F', 'Rojo'], ['#0B57C4', 'Azul']];
var PRE = { // sombra: cuánto punto y cuánta línea (la línea de Línea tiene sus propios ajustes)
  suave: ['Suave', { det: 45, pun: 34, tam: 36, con: 40, gro: 10 }],
  medio: ['Medio', { det: 60, pun: 50, tam: 36, con: 45, gro: 12 }],
  intenso: ['Intenso', { det: 78, pun: 76, tam: 30, con: 50, gro: 16 }]
};
var LIN0 = { det: 66, lim: 22, gro: 30, sil: 50, pts: 50, flu: 30, pelo: 0, neg: false, som: 'no', zonas: 3, int: 50, gs: 30, sep: 50, ang: 45 }, SOM0 = { pre: 'medio', det: 60, pun: 50, tam: 36, vr: 30, cs: 75, lz: 0, con: 45, gro: 12, sil: 25, lim: 30, pts: 50, pelo: 0, neg: false, som: 'punt', mix: false, zonas: 3, int: 50, gs: 30, sep: 50, ang: 45 };
var MARCAS = [['fina', 'Línea'], ['linea', 'Punteada'], ['puntos', 'Puntos'], ['rayado', 'Rayado'], ['cruz', 'Cruzado']]; // cómo se marca la sombra: las mismas en Línea y en Sombra
var MKI = { no: '<circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/>', fina: '<path d="M3 15c4-9 8 3 12-4 2-3 4-3 6-2"/>', linea: '<path d="M3 15c4-9 8 3 12-4 2-3 4-3 6-2" stroke-dasharray="3 3.6"/>', puntos: '<path d="M6 6h.01M12 6h.01M18 6h.01M6 12h.01M12 12h.01M18 12h.01M6 18h.01M12 18h.01M18 18h.01" stroke-width="2.8"/>', rayado: '<path d="M3 11l8-8M3 17L17 3M4 21L21 4M11 21l10-10M17 21l4-4"/>', cruz: '<path d="M3 12l9-9M4 20L20 4M12 21l9-9M12 3l9 9M4 4l16 16M3 12l9 9"/>', punt: '<path d="M4 20h.01M7 17h.01M8 20h.01M11 15h.01M11 19h.01M14 20h.01M14 16h.01M15 12h.01M17 18h.01M18 14h.01M19 9h.01M20 20h.01M20 17h.01M20 12h.01M12 9h.01M7 11h.01M17 4h.01" stroke-width="2.3"/>' };
function marcas(l, on) { return '<div class="st-mk">' + l.map(function (x) { return '<button data-a="som" data-v="' + x[0] + '" class="' + (x[0] === on ? 'on' : '') + '" aria-pressed="' + (x[0] === on) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + MKI[x[0]] + '</svg>' + x[1] + '</button>'; }).join('') + '</div>'; }
var MODOS = [['juntas', 'Las dos'], ['encima', 'Encima'], ['partida', 'Mitad'], ['ref', 'Solo foto'], ['sten', 'Solo stencil']];
function ajs() { var o = A.est === 'puntos' ? A.som2 : A.lin, d = A.est === 'puntos' ? SOM0 : LIN0; if (o.gs === undefined && o.gro !== undefined && o.zonas !== undefined) o.gs = o.gro; for (var k in d) if (o[k] === undefined) o[k] = d[k]; return o; } // ajustes del estilo activo
var PAL = {
  color: ['Colores', ['#2b1a9e', '#1476e6', '#12a86b', '#a8d62b', '#ffe23d', '#fffbe0']],
  gris: ['Grises', ['#0d0d0d', '#f7f5f1']],
  calor: ['Calor', ['#241a5e', '#8a1f8f', '#e0283e', '#f4a93a', '#fbf3c4']],
  neo: ['Neo japonés', ['#0c0b0a', '#8e1023', '#e0283e', '#22a77e', '#f4c04a', '#fff4d8']]
};
var PAPER = { carta: ['Carta', 21.59, 27.94], a4: ['A4', 21, 29.7], oficio: ['Oficio', 21.59, 35.56] };
var def = function () { return { v: 4, est: '', lin: Object.assign({}, LIN0), som2: Object.assign({}, SOM0), fon: true, tipo: 'foto', grid: 0, flip: false, umb: 45, avance: false, ink: 0, n: 6, simp: 25, pal: 'color', tl: true, modo: 'juntas', opa: 45, base: 'foto', br: 1, cmp: .5, cmy: .84, capa: 'todo', inkS: -1, split: 50, tool: 'borrar', pin: 30, cm: 15, hoja: 'carta', esp: false, fondo: 'blanco' }; };
var A = null, adj = { luz: 0, con: 0, def: 0 }, img = null, photo = null, vec = null, tone = null, iso = -1, strokes = [], redo = [], view = 'stencil', sub = 'ajustes', paso = 0, blob = null, busy = '', V = { k: 1, x: 0, y: 0, a: 0 };

/* ── iconos ── */
var IC = {
  back: '<path d="M15 5l-7 7 7 7"/>', pic: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5.5-5 3.5 3 3-2.5 4 4"/>', dl: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  foto: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>', sten: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13 7l4 4"/>',
  ton: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 8h8M12 12h9M12 16h8"/>', cmp: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18M8 10l-2 2 2 2M16 10l2 2-2 2"/>',
  er: '<path d="M8 20h12M5 15l8.5-9.5a2 2 0 0 1 3 0l2.5 2.5a2 2 0 0 1 0 3L11 20H8l-3-3a1.4 1.4 0 0 1 0-2z"/>', un: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', re: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', rot: '<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 5v6h-6"/>', crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', mas: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21M11 8v6M8 11h6"/>', menos: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21M8 11h6"/>', play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>', flip: '<path d="M12 3v18"/><path d="M8 7L3 12l5 5z"/><path d="M16 7l5 5-5 5z"/>', av: '<path d="M4 20c3-1 4-4 7-4s3 2 6 1 3-6 3-6"/><circle cx="17" cy="6" r="2.5"/>', vis: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', gota: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>', reloj: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>', plus: '<path d="M12 5v14M5 12h14"/>'
};
function ic(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>'; }

/* ── guardado del último trabajo (solo en este dispositivo) ── */
function db(fn) { return new Promise(function (ok) { try { var r = indexedDB.open('inkbot-stencil', 1); r.onupgradeneeded = function () { r.result.createObjectStore('k'); }; r.onerror = function () { ok(null); }; r.onsuccess = function () { var t = r.result.transaction('k', 'readwrite'), q = fn(t.objectStore('k')); t.oncomplete = function () { r.result.close(); ok(q && q.result); }; t.onerror = t.onabort = function () { r.result.close(); ok(null); }; }; } catch (e) { ok(null); } }); }
var svT = 0;
var sid = '';
function tms() { return T0.ms + (T0.on ? Date.now() - T0.on : 0); }
function save() { if (!blob) return; clearTimeout(svT); svT = setTimeout(guarda, 900); }
function guarda() { clearTimeout(svT); svT = 0; if (!vec || !blob) return; var c = document.createElement('canvas'), s = 160 / Math.max(img.w, img.h); c.width = img.w * s; c.height = img.h * s; var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 160, 160); drawInk(g, s, 0, 0, { bold: 2.2 }); var o = { sid: sid, A: JSON.parse(JSON.stringify(A)), adj: Object.assign({}, adj), w: img.w, strokes: strokes, hecho: hecho, tms: tms(), refs: refs.map(function (r) { return { id: r.id, u: r.u || (r.u = r.cv.toDataURL('image/jpeg', .85)) }; }), blob: blob, th: c.toDataURL('image/jpeg', .8), at: Date.now() }; db(function (d) { return d.put(o, 'ultimo'); }); NUBE.save(o, orig); }

/* ── mis stencils en la cuenta (Firestore del Estudio: estudio/{uid}/stencils y stencilimg) ── */
var NUBE = ST.nube = {
  F: null, user: null, subido: {},
  init: function () { if (this._p) return this._p; var self = this; this._p = (async function () { if (!window.ESTUDIO || ESTUDIO.DEMO) throw new Error('sin estudio'); await ESTUDIO.start(); var F = ESTUDIO.FBK; await F.load(); if (F.auth.authStateReady) await F.auth.authStateReady(); self.F = F; self.user = F.auth.currentUser; F.m.Au.onAuthStateChanged(F.auth, function (u) { var was = self.user; self.user = u; if (!!was !== !!u && $.home && !$.home.hidden) homeScreen(); }); return self; })(); this._p.catch(function () { NUBE._p = null; }); return this._p; },
  col: function (c) { var F = this.F; return F.m.F.collection(F.db, 'estudio', this.user.uid, c); },
  entrar: async function () { try { await this.init(); var Au = this.F.m.Au; await Au.signInWithPopup(this.F.auth, new Au.GoogleAuthProvider()); toast('Listo: tus stencils se guardan en tu cuenta.'); if (blob) save(); } catch (e) { if (e && /popup-blocked|operation-not-supported/.test(e.code || '')) { var Au2 = this.F.m.Au; return Au2.signInWithRedirect(this.F.auth, new Au2.GoogleAuthProvider()); } if (e && e.code && e.code.indexOf('popup-closed') < 0) toast('No se pudo entrar: ' + (e.code || e.message)); } },
  gen: {}, viejo: {}, otra: function (id) { this.gen[id] = (this.gen[id] || 0) + 1; this.viejo[id] = Math.max(this.viejo[id] || 0, this.subido[id] || 0); delete this.subido[id]; clearTimeout(this.tt[id]); clearTimeout(svT); svT = 0; }, // se recortó o giró: hay que subir la imagen otra vez
  tt: {}, save: function (o, src) { var self = this; clearTimeout(this.tt[o.sid]); this.tt[o.sid] = setTimeout(function () { self.sube(o, src); }, 2500); },
  sube: async function (o, src) { try { await this.init(); if (!this.user || !o.sid) return; var F = this.F.m.F, D = this.F.db, uid = this.user.uid, id = o.sid, gn = this.gen[id] || 0, otra = function () { return (NUBE.gen[id] || 0) !== gn; };
      if (!this.subido[id]) { var u = src.toDataURL('image/jpeg', .9), k = 0, n = Math.ceil(u.length / 700000); for (; k < n; k++) { if (otra()) { this.viejo[id] = Math.max(this.viejo[id] || 0, k); return; } await F.setDoc(F.doc(D, 'estudio', uid, 'stencilimg', id + '_' + k), { id: id + '_' + k, s: id, k: k, d: u.slice(k * 700000, (k + 1) * 700000) }); } if (otra()) { this.viejo[id] = Math.max(this.viejo[id] || 0, n); return; } this.subido[id] = n; for (var vj = n; vj < (this.viejo[id] || 0); vj++) await F.deleteDoc(F.doc(D, 'estudio', uid, 'stencilimg', id + '_' + vj)); delete this.viejo[id]; }
      for (var j = 0; j < (o.refs || []).length; j++) { var R = o.refs[j], rk = id + '_r' + R.id; if (this.subido[rk]) continue; var nn = Math.ceil(R.u.length / 700000); for (var kk = 0; kk < nn; kk++) await F.setDoc(F.doc(D, 'estudio', uid, 'stencilimg', rk + '_' + kk), { id: rk + '_' + kk, s: id, k: kk, d: R.u.slice(kk * 700000, (kk + 1) * 700000) }); this.subido[rk] = nn; }
      var rm = (o.refs || []).map(function (R) { return { id: R.id, n: NUBE.subido[id + '_r' + R.id] }; });
      if (otra()) return; var data = JSON.stringify({ A: o.A, adj: o.adj, w: o.w, strokes: o.strokes, hecho: o.hecho, refs: rm }); if (data.length > 900000) data = JSON.stringify({ A: o.A, adj: o.adj, w: o.w, strokes: [], hecho: [] });
      await F.setDoc(F.doc(D, 'estudio', uid, 'stencils', id), { id: id, at: o.at, th: o.th, n: this.subido[id], tms: o.tms, est: o.A.est || 'lineas', data: data });
    } catch (e) { console.warn('[Stencil] nube', e && (e.code || e.message)); } },
  lista: async function () { await this.init(); if (!this.user) return null; var F = this.F.m.F, q = await F.getDocs(F.query(this.col('stencils'), F.orderBy('at', 'desc'), F.limit(40))); return q.docs.map(function (d) { return d.data(); }); },
  abrir: async function (m) { var F = this.F.m.F, D = this.F.db, uid = this.user.uid, parts = []; for (var k = 0; k < (m.n || 1); k++) { var d = await F.getDoc(F.doc(D, 'estudio', uid, 'stencilimg', m.id + '_' + k)); if (!d.exists()) throw new Error('falta la imagen'); parts.push(d.data().d); }
    var b = await (await fetch(parts.join(''))).blob(), o = JSON.parse(m.data || '{}'), R = [], self = this; this.subido[m.id] = m.n;
    for (var j = 0; j < (o.refs || []).length; j++) { var r = o.refs[j], rk = m.id + '_r' + r.id, ps = []; for (var kk = 0; kk < r.n; kk++) { var dd = await F.getDoc(F.doc(D, 'estudio', uid, 'stencilimg', rk + '_' + kk)); if (dd.exists()) ps.push(dd.data().d); } if (ps.length === r.n) { R.push({ id: r.id, u: ps.join('') }); self.subido[rk] = r.n; } }
    return Object.assign(o, { sid: m.id, tms: m.tms || 0, blob: b, refs: R }); },
  borrar: async function (m) { var F = this.F.m.F, D = this.F.db, uid = this.user.uid, o = {}; try { o = JSON.parse(m.data || '{}'); } catch (e) {} for (var j = 0; j < (o.refs || []).length; j++) for (var kk = 0; kk < o.refs[j].n; kk++) await F.deleteDoc(F.doc(D, 'estudio', uid, 'stencilimg', m.id + '_r' + o.refs[j].id + '_' + kk)); await F.deleteDoc(F.doc(D, 'estudio', uid, 'stencils', m.id)); for (var k = 0; k < (m.n || 1); k++) await F.deleteDoc(F.doc(D, 'estudio', uid, 'stencilimg', m.id + '_' + k)); }
};

/* ── interfaz ── */
function build() {
  if (root) return; root = document.createElement('div'); root.id = 'stencil-app'; root.className = 's-stencil'; root.setAttribute('aria-label', 'Generador de stencil');
  root.innerHTML = '<header class="st-top"><button class="st-ib" data-a="back" aria-label="Volver">' + ic('back') + '</button><h1>Stencil</h1><button class="st-ib" data-a="inicio" data-k="pick" aria-label="Mis stencils y subir otro">' + ic('pic') + '</button><button class="st-dl" data-a="sheet" data-k="dl">' + ic('dl') + 'Descargar</button></header><div data-k="pf"></div>' +
    '<div class="st-home" data-k="home"></div>' +
    '<div class="st-work" data-k="work" hidden><div class="st-stage" data-k="stage"><canvas data-k="cv"></canvas><div class="st-prog" data-k="prog" role="status" hidden><span></span><i></i></div><button class="st-fit" data-a="fit" data-k="fit" hidden>Ver completo</button></div>' +
    '<div class="st-bar" data-k="bar" hidden></div><div class="st-panel" data-k="panel"></div><nav class="st-nav" data-k="nav">' + [['foto', 'Foto', 'foto'], ['stencil', 'Stencil', 'sten'], ['tonos', 'Tonos', 'ton'], ['sesion', 'Sesión', 'cmp']].map(function (n) { return '<button data-a="view" data-v="' + n[0] + '">' + ic(n[2]) + n[1] + '</button>'; }).join('') + '</nav></div>' +
    '<div class="st-ov" data-a="close" data-k="ov" hidden></div><div class="st-sheet" data-k="sheet" role="dialog" aria-label="Descargar stencil" hidden></div><div class="st-toast" data-k="toast" role="status" hidden></div><input type="file" accept="image/*" data-k="file" hidden><input type="file" accept="image/*" multiple data-k="reff" hidden>';
  document.body.appendChild(root); root.querySelectorAll('[data-k]').forEach(function (e) { $[e.dataset.k] = e; });
  root.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](b.dataset.v, b); });
  $.pf.addEventListener('click', function (e) { var b = e.target.closest('.ok[data-paso]'); if (!b || pasoVe > 4) return; if (+b.dataset.paso === 1) homeScreen(); else ACT.atras(); });
  root.addEventListener('input', onInput); root.addEventListener('change', function (e) { if (e.target.dataset && e.target.dataset.o && e.target.dataset.s && e.target.dataset.s !== 'gs') { q.lines.fast = false; ask('lines'); } }); root.addEventListener('change', function (e) { if (e.target === $.reff) { addRefs(Array.from($.reff.files)); $.reff.value = ''; return; } if (e.target === $.file) { var f = $.file.files[0]; $.file.value = ''; if (f) load(f); } });
  root.addEventListener('dragover', function (e) { e.preventDefault(); }); root.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer.files[0]; if (f && /^image\//.test(f.type)) load(f); });
  addEventListener('paste', function (e) { if (!shown()) return; var f = e.clipboardData && e.clipboardData.files[0]; if (f && /^image\//.test(f.type)) load(f); });
  addEventListener('resize', function () { if (shown() && img) { size(); fit(); } });
  addEventListener('popstate', function () { if (!shown()) return; hist = false; if (atras()) push(); else leave(); });
  pointers();
}
function shown() { return root && root.classList.contains('show'); }
function push() { if (!hist) { try { history.pushState({ stencil: 1 }, ''); hist = true; } catch (e) {} } }
function atras() { // un paso atrás: hoja de descarga → sesión → elegir estilo → ajustar foto → mis stencils → menú
  if (!$.sheet.hidden) { ACT.close(); return true; } if (rec) { ACT.norec(); return true; }
  if (full) { if (hoja) ACT.vh(''); else ACT.salir(); return true; }
  if (!$.work.hidden) { if (paso === 2) { ACT.atras(); return true; } if (!paso && view !== 'stencil' && vec) { ACT.view('stencil'); return true; } homeScreen(); return true; }
  return false;
}
function leave() { if (typeof window.goSplash === 'function') window.goSplash(); else { ST.hide(); var b = document.getElementById('btn-back'); if (b) b.click(); } }
function toast(t) { $.toast.textContent = t; $.toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { $.toast.hidden = true; }, 3600); }
// los cuatro pasos, siempre a la vista hasta que el stencil está listo; tocar uno terminado regresa a él
var pasoVe = 0, pfT = 0;
function pasosVe(n) {
  if (!window.INKUI) return; var de = pasoVe; pasoVe = n;
  var o = rec && n === 2 ? { t: 'Encuadra tu diseño', paso: 2, de: 4, s: 'Mueve las esquinas' } : n === 1 ? { t: 'Sube tu diseño', paso: 1, de: 4, s: 'Paso 1 de 4 · foto o dibujo' } : n === 2 ? { t: 'Ponle buena luz', paso: 2, de: 4, s: 'Paso 2 de 4 · el stencil ya se está dibujando' } : n === 3 ? { t: '¿Línea o sombra?', paso: 3, de: 4 }
    : rec ? { t: 'Encuadra tu diseño', p: 1, s: 'Mueve las esquinas' } : view === 'foto' ? { t: 'Cambia la luz de la foto', p: 1, s: 'El stencil se ajusta solo' } : view === 'tonos' ? { t: 'Mira dónde van tus sombras', p: 1, s: 'Desliza la línea para ver tu foto' } : view === 'sesion' ? { t: '¿Listo para tatuar?', p: 1, s: 'La pantalla se queda encendida' }
    : sub === 'retocar' ? { t: 'Retoca con el dedo', p: 1, s: 'Dos dedos mueven y acercan' } : sub === 'extra' && A.est !== 'puntos' ? { t: '¿Te marco las sombras?', p: 1, s: 'Para guiarte al sombrear' } : sub === 'extra' ? { t: '¿Cuánta línea lleva?', p: 1, s: 'Junto con los puntos' }
    : !vec ? { t: 'Dibujando tu stencil', p: .9, modo: 'piensa' } : { t: 'Listo. Descárgalo o ajústalo', p: 1, s: 'Desliza la línea para ver tu foto', modo: 'listo' };
  INKUI.di($.pf, o); if (n > de && de) INKUI.toque();
}
function homeScreen(err) {
  pasosVe(1);
  $.home.hidden = false; $.work.hidden = true; $.dl.hidden = $.pick.hidden = true;
  $.home.innerHTML = '<button class="st-drop" data-a="pick"><svg viewBox="0 0 24 24" aria-hidden="true">' + IC.pic + '</svg><b>Elegir imagen</b><span>De tu galería o la cámara</span></button>' + (err ? '<div class="st-err" role="alert">' + err + '</div>' : '') + '<div class="st-mis" data-k2="mis"></div>';
  var box = $.home.querySelector('[data-k2=mis]'), ver = function (o) { return new Date(o.at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + (o.tms > 6e4 ? ' · ' + Math.round(o.tms / 6e4) + ' min de sesión' : ''); };
  var local = function () { db(function (d) { return d.get('ultimo'); }).then(function (o) { if (!o || !o.blob || $.home.hidden || box.querySelector('.st-last')) return; var b = document.createElement('button'); b.className = 'st-last'; b.dataset.a = 'last'; b.innerHTML = '<img alt=""><span><b>Seguir con el último</b><small></small></span>'; b.querySelector('img').src = o.th; b.querySelector('small').textContent = ver(o); ACT.last = function () { load(o.blob, o); }; box.appendChild(b); }); };
  box.innerHTML = '<p class="st-hint st-c">Buscando tus stencils…</p>';
  NUBE.init().then(function () {
    if (!NUBE.user) { box.innerHTML = '<button class="st-acc" data-a="entrar"><b>Guardar en mi cuenta</b><small>Entra con Google y tus stencils te salen en el celular, el iPad y la compu, tal como los dejaste.</small></button>'; local(); return; }
    return NUBE.lista().then(function (L) {
      if ($.home.hidden) return; if (!L || !L.length) { box.innerHTML = '<p class="st-hint st-c">Aquí van a salir tus stencils guardados en tu cuenta.</p>'; return; }
      box.innerHTML = '<span class="st-lb">Mis stencils</span><div class="st-grid">' + L.map(function (o, i) { return '<div class="st-it"><button data-a="abre" data-v="' + i + '"><img alt="" src="' + o.th + '"><small>' + (o.est === 'puntos' ? 'Sombra' : 'Línea') + '</small><em>' + ver(o) + '</em></button><button class="st-del" data-a="borra" data-v="' + i + '" aria-label="Borrar este stencil">' + ic('x') + '</button></div>'; }).join('') + '</div>';
      ACT.abre = function (v) { var m = L[+v]; prog(); toast('Abriendo…'); NUBE.abrir(m).then(function (o) { load(o.blob, o); }).catch(function () { toast('No se pudo abrir. Revisa tu internet.'); }); };
      ACT.borra = function (v) { var m = L[+v]; if (!confirm('¿Borrar este stencil de tu cuenta? No se puede deshacer.')) return; NUBE.borrar(m).then(homeScreen).catch(function () { toast('No se pudo borrar.'); }); };
    });
  }).catch(function (e) { box.innerHTML = e && e.code === 'permission-denied' ? '<p class="st-hint st-c">Tu cuenta todavía no tiene permiso para guardar stencils en la nube. Mientras, se guardan en este dispositivo.</p>' : ''; local(); });
}
function sl(k, l, min, max, obj) { var v = obj === 'S' ? ajs()[k] : (obj || A)[k]; return '<label class="st-sl"><span>' + l + '</span><input type="range" data-s="' + k + '"' + (obj === 'S' ? ' data-o="1"' : '') + ' min="' + min + '" max="' + max + '" value="' + v + '" style="--p:' + (v - min) / (max - min) * 100 + '%"><output>' + v + '</output></label>'; }
function chips(a, list, on, cls) { return '<div class="' + (cls || 'st-ch') + '">' + list.map(function (x) { return '<button data-a="' + a + '" data-v="' + x[0] + '" class="' + (x[0] === on ? 'on' : '') + '" aria-pressed="' + (x[0] === on) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
function tgl(k, l, o) { return '<label class="st-row"><span>' + l + '</span><span class="tgl"><input type="checkbox" data-c="' + k + '"' + (o ? ' data-o="1"' : '') + ((o ? ajs() : A)[k] ? ' checked' : '') + '><span></span></span></label>'; }
function panel() {
  var h = ''; pasosVe(paso === 2 ? 3 : paso ? 2 : 5);
  root.querySelectorAll('.st-nav button').forEach(function (b) { var on = b.dataset.v === view; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  root.classList.toggle('paso', !!paso);
  var fon = vec && vec.sujeto ? tgl('fon', 'Quitar el fondo') : NV > 1 && A.tipo === 'foto' ? '<div class="st-row"><span class="st-hint">Modo ligero activo.</span><button class="st-ghost" data-a="reintenta">Usar modo completo</button></div>' : '';
  if (view === 'foto' && paso === 2) h = '<div class="st-pick2"><button data-a="est" data-v="lineas"><b>Línea</b><span>Solo las líneas, limpias y continuas, listas para calcar.</span></button><button data-a="est" data-v="puntos"><b>Sombra</b><span>Líneas finas y la sombra marcada con puntos, línea o rayado.</span></button></div><button class="st-ghost st-back2" data-a="atras">Volver a la foto</button>';
  else if (view === 'foto' && rec) h = '<div class="st-big"><button data-a="norec">Cancelar</button><button class="pri" data-a="sirec">Recortar</button></div>';
  else if (view === 'foto') h = '' + sl('luz', 'Luz', -100, 100, adj) + sl('con', 'Contraste', -50, 100, adj) + sl('def', 'Definición', 0, 100, adj) + '<div class="st-row st-fa"><button class="st-ghost" data-a="auto">Automático</button><button class="st-ghost" data-a="cero">Original</button><button class="st-ghost" data-a="recorta">' + ic('crop') + 'Recortar</button><button class="st-ghost" data-a="gira">' + ic('rot') + 'Girar</button>' + (vec && vec.caja && vec.caja[2] * vec.caja[3] < .72 ? '<button class="st-ghost" data-a="acerca">Acercar al personaje</button>' : '') + '</div>' + chips('tipo', [['foto', 'Es una foto'], ['dibujo', 'Es un dibujo']], A.tipo, 'st-seg st-tipo') + (paso ? '<div class="st-big"><button class="pri" data-a="sigue">Siguiente</button></div>' : '');
  else if (view === 'stencil') {
    if (!A.est) A.est = 'lineas'; var pt = A.est === 'puntos', S = ajs();
    if (sub !== 'retocar' && sub !== 'extra') sub = 'ajustes';
    var otro = '<button class="st-ghost st-swap" data-a="est" data-v="' + (pt ? 'lineas' : 'puntos') + '">Cambiar a ' + (pt ? 'solo Línea' : 'Sombra') + '</button>', fab = '<button class="st-ghost st-swap" data-a="reset">Restablecer ajustes</button>';
    var marca = function () { var ab = S.som === 'puntos' || S.som === 'rayado' || S.som === 'cruz', ag = S.som === 'rayado' || S.som === 'cruz'; return sl('zonas', 'Zonas', 1, 5, 'S') + sl('int', 'Cantidad', 0, 100, 'S') + (pt ? tgl('mix', 'Con puntillismo', 1) : '') + INKUI.mas('st-mk', 'Más ajustes', '', sl('gs', ab && !ag ? 'Tamaño' : 'Grosor', 0, 100, 'S') + (ab ? sl('sep', 'Separación', 0, 100, 'S') : '') + (ag ? sl('ang', 'Ángulo', 0, 180, 'S') : '') + (pt && S.mix ? sl('pun', 'Puntillismo', 0, 100, 'S') : '') + '<p class="st-hint">Zonas = cuántos niveles de sombra se marcan. Cantidad = de qué tan oscuro empieza a marcar.</p>' + fab + (pt ? otro : '')); };
    h = chips('sub', pt ? [['ajustes', 'Sombras'], ['extra', 'Líneas'], ['retocar', 'Retocar']] : [['ajustes', 'Líneas'], ['extra', 'Marcar sombras'], ['retocar', 'Retocar']], sub, 'st-seg st-sub');
    if (sub === 'ajustes' && !pt) h += sl('gro', 'Grosor', 0, 100, 'S') + sl('det', 'Detalle', 0, 100, 'S') + INKUI.mas('st-av', 'Más ajustes', '', sl('lim', 'Limpieza', 0, 100, 'S') + sl('flu', 'Unir trazos', 0, 100, 'S') + sl('pelo', 'Pelaje', 0, 100, 'S') + sl('sil', 'Borde exterior', 0, 100, 'S') + sl('pts', 'Puntitos', 0, 100, 'S') + tgl('neg', 'Rellenar lo negro', 1) + fon + '<p class="st-hint">Detalle = cuántas líneas finas (pelo, pestañas). Limpieza = fuera rayitas sueltas. Unir trazos = junta pelo y melena en trazos largos. Pelaje = busca los mechones del pelo de animales (súbelos en fotos de animales). Borde exterior = qué tan grueso va el contorno de afuera. Puntitos = respeta pupilas, perlas y puntos chicos.</p>' + fab + otro);
    else if (sub === 'extra' && !pt) h += marcas([['no', 'Sin']].concat(MARCAS), S.som) + (S.som === 'no' ? '' : marca()) + otro;
    else if (sub === 'ajustes' && S.som !== 'punt') h += marcas([['punt', 'Puntillismo']].concat(MARCAS), S.som) + marca();
    else if (sub === 'ajustes') h += marcas([['punt', 'Puntillismo']].concat(MARCAS), S.som) + chips('pre', Object.keys(PRE).map(function (k) { return [k, PRE[k][0]]; }), S.pre) + sl('pun', 'Cantidad', 0, 100, 'S') + sl('tam', 'Tamaño', 0, 100, 'S') + INKUI.mas('st-av', 'Más ajustes', '', sl('vr', 'Variar tamaño', 0, 100, 'S') + sl('det', 'Definición', 0, 100, 'S') + sl('cs', 'Contraste', 0, 100, 'S') + sl('lz', 'Luces limpias', 0, 100, 'S') + tgl('neg', 'Rellenar lo negro', 1) + '<p class="st-hint">Definición = qué tanto se marcan los detalles chicos con puntos. Contraste = iguala la luz por zonas: en fotos (animales, retratos) deja ver la forma dentro de las sombras. Luces limpias = deja sin puntos las partes más claras.</p>' + fab + otro);
    else if (sub === 'extra') h += sl('con', 'Líneas', 0, 100, 'S') + sl('gro', 'Grosor', 0, 100, 'S') + INKUI.mas('st-av', 'Más ajustes', '', sl('lim', 'Limpieza', 0, 100, 'S') + sl('pelo', 'Pelaje', 0, 100, 'S') + sl('sil', 'Borde exterior', 0, 100, 'S') + sl('pts', 'Puntitos', 0, 100, 'S') + fon + '<p class="st-hint">Pelaje = marca los mechones en animales. Líneas = cuántas líneas lleva junto con los puntos (0 = solo puntos).</p>' + otro);
    else h += '<div class="st-t">' + [['borrar', 'er', 'Borrar'], ['dibujar', 'sten', 'Dibujar'], ['mas', 'mas', '+ Detalle'], ['menos', 'menos', '− Detalle']].map(function (t) { return '<button data-a="tool" data-v="' + t[0] + '" class="' + (A.tool === t[0] ? 'on' : '') + '" aria-pressed="' + (A.tool === t[0]) + '">' + ic(t[1]) + '<small>' + t[2] + '</small></button>'; }).join('') + '</div>' + (todo() ? '' : sl('pin', 'Tamaño', 1, 100)) + (A.tool === 'mas' || A.tool === 'menos' ? chips('alc', [['pincel', 'Con pincel'], ['todo', 'A todo el diseño']], A.alc || 'pincel', 'st-seg') + (todo() ? sl('glob', 'Detalle en todo', -100, 100, 'S') : '') : '') + '<div class="st-row"><span class="st-hint">' + (todo() ? 'Más (derecha) o menos (izquierda) detalle en todo el stencil. Con pincel puedes ajustar además una zona.' : { mas: 'Pinta sobre los ojos o lo que quieras con más detalle.', menos: 'Pinta donde sobren líneas para limpiarlo.' }[A.tool] || 'Un dedo retoca, dos dedos mueven y acercan.') + '</span><button class="st-ib" data-a="undo" aria-label="Deshacer"' + (strokes.length ? '' : ' disabled') + '>' + ic('un') + '</button><button class="st-ib" data-a="redo" aria-label="Rehacer"' + (redo.length ? '' : ' disabled') + '>' + ic('re') + '</button></div>';
  } else if (view === 'tonos') {
    h = '<div class="st-sw" data-k2="sw"></div>' + sl('n', 'Tonos', 2, 8) + INKUI.mas('st-to', 'Colores y más', '', chips('pal', Object.keys(PAL).map(function (k) { return [k, PAL[k][0]]; }), A.pal) + sl('simp', 'Simplificar', 0, 100) + tgl('tl', 'Líneas encima'));
  } else h = '<div class="st-big st-go"><button class="pri" data-a="sesion">' + (T0.ms || T0.on ? 'Seguir la sesión' : 'Empezar sesión') + '</button></div>' + (T0.ms ? '<p class="st-hint st-c">Llevas <b>' + hhmm() + '</b> tatuando este diseño.</p>' : '') + '<span class="st-lb">¿Cómo lo quieres ver?</span>' + modes() + (A.modo === 'sten' ? '' : chips('base', FT, A.base, 'st-seg')) + (A.base === 'tonos' && A.modo !== 'sten' ? '<div class="st-sw" data-k2="sw"></div>' + sl('n', 'Tonos', 2, 8) : '') + '<p class="st-hint">Ya en la sesión, en «Vista» cambias esto, los tonos y los colores, y en «Herramientas» tienes girar, cuadrícula, espejo y marcar tu avance.</p>';
  $.panel.innerHTML = h; swatches();
}
var BASES = [['foto', 'Foto real'], ['grises', 'Grises'], ['tonos', 'Tonos'], ['negros', 'Negros']];
function swatches() { var P = ramp(A.n); root.querySelectorAll('[data-k2=sw]').forEach(function (e) { swatch(e, P); }); }
function swatch(e, P) { e.className = 'st-sw' + (iso >= 0 ? ' iso' : ''); e.innerHTML = P.map(function (c, i) { return '<button data-a="iso" data-v="' + i + '" class="' + (iso === i ? 'on' : '') + '" aria-label="Tono ' + (i + 1) + '" aria-pressed="' + (iso === i) + '" style="--c:rgb(' + c + ');--i:' + (c[0] * .3 + c[1] * .59 + c[2] * .11 > 130 ? '#0c0b0a' : '#F4EBDD') + '">' + (tone && tone.n === A.n ? Math.round(tone.pct[i] * 100) + '%' : i + 1) + '</button>'; }).join(''); }
/* ── sesión de tatuaje: barra, reloj y pantalla encendida ── */
var orig = null, hoja = '', SINK = [['#111111', 'Negro'], ['#E0283E', 'Rojo'], ['#8E2BD6', 'Morado'], ['#0B57C4', 'Azul'], ['#12A86B', 'Verde'], ['#F2B705', 'Amarillo']];
var hecho = [], avCv = null, gcache = { k: '', c: null };
var full = false, lock = false, mark = null, T0 = { ms: 0, on: 0, t: 0 }, wl = null;
function hhmm() { var t = Math.floor((T0.ms + (T0.on ? Date.now() - T0.on : 0)) / 1000), p = function (v) { return String(v).padStart(2, '0'); }; return (t / 3600 | 0) + ':' + p((t / 60 | 0) % 60) + ':' + p(t % 60); }
function clock() { var e = root.querySelector('[data-k2=ck]'); if (e) e.textContent = hhmm(); if (A.desc && full && tms() - brk >= A.desc * 6e4 && !root.querySelector('.st-brk')) descanso(); }
async function wake(on) { try { if (on && navigator.wakeLock) wl = await navigator.wakeLock.request('screen'); else if (wl) { wl.release(); wl = null; } } catch (e) {} }
document.addEventListener('visibilitychange', function () { if (full && document.visibilityState === 'visible') wake(true); });
var MIC = { juntas: '<rect x="3" y="4" width="8" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/>', encima: '<rect x="3" y="7" width="13" height="13" rx="1.5"/><rect x="8" y="3" width="13" height="13" rx="1.5"/>', partida: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M12 2v20"/>', ref: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5.5-5 3.5 3 3-2.5 4 4"/>', sten: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M7 16l1.5-4 6-6 2.5 2.5-6 6z"/>' };
function todo() { return (A.tool === 'mas' || A.tool === 'menos') && A.alc === 'todo'; }
function modes() { return '<div class="st-modes">' + MODOS.map(function (m) { return '<button data-a="modo" data-v="' + m[0] + '" class="' + (A.modo === m[0] ? 'on' : '') + '" aria-pressed="' + (A.modo === m[0]) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + MIC[m[0]] + '</svg><small>' + m[1] + '</small></button>'; }).join('') + '</div>'; }
function vista() { // hoja «Vista»: qué ver, cómo ver la referencia y sus ajustes
  var ref = A.modo !== 'sten', h = '<span class="st-lb">Ver</span>' + modes();
  if (ref) h += '<span class="st-lb">Fotos de referencia</span><div class="st-refs">' + [orig].concat(refs.map(function (r) { return r.cv; })).map(function (c, i) { return '<button data-a="ref" data-v="' + i + '" class="' + (curRef === i ? 'on' : '') + '" aria-label="Referencia ' + (i + 1) + '"><img alt="" src="' + thumb(c) + '"><small>' + (i ? i + 1 : 'Principal') + '</small></button>'; }).join('') + (refs.length < 6 ? '<button data-a="addref" class="st-add" aria-label="Agregar referencia">' + ic('plus') + '<small>Agregar</small></button>' : '') + '</div>' + (curRef ? '<button class="st-ghost st-swap" data-a="delref">Quitar esta referencia</button>' : '');
  if (ref) h += '<span class="st-lb">Ver la referencia en</span>' + chips('base', BASES, A.base, 'st-seg st-seg4');
  if (ref && A.base === 'tonos') h += '<div class="st-sw" data-k2="sw"></div><div class="st-row st-tn">' + sl('n', 'Tonos', 2, 8) + '<button class="st-pal" data-a="pal2" aria-label="Cambiar colores de los tonos" style="--g:linear-gradient(90deg,' + PAL[A.pal][1].join(',') + ')"><i></i>' + PAL[A.pal][0] + '</button></div>';
  if (ref && A.base === 'negros') h += sl('umb', 'Negros', 5, 95);
  if (A.modo === 'encima') h += sl('opa', 'Imagen', 0, 100) + '<div class="st-row"><span>Color de la línea</span><span class="st-cols">' + SINK.map(function (c, i) { return '<button data-a="sink" data-v="' + i + '" style="--c:' + c[0] + '" class="' + ((A.sink || 0) === i ? 'on' : '') + '" aria-label="' + c[1] + '" aria-pressed="' + ((A.sink || 0) === i) + '"></button>'; }).join('') + '</span></div>';
  return h;
}
function herr() { // hoja «Herramientas»
  var b = function (a, i, l, on) { return '<button data-a="' + a + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + !!on + '">' + ic(i) + '<small>' + l + '</small></button>'; };
  return '<div class="st-hgrid">' + b('rot', 'rot', 'Girar') + b('grid', 'grid', A.grid ? 'Cuadros: ' + A.grid : 'Cuadrícula', A.grid) + b('flip', 'flip', 'Espejo', A.flip) + b('avance', 'av', A.avance ? 'Marcando avance' : 'Marcar avance', A.avance) + b('limpia', 'trash', 'Borrar avance') + b('gota', 'gota', A.gota ? 'Tono: toca' : 'Cuentagotas', A.gota) + b('desc', 'reloj', A.desc ? 'Descanso ' + A.desc + ' min' : 'Descanso', A.desc) + b('libres', 'mic', VOZ.cont ? 'Manos libres: sí' : 'Manos libres', VOZ.cont) + b('fit', 'mas', 'Ver completo') + b('ayudav', 'mic', 'Qué le digo') + '</div><p class="st-hint">Avance: pinta con un dedo lo que ya tatuaste. Cuentagotas: toca un punto y ves qué tono es y toda su zona. Descanso: te avisa para estirarte e hidratar al cliente. Manos libres: te escucha todo el tiempo; si no, toca el micrófono y di una orden.</p>';
}
var FT = [['foto', 'Foto real'], ['tonos', 'Tonos']]; // en la sesión sale la foto real; con un toque se ve en tonos
function bar() {
  $.bar.hidden = !full; $.bar.classList.toggle('lk', lock); if (!full) { $.bar.innerHTML = ''; return; }
  var b = function (a, i, l, on, v) { return '<button data-a="' + a + '"' + (v != null ? ' data-v="' + v + '"' : '') + ' class="' + (on ? 'on' : '') + '" aria-pressed="' + !!on + '" aria-label="' + l + '">' + ic(i) + '<small>' + l + '</small></button>'; };
  var ck = '<button data-a="time" class="ck" aria-label="' + (T0.on ? 'Pausar' : 'Seguir') + ' el tiempo">' + ic(T0.on ? 'pause' : 'play') + '<b data-k2="ck">' + hhmm() + '</b></button>';
  var mic = vozOk() ? b('voz', 'mic', VOZ.rec ? 'Escuchando…' : 'Voz', !!VOZ.rec || VOZ.cont) : '';
  if (lock) { hoja = ''; $.bar.innerHTML = '<div class="st-tools st-mini">' + ck + '<span>' + mic + b('lock', 'lock', 'Desbloquear', 1) + '</span></div>'; return; } // bloqueada: casi toda la pantalla para la imagen
  var mn = {}; MODOS.forEach(function (m) { mn[m[0]] = m[1]; });
  $.bar.innerHTML = (hoja ? '<div class="st-ssheet"><div class="st-shh"><b>' + (hoja === 'vista' ? 'Vista' : 'Herramientas') + '</b><button class="st-ghost" data-a="vh" data-v="">Listo</button></div>' + (hoja === 'vista' ? vista() : herr()) + '</div>' : '') +
    (hoja || A.modo === 'sten' ? '' : '<div class="st-ft">' + chips('base', FT, A.base, 'st-seg') + (A.base === 'tonos' && !curRef ? '<div class="st-sw" data-k2="sw"></div>' : '') + '</div>') + '<div class="st-tools">' + ck + b('vh', 'vis', mn[A.modo], hoja === 'vista', hoja === 'vista' ? '' : 'vista') + b('vh', 'grid', 'Herramientas', hoja === 'herr', hoja === 'herr' ? '' : 'herr') + (A.avance && hoja !== 'herr' ? b('avance', 'av', 'Avance', 1) : '') + mic + b('lock', 'lock', 'Bloquear') + b('salir', 'x', 'Salir') + '</div>';
  swatches();
}
function ramp(n) { var S = PAL[A.pal][1].map(function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }), o = []; for (var i = 0; i < n; i++) { var t = i / (n - 1) * (S.length - 1), a = Math.min(S.length - 2, t | 0), f = t - a; o.push(S[a].map(function (v, j) { return Math.round(v + (S[a + 1][j] - v) * f); })); } return o; }

/* ── acciones ── */
var LK = ['det', 'lim', 'gro', 'pun', 'tam', 'con'], ACT = ST._act = {
  back: function () { if (!atras()) { if (hist) history.back(); else leave(); } },
  pick: function () { $.file.click(); }, inicio: function () { if (full) ACT.salir(); homeScreen(); }, entrar: function () { NUBE.entrar(); }, abre: function () {}, borra: function () {},
  sigue: function () { revisa(); paso = 2; panel(); size(); fit(); },
  atras: function () { paso = 1; panel(); size(); fit(); },
  est: function (v) { A.est = v; sub = 'ajustes'; ajs(); if (paso) { paso = 0; view = 'stencil'; } panel(); size(); fit(); ask('lines'); save(); },
  cero: function () { adj = { luz: 0, con: 0, def: 0 }; panel(); ajusta(); },
  view: function (v) { rec = null; var s0 = view === 'sesion'; if (view === 'foto' && v !== 'foto') revisa(); view = v; if (v !== 'tonos' && v !== 'sesion') { if (iso >= 0) { iso = -1; paintTones(); } } if (s0 !== (v === 'sesion')) { V.a = 0; mark = null; fit(); } panel(); if (needTones()) ask('tones'); draw(); },
  sub: function (v) { sub = v; panel(); },
  som: function (v) { var S = ajs(); S.som = v; panel(); ask('lines'); save(); },
  pre: function (v) { Object.assign(A.som2, PRE[v][1]); A.som2.pre = v; panel(); ask('lines'); save(); },
  ink: function (v) { A.ink = +v; sheet(); dirty(); }, inks: function (v) { A.inkS = +v === A.ink ? -1 : +v; sheet(); dirty(); }, capa: function (v) { A.capa = v; sheet(); },
  reset: function () { var S = ajs(), d = A.est === 'puntos' ? SOM0 : LIN0, som = S.som; Object.assign(S, d); S.som = som; panel(); ask('lines'); save(); toast('Ajustes como al principio.'); },
  recorta: function () { rec = [.06, .06, .94, .94]; panel(); size(); fit(); }, norec: function () { rec = null; panel(); size(); fit(); }, sirec: function () { var b = rec; rec = null; if (b) cambia(b, 0); }, gira: function () { cambia(null, 1); },
  tool: function (v) { A.tool = v; panel(); },
  undo: function () { if (!strokes.length) return; var x = strokes.pop(); redo.push(x); panel(); if (x.s) ask('lines'); dirty(); save(); },
  redo: function () { if (!redo.length) return; var x = redo.pop(); strokes.push(x); panel(); if (x.s) ask('lines'); dirty(); save(); },
  tipo: function (v) { if (A.tipo === v) return; A.tipo = v; panel(); worker().postMessage({ t: 'tipo', tipo: v }); },
  pal: function (v) { A.pal = v; panel(); paintTones(); draw(); save(); },
  iso: function (v) { iso = iso === +v ? -1 : +v; swatches(); paintTones(); draw(); },
  modo: function (v) { A.modo = v; panel(); bar(); V.a = 0; size(); fit(); save(); }, base: function (v) { var at = V.k <= fitK() * 1.02; A.base = v; if (v !== 'tonos' && iso >= 0) { iso = -1; paintTones(); } panel(); bar(); size(); if (at) fit(); else draw(); save(); if (needTones()) ask('tones'); draw(); },
  reintenta: function () { NV = 0; ls('inkbot-stencil-nivel', null); worker().postMessage({ t: 'nivel', v: 0 }); afinando = true; worker().postMessage({ t: 'rehace' }); },
  acerca: function () { var b = vec && vec.caja; if (b) load(blob, null, b); },
  auto: function () { worker().postMessage({ t: 'auto' }); }, fit: function () { fit(); }, last: function () {},
  sesion: function () { if (!vec) return; try { if (root.requestFullscreen && !document.fullscreenElement) root.requestFullscreen({ navigationUI: 'hide' }).catch(function () {}); } catch (e) {} full = true; root.classList.add('ses'); if (!T0.on) ACT.time(); bar(); if (needTones()) ask('tones'); size(); fit(); wake(true); },
  salir: function () { VOZ.cont = false; if (VOZ.rec) { try { VOZ.rec.stop(); } catch (e) {} } try { if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); } catch (e) {} if (T0.on) ACT.time(); full = lock = false; hoja = ''; root.classList.remove('ses'); V.a = 0; bar(); panel(); size(); fit(); wake(false); },
  time: function () { if (T0.on) { T0.ms += Date.now() - T0.on; T0.on = 0; save(); } else T0.on = Date.now(); clearInterval(T0.t); if (T0.on) T0.t = setInterval(clock, 1000); bar(); },
  rot: function () { turn(Math.PI / 2); }, lock: function () { var at = V.k <= fitK() * 1.02; lock = !lock; bar(); size(); if (at) fit(); else draw(); toast(lock ? 'Bloqueada: ya no se mueve si la rozas.' : 'Desbloqueada.'); },
  vh: function (v) { var at = V.k <= fitK() * 1.02; hoja = v || ''; bar(); size(); if (at) fit(); else draw(); },
  pal2: function () { var k = Object.keys(PAL); A.pal = k[(k.indexOf(A.pal) + 1) % k.length]; paintTones(); bar(); draw(); save(); },
  ref: function (v) { curRef = +v; gcache.k = ''; bar(); draw(); },
  addref: function () { $.reff.click(); },
  delref: function () { if (!curRef) return; refs.splice(curRef - 1, 1); curRef = 0; gcache.k = ''; bar(); draw(); save(); },
  gota: function () { A.gota = !A.gota; if (A.gota) { mark = null; if (!tone || tone.n !== A.n) ask('tones'); toast('Toca un punto del diseño para ver su tono.'); } else { iso = -1; paintTones(); } bar(); draw(); },
  desc: function () { var L = [0, 30, 45, 60, 90]; A.desc = L[(L.indexOf(A.desc || 0) + 1) % L.length]; brk = tms(); bar(); save(); if (A.desc) toast('Te aviso cada ' + A.desc + ' minutos de sesión.'); },
  libres: function () { VOZ.cont = !VOZ.cont; if (VOZ.cont) { if (!VOZ.rec) escucha(); toast('Manos libres: di una orden cuando quieras. Di «ayuda» para oír las órdenes.'); } else if (VOZ.rec) { try { VOZ.rec.stop(); } catch (e) {} } bar(); },
  voz: function () { if (VOZ.rec) { VOZ.cont = false; try { VOZ.rec.stop(); } catch (e) {} } else escucha(); },
  ayudav: function () { ayudaVoz(); },
  descok: function () { var e = root.querySelector('.st-brk'); if (e) e.remove(); brk = tms(); },
  alc: function (v) { A.alc = v; panel(); save(); },
  sink: function (v) { A.sink = +v; bar(); draw(); save(); },
  base2: function () { var k = BASES.map(function (x) { return x[0]; }); ACT.base(k[(k.indexOf(A.base) + 1) % k.length]); },
  grid: function () { A.grid = { 0: 3, 3: 6, 6: 0 }[A.grid] || 0; bar(); draw(); save(); }, flip: function () { A.flip = !A.flip; mark = null; bar(); draw(); save(); },
  avance: function () { A.avance = !A.avance; bar(); draw(); toast(A.avance ? 'Pinta con un dedo lo que ya tatuaste. Dos dedos mueven.' : 'Avance guardado. Vuelve a tocar «Avance» para seguir marcando.'); }, limpia: function () { hecho = []; avCv = null; bar(); draw(); }, modo2: function () { var M = ['juntas', 'encima', 'partida']; ACT.modo(M[(M.indexOf(A.modo) + 1) % 3]); },
  sheet: function () { if (!vec) return; A.capa = 'todo'; $.ov.hidden = $.sheet.hidden = false; sheet(); }, close: function () { $.ov.hidden = $.sheet.hidden = true; save(); },
  hoja: function (v) { A.hoja = v; sheet(); }, fondo: function (v) { A.fondo = v; sheet(); },
  png: function (v, b) { out(b, 'png'); }, pdf: function (v, b) { out(b, 'pdf'); }, share: function (v, b) { out(b, 'share'); }
};
/* luz y contraste: se ven al momento; el stencil se actualiza al soltar, sin volver a dibujar las líneas */
var adT = 0, adRun = false, adNext = false, adQuiet = 0, adNet = null;
function ajusta() { clearTimeout(adT); adQuiet = Date.now(); adT = setTimeout(function () { if (adRun) { adNext = true; return; } adRun = true; worker().postMessage({ t: 'adj', adj: Object.assign({}, adj) }); }, 70); }
function revisa() { if (A.tipo !== 'foto' || NV > 1 || !adNet || Math.abs(adj.luz - adNet.luz) + Math.abs(adj.con - adNet.con) < 35) return; adNet = Object.assign({}, adj); afinando = true; worker().postMessage({ t: 'rehace' }); } // la luz cambió mucho: se vuelven a buscar las líneas con la foto nueva
var liT = 0; function luego() { clearTimeout(liT); liT = setTimeout(function () { if (adRun || Date.now() - adQuiet < 380) return luego(); ask('lines'); }, 400); }
function onInput(e) {
  var t = e.target, k = t.dataset.s;
  if (k) {
    var v = +t.value; t.style.setProperty('--p', (v - t.min) / (t.max - t.min) * 100 + '%'); t.nextElementSibling.textContent = v;
    if (k in adj && view === 'foto') { adj[k] = v; quick(); if (cmpOn()) draw(); ajusta(); return; }
    if (k === 'gs') { ajs().gs = v; moving = false; dirty(); save(); return; }
    if (t.dataset.o) { var S = ajs(); S[k] = v; q.lines.fast = true; if (A.est === 'puntos' && S.pre && k in PRE.medio[1]) { S.pre = ''; root.querySelectorAll('[data-a=pre]').forEach(function (b) { b.classList.remove('on'); }); } ask('lines'); save(); return; }
    A[k] = v; if (LK.indexOf(k) >= 0) ask('lines');
    else if (k === 'n' || k === 'simp') { if (k === 'n') { iso = -1; swatches(); } ask('tones'); } else draw(); save(); return;
  }
  if (t.dataset.c) { (t.dataset.o ? ajs() : A)[t.dataset.c] = t.checked; if (t.dataset.c === 'flip' || t.dataset.c === 'avance') { bar(); draw(); save(); return; } if (t.dataset.c === 'mix') panel(); if (t.dataset.c === 'fon' || t.dataset.c === 'neg' || t.dataset.c === 'mix') { ask('lines'); save(); } draw(); if (!$.sheet.hidden) pages(); return; }
  if (t.dataset.z) { var n = parseFloat(String(t.value).replace(',', '.')); if (!(n > 0)) return; n = Math.min(120, n); var r = img.h / img.w; A.cm = t.dataset.z === 'w' ? n : n / r; var o = $.sheet.querySelector('[data-z=' + (t.dataset.z === 'w' ? 'h' : 'w') + ']'); o.value = r1(t.dataset.z === 'w' ? n * r : n / r); pages(); }
}
function r1(v) { return Math.round(v * 10) / 10; }

/* ── motor ── */
function worker() {
  if (wk) return wk; wk = new Worker('stencil-worker.js', { type: 'module' });
  wk.onmessage = function (e) {
    var m = e.data;
    if (m.t === 'prog') { fondo = m.txt || (m.down ? 'Bajando el dibujante (solo esta vez)…' : 'Dibujando las líneas…'); fondoV = m.v; prog(fondo, m.v); }
    else if (m.t === 'etapa') marca(m.v);
    else if (m.t === 'photo') { adRun = false; if (!m.user) adj = m.adj; if (!adNet) adNet = Object.assign({}, m.adj); base0 = { luz: m.adj.luz, con: m.adj.con }; photo = cvs(new ImageData(new Uint8ClampedArray(m.img), m.w, m.h)); quick(); tone = null; if (adNext) { adNext = false; ajusta(); } if (view === 'foto' && !m.user) panel(); if (needTones()) ask('tones'); draw(); if (vec) { save(); luego(); } }
    else if (m.t === 'ready') { if (m.basic) toast('No se pudo separar el fondo ni afinar las líneas. Revisa tu internet y vuelve a subir la foto.'); if (!m.solo) { afinando = !!m.more; if (m.more) { if (!ls('inkbot-stencil-trabajando')) marca('foto'); } else marca(null); } if (!afinando) fondo = ''; if (adRun || Date.now() - adQuiet < 380) luego(); else ask('lines'); }
    else if (m.t === 'lines') { if (done('lines')) return; if (m.skip) return; vec = { F: fieldCv(new Uint8Array(m.F)), pts: m.pts, D: m.D, H: m.H, dots: m.dots, sujeto: m.sujeto, caja: m.caja, limpio: m.limpio }; if (!$.work.hidden && !paso) pasosVe(5); if (view === 'foto' && m.caja && m.caja[2] * m.caja[3] < .72 && Date.now() - adQuiet > 600 && !root.querySelector('[data-a=acerca]')) panel(); prog(afinando ? fondo || 'Dibujando las líneas…' : '', fondoV); $.dl.disabled = false; if (view === 'stencil' && sub === 'ajustes' && m.sujeto && !root.querySelector('[data-c=fon]')) panel(); dirty(); save(); }
    else if (m.t === 'tones') { if (done('tones')) return; tone = { lab: new Uint8Array(m.lab), pct: m.pct, n: m.n }; paintTones(); swatches(); draw(); }
    else if (m.t === 'error') { if (q[m.of]) q[m.of].run = false; prog(); toast('Algo falló al procesar la foto. Intenta de nuevo.'); console.error('[Stencil]', m.msg); }
  };
  wk.onerror = function (e) { console.error('[Stencil]', e.message); wk = null; prog(); toast('No se pudo iniciar el generador. Cierra la app y vuelve a abrirla.'); };
  return wk;
}
var q = { lines: { run: false, next: false }, tones: { run: false, next: false } };
function ask(t) { var s = q[t]; if (!img) return; if (s.run) { s.next = true; return; } s.run = true; s.next = false; var S = ajs(), pt = A.est === 'puntos'; worker().postMessage(t === 'lines' ? { t: t, p: { est: pt ? 'puntos' : 'lineas', pun: pt && (S.som === 'punt' || S.mix) ? S.pun : 0, tam: S.tam || 36, con: pt ? S.con : 0, det: S.det, lim: S.lim, gro: S.gro, sil: S.sil, pts: S.pts, cs: S.cs, lz: S.lz, vr: S.vr, glob: S.glob || 0, flu: pt ? 0 : S.flu, pelo: S.pelo || 0, rapido: !!q.lines.fast, fon: A.fon, neg: !!S.neg, loc: strokes.filter(function (x) { return x.s; }).map(function (x) { return { s: x.s, w: x.w, p: x.p }; }), som: S.som === 'punt' ? 'no' : S.som, sep: S.sep, ang: S.ang, zonas: S.zonas || 3, int: S.int == null ? 50 : S.int } } : { t: t, p: { n: A.n, simp: A.simp } }); }
function done(t) { var s = q[t]; s.run = false; if (s.next) { ask(t); } return false; }
var fondo = '', fondoV = .1;
function prog(t, v) { busy = t || ''; $.prog.hidden = !t; if (t) { $.prog.firstChild.textContent = t; $.prog.lastChild.style.setProperty('--v', v); } }
function cvs(d) { var c = document.createElement('canvas'); c.width = d.width; c.height = d.height; c.getContext('2d').putImageData(d, 0, 0); return c; }
var conF = 'filter' in CanvasRenderingContext2D.prototype;
function luzF() { return 'brightness(' + (1 + (adj.luz - base0.luz) / 160) + ') contrast(' + Math.max(.4, 1 + (adj.con - base0.con) / 110) + ')'; }
function quick() { if (view !== 'foto' || (cmpOn() && conF) || (adj.luz === base0.luz && adj.con === base0.con)) { $.cv.style.filter = ''; return; } $.cv.style.filter = luzF(); }
var afinando = false, base0 = { luz: 0, con: 0 };
/* recortar o girar: se hace sobre la imagen original y el stencil se vuelve a dibujar */
var rec = null, recando = false;
async function cambia(box, rot) {
  if (!blob || recando) return; if (!paso && !NUBE.user && !confirm('El stencil se vuelve a dibujar con la foto nueva y se quitan tus retoques. ¿Seguir?')) { panel(); size(); fit(); return; } recando = true; prog('Preparando la foto…', .05);
  try {
    var all = await createImageBitmap(blob, { imageOrientation: 'from-image' }), b = box || [0, 0, 1, 1], sw = all.width * (b[2] - b[0]), sh = all.height * (b[3] - b[1]), k = Math.min(1, 2200 / Math.max(sw, sh)), w = Math.max(48, Math.round(sw * k)), h = Math.max(48, Math.round(sh * k)), c = document.createElement('canvas'); c.width = rot ? h : w; c.height = rot ? w : h;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; if (rot) { g.translate(h, 0); g.rotate(Math.PI / 2); } g.drawImage(all, all.width * b[0], all.height * b[1], sw, sh, 0, 0, w, h); all.close();
    var hecho0 = !paso, id = paso ? sid : ''; if (id) NUBE.otra(id); else if (svT) guarda(); // antes de cambiar, se guarda el que ya tenías
    await load(await toBlob(c, 'image/jpeg', .95), null, null, { sid: id, adj: Object.assign({}, adj), tipo: A.tipo, rec: box ? 1 : A.rec || 0 }); if (hecho0 && NUBE.user) toast('Listo. Quedó como un stencil nuevo; el anterior sigue en Mis stencils.');
  } catch (e) { console.error('[Stencil]', e); prog(); panel(); draw(); toast('No se pudo cambiar la foto. Intenta de nuevo.'); }
  recando = false;
}
async function load(f, prev, caja, mod) {
  var bm, nw = 0, nh = 0; try { // primero solo las medidas: así una foto de 50 MP no se abre completa en memoria
    await new Promise(function (ok) { var im = new Image(), ur = URL.createObjectURL(f); im.onload = function () { nw = im.naturalWidth; nh = im.naturalHeight; URL.revokeObjectURL(ur); ok(); }; im.onerror = function () { URL.revokeObjectURL(ur); ok(); }; im.src = ur; });
    var big = Math.max(nw, nh) > 2200, op = { imageOrientation: 'from-image' }; if (big) { op.resizeWidth = Math.round(nw * 2200 / Math.max(nw, nh)); op.resizeHeight = Math.round(nh * 2200 / Math.max(nw, nh)); op.resizeQuality = 'high'; } if (caja) { var mx0 = Math.max(0, caja[0] - caja[2] * .06), my0 = Math.max(0, caja[1] - caja[3] * .06), mw = Math.min(1 - mx0, caja[2] * 1.12), mh = Math.min(1 - my0, caja[3] * 1.12), all = await createImageBitmap(f, { imageOrientation: 'from-image' }), cc = document.createElement('canvas'), kk = Math.min(1, 2200 / Math.max(all.width * mw, all.height * mh)); cc.width = Math.round(all.width * mw * kk); cc.height = Math.round(all.height * mh * kk); cc.getContext('2d').drawImage(all, all.width * mx0, all.height * my0, all.width * mw, all.height * mh, 0, 0, cc.width, cc.height); all.close(); f = await toBlob(cc, 'image/jpeg', .95); bm = cc; nw = cc.width; nh = cc.height; } else bm = await createImageBitmap(f, op); } catch (e) { var m = 'No pude abrir esa imagen. Prueba con una foto JPG o PNG.'; if (img) toast(m); else homeScreen(m); return; }
  var lg = Math.max(bm.width, bm.height), s = Math.min(1700 / lg, Math.sqrt(1.7e6 / (bm.width * bm.height))), nat = Math.sqrt((nw || bm.width) * (nh || bm.height)), w = Math.max(48, Math.round(bm.width * s)), h = Math.max(48, Math.round(bm.height * s)), c = document.createElement('canvas'), src = bm, sw = bm.width, sh = bm.height;
  while (sw > w * 2) { var t = document.createElement('canvas'); t.width = sw = Math.round(sw / 2); t.height = sh = Math.round(sh / 2); t.getContext('2d').drawImage(src, 0, 0, sw, sh); src = t; } // reduce por pasos: más nítido
  c.width = w; c.height = h; var g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h); if (bm.close) bm.close();
  var keep = A || def(); A = prev ? (prev.A.v === 4 ? Object.assign(def(), prev.A) : def()) : keep; if (!PAL[A.pal]) A.pal = 'color'; if (prev && !prev.A.br) A.base = 'foto'; if (!prev) { A.rec = mod && mod.rec || 0; A.cmp = .5; A.cmy = .84; A.base = 'foto'; if (!mod || paso) A.est = ''; } rec = null; capaV = null; if (!MODOS.some(function (m) { return m[0] === A.modo; })) A.modo = 'juntas'; blob = f; img = { w: w, h: h, u: Math.max(w, h) / 1400 }; photo = orig = c; vec = null; tone = null; iso = -1; strokes = prev ? (prev.strokes || []).map(function (x) { var k = w / (prev.w || w * 1400 / Math.max(w, h)); return { t: x.t, s: x.s, w: x.w * k, p: x.p.map(function (v) { return v * k; }) }; }) : []; redo = []; refs = []; curRef = 0; (prev && prev.refs || []).forEach(function (r) { var im2 = new Image(); im2.onload = function () { refs.push({ id: r.id, u: r.u, cv: refCv(im2) }); }; im2.src = r.u; }); brk = prev && prev.tms || 0; hecho = prev && prev.hecho || []; avCv = null; paso = !prev && ((!caja && !mod) || paso) ? 1 : 0; view = paso ? 'foto' : 'stencil'; sub = 'ajustes'; if (!paso && !A.est) A.est = 'lineas'; adj = { luz: 0, con: 0, def: 0 }; adNet = null; adRun = adNext = false; clearTimeout(adT); clearTimeout(liT); fondo = ''; fondoV = .1; marca(null); q.lines.run = q.lines.next = q.tones.run = q.tones.next = false;
  clearInterval(T0.t); T0.on = 0; T0.ms = prev && prev.tms || 0; sid = prev && prev.sid || mod && mod.sid || Date.now().toString(36) + Math.random().toString(36).slice(2, 7); V.a = 0; mark = null; $.home.hidden = true; $.work.hidden = false; $.dl.hidden = $.pick.hidden = false; $.dl.disabled = true; panel(); size(); fit(); prog('Dibujando las líneas…', .05);
  var px = g.getImageData(0, 0, w, h).data, d = px.slice().buffer; if (mod) A.tipo = mod.tipo; else if (!prev) { for (var i = 0, wh = 0, bl = 0, nn = 0; i < px.length; i += 52, nn++) { var mx = Math.max(px[i], px[i + 1], px[i + 2]), mn = Math.min(px[i], px[i + 1], px[i + 2]); if (mn > 225) wh++; else if (mx < 60) bl++; } A.tipo = wh / nn > .4 && (wh + bl) / nn > .86 ? 'dibujo' : 'foto'; panel(); } afinando = true; worker().postMessage({ t: 'photo', w: w, h: h, nat: nat, tipo: A.tipo, rec: A.rec || 0, rgba: d, adj: prev ? prev.adj : mod ? mod.adj : null }, [d]);
}
function bbox(p) { var b = [1e9, 1e9, -1e9, -1e9]; for (var i = 0; i < p.p.length; i += 2) { b[0] = Math.min(b[0], p.p[i] - p.w / 2); b[1] = Math.min(b[1], p.p[i + 1] - p.w / 2); b[2] = Math.max(b[2], p.p[i] + p.w / 2); b[3] = Math.max(b[3], p.p[i + 1] + p.w / 2); } return b; }
var NV = 0;
/* Seguro contra cierres: se anota cuando empieza lo pesado. Si la página se cae (memoria), al volver se usa un modo más ligero */
function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
function marca(v) { ls('inkbot-stencil-trabajando', v); }
function nivel() { var c = ls('inkbot-stencil-trabajando'), n = +(ls('inkbot-stencil-nivel') || 0), t = +(ls('inkbot-stencil-nivel-t') || 0); if (n && Date.now() - t > 432e5) { n = 0; ls('inkbot-stencil-nivel', null); } if (c) { n = c === 'lineas' ? Math.max(1, n) : 2; ls('inkbot-stencil-nivel', n); ls('inkbot-stencil-nivel-t', Date.now()); ls('inkbot-stencil-trabajando', null); toast('La vez pasada se cerró, quizá por memoria. Por hoy uso un modo más ligero.'); } return n; }
addEventListener('pagehide', function () { marca(null); });
function needTones() { return !!photo && (!tone || tone.n !== A.n || !tone.cv) && (view === 'tonos' || (view === 'sesion' && A.base === 'tonos')); }
function paintTones() { if (!tone) return; var P = ramp(tone.n), d = new ImageData(img.w, img.h), p = new Uint32Array(d.data.buffer), L = P.map(function (c, i) { return iso < 0 || iso === i ? (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0 : 0xffe6ecef; }); if (iso >= 0) { var c = P[iso]; if (c[0] + c[1] + c[2] > 600) L[iso] = 0xff9e60f0; } for (var i = 0; i < p.length; i++) p[i] = L[tone.lab[i]]; tone.cv = cvs(d); capaV = null; }

/* ── dibujo vectorial del stencil ── */
function fieldCv(F) { var d = new ImageData(img.w, img.h), p = new Uint32Array(d.data.buffer); for (var i = 0; i < p.length; i++) { var v = F[i]; p[i] = (255 << 24 | v << 16 | v << 8 | v) >>> 0; } return cvs(d); }
var capa = 'todo'; // solo al descargar: todo, solo líneas (lin) o solo sombras (som)
function colS() { return inkOver || INK[A.inkS >= 0 ? A.inkS : A.ink][0]; }
function bgrDe(c) { var v = parseInt(c.slice(1), 16); return (v & 255) << 16 | (v & 65280) | v >> 16; }
function haySombra() { return !!vec && (vec.pts.length > 0 || vec.D.o.length > 1 || vec.H.o.length > 1 || vec.dots.length > 0); }
function stamp(g, s, ox, oy, th) { // agranda el campo de tinta y lo corta en la orilla: nítido a cualquier tamaño
  var x0 = Math.max(0, Math.floor(ox)), y0 = Math.max(0, Math.floor(oy)), x1 = Math.min(g.canvas.width, Math.ceil(ox + img.w * s)), y1 = Math.min(g.canvas.height, Math.ceil(oy + img.h * s)), W = x1 - x0, H = y1 - y0; if (W < 1 || H < 1) return;
  var c = document.createElement('canvas'); c.width = W; c.height = H; var q = c.getContext('2d', { willReadFrequently: true }); q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(vec.F, ox - x0, oy - y0, img.w * s, img.h * s);
  var d = q.getImageData(0, 0, W, H), p = new Uint32Array(d.data.buffer), L = new Uint32Array(256), bgr = bgrDe(inkOver || INK[A.ink][0]), bgS = bgrDe(colS()), k = Math.max(.53 / th, s * 4.5); for (var i = 0; i < 256; i++) L[i] = (Math.round(Math.max(0, Math.min(1, .5 + (i / 255 - th) * k)) * 255) << 24 | bgr) >>> 0;
  if (capa === 'som') p.fill(0); else for (i = 0; i < p.length; i++) p[i] = L[p[i] & 255];
  var P = capa === 'lin' ? [] : vec.pts, A8 = d.data; for (i = 0; i < P.length; i += 3) { // puntos pintados pixel por pixel: rápido aunque sean 150 mil
    var cx = P[i] * s + ox - x0, cy = P[i + 1] * s + oy - y0, rr = P[i + 2] * s, al = 1; if (rr < .5) { al = rr * rr * 4; rr = .5; } var a0 = Math.max(0, Math.floor(cx - rr - .5)), a1 = Math.min(W - 1, Math.ceil(cx + rr + .5)), b0 = Math.max(0, Math.floor(cy - rr - .5)), b1 = Math.min(H - 1, Math.ceil(cy + rr + .5));
    for (var yy = b0; yy <= b1; yy++) for (var xx = a0; xx <= a1; xx++) { var ex = xx + .5 - cx, ey = yy + .5 - cy, t = rr + .5 - Math.sqrt(ex * ex + ey * ey); if (t <= 0) continue; t = (t > 1 ? 1 : t) * al; var j = yy * W + xx, o = A8[j * 4 + 3] / 255; p[j] = (Math.round((o + t - o * t) * 255) << 24 | (t > o ? bgS : bgr)) >>> 0; } }
  q.putImageData(d, 0, 0); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, x0, y0); g.restore();
}
function poly(g, P, i) { var d = P.d, a = P.o[i], b = P.o[i + 1], n = (b - a) / 2; if (n < 2) return; g.moveTo(d[a], d[a + 1]); if (n === 2) { g.lineTo(d[a + 2], d[a + 3]); return; } for (var k = a + 2; k < b - 2; k += 2) g.quadraticCurveTo(d[k], d[k + 1], (d[k] + d[k + 2]) / 2, (d[k + 1] + d[k + 3]) / 2); g.lineTo(d[b - 2], d[b - 1]); }
function drawInk(g, s, ox, oy, o) { // dibuja SOLO tinta sobre lo que haya en g
  o = o || {}; var W = img.w * s, H = img.h * s, col = inkOver || INK[A.ink][0], lay = g, c = null;
  if (strokes.some(function (x) { return x.t === 'e'; })) { c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height; lay = c.getContext('2d'); }
  lay.save(); lay.setTransform(s, 0, 0, s, ox, oy); lay.lineCap = lay.lineJoin = 'round'; lay.strokeStyle = lay.fillStyle = col;
  lay.beginPath(); lay.rect(0, 0, img.w, img.h); lay.clip();
  if (vec) {
    stamp(lay, s, ox, oy, o.bold ? .24 : .5); var i, f = (.9 + ajs().gro / 100 * 2.2) * img.u * (o.bold || 1); if (capa !== 'lin') { lay.save(); lay.strokeStyle = lay.fillStyle = colS(); f = (.9 + ajs().gs / 100 * 2.2) * img.u * (o.bold || 1);
    if (vec.D.o.length > 1) { lay.lineWidth = f; if (ajs().som === 'linea') lay.setLineDash([f * 2.2 + 2 * img.u, f * 1.6 + 5 * img.u]); for (i = 0; i < vec.D.o.length - 1; i++) { lay.beginPath(); poly(lay, vec.D, i); lay.stroke(); } lay.setLineDash([]); }
    if (vec.H.o.length > 1) { lay.lineWidth = f * .8; lay.beginPath(); for (i = 0; i < vec.H.o.length - 1; i++) poly(lay, vec.H, i); lay.stroke(); }
    if (vec.dots.length) { lay.beginPath(); var r = Math.max(.9, f * .8); for (i = 0; i < vec.dots.length; i += 2) { lay.moveTo(vec.dots[i] + r, vec.dots[i + 1]); lay.arc(vec.dots[i], vec.dots[i + 1], r, 0, 6.3); } lay.fill(); }
    lay.restore(); }
  }
  strokes.forEach(function (x) { if (x.s || (capa === 'som' && x.t !== 'e')) return; lay.globalCompositeOperation = x.t === 'e' ? 'destination-out' : 'source-over'; lay.lineWidth = x.w; trail(lay, x.p); });
  lay.restore(); if (c) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore(); }
}

function trail(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); if (p.length < 4) g.lineTo(p[0] + .01, p[1]); for (var k = 2; k < p.length - 2; k += 2) g.quadraticCurveTo(p[k], p[k + 1], (p[k] + p[k + 2]) / 2, (p[k + 1] + p[k + 3]) / 2); if (p.length > 3) g.lineTo(p[p.length - 2], p[p.length - 1]); g.stroke(); }
function ring(g) { if (!cur) return; g.strokeStyle = '#9B5CF6'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(cur[0], cur[1], Math.max(3 * dpr, penW() * V.k / 2), 0, 7); g.stroke(); }

/* ── visor: dos capas (copia rápida al mover, trazo nítido al soltar) ── */
var cache = null, rq = 0, live = 0, dpr = 1;
function dirty() { cache = capaV = null; draw(); }
function size() { var r = $.stage.getBoundingClientRect(); dpr = Math.min(3, devicePixelRatio || 1); $.cv.width = Math.round(r.width * dpr); $.cv.height = Math.round(r.height * dpr); }
function panes() { var W = $.cv.width, H = $.cv.height, g = 4 * dpr; if (view !== 'sesion' || A.modo !== 'juntas') return [[0, 0, W, H]]; return W / H > 1.15 * Math.max(.5, img.w / img.h) ? [[0, 0, (W - g) / 2, H], [(W + g) / 2, 0, (W - g) / 2, H]] : [[0, 0, W, (H - g) / 2], [0, (H + g) / 2, W, (H - g) / 2]]; }
function fitK() { var p = panes()[0], q = Math.abs(Math.sin(V.a)) > .7; return Math.min(p[2] / (q ? img.h : img.w), p[3] / (q ? img.w : img.h)) * .96; }
function fit() { capaV = null; var p = panes()[0], c = Math.cos(V.a), n = Math.sin(V.a); V.k = fitK(); V.x = p[2] / 2 - (img.w * c - img.h * n) / 2 * V.k; V.y = p[3] / 2 - (img.w * n + img.h * c) / 2 * V.k; draw(); }
function turn(a, cx, cy) { var p = panes()[0]; if (cx == null) { cx = p[2] / 2; cy = p[3] / 2; } var c = Math.cos(a), n = Math.sin(a), x = V.x - cx, y = V.y - cy; V.x = cx + x * c - y * n; V.y = cy + x * n + y * c; V.a += a; draw(); }
function draw() { if (!rq) rq = requestAnimationFrame(paint); }
/* línea para comparar: siempre a la vista en Foto, Stencil y Tonos. Se queda donde la dejes; a la derecha, la foto real */
var capaV = null; // copia nítida de lo de la izquierda mientras se arrastra: así la línea va fluida
function cmpOn() { return !!vec && !paso && !rec && view !== 'sesion' && !(view === 'stencil' && borrador()); }
function borrador() { return A.est === 'lineas' && !vec.limpio && afinando; }
function lim(v, a, b) { return Math.max(a, Math.min(b, v)); }
function cmpX() { var W = $.cv.width, a = Math.max(0, V.x), b = Math.min(W, V.x + img.w * V.k); return b < a ? a : lim(A.cmp * W, a, b); }
function cmpY() { var H = $.cv.height, a = Math.max(0, V.y) + 26 * dpr, b = Math.min(H, V.y + img.h * V.k) - 26 * dpr; return b < a ? (a + b) / 2 : a + (b - a) * A.cmy; }
function cmpPon(x, y) { var H = $.cv.height, a = Math.max(0, V.y) + 26 * dpr, b = Math.min(H, V.y + img.h * V.k) - 26 * dpr; A.cmp = lim(x / $.cv.width, 0, 1); if (y != null && b > a) A.cmy = lim((y - a) / (b - a), 0, 1); }
function cmpPinta(g) {
  var X = cmpX(), y = cmpY(), W = $.cv.width, r = 19 * dpr, kx = lim(X, r + 3 * dpr, W - r - 3 * dpr), y0 = Math.max(0, V.y), y1 = Math.min($.cv.height, V.y + img.h * V.k);
  g.save(); g.fillStyle = '#9B5CF6'; g.fillRect(X - 1.5 * dpr, y0, 3 * dpr, y1 - y0); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 8 * dpr; g.beginPath(); g.arc(kx, y, r, 0, 7); g.fill(); g.shadowBlur = 0;
  g.strokeStyle = '#fff'; g.lineWidth = 2.6 * dpr; g.lineCap = g.lineJoin = 'round'; g.beginPath(); [-1, 1].forEach(function (d) { g.moveTo(kx + d * 5 * dpr, y - 5 * dpr); g.lineTo(kx + d * 10 * dpr, y); g.lineTo(kx + d * 5 * dpr, y + 5 * dpr); }); g.stroke(); g.restore();
}
/* recorte: marco con cuatro esquinas */
function recPinta(g) {
  var x = V.x + rec[0] * img.w * V.k, y = V.y + rec[1] * img.h * V.k, w = (rec[2] - rec[0]) * img.w * V.k, h = (rec[3] - rec[1]) * img.h * V.k, L = 24 * dpr; g.save(); g.fillStyle = 'rgba(0,0,0,.62)'; g.beginPath(); g.rect(V.x, V.y, img.w * V.k, img.h * V.k); g.rect(x, y, w, h); g.fill('evenodd');
  g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = dpr; g.beginPath(); for (var i = 1; i < 3; i++) { g.moveTo(x + w * i / 3, y); g.lineTo(x + w * i / 3, y + h); g.moveTo(x, y + h * i / 3); g.lineTo(x + w, y + h * i / 3); } g.rect(x, y, w, h); g.stroke();
  g.strokeStyle = '#9B5CF6'; g.lineWidth = 5 * dpr; g.lineCap = g.lineJoin = 'round'; g.beginPath(); [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(function (c) { g.moveTo(c[0] + c[2] * L, c[1]); g.lineTo(c[0], c[1]); g.lineTo(c[0], c[1] + c[3] * L); }); g.stroke(); g.restore();
}
function paint() {
  rq = 0; if (!img || $.work.hidden) return; var g = $.cv.getContext('2d'), k = V.k, w = img.w * k, h = img.h * k;
  if (pen && snap) { // mientras retocas: se pinta solo el trazo nuevo sobre una copia (fluido en el celular)
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(snap, 0, 0); g.save(); g.beginPath(); g.rect(V.x, V.y, w, h); g.clip(); g.setTransform(k, 0, 0, k, V.x, V.y); g.lineCap = g.lineJoin = 'round'; if (pen.s) g.globalAlpha = .38; g.strokeStyle = pen.s ? (pen.s > 0 ? '#F0609E' : '#3A8DDE') : pen.t === 'e' ? '#fff' : INK[A.ink][0]; g.lineWidth = pen.w; trail(g, pen.p); g.restore(); ring(g); return;
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, $.cv.width, $.cv.height); g.imageSmoothingQuality = 'high';
  var pic = function (c, a) { g.globalAlpha = a; g.drawImage(c, V.x, V.y, w, h); g.globalAlpha = 1; }, ink = function () {
    if (moving) { g.drawImage(inkCache(), V.x, V.y, w, h); }
    else drawInk(g, k, V.x, V.y);
  };
  if (view === 'sesion') { session(g); return; }
  g.fillStyle = '#fff'; g.fillRect(V.x, V.y, w, h); var T = tone && tone.cv;
  var foto = function (c) { if (view === 'foto' && conF && cmpOn() && (adj.luz !== base0.luz || adj.con !== base0.con)) g.filter = luzF(); pic(c, 1); if (conF) g.filter = 'none'; };
  if (cmpOn()) { // izquierda: lo que estás marcando · derecha: la foto real
    var X = cmpX(), calca = view === 'stencil' && sub === 'retocar', izq = function () { if (view === 'tonos') { pic(T || photo, 1); if (A.tl) ink(); } else ink(); };
    var der = function () { g.save(); g.beginPath(); g.rect(X, V.y, V.x + w - X, h); g.clip(); g.fillStyle = '#fff'; g.fillRect(X, V.y, V.x + w - X, h); if (view === 'foto') foto(photo); else pic(orig || photo, 1); g.restore(); };
    if (calca) { der(); ink(); } // al retocar, tus trazos también se ven sobre la foto: puedes calcar
    else { if (capaV) g.drawImage(capaV, 0, 0); else { izq(); if (cmpMv) { capaV = document.createElement('canvas'); capaV.width = $.cv.width; capaV.height = $.cv.height; capaV.getContext('2d').drawImage($.cv, 0, 0); } } der(); }
    cmpPinta(g);
  } else if (view === 'foto') { pic(photo, 1); if (rec) recPinta(g); }
  else if (view === 'tonos') { pic(T || photo, 1); if (A.tl && vec) ink(); }
  else if (vec && !borrador()) ink(); else pic(photo, .35);
  $.fit.hidden = V.k < fitK() * 1.06;
}
var inkOver = null, cacheCol = '';
function inkCache(col) { col = col || ''; if (!cache || cacheCol !== col) { var s = Math.min(2600, Math.max(img.w, img.h) * 1.8) / Math.max(img.w, img.h); cache = document.createElement('canvas'); cache.width = img.w * s; cache.height = img.h * s; inkOver = col || null; drawInk(cache.getContext('2d'), s, 0, 0); inkOver = null; cacheCol = col; } return cache; }
function cross(g, m) { var x = mark[0], y = mark[1]; for (var q = 0; q < 2; q++) { g.lineWidth = (q ? 2.5 : 5) * m; g.strokeStyle = q ? '#E0283E' : '#fff'; g.beginPath(); g.arc(x, y, 13 * m, 0, 7); [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { g.moveTo(x + d[0] * 22 * m, y + d[1] * 22 * m); g.lineTo(x + d[0] * 7 * m, y + d[1] * 7 * m); }); g.stroke(); } }
/* ── varias referencias ── */
var refs = [], curRef = 0, brk = 0, thC = new WeakMap();
function thumb(c) { if (!c) return ''; var t = thC.get(c); if (t) return t; var k = document.createElement('canvas'), s = 90 / Math.max(c.width, c.height); k.width = c.width * s; k.height = c.height * s; k.getContext('2d').drawImage(c, 0, 0, k.width, k.height); t = k.toDataURL('image/jpeg', .7); thC.set(c, t); return t; }
function refCv(bm) { var c = document.createElement('canvas'); c.width = img.w; c.height = img.h; var g = c.getContext('2d'), s = Math.min(img.w / bm.width, img.h / bm.height), w = bm.width * s, h = bm.height * s; g.fillStyle = '#fff'; g.fillRect(0, 0, img.w, img.h); g.imageSmoothingQuality = 'high'; g.drawImage(bm, (img.w - w) / 2, (img.h - h) / 2, w, h); return c; }
async function addRefs(F) { for (var i = 0; i < F.length && refs.length < 6; i++) { try { var bm = await createImageBitmap(F[i], { imageOrientation: 'from-image' }); refs.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), cv: refCv(bm) }); if (bm.close) bm.close(); } catch (e) { toast('No se pudo abrir una de las fotos.'); } } if (refs.length) curRef = refs.length; gcache.k = ''; bar(); draw(); save(); }
/* ── cuentagotas de tono ── */
function gotaAt(m) {
  if (!tone || !tone.lab) { ask('tones'); toast('Calculando los tonos… toca otra vez en un momento.'); return; }
  var x = Math.max(0, Math.min(img.w - 1, Math.round(m[0]))), y = Math.max(0, Math.min(img.h - 1, Math.round(m[1]))), t = tone.lab[y * img.w + x], n = tone.n, nom = t === 0 ? 'el más oscuro' : t === n - 1 ? 'el más claro' : t < n / 2 ? 'oscuro' : 'claro';
  iso = iso === t ? -1 : t; if (iso >= 0) { A.base = 'tonos'; curRef = 0; } paintTones(); bar(); draw(); if (iso >= 0) { toast('Tono ' + (t + 1) + ' de ' + n + ' · ' + nom + ' · ' + Math.round(tone.pct[t] * 100) + '% del diseño'); if (VOZ.cont) di('Tono ' + (t + 1) + ', ' + nom); }
}
/* ── descanso ── */
function pita() { try { var C = new (window.AudioContext || window.webkitAudioContext)(), o = C.createOscillator(), g = C.createGain(); o.frequency.value = 880; o.connect(g); g.connect(C.destination); g.gain.setValueAtTime(.0001, C.currentTime); g.gain.exponentialRampToValueAtTime(.3, C.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, C.currentTime + .5); o.start(); o.stop(C.currentTime + .55); setTimeout(function () { C.close(); }, 800); } catch (e) {} }
function descanso() { var d = document.createElement('div'); d.className = 'st-brk'; d.innerHTML = '<b>Hora de un descanso</b><span>' + (A.desc ? 'Llevas ' + A.desc + ' minutos. ' : '') + 'Estírate y dale agua a tu cliente.</span><button class="pri" data-a="descok">Listo, seguimos</button>'; $.stage.appendChild(d); pita(); try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) {} if (VOZ.cont) di('Hora de un descanso. Estírate y dale agua a tu cliente.'); }
/* ── manos libres (voz) ── */
var VOZ = { cont: false, rec: null, hablando: false };
function vozOk() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
function di(t) { try { if (!window.speechSynthesis) return; speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(t); u.lang = 'es-MX'; u.rate = 1.05; VOZ.hablando = true; u.onend = u.onerror = function () { VOZ.hablando = false; }; if (VOZ.rec) { try { VOZ.rec.abort(); } catch (e) {} } speechSynthesis.speak(u); } catch (e) {} }
function escucha() {
  if (!vozOk()) { toast('Este navegador no reconoce la voz. Prueba con Chrome.'); return; } if (VOZ.rec) return;
  var R = new (window.SpeechRecognition || window.webkitSpeechRecognition)(); R.lang = 'es-MX'; R.interimResults = false; R.maxAlternatives = 4; R.continuous = false;
  R.onresult = function (e) { var r = e.results[e.results.length - 1], al = []; for (var i = 0; i < r.length; i++) al.push(r[i].transcript); orden(al); };
  R.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { VOZ.cont = false; toast('Dale permiso al micrófono para usar la voz.'); } else if (e.error === 'network') { VOZ.cont = false; toast('La voz necesita internet.'); } };
  R.onend = function () { VOZ.rec = null; bar(); if (VOZ.cont && full) setTimeout(function () { if (VOZ.cont && full && !VOZ.rec) { if (VOZ.hablando) setTimeout(escucha, 900); else escucha(); } }, 300); };
  VOZ.rec = R; try { R.start(); } catch (e) { VOZ.rec = null; } bar();
}
var NUM = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8 };
function zoomC(f) { var p = panes()[0], cx = p[2] / 2, cy = p[3] / 2; V.x = cx - (cx - V.x) * f; V.y = cy - (cy - V.y) * f; V.k *= f; draw(); }
function panC(dx, dy) { var p = panes()[0]; V.x += dx * p[2] * .25; V.y += dy * p[3] * .25; draw(); }
var ORD = [ // [palabras, acción, respuesta]
  [/\b(ayuda|que (te )?digo|comandos|ordenes)\b/, function () { ayudaVoz(); }],
  [/solo (el )?stencil|nada mas (el )?stencil/, function () { ACT.modo('sten'); }, 'Solo stencil'],
  [/solo (la )?(foto|referencia|imagen)/, function () { ACT.modo('ref'); }, 'Solo foto'],
  [/las dos|ambas|dividid|pantalla partida/, function () { ACT.modo('juntas'); }, 'Las dos'],
  [/encima|sobrepuest|superpuest/, function () { ACT.modo('encima'); }, 'Encima'],
  [/mitad/, function () { ACT.modo('partida'); }, 'Mitad'],
  [/siguiente (referencia|foto)|otra (referencia|foto)|cambia (de )?(referencia|foto)/, function () { ACT.ref((curRef + 1) % (refs.length + 1)); }, 'Referencia'],
  [/(referencia|foto) (numero )?(\d|un|uno|una|dos|tres|cuatro|cinco|seis|siete)\b/, function (m) { var n = NUM[m[3]] || +m[3]; if (n >= 1 && n <= refs.length + 1) ACT.ref(n - 1); }, 'Referencia'],
  [/(referencia|foto) principal/, function () { ACT.ref(0); }, 'Principal'],
  [/\bgrises\b|blanco y negro/, function () { ACT.base('grises'); }, 'Grises'],
  [/\bnegros\b|sombras fuertes/, function () { ACT.base('negros'); }, 'Negros'],
  [/mas tonos/, function () { A.n = Math.min(8, A.n + 1); iso = -1; ask('tones'); bar(); }, 'Más tonos'],
  [/menos tonos/, function () { A.n = Math.max(2, A.n - 1); iso = -1; ask('tones'); bar(); }, 'Menos tonos'],
  [/(cambia|otros) (los )?colores|otra paleta/, function () { if (A.base !== 'tonos') ACT.base('tonos'); ACT.pal2(); }, 'Colores'],
  [/\btonos\b/, function () { ACT.base('tonos'); }, 'Tonos'],
  [/(la )?foto( normal| original| real)?$|^ver foto|ver la foto/, function () { ACT.base('foto'); }, 'Foto'],
  [/linea (en )?(negr|roj|morad|azul|verde|amarill)/, function (m) { var k = { negr: 0, roj: 1, morad: 2, azul: 3, verde: 4, amarill: 5 }[m[2]]; if (A.modo !== 'encima') ACT.modo('encima'); ACT.sink(k); }, 'Color de línea'],
  [/mas claro|aclara|menos imagen/, function () { if (A.base === 'negros') A.umb = Math.max(5, A.umb - 10); else A.opa = Math.max(0, A.opa - 15); gcache.k = ''; bar(); draw(); }, 'Más claro'],
  [/mas oscuro|oscurece|mas imagen/, function () { if (A.base === 'negros') A.umb = Math.min(95, A.umb + 10); else A.opa = Math.min(100, A.opa + 15); gcache.k = ''; bar(); draw(); }, 'Más oscuro'],
  [/acerca|zoom|mas grande|agranda/, function () { zoomC(1.4); }, 'Acercando'],
  [/aleja|mas chico|mas pequeno|achica/, function () { zoomC(1 / 1.4); }, 'Alejando'],
  [/completo|centra|todo el diseno|reinicia/, function () { fit(); }, 'Completo'],
  [/\barriba\b/, function () { panC(0, 1); }], [/\babajo\b/, function () { panC(0, -1); }], [/izquierda/, function () { panC(1, 0); }], [/derecha/, function () { panC(-1, 0); }],
  [/gira|voltea|rota/, function () { ACT.rot(); }, 'Girando'],
  [/espejo|reflej/, function () { ACT.flip(); }, 'Espejo'],
  [/(quita|apaga|sin) (la )?cuadricula/, function () { A.grid = 0; bar(); draw(); }, 'Sin cuadrícula'],
  [/cuadricula|cuadros/, function () { ACT.grid(); }, 'Cuadrícula'],
  [/desbloque/, function () { if (lock) ACT.lock(); }, 'Desbloqueada'],
  [/bloque/, function () { if (!lock) ACT.lock(); }, 'Bloqueada'],
  [/pausa|para el tiempo|deten/, function () { if (T0.on) ACT.time(); }, 'Tiempo en pausa'],
  [/\bsigue\b|reanuda|continua|arranca/, function () { if (!T0.on) ACT.time(); }, 'Tiempo corriendo'],
  [/cuanto (tiempo )?llevo|que hora|cuanto va|^tiempo$/, function () { var t = Math.round(tms() / 6e4); di('Llevas ' + (t >= 60 ? Math.floor(t / 60) + ' horas y ' + t % 60 + ' minutos' : t + ' minutos')); }],
  [/descanso (cada |en )?(\d+)/, function (m) { A.desc = +m[2]; brk = tms(); bar(); }, 'Descanso programado'],
  [/(quita|sin|apaga) (el )?descanso/, function () { A.desc = 0; bar(); }, 'Sin descanso'],
  [/cuentagotas|que tono/, function () { if (!A.gota) ACT.gota(); }, 'Toca un punto'],
  [/marca(r)? (el )?avance|avance/, function () { ACT.avance(); }, 'Avance'],
  [/deja de escuchar|ya no escuches|apaga (la )?voz|silencio/, function () { VOZ.cont = false; }, 'Dejo de escuchar'],
  [/sal(ir|te)( de la sesion)?$|termina(r)? (la )?sesion/, function () { ACT.salir(); }, 'Sesión terminada']
];
function orden(al) {
  for (var a = 0; a < al.length; a++) { var t = al[a].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\s*(oye |ok |inkbot,? |ink bot,? )/, '').trim();
    for (var i = 0; i < ORD.length; i++) { var m = t.match(ORD[i][0]); if (m) { ORD[i][1](m); toast('«' + al[a].trim() + '»' + (ORD[i][2] ? ': ' + ORD[i][2] : '')); return; } } }
  toast('«' + (al[0] || '').trim() + '»: no entendí. Di «ayuda».');
}
function ayudaVoz() { toast('Di por ejemplo: solo stencil · las dos · encima · siguiente referencia · grises · tonos · negros · más tonos · acerca · aleja · completo · gira · espejo · cuadrícula · bloquear · pausa · cuánto llevo · descanso cada 45 · línea roja'); di('Puedes decir: solo stencil, las dos, encima, siguiente referencia, grises, tonos, negros, acerca, aleja, gira, espejo, cuadrícula, bloquear, pausa, o cuánto llevo.'); }
function baseCv() { // la referencia en la vista elegida
  var src = curRef && refs[curRef - 1] ? refs[curRef - 1].cv : orig || photo, bs = A.base === 'tonos' && curRef ? 'grises' : A.base;
  if (bs === 'tonos') return tone && tone.cv || photo; if (bs !== 'grises' && bs !== 'negros') return src; // Foto = la imagen tal cual, sin ajustes
  var k = bs + (bs === 'negros' ? A.umb : '') + ':' + curRef; if (gcache.k === k && gcache.p === photo) return gcache.c;
  var c = document.createElement('canvas'); c.width = img.w; c.height = img.h; var q = c.getContext('2d'); q.drawImage(src, 0, 0); var d = q.getImageData(0, 0, img.w, img.h), p = d.data, th = A.umb * 2.55;
  for (var i = 0; i < p.length; i += 4) { var y = .299 * p[i] + .587 * p[i + 1] + .114 * p[i + 2]; if (bs === 'negros') y = y < th ? 18 : 222 + y * 33 / 255; p[i] = p[i + 1] = p[i + 2] = y; }
  q.putImageData(d, 0, 0); gcache = { k: k, c: c, p: photo }; return c;
}
function avance() { // lo ya tatuado, en verde
  if (avCv) return avCv; var s = Math.min(1, 1400 / Math.max(img.w, img.h)); avCv = document.createElement('canvas'); avCv.width = Math.round(img.w * s); avCv.height = Math.round(img.h * s); var q = avCv.getContext('2d'); q.scale(s, s); q.lineCap = q.lineJoin = 'round'; q.strokeStyle = '#12A86B'; hecho.forEach(function (x) { q.lineWidth = x.w; trail(q, x.p); }); return avCv;
}
function session(g) { // referencia y stencil con el mismo zoom, giro y posición
  var base = baseCv(), P = panes(), c = vec && inkCache(A.modo === 'encima' ? SINK[A.sink || 0][0] : ''), two = P.length > 1;
  P.forEach(function (p, i) {
    g.save(); g.beginPath(); g.rect(p[0], p[1], p[2], p[3]); g.clip(); g.translate(p[0] + V.x, p[1] + V.y); g.rotate(V.a); g.scale(V.k, V.k); if (A.flip) { g.translate(img.w, 0); g.scale(-1, 1); } g.fillStyle = '#fff'; g.fillRect(0, 0, img.w, img.h);
    var im = function (a) { g.globalAlpha = a; g.drawImage(base, 0, 0, img.w, img.h); g.globalAlpha = 1; }, ln = function () { if (c) g.drawImage(c, 0, 0, img.w, img.h); };
    if (two) { if (i) ln(); else im(1); } else if (A.modo === 'encima') { im(A.opa / 100); ln(); } else if (A.modo === 'ref') im(1); else if (A.modo === 'sten') ln();
    else { ln(); var X = img.w * A.split / 100, u = dpr / V.k; g.save(); g.beginPath(); g.rect(X, 0, img.w, img.h); g.clip(); im(1); g.restore(); g.fillStyle = '#9B5CF6'; g.fillRect(X - 1.5 * u, 0, 3 * u, img.h); g.beginPath(); g.arc(X, img.h / 2, 17 * u, 0, 7); g.fill(); }
    if (hecho.length) { g.globalAlpha = .42; g.drawImage(avance(), 0, 0, img.w, img.h); g.globalAlpha = 1; }
    if (A.grid) { var cw = img.w / A.grid, lw = 1.6 * dpr / V.k; g.strokeStyle = 'rgba(155,92,246,.8)'; g.lineWidth = lw; g.beginPath(); for (var x = cw; x < img.w - 1; x += cw) { g.moveTo(x, 0); g.lineTo(x, img.h); } for (var y = cw; y < img.h - 1; y += cw) { g.moveTo(0, y); g.lineTo(img.w, y); } g.stroke(); }
    if (mark) cross(g, dpr / V.k); g.restore();
  });
  if (two) { g.fillStyle = '#9B5CF6'; if (P[1][0]) g.fillRect(P[0][2], 0, P[1][0] - P[0][2], $.cv.height); else g.fillRect(0, P[0][3], $.cv.width, P[1][1] - P[0][3]); }
  $.fit.hidden = V.k < fitK() * 1.06 || lock;
}
var cmpMv = false, moving = false, cur = null, mvT = 0, snap = null, pen = null;
function penW() { return (A.tool === 'borrar' ? 6 + A.pin * 1.9 : A.tool === 'dibujar' ? 1 + A.pin * .16 : 30 + A.pin * 3.4) * img.u; }
function still() { clearTimeout(mvT); mvT = setTimeout(function () { moving = false; draw(); }, 140); }
function pointers() {
  var pts = new Map(), g0 = null, act = null, cv = $.cv, pn = 0;
  function raw(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; }
  function at(e) { var v = raw(e), P = panes(), q = P[pn] || P[0]; return [v[0] - q[0], v[1] - q[1]]; }
  function which(e) { var v = raw(e), P = panes(); return P[1] && v[0] >= P[1][0] && v[1] >= P[1][1] ? 1 : 0; }
  function im(p) { var x = (p[0] - V.x) / V.k, y = (p[1] - V.y) / V.k, c = Math.cos(V.a), n = Math.sin(V.a), X = x * c + y * n; return [view === 'sesion' && A.flip ? img.w - X : X, y * c - x * n]; }
  function enCmp(p, ret) { // ¿tocó la línea? Al retocar solo cuenta la manija, para poder dibujar junto a ella
    if (!cmpOn()) return false; var X = cmpX(), r = 22 * dpr, kx = lim(X, r, cv.width - r), y0 = V.y, y1 = V.y + img.h * V.k; return Math.hypot(p[0] - kx, p[1] - cmpY()) < 30 * dpr || (!ret && Math.abs(p[0] - X) < 20 * dpr && p[1] > y0 && p[1] < y1); }
  function esquina(p) { var b = null, m = 44 * dpr; [[0, 1], [2, 1], [0, 3], [2, 3]].forEach(function (c) { var d = Math.hypot(p[0] - V.x - rec[c[0]] * img.w * V.k, p[1] - V.y - rec[c[1]] * img.h * V.k); if (d < m) { m = d; b = c; } }); return b; }
  function zoom(k, cx, cy) { var m = fitK(); k = Math.min(m * 14, Math.max(m * .6, k)); V.x = cx - (cx - V.x) * k / V.k; V.y = cy - (cy - V.y) * k / V.k; V.k = k; }
  function bound() { var p = panes()[0], m = 60 * dpr, c = Math.cos(V.a) * V.k, n = Math.sin(V.a) * V.k, X = [0, img.w * c, -img.h * n, img.w * c - img.h * n], Y = [0, img.w * n, img.h * c, img.w * n + img.h * c]; V.x = Math.min(p[2] - m - Math.min.apply(0, X), Math.max(m - Math.max.apply(0, X), V.x)); V.y = Math.min(p[3] - m - Math.min.apply(0, Y), Math.max(m - Math.max.apply(0, Y), V.y)); }
  cv.addEventListener('pointerdown', function (e) {
    if (!img || lock) return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} if (!pts.size) pn = which(e); var p = at(e); pts.set(e.pointerId, p);
    if (pts.size === 2) { if (act && act.av && act.av.p.length < 24) { hecho.pop(); avCv = null; } if (act && act.s && act.s.p.length < 24) { strokes.pop(); cache = null; } pen = snap = null; act = null; cur = null; g0 = null; cmpMv = false; capaV = null; return; } if (pts.size > 2) return;
    var ret = view === 'stencil' && sub === 'retocar' && vec && !todo(), z = enCmp(p, ret), ce = rec && esquina(p);
    if (z) { cmpMv = true; capaV = null; act = { cmp: p[0] - cmpX() }; moving = false; draw(); }
    else if (rec) act = { rec: ce, p: p, r0: rec.slice() };
    else if (ret && e.button !== 1) { var q0 = im(p), s = { t: { borrar: 'e', dibujar: 'd', mas: 'm', menos: 'l' }[A.tool], s: { mas: 1, menos: -1 }[A.tool] || 0, w: penW(), p: [r1(q0[0]), r1(q0[1])] }; if (rq || moving) { moving = false; paint(); } snap = document.createElement('canvas'); snap.width = cv.width; snap.height = cv.height; snap.getContext('2d').drawImage(cv, 0, 0); strokes.push(s); pen = s; act = { s: s }; cur = p; draw(); }
    else if (view === 'sesion' && A.avance) { var q2 = im(p), av = { w: 30 * dpr / V.k, p: [r1(q2[0]), r1(q2[1])] }; hecho.push(av); avCv = null; act = { av: av }; draw(); }
    else if (view === 'sesion' && A.modo === 'partida' && Math.abs(im(p)[0] - img.w * A.split / 100) < 34 * dpr / V.k) act = { split: 1 };
    else act = { pan: 1, p: p, p0: p };
  });
  cv.addEventListener('pointermove', function (e) {
    if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse' && img) cv.style.cursor = enCmp(at(e), view === 'stencil' && sub === 'retocar') ? 'ew-resize' : ''; return; } var p = at(e); pts.set(e.pointerId, p);
    if (pts.size === 2) { var a = Array.from(pts.values()), d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), c = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2], th = Math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0]); moving = true; if (g0) { V.x += c[0] - g0.c[0]; V.y += c[1] - g0.c[1]; zoom(V.k * d / (g0.d || 1), c[0], c[1]); if (view === 'sesion') { var dt = Math.atan2(Math.sin(th - g0.th), Math.cos(th - g0.th)); g0.acc += dt; if (g0.free || Math.abs(g0.acc) > .16) { g0.free = true; turn(dt, c[0], c[1]); } } } g0 = { d: d, c: c, th: th, acc: g0 ? g0.acc : 0, free: g0 && g0.free }; bound(); draw(); still(); return; }
    if (!act) return;
    if (act.s) { var ev = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (ev.length ? ev : [e]).forEach(function (v) { var q1 = im(at(v)), l = act.s.p, n = l.length; if (Math.hypot(q1[0] - l[n - 2], q1[1] - l[n - 1]) > 1.2) l.push(r1(q1[0]), r1(q1[1])); }); cur = p; draw(); }
    else if (act.av) { var q3 = im(p), l2 = act.av.p; if (Math.hypot(q3[0] - l2[l2.length - 2], q3[1] - l2[l2.length - 1]) > 2) { l2.push(r1(q3[0]), r1(q3[1])); avCv = null; draw(); } }
    else if (act.cmp != null) { cmpPon(p[0] - act.cmp, p[1]); draw(); }
    else if (act.rec !== undefined) { var dx = (p[0] - act.p[0]) / (img.w * V.k), dy = (p[1] - act.p[1]) / (img.h * V.k), R = act.r0.slice(); if (act.rec) { var cx = act.rec[0], cy = act.rec[1]; R[cx] = cx ? lim(R[2] + dx, R[0] + .1, 1) : lim(R[0] + dx, 0, R[2] - .1); R[cy] = cy === 3 ? lim(R[3] + dy, R[1] + .1, 1) : lim(R[1] + dy, 0, R[3] - .1); } else { dx = lim(dx, -R[0], 1 - R[2]); dy = lim(dy, -R[1], 1 - R[3]); R[0] += dx; R[2] += dx; R[1] += dy; R[3] += dy; } rec = R; draw(); }
    else if (act.split) { A.split = Math.max(0, Math.min(100, im(p)[0] / img.w * 100)); moving = true; draw(); still(); }
    else if (act.pan) { if (Math.hypot(p[0] - act.p0[0], p[1] - act.p0[1]) < 5 * dpr) return; V.x += p[0] - act.p[0]; V.y += p[1] - act.p[1]; act.p = p; moving = true; bound(); draw(); still(); }
  });
  function up(e) { if (view === 'sesion' && act && act.pan && e.type === 'pointerup' && pts.size === 1) { var q = at(e); if (Math.hypot(q[0] - act.p0[0], q[1] - act.p0[1]) < 9 * dpr) { var m = im(q); if (A.gota) { gotaAt(m); } else mark = mark && Math.hypot(m[0] - mark[0], m[1] - mark[1]) < 22 * dpr / V.k ? null : m; } } if (act && act.av) bar(); pts.delete(e.pointerId); g0 = null; pen = snap = null; if (act && act.s) { redo = []; cache = null; panel(); if (act.s.s) ask('lines'); save(); } if (cmpMv) { cmpMv = false; capaV = null; save(); } act = null; cur = null; draw(); }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', function (e) { if (!img) return; e.preventDefault(); if (lock) return; pn = which(e); var p = at(e); moving = true; zoom(V.k * Math.exp(-e.deltaY * .0016), p[0], p[1]); bound(); draw(); still(); }, { passive: false });
}

/* ── descarga e impresión a tamaño real ── */
function plan() { // cuántas hojas hacen falta (elige vertical u horizontal); 1 cm de traslape para pegarlas
  var P = PAPER[A.hoja], w = A.cm, h = A.cm * img.h / img.w, m = .8, f = 1, best = null;
  [[P[1], P[2]], [P[2], P[1]]].forEach(function (s, i) { var uw = s[0] - 2 * m, uh = s[1] - 2 * m - .5, c = w <= uw ? 1 : Math.ceil((w - f) / (uw - f) - 1e-6), r = h <= uh ? 1 : Math.ceil((h - f) / (uh - f) - 1e-6); if (!best || c * r < best.c * best.r) best = { pw: s[0], ph: s[1], uw: uw, uh: uh, c: c, r: r, w: w, h: h, m: m, f: f }; });
  return best;
}
function sheet() {
  var r = img.h / img.w; $.sheet.innerHTML = '<div class="st-sh"><h2>Descargar stencil</h2><button class="st-ib" data-a="close" aria-label="Cerrar">' + ic('x') + '</button></div>' +
    '<div class="st-size"><label>Ancho (cm)<input inputmode="decimal" data-z="w" value="' + r1(A.cm) + '"></label><em>×</em><label>Alto (cm)<input inputmode="decimal" data-z="h" value="' + r1(A.cm * r) + '"></label></div>' +
    '<span class="st-lb">Hoja para imprimir</span>' + chips('hoja', Object.keys(PAPER).map(function (k) { return [k, PAPER[k][0]]; }), A.hoja) + '<div class="st-pages"><canvas data-p></canvas><span data-pt></span></div>' +
    (haySombra() ? '<span class="st-lb">Qué lleva</span>' + chips('capa', [['todo', 'Todo'], ['lin', 'Solo líneas'], ['som', 'Solo sombras']], A.capa, 'st-seg') : '') + '<span class="st-lb">Fondo del PNG</span>' + chips('fondo', [['blanco', 'Blanco'], ['trans', 'Transparente']], A.fondo) + '<div class="st-row"><span>Color de las líneas</span><span class="st-cols">' + INK.map(function (c, i) { return '<button data-a="ink" data-v="' + i + '" style="--c:' + c[0] + '" class="' + (A.ink === i ? 'on' : '') + '" aria-label="' + c[1] + '" aria-pressed="' + (A.ink === i) + '"></button>'; }).join('') + '</span></div>' + (haySombra() ? '<div class="st-row"><span>Color de las sombras</span><span class="st-cols">' + INK.map(function (c, i) { var o = (A.inkS >= 0 ? A.inkS : A.ink) === i; return '<button data-a="inks" data-v="' + i + '" style="--c:' + c[0] + '" class="' + (o ? 'on' : '') + '" aria-label="Sombras en ' + c[1].toLowerCase() + '" aria-pressed="' + o + '"></button>'; }).join('') + '</span></div>' : '') + tgl('esp', 'Voltear en espejo') +
    '<div class="st-big"><button class="pri" data-a="pdf">PDF para imprimir</button><button data-a="png">Imagen PNG</button></div>' + (navigator.canShare ? '<div class="st-big"><button data-a="share">Compartir imagen</button></div>' : '');
  pages();
}
function pages() {
  var p = plan(), c = $.sheet.querySelector('[data-p]'), t = $.sheet.querySelector('[data-pt]'); if (!c) return; var W = p.c * (p.uw - p.f) + p.f, H = p.r * (p.uh - p.f) + p.f, s = Math.min(200 / W, 180 / H), g; c.width = W * s + 4; c.height = H * s + 4; c.style.width = c.width / 2 + 'px'; g = c.getContext('2d'); g.translate(2, 2);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W * s, H * s); var k = p.w * s / img.w; g.save(); if (A.esp) { g.translate(p.w * s, 0); g.scale(-1, 1); } var th = document.createElement('canvas'); th.width = Math.max(1, p.w * s); th.height = Math.max(1, p.h * s); capa = haySombra() ? A.capa : 'todo'; drawInk(th.getContext('2d'), k, 0, 0, { bold: 2 }); capa = 'todo'; g.drawImage(th, 0, 0); g.restore();
  g.strokeStyle = '#9B5CF6'; g.lineWidth = 2; for (var y = 0; y < p.r; y++) for (var x = 0; x < p.c; x++) g.strokeRect(x * (p.uw - p.f) * s, y * (p.uh - p.f) * s, p.uw * s, p.uh * s);
  var n = p.c * p.r; t.textContent = n > 24 ? 'Son demasiadas hojas. Baja el tamaño para poder hacer el PDF.' : n === 1 ? 'Cabe en una hoja a tamaño real.' : 'Sale en ' + n + ' hojas, con 1 cm de traslape para pegarlas.'; $.sheet.querySelector('[data-a=pdf]').disabled = n > 24;
}
function render(W, H, s, ox, oy, white) { // dibuja a s px por unidad de imagen
  var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'); if (white) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); } capa = haySombra() ? A.capa : 'todo'; drawInk(g, s, ox, oy); capa = 'todo'; return c;
}
function mirror(c, white) { if (!A.esp) return c; var d = document.createElement('canvas'); d.width = c.width; d.height = c.height; var g = d.getContext('2d'); if (white) { g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); } g.translate(d.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); return d; }
function toBlob(c, t, ql) { return new Promise(function (ok, ko) { c.toBlob(function (b) { b ? ok(b) : ko(new Error('imagen demasiado grande')); }, t, ql); }); }
async function png() { var long = Math.min(4000, Math.max(2400, Math.max(A.cm, A.cm * img.h / img.w) / 2.54 * 300)), s = long / Math.max(img.w, img.h), w = A.fondo === 'blanco'; return toBlob(mirror(render(Math.round(img.w * s), Math.round(img.h * s), s, 0, 0, w), w), 'image/png'); }
async function pdf() {
  var p = plan(), D = 300 / 2.54, pt = 72 / 2.54, s = p.w * D / img.w, enc = new TextEncoder(), parts = [], off = [], len = 0, n = p.c * p.r, i = 0;
  var add = function (x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }, obj = function (id, x) { off[id] = len; add(id + ' 0 obj\n' + x); };
  add('%PDF-1.4\n%\u00e2\u00e3\n'); obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>\nendobj\n'); var kids = []; for (i = 0; i < n; i++) kids.push((4 + i * 3) + ' 0 R'); obj(2, '<</Type/Pages/Count ' + n + '/Kids[' + kids.join(' ') + ']>>\nendobj\n'); obj(3, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>\nendobj\n');
  for (i = 0; i < n; i++) {
    var cx = i % p.c, cy = i / p.c | 0, sx = cx * (p.uw - p.f), sy = cy * (p.uh - p.f), one = n === 1, w = Math.min(p.uw, p.w - sx), h = Math.min(p.uh, p.h - sy); if (A.esp) sx = p.w - sx - w;
    var c = mirror(render(Math.ceil(w * D), Math.ceil(h * D), s, -sx * D, -sy * D, true), true), j = new Uint8Array(await (await toBlob(c, 'image/jpeg', .94)).arrayBuffer()), id = 4 + i * 3;
    var x0 = one ? (p.pw - w) / 2 : p.m, y0 = one ? (p.ph - .5 - h) / 2 : p.m, f = function (v) { return (v * pt).toFixed(2); }, S = 'q ' + f(w) + ' 0 0 ' + f(h) + ' ' + f(x0) + ' ' + f(p.ph - y0 - h) + ' cm /I Do Q\n';
    S += '.55 G .55 g .5 w ' + f(p.m) + ' ' + f(.55) + ' m ' + f(p.m + 5) + ' ' + f(.55) + ' l S ' + f(p.m) + ' ' + f(.45) + ' m ' + f(p.m) + ' ' + f(.65) + ' l S ' + f(p.m + 5) + ' ' + f(.45) + ' m ' + f(p.m + 5) + ' ' + f(.65) + ' l S BT /F 7 Tf ' + f(p.m + 5.2) + ' ' + f(.47) + ' Td (5 cm   |   ' + r1(p.w) + ' x ' + r1(p.h) + ' cm' + (one ? '' : '   |   Hoja ' + (i + 1) + ' de ' + n + ' \\(fila ' + (cy + 1) + ', columna ' + (cx + 1) + '\\)') + ') Tj ET\n';
    if (!one) { S += '[3 3] 0 d '; if (cx < p.c - 1) S += f(p.m + p.uw - p.f) + ' ' + f(p.ph - y0 - h) + ' m ' + f(p.m + p.uw - p.f) + ' ' + f(p.ph - y0) + ' l S '; if (cy < p.r - 1) S += f(p.m) + ' ' + f(p.ph - p.m - p.uh + p.f) + ' m ' + f(p.m + w) + ' ' + f(p.ph - p.m - p.uh + p.f) + ' l S '; }
    obj(id, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + f(p.pw) + ' ' + f(p.ph) + ']/Resources<</XObject<</I ' + (id + 1) + ' 0 R>>/Font<</F 3 0 R>>>>/Contents ' + (id + 2) + ' 0 R>>\nendobj\n');
    obj(id + 1, '<</Type/XObject/Subtype/Image/Width ' + c.width + '/Height ' + c.height + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + j.length + '>>\nstream\n'); add(j); add('\nendstream\nendobj\n'); obj(id + 2, '<</Length ' + S.length + '>>\nstream\n' + S + 'endstream\nendobj\n');
  }
  var xr = len, N = 4 + n * 3; add('xref\n0 ' + N + '\n0000000000 65535 f \n'); for (i = 1; i < N; i++) add(String(off[i]).padStart(10, '0') + ' 00000 n \n'); add('trailer\n<</Size ' + N + '/Root 1 0 R>>\nstartxref\n' + xr + '\n%%EOF'); return new Blob(parts, { type: 'application/pdf' });
}
async function out(b, k) {
  var tx = b.textContent; b.disabled = true; b.textContent = 'Preparando…'; await new Promise(function (r) { setTimeout(r, 30); });
  try {
    var f = k === 'pdf' ? await pdf() : await png(), nm = 'stencil-' + (haySombra() ? { lin: 'lineas-', som: 'sombras-' }[A.capa] || '' : '') + r1(A.cm) + 'cm.' + (k === 'pdf' ? 'pdf' : 'png');
    if (k === 'share') { var F = new File([f], nm, { type: f.type }); if (!navigator.canShare({ files: [F] })) throw new Error('sin compartir'); await navigator.share({ files: [F] }); }
    else { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nm; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); toast(k === 'pdf' ? 'PDF listo. Imprímelo al 100 %, sin «ajustar a la página».' : 'Imagen descargada.'); }
  } catch (e) { if (e.name !== 'AbortError') { console.error('[Stencil]', e); toast(k === 'share' ? 'No se pudo compartir desde aquí. Descarga la imagen.' : 'No se pudo crear el archivo. Prueba con un tamaño más chico.'); } }
  b.disabled = false; b.textContent = tx;
}

ST.open = function () { build(); root.classList.add('show'); document.body.style.overflow = 'hidden'; push(); if (!img) homeScreen(); else { size(); fit(); } try { NV = nivel(); worker().postMessage({ t: 'nivel', v: NV }); } catch (e) {} };
ST.hide = function () { if (!root) return; if (full) ACT.salir(); root.classList.remove('show'); if ($.sheet) $.sheet.hidden = $.ov.hidden = true; document.body.style.overflow = ''; };
ST.busy = function () { return !!(shown() && img); };
ST._t = { descanso: function () { descanso(); }, orden: function (a) { orden(a); } };
ST._s = function () { return { vec: vec, A: A, adj: adj, strokes: strokes, tone: tone, busy: busy, img: img, pdf: pdf, png: png, plan: plan }; };
})();
