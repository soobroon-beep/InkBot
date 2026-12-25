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
var LS = { cfg: 'reels-cfg-v1', borr: 'reels-borrador-v1', hist: 'reels-hist-v1', tpl: 'reels-tpl-v1' };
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
  voz: 'auto', genero: 'hombre', elevenKey: '', geminiKey: '', cta: 'Agenda por DM 📩', marca: true, showHandle: true, sfx: true, subs: 'auto', fx: '', logo: 'final', progress: true
}, lsGet(LS.cfg, {}));
if (!CFG.handle || /victortip/i.test(CFG.handle)) CFG.handle = '@v.sobrontt';
if (CFG.showHandle == null) CFG.showHandle = true;
function saveCfg() { lsSet(LS.cfg, CFG); }
// Lo que la app ha aprendido de tus gustos (se ajusta con cada cambio que pides)
// cuts/speed/trans: -2 (mucho menos) … +2 (mucho más) · notes: reglas en tus palabras para la IA
var LEARN = Object.assign({ cuts: -1, speed: 0, trans: 0, ramp: 0, teaser: null, durMul: 1, notes: [], styles: {}, fx: 'normal' }, lsGet('reels-learn-v1', {}));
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
TPL.historia = { like: 'narrado', story: true, name: 'Historia completa', emoji: '📖', dur: [35, 60], bpm: 86, voice: true, speed: 1.1,
  desc: 'Cuenta la historia del tatuaje de principio a fin: el porqué, el reto, el proceso y el resultado. Usa todos tus videos y fotos.',
  hooks: ['La historia detrás de *este tatuaje*', 'Todo empezó con *una idea*', 'Por qué se hizo *este tatuaje*'] };
TPL.respuesta = { like: 'narrado', name: 'Responder comentario', emoji: '💬', dur: [15, 40], bpm: 88, voice: true, hint: 'Formato «respondiendo al comentario»: escribe en "comentario" una pregunta realista de un seguidor (sobre el dolor, el tiempo, el diseño o los cuidados; nunca precios) y la narración la responde con datos verídicos.',
  desc: 'Responde la pregunta de un seguidor con la burbuja de comentario de TikTok.', hooks: ['Me preguntaron si *duele*…', 'Respondiendo: ¿cuánto *tardaste*?', '¿Se puede tatuar *encima*?'] };
Object.assign(TPL, {
  dia: { like: 'etapas', keepCase: true, noDots: true, name: 'Un día en mi vida', emoji: '☀️', dur: [18, 45], bpm: 96, voice: false, hint: 'Formato «un día en la vida de un tatuador»: en "lineas" pon UNA línea por clip, en orden, con hora y acción, cortas y reales (ej. «8:30 · Café y diseño», «11:00 · Plantilla», «14:00 · Color»), sin inventar lo que no se ve.',
    desc: 'Tu día de tatuador clip por clip, con la hora y lo que haces.', hooks: ['Un día en mi vida como *tatuador*', 'Así es un día en el *estudio*', 'De 8 a.m. a *este resultado*'] },
  fotos: { like: 'revelacion', photo: true, name: 'Carrusel de fotos con música', emoji: '🖼️', dur: [8, 18], bpm: 104, voice: false, hint: 'Video de fotos al ritmo: textos muy cortos (máx 4 palabras).',
    desc: 'Tus fotos cambian al golpe de la música, con movimiento y destellos.', hooks: ['Mis favoritos del *mes*', 'Puro *{estilo}*', '¿Cuál es tu *favorito*?'] },
  eleccion: { like: 'encuesta', choice: true, name: '¿Cuál elegirías?', emoji: '🆚', dur: [12, 24], bpm: 100, voice: false, hint: 'Formato «¿cuál elegirías?»: las 2 primeras fotos son dos opciones de diseño (A y B). El gancho pregunta cuál se tatuarían y la pregunta final pide comentar A o B.',
    desc: 'Sube 2 diseños primero: el video pregunta A o B y la gente comenta.', hooks: ['¿Cuál te *tatuarías*?', '¿A o B? *Comenta*', 'Solo puedes elegir *uno*'] },
  serie: { like: 'revelacion', series: true, name: 'Serie por partes', emoji: '🔖', dur: [14, 30], bpm: 96, voice: false, hint: 'Es una SERIE: el gancho menciona la parte y el cierre invita a seguirte para ver la siguiente parte.',
    desc: 'Parte 1, 2, 3… del mismo tatuaje: la gente te sigue para ver la siguiente.', hooks: ['Parte {parte}: *{desc}*', 'Así va este *tatuaje* (parte {parte})', 'No te pierdas la *siguiente parte*'] }
});
var GROUPS = [
  ['Recomendado', ['historia']],
  ['Proceso y resultado', ['revelacion', 'antesdespues', 'timelapse', 'etapas', 'diseno', 'asmr', 'sanado', 'serie']],
  ['Lo que está pegando', ['dia', 'eleccion', 'fotos', 'respuesta']],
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
function seriesPart() { var d = (S.desc || 'serie').toLowerCase().trim(), m = lsGet('reels-series-v1', {}); return (m[d] || 0) + 1; }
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
  return String(s || '').replace(/\{parte\}/g, (extra && extra.parte) || seriesPart()).replace(/\{desc\}/g, (S.desc || 'este tatuaje').split(/[,.]/)[0]).replace(/\{ciudad\}/g, (CFG.ciudad || '').split(',')[0]).replace(/\{estilo\}/g, CFG.estilo || 'tatuaje')
    .replace(/\{horas\}/g, horas).replace(/\{seg\}/g, (extra && extra.seg) || 15);
}

/* ───────────────────────── estado ───────────────────────── */
var S = { clips: [], desc: '', tpl: 'auto', style: 'auto', hook: '', hooksAI: [], audio: 'trend', music: null, versions: 1, busy: false, results: [] };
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
    var m = measure(ctx, 72, 128, null); clip.vframes = []; try { visGrab(clip, im, 0); } catch (e) {}
    clip.an = { samples: [{ t: 0, motion: 0, sharp: m.sharp, bright: m.bright, cx: .5, cy: .5 }] };
    return clip.an;
  }
  var v = await openVideo(clip);
  clip.dur = v.duration; clip.w = v.videoWidth; clip.h = v.videoHeight;
  if (!isFinite(clip.dur) || clip.dur <= 0) throw new Error('No se pudo leer la duración de ' + clip.name);
  var cw = clip.w >= clip.h ? 128 : 72, ch = clip.w >= clip.h ? 72 : 128; cv.width = cw; cv.height = ch;
  // más muestras = cortes más precisos (cada ~0.35 s; hasta 120 por clip)
  var n = clamp(Math.floor(clip.dur / 0.35), 8, 120), step = clip.dur / n, samples = [], prev = null, vIdx = {};
  clip.vframes = []; for (var vk = 0; vk < VIS_FRAMES; vk++) vIdx[clamp(Math.round((vk + .5) / VIS_FRAMES * n - .5), 0, n - 1)] = 1; // cuadros para que la IA vea el clip
  for (var i = 0; i < n; i++) {
    var t = (i + .5) * step; await seek(v, t);
    ctx.drawImage(v, 0, 0, cw, ch);
    var r = measure(ctx, cw, ch, prev); prev = r.g;
    if (vIdx[i]) { try { visGrab(clip, v, t); } catch (e) {} }
    samples.push({ t: t, motion: r.motion, sharp: r.sharp, bright: r.bright, spread: r.spread, cx: r.cx, cy: r.cy });
    if (onp && i % 4 === 0) onp(i / n);
  }
  if (samples.length > 1) { samples[0].motion = samples[1].motion; samples[0].spread = samples[1].spread; }
  // suaviza el centro de encuadre para que la cámara virtual no brinque
  for (var si = 1; si < samples.length - 1; si++) { samples[si].fcx = (samples[si - 1].cx + samples[si].cx * 2 + samples[si + 1].cx) / 4; samples[si].fcy = (samples[si - 1].cy + samples[si].cy * 2 + samples[si + 1].cy) / 4; }
  samples.forEach(function (x) { if (x.fcx == null) { x.fcx = x.cx; x.fcy = x.cy; } x.cx = x.fcx; x.cy = x.fcy; });
  clip.an = { samples: samples, step: step };
  var sprs = samples.map(function (x) { return x.spread || 0; }); clip.shaky = pct(sprs, .5) > .36 || pct(sprs, .75) > .5; // cámara movida → se estabiliza
  // cuadros por segundo reales del clip (para saber cuánta cámara lenta aguanta sin repetir cuadros)
  try { var dm = await demux(clip); if (dm && dm.fps) clip.fps = dm.fps; } catch (e) {}
  if (!clip.fps) clip.fps = 30;
  // Cuadro fijo nítido de respaldo, por si el celular no deja reabrir el video al crear
  try {
    var best = samples.reduce(function (a, x) { return x.sharp > a.sharp ? x : a; }, samples[0]);
    await seek(v, best.t); clip.stillT = best.t;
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
  sc += visBonus(clip, start, len, mode); // lo que vio la IA en ese momento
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
  var bi = grid.length > 1 ? grid[1] - grid[0] : 0.6, out = [], t = a, short = 0;
  while (t < b - 1e-3) {
    var kk = k >= 2 ? k + (r() < .25 ? -1 : r() < .2 ? 1 : 0) : k, prog = (t - a) / Math.max(.1, b - a);
    // edición humana: después de 2 cortes rápidos viene una toma más larga (respiro) y antes del resultado se acelera
    if (short >= 2 && r() < .75) { kk = k + 2; short = 0; }
    else if (prog > .7 && kk > 1 && r() < .55) kk = Math.max(1, kk - 1);
    var next = snap(grid, t + Math.max(minLen, kk * bi));
    if (next <= t + 1e-3) next = t + Math.max(minLen, kk * bi);
    if (b - next < minLen) next = b;
    if (next - t <= bi * 2.1) short++; else short = 0;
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

/* ═══════════════ CAJA DE HERRAMIENTAS (tipo CapCut) ═══════════════
   La IA elige cuáles usar en cada reel (o las eliges tú en «Más opciones», o se las pides en «¿Qué le cambio?»).
   Cada herramienta agrega textos, stickers, efectos o partículas que se dibujan sobre el video. */
var TOOLS = {
  colorpop: { name: 'Blanco y negro → color', emoji: '🎨', desc: 'El proceso en blanco y negro y el tatuaje terminado explota a todo color.' },
  contador: { name: 'Contador de horas', emoji: '⏱', desc: 'Un reloj cuenta las horas de trabajo mientras ves el proceso.' },
  ubicacion: { name: 'Ubicación', emoji: '📍', desc: 'Etiqueta animada con tu ciudad y estilo (atrae clientes locales).' },
  comentario: { name: 'Respuesta a comentario', emoji: '💬', desc: 'Burbuja de «Respondiendo al comentario de…» como en TikTok.' },
  pregunta: { name: 'Sticker de pregunta', emoji: '❓', desc: 'Sticker tipo Instagram al final para que te comenten.' },
  emojis: { name: 'Emojis automáticos', emoji: '😍', desc: 'Emojis que saltan cuando la voz dice palabras clave (koi 🐟, dragón 🐉, horas ⏱…).' },
  rodear: { name: 'Rodear el detalle', emoji: '⭕', desc: 'Un círculo dibujado a mano y una flecha señalan el tatuaje terminado.' },
  deslizador: { name: 'Antes / después deslizable', emoji: '↔️', desc: 'Una barra desliza del inicio al resultado con etiquetas ANTES / DESPUÉS.' },
  zoomdetalle: { name: 'Zoom al detalle', emoji: '🔍', desc: 'Acercamiento suave al detalle del tatuaje terminado.' },
  rayos: { name: 'Rayos de luz', emoji: '✨', desc: 'Rayos de luz que giran detrás del resultado.' },
  particulas: { name: 'Partículas', emoji: '🌸', desc: 'Pétalos de sakura, chispas de fuego o polvo dorado según el look.' },
  velocidad: { name: 'Líneas de velocidad', emoji: '💨', desc: 'Líneas tipo anime en el gancho, los golpes y la revelación.' },
  latido: { name: 'Latido', emoji: '💓', desc: 'Pulso de zoom doble (como un corazón) antes del resultado.' },
  cuenta: { name: 'Cuenta regresiva', emoji: '3️⃣', desc: '3, 2, 1… justo antes de revelar el tatuaje.' },
  parte: { name: 'Etiqueta «Parte 1»', emoji: '🔖', desc: 'Etiqueta de serie para que vuelvan por la parte 2.' },
  titulo: { name: 'Nombre del diseño', emoji: '🏷️', desc: 'El nombre del tatuaje aparece como título de película sobre el resultado.' }
};
var TOOL_KEYS = Object.keys(TOOLS);
// Elige las herramientas cuando no las pide ni la IA ni tú: según formato, look, voz y lo que te ha gustado
function autoTools(tpl, styleKey, voice, rr) {
  rr = rr || Math.random; var base = tpl.base, calm = paramsOf(tpl).calm, ls = LEARN.tools || {}, out = [];
  function maybe(k, p) { p = clamp(p + (ls[k] || 0) * .12, 0, .95); if (rr() < p && out.indexOf(k) < 0) out.push(k); }
  maybe('colorpop', base === 'revelacion' || tpl.key === 'antesdespues' ? .45 : .2);
  maybe('contador', base === 'revelacion' || base === 'etapas' || tpl.key === 'timelapse' ? .5 : .2);
  maybe('ubicacion', S.clips.some(function (c) { return c.city; }) || base === 'marca' ? .85 : .25);
  maybe('emojis', voice ? (styleKey === 'minimal' || styleKey === 'cine' ? .2 : .6) : 0);
  maybe('rodear', calm ? .15 : .3);
  maybe('deslizador', tpl.key === 'antesdespues' || tpl.key === 'sanado' ? .8 : .15);
  maybe('zoomdetalle', .55);
  maybe('rayos', styleKey === 'lujo' || styleKey === 'cine' || styleKey === 'japones' ? .45 : .2);
  maybe('particulas', styleKey === 'japones' || styleKey === 'lujo' || styleKey === 'oscuro' ? .6 : .15);
  maybe('velocidad', styleKey === 'manga' ? .9 : styleKey === 'viral' ? .3 : 0);
  maybe('latido', calm ? .1 : .3);
  maybe('cuenta', base === 'revelacion' || base === 'encuesta' ? .25 : .05);
  maybe('pregunta', base === 'encuesta' ? .8 : .15);
  maybe('titulo', S.desc ? (calm ? .45 : .3) : 0);
  maybe('parte', .08);
  if (tpl.key === 'respuesta') out.push('comentario');
  // no saturar: máximo 5 herramientas, y no dos stickers que peleen por el mismo lugar
  if (out.indexOf('pregunta') >= 0 && out.indexOf('titulo') >= 0) out.splice(out.indexOf('titulo'), 1);
  if (out.indexOf('cuenta') >= 0 && out.indexOf('latido') >= 0) out.splice(out.indexOf('latido'), 1);
  return out.slice(0, 4);
}
function cleanTools(list) { return (Array.isArray(list) ? list : String(list || '').split(/[\s,]+/)).map(function (x) { return String(x).toLowerCase().trim(); }).filter(function (x, i, a) { return TOOLS[x] && a.indexOf(x) === i; }); }
// Emojis automáticos: palabra (sin acentos) → emoji
var EMOJI_MAP = [[/^(koi|carpa|pez|peces)/, '🐟'], [/^(dragon|dragones)/, '🐉'], [/^(tigre|tigres)/, '🐯'], [/^(serpiente|vibora)/, '🐍'], [/^(rosa|rosas|flor|flores|peonia|loto)/, '🌹'], [/^(sakura|cerezo)/, '🌸'],
  [/^(ola|olas|mar|agua)/, '🌊'], [/^(fuego|llama|llamas)/, '🔥'], [/^(calavera|muerte|craneo)/, '💀'], [/^(samurai|katana|espada)/, '⚔️'], [/^(mascara|hannya|oni|demonio)/, '👹'], [/^(fenix|ave|pajaro|aguila)/, '🦅'],
  [/^(gato|gatos)/, '🐱'], [/^(lobo|lobos)/, '🐺'], [/^(luna)/, '🌙'], [/^(sol)$/, '☀️'], [/^(horas?|minutos|tiempo|sesion|sesiones)/, '⏱'], [/^(color|colores|tinta|tintas)/, '🎨'], [/^(dolor|duele|dolio|aguanto)/, '😬'],
  [/^(amor|corazon|mama|papa|hijo|hija|familia)/, '❤️'], [/^(brazo|antebrazo)/, '💪'], [/^(espalda)/, '🔙'], [/^(primer|primero|primera)/, '🥇'], [/^(perfect|increible|brutal|espectacular|hermoso|hermosa)/, '😍'],
  [/^(agenda|agendar|cita|citas|mensaje|dm|escribeme)/, '📩'], [/^(orizaba|veracruz|mexico|ciudad)/, '📍'], [/^(diseno|boceto|dibujo|plantilla)/, '✏️'], [/^(cuidado|cuidados|crema|sanar|sanado)/, '🧴'], [/^(dinero|precio|ahorro)/, '💸']];
function emojiFor(w) { var c = cleanW(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]/g, ''); if (c.length < 3 && c !== 'dm' && c !== 'sol') return ''; for (var i = 0; i < EMOJI_MAP.length; i++) if (EMOJI_MAP[i][0].test(c)) return EMOJI_MAP[i][1]; return ''; }
function drawEmoji(ctx, e, x, y, size, lt) {
  var p = clamp(lt / .28, 0, 1), sc = easeOutBack(p) * (1 + .06 * Math.sin(lt * 9) * (lt < 1 ? 1 : 0)), a = clamp(lt / .1, 0, 1);
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y - (1 - p) * 40); ctx.rotate(Math.sin(lt * 5) * .12); ctx.scale(sc, sc);
  ctx.font = size + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18; ctx.fillText(e, 0, 0); ctx.restore();
}
// trazo «a mano» (círculo) que se dibuja solo
function handCircle(ctx, cx, cy, rx, ry, prog, color, seed) {
  if (prog <= 0) return; var n = 60, end = Math.floor(n * 1.12 * clamp(prog, 0, 1));
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 10; ctx.beginPath();
  for (var i = 0; i <= end; i++) { var a = -2.2 + i / n * Math.PI * 2, wob = 1 + .05 * Math.sin(i * .7 + seed) + .03 * (i / n); var x = cx + Math.cos(a) * rx * wob, y = cy + Math.sin(a) * ry * wob; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.stroke(); ctx.restore();
}
function handArrow(ctx, x1, y1, x2, y2, prog, color) {
  if (prog <= 0) return; var p = easeOut(prog), mx = (x1 + x2) / 2 + 80, my = (y1 + y2) / 2 - 40, ex = x1 + (x2 - x1) * p, ey = y1 + (y2 - y1) * p;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x1 + (mx - x1) * p, y1 + (my - y1) * p, ex, ey); ctx.stroke();
  if (p > .95) { var ang = Math.atan2(y2 - my, x2 - mx); ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(ang - .5) * 46, y2 - Math.sin(ang - .5) * 46); ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(ang + .5) * 46, y2 - Math.sin(ang + .5) * 46); ctx.stroke(); }
  ctx.restore();
}
// partículas: pétalos de sakura, chispas, polvo dorado
function particles(ctx, t, kind, amt, seed) {
  var n = Math.round((kind === 'oro' ? 34 : kind === 'chispas' ? 40 : 26) * clamp(amt, .4, 1.6));
  ctx.save();
  for (var i = 0; i < n; i++) {
    var h1 = hash(seed + i * 3.1), h2 = hash(seed + i * 7.7), h3 = hash(seed + i * 13.3);
    if (kind === 'sakura') {
      var v = 90 + 110 * h2, y = ((h1 * (H + 200)) + t * v) % (H + 200) - 100, x = (h3 * W + Math.sin(t * 1.3 + i) * 70 + t * 40) % (W + 100) - 50, s = 14 + 16 * h2;
      ctx.globalAlpha = .85; ctx.translate(x, y); ctx.rotate(t * (1 + h1) + i); ctx.scale(1, .55 + .45 * Math.sin(t * 3 + i));
      ctx.fillStyle = h3 < .5 ? '#ffc4d8' : '#ff9ec0'; ctx.beginPath(); ctx.ellipse(0, 0, s, s * .62, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(-s * .2, -s * .1, s * .4, s * .2, 0, 0, 7); ctx.fill();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else if (kind === 'chispas') {
      var life = 2.2 + 2 * h2, ph = ((t + h1 * life) % life) / life, x2 = h3 * W + Math.sin(t * 2 + i) * 30, y2 = H * (1.02 - ph * (.7 + .4 * h1)), r = (2 + 4 * h2) * (1 - ph);
      ctx.globalAlpha = (1 - ph) * (.6 + .4 * Math.sin(t * 20 + i)); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = h1 < .5 ? '#ffb347' : '#ff5a1f';
      ctx.beginPath(); ctx.arc(x2, y2, r + 3, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    } else {
      var tw = .5 + .5 * Math.sin(t * (2 + 3 * h2) + i * 2), x3 = h3 * W + Math.sin(t * .5 + i) * 40, y3 = ((h1 * H) - t * (20 + 30 * h2)) % H; if (y3 < 0) y3 += H;
      var r3 = (3 + 6 * h2) * tw; ctx.globalAlpha = tw * .9; ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(x3, y3, 0, x3, y3, r3 * 3); g.addColorStop(0, 'rgba(255,240,190,1)'); g.addColorStop(.4, 'rgba(232,182,74,.7)'); g.addColorStop(1, 'rgba(232,182,74,0)'); ctx.fillStyle = g; ctx.fillRect(x3 - r3 * 3, y3 - r3 * 3, r3 * 6, r3 * 6);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  ctx.restore();
}
// líneas de velocidad tipo anime alrededor del cuadro
function speedLines(ctx, t, k) {
  if (k <= .02) return; var r = rng(Math.floor(t * FPS) * 131 + 7), cx = W / 2, cy = H * .45;
  ctx.save(); ctx.globalAlpha = .85 * k; ctx.fillStyle = '#fff';
  for (var i = 0; i < 70; i++) { var a = r() * Math.PI * 2, w = .004 + r() * .012, r0 = 520 + r() * 260, r1 = 1500; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a - w) * r1, cy + Math.sin(a - w) * r1); ctx.lineTo(cx + Math.cos(a + w) * r1, cy + Math.sin(a + w) * r1); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
// rayos de luz que giran detrás del resultado
function lightRays(ctx, t, a, col) {
  if (a <= .01) return; var cx = W / 2, cy = H * .3, n = 14;
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.translate(cx, cy); ctx.rotate(t * .12);
  var g = ctx.createRadialGradient(0, 0, 0, 0, 0, H); g.addColorStop(0, 'rgba(' + col.join(',') + ',' + (.5 * a) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g;
  for (var i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, H, i * Math.PI * 2 / n, i * Math.PI * 2 / n + .1); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
// puntos de cómic (manga)
function halftone() { var c = mk(16, 16), x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.arc(4, 4, 2.4, 0, 7); x.arc(12, 12, 2.4, 0, 7); x.fill(); return c; }
// dibuja los stickers y textos de las herramientas
function drawTool(ctx, o, t, lt, out, sty, edl) {
  var acc = sty.accent === '#ffffff' ? GOLD : sty.accent;
  if (o.type === 'counter') {
    var p = clamp((t - o.a) / Math.max(.5, o.b - o.a), 0, 1), mins = Math.round(o.hours * 60 * easeInOut(p)), hh = Math.floor(mins / 60), mm = mins % 60;
    var txt = hh + 'h ' + (mm < 10 ? '0' : '') + mm + 'm', ap = clamp(lt / .3, 0, 1) * out, done = p >= 1;
    ctx.save(); ctx.globalAlpha *= ap; var x = 54, y = sty.bars ? 230 : 150, sc = done ? 1 + .15 * Math.max(0, 1 - (t - o.b) / .3) : 1;
    ctx.translate(x, y); ctx.scale(sc, sc); ctx.font = FONTS.anton(58); var tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(10,10,10,.78)'; roundRect(ctx, 0, -46, tw + 120, 92, 46); ctx.fill();
    ctx.strokeStyle = acc; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(46, 0, 24, 0, 7); ctx.stroke(); ctx.save(); ctx.translate(46, 0); ctx.rotate(p * Math.PI * 2 * Math.max(1, o.hours)); ctx.fillStyle = acc; ctx.fillRect(-2.5, -18, 5, 18); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 84, 3); ctx.font = FONTS.montl(24); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText('de trabajo', 86, 60);
    ctx.restore();
  } else if (o.type === 'loc') {
    var e = easeOut(lt / .45), x0 = -700 + 760 * e - (1 - out) * 120, y0 = H * (sty.bars ? .22 : .19);
    ctx.save(); ctx.globalAlpha *= out; ctx.font = FONTS.anton(64); var w1 = ctx.measureText(o.text).width; ctx.font = FONTS.montl(32); var w2 = ctx.measureText(o.sub).width;
    var bw = Math.max(w1, w2) + 110; ctx.fillStyle = 'rgba(10,10,10,.8)'; roundRect(ctx, x0, y0 - 62, bw, 132, 18); ctx.fill(); ctx.fillStyle = acc; ctx.fillRect(x0, y0 - 62, 12, 132);
    ctx.font = '52px "Apple Color Emoji","Noto Color Emoji",sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText('📍', x0 + 26, y0 - 14);
    ctx.fillStyle = '#fff'; ctx.font = FONTS.anton(64); ctx.fillText(o.text, x0 + 86, y0 - 14); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = FONTS.montl(32); ctx.fillText(o.sub, x0 + 88, y0 + 42);
    ctx.restore();
  } else if (o.type === 'comment') {
    var e2 = easeOutBack(clamp(lt / .4, 0, 1)), cy = H * .44;
    ctx.save(); ctx.globalAlpha *= clamp(lt / .15, 0, 1) * out; ctx.translate(W / 2, cy); ctx.scale(e2, e2); ctx.translate(-W / 2, -cy);
    var f = cachedFit(ctx, 'cm' + o.text, function () { return fitText(ctx, o.text, FONTS.mont8, 50, 36, W * .7, 3, false); }); ctx.font = FONTS.mont8(f.size);
    var bw2 = Math.max(W * .62, Math.max.apply(null, f.lines.map(function (l) { return l.w; })) + 80), bh2 = f.lines.length * f.size * 1.25 + 118, bx = W / 2 - bw2 / 2, by = cy - bh2 / 2;
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 30; ctx.fillStyle = '#fff'; roundRect(ctx, bx, by, bw2, bh2, 30); ctx.fill(); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.moveTo(bx + 70, by + bh2 - 2); ctx.lineTo(bx + 56, by + bh2 + 34); ctx.lineTo(bx + 112, by + bh2 - 2); ctx.fill();
    ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(bx + 54, by + 52, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#888'; ctx.font = FONTS.montl(28); ctx.textBaseline = 'middle'; ctx.fillText('Respondiendo al comentario de ' + (o.user || '@cliente'), bx + 92, by + 52);
    ctx.fillStyle = '#111'; ctx.font = FONTS.mont8(f.size); f.lines.forEach(function (ln, i) { ctx.fillText(ln.t.map(function (x) { return x.w; }).join(' '), bx + 40, by + 110 + i * f.size * 1.25); });
    ctx.restore();
  } else if (o.type === 'question') {
    var e3 = easeOutBack(clamp(lt / .4, 0, 1)), qy = H * .4, qw = W * .74;
    ctx.save(); ctx.globalAlpha *= clamp(lt / .15, 0, 1) * out; ctx.translate(W / 2, qy); ctx.rotate(-.03); ctx.scale(e3, e3); ctx.translate(-W / 2, -qy);
    var fq = cachedFit(ctx, 'q' + o.text, function () { return fitText(ctx, o.text, FONTS.mont8, 52, 36, qw - 80, 3, false); }); ctx.font = FONTS.mont8(fq.size);
    var qh = fq.lines.length * fq.size * 1.2 + 190, qx = W / 2 - qw / 2, qt = qy - qh / 2;
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 30; ctx.fillStyle = '#fff'; roundRect(ctx, qx, qt, qw, qh, 34); ctx.fill(); ctx.shadowBlur = 0;
    var gq = ctx.createLinearGradient(qx, 0, qx + qw, 0); gq.addColorStop(0, '#CC0000'); gq.addColorStop(1, acc === '#CC0000' ? GOLD : acc); ctx.fillStyle = gq;
    ctx.save(); roundRect(ctx, qx, qt, qw, fq.lines.length * fq.size * 1.2 + 70, 34); ctx.clip(); ctx.fillRect(qx, qt, qw, qh); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; fq.lines.forEach(function (ln, i) { ctx.fillText(ln.t.map(function (x) { return x.w; }).join(' '), W / 2, qt + 48 + i * fq.size * 1.2); });
    ctx.fillStyle = '#f0f0f0'; roundRect(ctx, qx + 30, qt + qh - 100, qw - 60, 72, 20); ctx.fill(); ctx.fillStyle = '#999'; ctx.font = FONTS.montl(32);
    var typing = 'Escribe tu respuesta' + (Math.floor(lt * 2) % 2 ? '|' : ''); ctx.fillText(typing, W / 2, qt + qh - 64);
    ctx.restore();
  } else if (o.type === 'circle') {
    var cx = W / 2, cyc = H * .47, pr = (lt - .2) / .7;
    handCircle(ctx, cx, cyc, W * .36, H * .19, pr * out, acc, 3);
    if (pr > 1) { ctx.save(); ctx.globalAlpha *= out; handArrow(ctx, W * .88, H * .2, W * .74, H * .32, (lt - .9) / .4, acc); ctx.restore(); }
  } else if (o.type === 'slider' && o.img) {
    var hold = .35, sp = clamp((lt - hold) / 1.5, 0, 1), d = W * (1 - easeInOut(sp)), im = o.img;
    if (d > 2) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, d, H); ctx.clip(); ctx.filter = 'grayscale(.3)'; drawImg(ctx, im, im.width || im.naturalWidth, im.height || im.naturalHeight, 0, W, H, 'cover', .5, .5, 1.02, 0, 0, 0); ctx.filter = 'none'; ctx.restore(); }
    ctx.save(); ctx.globalAlpha *= out; if (d > 2 && d < W - 2) { ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 16; ctx.fillRect(d - 4, 0, 8, H); ctx.beginPath(); ctx.arc(d, H * .5, 40, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.font = FONTS.anton(36); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('↔', d, H * .5); }
    ctx.shadowBlur = 0; ctx.font = FONTS.anton(52); ctx.textBaseline = 'middle';
    if (d > 260) { ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(0,0,0,.6)'; roundRect(ctx, 40, H * .62, 230, 80, 16); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText('ANTES', 64, H * .62 + 42); }
    if (d < W - 260) { ctx.textAlign = 'right'; ctx.fillStyle = acc; roundRect(ctx, W - 300, H * .62, 260, 80, 16); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillText('DESPUÉS', W - 64, H * .62 + 42); }
    ctx.restore();
  } else if (o.type === 'countdown') {
    var n = 3 - Math.floor(lt / (o.to - o.from) * 3), fr = (lt / ((o.to - o.from) / 3)) % 1;
    if (n < 1) return; ctx.save(); ctx.globalAlpha *= 1 - fr * .7; ctx.translate(W / 2, H * .45); ctx.scale(1.6 - .6 * easeOut(fr), 1.6 - .6 * easeOut(fr));
    ctx.font = FONTS.anton(320); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 18; ctx.strokeStyle = '#000'; ctx.strokeText(String(n), 0, 0); ctx.fillStyle = acc; ctx.fillText(String(n), 0, 0); ctx.restore();
  } else if (o.type === 'part') {
    ctx.save(); ctx.globalAlpha *= clamp(lt / .3, 0, 1) * out; ctx.translate(W - 60, sty.bars ? 230 : 150); ctx.rotate(.06); ctx.font = FONTS.anton(50); var pw = ctx.measureText(o.text).width + 50;
    ctx.fillStyle = acc; roundRect(ctx, -pw, -40, pw, 80, 14); ctx.fill(); ctx.fillStyle = '#111'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(o.text, -25, 3); ctx.restore();
  } else if (o.type === 'ablabel') {
    // letra grande de la opción (A / B) en una esquina
    var e4 = easeOutBack(clamp(lt / .35, 0, 1)); ctx.save(); ctx.globalAlpha *= out; ctx.translate(W - 150, H * .3); ctx.scale(e4, e4); ctx.rotate(.08);
    ctx.fillStyle = o.text === 'A' ? '#CC0000' : acc === '#CC0000' ? GOLD : acc; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(0, 0, 105, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff'; ctx.font = FONTS.anton(150); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.text, 0, 8); ctx.restore();
  } else if (o.type === 'split') {
    // las dos opciones lado a lado + pregunta
    var se = easeInOut(clamp(lt / .45, 0, 1)), half = W / 2;
    ctx.save(); ctx.globalAlpha *= out; ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, W, H);
    [[o.a, 0, 'A'], [o.b, 1, 'B']].forEach(function (z) {
      var im = z[0]; if (!im) return; ctx.save(); var x0 = z[1] ? half + (1 - se) * half : -(1 - se) * half; ctx.beginPath(); ctx.rect(x0, 0, half, H); ctx.clip(); ctx.translate(x0, 0);
      drawImg(ctx, im, im.naturalWidth || im.width, im.naturalHeight || im.height, 0, half, H, 'cover', .5, .5, 1.02 + .04 * lt / 3, 0, 0, 0); ctx.restore();
      ctx.save(); ctx.translate((z[1] ? half * 1.5 : half * .5), H * .36); ctx.fillStyle = z[2] === 'A' ? '#CC0000' : (acc === '#CC0000' ? GOLD : acc); ctx.beginPath(); ctx.arc(0, 0, 70, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = FONTS.anton(96); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(z[2], 0, 6); ctx.restore();
    });
    ctx.fillStyle = '#fff'; ctx.fillRect(half - 4, 0, 8, H);
    var vs = easeOutBack(clamp((lt - .35) / .3, 0, 1)); ctx.translate(half, H * .5); ctx.scale(vs, vs); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, 74, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = FONTS.anton(70); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('VS', 0, 4); ctx.setTransform(1, 0, 0, 1, 0, 0);
    var fq2 = cachedFit(ctx, 'sq' + o.q, function () { return fitText(ctx, o.q, FONTS.anton, 96, 56, W * .86, 2, true); });
    ctx.globalAlpha = out * clamp((lt - .5) / .3, 0, 1); ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 24;
    drawAnimatedBlock(ctx, fq2, FONTS.anton, H * .78, Math.max(0, lt - .5), { anim: 'pop', deco: 'box', em: acc, stroke: .1 });
    ctx.restore();
  } else if (o.type === 'title') {
    var ft = cachedFit(ctx, 'tt' + o.text, function () { return fitText(ctx, o.text, FONTS.serif, 92, 50, W * .84, 2, true); }), ty = H * (o.y || .68);
    blockLines(ctx, ft, ty, lt, acc, out); ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 24;
    drawAnimatedBlock(ctx, ft, FONTS.serif, ty, lt, { anim: 'spread', deco: 'none', stroke: .04, out: out });
    var sub = clamp((lt - .6) / .4, 0, 1) * out; if (sub > 0 && o.sub) { ctx.save(); ctx.globalAlpha *= sub; ctx.font = FONTS.montl(34); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(o.sub, W / 2, ty + blockSize(ft, 1.06).h / 2 + 70); ctx.restore(); }
  }
}

/* ═══════════════ OJO · LA IA VE TUS CLIPS ═══════════════
   Toma cuadros de cada clip, arma hojas de contacto numeradas y se las manda a una IA con visión
   (Gemini con tu llave → Groq con tu llave → IA abierta gratis). La IA dice qué pasa en cada cuadro
   (plantilla, línea, color, limpieza, resultado, reacción del cliente…), qué tan bueno es y cuál
   es el mejor gancho. Con eso: los cortes escogen los mejores momentos de verdad, el gancho abre con
   lo más llamativo, las etapas se nombran solas y los textos hablan de lo que realmente se ve. */
var MOMENTS = { antes: 'ANTES', diseno: 'DISEÑO', plantilla: 'PLANTILLA', preparacion: 'PREPARACIÓN', linea: 'LÍNEA', sombra: 'SOMBRA', color: 'COLOR', detalle: 'DETALLES', limpieza: 'LIMPIEZA', resultado: 'RESULTADO', reaccion: 'REACCIÓN', cliente: 'CLIENTE', estudio: 'ESTUDIO', ciudad: 'CIUDAD', borroso: '', nada: '' };
var VIS_FRAMES = 9;
function visSig(c) { return [c.name, c.file && c.file.size, c.lm].join('|'); }
function visCache() { return lsGet('reels-vision-v1', {}); }
// guarda cuadros pequeños durante el análisis (no hace falta volver a abrir el video)
function visGrab(clip, src, t) {
  var cw = 216, ch = 384, c = mk(cw, ch), x = c.getContext('2d'), sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height;
  x.fillStyle = '#000'; x.fillRect(0, 0, cw, ch);
  var kf = sw > sh ? Math.min(cw / sw, ch / sh) : Math.max(cw / sw, ch / sh), dw = sw * kf, dh = sh * kf;
  x.drawImage(src, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  (clip.vframes = clip.vframes || []).push({ t: t, cv: c });
}
function visKey() {
  var k = { gemini: '', groq: '' };
  // la llave de Ajustes solo cuenta si la elegiste (arriba a la derecha); Gemini va por INKAI.see
  try { if (INKAI.active() === 'groq') k.groq = INKAI.getCfg().keys.groq || ''; } catch (e) {}
  if (CFG.geminiKey) k.gemini = CFG.geminiKey;
  if (window.__VISION_KEYS) { k.gemini = k.gemini || window.__VISION_KEYS.gemini || ''; k.groq = k.groq || window.__VISION_KEYS.groq || ''; }
  return k;
}
function parseJSON(t) {
  t = String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```json|```/g, '').trim();
  try { return JSON.parse(t); } catch (e) {}
  var a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) {} }
  throw new Error('La IA de visión no respondió en JSON');
}
// manda las imágenes a la mejor IA con visión disponible
var visModels = null; // Groq retira modelos seguido: se pregunta cuáles hay HOY y se usa el que ve imágenes
async function groqVision(key) {
  if (visModels) return visModels;
  var pref = ['qwen/qwen3.8-27b', 'qwen/qwen3.6-27b'], ids = [];
  try { var r = await withTimeout(fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + key } }), 15000, 'Groq tardó'); if (r.ok) ids = ((await r.json()).data || []).filter(function (m) { return m && m.id && m.active !== false; }).map(function (m) { return m.id; }); } catch (e) {}
  if (!ids.length) return pref;
  var see = ids.filter(function (m) { return /qwen3\.\d+-\d+b|-vl|vision|llama-4|scout|maverick/i.test(m) && !/guard|safeguard/i.test(m); });
  see.sort(function (a, b) { var x = pref.indexOf(a), y = pref.indexOf(b); return (x < 0 ? 9 : x) - (y < 0 ? 9 : y); });
  return (visModels = see.length ? see : pref);
}
async function visionAI(prompt, imgs, onp) {
  var k = visKey(), errs = [];
  if (window.INKAI && INKAI.see && INKAI.isMine()) {
    try {
      onp && onp('Tu IA está viendo tus clips…');
      var mine = await INKAI.see(prompt, imgs); if (mine) return { data: parseJSON(mine.text), engine: mine.engine };
    } catch (e) { errs.push(e.message); if (window.INK_TOAST) INK_TOAST('⚠ Tu IA no pudo ver los clips (' + e.message + '). Sigo con la gratis.'); }
  }
  if (k.gemini) {
    for (var m of ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite']) {
      try {
        onp && onp('La IA (Gemini) está viendo tus clips…');
        var parts = [{ text: prompt }].concat(imgs.map(function (d) { return { inline_data: { mime_type: 'image/jpeg', data: d.split(',')[1] } }; }));
        var r = await withTimeout(fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', headers: { 'x-goog-api-key': k.gemini, 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: parts }], generationConfig: { temperature: .2, responseMimeType: 'application/json', maxOutputTokens: 4000 } }) }), 90000, 'Gemini tardó');
        if (!r.ok) throw new Error('Gemini ' + r.status);
        var j = await r.json(), tx = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(function (p) { return p.text || ''; }).join('');
        return { data: parseJSON(tx), engine: 'Gemini' };
      } catch (e) { errs.push(e.message); }
    }
  }
  if (k.groq) {
    for (var gm of await groqVision(k.groq)) {
      var plain = false;
      for (var tg = 0; tg < 5; tg++) {
        try {
          onp && onp('La IA (Groq) está viendo tus clips…');
          var content = [{ type: 'text', text: prompt }].concat(imgs.slice(0, 3).map(function (d) { return { type: 'image_url', image_url: { url: d } }; }));
          var gb = { model: gm, messages: [{ role: 'user', content: content }], temperature: .2, max_completion_tokens: 2200 };
          if (!plain) { gb.response_format = { type: 'json_object' }; if (/qwen/.test(gm)) gb.reasoning_effort = 'none'; }
          var r2 = await withTimeout(fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + k.groq, 'Content-Type': 'application/json' }, body: JSON.stringify(gb) }), 120000, 'Groq tardó');
          if (r2.status === 429 && tg < 4) { var ra = clamp(+(r2.headers.get('retry-after') || 0) || 20, 3, 65); onp && onp('La IA gratis pidió esperar ' + Math.round(ra) + ' s…'); await sleep(ra * 1000 + 500); continue; }
          if (r2.status === 400 && !plain) { console.error('[ojo] ' + gm + ': ' + (await r2.text().catch(function () { return ''; })).slice(0, 120)); plain = true; continue; }
          if (!r2.ok) throw new Error('Groq ' + r2.status);
          var j2 = await r2.json();
          return { data: parseJSON(j2.choices[0].message.content), engine: 'Groq · ' + gm.replace(/^.*\//, '') };
        } catch (e) { errs.push(e.message); break; }
      }
    }
  }
  // gratis sin llave (más lenta y a veces ocupada)
  try {
    onp && onp('La IA gratis está viendo tus clips (puede tardar ~1 min)…');
    var c3 = [{ type: 'text', text: prompt }].concat(imgs.slice(0, 3).map(function (d) { return { type: 'image_url', image_url: { url: d } }; }));
    var r3 = await withTimeout(fetch('https://text.pollinations.ai/openai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'openai', messages: [{ role: 'user', content: c3 }], temperature: .2, referrer: 'inkbot' }) }), 120000, 'La IA gratis tardó');
    if (!r3.ok) throw new Error('Pollinations ' + r3.status);
    var j3 = await r3.json();
    return { data: parseJSON(j3.choices[0].message.content), engine: 'IA gratis' };
  } catch (e) { errs.push(e.message); }
  throw new Error(errs.slice(-2).join(' · ') || 'Sin IA de visión');
}
// hojas de contacto: 6 cuadros por fila, cada uno con su número grande
function contactSheets(cells, perSheet, cols) {
  var out = [], cw = 216, ch = 384; cols = cols || 6;
  for (var s = 0; s < cells.length; s += perSheet) {
    var part = cells.slice(s, s + perSheet), rows = Math.ceil(part.length / cols), c = mk(cw * Math.min(cols, part.length), ch * rows), x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    part.forEach(function (cell, i) {
      var px = (i % cols) * cw, py = Math.floor(i / cols) * ch; x.drawImage(cell.cv, px, py);
      x.fillStyle = '#FFE14D'; x.fillRect(px, py, 70, 44); x.fillStyle = '#000'; x.font = 'bold 32px Arial'; x.textBaseline = 'middle'; x.fillText(String(cell.n), px + 8, py + 23);
      x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(px + 1, py + 1, cw - 2, ch - 2);
    });
    out.push(c.toDataURL('image/jpeg', .72));
  }
  return out;
}
// La IA mira todo el material (una sola vez por juego de clips; queda guardado)
async function seeClips(clips, onp) {
  if (CFG.vision === false) return null;
  var key = clips.map(visSig).join('#');
  if (S.vision && S.vision.key === key) return S.vision;
  var cache = visCache();
  if (cache[key] && cache[key].v === 3) { applyVision(clips, cache[key]); S.vision = cache[key]; return S.vision; }
  var cells = visCells(clips); if (!cells.length) return null;
  // una hoja por video (3×3) y las fotos juntas: así la IA entiende qué PASA en cada clip, no solo cuadros sueltos
  var groups = [], pics = [];
  clips.forEach(function (c, ci) { var mine = cells.filter(function (x) { return x.ci === ci; }); if (!mine.length) return; if (c.kind === 'image') pics = pics.concat(mine); else groups.push(mine); });
  for (var pi = 0; pi < pics.length; pi += 6) groups.push(pics.slice(pi, pi + 6));
  var size = visKey().gemini ? 3 : 2, got = [], fails = [], engine = '';
  for (var gi = 0; gi < groups.length; gi += size) {
    var part = groups.slice(gi, gi + size), imgs = part.map(function (g) { return contactSheets(g, 9, 3)[0]; });
    var legend = part.map(function (g, hi) { var cis = g.map(function (x) { return x.ci; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
      return 'Hoja ' + (hi + 1) + ': ' + cis.map(function (ci) { var c = clips[ci]; return (c.kind === 'image' ? 'FOTO ' : 'VIDEO ') + (ci + 1) + (c.kind === 'video' ? ' de ' + Math.round(c.dur || 0) + ' s' : '') + (c.note ? ' (él dice que es: ' + c.note + ')' : '') + ', cuadros ' + g.filter(function (x) { return x.ci === ci; }).map(function (x) { return x.n + (c.kind === 'video' ? '@' + x.t.toFixed(1) + 's' : ''); }).join(', '); }).join(' · '); }).join('\n');
    var prompt = 'Eres el asistente de edición de un tatuador (' + (CFG.estilo || 'tatuaje') + '). Cada imagen es una hoja con cuadros de su material, en orden de tiempo; cada cuadro tiene su NÚMERO amarillo arriba a la izquierda.\n' + legend + '\n'
      + (S.desc ? 'Proyecto: ' + S.desc + '\n' : '') + (S.about ? 'Él cuenta: ' + String(S.about).slice(0, 400) + '\n' : '')
      + 'Para CADA cuadro: "momento" con SOLO una clave: ' + Object.keys(MOMENTS).join(', ') + ' (antes = la piel o los tatuajes viejos antes de trabajar; diseno = boceto en papel o tablet; plantilla = calca morada sobre la piel; preparacion = guantes, máquina, tintas; linea/sombra/color = la aguja trabajando en esa etapa; detalle = acercamiento; limpieza = limpiando con toalla; resultado = tatuaje terminado y limpio; reaccion = gesto del cliente; borroso = no se distingue; nada = no sirve), "que" = qué se ve exactamente en 4 a 9 palabras, "calidad" 1-10 (nitidez, luz, encuadre) y "wow" 1-10 (qué tanto detiene el scroll).\n'
      + 'Para cada video o foto: "resumen" = qué PASA de principio a fin en 1 frase concreta (qué parte del tatuaje, qué se hace, qué cambia).\nDescribe SOLO lo que se ve, en español de México, sin inventar.\n'
      + 'Responde SOLO JSON: {"tatuaje":"diseño y zona en pocas palabras","zona":"","colores":"","clips":[{"clip":1,"resumen":""}],"cuadros":[{"n":1,"momento":"clave","que":"","calidad":7,"wow":5}],"avisos":["solo si algo está mal: borroso, oscuro…"]}';
    try { var res = await visionAI(prompt, imgs, function (m) { onp && onp(m + (groups.length > size ? ' (' + (Math.floor(gi / size) + 1) + ' de ' + Math.ceil(groups.length / size) + ')' : '')); }); got.push(res.data || {}); engine = res.engine; }
    catch (e) { fails.push(e.message); }
  }
  if (!got.length) throw new Error(fails[0] || 'La IA no pudo ver tus clips');
  var byN = {}, sums = {}, first = function (k) { return String((got.filter(function (d) { return d[k]; }).pop() || {})[k] || '').trim(); }, avs = [];
  got.forEach(function (d) { (Array.isArray(d.cuadros) ? d.cuadros : []).forEach(function (x) { if (x && x.n != null) byN[+x.n] = x; }); (Array.isArray(d.clips) ? d.clips : []).forEach(function (x) { if (x && x.clip) sums[+x.clip] = String(x.resumen || '').slice(0, 220); }); (Array.isArray(d.avisos) ? d.avisos : []).forEach(function (a) { avs.push(String(a)); }); });
  var V2 = { v: 3, key: key, engine: engine, partial: fails.length, desc: first('tatuaje').slice(0, 160), zona: first('zona'), colores: first('colores'), avisos: avs.slice(0, 4), sums: sums,
    cells: cells.map(function (c) { var x = byN[c.n] || {}, tag = String(x.momento || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return { n: c.n, ci: c.ci, t: +c.t.toFixed(2), tag: MOMENTS[tag] != null ? tag : '', que: String(x.que || '').slice(0, 90), q: clamp(+x.calidad || 5, 1, 10), wow: clamp(+x.wow || 5, 1, 10) }; }) };
  var topOf = function (f) { var a = V2.cells.filter(f).sort(function (p, q) { return q.wow + q.q - p.wow - p.q; })[0]; return a ? a.n : 0; };
  V2.react = topOf(function (x) { return x.tag === 'reaccion'; }); V2.result = topOf(function (x) { return x.tag === 'resultado'; }); V2.hook = V2.react || topOf(function (x) { return x.tag && x.tag !== 'borroso' && x.tag !== 'nada'; });
  applyVision(clips, V2); S.vision = V2;
  if (!fails.length && typeof window.__ONVISION === 'function') { try { await window.__ONVISION(JSON.parse(JSON.stringify(Object.assign({}, V2, { refs: undefined })))); } catch (e) {} }
  if (!fails.length) { cache[key] = V2; var ks = Object.keys(cache); if (ks.length > 30) delete cache[ks[0]]; lsSet('reels-vision-v1', cache); }
  return V2;
}
function applyVision(clips, V2) {
  clips.forEach(function (c, i) { c.vis = []; c.visSum = (V2.sums || {})[i + 1] || ''; });
  V2.cells.forEach(function (x) { var c = clips[x.ci]; if (c) c.vis.push(x); });
  clips.forEach(function (c) {
    var cnt = {}; c.vis.forEach(function (x) { if (x.tag && MOMENTS[x.tag]) cnt[x.tag] = (cnt[x.tag] || 0) + 1; });
    c.visTag = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0] || '';
    c.visBad = c.vis.length && c.vis.every(function (x) { return x.tag === 'borroso' || x.tag === 'nada' || x.q <= 3; });
  });
  function ref(n) { var x = V2.cells.filter(function (c) { return c.n === n; })[0]; return x && clips[x.ci] ? { clip: clips[x.ci], t: x.t, tag: x.tag } : null; }
  V2.refs = { hook: ref(V2.hook), result: ref(V2.result), react: ref(V2.react) };
}
// bono para una ventana del clip según lo que vio la IA (se suma al puntaje técnico)
var VIS_W = { hook: { reaccion: .45, resultado: .25, color: .15, linea: .1, detalle: .15, preparacion: -.15, limpieza: -.2, borroso: -.5, nada: -.5 },
  reveal: { resultado: .5, reaccion: .2, detalle: .15, limpieza: -.1, linea: -.3, plantilla: -.3, borroso: -.5, nada: -.5 },
  action: { linea: .12, sombra: .12, color: .18, detalle: .15, plantilla: .05, diseno: .05, preparacion: -.12, limpieza: -.18, borroso: -.5, nada: -.5, resultado: -.05 },
  detail: { detalle: .3, color: .15, resultado: .1, borroso: -.5, nada: -.5 },
  cold: { color: .3, detalle: .25, linea: .2, sombra: .2, plantilla: -.15, diseno: -.2, preparacion: -.3, limpieza: -.35, resultado: -.7, reaccion: -.7, cliente: -.3, borroso: -.6, nada: -.6 } };
var COLD_WEAK = /^(diseno|plantilla|preparacion|estudio|cliente|limpieza|nada|borroso|ciudad)?$/;
function visBonus(clip, start, len, mode) {
  if (!clip.vis || !clip.vis.length) return 0;
  var w = VIS_W[mode] || VIS_W.action, inW = clip.vis.filter(function (x) { return x.t >= start - .6 && x.t <= start + len + .6; });
  if (!inW.length) inW = [clip.vis.reduce(function (a, x) { return Math.abs(x.t - start - len / 2) < Math.abs(a.t - start - len / 2) ? x : a; }, clip.vis[0])];
  var b = 0; inW.forEach(function (x) { b += (w[x.tag] || 0) + (x.q - 5) * .04 + (x.wow - 5) * (mode === 'hook' ? .06 : .035); });
  return b / inW.length;
}
function visionSummary() {
  var V2 = S.vision; if (!V2) return '';
  var parts = S.clips.map(function (c, i) { return c.visTag ? 'clip ' + (i + 1) + ': ' + MOMENTS[c.visTag].toLowerCase() : ''; }).filter(Boolean);
  return (V2.desc ? 'Se ve: ' + V2.desc + (V2.colores ? ' (' + V2.colores + ')' : '') + '. ' : '') + (parts.length ? 'Momentos: ' + parts.join(', ') + '. ' : '') + (V2.refs && V2.refs.react ? 'Hay reacción del cliente. ' : '');
}

/* ═══════════════ MODO HISTORIA ═══════════════
   El reel se arma alrededor de una HISTORIA, no de un gancho suelto:
   1) la IA ve cada clip y foto (cuadros numerados) · 2) escribe el guion por ESCENAS y elige qué cuadros van con cada frase
   3) los cortes siguen a la voz: lo que se oye es lo que se ve. Con 4–5 clips y fotos salen 40–60 s sin rellenar:
   cada clip da varias tomas (abierta y acercamiento), las fotos se mueven y se ven también de cerca. */
var STORY_TOOLS = ['ubicacion', 'emojis', 'rodear', 'zoomdetalle', 'rayos', 'particulas', 'contador', 'pregunta', 'titulo', 'velocidad'];
var STORY_PICK = ['ubicacion', 'emojis', 'rodear', 'zoomdetalle', 'contador', 'pregunta', 'titulo']; // las que elige la IA (partículas y rayos distraen del tatuaje: solo si las pides)
var MONTAJES = ['duo', 'lupa', 'marco', 'pasos', 'triptico', 'ventana', 'comparar', 'mosaico']; // composiciones del Editor Pro
var CLICHE = /te atrev|nadie (vio|esperaba|te cuenta)|mira c[oó]mo qued|as[ií] qued[oó]|espera (al|hasta el) final|no vas a creer|listo para/i;
var RELLENO = /esencia|cada detalle cuenta|cobra(r)? vida|habla por s[ií] sol|transforma(ci[oó]n|r tu)|obra de arte|una sola obra|arte en (la|tu) piel|de otro nivel|incre[ií]ble|espectacular|(con|pura) pasi[oó]n|cada trazo|[uú]nic[oa] e irrepetible|pieza [uú]nica|resultado [uú]nico|poderos[oa]|simbolis?mo|simboliza|marca(n|ban) su historia|renac/i;
var CELLS = []; // cuadros numerados del material: {n, ci, t, cv}
function visCells(clips) {
  var cells = [], n = 0;
  clips.forEach(function (c, ci) { (c.vframes || []).slice(0, VIS_FRAMES).forEach(function (f) { n++; cells.push({ n: n, ci: ci, t: f.t, cv: f.cv }); }); });
  return (CELLS = cells);
}
// ¿cuántos segundos aguanta este material sin aburrir? (cada clip da varias tomas; cada foto, 2)
function storySeconds(want) {
  var av = S.clips.reduce(function (a, c) { return a + (c.kind === 'image' ? 8 : clamp((c.dur || 4) * 1.8, 7, 26)); }, 0) + 4;
  return Math.round(clamp(Math.min(want || 50, av), 20, 90));
}
function storyJSON(p, o) {
  if (typeof window.__AIJSON === 'function') return window.__AIJSON(p, o || {}).then(function (r) { if (!r || r.err) throw new Error((r && r.err) || 'La IA no respondió'); return r.data; });
  var I = ai(); if (!I) return Promise.reject(new Error('Sin IA de textos'));
  return I.json(p, { maxTokens: 3000, temperature: (o && o.temperature) || .8, verify: false });
}
var words_ = function (t) { return String(t || '').trim().split(/\s+/).filter(Boolean).length; };
// guion por escenas → plan que entiende el editor
function cleanStory(j) {
  var V2 = S.vision, by = {}; if (V2) V2.cells.forEach(function (x) { by[x.n] = x; });
  var ok = {}; CELLS.forEach(function (x) { ok[x.n] = x; });
  var noApodo = function (t) { return String(t || '').replace(/\bpayi\b/gi, 'Víctor').replace(/\$\s?\d[\d,.]*/g, '').replace(/\s+/g, ' ').trim(); };
  var sc = (Array.isArray(j.escenas) ? j.escenas : []).map(function (x) {
    var voz = noApodo(x.voz).replace(/\*/g, ''); if (voz && !/[.!?…]$/.test(voz)) voz += '.';
    return { voz: voz, cells: (Array.isArray(x.cuadros) ? x.cuadros : [x.cuadros]).map(Number).filter(function (n, i, a) { return ok[n] && a.indexOf(n) === i; }).slice(0, 5), texto: noApodo(x.texto).slice(0, 42), ritmo: /lent/i.test(x.ritmo) ? 'lento' : /r[aá]pid/i.test(x.ritmo) ? 'rapido' : 'normal', efecto: String(x.efecto || '').toLowerCase(), montaje: MONTAJES.indexOf(x.montaje) >= 0 ? x.montaje : '', fin: x.resultado === true || x.parte === 'resultado' };
  }).filter(function (x) { return x.voz; }).slice(0, 14);
  if (sc.length < 3) throw new Error('El guion salió incompleto');
  // escenas sin cuadros: siguen el orden del material
  sc.forEach(function (s, i) { if (!s.cells.length) { var c = CELLS[Math.min(CELLS.length - 1, Math.round(i / Math.max(1, sc.length - 1) * (CELLS.length - 1)))]; if (c) s.cells = [c.n]; } });
  // ningún video o foto se queda fuera: entra en la escena donde le toca por orden
  var used = {}; sc.forEach(function (s) { s.cells.forEach(function (n) { used[ok[n].ci] = 1; }); });
  S.clips.forEach(function (c, ci) {
    if (used[ci] || c.visBad) return;
    var mine = CELLS.filter(function (x) { return x.ci === ci; }); if (!mine.length) return;
    var best = mine.reduce(function (a, x) { var p = by[x.n] || { q: 5, wow: 5 }, q = by[a.n] || { q: 5, wow: 5 }; return p.q + p.wow > q.q + q.wow ? x : a; }, mine[0]);
    var res = by[best.n] && by[best.n].tag === 'resultado', at = sc.length - 1, bd = 1e9;
    if (!res) sc.forEach(function (s, i) { if (i === 0) return; var m = s.cells.reduce(function (a, n) { return a + ok[n].ci; }, 0) / Math.max(1, s.cells.length), d = Math.abs(m - ci) + s.cells.length * .3; if (d < bd) { bd = d; at = i; } });
    sc[at].cells.push(best.n); sc[at].cells.sort(function (a, b) { return a - b; }); used[ci] = 1;
  });
  // el resultado: las últimas escenas seguidas que lo muestran (mínimo la última)
  var last = sc.length - 1; sc.forEach(function (s, i) { if (i < last) s.fin = s.fin || (s.cells.length && s.cells.every(function (n) { return by[n] && by[n].tag === 'resultado'; })); });
  sc[last].fin = true; for (var k = last - 1; k >= 0; k--) if (!sc[k].fin || k < sc.length * .5) { while (k >= 0) sc[k--].fin = false; break; }
  return sc;
}
/* La ESTRUCTURA la pone el editor (qué parte de la historia va, con qué tomas y cuánto dura); la IA solo escribe qué se dice en cada parte.
   Así el resultado nunca se enseña a media historia, no se repiten tomas y cada frase tiene un propósito. */
var STAGE_OF = { antes: 'antes', diseno: 'plan', plantilla: 'sten', preparacion: 'proc', linea: 'proc', sombra: 'proc', color: 'proc', detalle: 'proc', limpieza: 'proc', resultado: 'fin', reaccion: 'fin' };
function storyBeats(secs) {
  var by = {}, V2 = S.vision; if (V2) V2.cells.forEach(function (x) { by[x.n] = x; });
  var nC = S.clips.length, st = { antes: [], plan: [], sten: [], proc: [], fin: [], otro: [] };
  CELLS.forEach(function (x) {
    var v = by[x.n], tag = v && v.tag; if (tag === 'borroso' || tag === 'nada' || (v && v.q <= 3)) return;
    if ((tag === 'estudio' || tag === 'cliente' || tag === 'limpieza') && v.wow < 5 && CELLS.length > 12) return;
    // sin visión: el primer archivo es el inicio, el último el resultado
    var s = STAGE_OF[tag] || (tag ? 'otro' : nC > 1 && x.ci === nC - 1 ? 'fin' : x.ci === 0 && nC > 2 ? 'antes' : 'proc'); st[s].push(x);
  });
  if (!st.fin.length) { var lc = CELLS.filter(function (x) { return x.ci === nC - 1; }); st.fin = lc.slice(-4); Object.keys(st).forEach(function (k) { if (k !== 'fin') st[k] = st[k].filter(function (x) { return st.fin.indexOf(x) < 0; }); }); }
  // cuánto tiempo aguanta cada etapa sin repetirse
  var cap = {}; Object.keys(st).forEach(function (k) { var per = {}; cap[k] = st[k].reduce(function (a, x) { var c = S.clips[x.ci]; if (c.kind === 'image') return a + 11; var n = CELLS.filter(function (y) { return y.ci === x.ci; }).length; return a + (c.dur || 4) / n * 1.3; }, 0); });
  var told = !!S.about, procs = Math.min(3, Math.round(cap.proc / 6));
  var B = [
    { id: 'gancho', w: 1, p: 10, de: ['antes', 'plan', 'sten', 'proc', 'otro'], para: 'GANCHO. Una frase corta y rara que plantea el conflicto de la historia y deja una duda. No saludes, no preguntes «¿te atreves?».' },
    { id: 'antes', w: 1.1, p: 9, de: ['antes', 'otro', 'plan', 'sten', 'proc'], para: told ? 'ANTES. Quién es (sin nombre) y qué tenía o qué venía haciendo. Solo lo que él contó.' : 'EL ENCARGO. Qué se va a hacer y en qué parte del cuerpo, según lo que se ve.' },
    { id: 'giro', w: 1, p: told ? 8 : 6, de: ['antes', 'plan', 'otro', 'sten', 'proc'], para: told ? 'GIRO. Qué decidió y por qué es un paso grande comparado con lo de antes. Empieza con «hasta que», «pero» o «ahora».' : 'POR QUÉ NO ES FÁCIL. Qué tiene de complicado esta zona o este diseño.' },
    { id: 'idea', w: 1, p: 7, de: ['plan', 'sten', 'proc'], para: 'LA IDEA. Por qué ESTE diseño resuelve el problema (forma, tamaño, zonas oscuras). Nada de simbolismos inventados.' },
    { id: 'reto', w: 1.15, p: 8, de: ['sten', 'antes', 'proc', 'plan'], para: 'EL RETO. Explica con palabras de plática UN dato del oficio que la gente no sabe y que hace difícil este trabajo.' },
    { id: 'stencil', w: 1.1, p: st.sten.length ? 8 : 0, de: ['sten'], para: 'LO QUE SE ESTÁ VIENDO: el stencil. Di qué se decide aquí y qué pasaría si queda mal puesto.' },
    { id: 'revision', w: .9, p: cap.sten > 14 ? 5 : 0, de: ['sten'], para: 'ANTES DE LA AGUJA. Qué revisas en ese momento y por qué ya no hay vuelta atrás.' },
    { id: 'proceso1', w: 1, p: procs > 0 ? 7 : 0, de: ['proc'], para: 'EL TRABAJO. Qué se hace en estas tomas y por qué va primero.' },
    { id: 'proceso2', w: 1, p: procs > 1 ? 6 : 0, de: ['proc'], para: 'EL TRABAJO, sigue. Qué cambia en esta etapa y qué es lo más tardado o delicado.' },
    { id: 'proceso3', w: .9, p: procs > 2 ? 4 : 0, de: ['proc'], para: 'EL DETALLE. Una cosa pequeña que hace la diferencia.' },
    { id: 'revela', w: .8, p: 10, de: ['fin'], fin: 1, para: 'EL RESULTADO. Frase corta: qué pasó con lo que había antes. Responde la duda del gancho.' },
    { id: 'fijate', w: 1, p: 6, de: ['fin'], fin: 1, para: 'FÍJATE EN ESTO. Señala UNA parte concreta del tatuaje terminado que se ve en la toma y qué resuelve.' },
    { id: 'sentido', w: 1, p: 7, de: ['fin'], fin: 1, para: told ? 'QUÉ SIGNIFICÓ. Cierra la historia de la persona con una idea sencilla que conecte con el principio. Sin poesía.' : 'LA LECCIÓN. Qué se aprende de este trabajo, en una frase sencilla.' },
    { id: 'cierre', w: 1, p: 10, de: ['fin'], fin: 1, para: 'CIERRE. Una pregunta fácil de contestar sobre ESTA historia y luego invita a mandar mensaje para agendar.' }
  ].filter(function (b) { return b.p > 0; });
  var W = secs * 2.4, N = clamp(Math.round(W / 13), 6, B.length);
  while (B.length > N) { var mi = 0; B.forEach(function (b, i) { if (b.p < B[mi].p) mi = i; }); B.splice(mi, 1); }
  var tw = B.reduce(function (a, b) { return a + b.w; }, 0);
  B.forEach(function (b) { b.max = Math.round(W * b.w / tw * 1.2); b.min = Math.max(5, Math.round(W * b.w / tw * .8)); var sec = W * b.w / tw / 2.4; b.st = b.de.filter(function (k) { return st[k].length && cap[k] >= sec * .7; })[0] || b.de.filter(function (k) { return st[k].length; })[0] || Object.keys(st).filter(function (k) { return st[k].length && k !== 'fin'; })[0] || 'fin'; cap[b.st] -= sec; });
  // las tomas de cada etapa se reparten en orden de tiempo entre las partes que la usan
  Object.keys(st).forEach(function (k) {
    var bs = B.filter(function (b) { return b.st === k; }), cs = st[k]; if (!bs.length) return;
    bs.forEach(function (b, i) { var a = Math.floor(i * cs.length / bs.length), z = Math.max(a + 1, Math.floor((i + 1) * cs.length / bs.length)), part = cs.slice(a, z); if (part.length > 4) part = [0, 1, 2, 3].map(function (q) { return part[Math.round(q * (part.length - 1) / 3)]; }); b.cells = part.map(function (x) { return x.n; }); });
  });
  B.forEach(function (b) { b.ve = b.cells.map(function (n) { return by[n] && by[n].que || ''; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join('; ') || ({ antes: 'cómo estaba antes', plan: 'el diseño', sten: 'el stencil sobre la piel', proc: 'el trabajo con la máquina', fin: 'el tatuaje terminado', otro: 'el estudio' })[b.st]; });
  return B;
}
// datos del oficio (ciertos en general) para que la voz EXPLIQUE algo y no adorne
function craftFacts() {
  var t = (S.desc + ' ' + S.about + ' ' + (S.vision ? S.vision.cells.map(function (x) { return x.que; }).join(' ') : '')).toLowerCase(), f = [];
  if (/cover|tapa|cubr|viej/.test(t)) f.push('la tinta vieja no se borra: se tapa con tonos más oscuros o más cargados', 'un color claro no tapa uno oscuro, por eso las sombras y los colores fuertes se ponen justo encima de lo viejo', 'el diseño nuevo casi siempre tiene que ser bastante más grande que lo que tapa', 'primero se ve dónde está cada tatuaje viejo y luego se acomoda el dibujo');
  f.push('el stencil es la guía: si queda chueco, todo el tatuaje queda chueco', 'el dibujo se acomoda siguiendo la forma del brazo o del músculo, no como se ve en el papel', 'si el stencil no convence, se limpia y se vuelve a poner; después de la aguja ya no se puede', 'primero va la línea y luego sombra y color');
  return f;
}
async function storyPlan(tpl, secs, hook, ctx, step) {
  var fb = localPlan(tpl, true, hook), recent = history().slice(0, 8).map(function (x) { return x.hook; }).filter(Boolean), ht = nextHookType(), B = storyBeats(secs);
  var W = B.reduce(function (a, b) { return a + (b.min + b.max) / 2; }, 0);
  var base = (S.desc ? 'PROYECTO: ' + S.desc + '\n' : '') + (S.about ? 'LO QUE CUENTA EL TATUADOR (es la verdad de la historia; no agregues otros datos de la persona): ' + S.about + '\n' : 'El tatuador no contó nada de la persona: no inventes nada de ella; la historia es el reto del trabajo.\n')
    + (S.vision && S.vision.desc ? 'QUÉ TATUAJE ES (lo vio la IA): ' + S.vision.desc + '\n' : '') + 'DATOS DEL OFICIO que puedes explicar (usa 2 o 3, con tus palabras): ' + craftFacts().join(' · ') + '\n' + (ctx ? ctx + '\n' : '');
  var how = 'CÓMO HABLA: es el tatuador platicándole a un amigo. Español de México, primera persona («le dije», «aquí ya», «fíjate»), frases que se dicen de corrido. Cada parte se conecta con la anterior: por eso, pero, entonces, el problema es que. Si lees solo la voz, se entiende la historia completa.\n'
    + 'PROHIBIDO: frases de anuncio o de póster (transformación, simbolismo, esencia, obra, poderoso, pieza única, cada trazo, vida, color y detalle, marcaban su historia, ¿listo para…?), repetir la misma idea en dos partes, describir lo obvio, inventar o EXAGERAR horas, sesiones, sentimientos («le daba asco», «lloró») o diálogos, precios, fechas y nombres.\n'
    + 'EJEMPLO DEL NIVEL (otro tatuaje; no copies sus datos): «Este dragón estaba hecho para otra persona.» / «Un cliente me trajo la foto y lo quería igualito, pero en el brazo.» / «El problema es que ese dragón vivía en una espalda, y un brazo es largo y angosto.» / «Si lo copias tal cual, la cara queda escondida por dentro y nadie la ve.» / «Entonces lo volví a dibujar enredado, para que la cabeza cayera justo al frente.» / «Aquí en el stencil se decide todo: si esto queda chueco, el dragón queda chueco para siempre.» / «Ya terminado, no se parece al de la foto. Se parece al que él necesitaba.» / «¿Tú copiarías un tatuaje o lo adaptarías? Cuéntame, y si traes una idea, mándame mensaje.»\n';
  var list = function (bs) { return bs.map(function (b) { return b.id + ' (' + b.min + ' a ' + b.max + ' palabras) — ' + b.para + ' SE VE: ' + b.ve + '.'; }).join('\n'); };
  var p = 'Escribe la voz en off de UN Reel que cuenta una historia de tatuaje de principio a fin. El video ya está ordenado en ' + B.length + ' partes; tú escribes qué se dice en cada una.\n' + base + how
    + 'PARTES (respeta el orden, el propósito y las palabras de cada una; cuéntalas):\n' + list(B) + '\n'
    + '"texto" de cada parte: 2 a 4 palabras en pantalla que agreguen algo (no repitan la voz), o "".\n'
    + '"montaje" de cada parte (cómo se ve): "" es lo normal, una toma a pantalla completa. Úsalo en 2 o 3 partes como mucho y solo si ayuda a entender: "duo" (dos tomas a la vez, para comparar o mostrar cerca y lejos), "lupa" (agranda un detalle del que hablas), "marco" (una foto enmarcada, para algo del pasado o el diseño), "pasos" (resumen rápido de todo el proceso, justo antes del resultado).\n'
    + 'TÍTULO en pantalla ("gancho"): máximo 7 palabras, sin punto final, frase completa que se entienda sola, con el conflicto de ESTA historia (que se note la tensión: lo que había contra lo que quería) y la palabra clave entre *asteriscos*. No es el nombre del trabajo.' + (hook ? ' USA ESTE TAL CUAL: «' + hook + '».' : ' Sin «¿te atreves…?», «mira cómo quedó», «nadie…», «espera al final».') + (recent.length ? ' No repitas: ' + recent.join(' | ') : '') + '\n'
    + 'CAPTION: la historia en 3 o 4 frases como se cuenta en persona + «Escríbeme [PALABRA CLAVE] por DM» + «📍 Tatuador en ' + (CFG.ciudad || '') + '». 12 a 16 hashtags.\nOrtografía perfecta.\n'
    + 'Responde SOLO JSON: {"idea": "la historia en 1 frase: quién, qué problema, cómo se resolvió", "gancho": "…", "ganchos": ["3 opciones más"], "voces": [{"id": "gancho", "voz": "la frase completa que se dice", "texto": "", "montaje": ""}, …una por cada parte], "cierre": "llamado final, máx 5 palabras", "caption": "…", "hashtags": ["#…"], "dia": "", "hora": "", "audio": "audio en tendencia que le queda", "estilo": "uno de: ' + STYLE_KEYS.join(', ') + '", "herramientas": ["1 o 2 de: ' + STORY_PICK.join(', ') + '"], "titulo": "nombre del diseño, máx 4 palabras", "horas": 0, "pregunta": ""}';
  var note = '', voz = {}, txt = {}, mon = {};
  var isId = function (x) { x = String(x || '').trim().toLowerCase().replace(/[.:]$/, ''); return B.some(function (b) { return b.id === x; }) ? x : ''; };
  var take = function (j) {
    var L = Array.isArray(j.voces) ? j.voces : j.voces && typeof j.voces === 'object' ? Object.keys(j.voces).map(function (k) { var v = j.voces[k]; return typeof v === 'string' ? { id: k, voz: v } : Object.assign({ id: k }, v); }) : [];
    L.forEach(function (x) {
      if (!x) return; var id = isId(x.id) || isId(x.parte) || isId(x.voz), v = String(x.voz || '').trim(), t = String(x.texto || '').trim();
      if (isId(v) || (words_(v) < 4 && words_(t) > 5)) { v = t; t = ''; } // a veces la IA pone la frase en el campo equivocado
      if (!id || words_(v) < 3) return; voz[id] = v; txt[id] = words_(t) <= 5 ? t : ''; if (x.montaje != null) mon[id] = MONTAJES.indexOf(String(x.montaje).toLowerCase()) >= 0 ? String(x.montaje).toLowerCase() : '';
    });
  };
  var guion = function () { return B.map(function (b) { return b.id + ': ' + (voz[b.id] || '(falta)'); }).join('\n'); };
  try {
    var j = await withTimeout(storyJSON(p, { temperature: .7 }), 260000, 'La IA tardó demasiado'); take(j);
    if (Object.keys(voz).length < B.length * .6) throw new Error('El guion salió incompleto');
    // editor exigente: marca parte por parte lo que falla y lo reescribe
    step && step('Revisando que la historia tenga sentido…');
    try {
      var r = await withTimeout(storyJSON('Eres el editor más exigente de historias habladas. Te paso el guion de un Reel de tatuaje. Reescribe SOLO las partes que fallan.\n' + base + how + 'PROPÓSITO DE CADA PARTE:\n' + list(B) + '\nGUION ACTUAL (título: «' + (hook || j.gancho) + '»):\n' + guion() + '\nPREGÚNTATE en cada parte: ¿cumple su propósito? ¿se conecta con la anterior? ¿la diría una persona platicando? ¿es concreta de ESTE tatuaje o serviría para cualquiera? ¿repite algo ya dicho? ¿tiene las palabras pedidas?\nResponde SOLO JSON: {"nota": 1-10, "problema": "lo peor del guion en 1 frase", "gancho": "título mejorado o el mismo", "voces": [{"id": "nombre de la parte", "voz": "la frase completa que se dice", "texto": "2 a 4 palabras o vacío"}]}', { temperature: .5 }), 260000, 'La revisión tardó');
      take(r); if (!hook && r.gancho && words_(r.gancho) <= 8 && !CLICHE.test(r.gancho)) j.gancho = r.gancho; note = (+r.nota || '?') + '/10 · ' + String(r.problema || '').slice(0, 160);
    } catch (e) { note = 'sin revisión: ' + e.message; }
    // lo que se puede medir se exige: partes que faltan, cortas, gastadas o repetidas se regresan (hasta 2 veces)
    for (var fx = 0; fx < 2; fx++) {
      var seen = {}, bad = [];
      B.forEach(function (b) {
        var v = voz[b.id] || '', n = words_(v), m = v.match(RELLENO) || v.match(CLICHE), key = v.toLowerCase().replace(/[^a-záéíóúñ ]/g, '').split(' ').filter(function (x) { return x.length > 5; }), rep = key.filter(function (x) { return seen[x] > 1; });
        key.forEach(function (x) { seen[x] = (seen[x] || 0) + 1; });
        if (!v) bad.push([b, 'falta escribirla']); else if (n < b.min * .8) bad.push([b, 'tiene ' + n + ' palabras y necesita de ' + b.min + ' a ' + b.max + ': explica más']); else if (n > b.max * 1.5) bad.push([b, 'está muy larga: máximo ' + b.max + ' palabras']); else if (m) bad.push([b, 'usa «' + m[0] + '», que es frase de anuncio']); else if (rep.length > 1) bad.push([b, 'repite lo ya dicho (' + rep.slice(0, 3).join(', ') + ')']);
      });
      var hk = !hook && (CLICHE.test(j.gancho) || words_(j.gancho) < 3 || words_(j.gancho) > 9);
      if (!bad.length && !hk) break;
      step && step('Puliendo la historia…');
      try { var q = await withTimeout(storyJSON('Corrige este guion hablado de un Reel de tatuaje.\n' + base + how + 'GUION COMPLETO:\n' + guion() + '\nREESCRIBE SOLO ESTAS PARTES (que sigan conectando con las demás):\n' + bad.map(function (x) { return '- ' + x[0].id + ' (' + x[0].min + ' a ' + x[0].max + ' palabras): ' + x[1] + '. Propósito: ' + x[0].para + ' SE VE: ' + x[0].ve; }).join('\n') + (hk ? '\n- TÍTULO: «' + j.gancho + '» está gastado; escribe otro de máximo 7 palabras con el conflicto de esta historia.' : '') + '\nResponde SOLO JSON: {"gancho": "…", "voces": [{"id": "nombre de la parte", "voz": "la frase completa que se dice", "texto": "2 a 4 palabras o vacío"}]}', { temperature: .6 }), 260000, 'La corrección tardó'); take(q); if (!hook && q.gancho && !CLICHE.test(q.gancho) && words_(q.gancho) <= 8) j.gancho = q.gancho; } catch (e) { break; }
    }
    if (!hook && CLICHE.test(j.gancho)) j.gancho = [].concat(j.ganchos || []).map(String).filter(function (x) { return x && !CLICHE.test(x); })[0] || (S.desc ? S.desc.split(/\s+/).slice(0, 7).join(' ') : fb.hook);
    var sc = cleanStory({ escenas: B.filter(function (b) { return voz[b.id]; }).map(function (b) { return { voz: voz[b.id], cuadros: b.cells, texto: b.id === 'gancho' ? '' : txt[b.id], montaje: b.id === 'gancho' || b.id === 'revela' ? '' : mon[b.id], ritmo: /^proceso/.test(b.id) ? 'rapido' : /revela|fijate|sentido/.test(b.id) ? 'lento' : 'normal', efecto: b.id === 'revela' ? 'destello' : b.id === 'fijate' ? 'acercar' : b.id === 'reto' || b.id === 'giro' ? 'golpe' : '', resultado: !!b.fin }; }) });
    var tags = (Array.isArray(j.hashtags) ? j.hashtags : String(j.hashtags || '').split(/[\s,]+/)).map(function (x) { x = String(x).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return x ? (x[0] === '#' ? x : '#' + x) : ''; }).filter(Boolean).slice(0, 18);
    var clean = function (t) { return String(t || '').replace(/\bpayi\b/gi, 'Víctor').replace(/\$\s?\d[\d,.]*/g, '').trim(); };
    return { story: true, secs: secs, idea: clean(j.idea).slice(0, 220), review: note, scenes: sc, hook: hook || clean(j.gancho).replace(/\.$/, '') || fb.hook, lines: sc.map(function (s) { return s.texto; }).filter(Boolean), narration: sc.map(function (s) { return s.voz; }).join(' '), question: clean(j.pregunta) || fb.question, caption: clean(j.caption) || fb.caption, hashtags: tags.length ? tags : fb.hashtags,
      day: String(j.dia || '') || fb.day, time: String(j.hora || '') || fb.time, audioTip: String(j.audio || '') || fb.audioTip, endText: clean(j.cierre) || fb.endText, style: STYLES[String(j.estilo || '').toLowerCase()] ? String(j.estilo).toLowerCase() : '', tools: cleanTools(j.herramientas).filter(function (k) { return STORY_PICK.indexOf(k) >= 0; }).slice(0, 2), hookType: ht, hours: 0, title: clean(j.titulo), ai: true };
  } catch (e) { var L = localStory(fb, hook); L.aiError = e.message; return L; }
}
// sin IA de textos no se detiene: historia sencilla con lo que él contó y con lo que se ve en cada clip
function localStory(fb, hook) {
  var SAY = { antes: 'Así llegó la piel antes de empezar.', diseno: 'Todo empezó con el diseño, pensado para esta zona.', plantilla: 'Primero va el stencil. Aquí se decide todo el acomodo.', preparacion: 'Antes de la aguja, todo listo y limpio.', linea: 'La línea manda: si aquí te equivocas, se nota siempre.', sombra: 'Con la sombra el dibujo agarra volumen.', color: 'Luego entra el color, capa por capa.', detalle: 'Los detalles chiquitos son los que más tardan.', resultado: 'Y ya terminado se entiende todo el plan.', reaccion: 'Esta reacción es la mejor parte del trabajo.' };
  var seen = {}, mid = [];
  S.clips.forEach(function (c, ci) { var t = c.visTag || (c.kind === 'image' ? 'detalle' : ''), cs = CELLS.filter(function (x) { return x.ci === ci; }).map(function (x) { return x.n; }).slice(0, 3); if (seen[t] && mid.length) mid[mid.length - 1].cuadros = mid[mid.length - 1].cuadros.concat(cs); else mid.push({ voz: SAY[t] || 'Paso a paso, sin prisa, para que quede bien.', cuadros: cs, resultado: t === 'resultado' }); seen[t] = 1; });
  var about = String(S.about || '').match(/[^.!?…]+[.!?…]*/g) || [];
  var esc = [{ voz: (hook || fb.hook).replace(/\*/g, ''), cuadros: [] }].concat(about.slice(0, 5).map(function (x) { return { voz: x.trim(), cuadros: [] }; }), mid, [{ voz: '¿Tú qué te taparías o qué te harías? Déjamelo en comentarios, y si quieres el tuyo, mándame mensaje.', cuadros: [], resultado: true }]);
  while (esc.length < 3) esc.splice(1, 0, { voz: 'Cada línea va pensada para esta parte del cuerpo.', cuadros: [] });
  var sc = cleanStory({ escenas: esc });
  return Object.assign(fb, { story: true, idea: '', review: '', scenes: sc, hook: hook || fb.hook, narration: sc.map(function (s) { return s.voz; }).join(' '), tools: ['zoomdetalle'] });
}
// en qué segundo empieza cada escena, según las palabras reales de la voz
function sceneBounds(sc, words, v0, T) {
  var len = function (t) { return String(t).normalize('NFD').replace(/[^a-z0-9]/gi, '').length; }, tot = 0, acc = 0, b = [0];
  sc.forEach(function (s) { tot += len(s.voz) || 1; });
  var ws = words || [], wt = ws.reduce(function (a, w) { return a + len(w.w); }, 0);
  for (var i = 0; i < sc.length - 1; i++) {
    acc += len(sc[i].voz) || 1; var f = acc / tot, t;
    if (wt) { var c = 0, k = 0, bd = 1e9, bk = 0; for (; k < ws.length - 1; k++) { c += len(ws[k].w); var d = Math.abs(c / wt - f) - (/[.!?…]$/.test(ws[k].w) ? .012 : 0); if (d < bd) { bd = d; bk = k; } } t = v0 + (ws[bk].end * .4 + ws[Math.min(ws.length - 1, bk + 1)].start * .6); }
    else t = v0 + (T - v0 - 3) * f;
    b.push(Math.min(T - 1.2 * (sc.length - 1 - i), Math.max(b[i] + 1.1, t)));
  }
  b.push(T); return b;
}
function storyShots(o, clips, st, used, r, spdF) {
  var sc = o.plan.scenes, b = sceneBounds(sc, o.words, o.voiceStart || 0, o.T), out = [], seenImg = {}, by = {}; CELLS.forEach(function (x) { by[x.n] = x; });
  sc.forEach(function (s, si) {
    var D = b[si + 1] - b[si], src = [], from = out.length;
    // un segundo del resultado y «rebobina»: detiene el scroll y la historia explica cómo se llegó ahí
    if (si === 0 && (o.look || {}).hookMode === 'teaser' && D > 2.6) { var fz = sc[sc.length - 1].cells.map(function (n) { return by[n]; }).filter(Boolean).pop(), fc = fz && S.clips[fz.ci]; if (fc && s.cells.every(function (n) { return by[n].ci !== fz.ci; })) {
      var td = 1.05, tw = fc.kind === 'video' ? candidates(fc, td, 'reveal', st, [])[0] : null; out.push(tw ? { kind: 'video', clip: fc, srcStart: tw.start, speed: 1, cx: tw.cx, cy: tw.cy, outDur: td, zoomA: 1.14, zoomB: 1.03, teaser: true } : { kind: 'image', clip: fc, outDur: td, cx: .5, cy: .5, zoomA: 1.18, zoomB: 1.05, teaser: true }); D -= td; } }
    s.cells.forEach(function (n) { var x = by[n], c = x && S.clips[x.ci]; if (!c || clips.indexOf(c) < 0) return; var l = src[src.length - 1]; if (l && l.c === c && c.kind === 'video') { l.a = Math.min(l.a, x.t); l.b = Math.max(l.b, x.t); } else src.push({ c: c, a: x.t, b: x.t }); });
    if (!src.length) src = [{ c: clips[Math.min(clips.length - 1, Math.floor(si / sc.length * clips.length))], a: 0, b: 1e3 }];
    var minD = s.ritmo === 'rapido' ? 1.1 : 1.5, mx = Math.max(1, Math.floor(D / minD)); while (src.length > mx) src.splice(Math.floor(src.length / 2), 1);
    var wt = src.map(function (x) { return x.c.kind === 'image' ? 1 : clamp(Math.sqrt(Math.max(1, x.c.dur || 1)) / 2.2, .8, 1.7); }), W0 = wt.reduce(function (p, q) { return p + q; }, 0);
    src.forEach(function (x, xi) {
      var d = D * wt[xi] / W0, c = x.c, k, shots = [];
      if (c.kind === 'image') {
        // la foto completa y luego un acercamiento (si ya salió, entra directo de cerca)
        var fy = .42 + r() * .12, fin_ = si === sc.length - 1 && xi === src.length - 1, two = d > 3 && !seenImg[c.id] && !fin_;
        // el reel siempre cierra con el tatuaje completo
        if (fin_) shots.push({ kind: 'image', clip: c, outDur: d, cx: .5, cy: .5, zoomA: 1.16, zoomB: 1.0 }); else {
        if (two) shots.push({ kind: 'image', clip: c, outDur: d * .52, cx: .5, cy: .5, zoomA: 1.0, zoomB: 1.09 });
        shots.push({ kind: 'image', clip: c, outDur: two ? d * .48 : d, cx: .5, cy: two || seenImg[c.id] ? fy : .5, zoomA: two || seenImg[c.id] ? 1.42 : 1.02, zoomB: two || seenImg[c.id] ? 1.56 : 1.12, jump: two }); }
        seenImg[c.id] = 1;
      } else {
        var sp = (s.ritmo === 'rapido' ? 1.7 : s.ritmo === 'lento' ? .85 : 1.05) * clamp(spdF, .8, 1.3), slow = c.fps >= 48 ? .5 : .72, avail = Math.max(.6, (c.dur || 1) - .35);
        if (d * sp > avail) sp = Math.max(slow, avail / d);
        var dv = Math.min(d, avail / sp), ns = dv > 3.6 ? Math.min(4, Math.round(dv / (s.ritmo === 'lento' ? 3.4 : 2.6))) : 1, len = dv / ns, win = len * sp;
        var A = clamp(x.a - 1.2, .1, Math.max(.1, c.dur - .2)), B = clamp(x.b + 1.2, A, c.dur - .1), need = dv * sp + .3;
        if (B - A < need) { var g = (need - (B - A)) / 2; A = Math.max(.1, A - g); B = Math.min(c.dur - .1, A + need); A = Math.max(.1, Math.min(A, B - need)); }
        for (k = 0; k < ns; k++) {
          var ra = A + (B - A) * k / ns, rb = A + (B - A) * (k + 1) / ns, all = candidates(c, win, si === 0 ? 'hook' : s.fin ? 'reveal' : 'action', st, used);
          var cd = all.filter(function (z) { return z.start >= ra - .1 && z.start + win <= rb + .25; })[0] || { start: clamp(ra, 0, Math.max(0, c.dur - win - .1)), cx: .5, cy: .5 };
          // si ese tramo ya se usó en otra escena, toma otro momento del mismo clip que no se haya visto
          if (used.some(function (u) { return u.clip === c && cd.start < u.b - win * .5 && cd.start + win > u.a + win * .5; })) { var fr = all.filter(function (z) { return !used.some(function (u) { return u.clip === c && z.start < u.b - win * .3 && z.start + win > u.a + win * .3; }); })[0]; if (fr) cd = fr; }
          var again = used.filter(function (u) { return u.clip === c; }).length; useShot(used, c, cd.start, win);
          var tight = k % 2 === 1 || (k === 0 && again % 2 === 1), z0 = tight ? 1.24 : 1.02;
          shots.push({ kind: 'video', clip: c, srcStart: Math.max(0, cd.start), speed: sp, cx: cd.cx, cy: cd.cy, outDur: len, jump: k > 0, jq: k, zoomA: z0, zoomB: z0 + .07, wantRamp: s.ritmo === 'rapido' && len > 1.5 && c.dur > win * 1.5 ? 'hero' : null });
        }
        // dentro de un clip siempre se avanza en el tiempo; si dos tomas se enciman, la segunda se recorre
        var ord = shots.map(function (q) { return q.srcStart; }).sort(function (p, q) { return p - q; });
        shots.forEach(function (q, qi) { q.srcStart = ord[qi]; });
        for (k = 1; k < shots.length; k++) if (shots[k].srcStart < shots[k - 1].srcStart + win) shots[k].srcStart = Math.min(shots[k - 1].srcStart + win, Math.max(0, c.dur - win - .05));
        for (k = shots.length - 2; k >= 0; k--) if (shots[k].srcStart + win > shots[k + 1].srcStart) shots[k].srcStart = Math.max(0, shots[k + 1].srcStart - win);
        if (d - dv > .5 && c.still) shots.push({ kind: 'image', clip: { id: c.id + '_st' + si, el: c.still, w: c.still.width, h: c.still.height, name: c.name }, outDur: d - dv, cx: .5, cy: .45, zoomA: 1.12, zoomB: 1.3, still: true, jump: true });
        else if (d > dv && shots.length) shots[shots.length - 1].outDur += 0, shots.forEach(function (q) { var f = d / dv; q.outDur *= f; q.speed /= f; });
      }
      shots.forEach(function (q) { out.push(q); });
    });
    for (var q = from; q < out.length; q++) {
      var h = out[q]; h.role = s.fin ? 'reveal' : si === 0 ? 'hook' : 'process'; h.scene = si;
      if (s.efecto === 'alejar' && h.zoomB > h.zoomA) { var z = h.zoomA; h.zoomA = h.zoomB; h.zoomB = z; } else if (s.efecto === 'acercar') h.zoomB += .07;
      if (q === from && s.efecto === 'destello') h.flash = true; if (q === from && s.efecto === 'golpe') h.hit = true;
    }
  });
  return { shots: out, bounds: b };
}

/* ═══════════════════════ 3 · ARMADO DEL REEL (EDL) ═══════════════════════ */
// duración de cada transición (s) y cuáles son suaves / fuertes
var TR_DUR = { dissolve: .32, zoom: .34, whip: .3, glitch: .3, flash: .3, spin: .36, ink: .62, iris: .5, leak: .6, blurdis: .5, slideL: .34, slideU: .36, shake: .3, pixel: .36, stretch: .3, punch: .22 };
var SOFT_TR = ['dissolve', 'blurdis', 'leak', 'ink'], HEAVY_TR = ['glitch', 'shake', 'pixel', 'flash', 'stretch'], TR_SAME = ['whip', 'shake', 'slideL', 'slideU', 'zoom'];
// textos finales comunes: tarjeta con tu logo, usuario, barra de progreso y logo en la esquina
// Agrega al reel las herramientas elegidas (stickers, contador, ubicación, etc.) sin que se encimen
function toolOverlays(ov, c) {
  var tl = c.V.tools || [], has = function (k) { return tl.indexOf(k) >= 0; }, T = c.T, R0 = c.R0, endT = T - c.endLen - .1, out = {}, plan = c.plan || {};
  var city = (CFG.ciudad || '').split(',')[0].trim(), proc = R0 > 3;
  if (has('colorpop') && proc) out.colorPop = true;
  if (has('particulas')) out.particles = c.V.particles || c.sty.particles || (c.sty.key === 'japones' ? 'sakura' : c.sty.key === 'oscuro' ? 'chispas' : 'oro');
  if (has('rayos') || c.sty.rays) out.rays = true;
  if (has('velocidad') || c.sty.speed) out.speedAt = [0.02].concat(R0 > 0 ? [R0] : []);
  if (has('latido') && R0 > 2.5) out.heart = [R0 - 1.15, R0 - .82];
  if (has('zoomdetalle') && T - R0 > 3.5) out.zoomDetail = { a: R0 + 1.3, b: Math.min(endT, R0 + 4.2) };
  if (has('contador') && proc) { var hrs = +plan.hours || +((String(S.desc || '') + ' ' + String(S.about || '')).match(/(\d+(?:[.,]\d)?)\s*(h\b|hr|horas?)/i) || [])[1] || 0; hrs = hrs ? clamp(+String(hrs).replace(',', '.'), .5, 40) : 0;
    // sin horas reales no hay contador: nunca se inventa cuánto duró la sesión
    if (hrs) ov.push({ type: 'counter', hours: hrs, a: Math.max(.3, c.hookEnd), b: R0, from: .3, to: Math.min(R0 + (c.voice ? .9 : 1.6), endT) }); }
  if (has('ubicacion') && city) { var la = c.hookTo + .15; if (la + 2.4 < Math.max(R0, T * .6)) ov.push({ type: 'loc', text: city, sub: 'Tatuador · ' + (CFG.estilo || 'tatuajes'), from: la, to: la + 2.9 }); }
  if (has('comentario')) { var cm = String(plan.comment || '').trim() || ('¿Cuánto tardaste en ' + (S.desc ? 'el ' + S.desc.split(/[,.]/)[0] : 'este tatuaje') + '?'); var cto = Math.max(c.hookTo, 2.8);
    ov.push({ type: 'comment', text: cm, user: '@' + (plan.commentUser || 'cliente'), from: .15, to: cto });
    ov.forEach(function (x) { if ((x.type === 'pill' || x.type === 'label') && x.from < cto + .1) { x.from = cto + .15; } }); }
  if (has('cuenta') && R0 > 3.5) ov.push({ type: 'countdown', from: R0 - 1.5, to: R0 - .02 });
  if (has('deslizador') && R0 > 0) { var bc = (c.bodyClips || [])[0], img = bc ? (bc.kind === 'image' ? bc.el : bc.still) : null; if (img && T - R0 > 2.4) { ov.unshift({ type: 'slider', img: img, from: R0, to: R0 + 2.3 }); out.noFlash = true; } }
  var revEnd = endT, busy = [];
  if (has('pregunta') && R0 > 0) { var q = String(plan.question || '').trim() || '¿Te harías uno así?'; for (var i = ov.length - 1; i >= 0; i--) if ((ov[i].type === 'pill' || ov[i].type === 'big') && ov[i].from >= R0 - .1) ov.splice(i, 1);
    var qa = R0 + (has('deslizador') ? 2.4 : .8); if (revEnd - qa > 1.6) { ov.push({ type: 'question', text: q, from: qa, to: revEnd }); busy.push([qa, revEnd]); } }
  if (has('rodear') && R0 > 0) { var ra = R0 + (has('deslizador') ? 2.4 : .7), rb = Math.min(ra + 2.6, revEnd); if (rb - ra > 1.4 && !busy.some(function (b) { return ra < b[1] && rb > b[0]; })) { ov.push({ type: 'circle', from: ra, to: rb }); busy.push([ra, rb]); } }
  if (has('titulo') && R0 > 0) { var tt = String(plan.title || S.desc || '').split(/[,.]/)[0].trim(); var ta = R0 + 1, tb = Math.min(ta + 3.2, revEnd);
    if (tt && tb - ta > 1.5 && !busy.some(function (b) { return ta < b[1] && tb > b[0]; })) ov.push({ type: 'title', text: tt, sub: (CFG.estilo || '') + (city ? ' · ' + city : ''), from: ta, to: tb, y: c.voice ? .3 : .68 }); }
  if (has('parte') && c.V.logo !== 'siempre') ov.push({ type: 'part', text: plan.part || 'PARTE 1', from: .4, to: endT });
  if (has('emojis')) ov.forEach(function (x) { if (x.type === 'subs') x.emojis = true; });
  return out;
}
// Que no se sature: nunca más de 2 textos/stickers a la vez (además de los subtítulos). Gana el más importante;
// los demás se recorren a un hueco libre o se quitan. Con voz, los stickers chicos dejan espacio a los subtítulos.
var OV_PRI = { hook: 10, split: 10, cta: 9, end: 9, big: 8, countdown: 8, question: 7, comment: 7, ablabel: 7, label: 6, title: 6, slider: 6, pill: 5, circle: 5, loc: 4, counter: 3, part: 2 };
function declutter(ov, T, voice) {
  var busy = ov.filter(function (o) { return OV_PRI[o.type] != null; }).sort(function (a, b) { return OV_PRI[b.type] - OV_PRI[a.type]; }), kept = [];
  // cada zona de la pantalla aguanta su propio límite: esquina sup. izquierda (contador, ubicación), esquina sup. derecha (parte, A/B) y el centro
  var ZONE = { counter: 'tl', loc: 'tl', part: 'tr', ablabel: 'tr' };
  function load(a, b, z) { var m = 0; for (var t = a; t < b; t += .2) { var c = 0; kept.forEach(function (k) { if ((ZONE[k.type] || 'c') === z && t >= k.from && t < k.to && k.type !== 'end' && k.type !== 'slider') c++; }); m = Math.max(m, c); } return m; }
  var limit = voice ? 1 : 2;
  busy.forEach(function (o) {
    var z = ZONE[o.type] || 'c', lim = z !== 'c' ? 1 : OV_PRI[o.type] >= 8 ? 3 : limit;
    if (o.type === 'end' || o.type === 'slider' || load(o.from, o.to, z) < lim) { kept.push(o); return; }
    // se busca un hueco libre más adelante (sin salirse de su ventana razonable)
    var len = o.to - o.from;
    for (var st = o.from + .4; st + 1.4 <= T - 2.6; st += .4) { var en = Math.min(Math.max(o.to, st + 1.4), T - 2.6); if (en - st >= 1.4 && load(st, en, z) < lim) { o.from = st; o.to = en; kept.push(o); return; } }
    o._drop = true;
  });
  for (var i = ov.length - 1; i >= 0; i--) if (ov[i]._drop) ov.splice(i, 1);
}
function finishOverlays(overlays, T, V, sty, endLen, noEnd) {
  if (LOGO.img && V.logo !== 'no' && CFG.marca && !noEnd) overlays.push({ type: 'end', from: Math.max(0, T - endLen), to: T });
  overlays.push({ type: 'mark', from: 0, to: T });
  if (LOGO.img && V.logo === 'siempre') overlays.push({ type: 'logo', from: .6, to: T });
  if (sty.progress && CFG.progress !== false) overlays.push({ type: 'progress', from: 0, to: T });
}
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
  var V = o.look || {}, sty = styleOf(V), endLen = LOGO.img && V.logo !== 'no' ? 2.5 : 1.9;
  // pausas de la voz: los cortes caen entre frases, no a media palabra
  var vgaps = []; (o.words || []).forEach(function (w, i, a) { var n = a[i + 1]; if (n && n.start - w.end > .2) vgaps.push((o.voiceStart || 0) + (w.end + n.start) / 2); });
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
    shots.forEach(function (x, i) { x.idx = i; x.outStart = tot; tot = Math.round((tot + x.outDur) * FPS) / FPS; x.outEnd = tot; x.outDur = x.outEnd - x.outStart; if (x.zoomA == null) { x.zoomA = 1.0; x.zoomB = 1.03; } x.exact = true; });
    shots[shots.length - 1].outEnd = T;
    var hk = fillVars(plan.hook || tpl.hooks[0]);
    overlays.push({ type: 'hook', text: hk, from: 0, to: Math.min(T * .3, Math.max(1.8, cs[0])), y: V.hookY, font: V.hookFont });
    if (o.words && o.words.length) overlays.push({ type: 'subs', words: o.words, offset: o.voiceStart || 0, color: V.subColor, mode: V.subs });
    if (CFG.marca) overlays.push({ type: 'cta', text: plan.endText || CFG.cta, from: Math.max(0, T - endLen), to: T });
    finishOverlays(overlays, T, V, sty, endLen);
    var revAt = shots.filter(function (x) { return x.role === 'reveal'; })[0];
    return { T: T, shots: shots, overlays: overlays, reveal: revAt ? revAt.outStart : 0, beats: [], exact: true, sty: sty, seed: o.seed % 9973, revealFirst: revAt, downs: [] };
  }

  var story = tpl.story && plan.scenes && plan.scenes.length ? storyShots(o, clips, st, used, r, spdF0) : null;
  if (story && !story.shots.length) story = null;

  // ── El resultado: las últimas fotos seguidas (hasta 3) o el último video. Se muestra largo y sin cortes ──
  var revItems = [];
  for (var ri = clips.length - 1; ri >= 0 && clips[ri].kind === 'image' && revItems.length < 3; ri--) revItems.unshift(clips[ri]);
  if (!revItems.length) revItems = [clips[clips.length - 1]];
  if (revItems.length === clips.length && clips.length > 1) revItems = revItems.slice(-1);
  var revLen = clamp(T * P.revFrac * (.9 + r() * .25), 3.5, Math.min(14, T * .5));
  if (revItems[0].kind === 'video') revLen = Math.min(revLen, Math.max(2.5, revItems[0].dur - .3));
  if (clips.length === 1 && clips[0].kind === 'image') revLen = T;
  // con canción: el resultado entra justo en el "drop" (el golpe más fuerte) o en un golpe del ritmo
  if (o.dropAt && o.dropAt > T * .35 && T - o.dropAt >= 2.5 && T - o.dropAt <= Math.max(6, revLen * 1.5, T * .55) && clips.length > 1) revLen = T - o.dropAt;
  else if (o.musicSync && g.length > 2 && clips.length > 1) { var sR = snap(g, T - revLen); if (Math.abs(sR - (T - revLen)) < bi * .6 && T - sR >= 2.5) revLen = T - sR; }
  var R0 = Math.max(0, T - revLen), revLenExtra = 0;
  var bodyClips = clips.filter(function (c) { return revItems.indexOf(c) < 0; });
  if (!bodyClips.length) bodyClips = clips.slice(); // un solo clip: el proceso sale del mismo
  var first = bodyClips[0];

  // ── Montaje que DEJA CORRER los clips: en tu orden, una toma continua por clip (sin repetir ni congelar) ──
  if (story) { var rs0 = story.shots.filter(function (x) { return x.role === 'reveal'; })[0], fs0 = rs0 ? rs0.scene : plan.scenes.length - 1; R0 = story.bounds[fs0]; }
  var hookEnd = 0, hookMode = story ? 'story' : tpl.teaser ? 'teaser' : (V.hookMode || 'order');
  if (hookMode === 'teaser' && R0 > 4 && clips.length > 1) {
    // gancho de apertura: un vistazo del resultado en el primer segundo y luego "rebobina" al inicio
    var tz = revItems[revItems.length - 1], tzd = tpl.teaser ? 1.3 : 1.05, vr = S.vision && S.vision.refs, vh = vr && (vr.react || vr.hook);
    if (vh && vh.clip && vh.clip.kind === 'video' && vh.clip.an && (vh.tag === 'reaccion' || vh.tag === 'resultado' || vh.tag === 'detalle' || vh.tag === 'color')) {
      // la IA encontró el momento más llamativo (reacción del cliente o el resultado): ahí abre el reel
      var hs0 = clamp(vh.t - tzd / 2, 0, Math.max(0, vh.clip.dur - tzd - .1)), hw0 = windowScore(vh.clip, hs0, tzd, 'hook', st, null); useShot(used, vh.clip, hs0, tzd);
      push([{ kind: 'video', clip: vh.clip, srcStart: hs0, speed: 1, cx: hw0.cx, cy: hw0.cy, outDur: tzd, zoomA: 1.12, zoomB: 1.03 }], 'hook');
    }
    else if (tz.kind === 'image') push([imgShot(tz, tzd, 1.16, 1.04)], 'hook');
    else { var tsh = bestShot([tz], tzd, 1, 'reveal', st, [], r); if (tsh) { tsh.zoomA = 1.14; tsh.zoomB = 1.03; push([tsh], 'hook'); } }
    if (shots.length) { shots[shots.length - 1].teaser = true; hookEnd = tzd; }
  }
  // ── Apertura en frío: si el reel guarda el resultado para el final y el primer clip es lento (diseño, plantilla,
  // preparación…), el primer segundo es el momento más llamativo del PROCESO (aguja, color, detalle) — sin enseñar
  // el resultado — y luego «rebobina» al inicio. Así nadie se va en el segundo 1 viendo una calca morada.
  if (!hookEnd && hookMode === 'order' && V.cold !== false && !tpl.choice && !tpl.photo && R0 > 6 && bodyClips.length > 1 && !bodyClips[0].city) {
    var f0 = bodyClips[0], f0vis = f0.vis && f0.vis.length, f0wow = f0vis ? f0.vis.reduce(function (a, x) { return a + x.wow; }, 0) / f0.vis.length : 0;
    var weak = f0.kind === 'image' || (f0vis ? (COLD_WEAK.test(f0.visTag || '') || f0wow < 5.5) : bodyClips.length >= 3);
    var coldPool = bodyClips.slice(1).filter(function (c) { return c.kind === 'video' && c.an && !c.visBad && c.dur > 1.6; });
    if (weak && coldPool.length) {
      var cd = 1.0, cs0 = bestShot(coldPool, cd, 1, 'cold', st, used, r);
      if (cs0 && windowScore(cs0.clip, cs0.srcStart, cd, 'cold', st, null).score > .25) {
        cs0.zoomA = 1.16; cs0.zoomB = 1.05; cs0.teaser = true; cs0.cold = true; push([cs0], 'hook'); hookEnd = cd; hookMode = 'cold';
      }
    }
  }
  if (tpl.choice && !hookEnd && clips[0].kind === 'image' && clips[1] && clips[1].kind === 'image' && bodyClips.length >= 3 && R0 > 9) {
    // opción A, opción B y las dos juntas con la pregunta
    var cA = clips[0], cB = clips[1], dA = 2.1, dB = 2.1, dS = 2.8;
    push([imgShot(cA, dA, 1.02, 1.1)], 'hook'); push([imgShot(cB, dB, 1.1, 1.02)], 'process'); push([imgShot(cA, dS, 1, 1)], 'process');
    overlays.push({ type: 'ablabel', text: 'A', from: .15, to: dA - .05 }, { type: 'ablabel', text: 'B', from: dA + .1, to: dA + dB - .05 }, { type: 'split', a: cA.el, b: cB.el, q: plan.question || '¿A o B? Comenta', from: dA + dB, to: dA + dB + dS });
    hookEnd = dA + dB + dS; bodyClips = bodyClips.filter(function (c) { return c !== cA && c !== cB; });
  }
  var maxSp = (tpl.key === 'timelapse' ? 4 : base === 'asmr' ? 1 : P.calm ? 2 : 1.8) * Math.max(.6, spdF);
  var rampLv = lvl(E.ramp || 0), rampOK = rampLv > -2 && base !== 'asmr' && tpl.key !== 'timelapse', rampP = (rampLv <= -1 ? .3 : rampLv >= 1 ? .95 : .7) * (P.calm ? .65 : 1);
  var B = Math.max(0, R0 - hookEnd);
  var usable = bodyClips.map(function (c) { return c.kind === 'image' ? 0 : Math.max(.5, (c.dur || 1) - .5); });
  var cap = bodyClips.map(function (c, i) { return c.kind === 'image' ? (tpl.photo ? bi * 3 : 3.5) : usable[i] / .85; });
  var want = bodyClips.map(function (c, i) { return c.kind === 'image' ? (tpl.photo ? bi * 2 : 2.6) : Math.pow(usable[i], .7); });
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
  if (left > .05 && !story) { R0 -= left; revLenExtra = left; }
  var tcur = hookEnd;
  var stageLabels = tpl.labels || (plan.lines && plan.lines.length >= bodyClips.length ? plan.lines : null);
  if (!story) bodyClips.forEach(function (c, ci) {
    var a = tcur, dur = alloc[ci], b = a + dur;
    var vs = ci < bodyClips.length - 1 && vgaps.length ? snap(vgaps, b) : null;
    if (vs != null && Math.abs(vs - b) < .55 && vs - a > 1) b = vs;
    else if (o.musicSync && g.length > 2 && ci < bodyClips.length - 1) { var sb = snap(g, b); if (Math.abs(sb - b) < .35 && sb - a > 1) b = sb; }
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
    if (base === 'etapas') { var vl = bodyClips.map(function (bc) { return bc.visTag && MOMENTS[bc.visTag] ? MOMENTS[bc.visTag] : ''; }), lbs = stageLabels || (vl.filter(Boolean).length >= Math.ceil(bodyClips.length * .6) ? vl.map(function (x, k) { return x || defaultStages(bodyClips.length)[k]; }) : null) || defaultStages(bodyClips.length); overlays.push({ type: 'label', text: lbs[ci] || ('PASO ' + (ci + 1)), from: a, to: b, n: ci + 1, of: tpl.noDots ? 0 : bodyClips.length, keep: !!tpl.keepCase }); }
  });
  if (story) { story.shots.forEach(function (x) { shots.push(x); }); hookEnd = Math.min(2.8, story.bounds[1]);
    plan.scenes.forEach(function (s, i) { if (!i || !s.texto) return; var ta = story.bounds[i] + .15, tb = Math.min(story.bounds[i + 1] - .1, ta + 2.9, T - endLen - .1); if (tb - ta > .9) overlays.push({ type: 'label', keep: true, esc: i, text: s.texto, from: ta, to: tb, n: 1, of: 0, y: .185 }); }); }
  if (!hookEnd) hookEnd = Math.min(2.6, R0 * .5);

  // ── Resultado: una toma larga y continua (o las fotos con movimiento suave) ──
  var rev = [];
  if (story) { /* las tomas del resultado ya vienen de la historia */ }
  else if (revItems[0].kind === 'image') {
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
    s.idx = i; s.outStart = t; s.outEnd = Math.round((t + s.outDur) * FPS) / FPS; s.outDur = s.outEnd - s.outStart; t = s.outEnd; // cortes exactos en un cuadro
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
    if (lines[n]) overlays.push({ type: 'pill', text: lines[n], from: R0 + .4, to: T - endLen - .1 });
  } else if (base === 'asmr' && lines[0] && !voice) {
    overlays.push({ type: 'pill', text: lines[0], from: hookEnd + .3, to: Math.min(R0, hookEnd + 3.5) });
  } else if (base === 'revelacion' && lines[0] && !voice) {
    overlays.push({ type: 'pill', text: lines[0], from: R0 + .5, to: Math.min(T - endLen - .1, R0 + 3.5) });
  }
  if (base === 'encuesta') overlays.push({ type: 'big', text: plan.question || hook, from: R0 + .3, to: T });
  if (voice) overlays.push({ type: 'subs', words: o.words, offset: o.voiceStart || 0, color: V.subColor, mode: V.subs });
  if (CFG.marca && base !== 'encuesta') overlays.push({ type: 'cta', text: plan.endText || CFG.cta, from: Math.max(R0 + .5, T - endLen), to: T });
  finishOverlays(overlays, T, V, sty, endLen, base === 'encuesta');
  var TX = toolOverlays(overlays, { V: V, sty: sty, T: T, R0: R0, hookTo: hookTo, hookEnd: hookEnd, endLen: endLen, plan: plan, bodyClips: bodyClips, revItems: revItems, voice: voice, base: base, grid: o.musicSync ? g : null, shots: shots });
  // los textos entran en un golpe de la música
  if (o.musicSync && g.length > 2) overlays.forEach(function (ov) { if (ov.type === 'pill' || ov.type === 'label' || ov.type === 'big') { var sn = snap(g, ov.from); if (Math.abs(sn - ov.from) < .3 && sn > hookTo - .05 && ov.to - sn > .8) ov.from = sn; } });

  // ── Transiciones: solo entre clips distintos y al entrar al resultado; nunca dentro del resultado ──
  // Cada transición tiene mitad de SALIDA (sobre la toma que se va, en movimiento) y mitad de ENTRADA (sobre la que llega).
  var tl = lvl(E.trans);
  var pool = tl <= -1 || P.calm ? sty.calmPool : (V.pool || sty.pool), slowF = (sty.slow ? 1.2 : 1) * (P.calm ? 1.12 : 1);
  var impacts = [];
  shots.forEach(function (x, i) {
    x.drift = (r() - .5) * (x.kind === 'image' ? 1.6 : .8); x.rot = (r() - .5) * .012;
    if (i === 0) return;
    var prev = shots[i - 1];
    if (prev.teaser) { x.tr = 'rewind'; x.trDur = .5; return; }
    if (x.jump) { x.tr = tl <= -2 || sty.slow ? 'dissolve' : 'punch'; x.trDur = tl <= -2 || sty.slow ? .24 : .22; return; }
    if (x.role === 'reveal') {
      if (prev.role !== 'reveal') {
        var rt = V.revTr || pick(sty.revTr, r); if (P.calm && HEAVY_TR.indexOf(rt) >= 0) rt = sty.calmPool[0];
        x.tr = rt; x.trDur = Math.min((TR_DUR[rt] || .36) * 1.1 * slowF, x.outDur * .45, prev.outDur * .9);
        if (SOFT_TR.indexOf(rt) < 0) impacts.push({ t: x.outStart, a: P.calm ? .5 : 1 }); else if (rt === 'ink') impacts.push({ t: x.outStart + x.trDur * .5, a: .35 });
      }
      else { x.tr = 'dissolve'; x.trDur = .5; }
      return;
    }
    if (tl <= -2) { if (prev.clip !== x.clip) { x.tr = 'dissolve'; x.trDur = .3; } return; }
    if (prev.clip !== x.clip) { if (tl > -1 || r() < .5) x.tr = pool[Math.floor(r() * pool.length)]; }
    else if (!P.calm && !sty.slow && r() < (tl >= 1 ? .45 : .1) && x.outDur > .8) x.tr = pick(pool.filter(function (k) { return TR_SAME.indexOf(k) >= 0; }).concat(['whip']), r);
    if (x.tr) x.trDur = Math.min((TR_DUR[x.tr] || .34) * slowF, x.outDur * .45, prev.outDur * .9);
  });
  // la mitad de salida no puede comerse más de un tercio de la toma anterior
  shots.forEach(function (x, i) {
    if (!x.tr) return;
    var hasOut = TR_OUT.indexOf(x.tr) >= 0, prev = shots[i - 1];
    x.trOut = hasOut ? Math.min(x.trDur * .5, prev ? prev.outDur * .33 : 0) : 0;
    x.trIn = hasOut ? x.trDur * .5 : x.trDur;
  });
  if (story) shots.forEach(function (x) { if (x.hit) impacts.push({ t: x.outStart, a: .7 }); });
  if ((hookMode === 'teaser' || hookMode === 'cold') && shots[0]) impacts.push({ t: 0.02, a: .6 });
  var downs = o.musicSync && g.length > 3 ? g.filter(function (b, i) { return i % 4 === 0 && b > 1 && (b >= R0 + .4 || sty.key === 'oscuro') && b < T - endLen - .2; }) : [];
  var revFirst = shots.filter(function (x) { return x.role === 'reveal'; })[0] || null;
  declutter(overlays, T, voice);
  if (TX.noFlash) shots.forEach(function (x) { x.flash = false; });
  return { colorPop: TX.colorPop, heart: TX.heart, zoomDetail: TX.zoomDetail, rays: TX.rays, particles: TX.particles, speedAt: TX.speedAt ? TX.speedAt.concat(downs) : null, tools: V.tools || [], T: T, shots: shots, overlays: overlays, reveal: R0, impacts: impacts, grade: V.grade || 'base', beats: V.pulse ? g.filter(function (b) { return b > .3 && b < T - endLen; }) : [], downs: downs, sty: sty, seed: o.seed % 9973, revealFirst: revFirst };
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
function resetFX() { var f = fx(); f.hasPrev = false; f.lastShot = null; fitCache = {}; TRK = null; SB = null; }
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
  punch: 'contrast(1.16) saturate(1.1)', suave: 'contrast(1.05) saturate(1.1) brightness(1.03)',
  cine: 'contrast(1.13) saturate(1.06) brightness(.98)', japon: 'contrast(1.1) saturate(1.12) sepia(.1) brightness(1.01)',
  dark: 'contrast(1.24) saturate(.82) brightness(.9)', neon: 'contrast(1.12) saturate(1.36) brightness(1.02)',
  mono: 'grayscale(1) contrast(1.22) brightness(1.03)', vintage: 'contrast(1.05) saturate(.88) sepia(.22) brightness(1.03)' };

/* ═══════════════ ESTILOS DE EDICIÓN (el «look» completo de cada reel) ═══════════════
   Cada estilo decide: color, textura (grano, polvo, luz, VHS, barras de cine), cómo entran los textos,
   cómo se ven los subtítulos, qué transiciones usa, qué efectos van al ritmo y qué música le queda. */
var STYLES = {
  viral: { name: 'Viral dinámico', emoji: '⚡', desc: 'Textos que explotan, cortes con golpe, zoom al ritmo y subtítulos palabra por palabra.', sw: 'linear-gradient(135deg,#E8B64A,#CC0000)',
    grades: ['punch', 'base', 'calido'], grain: .05, leaks: 0, dust: 0, scan: 0, bars: false, accent: GOLD,
    hook: { font: 'anton', anim: 'pop', deco: 'box' }, text: { font: 'mont8', anim: 'rise', deco: 'pill' }, cta: { font: 'anton', anim: 'stamp', deco: 'box' }, subs: 'word',
    pool: ['whip', 'zoom', 'shake', 'slideL', 'glitch', 'pixel'], calmPool: ['zoom', 'dissolve', 'slideU'], revTr: ['flash', 'zoom', 'shake'],
    beatZoom: .028, beatFlash: .16, chroma: true, progress: true, sparkle: true, music: ['phonk', 'trap'] },
  cine: { name: 'Cinematográfico', emoji: '🎬', desc: 'Barras de cine, color de película, luz cálida, transiciones suaves y textos elegantes.', sw: 'linear-gradient(135deg,#0b5f70,#d9822b)',
    grades: ['cine'], tint: 'cine', grain: .085, leaks: .55, dust: .35, scan: 0, bars: true, accent: '#E9C27A', slow: true,
    hook: { font: 'serif', anim: 'spread', deco: 'line', em: '#E9C27A' }, text: { font: 'montl', anim: 'fade', deco: 'none' }, cta: { font: 'serif', anim: 'spread', deco: 'line', em: '#E9C27A' }, subs: 'clean',
    pool: ['blurdis', 'leak', 'dissolve', 'zoom'], calmPool: ['blurdis', 'dissolve', 'leak'], revTr: ['leak', 'blurdis'],
    beatZoom: 0, beatFlash: 0, chroma: false, progress: false, sparkle: true, music: ['lofi', 'taiko'] },
  japones: { name: 'Japonés tradicional', emoji: '⛩️', desc: 'Transiciones de tinta sumi-e, sello rojo 彫, color cálido de papel y tambores taiko.', sw: 'linear-gradient(135deg,#f1e2c4,#C8102E 70%,#111)',
    grades: ['japon'], tint: 'japon', grain: .08, leaks: .25, dust: .2, scan: 0, bars: false, accent: '#C8102E',
    hook: { font: 'bebas', anim: 'brush', deco: 'brush', em: '#C8102E' }, text: { font: 'mont8', anim: 'rise', deco: 'hanko' }, cta: { font: 'bebas', anim: 'stamp', deco: 'brush', em: '#C8102E' }, subs: 'karaoke', subColor: '#FF4D4D',
    pool: ['ink', 'ink', 'slideU', 'zoom', 'dissolve'], calmPool: ['ink', 'dissolve', 'ink'], revTr: ['ink', 'flash'],
    beatZoom: .012, beatFlash: 0, chroma: false, progress: false, sparkle: true, hanko: true, music: ['taiko'] },
  oscuro: { name: 'Oscuro / Phonk', emoji: '🖤', desc: 'Contraste fuerte, glitch, VHS, flashes al ritmo y textos que tiemblan.', sw: 'linear-gradient(135deg,#000,#5a0000 60%,#CC0000)',
    grades: ['dark'], tint: 'dark', grain: .1, leaks: 0, dust: .3, scan: .22, bars: false, accent: '#FF2A2A',
    hook: { font: 'anton', anim: 'glitch', deco: 'red', em: '#FF2A2A' }, text: { font: 'oswald', anim: 'glitch', deco: 'redbar' }, cta: { font: 'anton', anim: 'glitch', deco: 'red' }, subs: 'word', subColor: '#FF2A2A',
    pool: ['glitch', 'pixel', 'shake', 'whip', 'stretch'], calmPool: ['dissolve', 'pixel', 'zoom'], revTr: ['glitch', 'shake', 'flash'],
    beatZoom: .032, beatFlash: .22, chroma: true, progress: false, sparkle: false, music: ['phonk', 'drill'] },
  minimal: { name: 'Minimal elegante', emoji: '🤍', desc: 'Limpio y profesional: textos finos, disolvencias suaves y el tatuaje como protagonista.', sw: 'linear-gradient(135deg,#fafafa,#bdbdbd)',
    grades: ['suave', 'base'], grain: .035, leaks: 0, dust: 0, scan: 0, bars: false, accent: '#ffffff', slow: true,
    hook: { font: 'montl', anim: 'fade', deco: 'underline', em: GOLD }, text: { font: 'montl', anim: 'fade', deco: 'none' }, cta: { font: 'montl', anim: 'fade', deco: 'underline', em: GOLD }, subs: 'clean',
    pool: ['dissolve', 'blurdis', 'slideU'], calmPool: ['dissolve', 'blurdis'], revTr: ['blurdis', 'dissolve'],
    beatZoom: 0, beatFlash: 0, chroma: false, progress: false, sparkle: false, music: ['lofi'] },
  neon: { name: 'Neón urbano', emoji: '🌃', desc: 'Textos que brillan en jade y carmesí, giros, luces y mucho color.', sw: 'linear-gradient(135deg,#00A86B,#1a0033 55%,#ff2d75)',
    grades: ['neon'], tint: 'neon', grain: .05, leaks: .35, dust: 0, scan: .08, bars: false, accent: '#3BE3A6',
    hook: { font: 'anton', anim: 'flicker', deco: 'neon', em: '#FF2D75' }, text: { font: 'mont8', anim: 'pop', deco: 'neon' }, cta: { font: 'anton', anim: 'flicker', deco: 'neon', em: '#FF2D75' }, subs: 'neon', subColor: '#3BE3A6',
    pool: ['spin', 'zoom', 'iris', 'whip', 'slideL'], calmPool: ['iris', 'dissolve', 'zoom'], revTr: ['iris', 'flash', 'zoom'],
    beatZoom: .02, beatFlash: .12, chroma: true, progress: false, sparkle: true, music: ['trap', 'phonk'] },
  manga: { name: 'Manga / Anime', emoji: '💥', desc: 'Líneas de velocidad, puntos de cómic, globos de texto y golpes como en un anime.', sw: 'linear-gradient(135deg,#fff,#ffe14d 45%,#111)',
    grades: ['punch'], grain: .04, leaks: 0, dust: 0, scan: 0, bars: false, accent: '#FFE14D', halftone: true, particles: 'chispas',
    hook: { font: 'marker', anim: 'stamp', deco: 'box', em: '#FFE14D' }, text: { font: 'mont8', anim: 'pop', deco: 'comic' }, cta: { font: 'marker', anim: 'stamp', deco: 'box', em: '#FFE14D' }, subs: 'word', subColor: '#FFE14D',
    pool: ['shake', 'whip', 'zoom', 'slideL', 'stretch'], calmPool: ['zoom', 'whip', 'dissolve'], revTr: ['flash', 'shake'],
    beatZoom: .03, beatFlash: .14, chroma: false, progress: false, sparkle: true, speed: true, music: ['trap', 'dembow'] },
  lujo: { name: 'Lujo dorado', emoji: '👑', desc: 'Polvo dorado, rayos de luz, títulos de lujo y música épica. Para piezas grandes.', sw: 'linear-gradient(135deg,#1a1206,#E8B64A 55%,#fff3c4)',
    grades: ['calido', 'cine'], tint: 'lujo', grain: .06, leaks: .45, dust: .1, scan: 0, bars: false, accent: GOLD, slow: true, particles: 'oro',
    hook: { font: 'serif', anim: 'spread', deco: 'line', em: GOLD }, text: { font: 'montl', anim: 'fade', deco: 'underline' }, cta: { font: 'serif', anim: 'spread', deco: 'line', em: GOLD }, subs: 'clean',
    pool: ['blurdis', 'leak', 'zoom', 'dissolve', 'iris'], calmPool: ['blurdis', 'leak', 'dissolve'], revTr: ['leak', 'flash'],
    beatZoom: .01, beatFlash: 0, chroma: false, progress: false, sparkle: true, rays: true, music: ['epico', 'lofi'] }
};
STYLES.japones.particles = 'sakura'; STYLES.oscuro.particles = 'chispas'; STYLES.viral.speed = false;
var STYLE_KEYS = Object.keys(STYLES);
var SUBS_STYLES = { karaoke: 'Karaoke', word: 'Palabra grande', box: 'Caja blanca', clean: 'Limpio', neon: 'Neón' };
var FX_LEVELS = { suave: .55, normal: 1, intenso: 1.5 };
// Fuentes de los textos (todas gratis de Google Fonts)
var FONTS = {
  bebas: function (s) { return s + 'px "Bebas Neue", Impact, sans-serif'; },
  anton: function (s) { return s + 'px Anton, "Bebas Neue", Impact, sans-serif'; },
  mont: function (s) { return '900 ' + s + 'px Montserrat, "DM Sans", Arial, sans-serif'; },
  mont8: function (s) { return '800 ' + s + 'px Montserrat, "DM Sans", Arial, sans-serif'; },
  montl: function (s) { return '600 ' + s + 'px Montserrat, "DM Sans", Arial, sans-serif'; },
  oswald: function (s) { return '700 ' + s + 'px Oswald, "Bebas Neue", Impact, sans-serif'; },
  serif: function (s) { return '700 ' + s + 'px Cinzel, "Playfair Display", Georgia, serif'; },
  marker: function (s) { return s + 'px "Permanent Marker", "Bebas Neue", cursive'; }
};
// tamaño inicial / mínimo del título por fuente y si va en mayúsculas
var FONT_FIT = { bebas: [156, 64, true], anton: [128, 58, true], mont: [104, 54, true], mont8: [92, 50, true], montl: [94, 50, false], oswald: [116, 58, true], serif: [88, 48, true], marker: [104, 54, false] };
var FONT_LOADS = ['150px "Bebas Neue"', '120px Anton', '900 70px Montserrat', '800 50px Montserrat', '600 50px Montserrat', '700 80px Oswald', '700 80px Cinzel', '80px "Permanent Marker"', '900 80px "Noto Serif JP"'];
var fontsP = null;
function loadFonts() {
  if (fontsP) return fontsP;
  if (!document.querySelector('link[data-reels-font2]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.setAttribute('data-reels-font2', '1'); l.href = 'https://fonts.googleapis.com/css2?family=Anton&family=Oswald:wght@600;700&family=Montserrat:wght@600;800;900&family=Cinzel:wght@600;700&family=Permanent+Marker&family=Noto+Serif+JP:wght@900&family=Bebas+Neue&display=swap'; document.head.appendChild(l); }
  fontsP = withTimeout(Promise.all(FONT_LOADS.map(function (f) { return document.fonts.load(f).catch(function () {}); })), 9000, 'fuentes').catch(function () { fontsP = null; });
  return fontsP;
}
// Tu logo (gato samurái por defecto). Usa el que guardaste en INKBOT; respeta si lo apagaste.
var LOGO = { img: null, p: null };
function loadLogo() {
  if (LOGO.p) return LOGO.p;
  LOGO.p = new Promise(function (res) {
    var on = true, u = null; try { on = localStorage.getItem('inkbot_logo_on') !== '0'; u = localStorage.getItem('inkbot_logo_v1'); } catch (e) {}
    if (!on || CFG.logo === 'no') { LOGO.img = null; return res(null); }
    var im = new Image(); im.onload = function () { LOGO.img = im; res(im); }; im.onerror = function () { if (u && im.src.indexOf('logo.png') < 0) { im.src = 'logo.png'; return; } LOGO.img = null; res(null); };
    im.src = u || 'logo.png'; setTimeout(function () { res(LOGO.img); }, 6000);
  });
  return LOGO.p;
}
function pick(arr, r) { return arr[Math.floor((r ? r() : Math.random()) * arr.length) % arr.length]; }
// Arma el «look» de un reel a partir de un estilo (con tus gustos de subtítulos, efectos y logo)
function makeLook(styleKey, tpl, rr, old) {
  var st = STYLES[styleKey] || STYLES.viral, calm = paramsOf(tpl).calm, prev = old || {};
  var L = Object.assign({}, prev);
  L.style = styleKey;
  L.grade = prev.gradeLock ? prev.grade : pick(st.grades, rr);
  L.pool = calm ? st.calmPool : st.pool;
  L.revTr = pick(st.revTr, rr);
  L.pulse = st.beatZoom > 0 && !calm;
  L.hookFont = st.hook.font; L.hookY = st.bars ? .21 : pick([.2, .2, .24], rr);
  L.subs = prev.subsLock ? prev.subs : (CFG.subs && CFG.subs !== 'auto' ? CFG.subs : (LEARN.subs && SUBS_STYLES[LEARN.subs] ? LEARN.subs : st.subs));
  L.subColor = st.subColor || pick([GOLD, GOLD, '#FF4D4D', '#3BE3A6'], rr);
  L.fx = prev.fxLock ? prev.fx : (CFG.fx && FX_LEVELS[CFG.fx] ? CFG.fx : (LEARN.fx || 'normal'));
  L.bars = prev.barsLock ? prev.bars : !!st.bars;
  L.logo = CFG.logo || 'final';
  L.textAlt = prev.textAlt || 0;
  return L;
}
// estilo efectivo (con la letra alternativa si pediste «otra letra»)
var ALT_HOOKS = [{ font: 'anton', anim: 'pop', deco: 'box' }, { font: 'bebas', anim: 'bounce', deco: 'box' }, { font: 'oswald', anim: 'rise', deco: 'red' }, { font: 'serif', anim: 'spread', deco: 'line' }, { font: 'marker', anim: 'pop', deco: 'underline' }, { font: 'mont', anim: 'type', deco: 'box' }, { font: 'anton', anim: 'stamp', deco: 'brush' }];
function styleOf(V) {
  var st = STYLES[(V && V.style) || 'viral'] || STYLES.viral, k = FX_LEVELS[(V && V.fx) || 'normal'] || 1;
  var s = Object.assign({}, st, { k: k, key: (V && V.style) || 'viral' });
  if (V && V.textAlt) { var h = ALT_HOOKS[(V.textAlt - 1) % ALT_HOOKS.length]; s.hook = Object.assign({}, st.hook, h); s.cta = Object.assign({}, st.cta, { font: h.font }); }
  if (V && V.hookFont && !V.textAlt && FONTS[V.hookFont] && V.hookFont !== st.hook.font && V.style == null) s.hook = Object.assign({}, st.hook, { font: V.hookFont });
  s.bars = V && V.bars != null ? V.bars : st.bars;
  return s;
}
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
var TRK = null, SB = null;
// centro de la acción en este momento del clip (interpolado de las muestras del análisis)
function trackAt(s, t) {
  var ss = s.clip.an.samples; if (!ss || ss.length < 3) return null;
  var ts = srcAt(s, t), i = 0; while (i < ss.length - 2 && ss[i + 1].t < ts) i++;
  var a = ss[i], b = ss[i + 1], k = clamp((ts - a.t) / Math.max(.01, b.t - a.t), 0, 1);
  return { x: a.cx + (b.cx - a.cx) * k, y: a.cy + (b.cy - a.cy) * k };
}
// estabilizador digital: mide cuánto se movió toda la imagen entre cuadros (en miniatura) y lo compensa suave
function stabStep(s, src, sw, sh, deg) {
  var f = fx(); if (!f.stc) { f.stc = mk(48, 86); f.stx = f.stc.getContext('2d', { willReadFrequently: true }); }
  if (!SB || SB.s !== s) SB = { s: s, prev: null, px: 0, py: 0, sx: 0, sy: 0 };
  try { drawImg(f.sctx, src, sw, sh, deg, 180, 320, 'cover', .5, .5, 1, 0, 0, 0); f.stx.drawImage(f.small, 0, 0, 180, 320, 0, 0, 48, 86); } catch (e) { return null; }
  var d = f.stx.getImageData(0, 0, 48, 86).data, g = new Float32Array(48 * 86);
  for (var i = 0, j = 0; i < d.length; i += 4, j++) g[j] = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
  if (SB.prev) {
    var P = SB.prev, best = 1e18, bx = 0, by = 0;
    for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
      var sad = 0; for (var y = 6; y < 80; y += 2) { var r0 = y * 48, r1 = (y - dy) * 48; for (var x = 6; x < 42; x += 2) sad += Math.abs(g[r0 + x] - P[r1 + x - dx]); }
      if (sad < best) { best = sad; bx = dx; by = dy; }
    }
    SB.px += bx; SB.py += by;
  }
  SB.prev = g; SB.sx += (SB.px - SB.sx) * .08; SB.sy += (SB.py - SB.sy) * .08;
  var k = W / 48; return { x: clamp((SB.sx - SB.px) * k, -70, 70), y: clamp((SB.sy - SB.py) * k, -70, 70) };
}
// Dibuja una imagen/cuadro rotado en un lienzo de tw×th, cubriendo (cover) o completo (fit)
function drawImg(ctx, src, sw, sh, deg, tw, th, mode, cx, cy, zoom, dx, dy, rot) {
  if (!sw || !sh) return;
  var side = deg === 90 || deg === 270, ew = side ? sh : sw, eh = side ? sw : sh;
  var sc = (mode === 'fit' ? Math.min(tw / ew, th / eh) : Math.max(tw / ew, th / eh)) * zoom, dw = ew * sc, dh = eh * sc;
  var x = tw / 2 - (cx == null ? .5 : cx) * dw + (dx || 0), y = th / 2 - (cy == null ? .5 : cy) * dh + (dy || 0);
  x = dw > tw ? clamp(x, tw - dw, 0) : (tw - dw) / 2 + (dx || 0) * .3; y = dh > th ? clamp(y, th - dh, 0) : (th - dh) / 2 + (dy || 0) * .3;
  ctx.save(); if (rot) { ctx.translate(tw / 2, th / 2); ctx.rotate(rot); ctx.translate(-tw / 2, -th / 2); }
  if (deg) { ctx.translate(x + dw / 2, y + dh / 2); ctx.rotate(deg * Math.PI / 180); var rw = side ? dh : dw, rh = side ? dw : dh; ctx.drawImage(src, -rw / 2, -rh / 2, rw, rh); }
  else ctx.drawImage(src, x, y, dw, dh);
  ctx.restore();
}
function drawBase(c, edl, s, t, el) {
  c.fillStyle = '#050505'; c.fillRect(0, 0, W, H);
  if (!s) return;
  var sty = edl.sty, p = clamp((t - s.outStart) / Math.max(.01, s.outEnd - s.outStart), 0, 1), z = s.zoomA + (s.zoomB - s.zoomA) * easeInOut(p);
  if (s.punch) z *= 1 + .12 * (1 - easeOut((t - s.outStart) / .3));
  if (s.role === 'hook' && t < .45) z *= 1 + .22 * (1 - easeOut(t / .45));            // arranque: zoom de entrada
  var bz = sty ? sty.beatZoom * sty.k : .012;                                           // zoom al ritmo (según el estilo)
  if (bz && (s.role === 'process' || (s.role === 'reveal' && t - s.outStart > 1.2))) z *= 1 + bz * beatPulse(edl, t);
  if (edl.heart) z *= 1 + .07 * beatHit(edl.heart, t, .22);                                   // latido antes del resultado
  if (edl.zoomDetail && s.role === 'reveal') { var zd = edl.zoomDetail, zp = (t - zd.a) / (zd.b - zd.a); if (zp > 0 && zp < 1) z *= 1 + .24 * (zp < .3 ? easeInOut(zp / .3) : zp > .8 ? easeInOut((1 - zp) / .2) : 1); }
  var drift = (s.drift || 0) * (p - .5) * 60, rot = (s.rot || 0) * (p - .5), shk = shakeAt(edl, t);
  if (shk.z) { z *= 1 + shk.z; drift += shk.x; rot += shk.r; }
  var src = el || s.clip.el || s.clip.still, isVF = typeof VideoFrame !== 'undefined' && src instanceof VideoFrame;
  var sw = s.kind === 'image' ? s.clip.w : (src && (isVF ? src.displayWidth : (src.videoWidth || src.width))), sh = s.kind === 'image' ? s.clip.h : (src && (isVF ? src.displayHeight : (src.videoHeight || src.height)));
  var deg = src && isVF && FX_ROT ? FX_ROT : 0, side = deg === 90 || deg === 270, ew = side ? sh : sw, eh = side ? sw : sh;
  var scx = s.cx == null ? .5 : s.cx, scy = s.cy == null ? .5 : s.cy;
  if (s.kind === 'video' && src) {
    // reencuadre inteligente: la cámara virtual sigue suave a la aguja / la mano
    if (edl.track !== false && s.clip.an) { var tk = trackAt(s, t); if (tk) { if (!TRK || TRK.s !== s) TRK = { s: s, x: scx * .4 + tk.x * .6, y: scy * .4 + tk.y * .6 }; TRK.x += (scx * .4 + tk.x * .6 - TRK.x) * .1; TRK.y += (scy * .4 + tk.y * .6 - TRK.y) * .1; scx = TRK.x; scy = TRK.y; } }
    // estabilizador: compensa la vibración del celular (solo en clips movidos)
    if (edl.stab === 'si' || (edl.stab !== 'no' && s.clip.shaky)) { var sb = stabStep(s, src, sw, sh, deg); if (sb) { z *= 1.08; drift += sb.x; shk.y += sb.y; } }
  }
  var gradeNow = GRADE || GRADES.base, bw = edl.colorPop && s.role !== 'reveal' && !s.teaser;   // blanco y negro → color
  if (useFilter) c.filter = gradeNow;
  if (src && ew && eh && ew / eh > 1.05 && edl.fit !== false) {
    // clip horizontal: fondo con la misma toma difuminada + la toma completa al centro (no se corta el tatuaje)
    var f = fx(); f.sctx.fillStyle = '#000'; f.sctx.fillRect(0, 0, 180, 320);
    drawImg(f.sctx, src, sw, sh, deg, 180, 320, 'cover', .5, .5, 1.15, 0, 0, 0);
    f.s2ctx.drawImage(f.small, 0, 0, 45, 80); f.sctx.drawImage(f.small2, 0, 0, 45, 80, 0, 0, 180, 320);
    c.filter = 'none'; c.drawImage(f.small, 0, 0, 180, 320, -40, -70, W + 80, H + 140); c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(0, 0, W, H);
    if (useFilter) c.filter = gradeNow;
    drawImg(c, src, sw, sh, deg, W, H, 'fit', s.cx == null ? .5 : clamp(s.cx, .2, .8), .5, z * 1.2, drift, shk.y, rot);
  }
  else if (src && isVF && FX_ROT) drawCoverRot(c, src, sw, sh, FX_ROT, clamp(scx, .2, .8), clamp(scy, .25, .75), z, drift, rot, shk.y);
  else if (src) drawCover(c, src, sw, sh, clamp(scx, .2, .8), clamp(scy, .25, .75), z, drift, shk.y, rot);
  c.filter = 'none';
  if (bw) { c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = '#808080'; c.fillRect(0, 0, W, H); c.restore(); }
}
// Desenfoque barato: reduce y vuelve a agrandar
function blurred(srcCanvas, k) { var f = fx(), sc = f.sctx; sc.drawImage(srcCanvas, 0, 0, 180, 320); if (k > 1) { f.s2ctx.drawImage(f.small, 0, 0, 90, 160); sc.drawImage(f.small2, 0, 0, 90, 160, 0, 0, 180, 320); } return f.small; }
var TR_OUT = ['zoom', 'whip', 'spin', 'flash', 'glitch', 'leak', 'blurdis', 'shake', 'pixel', 'stretch'];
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
// mancha de tinta orgánica (transición sumi-e): crece desde un punto con bordes irregulares
function inkPath(ctx, cx, cy, R, seed, grow) {
  var n = 40, pts = [];
  for (var i = 0; i < n; i++) {
    var a = i / n * Math.PI * 2, w = 1 + .14 * Math.sin(a * 3 + seed) + .09 * Math.sin(a * 5 + seed * 2.3) + .05 * Math.sin(a * 11 + seed * 4.1) + .07 * (hash(seed * 31 + i) - .5) * (1.2 - grow);
    pts.push([cx + Math.cos(a) * R * w, cy + Math.sin(a) * R * w]);
  }
  // curvas suaves entre puntos (bordes de tinta, no picos)
  ctx.beginPath(); var m0 = [(pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2]; ctx.moveTo(m0[0], m0[1]);
  for (var j = 0; j < n; j++) { var p0 = pts[j], p1 = pts[(j + 1) % n]; ctx.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2); }
  ctx.closePath();
}
function inkWipe(ctx, p, A, B, seed) {
  var cx = W * (.3 + .4 * hash(seed + 1)), cy = H * (.35 + .3 * hash(seed + 2)), maxR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.25;
  var e = easeInOut(p), R = maxR * e;
  ctx.drawImage(A, 0, 0);
  if (R < 2) return;
  ctx.save(); ctx.fillStyle = 'rgba(8,6,6,.35)'; inkPath(ctx, cx, cy, R * 1.12 + 40 * (1 - e), seed + .3, e); ctx.fill();
  ctx.fillStyle = 'rgba(8,6,6,.94)'; inkPath(ctx, cx, cy, R * 1.06 + 24 * (1 - e), seed, e); ctx.fill();
  for (var d = 0; d < 9; d++) { var ang = hash(seed + d * 7) * 6.28, rr = R * (1.12 + .28 * hash(seed + d * 3)) + 40, sz = (10 + 34 * hash(seed + d * 5)) * clamp(e * 2.4, 0, 1); ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, sz, 0, 7); ctx.fill(); }
  inkPath(ctx, cx, cy, R, seed + .5, e); ctx.clip(); ctx.drawImage(B, 0, 0); ctx.restore();
}
// luz de película que se quema (light leak) para transiciones cálidas
function flare(ctx, k, x, col) {
  if (k <= .01) return; col = col || [255, 160, 70];
  var g = ctx.createRadialGradient(x, H * .4, 30, x, H * .4, W * 1.1);
  g.addColorStop(0, 'rgba(255,240,210,' + .9 * k + ')'); g.addColorStop(.35, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + .7 * k + ')'); g.addColorStop(1, 'rgba(120,20,0,0)');
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
}
function pixelate(ctx, src, cells) {
  var f = fx(), cw = Math.max(6, Math.min(180, Math.round(cells))), ch = Math.round(cw * 16 / 9);
  if (ch > 320) { ch = 320; }
  f.sctx.drawImage(src, 0, 0, cw, ch); ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(f.small, 0, 0, cw, ch, 0, 0, W, H); ctx.restore();
}
// Mitad de ENTRADA: efecto sobre la toma que llega (B, en movimiento). A = último cuadro de la anterior
function trIn(ctx, type, p, A, B, seed) {
  var q = 1 - easeOut(p);
  ctx.save();
  if (type === 'dissolve') { ctx.drawImage(A, 0, 0); ctx.globalAlpha = easeInOut(p); ctx.drawImage(B, 0, 0); }
  else if (type === 'zoom') { zoomBlur(ctx, B, 1 + .42 * q, .1 * q); ctx.globalAlpha = q * .55; ctx.drawImage(blurred(B, 2), 0, 0, W, H); }
  else if (type === 'whip') motionBlur(ctx, B, W * .6 * q, 240 * q);
  else if (type === 'spin') spinBlur(ctx, B, -.3 * q, 1 + .5 * q);
  else if (type === 'flash') { ctx.drawImage(B, 0, 0); ctx.globalAlpha = q * .95; ctx.fillStyle = '#fff6e8'; ctx.fillRect(0, 0, W, H); }
  else if (type === 'glitch') { if (p < .65) { rgbSplit(ctx, B, 36 * q); glitchStrips(ctx, B, q, Math.floor(p * 24) + 3); } else ctx.drawImage(B, 0, 0); }
  else if (type === 'punch') { drawScaled(ctx, B, 1 + .09 * q, 0); }
  else if (type === 'ink') inkWipe(ctx, p, A, B, (seed || 1) * 1.37);
  else if (type === 'iris') {
    var e = easeInOut(p), R = Math.hypot(W, H) * .56 * e; ctx.drawImage(A, 0, 0);
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H * .46, R, 0, 7); ctx.clip(); drawScaled(ctx, B, 1 + .12 * (1 - e), 0); ctx.restore();
    ctx.globalAlpha = 1 - e * .7; ctx.strokeStyle = '#3BE3A6'; ctx.lineWidth = 10; ctx.shadowColor = '#3BE3A6'; ctx.shadowBlur = 30; ctx.beginPath(); ctx.arc(W / 2, H * .46, R, 0, 7); ctx.stroke();
  }
  else if (type === 'leak') { ctx.drawImage(A, 0, 0); ctx.globalAlpha = easeInOut(clamp(p * 1.6, 0, 1)); ctx.drawImage(B, 0, 0); ctx.globalAlpha = 1; flare(ctx, q, W * (.9 - .5 * p)); }
  else if (type === 'blurdis') { ctx.drawImage(B, 0, 0); ctx.globalAlpha = q; ctx.drawImage(blurred(B, 2), 0, 0, 180, 320, 0, 0, W, H); if (p < .35) { ctx.globalAlpha = 1 - p / .35; ctx.drawImage(blurred(A, 2), 0, 0, 180, 320, 0, 0, W, H); } }
  else if (type === 'slideL' || type === 'slideU') {
    var e2 = easeInOut(p), hz = type === 'slideL', ox = hz ? W : 0, oy = hz ? 0 : H;
    ctx.drawImage(A, -ox * e2, -oy * e2); ctx.drawImage(B, ox * (1 - e2), oy * (1 - e2));
    var v = Math.sin(p * Math.PI); if (v > .2) { ctx.globalAlpha = .22 * v; for (var g = 1; g <= 3; g++) ctx.drawImage(B, ox * (1 - e2) + (hz ? g * 46 * v : 0), oy * (1 - e2) + (hz ? 0 : g * 60 * v)); }
  }
  else if (type === 'shake') { var sk = q * q; drawScaled(ctx, B, 1 + .16 * sk, Math.sin(p * 40) * .03 * sk, Math.sin(p * 63) * 50 * sk, Math.cos(p * 51) * 38 * sk); }
  else if (type === 'pixel') { if (p < .7) pixelate(ctx, B, 8 + 172 * Math.pow(p / .7, 2)); else ctx.drawImage(B, 0, 0); if (p > .5) { ctx.globalAlpha = (p - .5) / .5; ctx.drawImage(B, 0, 0); } }
  else if (type === 'stretch') { ctx.translate(W / 2, H / 2); ctx.scale(1 - .1 * q, 1 + .45 * q); ctx.translate(-W / 2, -H / 2); ctx.drawImage(B, 0, 0); if (q > .1) { ctx.globalAlpha = .3 * q; ctx.drawImage(B, 0, 60 * q); ctx.drawImage(B, 0, -60 * q); } }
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
  else if (type === 'leak') { ctx.drawImage(A, 0, 0); flare(ctx, easeInOut(p), W * (1.3 - .4 * p)); }
  else if (type === 'blurdis') { ctx.drawImage(A, 0, 0); ctx.globalAlpha = easeInOut(p); ctx.drawImage(blurred(A, 2), 0, 0, 180, 320, 0, 0, W, H); }
  else if (type === 'shake') { var k = e; drawScaled(ctx, A, 1 + .22 * k, Math.sin(p * 30) * .02 * k, Math.sin(p * 70) * 30 * k, 0); }
  else if (type === 'pixel') { if (p > .3) pixelate(ctx, A, 180 - 170 * Math.pow((p - .3) / .7, .6)); else ctx.drawImage(A, 0, 0); }
  else if (type === 'stretch') { ctx.translate(W / 2, H / 2); ctx.scale(1 - .1 * e, 1 + .45 * e); ctx.translate(-W / 2, -H / 2); ctx.drawImage(A, 0, 0); }
  else ctx.drawImage(A, 0, 0);
  ctx.restore();
}
function easeIn(x) { x = clamp(x, 0, 1); return x * x * x; }
// Prepara las texturas del estilo (tinte de color y líneas de VHS) una sola vez por video
function setupStyleFX(sty) {
  var f = fx(); f.tint = null; f.tintKey = null;
  if (!sty) return;
  if (sty.tint) {
    var c = mk(W, H), x = c.getContext('2d'), g;
    if (sty.tint === 'cine') { g = x.createRadialGradient(W / 2, H * .45, H * .08, W / 2, H * .5, H * .75); g.addColorStop(0, 'rgba(255,170,90,.55)'); g.addColorStop(.55, 'rgba(120,120,110,.1)'); g.addColorStop(1, 'rgba(0,90,110,.85)'); }
    else if (sty.tint === 'japon') { g = x.createRadialGradient(W / 2, H * .45, H * .1, W / 2, H * .5, H * .78); g.addColorStop(0, 'rgba(250,220,170,.5)'); g.addColorStop(1, 'rgba(110,20,10,.8)'); }
    else if (sty.tint === 'dark') { g = x.createRadialGradient(W / 2, H * .45, H * .12, W / 2, H * .5, H * .8); g.addColorStop(0, 'rgba(128,128,128,0)'); g.addColorStop(1, 'rgba(120,0,0,.9)'); }
    else if (sty.tint === 'lujo') { g = x.createRadialGradient(W / 2, H * .4, H * .1, W / 2, H * .5, H * .8); g.addColorStop(0, 'rgba(255,215,140,.55)'); g.addColorStop(1, 'rgba(60,35,5,.85)'); }
    else if (sty.tint === 'neon') { g = x.createLinearGradient(0, 0, W * .4, H); g.addColorStop(0, 'rgba(255,40,120,.6)'); g.addColorStop(.5, 'rgba(110,40,160,.25)'); g.addColorStop(1, 'rgba(0,200,140,.6)'); }
    if (g) { x.fillStyle = g; x.fillRect(0, 0, W, H); f.tint = c; }
  }
  if (sty.halftone && !f.half) f.half = halftone();
  if (sty.scan && !f.scan) { f.scan = mk(8, 8); var sx = f.scan.getContext('2d'); sx.fillStyle = 'rgba(0,0,0,.55)'; sx.fillRect(0, 0, 8, 3); }
}
var REVEAL_GLOW = { manga: [[255, 240, 120], [255, 60, 60]], lujo: [[255, 225, 150], [200, 140, 40]], viral: [[255, 190, 90], [204, 40, 0]], cine: [[255, 205, 140], [180, 90, 20]], japones: [[255, 190, 150], [200, 16, 46]], oscuro: [[255, 90, 90], [150, 0, 0]], minimal: [[255, 255, 255], [200, 200, 200]], neon: [[255, 80, 160], [0, 200, 140]] };
function beatHit(list, t, w) { if (!list) return 0; var p = 0; for (var i = 0; i < list.length; i++) { var d = t - list[i]; if (d >= 0 && d < w) p = Math.max(p, 1 - d / w); if (list[i] > t) break; } return p; }
// destellos tipo estrella sobre el tatuaje terminado
function sparkles(ctx, lt, seed, col) {
  if (lt < .25 || lt > 3.2) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (var i = 0; i < 7; i++) {
    var ph = (lt - .25 - i * .32) / .7; if (ph < 0 || ph > 1) continue;
    var a = Math.sin(ph * Math.PI), x = W * (.18 + .64 * hash(seed + i * 11)), y = H * (.3 + .4 * hash(seed + i * 17)), r = (26 + 40 * hash(seed + i * 5)) * a;
    ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(ph * .8);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.2); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.25, 'rgba(' + col.join(',') + ',.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -r * 1.6); ctx.lineTo(r * .12, 0); ctx.lineTo(0, r * 1.6); ctx.lineTo(-r * .12, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-r * 1.6, 0); ctx.lineTo(0, r * .12); ctx.lineTo(r * 1.6, 0); ctx.lineTo(0, -r * .12); ctx.closePath(); ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.restore();
}
// luz de película que entra y sale sola (cine / japonés / neón)
function leaks(ctx, t, amt, seed, col) {
  var a1 = Math.pow(Math.max(0, Math.sin(t * .62 + seed)), 3) * .5 * amt, a2 = Math.pow(Math.max(0, Math.sin(t * .41 + seed * 2.1 + 2)), 4) * .4 * amt;
  if (a1 < .01 && a2 < .01) return;
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  if (a1 > .01) { var x = W * (.95 + .15 * Math.sin(t * .37 + seed)), y = H * (.18 + .12 * Math.cos(t * .29)), g = ctx.createRadialGradient(x, y, 10, x, y, W * .95); g.addColorStop(0, 'rgba(255,220,170,' + a1 + ')'); g.addColorStop(.4, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + a1 * .6 + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  if (a2 > .01) { var x2 = W * (.05 - .1 * Math.sin(t * .23)), y2 = H * (.8 + .1 * Math.sin(t * .5 + seed)), g2 = ctx.createRadialGradient(x2, y2, 10, x2, y2, W * .8); g2.addColorStop(0, 'rgba(255,120,60,' + a2 + ')'); g2.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
// polvo y rayones de película
function dust(ctx, t, amt) {
  var r = rng(Math.floor(t * FPS) * 7919 + 13), n = Math.round(7 * amt);
  ctx.save();
  for (var i = 0; i < n; i++) { if (r() < .55) continue; ctx.globalAlpha = .25 + .35 * r(); ctx.fillStyle = r() < .5 ? '#fff' : '#000'; var sz = 1.5 + 3.5 * r(); ctx.beginPath(); ctx.arc(r() * W, r() * H, sz, 0, 7); ctx.fill(); }
  if (r() < .1 * amt) { ctx.globalAlpha = .14; ctx.fillStyle = '#fff'; ctx.fillRect(r() * W, 0, 2, H); }
  if (r() < .05 * amt) { ctx.globalAlpha = .1; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); var hx = r() * W, hy = r() * H; ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx + 30, hy + 20, hx + 10 + 40 * r(), hy + 60); ctx.stroke(); }
  ctx.restore();
}
function drawFrame(ctx, edl, t, srcEl) {
  var f = fx(), s = shotAt(edl, t), sty = edl.sty, K = sty ? sty.k : 1;
  if (s !== f.lastShot) {
    // cambio de toma: guarda el último cuadro para la transición
    if (f.lastShot) { f.pctx.drawImage(f.base, 0, 0); f.hasPrev = true; }
    f.lastShot = s;
  }
  drawBase(f.bctx, edl, s, t, srcEl);
  var li = s ? t - s.outStart : 0, lo = s ? s.outEnd - t : 1, nx = s && s.idx != null ? edl.shots[s.idx + 1] : null;
  var tin = s && s.tr ? (s.trIn != null ? s.trIn : (s.trDur || .26)) : 0;
  var down = sty && sty.chroma && useFilter ? beatHit(edl.downs, t, .1) : 0;
  if (s && s.tr && li < tin && (TR_NEED_A.indexOf(s.tr) < 0 || f.hasPrev)) trIn(ctx, s.tr, li / tin, f.prev, f.base, s.idx + (edl.seed || 1));
  else if (nx && nx.tr && nx.trOut > 0 && lo < nx.trOut) trOut(ctx, nx.tr, clamp(1 - lo / nx.trOut, 0, 1), f.base);
  else if (down > .05) rgbSplit(ctx, f.base, 22 * down * K);  // aberración de color en el golpe fuerte
  else ctx.drawImage(f.base, 0, 0);
  // color de película del estilo
  if (f.tint && useFilter) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.drawImage(f.tint, 0, 0); ctx.restore(); }
  ctx.drawImage(f.vig, 0, 0);
  var gc = REVEAL_GLOW[(sty && sty.key) || 'viral'] || REVEAL_GLOW.viral;
  // destello de luz y brillo al revelar el resultado
  if (s && s.role === 'reveal') {
    var lt = t - s.outStart;
    if (lt < 1.4) {
      var a = Math.sin(clamp(lt / 1.4, 0, 1) * Math.PI) * .55, gx = W * (-.2 + 1.4 * lt / 1.4);
      var lg = ctx.createRadialGradient(gx, H * .35, 20, gx, H * .35, W * .9);
      lg.addColorStop(0, 'rgba(' + gc[0].join(',') + ',' + a + ')'); lg.addColorStop(.45, 'rgba(' + gc[1].join(',') + ',' + a * .45 + ')'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    var sp = (lt - .5) / 1.1;
    if (sp > 0 && sp < 1) {
      ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.translate(W * (-.4 + 1.8 * sp), 0); ctx.rotate(.35);
      var sg = ctx.createLinearGradient(-140, 0, 140, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(255,255,255,.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(-140, -H, 280, H * 3); ctx.restore();
    }
    if (sty && sty.sparkle && edl.revealFirst === s) sparkles(ctx, lt, edl.seed || 3, gc[0]);
  }
  if (s && s.flash) { var fa = .9 * (1 - (t - s.outStart) / .32); if (fa > 0) { ctx.fillStyle = 'rgba(255,248,235,' + fa + ')'; ctx.fillRect(0, 0, W, H); } }
  if (sty) {
    if (sty.leaks) leaks(ctx, t, sty.leaks * K, (edl.seed || 1) % 7, gc[1]);
    if (edl.rays && s && s.role === 'reveal') { var rl = t - s.outStart; lightRays(ctx, t, Math.min(1, rl / .6) * (rl < 3.6 ? 1 : Math.max(0, 1 - (rl - 3.6) / .8)) * Math.min(1.3, K), gc[0]); }
    if (edl.particles) particles(ctx, t, edl.particles, K, (edl.seed || 1) % 97);
    if (edl.speedAt) speedLines(ctx, t, beatHit(edl.speedAt, t, .4) * Math.min(1.2, K));
    if (sty.halftone && f.half && useFilter) { ctx.save(); ctx.globalAlpha = .18; ctx.globalCompositeOperation = 'multiply'; if (!f.hpat || f.hctx !== ctx) { f.hpat = ctx.createPattern(f.half, 'repeat'); f.hctx = ctx; } ctx.fillStyle = f.hpat; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (sty.beatFlash) { var bf = beatHit(edl.downs, t, .12) * sty.beatFlash * K; if (bf > .01) { ctx.fillStyle = 'rgba(255,250,240,' + bf + ')'; ctx.fillRect(0, 0, W, H); } }
    if (sty.dust) dust(ctx, t, sty.dust * K);
    if (sty.scan && f.scan) {
      ctx.save(); ctx.globalAlpha = sty.scan * Math.min(1.4, K); if (!f.spat || f.sctx2 !== ctx) { f.spat = ctx.createPattern(f.scan, 'repeat'); f.sctx2 = ctx; } ctx.fillStyle = f.spat; ctx.fillRect(0, 0, W, H);
      var by = (t * 380) % (H + 200) - 100; ctx.globalAlpha = .07 * K; ctx.fillStyle = '#fff'; ctx.fillRect(0, by, W, 70); ctx.restore();
    }
  }
  // grano
  ctx.save(); ctx.globalAlpha = sty ? Math.min(.16, sty.grain * (K > 1 ? 1.2 : K < 1 ? .8 : 1)) : .06; ctx.globalCompositeOperation = 'overlay';
  var gx2 = (Math.random() * 256) | 0, gy2 = (Math.random() * 256) | 0; ctx.translate(-gx2, -gy2);
  if (!f.gpat || f.gctx !== ctx) { f.gpat = ctx.createPattern(f.grain, 'repeat'); f.gctx = ctx; }
  ctx.fillStyle = f.gpat; ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
  // barras de cine
  if (sty && sty.bars) { var bh = 170 * easeOut(t / .7); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh); }
  drawOverlays(ctx, edl, t);
  // loop perfecto: el final se funde con el primer cuadro, así el reel se repite sin que se note el corte
  if (edl.loop && edl.T > 6) {
    if (t < .5 / FPS) { if (!edl._first) edl._first = mk(W, H); edl._first.getContext('2d').drawImage(ctx.canvas, 0, 0); }
    var la = (t - (edl.T - .42)) / .42; if (la > 0 && edl._first) { ctx.save(); ctx.globalAlpha = easeInOut(la); ctx.drawImage(edl._first, 0, 0); ctx.restore(); }
  }
}
var TR_NEED_A = ['dissolve', 'ink', 'iris', 'leak', 'slideL', 'slideU', 'blurdis'];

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
// ── Motor de texto: animaciones de entrada/salida y decoraciones por estilo ──
function easeOutBounce(x) { x = clamp(x, 0, 1); var n1 = 7.5625, d1 = 2.75; if (x < 1 / d1) return n1 * x * x; if (x < 2 / d1) { x -= 1.5 / d1; return n1 * x * x + .75; } if (x < 2.5 / d1) { x -= 2.25 / d1; return n1 * x * x + .9375; } x -= 2.625 / d1; return n1 * x * x + .984375; }
function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
// pincelada de tinta detrás de una palabra: se pinta de izquierda a derecha (estilo japonés)
function brushStroke(ctx, x, y, w, h, prog, color, seed) {
  prog = clamp(prog, 0, 1); if (prog <= 0) return;
  var ww = w * easeOut(prog), n = 12;
  ctx.save(); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y - h * .36);
  for (var i = 1; i <= n; i++) ctx.lineTo(x + ww * i / n, y - h * .44 + hash(seed + i) * h * .14 + (i / n) * h * .05);
  ctx.quadraticCurveTo(x + ww + h * .22, y - h * .05, x + ww + h * .06, y + h * .3);
  for (var j = n; j >= 0; j--) ctx.lineTo(x + ww * j / n, y + h * .42 - hash(seed + j + 40) * h * .16);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha *= .55; for (var k = 0; k < 5; k++) ctx.fillRect(x + ww + h * .02, y - h * .32 + k * h * .15, h * (.1 + .25 * hash(seed + k + 70)) * prog, Math.max(2, h * .035));
  ctx.restore();
}
// sello rojo japonés (hanko) con el kanji 彫 (tallar / tatuar)
function drawHanko(ctx, cx, cy, s, a, rot, ch) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(cx, cy); ctx.rotate(rot == null ? -.08 : rot); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#C8102E'; roundRect(ctx, -s / 2, -s / 2, s, s, s * .14); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,240,225,.92)'; ctx.lineWidth = Math.max(2, s * .045); roundRect(ctx, -s * .38, -s * .38, s * .76, s * .76, s * .07); ctx.stroke();
  ctx.fillStyle = '#fff3e6'; ctx.font = '900 ' + Math.round(s * .54) + 'px "Noto Serif JP", "Hiragino Mincho ProN", serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ch || '彫', 0, s * .04);
  ctx.restore();
}
// Bloque de texto animado palabra por palabra.
// opt.anim: pop | rise | fade | spread | type | stamp | glitch | flicker | bounce | brush
// opt.deco (palabras *clave*): box | red | brush | neon | underline | none   ·   opt.out: 1 visible → 0 salió
function drawAnimatedBlock(ctx, fit, fontFn, cy, lt, opt) {
  opt = opt || {};
  var anim = opt.anim || 'pop', deco = opt.deco || (opt.box === false ? 'none' : 'box'), emC = opt.em || GOLD, col = opt.color || '#fff', glow = opt.glow || emC;
  ctx.font = fontFn(fit.size); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  var lh = fit.size * (opt.lh || 1.04), top = cy - (fit.lines.length - 1) * lh / 2, sp = ctx.measureText(' ').width, k = 0;
  var stagger = opt.stagger != null ? opt.stagger : (anim === 'spread' || anim === 'stamp' || anim === 'flicker') ? 0 : anim === 'fade' ? .1 : .07;
  var ex = clamp(1 - (opt.out == null ? 1 : opt.out), 0, 1);
  var bA = 1, bS = 1, bR = 0, bx = 0, by = 0;
  if (anim === 'stamp') { var e = clamp(lt / .3, 0, 1); bS = 1 + 1.2 * Math.pow(1 - e, 3); bA = clamp(lt / .08, 0, 1); bR = -.05 * (1 - e); if (lt > .28 && lt < .55) { var sk = (1 - (lt - .28) / .27) * 12; bx = Math.sin(lt * 90) * sk; by = Math.cos(lt * 70) * sk; } }
  else if (anim === 'flicker') { var fl = [0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1]; bA = lt > .84 ? 1 : (fl[Math.floor(lt / .07)] ? 1 : .12); if (lt > 2 && hash(Math.floor(lt * 14)) < .04) bA = .4; }
  if (ex > 0) { bA *= 1 - easeIn(ex); if (anim === 'stamp' || anim === 'spread' || anim === 'flicker') bS *= 1 + .12 * ex; else by -= ex * fit.size * .3; }
  if (bA <= .001) return;
  ctx.save(); ctx.globalAlpha *= bA;
  if (bS !== 1 || bR || bx || by) { ctx.translate(W / 2 + bx, cy + by); if (bR) ctx.rotate(bR); ctx.scale(bS, bS); ctx.translate(-W / 2, -cy); }
  var spreadF = anim === 'spread' ? 1 + .42 * (1 - easeOut(lt / 1.1)) : 1, spreadA = anim === 'spread' ? easeInOut(clamp(lt / .8, 0, 1)) : 1;
  var typed = anim === 'type' ? lt * 24 : 1e9, chAcc = 0;
  var gl = anim === 'glitch' ? (lt < .32 ? 1 - lt / .32 : (hash(Math.floor(lt * 12) + 7) < .07 ? .7 : 0)) : 0;
  fit.lines.forEach(function (ln, i) {
    var x = W / 2 - ln.w / 2, y = top + i * lh;
    if (anim === 'rise') { ctx.save(); ctx.beginPath(); ctx.rect(0, y - lh * .7, W, lh * 1.4); ctx.clip(); }
    ln.t.forEach(function (tk) {
      var wt = lt - k * stagger; k++;
      var xc = x + tk.width / 2; x += tk.width + sp;
      if (anim === 'spread') xc = W / 2 + (xc - W / 2) * spreadF;
      var txt = tk.w;
      if (anim === 'type') { var left = typed - chAcc; chAcc += tk.w.length + 1; if (left <= 0) return; if (left < tk.w.length) txt = tk.w.slice(0, Math.ceil(left)); }
      if (wt < 0) return;
      var a = 1, sc = 1, dy = 0, dx = 0;
      if (anim === 'pop' || anim === 'brush') { a = clamp(wt / .12, 0, 1); sc = easeOutBack(clamp(wt / .28, 0, 1)) * .25 + .75; dy = (1 - easeOut(wt / .25)) * fit.size * .25; }
      else if (anim === 'rise') { a = clamp(wt / .14, 0, 1); dy = (1 - easeOut(wt / .42)) * lh * .95; }
      else if (anim === 'fade') { a = easeInOut(clamp(wt / .45, 0, 1)); sc = 1.06 - .06 * easeOut(wt / .6); dy = (1 - easeOut(wt / .6)) * 14; }
      else if (anim === 'spread') a = spreadA;
      else if (anim === 'bounce') { a = clamp(wt / .1, 0, 1); dy = -(1 - easeOutBounce(clamp(wt / .55, 0, 1))) * fit.size * 1.3; }
      else if (anim === 'glitch') { a = wt < .2 ? (hash(Math.floor(wt * 40) + k) < .5 ? .25 : 1) : 1; dx = gl ? (hash(Math.floor(lt * 30) + k * 3) - .5) * 44 * gl : 0; }
      if (a <= 0) return;
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(xc + dx, y + dy); if (sc !== 1) ctx.scale(sc, sc);
      var tw = txt === tk.w ? tk.width : ctx.measureText(txt).width, x0 = -tk.width / 2, s = fit.size;
      if (tk.em && (deco === 'box' || deco === 'red')) {
        var pad = s * .12; ctx.fillStyle = deco === 'red' ? (opt.em || RED) : emC; roundRect(ctx, x0 - pad, -s * .5, tw + pad * 2, s, s * .14); ctx.fill();
        ctx.shadowBlur = 0; ctx.fillStyle = deco === 'red' ? '#fff' : '#0a0a0a'; ctx.fillText(txt, x0, s * .03);
      } else if (tk.em && deco === 'brush') {
        brushStroke(ctx, x0 - s * .16, s * .02, tw + s * .32, s * 1.04, (wt - .06) / .32, emC, k * 13 + 5);
        ctx.shadowBlur = 0; ctx.fillStyle = '#fff8ee'; ctx.fillText(txt, x0, 0);
      } else if (deco === 'neon') {
        var gc = tk.em ? emC : glow; ctx.shadowColor = gc; ctx.shadowBlur = s * .38; ctx.lineWidth = Math.max(3, s * .05); ctx.strokeStyle = gc; ctx.strokeText(txt, x0, 0);
        ctx.fillStyle = tk.em ? '#ffe3ee' : '#ffffff'; ctx.fillText(txt, x0, 0); ctx.shadowBlur = s * .12; ctx.fillText(txt, x0, 0);
      } else {
        if (gl > .05) { ctx.save(); ctx.shadowBlur = 0; ctx.globalAlpha *= .85; ctx.fillStyle = 'rgba(255,0,60,.95)'; ctx.fillText(txt, x0 - 9 * gl - 3, 0); ctx.fillStyle = 'rgba(0,240,255,.95)'; ctx.fillText(txt, x0 + 9 * gl + 3, 0); ctx.restore(); }
        if (opt.stroke) { ctx.lineWidth = s * opt.stroke; ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.strokeText(txt, x0, 0); }
        ctx.fillStyle = tk.em ? emC : col; ctx.fillText(txt, x0, 0);
        if (tk.em && deco === 'underline') { var u = easeOut((wt - .15) / .4); if (u > 0) { ctx.shadowBlur = 0; ctx.fillStyle = emC; ctx.fillRect(x0, s * .5, tw * u, Math.max(4, s * .07)); } }
      }
      ctx.restore();
    });
    if (anim === 'rise') ctx.restore();
  });
  ctx.restore();
}
var BEBAS = FONTS.bebas, MONT = FONTS.mont, MONT8 = FONTS.mont8;
var fitCache = {};
function cachedFit(ctx, key, fn) { if (!fitCache[key]) fitCache[key] = fn(); return fitCache[key]; }
function blockSize(fit, lhMul) { return { w: Math.max.apply(null, fit.lines.map(function (l) { return l.w; })), h: fit.lines.length * fit.size * lhMul }; }
// líneas finas que se abren desde el centro (estilo cine)
function blockLines(ctx, fit, cy, lt, color, out) {
  var b = blockSize(fit, 1.06), g = easeOut((lt - .1) / 1), hw = (Math.min(W * .86, b.w) / 2 + 36) * g; if (hw <= 0) return;
  ctx.save(); ctx.globalAlpha *= out; ctx.shadowBlur = 0; ctx.fillStyle = color || GOLD;
  ctx.fillRect(W / 2 - hw, cy - b.h / 2 - 30, hw * 2, 3); ctx.fillRect(W / 2 - hw, cy + b.h / 2 + 26, hw * 2, 3);
  ctx.beginPath(); ctx.arc(W / 2 - hw, cy - b.h / 2 - 28.5, 5, 0, 7); ctx.arc(W / 2 + hw, cy - b.h / 2 - 28.5, 5, 0, 7); ctx.fill();
  ctx.restore();
}
// caja detrás de un texto (pastilla oscura, barra roja, sello o neón)
function textBox(ctx, cx, cy, bw, bh, deco, sty, lt, kind) {
  if (deco === 'none' || deco === 'underline') return;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 30;
  if (deco === 'neon') { ctx.fillStyle = 'rgba(8,6,16,.62)'; roundRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 26); ctx.fill(); ctx.shadowColor = sty.accent; ctx.shadowBlur = 26; ctx.strokeStyle = sty.accent; ctx.lineWidth = 4; ctx.stroke(); }
  else if (deco === 'comic') { ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 8; roundRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 40); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx - bw * .2, cy + bh / 2 - 4); ctx.lineTo(cx - bw * .28, cy + bh / 2 + 44); ctx.lineTo(cx - bw * .08, cy + bh / 2 - 4); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillRect(cx - bw * .21, cy + bh / 2 - 12, bw * .14, 10); }
  else { ctx.fillStyle = 'rgba(10,10,10,.78)'; roundRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, deco === 'redbar' ? 10 : 28); ctx.fill(); }
  ctx.shadowBlur = 0;
  if (deco === 'redbar' || kind === 'label') { ctx.fillStyle = deco === 'redbar' ? '#FF2A2A' : (sty.accent === '#ffffff' ? GOLD : sty.accent); roundRect(ctx, cx - bw / 2, cy - bh / 2, 12, bh, 6); ctx.fill(); }
  ctx.restore();
  if (deco === 'hanko') { var e = clamp((lt - .12) / .25, 0, 1); drawHanko(ctx, cx - bw / 2 + 6, cy - bh / 2 + 4, 74 * (1 + .8 * Math.pow(1 - e, 3)), e, -.14); }
}
function drawOverlays(ctx, edl, t) {
  var sty = edl.sty || styleOf(null), ends = edl.overlays.some(function (o) { return o.type === 'end' && t >= o.from && t <= o.to && LOGO.img; });
  edl.overlays.forEach(function (o) {
    if (o.type === 'subs') return drawSubs(ctx, o, t, sty);
    if (t < o.from || t > o.to) return;
    var lt = t - o.from, out = clamp((o.to - t) / .25, 0, 1);
    ctx.save();
    if (o.type === 'hook' || o.type === 'big') {
      var big = o.type === 'big', hs = sty.hook, fk = FONTS[hs.font] ? hs.font : 'bebas', FF = FONTS[fk], fz = FONT_FIT[fk];
      var f = cachedFit(ctx, (big ? 'b' : 'h') + fk + o.text, function () { return fitText(ctx, o.text, FF, Math.round(fz[0] * (big ? 1.25 : 1)), Math.round(fz[1] * (big ? 1.5 : 1)), W * .84, 3, fz[2]); });
      var cy = big ? H * .42 : H * (o.y || .2);
      if (hs.deco === 'line') blockLines(ctx, f, cy, lt, hs.em || sty.accent, out);
      if (sty.hanko && !big) { var bz = blockSize(f, 1.06), he = clamp((lt - .45) / .25, 0, 1); drawHanko(ctx, Math.min(W - 70, W / 2 + bz.w / 2 + 30), cy - bz.h / 2 - 20, 86 * (1 + .9 * Math.pow(1 - he, 3)), he * out, .12); }
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 26;
      drawAnimatedBlock(ctx, f, FF, cy, lt + (o.type === 'hook' && o.from < .1 ? .38 : .05), { anim: hs.anim, deco: hs.deco, em: hs.em || sty.accent, stroke: hs.deco === 'neon' ? 0 : (fk === 'montl' || fk === 'serif') ? .05 : .11, lh: 1.06, out: out, glow: sty.accent });
    } else if (o.type === 'pill' || o.type === 'label') {
      var ts = sty.text, tk2 = FONTS[ts.font] ? ts.font : 'mont8', TF = FONTS[tk2], txt = o.type === 'label' && !o.keep ? o.text.toUpperCase() : o.text;
      var deco = o.type === 'label' && (ts.deco === 'none' || ts.deco === 'underline') ? 'pill' : ts.deco;
      var fp = cachedFit(ctx, 'p' + tk2 + txt, function () { return fitText(ctx, txt, TF, tk2 === 'oswald' ? 66 : tk2 === 'montl' ? 58 : 56, 34, W * .76, 3, tk2 === 'oswald'); });
      ctx.font = TF(fp.size);
      var lh = fp.size * 1.22, bw = Math.max.apply(null, fp.lines.map(function (l) { return l.w; })) + 70, bh = fp.lines.length * lh + 44, cy2 = o.y ? H * o.y : o.type === 'label' ? H * .3 : H * .36;
      var e2 = easeOutBack(clamp(lt / .35, 0, 1)), sy = (1 - easeOut(lt / .3)) * 60;
      ctx.globalAlpha *= clamp(lt / .15, 0, 1) * out;
      if (deco !== 'none' && deco !== 'underline') { ctx.translate(W / 2, cy2 + sy); ctx.scale(.85 + .15 * e2, .85 + .15 * e2); ctx.translate(-W / 2, -cy2); }
      textBox(ctx, W / 2, cy2, bw, bh, deco, sty, lt, o.type);
      if (deco === 'none' || deco === 'underline') { ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 22; }
      drawAnimatedBlock(ctx, fp, TF, cy2, lt, { anim: ts.anim === 'glitch' ? 'glitch' : ts.anim, lh: 1.22, stagger: ts.anim === 'fade' ? .06 : .03, deco: deco === 'neon' ? 'neon' : 'none', em: deco === 'comic' ? '#CC0000' : sty.accent === '#ffffff' ? GOLD : sty.accent, glow: sty.accent, stroke: deco === 'none' ? .07 : 0, color: deco === 'comic' ? '#111' : undefined });
      if (o.type === 'label' && o.of > 1) {
        for (var i = 0; i < o.of; i++) { ctx.fillStyle = i < o.n ? (sty.accent === '#ffffff' ? GOLD : sty.accent) : 'rgba(255,255,255,.3)'; roundRect(ctx, W / 2 - o.of * 26 + i * 52 + 6, cy2 + bh / 2 + 22, 40, 8, 4); ctx.fill(); }
      }
    } else if (o.type === 'cta') {
      var cs = sty.cta, ck = FONTS[cs.font] ? cs.font : 'bebas', CF = FONTS[ck], cz = FONT_FIT[ck];
      var fc = cachedFit(ctx, 'c' + ck + o.text, function () { return fitText(ctx, o.text, CF, Math.round(cz[0] * .75), Math.round(cz[1] * 1.1), W * .8, 2, cz[2]); });
      var ccy = H * (sty.bars ? .22 : .2);
      if (cs.deco === 'line') blockLines(ctx, fc, ccy, lt, cs.em || sty.accent, out);
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 24;
      drawAnimatedBlock(ctx, fc, CF, ccy, lt, { anim: cs.anim, deco: cs.deco, em: cs.em || sty.accent, stroke: cs.deco === 'neon' ? 0 : .1, stagger: .05, out: out, glow: sty.accent });
      if (CFG.showHandle && CFG.handle && !ends) {
        ctx.shadowBlur = 0; ctx.globalAlpha *= clamp((lt - .3) / .25, 0, 1) * out; ctx.font = MONT8(48); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        var hw = ctx.measureText(CFG.handle).width + 48, hy = ccy + fc.lines.length * fc.size * .55 + 62;
        ctx.fillStyle = sty.accent === '#ffffff' ? GOLD : sty.accent; roundRect(ctx, W / 2 - hw / 2, hy - 38, hw, 76, 38); ctx.fill(); ctx.fillStyle = '#0a0a0a'; ctx.fillText(CFG.handle, W / 2, hy + 2);
      }
    } else if (TOOL_TYPES.indexOf(o.type) >= 0) {
      drawTool(ctx, o, t, lt, out, sty, edl);
    } else if (o.type === 'end') {
      drawEnd(ctx, lt, out, sty);
    } else if (o.type === 'mark' && CFG.showHandle && CFG.handle && !ends) {
      ctx.globalAlpha *= .6; ctx.font = MONT8(32); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 8; ctx.fillText(CFG.handle, W / 2, H * (sty.bars ? .87 : .815));
    } else if (o.type === 'logo' && LOGO.img && !ends) {
      var ls = 118, li = LOGO.img; ctx.globalAlpha *= .92 * clamp(lt / .4, 0, 1); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 14;
      ctx.drawImage(li, W - ls - 34, sty.bars ? 36 : 120, ls, ls * li.height / li.width);
    } else if (o.type === 'progress') {
      var pw = W * clamp(t / edl.T, 0, 1); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, 0, W, 9); ctx.fillStyle = sty.accent; ctx.fillRect(0, 0, pw, 9);
      ctx.shadowColor = sty.accent; ctx.shadowBlur = 16; ctx.fillRect(pw - 14, 0, 14, 9);
    }
    ctx.restore();
  });
}
// Tarjeta final: tu logo entra como sello, con brillo y tu usuario
function drawEnd(ctx, lt, out, sty) {
  var img = LOGO.img, cy = H * .68;
  ctx.save(); ctx.globalAlpha *= clamp(lt / .4, 0, 1) * out;
  var g = ctx.createLinearGradient(0, H * .48, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); ctx.fillStyle = g; ctx.fillRect(0, H * .48, W, H * .52);
  ctx.restore();
  if (!img) return;
  var e = clamp(lt / .34, 0, 1), s = 320 * (1 + 1.1 * Math.pow(1 - e, 3)) * (1 + .012 * Math.sin(lt * 3.2)), a = clamp(lt / .1, 0, 1) * out, ih = s * img.height / img.width;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(W / 2, cy); ctx.rotate(-.14 * Math.pow(1 - e, 2));
  var halo = ctx.createRadialGradient(0, 0, s * .3, 0, 0, s * .85); halo.addColorStop(0, hexA(sty.accent === '#ffffff' ? GOLD : sty.accent, .45)); halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.fillRect(-s, -s, s * 2, s * 2);
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30; ctx.drawImage(img, -s / 2, -ih / 2, s, ih); ctx.shadowBlur = 0;
  var sw = (lt - .45) / .6; // brillo que cruza el logo
  if (sw > 0 && sw < 1) { ctx.beginPath(); ctx.arc(0, 0, s * .5, 0, 7); ctx.clip(); ctx.globalCompositeOperation = 'overlay'; ctx.rotate(.5); var sg = ctx.createLinearGradient(-60, 0, 60, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(255,255,255,.85)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sg; ctx.translate(-s + 2 * s * sw, 0); ctx.fillRect(-60, -s, 120, s * 2); }
  ctx.restore();
  if (CFG.showHandle && CFG.handle) {
    var ha = clamp((lt - .35) / .3, 0, 1) * out; if (ha <= 0) return;
    ctx.save(); ctx.globalAlpha *= ha; ctx.font = MONT8(50); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var hw = ctx.measureText(CFG.handle).width + 56, hy = cy + 210 + (1 - easeOut(ha)) * 30;
    ctx.fillStyle = sty.accent === '#ffffff' ? GOLD : sty.accent; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 18; roundRect(ctx, W / 2 - hw / 2, hy - 40, hw, 80, 40); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = '#0a0a0a'; ctx.fillText(CFG.handle, W / 2, hy + 2); ctx.restore();
  }
}
var TOOL_TYPES = ['counter', 'loc', 'comment', 'question', 'circle', 'slider', 'countdown', 'part', 'title', 'ablabel', 'split'];
function hexA(hex, a) { var h = String(hex).replace('#', ''); if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join(''); var n = parseInt(h, 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }

// ── Subtítulos (karaoke, palabra grande, caja blanca, limpio, neón) ──
var SHORT_W = /^(y|o|a|e|u|de|la|el|en|un|lo|le|se|me|te|mi|tu|su|al|es|que|con|por|los|las|del|una|para|ya|no|si|sí|muy|más)$/i;
function cleanW(w) { return String(w || '').replace(/\*/g, ''); }
function subGroups(words, max) {
  max = max || 3; var g = [], cur = [];
  words.forEach(function (w, i) {
    cur.push(w);
    var endP = /[.,!?;:…]$/.test(w.w), next = words[i + 1];
    if (cur.length >= max || endP || (cur.length >= 2 && w.w.length > 7 && max <= 3) || !next || next.start - w.end > .35) { g.push(cur); cur = []; }
  });
  return g;
}
// palabra por palabra: las palabras cortas («de», «la», «y») se juntan con la siguiente
function wordGroups(words) {
  var g = [], cur = [];
  words.forEach(function (w, i) { cur.push(w); var next = words[i + 1]; if (!(SHORT_W.test(cleanW(w.w).replace(/[^\wáéíóúñü]/gi, '')) && next && cur.length < 2 && next.start - w.end < .3)) { g.push(cur); cur = []; } });
  if (cur.length) g.push(cur);
  return g;
}
var SUB_KEYS = {};
function keyNorm(w) { return cleanW(w).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]/g, ''); }
function isKey(w) { var c = cleanW(w).replace(/[^\wáéíóúñü]/gi, ''); return /\*/.test(w) || /\d/.test(c) || SUB_KEYS[keyNorm(w)] || (c.length >= 8 && !Object.keys(SUB_KEYS).length) || /!$/.test(w); }
// palabras que importan (el diseño, la zona, horas, colores) → se pintan de color en los subtítulos
function buildSubKeys(plan) {
  SUB_KEYS = {}; var src = [S.desc, S.vision && S.vision.desc, S.vision && S.vision.zona, S.vision && S.vision.colores, (String(plan && plan.hook || '').match(/\*([^*]+)\*/g) || []).join(' ')].join(' ');
  src.split(/[\s,.;:()]+/).forEach(function (w) { var k = keyNorm(w); if (k.length >= 3 && !SHORT_W.test(k) && !/^(para|con|sobre|entre|este|esta|todo|toda|muy|como|desde|hasta)$/.test(k)) SUB_KEYS[k] = 1; });
  ['horas', 'hora', 'sesion', 'sesiones', 'color', 'colores', 'primer', 'primera', 'agenda', 'diseno', 'significa', 'dolor'].forEach(function (k) { SUB_KEYS[k] = 1; });
}
function drawSubs(ctx, o, t, sty) {
  var mode = o.mode || 'karaoke';
  if (!o.groups) o.groups = mode === 'word' ? wordGroups(o.words) : subGroups(o.words, mode === 'clean' ? 5 : mode === 'box' ? 3 : 3);
  var tt = t - o.offset, grp = null, gi = 0;
  for (var i = 0; i < o.groups.length; i++) {
    var G = o.groups[i], a = G[0].start, nx = o.groups[i + 1], b = Math.max(G[G.length - 1].end + .12, nx ? Math.min(nx[0].start - .02, G[G.length - 1].end + .4) : G[G.length - 1].end + .3);
    if (tt >= a - .04 && tt <= b) { grp = G; gi = i; break; }
  }
  if (!grp) return;
  var hi = o.color || sty.subColor || GOLD, ga = tt - grp[0].start;
  ctx.save(); ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  if (mode === 'word') {
    var txt = grp.map(function (w) { return cleanW(w.w); }).join(' ').toUpperCase(), key = grp.some(function (w) { return isKey(w.w); });
    var f = cachedFit(ctx, 'sw' + txt, function () { return fitText(ctx, txt, FONTS.anton, 150, 80, W * .86, 2, false); });
    var pop = .78 + .22 * easeOutBack(clamp(ga / .15, 0, 1)), cy = H * (o.y || .62), rot = (gi % 2 ? 1 : -1) * .025;
    ctx.translate(W / 2, cy); ctx.rotate(rot); ctx.scale(pop, pop); ctx.translate(-W / 2, -cy);
    ctx.font = FONTS.anton(f.size); ctx.textAlign = 'center'; var lh = f.size * 1.02, top = cy - (f.lines.length - 1) * lh / 2;
    f.lines.forEach(function (ln, li) {
      var s = ln.t.map(function (x) { return x.w; }).join(' '), y = top + li * lh;
      ctx.lineWidth = f.size * .2; ctx.strokeStyle = '#000'; ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 18; ctx.strokeText(s, W / 2, y); ctx.shadowBlur = 0;
      ctx.fillStyle = key ? hi : '#fff'; ctx.fillText(s, W / 2, y);
    });
  } else if (mode === 'box') {
    var text = grp.map(function (w) { return cleanW(w.w); }).join(' '), fb = cachedFit(ctx, 'sb' + text, function () { return fitText(ctx, text, FONTS.mont8, 64, 44, W * .78, 2, false); });
    ctx.font = FONTS.mont8(fb.size); var lhb = fb.size * 1.3, bw = Math.max.apply(null, fb.lines.map(function (l) { return l.w; })) + 64, bh = fb.lines.length * lhb + 34, cyb = H * (o.y || .66), spb = ctx.measureText(' ').width, wi = 0;
    var pb = .9 + .1 * easeOutBack(clamp(ga / .14, 0, 1)); ctx.translate(W / 2, cyb); ctx.scale(pb, pb); ctx.translate(-W / 2, -cyb);
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.fillStyle = '#fff'; roundRect(ctx, W / 2 - bw / 2, cyb - bh / 2, bw, bh, 22); ctx.fill(); ctx.shadowBlur = 0;
    var topb = cyb - (fb.lines.length - 1) * lhb / 2;
    fb.lines.forEach(function (ln, li) {
      var x = W / 2 - ln.w / 2, y = topb + li * lhb;
      ln.t.forEach(function (tk) {
        var w = grp[wi++] || grp[grp.length - 1], on = tt >= w.start && tt < w.end + .06;
        if (on) { ctx.fillStyle = hi === '#ffffff' ? GOLD : hi; roundRect(ctx, x - 10, y - fb.size * .62, tk.width + 20, fb.size * 1.24, 12); ctx.fill(); }
        ctx.fillStyle = on ? '#fff' : SUB_KEYS[keyNorm(w.w)] ? '#B3001B' : '#111'; ctx.textAlign = 'left'; ctx.fillText(tk.w, x, y + 2); x += tk.width + spb;
      });
    });
  } else {
    var clean = mode === 'clean', FN = clean ? FONTS.montl : FONTS.mont, text2 = grp.map(function (w) { return cleanW(w.w); }).join(' ');
    text2 = clean ? text2 : text2.toUpperCase();
    var fk = cachedFit(ctx, 's' + mode + text2, function () { return fitText(ctx, text2, FN, clean ? 62 : 90, clean ? 44 : 58, W * (clean ? .8 : .78), 2, false); });
    ctx.font = FN(fk.size);
    var lhk = fk.size * (clean ? 1.25 : 1.14), cyk = H * (o.y || (clean ? .76 : .63)), topk = cyk - (fk.lines.length - 1) * lhk / 2, spk = ctx.measureText(' ').width + (clean ? 0 : fk.size * .16), wk = 0;
    if (clean) ctx.globalAlpha *= clamp(ga / .14, 0, 1);
    else { var popk = .86 + .14 * easeOutBack(clamp(ga / .16, 0, 1)); ctx.translate(W / 2, cyk); ctx.scale(popk, popk); ctx.translate(-W / 2, -cyk); }
    fk.lines.forEach(function (ln, li) {
      var x = W / 2 - (ln.w + (clean ? 0 : (ln.t.length - 1) * fk.size * .16)) / 2, y = topk + li * lhk;
      ln.t.forEach(function (tk) {
        var w = grp[wk++] || grp[grp.length - 1], on = tt >= w.start && tt < w.end + .06, ws = on && !clean ? 1 + .12 * (1 - easeOut((tt - w.start) / .18)) : 1;
        ctx.save(); ctx.translate(x + tk.width / 2, y); ctx.scale(ws, ws);
        var kw = !on && SUB_KEYS[keyNorm(w.w)];
        if (clean) { ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 16; ctx.fillStyle = on ? (sty.accent === '#ffffff' ? '#fff' : sty.accent) : kw ? (sty.accent === '#ffffff' ? GOLD : sty.accent) : 'rgba(255,255,255,.92)'; ctx.fillText(tk.w, -tk.width / 2, 0); }
        else if (mode === 'neon') { ctx.lineWidth = fk.size * .2; ctx.strokeStyle = '#000'; ctx.strokeText(tk.w, -tk.width / 2, 0); if (on) { ctx.shadowColor = hi; ctx.shadowBlur = 30; } ctx.fillStyle = on ? hi : '#fff'; ctx.fillText(tk.w, -tk.width / 2, 0); }
        else { ctx.lineWidth = fk.size * .22; ctx.strokeStyle = '#000'; ctx.strokeText(tk.w, -tk.width / 2, 0); ctx.fillStyle = on ? hi : kw ? (hi === GOLD ? '#FFE9B0' : hi) : '#fff'; if (kw) ctx.globalAlpha *= .92; ctx.fillText(tk.w, -tk.width / 2, 0); }
        ctx.restore(); x += tk.width + spk;
      });
    });
  }
  ctx.restore();
  // emojis automáticos: saltan junto a la palabra clave que se está diciendo
  if (o.emojis) for (var ei = 0; ei < grp.length; ei++) { var emj = emojiFor(grp[ei].w); if (emj && tt >= grp[ei].start - .05) { drawEmoji(ctx, emj, W / 2 + (gi % 2 ? 300 : -300), H * (o.y || (mode === 'clean' ? .76 : mode === 'box' ? .66 : .62)) - 150, 130, tt - grp[ei].start + .05); break; } }
}
function shotAt(edl, t) { var s = edl.shots; for (var i = 0; i < s.length; i++) if (t < s[i].outEnd) return s[i]; return s[s.length - 1]; }

/* ═══════════════════════ 5 · AUDIO: voz, beat y mezcla ═══════════════════════ */
var decodeCtx = null;
function decode(ab) {
  if (!decodeCtx) decodeCtx = new OfflineAudioContext(1, 1, SR);
  return new Promise(function (res, rej) { var pr = decodeCtx.decodeAudioData(ab.slice(0), res, rej); if (pr && pr.catch) pr.catch(function () {}); });
}
// Voz gratis que corre DENTRO del celular (Piper, español de México). Sin cuentas ni ventanas.
// La primera vez descarga la voz (~60 MB) y queda guardada en el teléfono.
// ── VOZ ──
// 1) Voz NATURAL gratis: Gemini TTS (con tu llave gratis de Google AI Studio, sin ventanas).
// 2) ElevenLabs con tu llave.  3) Voz básica dentro del celular (Piper), sin internet después de la 1a vez.
var GEM_VOICES = { hombre: 'Puck', mujer: 'Zephyr' };
function geminiKey() {
  if (CFG.geminiKey) return CFG.geminiKey;
  try { return INKAI.active() === 'gemini' ? INKAI.getCfg().keys.gemini || '' : ''; } catch (e) { return ''; }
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
  // en el servidor (Taller de Éxito y Reels en la nube) la voz la hace el servidor: ElevenLabs / Gemini con dirección de actor / Edge
  if (typeof window.__NARRATE === 'function') list.push({ id: 'server', name: 'Voz natural (servidor)', full: true, fn: function (tx) {
    return window.__NARRATE(tx, CFG.genero || 'hombre').then(function (r) { if (!r || !r.b64) throw new Error((r && r.err) || 'El servidor no hizo la voz'); var bin = atob(r.b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { ab: u.buffer, words: r.words || [], engine: r.engine }; });
  } });
  if (geminiKey()) list.push({ id: 'gemini', name: 'Voz natural (Gemini)', whole: true, fn: geminiTTS });
  if (CFG.elevenKey && CFG.elevenVoice) list.unshift({ id: 'clon', name: 'Tu voz clonada', fn: function (tx) { return elevenDirect(tx, CFG.elevenVoice.trim()); } }); // tu propia voz va primero
  else if (CFG.elevenKey) list.push({ id: 'mine', name: 'ElevenLabs', fn: function (tx) { return elevenDirect(tx, v.eleven); } });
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
// Afina el tiempo de cada palabra: mueve cada frontera al punto más callado cercano (entre sílabas/palabras)
// para que los subtítulos se iluminen justo cuando suena la palabra.
function refineWords(buf, words) {
  if (!buf || !words || words.length < 2) return words;
  var d = buf.getChannelData(0), sr = buf.sampleRate, hop = Math.floor(sr * .01), n = Math.floor(d.length / hop), en = new Float32Array(n);
  for (var i = 0; i < n; i++) { var s2 = 0, o = i * hop; for (var k = 0; k < hop; k++) { var x = d[o + k] || 0; s2 += x * x; } en[i] = s2; }
  for (var j = 1; j < n - 1; j++) en[j] = (en[j - 1] + en[j] * 2 + en[j + 1]) / 4;
  var out = words.map(function (w) { return { w: w.w, start: w.start, end: w.end }; });
  for (var b = 0; b < out.length - 1; b++) {
    var A = out[b], B = out[b + 1], mid = (A.end + B.start) / 2, win = Math.min(.14, (A.end - A.start) * .45, (B.end - B.start) * .45);
    var lo = Math.max(0, Math.floor((mid - win) * 100)), hi = Math.min(n - 1, Math.ceil((mid + win) * 100)), best = Math.round(mid * 100), bv = Infinity;
    for (var f = lo; f <= hi; f++) { var pen = en[f] * (1 + Math.abs(f / 100 - mid) * 3); if (pen < bv) { bv = pen; best = f; } }
    var tb = best / 100;
    if (tb > A.start + .06 && tb < B.end - .06) { A.end = Math.min(A.end + (tb - mid), tb - .01); if (A.end < A.start + .05) A.end = A.start + .05; B.start = tb; }
  }
  for (var q = 0; q < out.length; q++) if (out[q].end <= out[q].start) out[q].end = out[q].start + .08;
  return out;
}
// Pule la narración para que suene humana: sin relleno, frases cortas y cierre que pide comentar
function tightenScript(text) {
  var t = String(text || '').replace(/\s+/g, ' ').trim(); if (!t) return t;
  t = t.replace(/\b(realmente|básicamente|literalmente|obviamente|definitivamente|simplemente|sinceramente)\b,?\s*/gi, '').replace(/\s+([,.!?])/g, '$1');
  var sents = t.match(/[^.!?…]+[.!?…]*/g) || [t], out = [];
  function split(x) {
    x = x.trim(); if (!x) return; var w = x.split(/\s+/);
    if (w.length > 12) { // frase larga: se parte en la coma o en «y / pero / porque» más cercana a la mitad
      var mid = Math.floor(w.length / 2), cut = -1, bd = 99;
      for (var i = 3; i < w.length - 3; i++) { var ok = /,$/.test(w[i]) || /^(y|pero|porque|así|entonces)$/i.test(w[i + 1] || ''); if (ok && Math.abs(i - mid) < bd) { bd = Math.abs(i - mid); cut = i; } }
      if (cut > 0) { var a = w.slice(0, cut + 1).join(' ').replace(/[,;:]?$/, '.'), b = w.slice(cut + 1).join(' ').replace(/^(y|pero|entonces)\s+/i, ''); split(a); split(b.charAt(0).toUpperCase() + b.slice(1)); return; }
    }
    out.push(x);
  }
  sents.forEach(split);
  t = out.join(' ');
  if (!/coment|¿[^?]*\?\s*[^?]*$/i.test(out.slice(-2).join(' '))) t += ' ¿Tú te lo harías? Déjamelo en comentarios.';
  return t;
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
      if (chain[c].full) {
        if (onp) onp('Grabando la voz natural…');
        var fr = await withTimeout(chain[c].fn(text), 180000, 'La voz tardó demasiado'), fb = await decode(fr.ab);
        return { buffer: fb, words: fr.words && fr.words.length ? fr.words : refineWords(fb, alignWhole(fb, text)), engine: fr.engine || chain[c].name, dur: fb.duration };
      }
      if (chain[c].whole) {
        if (onp) onp('Grabando la voz natural…');
        var wab = await withTimeout(chain[c].fn(text), 90000, 'La voz tardó demasiado');
        var wb = await decode(wab);
        return { buffer: wb, words: refineWords(wb, alignWhole(wb, text)), engine: chain[c].name, dur: wb.duration };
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
        var ws = x.words || (function () { var bd = speechBounds(x.buf); return refineWords(x.buf, estimateWords(x.text, bd.a, bd.b)); })();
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
var BEAT_STYLES = { taiko: 'Taiko japonés', phonk: 'Phonk', trap: 'Trap japonés', lofi: 'Lo-fi', drill: 'Drill oscuro', dembow: 'Dembow', epico: 'Épico cinematográfico' };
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
    var mn0 = mel[(b * 2) % 16];
    if (style === 'dembow') {
      // dembow: bombo en cada tiempo y la tarola «chick» a destiempo
      kick(t, intro ? .5 : .78); if (!intro) { snare(t + bi * .75, .36); if (inBar % 2 === 1) snare(t + bi * .5, .3); }
      hat(t + bi / 2, .07); if (!intro) hat(t + bi * .25, .04);
      if (inBar === 0) b808(t, root * (prog[bar % 4] ? Math.pow(2, prog[bar % 4] / 12) : 1), bi * 1.8, intro ? .35 : .55);
      if (mn0 && b % 2 === 0 && !intro) pluck(t, mn0, .07);
      continue;
    }
    if (style === 'epico') {
      // épico: acordes graves largos, tambores grandes y golpe
      if (inBar === 0) { keys(t, chords[bar % 4].map(function (f) { return f / 2; }), bi * 3.9, intro ? .05 : .085); b808(t, root, bi * 3, .42); }
      if (!intro && (inBar === 0 || inBar === 2)) { kick(t, .8); nz(t, 'lowpass', 380, .7, .32); }
      if (!intro && inBar === 2) snare(t, .42);
      if (afterR && inBar % 2 === 1) hat(t, .06);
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
    } else if (x.type === 'swish') {
      // pincel de tinta: ruido suave que barre (estilo japonés)
      var d7 = x.d || .6, s7 = oc.createBufferSource(), f7 = oc.createBiquadFilter(), g7 = oc.createGain(); s7.buffer = nb; f7.type = 'bandpass'; f7.Q.value = .9;
      f7.frequency.setValueAtTime(700, t); f7.frequency.exponentialRampToValueAtTime(2600, t + d7 * .4); f7.frequency.exponentialRampToValueAtTime(500, t + d7);
      g7.gain.setValueAtTime(.0001, t); g7.gain.exponentialRampToValueAtTime(.5, t + d7 * .3); g7.gain.exponentialRampToValueAtTime(.0001, t + d7);
      s7.connect(f7); f7.connect(g7); g7.connect(out); s7.start(t, Math.random()); s7.stop(t + d7 + .05);
      var o7 = oc.createOscillator(), og7 = oc.createGain(); o7.type = 'sine'; o7.frequency.setValueAtTime(70, t + d7 * .35); o7.frequency.exponentialRampToValueAtTime(40, t + d7 + .3);
      og7.gain.setValueAtTime(.0001, t + d7 * .35); og7.gain.exponentialRampToValueAtTime(.45, t + d7 * .42); og7.gain.exponentialRampToValueAtTime(.001, t + d7 + .4); o7.connect(og7); og7.connect(out); o7.start(t + d7 * .35); o7.stop(t + d7 + .45);
    } else if (x.type === 'swell') {
      // subida suave de aire (transiciones de luz y desenfoque)
      var d8 = x.d || .7, s8 = oc.createBufferSource(), f8 = oc.createBiquadFilter(), g8 = oc.createGain(); s8.buffer = nb; f8.type = 'lowpass'; f8.frequency.setValueAtTime(600, t); f8.frequency.exponentialRampToValueAtTime(5000, t + d8 * .7);
      g8.gain.setValueAtTime(.0001, t); g8.gain.exponentialRampToValueAtTime(.28, t + d8 * .7); g8.gain.exponentialRampToValueAtTime(.0001, t + d8);
      s8.connect(f8); f8.connect(g8); g8.connect(out); s8.start(t, Math.random()); s8.stop(t + d8 + .05);
    } else if (x.type === 'bits') {
      // pitidos digitales (pixelado)
      for (var b9 = 0; b9 < 5; b9++) { var tb = t + b9 * (x.d || .3) / 5, o9 = oc.createOscillator(), g9 = oc.createGain(); o9.type = 'square'; o9.frequency.value = 400 + 900 * ((b9 * 37) % 7) / 7; g9.gain.setValueAtTime(.08, tb); g9.gain.exponentialRampToValueAtTime(.001, tb + .05); o9.connect(g9); g9.connect(out); o9.start(tb); o9.stop(tb + .06); }
    } else if (x.type === 'thud' || x.type === 'stamp') {
      // golpe seco (sello, texto grande, sacudida)
      var v10 = x.v || (x.type === 'stamp' ? .9 : .6), o10 = oc.createOscillator(), g10 = oc.createGain(); o10.type = 'sine'; o10.frequency.setValueAtTime(150, t); o10.frequency.exponentialRampToValueAtTime(45, t + .18);
      g10.gain.setValueAtTime(v10, t); g10.gain.exponentialRampToValueAtTime(.001, t + .4); o10.connect(g10); g10.connect(out); o10.start(t); o10.stop(t + .45);
      var s10 = oc.createBufferSource(), f10 = oc.createBiquadFilter(), gn = oc.createGain(); s10.buffer = nb; f10.type = 'lowpass'; f10.frequency.value = x.type === 'stamp' ? 2200 : 1200;
      gn.gain.setValueAtTime(.45 * v10, t); gn.gain.exponentialRampToValueAtTime(.001, t + .12); s10.connect(f10); f10.connect(gn); gn.connect(out); s10.start(t, Math.random()); s10.stop(t + .15);
    } else if (x.type === 'beep') {
      // bip de cuenta regresiva
      var o13 = oc.createOscillator(), g13 = oc.createGain(); o13.type = 'square'; o13.frequency.value = (x.v || 1) > 1 ? 1320 : 880; g13.gain.setValueAtTime(.0001, t); g13.gain.exponentialRampToValueAtTime(.12, t + .01); g13.gain.exponentialRampToValueAtTime(.0001, t + .18); o13.connect(g13); g13.connect(out); o13.start(t); o13.stop(t + .2);
    } else if (x.type === 'pop') {
      // pop corto cuando entra un texto
      var o11 = oc.createOscillator(), g11 = oc.createGain(); o11.type = 'sine'; o11.frequency.setValueAtTime(900, t); o11.frequency.exponentialRampToValueAtTime(280, t + .07);
      g11.gain.setValueAtTime(.0001, t); g11.gain.exponentialRampToValueAtTime(.32 * (x.v || 1), t + .006); g11.gain.exponentialRampToValueAtTime(.001, t + .11); o11.connect(g11); g11.connect(out); o11.start(t); o11.stop(t + .13);
    } else if (x.type === 'chime') {
      // brillo (campanita) al revelar el tatuaje
      [1318.5, 1975.5, 2637].forEach(function (fq, i) { var tc = t + i * .07, o12 = oc.createOscillator(), g12 = oc.createGain(); o12.type = 'sine'; o12.frequency.value = fq; g12.gain.setValueAtTime(.0001, tc); g12.gain.exponentialRampToValueAtTime(.09, tc + .01); g12.gain.exponentialRampToValueAtTime(.0001, tc + 1.1); o12.connect(g12); g12.connect(out); o12.start(tc); o12.stop(tc + 1.15); });
    }
  });
}
// tramos donde la voz está hablando (para bajar la música solo ahí)
function speechRegions(words, off, dur) {
  if (!words || !words.length) return [[off, off + dur]];
  var R0 = [], a = words[0].start, b = words[0].end;
  for (var i = 1; i < words.length; i++) { if (words[i].start - b > .6) { R0.push([a + off, b + off]); a = words[i].start; } b = Math.max(b, words[i].end); }
  R0.push([a + off, b + off]); return R0;
}
async function buildAudio(o) {
  // o: {T, voice, voiceStart, music:{buffer,offset}, beat:{bpm,R,hookEnd}}
  if (!o.voice && !o.music && !o.beat && !(o.sfx && o.sfx.length) && !(o.ambient && o.ambient.list.length)) return null;
  var oc = new OfflineAudioContext(2, Math.ceil(o.T * SR), SR);
  var comp = oc.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 3.5; comp.attack.value = .005; comp.release.value = .2;
  var master = oc.createGain(); master.gain.value = .8; comp.connect(master); master.connect(oc.destination);
  var bed = oc.createGain(); bed.connect(comp);
  var duck = o.voice ? .2 : 1, mid = .5;
  var fadeAt = Math.max(0, o.T - 1.3), endLevel = 1, vs0 = o.voiceStart || 0;
  bed.gain.setValueAtTime(1, 0);
  if (o.voice) {
    // la música baja mientras hablas y sube un poco en las pausas largas (como un editor pro)
    var regs = speechRegions(o.voice.words, vs0, o.voice.dur), lastEnd = 0;
    regs.forEach(function (rg, i) {
      var a = Math.max(0, rg[0] - .12), b = rg[1];
      if (i === 0) { bed.gain.setValueAtTime(a > .3 ? 1 : duck, 0); if (a > .3) { bed.gain.setValueAtTime(1, a - .1); bed.gain.linearRampToValueAtTime(duck, a); } }
      else { bed.gain.setValueAtTime(duck, lastEnd + .1); bed.gain.linearRampToValueAtTime(mid, lastEnd + .3); bed.gain.setValueAtTime(mid, a - .12); bed.gain.linearRampToValueAtTime(duck, a); }
      lastEnd = b;
    });
    if (lastEnd + .45 < fadeAt) { bed.gain.setValueAtTime(duck, lastEnd + .05); bed.gain.linearRampToValueAtTime(1, lastEnd + .45); } else endLevel = duck;
  }
  bed.gain.setValueAtTime(endLevel, fadeAt); bed.gain.linearRampToValueAtTime(0.0001, o.T);
  if (o.music) {
    var ms = oc.createBufferSource(), mg = oc.createGain(); ms.buffer = o.music.buffer; mg.gain.setValueAtTime(0, 0); mg.gain.linearRampToValueAtTime(.9, .06);
    ms.connect(mg); mg.connect(bed); ms.start(0, o.music.offset || 0);
  }
  if (o.beat) makeBeat(oc, bed, o.beat.bpm, o.T, o.beat.R, o.beat.hookEnd, o.beat.style);
  if (o.sfx && o.sfx.length) makeSfx(oc, comp, o.sfx);
  if (o.ambient && o.ambient.list.length) {
    // sonido real de los clips (la máquina de tatuar) muy bajito debajo de todo: se siente auténtico
    var ab = oc.createGain(), ahp = oc.createBiquadFilter(), alp = oc.createBiquadFilter(); ab.gain.value = o.ambient.level; ahp.type = 'highpass'; ahp.frequency.value = 110; alp.type = 'lowpass'; alp.frequency.value = 9000;
    ab.connect(ahp); ahp.connect(alp); alp.connect(comp);
    o.ambient.list.forEach(function (a) {
      var src = oc.createBufferSource(), g = oc.createGain(), d = Math.min(a.dur, o.T - a.at); if (d <= .05) return;
      src.buffer = a.buf; src.playbackRate.value = a.rate; g.gain.setValueAtTime(0, a.at); g.gain.linearRampToValueAtTime(1, a.at + .05); g.gain.setValueAtTime(1, a.at + d - .06); g.gain.linearRampToValueAtTime(0, a.at + d);
      src.connect(g); g.connect(ab); src.start(a.at, Math.min(a.off, Math.max(0, a.buf.duration - .1)), d * a.rate + .05);
    });
  }
  if (o.voice) {
    // voz de locutor: quita rumble y "lodo", agrega presencia y brillo, y la empareja con un compresor propio
    var vs = oc.createBufferSource(), hp = oc.createBiquadFilter(), mud = oc.createBiquadFilter(), pres = oc.createBiquadFilter(), air = oc.createBiquadFilter(), vc = oc.createDynamicsCompressor(), vg = oc.createGain();
    vs.buffer = o.voice.buffer; hp.type = 'highpass'; hp.frequency.value = 85;
    mud.type = 'peaking'; mud.frequency.value = 280; mud.Q.value = 1; mud.gain.value = -2.5;
    pres.type = 'peaking'; pres.frequency.value = 3200; pres.Q.value = .9; pres.gain.value = 3;
    air.type = 'highshelf'; air.frequency.value = 9000; air.gain.value = 2;
    vc.threshold.value = -22; vc.knee.value = 6; vc.ratio.value = 3; vc.attack.value = .004; vc.release.value = .15; vg.gain.value = 1.3;
    vs.connect(hp); hp.connect(mud); mud.connect(pres); pres.connect(air); air.connect(vc); vc.connect(vg); vg.connect(comp); vs.start(vs0);
  }
  var out = await oc.startRendering();
  if (o.voice || o.music || o.beat) normalize(out); else if (o.ambient && o.ambient.list.length) normalize(out, 1); // solo el sonido real: sin subirlo de más
  return out;
}
// volumen parejo y fuerte como en las apps (≈ -14 LUFS), sin saturar: sube el nivel y limita suave los picos
function normalize(buf, maxG) {
  var ch = [], n = buf.length, sum = 0, cnt = 0;
  for (var c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
  for (var i = 0; i < n; i += 4) { for (var k = 0; k < ch.length; k++) { var x = ch[k][i]; sum += x * x; cnt++; } }
  var rms = Math.sqrt(sum / Math.max(1, cnt)); if (rms < 1e-4) return;
  var g = clamp(.2 / rms, .6, maxG || 3.2), th = .82, kn = 1 - th;
  for (var c2 = 0; c2 < ch.length; c2++) { var d = ch[c2]; for (var j = 0; j < n; j++) { var y = d[j] * g, ay = Math.abs(y); if (ay > th) y = (y < 0 ? -1 : 1) * (th + kn * Math.tanh((ay - th) / kn)); d[j] = y; } }
}

/* ═══════════════════════ 6 · RENDER → MP4 (WebCodecs) ═══════════════════════ */
async function pickVideoConfig(fps) {
  fps = fps || FPS;
  if (typeof VideoEncoder === 'undefined') throw new Error('Tu navegador no puede crear video. Abre INKBOT en Chrome actualizado.');
  // H.264 High con buen bitrate (Instagram recomprime menos lo que llega bien hecho); a 60 fps, nivel 4.2 y más bitrate
  var opts = fps > 30 ? [['avc1.64002A', 16e6], ['avc1.4D402A', 14e6], ['avc1.640033', 16e6], ['avc1.42E02A', 12e6]] : [['avc1.640028', 10e6], ['avc1.4D0028', 8e6], ['avc1.42C028', 6e6], ['avc1.42E028', 6e6]];
  for (var i = 0; i < opts.length; i++) {
    var c = { codec: opts[i][0], width: W, height: H, bitrate: opts[i][1], framerate: fps, avc: { format: 'avc' }, latencyMode: 'quality', bitrateMode: 'variable' };
    try { var s = await VideoEncoder.isConfigSupported(c); if (s.supported) return c; } catch (e) {}
    try { delete c.bitrateMode; var s2 = await VideoEncoder.isConfigSupported(c); if (s2.supported) return c; } catch (e) {}
  }
  throw new Error('Este celular no permite crear video H.264 desde el navegador.');
}
async function pickAudioConfig() {
  if (typeof AudioEncoder === 'undefined') return null;
  var opts = [{ codec: 'mp4a.40.2', mux: 'aac' }, { codec: 'opus', mux: 'opus' }];
  for (var i = 0; i < opts.length; i++) {
    var c = { codec: opts[i].codec, sampleRate: SR, numberOfChannels: 2, bitrate: 192000 };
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
  FPS = edl.fps || 30;
  var vcfg = await pickVideoConfig(), acfg = audioBuf ? await pickAudioConfig() : null, warn = '';
  if (audioBuf && !acfg) warn = 'Tu navegador no pudo meter el audio: el video salió sin sonido.';
  if (acfg && acfg.mux === 'opus') warn = 'El audio salió en formato Opus; si Instagram no lo acepta, usa Chrome actualizado.';
  if (typeof Mp4Muxer === 'undefined') throw new Error('Falta el empaquetador MP4 (revisa tu conexión y recarga).');
  var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  var ctx = cv.getContext('2d', { alpha: false });
  resetFX(); useFilter = true; GRADE = GRADES[edl.grade] || GRADES.base; setupStyleFX(edl.sty);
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
  var h = history().filter(hasData);
  if (!h.length) return '';
  h.sort(function (a, b) { return score(b) - score(a); });
  var top = h.slice(0, 4).map(function (x) { return '"' + x.hook + '" (' + (TPL[x.tpl] ? TPL[x.tpl].name : x.tplName) + (x.hookType ? ', gancho tipo ' + x.hookType : '') + (metricTxt(x) ? ', ' + metricTxt(x) : '') + ')'; });
  var bad = h.filter(function (x) { return score(x) < 0; }).slice(0, 3).map(function (x) { return '"' + x.hook + '"'; });
  return '\nLO QUE MEJOR LE HA FUNCIONADO: ' + top.join('; ') + (bad.length ? '\nLO QUE NO FUNCIONÓ (evítalo): ' + bad.join('; ') : '');
}
// Qué tan bien le fue a un reel: calificación + vistas + RETENCIÓN (tasa de omisión de Instagram: % que lo saltó en los primeros segundos) + compartidos/guardados
function hasData(x) { return !!(x.rating || x.views || (x.skip != null && x.skip !== '' && !isNaN(x.skip))); }
function score(x) {
  var s = (x.rating || 0) * 1.2;
  if (x.views) s += Math.log10(1 + x.views);
  if (x.skip != null && x.skip !== '' && !isNaN(x.skip)) s += clamp((55 - x.skip) / 20, -1.5, 1.5);
  if (x.views && (x.shares || x.saves)) s += clamp(((x.shares || 0) * 2 + (x.saves || 0)) / x.views * 60, 0, 2);
  return s;
}
function metricTxt(x) { return [x.views ? x.views + ' vistas' : '', x.skip != null && x.skip !== '' ? x.skip + '% omisión' : '', x.shares ? x.shares + ' compartidos' : '', x.saves ? x.saves + ' guardados' : ''].filter(Boolean).join(', '); }
// ganchos que mejor te han funcionado (con datos reales)
function topHooks(n) { var h = history().filter(hasData); if (h.length < 2) return []; h.sort(function (a, b) { return score(b) - score(a); }); var med = score(h[Math.floor(h.length / 2)]); return h.filter(function (x) { return score(x) >= med && x.hook; }).slice(0, Math.min(n || 5, Math.ceil(h.length / 2))); }
function hookTypeStats() {
  var m = {}, lt = LEARN.hookTypes || {};
  history().forEach(function (x) { if (!x.hookType || !hasData(x)) return; (m[x.hookType] = m[x.hookType] || []).push(score(x)); });
  return HOOK_TYPES.map(function (t) { var a = m[t] || []; return { t: t, n: a.length, avg: a.length ? a.reduce(function (p, q) { return p + q; }, 0) / a.length : null, ab: lt[t] || 0 }; });
}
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
  var hookType = nextHookType();
  var days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var p = 'TAREA: planea un REEL VIRAL de tatuaje para Instagram Reels y TikTok.\n'
    + 'TATUADOR: ' + (CFG.handle || '') + ', estilo ' + (CFG.estilo || '') + ', de ' + (CFG.ciudad || '') + ' (México). Escribe en español de México, natural, nada de "IA".\n'
    + 'TATUAJE: ' + (S.desc ? S.desc : '(no lo describió: habla del tatuaje sin inventar el diseño exacto ni datos del cliente)') + '\n'
    + (S.about ? 'DE QUÉ QUIERE QUE TRATE EL VIDEO (PRIORIDAD, respétalo en gancho, textos y narración): ' + S.about + '\n' : '')
    + 'MATERIAL: ' + materialSummary() + '\n'
    + (S.vision ? 'LO QUE VIO LA IA EN LOS CLIPS (es lo que de verdad sale en el video; los textos deben cuadrar con esto y no inventar otra cosa): ' + visionSummary() + (S.desc ? '' : ' Como él no describió el tatuaje, usa esta descripción.') + '\n' : '')
    + 'FORMATO: ' + tpl.name + ' — ' + tpl.desc + (tpl.hint ? ' INSTRUCCIÓN DEL FORMATO: ' + fillVars(tpl.hint) : '') + '\n'
    + 'DURACIÓN DEL REEL: ' + Math.round(secs) + ' segundos.\n'
    + (nCity ? 'LOS PRIMEROS ' + nCity + ' CLIPS MUESTRAN LA CIUDAD DE ' + city.toUpperCase() + ': el gancho y los primeros segundos deben hablarle directo a la gente de ' + city + ' (por ejemplo: si eres de ' + city + ' y buscas tatuarte, quédate a ver cómo quedó), sin sonar repetitivo.\n' : '')
    + (recent.length ? 'YA USÓ ESTOS GANCHOS (NO los repitas ni copies su estructura; cada reel debe sentirse distinto): ' + recent.join(' | ') + '\n' : '')
    + (tpl.custom && tpl.lines && tpl.lines.length ? 'TEXTOS DE REFERENCIA DEL VIRAL CLONADO: ' + tpl.lines.join(' | ') + '\n' : '')
    + (chosenHook ? 'GANCHO ELEGIDO (úsalo tal cual): ' + chosenHook + '\n' : 'Ejemplos de ganchos de este formato: ' + tpl.hooks.map(function (x) { return fillVars(x); }).join(' | ') + '\n')
    + (LEARN.notes.length ? 'GUSTOS QUE YA APRENDISTE DE ÉL (respétalos): ' + LEARN.notes.slice(-12).join(' · ') + '\n' : '')
    + 'HOY ES: ' + days[new Date().getDay()] + perfSummary() + '\n\n'
    + 'REGLAS (fórmula viral):\n- GANCHO: atrapa en los primeros 3 a 5 segundos (título en pantalla + primera frase de la voz). Máximo 8 palabras, ESPECÍFICO de este tatuaje (la figura, la zona, el reto, el detalle). Marca 1 o 2 palabras clave con *asteriscos*.\n'
    + '- TIPO DE GANCHO OBLIGATORIO esta vez (elegido con sus datos reales): ' + hookType + '.\n'
    + (S.hookModel ? '- GANCHO PROBADO QUE LE FUNCIONÓ: «' + S.hookModel + '». Usa la MISMA ESTRUCTURA adaptada a este tatuaje (no lo copies palabra por palabra).\n' : '')
    + '- PROHIBIDOS por gastados: «Nadie vio cómo quedó», «Nadie esperaba…», «Mira cómo quedó», «Así quedó», «Espera al final», «No vas a creer».\n'
    + '- Mini-historia (idea → proceso → resultado) y el resultado se guarda para el final. Nunca uses el apodo «Payi»; casi no nombres al tatuador.\n'
    + '- ORTOGRAFÍA PERFECTA: acentos, signos ¿ ¡, mayúsculas.\n'
    + '- NARRACIÓN HUMANA: como lo dirías tú en persona; frases de máximo 10 palabras, una idea por frase, sin relleno («realmente», «básicamente», «literalmente»). La ÚLTIMA frase pide un COMENTARIO concreto (ej. «¿Lo harías a color o en negro?») y luego invita a agendar.\n'
    + '- TEXTOS EN PANTALLA: máximo 6 palabras cada uno; nada que repita exactamente lo que dice la voz.\n'
    + '- Nada de introducciones lentas. Nada de datos inventados: si mencionas significados o historia, que sean verídicos.\n'
    + (voiceWanted ? '- "narracion": guion para voz en off de unos ' + Math.max(8, Math.round(secs - 3)) + ' segundos (unas ' + Math.round(Math.max(8, secs - 3) * 2.4) + ' palabras). La PRIMERA frase dice la idea del gancho con otras palabras y pega fuerte. Escríbelo como se HABLA (para que la voz suene a persona, no a robot): frases de 4 a 10 palabras, una idea por frase, palabras de plática («mira», «fíjate», «aquí ya»), cero palabras de comercial («increíble», «espectacular», «único»). Va en el mismo orden que se ve el video (idea → proceso → resultado) y dice lo que la imagen no dice sola (el reto, el detalle, el significado). Termina invitando a agendar o comentar.\n' : '- "narracion": "" (este formato va sin voz).\n')
    + (tpl.base === 'pov' ? '- "lineas": 3 o 4 textos cortos tipo POV que cuentan la historia en orden (máx 9 palabras cada uno); el último va con el resultado.\n'
      : tpl.base === 'etapas' ? '- "lineas": nombres cortos de cada etapa en orden (ej. PLANTILLA, LÍNEA, SOMBRA, COLOR).\n'
      : '- "lineas": 1 texto corto para el resultado final (máx 6 palabras).\n')
    + (tpl.base === 'encuesta' ? '- "pregunta": pregunta final corta para que comenten.\n' : '')

    + '- "caption": 2 a 4 líneas con emojis, gancho + valor + llamada con PALABRA CLAVE para DM ligada al tatuaje (ej. «Escríbeme KOI por DM») + una línea «📍 Tatuador en ' + (CFG.ciudad || '') + '» para que Instagram lo muestre a quien busca tatuador en la zona.\n- "hashtags": 12 a 16, mezcla de grandes, de nicho (' + (CFG.estilo || '') + ') y locales (' + (CFG.ciudad || '') + ').\n'
    + '- "dia" y "hora": mejor día y hora para publicarlo (zona centro de México) en los próximos 7 días.\n'
    + '- "audio": qué tipo de audio en tendencia elegir en Instagram/TikTok para este reel (estilo, energía, si debe tener un golpe fuerte) en 1 frase.\n'
    + '- "cierre": texto final corto de llamada a la acción (máx 5 palabras).\n'
    + '- "estilo": el estilo de EDICIÓN que mejor le queda a este tatuaje y formato, uno de: ' + STYLE_KEYS.map(function (k) { return k + ' (' + STYLES[k].desc + ')'; }).join('; ') + '. No repitas: ' + (history().slice(0, 2).map(function (x) { return x.style; }).filter(Boolean).join(', ') || '—') + '.\n\n'
    + '- "herramientas": elige de 2 a 5 herramientas de edición que hagan este reel más viral y profesional (no las mismas de siempre; que no se estorben): ' + TOOL_KEYS.map(function (k) { return k + ' (' + TOOLS[k].desc + ')'; }).join('; ') + '.\n'
    + '- "horas": número de horas que tomó el tatuaje si se sabe por la descripción (si no, 0).\n'
    + '- "comentario": si usas «comentario», la pregunta realista de un seguidor que el reel responde (máx 12 palabras, sin precios); si no, "".\n'
    + '- "titulo": nombre corto y elegante del diseño para mostrarlo sobre el resultado (máx 4 palabras, ej. «Koi del río»).\n\n'
    + 'Responde SOLO JSON con estas claves: gancho, lineas, narracion, pregunta, caption, hashtags, dia, hora, audio, cierre, estilo, herramientas, horas, comentario, titulo.';
  try {
    var j = await withTimeout(I.json(p, { maxTokens: 1600, temperature: 1, verify: tpl.base === 'significado' }), 120000, 'La IA tardó demasiado');
    j = await viraReview(j, voiceWanted, recent);
    var tags = Array.isArray(j.hashtags) ? j.hashtags : String(j.hashtags || '').split(/[\s,]+/);
    tags = tags.map(function (x) { x = String(x).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return x ? (x[0] === '#' ? x : '#' + x) : ''; }).filter(Boolean);
    return {
      hook: chosenHook || String(j.gancho || fb.hook).trim(), lines: Array.isArray(j.lineas) ? j.lineas.map(String) : (j.lineas ? [String(j.lineas)] : fb.lines),
      narration: voiceWanted ? String(j.narracion || fb.narration).trim() : '', question: String(j.pregunta || '').trim() || fb.question,
      seconds: +j.segundos || fb.seconds, caption: String(j.caption || fb.caption).trim(), hashtags: tags.length ? tags : fb.hashtags,
      day: String(j.dia || fb.day), time: String(j.hora || fb.time), audioTip: String(j.audio || fb.audioTip), endText: String(j.cierre || '').trim() || fb.endText, style: STYLES[String(j.estilo || '').toLowerCase()] ? String(j.estilo).toLowerCase() : '', tools: cleanTools(j.herramientas), hookType: hookType, hours: +j.horas || 0, comment: String(j.comentario || '').trim(), title: String(j.titulo || '').trim(), ai: true
    };
  } catch (e) { fb.aiError = e.message; return fb; }
}
function localPlan(tpl, voiceWanted, chosenHook) {
  var r = Math.random, hooks = tpl.hooks.map(function (x) { return fillVars(x); });
  var hook = chosenHook || hooks[Math.floor(r() * hooks.length)];
  var d = S.desc || (S.vision && S.vision.desc) || 'este tatuaje', city = (CFG.ciudad || '').split(',')[0];
  var narr = voiceWanted && S.about ? (hook.replace(/\*/g, '') + '. ' + S.about.replace(/\.?$/, '.') + ' Si quieres el tuyo, mándame mensaje y lo diseñamos juntos.') : voiceWanted ? (hook.replace(/\*/g, '') + '. Hoy toca: ' + d + '. Cada línea y cada sombra está pensada para que dure toda la vida. Trabajo ' + (CFG.estilo || 'tatuaje') + ' desde ' + city + '. Si quieres el tuyo, mándame mensaje y lo diseñamos juntos.') : '';
  var tg = ['#tattoo', '#tatuajes', '#tattooartist', '#tattoomexico', '#inked', '#' + (CFG.estilo || 'tattoo').normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase() + 'tattoo', '#neojapanese', '#japanesetattoo', '#colortattoo', '#tatuador', '#' + city.replace(/\s/g, '').toLowerCase(), '#veracruz', '#tattooideas', '#reels'];
  return { hook: hook, lines: tpl.base === 'etapas' ? defaultStages(Math.min(5, Math.max(1, S.clips.filter(function (c) { return c.kind === 'video'; }).length))) : tpl.base === 'pov' ? ['Le dije: confía en mí', 'Horas de línea y color', 'Cada detalle a mano', '…y así quedó 🔥'] : ['Resultado final ✨'],
    narration: narr, question: tpl.base === 'encuesta' ? hook : '', seconds: Math.round((tpl.dur[0] + tpl.dur[1]) / 2),
    caption: hook.replace(/\*/g, '') + ' 🔥\n' + (S.desc ? S.desc + '.\n' : '') + 'Agenda tu cita por DM 📩 ' + (CFG.handle || ''), hashtags: tg,
    day: ['martes', 'miércoles', 'jueves'][Math.floor(r() * 3)], time: '7:00 p. m.', audioTip: 'Un audio en tendencia con golpe fuerte que coincida con el final.', endText: CFG.cta, ai: false };
}
// Nico (variedad): rota el tipo de gancho
var HOOK_TYPES = ['pregunta directa al público', 'POV («POV: …»)', 'reto o «¿te atreverías?»', 'dato curioso o significado del diseño', 'historia del cliente (por qué se lo hizo)', 'antes y después', 'detalle técnico que impresiona (horas, sesión, sombreado)', 'contraste inesperado'];
// Elige el tipo de gancho con datos: 60 % el que mejor te ha funcionado (vistas, retención, pruebas A/B), 40 % prueba uno nuevo
function nextHookType(except) {
  var used = lsGet('reels-hooktypes', []), recent = used.slice(0, 2), st = hookTypeStats().filter(function (x) { return recent.indexOf(x.t) < 0 && x.t !== except; });
  var known = st.filter(function (x) { return x.n >= 1 || x.ab; }), t;
  if (known.length && Math.random() < .6) { known.sort(function (a, b) { return ((b.avg || 0) + b.ab) - ((a.avg || 0) + a.ab); }); t = known[0].t; }
  else { var fresh = st.filter(function (x) { return !x.n; }), pool = fresh.length ? fresh : st; t = pool[Math.floor(Math.random() * pool.length)].t; }
  lsSet('reels-hooktypes', [t].concat(used).slice(0, 4)); return t;
}
// Vira (jueza viral) + Lía (correctora): califica el guion; si no engancha lo reescribe, y corrige la ortografía
async function viraReview(j, voiceWanted, recent) {
  var I = ai(); if (!I || !j || !j.gancho) return j;
  try {
    var r = await withTimeout(I.json('Eres Vira, jueza de Reels virales de tatuaje, y Lía, correctora de español de México. Califica del 1 al 10 si este guion detiene el scroll en los primeros 3 a 5 segundos (gancho específico de ESTE tatuaje, sin frases gastadas como «Nadie vio cómo quedó», voz que arranca fuerte, mini-historia, resultado al final, invita a agendar). Si la calificación es menor a 8, REESCRIBE gancho, lineas' + (voiceWanted ? ' y narracion' : '') + ' para que sea de 9. Siempre corrige ortografía, acentos y signos ¿¡ de todos los textos, sin cambiar el sentido. La narración: frases de máximo 10 palabras, una idea por frase, sin relleno, y la última frase pide un comentario concreto. Nunca uses el apodo «Payi». No repitas estos ganchos: ' + (recent || []).join(' | ') + '\nGUION: ' + JSON.stringify({ gancho: j.gancho, lineas: j.lineas, narracion: j.narracion, caption: j.caption, cierre: j.cierre }) + '\nResponde SOLO JSON: {"calificacion": n, "gancho": "…", "lineas": [...], "narracion": "…", "caption": "…", "cierre": "…"}', { maxTokens: 1400, temperature: .5, verify: false }), 45000, 'Vira tardó');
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
  // lo normal es contar una historia con todo el material (si la voz no está apagada)
  if (CFG.voz !== 'off' && S.clips.length > 1 && exclude.indexOf('historia') < 0) return 'historia';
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
// Estilo de edición: el que pediste → el que elegiste → el que propuso la IA → el que más te ha gustado (sin repetir)
function autoStyle(tpl, rr) {
  var h = history(), recent = h.slice(0, 2).map(function (x) { return x.style; }), calm = paramsOf(tpl).calm, ls = LEARN.styles || {};
  var txt = (S.desc || '') + ' ' + (S.about || '') + ' ' + (CFG.estilo || '');
  var jp = /jap|koi|carpa|hannya|drag[oó]n|oni|samur|geisha|tigre|kitsune|f[eé]nix|peon[ií]a|sakura|cerezo|kanji|katana|ola|irezumi/i.test(txt);
  var w = STYLE_KEYS.map(function (k) {
    var x = 1 + (ls[k] || 0) * .35;
    var mine = h.filter(function (e) { return e.style === k && (e.rating || e.views); });
    if (mine.length) x += mine.reduce(function (a, e) { return a + score(e); }, 0) / mine.length * .4;
    if (recent.indexOf(k) >= 0) x *= .35;
    if (calm && (k === 'cine' || k === 'minimal' || k === 'japones')) x += .5;
    if (!calm && (k === 'viral' || k === 'oscuro' || k === 'neon')) x += .4;
    if (jp && k === 'japones') x += .7;
    if (tpl.base === 'asmr' && (k === 'minimal' || k === 'cine')) x += .6;
    return Math.max(.05, x);
  });
  var tot = w.reduce(function (a, b) { return a + b; }, 0), pk = (rr ? rr() : Math.random()) * tot;
  for (var i = 0; i < w.length; i++) { pk -= w[i]; if (pk <= 0) return STYLE_KEYS[i]; }
  return 'viral';
}
function resolveStyle(opts, tpl, plan, rr) {
  if (opts.style && STYLES[opts.style]) return opts.style;
  if (opts.look && opts.look.style && STYLES[opts.look.style]) return opts.look.style;
  if (S.style && S.style !== 'auto' && STYLES[S.style]) return S.style;
  var recent = history().slice(0, 2).map(function (x) { return x.style; });
  if (plan && plan.style && STYLES[plan.style] && recent.indexOf(plan.style) < 0) return plan.style;
  return autoStyle(tpl, rr);
}
/* ═══════════════ AUDIOS EN TENDENCIA (de verdad) ═══════════════
   Guardas los audios que están pegando (subes el video de TikTok/IG que lo usa o la canción) y quedan en tu biblioteca.
   El reel se corta al ritmo EXACTO de ese audio, con el resultado en el «drop». Lo recomendado: exportarlo SIN la canción
   y ponerle el audio oficial al publicar (así cuenta como audio en tendencia para el algoritmo y no te lo silencian):
   la app te dice en qué segundo debe empezar el audio para que todo cuadre. */
var TRENDS_LS = 'reels-trends-v1';
function trendList() { return lsGet(TRENDS_LS, []); }
function saveTrendList(a) { lsSet(TRENDS_LS, a.slice(0, 24)); }
function mmss(t) { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60); }
async function addTrend(file, name, link) {
  var buf = await decode(await file.arrayBuffer()), bt = detectBeats(buf), id = 'tr_' + uid();
  await IDB.set(id, file.slice(0, file.size, file.type || 'audio/mp4'));
  var t = { id: id, name: (name || file.name.replace(/\.[^.]+$/, '')).slice(0, 50), link: link || '', date: Date.now(), bpm: Math.round(bt.bpm), dur: +buf.duration.toFixed(1), drop: +(bt.drop || 0).toFixed(2), uses: 0 };
  var a = trendList(); a.unshift(t); saveTrendList(a); S.trendId = t.id; S.trendMusic = { id: t.id, buffer: buf, beats: bt, trend: t };
  return t;
}
async function trendMusic() {
  var t = trendList().filter(function (x) { return x.id === S.trendId; })[0]; if (!t) return null;
  if (S.trendMusic && S.trendMusic.id === t.id) return S.trendMusic;
  var blob = await IDB.get(t.id); if (!blob) throw new Error('Ese audio ya no está guardado en tu celular; vuelve a subirlo.');
  var buf = await decode(await blob.arrayBuffer());
  S.trendMusic = { id: t.id, buffer: buf, beats: detectBeats(buf), trend: t }; return S.trendMusic;
}
function trendStats(id) { var h = history().filter(function (x) { return x.trendId === id && x.views; }); return h.length ? Math.round(h.reduce(function (a, x) { return a + x.views; }, 0) / h.length) : 0; }
// el audio arranca en el inicio de un compás (como lo haría un editor), alineado con el drop
function barStart(beats, offset, drop) {
  var b = beats.beats || []; if (b.length < 8) return offset;
  var di = 0, dd = 1e9; b.forEach(function (x, i) { var d = Math.abs(x - drop); if (d < dd) { dd = d; di = i; } });
  var best = offset, bd = 1e9; b.forEach(function (x, i) { if ((i - di) % 4 !== 0 || x > offset + .3) return; var d = offset - x; if (d >= -.3 && d < bd) { bd = d; best = x; } });
  return Math.max(0, best);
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
  if (tpl.story) return storySeconds(S.dur && S.dur !== 'auto' ? +S.dur : 50);
  if (S.dur && S.dur !== 'auto') return +S.dur;
  var M = S.clips.reduce(function (a, c) { return a + (c.kind === 'image' ? 2.5 : (c.dur || 6)); }, 0), r = Math.random();
  var T = voiceWanted ? M * (.4 + r * .15) : M * (.3 + r * .15);
  T = clamp(T, voiceWanted ? 18 : 10, 120);
  T = Math.max(T, tpl.dur[0] * .85);
  if (tpl.base === 'encuesta') T = Math.min(T, 20);
  if (!S.clips.some(function (c) { return c.kind === 'video'; })) T = Math.min(T, 10 + 3 * S.clips.length);
  return Math.round(T);
}
/* ═══════════════ DIRECCIÓN DE EDICIÓN (Ciro, Remi y Dara, en el servidor) ═══════════════
   Primero la idea y la receta; ya con las tomas cortadas, cómo entra cada una, cómo se mueve la cámara, qué composición y qué texto lleva
   cada escena. Vive en `server/pro/direccion.js` del repo sala-de-agentes. Aprende de tus calificaciones (historial con `receta` y `gusto`). */
function pideConcepto(tpl, plan, opts, T, voz) {
  var fijo = {}; if (opts.style) fijo.look = opts.style; else if (opts.look && opts.look.style) fijo.look = opts.look.style; else if (S.style && S.style !== 'auto') fijo.look = S.style;
  if (opts.beatStyle) fijo.musica = opts.beatStyle; else if (S.beatStyle && S.beatStyle !== 'auto') fijo.musica = S.beatStyle;
  if (opts.hookMode) fijo.apertura = opts.hookMode === 'teaser' ? 'resultado' : 'proceso'; else if (LEARN.teaser != null) fijo.apertura = LEARN.teaser ? 'resultado' : 'proceso';
  return window.__DIRECTOR({ fase: 'concepto', d: { desc: [S.desc, S.vision && S.vision.desc].filter(Boolean).join('. '), about: S.about || '', gancho: String(plan.hook || '').replace(/\*/g, ''), T: T, voz: voz, tpl: tpl.key,
    clips: S.clips.map(function (c, i) { return { n: i + 1, tipo: c.kind === 'video' ? 'video' : 'foto', dur: c.dur || 0, tag: c.visTag || '', que: c.visSum || (c.vis && c.vis[0] && c.vis[0].que) || '' }; }),
    escenas: (plan.scenes || []).map(function (s) { return { voz: s.voz, fin: !!s.fin }; }), fijo: fijo, notas: (LEARN.notes || []).slice(-5).join('; '), receta: opts.receta || null, idea: opts.idea || '', pedido: opts.pedido || '',
    hist: history().filter(function (x) { return x.receta; }).slice(0, 40).map(function (x) { return { date: x.date, receta: x.receta, rating: x.rating || 0, gusto: x.gusto || null, views: +x.views || 0, skip: +x.skip || 0 }; }) } }).then(function (r) { if (!r || !r.receta) throw new Error((r && r.err) || 'sin dirección'); return r; });
}
// transiciones nuevas del Editor Pro → su equivalente en este motor (para los sonidos y por si toca terminar aquí)
var TR_PRO = { brush: ['ink', .52], panel: ['slideL', .44], blinds: ['slideU', .46] };
function aplicaMontaje(edl, plan, m) {
  if (!m || !m.tomas) return; var slow = edl.sty && edl.sty.slow ? 1.2 : 1;
  m.tomas.forEach(function (t) {
    var x = edl.shots[t.i], p = edl.shots[t.i - 1]; if (!x) return; x.cam = t.cam;
    if (t.tr == null || !p || p.teaser) return; x.trPro = '';
    if (!t.tr) { x.tr = ''; x.trDur = x.trIn = x.trOut = 0; return; }
    var pr = TR_PRO[t.tr], d = Math.min((pr ? pr[1] : TR_DUR[t.tr] || .34) * (x.role === 'reveal' ? 1.1 : 1) * slow, x.outDur * .45, p.outDur * .9), sale = !pr && TR_OUT.indexOf(t.tr) >= 0;
    x.tr = pr ? pr[0] : t.tr; x.trPro = pr ? t.tr : ''; x.trDur = d; x.trOut = sale ? Math.min(d * .5, p.outDur * .33) : 0; x.trIn = sale ? d * .5 : d; x.flash = t.tr === 'flash';
  });
  (plan.scenes || []).forEach(function (s, i) {
    var e = m.escenas && m.escenas[i]; if (!e) return; s.montaje = e.montaje || ''; if (e.texto === s.texto) return;
    var S0 = edl.shots.filter(function (x) { return x.scene === i; }); if (!S0.length) return; var a = S0[0].outStart, b = S0[S0.length - 1].outEnd, o = edl.overlays.filter(function (x) { return x.type === 'label' && (x.esc != null ? x.esc === i : x.from >= a - .05 && x.from < b); })[0];
    if (!e.texto) { if (o) edl.overlays.splice(edl.overlays.indexOf(o), 1); } else if (o) o.text = e.texto;
    else { var ta = a + .15, tb = Math.min(b - .1, ta + 2.9, edl.T - 2.6), choca = edl.overlays.some(function (x) { return ['hook', 'title', 'big', 'question', 'comment', 'slider', 'circle'].indexOf(x.type) >= 0 && x.from < tb && x.to > ta; }); if (tb - ta > .9 && !choca) edl.overlays.push({ type: 'label', keep: true, esc: i, text: e.texto, from: ta, to: tb, n: 1, of: 0, y: .185 }); }
    s.texto = e.texto;
  });
  edl.impacts = (edl.impacts || []).filter(function (q) { return !edl.shots.some(function (x) { return Math.abs(x.outStart - q.t) < .02 && x.role === 'reveal' && SOFT_TR.indexOf(x.tr) >= 0 && q.a > .5; }); });
}
/* ═══════════════ EDITOR PRO (HyperFrames, en el servidor) ═══════════════
   Este motor decide QUÉ se ve (tomas, rampas, textos, voz, música y tiempos); HyperFrames lo dibuja en la nube con tus archivos originales.
   edlData() convierte la línea de tiempo en datos simples. Lo recibe `server/pro/` del repo sala-de-agentes: si cambias un campo aquí, cámbialo allá. */
function edlData(edl, plan) {
  function refOf(img) { // una foto o un cuadro fijo → de qué archivo sale
    for (var i = 0; i < S.clips.length; i++) { var c = S.clips[i]; if (img && (c.el === img || c.still === img)) return { file: c.name, t: c.el === img ? null : (c.stillT || 0) }; } return null;
  }
  var shots = edl.shots.map(function (s) {
    var c = s.clip, r = c.el && !c.file ? refOf(c.el) : { file: c.name, t: null }, o = { kind: s.kind, file: r ? r.file : c.name, still: r ? r.t : null, w: c.w, h: c.h, fps: c.fps || 30, dur: c.dur || 0, tag: c.visTag || '', shaky: !!c.shaky };
    if (s.kind === 'video' && c.vis && c.vis.length) { var q0 = (s.srcStart || 0) + s.outDur * (s.speed || 1) / 2, cv = c.vis.reduce(function (a, x) { return Math.abs(x.t - q0) < Math.abs(a.t - q0) ? x : a; }); o.que = cv.que || ''; if (cv.tag) o.tag = cv.tag; } else if (c.vis && c.vis[0]) o.que = c.vis[0].que || '';
    ['role', 'scene', 'outStart', 'outEnd', 'outDur', 'srcStart', 'speed', 'cx', 'cy', 'zoomA', 'zoomB', 'tr', 'trIn', 'trOut', 'flash', 'hit', 'punch', 'jump', 'teaser', 'drift', 'rot', 'rampType', 'cam'].forEach(function (k) { if (s[k] != null) o[k] = s[k]; }); if (s.trPro) o.tr = s.trPro;
    if (s.ramp) { o.ramp = []; for (var i = 0; i <= 24; i++) o.ramp.push(+s.ramp[Math.round(i / 24 * RN)].toFixed(4)); }
    // por dónde anda la aguja o la mano: la cámara la sigue
    if (s.kind === 'video' && edl.track !== false && c.an && c.an.samples && c.an.samples.length > 2) { o.track = []; for (var k = 0; k <= 8; k++) { var t = s.outStart + s.outDur * k / 8, q = trackAt(s, t); if (q) o.track.push([+srcAt(s, t).toFixed(3), +q.x.toFixed(3), +q.y.toFixed(3)]); } }
    return o;
  });
  var overlays = edl.overlays.map(function (o) {
    var x = {}; Object.keys(o).forEach(function (k) { if (['img', 'a', 'b', 'words', 'groups'].indexOf(k) < 0 || typeof o[k] === 'number') x[k] = o[k]; });
    if (o.type === 'slider') x.src = refOf(o.img); if (o.type === 'split') { x.srcA = refOf(o.a); x.srcB = refOf(o.b); }
    if (o.type === 'subs') {
      var mode = o.mode || 'karaoke', g = mode === 'word' ? wordGroups(o.words) : subGroups(o.words, mode === 'clean' ? 5 : 3);
      x.mode = mode; x.groups = g.map(function (w) { return w.map(function (z) { var e = o.emojis ? emojiFor(z.w) : ''; return { w: cleanW(z.w), a: +(o.offset + z.start).toFixed(3), b: +(o.offset + z.end).toFixed(3), key: !!(mode === 'word' ? isKey(z.w) : SUB_KEYS[keyNorm(z.w)]), e: e || undefined }; }); });
    }
    return x;
  });
  var logo = ''; if (LOGO.img) { try { var L = LOGO.img, lw = 640, lc = mk(lw, Math.round(lw * (L.naturalHeight || L.height) / (L.naturalWidth || L.width))); lc.getContext('2d').drawImage(L, 0, 0, lc.width, lc.height); logo = lc.toDataURL('image/png'); } catch (e) {} }
  var d = { v: 1, T: edl.T, fps: edl.fps || 30, seed: edl.seed || 1, reveal: edl.reveal || 0, exact: !!edl.exact, loop: !!edl.loop, stab: edl.stab || 'auto', grade: edl.grade || 'base', shots: shots, overlays: overlays, sty: edl.sty, tools: edl.tools || [], logo: logo,
    cfg: { handle: CFG.showHandle ? CFG.handle : '', marca: !!CFG.marca, ciudad: CFG.ciudad || '', estilo: CFG.estilo || '' }, title: plan && plan.title || '', scenes: (plan && plan.scenes || []).map(function (s) { return { voz: s.voz, texto: s.texto, ritmo: s.ritmo, efecto: s.efecto, fin: !!s.fin, montaje: s.montaje || '' }; }) };
  ['impacts', 'beats', 'downs', 'colorPop', 'heart', 'zoomDetail', 'rays', 'particles', 'speedAt', 'receta'].forEach(function (k) { if (edl[k] != null) d[k] = edl[k]; });
  return JSON.parse(JSON.stringify(d));
}
async function proRender(edl, audioBuf, plan) {
  var wav = null, t0 = performance.now();
  if (audioBuf) { var u = new Uint8Array(toWav(audioBuf, 200)), b = ''; for (var i = 0; i < u.length; i += 32768) b += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); wav = btoa(b); }
  var r = await window.__HF_RENDER({ edl: edlData(edl, plan), wav: wav });
  if (!r || !r.url) { console.warn('[editor pro] ' + (r && r.err || 'sin video')); return null; }
  var blob = await (await fetch(r.url)).blob(); if (blob.size < 50e3) return null;
  return { blob: new Blob([blob], { type: 'video/mp4' }), warn: '', secs: (performance.now() - t0) / 1000, editor: 'pro' };
}
async function createOne(tplKey, idx, step, opts) {
  opts = opts || {};
  var tpl = getTpl(tplKey), voiceWanted = tpl.cuts && !opts.voiceOn ? false : opts.voiceOff ? false : opts.voiceOn ? true : CFG.voz === 'off' ? false : (tpl.voice || CFG.voz === 'siempre');
  step('plan', opts.plan ? 'Aplicando tus cambios…' : 'La IA está escribiendo el gancho, textos y caption…');
  var hookChoice = S.hook && idx === 0 ? S.hook : '';
  var target = tpl.story ? storySeconds(opts.T || Math.round((S.dur && S.dur !== 'auto' ? +S.dur : 50) * (LEARN.durMul || 1))) : opts.T || Math.round(targetSeconds(tpl, voiceWanted) * (LEARN.durMul || 1));
  // la IA ve tus clips (una vez por juego de clips): mejores momentos, gancho, etapas y de qué trata el tatuaje
  var visionErr = '';
  if (CFG.vision !== false && S.clips.some(function (c) { return c.vframes && c.vframes.length; })) {
    try { await seeClips(S.clips, function (m) { step('plan', m); }); } catch (e) { visionErr = e.message; console.warn('[ojo]', e); }
  }
  if (opts.storyStrict && visionErr && !opts.plan) throw new Error('IA_LIMITE visión: ' + visionErr);
  visCells(S.clips);
  var plan = opts.plan || (tpl.story && CELLS.length ? await storyPlan(tpl, target, opts.storyHook || hookChoice, opts.storyCtx || '', function (m) { step('plan', m); }) : await aiPlan(tpl, voiceWanted, hookChoice, target));
  if (opts.storyStrict && plan.aiError) throw new Error('IA_LIMITE ' + plan.aiError); // en el servidor es mejor esperar que entregar un guion flojo
  if (voiceWanted && !plan.narration) plan.narration = localPlan(tpl, true, plan.hook).narration;
  if (voiceWanted && plan.narration && !opts.voice && !plan.scenes) plan.narration = tightenScript(plan.narration);
  var voice = opts.voice && voiceWanted ? opts.voice : null, voiceErr = '';
  if (voiceWanted && plan.narration && !voice) {
    step('voz', 'Generando la voz…');
    try { voice = await narrate(plan.narration, function (m) { step('voz', m); }); } catch (e) { voiceErr = 'No se pudo generar la voz (' + e.message + '). El reel salió con textos en pantalla; revisa tu internet la primera vez (se descarga la voz).'; }
  }
  step('arma', 'Armando cortes al ritmo…');
  var vids = S.clips.filter(function (c) { return c.kind === 'video'; });
  var T = target, voiceStart = .35, rr = rng(Date.now() + idx * 31);
  if (voice) T = opts.T ? Math.max(T, voice.dur + voiceStart + 1.2) : Math.max(T, Math.min(150, voice.dur + voiceStart + 2.4));
  if (tpl.story && plan.scenes) T = voice ? Math.min(150, voice.dur + voiceStart + 2.9) : Math.max(target, plan.scenes.length * 3.2);
  if (tpl.cuts && voice && voice.dur + voiceStart + 1.2 > tpl.cloneDur) {
    // viral clonado + voz: se conserva SU ritmo de cortes y se repite el patrón del cuerpo hasta que cabe toda la voz
    var body = tpl.cuts.slice(1, -1).length ? tpl.cuts.slice(1, -1) : tpl.cuts.slice(), ext = [tpl.cuts[0]], tot0 = tpl.cuts[0], need = voice.dur + voiceStart + 1.2 - tpl.cuts[tpl.cuts.length - 1], k0 = 0;
    while (tot0 < need) { var d0 = body[k0++ % body.length]; ext.push(d0); tot0 += d0; }
    ext.push(tpl.cuts[tpl.cuts.length - 1]); tpl = Object.assign({}, tpl, { cuts: ext, cloneDur: tot0 + tpl.cuts[tpl.cuts.length - 1] }); T = tpl.cloneDur;
  } else if (tpl.cuts) T = tpl.cloneDur;
  // 🎬 el equipo de edición decide la idea y la receta (look, título, cámara, ritmo, transiciones, composiciones y cierre) antes de cortar
  var DIR = null;
  if (typeof window.__DIRECTOR === 'function' && typeof window.__HF_RENDER === 'function' && CFG.editor !== 'clasico' && !tpl.cuts) { try { DIR = await pideConcepto(tpl, plan, opts, T, !!voice); } catch (e) { console.warn('[direccion]', e); } }
  if (DIR) {
    var rc = DIR.receta; if (!opts.look && !opts.style) opts.style = rc.look; if (!opts.hookMode && LEARN.teaser == null) opts.hookMode = rc.apertura === 'resultado' ? 'teaser' : 'order';
    if (!opts.beatStyle && (!S.beatStyle || S.beatStyle === 'auto')) opts.beatStyle = rc.musica;
    if (DIR.ritmos && plan.scenes) plan.scenes.forEach(function (s, i) { if (DIR.ritmos[i]) s.ritmo = DIR.ritmos[i]; });
    if (!opts.edit && DIR.edit) opts.editDir = { cuts: clamp((LEARN.cuts || 0) + (DIR.edit.cuts || 0), -2, 2), speed: clamp((LEARN.speed || 0) + (DIR.edit.speed || 0), -2, 2), trans: LEARN.trans, ramp: clamp((LEARN.ramp || 0) + (DIR.edit.ramp || 0), -2, 2) };
  }
  // cada reel con su propio estilo de edición (lo eliges tú, la IA o la app según lo que te ha gustado)
  await loadFonts(); await loadLogo();
  var styleKey = resolveStyle(opts, tpl, plan, rr), look;
  if (opts.look && opts.look.style === styleKey) look = Object.assign({}, opts.look, opts.lookPatch || {});
  else look = Object.assign(makeLook(styleKey, tpl, rr, opts.look), opts.lookPatch || {});
  if (opts.lookPatch && opts.lookPatch.restyleText) { look.textAlt = (look.textAlt || 0) + 1 + Math.floor(rr() * 3); delete look.restyleText; }
  // herramientas (contador, ubicación, stickers, partículas…): las que pediste → las que eligió la IA → automáticas
  if (opts.tools) look.tools = cleanTools(opts.tools);
  else if (!look.tools) look.tools = S.tools && S.tools.length ? S.tools.slice() : (plan.tools && plan.tools.length ? cleanTools(plan.tools).slice(0, 6) : autoTools(tpl, styleKey, voiceWanted, rr));
  if (look.toolsAdd) { look.tools = cleanTools(look.tools.concat(look.toolsAdd)); delete look.toolsAdd; }
  if (tpl.story) look.tools = look.tools.filter(function (k) { return STORY_TOOLS.indexOf(k) >= 0; }).slice(0, 4);
  if (look.toolsDel) { look.tools = look.tools.filter(function (k) { return look.toolsDel.indexOf(k) < 0; }); delete look.toolsDel; }
  // gancho de apertura: los primeros segundos con lo más llamativo (el resultado) y luego "rebobina" al inicio
  if (!opts.look || opts.hookMode) {
    var suspense = tpl.base === 'revelacion' || tpl.base === 'encuesta' || tpl.key === 'sanado', cityFirst = S.clips.some(function (c) { return c.city; });
    var hm = opts.hookMode || (LEARN.teaser === true ? 'teaser' : LEARN.teaser === false ? 'order' : (cityFirst ? 'order' : suspense ? (rr() < .3 ? 'teaser' : 'order') : (rr() < .65 ? 'teaser' : 'order')));
    look.hookMode = S.clips.length > 1 && !tpl.choice ? hm : 'order';
  }
  var music = null, grid, bpm = Math.round(tpl.bpm * (.88 + rr() * .24)), offset = 0, beat = null;
  if (S.audio === 'clone' && tpl.hasAudio) {
    var ab = await IDB.get(tpl.key);
    if (ab) { var cb = await decode(ab); music = { buffer: cb, beats: detectBeats(cb) }; bpm = music.beats.bpm; grid = music.beats.beats.slice(); if (!grid.length || grid[0] > .05) grid.unshift(0); }
  }
  if (S.audio === 'mine' || S.audio === 'tlib') {
    music = S.audio === 'tlib' ? await trendMusic() : await prepareMusic();
    if (music) {
      bpm = music.beats.bpm;
      var revealGuess = T - clamp(T * .28, 2.6, 6);
      offset = Math.max(0, music.beats.drop - revealGuess);
      offset = barStart(music.beats, offset, music.beats.drop);
      if (music.buffer.duration - offset < T) offset = Math.max(0, music.buffer.duration - T);
      if (!voice && music.buffer.duration < T) T = Math.max(8, music.buffer.duration - .2);
      grid = music.beats.beats.map(function (b) { return b - offset; }).filter(function (b) { return b >= 0; });
      if (grid.length < 4) grid = gridFor(bpm, T, 0); else if (grid[0] > 0.05) grid.unshift(0);
    }
  }
  if (!grid) grid = gridFor(bpm, T, 0);
  var edit = opts.edit || opts.editDir || { cuts: LEARN.cuts, speed: LEARN.speed, trans: LEARN.trans, ramp: LEARN.ramp };
  var dropAt = music && (S.audio === 'mine' || S.audio === 'tlib') && music.beats && music.beats.drop ? music.beats.drop - offset : 0;
  // calidad: 60 fps si TODOS tus clips son de 60 (más fluido); si no, 30. Se prueba antes que el celular lo pueda crear
  var fpsOut = 30, vids60 = S.clips.filter(function (c) { return c.kind === 'video'; });
  if (CFG.fps !== '30' && vids60.length && vids60.every(function (c) { return (c.fps || 30) >= 50; }) && (CFG.fps === '60' || T <= 60)) { try { await pickVideoConfig(60); fpsOut = 60; } catch (e) { fpsOut = 30; } }
  FPS = fpsOut;
  buildSubKeys(plan);
  if (tpl.series) { var pn = seriesPart(); plan.part = 'PARTE ' + pn; look.tools = cleanTools((look.tools || []).concat(['parte'])); }
  var edl = buildEDL({ tpl: tpl, T: T, grid: grid, plan: plan, words: voice ? voice.words : null, voiceStart: voiceStart, seed: Date.now() + idx * 977, clips: S.clips, look: look, edit: edit, musicSync: !!(music || S.audio === 'beat'), dropAt: dropAt });
  edl.fps = FPS; edl.loop = CFG.loop !== false; edl.track = CFG.track !== false; edl.stab = CFG.stab || 'auto';
  if (DIR) { try { aplicaMontaje(edl, plan, await window.__DIRECTOR({ fase: 'montaje', id: DIR.id, edl: edlData(edl, plan) })); edl.receta = DIR.receta; } catch (e) { console.warn('[direccion]', e); } }
  if (S.audio === 'beat') beat = { style: opts.beatStyle || (S.beatStyle && S.beatStyle !== 'auto' ? S.beatStyle : (STYLES[styleKey] && rr() < .8 ? pick(STYLES[styleKey].music, rr) : beatStyleFor(tpl, rr()))), bpm: bpm, R: edl.reveal, hookEnd: edl.overlays[0] ? edl.overlays.filter(function (o) { return o.type === 'hook'; })[0].to : 2 };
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
      else if (x.tr === 'ink') sfx.push({ t: x.outStart - .02, type: 'swish', d: (x.trIn || .5) + .1 });
      else if (x.tr === 'iris' || x.tr === 'slideL' || x.tr === 'slideU' || x.tr === 'stretch') sfx.push({ t: a0 - .04, type: 'whoosh', d: (x.trOut || 0) + (x.trIn || .3) + .1 });
      else if (x.tr === 'leak' || x.tr === 'blurdis') sfx.push({ t: a0 - .1, type: 'swell', d: (x.trOut || 0) + (x.trIn || .3) + .2 });
      else if (x.tr === 'pixel') sfx.push({ t: a0, type: 'bits', d: (x.trOut || 0) + (x.trIn || .3) });
      else if (x.tr === 'shake') { sfx.push({ t: a0 - .04, type: 'whoosh', d: (x.trOut || .1) + .12 }); sfx.push({ t: x.outStart, type: 'thud', v: .7 }); }
    });
    if (edl.reveal > 0 && !beat) { if (!music && edl.reveal > 3) sfx.push({ t: edl.reveal - 1.5, type: 'riser', d: 1.5 }); sfx.push({ t: edl.reveal, type: 'impact' }); }
    // sonidos de los textos y del final (según el estilo)
    var sty0 = edl.sty || STYLES.viral, loud = !sty0.slow;
    edl.overlays.forEach(function (ov) {
      if (ov.type === 'hook' && loud) sfx.push({ t: ov.from + .06, type: 'pop', v: .55 });
      else if ((ov.type === 'pill' || ov.type === 'label') && loud) sfx.push({ t: ov.from, type: 'pop', v: .4 });
      else if (ov.type === 'big') sfx.push({ t: ov.from, type: 'thud', v: .6 });
      else if (ov.type === 'end') sfx.push({ t: ov.from + .3, type: 'stamp' });
      else if (ov.type === 'cta' && sty0.cta.anim === 'stamp' && !edl.overlays.some(function (z) { return z.type === 'end'; })) sfx.push({ t: ov.from + .28, type: 'thud', v: .5 });
    });
    if (sty0.sparkle && edl.reveal > 0) sfx.push({ t: edl.reveal + .35, type: 'chime' });
    // sonidos de las herramientas
    edl.overlays.forEach(function (ov) {
      if (ov.type === 'loc' || ov.type === 'slider') sfx.push({ t: ov.from + (ov.type === 'slider' ? .35 : 0), type: 'whoosh', d: ov.type === 'slider' ? 1.4 : .45 });
      else if (ov.type === 'comment' || ov.type === 'question' || ov.type === 'part') sfx.push({ t: ov.from + .05, type: 'pop', v: .6 });
      else if (ov.type === 'circle') sfx.push({ t: ov.from + .2, type: 'swish', d: .7 });
      else if (ov.type === 'title') sfx.push({ t: ov.from, type: 'swell', d: .9 });
      else if (ov.type === 'countdown') [0, 1, 2].forEach(function (k) { sfx.push({ t: ov.from + k * (ov.to - ov.from) / 3, type: 'beep', v: k === 2 ? 1.2 : 1 }); });
      else if (ov.type === 'counter') sfx.push({ t: ov.b || ov.to, type: 'click', v: .7 });
      else if (ov.type === 'subs' && ov.emojis) { var ne = 0; (ov.words || []).forEach(function (w) { if (ne < 8 && emojiFor(w.w)) { ne++; sfx.push({ t: (ov.offset || 0) + w.start, type: 'pop', v: .35 }); } }); }
    });
    if (edl.heart) edl.heart.forEach(function (hb) { sfx.push({ t: hb, type: 'thud', v: .55 }); });
  }
  // audio en tendencia: se edita al ritmo de la canción, pero se exporta SIN ella (le pones el audio oficial al publicar)
  var noSong = S.audio === 'tlib' && S.noSong !== false, trendTip = '';
  if (S.audio === 'tlib' && music && music.trend) {
    var tr0 = music.trend; saveTrendList(trendList().map(function (x) { if (x.id === tr0.id) x.uses = (x.uses || 0) + 1; return x; }));
    trendTip = noSong ? '1) En Instagram o TikTok, al publicar, toca Audio y busca «' + tr0.name + '».\n2) Mueve el inicio del audio al ' + mmss(offset) + ' (contando desde el inicio del audio que subiste' + (music.beats.drop ? '; el golpe fuerte cae en el ' + mmss(music.beats.drop) : '') + ').\n3) ' + (voice ? 'Deja el sonido original al 100 % (es tu voz) y el audio en ~20 %.' : 'Pon el sonido original en 0 % y el audio al 100 %.') + '\nLos cortes ya están al ritmo exacto de ese audio y el resultado cae en el golpe.'
      : 'El audio «' + tr0.name + '» ya va dentro del video (desde el ' + mmss(offset) + '). Si Instagram lo silencia, vuelve a crearlo con «Sin la canción» y pon el audio oficial.';
  }
  // sonido real de los clips (la máquina de tatuar) bajito: más auténtico. En ASMR se escucha más
  var ambient = null;
  if (CFG.ambient !== 'no' && !edl.exact) {
    step('audio', 'Mezclando el sonido real de tus clips…');
    var aList = [];
    for (var ai0 = 0; ai0 < edl.shots.length; ai0++) {
      var xs = edl.shots[ai0], cl = xs.clip; if (xs.kind !== 'video' || !cl.file || xs.speed > 1.7) continue;
      if (cl.abuf === undefined) { cl.abuf = null; if (cl.file.size < 160e6) { try { var abuf = await decode(await cl.file.arrayBuffer()), dd = abuf.getChannelData(0), en0 = 0; for (var q0 = 0; q0 < dd.length; q0 += 97) en0 += dd[q0] * dd[q0]; if (Math.sqrt(en0 / (dd.length / 97)) > .004) cl.abuf = abuf; } catch (e) {} } }
      if (cl.abuf) aList.push({ buf: cl.abuf, at: xs.outStart, off: xs.srcStart, dur: xs.outDur, rate: clamp(xs.speed || 1, .5, 1.7) });
    }
    if (aList.length) ambient = { list: aList, level: CFG.ambient === 'alto' || tpl.base === 'asmr' ? .55 : voice ? .07 : (!music && !beat) || noSong ? .25 : .12 };
  }
  var audio = await buildAudio({ T: T, voice: voice, voiceStart: voiceStart, music: music && !noSong ? { buffer: music.buffer, offset: offset } : null, beat: beat, sfx: sfx, ambient: ambient });
  step('render', 'Creando el video (deja la app abierta)…');
  var prev = $('#rv-live'), out = null;
  // en la nube y en el Taller de Éxito la edición final la hace HyperFrames (Editor Pro); si falla, este mismo motor la termina
  if (typeof window.__HF_RENDER === 'function' && CFG.editor !== 'clasico') { try { out = await proRender(edl, audio, plan); } catch (e) { console.warn('[editor pro]', e); out = null; } }
  if (!out) out = await render(edl, audio, function (f, m) { step('render', m, f); }, prev);
  var res = { id: uid(), date: Date.now(), beatStyle: beat ? beat.style : '', editor: out.editor || 'clasico', receta: DIR ? DIR.receta : null, idea: DIR ? DIR.idea : '', tpl: tpl.key, tplName: tpl.name, emoji: tpl.emoji, hook: plan.hook, plan: plan, blob: out.blob, url: URL.createObjectURL(out.blob), T: T,
    look: look, edit: edit, voiceObj: voice, voiceWanted: voiceWanted, idx: idx, style: styleKey, styleName: (STYLES[styleKey] || {}).name || '', styleEmoji: (STYLES[styleKey] || {}).emoji || '', tools: look.tools || [], trendTip: trendTip, trendId: S.audio === 'tlib' ? S.trendId : '', seen: S.vision ? visionSummary() : '', seenBy: S.vision ? S.vision.engine : '', seenWarn: S.vision ? S.vision.avisos : [], visionErr: visionErr,
    warn: [out.warn, voiceErr, plan.aiError ? 'La IA no respondió (' + plan.aiError + '); usé textos de la plantilla.' : ''].filter(Boolean).join(' '), voice: voice ? voice.engine : '', audioMode: S.audio, secs: out.secs };
  if (tpl.series && !opts.plan) { var sm = lsGet('reels-series-v1', {}), sk = (S.desc || 'serie').toLowerCase().trim(); sm[sk] = (sm[sk] || 0) + 1; lsSet('reels-series-v1', sm); }
  var h = history(); h.unshift({ id: res.id, date: res.date, tpl: res.tpl, tplName: res.tplName, style: styleKey, tools: look.tools || [], trendId: res.trendId || '', hookType: plan.hookType || '', hook: res.hook, T: Math.round(T), rating: 0, views: 0, receta: res.receta || undefined, idea: res.idea || undefined }); lsSet(LS.hist, h.slice(0, 80));
  brain(opts && opts.edit ? 'rehízo' : 'creó', 'reel', plan.hook, 'formato: ' + tpl.name + ' · estilo de edición: ' + ((STYLES[styleKey] || {}).name || styleKey) + ' · herramientas: ' + ((look.tools || []).map(function (k) { return TOOLS[k].name; }).join(', ') || 'ninguna') + ' · ' + Math.round(T) + ' s · ' + (voice ? 'con voz' : 'sin voz') + ' · música: ' + S.audio + (S.desc ? ' · tatuaje: ' + S.desc : '') + (S.about ? ' · de qué trata: ' + S.about : '') + (plan.caption ? ' · caption: ' + String(plan.caption).slice(0, 200) : ''));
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
.rv-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}.rv-two .rv-up{padding:22px 8px}\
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
.rv-nube{border:1px solid #2a2a2a;border-radius:14px;padding:12px;margin:0 0 14px;background:#111}.rv-nube h4{margin:0 0 8px;font:700 14px "DM Sans",sans-serif;display:flex;justify-content:space-between;align-items:center}.rv-nube h4 button{background:none;border:none;color:#888;font-size:13px;cursor:pointer}.rv-nj{display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid #1e1e1e}.rv-nj:first-of-type{border-top:none}.rv-nj img,.rv-nj .ph{width:44px;height:78px;object-fit:cover;border-radius:8px;background:#1b1b1b;flex:none;display:flex;align-items:center;justify-content:center;font-size:18px}.rv-nj .t{flex:1;min-width:0;font-size:13px;line-height:1.35}.rv-nj .t b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rv-nj .t small{color:#999}.rv-nj .a{display:flex;flex-direction:column;gap:6px}.rv-nj .a button{border:none;border-radius:10px;padding:8px 10px;font:600 13px "DM Sans",sans-serif;cursor:pointer;background:#3A8DDE;color:#000}.rv-nj .a button.g{background:#222;color:#ddd}.rv-nbar{height:6px;border-radius:6px;background:#222;overflow:hidden;margin-top:8px}.rv-nbar i{display:block;height:100%;width:0;background:#3A8DDE;transition:width .3s}\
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
.rv-cal{display:flex;flex-wrap:wrap;align-items:center;gap:7px;padding:2px 0 14px;border-bottom:1px solid #1d1d1d;margin-bottom:10px;font-size:13px;color:#8a8a8a}.rv-cal span{width:100%}.rv-cal .w{margin-top:4px}.rv-cal small{width:100%;color:#6d6d6d;font-size:12px;line-height:1.4;margin-top:2px}.rv-cal button{border:1px solid #2b2b2b;background:#151515;color:#d8d8d8;border-radius:10px;font:500 13px "DM Sans",sans-serif;padding:10px 13px;min-height:40px;cursor:pointer}.rv-cal button.on{border-color:#3A8DDE;background:#12283d;color:#fff}.rv-cal button.q.on{border-color:#E0243A;background:#2c1015}\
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
.rv-looks{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}@media(min-width:520px){.rv-looks{grid-template-columns:repeat(3,1fr)}}\
.rv-look{position:relative;display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:8px 8px 10px;border:1px solid #232323;border-radius:14px;background:#121212;color:#f2f2f2;text-align:left;cursor:pointer;font-family:inherit}\
.rv-look.on{border-color:#3A8DDE;background:#0f1722}.rv-look.on:after{content:"✓";position:absolute;right:8px;top:8px;width:20px;height:20px;border-radius:50%;background:#3A8DDE;color:#000;font-size:12px;display:flex;align-items:center;justify-content:center}\
.rv-look .sw{height:64px;border-radius:10px;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}\
.rv-look .sw i{font-style:normal;font-size:26px;line-height:1;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.6)}\
.rv-look b{font-size:13.5px;font-weight:600}.rv-look small{font-size:11.5px;color:#868686;line-height:1.35}\
.rv-look .sw.viral i{font-family:Anton,Impact,sans-serif;font-size:24px;letter-spacing:.5px}.rv-look .sw.viral i u{text-decoration:none;background:#E8B64A;color:#111;padding:0 4px;border-radius:4px}\
.rv-look .sw.cine{box-shadow:inset 0 12px 0 #000,inset 0 -12px 0 #000}.rv-look .sw.cine i{font-family:Cinzel,Georgia,serif;font-size:19px;letter-spacing:3px;color:#f3e2bf}\
.rv-look .sw.japones i{font-family:"Noto Serif JP",serif;font-weight:900;background:#C8102E;color:#fff3e6;width:40px;height:40px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:24px;transform:rotate(-8deg)}\
.rv-look .sw.oscuro i{font-family:Anton,Impact,sans-serif;font-size:24px;color:#fff;text-shadow:-3px 0 #ff003c,3px 0 #00f0ff}\
.rv-look .sw.minimal i{font-family:Montserrat,sans-serif;font-weight:600;font-size:18px;color:#111;text-shadow:none;border-bottom:2px solid #E8B64A}\
.rv-look .sw.neon i{font-family:Anton,Impact,sans-serif;font-size:24px;color:#fff;text-shadow:0 0 8px #3BE3A6,0 0 18px #3BE3A6,0 0 30px #ff2d75}\
.rv-look .sw.auto{background:linear-gradient(135deg,#1d1d1d,#2b2b2b)}\
.rv-look .sw.manga i{font-family:"Permanent Marker",cursive;font-size:24px;color:#111;background:#fff;border:3px solid #111;border-radius:16px;padding:2px 10px;text-shadow:none;transform:rotate(-4deg)}\
.rv-look .sw.lujo i{font-family:Cinzel,Georgia,serif;font-size:20px;letter-spacing:4px;color:#fff3c4;text-shadow:0 0 12px #E8B64A}\
.rv-chip.lk{border-color:#2a3a4d}\
.rv-hi2{padding:10px 0;border-bottom:1px solid #1a1a1a;font-size:13px}.rv-hi2 .top{display:flex;align-items:center;gap:10px}.rv-hi2 .hk{flex:1;min-width:0}.rv-hi2 .hk small{display:block;color:#666;font-size:11.5px;margin-top:2px}\
.rv-hi2 .mx{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}.rv-hi2 .mx label{font-size:10.5px;color:#777;display:flex;flex-direction:column;gap:3px}.rv-hi2 .mx input{width:100%;background:#131313;border:1px solid #242424;border-radius:8px;color:#eee;padding:7px;font-size:12.5px}\
.rv-res .st{display:inline-flex;gap:6px;align-items:center;font-size:12px;color:#9ab;background:#101820;border:1px solid #1f3346;border-radius:20px;padding:4px 10px;margin-top:10px}\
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
    + '<div class="rv-top"><button class="rv-ib" id="rv-back" aria-label="Atrás">←</button><div class="rv-tt" id="rv-tt">Crear reel</div><button type="button" class="ia-btn" data-ia-btn aria-haspopup="true" title="Elegir la IA"><i></i><span>IA gratis</span></button><button class="rv-ib" id="rv-gear" aria-label="Ajustes">⚙</button></div>'
    + '<div class="rv-steps" id="rv-steps">' + STEPS.map(function (x) { return '<div><i></i>' + x + '</div>'; }).join('') + '</div>'
    + '<div class="rv-body" id="rv-body">'
    // PASO 1
    + '<div class="rv-page" data-p="1"><div id="rv-nube1"></div><div class="rv-h1">Sube tu tatuaje</div><p class="rv-p">Súbelos en el orden en que quieres que salgan: el primero abre el video y el último es el resultado. Puedes moverlos con ‹ ›.</p>'
    + '<div class="rv-two"><label class="rv-up" for="rv-file"><b>🎬 Videos</b><span>Puedes elegir varios</span></label><label class="rv-up" for="rv-file-p"><b>📷 Fotos</b><span>Puedes elegir varias</span></label></div><input type="file" id="rv-file" accept="video/*" multiple hidden><input type="file" id="rv-file-p" accept="image/*" multiple hidden>'
    + '<div class="rv-thumbs" id="rv-clips"></div><div class="rv-hint" id="rv-city-hint">📍 Toca el pin en los clips que son de tu ciudad: el video empezará hablándole a la gente de ahí.</div>'
    + '<div class="rv-lb">¿Qué tatuaje es? (opcional)</div><div class="rv-row"><input class="rv-in" id="rv-desc" placeholder="Ej. carpa koi con flor de cerezo"><button class="rv-mic" data-for="rv-desc" aria-label="Dictar">🎤</button></div>'
    + '<div class="rv-lb">¿Cuál es la historia? <b style="color:#f2f2f2;font-weight:500">(entre más cuentes, mejor queda)</b></div><div class="rv-row" style="align-items:flex-start"><textarea class="rv-in" id="rv-about" rows="4" style="resize:none" placeholder="¿Quién es el cliente, por qué se lo hizo y cuál fue el reto? Ej. llevaba años haciéndose tatuajes chiquitos y por fin se animó a una pieza grande: vamos a cubrirlos todos con una catrina"></textarea><button class="rv-mic" data-for="rv-about" aria-label="Dictar">🎤</button></div></div>'
    // PASO 2
    + '<div class="rv-page" data-p="2"><div class="rv-h1">Elige el estilo</div><p class="rv-p">Si no sabes, deja todo en «Automático»: la IA elige según tu tatuaje y lo que te ha gustado.</p>'
    + '<div class="rv-lb" style="margin-top:0">Formato del video</div><div class="rv-dd" id="rv-dd"><button class="rv-dd-h" id="rv-dd-h"></button><div class="rv-dd-l" id="rv-tpls"></div></div>'
    + '<div class="rv-lb">Look de la edición</div><div class="rv-looks" id="rv-looks"></div>'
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
    + '<div class="rv-it" data-a="tlib"><div class="e">📈</div><div class="t"><b>Audio en tendencia (al ritmo exacto)<i class="rv-tag">MEJOR</i></b><span>Guarda los audios que están pegando: corto el reel al ritmo exacto de ese audio y el resultado cae en el golpe. Luego le pones el audio oficial al publicar.</span></div><div class="r"></div></div>'
    + '<div class="rv-clone" id="rv-tl"><div class="rv-lb" style="margin-top:0">Tus audios en tendencia</div><div id="rv-tl-list"></div>'
    + '<details class="rv-more" style="margin-top:10px"><summary>＋ Agregar un audio en tendencia</summary><div class="in"><ol><li>Busca qué está pegando: <a class="rv-a" style="display:inline" target="_blank" rel="noopener" href="https://ads.tiktok.com/business/creativecenter/inspiration/popular/music/pc/es">canciones en tendencia de TikTok ↗</a> o en Reels los audios con la flechita ↗.</li><li>Guarda un video que use ese audio (TikTok: Compartir → Guardar video; Instagram: grabación de pantalla) o sube la canción.</li><li>Súbelo aquí: leo su ritmo y su golpe fuerte.</li></ol>'
    + '<input class="rv-in" id="rv-tl-name" placeholder="Nombre del audio (como aparece en IG/TikTok)"><div style="height:8px"></div><input class="rv-in" id="rv-tl-link" placeholder="Link (opcional)">'
    + '<button class="rv-b full" id="rv-tl-up" style="margin-top:10px">Subir el video o el audio</button><input type="file" id="rv-tl-file" accept="audio/*,video/*" hidden><div class="rv-msg" id="rv-tl-st"></div></div></details>'
    + '<div class="rv-lb">¿Cómo lo publicas?</div><div class="rv-seg" id="rv-tl-ns"><button data-n="1">Sin la canción (recomendado)</button><button data-n="0">Con la canción</button></div>'
    + '<div class="rv-hint">«Sin la canción»: le pones el audio oficial en Instagram/TikTok y cuenta como audio en tendencia. Te digo en qué segundo empezarlo para que todo cuadre.</div></div>'
    + '<div class="rv-it" data-a="trend"><div class="e">🔥</div><div class="t"><b>Le pongo un audio al publicar</b><span>Sin música: al subirlo a Instagram o TikTok le pones el audio que quieras.</span></div><div class="r"></div></div>'
    + '<div class="rv-it" data-a="clone" id="rv-a-clone" style="display:none"><div class="e">🔁</div><div class="t"><b>Audio del viral</b><span>El mismo audio del video que copiaste.</span></div><div class="r"></div></div>'
    + '<div class="rv-it" data-a="mine"><div class="e">🎵</div><div class="t"><b>Audio de un TikTok o mi canción</b><span id="rv-music-st">Usa el audio de cualquier video o canción; los cortes caen en cada golpe.</span></div><div class="r"></div></div>'
    + '<div class="rv-clone" id="rv-tk"><ol><li>Pega el link y ábrelo, o búscalo en TikTok.</li><li>En TikTok: Compartir → <b>Guardar video</b> (en Instagram: grabación de pantalla).</li><li>Súbelo aquí: tomo su audio completo y su ritmo.</li></ol>'
    + '<div class="rv-row"><input class="rv-in" id="rv-tk-link" placeholder="Link del TikTok (opcional)"><button class="rv-b g" id="rv-tk-open" style="flex:0 0 auto;padding:13px 16px">Abrir ↗</button></div>'
    + '<button class="rv-b full" id="rv-tk-up" style="margin-top:10px">Subir el video o el audio</button>'
    + '<div class="rv-hint">Con solo el link no se puede: TikTok no deja que una app web descargue sus videos.</div></div>'
    + '<div class="rv-it" data-a="beat"><div class="e">🥁</div><div class="t"><b>Música INKBOT</b><span>Libre de derechos, al ritmo de los cortes y con golpe en el resultado.</span></div><div class="r"></div></div>'
    + '<div class="rv-seg" id="rv-bstyle" style="display:none;flex-wrap:wrap;margin:8px 0 4px"><button data-b="auto">Automático</button><button data-b="taiko">Taiko japonés</button><button data-b="phonk">Phonk</button><button data-b="trap">Trap japonés</button><button data-b="lofi">Lo-fi</button><button data-b="drill">Drill</button><button data-b="dembow">Dembow</button><button data-b="epico">Épico</button></div>'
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
    + '<div class="rv-lb">Subtítulos de la voz</div><div class="rv-seg" id="rv-subs" style="flex-wrap:wrap"><button data-s="auto">Auto</button><button data-s="karaoke">Karaoke</button><button data-s="word">Palabra grande</button><button data-s="box">Caja</button><button data-s="clean">Limpio</button></div>'
    + '<div class="rv-lb">Intensidad de efectos</div><div class="rv-seg" id="rv-fx"><button data-f="">Auto</button><button data-f="suave">Suave</button><button data-f="normal">Normal</button><button data-f="intenso">Intenso</button></div>'
    + '<div class="rv-lb">Herramientas de edición</div><div class="rv-chips" id="rv-tools"></div><div class="rv-hint">Si no eliges ninguna, la IA escoge las mejores para cada reel (y varía para que no se repitan).</div>'
    + '<div class="rv-lb">Sonido real de tus clips (la máquina)</div><div class="rv-seg" id="rv-amb"><button data-a="auto">Bajito</button><button data-a="alto">Alto</button><button data-a="no">No</button></div>'
    + '<div class="rv-lb">Editor en la nube</div><div class="rv-seg" id="rv-editor"><button data-e="pro">Profesional</button><button data-e="clasico">Clásico</button></div>'
    + '<div class="rv-lb">Estabilizar clips movidos</div><div class="rv-seg" id="rv-stab"><button data-s="auto">Auto</button><button data-s="si">Siempre</button><button data-s="no">No</button></div>'
    + '<div class="rv-lb">Loop perfecto (el final se une con el inicio)</div><div class="rv-seg" id="rv-loop"><button data-l="1">Sí</button><button data-l="0">No</button></div>'
    + '<div class="rv-lb">Calidad</div><div class="rv-seg" id="rv-fps"><button data-f="auto">Auto</button><button data-f="60">60 fps</button><button data-f="30">30 fps</button></div><div class="rv-hint">Auto: 60 fps si todos tus clips son de 60 (más fluido, tarda más en crear).</div>'
    + '<div class="rv-lb">Tu logo en el video</div><div class="rv-seg" id="rv-logo"><button data-l="final">Al final</button><button data-l="siempre">Siempre</button><button data-l="no">No</button></div>'
    + '<div class="rv-hint">Usa el logo que tienes en INKBOT (gato samurái por defecto). Se cambia en el menú principal → Diseño.</div>'
    + '</div></details></div>'
    // PASO 4 · crear / resultado
    + '<div class="rv-page rv-make" data-p="4"><div id="rv-making"><div class="rv-h1" id="rv-mk-t">Creando tu reel</div><p class="rv-p" style="margin-bottom:6px">La pantalla se queda encendida. Si minimizas la app, se pausa y sigue sola cuando regreses. Al terminar se guarda en ⚙ Tus reels.</p>'
    + '<canvas class="rv-live" id="rv-live" width="180" height="320"></canvas><div class="rv-bar"><i id="rv-bar"></i></div>'
    + '<ul class="rv-chk" id="rv-chk"><li data-k="analiza">Buscando los mejores momentos</li><li data-k="plan">Viendo tus clips y escribiendo el guion</li><li data-k="voz">Grabando la voz</li><li data-k="arma">Armando los cortes al ritmo</li><li data-k="render">Creando el video</li></ul><div class="rv-msg" id="rv-msg"></div></div>'
    + '<div id="rv-results" style="text-align:left"></div><div id="rv-nube4" style="text-align:left"></div></div>'
    + '</div>'
    + '<div class="rv-foot" id="rv-foot"><button class="rv-b g" id="rv-prev">Atrás</button><button class="rv-b g" id="rv-cloud" style="display:none">Crear aquí</button><button class="rv-b" id="rv-next">Siguiente</button></div>'
    // HOJA DE AJUSTES
    + '<div class="rv-sheet" id="rv-sheet"><div class="rv-top"><span style="width:40px"></span><div class="rv-tt">Ajustes</div><button class="rv-ib" id="rv-sheet-x">✕</button></div><div class="rv-body"><div class="rv-page on">'
    + '<div class="rv-sec"><h3>🎯 Ganchos que funcionan</h3><div id="rv-hooklab"></div></div>'
    + '<div class="rv-sec"><h3>Tus reels</h3><p class="rv-p">Los últimos 8 quedan guardados en tu celular (⬇). Pon las vistas cuando los publiques: la app aprende qué te funciona.</p><div id="rv-hist"></div></div>'
    + '<div class="rv-sec"><h3>Tu marca</h3>'
    + '<div class="rv-lb">Usuario</div><input class="rv-in" id="rv-c-handle"><div class="rv-lb">Ciudad</div><input class="rv-in" id="rv-c-ciudad"><div class="rv-lb">Estilo</div><input class="rv-in" id="rv-c-estilo"><div class="rv-lb">Texto final</div><input class="rv-in" id="rv-c-cta">'
    + '<div class="rv-lb">Texto final («Agenda por DM»)</div><div class="rv-seg" id="rv-c-marca"><button data-m="1">Sí</button><button data-m="0">No</button></div></div>'
    + '<div class="rv-sec"><h3>Voz</h3><p class="rv-p">La voz natural ya es gratis y sin llaves. Opcional: con una llave gratis de Google AI Studio se usa la voz premium de Google.</p><input class="rv-in" id="rv-c-gem" type="password" placeholder="Llave gratis de Gemini (AIza…)"><div style="height:8px"></div><input class="rv-in" id="rv-c-eleven" type="password" placeholder="Llave de ElevenLabs (opcional)"><div style="height:8px"></div><input class="rv-in" id="rv-c-evoice" placeholder="ID de TU voz clonada en ElevenLabs (opcional)"><div class="rv-hint">Tu propia voz conecta más con tus clientes. En elevenlabs.io → Voices → «Instant Voice Clone» graba 1–2 minutos hablando normal y copia aquí su «Voice ID». Si está puesta, todos tus reels narran con tu voz.</div></div>'
    + '<div class="rv-sec"><h3>🧠 Tu cerebro de tatuaje</h3><div class="rv-p" id="rv-brain" style="white-space:pre-wrap;max-height:260px;overflow:auto"></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="rv-b g" id="rv-brain-go" style="padding:10px 14px">Aprender ahora</button><a class="rv-b g" href="../Neural-Brain-Claude/" target="_blank" rel="noopener" style="padding:10px 14px;text-decoration:none">Abrir Neural Brain</a></div></div>'
    + '<div class="rv-sec"><h3>Lo que la app aprendió de ti</h3><div class="rv-p" id="rv-learn" style="white-space:pre-wrap"></div><button class="rv-b g" id="rv-learn-reset" style="padding:10px 14px">Olvidar mis gustos</button></div>'
    + '<div class="rv-sec"><h3>👁 La IA ve tus clips</h3><p class="rv-p">Antes de editar, la IA mira cuadros de tus clips: encuentra la reacción del cliente, el mejor momento del resultado, cada etapa y lo que de verdad se ve, para cortar y escribir mejor. Usa tu llave de Gemini o Groq (o la IA gratis). Solo se mandan cuadros pequeños, no el video.</p><div class="rv-seg" id="rv-c-vis"><button data-o="1">Sí</button><button data-o="0">No</button></div></div>'
    + '<div class="rv-sec"><h3>IA de textos</h3><p class="rv-p" id="rv-ai-info"></p></div>'
    + '<div class="rv-sec"><h3>¿Qué está pegando?</h3><a class="rv-a" target="_blank" rel="noopener" href="https://ads.tiktok.com/business/creativecenter/inspiration/popular/music/pc/es">Canciones en tendencia de TikTok ↗</a><a class="rv-a" target="_blank" rel="noopener" href="https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/es">Hashtags en tendencia de TikTok ↗</a><p class="rv-p" style="margin-top:6px">En Instagram, los audios con la flechita ↗ son los que están en tendencia.</p></div>'
    + '<button class="rv-b full" id="rv-c-save">Guardar</button></div></div></div>';
  document.body.appendChild(root);
  wire(); loadFonts(); loadLogo();
}

var UI = { step: 1 };
function go(n) {
  UI.step = n;
  $$('.rv-page[data-p]', root).forEach(function (p) { p.classList.toggle('on', +p.dataset.p === n); });
  $$('#rv-steps div', root).forEach(function (d, i) { d.classList.toggle('on', i + 1 === n); d.classList.toggle('ok', i + 1 < n || n === 4); });
  $('#rv-steps').style.display = n === 4 ? 'none' : 'flex';
  $('#rv-tt').textContent = n === 4 ? (S.busy ? 'Creando…' : 'Tu reel') : 'Crear reel';
  footer(); $('#rv-body').scrollTop = 0;
  if (n === 1 || n === 4) NUBE.list();
}
function footer() {
  var prev = $('#rv-prev'), next = $('#rv-next'), n = UI.step;
  $('#rv-foot').style.display = n === 4 && S.busy ? 'none' : 'flex';
  prev.style.display = n === 1 ? 'none' : 'block';
  var cb = $('#rv-cloud'); var enNube = n === 3 && !NUBE.busy; if (cb) cb.style.display = enNube ? 'block' : 'none'; // la nube es lo normal; en el celular, solo si lo eliges
  if (n === 1) { next.textContent = 'Siguiente'; next.disabled = !S.clips.length; }
  else if (n === 2) { next.textContent = 'Siguiente'; next.disabled = false; prev.textContent = 'Atrás'; }
  else if (n === 3) { next.textContent = enNube ? '☁️ Crear en la nube' : S.versions > 1 ? 'Crear ' + S.versions + ' aquí' : 'Crear aquí'; next.disabled = false; prev.textContent = 'Atrás'; NUBE.warm(); }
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
    if (UI.step === 3) return NUBE.busy ? createAll() : NUBE.send();
    if (UI.step === 4) return go(2);
  };
  $('#rv-cloud').onclick = function () { createAll(); };
  $('#rv-gear').onclick = function () { fillSettings(); $('#rv-sheet').classList.add('on'); };
  $('#rv-sheet-x').onclick = function () { $('#rv-sheet').classList.remove('on'); };
  $('#rv-file').onchange = $('#rv-file-p').onchange = function (e) { addFiles(e.target.files); e.target.value = ''; };
  // lo que escribes o dictas se guarda al momento: si la app se cierra o se recarga, al volver sigue ahí (se borra al mandar el reel o con «Nuevo tatuaje»)
  $('#rv-desc').oninput = function (e) { S.desc = e.target.value.trim(); guardaBorr(); };
  $$('.rv-mic', root).forEach(function (b) { b.onclick = function () { dictate(b); }; });
  $('#rv-about').oninput = function (e) { S.about = e.target.value.trim(); guardaBorr(); };
  var bo = lsGet(LS.borr, null); if (bo && !S.desc && !S.about) { $('#rv-desc').value = S.desc = bo.desc || ''; $('#rv-about').value = S.about = bo.about || ''; }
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
  $('#rv-tl-up').onclick = function () { $('#rv-tl-file').click(); };
  $('#rv-tl-file').onchange = function (e) {
    var f = e.target.files[0]; e.target.value = ''; if (!f) return; var st = $('#rv-tl-st'); st.textContent = 'Leyendo el ritmo del audio…';
    addTrend(f, $('#rv-tl-name').value.trim(), $('#rv-tl-link').value.trim()).then(function (t) { st.textContent = '✓ Guardado: ' + t.name + ' · ' + t.bpm + ' BPM · golpe fuerte en ' + mmss(t.drop); $('#rv-tl-name').value = ''; $('#rv-tl-link').value = ''; renderTrends(); })
      .catch(function (er) { st.textContent = '⚠ No pude leer ese audio (' + er.message + '). Prueba con otro video o un MP3.'; });
  };
  segWire('#rv-tl-ns', 'n', function (v) { S.noSong = v === '1'; }, function () { return S.noSong === false ? '0' : '1'; });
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
  segWire('#rv-subs', 's', function (v) { CFG.subs = v; saveCfg(); }, function () { return CFG.subs || 'auto'; });
  segWire('#rv-fx', 'f', function (v) { CFG.fx = v; saveCfg(); }, function () { return CFG.fx || ''; });
  segWire('#rv-amb', 'a', function (v) { CFG.ambient = v; saveCfg(); }, function () { return CFG.ambient || 'auto'; });
  segWire('#rv-editor', 'e', function (v) { CFG.editor = v; saveCfg(); }, function () { return CFG.editor === 'clasico' ? 'clasico' : 'pro'; });
  segWire('#rv-stab', 's', function (v) { CFG.stab = v; saveCfg(); }, function () { return CFG.stab || 'auto'; });
  segWire('#rv-loop', 'l', function (v) { CFG.loop = v === '1'; saveCfg(); }, function () { return CFG.loop === false ? '0' : '1'; });
  segWire('#rv-fps', 'f', function (v) { CFG.fps = v; saveCfg(); }, function () { return CFG.fps || 'auto'; });
  segWire('#rv-logo', 'l', function (v) { CFG.logo = v; saveCfg(); LOGO.p = null; loadLogo(); }, function () { return CFG.logo || 'final'; });
  $('#rv-hname').textContent = CFG.handle;
  $('#rv-listen').onclick = function () {
    var b = this; if (b.disabled) return; b.disabled = true; b.textContent = '…';
    narrate('Hola, así quedó este tatuaje. ¿Qué te parece? Agenda tu cita por mensaje.', function (m) { $('#rv-vnat').innerHTML = '<div class="rv-ok" style="color:#E8B64A">' + esc(m) + '</div>'; })
      .then(function (r) { renderVoice(); var a = new Audio(URL.createObjectURL(new Blob([toWav(r.buffer, 15)], { type: 'audio/wav' }))); a.play(); toast(r.engine); })
      .catch(function (e) { renderVoice(); toast('No se pudo: ' + e.message); }).then(function () { b.disabled = false; b.textContent = '▶ Escuchar'; });
  };
  renderVoice();
  segWire('#rv-c-vis', 'o', function (v) { CFG.vision = v === '1'; saveCfg(); }, function () { return CFG.vision === false ? '0' : '1'; });
  segWire('#rv-c-marca', 'm', function (v) { CFG.marca = v === '1'; saveCfg(); }, function () { return CFG.marca ? '1' : '0'; });
  $('#rv-hooks-ai').onclick = function () {
    var b = this; b.disabled = true; b.textContent = '✨ Escribiendo… (la IA gratis puede tardar ~1 min)';
    aiHooks().then(function (g) { S.hooksAI = g; S.hook = ''; renderHooks(); }).catch(function (e) { toast('IA: ' + e.message); })
      .then(function () { b.disabled = false; b.textContent = '✨ Proponer textos con IA'; });
  };
  $('#rv-hook-own').oninput = function (e) { S.hook = e.target.value.trim(); $$('.rv-chip', $('#rv-hooks')).forEach(function (c) { c.classList.toggle('on', !S.hook && c.dataset.h === ''); }); };
  $('#rv-c-save').onclick = function () {
    ['handle', 'ciudad', 'estilo', 'cta'].forEach(function (k) { CFG[k] = $('#rv-c-' + k).value.trim(); });
    $('#rv-hname').textContent = CFG.handle; CFG.elevenKey = $('#rv-c-eleven').value.trim(); CFG.elevenVoice = $('#rv-c-evoice').value.trim(); setGemKey($('#rv-c-gem').value.trim()); saveCfg(); renderVoice(); fitCache = {}; renderHooks(); toast('Guardado'); $('#rv-sheet').classList.remove('on');
  };
  renderTpls(); renderLooks(); renderTools(); renderHooks(); renderAudio(); renderClips(); go(1);
}
function setGemKey(k) {
  CFG.geminiKey = k || ''; saveCfg();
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
    + (function () { var ls = LEARN.styles || {}, best = STYLE_KEYS.filter(function (k) { return (ls[k] || 0) > .4; }).sort(function (a, b) { return ls[b] - ls[a]; }); return best.length ? ' · Looks favoritos: ' + best.slice(0, 3).map(function (k) { return STYLES[k].name; }).join(', ') : ''; })()
    + (LEARN.subs ? ' · Subtítulos: ' + (SUBS_STYLES[LEARN.subs] || '').toLowerCase() : '') + (LEARN.fx && LEARN.fx !== 'normal' ? ' · Efectos: ' + LEARN.fx : '')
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
  $('#rv-learn-reset').onclick = function () { LEARN = { cuts: -1, speed: 0, trans: 0, ramp: 0, teaser: null, durMul: 1, notes: [], styles: {}, fx: 'normal', tools: {}, hookTypes: {} }; saveLearn(); $('#rv-learn').textContent = learnText(); toast('Listo, empiezo de cero'); };
  ['handle', 'ciudad', 'estilo', 'cta'].forEach(function (k) { $('#rv-c-' + k).value = CFG[k] || ''; });
  $('#rv-c-eleven').value = CFG.elevenKey || ''; $('#rv-c-evoice').value = CFG.elevenVoice || ''; $('#rv-c-gem').value = CFG.geminiKey || '';
  var I = window.INKAI; $('#rv-ai-info').textContent = I && I.isMine && I.isMine() ? 'Ahora usa tu IA: ' + I.PROV[I.active()].label + '.' : 'Gratis, sin cuentas ni ventanas. Para usar la tuya, elígela arriba a la derecha.';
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
var LOOK_SAMPLE = { manga: '<i>¡BAM!</i>', lujo: '<i>KOI</i>', viral: '<i>ASÍ <u>QUEDÓ</u></i>', cine: '<i>KOI</i>', japones: '<i>彫</i>', oscuro: '<i>DARK</i>', minimal: '<i>Koi</i>', neon: '<i>NEÓN</i>' };
function renderLooks() {
  var box = $('#rv-looks'); if (!box) return;
  var items = [{ k: 'auto', name: 'Automático', desc: 'La IA elige el look que mejor le queda a tu tatuaje.', sw: '', em: '✨' }].concat(STYLE_KEYS.map(function (k) { var st = STYLES[k]; return { k: k, name: st.name, desc: st.desc, sw: st.sw }; }));
  box.innerHTML = items.map(function (it) {
    return '<button class="rv-look' + ((S.style || 'auto') === it.k ? ' on' : '') + '" data-s="' + it.k + '"><span class="sw ' + it.k + '"' + (it.sw ? ' style="background:' + it.sw + '"' : '') + '>' + (it.k === 'auto' ? '<i>✨</i>' : LOOK_SAMPLE[it.k]) + '</span><b>' + esc(it.name) + '</b><small>' + esc(it.desc) + '</small></button>';
  }).join('');
  $$('.rv-look', box).forEach(function (b) { b.onclick = function () { S.style = b.dataset.s; renderLooks(); }; });
}
function renderTools() {
  var box = $('#rv-tools'); if (!box) return; var on = S.tools || [];
  box.innerHTML = '<button class="rv-chip' + (!on.length ? ' on' : '') + '" data-t="">✨ Automático</button>' + TOOL_KEYS.map(function (k) { return '<button class="rv-chip' + (on.indexOf(k) >= 0 ? ' on' : '') + '" data-t="' + k + '" title="' + esc(TOOLS[k].desc) + '">' + TOOLS[k].emoji + ' ' + esc(TOOLS[k].name) + '</button>'; }).join('');
  $$('.rv-chip', box).forEach(function (b) { b.onclick = function () { var k = b.dataset.t; if (!k) S.tools = []; else { S.tools = (S.tools || []).slice(); var i = S.tools.indexOf(k); if (i >= 0) S.tools.splice(i, 1); else S.tools.push(k); } renderTools(); }; });
}
function renderHooks() {
  var box = $('#rv-hooks'); if (!box) return;
  var list = S.hooksAI.length ? S.hooksAI : (S.tpl === 'auto' ? [] : getTpl(S.tpl).hooks.map(function (x) { return fillVars(x); }));
  var own = $('#rv-hook-own'); if (own) own.value = '';
  var proven = topHooks(4);
  box.innerHTML = '<button class="rv-chip' + (!S.hook && !S.hookModel ? ' on' : '') + '" data-h="">Automático</button>' + proven.map(function (x) { return '<button class="rv-chip' + (S.hookModel === x.hook ? ' on' : '') + '" data-m="' + esc(x.hook) + '">🏆 ' + hookHTML(x.hook) + '</button>'; }).join('') + list.map(function (h) { return '<button class="rv-chip' + (S.hook === h ? ' on' : '') + '" data-h="' + esc(h) + '">' + hookHTML(h) + '</button>'; }).join('');
  $$('.rv-chip', box).forEach(function (c) { c.onclick = function () { if (c.dataset.m != null) { S.hookModel = c.dataset.m; S.hook = ''; } else { S.hook = c.dataset.h; S.hookModel = ''; } $$('.rv-chip', box).forEach(function (x) { x.classList.toggle('on', x === c); }); }; });
}
function renderTrends() {
  var box = $('#rv-tl-list'); if (!box) return; var a = trendList();
  if (!S.trendId && a[0]) S.trendId = a[0].id;
  box.innerHTML = a.length ? a.map(function (t) {
    var days = Math.floor((Date.now() - t.date) / 864e5), avg = trendStats(t.id);
    return '<div class="rv-row-it' + (S.trendId === t.id ? ' on' : '') + '" data-id="' + t.id + '" style="border:1px solid #222;border-radius:12px;margin-bottom:6px"><span class="e">🎵</span><span class="t"><b>' + esc(t.name) + '</b><small>' + t.bpm + ' BPM · ' + Math.round(t.dur) + ' s · golpe en ' + mmss(t.drop) + ' · ' + (days ? 'hace ' + days + ' día' + (days > 1 ? 's' : '') : 'hoy') + (t.uses ? ' · ' + t.uses + ' reel' + (t.uses > 1 ? 's' : '') : '') + (avg ? ' · ' + avg + ' vistas prom.' : '') + (days >= 21 ? ' · ⚠ puede que ya no esté en tendencia' : '') + '</small></span><button class="del" data-del="' + t.id + '" aria-label="Borrar">✕</button></div>';
  }).join('') : '<p class="rv-p" style="margin:0">Aún no guardas audios. Agrega uno abajo 👇</p>';
  $$('.rv-row-it', box).forEach(function (el) { el.onclick = function (e) {
    if (e.target.dataset.del) { var id = e.target.dataset.del; IDB.del(id); saveTrendList(trendList().filter(function (x) { return x.id !== id; })); if (S.trendId === id) S.trendId = ''; renderTrends(); return; }
    S.trendId = el.dataset.id; renderTrends(); }; });
}
function renderAudio() {
  var tt = S.tpl !== 'auto' && getTpl(S.tpl), ca = $('#rv-a-clone'); if (ca) ca.style.display = tt && tt.hasAudio ? 'flex' : 'none';
  var tk = $('#rv-tk'); if (tk) tk.classList.toggle('on', S.audio === 'mine');
  var tlp = $('#rv-tl'); if (tlp) { tlp.classList.toggle('on', S.audio === 'tlib'); if (S.audio === 'tlib') renderTrends(); }
  $$('.rv-it', $('#rv-audio')).forEach(function (o) { o.classList.toggle('on', o.dataset.a === S.audio); });
  var bs = $('#rv-bstyle'); if (bs) { bs.style.display = S.audio === 'beat' ? 'flex' : 'none'; $$('button', bs).forEach(function (b) { b.classList.toggle('on', b.dataset.b === (S.beatStyle || 'auto')); }); }
}
function guardaBorr() { var d = $('#rv-desc').value.trim(), a = $('#rv-about').value.trim(); if (d || a) lsSet(LS.borr, { desc: d, about: a, at: Date.now() }); else try { localStorage.removeItem(LS.borr); } catch (e) {} }
function resetAll() {
  S.clips.forEach(function (c) { try { URL.revokeObjectURL(c.url); } catch (e) {} });
  S.results.forEach(function (r) { try { URL.revokeObjectURL(r.url); } catch (e) {} });
  S.clips = []; S.results = []; S.vision = null; S.hookModel = ''; S.desc = ''; S.about = ''; $('#rv-desc').value = ''; $('#rv-about').value = ''; guardaBorr(); $('#rv-results').innerHTML = ''; renderClips();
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
  if (S.audio === 'tlib' && !trendList().some(function (x) { return x.id === S.trendId; })) return toast('Elige o agrega un audio en tendencia');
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
    try { localStorage.removeItem(LS.borr); } catch (e) {} // el reel ya quedó: el borrador no debe salir en el siguiente tatuaje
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
      + (r.styleName ? '<div class="st">' + r.styleEmoji + ' ' + esc(r.styleName) + (r.look && r.look.subs && r.voice ? ' · subtítulos ' + esc((SUBS_STYLES[r.look.subs] || '').toLowerCase()) : '') + (r.look && r.look.fx && r.look.fx !== 'normal' ? ' · efectos ' + r.look.fx : '') + '</div>' : '')
      + (r.tools && r.tools.length ? '<div class="st" style="margin-left:6px">🧰 ' + r.tools.map(function (k) { return TOOLS[k] ? TOOLS[k].emoji + ' ' + esc(TOOLS[k].name) : ''; }).join(' · ') + '</div>' : '')
      + '<div class="rv-acts"><button class="rv-b" data-act="share">Compartir a Instagram / TikTok</button><button class="rv-b g" data-act="dl" aria-label="Descargar">⬇</button></div>'
      + (r.okMsg ? '<div class="rv-ok">' + esc(r.okMsg) + '</div>' : '')
      + (r.seen ? '<div class="rv-card"><div class="l">👁 Lo que vio la IA en tus clips' + (r.seenBy ? ' · ' + esc(r.seenBy) : '') + '</div>' + esc(r.seen) + (r.seenWarn && r.seenWarn.length ? '\n⚠ ' + esc(r.seenWarn.join(' · ')) : '') + '</div>' : (r.visionErr ? '<div class="rv-warn">👁 La IA no pudo ver tus clips (' + esc(r.visionErr.slice(0, 90)) + '). Se editó con el análisis normal. Con tu llave gratis de Gemini o Groq la ve siempre.</div>' : ''))
      + (r.warn ? '<div class="rv-warn">⚠ ' + esc(r.warn) + '</div>' : '')
      + '<div class="rv-card"><div class="l">Caption<button data-cp="1">Copiar</button></div>' + esc(p.caption + '\n\n' + p.hashtags.join(' ')) + '</div>'
      + '<div class="rv-card"><div class="l">Cuándo publicarlo</div>' + esc(cap(p.day) + ' · ' + p.time) + '</div>'
      + (r.trendTip ? '<div class="rv-card"><div class="l">📈 Cómo ponerle el audio en tendencia<button data-cpt="1">Copiar</button></div>' + esc(r.trendTip) + '</div>' : '')
      + (r.audioMode === 'trend' ? '<div class="rv-card"><div class="l">Qué audio ponerle en IG / TikTok</div>' + esc(p.audioTip) + (r.voice ? '\nBaja ese audio a ~20 % para que se escuche la voz.' : '') + '</div>' : '')
      + '<div class="rv-edit"><div class="l">✏️ ¿Qué le cambio?</div>'
      + '<div class="rv-chips">' + ['Menos cortes', 'Más dinámico', 'Más cámara lenta', 'Empieza con el resultado', 'No muestres el final al inicio', 'Más corto', 'Más largo', 'Otro gancho', 'Voz de mujer', 'Voz de hombre'].map(function (q) { return '<button class="rv-chip" data-q="' + q + '">' + q + '</button>'; }).join('') + '</div>'
      + '<div class="rv-lb" style="margin:12px 0 6px">Look</div><div class="rv-chips">' + ['Otro estilo', 'Más cinematográfico', 'Estilo japonés', 'Estilo manga', 'Lujo dorado', 'Más oscuro', 'Ponle contador de horas', 'Blanco y negro al inicio', 'Con pétalos de sakura', 'Rodea el detalle', 'Antes y después deslizable', 'Emojis', 'Quita los stickers', 'Más efectos', 'Menos efectos', 'Otra letra', 'Subtítulos grandes', 'Blanco y negro', 'Más color', 'Sin barras de cine', 'Logo siempre'].filter(function (q) { return !(q === 'Sin barras de cine' && !(r.look && r.look.bars)) && !(q === 'Subtítulos grandes' && !r.voice); }).map(function (q) { return '<button class="rv-chip lk" data-q="' + q + '">' + q + '</button>'; }).join('') + '</div>'
      + '<div class="rv-row" style="align-items:flex-start;margin-top:10px"><textarea class="rv-in" id="rv-ed-' + i + '" rows="2" style="resize:none" placeholder="Escríbelo o díctalo: «menos cortes y que el final dure más»"></textarea><button class="rv-mic" data-for="rv-ed-' + i + '" aria-label="Dictar">🎤</button></div>'
      + '<button class="rv-b full" data-act="edit" style="margin-top:10px">Aplicar cambios</button><div class="rv-msg" id="rv-ed-st-' + i + '"></div></div>'
      + (r.ab ? '<div class="rv-card"><div class="l">🧪 Prueba A/B · esta es la versión ' + r.ab.v + '</div>Publica A como reel normal y B como «Reel de prueba» de Instagram (solo lo ven quienes no te siguen), o publícalas con 2 o 3 días de diferencia a la misma hora. Luego pon sus vistas y su tasa de omisión en ⚙ › Tus reels: te digo cuál ganó y aprendo qué tipo de gancho te funciona.</div>' : '<button class="rv-b g full" data-act="ab" style="margin-top:12px">🧪 Probar otro gancho (A/B)</button>')
      + '<div class="rv-rate">¿Te gustó? <button data-rate="2">🔥</button><button data-rate="1">👍</button><button data-rate="-1">👎</button></div></div>';
  }).join('');
  $$('.rv-res', box).forEach(function (el) {
    var r = S.results[+el.dataset.i];
    $$('button', el).forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.act === 'dl') download(r);
        else if (b.dataset.act === 'share') share(r);
        else if (b.dataset.act === 'ab') abTest(+el.dataset.i);
        else if (b.dataset.cp) copy(r.plan.caption + '\n\n' + r.plan.hashtags.join(' '));
        else if (b.dataset.cpt) copy(r.trendTip);
        else if (b.dataset.q) { var ta = $('#rv-ed-' + el.dataset.i); ta.value = (ta.value ? ta.value.replace(/[.\s]*$/, '') + ', ' : '') + b.dataset.q.toLowerCase(); }
        else if (b.dataset.act === 'edit') applyEdit(+el.dataset.i, $('#rv-ed-' + el.dataset.i).value.trim());
        else if (b.classList.contains('rv-mic')) dictate(b);
        else if (b.dataset.rate) { rate(r.id, +b.dataset.rate); $$('[data-rate]', el).forEach(function (x) { x.classList.toggle('on', x === b); }); }
      };
    });
  });
}
// ── Pedirle cambios al reel (escrito o dictado) y que aprenda tus gustos ──
var TOOL_RX = [['colorpop', /blanco y negro (al|en el) (inicio|principio|proceso)|de blanco y negro a color|color pop/], ['contador', /contador|reloj|cuenta (de )?las horas/], ['ubicacion', /ubicaci[oó]n|etiqueta (de|con) (mi )?ciudad/],
  ['comentario', /burbuja|respondiendo|respuesta a (un )?comentario/], ['pregunta', /sticker de pregunta|caja de pregunta|pregunta al final/], ['emojis', /emojis?/], ['rodear', /c[ií]rculo|rodea|flecha|se[nñ]ala el/],
  ['deslizador', /deslizable|barra que desliza|desliza(dor)?|comparaci[oó]n/], ['zoomdetalle', /zoom al detalle|acercamiento|acerca(te)? al (detalle|tatuaje)/], ['rayos', /rayos|luz detr[aá]s/],
  ['particulas', /p[eé]talos|sakura|chispas|part[ií]culas|polvo dorado|brillitos/], ['velocidad', /l[ií]neas de velocidad/], ['latido', /latido|coraz[oó]n/], ['cuenta', /cuenta regresiva|3,? 2,? 1/], ['parte', /parte (1|uno)|como serie/], ['titulo', /nombre del dise[nñ]o|t[ií]tulo (del|sobre el) (dise[nñ]o|resultado)/]];
function parseLocal(t) {
  t = ' ' + String(t || '').toLowerCase() + ' ';
  var c = { cortes: 0, velocidad: 0, transiciones: 0, rampa: 0, abrir: 'igual', dur: 0, durRel: 0, voz: 'igual', gancho: '', otroGancho: false, aprender: [], estilo: 'igual', subs: 'igual', efectos: 'igual', color: 'igual', barras: 'igual', letra: false, logo: 'igual' };
  // look de la edición
  if (/otro estilo|cambia el estilo|otro look|cambia el look/.test(t)) c.estilo = 'otro';
  else if (/cinematogr|de cine\b|pel[ií]cula|cinem/.test(t)) c.estilo = 'cine';
  else if (/manga|anime|c[oó]mic/.test(t)) c.estilo = 'manga';
  else if (/lujo|dorado|premium|[eé]pico/.test(t)) c.estilo = 'lujo';
  else if (/japon[eé]s|tinta|sumi|oriental|irezumi/.test(t)) c.estilo = 'japones';
  else if (/m[aá]s oscuro|oscuro|phonk|dark|siniestr|terror/.test(t)) c.estilo = 'oscuro';
  else if (/minimal|elegante|limpio|sobrio|sencillo|discreto/.test(t) && !/subt[ií]tulo/.test(t)) c.estilo = 'minimal';
  else if (/ne[oó]n/.test(t) && !/subt[ií]tulo/.test(t)) c.estilo = 'neon';
  else if (/estilo viral|m[aá]s viral|tipo tiktok|m[aá]s llamativo/.test(t)) c.estilo = 'viral';
  if (/sin barras|quita las barras|sin franjas/.test(t)) c.barras = 'no'; else if (/barras de cine|letterbox|franjas negras|con barras/.test(t)) c.barras = 'si';
  if (/m[aá]s efectos|m[aá]s intenso|efectos? fuertes?/.test(t)) c.efectos = 'intenso'; else if (/menos efectos|m[aá]s sutil|efectos? suaves?|sin efectos/.test(t)) c.efectos = 'suave';
  if (/subt[ií]tulos? (m[aá]s )?grandes?|palabra por palabra|una palabra a la vez/.test(t)) c.subs = 'word';
  else if (/subt[ií]tulos? (con|en) (caja|fondo)|caja blanca|fondo blanco/.test(t)) c.subs = 'box';
  else if (/subt[ií]tulos? (m[aá]s )?(peque|discret|chic|limpio|fino)/.test(t)) c.subs = 'clean';
  else if (/karaoke/.test(t)) c.subs = 'karaoke'; else if (/subt[ií]tulos? ne[oó]n/.test(t)) c.subs = 'neon';
  if (/blanco y negro|b\/n|sin color|escala de grises/.test(t)) c.color = 'mono'; else if (/m[aá]s color|m[aá]s saturad|colores? (m[aá]s )?vivos?/.test(t)) c.color = 'punch';
  else if (/m[aá]s c[aá]lido|tono c[aá]lido/.test(t)) c.color = 'calido'; else if (/colores? natural|color real/.test(t)) c.color = 'base'; else if (/vintage|retro|antiguo/.test(t)) c.color = 'vintage';
  if (/otra letra|otra fuente|otro tipo de letra|cambia la letra|otro estilo de texto|otros textos animados/.test(t)) c.letra = true;
  // herramientas: «ponle contador», «quita los emojis», «con pétalos de sakura»…
  c.toolsAdd = []; c.toolsDel = [];
  TOOL_RX.forEach(function (tr) { var m = t.match(tr[1]); if (!m) return; var pre = t.slice(Math.max(0, m.index - 22), m.index); (/(sin|quita\w*|no (pongas|uses|quiero|me gusta)|elimina\w*|borra\w*)\s+(el |la |los |las |un |una |esa? |esos? )?$/.test(pre) ? c.toolsDel : c.toolsAdd).push(tr[0]); });
  if (/(quita|sin|elimina)\w* (los |todos los )?stickers|menos cosas encima|m[aá]s limpio/.test(t)) c.toolsDel = c.toolsDel.concat(['comentario', 'pregunta', 'rodear', 'titulo', 'parte', 'ubicacion', 'contador', 'cuenta']);
  if (c.toolsAdd.indexOf('colorpop') >= 0 && c.color === 'mono') c.color = 'igual';
  c.particles = /sakura|p[eé]talos/.test(t) ? 'sakura' : /chispas|fuego|brasas/.test(t) ? 'chispas' : /polvo dorado|brillitos|destellos dorados/.test(t) ? 'oro' : '';
  if (/sin logo|quita (el|mi) logo/.test(t)) c.logo = 'no'; else if (/logo siempre|logo en la esquina|logo todo el video/.test(t)) c.logo = 'siempre'; else if (/logo al final/.test(t)) c.logo = 'final';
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
      + '\nREEL ACTUAL: formato ' + r.tplName + ', look de edición ' + (r.styleName || '—') + ', ' + Math.round(r.T) + ' s, gancho "' + (r.plan.hook || '') + '", ' + (r.voice ? 'con voz' : 'sin voz') + '.\n'
      + 'Responde SOLO JSON: {"cortes":-2..2 (negativo = menos cortes/tomas más largas),"velocidad":-2..2 (negativo = más lento/natural),"transiciones":-2..2,"camara_lenta":-2..2 (rampas de velocidad: negativo = velocidad pareja),"abrir_con_resultado":"igual|si|no","duracion_seg":número o 0,'
      + '"voz":"igual|hombre|mujer|sin|con","gancho":"nuevo gancho si lo pide (máx 8 palabras, *palabra clave* entre asteriscos) o vacío","narracion":"instrucción para reescribir la narración si lo pide, o vacío",'
      + '"estilo":"igual|viral|cine|japones|oscuro|minimal|neon|manga|lujo|otro (look de la edición: viral dinámico, cinematográfico, japonés con tinta, oscuro/phonk, minimal elegante, neón, manga/anime, lujo dorado)","agregar_herramientas":["claves de: ' + TOOL_KEYS.join(', ') + '"],"quitar_herramientas":["claves"],"subtitulos":"igual|karaoke|word (palabra grande)|box (caja blanca)|clean (limpio y pequeño)|neon","efectos":"igual|suave|normal|intenso","color":"igual|base|calido|punch|suave|mono|vintage|cine","barras":"igual|si|no (barras de cine)","letra":"igual|otra","logo":"igual|final|siempre|no",'
      + '"caption":"instrucción para cambiar el caption si lo pide, o vacío","aprender":"regla corta de gusto GENERAL que sirva para futuros reels (ej. prefiere tomas largas), o vacío si es algo solo de este video","resumen":"qué vas a cambiar, 1 frase, en español"}',
      { maxTokens: 500, temperature: .3, verify: false }), 100000);
    c.cortes = clamp(+j.cortes || c.cortes, -2, 2); c.velocidad = clamp(+j.velocidad || c.velocidad, -2, 2); c.transiciones = clamp(+j.transiciones || c.transiciones, -2, 2);
    c.rampa = clamp(+j.camara_lenta || c.rampa, -2, 2); if (j.abrir_con_resultado === 'si' || j.abrir_con_resultado === 'no') c.abrir = j.abrir_con_resultado;
    if (+j.duracion_seg) { c.dur = clamp(+j.duracion_seg, 6, 180); c.durRel = 0; }
    if (j.voz && j.voz !== 'igual') c.voz = j.voz;
    if (j.gancho) c.gancho = String(j.gancho);
    c.narracion = String(j.narracion || ''); c.caption = String(j.caption || ''); c.resumen = String(j.resumen || '');
    if (j.aprender) c.aprender = [String(j.aprender)];
    if (j.estilo && (STYLES[j.estilo] || j.estilo === 'otro')) c.estilo = j.estilo;
    if (j.subtitulos && SUBS_STYLES[j.subtitulos]) c.subs = j.subtitulos;
    if (j.efectos && FX_LEVELS[j.efectos]) c.efectos = j.efectos;
    if (j.color && GRADES[j.color]) c.color = j.color;
    if (j.barras === 'si' || j.barras === 'no') c.barras = j.barras;
    if (j.letra === 'otra') c.letra = true;
    if (j.logo === 'final' || j.logo === 'siempre' || j.logo === 'no') c.logo = j.logo;
    if (Array.isArray(j.agregar_herramientas)) c.toolsAdd = cleanTools((c.toolsAdd || []).concat(j.agregar_herramientas));
    if (Array.isArray(j.quitar_herramientas)) c.toolsDel = cleanTools((c.toolsDel || []).concat(j.quitar_herramientas));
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
  // cambios de look: estilo, subtítulos, efectos, color, barras, letra y logo
  var lp = {};
  if (c.estilo === 'otro') { var others = STYLE_KEYS.filter(function (k) { return k !== r.style; }); opts.style = others[Math.floor(Math.random() * others.length)]; }
  else if (c.estilo !== 'igual' && STYLES[c.estilo]) opts.style = c.estilo;
  if (opts.style) { LEARN.styles = LEARN.styles || {}; LEARN.styles[opts.style] = clamp((LEARN.styles[opts.style] || 0) + .5, -3, 4); if (r.style && r.style !== opts.style) LEARN.styles[r.style] = clamp((LEARN.styles[r.style] || 0) - .25, -3, 4); }
  if (c.subs !== 'igual') { lp.subs = c.subs; lp.subsLock = true; LEARN.subs = c.subs; }
  if (c.efectos !== 'igual') { lp.fx = c.efectos; lp.fxLock = true; LEARN.fx = c.efectos; }
  if (c.color !== 'igual') { lp.grade = c.color; lp.gradeLock = true; }
  if (c.barras !== 'igual') { lp.bars = c.barras === 'si'; lp.barsLock = true; }
  if (c.letra) lp.restyleText = true;
  if (c.particles) lp.particles = c.particles;
  LEARN.tools = LEARN.tools || {};
  if (c.toolsAdd && c.toolsAdd.length) { lp.toolsAdd = c.toolsAdd; c.toolsAdd.forEach(function (k) { LEARN.tools[k] = clamp((LEARN.tools[k] || 0) + .5, -3, 3); }); }
  if (c.toolsDel && c.toolsDel.length) { lp.toolsDel = c.toolsDel; c.toolsDel.forEach(function (k) { LEARN.tools[k] = clamp((LEARN.tools[k] || 0) - .7, -3, 3); }); }
  if (c.logo !== 'igual') { CFG.logo = c.logo; saveCfg(); lp.logo = c.logo; LOGO.p = null; }
  saveLearn();
  if (Object.keys(lp).length) opts.lookPatch = lp;
  if (c.voz === 'mujer' || c.voz === 'hombre') { CFG.genero = c.voz; saveCfg(); voice = null; opts.voiceOn = r.voiceWanted || c.voz; }
  if (c.voz === 'sin') opts.voiceOff = true;
  if (c.voz === 'con') { opts.voiceOn = true; voice = null; }
  var I = ai();
  if (c.gancho) plan.hook = c.gancho;
  else if (c.otroGancho) { try { var hs = await aiHooks(); plan.hook = hs.filter(function (h) { return h !== r.plan.hook; })[0] || plan.hook; } catch (e) {} }
  var shorter = voice && T < voice.dur + 1.5;
  if (r.plan.story && r.plan.scenes && (c.narracion || c.dur || c.durRel || shorter)) {
    // cambia la historia o la duración: se reescribe el guion completo por escenas (no se recorta a ciegas)
    opts.plan = null; voice = null; opts.voiceOn = true; opts.storyHook = plan.hook;
    opts.storyCtx = 'CAMBIOS QUE PIDIÓ (prioridad máxima): ' + text + '\nGUION ANTERIOR: ' + JSON.stringify(plan.scenes.map(function (x) { return x.voz; })).slice(0, 1500);
  }
  else if (I && (c.narracion || shorter) && plan.narration) {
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
function rate(id, v) { var h = history(), it = null; h.forEach(function (x) { if (x.id === id) { x.rating = v; it = x; } }); lsSet(LS.hist, h); if (it && it.style) { LEARN.styles = LEARN.styles || {}; LEARN.styles[it.style] = clamp((LEARN.styles[it.style] || 0) + v * .5, -3, 4); LEARN.tools = LEARN.tools || {}; (it.tools || []).forEach(function (k) { LEARN.tools[k] = clamp((LEARN.tools[k] || 0) + v * .3, -3, 3); }); saveLearn(); } if (it) brain(v > 1 ? 'le encantó 🔥' : v > 0 ? 'le gustó 👍' : 'no le gustó 👎', 'reel', it.hook, 'formato: ' + (it.tplName || it.tpl) + ' · ' + (it.T || '') + ' s'); }
// recuerdo para el cerebro de tatuaje (Neural Brain)
function brain(act, type, title, text) { try { if (window.BRAIN) window.BRAIN.send({ act: act, type: type, title: String(title || '').replace(/\*/g, ''), text: text || '' }); } catch (e) {} }
function renderHistory() {
  var box = $('#rv-hist'); if (!box) return; var h = history();
  if (!h.length) { box.innerHTML = '<p class="rv-p" style="margin:0">Aún no has creado reels.</p>'; renderHookLab(); return; }
  box.innerHTML = '<div class="rv-hint" style="margin:0 0 8px">En Instagram abre el reel → <b>Ver estadísticas</b>: copia <b>Reproducciones</b>, <b>Tasa de omisión</b> (% que lo saltó al inicio: entre menos, mejor gancho), <b>Compartidos</b> y <b>Guardados</b>. Con eso aprendo qué ganchos retienen.</div>'
    + h.slice(0, 15).map(function (x) {
    var t = TPL[x.tpl] ? TPL[x.tpl].emoji : '⭐', ab = x.ab ? ' · 🧪 ' + x.ab.v : '';
    function inp(f, ph) { return '<label>' + ph + '<input type="number" min="0" inputmode="numeric" value="' + (x[f] != null && x[f] !== '' ? x[f] : '') + '" data-id="' + x.id + '" data-f="' + f + '"></label>'; }
    return '<div class="rv-hi2"><div class="top"><span>' + t + '</span><div class="hk">' + hookHTML(x.hook) + '<small>' + new Date(x.date).toLocaleDateString('es-MX') + ' · ' + esc(x.tplName || '') + (x.style && STYLES[x.style] ? ' · ' + STYLES[x.style].emoji : '') + (x.hookType ? ' · gancho: ' + esc(x.hookType) : '') + ab + (x.rating ? ' · ' + (x.rating > 1 ? '🔥' : x.rating > 0 ? '👍' : '👎') : '') + '</small></div>' + (x.saved ? '<button class="rv-ib" data-get="' + x.id + '" aria-label="Compartir">⬇</button>' : '') + '</div>'
      + '<div class="mx">' + inp('views', 'Vistas') + inp('skip', '% omisión') + inp('shares', 'Compart.') + inp('saves', 'Guard.') + '</div></div>';
  }).join('');
  $$('[data-get]', box).forEach(function (b) {
    b.onclick = function () {
      IDB.rget(b.dataset.get).then(function (v) {
        if (!v || !v.blob) return toast('Ese video ya no está guardado');
        share({ id: b.dataset.get, blob: v.blob, url: URL.createObjectURL(v.blob), plan: v.plan || { caption: '', hashtags: [] }, tpl: 'reel', date: v.date || Date.now() });
      });
    };
  });
  $$('input[data-f]', box).forEach(function (inp) { inp.onchange = function () {
    var hh = history(), it = null, f = inp.dataset.f, val = inp.value === '' ? '' : +inp.value;
    if (f === 'skip' && val !== '') val = clamp(val, 0, 100);
    hh.forEach(function (x) { if (x.id === inp.dataset.id) { x[f] = val; it = x; } }); lsSet(LS.hist, hh);
    if (it && hasData(it)) brain('registró resultados', 'reel', it.hook, metricTxt(it) + ' · formato: ' + (it.tplName || it.tpl) + (it.hookType ? ' · tipo de gancho: ' + it.hookType : '') + (it.style ? ' · look: ' + it.style : ''));
    abDecide(); renderHookLab(); toast('Guardado');
  }; });
  renderHookLab();
}
// ── Pruebas A/B y ganchos que funcionan ──
function markHistAB(id, g, v) { var h = history(); h.forEach(function (x) { if (x.id === id) x.ab = { g: g, v: v }; }); lsSet(LS.hist, h); }
function abPairs() { var m = {}; history().forEach(function (x) { if (x.ab) (m[x.ab.g] = m[x.ab.g] || {})[x.ab.v] = x; }); return Object.keys(m).map(function (g) { return { g: g, A: m[g].A, B: m[g].B }; }).filter(function (p) { return p.A && p.B; }); }
// cuando las dos versiones tienen resultados, decide cuál ganó y aprende el tipo de gancho (una sola vez)
function abDecide() {
  var done = lsGet('reels-ab-v1', {}), changed = false;
  abPairs().forEach(function (p) {
    if (done[p.g] || !hasData(p.A) || !hasData(p.B)) return;
    var sa = score(p.A), sb = score(p.B); if (Math.abs(sa - sb) < .15) { done[p.g] = { win: '=' }; changed = true; return; }
    var w = sa > sb ? p.A : p.B, l = sa > sb ? p.B : p.A; LEARN.hookTypes = LEARN.hookTypes || {};
    if (w.hookType) LEARN.hookTypes[w.hookType] = clamp((LEARN.hookTypes[w.hookType] || 0) + .6, -3, 3);
    if (l.hookType) LEARN.hookTypes[l.hookType] = clamp((LEARN.hookTypes[l.hookType] || 0) - .3, -3, 3);
    if (w.hook && LEARN.notes.indexOf('gancho ganador: ' + w.hook) < 0) LEARN.notes.push('gancho ganador en prueba A/B: ' + w.hook);
    done[p.g] = { win: w.ab.v }; changed = true; saveLearn();
    brain('prueba A/B', 'reel', w.hook, 'Ganó la versión ' + w.ab.v + ' (' + (w.hookType || '') + ') contra «' + String(l.hook || '').replace(/\*/g, '') + '» (' + (l.hookType || '') + '). ' + metricTxt(w) + ' vs ' + metricTxt(l));
  });
  if (changed) lsSet('reels-ab-v1', done);
}
function renderHookLab() {
  var box = $('#rv-hooklab'); if (!box) return; var done = lsGet('reels-ab-v1', {}), pairs = abPairs(), tops = topHooks(5), ts = hookTypeStats().filter(function (x) { return x.n || x.ab; }).sort(function (a, b) { return ((b.avg || 0) + b.ab) - ((a.avg || 0) + a.ab); });
  var html = '';
  html += tops.length ? '<div class="rv-lb" style="margin-top:0">🏆 Ganchos que mejor te han funcionado</div>' + tops.map(function (x) { return '<div class="rv-card" style="margin-top:6px"><div class="l">' + esc(metricTxt(x) || 'calificado') + '<button data-model="' + esc(x.hook) + '">Usar estructura</button></div>' + hookHTML(x.hook) + '</div>'; }).join('') : '<p class="rv-p" style="margin:0">Pon los resultados de al menos 2 reels y aquí verás qué ganchos retienen más.</p>';
  if (ts.length) html += '<div class="rv-lb">Tipos de gancho (de mejor a peor)</div><div class="rv-p" style="margin:0">' + ts.map(function (x, i) { return (i + 1) + '. ' + esc(x.t) + (x.n ? ' · ' + x.n + ' reel' + (x.n > 1 ? 's' : '') : '') + (x.ab > 0 ? ' · ganó A/B' : x.ab < 0 ? ' · perdió A/B' : ''); }).join('<br>') + '</div>';
  if (pairs.length) html += '<div class="rv-lb">🧪 Pruebas A/B</div>' + pairs.slice(0, 6).map(function (p) { var d = done[p.g]; return '<div class="rv-card" style="margin-top:6px"><div class="l">' + (d ? (d.win === '=' ? 'Empate' : '🏆 Ganó ' + d.win) : '⏳ Falta poner resultados de las dos') + '</div>A: ' + hookHTML(p.A.hook) + (metricTxt(p.A) ? ' (' + esc(metricTxt(p.A)) + ')' : '') + '\nB: ' + hookHTML(p.B.hook) + (metricTxt(p.B) ? ' (' + esc(metricTxt(p.B)) + ')' : '') + '</div>'; }).join('');
  box.innerHTML = html;
  $$('[data-model]', box).forEach(function (b) { b.onclick = function () { S.hookModel = b.dataset.model; S.hook = ''; toast('Tu próximo reel usará la estructura de ese gancho'); $('#rv-sheet').classList.remove('on'); renderHooks(); }; });
}
// Versión B: mismo reel, otro tipo de gancho y otra apertura (para probar cuál retiene más)
async function altHook(r, type) {
  var I = ai(), tpl = getTpl(r.tpl), old = String(r.plan.hook || '');
  if (I) { try { var j = await withTimeout(I.json('TAREA: escribe UN gancho distinto para el primer segundo de este reel de tatuaje. Tipo de gancho OBLIGATORIO: ' + type + '. Tatuaje: ' + (S.desc || (S.vision && S.vision.desc) || 'tatuaje ' + CFG.estilo) + '. ' + (S.vision ? visionSummary() : '') + ' Gancho actual (NO lo repitas ni copies su estructura): «' + old + '». Máximo 8 palabras, español de México, ortografía perfecta, palabra clave entre *asteriscos*. Responde SOLO JSON: {"gancho":"…"}', { maxTokens: 200, temperature: .9, verify: false }), 60000); if (j && j.gancho && String(j.gancho).trim() !== old) return String(j.gancho).trim(); } catch (e) {} }
  var opts = tpl.hooks.map(function (x) { return fillVars(x); }).filter(function (x) { return x !== old; });
  return opts[Math.floor(Math.random() * opts.length)] || '¿Te lo harías?';
}
async function abTest(i) {
  var r = S.results[i]; if (!r || S.busy) return;
  var stl = $('#rv-ed-st-' + i); stl.textContent = 'Escribiendo un gancho de otro tipo…';
  var type = nextHookType(r.plan.hookType), hook = await altHook(r, type), g = r.ab ? r.ab.g : uid();
  var plan = JSON.parse(JSON.stringify(r.plan)); plan.hook = hook; plan.hookType = type;
  var voice = r.voiceObj;
  if (r.voice && plan.narration) { var rest = plan.narration.split(/(?<=[.!?…])\s+/).slice(1).join(' '); plan.narration = hook.replace(/\*/g, '').replace(/[.!?…]*$/, '.') + ' ' + rest; voice = null; } // la voz también abre con el gancho nuevo
  r.ab = { g: g, v: 'A' }; markHistAB(r.id, g, 'A');
  var opts = { look: r.look, plan: plan, voice: voice, edit: r.edit, T: r.T, hookMode: r.look && r.look.hookMode === 'teaser' ? 'order' : 'teaser' };
  if (r.voiceWanted) opts.voiceOn = true; else opts.voiceOff = true;
  S.busy = true; $('#rv-making').style.display = 'block'; $('#rv-mk-t').textContent = 'Creando la versión B'; go(4);
  var step = progress(); keepAwake(true);
  try {
    var nr = await createOne(r.tpl, r.idx || 0, step, opts);
    nr.ab = { g: g, v: 'B' }; markHistAB(nr.id, g, 'B');
    nr.okMsg = '🧪 Versión B: gancho tipo «' + type + '» y ' + (opts.hookMode === 'teaser' ? 'abre con el resultado' : 'guarda el resultado para el final') + '.';
    S.results.splice(i + 1, 0, nr); step('done', '', 1); $('#rv-making').style.display = 'none'; renderResults(); await saveReel(nr);
    if (document.hidden) notify('🧪 Tu versión B está lista', 'Toca para verla.');
  } catch (e) { $('#rv-making').style.display = 'none'; renderResults(); toast('No se pudo: ' + e.message); }
  finally { S.busy = false; keepAwake(false); go(4); }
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
  function show() { inp.value = base + finals + interim; guardaBorr(); }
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


/* ═══════════════════════ ☁️ CREAR EN LA NUBE ═══════════════════════
   En vez de armar el video en el celular, sube tus clips (y tus ajustes de este reel) a tu Google Drive y el servidor
   de la Sala de agentes lo arma con ESTE MISMO editor (Chrome invisible) mientras tú haces otra cosa. Cuando está listo
   te llega un aviso y lo descargas aquí. Usa la misma cuenta y carpeta de Drive que el Taller de Éxito. */
var PARTES_ED = [['cambios', 'Transiciones'], ['camara', 'Cámara'], ['gancho', 'Título'], ['rotulo', 'Textos'], ['montajes', 'Composición'], ['ritmo', 'Ritmo'], ['look', 'Estilo'], ['cierre', 'Final'], ['musica', 'Música']];
var NUBE = (function () {
  var X = null, warming = null, jobs = [], timer = null, up = null;
  function api() {
    if (X) return Promise.resolve(X);
    if (!warming) warming = (window.EXITO && EXITO.api ? EXITO.api() : Promise.reject(new Error('Falta el Taller de Éxito en esta app')))
      .then(function (x) { X = x; return x; }).catch(function (e) { warming = null; throw e; });
    return warming;
  }
  function snapshot() {
    var keep = ['desc', 'about', 'tpl', 'style', 'hook', 'hooksAI', 'hookModel', 'audio', 'beatStyle', 'versions', 'tools', 'noSong', 'dur', 'trendId'], o = {};
    keep.forEach(function (k) { if (S[k] !== undefined) o[k] = S[k]; });
    var ls = {};
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^reels-|^inkbot_logo/.test(k)) ls[k] = localStorage.getItem(k); } } catch (e) {}
    return { v: 1, S: o, ls: ls, clips: S.clips.map(function (c) { return { name: c.name, kind: c.kind, city: !!c.city }; }), at: Date.now() };
  }
  // el audio que vive solo en tu celular (canción tuya, audio en tendencia guardado o el del viral copiado) viaja también
  async function audioFile(snap) {
    if (S.audio === 'mine' && S.musicFile) { snap.audio = { kind: 'mine' }; return S.musicFile; }
    if (S.audio === 'tlib' && S.trendId) { var b = await IDB.get(S.trendId); if (!b) throw new Error('Ese audio en tendencia ya no está guardado en tu celular; vuelve a subirlo.'); snap.audio = { kind: 'tlib', key: S.trendId, store: 'blob' }; return new File([b], 'audio-tendencia', { type: b.type || 'audio/mp4' }); }
    if (S.audio === 'clone') { var key = S.tpl, ab = await IDB.get(key); if (ab) { snap.audio = { kind: 'clone', key: key, store: 'ab' }; return new File([ab], 'audio-viral', { type: 'application/octet-stream' }); } }
    return null;
  }
  function stLabel(j) {
    var s = j.srv || {};
    if (s.status === 'listo') return '✅ Listo · ' + new Date(s.doneAt || j.at).toLocaleString('es-MX', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    if (s.status === 'subiendo' || (j.bg && !/^(editando|error|listo)$/.test(s.status || ''))) return '⬆ Subiendo solo' + (s.of ? ': ' + s.got + ' de ' + s.of + ' partes' : '') + '. Puedes cerrar la app';
    if (s.status === 'editando') return '🎬 El servidor lo está armando… (unos minutos)';
    if (s.status === 'error') return '⚠ ' + (s.err || 'No se pudo armar');
    return '⏳ En fila: empieza en unos minutos (te aviso)';
  }
  // «¿Te gustó la edición?»: es lo que más le enseña al equipo; si no te gustó, dices qué parte y solo eso baja
  function califica(m, pre) {
    var h = m.hid && history().filter(function (x) { return x.id === m.hid; })[0]; if (!h || !h.receta) return ''; var v = +h.rating || 0, g = h.gusto || {};
    return '<div class="rv-cal"><span>' + pre + (v ? 'Anotado' : '¿Te gustó la edición?') + '</span>' + [[2, 'Me encantó'], [1, 'Bien'], [-1, 'No']].map(function (o) { return '<button data-nv="' + o[0] + '" data-nh="' + h.id + '"' + (v === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>'; }).join('')
      + (v < 0 ? '<span class="w">¿Qué no te gustó?</span>' + PARTES_ED.map(function (o) { return '<button class="q' + (g[o[0]] < 0 ? ' on' : '') + '" data-np="' + o[0] + '" data-nh="' + h.id + '">' + o[1] + '</button>'; }).join('') : '') + (h.idea ? '<small>Idea: ' + esc(h.idea) + '</small>' : '') + '</div>';
  }
  function gustoDe(id, v) { rate(id, v); if (v > 0) { var h = history(); h.forEach(function (x) { if (x.id === id) delete x.gusto; }); lsSet(LS.hist, h); } toast(v > 0 ? 'Anotado: más como este' : 'Anotado. Dime qué parte y eso cambia'); }
  function culpaDe(id, k) { var h = history(); h.forEach(function (x) { if (x.id !== id) return; x.gusto = x.gusto || {}; if (x.gusto[k]) delete x.gusto[k]; else x.gusto[k] = -1; }); lsSet(LS.hist, h); }
  function draw() {
    var html = '';
    if (up) html += '<div class="rv-nube"><h4>☁️ Subiendo a la nube</h4><div class="rv-p" style="margin:0" id="rv-nup-t">' + esc(up.msg || '') + '</div><div class="rv-nbar"><i id="rv-nup-b" style="width:' + Math.round((up.p || 0) * 100) + '%"></i></div>'
      + '<div class="rv-hint" style="margin-top:8px">Espera un momento: en cuanto quede preparada podrás cerrar la app o bloquear el celular.</div></div>';
    if (jobs.length) html += '<div class="rv-nube"><h4>☁️ Tus reels en la nube<button data-nr="1">↻</button></h4>' + jobs.slice(0, 8).map(function (j) {
      var s = j.srv || {}, m = (s.media || [])[0] || {};
      return '<div class="rv-nj">' + (m.thumb ? '<img src="' + esc(m.thumb) + '" alt="">' : '<div class="ph">' + (s.status === 'error' ? '⚠' : '☁️') + '</div>') + '<div class="t"><b>' + esc(j.title || 'Reel') + '</b><small>' + esc(stLabel(j)) + (s.media && s.media.length > 1 ? ' · ' + s.media.length + ' versiones' : '') + '</small></div><div class="a">'
        + (s.status === 'listo' ? (s.media || []).map(function (x, i) { return '<button data-ng="' + j.id + '" data-ni="' + i + '">⬇ ' + (s.media.length > 1 ? 'V' + (i + 1) : 'Bajar') + '</button>'; }).join('') : '')
        + (s.status === 'error' ? '<button data-nt="' + j.id + '">Reintentar</button>' : '')
        + '<button class="g" data-nd="' + j.id + '">' + (s.status === 'listo' || s.status === 'error' ? 'Quitar' : 'Cancelar') + '</button></div></div>'
        + (s.status === 'listo' ? (s.media || []).map(function (x, i) { return califica(x, s.media.length > 1 ? 'V' + (i + 1) + ' · ' : ''); }).join('') : '');
    }).join('') + '</div>';
    ['#rv-nube1', '#rv-nube4'].forEach(function (sel) { var b = $(sel); if (b) b.innerHTML = (sel === '#rv-nube4' && S.results.length) ? '' : html; });
    $$('#rv-nube1 button, #rv-nube4 button').forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.nr) return list(true);
        if (b.dataset.nv) { gustoDe(b.dataset.nh, +b.dataset.nv); return draw(); }
        if (b.dataset.np) { culpaDe(b.dataset.nh, b.dataset.np); return draw(); }
        if (b.dataset.ng) return get(b.dataset.ng, +b.dataset.ni, b);
        if (b.dataset.nt) return X.cloudRetry(b.dataset.nt).then(function () { toast('🔁 Lo vuelvo a intentar en la siguiente vuelta'); list(true); });
        if (b.dataset.nd) { if (!confirm('¿Quitar este reel de la nube?')) return; X.cloudDel(b.dataset.nd).then(function () { list(true); }); }
      };
    });
  }
  async function list(force) {
    try {
      var x = await api(); if (!x.signedIn()) { jobs = []; return draw(); }
      jobs = await x.cloudList(); draw();
      // los terminados entran a «Tus reels» para que la app siga aprendiendo de ellos
      jobs.forEach(function (j) { var h = (j.srv || {}).hist; if (!h || !h.length) return; var cur = history(), ch = false; h.forEach(function (e) { if (!cur.some(function (y) { return y.id === e.id; })) { e.saved = false; e.nube = true; cur.unshift(e); ch = true; } }); if (ch) { lsSet(LS.hist, cur.slice(0, 60)); renderHistory(); } });
      clearTimeout(timer); if (jobs.some(function (j) { var st = (j.srv || {}).status; return st !== 'listo' && st !== 'error'; }) && root && root.classList.contains('show')) timer = setTimeout(function () { list(); }, 45e3);
    } catch (e) { if (force) toast('No pude revisar la nube: ' + e.message); }
  }
  async function get(id, i, b) {
    var j = jobs.filter(function (x) { return x.id === id; })[0], m = j && ((j.srv || {}).media || [])[i]; if (!m) return;
    var t0 = b.textContent; b.disabled = true; b.textContent = '…';
    try {
      var blob = await (await fetch(m.url)).blob(), name = 'reel-nube-' + new Date(j.at).toISOString().slice(0, 16).replace(/[:T]/g, '-') + (i ? '-v' + (i + 1) : '') + '.mp4', f = new File([blob], name, { type: 'video/mp4' });
      var text = m.caption ? m.caption + '\n\n' + (m.hashtags || []).join(' ') : ''; if (text) copy(text, true);
      if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: text || undefined }).catch(function () {});
      else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
      toast(text ? 'Video listo. El caption ya está copiado.' : 'Video listo');
    } catch (e) { toast('No se pudo bajar: ' + e.message); }
    b.disabled = false; b.textContent = t0;
  }
  async function send() {
    if (up || S.busy) return;
    if (!S.clips.length) { go(1); return toast('Primero sube tus videos o fotos'); }
    if (S.audio === 'mine' && !S.musicFile) return toast('Sube tu canción o elige otra opción de audio');
    if (S.audio === 'tlib' && !trendList().some(function (x) { return x.id === S.trendId; })) return toast('Elige o agrega un audio en tendencia');
    if (!X) { toast('Conectando con la nube… toca ☁️ otra vez en un segundo'); api().catch(function (e) { toast(e.message); }); return; }
    // el permiso de Google se pide aquí mismo (con tu toque), si hace falta
    try { await X.cloudAuth(); } catch (e) { return toast(e.message); }
    var snap = snapshot(), title = (S.desc || S.about || '').split(/[,.\n]/)[0].trim() || ('Reel de ' + S.clips.length + ' clip' + (S.clips.length > 1 ? 's' : ''));
    up = { p: 0, msg: 'Preparando…' }; footer(); go(1);
    try {
      var au = await audioFile(snap);
      var job = await X.cloudReel({ files: S.clips.map(function (c) { return c.file; }), audio: au, snap: snap, title: title.slice(0, 60),
        onp: function (p, msg) { up.p = p; up.msg = msg || ('Subiendo ' + Math.floor(p * 100) + '%'); var t = $('#rv-nup-t'), b = $('#rv-nup-b'); if (t) t.textContent = up.msg; if (b) b.style.width = Math.round(p * 100) + '%'; } });
      up = null; toast(job && job.bg ? '☁️ Ya puedes cerrar la app o bloquear el celular. Te aviso cuando esté listo' : '☁️ Listo: el servidor lo arma y te aviso cuando puedas bajarlo');
      try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
      if (document.hidden && !(job && job.bg)) notify('☁️ Clips subidos', 'El servidor ya está armando tu reel. Te aviso cuando esté listo.');
      resetAll(); await list(true);
    } catch (e) { up = null; draw(); toast('⚠ ' + e.message); }
    footer();
  }
  return { send: send, list: list, warm: function () { api().catch(function () {}); }, get busy() { return !!up; }, show: function () { go(1); list(true); } };
})();
R.cloud = NUBE;

R.open = function () { build(); root.classList.add('show'); if (!S.busy && UI.step === 4 && !S.results.length) go(1); document.body.style.overflow = 'hidden'; NUBE.list(); };
R.hide = function () { if (root) root.classList.remove('show'); document.body.style.overflow = ''; };
// Para pruebas automáticas
R._t = { addTrend: addTrend, trendList: trendList, seeClips: seeClips, visionSummary: visionSummary, storyPlan: storyPlan, storyBeats: storyBeats, useVision: function (v) { visCells(S.clips); v.key = S.clips.map(visSig).join('#'); applyVision(S.clips, v); S.vision = v; }, storyShots: storyShots, visCells: visCells, cleanStory: cleanStory, cells: function () { return CELLS; }, abDecide: abDecide, topHooks: topHooks, nextHookType: nextHookType, S: S, CFG: CFG, TPL: TPL, STYLES: STYLES, drawFrame: drawFrame, resetFX: resetFX, styleOf: styleOf, setupStyleFX: setupStyleFX, loadFonts: loadFonts, loadLogo: loadLogo, makeLook: makeLook, LEARN: function () { return LEARN; }, UI: UI, go: go, getTpl: getTpl, analyzeClip: analyzeClip, buildEDL: buildEDL, gridFor: gridFor, detectBeats: detectBeats, buildAudio: buildAudio, render: render, aiPlan: aiPlan, localPlan: localPlan, createOne: createOne, createAll: createAll, IDB: IDB, addFiles: addFiles, narrate: narrate, detectCuts: detectCuts, cloneFromVideo: cloneFromVideo, estimateWords: estimateWords, alignWhole: alignWhole, refineWords: refineWords, tightenScript: tightenScript };
})();
