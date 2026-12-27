# Reels virales (módulo de INKBOT)

> El **Taller de Éxito** (Agentes del Éxito, en la Sala) edita con este mismo motor: cada mejora aquí sale también allá. Ahí la directora de arte **Dara** elige el look de cada reel y entiende los cambios de look que pidas en la caja de cambios.

## Cómo se arma ahora la historia (dic 2026; manda sobre lo de abajo)
- **Qué dice la voz:** `storyBeats` pone las partes (gancho, situación, porqué, qué estaba en juego, cómo fue, justo antes, resultado, desenlace y despedida) y `storyPlan` las escribe con `S.narra` (lo que él pide narrar), `S.about` y la nota de cada archivo. `TECNICA` e `INVENTO` regresan o quitan lo que hable de stencil o invente premios, categorías, horas o sentimientos.
- **Orden:** el material se recorre una sola vez, como lo subió. `finClips` decide el resultado: lo último que subió. `tomasFinales` le da mínimo la cuarta parte del video.
- **Duración:** «Auto» según el material (`storySeconds`); si elige segundos salen exactos: `quitaParte` recorta la voz y `pausas` reparte silencios.
- **Edición limpia:** `limpia` (aquí) y la receta `efectos: limpio` (Editor Pro). Los efectos y composiciones de abajo solo salen si él los pide.

## 🎬 Editor Pro (HyperFrames)
En la nube y en el Taller de Éxito, este motor escribe la historia, elige las tomas, hace la voz y la música y mide los tiempos; **HyperFrames** (open source, gratis) hace la edición final con tus clips. Tarda más que antes, pero no necesitas el celular prendido. Si algo falla, este motor termina el reel solo.
- **Composiciones:** toma completa, **dúo** (dos tomas a la vez), **lupa** (agranda un detalle), **marco** (foto impresa), **pasos** (resumen del proceso), **tríptico**, **ventana**, **comparar** (antes y ahora) y **mosaico**. Las pide la IA en el guion (`montaje`), 2 o 3 por reel como mucho.
- **Quién dirige:** **Ciro** propone la idea visual, **Remi** decide cortes, cámara y ritmo, **Dara** la composición y los textos, e **Iris** revisa el video terminado. Eligen entre 8 looks, 8 familias de transición, 7 cámaras, 6 títulos, 6 textos, 8 composiciones, 4 finales y 5 ritmos, y no repiten lo de los últimos reels. Si la IA gratis no contesta, deciden con las mismas reglas y sus gustos.
- **Cómo aprenden:** en «Tus reels en la nube» toca **Me encantó / Bien / No**; con «No» marca qué falló (transiciones, cámara, título…). También cuentan lo que apruebas, descartas o pides cambiar en el Taller.
- **Textos** con la letra de cada look, subtítulos donde la palabra importante sale más grande, y cierre con tu tatuaje enmarcado, logo y usuario.
- **Transiciones** de tinta, humo, brochazo, mosaico, barrido, empuje y rebobinado con cuadros reales. Color por look, estabilizador y rampas de velocidad.
- Para volver al anterior: paso 3 › Más opciones › Editor en la nube › Clásico (Reels) o Ajustes › Editor profesional (Taller).

Botón **«Reels Virales»** en el menú principal. Código en `reels.js`; la voz gratis está en `vendor/piper/`.

## Paso a paso
1. **Material:** sube los clips del tatuaje y la foto final (se ordenan solos). Opcional: escribe o dicta qué tatuaje es.
2. **Estilo:** «Automático» o uno de los 8 formatos. **Copiar un viral:** guarda el video que te gustó y súbelo; la app copia sus cortes, su ritmo y su audio.
3. **Música y voz:** audio en tendencia (lo pones al publicar), audio del viral, tu canción o música INKBOT. Voz narrando: automático / sí / no.
4. **Crear en la nube (lo normal):** los clips se suben solos aunque cierres la app o bloquees el celular (Chrome); el servidor arma el reel y te avisa. «Crear aquí» lo hace en el celular, con la pantalla encendida. Sale el MP4 1080×1920 con caption, hashtags, día para publicar y qué audio ponerle. «Compartir» lo manda directo a Instagram o TikTok.

