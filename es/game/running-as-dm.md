# Game Mode: dirigir una partida como DM

Puedes dirigir una partida en lugar de dejar la historia en manos de la IA. Tú escribes las escenas y decides qué pasa. El Game Master (GM) de IA presenta tus escenas en pantalla y se encarga de las reglas, los dados, las fichas de personaje y los combates. En una partida compartida, quien la aloja es el DM.

<a id="choose-who-runs-the-game"></a>
## Elegir quién dirige la partida

En el asistente de configuración, el paso **Grupo** tiene la opción **Who runs the game** (Quién dirige la partida):

| Opción             | Qué haces                                                                          | Qué hace la IA                                                                              |
| ------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **AI Game Master** (Game Master de IA) | Interpretas a tu personaje.                                                                 | Dirige la historia, las reglas y los combates. Es la opción predeterminada.                                |
| **Co-DM**          | Juegas y también orientas la historia: le dices al GM qué pasa después y cuándo empiezan los combates. | Se encarga de las reglas, los dados y las fichas, y sigue tus indicaciones.                              |
| **You are the DM** (Tú eres el DM) | Escribes las escenas. No tienes un personaje en la historia.                                | Presenta tus escenas en pantalla y se encarga de las reglas, los dados, las fichas, los combates y las reacciones del grupo. |

Con **Co-DM** o **You are the DM**, aparecen dos ajustes más:

- **The AI can start fights too** (La IA también puede iniciar combates): cuando está desactivado, un combate solo empieza cuando tú lo indicas.
- **The AI plays the party's reactions** (La IA interpreta las reacciones del grupo) (solo con **You are the DM**): después de tu escena, los miembros del grupo que ningún jugador controla reaccionan dentro del personaje. Cuando está desactivado, solo dicen lo que escribes para ellos.

También puedes escribir una **Opening scene (optional)** (Escena inicial: opcional). La partida empieza con ese texto, palabra por palabra. Déjalo en blanco y la IA prepara solo el primer paso de tu historia y luego te cede el control.

<a id="write-your-story"></a>
## Escribir tu historia

En el paso **Objetivos**, **Your story (optional)** (Tu historia: opcional) contiene la trama que planeas: sus grandes momentos, villanos, secretos y cómo podría terminar. El GM la sigue y nunca la reescribe, y los demás jugadores nunca la ven. Si escribes los pasos como una lista, la pantalla del DM los muestra como tu plan de la historia.

Puedes cambiar quién dirige la partida y tu historia en cualquier momento en **Sesión → DM → Configuración**.

<a id="write-a-turn"></a>
## Escribir un turno

Cuando eres el DM, el cuadro de mensajes sirve para escribir tu turno como una escena. El GM la presenta en pantalla casi palabra por palabra y añade lo que implica: tiradas, cambios en los objetos y las fichas, cambios de escena y de música.

Pon lo que solo deba saber el GM entre paréntesis dobles, como `((the innkeeper is lying))`. El GM lo lee y nunca lo muestra en la historia. Los demás jugadores nunca lo ven, y tampoco lo leen los resúmenes de la historia, el agente que mantiene el lorebook ni los retratos.

Las **DM tools** (Herramientas del DM), encima del cuadro de mensajes, te ayudan a escribir:

- **Write draft** (Escribir borrador) escribe la siguiente escena a partir de tus notas para que la edites.
- **Polish** (Pulir) mejora la redacción de tu escena y conserva todo lo que sucede.
- **Ideas**, **Person** (Persona), **Fight** (Combate) y **Recap** (Resumen) sugieren lo que podría pasar después, crean a alguien nuevo, diseñan un combate para el grupo o resumen la historia hasta el momento.
- **Make something happen** (Hacer que pase algo) añade una acción a tu turno: pedir una prueba, iniciar un combate, dar o quitar un objeto, curar o herir a alguien, dar una recompensa, cambiar la escena, hacer entrar a alguien o terminar la sesión. Una prueba puede ser oculta: el GM compara la habilidad del personaje con la dificultad sin tirar dados, y los jugadores nunca la ven.

<a id="the-dm-screen"></a>
## La pantalla del DM

Pulsa `Shift+D` o haz clic en **DM screen** (Pantalla del DM), en las herramientas del DM, para abrir la pantalla del DM sobre la partida. `Esc` te devuelve a la historia. Muestra lo siguiente:

- **Grupo**: la salud de cada miembro y acciones con un solo toque.
- **Story plan** (Plan de la historia): los pasos de tu historia o los objetivos de una Experience. Marca el paso en el que se encuentra la historia y se le informa al GM.
- **People met** (Personajes conocidos) y **Lugares**, agrupados por ubicación, con el lugar del grupo primero. **Add person** (Añadir persona) añade a alguien a la partida, con un secreto que solo conoce el GM.
- **Prepared fights** (Combates preparados): los combates de una Experience y los que guardaste, listos para empezar.
- **My notes** (Mis notas): notas privadas que solo tú ves. Nunca se envían al GM.

Los enlaces de la pantalla abren el editor de datos del juego, donde puedes cambiar misiones, combates, personajes y el arco narrativo de la IA.

<a id="fights"></a>
## Combates

Con el estilo de combate **Narrado**, un combate se desarrolla en tus escenas. El GM juega los turnos de los enemigos que dejas sin definir, siguiendo las reglas, pero nunca decide cómo termina el combate. Eso lo decides tú.

Mientras hay un combate narrado en curso, la pantalla del DM muestra un **Fight tracker** (Tracker de combate): la ronda, la salud y el estado de cada enemigo, y si sigue en el combate. Al iniciar un combate preparado, se rellena. El GM ve tus cifras en cada turno y narra a partir de ellas. Para terminar, usa **End fight** (Terminar combate): **Party wins** (El grupo gana), **Foes give up** (Los enemigos se rinden), **Party escapes** (El grupo escapa) o **Party loses** (El grupo pierde).

Con los demás estilos de combate, las peleas usan su pantalla de batalla habitual. Consulta [Game Mode: combate](combat.md).

<a id="related-guides"></a>
## Guías relacionadas

- [Game Mode: primeros pasos](getting-started.md)
- [Game Mode: ajustes de historia](story-settings.md)
- [Game Mode: combate](combat.md)
- [Game Mode: sesiones y partidas guardadas](sessions-and-saves.md)
