# Modo Roleplay: primeros pasos

Roleplay es el modo de chat para historias. Añade un escenario detrás de tus mensajes (un fondo y sprites de personajes) y un HUD (heads-up display) con detalles de la historia. Un agente es un ayudante que se ejecuta junto a las respuestas, por ejemplo uno que hace seguimiento del clima o elige un sprite.

Elige Roleplay para una escena de historia. Elige [Conversation](../conversation/getting-started.md) para mensajería sencilla, o [Game Mode](../game/getting-started.md) para un juego estructurado con grupo de aventura, combate y dados. Roleplay funciona como chat solo de texto sin generación de imágenes: las ranuras de sprites quedan vacías, el fondo es un color sólido y el HUD sigue haciendo seguimiento de la historia.

## Iniciar un roleplay

Antes de empezar: añade una cuenta en el panel **Connections** (Conexiones). Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

1. Haz clic en **Chats** en la barra superior y luego en la pestaña **RP**.
2. Haz clic en el botón **+** cerca de la parte superior de la lista de chats. Su tooltip (texto de ayuda) dice **New Roleplay** (Nuevo roleplay).

El chat se abre con **Chat Settings** (Ajustes del chat) y un asistente de configuración de cinco pasos. Solo la cuenta es obligatoria. Puedes cambiar todo más tarde.

1. **Name & Connection** (Nombre y conexión). Ponle nombre al roleplay (opcional) y elige qué conexión responde.
2. **Pick a Preset** (Elegir un preset). Un preset (ajuste guardado) fija la estructura del prompt (las instrucciones enviadas a la IA) y los valores de generación. El predeterminado funciona para la mayoría de los chats.
3. **Persona & Characters** (Persona y personajes). Elige la persona que interpretas y los personajes de la escena. En este paso, un botón llamado **Create your persona** (Crear tu persona) puede crearte una persona a partir de unas pocas preguntas. Consulta [Player Setup](../characters/interactive-onboarding.md).
4. **Attach Lorebooks** (Adjuntar lorebooks). Un lorebook (libro de trasfondo) es un conjunto de datos del mundo que la IA lee cuando aparecen sus palabras clave. Opcional.
5. **Enable Agents** (Activar agentes). Elige qué agentes se ejecutan en este chat. Puedes cambiarlo más tarde en **Chat Settings → Agents** (Ajustes del chat → Agentes).
   Los agentes no vienen con una instalación nueva. Primero instala los que quieras, como **Background** (Fondo), **Expression Engine**, **World State** (Estado del mundo) o **Combat** (Combate), desde **Agents → Agent Organizer** (Agentes → Organizador de agentes). Consulta [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md).

Cuando termines, ves el chat con un cuadro de mensaje. Escribe tu primer mensaje y envíalo.

## El escenario: fondo, sprites y HUD

- **Background** (Fondo): una imagen de escena completa detrás de tus mensajes que hace una transición suave cuando cambia. El agente **Background** puede elegir uno en cada turno, o puedes fijar uno por chat. Consulta [Fondos de Roleplay](backgrounds.md).
- **Sprites**: las imágenes de los personajes en el escenario. Puede aparecer cualquier personaje con sprites activados. Un personaje necesita que se suban sprites a su tarjeta. Sin ellos, su espacio queda vacío. Consulta [Sprites de personaje](../characters/sprites.md).
- **HUD**: tus trackers (fecha, hora, clima, ubicación, quién está presente, inventario, misiones, estadísticas). Actívalos en **Chat Settings → Agents**. Consulta [HUD y trackers de Roleplay](hud-and-trackers.md).

### Controles de visualización de sprites

Abre **Chat Settings** (el botón de controles deslizantes del chat), ve a **Agents** y busca la tarjeta **Expression Engine**. Es el agente que elige las expresiones de los sprites. Estos controles aparecen cuando al menos un personaje tiene sprites activados.

| Control | Qué hace |
| --- | --- |
| **Sprite Source** (Fuente de los sprites) | Elige **Expressions**, **Full-body** o ambos. Uno debe quedar activado. |
| **Expression Size**, **Full-body Size** | Fijan el tamaño de cada tipo de sprite. |
| **Expression Opacity**, **Full-body Opacity** | Fijan la transparencia de cada tipo. |
| **Default Side** (Lado predeterminado) | **Left** o **Right**: el lado en el que empiezan los sprites nuevos. |
| **Expression Avatars** (Avatares de expresión) | Cuando está activado, los avatares de los mensajes usan el sprite de expresión actual del personaje. |

