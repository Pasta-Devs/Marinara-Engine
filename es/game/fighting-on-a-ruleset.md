# Game mode: peleas con un conjunto de reglas

Algunos conjuntos de reglas, como 5e (SRD 5.1), resuelven una batalla completa con sus propias reglas en lugar de limitarse a aportar cifras al combate propio de Marinara. Esta guía muestra cómo es una pelea así y cómo jugar tu turno. Para las partidas con las reglas propias de Marinara, consulta [Game mode: combate](combat.md). Para elegir un conjunto de reglas, consulta [Jugar con un conjunto de reglas](rulesets.md).

Estas peleas no las inicias tú. El Game Master (GM) inicia una cuando la historia lo requiere, como en cualquier partida. Marinara la construye a partir de las fichas del grupo y las criaturas del conjunto de reglas, o a partir de oponentes que el GM describe en los términos del conjunto de reglas.

> **Nota:** Con **Combat preference** (Preferencia de combate) en **Narrated** (Narrada), no empieza ninguna pelea del conjunto de reglas. El GM narra la pelea en la historia, y Marinara tira los ataques a partir de las fichas de personaje. Consulta [Batallas Narrated](combat.md#narrated-battles).

## La pantalla de batalla

La pantalla es la propia del conjunto de reglas:

- **El menú** muestra los ataques y las habilidades de tu personaje. Cada uno indica lo que gasta de la economía de acciones del conjunto de reglas (lo que puedes hacer en cada turno) y de sus reservas (recursos acumulados, como los espacios de conjuro).
- **El panel de debajo** (junto al tablero en un campo de batalla, o las pestañas **Acciones** y **Orden de turnos** en un teléfono) muestra el orden de turnos, la ronda, los estados de todos con los nombres del conjunto de reglas y lo que queda de cada presupuesto.
- **El registro** muestra el cálculo real, por ejemplo "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit."

Marinara guarda cada acción en la ficha de personaje en cuanto se produce. No pierdes nada si cierras la pestaña a mitad del combate y, al terminar la pelea, se le indica al GM que las cifras son definitivas.

Para consultar una acción sin ejecutarla, pasa el cursor sobre ella o usa <kbd>Tab</kbd> para enfocarla. En el teléfono, toca **Inspect action** (ver detalles de la acción) junto a ella. Verás la descripción y los posibles efectos que indica el conjunto de reglas. Pulsa <kbd>Esc</kbd> o toca fuera del recuadro para cerrar los detalles.

## Jugar tu turno

1. Lee el registro y el panel para ver la ronda, el orden y tus presupuestos.
2. Elige un ataque o una habilidad del menú.
3. Si necesita un objetivo, elige uno de la lista. En un campo de batalla también puedes hacer clic en uno del tablero.
4. Lee la línea del registro para ver qué pasó.
5. Cuando no te quede nada por hacer, o quieras saltarte el turno, elige **Terminar el turno**.

Si no puedes actuar, puede que una acción falte del menú a propósito. Comprueba esto:

- Cuesta más de lo que te queda. Mira los presupuestos (lo que queda de cada reserva y acción) en el panel.
- Supera un límite por turno de un recurso. Se vuelve a ofrecer en tu siguiente turno.
- Es una forma de liberarse, que solo aparece mientras algo te retiene.
- Necesita un objetivo y no hay nadie al alcance. El menú dice **Nobody is in reach. Move closer.** (Nadie está al alcance. Acércate.) Consulta [En un campo de batalla](#on-a-battlefield).

El menú agrupa sus opciones bajo estos encabezados, cuando el conjunto de reglas los tiene:

| Grupo | Qué contiene |
| --- | --- |
| **Attacks** (Ataques), **Abilities** (Habilidades), **Items** (Objetos) | Tus ataques, habilidades y objetos. |
| **Standard actions** (Acciones estándar) | Las acciones comunes del conjunto de reglas. |
| **Stat block actions** (Acciones del bloque de estadísticas) | Las acciones que enumera el bloque de estadísticas de una criatura. |
| **Contests** (Enfrentamientos) | Agarres, empujones y liberarse (consulta [Enfrentamientos](#contests)). |
| **Movement** (Movimiento) | Caminar en un campo de batalla (consulta [En un campo de batalla](#on-a-battlefield)). |
| **Spend symbols** (Gastar símbolos) | Lo que compran los símbolos sobrantes, en un conjunto de reglas con dados de símbolos. |
| **Reload** (Recargar), **Switches** (Interruptores) | Recargar, y los interruptores que define el conjunto de reglas. |
| **End of turn** (Fin del turno) | Terminar tu turno. |

## Qué cabe en un turno

El conjunto de reglas decide qué puedes hacer en un turno.

- Un golpe puede causar más de un tipo de daño. Cada parte se tira, se resiste y se somete a salvación por separado, mientras que el conjunto sigue siendo un solo golpe.
- Gastar una acción puede darte varios ataques. Mientras te queden ataques, el menú los ofrece sin costo e indica cuántos quedan. Entre un ataque y otro puedes usar otra cosa o caminar.
- Una habilidad puede no costar nada, darte una segunda acción solo para este turno o permitirte correr, retirarte u ocultarte con una parte menor de tu turno.
- Algo que tu personaje hace siempre, como daño adicional en el primer golpe que aciertas en un turno, se aplica automáticamente y aparece en el registro.

## Estados

Un estado es un efecto duradero sobre un combatiente. Según el conjunto de reglas, puede dificultar o facilitar tus salvaciones (tiradas para resistir un efecto), reducir a la mitad todo tipo de daño, o impedirte atacar a quien te lo aplicó o acercarte a esa persona. Algunos estados terminan cuando ese combatiente cae. Un estado también puede cambiar un número: sumar a tu defensa, añadir o quitar dados en tus ataques, salvaciones y enfrentamientos, o hacerte más lento. El registro muestra cada uno junto a la tirada que cambió, y las probabilidades del menú lo tienen en cuenta. Algunos duran hasta el inicio de tu siguiente turno, o solo hasta el siguiente ataque o salvación a los que se aplican. Un conjunto de reglas también puede contar algo, como el agotamiento, en un contador de tu ficha, y cada nivel añade una penalización mientras dura.

## Cuando un personaje cae

Algunos conjuntos de reglas cuentan la agonía como un solo número que sube y baja, en lugar de contar éxitos y fallos por separado. La tarjeta de estado muestra la etiqueta del contador y una fila de puntos, uno por cada paso hacia la muerte, rellenos hasta el valor actual del personaje. En el orden de turnos, la fila del personaje también muestra el valor, y los puntos aparecen al abrir la fila. Un lector de pantalla dice "Dying 2 of 4", y el registro usa la misma redacción. Los nombres son los del propio conjunto de reglas, y también las etiquetas de un personaje que ya ha sido herido antes (herido) y de uno con una condena encima (condenado). Cada uno de estos valores se muestra solo mientras es mayor que 0.

- **Caer.** A 0 puntos de golpe un personaje empieza a morir en el número que fija el conjunto de reglas, por ejemplo 1, o uno más alto como 2 tras un golpe crítico. El valor de herido se suma a ese número, así que un personaje que ya estuvo en agonía empieza más cerca de la muerte la siguiente vez. La mayoría de los conjuntos de reglas también dejan inconsciente al personaje y pasan su turno a justo antes del turno en el que cayó. Con esta regla, la fuerza de un golpe nunca mata por sí sola: un personaje muere cuando el contador llega a su límite.
- **La prueba de recuperación.** Al empezar el turno del personaje en agonía, Marinara tira una prueba simple contra un número que sube con el contador. Tú no la tiras y no puedes saltártela. El éxito baja el contador y un éxito crítico lo baja 2. El fallo lo sube y un fallo crítico lo sube 2. Un resultado es crítico cuando queda 10 o más por encima o por debajo del número. Además, sacar la cara más alta del dado mejora el resultado un escalón y sacar la más baja lo empeora un escalón. El registro muestra la tirada, el número que debía alcanzar y el cambio: "Mira's recovery check: 15 against 12, success. Dying 2 to 1."
- **Recibir daño estando caído.** Cada golpe sube el contador lo que diga el conjunto de reglas, y un golpe crítico puede subirlo más.
- **Llegar a 0.** Si el contador baja a 0, el personaje deja de estar en agonía y herido sube 1, pero sigue caído a 0 puntos de golpe y no hace más pruebas. Un aliado aún puede curarlo, y otro golpe hace que vuelva a estar en agonía.
- **Ser curado.** Curar por encima de 0 puntos de golpe despierta al personaje, que actúa en su siguiente turno. Si seguía en agonía, esta termina y herido sube 1, salvo que el conjunto de reglas diga que esa clase de curación no lo sube. Un personaje que ya estaba estable conserva el valor de herido que recibió cuando el contador llegó a 0.
- **Morir.** Cuando el contador llega al límite del conjunto de reglas, el personaje muere. Condenado baja ese límite.
- **Burlar a la muerte.** Un conjunto de reglas puede dejar que puntos como los puntos de héroe salven a un personaje. Marinara gasta entonces todos los puntos automáticamente en el momento en que el personaje moriría, sin preguntarte antes. El personaje deja de estar en agonía y queda estable a 0 puntos de golpe, y herido no sube. El registro dice qué se gastó. Sin puntos, el personaje muere. Los puntos no ayudan cuando condenado baja el límite hasta el valor actual del personaje, ni ante un efecto que mata en el acto.
- **Primeros auxilios.** Un conjunto de reglas puede ofrecer una acción de primeros auxilios a quien esté junto a un personaje en agonía. Cuanto más cerca de la muerte esté el personaje, más alto es el número que hay que alcanzar. Un éxito lo deja estable, y un fallo crítico puede acercarlo un paso más a la muerte.
- **Nadie en pie.** El combate se pierde cuando nadie de tu grupo queda en pie, aunque alguien siga en agonía. Continúa solo si un personaje en agonía regenera salud y eso puede hacer que se levante de nuevo.

Como en el resto del combate, Marinara guarda la salud, el daño y los contadores en la ficha a medida que cambian. El Game Master sigue encargándose de lo que tu conjunto de reglas le deja, como quitar herido después de un tratamiento o un descanso.

## Conjuntos con reservas de dados

Algunos conjuntos de reglas resuelven las pruebas tirando una reserva de dados y contando los que alcanzan un número objetivo. Sus combates usan las reservas de dados de la misma forma.

- **Ataques.** Un ataque tira tu reserva y necesita cierto número de éxitos para acertar, nunca menos de uno. Cada éxito por encima de esos añade un dado al daño. El daño también se tira como dados.
- **Absorción.** El objetivo puede absorber parte del daño según el tipo de daño. La absorción es una defensa que funciona de dos maneras: tira dados que restan un punto de daño cada uno, o quita dados de daño antes de tirar el daño. El daño restante se marca como heridas.
- **Penalizaciones y estados.** Tu penalización por heridas quita dados de tus reservas igual que de tus pruebas, y un estado añade o quita dados. Las salvaciones y los enfrentamientos también son reservas.
- **El registro** indica cuántos dados se tiraron, qué número tenían que alcanzar, cuántos éxitos sacaron y cuánto restó la absorción.
- **Iniciativa y límites.** Un conjunto así puede volver a tirar la iniciativa en cada ronda, y puede limitar cuánto de un recurso gastas en un turno.

Algunos conjuntos de reservas mantienen un único número de iniciativa durante todo el combate, y los ataques lo modifican. Eliges cómo hacer cada ataque: quitarle parte de su número a tu objetivo para ti en vez de herirlo, o gastar tu propio número como dados de daño. Un ataque de gasto que acierta reinicia tu número. Uno que falla te cuesta tanto como indique el conjunto de reglas. Un combatiente cuyo número cae hasta la línea de derrumbe del conjunto (un límite inferior que fija el conjunto) se ha derrumbado y no puede gastar hasta recuperarse. El orden sigue los números en cada ronda, y el número de cada uno aparece junto a su salud.

Un conjunto de reglas que tira dados con símbolos narrativos, como un sistema de estilo Genesys, también los usa para pelear. Un ataque tira tus dados contra los dados de dificultad del objetivo, los símbolos se cancelan como en una prueba y los símbolos restantes deciden si el ataque impacta. El conjunto de reglas indica qué compran los símbolos sobrantes, así que nunca se le pregunta al GM.

<a id="contests"></a>

## Enfrentamientos

Un conjunto de reglas puede permitir que cualquiera en una pelea inicie un enfrentamiento: una tirada contra un oponente. Puedes agarrar a alguien, derribarlo o apartarlo de un empujón, o liberarte de un agarre. En la mayoría de los enfrentamientos ambos lados tiran y suman su propio número, y gana el total más alto. En otros solo tiras tú, contra un número fijo o uno tomado de la propia salvación o habilidad de tu oponente. El menú muestra tu probabilidad de ganar antes de elegir.

- Ganar un agarre retiene a tu oponente en su sitio hasta que se libere o caigas. Perder normalmente no hace nada.
- En un conjunto de reglas con éxitos y fallos críticos, un enfrentamiento puede hacer más con un éxito crítico. Un fallo crítico también puede costarte algo, por ejemplo derribándote.
- Liberarse solo está en el menú mientras algo te retiene, y solo contra quien te retiene.
- Un empujón solo mueve al objetivo en un campo de batalla, y el objetivo se detiene ante los muros y ante cualquiera que esté en medio.

## Responder a la jugada de otra persona

Algunas habilidades son reacciones: las usas para responder a la jugada de otro combatiente en vez de usarlas en tu propio turno. La pelea se detiene y el menú ofrece tu reacción junto a **No reaccionar** cuando:

- un oponente está a punto de usar algo,
- algo te apunta,
- un ataque acaba de alcanzarte, o
- algo acaba de hacerte daño,

y tienes una reacción para ese momento. Después de un impacto, el registro muestra la tirada de ataque y la defensa contra la que se hizo, para que veas si una reacción como Shield convertiría el impacto en un fallo. Si usas la reacción, Marinara comprueba de nuevo la misma tirada y el registro indica si el ataque sigue acertando.

Los oponentes también pueden reaccionar, por ejemplo con una parada. Una reacción que anula puede detener la habilidad de un oponente antes de que ocurra, sea cual sea su objetivo, mientras el oponente esté dentro del alcance de esa reacción. Un conjunto de reglas puede indicar que una reacción que anula solo funciona contra algunos tipos de habilidad, como los conjuros. El costo de la habilidad detenida se gasta igualmente, y nadie puede reaccionar a una reacción que anula.

<a id="on-a-battlefield"></a>

## En un campo de batalla

Un conjunto de reglas puede definir la distancia que cubre una casilla del campo de batalla, en pies, pasos o su propia unidad. Si lo hace y la opción **Combat preference** (Preferencia de combate) de tu partida está en **Tactical** (Táctico), la pelea se libra en un campo de batalla: los mismos tableros generados, el mismo terreno y el mismo despliegue que las [batallas Tactical](combat.md#tactical-battles-and-terrain) propias de Marinara. Un conjunto sin distancia, o una partida configurada como **Turn-based** (Por turnos), combate sin posiciones, y cualquiera puede tomar como objetivo a cualquiera.

En el campo de batalla, las cifras propias del conjunto de reglas lo deciden todo:

- La distancia que se puede recorrer en un turno procede de la regla de movimiento del conjunto o de la velocidad de la criatura.
- El alcance de un arma, cuerpo a cuerpo o a distancia, procede de sus propias filas.
- El área de una habilidad se convierte en una explosión, un cono o una línea reales, y un muro bloquea un disparo.
- Estar detrás de algo añade lo que el conjunto indique que añade la cobertura.
- Salir del alcance de alguien le permite golpearte cuando el conjunto indica que ese golpe cuesta algo.
- El movimiento va en ocho direcciones a una casilla cada una, como en las cuadrículas de mesa. No es el modelo de cuatro direcciones de las batallas Tactical propias de Marinara.

Cómo usar el tablero:

1. Cada casilla es su propio botón. Usa el puntero o las teclas de flecha. Cada casilla indica qué es, quién la ocupa y cuánto cuesta llegar caminando.
2. Elige **Move** (Mover). Las casillas que puedes alcanzar se iluminan con su coste en la unidad del conjunto. La ruta se dibuja al pasar el puntero por una o al enfocarla. Una casilla de color ámbar indica que alguien te atacaría en el camino hacia ella, y sus nombres aparecen debajo del tablero.
3. Elige algo que necesite un objetivo. Los objetivos válidos se iluminan, y puedes hacer clic en ellos en el tablero o en la lista.
4. Para una habilidad de área, apunta a una casilla. Las casillas a las que puedes apuntar se iluminan, y la que está bajo el puntero indica a quién alcanzaría, incluidos los aliados.
5. Pulsa <kbd>Esc</kbd> para cancelar una elección sin terminar y devolver el foco del teclado al menú.

Puedes gastar movimiento antes y después de una acción. El menú vuelve con lo que queda, y el panel lo muestra como **Movement** en la unidad del conjunto.

Algunos conjuntos de reglas cobran una acción por caminar. Tu turno empieza entonces sin movimiento, y cada casilla indica lo que cuesta, como "1 action". Un solo **Move** puede comprar tu velocidad completa varias veces, y el registro dice cuántas acciones gastó. La distancia que compraste y no usaste se pierde cuando haces otra cosa que cuesta una de esas acciones, así que usa la distancia comprada antes de golpear, o camina al final.

Un conjunto de reglas puede aprovechar más el campo de batalla: cobertura por grados hasta la de tres cuartos, terreno elevado que cambia los ataques y las caídas, criaturas que vuelan, nadan, trepan o excavan, **Hide** (Ocultarse) y **Search** (Buscar) en el menú, y una pausa que le pregunta a un oponente si quiere golpear cuando alguien se aparta de él. Cuáles de estas cosas usa una pelea depende del conjunto. Un conjunto de reglas también puede permitir que una criatura pase por un espacio más pequeño, monte una montura o arrastre a alguien a quien sujeta. Una criatura que vuela cruza el agua y los desniveles de cualquier altura, pero no una pared.

## Guías relacionadas

- [Game mode: jugar con un conjunto de reglas](rulesets.md)
- [Game mode: combate](combat.md)
- [Game mode: dados y pruebas de habilidad](dice-and-skill-checks.md)
- [Escribir conjuntos de reglas de Game mode](../extending/writing-rulesets.md)
