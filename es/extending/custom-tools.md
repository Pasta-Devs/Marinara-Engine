# Herramientas personalizadas y llamada a funciones

Una herramienta personalizada (también llamada función) permite que la IA ejecute una pequeña acción durante un chat. La acción puede devolver un texto fijo, llamar a una dirección web o ejecutar un script corto en el servidor. Úsala cuando quieras que la IA consulte o calcule algo en lugar de adivinarlo.

La llamada a funciones significa que la IA le pide a la app que ejecute una acción y luego usa el resultado en su respuesta. Marinara ya trae herramientas integradas, como las tiradas de dados, la búsqueda en el lorebook (libro de trasfondo) y las actualizaciones del estado del juego. Tus herramientas personalizadas funcionan junto a ellas. Una herramienta personalizada no se adjunta a una tarjeta de personaje. La activas para un chat, o la adjuntas a un agente (un ayudante que se ejecuta junto a tu chat).

> **Nota:** Las herramientas necesitan una conexión compatible con ellas. Las conexiones de suscripción de Claude y Grok ignoran las definiciones de herramientas, por lo que **Chat settings** (Ajustes del chat) muestra un aviso y desactiva los controles de herramientas para ellas. Los comandos de texto y las etiquetas de dados siguen funcionando.

## Crear una herramienta

Antes de empezar, abre el panel **Presets** desde la barra superior. Las herramientas están en su pestaña **Tools** (Herramientas). Si abres Marinara desde otro dispositivo, guarda primero el secreto de administrador en **Settings → Advanced → Server & updates → Admin access** (Configuración → Avanzado → Servidor y actualizaciones → Acceso de administrador). Debe coincidir con el `ADMIN_SECRET` del servidor; consulta la [Referencia de configuración del servidor](../CONFIGURATION.md).

Para una primera prueba, elige **Static result**: no necesita nada más.

<a id="creating-a-tool"></a>

