# InkBot · reglas para Claude

Lee este archivo antes de tocar nada. Si lo que él pide choca con una regla, dilo en una línea y espera su confirmación; si confirma, actualiza la regla aquí.

App de contenido y herramientas de tatuaje (PWA, HTML y JS puro, sin compilación). No se vende.

## Cómo trabajar (ahorro de límite)
- Responde siempre en español, corto y claro. No repitas estas reglas ni expliques cada paso.
- Lee solo lo que toca el cambio: usa el mapa de abajo y busca con grep antes de abrir archivos. Los archivos grandes se leen por tramos, nunca completos.
- No abras `vendor/`, imágenes, modelos, `node_modules/` ni JSON de datos.
- Haz solo lo que se pidió. No muevas, rediseñes ni «mejores» otra cosa; si ves una falla aparte, avísala en una línea.
- Arregla la causa, prueba lo que cambiaste y di con franqueza lo que no pudiste probar. No digas que algo funciona sin comprobarlo.
- Un cambio que se ve se revisa en celular y en PC.

## Reglas para todos los proyectos
- Nunca se pierden datos del usuario: nada de borrar, renombrar o migrar claves, colecciones o historial sin respaldo y sin que él lo apruebe.
- Este repositorio es PÚBLICO: ni llaves, ni correos, ni datos de personas en el código, en los registros o en los commits.
- La IA por defecto es gratis, sin cuentas ni ventanas; la IA propia del usuario (su API key) solo se usa si él la elige arriba a la derecha; vale para toda la app, nunca se guarda como elección, al salir de la app regresa la gratis, y si falla también.
- No inventar datos, resultados ni cifras. Lo simulado se marca como simulado.
- Rediseñar = identidad visual nueva y completa, sin tocar funciones. Si no pide rediseño, se respeta el aspecto actual.

## Publicación
- Los cambios van directo a `main` (es la app que usa en el celular). Al cambiar archivos, sube `CACHE` en `sw.js`.
- Se usa casi siempre en el celular: diseño móvil primero; en PC también debe verse bien.

## Diseño
- Tatuaje tradicional modernizado, fondo negro puro, minimalista, como app nativa. Nada espacial ni liquid glass de Vortex. Pocas opciones y sin repetir.
- Un color y un patrón de irezumi por sección (clase `s-…`, variable `--ac`): Contenido rojo, Diccionario oro, Estudio jade, Reels índigo, Taller naranja, Stencil violeta. No poner colores sueltos: usar las variables de `ui.css`. Letra: Archivo (`fonts/`).
- Toda la app va guiada (lo pidió él, 30 dic 2026): en cada pantalla el gato samurái dice en UNA frase qué toca (`INKUI.di`, anillo = avance) y se ve una sola cosa a la vez. El siguiente paso no aparece hasta que toca; lo terminado se sella, se recoge con su resumen y se toca para editar (nunca se bloquea).
- Piezas del guía en `guia.js`/`guia.css`: `di` (frase), `preg` (una pregunta a la vez), `elige` («¿Qué quieres hacer?»), `mas` (lo que no hace falta ahora, en un renglón que se abre), `grupos` (temas). Los pasos siguen en `INKUI.pasos`. No hacer otro sistema, no repetir en la pantalla lo que ya dice el gato y no juntar varias preguntas en una pantalla.
- «Edita y Publica» (antes «Taller de Éxito»; él pidió otro nombre, 2 ene 2027; por dentro el código sigue diciendo `exito`): un proyecto = un tatuaje. UN solo botón sube fotos y videos juntos y el proyecto se crea solo, con la fecha de nombre (se cambia con el lápiz). Nunca pedir nombre, historia, voz ni duración para editar fotos: eso solo sale dentro de «Hacer un video», que se abre si él lo pide (5 pasos: qué sale, qué se ve en cada uno, historia, voz, duración). Si hay fotos, la única pregunta es a color o tinta negra. Después, «¿Qué hacemos con este tatuaje?»: Tus fotos, Hacer un video, Lo que ya se hizo, Agregar. Mientras sube puede seguir con lo demás. Nada se arma si no lo pidió.
- Fotos editadas en «Edita y Publica» (él lo pidió, 2 ene 2027): dice si el tatuaje es a color o en tinta negra y TODAS las fotos del proyecto salen con la misma edición, en la pantalla «Tus fotos». Antes de guardar las ve en grande (línea para comparar con la original) y elige en cada una, o en todas, si lleva la luz roja de fondo: el cambio es al instante. Un solo botón principal: «Guardar las N fotos»; publicarlas en Instagram es aparte y opcional.
- Una pantalla nueva debe tener: su frase del guía, máximo un botón principal y lo secundario dentro de `mas`. Si la pantalla solo se actualizó, nada se vuelve a animar (`igual`, `nueva`).
- Botones con iconos `#i-…` de `ui.js`, sin emojis en la interfaz (los que él o sus clientes escriben sí se respetan). Las animaciones responden a un toque y se apagan con «reducir movimiento».
- El gato del guía y del menú está en 3D y siempre vivo, al nivel de Zelda (él lo pidió, 30 dic 2026: «muy pro, no básica»): del mismo tamaño y dentro de su círculo, con su dibujo sin cambios. Es un maneki-neko (él lo pidió, 30 dic 2026): la patita se mece siempre hacia adelante y hacia atrás, sin torcer el brazo; el casco nunca se quita ni se mueve suelto, porque no quiere que se vea el pelo. Los gestos son poses por tiempo en `GESTOS` de `gato.js` y los resortes ponen el peso; no volver a animarlo con CSS.
- Logo por defecto: el gato samurái. No cambiar el nombre de la app ni los 6 botones del menú principal (el del Taller se llama «Edita y Publica» porque él lo pidió).

