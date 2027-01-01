# Proveedores de generación de imágenes y configuración

La generación de imágenes da vida a las ilustraciones de escena, las selfies, los fondos de escena y los avatares, retratos y sprites generados. Esta guía muestra cómo añadir un servicio de imágenes y lo que necesita cada servicio. Una vez que funciona un modelo de imagen, todas las funciones de imagen de la app pueden usarlo.

<a id="add-an-image-service"></a>

## Añadir un servicio de imágenes

Una API key (clave de API) es un código secreto que te da un servicio para que Marinara pueda usar tu cuenta. Marinara rellena por ti la dirección web de cada servicio, así que rara vez tendrás que escribir una.

1. Haz clic en **Connections** (Conexiones) en la barra superior y luego en **Add** (Añadir). Se abre la ventana **Add account** (Añadir cuenta).
2. Busca el servicio. Haz clic en **Image** (Imagen) en los filtros de tipo, o escribe en **Search providers** (Buscar proveedores).
3. Pega tu clave en el campo **API key**. Los servicios gratuitos y locales no la necesitan. Para un servidor que ejecutas tú, rellena el campo de la dirección.
4. Haz clic en **Connect** (Conectar). Marinara prueba la cuenta.
5. En **Found in … — use it for:**, marca **Images** (Imágenes). Si el servicio no tiene lista de modelos, escribe el ID del modelo en la fila. Haz clic en **Done** (Listo).
6. Abre el modelo de imagen y haz clic en **Test image** (Probar imagen). Marinara crea una pequeña imagen de prueba.
7. Marcar **Images** en el paso 5 también configura la tarea **Images** en la pestaña **Jobs** (Tareas) del panel **Connections**. Para cambiarla después, haz clic ahí en **Images**.

Para añadir otro modelo de imagen a una cuenta, haz clic en **⋯** en la fila de la cuenta y elige **Add model** (Añadir modelo). Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md) para ver la ventana completa.

Si no funcionó: **Test image** falla cuando la clave o la dirección son incorrectas. Revisa ambas primero. **Test** (Probar), en el menú **⋯** de la cuenta, solo comprueba que Marinara puede llegar al servicio. **Test image** crea una imagen real y puede gastar crédito.

## Obtener una imagen en un chat

Cuando hayas establecido un modelo de imagen como la tarea **Images**, pide una imagen en un chat.

1. Añade el agente Illustrator a un chat de Roleplay. Consulta [Agente Illustrator](illustrator-agent.md).
2. Abre **Chat settings** (Ajustes del chat), expande **Gallery** (Galería) y haz clic en **Illustrate** (Ilustrar).
3. Espera a que termine **Generating...** (Generando...). La imagen aparece en la Gallery.

En un chat de Roleplay también puedes usar el comando `/illustrate`. Consulta [Comandos slash](../chats/slash-commands.md).

## Cómo elegir un servicio

Marinara rellena por ti la dirección de cada servicio. Los servicios en la nube necesitan una cuenta, y la mayoría necesita una API key. Los servicios gratuitos no necesitan clave. Los servicios locales ejecutan software de imágenes en tu propia computadora.

**El comienzo más fácil:** elige **Pollinations**. Es gratuito y no necesita cuenta ni clave. Más adelante, elige un servicio más potente si quieres mejores imágenes.

| Servicio | API key | Dónde se ejecuta |
| --- | --- | --- |
| OpenAI | Sí | Nube |
| OpenAI (ChatGPT) | No, usa `codex login` | Nube |
| Arli AI | Sí | Nube |
| NovelAI | Sí | Nube |
| OpenRouter | Sí | Nube |
| xAI / Grok | Sí | Nube |
| Venice.ai | Sí | Nube |
| Z.AI | Sí | Nube |
| Atlas Cloud | Sí | Nube |
| fal.ai | Sí | Nube |
| SpicyAPI | Sí | Nube |
| NanoGPT | Sí | Nube |
| Block Entropy | Sí | Nube |
| RunPod Serverless (ComfyUI) | Sí | Nube |
| Pollinations | No | Nube gratuita |
| Stable Horde | Opcional | Nube gratuita |
| SD Web UI (AUTOMATIC1111 / Forge) | No | Local |
| ComfyUI | No | Local |
| SwarmUI | Opcional | Local |
| Draw Things | No | Local |

