# Descripción general de Chat settings

**Chat settings** (Ajustes del chat) es el panel de opciones del chat que tienes abierto: su modelo, sus personajes, sus agentes, la búsqueda, los resúmenes, las ramas y la galería. La mayoría de los ajustes pertenecen solo a ese chat.

<a id="opening-chat-settings"></a>

## Abrir Chat settings

1. Abre un chat.
2. Toca el botón **Chat settings** (el icono de controles deslizantes). Se abre un panel. En un teléfono, **Help** (el **?**) muestra una guía de los iconos.
3. Toca el título de una sección para abrirla. Vuelve a tocar el título para contraerla.

Chat settings se abre por sí solo al crear un chat. Para cerrarlo, toca su **X** o vuelve a tocar el botón de controles deslizantes.

En un teléfono, el botón flota sobre el chat y puedes arrastrarlo a cualquier lugar. Para ponerlo en la barra superior junto a **More**, activa **Chat settings in the top bar** (Ajustes del chat en la barra superior) en **Settings → Appearance → App style**.

En una computadora, el botón de controles deslizantes empieza arriba a la derecha del chat. Con el Tracker panel visible a la derecha, empieza a la izquierda de ese panel. El Tracker panel es un panel lateral de Roleplay que muestra lo que siguen los agentes (ayudantes que se ejecutan junto con las respuestas), como los personajes de la escena.