## Contenido
- Datos reales sobre tatuaje, que enganchen. Sin mostrar «Fuente» y sin inventar.
- TODO va ligado al tatuaje y al tema elegido a la vez: historias, leyendas, artistas o costumbres reales donde se cruzan (Navidad → peregrinos que se tatúan en Belén, Santa tatuado…). Nunca un dato del tema con la palabra «tatuaje» pegada. Los hechos reales por fecha viven en `temas.js`; `TEMA.fits` descarta lo que no cumpla. Tema sin hechos en `temas.js`: la IA gratis no puede dar famosos, años ni cifras (los inventa); si un tema se usa mucho, agrega ahí hechos comprobados (`TEMA_SEMILLAS` por fecha o cultura, `TEMA_SIMBOLOS` por símbolo).
- El contenido trata de verdad del tema pedido. Japonés solo si él lo pide; si no, temas variados. No repetir temas.
- Historias: paso 1 Tema (escribirlo o elegirlo de la lista es lo mismo, siempre uno solo) y paso 2 Fondo. Diccionario igual: Tema y Fondo.
- Fondos animados (`fondos.js`, los mismos en las dos): «Sorpréndeme» es lo que viene elegido y saca uno distinto en cada creación (baraja todos sin repetir). Con la historia hecha se cambia ahí mismo, antes de descargar (él lo pidió, 30 dic 2026). Un fondo nuevo va en `#bg-pills`, en `bgAnimFunctions` (pantalla) y en `drawAnimBgFrame` (video): si falta en el video, se descarga Tinta. Tamaños en `drawAnimBgFrame` siempre por `u`.
- Acciones del resultado: Me gusta, Repetida y Descargar (video; es el botón principal). Nunca descarga imágenes: no poner PNG (esto es de Historias y Diccionario; las fotos editadas del Taller sí se guardan en JPG). Botones con iconos SVG, sin emojis.
- Lo ya creado nunca se pierde al irse para atrás (él lo pidió, 31 dic 2026): «Volver a tu historia» / «Volver a tu card» sale en los pasos y en el menú de Contenido, y regresa la misma versión, tema y fondo aunque se haya cerrado la app (`volver.js`, `P.vuelve` en `ui.js`). El «atrás» del celular baja un nivel a la vez con `VOLVER.sync`; una pantalla nueva dentro de estas dos secciones se suma en `nivel()` y `baja()`.
- 2 versiones por tema, ni más ni menos. No se agregan fotos de sus tatuajes en Historias ni en Diccionario.
- En público se usa @v.sobrontt. Nunca apodos familiares.

## Stencil
- Fiel a la imagen: no quitar, mover ni inventar nada. «Línea» = lineart limpio y continuo. «Sombra» = puntillismo por defecto, sin grises.
- Marcar sombras (él lo pidió, 30 dic 2026): las mismas marcas en Línea y en Sombra (`MARCAS` en `stencil.js`, `shade()` en el worker): línea, punteada, puntos, rayado y cruzado. Una marca nueva va en las dos.
- Línea para comparar siempre a la vista al ajustar Foto, Stencil y Tonos (él lo pidió, 30 dic 2026): a la izquierda lo que se está marcando y a la derecha la foto real; se queda donde la deja (`cmpOn`, `cmpPinta`).
- En la sesión sale la foto real por defecto junto al stencil; los tonos son a un toque.
- Flujo: subir → luz y contraste → Línea o Sombra, cada uno con sus propios ajustes. Los stencils se guardan en su cuenta.