## 📖 Modo Historia (lo normal en «Automático» y en el Taller de Éxito)
- La IA ve 9 cuadros de cada video y todas las fotos (`seeClips`), escribe el guion por ESCENAS y elige qué cuadros van con cada frase (`storyPlan`), lo revisa una segunda vez y los cortes siguen a la voz (`storyShots`).
- Usa todos los videos y fotos, en orden. Con 4–5 clips salen 40–60 s: cada clip da varias tomas (abierta y de cerca) y cada foto se ve completa y en detalle.
- No inventa datos del cliente: la historia sale de «¿Cuál es la historia?». Sin IA de textos usa `localStory`.
- Visión: Groq cambia de modelos seguido; `groqVision` pregunta cuáles hay y usa el que ve imágenes (máx. 3 por pedido).

## Look de la edición (nuevo)
En el paso 2, además del formato, eliges el **look** (o lo deja la IA en «Automático», según tu tatuaje y lo que te ha gustado; no repite el de los últimos 2 reels):
- ⚡ **Viral dinámico:** textos que explotan (Anton con caja dorada), subtítulos palabra por palabra, zoom y flash al ritmo, aberración de color en los golpes, barra de progreso arriba; transiciones barrido, zoom, sacudida, empuje, glitch y pixelado.
- 🎬 **Cinematográfico:** barras de cine, color de película (cálido al centro, verde azulado en las orillas), luz de película que entra sola, polvo y rayones, títulos Cinzel que se abren con líneas doradas, subtítulos limpios; transiciones con desenfoque y quemado de luz.
- ⛩️ **Japonés tradicional:** transiciones de **tinta sumi-e** con gotas, pincelada roja detrás de la palabra clave, sello rojo **彫** (hanko), color cálido de papel y música taiko.
- 🖤 **Oscuro / Phonk:** contraste fuerte, viñeta roja, líneas de VHS, textos que tiemblan con separación RGB, flashes al golpe; phonk o drill.
- 🤍 **Minimal elegante:** letra fina, subrayado dorado, disolvencias suaves, el tatuaje de protagonista.
- 🌃 **Neón urbano:** textos que brillan en jade y carmesí, transición de iris, giros y luces.
- Cada look trae su música INKBOT (taiko, lo-fi, phonk, trap o drill) que cuadra con él.
- **Más opciones (paso 3):** subtítulos (karaoke, palabra grande, caja blanca o limpio), intensidad de efectos (suave / normal / intenso) y tu logo (al final, siempre en la esquina o no).
- **Tarjeta final con tu logo:** el gato samurái (o el logo que tengas en INKBOT) entra como sello, con brillo y tu usuario; suena un golpe de sello.
- **Clips horizontales:** ya no se cortan: se ven completos al centro con la misma toma difuminada de fondo.
- **Destellos** sobre el tatuaje terminado, sonidos «pop» cuando entran los textos y campanita al revelar.
- Los textos entran en un golpe de la música, los cortes caen en las pausas de la voz (no a media palabra) y cada corte cae exacto en un cuadro.

## ✍️ Texto y narración (nuevo)
- **Tu voz clonada:** en ⚙ › Voz pon el «Voice ID» de tu voz de ElevenLabs y todos los reels narran con tu voz.
- **Guion humano:** frases de máximo 10 palabras, sin relleno; las largas se parten solas y el cierre siempre pide un comentario concreto.
- **Subtítulos con palabras clave de color:** el diseño, la zona, los colores y las horas se pintan del color del look.

## 🎬 Edición más humana (nuevo)
- **Ritmo con respiros:** después de 2 cortes rápidos viene una toma más larga, y se acelera antes del resultado.
- **Loop perfecto:** el final se funde con el primer cuadro y el reel se repite sin que se note.
- **Reencuadre inteligente:** la cámara virtual sigue suave a la aguja y la mano.
- **Estabilizador:** compensa la vibración del celular en los clips movidos (Auto / Siempre / No).
- **Sonido real de tus clips:** la máquina de tatuar bajita debajo de la música (más fuerte en ASMR).
- **Que no se sature:** nunca más de 2 textos o stickers a la vez (1 si hay voz) y cada esquina con uno solo; los demás se recorren a un hueco libre o se quitan.

