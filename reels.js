/* ══════════════════════════════════════════════════════════════════════
   INKBOT · REELS VIRALES
   Sube tus clips y fotos del tatuaje → eliges (o la IA elige) un formato viral
   → sale el reel editado: cortes al ritmo, gancho en el primer segundo,
   voz narrando con subtítulos palabra por palabra, caption, hashtags y día.
   Todo corre en tu celular (WebCodecs → MP4). IA y voz gratis por defecto.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';

var R = window.REELS = {};
var W = 1080, H = 1920, FPS = 30, SR = 48000;
var LS = { cfg: 'reels-cfg-v1', hist: 'reels-hist-v1', tpl: 'reels-tpl-v1' };
var GOLD = '#E8B64A', RED = '#CC0000', JADE = '#00A86B';

/* ───────────────────────── utilidades ───────────────────────── */
function $(s, el) { return (el || document).querySelector(s); }
function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function easeOut(x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); }
function easeInOut(x) { x = clamp(x, 0, 1); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
function rng(seed) { var s = (seed >>> 0) || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
function pct(arr, p) { if (!arr.length) return 0; var a = arr.slice().sort(function (x, y) { return x - y; }); return a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))]; }
function withTimeout(p, ms, msg) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error(msg || 'Tiempo agotado')); }, ms); })]); }

/* ───────────────────────── configuración ───────────────────────── */
var CFG = Object.assign({
  handle: '@v.sobrontt', ciudad: 'Orizaba, Veracruz', estilo: 'neo-japonés',
  voz: 'auto', genero: 'hombre', elevenKey: '', geminiKey: '', cta: 'Agenda por DM 📩', marca: true, showHandle: true, sfx: true
}, lsGet(LS.cfg, {}));
if (!CFG.handle || /victortip/i.test(CFG.handle)) CFG.handle = '@v.sobrontt';
if (CFG.showHandle == null) CFG.showHandle = true;
function saveCfg() { lsSet(LS.cfg, CFG); }
// Lo que la app ha aprendido de tus gustos (se ajusta con cada cambio que pides)
// cuts/speed/trans: -2 (mucho menos) … +2 (mucho más) · notes: reglas en tus palabras para la IA
var LEARN = Object.assign({ cuts: -1, speed: 0, trans: 0, ramp: 0, teaser: null, durMul: 1, notes: [] }, lsGet('reels-learn-v1', {}));
function saveLearn() { lsSet('reels-learn-v1', LEARN); }
function lvl(x) { return clamp(Math.round(x * 2) / 2, -2, 2); }

/* ───────────────────────── plantillas virales ─────────────────────────
   Cada plantilla es una receta: cómo se reparte el tiempo, a qué ritmo se corta,
   qué tan rápido va el proceso, si lleva voz y qué ganchos funcionan. */
var TPL = {
  revelacion: { name: 'Revelación al beat', emoji: '💥', dur: [12, 20], bpm: 100, voice: false,
    desc: 'Proceso rápido al ritmo y explota el resultado final.',
    hooks: ['Esperen al final 👀', 'De esto… a *esto*', 'Nadie esperaba este resultado', '{horas} horas en {seg} segundos', 'Dime que no es *arte*', 'Así quedó 🔥'] },
  pov: { name: 'POV en texto', emoji: '📱', dur: [14, 24], bpm: 90, voice: false,
    desc: 'Textos tipo POV que cuentan la historia mientras ves el proceso.',
    hooks: ['POV: llegaste por algo *pequeño*', 'POV: confiaste 100% en tu tatuador', 'POV: dijiste "haz lo que quieras"', 'POV: viajaste solo por este *diseño*'] },
  etapas: { name: 'Etapas del proceso', emoji: '🪜', dur: [14, 22], bpm: 96, voice: false,
    desc: 'Plantilla → línea → sombra → color → final, con etiquetas.',
    hooks: ['De plantilla a *obra de arte*', 'Cada etapa de este tatuaje', 'Así se construye un *{estilo}*', 'El proceso completo en segundos'] },
  narrado: { name: 'Proceso narrado', emoji: '🎙️', dur: [25, 60], bpm: 84, voice: true,
    desc: 'Una voz cuenta la historia del tatuaje con subtítulos palabra por palabra.',
    hooks: ['Te cuento cómo hice *este tatuaje*', 'La historia detrás de este *diseño*', 'Esto fue lo más difícil de este tatuaje'] },
  significado: { name: 'Significado del diseño', emoji: '📜', dur: [20, 45], bpm: 88, voice: true,
    desc: 'Dato verídico del símbolo (koi, hannya, dragón…) mientras ves el proceso.',
    hooks: ['¿Sabes qué significa un *koi*?', 'Nadie te dice esto del *hannya*', 'Antes de tatuarte esto, debes saber…'] },
  encuesta: { name: 'Pregunta al público', emoji: '❓', dur: [9, 14], bpm: 110, voice: false,
    desc: 'Corto y rápido; termina con una pregunta para que comenten.',
    hooks: ['¿Del 1 al 10?', '¿Te lo harías?', '¿Rojo o jade?', '¿Qué parte del cuerpo sigue?'] },
  asmr: { name: 'Satisfactorio', emoji: '🤤', dur: [12, 20], bpm: 76, voice: false,
    desc: 'Tomas lentas y nítidas de la aguja y el color. Muy relajante.',
    hooks: ['Satisfactorio 🤤', 'Ese color entrando…', 'Detalles que nadie ve', 'Míralo hasta el final'] },
  marca: { name: 'Marca personal', emoji: '🏮', dur: [20, 45], bpm: 90, voice: true,
    desc: 'Habla de ti: tu estilo, tu ciudad y cómo agendar contigo.',
    hooks: ['Tatuador de {ciudad} haciendo *{estilo}*', 'Años tatuando y esto sigo amando', 'Si eres de Veracruz, esto es para ti'] }
};
// Más estilos (usan la lógica de uno de los de arriba con su propio ritmo e instrucciones para la IA)
Object.assign(TPL, {
  antesdespues: { like: 'revelacion', teaser: true, name: 'Antes y después', emoji: '🔄', dur: [12, 22], bpm: 96, voice: false,
    desc: 'Arranca mostrando el resultado un segundo, regresa al inicio y termina con el tatuaje completo.',
    hooks: ['Antes vs *después*', 'Mira cómo empezó…', 'De piel limpia a *esto*'] },
  timelapse: { like: 'revelacion', k: [4, 6], speed: 3.2, accel: false, name: 'Timelapse del proceso', emoji: '⏩', dur: [15, 40], bpm: 92, voice: false,
    desc: 'Todo el proceso acelerado, con pocos cortes y el resultado largo.',
    hooks: ['Todo el proceso en *segundos*', '{horas} horas en un minuto', 'Así se hizo, de principio a fin'] },
  diseno: { like: 'etapas', labels: ['DISEÑO', 'PLANTILLA', 'TATUAJE', 'RESULTADO'], name: 'Del diseño a la piel', emoji: '✏️', dur: [14, 28], bpm: 92, voice: false,
    desc: 'Del boceto a la piel, cada paso con su etiqueta.',
    hooks: ['Del papel a la *piel*', 'Así nació este *diseño*', 'De idea a tatuaje'] },
  sanado: { like: 'revelacion', name: 'Fresco vs sanado', emoji: '🩹', dur: [10, 18], bpm: 90, voice: false, hint: 'Compara el tatuaje recién hecho contra el tatuaje ya sanado.',
    desc: 'Compara el tatuaje recién hecho con cómo se ve sanado.',
    hooks: ['Fresco vs *sanado*', 'Así se ve meses después', 'El color que *no se va*'] },
  cuidados: { like: 'significado', name: 'Tips de cuidado', emoji: '🧴', dur: [20, 45], bpm: 86, voice: true, hint: 'Da 3 tips VERÍDICOS de cuidado de un tatuaje nuevo, numerados (uno, dos, tres), cortos y útiles.',
    desc: 'Tips de cuidado narrados mientras se ve el tatuaje.',
    hooks: ['3 errores que arruinan tu *tatuaje*', 'Si te acabas de tatuar, *mira esto*'] },
  cliente: { like: 'narrado', name: 'Historia del cliente', emoji: '💬', dur: [20, 50], bpm: 84, voice: true, hint: 'Cuenta por qué el cliente quiso este tatuaje y qué significa para él, sin inventar datos privados; si no hay datos, habla de la idea del diseño.',
    desc: 'La historia de por qué se tatuó esto, narrada.',
    hooks: ['Me pidió algo con *significado*', 'La historia detrás de *su tatuaje*'] },
  local: { like: 'marca', name: 'Tatuador en mi ciudad', emoji: '📍', dur: [15, 40], bpm: 90, voice: true, hint: 'Háblale directo a la gente de {ciudad}: si eres de {ciudad} y buscas tatuarte, quédate a ver el resultado y agenda.',
    desc: 'Le habla a la gente de tu ciudad desde el primer segundo.',
    hooks: ['Si eres de *{ciudad}*, mira esto', '¿Buscas tatuador en *{ciudad}*?', 'Hecho en *{ciudad}* 🔥'] },
  tendencia: { like: 'pov', name: 'Texto de moda', emoji: '📈', dur: [10, 20], bpm: 100, voice: false, hint: 'Usa un formato de texto que esté de moda en reels (por ejemplo «Nadie: / Yo:», «Dime que eres tatuador sin decírmelo»), adaptado a tatuajes.',
    desc: 'Formatos de texto que están de moda, adaptados a tatuajes.',
    hooks: ['Dime que eres tatuador sin *decírmelo*', 'Nadie: / Yo a las 3 am:'] },
  mitos: { like: 'pov', name: 'Mito o realidad', emoji: '🧐', dur: [14, 26], bpm: 92, voice: false, hint: 'Formato MITO / REALIDAD sobre tatuajes, con datos verídicos, en las líneas de texto.',
    desc: 'Desmiente mitos de tatuajes con texto en pantalla.',
    hooks: ['Mito o realidad: *tatuajes*', '¿De verdad duele más el *color*?'] },
  promo: { like: 'encuesta', name: 'Agenda abierta', emoji: '📅', dur: [9, 16], bpm: 108, voice: false, hint: 'Anuncio: hay lugares disponibles para tatuarse; invita a mandar mensaje directo. La «pregunta» final debe ser un llamado a agendar.',
    desc: 'Anuncia que tienes lugares disponibles para tatuar.',
    hooks: ['*Agenda abierta* este mes', 'Quedan pocos lugares 🔥'] }
});
var GROUPS = [
  ['Proceso y resultado', ['revelacion', 'antesdespues', 'timelapse', 'etapas', 'diseno', 'asmr', 'sanado']],
  ['Con voz', ['narrado', 'significado', 'cuidados', 'cliente', 'marca', 'local']],
  ['Texto en pantalla', ['pov', 'tendencia', 'mitos', 'encuesta']],
  ['Promoción', ['promo']]
];
// Ritmo de edición por tipo (k = golpes por corte; menos cortes = más tiempo viendo el tatuaje)
var PARAMS = {
  revelacion: { k: [2, 3], speed: 1.6, revFrac: .32, accel: true },
  pov: { k: [2, 3], speed: 1.6, revFrac: .28 },
  etapas: { k: [2, 3], speed: 2, revFrac: .24 },
  narrado: { k: [3, 4], speed: 2.2, revFrac: .24, calm: true },
  significado: { k: [3, 4], speed: 2, revFrac: .24, calm: true },
  encuesta: { k: [1, 2], speed: 2, revFrac: .38, accel: true },
  asmr: { k: [3, 5], speed: .85, revFrac: .3, calm: true },
  marca: { k: [2, 4], speed: 1.8, revFrac: .26, calm: true }
};
function paramsOf(tpl) { var p = Object.assign({}, PARAMS[tpl.base] || PARAMS.revelacion); ['k', 'speed', 'revFrac', 'accel', 'calm'].forEach(function (k) { if (tpl[k] != null) p[k] = tpl[k]; }); return p; }
var BASES = Object.keys(TPL);
function customTpls() { return lsGet(LS.tpl, []); }
function getTpl(key) {
  if (TPL[key]) return Object.assign({ key: key, base: TPL[key].like || key }, TPL[key]);
  var c = customTpls().filter(function (t) { return t.id === key; })[0];
  if (!c) return Object.assign({ key: 'revelacion', base: 'revelacion' }, TPL.revelacion);
  var b = TPL[c.base] || TPL.revelacion;
  return Object.assign({}, b, { key: c.id, base: c.base in TPL ? (TPL[c.base].like || c.base) : 'revelacion', name: c.name, emoji: '⭐', desc: c.notes || b.desc,
    hooks: [c.hook].concat(b.hooks).filter(Boolean), voice: c.voice != null ? !!c.voice : b.voice,
    dur: c.seconds ? [Math.max(8, c.seconds - 4), c.seconds + 6] : b.dur, bpm: c.pace === 'rapido' ? b.bpm + 14 : c.pace === 'lento' ? b.bpm - 14 : b.bpm, lines: c.lines || [], custom: true,
    cuts: c.cuts || null, cloneDur: c.dur || 0, hasAudio: !!c.hasAudio, voice: c.cuts ? false : (c.voice != null ? !!c.voice : b.voice) });
}
function fillVars(s, extra) {
  var horas = (extra && extra.horas) || 6;
  return String(s || '').replace(/\{ciudad\}/g, (CFG.ciudad || '').split(',')[0]).replace(/\{estilo\}/g, CFG.estilo || 'tatuaje')
    .replace(/\{horas\}/g, horas).replace(/\{seg\}/g, (extra && extra.seg) || 15);
}

/* ───────────────────────── estado ───────────────────────── */
var S = { clips: [], desc: '', tpl: 'auto', hook: '', hooksAI: [], audio: 'trend', music: null, versions: 1, busy: false, results: [] };
var root = null;

/* ═══════════════════════ 1 · ANÁLISIS DE CLIPS ═══════════════════════
   Muestrea cada video en baja resolución y mide: movimiento, nitidez (para
   descartar tomas borrosas), brillo y el centro del movimiento (para encuadrar). */
function once(el, ev, ms) {
  return new Promise(function (res, rej) {
    var t = setTimeout(function () { cl(); rej(new Error('El video no cargó')); }, ms || 20000);
    function ok() { cl(); res(); } function bad() { cl(); rej(new Error('El navegador no pudo abrir este video')); }
    function cl() { clearTimeout(t); el.removeEventListener(ev, ok); el.removeEventListener('error', bad); }
    el.addEventListener(ev, ok); el.addEventListener('error', bad);
  });
}
function makeVideo(clip) {
  var v = document.createElement('video');
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = clip.url;
  return v;
}
// Abre un video con reintento; libera el reproductor si falla (los celulares tienen pocos decodificadores)
function release(v) { if (!v) return; try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
async function openVideo(clip, tries) {
  var last = null;
  for (var i = 0; i < (tries || 3); i++) {
    var v = makeVideo(clip);
    try { await once(v, 'loadeddata', 25000); return v; }
    catch (e) { last = e; release(v); await sleep(400 + i * 600); }
  }
  throw new Error((clip.name ? clip.name + ': ' : '') + (last ? last.message : 'no se pudo abrir'));
}
// Busca un tiempo y espera a que ese cuadro esté listo para dibujarse
function seekFrame(v, t) {
  return new Promise(function (res) {
    var done = false; function fin() { if (!done) { done = true; res(); } }
    var onSeeked = function () { v.removeEventListener('seeked', onSeeked); if ('requestVideoFrameCallback' in v) { v.requestVideoFrameCallback(fin); setTimeout(fin, 120); } else fin(); };
    v.addEventListener('seeked', onSeeked); v.currentTime = t; setTimeout(fin, 3000);
  });
}
function seek(v, t) {
  return new Promise(function (res) {
    var target = clamp(t, 0, Math.max(0, (v.duration || 0) - 0.04)), done = false;
    function fin() { if (done) return; done = true; v.removeEventListener('seeked', fin); res(); }
    v.addEventListener('seeked', fin);
    if (Math.abs(v.currentTime - target) < 0.001) { setTimeout(fin, 30); }
    v.currentTime = target; setTimeout(fin, 3000);
  });
}
function loadImage(clip) {
  return new Promise(function (res, rej) {
    var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('No se pudo abrir la foto')); }; im.src = clip.url;
  });
}
function measure(ctx, cw, ch, prev) {
  var d = ctx.getImageData(0, 0, cw, ch).data, n = cw * ch, g = new Float32Array(n), sum = 0;
  for (var i = 0, j = 0; i < n; i++, j += 4) { g[i] = d[j] * .299 + d[j + 1] * .587 + d[j + 2] * .114; sum += g[i]; }
  var sharp = 0, cnt = 0;
  for (var y = 1; y < ch - 1; y++) for (var x = 1; x < cw - 1; x++) { var k = y * cw + x; sharp += Math.abs(4 * g[k] - g[k - 1] - g[k + 1] - g[k - cw] - g[k + cw]); cnt++; }
  var motion = 0, mx = 0, my = 0, mw = 0, moved = 0;
  if (prev) {
    for (var q = 0; q < n; q++) { var df = Math.abs(g[q] - prev[q]); motion += df; if (df > 18) { mx += (q % cw) * df; my += Math.floor(q / cw) * df; mw += df; moved++; } }
    motion /= n;
  }
  // spread: qué parte de la imagen cambió. Aguja trabajando = poco (localizado); cámara movida o mano tapando = mucho
  return { g: g, bright: sum / n, sharp: sharp / Math.max(1, cnt), motion: motion, spread: moved / n, cx: mw > 0 ? mx / mw / cw : .5, cy: mw > 0 ? my / mw / ch : .5 };
}
async function analyzeClip(clip, onp) {
  if (clip.an) return clip.an;
  var cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  if (clip.kind === 'image') {
    var im = await loadImage(clip); clip.el = im; clip.w = im.naturalWidth; clip.h = im.naturalHeight;
    cv.width = 72; cv.height = 128; ctx.drawImage(im, 0, 0, 72, 128);
    var m = measure(ctx, 72, 128, null);
    clip.an = { samples: [{ t: 0, motion: 0, sharp: m.sharp, bright: m.bright, cx: .5, cy: .5 }] };
    return clip.an;
  }
  var v = await openVideo(clip);
  clip.dur = v.duration; clip.w = v.videoWidth; clip.h = v.videoHeight;
  if (!isFinite(clip.dur) || clip.dur <= 0) throw new Error('No se pudo leer la duración de ' + clip.name);
  var cw = clip.w >= clip.h ? 128 : 72, ch = clip.w >= clip.h ? 72 : 128; cv.width = cw; cv.height = ch;
  // más muestras = cortes más precisos (cada ~0.35 s; hasta 120 por clip)
  var n = clamp(Math.floor(clip.dur / 0.35), 8, 120), step = clip.dur / n, samples = [], prev = null;
  for (var i = 0; i < n; i++) {
    var t = (i + .5) * step; await seek(v, t);
    ctx.drawImage(v, 0, 0, cw, ch);
    var r = measure(ctx, cw, ch, prev); prev = r.g;
    samples.push({ t: t, motion: r.motion, sharp: r.sharp, bright: r.bright, spread: r.spread, cx: r.cx, cy: r.cy });
    if (onp && i % 4 === 0) onp(i / n);
  }
  if (samples.length > 1) { samples[0].motion = samples[1].motion; samples[0].spread = samples[1].spread; }
  // suaviza el centro de encuadre para que la cámara virtual no brinque
  for (var si = 1; si < samples.length - 1; si++) { samples[si].fcx = (samples[si - 1].cx + samples[si].cx * 2 + samples[si + 1].cx) / 4; samples[si].fcy = (samples[si - 1].cy + samples[si].cy * 2 + samples[si + 1].cy) / 4; }
  samples.forEach(function (x) { if (x.fcx == null) { x.fcx = x.cx; x.fcy = x.cy; } x.cx = x.fcx; x.cy = x.fcy; });
  clip.an = { samples: samples, step: step };
  // cuadros por segundo reales del clip (para saber cuánta cámara lenta aguanta sin repetir cuadros)
  try { var dm = await demux(clip); if (dm && dm.fps) clip.fps = dm.fps; } catch (e) {}
  if (!clip.fps) clip.fps = 30;
  // Cuadro fijo nítido de respaldo, por si el celular no deja reabrir el video al crear
  try {
    var best = samples.reduce(function (a, x) { return x.sharp > a.sharp ? x : a; }, samples[0]);
    await seek(v, best.t);
    var sc = Math.min(1, 720 / Math.max(clip.w, clip.h)), st = document.createElement('canvas');
    st.width = Math.round(clip.w * sc); st.height = Math.round(clip.h * sc); st.getContext('2d').drawImage(v, 0, 0, st.width, st.height); clip.still = st;
  } catch (e) {}
  release(v);
  return clip.an;
}
// Normaliza contra todo el material para que los clips borrosos u oscuros pierdan
function globalStats(clips) {
  var mo = [], sh = [];
  clips.forEach(function (c) { if (c.an && c.kind === 'video') c.an.samples.forEach(function (s) { mo.push(s.motion); sh.push(s.sharp); }); });
  return { mo: Math.max(0.5, pct(mo, .9)), sh: Math.max(0.5, pct(sh, .9)), shLow: pct(sh, .3) };
}
function windowScore(clip, start, len, mode, st, used) {
  var ss = clip.an.samples, m = 0, s = 0, b = 0, cx = 0, cy = 0, n = 0;
  for (var i = 0; i < ss.length; i++) { var x = ss[i]; if (x.t >= start - 0.25 && x.t <= start + len + 0.25) { m += x.motion; s += x.sharp; b += x.bright; cx += x.cx; cy += x.cy; n++; } }
  if (!n) { var near = ss.reduce(function (a, x) { return Math.abs(x.t - start) < Math.abs(a.t - start) ? x : a; }, ss[0]); m = near.motion; s = near.sharp; b = near.bright; cx = near.cx; cy = near.cy; n = 1; }
  m /= n; s /= n; b /= n; cx /= n; cy /= n;
  var mo = clamp(m / st.mo, 0, 1.6), sh = clamp(s / st.sh, 0, 1.4), pos = (start + len / 2) / clip.dur, sc;
  if (mode === 'reveal') sc = sh * .55 + (1 - clamp(mo, 0, 1)) * .3 + pos * .2;
  else if (mode === 'detail') sc = sh * .75 + (1 - Math.abs(mo - .45)) * .25;
  else if (mode === 'hook') sc = sh * .5 + Math.min(mo, 1.1) * .5;
  else sc = sh * .45 + Math.min(mo, 1.1) * .55;
  if (mo > 1.25) sc -= (mo - 1.25) * .8;          // cámara moviéndose de más
  if (s < st.shLow) sc -= .35;                     // borroso
  if (b < 38) sc -= .35; if (b > 235) sc -= .2;    // muy oscuro / quemado
  if (start < 0.5 && mode !== 'reveal') sc -= .15; // el arranque del clip suele moverse
  // cortes limpios: la entrada y la salida de la toma no deben caer en cámara movida, mano tapando o cuadro borroso
  var eA = edgeAt(ss, start), eB = edgeAt(ss, start + len);
  [eA, eB].forEach(function (e) { if (!e) return; if (e.spread > .42) sc -= (e.spread - .42) * 1.1; if (e.sharp < st.shLow) sc -= .18; if (e.motion / st.mo > 1.3) sc -= .15; });
  var spr = 0, ns = 0; for (var k = 0; k < ss.length; k++) if (ss[k].t >= start && ss[k].t <= start + len) { spr += ss[k].spread || 0; ns++; }
  if (ns && spr / ns > .5) sc -= (spr / ns - .5) * .9; // casi toda la imagen cambiando = toma movida
  if (used) used.forEach(function (u) { if (u.clip === clip && start < u.b && start + len > u.a) sc -= .6; });
  return { score: sc, cx: cx, cy: cy };
}
function edgeAt(ss, t) { var b = null, d = 1e9; for (var i = 0; i < ss.length; i++) { var x = Math.abs(ss[i].t - t); if (x < d) { d = x; b = ss[i]; } } return d < .6 ? b : null; }
// El momento más fuerte dentro de un tramo del clip (para poner ahí la cámara lenta)
function peakIn(clip, a, b, st) {
  var ss = clip.an && clip.an.samples || [], best = null, bs = -1e9;
  ss.forEach(function (x) { if (x.t < a + .2 || x.t > b - .2) return; var v = clamp(x.sharp / st.sh, 0, 1.4) * .6 + clamp(1 - Math.abs(x.motion / st.mo - .7), 0, 1) * .4 - ((x.spread || 0) > .45 ? .5 : 0); if (v > bs) { bs = v; best = x; } });
  return best ? best.t : (a + b) / 2;
}
function candidates(clip, len, mode, st, used) {
  var out = [], maxStart = Math.max(0, clip.dur - len - 0.15);
  for (var t = Math.min(0.3, maxStart); t <= maxStart + 1e-6; t += 0.25) { var w = windowScore(clip, t, len, mode, st, used); out.push({ start: t, score: w.score, cx: w.cx, cy: w.cy }); }
  if (!out.length) { var w0 = windowScore(clip, 0, Math.min(len, clip.dur), mode, st, used); out.push({ start: 0, score: w0.score, cx: w0.cx, cy: w0.cy }); }
  return out.sort(function (a, b) { return b.score - a.score; });
}
function srcFor(clip, outDur, speed) {
  var avail = Math.max(0.2, clip.dur - 0.1), want = outDur * speed;
  if (want > avail) { speed = Math.max(0.5, avail / outDur); want = Math.min(avail, outDur * speed); }
  return { len: want, speed: speed };
}
function useShot(used, clip, a, len) { used.push({ clip: clip, a: a, b: a + len }); }
// La mejor toma de todo el material para un momento (gancho / final)
function bestShot(clips, outDur, speed, mode, st, used, r) {
  var best = null;
  clips.forEach(function (c) {
    var sf = srcFor(c, outDur, speed), cand = candidates(c, sf.len, mode, st, used)[0];
    if (cand && (!best || cand.score > best.cand.score)) best = { clip: c, cand: cand, sf: sf };
  });
  if (!best) return null;
  useShot(used, best.clip, best.cand.start, best.sf.len);
  return { kind: 'video', clip: best.clip, srcStart: best.cand.start, speed: best.sf.speed, cx: best.cand.cx, cy: best.cand.cy, outDur: outDur };
}
// Reparte tomas a lo largo de los clips en orden cronológico (el tatuaje "se va construyendo")
function chronoShots(specs, clips, st, used, r) {
  if (!specs.length) return [];
  if (!clips.length) return [];
  var total = clips.reduce(function (a, c) { return a + Math.max(1, c.dur); }, 0), assign = clips.map(function () { return []; });
  specs.forEach(function (sp, i) {
    var f = (i + .5) / specs.length * total, acc = 0, j = 0;
    for (; j < clips.length; j++) { acc += Math.max(1, clips[j].dur); if (f <= acc) break; }
    assign[Math.min(j, clips.length - 1)].push(i);
  });
  var out = new Array(specs.length);
  clips.forEach(function (c, ci) {
    var idx = assign[ci]; if (!idx.length) return;
    var L = 0, sp0 = specs[idx[0]];
    idx.forEach(function (i) { L = Math.max(L, srcFor(c, specs[i].outDur, specs[i].speed).len); });
    var cand = candidates(c, L, sp0.mode, st, used), chosen = [];
    for (var k = 0; k < cand.length && chosen.length < idx.length; k++) {
      var cd = cand[k], clash = chosen.some(function (x) { return cd.start < x.start + L + 0.2 && cd.start + L + 0.2 > x.start; });
      if (!clash) chosen.push(cd);
    }
    if (chosen.length < idx.length) {
      // no caben sin repetirse: parte el clip en tramos iguales y toma lo mejor de cada tramo (siempre avanza en el tiempo)
      chosen = []; var seg = Math.max(0.05, (c.dur - L) / idx.length);
      for (var q = 0; q < idx.length; q++) {
        var a0 = q * seg, a1 = a0 + seg, bestC = null;
        cand.forEach(function (cd) { if (cd.start >= a0 - 1e-6 && cd.start < a1 && (!bestC || cd.score > bestC.score)) bestC = cd; });
        chosen.push(bestC || { start: Math.min(a0, Math.max(0, c.dur - L)), score: 0, cx: .5, cy: .5 });
      }
    }
    chosen.sort(function (a, b) { return a.start - b.start; });
    idx.forEach(function (i, k) {
      var sf = srcFor(c, specs[i].outDur, specs[i].speed), cd = chosen[k];
      useShot(used, c, cd.start, sf.len);
      out[i] = { kind: 'video', clip: c, srcStart: Math.min(cd.start, Math.max(0, c.dur - sf.len - 0.05)), speed: sf.speed, cx: cd.cx, cy: cd.cy, outDur: specs[i].outDur, mode: specs[i].mode };
    });
  });
  return out;
}

