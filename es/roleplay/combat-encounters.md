# Encuentros de combate (Roleplay)

Un encuentro de combate le da a una escena de Roleplay una pantalla de batalla por turnos, con barras de salud, listas de enemigos y del grupo, y un registro de combate. Es opcional. Un chat sin él se juega como un Roleplay normal. Game mode tiene su propio combate aparte: consulta [¿Qué combate es este?](../game/combat.md#which-combat-is-this).

## Activar el combate

Un agente es un ayudante que se ejecuta junto con las respuestas. El agente **Combat** añade la función de batalla. Está desactivado de forma predeterminada, así que lo activas en cada chat.

Antes de empezar: instala **Combat** desde **Agents → Agent organizer** (Agentes → Organizador de agentes).

1. Abre el chat. Abre **Chat settings** (Ajustes del chat) con el botón de controles deslizantes del chat.
2. Ve a **Agents**.
3. Activa **Enable agents** si está desactivado.
4. Añade el agente **Combat** desde las listas que hay debajo del interruptor.

Ahora aparece un botón **Encounter** (espadas cruzadas) sobre la caja de mensajes. Su tooltip (texto de ayuda) dice **Start combat encounter**.

Si no funcionó: sin el botón, el agente **Combat** no está activo en este chat. Para saber cómo funcionan los agentes, consulta [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md).

## Iniciar un encuentro

1. Haz clic en **Encounter**. Se abre la caja **Configure combat narrative**. En esta caja defines el estilo de escritura que usa la IA.
2. Elige el estilo para **Combat narration** (mientras ocurre la pelea) y para **Summary narration** (el resumen que se escribe en el chat cuando termina). Los dos grupos tienen los mismos cuatro ajustes, que se listan abajo. Los valores predeterminados funcionan, así que puedes hacer clic en **Begin combat** de inmediato.
3. Opcional: elige un **Spellbook**. Un spellbook es un lorebook (libro de trasfondo, un conjunto guardado de datos del mundo) que lista los hechizos y habilidades disponibles en la pelea. Déjalo en **None** si no usas ninguno.
4. Haz clic en **Begin combat**. Haz clic en **Cancel** para cerrar la caja sin una pelea.

Ves "Initializing combat encounter..." mientras la IA construye los enemigos, tu grupo, y sus ataques y objetos. Esto puede tardar unos segundos.

| Control de estilo | Opciones |
| --- | --- |
| Tiempo verbal | **Present tense** (presente), **Past tense** (pasado) |
| Persona | **First person** (primera persona), **Second person** (segunda persona), **Third person** (tercera persona) |
| Narración | **Omniscient** (omnisciente): lo sabe todo. **Limited** (limitado): sabe lo que sabe un personaje. |
| Punto de vista | Una caja de texto para el personaje cuyo punto de vista sigue la narración. Déjala en blanco para un narrador neutral. |

## Jugar tu turno

La pantalla **Combat encounter** tiene cuatro partes:

- **Enemies**: tarjetas con una barra de salud y efectos de estado.
- **Party**: tu bando. Tu propio personaje está marcado con **(you)**.
- **Combat log**: un registro de cada turno.
- **Your actions**: tus botones.

En tu turno, elige un ataque en **Attacks**, usa un objeto en **Items** o escribe una acción libre en **Custom action** y envíala, por ejemplo "I kick sand into the guard's eyes".

Cuando una acción necesita un objetivo, se abre **Select target**. Elige un enemigo o un aliado, o **All enemies** para un ataque de área. Las acciones que solo son de área se saltan este paso.

Mientras la IA resuelve el turno, ves "Processing action..." y tus botones quedan bloqueados. Se desbloquean cuando el turno termina.

Si no funcionó: si la IA devuelve datos que la app no puede leer, aparece una pantalla **Combat error**. Haz clic en **Close encounter** para salir de la pelea de forma segura y luego inicia una nueva.

## Terminar un encuentro

- **Conclude** en la barra superior termina la pelea antes de tiempo. Una caja pide confirmación y luego se escribe un resumen del combate en el chat.
- La **X** de la barra superior cierra y descarta la pelea, después de una caja de confirmación titulada **End combat**. No se escribe ningún resumen.
- Cuando un bando gana, un banner muestra **VICTORY**, **DEFEAT**, **FLED** o **INTERRUPTED**. Se escribe un resumen en el chat con tu estilo de **Summary narration**. Cuando esté listo, haz clic en **Close combat window**.

Si el resumen falla, el botón dice **Close anyway**. Haz clic en él para volver a la escena sin resumen.

## Dejar que los personajes inicien una pelea

Activa el comando **Combat** para que un personaje inicie una pelea con `[combat]` cuando la escena pase al combate. Consulta [Dejar que los personajes inicien una pelea](commands.md#let-characters-start-a-fight).

## En qué se diferencia del combate de Game mode

- Un encuentro de Roleplay lo inicias con **Encounter**, o lo inicia un personaje con el comando **Combat**. En Game mode, el Game Master (director del juego) inicia el combate cuando la historia lo requiere.
- El combate de Roleplay necesita el agente **Combat**. El combate de Game mode no.
- Los dos sistemas usan pantallas de batalla diferentes.

## Guías relacionadas

- [Roleplay mode: primeros pasos](getting-started.md)
- [Comandos de Roleplay](commands.md)
- [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md)
- [Referencia de agentes descargables](../agents/built-in-agents.md)
- [Combate de Game mode](../game/combat.md)
