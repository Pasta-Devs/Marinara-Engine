# Configuración de Text to speech (TTS)

Text to speech (TTS, texto a voz) lee en voz alta los mensajes del chat y la narración del juego. Esta guía muestra cómo activarlo, elegir un servicio de voz y las voces, configurar la reproducción automática y usar los controles por mensaje.

## Inicio rápido

1. Haz clic en **Connections** en la barra superior y después en **Add**.
2. Haz clic en **Voice** (Voz) en los filtros de tipo, elige un servicio y pega tu clave en **API key**. Haz clic en **Connect** (Conectar).
3. En **Found in … — use it for:**, marca **Voice** y haz clic en **Done** (Listo). Elegir un modelo de Voice activa el texto a voz.
4. Haz clic en el icono de controles deslizantes junto a **Voice** en la pestaña **Jobs** (Tareas) y después en **Preview** (Vista previa) para oír una muestra. En un chat, haz clic en **More actions** (Más acciones) debajo de un mensaje y luego en **Speak** (Leer en voz alta).

## Activar Text to speech

Elegir un modelo para la tarea **Voice** activa el texto a voz. Activarlo no hace que Marinara lea nada en voz alta por su cuenta. Añade **Speak** a **More actions** en cada mensaje y muestra las opciones de **Auto-play**. Tú sigues eligiendo qué se lee y cuándo.

1. Haz clic en **Connections** en la barra superior y abre la pestaña **Jobs** (Tareas). Busca **Voice**.
2. Haz clic en la fila y elige un modelo o servicio de voz. La fila muestra tu selección.
3. Haz clic en el icono de controles deslizantes de la fila para abrir los ajustes de voz. Si aún no tienes una cuenta de voz, haz clic en **Add** en la fila, o añade una como en el inicio rápido.
4. Para desactivar el texto a voz, haz clic en la fila y elige **Turn voice off** (Desactivar la voz). La fila muestra **Off** (Desactivado) y no se lee nada en voz alta.

Un servicio de voz es el servicio que crea el audio. Marinara admite estos:

- **OpenAI-compatible**: cualquier servidor que imite el formato TTS de OpenAI, o el propio OpenAI hasta el 6 de enero de 2027.
- **OpenRouter**, **Mistral** y **NanoGPT**: una cuenta que ya usas para el chat también puede hablar. Las voces dependen del servicio y del modelo.
- **ElevenLabs**: el servicio de voz de ElevenLabs.
- **PocketTTS**: un servidor de voz gratuito que ejecutas en tu propia computadora.
- **xAI Voice**: el servicio de voz de xAI.
- **Built-in model (TTS)** (Modelo integrado): un modelo de voz gratuito que Marinara descarga y ejecuta por su cuenta, en una computadora que pueda ejecutarlo.

Marinara guarda por separado las voces, la velocidad y los demás ajustes de voz de cada cuenta, y también los de **Local PocketTTS** (PocketTTS local) y **Built-in model (TTS)**, que no necesitan cuenta. Al volver a uno, se recupera su configuración anterior. Un servicio que aún no has configurado empieza con los valores predeterminados.

Las solicitudes pasan por el servidor de Marinara. Tu clave API se guarda cifrada en el servidor. Después de guardarla, el campo solo muestra sus últimos cuatro caracteres y la clave completa nunca vuelve a tu navegador.

<a id="use-an-audio-connection"></a><a id="use-a-voice-model-from-an-account"></a>

### Usar un modelo de Voice de una cuenta

