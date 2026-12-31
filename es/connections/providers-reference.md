# Proveedores de IA compatibles

Esta página es una referencia de los principales servicios a los que Marinara Engine puede conectarse: dónde conseguir la API key (clave de API) de cada uno, su dirección predeterminada y sus particularidades. Para añadir una cuenta paso a paso, lee primero [Conectarse a un proveedor de IA](connecting-to-a-provider.md).

Eliges un servicio en la ventana **Add account** (Añadir cuenta). Es una sola lista: escribe en **Search providers** (Buscar proveedores), o haz clic en una ficha de tipo (**Text** (Texto), **Image** (Imagen), **Video**, **Voice** (Voz), **Decision** (Decisión) o **Music** (Música)) para mostrar solo los servicios que producen ese tipo. La ficha usa el nombre que se muestra abajo. La dirección es la dirección web a la que Marinara envía las solicitudes. Se llama **Address** (Dirección) en el editor de la cuenta y **Base URL** (URL base) en el editor del modelo. Marinara la rellena para los servicios conocidos. Cámbiala solo para un proxy o un servidor que ejecutes tú.

Los modelos cambian a menudo, así que esta página no los enumera. Después de conectarte, la lista de modelos se carga en el selector. Haz clic en **Refresh model list** (Actualizar la lista de modelos) en el selector para volver a cargarla.

## Servicios de chat

Estos servicios usan una API key, salvo los tres servicios de suscripción, que usan un inicio de sesión en tu computadora.

