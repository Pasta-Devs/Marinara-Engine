# Enviar mensajes y streaming

Escribe un mensaje, envíalo y mira cómo aparece la respuesta. Adjunta archivos, detén una respuesta, reinténtala o lee un error cuando aparezca.

## Enviar un mensaje

Antes de empezar: tu chat necesita un modelo. Consulta [Conectarte a un proveedor de IA](../connections/connecting-to-a-provider.md).

1. Escribe en la barra de entrada de la parte inferior del chat.
2. Haz clic en **Send** (Enviar), o pulsa <kbd>Enter</kbd> si **Send on Enter** (Enviar con Enter) está activado para ese modo de chat.

Tu mensaje aparece y luego la respuesta llega con streaming. Solo puede generarse una respuesta por chat a la vez. Mientras una respuesta está en streaming, **Send** se convierte en un botón de detener.

Si no funcionó: si el chat no tiene ningún modelo configurado, la respuesta falla de inmediato con un mensaje que dice que no hay ninguna conexión configurada. Elige una en [Chat Settings](chat-settings.md).

### Send on Enter

Está en **Settings → General → Input & Editing** (Configuración → General → Entrada y edición). Hay un interruptor por cada modo de chat. Se guarda en el dispositivo donde lo configuras, así que el ajuste puede ser distinto en el teléfono y en la computadora.

| Modo de chat | Predeterminado | Cuando está desactivado |
| --- | --- | --- |
| Roleplay | Desactivado | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> en Mac) envía. |
| Conversations | Activado | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> en Mac) envía. |
| Game | Activado | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> en Mac) envía. |

Roleplay está desactivado de forma predeterminada porque los mensajes de roleplay suelen ser largos y necesitan saltos de línea. Professor Mari tiene su propio interruptor, **Enter sends to Professor Mari** (Enter envía a Professor Mari), en **Settings → General → Search and Professor Mari settings** (Configuración → General → Ajustes de Search y Professor Mari).

## Adjuntar imágenes y archivos

1. Toca el botón con el signo más en la barra de entrada. En una computadora, el menú se abre sobre el botón. En un teléfono, se abre como panel inferior.
2. Elige **Attach files or photos** (Adjuntar archivos o fotos) y selecciona un archivo. Aparece como una pequeña ficha sobre la entrada.
3. Envía como siempre.

También puedes pegar una imagen o un archivo en el cuadro de mensaje, o arrastrarlo allí, sin abrir el menú.

Marinara acepta imágenes, archivos PDF y archivos de texto plano (`.txt`, `.md`, `.markdown`, `.json`, `.jsonl`, `.csv`, `.log`, `.xml`, `.yaml`, `.yml`). Cada archivo debe pesar 20 MB o menos. Marinara rechaza un archivo más grande o un tipo no admitido y muestra un mensaje.

