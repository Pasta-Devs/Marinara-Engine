# Editor de presets y gestor de prompts

Un preset (ajuste guardado) es un plano guardado del prompt, el texto que Marinara envía al modelo en cada respuesta. Decide qué entra y en qué orden: tus instrucciones, la tarjeta de personaje, tu persona, el historial del chat, las entradas de lorebook (libro de trasfondo) y más. Usa el **Preset Editor** (Editor de presets) para construir uno y después asígnalo a un chat.

Los presets construyen el prompt en los chats de **Roleplay**. Los chats de **Conversation** y **Game** usan en su lugar un solo cuadro de prompt (consulta [Chats de Conversation y Game](#conversation-and-game-chats)). Los presets no necesitan una API key (clave de API), pero aún necesitas una cuenta que funcione para enviar el prompt. Consulta [Conectar con un proveedor de IA](../connections/connecting-to-a-provider.md).

## Asignar un preset a un chat

Un preset no hace nada hasta que un chat lo usa. En un chat de **Roleplay**, puedes asignar un preset en cualquiera de estos dos lugares. Para crear tu propio preset, consulta [Crear un preset](#create-a-preset).

Desde el panel **Presets**:

1. Abre el chat.
2. En el panel **Presets**, busca la fila de un preset. En una computadora, pasa el cursor sobre la fila para mostrar sus botones.
3. Haz clic en el botón de chat con un signo más (**Add … to the active chat**, Agregar al chat activo). Una marca indica que el preset está en uso. Haz clic en la marca para quitar la asignación.

Desde **Chat Settings** (Ajustes del chat):

1. Abre el chat y luego **Chat Settings**.
2. Busca **Prompt Preset** (Preset de prompt) y elige un preset en el menú desplegable.

Si el preset tiene variables, se abre la ventana **Configure Preset Variables** (Configurar variables del preset). Consulta [Variables de preset](preset-variables.md). Cambiar de preset borra las opciones de variables anteriores.

<a id="create-a-preset"></a>

## Crear un preset

1. Abre el panel **Presets** desde la barra superior.
2. Haz clic en **Add** (Añadir; el icono de más). Se abre la ventana **Create preset** (Crear preset).
3. Escribe un **Name** (Nombre). Es obligatorio. Agrega una **Description** (Descripción) si quieres.
4. Haz clic en **Create** (Crear). El preset se abre en el **Preset Editor**.
5. Arma el prompt en la pestaña **Sections** (Secciones).
6. Si cambiaste algo en las otras pestañas, haz clic en **Save** (Guardar) en la esquina superior derecha.

La pestaña **Sections** (Secciones) guarda por su cuenta: las secciones, los grupos y las variables se guardan mientras los editas. En las otras pestañas, haz clic en **Save** después de un cambio. **Revert** (Revertir) vuelve a la última versión guardada. Si sales del editor con ediciones sin guardar, Marinara las guarda.

Para exportar un preset, haz clic en **More** (Más; los tres puntos) en la barra superior y luego en **Export preset** (Exportar el preset). Marinara te pide guardar primero si tienes ediciones sin guardar. Para borrarlo, haz clic en **More** y luego en **Delete preset** (Eliminar preset).

## El panel Presets

El panel tiene cuatro pestañas: **Prompts**, **Regexes**, **Tools** (Herramientas) y **Profiles** (Perfiles). Cada pestaña tiene la misma fila de botones arriba y un campo de búsqueda. En **Prompts**, usa **Add** para crear un preset, o **Import / Export** (Importar / Exportar) para cargar un archivo `.json` o `.zip` o guardar presets como archivos. Para mover, exportar o eliminar varios a la vez, haz clic en **More actions** (Más acciones; los tres puntos junto al campo de búsqueda) y luego en **Select presets** (Seleccionar presets). **Select all** (Seleccionar todo) marca todos los presets que muestra la búsqueda. La pestaña **Regexes** contiene tus scripts regex. Consulta [Scripts regex](../extending/regex-scripts.md#manage-your-scripts). La pestaña **Tools** contiene tus herramientas personalizadas. Consulta [Herramientas personalizadas](../extending/custom-tools.md). La pestaña **Profiles** contiene tus perfiles de ajustes de chat. Consulta [Perfiles de ajustes](../chats/settings-profiles.md#the-profiles-tab).

- **Search presets** (Buscar presets) filtra la lista.
- El menú de orden ofrece **Manual order** (Orden manual), **A-Z**, **Z-A**, **Newest** , **Oldest**, **Most tokens** (Más tokens) y **Fewest tokens** (Menos tokens). El tamaño corresponde al texto propio de las secciones activadas, es decir, las instrucciones que el preset envía siempre. Las secciones de marcador, como el personaje, el lorebook y el historial del chat, se rellenan por chat y no cuentan. Cada fila muestra la estimación. Con **Manual order**, arrastra una fila, o pulsa <kbd>Alt</kbd>+<kbd>Up</kbd> o <kbd>Alt</kbd>+<kbd>Down</kbd> en una fila con el foco. En una pantalla táctil, mantén pulsada una fila para tomarla.
- **New Folder** agrupa presets. Arrastra un preset sobre una carpeta, y haz doble clic o doble toque en una carpeta para cambiarle el nombre. Las carpetas pueden contener carpetas: consulta [Carpetas dentro de carpetas](../characters/library-organization.md#folders-inside-folders).

Cada fila muestra el nombre, el formato de envoltura, el número de secciones y el autor. Una insignia **DEFAULT** marca el predeterminado con estrella. Haz clic en una fila para abrirla.

### Hacer flotar el panel Presets (computadora)

Haz clic en **Float Presets** (Hacer flotar Presets) en la cabecera del panel, el botón de imagen en imagen, o tira con firmeza de la cabecera, para abrir el panel en su propia ventana junto a tu trabajo. Si lo ensanchas, la lista de cada pestaña muestra sus filas en dos columnas, y en tres en una ventana muy ancha. Mover, acoplar y cerrar funcionan como en Settings: consulta [Hacer flotar un panel junto a tu trabajo](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Las pestañas del Preset Editor

| Pestaña | Qué contiene |
| --- | --- |
| **Overview** (Resumen) | Nombre, autor, descripción, imagen y formato de envoltura. |
| **Parameters** (Parámetros) | Los ajustes de generación iniciales. Consulta [Parámetros de generación](generation-parameters.md). |
| **Sections** | La estructura del prompt, construida a partir de bloques y marcadores. |
| **Prompts** | Los prompts de modo de los chats de Conversation y Game. |
| **Regex** | Los scripts de regex vinculados a este preset y el **Scoped regex default** (Valor predeterminado de los regex limitados). Consulta [Scripts de regex](../extending/regex-scripts.md). |

### Pestaña Overview

- **Name** es el título en el panel **Presets**.
- **Description** es un resumen corto.
- **Wrap Format** (Formato de envoltura) controla cómo se formatean las secciones (consulta [Formatos de envoltura](#wrap-formats)).
- **Author** (Autor) es un nombre de creador opcional, útil cuando compartes un preset.

Dos tarjetas de solo lectura muestran los recuentos de **Sections** y **Groups** (Grupos).

### Pestaña Prompts

- **Conversation Mode** (Modo Conversation) es un cuadro de texto para el prompt de Conversation de este preset. Déjalo vacío para usar el prompt integrado.
- **Roleplay Mode** (Modo Roleplay) no se edita aquí. Roleplay usa el prompt ensamblado a partir de tus **Sections**.
- **Game Mode** (Modo Game) es un cuadro de texto para el prompt de Game de este preset. Déjalo vacío para usar el prompt integrado.

<a id="game-story-settings"></a>

#### Ajustes de historia de la partida

Un preset puede incluir un estilo de historia, un nivel de violencia y límites de contenido para Game Mode, para que no tengas que configurarlos en cada partida. Consulta [Estilo de historia, violencia y límites de contenido](../game/story-settings.md#story-style-violence-and-content-boundaries).

1. En la pestaña **Prompts**, bajo **Game story settings** (Ajustes de historia de la partida), activa **Bring story settings to games that use this preset** (Aplicar los ajustes de historia a las partidas que usen este preset).
2. Elige un **Story style** (Estilo de historia) y un nivel de **Violence** (Violencia). **Follow rating** (Seguir la clasificación) mantiene la violencia de cada partida en el valor predeterminado de su clasificación.
3. Opcional: escribe **Content boundaries** (Límites de contenido), uno por línea.
4. Haz clic en **Save**.

Cuando eliges el preset para una partida, en el asistente de configuración o en **Chat Settings → Prompt Preset** (Ajustes del chat → Preset de prompt), la partida adopta el estilo de historia y la violencia del preset. Los límites del preset se añaden a los que ya tiene la partida, así que no se elimina ninguno de sus propios límites. Las ediciones posteriores del preset no cambian las partidas que ya lo eligieron. El ajuste se conserva al duplicar, exportar o importar el preset.

<a id="edit-marinaras-universal-preset"></a>

## Editar Marinara's Universal Preset

El **Marinara's Universal Preset** es el preset integrado, marcado con **Built-in** (Integrado) en el panel **Presets**. Ábrelo y edítalo como cualquier otro preset. Tus ediciones se conservan cuando actualizas Marinara.

Para deshacer tus ediciones, vuelve a poner la versión integrada:

1. Abre el preset y haz clic en **More** (los tres puntos) en la barra superior. Cuando el preset difiere de la versión integrada, el menú tiene **Restore defaults** (Restaurar valores predeterminados).
2. Haz clic en **Restore defaults** y luego otra vez en **Restore defaults** para confirmar. Tus ediciones guardadas y sin guardar del preset se reemplazan.

Borrar el preset desde el panel **Presets** también restaura sus valores predeterminados en lugar de quitarlo, así que los chats que lo usan lo conservan.

Cuando una actualización trae una versión nueva del preset, Marinara la aplica solo si no has editado el preset. Si lo has editado, tus ediciones se conservan, y **Restore defaults** sustituye tu preset por la versión nueva.

El preset aporta el texto del prompt, pero ningún parámetro de generación, así que su pestaña **Parameters** no tiene ajustes. Sus ajustes antiguos guardados de muestreo, razonamiento, formato y tokens se ignoran, y en su lugar se aplican los ajustes de tu modelo, las sustituciones del chat y los valores predeterminados de la app.

<a id="sections-and-markers"></a>

## Secciones y marcadores

La pestaña **Sections** es donde construyes el prompt. Las secciones se ensamblan de arriba hacia abajo.

1. Haz clic en **Add Section** (Agregar sección).
2. Elige **Prompt Block** (Bloque de prompt), un marcador o una sección de agente. La lista está agrupada según lo que inserta cada sección, y el cuadro de búsqueda encuentra una por su nombre o descripción. **In preset** (En el preset) muestra lo que el preset ya tiene.

Un **Prompt Block** es texto que escribes tú: instrucciones de sistema, reglas de tono, cualquier cosa que quieras en cada prompt. Un marcador no tiene texto propio. Marinara lo rellena con contenido en vivo del chat cuando envía el prompt.

| Marcador | Qué inserta |
| --- | --- |
| **Character Info** | Los detalles de la tarjeta de personaje activa. |
| **Persona** | Los detalles de tu persona activa. |
| **Chat History** | Los mensajes del chat. |
| **Recent History** (Historial reciente) | Los mensajes más nuevos del chat, tomados de **Chat History**. Consulta [Dividir el historial con Recent History](#split-the-history-with-recent-history). |
| **Chat Summary** | El resumen compilado del chat. |
| **Older Summaries** (Resúmenes antiguos) | Los resúmenes antiguos que **Semantic retrieval** recupera para una respuesta, tomados de **Chat Summary**. Consulta [Mover los resúmenes recuperados con Older Summaries](#move-recalled-summaries-with-older-summaries). |
| **Dialogue Examples** | El diálogo de ejemplo del personaje. |
| **Lorebook Marker (All)** | Todas las entradas de lorebook activas. |
| **Lorebook Marker (Before)** | Las entradas de lorebook configuradas para ir antes. |
| **Lorebook Marker (After)** | Las entradas de lorebook configuradas para ir después. |
| **Memory Recall** | Las memorias que [Memory Recall](../agents/memory.md) encuentra para cada respuesta. Sin este marcador, van justo antes del historial del chat. |

La fila de un marcador muestra una insignia **MARKER**. No puedes escribir en la mayoría de los marcadores. Usa **Lorebook Marker (All)** salvo que quieras separar las entradas de lorebook en antes y después.

Cinco marcadores menos comunes:

- **Current Scene Summary** y **Recalled Scenes** colocan los resúmenes que crea Advanced Memory Recall. Sin un marcador **Recalled Scenes**, aparecen antes del historial del chat. Consulta [Advanced Memory Recall](../agents/advanced-memory.md#preset-placement).
- **Others' Public Faces** (Imágenes públicas de los demás) coloca las imágenes públicas de los demás personajes en un chat grupal de Roleplay en modo Individual con **Others' Public Faces** activado. Ponlo junto a **Character Info** o **Persona** para mantener juntas las descripciones de los personajes. Sin este marcador, o con el marcador oculto, van justo después del primer mensaje de sistema. Consulta [Chats grupales y conversaciones grupales](../chats/group-chats.md).
- **Current Wardrobe** (Vestuario actual) coloca la nota que indica lo que lleva puesto cada personaje en este chat. Sin este marcador, va justo después del historial del chat. Oculta el marcador para omitir la nota. Consulta [Crear y editar personajes](../characters/creating-and-editing-characters.md).
- **ID Macro Cards** coloca las tarjetas de personaje que traes a un prompt escribiendo el ID de la tarjeta de un personaje entre llaves dobles. Sin este marcador, van en el lugar predeterminado. Consulta [Macros de prompt](macros.md).

Sin un marcador **Dialogue Examples** activado, el diálogo de ejemplo no vacío se agrega a **Character Info** después del escenario, en el formato de envoltura del preset. Agrega el marcador para elegir la ubicación. Marinara nunca lo incluye dos veces.

Si tu chat tiene lorebooks activos pero el preset no tiene ningún marcador de lorebook, un aviso dice: "Add a lorebook marker when this preset should receive active lorebook entries." Agrega uno para que las entradas lleguen al modelo. Consulta [Introducción a los lorebooks](../lorebooks/overview.md).

Si tienes agentes personalizados con "inject as section" activado, el menú de agregar muestra **Agent Sections** (Secciones de agente). Cada una inserta la última salida de ese agente, y puedes agregar tus propias instrucciones alrededor.

### Editar una sección

1. Haz clic en el nombre o en la flecha de una sección para expandirla.
2. Cambia su **Name** o su rol (**System**, **User** o **Assistant**).
3. En un **Prompt Block**, edita el texto. Admite [macros](macros.md).

Cada cambio se guarda por su cuenta.

Los controles de la fila:

- **Duplicate** (Duplicar) copia la sección.
- El icono de ojo la activa o la desactiva.
- **Delete** (Borrar) la elimina.
- Para reordenar, arrastra el tirador, usa las flechas hacia arriba y hacia abajo, o mantén pulsado en una pantalla táctil.

### Grupos

Un grupo envuelve varias secciones en un contenedor.

1. En la pestaña **Sections**, haz clic en **Groups** y luego en **New Group** (Nuevo grupo).
2. Haz clic en el nombre del grupo para cambiarlo.
3. Expande una sección y elige el grupo en su menú desplegable **Group**.

Con **XML**, un grupo se convierte en una etiqueta padre. Con **Markdown**, se convierte en un encabezado. Las secciones de un mismo grupo que no están una junto a otra reciben cada una su propia etiqueta o encabezado. Borrar un grupo no borra sus secciones. Las secciones se conservan, pero ya no pertenecen a ningún grupo.

### Posición y profundidad

Cada sección tiene un ajuste **Position** (Posición) en su editor.

- **Ordered (in sequence)** (Ordenado: en secuencia) coloca la sección donde está en la lista. Esta es la opción normal.
- **Depth (from end of chat)** (Profundidad: desde el final del chat) la coloca un número fijo de mensajes hacia arriba desde el final del chat, según el número **Depth** (Profundidad). Una profundidad de 0 va después del último mensaje. Úsalo para recordatorios que el modelo debe ver cerca de los mensajes más nuevos.

<a id="wrap-formats"></a>

## Formatos de envoltura

**Wrap Format**, en la pestaña **Overview**, fija cómo se envuelve cada sección.

| Formato | Resultado |
| --- | --- |
| **XML** | Cada sección va dentro de etiquetas. Los grupos se convierten en etiquetas padre. Este es el predeterminado. |
| **Markdown** | Cada sección recibe un encabezado. Los grupos se convierten en encabezados de nivel superior. |
| **None** | No se agrega ninguna envoltura. El contenido se envía tal como está escrito. |

XML sirve para la mayoría de los modelos. Prueba los demás solo si un modelo responde mejor sin etiquetas.

Para enviar un solo **Prompt Block** sin su etiqueta ni su encabezado, expándelo y activa **Send without wrapper** (Enviar sin envoltura). La etiqueta de un grupo todavía puede rodearlo, así que quita el bloque de su grupo para enviarlo completamente sin envoltura. Los marcadores siempre conservan su envoltura, y el interruptor se oculta cuando el formato es **None**.

<a id="conversation-and-game-chats"></a>

## Chats de Conversation y Game

Estos chats no construyen un prompt a partir de Sections. Usan un solo prompt de modo. En **Chat Settings**, la sección **Prompt Preset** tiene un menú desplegable **Prompt source** (Fuente del prompt) con tus presets. Empieza en **Default conversation prompt** o **Default game prompt**, o dice **No presets available** (No hay presets disponibles) cuando no tienes ninguno. Mientras hay un chat de Conversation abierto, el panel **Presets** no tiene ningún botón para agregar un preset al chat.

Debajo del menú desplegable, una insignia muestra de dónde viene el prompt.

| Insignia | Significado |
| --- | --- |
| **Default** | El prompt integrado. |
| **Preset** | El prompt del preset elegido. |
| **Style** | El prompt del estilo de prompt del GM seleccionado. Solo en los chats de Game. |
| **Custom** | Una edición local solo para este chat. Tiene prioridad sobre todas las demás. |

El cuadro de texto muestra el prompt en uso. Edítalo para crear una copia local del chat. Si tu texto coincide exactamente con el del preset o el predeterminado, Marinara lo trata como no personalizado. Mientras exista una edición personalizada, aparece un icono de restablecer (su tooltip dice **Reset to default prompt**).

Los chats de Game agregan más controles. **Story style**, **Violence**, **Content boundaries** y **Rating guidelines** (Directrices de clasificación) definen qué puede contener la historia de la partida. Consulta [Cambiarlos durante una partida](../game/story-settings.md#change-them-during-a-game). Otros dos dan forma al prompt. **GM prompt style** (Estilo de prompt del GM) solo sustituye el prompt de Game, y una edición local del chat sigue teniendo prioridad. **Extra instructions** (Instrucciones adicionales) agrega texto al prompt de Game, hasta 2000 caracteres, como "Write in the style of Terry Pratchett."

<a id="order-sections-for-prompt-caching"></a>

## Ordenar las secciones para guardar el prompt en caché

La caché de prompts permite que un servicio reutilice el principio de un prompt que ya leyó, para que los chats largos cuesten menos y respondan antes. El servicio solo reutiliza el prompt hasta el primer texto que cambió desde el último mensaje. Por eso, mantén el texto que no cambia cerca del principio y coloca el que cambia a menudo hacia el final del prompt. La facturación y la longitud mínima para usar la caché dependen del proveedor y del modelo.

Texto que suele cambiar de un mensaje al siguiente:

- **Memorias recuperadas.** De forma predeterminada van antes del historial del chat, así que, cuando cambian, el servicio no puede reutilizar el historial guardado en caché. Para colocarlas tú, agrega un marcador **Memory Recall** al preset. Arrástralo debajo de **Chat History**, o establece su **Position** en **Depth (from end of chat)** (Profundidad: desde el final del chat) para ponerlo dentro del historial. Las memorias leídas antes de la historia hacen que las respuestas se ajusten más a ellas, así que la posición predeterminada sigue siendo antes del historial.
- **Resúmenes recuperados.** Los resúmenes que recupera **Semantic retrieval** cambian de la misma manera. Un marcador **Older Summaries** los mueve debajo del historial. Consulta [Mover los resúmenes recuperados con Older Summaries](#move-recalled-summaries-with-older-summaries).
- **Detalles que cambian durante la historia**, como entradas de lorebook o secciones de agentes. Colócalos entre **Chat History** y **Recent History**. Consulta [Dividir el historial con Recent History](#split-the-history-with-recent-history).
- **Bloques de decisión y variables de preset.** Un cambio de rama de decisión, o de un valor de variable que modifica una decisión, detiene la reutilización a partir de ese punto. Una parte anterior sin cambios se puede seguir reutilizando. Consulta [Bloques de decisión y caché de prompts](#decision-blocks-and-prompt-caching).
- **Historial del chat recortado.** Cuando **Limit Context Messages** (Limitar mensajes de contexto) elimina el mensaje más antiguo en cada turno, el principio del historial cambia en cada turno. Consulta [Descartar mensajes antiguos por etapas](generation-parameters.md#drop-old-messages-in-steps).

En una cuenta directa de Anthropic con **Enable prompt caching** (Activar caché de prompts) activado, Marinara marca el final del prompt del sistema y un mensaje del chat situado **Cache depth** (Profundidad de caché) mensajes antes del más reciente (5 de forma predeterminada). Un cambio antes del historial puede invalidar el límite del sistema y el historial posterior. Un cambio después del límite marcado del historial puede conservar la parte en caché. Consulta la [guía de caché de prompts de Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) o la [guía de caché de prompts de OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching) actuales del proveedor.

<a id="decision-blocks-and-prompt-caching"></a>

### Bloques de decisión y caché de prompts

Una sección puede contener un bloque de decisión, `{{#if decision:"..."}}`, para que esa parte solo se envíe cuando una declaración sobre el chat sea verdadera. Consulta [Consultar al Decision model](conditional-prompts.md#asking-the-decision-model).

Coloca los bloques de decisión que cambian a menudo hacia el final del prompt, como en las instrucciones posteriores al historial o en una nota del autor a poca profundidad. Mantén una decisión cerca del principio solo cuando su respuesta cambie rara vez. Las opciones de las variables de preset funcionan igual, porque su texto se coloca donde aparece `{{name}}`. La caché de respuestas propia de Marinara, que reutiliza las respuestas de decisión al regenerar, es independiente de la caché de prompts del proveedor. Consulta [Reutilización de respuestas](conditional-prompts.md#answer-reuse).

Las declaraciones en secciones y grupos desactivados nunca se preguntan y no cuentan para **Decision statements per turn** (Declaraciones de decisión por turno).

## Comprobar qué recibió la IA

**Peek Prompt** muestra el prompt completamente ensamblado de un mensaje. Es la manera más rápida de depurar una respuesta rara. Consulta [Peek Prompt: ver qué recibió la IA](../chats/peek-prompt.md).

<a id="split-the-history-with-recent-history"></a>

## Dividir el historial con Recent History

**Recent History** inserta los mensajes más nuevos del chat en su posición de la lista, y **Chat History** inserta los más antiguos. Las secciones que coloques entre los dos marcadores van entre los mensajes antiguos y los nuevos. Úsalo para detalles que cambian durante la historia, como dónde ocurre la escena o quién está presente. Los detalles que nunca cambian se quedan encima de **Chat History**.

1. En la pestaña **Sections**, haz clic en **Add Section** y luego en **Recent History**. Se coloca justo después de **Chat History**.
2. Expándelo y establece **Recent messages** (Mensajes recientes). El valor predeterminado es 4.
3. Arrastra las secciones que cambian, como un **Lorebook Marker** o una sección de agente, entre **Chat History** y **Recent History**.

Esto ayuda de dos maneras. El modelo lee los detalles que cambian cerca de los mensajes más nuevos, así que los tiene presentes. Los mensajes antiguos se mantienen iguales de un mensaje al siguiente, por lo que un servicio con caché de prompts puede reutilizarlos. Con Claude y la caché activada, el punto de caché del historial va al final de los mensajes antiguos.

- **Max messages** (Máximo de mensajes) en **Chat History** cuenta ambas partes juntas. Déjalo vacío para enviar todos los mensajes.
- Si hay menos mensajes que el valor de **Recent messages**, todos van a **Recent History**.
- Una sección con **Depth (from end of chat)** cuenta solo los mensajes del chat. Una profundidad mayor que **Recent messages** coloca la sección entre los mensajes antiguos e impide que la caché los reutilice.
- Sin **Chat History**, **Recent History** envía todo el historial. Un **Recent History** encima de **Chat History**, o un segundo marcador, no envía nada. La fila muestra un aviso en cada caso.
- Con **XML**, los mensajes antiguos se envuelven en `<chat_history>`, los más nuevos en `<recent_history>` y el mensaje más nuevo en `<last_message>`.
- Las versiones antiguas de Marinara no reconocen **Recent History** y pueden rechazar un preset que lo contenga cuando lo importes.

<a id="move-recalled-summaries-with-older-summaries"></a>

## Mover los resúmenes recuperados con Older Summaries

En un chat de Roleplay largo con **Semantic retrieval** activado, una respuesta recibe los resúmenes más recientes y, además, los más antiguos que encajan con lo que está pasando ahora. Sin este marcador, **Chat Summary** contiene ambos. Con él, **Chat Summary** conserva los resúmenes recientes y **Older Summaries** inserta los recuperados en su posición. Consulta [Semantic retrieval](../agents/memory.md#semantic-retrieval).

Este orden funciona bien:

1. **Chat Summary**: los resúmenes recientes, justo antes de los mensajes que les siguen.
2. **Chat History**: los mensajes más antiguos.
3. **Older Summaries**: resúmenes antiguos que coinciden con lo que ocurre ahora.
4. Los marcadores de lorebook y otras secciones que cambian.
5. **Recent History**: los mensajes más nuevos.

Los resúmenes recuperados pueden cambiar con cada mensaje. Debajo de **Chat History**, ya no dejan el historial fuera de la caché de prompts.

Para agregarlo, haz clic en **Add Section** y luego en **Older Summaries**. Se coloca justo antes de **Recent History**. Sin **Recent History**, va justo después de **Chat Summary**, y puedes arrastrarlo más abajo.

- La cantidad de resúmenes recientes y recuperados sale de los controles deslizantes de **Semantic retrieval** en el panel **Chat Summary** del chat.
- Con **Semantic retrieval** desactivado, o sin una fuente de embeddings, todos los resúmenes se quedan en **Chat Summary** y el marcador no envía nada.
- Con el marcador oculto, los resúmenes recuperados vuelven a **Chat Summary**.
- Con Advanced Memory activado, el marcador no envía nada, porque Advanced Memory coloca los resúmenes por su cuenta.
- Solo se usa el primer **Older Summaries** de un preset.
- Con la insignia **Exact Text Model Request**, **Peek Prompt** muestra adónde fue cada resumen. Su **Live Preview** no recupera nada, así que allí todos los resúmenes están en **Chat Summary**.
- Las versiones antiguas de Marinara no reconocen **Older Summaries** y pueden rechazar un preset que lo contenga cuando lo importes.

## Guías relacionadas

- [Variables de preset](preset-variables.md)
- [Macros de prompt](macros.md)
- [Parámetros de generación](generation-parameters.md)
- [Perfiles de ajustes](../chats/settings-profiles.md)
- [Introducción a Chat Settings](../chats/chat-settings.md)
- [Peek Prompt: ver qué recibió la IA](../chats/peek-prompt.md)