| Servicio | Dónde conseguir una clave |
| --- | --- |
| LinkAPI | `linkapi.ai` |
| OpenAI | `platform.openai.com/api-keys` |
| Anthropic | `console.anthropic.com/settings/keys` |
| Google Gemini | `aistudio.google.com/apikey` |
| Google Vertex AI | `cloud.google.com/vertex-ai/docs/authentication` (guía de credenciales) |
| Mistral | `console.mistral.ai/api-keys` |
| Cohere | `dashboard.cohere.com/api-keys` |
| OpenRouter | `openrouter.ai/keys` |
| NanoGPT | `nano-gpt.com/api` |
| xAI / Grok | `console.x.ai` |
| Arli AI | `www.arliai.com/account` |
| Z.AI | `z.ai/manage-apikey/apikey-list` |
| DeepSeek | `platform.deepseek.com/api_keys` |
| AI Horde | `aihorde.net/register` (opcional, consulta [AI Horde](#ai-horde)) |
| BeaverNet | `net.beaverai.org/account` |
| OpenAI-compatible, Claude (Subscription), OpenAI (ChatGPT), Grok CLI (Subscription) | No hay página de claves. Consulta las notas de abajo. |

Direcciones predeterminadas, que Marinara rellena por ti:

- LinkAPI: `https://linkapi.ai/v1` (una pasarela compatible con OpenAI con su propia clave)
- OpenAI: `https://api.openai.com/v1`
- Anthropic: `https://api.anthropic.com/v1`
- Google Gemini: `https://generativelanguage.googleapis.com/v1beta`
- Google Vertex AI: la dirección `https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1`
- Mistral: `https://api.mistral.ai/v1`
- Cohere: `https://api.cohere.ai/compatibility/v1`
- OpenRouter: `https://openrouter.ai/api/v1`
- NanoGPT: `https://nano-gpt.com/api/v1`
- xAI / Grok: `https://api.x.ai/v1`
- Arli AI: `https://api.arliai.com/v1`
- Z.AI: `https://api.z.ai/api/paas/v4`
- DeepSeek: `https://api.deepseek.com/v1`
- AI Horde: `https://oai.aihorde.net/v1`
- BeaverNet: `https://net.beaverai.org/v1`
- OpenAI-compatible y los servicios de suscripción: ninguna. Introduces una dirección, o no hace falta ninguna.

Todas las páginas de claves empiezan por `https://`.

Los tres servicios de suscripción ocultan los campos **API key** y de dirección. No ofrecen embeddings. Los pasos de instalación e inicio de sesión están en [Conexiones de suscripción de Claude, ChatGPT y Grok](subscription-clis.md), que también trata el uso del plan.

Un agregador es un servicio en el que una sola clave da acceso a modelos de muchas empresas. OpenRouter y NanoGPT son agregadores. Una pasarela es un proxy que ejecutas o alquilas y que funciona de la misma manera.

## Notas sobre los servicios

### OpenAI

**OpenAI** ejecuta los modelos GPT. Para imágenes con GPT Image, añade **OpenAI** y elige modelos **Image** (Imagen) en la misma cuenta. Esto se aplica a los demás servicios que crean imágenes con la misma clave.

### Anthropic

**Anthropic** ejecuta los modelos Claude. El almacenamiento en caché de prompts (las instrucciones enviadas a la IA) permite que el servicio reutilice el inicio de tu prompt, lo que puede reducir el costo de los chats largos. Actívalo con **Enable prompt caching** (Activar caché de prompts) en el editor del modelo. **Anthropic** no ofrece embeddings (consulta [Embeddings](#embeddings)).

### Google Gemini y Google Vertex AI

**Google Gemini** ejecuta los modelos Gemini a través de Google AI Studio. Es la opción de Google más sencilla. En las dos opciones de Google, Marinara desactiva los filtros de seguridad ajustables de Google, salvo en cualquier categoría que configures tú en **Custom parameters** (Parámetros personalizados). Las protecciones básicas de Google, como la seguridad infantil, se siguen aplicando.

**Google Vertex AI** ejecuta Gemini a través de un proyecto de Google Cloud y necesita más configuración. Edita la dirección y reemplaza `YOUR_PROJECT_ID` por el ID de tu proyecto. Cambia la región si no es `us-central1`. El campo **API key** acepta cualquiera de estas opciones, y Marinara detecta cuál pegaste:

1. Una clave JSON de cuenta de servicio (un archivo que te da Google Cloud y que nombra una cuenta de servicio).
2. Un token de acceso OAuth, por ejemplo de `gcloud auth print-access-token`.
3. Una API key de Vertex. Google no ofrece la lista de sus modelos con estas API keys, así que el selector de modelos muestra la lista propia de Marinara.

**Gemini 4 Argon**, **Gemini 4 Carbon** y **Gemini 4 Neon** solo se ejecutan en las ubicaciones `global`, `us` y `eu`, no en una sola región como `us-central1`, según una nota en el código de Marinara que sigue la documentación de Google. Para usar cualquiera de ellos, establece la dirección en `https://aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/global`. Con otra ubicación, Google devuelve un error y Marinara lo muestra.

### Cohere

**Cohere** usa su endpoint compatible con OpenAI. Si pegas una dirección más antigua de Cohere v2, Marinara la cambia por ti al endpoint de compatibilidad.

### OpenRouter

**OpenRouter** es un agregador con dos opciones extra en el editor del modelo:

- **Preferred provider** (Proveedor preferido) obliga a enrutar hacia un backend concreto con nombre. El nombre debe coincidir con el de la página de modelos de OpenRouter. Déjalo vacío para el enrutamiento automático.
- **Activar caché de prompts** marca las partes del prompt que el modelo puede reutilizar para tu siguiente mensaje, para que los chats largos cuesten menos. Empieza activado para cada modelo que agregues a una cuenta de OpenRouter. Lo que marca depende del modelo:

| Modelo | Qué se guarda en caché | Durante cuánto tiempo |
| --- | --- | --- |
| Claude | El prompt del sistema, el historial del chat hasta **Profundidad de caché** y el mensaje más reciente | 5 minutos, o 1 hora con **Caché de tokens extendida (1 hora)** |
| Qwen | El prompt del sistema y el historial del chat hasta **Profundidad de caché** | 5 minutos |
| Gemini | El prompt del sistema | 5 minutos |
| GPT-5.6 y posteriores | El prompt del sistema, el historial del chat hasta puntos fijos cada 10 mensajes, al menos **Profundidad de caché** mensajes atrás, y el mensaje más reciente | 30 minutos |
| GPT anteriores, DeepSeek, Grok, Kimi y otros | El servicio guarda en caché por su cuenta, con el interruptor activado o desactivado | Lo establece el servicio |

Marinara también pide a OpenRouter que mantenga cada chat en un mismo backend, para que la caché de tu último mensaje siga ahí. Esto también funciona con el interruptor desactivado. **Proveedor preferido** fija el backend en su lugar.

Cuando la propia OpenAI ejecuta GPT-5.6 o posteriores, el historial del chat se mantiene en caché. Cuando lo ejecuta Google Vertex, un mensaje nuevo solo lee de la caché el prompt del sistema. El prompt completo se lee de la caché solo cuando vuelves a enviar el mismo prompt sin cambios. Otros servicios a los que OpenRouter envía GPT, como Azure y Amazon Bedrock, no se han probado. Para que OpenRouter pruebe primero con OpenAI, configura el **Proveedor preferido** del modelo como `openai`. Cuando OpenAI no puede aceptar una solicitud, OpenRouter aún puede enviarla a otro servicio, y ese mensaje vuelve a leer el historial del chat sin la caché.

La caché ahorra más cuando el inicio del prompt se mantiene igual entre mensajes. Consulta [Ordenar las secciones para la caché de prompts](../prompts/presets.md#order-sections-for-prompt-caching).

> **Nota:** Escribir en la caché cuesta más que la entrada normal, por ejemplo 1,25 veces para la caché de 5 minutos de Claude y 2 veces para la de 1 hora. Leer de ella cuesta mucho menos. Consulta la [guía de caché de prompts](https://openrouter.ai/docs/guides/best-practices/prompt-caching) de OpenRouter.

### NanoGPT

**NanoGPT** es un agregador sin lista de modelos integrada. Después de conectarte, el selector carga los modelos que tu cuenta puede usar. Lee el catálogo detallado de NanoGPT y marca qué modelos cubre tu suscripción:

| Etiqueta | Significado |
| --- | --- |
| **Plan** | Incluido en tu suscripción, a la tasa normal. |
| Una tasa mayor, como **Plan ×2** | Incluido, pero cada token gasta tu cuota esa cantidad de veces. |
| **Paid** (De pago), o un precio | No incluido. El uso se cobra de tu saldo de pago. |
| Sin etiqueta | NanoGPT no tenía datos de suscripción para él. |

#### Uso de la suscripción

Con una suscripción a NanoGPT, la cuenta puede mostrar tu cuota en tiempo real.

1. Haz clic en **⋯** en la fila de la cuenta, elige **Edit account** (editar cuenta) y abre **Usage and balance** (uso y saldo).
2. Si las lecturas externas están desactivadas, haz clic en **Turn on** (activar). Para añadir una clave de administración, haz clic en **Add a usage-only key** (añadir una clave solo de uso), pégala y haz clic en **Show usage** (mostrar uso).
3. Activa **Show the usage meter on the card** (mostrar el medidor de uso en la tarjeta) y guarda.

El medidor muestra tus cuotas semanales y diarias de tokens de entrada, con lo que queda y cuándo se reinicia cada una, por ejemplo `42M remaining · resets in 4d`. Una cuota que NanoGPT no puede informar aparece como desconocida, no como sin usar. Una suscripción inactiva se indica expresamente en lugar de mostrarse llena. El botón de actualizar la vuelve a leer.

Dos credenciales pueden leer el uso:

- **Management key** (clave de administración; recomendada). Crea una en `https://nano-gpt.com/settings#management-api-tokens` solo para lecturas de uso. Lee las cuotas, pero no puede ejecutar modelos ni gastar tu saldo. Marinara la guarda cifrada y la envía únicamente al endpoint de administración de NanoGPT.
- **Tu API key**, que se usa cuando no hay ninguna clave de administración guardada. Funciona, pero la lectura de la cuota usa entonces una clave que puede gastar tu saldo.

El mismo medidor aparece debajo de la barra de contexto en el selector de conexión de un chat y en los ajustes de **Connection** (conexión) del chat. Solo aparece cuando el modelo del chat es de NanoGPT y tiene el medidor activado, y no con **Shuffle** (aleatorio).

### xAI / Grok

**xAI / Grok** ejecuta los modelos Grok. Grok 4.6 y 4.7 tienen una ventana de contexto de 500.000 tokens y razonamiento hasta **Extra high** (Muy alto). Admiten las herramientas del chat, incluida **Web Search** (Búsqueda web), para que los resultados de búsqueda puedan incorporarse a la respuesta final.

### Arli AI

**Arli AI** es un servicio de chat alojado sin lista de modelos integrada. Después de conectarte, el selector carga sus modelos. Para imágenes de Arli AI, añade **Arli AI** y elige modelos **Image** en la misma cuenta.

### Z.AI

**Z.AI** ofrece los modelos GLM (GLM 5.4, GLM 5.3, GLM 5.3 Flash y anteriores) a través de su propia API. Los modelos GLM 5.2, 5.3 y 5.4 aceptan el nivel de razonamiento **Max** (Máximo). La dirección predeterminada corresponde al endpoint de pago por uso. El Coding Plan de Z.AI usa otro endpoint, así que es posible que una clave del Coding Plan no funcione aquí.

Para usar una clave del GLM Coding Plan, establece la **Address** de la cuenta en `https://api.z.ai/api/coding/paas/v4`.

GLM 5.3 y GLM 5.4 siempre razonan, así que Marinara envía su **Reasoning effort** (Esfuerzo de razonamiento) como **Low** (Bajo), **High** (Alto) o **Max**, nunca **Off** (Desactivado).

### DeepSeek

**DeepSeek** ofrece `deepseek-flash` y `deepseek-v4-pro`. DeepSeek razona de forma predeterminada. Su **Reasoning effort** usa los niveles propios de DeepSeek, y **Off** (Desactivado) desactiva el razonamiento para esa solicitud. DeepSeek trata una solicitud con nivel **Medio** como **Alto**. El razonamiento aparece en la respuesta con la presentación habitual de los pensamientos.

Algunos parámetros no se aplican, así que el panel los omite: **Verbosity**, **Top K** y las penalizaciones están retirados y se ignoran. Ves **Temperature** (Temperatura) solo cuando el razonamiento está desactivado. Ves **Top P** con `deepseek-v4-pro` cuando el razonamiento está desactivado, y con `deepseek-flash` cuando está activado.

Conecta DeepSeek con su propia ficha, no apuntando **OpenAI** a la dirección de DeepSeek. El servicio OpenAI espera los modelos de OpenAI, así que oculta los controles de generación para un modelo de DeepSeek y no envía casi ninguno de tus ajustes.

DeepSeek cobra la mitad del precio fuera de sus horas pico. Para ver qué precio se aplica ahora y cuándo cambia, haz clic en **⋯** en la fila de la cuenta, elige **Edit account** y mira en **Usage and balance**. Cuando Marinara muestra un precio junto a un modelo de DeepSeek, es el que se aplica ahora.

### AI Horde

**AI Horde** es una red gratuita en la que voluntarios ejecutan modelos en sus propias computadoras. Su ficha configura una cuenta **OpenAI-compatible** (Compatible con OpenAI) con la dirección de AI Horde.

El campo **API key** empieza con la clave anónima `0000000000`, que funciona sin cuenta. Las solicitudes anónimas son las que más esperan en la cola. Una clave gratuita de `aihorde.net/register` espera menos, y ganas kudos (puntos de Horde que hacen avanzar tus solicitudes en la cola) cuando compartes tu propia computadora con la red.

Sin kudos, AI Horde también limita lo largos que pueden ser una respuesta y un prompt (todo lo que Marinara envía con tu mensaje). Los límites bajan cuando la red está saturada. En ese caso, Marinara vuelve a pedirla por sí sola: una respuesta más corta y, si el prompt es demasiado largo, sin los mensajes más antiguos.

La lista de modelos muestra los modelos que los voluntarios ejecutan en ese momento, así que cambia a menudo. La cola decide cuánto tarda una respuesta: unos segundos o varios minutos. Si se agota el tiempo de espera de una respuesta, prueba otro modelo o sube los límites de tiempo del servidor (consulta [Tiempos de espera](#timeouts)).

### BeaverNet

**BeaverNet** es una red comunitaria gratuita: quienes tienen tarjetas gráficas libres ejecutan modelos, y todos los demás los usan. Su ficha configura una cuenta **OpenAI-compatible** con la dirección de BeaverNet. Crea una clave gratuita en `net.beaverai.org/account`.

### OpenAI-compatible

**OpenAI-compatible** conecta un servidor o proxy que acepta el formato de solicitud de OpenAI, como Ollama, LM Studio o KoboldCpp. En la ventana **Add account** aparece como **OpenAI-compatible address** (Dirección compatible con OpenAI). La clave puede quedar vacía en la mayoría de los servidores locales. Tú introduces la dirección: la dirección `/v1` del servidor, o su dirección de chat completa que termine en `/chat/completions`. Consulta [Conectar un modelo local o autoalojado](local-self-hosted.md). Para el modelo pequeño que Marinara ejecuta por su cuenta, consulta [Configuración del modelo integrado](local-model.md).

## Imágenes y video

En **Add account**, haz clic en **Image** o **Video** para ver estas fichas. Cada una tiene su propia dirección y su propia regla sobre si se necesita una clave. Las fichas son NovelAI, Venice.ai, Atlas Cloud, fal.ai, SpicyAPI, Pollinations, Stable Horde, Seedance 2.0, Kling, Block Entropy y servidores que ejecutas tú: ComfyUI, SD Web UI (AUTOMATIC1111 / Forge), SwarmUI, RunPod Serverless (ComfyUI), y Draw Things. Draw Things, ComfyUI, SwarmUI, SD Web UI y RunPod llevan la etiqueta **Self-hosted** (Autoalojado).

Los modelos de imagen y video de OpenAI, OpenRouter, xAI, NanoGPT, Arli AI, Z.AI y Google vienen de tu cuenta de chat de ese servicio. Añade la cuenta de chat y luego elige en ella modelos **Image** o **Video**.

**Kling** necesita una API key de [kling.ai/dev/api-key](https://kling.ai/dev/api-key) y unidades de prepago. Una suscripción a la app de Kling no las incluye. Consulta [Modelos de Kling](../media/scene-video.md#kling-models).

Consulta [Proveedores y configuración de generación de imágenes](../media/image-providers.md) y [Generación de video de escenas](../media/scene-video.md).

## Decisión

La ficha de tipo **Decision** en **Add account** enumera **TypeSafe** (dirección predeterminada `https://api.typesafe.ai`), **Own decision server** (Servidor de decisiones propio) y **NanoGPT**, **OpenRouter** y **Google Gemini**, que tienen sus propios modelos de decisión. Consulta [Mediante NanoGPT](decision-models.md#through-nanogpt) y [Mediante OpenRouter o Google Gemini](decision-models.md#through-openrouter-or-google-gemini). Otros servicios de chat que usan el formato de chat de OpenAI también pueden hacer decisiones, pero solo con un modelo que devuelva log-probabilidades (puntuaciones para cada respuesta posible). Un modelo de decisión responde preguntas de sí o no sobre tu chat. Consulta [Modelos de decisión](decision-models.md).

## Audio

Un servicio de audio pronuncia las voces de los personajes y la narración. Haz clic en **Voice** en **Add account** para ver estos servicios. **Audio source** (Fuente de audio), en **Edit model** (Editar modelo), indica el que añadiste:

| Fuente | Qué es |
| --- | --- |
| ElevenLabs | Voces de personajes y narración. |
| OpenAI-compatible | Cualquier servidor que copie el formato de voz de OpenAI, además de OpenRouter, Mistral y NanoGPT. Su dirección puede ser la URL de voz completa que termina en `/audio/speech`. |
| PocketTTS | Un servidor de voz gratuito que ejecutas en tu propia computadora. |
| xAI Voice | El servicio de voz de xAI. |

El filtro de tipo **Voice** en **Add** enumera **ElevenLabs**, **PocketTTS**, **Own speech server** (Servidor de voz propio), **Built-in model (TTS)** (Modelo integrado) cuando tu computadora puede ejecutarlo, y los servicios de chat cuya clave también sirve para la voz: OpenRouter, Mistral, xAI y NanoGPT. OpenAI no está entre ellos, porque [retira sus modelos de voz](../media/tts-setup.md#set-the-address-key-and-model) el 6 de enero de 2027. **Own speech server** es un servidor de voz compatible con OpenAI que ejecutas tú, como Kokoro o AllTalk, con una **Server address** (Dirección del servidor) y una clave opcional. Consulta [Tu propio servidor de voz](../media/tts-setup.md#your-own-speech-server).

Cada fuente rellena una dirección y un modelo predeterminados. **Default voice** (Voz predeterminada) es la voz que se usa cuando no hay nada más específico configurado, como una voz por personaje. **Request timeout (seconds)** (Tiempo de espera de la solicitud, en segundos) es cuánto espera Marinara por una línea hablada. Súbelo para un servidor de voz lento.

Para elegir la cuenta de voz predeterminada, haz clic en **Voice** (Voz) en la pestaña **Jobs** (Tareas). Para leer mensajes en voz alta con una, elige su modelo para **Voice**. Consulta [Configuración de Text to speech (TTS)](../media/tts-setup.md) y [Usar un modelo de voz de una cuenta](../media/tts-setup.md#use-a-voice-model-from-an-account).

<a id="music--sound-effects"></a>

## Música y efectos de sonido

Este tipo de cuenta genera música instrumental y efectos de sonido, por separado de la voz. Para añadir una, haz clic en **Music** (Música) en **Add account** y luego en **ElevenLabs**, **SunoAPI** u **Own music server** (Servidor de música propio). Consulta [Añadir una cuenta de música y efectos de sonido](connecting-to-a-provider.md#adding-a-music--sound-effects-account). Una actualización (consulta abajo) o una importación también pueden crear una. Editas una con **Edit model**, donde eliges su servicio y activas **Music generation** (Generación de música), **Sound-effect generation** (Generación de efectos de sonido) o ambas. La configuración de Game pide una en **Music & sound effects account** (Cuenta de música y efectos de sonido), y su opción predeterminada es **Use the default music & sound effects account** (Usar la cuenta predeterminada de música y efectos de sonido).

Los servicios:

- **ElevenLabs**: dirección predeterminada `https://api.elevenlabs.io`. Necesita una clave de ElevenLabs. La música y los efectos de sonido tienen campos de modelo separados. ElevenLabs elimina `music_v1` el 31 de enero de 2027 y `eleven_text_to_sound_v2` el 1 de marzo de 2027. Si tu cuenta todavía indica uno de ellos, Marinara pide `music_v2_5` o `eleven_text_to_sound_v3` en su lugar y conserva las pistas que ya tienes.
- **SunoAPI**: dirección predeterminada `https://apibox.erweima.ai`. Necesita una clave de [sunoapi.org](https://sunoapi.org/) y una **SunoAPI music callback URL** (URL de callback de música de SunoAPI) HTTPS pública cuando la música está activada. Es el servicio propio de SunoAPI, no un inicio de sesión de una suscripción de Suno.
- **Custom compatible server** (Servidor compatible personalizado; **Own music server** en **Add account**): la dirección de tu servidor. Necesita una ruta explícita de endpoint de música o de efectos de sonido y un formato de solicitud compatible. Consulta los [contratos de audio compatibles](../media/music.md#game-music-and-sound-effects-on-a-compatible-audio-server).

Notas:

- SunoAPI necesita la dirección de callback aunque Marinara comprueba por su cuenta si la pista está lista. Tú proporcionas la dirección. Marinara no crea ninguna.
- Los prompts de estilo musical pueden tener hasta 1.000 caracteres. Los prompts de efectos de sonido pueden tener hasta 500.
- Cada solicitud puede costar dinero con tu proveedor. Consulta la [API de música](https://docs.sunoapi.org/suno-api/generate-music) y la [API de efectos de sonido](https://docs.sunoapi.org/suno-api/generate-sounds). Los efectos de sonido de SunoAPI no se han verificado con una cuenta de pago.

Una actualización desde una versión sin este tipo de cuenta puede crear cuentas de Music & sound effects a partir de tus cuentas de Audio. Consulta [Tus datos y las descargas opcionales](../UPGRADING.md#your-data-and-optional-downloads).

Activa el audio generado en cada juego, o activa **Sound cues** (Señales de sonido) en los ajustes de comandos de Roleplay para usar `[sound: description="..."]`. Gacha Forge tiene su propio ajuste de audio generativo. El audio incluido de Game sigue disponible cuando la generación está desactivada.

## Embeddings

Los embeddings convierten el texto en listas de números para que Marinara pueda encontrar texto relacionado. Hacen funcionar la búsqueda semántica de lorebooks (libros de trasfondo) y Memory recall. La mayoría de los servicios de chat te permiten configurar un modelo de embeddings y una **Embedding endpoint URL** (URL del endpoint de embeddings) opcional en **More** (Más) → **Semantic search (embeddings)** dentro de **Edit model**.

**Anthropic**, **Claude (Subscription)**, **OpenAI (ChatGPT)** y **Grok CLI (Subscription)** no pueden crear embeddings. Para esos, usa el menú desplegable **Embedding provider** (Proveedor de embeddings) para tomar prestada otra cuenta, como una compatible con OpenAI, **Google Gemini** o el **Built-in model** (Modelo integrado).

Para usar una sola fuente de embeddings en todas las cuentas que no tienen ajustes de embeddings propios, haz clic en **Embeddings** en la pestaña **Jobs**. **Marinara's own search** (La búsqueda propia de Marinara) conserva el modelo de embeddings integrado. El modelo de embeddings propio de una cuenta o su **Embedding provider** siguen teniendo prioridad. Vuelve a vectorizar tus lorebooks y memorias después de cambiarlo. Consulta [Búsqueda semántica para lorebooks](../lorebooks/semantic-search.md).

<a id="built-in-embedding-model"></a>

### Modelo de embeddings integrado

Marinara también puede ejecutar un modelo de embeddings en tu propia computadora, sin una cuenta: **Built-in model (embeddings)** (Modelo integrado: embeddings), en la pestaña **Built-in** (Integrado). Consulta [Usar el modelo de embeddings integrado](local-model.md#use-the-built-in-embedding-model) para ver los modelos que ofrece y cómo descargar uno.

<a id="timeouts"></a>

## Tiempos de espera

Los modelos lentos pueden alcanzar los límites de tiempo del servidor para las respuestas del chat y las llamadas de agentes. Para aumentarlos, abre **Settings → Advanced → Request timeouts** (Configuración → Avanzado → Tiempos de espera de las solicitudes). Consulta [Configuración](../CONFIGURATION.md#timeouts).

## Guías relacionadas

- [Conectarse a un proveedor de IA](connecting-to-a-provider.md)
- [Conexiones de suscripción de Claude, ChatGPT y Grok](subscription-clis.md)
- [Conectar un modelo local o autoalojado](local-self-hosted.md)
- [Proveedores y configuración de generación de imágenes](../media/image-providers.md)
- [Generación de video de escenas](../media/scene-video.md)
- [Modelos de decisión](decision-models.md)
- [Configuración de Text to speech (TTS)](../media/tts-setup.md)
