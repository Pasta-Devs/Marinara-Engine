# Conectar una Conversation a un Roleplay o un Game

Enlaza un chat de Conversation con un chat de Roleplay o de Game para que ambos compartan el contexto. Con un Roleplay, eliges qué es la Conversation: un lugar para hablar de la historia fuera de personaje (OOC), o tus mensajes de texto con los personajes dentro de la historia.

La sección **Connected chats** (Chats conectados) de **Chat settings** (Ajustes del chat) contiene dos funciones distintas. Un enlace de **Connected chats** es de uno a uno y lo configuras a mano. **Cross-chat awareness** (Conciencia entre chats) no necesita ningún enlace: permite que un personaje recuerde sus otros chats de Conversation. Consulta [Cross-chat awareness](#cross-chat-awareness).

## Cómo funciona un enlace

Un enlace une una Conversation con un chat de Roleplay o de Game. Cada chat puede tener un solo enlace a la vez.

- La Conversation lee automáticamente los mensajes recientes del chat de historia enlazado, en cada turno, junto con su escena actual del tracker World State (lugar, hora, fecha, clima). Si enlazas un Roleplay, [Detalles de la historia](#story-details) también comparte información sobre sus personajes y te permite desactivar tanto la escena como los personajes.
- Los personajes pasan información en el otro sentido con comandos. Consulta [Pasar información a través del enlace](#passing-information-across-the-link). Cuando el enlace es parte de la historia de un Roleplay, tus mensajes de texto nuevos también se unen a esa historia. Si no, el chat de historia no lee la Conversation de vuelta.

## Enlazar una Conversation con un chat de Roleplay o de Game

Antes de empezar: ten listos los dos chats. Consulta [Gestionar tu lista de chats](managing-chats.md).

1. Abre el chat de Conversation y abre **Chat settings**. Consulta [Descripción general de Chat settings](chat-settings.md).
2. Abre la sección **Connected chats**.
3. Haz clic en **Link to roleplay or game**.
4. Busca el chat en el selector y haz clic en él.

La sección entonces muestra el nombre y el modo del chat enlazado, con un pequeño botón para desenlazar. Haz clic en el nombre para abrir ese chat. Si es un Roleplay, también pregunta [qué es la Conversation](#out-of-character-or-part-of-the-story).

Si no funcionó: en el selector solo aparecen los chats que aún no están enlazados. Desenlaza primero el otro chat.

Si prefieres empezar desde el chat de Roleplay o de Game, abre **Chat settings → Connected chats** en ese chat, haz clic en **Link to conversation** y elige la Conversation.

### Quitar un enlace

Abre **Chat settings → Connected chats** y haz clic en el botón de desenlazar (su etiqueta es **Disconnect**). Esto también borra las influencias pendientes y las notas guardadas ligadas al enlace. Eliminar un chat también lo desconecta.

<a id="out-of-character-or-part-of-the-story"></a>

## Fuera de personaje o parte de la historia

Debajo del chat enlazado, **Connected chats** muestra la opción **The Conversation is** (La Conversation es). La elección es la misma en los ajustes de ambos chats, así que puedes cambiarla desde cualquiera de los dos:

- **Out of character** (Fuera de personaje): hablas del roleplay desde fuera. La historia y la Conversation quedan separadas: lo que escribes allí no forma parte de la historia, y los mensajes entre tú y un personaje van a chats privados. Un enlace nuevo empieza así.
- **Part of the story** (Parte de la historia): tú y los personajes se escriben mensajes de texto en la Conversation, dentro del roleplay. Consulta [Cuando el enlace es parte de la historia](#when-the-link-is-part-of-the-story).

Puedes cambiar en cualquier momento. Lo que se dijo mientras la Conversation estaba fuera de personaje queda fuera de la historia después de cambiar.

Algunos enlaces empiezan de otra forma o no permiten elegir:

- Al enlazar un chat privado con el Roleplay que lo abrió, sigue siendo parte de la historia, porque ya lo era.
- Un enlace con un Game no permite elegir, y una escena en curso tampoco.

<a id="count-the-roleplay-as-time-together"></a>

<a id="time-together"></a>

## Tiempo juntos

**Time together** (Tiempo juntos) es un interruptor de la sección **Connected chats** de una Conversation enlazada con un Roleplay o un Game. Un chat privado abierto desde un Roleplay también lo muestra y cuenta el tiempo que pasas en ese Roleplay. El interruptor está desactivado de forma predeterminada.

Cuando está activado, tu tiempo con los personajes del chat enlazado cuenta como tiempo con ellos en la Conversation:

- Los mensajes autónomos esperan mientras juegas el chat enlazado. Un turno nuevo allí termina una serie de mensajes de seguimiento en curso, igual que lo haría una respuesta en la Conversation. Los tiempos, las esperas y el límite diario no cambian.
- Los mensajes autónomos no les dicen a los personajes que has estado en silencio o ausente.
- **Last contact** en la tarjeta de presencia cuenta los mensajes de los personajes en el chat enlazado.

Funciona igual tanto si la Conversation está fuera de personaje como si es parte de la historia.

<a id="when-the-link-is-part-of-the-story"></a>

## Cuando el enlace es parte de la historia

Entonces la Conversation consiste en mensajes de texto entre tú y los personajes de la historia, no en un chat sobre la historia desde fuera:

- El Roleplay recibe lo que la Conversation le pasa como mensajes de texto que los personajes conocen, no como notas fuera de personaje.
- El Roleplay no ofrece a sus personajes la etiqueta `<ooc>`.
- Un mensaje directo del Roleplay, el del narrador o el tuyo con `/dm`, ata los dos chats entre sí durante un tiempo. Dura hasta 8 rondas, y una ronda es tu mensaje y las respuestas a él. Cuando el chat pasa algo con `[influence]`, o cuando vuelves a escribir en el Roleplay, termina después de 2 rondas más. Cada `[influence]` posterior vuelve a establecer las rondas restantes en 2, pero el total nunca supera las 8. El siguiente mensaje directo lo inicia de nuevo.
- Durante ese tiempo, los personajes de la Conversation se guían por el tiempo de la historia: la hora y la fecha del tracker World State del Roleplay, o lo que muestran sus mensajes recientes. El reloj real y los horarios de los personajes para hoy quedan fuera del prompt (las instrucciones enviadas a la IA). Un personaje que según su horario está ocupado o desconectado responde a tu mensaje sin espera. Un estado que establezcas tú sigue aplicándose. Cuando los chats dejan de estar atados, el prompt vuelve a usar la hora real y los horarios. Las horas de los mensajes del chat, la presencia y los mensajes autónomos siempre siguen el tiempo real.
- Un reloj junto al nombre del personaje, en la parte superior de la Conversation, indica que tu próximo mensaje sigue el tiempo de la historia. Selecciona el nombre para ver qué hora es allí y durante cuántas rondas más.
- Los mensajes de texto que intercambias durante ese tiempo se unen al historial del Roleplay en tu siguiente turno allí, como una tarjeta **Texts with**. Lo que hables después se queda en la Conversation. Consulta [Los mensajes de texto se unen a la historia](#texts-join-the-story).
- A los personajes de la Conversation se les dice que sus mensajes de texto son parte de la historia, y se les anima a pasar con `[influence]` lo que importa en ella.

Un chat privado que abrió un Roleplay (consulta [Escribir a un personaje desde la historia](#text-a-character-from-the-story)) siempre cuenta como parte de la historia.

<a id="what-the-other-chat-knows"></a>

## Lo que sabe el otro chat

Una Conversation enlazada, o un chat privado abierto desde un Roleplay, lee los últimos 20 mensajes del Roleplay antes de cada respuesta. Marinara los presenta como eventos: el texto del narrador, con los mensajes de texto que el narrador envió incrustados en él, y líneas como "Ylli texted Raven privately" para las tarjetas. La narración de la historia llega a todos esos chats. Un chat solo recibe un mensaje de texto, una respuesta o información transmitida si uno de sus personajes lo envió o lo recibió, así que un mensaje privado a Raven nunca aparece en un chat grupal en el que Raven no está. **Peek prompt** muestra el mismo texto que recibe la respuesta.

<a id="story-details"></a>

### Detalles de la historia

Encontrarás el interruptor **Story details** (Detalles de la historia) en la sección **Connected chats** de los dos chats enlazados y de cualquier chat privado abierto desde un Roleplay. Está activado de forma predeterminada. Mientras siga activo, la Conversation dispone de la siguiente información.

- **La escena** incluye el lugar, la hora, la fecha y el clima que indica el tracker World State del Roleplay.
- **Los personajes** aparecen tal como los guardó por última vez el [Character Tracker](../agents/built-in-agents.md#character-tracker) del Roleplay. Indica su estado de ánimo, su ropa, si están en la escena y dónde se encuentran. Para los ausentes, indica dónde y cuándo aparecieron por última vez en la historia.
- **Los pensamientos y objetivos** que recibe cada personaje son solo los suyos si chateas con él a solas o si cada personaje del grupo responde por separado (**Individual**). En un grupo en modo **Grouped** (Agrupado) se escribe una sola respuesta para todos, así que el prompt incluye los pensamientos y objetivos de cada personaje junto con su nombre. Cuando regeneras uno de tus propios mensajes, el prompt no incluye los pensamientos ni los objetivos de ningún personaje.

En una Conversation fuera de personaje, Marinara indica que todos estos datos pertenecen a la historia. Así, los personajes saben qué ropa lleva la persona que interpretan y qué siente y piensa en la historia.

Si desactivas **Story details**, la Conversation deja de recibir estos datos, incluso si más adelante la enlazas con otro Roleplay. Sigue recibiendo lo que ocurre en el Roleplay y se sigue guiando por el tiempo de la historia mientras responde a un mensaje directo.

El objetivo proviene de un campo personalizado llamado **Goal** o **Goals** en la tarjeta del personaje en el tracker. Para el lugar y la hora necesitas el tracker World State.

En la Conversation no se ejecuta ningún tracker ni se envían solicitudes adicionales. Los campos que ocultes en una tarjeta del tracker o desactives en los ajustes del Character Tracker quedan excluidos. Si el Character Tracker está desactivado en el Roleplay, la Conversation solo recibe la escena. Los enlaces con un Game no ofrecen este interruptor.

### Cross-chat awareness

Sin ningún enlace, una Conversation también puede conocer los otros chats de sus personajes. **Cross-chat awareness** es un interruptor de la sección **Connected chats** de una Conversation. Su descripción dice "Characters know what happens in their other chats". Cuando un personaje está en más de un chat de Conversation, puede recordar y mencionar lo que ocurrió en los otros. Marinara empareja esos chats por personaje compartido, no por usuario compartido. Está activado de forma predeterminada.

En el prompt, cada línea de otro chat indica quién habló. Una respuesta en un chat grupal en modo **Grouped** se divide en una línea por personaje, una tarjeta **From** de un Roleplay se lee como lo que dijo la historia, y la información que una respuesta pasó con `[influence]` se marca como información transmitida. Los mensajes ocultos para un personaje también siguen ocultos para ese personaje en sus otros chats.

<a id="passing-information-across-the-link"></a>

## Pasar información a través del enlace

Los personajes escriben estos comandos dentro de sus mensajes, y Marinara los quita del texto que ves. No necesitas hacer nada. Las etiquetas `<influence>` y `<note>` también funcionan.

| Comando | Qué hace |
| --- | --- |
| `[influence]` | Una instrucción de un solo uso desde la Conversation hacia el chat de historia enlazado, o desde un chat privado hacia el Roleplay que lo abrió. La siguiente respuesta de la historia lo usa. Un Roleplay lo conserva en el historial de esa respuesta, así que los turnos posteriores todavía lo conocen. Cuando el enlace es parte de la historia, el historial también registra si vino de mensajes de texto privados o de un chat grupal. Si regeneras esa respuesta, lo usa de nuevo, y si la respuesta falla, la siguiente lo recibe. Un Game lo usa solo una vez, para la siguiente respuesta. |
| `[note]` | Guarda un dato duradero de la Conversation, o de un chat privado, en el chat de historia. Permanece en el prompt del chat de historia en cada turno hasta que lo borras. |
| `<ooc>` | Permite que un personaje de Roleplay salga de la historia y responda a la Conversation enlazada. Marinara publica el texto allí. |

### Conversation notes

Los datos `[note]` guardados aparecen en una sección **Conversation notes** (Notas de la conversación) en **Chat settings** del chat de historia. Cada nota tiene un botón de eliminar. **Clear all notes** (Borrar todas las notas) las quita todas después de que confirmes, y esto no se puede deshacer. Si no hay notas, la sección dice que las notas guardadas con `[note]` aparecerán allí.

<a id="texts-join-the-story"></a>

### Los mensajes de texto se unen a la historia

Cuando el enlace es parte de la historia, y en todo chat privado que abrió un Roleplay, los mensajes de texto que siguen a un mensaje directo cuentan como eventos de esa historia, [mientras los dos chats sigan atados entre sí](#when-the-link-is-part-of-the-story). Tu siguiente turno en el Roleplay añade primero los nuevos a su historial:

- Cada chat recibe una tarjeta, encima de tu mensaje: **Texts with Raven**, **Private texts with Raven** para un chat privado, o **Texts in** y el nombre del chat para un grupo. Si hay mensajes de texto esperando en varios chats, llegan todos a la vez. El narrador lee los mensajes de texto palabra por palabra, y los resúmenes y las memorias los incluyen como el resto de la historia. Esto no necesita ninguna solicitud extra al modelo.
- Una tarjeta contiene los 20 mensajes más recientes desde el último turno e indica cuántos anteriores dejó fuera. Los mensajes largos se acortan.
- Los demás mensajes no se añaden a la historia. Cuando un personaje pasa información de ellos con `[influence]`, también se añaden tu mensaje y las respuestas a él, y nada más. Esto también funciona si jugaste un turno en el Roleplay entre tu mensaje y esa respuesta.
- La primera vez, solo se añaden los mensajes de texto más recientes que la última respuesta del Roleplay, para que un chat antiguo no llene la historia.
- Los mensajes de texto que la historia ya muestra no se añaden otra vez: un mensaje directo que envió el narrador, un mensaje que enviaste con `/dm` y su respuesta **Text from**. Los mensajes ocultos para la IA, o para uno de los personajes del Roleplay, se quedan fuera.
- La tarjeta conserva los mensajes de texto tal como eran. Editar o eliminar después un mensaje en el chat no la cambia. Puedes eliminar la tarjeta, y esos mensajes de texto no se añaden de nuevo.
- Regenerar o continuar una respuesta no añade nada; los mensajes de texto nuevos se añaden en tu siguiente turno. Las escenas y las salas alojadas no reciben tarjeta.

Un enlace usado para hablar fuera de personaje no añade mensajes de texto a la historia.

<a id="seeing-what-crossed-the-link"></a>

### Ver lo que cruzó el enlace

Las tarjetas muestran lo que se envió de un chat al otro. Cada una tiene un botón **Open chat** (Abrir chat) hacia el otro chat, y el texto largo tiene **Show all** (Mostrar todo). Cuando se elimina el otro chat, la tarjeta se queda como registro sin el botón.

- **Text from Raven**, en una respuesta de Roleplay: un mensaje directo que envió el narrador, con la imagen de Raven, mostrado donde se escribió en la historia. Nombra el chat cuando es un grupo (**Text from Raven in GalChat**) y dice **Private text from Raven** cuando fue a un chat privado.
- **From** y el nombre del Roleplay, encima de un mensaje directo en la Conversation: el mensaje del Roleplay al que responde el mensaje directo.
- **Passed to** y el nombre del Roleplay, debajo de una respuesta de la Conversation: lo que esa respuesta pasó con `[influence]`.
- **You texted Raven**, en el Roleplay desde el que lo enviaste: un mensaje de texto que enviaste desde la historia con **Text a character** o `/dm`. Dice **privately** si es un chat privado, o nombra el chat al que fue.
- **Text from Raven**, en el Roleplay después de tu mensaje: la primera respuesta de Raven, titulada de la misma forma. Si regeneras esa respuesta, la tarjeta se actualiza.
- **Texted from** y el nombre del Roleplay, encima de ese mensaje de texto en la Conversation: desde dónde lo enviaste, con **Open chat** para volver.
- **From your texts with Raven**, en el Roleplay justo después de la última respuesta del narrador: lo que pasó la Conversation. Un chat grupal en modo **Grouped** aparece con su nombre en lugar del personaje que respondió. La tarjeta aparece en cuanto la Conversation pasa la información. Tu siguiente respuesta de Roleplay la usa.
- **Texts with Raven**, en el Roleplay encima de tu mensaje: los mensajes de texto nuevos de ese chat. Consulta [Los mensajes de texto se unen a la historia](#texts-join-the-story).

<a id="text-a-character-from-the-story"></a>

## Escribir a un personaje desde la historia

Para escribir a un personaje sin salir del Roleplay, abre el menú más junto al cuadro de mensaje y elige **Text a character** (Escribir a un personaje), o escribe `/dm`. Elige a quién escribes y redacta el mensaje. Con una Conversation enlazada, la lista también empieza con **Everyone in the linked chat** (Todos en el chat enlazado): el mensaje entra como uno normal y el grupo responde como de costumbre. Cuando eliges a un personaje y el chat enlazado tiene varios, el mensaje empieza con `@Name`, para que ese personaje responda. **Send to** (Enviar a) te deja elegir **Linked chat** (Chat enlazado) o **Private chat** (Chat privado). Sin una Conversation enlazada, o cuando ese personaje no está en ella, el mensaje va a un chat privado con él, que Marinara crea la primera vez.

Cuando la Conversation enlazada está [fuera de personaje](#out-of-character-or-part-of-the-story), los mensajes a un solo personaje van siempre al chat privado y no hay **Send to**. Un mensaje a **Everyone in the linked chat** es entonces un mensaje corriente fuera de personaje: el grupo responde allí como de costumbre, el Roleplay no muestra ninguna tarjeta y el narrador no lo lee.

Para cualquier otro mensaje:

- El mensaje llega como tuyo en ese chat, bajo una tarjeta **From** con el nombre del Roleplay y el punto en que está la historia.
- El personaje responde de inmediato, aunque su horario diga que está ocupado o desconectado. La historia lleva su propio tiempo, así que la respuesta omite el horario en tiempo real del personaje y el estado que este fija. Si lo pones en **Offline** con `/status`, también responde, como si hubiera mirado su teléfono. En una Conversation grupal responde el personaje que elegiste: el `@Name` dirige al grupo hacia él. A un mensaje para **Everyone in the linked chat** responden los personajes habituales.
- El Roleplay no responde. Muestra una tarjeta **You texted**, y el narrador lee el mensaje en su siguiente turno.
- La primera respuesta del personaje vuelve al Roleplay como una tarjeta **Text from**. Hasta que lo hace, al narrador se le dice durante sus dos siguientes respuestas que el personaje aún no ha respondido, para que no escriba él la respuesta.
- Un chat privado lee los mensajes recientes y la escena del Roleplay como lo hace una Conversation enlazada. Sus personajes pueden transmitir información de vuelta a ese Roleplay con `[influence]` y `[note]`, y solo a ese, con las mismas tarjetas que un chat enlazado. Los mensajes de texto posteriores de ese chat se unen a la historia en tu siguiente turno.
- Si eliminas la tarjeta **You texted**, se elimina el mensaje en el chat, y si eliminas el mensaje, se elimina la tarjeta. La respuesta del personaje y la tarjeta **From** se quedan, pero la tarjeta **Text from** de la respuesta también desaparece. Si eliminas la respuesta, se elimina su tarjeta **Text from**; si eliminas esa tarjeta, la respuesta se queda.

```text
/dm Raven "Running late, save me the window seat."
/dm private Raven Just between us.
/dm group Who wants to come hang out?
```

Con `group`, el mensaje va a todos en el chat enlazado, sin elegir a ningún personaje. Si ese chat está fuera de personaje, es un mensaje corriente allí y no forma parte de la historia.

<a id="switching-between-connected-chats"></a>

## Cambiar entre chats conectados

Cuando hay un enlace, aparece un botón **Connected chat** (un icono de doble flecha) en los dos chats. En una computadora empieza arriba a la derecha, y puedes arrastrarlo. En un teléfono, abre el menú de tres puntos **Chat tools** (Herramientas del chat), abre **Connected chat** y elige **Switch to** y el nombre del otro chat.

Para mantener el control dentro de Chat settings, elige **Put back in Chat settings**. Entonces aparece como su propia sección **Connected chat**. Usa el botón para sacar esa sección y volver a convertirla en una ventana aparte.

## Otros controles en esta sección

- **Discord mirror** (Espejo de Discord): un campo con un marcador de posición que empieza por `https://discord.com/api/webhooks/`. Pega una URL de webhook para reflejar los mensajes del chat en un canal de Discord. Consulta [Espejo de mensajes de Discord](../integrations/discord-mirror.md).
- **Allow Noodle references** (Permitir referencias de Noodle): permite que la línea de tiempo de Noodle extraiga mensajes recientes de este chat. Está desactivado de forma predeterminada y solo aparece cuando Noodle está instalado.
- **Allow character DMs** (Permitir mensajes directos de personajes), en Roleplay: permite que un personaje de Roleplay abra un nuevo mensaje directo de Conversation contigo desde dentro de la historia. Está desactivado de forma predeterminada y funciona incluso sin enlace. Si el Roleplay está enlazado con una Conversation que es parte de la historia y el personaje está en ella, el mensaje llega allí en su lugar. Todos los demás te escriben en un chat privado. Encima del mensaje, una tarjeta **From** con el nombre del Roleplay muestra el mensaje del Roleplay al que responde. El personaje lee esa tarjeta como contexto de la historia, no como algo que escribiste tú en el mensaje directo. La respuesta del Roleplay muestra una tarjeta **Text from** donde se envió el mensaje directo, y el narrador lo recuerda en turnos posteriores. El narrador también puede enviar un mensaje directo a un chat privado con ese personaje en lugar del enlazado.

Mientras respondes al mensaje directo de un personaje, a la Conversation se le dice que se trata de mensajes de texto y que encontrarse en persona con ese personaje continúa en el Roleplay. El personaje pasa el resultado de esos mensajes de texto con `[influence]` cuando ese comando está activado, en lugar de iniciar una escena con `[scene]`. Los planes con otros personajes del mismo chat todavía pueden iniciar una escena.

## Guías relacionadas

- [Modo Conversation: primeros pasos](../conversation/getting-started.md): mensajes autónomos y horarios.
- [Modo Roleplay: primeros pasos](../roleplay/getting-started.md): el lado de la historia de un enlace.
- [Peek prompt: ver qué recibió la IA](peek-prompt.md): ver qué leyó un chat del otro.
- [Referencia de comandos con barra](slash-commands.md): `/dm` y los demás comandos.