## 🔥 Formatos nuevos (nuevo)
- ☀️ **Un día en mi vida**, 🆚 **¿Cuál elegirías?** (sube primero 2 diseños: A, B, pantalla dividida con «VS» y la pregunta), 🖼️ **Carrusel de fotos con música** (cada foto cambia en el golpe) y 🔖 **Serie por partes** (lleva la cuenta: Parte 1, 2, 3… del mismo tatuaje).

## ⚙️ Calidad técnica (nuevo)
- 60 fps automáticos si todos tus clips son de 60 (más fluido), H.264 High a 10 Mbps (16 Mbps a 60 fps) y audio AAC a 192 kbps.

## 👁 La IA ve tus clips (nuevo)
- Al crear, la IA mira cuadros de cada clip (hojas de contacto numeradas, solo imágenes pequeñas) con Gemini o Groq si tienes llave (o la IA gratis): dice qué momento es cada cuadro (diseño, plantilla, línea, sombra, color, limpieza, resultado, **reacción del cliente**…), su calidad y qué tanto detiene el scroll.
- Con eso: los cortes escogen los mejores momentos de verdad (y evitan limpiezas, guantes o cuadros borrosos), el gancho abre con la reacción o el mejor momento, las etapas se nombran solas, y el guion habla de lo que realmente se ve (si no describiste el tatuaje, usa lo que vio).
- Te avisa si algo está mal (clip oscuro, resultado en medio…). Se guarda por juego de clips: «Otra versión» no la vuelve a pedir. Se apaga en ⚙.
- En el Taller de Éxito la usa con la llave de Groq del servidor (Ojo aparece en el historial de la pieza).

## 📈 Audios en tendencia de verdad (nuevo)
- Guardas los audios que están pegando (subes el video de TikTok/IG que lo usa o la canción): quedan en tu biblioteca con su ritmo, su golpe fuerte, cuántos reels hiciste con él y sus vistas promedio; a los 21 días te avisa que puede que ya no esté en tendencia.
- El reel se corta al ritmo exacto de ese audio, arranca en inicio de compás y el resultado cae en el golpe.
- **Sin la canción (recomendado):** exporta sin la música y te dice cómo ponerle el audio oficial en Instagram/TikTok y en qué segundo empezarlo para que cuadre (así cuenta como audio en tendencia y no te lo silencian). O «con la canción» incluida.

## 🎯 Ganchos probados con datos (nuevo)
- En ⚙ › Tus reels pones las estadísticas de Instagram: reproducciones, **tasa de omisión** (cuántos lo saltan al inicio), compartidos y guardados.
- El tipo de gancho de cada reel se elige con esos datos: 60 % el que mejor te retiene, 40 % prueba uno nuevo.
- **🏆 Ganchos que funcionan:** tus mejores ganchos con sus números; «Usar estructura» (o los chips 🏆 en el paso 3) hace que el próximo reel use esa estructura adaptada, sin copiarla.
- **🧪 Prueba A/B:** debajo de cada reel, «Probar otro gancho» crea la versión B (otro tipo de gancho, otra apertura y la voz abre con el gancho nuevo). Publicas A normal y B como «Reel de prueba» de Instagram; al poner los resultados te dice cuál ganó y aprende.
- En el Taller de Éxito, Nico elige el tipo de gancho con la retención real de Instagram (segundos promedio que lo ven).

