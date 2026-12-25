# Crear y editar personajes

Una tarjeta de personaje es el archivo que define un personaje de IA: quién es, cómo habla, qué aspecto tiene y cómo empieza un chat con él. La escribes en el Character Editor (editor de personajes). La IA lee los campos de la tarjeta cada vez que responde, así que una escritura clara y específica te da un personaje más consistente.

## Crear un personaje

1. Haz clic en **Characters** (Personajes) en la barra de navegación superior. Si no lo ves, abre primero **More** (Más).
2. Haz clic en **New** (Nuevo, el icono del signo más). Se abre la ventana **Create Character** (Crear personaje).
3. Escribe un nombre en **Name \*** (Nombre). El nombre es obligatorio.
4. Haz clic en el círculo redondo del avatar para añadir una imagen. Este paso es opcional.
5. Haz clic en **Create** (Crear).

La tarjeta se guarda con los campos vacíos y se abre el Character Editor.

6. Abre la pestaña **Card** y escribe la **Description**: quién es el personaje. Añade un **First Message** en **Dialogue & Greetings** (Diálogo y saludos iniciales), que es como empieza un chat de Roleplay.
7. Haz clic en **Save** (Guardar) en el encabezado.

Si ya tienes un archivo de tarjeta, haz clic en **Import** (Importar) en su lugar. Consulta [Importar y exportar tarjetas de personaje](import-export.md).

### Empezar un chat con tu personaje

Elige el personaje cuando empieces un chat. Consulta [Modo Roleplay: primeros pasos](../roleplay/getting-started.md) o [Conversation Mode: primeros pasos](../conversation/getting-started.md).

## El Character Editor de un vistazo

El Character Editor reemplaza el área del chat por un espacio de trabajo a página completa. En una pantalla ancha, las pestañas forman una fila de botones en el encabezado. Con algunos anchos intermedios, los botones solo muestran sus iconos. Pasa el puntero por encima de un botón para ver su nombre. En una pantalla estrecha, se agrupan en un menú debajo del nombre. Las pestañas, en orden, son **Metadata**, **Card**, **Player Setup**, **Convo**, **Lorebook**, **Images** (Imágenes), **Colors**, **Voice**, **Stats** y **Advanced**. Cada pestaña salta a su sección de un único formulario largo, así que también puedes desplazarte por él.

El encabezado contiene las partes que más usas:

