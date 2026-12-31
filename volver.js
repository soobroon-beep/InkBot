/* INKBOT · VOLVER. Lo ya creado en Historias y Diccionario no se pierde al irse para atrás.
   · Guarda la última creación de cada sección (las 2 versiones, cuál eligió, su tema y su fondo): también regresa si se cerró la app.
   · «Atrás» del celular baja un nivel a la vez (fondo → tema → resultado o menú → inicio) en vez de cerrar la app. */
(function () {
  'use strict';
  var K = 'inkbot_ultimas', S = {}, con = {}, dep = 0, espera = 0, nav = false, reloj;
  try { S = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) {}
  function graba() { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} }
  function $(x) { return document.getElementById(x); }
  function bien(s) { return s && Array.isArray(s.v) && s.v.length ? s : null; }

  /* ── La última creación ── con[k] = {tema: api de INK_TEMA, fondo: api de FONDOS, pinta(s): la dibuja otra vez} */
  var V = window.VOLVER = {
    con: function (k, o) { con[k] = Object.assign(con[k] || {}, o); },
    guarda: function (k, o) { var c = con[k], t = c.tema.lee(); S[k] = Object.assign({ i: 0, tema: t.tema, val: t.val, bg: c.fondo.actual() }, JSON.parse(JSON.stringify(o))); graba(); },
    cambia: function (k, o) { if (!bien(S[k])) return; Object.assign(S[k], o); graba(); },
    hay: function (k) { return !!bien(S[k]); },
    titulo: function (k) { var s = bien(S[k]), c = s && (s.v[s.i] || s.v[0]); return c ? [c.title1 || c.name1, c.title2 || c.name2].filter(Boolean).join(' ').trim() : ''; },
    // Regresa el tema y el fondo que tenía; si la app se cerró, también la dibuja
    regresa: function (k, visible) {
      var s = bien(S[k]), c = con[k]; if (!s) return; s = JSON.parse(JSON.stringify(s)); var t = c.tema.lee();
      if (t.tema !== s.tema || t.val !== s.val) c.tema.pon(s.tema, s.val);
      if (s.bg && c.fondo.actual() !== s.bg) c.fondo.pon(s.bg);
      if (!visible) { c.fondo.pon(s.bg); c.pinta(s); }
    },
    sync: sync
  };

  /* ── «Atrás» del celular ── cada nivel es una entrada del historial: {ink: n} */
  function pc() { return innerWidth > 768; }
  function donde() { var sp = $('splash'); if (!sp || !sp.classList.contains('hide') || !window.G_DICT) return ''; return $('inkbot-app').style.display === 'flex' ? 's' : $('dict-app').classList.contains('show') ? 'd' : ''; }
  function pasos(G) { return pc() || G.n === 3 ? 0 : G.n - 1 + (G.desde ? 1 : 0); }
  function nivel() {
    var d = donde(); if (!d) return 0;
    if (d === 'd') return 1 + pasos(G_DICT) + (F_DICT.abierta() ? 1 : 0);
    if (pc()) return 1 + (F_HIST.abierta() ? 1 : 0);
    return CONT.menu ? 1 : 2 + (CONT.tab === 'story' ? pasos(G_HIST) + (F_HIST.abierta() ? 1 : 0) : 0);
  }
  function baja() {
    var d = donde(), G = d === 'd' ? G_DICT : G_HIST, F = d === 'd' ? F_DICT : F_HIST;
    if (F.abierta()) return F.cierra();
    if (!pc() && (d === 'd' || (!CONT.menu && CONT.tab === 'story'))) { if (G.n === 2) return G.ir(1); if (G.n === 1 && G.desde) return G.vuelve(); }
    if (d === 's') CONT.atras(); else goSplash();
  }
  function sync() {
    if (nav || espera) return; var t = nivel();
    try {
      while (dep < t) { history.pushState({ ink: dep + 1 }, ''); dep++; }
      if (dep > t) { espera = 1; var n = t - dep; dep = t; history.go(n); clearTimeout(reloj); reloj = setTimeout(function () { if (espera) { espera = 0; sync(); } }, 700); }
    } catch (e) { espera = 0; }
  }
  try { history.replaceState(Object.assign({}, history.state, { ink: 0 }), ''); } catch (e) {}
  addEventListener('popstate', function (e) {
    dep = (e.state && e.state.ink) || 0;
    if (espera) { espera = 0; clearTimeout(reloj); return sync(); }
    if (!donde() && !dep) return;
    if (!window.INK_REC) { nav = true; for (var i = 0; i < 8 && nivel() > dep; i++) baja(); nav = false; } // creando el video no se sale
    sync();
  });
})();
