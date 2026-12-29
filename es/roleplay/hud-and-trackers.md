# HUD y trackers de Roleplay

El HUD (heads-up display) muestra detalles de la historia en vivo en un chat de Roleplay: la hora, el clima, quién está presente, tus estadísticas, tus objetos y tus misiones. Puedes corregir cualquier valor a mano, bloquear un valor para que la IA deje de cambiarlo y volver a ejecutar un tracker cuando quieras.

Los valores vienen de los agentes tracker. Un agente es un ayudante que se ejecuta junto a las respuestas. Un agente tracker vigila la historia y actualiza una parte del HUD después de cada mensaje. Un widget aparece solo cuando está activado para el chat su agente, o un [agente personalizado](../agents/custom-agents.md) que actualiza el mismo tracker.

## Activar el HUD

Antes de empezar: instala los agentes de tracker que quieras, como **World State**, desde **Agents → Agent Organizer** (Agentes → Organizador de agentes).

1. Abre **Chat Settings** (Ajustes del chat) con el botón de controles deslizantes del chat.
2. Ve a **Agents** (Agentes) y activa **Enable Agents** (Activar agentes).
3. Añade los agentes desde las listas que hay debajo del interruptor. Para un HUD básico, añade primero **World State**. Añade **Persona Stats**, **Character Tracker** o **Quest Tracker** para tener más.
4. Envía un mensaje.

Después de la respuesta, aparece el tracker. En un teléfono ves el botón **World State**. En una computadora ves el **Tracker Panel** o la ventana **Trackers** (consulta más abajo). La tabla de widgets indica qué agente alimenta cada widget.

Si no funcionó: sin agentes tracker activados, el HUD no muestra widgets. Comprueba que **Enable Agents** está activado.

## Dónde aparece el HUD

En un teléfono, los trackers son los botones móviles **World State** y **Player & Tracker**. Toca uno para abrir su panel y **X** para cerrarlo. Cuando World State tiene detalles, su botón muestra un pequeño banner con la ubicación, el día, la hora, el clima y la temperatura. Puedes arrastrar cualquiera de los dos botones a cualquier lugar y el chat recuerda dónde lo pusiste. Los botones siguen tu **Chat widget style** (Estilo de widgets del chat) de **Settings → Appearance → App Style** (Configuración → Apariencia → Estilo de la app). Si no quieres que el botón World State flote sobre el chat, activa **World State in the top bar** (Estado del mundo en la barra superior) en **Settings → Appearance → Tracker Panel**. Así su botón queda en la barra superior y no se puede arrastrar.

En una computadora, los mismos trackers aparecen en uno de dos lugares:

- El **Tracker Panel**: un panel lateral junto a tus mensajes. Está activado de forma predeterminada. El botón del dado en la barra de título de **Chat Settings** lo activa y lo desactiva.
- La ventana **Trackers**: una ventana que puedes mover y que contiene los trackers cuando el Tracker Panel está desactivado.

