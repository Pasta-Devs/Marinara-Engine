# Peek prompt: mira lo que recibió la IA

Peek prompt muestra el texto exacto que Marinara Engine envió al modelo para una respuesta, o una vista previa en vivo de la siguiente. Úsalo cuando una respuesta no es lo que esperabas y quieres saber qué vio el modelo.

El prompt (las instrucciones enviadas a la IA) es el bloque completo de instrucciones e historial del chat que Marinara arma y envía. El modelo lo lee y escribe la respuesta.

## Abrir Peek prompt

Hay dos formas de abrir la ventana **Assembled prompt** (Prompt armado).

Desde un mensaje:

1. Toca el mensaje de IA más reciente para mostrar su barra de acciones.
2. Haz clic en **Peek prompt** (una lupa).

Solo aparece en el último mensaje de IA. Los mensajes más antiguos no lo muestran.

Desde el menú más o el cuadro de entrada. Estas opciones funcionan incluso antes de la primera respuesta de la IA:

- Haz clic en el botón con el signo más y luego en **Peek prompt**. Consulta [El menú más](sending-and-streaming.md#the-plus-menu).
- Escribe `/prompt` en el cuadro de mensaje y envíalo.
- O escribe este texto exacto y envíalo: `{{prompt}}`

**Peek prompt** en el menú más conserva tu borrador en el cuadro. Si envías `/prompt` o uno de los textos `{{prompt}}`, `{{prompt_preview}}` o `{{preview_prompt}}` por sí solo, Marinara vacía el cuadro y abre la ventana sin enviar un mensaje.

## Qué muestra la ventana

Una insignia junto al título indica qué versión del prompt estás leyendo.

| Insignia | Significado |
| --- | --- |
| **Exact text model request** | La petición literal que se envió al modelo. |
| **Live preview** | Una vista previa armada en este momento. |
| **Raw messages** | La lista sin procesar de mensajes. |
| **Prompt preview** | Una vista previa general. |
| **Decision test preview** | Un prompt armado con las respuestas de una prueba de decisiones. No se envió al modelo de chat. |

Debajo, un panel de información puede mostrar el servicio y el modelo, un recuento estimado de tokens y el recuento real de tokens del prompt cuando termina una respuesta. Un token es un pequeño fragmento de texto que los modelos cuentan en lugar de palabras. También muestra etiquetas con los valores usados, como **Temperature**, **Max output tokens**, **Thinking**, **Reasoning**, **Verbosity**, **Service tier** y **Assistant prefill**, y valores de muestreo como **Top P**, **Top K** y **Min P**. Las etiquetas como **Service tier** y **Assistant prefill**, y los valores de muestreo, son ajustes avanzados del modelo. Al principio puedes ignorarlos. Si el primer modelo falló y tu respaldo escribió la respuesta, el panel nombra el modelo que falló y un motivo breve, como "key rejected" o "rate limited".

El resto es el prompt en secciones plegables, cada una con su propia estimación aproximada de tokens. Los mensajes del chat se agrupan bajo **Chat history** (Historial del chat). En una petición exacta guardada, el servicio puede haber combinado varios turnos del chat en un solo bloque, así que expande cada bloque para ver todo el texto. Haz clic en el encabezado de una sección para abrirla o cerrarla.

Parte del texto se añade a una profundidad del chat: la **Nota del autor**, las entradas de World Info configuradas en **@Depth** y el **Prompt de profundidad** de un personaje. Con **Posprocesamiento de mensajes** en **Aplicar** (la opción predeterminada), el modelo recibe este texto dentro del mensaje de usuario cercano, así que aparece en un mensaje de **Tú**. Peek lo señala allí con su propio encabezado, como **Nota del autor · enviada dentro de tu mensaje**, **World Info @depth 4 · enviado dentro de tu mensaje** o **Prompt de profundidad del personaje @depth 4 · enviado dentro de este mensaje**. Con **No aplicar**, se envía como un mensaje **Sistema** independiente. El prompt de profundidad de un personaje se añade con el rol configurado en la tarjeta. Si ese rol es el de asistente, el texto pasa a formar parte de un mensaje del asistente o de un nuevo mensaje del asistente.

Una **Exact text model request** es la petición tal como se envió para esa respuesta. Se guardó antes de todo lo que se ejecutó después de la respuesta, como un resumen automático o la ocultación de mensajes, así que puede contener mensajes que la siguiente respuesta no recibirá. Haz clic en **Show current context** (Mostrar el contexto actual) para armar el prompt a partir del chat tal como está ahora, sin enviarlo. Haz clic en **Show sent request** (Mostrar la petición enviada) para volver.

En un chat grupal de Roleplay en modo Individual con **Others' public faces** (Imágenes públicas de los demás) activado y más de un personaje activo, una vista previa en vivo muestra la imagen pública de cada personaje activo donde la recibirá la siguiente respuesta, y una nota lo indica. El turno de cada personaje omite su propia imagen pública, así que abre Peek prompt en la respuesta más reciente para ver exactamente lo que recibió ese personaje. Con Advanced memory activado, la vista previa muestra en cambio el turno del primer personaje activo, sin su propia imagen pública. Consulta [Chats grupales y conversaciones grupales](group-chats.md).

### Copiar el prompt

Haz clic en el botón de copiar que está junto al botón de cerrar. Copia todas las secciones y todos los mensajes como texto sin formato, en el orden en que se enviaron, incluidas las secciones cerradas. Cada mensaje empieza con una línea que nombra su rol, como `[system]`, `[user]` o `[assistant]`. En una petición exacta guardada, copia la petición tal como se envió. Copiar no envía nada.

### Buscar texto en el prompt

Usa el campo **Find** (Buscar) de la parte superior, o pulsa <kbd>Ctrl</kbd>+<kbd>F</kbd> (<kbd>Cmd</kbd>+<kbd>F</kbd> en un Mac) dentro de la ventana. La búsqueda no distingue mayúsculas y minúsculas y abarca todo el prompt, incluidas las secciones cerradas y el historial del chat. El contador muestra la coincidencia actual, por ejemplo "2 of 5". Usa los botones de arriba y abajo, o <kbd>Enter</kbd> y <kbd>Shift</kbd>+<kbd>Enter</kbd>, para moverte entre coincidencias. Desde la última coincidencia vuelve a la primera, y desde la primera salta a la última. Mientras **Find** tiene texto, la ventana muestra el texto completo de los mensajes. Vacía el campo para volver a las secciones.

## Revisar una respuesta con Reply checkup

Cuando Marinara detecta una causa probable de una respuesta deficiente, la ventana muestra un panel **Reply checkup** (Revisión de la respuesta) encima del prompt. Puede decir:

- La tarjeta de personaje es grande y ocupa una parte importante del presupuesto del prompt (**Large character card**).
- La respuesta alcanzó su límite de tokens y se detuvo a mitad de una frase (**Cut off**).
- El modelo no devolvió ningún texto visible (**Empty reply**).
- No se enviaron mensajes antiguos porque el prompt no cabía (**N older messages not sent**).
- Algunas entradas del lorebook (libro de trasfondo) coincidieron pero no cupieron en el presupuesto (**N lorebook entries left out**).
- El límite de la respuesta se redujo para hacer sitio al prompt (**Reply limit cut**).

Cuando ayuda, un enlace salta al ajuste que hay que cambiar, como **Max output tokens** o **Lorebook token budget**.

## Depurar una respuesta inesperada

Abre **Assembled prompt** y revisa:

- **Información que falta.** Si una entrada de lorebook, una memoria o un detalle de la persona no está en ninguna sección, el modelo nunca lo vio.
- **Etiquetas de parámetros.** Un valor alto de **Temperature** puede volver aleatorias las respuestas, y un valor bajo de **Max output tokens** puede cortarlas.
- **Chat history.** Confirma que los mensajes que esperas están ahí, en el orden correcto.
- **Recuento de tokens.** Un prompt grande puede empujar los mensajes más antiguos fuera del límite del modelo.

Luego corrige la causa: edita una tarjeta de personaje, ajusta una entrada de lorebook o cambia un ajuste de generación. Consulta [Parámetros de generación](../prompts/generation-parameters.md).

Para leer la dirección que hay detrás de una respuesta guiada, usa **Stored guidance** (Guía guardada) en el mensaje. Consulta [Generación guiada e Impersonate](guided-and-impersonate.md#read-stored-guidance).

<a id="testing-decision-statements"></a>

## Probar declaraciones de decisión

Un [Decision model](../connections/decision-models.md) (modelo de decisión) responde preguntas de sí o no para funciones como los lorebooks. **Decision diagnostics** (Diagnóstico de decisiones), dentro de Peek prompt, te permite inspeccionar y probar esas preguntas en el chat actual.

1. Abre Peek prompt y busca **Decision diagnostics**.
2. Al abrirlo, o al hacer clic en **Preview inputs** (Vista previa de entradas), se preparan los cuerpos de las solicitudes sin preguntar a ningún modelo. Expande **Prepared request bodies** (Cuerpos de solicitudes preparados) para ver los mensajes recientes, las declaraciones resueltas, las opciones y el formato de la solicitud.
3. Haz clic en **Test decisions** (Probar decisiones) para hacerle a tu modelo de decisión las preguntas permitidas.

**Test decisions** hace solicitudes reales, así que un modelo alojado puede cobrarlas. No escribe una respuesta de chat, no ejecuta agentes, no cambia el estado del juego ni guarda sus respuestas o temporizadores en el chat. Puede que algunas declaraciones de lorebook posteriores solo resulten accesibles después de responder una anterior. Una prueba explícita puede esperar a un modelo local de razonamiento aunque las decisiones normales anteriores a la respuesta se aplacen. Esto no cambia tu ajuste para las respuestas en vivo.

Cada resultado muestra su puntuación cuando la hay, el umbral de una declaración de sí o no, y la respuesta. Un modelo que solo devuelve "yes" o "no" se indica como tal, y su respuesta no se muestra como una probabilidad. Los resultados de elección muestran la opción elegida. Las decisiones mantenidas, aplazadas, por encima del límite, no disponibles y fallidas tienen cada una su propia explicación.

Después de una prueba, el prompt de abajo usa las respuestas de la prueba. Haz clic en **Show original prompt** (Mostrar prompt original) para volver a lo que abriste, o en **Show tested prompt** (Mostrar prompt probado) para volver al prompt probado. **Requests sent and results** (Solicitudes enviadas y resultados) muestra los cuerpos reales de las solicitudes y los resultados, sin encabezados de autenticación.

Si no funcionó: **Could not prepare the decision test. Check the chat connection and try again.** Comprueba que el chat tiene un modelo que funcione y vuelve a intentarlo.

Las pruebas usan el chat y los ajustes actuales, incluso cuando abriste Peek prompt desde una respuesta anterior. No reconstruyen las solicitudes de decisión originales. Cubren las declaraciones del prompt y las decisiones de lorebook, no la activación de agentes ni las decisiones posteriores a la respuesta.

Cuando **Use decision model** (Usar modelo de decisión) está activado para Advanced memory (la función de memoria a largo plazo de Marinara; consulta [Recuperación de Advanced memory](../agents/advanced-memory.md)), el panel también muestra **Advanced memory activity** (Actividad de Advanced memory). Estos informes guardados muestran la última recuperación y la última comprobación de fin de escena con su modelo, tiempo, puntuaciones, selecciones y estado del respaldo. Describen llamadas anteriores, no la vista previa actual, y pueden aparecer aunque el prompt no tenga declaraciones de decisión. Los swipes (respuestas alternativas) compatibles pueden reutilizar un informe de recuperación anterior. Cada informe conserva hasta 128 resultados, primero los seleccionados, y cuenta el resto. Los informes nuevos aparecen después de la siguiente llamada permitida al modelo de decisión. Verlos no hace ninguna solicitud al modelo.

## Guías relacionadas

- [Parámetros de generación](../prompts/generation-parameters.md): los valores que se envían con el prompt.
- [Presupuestos de tokens y recursión de lorebooks](../lorebooks/token-budgets.md): por qué se omitió una entrada.
- [Memory recall y resúmenes del chat](../agents/memory.md): las memorias que puede contener un prompt.
- [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md): soluciones para problemas comunes.