Si ya añadiste una cuenta con modelos de voz (consulta [Proveedores de IA compatibles](../connections/providers-reference.md#audio)), no necesitas introducir sus datos otra vez. Sus modelos de voz aparecen en el selector de **Voice**.

1. Haz clic en **Voice** en la pestaña **Jobs** y elige el modelo.
2. Haz clic en el icono de controles deslizantes de la fila. Elige las voces y los demás ajustes.

Marinara usa la dirección, la clave, el modelo y el valor **Request timeout (seconds)** de esa cuenta, así que los ajustes de voz no muestran esos campos. La clave permanece en la cuenta y nunca se copia a los ajustes de voz ni se envía a tu navegador. Los cambios de la cuenta, como una nueva clave, se aplican de inmediato.

Las voces, la velocidad y los demás ajustes de voz se guardan por cuenta. Dos cuentas del mismo tipo nunca los comparten.

Si la cuenta elegida se elimina o no se puede usar, la fila muestra **The voice account is missing** (Falta la cuenta de voz) y no se lee nada hasta que elijas otro modelo de voz. Marinara nunca cambia por su cuenta.

<a id="set-the-address-key-and-model"></a>

## Configurar la dirección, la clave y el modelo

La ventana **Add account** (Añadir cuenta) solo pide la clave o la dirección. Para cambiarlas después, haz clic en **⋯** en la cuenta de **Connections** y después en **Edit account** (Editar cuenta).

1. Comprueba **Address** (Dirección). En los servicios con una dirección fija, está en **More options** (Más opciones). Cada servicio rellena un valor predeterminado (tabla siguiente). Cámbialo solo para un proxy o un servidor que tú ejecutes. Para **OpenAI-compatible**, la dirección puede ser la dirección `/v1` del servidor o su URL de voz completa que termine en `/audio/speech`.
2. Comprueba **API key**. Una clave guardada muestra sus últimos cuatro caracteres. Para cambiarla, haz clic en **Replace** (Reemplazar) y pega la clave nueva.
3. Elige el modelo o escribe otro ID de modelo que admita tu servicio.

| Servicio de voz | Dirección predeterminada | Modelo predeterminado | Voz predeterminada |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | ninguna, debes elegir una |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

> **Nota:** OpenAI retira `tts-1`, `tts-1-hd` y `gpt-4o-mini-tts` el 6 de enero de 2027 y no ofrece ningún otro modelo para este formato. Si usas la voz del propio OpenAI, elige otro servicio de voz antes de esa fecha. Tu propio servidor no se ve afectado y puede conservar el nombre `tts-1`. Consulta [las fechas de retirada que indica OpenAI](https://developers.openai.com/api/docs/deprecations).

Para **ElevenLabs**, la lista de modelos carga los modelos de voz que puede usar tu cuenta. Elige un modelo de voz normal. Los ID de modelo que contienen `ttv` son modelos de diseño de voces que no pueden leer texto. Si eliges uno, la reproducción falla con un error que te indica que uses un modelo de voz.

### PocketTTS

PocketTTS no está integrado en Marinara. Instala [el servidor oficial de PocketTTS](https://github.com/kyutai-labs/pocket-tts) por separado e inícialo con `uvx pocket-tts serve`. Marinara no lo descarga ni lo administra. El servidor oficial usa `http://localhost:8000`. Deja **Address** con ese valor salvo que hayas cambiado el host o el puerto. Marinara detecta la API multipart oficial `/tts`. Las URL personalizadas del [adaptador de PocketTTS compatible con OpenAI](https://github.com/teddybear082/pocket-tts-openai_streaming_server) siguen funcionando.

<a id="your-own-speech-server"></a>

### Tu propio servidor de voz

Usa **Own speech server** (Servidor de voz propio) para un servidor de voz que ejecutas tú y que acepta el formato de voz de OpenAI, como Kokoro o AllTalk. Marinara no lo instala ni lo inicia.

1. Haz clic en **Connections** en la barra superior y después en **Add**.
2. Haz clic en **Voice** en los filtros de tipo y después en **Own speech server**. Tiene la etiqueta **Self-hosted** (Autoalojado).
3. Escribe la dirección en **Server address** (Dirección del servidor). Puede ser la dirección `/v1` del servidor, como `http://localhost:8880/v1`, o su URL de voz completa que termine en `/audio/speech`.
4. Si el servidor necesita una clave, pégala en **API key (optional)** (Clave de API: opcional). Haz clic en **Connect**.
5. En **Found in … — use it for:**, marca **Voice** y haz clic en **Done**.

Una dirección que termina en `/audio/speech` se usa para la voz tal como la escribiste. A cualquier otra dirección se le añade `/audio/speech` a su ruta. Una cadena de consulta, como `?api-version=2`, se mantiene en todas las solicitudes. La lista de voces y la lista de modelos vienen del mismo servidor.

Si no funcionó: un error que dice "TTS provider unreachable" significa que Marinara no pudo llegar al servidor. Comprueba que el servidor esté en ejecución y que **Server address** tenga el host y el puerto correctos.

<a id="request-timeout"></a>

### Tiempo de espera de la solicitud

Marinara espera hasta 60 segundos por cada línea hablada. Un servidor de voz en tu propia computadora, sobre todo en una laptop, puede necesitar más tiempo para una línea larga. Sube **Request timeout (seconds)** en **More** (Más), dentro de **Voice settings** (Ajustes de voz; el icono de controles deslizantes junto a **Voice** en la pestaña **Jobs**). El rango es de 10 a 3.600 segundos.

Una cuenta Audio tiene su propio **Request timeout (seconds)**, debajo de **Default voice** (Voz predeterminada) en la ventana **Edit model** (Editar modelo) de su modelo y en **Voice settings**. Los chats que hablan mediante una cuenta Audio, incluida una elegida para la tarea **Voice**, usan ese límite. El límite de **Voice settings** cubre el habla desde esos ajustes, incluido **Preview**. Si una línea tarda demasiado, el error indica cuántos segundos esperó Marinara y qué ajuste debes aumentar.

## Elegir voces

Cada hablante usa **Shared voice** (Voz compartida) hasta que das una voz propia a un personaje o una persona. La sección **Who speaks** (Quién habla) de **Voice settings** contiene ambas opciones.

<a id="one-voice-for-all"></a>

### Una voz para todos

Elige la voz en **Shared voice**. Para cargar la lista real de voces de tu servicio, haz clic en **Refresh voices from provider** (Actualizar voces del proveedor, el icono de flecha circular). Antes de conectarte, aparece una lista integrada corta para que el campo no esté vacío. ElevenLabs no tiene lista integrada. Si ElevenLabs, NanoGPT, OpenRouter o Mistral devuelven un error, Marinara lo muestra.

Algunos modelos de OpenRouter, como Fish S3 Pro, no indican ninguna voz. En ese caso, Marinara no envía ninguna y el modelo habla con la suya propia.

El servidor oficial de PocketTTS no tiene un endpoint para listar voces, así que Marinara muestra sus voces integradas y mantiene un campo de texto junto a la lista para otro nombre integrado o una URL de voz compatible. Los servidores adaptadores compatibles pueden devolver su propia lista y aceptar ID o rutas personalizados.

Para **ElevenLabs** debes elegir una voz. Marinara carga toda la biblioteca de la cuenta: voces personales, del espacio de trabajo, guardadas y predeterminadas. El selector tiene un cuadro de búsqueda y un recuento de las voces cargadas. Empieza en "Select an ElevenLabs voice", y la reproducción se bloquea hasta que elijas una voz real.

Si no se carga ninguna voz de ElevenLabs, cada selector de voz muestra en su lugar un campo para un ID de voz. Esto ocurre cuando falta la clave API, la solicitud falla o la cuenta no tiene voces. Un ID de voz es el código que ElevenLabs da a cada voz. Para encontrar uno, abre **My Voices** (Mis voces) en el sitio web de ElevenLabs, haz clic en los tres puntos de una voz y luego en **Copy voice ID** (Copiar ID de voz).

> **Nota:** Las voces predeterminadas (Default voices) de ElevenLabs dejan de funcionar el 31 de diciembre de 2026. Si guardaste una, elige otra voz antes de esa fecha. Marinara no cambia las voces guardadas. ElevenLabs enumera las voces predeterminadas y los sustitutos que sugiere en [What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices).

### Seleccionada por personaje o persona

1. En **Character and persona voices** (Voces de personajes y personas), haz clic en **Add voice** (Añadir voz).
2. Elige un personaje o una persona en la lista izquierda y una voz en la derecha.
3. Repite para cada uno.

También puedes elegir la voz de un personaje en la sección **Voice** del **Character editor** (Editor de personajes). Este ajuste cambia la misma entrada que **Voice settings**. Mientras los personajes comparten una voz, la sección dice **All characters share one voice right now.** Haz clic en **Use a voice per character** para cambiar y elige una voz. Haz clic en **Open Text to speech settings** para abrir **Voice settings**. **Refresh** (Actualizar) en **Character and persona voices** vuelve a cargar la lista de voces. Crea primero tus personajes. Si no tienes ninguno, el botón dice **Create character** (Crear personaje).

Un personaje sin una voz personal usa la voz de una tarjeta con un nombre coincidente, como el original de una copia AU. De lo contrario, usa la voz compartida. Consulta [Crear y editar personajes](../characters/creating-and-editing-characters.md).

Una línea que empieza con el nombre de un personaje del chat o de tu persona seguido de dos puntos, como `Lilya: I was hoping you'd stop by!`, se lee con la voz de ese personaje, y el nombre y los dos puntos no se leen. El **Convo display name** (nombre visible en Convo) de un personaje funciona igual.

### Voz del narrador

La narración es texto que no dice ningún personaje concreto, como la descripción de una escena o las líneas de un game master.

1. En **Narrator voice** (Voz del narrador), activa **Use separate narrator voice** (Usar una voz de narrador aparte).
2. Deja **Narrator source** (Fuente del narrador) en **Same as character voices** (Igual que las voces de los personajes) o elige otro modelo de voz para la narración.
3. Elige una voz.

Marinara usa la voz de narrador cuando el hablante de una línea es Narrator, GM, Game Master o System, en los mensajes de Roleplay y de Conversation, para la narración que separa del diálogo **Roleplay speaker extractor** (Identificación de hablantes en Roleplay), y para la narración de Game mode sin un hablante con nombre. Con ElevenLabs, elige aquí una voz de narrador. Si lo dejas vacío, la narración solo puede usar otra voz cuando hay una voz global configurada.

**Narrator source** muestra los modelos de voz de tus cuentas Audio y los servicios de voz que el selector **Voice** marca como **This device** (Este dispositivo), como **Local PocketTTS** (PocketTTS local) y, cuando ya has descargado un modelo de voz integrado, **Built-in model (TTS)** (Modelo integrado). La narración se lee entonces con esa fuente y con la voz que elijas debajo, mientras que los personajes y las personas mantienen el modelo de voz principal. Por ejemplo, el modelo integrado puede leer la narración gratis mientras ElevenLabs lee los diálogos. Si dejas la voz vacía, la narración usa la voz predeterminada de esa fuente. ElevenLabs no tiene una propia, así que con ElevenLabs elige aquí una voz o configura **Default voice** en su modelo. Sin ninguna, la narración vuelve al modelo de las voces de los personajes.

Si esa cuenta se elimina o esa fuente deja de ofrecerse, por ejemplo después de quitar el modelo integrado, la narración vuelve al modelo de las voces de los personajes y a la voz del narrador. **Voice settings** lo indica debajo de **Narrator source** hasta que elijas otra fuente.

<a id="random-npc-voices"></a>

### Voces aleatorias para NPC

Este ajuste da a los personajes menores del juego que Game mode rastrea una voz de entre las que marques. No tiene efecto en Conversation. En Roleplay, solo funciona con **Roleplay speaker extractor** activado, para los hablantes sin voz.

1. En **Random NPC voices** (Voces aleatorias para NPC), activa **Choose voices for random NPCs** (Elegir voces para los NPC aleatorios). Marinara marca las voces que sabe que son masculinas o femeninas.
2. En **Voices for male NPCs** (Voces para NPC masculinos) y **Voices for female NPCs** (Voces para NPC femeninos), marca cada una de tus voces que puedan usar los NPC (personajes no jugadores). Si no se carga ninguna voz de ElevenLabs, introduce ahí un ID de voz y haz clic en **Add voice ID** (Añadir ID de voz).

Cada lista empieza con las voces que se sabe que son de ese género. Las voces de género desconocido vienen después y empiezan sin marcar. Las voces que clonaste o diseñaste suelen estar entre ellas. Puedes marcar una voz así en las dos listas. Si ninguna voz está identificada como del género de una lista, esa lista muestra todas las voces, y todas empiezan marcadas.

Un NPC rastreado sin una voz personal recibe una elección estable de la lista correspondiente y la conserva durante la sesión. Un NPC con una voz asignada conserva esa voz. Los NPC de género poco claro eligen de ambas listas.

Para elegir por tu cuenta la voz de un NPC concreto, usa la fila del NPC en el Adventure journal. Consulta [Voces de los NPC](../game/party-and-npcs.md#npc-voices).

## Formato de audio y velocidad

**Audio format** (Formato de audio) es **MP3** (predeterminado), **WAV** o **PCM (converted to WAV for playback)** (se convierte a WAV para reproducir). Usa WAV o PCM para servidores locales que no puedan producir MP3. El control está oculto para ElevenLabs, que siempre usa MP3. Aparece para xAI Voice pero no tiene efecto, porque xAI siempre devuelve MP3. Si un modelo de OpenRouter o Mistral no puede producir el formato que elegiste, Marinara pide uno que sí pueda producir.

El rango del control **Speed** (Velocidad) depende del servicio de voz:

| Servicio de voz | Rango |
| --- | --- |
| OpenAI-compatible | De 0,25 a 4,0 veces |
| PocketTTS | De 0,25 a 4,0 en los adaptadores compatibles. El servidor oficial controla la velocidad por sí mismo. |
| ElevenLabs        | De 0,7 a 1,2 veces. Los modelos Eleven v3 y v4 no tienen velocidad, así que el control deslizante está desactivado. |
| xAI Voice | De 0,7 a 1,5 veces |
| OpenRouter | Depende del modelo. En un modelo sin velocidad, el control deslizante no tiene efecto. |
| Mistral | Mistral no tiene velocidad, así que el control deslizante no tiene efecto. |

Una velocidad guardada fuera del rango se ajusta al valor permitido más cercano. Para ElevenLabs hay dos controles más: **Language** (Idioma: fuerza un idioma o déjalo en **Auto detect**) y **Stability** (Estabilidad: de más expresiva a más consistente).

## Reproducción automática

Cada interruptor **Auto-play** lee un tipo de mensaje nuevo en cuanto termina de generarse. Necesitan un modelo en la tarea **Voice**. Todos empiezan desactivados.

- **Roleplay messages** (Mensajes de Roleplay): las respuestas nuevas de Roleplay.
- **Conversation messages** (Mensajes de Conversation): las respuestas nuevas de Conversation.
- **Game narration** (Narración del juego): la narración nueva y las líneas de combate de Game mode.
- **Progressive playback** (Reproducción progresiva): empieza de inmediato la primera línea de una respuesta de varias líneas en lugar de esperar a la respuesta completa.
- **Only read dialogues** (Leer solo los diálogos): lee solo las líneas habladas entre comillas o etiquetadas y omite la narración simple.

La reproducción automática se dispara una sola vez, en la respuesta más reciente, cuando termina. No vuelve a leer los mensajes antiguos cuando reabres o desplazas un chat.

En Roleplay, la preparación de voz empieza en cuanto se guarda la respuesta principal. Si un agente activo reescribe la respuesta, como Prose Guardian, Marinara espera al texto definitivo.

<a id="roleplay-sound-cues"></a>

### Señales de sonido en Roleplay

Cuando Auto-play o **Speak** lee una respuesta de Roleplay, cada sonido de **Sound cues** (Señales de sonido) se reproduce donde el personaje lo escribió, entre dos líneas habladas. Una línea con un sonido en medio se lee en dos partes, con el sonido entre ellas. La línea siguiente no espera a que termine el sonido.

- Si un sonido todavía se está generando, la lectura lo espera hasta 20 segundos. Si la generación del sonido falla, la lectura sigue sin él.
- Con **Only read dialogues** activado, un sonido en una narración que no se lee se reproduce antes de la siguiente línea hablada.
- Las respuestas antiguas no guardaron dónde corresponden sus sonidos, así que **Speak** las lee sin sonidos.

Cuando nada lee la respuesta, cada sonido se reproduce en cuanto está listo.

<a id="whispers-to-your-persona"></a>

### Susurros a tu persona

Cuando Auto-play o **Speak** lee una respuesta de Roleplay, un [susurro](../roleplay/commands.md#whispers-and-secrets) a tu persona se lee donde el personaje lo escribió, con la voz del personaje que envió la respuesta. Una respuesta que es solo un susurro a tu persona también se lee.

- A la voz se le pide que susurre. El resultado depende del modelo de voz, y algunos modelos ignoran la petición.
- Con **Only read dialogues** activado, un susurro sin comillas se lee entero.
- **Roleplay speaker extractor** no recibe el susurro. Aun así, el susurro tiene su propia línea en **Voice script & takes** (Guion de voz y tomas), donde puedes editarlo.
- Un susurro a un personaje nunca se lee en voz alta, ni siquiera después de elegir **Reveal a secret** (Revelar un secreto).

### Filtros de texto e indicaciones de emoción

Estos filtros se aplican a la reproducción manual y a la automática, incluidas la narración de Game y la identificación de hablantes en Roleplay. Los bloques de código, los emojis y los stickers se omiten de forma predeterminada. Los otros dos empiezan desactivados.

- **Skip text inside HTML and custom tags** (Omitir el texto dentro de etiquetas HTML y personalizadas): elimina el texto encerrado, como un bloque oculto `<simulation>...</simulation>`. Se conservan las etiquetas de hablante que se usan para elegir voces.
- **Skip fenced code blocks** (Omitir los bloques de código delimitados).
- **Skip text inside square brackets** (Omitir el texto entre corchetes).
- **Skip emojis and stickers** (Omitir emojis y stickers): deja fuera los emojis, los códigos de emoji como `:wave:` y los stickers. Un mensaje que solo tiene emojis o stickers no se lee.

Activa **Roleplay speaker extractor** para ver **Enable emotion indicators** (Activar indicadores de emoción). Esta opción añade indicaciones de voz sin cambiar las palabras del diálogo. Con los indicadores de emoción activados, el texto entre corchetes llega al servicio de voz incluso si **Skip text inside square brackets** está activado. Esto puede incluir notas. Para que las notas entre corchetes no se lean, desactiva los indicadores de emoción y deja activada la opción de omitir. Las indicaciones como `[Low, steady voice, restrained urgency]` se mantienen completas cuando una línea larga se divide. Se siguen eliminando las etiquetas conocidas de hablante y de escena. El modelo de voz decide cómo usar cada indicación. Con un modelo en la tarea **Voice**, **Game narration** y los indicadores de emoción activados, los diálogos de escena, del grupo y de combate de Game también pueden incluir indicaciones.

## Hablar un solo mensaje

Cuando la tarea **Voice** tiene un modelo, aparece un botón **Speak** (un icono de altavoz) en **More actions**, en cada mensaje de personaje o narrador.

- Haz clic en **Speak** para leerlo. El botón muestra un estado de carga mientras obtiene el audio.
- Con **Roleplay speaker extractor** activado, **Speak** en una respuesta de Roleplay usa primero la identificación de hablantes para saber quién dice cada línea, salvo que Auto-play ya lo haya hecho. Es una solicitud adicional, y el botón muestra el estado de carga durante la espera.
- Vuelve a hacer clic mientras se reproduce para detenerlo. El tooltip (texto de ayuda) dice **Stop speaking** (Detener la voz).
- Un mensaje sin texto legible, como uno que solo tiene una imagen, o solo emojis y stickers mientras **Skip emojis and stickers** está activado, muestra **No dialogue to speak** (No hay diálogo que leer) y permanece desactivado. Con **Roleplay speaker extractor** activado, **Speak** sigue activo en una respuesta de Roleplay que solo tiene emojis o stickers, pero no lee nada.

En Roleplay, **Voice controls** (Controles de voz, el icono de auriculares), en **More actions**, tiene más botones. Mientras un mensaje se reproduce, muestra **Pause speaking** (Pausar la voz), **Resume speaking** (Reanudar la voz) y **Restart speaking** (Reiniciar la voz). También incluye el control deslizante **Line volume** (Volumen de línea), de 0 a 100 por ciento (50 de forma predeterminada), que es independiente del mezclador de Game mode y del volumen de llamada de Conversation.

Si no funcionó, consulta [Solución de problemas](#troubleshooting).

## Clips en caché

Marinara guarda el audio generado en tu navegador para no generar la misma línea dos veces. La sección **Cached clips** (Clips en caché) de **Voice settings** muestra un recuento en vivo y el tamaño total. Haz clic en **Export cached TTS clips** (Exportar los clips de TTS en caché; el icono de descarga) para guardar cada clip en caché como archivos de audio separados. La caché recorta sus clips más antiguos por sí sola. En Roleplay, **Clear cached voice** (Borrar la voz en caché), en los **Voice controls** de un mensaje, borra los clips de ese mensaje. Ningún botón vacía toda la caché. Borra los datos de tu navegador para vaciarla.

## TTS en cada modo de chat

- **Roleplay** usa el interruptor **Roleplay messages** y los controles **Speak**. Consulta [Modo Roleplay: primeros pasos](../roleplay/getting-started.md).
- **Conversation** usa el interruptor **Conversation messages** y **Speak**, sin **Voice controls**. Las llamadas de audio se cubren en [Llamadas de audio y video de Conversation](../conversation/calls.md).
- **Game mode** usa el interruptor **Game narration**. Su mezclador tiene un canal **TTS** junto a **Master**, **Music**, **Sound effects** y **Ambient**. Ajusta el volumen del audio hablado del juego y empieza en 100 por ciento. Consulta [Los controles del juego](../game/getting-started.md#the-games-controls).

### Phonetic name (pronunciación en las llamadas)

Si la voz pronuncia mal el nombre de un personaje o de una persona, añade un **Phonetic name** (Nombre fonético) y escribe cómo debería sonar. En el **Character editor** está en la sección **Voice**. En el **Persona editor** (Editor de persona) está con los campos de información básica. El nombre fonético solo se pronuncia en las llamadas de audio y video de Conversation y en la **Preview** de la sección **Voice**. **Speak**, la reproducción automática y la narración de Game mode lo ignoran.

<a id="troubleshooting"></a>

## Solución de problemas

- **No se lee nada**: comprueba que **Voice** no esté en la parte **Off** de la pestaña **Jobs**. Después comprueba el interruptor **Auto-play** adecuado, o usa **Speak** en un mensaje.
- **La fila Voice muestra The voice account is missing**: la cuenta del modelo de voz se eliminó o no se puede usar. Elige otro modelo de voz. Consulta [Usar un modelo de Voice de una cuenta](#use-a-voice-model-from-an-account).
- **No hay voces en la lista**: comprueba que la fila **Voice** tenga un modelo y una clave válida, y haz clic en **Refresh voices from provider**. El servidor oficial de PocketTTS usa la lista integrada de Marinara. Para un wrapper compatible con PocketTTS, comprueba que `<Address>/v1/voices` responda. Con ElevenLabs también puedes introducir un ID de voz. Consulta [Una voz para todos](#one-voice-for-all).
- **ElevenLabs no habla**: elige una voz real, no el texto provisional "Select an ElevenLabs voice". Comprueba que el modelo sea de voz, no uno de diseño de voces cuyo ID contenga `ttv`.
- **Un error dice que la voz de ElevenLabs ya no está disponible o que su ID es incorrecto**: ElevenLabs no tiene esa voz. Elige otra voz o comprueba el ID que introdujiste.
- **Una línea se detiene con "No audio after 60 s"**: el servidor de voz necesita más tiempo. Sube **Request timeout (seconds)** en el lugar que indica el mensaje de error. Consulta [Tiempo de espera de la solicitud](#request-timeout).
- **Un servidor autoalojado en una dirección local está bloqueado**: activa `TTS_LOCAL_URLS_ENABLED` en `.env`. Permite que Marinara llegue a una dirección local o privada para servidores de estilo ElevenLabs. PocketTTS y los servidores compatibles con OpenAI, como un **Own speech server**, no lo necesitan. Consulta [Referencia de configuración del servidor](../CONFIGURATION.md).
- **Prueba rápida**: haz clic en **Preview** en **Voice settings** para oír una breve muestra con tus ajustes actuales.

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## Música y efectos de sonido

La generación de música y efectos de sonido usa una cuenta **Music & sound effects** (Música y efectos de sonido) independiente, no la tarea **Voice**. Para configurar una, incluido tu propio servidor de audio compatible, consulta [Generar música y efectos de sonido](music.md#generate-music-and-sound-effects).

<a id="gacha-forge-dialogue-and-audio"></a>

### Diálogo y audio de Gacha Forge

Gacha Forge usa la cuenta seleccionada para la tarea **Voice** y sus asignaciones de voz por personaje.

- Activa **Read character dialogue** (Leer diálogos de personajes) para leer los diálogos de los personajes importados que tienen una voz asignada. El interruptor está en el paso de configuración **Lore** (Trasfondo) de un mundo nuevo, o en los ajustes de mundo propios de Gacha Forge para un mundo existente. Las unidades generadas sin un ID de personaje del Engine, los NPC y los personajes sin voz permanecen en silencio, salvo que también actives **Voice other characters** (Dar voz a otros personajes; desactivado de forma predeterminada), junto a ese interruptor en los ajustes de mundo. Usa las voces de [Voces aleatorias para NPC](#random-npc-voices). La narración y los pensamientos siempre permanecen en silencio. Gacha Forge nunca asigna a una unidad la voz de otro personaje solo porque sus nombres coincidan.
- Una cuenta Audio seleccionada puede usarse cuando la tarea **Voice** no está en **Off**.
- La música y los efectos de sonido incluidos de Game no necesitan una cuenta de generación. Para componer pistas nuevas, activa **Generate music and sound effects** (Generar música y efectos de sonido) en Gacha Forge y elige una cuenta de Music & sound effects en **Audio connection** (Conexión de audio). Ese campo aparece cuando la generación está activada. Las pistas de inicio, de combate, de jefe, de escena de historia y de historia de personaje se generan cuando se necesitan por primera vez y luego se reutilizan. Estas solicitudes usan tu cuenta del servicio. Consulta [Generar música y efectos de sonido](music.md#generate-music-and-sound-effects).
- El botón de silencio de la esquina superior derecha silencia a la vez la música, el diálogo y los efectos de sonido. Los ajustes visuales de Gacha Forge tienen controles de volumen separados para los tres, incluido el cero, además de la pausa de reproducción automática (**3 segundos** de forma predeterminada, después de la aparición del texto y de cualquier diálogo hablado). Las elecciones siguen esperando al jugador. El diálogo hablado se cancela al salir de una escena. Al salir del mundo, su audio se detiene.

## Guías relacionadas

- [Llamadas de audio y video de Conversation](../conversation/calls.md)
- [Sincronización labial con texto a voz](../agents/avatars.md#lip-sync-with-text-to-speech) para avatares 2D y 3D
- [Modo Roleplay: primeros pasos](../roleplay/getting-started.md)
- [Game mode: primeros pasos](../game/getting-started.md)
- [Proveedores de IA compatibles](../connections/providers-reference.md)
- [Crear y editar personajes](../characters/creating-and-editing-characters.md)
- [Referencia de configuración del servidor](../CONFIGURATION.md)