/* ═══════════════════════ 2 · RITMO (beats) ═══════════════════════ */
function detectBeats(buf) {
  var sr = buf.sampleRate, ch0 = buf.getChannelData(0), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  var hop = 512, nF = Math.floor(ch0.length / hop), env = new Float32Array(nF), en = new Float32Array(nF), lp = 0, prevE = 0;
  for (var f = 0; f < nF; f++) {
    var e = 0, eb = 0;
    for (var i = f * hop, end = i + hop; i < end; i++) { var x = (ch0[i] + ch1[i]) * .5; lp += (x - lp) * .06; e += lp * lp; eb += x * x; }
    var le = Math.log(1 + 1000 * e); env[f] = Math.max(0, le - prevE); prevE = le; en[f] = eb;
  }
  var fps = sr / hop, best = 0, bestLag = Math.round(fps * 60 / 100);
  for (var bpm = 70; bpm <= 170; bpm += 0.5) {
    var lag = fps * 60 / bpm, s = 0, L = Math.floor(lag);
    for (var k = 0; k + lag < nF; k += 1) { var j = Math.floor(k + lag); s += env[k] * (env[j] * (1 - (k + lag - j)) + (env[j + 1] || 0) * (k + lag - j)); }
    s *= (bpm >= 82 && bpm <= 135) ? 1.15 : 1;
    if (s > best) { best = s; bestLag = lag; }
  }
  var bestPh = 0, bestS = -1;
  for (var ph = 0; ph < bestLag; ph++) { var sum = 0; for (var p = ph; p < nF; p += bestLag) sum += env[Math.floor(p)]; if (sum > bestS) { bestS = sum; bestPh = ph; } }
  var beats = []; for (var b = bestPh; b < nF; b += bestLag) beats.push(b / fps);
  // "drop": el mayor salto de energía (para que coincida con la revelación)
  var sec = Math.floor(fps), rms = [];
  for (var q = 0; q + sec <= nF; q += Math.floor(sec / 2)) { var t = 0; for (var u = q; u < q + sec; u++) t += en[u]; rms.push({ t: q / fps, v: t }); }
  var drop = 0, jump = 0;
  for (var z = 4; z < rms.length; z++) { var d = rms[z].v - (rms[z - 2].v + rms[z - 3].v + rms[z - 4].v) / 3; if (rms[z].t > 3 && d > jump) { jump = d; drop = rms[z].t; } }
  return { bpm: 60 * fps / bestLag, beats: beats, drop: drop, dur: buf.duration };
}
function gridFor(bpm, T, offset) { var bi = 60 / bpm, g = []; for (var t = offset || 0; t <= T + bi; t += bi) g.push(+t.toFixed(4)); return g; }
function snap(grid, t) { var b = grid[0], d = 1e9; for (var i = 0; i < grid.length; i++) { var x = Math.abs(grid[i] - t); if (x < d) { d = x; b = grid[i]; } } return b; }
// Corta un tramo [a,b] siguiendo el ritmo: k beats por toma (con variación natural)
function cutsBetween(grid, a, b, k, r, minLen) {
  minLen = minLen || 0.35;
  var bi = grid.length > 1 ? grid[1] - grid[0] : 0.6, out = [], t = a;
  while (t < b - 1e-3) {
    var kk = k >= 2 ? k + (r() < .25 ? -1 : r() < .2 ? 1 : 0) : k;
    var next = snap(grid, t + Math.max(minLen, kk * bi));
    if (next <= t + 1e-3) next = t + Math.max(minLen, kk * bi);
    if (b - next < minLen) next = b;
    out.push(next - t); t = next;
  }
  return out;
}

/* ═══════════════ 2b · RAMPAS DE VELOCIDAD (velocity edit) ═══════════════
   La toma no va a velocidad fija: corre rápido en lo aburrido y frena en el mejor momento.
   El promedio no cambia, así que usa exactamente el mismo tramo del clip (nunca repite). */
var RN = 64;
function makeRamp(type, A, minReal, peakU, outDur) {
  var f = new Float32Array(RN + 1), i, u;
  for (i = 0; i <= RN; i++) {
    u = i / RN;
    if (type === 'hero') { var b = Math.exp(-Math.pow((u - clamp(peakU, .2, .8)) / .17, 2)); f[i] = 1 - .78 * b; }
    else if (type === 'accel') f[i] = 1 + 2.4 * Math.pow(u, 2.2);                   // acelera hacia el corte
    else if (type === 'decel') f[i] = 1 + 2.2 * Math.exp(-u * outDur / .38);          // entra rápido y se asienta lento
    else f[i] = 1;
  }
  var mean = 0; for (i = 0; i < RN; i++) mean += (f[i] + f[i + 1]) / 2; mean /= RN;
  var mn = 1e9, mx = 0; for (i = 0; i <= RN; i++) { f[i] /= mean; mn = Math.min(mn, f[i]); mx = Math.max(mx, f[i]); }
  // que la parte lenta no baje de lo que el clip aguanta (sin cuadros repetidos) y la rápida no pase de 4.5x
  var lam = 1;
  if (A * mn < minReal) lam = Math.min(lam, (1 - minReal / A) / Math.max(1e-6, 1 - mn));
  if (A * mx > 4.5) lam = Math.min(lam, (4.5 / A - 1) / Math.max(1e-6, mx - 1));
  if (!(lam > .25)) return null;
  for (i = 0; i <= RN; i++) f[i] = 1 + lam * (f[i] - 1);
  var cum = new Float32Array(RN + 1); for (i = 1; i <= RN; i++) cum[i] = cum[i - 1] + (f[i - 1] + f[i]) / 2 / RN;
  for (i = 1; i <= RN; i++) cum[i] /= cum[RN];
  return cum;
}
// Tiempo del clip que toca en el segundo t del reel (con o sin rampa)
function srcAt(s, t) {
  var L = Math.max(0, t - s.outStart), D = s.outDur || .01;
  if (!s.ramp || L >= D) return s.srcStart + L * s.speed;
  var u = L / D * RN, i = Math.floor(u), fr = u - i, c = s.ramp[i] + (s.ramp[Math.min(RN, i + 1)] - s.ramp[i]) * fr;
  return s.srcStart + c * D * s.speed;
}
function minRealFor(clip) { return (clip && clip.fps >= 48) ? .5 : .95; }

/* ═══════════════════════ 3 · ARMADO DEL REEL (EDL) ═══════════════════════ */
function buildEDL(o) {
  // o: {tpl, T, grid, plan, words, voiceStart, seed, clips}
  // Respeta el ORDEN en que subiste los archivos: el primero abre, el último es el resultado.
  var tpl = o.tpl, T = o.T, g = o.grid, r = rng(o.seed), plan = o.plan, base = tpl.base, P = paramsOf(tpl);
  var E = o.edit || { cuts: LEARN.cuts, speed: LEARN.speed, trans: LEARN.trans, ramp: LEARN.ramp };
  var cutF = { '-2': 2.1, '-1.5': 1.75, '-1': 1.45, '-0.5': 1.2, '0': 1, '0.5': .85, '1': .7, '1.5': .6, '2': .5 }[String(lvl(E.cuts))] || 1;
  var spdF0 = { '-2': .55, '-1.5': .65, '-1': .75, '-0.5': .87, '0': 1, '0.5': 1.15, '1': 1.3, '1.5': 1.45, '2': 1.6 }[String(lvl(E.speed))] || 1;
  var spdF = spdF0; P.speed = Math.max(.8, P.speed * spdF);
  var clips = o.clips.filter(function (c) { return c.kind === 'image' || c.an; });
  var vids = clips.filter(function (c) { return c.kind === 'video'; });
  var st = globalStats(clips), used = [], shots = [], overlays = [];
  var bi = g.length > 1 ? g[1] - g[0] : 0.6;
  var voice = !!(o.words && o.words.length);
  var V = o.look || {};
  function push(list, role) { list.forEach(function (s) { if (s) { s.role = role; shots.push(s); } }); }
  function imgShot(c, d, za, zb) { return { kind: 'image', clip: c, outDur: d, cx: .5, cy: .5, zoomA: za, zoomB: zb }; }
  if (!clips.length) return { T: T, shots: [], overlays: [], reveal: 0, beats: [] };

  // ── Plantilla copiada de un viral: mismos cortes, en el mismo tiempo, sin efectos extra ──
  if (tpl.cuts && tpl.cuts.length) {
    var cs = tpl.cuts.slice(), last = clips[clips.length - 1], tot = 0;
    var bodyClips = clips.length > 1 ? clips.slice(0, -1) : clips, bodyV = bodyClips.filter(function (c) { return c.kind === 'video'; });
    var specs = cs.slice(0, -1).map(function (d) { return { outDur: d, speed: 1.4, mode: 'action' }; });
    var bodyShots = bodyV.length ? chronoShots(specs, bodyV, st, used, r) : specs.map(function (sp, i) { var c = bodyClips[i % bodyClips.length]; return imgShot(c, sp.outDur, 1.02, 1.05); });
    // las fotos se intercalan en su lugar del orden
    var pics = bodyClips.filter(function (c) { return c.kind === 'image'; });
    if (bodyV.length && pics.length) pics.forEach(function (pc) { var idx = Math.min(bodyShots.length - 1, Math.round(clips.indexOf(pc) / clips.length * bodyShots.length)); var d = bodyShots[idx].outDur; bodyShots[idx] = imgShot(pc, d, 1.02, 1.06); });
    push(bodyShots, 'process');
    if (shots[0]) shots[0].role = 'hook';
    var lastDur = cs[cs.length - 1];
    if (last.kind === 'image') push([imgShot(last, lastDur, 1.0, 1.06)], 'reveal');
    else { var rv = bestShot([last], lastDur, 1, 'reveal', st, used, r); if (rv) { rv.zoomA = 1; rv.zoomB = 1.04; push([rv], 'reveal'); } }
    shots.forEach(function (x, i) { x.idx = i; x.outStart = tot; tot += x.outDur; x.outEnd = tot; if (x.zoomA == null) { x.zoomA = 1.0; x.zoomB = 1.03; } x.exact = true; });
    shots[shots.length - 1].outEnd = T;
    var hk = fillVars(plan.hook || tpl.hooks[0]);
    overlays.push({ type: 'hook', text: hk, from: 0, to: Math.min(T * .3, Math.max(1.8, cs[0])), y: V.hookY, font: V.hookFont });
    if (o.words && o.words.length) overlays.push({ type: 'subs', words: o.words, offset: o.voiceStart || 0, color: V.subColor });
    if (CFG.marca) overlays.push({ type: 'cta', text: plan.endText || CFG.cta, from: Math.max(0, T - 1.8), to: T });
    overlays.push({ type: 'mark', from: 0, to: T });
    var revAt = shots.filter(function (x) { return x.role === 'reveal'; })[0];
    return { T: T, shots: shots, overlays: overlays, reveal: revAt ? revAt.outStart : 0, beats: [], exact: true };
  }

  // ── El resultado: las últimas fotos seguidas (hasta 3) o el último video. Se muestra largo y sin cortes ──
  var revItems = [];
  for (var ri = clips.length - 1; ri >= 0 && clips[ri].kind === 'image' && revItems.length < 3; ri--) revItems.unshift(clips[ri]);
  if (!revItems.length) revItems = [clips[clips.length - 1]];
  if (revItems.length === clips.length && clips.length > 1) revItems = revItems.slice(-1);
  var revLen = clamp(T * P.revFrac * (.9 + r() * .25), 3.5, Math.min(14, T * .5));
  if (revItems[0].kind === 'video') revLen = Math.min(revLen, Math.max(2.5, revItems[0].dur - .3));
  if (clips.length === 1 && clips[0].kind === 'image') revLen = T;
  // con canción: el resultado entra justo en el "drop" (el golpe más fuerte) o en un golpe del ritmo
  if (o.dropAt && o.dropAt > T * .35 && T - o.dropAt >= 2.5 && T - o.dropAt <= Math.max(6, revLen * 1.5) && clips.length > 1) revLen = T - o.dropAt;
  else if (o.musicSync && g.length > 2 && clips.length > 1) { var sR = snap(g, T - revLen); if (Math.abs(sR - (T - revLen)) < bi * .6 && T - sR >= 2.5) revLen = T - sR; }
  var R0 = Math.max(0, T - revLen), revLenExtra = 0;
  var bodyClips = clips.filter(function (c) { return revItems.indexOf(c) < 0; });
  if (!bodyClips.length) bodyClips = clips.slice(); // un solo clip: el proceso sale del mismo
  var first = bodyClips[0];

  // ── Montaje que DEJA CORRER los clips: en tu orden, una toma continua por clip (sin repetir ni congelar) ──
  var hookEnd = 0, hookMode = tpl.teaser ? 'teaser' : (V.hookMode || 'order');
  if (hookMode === 'teaser' && R0 > 4 && clips.length > 1) {
    // gancho de apertura: un vistazo del resultado en el primer segundo y luego "rebobina" al inicio
    var tz = revItems[revItems.length - 1], tzd = tpl.teaser ? 1.3 : 1.05;
    if (tz.kind === 'image') push([imgShot(tz, tzd, 1.16, 1.04)], 'hook');
    else { var tsh = bestShot([tz], tzd, 1, 'reveal', st, [], r); if (tsh) { tsh.zoomA = 1.14; tsh.zoomB = 1.03; push([tsh], 'hook'); } }
    if (shots.length) { shots[shots.length - 1].teaser = true; hookEnd = tzd; }
  }
  var maxSp = (tpl.key === 'timelapse' ? 4 : base === 'asmr' ? 1 : P.calm ? 2 : 1.8) * Math.max(.6, spdF);
  var rampLv = lvl(E.ramp || 0), rampOK = rampLv > -2 && base !== 'asmr' && tpl.key !== 'timelapse', rampP = (rampLv <= -1 ? .3 : rampLv >= 1 ? .95 : .7) * (P.calm ? .65 : 1);
  var B = Math.max(0, R0 - hookEnd);
  var usable = bodyClips.map(function (c) { return c.kind === 'image' ? 0 : Math.max(.5, (c.dur || 1) - .5); });
  var cap = bodyClips.map(function (c, i) { return c.kind === 'image' ? 3.5 : usable[i] / .85; });
  var want = bodyClips.map(function (c, i) { return c.kind === 'image' ? 2.6 : Math.pow(usable[i], .7); });
  var alloc = bodyClips.map(function () { return 0; }), left = B;
  for (var pass = 0; pass < 6 && left > .05; pass++) {
    var open = alloc.map(function (a, i) { return a < cap[i] - 1e-3; }), ws = 0;
    want.forEach(function (w, i) { if (open[i]) ws += w; });
    if (!ws) break;
    var given = 0;
    alloc = alloc.map(function (a, i) { if (!open[i]) return a; var add = Math.min(cap[i] - a, left * want[i] / ws); given += add; return a + add; });
    left -= given;
  }
  // si no alcanza el material, el resultado final se queda más tiempo en pantalla (nunca se repite nada)
  if (left > .05) { R0 -= left; revLenExtra = left; }
  var tcur = hookEnd;
  var stageLabels = tpl.labels || (plan.lines && plan.lines.length >= bodyClips.length ? plan.lines : null);
  bodyClips.forEach(function (c, ci) {
    var a = tcur, dur = alloc[ci], b = a + dur;
    if (o.musicSync && g.length > 2 && ci < bodyClips.length - 1) { var sb = snap(g, b); if (Math.abs(sb - b) < .35 && sb - a > 1) b = sb; }
    if (ci === bodyClips.length - 1) b = R0;
    tcur = b; dur = b - a; if (dur < .3) return;
    if (c.kind === 'image') { push([imgShot(c, dur, r() < .5 ? 1.03 : 1.09, r() < .5 ? 1.09 : 1.03)], ci === 0 && !hookEnd ? 'hook' : 'process'); }
    else {
      var u = usable[ci], lo = .3, segs = [], ds = [], multi = false, spCap = maxSp;
      // ¿en cuántas tomas se parte este clip? (siempre avanzan en el tiempo, nunca se repite un tramo)
      var cutF2 = { '-2': 2.1, '-1.5': 1.75, '-1': 1.45, '-0.5': 1.2, '0': 1, '0.5': .85, '1': .7, '1.5': .6, '2': .5 }[String(lvl(E.cuts))] || 1;
      if (o.musicSync && g.length > 2 && dur >= 2.6 && lvl(E.cuts) > -2) {
        // con canción: corta al golpe cada pocos tiempos (nunca muy seguido)
        var kb = Math.max(2, Math.round(2.4 * cutF2 / bi)), minL = Math.max(1.6, bi * 2);
        ds = cutsBetween(g, a, b, kb, r, minL);
        // antes del resultado sube la tensión: la última toma se parte a la mitad del ritmo
        if (ci === bodyClips.length - 1 && ds.length && ds[ds.length - 1] >= minL * 2 && R0 > 6 && lvl(E.cuts) >= -1) { var lst = ds.pop(), h1 = Math.max(minL, snap(g, b - lst / 2) - (b - lst)); if (lst - h1 >= minL * .8) { ds.push(h1, lst - h1); } else ds.push(lst); }
        multi = ds.length > 1; spCap = Math.min(maxSp, 1.7);
      } else if (u / dur > maxSp && dur > 9) {
        // clip muy largo para su tiempo: varios tramos que avanzan en el proceso (saltos hacia adelante)
        var m = clamp(Math.round(dur / 5 / cutF2), 2, 6); for (var q0 = 0; q0 < m; q0++) ds.push(dur / m);
        multi = true; spCap = Math.min(maxSp, 1.3);
      }
      if (!ds.length) ds = [dur];
      var regA = lo;
      ds.forEach(function (d, q) {
        var regLen = u * d / dur, sp = clamp(regLen / d, .85, spCap), win = Math.min(d * sp, regLen + .05);
        var wr = '';
        if (!multi) {
          sp = clamp(u / dur > 1 ? 1 : u / dur, .85, maxSp);
          // si sobra material: rampa (rápido → normal en el mejor momento → rápido) en vez de cortar
          if (rampOK && u / dur > 1.3 && d > 1.8 && r() < rampP) { sp = Math.min(u / dur, 1.6 * Math.max(.8, spdF)); wr = 'hero'; }
          win = d * sp;
        } else if (rampOK && sp >= 1.25 && d > 1.6 && r() < rampP) wr = 'hero';
        var md = ci === 0 && q === 0 && !hookEnd ? 'hook' : 'action';
        var cand = candidates(c, win, md, st, used).filter(function (cd) { return cd.start >= regA - .05 && cd.start + win <= regA + regLen + .08; })[0];
        var stt = cand ? cand.start : Math.max(0, Math.min(regA, c.dur - win - .1));
        useShot(used, c, stt, win);
        var cw = cand || windowScore(c, stt, win, 'action', st, null);
        segs.push({ kind: 'video', clip: c, srcStart: Math.max(0, stt), speed: win / d, cx: cw.cx, cy: cw.cy, outDur: d, jump: q > 0, jq: q, wantRamp: wr });
        regA += regLen;
      });
      push(segs, ci === 0 && !hookEnd ? 'hook' : 'process');
      // en el resto de la lista, el primer tramo del primer clip hace de gancho
      if (ci === 0 && !hookEnd) for (var z = 1; z < segs.length; z++) segs[z].role = 'process';
    }
    if (base === 'etapas') { var lbs = stageLabels || defaultStages(bodyClips.length); overlays.push({ type: 'label', text: lbs[ci] || ('PASO ' + (ci + 1)), from: a, to: b, n: ci + 1, of: bodyClips.length }); }
  });
  if (!hookEnd) hookEnd = Math.min(2.6, R0 * .5);

  // ── Resultado: una toma larga y continua (o las fotos con movimiento suave) ──
  var rev = [];
  if (revItems[0].kind === 'image') {
    var each = (T - R0) / revItems.length;
    revItems.forEach(function (p, i) { rev.push(imgShot(p, each, i % 2 ? 1.08 : 1.0, i % 2 ? 1.0 : 1.08)); });
  } else {
    var rc = revItems[0], rd = T - R0, ravail = Math.max(.5, (rc.dur || 1) - .4);
    if (ravail >= rd * .8) {
      // si sobra material, el resultado entra rápido y frena en cámara lenta (rampa de entrada)
      var rsp = Math.max(.8, Math.min(1, ravail / rd)), dec = false;
      if (rampOK && ravail / rd > 1.12) { rsp = Math.min(ravail / rd, 1.3); dec = true; }
      else if (rampOK && rc.fps >= 48) dec = true;
      var rs = bestShot([rc], rd, rsp, 'reveal', st, used, r);
      if (rs) { rs.zoomA = 1.0; rs.zoomB = 1.07; if (dec) rs.wantRamp = 'decel'; rev.push(rs); }
    } else {
      // el clip final es corto: corre completo en cámara lenta suave y luego se queda en el mejor cuadro con un zoom lento
      var part = ravail / .8;
      rev.push({ kind: 'video', clip: rc, srcStart: .2, speed: .8, cx: .5, cy: .5, outDur: part, zoomA: 1.0, zoomB: 1.05 });
      if (rc.still) rev.push({ kind: 'image', clip: { id: rc.id + '_st', el: rc.still, w: rc.still.width, h: rc.still.height, name: rc.name }, outDur: rd - part, cx: .5, cy: .5, zoomA: 1.05, zoomB: 1.14, still: true });
      else rev[0].outDur = rd;
    }
  }
  push(rev, 'reveal');
  if (rev[0] && R0 > 0 && r() < .6) rev[0].flash = true;

  // ── Tiempos y movimiento de cámara (suave; el rebote solo a veces) ──
  var t = 0;
  shots.forEach(function (s, i) {
    s.idx = i; s.outStart = t; s.outEnd = t + s.outDur; t = s.outEnd;
    if (s.jump && s.kind === 'video' && s.zoomA == null) {
      // jump cut: alterna encuadre abierto / cerrado para que el salto se sienta intencional (como editor pro)
      var tight = s.jq % 2 === 1; s.zoomA = tight ? 1.14 : 1.01; s.zoomB = tight ? 1.18 : 1.05;
    }
    if (s.zoomA == null) { var inw = r() < .5; s.zoomA = inw ? 1.02 : 1.07; s.zoomB = inw ? 1.07 : 1.02; }
    if (s.role === 'process' && !s.jump && r() < .1) s.punch = true;
  });
  if (shots.length) shots[shots.length - 1].outEnd = T;
  // ── Rampas de velocidad ──
  var lastProc = null; shots.forEach(function (s) { if (s.role !== 'reveal') lastProc = s; });
  shots.forEach(function (s) {
    if (s.kind !== 'video' || !rampOK) return;
    var mr = minRealFor(s.clip), len = s.outDur * s.speed;
    if (s === lastProc && R0 > 0 && s.outDur > 1.2) { var ra = makeRamp('accel', s.speed, mr, 0, s.outDur); if (ra) { s.ramp = ra; s.rampType = 'accel'; return; } }
    if (s.wantRamp === 'decel') { var rd2 = makeRamp('decel', s.speed, s.clip.fps >= 48 ? .5 : .9, 0, s.outDur); if (rd2) { s.ramp = rd2; s.rampType = 'decel'; } return; }
    if (s.wantRamp === 'hero') { var pk = peakIn(s.clip, s.srcStart, s.srcStart + len, st), pu = (pk - s.srcStart) / Math.max(.1, len); var rh = makeRamp('hero', s.speed, mr, pu, s.outDur); if (rh) { s.ramp = rh; s.rampType = 'hero'; } }
  });

  // ── Textos ──
  var hook = fillVars(plan.hook || tpl.hooks[0]);
  var hookTo = Math.max(voice ? 2.8 : hookEnd, 1.8);
  overlays.push({ type: 'hook', text: hook, from: 0, to: hookTo, y: V.hookY, font: V.hookFont });
  // las etiquetas de etapa no se enciman con el gancho: entran cuando el gancho se va
  for (var oi = overlays.length - 1; oi >= 0; oi--) { var ov = overlays[oi]; if (ov.type !== 'label' || ov.from >= hookTo) continue; ov.from = hookTo + .1; if (ov.to - ov.from < .6) overlays.splice(oi, 1); }
  var lines = (plan.lines || []).filter(Boolean);
  if (base === 'pov' && lines.length) {
    var bodyA = Math.max(hookEnd, 1.8), bodyB = R0, n = Math.min(3, lines.length);
    for (var i = 0; i < n; i++) overlays.push({ type: 'pill', text: lines[i], from: bodyA + (bodyB - bodyA) * i / n, to: bodyA + (bodyB - bodyA) * (i + 1) / n - .1 });
    if (lines[n]) overlays.push({ type: 'pill', text: lines[n], from: R0 + .4, to: T - 1.8 });
  } else if (base === 'asmr' && lines[0] && !voice) {
    overlays.push({ type: 'pill', text: lines[0], from: hookEnd + .3, to: Math.min(R0, hookEnd + 3.5) });
  } else if (base === 'revelacion' && lines[0] && !voice) {
    overlays.push({ type: 'pill', text: lines[0], from: R0 + .5, to: Math.min(T - 1.9, R0 + 3.5) });
  }
  if (base === 'encuesta') overlays.push({ type: 'big', text: plan.question || hook, from: R0 + .3, to: T });
  if (voice) overlays.push({ type: 'subs', words: o.words, offset: o.voiceStart || 0, color: V.subColor });
  if (CFG.marca && base !== 'encuesta') overlays.push({ type: 'cta', text: plan.endText || CFG.cta, from: Math.max(R0 + .5, T - 1.9), to: T });
  overlays.push({ type: 'mark', from: 0, to: T });

  // ── Transiciones: solo entre clips distintos y al entrar al resultado; nunca dentro del resultado ──
  // Cada transición tiene mitad de SALIDA (sobre la toma que se va, en movimiento) y mitad de ENTRADA (sobre la que llega).
  var tl = lvl(E.trans);
  var pool = tl <= -1 || P.calm ? ['dissolve', 'zoom', 'dissolve'] : (V.pool || ['whip', 'zoom', 'dissolve', 'glitch']);
  var impacts = [];
  shots.forEach(function (x, i) {
    x.drift = (r() - .5) * (x.kind === 'image' ? 1.6 : .8); x.rot = (r() - .5) * .012;
    if (i === 0) return;
    var prev = shots[i - 1];
    if (prev.teaser) { x.tr = 'rewind'; x.trDur = .5; return; }
    if (x.jump) { x.tr = tl <= -2 ? 'dissolve' : 'punch'; x.trDur = tl <= -2 ? .2 : .22; return; }
    if (x.role === 'reveal') {
      if (prev.role !== 'reveal') { x.tr = P.calm ? (V.revTr === 'zoom' ? 'zoom' : 'dissolve') : (V.revTr && V.revTr !== 'dissolve' ? V.revTr : r() < .5 ? 'zoom' : 'flash'); x.trDur = x.tr === 'dissolve' ? .45 : .36; if (x.tr !== 'dissolve') impacts.push({ t: x.outStart, a: P.calm ? .5 : 1 }); }
      else { x.tr = 'dissolve'; x.trDur = .5; }
      return;
    }
    if (tl <= -2) { if (prev.clip !== x.clip) { x.tr = 'dissolve'; x.trDur = .3; } return; }
    if (prev.clip !== x.clip) { if (tl > -1 || r() < .5) x.tr = pool[Math.floor(r() * pool.length)]; }
    else if (!P.calm && r() < (tl >= 1 ? .45 : .1) && x.outDur > .8) x.tr = 'whip';
    if (x.tr) x.trDur = Math.min(P.calm ? .42 : x.tr === 'dissolve' ? .32 : .34, x.outDur * .45, prev.outDur * .9);
  });
  // la mitad de salida no puede comerse más de un tercio de la toma anterior
  shots.forEach(function (x, i) {
    if (!x.tr) return;
    var hasOut = TR_OUT.indexOf(x.tr) >= 0, prev = shots[i - 1];
    x.trOut = hasOut ? Math.min(x.trDur * .5, prev ? prev.outDur * .33 : 0) : 0;
    x.trIn = hasOut ? x.trDur * .5 : x.trDur;
  });
  if (hookMode === 'teaser' && shots[0]) impacts.push({ t: 0.02, a: .6 });
  return { T: T, shots: shots, overlays: overlays, reveal: R0, impacts: impacts, grade: V.grade || 'base', beats: V.pulse ? g.filter(function (b) { return b > .3 && b < R0 - .2; }) : [] };
}
function defaultStages(n) {
  var all = ['PLANTILLA', 'LÍNEA', 'SOMBRA', 'COLOR', 'DETALLES'];
  if (n <= 2) return ['LÍNEA', 'COLOR'];
  if (n === 3) return ['PLANTILLA', 'LÍNEA', 'COLOR'];
  if (n === 4) return ['PLANTILLA', 'LÍNEA', 'SOMBRA', 'COLOR'];
  return all.slice(0, n);
}

