# Chats grupales y conversaciones grupales

Un chat grupal es cualquier chat de Conversation o Roleplay con dos o más personajes. Game Mode tiene su propio sistema de grupo en su lugar.

No hay un botón separado de "chat grupal". Un chat se convierte en chat grupal cuando agregas un segundo personaje. Un chat grupal no es una **Folder** (Carpeta: una lista guardada de personajes que puedes reutilizar) ni una **Chat Branch** (Rama de chat: una versión alternativa de un chat).

## Crear un chat grupal

1. En el panel **Chats**, abre la pestaña del modo que quieras y haz clic en **Add** (Añadir; el botón **+**).
2. Se abre un asistente de configuración. En el paso **Persona & Characters** (Persona y personajes), haz clic en el campo de personajes. Se abre una ventana de selección con búsqueda y tus Folders.
3. Haz clic en dos o más personajes para agregarlos.
4. Termina el asistente para abrir el chat.

En Conversation, la etiqueta encima del campo dice **Who do you want to message?** (¿A quién quieres escribir?), y **Group Chat · N members** (Chat grupal · N miembros) cuando eliges un segundo personaje. Si no cambias el nombre del chat, Marinara lo nombra según los personajes, como "Alice, Bob, Carol".

No hay un límite fijo de personajes. Más personajes significan un prompt (las instrucciones enviadas a la IA) más largo y un costo más alto por respuesta, así que agrega solo los personajes que la escena necesite.

Para agregar una Folder entera de una vez, haz clic en **Add all** (Añadir todos) en la fila de la carpeta en el selector. Los personajes que ya están en el chat se omiten. Consulta [Organizar tu biblioteca de personajes](../characters/library-organization.md). La fila **Random** (etiquetada **Dice pick**) agrega un personaje al azar que no esté ya en el chat.

## Administrar miembros

Abre **Chat Settings** (Ajustes del chat) y busca la sección **Characters** (Personajes). No está en Game Mode. Cada fila de miembro tiene un avatar, un nombre, un tirador para arrastrar, un icono de ojo y un icono de papelera.

| Para hacer esto | Haz esto |
| --- | --- |
| Agregar un personaje | Haz clic en **Add Character** (Añadir personaje) y búscalo. |
| Agregar una Folder | Haz clic en **Add Character** y luego en **Add all** (Añadir todos) en la fila de la carpeta. |
| Cambiar varios a la vez | Haz clic en **Add Character**. Los miembros que ya están en el chat aparecen marcados. Haz clic en un nombre para agregarlo o quitarlo. |
| Abrir la tarjeta completa de un miembro | Haz clic en el nombre del miembro (**Open character card**, Abrir la tarjeta de personaje). **Chat Settings** se cierra y se abre la tarjeta. |
| Quitar un personaje | Haz clic en el icono de papelera (**Remove from chat**, Quitar del chat). |
| Reordenar | Arrastra el tirador (**Drag to reorder**, Arrastrar para reordenar). En el orden **Sequential**, los personajes responden en este orden. |
| Desactivar un rato | Haz clic en el ojo (**Disable in chat**, Desactivar en el chat). Vuelve a hacer clic para activarlo (**Enable in chat**, Activar en el chat). |

