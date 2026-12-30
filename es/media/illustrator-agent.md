# Agente Illustrator

El **Illustrator** (Ilustrador) es un agente descargable que dibuja imágenes de tus escenas mientras chateas. Esta guía muestra cómo activarlo, elegir un estilo de arte y un modelo de imagen, y crear clips. Un agente es un pequeño ayudante de IA que se ejecuta automáticamente para un chat.

## Qué hace el Illustrator

El Illustrator es un agente de posprocesamiento, así que se ejecuta después de que la IA termina cada respuesta. Lee la última respuesta y decide si el momento vale una imagen. Si la vale, escribe un prompt de imagen (el texto que le dice a un modelo de imágenes qué dibujar) y lo envía a tu servicio de imágenes. Cada imagen que crea se guarda en la **Gallery** (Galería) del chat.

No dibuja cada mensaje. Después de crear una imagen, espera de forma predeterminada 5 mensajes aceptados del usuario y del asistente antes de poder crear otra. Cada chat de Roleplay puede cambiar ese número. Hacer un swipe (respuesta alternativa) o regenerar una respuesta no avanza la cuenta. Si decide que un momento no vale una imagen, lo omite.

Funciona en chats de Roleplay y Game mode. Al instalarlo también se añaden las selfies y los [mensajes de video](../conversation/selfies.md#video-messages) de Conversation. La configuración de esta guía es para Roleplay. Game mode tiene su propio interruptor y sus propias opciones (consulta [Game mode](#game-mode-the-game-illustrator-toggle)).

## Antes de empezar

El Illustrator escribe el prompt, pero un modelo de imagen aparte dibuja la imagen. Necesitas uno. Consulta [Proveedores de generación de imágenes y configuración](image-providers.md).

Dale un modelo de imagen de una de estas maneras.

1. Establece la tarea **Images** (Imágenes) en la pestaña **Jobs** (Tareas) del panel **Connections** (Conexiones).
2. O dale al Illustrator su propio modelo de imagen en su pantalla **Open setup** (Abrir la configuración).
3. O elige uno solo para este chat en la lista **Image model** (Modelo de imagen) de la tarjeta de Illustrator, en **Chat settings**.

Si no se encuentra ningún modelo de imagen, la imagen falla y la app te pide que elijas uno.

## Activar el Illustrator

Antes de empezar: instala **Illustrator** desde **Agent organizer** (Organizador de agentes). Consulta [Descripción general de los agentes](../agents/agents-overview.md).

1. Abre el chat de Roleplay que quieres ilustrar.
2. Abre **Chat settings** (Ajustes del chat) y busca **Agents** (Agentes).
3. Activa **Enable agents** (Activar agentes).
4. En el grupo **Misc agents**, busca **Illustrator** y agrégalo con el botón del signo más.

Aparece una tarjeta **Illustrator** con sus propias opciones. Los agentes usan tokens (fragmentos de texto) adicionales y pueden añadir llamadas al modelo por turno. Las estimaciones de tokens solo incluyen las instrucciones de los agentes.

<a id="game-mode-the-game-illustrator-toggle"></a>

### Game mode: el interruptor Game Illustrator

Game mode no tiene el selector **Prompt mode**. Abre los **Chat settings** del juego, busca **Illustrator** en **Agents** (Agentes) y activa **Game Illustrator**. Crea ilustraciones de escena, retratos de personajes y fondos de ubicaciones mientras juegas. Debajo aparecen entonces sus demás opciones, como **Automatic visuals** (Visuales automáticos) y **Prompt model** (Modelo de prompts).

## Elegir un estilo de arte

El selector **Prompt mode** (Modo de prompt), con la etiqueta **Prompt** en la tarjeta, establece el estilo de arte de cada prompt que escribe el Illustrator. Un Illustrator nuevo empieza en **Illustration**.

| Estilo | Lo que dibuja |
| --- | --- |
| **Illustration** | Una sola imagen de escena pulida. El estilo general. |
| **Comic page** | Una página de cómic con viñetas, bocadillos de diálogo, subtítulos y efectos de sonido. |
| **Colored manga** | Una escena de manga a color con bocadillos estilizados y efectos de sonido. |
| **B&W manga** | Una página de manga en blanco y negro con líneas entintadas y sombreado de trama. |
| **Background** | Una toma de ubicación o de establecimiento sin personajes. |
| **Selfie** | Una selfie en personaje o un retrato informal. |

El aspecto final también depende de tu perfil de estilo. Consulta [Perfiles de estilo de imagen](style-profiles.md).

Para dibujar una sola imagen en otro estilo sin cambiar la elección del chat, escribe `/illustrate template=` y el nombre del estilo, como `/illustrate template="Comic Page"`. Consulta [Comandos de barra](../chats/slash-commands.md#illustrate-and-make-artifacts).

## Elegir el modelo de prompts

El **Prompt model** (Modelo de prompts) es el modelo de texto que escribe el prompt de imagen. No dibuja. Elígelo en la lista **Prompt model** de la tarjeta. El valor predeterminado es **Agent default** (Predeterminado del agente): el modelo propio del Illustrator si le diste uno; si no, tu modelo de Agents; si no, el modelo del chat. Las imágenes de escenas de Game mode usan el modelo de escenas, luego el modelo del chat y luego tu modelo de Agents. El campo indica el modelo que usará, y las selfies, los videos y las imágenes creadas desde el cuadro de mensaje usan el mismo. Elige otro modelo de texto si quieres que uno diferente escriba los prompts.

El modelo de imagen que dibuja la imagen es el que estableciste en **Antes de empezar**.

## Mantener la coherencia de los personajes

Dos ajustes de la tarjeta ayudan a que los personajes se vean iguales en todas las imágenes. Ambos empiezan desactivados.

**Attach card appearance** (Adjuntar la apariencia de la tarjeta) añade al prompt de imagen el texto de apariencia guardado de cada personaje visible. En un chat de Roleplay es una lista con cuatro opciones.

- **Off** (Desactivado)
- **Images only** (Solo imágenes), el comportamiento habitual.
- **Videos only** (Solo videos): un clip recibe el texto de apariencia de los personajes que muestra. Esto importa sobre todo en un clip **Prompt only**, que no tiene imagen.
- **Images and videos** (Imágenes y videos): ambas cosas.

Cuando está activado, una tarjeta o persona con **Image tags** (Etiquetas de imagen) en uso envía esas etiquetas en lugar de su prosa de **Appearance**. Úsalas cuando la prosa esté escrita para el narrador pero un modelo de imagen la interprete mal. Conserva la descripción completa en la pestaña **Prose** (Prosa) de **Appearance** y pon una versión más corta, en forma de etiquetas, en su pestaña **Image tags**, con **Use for image prompts** (Usar para los prompts de imagen) marcado. Con las etiquetas desmarcadas o vacías, los prompts de imagen usan la prosa. El narrador siempre ve la prosa. Una alternativa de Appearance activa en el chat usa sus propias etiquetas o prosa.

Las **Negative tags** de una tarjeta o persona llegan al modelo que escribe el prompt de la misma manera. Las copia al negativo propio de ese personaje en NovelAI, o al prompt negativo de la imagen cuando el personaje está solo en ella, salvo que una etiqueta choque directamente con la escena. Con varios personajes y otro modelo de imagen se quedan fuera del prompt negativo, que afectaría a todos. Marinara no añade nada encima, así que nunca se envían dos veces, ni siquiera con **Prompt grammar** (Gramática del prompt) en **Off** (consulta [Perfiles de estilo de imagen](style-profiles.md#prompt-grammar-modes)).

**Send avatar references** (Enviar referencias de avatar) envía los avatares de personajes y personas, o sus sprites, al servicio de imágenes como imágenes de referencia, para que el modelo pueda copiar una cara o un atuendo. No todos los servicios las aceptan. En un chat de Roleplay es una lista como **Attach card appearance**. Si incluye videos, un clip cuyo **First frame** (Primer fotograma) sea **Prompt only** empieza desde el avatar o sprite del personaje, y la opción se muestra como **Prompt only (avatar from Send avatar references)**.

Un personaje o persona con **Use as reference for illustrations** (Usar como referencia para las ilustraciones) activado, debajo de su [hoja del personaje](../characters/sprites.md#character-sheet), envía esa hoja en lugar del avatar. La hoja va a las ilustraciones aunque **Send avatar references** esté desactivado. En ese caso solo se envían hojas, no avatares ni sprites. Una tarjeta así no necesita texto en **Appearance** cuando su hoja se envía a un servicio de imágenes que copia a un personaje de una imagen, como NovelAI V4.5 y V5, GPT Image o Gemini: el modelo que escribe el prompt deja el aspecto a la hoja.

**Reference pictures go to** (Enviar imágenes de referencia a) define quién recibe las imágenes de referencia, incluidas las hojas:

- **Automatic** (Automático, predeterminado): el modelo de imagen si su conexión acepta imágenes de referencia o se las pasa a otra que las acepta; de lo contrario, el modelo que escribe el prompt.
- **Image model** (Modelo de imagen): solo el modelo de imagen. Si la conexión no puede aceptar imágenes de referencia, no se envía ninguna.
- **Prompt writer** (Redactor de prompts): solo el modelo que escribe los prompts del Illustrator, que las examina y describe lo que ve en el prompt de imagen.
- **Both** (Ambos): el modelo de imagen y el modelo que escribe el prompt.

Usa la opción del modelo que escribe el prompt con las conexiones de imágenes que no pueden recibir imágenes de referencia, como Pollinations o los modelos de NovelAI anteriores a V4.5. Debe ser un modelo que lea imágenes. Si las rechaza, su solicitud se envía de nuevo sin las imágenes, y ese modelo no recibe ninguna hasta que se reinicia el servidor. Un modelo cuya conexión está marcada como incapaz de leer imágenes no recibe ninguna. Enviar imágenes al modelo que escribe el prompt cuesta tokens en cada ejecución. Se envían hasta cuatro imágenes: las de las tarjetas nombradas en `[illustrate: characters="…"]` o, si no, las de los personajes activos y la persona del chat, luego las de sus elementos de [vestuario](../characters/wardrobe.md#reference-pictures) puestos y, después, las de las entradas de lorebook activas. En **What to carry over from the pictures** (Qué conservar de las imágenes) es donde indicas qué debe copiar el modelo que escribe el prompt, como solo la apariencia del personaje y no el estilo de arte. Un chat de Roleplay puede establecer su propio **Reference pictures go to** en **Send avatar references**.

También puedes conservar un modelo de imagen que no acepta imágenes de referencia y dejar que un segundo modelo dibuje las imágenes que las llevan. Consulta [Usar otro modelo para imágenes con referencias](image-providers.md#use-another-model-for-pictures-with-references).

En un chat de Roleplay, las imágenes de las **Reference images** (Imágenes de referencia) de una entrada de lorebook (libro de trasfondo) también van al modelo de imagen cuando la entrada está activa en la respuesta. Úsalas para un disfraz, un objeto o una habitación con los que deba coincidir la imagen. No hace falta activar ningún ajuste. Solo las recibe un servicio de imágenes que acepta imágenes de referencia. Arli AI, SD Web UI y Draw Things no reciben ninguna, porque empezarían la imagen a partir de la imagen de la entrada. Con **Send avatar references** activado, siguen **Reference pictures go to** como los avatares: **Prompt writer** las envía al escritor, después de las imágenes del elenco. Van después de la **Location reference image** (Imagen de referencia de ubicación) de [World Maps](../agents/hierarchical-maps.md) y de los avatares, con un máximo de seis imágenes en total. Una entrada con **Position** (Posición) establecida en **Outlet** solo envía sus imágenes cuando se usa su Outlet, y nunca desde el botón **Illustrate** (Ilustrar) de la Gallery.

<a id="control-how-often-it-draws"></a>

## Controlar con qué frecuencia dibuja

La tarjeta del Illustrator tiene un botón **Open setup** que abre la pantalla de configuración completa. Allí estableces el intervalo de ejecución predeterminado y le das su propio modelo de imagen.

Cada chat de Roleplay tiene su propio **Image run interval** (Intervalo de generación de imágenes) en la tarjeta dentro de **Chat settings** ("Messages between automatic images in this chat. 0 means only when you ask."). Un chat que no define ninguno usa el valor de la pantalla de configuración, **5** de forma predeterminada. La tarjeta muestra **Using agent default** (Usando el valor predeterminado del agente) o **Chat override** (Valor propio del chat). Haz clic en **Use agent default** (Usar el valor predeterminado del agente) para volver. Cuando añades el Illustrator a un chat, la ventana para añadirlo muestra el mismo campo y lo guarda solo para ese chat.

Establece **Image run interval** en **0** para el modo solo manual. Detiene las ejecuciones automáticas, incluidos los fondos de escena automáticos, pero mantiene el agente disponible para las acciones de Gallery. Establece un número positivo para reanudarlas.

Para crear una imagen ahora, abre **Chat settings**, despliega **Gallery** y haz clic en **Illustrate**. El Illustrator se ejecuta una vez de inmediato y el botón muestra **Generating...**.

## Crear clips

En un chat de Roleplay, **Chat settings → Agents → Illustrator** tiene un ajuste **Illustrator makes** (Illustrator crea).

- **Pictures** (Imágenes, predeterminado): solo imágenes.
- **Pictures and clips** (Imágenes y clips): Illustrator también puede convertir una imagen nueva en un clip corto cuando el movimiento es lo importante, como una acción, una persecución o algo que se rompe. Esto incluye las imágenes que el narrador pide con `[illustrate]`. Illustrator escribe la descripción del movimiento, siguiendo las **Video prompting instructions** (Instrucciones para prompts de video) del modelo de video. La imagen aparece primero, y Marinara añade el clip al mismo mensaje cuando el clip está listo.
- **Clips only** (Solo clips): cada vez que Illustrator mostraría una imagen, muestra un clip corto. La imagen que dibuja se convierte en el fotograma inicial del clip y va a la Gallery, no a la respuesta. Si el clip falla, se muestra la imagen.

Los clips usan el modelo de video de **Scene videos** (Videos de escena), y cada clip es una solicitud de video. Sin un modelo de video que funcione, Illustrator crea imágenes, incluso con **Clips only**. Los agentes personalizados que crean imágenes siguen el mismo ajuste. Consulta [Generación de video de escena](scene-video.md).

**Video run interval** (Intervalo de generación de videos) aparece cuando Illustrator crea clips. Es cuántos mensajes del usuario y del asistente deben pasar después de un clip antes del siguiente, y es independiente de **Image run interval**.

- Con **Clips only**, cada ejecución es un clip, **Video run interval** establece con qué frecuencia se ejecuta Illustrator e **Image run interval** se oculta.
- Un chat sin valor propio usa el **Video run interval** de la pantalla **Open setup**, o 5.
- **0**: Illustrator no crea clips automáticamente. Esto incluye las solicitudes `[illustrate]`, que reciben una imagen en su lugar.
- Una respuesta recibe como máximo **Max videos per reply** (Videos por respuesta) clips (**Settings → Images & video → Video generation**, Configuración → Imágenes y video → Generación de video).
- Puedes seguir animando una imagen desde la Gallery. Con **Clips only**, el botón **Illustrate** de un mensaje crea un clip.
- Un swipe de una respuesta que recibió un clip cuenta como una respuesta nueva y puede recibir su propio clip. El swipe anterior conserva el suyo.

**First frame**, en la misma sección, establece desde qué empieza cada clip de Roleplay: los clips de Illustrator, `/video` y el botón **Video** de la Gallery. Las opciones son una imagen nueva de Illustrator, el avatar o sprite del personaje nombrado, la imagen con el avatar como alternativa o ninguna imagen. Los mensajes de video de Conversation usan el mismo ajuste.

- **Clips only** con el avatar o sin imagen: no se dibuja ninguna imagen. El clip sale de la escena y el movimiento de Illustrator.
- **Pictures and clips**: la imagen se sigue mostrando. Solo el clip empieza desde el avatar, o sin imagen.
- Sin fotograma inicial elegido: un clip nunca dibuja una imagen solo para sí mismo. **Pictures and clips** anima la imagen que Illustrator acaba de crear. **Clips only**, `/video` y **Video** crean el clip solo a partir de la escena.

Un clip sin imagen propia describe a todos los que nombra, incluida tu persona. El fotograma inicial de avatar parte de quien se nombre primero.

Volver a ejecutar Illustrator desde el botón **Illustrate** de un mensaje también sigue **Illustrator makes** y **First frame**.

<a id="backgrounds-and-weather"></a>

## Fondos y clima

Illustrator también pinta fondos. En la tarjeta de Illustrator en **Chat settings → Agents** (Ajustes del chat → Agentes):

- **Generar fondos de escena** pinta un fondo cuando la historia llega a un lugar nuevo, salvo que ya tengas una imagen para él.
- **Versiones de fondos según el clima** (Versiones de los fondos según el clima) vuelve a pintar el fondo actual con el clima de la historia, con la lluvia o la nieve en movimiento dibujada solo en las ventanas de la habitación.
- **Versiones de fondos por hora del día** repinta el fondo al amanecer, de día, al atardecer o de noche cuando cambia la hora de la historia.
- **Comprobaciones del modelo de decisión** hace que un modelo de decisión compruebe cada respuesta por si cambia el lugar, el clima o la hora del día, para que los fondos no esperen al intervalo de ejecución.

Todas están desactivadas por defecto. Consulta [Versiones de fondos según el clima](../roleplay/backgrounds.md#weather-versions-of-backgrounds).

<a id="check-pictures-with-a-decision-model"></a>

## Comprobar imágenes con un modelo de decisión

Con un [modelo de decisión integrado que lee imágenes](../connections/decision-models.md#features-that-look-at-pictures) (Liquid d1, Valen o Winnow), la tarjeta del Illustrator ofrece tres ajustes más. Todos están desactivados de forma predeterminada y aparecen en gris con un ⓘ si no hay un modelo así.

- **Comprobación de imágenes** examina cada imagen nueva, versión del clima y selfie, y comprueba que muestre lo que se pidió. Una selfie también se compara con el avatar del personaje. **Crear otra si no coincide** dibuja la imagen una vez más si no pasa la comprobación. **Crear siempre dos y conservar la mejor** dibuja dos y conserva la mejor. Cada imagen adicional es otra generación de imágenes.
- **Also check** (Comprobar también, en **Picture check**) agrega tus propias comprobaciones, una por línea, hasta 6, como `Kaelen has short red hair`. Empieza una línea con `not:` para algo que la imagen no deba mostrar, como `not: The picture has writing or a watermark`.
- **Skip a picture the newest one already shows** (Omitir una imagen si la más reciente ya muestra lo mismo) compara la imagen más reciente del chat con lo que se va a dibujar y no dibuja la imagen nueva si repetiría la más reciente. Las imágenes que pides siempre se crean.
- **Reuse a library background that looks like the place** (Reutilizar un fondo de la biblioteca que se parezca al lugar) ayuda a **Generate scene backgrounds** (Generar fondos de escena): cuando ningún fondo de la biblioteca tiene el nombre de un lugar nuevo, el modelo de decisión examina hasta 4 fondos de la biblioteca que comparten una palabra con el lugar y muestra un fondo de la biblioteca que coincida en lugar de pintar uno nuevo. Cuando tu modelo de **Embeddings** lee imágenes, como el Nemotron-3.5-Embed-1B integrado, el modelo de decisión examina primero los 2 fondos que más se parecen al lugar, aunque no compartan ninguna palabra con él (consulta [Modelo de embeddings integrado](../connections/providers-reference.md#built-in-embedding-model)).

En un chat de Conversation, **Picture check** está en la tarjeta del Illustrator para las selfies.

Una comprobación que no puede ejecutarse cuenta como aprobada, así que se conserva la imagen.

## Varios personajes en NovelAI

Cuando el modelo de imagen del Illustrator es un modelo V4, V4.5 o V5 de NovelAI, el modelo que escribe el prompt añade una descripción de personaje por cada personaje visible, incluso cuando solo hay uno visible. Cada descripción incluye la apariencia, la ropa, la expresión y la pose de ese personaje. Solo recibe una posición aproximada en el encuadre cuando la escena tiene una disposición clara; si no, NovelAI coloca a los personajes por su cuenta. Marinara compara las descripciones con la lista de personajes de la escena, quita las que no puede asociar y envía las demás a NovelAI como prompts de personaje nativos junto al prompt principal. Esto evita que el pelo, la ropa y otros rasgos se mezclen entre personajes. Las imágenes de **Illustrate** y del comando `[illustrate]` de un personaje reciben las mismas descripciones.

V5 acepta hasta 22 personajes. V4 y V4.5 aceptan hasta 6. Con más personajes visibles, se conservan los más importantes y el resto pasa a ser fondo sin nombre.

Los rasgos fijos provienen del campo **Appearance**. Si ya contiene etiquetas Danbooru, se copian tal cual. Si es prosa, el modelo que escribe el prompt la convierte en etiquetas. La ropa proviene del atuendo actual del tracker de personajes cuando el tracker se ejecuta, también convertida en etiquetas.

Con **Attach card appearance** activado, el modelo también recibe el texto completo de Appearance de todas las tarjetas y personas del chat, para que no se corte el texto de las tarjetas largas ni de las tarjetas de varios personajes (tarjetas que describen a varios personajes). Las tarjetas de varios personajes que los describen con el formato `[NAME] tags | [NAME] tags` se desglosan por personaje. El modelo copia los rasgos fijos en la descripción correspondiente, trata las etiquetas de ropa de la tarjeta como un valor predeterminado sobre el que tienen prioridad el tracker o la escena, e ignora a los personajes que no están en la escena. Cuando vuelven descripciones, Marinara añade una línea de apariencia al prompt principal solo para un personaje visible al que el modelo dejó sin descripción. Cuando el modelo omite las descripciones por completo, Marinara añade la línea solo para los personajes que enumeró como visibles, y omite a uno cuyas etiquetas ya están en el prompt principal.

No hace falta ningún ajuste. Las descripciones solo aparecen con NovelAI en su propio servidor, así que un proxy u otro servicio no se ven afectados. Con **Review image and video prompts** (Mostrar los prompts de medios antes de enviar) activado, la ventana de revisión lista las descripciones debajo del prompt principal, en solo lectura. Edita el prompt principal como siempre.

## Guardado en galerías e inspección del prompt

En **Settings → Images & video → Overall generations** (Configuración → Imágenes y video → Generaciones generales), **Save generated images to character galleries** (Guardar las imágenes generadas en las galerías de personajes) está activado de forma predeterminada. Desactívalo para dejar de añadir ilustraciones y selfies del chat a las galerías de los personajes y personas representados. Las imágenes siguen apareciendo en la conversación y en la Gallery del chat, y el guardado explícito en galerías sigue funcionando. Las entradas existentes no cambian. Las galerías comparten los archivos de imagen, así que este ajuste controla en qué galerías aparece una imagen. No elimina ningún archivo.

En las nuevas ilustraciones de NovelAI, el inspector de imágenes muestra el prompt de escena y estilo seguido de las descripciones positivas de los personajes, separados por ` | `. El prompt guardado en la galería es el mismo.

Para volver a dibujar una ilustración con un prompt cambiado, sin regenerar la respuesta, ábrela y usa **Regenerate image** (Regenerar imagen). Consulta [Regenerar una imagen](scene-backgrounds.md#regenerating-an-image).

Para ilustrar un mensaje anterior de Roleplay o un rango, usa `/illustrate range=12` o `/illustrate range=12-18`. Consulta [Comandos de barra](../chats/slash-commands.md).

## Guías relacionadas

- [Proveedores de generación de imágenes y configuración](image-providers.md)
- [Perfiles de estilo de imagen](style-profiles.md)
- [Fondos de escena y la galería](scene-backgrounds.md)
- [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md)
- [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md)