/* ═══════════════════════ 4 · DIBUJO DE CADA FRAME (efectos y transiciones) ═══════════════════════ */
function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
var FX = null;
function fx() {
  if (FX) return FX;
  FX = { base: mk(W, H), prev: mk(W, H), small: mk(180, 320), small2: mk(180, 320), grain: mk(256, 256), vig: mk(W, H), hasPrev: false, lastShot: null };
  FX.bctx = FX.base.getContext('2d', { alpha: false }); FX.pctx = FX.prev.getContext('2d', { alpha: false });
  FX.sctx = FX.small.getContext('2d'); FX.s2ctx = FX.small2.getContext('2d');
  // grano de película (muy sutil)
  var g = FX.grain.getContext('2d'), id = g.createImageData(256, 256);
  for (var i = 0; i < id.data.length; i += 4) { var v = 128 + (Math.random() - .5) * 90; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0);
  // viñeta + degradado superior para que los textos se lean
  var c = FX.vig.getContext('2d'), rg = c.createRadialGradient(W / 2, H * .45, H * .3, W / 2, H * .5, H * .8);
  rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = rg; c.fillRect(0, 0, W, H);
  var tg = c.createLinearGradient(0, 0, 0, H * .32); tg.addColorStop(0, 'rgba(0,0,0,.4)'); tg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = tg; c.fillRect(0, 0, W, H * .32);
  var bg = c.createLinearGradient(0, H * .55, 0, H); bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = bg; c.fillRect(0, H * .55, W, H * .45);
  return FX;
}
function resetFX() { var f = fx(); f.hasPrev = false; f.lastShot = null; fitCache = {}; }
function drawCover(ctx, src, sw, sh, cx, cy, zoom, dx, dy, rot) {
  if (!sw || !sh) return;
  var sc = Math.max(W / sw, H / sh) * zoom, dw = sw * sc, dh = sh * sc;
  var x = W / 2 - cx * dw + (dx || 0), y = H / 2 - cy * dh + (dy || 0);
  x = clamp(x, W - dw, 0); y = clamp(y, H - dh, 0);
  if (rot) { ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(rot); ctx.translate(-W / 2, -H / 2); ctx.drawImage(src, x, y, dw, dh); ctx.restore(); }
  else ctx.drawImage(src, x, y, dw, dh);
}
// Igual que drawCover pero para cuadros que vienen "acostados" (videos verticales del celular)
function drawCoverRot(ctx, src, sw, sh, deg, cx, cy, zoom, dx, rot, dy) {
  var side = deg === 90 || deg === 270, ew = side ? sh : sw, eh = side ? sw : sh;
  var sc = Math.max(W / ew, H / eh) * zoom, dw = ew * sc, dh = eh * sc;
  var x = clamp(W / 2 - cx * dw + (dx || 0), W - dw, 0), y = clamp(H / 2 - cy * dh + (dy || 0), H - dh, 0);
  ctx.save(); ctx.translate(W / 2, H / 2); if (rot) ctx.rotate(rot); ctx.translate(-W / 2, -H / 2);
  ctx.translate(x + dw / 2, y + dh / 2); ctx.rotate(deg * Math.PI / 180);
  var rw = side ? dh : dw, rh = side ? dw : dh;
  ctx.drawImage(src, -rw / 2, -rh / 2, rw, rh); ctx.restore();
}
function easeOutBack(x) { x = clamp(x, 0, 1); var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
function beatPulse(edl, t) {
  if (!edl.beats) return 0; var p = 0;
  for (var i = 0; i < edl.beats.length; i++) { var d = t - edl.beats[i]; if (d >= 0 && d < .18) p = Math.max(p, 1 - d / .18); if (edl.beats[i] > t) break; }
  return p;
}
// Capa base: el video/foto con movimiento de cámara, color y pulso al ritmo
var useFilter = true, FX_ROT = 0, GRADE = '';
// Color por reel (siempre el mismo de principio a fin; respeta los colores reales del tatuaje)
var GRADES = { base: 'contrast(1.08) saturate(1.15) brightness(1.02)', calido: 'contrast(1.1) saturate(1.16) sepia(.07) brightness(1.02)',
  punch: 'contrast(1.16) saturate(1.1)', suave: 'contrast(1.05) saturate(1.1) brightness(1.03)' };
// Sacudida de cámara en los golpes (entrada del resultado, gancho)
function shakeAt(edl, t) {
  var o = { x: 0, y: 0, r: 0, z: 0 };
  (edl.impacts || []).forEach(function (im) {
    var d = t - im.t; if (d < 0 || d > .5) return;
    var k = Math.pow(1 - d / .5, 2) * (im.a || 1);
    o.x += Math.sin(d * 92) * 26 * k; o.y += Math.cos(d * 71) * 20 * k; o.r += Math.sin(d * 57) * .011 * k; o.z = Math.max(o.z, .07 * k);
  });
  return o;
}
function drawBase(c, edl, s, t, el) {
  c.fillStyle = '#050505'; c.fillRect(0, 0, W, H);
  if (!s) return;
  var p = clamp((t - s.outStart) / Math.max(.01, s.outEnd - s.outStart), 0, 1), z = s.zoomA + (s.zoomB - s.zoomA) * easeInOut(p);
  if (s.punch) z *= 1 + .12 * (1 - easeOut((t - s.outStart) / .3));
  if (s.role === 'hook' && t < .45) z *= 1 + .22 * (1 - easeOut(t / .45));            // arranque: zoom de entrada
  if (s.role === 'process') z *= 1 + .012 * beatPulse(edl, t);                          // pulso leve al ritmo (solo en algunos reels)
  var drift = (s.drift || 0) * (p - .5) * 60, rot = (s.rot || 0) * (p - .5), shk = shakeAt(edl, t);
  if (shk.z) { z *= 1 + shk.z; drift += shk.x; rot += shk.r; }
  var src = el || s.clip.el || s.clip.still, isVF = typeof VideoFrame !== 'undefined' && src instanceof VideoFrame;
  var sw = s.kind === 'image' ? s.clip.w : (src && (isVF ? src.displayWidth : (src.videoWidth || src.width))), sh = s.kind === 'image' ? s.clip.h : (src && (isVF ? src.displayHeight : (src.videoHeight || src.height)));
  if (useFilter) c.filter = GRADE || GRADES.base;
  if (src && isVF && FX_ROT) drawCoverRot(c, src, sw, sh, FX_ROT, s.cx == null ? .5 : clamp(s.cx, .2, .8), s.cy == null ? .5 : clamp(s.cy, .25, .75), z, drift, rot, shk.y);
  else if (src) drawCover(c, src, sw, sh, s.cx == null ? .5 : clamp(s.cx, .2, .8), s.cy == null ? .5 : clamp(s.cy, .25, .75), z, drift, shk.y, rot);
  c.filter = 'none';
}
// Desenfoque barato: reduce y vuelve a agrandar
function blurred(srcCanvas, k) { var f = fx(), sc = f.sctx; sc.drawImage(srcCanvas, 0, 0, 180, 320); if (k > 1) { f.s2ctx.drawImage(f.small, 0, 0, 90, 160); sc.drawImage(f.small2, 0, 0, 90, 160, 0, 0, 180, 320); } return f.small; }
var TR_OUT = ['zoom', 'whip', 'spin', 'flash', 'glitch'];
function tmpC() { var f = fx(); if (!f.tmp) { f.tmp = mk(W, H); f.tctx = f.tmp.getContext('2d'); } return f; }
function drawScaled(ctx, src, z, rot, dx, dy, alpha) {
  ctx.save(); if (alpha != null) ctx.globalAlpha = alpha;
  ctx.translate(W / 2 + (dx || 0), H / 2 + (dy || 0)); if (rot) ctx.rotate(rot); ctx.scale(z, z); ctx.drawImage(src, -W / 2, -H / 2); ctx.restore();
}
// desenfoque de zoom: copias cada vez más grandes promediadas (se siente la velocidad)
function zoomBlur(ctx, src, z, amt, rot) { drawScaled(ctx, src, z, rot); if (amt < .005) return; for (var k = 1; k <= 4; k++) drawScaled(ctx, src, z * (1 + amt * k / 4), rot, 0, 0, 1 / (k + 1)); }
// desenfoque de movimiento horizontal (barrido)
function motionBlur(ctx, src, dx, spread) {
  ctx.drawImage(blurred(src, 1), 0, 0, 180, 320, 0, 0, W, H);
  for (var k = 0; k < 5; k++) { ctx.save(); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(src, dx + spread * k / 4, 0); ctx.restore(); }
}
function spinBlur(ctx, src, ang, z) {
  ctx.drawImage(blurred(src, 2), 0, 0, 180, 320, 0, 0, W, H);
  for (var k = 0; k < 4; k++) drawScaled(ctx, src, z, ang - ang * .18 * k, 0, 0, 1 / (k + 1));
}
// separación de colores RGB (golpe / glitch)
function rgbSplit(ctx, src, amt) {
  var f = tmpC(), tc = f.tctx;
  ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
  [['#ff0000', -amt, 0], ['#00ff00', 0, 0], ['#0000ff', amt, amt * .3]].forEach(function (c) {
    tc.globalCompositeOperation = 'source-over'; tc.drawImage(src, 0, 0); tc.globalCompositeOperation = 'multiply'; tc.fillStyle = c[0]; tc.fillRect(0, 0, W, H);
    ctx.drawImage(f.tmp, c[1], c[2]);
  });
  tc.globalCompositeOperation = 'source-over'; ctx.restore();
}
function glitchStrips(ctx, src, k, seed) {
  var strips = 11, h = H / strips, r = rng(seed);
  for (var i = 0; i < strips; i++) if (r() < .5) { var dx = (r() - .5) * 160 * k; ctx.drawImage(src, 0, i * h, W, h, dx, i * h, W, h); }
}
// Mitad de ENTRADA: efecto sobre la toma que llega (B, en movimiento). A = último cuadro de la anterior (solo para disolvencia)
function trIn(ctx, type, p, A, B) {
  var q = 1 - easeOut(p);
  ctx.save();
  if (type === 'dissolve') { ctx.drawImage(A, 0, 0); ctx.globalAlpha = easeInOut(p); ctx.drawImage(B, 0, 0); }
  else if (type === 'zoom') { zoomBlur(ctx, B, 1 + .42 * q, .1 * q); ctx.globalAlpha = q * .55; ctx.drawImage(blurred(B, 2), 0, 0, W, H); }
  else if (type === 'whip') motionBlur(ctx, B, W * .6 * q, 240 * q);
  else if (type === 'spin') spinBlur(ctx, B, -.3 * q, 1 + .5 * q);
  else if (type === 'flash') { ctx.drawImage(B, 0, 0); ctx.globalAlpha = q * .95; ctx.fillStyle = '#fff6e8'; ctx.fillRect(0, 0, W, H); }
  else if (type === 'glitch') { if (p < .65) { rgbSplit(ctx, B, 36 * q); glitchStrips(ctx, B, q, Math.floor(p * 24) + 3); } else ctx.drawImage(B, 0, 0); }
  else if (type === 'punch') { drawScaled(ctx, B, 1 + .09 * q, 0); }
  else if (type === 'rewind') {
    // "rebobinado" del gancho al inicio del proceso
    rgbSplit(ctx, B, 44 * q); glitchStrips(ctx, B, q * 1.2, Math.floor(p * 30) + 11);
    ctx.globalAlpha = .28 * q; ctx.fillStyle = '#000'; for (var y = 0; y < H; y += 12) ctx.fillRect(0, y, W, 4);
    if (p < .18) { ctx.globalAlpha = (1 - p / .18) * .8; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
  } else ctx.drawImage(B, 0, 0);
  ctx.restore();
}
// Mitad de SALIDA: efecto sobre la toma que se va (A, sigue en movimiento, no se congela)
function trOut(ctx, type, p, A) {
  var e = easeIn(p);
  ctx.save();
  if (type === 'zoom') { zoomBlur(ctx, A, 1 + .45 * e, .12 * e); ctx.globalAlpha = e * .55; ctx.drawImage(blurred(A, 2), 0, 0, W, H); }
  else if (type === 'whip') motionBlur(ctx, A, -W * .6 * e, 240 * e);
  else if (type === 'spin') spinBlur(ctx, A, .3 * e, 1 + .5 * e);
  else if (type === 'flash') { ctx.drawImage(A, 0, 0); ctx.globalAlpha = e * .92; ctx.fillStyle = '#fff6e8'; ctx.fillRect(0, 0, W, H); }
  else if (type === 'glitch') { if (p > .35) { rgbSplit(ctx, A, 30 * e); glitchStrips(ctx, A, e, Math.floor(p * 24) + 5); } else ctx.drawImage(A, 0, 0); }
  else ctx.drawImage(A, 0, 0);
  ctx.restore();
}
function easeIn(x) { x = clamp(x, 0, 1); return x * x * x; }
function drawFrame(ctx, edl, t, srcEl) {
  var f = fx(), s = shotAt(edl, t);
  if (s !== f.lastShot) {
    // cambio de toma: guarda el último cuadro para la transición
    if (f.lastShot) { f.pctx.drawImage(f.base, 0, 0); f.hasPrev = true; }
    f.lastShot = s;
  }
  drawBase(f.bctx, edl, s, t, srcEl);
  var li = s ? t - s.outStart : 0, lo = s ? s.outEnd - t : 1, nx = s && s.idx != null ? edl.shots[s.idx + 1] : null;
  var tin = s && s.tr ? (s.trIn != null ? s.trIn : (s.trDur || .26)) : 0;
  if (s && s.tr && li < tin && (s.tr !== 'dissolve' || f.hasPrev)) trIn(ctx, s.tr, li / tin, f.prev, f.base);
  else if (nx && nx.tr && nx.trOut > 0 && lo < nx.trOut) trOut(ctx, nx.tr, clamp(1 - lo / nx.trOut, 0, 1), f.base);
  else ctx.drawImage(f.base, 0, 0);
  ctx.drawImage(f.vig, 0, 0);
  // destello de luz dorado/rojo y brillo al revelar el resultado
  if (s && s.role === 'reveal') {
    var lt = t - s.outStart;
    if (lt < 1.4) {
      var a = Math.sin(clamp(lt / 1.4, 0, 1) * Math.PI) * .55, gx = W * (-.2 + 1.4 * lt / 1.4);
      var lg = ctx.createRadialGradient(gx, H * .35, 20, gx, H * .35, W * .9);
      lg.addColorStop(0, 'rgba(255,190,90,' + a + ')'); lg.addColorStop(.45, 'rgba(204,40,0,' + a * .45 + ')'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    var sp = (lt - .5) / 1.1;
    if (sp > 0 && sp < 1) {
      ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.translate(W * (-.4 + 1.8 * sp), 0); ctx.rotate(.35);
      var sg = ctx.createLinearGradient(-140, 0, 140, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(255,255,255,.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(-140, -H, 280, H * 3); ctx.restore();
    }
  }
  if (s && s.flash) { var fa = .9 * (1 - (t - s.outStart) / .32); if (fa > 0) { ctx.fillStyle = 'rgba(255,248,235,' + fa + ')'; ctx.fillRect(0, 0, W, H); } }
  // grano
  ctx.save(); ctx.globalAlpha = .06; ctx.globalCompositeOperation = 'overlay';
  var gx2 = (Math.random() * 256) | 0, gy2 = (Math.random() * 256) | 0; ctx.translate(-gx2, -gy2);
  if (!f.gpat || f.gctx !== ctx) { f.gpat = ctx.createPattern(f.grain, 'repeat'); f.gctx = ctx; }
  ctx.fillStyle = f.gpat; ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
  drawOverlays(ctx, edl, t);
}

// ── Textos ──
function tokens(text) {
  var out = [], parts = String(text || '').split(/(\*[^*]+\*)/);
  parts.forEach(function (p) {
    if (!p) return; var em = /^\*.*\*$/.test(p); p = em ? p.slice(1, -1) : p;
    p.split(/\s+/).forEach(function (w) { if (w) out.push({ w: w, em: em }); });
  });
  return out;
}
function layoutLines(ctx, toks, maxW) {
  var lines = [], cur = [], cw = 0, sp = ctx.measureText(' ').width;
  toks.forEach(function (t) {
    var w = ctx.measureText(t.w).width;
    if (cur.length && cw + sp + w > maxW) { lines.push({ t: cur, w: cw }); cur = []; cw = 0; }
    cur.push({ w: t.w, em: t.em, width: w }); cw += (cur.length > 1 ? sp : 0) + w;
  });
  if (cur.length) lines.push({ t: cur, w: cw });
  return lines;
}
function fitText(ctx, text, fontFn, start, min, maxW, maxLines, upper) {
  var toks = tokens(upper ? String(text).toUpperCase() : text), size = start, lines;
  for (; size >= min; size -= 6) { ctx.font = fontFn(size); lines = layoutLines(ctx, toks, maxW); if (lines.length <= maxLines) break; }
  return { size: size, lines: lines };
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
// Bloque de texto animado palabra por palabra; las palabras *clave* van en caja dorada
function drawAnimatedBlock(ctx, fit, fontFn, cy, lt, opt) {
  opt = opt || {}; ctx.font = fontFn(fit.size); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  var lh = fit.size * (opt.lh || 1.04), top = cy - (fit.lines.length - 1) * lh / 2, sp = ctx.measureText(' ').width, k = 0, stagger = opt.stagger == null ? .07 : opt.stagger;
  fit.lines.forEach(function (ln, i) {
    var x = W / 2 - ln.w / 2, y = top + i * lh;
    ln.t.forEach(function (tk) {
      var wt = lt - k * stagger; k++;
      if (wt < 0) { x += tk.width + sp; return; }
      var a = clamp(wt / .12, 0, 1), sc = easeOutBack(clamp(wt / .28, 0, 1)) * .25 + .75;
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(x + tk.width / 2, y + (1 - easeOut(wt / .25)) * fit.size * .25); ctx.scale(sc, sc);
      if (tk.em && opt.box !== false) {
        var pad = fit.size * .12; ctx.fillStyle = GOLD; roundRect(ctx, -tk.width / 2 - pad, -fit.size * .5, tk.width + pad * 2, fit.size * 1.0, fit.size * .14); ctx.fill();
        ctx.fillStyle = '#0a0a0a'; ctx.fillText(tk.w, -tk.width / 2, fit.size * .03);
      } else {
        if (opt.stroke) { ctx.lineWidth = fit.size * opt.stroke; ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.strokeText(tk.w, -tk.width / 2, 0); }
        ctx.fillStyle = tk.em ? GOLD : (opt.color || '#fff'); ctx.fillText(tk.w, -tk.width / 2, 0);
      }
      ctx.restore(); x += tk.width + sp;
    });
  });
}
var BEBAS = function (s) { return s + 'px "Bebas Neue", Impact, sans-serif'; };
var MONT = function (s) { return '900 ' + s + 'px Montserrat, "DM Sans", Arial, sans-serif'; };
var MONT8 = function (s) { return '800 ' + s + 'px Montserrat, "DM Sans", Arial, sans-serif'; };
var fitCache = {};
function cachedFit(ctx, key, fn) { if (!fitCache[key]) fitCache[key] = fn(); return fitCache[key]; }
function drawOverlays(ctx, edl, t) {
  edl.overlays.forEach(function (o) {
    if (o.type === 'subs') return drawSubs(ctx, o, t);
    if (t < o.from || t > o.to) return;
    var lt = t - o.from, out = clamp((o.to - t) / .18, 0, 1);
    ctx.save(); ctx.globalAlpha = out;
    if (o.type === 'hook') {
      var FF = o.font === 'mont' ? MONT : BEBAS;
      var f = cachedFit(ctx, 'h' + o.font + o.text, function () { return fitText(ctx, o.text, FF, o.font === 'mont' ? 104 : 156, 64, W * .84, 3, true); });
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 26;
      drawAnimatedBlock(ctx, f, FF, H * (o.y || .2), lt + .05, { stroke: .11, lh: 1.04, stagger: .06 });
    } else if (o.type === 'big') {
      var fb = cachedFit(ctx, 'b' + o.text, function () { return fitText(ctx, o.text, BEBAS, 196, 100, W * .84, 3, true); });
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30; drawAnimatedBlock(ctx, fb, BEBAS, H * .42, lt, { stroke: .1, stagger: .09 });
    } else if (o.type === 'pill' || o.type === 'label') {
      var txt = o.type === 'label' ? o.text.toUpperCase() : o.text;
      var fp = cachedFit(ctx, 'p' + txt, function () { return fitText(ctx, txt, MONT8, 56, 34, W * .76, 3, false); });
      ctx.font = MONT8(fp.size);
      var lh = fp.size * 1.22, bw = Math.max.apply(null, fp.lines.map(function (l) { return l.w; })) + 70, bh = fp.lines.length * lh + 44, cy = o.type === 'label' ? H * .3 : H * .36;
      var e = easeOutBack(clamp(lt / .35, 0, 1)), sy = (1 - easeOut(lt / .3)) * 60;
      ctx.globalAlpha *= clamp(lt / .15, 0, 1);
      ctx.translate(W / 2, cy + sy); ctx.scale(.85 + .15 * e, .85 + .15 * e); ctx.translate(-W / 2, -cy);
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 30;
      ctx.fillStyle = 'rgba(10,10,10,.78)'; roundRect(ctx, W / 2 - bw / 2, cy - bh / 2, bw, bh, 28); ctx.fill(); ctx.shadowBlur = 0;
      if (o.type === 'label') { ctx.fillStyle = GOLD; roundRect(ctx, W / 2 - bw / 2, cy - bh / 2, 12, bh, 6); ctx.fill(); }
      drawAnimatedBlock(ctx, fp, MONT8, cy, lt, { lh: 1.22, stagger: .03, box: false });
      if (o.type === 'label' && o.of > 1) {
        for (var i = 0; i < o.of; i++) { ctx.fillStyle = i < o.n ? GOLD : 'rgba(255,255,255,.3)'; roundRect(ctx, W / 2 - o.of * 26 + i * 52 + 6, cy + bh / 2 + 22, 40, 8, 4); ctx.fill(); }
      }
    } else if (o.type === 'cta') {
      var fc = cachedFit(ctx, 'c' + o.text, function () { return fitText(ctx, o.text, BEBAS, 116, 70, W * .8, 2, true); });
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 24;
      drawAnimatedBlock(ctx, fc, BEBAS, H * .2, lt, { stroke: .1, stagger: .05 });
      if (CFG.showHandle && CFG.handle) {
        ctx.shadowBlur = 0; ctx.globalAlpha *= clamp((lt - .3) / .25, 0, 1); ctx.font = MONT8(48); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        var hw = ctx.measureText(CFG.handle).width + 48, hy = H * .2 + fc.lines.length * fc.size * .55 + 62;
        ctx.fillStyle = GOLD; roundRect(ctx, W / 2 - hw / 2, hy - 38, hw, 76, 38); ctx.fill(); ctx.fillStyle = '#0a0a0a'; ctx.fillText(CFG.handle, W / 2, hy + 2);
      }
    } else if (o.type === 'mark' && CFG.showHandle && CFG.handle) {
      ctx.globalAlpha *= .6; ctx.font = MONT8(32); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 8; ctx.fillText(CFG.handle, W / 2, H * .815);
    }
    ctx.restore();
  });
}
// Subtítulos karaoke: la palabra que suena salta y se ilumina en dorado
function subGroups(words) {
  var g = [], cur = [];
  words.forEach(function (w, i) {
    cur.push(w);
    var endP = /[.,!?;:…]$/.test(w.w), next = words[i + 1];
    if (cur.length >= 3 || endP || (cur.length >= 2 && w.w.length > 7) || !next || next.start - w.end > .35) { g.push(cur); cur = []; }
  });
  return g;
}
function drawSubs(ctx, o, t) {
  if (!o.groups) o.groups = subGroups(o.words);
  var tt = t - o.offset, grp = null;
  for (var i = 0; i < o.groups.length; i++) { var G = o.groups[i], a = G[0].start, b = G[G.length - 1].end + .12; if (tt >= a - .04 && tt <= b) { grp = G; break; } }
  if (!grp) return;
  var text = grp.map(function (w) { return w.w; }).join(' ').toUpperCase(), key = 's' + text;
  var f = cachedFit(ctx, key, function () { return fitText(ctx, text, MONT, 80, 52, W * .82, 2, false); });
  ctx.save(); ctx.font = MONT(f.size); ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  var lh = f.size * 1.14, cy = H * .63, top = cy - (f.lines.length - 1) * lh / 2, sp = ctx.measureText(' ').width, wi = 0;
  var pop = .86 + .14 * easeOutBack(clamp((tt - grp[0].start) / .16, 0, 1));
  ctx.translate(W / 2, cy); ctx.scale(pop, pop); ctx.translate(-W / 2, -cy);
  f.lines.forEach(function (ln, li) {
    var x = W / 2 - ln.w / 2, y = top + li * lh;
    ln.t.forEach(function (tk) {
      var w = grp[wi++] || grp[grp.length - 1], on = tt >= w.start && tt < w.end + .06, ws = on ? 1 + .12 * (1 - easeOut((tt - w.start) / .18)) : 1;
      ctx.save(); ctx.translate(x + tk.width / 2, y); ctx.scale(ws, ws);
      ctx.lineWidth = f.size * .22; ctx.strokeStyle = '#000'; ctx.strokeText(tk.w, -tk.width / 2, 0);
      ctx.fillStyle = on ? (o.color || GOLD) : '#fff'; ctx.fillText(tk.w, -tk.width / 2, 0); ctx.restore();
      x += tk.width + sp;
    });
  });
  ctx.restore();
}
function shotAt(edl, t) { var s = edl.shots; for (var i = 0; i < s.length; i++) if (t < s[i].outEnd) return s[i]; return s[s.length - 1]; }

/* ═══════════════════════ 5 · AUDIO: voz, beat y mezcla ═══════════════════════ */
var decodeCtx = null;
function decode(ab) {
  if (!decodeCtx) decodeCtx = new OfflineAudioContext(1, 1, SR);
  return new Promise(function (res, rej) { decodeCtx.decodeAudioData(ab.slice(0), res, rej); });
}
// Voz gratis que corre DENTRO del celular (Piper, español de México). Sin cuentas ni ventanas.
// La primera vez descarga la voz (~60 MB) y queda guardada en el teléfono.
// ── VOZ ──
// 1) Voz NATURAL gratis: Gemini TTS (con tu llave gratis de Google AI Studio, sin ventanas).
// 2) ElevenLabs con tu llave.  3) Voz básica dentro del celular (Piper), sin internet después de la 1a vez.
var GEM_VOICES = { hombre: 'Puck', mujer: 'Zephyr' };
function geminiKey() {
  if (CFG.geminiKey) return CFG.geminiKey;
  try { var c = window.INKAI && window.INKAI.getCfg && window.INKAI.getCfg(); return (c && c.keys && c.keys.gemini) || ''; } catch (e) { return ''; }
}
function pcmToWav(bytes, rate) {
  var ab = new ArrayBuffer(44 + bytes.length), v = new DataView(ab), u = new Uint8Array(ab);
  function str(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes.length, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, bytes.length, true); u.set(bytes, 44);
  return ab;
}
async function geminiTTS(text) {
  var key = geminiKey(); if (!key) throw new Error('Sin llave de Gemini');
  var voice = GEM_VOICES[CFG.genero] || 'Puck', models = ['gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts'], last = null;
  var prompt = (CFG.genero === 'mujer' ? 'Say this in natural Mexican Spanish, warm, confident and engaging' : 'Say this in natural Mexican Spanish, warm, confident and energetic')
    + ', like a tattoo artist telling a story in an Instagram reel. Lively pace, natural pauses, not robotic:\n\n' + text;
  for (var i = 0; i < models.length; i++) {
    try {
      var r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent', {
        method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } })
      });
      if (!r.ok) { var et = ''; try { et = (await r.json()).error.message; } catch (e) {} throw new Error('Gemini ' + r.status + (et ? ': ' + et.slice(0, 120) : '')); }
      var j = await r.json(), part = null;
      ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).forEach(function (p) { if (p.inlineData && !part) part = p.inlineData; });
      if (!part) throw new Error('Gemini no devolvió audio');
      var bin = atob(part.data), u = new Uint8Array(bin.length); for (var k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
      var mime = String(part.mimeType || ''), rate = +((mime.match(/rate=(\d+)/) || [])[1] || 24000);
      return /wav/i.test(mime) ? u.buffer : pcmToWav(u, rate);
    } catch (e) { last = e; }
  }
  throw last;
}
var piperS = {};
function piperSession(onp) {
  var vid = CFG.genero === 'mujer' ? 'es_ES-sharvard-medium' : 'es_MX-claude-high';
  if (piperS[vid]) return piperS[vid];
  piperS[vid] = import(new URL('vendor/piper/piper-tts-web.js', location.href).href).then(function (m) {
    m.TtsSession._instance = null;
    return m.TtsSession.create({ voiceId: vid, progress: function (p) { if (onp && p && p.total) onp('Descargando la voz básica (solo la primera vez) · ' + Math.round(p.loaded / p.total * 100) + '%'); } });
  }).then(function (ses) { if (vid === 'es_ES-sharvard-medium') ses.speakerId = 1; return ses; }).catch(function (e) { piperS[vid] = null; throw e; });
  return piperS[vid];
}
var VOICES = { hombre: { eleven: 'pNInz6obpgDQGcFmaJgB' }, mujer: { eleven: 'EXAVITQu4vr4xnSDxMaL' } };
var stP = null;
function supertonic() { if (!stP) stP = import(new URL('vendor/supertonic/supertonic-es.js', location.href).href).catch(function (e) { stP = null; throw e; }); return stP; }
function floatToWav(f, rate) {
  var b = new Uint8Array(f.length * 2), v = new DataView(b.buffer);
  for (var i = 0; i < f.length; i++) { var x = clamp(f[i], -1, 1); v.setInt16(i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return pcmToWav(b, rate);
}
function ttsChain(onp) {
  var v = VOICES[CFG.genero] || VOICES.hombre, list = [];
  if (geminiKey()) list.push({ id: 'gemini', name: 'Voz natural (Gemini)', whole: true, fn: geminiTTS });
  if (CFG.elevenKey) list.push({ id: 'mine', name: 'ElevenLabs', fn: function (tx) { return elevenDirect(tx, v.eleven); } });
  list.push({ id: 'supertonic', name: 'Voz natural', fn: function (tx) {
    return supertonic().then(function (M) { return M.speak(tx, { sid: M.VOICES[CFG.genero] != null ? M.VOICES[CFG.genero] : M.VOICES.hombre, speed: 1.05, steps: 8, onProgress: onp }); })
      .then(function (r) { return { ab: floatToWav(r.pcm, r.rate) }; });
  } });
  list.push({ id: 'piper', name: 'Voz básica', fn: function (tx) {
    return piperSession(onp).then(function (ses) { if (onp) onp('Generando la voz…'); return ses.predict(tx); }).then(function (blob) { return blob.arrayBuffer(); }).then(function (ab) { return { ab: ab }; });
  } });
  return list;
}
// Reparte las palabras sobre el audio completo usando las pausas reales entre frases
function alignWhole(buf, text) {
  var sents = String(text).replace(/\s+/g, ' ').trim().match(/[^.!?…;:]+[.!?…;:]*/g) || [text];
  sents = sents.map(function (x) { return x.trim(); }).filter(Boolean);
  var d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.floor(sr * .02), n = Math.floor(d.length / win), en = new Float32Array(n);
  for (var i = 0; i < n; i++) { var s2 = 0; for (var k = i * win; k < (i + 1) * win; k++) s2 += d[k] * d[k]; en[i] = Math.sqrt(s2 / win); }
  var thr = Math.max(.01, pct(Array.prototype.slice.call(en), .5) * .25), a = 0, b = n - 1;
  while (a < n && en[a] < thr) a++; while (b > a && en[b] < thr) b--;
  var gaps = [], run = 0;
  for (var g = a; g <= b; g++) { if (en[g] < thr) run++; else { if (run >= 8) gaps.push((g - run / 2) * win / sr); run = 0; } }
  var A = a * win / sr, B = (b + 1) * win / sr, tot = sents.reduce(function (x, y) { return x + y.length; }, 0), acc = 0, bounds = [A];
  for (var si = 0; si < sents.length - 1; si++) {
    acc += sents[si].length; var guess = A + (B - A) * acc / tot, best = guess, bd = .7;
    gaps.forEach(function (gp) { var dd = Math.abs(gp - guess); if (dd < bd && gp > bounds[bounds.length - 1] + .3) { bd = dd; best = gp; } });
    bounds.push(best);
  }
  bounds.push(B);
  var words = [];
  sents.forEach(function (st, i) { estimateWords(st, bounds[i] + (i ? .05 : 0), bounds[i + 1] - .04).forEach(function (w) { words.push(w); }); });
  return words;
}
function elevenDirect(text, voice) {
  return fetch('https://api.elevenlabs.io/v1/text-to-speech/' + voice + '/with-timestamps', {
    method: 'POST', headers: { 'xi-api-key': CFG.elevenKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: .42, similarity_boost: .8, style: .35, use_speaker_boost: true } })
  }).then(function (r) { if (!r.ok) throw new Error('ElevenLabs ' + r.status); return r.json(); }).then(function (j) {
    var bin = atob(j.audio_base64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    var al = j.alignment || j.normalized_alignment, words = [];
    if (al && al.characters) {
      var cur = '', a = null, b = 0;
      al.characters.forEach(function (ch, k) {
        if (/\s/.test(ch)) { if (cur) words.push({ w: cur, start: a, end: b }); cur = ''; a = null; }
        else { if (a == null) a = al.character_start_times_seconds[k]; cur += ch; b = al.character_end_times_seconds[k]; }
      });
      if (cur) words.push({ w: cur, start: a, end: b });
    }
    return { ab: u.buffer, words: words };
  });
}
function speechBounds(buf) {
  var d = buf.getChannelData(0), win = Math.floor(buf.sampleRate * .01), a = 0, b = d.length;
  function rmsAt(i) { var s = 0; for (var k = i; k < Math.min(d.length, i + win); k++) s += d[k] * d[k]; return Math.sqrt(s / win); }
  for (var i = 0; i < d.length; i += win) if (rmsAt(i) > .02) { a = i; break; }
  for (var j = d.length - win; j > 0; j -= win) if (rmsAt(j) > .02) { b = j + win; break; }
  return { a: a / buf.sampleRate, b: Math.max(a + win, b) / buf.sampleRate };
}
function estimateWords(text, a, b) {
  var ws = text.split(/\s+/).filter(Boolean), wt = ws.map(function (w) { return w.replace(/[^\wáéíóúñü]/gi, '').length + 1.6 + (/[.,!?;:…]$/.test(w) ? 1.5 : 0); });
  var tot = wt.reduce(function (x, y) { return x + y; }, 0), t = a, out = [];
  ws.forEach(function (w, i) { var d = (b - a) * wt[i] / tot; out.push({ w: w, start: t, end: t + d * .92 }); t += d; });
  return out;
}
function splitSentences(text) {
  var s = String(text || '').replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]*/g) || [];
  var out = []; s.forEach(function (x) { x = x.trim(); if (!x) return; if (out.length && (out[out.length - 1].length < 25)) out[out.length - 1] += ' ' + x; else out.push(x); });
  return out;
}
async function narrate(text, onp) {
  var parts = splitSentences(text); if (!parts.length) return null;
  var chain = ttsChain(onp), lastErr = null;
  for (var c = 0; c < chain.length; c++) {
    try {
      if (chain[c].whole) {
        if (onp) onp('Grabando la voz natural…');
        var wab = await withTimeout(chain[c].fn(text), 90000, 'La voz tardó demasiado');
        var wb = await decode(wab);
        return { buffer: wb, words: alignWhole(wb, text), engine: chain[c].name, dur: wb.duration };
      }
      var bufs = [];
      for (var i = 0; i < parts.length; i++) {
        if (onp) onp('Voz: ' + chain[c].name + ' · frase ' + (i + 1) + '/' + parts.length);
        var r = await withTimeout(chain[c].fn(parts[i]), i === 0 ? 900000 : 120000, 'La voz tardó demasiado');
        var buf = await decode(r.ab);
        bufs.push({ buf: buf, words: r.words && r.words.length ? r.words : null, text: parts[i] });
      }
      // une las frases con una pausa natural y calcula el tiempo de cada palabra
      var gap = .16, total = 0; bufs.forEach(function (x) { total += x.buf.duration + gap; });
      var out = new AudioBuffer({ length: Math.ceil(total * SR), numberOfChannels: 1, sampleRate: SR }), words = [], t = 0;
      bufs.forEach(function (x) {
        var src = x.buf.getChannelData(0), dst = out.getChannelData(0), off = Math.floor(t * SR);
        for (var k = 0; k < src.length && off + k < dst.length; k++) dst[off + k] = src[k];
        var ws = x.words || (function () { var bd = speechBounds(x.buf); return estimateWords(x.text, bd.a, bd.b); })();
        ws.forEach(function (w) { words.push({ w: w.w, start: w.start + t, end: w.end + t }); });
        t += x.buf.duration + gap;
      });
      return { buffer: out, words: words, engine: chain[c].name, dur: t - gap };
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('No hubo voz disponible');
}
var noiseBuf = null;
function noise(oc) {
  if (noiseBuf && noiseBuf.sampleRate === oc.sampleRate) return noiseBuf;
  noiseBuf = oc.createBuffer(1, oc.sampleRate * 2, oc.sampleRate); var d = noiseBuf.getChannelData(0);
  for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return noiseBuf;
}
// Estilos de música INKBOT (todos sintetizados aquí: libres de derechos). taiko = japonés original
var BEAT_STYLES = { taiko: 'Taiko japonés', phonk: 'Phonk', trap: 'Trap japonés', lofi: 'Lo-fi', drill: 'Drill oscuro' };
function beatStyleFor(tpl, seed) {
  var base = tpl && (tpl.base || tpl.key), calm = ['narrado', 'significado', 'asmr', 'marca'].indexOf(base) >= 0;
  var pool = calm ? ['lofi', 'lofi', 'taiko'] : base === 'revelacion' || base === 'timelapse' ? ['phonk', 'trap', 'taiko', 'drill'] : ['trap', 'taiko', 'phonk'];
  return pool[Math.floor(((seed || Math.random()) % 1) * pool.length)];
}
function makeBeat(oc, dest, bpm, T, R, hookEnd, style) {
  if (style && style !== 'taiko' && BEAT_STYLES[style]) return makeBeat2(oc, dest, bpm, T, R, hookEnd, style);
  return makeTaiko(oc, dest, bpm, T, R, hookEnd);
}
function makeBeat2(oc, dest, bpm, T, R, hookEnd, style) {
  var bi = 60 / bpm, st = bi / 4, nb = noise(oc), seed = rng(bpm * 13 + Math.round(T) + style.length);
  var minor = [196, 233.08, 261.63, 293.66, 311.13, 392, 466.16, 523.25], hira = [220, 246.94, 261.63, 329.63, 349.23, 440, 493.88, 523.25];
  var bus = oc.createGain(); bus.gain.value = 1; var lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = style === 'lofi' ? 3200 : 16000; bus.connect(lp); lp.connect(dest);
  function sat(amt) { var ws = oc.createWaveShaper(), n = 1024, c = new Float32Array(n); for (var i = 0; i < n; i++) { var x = i * 2 / n - 1; c[i] = Math.tanh(x * amt); } ws.curve = c; return ws; }
  function e(g, t, v, a, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d); }
  function kick(t, v) { var o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); e(g, t, v, .004, .32); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .35); }
  function b808(t, f, dur, v, glide) { var o = oc.createOscillator(), g = oc.createGain(), w = sat(style === 'phonk' || style === 'drill' ? 3.5 : 2); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + .05); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur * .8); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .01); g.gain.setValueAtTime(v, t + dur * .6); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(w); w.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + .02); }
  function nz(t, type, f, dur, v, q) { var sN = oc.createBufferSource(), fl = oc.createBiquadFilter(), g = oc.createGain(); sN.buffer = nb; fl.type = type; fl.frequency.value = f; fl.Q.value = q || .8; e(g, t, v, .002, dur); sN.connect(fl); fl.connect(g); g.connect(bus); sN.start(t, Math.random()); sN.stop(t + dur + .02); }
  function snare(t, v) { nz(t, 'bandpass', style === 'lofi' ? 1400 : 2200, style === 'lofi' ? .18 : .22, v, .9); var o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + .08); e(g, t, v * .45, .002, .12); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .14); }
  function hat(t, v) { nz(t, 'highpass', 8000, .035, v, .7); }
  function bell(t, f, v) { [1, 1.48].forEach(function (m) { var o = oc.createOscillator(), g = oc.createGain(), bp = oc.createBiquadFilter(); o.type = 'square'; o.frequency.value = f * m; bp.type = 'bandpass'; bp.frequency.value = f * 1.6; bp.Q.value = 2; e(g, t, v * (m === 1 ? 1 : .6), .002, .28); o.connect(bp); bp.connect(g); g.connect(bus); o.start(t); o.stop(t + .3); }); }
  function pluck(t, f, v) { var o = oc.createOscillator(), g = oc.createGain(), fl = oc.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 6, t); fl.frequency.exponentialRampToValueAtTime(f * 1.2, t + .25); e(g, t, v, .003, .5); o.connect(fl); fl.connect(g); g.connect(bus); o.start(t); o.stop(t + .55); }
  function keys(t, fs, dur, v) { fs.forEach(function (f) { var o = oc.createOscillator(), o2 = oc.createOscillator(), g = oc.createGain(); o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.003; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); o2.connect(g); g.connect(bus); o.start(t); o2.start(t); o.stop(t + dur + .02); o2.stop(t + dur + .02); }); }
  var root = style === 'lofi' ? 110 : 49, prog = [0, 0, 3, 5], chords = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [196, 246.94, 293.66, 349.23], [164.81, 207.65, 246.94, 329.63]];
  var mel = [], scale = style === 'trap' || style === 'taiko' ? hira : minor; for (var m = 0; m < 16; m++) mel.push(seed() < .55 ? scale[Math.floor(seed() * scale.length)] : 0);
  if (style === 'lofi') { var cr = oc.createBufferSource(), cg = oc.createGain(), cf = oc.createBiquadFilter(); cr.buffer = nb; cr.loop = true; cf.type = 'highpass'; cf.frequency.value = 5000; cg.gain.value = .025; cr.connect(cf); cf.connect(cg); cg.connect(dest); cr.start(0); cr.stop(T); }
  for (var b = 0, t = 0; t < T; b++, t = b * bi) {
    var intro = t < hookEnd, beforeR = R > 0 && t >= R - bi * .99 && t < R, afterR = R > 0 && t >= R, bar = Math.floor(b / 4), inBar = b % 4;
    if (beforeR) continue;
    if (style === 'lofi') {
      if (inBar === 0 || (inBar === 2 && seed() < .5)) kick(t, .5); if (inBar === 1 || inBar === 3) snare(t + .02, .22);
      hat(t + bi / 2 + .015, .06); if (inBar === 0) keys(t, chords[bar % 4], bi * 3.8, .05);
      continue;
    }
    // phonk / trap / drill: 808 en el 1, clap en el 3, hats en 8vos o 16vos con redobles
    if (inBar === 0 || (inBar === 2 && style !== 'drill' && seed() < .4) || (afterR && inBar === 2)) b808(t, root * (prog[bar % 4] ? Math.pow(2, prog[bar % 4] / 12) : 1), bi * 1.6, intro ? .45 : .7, style === 'trap' && seed() < .3 ? root * .75 : 0);
    if (!intro && inBar === 2) snare(t, .5);
    if (!intro || style === 'drill') for (var h = 0; h < 4; h++) { var roll = style !== 'phonk' && inBar === 3 && seed() < .35; if (h % 2 === 0 || roll || style === 'trap') hat(t + h * st, (h === 0 ? .14 : .08) * (roll ? .9 : 1)); if (roll) hat(t + h * st + st / 2, .07); }
    var mn = mel[(b * 2) % 16];
    if (style === 'phonk') { if (mn) bell(t, mn * 2, intro ? .07 : .1); if (mel[(b * 2 + 1) % 16]) bell(t + bi / 2, mel[(b * 2 + 1) % 16] * 2, .08); }
    else if (style === 'trap' && mn && (b % 2 === 0 || seed() < .3)) pluck(t, mn, intro ? .08 : .11);
    else if (style === 'drill' && inBar % 2 === 0 && mn) keys(t, [mn, mn * 1.189], bi * 1.8, .045);
  }
  if (R > 0) { var rs = oc.createBufferSource(), rf = oc.createBiquadFilter(), rg = oc.createGain(), a = Math.max(0, R - bi * 4); rs.buffer = nb; rs.loop = true; rf.type = 'bandpass'; rf.Q.value = 2; rf.frequency.setValueAtTime(400, a); rf.frequency.exponentialRampToValueAtTime(7000, R - .02); rg.gain.setValueAtTime(.0001, a); rg.gain.exponentialRampToValueAtTime(.3, R - .03); rg.gain.linearRampToValueAtTime(0, R); rs.connect(rf); rf.connect(rg); rg.connect(dest); rs.start(a); rs.stop(R + .05); b808(R, root, 1.8, .9); kick(R, .9); nz(R, 'highpass', 4000, 1.4, .2); }
}
// Beat INKBOT: taiko + koto (escala hirajōshi) libre de derechos, con subida y golpe en la revelación
function makeTaiko(oc, dest, bpm, T, R, hookEnd) {
  var bi = 60 / bpm, nb = noise(oc), scale = [220, 246.94, 261.63, 329.63, 349.23, 440, 493.88, 523.25], seed = rng(bpm * 7 + Math.round(T));
  function hit(t, f0, f1, dur, vol) { var o = oc.createOscillator(), g = oc.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * .6); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .05); }
  function nz(t, type, f, dur, vol, q) { var s = oc.createBufferSource(), fl = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = nb; fl.type = type; fl.frequency.value = f; fl.Q.value = q || .8; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + .05); }
  function pluck(t, f, vol) { var o = oc.createOscillator(), o2 = oc.createOscillator(), g = oc.createGain(), fl = oc.createBiquadFilter(); o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 1.003; fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(500, t + .5); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .9); var g2 = oc.createGain(); g2.gain.value = .25; o.connect(fl); o2.connect(g2); g2.connect(fl); fl.connect(g); g.connect(dest); o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 1); }
  // colchón grave
  var pad = oc.createOscillator(), pg = oc.createGain(); pad.type = 'sine'; pad.frequency.value = 55; pg.gain.setValueAtTime(0, 0); pg.gain.linearRampToValueAtTime(.16, 1); pg.gain.setValueAtTime(.16, Math.max(1, T - 1.2)); pg.gain.linearRampToValueAtTime(0, T); pad.connect(pg); pg.connect(dest); pad.start(0); pad.stop(T);
  for (var b = 0, t = 0; t < T; b++, t = b * bi) {
    var beforeR = R > 0 && t >= R - bi * .99 && t < R, afterR = R > 0 && t >= R, intro = t < hookEnd;
    if (beforeR) continue; // silencio de un beat antes del golpe: tensión
    if (b % 2 === 0 || afterR) hit(t, 150, 48, .45, intro ? .55 : .85);
    if (!intro && b % 4 === 2) { nz(t, 'bandpass', 1700, .2, .5, 1.2); hit(t, 260, 180, .12, .2); }
    if (!intro) { nz(t, 'highpass', 7500, .05, .12); nz(t + bi / 2, 'highpass', 7500, .04, .08); }
    if (b % 2 === 1 || seed() < .35) pluck(t + (seed() < .3 ? bi / 2 : 0), scale[Math.floor(seed() * scale.length)] / (seed() < .3 ? 2 : 1), intro ? .1 : .14);
  }
  if (R > 0) {
    // subida (riser) y golpe
    var rs = oc.createBufferSource(), rf = oc.createBiquadFilter(), rg = oc.createGain(), a = Math.max(0, R - bi * 4);
    rs.buffer = nb; rs.loop = true; rf.type = 'bandpass'; rf.Q.value = 2; rf.frequency.setValueAtTime(400, a); rf.frequency.exponentialRampToValueAtTime(7000, R - .02);
    rg.gain.setValueAtTime(.0001, a); rg.gain.exponentialRampToValueAtTime(.35, R - .03); rg.gain.linearRampToValueAtTime(0, R);
    rs.connect(rf); rf.connect(rg); rg.connect(dest); rs.start(a); rs.stop(R + .05);
    hit(R, 90, 32, 1.8, 1); nz(R, 'lowpass', 900, 1.2, .5); nz(R, 'highpass', 4000, 1.6, .22);
  }
}
// Efectos de sonido de edición: whoosh en transiciones y golpe en la revelación
function makeSfx(oc, dest, list) {
  var nb = noise(oc), out = oc.createGain(); out.gain.value = .55; out.connect(dest);
  list.forEach(function (x) {
    var t = Math.max(0, x.t);
    if (x.type === 'whoosh') {
      var s = oc.createBufferSource(), f = oc.createBiquadFilter(), g = oc.createGain(), d = x.d || .32;
      s.buffer = nb; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(4200, t + d * .7); f.frequency.exponentialRampToValueAtTime(900, t + d);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.7, t + d * .55); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + d + .05);
    } else if (x.type === 'impact') {
      var o1 = oc.createOscillator(), g1 = oc.createGain(); o1.type = 'sine'; o1.frequency.setValueAtTime(110, t); o1.frequency.exponentialRampToValueAtTime(32, t + .9);
      g1.gain.setValueAtTime(.9, t); g1.gain.exponentialRampToValueAtTime(.001, t + 1.3); o1.connect(g1); g1.connect(out); o1.start(t); o1.stop(t + 1.4);
      var s2 = oc.createBufferSource(), f2 = oc.createBiquadFilter(), g2 = oc.createGain(); s2.buffer = nb; f2.type = 'highpass'; f2.frequency.value = 3000;
      g2.gain.setValueAtTime(.35, t); g2.gain.exponentialRampToValueAtTime(.001, t + 1.1); s2.connect(f2); f2.connect(g2); g2.connect(out); s2.start(t); s2.stop(t + 1.2);
    } else if (x.type === 'click') {
      var s3 = oc.createBufferSource(), f3 = oc.createBiquadFilter(), g3 = oc.createGain(); s3.buffer = nb; f3.type = 'bandpass'; f3.frequency.value = 2400; f3.Q.value = .7;
      g3.gain.setValueAtTime(.5 * (x.v || 1), t); g3.gain.exponentialRampToValueAtTime(.001, t + .12); s3.connect(f3); f3.connect(g3); g3.connect(out); s3.start(t); s3.stop(t + .15);
    } else if (x.type === 'riser') {
      // subida de tensión antes del resultado
      var d4 = x.d || 1.5, s4 = oc.createBufferSource(), f4 = oc.createBiquadFilter(), g4 = oc.createGain(); s4.buffer = nb; s4.loop = true; f4.type = 'bandpass'; f4.Q.value = 2.2;
      f4.frequency.setValueAtTime(300, t); f4.frequency.exponentialRampToValueAtTime(6500, t + d4); g4.gain.setValueAtTime(.0001, t); g4.gain.exponentialRampToValueAtTime(.32, t + d4 - .04); g4.gain.linearRampToValueAtTime(0, t + d4);
      s4.connect(f4); f4.connect(g4); g4.connect(out); s4.start(t); s4.stop(t + d4 + .05);
      var o4 = oc.createOscillator(), og = oc.createGain(); o4.type = 'sine'; o4.frequency.setValueAtTime(180, t); o4.frequency.exponentialRampToValueAtTime(720, t + d4);
      og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(.12, t + d4 - .05); og.gain.linearRampToValueAtTime(0, t + d4); o4.connect(og); og.connect(out); o4.start(t); o4.stop(t + d4 + .05);
    } else if (x.type === 'rewind') {
      // sonido de "rebobinar" (cinta que regresa)
      var d5 = x.d || .5, o5 = oc.createOscillator(), f5 = oc.createBiquadFilter(), g5 = oc.createGain(); o5.type = 'sawtooth';
      o5.frequency.setValueAtTime(900, t); o5.frequency.exponentialRampToValueAtTime(90, t + d5); f5.type = 'lowpass'; f5.frequency.value = 2600;
      g5.gain.setValueAtTime(.0001, t); g5.gain.exponentialRampToValueAtTime(.22, t + .04); g5.gain.exponentialRampToValueAtTime(.001, t + d5);
      o5.connect(f5); f5.connect(g5); g5.connect(out); o5.start(t); o5.stop(t + d5 + .05);
      var s5 = oc.createBufferSource(), f6 = oc.createBiquadFilter(), g6 = oc.createGain(); s5.buffer = nb; f6.type = 'highpass'; f6.frequency.value = 2500;
      g6.gain.setValueAtTime(.25, t); g6.gain.exponentialRampToValueAtTime(.001, t + d5); s5.connect(f6); f6.connect(g6); g6.connect(out); s5.start(t, Math.random()); s5.stop(t + d5 + .05);
    }
  });
}
async function buildAudio(o) {
  // o: {T, voice, voiceStart, music:{buffer,offset}, beat:{bpm,R,hookEnd}}
  if (!o.voice && !o.music && !o.beat && !(o.sfx && o.sfx.length)) return null;
  var oc = new OfflineAudioContext(2, Math.ceil(o.T * SR), SR);
  var comp = oc.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 3.5; comp.attack.value = .005; comp.release.value = .2;
  var master = oc.createGain(); master.gain.value = .8; comp.connect(master); master.connect(oc.destination);
  var bed = oc.createGain(); bed.connect(comp);
  var duck = o.voice ? .22 : 1;
  var fadeAt = Math.max(0, o.T - 1.3), endLevel = 1;
  bed.gain.setValueAtTime(o.voice ? duck : 1, 0);
  if (o.voice) {
    var ve = (o.voiceStart || 0) + o.voice.dur;
    if (ve + .4 < fadeAt) { bed.gain.setValueAtTime(duck, ve); bed.gain.linearRampToValueAtTime(1, ve + .4); } else endLevel = duck;
  }
  bed.gain.setValueAtTime(endLevel, fadeAt); bed.gain.linearRampToValueAtTime(0.0001, o.T);
  if (o.music) {
    var ms = oc.createBufferSource(), mg = oc.createGain(); ms.buffer = o.music.buffer; mg.gain.setValueAtTime(0, 0); mg.gain.linearRampToValueAtTime(.9, .06);
    ms.connect(mg); mg.connect(bed); ms.start(0, o.music.offset || 0);
  }
  if (o.beat) makeBeat(oc, bed, o.beat.bpm, o.T, o.beat.R, o.beat.hookEnd, o.beat.style);
  if (o.sfx && o.sfx.length) makeSfx(oc, comp, o.sfx);
  if (o.voice) {
    var vs = oc.createBufferSource(), hp = oc.createBiquadFilter(), vg = oc.createGain(); vs.buffer = o.voice.buffer; hp.type = 'highpass'; hp.frequency.value = 85; vg.gain.value = 1.15;
    vs.connect(hp); hp.connect(vg); vg.connect(comp); vs.start(o.voiceStart || 0);
  }
  return oc.startRendering();
}

