# Entradas de lorebook: palabras clave, posición y tiempos

Una entrada es un dato de un lorebook (libro de trasfondo), más las reglas que deciden cuándo Marinara lo agrega al prompt (las instrucciones enviadas a la IA). Esta guía explica cómo agregar entradas, elegir las palabras clave y el tipo de entrada, decidir dónde se coloca una entrada en el prompt y configurar los tiempos.

Antes de empezar: crea un lorebook y ábrelo. Consulta [Visión general de los lorebooks](overview.md).

## La pestaña Entries

Abre un lorebook desde el panel **Lorebooks**. El editor tiene dos pestañas, **Overview** (Visión general) y **Entries** (Entradas). Haz clic en **Entries** para ver la lista. La insignia de la pestaña muestra cuántas entradas tienes.

La barra de herramientas tiene estos controles.

- **Search entries…** (Buscar entradas…) filtra por nombre, palabras clave o contenido.
- El menú de orden ofrece **Prompt order** (Orden del prompt; dónde se colocan las entradas en el prompt y luego **Order** dentro de cada posición), **Entries**, **Name A→Z**, **Name Z→A**, **Tokens ↓**, **Keys ↓**, **Fired ↓**, **Newest** y **Oldest**. Las opciones ↓ ordenan de mayor a menor.
- **Select** (Seleccionar) activa la edición por lotes, para que puedas cambiar, copiar, mover o eliminar varias entradas a la vez. Consulta [Editar muchas entradas a la vez](#edit-many-entries-at-once).
- **Add folder** (Agregar carpeta) crea una carpeta (consulta [Carpetas de entradas](#entry-folders)).
- **Add entry** (Agregar entrada) agrega una entrada en blanco en la parte superior.

Una línea debajo de la barra de herramientas muestra el número de entradas, el número de carpetas y el total estimado de tokens (fragmentos de texto) de todo el contenido de las entradas.

## Agregar y editar una entrada

1. Haz clic en **Add entry**. Aparece una fila nueva.
2. Escribe un nombre en la fila. Cada entrada necesita uno. El nombre es para ti y para la búsqueda, no para la IA.
3. Haz clic en la fila, o en su flecha. Se abre un panel debajo de la fila con todos los campos.
4. Escribe una palabra clave en **Primary keys** (Palabras clave principales) y pulsa <kbd>Enter</kbd>. Después escribe el texto para la IA en **Content** (Contenido). Consulta [Contenido y palabras clave](#content-and-keys).

Los cambios se guardan solos. El panel muestra **Autosaving…** (Guardando automáticamente…), luego **Saving…** (Guardando…) y luego **Saved automatically** (Guardado automáticamente). Si un guardado falla, tu texto se queda y Marinara lo reintenta en tu siguiente edición.

Para copiar una entrada, haz clic en **Duplicate entry** (Duplicar entrada) en su fila. Para quitarla, haz clic en **Delete entry** (Eliminar entrada) y confirma. En una computadora, estos botones aparecen cuando pasas el cursor sobre la fila.

<a id="content-and-keys"></a>

### Contenido y palabras clave

| Campo | Qué es |
| --- | --- |
| **Primary keys** | Las palabras que disparan la entrada. Escribe una palabra clave y pulsa <kbd>Enter</kbd> para agregarla. Basta con una coincidencia para activar una entrada **Normal**. |
| **Content** | El texto que se envía a la IA. Escribe un dato simple. Puede usar [macros](../prompts/macros.md), y debajo del cuadro se muestra una estimación de tokens. |
| **Secondary keys** (Palabras clave secundarias) | Palabras clave adicionales, que solo usan las entradas **Selective**. |
| **Description** (Descripción) | Un resumen corto que solo lee el agente **Knowledge Router**. Nunca se envía al modelo principal. Consulta [Fuentes de conocimiento](../agents/knowledge-sources.md). |

Una lista de más de 10 palabras clave muestra las 10 primeras. Haz clic en **Show N more** (Mostrar N más) para ver el resto y en **Collapse** (Contraer) para ocultarlas. Las palabras clave ocultas siguen coincidiendo.

Por ejemplo, una entrada llamada `Silverhaven` con las palabras clave `Silverhaven` y `the capital` y el contenido `Silverhaven is the mountain capital. Its people mine blue crystal and distrust outsiders.` llega a la IA siempre que cualquiera de las dos palabras clave aparezca en el chat reciente.

### Escribir el contenido con la varita

El botón de varita que está encima de **Content** escribe el texto por ti. Primero dale un nombre a la entrada y agrega las notas que la IA deba usar, como unas palabras en **Content** o **Description**. Marinara pide entre 50 y 200 palabras o, si **Content** ya tiene más, una cantidad parecida a la que tiene. Si la entrada no tiene palabras clave principales y no es **Constant** (consulta [Elegir un tipo de entrada](#choose-an-entry-type)), la varita también sugiere palabras clave.

La IA también lee el nombre y la descripción del lorebook y sus demás entradas. Las entradas que el texto de tu borrador activaría y las entradas **Constant** se envían con su contenido, siempre que quepan y que sus propios filtros lo permitan. De las demás solo se envía el nombre, y las entradas desactivadas no se envían.

El resultado se guarda solo, igual que lo que escribes tú. Si editas **Content** mientras la varita trabaja, tu texto se queda. La varita usa el mismo modelo que la varita de la tarjeta. Consulta [Escribir un campo de la tarjeta con la varita](../characters/creating-and-editing-characters.md#write-a-card-field-with-the-wand).

### Reglas de coincidencia

De forma predeterminada, una palabra clave coincide cuando aparece en cualquier parte del chat reciente, sin distinguir mayúsculas de minúsculas. Tres controles cambian eso.

- **Whole words** (Palabras completas; en el panel de la entrada, desactivado de forma predeterminada): la palabra clave debe ser una palabra completa. `Ash` coincide con "Ash", pero no con "cash".
- **Case sensitive** (Distinguir mayúsculas; en el panel de la entrada, desactivado de forma predeterminada): las mayúsculas y minúsculas deben coincidir. `IT` coincide con "IT", pero no con "it".
- **Regex** (un icono en la fila cuyo tooltip dice **Enable regex key matching**; desactivado de forma predeterminada): trata cada palabra clave como una expresión regular, un patrón para buscar coincidencias en el texto. El icono se vuelve naranja cuando está activado.

Usa **Regex** solo si sabes usar expresiones regulares. Cada patrón se ejecuta con un límite de tiempo corto, y un patrón que tarda demasiado no coincide, así que mantén los patrones simples. Por ejemplo, `\bVlad(?:'s)?\b` coincide con "Vlad" y con "Vlad's".

<a id="choose-an-entry-type"></a>

## Elegir un tipo de entrada

Haz clic en el punto de color de la fila para abrir el menú de tipos.

- **Normal** (punto verde, el predeterminado): se activa cuando coincide una palabra clave principal. Úsalo para la mayoría de las entradas: personajes, lugares, objetos. Dale a cada una entre tres y ocho palabras clave específicas.
- **Constant** (punto amarillo): se activa cada vez que el lorebook está activo, sin palabra clave. Úsalo para los pocos datos que siempre deben estar presentes, como el año o el tono. Los tiempos, la probabilidad y los filtros se siguen aplicando.
- **Selective** (punto rojo): se activa cuando coincide una palabra clave principal y se cumple la lógica de las palabras clave secundarias. Úsalo cuando una palabra clave común se dispararía en la escena equivocada.

Cada entrada **Constant** gasta tokens en cada mensaje, así que no uses muchas.

Para una entrada **Selective**, agrega **Secondary keys** y elige un botón de **Logic** (Lógica).

| Lógica | La entrada se dispara cuando |
| --- | --- |
| **AND any** | También aparece al menos una palabra clave secundaria. |
| **AND all** | También aparecen todas las palabras clave secundarias. |
| **NOT any** | No aparece ninguna palabra clave secundaria. |
| **NOT all** | No aparecen juntas todas las palabras clave secundarias. |

Por ejemplo, la palabra clave principal `king` con la palabra clave secundaria `Silverhaven` y **AND any** solo se dispara cuando el chat menciona ambas.

Si no funcionó: una entrada **Normal** sin palabras clave no tiene nada con qué coincidir. Agrega palabras clave o hazla **Constant**. Una entrada sin palabras clave todavía puede encontrarse por su significado, pero solo cuando la [búsqueda semántica](semantic-search.md) está configurada del todo.

## Position, Depth y Order

Estos controles deciden dónde se coloca en el prompt una entrada activada. En una pantalla ancha están en la fila compacta. En una pantalla estrecha, toca el botón **Entry quick controls** (Controles rápidos de la entrada) de la fila.

| Control | Qué hace |
| --- | --- |
| **Position** (Posición) | Dónde va la entrada. El valor predeterminado es **Before character definitions**. |
| **Before character definitions** (Antes de las definiciones del personaje) | Antes de la tarjeta de personaje en el prompt. Etiqueta en la fila: **↑Char**. |
| **After character definitions** (Después de las definiciones del personaje) | Después de la tarjeta de personaje. Etiqueta en la fila: **↓Char**. |
| **@ Depth** | Dentro del historial del chat. Etiqueta en la fila: **@Depth**. |
| **Outlet** | En ningún sitio de forma automática (consulta más abajo). |
| **Depth** (Profundidad) | Solo aparece con **@ Depth**. Cuántos mensajes hacia atrás desde el último se sitúa la entrada. Predeterminado: 4. |
| **Order** (Orden) | La secuencia cuando se activan varias entradas. Un número más bajo va primero y se conserva cuando el presupuesto no alcanza para todas las entradas. Predeterminado: 100. |

**Antes de las definiciones del personaje** y **Después de las definiciones del personaje** van donde el preset coloca sus marcadores de lorebook. Un **Lorebook marker (all)** (Marcador de lorebook: todos) coloca los que un marcador anterior aún no haya colocado, por lo que, si se usa solo, coloca ambos juntos. El preset integrado **Marinara's Universal Preset** tiene uno antes del historial del chat. Consulta [Secciones y marcadores](../prompts/presets.md#sections-and-markers).

**Role** (Rol) está en el panel expandido de la entrada, no en los controles rápidos. Etiqueta el texto inyectado como **System**, **User** o **Assistant**, solo importa con **@ Depth** y su valor predeterminado es **System**.

Deja estos controles en sus valores predeterminados salvo que una entrada necesite más. Usa **@ Depth** con moderación. El texto se inserta entre los mensajes recientes e interrumpe la conversación, así que resérvalo para una regla que el modelo sigue olvidando o para un dato que cambió hace un momento. Por ejemplo, "The tavern is now on fire." en **@ Depth** 1.

### Outlet

Una entrada **Outlet** solo aparece donde colocas una macro.

1. Establece **Position** en **Outlet**. Aparece un campo **Outlet name** (Nombre del Outlet).
2. Escribe un nombre exacto, que distingue mayúsculas de minúsculas, como `character_rules`.
3. Pon `{{outlet::character_rules}}` en una sección del prompt de tu [preset](../prompts/presets.md) (ajuste guardado) o en el prompt de un [chat de Conversation](../prompts/presets.md#conversation-and-game-chats).

Las entradas que comparten un nombre se unen según su **Order**, separadas por saltos de línea. Las macros Outlet funcionan en las secciones de prompt de los presets y en el prompt de Conversation. Los chats de Game las dejan vacías. En un chat de Conversation, una entrada Outlet cuyo nombre el prompt nunca usa se añade al bloque de trasfondo con las demás entradas, así que igualmente se envía al modelo. Solo aparecen las entradas que se activaron para esta respuesta. Siguen obedeciendo las palabras clave, la probabilidad, los filtros, los tiempos, el **Entry limit** (Límite de entradas) y el **Token budget** (Presupuesto de tokens). Sin entradas activas, la macro no agrega nada. Una entrada Outlet no puede llamar a otra macro Outlet. Consulta [macros](../prompts/macros.md) para ver la macro.

## Probabilidad y tiempos

**Probability** (Probabilidad) es la probabilidad de que una entrada se dispare cuando sus palabras clave coinciden. El valor predeterminado es 100%. Pon 25% para una probabilidad de uno entre cuatro cada vez.

Los campos de **Timing** (Tiempos) controlan el comportamiento a lo largo de varios mensajes. Los cuatro empiezan sin configurar, lo que significa desactivados.

| Campo | Qué hace | Ejemplo |
| --- | --- | --- |
| **Sticky** (Persistente) | Después de que la entrada se dispara, permanece activa durante esta cantidad de mensajes más, incluso sin una coincidencia de palabra clave. | Un secreto revelado con 3 se queda durante tres mensajes. |
| **Cooldown** (Enfriamiento) | Después de dispararse, espera esta cantidad de mensajes antes de poder dispararse de nuevo. | Un presagio con 5 se dispara como mucho una vez cada cinco mensajes. |
| **Delay** (Retraso) | No puede dispararse hasta que el chat lleve esta cantidad de mensajes. | Un giro con 20 permanece oculto al principio. |
| **Ephemeral** (Efímero) | Se desactiva a sí misma después de esta cantidad de activaciones. 0 significa sin límite. | Una nota de introducción con 1 se dispara una vez. |

**Sticky**, **Cooldown** y **Delay** cuentan mensajes. **Ephemeral** cuenta activaciones. Regenerar una respuesta (un swipe nuevo) no cuenta para ninguno de ellos. Al regenerar la respuesta más reciente, su swipe nuevo parte de los tiempos anteriores a esa respuesta, siempre que la respuesta los haya registrado, y el chat conserva los tiempos del swipe que estás viendo. Cualquier otra regeneración conserva los tiempos actuales del chat: una respuesta anterior, o una que no los registró (una guardada antes de que se empezaran a registrar, o una respuesta posterior a la primera en un turno que guardó varias, como las de quienes responden después en un chat grupal). Eliminar una respuesta revierte los cambios que hizo en los tiempos.

<a id="decision-activation"></a>

## Activación por Decision

El campo **Decision** (decisión) permite que tu modelo de decisión, un modelo pequeño que responde preguntas de sí o no, decida si una entrada corresponde. Escribe una declaración sobre el chat reciente, como `In the latest message, a dragon is physically present`, y elige un modo.

| Modo | Efecto |
| --- | --- |
| **Off** (Desactivado) | La entrada se activa como siempre. Este es el valor predeterminado. |
| **Require** (Requerir) | La entrada se activa como siempre, y solo cuando la declaración también es verdadera. Filtra las menciones pasajeras. |
| **Trigger** (Activar) | La declaración es otra forma de activar la entrada, incluso sin ninguna palabra clave presente. Puede activar la entrada por paráfrasis y por situaciones que las palabras clave no detectan. |

Puedes usar macros como `{{user}}` y `{{char}}` en la declaración.

Antes de empezar: haz clic en **Decision** (Decisión) en la pestaña **Jobs** (Tareas) del panel **Connections** (Conexiones) y elige un modelo. Sin modelo de decisión, o sin respuesta, la declaración cuenta como no. El editor te avisa cuando no hay ninguno configurado.

- En ese caso, una entrada **Require** no vuelve a activarse, aunque una entrada que siga **Sticky** permanece activa.
- En ese caso, una declaración **Trigger** no activa la entrada, pero sus palabras clave sí pueden hacerlo.

Dales palabras clave u otra forma normal de activarse a las entradas importantes, y usa **Require** solo para filtrar trasfondo opcional.

**Require** solo comprueba una entrada que ya cumple los requisitos mediante palabras clave, coincidencia semántica, **Constant** o una ubicación de mapa, y entonces solo la deja pasar si la declaración también es verdadera. En una entrada **Constant**, la limita a ciertas situaciones, por ejemplo unas reglas de combate con `A fight is happening in the latest message`. No comprueba entradas que no cumplan ya los requisitos.

Las declaraciones de decisión agregan solicitudes al modelo y comparten el límite **Decision statements per turn** (Declaraciones de decisión por turno). Para consejos de redacción, límites, costo y reutilización de respuestas, consulta [Redactar declaraciones](../prompts/conditional-prompts.md#writing-statements), [Límites y costo](../prompts/conditional-prompts.md#limits-and-cost) y [Reutilización de respuestas](../prompts/conditional-prompts.md#answer-reuse). Para configurar el modelo, consulta [Modelos de decisión](../connections/decision-models.md).

Más detalles:

- La declaración no se vuelve a consultar mientras una entrada está **Persistente**, y no se consulta mientras una entrada está en enfriamiento.
- La lista de lorebooks activos muestra **decision** para una entrada que activó una declaración **Trigger**.
- **Peek prompt** nunca pregunta. Muestra las respuestas que ya tiene el turno.
- La activación por decisión solo se aplica a los turnos de chat. Durante la configuración de una partida, y cuando los agentes analizan lorebooks por su cuenta, todas las declaraciones de decisión cuentan como un no.
- Un `{{#if decision:"..."}}` dentro del contenido de la entrada es distinto. Controla qué partes del texto se incluyen en una entrada que ya se activó.

### Dejar que el modelo de decisión vea imágenes

Con un modelo de decisión integrado que lee imágenes (Liquid d1, Valen o Winnow), la declaración puede referirse a las imágenes del chat, como `The newest picture shows a dragon`. Debajo del campo **Decision**, **Show the decision model** (Mostrar al modelo de decisión) tiene dos listas:

- **Pictures** (Imágenes): **No pictures** (Sin imágenes, el valor predeterminado), o las últimas 1 a 3 imágenes del chat. Cada imagen hace que la declaración tarde más.
- **Ask only when a picture is in** (Preguntar solo cuando haya una imagen en): **Any message (ask every time)** (Cualquier mensaje: preguntar siempre), o los últimos 1 a 20 mensajes. Sin una imagen allí, la declaración se interpreta como no y no se consulta.

Sin un modelo que lea imágenes, estas opciones aparecen en gris, con un ⓘ que explica el motivo, y la declaración recibe solo el texto. Cuando varias entradas comparten una declaración, se consulta una sola vez con la mayor cantidad de imágenes que pida cualquiera de ellas. Consulta [Qué puede responder un modelo de decisión](../connections/decision-models.md#pictures-and-clips).

## Grupos, filtros y otras opciones

El panel expandido contiene más campos.

| Campo | Qué hace |
| --- | --- |
| **Group** (Grupo) | Las entradas del mismo grupo son mutuamente excluyentes. Solo se activa una por respuesta. Úsalo para alternativas, como tres entradas de "el clima de hoy". Combínalo con una **Probability** baja para que los rumores salgan solo de vez en cuando. |
| **Tag** (Etiqueta) | Una etiqueta de texto libre para tu propia clasificación. No afecta a la activación. |
| **Locked** (Bloqueado) | Impide que el agente **Lorebook Keeper** cambie esta entrada. Consulta [Referencia de agentes descargables](../agents/built-in-agents.md). |
| **No vector** | Deja la entrada fuera de la búsqueda semántica. Consulta [Búsqueda semántica para lorebooks](semantic-search.md). |
| **Recursion** (Recursión) | Permite que el contenido de esta entrada dispare más entradas. Desactivado de forma predeterminada. Consulta [Presupuestos de tokens y recursión de los lorebooks](token-budgets.md). |

La sección **Context filters & matching sources** (Filtros de contexto y fuentes de coincidencia) limita una entrada a ciertos personajes, etiquetas de personaje o tipos de generación. También te permite escanear campos adicionales de la tarjeta, como la descripción del personaje, en busca de las palabras clave de la entrada. En un chat grupal en modo **Individual**, cada respuesta solo cuenta al personaje que la escribe, así que un filtro de personaje mantiene la entrada fuera de las respuestas de los demás personajes. En una respuesta **Merged (narrator)** (Fusionado: narrador), cuenta cada personaje del chat, así que la entrada se mantiene si cualquier personaje filtrado está en el chat. Usa este filtro para secretos que solo conoce un personaje.

## Elegir los ajustes para un dato

Pregúntate cuándo debería ver la IA el dato y luego usa esta tabla.

| El dato | Configuración |
| --- | --- |
| Siempre es cierto | **Constant**. Que sean pocas. |
| Solo importa cuando se nombra | **Normal** con palabras clave específicas, como `Castle Dracul`, `the castle`, `the fortress`. |
| Su palabra clave es una palabra común, como `king` o `home` | **Whole words**, o **Selective** con palabras clave secundarias. |
| Es importante, pero rara vez se nombra | **Normal** con [búsqueda semántica](semantic-search.md), o palabras clave más amplias. |
| Varias versiones que no deben aparecer juntas | El mismo **Group**. |
| Una regla que el modelo olvida a mitad de escena | **@ Depth** de alrededor de 1 a 4. |

Hábitos que mantienen pequeño un lorebook:

- Usa palabras clave específicas. Una palabra clave como `he` o `the city` coincide con casi cada mensaje y desperdicia presupuesto.
- Rellena la **Description** en cualquier entrada que esperes que enrute el **Knowledge Router**. Lee la descripción, no el contenido.
- Construye las ambientaciones grandes como un árbol. Agrega una entrada eje para un grupo, como una para El Imperio que liste a sus miembros, junto a una entrada para cada miembro.
- Deja **Recursion** desactivado en los ejes. Si no, nombrar al grupo mete de golpe en el prompt la entrada completa de cada miembro.

Por ejemplo, toma la regla de cómo se puede matar al villano, que la IA tiende a olvidar. Hazla **Selective** con **AND any**, **Whole words** activado y **Order** 10. Usa las palabras clave principales `weakness`, `kill`, `destroy`, `stake` y las palabras clave secundarias `Vlad`, `the count`. Las palabras clave secundarias la mantienen callada cuando el grupo mata a un lobo. **Whole words** impide que `stake` coincida con "mistake". Un número bajo de **Order** evita que se descarte cuando se activan muchas entradas.

La configuración de un lorebook (global, vinculado o incrustado) determina qué chats lo usan. Consulta [Visión general de los lorebooks](overview.md) y [Vincular lorebooks a personajes y personas](linking-to-characters.md) para más detalles.

## Macros en el contenido de la entrada

El **Content** se expande como cualquier otro texto del prompt antes de enviarse. Macros útiles:

- `{{char}}` y `{{user}}` dan los nombres, para que una entrada compartida se lea bien en cualquier chat.
- `{{roll:1d6}}` tira un dado. `{{setvar::mood::angry}}` guarda un valor para este chat, y `{{getvar::mood}}` lo vuelve a leer.
- `{{random::a::b::c}}` elige una opción. Agrega pesos, como en `{{random::common@3::rare@1}}`. Combínalo con una **Probability** baja para meter toda una tabla de encuentros aleatorios en una sola entrada.
- `{{include::Entry name}}` inserta el texto de otra entrada del mismo lorebook, incluso una desactivada. Consulta [Macro de inclusión de lorebook](../prompts/macros.md#lorebook-include-macro).
- `{{// note}}` es un comentario. Se elimina antes de que la IA lo vea y antes de los escaneos de recursión, así que nunca puede disparar nada.

Para ver la lista completa, consulta [Macros de prompt](../prompts/macros.md).

Con **Recursive** (Recursivo) activado, Marinara vuelve a escanear el contenido expandido de las entradas activadas. El texto que produce una macro puede disparar más entradas.

<a id="edit-many-entries-at-once"></a>

## Editar muchas entradas a la vez

1. En la pestaña **Entries**, haz clic en **Select**. Una nota indica que estás en el modo de edición por lotes.
2. Marca las entradas que quieras, o haz clic en **Select all** (Seleccionar todo) para elegir todas las entradas que coincidan con la búsqueda actual. Usa <kbd>Shift</kbd>+clic en una entrada para seleccionar un intervalo.
3. Haz un cambio. Un cambio que hagas en una entrada seleccionada se aplica a todas las seleccionadas. Los nombres, las descripciones, las claves y el contenido de las entradas siguen siendo propios de cada entrada.
4. O usa el panel **Bulk edit N entries** (Editar N entradas en bloque):
   - **Status** (Estado): **Enable** (Activar), **Disable** (Desactivar), **Constant on** (Constante activado) o **Constant off** (Constante desactivado).
   - **Folder** (Carpeta): elige una carpeta, o **No folder (top level)** (Sin carpeta: nivel superior), y luego haz clic en **Move** (Mover).
   - **Keys** (Claves): elige **Primary keys** o **Secondary keys**, escribe claves separadas por comas y luego haz clic en **Add** (Añadir) o **Remove** (Quitar).
   - **Order, depth** (Orden, profundidad): **Set order** (Establecer orden) y **Set depth** (Establecer profundidad).
   - **Probability**: un valor nuevo, o vacío para siempre.
5. Para copiar o mover las entradas seleccionadas a otro lorebook, haz clic en **Copy** (Copiar) o **Move** y elige el **Destination lorebook** (Lorebook de destino). **Delete** las elimina después de que confirmes.
6. Haz clic en **Done** (Listo) para salir de la edición por lotes.

## Añadir imágenes de referencia a una entrada

Una entrada puede incluir hasta cuatro **Reference images** (Imágenes de referencia), como un mapa o un retrato. Cuando la entrada se activa, Marinara puede enviarlas con el prompt, si el modelo acepta imágenes y hay espacio en la solicitud. Omitir las imágenes nunca elimina el texto de la entrada.

1. Abre el panel de la entrada.
2. En **Reference images**, haz clic en **Add image** (Añadir imagen) y elige un archivo PNG, JPEG o WebP de hasta 5 MB.

Si el modelo no acepta imágenes, o la solicitud ya tiene demasiadas, Marinara omite las imágenes y muestra un aviso. El texto y los pies de imagen de la entrada se siguen enviando.

## Revisar un lorebook en busca de problemas

El panel **Check lorebook** (Revisar el lorebook), en la parte superior de la pestaña **Entries**, enumera las entradas que podrían no funcionar como esperas, como:

- una entrada sin claves que no sea **Constant**, o con contenido vacío
- una clave muy corta o una palabra común, que puede activarse demasiado a menudo
- una clave que también usa otra entrada, o contenido que repite otra entrada
- una clave **Regex** no válida o muy lenta, que se busca como texto simple
- una entrada que supera el límite de tokens, o que está desactivada

Filtra la lista por **Errors** (Errores), **Warnings** (Advertencias) o **Notes** (Notas), y haz clic en **Go to entry** (Ir a la entrada) para abrir una entrada. Cuando no hay problemas, el panel lo indica.

## La herramienta Keyword test

El panel **Keyword test** (Prueba de palabras clave), en la parte superior de la pestaña **Entries**, comprueba tus palabras clave sin un chat.

1. Expande **Keyword test**.
2. Pega un párrafo de muestra o unos cuantos mensajes en el cuadro.

Las entradas que coincidirían reciben un acento verde y un chip **Would activate** (Se activaría). Las entradas **Constant** reciben un chip **Always active** (Siempre activa). Una línea de conteo muestra cuántas entradas habilitadas se activarían. El interruptor **Include other lorebooks** (Incluir otros lorebooks) también comprueba las entradas habilitadas de tus otros lorebooks.

La prueba ignora los tiempos, la probabilidad, los filtros de personaje y de persona, y la coincidencia por significado, así que un chat real todavía puede diferir.

<a id="entry-folders"></a>

## Carpetas de entradas

Las carpetas agrupan entradas dentro de un mismo lorebook. Son distintas de las carpetas de biblioteca del panel **Lorebooks**.

- Haz clic en **Add folder** y luego cámbiale el nombre a la carpeta ahí mismo.
- Arrastra una entrada sobre una carpeta, o usa el selector **Folder** (Carpeta) de la entrada (funciona con un toque).
- Arrastra una carpeta sobre otra para anidarla, o sobre la franja superior para desanidarla.
- Cada carpeta tiene un interruptor de activación (su tooltip dice "Folder enabled"). Cuando está desactivado, cada entrada que contiene deja de activarse.
- **Clone folder** (Clonar carpeta) copia la carpeta con todas sus entradas y subcarpetas.
- **Delete folder** (Eliminar carpeta) quita solo la carpeta. Su contenido sube al nivel superior.

Las carpetas solo se muestran como grupos cuando ordenas por **Prompt order** sin búsqueda. Si no, ves una lista plana y la nota **Vista de carpetas en pausa (borra la búsqueda y ordena por Orden del prompt)**.

## Solución de problemas

| Síntoma | Solución |
| --- | --- |
| Una entrada nunca se dispara. | Dale palabras clave o hazla **Constant**. Comprueba que el lorebook esté habilitado y activo en el chat. |
| Una palabra clave funcionaba y dejó de funcionar. | Marinara solo escanea los últimos mensajes (**Scan depth**, Profundidad de escaneo; 2 de forma predeterminada). Sube **Scan depth**, agrega **Sticky** o haz la entrada **Constant**. |
| Una entrada se dispara en las escenas equivocadas. | Usa **Whole words**, palabras clave secundarias **Selective** o un filtro de personaje. |
| El trasfondo importante se pierde. | Dale un **Order** más bajo o sube el **Token budget**. **Active context** (Contexto activo) en **Chat settings** (Ajustes del chat) muestra qué se omitió y por qué. Consulta [Presupuestos de tokens y recursión de los lorebooks](token-budgets.md). |
| La IA ignora una entrada. | Revisa **Active context** para confirmar que se activó. Un dato lejos del último mensaje tiene menos peso que uno colocado cerca del último mensaje con **@ Depth**. |

## Guías relacionadas

- [Visión general de los lorebooks](overview.md)
- [Modelos de decisión](../connections/decision-models.md)
- [Presupuestos de tokens y recursión de los lorebooks](token-budgets.md)
- [Búsqueda semántica para lorebooks](semantic-search.md)
- [Fuentes de conocimiento: agentes de recuperación y de enrutamiento](../agents/knowledge-sources.md)