1. Abre **Presets → Tools** desde la barra superior.
2. Haz clic en **Add** (Agregar). Se abre un editor de herramientas en blanco.
3. Escribe un nombre en snake_case en minúsculas, como `check_weather`. Es el nombre exacto que usa la IA para llamarla. Empieza con una letra minúscula y luego usa letras minúsculas, números y guiones bajos.
4. Rellena **Description** (Descripción). Escríbela como una instrucción para la IA, porque la IA la lee para decidir cuándo llamar a la herramienta. Ejemplo: `Get the current weather for a city the user names.`
5. Añade los parámetros que necesite la herramienta (consulta [Añadir parámetros](#add-parameters)).
6. Elige un **Execution type** (Tipo de ejecución): **Static result**, **Webhook** o **Script**.
7. Rellena el campo de ese tipo (consulta [Elegir un tipo de ejecución](#choose-an-execution-type)).
8. Haz clic en **Save** (Guardar). Aparece un destello verde **Saved** cerca del botón.

Reglas para nombres y descripciones:

- El nombre tiene de 1 a 100 caracteres. La descripción tiene de 1 a 500 caracteres.
- Dos herramientas no pueden compartir un nombre, y una herramienta no puede usar un nombre integrado como `roll_dice`, `update_game_state`, `set_expression`, `trigger_event`, `search_lorebook`, `web_search`, `web_fetch` o `update_about_me`. Un choque muestra un mensaje como `"your_name" is a reserved built-in tool name.`
- Si sales del editor con cambios sin guardar, un aviso ofrece **Keep editing** (Seguir editando), **Discard** (Descartar) o **Save & close** (Guardar y cerrar).

### Administrar tus herramientas

En la parte superior de la pestaña **Tools** están estos botones:

- **Add**, que crea una herramienta
- **Import / Export** (Importar / Exportar), que abre la ventana **Import / Export tools** (Importar / Exportar herramientas)

Debajo, **Search tools** (Buscar herramientas) busca por nombre y descripción de la herramienta. **More actions** (Más acciones, **…**), al lado, contiene **Select tools** (Seleccionar herramientas) y **Export tools to ZIP** (Exportar herramientas a ZIP, atenuado cuando no tienes herramientas).

Cada herramienta de la lista muestra:

- su nombre, tipo, número de parámetros y descripción
- un interruptor de activar/desactivar
- **Edit tool** (Editar herramienta) y **Delete tool** (Eliminar herramienta)

Arrastra una herramienta por su manija para reordenar la lista. El orden es solo para mostrar. Durante una búsqueda no puedes arrastrar las herramientas. Sin herramientas, la lista dice **No tools yet** (Aún no hay herramientas).

### Organizar herramientas en carpetas

1. Haz clic en **New folder** (Nueva carpeta) y ponle un nombre.
2. Haz clic en el icono de carpeta en la fila de una herramienta para abrir **Move to folder** (Mover a carpeta).
3. Elige la carpeta. Para sacar una herramienta de su carpeta, elige **No folder (top level)** (Sin carpeta, nivel superior).

Haz clic en el nombre de una carpeta para desplegarla o contraerla. Desactiva su interruptor para pausar sus herramientas. La IA deja de recibirlas en todos los chats y no puedes elegirlas en las listas de herramientas de chats ni de agentes. El encabezado muestra **Paused** (En pausa). Cada herramienta conserva el estado de su interruptor. Una herramienta activada en una carpeta en pausa muestra un interruptor gris y la etiqueta **Paused by folder** (En pausa por la carpeta). Cuando reanudas la carpeta, las herramientas activadas vuelven a ofrecerse y las desactivadas siguen desactivadas. Una carpeta dentro de una carpeta en pausa también queda en pausa. Al borrar la carpeta, sus herramientas pasan a la carpeta que la contenía, o al nivel superior, y siguen el estado de sus propios interruptores. Las carpetas pueden contener carpetas: consulta [Carpetas dentro de carpetas](../characters/library-organization.md#folders-inside-folders).

Cuando hay carpetas, la lista se agrupa por carpeta. Haz clic en **Manual order** (Orden manual) para ver la lista completa y arrastrar herramientas por sus asas.

### Cambiar varias herramientas a la vez

1. Abre **More actions** (**…**) y elige **Select tools**.
2. Marca las herramientas que quieras cambiar o marca **Select all** (Seleccionar todo).
3. Haz clic en **Enable** (Activar), **Disable** (Desactivar) o **Move** (Mover). También puedes exportar o eliminar la selección.

**Enable** cambia los interruptores de cada herramienta. Reanuda una carpeta en pausa para que sus herramientas vuelvan a ofrecerse.

<a id="add-parameters"></a>

## Añadir parámetros

Los parámetros son las entradas que la IA envía cuando llama a tu herramienta. Cada uno tiene un nombre, un tipo, una marca de obligatorio y una descripción.

1. En el grupo **Parameters** (Parámetros), haz clic en **Add parameter**.
2. Escribe un nombre, como `city`.
3. Elige un tipo: `string`, `number`, `boolean`, `array` u `object`.
4. Activa **Required** (Obligatorio) si la IA siempre debe enviar este valor.
5. Escribe una descripción que le diga a la IA qué significa el valor, como `The city name to look up, such as Tokyo.`
6. Opcional: en un parámetro `string` o `number`, indica en **Allowed values** (Valores permitidos) los valores que puede enviar la IA. Escríbelos separados por comas, como `celsius, fahrenheit`, y pulsa Enter. Deja el campo vacío para aceptar cualquier valor.

La IA ve la lista cuando llama a la herramienta. Si envía otro valor, Marinara rechaza la llamada y le indica a la IA los valores permitidos, para que pueda volver a intentarlo. Las mayúsculas cuentan: `Celsius` no es lo mismo que `celsius`. Para quitar un valor, haz clic en la **×** que tiene al lado. Al cambiar el tipo, la lista se borra.

> **Nota:** Los modelos Gemini no pueden leer una lista de números. Escribe los números también en la descripción, para que la IA los conozca antes de su primera llamada.

Añade más filas con **Add parameter**, o quita una fila con su botón de menos. Una fila con el nombre vacío se descarta al guardar.

Si parece que la IA nunca llama a una herramienta importada, puede que sus parámetros no sean válidos, y entonces la app omite la herramienta sin avisarte. Borra los parámetros y vuelve a añadirlos a mano.

<a id="choose-an-execution-type"></a>

## Elegir un tipo de ejecución

### Static result

Una herramienta **Static result** devuelve el mismo texto cada vez. No necesita ningún servicio externo. Su tarjeta dice **Returns a fixed string when called.**

El único campo es **Static result**, un cuadro de varias líneas. Si lo dejas vacío, la herramienta devuelve `OK`.

Ejemplo: una herramienta llamada `store_hours` sin parámetros y con este **Static result**:

```text
We are open Monday to Friday, 9am to 5pm. We are closed on weekends.
```

Cuando la IA llama a `store_hours`, recibe ese texto junto con el nombre de la herramienta y cualquier argumento que haya enviado, y puede decirle al usuario tu horario.

### Webhook

Una herramienta **Webhook** envía la llamada a una dirección web y devuelve a la IA la respuesta de ese servicio. Un webhook es una dirección que acepta datos y devuelve datos. Su tarjeta dice **Sends a POST request to an external URL.**

El único campo es **Webhook URL**. La app envía una solicitud POST, que es una forma de enviar datos a un servicio web. El cuerpo es JSON, un formato de texto plano para datos estructurados, con esta forma:

```json
{ "tool": "your_tool_name", "arguments": { ... } }
```

Si activas **Include hidden chat context**, el cuerpo también incluye un valor `context`. El servicio responde con JSON o texto plano, y esa respuesta vuelve a la IA.

La dirección de un webhook suele contener un token secreto, así que después de guardar, **Webhook URL** muestra puntos en lugar de la dirección. Deja los puntos para conservar la dirección guardada, o reemplázalos por una nueva.

Ejemplo: una herramienta llamada `check_weather` con un parámetro obligatorio de tipo string llamado `city`, y esta **Webhook URL**:

```text
https://api.example.com/weather
```

Cuando la IA la llama con `city` ajustado a Tokyo, tu servicio consulta el clima y responde, y la IA usa la respuesta en su mensaje.

Límites:

- La respuesta tiene un límite de 512 KB.
- Cada llamada tiene un tiempo límite. El valor predeterminado es 60 segundos (`CUSTOM_TOOL_TIMEOUT_MS`).
- De forma predeterminada, solo se permiten direcciones `https://`. Las direcciones privadas y locales, como `localhost` o una dirección de red doméstica, están bloqueadas hasta que un administrador del servidor las permita. Consulta la [Referencia de configuración del servidor](../CONFIGURATION.md).
- Si la llamada falla o se agota el tiempo de espera, la IA recibe un resultado de error y el chat sigue adelante.

Si no funcionó: comprueba que la dirección empieza con `https://` y es accesible. Una dirección local sigue bloqueada a menos que el administrador la permita. Un servicio lento puede alcanzar el límite de 60 segundos.

### Script

Una herramienta **Script** ejecuta un fragmento corto de JavaScript en el servidor y devuelve el resultado. JavaScript es un lenguaje de programación común. Su tarjeta dice **Runs a JavaScript expression server-side.**

Las herramientas de tipo script están desactivadas de forma predeterminada. Si tu servidor no las ha activado, la tarjeta **Script** aparece atenuada y debajo una nota dice **Script tools are disabled on this server.** (Las herramientas Script están desactivadas en este servidor.) Para activarlas, el administrador del servidor añade esta línea al archivo `.env` del servidor. Se aplica al momento, sin reiniciar:

```text
CUSTOM_TOOL_SCRIPT_ENABLED=true
```

Si la app del teléfono ejecuta Marinara en el propio teléfono, activa en su lugar **Run custom script tools** (Ejecutar herramientas de script personalizadas) en **Settings → Advanced → Custom script tools** (Configuración → Avanzado → Herramientas de script personalizadas). Se aplica al instante.

El único campo es **Script body**. El script lee `args` (los valores que envió la IA) y debe hacer `return` de un resultado. Están disponibles `JSON`, `Math` y `Date`.

Ejemplo: una herramienta llamada `add_numbers` con dos parámetros obligatorios de tipo number llamados `x` e `y`, y este **Script body**:

```js
const result = args.x + args.y;
return { sum: result };
```

Cuando la IA la llama con `x` ajustado a 2 e `y` ajustado a 3, la herramienta devuelve una suma de 5. Si el script lanza un error, la IA recibe un resultado de error.

Para seguir lo que hace un script, escribe en su consola con `console.log`, `console.info`, `console.debug`, `console.warn` o `console.error`:

```js
console.log("Adding", args);
```

La IA nunca ve esta salida. La encuentras en dos lugares:

- En el registro del servidor, con el nombre de la herramienta. `console.warn` y `console.error` generan una advertencia, que el registro muestra de forma predeterminada. Los otros tres solo aparecen en el nivel `debug`. Consulta [Niveles de registro](../CONFIGURATION.md#logging-levels).
- Junto al error, en **Recent failures** (Fallos recientes) de la herramienta, si la llamada falló. Consulta [Ver qué tal funciona una herramienta en tus chats](#see-how-a-tool-does-in-your-chats).

Marinara conserva los primeros 20 mensajes de consola de cada llamada y hasta 512 caracteres de cada mensaje, también cuando el script lanza un error o alcanza su tiempo límite. `args` y `context` pueden contener texto de tu chat, así que revisa el registro antes de compartirlo.

Un script ejecuta código real en tu servidor, dentro de un sandbox (un área aislada que limita lo que el código puede hacer):

- Sin acceso a la red ni a archivos.
- Sin acceso a las variables de entorno ni a los secretos del servidor.
- Un tiempo límite. El valor predeterminado es 60 segundos.

El sandbox no es un aislamiento completo del sistema operativo. Alguien que pueda crear herramientas todavía podría escribir un script que desperdicie CPU o memoria. Activa las herramientas de tipo script solo en servidores en los que confíes, y ten cuidado con los scripts escritos por otras personas.

Si no funcionó: cuando la tarjeta **Script** esté atenuada, pide al administrador que ponga `CUSTOM_TOOL_SCRIPT_ENABLED=true`. Si Marinara se ejecuta en tu teléfono, activa **Run custom script tools** en su lugar.

### Incluir contexto oculto del chat

Las herramientas **Webhook** y **Script** pueden recibir datos adicionales del chat que la IA no ve como entradas de la herramienta. Activa **Include hidden chat context** en el editor de herramientas (desactivado de forma predeterminada). Tu herramienta recibe entonces un valor `context` que puede incluir:

- el modo del chat
- el nombre de la persona activa y los nombres de los personajes
- las variables guardadas del chat
- en Game mode, el estado del juego

Esto permite que una herramienta personalice su resultado sin que la IA tenga que pasar todos esos datos.

## Activar herramientas en un chat

Crear una herramienta no hace que la IA la use. También tienes que activar el uso de herramientas en el chat.

1. Abre un chat y luego abre **Chat settings**.
2. Abre la sección **Function calling** (icono de llave inglesa).
3. Activa **Enable tool use**. Su descripción dice **Allow AI to call functions (dice rolls, game state, etc.)**. Está desactivado de forma predeterminada en un chat nuevo.
4. Comprueba que funciona: pregúntale a la IA algo que responda tu herramienta, como "What are your store hours?" para el ejemplo `store_hours`. La respuesta debería usar el texto de la herramienta.

Con **Enable tool use** activado y nada añadido debajo, el chat puede usar todas las herramientas habilitadas globalmente que admita: las herramientas integradas más cada herramienta personalizada cuyo interruptor esté activado en la pestaña **Tools** y cuya carpeta no está en pausa. Los chats de Game también necesitan **Let the GM search lore** (Permitir que el GM busque trasfondo) para `search_lorebook`.

> **Nota:** Algunas herramientas integradas siguen desactivadas hasta que las marcas, incluso con **Enable tool use** activado. Una de ellas es `web_fetch`, porque permite que la IA decida qué dirección web leer. Las herramientas de Spotify funcionan igual.

Para limitar un chat a un conjunto elegido:

1. Haz clic en **Add functions**. Se abre un selector con un cuadro de búsqueda que solo coincide con los nombres de las herramientas.
2. Marca las herramientas que quieras. La lista mezcla herramientas integradas y personalizadas. Cada marca se aplica al instante.

Una vez que añades herramientas, solo esas herramientas funcionan en ese chat. **New custom function** junto a **Add functions** abre el editor de herramientas.

Los chats de Game pueden usar una conexión independiente para planificar herramientas. Consulta [Planificación opcional de herramientas y búsquedas de trasfondo](../game/getting-started.md#optional-tool-planning-and-lore-searches) para conocer su coste y funcionamiento.

Si no funcionó: confirma que **Enable tool use** está activado, que la herramienta está en la lista del chat si añadiste herramientas específicas y que el interruptor de la herramienta en la pestaña **Tools** está activado y que su carpeta no está en pausa. Una **Description** más clara y descripciones de parámetros más claras ayudan a la IA a decidir cuándo llamarla.

## Adjuntar herramientas a un agente

También puedes darle una herramienta a un agente en lugar de a un chat.

1. Abre el panel **Agents** (Agentes) y abre un agente.
2. Abre su grupo **Tools / Function calling**.
3. Activa las herramientas que puede usar ese agente.

Sigues teniendo que activar **Enable tool use** en la sección **Function calling** del chat. El pie del editor del agente te lo recuerda. Para los agentes en general, consulta [Crear agentes personalizados](../agents/custom-agents.md).

<a id="see-how-a-tool-does-in-your-chats"></a>

## Ver qué tal funciona una herramienta en tus chats

Marinara puede contar cuántas veces llama la IA a cada herramienta personalizada y cuántas veces falla una llamada. Así puedes averiguar si la IA envía valores incorrectos o si lo que falla es la propia herramienta.

1. Ve a **Settings → Advanced → Features** (Configuración → Avanzado → Funciones) y activa **Lorebook and tool stats** (Estadísticas de lorebooks y herramientas). Está desactivado de forma predeterminada, y solo se cuentan las llamadas hechas mientras está activado.
2. Usa la herramienta en un chat o a través de un agente.
3. Abre **Presets → Tools** y haz clic en la herramienta. El grupo **Usage** (Uso), en la parte inferior del editor, muestra **Calls** (Llamadas), **Failed calls** (Llamadas fallidas) y **Last call** (Última llamada).

**Recent failures** muestra los últimos cinco errores, del más reciente al más antiguo. Cada uno indica su hora y los argumentos, que son los valores que envió la IA. Los argumentos largos se recortan. Si un script escribió en su consola antes de fallar, haz clic en **Console output** (Salida de la consola) para leer lo que escribió. En la lista de herramientas, aparece una marca roja junto a cada herramienta que tiene llamadas fallidas.

Un error que empieza con `Invalid arguments` significa que la IA envió valores incorrectos, así que la herramienta no se ejecutó. Describe los parámetros con más claridad, o desactiva **Required** en un valor del que la herramienta pueda prescindir. Luego haz clic en **Clear stats** (Borrar estadísticas) para volver a empezar los recuentos.

Al eliminar una herramienta se eliminan sus estadísticas. Una herramienta exportada no las incluye.

El registro del servidor también recibe una advertencia por cada llamada fallida, incluso con el interruptor desactivado. La advertencia indica la herramienta, su tipo y el error, pero nunca la dirección de un webhook. Los argumentos solo aparecen en el registro en el nivel `debug`. Consulta [Niveles de registro](../CONFIGURATION.md#logging-levels).

## Exportar e importar herramientas

- Para exportar una herramienta, ábrela y haz clic en **Export tool** (Exportar herramienta). Esto guarda un archivo `.json`.
- Para exportar algunas herramientas, haz clic en **Import / Export**, luego en **Export** (Exportar), y marca las herramientas. Para exportar todas, abre **More actions** (**…**) y elige **Export tools to ZIP**.
- Para importar, haz clic en **Import / Export**, luego en **Import** (Importar), y elige un archivo `.json` o `.zip`. Un mensaje informa cuántas herramientas se importaron.

Una exportación deja fuera cada **Webhook URL** guardada. Después de importar una herramienta webhook, vuelve a escribir su dirección.

Las herramientas webhook y script importadas siempre se guardan desactivadas, con **Include hidden chat context** desactivado, aunque el archivo pida cualquiera de las dos cosas. Después, Marinara muestra el tipo, la dirección del webhook y los permisos que pedía el archivo. Abre cada herramienta importada, revísala y actívala solo si confías en ella. Las herramientas estáticas conservan el estado de activación importado.

Una importación omite cualquier herramienta cuyo nombre choque con una herramienta existente o integrada. Los paquetes de agentes no incluyen herramientas personalizadas: expórtalas y revísalas por separado, y luego adjúntalas después de importar el agente.

## Guías relacionadas

- [Crear agentes personalizados](../agents/custom-agents.md)
- [Integración con Home Assistant](../integrations/home-assistant.md)
- [Referencia de configuración del servidor](../CONFIGURATION.md)