- La flecha **Back** (Atrás), la casilla del avatar, un campo de nombre y un campo de título o comentario para una etiqueta corta como `Modern AU version`. Una línea debajo muestra el creador y la versión.
- **Save**. Está desactivado hasta que cambias algo. Mientras trabaja, muestra **Uploading…** (se está subiendo un avatar), **Embedding…** (se está añadiendo un lorebook a la tarjeta) o **Saving…**.
- La estrella **Favorite** (Favorito).
- El menú **…** (**More actions**, Más acciones) contiene:
  - **Ask Professor Mari** (Pregúntale a Professor Mari). Sirve para preguntarle a Professor Mari por esta tarjeta.
  - **Export character** (Exportar personaje). Consulta [Importar y exportar tarjetas de personaje](import-export.md).
  - **Move to Personas** (Mover a Personas), que archiva esta misma tarjeta entre tus personas. Consulta [Mover una tarjeta entre Characters y Personas](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona** (Importar personaje como persona), que copia esta tarjeta en una nueva persona de usuario. Consulta [Personas](personas.md).
  - **Duplicate character** (Duplicar personaje).
  - **Delete character** (Eliminar personaje).

Al salir del editor, primero se guardan tus cambios. Si el guardado falla, el editor permanece abierto con tu borrador para que puedas volver a intentarlo.

Pestañas que tienen su propia guía:

| Pestaña | Guía |
| --- | --- |
| **Player Setup** | [Player Setup](interactive-onboarding.md) |
| **Convo** | [Perfiles de Conversation Mode](../conversation/profiles.md) |
| **Lorebook** | [Vincular lorebooks a personajes](../lorebooks/linking-to-characters.md) |
| **Images** | [Sprites de personaje](sprites.md) y [Galerías de personajes y personas](galleries.md). Consulta [Pestaña Images](#images-tab). |
| **Colors** y **Stats** | [Colores del personaje y Estadísticas de Roleplay](colors-and-stats.md) |

Las secciones de abajo cubren **Metadata**, **Card**, **Images**, **Voice** y **Advanced**, además de los avatares y el historial de versiones.


<a id="images-tab"></a>

## Pestaña Images

La pestaña **Images** (Imágenes) reúne lo que define el aspecto del personaje en las imágenes. Los botones de arriba llevan a cada sección:

- **Character Sheet** (Hoja del personaje): una imagen de referencia del personaje. Haz clic en **Manage** (Gestionar) para crear, subir o elegir una. Activa **Use as reference image** (Usar como imagen de referencia) para que tenga prioridad sobre el avatar al generar imágenes. Consulta [Hoja del personaje](sprites.md#character-sheet).
- **Selfie instructions** (Instrucciones para selfies): indicaciones opcionales para las selfies de Conversation del personaje, como el estilo de cámara o las expresiones. Noodle y Slurp también pueden usarlas si activas la opción en sus ajustes. Consulta [Selfies](../conversation/selfies.md).
- **Sprites**: expresiones, sprites de cuerpo completo y clips de llamadas. Consulta [Sprites de personaje](sprites.md).
- **Gallery** (Galería): imágenes y videos guardados con el personaje. Consulta [Galerías de personajes y personas](galleries.md).

La pestaña **Images** de una persona tiene las mismas secciones, salvo **Selfie instructions**.

<a id="metadata-tab"></a>

## Pestaña Metadata

La pestaña **Metadata** contiene los detalles de identidad y organización. Te ayudan a ordenar, compartir y hacer seguimiento de una tarjeta. La mayoría no se envían a la IA.

- **Character ID**. Solo lectura. Aparece después de guardar la tarjeta. Haz clic en **Copy** (Copiar) para copiarlo.
- **Name**. El nombre mostrado. Es `{{char}}` en los prompts (las instrucciones enviadas a la IA), un marcador de posición que Marinara reemplaza por el nombre del personaje.
- **Other names** (Otros nombres). Apodos, nombres completos o títulos por los que también se conoce al personaje, como `Clark Kent, Kal-El, Mr. Kent`. Escribe varios separados por comas y pulsa <kbd>Enter</kbd> o haz clic en **Add** (Añadir). Los chats de Roleplay pueden mostrarlos con el color del nombre. El Character Tracker vincula con la tarjeta al personaje que sigue bajo uno de esos nombres. Consulta [Colores del personaje](colors-and-stats.md#the-three-colors).
- **Creator**. Quién creó la tarjeta, para dar crédito cuando la compartes.
- **Version**. Un número de versión que tú defines, como `1.0`. El interruptor **Automatic versioning** (Control de versiones automático) que está al lado conserva las versiones anteriores y sube este número cuando la tarjeta cambia. El historial de versiones solo guarda instantáneas mientras este interruptor está activado.
- **Talkativeness**. Un control deslizante del 0 al 100 por ciento. Define con qué frecuencia habla este personaje en los chats grupales. El valor predeterminado es 50 por ciento.
- **Tags**. Escribe etiquetas en el campo de añadir etiqueta y pulsa <kbd>Enter</kbd> o haz clic en **Add** (Añadir). Separa varias etiquetas con comas. El campo sugiere etiquetas que tu biblioteca ya usa, primero las más usadas. Quita una etiqueta con su X, o quítalas todas con **Remove All** (Quitar todas).
- **Creator Notes**. Notas privadas que nunca se envían a la IA.

**Split description into fields** (Dividir la descripción en campos) es un botón debajo de **Version**. Mueve el texto etiquetado (personalidad, apariencia, historia, escenario, reglas, diálogo de ejemplo) de **Description** a sus propios campos. Primero ves un resumen breve, y al aplicarlo la tarjeta se guarda como una nueva versión. El botón está desactivado mientras **Description** está vacío.

El panel **Version history** (Historial de versiones) también está en esta pestaña. Consulta [Historial de versiones](#version-history).

<a id="card-tab"></a>

## Pestaña Card

La pestaña **Card** es el espacio principal de escritura. Los enlaces de la parte superior saltan a cualquier sección, y cada campo tiene un contador de caracteres en tiempo real.

| Campo | Qué escribir | Se envía a la IA |
| --- | --- | --- |
| **Summary** | Una descripción general breve para tu biblioteca y la vista previa de la tarjeta. | No |
| **Description** | La identidad y el rol generales del personaje. | En cada prompt |
| **Personality** | Temperamento, hábitos de habla, patrones de comportamiento. | Sí |
| **Backstory** | Historia, origen, relaciones importantes. | Sí |
| **Appearance** | Aspecto, ropa, detalles visuales. También sirve de base para un prompt de avatar de IA. | Sí |
| **Scenario** | El entorno predeterminado para los nuevos chats con este personaje. | Sí |
| **Public Face** (Imagen pública) | La tarjeta sin sus partes privadas. | Solo si una macro o un ajuste lo pide |

**Public Face** recoge lo que los demás personajes pueden ver o saber del personaje: su aspecto, sus modales, su papel, su reputación y sus relaciones conocidas. Excluye los secretos, los pensamientos, la historia privada y las instrucciones sobre cómo interpretar al personaje. Este campo nunca se envía como parte de la tarjeta. Un prompt lo lee solo donde insertas la macro `{{publicFace}}`, o `{{personaPublicFace}}` para tu persona. Consulta [Macros de prompt](../prompts/macros.md#identity-character-and-persona-macros). En un chat grupal Individual de Roleplay, **Others' Public Faces** lo envía en los turnos de los demás personajes. Consulta [Más ajustes de Individual](../chats/group-chats.md#more-individual-settings). Un agente con la fuente **Characters** o **Persona** en **Public Face** lee este campo en lugar de la tarjeta. Consulta [Otros ajustes](../agents/custom-agents.md#other-settings). Con **Send Public Faces** activado, Impersonate en Roleplay lee el campo en lugar de la tarjeta. Consulta [Ajustes de Impersonate](../chats/guided-and-impersonate.md#the-impersonate-settings). Para tu persona, **Send Public Face** (Enviar imagen pública) en un chat de Roleplay envía este campo en lugar del resto de la tarjeta de la persona. Consulta [Enviar solo tu imagen pública](choosing-your-persona.md#send-only-your-public-face).

**Apariencia** tiene dos pestañas, **Prosa** y **Etiquetas de imagen**. **Prosa** es el texto de apariencia en sí. **Etiquetas de imagen** contiene etiquetas breves para los prompts de imagen, como la palabra de activación de una LoRA (una palabra clave que activa un estilo de imagen personalizado). Escribir etiquetas marca **Usar para los prompts de imagen**, y un punto en la pestaña indica que están en uso. Mientras está marcado y hay etiquetas, los prompts de imagen las usan tal como están escritas, y la prosa se mantiene como contexto de fondo. Desmárcalo para conservar las etiquetas sin usarlas: los prompts de imagen vuelven entonces a **Prosa**. El prompt de avatar de IA también parte de las etiquetas. El narrador siempre ve el texto de **Prosa**. La pestaña **Imágenes** enlaza aquí con **Ir a Apariencia**. La pestaña tiene su propia varita. Consulta [Etiquetas de imagen con la varita](#image-tags-from-the-wand).

Debajo de las etiquetas, **Negative tags** enumera con qué no debe dibujarse nunca al personaje, como `bangs` para un personaje al que el pelo largo le sale siempre con flequillo en las imágenes. Comparten **Usar para los prompts de imagen**: escribirlas también lo marca. Si las etiquetas de arriba están vacías, los prompts de imagen siguen usando **Prosa**, además de las etiquetas negativas. Adónde van depende de la imagen:

- **NovelAI con sus prompts por personaje**: al negativo propio de este personaje, así los demás personajes conservan su flequillo.
- **Solo este personaje en la imagen** (una ilustración, un selfie, un avatar, un retrato del tracker): al prompt negativo de la imagen.
- **Varios personajes con otro modelo de imagen**: se dejan fuera del prompt negativo compartido, que afectaría a todos. El Illustrator sigue manteniendo esos rasgos fuera de la imagen.

Para el Illustrator siguen a **Attach Card Appearance**. Consulta [Agente Illustrator](../media/illustrator-agent.md).

La sección **Dialogue & Greetings** define cómo se abre un chat y cómo suena el personaje:

- **First Message**. El mensaje de apertura de un nuevo chat de Roleplay. Los chats de Conversation y de Game no empiezan con un saludo.
- **Alternate Greetings**. Mensajes de apertura adicionales. Cuando empiezas un chat de Roleplay puedes elegir cuál usar. Usa los controles de subir y bajar para reordenarlos y la X para quitar uno.
- **Example Dialogue**. Intercambios de muestra que enseñan la voz del personaje. Usa `<START>` para separar intercambios y `{{user}}` y `{{char}}` como marcadores de posición.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Los saludos y los mensajes de ejemplo pueden mostrar imágenes de la Gallery del personaje. Consulta [Reutilizar una imagen de galería en mensajes y saludos](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Cuando los saludos muestran imágenes de otros sitios web, **Save images locally** (Guardar imágenes localmente) conserva una copia en la Gallery. Consulta [Guardar imágenes web de los saludos](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

### Escribir un campo de la tarjeta con la varita

**Resumen**, **Descripción**, **Personalidad**, **Trasfondo**, **Apariencia** (sus dos pestañas), **Escenario**, **Faceta pública**, **Diálogo de ejemplo**, **Primer mensaje** y cada **Alternate Greeting** tienen encima del campo un botón de varita que solo muestra el icono. Su descripción emergente indica el campo que escribe.

Antes de empezar: configura una conexión de texto que funcione. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

1. Escribe en el campo las ideas que quieras conservar, como `smart, scientist, handsome`, o déjalo vacío.
2. Completa los demás campos de la tarjeta que quieras que la IA use como referencia. No necesitas guardar primero.
3. Haz clic en la varita del campo. Marinara pide entre 100 y 300 palabras para ese campo, usando tu texto como detalles de partida. Example Dialogue pide intercambios de ejemplo. **Primer mensaje** y cada **Alternate Greeting** piden un mensaje de apertura que deja tu respuesta en tus manos. **Faceta pública** no tiene un intervalo de palabras. Su varita reescribe el resto de la tarjeta sin las partes privadas, así que la longitud depende de tu tarjeta. En la pestaña **Etiquetas de imagen** de **Apariencia**, la varita convierte la apariencia de la tarjeta en una línea de etiquetas de imagen. Consulta [Etiquetas de imagen con la varita](#image-tags-from-the-wand).
4. Edita el resultado y luego haz clic en **Save**.

La varita usa tu conexión de texto predeterminada para agentes o, si no hay ninguna, tu conexión de texto predeterminada. Una conexión de respaldo de agentes configurada sigue aplicándose.

La varita solo reemplaza el campo elegido en tu borrador sin guardar. Si la generación falla, tu texto se queda. Si editas ese campo mientras esperas, o cambias a otra tarjeta, un resultado tardío no sobrescribe tu trabajo. No necesitas Professor Mari para usar la varita.

<a id="image-tags-from-the-wand"></a>

#### Etiquetas de imagen con la varita

La varita de la pestaña **Etiquetas de imagen** de **Apariencia** escribe las etiquetas a partir del texto de apariencia de tu tarjeta, principalmente del propio campo **Apariencia**. Marca **Usar para los prompts de imagen**.

- Las etiquetas que ya están en el cuadro y que el texto de apariencia no explica, como la palabra de activación de una LoRA, se conservan exactamente como las escribiste, al principio de la línea.
- Después vienen las etiquetas nuevas: `1girl`, `1boy` o `1other`, seguidas de los rasgos permanentes: cuerpo, cabello, ojos, piel, rostro y marcas. Si no se conserva ninguna etiqueta, la línea empieza con `1girl`, `1boy` o `1other`.
- Las etiquetas nuevas están en inglés, en minúsculas, con el estilo que los modelos de imagen conocen de Danbooru (un sitio de imágenes de anime cuyas etiquetas aprendieron muchos modelos), separadas por comas.
- Las etiquetas nuevas solo usan rasgos que tu tarjeta indique. Se omiten la ropa, las expresiones, las poses y los lugares, porque cambian de una escena a otra.

Las etiquetas vienen del modelo, no de una lista de etiquetas reales de Danbooru, así que alguna puede estar escrita de una forma que tu modelo de imagen no conozca. Revisa la línea y edítala antes de guardar.

## Añadir un avatar

Un avatar es la imagen que se muestra para el personaje en el chat y en tu biblioteca.

### Subir una imagen

1. Haz clic en la casilla del avatar en el encabezado del editor.
2. Elige un archivo de imagen. La nueva imagen aparece de inmediato.

Una vez que un personaje tiene un avatar, aparece una herramienta de recorte de avatar en la pestaña **Metadata**. Úsala para mover o ampliar la imagen dentro de su círculo, o para quitar el avatar.

### Generar un avatar con IA

Antes de empezar: añade una conexión de generación de imágenes. El botón de avatar con IA solo aparece cuando tienes una. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

1. Pasa el cursor sobre la casilla del avatar y haz clic en el botón de varita. Se abre la ventana **Generate Character Avatar** (Generar avatar de personaje).
2. Elige una **Image Generation Connection** (Conexión de generación de imágenes).
3. Revisa o edita el **Prompt del avatar**. Parte de las **Etiquetas de imagen** de **Apariencia** cuando **Usar para los prompts de imagen** está marcado y hay etiquetas. Si no, usa **Apariencia**, luego **Descripción** y luego **Personalidad**, el primero que tenga texto.
4. Si la tarjeta ya tiene un avatar, puedes marcar **Use current avatar as a reference** (Usar el avatar actual como referencia).
5. Haz clic en **Generate** (Generar). Para volver a intentarlo, haz clic en **Regenerate** (Regenerar).
6. Haz clic en **Use Avatar** (Usar avatar) cuando te guste el resultado.

El tamaño de la imagen viene del tamaño de imagen **Portraits** en los ajustes de generación de imágenes. De forma predeterminada es 1024 por 1024. Si **Expose media prompts before sending** (Mostrar los prompts de medios antes de enviarlos) está activado, aparece un paso de revisión del prompt antes de cada solicitud.

## Pestaña Voice

La pestaña **Voice** define cómo suena el personaje cuando Text to Speech (texto a voz) lo lee en voz alta.

- **Voice**. La voz de este personaje. Un cambio se guarda de inmediato, sin **Save**. Es el mismo ajuste que la fila del personaje en los ajustes de la tarea **Voice** de **Connections**. Deja el campo vacío para usar la voz predeterminada. Si una tarjeta con un nombre coincidente tiene una voz, como el original de una copia AU, el campo vacío muestra el nombre de esa voz, porque esta tarjeta también la usa.
- **Preview** (Probar). Reproduce una frase corta con esa voz. La frase dice el nombre del personaje, o el **Phonetic name** cuando hay uno definido.
- **Phonetic name**. Una escritura opcional que se usa solo para corregir la pronunciación. Forma parte de la tarjeta, así que haz clic en **Save** para conservarlo.

Si Text to Speech está desactivado, o todos los personajes comparten una sola voz, una nota breve reemplaza el campo **Voice**. Con una sola voz compartida, la nota ofrece **Use a voice per character** (Usar una voz por personaje). **Open Text to Speech settings** (Abrir los ajustes de Text to Speech) abre los ajustes de la tarea **Voice** en **Connections**. Consulta [Configuración de Text to Speech (TTS)](../media/tts-setup.md).

## Pestaña Advanced

La pestaña **Advanced** contiene controles de prompt. Déjalos vacíos para un personaje normal. Se aplican en los modos Conversation, Roleplay y Game. Un preset (ajuste guardado) de Conversation o Game cambia el prompt que los rodea, pero no desactiva las Post-History Instructions ni el Depth Prompt del personaje.

- **System Prompt**. Instrucciones específicas del personaje que se añaden a través del bloque de personaje del preset activo, el contexto de personaje de Conversation o la tarjeta de personaje de Game. No reemplaza el prompt de sistema principal del chat.
- **Post-History Instructions**. Texto colocado después del historial del chat, justo antes de que la IA escriba, como "Stay in character".
- **Depth Prompt**. Texto inyectado en el historial del chat. **Depth** es cuántos mensajes hacia atrás: 0 es justo después del último mensaje. El valor predeterminado es 4. **Role** es **System**, **User** o **Assistant**. El valor predeterminado es System.

La sección **Regex Scripts** contiene scripts de buscar y reemplazar para este único personaje. Consulta [Scripts de regex](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Usar un campo alternativo en chats seleccionados

Un campo alternativo da al mismo personaje otra descripción, apariencia, historia u otro detalle en los chats que elijas, mientras todos los demás conservan el original. Cada uno de los ocho campos de la tarjeta tiene **Add Alternative Field** (Añadir campo alternativo) debajo.

1. Haz clic en **Add Alternative Field** debajo del campo que quieras variar. Marinara copia el texto del campo en una nueva alternativa.
2. Opcional: haz clic en su título, como **Backstory alternative 1** (Alternativa 1 de Trasfondo), y escribe un nombre como `Young`. Los nombres admiten hasta 60 caracteres. Deja el nombre vacío para conservar el título numerado.
3. Edita la alternativa. Tiene su propia varita, que usa el texto de la alternativa como detalles de partida y no cambia el campo original.
4. Abre **Active in 0 chats** (Activo en 0 chats) y marca los chats que deben usarla. Solo aparecen los chats que incluyen a este personaje.
5. Haz clic en **Save**.

También puedes elegir desde dentro de un chat. Abre **Chat Settings** (Ajustes del chat) y despliega **Card Field Alternatives** (Alternativas de campos de la tarjeta). Muestra la persona del chat y cada personaje del chat que tenga alternativas, con un menú por campo. Elige **Original** o una alternativa por su nombre. La tarjeta se guarda de inmediato, y la elección se aplica desde la siguiente respuesta. La sección está oculta cuando nada en el chat tiene alternativas.

Reglas:

- Un chat solo puede usar una alternativa por campo. Marcar un chat en otra alternativa, o elegir otra en Chat Settings, lo traslada allí.
- Sin chats marcados, la alternativa queda inactiva para más adelante.
- Una alternativa vacía borra ese campo en sus chats.
- Una alternativa de **Apariencia** tiene sus propias pestañas **Prosa** y **Etiquetas de imagen**, con sus propias **Negative tags**. En sus chats, sus etiquetas y etiquetas negativas reemplazan las de la tarjeta. Con las etiquetas vacías o desactivadas, los prompts de imagen usan la prosa de la alternativa, nunca las etiquetas de la tarjeta. Una alternativa nueva también copia las etiquetas de la tarjeta. Su pestaña **Etiquetas de imagen** tiene su propia varita, que lee la prosa y las etiquetas de la alternativa.
- Las sustituciones de escenario y de apariencia para imágenes específicas del chat siguen teniendo prioridad.
- Las alternativas de **Summary** siguen siendo metadatos y no se envían a la IA.
- Si el personaje sale de un chat, su asignación se pausa y se reanuda cuando vuelves a añadir al personaje.
- La exportación, la importación y la duplicación de tarjetas, y la conversión entre personajes y personas, conservan el texto alternativo, pero borran las marcas de chats. Las copias de seguridad del perfil completo conservan las marcas.

Para quitar una alternativa, haz clic en su botón de papelera, confirma con **Delete** (Eliminar) y luego haz clic en **Save**. Sus chats vuelven al campo original. Eliminar una alternativa nunca elimina el campo original.

<a id="dress-a-character-with-the-wardrobe"></a>

## Vestir a un personaje con el vestuario

**Wardrobe** (Vestuario) está justo debajo de **Appearance** en la pestaña **Card**. Guarda aspectos que un chat puede usar sin copiar toda la apariencia:

- Un **atuendo** se añade a Appearance. En los chats que lo llevan puesto, la IA lee Appearance seguido de `Outfit (name): …`.
- Una **transformación** reemplaza Appearance, por ejemplo una forma de hombre lobo, un aumento de poder o un disfraz. La IA lee `Form (name): …` en lugar de Appearance, y el atuendo predeterminado también se quita. Un atuendo elegido en el chat puede seguir llevándose encima.

Un elemento sin prosa también cuenta. La IA lee su descripción, o sus etiquetas de imagen marcadas si no tiene descripción, por ejemplo `Outfit (Pyjamas): striped flannel pyjamas`, o `Current outfit: name` si no tiene ninguna de esas cosas. Una transformación sin prosa no reemplaza Appearance: se conservan la apariencia de la tarjeta y el atuendo predeterminado, con la línea de la transformación después. Un aspecto que solo tiene un nombre y una carpeta de sprites no se pierde.

Nada cambia hasta que un chat elige uno, así que el uso normal sigue igual. La única excepción es el **atuendo predeterminado**, que se explica más abajo.

1. Haz clic en **Add outfit** (Añadir atuendo) o **Add transformation** (Añadir transformación).
2. Opcional: haz clic en su título, como **Outfit 1** (Atuendo 1), y escribe un nombre como `Pyjamas`. Los nombres admiten hasta 60 caracteres.
3. Opcional: escribe una **Description** de una línea, como `white terry bathrobe`, de hasta 120 caracteres. Aparece debajo del menú del elemento en **Chat Settings › Wardrobe** (Ajustes del chat › Vestuario), y Character Tracker la lee para elegir el elemento. La historia la recibe en el recordatorio breve `<current_wardrobe>` mientras el elemento está puesto, o cuando una etiqueta de palabra clave lo trae a colación (consulta **Keyword tags**, Etiquetas de palabras clave, más abajo).
4. Escribe su aspecto en la pestaña **Prose** (Prosa), o anota unas palabras y deja que la varita lo termine (consulta **Termina un elemento con la varita** más abajo). Puedes cambiar entre **Outfit** y **Transformation** (Transformación) en cualquier momento. El **?** junto al selector explica ambos tipos.
5. Opcional: abre **Image tags** y añade etiquetas y **Negative tags** para los prompts de imagen, como en Appearance.
6. Opcional: elige una carpeta de sprites en **Sprites**, como una carpeta `Pyjamas`. El menú enumera carpetas de expresiones y de cuerpo completo; una carpeta de rostros y una de cuerpo completo con el mismo nombre son una sola opción, y una carpeta que solo tiene un tipo lo indica, como `Beach (full-body only)`. Crea las carpetas en la pestaña **Images**, dentro de **Sprites**.
7. Opcional: abre **Images** y haz clic en **Add image** (Añadir imagen) para añadir hasta cuatro imágenes del aspecto, cada una con su leyenda, o en **Generate with AI** (Generar con IA) para dibujar una (consulta **Genera una imagen de un elemento** más abajo).
8. Opcional: en **Tags**, escribe etiquetas como `date, sportswear` y pulsa Enter o haz clic en **Add**. La lista debajo del campo sugiere etiquetas de los otros elementos de la tarjeta. Haz clic en una etiqueta para convertirla en una **palabra clave**: se ilumina y muestra una llave. Consulta **Keyword tags** más abajo.
9. Opcional, solo para atuendos: haz clic en la estrella junto al botón de eliminar para convertirlo en el **atuendo predeterminado** de la tarjeta. Solo un atuendo puede ser el predeterminado; marcar otro con la estrella cambia la elección.
10. Haz clic en **Save**.

**Termina un elemento con la varita**. La varita al final de la fila de **Prose** e **Image tags** reescribe solo el elemento abierto. Crea primero un elemento, anota un nombre de borrador, como `outfit a for beach`, y una línea de prosa, y haz clic en la varita. En **Prose**, escribe el nombre, **Description** y la prosa a partir del contenido que ya tiene el elemento, con **Description** y **Appearance** de la tarjeta como referencia. Para un atuendo, solo describe lo que el personaje lleva puesto o consigo. Para una transformación, describe todo el aspecto nuevo. Conserva los nombres que ya parecen definitivos, como `Beach bikini set`, y reemplaza los provisionales. En **Image tags**, escribe las etiquetas del elemento. Para un atuendo, escribe las de la ropa, pues las de la tarjeta ya describen el cuerpo. Para una transformación, escribe las de todo el aspecto, que sustituyen las de la tarjeta. Las etiquetas que ya estaban y que el texto del elemento no explica, como un activador de LoRA, siguen primero. **Negative tags** quedan igual. Usa la misma conexión que la varita de la tarjeta (consulta [Escribe un campo de la tarjeta con la varita](#write-a-card-field-with-the-wand)) y solo cambia el borrador sin guardar. Si editas esos campos mientras trabaja o cambias de tarjeta, el resultado que llega después no sobrescribe tu trabajo.

**Genera una imagen de un elemento**. En **Images** del elemento, haz clic en **Generate with AI**. Se abre el generador de avatares con un encuadre de pies a cabeza para que se vea el atuendo completo. Rellena el prompt como lo enviaría un chat con solo ese elemento puesto. Para un atuendo, usa **Appearance** seguida del atuendo. Para una transformación, usa solo la transformación. Si la tarjeta usa etiquetas de imagen, el prompt las usa junto con sus etiquetas negativas. Se ofrece el avatar de la tarjeta como referencia del parecido. Haz clic en **Add to Pictures** (Añadir a las imágenes) para agregar el resultado a las imágenes del elemento. Ahí puedes ponerle una leyenda o marcar **Avatar while worn**.

**El atuendo predeterminado** es lo que lleva el personaje en un chat que no elige ningún atuendo, como su ropa habitual. Funciona como un atuendo elegido: la IA lo lee después de Appearance, y se aplican sus etiquetas de imagen, su carpeta de sprites y sus imágenes de referencia. Sin embargo, no insiste en él: un atuendo elegido también se repite a la IA después del historial del chat para que el narrador no lo pierda de vista, y el predeterminado no, para que la historia pueda cambiar la ropa libremente. Elegir otro atuendo en un chat lo reemplaza; volver a elegir **Default (name)** (Predeterminado: nombre) lo recupera. **None** (Ninguno) quita el atuendo por completo, incluido el predeterminado, para que el chat lea la apariencia de la tarjeta tal como está escrita. Una transformación con prosa que se lleva puesta también quita el predeterminado, porque trae su propio aspecto, con ropa o sin ella. El menú también enumera el atuendo predeterminado con su propio nombre: elegirlo ahí lo pone como un atuendo elegido explícitamente, con recordatorio incluido, y permanece puesto bajo cualquier transformación.

**Keyword tags** traen a colación atuendos y transformaciones que el personaje tiene pero no lleva puestos, cuando la historia se acerca a ellos. Cuando uno de los dos últimos mensajes nombra una palabra clave (como palabra completa, sin distinguir mayúsculas de minúsculas), la nota `<current_wardrobe>` enumera ese elemento con su descripción, por ejemplo `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` o `Forms Miyu can take that fit the scene, to use only if the story calls for one`. Enumera como máximo tres elementos por personaje en cada turno; cuando coinciden más, como varios atuendos `casual`, se van alternando. Los elementos que ya se llevan puestos nunca se enumeran, y las etiquetas en sí nunca llegan a la IA.

Para elegir lo que lleva un personaje en un chat, abre **Chat Settings** y despliega **Wardrobe**. Cada personaje y la persona que tengan elementos de vestuario reciben un menú **Outfit**, y un menú **Form** (Forma) cuando la tarjeta tiene una transformación. Elige **None** para quitar el atuendo, u **Original** para quitar la transformación. Cuando la tarjeta tiene un atuendo predeterminado, el menú también ofrece **Default (name)**, que es lo que lleva un chat hasta que eliges otra cosa, y enumera el mismo atuendo por su nombre para elegirlo explícitamente. Mientras está elegida una transformación con prosa, el menú empieza en **None**, porque la transformación quita el atuendo predeterminado sin recordatorio. Cada menú borra solo su propia elección, de modo que la tarjeta vuelve a lo escrito cuando se borran ambas. La elección se guarda en el chat, no en la tarjeta, y se aplica desde la siguiente respuesta.

Character Tracker puede cambiar el atuendo y la forma por ti. Activa **Change outfits and forms from the story** (Cambiar los atuendos y las formas según la historia) en sus ajustes de **Wardrobe**. Cuando una respuesta hace que un personaje se cambie de ropa o se transforme, el tracker elige el atuendo o la forma correspondiente de su vestuario, y una nota breve te dice qué cambió. También puede quitar un atuendo cuando la ropa no corresponde a ninguno (una bata después de una ducha): entonces el personaje lleva lo que el tracker escribe en su campo **Outfit**, también sin el atuendo predeterminado. Nombrar el atuendo predeterminado lo vuelve a poner sin recordatorio o, sobre una transformación con prosa, lo pone como una elección explícita. Terminar una transformación recupera la forma original. Para que también cambien el atuendo y la forma de tu persona, activa el mismo ajuste en **Persona Stats**. Si la persona también es uno de los personajes del chat, los cambios quedan a cargo de Character Tracker. Un nombre que no corresponde a ningún elemento deja la elección como está. Bloquea el campo **Outfit** de un personaje en el tracker para conservar su atuendo, o su campo **Appearance** para conservar su forma. El narrador ve el atuendo nuevo desde la siguiente respuesta. Un swipe o una respuesta regenerada no deshace el cambio; vuelve a elegir el atuendo en **Wardrobe** si quieres recuperarlo.

Cómo lo usan los prompts de imagen:

- Cuando la tarjeta usa **Image tags**, las etiquetas marcadas de un atuendo van después. Si no tiene etiquetas marcadas, se añade su prosa. Sus **Negative tags** se añaden a las de la tarjeta.
- Las etiquetas marcadas y las etiquetas negativas de una transformación reemplazan las de la tarjeta. Sin ellas, los prompts de imagen usan la prosa de la transformación, nunca las etiquetas de la tarjeta. Una transformación sin prosa ni etiquetas marcadas conserva las etiquetas de la tarjeta.
- Lo que describe la escena, incluida la línea de atuendo de Character Tracker, sigue teniendo prioridad sobre el vestuario.

Cómo lo usan los sprites: mientras un chat lleva puesto un elemento con una carpeta de sprites, el chat muestra los sprites de esa carpeta y los de la carpeta del otro tipo (expresiones o cuerpo completo) con el mismo nombre, en cuanto se pone el elemento. **Expression Engine** también elige entre ellos. Para un atuendo, una expresión que falte en la carpeta se toma de tus sprites sin carpeta o, si no hay, de otra carpeta. Una transformación muestra solo los sprites de su propia carpeta; solo cuando no tiene rostros, o no tiene sprites de cuerpo completo, se toman del resto. Con una transformación y un atuendo puestos a la vez, tiene prioridad la carpeta de la transformación. Una carpeta eliminada cuenta como si no hubiera ninguna. Un avatar 2D creado con sprites sigue la misma carpeta, y una configuración guardada de PNGTuber muestra la versión de cada rostro de esa carpeta cuando existe.

Cómo lo usa el narrador: en un chat donde se lleva algo puesto, el prompt termina con una nota breve `<current_wardrobe>` después del historial del chat. Presenta cada transformación y atuendo puestos en una línea breve, su descripción o el principio de su prosa si no tiene descripción (como `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), para los personajes y la persona, y dice que una forma cambia la apariencia del personaje y un atuendo reemplaza su ropa. El aspecto completo sigue en Appearance. Después van los elementos que traen a colación las **Keyword tags**. Los chats que no llevan nada puesto y no coinciden con ninguna palabra clave no la reciben. Para colocar la nota en otro lugar en Roleplay, añade un marcador **Current Wardrobe** (Vestuario actual) a tu [preset](../prompts/presets.md) y arrástralo allí; oculta el marcador para omitir la nota.

Mientras un elemento no está puesto, su carpeta queda fuera de las elecciones simples de Expression Engine: un `neutral` simple muestra tu `neutral` sin carpeta, no el `neutral_white` del atuendo. El motor sigue viendo esos sprites y puede elegir uno por su nombre completo, y una expresión que solo tenga esa carpeta se sigue usando. Las carpetas que no están vinculadas a ningún elemento funcionan como antes. En **Images › Sprites** (Imágenes › Sprites), una carpeta vinculada muestra una insignia como **Outfit · White Raven** (Atuendo · White Raven); haz clic en ella para abrir ese elemento en Wardrobe. En el elemento, **Show White Raven in Sprites** (Mostrar White Raven en Sprites), debajo del selector de carpetas, abre la carpeta.

Cómo lo usan las imágenes de referencia: con **Send Avatar References** (Enviar referencias de avatar) activado, Illustrator, las selfies y los clips (salvo los que empiezan desde el avatar) envían las imágenes de referencia de un atuendo puesto después del avatar o la Character Sheet, y la primera imagen de referencia de una transformación puesta en lugar de estos. Una imagen con **Reference for image generation** (Referencia para la generación de imágenes) desactivado nunca se envía (consulta más abajo). Para Illustrator siguen **Reference pictures go to** (Enviar imágenes de referencia a), para que su escritor de prompts también pueda verlas (consulta [Illustrator](../media/illustrator-agent.md)); las selfies siempre las envían al modelo de imágenes, como el avatar. La imagen propia de cada personaje va primero; las de atuendos ocupan los lugares que quedan. Un servicio de imágenes que empieza la imagen a partir de su primera referencia, como Stability AI, recibe solo la primera imagen de referencia de una transformación. Un clip cuyo primer fotograma es el avatar no envía imágenes de vestuario: empieza desde el avatar, o desde un sprite si no tiene avatar. Regenerar una imagen envía las mismas imágenes de nuevo, hasta donde las acepte la conexión con la que regeneras: una que empieza desde su primera referencia recibe solo las imágenes de transformación. Las tarjetas exportadas llevan las imágenes. En NovelAI V5, marca **Only the outfit** (Solo el atuendo) debajo de una imagen de atuendo cuando otra persona lleva la ropa: NovelAI toma entonces la ropa y no el rostro de esa persona (consulta [Proveedores de imágenes](../media/image-providers.md)).

**Una imagen como avatar**: abre **Images** de un atuendo o una transformación. También puedes hacer clic en la imagen redonda de la fila del elemento, que las abre. Debajo de una imagen, marca **Avatar while worn** (Avatar mientras se lleva puesto). Para encuadrarla como un avatar, haz clic en **Adjust crop** (Ajustar recorte). En un chat que lleva puesto el elemento, esa imagen reemplaza el avatar del personaje o de la persona. Aparece junto a los mensajes (también los anteriores), en la cabecera del chat y en los retratos del tracker. La tarjeta conserva su propio avatar: la biblioteca muestra el normal, y cada uno de los demás chats sigue sus propias elecciones de vestuario. Una transformación puesta decide. Muestra su propia imagen marcada, o el avatar normal si no tiene ninguna, incluso cuando el atuendo que lleva debajo sí tiene una. Algunas cosas siguen teniendo prioridad. Los sprites de expresión la tienen donde reemplazan avatares: **Expression Avatars** (Avatares de expresión) y **Use expression sprites for tracker portraits** (Usar sprites de expresión en los retratos de los trackers). También un retrato de escena fijado en el tracker. La lista de chats y las notificaciones conservan el avatar normal.

**Avatar o referencia, por imagen**: cada imagen también tiene **Reference for image generation**, activado de forma predeterminada. Desmárcalo para una imagen que solo deba ser el avatar: entonces nunca va a la generación de imágenes. Son dos ajustes independientes, así que un retrato limpio puede ser el avatar y una hoja de personaje con varias vistas, la referencia. Para una transformación, su primera imagen que sea una referencia es la que reemplaza el avatar o la Character Sheet en la generación de imágenes.

Cómo se usan las etiquetas: identifican los elementos para ti y para los agentes (no cambian el orden), y nunca se envían a la IA ni a los prompts de imagen. Un elemento contraído muestra sus etiquetas debajo del nombre. Un elemento admite hasta 20 etiquetas de hasta 40 caracteres; una etiqueta que solo difiere en mayúsculas de otra que ya está se descarta. Los paquetes de agentes pueden enumerar elementos con sus etiquetas y elegir uno por etiqueta, como un atuendo etiquetado `date`, y pueden cambiar las etiquetas de un elemento sin tocar el resto de la tarjeta. **Professor Mari** también puede leerlas y escribirlas.

Los presets pueden colocar el atuendo por separado con `{{outfit}}` y `{{personaOutfit}}`. Están vacías cuando no se lleva nada puesto. Appearance ya incluye el atuendo, así que la mayoría de los presets no necesita ninguna.

Para quitar un elemento, haz clic en su botón de papelera, confirma con **Delete** y luego haz clic en **Save**. Los chats que lo habían elegido dejan de llevarlo; su otra elección se conserva.

<a id="version-history"></a>

## Historial de versiones

Mientras **Control de versiones automático** está activado, cada guardado puede añadir una instantánea a **Historial de versiones** en la pestaña **Metadatos**. Hasta entonces, el panel dice `Previous card states will appear here after the next edit.` Un contador muestra cuántas instantáneas hay guardadas. Actualizar el personaje desde una tarjeta más reciente siempre guarda primero una instantánea, incluso con el interruptor desactivado. Consulta [Actualizar un personaje que ya tienes](import-export.md#update-a-character-you-already-have).

Para comparar una versión guardada con tu tarjeta actual:

1. Abre la pestaña **Metadata**.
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

En un chat de Roleplay, un agente opcional puede sugerir pequeñas ediciones a los campos de la tarjeta según la escena. Se abre una ventana **Review Character Card Updates** (Revisar actualizaciones de la tarjeta de personaje) para que decidas qué conservar. Para cada edición propuesta:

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
- [Importar y exportar tarjetas de personaje](import-export.md)
- [Organizar tu biblioteca de personajes](library-organization.md)