Puedes arrastrar el botón de controles deslizantes a un lugar mejor. Se alinea automáticamente con los botones cercanos del chat mientras lo arrastras. En una computadora, mantén pulsada la tecla <kbd>Alt</kbd> para colocarlo libremente. Cada chat recuerda la posición. Un punto pequeño en el botón indica que los agentes están trabajando. En un chat de Roleplay con Advanced memory recall, un punto fijo en la otra esquina indica que algunas memorias de escenas necesitan atención. Consulta [Reparar problemas de memoria](../agents/advanced-memory.md#fixing-memory-problems).

La primera vez que abres un chat, un video corto muestra cómo organizar los botones y las ventanas. Haz clic en **Got it** (Entendido). El video no vuelve a aparecer en tus otros chats ni tras actualizar la página. Para mantener ocultos los consejos de diseño en un chat, haz clic en la **X** que hay junto a ellos (**Hide these tips for this chat**, Ocultar estos consejos en este chat).

## Encontrar un ajuste

El campo de búsqueda de la parte superior de Chat settings encuentra secciones y los ajustes que contienen, incluso en secciones cerradas.

1. Escribe unas palabras en **Search settings…** (Buscar en la configuración…), como `recollections`.
2. Elige un resultado. Debajo de cada uno ves la sección en la que está.

Lo que ves: la sección se abre, Chat settings se desplaza hasta el ajuste y un contorno lo marca durante un momento. Si el ajuste está oculto porque un interruptor está desactivado, el contorno marca ese interruptor y una nota indica qué interruptor hay que activar. Buscar nunca cambia un ajuste.

Con el teclado, pulsa <kbd>↓</kbd> para llegar a los resultados y <kbd>Enter</kbd> para elegir uno. <kbd>Esc</kbd> borra la búsqueda.

## Mantener secciones en Quick access

1. Haz clic en la chincheta junto al nombre de una sección, como **Pin Translation to Quick access** (Fijar Traducción en Acceso rápido).
2. La sección aparece como un botón debajo del campo de búsqueda. Haz clic en él para abrir esa sección.

Para cambiar el orden o quitar una sección, haz clic en **Edit** (Editar) junto a los botones y luego usa las flechas o la **X**. Haz clic en **Done** (Listo) cuando termines. Quick access se guarda con tus demás ajustes, así que se conserva tras actualizar la página. Cada chat muestra solo las secciones fijadas que tiene.

## Las secciones de un vistazo

Las secciones que ves dependen del modo del chat. La sección **Impersonate** se explica en [Generación guiada e Impersonate](guided-and-impersonate.md).

- Barra de perfiles de ajustes: aplica o guarda un paquete de ajustes del chat. Consulta [Perfiles de ajustes](settings-profiles.md). (Conversation, Roleplay.)
- **Search messages** (Buscar mensajes): encuentra mensajes por palabras, o por `#` y un número de mensaje. Sus pestañas **Bookmarks** (Marcadores) y **Trash** (Papelera) muestran los mensajes marcados y los eliminados. (No en Game.)
- **Chat name** (Nombre del chat): el nombre que aparece en tu lista de chats. Haz clic en él para cambiarlo. El nombre nunca se envía al modelo.
- **Chat branches** (Ramas de chat): cambia, renombra, exporta e importa ramas. Consulta [Ramas de chat](branches.md).
- **Connection** (Conexión): qué modelo responde en este chat. Consulta más abajo.
- **Card field alternatives** (Alternativas de campos de la tarjeta): elige una versión alternativa de un campo de la tarjeta para este chat. Consulta [Usar un campo alternativo en chats seleccionados](../characters/creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Prompt preset** (Preset de prompt): la estructura guardada del prompt (las instrucciones enviadas a la IA) de este chat. En una partida, también contiene el estilo de historia, la violencia, los límites de contenido y las directrices de clasificación. Consulta [Cambiarlos durante una partida](../game/story-settings.md#change-them-during-a-game).
- **Preset variables** (Variables de preset): las opciones para las variables del preset de prompt de este chat. Consulta [Variables del preset](../prompts/preset-variables.md). (Roleplay, cuando el preset tiene variables.)
- **Advanced parameters** (Parámetros avanzados): anula ajustes de generación, como la temperatura, para este chat. Consulta [Parámetros de generación](../prompts/generation-parameters.md).
- **Persona**: a quién interpretas tú. Consulta [Elegir tu persona en un chat](../characters/choosing-your-persona.md). (Conversation, Roleplay.)
- **Characters** (Personajes): los personajes del chat. (Conversation, Roleplay.)
- **Wardrobe** (Vestuario): el atuendo y la forma que llevan cada personaje y tu persona en este chat. El menú de cada elemento muestra su descripción. Si no eliges un atuendo, el personaje lleva el atuendo predeterminado de la tarjeta y el menú muestra **Default (name)** (Predeterminado: nombre). Elige **None** (Ninguno) para quitarlo. Una forma con texto propio también quita el atuendo predeterminado. El atuendo predeterminado también aparece con su nombre. Si lo eliges por su nombre, se aplica como un atuendo completo, con su recordatorio después del historial del chat, sobre cualquier forma. El botón de expandir junto a un elemento puesto lo muestra completo, y **Edit in card** (Editar en la tarjeta) abre la tarjeta en ese elemento. Consulta [Vestuario: atuendos y transformaciones](../characters/wardrobe.md#wear-an-item-in-a-chat). (Solo se muestra cuando una tarjeta del chat tiene vestuario.)
- **Ruleset** (Conjunto de reglas): juega el chat con un conjunto de reglas de mesa, con pruebas de dados y fichas de personaje. Consulta [Roleplay: jugar con un conjunto de reglas](../roleplay/rulesets.md). (Roleplay.)
- **Party** (Grupo): reemplaza a **Persona** y **Characters** en un solo lugar. (Game.)
- **Group chat** (Chat grupal): quién habla en un grupo. Consulta [Chats grupales y conversaciones grupales](group-chats.md). (Chats con más de un personaje.)
- **Chat scenario override** (escenario propio del chat): da a este chat su propio escenario en lugar del que tiene el personaje. Consulta [Chat scenario override](group-chats.md#chat-scenario-override-roleplay). (Roleplay con un solo personaje. En un grupo, el cuadro está en **Group chat**.)
- **Scoped regex scripts**: control por chat de los scripts de regex que pertenecen a un personaje. Consulta [Scripts de regex](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting). (Solo aparece cuando un personaje del chat tiene scripts limitados.)
- **Chat variables** (Variables del chat): texto con nombre que reutilizas con `{{name}}`. Consulta más abajo.
- **Connected chats** (Chats conectados): vincula un chat con otro. Consulta [Chats conectados](connected-chats.md).
- **Lorebooks** (Libros de trasfondo): adjunta datos del mundo. Consulta [Descripción general de los lorebooks](../lorebooks/overview.md).
- **Chat summary** (Resumen del chat): revisa y crea resúmenes. Consulta [Memory recall y resúmenes del chat](../agents/memory.md#chat-summary-roleplay). (Donde se usan resúmenes.)
- **Active context** (Contexto activo): muestra los lorebooks, las entradas de Chat summary y el resto del contexto activos en este chat. Consulta [Presupuestos de tokens y recursión](../lorebooks/token-budgets.md#seeing-skipped-entries-in-active-context) y [Ver qué resúmenes usó una respuesta](../agents/memory.md#see-which-summaries-a-reply-used).
- **Agents** (Agentes): activa ayudantes. Consulta [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md).
- **Agent activity** (Actividad de los agentes): muestra lo que hicieron los agentes. Vuelve a ejecutar trackers, reintenta o detén agentes y borra trackers. Consulta [Agent activity](../roleplay/getting-started.md#agent-activity). (Roleplay, con agentes o Advanced memory activados.)
- **Author's notes** (Notas del autor): una nota que el modelo lee en cada turno. Consulta [Author's notes](../roleplay/getting-started.md#authors-notes). (Roleplay.)
- **Background** (Fondo): la imagen de fondo del chat. (Roleplay, Game.)
- **Gallery** (Galería): las imágenes y los videos del chat. Consulta [Fondos de escena y la galería](../media/scene-backgrounds.md).
- **Widgets**: qué widgets del HUD se muestran en el juego. (Game.)
- **Combat style** (Estilo de combate) e **Icon packs** (Paquetes de iconos): cómo se desarrollan los combates y las imágenes que se usan para los iconos de esta partida. (Game.)
- **Scene instructions** (Instrucciones de la escena): las instrucciones de un chat de escena. Consulta [Escenas: crear ramas de un Roleplay](../roleplay/scenes.md). (Chats de escena.)
- **Impersonate**: ajustes del comando `/impersonate`. (Roleplay.)
- **Memory recall**: recuerda partes anteriores del chat. Consulta [Memory recall y resúmenes del chat](../agents/memory.md). (No está en la versión Lite.)
- **Function calling** (Llamada a funciones): permite que el modelo use herramientas (funciones) en este chat.
- **Translation** (Traducción): traducción automática de mensajes. Consulta [Traducción de mensajes](../integrations/message-translation.md).

Los chats de Conversation también tienen las secciones Autonomous messaging (los personajes te escriben primero), Commands (acciones que los personajes realizan por su cuenta) y **Automatic summarization** (Resumen automático). Se explican en [Conversation mode: primeros pasos](../conversation/getting-started.md).

## Elegir el modelo de un chat

La sección **Connection** elige el modelo que responde en este chat. Una elección cambia solo este chat.

1. Abre **Chat settings** y la sección **Connection**.
2. Toca el campo **Model** (Modelo). Muestra el modelo actual.
3. Comprueba si indica que el chat sigue a **Main** (Principal). Main es el modelo predeterminado que estableces en **Connections** (Conexiones).
4. Elige un modelo. El selector es el mismo que el del botón de modelo del área de entrada del chat. El modelo actual aparece arriba cuando hay espacio en la pantalla, con los modelos con estrella y los recientes debajo. Busca entre modelos y cuentas, o haz clic en una cuenta para ver sus modelos. Una lista larga empieza plegada detrás de **Browse all N models** (Explorar los N modelos).

**Follow Main** (Seguir al principal) quita la elección propia del chat, así que el chat cambia cuando cambias Main. **Shuffle** (Aleatorio) elige un modelo distinto de tu grupo para cada respuesta. Consulta [Shuffle](../connections/organizing-connections.md#shuffle). Si una cuenta necesita una clave o está desactivada, elegir su modelo te lleva a donde puedes resolverlo. Para añadir una cuenta, consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

## Usar variables del chat

Una variable del chat es un nombre para un fragmento de texto. Por ejemplo, añade `char1` con el valor `Mary` y luego escribe `{{char1}} walks in.` en un mensaje. El modelo lee "Mary walks in."

1. Abre **Chat settings** y la sección **Chat variables**.
2. Toca **Add variable** (Añadir variable) y luego rellena el **name** (nombre) y el **value** (valor) de la fila.
3. Pulsa <kbd>Enter</kbd> o haz clic fuera del campo para guardar. El botón de la papelera elimina una variable.

Tu mensaje sigue mostrando la etiqueta que escribiste. Solo el modelo ve el valor. Para las reglas de los nombres y cómo funcionan las variables con `{{setvar}}`, consulta [Variables del chat](../prompts/macros.md#chat-variables).

Si tienes muchas variables, haz clic en **Search and edit all in the State editor** (Buscar y editar todo en el State editor). Muestra todas las variables para que puedas buscar, editar, pegar muchas a la vez como JSON y revisar los cambios antes de guardar. Consulta [El State editor](../roleplay/hud-and-trackers.md#the-state-editor).

## Perfiles de ajustes

Un perfil de ajustes es un paquete guardado de ajustes del chat que puedes aplicar a otros chats. La barra de perfiles está en la parte superior del panel y no aparece en Game. Cómo guardar, aplicar, importar, exportar y elegir uno predeterminado se explica en [Perfiles de ajustes](settings-profiles.md).

## Ayuda, trackers y Reset view

Estos botones están en la barra de título.

- **Help** (el **?**) muestra etiquetas que explican los controles del chat. En un teléfono, primero cierra Chat settings. Para ocultarlo, desactiva **Settings → General → App behavior → Chat Help button** (Configuración → General → Comportamiento de la app → Botón de ayuda del chat).
- **Reset view** (la flecha circular) pide confirmación y luego restaura el diseño inicial de este chat. Consulta [Cada chat conserva su propio diseño](windows-and-layouts.md#each-chat-keeps-its-own-layout).
- **Favorite layout** (la estrella) guarda esta disposición para los chats nuevos. Consulta [Elegir un diseño para chats nuevos](windows-and-layouts.md#choose-a-layout-for-new-chats).
- **Tracker panel** (el dado) activa o desactiva el panel en un chat de Roleplay que use agentes o Advanced memory. En una computadora se abre junto al chat. En un teléfono o una tableta, lo abre un botón móvil. También cambia la preferencia de Tracker panel en **Settings → Appearance** (Configuración → Apariencia).

Cuando el Tracker panel no se muestra, los trackers de computadora usan la [ventana Trackers](../roleplay/hud-and-trackers.md#the-trackers-window). Si hay poco espacio junto a tus mensajes, empieza como un botón pequeño **Trackers**. Usa el dado para volver a mostrar el Tracker panel.

## Ventanas y diseños

<a id="popping-a-section-out-into-its-own-window"></a>
<a id="control-windows-and-their-buttons"></a>
<a id="choosing-a-layout-for-new-chats"></a>
<a id="moving-pinning-and-locking-the-window"></a>
<a id="each-chat-keeps-its-own-window-layout"></a>
<a id="the-phones-chat-tools-menu"></a>
<a id="changing-how-chat-windows-look"></a>

En una computadora, Chat settings es una ventana que puedes [mover, redimensionar, fijar y bloquear](windows-and-layouts.md#move-pin-and-lock-a-chat-window), y puedes [sacar cualquier sección](windows-and-layouts.md#pop-a-section-out-into-its-own-window) a su propia ventana. [Cada chat recuerda su diseño](windows-and-layouts.md#each-chat-keeps-its-own-layout), y la estrella junto a **Reset view** guarda un [diseño favorito para los chats nuevos](windows-and-layouts.md#choose-a-layout-for-new-chats). Consulta [Ventanas, paneles y diseños](windows-and-layouts.md), incluido [El menú Herramientas del chat del teléfono](windows-and-layouts.md#the-phones-chat-tools-menu) y [Cambiar el aspecto de las ventanas del chat](windows-and-layouts.md#change-how-chat-windows-look).

## Guías relacionadas

- [Ventanas, paneles y diseños](windows-and-layouts.md): mover, fijar y separar ventanas del chat, y guardar un diseño.
- [Perfiles de ajustes](settings-profiles.md): guardar ajustes del chat y aplicarlos a otros chats.
- [Ramas del chat](branches.md): la sección **Chat branches**.
- [Chats y conversaciones de grupo](group-chats.md): la sección **Group chat**.
- [Conectar una Conversation a un Roleplay o Game](connected-chats.md): la sección **Connected chats**.