**Stability AI** cerró su servicio de imágenes el 10 de diciembre de 2026, y **Together AI** cierra el suyo el 4 de enero de 2027. **Add account** ya no ofrece ninguno de los dos para imágenes. Una cuenta que ya tengas muestra la fecha en su editor y en **Test**. Después de esa fecha no puede crear imágenes, así que elige otro servicio. Un servidor propio compatible con uno de estos servicios sigue funcionando.

Notas sobre los servicios sencillos:

- **OpenAI**: ofrece los modelos GPT Image. Solo GPT Image 2.6 crea GIFs en bucle. Consulta [GPT Image 2.6](#gpt-image-26).
- **OpenRouter**: muchos modelos de imagen en una sola cuenta. Marinara lee en la lista del propio OpenRouter lo que acepta cada modelo y envía el tamaño, la relación de aspecto y tantas imágenes de referencia como admita el modelo. Un modelo con **Custom parameters** (Parámetros personalizados) conserva el formato de solicitud que tenía antes, así que tus parámetros siguen siendo válidos. Solo una imagen con fondo transparente usa el formato nuevo.
- **xAI / Grok**: usa Grok Imagine.
- **NanoGPT**: es un agregador, así que usa su lista de modelos. Marinara envía a cada modelo los tamaños que NanoGPT indica para él, por ejemplo `1.5k` con una relación de aspecto en lugar de `1344x768`, y solo tantas imágenes de referencia como acepte el modelo. Si un modelo rechaza un prompt negativo, Marinara dibuja la imagen sin él y registra una advertencia en el servidor.
- **Pollinations**: la forma más rápida de probar la generación de imágenes. No necesita cuenta.
- **Stable Horde**: una red de colaboración colectiva. Una API key gratuita da mayor prioridad a tus solicitudes en la cola.
- **SD Web UI** y **Draw Things**: inicia el software con su interfaz de aplicación activada. Marinara trata Draw Things como un servidor AUTOMATIC1111 (la app se ejecuta en macOS o iOS).
- **Block Entropy**: Marinara no tiene un manejador dedicado, así que envía solicitudes compatibles con OpenAI. La compatibilidad no está confirmada. Pruébalo con **Test image** antes de depender de él.

Si rellenas tú la dirección de una cuenta **OpenAI**, **xAI / Grok** u **OpenAI-compatible** (Compatible con OpenAI), escribe la que indique la documentación del servicio. Marinara añade `/images/generations` al final, o `/images/edits` cuando envía imágenes de referencia, y conserva una cadena de consulta como `?api-version=…`. Una dirección sin ruta, como `https://example.com`, recibe `/v1/images/generations`. Una dirección que ya termina en `/images/generations` o `/images/edits` se usa tal cual, y su última parte cambia entre las dos según haga falta. Dos excepciones: una dirección de NanoGPT como `https://nano-gpt.com/api/v1` va a `/v1/images/generations` de NanoGPT, y un modelo de imagen de Gemini en una cuenta **OpenAI-compatible** va en su lugar a `/chat/completions` en esa dirección.

## Servicios con configuración especial

### GPT Image 2.6

GPT Image 2.6 funciona con una cuenta de **OpenAI**. **GPT Image 2.6 Flare** es el modelo más rápido. **GPT Image 2.6 Sunburst** ofrece mayor calidad y resultados más coherentes entre ediciones. Ambos aceptan los mismos tamaños y fondos transparentes que GPT Image 2.5, y **Image quality** (Calidad de imagen) llega hasta **Max** (Máxima).

El modelo planifica cada imagen antes de dibujarla. Para que planifique menos, añade `{"complexity": "low"}` o `{"complexity": "medium"}` a los **Custom parameters** (Parámetros personalizados) del modelo de imagen. El valor predeterminado es `high`. Una complejidad más alta puede tardar más y, en una edición, puede cambiar más de lo que pediste.

GPT Image 2.6 también puede crear un GIF corto en bucle. Marinara solo pide uno donde una función o un agente descargado ofrezca GIFs:

| Límite | Valor |
| --- | --- |
| Cuenta | **OpenAI** con una API key |
| Modelos | GPT Image 2.6 Flare o Sunburst |
| Fotogramas | De 2 a 12, 9 de forma predeterminada |
| Duración del fotograma | De 20 a 2000 ms, 200 ms de forma predeterminada |
| Tamaño del fotograma | Unos 0,66 MP: 816x816 cuadrado, 608x1088 vertical |
| Imágenes enviadas | Ninguna. Un GIF se dibuja solo a partir del prompt |
| Fondo transparente | No |

OpenAI permite más fotogramas, pero no publica cuántos píxeles puede tener un GIF, así que Marinara se limita a 12 fotogramas pequeños. **OpenAI (ChatGPT)**, **OpenRouter**, **NanoGPT** y otros servicios no pueden crear GIFs. Marinara rechaza esas solicitudes antes de enviar nada, así que no pagas nada. Marinara envía las solicitudes de GIF a una cuenta **OpenAI-compatible** de la misma forma que a OpenAI.

Un GIF fallido nunca se sustituye por una imagen fija. Si el servicio responde con una imagen fija, la solicitud falla. Solo se intenta con el modelo **If it fails** (Si falla) de la tarea **Images** si este puede crear GIFs.

> **Advertencia:** OpenAI no publica el precio de un GIF. Cuenta con que un GIF cueste lo mismo que varias imágenes, y también se te cobra si el servicio devuelve una imagen fija en su lugar.

### OpenAI (ChatGPT)

Este servicio usa tu plan de ChatGPT en lugar de una API key, así que las imágenes no necesitan crédito de la API de OpenAI.

1. En la computadora que ejecuta Marinara, instala la Codex CLI y ejecuta `codex login` una sola vez. Es el mismo inicio de sesión que usa la cuenta de chat de ChatGPT. Consulta [Conexiones de suscripción de Claude, ChatGPT y Grok](../connections/subscription-clis.md#openai-chatgpt).
2. Elige **OpenAI (ChatGPT)**. No hay clave ni dirección que rellenar. Marinara rellena el modelo `gpt-image-2`, el que usa Codex para las imágenes.

**Test**, en el menú **⋯** de la cuenta, solo comprueba que Marinara puede leer tu inicio de sesión de Codex. **Test image** crea una imagen real y cuenta para tus límites de imágenes de ChatGPT. Este servicio no puede crear GIFs, ni siquiera con un ID de modelo de GPT Image 2.6. Con imágenes de referencia, Marinara envía una solicitud de edición con hasta 16 de ellas. ChatGPT puede devolver un tamaño en píxeles distinto, así que Marinara también indica en el prompt la relación de aspecto deseada. Este servicio usa el endpoint de imagen de ChatGPT que usa Codex, no la API pública de OpenAI, así que OpenAI puede cambiarlo sin avisar.

### Arli AI

Ejecuta modelos de Stable Diffusion alojados. Un modelo es obligatorio, así que escribe el nombre del modelo de imagen de Arli AI que quieras. Usa los mismos campos de **Local image defaults** (Valores predeterminados de imagen local) que SD Web UI (consulta [Valores predeterminados de imagen local](#local-image-defaults-per-connection)). La primera imagen de referencia se usa como imagen de partida. Este servicio es solo para imágenes. Para los modelos de chat de Arli AI, consulta [Proveedores de IA compatibles](../connections/providers-reference.md#arli-ai).

### NovelAI

NovelAI se centra en el arte de estilo anime. Con los modelos V4, V4.5 y V5, Marinara envía prompts de personaje nativos para los storyboards, las escenas del Illustrator y las imágenes de Professor Mari, uno por cada personaje visible, incluso cuando solo hay uno visible. Un prompt de personaje incluye una posición solo cuando la escena tiene una disposición clara; si no, NovelAI coloca a los personajes por su cuenta. Las imágenes de referencia precisas funcionan en los modelos V4.5 y V5.

`nai-diffusion-5-full-medium` es V5 Full con el nivel de esfuerzo Medium de NovelAI. NovelAI fija los pasos, el muestreador, el programa de ruido y el reescalado de la guía de ese modelo y no acepta que indiques contenido no deseado, así que Marinara omite tus valores para esos ajustes y tu prompt negativo.

### Venice.ai

Marinara usa el endpoint de imagen nativo de Venice, desactiva el desenfoque opcional del modo seguro de Venice y asigna los tamaños solicitados al formato de tamaño de cada modelo. La propia política de Venice o los límites del modelo aún pueden rechazar una solicitud.

### Z.AI

Usa una API key general de Z.AI. Las claves del GLM Coding Plan y la dirección `/api/coding/paas/v4` no funcionan para imágenes. Elige **GLM-Image** o **CogView 4**. Marinara asigna la relación de aspecto a un tamaño que el modelo admite y descarga el resultado temporal al almacenamiento local. Es solo de texto a imagen y no envía imágenes de referencia.

### Atlas Cloud

Marinara carga el catálogo actual de modelos de texto a imagen y de imagen a imagen de Atlas Cloud. Si no puede, muestra una lista inicial (Nano Banana, Gemini Flash Image, FLUX 1.1 Pro). Siempre puedes escribir un ID de modelo exacto. Los trabajos se ejecutan de forma asíncrona, así que Marinara inicia el trabajo y consulta su estado hasta que la imagen está lista. Antes de cada solicitud, Marinara lee la lista de entradas publicada del modelo y envía la relación de aspecto, la resolución y las imágenes de referencia de la forma en que el modelo las acepta. Las imágenes de referencia se envían a los modelos de edición, de imagen a imagen, de referencia a imagen y Kontext. Para usarlas con Nano Banana 3 o FLUX 3.1, elige el ID de modelo que termina en `/edit`.

### fal.ai

Crea una API key en [fal.ai](https://fal.ai/dashboard/keys). La lista inicial tiene FLUX.1, FLUX 3.1, Nano Banana 3 y Muse Image 2. Puedes escribir otro ID de endpoint de texto a imagen con una entrada y una salida compatibles. **Test**, en el menú **⋯** de la cuenta, solo comprueba la configuración. **Test image** envía una solicitud real y usa crédito de fal.ai.

Marinara envía el prompt y los tamaños, y descarga la primera imagen devuelta. Los prompts negativos se añaden como texto. Usa **Custom parameters** para opciones del modelo como `seed`, `num_inference_steps` o `image_size`. Usa solicitudes síncronas de texto a imagen, no envía imágenes de referencia y no reanuda trabajos interrumpidos. Consulta la [referencia de la API](https://fal.ai/models/fal-ai/flux/schnell/api) del modelo.

### SpicyAPI

Crea una clave en la [consola de SpicyAPI](https://spicyapi.ai/console/keys) y elige **SpicyAPI**. Marinara rellena el modelo `alibaba/z-image-spicy-pro/text-to-image`. Puedes escribir otro ID, como `bytedance/seedream-5.0-pro/text-to-image`. **Test**, en el menú **⋯** de la cuenta, lee la lista de modelos, así que no cuesta nada. **Test image** crea una imagen real y usa tu saldo.

Elige el servicio **SpicyAPI**. No uses **OpenAI** ni una cuenta compatible con OpenAI con una dirección de SpicyAPI. La dirección de estilo OpenAI de SpicyAPI solo maneja texto.

Cada modelo admite sus propios ajustes. Marinara pregunta a SpicyAPI cuáles acepta el modelo y envía solo esos, con la forma más cercana que ofrece (relación de aspecto, ancho y alto, o un tamaño fijo). Si un modelo no tiene un campo de prompt negativo, el prompt negativo se añade al final del prompt. Usa **Custom parameters** para otras opciones como `seed`, `resolution` o `loras`.

Cada imagen es una tarea. Marinara espera, vuelve a consultar después de un minuto aproximadamente y luego descarga el resultado. Si se corta la conexión, retoma la misma tarea en lugar de pagar por una nueva. Los modelos de edición (los ID que terminan en `/edit`) reciben tus imágenes de referencia. SpicyAPI acepta hasta 1 MB por imagen y 2 MB por solicitud, así que Marinara reduce las imágenes más grandes y deja fuera las adicionales que no caben.

### SwarmUI

SwarmUI puede repartir el trabajo de ComfyUI en su propia cola. Un servidor local sin cuentas no necesita clave. Si tu servidor requiere una cuenta, pega un Swarm Auth token en **API key**. La lista de modelos muestra los modelos de tu servidor de SwarmUI.

El campo **ComfyUI workflow (optional)** (Flujo de trabajo de ComfyUI: opcional) puede quedarse vacío. Déjalo vacío para usar los ajustes de imagen propios de SwarmUI, o pega un flujo de trabajo (ver más abajo). Activa **Save images in SwarmUI** (Guardar imágenes en SwarmUI) en **Local image defaults** para guardar también cada imagen en la carpeta de salida de SwarmUI. Marinara conserva su propia copia en cualquier caso.

### Servicios locales en tu red

`localhost` significa la computadora que ejecuta Marinara. Los servidores de imágenes locales en esa computadora funcionan sin configuración adicional. Si el servidor se ejecuta en otra computadora de tu red, usa la dirección de esa computadora. Para un servidor de imágenes **OpenAI-compatible** ahí, permite además las direcciones de red local en la configuración del servidor. Consulta la [Referencia de configuración del servidor](../CONFIGURATION.md).

Cuando un servicio devuelve una URL en lugar de los datos de la imagen, Marinara descarga las URL públicas de CDN pasando por sus comprobaciones habituales de solicitudes salientes. Una URL de resultado privada o de loopback solo se acepta si su esquema, su nombre de host y su puerto coinciden exactamente con los del servicio de imágenes configurado. Las redirecciones desde ese origen no pueden saltar a otro servicio local. Si un proxy local guarda los resultados en un origen privado distinto, haz que sirva esos archivos a través del mismo origen que su API de imágenes.

## Editar una imagen existente

Abre una imagen en una galería y elige **Regenerate image** (Regenerar imagen). Para un avatar, haz clic en **Edit** (Editar) en la sección **Basics** del editor de un personaje o de una persona. Selecciona un modelo de imagen y luego elige **Edit image** (Editar imagen). Los controles dependen del servicio seleccionado:

| Servicio | Ediciones de la imagen completa | Ediciones con máscara pintada |
| --- | --- | --- |
| NovelAI nativo | Sí | Sí |
| SD Web UI (AUTOMATIC1111 / Forge) | Sí | Sí |
| Draw Things | Sí | No |

Cambia el prompt y **Strength** (Intensidad), y luego elige **Apply edit** (Aplicar edición). Donde haya herramientas de máscara, pinta la zona que se va a volver a dibujar y elige **Inpaint image** (Aplicar inpainting a la imagen). **Noise** (Ruido) y **Reuse original seed** (Reutilizar semilla original) solo están disponibles en NovelAI nativo. Los demás servicios siguen admitiendo la regeneración normal con un prompt cambiado.

Las ediciones usan la imagen mostrada como lienzo de origen. Si cambias a un servicio que no admite máscaras, se borra la máscara pintada. Una edición de avatar sigue siendo una vista previa hasta que eliges **Use as avatar** (Usar como avatar).

## JSON del flujo de trabajo de ComfyUI y RunPod

Para **ComfyUI**, **SwarmUI** y **RunPod Serverless (ComfyUI)** aparece un campo **ComfyUI workflow (optional)** o **(required)** (obligatorio). Pega un JSON de flujo de trabajo que hayas exportado desde ComfyUI con **Save (API Format)**, **Export (API)** o **Export to API**, según tu versión de ComfyUI. Es opcional para ComfyUI y SwarmUI, y obligatorio para RunPod, que necesita tu token de API de RunPod como API key, un **RunPod endpoint ID** (ID del endpoint de RunPod) y el flujo de trabajo.

Pon estos marcadores de texto en el flujo de trabajo donde Marinara deba rellenar un valor:

- `%prompt%` y `%negative_prompt%` para los prompts.
- `%width%`, `%height%` y `%seed%` para el tamaño y la semilla.
- `%model%`, `%steps%`, `%cfg%`, `%sampler%`, `%scheduler%` y `%denoise%` para los ajustes de generación.
- `%reference_image%` y de `%reference_image_01%` a `%reference_image_04%` para los datos de imagen de referencia.
- `%reference_image_name%` y de `%reference_image_name_01%` a `%reference_image_name_04%` para subir imágenes de referencia y rellenar sus nombres de archivo para un nodo LoadImage de ComfyUI.

`%prompt%` es el más importante. El editor te avisa cuando falta. Para ComfyUI, un campo vacío usa un flujo de trabajo predeterminado integrado. Para SwarmUI, usa los ajustes propios de SwarmUI. RunPod no tiene predeterminado, así que el flujo de trabajo es obligatorio. Los tres aceptan hasta 4 imágenes de referencia en base64 sin procesar. Los marcadores de posición de subida por nombre de archivo funcionan para ComfyUI y RunPod, no para SwarmUI.

Consulta [Configuración del flujo de trabajo de ComfyUI](comfyui.md) para ver los pasos de exportación completos, ejemplos, reglas de comillas, imágenes de referencia, flujos de trabajo específicos por personaje, acceso por red y solución de problemas.

<a id="local-image-defaults-per-connection"></a>

## Valores predeterminados de imagen local por conexión

En un modelo de imagen de **SD Web UI (AUTOMATIC1111 / Forge)**, **ComfyUI**, **NovelAI**, **Draw Things**, **Arli AI**, **SwarmUI** y **RunPod Serverless (ComfyUI)** aparece un panel **Local image defaults** (Valores predeterminados de imagen local). Draw Things y Arli AI muestran los campos de SD Web UI. SwarmUI y RunPod muestran los campos de ComfyUI. Estos valores solo se aplican cuando este modelo crea una imagen. **Reset** (Restablecer) restaura los valores integrados.

Cada servicio tiene un campo **Seed** (Semilla). Un valor de -1 da a cada imagen una semilla aleatoria. Cualquier otro número se usa como semilla cada vez. Los demás campos dependen del servicio.

| Servicio | Campo | Predeterminado |
| --- | --- | --- |
| AUTOMATIC1111 / Forge | Steps | 20 |
| AUTOMATIC1111 / Forge | CFG scale | 7 |
| AUTOMATIC1111 / Forge | Sampler | Euler a |
| AUTOMATIC1111 / Forge | Img2img denoise | 0.6 |
| ComfyUI | Steps | 20 |
| ComfyUI | CFG scale | 7 |
| ComfyUI | Sampler | euler_ancestral |
| ComfyUI | Scheduler | normal |
| ComfyUI | Denoise | 1 |
| NovelAI | Steps | Automático |
| NovelAI | Prompt guidance | Automático |
| NovelAI | Sampler | k_euler_ancestral |
| NovelAI | Noise schedule | karras |

Cada servicio también tiene los campos **Prompt prefix** y **Negative prefix**. El texto que pongas ahí se añade al principio de cada prompt de este modelo. AUTOMATIC1111 / Forge y ComfyUI tienen un campo **Clip skip**. AUTOMATIC1111 / Forge añade un interruptor **Restore faces**. ComfyUI añade un interruptor para subir un marcador de posición diminuto cuando no se proporciona ninguna imagen de referencia, que solo importa para flujos de trabajo personalizados con marcadores de posición de referencia. NovelAI añade **Guidance rescale** y **UC preset**.

Los campos **Steps** y **Prompt guidance** de NovelAI están vacíos de forma predeterminada, lo que significa **Automatic** (Automático): Marinara envía el valor predeterminado que NovelAI define para el modelo, que aparece en el campo vacío. Son 23 pasos, con una guía del prompt de 7 en V5, 5 en V4.5 y 5,5 en V4. Escribe un número para usar tu propio valor. Vacía el campo para volver al valor automático.

NovelAI también tiene el ajuste **Background dataset for backgrounds** (Conjunto de datos de fondos para las imágenes de fondo), desactivado de forma predeterminada. Cuando está activado, las imágenes de fondo (los fondos de la Gallery de personajes y personas, los fondos de escena del chat y del Illustrator, las imágenes de ubicaciones de la galería del chat y los fondos del juego) llevan al principio la etiqueta `background dataset` de NovelAI en los modelos V4.5 y V5. El conjunto de datos de fondos de NovelAI tiende al estilo fotográfico, así que deja el ajuste desactivado si quieres que tus fondos combinen con un chat de estilo anime.

<a id="transparent-backgrounds"></a>

## Fondos transparentes

Los sprites y las hojas de stickers o emojis se ven mejor con un fondo transparente. Cada modelo de imágenes tiene un ajuste **Transparent backgrounds** (Fondos transparentes) que indica si puede dibujarlo:

- **Automatic** (Automático), el valor predeterminado, usa lo que Marinara sabe del modelo. Muestra **Automatic (supported)** (Automático: compatible) para GPT Image 1, 1.5, 2.5 y 2.6 en OpenAI, OpenRouter o OpenAI (ChatGPT), para NovelAI V5 (Full o Curated) en el propio servicio de NovelAI, y para Nano Banana 3, Riverflow Pro 2.5 y posteriores, MAI Image 2.7 y Seedream 5.0 y 5.5 en OpenRouter. Muestra **Automatic (not supported)** (Automático: no compatible) para todos los demás, incluido GPT Image 2.
- **Supported** (Compatible): el modelo o flujo de trabajo devuelve imágenes con un fondo realmente transparente, por ejemplo un flujo de ComfyUI que quita el fondo antes de guardar.
- **Not supported** (No compatible): usa siempre el color plano que Marinara elimina, incluso en un modelo que podría hacerlo mejor.

Cuando el modelo dibuja imágenes transparentes, los sprites y las hojas le piden una y conservan el resultado exactamente como se dibujó. De lo contrario, se le pide al modelo un fondo plano verde, magenta o cian, y Marinara lo quita. Sea cual sea el ajuste, una imagen que llega transparente nunca se vuelve a limpiar. Una imagen que un modelo compatible devuelve con fondo sólido se deja tal como se dibujó y se marca en el paso de revisión de sprites, donde **Apply cleanup** (Aplicar la limpieza) lo quita.

A NovelAI se le pide con sus propias etiquetas, `transparent background, alpha transparency`, y sin el respaldo de color plano, que un modelo basado en etiquetas interpretaría como algo que debe pintar.

Un servidor compatible con OpenAI que necesite su propia opción de transparencia puede recibirla desde **Custom parameters** (Parámetros personalizados), por ejemplo `"background": "transparent"`.

## La compatibilidad con imágenes de referencia varía según el servicio

Una imagen de referencia es una imagen existente que envías con tu prompt para que la imagen nueva conserve el rostro de un personaje o un estilo artístico.

| Servicio | Imágenes de referencia |
| --- | --- |
| OpenAI | Hasta 16, solo modelos GPT Image. Ninguna para un GIF |
| OpenAI (ChatGPT) | Hasta 16 |
| NovelAI | Hasta 16, solo modelos V4.5 y V5 |
| xAI / Grok | Hasta 3 |
| NanoGPT | Hasta 3, dentro del límite del modelo. Ninguna para los modelos de texto a imagen |
| ComfyUI, RunPod Serverless (ComfyUI), SwarmUI | Hasta 4, mediante marcadores de posición del flujo de trabajo |
| Arli AI, SD Web UI, Draw Things | Solo la primera imagen, como imagen a imagen |
| Atlas Cloud | Solo modelos que editan imágenes, hasta el límite del modelo |
| SpicyAPI | Solo modelos de edición, hasta el límite del modelo, reducidas para que quepan |
| OpenRouter | Hasta el límite que OpenRouter indica para el modelo |
| Venice.ai, Z.AI | No compatible con texto a imagen |
| Pollinations, Stable Horde, fal.ai | No compatible |

Las referencias precisas de NovelAI funcionan con los modelos V4.5 y V5, como `nai-diffusion-4-5-full` o `nai-diffusion-5-full`. En un modelo anterior, Marinara genera sin las referencias y registra una advertencia en el servidor. V5 no tiene fidelidad de estilo, así que ignora **Style fidelity (V4.5 only)**. NovelAI cobra 5 Anlas por cada imagen de referencia, en cada imagen que generas.

Para limitar ese costo, configura **Reference pictures per image** (Imágenes de referencia por imagen) en los ajustes de NovelAI de la conexión. Si lo dejas vacío, no hay límite. La referencia de estilo cuenta para él. Cuando una imagen de chat (Illustrator, selfies, Regenerate) tiene más referencias que el límite, Marinara descarta primero las imágenes de lorebook, luego las de la ubicación de Maps y después las de atuendos, y conserva las imágenes propias de los personajes hasta el final. Para otras funciones que usan esa conexión, como el modo Game y los paquetes de agentes, Marinara conserva las primeras imágenes de la lista y descarta las demás. Un límite de 0 no envía ninguna referencia.

**Reference strength** (Intensidad de las referencias), en los mismos ajustes, indica cuánto se ciñe una imagen a sus referencias. En V5 llega hasta 5, y NovelAI dice que una intensidad bastante alta suele dar los mejores resultados, así que por defecto es 2. Súbela cuando tus personajes no se parezcan a sí mismos. Bájala cuando las imágenes copien la pose o la expresión de una referencia, algo que ocurre con valores muy altos. V4.5 llega hasta 1, así que allí un número mayor cuenta como 1. Se aplica a todas las imágenes de referencia menos la de estilo, que tiene su propio ajuste **Style strength** (Intensidad del estilo).

En V5, las imágenes de chat (Illustrator, selfies, Regenerate) indican a NovelAI para qué sirve cada referencia. Un avatar, una Character sheet o una imagen de transformación muestra quién es el personaje, así que Marinara la envía con **Prefer same outfit** (Preferir el mismo atuendo) desactivado y se usa la ropa del prompt. Marinara envía la imagen de un atuendo puesto con **Preferir el mismo atuendo** activado, para que el personaje conserve ese atuendo. Marinara envía una imagen marcada como **Only the outfit** (Solo el atuendo) en el vestuario como referencia Outfit de NovelAI, que copia la ropa y no el rostro. Funciona mejor cuando el prompt nombra la ropa, aunque sea con una o dos palabras: si no hay ropa en el prompt, NovelAI sigue copiando el atuendo de las referencias. Las imágenes de ubicación y lorebook conservan sus ajustes habituales.

**Character references without their art style** (Referencias de personaje sin su estilo artístico) envía esas imágenes como referencia Character de NovelAI en lugar de Character & Style, para que NovelAI tome la identidad y la ropa del personaje de las imágenes, y las etiquetas de estilo de tu prompt definan el estilo artístico. También cubre las imágenes de avatar que se envían cuando generas un atuendo en el vestuario de un personaje, y los personajes dibujados por paquetes de agentes como Otome Hearth. Está desactivado de forma predeterminada y solo se aplica a V5.

<a id="use-another-model-for-pictures-with-references"></a>

## Usar otro modelo para imágenes con referencias

Algunos modelos de imagen dibujan bien solo a partir de texto. Otros copian un rostro o un atuendo de las imágenes de referencia. Puedes usar los dos: un modelo dibuja tus imágenes normales y le pasa al otro todas las imágenes con referencias.

Antes de empezar, añade los dos modelos. Consulta [Añadir un servicio de imágenes](#add-an-image-service).

1. En **Connections**, abre el modelo de imagen que dibuja tus imágenes normales.
2. En **Connection for pictures with references** (Conexión para imágenes con referencias), elige el otro modelo de imagen.
3. Haz clic en **Save** (Guardar).

A partir de ahí, el otro modelo dibuja todas las imágenes que se piden con una imagen de referencia: un avatar o una hoja de personaje, un atuendo, una imagen de una entrada de lorebook o de una ubicación, o una imagen existente que le pidas cambiar a Professor Mari. Usa sus propios ajustes, sus propias **Image prompting instructions** (Instrucciones para prompts de imagen) y su propio perfil de estilo. Un perfil de estilo elegido para el chat sigue teniendo prioridad. La Gallery guarda el nombre del modelo que dibujó la imagen. Una imagen sin imágenes de referencia se queda en el primer modelo.

Si no funcionó: una línea debajo del campo te avisa cuando el otro modelo no acepta imágenes de referencia. En ese caso, el primer modelo dibuja todas las imágenes, igual que cuando está elegida **This connection** (Esta conexión) o después de eliminar el otro modelo.

El ajuste no se aplica en estos casos:

- **Regenerate image** conserva el modelo que dibujó la imagen o usa el que elijas ahí.
- **Edit image** e **Inpaint image** usan el modelo que selecciones ahí.
- Con **Send avatar references** (Enviar referencias de avatar) desactivado, el prompt se escribe con las **Image prompting instructions** del primer modelo, aunque se envíe una hoja de personaje y dibuje el otro modelo.
- Algunos agentes descargados piden sus imágenes directamente, así que el primer modelo las dibuja todas.
- Se ignora el ajuste **Connection for pictures with references** que tenga el otro modelo.

<a id="queue-media-generation-requests"></a>

## Poner en cola las solicitudes de imágenes y video

El interruptor **Queue image and video requests** (Poner en cola las solicitudes de generación de medios) está en **Settings → Images & video → Overall generations** (Configuración → Imágenes y video → Generaciones generales). Está activado de forma predeterminada.

Cuando está activado, Marinara envía los trabajos de imagen a cada cuenta de imágenes de uno en uno, y los trabajos de video a cada cuenta de video de uno en uno, en colas separadas. Una imagen y un video para la misma cuenta pueden ejecutarse a la vez. Las colas se aplican a todas las funciones que solicitan imágenes o videos: el Illustrator, los trackers, los comandos, la Gallery, los recursos de Game y los agentes descargados como Slurp. Dos modelos con la misma dirección y la misma API key comparten una cola. Las cuentas distintas siguen ejecutándose al mismo tiempo. NovelAI recibe además una breve pausa entre trabajos y, cuando responde que está ocupado, Marinara espera y lo intenta dos veces más.

Mantenlo activado para los servicios que rechazan dos solicitudes a la vez. Desactívalo solo si tu servicio maneja muchas solicitudes a la vez y quieres velocidad.

## Guías relacionadas

- [Configuración del flujo de trabajo de ComfyUI](comfyui.md)
- [Agente Illustrator](illustrator-agent.md)
- [Perfiles de estilo de imagen](style-profiles.md)
- [Fondos de escena y la galería](scene-backgrounds.md)
- [Selfies](../conversation/selfies.md)
- [Proveedores de IA compatibles](../connections/providers-reference.md)