Solo usas uno de los dos a la vez. Consulta [El Tracker Panel](#the-tracker-panel) y [La ventana Trackers](#the-trackers-window).

<a id="the-hud-widgets"></a>

## Los widgets del HUD

| Widget | Necesita este agente | Muestra |
| --- | --- | --- |
| **World State** | World State | Ubicación, fecha, hora, clima, temperatura y tus campos personalizados del mundo |
| **Persona Stats** | Persona Stats | Las barras de estado de tu persona y una línea de estado. Si los activas, también las reservas de RPG, un atuendo y los campos personalizados |
| **Present Characters** | Character Tracker | Quién está en la escena, con ánimo, aspecto y campos personalizados |
| **Inventory** | Inventory Tracker | Listas separadas para monedas, equipo puesto y objetos que llevas |
| **Active Quests** | Quest Tracker | Tu objetivo actual |
| **Custom** | Custom Tracker | Tus propios campos con nombre, como contadores o moneda |

El widget **Inventory** ordena las entradas en tres grupos, **Currencies**, **Equipped** e **Inventory**, y nunca muestra dos veces el equipo puesto.

Cada entrada aparece como una pequeña etiqueta redondeada. Una cantidad, como `×4`, solo se muestra cuando es mayor que uno. Para cambiar la cantidad de una entrada que solo tiene uno, activa el modo de añadir o el modo de bloqueo: ambos muestran el control de cantidad en todas las entradas. El modo de añadir es el botón **+** que está detrás del icono de controles deslizantes de la cabecera del Tracker Panel. El [modo de bloqueo](#lock-mode) se explica más abajo.

Un [agente personalizado](../agents/custom-agents.md#what-a-tracker-agent-may-return) puede mostrar un widget sin el agente de la tabla. Su **Result Type** (Tipo de resultado) decide cuál. **Game State** muestra **World State**. **Persona Stats**, **Character Tracker**, **Inventory Tracker** y **Custom Tracker** muestran el widget del agente con ese mismo nombre.

Una sección que contraes en la ventana Trackers muestra una pequeña vista previa: **Inventory** muestra el número de entradas y **Custom** muestra sus campos de uno en uno.

## Editar un valor de un tracker

Todos los campos son editables, así que puedes corregir un valor en el que la IA se equivocó. Tu edición se guarda al instante. La siguiente respuesta parte de tu valor corregido, también cuando regeneras la respuesta que corregiste o generas un swipe (respuesta alternativa) de ella.

1. Abre el tracker: toca su botón en un teléfono, o abre su sección en el Tracker Panel o en la ventana Trackers en una computadora.
2. Haz clic en el valor y escribe el nuevo. En un teléfono, toca dos veces el valor en **Player & Tracker**.
3. Para un texto largo, haz clic en **Expand editor** (Ampliar editor; las dos flechas sobre el campo) y escribe en un editor grande. En un teléfono ocupa toda la pantalla. Ciérralo para guardar.

**Expand editor** aparece mientras editas un texto como **Look**, **Outfit**, **Thinks**, un valor del mundo, un campo personalizado o una misión. Si el campo tiene una sola línea, un texto con saltos de línea se abre de inmediato en el editor grande. Si una respuesta cambia el campo mientras el editor está abierto, al cerrarlo se conserva el texto que escribiste, o el de la respuesta si no escribiste nada. Cuando una respuesta reformula o quita el objetivo de misión que estás editando, el editor se cierra sin guardar. Un tracker sacado a su propia ventana del navegador no tiene **Expand editor**.

- **World State**: **Location**, **Date**, **Time**, **Weather**, **Temperature** y los campos personalizados del mundo. Para elegir la fecha en un calendario, haz clic en el icono de calendario que está al lado, elige un día y haz clic en **Set date** (Fijar la fecha). Marinara la guarda en inglés con el día de la semana, por ejemplo "Wednesday, October 14, 2026".
- **Persona Stats**. Una línea de **Status** y barras con nombre, valor actual y máximo. Añade o quita barras. Una barra con [rangos en la tarjeta de la persona](../characters/colors-and-stats.md#say-what-a-status-bar-means) también muestra el nombre de su rango actual. Una barra con un mínimo propio muestra los dos extremos, y su valor se queda entre ellos. Si activas los interruptores correspondientes en **Persona fields** (Campos de la persona) del agente, también muestra una línea de **Outfit**, tus campos personalizados y tus reservas de RPG, como HP y MP, debajo de las barras. Edítalos y bloquéalos igual que las barras. Las reservas vienen de la persona y los nombres de los campos, de los ajustes del agente.
- **Present Characters**: añade o quita personajes. Edita el emoji, el nombre, el **Mood**, el **Look**, el **Outfit**, los **Thinks** (pensamientos privados) y los campos personalizados de cada uno. Puedes subir un avatar para cada uno. En el Tracker Panel y en la ventana Trackers, el botón de las estrellas (Sparkles) activa o desactiva los avatares automáticos.
- **Inventory**: añade o quita entradas en **Currencies**, **Equipped** e **Inventory**. Edita los nombres y las cantidades. Para mover un objeto a otro grupo, quítalo y añádelo allí.
- **Active Quests**: añade o quita misiones. Cada misión tiene objetivos con casillas.
- **Custom**: añade, quita o edita campos de nombre y valor.

Para corregir muchos valores a la vez, usa el [State Editor](#the-state-editor).

<a id="lock-mode"></a>

## Modo de bloqueo

Los agentes tracker sobrescriben los valores del HUD después de cada turno. El modo de bloqueo te permite proteger un valor. La siguiente ejecución automática no cambia un campo bloqueado. Usa el modo de bloqueo cuando la IA sigue cambiando un valor por algo incorrecto.

1. Abre el tracker.
2. Haz clic en el interruptor de bloqueo cerca de la parte superior del tracker (tooltip **Enter lock mode**). En el Tracker Panel está detrás del icono de controles deslizantes de la cabecera. Aparece un pequeño botón de bloqueo junto a cada valor editable.
3. Haz clic en el botón de bloqueo junto al valor (tooltip **Lock field**). Los campos bloqueados quedan marcados.

Para desbloquear, haz clic en el mismo botón otra vez (**Unlock field**). Para salir del modo de bloqueo, haz clic otra vez en el interruptor superior (**Exit lock mode**). El modo de bloqueo se comparte en todo el HUD, así que activarlo en un tracker muestra los botones de bloqueo en todas partes.

Los bloqueos también se aplican a los [agentes personalizados](../agents/custom-agents.md#what-a-tracker-agent-may-return) que editan trackers.

Es posible que el tracker ya tenga a alguien como personaje secundario. Si después añades al chat una tarjeta de personaje para esa persona, la siguiente ejecución del tracker vincula su entrada con esa tarjeta y conserva los bloqueos y los campos ocultos de la entrada. La tarjeta conserva su propio retrato. Si la tarjeta incluye un nombre abreviado en **Other names** (Otros nombres), el tracker lo vincula con la tarjeta y sigue mostrando el nombre que usa la historia.

## Volver a ejecutar un tracker

Para actualizar un tracker ahora en lugar de esperar al siguiente mensaje, haz clic en el botón de flecha circular que tiene dentro. Vuelve a ejecutar solo ese tracker para el último turno. El tooltip (texto de ayuda) nombra el tracker, por ejemplo **Re-run world state tracker only**. Un tracker que solo actualiza un agente personalizado no tiene ese botón.

Para que un tracker se ejecute solo cuando lo pidas, abre **Chat Settings → Agents → Trackers Control** (Ajustes del chat → Agentes → Control de trackers) y activa el tracker en **Individual tracker schedule**. Un tracker manual no se ejecuta después de cada respuesta.

Mientras haya al menos un tracker manual, aparece un botón de refresco: en la parte superior del chat en un teléfono, y junto al título de la ventana Trackers en una computadora. Haz clic en él para ejecutar los trackers manuales en el turno actual.

**Agent activity** es el lugar para volver a ejecutar todos los trackers, reintentar agentes fallidos y usar **Clear Trackers**. Consulta [Agent activity](getting-started.md#agent-activity).

> **Advertencia:** **Clear Trackers** borra todo el estado del mundo registrado del chat y no se puede deshacer.

<a id="fill-in-trackers-from-earlier-messages"></a>

## Completar los trackers con mensajes anteriores

Los trackers solo leen los mensajes más recientes. Si activas uno en un chat largo, o si añades una barra o un campo personalizado, usa **Backfill Trackers** (Completar trackers) para que lea los mensajes que le faltan.

Antes de empezar: activa los trackers en este chat. Esta función envía muchas solicitudes al modelo, así que mira primero la cantidad que muestra la ventana.

1. Abre [Agent activity](getting-started.md#agent-activity) y haz clic en **Backfill Trackers**, debajo de **Re-run Trackers** (Volver a ejecutar los trackers).
2. En **Trackers**, desmarca la casilla de cada tracker que no deba ejecutarse.
3. En **Messages** (Mensajes), elige **Whole chat** (Todo el chat), o **Last messages** (Últimos mensajes) y una cantidad. Todo el chat empieza en el mensaje que marcaste con **Mark as new start** (Marcar como nuevo inicio), si hay uno. Los mensajes ocultos a la IA quedan fuera.
4. Ajusta **Messages per step** (Mensajes por paso). Los trackers leen esa cantidad de mensajes a la vez, del más antiguo al más reciente.
5. Revisa la línea de abajo, por ejemplo "12 steps, about 12 requests." (12 pasos, unas 12 solicitudes), y haz clic en **Start Backfill** (Empezar).

La ventana muestra qué mensajes leen los trackers. Puedes cerrarla y seguir leyendo el chat, pero no puedes enviar un mensaje hasta que termine. Para volver a verla, haz clic en **Show Backfill Progress** (Mostrar el progreso) en Agent activity. Al terminar, un mensaje lo indica y los trackers muestran los valores nuevos, guardados en la respuesta más reciente.

- **Keep values that are already filled in** (Conservar los valores ya completados; activado de forma predeterminada): completa solo lo que está vacío o sigue en su valor inicial. Desactívalo para reemplazar los valores que tienes ahora. Los [campos bloqueados](#lock-mode) conservan su valor en ambos casos.
- **Messages per step**: de 5 a 100, 20 de forma predeterminada. Con menos mensajes por paso se captan más detalles y caben en modelos con una ventana de contexto pequeña (la cantidad de texto que un modelo puede leer a la vez). Con más mensajes por paso se hacen menos solicitudes.

Nada se guarda antes del final. Si haces clic en **Stop** (Detener), cierras Marinara o un paso falla dos veces, los trackers quedan como estaban.

Si no funcionó: el error indica los mensajes que los trackers no pudieron leer. Empieza de nuevo con menos **Messages per step**, o usa un modelo con una ventana de contexto más grande para los agentes de tracker.

<a id="the-trackers-window"></a>

## La ventana Trackers

En una computadora, los trackers aparecen en la ventana **Trackers** cuando el Tracker Panel está desactivado. Si hay espacio junto a tus mensajes, la ventana se abre a la izquierda. Si no, empieza como un pequeño botón **Trackers** arriba a la izquierda del chat. Haz clic en el botón para abrirla. Un chat con un diseño guardado conserva tu disposición.

Mueve la ventana por su barra de título y cambia su tamaño desde los bordes. Sus botones de arriba a la derecha son:

- **Pin**: mantiene abierta la ventana cuando haces clic en otro lugar. La ventana empieza fijada.
- **Lock**: impide mover la ventana o cambiar su tamaño, e impide arrastrar su botón. El botón sigue abriendo la ventana.
- **Close**: reduce la ventana al botón móvil **Trackers**.

**Reset View** (Restablecer vista) en Chat Settings borra la disposición guardada. Después, Marinara muestra la ventana o el botón, según el espacio disponible.

Cada tracker tiene una sección plegable. Haz clic en su encabezado para contraerla a una vista previa pequeña, y otra vez para abrirla. Marinara recuerda cuáles contrajiste.

Para dar a un tracker su propia ventana, haz clic en el botón para sacarlo junto a su flecha, o arrastra su título fuera de la ventana Trackers. La ventana nueva empieza sin fijar. Fija la ventana para mantenerla abierta. **X** la reduce a un botón pequeño con el icono del tracker. **World State**, en cambio, se reduce a un banner con la misma ubicación, fecha, hora, clima y temperatura que en un teléfono, para que puedas arrastrarlo a cualquier lugar, como la parte superior central del chat. Pasa el cursor por un icono del banner para ver su valor. Para devolver el tracker, haz clic en **Put back in Trackers** (la flecha curva a la izquierda de **X**) o arrástralo sobre la ventana Trackers. Cada chat recuerda qué trackers sacaste y dónde los pusiste.

<a id="the-tracker-panel"></a>

## El Tracker Panel

El **Tracker Panel** es un panel lateral más grande con los mismos datos. También muestra retratos y pensamientos de los personajes.

1. Abre **Chat Settings**.
2. Haz clic en el botón **Tracker Panel** (el dado) de su barra de título, junto a fijar y bloquear. Queda resaltado mientras el panel está activado.
3. Haz clic otra vez para ocultar el panel. En una computadora, los trackers pasan entonces a la ventana Trackers.

En una computadora, el panel ocupa el espacio junto a tus mensajes, hasta el ancho que fija **Desktop size**. Cuando la ventana es demasiado estrecha para ambos, por ejemplo con la barra lateral de chats abierta, tus mensajes y el cuadro de mensaje se estrechan un poco. En un teléfono o una tableta, activarlo añade un botón Tracker Panel que puedes arrastrar. Tócalo para abrir el panel y vuelve a tocarlo para cerrarlo. Mientras el panel u otra pantalla cubre el chat, los botones móviles del chat se ocultan y vuelven a aparecer en los mismos lugares.

### Personalizar los campos del tracker

Haz clic en el icono de controles deslizantes (**Open tracker settings**) de la cabecera del panel. Sus botones cambian la estructura del tracker:

- **+** entra en el modo de añadir. La sección World gana **Add world field**, y cada tarjeta de personaje presente gana **Add custom field**. Los nombres de los campos siguen visibles en el modo normal.
- El icono de papelera entra en el modo de borrado, donde quitas campos personalizados del mundo o de los personajes. Quitar un campo también quita sus bloqueos.
- El icono de candado entra en el modo de bloqueo. Los campos personalizados siguen el mismo comportamiento de bloqueo que los integrados.
- El icono de ojo tachado entra en el modo de ocultar. Elige **Mood**, **Look**, **Outfit** o **Thoughts** en una tarjeta de personaje. Un campo oculto desaparece del Tracker Panel y del HUD, se vacía y queda bloqueado para que los agentes no lo rellenen. Entra otra vez en el modo de ocultar para mostrarlo como un campo vacío. Para que el rastreador deje de escribir un campo para todos los personajes en todos los chats, desactívalo en **Character fields** (Campos de personaje) dentro de los ajustes de [Character Tracker](../agents/built-in-agents.md#character-tracker).

Los agentes actualizan los valores de tus campos personalizados. Un agente también puede borrar un campo del mundo o un campo de **Custom Tracker** si lo nombra en `removed` en su respuesta. Para conservar un campo, [bloquéalo](#lock-mode).

<a id="bring-card-changes-into-a-chat"></a>

### Llevar los cambios de una tarjeta a un chat

Un chat guarda sus propias barras y campos personalizados. Si añades uno a una tarjeta, o cambias el máximo o el color de una barra, un chat que ya empezaste se queda como estaba. **Sync from card** (Sincronizar desde la tarjeta) lo pone al día y no envía nada a ningún modelo.

1. Haz clic en el icono de controles deslizantes (**Open tracker settings**) de la cabecera del Tracker Panel.
2. Haz clic en el botón de la tarjeta (**Sync from card**). Un mensaje indica qué se ha añadido o actualizado.

El [State Editor](#the-state-editor) tiene el mismo botón. Solo aparece cuando el chat tiene activado el agente **Persona Stats** o **Character Tracker**.

- **Barras de la persona**: añade las barras que el chat no tiene y toma de la tarjeta el máximo y el color de las demás. Un valor por encima del nuevo máximo baja hasta él, y uno por debajo del nuevo mínimo sube hasta él. Un valor o un máximo bloqueado se queda como está.
- **Campos personalizados de la persona**: añade los que faltan de la tarjeta y de los ajustes del agente **Persona Stats**.
- **Personajes de la escena**: añade los campos personalizados que tiene su tarjeta y ellos no.

Los valores actuales se conservan, y también las barras y los campos que solo tiene el chat.

### Crear un retrato nuevo

La tarjeta grande de un personaje puede crear un retrato nuevo cuando el Character Tracker tiene una conexión de imágenes. En una tarjeta compacta, haz clic en **Feature character card** (Destacar tarjeta de personaje) para abrir la grande. La ventana Trackers siempre muestra tarjetas grandes. Pasa el cursor sobre el retrato y haz clic en el botón del ojo para crear uno a partir del **Look**, o en el botón de la camisa para el **Look** y el **Outfit**. El botón de la camisa solo aparece cuando el personaje tiene un atuendo. En las tarjetas de personaje, esto guarda un retrato solo para la escena actual y no reemplaza el avatar propio de la tarjeta, y puedes hacer clic en **Revert to card portrait** (Volver al retrato de la tarjeta), en la esquina superior derecha, para volver al retrato de la tarjeta. El retrato anterior se queda hasta que el nuevo está listo; si la creación falla, conservas el anterior. Los personajes que se muestran en ese momento con un sprite de expresión ocultan estos botones hasta que se desactiva **Use expression sprites for tracker portraits** (Usar sprites de expresión en los retratos de los trackers) o hasta que no exista un sprite que coincida.

Activa **Rewrite portrait prompts with AI** (Reescribir los prompts de retrato con IA) en los ajustes del agente Character Tracker para que el modelo de Illustrator combine **Look**, **Mood** y la parte superior del **Outfit** en un solo prompt de retrato, con un campo de prompt editable por si quieres ajustar sus instrucciones.

### Elegir una imagen tú mismo

Úsalo cuando ya tienes una imagen del personaje, por ejemplo en su entrada de lorebook.

1. Haz clic en la imagen redonda del personaje en una tarjeta compacta, o en el botón de subida de la esquina inferior derecha del retrato en una tarjeta grande.
2. Elige de dónde viene la imagen:
   - **Lorebook** muestra las imágenes de las entradas de los lorebooks que usa este chat. Las entradas con el nombre del personaje aparecen primero.
   - **Gallery** (Galería) muestra las imágenes propias del chat, y las galerías y los sprites de sus personajes y su persona.
   - **Upload from this device** (Subir desde este dispositivo) abre tus archivos.
3. Haz clic en una imagen. Reemplaza la imagen del personaje en el tracker.

Marinara guarda una copia, así que después puedes borrar el original. En las tarjetas de personaje, la imagen se aplica solo a la escena actual, y **Revert to card portrait** restaura el retrato propio de la tarjeta.

Mientras un personaje se muestra con un sprite de expresión, la tarjeta grande no tiene botón de subida y no muestra la imagen que elegiste. Desactiva **Use expression sprites for tracker portraits** para verla ahí.

### Ajustes del Tracker Panel

Abre **Settings → Appearance → Tracker Panel** (Configuración → Apariencia → Panel de trackers).

| Ajuste | Qué hace |
| --- | --- |
| **Tracker Panel** | Activa o desactiva el panel, como el botón del dado. Activado de forma predeterminada. Cuando está activado, la etiqueta dice "Shown in the Roleplay HUD". |
| **Dock Tracker Panel to edge** | Coloca el panel contra el borde de la pantalla y mantiene los controles cercanos del chat fuera de su espacio. |
| **Use expression sprites for tracker portraits** | Usa el sprite de expresión actual de un personaje en lugar del avatar simple, cuando existe uno. Consulta [Sprites de personaje](../characters/sprites.md). |
| **Panel background** | Un color o un gradiente para el panel. |
| **Desktop size** | Ancho del panel: **Compact**, **Standard** o **Expanded**. |
| **Thought display mode** | **Docked** abre los pensamientos dentro de la tarjeta de personaje. **Floating** los abre como un globo junto al retrato. |
| **Always show Docked thoughts** | Con **Docked**, mantiene visible el pensamiento de cada personaje destacado en lugar de esconderlo detrás de un botón. |
| **Stat display mode** | Muestra las estadísticas como barras o como indicadores circulares. |
| **Temperature unit** | **°C** (predeterminado) o **°F**. Esto cambia solo la visualización, no el valor guardado. |

<a id="the-state-editor"></a>

## El State Editor

El **State Editor** muestra todos los valores de los trackers del turno actual en una sola ventana, para que puedas encontrar un valor y corregirlo sin abrir cada tracker. También funciona en un teléfono.

Ábrelo desde cualquiera de estos lugares:

- El icono de controles deslizantes (**Open tracker settings**) de la cabecera del Tracker Panel y luego el botón **{ }** (**Open in State Editor**).
- El botón **{ }** de la barra de título de la ventana **Trackers**, o de un tracker que sacaste a su propia ventana.
- En un teléfono, el botón **{ }** de los paneles **World State** y **Player & Tracker**.
- El enlace **Open in State Editor** debajo de **Tracker Data** en **Agent Suite**.

Se abre en la sección del tracker desde el que llegaste. World State se abre en **Scene**, por ejemplo.

- **Línea del turno**: la línea debajo del cuadro de búsqueda. Indica el mensaje y el swipe que estás editando, por ejemplo "Editing message #12 · swipe 2 of 3". **Latest** marca el turno más reciente. Cada swipe tiene su propio estado, así que cambia primero de swipe para editar otro.
- **Secciones**: **Scene**, **Present Characters**, **Persona Stats**, **Inventory Tracker**, **Custom Tracker Fields** y **Active Quests**. En un teléfono son chips sobre el editor. Un punto marca una sección cambiada. **Persona Stats** también muestra los campos que están desactivados en los ajustes del agente.
- **Sync from card**: trae a este turno las barras y los campos personalizados nuevos de las tarjetas. Consulta [Llevar los cambios de una tarjeta a un chat](#bring-card-changes-into-a-chat).
- **Búsqueda**: escribe una clave o un valor, como `mood`. Haz clic en un resultado para ir a él.
- **Fields** (Campos): cada sección se abre como **Fields**, con cuadros para texto, números y valores de sí/no.
- **No value** (Sin valor): un campo vacío muestra una opción para elegir entre **Text** (Texto), **Number** (Número) u **On/off** (Sí/no).
- **Add item** (Añadir elemento): añade una entrada, copiando la de arriba.
- **Add** (Añadir): añade un campo con nombre a una sección, a una tarjeta vacía o a los campos personalizados de un personaje.
- **×**: quita una entrada o vacía un valor.
- **JSON**: edita los datos sin procesar. **Format** (Dar formato) los ordena. Una sección con JSON roto no se puede guardar hasta que lo corrijas.
- **Revert** (Revertir): deshace tus cambios en una sección.

Aquí no puedes añadir tarjetas nuevas de personajes ni de misiones, porque las crea la historia. Puedes editar las listas que contienen, como las estadísticas de un personaje.

Para guardar:

1. Haz clic en **Review changes** (Revisar cambios) para ver cada cambio, línea por línea.
2. Haz clic en **Save changes** (Guardar cambios). Esto escribe todas las secciones a la vez en el turno que estabas editando.

Hasta que guardes, tus cambios se quedan en la ventana. Si cierras la ventana, Marinara pregunta antes de descartarlos.

Si no funcionó: si la historia avanzó mientras editabas, el editor no sobrescribe los valores nuevos. Después de una respuesta o un swipe nuevo, o de una actualización de un tracker en una sección que cambiaste, el guardado se rechaza y aparece un botón **Reload** (Recargar). **Reload** muestra el estado más reciente y descarta tus borradores.

## Guías relacionadas

- [Referencia de agentes descargables](../agents/built-in-agents.md)
- [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md)
- [Colores del personaje y Estadísticas de Roleplay](../characters/colors-and-stats.md): la sección **Game stats** (Estadísticas de juego) fija las barras y los atributos con los que empieza una persona o un personaje.
- [Modo Roleplay: primeros pasos](getting-started.md)
- [Game Mode: widgets del HUD](../game/hud-widgets.md)
