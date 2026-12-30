# Memory recall y resúmenes del chat

Cada modelo de IA solo puede leer una cantidad limitada de texto a la vez, llamada ventana de contexto. En un chat largo, los mensajes más antiguos salen de ella y la IA los olvida. Marinara Engine (Marinara de aquí en adelante) tiene varias formas de recuperar ese historial. Esta guía muestra cómo activar cada una y cómo arreglarla cuando no funciona.

## ¿Qué función de memoria quiero?

Empieza con **Memory recall**. Funciona sin configuración adicional, porque Marinara puede usar un modelo de embeddings integrado en tu computadora. Añade resúmenes cuando los chats se hagan muy largos.

| Función | Qué hace | Funciona en |
| --- | --- | --- |
| **Memory recall** | Busca en los mensajes antiguos que ya no caben en el prompt (las instrucciones enviadas a la IA) las partes relacionadas con lo que acabas de decir y las agrega. | Todos los modos |
| **Chat summary** | Reemplaza los mensajes antiguos con recapitulaciones cortas. | Roleplay |
| **Automatic summarization** | Resume cada día y luego cada semana. Siempre activado. | Conversation |
| [**Advanced memory recall**](advanced-memory.md) | Gestiona conjuntamente el historial actual, los resúmenes de escenas y los fragmentos recuperados. Opcional. | Roleplay y Game mode |

