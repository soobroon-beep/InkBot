/* INKBOT · FONDOS ANIMADOS de Historias y Diccionario.
   · «Sorpréndeme» saca uno al azar en cada creación: baraja todos y no repite ninguno hasta que ya salieron los demás (también al reabrir la app).
   · Con la historia ya hecha, «Cambiar» abre la tira de fondos ahí mismo: se ve arriba al tocarlo y ese es el que se descarga.
   La lista sale de los botones de #bg-pills (index.html): un fondo nuevo se agrega ahí y se dibuja en drawAnimBgFrame. */
(function () {
  'use strict';
  var K = 'inkbot_fondos', L = [], UI = window.INKUI;
  function $(x) { return document.getElementById(x); }
  function lee() { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } }
  function existe(v) { return L.some(function (x) { return x.v === v; }); }
  function azar(k, no) {
    var m = lee(), r = (Array.isArray(m[k]) ? m[k] : []).filter(function (v) { return existe(v) && v !== no; });
    if (!r.length) { r = L.map(function (x) { return x.v; }).filter(function (v) { return v !== no; }); for (var i = r.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = r[i]; r[i] = r[j]; r[j] = t; } }
    var v = r.shift(); m[k] = r; try { localStorage.setItem(K, JSON.stringify(m)); } catch (e) {}
    return v;
  }
  function boton(x) { return '<button type="button" class="pill" data-val="' + x.v + '"><i style="--a:' + x.a + ';--b:' + x.b + '"></i>' + x.n + '</button>'; }
  /* o: {k, pills, sf, pon(v): dibuja ese fondo, elige(): se tocó uno en el paso, cambia(v): se cambió con la historia hecha, abre(sí): se abrió o cerró la tira} */
  function monta(o) {
    var caja = $(o.pills), sf = $(o.sf), pref = 'random', act = '', api;
    if (!L.length) L = [].map.call($('bg-pills').querySelectorAll('.pill'), function (p) { var s = p.querySelector('i').style; return { v: p.dataset.val, n: p.textContent.trim(), a: s.getPropertyValue('--a').trim(), b: s.getPropertyValue('--b').trim() }; });
    caja.className = 'pills fondos-g corto';
    caja.innerHTML = '<button type="button" class="pill pg-all on" data-val="random">Sorpréndeme</button>' + L.map(boton).join('');
    var mas = document.createElement('button'); mas.type = 'button'; mas.className = 'ver-mas'; mas.innerHTML = 'Ver todos los fondos' + UI.ic('abajo'); caja.after(mas);
    mas.addEventListener('click', function () { caja.classList.remove('corto'); mas.hidden = true; });
    var b = document.createElement('button'), t = document.createElement('div'); b.type = 'button'; b.className = 'fondo-b'; b.hidden = true; t.className = 'fondo-t'; t.hidden = true;
    t.innerHTML = '<div class="fondo-l"><button type="button" class="pill azar" data-val="random"><i>' + UI.ic('otra') + '</i>Otro al azar</button>' + L.map(boton).join('') + '</div><button type="button" class="bt p full">Listo</button>';
    sf.before(b, t);
    function marca(c, v) { [].forEach.call(c.querySelectorAll('.pill'), function (p) { var on = p.dataset.val === v; p.classList.toggle('on', on); p.setAttribute('aria-pressed', on); }); }
    function pinta() { var x = L.filter(function (y) { return y.v === act; })[0]; if (!x) return; b.innerHTML = '<i style="--a:' + x.a + ';--b:' + x.b + '"></i><span>Fondo: <b>' + x.n + '</b></span><em>' + (t.hidden ? 'Cambiar' : 'Cerrar') + '</em>'; b.setAttribute('aria-expanded', !t.hidden); marca(t, act); }
    function pon(v) { if (!existe(v)) return; act = v; o.pon(v); pinta(); }
    function abre(si) { if (t.hidden === !si) return; t.hidden = !si; pinta(); if (si) { var on = t.querySelector('.pill.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' }); } if (o.abre) o.abre(si); }
    caja.addEventListener('click', function (e) { var p = e.target.closest('.pill'); if (!p) return; pref = p.dataset.val; marca(caja, pref); UI.toque(); pon(pref === 'random' ? azar(o.k, act) : pref); if (o.elige) o.elige(); });
    b.addEventListener('click', function () { UI.toque(); abre(t.hidden); });
    t.addEventListener('click', function (e) {
      var p = e.target.closest('.pill'); if (e.target.closest('.bt')) return abre(false); if (!p) return;
      var az = p.dataset.val === 'random'; pon(az ? azar(o.k, act) : p.dataset.val); UI.toque(); if (o.cambia) o.cambia(act);
      if (az) { var on = t.querySelector('.pill.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }
    });
    api = {
      nueva: function () { abre(false); pon(pref === 'random' ? azar(o.k, act) : pref); b.hidden = false; return act; }, // cada creación nueva
      pon: function (v) { abre(false); pon(existe(v) ? v : act); b.hidden = false; }, // una guardada, con su propio fondo
      cierra: function () { abre(false); }, actual: function () { return act; }, abierta: function () { return !t.hidden; }, nombre: function () { return (caja.querySelector('.on') || { textContent: '' }).textContent.trim(); }
    };
    marca(caja, pref); pon(azar(o.k)); if (o.elige) o.elige(true); return api;
  }
  window.FONDOS = { monta: monta, azar: azar, lista: function () { return L; } };
})();
