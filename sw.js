// INKBOT PRO — Service Worker con cache offline
const CACHE = 'inkbot-v95';
const ASSETS = [
  './',
  './index.html',
  './ui-patrones.css',
  './ui.css',
  './ui-modulos.css',
  './estudio.css',
  './ui.js',
  './gato.js',
  './guia.js',
  './fondos.js',
  './volver.js',
  './guia.css',
  './guia-gato.webp?v=2',
  './guia-gato3d.webp?v=2',
  './fonts/archivo.woff2',
  './reels.js',
  './exito-taller.js',
  './exito-taller.css',
  './musica.js',
  './musica.css',
  './stencil.js',
  './stencil.css',
  './stencil-worker.js',
  './brain.js',
  './mis-llaves.js',
  './temas.js',
  './ia-selector.js',
  './icons/marcas/claude.svg',
  './icons/marcas/openai.svg',
  './icons/marcas/gemini.svg',
  './icons/marcas/grok.svg',
  './icons/marcas/groq.svg',
  './icons/marcas/openrouter.svg',
  './vendor/brain-learn.js',
  './vendor/supertonic/supertonic-es.js',
  './vendor/mp4box/mp4box.all.min.js',
  './vendor/piper/piper-tts-web.js',
  './vendor/piper/piper-o91UDS6e.js',
  './vendor/piper/voices_static-D_OtJDHM.js',
  './manifest.json',
  './logo.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './icon-dark-192.png',
  './icon-dark-512.png',
  './icon-dark-maskable-192.png',
  './icon-dark-maskable-512.png',
  './manifest-pc2.json',
  './icon-pc2-32.png',
  './icon-pc2-192.png',
  './icon-pc2-512.png'
];

// Instala y precachea los archivos clave de la app
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())
  );
});

// Limpia caches viejos al activar una versión nueva
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== 'inkbot-settings' && k.indexOf('inkbot-voz') !== 0 && k.indexOf('inkbot-stencil-modelos') !== 0).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Estrategia: cache-first para los assets propios, con fallback a red.
// Para navegaciones (recarga de la página), si no hay red devuelve index.html.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // Manifest: usa el icono elegido en Ajustes (original o fondo negro)
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.endsWith('/manifest.json')) {
    e.respondWith(manifestConIcono(req));
    return;
  }

  // Otras apps del mismo sitio (Neural Brain, etc.): siempre de la red, sin guardarlas aquí
  if (url.origin === self.location.origin && url.pathname.indexOf(new URL(self.registration.scope).pathname) !== 0) return;

  // Modelos del stencil: los guarda el propio generador en su caché
  if (url.origin === self.location.origin && /\.onnx$/.test(url.pathname) && url.pathname.indexOf('/vendor/') >= 0) return;

  // Canciones de «Ponerle música»: van directo a la red (pesan mucho para guardarlas todas)
  if (url.origin === self.location.origin && /\/musica\/.+\.m4a$/.test(url.pathname)) return;

  // Modelos de voz: los descarga y guarda la propia app (no duplicar en este caché)
  if ((url.origin === self.location.origin && url.pathname.indexOf('/voz/') >= 0) || url.hostname === 'huggingface.co' || /(^|\.)hf\.co$/.test(url.hostname)) return;

  // Estudio: las llamadas a Google/Firebase (datos, login, Calendar, Drive) van directo a la red, sin caché
  if (/(^|\.)googleapis\.com$|(^|\.)firebaseapp\.com$|^accounts\.google\.com$|^apis\.google\.com$|(^|\.)firebaseio\.com$/.test(url.hostname)) return;

  // Librerías externas (SDK de Firebase, JSZip, fuentes): se guardan para que la app abra sin conexión
  if ((url.hostname === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) || url.hostname === 'cdnjs.cloudflare.com' || url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); }
        return res;
      }))
    );
    return;
  }

  // Código de la app (página, .js, .css): primero la red para que los arreglos lleguen al instante;
  // sin conexión usa lo guardado
  if (url.origin === self.location.origin && (req.mode === 'navigate' || /\.(html|js|css)$/.test(url.pathname))) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then((res) => {
        if (res.ok) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : new Response('', { status: 504, statusText: 'offline' }))))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          // Cachea en caliente las respuestas del mismo origen
          const copy = res.clone();
          if (res.ok && new URL(req.url).origin === self.location.origin) {
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => {
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'offline' });
        });
    })
  );
});

// Devuelve el manifest con los iconos según la elección guardada por la app
function manifestConIcono(req) {
  return caches.open('inkbot-settings')
    .then((c) => c.match('./__app-icon'))
    .then((r) => (r ? r.text() : 'original'))
    .catch(() => 'original')
    .then((choice) =>
      fetch(req).catch(() => caches.match('./manifest.json')).then((res) => res.json().then((m) => {
        if (choice === 'dark' && Array.isArray(m.icons)) {
          m.icons = m.icons.map((i) => Object.assign({}, i, { src: i.src.replace(/^(\.\/)?icon-/, '$1icon-dark-') }));
        }
        return new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/manifest+json' } });
      }))
    );
}

// ☁️ Reels en la nube: Chrome sube los clips con la app cerrada y aquí avisa cómo terminó
function avisoSubida(e, title, body) {
  e.waitUntil((e.updateUI ? e.updateUI({ title: title }).catch(() => {}) : Promise.resolve()).then(() => self.registration.showNotification(title, { body: body, tag: 'inkbot-nube', icon: 'icon-192.png', data: { url: './#/nube' } }).catch(() => {})));
}
self.addEventListener('backgroundfetchsuccess', (e) => avisoSubida(e, 'Clips subidos', 'El servidor arma tu reel. Te aviso cuando esté listo.'));
self.addEventListener('backgroundfetchfail', (e) => avisoSubida(e, 'No terminaron de subir tus clips', 'Abre Crear reel y vuelve a mandarlo.'));
self.addEventListener('backgroundfetchclick', (e) => e.waitUntil(self.clients.openWindow('./#/nube')));
// Avisos del Taller de Éxito con la app cerrada (los manda el servidor de la Sala); al tocarlos abren el Taller aquí en INKBOT
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch (x) {}
  const url = String(m.url || './#/exito').replace(/^https:\/\/[^/]+\/sala-de-agentes\/(#\/exito)/, './$1');
  e.waitUntil(self.registration.showNotification(m.title || 'Taller de Éxito', { body: m.body || '', tag: m.tag || 'exito', icon: 'icon-192.png', data: { url: url }, renotify: true }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => { const w = ws.find((x) => x.url.includes('/InkBot/')); return w ? w.focus().then((c) => c.navigate(url)).catch(() => {}) : self.clients.openWindow(url); }));
});