/* ═══════════════════════ 6 · RENDER → MP4 (WebCodecs) ═══════════════════════ */
async function pickVideoConfig() {
  if (typeof VideoEncoder === 'undefined') throw new Error('Tu navegador no puede crear video. Abre INKBOT en Chrome actualizado.');
  var opts = [['avc1.640028', 7e6], ['avc1.4D0028', 6e6], ['avc1.42C028', 5e6], ['avc1.42E028', 5e6]];
  for (var i = 0; i < opts.length; i++) {
    var c = { codec: opts[i][0], width: W, height: H, bitrate: opts[i][1], framerate: FPS, avc: { format: 'avc' }, latencyMode: 'quality', bitrateMode: 'variable' };
    try { var s = await VideoEncoder.isConfigSupported(c); if (s.supported) return c; } catch (e) {}
    try { delete c.bitrateMode; var s2 = await VideoEncoder.isConfigSupported(c); if (s2.supported) return c; } catch (e) {}
  }
  throw new Error('Este celular no permite crear video H.264 desde el navegador.');
}
async function pickAudioConfig() {
  if (typeof AudioEncoder === 'undefined') return null;
  var opts = [{ codec: 'mp4a.40.2', mux: 'aac' }, { codec: 'opus', mux: 'opus' }];
  for (var i = 0; i < opts.length; i++) {
    var c = { codec: opts[i].codec, sampleRate: SR, numberOfChannels: 2, bitrate: 160000 };
    try { var s = await AudioEncoder.isConfigSupported(c); if (s.supported) return { cfg: c, mux: opts[i].mux }; } catch (e) {}
  }
  return null;
}
/* ═══════════════ 6b · LECTURA EXACTA DE CLIPS (WebCodecs, cuadro por cuadro) ═══════════════
   En vez de "reproducir" el video (lo que causaba cuadros repetidos y trabas), se decodifica
   cada cuadro exacto del archivo, como en un editor profesional. Si el celular no puede, usa el método anterior. */
var mp4boxP = null;
function loadMp4box() {
  if (window.MP4Box) return Promise.resolve(window.MP4Box);
  if (!mp4boxP) mp4boxP = new Promise(function (res, rej) {
    var sc = document.createElement('script'); sc.src = 'vendor/mp4box/mp4box.all.min.js';
    sc.onload = function () { window.MP4Box ? res(window.MP4Box) : rej(new Error('mp4box')); };
    sc.onerror = function () { mp4boxP = null; rej(new Error('No cargó el lector de video')); };
    document.head.appendChild(sc);
  });
  return mp4boxP;
}
async function topBoxes(file) {
  var pos = 0, size = file.size, out = [];
  while (pos + 8 <= size && out.length < 64) {
    var hb = new DataView(await file.slice(pos, Math.min(size, pos + 16)).arrayBuffer());
    var sz = hb.getUint32(0), type = String.fromCharCode(hb.getUint8(4), hb.getUint8(5), hb.getUint8(6), hb.getUint8(7));
    if (sz === 1 && hb.byteLength >= 16) sz = hb.getUint32(8) * 4294967296 + hb.getUint32(12); else if (sz === 0) sz = size - pos;
    if (sz < 8) break;
    out.push({ type: type, start: pos, size: sz }); pos += sz;
  }
  return out;
}
async function demux(clip) {
  if (clip.dec !== undefined) return clip.dec;
  clip.dec = null;
  if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined' || !clip.file) return null;
  try {
    var MB = await loadMp4box(), boxes = await topBoxes(clip.file);
    var moov = boxes.filter(function (b) { return b.type === 'moov'; })[0], ftyp = boxes.filter(function (b) { return b.type === 'ftyp'; })[0];
    if (!moov || moov.size > 80e6) return null;
    var mf = MB.createFile(), info = null;
    mf.onReady = function (i) { info = i; }; mf.onError = function () {};
    async function feed(b) { var ab = await clip.file.slice(b.start, b.start + b.size).arrayBuffer(); ab.fileStart = b.start; mf.appendBuffer(ab); }
    if (ftyp) await feed(ftyp);
    await feed(moov); mf.flush();
    if (!info || !info.videoTracks || !info.videoTracks.length) return null;
    var tr = info.videoTracks[0], trak = mf.getTrackById(tr.id), entry = trak.mdia.minf.stbl.stsd.entries[0];
    var box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C, desc;
    if (box) { var ds = new DataStream(undefined, 0, DataStream.BIG_ENDIAN); box.write(ds); desc = new Uint8Array(ds.buffer, 8); }
    var cfg = { codec: tr.codec, codedWidth: tr.video.width, codedHeight: tr.video.height };
    if (desc) cfg.description = desc;
    var sup = await VideoDecoder.isConfigSupported(cfg);
    if (!sup.supported) return null;
    var smp = mf.getTrackSamplesInfo(tr.id) || [];
    if (!smp.length) return null;
    var m = tr.matrix || [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824];
    var rot = Math.round(Math.atan2(m[1], m[0]) * 180 / Math.PI); rot = ((rot % 360) + 360) % 360;
    var tsc = smp[0].timescale || tr.timescale, c0 = 1e18, c1 = -1;
    smp.forEach(function (x) { if (x.cts < c0) c0 = x.cts; if (x.cts > c1) c1 = x.cts; });
    var fps = c1 > c0 ? (smp.length - 1) / ((c1 - c0) / tsc) : 30;
    clip.dec = {
      cfg: cfg, rot: rot, ts: tsc, fps: clamp(fps, 10, 240),
      samples: smp.map(function (x) { return { o: x.offset, s: x.size, cts: x.cts, dts: x.dts, d: x.duration, k: !!x.is_sync }; })
    };
    return clip.dec;
  } catch (e) { console.warn('demux', e); return null; }
}
// Decodifica una toma y saca exactamente los cuadros que tocan (sin repetir ni congelar)
async function decodeShot(clip, s, endF, emit, getFi, venc, drain) {
  var D = clip.dec, ts = D.ts, smp = D.samples, err = null, ready = [], cur = null;
  var t0 = s.srcStart, t1 = srcAt(s, endF / FPS) + .2;
  function need(fi) { return srcAt(s, fi / FPS); }
  var k = 0;
  for (var i = 0; i < smp.length; i++) { if (smp[i].k && smp[i].cts / ts <= t0 + 1e-3) k = i; if (smp[i].dts / ts > t0 + 2) break; }
  var dec = new VideoDecoder({ output: function (f) { ready.push(f); }, error: function (e) { err = e; } });
  dec.configure(D.cfg);
  var idx = k, fed = false, flushing = null, buf = null, bufA = 0, bufB = 0;
  async function bytes(x) {
    if (!buf || x.o < bufA || x.o + x.s > bufB) {
      bufA = x.o; bufB = Math.min(clip.file.size, x.o + Math.max(x.s, 3e6));
      buf = new Uint8Array(await clip.file.slice(bufA, bufB).arrayBuffer());
    }
    return buf.subarray(x.o - bufA, x.o - bufA + x.s);
  }
  try {
    while (getFi() < endF) {
      if (err) throw err;
      while (document.hidden) await sleep(400);
      // alimenta el decodificador sin saturarlo
      while (!fed && ready.length < 4 && dec.decodeQueueSize < 8) {
        if (idx >= smp.length || smp[idx].dts / ts > t1 + 1) { fed = true; break; }
        var x = smp[idx++];
        dec.decode(new EncodedVideoChunk({ type: x.k ? 'key' : 'delta', timestamp: Math.round(x.cts * 1e6 / ts), duration: Math.round(x.d * 1e6 / ts), data: await bytes(x) }));
      }
      if (fed && !flushing) flushing = dec.flush().catch(function (e) { err = err || e; });
      if (ready.length) {
        var f = ready.shift(), ft = f.timestamp / 1e6;
        while (getFi() < endF && cur && need(getFi()) < ft - 1e-4) { emit(cur); if (venc.encodeQueueSize > 6) await drain(); }
        if (cur) cur.close();
        cur = f;
        continue;
      }
      if (flushing) {
        await flushing;
        if (!ready.length) { while (getFi() < endF) { emit(cur || clip.still || null); if (venc.encodeQueueSize > 6) await drain(); } break; }
        continue;
      }
      await sleep(1);
    }
  } finally {
    if (cur) try { cur.close(); } catch (e) {}
    ready.forEach(function (f) { try { f.close(); } catch (e) {} });
    try { dec.close(); } catch (e) {}
  }
}