Memory recall y los resúmenes hacen tareas distintas y pueden funcionar juntos. Game mode tiene Memory recall y, de forma opcional, Advanced memory recall (consulta [En Game mode](advanced-memory.md#in-game-mode)). No tiene ninguna función de resumen propia.

Los agentes descargables [Long-Term Memory](built-in-agents.md#long-term-memory) y [Memory Nag](built-in-agents.md#memory-nag) son paquetes independientes con sus propios almacenes de memoria.

## Memory recall

Memory recall usa embeddings. Un embedding es una huella numérica de lo que significa un mensaje. Marinara guarda los mensajes pasados en pequeños grupos llamados fragmentos. Compara la huella de tu mensaje nuevo con las huellas guardadas y agrega al prompt los fragmentos más cercanos.

### Activar Memory recall

1. Abre un chat y haz clic en **Chat settings** (Ajustes del chat).
2. Busca la sección **Memory recall**.
3. Activa **Enable memory recall**.

El ajuste es por chat. Está activado de forma predeterminada en los chats de Conversation y en los chats de Roleplay o Game que tienen una Scene (escena) activa. Está desactivado de forma predeterminada en los demás chats.

Mientras Memory recall está desactivado, Marinara no crea fragmentos nuevos para el chat, a menos que uno de sus agentes personalizados los lea. Los que ya tiene se conservan. Cuando lo activas, Marinara se pone al día en segundo plano y crea fragmentos con los mensajes escritos mientras estaba desactivado. Puedes seguir chateando. En un chat largo tarda un momento. Si usas una cuenta para los embeddings, esos mensajes antiguos se envían a ese servicio.

Si no funcionó: Memory recall necesita una fuente de embeddings (siguiente sección). Si no configuras ninguna, Marinara usa su modelo integrado, así que la mayoría de las personas puede saltarse esa sección. Comprueba, para empezar, que la sección **Memory recall** aparezca. Algunas compilaciones en contenedor, conocidas como Marinara Lite, desactivan Memory recall por completo.

<a id="set-the-embedding-source-optional"></a>

### Configurar la fuente de embeddings (opcional)

Memory recall necesita un modelo que cree las huellas. Si no configuras nada, Marinara usa el modelo de embeddings integrado (consulta más abajo), que es la opción sencilla para la mayoría de las personas. Para usar un servicio en su lugar, configúralo en una cuenta, no en los ajustes del chat.

Antes de empezar: necesitas una cuenta que ofrezca embeddings. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

1. Abre **Connections** (Conexiones) y haz clic en el modelo para abrir **Edit model** (Editar modelo).
2. Haz clic en **More** (Más) y busca **Semantic search (embeddings)** (Búsqueda semántica: embeddings).
3. Escribe el nombre de un modelo de embeddings, por ejemplo `text-embedding-3-small`.
4. Opcional: define **Embedding endpoint URL** (URL del endpoint de embeddings) para cambiar la dirección.
5. Opcional: usa **Embedding provider** (Proveedor de embeddings) para tomar prestadas la clave y la dirección de otra cuenta. **Same as this provider** (Igual que este proveedor) conserva las de esta cuenta.

Algunos servicios no ofrecen embeddings. En ese caso, Marinara te pide elegir una cuenta de embeddings dedicada, como una compatible con OpenAI, Google o el modelo integrado.

Para usar una sola fuente en todas partes, elígela en la tarea **Embeddings** de la pestaña **Jobs** (Tareas) de **Connections**. Las cuentas sin un modelo de embeddings propio la usan. El ajuste propio de una cuenta sigue teniendo prioridad.

Sin una cuenta de embeddings ni un valor predeterminado de **Embeddings**, Marinara recurre a un modelo de embeddings integrado. Se descarga una sola vez y se ejecuta en tu computadora sin ninguna API key (clave de API). Consulta [Configuración del modelo integrado](../connections/local-model.md).

El mismo ajuste impulsa la búsqueda semántica de los lorebooks (libros de trasfondo), así que lo configuras una sola vez para ambas funciones.

### Ver y gestionar las memorias guardadas

1. Abre **Chat settings → Memory recall**.
2. Haz clic en **Access memories for this chat** (Acceder a las memorias de este chat). Se abre la ventana **Memories for this chat**. Con Advanced memory activado, el visor permanece dentro del panel lateral **Chat settings**.

La ventana muestra el número de fragmentos guardados y un recuento aproximado de tokens (fragmentos de texto). Cada tarjeta de fragmento muestra su rango de fechas, el recuento de mensajes, cuándo se creó y un estado.

| Estado | Significado |
| --- | --- |
| **Vectorized** | La huella está construida y lista para buscar. |
| **Waiting for vector** | La huella todavía se está creando. |
| **Embedding unavailable** | Ninguna fuente de embeddings pudo construirla. |

La barra de herramientas tiene botones para exportar, importar, revectorizar y borrar memorias.

- El icono de papelera de un fragmento abre **Forget memory**. Confirma con **Forget**.
- El icono de borrar todo abre **Clear memories**. Confirma con **Clear**. Esto elimina las memorias de recuperación, no los mensajes de tu chat.
- **Re-vectorize all** (Revectorizar todo) reconstruye cada fragmento a partir de los mensajes actuales. Úsalo después de cambiar el modelo de embeddings.
- Exportar guarda un archivo `.marinara.json`. Importar acepta archivos `.json` o `.marinara` y los fusiona con las memorias existentes.

<a id="what-memory-recall-adds"></a>

### Qué agrega Memory recall

Memory recall solo recupera mensajes que el prompt ya no contiene. Mientras todo el chat quepa en la ventana de contexto, no agrega nada, porque la IA ya lee todos los mensajes. Cuando se dejan fuera mensajes antiguos para que el prompt quepa, busca entre ellos.

- Un fragmento solo se recupera cuando ninguno de sus mensajes está en el prompt.
- Los recuerdos recuperados también ocupan espacio. Al agregarlos, pueden dejarse fuera los mensajes más antiguos que aún cabrían para hacerles espacio. Memory recall también puede recuperarlos.
- Los mensajes excluidos por **Límite de mensajes de contexto** cuentan como fuera del prompt.
- Los recuerdos importados de otro chat pueden recuperarse en cualquier momento.

Para permitir que se elija cualquier mensaje anterior, activa **Recuperar mensajes de todo el chat** debajo de **Activar Memory recall**. En ese caso, los recuerdos suelen repetir mensajes que el prompt ya contiene. Las repeticiones cuestan tokens y, como los recuerdos se sitúan antes del historial del chat y cambian en cada turno, la caché de prompts del servicio no puede reutilizar el historial.

Los recuerdos recuperados se colocan justo antes del historial del chat. Para colocarlos tú, añade un marcador **Memory recall** al preset del chat. Consulta [Ordenar las secciones para la caché de prompts](../prompts/presets.md#order-sections-for-prompt-caching). En un prompt de Conversation, la macro `{{memories}}` los coloca.

La vista previa en vivo de [Ver el prompt](../chats/peek-prompt.md) no ejecuta Memory recall. Con la recuperación activada, puede mostrar más historial del que recibe una respuesta.

### Cómo se comporta Memory recall

- Marinara crea fragmentos en segundo plano después de cada respuesta mientras **Enable memory recall** está activado. Si está desactivado, solo los crea cuando el chat usa un [agente personalizado](custom-agents.md) que tiene **Access vectors and embeddings** (Acceder a vectores y embeddings) y la fuente **Recalled memories** (Recuerdos recuperados).
- Un fragmento necesita al menos 5 mensajes nuevos antes de crearse.
- Las coincidencias débiles se omiten, así que la recuperación puede no devolver nada aunque existan memorias. Las memorias recuperadas ocupan como máximo el 15% de la ventana de contexto.
- Después de cambiar el modelo de embeddings, los fragmentos antiguos dejan de coincidir. Reconstrúyelos.
- Borrar los mensajes de un chat también borra sus fragmentos.

## Chat summary (Roleplay)

Chat summary comprime los mensajes antiguos en recapitulaciones cortas llamadas entradas de resumen. Cada entrada puede escribirla la IA o tú, y cada una se puede activar o desactivar. Es solo para los chats de Roleplay.

Abre **Chat settings** y expande **Chat summary**, debajo de **Lorebooks**. En una computadora puedes abrirlo en su propia ventana. Consulta [Abrir una sección en su propia ventana](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Crear una entrada de resumen

1. En **Summary scope**, elige **Last** para los mensajes más recientes, o **Range** para un rango de mensajes.
2. Haz clic en **Generate** para que la IA escriba una entrada, o haz clic en **Write** para escribirla tú.

Cada entrada muestra un título, su rango de origen o su recuento de mensajes, su período si lo tiene, y una estimación de tokens. El período indica cuándo sucede la entrada en la historia, por ejemplo "Día 3, por la tarde". La IA lo completa cuando su prompt de resumen lo pide, como hace el prompt integrado. También puedes definirlo en **Edit**. Puedes activarla o desactivarla, expandirla, cambiarla con **Edit** o borrarla con **Delete**. **Show inactive** y **Hide inactive** cambian lo que muestra la lista. **Activate all** y **Deactivate all** cambian todas las entradas a la vez.

Para cambiar varias entradas, márcalas (en una computadora, mantén Shift y haz clic para seleccionar un rango) y luego usa **Enable selected** (Activar seleccionadas) o **Disable selected** (Desactivar seleccionadas).

Si **Review agent outputs** (Revisar salidas de los agentes) está activado, los resúmenes de IA esperan tu aprobación. Consulta [Aprobaciones de agentes y el Agent suite](approvals-and-agent-suite.md).

### Automatic summaries

El panel **Automatic summaries** mantiene los resúmenes al día mientras chateas.

1. Activa **Enabled**.
2. Define en **Every** cuántos mensajes, tuyos y de la IA, pasan entre un resumen y otro. El valor predeterminado es 5. El rango va de 1 a 200.
3. Define en **Read behind** cuántas de las respuestas más recientes de la IA espera un resumen. El valor predeterminado es 1: la respuesta más reciente se resume cuando llega la siguiente, de modo que hacer swipe nunca cambia una respuesta que ya cubre un resumen. 0 incluye la respuesta más reciente. El rango va de 0 a 20.
4. Opcional: haz clic en **Backfill summary** para resumir un chat antiguo que nunca tuvo resúmenes. Aparece una barra de progreso. Haz clic en **Stop** para terminarlo antes.

Cada resumen automático cubre solo los mensajes que todavía no cubre ningún resumen. El conteo empieza después del mensaje más reciente que cubre cualquier resumen, así que, después de **Backfill** o de un resumen que hayas creado tú, el siguiente resumen automático espera la cantidad de mensajes nuevos indicada en **Every**. En un chat sin resúmenes, el primer resumen automático cubre solo los mensajes más recientes. Usa **Backfill summary** para el resto.

### Prompt de resumen, proveedor y tamaño de salida

- **Summary prompt**: elige un prompt guardado en la lista. **Edit** abre los prompts para que cambies las instrucciones que usa la IA, añadas uno con **New template**, o dupliques, edites y elimines los guardados. Las plantillas son globales: elegir una en un chat de Roleplay cambia el prompt de todos los chats de Roleplay.
- **Summary provider** (Proveedor de resúmenes): la cuenta que escribe los resúmenes. Usa primero tu cuenta de agentes predeterminada y, en segundo lugar, la del propio chat.
- **Maximum output size**: qué longitud puede tener un resumen. El valor predeterminado es 4096 tokens. El rango va de 1 a 32768.

### Fuentes de contexto

Lo que recibe el modelo de resúmenes además del prompt y de los mensajes que resume, elegido como las fuentes de contexto de un agente. Cada solicitud de resumen también lista por nombre a todos los personajes del chat, incluidos los que no están en la escena actual, para que el resumen use los nombres correctos. Esto se aplica a **Generate**, **Range**, **Backfill** y a Automatic summaries; **Combine** no recibe nada de esto.

- **Characters** (Personajes): las tarjetas de todos los personajes del chat. **Public face** (Imagen pública) envía solo el nombre y el Public face de cada uno. Activado de forma predeterminada, con **Public face** seleccionado.
- **Persona**: la tarjeta de tu persona, en **Public face** o **Full card** (Tarjeta completa). Activado de forma predeterminada, con **Public face** seleccionado.
- **Tracker data**: el tracker tal como estaba en el último mensaje que se resume, o solo las secciones que elijas, más la fecha, la hora y la ubicación donde cambiaron dentro de esos mensajes. Desactivado de forma predeterminada.
- **Lorebook entries**: las entradas siempre activas y las entradas cuyas palabras clave aparecen en cualquier lugar de los mensajes que se resumen, sea cual sea la profundidad de escaneo del lorebook. Desactivado de forma predeterminada.
- **Author notes** (Notas del autor): las notas del autor actuales del chat. Desactivado de forma predeterminada.

Como las opciones de visualización de abajo, se aplican a todos los chats de Roleplay hasta que las cambies en un chat. Entonces **Save as default** (Guardar como predeterminado) convierte la elección de ese chat en la predeterminada, y **Reset** (Restablecer) vuelve a ella.

### Opciones de visualización

- **Summary headers & present range**: etiqueta cada entrada del prompt de respuesta con sus mensajes, período y título, por ejemplo `Messages #40–#55 · Day 3 — The harbor`, e indica qué mensajes envía completos el prompt. Esa línea va en el bloque `<context>`, justo antes del mensaje más nuevo, junto con los datos de tracker, porque cambia con cada mensaje. Desactivado de forma predeterminada. Se aplica a todos los chats de Roleplay salvo que lo cambies en un chat. Entonces **Save as default** convierte la elección de ese chat en la predeterminada, y **Reset** vuelve a ella.
- **Private notes**: permite que los resúmenes conserven hechos que solo conocen algunos personajes. Desactivado de forma predeterminada, con **Save as default** y **Reset** como arriba. Consulta [Notas privadas](#private-notes).
- **Hide summarised messages**: oculta los mensajes originales una vez que un resumen los cubre. Desactivado de forma predeterminada.
- **Recent message tail**: mantiene visible esta cantidad de los mensajes más nuevos incluso cuando la ocultación está activada. El valor predeterminado es 10. Sirve cualquier número entero desde 0. Poner 0 oculta todo el lote resumido. Los valores más altos hacen los prompts más grandes y más costosos.
- **Collapse hidden messages**: cambia cómo se ven los mensajes ocultos en la transcripción.

La cola de mensajes recientes limita los mensajes resumidos. Un mensaje resumido anterior a la cola queda fuera del prompt de inmediato, incluso antes de que el siguiente resumen lo oculte. Un mensaje anterior que todavía no cubre ningún resumen se sigue enviando, porque dejarlo fuera haría que se perdiera. Cuando hay mensajes así, Chat summary muestra cuántos hay debajo de **Recent message tail**. Haz clic en **Backfill summary** para resumirlos.

Con **Descartar mensajes antiguos por bloques** activado (Ajustes del chat → Parámetros avanzados), la cola cuenta hacia atrás desde el mensaje más reciente que cubre un resumen, en lugar de hacerlo desde el mensaje más reciente. Los mensajes resumidos salen entonces del prompt solo en el turno en que se guarda un resumen nuevo, de modo que el inicio del historial del chat se mantiene igual entre resúmenes y la caché de prompts sigue reutilizándolo. Consulta [Descartar mensajes antiguos por bloques](../prompts/generation-parameters.md#drop-old-messages-in-steps).

<a id="private-notes"></a>

### Notas privadas

Algunos hechos pertenecen solo a algunos personajes: un secreto, una mentira que solo conoce quien miente, una escena que otro personaje no presenció. Con **Private notes** activado, el modelo de resúmenes puede añadir esos hechos a una entrada como notas privadas, cada una con los personajes que la conocen. Una nota nombra a los personajes por su nombre; un nombre que no coincide con ningún personaje del chat se omite, y una nota sin ningún nombre conocido se omite con él.

En el prompt de respuesta, cada personaje ve solo las notas que lo nombran, después del texto compartido del resumen, como un bloque por grupo de personajes, por ejemplo `[Known only to Kaito: Kaito took the key from the desk.]`. En un chat grupal combinado, los personajes que responden juntos comparten un prompt: cada bloque aparece una vez, marcado con los personajes que nombra, y al modelo se le dice quién lo conoce en lugar de mostrárselo solo a ellos. Las notas se asignan según el nombre del personaje, así que dos personajes con el mismo nombre las comparten. Los agentes a los que se envía el resumen del chat, Advanced memory y los embeddings del resumen nunca ven las notas privadas. Un agente que edita el prompt de respuesta lee ese prompt tal como está, notas incluidas.

Mientras **Private notes** está activado, la tarjeta **Summary prompt** tiene una pestaña **Private notes**. Su prompt le dice al modelo de resúmenes qué cuenta como privado y cómo escribir cada nota. El prompt integrado pide hechos en tercera persona, con una frase corta que el personaje dijo de verdad cuando muestra cómo habla, para poder igualar su voz más adelante. Selecciona **Edit** para cambiar el prompt ahí mismo, por ejemplo para que cada personaje conserve un recuerdo en primera persona; esto también funciona en un chat con un solo personaje. **Reset to default** (Restablecer al predeterminado) recupera el prompt integrado. La app añade el formato de respuesta después de tu prompt, así que editarlo no puede romper cómo se leen las notas. El prompt se aplica a todos los chats, y el prompt de importación de Long-Term Memory nunca lo recibe.

Expande una entrada para leer sus notas. En **Edit**, cambia el texto de una nota, elige quién la conoce, añade una nota con **Add private note** o borra una. Una entrada puede contener notas y ningún texto de resumen.

Cuando se combinan entradas, solo se acorta el texto del resumen. Sus notas pasan sin cambios, cada una etiquetada con la entrada de la que viene, como `Messages #12–#20 — The harbor`. Las entradas con más de 50 notas en total no se pueden combinar. Borra algunas notas primero.

Al desactivar **Private notes** dejan de crearse notas nuevas. Las notas ya guardadas siguen en sus entradas y siguen llegando a sus personajes; bórralas en **Edit** para quitarlas. Con Advanced memory activado, las respuestas reciben los resúmenes a través de Advanced memory, que usa solo su texto compartido, así que ningún personaje recibe las notas privadas.

### Semantic retrieval

Los chats largos acumulan muchos resúmenes. Con **Semantic retrieval** activado, una respuesta conserva los resúmenes más recientes y recupera solo los más antiguos que encajan con lo que está pasando ahora, en lugar de enviarlos todos. Necesita una fuente de embeddings, la misma que usa Memory recall (consulta [Configurar la fuente de embeddings](#set-the-embedding-source-optional)). Con Advanced memory activado, Advanced memory se encarga de recuperar los resúmenes y este ajuste no se usa.

- **Recent summaries** se conservan siempre.
- **Older summaries** define cuántos de los más antiguos puede recuperar una respuesta.
- **Relevance threshold** excluye los resúmenes recuperados que encajan demasiado poco.

Una respuesta recibe los dos tipos en la sección **Chat summary** del preset, con los recuperados primero. Para enviar los recuperados a otro lugar, por ejemplo después del historial del chat, agrega un marcador **Older summaries** al preset. Consulta [Mover los resúmenes recuperados con Older summaries](../prompts/presets.md#move-recalled-summaries-with-older-summaries).

Para comparar los resúmenes con la conversación, Marinara convierte cada uno en un vector (un embedding) y lo guarda con el chat. Mientras Semantic retrieval está activado, cada resumen recibe su vector poco después de guardarse o editarse, ya lo hayas escrito tú, lo haya creado Automatic summaries o lo haya generado un backfill o un combine. Debajo de los controles deslizantes, Chat summary muestra cuántos resúmenes tienen uno, por ejemplo `12/15 summaries vectorized`, y qué modelo de embeddings los crea:

- **Vectorize N missing** crea ahora los vectores que faltan. Úsalo después de activar Semantic retrieval en un chat que ya tiene resúmenes.
- **Re-vectorize all** (Revectorizar todo) vuelve a crear todos los vectores. Úsalo después de que cambie el modelo de embeddings.

<a id="see-which-summaries-a-reply-used"></a>

### Ver qué resúmenes usó una respuesta

**Active context** (Contexto activo) en **Chat settings** enumera, bajo **Chat summary**, los resúmenes que recibió la última respuesta, igual que enumera las entradas de lorebook. La línea de recuento indica cuántos son y cuántos tokens ocupan, aproximadamente. **Chat summary** en la lista de arriba abre el panel Chat summary.

- **RECALLED** (Recuperado): un resumen más antiguo que Semantic retrieval recuperó, con su puntuación de coincidencia, por ejemplo `Vector 0.312`.
- **RECENT** (Reciente): uno de los resúmenes más recientes, que Semantic retrieval conserva siempre.
- **ALWAYS** (Siempre): se envió porque Semantic retrieval está desactivado, o está activado pero no pudo elegir (por ejemplo, sin una fuente de embeddings).

Primero van los resúmenes recuperados y después los recientes. Cada fila muestra los mensajes que cubre, como `#12–#40`, y una línea `Known only to …` por cada grupo de personajes que nombran sus notas privadas. Selecciona una fila para leer su texto y sus notas. **Open** (Abrir) lleva a esa entrada en el panel Chat summary.

Una respuesta escrita por una versión anterior de Marinara no tiene ese registro. Hasta la siguiente respuesta, Active context muestra los resúmenes que recibe toda respuesta y marca la lista como una estimación; los resúmenes recuperados aparecen después de esa respuesta. Con Advanced memory activado, Active context muestra una sola línea en vez de filas, porque Advanced memory decide qué recibe cada respuesta.

<a id="when-messages-change"></a>

### Cuando cambian los mensajes

Cada entrada recuerda el texto de los mensajes que cubre. Cuando editas uno de esos mensajes, cambias a otra versión suya con swipe o lo eliminas, la entrada muestra **Messages changed** (Mensajes modificados). Ocultar o mostrar un mensaje no cuenta. Las entradas escritas antes de que existiera esto empiezan a rastrearse la primera vez que Chat summary las comprueba, así que las ediciones anteriores no se muestran.

Una entrada marcada ofrece dos botones, y no cambia nada hasta que eliges uno:

- **Re-summarize** (Volver a resumir) vuelve a escribir la entrada a partir de sus mensajes, incluidos los que ocultó, con el **Summary prompt** actual y las fuentes de contexto actuales. Un mensaje que ocultaste tú mismo a la IA se queda fuera, y la entrada deja de cubrirlo. La entrada conserva su lugar en la lista, sigue activada o desactivada y conserva los mensajes que ocultó. Si editaste la entrada a mano, Chat summary pregunta antes, porque tus ediciones se reemplazan. También pregunta en el caso de las entradas escritas antes de que empezara el rastreo, ya que no puede saber si se editaron. Con **Private notes** activado, las notas nuevas reemplazan a las anteriores; con él desactivado, la entrada conserva sus notas. Una entrada que cubre más de 500 mensajes no se puede resumir de nuevo.
- **Keep as is** (Dejar tal cual) deja el texto como está y quita la marca hasta que los mensajes vuelvan a cambiar.

Al combinar una entrada marcada, la entrada combinada también queda marcada. Con Advanced memory activado, las entradas nunca se marcan: Advanced memory mantiene al día sus propios resúmenes.

### Eliminar mensajes

Al eliminar mensajes también se actualizan las entradas de resumen, vayan o no los mensajes a la pestaña **Trash** (Papelera):

- Una entrada cuyos mensajes se eliminan todos se elimina junto con ellos.
- Eliminar los últimos mensajes del chat también elimina cada entrada que cubre alguno de ellos, igual que **Branch from here** (Ramificar desde aquí) deja fuera esas entradas. Una entrada que escribiste con **Write** en **Last** no cubre ningún mensaje, así que permanece.
- Una entrada que pierde algunos de sus mensajes mientras otros permanecen se queda tal como está y muestra **Messages changed**. Consulta [Cuando cambian los mensajes](#when-messages-change).

Los mensajes restantes que ocultaba una entrada eliminada vuelven a mostrarse, igual que cuando eliminas la entrada tú mismo. Restaurar mensajes desde la pestaña **Trash** no devuelve sus entradas.

### Chats grupales combinados

En un chat grupal combinado, una sola respuesta habla por todos los personajes. Una parte de una entrada escrita para ciertos personajes, como `{{#if char == "Kaito"}}…{{/if}}`, se conserva para todos los personajes a los que se aplica y se marca con quiénes la conocen, por ejemplo "known only to Kaito". Las partes que solo recibe el **Narrator** (Narrador) de Advanced memory quedan fuera. En los chats grupales en los que los personajes responden de uno en uno y en los chats de un solo personaje, cada personaje lee las entradas como antes, y el Narrator lee todas las partes.

## Automatic summarization (Conversation)

Los chats de Conversation resumen cada día del calendario y luego combinan las semanas terminadas en un resumen de semana. El prompt entonces incluye solo los resúmenes de semana, los resúmenes de día de la semana actual y los mensajes de hoy. Esto se ejecuta por su cuenta y no se puede desactivar.

### Editar los resúmenes

1. Abre un chat de Conversation y haz clic en **Chat settings**.
2. Busca **Automatic summarization**.
3. Haz clic en **Edit summaries**.

La ventana lista primero las semanas y luego los días que aún no se han combinado en un resumen de semana. Expande una entrada para editar su texto de **Summary** y sus filas de **Key details**.

### Definir cuándo termina un día

- **Day rollover hour**: la hora en que empieza un nuevo día para los resúmenes. El valor predeterminado es 4 AM. Puedes elegir cualquier hora desde las 12 AM hasta las 11 AM. Los mensajes anteriores a esta hora cuentan como del día anterior. Elige una hora en la que no estés chateando. Si la cambias cuando ya existen resúmenes, Marinara te advierte que los resúmenes antiguos usaron la hora anterior.
- **Recent message tail**: cuántos de los mensajes más nuevos de hoy se mantienen palabra por palabra después de resumirse. El valor predeterminado es 10. Los valores más altos hacen los prompts más grandes y más costosos.

### Rellenar los días que faltan

A un día le puede faltar su resumen, por ejemplo después de importar un chat antiguo. En la ventana, el panel **Missing summaries** tiene un botón **Backfill**. Reintenta hasta 14 días recientes a la vez. Cambiar el modelo de resumen no reescribe las entradas de día o de semana que ya existen.

## Advanced memory recall (Roleplay y Game mode)

<a id="fixing-memory-problems"></a>
<a id="optional-decision-model"></a>
<a id="deciding-who-sees-new-messages"></a>
<a id="turn-it-on"></a>
<a id="settings"></a>
<a id="prepare-existing-history"></a>
<a id="re-scan-scenes"></a>
<a id="character-recollections"></a>
<a id="in-game-mode"></a>
<a id="advanced-memory-reference"></a>
<a id="how-scenes-are-detected-and-summarized"></a>
<a id="the-live-window-and-the-budget"></a>
<a id="what-recall-returns"></a>
<a id="access-memories-for-this-chat"></a>
<a id="who-can-read-a-scene"></a>
<a id="how-decision-recall-works"></a>
<a id="preset-placement"></a>
<a id="limits"></a>

Advanced memory recall es un modo opcional que gestiona conjuntamente la ventana del historial actual, los resúmenes de continuidad y los fragmentos antiguos. Divide el chat en escenas, resume cada escena terminada y recupera las escenas y los mensajes exactos que importan para cada respuesta. Funciona sin el interruptor Agents y no necesita ningún agente descargable. Su configuración, sus ajustes y su referencia tienen una guía propia: consulta [Advanced memory recall](advanced-memory.md). Ve directamente a [Reparar problemas de memoria](advanced-memory.md#fixing-memory-problems), [Modelo de decisión opcional](advanced-memory.md#optional-decision-model) o [Decidir quién ve los mensajes nuevos](advanced-memory.md#deciding-who-sees-new-messages). Para saber cómo funciona, consulta la [Referencia de Advanced memory](advanced-memory.md#advanced-memory-reference).

<a id="troubleshooting"></a>

## Solución de problemas

| Problema | Solución |
| --- | --- |
| Memory recall no recupera nada | Comprueba que haya una fuente de embeddings configurada. Si los fragmentos muestran **Embedding unavailable**, configura un modelo en **Semantic search (embeddings)** o usa el modelo integrado. Consulta [Configuración del modelo integrado](../connections/local-model.md). |
| Los fragmentos muestran **Waiting for vector** | Dales tiempo. Las huellas se construyen después de las respuestas mientras **Enable memory recall** está activado. |
| Nada parece relacionado | La recuperación solo agrega memorias muy relacionadas. No agregar nada es normal. |
| Memory recall no agrega nada mientras el chat es corto | Es lo esperado. Solo agrega mensajes que ya no caben en la ventana de contexto. Consulta [Qué agrega Memory recall](#what-memory-recall-adds). |
| La recuperación empeoró después de cambiar de modelo de embeddings | Haz clic en **Re-vectorize all** en **Memories for this chat**. |
| Los resúmenes no se generan | El chat necesita una cuenta de texto que funcione. Chat summary usa **Summary provider**. Si ninguna funciona, se omite la generación. |
| Los resúmenes de IA nunca aparecen | Puede que **Review agent outputs** esté esperando tu aprobación. |
| Un resumen está atascado | Los resúmenes fallidos se reintentan tras un retardo. Ejecuta **Backfill summary** (Roleplay) o **Backfill** (Conversation). |

Para otros problemas, consulta [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md).

## Guías relacionadas

- [Advanced memory recall](advanced-memory.md)
- [Configuración del modelo integrado](../connections/local-model.md)
- [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md)
- [Conversation mode: primeros pasos](../conversation/getting-started.md)
- [Roleplay mode: primeros pasos](../roleplay/getting-started.md)
- [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md)
