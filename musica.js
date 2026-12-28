/* INKBOT · PONERLE MÚSICA a un video ya terminado (Taller de Éxito, Reels y reels en la nube; también lo usa Nova Agents).
   La imagen NO se vuelve a editar ni a comprimir: se copian sus cuadros tal cual y solo se cambia el audio, aquí en el celular.
   Biblioteca: musica/lista.json (todo CC0 o hecho para InkBot; ver musica/LICENCIAS.md).
   INKMUSICA.abre({video: url|Blob, voz: url|función → AudioBuffer|null, trae: true si el video ya trae música, nombre, sel, clase, guardar: async (blob, sel) => {}}) */
(function () {
  'use strict';
  if (window.INKMUSICA) return;
  var AQUI = (document.currentScript && document.currentScript.src || location.href).replace(/[^/]*$/, ''), SR = 48000, V = '1';
  var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = AQUI + 'musica.css?v=' + V; document.head.appendChild(css);
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var ICO = { atras: "<path d='m15 18-6-6 6-6'/>", play: "<path d='M6 4v16l14-8z'/>", onda: "<path d='M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4'/>", ok: "<path d='M20 6 9 17l-5-5'/>", bajar: "<path d='M12 3v12m0 0 5-5m-5 5-5-5M4 21h16'/>", pin: "<path d='M12 3v18M7 8l5-5 5 5'/>", x: "<path d='M18 6 6 18M6 6l12 12'/>", gira: "<path d='M21 12a9 9 0 1 1-6.2-8.6'/>" };
  var ic = function (n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICO[n] + '</svg>'; };
  var mmss = function (t) { t = Math.max(0, Math.floor(t + .02)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  var LISTA = null, CACHE = [], RN = null, MP4 = null;
  function lista() { return LISTA = LISTA || fetch(AQUI + 'musica/lista.json?v=' + V).then(function (r) { if (!r.ok) throw new Error('No cargó la música'); return r.json(); }).catch(function (e) { LISTA = null; throw e; }); }
  var pista = function (id) { return lista().then(function (l) { return l.pistas.filter(function (p) { return p.id === id; })[0]; }); };
  var decodifica = function (ab) { return new OfflineAudioContext(2, 1, SR).decodeAudioData(ab); };
  async function cancion(id) { // se guardan las 2 últimas: cada una ocupa memoria
    var c = CACHE.filter(function (x) { return x.id === id; })[0]; if (c) return c.b;
    c = { id: id, b: fetch(AQUI + 'musica/' + id + '.m4a').then(function (r) { if (!r.ok) throw new Error('No se pudo bajar la canción. Revisa tu internet.'); return r.arrayBuffer(); }).then(decodifica) };
    CACHE.push(c); if (CACHE.length > 2) CACHE.shift(); c.b.catch(function () { CACHE = CACHE.filter(function (x) { return x !== c; }); }); return c.b;
  }

  /* ── Mezcla: la misma receta para lo que escuchas y para lo que se guarda ── */
  var fuerza = function (v) { return Math.pow(Math.max(0, Math.min(100, v)) / 100, 1.7); }, SUBE = .5, FIN = 1.8, CRUCE = 1.2;
  function tramo(pts, t) { var i = 0; for (var k = 0; k < pts.length; k++) if (pts[k].t <= t + .001) i = k; return i; }
  function nivel(pts, t) { var i = tramo(pts, t), b = fuerza(pts[i].v); if (!i || t >= pts[i].t + SUBE) return b; var a = fuerza(pts[i - 1].v); return a + (b - a) * (t - pts[i].t) / SUBE; }
  function curva(param, pts, desde, w0, T) { // volumen por momentos + salida suave al final
    var fin = Math.max(0, T - FIN), en = function (t) { return w0 + t - desde; }, sal = function (t) { return t <= fin ? 1 : Math.max(0, (T - t) / Math.min(FIN, T)); };
    param.cancelScheduledValues(0); param.setValueAtTime(nivel(pts, desde) * sal(desde), Math.max(0, w0));
    var ts = []; pts.forEach(function (p, i) { if (i) ts.push(p.t, p.t + SUBE); }); ts.push(fin, T); ts = ts.filter(function (t) { return t > desde && t <= T; }).sort(function (a, b) { return a - b; });
    ts.forEach(function (t) { param.linearRampToValueAtTime(nivel(pts, t - .0005) * sal(t), en(t)); });
  }
  var TOPE = null;
  function tope(ctx) { // deja la voz intacta y solo suaviza los picos cuando se suman
    if (!TOPE) { var n = 8193; TOPE = new Float32Array(n); for (var i = 0; i < n; i++) { var x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); TOPE[i] = a <= .86 ? x : (x < 0 ? -1 : 1) * (.86 + .13 * Math.tanh((a - .86) / .13)); } }
    var g = ctx.createGain(), w = ctx.createWaveShaper(); g.gain.value = .5; w.curve = TOPE; g.connect(w); w.connect(ctx.destination); return g;
  }
  function arma(ctx, base, mus, pts, T, desde, w0) {
    var sal = tope(ctx), ns = [], vol = null;
    if (base && desde < base.duration) { var s = ctx.createBufferSource(); s.buffer = base; s.connect(sal); s.start(w0, desde); ns.push(s); }
    if (mus) {
      vol = ctx.createGain(); vol.connect(sal); curva(vol.gain, pts, desde, w0, T);
      var paso = Math.max(4, mus.duration - CRUCE); // si el video dura más que la canción, se repite sin corte
      for (var k = 0; k * paso < T; k++) {
        var a = k * paso, off = Math.max(0, desde - a); if (off >= mus.duration) continue;
        var m = ctx.createBufferSource(), g = ctx.createGain(), w = w0 + Math.max(0, a - desde), z = w0 + a + mus.duration - desde; m.buffer = mus; m.connect(g); g.connect(vol);
        if (k && off < CRUCE) { g.gain.setValueAtTime(off / CRUCE, w); g.gain.linearRampToValueAtTime(1, w + CRUCE - off); }
        if ((k + 1) * paso < T) { var c0 = z - CRUCE; if (c0 > w) { g.gain.setValueAtTime(1, Math.max(c0, w + .001)); g.gain.linearRampToValueAtTime(0, z); } }
        m.start(w, off); ns.push(m);
      }
    }
    return { vol: vol, para: function () { ns.forEach(function (n) { try { n.stop(); } catch (e) {} n.disconnect(); }); sal.disconnect(); if (vol) vol.disconnect(); } };
  }
  async function mezcla(base, mus, pts, T) { var oc = new OfflineAudioContext(2, Math.ceil(T * SR), SR); arma(oc, base, mus, pts, T, 0, 0); return oc.startRendering(); }

  /* Quitar la música que ya trae: RNNoise deja solo la voz (corre aquí, sin internet ni cuentas) */
  async function soloVoz(buf, av) {
    RN = RN || import(AQUI + 'vendor/rnnoise/rnnoise.js').then(function (m) { var o = { locateFile: function (f) { return AQUI + 'vendor/rnnoise/' + f; } }, r = m.default(o); return r.ready || r; });
    var M = await RN.catch(function (e) { RN = null; throw e; }), n = buf.length, a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a, F = 480, h = M._rnnoise_create(), p = M._malloc(F * 4), sal = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR }), o = sal.getChannelData(0), t0 = performance.now();
    for (var i = 0; i < n + F; i += F) { // el filtro entrega cada pedazo 10 ms después: se recorre para que la voz no se mueva
      var H = M.HEAPF32, q = p >> 2; for (var k = 0; k < F; k++) H[q + k] = i + k < n ? (a[i + k] + b[i + k]) * 16384 : 0;
      M._rnnoise_process_frame(h, p, p); H = M.HEAPF32; for (k = 0; k < F; k++) { var j = i + k - F; if (j >= 0 && j < n) o[j] = H[q + k] / 32768; }
      if (performance.now() - t0 > 40) { if (av) av(i / n); await new Promise(function (r) { setTimeout(r); }); t0 = performance.now(); }
    }
    M._rnnoise_destroy(h); M._free(p); return sal;
  }

  /* Pega el audio nuevo a la MISMA imagen (los cuadros se copian, no se vuelven a comprimir) */
  async function pega(video, audio, av) {
    MP4 = MP4 || import(AQUI + 'vendor/mediabunny/mediabunny.min.mjs'); var B = await MP4.catch(function (e) { MP4 = null; throw e; });
    if (!(await B.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SR, bitrate: 192000 }))) (await import(AQUI + 'vendor/mediabunny/aac-encoder.min.mjs')).registerAacEncoder(); // Instagram pide AAC y no todos los celulares lo hacen
    var inp = new B.Input({ source: new B.BlobSource(video), formats: B.ALL_FORMATS }), vt = await inp.getPrimaryVideoTrack(); if (!vt) throw new Error('El archivo no trae video');
    var codec = vt.codec || await vt.getCodec(), cfg = await vt.getDecoderConfig(), rot = vt.rotation || 0, total = await vt.computeDuration();
    var out = new B.Output({ format: new B.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new B.BufferTarget() }), vs = new B.EncodedVideoPacketSource(codec), as = new B.AudioBufferSource({ codec: 'aac', bitrate: 192000 });
    out.addVideoTrack(vs, { rotation: rot }); out.addAudioTrack(as); await out.start();
    var va = (async function () { var n = 0, meta = { decoderConfig: cfg }; for await (var p of new B.EncodedPacketSink(vt).packets()) { await vs.add(p, n ? undefined : meta); if (++n % 60 === 0 && av) av(Math.min(1, p.timestamp / total)); } vs.close(); })();
    var aa = (async function () { var N = SR, L = audio.length; for (var i = 0; i < L; i += N) { var m = Math.min(N, L - i), q = new AudioBuffer({ length: m, numberOfChannels: 2, sampleRate: SR }); q.copyToChannel(audio.getChannelData(0).subarray(i, i + m), 0); q.copyToChannel(audio.getChannelData(1).subarray(i, i + m), 1); await as.add(q); } as.close(); })();
    await Promise.all([va, aa]); await out.finalize(); return new Blob([out.target.buffer], { type: 'video/mp4' });
  }

  /* ── Pantalla ── */
  function abre(o) {
    if (document.getElementById('mus')) return;
    var s0 = o.sel || {}, S = { paso: 1, tipo: '', id: s0.pista || '', pts: s0.pts && s0.pts.length ? s0.pts.map(function (p) { return { t: +p.t, v: +p.v }; }) : [{ t: 0, v: 35 }], quita: s0.quita != null ? !!s0.quita : !!(o.trae || o.voz), T: 0, blob: null, orig: null, voz: null, mus: null, son: false, L: null, err: '', carga: '' };
    var el = document.createElement('div'), ctx = null, G = null, url = '', vivo = true, reloj = 0, ini = null, ocupado = false, pide = 0, limpiando = null; el.id = 'mus'; el.className = 'mus ' + (o.clase || ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Ponerle música');
    el.innerHTML = '<div class="mus-h"><button type="button" data-m="atras" aria-label="Atrás">' + ic('atras') + '</button><h2></h2></div><div class="mus-g"><div class="mus-v"><video playsinline muted preload="auto"' + (o.foto ? ' poster="' + esc(o.foto) + '"' : '') + '></video><button type="button" class="mus-pl" data-m="play" aria-label="Reproducir o pausar"><span>' + ic('play') + '</span></button><div class="mus-ca" role="status">Abriendo tu video…</div></div><div class="mus-b"></div></div><div class="mus-f"></div>';
    var ov = document.body.style.overflow; document.body.style.overflow = 'hidden'; document.body.appendChild(el); var vid = el.querySelector('video'), cu = el.querySelector('.mus-b'), pie = el.querySelector('.mus-f'), tit = el.querySelector('h2'), ca = el.querySelector('.mus-ca'), foco = document.activeElement;
    var tapa = function (t) { ca.hidden = !t; ca.textContent = t || ''; }, q = function (s) { return el.querySelector(s); }, falla = function (e) { console.error('[música]', e); S.err = e && e.message && /[áéíóúñ ]/.test(e.message) && !/^[A-Z]\w+Error/.test(e.message) ? e.message : 'Algo falló. Intenta otra vez.'; pinta(); };
    history.pushState({ mus: 1 }, ''); var alVolver = function () { if (S.paso === 2 && !ocupado) { history.pushState({ mus: 1 }, ''); S.paso = 1; pinta(); } else if (ocupado) history.pushState({ mus: 1 }, ''); else cierra(true); };
    addEventListener('popstate', alVolver);
    function cierra(yaVolvio) { if (!vivo) return; vivo = false; para(); clearInterval(reloj); removeEventListener('popstate', alVolver); document.removeEventListener('visibilitychange', oculta); removeEventListener('keydown', teclas, true); if (ctx) ctx.close().catch(function () {}); vid.removeAttribute('src'); vid.load(); if (url) URL.revokeObjectURL(url); el.remove(); document.body.style.overflow = ov; CACHE = []; if (!yaVolvio) history.back(); if (foco && foco.focus) try { foco.focus(); } catch (e) {} }
    var oculta = function () { if (document.hidden) para(); }; document.addEventListener('visibilitychange', oculta);
    var teclas = function (e) { if (e.key === 'Escape') { e.stopPropagation(); if (!ocupado) cierra(); } else if (e.key === ' ' && !/BUTTON|INPUT/.test((e.target || {}).tagName)) { e.preventDefault(); S.son ? para() : toca(); } }; addEventListener('keydown', teclas, true);

    var base = function () { return S.quita && S.voz ? S.voz : S.orig; };
    async function preparaVoz() { // versión sin la música vieja: la limpia del servidor si existe; si no, se separa aquí
      if (S.voz || !S.quita || !S.orig) return; if (limpiando) return limpiando;
      return limpiando = (async function () {
        tapa('Dejando solo tu voz…');
        try { var v = null; if (typeof o.voz === 'function') v = await o.voz(); else if (o.voz) { try { var r = await fetch(o.voz); if (r.ok) v = await decodifica(await r.arrayBuffer()); } catch (e) {} } S.voz = v || await soloVoz(S.orig, function (p) { tapa('Dejando solo tu voz… ' + Math.round(p * 100) + '%'); }); }
        catch (e) { S.quita = false; falla(new Error('No pude quitar la música que ya trae. La tuya se va a oír encima.')); }
        tapa(''); limpiando = null;
      })();
    }
    /* escuchar: el video va mudo y el sonido sale de la misma mezcla que se va a guardar */
    function suena() { if (G) G.para(); var at = vid.currentTime + (ctx.outputLatency || 0) + .03; ini = { w: ctx.currentTime + .03, d: Math.min(S.T, at) }; G = arma(ctx, base(), S.mus, S.pts, S.T, ini.d, ini.w); }
    async function toca() {
      if (!S.T || ocupado) return; ctx = ctx || new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SR }); ctx.resume();
      if (vid.ended || vid.currentTime > S.T - .15) vid.currentTime = 0;
      try { await vid.play(); } catch (e) { return; } if (!vivo) return; S.son = true; el.classList.add('son'); suena();
    }
    function para() { S.son = false; el.classList.remove('son'); vid.pause(); if (G) { G.para(); G = null; } marca(); }
    vid.addEventListener('ended', para);
    reloj = setInterval(function () { // si el video se atrasa, el sonido se vuelve a acomodar
      if (S.son && ini && !vid.seeking) { var va = ini.d + ctx.currentTime - ini.w - (ctx.outputLatency || 0), dif = va - vid.currentTime; if (Math.abs(dif) > .12 && ctx.currentTime > ini.w + .4) suena(); }
    }, 400);
    (function cuadro() { if (!vivo) return; if (S.son) marca(); requestAnimationFrame(cuadro); })();
    function salta(t) { vid.currentTime = Math.max(0, Math.min(S.T - .05, t)); if (S.son) vid.addEventListener('seeked', function () { if (S.son) suena(); }, { once: true }); marca(); }
    var act = -1; function marca() { if (S.paso !== 2 || !S.T) return; var u = q('.mus-lt u'); if (!u) return; var t = vid.currentTime; u.style.left = t / S.T * 100 + '%'; q('[data-t0]').textContent = mmss(t); var i = tramo(S.pts, t); if (i !== act && !arrastra) { act = i; ajuste(); } }

    async function elige(id) {
      var n = ++pide; S.id = id; S.err = ''; S.carga = id; S.mus = null; if (ctx) ctx.resume(); else ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SR }); if (S.son) suena(); lineas();
      try { var b = await cancion(id); if (n !== pide || !vivo) return; S.mus = b; S.carga = ''; lineas(); pieza(); if (S.son) suena(); else if (S.T && !limpiando) toca(); } catch (e) { if (n === pide) { S.id = ''; S.carga = ''; falla(e); } }
    }
    function lineas() { el.querySelectorAll('.mus-p').forEach(function (b) { var on = b.dataset.id === S.id; b.classList.toggle('on', on); b.classList.toggle('car', on && S.carga === S.id); b.setAttribute('aria-pressed', on); b.querySelector('i').innerHTML = ic(on ? (S.carga ? 'gira' : 'onda') : 'play'); }); pieza(); }
    function pieza() { // botones de abajo
      var listo = S.T && S.mus && !ocupado;
      pie.innerHTML = S.paso === 1 ? '<button type="button" class="mus-k p" data-m="sig"' + (listo ? '' : ' disabled') + '>' + (S.id ? 'Ajustar volumen' : 'Elige una canción') + '</button>'
        : '<button type="button" class="mus-k' + (o.guardar ? '' : ' p') + '" data-m="baja"' + (listo ? '' : ' disabled') + '>' + ic('bajar') + 'Descargar</button>' + (o.guardar ? '<button type="button" class="mus-k p" data-m="guarda"' + (listo ? '' : ' disabled') + '>' + ic('ok') + 'Dejarla en mi video</button>' : '');
    }
    var arrastra = false;
    function dibujo() { // la altura es el volumen en cada momento
      var W = 1000, H = 100, T = S.T || 1, x = function (t) { return (t / T * W).toFixed(1); }, y = function (v) { return (H - 6 - v * .84).toFixed(1); }, i = tramo(S.pts, vid.currentTime), d = '', caj = '', li = '';
      S.pts.forEach(function (p, k) { var z = S.pts[k + 1] ? S.pts[k + 1].t : T, r = Math.min(SUBE, T); d += (k ? 'L' + x(p.t + r) : 'M' + x(0)) + ' ' + y(p.v) + 'L' + x(z) + ' ' + y(p.v); if (k === i) caj = '<rect class="on" x="' + x(p.t) + '" y="' + y(p.v) + '" width="' + (x(z) - x(p.t)) + '" height="' + (H - y(p.v)) + '"/>'; if (k) li += '<line x1="' + x(p.t) + '" x2="' + x(p.t) + '" y1="0" y2="' + H + '"/>'; });
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + 'L' + W + ' ' + H + 'L0 ' + H + 'Z"/>' + caj + li + '</svg>';
    }
    function ajuste() { // lo que depende del momento donde vas
      var i = tramo(S.pts, vid.currentTime), p = S.pts[i], z = S.pts[i + 1] ? S.pts[i + 1].t : S.T, r = q('.mus-r'); if (!r) return; act = i;
      if (!arrastra) r.value = p.v; r.style.setProperty('--p', p.v + '%'); r.setAttribute('aria-valuetext', p.v + ' por ciento'); q('.mus-c output').textContent = p.v ? p.v + '%' : 'Muda';
      q('[data-tr]').textContent = S.pts.length < 2 ? 'Volumen en todo el video' : 'Volumen de ' + mmss(p.t) + ' a ' + mmss(z); q('[data-m=junta]').hidden = !i; var sv = q('.mus-lt svg'); if (sv) sv.outerHTML = dibujo();
    }
    function pinta() {
      if (!vivo) return; tit.textContent = S.paso === 1 ? 'Elige la música' : 'Ajusta el volumen'; var er = S.err ? '<p class="mus-er" role="alert">' + esc(S.err) + '</p>' : '';
      if (S.paso === 1) {
        if (!S.L) { cu.innerHTML = er || '<div class="mus-as">Cargando la música…</div>'; return pieza(); }
        var yo = S.L.pistas.filter(function (p) { return p.id === S.id; })[0]; S.tipo = S.tipo || (yo ? yo.t : S.L.tipos[0][0]);
        cu.innerHTML = er + '<div class="mus-t" role="group" aria-label="Tipo de música">' + S.L.tipos.map(function (t) { return '<button type="button" data-tipo="' + t[0] + '" class="' + (t[0] === S.tipo ? 'on' : '') + '" aria-pressed="' + (t[0] === S.tipo) + '">' + esc(t[1]) + '</button>'; }).join('') + '</div><div class="mus-l">' + S.L.pistas.filter(function (p) { return p.t === S.tipo; }).map(function (p) { return '<button type="button" class="mus-p" data-id="' + p.id + '"><i></i><span><b>' + esc(p.n) + '</b><small>' + esc(p.c) + '</small></span></button>'; }).join('') + '</div>';
        var on = q('.mus-t .on'); if (on) on.parentNode.scrollLeft = on.offsetLeft - 60; return lineas();
      }
      var P = S.L.pistas.filter(function (p) { return p.id === S.id; })[0] || { n: '' };
      cu.innerHTML = er + '<div class="mus-c"><h3><span>' + esc(P.n) + '</span><output></output></h3><small data-tr></small><input class="mus-r" type="range" min="0" max="100" step="1" aria-label="Volumen de la música"><div class="mus-lt" data-linea><svg></svg><u></u></div><div class="mus-hr"><span data-t0>0:00</span><span>' + mmss(S.T) + '</span></div><div class="mus-2"><button type="button" class="mus-k" data-m="corta">Cambiar volumen desde aquí</button><button type="button" class="mus-k" data-m="junta" hidden>' + ic('x') + 'Quitar este cambio</button></div></div>'
        + (o.trae || o.voz || S.quita ? '<button type="button" class="mus-s" role="switch" data-m="quita" aria-checked="' + S.quita + '"><span><b>Quitar la música que ya trae</b><small>Deja solo tu voz para que no se encimen</small></span><u></u></button>' : '');
      var r = q('.mus-r'), en = -1;
      r.addEventListener('pointerdown', function () { en = tramo(S.pts, vid.currentTime); arrastra = true; });
      r.addEventListener('input', function () { var i = arrastra && en >= 0 ? en : tramo(S.pts, vid.currentTime); S.pts[i].v = +r.value; r.style.setProperty('--p', r.value + '%'); q('.mus-c output').textContent = +r.value ? r.value + '%' : 'Muda'; var sv = q('.mus-lt svg'); if (sv) sv.outerHTML = dibujo(); if (G && G.vol) { var w = ctx.currentTime; curva(G.vol.gain, S.pts, Math.min(S.T, ini.d + w - ini.w), w, S.T); } });
      var suelta = function () { arrastra = false; en = -1; ajuste(); }; r.addEventListener('pointerup', suelta); r.addEventListener('pointercancel', suelta); r.addEventListener('change', suelta);
      var L = q('[data-linea]'), ir = function (e) { var b = L.getBoundingClientRect(); salta((e.clientX - b.left) / b.width * S.T); ajuste(); }; L.addEventListener('pointerdown', function (e) { L.setPointerCapture(e.pointerId); ir(e); }); L.addEventListener('pointermove', function (e) { if (e.buttons) ir(e); });
      act = -1; ajuste(); marca(); pieza();
    }
    async function crea() {
      if (S.hecho && S.hecho.k === JSON.stringify([S.id, S.pts, S.quita])) return S.hecho.b;
      await preparaVoz(); tapa('Pegando la música…'); var au = await mezcla(base(), S.mus, S.pts, S.T), b = await pega(S.blob, au, function (p) { tapa('Pegando la música… ' + Math.round(p * 100) + '%'); });
      S.hecho = { k: JSON.stringify([S.id, S.pts, S.quita]), b: b }; return b;
    }
    el.addEventListener('click', async function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return; var m = b.dataset.m;
      if (b.dataset.tipo) { S.tipo = b.dataset.tipo; S.err = ''; pinta(); cu.scrollTop = 0; return; }
      if (b.dataset.id) return b.dataset.id === S.id && S.mus ? (S.son ? para() : toca()) : elige(b.dataset.id);
      if (m === 'play') return S.son ? para() : toca();
      if (m === 'atras') { if (ocupado) return; if (S.paso === 2) { S.paso = 1; S.err = ''; return pinta(); } return cierra(); }
      if (m === 'sig') { S.paso = 2; S.err = ''; pinta(); cu.scrollTop = 0; return; }
      if (m === 'corta') { var t = Math.floor(vid.currentTime * 10) / 10, i = tramo(S.pts, t); if (t < .8 || S.T - t < 1 || (i && t - S.pts[i].t < .8)) { S.err = ''; return aviso(t < .8 || S.T - t < 1 ? 'Primero lleva el video al momento donde quieres el cambio' : 'Ya hay un cambio en ese momento'); } S.pts.splice(i + 1, 0, { t: t, v: S.pts[i].v }); act = -1; ajuste(); if (S.son) para(); return aviso('Ahora sube o baja el volumen: cambia desde ' + mmss(t)); }
      if (m === 'junta') { var j = tramo(S.pts, vid.currentTime); if (j) S.pts.splice(j, 1); act = -1; ajuste(); if (S.son) suena(); return; }
      if (m === 'quita') { S.quita = !S.quita; b.setAttribute('aria-checked', S.quita); if (S.quita) await preparaVoz(); b.setAttribute('aria-checked', S.quita); if (S.son) suena(); return; }
      if (m === 'baja' || m === 'guarda') {
        if (ocupado) return; para(); ocupado = true; S.err = ''; pieza();
        try {
          var blob = await crea(), P = await pista(S.id), sel = { pista: S.id, nombre: P ? P.n : '', pts: S.pts.map(function (p) { return { t: p.t, v: p.v }; }), quita: S.quita };
          if (m === 'baja') { var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = (o.nombre || 'video') + '-con-musica.mp4'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 6e4); aviso('Listo: se descargó con la música'); }
          else { await o.guardar(blob, sel, function (p) { tapa('Guardando… ' + Math.round(p * 100) + '%'); }); ocupado = false; return cierra(); }
        } catch (er) { falla(er); }
        ocupado = false; tapa(''); pieza();
      }
    });
    function aviso(t) { var v = el.querySelector('.mus-av'), d = document.createElement('div'); if (v) v.remove(); d.className = 'mus-av'; d.setAttribute('role', 'status'); d.textContent = t; el.appendChild(d); setTimeout(function () { d.remove(); }, 3000); }

    pinta(); lista().then(function (l) { S.L = l; if (vivo) { if (S.id && !l.pistas.some(function (p) { return p.id === S.id; })) S.id = ''; pinta(); if (S.id) cancion(S.id).then(function (b) { S.mus = b; pinta(); }).catch(falla); } }).catch(falla);
    (async function () {
      try {
        if (o.video instanceof Blob) S.blob = o.video; else { var r = await fetch(o.video); if (!r.ok) throw new Error('No se pudo abrir el video. Revisa tu internet.'); S.blob = await r.blob(); }
        if (!vivo) return; url = URL.createObjectURL(S.blob); await new Promise(function (ok, ko) { vid.onloadedmetadata = ok; vid.onerror = function () { ko(new Error('Este celular no pudo abrir el video.')); }; vid.src = url; }); var T = vid.duration;
        try { S.orig = await decodifica(await S.blob.arrayBuffer()); } catch (e) { S.orig = null; } // sin sonido: solo va la música
        if (!vivo) return; if (S.quita) { S.T = T; await preparaVoz(); } S.T = T; tapa(''); pieza(); if (S.mus && S.id && S.paso === 1) lineas();
      } catch (e) { tapa(''); falla(e); }
    })();
  }
  window.INKMUSICA = { abre: abre, lista: lista, _t: { mezcla: mezcla, pega: pega, soloVoz: soloVoz, decodifica: decodifica, nivel: nivel, cancion: cancion, SR: SR } };
})();
