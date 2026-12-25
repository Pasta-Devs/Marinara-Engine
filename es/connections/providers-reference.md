# Proveedores de IA compatibles

Esta página es una referencia de los principales servicios a los que Marinara Engine puede conectarse: dónde conseguir la API key (clave de API) de cada uno, su dirección predeterminada y sus particularidades. Para añadir una cuenta paso a paso, lee primero [Conectarse a un proveedor de IA](connecting-to-a-provider.md).

Eliges un servicio en la ventana **Add account** (Añadir cuenta), en la sección de lo que hace: **Chat**, **Images & video** (Imágenes y video), **Voice** (Voz) o **Decisions** (Decisiones). La ficha usa el nombre que se muestra abajo. La dirección es la dirección web a la que Marinara envía las solicitudes. Se llama **Address** (Dirección) en el editor de la cuenta y **Base URL** (URL base) en el editor del modelo. Marinara la rellena para los servicios conocidos. Cámbiala solo para un proxy o un servidor que ejecutes tú.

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

Un agregador es un servicio en el que una sola clave da acceso a modelos de muchas empresas. OpenRouter y NanoGPT son agregadores. Una pasarela es la misma idea para un proxy que ejecutas o alquilas.

## Notas sobre los servicios

### OpenAI

**OpenAI** ejecuta los modelos GPT. Para imágenes con DALL-E, añade **OpenAI** y elige modelos **Image** (Imagen) en la misma cuenta. Esto se aplica a los demás servicios que crean imágenes con la misma clave.

### Anthropic

