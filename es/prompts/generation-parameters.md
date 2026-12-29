# Parámetros de generación

Los parámetros de generación son los ajustes que controlan cómo escribe el modelo cada respuesta, como **Temperature** (Temperatura) y **Max output tokens** (Máximo de tokens de salida). Los presets (ajustes guardados) y los modelos aportan valores predeterminados, y la sección **Advanced parameters** (Parámetros avanzados) de **Chat settings** (Ajustes del chat) los sustituye para un chat. Los valores predeterminados funcionan bien para el chat normal y el roleplay, así que cambia estos ajustes solo para arreglar un problema concreto.

## Dónde encontrarlos

| Qué | Dónde |
| --- | --- |
| Valores iniciales de un preset | **Presets**, abre un preset, pestaña **Parameters** (Parámetros) |
| Valores guardados en un modelo | **Connections** (Conexiones), abre el modelo, sección **Default chat parameters** (Parámetros de chat predeterminados) |
| Sustituciones para un chat | **Chat settings**, sección **Advanced parameters** |

Los presets no fijan límites de tokens de contexto ni de salida. Configura la ventana de contexto en **Connections**, y los límites de salida en **Connections** o en **Advanced parameters**. Los archivos de preset antiguos siguen cargándose, pero se ignoran sus límites de tokens guardados. El **Marinara's Universal Preset** integrado no aporta ningún parámetro de generación.

Para sustituir los parámetros de un chat:

1. Abre el chat.
2. Abre **Chat settings**.
3. Busca **Advanced parameters** y haz clic para desplegarlo.
4. Busca el parámetro, por ejemplo **Temperature**, y escribe un valor nuevo.
5. Revisa el pequeño interruptor junto a su nombre. Si está desactivado, actívalo. Un parámetro con el interruptor desactivado no se envía, así que tu cambio no hace nada. **Temperature** empieza con su interruptor desactivado (consulta [El interruptor de envío](#the-send-switch)).

Verás una nota: "Change generation settings for this chat only. Leave these alone unless you know what they do." (Cambia los ajustes de generación solo para este chat. No los toques salvo que sepas lo que hacen.) **Advanced parameters** está disponible en los chats de Conversation, Roleplay y Game.

## Cada parámetro en lenguaje claro

Cada parámetro numérico tiene una casilla de entrada y, salvo **Min P**, un interruptor de envío (consulta más abajo).

| Parámetro | Qué hace | Rango |
| --- | --- | --- |
| **Temperature** | Aleatoriedad. Más bajo es más enfocado y predecible. Más alto es más creativo. Cerca de 1 es un punto medio común. | De 0 a 2 |
| **Max output tokens** | La respuesta más larga que el modelo puede escribir en un turno. Los tokens son fragmentos pequeños de texto. Súbelo si las respuestas se cortan. | Sin límite superior fijo |
| **Top P** | El modelo solo elige entre las palabras más probables cuya probabilidad combinada alcanza este valor. 1 lo considera todo. | De 0 a 1 |
| **Top K** | Limita el modelo a las pocas palabras más probables en cada paso. 0 lo desactiva. Muchos proveedores lo ignoran. | De 0 a 500 |
| **Min P** | Excluye las palabras cuya probabilidad sea inferior a esta proporción de la palabra más probable. 0 lo desactiva. Solo se envía al modelo integrado y a servidores personalizados compatibles con OpenAI, como llama.cpp y KoboldCpp. | 0 a 1 |
| **Frequency** | Penaliza las palabras cuanto más veces aparecieron ya. Los valores positivos reducen las palabras repetidas. | De -2 a 2 |
| **Presence** | Penaliza las palabras que aparecieron aunque sea una vez. Los valores positivos empujan hacia temas nuevos. | De -2 a 2 |

**Frequency** y **Presence** son las penalizaciones por repetición.

**Reasoning effort** (Esfuerzo de razonamiento) le dice a un modelo con capacidad de razonamiento, uno que primero resuelve un problema en pasos ocultos, cuánto razonar antes de responder. Las opciones son **Off**, **Low**, **Medium**, **High**, **Extra high** y **Maximum**. Gemini Helium tiene además **Minimal**. Si el modelo no admite tu nivel, Marinara envía el más cercano que sí admite. Después de elegir un modelo, los botones llevan el nombre del nivel que recibe ese modelo, así que **Maximum** puede aparecer como **Max**, **Extra high** o **High**. OpenRouter, NanoGPT y Mistral indican los niveles de cada modelo en su lista de modelos, y los botones siguen esa lista.

- Con el interruptor de envío activado, **Off** le pide al proveedor que desactive el razonamiento, cuando se sabe que el modelo lo admite. Algunos modelos no pueden desactivar el razonamiento y pueden seguir devolviéndolo. Elige un modelo sin razonamiento cuando sea imprescindible que no lo haya.
- Con el interruptor de envío desactivado, no se envía ninguna preferencia de razonamiento, y el proveedor usa su propio valor predeterminado.

Algunos modelos siempre razonan, como Mistral 5, Kimi K3 y MiniMax M4. No tienen el botón **Off** y, si habías guardado **Off**, Marinara envía **Low**. Sus valores de **Temperature** y **Top P** son fijos, así que el panel no muestra ninguno de los dos. MiniMax M4 razona en **Max** cuando no recibe un nivel.

**Verbosity** (Verbosidad) fija cuán largas y detalladas deben ser las respuestas: **None**, **Low**, **Medium** o **High**. Solo algunos modelos lo usan.

## Consejos de ajuste

Cambia un ajuste a la vez para que puedas saber qué ayudó. Son reglas generales, y los modelos difieren.

| Problema | Prueba |
| --- | --- |
| Las respuestas se sienten rígidas o repetitivas | Sube **Temperature** un poco, a un valor entre 1.1 y 1.3. |
| Las respuestas se sienten caóticas o se salen del tema | Baja **Temperature**, a un valor entre 0.7 y 0.9. |
| Las respuestas se cortan | Sube **Max output tokens**. |
| Un personaje repite la misma forma de expresarse | Sube **Frequency** o **Presence** un poco, a un valor entre 0.3 y 0.6. |

Para ver qué parámetros se enviaron en un mensaje, usa **Peek prompt**. Muestra el prompt (las instrucciones enviadas a la IA) ensamblado más el modelo, la temperatura, el máximo de tokens, el esfuerzo de razonamiento y más.

<a id="the-send-switch"></a>

## El interruptor de envío

Cada parámetro numérico excepto **Min P**, más **Reasoning effort** y **Verbosity**, tiene un pequeño interruptor junto a su nombre. No tiene etiqueta de texto. Pasa el cursor sobre él para ver "This parameter is sent to the model" (Este parámetro se envía al modelo) o "This parameter is not sent to the model." (Este parámetro no se envía al modelo).

- Activado: Marinara incluye el parámetro en la solicitud.
- Desactivado: Marinara lo deja fuera, y el proveedor usa su propio valor predeterminado. Esto es distinto de un valor como 0 o 1, que sigue diciéndole al proveedor qué usar. **Min P** no tiene interruptor: 0 no envía nada, y cualquier valor mayor se envía a los servicios que lo admiten (consulta la tabla de arriba).

Úsalo cuando un proveedor diga que dos ajustes no se pueden usar juntos (desactiva uno), o cuando un error diga que un parámetro no se acepta (desactívalo) o es obligatorio (actívalo).

En los **Advanced parameters** de un chat, solo **Max output tokens** y **Reasoning effort** se envían de forma predeterminada.

## Valores predeterminados

Estos son los valores que muestra el editor, no siempre lo que se envía. Sin preset, la generación empieza con 4096 tokens de salida antes de aplicar las sustituciones del modelo y del chat. La línea **Effective** (Efectivo) muestra el valor resultante.

| Parámetro | Valor inicial | Enviado de forma predeterminada |
| --- | --- | --- |
| Temperature | 1 | No |
| Max output tokens | 4096 en Conversation, 8192 en Roleplay; sin sustitución de Game | Sí |
| Top P | 1 | No |
| Top K | 0 (desactivado) | No |
| Min P | 0 (desactivado) | No; un valor superior a 0 se envía donde se admite Min P |
| Frequency | 0 | No |
| Presence | 0 | No |
| Reasoning effort | Maximum | Sí |
| Verbosity | High | No |

Un valor sigue mostrándose en la casilla cuando su interruptor de envío está desactivado. No se envía hasta que actives el interruptor.

## Prefills y etiquetas de pensamiento

**Assistant prefill** es un texto opcional que se agrega al comienzo de la respuesta de la IA. Déjalo vacío salvo que un modelo lo admita.

- Es lo último que se envía, después de tu mensaje y de todas las instrucciones que lo siguen.
- Si el chat termina en una respuesta de la IA y **Post-processing messages** está en **Apply**, el prefill se agrega al final de esa respuesta.
- Algunos modelos rechazan un prompt que termina con las propias palabras de la IA, incluido **Claude (Subscription)** con cualquier modelo. Para ellos, Marinara agrega el prefill al comienzo de la última respuesta de la IA, así que la respuesta nueva no empieza con él.
- En un chat que todavía no tiene ninguna respuesta de la IA, el prefill se envía como tu mensaje al final.

**Assistant reasoning prefill** (Prellenado del razonamiento del asistente) es un texto oculto opcional que se agrega al comienzo del razonamiento de la IA, antes de la respuesta visible. Úsalo solo con modelos que admitan un prefill de razonamiento independiente, como Kimi K3. Se puede usar junto con **Assistant prefill**.

**Thinking tags** (Etiquetas de pensamiento) le dicen a Marinara cómo marca un modelo su razonamiento oculto en el texto plano, para que pueda ocultar ese razonamiento tras **View model thoughts** (Ver los pensamientos del modelo). Escribe una envoltura por línea, con un hueco en el medio para el texto oculto. Las envolturas comunes como think, thinking, thought, pipe, channel y los pares de corchetes ya se reconocen. Solo necesitas esto para una envoltura poco habitual.

## Custom parameters

**Custom parameters** (Parámetros personalizados) te permite agregar ajustes en bruto para los que Marinara no tiene un campo. Escribe un objeto JSON, y Marinara lo fusiona en la solicitud.

- Guardados como valores predeterminados de un modelo, se envían en cada generación de texto que usa el modelo: Conversation, Roleplay, Game, Noodle, resúmenes, agentes y paquetes de agentes instalados. Esto incluye los endpoints personalizados de tu propia máquina.
- Los Custom parameters por chat se agregan para ese chat y sustituyen las claves coincidentes guardadas en el modelo.
- Una clave incorrecta puede hacer que el proveedor rechace la solicitud. Usa `true`, `false` y `null` en minúsculas. Deja esto vacío salvo que la guía de un proveedor te diga que agregues una clave.

## Service tier

**Service tier** (Nivel de servicio) solo aparece cuando la cuenta del chat usa OpenRouter o NanoGPT. Elige cómo enruta el proveedor tu solicitud. **Default** no envía ningún nivel. **Flex** puede ser más barato y más lento. **Priority** puede ser más rápido y costar más.

## Save as connection default

En la parte inferior de **Advanced parameters**, **Save as connection default** guarda tus valores actuales en el modelo. Los chats nuevos que usan ese modelo parten entonces de ellos. Solo aparece para un modelo normal y guardado. Está oculto para el grupo aleatorio y para el modelo integrado.

**Reset to defaults** (Restablecer valores predeterminados) borra todos los cambios por chat y devuelve el chat a sus ajustes heredados. Los interruptores de envío heredados siguen el modelo seleccionado. Un interruptor de envío que cambiaste tú sigue siendo una sustitución del chat hasta que lo restablezcas.

## Cómo se superponen y sustituyen los valores predeterminados

Marinara resuelve cada parámetro recorriendo esta lista. Los elementos posteriores sustituyen a los anteriores.

1. Los **Parameters** del preset, o los valores predeterminados integrados si no se usa ningún preset. La salida empieza en 4096 tokens, porque los presets no pueden fijar límites de salida. En Roleplay, el **Prompt preset override** (Reemplazo del preset de prompt) de un modelo tiene prioridad sobre el preset seleccionado en el chat.
2. Los **Default chat parameters** del modelo.
3. Los **Advanced parameters** de este chat.
4. Límites de salida. Game aplica el límite de salida conocido del modelo, y el **Max output tokens override** (Sustitución del máximo de tokens de salida) guardado en el modelo limita las solicitudes en todos los modos. El contexto disponible puede reducir aún más el presupuesto.

La línea **Effective** junto a un parámetro muestra el valor que se usa y de qué capa viene, por ejemplo **Effective: 16384 · this chat**, o **Effective: 4096 · output token cap** cuando se aplica el límite guardado en el modelo. Un interruptor de envío desactivado muestra **not sent**. Los servicios todavía pueden exigir parámetros o ajustar valores no compatibles. Custom parameters y el ajuste al contexto pueden cambiar la solicitud final. Restablecer los parámetros del chat solo quita la sustitución de este chat (elemento 3). El valor viene entonces de los **Default chat parameters** del modelo, si están configurados, o si no, del preset. Los límites de salida (elemento 4) se siguen aplicando después.

Ningún modo añade sus propios valores por encima. Una [escena](../roleplay/scenes.md) sigue estas capas como cualquier chat de Roleplay. Game usa los parámetros guardados del modelo y del chat sin forzar el muestreo, el razonamiento ni un tamaño mínimo de salida.

## Algunos modelos ignoran algunos parámetros

No todos los modelos aceptan todos los parámetros. Cuando Marinara sabe que un modelo ignora o rechaza un ajuste, lo deja fuera de la solicitud y oculta su control. Esto es común con los modelos de razonamiento, que rechazan ajustes de muestreo como la temperatura. Por ejemplo, los modelos Gemini 3 y Gemini 4 no aceptan **Temperature**, **Top P**, **Top K**, **Frequency** ni **Presence**.

Algunos servicios también bloquean un ajuste aunque el propio modelo lo acepte. OpenRouter indica qué acepta cada modelo, y Marinara oculta el resto. Otros servicios solo lo comunican al rechazar una solicitud. Si el rechazo menciona uno de estos ajustes, Marinara vuelve a enviar el mensaje sin él para que la respuesta llegue de todos modos, y a partir de entonces omite ese ajuste para ese servicio y modelo. Su control se oculta como los demás. Marinara lo recuerda durante 30 días. Un ajuste que añadas tú en Custom parameters siempre se envía tal como lo escribiste.

Con un modelo de enrutamiento automático que cambia qué modelo responde cada vez, los parámetros pueden comportarse de forma distinta de un turno a otro. Fija un solo modelo para mantener un comportamiento estable.

<a id="parameters-for-agents"></a>

## Parámetros para agentes

Las llamadas de los agentes usan los **Default chat parameters** guardados en el modelo con el que se ejecutan: el modelo propio del agente, luego el modelo con la tarea **Agents** (Agentes) y luego el modelo del chat. Los interruptores de envío y los límites del modelo se aplican como en una respuesta del chat. Las reglas de abajo indican cuándo usan los agentes los **Advanced parameters** del chat.

En Roleplay, **Reasoning effort** del chat y su interruptor de envío también se aplican al **Prompt model** de Illustrator. Las ilustraciones automáticas, los comandos del narrador y las ilustraciones manuales usan ese ajuste si lo has definido. El modelo de respaldo usa su propio nivel de razonamiento guardado cuando lo tiene.

- **Se envían a los agentes:** Temperature, Top P, Top K, Frequency, Presence, Reasoning effort, Verbosity, Service tier, Custom parameters, los encabezados personalizados y los parámetros adicionales que agregas en **Settings** (Configuración), luego **Advanced** (Avanzado) y luego **Parameters** (Parámetros), como Top A o una semilla. Un parámetro con el interruptor de envío desactivado no se envía.
- **No se envían a los agentes:** Max output tokens, secuencias de parada, prefills, Thinking tags y otros ajustes de formato del prompt. Cada agente conserva su propio **Max output tokens**.
- **Temperature:** un agente usa la temperatura guardada en el modelo, o 0.7 si no hay ninguna guardada. Beholder siempre usa 0, y el escritor de prompts de Illustrator usa su propio valor. Durante una respuesta del chat, los agentes que usan el modelo del chat toman la temperatura y los interruptores de envío que resolvió el chat. Los reintentos usan los valores guardados del modelo.
- **Reasoning effort:** el nivel que eliges, o **Off** (Desactivado), se aplica a todos los agentes de ese modelo, si el modelo lo admite. **Use custom defaults for this model** (Usar valores predeterminados personalizados para este modelo) inicia Reasoning effort en **Maximum** en la mayoría de los servicios (**Default** en Codex), así que los agentes razonan al nivel más alto, lo que es más lento y cuesta más. Elige un nivel inferior, o desactiva su interruptor de envío, para que razonen menos. Si no hay ningún nivel guardado, los agentes que responden en JSON piden desactivar el razonamiento, y los demás agentes dejan el valor predeterminado del modelo. Gemini 4 Argon y Carbon no pueden desactivar el razonamiento, así que en Google AI Studio y Vertex sus agentes envían **Medium** en su lugar, y los de Gemini 4 Hydrogen, Gemini 4 Neon y Gemini Helium envían **High**.
- **Espacio adicional para razonar:** cuando el modelo tiene guardado un Reasoning effort, o es Gemini 4 Argon, Carbon, Hydrogen o Neon, o Gemini Helium, Marinara agrega espacio para razonar además del **Max output tokens** del agente, dentro del límite de salida guardado en el modelo, su propio límite y el contexto libre. Un endpoint personalizado lo recibe incluso cuando no envía el nivel.

Los paquetes de agentes instalados siguen los mismos valores guardados. Un valor que el modelo guarda y envía sustituye lo que pide el paquete, y cualquier ajuste sin configurar conserva el valor propio del paquete. Si **Reasoning effort** o **Max output tokens** están desactivados en el modelo, no se envían, aunque el paquete los pida. Temperature y Verbosity empiezan desactivados, así que se conserva el valor propio del paquete.

Planificar una escena y el resumen que escribe **End scene** (Terminar escena) siguen los valores guardados del modelo de la misma manera. La planificación mantiene su propio límite de 16.384 tokens de salida, salvo que el modelo guarde uno mayor, así que un valor pequeño guardado en **Max output tokens** no deja el plan a medias.

## Límites del historial del chat

Estos ajustes de **Advanced parameters** deciden cuánto historial del chat lleva cada prompt. No se envían al modelo como parámetros.

### Límite de mensajes de contexto

**Limit context messages** (Limitar mensajes de contexto; también aparece como **Context message limit**) envía solo los últimos N mensajes en lugar de todo el chat. Está desactivado de forma predeterminada. Cuando lo activas, el conteo empieza en 50, y puedes fijar de 1 a 9999. Al activarlo, también se activa **Descartar mensajes antiguos por bloques** con un valor de 10, salvo que ya hayas definido un tamaño de bloque, porque un límite que descarta un mensaje por respuesta impide que la caché de prompts reutilice el historial. Un número menor baja el costo y acelera las cosas, y la IA recuerda menos.

En un chat de Roleplay con **Advanced memory recall** (Recuperación avanzada de memoria) activado, este límite no se usa. Advanced memory recall fija cuánto historial se envía con **Maximum allowed context before compression (tokens)** (Contexto máximo permitido antes de la compresión: tokens). Para enviar menos, baja ese ajuste en **Chat settings → Memory recall**. Consulta [Advanced memory recall](../agents/advanced-memory.md).

<a id="drop-old-messages-in-steps"></a>

### Descartar mensajes antiguos por bloques

**Descartar mensajes antiguos por bloques** está desactivado de forma predeterminada. Al activarlo, Marinara elimina los mensajes antiguos del prompt en grupos de este tamaño en lugar de uno por respuesta. El conteo empieza en 10, y puedes fijar de 2 a 100.

Sin este ajuste, un chat largo descarta su mensaje más antiguo en cada respuesta una vez que alcanza un límite. El inicio del historial cambia entonces en cada turno, así que la caché de prompts no puede reutilizarlo. Con un bloque de 10, el historial mantiene el mismo inicio durante unos diez mensajes nuevos y luego descarta diez a la vez. La mayoría de las respuestas reutilizan el historial en caché, y aproximadamente una de cada diez escribe una caché nueva. Para el resto del prompt, consulta [Ordenar las secciones para la caché de prompts](presets.md#order-sections-for-prompt-caching).

Se aplica en todos los casos en que se recortan mensajes antiguos:

- **Limitar los mensajes de contexto**.
- El tamaño de contexto de la conexión, cuando el prompt es demasiado largo para caber.
- **Máximo de mensajes** en el Historial del chat del preset.
- Los mensajes resumidos, cuando **Ocultar los mensajes resumidos** está activado. Aquí el bloque es el propio resumen: los mensajes resumidos se eliminan del Historial del chat solo en el turno en que se guarda un resumen nuevo, que es un turno en el que Past Events cambia de todos modos. Entre resúmenes, el historial mantiene el mismo punto de inicio.

La contrapartida: justo después de descartar un bloque, la IA ve hasta esa cantidad de mensajes antiguos menos de los que cabrían. Un bloque mayor que la mitad de **Limitar los mensajes de contexto** se reduce a la mitad del límite, para que nunca queden solo unos pocos mensajes. Advanced memory recall ajusta el tamaño del historial por escenas, así que este ajuste se oculta mientras está activado.

Cuando los resúmenes automáticos ocultan los mensajes resumidos, mantén **Limitar los mensajes de contexto** igual o por encima de esta suma: la **Cola de mensajes recientes**, el valor **Cada** del resumen, dos mensajes por cada respuesta de **Lectura posterior**, uno por el mensaje al que se responde y el tamaño del bloque. Con una cola de 10, Cada en 5, Lectura posterior en 1 y un bloque de 10, la suma es 28. Un límite menor descarta mensajes entre resúmenes, y cada descarte obliga a reescribir la caché. Parámetros avanzados muestra esa cifra cuando el límite es menor.

Con **Memory recall** activado, los mensajes se guardan para recuperarlos una vez que quedan fuera del límite. Con los bloques activados, esto empieza un bloque antes, de modo que un mensaje descartado antes de tiempo por un bloque todavía se pueda recuperar.

### Exclude past reasoning

**Exclude past reasoning** (Excluir el razonamiento anterior) está activado de forma predeterminada. Mantiene el razonamiento guardado de turnos anteriores fuera de los prompts nuevos. Déjalo activado salvo que tengas una razón clara para volver a enviar el razonamiento antiguo.

Al desactivarlo aparece **Past reasoning blocks** (Bloques de razonamiento anteriores). El valor predeterminado es 1, que conserva el bloque de razonamiento disponible más reciente. Un valor de 0 incluye todos los bloques disponibles. Esto no borra los pensamientos guardados, y solo se puede reenviar el razonamiento que admite el modelo actual.

## Image captioning

**Image captioning** (Descripción de imágenes) hace que Marinara describa con palabras cada imagen adjunta, usando otro modelo, en lugar de enviar la imagen. Úsalo con modelos que no pueden ver imágenes. Está desactivado de forma predeterminada.

1. En **Advanced parameters**, activa **Image captioning**.
2. Elige un modelo en el menú desplegable **Captioning model** (Modelo de descripción).
3. Si quieres, edita el **Captioning prompt** (Prompt de descripción), las instrucciones que se envían con cada imagen. El botón de restablecer, o vaciar el cuadro, vuelve al prompt de Image reading de todo el motor. El prompt se guarda solo para este chat, y **Save as connection default** (Guardar como predeterminado de la conexión) no lo copia.

El cuadro también aparece cuando el interruptor está desactivado pero hay un modelo de **Image reading** (Lectura de imágenes) configurado en la pestaña **Jobs** (Tareas) del panel **Connections** (Conexiones): ese modelo describe las imágenes de este chat cuando el propio modelo del chat no puede verlas.

<a id="what-the-reading-model-is-asked"></a>

### Qué se le pide al modelo de lectura

En el panel **Connections**, abre la pestaña **Jobs** (Tareas) y luego haz clic en el icono de controles deslizantes junto a **Image reading** (o elige **Image reading settings** (Ajustes de lectura de imágenes) debajo de la lista de modelos en **Model for Image reading** (Modelo para Lectura de imágenes)). Estos ajustes se aplican a todos los chats:

- **Instructions** (Instrucciones): el prompt del sistema que se envía con cada imagen. El **Captioning prompt** propio de un chat lo reemplaza.
- **Request** (Solicitud): el mensaje que se envía con cada imagen. `{{filename}}` se convierte en el nombre de archivo de la imagen.
- **Answer length (tokens)** (Longitud de respuesta: tokens): 700 de forma predeterminada. Un modelo de razonamiento dedica parte de esa longitud a pensar, así que dale más espacio (o desactiva su razonamiento) si las descripciones llegan vacías o cortadas. El límite de **Max output tokens** (Máximo de tokens de salida) del modelo sigue aplicándose.
- **Temperature**: 0,2 de forma predeterminada.

**Instructions** y **Request** tienen un botón de restablecer que recupera el texto integrado. Vacía **Answer length** (Longitud de respuesta) o **Temperature** para volver a usar su valor integrado. Si un modelo local describe bien una imagen cuando se lo pides directamente pero no a través de Marinara, copia el prompt del sistema y la pregunta que usas directamente en **Instructions** y **Request**. El razonamiento incluido en la respuesta de un modelo (`<think>…</think>`) se elimina de la descripción.

Si no funcionó: cuando la descripción falla, porque el modelo que genera las descripciones está roto, se eliminó o no devuelve nada, la respuesta se detiene con el error **Image captioning failed**. Marinara no envía la imagen en su lugar. Repara o cambia el modelo de descripción, o desactiva **Image captioning**.

## Guías relacionadas

- [Editor de presets y Prompt Manager](presets.md)
- [Peek prompt: mira lo que recibió la IA](../chats/peek-prompt.md)
- [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md)
