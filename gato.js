/* INKBOT · EL GATO SAMURÁI EN 3D. Es el dibujo de Víctor (logo.png) separado en capas y puesto sobre volumen, como Zelda: nada está redibujado.
   Motor WebGL2 propio, sin librerías: guia-gato3d.webp (las capas) + CAPAS (dónde va cada una). Se generan con src/gato/capas.py.
   Uso: <ink-gato modo="|piensa|listo" di="palabras de la frase" nueva></ink-gato>. Hay un solo gato: todos los que estén a la vista muestran la misma pose,
   así no se corta el movimiento cuando la pantalla se redibuja. Cada parte se mueve con su resorte: el casco, la cresta y las orejas llegan después que la cabeza.
   Gestos: entra (sube y le cae el casco) · dice (voltea a la frase, te llama y habla) · piensa (se da golpecitos en el casco) · listo (brinca y se le vuela el casco)
   · toque (se sacude) · y solo, de vez en cuando, se le resbala el casco o mira alrededor. Sin 3D o con «reducir movimiento» queda el dibujo quieto. */
(function () {
  'use strict';
  if (window.InkGato || !window.customElements) return;
  var yo = document.currentScript && document.currentScript.src, BASE = yo ? yo.replace(/[^/]*$/, '') : '', VER = '1';
  var CAPAS = /*CAPAS*/{"fondo":[0,0,1000,1000,0,0,400,400],"brazo":[34,408,384,952,402,0,210,326],"cara":[218,408,788,927,614,0,342,311],"cuerpo":[94,563,887,1026,0,402,476,278],"cresta":[217,76,784,529,478,402,340,272],"copa":[292,212,721,633,0,682,257,253],"ala":[593,472,878,830,259,682,171,215],"cuernos":[82,260,921,580,432,682,503,192],"orejaI":[216,279,482,501,0,937,160,133],"orejaD":[518,279,785,501,162,937,160,133]}/*FIN*/;
  var quieto = window.matchMedia ? matchMedia('(prefers-reduced-motion:reduce)') : { matches: false }, fino = window.matchMedia && matchMedia('(pointer:fine)').matches;
  var AW = 1024, AH = 1152, TAU = Math.PI * 2, clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; }, lerp = function (a, b, k) { return a + (b - a) * k; }, rnd = function (a, b) { return a + Math.random() * (b - a); };
  /* volumen de cada capa: profundidad, y el domo (centro, radios y altura) en coordenadas del dibujo (1000×1000) */
  var VOL = {
    fondo: { z: -.42 }, cuerpo: { z: -.10, d: [500, 960, 420, 420, .26] }, ala: { z: -.12, d: [640, 640, 260, 260, .12] }, cara: { z: .02, d: [500, 720, 285, 250, .36], n: [500, 775, 120, 85, .12] },
    orejaI: { z: .0, d: [360, 440, 170, 170, .08] }, orejaD: { z: .0, d: [640, 440, 170, 170, .08] }, cuernos: { z: .06, d: [500, 520, 420, 330, .20] }, copa: { z: .14, d: [500, 520, 240, 300, .36] }, cresta: { z: .40, d: [500, 470, 330, 420, .10], e: -.10 }, brazo: { z: .28, d: [250, 520, 130, 130, .14] }
  };
  var ORDEN = ['cuerpo', 'ala', 'cara', 'orejaI', 'orejaD', 'cuernos', 'copa', 'cresta', 'brazo'], SINCASCO = ['cuerpo', 'ala', 'orejaI', 'orejaD', 'cara', 'cuernos', 'copa', 'cresta', 'brazo'], G = 22; // sin casco, las orejas nacen detrás de la frente

  var VS = '#version 300 es\n' +
    'in vec3 p; in vec2 uv; in vec3 n; in float w; uniform mat4 M; uniform vec4 brazo; uniform float jaw, chico, aire, t; out vec2 u, q; out vec3 N, N0;\n' +
    'void main(){ vec3 a = p; vec3 m = n;\n' +
    ' if (brazo.w > .5) { float s = smoothstep(-.66, -.12, a.y), g = brazo.x*s; vec2 c = vec2(-.52,-.70); float k = cos(g), h = sin(g); vec2 d = a.xy - c; a.xy = c + vec2(k*d.x - h*d.y, h*d.x + k*d.y);\n' +  // el brazo gira desde el codo
    '   float f = brazo.y*smoothstep(-.24, -.06, p.y); vec2 mu = vec2(-.50,-.19); vec2 r = mu - c; mu = c + vec2(k*r.x - h*r.y, h*r.x + k*r.y); vec2 e = a.xy - mu; float v = -h*e.x + k*e.y, x = k*e.x + h*e.y; float v2 = v*cos(f); a.z += v*sin(f)*1.2; a.xy = mu + vec2(k*x - h*v2, h*x + k*v2);\n' +  // y la mano se dobla en la muñeca
    '   a.x += sin(t*3.1 + p.y*7.)*.012*aire*(1. - s); }\n' +
    ' a.y -= w*jaw; q = p.xy; u = uv; vec4 g4 = M*vec4(a, 1.); N0 = n; N = mat3(M)*m; float s = 3.6/(3.6 - g4.z); gl_Position = vec4(g4.xy*s*chico, 0., 1.); }';
  var FS = '#version 300 es\n' +
    'precision highp float; in vec2 u, q; in vec3 N, N0; out vec4 o; uniform sampler2D T; uniform int modo; uniform vec4 col, ojo, caja, lim; uniform vec2 px; uniform float t, boca, oro, brillo, rayos, joya, lod, a0;\n' +
    'const vec3 L = vec3(-.42,.62,.66), H = vec3(-.23,.34,.912);\n' +
    'vec4 ve(vec2 w){ return texture(T, w, lod); }\n' +
    'float circ(){ return length(gl_FragCoord.xy*px*2. - 1.); }\n' +
    'void main(){ float r = circ(), aa = fwidth(r);\n' +
    ' if (modo == 3) { float f = smoothstep(1., 1. - aa*1.2, r), n = smoothstep(.972 + aa*.5, .972 - aa*.5, r), d = smoothstep(.934 - aa, .934 + aa, r); vec3 c = mix(vec3(.965,.0,.165), vec3(.012), n); float an = atan(gl_FragCoord.y*px.y - .5, gl_FragCoord.x*px.x - .5); c += vec3(1.,.75,.4)*pow(max(0., cos(an - brillo)), 26.)*.55*(1. - n); o = vec4(c, 1.)*f*d; return; }\n' +  // el aro del logo
    ' float dentro = smoothstep(.95, .95 - aa*1.5, r); if (dentro <= 0.) discard;\n' +
    ' if (modo == 4) { vec2 c = q; float R = length(c); float a = pow(max(0., 1. - R), 1.6); if (col.w < 0.) { float s = sqrt(abs(c.x)) + sqrt(abs(c.y)); a = smoothstep(1., .55, s); } o = vec4(col.rgb*a, a*.35)*a0*dentro; return; }\n' +
    ' if (modo == 5) { vec2 c = q; c.y += c.x*c.x*.35; float a = smoothstep(1., .72, length(c*vec2(1., 1.75))); a *= smoothstep(.0, .10, abs(c.x - .82) + abs(c.y)*1.4); vec3 g = mix(vec3(1.,.80,.84), vec3(.96,.45,.58), smoothstep(.9, -.9, c.x)); o = vec4(g*a, a)*a0*dentro; return; }\n' +  // pétalo
    ' vec2 w = u; vec2 tam = caja.xy;\n' +
    ' if (modo == 1) {\n' +  // la cara: la boca se abre y los ojos se aprietan estirando el mismo dibujo
    '   vec2 b = (q - vec2(0., -.622))/vec2(.17,.15); float f = smoothstep(1., .15, length(b)); w.y += (q.y + .622)*(1. - 1./(1. + boca*1.7*f))*tam.y;\n' +
    '   for (int i = 0; i < 2; i++) { vec2 c = vec2(i == 0 ? -.19 : .19, -.325); vec2 e = (q - c)/vec2(.27,.17); float g = smoothstep(1., .2, length(e)); w.y += ((q.y - c.y)*(1. - 1./ojo.y)*tam.y + ojo.x*tam.y)*g; w.x -= ojo.z*tam.x*g; } }\n' +
    ' vec4 c = ve(w);\n' +
    ' if (modo == 2) { float a = smoothstep(.02, .30, textureLod(T, u, 3.6).a); vec2 e = min(q - lim.xy, lim.zw - q); a *= smoothstep(0., .035, min(e.x, e.y)); o = vec4(col.rgb*a, a)*col.a*dentro; return; }\n' +  // silueta: el halo rojo del logo y las sombras
    ' if (modo == 6) { vec2 e = gl_FragCoord.xy*px*2. - 1.; float an = atan(e.x, e.y + .12) + t*.32, s = smoothstep(-.12, .12, sin(an*8.)), k = smoothstep(.05,.9, length(e)); vec3 g = c.rgb + mix(vec3(.35,.02,.03), vec3(1.,.62,.18), .55)*s*k*rayos*.62*(1. - smoothstep(.25,.05,max(c.r,max(c.g,c.b)))); o = vec4(min(g, 1.), 1.)*dentro; return; }\n' +  // fondo con rayos de sol naciente
    ' if (c.a < .004) discard; vec3 a = normalize(N), b = normalize(N0); float d = clamp(1. + .62*(dot(a,L) - dot(b,L)), .55, 1.4), sp = pow(max(dot(a,H),0.), 30.) - pow(max(dot(b,H),0.), 30.);\n' +
    ' vec3 g = c.rgb*(d + max(sp, -.12)*oro*.9) + max(sp, -.12)*.10*(1. - oro)*c.a;\n' +
    ' if (oro > 0.) { float m = max(c.r, c.g), k = smoothstep(.45,.9,m)*smoothstep(.25,.6,(m - c.b)/max(m,.01)); float x = q.x*.8 + q.y*.6 - brillo; g += vec3(1.,.9,.62)*exp(-x*x*130.)*(.18 + k*.75)*oro*c.a; }\n' +  // destello que recorre el metal
    ' if (joya > 0.) { float R = length(q - vec2(0., .08)); g += vec3(1.,.12,.16)*smoothstep(.10,.02,R)*joya*c.a*.8; }\n' +
    ' o = vec4(min(g, vec3(c.a)), c.a)*dentro; }';

  /* ── matrices ── */
  function mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
  function mT(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z || 0, 1]); }
  function mS(x, y) { return new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
  function mR(rx, ry, rz) { var a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz); return mul(new Float32Array([e, f, 0, 0, -f, e, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), mul(new Float32Array([1, 0, 0, 0, 0, a, b, 0, 0, -b, a, 0, 0, 0, 0, 1]), new Float32Array([c, 0, -d, 0, 0, 1, 0, 0, d, 0, c, 0, 0, 0, 0, 1]))); }
  function en(x, y, z, m) { return mul(mT(x, y, z), mul(m, mT(-x, -y, -z))); }

  /* ── motor: un solo contexto 3D para toda la app ── */
  var E = null, cargando = null;
  function carga() {
    if (cargando) return cargando;
    return cargando = fetch(BASE + 'guia-gato3d.webp?v=' + VER).then(function (r) { if (!r.ok) throw new Error('capas'); return r.blob(); }).then(function (b) { return createImageBitmap(b, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }); }).then(function (img) {
      var cv = document.createElement('canvas'); cv.width = cv.height = 64; var gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power' }); if (!gl) throw new Error('sin WebGL2');
      var e = { cv: cv, gl: gl, perdido: false };
      function arma() {
        var pr = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(pr, s); });
        ['p', 'uv', 'n', 'w'].forEach(function (a, i) { gl.bindAttribLocation(pr, i, a); }); gl.linkProgram(pr); gl.useProgram(pr);
        e.U = {}; ['M', 'brazo', 'jaw', 'chico', 'aire', 't', 'modo', 'col', 'ojo', 'caja', 'lim', 'px', 'boca', 'oro', 'brillo', 'rayos', 'joya', 'lod', 'a0'].forEach(function (u) { e.U[u] = gl.getUniformLocation(pr, u); });
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); e.malla = {};
        Object.keys(CAPAS).forEach(function (k) { sube(k, CAPAS[k], VOL[k]); }); plano();
      }
      function buf(i, d, s) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 0, 0); }
      function sube(k, c, v) {
        var n = G + 1, P = [], UV = [], N = [], W = [], I = [], x, y, i, dx = (c[2] - c[0]) / G, dy = (c[3] - c[1]) / G;
        function alto(X, Y) { var z = v.z; if (v.e) z += v.e * Math.pow(clamp((470 - Y) / 360, 0, 1), 1.5); [v.d, v.n].forEach(function (d) { if (d) { var a = (X - d[0]) / d[2], b = (Y - d[1]) / d[3]; z += d[4] * Math.sqrt(Math.max(0, 1 - Math.min(1, a * a + b * b) * .96)); } }); return z; }
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
          var X = c[0] + x * dx, Y = c[1] + y * dy, a = (alto(X - 8, Y) - alto(X + 8, Y)) / .032, b = (alto(X, Y + 8) - alto(X, Y - 8)) / .032, l = Math.hypot(a, b, 1);
          P.push((X - 500) / 500, (500 - Y) / 500, alto(X, Y)); UV.push((c[4] + x / G * c[6]) / AW, (c[5] + y / G * c[7]) / AH); N.push(a / l, b / l, 1 / l);
          W.push(k === 'cara' ? clamp((Y - 812) / 60, 0, 1) * clamp(1.15 - Math.abs(X - 500) / 190, 0, 1) : 0);
          if (x < G && y < G) { i = y * n + x; I.push(i, i + n, i + 1, i + 1, i + n, i + n + 1); }
        }
        var va = gl.createVertexArray(); gl.bindVertexArray(va); buf(0, new Float32Array(P), 3); buf(1, new Float32Array(UV), 2); buf(2, new Float32Array(N), 3); buf(3, new Float32Array(W), 1);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); e.malla[k] = { va: va, n: I.length, caja: [c[6] / AW / ((c[2] - c[0]) / 500), c[7] / AH / ((c[3] - c[1]) / 500)], lim: [(c[0] - 500) / 500, (500 - c[3]) / 500, (c[2] - 500) / 500, (500 - c[1]) / 500] };
      }
      function plano() { var va = gl.createVertexArray(); gl.bindVertexArray(va); buf(0, new Float32Array([-1, 1, 0, 1, 1, 0, -1, -1, 0, 1, -1, 0]), 3); buf(1, new Float32Array(8), 2); buf(2, new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3); buf(3, new Float32Array(4), 1); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 2, 1, 1, 2, 3]), gl.STATIC_DRAW); e.malla.plano = { va: va, n: 6, caja: [0, 0] }; }
      arma(); cv.addEventListener('webglcontextlost', function (x) { x.preventDefault(); e.perdido = true; }); cv.addEventListener('webglcontextrestored', function () { try { arma(); e.perdido = false; despierta(); } catch (_) {} });
      return E = e;
    });
  }

  /* ── el personaje: cada canal es un resorte (rigidez, freno) ── */
  var R = { yaw: [70, 13], pit: [80, 13], rol: [75, 11], x: [90, 15], y: [120, 14], sq: [260, 15], bra: [95, 11], man: [150, 13], cas: [150, 11], casR: [110, 8], cre: [140, 7], oI: [200, 10], oD: [200, 10], boca: [420, 32], ceja: [160, 17], ojo: [380, 28], fon: [40, 11], ray: [26, 9], joy: [60, 13], gir: [60, 11] };
  var C = {}, V = {}, k; for (k in R) { C[k] = 0; V[k] = 0; } C.ojo = 1;
  var st = { t: 0, ult: 0, modo: '', gesto: null, g0: 0, nIdle: 5, mx: 0, my: 0, nm: 0, brillo: -2, nb: 2.2, n: 0, hablo: 0, blink: 3, cascV: 0 }, chispas = [], petalos = [];
  function pulso(t, a, b) { return t > a && t < b ? Math.sin((t - a) / (b - a) * Math.PI) : 0; }
  function entre(t, a, b) { return t >= a && t < b; }
  /* cada gesto pide poses por tiempos; los resortes ponen el peso, el rebote y el retraso */
  var GESTOS = {
    entra: { d: 2.9, f: function (t, o) { if (t < .12) { o.y = -1.5; o.cas = 3; } else { o.y = 0; o.cas = t < .6 ? 1.8 : 0; } o.ray = t < 1.9 ? .9 : 0; if (cruza(t, .74)) { V.sq -= 3.2; V.oI += 9; V.oD -= 9; V.cre += 5; brilla(); } o.bra = t > .95 && t < 2.35 ? -.10 + .30 * Math.sin((t - .95) * 11.5) : 0; o.man = t > .95 && t < 2.35 ? .5 - .5 * Math.cos((t - .95) * 11.5) : 0; o.rol = entre(t, 1, 2.3) ? .10 : 0; o.yaw = entre(t, 1, 2.3) ? .22 : 0; o.boca = entre(t, 1, 2.1) ? .55 + .35 * Math.sin(t * 13) : 0; o.ceja = entre(t, .9, 2.3) ? .03 : 0; } },
    dice: { d: 2.3, f: function (t, o) { var h = st.hablo; o.pit = pulso(t, 0, .22) * .22; if (t > .12 && t < h + .5) { o.yaw = .33; o.rol = -.05; } if (t > .2 && t < h + .3) { o.man = .55 - .55 * Math.cos((t - .2) * 12.5); o.bra = -.10 + .13 * Math.sin((t - .2) * 12.5); } o.boca = habla(t, h); o.pit += Math.sin(t * 9) * .035 * (t < h ? 1 : 0); o.ceja = t < h ? .02 + .02 * Math.sin(t * 7) : 0; if (cruza(t, .2)) { V.oD -= 7; } } },
    dice2: { d: 2.4, f: function (t, o) { var h = st.hablo; if (t > .05 && t < h + .55) { o.rol = -.20; o.yaw = .24; o.x = .02; } o.boca = habla(t, h); if (cruza(t, .16)) { V.oI += 10; V.oD -= 5; } if (cruza(t, .5)) V.oI += 8; o.bra = entre(t, .25, h + .4) ? .16 : 0; o.man = entre(t, .25, h + .4) ? .35 + .3 * Math.sin(t * 10) : 0; o.ceja = t < h ? .045 : 0; } },
    dice3: { d: 2.4, f: function (t, o) { var h = st.hablo; if (t < .16) o.sq = -.07; else if (t < .32) { o.y = .13; o.sq = .05; } if (cruza(t, .34)) { V.sq -= 1.8; V.cas += 1.6; } if (t > .15 && t < h + .5) { o.yaw = .30; o.pit = -.05 + .09 * Math.sin(t * 8.5); } o.boca = habla(t, h); o.bra = entre(t, .3, h + .3) ? -.12 + .16 * Math.sin(t * 11) : 0; o.man = entre(t, .3, h + .3) ? .5 : 0; } },
    listo: { d: 3.1, f: function (t, o) { if (t < .24) { o.sq = -.09; o.y = -.04; o.pit = .14; o.ojo = .7; } else if (t < .74) { o.y = .13; o.sq = .05; o.pit = -.10; } if (cruza(t, .26)) { V.y += 1.1; V.cas += 7.2; V.casR += 3.4; V.sq += 1; estalla(); brilla(); } if (t > .26 && t < .84) o.cas = .55; if (cruza(t, .98)) { V.sq -= 2.2; V.casR -= 1.5; V.oI += 10; V.oD -= 10; V.cre += 6; } o.ray = t > .2 && t < 2.5 ? 1 : 0; o.joy = t > .2 && t < 2.4 ? 1 : 0; o.bra = t > .24 && t < 2.5 ? -.14 + .34 * Math.sin((t - .24) * 14) : 0; o.man = t > .24 && t < 2.5 ? .25 + .25 * Math.sin((t - .24) * 14) : 0; o.boca = entre(t, .25, 2.3) ? .75 + .15 * Math.sin(t * 12) : 0; o.ceja = entre(t, .25, 2.3) ? .05 : 0; o.rol = entre(t, 1.05, 2.4) ? .11 * Math.sin((t - 1.05) * 9) : 0; if (t > 1.05 && t < 2.3) o.y = .05 * Math.abs(Math.sin((t - 1.05) * 9)); } },
    toque: { d: 1.5, f: function (t, o) { if (t < .62) { o.yaw = .62 * Math.sin(t * 27); o.rol = .10 * Math.sin(t * 27 + .6); o.ojo = .55; o.sq = -.04; } if (cruza(t, .05)) { V.cas += 2.4; brilla(); } if (cruza(t, .66)) { V.oI += 9; V.oD -= 9; } o.boca = entre(t, .66, 1.2) ? .7 : 0; o.bra = entre(t, .6, 1.3) ? .12 : 0; o.ceja = entre(t, .62, 1.3) ? .05 : 0; } },
    /* solo, sin que nadie lo llame */
    resbala: { d: 3, f: function (t, o) { if (t < 1.25) { o.cas = -.135 * clamp(t / .5, 0, 1); o.casR = .10; o.pit = .06; } if (entre(t, .75, 1.2)) { o.rol = .07 * Math.sin(t * 26); } if (entre(t, 1.2, 1.36)) o.pit = .2; if (cruza(t, 1.36)) { V.pit -= 4.2; V.cas += 3.4; V.casR -= 1.8; brilla(); } if (cruza(t, 1.8)) { V.sq -= 1.6; V.oI += 7; V.oD -= 7; } o.boca = entre(t, 1.9, 2.4) ? .5 : 0; o.ceja = entre(t, 1.4, 2.6) ? .04 : 0; } },
    mira: { d: 3, f: function (t, o) { o.yaw = t < 1.2 ? -.42 : t < 2.4 ? .44 : 0; o.pit = t < 1.2 ? -.05 : .05; o.rol = t < 1.2 ? .05 : t < 2.4 ? -.06 : 0; if (cruza(t, 1.2)) V.oI += 8; if (cruza(t, .1)) V.oD -= 8; } },
    llama: { d: 2, f: function (t, o) { if (t < 1.6) { o.man = .55 - .55 * Math.cos(t * 9.8); o.bra = -.08 + .14 * Math.sin(t * 9.8); o.rol = .06; } } }
  };
  var tAntes = 0; function cruza(t, x) { return tAntes < x && t >= x; }
  function habla(t, h) { return t > .12 && t < h ? .28 + .55 * Math.abs(Math.sin(t * 10.5) * Math.sin(t * 4.3 + 1)) + .2 * Math.abs(Math.sin(t * 17)) : 0; }
  function brilla() { st.brillo = -1.3; }
  function estalla() { for (var i = 0; i < 16; i++) { var a = i / 16 * TAU + rnd(-.2, .2), v = rnd(1.1, 2.1); chispas.push({ x: Math.cos(a) * .5, y: Math.sin(a) * .5, z: i % 3 === 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v + .5, r: rnd(.05, .115), v: 0, d: rnd(.8, 1.5), g: rnd(0, 3) }); } for (i = 0; i < 9; i++) petalo(true); }
  function petalo(alto) { petalos.push({ x: rnd(-1, .7), y: alto ? rnd(.6, 1.5) : 1.05, vx: rnd(.10, .34), vy: -rnd(.32, .62), r: rnd(.055, .10), a: rnd(0, TAU), va: rnd(-2.4, 2.4), f: rnd(0, TAU), z: Math.random() < .55 }); }
  function gesto(n) { if (quieto.matches) return; st.gesto = n; st.g0 = st.t; tAntes = -1; st.nIdle = st.t + rnd(6, 11); despierta(); }

  function avanza(dt) {
    st.t += dt; var t = st.t, o = { ojo: 1 }, i, g = st.gesto && GESTOS[st.gesto], tg = t - st.g0;
    if (g && tg > g.d) { st.gesto = null; g = null; }
    if (!g && !st.modo && t > st.nIdle) { var l = ['resbala', 'mira', 'llama', 'mira']; gesto(l[st.n++ % l.length]); g = GESTOS[st.gesto]; tg = 0; }
    // respira siempre
    var re = Math.sin(t * 1.9); o.y = re * .010; o.sq = re * .011; o.bra = Math.sin(t * 1.9 - .8) * .035; o.rol = Math.sin(t * .8) * .018;
    if (t > st.nm) { st.nm = t + rnd(1.4, 3.6); st.mx = Math.random() < .4 ? 0 : rnd(-.26, .30); st.my = rnd(-.07, .09); }
    o.yaw = st.mx; o.pit = st.my;
    if (dedo.t > ahora() - 1600 && dedo.el) { var r = dedo.el.getBoundingClientRect(); if (r.width) { o.yaw = clamp((dedo.x - r.left - r.width / 2) / 260, -1, 1) * .5; o.pit = clamp((dedo.y - r.top - r.height / 2) / 300, -1, 1) * .24; } }
    if (st.modo === 'piensa' && !(g && tg < 1.6)) { // golpecitos en el casco mientras trabaja
      var c = (t * .52) % 1, to = c < .46 ? Math.max(0, Math.sin(c / .46 * TAU * 2 - 1.1)) : 0, m = c < .46; o.yaw = m ? -.14 : .26 * Math.sin(t * 1.6); o.pit = m ? .05 : -.13; o.rol = m ? .13 : -.05; o.bra = m ? -.30 - to * .16 : .05; o.man = m ? to * .7 : 0; if (to > .97 && !st.toc) { st.toc = 1; V.cas += 1.1; V.casR -= .9; V.cre += 3; V.oI += 4; } if (to < .5) st.toc = 0; o.ray = .5; o.joy = .45 + .45 * Math.sin(t * 5); o.ojo = m ? .8 : 1; if (!m) o.ceja = .03;
      if (Math.random() < dt * 1.1 && petalos.length < 7) petalo();
    } else st.toc = 0;
    if (g) { var q = {}; g.f(tg, q); for (i in q) o[i] = i === 'pit' || i === 'rol' ? q[i] + (o[i] || 0) * .3 : q[i]; if (q.yaw == null) o.yaw *= .3; tAntes = tg; if (st.modo === 'listo' && o.ray == null) o.ray = .35; }
    if (st.modo === 'listo' && !g) o.ray = .3;
    if (t > st.blink) { if (t > st.blink + .13) st.blink = t + (Math.random() < .25 ? .16 : rnd(2, 5)); else o.ojo = Math.min(o.ojo, .45); }
    if (t > st.nb) { st.nb = t + rnd(5, 8); brilla(); } st.brillo = Math.min(2.5, st.brillo + dt * 2.3);
    // lo que cuelga llega después: casco, cresta, orejas y fondo van a la zaga de la cabeza
    o.casR = (o.casR || 0) - V.rol * .035 - V.yaw * .012; o.cre = -V.rol * .05 - V.casR * .06 - V.yaw * .02; o.oI = -V.rol * .06 + V.y * .05; o.oD = -V.rol * .06 - V.y * .05; o.fon = C.yaw; o.gir = C.yaw * .30;
    var pasos = Math.ceil(dt / .008), h = dt / pasos; while (pasos--) for (i in R) { var u = i === 'boca' ? o.boca || 0 : o[i] == null ? 0 : o[i]; V[i] += ((u - C[i]) * R[i][0] - V[i] * R[i][1]) * h; C[i] += V[i] * h; }
    if (C.cas < -.15) { C.cas = -.15; V.cas *= -.3; }
    for (i = chispas.length; i--;) { var s = chispas[i]; s.v += dt; if (s.v > s.d) { chispas.splice(i, 1); continue; } s.vx *= 1 - dt * 1.6; s.vy -= dt * 2.1; s.x += s.vx * dt; s.y += s.vy * dt; s.g += dt * 5; }
    for (i = petalos.length; i--;) { s = petalos[i]; s.f += dt * 3; s.x += (s.vx + Math.sin(s.f) * .22) * dt; s.y += s.vy * dt; s.a += s.va * dt; if (s.y < -1.15) petalos.splice(i, 1); }
  }

  function pinta(px) { // dibuja un cuadro de px × px
    var gl = E.gl, U = E.U, m, t = st.t; if (E.cv.width !== px) { E.cv.width = E.cv.height = px; } gl.viewport(0, 0, px, px); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.px, 1 / px, 1 / px); gl.uniform1f(U.t, t); gl.uniform1f(U.chico, 1); gl.uniform1f(U.aire, 1 + Math.abs(V.bra)); gl.uniform4f(U.brazo, 0, 0, 0, 0); gl.uniform1f(U.jaw, 0); gl.uniform1f(U.oro, 0); gl.uniform1f(U.joya, 0); gl.uniform1f(U.brillo, st.brillo); gl.uniform1f(U.lod, -.6); gl.uniform1f(U.a0, 1);
    function D(n, M, modo) { m = E.malla[n]; if (modo === 2) gl.uniform4fv(U.lim, m.lim); gl.uniform1i(U.modo, modo); gl.uniformMatrix4fv(U.M, false, M); gl.uniform4f(U.caja, m.caja[0], m.caja[1], 0, 0); gl.bindVertexArray(m.va); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }
    // fondo: queda atrás, así que al girar se recorre al revés
    gl.uniform1f(U.rayos, clamp(C.ray, 0, 1.2)); D('fondo', mul(mT(-C.fon * .10, C.pit * .07), mS(1.20, 1.20)), 6);
    function X(s) { var a = 1 - s.v / s.d, r = s.r * (.6 + a); gl.uniform1f(U.a0, Math.min(1, a * 1.8)); gl.uniform4f(U.col, 1, .84, .42, -1); D('plano', mul(mT(s.x, s.y), mul(mR(0, 0, s.g * .3), mS(r, r))), 4); }
    var P = function (p) { gl.uniform1f(U.a0, .95); D('plano', mul(mT(p.x, p.y), mul(mR(0, 0, p.a), mS(p.r, p.r * (.45 + .55 * Math.abs(Math.sin(p.f)))))), 5); }; petalos.forEach(function (p) { if (p.z) P(p); }); chispas.forEach(function (s) { if (!s.z) X(s); }); gl.uniform1f(U.a0, 1);
    var esc = mul(mR(C.pit * .10, C.gir * .35, 0), en(0, -.55, 0, mS(.955, .955))), cu = mul(esc, mul(mT(C.x * .6, Math.min(C.y, 0)), en(0, -1.1, 0, mul(mR(0, C.yaw * .45, C.rol * .22), mS(1.03 - C.sq * .7, 1.03 + C.sq + Math.max(0, C.y) * .7)))));
    var ca = mul(esc, mul(mT(C.x, C.y), mul(en(0, -1.1, 0, mS(1 - C.sq * .8, 1 + C.sq)), en(0, -.74, -.05, mR(C.pit, C.yaw, C.rol))))), alto = Math.max(0, C.cas), sin = clamp(alto * 5, 0, 1), hel = mul(ca, mul(mT(0, C.cas, alto * .10), en(0, -.02, .1, mR(-alto * .28, C.casR * 1.1, C.casR + alto * .16 * Math.sin(t * 11)))));
    var MM = { cuerpo: cu, ala: mul(hel, en(.36, -.05, 0, mR(0, 0, C.casR * .5 + C.cre * .4))), cara: ca, orejaI: mul(ca, mul(mT(sin * .02, -sin * .045), en(-.24, .06, 0, mR(0, 0, C.oI + sin * .16)))), orejaD: mul(ca, mul(mT(-sin * .02, -sin * .045), en(.24, .06, 0, mR(0, 0, C.oD - sin * .16)))), cuernos: mul(hel, en(0, -.02, 0, mR(0, 0, C.cre * .35))), copa: hel, cresta: mul(hel, en(0, .08, .4, mR(-C.cre * .3, 0, C.cre * .8))), brazo: mul(cu, mT(C.x * .2, Math.max(0, C.y) * .2)) };
    function parte(n, modo) { gl.uniform4f(U.brazo, C.bra, C.man, 0, n === 'brazo' ? 1 : 0); gl.uniform1f(U.jaw, n === 'cara' ? Math.max(0, C.boca) * .05 : 0); D(n, MM[n], modo); }
    var calor = clamp(C.ray, 0, 1); gl.uniform4f(U.col, .97, lerp(0, .42, calor * .6), lerp(.17, .10, calor), 1); var orden = sin > .25 ? SINCASCO : ORDEN; orden.forEach(function (n) { parte(n, 2); }); // el contorno rojo del logo sigue a la figura
    orden.forEach(function (n) {
      var b = n === 'brazo', h = n === 'copa'; if (b || h) { gl.uniform4f(U.col, .05, 0, .02, b ? .34 : .30); var g = MM[n]; MM[n] = mul(mT(b ? .03 : 0, b ? -.035 : -.045 - alto * .25), g); parte(n, 2); MM[n] = g; }
      gl.uniform1f(U.oro, n === 'cresta' || n === 'cuernos' ? 1 : h || n === 'ala' ? .45 : 0); gl.uniform1f(U.joya, n === 'cresta' ? Math.max(0, C.joy) : 0); gl.uniform1f(U.boca, Math.max(0, C.boca)); gl.uniform4f(U.ojo, clamp(C.ceja, 0, .032), clamp(C.ojo, .78, 1.15), C.yaw * .02, 0); parte(n, n === 'cara' ? 1 : 0);
    });
    gl.uniform4f(U.brazo, 0, 0, 0, 0); gl.uniform1f(U.jaw, 0); petalos.forEach(function (p) { if (!p.z) P(p); });
    chispas.forEach(function (s) { if (s.z) X(s); });
    gl.uniform1f(U.a0, 1); gl.uniform1f(U.brillo, t * .7 + C.yaw * 2); D('plano', mS(1, 1), 3);
  }

  /* ── reloj: 60 cuadros en un gesto, 30 en reposo, nada si no se ve ── */
  var vivos = [], raf = 0, uq = 0, dedo = { x: 0, y: 0, t: -1e9, el: null };
  function ahora() { return performance.now(); }
  function ven() { return vivos.filter(function (e) { return e.isConnected && e._ve && e.clientWidth; }); }
  function copia(e) {
    var w = e.clientWidth; if (!w) return; var d = Math.min(3, window.devicePixelRatio || 1), n = Math.round(w * d), c = e._cv; if (c.width !== n) c.width = c.height = n;
    var x = c.getContext('2d'), s = E.cv.width; x.clearRect(0, 0, n, n); x.imageSmoothingQuality = 'high'; x.drawImage(E.cv, 0, 0, s, s, 0, 0, n, n); if (!e._ya) { e._ya = true; e.classList.add('on'); }
  }
  function muestra(l) { var n = 0; l.forEach(function (e) { n = Math.max(n, Math.round(e.clientWidth * Math.min(3, window.devicePixelRatio || 1))); }); if (!n || E.perdido) return; pinta(clamp(n * 2, 96, 1024)); l.forEach(copia); } // al doble y reducido: orillas limpias
  function vuelta(now) {
    raf = 0; if (document.hidden || !E || E.perdido) return; var l = ven(); if (!l.length) { st.ult = 0; return; }
    if (quieto.matches) { if (l.some(function (e) { return !e._ya; })) muestra(l); return; }
    raf = requestAnimationFrame(vuelta); var movido = st.gesto || dedo.t > now - 1600; // trabajando va a 30: la fuerza del celular es para el video
    if (!movido && now - uq < 30) return; uq = now;
    var dt = st.ult ? Math.min(.05, (now - st.ult) / 1000) : .016; st.ult = now; dedo.el = l[0]; avanza(dt); muestra(l);
  }
  function despierta() { if (!raf && E) raf = requestAnimationFrame(vuelta); }
  document.addEventListener('visibilitychange', function () { st.ult = 0; if (!document.hidden) despierta(); });
  addEventListener('pointerdown', function (e) { dedo.x = e.clientX; dedo.y = e.clientY; dedo.t = ahora(); }, { passive: true }); if (fino) addEventListener('pointermove', function (e) { dedo.x = e.clientX; dedo.y = e.clientY; dedo.t = ahora(); }, { passive: true });

  function saluda(e) { // llegó una frase nueva a la vista
    if (!e._pend || quieto.matches) return; e._pend = false; var m = e.getAttribute('modo') || '', c = st.cambio; st.cambio = false; if (m === 'piensa' && !c) return; // el avance cambia a cada rato: sigue trabajando st.hablo = clamp(.35 + (+e.getAttribute('di') || 0) * .15, .7, 1.7);
    gesto(e.hasAttribute('entra') ? 'entra' : m === 'listo' && c ? 'listo' : ['dice', 'dice2', 'dice3'][st.f = ((st.f || 0) + 1) % 3]);
    if (e.hasAttribute('entra') && E) { C.y = -1.5; C.cas = 3; V.y = V.cas = 0; }
  }
  function modos() { var l = ven(), m = ''; l.forEach(function (e) { m = m || e.getAttribute('modo') || ''; }); if (m !== 'piensa' && m !== 'listo') m = ''; if (st.modo !== m) { st.modo = m; st.cambio = true; if (st.modo !== 'piensa') st.nIdle = st.t + 6; } }
  var io = window.IntersectionObserver ? new IntersectionObserver(function (l) { l.forEach(function (x) { var e = x.target, a = e._ve; e._ve = x.isIntersecting; if (e._ve && !a) { if (e.hasAttribute('entra') && e._fue) e._pend = true; e._fue = true; modos(); if (E) saluda(e); } }); modos(); despierta(); }) : null;

  var est = document.createElement('style'); est.textContent = 'ink-gato{position:absolute;inset:0;display:block;border-radius:50%;-webkit-tap-highlight-color:transparent}ink-gato canvas,ink-gato img{position:absolute;inset:0;width:100%;height:100%;display:block}ink-gato canvas{opacity:0}ink-gato.on canvas{opacity:1}ink-gato img{animation:gato-e .2s .9s both}ink-gato.on img{display:none}ink-gato.fijo img{animation:none}@keyframes gato-e{from{opacity:0}}'; document.head.appendChild(est);
  var falla = false;
  class InkGato extends HTMLElement {
    connectedCallback() {
      if (!this._cv) { var b = this; this._cv = document.createElement('canvas'); this._img = new Image(); this._img.alt = ''; this._img.src = BASE + 'guia-gato.webp?v=2'; this.append(this._img, this._cv); this.addEventListener('click', function () { if (E) gesto('toque'); }); this._pend = this.hasAttribute('nueva'); if (falla) this.classList.add('fijo'); }
      vivos.push(this); this._ve = !io || this.clientWidth > 0; // si la pantalla se redibujó, sale en el mismo cuadro, sin parpadeo
      if (this._ve) { this._fue = true; modos(); } if (io) io.observe(this);
      if (E && this._ve && !E.perdido) { saluda(this); muestra([this]); despierta(); }
      else if (!E && !falla) carga().then(function () { ven().forEach(saluda); despierta(); }).catch(function (x) { if (!falla) { falla = true; if (window.console) console.warn('Gato 3D:', x && x.message); } vivos.forEach(function (e) { e.classList.add('fijo'); }); });
    }
    disconnectedCallback() { var i = vivos.indexOf(this); if (i >= 0) vivos.splice(i, 1); if (io) io.unobserve(this); this._ve = false; }
  }
  customElements.define('ink-gato', InkGato);
  window.InkGato = { gesto: gesto, st: st, C: C, V: V, carga: carga, avanza: avanza, pinta: function (n) { pinta(n); return E.cv; } };
})();