**Anthropic** ejecuta los modelos Claude. El almacenamiento en caché de prompts (las instrucciones enviadas a la IA) permite que el servicio reutilice el inicio de tu prompt, lo que puede reducir el costo de los chats largos. Actívalo con **Enable prompt caching** (Activar caché de prompts) en el editor del modelo. **Anthropic** no ofrece embeddings (consulta [Embeddings](#embeddings)).

### Google Gemini y Google Vertex AI

**Google Gemini** ejecuta los modelos Gemini a través de Google AI Studio. Es la opción de Google más sencilla. En las dos opciones de Google, Marinara desactiva los filtros de seguridad ajustables de Google, salvo en cualquier categoría que configures tú en **Custom Parameters** (Parámetros personalizados). Las protecciones básicas de Google, como la seguridad infantil, se siguen aplicando.

**Google Vertex AI** ejecuta Gemini a través de un proyecto de Google Cloud y necesita más configuración. Edita la dirección y reemplaza `YOUR_PROJECT_ID` por el ID de tu proyecto. Cambia la región si no es `us-central1`. El campo **API key** acepta cualquiera de estas opciones, y Marinara detecta cuál pegaste:

1. Una clave JSON de cuenta de servicio (un archivo que te da Google Cloud y que nombra una cuenta de servicio).
2. Un token de acceso OAuth, por ejemplo de `gcloud auth print-access-token`.
3. Una API key de Vertex.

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

Cuando la propia OpenAI ejecuta GPT-5.6 o posteriores, el historial del chat se mantiene en caché. Cuando lo ejecuta Google Vertex, un mensaje nuevo solo lee de la caché el prompt del sistema, y solo un prompt que se vuelve a enviar sin cambios se lee completo. Otros servicios a los que OpenRouter envía GPT, como Azure y Amazon Bedrock, no se han probado. Para que OpenRouter pruebe primero con OpenAI, configura el **Proveedor preferido** del modelo como `openai`. Cuando OpenAI no puede aceptar una solicitud, OpenRouter aún puede enviarla a otro servicio, y ese mensaje vuelve a leer el historial del chat sin la caché.

La caché ahorra más cuando el inicio del prompt se mantiene igual entre mensajes. Consulta [Caché de prompts](../prompts/conditional-prompts.md#prompt-caching).

> **Nota:** Escribir en la caché cuesta más que la entrada normal, por ejemplo 1,25 veces para la caché de 5 minutos de Claude y 2 veces para la de 1 hora. Leer de ella cuesta mucho menos. Consulta la [guía de caché de prompts](https://openrouter.ai/docs/guides/best-practices/prompt-caching) de OpenRouter.

### NanoGPT

**NanoGPT** es un agregador sin lista de modelos integrada. Después de conectarte, el selector carga los modelos que tu cuenta puede usar. Lee el catálogo detallado de NanoGPT y marca qué modelos cubre tu suscripción:

| Etiqueta | Significado |
| --- | --- |
| `1x` en verde | Incluido en tu suscripción, a la tasa normal. |
| Un valor mayor, como `2x` | Incluido, pero cada token de entrada cuesta esa cantidad de tokens de tu cuota. |
| **Paid** (De pago) | No incluido. El uso se cobra de tu saldo de pago. |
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

**Z.AI** ofrece los modelos GLM (GLM 5.4, GLM 5.3, GLM 5.3 Flash y anteriores) a través de su propia API. Los modelos GLM 5.2, 5.3 y 5.4 aceptan el nivel de razonamiento **Maximum** (Máximo). La dirección predeterminada corresponde al endpoint de pago por uso. El Coding Plan de Z.AI usa otro endpoint, así que es posible que una clave del Coding Plan no funcione aquí.

GLM 5.4 solo está disponible en el GLM Coding Plan. Para usarlo, establece la **Address** de la cuenta en `https://api.z.ai/api/coding/paas/v4`. GLM 5.4 siempre razona, así que su **Reasoning Effort** (Esfuerzo de razonamiento) ofrece **Low**, **High** y **Max**, sin **Off**.

### DeepSeek

**DeepSeek** ofrece `deepseek-flash` y `deepseek-v4-pro`. DeepSeek razona de forma predeterminada. Su **Reasoning Effort** usa los niveles propios de DeepSeek, y **Off** (Desactivado) desactiva el razonamiento para esa solicitud. DeepSeek atiende una solicitud de nivel medio como High. El razonamiento aparece en la respuesta con la presentación habitual de los pensamientos.

Algunos parámetros no se aplican, así que el panel los omite: **Verbosity**, **Top K** y las penalizaciones están retirados y se ignoran. **Temperature** (Temperatura) y **Top P** forman un par, porque DeepSeek usa uno a la vez. Ves **Temperature** cuando el razonamiento está desactivado y **Top P** cuando está activado.

Conecta DeepSeek con su propia ficha, no apuntando **OpenAI** a la dirección de DeepSeek. El servicio OpenAI espera los modelos de OpenAI, así que oculta los controles de generación para un modelo de DeepSeek y no envía casi ninguno de tus ajustes.

### AI Horde

**AI Horde** es una red gratuita en la que voluntarios ejecutan modelos en sus propias computadoras. Su ficha configura una cuenta **OpenAI-compatible** (Compatible con OpenAI) con la dirección de AI Horde.

El campo **API key** empieza con la clave anónima `0000000000`, que funciona sin cuenta. Las solicitudes anónimas son las que más esperan en la cola. Una clave gratuita de `aihorde.net/register` espera menos, y ganas kudos (puntos de Horde que hacen avanzar tus solicitudes en la cola) cuando compartes tu propia computadora con la red.

La lista de modelos muestra los modelos que los voluntarios ejecutan en ese momento, así que cambia a menudo. La cola decide cuánto tarda una respuesta: unos segundos o varios minutos. Si se agota el tiempo de espera de una respuesta, prueba otro modelo o sube los límites de tiempo del servidor (consulta [Tiempos de espera](#timeouts)).

### BeaverNet

**BeaverNet** es una red comunitaria gratuita: quienes tienen tarjetas gráficas libres ejecutan modelos, y todos los demás los usan. Su ficha configura una cuenta **OpenAI-compatible** con la dirección de BeaverNet. Crea una clave gratuita en `net.beaverai.org/account`.

### OpenAI-compatible

**OpenAI-compatible** conecta un servidor o proxy que acepta el formato de solicitud de OpenAI, como Ollama, LM Studio o KoboldCpp. En la ventana **Add account** aparece como **OpenAI-compatible address** (Dirección compatible con OpenAI). La clave puede quedar vacía en la mayoría de los servidores locales. Tú introduces la dirección: la dirección `/v1` del servidor, o su dirección de chat completa que termine en `/chat/completions`. Consulta [Conectar un modelo local o autoalojado](local-self-hosted.md). Para el modelo pequeño que Marinara ejecuta por su cuenta, consulta [Configuración del modelo integrado](local-model.md).

## Imágenes y video

En **Images & video**, cada ficha tiene su propia dirección y su propia regla sobre si se necesita una clave. Las fichas son Stability AI, Together AI, NovelAI, Venice.ai, Atlas Cloud, fal.ai, SpicyAPI, Pollinations, Stable Horde, Seedance 2.0 y servidores locales: ComfyUI, SD Web UI (AUTOMATIC1111 / Forge), SwarmUI, RunPod Serverless (ComfyUI), Draw Things y Block Entropy. Draw Things, ComfyUI, SwarmUI, SD Web UI y RunPod llevan la etiqueta **Self-hosted** (Autoalojado).

Los modelos de imagen y video de OpenAI, OpenRouter, xAI, NanoGPT, Arli AI, Z.AI y Google vienen de tu cuenta de chat de ese servicio. Añade la cuenta de chat y luego elige en ella modelos **Image** o **Video**.

Consulta [Proveedores y configuración de generación de imágenes](../media/image-providers.md) y [Generación de video de escenas](../media/scene-video.md).

## Decisión

En **Decisions**, las fichas son **TypeSafe** (dirección predeterminada `https://api.typesafe.ai`), **Own decision server** (Servidor de decisiones propio) y **Built-in model (decisions)** (Modelo integrado: decisiones). El filtro de tipo **Decision** (Decisión) en **Add** (Añadir) enumera estas fichas y también **NanoGPT**, **OpenRouter** y **Google Gemini**, que tienen sus propios modelos de decisión. Consulta [Mediante NanoGPT](decision-models.md#through-nanogpt) y [Mediante OpenRouter o Google Gemini](decision-models.md#through-openrouter-or-google-gemini). Otros servicios de chat que usan el formato de chat de OpenAI también pueden hacer decisiones, pero solo con un modelo que devuelva log-probabilidades (puntuaciones para cada respuesta posible). Un modelo de decisión responde preguntas de sí o no sobre tu chat. Consulta [Modelos de decisión](decision-models.md).

## Audio

En **Voice**, un servicio de audio pronuncia las voces de los personajes y la narración. Elige una **Audio source** (Fuente de audio):

| Fuente | Qué es |
| --- | --- |
| ElevenLabs | Voces de personajes y narración. |
| OpenAI-compatible | OpenAI, o cualquier servidor que copie el formato de voz de OpenAI. Su dirección puede ser la URL de voz completa que termina en `/audio/speech`. |
| PocketTTS | Un servidor de voz gratuito que ejecutas en tu propia computadora. |
| xAI Voice | El servicio de voz de xAI. |

El filtro de tipo **Voice** en **Add** enumera **ElevenLabs**, **PocketTTS**, **Own speech server** (Servidor de voz propio), **Built-in model (TTS)** (Modelo integrado) cuando tu computadora puede ejecutarlo, y los servicios de chat cuya clave también sirve para la voz: OpenAI, xAI y NanoGPT. **Own speech server** es un servidor de voz compatible con OpenAI que ejecutas tú, como Kokoro o AllTalk, con una **Server address** (Dirección del servidor) y una clave opcional. Consulta [Tu propio servidor de voz](../media/tts-setup.md#your-own-speech-server).

Cada fuente rellena una dirección y un modelo predeterminados. **Default voice** (Voz predeterminada) es la voz que se usa cuando no hay nada más específico configurado, como una voz por personaje. **Request timeout (seconds)** (Tiempo de espera de la solicitud, en segundos) es cuánto espera Marinara por una línea hablada. Súbelo para un servidor de voz lento.

Para elegir la cuenta de voz predeterminada, haz clic en **Voice** (Voz) en la página **Jobs** (Tareas). Para leer mensajes en voz alta con una, elige su modelo para **Voice**. Consulta [Configuración de Text to Speech (TTS)](../media/tts-setup.md) y [Usar un modelo de voz de una cuenta](../media/tts-setup.md#use-a-voice-model-from-an-account).

<a id="music--sound-effects"></a>

## Música y efectos de sonido

Este tipo de cuenta genera música instrumental y efectos de sonido, por separado de la voz. Para añadir una, haz clic en **Music** (Música) en **Add account** y luego en **ElevenLabs**, **SunoAPI** u **Own music server** (Servidor de música propio). Consulta [Añadir una cuenta de música y efectos de sonido](connecting-to-a-provider.md#adding-a-music--sound-effects-account). Una actualización (consulta abajo) o una importación también pueden crear una. Editas una con **Edit model** (Editar modelo), donde eliges su servicio y activas **Music generation** (Generación de música), **Sound-effect generation** (Generación de efectos de sonido) o ambas. La configuración de Game pide una en **Music & Sound Effects account** (Cuenta de música y efectos de sonido), y su opción predeterminada es **Use the default Music & Sound Effects account** (Usar la cuenta predeterminada de música y efectos de sonido).

Los servicios:

- **ElevenLabs**: dirección predeterminada `https://api.elevenlabs.io`. Necesita una clave de ElevenLabs. La música y los efectos de sonido tienen campos de modelo separados.
- **SunoAPI**: dirección predeterminada `https://apibox.erweima.ai`. Necesita una clave de [sunoapi.org](https://sunoapi.org/) y una **SunoAPI music callback URL** (URL de callback de música de SunoAPI) HTTPS pública cuando la música está activada. Es el servicio propio de SunoAPI, no un inicio de sesión de una suscripción de Suno.
- **Custom compatible server** (Servidor compatible personalizado; **Own music server** en **Add account**): la dirección de tu servidor. Necesita una ruta explícita de endpoint de música o de efectos de sonido y un formato de solicitud compatible. Consulta los [contratos de audio compatibles](../media/tts-setup.md#game-music-and-sound-effects-on-a-compatible-audio-server).

Notas:

- SunoAPI necesita la dirección de callback aunque Marinara comprueba por su cuenta si la pista está lista. Tú proporcionas la dirección. Marinara no crea ninguna.
- Los prompts de estilo musical pueden tener hasta 1.000 caracteres. Los prompts de efectos de sonido pueden tener hasta 500.
- Cada solicitud puede costar dinero con tu proveedor. Consulta la [API de música](https://docs.sunoapi.org/suno-api/generate-music) y la [API de efectos de sonido](https://docs.sunoapi.org/suno-api/generate-sounds). Los efectos de sonido de SunoAPI no se han verificado con una cuenta de pago.

Al actualizar, cada cuenta de Audio con la generación activada obtiene una cuenta de Music & Sound Effects independiente. Los ajustes independientes antiguos de ElevenLabs para Game pueden crear la suya propia, así que puede que veas más de una. Las cuentas de voz y las asignaciones de voces no cambian, y los IDs de cuenta guardados en Game tampoco cambian. La generación solo funciona cuando la cuenta migrada correspondiente está disponible y tiene activada la opción de música o de efectos de sonido. De lo contrario, elige otra cuenta adecuada. Eliminar una cuenta migrada no la vuelve a crear al reiniciar. Los endpoints restaurados desde un perfil siguen sin estar disponibles hasta que los revises y los guardes localmente.

Activa el audio generado en cada juego, o activa **Sound effects** (Efectos de sonido) en los ajustes de comandos de Roleplay para usar `[sound: description]`. Gacha Forge tiene su propio ajuste de audio generativo. El audio incluido de Game sigue disponible cuando la generación está desactivada.

## Embeddings

Los embeddings convierten el texto en listas de números para que Marinara pueda encontrar texto relacionado. Hacen funcionar la búsqueda semántica de lorebooks (libros de trasfondo) y Memory Recall. La mayoría de los servicios de chat te permiten configurar un modelo de embeddings y una **Embedding endpoint URL** (URL del endpoint de embeddings) opcional en **More** (Más) → **Semantic search (embeddings)** dentro de **Edit model** (Editar modelo).

**Anthropic**, **Claude (Subscription)**, **OpenAI (ChatGPT)** y **Grok CLI (Subscription)** no pueden crear embeddings. Para esos, usa el menú desplegable **Embedding provider** (Proveedor de embeddings) para tomar prestada otra cuenta, como una compatible con OpenAI, **Google Gemini** o el **Built-in model** (Modelo integrado).

Para usar una sola fuente de embeddings en todas las cuentas que no tienen ajustes de embeddings propios, haz clic en **Embeddings** en la página **Jobs**. **Marinara's own search** (La búsqueda propia de Marinara) conserva el modelo de embeddings integrado. El modelo de embeddings propio de una cuenta o su **Embedding provider** siguen teniendo prioridad. Vuelve a vectorizar tus lorebooks y memorias después de cambiarlo. Consulta [Búsqueda semántica para lorebooks](../lorebooks/semantic-search.md).

<a id="built-in-embedding-model"></a>

### Modelo de embeddings integrado

Marinara puede ejecutar un modelo de embeddings en tu propia computadora, sin una cuenta. Abre **Conexiones**, ve a la pestaña **Built-in** (Integrado) y abre **Modelo integrado**. Desplázate hasta **Modelo integrado (embeddings)**, elige un modelo en **Modelo** y descárgalo. **Usar para embeddings** lo asigna a la tarea **Embeddings**.

| Modelo                                  | Descarga | Ideal para                         |
| -------------------------------------- | -------- | -------------------------------- |
| Qwen3-Embedding-0.6B (**Recomendado**) | 0,64 GB  | Los mejores resultados con texto, textos largos    |
| EmbeddingGemma-300M                    | 0,33 GB  | Computadoras más pequeñas, textos más cortos |
| Nemotron-3.5-Embed-1B                  | 2,06 GB  | Texto e imágenes                |

Nemotron-3.5-Embed-1B también lee imágenes. Al usarlo como modelo de **Embeddings**, [Recuperación de conocimiento](../agents/knowledge-sources.md#search-files-by-page) encuentra páginas de PDF por lo que muestran, [Emparejar recursos por su significado](../game/game-assets.md#match-assets-by-meaning) examina las imágenes de fondo, y la [reutilización de fondos](../media/illustrator-agent.md#check-pictures-with-a-decision-model) examina las imágenes de tu biblioteca. Necesita más memoria (unos 3,6 GB mientras funciona) y lee una imagen en unos 10 a 15 segundos en un procesador, más rápido en una tarjeta gráfica. Su descarga también incluye el programa llama.cpp más reciente que usan los modelos de decisión, si tu computadora aún no lo tiene. No admite polaco.

Cambiar de modelo es seguro: Marinara nunca mezcla vectores de dos modelos, sino que los vuelve a crear con el nuevo.

<a id="timeouts"></a>

## Tiempos de espera

Los modelos lentos pueden alcanzar los límites de tiempo del servidor para las respuestas del chat y las llamadas de agentes. Los ajustes del servidor para ellos están en [Configuración](../CONFIGURATION.md).

## Guías relacionadas

- [Conectarse a un proveedor de IA](connecting-to-a-provider.md)
- [Conexiones de suscripción de Claude, ChatGPT y Grok](subscription-clis.md)
- [Conectar un modelo local o autoalojado](local-self-hosted.md)
- [Proveedores y configuración de generación de imágenes](../media/image-providers.md)
- [Generación de video de escenas](../media/scene-video.md)
- [Modelos de decisión](decision-models.md)
- [Configuración de Text to Speech (TTS)](../media/tts-setup.md)
