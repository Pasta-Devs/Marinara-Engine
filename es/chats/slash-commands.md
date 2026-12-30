# Referencia de comandos slash

Un comando slash es un atajo que escribes en el cuadro de mensaje, empezando con `/`, para hacer algo rápido. Algunos cambian la pantalla al instante. Otros piden al modelo que escriba algo.

## Cómo funcionan los comandos slash

1. Escribe el comando en el cuadro de mensaje, en la parte inferior de un chat.
2. Haz clic en **Send** (Enviar), o pulsa <kbd>Enter</kbd> si **Send on Enter** (Enviar con Enter) está activado para tu modo de chat. Consulta [Enviar mensajes y streaming](sending-and-streaming.md#send-on-enter).

Si un comando no se puede ejecutar, por ejemplo porque un nombre está mal escrito, Marinara te dice por qué y devuelve al cuadro lo que escribiste, con los archivos adjuntos. Corrígelo y envíalo de nuevo.

En cuanto escribes `/`, aparece encima del cuadro un menú de comandos coincidentes. Cada fila muestra el formato del comando y una descripción corta. Haz clic en una fila para rellenarla en el cuadro, añade cualquier texto extra y envíalo. La fila sigue visible al escribir un espacio tras el nombre del comando. Así puedes seguir consultando el formato. En ese momento, la primera pulsación de <kbd>Enter</kbd> solo cierra el menú. La indicación del cuadro también menciona los comandos: **Write your response, / for commands** (Escribe tu respuesta, / para comandos) en Roleplay, y "Message @Alice, / for commands" en Conversation. También puedes abrir [el menú más](sending-and-streaming.md#the-plus-menu) para ver los comandos más usados. La mayoría de sus filas abren un formulario que rellena el comando. El menú incluye `/hide`, `/unhide`, `/goto`, `/scene` y `/prompt` en ambos modos. En Roleplay también incluye `/as`, `/dm`, `/html` y los comandos `/impersonate`.

En las tablas, el formato de cada comando está en su fila. Sustituye las etiquetas entre corchetes, como `[name]` o `[range]`, por tus propios valores y no escribas los corchetes. Puedes omitir las entradas marcadas con `(optional)`. Un `|` separa alternativas. Muchos comandos tienen alias más cortos, como `/cont` para `/continue`. Para ver todos los comandos en la app, escribe:

```text
/help
```

Algunos comandos se ejecutan en tu navegador y no cuestan nada. Otros piden al modelo que escriba texto, lo que usa tu cuenta y puede gastar tokens (las unidades que los servicios cuentan y facturan).

Los comandos slash funcionan en los cuadros de mensaje de Conversation y Roleplay. En Game, solo funciona un `/illustrate` (o `/ill`) sin rango ni prompt (las instrucciones enviadas a la IA), y solo cuando las ilustraciones de Game están configuradas con una cuenta de imágenes. Cualquier otra cosa que empiece con una barra se envía como texto normal. En Roleplay y Conversation, los comandos `/photo`, `/illustrate`, `/selfie` y `/video` necesitan el agente Illustrator y solo aparecen cuando está instalado.

Varios comandos usan números de mensaje. Marinara cuenta desde el primer mensaje del chat como número 1. `/goto`, `/hide` y `/unhide` usan estos números. **Show message numbers** (Mostrar números de mensaje) los muestra. Consulta [Acciones de mensaje](messages.md#message-display-toggles).

## Comandos de chat y mensajes

Funcionan en Conversation y Roleplay.

| Comando | Qué hace |
| --- | --- |
| `/help` | Enumera todos los comandos slash. |
| `/send` | Publica un mensaje como tu persona sin pedir una respuesta. Las macros se sustituyen, como con **Send**. Formato: `/send [message]`. |
| `/continue` | Añade más texto a la última respuesta de la IA, sin un mensaje nuevo. También `/cont`. **Settings → General → Responses → Add a new line before /continue text** (Configuración → General → Respuestas → Añadir una línea nueva antes del texto de /continue) define si el texto empieza después de una línea en blanco o en el punto de corte. |
| `/goto` | Desplaza el chat hasta un número de mensaje. También `/jump`, `/scroll`. Formato: `/goto [number]`. |
| `/hide` | Oculta mensajes al modelo en los turnos siguientes. Formato: `/hide [range] [name (optional)]`. |
| `/unhide` | Vuelve a enviar al modelo los mensajes ocultos. Formato: `/unhide [range] [name (optional)]`. |
| `/sys` | Añade un mensaje de sistema. Aparece en el chat y guía al modelo, pero ningún personaje lo dice. También `/system`. Formato: `/sys [message]`. |
| `/prompt` | Abre la vista previa del prompt de este chat sin enviar un mensaje. Escribir `{{prompt}}` hace lo mismo. Consulta [Peek prompt](peek-prompt.md). |
| `/macros` | Enumera las macros de prompt, como `{{user}}` y `{{char}}`. También `/macro`. |
| `/photo` | Abre **Generate a picture** (Generar una imagen) para crear una imagen y adjuntarla al próximo mensaje. El texto que escribas después del comando se usa como descripción de la imagen. Necesita el agente Illustrator. Consulta [Generar una imagen](sending-and-streaming.md#generate-a-picture). Formato: `/photo [what it shows (optional)]`. |
| `/remind` | Configura un temporizador y luego publica un recordatorio en el chat. También `/reminder`, `/timer`. Formato: `/remind [time] [message]`. |

Ejemplos:

```text
/goto 27
/hide 3-8
/remind 30m check the oven
```

`/hide` y `/unhide` aceptan un número, un rango o una mezcla: `/hide 5`, `/hide 3-8`, `/hide 2-5,9,12`. Los mensajes ocultos siguen en el chat, pero el modelo no los lee.

En Roleplay, añade un nombre de personaje después del rango para ocultar los mensajes solo a ese personaje, o para deshacerlo. Lo que pueden ver los demás personajes no cambia.

```text
/hide 3-8 Maukie
/hide 2-5,9 "Powers That Be"
/unhide 3-8 Maukie
```

Sin un nombre, `/unhide` solo recupera los mensajes ocultos a todos. Con un nombre, omite esos mensajes.

Escribe entre comillas los nombres que contienen espacios. Las formas anteriores con el nombre primero, como `/hide Maukie 3-8`, siguen funcionando. Si un nombre coincide con varios personajes, usa el nombre completo. Escribe entre comillas los nombres numéricos para distinguirlos de los números de mensaje, por ejemplo `/hide 1 "123"`. Para ver a quién se le oculta un mensaje, abre su selector de avatares **Hide from AI** (Ocultar a la IA) en un chat grupal de Roleplay.

`/remind` toma un tiempo con `h` (horas), `m` (minutos) o `s` (segundos) y luego un mensaje. El recordatorio se guarda solo en la sesión de tu navegador, así que mantén la pestaña abierta hasta que aparezca.

## Comandos de historia y roleplay

| Comando | Qué hace |
| --- | --- |
| `/guided` | Guía la siguiente respuesta. También `/narrator`, `/narrate`, `/nar`. Formato: `/guided [direction]`. |
| `/as` | Publica un mensaje como un personaje, o pide a ese personaje que responda. Los archivos adjuntos en el cuadro de mensaje se publican con el mensaje del personaje. También `/respond`. Formato: `/as [name] [message (optional)]`. |
| `/dm` | Solo en Roleplay. Escribe a un personaje de la historia: en la Conversation enlazada, o con `private`, en un chat privado con él. Con `group` el texto se envía a todos en la Conversation enlazada, sin elegir a ningún personaje. El personaje responde allí; el Roleplay no responde. También `/text`. Consulta [Escribir a un personaje desde la historia](connected-chats.md#text-a-character-from-the-story). Formatos: `/dm [name] [message]`, `/dm private [name] [message]`, `/dm group [message]` (sin nombre). |
| `/emote` | Enumera o cambia una expresión del sprite. También `/emotion`, `/sprite`. Formato: `/emote [expression]`. |
| `/roll` | Tira dados y publica el resultado. También `/r`, `/dice`. Formato: `/roll [dice (optional)]`. |
| `/random` | Pide al modelo que añada un evento sorpresa. También `/rand`, `/event`. |
| `/scene` | Inicia una escena de Roleplay que se ramifica a partir del chat. Funciona en Conversation y Roleplay. También `/rp`. Formato: `/scene [description (optional)]`. |
| `/illustrate` | Solo en Roleplay. Genera una imagen de galería. Necesita el agente Illustrator. También `/ill`. Formato: `/illustrate [range=N-M] [characters="Name, Name"] [template=name] [prompt]`. |
| `/html` | Solo en Roleplay. Crea un artefacto dentro del mundo, como `a spellbook page`, al final de la respuesta más reciente. Formato: `/html [what you want]`. |
| `/video` | Solo en Roleplay. Crea un clip corto de la respuesta más reciente, o de tu descripción, debajo de esa respuesta. Sigue el ajuste **First frame** (Primer fotograma) de Illustrator. Necesita Illustrator. Formato: `/video [description]`. |
| `/impersonate` | Escribe una respuesta como tu persona. La publica o la escribe como borrador en el cuadro si **Result goes to** (Destino del resultado) está en **Message draft** (Borrador de mensaje) en los ajustes del chat. También `/imp`. Formato: `/impersonate [direction (optional)]`. |
| `/impersonate_draft` | Escribe la respuesta de tu persona en el cuadro para editarla antes de enviarla. No publica nada. También `/impd`, `/imp_draft`. Formato: `/impersonate_draft [direction (optional)]`. |
| `/impersonate_post` | Escribe y publica la respuesta de tu persona de inmediato, sin importar **Result goes to**. También `/impp`, `/imp_post`. Formato: `/impersonate_post [direction (optional)]`. |
| `/impersonate_prompt` | Establece la instrucción que usa `/impersonate` en este chat. También `/imp_prompt`. Formato: `/impersonate_prompt [prompt or reset]`. |

La mayoría funcionan mejor en Roleplay. Los comandos `/impersonate` no están disponibles en Conversation.

### Guiar una respuesta

```text
/guided make him confess he is lying
/guided respond as "Powers That Be" describe the approaching storm
```

`reply as` y `respond for` también funcionan en lugar de `respond as`. Consulta [Generación guiada e Impersonate](guided-and-impersonate.md).

### Publicar como un personaje

Omite el mensaje para que el modelo escriba la siguiente respuesta de ese personaje. Los archivos adjuntos en el cuadro de mensaje se publican con el mensaje del personaje, como si ese personaje los hubiera enviado. Con archivos y sin mensaje, los archivos se publican solos. Si elegiste un mensaje al que responder, el mensaje del personaje le responde.

```text
/as Dottore "The experiment begins."
/as Dottore
```

### Tirar dados

`/roll 2d6` tira dos dados de seis caras. Añade un modificador, como en `/roll 1d20+5`. Sin nada después, `/roll` tira `1d20`. Para conservar solo algunos dados, añade `kh` (conservar los más altos) o `kl` (conservar los más bajos) y un número: `/roll 4d6kh3` suma los tres más altos, y `/roll 2d20kl1` conserva el menor de dos. En cambio, `dl` y `dh` eliminan los más bajos o los más altos, como en `/roll 4d6dl1`. Los dados que no cuentan para el total se siguen mostrando, atenuados.

### Cambiar un sprite

Un sprite es una pieza de arte del personaje que muestra una expresión. Escribe `/emote` solo para ver las expresiones disponibles, o nombra una:

```text
/emote joy
/emote "Powers That Be" joy
```

Con un nombre y sin expresión, enumera las expresiones de ese personaje. Necesita un chat de Roleplay con sprites subidos. Consulta [Sprites de personaje](../characters/sprites.md).

<a id="illustrate-and-make-artifacts"></a>

### Ilustrar y crear artefactos

`/illustrate range=12` ilustra el mensaje 12. `/illustrate range=12-18` envía los mensajes del 12 al 18 al Illustrator. Usa los mismos números de mensaje que `/goto`, en orden ascendente y con un máximo de 200 mensajes. Los mensajes ocultos quedan fuera. La imagen se adjunta al último mensaje visible del rango. Los mensajes anteriores siguen disponibles con Advanced memory activado. Sin `range=`, el comando trabaja sobre la escena actual. Si omites `template=`, el prompt que escribas se usa tal como está.

`template=` dibuja una sola imagen en otro estilo del selector **Prompt mode** (Modo de prompt) del Illustrator. El chat conserva su propio **Prompt mode**. Escribe el nombre del estilo tal como lo muestra el selector, con cualquier combinación de mayúsculas y minúsculas. Los espacios, `-` y `_` cuentan como lo mismo, y un nombre con espacios va entre comillas. `template=default` es **Illustration**.

```text
/illustrate template=comic-page
/illustrate range=17 template="Comic Page" Aster holds the gate open and looks back
```

Con `template=`, el texto que escribes, de hasta 2.000 caracteres, le dice al modelo que escribe el prompt qué mostrar, y el estilo sigue viniendo del modo. **Attach card appearance** (Adjuntar la apariencia de la tarjeta) y **Send avatar references** (Enviar referencias de avatar) funcionan igual que con el botón **Illustrate** (Ilustrar) de la Gallery. Pon `range=` y `template=` antes de tu texto, en cualquier orden. Si un nombre no coincide con ningún estilo, se enumeran los que puedes usar. Si dos estilos comparten nombre, escribe el ID que el mensaje muestra entre paréntesis.

`characters=` indica quién aparece en la imagen, con los nombres separados por comas. Usa el nombre tal como se conoce en el chat o solo el nombre de pila, y `me` para tu persona. Si un personaje tiene el nombre de tu persona, el comando rechaza `me`. Escribe el nombre del personaje u omítelo. El modelo que redacta el prompt solo recibe el aspecto, las imágenes de referencia y, con NovelAI, las descripciones individuales de quienes elegiste. Sin `characters=`, la escena decide. Si añades texto junto con `characters=`, el modelo que redacta el prompt recibe ese texto como orientación, hasta 2.000 caracteres, en lugar de usarlo tal como lo escribiste. Puedes indicar hasta 12 nombres.

```text
/illustrate characters="Raven, Beast Boy"
/illustrate range=12-18 characters="Raven, me" The two of them on the rooftop
```

`/html a terminal readout` no necesita ningún agente y funciona tanto si **HTML artifacts** (Artefactos HTML) está activado como si no. El narrador puede pedir lo mismo con `[html: prompt="..."]` cuando **HTML artifacts** está activado en **Chat settings → Agents → Commands** (Ajustes del chat → Agentes → Comandos). Consulta [Artefactos bajo demanda](../roleplay/commands.md#artifacts-on-demand).

### Escribir tu respuesta

`/impersonate ask about the weather` escribe una respuesta con la voz de tu persona. Consulta [Escribir tu respuesta con Impersonate](guided-and-impersonate.md#write-your-reply-with-impersonate).

## Comandos del modo Conversation

Solo funcionan en un chat de Conversation.

| Comando | Qué hace |
| --- | --- |
| `/games` | Abre el selector de juegos instalados. `/game` y `/play` hacen lo mismo. |
| `/selfie` | Envía una selfie con el agente Illustrator, de un personaje o tuya con `me`, y admite una descripción de lo que debe mostrar. Consulta [Pedir una selfie a mano](../conversation/selfies.md#ask-for-a-selfie-by-hand). Añade `with="Name, Name"` para una selfie grupal. Formato: `/selfie [name or me] [with="Name, Name"] [what it should show]`. |
| `/video` | Hace que un personaje envíe un mensaje de video corto, con los ajustes de **Video messages** (Mensajes de video) del chat. Consulta [Mensajes de video](../conversation/selfies.md#video-messages). Formato: `/video [name (optional)]`. |
| `/lastcard` | Inicia una partida de Last Card con los personajes del chat. |
| `/chess` | Inicia una partida de ajedrez uno contra uno con un personaje. |
| `/poker` | Inicia una partida de Texas Hold'em con los personajes. |
| `/8ball` | Inicia una partida uno contra uno de billar bola 8 con un personaje. `/pool` hace lo mismo. |
| `/status` | Establece o borra el estado de presencia de un personaje. Formato: `/status [online, idle, dnd, offline or clear] [name]`. |

Los comandos de juegos abren la pantalla de configuración de ese juego, y cada uno solo aparece cuando su agente de juego está instalado. Puedes jugar una partida a la vez en un chat. Consulta [Juegos de mesa](../conversation/table-games.md).

`/status` anula la presencia de un personaje. El estado puede ser `online`, `idle`, `dnd` (no molestar) u `offline`. `clear` quita la anulación. En un chat con varios personajes, añade el nombre al final.

```text
/status idle
/status online Alice
```

## Guías relacionadas

- [Generación guiada e Impersonate](guided-and-impersonate.md): `/guided`, `/impersonate` y respuestas rápidas.
- [Enviar mensajes y usar streaming](sending-and-streaming.md#the-plus-menu): el menú de más, que ejecuta los comandos comunes por ti.
- [Acciones de mensajes: editar, borrar, swipe y regenerar](messages.md): `/continue`, `/hide` y `/goto` en contexto.
- [Macros de prompt](../prompts/macros.md): las macros entre llaves dobles que puedes usar en los mensajes.
