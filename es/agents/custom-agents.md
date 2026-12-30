# Crear agentes personalizados

Un agente personalizado es un ayudante que escribes tú: tus propias instrucciones, cuándo se ejecuta y qué puede cambiar. Construye uno cuando ningún [agente descargable](built-in-agents.md) haga lo que quieres. Si un agente instalado se acerca a lo que buscas, pasa el cursor sobre su tarjeta en el panel **Agents** (Agentes) y haz clic en **Copy agent** (Copiar agente) para obtener una copia editable.

Antes de empezar: lee [Agentes: ayudantes de IA para tus chats](agents-overview.md). Construir un agente no lo ejecuta. Lo añades a un chat después. Los agentes personalizados funcionan en todos los modos de chat.

## Crear un agente personalizado

1. Abre el panel **Agents**.
2. Haz clic en **Add** (Añadir), el icono del signo más, cerca de la parte superior. Se abre el editor de agentes a página completa.
3. Escribe un nombre en el campo de título, por ejemplo `Weather Reporter`.
4. Rellena **Description** (Descripción) y **Author** (Autor).
5. Elige una **Pipeline phase** (Fase del pipeline). Consulta [Pipeline phase](#pipeline-phase).
6. Activa los poderes que necesita en **Custom agent abilities** (Habilidades del agente personalizado).
7. Elige un **Result type** (Tipo de resultado) que coincida con lo que produce el agente. Si tienes dudas, elige **Context injection**. No necesita ninguna habilidad ni un formato de salida estricto.
8. Escribe sus instrucciones en **Prompt template** (Plantilla de prompt).
9. Haz clic en **Save** (Guardar) en la barra superior. Aparece una insignia verde **Saved**.

El agente aparece ahora en la sección **Custom agents** (Agentes personalizados) del panel **Agents**. Para usarlo, abre un chat, ve a **Chat settings** (Ajustes del chat), activa **Enable agents** (Activar agentes) y añade el agente desde **Custom agents**.

## Pipeline phase

**Pipeline phase** establece cuándo se ejecuta el agente.

- **Pre-generation**: antes de la respuesta. Puede añadir contexto o cambiar el prompt (las instrucciones enviadas a la IA).
- **Parallel**: al mismo tiempo que la respuesta. No puede ver la respuesta terminada.
- **Post-processing**: después de la respuesta. Puede leer la respuesta y, para algunos tipos de resultado, editarla.

Algunos tipos de resultado obligan a una fase. **Text rewrite** cambia a **Post-processing**. **Prompt patch** y **Character activity** cambian a **Pre-generation**.

Los agentes de Post-processing también obtienen una sección **Turn data access** (Acceso a datos del turno) con dos interruptores, **Pre-generation injections** y **Parallel agent results**. Actívalos para que el agente pueda leer lo que otros agentes produjeron en el mismo turno.

## Custom agent abilities

Las habilidades son poderes que se activan de forma opcional. Cada una permanece bloqueada hasta que activas su interruptor.

- **Create lorebooks** (Crear lorebooks): crear un nuevo lorebook (libro de trasfondo) hecho por el agente cuando su salida de trasfondo no tiene destino.
- **Edit lorebooks** (Editar lorebooks): escribir entradas de lorebook o devolver resultados de actualización de lorebook.
- **Edit chat messages** (Editar mensajes del chat): reemplazar el texto del mensaje generado o añadirle opciones de continuación.
- **Edit trackers** (Editar trackers): actualizar el estado del tracker (agente de seguimiento) del juego, del personaje, de la persona o personalizado.
- **Change frontend styling** (Cambiar el estilo de la interfaz): aplicar un estilo visual temporal durante la generación.
- **Change chat backgrounds** (Cambiar los fondos del chat): cambiar y guardar el fondo de un chat.
- **Change character sprites** (Cambiar los sprites de personajes): cambiar las expresiones de personajes y personas que se muestran en el chat.
- **Control media playback** (Controlar la reproducción multimedia): controlar Spotify, YouTube o la música local.
- **Control haptic devices** (Controlar dispositivos hápticos): enviar comandos limitados a un dispositivo háptico conectado.
- **Edit about me details** (Editar los detalles de About me): cambiar el texto About me específico del chat. Los cambios de tarjetas públicas siguen necesitando tu aprobación.
- **Trigger image generation** (Iniciar la generación de imágenes): enviar un prompt de imagen al generador de imágenes.
- **Access vectors and embeddings** (Acceder a vectores y embeddings): usar contexto de vectores. Los vectores permiten a Marinara buscar texto por su significado.
- **Edit the main prompt** (Editar el prompt principal): editar el prompt enviado al modelo principal.
- **Create character cards** (Crear tarjetas de personaje): proponer una nueva tarjeta de personaje. Solo se guarda después de que la revises y la aceptes.
- **Choose active chat characters** (Elegir los personajes activos del chat): elegir qué personajes adjuntos están activados para la respuesta actual de Conversation o Roleplay.

Si activas **Edit lorebooks**, aparece una sección **Lorebook writer**. Activa **Allow lorebook entry writes** y elige un lorebook en **Target lorebook**. El agente solo puede escribir en ese lorebook.

## Result type

**Result type** le dice a Marinara cómo leer la respuesta del agente. La mayoría de los tipos esperan JSON, un formato de texto escrito con llaves y comillas. Un tipo permanece atenuado hasta que activas la habilidad que necesita.

Tipos que no necesitan ninguna habilidad:

- **Context injection**: añade texto antes de la generación o registra una nota después de ella. El punto de partida más fácil.

Tipos que necesitan **Edit chat messages**:

- **Text rewrite**: reemplaza el texto del mensaje después de la respuesta.
- **Interactive choices**: añade opciones de continuación al mensaje.

Tipos que necesitan **Edit trackers** (para el formato exacto, consulta [Qué puede devolver un agente tracker](#what-a-tracker-agent-may-return)):

- **Character Tracker**: actualiza los personajes presentes.
- **Persona Stats**: actualiza las barras de estado y la línea de estado de tu persona.
- **Custom Tracker**: actualiza los campos de tu tracker personalizado, con los cambios o con una lista nueva completa.
- **Inventory Tracker**: actualiza las monedas, el equipo puesto y los objetos que llevas.
- **Game state**: actualiza datos de juego al estilo del estado del mundo.

Otros tipos, cada uno con su propia habilidad:

- **Lorebook update** (Edit lorebooks o Create lorebooks): crea o actualiza entradas de lorebook.
- **Image prompt** (Trigger image generation): pide al generador de imágenes que dibuje una escena.
- **Prompt patch** (Edit the main prompt): añade, antepone o reemplaza secciones del prompt.
- **Frontend style** (Change frontend styling): aplica un efecto de estilo temporal.
- **Background change** (Change chat backgrounds): elige y guarda un fondo disponible.
- **Sprite change** (Change character sprites): cambia las expresiones que se muestran en el chat.
- **Spotify control**, **YouTube control**, **Local music control** (Control media playback): controlan la reproducción.
- **Haptic command** (Control haptic devices): envía un comando limitado a un dispositivo háptico.
- **About me update** (Edit about me details): actualiza el texto About me específico del chat y propone ediciones públicas.
- **Character card creation** (Create character cards): propone una tarjeta de personaje editable para tu aprobación.
- **Character activity** (Choose active chat characters): selecciona las tarjetas de personaje que se usan para la respuesta actual. Se ejecuta antes de la respuesta y debe seleccionar al menos un personaje adjunto.

<a id="what-a-tracker-agent-may-return"></a>

### Qué puede devolver un agente tracker

Un agente que edita un tracker puede devolver solo lo que cambió o una lista nueva completa. Devolver los cambios es más corto, y el agente no puede eliminar un campo por omitirlo. Los ejemplos son de **Custom Tracker**. Parten de tres campos: `Coins` es 12, `Torches` es 3 y `Reputation` es neutral.

Para devolver cambios, pon los campos modificados y los nuevos en `updates` y los nombres de los que quieras eliminar en `removed`. Puedes usar uno sin el otro. Esta respuesta cambia `Coins`, añade `Rations`, elimina `Torches` y deja `Reputation` como está:

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

La forma corta omite `fields` y hace lo mismo:

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

Para reemplazar todos los campos, devuelve una lista. Después de esta respuesta solo quedan `Coins` y `Rations`. Una lista vacía elimina todos los campos:

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

Cuando nada cambió, el agente puede devolver `{}`.

- **Nombres**: Marinara encuentra un campo por su nombre. Las mayúsculas y los espacios de más no importan. Un campo sin nombre se ignora. Una lista completa guarda cada nombre tal como lo escribió el agente, salvo en un campo con un bloqueo, así que pide los nombres exactos.
- **Valores**: escribe el texto entre comillas. Un número funciona con o sin ellas: Marinara guarda `10` como el texto `"10"`.
- **Bloqueos**: un valor [bloqueado](../roleplay/hud-and-trackers.md#lock-mode) se queda como está. Ni `removed` ni una lista sin el campo lo eliminan. Esto es igual para todos los tipos de resultado de tracker.
- **Fase**: elige **Parallel** o **Post-processing**. Marinara no guarda el resultado de tracker de un agente en **Pre-generation**, y el editor muestra un aviso cuando combinas ambas cosas.
- **Dónde se ve**: en Roleplay, lo que guarda el agente aparece en el [HUD](../roleplay/hud-and-trackers.md#the-hud-widgets) y entra en el prompt principal. Para eso no necesitas el tracker descargable correspondiente. Allí puedes editar y bloquear los valores. En **Persona Stats**, los interruptores de **Persona fields** del propio agente deciden qué se ve mientras el agente descargable **Persona Stats** está desactivado.

Los demás tipos funcionan igual, con estas diferencias:

- **Character Tracker**: la clave es `presentCharacters`. Marinara encuentra un personaje por `characterId`, o por `name` cuando el agente no da un ID. Los detalles que faltan en `updates` se conservan. Una lista completa quita los personajes que omite. De los demás conserva solo los detalles que nombra, además de los campos personalizados y las estadísticas. Una lista vacía no cambia nada.
- **Persona Stats**: las claves son `stats` para las barras de estado y `status` para la línea de estado. El agente solo puede cambiar el valor de las barras que tiene tu persona. Una lista funciona como `updates`, así que las barras omitidas se conservan. Las barras nuevas y `removed` se ignoran. Un valor por encima del máximo de la barra se baja hasta ese máximo, y uno por debajo de su mínimo (0, salvo que la tarjeta de la persona defina otro) se sube hasta ese mínimo. `pools`, `outfit` y `customFields` funcionan cuando sus interruptores están activados en **Persona fields** (Campos de la persona).
- **Inventory Tracker**: las claves son `currencies`, `equipped` e `inventory`. Cada una acepta cambios o una lista completa, y una clave omitida conserva sus objetos. Un objeto añadido a `equipped` sale de `inventory`. La forma corta solo funciona con objetos que ya están en el tracker. Un solo objeto sin nombre, o con un `qty` menor que 1, hace que Marinara rechace toda la respuesta.
- **Game state**: las claves son `date`, `time`, `location`, `weather`, `temperature` y `worldCustomFields`. Una clave omitida o con valor `null` se queda como está. En `worldCustomFields`, una lista conserva los campos que omite, así que solo `removed` elimina uno. La forma corta no hace nada aquí.

### Permitir que un agente tracker lea los valores actuales

Un agente personalizado nuevo no ve los trackers. En **Context sources** (Fuentes de contexto), pon **Tracker data** (Datos de los trackers) en **All** (Todos), o en **Pick** (Elegir) y elige secciones como **Custom fields** (Campos personalizados). El agente recibe entonces los valores anteriores a la respuesta como JSON dentro de `<current_game_state>`. Con **Custom fields** elegido, se ve así:

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks` enumera los valores bloqueados. Puedes usar estos nombres en tu **Prompt template**, por ejemplo: "Actualiza los campos de `customTrackerFields` que cambiaron. Usa sus nombres exactos."

### Controles para agentes de imagen en un chat

Un agente con la habilidad **Trigger image generation** recibe dos controles adicionales en **Chat settings → Agents → Custom agents**.

- **Image model** (Modelo de imagen): sustituye la conexión de imagen de este agente solo en este chat. Déjalo en **Agent default** (Predeterminado del agente) para conservar el ajuste propio del agente. El **Image style** (Estilo de imagen) del chat también se aplica a las imágenes de los agentes personalizados.
- **Camera button**: crea una imagen ahora, sin esperar a las palabras clave de activación. Si la plantilla del agente se niega a escribir un prompt, recibes una notificación de error en lugar de una imagen.

## Activation keywords

De forma predeterminada, un agente se ejecuta con su cadencia normal (la frecuencia con la que se ejecuta). Las **Activation keywords** (Palabras clave de activación) omiten el agente a menos que la escena sea relevante, lo que ahorra tokens (fragmentos de texto).

1. En **Activation keywords**, escribe una palabra clave o frase por línea, como `tavern` o `secret door`.
2. Establece **Scan depth** en el número de mensajes recientes que se buscan. El valor predeterminado es 5 y el máximo es 200.

Entonces el agente solo se ejecuta cuando una palabra clave aparece en esos mensajes. Deja el cuadro vacío para desactivar el filtro. La cadencia y cualquier pregunta de activación siguen aplicándose.

Los agentes descargables tienen la misma sección. Consulta [Palabras clave y preguntas de activación](built-in-agents.md#activation-keywords-and-questions).

## Adjuntar herramientas

Un agente puede llamar a herramientas: funciones que la IA ejecuta para obtener o cambiar algo, y cuyo resultado luego lee. Esto también se llama function calling.

1. En el editor de agentes, abre **Tools / Function calling** y activa cada herramienta que quieras. La lista incluye herramientas integradas y las tuyas. Para construir una, consulta [Herramientas personalizadas](../extending/custom-tools.md).
2. En **Chat settings**, abre **Function calling** y activa **Enable tool use**. Sin él, las herramientas del agente permanecen desactivadas.

Los agentes importados nunca obtienen acceso a herramientas. Revisa un agente importado y luego selecciona tú sus herramientas.

Un agente recibe como máximo 16 rondas de llamadas a herramientas por ejecución (menos si el `MAX_TOOL_ROUNDS` del servidor es menor) y luego responde con lo que tenga. Un modelo que llama a las herramientas de una en una gasta una ronda en cada llamada, así que un agente que guarda muchas entradas debería hacer varias llamadas en una sola respuesta. Una ejecución de puesta al día de lorebook recibe hasta 64 rondas.

## Named prompt options

Un agente puede contener varias variantes de prompt, así que cada chat puede elegir una sin editar el agente.

1. En **Prompt template**, busca **Named prompt options** (Opciones de prompt con nombre).
2. Haz clic en **Add option** (Añadir opción).
3. Dale un nombre y una descripción corta, y luego escribe su prompt completo.

Cuando alguien añade el agente a un chat, un menú desplegable **Prompt mode** lista tus opciones. Si no añades ninguna opción, solo está disponible el prompt predeterminado.

<a id="other-settings"></a>

## Otros ajustes

- **Model override** (Modelo alternativo): usa un modelo distinto para este agente, por ejemplo uno más barato. Déjalo vacío para usar el modelo de la tarea **Agents** o, si no hay ninguno, el modelo del chat. El agente envía los parámetros de generación guardados en esa conexión. Consulta [Parámetros para agentes](../prompts/generation-parameters.md#parameters-for-agents).
- **Agent budget**: **Context size** es cuántos mensajes recientes lee el agente (5 de forma predeterminada). Lee cada mensaje completo. Si no caben todos en el contexto del modelo, primero se dejan fuera los más antiguos. **Max output tokens** es la cantidad de tokens reservados para la respuesta del agente (4096 de forma predeterminada, de 128 a 32768).
- **Add as prompt section**: hace que la salida más reciente del agente esté disponible como una sección que puedes colocar en un preset (ajuste guardado) de prompt.
- **Context sources** (Fuentes de contexto): lo que lee el agente además de sus instrucciones. **Characters** (Personajes) y **Persona** tienen tres opciones cada uno: **Off** (Desactivado), **Full card** (Tarjeta completa) o **Public face** (Imagen pública). **Public face** envía solo el nombre y el campo **Public face** de la tarjeta. Si ese campo está vacío, solo se envía el nombre. Para escribir uno, consulta [Personalidad e historia](../characters/creating-and-editing-characters.md#personality--story). Cuando varios agentes comparten una solicitud, cada fuente usa la opción más amplia entre ellos: **Full card**, luego **Public face** y después **Off**.
- **Previous output** (Salida anterior, en **Context sources**): el agente lee su última salida correcta. Con **JSON context output** (Salida de contexto en JSON), devuelve `{"text":"main prompt content","agent-context":"private continuation context"}`. Solo `text` entra en el prompt principal. **Hide output as spoilers** (Ocultar la salida como spoiler) mantiene contraídas las salidas guardadas. Las regeneraciones omiten el turno reemplazado, y los mensajes eliminados o los swipes inactivos no pueden aportar contexto.

Las macros como `{{user}}` y `{{char}}` funcionan en **Prompt template**. Consulta [Macros](../prompts/macros.md).

## Ejemplo trabajado

Este agente reescribe cada respuesta en inglés británico.

1. Ponle el nombre `British English Editor`.
2. En **Custom agent abilities**, activa **Edit chat messages**.
3. En **Result type**, elige **Text rewrite**. La fase cambia a **Post-processing**.
4. Pega esto en **Prompt template**:

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. Haz clic en **Save**.
6. Abre un chat de Roleplay, activa **Enable agents** en **Chat settings** y añade el agente desde **Custom agents**.

Después de cada respuesta, el agente devuelve JSON como este:

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinara reemplaza la respuesta con `editedText`. Las notas de `changes` aparecen como un breve resumen.

<a id="import-and-export-agents"></a>

## Importar y exportar agentes

Para exportar un agente, haz clic en **Export agent** (Exportar agente, el icono de subir) en la barra superior del editor. El archivo contiene el prompt y los ajustes del agente, nunca definiciones de herramientas personalizadas. Para exportar varios, usa **Select agents** (Seleccionar agentes) en el menú **⋯** del panel **Agents**, elígelos y expórtalos.

Las importaciones externas están bloqueadas de forma predeterminada.

1. Abre **Settings → Advanced → Danger zone** (Configuración → Avanzado → Zona de peligro) y activa **Allow custom agent imports** (Permitir importaciones de agentes personalizados). No hace falta ningún cambio en `.env`.
2. En el panel **Agents**, haz clic en **Import / Export** (Importar / Exportar), luego en **Import** (Importar), y elige archivos de agente o una carpeta. Para sincronizar agentes desde un repositorio, consulta [Añadir un repositorio de agentes personalizados](agent-repositories.md#add-a-custom-agent-repository).
3. Revisa la lista de permisos que muestra Marinara. Aprueba solo lo que necesita el agente. Las capacidades sin marcar permanecen bloqueadas.

Este bloqueo solo afecta a los agentes de archivos, carpetas o repositorios personalizados. Los agentes que creas y los agentes oficiales de **Agent organizer** (Organizador de agentes) funcionan con normalidad. Cada archivo importado recibe una nueva identidad personalizada, así que no puede reemplazar a un agente oficial.

Por seguridad, Marinara ignora las funciones incluidas, borra las selecciones de herramientas, sanea el CSS temporal y comprueba las capacidades aprobadas antes de que un agente importado pueda cambiar mensajes, trackers, lorebooks, fondos, sprites, contenido multimedia, dispositivos hápticos, datos About me, prompts o imágenes. Importa por separado las funciones de confianza, revísalas y adjúntalas tú al agente. Desactivar el interruptor de **Danger zone** impide que se ejecuten los agentes importados.

<a id="activation-questions"></a>

## Preguntas de activación

Una pregunta de activación pregunta si la escena reciente necesita tu agente. Detecta paráfrasis que las palabras clave pasan por alto. Necesita un **Decision model** (modelo de decisión), un modelo pequeño que responde preguntas de sí o no. Elige uno en el panel Connections. Consulta [Modelos de decisión](../connections/decision-models.md). Con **Decision model** en **None** (Ninguno), el valor predeterminado, los campos de la pregunta permanecen desactivados y un agente con pregunta se ejecuta como si no tuviera ninguna.

1. Abre el agente personalizado.
2. Escribe una **Question** (Pregunta) de hasta 500 caracteres. Las macros `{{user}}` y `{{char}}` funcionan en ella.
3. Establece **Run when probability is at least** (Ejecutar cuando la probabilidad sea al menos) en el umbral de este agente. El agente se ejecuta cuando la probabilidad de "sí" alcanza el umbral, así que los valores más altos omiten más ejecuciones. El editor muestra un valor recomendado para tu modelo: 0,5 para modelos de chat locales y cuentas Decision, 0,3 o 0,5 para la mayoría de los modelos de decisión integrados, o 0,1 para los modelos Open-Jev integrados. Compruébalo con tus propios chats después de cambiar de modelo. Consulta [Umbrales](../connections/decision-models.md#thresholds).
4. Opcional: en **Show the decision model** (Mostrar al modelo de decisión), elige **Pictures** (Imágenes: las últimas 1 a 3) o **Clips** para que la pregunta los examine, y **Ask only when a picture or clip is in** (Preguntar solo cuando haya una imagen o un clip en) los mensajes más recientes. Esto necesita un modelo de decisión integrado que los lea (Liquid d1, Valen o Winnow, y la versión completa de Valen para clips); de lo contrario, aparece en gris. Con una ventana definida, se omite el agente en los turnos sin una imagen o un clip en ella. Cada imagen o clip hace que la pregunta tarde más. Consulta [Imágenes y clips](../connections/decision-models.md#pictures-and-clips).
5. Opcional: establece **Bypass the question after this many messages without a successful run** (Omitir la pregunta después de esta cantidad de mensajes sin una ejecución correcta). Después de esa cantidad de mensajes se omite la pregunta, así que un modelo que sigue respondiendo "no" no puede impedir para siempre que el agente se ejecute. Las palabras clave y la cadencia siguen aplicándose.

Escribe la pregunta como una declaración sobre el último mensaje, como `The latest message moves the scene to a new place.` Un modelo pequeño respondió a esto con más fiabilidad que a `Did the scene change?` Consulta [Redactar declaraciones](../prompts/conditional-prompts.md#writing-statements).

Cómo se ejecuta:

- Las palabras clave y la cadencia se comprueban primero, así que un agente omitido no gasta ninguna solicitud de decisión. Las preguntas con la misma profundidad de análisis se agrupan por fase.
- **Scan depth** establece los mensajes que usan tanto las palabras clave como la pregunta.
- Los agentes de pregeneración y paralelos usan el chat anterior a la respuesta. Los de posprocesamiento también ven la respuesta terminada.
- Un tiempo de espera agotado, un modelo no disponible o una respuesta inválida permiten que el agente se ejecute normalmente. El límite de tiempo depende del tipo de modelo y de si el modelo tiene que razonar primero. Consulta [Límites de tiempo](../connections/decision-models.md#time-limits).
- Los agentes importados con una pregunta de activación o declaraciones de decisión muestran un aviso que enlaza a la guía de modelos de decisión. Sin un Decision model, el agente se ejecuta siempre que lo permitan las palabras clave y **Trigger cadence**, y las declaraciones de decisión en los prompts se tratan como "no".

Las preguntas de activación funcionan igual para los agentes descargables, salvo los que se enumeran en [Palabras clave y preguntas de activación](built-in-agents.md#activation-keywords-and-questions).

<a id="decision-statements-in-the-agents-prompt"></a>

## Declaraciones de decisión en el prompt del agente

Una pregunta de activación decide si el agente se ejecuta. Una declaración de decisión en **Prompt template** controla qué instrucciones recibe un agente en ejecución. La sintaxis está en [Prompts condicionales](../prompts/conditional-prompts.md#asking-the-decision-model):

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

Úsalas para enviar un prompt más pequeño en los turnos tranquilos. Un tracker puede actualizar la ubicación solo cuando cambió. Un agente de imágenes puede describir una imagen nueva solo cuando cambió la escena. Un agente de música puede cambiar de pista solo cuando cambió el ambiente. Para elegir uno entre varios conjuntos de instrucciones, usa `{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`, luego `{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}`, y así sucesivamente. Consulta [Prompts condicionales](../prompts/conditional-prompts.md#asking-the-decision-model).

- Los agentes de pregeneración y paralelos leen el chat anterior a la respuesta y comparten las respuestas con el prompt principal. Los de posprocesamiento leen la respuesta terminada, y sus declaraciones se vuelven a consultar con ella.
- Volver a ejecutar un agente reutiliza las respuestas correctas que siguen en caché para el mismo turno, modelo y declaraciones. Consulta [Reutilización de respuestas](../prompts/conditional-prompts.md#answer-reuse).
- En el prompt de un agente, `{{char}}` se reemplaza por los nombres de todos los personajes del chat, así que en un grupo `{{char}} is angry` se convierte en "Kaelen, Alyssa is angry". Nombra al personaje o escribe "a character".
- Sin respuesta, una declaración se trata como "no". Haz que la rama `{{else}}` sea sensata, porque muchos usuarios no tienen un Decision model.

Los agentes instalados desde Marinara-Agents procesan los prompts de la misma manera.

## Guías relacionadas

- [Agentes: ayudantes de IA para tus chats](agents-overview.md)
- [Repositorios de agentes y extensiones externas](agent-repositories.md)
- [Modelos de decisión](../connections/decision-models.md)
- [Referencia de agentes descargables](built-in-agents.md)
- [Herramientas personalizadas](../extending/custom-tools.md)
- [Macros](../prompts/macros.md)