Un personaje desactivado se queda en la lista, pero queda fuera de cada respuesta. Su tarjeta no se envía al modelo y no se le puede elegir para hablar. Si desactivas a todos los personajes, Marinara los trata a todos como activos para que una respuesta nunca quede vacía. Este ajuste se guarda por chat y no afecta a otros chats. En un grupo de Roleplay en modo Merged, [Automatizar personajes activos](#automate-active-characters-merged-only) puede establecerlo por ti.

<a id="choose-who-speaks"></a>

## Elegir quién habla

Abre **Chat Settings → Group Chat** (Ajustes del chat → Chat grupal). La sección solo aparece cuando el chat tiene dos o más personajes. Ambos modos usan el mismo interruptor **Mode** (Modo).

- Una respuesta da voz a todos los personajes. Es **Merged (Narrator)** (Fusionado: narrador) en Roleplay y **Grouped** (Agrupado) en Conversation. Es el valor predeterminado. En Roleplay, el narrador es una voz que describe la escena y forma parte de la misma respuesta.
- **Individual** da a cada personaje su propia respuesta.

Cambiar de modo nunca modifica el texto de las respuestas guardadas. En Roleplay, una respuesta de **Merged (Narrator)** sigue siendo del narrador después de cambiar a **Individual**: en el chat, en las exportaciones y en lo que lee el modelo. Las respuestas fusionadas anteriores a la versión 2.5.2 no registran que habló el narrador, así que **Individual** las muestra con el nombre del primer personaje. Mientras el chat está en **Merged (Narrator)**, muestra todas las respuestas como del narrador, también las que los personajes escribieron en **Individual**. Para corregir una sola respuesta, usa [Change speaker](messages.md#change-who-said-a-message) (Cambiar hablante).

En Conversation, cambiar a **Individual** muestra una advertencia, **Individual replies can use many tokens** (Las respuestas individuales pueden usar muchos tokens). Cada personaje que responde usa una solicitud aparte al modelo, y los grupos grandes con Autonomous Messaging gastan tokens (fragmentos de texto) rápidamente.

### Color Dialogues (Roleplay, solo en Merged)

**Color Dialogues** (Colorear diálogos) está desactivado de forma predeterminada. Cuando está activado, las líneas de cada personaje usan los colores propios de ese personaje, de la sección **Colors** (Colores) del Character Editor. En un grupo de Conversation, las líneas se colorean por hablante automáticamente y no hay interruptor.

<a id="response-order-individual-only"></a>

### Response Order (solo en Individual)

Cuando **Mode** es **Individual**, aparece **Response Order** (Orden de respuesta). **Sequential** (Secuencial) es el valor predeterminado.

| Orden | Qué pasa |
| --- | --- |
| **Sequential** | Los personajes responden por turnos, en el orden de la lista **Characters**. En Conversation, se omite a los personajes que están desconectados. |
| **Smart** | Una breve llamada oculta al modelo elige quién responde a continuación, normalmente un personaje. Una mención `@Alice` en tu mensaje anula su elección. En Conversation usa la conversación, el estado del horario y la locuacidad. |
| **Manual** | Nadie responde por su cuenta. En Roleplay, usa el selector **Trigger Response** (Activar respuesta). En Conversation, menciona a uno o más personajes con `@mention` o usa el selector. |

Con el orden **Smart**, el modelo puede poner en cola a varios personajes. Solo el primero responde de inmediato. Usa el selector **Trigger Response**, o envía un mensaje vacío, para generar al siguiente personaje en cola.

Si elegiste un [modelo de decisión](../connections/decision-models.md), puedes activar debajo de él **Also use it to pick who speaks when Response Order is Smart** (Usarlo también para elegir quién habla en el orden de respuesta Smart). El orden Smart pide entonces una puntuación de sí o no para cada candidato.

- Las preguntas comparten los últimos cinco mensajes y una lista con el nombre, el estado, la actividad, la locuacidad y un fragmento corto de la personalidad de cada candidato. Un servicio alojado también recibe esa lista. Consulta [Qué ve el modelo](../connections/decision-models.md#what-the-model-sees).
- La velocidad y el costo dependen del modelo y del número de candidatos.
- En Roleplay, Marinara elige al hablante más probable. En Conversation, responden todos los que tienen un motivo, primero los más probables. El personaje que acaba de hablar espera si otro tiene un motivo para responder.
- Si el modelo de decisión no da respuesta, el orden Smart hace su llamada habitual al modelo.

En el modo **Individual** de Roleplay con el orden **Smart** o **Manual**, la primera opción del selector es **Smart**, marcada con un icono de siluetas. Pide al modelo que elija al siguiente hablante solo para esa respuesta. Tu orden guardado no cambia.

### Activar una respuesta a mano

Usa el selector **Trigger Response** para elegir a un hablante. Es un botón junto a **Send** (Enviar), con la etiqueta **Trigger character response** (Activar la respuesta del personaje), tanto en una computadora como en un teléfono. Para nombrar a un hablante en tu mensaje, escribe `@` y el nombre del personaje. Aparece una lista de autocompletado.

<a id="more-individual-settings"></a>

### Más ajustes de Individual

- **Add Turn To Prompt** (Añadir el turno al prompt) está activado de forma predeterminada. Agrega una breve instrucción que nombra qué personaje debe responder.
- **Name Prefix History** (solo en Roleplay) está desactivado de forma predeterminada. Cambia cómo se etiquetan los mensajes anteriores con los nombres de los hablantes. Déjalo desactivado a menos que un personaje siga confundiendo quién dijo qué.
- **Others' Public Faces** (Imágenes públicas de los demás) solo está disponible en Roleplay y está desactivado de forma predeterminada. Cada personaje recibe solo su propia tarjeta, por lo que solo conoce a los demás por lo que ocurre en el chat. Activa este ajuste para añadir el texto de **Public Face** de los demás personajes activos al turno de cada personaje. Es lo que cualquiera en la escena podría saber de ellos, sin sus secretos. Se omiten los personajes inactivos y los que tienen Public Face vacío. Marinara añade estos textos justo después del primer mensaje de sistema. Si tu preset tiene un marcador **Others' Public Faces**, se añaden donde esté el marcador. Para escribirlo, consulta [Personalidad e historia](../characters/creating-and-editing-characters.md#personality--story). Para el marcador, consulta [Editor de presets y gestor de prompts](../prompts/presets.md).

En el modo Individual de Roleplay, el turno de cada personaje envía solo su propia tarjeta de personaje, con su Example Dialogue, su Depth Prompt y sus Post-History Instructions. Las entradas de lorebook que se aplican a ese personaje, las Author's Notes y las secciones del preset se mantienen completas, aunque describan a otro personaje, así que úsalas para lo que todos los personajes deban saber. Para dar a los personajes la tarjeta de otro miembro, pon la macro con el ID de la tarjeta de ese miembro en una sección del preset. Esto requiere un chat con un preset de prompt. Consulta [Hacer referencia a otra tarjeta por su ID](../prompts/macros.md#reference-another-card-by-its-id).

En el modo Individual de Conversation, cada turno también deja fuera el texto marcado como de otro personaje, como una entrada de lorebook envuelta en etiquetas `<Bob>`, y las copias del texto de la tarjeta de otro personaje.

### Chat scenario override (Roleplay)

**Chat scenario override** (escenario propio del chat) da a todo el grupo un mismo escenario compartido. El texto del cuadro reemplaza el escenario propio de cada personaje en el prompt. Un cuadro vacío deja cada escenario como está. No hay interruptor. Para editar en una ventana más grande, haz clic en el icono de expandir (**Expand editor**, Ampliar editor; la ventana se titula **Chat scenario override**). Este texto solo se aplica a este chat y no se guarda en los perfiles de ajustes.

Un chat de Roleplay con un solo personaje tiene el mismo cuadro en **Chat Settings → Chat scenario override**. Úsalo cuando quieras al mismo personaje en otra situación sin cambiar la tarjeta.

### Character Exchanges (Conversation)

En un chat grupal de Conversation, **Character Exchanges** (Intercambios entre personajes), en **Chat Settings → Autonomous Messaging** (Ajustes del chat → Mensajes autónomos), permite que los personajes hablen entre sí, no solo contigo. Está desactivado de forma predeterminada. Consulta [Permitir que los personajes del grupo hablen entre sí](../conversation/schedules.md#let-group-characters-talk-to-each-other).

## Ajustes y valores predeterminados

| Ajuste | Dónde | Predeterminado |
| --- | --- | --- |
| **Mode** | Sección Group Chat | **Merged (Narrator)** en Roleplay, **Grouped** en Conversation |
| **Color Dialogues** | Roleplay, Merged | Desactivado |
| **Automate active characters** | Roleplay, Merged | Desactivado |
| **Response Order** | Individual | Sequential |
| **Add Turn To Prompt** | Individual | Activado |
| **Name Prefix History** | Roleplay, Individual | Desactivado |
| **Others' Public Faces** | Roleplay, Individual | Desactivado |
| **Chat scenario override** | Roleplay | Vacío |
| **Character Exchanges** | Conversation, Autonomous Messaging | Desactivado |

Los perfiles de ajustes guardan estos ajustes, excepto **Chat scenario override** y las fijaciones de la automatización. Consulta [Perfiles de ajustes](settings-profiles.md).

## Referencia

<a id="automate-active-characters-roleplay-merged-only"></a>

<a id="automate-active-characters-merged-only"></a>

### Automate active characters (solo en Merged)

En el modo Merged, la tarjeta de cada personaje activo está en el prompt en cada respuesta. En Roleplay, **Automate active characters** (Automatizar personajes activos) puede activar y desactivar tarjetas por ti, para que un reparto grande no llene el contexto. Tiene tres opciones y está en **Off** de forma predeterminada.

| Opción | Qué hace |
| --- | --- |
| **Off** | Tú eliges quién está activo con los interruptores del ojo. |
| **Decision model** | Antes de cada respuesta, tu [modelo de decisión](../connections/decision-models.md) responde una pregunta de sí o no por personaje: ¿está este personaje en la escena que continúa la respuesta, o entra en ella? Un personaje al que solo se menciona o se recuerda se queda desactivado. |
| **Character Tracker** | Los personajes presentes en la última respuesta según el [Character Tracker](../agents/built-in-agents.md#character-tracker) definen quién está activo. No necesita ninguna llamada extra al modelo, pero va un turno por detrás: un personaje que entra ahora en la escena se activa para la siguiente respuesta. |

Una indicación bajo el ajuste te dice cuándo falta algo: no hay un modelo de decisión elegido, el Character Tracker está desactivado en este chat, o el tracker se ejecuta manualmente, lo que cambia la lista solo después de que lo ejecutes.

- **Fijaciones.** Mientras la automatización está activada, cada fila de personaje muestra una chincheta a la izquierda de su ojo. Haz clic en ella para fijar al personaje en su estado actual, activado o desactivado, para que la automatización no lo cambie. Cambiar un ojo a mano también fija a ese personaje. Vuelve a hacer clic en una chincheta para soltarla. Poner la automatización en **Off** quita todas las fijaciones.
- **El narrador sigue activo.** El Narrator designado nunca se desactiva.
- **Sin respuesta, se conserva la lista.** En el modo **Decision model**, si el modelo no da respuesta, se usa la última escena del Character Tracker cuando la hay. Esto también cubre un modelo que piensa primero, salvo que **Also gate agents that run before the reply** (Evaluar también los agentes que se ejecutan antes de la respuesta) esté activado, y un reparto demasiado grande para la entrada del modelo de decisión. Si ninguno de los dos responde, la lista se queda como está.
- **Al menos un personaje sigue activo.** Se ignora un resultado que desactivaría a todos.
- **Un agente Character Activity tiene prioridad.** Si el chat tiene un agente personalizado con el tipo de resultado **Character Activity**, ese agente controla quién está activo.

El Character Tracker escribe su propio nombre para cada personaje. Marinara lo asocia con una tarjeta por el id de la tarjeta, luego por el nombre y luego por los **Other names** (Otros nombres) de la sección **Basics** (Información básica) de la tarjeta. Si el tracker no nombra a ninguno de los personajes del chat, se conserva la lista actual. La automatización se ejecuta antes de cada respuesta, swipe (respuesta alternativa) y regeneración, y omite **Continue** (Continuar) e Impersonate. El ajuste se guarda en los perfiles de ajustes. Las fijaciones solo se aplican al chat actual.

## Guías relacionadas

- [Modo Conversation: primeros pasos](../conversation/getting-started.md): mensajes autónomos y horarios.
- [Organizar tu biblioteca de personajes](../characters/library-organization.md): crear las Folders desde las que agregas personajes.
- [Descripción general de los ajustes del chat](chat-settings.md): las secciones **Characters** y **Group Chat**.
- [Modelos de decisión](../connections/decision-models.md): el modelo detrás de **Automate active characters**.
