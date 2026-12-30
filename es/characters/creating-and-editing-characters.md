# Crear y editar personajes

Una tarjeta de personaje es el archivo que define un personaje de IA: quién es, cómo habla, qué aspecto tiene y cómo empieza un chat con él. La escribes en el Character editor (editor de personajes). La IA lee los campos de la tarjeta cada vez que responde, así que una escritura clara y específica te da un personaje más consistente.

## Crear un personaje

1. Haz clic en **Characters** (Personajes) en la barra de navegación superior. Si no lo ves, abre primero **More** (Más).
2. Haz clic en **Add** (Añadir). Se abre la ventana **Create character** (Crear personaje).
3. Escribe un nombre en **Name \*** (Nombre). El nombre es obligatorio.
4. Haz clic en el círculo redondo del avatar para añadir una imagen. Este paso es opcional.
5. Haz clic en **Create character**.

La tarjeta se guarda con los campos vacíos y se abre el Character editor.

6. Abre la sección **Personality & story** (Personalidad e historia) y escribe la **Description**: quién es el personaje. Luego abre **Greetings & dialogue** (Saludos y diálogo) y añade un **First message**, que es como empieza un chat de Roleplay.
7. Haz clic en **Save** (Guardar) en el encabezado.

Si ya tienes un archivo de tarjeta, haz clic en **Import / Export** (Importar / Exportar) en su lugar. Consulta [Importar y exportar tarjetas de personaje](import-export.md).

### Empezar un chat con tu personaje

Elige el personaje cuando empieces un chat. Consulta [Modo Roleplay: primeros pasos](../roleplay/getting-started.md) o [Conversation mode: primeros pasos](../conversation/getting-started.md).

<a id="the-character-editor-at-a-glance"></a>

## El Character editor de un vistazo

El Character editor reemplaza el área de chat con un espacio de trabajo a página completa. Un panel lateral enumera sus secciones en cinco grupos. Todas las secciones están en una misma página por la que te desplazas, y un clic en una sección de la lista te lleva a ella. Cada sección de la lista muestra un estado breve, como **Needs a name** (Necesita un nombre) o **3 of 4** (3 de 4). Escribe en **Find a setting** (Buscar un ajuste) en la parte superior de la lista para encontrar la sección que contiene un campo. En una pantalla estrecha, la lista se pliega en un panel que abres desde el nombre de la sección encima del formulario.

| Grupo | Secciones |
| --- | --- |
| **Who they are** (Quién es) | **Basics** (Datos básicos), **Personality & story** |
| **How they look** (Cómo se ve) | **Appearance** (Apariencia), **Colors** (Colores), **Images** (Imágenes) |
| **How they talk** (Cómo habla) | **Greetings & dialogue**, **Player setup** (Configuración del jugador), **Conversation**, **Voice** (Voz) |
| **Their world** (Su mundo) | **Lorebook**, **Game stats** (Estadísticas de juego) |
| **Behind the scenes** (Entre bastidores) | **Prompts & scripts** (Prompts y scripts), **Card details** (Detalles de la tarjeta) |

El encabezado contiene los controles que más usas:

- La flecha **Back** (Atrás), la casilla del avatar, un campo de nombre y un campo de título o comentario para una etiqueta corta como `Modern AU version`. Una línea debajo muestra el creador y la versión.
- **Save**. Está desactivado hasta que cambias algo. Mientras trabaja, muestra **Uploading…** (se está subiendo un avatar), **Embedding…** (se está añadiendo un lorebook a la tarjeta) o **Saving…**.
- La estrella **Favorite** (Favorito).
- El menú **…** (**More actions**, Más acciones) contiene:
  - **Ask Professor Mari** (Pregúntale a Professor Mari). Sirve para preguntarle a Professor Mari por esta tarjeta.
  - **Export character** (Exportar personaje). Consulta [Importar y exportar tarjetas de personaje](import-export.md).
  - **Update from card file…** (Actualizar desde un archivo de tarjeta…) y, para una tarjeta del Card browser, **Check for update** (Buscar actualización). Consulta [Actualizar un personaje que ya tienes](import-export.md#update-a-character-you-already-have).
  - **Move to Personas** (Mover a Personas), que mueve esta tarjeta a tus personas. Consulta [Mover una tarjeta entre Characters y Personas](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona** (Importar personaje como persona), que copia esta tarjeta en una nueva persona de usuario. Consulta [Personas](personas.md).
  - **Duplicate character** (Duplicar personaje).
  - **Delete character** (Eliminar personaje).

Al salir del editor, primero se guardan tus cambios. Si el guardado falla, el editor permanece abierto con tu borrador para que puedas volver a intentarlo.

Secciones que tienen su propia guía:

| Sección | Guía |
| --- | --- |
| **Appearance** (la parte de **Wardrobe**, Vestuario) | [Vestuario: atuendos y transformaciones](wardrobe.md) |
| **Colors** y **Game stats** | [Colores del personaje y Estadísticas de Roleplay](colors-and-stats.md) |
| **Images** | [Sprites de personaje](sprites.md) y [Galerías de personajes y personas](galleries.md). Consulta [Imágenes](#images). |
| **Player setup** | [Player setup](interactive-onboarding.md) |
| **Conversation** | [Perfiles de Conversation mode](../conversation/profiles.md) |
| **Lorebook** | [Vincular lorebooks a personajes](../lorebooks/linking-to-characters.md) |

Las partes siguientes cubren las demás secciones, además de los avatares y el historial de versiones.

<a id="metadata-tab"></a>

<a id="basics"></a>

## Datos básicos

La sección **Basics** contiene el avatar y los detalles que dan nombre a una tarjeta y permiten organizarla. La mayoría no se envían a la IA.

- El avatar, con su herramienta de recorte. Consulta [Añadir un avatar](#add-an-avatar).
- **Name**. El nombre mostrado. Es `{{char}}` en los prompts (las instrucciones enviadas a la IA), un marcador de posición que Marinara reemplaza por el nombre del personaje.
- **Creator**. Quién creó la tarjeta, para dar crédito cuando la compartes.
- **Title / comment** (Título / comentario). Una etiqueta breve como `Modern AU version`, que aparece debajo del nombre.
- **Other names** (Otros nombres). Apodos, nombres completos o títulos por los que también se conoce al personaje, como `Clark Kent, Kal-El, Mr. Kent`. Escribe varios separados por comas y pulsa <kbd>Enter</kbd> o haz clic en **Add**. Los chats de Roleplay pueden mostrarlos con el color del nombre. El Character Tracker vincula con la tarjeta al personaje que sigue bajo uno de esos nombres. Consulta [Colores del personaje](colors-and-stats.md#the-three-colors).
- **Tags**. Escribe etiquetas en el campo de añadir etiqueta y pulsa <kbd>Enter</kbd> o haz clic en **Add**. Separa varias etiquetas con comas. El campo sugiere etiquetas que tu biblioteca ya usa, primero las más usadas. Quita una etiqueta con su X, o quítalas todas con **Remove all** (Quitar todas).
- **Talkativeness**. Un control deslizante del 0 al 100 por ciento. Define con qué frecuencia habla este personaje en los chats grupales. El valor predeterminado es 50 por ciento.

<a id="card-tab"></a>

<a id="personality--story"></a>

## Personalidad e historia

La sección **Personality & story** contiene los campos que definen cómo el modelo ve e interpreta al personaje. Cada campo muestra su tamaño estimado en tokens (pequeños fragmentos de texto que lee el modelo).

| Campo | Qué escribir | Se envía a la IA |
| --- | --- | --- |
| **Description** | La identidad y el rol generales del personaje. | En cada prompt |
| **Personality** | Temperamento, hábitos de habla, patrones de comportamiento. | Sí |
| **Backstory** | Historia, origen, relaciones importantes. | Sí |
| **Scenario** | El entorno predeterminado para los nuevos chats con este personaje. | Sí |
| **Public face** (Imagen pública) | La tarjeta sin sus partes privadas. | Solo si una macro o un ajuste lo pide |

**Public face** recoge lo que los demás personajes pueden ver o saber del personaje: su aspecto, sus modales, su papel, su reputación y sus relaciones conocidas. Excluye los secretos, los pensamientos, la historia privada y las instrucciones sobre cómo interpretar al personaje. Este campo nunca se envía como parte de la tarjeta. Un prompt lo lee solo donde insertas la macro `{{publicFace}}`, o `{{personaPublicFace}}` para tu persona. Consulta [Macros de prompt](../prompts/macros.md#identity-character-and-persona-macros). En un chat grupal Individual de Roleplay, **Others' public faces** lo envía en los turnos de los demás personajes. Consulta [Más ajustes de Individual](../chats/group-chats.md#more-individual-settings). Un agente con la fuente **Characters** o **Persona** en **Public face** lee este campo en lugar de la tarjeta. Consulta [Otros ajustes](../agents/custom-agents.md#other-settings). Con **Send public faces** activado, Impersonate en Roleplay lee el campo en lugar de la tarjeta. Consulta [Ajustes de Impersonate](../chats/guided-and-impersonate.md#the-impersonate-settings). Para tu persona, **Send public face** (Enviar imagen pública) en un chat de Roleplay envía este campo en lugar del resto de la tarjeta de la persona. Consulta [Enviar solo tu imagen pública](choosing-your-persona.md#send-only-your-public-face).

<a id="appearance"></a>

## Apariencia

La sección **Appearance** contiene el campo **Appearance** (aspecto, ropa, detalles visuales) y el [vestuario](#dress-a-character-with-the-wardrobe). El campo se envía a la IA y también se usa para completar el prompt de avatar de IA.

**Apariencia** tiene dos pestañas, **Prosa** y **Etiquetas de imagen**. **Prosa** es el texto de apariencia en sí. **Etiquetas de imagen** contiene etiquetas breves para los prompts de imagen, como la palabra de activación de una LoRA (una palabra clave que activa un estilo de imagen personalizado). Escribir etiquetas marca **Usar para los prompts de imagen**, y un punto en la pestaña indica que están en uso. Mientras está marcado y hay etiquetas, los prompts de imagen las usan tal como están escritas, y la prosa se incluye solo como información de contexto. Desmárcalo para conservar las etiquetas sin usarlas: los prompts de imagen vuelven entonces a **Prosa**. El prompt de avatar de IA también se completa a partir de las etiquetas. El narrador siempre ve el texto de **Prosa**. La sección **Imágenes** enlaza aquí con **Ir a Apariencia**. La pestaña **Etiquetas de imagen** tiene su propia varita. Consulta [Etiquetas de imagen con la varita](#image-tags-from-the-wand).

Debajo de las etiquetas, **Negative tags** enumera con qué no debe dibujarse nunca al personaje, como `bangs` para un personaje al que el pelo largo le sale siempre con flequillo en las imágenes. Comparten **Usar para los prompts de imagen**: escribirlas también lo marca. Si las etiquetas de arriba están vacías, los prompts de imagen siguen usando **Prosa**, además de las etiquetas negativas. Adónde van depende de la imagen:

- **NovelAI con sus prompts por personaje**: al negativo propio de este personaje, así los demás personajes conservan su flequillo.
- **Solo este personaje en la imagen** (una ilustración, un selfie, un avatar, un retrato del tracker): al prompt negativo de la imagen.
- **Varios personajes con otro modelo de imagen**: se dejan fuera del prompt negativo compartido, que afectaría a todos. El Illustrator sigue manteniendo esos rasgos fuera de la imagen.

Para el Illustrator siguen a **Attach card appearance**. Consulta [Agente Illustrator](../media/illustrator-agent.md).

<a id="images-tab"></a>

<a id="images"></a>

## Imágenes

La sección **Images** (Imágenes) reúne lo que define el aspecto del personaje en las imágenes. Los botones de arriba llevan a cada sección:

- **Character sheet** (Hoja del personaje): una imagen de referencia del personaje. Haz clic en **Manage** (Gestionar) para crear, subir o elegir una. Activa **Use as reference for illustrations** (Usar como referencia para las ilustraciones), debajo de ella, para enviarla en lugar del avatar en las ilustraciones, los selfies y los clips. Consulta [Hoja del personaje](sprites.md#character-sheet).
- **Selfie instructions** (Instrucciones para selfies): indicaciones opcionales para las selfies de Conversation del personaje, como el estilo de cámara o las expresiones. Noodle y Slurp también pueden usarlas si activas la opción en sus ajustes. Consulta [Selfies](../conversation/selfies.md).
- **Sprites**: expresiones, sprites de cuerpo completo y clips de llamadas. Consulta [Sprites de personaje](sprites.md).
- **Gallery** (Galería): imágenes y videos guardados con el personaje. Consulta [Galerías de personajes y personas](galleries.md).

La sección **Images** de una persona tiene las mismas secciones, salvo **Selfie instructions**.

## Saludos y diálogo

La sección **Greetings & dialogue** define cómo se abre un chat y cómo suena el personaje:

- **First message**. El mensaje de apertura de un nuevo chat de Roleplay. Los chats de Conversation y de Game no empiezan con un saludo.
- **Alternate greetings**. Mensajes de apertura adicionales. Cuando empiezas un chat de Roleplay puedes elegir cuál usar. Usa los controles de subir y bajar para reordenarlos y la X para quitar uno.
- **Example dialogue**. Intercambios de muestra que enseñan la voz del personaje. Usa `<START>` para separar intercambios y `{{user}}` y `{{char}}` como marcadores de posición.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Los saludos y los mensajes de ejemplo pueden mostrar imágenes de la Gallery del personaje. Consulta [Reutilizar una imagen de galería en mensajes y saludos](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Cuando los saludos muestran imágenes de otros sitios web, **Save images locally** (Guardar imágenes localmente) conserva una copia en la Gallery. Consulta [Guardar imágenes web de los saludos](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

## Escribir un campo de la tarjeta con la varita

**Resumen**, **Descripción**, **Personalidad**, **Trasfondo**, **Apariencia** (sus dos pestañas), **Escenario**, **Faceta pública**, **Diálogo de ejemplo**, **Primer mensaje** y cada **Alternate greeting** tienen encima del campo un botón de varita que solo muestra el icono. Su descripción emergente indica el campo que escribe.

Antes de empezar: configura una conexión de texto que funcione. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

1. Escribe en el campo las ideas que quieras conservar, como `smart, scientist, handsome`, o déjalo vacío.
2. Completa los demás campos de la tarjeta que quieras que la IA use como referencia. No necesitas guardar primero.
3. Haz clic en la varita del campo. Marinara escribe ese campo usando tu texto como detalles de partida. La extensión depende de cuánto digan tu texto y la tarjeta. Si el campo tiene un formato, como viñetas o líneas con etiquetas, o si su texto pide uno, la varita lo respeta.
4. Edita el resultado y luego haz clic en **Save**. Para recuperar el texto anterior, haz clic en **Undo** (Deshacer) en el mensaje que aparece cuando la varita termina.

Algunas varitas escriben otra cosa:

| Campo | Qué escribe la varita |
| --- | --- |
| **Resumen** | Una o dos frases a partir del nombre de la tarjeta y de los campos **Descripción**, **Personalidad**, **Trasfondo** y **Escenario**. Reemplazan el texto del campo. |
| **Diálogo de ejemplo** | Dos o tres intercambios de ejemplo breves. |
| **Primer mensaje** y **Alternate greeting** | Un solo mensaje de apertura, de uno a tres párrafos, que deja tu respuesta en tus manos. En un **Alternate greeting** vacío, empieza con una situación distinta de la de tus otros saludos. |
| **Faceta pública** | El resto de la tarjeta sin las partes privadas. |
| **Etiquetas de imagen** en **Apariencia** | Una línea de etiquetas de imagen. Consulta [Etiquetas de imagen con la varita](#image-tags-from-the-wand). |

La varita usa el modelo que tiene la tarea **Agents** (Agentes) en **Connections** (Conexiones) o, si no hay ninguno, el modelo **Main** (Principal). Si ese modelo falla, lo sustituye el que hayas elegido en **If it fails** (Si falla).

La varita solo reemplaza el campo elegido en tu borrador sin guardar. Si la generación falla, tu texto se queda. Si editas ese campo mientras esperas, o cambias a otra tarjeta, un resultado tardío no sobrescribe tu trabajo. **Undo** tampoco toca un campo que hayas cambiado después de usar la varita. No necesitas Professor Mari para usar la varita.

<a id="image-tags-from-the-wand"></a>

### Etiquetas de imagen con la varita

La varita de la pestaña **Etiquetas de imagen** de **Apariencia** escribe las etiquetas a partir del texto de apariencia de tu tarjeta, principalmente del propio campo **Apariencia**. Marca **Usar para los prompts de imagen**.

- Las etiquetas que ya están en el cuadro y que el texto de apariencia no explica, como la palabra de activación de una LoRA, se conservan exactamente como las escribiste, al principio de la línea.
- Después vienen las etiquetas nuevas: `1girl`, `1boy` o `1other`, seguidas de los rasgos permanentes: cuerpo, cabello, ojos, piel, rostro y marcas. Si no se conserva ninguna etiqueta, la línea empieza con `1girl`, `1boy` o `1other`.
- Las etiquetas nuevas están en inglés, en minúsculas, con el estilo que los modelos de imagen conocen de Danbooru (un sitio de imágenes de anime cuyas etiquetas aprendieron muchos modelos), separadas por comas.
- Las etiquetas nuevas solo usan rasgos que tu tarjeta indique. Se omiten la ropa, las expresiones, las poses y los lugares, porque cambian de una escena a otra.

Las etiquetas vienen del modelo, no de una lista de etiquetas reales de Danbooru, así que alguna puede estar escrita de una forma que tu modelo de imagen no conozca. Revisa la línea y edítala antes de guardar.

<a id="add-an-avatar"></a>

## Añadir un avatar

Un avatar es la imagen que se muestra para el personaje en el chat y en tu biblioteca.

### Subir una imagen

1. Haz clic en la casilla del avatar en el encabezado del editor.
2. Elige un archivo de imagen. La nueva imagen aparece de inmediato.

También puedes subir, generar, editar o quitar el avatar en la sección **Basics**. Para recortarlo, haz clic ahí en la imagen, arrastra el cuadrado o sus esquinas y luego haz clic en **Done** (Listo).

### Generar un avatar con IA

Antes de empezar: añade una conexión de generación de imágenes. El botón de avatar con IA solo aparece cuando tienes una. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

1. Pasa el cursor sobre la casilla del avatar y haz clic en el botón de varita. Se abre la ventana **Generate character avatar** (Generar avatar de personaje).
2. Elige una **Image generation connection** (Conexión de generación de imágenes).
3. Revisa o edita el **Prompt del avatar**. Parte de las **Etiquetas de imagen** de **Apariencia** cuando **Usar para los prompts de imagen** está marcado y hay etiquetas. Si no, usa **Apariencia**, luego **Descripción** y luego **Personalidad**, el primero que tenga texto.
4. Si la tarjeta ya tiene un avatar, puedes marcar **Use current avatar as a reference** (Usar el avatar actual como referencia). Si tiene una [hoja del personaje](sprites.md#character-sheet), puedes marcar **Use the character sheet as a reference** (Usar la hoja del personaje como referencia) y dejar el prompt vacío.
5. Haz clic en **Generate** (Generar). Para volver a intentarlo, haz clic en **Regenerate** (Regenerar).
6. Haz clic en **Use avatar** (Usar avatar) cuando te guste el resultado.

El tamaño de la imagen viene del tamaño de imagen **Portraits** en los ajustes de generación de imágenes. De forma predeterminada es 1024 por 1024. Si **Review image and video prompts** (Mostrar los prompts de medios antes de enviar) está activado, aparece un paso de revisión del prompt antes de cada solicitud.

<a id="voice-tab"></a>

## Voz

La sección **Voice** define cómo suena el personaje cuando Text to speech (texto a voz) lee los mensajes del personaje en voz alta.

- **Voice**. La voz de este personaje. Un cambio se guarda de inmediato, sin **Save**. Es el mismo ajuste que la fila del personaje en los ajustes de la tarea **Voice** de **Connections**. Deja el campo vacío para usar la voz predeterminada. Si otra tarjeta con el mismo nombre tiene una voz (por ejemplo, esta tarjeta es una copia de aquella en un universo alternativo o AU), el campo vacío muestra el nombre de esa voz, porque esta tarjeta también la usa.
- **Preview** (Probar). Reproduce una frase corta con esa voz. La frase dice el nombre del personaje, o el **Phonetic name** cuando hay uno definido.
- **Phonetic name**. Una escritura opcional que se usa solo para corregir la pronunciación. Forma parte de la tarjeta, así que haz clic en **Save** para conservarlo.

Si Text to speech está desactivado, o todos los personajes comparten una sola voz, una nota breve reemplaza el campo **Voice**. Con una sola voz compartida, la nota ofrece **Use a voice per character** (Usar una voz por personaje). **Open Text to speech settings** (Abrir los ajustes de Text to speech) abre los ajustes de la tarea **Voice** en **Connections**. Consulta [Configuración de Text to speech (TTS)](../media/tts-setup.md).

<a id="advanced-tab"></a>

## Prompts y scripts

La sección **Prompts & scripts** contiene controles de prompt. Déjalos vacíos para un personaje normal. Se aplican en los modos Conversation, Roleplay y Game. Un preset (ajuste guardado) de Conversation o Game cambia el prompt que los rodea, pero no desactiva las Post-history instructions ni el Depth prompt del personaje.

- **System prompt**. Instrucciones específicas del personaje que se añaden a través del bloque de personaje del preset activo, el contexto de personaje de Conversation o la tarjeta de personaje de Game. No reemplaza el prompt de sistema principal del chat.
- **Post-history instructions**. Texto colocado después del historial del chat, justo antes de que la IA escriba, como "Stay in character".
- **Depth prompt**. Texto inyectado en el historial del chat. **Depth** es cuántos mensajes hacia atrás: 0 es justo después del último mensaje. El valor predeterminado es 4. **Role** es **System**, **User** o **Assistant**. El valor predeterminado es System.

La sección **Regex scripts** contiene scripts de buscar y reemplazar para este único personaje. Consulta [Scripts de regex](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Usar un campo alternativo en chats seleccionados

Un campo alternativo da al mismo personaje otra descripción, apariencia, historia u otro detalle en los chats que elijas, mientras todos los demás conservan el original. **Descripción**, **Personalidad**, **Trasfondo**, **Escenario**, **Faceta pública**, **Apariencia** y **Diálogo de ejemplo** tienen cada uno **Add alternative field** (Añadir campo alternativo) debajo.

1. Haz clic en **Add alternative field** debajo del campo que quieras variar. Marinara copia el texto del campo en una nueva alternativa.
2. Opcional: haz clic en su título, como **Backstory alternative 1** (Alternativa 1 de Trasfondo), y escribe un nombre como `Young`. Los nombres admiten hasta 60 caracteres. Deja el nombre vacío para conservar el título numerado.
3. Edita la alternativa. Tiene su propia varita, que usa el texto y el nombre de la alternativa como detalles de partida y no cambia el campo original. Si no hay texto ni nombre, escribe una versión distinta del original y de tus otras alternativas.
4. Abre **Active in 0 chats** (Activo en 0 chats) y marca los chats que deben usarla. Solo aparecen los chats que incluyen a este personaje.
5. Haz clic en **Save**.

También puedes elegir desde dentro de un chat. Abre **Chat settings** (Ajustes del chat) y despliega **Card field alternatives** (Alternativas de campos de la tarjeta). Muestra la persona del chat y cada personaje del chat que tenga alternativas, con un menú por campo. Elige **Original** o una alternativa por su nombre. La tarjeta se guarda de inmediato, y la elección se aplica desde la siguiente respuesta. La sección está oculta cuando nada en el chat tiene alternativas.

Reglas:

- Un chat solo puede usar una alternativa por campo. Marcar un chat en otra alternativa, o elegir otra en Chat settings, lo traslada allí.
- Sin chats marcados, la alternativa queda inactiva para más adelante.
- Una alternativa vacía borra ese campo en sus chats.
- Una alternativa de **Apariencia** tiene sus propias pestañas **Prosa** y **Etiquetas de imagen**, con sus propias **Negative tags**. En sus chats, sus etiquetas y etiquetas negativas reemplazan las de la tarjeta. Con las etiquetas vacías o desactivadas, los prompts de imagen usan la prosa de la alternativa, nunca las etiquetas de la tarjeta. Una alternativa nueva también copia las etiquetas de la tarjeta. Su pestaña **Etiquetas de imagen** tiene su propia varita, que lee la prosa y las etiquetas de la alternativa.
- Las sustituciones de escenario y de apariencia para imágenes específicas del chat siguen teniendo prioridad.
- **Summary** no tiene alternativas. Las que hayas creado en una versión anterior de Marinara siguen en la tarjeta y en sus exportaciones, pero nada las usa.
- Si el personaje sale de un chat, su asignación se pausa y se reanuda cuando vuelves a añadir al personaje.
- La exportación, la importación y la duplicación de tarjetas, y la conversión entre personajes y personas, conservan el texto alternativo, pero borran las marcas de chats. Las copias de seguridad del perfil completo conservan las marcas.

Para quitar una alternativa, haz clic en su botón de papelera, confirma con **Delete** (Eliminar) y luego haz clic en **Save**. Sus chats vuelven al campo original. Eliminar una alternativa nunca elimina el campo original.

<a id="dress-a-character-with-the-wardrobe"></a>

## Vestir a un personaje con el vestuario

El **Wardrobe** está debajo del campo **Appearance**, en la sección **Appearance**. Contiene atuendos, que se añaden a Appearance, y transformaciones, que lo reemplazan, para que un chat pueda cambiar el aspecto de un personaje sin copiar toda la tarjeta. Elige qué lleva puesto un personaje en **Chat settings → Wardrobe** (Ajustes del chat → Vestuario). Consulta [Vestuario: atuendos y transformaciones](wardrobe.md).

## Detalles de la tarjeta

La sección **Card details** contiene la información que usas para llevar el seguimiento de una tarjeta y compartirla. Nada de esto se envía a la IA en los chats.

- **Character ID**. Solo lectura. Aparece después de guardar la tarjeta. Haz clic en **Copy** (Copiar) para copiarlo.
- **Version**. Un número de versión que tú defines, como `1.0`. El interruptor **Automatic versioning** (Control de versiones automático) que está al lado conserva las versiones anteriores y sube este número cuando la tarjeta cambia. Los guardados normales solo añaden una instantánea al historial de versiones mientras este interruptor está activado.
- **Split description into fields** (Dividir la descripción en campos). Un botón que mueve el texto etiquetado (personalidad, apariencia, historia, escenario, reglas, diálogo de ejemplo) de **Description** a sus propios campos. Primero ves un resumen breve, y al aplicarlo la tarjeta se guarda como una nueva versión. El botón está desactivado mientras **Description** está vacío.
- **Summary** (Resumen). Una o dos frases sobre el personaje, para ti. Se muestra en la pantalla de inicio, en la vista previa de la tarjeta y en los resultados de búsqueda. Su varita lo escribe a partir de la tarjeta. Consulta [Escribir un campo de la tarjeta con la varita](#write-a-card-field-with-the-wand).
- **Creator notes** (Notas del creador). Notas sobre la tarjeta, como consejos de uso. Nunca se envían a la IA.
- El panel **Version history** (Historial de versiones). Consulta [Historial de versiones](#version-history).

<a id="version-history"></a>

## Historial de versiones

Mientras **Control de versiones automático** está activado, cada guardado puede añadir una instantánea a **Historial de versiones** en la sección **Card details**. Hasta entonces, el panel dice `Previous card states will appear here after the next edit.` Un contador muestra cuántas instantáneas hay guardadas. Actualizar el personaje desde una tarjeta más reciente siempre guarda primero una instantánea, incluso con el interruptor desactivado. Consulta [Actualizar un personaje que ya tienes](import-export.md#update-a-character-you-already-have).

Para comparar una versión guardada con tu tarjeta actual:

1. Abre la sección **Card details**.
2. En **Version history**, haz clic en una versión guardada. Una ventana de comparación enumera los campos de la tarjeta uno al lado del otro y marca cada uno que cambió.

Para volver a una versión anterior:

1. Abre la ventana de comparación de esa versión, o haz clic en su icono de restaurar en la lista.
2. Haz clic en **Restore this version** (Restaurar esta versión) y luego confirma.

Marinara primero guarda tu tarjeta actual en el historial de versiones (a menos que ya coincida con esa versión), para que puedas volver a ella más tarde.

Otros controles del panel:

- El icono de lápiz cambia el número de versión de la tarjeta de una instantánea sin restaurarla.
- El icono de papelera elimina una instantánea. Tu tarjeta actual no cambia.
- **Reset** (Restablecer) elimina todas las instantáneas guardadas y establece la versión de la tarjeta en 1.0. Marinara te pide que lo confirmes, y no se puede deshacer. **Reset** está desactivado mientras tienes ediciones sin guardar.

## Revisar las actualizaciones de tarjeta propuestas por un agente

En un chat de Roleplay, un agente opcional puede sugerir pequeñas ediciones a los campos de la tarjeta según la escena. Se abre una ventana **Review character card updates** (Revisar actualizaciones de la tarjeta de personaje) para que decidas qué conservar. Para cada edición propuesta:

- **Approve** (Aprobar) la aplica, sube el número de versión y añade una entrada al historial de versiones.
- **Regenerate** pide al agente que lo intente de nuevo.
- **Reject** (Rechazar) la desestima.

Si el texto cambió desde que se hizo la propuesta, la app te avisa antes de dejarte forzar la edición. Para activar o desactivar estos agentes, consulta [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md).

## Si no funcionó

- **La varita no hace nada o falla.** Comprueba que tienes una conexión de texto que funcione. Tu borrador nunca se sobrescribe si falla.
- **No hay botón de avatar con IA.** Primero añade una conexión de generación de imágenes.
- **Professor Mari no se puede eliminar.** Es un personaje integrado que Marinara restablece en cada inicio. Consulta [Professor Mari, tu asistente dentro de la app](../home/professor-mari.md).

## Guías relacionadas

- [Personas](personas.md)
- [Vestuario: atuendos y transformaciones](wardrobe.md)
- [Importar y exportar tarjetas de personaje](import-export.md)
- [Organizar tu biblioteca de personajes](library-organization.md)