async function render(edl, audioBuf, onp, preview) {
  var vcfg = await pickVideoConfig(), acfg = audioBuf ? await pickAudioConfig() : null, warn = '';
  if (audioBuf && !acfg) warn = 'Tu navegador no pudo meter el audio: el video salió sin sonido.';
  if (acfg && acfg.mux === 'opus') warn = 'El audio salió en formato Opus; si Instagram no lo acepta, usa Chrome actualizado.';
  if (typeof Mp4Muxer === 'undefined') throw new Error('Falta el empaquetador MP4 (revisa tu conexión y recarga).');
  var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  var ctx = cv.getContext('2d', { alpha: false });
  resetFX(); useFilter = true; GRADE = GRADES[edl.grade] || GRADES.base;
  // prueba rápida: si el celular no aguanta el filtro de color, se decide desde el inicio (nunca cambia a media grabación)
  try {
    var bs = edl.shots.filter(function (x) { return x.clip && (x.clip.still || (x.kind === 'image' && x.clip.el)); })[0];
    if (bs) { var bsrc = bs.clip.kind === 'image' ? bs.clip.el : bs.clip.still, tb = performance.now(); for (var bk = 0; bk < 6; bk++) drawBase(fx().bctx, edl, Object.assign({}, bs, { kind: 'image', clip: { el: bsrc, w: bsrc.width || bsrc.naturalWidth, h: bsrc.height || bsrc.naturalHeight } }), bs.outStart + .5, bsrc); fx().bctx.getImageData(0, 0, 1, 1); if ((performance.now() - tb) / 6 > 28) useFilter = false; }
  } catch (e) {}
  var muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: FPS },
    audio: acfg ? { codec: acfg.mux, numberOfChannels: 2, sampleRate: SR } : undefined, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  var encErr = null;
  // Audio primero (es instantáneo)
  if (acfg) {
    var aenc = new AudioEncoder({ output: function (c, m) { muxer.addAudioChunk(c, m); }, error: function (e) { encErr = e; } });
    aenc.configure(acfg.cfg);
    var L = audioBuf.length, c0 = audioBuf.getChannelData(0), c1 = audioBuf.getChannelData(1), N = 2048;
    for (var off = 0; off < L; off += N) {
      var n = Math.min(N, L - off), data = new Float32Array(n * 2);
      data.set(c0.subarray(off, off + n), 0); data.set(c1.subarray(off, off + n), n);
      var ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(off / SR * 1e6), data: data });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush(); aenc.close();
  }
  var venc = new VideoEncoder({ output: function (c, m) { muxer.addVideoChunk(c, m); }, error: function (e) { encErr = e; } });
  venc.configure(vcfg);
  var total = Math.round(edl.T * FPS), fi = 0, t0 = performance.now(), slow = 0;
  emit._fi = function () { return fi; };
  async function drain() { while (venc.encodeQueueSize > 2) await sleep(8); }
  function emit(el) {
    if (encErr) throw encErr;
    var t = fi / FPS, a = performance.now();
    drawFrame(ctx, edl, t, el);
    var dt = performance.now() - a; if (dt > 30) slow++;
    var vf = new VideoFrame(cv, { timestamp: Math.round(fi * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
    venc.encode(vf, { keyFrame: fi % (FPS * 2) === 0 }); vf.close(); fi++;
    if (preview && fi % 6 === 0) { var pc = preview.getContext('2d'); pc.drawImage(cv, 0, 0, preview.width, preview.height); }
    if (onp && fi % 10 === 0) onp(fi / total, 'Creando video ' + Math.round(fi / FPS) + 's / ' + Math.round(edl.T) + 's');
  }
  var cur = null, curId = null;
  for (var si = 0; si < edl.shots.length; si++) {
    var s = edl.shots[si], endF = si === edl.shots.length - 1 ? total : Math.min(total, Math.round(s.outEnd * FPS));
    if (fi >= endF) continue;
    if (s.kind === 'image') {
      while (fi < endF) { while (document.hidden) await sleep(500); emit(s.clip.el); if (venc.encodeQueueSize > 6) await drain(); if (fi % 15 === 0) await sleep(0); }
      continue;
    }
    // 1) lectura exacta cuadro por cuadro
    var dmx = await demux(s.clip);
    if (dmx) {
      try { FX_ROT = dmx.rot; await decodeShot(s.clip, s, endF, emit, emit._fi, venc, drain); FX_ROT = 0; continue; }
      catch (e) { console.warn('decode', e); FX_ROT = 0; s.clip.dec = null; }
    }
    // 2) respaldo: reproducir el video
    if (curId !== s.clip.id) {
      release(cur); cur = null; curId = null;
      try { cur = await openVideo(s.clip); curId = s.clip.id; } catch (e) { cur = null; }
    }
    if (!cur) { // respaldo: cuadro fijo con movimiento suave
      var still = s.clip.still;
      while (fi < endF) { emit(still || null); if (venc.encodeQueueSize > 6) await drain(); if (fi % 15 === 0) await sleep(0); }
      continue;
    }
    // respaldo exacto: busca cada cuadro (más lento, pero nunca se traba ni repite)
    while (fi < endF) {
      while (document.hidden) await sleep(400);
      var want = srcAt(s, fi / FPS);
      if (want > cur.duration - .05) { emit(cur); continue; }
      if (Math.abs(cur.currentTime - want) > .001) await seekFrame(cur, want);
      emit(cur); if (venc.encodeQueueSize > 6) await drain();
    }
  }
  release(cur);
  while (fi < total) emit(null);
  await venc.flush(); venc.close();
  if (encErr) throw encErr;
  muxer.finalize();
  return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), warn: warn, secs: (performance.now() - t0) / 1000 };
}
// Reproduce la toma en tiempo real y saca cada frame según el tiempo real del video (no se desincroniza)
// Reproduce la toma y saca cada frame según el tiempo real del video (no se desincroniza).
// La velocidad de reproducción se ajusta sola para que no se repitan cuadros (video fluido).
var rateCap = 1;
function playShot(v, s, endF, emit, venc, drain) {
  return new Promise(function (resolve, reject) {
    var lastCT = -1, stuck = 0, finished = false, busy = false, useRVFC = 'requestVideoFrameCallback' in v, ticks = 0, multi = 0;
    function setRate() { v.playbackRate = clamp(Math.min(s.speed, rateCap), .2, 4); }
    setRate();
    function getFi() { return emit._fi(); }
    function fin() {
      if (finished) return; finished = true; v.pause(); document.removeEventListener('visibilitychange', vis);
      try { while (getFi() < endF) emit(v); } catch (e) { return reject(e); }
      resolve();
    }
    // Si minimizas la app, se pausa sin perder nada y sigue sola al volver
    function vis() { if (document.hidden) v.pause(); else if (!finished) { v.play().catch(function () {}); schedule(); } }
    document.addEventListener('visibilitychange', vis);
    async function tick(meta) {
      if (finished || busy) return; busy = true;
      try {
        if (document.hidden) { busy = false; return; }
        // usa el tiempo exacto del cuadro que se está mostrando (evita cuadros repetidos = video "trabado")
        var ct = meta && meta.mediaTime != null ? meta.mediaTime : v.currentTime;
        var local = (ct - s.srcStart) / s.speed, tOut = s.outStart + local, n = 0;
        while (getFi() < endF && getFi() / FPS <= tOut + 1e-4) {
          emit(v); n++;
          if (venc.encodeQueueSize > 6) { v.pause(); await drain(); if (!finished && !document.hidden) v.play().catch(function () {}); }
        }
        ticks++; if (n > 1 && s.speed >= 1) multi++;
        // si el celular no alcanza a dibujar cada cuadro, reproduce más lento (tarda más, pero sale fluido)
        if (n > 1 && s.speed >= 1 && rateCap > .2) { rateCap *= .85; setRate(); }
        if (ticks >= 30) { if (multi === 0 && rateCap < 1) { rateCap = Math.min(1, rateCap * 1.06); setRate(); } ticks = 0; multi = 0; }
        if (getFi() >= endF || v.ended) { busy = false; return fin(); }
        if (Math.abs(v.currentTime - lastCT) < 1e-4) { if (!v.paused && ++stuck > 150) { busy = false; return fin(); } } else stuck = 0;
        lastCT = v.currentTime;
      } catch (e) { finished = true; v.pause(); document.removeEventListener('visibilitychange', vis); return reject(e); }
      busy = false; schedule();
    }
    function schedule() { if (finished || document.hidden) return; if (useRVFC && !v.paused) { var done = false; v.requestVideoFrameCallback(function (now, meta) { if (!done) { done = true; tick(meta); } }); setTimeout(function () { if (!done) { done = true; tick(); } }, 80); } else setTimeout(tick, 16); }
    v.play().then(function () { tick(); }).catch(function () {
      // si no deja reproducir, avanza buscando cuadro por cuadro (más lento pero funciona)
      (async function () {
        try {
          while (getFi() < endF) { while (document.hidden) await sleep(500); var tl = getFi() / FPS - s.outStart; await seek(v, s.srcStart + tl * s.speed); emit(v); if (venc.encodeQueueSize > 6) await drain(); }
          document.removeEventListener('visibilitychange', vis); resolve();
        } catch (e) { reject(e); }
      })();
    });
  });
}

/* ═══════════════════════ 7 · IA: plan del reel, ganchos y clonar virales ═══════════════════════ */
function ai() { return window.INKAI && window.INKAI.json ? window.INKAI : null; }
function history() { return lsGet(LS.hist, []); }
function perfSummary() {
  var h = history().filter(function (x) { return x.rating || x.views; });
  if (!h.length) return '';
  h.sort(function (a, b) { return score(b) - score(a); });
  var top = h.slice(0, 4).map(function (x) { return '"' + x.hook + '" (' + (TPL[x.tpl] ? TPL[x.tpl].name : x.tplName) + (x.views ? ', ' + x.views + ' vistas' : '') + ')'; });
  var bad = h.filter(function (x) { return score(x) < 0; }).slice(0, 3).map(function (x) { return '"' + x.hook + '"'; });
  return '\nLO QUE MEJOR LE HA FUNCIONADO: ' + top.join('; ') + (bad.length ? '\nLO QUE NO FUNCIONÓ (evítalo): ' + bad.join('; ') : '');
}
function score(x) { return (x.rating || 0) * 1.5 + (x.views ? Math.log10(1 + x.views) : 0); }
function materialSummary() {
  var v = S.clips.filter(function (c) { return c.kind === 'video'; }), p = S.clips.filter(function (c) { return c.kind === 'image'; });
  var secs = v.reduce(function (a, c) { return a + (c.dur || 0); }, 0);
  return v.length + ' clips de video (' + Math.round(secs) + ' s en total)' + (p.length ? ' y ' + p.length + ' foto(s) del resultado' : ' sin foto final');
}
async function aiPlan(tpl, voiceWanted, chosenHook, secs) {
  var fb = localPlan(tpl, voiceWanted, chosenHook), I = ai();
  var nCity = S.clips.filter(function (c) { return c.city; }).length, city = (CFG.ciudad || '').split(',')[0];
  var recent = history().slice(0, 8).map(function (x) { return x.hook; }).filter(Boolean);
  if (!I) return fb;
  var days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var p = 'TAREA: planea un REEL VIRAL de tatuaje para Instagram Reels y TikTok.\n'
    + 'TATUADOR: ' + (CFG.handle || '') + ', estilo ' + (CFG.estilo || '') + ', de ' + (CFG.ciudad || '') + ' (México). Escribe en español de México, natural, nada de "IA".\n'
    + 'TATUAJE: ' + (S.desc ? S.desc : '(no lo describió: habla del tatuaje sin inventar el diseño exacto ni datos del cliente)') + '\n'
    + (S.about ? 'DE QUÉ QUIERE QUE TRATE EL VIDEO (PRIORIDAD, respétalo en gancho, textos y narración): ' + S.about + '\n' : '')
    + 'MATERIAL: ' + materialSummary() + '\n'
    + 'FORMATO: ' + tpl.name + ' — ' + tpl.desc + (tpl.hint ? ' INSTRUCCIÓN DEL FORMATO: ' + fillVars(tpl.hint) : '') + '\n'
    + 'DURACIÓN DEL REEL: ' + Math.round(secs) + ' segundos.\n'
    + (nCity ? 'LOS PRIMEROS ' + nCity + ' CLIPS MUESTRAN LA CIUDAD DE ' + city.toUpperCase() + ': el gancho y los primeros segundos deben hablarle directo a la gente de ' + city + ' (por ejemplo: si eres de ' + city + ' y buscas tatuarte, quédate a ver cómo quedó), sin sonar repetitivo.\n' : '')
    + (recent.length ? 'YA USÓ ESTOS GANCHOS (NO los repitas ni copies su estructura; cada reel debe sentirse distinto): ' + recent.join(' | ') + '\n' : '')
    + (tpl.custom && tpl.lines && tpl.lines.length ? 'TEXTOS DE REFERENCIA DEL VIRAL CLONADO: ' + tpl.lines.join(' | ') + '\n' : '')
    + (chosenHook ? 'GANCHO ELEGIDO (úsalo tal cual): ' + chosenHook + '\n' : 'Ejemplos de ganchos de este formato: ' + tpl.hooks.map(function (x) { return fillVars(x); }).join(' | ') + '\n')
    + (LEARN.notes.length ? 'GUSTOS QUE YA APRENDISTE DE ÉL (respétalos): ' + LEARN.notes.slice(-12).join(' · ') + '\n' : '')
    + 'HOY ES: ' + days[new Date().getDay()] + perfSummary() + '\n\n'
    + 'REGLAS (fórmula viral):\n- GANCHO: atrapa en los primeros 3 a 5 segundos (título en pantalla + primera frase de la voz). Máximo 8 palabras, ESPECÍFICO de este tatuaje (la figura, la zona, el reto, el detalle). Marca 1 o 2 palabras clave con *asteriscos*.\n'
    + '- TIPO DE GANCHO OBLIGATORIO esta vez (para que no todos se sientan iguales): ' + nextHookType() + '.\n'
    + '- PROHIBIDOS por gastados: «Nadie vio cómo quedó», «Nadie esperaba…», «Mira cómo quedó», «Así quedó», «Espera al final», «No vas a creer».\n'
    + '- Mini-historia (idea → proceso → resultado) y el resultado se guarda para el final. Nunca uses el apodo «Payi»; casi no nombres al tatuador.\n'
    + '- ORTOGRAFÍA PERFECTA: acentos, signos ¿ ¡, mayúsculas.\n'
    + '- Nada de introducciones lentas. Nada de datos inventados: si mencionas significados o historia, que sean verídicos.\n'
    + (voiceWanted ? '- "narracion": guion para voz en off de unos ' + Math.max(8, Math.round(secs - 3)) + ' segundos (unas ' + Math.round(Math.max(8, secs - 3) * 2.4) + ' palabras). La PRIMERA frase repite la idea del gancho. Frases cortas. Termina invitando a agendar o comentar.\n' : '- "narracion": "" (este formato va sin voz).\n')
    + (tpl.base === 'pov' ? '- "lineas": 3 o 4 textos cortos tipo POV que cuentan la historia en orden (máx 9 palabras cada uno); el último va con el resultado.\n'
      : tpl.base === 'etapas' ? '- "lineas": nombres cortos de cada etapa en orden (ej. PLANTILLA, LÍNEA, SOMBRA, COLOR).\n'
      : '- "lineas": 1 texto corto para el resultado final (máx 6 palabras).\n')
    + (tpl.base === 'encuesta' ? '- "pregunta": pregunta final corta para que comenten.\n' : '')

    + '- "caption": 2 a 4 líneas con emojis, gancho + valor + llamada con PALABRA CLAVE para DM ligada al tatuaje (ej. «Escríbeme KOI por DM») + una línea «📍 Tatuador en ' + (CFG.ciudad || '') + '» para que Instagram lo muestre a quien busca tatuador en la zona.\n- "hashtags": 12 a 16, mezcla de grandes, de nicho (' + (CFG.estilo || '') + ') y locales (' + (CFG.ciudad || '') + ').\n'
    + '- "dia" y "hora": mejor día y hora para publicarlo (zona centro de México) en los próximos 7 días.\n'
    + '- "audio": qué tipo de audio en tendencia elegir en Instagram/TikTok para este reel (estilo, energía, si debe tener un golpe fuerte) en 1 frase.\n'
    + '- "cierre": texto final corto de llamada a la acción (máx 5 palabras).\n\n'
    + 'Responde SOLO JSON con estas claves: gancho, lineas, narracion, pregunta, caption, hashtags, dia, hora, audio, cierre.';
  try {
    var j = await withTimeout(I.json(p, { maxTokens: 1600, temperature: 1, verify: tpl.base === 'significado' }), 120000, 'La IA tardó demasiado');
    j = await viraReview(j, voiceWanted, recent);
    var tags = Array.isArray(j.hashtags) ? j.hashtags : String(j.hashtags || '').split(/[\s,]+/);
    tags = tags.map(function (x) { x = String(x).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return x ? (x[0] === '#' ? x : '#' + x) : ''; }).filter(Boolean);
    return {
      hook: chosenHook || String(j.gancho || fb.hook).trim(), lines: Array.isArray(j.lineas) ? j.lineas.map(String) : (j.lineas ? [String(j.lineas)] : fb.lines),
      narration: voiceWanted ? String(j.narracion || fb.narration).trim() : '', question: String(j.pregunta || '').trim() || fb.question,
      seconds: +j.segundos || fb.seconds, caption: String(j.caption || fb.caption).trim(), hashtags: tags.length ? tags : fb.hashtags,
      day: String(j.dia || fb.day), time: String(j.hora || fb.time), audioTip: String(j.audio || fb.audioTip), endText: String(j.cierre || '').trim() || fb.endText, ai: true
    };
  } catch (e) { fb.aiError = e.message; return fb; }
}
function localPlan(tpl, voiceWanted, chosenHook) {
  var r = Math.random, hooks = tpl.hooks.map(function (x) { return fillVars(x); });
  var hook = chosenHook || hooks[Math.floor(r() * hooks.length)];
  var d = S.desc || 'este tatuaje', city = (CFG.ciudad || '').split(',')[0];
  var narr = voiceWanted && S.about ? (hook.replace(/\*/g, '') + '. ' + S.about.replace(/\.?$/, '.') + ' Si quieres el tuyo, mándame mensaje y lo diseñamos juntos.') : voiceWanted ? (hook.replace(/\*/g, '') + '. Hoy toca: ' + d + '. Cada línea y cada sombra está pensada para que dure toda la vida. Trabajo ' + (CFG.estilo || 'tatuaje') + ' desde ' + city + '. Si quieres el tuyo, mándame mensaje y lo diseñamos juntos.') : '';
  var tg = ['#tattoo', '#tatuajes', '#tattooartist', '#tattoomexico', '#inked', '#' + (CFG.estilo || 'tattoo').normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase() + 'tattoo', '#neojapanese', '#japanesetattoo', '#colortattoo', '#tatuador', '#' + city.replace(/\s/g, '').toLowerCase(), '#veracruz', '#tattooideas', '#reels'];
  return { hook: hook, lines: tpl.base === 'etapas' ? defaultStages(Math.min(5, Math.max(1, S.clips.filter(function (c) { return c.kind === 'video'; }).length))) : tpl.base === 'pov' ? ['Le dije: confía en mí', 'Horas de línea y color', 'Cada detalle a mano', '…y así quedó 🔥'] : ['Resultado final ✨'],
    narration: narr, question: tpl.base === 'encuesta' ? hook : '', seconds: Math.round((tpl.dur[0] + tpl.dur[1]) / 2),
    caption: hook.replace(/\*/g, '') + ' 🔥\n' + (S.desc ? S.desc + '.\n' : '') + 'Agenda tu cita por DM 📩 ' + (CFG.handle || ''), hashtags: tg,
    day: ['martes', 'miércoles', 'jueves'][Math.floor(r() * 3)], time: '7:00 p. m.', audioTip: 'Un audio en tendencia con golpe fuerte que coincida con el final.', endText: CFG.cta, ai: false };
}
// Nico (variedad): rota el tipo de gancho
var HOOK_TYPES = ['pregunta directa al público', 'POV («POV: …»)', 'reto o «¿te atreverías?»', 'dato curioso o significado del diseño', 'historia del cliente (por qué se lo hizo)', 'antes y después', 'detalle técnico que impresiona (horas, sesión, sombreado)', 'contraste inesperado'];
function nextHookType() { var used = lsGet('reels-hooktypes', []), free = HOOK_TYPES.filter(function (t) { return used.indexOf(t) < 0; }); var t = (free.length ? free : HOOK_TYPES)[Math.floor(Math.random() * (free.length || HOOK_TYPES.length))]; lsSet('reels-hooktypes', [t].concat(used).slice(0, 4)); return t; }
// Vira (jueza viral) + Lía (correctora): califica el guion; si no engancha lo reescribe, y corrige la ortografía
async function viraReview(j, voiceWanted, recent) {
  var I = ai(); if (!I || !j || !j.gancho) return j;
  try {
    var r = await withTimeout(I.json('Eres Vira, jueza de Reels virales de tatuaje, y Lía, correctora de español de México. Califica del 1 al 10 si este guion detiene el scroll en los primeros 3 a 5 segundos (gancho específico de ESTE tatuaje, sin frases gastadas como «Nadie vio cómo quedó», voz que arranca fuerte, mini-historia, resultado al final, invita a agendar). Si la calificación es menor a 8, REESCRIBE gancho, lineas' + (voiceWanted ? ' y narracion' : '') + ' para que sea de 9. Siempre corrige ortografía, acentos y signos ¿¡ de todos los textos, sin cambiar el sentido. Nunca uses el apodo «Payi». No repitas estos ganchos: ' + (recent || []).join(' | ') + '\nGUION: ' + JSON.stringify({ gancho: j.gancho, lineas: j.lineas, narracion: j.narracion, caption: j.caption, cierre: j.cierre }) + '\nResponde SOLO JSON: {"calificacion": n, "gancho": "…", "lineas": [...], "narracion": "…", "caption": "…", "cierre": "…"}', { maxTokens: 1400, temperature: .5, verify: false }), 45000, 'Vira tardó');
    ['gancho', 'narracion', 'caption', 'cierre'].forEach(function (k) { if (typeof r[k] === 'string' && r[k].trim().length > 1) j[k] = r[k]; });
    if (Array.isArray(r.lineas) && r.lineas.length) j.lineas = r.lineas;
    j.vira = +r.calificacion || 0;
  } catch (e) {}
  ['gancho', 'narracion', 'caption'].forEach(function (k) { if (typeof j[k] === 'string') j[k] = j[k].replace(/\bpayi\b/gi, 'Víctor'); });
  return j;
}
async function aiHooks() {
  var I = ai(), tpl = getTpl(S.tpl === 'auto' ? 'revelacion' : S.tpl);
  if (!I) return tpl.hooks.map(function (x) { return fillVars(x); });
  var p = 'TAREA: escribe 6 GANCHOS virales distintos para el primer segundo de un reel de tatuaje.\nTatuaje: ' + (S.desc || 'un tatuaje ' + CFG.estilo) + '. Tatuador de ' + CFG.ciudad + ', estilo ' + CFG.estilo + '.\nFormato: ' + tpl.name + ' (' + tpl.desc + ').\n'
    + 'Cada gancho: máximo 8 palabras, español de México, que dé curiosidad, emoción o polémica sana. Mezcla tipos: POV, pregunta, "esperen al final", dato verídico, reto. Marca la palabra clave con *asteriscos*.' + perfSummary() + '\nResponde SOLO JSON: {"ganchos":["…"]}';
  var j = await I.json(p, { maxTokens: 600, temperature: 1, verify: false });
  var g = (j.ganchos || j.hooks || []).map(String).filter(Boolean).slice(0, 8);
  return g.length ? g : tpl.hooks.map(function (x) { return fillVars(x); });
}
async function aiClone(link, what) {
  var I = ai(); if (!I) throw new Error('La IA no está disponible');
  var p = 'TAREA: convierte la descripción de un reel VIRAL en una plantilla reutilizable para reels de tatuaje.\nLINK (solo referencia): ' + (link || '—') + '\nQUÉ PASA EN EL VIDEO (lo describe el tatuador): ' + what + '\n'
    + 'Elige la base que más se parezca: revelacion (proceso rápido y explota el final), pov (textos POV), etapas (etiquetas por etapa), narrado (voz cuenta la historia), significado (voz explica un símbolo), encuesta (pregunta final), asmr (tomas lentas satisfactorias), marca (habla del tatuador).\n'
    + 'Responde SOLO JSON: {"nombre":"nombre corto de la plantilla","base":"una de las bases","gancho":"gancho adaptado a tatuajes, máx 8 palabras, palabra clave con *asteriscos*","lineas":["textos en pantalla adaptados"],"ritmo":"rapido|medio|lento","voz":true|false,"segundos":número,"notas":"1 frase de qué hace este formato"}';
  var j = await I.json(p, { maxTokens: 700, temperature: .7, verify: false });
  var base = BASES.indexOf(String(j.base)) >= 0 ? String(j.base) : 'revelacion';
  return { id: 'c_' + uid(), name: String(j.nombre || 'Viral clonado').slice(0, 40), base: base, hook: String(j.gancho || ''), lines: Array.isArray(j.lineas) ? j.lineas.map(String).slice(0, 5) : [],
    pace: String(j.ritmo || 'medio'), voice: !!j.voz, seconds: clamp(+j.segundos || 15, 8, 60), notes: String(j.notas || ''), link: link || '' };
}

/* ═══════════════ 7b · CLONAR DESDE EL VIDEO VIRAL (cortes + audio) ═══════════════ */
var IDB = {
  db: function () { if (this._p) return this._p; this._p = new Promise(function (res, rej) { var r = indexedDB.open('inkbot-reels', 2); r.onupgradeneeded = function () { ['audio', 'reels'].forEach(function (n) { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); return this._p; },
  op: function (mode, fn, store) { store = store || 'audio'; return this.db().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = function () { res(q && q.result); }; t.onerror = function () { rej(t.error); }; }); }); },
  get: function (k) { return this.op('readonly', function (s) { return s.get(k); }); },
  set: function (k, v) { return this.op('readwrite', function (s) { return s.put(v, k); }); },
  del: function (k) { return this.op('readwrite', function (s) { return s.delete(k); }).catch(function () {}); },
  rget: function (k) { return this.op('readonly', function (s) { return s.get(k); }, 'reels'); },
  rset: function (k, v) { return this.op('readwrite', function (s) { return s.put(v, k); }, 'reels'); },
  rdel: function (k) { return this.op('readwrite', function (s) { return s.delete(k); }, 'reels').catch(function () {}); }
};
function toWav(buf, maxSec) {
  var n = Math.min(buf.length, Math.floor((maxSec || 90) * buf.sampleRate)), ch = Math.min(2, buf.numberOfChannels), sr = buf.sampleRate;
  var ab = new ArrayBuffer(44 + n * ch * 2), v = new DataView(ab);
  function str(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  var cd = []; for (var c = 0; c < ch; c++) cd.push(buf.getChannelData(c));
  for (var i = 0, o = 44; i < n; i++) for (var k = 0; k < ch; k++, o += 2) { var x = clamp(cd[k][i], -1, 1); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return ab;
}
// Reproduce el viral (sin sonido) y detecta cada corte comparando cuadro contra cuadro
function detectCuts(file, onp) {
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(file), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.src = url;
    var cv = document.createElement('canvas'), cw = 48, chh = 86; cv.width = cw; cv.height = chh;
    var ctx = cv.getContext('2d', { willReadFrequently: true }), prevH = null, prevG = null, diffs = [], done = false;
    function frame(mt) {
      ctx.drawImage(v, 0, 0, cw, chh);
      var d = ctx.getImageData(0, 0, cw, chh).data, hst = new Float32Array(48), g = new Float32Array(cw * chh);
      for (var i = 0, j = 0; i < d.length; i += 4, j++) { hst[d[i] >> 4]++; hst[16 + (d[i + 1] >> 4)]++; hst[32 + (d[i + 2] >> 4)]++; g[j] = (d[i] + d[i + 1] + d[i + 2]) / 3; }
      if (prevH) {
        var hd = 0, pd = 0, N = cw * chh;
        for (var k = 0; k < 48; k++) hd += Math.abs(hst[k] - prevH[k]); hd /= (N * 6);
        for (var q = 0; q < N; q++) pd += Math.abs(g[q] - prevG[q]); pd /= (N * 255);
        diffs.push({ t: mt != null ? mt : v.currentTime, d: hd * .6 + pd * 1.4 });
      }
      prevH = hst; prevG = g;
    }
    function finish() {
      if (done) return; done = true; v.pause(); URL.revokeObjectURL(url);
      var dur = v.duration || (diffs.length ? diffs[diffs.length - 1].t : 0);
      var vals = diffs.map(function (x) { return x.d; }), med = pct(vals, .5), hi = pct(vals, .97);
      var thr = Math.max(.09, med * 4, Math.min(hi * .6, .25)), cuts = [0], last = 0;
      diffs.forEach(function (x, i) {
        var prev = diffs[i - 1] ? diffs[i - 1].d : 0, next = diffs[i + 1] ? diffs[i + 1].d : 0;
        if (x.d > thr && x.d >= prev && x.d >= next && x.t - last > .28) { cuts.push(x.t); last = x.t; }
      });
      var shots = []; for (var c = 1; c <= cuts.length; c++) { var end = c < cuts.length ? cuts[c] : dur; if (end - cuts[c - 1] > .05) shots.push(+(end - cuts[c - 1]).toFixed(3)); }
      resolve({ dur: dur, shots: shots });
    }
    v.onloadedmetadata = function () {
      if (!isFinite(v.duration) || v.duration <= 0) { reject(new Error('No se pudo leer el video')); return; }
      if (v.duration > 90) { reject(new Error('El video viral debe durar menos de 90 s')); return; }
      v.playbackRate = 1; // a velocidad normal: cada cuadro se revisa y los cortes salen exactos
      var useR = 'requestVideoFrameCallback' in v;
      function loop(now, meta) { if (done) return; frame(meta && meta.mediaTime); if (onp) onp(v.currentTime / v.duration); if (v.ended) return finish(); if (useR) v.requestVideoFrameCallback(loop); else setTimeout(loop, 20); }
      v.onended = function () { setTimeout(finish, 100); };
      v.play().then(function () { if (useR) v.requestVideoFrameCallback(loop); else loop(); }).catch(function () { reject(new Error('El navegador no dejó reproducir el video')); });
    };
    v.onerror = function () { reject(new Error('El navegador no pudo abrir ese video')); };
    setTimeout(function () { if (!done) finish(); }, 200000);
  });
}
async function cloneFromVideo(file, link, what, onp) {
  onp && onp('Copiando los cortes del viral…');
  var cut = await detectCuts(file, function (f) { onp && onp('Copiando los cortes del viral… ' + Math.round(f * 100) + '%'); });
  if (cut.shots.length < 3) {
    // pocos cortes detectados: arma el ritmo con el beat del audio
    cut.fewCuts = true;
  }
  onp && onp('Copiando el audio y el ritmo…');
  var buf = null, beats = null;
  try { buf = await decode(await file.arrayBuffer()); beats = detectBeats(buf); } catch (e) { buf = null; }
  if (cut.fewCuts) {
    var bi = beats ? 60 / beats.bpm : .6, t = 0, sh = []; while (t < cut.dur - .1) { var d = Math.min(bi * 2, cut.dur - t); sh.push(d); t += d; } cut.shots = sh;
  }
  var id = 'c_' + uid(), info = { name: '', base: 'revelacion', hook: '', lines: [], notes: '' };
  if (what && ai()) { try { var t2 = await aiClone(link, what); info = { name: t2.name, base: t2.base, hook: t2.hook, lines: t2.lines, notes: t2.notes }; } catch (e) {} }
  if (buf) await IDB.set(id, toWav(buf, cut.dur + .5));
  var n = cut.shots.length;
  return { id: id, name: info.name || ('Viral · ' + n + ' cortes · ' + Math.round(cut.dur) + ' s'), base: BASES.indexOf(info.base) >= 0 ? info.base : 'revelacion',
    hook: info.hook, lines: info.lines, notes: info.notes || ('Copia los ' + n + ' cortes exactos' + (buf ? ' y el audio' : '') + ' del viral' + (beats ? ' (' + Math.round(beats.bpm) + ' BPM)' : '') + '.'),
    cuts: cut.shots, dur: +cut.dur.toFixed(2), hasAudio: !!buf, voice: false, link: link || '' };
}