## 🎯 Primer segundo y voz natural (nuevo)
- **Apertura en frío:** si el reel guarda el resultado para el final y tu primer clip es lento (diseño, plantilla, preparación), el primer segundo muestra el momento más llamativo del proceso (aguja, color, detalle) — sin enseñar el resultado — y luego «rebobina» al inicio.
- **Gancho legible desde el primer cuadro:** el título ya está casi completo en el cuadro 0 (lo que ve quien desliza y la vista previa).
- **Sin datos inventados:** el contador de horas solo sale si dices cuántas horas fueron (ej. «4 horas» en la descripción).
- **Subtítulos karaoke un poco más grandes.**
- **Voz del servidor:** en el Taller de Éxito y en los Reels en la nube la voz la hace el servidor (ElevenLabs con tu voz clonada → voz natural de Gemini con dirección de actor → Edge), y Whisper mide cuándo suena cada palabra para los subtítulos. El guion se escribe como se habla para que no suene a robot.

## Caja de herramientas (tipo CapCut)
La IA elige de 2 a 5 por reel (y varía), las eliges tú en Audio → «Más opciones», o se las pides en «¿Qué le cambio?» («ponle contador», «quita los emojis», «con pétalos de sakura»…). Aprende cuáles te gustan con 🔥👍👎.
- 🎨 Blanco y negro → color · ⏱ Contador de horas · 📍 Ubicación animada · 💬 Respuesta a comentario (estilo TikTok) · ❓ Sticker de pregunta (estilo Instagram)
- 😍 Emojis automáticos en los subtítulos · ⭕ Círculo a mano y flecha sobre el detalle · ↔️ Antes / después deslizable · 🔍 Zoom al detalle · ✨ Rayos de luz
- 🌸 Partículas (sakura, chispas o polvo dorado) · 💨 Líneas de velocidad anime · 💓 Latido antes del resultado · 3️⃣ Cuenta regresiva · 🔖 «Parte 1» · 🏷️ Nombre del diseño como título de película
- Looks nuevos: 💥 **Manga / Anime** (globos de cómic, puntos, líneas de velocidad) y 👑 **Lujo dorado** (polvo dorado, rayos, música épica).
- Música nueva: **Dembow** y **Épico cinematográfico**. Formato nuevo: **Responder comentario**.

## Voz y mezcla (nuevo)
- Cada palabra de los subtítulos se afina con la energía real de la voz: se ilumina justo cuando suena.
- Voz de locutor: quita retumbe y «lodo», agrega presencia y brillo, compresor propio.
- La música baja mientras hablas y sube un poco en las pausas largas; al final el video sale con volumen parejo y fuerte (como -14 LUFS) sin saturar.

## Edición
- **Cortes precisos:** cada clip se revisa cada ~0.35 s (nitidez, luz, movimiento y si la cámara se movió o una mano tapó). Cada toma entra y sale en un cuadro limpio, nunca a media sacudida.
- **Gancho de apertura:** en muchos reels el primer segundo muestra el resultado y luego «rebobina» al inicio del proceso (efecto y sonido de rebobinado). En los de suspenso (revelación, encuesta) casi siempre se guarda el final.
- **Rampas de velocidad (velocity):** si sobra material, la toma corre rápido en lo aburrido y frena a velocidad normal en el mejor momento; acelera antes del resultado y el resultado entra rápido y se asienta en cámara lenta (en clips de 60 fps la cámara lenta es real). Nunca repite cuadros ni tramos.
- **Transiciones sobre video en movimiento:** la mitad de cada transición pasa sobre la toma que se va y la otra mitad sobre la que llega (zoom con desenfoque, barrido con desenfoque de movimiento, giro, destello, glitch RGB). Los saltos dentro de un mismo clip son «punch-in» (alterna encuadre abierto y cerrado).
- **Golpes:** sacudida de cámara al entrar el resultado; subida de tensión (riser) + impacto; los whoosh suenan justo cuando empieza el efecto.
- **Con canción:** cortes al golpe cada ~3 s (según tus gustos) y el resultado entra justo en el «drop».
- **Color fijo por reel** (natural, cálido, contraste o suave); se decide al inicio y no cambia a media grabación.
- **Lectura exacta de los clips:** cada cuadro se decodifica con WebCodecs (mp4box + VideoDecoder), respetando la rotación del celular. Nada se reproduce en tiempo real, así que no hay cuadros repetidos ni trabas. Si el celular no puede leer un formato, busca cada cuadro uno por uno (más lento, igual de exacto).
- **Montaje que deja correr el video:** una toma continua por clip, en tu orden; solo si un clip es muy largo para su tiempo se hace un salto hacia adelante con una disolvencia corta. Nunca se repite un tramo ni se congela la imagen.
- Respeta el orden en que subes los archivos: el primero abre, el último es el resultado (toma larga, sin cortes). 📍 marca clips de tu ciudad para un gancho local.
- Duración automática según el material (de ~10 s hasta 2 min) o eliges 15 s / 30 s / 1 min / 2 min. Cada reel cambia de ritmo, textos, colores y transiciones.
- Copiar un viral: mismos cortes exactos y mismo audio, sin efectos extra.
- Transiciones (zoom, barrido, glitch, destello, disolvencia), pulso al ritmo, movimiento de cámara, grano, luz dorada y brillo en el resultado, textos animados palabra por palabra con caja dorada en la palabra clave, whoosh en las transiciones.
- El video se reproduce a la velocidad que el celular aguante para que no se repitan cuadros (más fluido).
- Si minimizas la app, se pausa y sigue sola al volver; la pantalla se queda encendida; los últimos 8 reels se guardan en ⚙ Tus reels.

