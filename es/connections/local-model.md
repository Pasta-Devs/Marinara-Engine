# Configuración del modelo integrado

El **Built-in model** (Modelo integrado) es un pequeño modelo de IA que Marinara descarga y ejecuta en tu propia computadora. No necesita ninguna API key (clave de API) ni una cuenta en línea, y nada sale de tu computadora.

Es pequeño, así que sirve para el trabajo de ayudante en segundo plano: los agentes de seguimiento (ayudantes que llevan la cuenta de los detalles de la historia), los efectos de escena del Game Mode, los embeddings de los lorebooks (libros de trasfondo) y las comprobaciones de decisión. Es demasiado débil para un buen roleplay o para las ediciones de Professor Mari. Para eso, usa una cuenta más potente. Consulta [Conectarse a un proveedor de IA](connecting-to-a-provider.md).

Lo encontrarás en la pestaña **Built-in** (Integrados) del panel **Connections** (Conexiones), en **On this device** (En este dispositivo), junto a los otros modelos que Marinara puede ejecutar ahí: el **Built-in decision model** (Modelo de decisión integrado), el **Built-in model (embeddings)** (Modelo integrado: embeddings), una voz integrada y el modelo de dictado. Si falta ahí el **Built-in model**, tienes una instalación "Lite", una versión reducida sin el runtime local.

## Descargar el modelo integrado

Antes de empezar, asegúrate de tener suficiente espacio libre en disco y memoria (RAM) para el modelo. Los tamaños están en la tabla de abajo.

1. Haz clic en **Connections** en la barra superior y luego en la pestaña **Built-in**.
2. Haz clic en **Built-in model**. Dice **Not downloaded** (No descargado). Se abre su página.
3. Haz clic en **Runtime settings** (Ajustes de ejecución). Se abre una ventana titulada **Built-in model**.
4. En **Which model?** (¿Qué modelo?), elige un modelo. **Gemma 4 E2B — Q8 (Best Quality)** lleva la etiqueta **Recommended** (Recomendado). Si tu computadora tiene poca memoria, elige **Q4_K_M**. Necesita unos 3,4 GB de RAM en lugar de 5,4 GB.
5. Haz clic en el botón **Download** de la parte inferior. Muestra el tamaño del modelo, por ejemplo **Download 5.0 GB**.
6. Espera. La ventana muestra tres pasos: **Install runtime** (Instalar el runtime), **Download model** (Descargar el modelo) y **Start and test** (Iniciar y probar). Un runtime es el programa que ejecuta el modelo. Marinara lo instala primero cuando falta.
7. Cuando la ventana muestre el nombre del modelo con un punto verde, haz clic en **Test** (Probar). Un recuadro titulado **Local test message** (Mensaje de prueba local) dice **Succeeded** y muestra cuánto tardó la respuesta.
8. Haz clic en **Done** (Listo).

La fila **Built-in model** muestra ahora su estado, como **Running** (En marcha), y las tareas que hace. Cuando un mensaje te lo pida, reinicia Marinara por completo antes de usar el modelo.

Para una descarga rápida sin la ventana, haz clic en **Download** (Descargar) en la fila **Built-in model**, o en **Download now** (Descargar ahora) en su página. Marinara descarga el preset más pequeño (Q4_K_M, o MLX de 4 bits en Apple Silicon).

Si no funcionó:

- **Sidecar runtime install is disabled** (un mensaje de error). Instalar el runtime es una acción protegida. Consulta [Permitir la instalación del runtime](#allow-runtime-installs).
- **Local runtime failed to start.** Consulta [Solución de problemas](#troubleshooting).
- **Download failed.** La ventana muestra el error. Comprueba tu conexión a internet y el espacio libre en disco, y luego vuelve a hacer clic en el botón de descarga.

Cuando todavía no hay cuentas, el panel **Connections** vacío pregunta **Where do your models come from?** (¿De dónde vienen tus modelos?). Su botón **Built-in model** abre la misma página.

### Presets seleccionados

La ventana ofrece dos presets (ajustes guardados) ya listos de Gemma 4 E2B, un modelo pequeño de Google. Las computadoras con Apple Silicon reciben versiones MLX en lugar de archivos GGUF. GGUF y MLX son dos formatos de archivo para modelos locales. Los tamaños de abajo son los que muestra la ventana (en GB, donde 1 GB son 1024 × 1024 × 1024 bytes).

| Preset | Descarga | RAM en ejecución |
| --- | --- | --- |
| Q8 (Best Quality) | 5,0 GB | 5,4 GB |
| Q4_K_M (Smaller, Faster) | 3,0 GB | 3,4 GB |

En su lugar, Apple Silicon muestra dos presets MLX:

| Preset | Descarga | RAM en ejecución |
| --- | --- | --- |
| 8-bit MLX (Best Quality) | 5,5 GB | 7,0 GB |
| 4-bit MLX (Smaller, Faster) | 3,4 GB | 4,5 GB |

Marinara guarda un solo modelo integrado en disco a la vez. Elegir otro modelo reemplaza el primero. Para cambiarlo más tarde, abre la página del modelo, haz clic en **Runtime settings** y haz clic en **Change model** (Cambiar modelo) en la ventana **Built-in model**. En la página del modelo, los botones junto a **Model** (Modelo) (**Q8** y **Q4**, con sus tamaños) cambian entre los presets y antes te piden que confirmes el tamaño de la descarga.

### Usar tu propio modelo

En **Your own model** (Tu propio modelo) puedes usar un modelo GGUF de Hugging Face (un sitio público para compartir modelos) o un archivo de la computadora que ejecuta Marinara.

1. Haz clic en **Your own model** y luego elige una pestaña: **Hugging Face** o **File on the server** (Archivo en el servidor).
2. En **Hugging Face**, escribe el nombre del repositorio como `owner/repo` y luego haz clic en **Find files** (Buscar archivos). Elige un archivo de la lista.
3. En **File on the server**, escribe la ruta completa al archivo `.gguf`. Marinara usa el archivo donde está y no lo copia.
4. Haz clic en el botón de la parte inferior: **Download** o, para un archivo en el servidor, **Use this file** (Usar este archivo).

En Apple Silicon, **Find files** dice **Validate repo** (Validar el repositorio), y el repositorio debe ser nativo de MLX. Un archivo GGUF en el servidor sigue funcionando ahí y usa llama.cpp en lugar de MLX.

## Usar el modelo integrado para tareas de ayudante

Haz clic en **Built-in model** en la pestaña **Built-in** cuando el modelo esté descargado. Su página muestra su estado, el uso de memoria y **Used by** (Lo usa), y tiene estos controles:

| Control | Qué hace |
| --- | --- |
| **Use for tracker agents (roleplay)** | Ejecuta el modelo para los agentes de seguimiento. Desactivado de forma predeterminada. |
| **Use for game scene analysis** | Lo ejecuta para los efectos de escena del Game Mode, como fondos, música y clima. Activado de forma predeterminada. |
| **Use the built-in model for all tracker agents** | Apunta todos los agentes de seguimiento integrados a este modelo. No activa los agentes. |

Si ambos interruptores están desactivados, el modelo no se inicia por sí solo. Se inicia cuando activas uno, o cuando un chat o una tarea lo usa. Si nada lo usa durante 15 minutos, Marinara lo descarga de la memoria hasta que vuelva a hacer falta. **When unused** (Cuando no se use), en la página, cambia ese tiempo. Consulta [Memory Recall y resúmenes de chat](../agents/memory.md) para activar agentes.

En la configuración del Game Mode, **Scene effects model** (Modelo de efectos de escena) puede usar el modelo integrado. Consulta [Game Mode: primeros pasos](../game/getting-started.md).

### Embeddings de lorebooks

Los embeddings son números que permiten que un lorebook o Memory Recall busquen por significado. Para eso, usa el **Built-in model (embeddings)** independiente. Consulta [Usar el modelo de embeddings integrado](#use-the-built-in-embedding-model).

El propio modelo integrado también puede crear embeddings. En el panel **Semantic search (embeddings)** (Búsqueda semántica: embeddings) del lorebook, elige **Built-in model** como origen. Establece **Embedding endpoint** (Endpoint de embeddings) en **Mean** (Media) en sus ajustes de ejecución y activa primero **Use for tracker agents (roleplay)** o **Use for game scene analysis**, o la solicitud falla. Esta ruta necesita el runtime GGUF, así que no funciona con MLX en Apple Silicon. Consulta [Búsqueda semántica para lorebooks](../lorebooks/semantic-search.md).

### Modelo de decisión

También puedes elegir el modelo integrado como modelo de decisión. Consulta [Usar el modelo integrado](decision-models.md#use-the-built-in-model). Para un modelo diseñado específicamente para decisiones que se ejecuta junto a él, consulta [Instalar el modelo de decisión integrado](#install-the-built-in-decision-model).

### Modelo de chat

Para chatear con el modelo integrado:

1. Abre un chat de Conversation o de Roleplay y haz clic en el botón de modelo de la entrada del chat (el icono de enlace).
2. En **Model for this chat** (Modelo para este chat), elige **Built-in model**. Está al final de la lista. Si el modelo aún no está descargado, al elegirlo se abre su configuración.
3. Envía un mensaje. El modelo es pequeño, así que las respuestas pueden ser lentas, cortas o de baja calidad.

<a id="use-the-built-in-embedding-model"></a>

## Usar el modelo de embeddings integrado

El **Built-in model (embeddings)** es un modelo de embeddings independiente que Marinara ejecuta en tu propia computadora, sin cuenta. Permite la búsqueda semántica de lorebooks y Memory Recall. Se ejecuta con el programa llama.cpp que instala el modelo integrado, así que descarga primero el modelo integrado.

1. Haz clic en **Connections** en la barra superior y luego en la pestaña **Built-in**.
2. Haz clic en **Built-in model** y luego desplázate hasta **Built-in model (embeddings)**.
3. Elige un modelo en **Model**.
4. Haz clic en **Download** con el nombre y tamaño del modelo, y confirma. La ventana muestra el tamaño de la descarga, la memoria que usa y su licencia.
5. Haz clic en **Use for Embeddings** (Usar para embeddings) para asignarle la tarea **Embeddings**.

| Modelo | Descarga | Útil para |
| --- | --- | --- |
| Qwen3-Embedding-0.6B (**Recommended**) | 0,64 GB | Los mejores resultados con texto, textos largos |
| EmbeddingGemma-300M | 0,33 GB | Computadoras más pequeñas, textos más cortos |
| Nemotron-3.5-Embed-1B | 2,06 GB | Texto e imágenes |

Nemotron-3.5-Embed-1B también lee imágenes. Cuando lo usas como modelo de **Embeddings**, [Recuperación de conocimiento](../agents/knowledge-sources.md#search-files-by-page) encuentra páginas de PDF por lo que muestran, [Buscar recursos por significado](../game/game-assets.md#match-assets-by-meaning) examina las imágenes de fondo y la [reutilización de fondos](../media/illustrator-agent.md#check-pictures-with-a-decision-model) examina las imágenes de tu biblioteca. Necesita más memoria (unos 3,6 GB mientras funciona) y lee una imagen en unos 10 a 15 segundos con un procesador, más rápido con una tarjeta gráfica. Su descarga también incluye el programa llama.cpp más reciente que usan los modelos de decisión, cuando tu computadora aún no lo tiene. No admite polaco.

**Runs on** (Se ejecuta en) permite elegir **Graphics card** (Tarjeta gráfica; la opción predeterminada, que recurre al procesador como respaldo) o **Processor only** (Solo procesador). **Remove files** (Eliminar archivos) detiene el modelo y elimina sus archivos.

Cambiar de modelo es seguro: Marinara nunca mezcla vectores de dos modelos. Vuelve a vectorizar tus lorebooks y memorias después de cambiar. Las páginas de archivos, la búsqueda de recursos coincidentes y las imágenes de fondo se procesan de nuevo por su cuenta. Para los ajustes de embeddings en las cuentas, consulta [Embeddings](providers-reference.md#embeddings).

<a id="install-the-built-in-decision-model"></a>

## Instalar el modelo de decisión integrado

El **Built-in decision model** es un modelo diseñado específicamente para decisiones que Marinara descarga y ejecuta en tu computadora, junto al modelo integrado. Nada sale de tu computadora. Su uso de memoria se suma al del modelo del chat. Para elegir cuál instalar, consulta [Qué modelo de decisión integrado elegir](decision-models.md#which-built-in-decision-model).

1. Haz clic en **Connections** en la barra superior y luego en la pestaña **Built-in**.
2. Haz clic en **Built-in model** y luego desplázate hasta **Built-in model (decisions)** (Modelo integrado: decisiones). En una instalación Lite, esta página es exclusiva del modelo de decisión.
3. Elige un modelo en la lista **Model**. Debajo ves su descripción, luego **Answers** (Respuestas) y **Reads** (Lee) (consulta [Qué muestra la página de un modelo](decision-models.md#what-a-model-page-lists)), sus idiomas y licencias.
4. Haz clic en **Download** con el nombre y tamaño del modelo. Confirma el tamaño, la evaluación del hardware y las licencias. No se descarga nada antes de eso.
5. Haz clic en **Use for Decision** (Usar para Decisión), o haz clic en **Decision** (Decisión) en la pestaña **Jobs** (Tareas) y elige **Built-in model (decisions)**.

Antes de descargar nada, Marinara comprueba que tu computadora pueda ejecutar el modelo: el sistema, las funciones del procesador, la tarjeta gráfica y sus bibliotecas, y la memoria libre. Un modelo que no puede ejecutarse permanece en la lista, marcado como **(cannot run here)** (no se puede ejecutar aquí), y explica por qué.

Una vez que un modelo se ha ejecutado, su página también muestra **On this computer** (En esta computadora) con el tiempo que tardó ahí: unos turnos de chat, una imagen y un clip para los modelos que los leen. Estos tiempos provienen de tu propia computadora, así que te indican cuánto se ralentiza una declaración cuando pide una imagen.

Para cambiar, elige otro modelo en la lista. Un modelo que descargaste antes aparece marcado como **(downloaded)** (descargado), y **Use this model** (Usar este modelo) cambia a él sin volver a descargarlo.

Otros controles de la página:

- **Turn off** (Desactivar) detiene el modelo y conserva sus archivos. **Turn on** (Activar) vuelve a iniciarlo.
- **Runs on** elige la tarjeta en una computadora con varias tarjetas NVIDIA. Cambiarla detiene el modelo, que vuelve a iniciarse en la tarjeta nueva.
- **Starts** (Se inicia) tiene como valor predeterminado **When an agent first needs it** (Cuando un agente lo necesite por primera vez), o puedes elegir **With Marinara** (Con Marinara).
- **Install from a repository** (Instalar desde un repositorio) acepta un modelo de decisión de Hugging Face como `owner/model-name`: un checkpoint de Open-Jev, un GGUF que se declare como modelo de decisión o un paquete GGUF de Valen. Añade `:Q8_0` después del nombre para elegir un tamaño de un GGUF. Haz clic en **Check** (Comprobar). Marinara lee lo que los archivos dicen sobre sí mismos y muestra el tamaño y las licencias. Si Marinara no puede verificar un repositorio, lo rechaza e indica el motivo. Luego haz clic en **Download and install this one** (Descargar e instalar este).
- **Remove files** elimina el modelo y su runtime.
- **Reinstall** (Reinstalar) aparece cuando el modelo instalado no puede iniciarse porque sus archivos o su runtime faltan o están desactualizados, normalmente después de una actualización. El modelo aparece marcado como **Needs reinstall** (Necesita reinstalarse). Reinstalar conserva los archivos ya descargados que están completos, así que normalmente solo se vuelve a descargar el runtime.

La primera respuesta de un modelo después de iniciarse es más lenta, así que Marinara hace una pregunta de calentamiento mientras se carga. Si falla, el modelo se inicia de todos modos y la primera pregunta real sufre la demora. Si el modelo se detiene justo después de iniciarse, la página explica por qué, por ejemplo, que el procesador carece de una función que necesita.

## Ajustes del runtime

Para abrirlos, haz clic en **Runtime settings** en la página del modelo, o haz clic en **Settings** (Configuración) en la ventana **Built-in model**. Están en cuatro grupos. Los menús desplegables y los interruptores se guardan al instante. Los campos numéricos se guardan cuando haces clic en **Apply settings** (Aplicar los ajustes). **Physical batch size** y **Custom GPU layers** tienen cada uno su propio botón **Apply** (Aplicar).

**Speed** (Velocidad)

| Ajuste | Predeterminado | Qué hace |
| --- | --- | --- |
| **Runtime target** | Auto detect | Para qué familia de tarjetas gráficas instala Marinara. |
| **GPU offload** | Auto offload | Cuánto trabajo va a la tarjeta gráfica. Elige **Auto offload**, **CPU only** o **Custom GPU layers** (de 1 a 1024). |

**Memory** (Memoria)

| Ajuste | Predeterminado | Qué hace |
| --- | --- | --- |
| **Context window** | 8192 | Cuánto texto lee el modelo a la vez, en tokens (fragmentos de texto). 512 o más. |
| **KV cache type** | f16 | Cómo guarda el modelo lo que ha leído. Elige f16, q8_0 o q4_0. Los dos últimos usan menos memoria y necesitan compatibilidad con Flash Attention. |

**Replies** (Respuestas)

| Ajuste | Predeterminado | Qué hace |
| --- | --- | --- |
| **Max response tokens** | 4096 | La respuesta más larga que el modelo puede escribir. 64 o más. |
| **Temperature** | 0.3 | Qué tan aleatorias son las respuestas. De 0 a 2. |
| **Top P** | 0.95 | Un límite en la elección de palabras. Mayor que 0, hasta 1. |
| **Top K** | 64 | Un límite en la elección de palabras. De 0 a 500. |

**Expert** (Experto)

| Ajuste | Predeterminado | Qué hace |
| --- | --- | --- |
| **Native tool calls** | Activado | Permite que el modelo use herramientas. Professor Mari y los agentes personalizados lo necesitan activado. |
| **At once** (A la vez)                 | Automático    | Cuántas solicitudes procesa el modelo a la vez. Cada una mantiene su propia copia del contexto en memoria. **Auto** (Automático) elige 2 si hay espacio para ambas; si no, 1, y muestra su elección, como **Auto (2 now)** (Automático: 2 ahora). También puedes elegir 1, 2, 3, 4, 6 u 8. |
| **Embedding endpoint** | None | Cómo convierte el modelo el texto en números para la búsqueda en lorebooks. Elige **Mean** para los embeddings de lorebooks. |
| **Physical batch size** | 512 | Texto por lote de embeddings de lorebooks. De 128 a 32.768. Súbelo cuando fallen las entradas largas. Gemma suele funcionar con 1024. |

Algunos ajustes cambian según el sistema:

- **Runtime target** en Windows y Linux (x64) ofrece Auto detect, NVIDIA GPU, AMD GPU, Intel GPU, Vulkan GPU, CPU only y System llama-server. Los demás sistemas ofrecen menos opciones.
- En Apple Silicon, MLX elige el acelerador por ti. **Runtime target** y **GPU offload** solo muestran una nota, y **KV cache type**, **Native tool calls**, **Embedding endpoint** y **Physical batch size** no aparecen.
- **Max response tokens** no limita el análisis de escena del Game Mode, que tiene su propio tope.
- **Diagnostics** (Diagnóstico), en **Expert**, muestra la compilación del runtime, la tarjeta gráfica detectada y el último comando de inicio.

<a id="allow-runtime-installs"></a>

### Permitir la instalación del runtime

Instalar o reinstalar el runtime es una acción protegida. Las instalaciones de un clic de Windows lo permiten por ti. En macOS, Linux y Docker, haz una de estas cosas y luego inténtalo de nuevo:

- Introduce el secreto de administrador en **Settings → Advanced → Server & Updates → Admin Access** (Configuración → Avanzado → Servidor y actualizaciones → Acceso de administrador). El secreto de administrador es una segunda contraseña para las acciones de riesgo. Lo creas en **Admin Access** en la propia computadora del servidor, o lo defines como `ADMIN_SECRET` en el archivo `.env` del servidor. Consulta [Acceso de administrador](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- Añade `SIDECAR_RUNTIME_INSTALL_ENABLED=true` al archivo `.env` del servidor y luego reinicia Marinara. El archivo `.env` es un archivo de texto en la carpeta de Marinara. Consulta [Editar el archivo .env](../CONFIGURATION.md#edit-the-env-file).

Marinara solo descarga las versiones de llama.cpp, MLX y uv aprobadas para tu versión, y comprueba el tamaño y la suma de verificación SHA-256 de cada archivo antes de ejecutar nada.

## Modelo de voz local

El **Local speech model** (Modelo de voz local; **Built-in model (dictation)**, Modelo integrado: dictado, en la pestaña **Built-in**) convierte tu voz en texto en tu propia computadora para las llamadas de Conversation. Es un modelo Whisper, un modelo de voz a texto. Necesita el paquete de agente **Calls**, que instalas en **Agents → Agent Organizer** (Agentes → Organizador de agentes).

1. Haz clic en **Connections** en la barra superior y luego en la pestaña **Built-in**.
2. Haz clic en **Built-in model (dictation)**.
3. Elige un modelo en **Model**.
4. Haz clic en **Download** con el nombre y tamaño del modelo.
5. Espera a que termine la descarga. Reinicia Marinara por completo antes de usar Calls.

| Modelo | Descarga | RAM en ejecución |
| --- | --- | --- |
| Whisper Tiny (Multilingual) | unos 180 MB | unos 350 MB |
| Whisper Base (Multilingual) | unos 320 MB | unos 650 MB |

Tiny es la mejor primera opción para teléfonos y computadoras más antiguas. Base es más preciso con el habla desordenada, pero tarda más en arrancar. Haz clic en **Remove files** en su página para quitar el modelo descargado. Las mismas opciones están en **Local speech model**, en los ajustes de la tarea **Dictation** (Dictado) de la pestaña **Jobs**. Desinstalar Calls también lo quita.

Tu audio se queda en tu computadora. Solo el texto va a tu modelo de chat. Para usarlo en una llamada, ajusta la entrada de audio de la llamada a Local Whisper. Consulta [Llamadas de audio y video de Conversation](../conversation/calls.md). Si en su lugar pones tu propio servidor de voz a texto en los ajustes de la tarea **Dictation**, las llamadas envían tu voz allí. Consulta [Usar tu propio servidor de voz a texto](../conversation/calls.md#use-your-own-speech-to-text-server).

<a id="troubleshooting"></a>

## Solución de problemas

| Síntoma | Solución |
| --- | --- |
| **Sidecar runtime install is disabled** (un mensaje de error). | Consulta [Permitir la instalación del runtime](#allow-runtime-installs). |
| **Local runtime failed to start.** La ventana muestra el error y la ruta de un archivo de registro. La página del modelo muestra **Local runtime unavailable**. | Haz clic en **Retry startup** (Reintentar el inicio). Si eso falla, haz clic en **Reinstall runtime** (Reinstalar el runtime) o elige otro **Runtime target**. **Continue without local AI** (Continuar sin IA local) desactiva los interruptores de ayudante y mantiene Marinara funcionando sin el modelo. |
| La descarga del runtime informa de una discrepancia de tamaño o de SHA-256. | Marinara desechó el archivo. Actualiza Marinara e inténtalo de nuevo. Si sigue fallando, no abras el archivo tú mismo. Informa del runtime target y del error. |
| La búsqueda de lorebooks dice que el modelo local no está activado. | Activa **Use for tracker agents (roleplay)** o **Use for game scene analysis**, y luego vuelve a vectorizar. |
| Un banner del Game Mode dice **Local scene helper failed to start**. | Haz clic en **Open Local AI Model** en el banner para reintentar, cambiar de modelo o desactivar el análisis de escena local. |

Para más ayuda, consulta [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md).

## Guías relacionadas

- [Conectarse a un proveedor de IA](connecting-to-a-provider.md)
- [Modelos de decisión](decision-models.md)
- [Conectar un modelo local o autoalojado](local-self-hosted.md)
- [Memory Recall y resúmenes de chat](../agents/memory.md)
- [Llamadas de audio y video de Conversation](../conversation/calls.md)
- [Game Mode: primeros pasos](../game/getting-started.md)
- [Búsqueda semántica para lorebooks](../lorebooks/semantic-search.md)
