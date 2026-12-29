# Conectarte a un proveedor de IA

Para chatear, Marinara Engine necesita un modelo de IA. Puedes añadir una cuenta de un servicio de IA, pegar su API key (clave de API) y elegir un modelo. Una API key es un código secreto del servicio que permite que Marinara use tu cuenta allí. Trátala como una contraseña. También puedes usar el [modelo integrado](local-model.md), un modelo pequeño que se ejecuta en tu computadora sin clave.

## Añadir una cuenta

Antes de empezar, consigue una API key de un servicio que quieras usar. La ventana **Add account** (Añadir cuenta) tiene un enlace **Where do I find my key?** (¿Dónde encuentro mi clave?) para cada servicio. Estas son las páginas que abre para los servicios más comunes.

- OpenRouter (tiene modelos gratuitos): `openrouter.ai/keys`
- NanoGPT: `nano-gpt.com/api`
- OpenAI: `platform.openai.com/api-keys`
- Anthropic: `console.anthropic.com/settings/keys`
- Google Gemini: `aistudio.google.com/apikey`

La mayoría de los servicios te piden que te registres, y algunos que añadas crédito, antes de que una clave funcione. Para otros servicios, consulta [Proveedores de IA compatibles](providers-reference.md). Para usar un modelo en tu propia computadora sin clave, consulta [Configuración del modelo integrado](local-model.md).

1. Haz clic en **Connections** (Conexiones) en la barra superior. El panel se abre a la derecha. Si todavía no tienes cuentas, pregunta **Where do your models come from?** (¿De dónde vienen tus modelos?) y muestra algunos servicios. Haz clic en un servicio (no en **Built-in model**, el modelo integrado). La ventana **Add account** se abre en el paso de la clave. Ve al paso 4.
2. Haz clic en **Add** (Añadir). **Add account** se abre con una sola lista de servicios.
3. Haz clic en el servicio que quieras. Búscalo en **Search providers** (Buscar proveedores) o filtra con **Text** (Texto), **Image** (Imagen), **Video**, **Voice** (Voz), **Decision** (Decisión) o **Music** (Música). Cada recuadro muestra los tipos que ofrece el servicio.
4. Haz clic en **API key** y pega tu clave. Haz clic en el botón del ojo para comprobar que la pegaste completa.
5. Haz clic en **Connect** (Conectar). Marinara prueba la clave. Cuando funciona, ves **Connected** con el número de modelos que encontró.
6. En **Found in … — use it for:**, cada fila es una tarea, como **Main** o **Images**. Marca las tareas que debe hacer el modelo encontrado. Si el servicio no tiene lista de modelos, escribe el ID del modelo en la fila. Haz clic en **Done** (Listo). Si quieres guardar la cuenta sin asignarle una tarea, haz clic en **Skip** (Omitir).
7. La ventana se cierra. Un mensaje nombra las tareas que hace ahora la cuenta o, después de **Skip**, cuántos modelos tiene. Para añadir más modelos, haz clic en **⋯** en la cuenta y elige **Add model** (Añadir modelo).

El paso 6 es distinto cuando abres Add desde uno de estos lugares:

- **Un chat nuevo:** la ventana muestra los modelos del servicio. Los modelos **Recommended** (Recomendados) están arriba. Haz clic en un modelo para añadirlo, o escribe un nombre en **Search or enter model ID…** (Buscar o escribir un ID de modelo…). Si no sabes cuál elegir, toma uno **Recommended**. Puedes cambiarlo más tarde. Deja marcada la opción **Make … my Main model** (Convertir … en mi modelo principal): Main (Principal) es la tarea de escribir las respuestas de tus chats. Si ya tienes un modelo Main, en su lugar aparece un botón **Set … as Main** (Establecer … como principal). Luego haz clic en **Start chatting** (Empezar a chatear).
- **El selector de una tarea:** la ventana muestra la misma lista. Añade un modelo y haz clic en **Done**. La tarea lo usa desde ese momento. Para **Decision** y **Voice**, haz clic primero en **Test decision** (Probar decisión) o **Test voice** (Probar voz). **Done** solo aparece cuando se supera la prueba.