/* ═══════════════════════ 8 · ORQUESTA: crear el reel ═══════════════════════ */
function autoTemplate(exclude) {
  var keys = BASES.concat(customTpls().map(function (c) { return c.id; })).filter(function (k) { return exclude.indexOf(k) < 0; });
  var h = history(), recent = h.slice(0, 2).map(function (x) { return x.tpl; });
  var vids = S.clips.filter(function (c) { return c.kind === 'video'; }), pics = S.clips.filter(function (c) { return c.kind === 'image'; });
  var secs = vids.reduce(function (a, c) { return a + (c.dur || 0); }, 0), r = Math.random;
  var w = keys.map(function (k) {
    var t = getTpl(k), b = t.base, x = 1;
    var mine = h.filter(function (e) { return e.tpl === k && (e.rating || e.views); });
    if (mine.length) x += mine.reduce(function (a, e) { return a + score(e); }, 0) / mine.length * .5;
    if (recent.indexOf(k) >= 0) x *= .35;
    if (b === 'revelacion' && pics.length) x += .6;
    if (b === 'etapas' && vids.length >= 3) x += .5; if (b === 'etapas' && vids.length < 2) x = .05;
    if ((b === 'narrado' || b === 'marca') && secs > 40) x += .3;
    if (b === 'significado') x *= S.desc ? 1.3 : .25;
    if (t.custom) x += .4;
    if (S.clips.some(function (c) { return c.city; })) { if (k === 'local') x += 1.5; else if (b === 'marca') x += .4; }
    if (t.cuts) x *= .5;
    return Math.max(.02, x);
  });
  var tot = w.reduce(function (a, b) { return a + b; }, 0), pick = r() * tot;
  for (var i = 0; i < keys.length; i++) { pick -= w[i]; if (pick <= 0) return keys[i]; }
  return keys[0] || 'revelacion';
}
async function prepareMusic() {
  if (!S.musicFile) return null;
  if (S.music && S.music.file === S.musicFile) return S.music;
  var ab = await S.musicFile.arrayBuffer(), buf = await decode(ab), bt = detectBeats(buf);
  S.music = { file: S.musicFile, buffer: buf, beats: bt };
  return S.music;
}
// Duración: la que elijas, o automática según cuánto material subiste (más clips = reel más largo)
function targetSeconds(tpl, voiceWanted) {
  if (tpl.cuts) return tpl.cloneDur;
  if (S.dur && S.dur !== 'auto') return +S.dur;
  var M = S.clips.reduce(function (a, c) { return a + (c.kind === 'image' ? 2.5 : (c.dur || 6)); }, 0), r = Math.random();
  var T = voiceWanted ? M * (.4 + r * .15) : M * (.3 + r * .15);
  T = clamp(T, voiceWanted ? 18 : 10, 120);
  T = Math.max(T, tpl.dur[0] * .85);
  if (tpl.base === 'encuesta') T = Math.min(T, 20);
  if (!S.clips.some(function (c) { return c.kind === 'video'; })) T = Math.min(T, 10 + 3 * S.clips.length);
  return Math.round(T);
}
async function createOne(tplKey, idx, step, opts) {
  opts = opts || {};
  var tpl = getTpl(tplKey), voiceWanted = tpl.cuts && !opts.voiceOn ? false : opts.voiceOff ? false : opts.voiceOn ? true : CFG.voz === 'off' ? false : (tpl.voice || CFG.voz === 'siempre');
  step('plan', opts.plan ? 'Aplicando tus cambios…' : 'La IA está escribiendo el gancho, textos y caption…');
  var hookChoice = S.hook && idx === 0 ? S.hook : '';
  var target = opts.T || Math.round(targetSeconds(tpl, voiceWanted) * (LEARN.durMul || 1));
  var plan = opts.plan || await aiPlan(tpl, voiceWanted, hookChoice, target);
  if (voiceWanted && !plan.narration) plan.narration = localPlan(tpl, true, plan.hook).narration;
  var voice = opts.voice && voiceWanted ? opts.voice : null, voiceErr = '';
  if (voiceWanted && plan.narration && !voice) {
    step('voz', 'Generando la voz…');
    try { voice = await narrate(plan.narration, function (m) { step('voz', m); }); } catch (e) { voiceErr = 'No se pudo generar la voz (' + e.message + '). El reel salió con textos en pantalla; revisa tu internet la primera vez (se descarga la voz).'; }
  }
  step('arma', 'Armando cortes al ritmo…');
  var vids = S.clips.filter(function (c) { return c.kind === 'video'; });
  var T = target, voiceStart = .35, rr = rng(Date.now() + idx * 31);
  if (voice) T = opts.T ? Math.max(T, voice.dur + voiceStart + 1.2) : Math.max(T, Math.min(150, voice.dur + voiceStart + 2.4));
  if (tpl.cuts && voice && voice.dur + voiceStart + 1.2 > tpl.cloneDur) {
    // viral clonado + voz: se conserva SU ritmo de cortes y se repite el patrón del cuerpo hasta que cabe toda la voz
    var body = tpl.cuts.slice(1, -1).length ? tpl.cuts.slice(1, -1) : tpl.cuts.slice(), ext = [tpl.cuts[0]], tot0 = tpl.cuts[0], need = voice.dur + voiceStart + 1.2 - tpl.cuts[tpl.cuts.length - 1], k0 = 0;
    while (tot0 < need) { var d0 = body[k0++ % body.length]; ext.push(d0); tot0 += d0; }
    ext.push(tpl.cuts[tpl.cuts.length - 1]); tpl = Object.assign({}, tpl, { cuts: ext, cloneDur: tot0 + tpl.cuts[tpl.cuts.length - 1] }); T = tpl.cloneDur;
  } else if (tpl.cuts) T = tpl.cloneDur;
  // cada reel con su propio look y ritmo
  var look = opts.look || { hookY: [.2, .2, .26][Math.floor(rr() * 3)], hookFont: rr() < .7 ? 'bebas' : 'mont', subColor: [GOLD, GOLD, '#FF4D4D', '#3BE3A6'][Math.floor(rr() * 4)],
    pool: [['whip', 'zoom', 'dissolve'], ['zoom', 'dissolve', 'glitch'], ['whip', 'dissolve', 'flash'], ['dissolve', 'zoom'], ['zoom', 'spin', 'whip'], ['whip', 'glitch', 'zoom']][Math.floor(rr() * 6)], revTr: ['zoom', 'flash', 'zoom', 'dissolve'][Math.floor(rr() * 4)], pulse: rr() < .45,
    grade: (paramsOf(tpl).calm ? ['base', 'suave', 'calido'] : ['base', 'calido', 'punch', 'punch'])[Math.floor(rr() * (paramsOf(tpl).calm ? 3 : 4))] };
  // gancho de apertura: los primeros segundos con lo más llamativo (el resultado) y luego "rebobina" al inicio
  if (!opts.look || opts.hookMode) {
    var suspense = tpl.base === 'revelacion' || tpl.base === 'encuesta' || tpl.key === 'sanado', cityFirst = S.clips.some(function (c) { return c.city; });
    var hm = opts.hookMode || (LEARN.teaser === true ? 'teaser' : LEARN.teaser === false ? 'order' : (cityFirst ? 'order' : suspense ? (rr() < .3 ? 'teaser' : 'order') : (rr() < .65 ? 'teaser' : 'order')));
    look.hookMode = S.clips.length > 1 ? hm : 'order';
  }
  var music = null, grid, bpm = Math.round(tpl.bpm * (.88 + rr() * .24)), offset = 0, beat = null;
  if (S.audio === 'clone' && tpl.hasAudio) {
    var ab = await IDB.get(tpl.key);
    if (ab) { var cb = await decode(ab); music = { buffer: cb, beats: detectBeats(cb) }; bpm = music.beats.bpm; grid = music.beats.beats.slice(); if (!grid.length || grid[0] > .05) grid.unshift(0); }
  }
  if (S.audio === 'mine') {
    music = await prepareMusic();
    if (music) {
      bpm = music.beats.bpm;
      var revealGuess = T - clamp(T * .28, 2.6, 6);
      offset = Math.max(0, music.beats.drop - revealGuess);
      if (music.buffer.duration - offset < T) offset = Math.max(0, music.buffer.duration - T);
      if (!voice && music.buffer.duration < T) T = Math.max(8, music.buffer.duration - .2);
      grid = music.beats.beats.map(function (b) { return b - offset; }).filter(function (b) { return b >= 0; });
      if (grid.length < 4) grid = gridFor(bpm, T, 0); else if (grid[0] > 0.05) grid.unshift(0);
    }
  }
  if (!grid) grid = gridFor(bpm, T, 0);
  var edit = opts.edit || { cuts: LEARN.cuts, speed: LEARN.speed, trans: LEARN.trans, ramp: LEARN.ramp };
  var dropAt = music && S.audio === 'mine' && music.beats && music.beats.drop ? music.beats.drop - offset : 0;
  var edl = buildEDL({ tpl: tpl, T: T, grid: grid, plan: plan, words: voice ? voice.words : null, voiceStart: voiceStart, seed: Date.now() + idx * 977, clips: S.clips, look: look, edit: edit, musicSync: !!(music || S.audio === 'beat'), dropAt: dropAt });
  if (S.audio === 'beat') beat = { style: opts.beatStyle || (S.beatStyle && S.beatStyle !== 'auto' ? S.beatStyle : beatStyleFor(tpl, rr())), bpm: bpm, R: edl.reveal, hookEnd: edl.overlays[0] ? edl.overlays.filter(function (o) { return o.type === 'hook'; })[0].to : 2 };
  R._t.lastEDL = edl.shots.map(function (x) { return [x.role, x.clip.name, +x.outDur.toFixed(2), +(x.srcStart || 0).toFixed(2), +(x.speed || 1).toFixed(2), x.tr || '', x.rampType || '']; });
  step('audio', 'Mezclando audio…');
  var sfx = [];
  if (CFG.sfx && !edl.exact) {
    sfx.push({ t: .02, type: 'whoosh', d: .4 });
    // cada sonido empieza justo cuando empieza el efecto (la mitad de salida), no después
    edl.shots.forEach(function (x) {
      if (!x.tr) return;
      var a0 = x.outStart - (x.trOut || 0);
      if (x.tr === 'whip' || x.tr === 'zoom' || x.tr === 'spin') sfx.push({ t: a0 - .05, type: 'whoosh', d: (x.trOut || 0) + (x.trIn || .2) + .14 });
      else if (x.tr === 'glitch') sfx.push({ t: x.outStart - .04, type: 'click' });
      else if (x.tr === 'flash') sfx.push({ t: x.outStart - .02, type: 'click', v: .6 });
      else if (x.tr === 'rewind') sfx.push({ t: x.outStart - .04, type: 'rewind', d: .55 });
    });
    if (edl.reveal > 0 && !beat) { if (!music && edl.reveal > 3) sfx.push({ t: edl.reveal - 1.5, type: 'riser', d: 1.5 }); sfx.push({ t: edl.reveal, type: 'impact' }); }
  }
  var audio = await buildAudio({ T: T, voice: voice, voiceStart: voiceStart, music: music ? { buffer: music.buffer, offset: offset } : null, beat: beat, sfx: sfx });
  step('render', 'Creando el video (deja la app abierta)…');
  var prev = $('#rv-live');
  var out = await render(edl, audio, function (f, m) { step('render', m, f); }, prev);
  var res = { id: uid(), date: Date.now(), beatStyle: beat ? beat.style : '', tpl: tpl.key, tplName: tpl.name, emoji: tpl.emoji, hook: plan.hook, plan: plan, blob: out.blob, url: URL.createObjectURL(out.blob), T: T,
    look: look, edit: edit, voiceObj: voice, voiceWanted: voiceWanted, idx: idx,
    warn: [out.warn, voiceErr, plan.aiError ? 'La IA no respondió (' + plan.aiError + '); usé textos de la plantilla.' : ''].filter(Boolean).join(' '), voice: voice ? voice.engine : '', audioMode: S.audio, secs: out.secs };
  var h = history(); h.unshift({ id: res.id, date: res.date, tpl: res.tpl, tplName: res.tplName, hook: res.hook, T: Math.round(T), rating: 0, views: 0 }); lsSet(LS.hist, h.slice(0, 80));
  brain(opts && opts.edit ? 'rehízo' : 'creó', 'reel', plan.hook, 'formato: ' + tpl.name + ' · ' + Math.round(T) + ' s · ' + (voice ? 'con voz' : 'sin voz') + ' · música: ' + S.audio + (S.desc ? ' · tatuaje: ' + S.desc : '') + (S.about ? ' · de qué trata: ' + S.about : '') + (plan.caption ? ' · caption: ' + String(plan.caption).slice(0, 200) : ''));
  return res;
}

