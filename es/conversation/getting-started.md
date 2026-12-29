# Conversation mode: primeros pasos

Conversation mode (modo Conversación) es el modo de chat estilo mensajería: uno o más personajes, una barra de entrada y un historial con desplazamiento, como escribirle a un amigo. No tiene Game Master ni arte de escena. Los personajes también pueden escribirte primero, seguir horarios semanales, enviar selfies y jugar juegos de mesa, y estas funciones solo existen en este modo.

## Empezar un chat de Conversation

Antes de empezar: añade una cuenta en **Connections** (Conexiones) (consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md)) y ten al menos un personaje. Una persona, la tarjeta de personaje que te representa, es opcional (consulta [Personas de usuario](../characters/personas.md)).

1. En la barra lateral de chats, abre la pestaña **CONVO** y haz clic en **New conversation**. Se abre un asistente de configuración de cuatro páginas.
2. En la primera página, **Name & connection**, dale nombre al chat y elige la cuenta que escribe las respuestas.
3. En la segunda página, **Prompt preset**, elige el preset del prompt de Conversation, o mantén el predeterminado.
4. En la tercera página, **Persona & characters**, elige tu persona y uno o más personajes. Una tarjeta con preguntas para ti puede ofrecer aquí **Create your persona** (Crear tu persona), y **Next** (Siguiente) abre sus preguntas. Consulta [Player setup](../characters/interactive-onboarding.md).
5. En la última página, **Automation**, elige cuánto hacen los personajes por su cuenta (consulta la tabla de abajo).
6. Haz clic en **Start chatting**.

Un personaje crea un chat privado. Dos o más crean un chat grupal; no hace falta ningún modo extra. Consulta [Chats grupales](../chats/group-chats.md) para saber cómo se turnan.

Si no funcionó: **Start chatting** necesita una cuenta y al menos un personaje. Puedes cerrar el asistente y definir todo más tarde en **Chat settings** (Ajustes del chat).

## Elegir las opciones de Automation

| Opción | Predeterminado | Qué hace |
| --- | --- | --- |
| **Autonomous messages** | Activado | Los personajes te escriben primero cuando llevas un rato en silencio. |
| **Generate schedules** | Desactivado | Crea una rutina semanal para cada personaje. Solo se muestra cuando **Autonomous messages** está activado. |
| **Commands** | Desactivado | Interruptor general de las acciones que un personaje hace por su cuenta. |

Activa **Generate schedules** y luego elige tu zona horaria en el campo que aparece. En **Chat settings**, el mismo interruptor se llama **Schedules**. Los horarios y los límites de mensajes de contacto están en [Horarios de personajes y mensajes autónomos](schedules.md).

Cambia **Autonomous messages** y **Schedules** más tarde en **Chat settings → Autonomous messaging**, y **Commands** en **Chat settings → Agents**. Si los personajes escriben demasiado, desactiva **Autonomous messages** o pon tu presencia en **Do not disturb**.

<a id="choose-which-commands-a-character-can-use"></a>

## Elegir qué Commands puede usar un personaje

Los Commands son acciones que el personaje decide hacer por sí mismo. Tú no los escribes. Tras la configuración, abre **Chat settings → Agents → Commands**. El interruptor general **Commands** controla todas las familias de comandos: cuando está desactivado, ninguna familia funciona.

Cada familia tiene su propio interruptor. Todas empiezan activadas excepto **Videos** y **Gallery pictures**, que debes activar tú. Las familias que pertenecen a un agente opcional solo se muestran cuando instalas ese agente desde **Agents → Agent organizer**.

| Familia | Qué puede hacer un personaje | Necesita un agente |
| --- | --- | --- |
| **Schedule updates** | Cambiar su estado actual. | No |
| **Cross-post** | Enviar un mensaje a otro chat. | No |
| **Memories** | Crear memorias para otros personajes. | No |
| **Scenes** | Iniciar una escena inmersiva. Consulta [Escenas](../roleplay/scenes.md). | No |
| **Influence** | Influir en un chat conectado. | No |
| **Notes** | Guardar notas duraderas para un chat conectado. | No |
| **Reactions** | Reaccionar a los mensajes con insignias de emoji. | No |
| **Gallery pictures** | Enviar una imagen de su propia galería. | No |
| **Selfies** | Pedir una selfie generada. | Illustrator |
| **Videos** | Enviar mensajes de video cortos. | Illustrator |
| **Music** | Reproducir canciones con el Music player activo. | Music DJ |
| **Haptics** | Controlar dispositivos hápticos conectados. | Haptic Feedback |
| **Calls** | Llamarte para una llamada. | Calls |
| **Last Card** | Iniciar o aceptar una partida de Last Card. | Last Card |
| **Chess** | Aceptar un desafío de ajedrez. | Chess |
| **Poker** | Sentarse a jugar Texas Hold'em. | Poker |
| **8-Ball Pool** | Armar una partida de billar. | 8-Ball Pool |
| **Tic-tac-toe** | Aceptar un desafío de tres en raya. | Tic-Tac-Toe |
| **Rock-paper-scissors** | Aceptar una partida. | Rock-Paper-Scissors |
| Otros juegos, con el nombre de cada juego | Iniciar o aceptar una partida. | El juego correspondiente, como Blackjack o Five Letters |

