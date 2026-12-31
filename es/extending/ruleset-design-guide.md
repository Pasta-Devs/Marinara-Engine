# Guía de diseño de conjuntos de reglas

<a id="ruleset-creators-guide"></a>

Usa esta página para planificar un conjunto de reglas de Game mode para tu propio sistema de mesa antes de abrir las páginas de referencia. Explica cómo encajan las partes de un conjunto de reglas, qué decisiones importan más y qué aprendimos al convertir 16 sistemas muy diferentes. Para empezar, probar y compartir un archivo de conjunto de reglas, y para ver las páginas de referencia en orden de lectura, consulta [Escribir conjuntos de reglas de Game mode](writing-rulesets.md). Cada sección siguiente enlaza la página que resume.

El Engine tira cada prueba, aplica cada cambio de ficha y puede resolver peleas completas según tus reglas. Diseñas rellenando las mecánicas que el Engine ya conoce. Si tu sistema necesita algo que le falta al Engine, [abre una incidencia](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) en el repositorio del Engine y explica qué necesitan tus reglas.

Un número entre paréntesis después de una clave, como (1.135), indica la versión menor de Capability API que la añadió. Un paquete que usa la clave declara esa versión menor o una posterior. Si no se muestra ningún número, la página de referencia enlazada lo indica (consulta [Versionado, pruebas y publicación](#versioning-testing-and-publishing)).

Es fácil confundir dos términos:

- **Turn-based**, **Tactical**, **Choose Your Action** y **Narrated** son _tipos de combate_ (`combat.styles` en un archivo de conjunto de reglas, donde Turn-based tiene el id `classic`). Un tipo de combate decide cómo se juega una pelea: desde un menú, en un tablero, como unas pocas decisiones importantes o en la historia. Choose Your Action necesita un conjunto de reglas con un bloque `cya` o las clases MRPG propias de Marinara. [Elegir los tipos de combate para tu conjunto de reglas](#choose-the-combat-types-for-your-ruleset) explica los cuatro.
- **Las reglas propias de Marinara** son las que usa una partida cuando no tiene conjunto de reglas. Un conjunto de reglas las sustituye.

## Anatomía de un conjunto de reglas

Un conjunto de reglas es un archivo JSON que se valida entero al importarlo. Los conjuntos de reglas más grandes separan sus catálogos y traducciones en un archivo de paquete. [Escribir conjuntos de reglas de Game mode](writing-rulesets.md) tiene lo que necesitas para empezar:

- los [archivos de ejemplo](writing-rulesets.md#start-a-ruleset) para copiar y la línea `$schema` que ofrece autocompletado y comprobaciones de errores de escritura en tu editor
- [Partes del archivo](writing-rulesets.md#parts-of-the-file): cada clave de nivel superior, el límite de tamaño y las reglas de los id
- el [archivo de paquete](writing-rulesets.md#as-a-package-file) y dónde se guarda cada tipo de conjunto de reglas compartido

Dos reglas dan forma al diseño desde el principio. Mantén los id estables una vez que publiques, porque los personajes guardados, otros conjuntos de reglas que toman prestados tus catálogos y las superposiciones de Experience apuntan a ellos. Y todo lo que llega al modelo (nombres, etiquetas, texto del Game Master) ocupa una sola línea, sin corchetes y sin `{{` ni `}}`.

<a id="checks-dice-and-the-sheet"></a>

## Pruebas, dados y la ficha

Tu primera decisión, y la más importante, es `resolution.kind`, porque todo lo demás se interpreta a través de ella. El Game Master solo nombra una habilidad y una dificultad. El Engine tira los dados, hace los cálculos con la ficha y le dice el resultado al modelo, así que nunca escribas texto del Game Master que le pida al modelo hacer cálculos.

| Tipo           | Cómo tira                                                                                                                             | Sistemas para los que encaja                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `dice-sum`     | Tira dados, suma números de la ficha e iguala o supera una dificultad. Admite caras personalizadas, cadenas abiertas y dados explosivos                | Juegos d20, 2d6 más atributo, Fate (4dF con caras −1/0/+1), Rolemaster  |
| `dice-pool`    | Tira una cantidad de dados que toma de la ficha y cuenta los que alcanzan un objetivo. El objetivo puede venir de la ficha, por prueba, por encima o por debajo | World of Darkness, Exalted, juegos similares a Shadowrun, Lasers & Feelings     |
| `dice-highest` | Tira una reserva y lee el dado más alto, o suma los pocos más altos. Admite una regla de cero dados y un segundo conjunto de dados "oscuros"                        | Blades in the Dark y otros juegos Forged in the Dark, Trophy Dark |
| `roll-against` | Saca un resultado igual o inferior (o superior) al número de la ficha                                                                                            | Call of Cthulhu, GURPS, BRP, X-in-6 de la vieja escuela                     |
| `symbol-pool`  | Forma y mejora dados narrativos, cancela los símbolos opuestos                                                                                | Genesys y similares                                                |

Después añade lo que necesite tu sistema. Todo está en [Pruebas de conjuntos de reglas](ruleset-checks.md):

- **Franjas de resultado** (`resolution.outcomes`, 1.135): de dos a ocho resultados con etiqueta según el margen, el total o (en una prueba `roll-against` de valor máximo) una fracción del objetivo, como grados de éxito, "éxito con un coste" o éxitos difíciles y extremos. Cada franja puede llevar una línea que le diga al Game Master qué significa en la mesa. Esta fue la función que más sistemas necesitaron entre los que convertimos.
- **Pruebas que tiran a su manera** (`resolution.overrides`, 1.140): unas cuantas habilidades con dados diferentes, como habilidades de ladrón con d100 y Abrir puertas con d6 en un juego d20.
- **Gastar para cambiar una tirada** (`resolution.spend`) y repeticiones gratuitas (`resolution.reroll`): fuerza de voluntad para un éxito, Suerte, puntos de héroe. `perCheck` limita lo que puede comprar una tirada, así que una reserva llena no puede comprar un resultado seguro.
- **Un amuleto que cambia una tirada**: pon `mechanics.check` en la entrada de catálogo que eligió un personaje, pagado con el coste propio de esa entrada.

**Lo que una prueba todavía no puede hacer.** Reservas enfrentadas (se comparan dos tiradas) y reservas de suma con un dado salvaje, como en OpenD6. Consulta [Qué puede y qué no puede hacer un conjunto de reglas](writing-rulesets.md#what-a-ruleset-can-and-cannot-do) para saber cómo pedir un nuevo tipo de resolución.

**La ficha** ([Fichas de conjuntos de reglas](ruleset-sheets.md)) contiene atributos, habilidades, campos, listas y valores derivados, más el estado activo que el Engine cambia durante la partida:

- **Reservas** como puntos de golpe, fuerza de voluntad, motas o espacios de conjuro, que se gastan y restauran mediante comandos de ficha y descansos.
- **Contadores** como estrés, Ruina o XP, con activadores cuando se llenan.
- **Contadores de heridas**, para una salud que se expresa en niveles con nombre o casillas numeradas en vez de un número, con penalizaciones a las tiradas.
- **Estados vivos** como una forma, una postura o el ánima, que pueden cambiar las tiradas mientras están activos.
- **Ficha del grupo y relojes**: una tripulación, una nave o puntos de historia compartidos, y relojes de progreso (4, 6 u 8 segmentos de forma predeterminada, cualquier tamaño de 2 a 12).

El Game Master cambia la ficha mediante comandos de ficha que el Engine le enseña automáticamente, con tus propios IDs, así que no los explicas en `gm.sheetGuidance`. El avance permanente (XP, puntos nuevos, subidas de nivel) usa comandos de ficha de catálogo; consulta [Catálogos de conjuntos de reglas](ruleset-catalogs.md).

**Crear personajes.** El [creador de personajes](ruleset-character-builder.md) guía al jugador por los pasos que defines: origen y clase, puntuaciones (tiradas, compradas o asignadas), competencias, conjuros, equipo y dinero inicial, con comprobaciones de legalidad y creación compartida del grupo. Los catálogos pueden tomar prestado el catálogo de otro conjunto de reglas instalado con `from` (1.220), así que una variante de 5e puede reutilizar las criaturas y los conjuros del SRD en vez de copiarlos.

**Texto del Game Master.** `gm.checkGuidance` y `gm.sheetGuidance` (1,500 caracteres cada uno) se envían cada turno, así que mantenlos breves. `gm.worldGuidance` se lee una vez, cuando se crea el mundo ("sin pólvora", "la magia es escasa"). `gmReference` contiene hasta 16,000 caracteres de reglas más completas en el prompt (las instrucciones enviadas a la IA) de sistema estable. `gm.sheetSummary` elige lo que ve el modelo por personaje, y todo lo que aparece ahí cuesta tokens (fragmentos de texto) cada turno. Escríbelo todo con tus propias palabras, nunca copies texto del manual de reglas.

<a id="combat"></a>

## Combate

Primero hay que tomar dos decisiones: qué tipos de combate ofrece tu conjunto de reglas y hasta dónde se aplican sus reglas en una pelea.

<a id="choose-the-combat-types-for-your-ruleset"></a>
### Elegir los tipos de combate para tu conjunto de reglas

Una partida con tu conjunto de reglas se juega con uno de cuatro tipos de combate. El jugador elige uno al crear la partida, y tú decides cuáles puede elegir. Lee esta sección antes de escribir `combat.styles`, o dásela al agente que escribe el conjunto de reglas por ti.

| Tipo de combate | Qué hace el jugador | Quién aplica tus reglas | Bloque que necesita | Id |
| --- | --- | --- | --- | --- |
| **Turn-based** | Elige acciones de un menú, en orden de turnos, sin tablero | El Engine, a partir de tu bloque `combat` | `combat` | `classic` |
| **Tactical** | Mueve combatientes en un tablero de casillas cuadradas o hexagonales y elige acciones | El Engine, a partir de tu bloque `combat` | `combat` con `distance`, y movimiento en la ficha o en las criaturas | `tactical` |
| **Choose Your Action** | Elige una acción con consecuencias reales, y el objetivo puede responder | El Engine, a partir de tu bloque `cya` | `cya` | `cya` |
| **Narrated** | Escribe lo que hace su personaje en el chat normal | El Game Master, con ayuda de la ficha, tus pruebas y los dados del Engine | Ninguno | `narrated` |

**Turn-based** resuelve cada ataque, salvación, coste y estado con tus cifras, pero no lleva la cuenta de dónde está cada personaje.

- **Elígelo cuando** las peleas tengan turnos o rondas, se tiren ataques y defensas, los personajes gasten recursos para hacer más cosas y la distancia sea una idea aproximada como "cerca" o "lejos". También sirve para reglas donde todos declaran una acción antes de que alguien actúe y reglas con alcances que tienen nombre en lugar de medidas.
- **Déjalo fuera cuando** las capacidades importantes dependan de posiciones exactas. Las áreas, el alcance, el flanqueo y el movimiento no tienen efecto sin un tablero.

**Tactical** añade un tablero a las mismas reglas. El Engine mide el movimiento, el alcance, la cobertura, las áreas y quién está junto a quién.

- **Elígelo cuando** tus reglas midan distancias en pies, metros, casillas cuadradas o hexagonales, y muchas capacidades sirvan para empujar, rodear, bloquear, ponerse a cubierto o golpear un área.
- **Déjalo fuera cuando** tus reglas nunca digan cuánto puede moverse alguien o una pelea deba terminar en unas pocas tiradas. Un tablero alarga una pelea corta, y una capacidad que no depende de la posición no le da al jugador nada que hacer en él.

**Choose Your Action** trata una pelea como una breve serie de decisiones importantes. El jugador elige una acción y un objetivo, ve las probabilidades y el coste, y el objetivo puede esquivar, contraatacar o ponerse a cubierto. Una tirada puede resolver mucho y también puede costarle algo a quien gana.

- **Elígelo cuando** una tirada cubra todo un intercambio, recibir una herida se traduzca en marcas, consecuencias o estados más que en una larga barra de salud, los jugadores puedan conceder la victoria, tentar a la suerte o pagar para cambiar un resultado, o los enemigos sean peligros que superar y puedan no tener salud alguna. Va bien para el terror, la investigación y el drama.
- **Déjalo fuera cuando** tus peleas se basen en largas listas de ataques, conjuros y recursos por turno. Turn-based los muestra mejor.

**Narrated** no tiene pantalla de batalla. El jugador escribe y el Game Master cuenta la pelea en la historia. Si tu conjunto de reglas tiene un bloque `combat` y un bestiario, el Engine sigue tirando los ataques del grupo a partir de sus fichas, elige lo que hace cada enemigo, anota las heridas y los costes en las fichas y lleva la cuenta de la salud de los enemigos.

- **Elígelo cuando** las peleas sean poco frecuentes, rápidas o parte de la escena, y un personaje haga una o dos cosas claras en una ronda. También sirve para un conjunto de reglas que no tenga reglas de combate propias. Ofrécelo también junto a otro tipo, porque algunos jugadores quieren la historia sin una pantalla de batalla.
- **Déjalo fuera cuando** un turno conste de varias acciones pequeñas, los personajes reaccionen a menudo fuera de su turno, una tirada compre a menudo una pequeña bonificación o penalización para la siguiente tirada de otra persona, o la distancia decida lo que es posible. El Game Master cuenta una escena en cada respuesta, así que los pasos pequeños, las reacciones y las bonificaciones breves se pierden, y no hay tablero donde medir.

**Prueba rápida.** Recorre estas preguntas en orden. El primer "sí" indica tu tipo de combate principal:

1. ¿La mayoría de las capacidades dejan de tener sentido sin un mapa? Usa Tactical.
2. ¿Un turno tiene varias partes que gastar, como acciones, puntos o conjuros? Usa Turn-based y añade Tactical si tus reglas también miden distancias.
3. ¿Una tirada decide todo un intercambio, con un coste o consecuencia? Usa Choose Your Action.
4. ¿Tu conjunto de reglas no tiene reglas de combate? Usa Narrated.

Después añade todos los demás tipos con los que tus reglas puedan jugarse fielmente. Limita tu conjunto de reglas a un solo tipo únicamente cuando los demás rompan u oculten sus reglas, porque cada tipo que dejas fuera es una forma menos de que los jugadores usen tu conjunto.

**Escribe el límite.** Añade los id como `styles` al bloque `combat` que ya tienes. El bloque sigue necesitando sus otras claves, como `kind`, `health` y `defense`. Por ejemplo, un conjunto de reglas para peleas sin tablero añade:

```json
"styles": ["classic", "narrated"]
```

- Sin `styles`, un conjunto de reglas con un bloque `combat` ofrece Turn-based, Tactical y Narrated, y Choose Your Action si también tiene un bloque `cya`. Una partida Tactical no tiene tablero si `combat` no tiene `distance`.
- Un conjunto de reglas con un bloque `cya` y sin bloque `combat` ofrece Choose Your Action y Narrated. No necesita ninguna lista.
- Un conjunto de reglas con ambos bloques siempre ofrece Choose Your Action, aunque `styles` lo deje fuera. Para dejarlo fuera, elimina el bloque `cya`.

[Qué estilos puede usar una partida](ruleset-combat.md#positions-a-fight-on-a-board) tiene las reglas exactas, como lo que ocurre con las partidas guardadas con un tipo que dejas fuera. Las claves de un bloque `cya` se enumeran en [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights). Para comprobar tu elección, juega la misma pelea en cada tipo que incluyas. Si a menudo el jugador no tiene nada útil que elegir o el Game Master tiene que corregir el resultado, deja ese tipo fuera.

<a id="choose-how-deep-your-rules-go"></a>
### Elegir hasta dónde se aplican tus reglas

Un conjunto de reglas participa en las peleas con uno de cuatro grados de profundidad. Puedes empezar con poca profundidad y aumentarla después. Elige según cuánto de la identidad de tu sistema reside en sus peleas.

| Profundidad          | Qué escribes                                                                        | Qué ocurre en una pelea                                                                                                                                   | Adecuado para                                                          |
| -------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Ninguna           | Sin bloque `battle`, `combat` ni `cya`                                                         | El combate Turn-based o Tactical propio de Marinara crea a los combatientes por su cuenta. La ficha no cambia                                                              | Sistemas narrativos donde las peleas son ficción |
| Prestar la ficha | Un bloque `battle`: reserva de salud, reserva de energía opcional, espacios de conjuro, hasta 8 listas de habilidades | Los cálculos y dados de Marinara, pero cada barra de salud empieza con la misma proporción de salud que tiene la ficha, y el resultado se vuelve a escribir en ella                                  | Sistemas ligeros que quieren consecuencias duraderas                     |
| Tus propias reglas | Un bloque `combat`                                                                      | Tus dados resuelven cada ataque, salvación y enfrentamiento. Los oponentes vienen de tu bestiario o escala de amenaza, y cada coste se escribe en la ficha al producirse | Sistemas tácticos con muchas reglas (5e, Pathfinder, Storyteller, Genesys)   |
| Pocas tiradas decisivas | Un bloque `cya` | Una acción a la vez, una respuesta de su objetivo y tus dados deciden. El daño puede ser salud, casillas, consecuencias o etapas de un peligro | Terror, investigación y drama |

**El bloque `combat`** configura uno de los tres tipos integrados en el Engine: `attack-vs-defense` (dados contra un número de defensa), `dice-pool` (tus reservas, contando éxitos) o `symbol-pool` (dados narrativos con gastos, 1.382). Lo esencial es `health` (una reserva que disminuye, un contador de heridas que se marca o un contador simple que se llena, 1.383), `defense`, `initiative`, `attackRoll` (solo para `attack-vs-defense`; los otros dos lo rechazan), una `economy` de acciones y las listas que se convierten en `attacks` y `abilities`. Un bloque pequeño puede ocupar unas 25 líneas; el bloque recortado de Ember Roads en [Combate de conjuntos de reglas](ruleset-combat.md#combat-a-fight-your-own-rules-resolve) es una buena plantilla.

Más allá de lo esencial, añade lo que necesite tu sistema:

- **Estados**, con efectos de una lista cerrada, como cambios en la defensa, las tiradas de ataque, las salvaciones, los enfrentamientos, la velocidad, la salud máxima y el daño infligido y recibido.
- **Salvaciones**, concentración, reglas de agonía y reacciones que se activan en **ventanas** (una entrada puede esperar a `used`, `aimed`, `attacked`, `hit`, `harmed`, `caught`, `falls` o `turn-start`).
- **Enfrentamientos** para agarrar, empujar y liberarse.
- **Criaturas**: un catálogo de bestiario que lee la pelea, con bloques de estadísticas, acciones, sentidos y lanzamiento de conjuros. Una **escala de amenaza** permite al Game Master inventar un oponente para una pelea, y `combat.threat.budget` (1.803) crea encuentros con un presupuesto de experiencia por dificultad.
- **Mecánicas de las entradas** en las entradas de catálogo: formas de área, zonas duraderas, muros, invocaciones, curas y sentidos. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).

**Turn-based o Tactical.** Tus propias peleas solo tienen tablero si `combat` declara `distance` (`label`, `perCell`) y la ficha o las criaturas dan movimiento. Sin ellos, una partida Tactical sigue usando tus reglas sin tablero (teatro de la mente). Si tus reglas dependen de la posición (áreas, alcance, flanqueo), establece `"styles": ["tactical"]` (1.379) para que cada partida con tu conjunto de reglas tenga un tablero.

**El arte de criaturas** es independiente de las reglas: un [paquete de criaturas](writing-creature-packs.md) (`.creatures.json`, más fácil de crear en Pixelforge) dibuja tu bestiario en el tablero Tactical haciendo coincidir los IDs de criatura. Lo que no tiene arte conserva una ficha.

**Los límites conocidos** se enumeran en [Todavía no](ruleset-combat.md#not-yet). Los que más afectaron a las conversiones fueron las tiradas de defensa enfrentadas (Esquivar y Contraatacar, Parar y Bloquear), las localizaciones de impacto, la iniciativa por bando y las reacciones a reacciones. El Game Master los narra junto con la pelea del Engine.

## La IA de combate: mentes, temperamentos y quién controla a los oponentes

El Engine controla a cada oponente y compañero de IA que no controle nadie más, sin una llamada al modelo por turno. Es independiente del conjunto de reglas: la probamos con conversiones de Storyteller, Exalted, juegos de la vieja escuela, Call of Cthulhu, GURPS y Genesys, además de 5e. Funciona sin ninguna de las claves siguientes; estas hacen que cada criatura pelee a su manera. Todas están en [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md), y el diseño está en [IA de combate de Game mode](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-combat-ai.md).

| Clave                                                               | Qué controla                                                                                                                                                                                                          | API            |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `mind` en una criatura, o niveles de `combat.minds` basados en un atributo | Con qué inteligencia pelea: `mindless`, `instinct`, `cunning`, `tactical`, `genius`. Las bestias usan instinto de forma predeterminada; los constructos y cienos carecen de mente                                                                        | 1.761          |
| `behavior.temperament`                                            | Cómo pelea: reckless, cautious, opportunistic, protective, supportive, disciplined, cowardly, patient, methodical, coordinated                                                                                         | 1.763          |
| Temperamentos solo por la historia                                           | `fanatical` (nunca pierde el valor), `arrogant` (se contiene, levanta el vuelo cuando es legendaria y está perdiendo), `territorial`, `cruel`, `honourable` (ofrece Surrender (Rendirse) al grupo), `hungry` (se lleva a una víctima arrastrando). Nunca se asignan al azar | 1.778 a 1.784 |
| `behavior.role`                                                   | bruiser, bulwark, skirmisher, marksman, spellcaster, supporter, controller, `solo` (1.776). Se asigna según sus capacidades si no se indica                                                                                            | 1.763          |
| `behavior.targets`, `opens`, `pack`, `ambush`                     | Prioridades de objetivo, un movimiento inicial, tácticas de manada, esperar escondida                                                                                                                                                       | 1.763          |
| `behavior.shifts`                                                 | Un temperamento que cambia al quedar ensangrentada, caer un aliado, caer el líder o quedar acorralada                                                                                                                                 | 1.779          |
| `combat.morale`                                                   | Cuándo y cómo hacen pruebas de moral los enemigos (2d6 por debajo de una puntuación, o una salvación), y quién se rinde                                                                                                                                    | 1.762, 1.775   |
| `gm.opposition: "game-master"`                                    | El Game Master controla a cada oponente, eligiendo entre las opciones legales del Engine, con el Engine como respaldo                                                                                                                | 1.774          |

`behavior` puede estar en todo el bloque `combat`, en un tipo de criatura o en un bloque de estadísticas, y cada uno tiene prioridad sobre el anterior. Ejemplos del SRD: un lobo `{"targets": ["wounded"], "pack": true}`, un goblin `{"temperament": "cowardly", "targets": ["weakest"]}`, un necrófago `{"ambush": true}`.

**Para peleas en tablero, la IA necesita** `combat.distance`, movimiento (`combat.economy.movement` o un `speed` de criatura), un `range` en los ataques a distancia y las filas de armas, y un `area` en todo lo que alcance una zona. Sin alcance, una pistola solo funciona a la distancia de un brazo. Sin áreas, la IA nunca se dispersa.

**Sistemas narrativos.** De forma predeterminada, el Engine controla a los enemigos ordinarios y el Game Master controla a los jefes. Para un sistema cuya oposición es ficción en vez de daño (Fate, Blades, Trophy, Lasers & Feelings), `gm.opposition: "game-master"` permite al modelo interpretar a cada oponente según su personaje. Solo tiene efecto en una partida configurada con **GM directs bosses** (El GM dirige a los jefes) activado, que es el valor predeterminado, porque ese es el consentimiento del jugador para las llamadas al modelo durante las peleas.

**Sin un bloque de combate**, tus partidas siguen teniendo moral en las peleas Turn-based y Tactical: cada enemigo que no sea jefe ni carezca de mente obtiene una puntuación de 2 a 12 según su mente y temperamento, y los enemigos inteligentes pueden rendirse. Quien escribe el encuentro puede marcar el `leader` de un bando.

**Temperamento del grupo.** Cada miembro del grupo recibe un temperamento a partir de su Description (Descripción) cuando empieza una partida, y solo cambia por motivos de la historia en la revisión de final de sesión. Los compañeros de IA pelean según ese temperamento. Un conjunto de reglas no lo establece, pero tu texto del Game Master puede hacer referencia a él.

<a id="layers-overlays-and-migrations"></a>

## Capas, superposiciones y migraciones

Tres mecanismos cambian un conjunto de reglas sin bifurcarlo. Usa una capa para una variante que elige el jugador, una superposición para contenido que pertenece a una aventura y una migración cuando cambias la estructura de la ficha.

**Las capas** (`layers`, hasta 12) son interruptores en el asistente New game (Nueva partida), fijos durante toda la vida de esa partida. Una capa solo puede restringir o sustituir lo que ya tiene tu conjunto de reglas, o añadir texto, nunca añadir reglas:

- añadir orientación del Game Master (`gm.guidance`, `gm.worldGuidance`; 4,000 caracteres por capa);
- quitar valores de un campo enumerado, sustituir la escala de dificultades u ocultar entradas de catálogo mediante un filtro declarado;
- quitar monedas (1.64), quitar vendedores del mercado, marcar objetos como no disponibles para la venta o cambiar tablas de botín (1.813);
- declarar `conflicts` con otras capas.

Una capa no puede añadir un campo, valor, habilidad, reserva, descanso, vendedor ni tabla de botín, cambiar el tipo de resolución ni tocar los números de combate. Los personajes conservan todo lo que quita una capa. La capa **Low magic** (Magia escasa) del SRD es un buen modelo: conjuros limitados al nivel 5, objetos mágicos que se encuentran rara vez y nunca se venden en tiendas, criaturas de mucha magia fuera de los encuentros aleatorios y orientación del mundo que pide al Game Master explicar por qué la magia es escasa. Otros autores pueden copiarla. Todavía no se admiten capas escritas para el conjunto de reglas de otra persona.

**Las superposiciones** (1.355) permiten que el paquete de mapas de una Experience añada criaturas, estados, estados de ficha, objetos y contadores (1.367) a tu conjunto de reglas mientras esa Experience esté activa. Mantén los monstruos y el botín específicos de la aventura en una superposición, no en tu conjunto de reglas base. Una superposición que reutiliza uno de tus IDs, o que no encaja, se omite entera, lo que es otro motivo para mantener los IDs estables. Referencia: [superposiciones de conjuntos de reglas](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/optional-agent-packages.md#capability-api-1355-ruleset-overlays).

**Las migraciones** (`sheet.migrations`, 1.77) indican cómo se trasladan los personajes guardados cuando renombras un campo, divides un nivel en niveles por clase o divides una reserva. Añadir elementos no necesita migración; aumenta `sheet.version` cuando cambia la estructura de la ficha. Referencia: [Capas, traducciones y migraciones](ruleset-layers-and-translations.md).

## Traducciones

Escribe el conjunto de reglas en inglés y distribuye cada otro idioma como su propio archivo de traducción (1.811). Las traducciones solo cambian lo que se muestra: las reglas, los comandos de ficha y todo lo que se le dice al Game Master se mantienen en inglés, así que una traducción nunca puede romper una partida.

Una traducción usa la cadena en inglés como clave, palabra por palabra:

```json
{
  "_meta": { "locale": "ru", "direction": "ltr" },
  "package": { "name": "5e (SRD 5.1)" },
  "ruleset": { "Prone": "Лежащий", "Fire Bolt": "Огненный снаряд", "Goblin": "Гоблин" }
}
```

- Los códigos de idioma coinciden con los del propio Engine (`ru`, `pt-BR`, `zh-Hans`). Una cadena ausente o vacía se muestra en inglés, y `pt-BR` recurre primero a `pt` como respaldo.
- **En un archivo de paquete compartido**, ponlas en `locales/<language>.json`, hasta 40 de 8 MB cada una. La importación solo conserva el idioma actual del Engine; para cambiarlo, cambia el idioma y vuelve a importar.
- **En el catálogo oficial**, cada idioma es un paquete separado, `<id>-<version>.<language>.json`, enumerado en `locales` en la entrada del catálogo con su URL, sha256, tamaño y un nombre y descripción de tienda traducidos. El Engine descarga solo el paquete de su idioma actual y lo sustituye cuando cambia el idioma. Incluir los 11 idiomas del SRD en un solo archivo aumentó la descarga de 7 MB a 34 MB, por eso los paquetes están separados.
- Una traducción corregida no necesita una nueva `version`.

El paquete del SRD distribuye 11 idiomas de esta forma y es el modelo que debes copiar. Referencia: [Traducciones](ruleset-layers-and-translations.md#translations).

## El paquete de 5e (SRD 5.1): un ejemplo de tamaño completo

El [paquete ruleset-5e-2014](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014) en Marinara-Agents usa casi todas las funciones de esta página, así que consúltalo cuando quieras ver una clave en uso real. Cosas que vale la pena copiar:

- **Distribución**: `ruleset.json` más un archivo por catálogo en `catalogs/` (criaturas, conjuros, objetos mágicos y más), integrados en un paquete `.ruleset.json`. Sus archivos README y MODELING.md explican cómo se modeló cada regla.
- **Licencias**: atribución CC BY 4.0 en `license`, una línea de "sin afiliación" y ningún nombre de producto registrado en ninguna parte.
- **Combate completo**: un bloque d20 `attack-vs-defense` con presupuestos de acción, acción adicional y reacción, concentración, reacciones como Shield y Counterspell, un tablero, un bestiario completo con mentes y temperamentos, y un presupuesto de encuentro.
- **Creador**: raza, clase, puntuaciones tiradas o compradas, competencias, conjuros y equipo inicial.
- **Una capa** (Low magic) y **11 traducciones** como paquetes bajo demanda.
- **IDs estables**: otros conjuntos de reglas toman prestados sus conjuros y criaturas, así que sus IDs nunca cambian.
- **Pruebas de regresión** que se ejecutan como su propia tarea de CI con cada cambio.

Si tu sistema es una variante de d20, considera tomar prestados sus catálogos con `from` (1.220) en vez de copiarlos.

## Diseñar sistemas similares: lo que nos enseñaron las conversiones

Convertimos 16 sistemas de una colección de la comunidad a este formato, desde juegos narrativos de reglas ligeras hasta Rolemaster. La lección principal: aquí un conjunto de reglas se aplica, no se sugiere. El Engine tira cada prueba y aplica cada cambio de ficha, así que todo lo que dejas en "el GM se encargará" queda realmente sin resolver. Decide pronto qué controla el Engine y qué narra el Game Master.

| Familia de sistemas      | Ejemplos                            | Resolución     | Claves que lo hicieron funcionar                                                                                                       | A cargo del Game Master                                                      |
| ------------------ | ----------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Sistemas d20 y d% con muchas reglas  | 5e, Pathfinder 2e, Rolemaster       | `dice-sum`     | Franjas de resultado para grados de éxito; `openEnded` y `unmodified` para Rolemaster; `gmReference` para tablas grandes              | Tipos de bonificación no acumulables de Pathfinder; tablas de críticos de Rolemaster más allá de las franjas |
| Vieja escuela         | OSE                                 | `dice-sum`     | `resolution.overrides` para habilidades de ladrón (d100) y X-in-6 (d6); moral con 2d6                                                   | Iniciativa por bando (se juega como individual)                                       |
| Tirada igual o inferior         | Call of Cthulhu 7e, GURPS Lite      | `roll-against` | `against`, dados `tens` de bonificación y penalización, caras críticas, franjas difíciles y extremas                                             | Esquivar, Contraatacar y Parar enfrentados; localizaciones de impacto de GURPS                        |
| Reservas de Storyteller  | V20, W20, Exalted 3e, Exalted WoD   | `dice-pool`    | Contadores de heridas con penalizaciones, estados vivos (formas, ánima), excepciones para los resultados de 1 que no cancelan, un bloque `combat` basado en reservas    | Disciplinas y Dones de área salvo que se escriban como entradas                         |
| Forged in the Dark | Blades in the Dark, Trophy Dark     | `dice-highest` | `keep`, `zeroDice`, un conjunto de dados `dark`, franjas (6 / 4 a 5 / 1 a 3), contadores con `onFull`, relojes, una ficha de grupo para la tripulación | Peleas, mediante `gm.opposition: "game-master"`                               |
| Reservas con posturas       | Lasers & Feelings, un juego original | `dice-pool`    | `target` leído de la ficha, `stances` (por debajo o por encima), `exact` para una coincidencia exacta, una ficha de grupo para la nave               | Peleas, como ficción                                                           |
| Fate               | Fate Core                           | `dice-sum`     | Caras personalizadas para 4dF, franjas para un empate y un éxito con estilo                                                                 | Invocaciones y forzados como historia; peleas como ficción                              |
| Dados narrativos     | Genesys                             | `symbol-pool`  | `combat.kind: "symbol-pool"` con `symbols.spends`, absorción y salud en un contador de Heridas que se llena                               | Gastos en pruebas fuera de las peleas                                              |

**Consejos prácticos de esas conversiones:**

1. **Empieza por los dados, después la ficha y después el texto del Game Master.** Consigue que una prueba se tire correctamente antes de añadir catálogos o combate.
2. **Usa franjas de resultado dondequiera que tu sistema las tenga.** El `text` de cada franja le dice al modelo qué ocurre en la mesa, lo que es especialmente importante para los sistemas narrativos.
3. **Prefiere no tener bloque de combate a tener uno medio correcto.** Un sistema narrativo se juega mejor con las peleas propias de Marinara (o con oposición del Game Master) que con un bloque de combate que modela sus reglas a medias.
4. **Si escribes combate, dale lo básico para el tablero**: `distance`, movimiento, alcances en las armas a distancia y al menos un ataque de área. Todas las conversiones que probamos con IA carecían de alguno de estos elementos, y sus peleas se estancaban o nunca usaban el posicionamiento.
5. **Comprueba el movimiento respecto a tu escala.** A 2 metros por casilla, una criatura con velocidad 2 no podía subir colinas y las peleas se estancaban.
6. **Anota tus fuentes.** Mantén un archivo de notas por conjunto de reglas con cada regla de origen y cómo se convirtió, sobre todo donde elegiste entre interpretaciones contradictorias. Es lo primero que piden quienes revisan.
7. **Cuando al Engine realmente le falta una mecánica**, déjasela al Game Master en `gmReference` y abre una solicitud de función con ejemplos resueltos. Muchas funciones de esta página (franjas de resultado, `dice-highest`, `roll-against`, peleas de símbolos, relojes, fichas de grupo) existen porque una conversión las pidió.

<a id="versioning-testing-and-publishing"></a>

## Versionado, pruebas y publicación

**Importan dos números de versión.** La `version` de tu conjunto de reglas es un número entero que aumentas con cada cambio publicado. Una versión instalada nunca se reescribe. Una partida con un conjunto de reglas importado sigue en su versión hasta que el jugador elige **Update this game** (Actualizar esta partida) en el Journal, así que una importación nunca cambia los cálculos de una campaña en curso. Una partida con un conjunto de reglas del catálogo oficial siempre usa la versión instalada más reciente. La versión de **Capability API** indica qué funciones del Engine necesita tu archivo. El manifiesto de un paquete declara `schemaVersion: 2` y `capabilityApi: { "major": 1, "minor": N }`, donde N es la versión menor más alta de cualquier clave que uses, para que nunca se ofrezca tu conjunto de reglas a un Engine más antiguo. Los conjuntos de reglas del catálogo oficial necesitan al menos 1.374. Un archivo simple que importas no necesita nada, porque el Engine que lo lee lo valida.

**El ciclo de borrador** (editar, aumentar `version`, importar, iniciar una partida nueva) se explica en [Cambiar un conjunto de reglas que ya importaste](writing-rulesets.md#change-a-ruleset-you-already-imported). Aumenta `sheet.version` cuando cambie la forma de la ficha y escribe una migración cuando se muevan valores.

**Pruebas.**

- Usa la línea `$schema` para que tu editor detecte errores de escritura y tipos incorrectos mientras escribes.
- Impórtalo (consulta [Probar tu conjunto de reglas](writing-rulesets.md#try-your-ruleset)). Antes de guardar nada, la importación indica los tres primeros problemas con su ruta, incluidos los nombres que no coinciden con nada.
- Juega unas cuantas pruebas de cada tipo que declaraste, incluidas las excepciones, los gastos y cada franja de resultado. El registro muestra los cálculos reales.
- Si tienes un bloque `combat`, pelea en cada estilo que permita (consulta `combat.styles`), con compañeros de IA, contra criaturas de cada mente. Vigila los estancamientos (nadie puede alcanzar a nadie), el fuego amigo de las áreas y los enemigos que nunca usan sus mejores acciones.
- Activa y desactiva cada capa, y cambia el idioma del Engine si distribuyes traducciones.
- Si una Experience superpone contenido a tu conjunto de reglas, `POST /api/game/experience/check` informa de lo que no encaja.
- Pide a alguien que pruebe el juego sin conocer tu sistema que cree un personaje con el creador.

**Publicación.** Puedes enviar el archivo, enviar un archivo de paquete `.ruleset.json`, publicar desde un repositorio público de GitHub o proponer el conjunto de reglas para el catálogo oficial. [Compartir tu conjunto de reglas](writing-rulesets.md#sharing-your-ruleset) explica los pasos y límites de cada opción, y [Licencias](writing-rulesets.md#licensing) indica qué texto de reglas puedes publicar. Para añadir contenido de aventura a un conjunto de reglas sin cambiarlo, distribuye una Experience cuyo paquete de mapas se superponga a él (consulta [Capas, superposiciones y migraciones](#layers-overlays-and-migrations)).

### Antes de compartir

- [ ] Los IDs son definitivos y siguen las reglas de los IDs.
- [ ] `license` tiene el ID SPDX y la atribución, y no se usan nombres registrados sin permiso.
- [ ] Cada tipo de prueba, excepción, gasto y franja se tiró al menos una vez en una partida.
- [ ] `gm.checkGuidance` y `gm.sheetGuidance` son breves, nunca piden al modelo hacer cálculos y están escritos con tus propias palabras.
- [ ] Se jugaron peleas en cada estilo que permite tu conjunto de reglas, o `combat.styles` los limita.
- [ ] El manifiesto del paquete declara la versión menor correcta de Capability API.
- [ ] Se ha aumentado `version` respecto al último archivo que tiene otra persona.
- [ ] Un archivo de notas explica cómo se convirtió cada regla de origen.

## Guías relacionadas

- [Escribir conjuntos de reglas de Game mode](writing-rulesets.md)
- [Arquitectura de Game mode](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-mode-architecture.md), para cambiar el código de reglas del Engine
- [IA de combate de Game mode](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-combat-ai.md)
- [Jugar con un conjunto de reglas](../game/rulesets.md)