/* ═══════════════════════ 9 · INTERFAZ (asistente paso a paso) ═══════════════════════ */
var CSS = '\
#reels-app{position:fixed;inset:0;z-index:99990;background:#0b0b0b;color:#f2f2f2;display:none;flex-direction:column;font-family:"DM Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased}\
#reels-app.show{display:flex}\
#reels-app *{box-sizing:border-box}\
.rv-top{flex:none;display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #1b1b1b}\
.rv-ib{width:40px;height:40px;border-radius:12px;border:1px solid #232323;background:#131313;color:#ddd;font-size:18px;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}\
.rv-tt{flex:1;text-align:center;font-size:15px;font-weight:500;letter-spacing:.3px}\
.rv-steps{flex:none;display:flex;gap:6px;padding:12px 18px 4px;max-width:560px;width:100%;margin:0 auto}\
.rv-steps div{flex:1;text-align:center;font-size:11px;color:#666}\
.rv-steps div i{display:block;height:3px;border-radius:3px;background:#222;margin-bottom:6px}\
.rv-steps div.on{color:#3A8DDE}.rv-steps div.on i,.rv-steps div.ok i{background:#3A8DDE}.rv-steps div.ok{color:#aaa}\
.rv-body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch}\
.rv-page{max-width:560px;margin:0 auto;padding:18px 18px 28px;display:none}.rv-page.on{display:block}\
.rv-h1{font-size:24px;font-weight:500;margin:6px 0 6px;letter-spacing:-.2px}\
.rv-p{font-size:14px;color:#8d8d8d;line-height:1.5;margin:0 0 18px}\
.rv-up{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border:1.5px dashed #333;border-radius:18px;padding:28px 12px;cursor:pointer;color:#bbb;text-align:center}\
.rv-up b{font-size:16px;font-weight:500;color:#f2f2f2}.rv-up span{font-size:12.5px;color:#777}.rv-up .pl{width:46px;height:46px;border-radius:50%;background:#3A8DDE;color:#000;font-size:26px;display:flex;align-items:center;justify-content:center;margin-bottom:4px}\
.rv-thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px}\
.rv-th{position:relative;aspect-ratio:9/16;border-radius:12px;overflow:hidden;background:#151515}\
.rv-th img{width:100%;height:100%;object-fit:cover;display:block}\
.rv-th .n{position:absolute;left:6px;top:6px;width:20px;height:20px;border-radius:50%;background:rgba(0,0,0,.65);font-size:11px;display:flex;align-items:center;justify-content:center}\
.rv-th .k{position:absolute;left:6px;bottom:6px;font-size:10.5px;background:rgba(0,0,0,.65);padding:2px 6px;border-radius:6px}\
.rv-th .x{position:absolute;right:5px;top:5px;width:24px;height:24px;border-radius:50%;border:none;background:rgba(0,0,0,.65);color:#fff;font-size:12px;cursor:pointer}\
.rv-th .mv{position:absolute;right:5px;bottom:5px;display:flex;gap:3px}.rv-th .mv button{width:22px;height:22px;border-radius:6px;border:none;background:rgba(0,0,0,.65);color:#fff;font-size:11px;cursor:pointer;padding:0}\
.rv-th.load{display:flex;align-items:center;justify-content:center;color:#555;font-size:12px}\
.rv-lb{font-size:12.5px;color:#8d8d8d;margin:22px 0 8px}\
.rv-in{width:100%;background:#131313;border:1px solid #242424;border-radius:12px;color:#f2f2f2;padding:13px 14px;font:15px "DM Sans",sans-serif;outline:none}.rv-in:focus{border-color:#3A8DDE}\
.rv-row{display:flex;gap:8px;align-items:center}\
.rv-list{display:flex;flex-direction:column;gap:8px}\
.rv-it{display:flex;align-items:center;gap:12px;padding:13px 14px;border:1px solid #222;border-radius:14px;background:#121212;cursor:pointer;position:relative}\
.rv-it.on{border-color:#3A8DDE;background:#17140c}\
.rv-it .e{font-size:22px;width:30px;text-align:center;flex:none}\
.rv-it .t{flex:1;min-width:0}.rv-it .t b{display:block;font-size:15px;font-weight:500}.rv-it .t span{display:block;font-size:12.5px;color:#868686;line-height:1.4;margin-top:2px}\
.rv-it .r{width:20px;height:20px;border-radius:50%;border:1.5px solid #444;flex:none}.rv-it.on .r{border:6px solid #3A8DDE}\
.rv-it .del{position:absolute;right:42px;top:50%;transform:translateY(-50%);border:none;background:none;color:#666;font-size:14px;cursor:pointer}\
.rv-tag{display:inline-block;font-style:normal;font-size:10px;color:#000;background:#3A8DDE;border-radius:6px;padding:1px 6px;margin-left:6px;vertical-align:2px;font-weight:600}\
.rv-more{margin-top:14px;border:1px solid #222;border-radius:14px;background:#101010}\
.rv-more>summary{list-style:none;cursor:pointer;padding:14px;font-size:14px;color:#cfcfcf;display:flex;justify-content:space-between}.rv-more>summary::-webkit-details-marker{display:none}.rv-more>summary:after{content:"+";color:#777}.rv-more[open]>summary:after{content:"–"}\
.rv-more .in{padding:0 14px 16px}\
.rv-seg{display:flex;background:#131313;border:1px solid #232323;border-radius:12px;padding:3px;gap:3px}.rv-seg button{flex:1;border:none;background:none;color:#999;padding:10px 4px;border-radius:9px;font:13.5px "DM Sans",sans-serif;cursor:pointer}.rv-seg button.on{background:#3A8DDE;color:#000;font-weight:600}\
.rv-chips{display:flex;flex-wrap:wrap;gap:6px}.rv-chip{border:1px solid #262626;background:#131313;color:#ccc;border-radius:20px;padding:8px 12px;font:13px "DM Sans",sans-serif;cursor:pointer;text-align:left}.rv-chip.on{border-color:#3A8DDE;color:#fff}.rv-chip em{color:#3A8DDE;font-style:normal}\
.rv-link{background:none;border:none;color:#3A8DDE;font:13.5px "DM Sans",sans-serif;padding:8px 0;cursor:pointer}\
.rv-foot{flex:none;border-top:1px solid #1b1b1b;padding:12px 16px calc(12px + env(safe-area-inset-bottom));display:flex;gap:10px;max-width:560px;width:100%;margin:0 auto}\
.rv-b{flex:1;border:none;border-radius:14px;padding:15px;font:600 15.5px "DM Sans",sans-serif;cursor:pointer;background:#3A8DDE;color:#000}\
.rv-b:disabled{opacity:.35;cursor:default}.rv-b.g{background:#1a1a1a;color:#ddd;flex:0 0 auto;padding:15px 20px}\
.rv-b.full{width:100%;flex:none}\
.rv-mic{width:48px;height:48px;border-radius:12px;border:1px solid #242424;background:#131313;color:#3A8DDE;font-size:18px;cursor:pointer;flex:none}.rv-mic.on{background:#CC0000;color:#fff}\
.rv-make{text-align:center}\
.rv-live{width:180px;height:320px;border-radius:16px;background:#000;display:block;margin:8px auto 18px;border:1px solid #222}\
.rv-bar{height:4px;background:#1f1f1f;border-radius:4px;overflow:hidden;margin:0 auto;max-width:320px}.rv-bar i{display:block;height:100%;width:0;background:#3A8DDE;transition:width .3s}\
.rv-chk{list-style:none;padding:0;margin:18px auto 0;max-width:320px;text-align:left}.rv-chk li{font-size:14px;color:#555;padding:6px 0;display:flex;gap:10px;align-items:center}.rv-chk li:before{content:"";width:16px;height:16px;border-radius:50%;border:1.5px solid #333;flex:none}\
.rv-chk li.now{color:#f2f2f2}.rv-chk li.now:before{border-color:#3A8DDE;border-top-color:transparent;animation:rvspin .8s linear infinite}.rv-chk li.ok{color:#9a9a9a}.rv-chk li.ok:before{content:"✓";border:none;background:#3A8DDE;color:#000;font-size:11px;display:flex;align-items:center;justify-content:center}\
@keyframes rvspin{to{transform:rotate(360deg)}}\
.rv-msg{font-size:12.5px;color:#8a8a8a;margin-top:10px;min-height:18px}\
.rv-err{background:#1c1010;border:1px solid #3a1d1d;color:#f0b0a0;border-radius:14px;padding:14px;font-size:14px;line-height:1.5;margin:10px 0;text-align:left}\
.rv-res video{width:100%;max-height:62vh;border-radius:16px;background:#000;display:block}\
.rv-res+.rv-res{margin-top:28px;padding-top:22px;border-top:1px solid #1d1d1d}\
.rv-acts{display:flex;gap:8px;margin-top:12px}\
.rv-card{background:#121212;border:1px solid #1f1f1f;border-radius:14px;padding:13px 14px;margin-top:10px;font-size:13.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word}\
.rv-card .l{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#8a8a8a;margin-bottom:6px;white-space:normal}\
.rv-card .l button{background:#1d1d1d;border:none;color:#ddd;border-radius:8px;padding:5px 10px;font:12px "DM Sans",sans-serif;cursor:pointer}\
.rv-warn{font-size:12.5px;color:#d9a441;margin-top:10px;line-height:1.45}\
.rv-rate{display:flex;align-items:center;gap:6px;margin-top:12px;font-size:13px;color:#8a8a8a}.rv-rate button{border:1px solid #262626;background:#131313;border-radius:10px;font-size:17px;padding:6px 11px;cursor:pointer}.rv-rate button.on{border-color:#3A8DDE}\
.rv-sheet{position:absolute;inset:0;background:#0b0b0b;z-index:5;display:none;flex-direction:column}.rv-sheet.on{display:flex}\
.rv-sec{margin-bottom:26px}.rv-sec h3{font-size:16px;font-weight:500;margin:0 0 4px}\
.rv-hi{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #1a1a1a;font-size:13px}.rv-hi .hk{flex:1;min-width:0}.rv-hi .hk small{display:block;color:#666;font-size:11.5px;margin-top:2px}.rv-hi input{width:86px;background:#131313;border:1px solid #242424;border-radius:8px;color:#eee;padding:7px;font-size:12.5px}\
.rv-a{color:#3A8DDE;font-size:13.5px;line-height:1.9;text-decoration:none;display:block}\
.rv-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#1d1d1d;color:#eee;padding:11px 16px;border-radius:12px;font-size:13.5px;z-index:99999;max-width:88%;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.5)}\
.rv-clone{margin-top:10px;padding:14px;border:1px solid #2a2414;background:#14110a;border-radius:14px;display:none}.rv-clone.on{display:block}\
.rv-vcard{margin-top:12px;padding:14px;border:1px solid #2a2414;background:#14110a;border-radius:14px;font-size:13px;line-height:1.5;color:#bdbdbd}.rv-vcard b{display:block;color:#f2f2f2;font-size:14.5px;font-weight:500;margin-bottom:2px}.rv-vcard ol{margin:8px 0 10px;padding-left:18px}.rv-vcard a{color:#3A8DDE}.rv-vcard small{display:block;color:#7a7a7a;margin-top:8px;font-size:11.5px}\
.rv-ok{margin-top:10px;font-size:13px;color:#7fd39b}\
.rv-hint{font-size:12px;color:#777;line-height:1.45;margin-top:10px}\
.rv-th .pin{position:absolute;left:5px;bottom:28px;width:26px;height:26px;border-radius:50%;border:none;background:rgba(0,0,0,.6);font-size:12px;cursor:pointer;opacity:.55;padding:0}.rv-th .pin.on{background:#3A8DDE;opacity:1}\
.rv-dd{border:1px solid #2a2a2a;border-radius:14px;background:#121212;overflow:hidden}\
.rv-dd-h{width:100%;display:flex;align-items:center;gap:12px;padding:14px;background:none;border:none;color:#f2f2f2;text-align:left;cursor:pointer;font-family:inherit}\
.rv-dd-h .e,.rv-row-it .e{font-size:22px;width:30px;text-align:center;flex:none}.rv-dd-h .t,.rv-row-it .t{flex:1;min-width:0}.rv-dd-h b,.rv-row-it b{display:block;font-size:15px;font-weight:500}.rv-dd-h small,.rv-row-it small{display:block;font-size:12px;color:#868686;line-height:1.35;margin-top:2px}\
.rv-dd-h .ar{color:#3A8DDE;font-size:16px;transition:transform .2s}.rv-dd.open .rv-dd-h .ar{transform:rotate(180deg)}\
.rv-dd-l{display:none;border-top:1px solid #222;max-height:56vh;overflow-y:auto}.rv-dd.open .rv-dd-l{display:block}\
.rv-grp{font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#3A8DDE;padding:12px 14px 4px}\
.rv-row-it{display:flex;align-items:center;gap:12px;padding:11px 14px;cursor:pointer;position:relative}.rv-row-it.on{background:#17140c}.rv-row-it.on b{color:#3A8DDE}.rv-row-it .del{border:none;background:none;color:#666;font-size:14px;cursor:pointer}\
.rv-edit{margin-top:14px;padding:14px;border:1px solid #2a2414;background:#14110a;border-radius:14px}.rv-edit .l{font-size:14px;font-weight:500;margin-bottom:10px}\
.rv-clone ol{margin:0 0 12px;padding-left:18px;color:#b9b9b9;font-size:13px;line-height:1.6}\
';
var STEPS = ['Material', 'Estilo', 'Audio'];
function toast(m) { var t = document.createElement('div'); t.className = 'rv-toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3200); }
function hookHTML(s) { return esc(String(s)).replace(/\*([^*]+)\*/g, '<em>$1</em>'); }

function build() {
  if (root) return;
  var st = document.createElement('style'); st.id = 'reels-css'; st.textContent = CSS; document.head.appendChild(st);
  if (!document.querySelector('link[data-reels-font]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&display=swap'; l.setAttribute('data-reels-font', '1'); document.head.appendChild(l); }
  root = document.createElement('div'); root.id = 'reels-app';
  root.innerHTML = ''
    + '<div class="rv-top"><button class="rv-ib" id="rv-back" aria-label="Atrás">←</button><div class="rv-tt" id="rv-tt">Crear reel</div><button class="rv-ib" id="rv-gear" aria-label="Ajustes">⚙</button></div>'
    + '<div class="rv-steps" id="rv-steps">' + STEPS.map(function (x) { return '<div><i></i>' + x + '</div>'; }).join('') + '</div>'
    + '<div class="rv-body" id="rv-body">'
    // PASO 1
    + '<div class="rv-page" data-p="1"><div class="rv-h1">Sube tu tatuaje</div><p class="rv-p">Súbelos en el orden en que quieres que salgan: el primero abre el video y el último es el resultado. Puedes moverlos con ‹ ›.</p>'
    + '<label class="rv-up" for="rv-file"><div class="pl">＋</div><b>Elegir videos y fotos</b><span>Puedes elegir varios a la vez</span></label><input type="file" id="rv-file" accept="video/*,image/*" multiple hidden>'
    + '<div class="rv-thumbs" id="rv-clips"></div><div class="rv-hint" id="rv-city-hint">📍 Toca el pin en los clips que son de tu ciudad: el video empezará hablándole a la gente de ahí.</div>'
    + '<div class="rv-lb">¿Qué tatuaje es? (opcional)</div><div class="rv-row"><input class="rv-in" id="rv-desc" placeholder="Ej. carpa koi con flor de cerezo"><button class="rv-mic" data-for="rv-desc" aria-label="Dictar">🎤</button></div>'
    + '<div class="rv-lb">¿De qué quieres que trate el video? (opcional)</div><div class="rv-row" style="align-items:flex-start"><textarea class="rv-in" id="rv-about" rows="3" style="resize:none" placeholder="Ej. que explique que el koi significa perseverancia, que fueron 6 horas y que es su primer tatuaje a color"></textarea><button class="rv-mic" data-for="rv-about" aria-label="Dictar">🎤</button></div></div>'
    // PASO 2
    + '<div class="rv-page" data-p="2"><div class="rv-h1">Elige el estilo</div><p class="rv-p">Si no sabes cuál, deja «Automático».</p>'
    + '<div class="rv-dd" id="rv-dd"><button class="rv-dd-h" id="rv-dd-h"></button><div class="rv-dd-l" id="rv-tpls"></div></div>'
    + '<div class="rv-lb">Duración del reel</div><div class="rv-seg" id="rv-dur"><button data-d="auto">Auto</button><button data-d="15">15 s</button><button data-d="30">30 s</button><button data-d="60">1 min</button><button data-d="120">2 min</button></div>'
    + '<div class="rv-hint">En «Auto» se ajusta a tu material: pocos clips → reel corto, muchos clips → 1 o 2 minutos.</div>'
    + '<button class="rv-link" id="rv-cl-toggle">🔁 Copiar un video viral que te gustó</button>'
    + '<div class="rv-clone" id="rv-clone"><ol><li>Guarda el video en tu celular (TikTok: Compartir → Guardar video. Instagram: grabación de pantalla).</li><li>Súbelo aquí. La app copia sus cortes, su ritmo y su audio.</li></ol>'
    + '<label class="rv-up" for="rv-cl-file" style="padding:16px"><b id="rv-cl-fname">Subir el video viral</b><span>Máximo 90 segundos</span></label><input type="file" id="rv-cl-file" accept="video/*" hidden>'
    + '<div class="rv-lb">Link (opcional)</div><input class="rv-in" id="rv-cl-link" placeholder="Pega el link si quieres guardarlo">'
    + '<div class="rv-lb">¿Qué pasa en el video? (opcional, ayuda a los textos)</div><input class="rv-in" id="rv-cl-what" placeholder="Ej. texto POV y al final gira el brazo">'
    + '<button class="rv-b full" id="rv-cl-go" style="margin-top:14px">Copiar este viral</button><div class="rv-msg" id="rv-cl-st"></div></div></div>'
    // PASO 3
    + '<div class="rv-page" data-p="3"><div class="rv-h1">Música y voz</div><p class="rv-p">Los cortes siempre van al ritmo.</p>'
    + '<div class="rv-list" id="rv-audio">'
    + '<div class="rv-it" data-a="trend"><div class="e">🔥</div><div class="t"><b>Audio en tendencia<i class="rv-tag">MEJOR</i></b><span>Al subirlo a Instagram o TikTok le pones el audio que está pegando. El algoritmo te empuja más.</span></div><div class="r"></div></div>'
    + '<div class="rv-it" data-a="clone" id="rv-a-clone" style="display:none"><div class="e">🔁</div><div class="t"><b>Audio del viral</b><span>El mismo audio del video que copiaste.</span></div><div class="r"></div></div>'
    + '<div class="rv-it" data-a="mine"><div class="e">🎵</div><div class="t"><b>Audio de un TikTok o mi canción</b><span id="rv-music-st">Usa el audio de cualquier video o canción; los cortes caen en cada golpe.</span></div><div class="r"></div></div>'
    + '<div class="rv-clone" id="rv-tk"><ol><li>Pega el link y ábrelo, o búscalo en TikTok.</li><li>En TikTok: Compartir → <b>Guardar video</b> (en Instagram: grabación de pantalla).</li><li>Súbelo aquí: tomo su audio completo y su ritmo.</li></ol>'
    + '<div class="rv-row"><input class="rv-in" id="rv-tk-link" placeholder="Link del TikTok (opcional)"><button class="rv-b g" id="rv-tk-open" style="flex:0 0 auto;padding:13px 16px">Abrir ↗</button></div>'
    + '<button class="rv-b full" id="rv-tk-up" style="margin-top:10px">Subir el video o el audio</button>'
    + '<div class="rv-hint">Con solo el link no se puede: TikTok no deja que una app web descargue sus videos.</div></div>'
    + '<div class="rv-it" data-a="beat"><div class="e">🥁</div><div class="t"><b>Música INKBOT</b><span>Libre de derechos, al ritmo de los cortes y con golpe en el resultado.</span></div><div class="r"></div></div>'
    + '<div class="rv-seg" id="rv-bstyle" style="display:none;flex-wrap:wrap;margin:8px 0 4px"><button data-b="auto">Automático</button><button data-b="taiko">Taiko japonés</button><button data-b="phonk">Phonk</button><button data-b="trap">Trap japonés</button><button data-b="lofi">Lo-fi</button><button data-b="drill">Drill</button></div>'
    + '</div><input type="file" id="rv-music" accept="audio/*,video/mp4" hidden>'
    + '<div class="rv-lb">Voz narrando</div><div class="rv-seg" id="rv-voz"><button data-v="auto">Automático</button><button data-v="siempre">Sí</button><button data-v="off">No</button></div>'
    + '<div class="rv-lb">Tipo de voz</div><div class="rv-row"><div class="rv-seg" id="rv-gen" style="flex:1"><button data-g="hombre">Hombre</button><button data-g="mujer">Mujer</button></div><button class="rv-b g" id="rv-listen" style="padding:12px 16px">▶ Escuchar</button></div>'
    + '<div class="rv-vnat" id="rv-vnat"></div>'
    + '<details class="rv-more"><summary>Más opciones</summary><div class="in">'
    + '<div class="rv-lb" style="margin-top:4px">Texto del primer segundo</div><div class="rv-chips" id="rv-hooks"></div>'
    + '<button class="rv-link" id="rv-hooks-ai">✨ Proponer textos con IA</button>'
    + '<input class="rv-in" id="rv-hook-own" placeholder="O escribe el tuyo (*palabra* = resaltada)">'
    + '<div class="rv-lb">¿Cuántas versiones?</div><div class="rv-seg" id="rv-ver"><button data-n="1">1</button><button data-n="2">2</button><button data-n="3">3</button></div>'
    + '<div class="rv-lb">Mostrar mi usuario (<span id="rv-hname"></span>)</div><div class="rv-seg" id="rv-showh"><button data-h="1">Sí</button><button data-h="0">No</button></div>'
    + '<div class="rv-lb">Efectos de sonido (whoosh en transiciones)</div><div class="rv-seg" id="rv-sfx"><button data-x="1">Sí</button><button data-x="0">No</button></div>'
    + '</div></details></div>'
    // PASO 4 · crear / resultado
    + '<div class="rv-page rv-make" data-p="4"><div id="rv-making"><div class="rv-h1" id="rv-mk-t">Creando tu reel</div><p class="rv-p" style="margin-bottom:6px">La pantalla se queda encendida. Si minimizas la app, se pausa y sigue sola cuando regreses. Al terminar se guarda en ⚙ Tus reels.</p>'
    + '<canvas class="rv-live" id="rv-live" width="180" height="320"></canvas><div class="rv-bar"><i id="rv-bar"></i></div>'
    + '<ul class="rv-chk" id="rv-chk"><li data-k="analiza">Buscando los mejores momentos</li><li data-k="plan">Escribiendo gancho y caption</li><li data-k="voz">Grabando la voz</li><li data-k="arma">Armando los cortes al ritmo</li><li data-k="render">Creando el video</li></ul><div class="rv-msg" id="rv-msg"></div></div>'
    + '<div id="rv-results" style="text-align:left"></div></div>'
    + '</div>'
    + '<div class="rv-foot" id="rv-foot"><button class="rv-b g" id="rv-prev">Atrás</button><button class="rv-b" id="rv-next">Siguiente</button></div>'
    // HOJA DE AJUSTES
    + '<div class="rv-sheet" id="rv-sheet"><div class="rv-top"><span style="width:40px"></span><div class="rv-tt">Ajustes</div><button class="rv-ib" id="rv-sheet-x">✕</button></div><div class="rv-body"><div class="rv-page on">'
    + '<div class="rv-sec"><h3>Tus reels</h3><p class="rv-p">Los últimos 8 quedan guardados en tu celular (⬇). Pon las vistas cuando los publiques: la app aprende qué te funciona.</p><div id="rv-hist"></div></div>'
    + '<div class="rv-sec"><h3>Tu marca</h3>'
    + '<div class="rv-lb">Usuario</div><input class="rv-in" id="rv-c-handle"><div class="rv-lb">Ciudad</div><input class="rv-in" id="rv-c-ciudad"><div class="rv-lb">Estilo</div><input class="rv-in" id="rv-c-estilo"><div class="rv-lb">Texto final</div><input class="rv-in" id="rv-c-cta">'
    + '<div class="rv-lb">Texto final («Agenda por DM»)</div><div class="rv-seg" id="rv-c-marca"><button data-m="1">Sí</button><button data-m="0">No</button></div></div>'
    + '<div class="rv-sec"><h3>Voz</h3><p class="rv-p">La voz natural ya es gratis y sin llaves. Opcional: con una llave gratis de Google AI Studio se usa la voz premium de Google y los textos salen al instante.</p><input class="rv-in" id="rv-c-gem" type="password" placeholder="Llave gratis de Gemini (AIza…)"><div style="height:8px"></div><input class="rv-in" id="rv-c-eleven" type="password" placeholder="Llave de ElevenLabs (opcional)"></div>'
    + '<div class="rv-sec"><h3>🧠 Tu cerebro de tatuaje</h3><div class="rv-p" id="rv-brain" style="white-space:pre-wrap;max-height:260px;overflow:auto"></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="rv-b g" id="rv-brain-go" style="padding:10px 14px">Aprender ahora</button><a class="rv-b g" href="../Neural-Brain-Claude/" target="_blank" rel="noopener" style="padding:10px 14px;text-decoration:none">Abrir Neural Brain</a></div></div>'
    + '<div class="rv-sec"><h3>Lo que la app aprendió de ti</h3><div class="rv-p" id="rv-learn" style="white-space:pre-wrap"></div><button class="rv-b g" id="rv-learn-reset" style="padding:10px 14px">Olvidar mis gustos</button></div>'
    + '<div class="rv-sec"><h3>IA de textos</h3><p class="rv-p" id="rv-ai-info"></p></div>'
    + '<div class="rv-sec"><h3>¿Qué está pegando?</h3><a class="rv-a" target="_blank" rel="noopener" href="https://ads.tiktok.com/business/creativecenter/inspiration/popular/music/pc/es">Canciones en tendencia de TikTok ↗</a><a class="rv-a" target="_blank" rel="noopener" href="https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/es">Hashtags en tendencia de TikTok ↗</a><p class="rv-p" style="margin-top:6px">En Instagram, los audios con la flechita ↗ son los que están en tendencia.</p></div>'
    + '<button class="rv-b full" id="rv-c-save">Guardar</button></div></div></div>';
  document.body.appendChild(root);
  wire();
}

var UI = { step: 1 };
function go(n) {
  UI.step = n;
  $$('.rv-page[data-p]', root).forEach(function (p) { p.classList.toggle('on', +p.dataset.p === n); });
  $$('#rv-steps div', root).forEach(function (d, i) { d.classList.toggle('on', i + 1 === n); d.classList.toggle('ok', i + 1 < n || n === 4); });
  $('#rv-steps').style.display = n === 4 ? 'none' : 'flex';
  $('#rv-tt').textContent = n === 4 ? (S.busy ? 'Creando…' : 'Tu reel') : 'Crear reel';
  footer(); $('#rv-body').scrollTop = 0;
}
function footer() {
  var prev = $('#rv-prev'), next = $('#rv-next'), n = UI.step;
  $('#rv-foot').style.display = n === 4 && S.busy ? 'none' : 'flex';
  prev.style.display = n === 1 ? 'none' : 'block';
  if (n === 1) { next.textContent = 'Siguiente'; next.disabled = !S.clips.length; }
  else if (n === 2) { next.textContent = 'Siguiente'; next.disabled = false; prev.textContent = 'Atrás'; }
  else if (n === 3) { next.textContent = S.versions > 1 ? 'Crear ' + S.versions + ' reels ⚡' : 'Crear reel ⚡'; next.disabled = false; prev.textContent = 'Atrás'; }
  else { prev.textContent = 'Nuevo tatuaje'; next.textContent = 'Otra versión'; next.disabled = false; }
}
function wire() {
  $('#rv-back').onclick = function () {
    if (S.busy) return toast('Espera a que termine el video');
    if (UI.step > 1 && UI.step < 4) return go(UI.step - 1);
    if (UI.step === 4) return go(3);
    var b = document.getElementById('btn-back'); if (b) b.click(); else R.hide();
  };
  $('#rv-prev').onclick = function () {
    if (UI.step === 4) { resetAll(); return go(1); }
    go(UI.step - 1);
  };
  $('#rv-next').onclick = function () {
    if (UI.step === 1) { if (!S.clips.length) return toast('Sube al menos un video o foto'); return go(2); }
    if (UI.step === 2) return go(3);
    if (UI.step === 3) return createAll();
    if (UI.step === 4) return go(2);
  };
  $('#rv-gear').onclick = function () { fillSettings(); $('#rv-sheet').classList.add('on'); };
  $('#rv-sheet-x').onclick = function () { $('#rv-sheet').classList.remove('on'); };
  $('#rv-file').onchange = function (e) { addFiles(e.target.files); e.target.value = ''; };
  $('#rv-desc').oninput = function (e) { S.desc = e.target.value.trim(); };
  $$('.rv-mic', root).forEach(function (b) { b.onclick = function () { dictate(b); }; });
  $('#rv-about').oninput = function (e) { S.about = e.target.value.trim(); };
  // clonar viral
  $('#rv-dd-h').onclick = function () { $('#rv-dd').classList.toggle('open'); };
  segWire('#rv-dur', 'd', function (v) { S.dur = v; }, function () { return S.dur || 'auto'; });
  $('#rv-cl-toggle').onclick = function () { $('#rv-clone').classList.toggle('on'); };
  $('#rv-cl-file').onchange = function (e) { var f = e.target.files[0]; if (!f) return; S.cloneFile = f; $('#rv-cl-fname').textContent = '✓ ' + f.name; e.target.value = ''; };
  $('#rv-cl-go').onclick = function () {
    var what = $('#rv-cl-what').value.trim(), link = $('#rv-cl-link').value.trim(), b = this, file = S.cloneFile, st = $('#rv-cl-st');
    if (!file) return toast('Primero sube el video viral');
    b.disabled = true; b.textContent = 'Copiando…';
    cloneFromVideo(file, link, what, function (m) { st.textContent = m; }).then(function (t) {
      var c = customTpls(); c.unshift(t); lsSet(LS.tpl, c.slice(0, 30));
      S.tpl = t.id; if (t.hasAudio) S.audio = 'clone'; S.cloneFile = null;
      $('#rv-cl-fname').textContent = 'Subir el video viral'; $('#rv-cl-what').value = ''; $('#rv-cl-link').value = '';
      st.textContent = '✓ Copiado: ' + t.cuts.length + ' cortes' + (t.hasAudio ? ' y el audio' : '') + '. Ya está seleccionado arriba.';
      renderTpls(); renderAudio(); renderHooks();
    }).catch(function (e) { st.textContent = '⚠ ' + e.message; }).then(function () { b.disabled = false; b.textContent = 'Copiar este viral'; });
  };
  // audio
  $$('.rv-it', $('#rv-audio')).forEach(function (o) {
    o.onclick = function () { S.audio = o.dataset.a; renderAudio(); };
  });
  $$('#rv-bstyle button').forEach(function (b) { b.onclick = function () { S.beatStyle = b.dataset.b; renderAudio(); };
  });
  $('#rv-tk-up').onclick = function () { $('#rv-music').click(); };
  $('#rv-tk-open').onclick = function () { var u = $('#rv-tk-link').value.trim(); if (/^https?:\/\//.test(u)) window.open(u, '_blank', 'noopener'); else window.open('https://www.tiktok.com/', '_blank', 'noopener'); };
  $('#rv-music').onchange = function (e) {
    var f = e.target.files[0]; if (!f) return; S.musicFile = f; S.music = null; $('#rv-music-st').textContent = 'Leyendo el ritmo…';
    prepareMusic().then(function (m) { $('#rv-music-st').textContent = '✓ Audio listo: ' + f.name + ' · ' + Math.round(m.buffer.duration) + ' s · ' + Math.round(m.beats.bpm) + ' BPM'; })
      .catch(function () { S.musicFile = null; $('#rv-music-st').textContent = '⚠ No se pudo leer ese audio. Prueba con un MP3.'; });
  };
  segWire('#rv-voz', 'v', function (v) { CFG.voz = v; saveCfg(); }, function () { return ['auto', 'siempre', 'off'].indexOf(CFG.voz) >= 0 ? CFG.voz : 'auto'; });
  segWire('#rv-ver', 'n', function (v) { S.versions = +v; footer(); }, function () { return String(S.versions); });
  segWire('#rv-gen', 'g', function (v) { CFG.genero = v; saveCfg(); }, function () { return CFG.genero; });
  segWire('#rv-showh', 'h', function (v) { CFG.showHandle = v === '1'; saveCfg(); }, function () { return CFG.showHandle ? '1' : '0'; });
  segWire('#rv-sfx', 'x', function (v) { CFG.sfx = v === '1'; saveCfg(); }, function () { return CFG.sfx ? '1' : '0'; });
  $('#rv-hname').textContent = CFG.handle;
  $('#rv-listen').onclick = function () {
    var b = this; if (b.disabled) return; b.disabled = true; b.textContent = '…';
    narrate('Hola, así quedó este tatuaje. ¿Qué te parece? Agenda tu cita por mensaje.', function (m) { $('#rv-vnat').innerHTML = '<div class="rv-ok" style="color:#E8B64A">' + esc(m) + '</div>'; })
      .then(function (r) { renderVoice(); var a = new Audio(URL.createObjectURL(new Blob([toWav(r.buffer, 15)], { type: 'audio/wav' }))); a.play(); toast(r.engine); })
      .catch(function (e) { renderVoice(); toast('No se pudo: ' + e.message); }).then(function () { b.disabled = false; b.textContent = '▶ Escuchar'; });
  };
  renderVoice();
  segWire('#rv-c-marca', 'm', function (v) { CFG.marca = v === '1'; saveCfg(); }, function () { return CFG.marca ? '1' : '0'; });
  $('#rv-hooks-ai').onclick = function () {
    var b = this; b.disabled = true; b.textContent = '✨ Escribiendo… (la IA gratis puede tardar ~1 min)';
    aiHooks().then(function (g) { S.hooksAI = g; S.hook = ''; renderHooks(); }).catch(function (e) { toast('IA: ' + e.message); })
      .then(function () { b.disabled = false; b.textContent = '✨ Proponer textos con IA'; });
  };
  $('#rv-hook-own').oninput = function (e) { S.hook = e.target.value.trim(); $$('.rv-chip', $('#rv-hooks')).forEach(function (c) { c.classList.toggle('on', !S.hook && c.dataset.h === ''); }); };
  $('#rv-c-save').onclick = function () {
    ['handle', 'ciudad', 'estilo', 'cta'].forEach(function (k) { CFG[k] = $('#rv-c-' + k).value.trim(); });
    $('#rv-hname').textContent = CFG.handle; CFG.elevenKey = $('#rv-c-eleven').value.trim(); setGemKey($('#rv-c-gem').value.trim()); saveCfg(); renderVoice(); fitCache = {}; renderHooks(); toast('Guardado'); $('#rv-sheet').classList.remove('on');
  };
  renderTpls(); renderHooks(); renderAudio(); renderClips(); go(1);
}
function setGemKey(k) {
  CFG.geminiKey = k || ''; saveCfg();
  // la misma llave hace que los textos con IA salgan al instante
  try { if (k && window.INKAI && INKAI.getCfg().provider === 'auto') INKAI.setCfg({ provider: 'gemini', keys: { gemini: k } }); } catch (e) {}
}
function renderVoice() {
  var box = $('#rv-vnat'); if (!box) return;
  box.innerHTML = geminiKey() ? '<div class="rv-ok">✓ Voz premium de Google activada</div>'
    : '<div class="rv-ok" style="color:#9a9a9a">Voz natural gratis: la primera vez se descarga (~140 MB, mejor con wifi) y queda guardada en tu celular.</div>';
}
function learnText() {
  function d(x, a, b) { return x <= -1 ? a : x >= 1 ? b : 'normal'; }
  return 'Cortes: ' + d(LEARN.cuts, 'pocos, tomas largas', 'muchos') + ' · Velocidad: ' + d(LEARN.speed, 'natural', 'rápida') + ' · Transiciones: ' + d(LEARN.trans, 'pocas', 'muchas')
    + ' · Cámara lenta: ' + d(LEARN.ramp || 0, 'poca', 'mucha') + (LEARN.teaser === true ? ' · Abre con el resultado' : LEARN.teaser === false ? ' · Sin resultado al inicio' : '')
    + (LEARN.durMul && Math.abs(LEARN.durMul - 1) > .05 ? ' · Duración: ' + (LEARN.durMul > 1 ? 'más largos' : 'más cortos') : '')
    + (LEARN.notes.length ? '\n• ' + LEARN.notes.slice(-8).join('\n• ') : '\nCada vez que le pidas cambios a un reel, aquí se va guardando lo que te gusta.');
}
function fillSettings() {
  $('#rv-learn').textContent = learnText();
  (function paintBrain() {
    var el = $('#rv-brain'), go = $('#rv-brain-go'); if (!el) return;
    var B = window.BRAIN, st = B ? B.status() : null, l = B && B.learned();
    if (!B) { el.textContent = 'No disponible.'; go.style.display = 'none'; return; }
    if (!st.user) { el.textContent = 'Sin conectar. Conéctalo desde el menú principal (🧠 Cerebro de tatuaje) con tu cuenta de Neural Brain: guarda lo que te gusta y lo que no, aprende solo cada día y lo usa en todos tus reels, historias y diccionario.'; go.textContent = 'Conectar'; go.onclick = function () { B.login().then(paintBrain).catch(function (e) { toast(e.message); }); }; return; }
    el.textContent = l && l.text ? 'Aprendió ' + st.ago + ':\n\n' + String(l.text).replace(/^#+\s*/gm, '').replace(/\*\*/g, '') : 'Conectado. Todavía no aprende: califica tus reels (🔥👍👎), pon sus vistas y pide cambios; aprende solo cada día.';
    go.textContent = st.learning ? 'Aprendiendo…' : 'Aprender ahora';
    go.onclick = function () { if (st.learning) return; go.textContent = 'Aprendiendo…'; B.learnNow().then(function () { toast('Aprendido'); paintBrain(); }).catch(function (e) { toast(e.message || 'La IA no respondió'); paintBrain(); }); };
  })();
  $('#rv-learn-reset').onclick = function () { LEARN = { cuts: -1, speed: 0, trans: 0, ramp: 0, teaser: null, durMul: 1, notes: [] }; saveLearn(); $('#rv-learn').textContent = learnText(); toast('Listo, empiezo de cero'); };
  ['handle', 'ciudad', 'estilo', 'cta'].forEach(function (k) { $('#rv-c-' + k).value = CFG[k] || ''; });
  $('#rv-c-eleven').value = CFG.elevenKey || ''; $('#rv-c-gem').value = CFG.geminiKey || '';
  var I = window.INKAI, own = I && I.getCfg && I.getCfg().provider !== 'auto';
  $('#rv-ai-info').textContent = own ? 'Usando tu IA: ' + (I.PROV[I.getCfg().provider] || {}).label + '. Se cambia en el menú principal de INKBOT.'
    : 'Gratis, sin cuentas ni ventanas (Pollinations). Responde más o menos 1 vez por minuto. Si quieres que sea instantánea, en el menú principal de INKBOT pon una llave gratis de Gemini o Groq.';
  renderHistory();
}
function segWire(sel, attr, onSet, getV) {
  var box = $(sel), btns = $$('button', box);
  function paint() { var v = getV(); btns.forEach(function (b) { b.classList.toggle('on', b.dataset[attr] === v); }); }
  btns.forEach(function (b) { b.onclick = function () { onSet(b.dataset[attr]); paint(); }; }); paint();
}
// Miniaturas como imagen (no se dejan videos abiertos: los celulares tienen pocos decodificadores)
var thumbQ = Promise.resolve();
function makeThumb(c) {
  thumbQ = thumbQ.then(async function () {
    if (c.thumb) return;
    if (c.kind === 'image') { c.thumb = c.url; renderClips(); return; }
    var v = null;
    try {
      v = await openVideo(c, 2); c.dur = v.duration; await seek(v, Math.min(1, v.duration / 3));
      var cv = document.createElement('canvas'), sc = 220 / Math.max(v.videoWidth, v.videoHeight); cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc);
      cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); c.thumb = cv.toDataURL('image/jpeg', .7);
    } catch (e) { c.thumb = 'x'; c.thumbErr = true; }
    release(v); renderClips();
  });
}
function addFiles(list) {
  var files = Array.prototype.slice.call(list || []).filter(function (f) { return /^(video|image)\//.test(f.type) || /\.(mp4|mov|m4v|webm|3gp|jpe?g|png|webp|heic)$/i.test(f.name); });
  if (!files.length) return;
  files.forEach(function (f) { S.clips.push({ id: uid(), file: f, name: f.name, kind: /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name) ? 'image' : 'video', url: URL.createObjectURL(f), lm: f.lastModified || 0 }); });
  renderClips(); S.clips.forEach(makeThumb);
}
function renderClips() {
  var box = $('#rv-clips'); if (!box) return;
  box.innerHTML = S.clips.map(function (c, i) {
    var inner = !c.thumb ? '<div class="rv-th load">…</div>' : null;
    if (inner) return inner;
    return '<div class="rv-th">' + (c.thumb === 'x' ? '<div style="height:100%;display:flex;align-items:center;justify-content:center;font-size:24px">🎬</div>' : '<img src="' + c.thumb + '" alt="">')
      + '<span class="n">' + (i + 1) + '</span><span class="k">' + (c.kind === 'video' ? (c.dur ? Math.round(c.dur) + ' s' : 'video') : 'foto') + '</span>'
      + '<button class="x" data-act="x" data-i="' + i + '">✕</button><button class="pin' + (c.city ? ' on' : '') + '" data-act="c" data-i="' + i + '" aria-label="Clip de mi ciudad">📍</button><div class="mv"><button data-act="u" data-i="' + i + '">‹</button><button data-act="d" data-i="' + i + '">›</button></div></div>';
  }).join('');
  $$('button', box).forEach(function (b) {
    b.onclick = function () {
      var i = +b.dataset.i, a = b.dataset.act;
      if (a === 'x') { URL.revokeObjectURL(S.clips[i].url); S.clips.splice(i, 1); }
      if (a === 'c') { S.clips[i].city = !S.clips[i].city; if (S.clips[i].city) toast('📍 Clip de ' + (CFG.ciudad || '').split(',')[0] + ': el video abrirá hablándole a la gente de ahí'); }
      if (a === 'u' && i > 0) S.clips.splice(i - 1, 0, S.clips.splice(i, 1)[0]);
      if (a === 'd' && i < S.clips.length - 1) S.clips.splice(i + 1, 0, S.clips.splice(i, 1)[0]);
      renderClips();
    };
  });
  if (UI.step === 1) footer();
  var ch = $('#rv-city-hint'); if (ch) ch.style.display = S.clips.length ? 'block' : 'none';
}
function tplItem(k) { if (k === 'auto') return { key: 'auto', emoji: '✨', name: 'Automático', desc: 'La app elige el mejor formato para tu material.', tag: 'RECOMENDADO' }; var t = getTpl(k); return { key: k, emoji: t.custom ? (t.cuts ? '🔁' : '⭐') : t.emoji, name: t.name, desc: t.desc, custom: !!t.custom }; }
function renderTpls() {
  var box = $('#rv-tpls'), cs = customTpls(), cur = tplItem(TPL[S.tpl] || S.tpl === 'auto' || cs.some(function (c) { return c.id === S.tpl; }) ? S.tpl : 'auto');
  $('#rv-dd-h').innerHTML = '<span class="e">' + cur.emoji + '</span><span class="t"><b>' + esc(cur.name) + '</b><small>' + esc(cur.desc) + '</small></span><span class="ar">▾</span>';
  function row(k) { var t = tplItem(k); return '<div class="rv-row-it' + (S.tpl === k ? ' on' : '') + '" data-k="' + k + '"><span class="e">' + t.emoji + '</span><span class="t"><b>' + esc(t.name) + (t.tag ? '<i class="rv-tag">' + t.tag + '</i>' : '') + '</b><small>' + esc(t.desc) + '</small></span>' + (t.custom ? '<button class="del" data-del="' + k + '" aria-label="Borrar">✕</button>' : '') + '</div>'; }
  var html = row('auto');
  if (cs.length) html += '<div class="rv-grp">Copiados de virales</div>' + cs.map(function (c) { return row(c.id); }).join('');
  GROUPS.forEach(function (g) { html += '<div class="rv-grp">' + g[0] + '</div>' + g[1].map(row).join(''); });
  box.innerHTML = html;
  $$('.rv-row-it', box).forEach(function (el) {
    el.onclick = function (e) {
      if (e.target.dataset.del) { IDB.del(e.target.dataset.del); lsSet(LS.tpl, customTpls().filter(function (c) { return c.id !== e.target.dataset.del; })); if (S.tpl === e.target.dataset.del) S.tpl = 'auto'; if (S.audio === 'clone') S.audio = 'trend'; renderTpls(); renderAudio(); return; }
      S.tpl = el.dataset.k; S.hooksAI = []; S.hook = ''; var tt = S.tpl !== 'auto' && getTpl(S.tpl);
      if (tt && tt.hasAudio) S.audio = 'clone'; else if (S.audio === 'clone') S.audio = 'trend';
      $('#rv-dd').classList.remove('open'); renderTpls(); renderHooks(); renderAudio();
    };
  });
}
function renderHooks() {
  var box = $('#rv-hooks'); if (!box) return;
  var list = S.hooksAI.length ? S.hooksAI : (S.tpl === 'auto' ? [] : getTpl(S.tpl).hooks.map(function (x) { return fillVars(x); }));
  var own = $('#rv-hook-own'); if (own) own.value = '';
  box.innerHTML = '<button class="rv-chip' + (!S.hook ? ' on' : '') + '" data-h="">Automático</button>' + list.map(function (h) { return '<button class="rv-chip' + (S.hook === h ? ' on' : '') + '" data-h="' + esc(h) + '">' + hookHTML(h) + '</button>'; }).join('');
  $$('.rv-chip', box).forEach(function (c) { c.onclick = function () { S.hook = c.dataset.h; $$('.rv-chip', box).forEach(function (x) { x.classList.toggle('on', x === c); }); }; });
}
function renderAudio() {
  var tt = S.tpl !== 'auto' && getTpl(S.tpl), ca = $('#rv-a-clone'); if (ca) ca.style.display = tt && tt.hasAudio ? 'flex' : 'none';
  var tk = $('#rv-tk'); if (tk) tk.classList.toggle('on', S.audio === 'mine');
  $$('.rv-it', $('#rv-audio')).forEach(function (o) { o.classList.toggle('on', o.dataset.a === S.audio); });
  var bs = $('#rv-bstyle'); if (bs) { bs.style.display = S.audio === 'beat' ? 'flex' : 'none'; $$('button', bs).forEach(function (b) { b.classList.toggle('on', b.dataset.b === (S.beatStyle || 'auto')); }); }
}
function resetAll() {
  S.clips.forEach(function (c) { try { URL.revokeObjectURL(c.url); } catch (e) {} });
  S.results.forEach(function (r) { try { URL.revokeObjectURL(r.url); } catch (e) {} });
  S.clips = []; S.results = []; S.desc = ''; S.about = ''; $('#rv-desc').value = ''; $('#rv-about').value = ''; $('#rv-results').innerHTML = ''; renderClips();
}
// Progreso con lista de pasos
function progress() {
  var bar = $('#rv-bar'), msg = $('#rv-msg'), order = ['analiza', 'plan', 'voz', 'arma', 'render'];
  var weights = { analiza: [0, 15], plan: [15, 25], voz: [25, 35], arma: [35, 37], audio: [37, 40], render: [40, 100], done: [100, 100] };
  $$('#rv-chk li').forEach(function (li) { li.className = ''; });
  return function (k, m, f) {
    if (k === 'audio') k = 'arma';
    var w = weights[k] || [0, 0], p = w[0] + (w[1] - w[0]) * (f == null ? 0 : clamp(f, 0, 1));
    if (k !== 'error') bar.style.width = (k === 'done' ? 100 : p) + '%';
    var idx = order.indexOf(k);
    if (idx >= 0) $$('#rv-chk li').forEach(function (li, i) { li.className = i < idx ? 'ok' : i === idx ? 'now' : (li.className === 'ok' && k === 'plan' ? '' : li.className === 'ok' ? 'ok' : ''); });
    if (k === 'done') $$('#rv-chk li').forEach(function (li) { li.className = 'ok'; });
    msg.textContent = m || '';
  };
}
// Mantiene la pantalla encendida mientras crea; si minimizas, se pausa y sigue sola al volver
var wake = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !document.hidden) { wake = await navigator.wakeLock.request('screen'); }
    else if (!on && wake) { await wake.release(); wake = null; }
  } catch (e) {}
}
document.addEventListener('visibilitychange', function () { if (!document.hidden && S.busy) keepAwake(true); });
function notify(title, body) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var opt = { body: body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'inkbot-reel' };
    if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(function (r) { r.showNotification(title, opt); }).catch(function () { new Notification(title, opt); });
    else new Notification(title, opt);
  } catch (e) {}
}
// Guarda los reels terminados en el celular (los últimos 8) para que no se pierdan
async function saveReel(r) {
  try {
    await IDB.rset(r.id, { blob: r.blob, plan: r.plan, tplName: r.tplName, date: r.date });
    var h = history(), saved = 0;
    h.forEach(function (x) { if (x.id === r.id) x.saved = true; });
    for (var i = 0; i < h.length; i++) if (h[i].saved) { saved++; if (saved > 8) { IDB.rdel(h[i].id); h[i].saved = false; } }
    lsSet(LS.hist, h);
  } catch (e) {}
}
async function createAll() {
  if (S.busy) return;
  if (!S.clips.length) { go(1); return toast('Primero sube tus videos o fotos'); }
  if (S.audio === 'mine' && !S.musicFile) return toast('Sube tu canción o elige otra opción de audio');
  S.busy = true; S.results.forEach(function (r) { try { URL.revokeObjectURL(r.url); } catch (e) {} }); S.results = [];
  $('#rv-results').innerHTML = ''; $('#rv-making').style.display = 'block'; $('#rv-mk-t').textContent = S.versions > 1 ? 'Creando ' + S.versions + ' reels' : 'Creando tu reel';
  go(4);
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  keepAwake(true);
  var step = progress();
  try {
    try { await document.fonts.load('150px "Bebas Neue"'); await document.fonts.load('900 70px Montserrat'); await document.fonts.load('800 50px Montserrat'); } catch (e) {}
    await thumbQ;
    var bad = [];
    for (var i = 0; i < S.clips.length; i++) {
      var c = S.clips[i];
      step('analiza', 'Revisando ' + (i + 1) + ' de ' + S.clips.length + '…', i / S.clips.length);
      try { await analyzeClip(c, function (f) { step('analiza', 'Revisando ' + (i + 1) + ' de ' + S.clips.length + '…', (i + f) / S.clips.length); }); }
      catch (e) { c.bad = true; bad.push(c.name); }
    }
    S.clips = S.clips.filter(function (c) { return !c.bad; }); renderClips();
    if (!S.clips.length) throw new Error('El celular no pudo abrir ninguno de los archivos. Prueba con videos grabados con la cámara normal (no en HDR/8K) o vuelve a elegirlos.');
    var used = [];
    for (var v = 0; v < S.versions; v++) {
      var key = v === 0 ? (S.tpl === 'auto' ? autoTemplate([]) : S.tpl) : autoTemplate(used);
      used.push(key);
      if (S.versions > 1) $('#rv-mk-t').textContent = 'Reel ' + (v + 1) + ' de ' + S.versions + ' · ' + getTpl(key).name;
      var r = await createOne(key, v, step);
      if (bad.length) r.warn = (r.warn ? r.warn + ' ' : '') + 'No se pudo abrir: ' + bad.join(', ') + '.';
      S.results.push(r); renderResults(); await saveReel(r);
    }
    step('done', '', 1);
    $('#rv-making').style.display = 'none';
    if (document.hidden) notify('🎬 Tu reel está listo', 'Toca para verlo, compartirlo o descargarlo.');
  } catch (e) {
    console.error(e);
    $('#rv-making').style.display = 'none';
    $('#rv-results').innerHTML = (S.results.length ? $('#rv-results').innerHTML : '') + '<div class="rv-err">⚠ ' + esc(e && e.message ? e.message : e) + '</div>';
    if (S.results.length) renderResults();
  } finally { S.busy = false; keepAwake(false); go(4); renderHistory(); }
}
function renderResults() {
  var box = $('#rv-results'); if (!box) return;
  box.innerHTML = S.results.map(function (r, i) {
    var p = r.plan;
    return '<div class="rv-res" data-i="' + i + '">'
      + (S.results.length > 1 ? '<div class="rv-lb" style="margin-top:0">' + r.emoji + ' ' + esc(r.tplName) + '</div>' : '')
      + '<video src="' + r.url + '" controls playsinline preload="metadata"></video>'
      + '<div class="rv-acts"><button class="rv-b" data-act="share">Compartir a Instagram / TikTok</button><button class="rv-b g" data-act="dl" aria-label="Descargar">⬇</button></div>'
      + (r.okMsg ? '<div class="rv-ok">' + esc(r.okMsg) + '</div>' : '')
      + (r.warn ? '<div class="rv-warn">⚠ ' + esc(r.warn) + '</div>' : '')
      + '<div class="rv-card"><div class="l">Caption<button data-cp="1">Copiar</button></div>' + esc(p.caption + '\n\n' + p.hashtags.join(' ')) + '</div>'
      + '<div class="rv-card"><div class="l">Cuándo publicarlo</div>' + esc(cap(p.day) + ' · ' + p.time) + '</div>'
      + (r.audioMode === 'trend' ? '<div class="rv-card"><div class="l">Qué audio ponerle en IG / TikTok</div>' + esc(p.audioTip) + (r.voice ? '\nBaja ese audio a ~20 % para que se escuche la voz.' : '') + '</div>' : '')
      + '<div class="rv-edit"><div class="l">✏️ ¿Qué le cambio?</div>'
      + '<div class="rv-chips">' + ['Menos cortes', 'Más dinámico', 'Más cámara lenta', 'Empieza con el resultado', 'No muestres el final al inicio', 'Más lento', 'Más corto', 'Más largo', 'Menos transiciones', 'Otro gancho', 'Voz de mujer', 'Voz de hombre'].map(function (q) { return '<button class="rv-chip" data-q="' + q + '">' + q + '</button>'; }).join('') + '</div>'
      + '<div class="rv-row" style="align-items:flex-start;margin-top:10px"><textarea class="rv-in" id="rv-ed-' + i + '" rows="2" style="resize:none" placeholder="Escríbelo o díctalo: «menos cortes y que el final dure más»"></textarea><button class="rv-mic" data-for="rv-ed-' + i + '" aria-label="Dictar">🎤</button></div>'
      + '<button class="rv-b full" data-act="edit" style="margin-top:10px">Aplicar cambios</button><div class="rv-msg" id="rv-ed-st-' + i + '"></div></div>'
      + '<div class="rv-rate">¿Te gustó? <button data-rate="2">🔥</button><button data-rate="1">👍</button><button data-rate="-1">👎</button></div></div>';
  }).join('');
  $$('.rv-res', box).forEach(function (el) {
    var r = S.results[+el.dataset.i];
    $$('button', el).forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.act === 'dl') download(r);
        else if (b.dataset.act === 'share') share(r);
        else if (b.dataset.cp) copy(r.plan.caption + '\n\n' + r.plan.hashtags.join(' '));
        else if (b.dataset.q) { var ta = $('#rv-ed-' + el.dataset.i); ta.value = (ta.value ? ta.value.replace(/[.\s]*$/, '') + ', ' : '') + b.dataset.q.toLowerCase(); }
        else if (b.dataset.act === 'edit') applyEdit(+el.dataset.i, $('#rv-ed-' + el.dataset.i).value.trim());
        else if (b.classList.contains('rv-mic')) dictate(b);
        else if (b.dataset.rate) { rate(r.id, +b.dataset.rate); $$('[data-rate]', el).forEach(function (x) { x.classList.toggle('on', x === b); }); }
      };
    });
  });
}
// ── Pedirle cambios al reel (escrito o dictado) y que aprenda tus gustos ──
function parseLocal(t) {
  t = ' ' + String(t || '').toLowerCase() + ' ';
  var c = { cortes: 0, velocidad: 0, transiciones: 0, rampa: 0, abrir: 'igual', dur: 0, durRel: 0, voz: 'igual', gancho: '', otroGancho: false, aprender: [] };
  if (/sin c[aá]mara lenta|quita la c[aá]mara lenta|velocidad pareja|sin rampas?/.test(t)) { c.rampa = -2; c.aprender.push('prefiere velocidad pareja, sin cámara lenta'); }
  else if (/c[aá]mara lenta|slow ?mo|rampas?|velocity/.test(t)) c.rampa = 1;
  if (/no (muestres|enseñes|pongas) el (final|resultado) al (inicio|principio)|sin spoiler|que no se vea el final al inicio/.test(t)) { c.abrir = 'no'; c.aprender.push('no quiere mostrar el resultado al inicio'); }
  else if (/(empieza|abre|inicia|arranca) con el (resultado|final|tatuaje terminado)|resultado al (inicio|principio)/.test(t)) { c.abrir = 'si'; c.aprender.push('le gusta abrir el reel mostrando el resultado'); }
  if (/menos cortes|corta menos|tantos cortes|sin cortes|no cortes|m[aá]s fluid|tomas m[aá]s largas/.test(t)) { c.cortes = /sin cortes|nada de cortes/.test(t) ? -2 : -1; c.aprender.push('prefiere menos cortes y tomas más largas'); }
  if (/m[aá]s cortes|m[aá]s din[aá]mic|m[aá]s r[aá]pido el ritmo/.test(t)) c.cortes = 1;
  if (/m[aá]s din[aá]mic/.test(t) && c.rampa >= 0) c.rampa = 1;
  if (/m[aá]s lento|m[aá]s despacio|velocidad normal|sin acelerar|no lo aceleres/.test(t)) { c.velocidad = -1; c.aprender.push('prefiere el video a velocidad más natural'); }
  if (/m[aá]s r[aá]pido|acel[eé]ralo/.test(t)) c.velocidad = 1;
  if (/menos transiciones|sin transiciones|sin efectos|menos efectos/.test(t)) { c.transiciones = /sin /.test(t) ? -2 : -1; c.aprender.push('prefiere pocas transiciones'); }
  if (/m[aá]s transiciones|m[aá]s efectos/.test(t)) c.transiciones = 1;
  var m = t.match(/(\d+)\s*(seg|s\b|min)/); if (m) c.dur = +m[1] * (/min/.test(m[2]) ? 60 : 1);
  else if (/m[aá]s corto|m[aá]s breve/.test(t)) c.durRel = .7; else if (/m[aá]s largo/.test(t)) c.durRel = 1.4;
  if (/voz de mujer|voz femenina|una mujer/.test(t)) c.voz = 'mujer'; else if (/voz de hombre|voz masculina/.test(t)) c.voz = 'hombre'; else if (/sin voz|quita la voz/.test(t)) c.voz = 'sin'; else if (/con voz|ponle voz|agrega voz/.test(t)) c.voz = 'con';
  if (/otro gancho|cambia el gancho|otro texto|cambia el texto/.test(t)) c.otroGancho = true;
  return c;
}
async function interpretEdit(text, r) {
  var c = parseLocal(text), I = ai();
  if (!I) return c;
  try {
    var j = await withTimeout(I.json('TAREA: un tatuador te pide cambios para el reel que le editaste. Interpreta qué quiere.\nPETICIÓN: ' + text
      + '\nREEL ACTUAL: estilo ' + r.tplName + ', ' + Math.round(r.T) + ' s, gancho "' + (r.plan.hook || '') + '", ' + (r.voice ? 'con voz' : 'sin voz') + '.\n'
      + 'Responde SOLO JSON: {"cortes":-2..2 (negativo = menos cortes/tomas más largas),"velocidad":-2..2 (negativo = más lento/natural),"transiciones":-2..2,"camara_lenta":-2..2 (rampas de velocidad: negativo = velocidad pareja),"abrir_con_resultado":"igual|si|no","duracion_seg":número o 0,'
      + '"voz":"igual|hombre|mujer|sin|con","gancho":"nuevo gancho si lo pide (máx 8 palabras, *palabra clave* entre asteriscos) o vacío","narracion":"instrucción para reescribir la narración si lo pide, o vacío",'
      + '"caption":"instrucción para cambiar el caption si lo pide, o vacío","aprender":"regla corta de gusto GENERAL que sirva para futuros reels (ej. prefiere tomas largas), o vacío si es algo solo de este video","resumen":"qué vas a cambiar, 1 frase, en español"}',
      { maxTokens: 500, temperature: .3, verify: false }), 100000);
    c.cortes = clamp(+j.cortes || c.cortes, -2, 2); c.velocidad = clamp(+j.velocidad || c.velocidad, -2, 2); c.transiciones = clamp(+j.transiciones || c.transiciones, -2, 2);
    c.rampa = clamp(+j.camara_lenta || c.rampa, -2, 2); if (j.abrir_con_resultado === 'si' || j.abrir_con_resultado === 'no') c.abrir = j.abrir_con_resultado;
    if (+j.duracion_seg) { c.dur = clamp(+j.duracion_seg, 6, 180); c.durRel = 0; }
    if (j.voz && j.voz !== 'igual') c.voz = j.voz;
    if (j.gancho) c.gancho = String(j.gancho);
    c.narracion = String(j.narracion || ''); c.caption = String(j.caption || ''); c.resumen = String(j.resumen || '');
    if (j.aprender) c.aprender = [String(j.aprender)];
  } catch (e) {}
  return c;
}
async function applyEdit(i, text) {
  var r = S.results[i]; if (!r || S.busy) return;
  if (!text) return toast('Escribe o dicta qué le cambio');
  var st = $('#rv-ed-st-' + i); st.textContent = 'Entendiendo lo que pides…';
  var c = await interpretEdit(text, r);
  // aprende: tus gustos se van moviendo poco a poco para los próximos reels
  LEARN.cuts = clamp(LEARN.cuts + c.cortes * .5, -2, 2); LEARN.speed = clamp(LEARN.speed + c.velocidad * .5, -2, 2); LEARN.trans = clamp(LEARN.trans + c.transiciones * .5, -2, 2);
  LEARN.ramp = clamp((LEARN.ramp || 0) + c.rampa * .5, -2, 2); if (c.abrir !== 'igual') LEARN.teaser = c.abrir === 'si';
  if (c.durRel) LEARN.durMul = clamp((LEARN.durMul || 1) * (c.durRel > 1 ? 1.1 : .9), .6, 1.8);
  (c.aprender || []).forEach(function (n) { if (n && LEARN.notes.indexOf(n) < 0) LEARN.notes.push(n); });
  LEARN.notes = LEARN.notes.slice(-20); saveLearn();
  brain('pidió cambio', 'reel', r.hook, 'pidió: ' + text + ((c.aprender || []).length ? ' · aprendí: ' + c.aprender.join('; ') : ''));
  var edit = { cuts: clamp((r.edit.cuts || 0) + c.cortes, -2, 2), speed: clamp((r.edit.speed || 0) + c.velocidad, -2, 2), trans: clamp((r.edit.trans || 0) + c.transiciones, -2, 2), ramp: clamp((r.edit.ramp || 0) + c.rampa, -2, 2) };
  var plan = JSON.parse(JSON.stringify(r.plan)), T = c.dur || (c.durRel ? Math.round(r.T * c.durRel) : r.T), voice = r.voiceObj, opts = { edit: edit, look: r.look, plan: plan, T: T };
  if (c.abrir !== 'igual') opts.hookMode = c.abrir === 'si' ? 'teaser' : 'order';
  if (c.voz === 'mujer' || c.voz === 'hombre') { CFG.genero = c.voz; saveCfg(); voice = null; opts.voiceOn = r.voiceWanted || c.voz; }
  if (c.voz === 'sin') opts.voiceOff = true;
  if (c.voz === 'con') { opts.voiceOn = true; voice = null; }
  var I = ai();
  if (c.gancho) plan.hook = c.gancho;
  else if (c.otroGancho) { try { var hs = await aiHooks(); plan.hook = hs.filter(function (h) { return h !== r.plan.hook; })[0] || plan.hook; } catch (e) {} }
  var shorter = voice && T < voice.dur + 1.5;
  if (I && (c.narracion || shorter) && plan.narration) {
    st.textContent = 'Reescribiendo la narración…';
    try { var nt = await withTimeout(I.chat('Reescribe esta narración de voz en off para un reel de tatuaje' + (c.narracion ? ' siguiendo esta instrucción: ' + c.narracion : '') + '. Debe durar unos ' + Math.max(6, T - 3) + ' segundos (unas ' + Math.round(Math.max(6, T - 3) * 2.4) + ' palabras), español de México, natural. Responde SOLO con el texto.\n\nNARRACIÓN: ' + plan.narration, { maxTokens: 600, temperature: .7 }), 100000); if (nt && nt.trim()) { plan.narration = nt.trim().replace(/^["«“]|["»”]$/g, ''); voice = null; } } catch (e) {}
  }
  if (I && c.caption) { try { var ct = await withTimeout(I.chat('Reescribe este caption de Instagram siguiendo esta instrucción: ' + c.caption + '. Responde SOLO con el caption.\n\nCAPTION: ' + plan.caption, { maxTokens: 400, temperature: .7 }), 100000); if (ct && ct.trim()) plan.caption = ct.trim(); } catch (e) {} }
  opts.voice = voice;
  S.busy = true; $('#rv-making').style.display = 'block'; $('#rv-mk-t').textContent = 'Aplicando tus cambios'; go(4);
  var step = progress(); keepAwake(true);
  try {
    var nr = await createOne(r.tpl, r.idx || 0, step, opts);
    nr.okMsg = c.resumen ? '✓ ' + c.resumen : '✓ Listo con tus cambios. Ya lo tomé en cuenta para tus próximos reels.';
    S.results[i] = nr; step('done', '', 1); $('#rv-making').style.display = 'none'; renderResults(); await saveReel(nr);
    if (document.hidden) notify('🎬 Tu reel con cambios está listo', 'Toca para verlo.');
  } catch (e) {
    $('#rv-making').style.display = 'none'; renderResults(); toast('No se pudo: ' + e.message);
  } finally { S.busy = false; keepAwake(false); go(4); }
}
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
function fileName(r) { return 'reel-' + (r.tpl.replace(/^c_.*/, 'viral')) + '-' + new Date(r.date).toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.mp4'; }
function download(r) { var a = document.createElement('a'); a.href = r.url; a.download = fileName(r); document.body.appendChild(a); a.click(); a.remove(); }
function share(r) {
  var f = new File([r.blob], fileName(r), { type: 'video/mp4' }), text = r.plan.caption + '\n\n' + r.plan.hashtags.join(' ');
  copy(text, true);
  if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], text: text }).then(function () { toast('El caption ya está copiado: pégalo al publicar'); }).catch(function () {});
  else { download(r); toast('Se descargó el video. El caption ya está copiado.'); }
}
function copy(t, silent) {
  var done = function () { if (!silent) toast('Copiado'); };
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function () {});
  else { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
}
function rate(id, v) { var h = history(), it = null; h.forEach(function (x) { if (x.id === id) { x.rating = v; it = x; } }); lsSet(LS.hist, h); if (it) brain(v > 1 ? 'le encantó 🔥' : v > 0 ? 'le gustó 👍' : 'no le gustó 👎', 'reel', it.hook, 'formato: ' + (it.tplName || it.tpl) + ' · ' + (it.T || '') + ' s'); }
// recuerdo para el cerebro de tatuaje (Neural Brain)
function brain(act, type, title, text) { try { if (window.BRAIN) window.BRAIN.send({ act: act, type: type, title: String(title || '').replace(/\*/g, ''), text: text || '' }); } catch (e) {} }
function renderHistory() {
  var box = $('#rv-hist'); if (!box) return; var h = history();
  if (!h.length) { box.innerHTML = '<p class="rv-p" style="margin:0">Aún no has creado reels.</p>'; return; }
  box.innerHTML = h.slice(0, 15).map(function (x) {
    var t = TPL[x.tpl] ? TPL[x.tpl].emoji : '⭐';
    return '<div class="rv-hi"><span>' + t + '</span><div class="hk">' + hookHTML(x.hook) + '<small>' + new Date(x.date).toLocaleDateString('es-MX') + ' · ' + esc(x.tplName || '') + (x.rating ? ' · ' + (x.rating > 1 ? '🔥' : x.rating > 0 ? '👍' : '👎') : '') + '</small></div>' + (x.saved ? '<button class="rv-ib" data-get="' + x.id + '" aria-label="Compartir">⬇</button>' : '') + '<input type="number" min="0" inputmode="numeric" placeholder="vistas" value="' + (x.views || '') + '" data-id="' + x.id + '"></div>';
  }).join('');
  $$('[data-get]', box).forEach(function (b) {
    b.onclick = function () {
      IDB.rget(b.dataset.get).then(function (v) {
        if (!v || !v.blob) return toast('Ese video ya no está guardado');
        share({ id: b.dataset.get, blob: v.blob, url: URL.createObjectURL(v.blob), plan: v.plan || { caption: '', hashtags: [] }, tpl: 'reel', date: v.date || Date.now() });
      });
    };
  });
  $$('input', box).forEach(function (inp) { inp.onchange = function () { var hh = history(); var it = null; hh.forEach(function (x) { if (x.id === inp.dataset.id) { x.views = +inp.value || 0; it = x; } }); lsSet(LS.hist, hh); if (it && it.views) brain('registró vistas', 'reel', it.hook, it.views + ' vistas · formato: ' + (it.tplName || it.tpl) + ' · ' + (it.T || '') + ' s' + (it.rating ? ' · calificación ' + it.rating : '')); toast('Guardado'); }; });
}
// ── Dictado: escucha sin cortarse hasta que vuelvas a tocar 🎤; luego limpia muletillas y ordena el texto ──
var rec = null;
function cleanLocal(t) {
  var fill = /\b(e+h+|m+|mmm+|este+|o sea|pues|bueno|digamos|tipo|verdad|¿?no\?|osea|ajá|aja|ok|okay)\b[,.]?\s*/gi;
  t = ' ' + t + ' ';
  t = t.replace(fill, ' ').replace(/\b(\w+)(\s+\1\b)+/gi, '$1').replace(/\s+/g, ' ').replace(/\s+([,.?!])/g, '$1').trim();
  if (t) t = t.charAt(0).toUpperCase() + t.slice(1);
  if (t && !/[.!?]$/.test(t)) t += '.';
  return t;
}
function dictate(b) {
  var SRx = window.SpeechRecognition || window.webkitSpeechRecognition, inp = $('#' + b.dataset.for);
  if (!SRx) return toast('Tu navegador no permite dictar aquí');
  if (rec) { rec.active = false; try { rec.r.stop(); } catch (e) {} return; }
  var base = inp.value ? inp.value + ' ' : '', finals = '', interim = '';
  rec = { active: true, r: null };
  b.classList.add('on'); inp.placeholder = 'Te escucho… toca 🎤 otra vez para terminar';
  function show() { inp.value = base + finals + interim; }
  function start() {
    var r = new SRx(); rec.r = r; r.lang = 'es-MX'; r.interimResults = true; r.continuous = true;
    r.onresult = function (e) {
      interim = '';
      for (var i = e.resultIndex; i < e.results.length; i++) { var tx = e.results[i][0].transcript; if (e.results[i].isFinal) finals += tx.trim() + ' '; else interim += tx; }
      show();
    };
    r.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { rec.active = false; toast('Permite el micrófono para dictar'); } };
    r.onend = function () {
      if (rec && rec.active) { setTimeout(function () { if (rec && rec.active) try { start(); } catch (e) {} }, 150); return; } // se pausó por silencio: sigue escuchando
      finish();
    };
    r.start();
  }
  function finish() {
    var raw = (finals + interim).trim(); rec = null; b.classList.remove('on'); inp.placeholder = '';
    if (!raw) { inp.value = base.trim(); return; }
    var quick = cleanLocal(raw); inp.value = base + quick; inp.dispatchEvent(new Event('input'));
    var I = window.INKAI; if (!I || !I.chat) return;
    b.disabled = true; b.textContent = '✨';
    I.chat('TAREA: limpia este dictado de un tatuador. Quita muletillas (este, o sea, pues, eh, bueno…), palabras repetidas y frases que se corrigió a sí mismo; ordena las ideas y escríbelo claro, con buena puntuación y ortografía, en español de México. NO agregues información nueva ni cambies el sentido. Responde SOLO con el texto final, sin comillas.\n\nDICTADO: ' + raw, { maxTokens: 500, temperature: .3 })
      .then(function (t) { t = String(t || '').replace(/^["«“]|["»”]$/g, '').trim(); if (t && inp.value === base + quick) { inp.value = base + t; inp.dispatchEvent(new Event('input')); } })
      .catch(function () {}).then(function () { b.disabled = false; b.textContent = '🎤'; });
  }
  try { start(); } catch (e) { rec = null; b.classList.remove('on'); toast('No se pudo dictar'); }
}

R.open = function () { build(); root.classList.add('show'); if (!S.busy && UI.step === 4 && !S.results.length) go(1); document.body.style.overflow = 'hidden'; };
R.hide = function () { if (root) root.classList.remove('show'); document.body.style.overflow = ''; };
// Para pruebas automáticas
R._t = { S: S, CFG: CFG, TPL: TPL, UI: UI, go: go, getTpl: getTpl, analyzeClip: analyzeClip, buildEDL: buildEDL, gridFor: gridFor, detectBeats: detectBeats, buildAudio: buildAudio, render: render, aiPlan: aiPlan, localPlan: localPlan, createOne: createOne, addFiles: addFiles, narrate: narrate, detectCuts: detectCuts, cloneFromVideo: cloneFromVideo, estimateWords: estimateWords };
})();
