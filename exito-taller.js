/* INKBOT · TALLER DE ÉXITO
   Aquí ves y manejas a tus Agentes del Éxito sin salir de INKBOT: proyectos, subir material, revisar y aprobar Reels,
   tu semana, tus clientes de Instagram, el informe de la analista y los ajustes.
   Los agentes trabajan 24/7 en la Sala de agentes (servidor «sala-exito»); este panel es el MISMO de la Sala
   (js/exito.js se carga desde la Sala), solo que con el estilo de INKBOT (exito-taller.css).
   Tu cuenta: la de Google de la Sala (proyecto Firebase criptochart-bd774). La primera vez te pide elegir tu cuenta y queda guardada. */
(function () {
  'use strict';
  var SALA = 'https://soobroon-beep.github.io/sala-de-agentes/';
  var CFG = {apiKey: 'AIzaSyDCPmWHev8zpRitGpyyqfxWhAe6rtZKHR4', authDomain: 'criptochart-bd774.firebaseapp.com', projectId: 'criptochart-bd774', storageBucket: 'criptochart-bd774.firebasestorage.app', messagingSenderId: '803196219118', appId: '1:803196219118:web:c1a525dc60f0478d5e0dff'};
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var app = null, auth = null, db = null, user = null, ready = null, panel = null, view = null, loaded = null;
  function load(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error('No cargó ' + src)); }; document.head.appendChild(s); }); }

  /* conexión a tu cuenta de la Sala (app de Firebase aparte, no toca la de INKBOT) */
  function init() {
    if (ready) return ready;
    ready = (async function () {
      if (!window.firebase || !window.firebase.firestore) { await load(SDK + 'firebase-app-compat.js'); await Promise.all([load(SDK + 'firebase-auth-compat.js'), load(SDK + 'firebase-firestore-compat.js')]); }
      var fb = window.firebase; app = fb.apps.filter(function (a) { return a.name === 'sala-exito'; })[0] || fb.initializeApp(CFG, 'sala-exito');
      auth = app.auth(); db = app.firestore();
      try { await auth.getRedirectResult(); } catch (e) {}
      await new Promise(function (res) { var first = true; auth.onAuthStateChanged(function (u) { user = u; if (first) { first = false; res(); } else if (panel && panel.classList.contains('show')) route(); }); });
      return true;
    })().catch(function (e) { console.warn('[Taller de Éxito] cuenta', e); ready = null; return false; });
    return ready;
  }
  var cloud = {
    init: init,
    user: function () { return user; },
    signIn: async function () { await init(); var p = new window.firebase.auth.GoogleAuthProvider(); try { await auth.signInWithPopup(p); } catch (e) { if (/popup/.test(e.code || '')) return auth.signInWithRedirect(p); throw e; } },
    get: async function (n) { if (!(await init()) || !user) return null; var s = await db.doc('users/' + user.uid + '/data/' + n).get(); return s.exists ? s.data() : null; },
    set: async function (n, o) { if (!(await init()) || !user) throw new Error('Inicia sesión con Google'); return db.doc('users/' + user.uid + '/data/' + n).set(o); }
  };

  function ensure() {
    if (panel) return Promise.resolve();
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'exito-taller.css?v=7'; document.head.appendChild(css);
    panel = document.createElement('div'); panel.id = 'exito-app'; panel.className = 'inkx s-exito';
    panel.innerHTML = '<main id="exito-view"></main>';
    document.body.appendChild(panel); view = panel.querySelector('#exito-view');
    window.SalaExitoEnv = {cloud: cloud, auth: function () { return auth; }, firebase: window.firebase, base: SALA, home: '#/inkbot', title: 'Taller de Éxito'};
    if (!loaded) loaded = init().then(function () { window.SalaExitoEnv.firebase = window.firebase; return load(SALA + 'js/exito.js?v=' + Math.floor(Date.now() / 6e5)); });
    return loaded;
  }
  function route() {
    if (!panel || !window.SalaExito) return;
    var h = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    if (h[0] !== 'exito') return;
    window.SalaExito.render(view, h.slice(1)); panel.scrollTop = 0;
  }
  async function open() {
    try { await ensure(); } catch (e) { alert('No se pudo abrir el Taller de Éxito: ' + e.message); return; }
    var sp = document.getElementById('splash'); if (sp) sp.classList.add('hide'); // al entrar desde un aviso el menú principal quedaba encima
    panel.classList.add('show'); document.body.style.overflow = 'hidden';
    if (!/^#\/exito/.test(location.hash)) location.hash = '#/exito'; else route();
  }
  function hide() { if (panel) panel.classList.remove('show'); document.body.style.overflow = ''; }
  addEventListener('hashchange', function () {
    if (/^#\/exito/.test(location.hash)) { if (panel && panel.classList.contains('show')) route(); else open(); }
    else if (location.hash === '#/inkbot' && panel && panel.classList.contains('show')) { hide(); history.replaceState(null, '', location.pathname + location.search); if (typeof window.goSplash === 'function') window.goSplash(); else { var sp = document.getElementById('splash'); if (sp) sp.classList.remove('hide'); } }
  });
  /* Para el Creador de Reels (☁️ En la nube): carga el panel sin abrirlo y da acceso a la nube */
  function api() { return ensure().then(function () { return init(); }).then(function () { if (!window.SalaExito || !window.SalaExito.cloudReel) throw new Error('La nube aún no está lista, intenta en un minuto'); return window.SalaExito; }); }
  /* Notificaciones desde Ajustes generales: registra este celular para lo que manda el servidor (Taller, clientes, publicaciones y reels en la nube) */
  var AV = 'exito-push-at', local = function () { try { return Notification.permission === 'granted' && +localStorage.getItem(AV) > 0; } catch (e) { return false; } };
  var avisos = {
    local: local,
    estado: function () { // abrir Ajustes también deja cargada la cuenta, para que Google no bloquee su ventana al tocar el botón
      api().catch(function () {});
      if (!local()) return Promise.resolve(false);
      return fetch('https://sala-exito.soobroon.workers.dev/info').then(function (r) { return r.json(); }).then(function (j) { return j.push !== 0; }).catch(function () { return true; });
    },
    activa: async function () {
      var x; try { x = await api(); } catch (e) { throw new Error('No se pudo conectar. Revisa tu internet e intenta otra vez.'); }
      if (!user) { try { await cloud.signIn(); } catch (e) { throw new Error('Falta entrar con tu cuenta de Google. Toca otra vez y elige tu cuenta.'); } if (auth.currentUser) user = auth.currentUser; }
      await x.pushOn();
    }
  };
  window.EXITO = {open: open, hide: hide, api: api, avisos: avisos};
  if (/^#\/exito/.test(location.hash)) setTimeout(open, 300); // si entraste directo (p. ej. desde un aviso)
})();