## Reels
- Los edita la IA: virales, fluidos, sin saturar de efectos, con un inicio que atrape y sin voz robótica.
- Lo primordial es la historia y el tatuaje terminado: la voz cuenta lo que él escribió (`S.narra` manda, luego `S.about` y lo que puso en cada archivo), nunca da clase de técnica ni habla del stencil si él no lo pide, y no inventa cómo le fue. El resultado es lo último que subió, solo sale al final y con tiempo de sobra.
- Edición limpia por defecto: pantalla completa, tomas largas, cortes directos, sin repetir tomas. Efectos solo si él los pide. La duración que elija sale exacta.
- Lo pesado va en la nube o en segundo plano: que no tenga que esperar con el celular desbloqueado.
- Ponerle música (`musica.js`, `musica.css`): se usa cuando el video YA está terminado y nunca lo vuelve a editar; copia los cuadros tal cual y solo cambia el audio, en el celular. Es opcional. Un solo control: el volumen de la canción, general o desde un momento. Solo música libre (CC0) o hecha para InkBot, sin canciones populares ni voz cantada: `musica/lista.json`, licencias en `musica/LICENCIAS.md`. Si el video ya trae música, usa la versión sin ella (`sinMusica` / `media.voz`) y, si no existe, la separa con RNNoise.
- `reels.js` decide tomas, voz, música, textos y tiempos, y también lo usa Agentes del Éxito (repo `sala-de-agentes`, `server/inkbot-render.js`). En la nube la edición final la hace el Editor Pro con HyperFrames (`server/pro/` de ese repo), que recibe `edlData()` y cuyos agentes dirigen la edición (`pideConcepto`, `aplicaMontaje`; la receta se guarda en el historial y sus calificaciones les enseñan); «Crear aquí» y el respaldo usan el motor de `reels.js`. No agregar otro editor ni romper esas entradas; si cambias un campo de `edlData()`, cámbialo en los dos lados.

## Mapa
- Aspecto: `ui.css` (variables, piezas, pasos, menú, Contenido, Diccionario) · `ui-modulos.css` (Reels y Taller) · `estudio.css` · `stencil.css` · `ui-patrones.css` · `ui.js` (`INKUI`: iconos, sello, pasos, transición). `guia.js` y `guia.css` (el guía de toda la app) · `gato.js` (el gato samurái en 3D, `<ink-gato>`: es `logo.png` tal cual, separado en capas; las capas `guia-gato3d.webp` y la tabla `CAPAS` se generan con `src/gato/capas.py`). En Estudio cada formulario declara sus preguntas en `pasos` de `form()` y `habla()` dice la frase de cada pantalla; `cola()` ordena lo que falta por hacer y `sigueCita()` qué sigue en una cita. En Contenido lo lleva `CONT`; en Reels `Q` y `habla()`. El panel del Taller es `js/exito.js` de `sala-de-agentes`: con `INKUI` usa este aspecto, sin él conserva el de la Sala.
- `index.html` (≈560 KB: Historias, Diccionario, Estudio, menú; solo grep) · `reels.js` (≈384 KB; guía en `REELS.md`) · `stencil.js` y `stencil-worker.js` · `exito-taller.js` («Edita y Publica») · `ia-selector.js` (botón de IA y llaves en Ajustes) y `mis-llaves.js` (Claude, ChatGPT, Gemini, Grok…); `INKAI` en `index.html` decide cuál se usa · `temas.js` (hechos reales tema×tatuaje) · `volver.js` (última creación y «atrás» del celular en Historias y Diccionario) · `brain.js` (conexión con Neural Brain) · `ESTUDIO.md`
- `musica.js` lo usan Reels, los reels en la nube, el Taller y Nova Agents (que lo carga de este sitio).
- Notificaciones: un solo botón en Ajustes generales (`#aj-avisos` en `index.html`, `EXITO.avisos` en `exito-taller.js`) activa las de toda la app; una sección nueva que avise se suma ahí, sin otro botón. Aquí solo llega lo del tatuaje (Taller, clientes, publicaciones, reels en la nube y Estudio): lo de Nova Agents (pendientes, Cripto Nahual, mercado) llega en su propia app; lo separa `worker/webpush.mjs` de `sala-de-agentes`.
- No leer `voz/`, `vendor/` ni `musica/*.m4a`.
