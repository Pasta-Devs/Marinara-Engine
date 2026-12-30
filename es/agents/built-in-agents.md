# Referencia de agentes descargables

Esta guía enumera los agentes oficiales propios que hay en **Agents → Agent organizer** (Agentes → Organizador de agentes), por el grupo en el que aparecen en **Chat settings → Agents** (Ajustes del chat → Agentes). **Agent organizer** organiza los mismos agentes en sus propias secciones, como **Chat games** (Juegos de chat) y **Adventure tools** (Herramientas de aventura). Los agentes no vienen incluidos en una instalación nueva. Sus fuentes y su catálogo son públicos en [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Cada entrada indica qué hace el agente, cuándo se ejecuta, dónde funciona y sus ajustes principales. Para instalar y activar agentes, lee primero la [descripción general de los agentes](agents-overview.md).

## Cómo leer esta referencia

Instala un agente desde **Agent organizer** y luego añádelo a cada chat en el que lo quieras. Los agentes se configuran por chat, no por tarjeta de personaje. La [descripción general de los agentes](agents-overview.md) explica la instalación, las actualizaciones, la configuración por chat y el costo.

Cada entrada muestra los mismos datos rápidos.

- **Fase** o **Integración**: cuándo se ejecuta un agente de la cadena de procesamiento: **Pre-generation** (pre-generación), **Parallel** (paralelo) o **Post-processing** (post-procesamiento). Consulta [Cuándo se ejecutan los agentes](agents-overview.md#when-agents-run). los paquetes de funciones como World Maps, Calls y los juegos de Conversation se integran en su pantalla de chat. Las Apps se abren en su propia pestaña **Home** (Inicio).
- **Dónde funciona**: los modos de chat que admiten el agente. La mayoría de los agentes funcionan en Roleplay.
- **Ajustes clave**: los ajustes que es más probable que cambies, en la tarjeta del agente dentro de **Chat settings** (Ajustes del chat).

Un intervalo de ejecución hace que un agente se ejecute una vez cada varios mensajes del usuario y del asistente en lugar de después de cada mensaje. Puedes establecerlo hasta 100. Illustrator define su intervalo por chat; consulta [Controlar con qué frecuencia dibuja](../media/illustrator-agent.md#control-how-often-it-draws).

<a id="activation-keywords-and-questions"></a>

### Palabras clave y preguntas de activación

La mayoría de los agentes del flujo de generación tienen la misma sección **Activation keywords** (Palabras clave de activación) que los [agentes personalizados](custom-agents.md#activation-keywords). Llénala para omitir el agente en los turnos en que no tiene nada que hacer. Por ejemplo, dale a Prose Guardian las mismas palabras que en su lista **Banned words** (Palabras prohibidas) y pon **Scan depth** (Profundidad de búsqueda) en 1. Así solo se ejecuta cuando una aparece en la respuesta nueva. Las palabras clave coinciden incluso dentro de otra palabra y sin distinguir mayúsculas de minúsculas. Por ejemplo, `voss` también coincide con `Vossberg` y solo supone una ejecución adicional. Una [pregunta de activación](custom-agents.md#activation-questions) puede hacer que la ejecución dependa de la respuesta de tu modelo de decisión a una pregunta de sí o no.

Si dejas la sección vacía, el agente se ejecuta en cada turno que permite su programación. Un tracker que omite un turno conserva su último estado hasta la próxima ejecución. Storyboard, Illustrator, Knowledge Retrieval y Knowledge Router tienen sus propias reglas de activación y no muestran la sección.

## Apps

Las Apps tienen su propia pestaña en **Home**. Las usas por separado en lugar de añadirlas a un chat. Cada una pide reiniciar después de instalarla.

### Noodle

Añade la línea de tiempo pública, local y opcional de Noodle en su propia pestaña de **Home**. No se ejecuta en la cadena de agentes del chat.

- **Integración**: paquete de funciones con rutas locales, flujos de generación y multimedia y planificadores en segundo plano.
- **Dónde funciona**: Home, con contexto opcional traído de chats de Conversation, Roleplay y Game.
- **Ajustes clave**: instálalo desde **Agents → Agent organizer** y reinicia cuando se te pida. Dentro de Noodle configuras las cuentas invitadas, las conexiones de texto e imagen, las actualizaciones de la línea de tiempo, los usuarios aleatorios y la transferencia de contexto del chat.
- **Datos**: al desinstalarlo, se quita la pestaña y se detienen los planificadores después de reiniciar. Tus datos de Noodle se conservan para una reinstalación posterior.
- **Guía completa**: [Noodle: la línea de tiempo social dentro de la app](noodle.md).

### Slurp

Una app social privada para tus personajes. Convierte personajes y personas en Creators, publica fotos públicas o bloqueadas y observa cómo un público simulado sigue, se suscribe, compra, comenta y envía mensajes. De forma predeterminada está pensada para contenido adulto. Todo es simulado: los precios son ficticios y no se hace ningún pago real.

- **Integración**: app en su propia pestaña **Slurp** dentro de **Home**.
- **Dónde funciona**: Home.
- **Ajustes clave**: instálala, reinicia cuando se te pida y luego abre **Home → Slurp**. Para que los personajes de un chat recuerden las publicaciones y los mensajes recientes de Slurp, activa **Include Slurp activity** (Incluir la actividad de Slurp) en **Chat settings** de ese chat, dentro de **Connected chats** (chats conectados). La transferencia de contexto también debe estar activada para ese modo de chat en los ajustes de Slurp. **Slurp settings → Autopurge** elimina los archivos multimedia antiguos de Slurp para ahorrar espacio. Está desactivado de forma predeterminada.
- **Guía completa**: [guía del paquete Slurp](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/slurp2/README.md).

### Gacha Forge

Un juego gacha construido a partir de un mundo que describes. Tiene banners en los que tirar, un elenco que el modelo escribe e ilustra, capítulos de historia contados por un narrador de novela visual, y batallas, equipo y eventos. Tus lorebooks (libros de trasfondo) pueden aportar detalles sobre el mundo, pero basta con un escenario escrito a mano.

- **Integración**: app en su propia pestaña **Gacha Forge** dentro de **Home**.
- **Dónde funciona**: Home.
- **Ajustes clave**: instálala, reinicia cuando se te pida y luego abre **Home → Gacha Forge**. Al desinstalarla, la pestaña desaparece después de reiniciar.
- **Guía completa**: [guía del paquete Gacha Forge](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/gacha-forge/README.md).

### Modern Life Sim

Una simulación de vida. Vives en un pueblo pequeño con el reloj en marcha: tienes que conservar un trabajo, pagar las facturas y cuidar tu energía y tu hambre. Los habitantes que te rodean salen de tus tarjetas de personaje, y un narrador de novela visual cuenta las escenas importantes.

> **Nota:** Modern Life Sim es abandonware por ahora. No recibirá actualizaciones hasta que vuelva quien lo mantiene o alguien más se haga cargo.

- **Integración**: app en su propia pestaña **Life Sim** dentro de **Home**.
- **Dónde funciona**: Home.
- **Disponibilidad**: cualquiera puede instalarla, a partir de la versión de Engine posterior a la **2.5.4** (Capability API 1.877, por debajo de 4.0.0). Un Engine más antiguo no la ofrece y conserva la versión que tenga.
- **Ajustes clave**: instálala, reinicia cuando se te pida y luego abre **Home → Life Sim**. Necesita una conexión de texto. Una conexión de imagen es opcional: sin ella, los lugares muestran tarjetas ilustradas. Los módulos opcionales permanecen desactivados hasta que los actives para una vida. El módulo **Adult** (Adultos) te pide confirmar que eres mayor de edad.
- **En otro dispositivo**: si Life Sim dice que el dispositivo necesita el secreto de admin, consulta [Admin access y acciones privilegiadas](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- **Guía completa**: [guía del paquete Modern Life Sim](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/modern-life-sim/README.md).

### Story Writer

Un libro que escribes junto con el modelo. Configura la historia, el reparto y los lorebooks en una barra lateral, deja las instrucciones de autor en una nota adhesiva y el modelo escribe el siguiente capítulo cuando se lo pides. Puedes hacer clic en cualquier parte del texto para cambiarlo, o escribir tú el primer capítulo.

- **Integración**: app en su propia pestaña **Story Writer** dentro de **Home**.
- **Dónde funciona**: Home.
- **Ajustes clave**: instálala, reinicia cuando se te pida, abre **Home → Story Writer** y elige una conexión de texto en su barra lateral. Las historias se guardan en tu servidor de Marinara. Puedes empezar otras nuevas, volver a las anteriores y descargarlas como Markdown o texto sin formato.
- **Guía completa**: [guía del paquete Story Writer](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/story-writer/README.md).

### Otome Hearth

Un juego otome para un solo jugador hecho con tus personajes. Los intereses amorosos recuerdan lo que elegiste, te envían mensajes, tienen citas contigo y desbloquean historias secundarias y atuendos con la Starlight que ganas jugando, sin pagos con dinero real ni temporizadores de energía.

- **Integración**: app en su propia pestaña **Otome Hearth** dentro de **Home**.
- **Dónde funciona**: Home.
- **Disponibilidad**: necesita Engine **2.5.1+** (por debajo de 4.0.0). Pide acceso a conexiones de red, rutas del servidor, almacenamiento local y una interfaz de pestaña de **Home**.
- **Ajustes clave**: instálala, reinicia cuando se te pida y luego abre **Home → Otome Hearth**. Dentro de la app configuras las biblias de personajes, los límites de contenido **Lines & veils** y el seguimiento opcional **Remind me** (Recuérdamelo).
- **Guía completa**: [guía del paquete Otome Hearth](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/otome-forge/README.md).

### Saucelings

Una mascota virtual en **Home → Saucelings** y en los widgets de Home. Elige a uno de tus personajes como cuidador para que alimente a la mascota, juegue con ella y la mime según el horario del personaje. Tú cuidas de la mascota cuando el cuidador no lo hace.

- **Integración**: app en su propia pestaña **Saucelings** y widgets de Home dentro de **Home**.
- **Dónde funciona**: Home.
- **Disponibilidad**: necesita Engine **2.5.0+** (por debajo de 4.0.0). Pide acceso al contexto del prompt del chat, a rutas del servidor, al almacenamiento local y a interfaces de pestaña y de widget de **Home**.
- **Ajustes clave**: instálala, reinicia cuando se te pida y luego abre **Home → Saucelings** para cuidar a la mascota desde **Nook**, **Journal**, **Album**, **Menagerie** y **Settings**.
- **Guía completa**: [guía del paquete Saucelings](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/saucelings/README.md).

## Writer agents

Los Writer agents dan forma a la historia o a la prosa. Añaden orientación antes de la respuesta o limpian la respuesta después.

### Prose Guardian

Reescribe la última respuesta para eliminar palabras prohibidas y repeticiones sin cambiar el significado. Úsalo para evitar que un modelo repita frases o abuse de una palabra.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: cuadros de texto **Banned words** (palabras prohibidas; valor predeterminado `ozone`), **Prefer in writing** (preferir en la escritura) y **Remove from writing** (quitar de la escritura). **Hold message until rewrite** (retener el mensaje hasta reescribir; activado de forma predeterminada) oculta la respuesta hasta que termina la limpieza. Cuando está desactivado, primero aparece la respuesta original y después se sustituye por la versión corregida.

### Continuity Checker

Corrige errores concretos de lógica en la última respuesta, como un personaje en dos lugares a la vez o una línea de tiempo rota. Cuando encuentra problemas, corrige la respuesta y enumera las correcciones en **Agent activity** (Actividad de los agentes).

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: interruptor **Hold message until rewrite**.

### Card Evolution Auditor

Observa cómo cambia un personaje durante el juego y sugiere ediciones a la tarjeta de ese personaje. Nunca edita automáticamente. Cada sugerencia abre la ventana **Review character card updates** (revisar actualizaciones de la tarjeta de personaje) para que la apruebes o la rechaces.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: se ejecuta una vez cada 8 mensajes del usuario y del asistente de forma predeterminada. Consulta [Aprobaciones de agentes y el Agent suite](approvals-and-agent-suite.md).

### Narrative Director

Crea un único empujón para la historia cuando lo pides. Cuando este agente está activo en un chat de Roleplay, aparece un botón **Push story** (empujar la historia). Haz clic en él para aplicar un impulso a la siguiente respuesta, que entonces hace avanzar la trama o añade una sorpresa.

- **Fase**: Pre-generation.
- **Dónde funciona**: solo Roleplay.
- **Ajustes clave**: no hay un ajuste de empuje. Haz clic en **Push story** encima del cuadro de mensaje y elige **Naturally** (De forma natural; hace avanzar los hilos actuales) o **Randomly** (De forma aleatoria; añade una sorpresa plausible) para la próxima respuesta. También puede mantener un arco oculto a largo plazo llamado **Secret plot** (trama secreta). Consulta [Narrative Director y Secret plot](../roleplay/narrative-director.md).

### Knowledge Retrieval

Analiza los lorebooks que elijas, y cualquier archivo que subas, antes de la respuesta. Resume las partes que importan y añade ese resumen al prompt. Un lorebook es un conjunto de datos de trasfondo sobre tu mundo. Es una búsqueda ligera y no necesita una base de datos aparte.

- **Fase**: Pre-generation.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Use chat-active lorebooks** (usar los lorebooks activos del chat), un selector **Fixed source lorebooks** (lorebooks de fuente fija) y la carga de archivos. No lo ejecutes junto con Knowledge Router, ya que se solapan. Consulta [Fuentes de conocimiento](knowledge-sources.md).

### Knowledge Router

Una alternativa más económica a Knowledge Retrieval. Lee descripciones cortas de las entradas de tu lorebook y añade palabra por palabra las entradas que coinciden. Funciona mejor cuando las entradas tienen buenas descripciones.

- **Fase**: Pre-generation.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Use chat-active lorebooks** y un selector **Fixed source lorebooks**. Una insignia de cobertura muestra qué porcentaje de las entradas de origen tiene una descripción. Consulta [Fuentes de conocimiento](knowledge-sources.md).

## Tracker agents

Los Tracker agents mantienen un registro continuo de la escena, los personajes y tus estadísticas. **Add as prompt section** (añadir como sección del prompt) añade la salida más reciente de un agente al prompt para que el modelo se mantenga coherente. Está activado de forma predeterminada en todos los trackers excepto Expression Engine, Background, Quartermaster, Relationship Tracker y Memory Nag. Los tres últimos añaden su propio contexto.

### World State

Registra la fecha, la hora, el clima, la ubicación, la temperatura y tus propios campos del mundo. Esto mantiene la escena anclada para que el modelo no olvide dónde y cuándo ocurre la historia.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Add as prompt section** (activado de forma predeterminada).

### Expression Engine

Lee la emoción en la última respuesta y elige un sprite (imagen del personaje) o expresión que coincida para el personaje. Un sprite es una imagen del personaje que se muestra en la escena. Úsalo para arte de personaje de pie que cambia con el estado de ánimo.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Sprite source** (fuente de los sprites; **Expressions**, **Full-body** o ambos), un interruptor **Expression avatars** (avatares de expresión), un selector **Sprite owners** (dueños del sprite) y controles deslizantes de tamaño y opacidad. Consulta [Sprites de personaje](../characters/sprites.md).

### Quest Tracker

Gestiona los objetivos de misión, su finalización y las recompensas. Úsalo para el juego estilo aventura donde quieres una lista de tareas visible.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Add as prompt section** (activado de forma predeterminada).

### Background

Elige el mejor fondo para la escena actual entre los fondos que has subido. No genera imágenes. Usa Illustrator para generar fondos de escena.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: los controles estándar de conexión del agente y de contexto. Solo elige entre las imágenes que ya están en tu biblioteca de fondos.

### Character Tracker

Registra los personajes presentes, con su estado de ánimo, acciones, apariencia, atuendo, pensamientos y estadísticas por personaje como los HP. También puede crear retratos para personajes nuevos que no tienen ninguno.

Una tarjeta que describe a varias personas, como una tarjeta de escenario con un reparto, se puede seguir persona por persona. Marca a cada persona en el texto de la tarjeta con un encabezado `[CHARACTER: Name]` o un campo `Name:`. Cada miembro conserva su propio nombre, estado de ánimo, atuendo, pensamientos y retrato. No comparten el retrato de la tarjeta. Una entrada antigua con el nombre de la tarjeta permanece hasta que el rastreador informe de un miembro individual que la sustituya. Los personajes añadidos manualmente conservan su identidad manual.

Cuando un personaje vuelve después de salir de la escena, el rastreador reutiliza sus últimas estadísticas y campos personalizados guardados. Los personajes asociados a tarjetas también reciben sus reservas y atributos RPG configurados. En un grupo de Roleplay en modo Merged, los personajes presentes también pueden definir qué tarjetas de personaje están activas en la siguiente respuesta. Consulta [Automatizar personajes activos](../chats/group-chats.md#automate-active-characters-merged-only).

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Add as prompt section** (activado de forma predeterminada) y un ajuste opcional **Auto-generate NPC avatars** (generar automáticamente avatares de NPC) con su propio selector de conexión de imágenes. **Include the outfit in portraits** (Incluir el atuendo en los retratos) está activado de forma predeterminada. Desactívalo para dibujar los retratos solo a partir del **Aspecto** del personaje. **Change outfits and forms from the story** (Cambiar los atuendos y las formas según la historia), desactivado de forma predeterminada en **Wardrobe** (Vestuario), permite al tracker cambiar un personaje del chat al atuendo o la forma correspondiente del vestuario de su tarjeta cuando la historia cambia su ropa o lo transforma, o volver a quitárselo, para que sus sprites sigan el cambio (consulta [Dejar que Character Tracker cambie los atuendos](../characters/wardrobe.md#let-the-character-tracker-change-outfits)). Su **Wardrobe instruction** (Instrucción de vestuario) se añade después del prompt del tracker y se puede editar. Un agente personalizado que devuelve resultados de Character Tracker y puede editar trackers tiene el mismo ajuste. **Character fields** (Campos de personaje) tiene un interruptor para **Emoji**, **Mood**, **Look**, **Outfit**, **Thoughts** y **Stats**, todos activados de forma predeterminada. Un campo que desactivas queda fuera del prompt del rastreador, las tarjetas de personaje, las tarjetas del grupo en Game mode y el estado del rastreador que se envía a los prompts del chat, los agentes y las herramientas personalizadas, en todos los chats (Storyboard sigue leyendo los valores guardados). Los valores guardados antes permanecen y vuelven a aparecer cuando activas el campo de nuevo. Los retratos de NPC nuevos se dibujan a partir de **Look**, así que déjalo activado si usas **Auto-generate NPC avatars**. **Default custom fields** (Campos personalizados predeterminados) admite un nombre por línea. Los personajes que el rastreador añade a partir de entonces reciben esos campos personalizados, y se le pide al rastreador que los rellene en la actualización que los añade. Los personajes que ya sigue conservan los campos que tienen.

### Beholder

Registra la ropa de cada personaje por zona del cuerpo, los objetos que lleva en las manos, las heridas, las partes del cuerpo que faltan, las zonas que se indican expresamente como desnudas y las especies no humanas. Su última instantánea validada aparece en el panel de Beholder dentro de **Chat settings** de Roleplay. Marinara envía esa instantánea junto con la siguiente llamada de seguimiento de Beholder y la siguiente respuesta principal.

- **Fase**: Post-processing.
- **Dónde funciona**: solo Roleplay.
- **Ajustes clave**: añádelo en **Chat settings → Agents → Tracker agents** (Ajustes del chat → Agentes → Agentes de seguimiento) y luego abre **Configure Beholder** para elegir su conexión, modelo, prompt, contexto y límites de salida. **Add as prompt section** está activado de forma predeterminada.
- **Plantilla de prompt**: elige la plantilla que corresponda al modelo de la conexión de Beholder. Marinara no puede detectar el modelo, así que la elección es manual. Una elección equivocada no es fatal, pero da peores resultados.
  - **SOTA model — one prompt** (modelo SOTA — un prompt, predeterminado): una llamada que cubre todos los campos registrados. Usa un modelo general potente.
  - **Beholder local model — five passes** (modelo local Beholder — cinco pasadas): cinco llamadas acotadas, una por categoría registrada, para el extractor [Beholder](https://huggingface.co/GetBeholder/Beholder-GGUF) entrenado específicamente para esta tarea y servido en tu computadora (por ejemplo, `Beholder-Q8_0.gguf` mediante koboldcpp o llama.cpp). Ese modelo responde una categoría a la vez, por lo que la plantilla de un solo prompt devuelve un estado parcial. Funciona sin conexión y sin costo.
- **Origen**: adaptado de [GetBeholder/Beholder-ME](https://github.com/GetBeholder/Beholder-ME), con licencia AGPL-3.0-only. El paquete oficial no carga el DOM, el sondeo ni el entorno de almacenamiento local de la extensión antigua.

### Persona Stats

Registra barras de estado para tu propio personaje, como Satiety, Energy e Hygiene, además de las barras personalizadas que añadas y una línea de estado. También puede seguir las reservas de RPG de tu persona, un atuendo y campos personalizados. Úsalo en partidas de supervivencia o de simulación de vida.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**. **Add as prompt section** está activado de forma predeterminada. **Change outfits and forms from the story** (Cambiar los atuendos y las formas según la historia), en **Wardrobe**, está desactivado de forma predeterminada. Si lo activas, el agente elige el atuendo o la forma correspondiente del vestuario de la persona cuando la historia le cambia la ropa o la transforma, igual que hace Character Tracker para los personajes (consulta [Vestuario: atuendos y transformaciones](../characters/wardrobe.md)). **Persona fields** (Campos de la persona) tiene interruptores para **Status**, **Status bars**, **RPG pools** (Reservas de RPG), **Outfit** y **Custom fields**. **Status** y **Status bars** están activados de forma predeterminada y los demás, desactivados. Para las barras de estado, el agente también lee **Minimum** (Mínimo), **Bad end** (Extremo malo) y **Tracking note** (Nota de seguimiento) de cada barra en la tarjeta de la persona. **RPG pools** sigue HP, MP y las demás reservas de las estadísticas de Roleplay de tu persona en cada chat, a partir de sus valores en la persona. Los atributos conservan los valores definidos allí. **Outfit** es una línea breve sobre lo que lleva puesto tu persona, aparte del vestuario. Para **Custom fields**, escribe un nombre por línea en **Custom field names** (Nombres de campos personalizados). Los chats sin campos de la persona empiezan con esa lista y con los **Tracker custom fields** (Campos personalizados del tracker) de tu persona, y el agente rellena los valores. Si desactivas un campo, se omite del prompt del agente, de los trackers y del estado de los trackers que se envía en los prompts de todos los chats. Los valores guardados se conservan y vuelven a aparecer al reactivar el campo. Consulta [Colores del personaje y Estadísticas de Roleplay](../characters/colors-and-stats.md).

### Custom Tracker

Registra campos que defines tú mismo, como monedas, contadores o marcadores. Úsalo cuando los trackers integrados no cubren algo que tu historia necesita.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Add as prompt section** (activado de forma predeterminada).

### Inventory Tracker

Sigue el dinero, el equipo puesto y los objetos que llevas en tres listas estructuradas. Los nombres duplicados se combinan y las filas bloqueadas no cambian en las siguientes ejecuciones del tracker.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Add as prompt section** (activado de forma predeterminada). El HUD y el Tracker panel permiten editar y bloquear cada nombre y cantidad.

### Quartermaster

Gestiona el inventario de la persona activa, los espacios de equipo, las cantidades de objetos, las ubicaciones de almacenamiento y los atuendos guardados. Lee la historia después de las respuestas y aplica los cambios de objetos. Un panel flotante y el Tracker panel te permiten editar el mismo inventario a mano. Las imágenes de objetos y atuendos son opcionales.

- **Fase**: Post-processing, con contexto del inventario para las respuestas posteriores.
- **Dónde funciona**: Roleplay. Sigue a la persona activa, no a los miembros del grupo ni a los NPC (personajes no jugadores).
- **Disponibilidad**: requiere Engine **2.5.3+**.
- **Configuración**: instálalo y reinicia cuando se te pida. En cada chat de Roleplay, activa los agentes en **Chat settings → Agents**, añade Quartermaster en **Tracker agents** y elige su conexión al modelo. Abre el panel flotante desde el botón situado encima del Tracker panel.
- **Controles principales**: equipar y almacenar objetos, guardar atuendos, restaurar el inventario o deshacer cambios recientes del tracker, y exportar o importar la configuración de un chat. La generación de imágenes usa su propia conexión de imágenes. Consulta la [guía del paquete Quartermaster](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/quartermaster/README.md) antes de activar la macro de apariencia o el reemplazo del avatar.

### Relationship Tracker

Mantiene una red editable de relaciones entre las tarjetas de personaje de un chat de grupo de Roleplay, además de la opinión que cada personaje tiene de la persona activa. Las relaciones son positivas, neutrales, negativas o complicadas. Los bloqueos manuales protegen tus ediciones frente a cambios automáticos.

- **Fase**: Post-processing, con contexto de relaciones para las respuestas posteriores.
- **Dónde funciona**: chats de grupo de Roleplay.
- **Disponibilidad**: requiere Engine **2.4.4+** (< 4.0.0).
- **Configuración**: instálalo y reinicia cuando se te pida. En cada chat de Roleplay, activa los agentes en **Chat settings → Agents**, añádelo en **Tracker agents** y elige su conexión al modelo. La red aparece en el Tracker panel. Selecciona allí **All relationships** (Todas las relaciones) o **Scene-only relationships** (Solo relaciones de la escena) una vez para iniciar el chat.
- **Controles principales**: **All relationships** o **Scene-only relationships** para el contexto del prompt, **Update from history** (Actualizar desde el historial) para analizar los mensajes recientes, edición y bloqueo manuales, y **Resume automatic updates** (Reanudar actualizaciones automáticas). **Context size** (Tamaño del contexto; 5 mensajes de forma predeterminada), **Presence lookback** (Historial de presencia; 15 de forma predeterminada) y el número de mensajes del análisis del historial son controles separados. Consulta la [guía del paquete Relationship Tracker](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/relationship-tracker/README.md).

### Memory Nag

Mantiene un almacén breve y editable de recuerdos para cada chat de Roleplay. Escanea el chat en lotes, organiza los recuerdos por participantes actuales y anteriores, y mueve los recuerdos resueltos a una lista Resolved desde la que puedes restaurarlos. Un recuerdo puede conservar literalmente una línea breve de diálogo cuando las palabras exactas importan.

Después de cada respuesta, Marinara usa coincidencias de palabras para entregar al tracker solo los recuerdos activos más relevantes. El tracker decide si la escena requiere un recordatorio y solo puede elegir entre esos recuerdos. No puede crear un recuerdo nuevo durante la recuperación.

- **Fase**: Post-processing.
- **Dónde funciona**: solo Roleplay.
- **Ajustes clave**: **Vault scan connection** (de forma predeterminada, la conexión del Agent), **Messages per batch** (20), **Maximum memories created per character** (10), **Maximum memories considered per character** (5) y **Maximum memories injected** (3). Usa **Create memories** (Crear recuerdos) para el primer escaneo del historial y **Open vault** para buscar, añadir, editar, resolver, restaurar o eliminar recuerdos.
- **Colocación en el prompt**: sin un marcador del preset, los recordatorios elegidos se añaden al prompt de la siguiente respuesta dentro de `<context><memory_nags>…</memory_nags></context>`. Añade una sección Memory Nag Agent para colocarlos tú.
- **Datos**: el almacén pertenece a un solo chat y se conserva si el paquete se desactiva o se desinstala. Eliminar un recuerdo es permanente y siempre pide confirmación antes.

### World Maps

Añade a una historia ubicaciones anidadas y vínculos espaciales. Creas regiones, áreas, salas y conexiones, te mueves entre ubicaciones, y tu ubicación actual se añade al prompt como contexto. Game mode también obtiene una vista de mapamundi.

- **Integración**: paquete de funciones con interfaz de mapas y contexto del chat, en lugar de un agente de fase de generación.
- **Dónde funciona**: Roleplay y Game.
- **Ajustes clave**: actívalo para un chat de Roleplay en **Chat settings → Agents**, o selecciónalo al crear una partida y gestiónalo en los ajustes de esa partida. Instalarlo o quitarlo requiere reiniciar.
- **Guía completa**: [World Maps: configuración, creación y viajes](hierarchical-maps.md).

## Misc agents

Los Misc agents añaden extras como imágenes, música, reacciones del público y actualizaciones de tarjetas. Este grupo también incluye paquetes de funciones como Calls, Storyboard y 2D y 3D Avatars, y los juegos de chat de Conversation (de Last Card a Five Letters), que **Agent organizer** enumera en **Chat games**.

### Echo Chamber

Simula un público en vivo que reacciona a tu escena, en un widget flotante **Echo** en el área del chat. Revela una reacción nueva cada 30 segundos de forma predeterminada. Puedes cambiarlo en sus ajustes, de 1 a 300 segundos.

- **Fase**: Parallel.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: elige un estilo como **AO3 / Wattpad**, **Twitter / Reddit**, **4chan**, **Constructive**, **Hype squad** o **Harbingers**. El widget tiene **Re-run Echo Chamber** (volver a ejecutar Echo Chamber) y **Clear messages** (borrar mensajes).

### Long-Term Memory

Extrae recuerdos duraderos de los mensajes del chat, los resúmenes del chat, los registros de personajes y los lorebooks a un almacén propio del paquete y luego recupera el contexto pertinente antes de la respuesta principal. Permite explorar el almacén, importar fuentes, revisar borradores pendientes y colocar el contexto mediante un marcador del preset.

- **Integración**: paquete de funciones con contexto previo a la generación e interfaz para gestionar la memoria.
- **Dónde funciona**: Conversation, Roleplay y Game.
- **Ajustes clave**: presupuesto de tokens de recuperación (128–16.384), umbral de puntuación, contexto de mensajes recientes (1–20), estilo de recuperación, pesos de búsqueda, inclusión de recuerdos resueltos, preámbulo de recuperación, ajustes de extracción, límites de fuentes, plantillas de prompt, extracción de palabras clave mediante IA y extracción en Game mode.
- **Datos**: usa **Back up** (hacer copia de seguridad) y **Restore a backup** (restaurar una copia) en el menú **⋯** de Memory vault para exportar o sustituir el almacén, los borradores y los ajustes. **Delete all data** (Borrar todos los datos) elimina de forma permanente los recuerdos, los borradores, la actividad y los índices, pero conserva los ajustes. Al desinstalarlo se conserva el almacén para una reinstalación posterior. Instalarlo, actualizarlo o quitarlo requiere reiniciar.
- **Compatibilidad**: Engine `2.5.3` hasta antes de `4.0.0`. Permisos: `agent-runtime`, `chat-read`, `chat-write`, `routes`, `storage`, `ui`.

### Illustrator

Crea imágenes y videos. Escribe prompts visuales para los momentos importantes y los envía a tu servicio de imágenes o de video.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay. Game mode usa el interruptor **Game Illustrator** (Ilustrador del juego) de **Chat settings** en su lugar, y al instalar Illustrator también se añaden los selfies de Conversation.
- **Ajustes clave**: **Image run interval** (intervalo de generación de imágenes) y **Video run interval** (intervalo de generación de videos), definidos por chat (consulta [Controlar con qué frecuencia dibuja](../media/illustrator-agent.md#control-how-often-it-draws)). Los ajustes incluyen **Prompt model**, **Image style**, **Attach card appearance** y **Send avatar references**. Para la configuración completa, consulta [Agente Illustrator](../media/illustrator-agent.md).

### Lorebook Keeper

Crea y actualiza entradas de lorebook a partir de datos importantes de tu chat, para que tus notas del mundo crezcan a medida que juegas.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay. En Game mode, una variante de fin de sesión llamada **Game session keeper** hace el mismo trabajo.
- **Ajustes clave**: se ejecuta una vez cada 8 mensajes del usuario y del asistente de forma predeterminada. **Target lorebook** (lorebook de destino) elige a dónde van las entradas, con una opción de selección automática. Los prompts avanzados pueden devolver el nombre de un lorebook editable o un alias como `world`, `npc`, `scene` o `player`. Los destinos de alias que faltan se crean y se vinculan al chat. Si no se indica un destino, Lorebook Keeper escribe en un solo lorebook como antes.

### Combat

Gestiona el combate: la iniciativa, los HP y el orden de turnos. Cuando está activo, aparece un botón **Encounter** (encuentro) encima del cuadro de mensaje.

- **Fase**: Parallel.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: incluye una herramienta de tirada de dados para resolver los turnos.

### Immersive HTML

Añade elementos visuales dentro del mundo a la última respuesta, como una nota o pantalla con estilo, sin cambiar la historia.

- **Fase**: Post-processing.
- **Dónde funciona**: solo Roleplay.
- **Ajustes clave**: interruptor **Hold message until rewrite**.

### Music DJ

Lee el estado de ánimo de la escena y reproduce música que coincida. Puede usar Spotify, YouTube o archivos de audio locales.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay y Game. En Conversation, los personajes ponen canciones con el comando **Music** (Música).
- **Ajustes clave**: un ajuste **Music player** (reproductor de música) elige el proveedor, y cada proveedor necesita su propia configuración. Para los pasos completos de Spotify, YouTube y música local, consulta [Music DJ](../media/music.md).

### Haptic Feedback

Lee la narración y controla en tiempo real los juguetes íntimos conectados a través de Intiface Central. Intiface Central ya debe estar en ejecución con un juguete conectado antes de que actives este agente.

- **Fase**: Post-processing.
- **Dónde funciona**: Conversation, Roleplay y Game.
- **Ajustes clave**: una opción **Touch sensitivity** (sensibilidad al tacto; **Subtle**, **Standard** o **Intense**) y un campo **Intiface URL**. La sensibilidad orienta las elecciones del agente sin limitar el rango de intensidad disponible de `0.0-1.0`. Para la configuración completa, consulta [Configuración de Haptic Feedback](../integrations/haptic-feedback.md).

### CYOA Choices

Añade botones de elección "What will you do?" (¿qué harás?) en los que puedes hacer clic después de cada respuesta, para dar una sensación de aventura del tipo "elige tu propia aventura" (CYOA). Cada botón contiene una acción completa que puedes enviar con un clic.

- **Fase**: Post-processing.
- **Dónde funciona**: Roleplay.
- **Ajustes clave**: **Edit** (editar) para reescribir las elecciones y **Re-roll** (volver a generar) para generar unas nuevas. **Guided** (Guiado) abre una ventana en la que escribes qué deben hacer las nuevas elecciones y luego las vuelve a generar siguiendo lo que escribiste. Activa **Add CYOA choices to draft** (Añadir las opciones CYOA al cuadro de mensaje en lugar de enviarlas) en **Settings → General → Input & editing** (Configuración → General → Entrada y edición) para que las elecciones en las que hagas clic vayan a tu cuadro de mensaje.

### Storyboard

Planifica storyboards (secuencias de viñetas) fijos o animados a partir de intercambios de Roleplay ya terminados y de la narración de Game. Los pasos de planificación separados y el formato adaptado a cada proveedor conservan el orden de la historia, la identidad de los personajes y el estilo elegido en los fotogramas clave y los videos.

- **Integración**: paquete de agente; Game y Roleplay usan sus plantillas de prompt y sus ajustes a través de la integración de Storyboard del Engine.
- **Dónde funciona**: Roleplay y Game.
- **Ajustes clave**: planificadores de imagen fija o de animación, conexiones de imagen y de video, cantidad de fotogramas clave, duración, modo de visualización, manejo de las referencias de personaje, plantillas de episodio y de estilo de Roleplay, y plantillas de ilustración y de video de Game.
- **Compatibilidad**: Engine `2.4.2` hasta antes de `4.0.0`. Permisos: `agent-runtime`, `chat-read`, `prompt-context`, `storage`, `ui`. No requiere reiniciar.
- **Guía completa**: [El agente Storyboard: Roleplay y Game mode](../game/storyboard.md).

### 2D Avatars

Muestra personajes y personas como avatares 2D animados que parpadean, hablan y cambian de cara con cada respuesta. Un avatar puede ser de sprites al estilo PNGTuber (tus sprites de expresión con imágenes de parpadeo y de habla) o un archivo de avatar de malla (`.mavatar`).

- **Integración**: paquete de agente. El Engine dibuja los avatares. No envía solicitudes adicionales a tus conexiones de IA mientras chateas.
- **Dónde funciona**: Roleplay y Game, para personajes y personas.
- **Disponibilidad**: en **Agent organizer** para todas las instalaciones. Necesita Marinara Engine 2.5.1 o posterior.
- **Ajustes clave**: configura cada avatar en la página del agente en **Agents**. El agente también incluye los prompts que crean imágenes de parpadeo y de habla, y un avatar de malla, a partir de un sprite.
- **Compatibilidad**: Engine `2.5.1` hasta antes de `4.0.0`, Capability API 1.73. Permisos: `agent-runtime`, `chat-read`, `storage`, `ui`. No requiere reiniciar.
- **Guía completa**: [Avatares 2D y 3D](avatars.md).

### 3D Avatars

Muestra personajes y personas como modelos 3D animados que parpadean, hablan y cambian de cara con cada respuesta. Admite modelos VRM (`.vrm`, versiones 0.x y 1.0) con una animación en reposo opcional (`.vrma`), modelos MMD PMX y modelos GLB y FBX con rigging cuyos huesos se asignan por su nombre.

- **Integración**: paquete de agente. El Engine dibuja los avatares. No envía solicitudes adicionales a tus conexiones de IA mientras chateas.
- **Dónde funciona**: Roleplay y Game, para personajes y personas.
- **Disponibilidad**: en **Agent organizer** para todas las instalaciones. Necesita Marinara Engine 2.5.1 o posterior.
- **Ajustes clave**: configura cada avatar en la página del agente en **Agents**.
- **Compatibilidad**: la misma que 2D Avatars.
- **Guía completa**: [Avatares 2D y 3D](avatars.md).

### Calls

Añade llamadas de audio y video en vivo con los personajes de Conversation: llamadas que inicias tú, llamadas entrantes, transcripciones solo de llamada, texto a voz, entrada de micrófono y clips de video del personaje.

- **Integración**: paquete de funciones de Conversation con controles en la barra de herramientas, en el chat y en Chat settings.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: abre **Chat settings → Agents → Calls** para activar las llamadas y elegir el comportamiento del habla, el micrófono, el timbre y el video. Consulta [Llamadas de audio y video de Conversation](../conversation/calls.md). Instalarlo o quitarlo requiere reiniciar.

### Last Card

Añade una mesa con reglas aplicadas para Last Card, un juego de cartas de combinar colores y números, para ti y los personajes de Conversation, con reglas de la casa y de dos a diez jugadores.

- **Integración**: paquete de juego de Conversation.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: inícialo desde el selector de juegos o con `/lastcard` y luego elige los jugadores y las reglas de la casa. Instalarlo requiere reiniciar. Quitarlo no.

### Chess

Añade un tablero de Chess uno contra uno con comprobación de movimientos legales, detección de jaque y jaque mate, piezas capturadas y turnos del oponente dentro de personaje.

- **Integración**: paquete de juego de Conversation.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: inícialo desde el selector de juegos o con `/chess` y luego elige el oponente y tu bando. Instalarlo requiere reiniciar. Quitarlo no.

### Poker

Añade una mesa de Texas Hold'em para dos a ocho jugadores, con ciegas, rondas de apuestas, botes secundarios, showdowns y oponentes dentro de personaje.

- **Integración**: paquete de juego de Conversation.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: inícialo desde el selector de juegos o con `/poker` y luego elige los jugadores, las fichas iniciales y las ciegas. Instalarlo requiere reiniciar. Quitarlo no.

### 8-Ball Pool

Añade una mesa de billar uno contra uno con bolas lisas y rayadas, apuntado y fuerza del tiro, faltas, bola en mano y tiros del oponente dentro de personaje.

- **Integración**: paquete de juego de Conversation.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: inícialo desde el selector de juegos o con `/8ball` y luego elige el oponente. Instalarlo requiere reiniciar. Quitarlo no.

### Tic-Tac-Toe

Añade un tablero de Tic-Tac-Toe uno contra uno con marcas elegidas o aleatorias, manejo de turnos y detección de victoria y empate.

- **Integración**: paquete de juego de Conversation.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: inícialo desde el selector de juegos o con `/tictactoe` (alias `/ttt`) y luego elige el oponente y la marca. Instalarlo requiere reiniciar. Quitarlo no.

### Rock-Paper-Scissors

Añade una partida uno contra uno donde ambas elecciones permanecen ocultas hasta que se revelan.

- **Integración**: paquete de juego de Conversation.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: inícialo desde el selector de juegos o con `/rps` y luego elige el oponente y una partida al mejor de tres, cinco o siete. Instalarlo requiere reiniciar. Quitarlo no.

### Blackjack

Añade una mesa de Blackjack contra la banca para los personajes de Conversation.

- **Integración**: paquete de juego de Conversation.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: abre una mesa con `/blackjack` o cuando un personaje te invite a jugar, y activa **Blackjack** en **Chat settings → Agents → Commands** (Ajustes del chat → Agentes → Comandos) para que los personajes puedan empezar una partida por su cuenta. Instalarlo requiere reiniciar. Quitarlo, no.

### Five Letters

Añade una carrera diaria por adivinar una palabra de cinco letras con los personajes de Conversation.

- **Integración**: paquete de juego de Conversation.
- **Dónde funciona**: Conversation.
- **Ajustes clave**: inicia la partida del día con `/fiveletters` y activa **Five Letters** en **Chat settings → Agents → Commands** para que los personajes puedan empezar la partida del día por su cuenta. Instalarlo requiere reiniciar. Quitarlo, no.

## Guías relacionadas

- [Descripción general de los agentes](agents-overview.md)
- [Agente Illustrator](../media/illustrator-agent.md)
- [Music DJ](../media/music.md)
- [Configuración de Haptic Feedback](../integrations/haptic-feedback.md)
- [Fuentes de conocimiento](knowledge-sources.md)
- [Narrative Director y Secret plot](../roleplay/narrative-director.md)
- [Llamadas de audio y video de Conversation](../conversation/calls.md)
- [Juegos de mesa de Conversation](../conversation/table-games.md)
