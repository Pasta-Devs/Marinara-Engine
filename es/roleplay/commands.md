# Comandos de Roleplay

Los comandos son acciones que un personaje puede realizar por su cuenta en un chat de Roleplay. El personaje escribe un comando dentro de su respuesta como un texto breve entre corchetes, por ejemplo `[illustrate: ...]`. Marinara lee el contenido entre corchetes, realiza la acción y lo oculta del mensaje. Úsalos cuando quieras que los personajes muestren una imagen, reproduzcan un sonido, guarden un secreto, oculten quién es alguien o inicien un combate sin que se lo pidas. Todos son opcionales y empiezan desactivados.

<a id="turn-on-a-command"></a>

## Activar un comando

1. Abre **Chat settings → Agents** (Ajustes del chat → Agentes) y despliega **Commands** (Comandos).
2. Activa el interruptor **Commands** de arriba. Todos los comandos de dentro empiezan desactivados.
3. Activa los comandos que quieras. Un comando atenuado indica qué le falta.

- **Illustrations** (Ilustraciones), **Video clips** (Clips de video): añade el agente Illustrator a este chat.
- **Combat** (Combate): añade el agente Combat a este chat.
- **Soundtrack** (Banda sonora): añade el agente Music DJ y activa los agentes.
- **Whisper** (Susurro): usa un chat individual, o un chat de grupo con generación **Individual**.
- **Sound cues** (Señales de sonido): no hace falta nada más para reproducir sonidos de Game assets. Para generar sonidos nuevos, elige una cuenta de Music & sound effects con los efectos de sonido activados.
- **Gallery pictures** (Imágenes de la galería): imágenes con descripción en la Gallery de cada personaje. Se ofrecen hasta 20 de las más recientes, sin emojis ni stickers. Consulta [Describir imágenes](../characters/galleries.md#describe-pictures).
- **Documents** (Documentos), **HTML artifacts** (Artefactos HTML), **Masks** (Máscaras), **Personal notes** (Notas personales), **Reminders** (Recordatorios), **Rolls** (Tiradas), **Direct messages** (Mensajes directos), **Interruptions** (Interrupciones): no hace falta nada más.

**Rolls**, **Combat**, **Documents**, **Whisper** y **Masks** también preguntan quién puede usarlos: **All** (Todos) los personajes, o solo el **Narrator** (Narrador). El narrador es el personaje que eliges en **Narrator character** (Personaje narrador). Puede usar comandos exclusivos del narrador y leer las notas, los recordatorios, los susurros y las máscaras de todos.

Si no funcionó: a un comando atenuado le falta su agente o el tipo de chat adecuado. Lee la línea debajo de su interruptor.

<a id="illustrations"></a>

## Ilustraciones

Antes de empezar: añade el agente Illustrator al chat y activa **Illustrations**.

Un personaje puede pedir una imagen con `[illustrate: subject="..." characters="..."]`. La imagen usa los ajustes de Illustrator del chat y aparece debajo del mensaje.

Activa **Render in-line** (Mostrar en línea) para mostrar cada imagen dentro del mensaje, donde el personaje escribió el comando. Selecciona una imagen para ver su prompt (las instrucciones enviadas a la IA). Para quitar una imagen, haz clic derecho en ella, o mantenla pulsada en un teléfono, y selecciona **Remove from message** (quitar del mensaje). El ajuste solo se aplica a las imágenes nuevas. Las imágenes que el agente Illustrator crea por su cuenta y el diseño Visual novel no cambian.

También puedes crear una ilustración tú mismo con `/illustrate`. En Roleplay necesita el agente Illustrator.

<a id="sound-cues"></a>

## Señales de sonido

Activa **Sound cues** para que un personaje pueda reproducir un sonido breve con `[sound: description="..."]`. Marinara busca primero un efecto de sonido que coincida en [Recursos del juego](../game/game-assets.md): los sonidos iniciales, tus archivos subidos y los sonidos generados antes. Lo busca como lo hace Game mode, por las palabras de los nombres de carpetas y archivos, y por significado cuando está activado [Buscar recursos por significado](../game/game-assets.md#match-assets-by-meaning).

**Sound source** (Fuente de sonido) establece qué pasa cuando ningún sonido coincide:

| Opción                               | Cuando ningún efecto de sonido coincide                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| **Library, then generate** (Biblioteca, luego generar) (predeterminado) | Marinara genera un sonido nuevo con la **Sound effects account** (Cuenta de efectos de sonido) y lo guarda en Game assets, donde las señales posteriores pueden encontrarlo. |
| **Library only** (Solo biblioteca)                     | No se reproduce ningún sonido. Marinara no genera nada, así que no necesitas una cuenta.                                                          |

Si no funcionó: con **Library only**, sube un sonido cuyo nombre de archivo diga qué es, o activa **Match assets by meaning** (Buscar recursos por significado).

<a id="artifacts-on-demand"></a>

## Artefactos a pedido

Activa **HTML artifacts** para que el narrador pueda crear un objeto del mundo de la historia, como una página de un libro de hechizos, un letrero, un dibujo en una carta o la salida de una terminal. El comando es `[html: prompt="..."]`. No necesita ningún agente. También puedes pedir uno tú mismo con `/html <what you want>`.

El artefacto aparece donde el narrador puso el comando, cuando termina la respuesta. En el diseño Visual novel solo ves un marcador. Una respuesta puede crear como máximo 3 artefactos, y cada uno es una solicitud independiente al modelo. La solicitud usa la conexión del agente **Immersive HTML** si tiene una; si no, tu conexión de agentes predeterminada y, por último, la conexión del chat. El ajuste **Parallel requests** (Solicitudes paralelas) de esa conexión (en el editor de cuentas) establece cuántas se ejecutan a la vez. Para una página sencilla con estilo, los tipos integrados de **Documents** son gratuitos e instantáneos.

El narrador no ve el HTML del artefacto. En los turnos posteriores ve una versión breve en texto plano: el texto legible del artefacto y una línea sobre su aspecto. Abre el marcador "used html command" (usó el comando html) debajo del mensaje para leer o editar ese texto, o para eliminar el artefacto, lo que también lo quita de la memoria del narrador. Si falla la creación del artefacto, el marcador indica por qué.

<a id="let-characters-start-a-fight"></a>

## Dejar que los personajes inicien un combate

Antes de empezar: instala **Combat** desde **Agents → Agent organizer** (Agentes → Organizador de agentes), añade el agente **Combat** a este chat y activa el comando **Combat**.

Un personaje puede entonces iniciar un combate con `[combat]` cuando la escena pasa a una pelea. El agente Combat empieza a seguir un encuentro a partir de la escena actual. Con este comando activado, el agente Combat no se ejecuta en cada respuesta. Solo se ejecuta después de un comando `[combat]` o mientras un encuentro ya está en curso.

Elige **Who can start combat** (Quién puede iniciar un combate): **All** los personajes, o solo el **Narrator**. Puedes seguir iniciando un combate tú mismo con **Encounter** (Encuentro). Consulta [Encuentros de combate (Roleplay)](combat-encounters.md).

<a id="whispers-and-secrets"></a>

## Susurros y secretos

Activa **Whisper** para incluir apartes privados, secretos y visiones dentro de una respuesta. El comando es `[whisper: character="name" text="the secret"]`. Nombra exactamente a un personaje del chat, o a tu persona (el perfil que te representa). Solo ese personaje, el narrador y quien lo envía reciben el texto en sus prompts. Quien lo envía es el personaje que susurró, o tu persona cuando usas Impersonate. Marinara ignora un susurro con un nombre desconocido o ambiguo, así que el secreto no se filtra.

- **Reveal a secret** (Revelar un secreto) muestra un susurro en tu pantalla. Solo cambia lo que ves, no lo que saben los personajes. Los susurros dirigidos a tu persona son visibles de inmediato.
- Cuando una voz lee la respuesta, susurra lo que se le susurró a tu persona. Los susurros a un personaje nunca se leen en voz alta. Consulta [Susurros a tu persona](../media/tts-setup.md#whispers-to-your-persona).
- **Edit whisper** (Editar susurro) te permite cambiar el texto y luego pulsar **Save** (Guardar). Para quitar un susurro, borra su texto y pulsa **Save**. **Cancel** (Cancelar) lo deja como estaba.
- Puedes escribir un susurro en tu propio mensaje para susurrarle a un personaje. El mismo comando entre corchetes funciona cuando editas el mensaje de un personaje o del narrador. El texto puede ocupar varias líneas y conservar comillas, como `text=""I love you.""`.
- Un mensaje que solo contiene un susurro se oculta a los personajes que no lo reciben.
- Si usas **Hide from AI** (Ocultar a la IA) en un mensaje para algunos personajes, el destinatario del susurro sigue recibiéndolo, pero no el resto del mensaje.

Los agentes también pueden leer susurros:

- Estos agentes los leen: Echo Chamber, los trackers, Lorebook Keeper y Long-Term Memory. En los chats de grupo, el orden de respuesta **Smart** (Inteligente) también los lee, así que un susurro puede hacer que ese personaje responda a continuación.
- Cada susurro se marca como privado e indica su destinatario. Un agente puede usar un susurro en lo que escribe, como una entrada de lorebook (libro de trasfondo, también llamado World Info) o una nota de tracker, y otros personajes pueden entonces ver ese texto.
- En una sala multijugador alojada, los agentes y el orden de respuesta **Smart** no reciben susurros.
- Relationship Tracker y Memory Nag leen el chat por su cuenta y no ven susurros.

<a id="hide-a-truth-behind-a-phrase"></a>
## Ocultar una verdad tras una frase

Activa **Masks** para que un personaje o el narrador pueda ocultarte algo, como quién es un desconocido o qué guarda una caja, y dejar decidida la verdad de antemano. El comando es `[mask: show="a man in a green sweater" truth="Joe Smith"]`. Tú solo lees la frase, como parte de la oración. Las respuestas posteriores reciben la frase y la verdad, así que la historia sigue siendo coherente. Las máscaras funcionan en los chats individuales y en los dos tipos de chat de grupo.

Quién recibe la verdad en su prompt:

- En un chat individual, o con generación **Merged (narrator)** (Fusionado: narrador): el personaje o el narrador que responde.
- Con generación **Individual**: el personaje que escribió la máscara, el narrador y los personajes que la máscara nombra con `known="name, name"`. Marinara ignora un nombre que no conoce o que corresponde a dos personajes. Los demás solo reciben la frase.
- Tu persona solo recibe la frase cuando usas **Impersonate** (escribir como tu persona).

**Masked phrases** (Frases enmascaradas), debajo del interruptor, define lo que ves:

| Opción | Lo que ves |
| --- | --- |
| **Hidden** (Oculta, predeterminada) | Nada marca la frase y ningún aviso dice que un personaje usó una máscara. |
| **Spoiler** | La frase lleva un subrayado de puntos. Selecciónala para leer su verdad o para elegir **Edit** (Editar). |

Para leer, cambiar o quitar una máscara, también con **Hidden**:

1. Debajo del mensaje, abre **More actions** (Más acciones) y elige **Masks**. Mientras el comando está activado, todos los mensajes tienen esta entrada, así que no delata ninguna máscara.
2. Cambia el texto de **Truth** (Verdad) y elige **Save** (Guardar). Con generación **Individual** también puedes activar personajes en **Who else knows the truth** (Quién más conoce la verdad).
3. Para quitar una máscara, elige **Remove** (Quitar). La frase se queda en el mensaje. Las respuestas posteriores ya no reciben la verdad.

Puedes escribir una máscara en tu propio mensaje o al editar cualquier mensaje. Cuando edites un mensaje que tiene una máscara, conserva su frase en el texto. Si borras o reescribes la frase, la máscara también desaparece.

> **Nota:** La verdad aún puede llegarte por otras vías. A un personaje se le puede escapar en una respuesta. Los agentes que leen susurros, como los trackers y Lorebook Keeper, también leen máscaras, y lo que escriben puede revelar la verdad. [Peek prompt](../chats/peek-prompt.md) muestra el prompt completo, con todas las verdades.

Los resúmenes del chat y [Advanced memory recall](../agents/advanced-memory.md) solo leen la frase. En una sala multijugador alojada, los invitados y los agentes también reciben solo la frase.

## Notas en un grupo Merged

Con la generación **Merged (narrator)** (Fusionado: narrador), una respuesta da voz a todos los personajes, así que el narrador guarda todas las notas y los recordatorios:

- Una nota que no nombra a ningún personaje es del propio narrador, para los hilos de la historia que quiere recordar. Si elegiste un **Narrator character**, la nota pertenece a ese personaje.
- El narrador también puede guardar una nota para un personaje, como sus secretos o planes. En el prompt, la nota se marca como conocida solo por ese personaje.
- Si cambias el grupo a generación **Individual**, cada nota vuelve a pertenecer a su dueño. Cada personaje vuelve a recibir solo sus propias notas, y el personaje narrador sigue leyéndolas todas.

<a id="your-private-notes"></a>

## Tus notas privadas

Activa **Personal notes** y escribe `[notes: content="your private note"]` en tu propio mensaje. Solo el narrador recibe estas notas, no los demás personajes ni los agentes compartidos. Usa los detalles de comandos del mensaje para editar o eliminar una. Si un personaje se desactiva o se quita del grupo, el narrador deja de recibir sus notas. Volver a activar el personaje las restaura.

También puedes guardar una nota en un mensaje:

1. Elige **Bookmark, pin or note** (Marcar, fijar o anotar) debajo del mensaje.
2. Escribe una **Private note** (Nota privada). De forma predeterminada se mantiene privada y no se envía al modelo.
3. Para compartirla con el modelo, activa **Show the note to the narrator character** (Mostrar la nota al personaje narrador) y elige un personaje. Solo ese personaje recibe la nota, junto a ese mensaje. Compartir requiere un chat individual o generación de grupo **Individual**.

**Remove note** (Eliminar nota) también deja de compartirla.

<a id="video-clips"></a>

## Clips de video

Antes de empezar: añade el agente Illustrator al chat y elige una conexión de video en **Scene videos** (Videos de escena) de Illustrator.

Activa **Video clips** para que los personajes puedan pedir un clip breve de un momento clave con `[video: subject="the moment" motion="what moves and how the camera moves" characters="names"]`. Se le indica al modelo que lo prefiera a `[illustrate]` cuando lo importante del momento sea el movimiento. El clip empieza desde la imagen que establece **First frame** (Primer fotograma) de Illustrator (una imagen nueva de Illustrator, el avatar o un sprite del personaje, o ninguna). Se reproduce en la respuesta cuando está listo. Los personajes solo pueden pedir un clip cuando **Video run interval** (Intervalo de generación de videos) lo permite, y cada clip cuenta para **Max videos per reply** (Máximo de videos por respuesta) (**Settings → Images & video → Video generation** (Configuración → Imágenes y video → Generación de video)).

<a id="character-interruptions"></a>

## Interrupciones de personajes

Activa **Interruptions** para que un personaje pueda cortar el último mensaje cuando encaje una interrupción. El comando es `[interrupt: part="a verbatim phrase of at least three words"]`. Marinara busca esa frase en el mensaje justo anterior a la respuesta, conserva el texto hasta ella y lo termina con una raya. El diálogo conserva su comilla de cierre. Si la frase falta o coincide dos veces, el mensaje se queda como está.

Para recuperar el original, abre la información de comandos de la respuesta y elige **Restore original message** (Restaurar el mensaje original). Regenerar restaura primero el original completo, así que la nueva respuesta puede volver a elegir. Elegir un swipe (respuesta alternativa) existente aplica la interrupción de ese swipe, salvo que lo hayas restaurado. Tus ediciones manuales posteriores se conservan.

## Guías relacionadas

- [Modo Roleplay: primeros pasos](getting-started.md)
- [Encuentros de combate (Roleplay)](combat-encounters.md)
- [Agente Illustrator](../media/illustrator-agent.md)
- [Referencia de comandos de barra](../chats/slash-commands.md)
- [Elegir qué comandos puede usar un personaje](../conversation/getting-started.md#choose-which-commands-a-character-can-use) (modo Conversation)
