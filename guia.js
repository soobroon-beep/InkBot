/* INKBOT · EL GUÍA. Se suma a INKUI (ui.js) y lo usan todas las secciones, también el Taller (js/exito.js de sala-de-agentes).
   · di(caja, {t, s, paso, de, p, modo}): el gato samurái dice en UNA frase qué toca hacer; el anillo es el avance. Solo se mueve cuando la frase cambia.
   · html(clave, o): lo mismo en texto, para pantallas que se redibujan completas.
   · preg(bloques): dentro de un paso, una pregunta a la vez.
   · elige(opciones): «¿Qué quieres hacer?» en renglones grandes.
   · mas(clave, título, dato, contenido): lo que no hace falta ahora, guardado en un renglón que se abre. */
(function () {
  'use strict';
  var UI = window.INKUI, AN = 2 * Math.PI * 27, visto = {}, abierto = {}, n = 0;
  var quieto = window.matchMedia ? matchMedia('(prefers-reduced-motion:reduce)') : { matches: false };
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function palabras(t) { return esc(t).split(' ').map(function (w, i) { return '<i style="--n:' + i + '">' + w + '</i>'; }).join(' '); }
  function avance(o) { return o.p != null ? Math.max(0, Math.min(1, o.p)) : o.paso && o.de ? o.paso / o.de : 0; }
  // modo: '' normal · 'piensa' está trabajando (el anillo gira) · 'listo' terminó (brinca y festeja)
  function html(k, o) {
    var p = avance(o), a = visto[k] || { p: 0 }, nueva = a.t !== o.t || a.m !== (o.modo || ''), s = o.s != null ? o.s : o.paso && o.de ? 'Paso ' + o.paso + ' de ' + o.de : '';
    visto[k] = { t: o.t, p: p, m: o.modo || '' };
    return '<div class="guia ' + (o.modo || '') + (nueva ? ' nueva' : '') + (p ? '' : ' sin') + '"><span class="g-gato" aria-hidden="true"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="27"/><circle class="a" cx="30" cy="30" r="27" style="--de:' + (AN * (1 - a.p)).toFixed(1) + ';--a:' + (AN * (1 - p)).toFixed(1) + '"/></svg>'
      + '<span class="g-cara"><ink-gato modo="' + (o.modo || '') + '" di="' + String(o.t || '').split(' ').length + '"' + (nueva ? ' nueva' : '') + '></ink-gato></span></span>' // el gato en 3D: gato.js
      + '<span class="g-dice"><b>' + palabras(o.t) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</span></div>';
  }
  function di(caja, o) {
    if (!caja) return; if (!caja._g) { caja._g = 'g' + (++n); caja.setAttribute('role', 'status'); caja.classList.add('guia-h'); }
    var k = JSON.stringify(o); if (caja._k === k && caja.firstChild) return; caja._k = k; caja.innerHTML = html(caja._g, o);
  }
  /* Señala qué tocar: dos ondas de tinta sobre el botón, una sola vez */
  function senala(el) { if (!el || quieto.matches) return; el.classList.remove('senala'); void el.offsetWidth; el.classList.add('senala'); clearTimeout(el._s); el._s = setTimeout(function () { el.classList.remove('senala'); }, 1900); }

  function preg(els, o) {
    els = [].slice.call(els); o = o || {}; var api = { n: -1, max: 0, total: els.length, els: els };
    api.ir = function (n, q) {
      if (n < 0 || n >= els.length || n === api.n) return false; var de = api.n; api.n = n; api.max = Math.max(api.max, n);
      els.forEach(function (e, i) { e.classList.toggle('q-no', i !== n); e.classList.remove('q-va', 'q-viene'); });
      if (!q && de >= 0) els[n].classList.add(n > de ? 'q-va' : 'q-viene'); if (o.al) o.al(n, de); return true;
    };
    api.sig = function () { return api.ir(api.n + 1); }; api.ant = function () { return api.ir(api.n - 1); };
    api.ultima = function () { return api.n === els.length - 1; };
    api.ir(0, true); return api;
  }
  // op: [{t, s, ic (nombre de INKUI) o svg, at (atributos), n (cuántos esperan)}]
  function elige(op, cls) {
    return '<div class="elige ' + (cls || '') + '">' + op.map(function (x, i) { return '<button type="button" style="--n:' + i + '" ' + (x.at || '') + '><span class="el-i">' + (x.svg || UI.ic(x.ic)) + '</span><span class="el-t"><b>' + esc(x.t) + '</b>' + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span>' + (x.n ? '<em>' + x.n + '</em>' : '') + UI.ic('sig', 's') + '</button>'; }).join('') + '</div>';
  }
  function mas(k, t, dato, h, abre) { return h ? '<details class="g-mas" data-mas="' + esc(k) + '"' + ((k in abierto ? abierto[k] : abre) ? ' open' : '') + '><summary><b>' + esc(t) + '</b>' + (dato !== '' && dato != null ? '<small>' + dato + '</small>' : '') + UI.ic('abajo', 's') + '</summary><div class="g-mas-c">' + h + '</div></details>' : ''; }
  document.addEventListener('toggle', function (e) { var d = e.target; if (d.dataset && d.dataset.mas) abierto[d.dataset.mas] = d.open; }, true);
  /* Listas largas de botones (temas): cada grupo se abre al tocarlo y cierra el anterior */
  function grupos(caja) {
    if (!caja) return; var gs = [].slice.call(caja.querySelectorAll('.pg'));
    gs.forEach(function (g) {
      var b = g.querySelector('b'), c = g.querySelector('div'), h = document.createElement('button'); h.type = 'button'; h.className = 'pg-h'; h.setAttribute('aria-expanded', 'false'); h.innerHTML = '<span>' + b.textContent + '</span><em></em>' + UI.ic('abajo', 's');
      var w = document.createElement('div'); w.className = 'pg-c'; b.replaceWith(h); c.replaceWith(w); w.appendChild(c); c.className = 'pg-in';
      h.addEventListener('click', function () { var ab = !g.classList.contains('open'); gs.forEach(function (x) { var y = x === g && ab; x.classList.toggle('open', y); x.querySelector('.pg-h').setAttribute('aria-expanded', y); }); if (ab) setTimeout(function () { var s = g.closest('.body,.d-cuerpo,.sidebar,.d-sidebar'), r = g.getBoundingClientRect(); if (s && r.bottom > innerHeight - 110) g.scrollIntoView({ block: 'start', behavior: quieto.matches ? 'auto' : 'smooth' }); }, 330); });
    });
    function marca() { gs.forEach(function (g) { var p = g.querySelector('.on'); g.querySelector('.pg-h em').textContent = p ? p.textContent : ''; g.classList.toggle('con', !!p); }); }
    new MutationObserver(marca).observe(caja, { subtree: true, attributes: true, attributeFilter: ['class'] }); marca();
  }
  UI.guia_ = { esc: esc }; UI.di = di; UI.guiaHTML = html; UI.senala = senala; UI.preg = preg; UI.elige = elige; UI.mas = mas; UI.grupos = grupos;
})();
