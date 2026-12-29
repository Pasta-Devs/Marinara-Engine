# Music DJ: Spotify, YouTube y música local

**Music DJ** reproduce música de fondo acorde con tu escena. Esta guía muestra cómo conectar Spotify, YouTube o tus propios archivos de audio, usar el reproductor de música y usar música en Game mode y Conversation.

Music DJ reproduce canciones que ya existen. Para que Marinara componga música y efectos de sonido nuevos, consulta [Generar música y efectos de sonido](#generate-music-and-sound-effects).

## Qué es Music DJ

**Music DJ** es un agente descargable opcional. Un agente es un ayudante que se ejecuta en segundo plano dentro de un chat. Después de cada respuesta, puede leer el ambiente de la escena y reproducir música acorde.

Antes de empezar: abre **Agents** (Agentes), elige **Agent organizer** (Organizador de agentes) e instala **Music DJ**. Queda desactivado tras la instalación. Actívalo para un chat como cualquier otro agente. Funciona en chats de Roleplay, en Game mode mediante un interruptor aparte ([Music DJ en Game mode](#music-dj-in-game-mode)) y en Conversation mediante el comando **Music** ([El comando Music de Conversation](#the-conversation-music-command)).

Reproduce desde tres fuentes. El agente opcional **Procedural Music** añade una cuarta, **Procedural**, que compone su propia música.

| Fuente | Cuenta necesaria | Costo | Ideal para |
| --- | --- | --- | --- |
| **Spotify** | Tu propia cuenta de Spotify, y Spotify Premium para reproducir | Gratis configurar, Premium para reproducir | Canciones reales y con nombre en tus propios dispositivos |
| **YouTube** | Una API key (clave de API) gratuita de Google | Gratis | Reproducción sin inicio de sesión y sin Premium |
| **Custom** (Personalizada) | Ninguna | Gratis | Tus propios archivos de audio |

La fuente activa aparece como un pequeño **Music player** (Reproductor de música) fijado en la barra superior. En teléfonos y ventanas estrechas se convierte en un pequeño widget redondo flotante que puedes arrastrar.

Music DJ se configura en un único lugar compartido. Abre el panel lateral **Agents** de la derecha y luego **Music DJ**. También puedes hacer clic en el icono de engranaje del minirreproductor, cuyo tooltip (texto de ayuda) dice **Music DJ setup**.

### Elegir una fuente de música

En el editor de **Music DJ**, el campo **Music player** tiene un botón para cada fuente: **Spotify**, **YouTube** y **Custom**. Una línea debajo muestra qué reproductor está activo, por ejemplo "Visible player: Spotify. Saved provider: Spotify." Esta elección se comparte en toda la app; no se guarda por chat. La carpeta desde la que reproduce **Custom** puede ser distinta para cada chat o personaje: consulta [Usar una carpeta distinta para un chat o personaje](#use-a-different-folder-for-a-chat-or-character).

## Configurar Spotify

Spotify usa tu propia app de desarrollador de Spotify, que es gratuita. Solo pegas un **Spotify Client ID**. No hay client secret.

1. En el editor de **Music DJ**, busca **Spotify connection** (Conexión de Spotify).
2. Abre el **Spotify Developer Dashboard** desde el enlace que se muestra en la app.
3. Crea una app nueva y elige "Web API".
4. En las Redirect URIs de la app, agrega la dirección de redirección exacta que Marinara muestra en el paso 3 del cuadro de configuración dentro de la app. Una dirección de redirección es adonde te envía Spotify después de iniciar sesión.
5. Copia el **Client ID** y pégalo en **Spotify Client ID**.
6. Guarda el agente y luego haz clic en **Connect Spotify account** (Conectar la cuenta de Spotify).

Se abre una ventana de inicio de sesión y permisos de Spotify. Después de aprobar, muestra una breve página de confirmación y se cierra. Marinara muestra una etiqueta verde **Connected to Spotify**. **Disconnect** (Desconectar) elimina la conexión guardada.

> **Nota:** Spotify Premium (el plan de pago) es necesario para reproducir, pausar, saltar y controlar el volumen. Una cuenta gratuita puede conectarse. Los tokens se renuevan automáticamente.

Si no funcionó: en otra máquina la ventana de inicio de sesión puede fallar (consulta más abajo). Si no es el caso, comprueba que la dirección de redirección coincida exactamente.

### Dispositivos de Spotify

Spotify reproduce a través de un dispositivo, como tu teléfono, la app de escritorio de Spotify o un reproductor dentro de la app.

- En escritorio, haz clic en el icono de laptop del minirreproductor (**Enable Marinara player** o **Use Marinara player**) para convertir la pestaña del navegador en un dispositivo de Spotify llamado "Marinara Engine". El streaming en la pestaña necesita Premium.
- En móvil, el reproductor prefiere el propio dispositivo de Spotify de tu teléfono, así que la música suena en el teléfono y no en una pestaña en segundo plano.
- Si un dispositivo no permite el volumen remoto, el control deslizante se reemplaza por **Use device volume** (Usar el volumen del dispositivo). Usa los propios botones de volumen del dispositivo.

### Spotify en otra máquina

Spotify solo acepta direcciones de redirección seguras `https://` o la dirección de loopback `http://127.0.0.1` (la misma computadora). Si Marinara se ejecuta en otra máquina por `http` sin cifrar, la ventana de inicio de sesión puede fallar. Hay dos soluciones:

- Mientras te conectas, abre "Browser couldn't reach the callback?" debajo de **Connect Spotify account**. Copia la dirección completa de la ventana que falló, pégala en el cuadro y haz clic en **Complete connection** (Completar la conexión).
- O define una dirección de redirección fija como variable de entorno (un ajuste del servidor que se lee al arrancar):

```text
SPOTIFY_REDIRECT_URI=https://your-address/api/spotify/callback
```

Consulta la [Referencia de configuración del servidor](../CONFIGURATION.md).

### Elegir de dónde toma Spotify las canciones (Roleplay)

Cuando Music DJ se ejecuta en un chat de Roleplay, su tarjeta tiene una lista **Spotify source** (Fuente de Spotify).

- **Liked Songs**: elige primero entre tus pistas guardadas.
- **Playlist**: mantente dentro de una sola lista de reproducción, elegida en la lista **Playlist**.
- **Artist**: busca en torno a un artista, escrito en el campo **Artist**.
- **Any Spotify**: deja que el DJ use la búsqueda de Spotify cuando una búsqueda encaje con la escena.

<a id="set-up-youtube"></a>

## Configurar YouTube

El modo YouTube necesita una API key gratuita de YouTube Data. Una API key es un código secreto que permite a Marinara usar un servicio en tu nombre. No hace falta iniciar sesión en YouTube ni tener Premium.

1. En el editor de **Music DJ**, busca **YouTube connection** (Conexión de YouTube).
2. Abre la **Google Cloud Console** desde el enlace de la app y crea o elige un proyecto.
3. Activa la **YouTube Data API v3**.
4. Ve a Credentials, Create credentials, API key.
5. Pega la clave en **YouTube Data API key**.
6. Haz clic en **Save key** (Guardar clave). El botón pasa a decir **Update key** (Actualizar clave) y aparece una etiqueta verde "API key configured". **Remove** (Quitar) elimina la clave.

Deja la clave sin restricciones, o restríngela solo por API a YouTube Data API v3. No la restrinjas por HTTP referrer. La búsqueda se ejecuta en el servidor, así que un límite por referrer la bloquearía. La app dice que la cuota gratuita (unas 100 búsquedas al día) basta de sobra para un DJ personal. Esa cifra proviene del texto de la app y puede cambiar. Tu clave permanece en el servidor, cifrada.

## Usar tus propios archivos de música

El modo Custom reproduce archivos de audio desde la máquina que ejecuta Marinara. Los tipos admitidos son `.mp3`, `.ogg`, `.wav`, `.flac`, `.m4a`, `.aac` y `.webm`.

En el editor de **Music DJ**, busca **Custom music library** (Biblioteca de música personalizada). Tiene un interruptor, **Use game assets music folder**.

- **Activado**: el modo Custom lee el audio que subiste a Game assets, la biblioteca de recursos de Marinara para Game mode. Usa **Game assets music folder** para elegir una carpeta. Escribe `music` para toda la biblioteca o una subcarpeta como `music/combat`. **Open folder** (Abrir carpeta) la abre en la máquina del servidor.
- **Desactivado**: el modo Custom lee una carpeta en el dispositivo del servidor. Usa **Select folder** (Seleccionar carpeta) para abrir un selector en la máquina del servidor, o pega la ruta en **Default music folder on this device** (Carpeta de música predeterminada en este dispositivo). Todos los chats sin carpeta propia usan esta carpeta predeterminada.

Reproducir desde una carpeta fuera de Game assets requiere acceso local en el servidor. Guardar una ruta de carpeta escrita a mano requiere el mismo acceso que el selector de carpetas. Desde otro dispositivo sin inicio de sesión ni secreto de administrador, ambas cosas pueden quedar bloqueadas. Consulta [Acceso remoto: inicio de sesión y lista de IP permitidas](../REMOTE_ACCESS.md).

<a id="use-a-different-folder-for-a-chat-or-character"></a>

### Usar una carpeta distinta para un chat o personaje

Un chat o un personaje puede tener su propia carpeta de música, para que cada historia suene con su propia banda sonora. La música de la carpeta de un personaje suena en todos los chats donde ese personaje es el único personaje.

1. Abre el chat y luego **Chat settings** (Ajustes del chat).
2. En los ajustes de **Music DJ**, con el reproductor **Custom** seleccionado, abre **Apply to** (Aplicar a) y elige dónde se guarda la carpeta.
3. Haz clic en **Choose folder** (Elegir carpeta), o pega la ruta en **Music folder on this device** (Carpeta de música en este dispositivo).

| Apply to | Qué chats usan la carpeta |
| --- | --- |
| **This chat** (Este chat) | Solo este chat. Una rama empieza con la misma carpeta y puede cambiarla. |
| El nombre del personaje | Todos los chats donde ese personaje es el único personaje. Solo aparece en un chat con un único personaje. |
| **All chats (default)** (Todos los chats: predeterminado) | Todos los chats sin carpeta propia. Es la carpeta predeterminada del editor de **Music DJ**. |

Music DJ usa la primera carpeta que encuentra: la de este chat, luego la del personaje y luego la predeterminada. Un chat grupal nunca usa la carpeta de un personaje. Music DJ reproduce desde la carpeta de un chat o de un personaje incluso cuando la fuente predeterminada es Game assets.

Mientras un chat reproduce música de Game assets (no tiene una carpeta propia en este dispositivo), **This chat** también muestra el campo **Game assets music folder**. Escribe una subcarpeta de Game assets, como `music/combat`, para reproducir esa subcarpeta solo en este chat. Deja el campo vacío para usar la predeterminada.

**In use:** muestra la carpeta de la que este chat reproduce música y de dónde viene: **This chat**, **From** y el nombre del personaje, o **Default**.

- **Use default** (Usar la predeterminada) quita la carpeta de este chat. El chat pasa entonces a usar la carpeta del personaje o la predeterminada.
- **Unlink from** (Desvincular de) seguido del nombre del personaje quita la carpeta del personaje de todos los chats.

La misma opción **Apply to** aparece cuando agregas Music DJ a un chat. La carpeta propia de un chat queda fuera de las exportaciones de chats, los perfiles de ajustes y los archivos de **Export profile** (Exportar perfil). Las exportaciones de agentes dejan fuera la carpeta predeterminada y las de los personajes. Cada ruta apunta a archivos de este servidor, así que la ruta no funcionaría en otro servidor.

## Usar el reproductor de música

El **Music player** es una etiqueta en la barra superior en escritorio y un widget arrastrable en móvil. Para mostrarlo u ocultarlo, abre **Settings → General → App behavior** (Configuración → General → Comportamiento de la app) y activa o desactiva **Music player**. Está activado de forma predeterminada. Hasta que se instala Music DJ o Procedural Music, el interruptor queda desactivado y el reproductor, oculto.

En un perfil nuevo, la fuente empieza como **YouTube**. Cámbiala con el interruptor de fuente redondo del reproductor (tooltip "Switch to ... player"), los botones **Music player** del editor o los ajustes de **Music DJ** de un chat.

El reproductor muestra la carátula o miniatura de la pista, el título y el artista o canal. Los controles dependen de la fuente.

- **Spotify**: aleatorio, **Previous**, reproducir o pausar, **Next**, repetir, volumen con silencio, **DJ**, el botón de laptop **Marinara player** y el engranaje **Music DJ setup**. Cuando Spotify no está conectado, el reproductor dice "Spotify not connected". Haz clic en el engranaje para conectarlo.
- **YouTube**: reproducir o pausar, una flecha que abre un pequeño panel de video 16:9, **Stop** y volumen con silencio.
- **Custom**: reproducir o pausar, **Stop** y volumen con silencio.

Si la app de Android o de iPhone ejecuta Marinara en el propio dispositivo, YouTube solo suena mientras ves su reproductor. El reproductor se abre debajo de la barra superior con la primera canción. Se pausa cuando algo lo tapa, cuando sales de la app o cuando haces clic en **Pause and hide video** (Pausar y ocultar el video), y sigue cuando vuelves a verlo. El reproductor de la app de iPhone no tiene control de volumen, porque iOS no deja que la app cambie el volumen de YouTube. Usa los botones de volumen de tu iPhone o iPad.

## DJ Mari: creador de listas de reproducción con IA

El botón **DJ** del minirreproductor de Spotify ("DJ Mari composes a playlist for you!") crea una lista de reproducción temática. DJ Mari pide a tu modelo de IA conectado que la cree a partir de tu persona, tu personaje más usado y los chats recientes de todas las conversaciones. Agrega las canciones coincidentes a una nueva lista de reproducción de Spotify llamada "DJ Mari" más la fecha de hoy, y empieza a reproducir la lista.

DJ Mari necesita dos cosas.

- Un modelo asignado al agente **Music DJ**. Sin él verás "Configure a model connection on the Music DJ agent before using DJ Mari." Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).
- Al menos 25 canciones coincidentes de Spotify. DJ Mari elige hasta 50 canciones. Si hay menos de 25 coincidencias, DJ Mari te pide que agregues más Liked Songs y lo intentes de nuevo.

Si tiene éxito, verás "DJ Mari playlist is ready" con un botón **Open playlist** (Abrir la lista de reproducción).

<a id="music-dj-in-game-mode"></a>

## Music DJ en Game mode

Game mode tiene su propia música de fondo desde Game assets. Para usar Music DJ en su lugar, activa el interruptor **Music DJ** en la configuración de Game ("Use the Music DJ for this game instead of local music assets"). Está desactivado de forma predeterminada. La configuración de Game solo pide la **Music source** (Fuente de música) de Spotify. Las mismas opciones **Spotify**, **YouTube** y **Custom** y los mismos campos que en Roleplay están en los **Chat settings** del juego, en la tarjeta **Music DJ**.

Con Spotify, después de cada escena el servidor crea una lista corta de canciones candidatas reales de tu fuente elegida, y la IA elige una canción de esa lista. Esto evita que la IA invente una canción. Game mode reproduce una canción en bucle a la vez. Para obtener una selección nueva para la escena actual, abre **Game controls** (Controles del juego) y elige **Retry Music DJ** (Reintentar Music DJ). Consulta [Los controles del juego](../game/getting-started.md#the-games-controls).

<a id="the-conversation-music-command"></a>

## El comando Music de Conversation

En Conversation no puedes agregar Music DJ como agente. En su lugar, los personajes reproducen canciones con el comando **Music**.

1. Abre la sección **Commands** (Comandos) del chat y activa el interruptor maestro **Commands**.
2. Activa **Music** ("Let characters play songs through the active music player").

Entonces un personaje puede nombrar una canción para Spotify, o describir una pista para YouTube, y Marinara la reproduce a través de la fuente activa. Music DJ debe estar instalado, pero no hace falta activarlo en ningún chat. El comando solo necesita Spotify conectado o una clave de YouTube guardada. Si Spotify no está conectado o no tiene permiso de reproducción, un comando de canción de Spotify no hace nada y no muestra ningún error.

<a id="generate-music-and-sound-effects"></a>

## Generar música y efectos de sonido

Marinara también puede componer música instrumental y efectos de sonido nuevos, sin Music DJ. Game mode y Gacha Forge crean ambos, y las **Sound cues** (Señales de sonido) de Roleplay crean efectos de sonido. Para ello necesitas una cuenta **Music & sound effects** (Música y efectos de sonido) de ElevenLabs, SunoAPI o de tu propio servidor compatible. Para añadir una, abre **Connections → Add account** (Conexiones → Añadir cuenta) y haz clic en **Music**. Consulta [Añadir una cuenta de música y efectos de sonido](../connections/connecting-to-a-provider.md#adding-a-music--sound-effects-account) y [Efectos de sonido y música generados](../game/game-assets.md#generated-sound-effects-and-music).

<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

### Música de Game y efectos de sonido en un servidor de audio compatible

1. En **Connections → Add account** (Conexiones → Añadir cuenta), haz clic en **Music** (Música) y luego en **Own music server** (Servidor de música propio). Escribe la **Server address** (Dirección del servidor) y la clave, y haz clic en **Connect** (Conectar). Se abre el editor del modelo de la cuenta. Para cambiar una cuenta existente de **Music & sound effects** (Música y efectos de sonido), ábrela con **Edit model** (Editar modelo) y elige **Custom compatible server** (Servidor compatible personalizado).
2. Comprueba la dirección y la clave, e introduce el modelo de tu servidor de música o de efectos de sonido.
3. Configura **Generation API format** (Formato de la API de generación) e introduce las rutas de endpoint que ofrece tu servidor. Una ruta vacía deja esa función sin disponibilidad.
4. Activa **Music generation** (Generación de música), **Sound-effect generation** (Generación de efectos de sonido) o ambas.
5. Selecciona esta cuenta en la configuración de Game o en los ajustes de audio de la partida. Mantén tu cuenta de voz seleccionada por separado en los ajustes de voz de la tarea **Voice** (Voz). Consulta [Configuración de Text to speech (TTS)](tts-setup.md).

Las rutas de endpoint se añaden a la Base URL de la cuenta. Para `http://localhost:8002/v1`, usa `chat/completions` para llegar a `/v1/chat/completions`. Los endpoints HTTP locales necesitan `TTS_LOCAL_URLS_ENABLED=true` en `.env`.

Se admiten dos formatos de API:

- **Prompt JSON → MP3 audio** (Prompt JSON → Audio MP3) envía `{ "model": "your-model", "prompt": "the requested sound", "duration": 5, "response_format": "mp3" }` y espera bytes MP3. La música de Game usa la duración de la pista de contexto (120 segundos de forma predeterminada). Los efectos de sonido piden 5 segundos. Para NanoGPT, usa la dirección `https://api.nano-gpt.com/api/v1` y la ruta de endpoint `audio/speech`. NanoGPT recibe el prompt en el campo que lee y no tiene un campo para la duración, así que su modelo, como `google/lyria-4`, elige cuánto dura una pista.
- **Chat Completions → inline audio (ACE-Step compatible)** (Chat Completions → Audio en línea: compatible con ACE-Step) envía `model`, una entrada de usuario en `messages`, `stream: false` y `audio_config` con `duration`, `instrumental: true` y `format: "mp3"`. Acepta MP3 en línea desde `choices[0].message.audio`, ya sea un arreglo de URL de audio de ACE-Step con una URL de datos base64 o un objeto con `data` en base64. Consulta el [contrato de API compatible con ACE-Step](https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/Openrouter_API_DOC.md). No se admiten URL de resultados remotos ni API de trabajos asíncronos.

Activa solo lo que implemente tu servidor. Un endpoint de voz compatible con OpenAI por sí solo no significa que admita música o efectos de sonido. Un servicio como Infermatic debe ofrecer uno de estos formatos o proporcionar un adaptador. Para la generación nativa de ElevenLabs o SunoAPI, usa esa fuente en **Music & sound effects**. Consulta la [referencia de cuentas](../connections/providers-reference.md#music--sound-effects).

La música de contexto generada se compone una vez por área o nivel de encuentro y se reutiliza. Los efectos de sonido repetidos usan la caché de audio. Después de un error de generación, el audio en caché sigue disponible y puedes reintentar.

## Solución de problemas

- **El minirreproductor no aparece**: activa **Music player** en **Settings → General → App behavior**.
- **Spotify no reproduce nada**: la reproducción necesita Spotify Premium y un dispositivo de Spotify activo. Abre la app de escritorio en un dispositivo, o haz clic en **Enable Marinara player** en escritorio.
- **La ventana de inicio de sesión de Spotify falla en otra máquina**: usa el cuadro para pegar "Browser couldn't reach the callback?", o define `SPOTIFY_REDIRECT_URI` en el servidor.
- **La búsqueda de YouTube falla**: confirma que **YouTube Data API v3** está activada para tu proyecto y que la clave no está restringida por HTTP referrer. Si alcanzas la cuota diaria, inténtalo al día siguiente o usa otra clave.
- **La música Custom no se reproduce desde una carpeta de un dispositivo, o una ruta de carpeta escrita a mano no se guarda, por acceso remoto**: ambas cosas necesitan acceso local en el servidor. Consulta [Acceso remoto: inicio de sesión y lista de IP permitidas](../REMOTE_ACCESS.md).
- **Un chat reproduce música de la carpeta equivocada**: revisa **In use:** en los ajustes de **Music DJ** del chat. La carpeta de **This chat** tiene prioridad sobre la carpeta del personaje, así que haz clic en **Use default** para volver a usar la carpeta del personaje.
- **El comando de canción de un personaje no hace nada en Conversation**: conecta Spotify o guarda una clave de YouTube, y comprueba que los interruptores **Commands** y **Music** estén activados.

## Guías relacionadas

- [Referencia de agentes descargables](../agents/built-in-agents.md)
- [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md)
- [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md)
- [Game assets](../game/game-assets.md)
- [Modo Conversation: primeros pasos](../conversation/getting-started.md)