Para generar una imagen y enviarla, consulta [Generar una imagen](#generate-a-picture).

Un modelo solo puede ver una imagen si admite visión. Para un modelo de solo texto, activa **Image captioning** (Descripción de imágenes) en **Chat Settings → Advanced Parameters** (Ajustes del chat → Parámetros avanzados). Está desactivado de forma predeterminada. Entonces Marinara describe cada imagen en texto, con un modelo que tú eliges, y envía esa descripción en lugar de la imagen.

<a id="generate-a-picture"></a>

## Generar una imagen

**Generate a picture** (Generar una imagen), en la sección **Attach** del menú más, genera una imagen con tu conexión de imágenes y la adjunta al próximo mensaje. También puedes abrirlo con `/photo`. Lo que escribas después del comando se usa como descripción.

1. En **What it shows** (Qué muestra), describe la imagen. Marinara envía tu descripción al modelo de imágenes tal como la escribiste, con el perfil de estilo y el estilo artístico del chat.
2. Opcional: en **Who's in the picture** (Quién aparece en la imagen), marca los personajes que quieres en la imagen y **Me** (Yo) para incluir a tu persona. Sus aspectos se añaden a la descripción.
3. Opcional: activa **Write the prompt for me** (Escribe el prompt por mí). El Prompt Model del chat redacta el prompt de imagen a partir de tu descripción y del aspecto de quienes elegiste, en lugar de enviar tus palabras tal como están. Solo lee esos datos, sin leer el chat. Marinara recuerda el interruptor para todos los chats. Si el chat no tiene Prompt Model o el modelo falla, el formulario indica el motivo y no se genera la imagen.
4. Elige una **Shape** (Forma): **Square**, **Wide** o **Tall**. Las tres formas toman sus tamaños de **Portraits**, **Backgrounds** e **Illustrations** de **Settings → Images & Video → Canvases**, ajustados para mantener la forma.
5. Elige **Generate** (Generar). Crear una imagen puede tardar un minuto. Si **Review image and video prompts** (Mostrar los prompts de medios antes de enviar) está activado en **Settings → Images & Video → Overall Generations** (Configuración → Imágenes y video → Generaciones generales), primero ves el prompt y puedes editarlo.
6. En **How it's sent** (Cómo se envía), elige cómo interpreta la imagen el modelo. Con **Sent in the chat** (Enviada en el chat), lee que tú la enviaste. Con **Reference for the narrator** (Referencia para el narrador), la lee como una referencia tuya que queda fuera de la historia. Cada vez que abres el formulario, Conversation empieza con **Sent in the chat** y Roleplay con **Reference for the narrator**. El modelo lee tu descripción para saber qué muestra la imagen.
7. Elige **Attach** (Adjuntar). La imagen aparece como una ficha sobre la entrada, igual que un archivo adjunto, y se envía con tu próximo mensaje.

Antes de adjuntar, **Edit** abre la imagen en el visor completo. Allí puedes regenerarla con un prompt distinto o, si tu conexión lo permite, editarla pintando sobre una zona. **Attach** usa la imagen que se muestra al cerrar el visor. **Change description** (Cambiar descripción) vuelve al primer paso.

Al cerrar el formulario, cambiar de chat o recargar la página, se borran todas las imágenes que no adjuntaste. Así los intentos descartados no llenan la galería del chat. La imagen adjunta se conserva en la galería.

Con un modelo de imágenes de NovelAI, el prompt de imagen incluye una descripción de personaje para cada persona seleccionada que tenga etiquetas de imagen. Si **Write the prompt for me** está activado, el Prompt Model redacta esas descripciones también. La revisión del prompt muestra estas descripciones, y Marinara las envía con el prompt que confirmas.

El ajuste del chat decide si los avatares se envían al modelo de imágenes como referencia. En Conversation se usa el ajuste de selfies, en Roleplay el de Illustrator y en el modo Game el de la propia partida. Una [hoja del personaje](../characters/sprites.md#character-sheet) con **Use as reference for illustrations** (Usar como referencia para las ilustraciones) activado se envía aunque ese ajuste esté desactivado. Si los avatares o las hojas se enviaron como referencia, se indica debajo de la imagen.

La imagen adjunta conserva su vínculo con la galería. Haz clic en ella en el mensaje enviado para abrirla en el visor, donde se muestra el prompt y puedes elegir **Regenerate**. Una versión nueva reemplaza la imagen en el mensaje. Si la borras de la galería, también se quita del mensaje.

Conversation usa la conexión de imágenes del chat, igual que para las selfies. Roleplay usa la conexión de imágenes del agente Illustrator. Si no hay una, Marinara usa la conexión de imágenes predeterminada.

<a id="the-plus-menu"></a>

## El menú más

Además de **Attach files or photos** y **Generate a picture**, el menú más incluye filas con los [comandos slash](slash-commands.md) más usados para que no tengas que recordarlos.

| Sección | Conversation | Roleplay |
| --- | --- | --- |
| **Attach** | **Attach files or photos**, **Generate a picture** | **Attach files or photos**, **Generate a picture** |
| **Fun** | **Selfie**, **Video message**, **Games**, **Roll dice** | **Illustrate**, **Video clip**, **Roll dice**, **Random event**, **HTML panel** |
| **Reference** | **Link with @** | Ninguna |
| **Chat** | **Status**, **Remind me**, **New scene**, **Messages**, **Peek prompt**, **Help** | **Guide the reply**, **Impersonate**, **Speak as**, **Text a character**, **New scene**, **Messages**, **Peek prompt**, **Help** |

- **Games**, **Random event**, **Peek prompt** y **Help** se ejecutan directamente, como si hubieras escrito `/games`, `/random`, `/prompt` o `/help`. Lo que ya escribiste se conserva en el cuadro. **Peek prompt** abre la [vista previa del prompt](peek-prompt.md).
- Las demás filas de comandos abren un formulario. En una computadora, aparece en una ventana. En un teléfono, se abre como panel inferior. El formulario te pide los datos y muestra en **Same as typing** (Equivale a escribir) el comando que ejecutará. Su botón principal ejecuta ese comando como si lo hubieras escrito y conserva lo que ya tenías en el cuadro.
  - **Video message** pregunta quién aparece. **Selfie** te deja elegir cualquier cantidad de personajes del chat y **Me**, tu persona. Quien elijas primero envía la selfie y los demás aparecen en ella. También te pregunta qué debe mostrar la imagen.
  - **Guide the reply** pregunta quién responde, con **Anyone** como opción, y hacia dónde quieres llevar la historia.
  - **Status** pide el estado y, si el chat tiene más de un personaje, para quién es.
  - **Roll dice** empieza en `1d20` e incluye botones de d4 a d100. Puedes escribir cualquier tirada, como `2d6+3`.
  - **Remind me** pregunta cuánto esperar, en horas y minutos o con un botón como **15 min**, y qué debe recordarte.
  - **Impersonate** (Roleplay) abre un submenú. Consulta [Submenús](#submenus-and-more). **Write it as a draft** (Escribir como borrador) pone la respuesta en el cuadro de mensaje para que puedas editarla primero. **Post** (Publicar) escribe la respuesta y la envía de inmediato. Ambas opciones aceptan una indicación opcional. **Impersonate prompt** muestra la instrucción que usa Impersonate en este chat. Puedes cambiarla o restaurarla con **Reset to default**. Consulta [Generación guiada e Impersonate](guided-and-impersonate.md).
  - **Speak as** (Hablar como, Roleplay) pregunta quién habla y qué dice. Los archivos adjuntos en el cuadro de mensaje se publican con el mensaje de ese personaje, como con `/as`. Deja el mensaje vacío y sin nada adjunto para que ese personaje escriba su propia respuesta.
  - **Text a character** (Escribir a un personaje, Roleplay) pregunta a quién escribes, qué dice el mensaje y, con una Conversation enlazada, si va al chat enlazado o a un chat privado. Consulta [Escribir a un personaje desde la historia](connected-chats.md#text-a-character-from-the-story).
  - **New scene** (Nueva escena) pregunta qué sucede en la escena. Deja el campo vacío para continuar desde donde va la conversación. Crea una rama de escena de Roleplay desde el chat, igual que `/scene`.
  - **HTML panel** (Panel HTML, Roleplay) pregunta qué debe mostrar el panel y ofrece cuatro puntos de partida: **Map**, **Letter**, **Notice board** y **Character sheet**. El panel se muestra como una imagen estática sin scripts, así que no es interactivo.
  - **Messages** (Mensajes) abre un submenú con **Hide messages**, **Unhide messages** y **Go to message**. Las dos primeras opciones piden un número de mensaje o el primero y el último del intervalo, contando desde el primer mensaje del chat. En Roleplay, ambas pueden aplicarse a un solo personaje. **Go to message** pide un número y se desplaza a ese mensaje.
  - **Illustrate** pide un intervalo opcional de mensajes para ilustrar, como del 4 al 9, las personas que salen en la imagen y lo que quieres mostrar. Puedes elegir cualquier cantidad de personas entre los personajes del chat y **Me**, o dejar que la escena decida sin elegir a nadie. Deja vacío el intervalo para usar los mensajes más recientes.
  - Si falta algo, como el texto de un recordatorio, el formulario lo indica junto al campo y no ejecuta el comando.
  - Al cerrar un formulario se conserva lo que escribiste para ese chat hasta que ejecutes el comando.
  - Mientras se genera una respuesta, no puedes usar el botón del formulario hasta que termine.
  - Si dos personajes tienen el mismo nombre, no puedes elegir a ninguno porque el comando no los distingue. Lo mismo pasa con un nombre que el comando interpretaría como otra persona, como un personaje llamado Me en **Selfie**. **Illustrate** escribe los nombres en una lista y también rechaza los nombres con una coma o comillas, **Me** cuando un personaje tiene el nombre de tu persona y los nombres de más de 100 caracteres. **Selfie** permite que un personaje con una coma o comillas en su nombre envíe la selfie, pero no puede añadirlo a la lista de acompañantes. El formulario te lo indica y te pide elegirlo primero.
- **Link with @** escribe `@` y abre la lista de personajes del chat, igual que al escribir `@`.

<a id="submenus-and-more"></a>

### Submenús y More

Una fila con flecha, como **Impersonate** o **Messages**, muestra sus opciones dentro del menú. El menú sigue abierto, y una fila arriba para volver atrás indica el submenú actual. Pulsa <kbd>Right arrow</kbd> para abrir un submenú y <kbd>Left arrow</kbd> o <kbd>Escape</kbd> para volver. <kbd>Escape</kbd> cierra el menú desde el nivel principal.

La última fila, **More** (Más), abre una lista con todas las filas de comandos, cada una con una chincheta. Todas las filas empiezan fijadas, lo que significa que aparecen en el nivel principal del menú. Pulsa la chincheta de una fila (**Move … to More**) para quitarla del nivel principal. Sigue en **More**, y **Keep … in the menu** vuelve a fijarla. Para ordenar las filas fijadas, arrastra una por su asa. Con el teclado, pon el foco en el asa y pulsa <kbd>Alt</kbd> + <kbd>Up</kbd> o <kbd>Down</kbd>.

Roleplay y Conversation guardan sus propias filas fijadas. Se guardan con tus ajustes, por lo que todos tus dispositivos muestran el mismo menú.

Una fila solo se muestra si el chat puede usar su comando. **Generate a picture**, **Selfie**, **Video message**, **Illustrate** y **Video clip** necesitan el agente Illustrator.

Usa las flechas para moverte por el menú y <kbd>Enter</kbd> para elegir. <kbd>Escape</kbd> lo cierra. En un teléfono, arrastra el panel hacia abajo o toca fuera de él para cerrarlo.

## Mostrar una imagen de la galería dentro de un mensaje

Los adjuntos sirven para que el modelo los vea. Un enlace de galería te muestra una imagen a ti dentro del texto del mensaje. Los mensajes admiten la sintaxis de imágenes de Markdown, y Marinara resuelve los enlaces `card://` a archivos de la galería:

```text
![a caption](card://characters/<character-id>/gallery/<filename>.png)
```

En Conversation y Roleplay, la **Gallery** (Galería) del chat puede insertar un enlace por ti: escribe en su cuadro de búsqueda y haz clic en una imagen de los resultados. También puedes pegar uno en mensajes, saludos y diálogos de ejemplo.

Para la propia galería de un personaje, usa la forma portátil `card://self/gallery/<filename>`. Sigue funcionando después de exportar e importar el personaje. El botón **Copy image reference** (Copiar referencia de imagen) de la galería la genera. Consulta [Galerías de personajes](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings).

## Streaming de la respuesta

El streaming muestra la respuesta palabra por palabra en lugar de toda de una vez. Estos ajustes están en **Settings → General → Responses** (Configuración → General → Respuestas).

| Ajuste | Predeterminado | Qué hace |
| --- | --- | --- |
| **Enable streaming** | Activado | Muestra la respuesta a medida que se escribe. Cuando está desactivado, la respuesta completa aparece cuando el modelo termina. |
| **Streaming speed** | 50 | Control deslizante de 1 a 100. Un valor más bajo da un efecto de máquina de escribir más lento. No cambia lo rápido que escribe el modelo. |
| **Trim incomplete sentences from the response** | Desactivado | Quita una última frase sin terminar antes de guardar la respuesta. Las respuestas completas y los finales con estilo de comando se quedan como están. |

## Indicadores de escritura y progreso

Antes de que llegue la primera palabra, ves el nombre del personaje con tres puntos animados. En un chat grupal, aparece el nombre de cada personaje que responde. Mientras el servidor prepara el prompt (las instrucciones enviadas a la IA), una línea de progreso pasa por estas etiquetas. Algunos pasos solo se ejecutan cuando el chat usa esa función, así que puede que no las veas todas.

- **Preparing context...**
- **Building prompt...**
- **Scanning lorebooks...**
- **Recalling memories...**
- **Running agents...**
- **Retrieving knowledge...**
- **Generating...**

Si el estado de un personaje es ocupado o ausente, aparece un indicador de espera en lugar de los puntos. La respuesta empieza cuando el personaje está disponible.

Un servicio puede rechazar una solicitud porque enviaste demasiadas en poco tiempo. En ese caso, Marinara espera y vuelve a intentarlo, hasta 6 veces. Mientras espera, una línea junto a los puntos cuenta los segundos que faltan e indica el siguiente intento, por ejemplo **Rate limited. Retrying in 12s (3/6)…** (Límite de solicitudes alcanzado. Reintento en 12 s). Si tu cuenta tiene un límite de **Requests per minute** (Solicitudes por minuto), la línea también puede decir **Pacing requests. Continuing in 4s…** (Espaciando las solicitudes. Continúa en 4 s). Puedes detener la respuesta durante la espera.

## Ver el pensamiento del modelo

Algunos modelos devuelven un rastro de razonamiento oculto, llamado "pensamiento". Cuando una respuesta tiene uno, aparece en el mensaje un icono de cerebro (**View model thoughts**, Ver los pensamientos del modelo). Haz clic en él para leer el razonamiento.

Para que esto funcione, el modelo debe devolver su razonamiento. Algunos modelos lo envuelven en etiquetas de texto plano. Para esos, configura **Thinking Tags** (Etiquetas de pensamiento) en los ajustes de generación para que Marinara pueda separar el razonamiento de la respuesta. Consulta [Parámetros de generación](../prompts/generation-parameters.md).

## Detener una respuesta

Haz clic en el botón de detener, que es el botón **Send** mientras una respuesta está en streaming. El texto que ya apareció suele conservarse. Detener a propósito nunca muestra un error.

<a id="retry-without-retyping"></a>

## Reintentar sin volver a escribir

Si el último mensaje es tuyo y la IA nunca respondió, deja vacío el cuadro de entrada y haz clic en **Send** (o pulsa <kbd>Enter</kbd>). Marinara empieza una respuesta nueva y no añade ningún mensaje duplicado. En Conversation, el botón muestra una flecha circular en este estado. Si el cuadro tiene un borrador, **Send** envía el borrador en su lugar.

En Roleplay, un **Send** vacío también empieza una respuesta completamente nueva después de que la IA ya respondió. No se suma a la respuesta anterior. Para extender la respuesta anterior, usa `/continue`. Consulta [Acciones de mensaje](messages.md).

## Cuando aparece un error de generación

Una respuesta fallida muestra un toast (un mensaje emergente breve) en la parte superior de la pantalla durante unos 15 segundos. Puedes copiar su texto. Marinara reescribe algunos errores como un paso siguiente:

| Causa | Lo que te dice el toast |
| --- | --- |
| El modelo rechaza un parámetro que no admite | Abre **Chat Settings → Advanced Parameters** y desactiva **Send** para ese parámetro. |
| El modelo requiere un parámetro que está desactivado | Vuelve a activar **Send** en el mismo lugar. |
| La respuesta llegó vacía | Envía tu mensaje de nuevo. |
| Ya se está generando una respuesta | Espera, o detenla con el botón de detener. |
| No hay ninguna conexión configurada | Configura una para el chat. |

Si un error sigue ocurriendo, consulta [Solución de problemas](../TROUBLESHOOTING.md).

## Conexiones lentas y pestañas en el teléfono

Una respuesta larga puede tardar un rato. Puedes detenerla en cualquier momento. En un teléfono, el navegador puede pausar una pestaña de chat cuando cambias a otra. Si una respuesta estaba en streaming, Marinara muestra **Finishing in background...** (Terminando en segundo plano) y luego comprueba si la respuesta terminó en el servidor. Si no ha aparecido, actualiza el chat en un momento. Si la respuesta falló mientras no estabas, el error te dice por qué.

## Guías relacionadas

- [Acciones de mensajes: editar, borrar, swipe y regenerar](messages.md): lo que puedes hacer con un mensaje una vez enviado.
- [Referencia de comandos de barra](slash-commands.md): todos los comandos que ejecuta el menú de más, y otros.
- [Galerías de personajes y personas](../characters/galleries.md): imágenes que puedes mostrar dentro de los mensajes.
- [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md): soluciones para errores que siguen apareciendo.
