/* INKBOT · elegir la IA de toda la app (arriba a la derecha) y guardar tus API keys (Ajustes).
   Regla: siempre arranca con la gratis. La IA con tu llave dura solo mientras sigas dentro de la app;
   al minimizar, bloquear o cerrar se regresa a la gratis. */
(function () {
  'use strict';
  var A = window.INKAI, L = window.MisLlaves; if (!A || !L) return;
  var P = A.PROV, FREE = ['kilo', 'ovh', 'llm7', 'pollinations'], MINE = ['claude', 'openai', 'gemini', 'grok', 'groq', 'openrouter', 'custom'];
  var BIG = 40; // con más modelos que esto se muestra un buscador
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function ico(p) { return p === 'custom' ? '<i class="ia-ic">' + window.INKUI.ic('mas') + '</i>' : '<i class="ia-ic"><img src="icons/marcas/' + p + '.svg" alt=""></i>'; }
  var PAL = window.INKUI.ic('ok', 'pal');
  function one(k, v) { var o = {}; o[k] = v; return o; }
  function modelName(p, c) { var m = c.models[p]; return m ? (c.names[p] || m.replace(/^.*\//, '')) : p === 'groq' || p === 'openrouter' ? 'Modelo automático' : 'Modelo sugerido'; }

  var css = document.createElement('style');
  css.textContent = [
    '.ia-btn{display:inline-flex;align-items:center;gap:7px;height:38px;max-width:46vw;padding:0 13px;border:0;border-radius:19px;background:var(--surf);color:var(--txt);font:580 13px var(--f);cursor:pointer;flex-shrink:0;-webkit-tap-highlight-color:transparent;transition:transform .16s var(--e)}',
    '.ia-btn:active{transform:scale(.95)}',
    '.ia-btn i{width:8px;height:8px;border-radius:50%;background:var(--bien) center/contain no-repeat;flex-shrink:0}',
    '.ia-btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.ia-btn.mine{box-shadow:inset 0 0 0 1.6px var(--ac)}.ia-btn.mine i{width:15px;height:15px;border-radius:0;background-color:transparent}',
    '.ia-btn.warn i{background-color:var(--oro)}.ia-btn.mine.warn i{background-color:transparent}',
    '.ia-menu{position:fixed;z-index:999990;width:min(340px,calc(100vw - 24px));max-height:calc(100dvh - 90px);overflow-y:auto;background:var(--surf);border-radius:var(--r3);box-shadow:0 0 0 1px var(--b2),0 24px 60px #000;padding:16px;font-family:var(--f);color:var(--txt);transform-origin:calc(100% - 40px) 0;animation:iaAbre .26s var(--e)}',
    '@keyframes iaAbre{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}',
    '.ia-menu h4{font:620 14px var(--f);color:var(--mut2);margin:0 2px 9px}.ia-menu h4:not(:first-child){margin-top:18px}',
    '.ia-row{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 14px;margin-bottom:8px;border:0;border-radius:var(--r2);background:var(--surf2);color:inherit;font:inherit;text-align:left;cursor:pointer}',
    '.ia-row b{display:block;font-size:15px;font-weight:620}.ia-row small{display:block;font-size:13px;color:var(--mut2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ia-row>span{flex:1;min-width:0}',
    '.ia-row>.pal{display:none;color:var(--ac)}.ia-row.on{box-shadow:inset 0 0 0 2px var(--ac)}.ia-row.on>.pal{display:block}',
    '.ia-ic{width:26px;height:26px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-style:normal}.ia-ic img{width:21px;height:21px;display:block}',
    '.ia-chips{display:flex;flex-wrap:wrap;gap:8px}.ia-chips button{min-height:40px;padding:0 14px;border:0;border-radius:20px;background:var(--surf2);color:var(--txt);font:520 13.5px var(--f);cursor:pointer}.ia-chips button.on{box-shadow:inset 0 0 0 2px var(--ac)}',
    '.ia-note{font-size:13.5px;line-height:1.45;color:var(--mut2);margin:4px 2px 12px}',
    '.ia-cfg{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;border:0;border-radius:var(--r2);background:var(--txt);color:#000;font:640 15px var(--f);cursor:pointer}',
    '#ink-toast{position:fixed;left:50%;top:calc(66px + var(--sat));transform:translate(-50%,-16px) scale(.96);z-index:1000001;width:max-content;max-width:min(440px,calc(100vw - 28px));padding:13px 18px;border-radius:var(--r2);background:var(--txt);color:#000;font:580 14.5px/1.4 var(--f);opacity:0;pointer-events:none;transition:opacity .2s,transform .35s var(--e)}#ink-toast.on{opacity:1;transform:translate(-50%,0)}',
    '.ia-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}',
    '.ia-grid button{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:76px;padding:6px 2px;border:0;border-radius:var(--r2);background:var(--surf2);color:var(--txt);font:520 12px var(--f);cursor:pointer}',
    '.ia-grid button.open{box-shadow:inset 0 0 0 2px var(--txt)}.ia-grid button>.pal{display:none;position:absolute;top:6px;right:6px;width:16px;height:16px;color:var(--bien);stroke-width:3}.ia-grid button.has>.pal{display:block}',
    '.ia-form{display:flex;flex-direction:column;gap:12px;margin-top:10px;padding:16px;border-radius:var(--r3);background:var(--surf2)}',
    '.ia-form b{font-size:16px}.ia-form .ia-by{font-size:13.5px;color:var(--mut2);font-weight:450}.ia-form label{display:flex;flex-direction:column;gap:7px;font-size:14px;color:var(--mut2)}',
    '.ia-form input,.ia-form select{width:100%;min-width:0;box-sizing:border-box;height:52px;border:1.6px solid transparent;border-radius:14px;background:var(--surf);color:var(--txt);padding:0 14px;font:450 16px var(--f);outline:none}.ia-form input:focus,.ia-form select:focus{border-color:var(--txt)}',
    '.ia-acts{display:flex;gap:8px}.ia-acts button{flex:1;min-height:50px;border:0;border-radius:14px;background:var(--surf3);color:var(--txt);font:620 15px var(--f);cursor:pointer}.ia-acts .p{background:var(--txt);color:#000}.ia-acts button:disabled{opacity:.5}',
    '.ia-form a{color:var(--txt);font-size:14px;text-decoration:underline;text-underline-offset:3px;padding:4px 0}.ia-st{font-size:14px;line-height:1.45;color:var(--mut2);overflow-wrap:anywhere}.ia-st.ok{color:var(--bien)}.ia-st.err{color:var(--mal)}.ia-st:empty{display:none}'
  ].join('\n');
  document.head.appendChild(css);

  /* ── Aviso corto ── */
  var tEl = document.createElement('div'), tT; tEl.id = 'ink-toast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl);
  window.INK_TOAST = function (t) { tEl.textContent = t; tEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { tEl.classList.remove('on'); }, 5000); };

  /* ── Menú de arriba a la derecha ── */
  var menu = null, from = null;
  function close() { if (menu) { menu.remove(); menu = null; if (from) from.setAttribute('aria-expanded', 'false'); } }
  function open(btn) {
    close(); from = btn;
    var c = A.getCfg(), cur = A.active(), have = MINE.filter(A.ready);
    function row(p, t, s, i) { return '<button type="button" class="ia-row' + (cur === p ? ' on' : '') + '" data-use="' + p + '">' + i + '<span><b>' + h(t) + '</b><small>' + h(s) + '</small></span>' + PAL + '</button>'; }
    menu = document.createElement('div'); menu.className = 'ia-menu ' + ((btn.closest('.s-contenido,.s-diccionario,.s-estudio,.s-reels,.s-exito,.s-stencil') || {}).className || '').split(' ').filter(function (x) { return /^s-/.test(x); }).join('');
    menu.innerHTML = '<h4>Gratis</h4>' + row('auto', 'Automática', 'Usa la que conteste primero', '<i class="ia-ic">' + window.INKUI.ic('rayo') + '</i>')
      + '<div class="ia-chips">' + FREE.map(function (p) { return '<button type="button" data-use="' + p + '"' + (cur === p ? ' class="on"' : '') + '>' + h(P[p].label) + '</button>'; }).join('') + '</div>'
      + '<h4>Mi IA Pro (con mi llave)</h4>' + have.map(function (p) { return row(p, P[p].label, modelName(p, c), ico(p)); }).join('')
      + '<p class="ia-note">' + (have.length ? 'Si la eliges, la usa toda la app. Al salir de la app regresa la gratis.' : 'Todavía no guardas ninguna llave.') + '</p>'
      + '<button type="button" class="ia-cfg">' + (have.length ? window.INKUI.ic('llave', 's') + 'Llaves y modelos' : window.INKUI.ic('mas', 's') + 'Agregar mi API key') + '</button>';
    document.body.appendChild(menu);
    var r = btn.getBoundingClientRect(); menu.style.top = r.bottom + 8 + 'px'; menu.style.right = Math.max(12, Math.min(document.documentElement.clientWidth - r.right, document.documentElement.clientWidth - menu.offsetWidth - 12)) + 'px';
    btn.setAttribute('aria-expanded', 'true');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ia-btn]');
    if (b) { if (menu && from === b) close(); else open(b); return; }
    if (!menu) return;
    if (!menu.contains(e.target)) return close();
    var u = e.target.closest('[data-use]');
    if (u) { A.setUse(u.dataset.use); close(); tEl.classList.remove('on'); return; }
    if (e.target.closest('.ia-cfg')) { close(); window.INK_AJUSTES(); setTimeout(function () { var d = document.getElementById('aj-ia'); d.open = true; d.scrollIntoView({ block: 'start' }); }, 30); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('resize', close);

  /* ── Salir de la app = vuelve la gratis ── */
  var left = false;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { close(); left = A.resetUse() || left; }
    else if (left) { left = false; window.INK_TOAST('Volviste con la IA gratis. Si quieres la tuya, elígela otra vez arriba a la derecha.'); }
  });
  window.addEventListener('pagehide', function () { A.resetUse(); });

  /* ── Ajustes → Mis IAs ── */
  var box = document.getElementById('aj-ia-box'), sel = '', lists = {}, note = {};
  function st(t, k) { note = { p: sel, t: t, k: k || '' }; var e = box.querySelector('.ia-form [role=status]'); if (e) { e.textContent = t; e.className = 'ia-st ' + (k || ''); } }
  function why(p, e) { return P[p].label + ': ' + String(e.message || 'no respondió').replace(/\.$/, '') + '.' + (e.kind === 'model' && e.detail ? ' ' + e.detail.slice(0, 140) : ''); }
  function options(p, q) {
    var c = A.getCfg(), l = lists[p] || [], cur = c.models[p] || '', best = l.length ? L.suggest(p, l) : '', out = [];
    if (p === 'groq' || p === 'openrouter') out.push(['', p === 'openrouter' ? 'Automático (solo modelos gratis)' : 'Automático (recomendado)']);
    q = String(q || '').trim().toLowerCase();
    l.forEach(function (m) { if (m.id === cur || !q || (m.id + ' ' + m.name).toLowerCase().indexOf(q) >= 0) out.push([m.id, m.name + (m.id === best ? ' · recomendado' : '')]); });
    if (cur && !out.some(function (x) { return x[0] === cur; })) out.unshift([cur, c.names[p] || cur]);
    return out.map(function (x) { return '<option value="' + h(x[0]) + '"' + (x[0] === cur ? ' selected' : '') + '>' + h(x[1]) + '</option>'; }).join('');
  }
  function form(p) {
    var c = A.getCfg(), key = String(c.keys[p] || ''), o = '<div class="ia-form"><b>' + h(P[p].label) + ' <span class="ia-by">de ' + h(P[p].by) + '</span></b>';
    if (p === 'custom') o += '<label>Dirección (URL)<input id="ia-url" type="url" autocomplete="off" placeholder="https://api.deepseek.com/v1" value="' + h(c.url) + '"></label><label>Modelo<input id="ia-mod" autocomplete="off" autocapitalize="off" placeholder="deepseek-chat" value="' + h(c.models.custom || '') + '"></label><label>API key<input id="ia-key" type="password" autocomplete="off" placeholder="' + h(key ? 'Guardada ····' + key.slice(-4) : P[p].keyPh) + '"></label><div class="ia-acts"><button type="button" class="p" data-a="custom">Guardar</button>' + (A.ready(p) ? '<button type="button" data-a="test">Probar</button><button type="button" data-a="del">Quitar</button>' : '') + '</div>';
    else if (!key) o += '<label>API key<input id="ia-key" type="password" autocomplete="off" placeholder="' + h(P[p].keyPh) + '"></label><div class="ia-acts"><button type="button" class="p" data-a="save">Guardar llave</button></div><a href="' + P[p].keyUrl + '" target="_blank" rel="noopener">Sacar mi llave en ' + h(P[p].label) + '</a>';
    else o += '<div class="ia-st ok">Llave guardada ····' + h(key.slice(-4)) + '</div>' + ((lists[p] || []).length > BIG ? '<input id="ia-q" type="search" autocomplete="off" placeholder="Buscar entre ' + lists[p].length + ' modelos">' : '')
      + '<label>Modelo para InkBot<select id="ia-model">' + (options(p) || '<option value="">Cargando modelos…</option>') + '</select></label><div class="ia-acts"><button type="button" class="p" data-a="test">Probar</button><button type="button" data-a="del">Quitar llave</button></div>';
    var n = note.p === p ? note : { t: '', k: '' };
    return o + '<div class="ia-st ' + n.k + '" role="status">' + h(n.t) + '</div></div>';
  }
  function render() {
    box.innerHTML = '<div class="ia-grid">' + MINE.map(function (p) { return '<button type="button" data-p="' + p + '" class="' + (A.ready(p) ? 'has ' : '') + (sel === p ? 'open' : '') + '" aria-expanded="' + (sel === p) + '">' + ico(p) + h(P[p].label) + PAL + '</button>'; }).join('') + '</div>' + (sel ? form(sel) : '');
  }
  function load(p) {
    if (p === 'custom' || lists[p] || !A.ready(p)) return;
    L.models(p, String(A.getCfg().keys[p]).trim()).then(function (l) { lists[p] = l; pickDefault(p, l); if (sel === p) render(); }, function (e) { if (sel === p) st(why(p, e), 'err'); });
  }
  function pickDefault(p, l) {
    if (A.getCfg().models[p]) return; var m = L.suggest(p, l); if (!m) return;
    A.setCfg({ models: one(p, m), names: one(p, (l.filter(function (x) { return x.id === m; })[0] || {}).name || m) });
  }
  box.addEventListener('click', function (e) {
    var g = e.target.closest('[data-p]'), b = e.target.closest('[data-a]');
    if (g) { sel = sel === g.dataset.p ? '' : g.dataset.p; note = {}; render(); if (sel) load(sel); return; }
    if (!b) return; var p = sel, a = b.dataset.a;
    if (a === 'save') {
      var k = document.getElementById('ia-key').value.replace(/\s+/g, ''); if (!k) return st('Pega tu llave primero.', 'err');
      b.disabled = true; st('Revisando la llave…');
      L.models(p, k).then(function (l) {
        lists[p] = l; A.setCfg({ keys: one(p, k), models: one(p, ''), names: one(p, '') }); pickDefault(p, l);
        note = { p: p, t: 'Lista. Elige el modelo; se guarda solo.', k: 'ok' }; render();
      }, function (x) {
        if (x.kind === 'auth' || x.kind === 'credit') { b.disabled = false; return st(why(p, x) + ' No se guardó.', 'err'); }
        A.setCfg({ keys: one(p, k), models: one(p, ''), names: one(p, '') }); note = { p: p, t: 'Llave guardada, pero no pude leer sus modelos: ' + why(p, x), k: 'err' }; render();
      });
    } else if (a === 'custom') {
      var u = document.getElementById('ia-url').value.trim(), m = document.getElementById('ia-mod').value.trim(), ck = document.getElementById('ia-key').value.replace(/\s+/g, '');
      if (!/^https?:\/\//.test(u) || !m) return st('Pon la dirección completa (https://…) y el nombre del modelo.', 'err');
      var patch = { url: u, models: one(p, m) }; if (ck) patch.keys = one(p, ck);
      A.setCfg(patch); note = { p: p, t: 'Guardada.', k: 'ok' }; render();
    } else if (a === 'test') {
      b.disabled = true; st('Pidiendo un texto corto de prueba…');
      A.test(p).then(function (r) { st('Funciona · ' + (r.ms / 1000).toFixed(1) + ' s — «' + r.text.slice(0, 160) + '»', 'ok'); }, function (x) { st(why(p, x), 'err'); }).then(function () { b.disabled = false; });
    } else if (a === 'del') {
      if (!confirm('¿Quitar tu llave de ' + P[p].label + ' de InkBot?')) return;
      A.setCfg({ keys: one(p, ''), models: one(p, ''), names: one(p, ''), url: p === 'custom' ? '' : A.getCfg().url }); delete lists[p]; note = {}; render();
    }
  });
  box.addEventListener('input', function (e) { if (e.target.id === 'ia-q') document.getElementById('ia-model').innerHTML = options(sel, e.target.value); });
  box.addEventListener('change', function (e) {
    if (e.target.id !== 'ia-model') return; var m = e.target.value, o = e.target.selectedOptions[0];
    A.setCfg({ models: one(sel, m), names: one(sel, m ? o.textContent.replace(/ · recomendado$/, '') : '') }); st('Modelo guardado.', 'ok');
  });
  document.addEventListener('ink-ajustes', function () { if (!box.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') render(); if (sel) load(sel); });
  render(); A.status();
})();