El panel muestra tu cuenta. **Connected** en el paso 5 ya significa que la clave funciona. Si el modelo nuevo es tu modelo Main, empieza un chat y envía un mensaje: una respuesta significa que todo funciona. Si ya tenías un modelo Main y no marcaste **Main** en el paso 6, los chats nuevos lo siguen usando. Para usar la cuenta nueva, añádele un modelo (**⋯** → **Add model**) y luego elige ese modelo para un chat o una tarea (consulta [Elegir el modelo para cada tarea](#choosing-the-model-for-each-job)).

Si no funcionó:

- **The key was not accepted. Check that you copied all of it.** (No se aceptó la clave. Comprueba que la copiaste completa.) Vuelve a pegar la clave y haz clic en **Try again** (Intentar de nuevo). La clave debe venir del servicio que elegiste.
- **The service is busy, or your credit is used up.** (El servicio está ocupado o se acabó tu crédito.) Añade crédito en el sitio web del servicio, o espera e inténtalo de nuevo.
- **Marinara could not reach** el servicio (Marinara no pudo llegar al servicio). Comprueba tu conexión a internet y luego haz clic en **Try again**.

### Campos opcionales de la cuenta

El paso de la clave también tiene estos campos, la mayoría en **More options** (Más opciones). Déjalos vacíos a menos que los necesites.

- **Name (optional)** (Nombre: opcional): el nombre que se muestra en el panel. Si lo dejas vacío, Marinara usa el nombre del servicio. Una segunda cuenta del mismo servicio recibe los últimos 4 caracteres de su clave, por ejemplo `OpenAI · …a1b2`.
- **Address** (Dirección): adónde envía Marinara las solicitudes. Marinara usa la dirección propia del servicio cuando el campo está vacío. Rellénalo solo para un proxy, una pasarela o un servidor que tú ejecutes. Los servicios que inician sesión en tu computadora no lo muestran. Para un servicio que usa el formato de chat de OpenAI, también funciona una dirección completa que termine en `/chat/completions`. Marinara usa la parte anterior para todas las solicitudes.
- **Requests per minute** (Solicitudes por minuto): limita cuántas solicitudes envía Marinara a esta cuenta por minuto. Déjalo vacío para no poner ningún límite. Los valores permitidos van de 1 a 600.
- **Parallel jobs** (Tareas en paralelo): cuántas solicitudes se ejecutan a la vez. Si lo dejas vacío, no hay límite. La excepción es una cuenta Custom en tu propia computadora o red doméstica (o una marcada como autoalojada), que ejecuta dos solicitudes a la vez. Los valores permitidos van de 1 a 16. En **Edit account** (Editar cuenta), el mismo ajuste se llama **Parallel requests** (Solicitudes en paralelo). Cuando las solicitudes esperan un espacio libre, la respuesta tiene prioridad sobre el trabajo en segundo plano. Consulta [Las solicitudes siguen el orden de las tareas](local-self-hosted.md#requests-go-in-task-order).

Algunos servicios usan un inicio de sesión en tu computadora en lugar de una clave. Muestran una etiqueta **Sign in** (Iniciar sesión) y no tienen campo de clave. Consulta [Conexiones de suscripción de Claude, ChatGPT y Grok](subscription-clis.md). Para un servidor en tu propia computadora, consulta [Conectar un modelo local o autoalojado](local-self-hosted.md). Después de una prueba fallida aparece **Continue anyway** (Continuar de todos modos). Guarda la cuenta sin que la prueba haya pasado.

<a id="adding-a-music--sound-effects-account"></a>

### Añadir una cuenta de música y efectos de sonido

Una cuenta **Music & Sound Effects** (Música y efectos de sonido) compone música y efectos de sonido para Game Mode, las **Sound Cues** (Señales de sonido) de Roleplay y agentes como Gacha Forge. Es independiente de las cuentas de voz que leen los mensajes en voz alta.

1. En **Add account**, haz clic en **Music**. La lista muestra **ElevenLabs**, **SunoAPI** y **Own music server** (Servidor de música propio).
2. Haz clic en tu servicio.
3. Pega su API key. Para **Own music server**, escribe primero la dirección en **Server address** (Dirección del servidor). Su clave es opcional.
4. Haz clic en **Connect**. Marinara guarda la cuenta sin probar la clave. Los efectos de sonido quedan activados. La música queda activada para **ElevenLabs** y **Own music server**. La música de SunoAPI sigue desactivada hasta que añadas su URL de callback en el paso siguiente. Con **ElevenLabs**, la ventana se cierra y la cuenta queda lista.
5. Con **SunoAPI** u **Own music server**, se abre el editor del modelo de la cuenta. Para SunoAPI, rellena **SunoAPI music callback URL** (URL de callback de música de SunoAPI) y activa **Music generation** (Generación de música). Para tu propio servidor, elige el formato en **Generation API format** (Formato de la API de generación) e introduce las rutas de los endpoints. Luego guarda.

Tu primera cuenta de Music & Sound Effects pasa a ser la predeterminada, la que usa **Use the default Music & Sound Effects account** (Usar la cuenta predeterminada de música y efectos de sonido) en la configuración de Game. Para comprobar la clave, abre el modelo de la cuenta con **Edit model** (Editar modelo) y haz clic en **Generate test music** (Generar música de prueba). Cada pista de prueba puede costar dinero en tu servicio. Para los detalles de cada servicio, consulta [Música y efectos de sonido](providers-reference.md#music--sound-effects).

### Empezar un chat sin cuenta

Si empiezas un chat antes de tener un modelo, Marinara abre primero la ventana **Add account**. Después de **Connect**, haz clic en un modelo y luego en **Start chatting**.

## El panel Connections

Gestionas las cuentas en el panel **Connections**. Tiene tres pestañas en la parte superior:

| Pestaña | Qué muestra |
| --- | --- |
| **Accounts** (Cuentas) | Tus cuentas, cada una con sus modelos guardados debajo. Consulta [Organizar las conexiones](organizing-connections.md). |
| **Jobs** (Tareas) | Qué modelo realiza cada tarea. Consulta [Elegir el modelo para cada tarea](#choosing-the-model-for-each-job). La pestaña se marca cuando una tarea necesita atención. |
| **Built-in** (Integrado) | Los modelos que Marinara ejecuta en este dispositivo, en **On this device** (En este dispositivo), y los servidores de modelos que encontró en tu computadora. Consulta [Configuración del modelo integrado](local-model.md). En un teléfono, la pestaña solo aparece cuando tiene algo que mostrar. |

La pestaña **Accounts** tiene estos controles en la parte superior:

- **Add**, que abre **Add account**, e **Import / Export** (Importar / Exportar), que abre **Import / Export Connections** (Importar / Exportar conexiones). Consulta [Exportar e importar](organizing-connections.md#export-and-import).
- Un cuadro de búsqueda, **Search N models** (Buscar en N modelos), que filtra la lista a medida que escribes.
- **Sort accounts** (Ordenar cuentas), junto al cuadro de búsqueda, y **More actions** (Más acciones; tres puntos), que tiene **Select models** (Seleccionar modelos), **Export all accounts** (Exportar todas las cuentas) y ajustes de plegado, agrupación e insignias.
- **New Folder** (Nueva carpeta…). Consulta [Carpetas](organizing-connections.md#folders).

Una **cuenta** es una clave, un inicio de sesión o una dirección guardados para un servicio. Si usas dos claves para el mismo servicio, tienes dos cuentas. Un **modelo** es un modelo de IA que guardaste desde una cuenta. Cada modelo guardado conserva sus propios ajustes.

<a id="choosing-the-model-for-each-job"></a>

## Elegir el modelo para cada tarea

Una tarea es algo que un modelo hace por ti. **Main** (Principal) escribe las respuestas en tus chats, **Agents** (Agentes) ejecuta los agentes auxiliares, y otras tareas crean imágenes, hablan o responden preguntas de sí o no para los agentes.

Para ver todas las tareas, haz clic en la pestaña **Jobs** del panel **Connections**. Una tarea que sigue a Main usa el modelo Main. Una tarea con un problema, como un modelo cuya cuenta está desactivada, aparece con su propio modelo y un botón para solucionarlo. La pestaña **Jobs** enumera las tareas en este orden:

| Parte | Qué enumera |
| --- | --- |
| **Main** | El modelo Main y, si lo tiene, su modelo **If it fails** (Si falla). |
| **Own model** (Modelo propio) | Las tareas con un modelo propio y las tareas con un problema que solucionar. |
| **Follow Main** (Seguir al principal), **Follow Agents** (Seguir a los agentes) | Las tareas que usan el modelo Main o el de Agents, como botones pequeños. |
| **Off** | Las tareas que todavía no tienen modelo, como botones pequeños. **Pick** (Elegir) significa que tus cuentas tienen modelos para ella. **Add** significa que no tienen ninguno, y **Set up** (Configurar) significa que la tarea necesita que primero se instale algo. |

Además de Main, Agents y las tareas de medios, la página tiene **Image reading** (Lectura de imágenes) y **Schedules** (Horarios). **Schedules** es el modelo que escribe los horarios de los personajes (consulta [Horarios](../conversation/schedules.md)); mientras no tenga un modelo, usa el del chat y, después, Main. Cada tarea aparece una sola vez en la página. Haz clic en la pestaña **Accounts** para volver a la lista.

Para cambiar el modelo de una tarea, haz clic en su fila o en su botón. Se abre **Model for** (Modelo para) esa tarea, excepto en tres filas. **Decision** y **Embeddings** abren sus propios controles (consulta [Modelos de decisión](decision-models.md) y [Proveedores de IA compatibles](providers-reference.md#embeddings)). **Dictation** (Dictado) abre la configuración de voz a texto. **Main**, **Agents**, **Decision**, **Voice**, **Dictation** e **Image reading** (Lectura de imágenes) también tienen un icono de controles deslizantes para abrir su ventana de ajustes. La ventana de ajustes de **Image reading** contiene las instrucciones que Marinara envía al modelo (consulta [Descripción de imágenes](../prompts/generation-parameters.md#what-the-reading-model-is-asked)). Elegir un modelo de **Voice** activa la síntesis de voz.

En **Model for**:

1. Mira la lista.
2. Haz clic en un modelo. La lista lo muestra en **Now** (Ahora), luego tus modelos **Starred** (Con estrella) y después tus modelos guardados por cuenta. Haz clic en una cuenta para ver sus modelos. Escribe en **Search all models or paste a model ID** (Buscar en todos los modelos o pegar un ID de modelo) para buscar en todas las cuentas a la vez. No tienes que guardar un modelo antes.

**If it fails**, en la parte superior de la ventana, elige un segundo modelo que responde cuando el primero falla. En la parte inferior, **More actions** tiene **Add account**, que abre la ventana Add.

### Cuando una función necesita un modelo

Una función que no puede funcionar sin cierto tipo de modelo muestra una etiqueta **Needs an image model** (Necesita un modelo de imagen), o su equivalente para video, audio, decisión o chat. La ves en la tarjeta del agente en el panel **Agents**, en **Chat Settings** (Ajustes del chat), en el editor de agentes y en las ventanas de imagen y video. Haz clic en **Set up**, junto a ella, y luego elige un modelo o abre **More actions** en la parte inferior y haz clic en **Add account**. La etiqueta desaparece en cuanto la tarea tiene un modelo.

## Probar una cuenta

**Connect** ya prueba la clave. Para volver a probarla más tarde, abre el menú **⋯** de la cuenta en el panel y haz clic en **Test** (Probar). El editor de la cuenta (**Edit account**) tiene **Test account** (Probar cuenta), que comprueba la clave y la dirección tal como las escribiste, antes de guardar.

<a id="choosing-a-model-for-one-chat"></a>

## Elegir un modelo para un chat

Un chat nuevo usa tu modelo **Main**. Para darle a un chat un modelo distinto, haz clic en el botón de modelo de la entrada del chat (el icono de enlace, con el nombre del modelo actual), o usa el campo **Model** (Modelo) en **Chat Settings → Connection** (Ajustes del chat → Conexión). Ambos abren **Model for this chat** (Modelo para este chat):

- **Now** muestra el modelo que usa el chat, con sus tareas (como **Main**) junto al nombre completo y su cuenta debajo. **Now** sigue a la vista mientras tienes abierta una cuenta o **Starred**. En un teléfono, el selector que se abre desde **Chat Settings** oculta **Now** cuando la pantalla tiene poca altura, el texto es grande o el teclado está abierto, para que quepan más modelos. La lista sigue marcando el modelo actual.
- **Starred** enumera tus modelos con estrella y **Recent** (Recientes) muestra los últimos modelos que elegiste en este dispositivo. **Edit order** (Editar orden) cambia el orden de **Starred** (consulta [Modelos con estrella](organizing-connections.md#starred-models)).
- **Search models or paste an ID…** (Buscar modelos o pegar un ID…) busca en todas las cuentas. Si tienes una cuenta abierta, solo busca en esa cuenta. Usa **Search all accounts** (Buscar en todas las cuentas) para buscar en las demás.
- Haz clic en una cuenta para ver sus modelos: primero los **Starred**, luego los **Saved** (Guardados; modelos que guardaste, con sus propios ajustes) y después el resto. Una lista larga empieza plegada detrás de **Browse all N models** (Explorar los N modelos). Haz clic en él para mostrar todos los modelos.
- La lista de cuentas sigue el ajuste **Group by account** / **Group by folder**. Si agrupas por carpeta, cada cuenta aparece bajo la suya.
- El selector se abre donde lo dejaste en este dispositivo: **Starred**, una cuenta o una carpeta.
- En una lista larga, botones como **Claude**, **GPT** y **DeepSeek** muestran una familia de modelos a la vez. **All** (Todos) vuelve a mostrar todos los modelos. El cuadro de búsqueda ignora estos botones.
- La fila inferior tiene **Follow Main**, **Shuffle** (Aleatorio) y **More actions**. **Follow Main** quita la elección propia del chat y aparece pulsado mientras el chat sigue a Main. **Shuffle** elige un modelo al azar del grupo. **More actions** tiene **Add account** y los ajustes de vista del menú **⋯** del panel Connections: **Show cost badges**, **Prices, plan badges and balances** y, mientras ves la lista de cuentas, **Group by account** / **Group by folder**. Los cambios también se aplican al panel.

Una elección cambia solo ese chat. El mensaje que aparece después de una elección ofrece **Make it my Main model** (Convertirlo en mi modelo principal) y **Undo** (Deshacer). Para dejar de ver ese aviso, abre **Connections → Jobs**, haz clic en el botón de ajustes de **Main** y desactiva **Show model switch notice** (Mostrar aviso de cambio de modelo). En Game Mode el campo se llama **Game Master model** (Modelo del Game Master).

## Errores comunes

Si una prueba o un mensaje falla, comprueba esto primero:

- Una clave incorrecta o vencida. Haz clic en **⋯** en la cuenta, elige **Replace key** (Reemplazar clave) y vuelve a pegar la clave. Una cuenta sin clave muestra **Needs key**.
- Una cuenta desactivada. Muestra **Off**. Haz clic en **Turn on** (Activar) en su menú **⋯**.
- Una clave de otro servicio. Cada servicio necesita su propia clave.
- Una dirección bloqueada en **Address**. Deja el campo vacío para usar la dirección propia del servicio.

Para más soluciones, consulta [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md).

## Guías relacionadas

- [Organizar las conexiones](organizing-connections.md)
- [Proveedores de IA compatibles](providers-reference.md)
- [Conexiones de suscripción de Claude, ChatGPT y Grok](subscription-clis.md)
- [Conectar un modelo local o autoalojado](local-self-hosted.md)