Los cuatro controles deslizantes de tamaño y opacidad se guardan solo en este navegador. No se sincronizan con otros dispositivos.

Para mover los sprites a mano:

1. Haz clic en **Arrange** (Organizar), el botón de la escena. Se convierte en **Done** (Listo).
2. Arrastra un sprite y luego haz clic en la pequeña marca de verificación sobre él para confirmar.
3. Haz clic en **Done** para terminar. **Reset** (Restablecer) borra todas las colocaciones personalizadas.

Para fijar una expresión escribiendo, envía `/emote happy` para la escena, o `/emote "Aria" angry` para un personaje. Envía `/emote` solo para ver la lista de expresiones de cada personaje.

Si no funcionó: los sprites necesitan una biblioteca de sprites subida en el personaje. Sin ella, el agente de expresiones se ejecuta pero no tiene nada que mostrar.

## Las herramientas del chat

Las herramientas del chat (búsqueda, ramas, resumen, contexto activo, Agent activity, Author's Notes, Gallery) son secciones de **Chat Settings**. Ábrelo con el botón de controles deslizantes del chat. Consulta [Chat Settings](../chats/chat-settings.md) para saber qué hace cada una, y [Sacar una sección a su propia ventana](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Author's Notes

**Author's Notes** (Notas del autor) es una nota que la IA lee en cada respuesta. Úsala para un recordatorio permanente, como una regla de tono o un dato oculto.

1. Abre **Chat Settings** y despliega **Author's Notes**, debajo de **Agents**.
2. Escribe tu nota, por ejemplo: "Mantén el tono oscuro y lleno de suspenso."
3. Deja **Injection Depth** (Profundidad de inyección) como está si tienes dudas. Fija dónde se coloca la nota en el chat: 0 es después del mensaje más reciente, y 4 es cuatro mensajes antes del final.

Para una nota más larga, arrastra la esquina inferior del cuadro en una computadora. Author's Notes funciona igual en Game Mode y en el modo Conversation.

## Agent activity

**Agent activity** muestra qué hicieron los agentes del chat. Aparece cuando el chat usa agentes o Advanced Memory. La encuentras como sección propia justo debajo de **Agents** en **Chat Settings**, al final del Tracker Panel y, en una computadora, al final de la ventana Trackers.

- Pestaña **Activity**: las salidas que guardaron los agentes, llamadas globos de pensamiento. Descarta una o usa **Clear all** (Borrar todo). Las salidas de agentes personalizados también aparecen aquí.
- Mientras los agentes trabajan, su icono se convierte en un indicador de carga. Si un agente falla, aparece un punto en el icono hasta que lo abras.
- Los agentes fallidos aparecen en una lista con un botón para reintentar. También puedes detener agentes en ejecución, volver a ejecutar los trackers y usar **Clear Trackers**.
- Pestaña **Injections**: solo aparece cuando **Debug mode** (Modo de depuración) está activado (**Settings → Advanced**, Configuración → Avanzado). Lista los fragmentos de prompt que los agentes tipo escritor guardaron antes de la última respuesta. Estos agentes incluyen **Prose Guardian**, que reescribe las respuestas para que coincidan con tus reglas de estilo, y el **Narrative Director**, que dirige la trama. Puedes ver, editar y volver a ejecutar un fragmento. Una edición cambia solo lo que se usa cuando regeneras esa misma respuesta, así la regeneración sigue siendo repetible. No cambia la respuesta que está en pantalla.

Para todos los agentes, consulta [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md). Para el agente que dirige la historia, consulta [Narrative Director y Secret Plot](narrative-director.md).

## Combate y escenas

- Roleplay tiene una capa de combate ligera. Instala y añade el agente Combat y luego haz clic en **Encounter** (Encuentro) encima del cuadro de chat. Consulta [Encuentros de combate (Roleplay)](combat-encounters.md).
- Una escena es una rama lateral para un flashback o una ubicación secundaria. Consulta [Escenas: ramificar un roleplay](scenes.md).
- Para dirigir la trama, consulta [Narrative Director y Secret Plot](narrative-director.md).
- Para jugar con reglas de mesa, con pruebas de dados y fichas de personaje, consulta [Roleplay: jugar con un conjunto de reglas](rulesets.md).

## Elegir modelos

Tu conexión de chat escribe la prosa del personaje. Un modelo más potente mantiene más coherente la voz de un personaje en escenas largas. Tus conexiones de agentes ejecutan pequeñas tareas estructuradas, como leer el estado o elegir una expresión, y los modelos pequeños pueden equivocarse en ellas. Mucha gente ejecuta el chat en un modelo potente y los agentes en uno rápido y barato. Si los valores del HUD o los sprites suelen ser incorrectos, mueve los agentes a un modelo más potente. Para los ajustes del muestreador, consulta [Parámetros de generación](../prompts/generation-parameters.md).

## Comandos

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

Los comandos son acciones opcionales que un personaje puede realizar por su cuenta, escritas dentro de su respuesta como textos breves entre corchetes, como `[illustrate: ...]`. Los personajes pueden mostrar [ilustraciones](commands.md#illustrations) y [clips de video](commands.md#video-clips), reproducir [sonidos](commands.md#sound-cues), crear [objetos del mundo de la historia](commands.md#artifacts-on-demand), [susurrar secretos](commands.md#whispers-and-secrets), guardar [notas privadas](commands.md#your-private-notes), tirar dados, iniciar un combate e [interrumpirte](commands.md#character-interruptions). [Actívalos](commands.md#turn-on-a-command) en **Chat Settings → Agents → Commands** (Ajustes del chat → Agentes → Comandos). Consulta [Comandos de Roleplay](commands.md) para conocer cada comando y lo que necesita.

## Echo Chamber

**Echo Chamber** es un agente opcional que añade un público en vivo simulado que reacciona a tu escena. Funciona como un chat de streaming y publica una nueva reacción según un temporizador. Actívalo en **Chat Settings → Agents**, en la tarjeta **Echo Chamber**.

- En una computadora, arrastra su barra de título para moverlo y un borde para cambiar su tamaño. Fíjalo para mantenerlo abierto. **X** lo cierra y lo reduce a un botón que puedes mover.
- En un teléfono, empieza como una ventana compacta sobre los mensajes. Arrastra su barra de título para moverlo, o un borde o una esquina para cambiar su tamaño. **Pin** (Fijar la ventana) mantiene la ventana abierta cuando tocas en otro lugar, y **Lock** (Bloquear la ventana) evita que la muevas por accidente.
- Sigue tu **Chat widget style** (Estilo de widgets del chat) de **Settings → Appearance → App** (Configuración → Apariencia → App). Cada chat recuerda su distribución.

## Opciones CYOA

CYOA significa Choose Your Own Adventure (Elige tu propia aventura). El agente CYOA Choices está desactivado de forma predeterminada y solo funciona en Roleplay. Cuando está activado, añade botones de opción en los que puedes hacer clic después de una respuesta, y al hacer clic en uno se envía como tu siguiente mensaje. Haz clic en **Re-roll** (volver a generar) para obtener un nuevo conjunto de opciones, o en **Guided** (Guiado) para escribir qué debe hacer el nuevo conjunto. Para combinar opciones o editar una antes, activa **Add CYOA choices to the message box instead of sending them** (Añadir las opciones CYOA al cuadro de mensaje en lugar de enviarlas) en **Settings → General → Input & Editing** (Configuración → General → Entrada y edición). Entonces, al hacer clic en una opción, su texto se añade a tu cuadro de mensaje.

## Solución de problemas

| Síntoma | Solución |
| --- | --- |
| Un valor del HUD es incorrecto. | Edítalo a mano y bloquéalo para que la siguiente ejecución no lo cambie. Consulta [HUD y trackers de Roleplay](hud-and-trackers.md). Si los valores suelen ser incorrectos, usa un modelo de agentes más potente. |
| Los sprites no cambian. | Comprueba que el personaje tiene una biblioteca de sprites. También puedes usar `/emote`. |
| El fondo nunca cambia. | El agente **Background** elige de tu biblioteca, así que añade más fondos. Consulta [Fondos de Roleplay](backgrounds.md). |
| Una respuesta regenerada mantiene la dirección incorrecta. | Activa **Debug mode**, abre **Agent activity → Injections** y luego edita o vuelve a ejecutar el fragmento guardado antes de regenerar. |

Para más ayuda, consulta [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md).

## Guías relacionadas

- [Comandos de Roleplay](commands.md)
- [Fondos de Roleplay](backgrounds.md)
- [HUD y trackers de Roleplay](hud-and-trackers.md)
- [Encuentros de combate (Roleplay)](combat-encounters.md)
- [Narrative Director y Secret Plot](narrative-director.md)
- [Roleplay: jugar con un conjunto de reglas](rulesets.md)
- [Escenas: ramificar un roleplay](scenes.md)
- [Sprites de personaje](../characters/sprites.md)
- [Conectar una Conversation a un Roleplay o Game](../chats/connected-chats.md)
- [Macros](../prompts/macros.md)