## Pedirle cambios y que aprenda
- Debajo de cada reel: «¿Qué le cambio?» (escrito, dictado o con botones rápidos). Lo rehace con tus mismos clips, sin volver a escribir todo.
- Cada cambio mueve poco a poco tus gustos (cortes, velocidad, transiciones, cámara lenta, abrir con el resultado, duración y reglas en tus palabras). Se ven y se borran en ⚙.
- Botones rápidos nuevos: «Más dinámico», «Más cámara lenta», «Empieza con el resultado», «No muestres el final al inicio».
- También entiende el look: «otro estilo», «más cinematográfico», «estilo japonés», «más oscuro», «más/menos efectos», «otra letra», «subtítulos grandes / con caja / más pequeños», «blanco y negro», «más color», «sin barras de cine», «logo siempre / sin logo». Los looks que te gustan (🔥👍 o cuando los pides) salen más seguido.
- Por defecto: pocos cortes y tomas largas cuando no hay canción; cortes al golpe (nunca muy seguidos) cuando sí hay.

## Gratis y sin ventanas
- **Textos:** IA abierta de Pollinations, sin cuentas (1 respuesta por minuto aprox.). Para que sea instantánea, pon una llave gratis de Gemini o Groq en el menú principal.
- **Voz natural gratis (hombre o mujer):** Supertonic 3 corre dentro del celular, sin llaves ni cuentas. El modelo (~140 MB, en `voz/st3/`, partido en piezas de 24 MB) se descarga la primera vez y queda guardado. Opcional: Gemini TTS con llave gratis, o ElevenLabs. Respaldo: Piper.
- **Dictado:** escucha sin cortarse hasta que vuelves a tocar 🎤 y luego limpia muletillas y repeticiones.

## Notas
- Funciona en Chrome. Deja la app abierta mientras crea el video.
- Las miniaturas son imágenes y al crear se abre un solo video a la vez (los celulares tienen pocos decodificadores). Si un clip no abre, se usa un cuadro fijo nítido de ese clip.

## 🧠 Cerebro de tatuaje (Neural Brain)
- `brain.js` conecta InkBot con el cerebro «Tatuaje» de Neural Brain (misma cuenta de Google; si ya entraste en Neural Brain en el celular, se conecta solo).
- Recuerdos que manda: 👍/👎 de historias y diccionario, reels creados/rehechos, 🔥👍👎 de reels, vistas y cambios pedidos → `users/{uid}/brains/tatuaje/inkbot/{id}`.
- El cerebro aprende cada noche (servidor) y aquí una vez al día si hay 3+ recuerdos nuevos, o con «Aprender ahora». Su «Lo que sé de ti» se agrega a la IA de toda la app (historias, diccionario, reels).