Para **Influence** y **Notes**, consulta [Chats conectados](../chats/connected-chats.md). La última columna indica el agente que debes instalar desde **Agent organizer**.

**Gallery pictures** le muestra a cada personaje hasta 20 de las imágenes más recientes de su propia galería, a través de sus descripciones, y el personaje elige una cuando encaja. Las imágenes sin descripción y las imágenes etiquetadas como emojis o stickers no se ofrecen. Para añadir descripciones, consulta [Describir imágenes](../characters/galleries.md#describe-pictures).

<a id="your-presence-status"></a>

## Tu estado de presencia

Tu presencia es una píldora de color en el pie de la barra lateral. Es la misma en todos los chats. Haz clic en ella para elegir:

| Estado | Significado |
| --- | --- |
| **Active** | Estás en línea. |
| **Idle** | Estás ausente. |
| **Do not disturb** | Detiene los mensajes autónomos. |
| **Invisible** | Oculta tu estado a los modelos. |

Si sigues en **Active** y no haces nada durante 10 minutos, Marinara pone **Idle** y vuelve a poner **Active** cuando regresas. Si eliges tú un estado, este cambio automático se detiene hasta que elijas **Active** de nuevo. **Idle** no detiene los mensajes de contacto.

Junto a la píldora está el cuadro de estado, que muestra "What's up?" cuando está vacío. Escribe allí tu actividad actual (hasta 120 caracteres) para que los personajes lo sepan. Las entradas recientes aparecen en **Recent status** para que puedas reutilizarlas.

<a id="react-and-get-notified"></a>

## Reaccionar y recibir avisos

Usa **Add reaction** en un mensaje para reaccionar con un emoji. Las respuestas posteriores pueden ver tu reacción. Con el comando **Reactions** activado, los personajes pueden reaccionar a tus mensajes y a los de los demás.

Cuando un personaje escribe en un chat que no estás viendo, aparece una burbuja con su avatar en el borde de la pantalla. Haz clic en ella para abrir ese chat, o en su X para descartarla. En un teléfono, varias burbujas se agrupan en una sola que puedes tocar.

## Conviene saber

Un chat de Conversation no usa el **First message** (Primer mensaje) de la tarjeta de personaje ni su **Dialogue highlight color** (Color de resalte del diálogo) y **Message box color** (Color del cuadro de mensaje). El **Name display color** (Color del nombre) sigue coloreando el nombre encima de cada mensaje. Consulta [Dónde se muestran tus colores](../characters/colors-and-stats.md#where-your-colors-show).

## Solución de problemas

| Síntoma | Solución |
| --- | --- |
| Los personajes escriben demasiado | Desactiva **Autonomous messages**, pon **Do not disturb**, o marca más horas como ausente en los [horarios](schedules.md). |
| Un personaje responde todo en un grupo | Define quién habla en [Chats grupales](../chats/group-chats.md). |
| Un personaje olvida el chat anterior | Usa un modelo con una ventana de contexto más grande (cuánto texto lee a la vez), o añade datos clave a una entrada de lorebook. |
| Una selfie no se parece al personaje | Consulta [Selfies](selfies.md). |

Más ayuda: [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md).

<a id="related-features"></a>

## Guías relacionadas

- [Selfies](selfies.md): los personajes envían fotos generadas de sí mismos.
- [Llamadas de audio y video de Conversation](calls.md)
- [Juegos de mesa](table-games.md): inicia una partida con `/lastcard`, `/chess`, `/poker`, `/8ball`, `/tictactoe` o `/rps`.
- [Horarios de personajes y mensajes autónomos](schedules.md)
- [Perfiles de Conversation mode](profiles.md)
- [Emojis, stickers y GIF personalizados](emoji-stickers-gifs.md)
- [Escenas: ramificar un Roleplay](../roleplay/scenes.md): iniciar una escena corta de Roleplay desde un chat.
- [Chats conectados](../chats/connected-chats.md)
