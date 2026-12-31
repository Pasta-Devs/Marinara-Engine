# Combate de conjuntos de reglas

Usa esta página para decidir cómo participa tu conjunto de reglas en una pelea: el bloque `battle` permite que el combate de Marinara use valores de la ficha de personaje, y el bloque `combat` resuelve toda la pelea según las reglas propias del conjunto, con su bestiario, tablero, reacciones y enfrentamientos. Es para quienes escriben conjuntos de reglas. Antes de empezar, lee [Escribir conjuntos de reglas de Game mode](writing-rulesets.md).

Si tu conjunto de reglas necesita algo que Engine todavía no puede hacer, [abre una incidencia](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) en el repositorio de Marinara Engine y explica qué necesitan tus reglas.

Secciones de esta página:

- [Batallas: prestar la ficha al combate de Marinara](#battles-lending-the-sheet-to-marinaras-combat)
  - [Qué lee una batalla de la ficha y qué escribe de vuelta](#what-a-battle-reads-from-the-sheet-and-writes-back)
  - [Cómo se convierte una entrada en habilidad](#how-an-entry-becomes-a-skill)
- [Combate: una pelea que resuelven tus propias reglas](#combat-a-fight-your-own-rules-resolve)
  - [Qué hace un combate con tu bloque en el servidor](#what-a-fight-does-with-your-block-on-the-server)
  - [En pantalla](#on-screen)
- [Todas las claves](#every-key)
  - [Acciones y estados](#actions-and-conditions)
  - [Daño y números que cambia un estado](#damage-and-numbers-a-condition-changes)
  - [Niveles que cuentan como estados](#levels-that-count-as-conditions)
  - [Enfrentamientos, agonía, daño y amenaza](#contests-dying-damage-and-threat)
  - [Claves explicadas en otras secciones](#keys-explained-elsewhere)
- [Ataques y daño](#attacks-and-damage)
  - [Qué lee un combate de `mechanics`](#what-a-fight-reads-from-mechanics)
- [Cómo se resuelven las tiradas](#how-rolls-are-resolved)
  - [Cuatro grados de éxito](#four-degrees-of-success)
  - [Un combate tirado con reservas: `dice-pool`](#a-fight-thrown-in-pools-dice-pool)
  - [Un combate tirado con dados de símbolos: `symbol-pool`](#a-fight-thrown-in-symbol-dice-symbol-pool)
- [Salvaciones, estados y agonía](#saves-conditions-and-dying)
  - [Salvaciones contra estados, daño o magia](#saves-against-conditions-damage-or-magic)
  - [Estados con un valor](#conditions-with-a-value)
  - [La agonía como un solo contador](#dying-as-one-counter)
- [Turnos, acciones y enfrentamientos](#turns-actions-and-contests)
  - [Ataques posteriores y acciones que cuestan más](#later-attacks-and-actions-that-cost-more)
  - [Enfrentamientos: agarrar, empujar, liberarse](#contests-grabbing-shoving-breaking-free)
- [Criaturas y oponentes](#creatures-and-opponents)
  - [Criaturas: un bestiario que lee el combate](#creatures-a-bestiary-a-fight-reads)
- [Posiciones: un combate sobre un tablero](#positions-a-fight-on-a-board)
  - [Movimiento y desplazamientos que cuestan una acción](#movement-and-walking-that-costs-an-action)
  - [Otras formas de moverse y volar](#other-ways-of-moving-and-flying)
  - [Alcance, distancia y áreas](#reach-range-and-areas)
  - [Línea de visión, cobertura y altura](#line-of-sight-cover-and-height)
  - [Golpes contra alguien que se aleja](#strikes-at-somebody-walking-away)
  - [Qué hace un oponente con un tablero](#what-an-opponent-does-with-a-board)
- [Ventanas: mantener abierto el combate](#windows-holding-the-fight-open)
  - [Indicar qué momento espera una entrada](#saying-which-moment-an-entry-waits-for)
  - [Responder a un conjuro o solo a algunos golpes](#answering-one-spell-or-only-some-blows)
  - [Caídas, aliados, objetivos e inicios de turno](#falls-allies-targets-and-turn-starts)
- [Todavía no](#not-yet)

<a id="battles-lending-the-sheet-to-marinaras-combat"></a>

## Batallas: prestar la ficha al combate de Marinara

De forma predeterminada, una batalla no lee la ficha de personaje. Crea sus combatientes como siempre, y la pelea no cambia los puntos de golpe de la ficha de un personaje.

El bloque opcional `battle` cambia eso. El combate lee números de la ficha y escribe el resultado de vuelta en ella. **No hace que el combate siga tus reglas.** Marinara sigue calculando las tiradas y decidiendo quién acierta a quién y cuánto daño hace. Por eso el combate copia la salud como proporción del máximo y no como tu propio número: un personaje con la mitad de salud en la ficha empieza la pelea con la mitad de la barra de salud que Marinara creó para él. Una reserva de salud de 9 puntos de tu ficha nunca se usa directamente en una pelea donde un golpe hace 12 de daño.

```json
"battle": {
  "health": { "pool": "grit" },
  "energy": { "pool": "luck" },
  "skills": [{ "list": "knacks" }]
}
```

- `health`: obligatorio. Reserva viva que representa los puntos de golpe. Debe pertenecer a `sheet.live.pools`, no ser una lista cuyas filas son reservas. Un contador de salud se escribe `{ "track": "harm" }`, como en el bloque `combat`.
- `energy`: opcional. Reserva que puede gastar el combate y que se convierte en la barra MP. Debe ser distinta de `health`, porque un combate no puede gastar puntos de golpe para pagar habilidades.
- `slots`: opcional. Reservas gastadas de una en una, cada una con `level` de 1 a 9: `[{ "pool": "slots_1", "level": 1 }]`. Cada nivel y reserva se usa una sola vez.
- `skills`: opcional, hasta ocho. Listas de la ficha cuyas filas pasan a ser habilidades de combate del personaje. Solo cuentan las filas que proceden de tus catálogos y cuya entrada tiene un bloque `mechanics`, porque una fila escrita a mano no tiene números que pueda usar el combate. `onlyWhen` nombra una columna booleana que debe estar activada, como un conjuro preparado. `alwaysWhen` nombra una columna y un valor que permiten incluir una fila aunque no cumpla ese requisito, como los conjuros que no requieren preparación. `alwaysWhen` es una excepción a `onlyWhen` y se rechaza si falta `onlyWhen`.

<a id="what-a-battle-reads-from-the-sheet-and-writes-back"></a>

<a id="what-is-carried-in-and-what-is-carried-out"></a>
### Qué lee una batalla de la ficha y qué escribe de vuelta

**Al entrar**, para cada miembro del grupo cuya ficha tiene la partida: la proporción de salud restante respecto al máximo determina cuánto se llena su barra de salud de Marinara al empezar; la reserva de energía se convierte en MP; cada reserva de espacios se convierte en espacios de ese nivel; las filas marcadas se convierten en habilidades. Salud máxima, ataque, defensa, velocidad y nivel siguen siendo cifras de Marinara. Un personaje cuya reserva de salud está a cero empieza caído; si está por encima de cero, empieza con al menos un punto de golpe, para que el redondeo de una proporción pequeña no lo derribe.

**Al salir**, una vez terminada la pelea: Engine convierte la proporción restante de la barra de salud en puntos de la reserva y aplica como daño o curación la diferencia respecto al inicio del combate. Energía y espacios son cantidades, no proporciones, y vuelven tal cual. Todo sigue las reglas de los botones de la ficha; los cambios rechazados se omiten y notifican, no se fuerzan. Una pelea que no cambió la salud no escribe ningún cambio, para que las conversiones por sí solas nunca alteren la ficha.

**En ninguna dirección**: tiradas de ataque, salvaciones, concentración y el efecto adicional de pagar un costo mayor. El bloque `mechanics` puede declararlos para un sistema de combate que los lea. Un bloque `battle` no los aplica y tu conjunto no debe afirmar que sí.

Una batalla abandonada no escribe nada. Si borras el mensaje que la inició o nunca llega al final, la ficha no cambia.

<a id="how-an-entry-becomes-a-skill"></a>

### Cómo se convierte una entrada en habilidad

El bloque `mechanics` se interpreta así:

- `kind` determina el tipo de habilidad. Se omiten entradas `utility` y `rider` y las marcadas `reaction`, porque el combate de Marinara no las admite.
- `amount` determina la fuerza como multiplicador del ataque del combatiente, no como daño fijo. Dados mayores nunca producen una habilidad más débil; el multiplicador permanece en el rango usado por habilidades generadas.
- `range` y `area.size` se dividen por `units.distance.perCell` del catálogo para obtener casillas, sin redondear nunca a cero. Una explosión usa su radio, un cono o una `box` la mitad de su tamaño, y una línea o una `wall` una casilla. Un `attack` o un `debuff` con área afecta a todos los enemigos cubiertos, un `heal` o un `buff` con área sigue teniendo un solo objetivo, y se respeta `friendlyFire`.
- `damageType` se convierte en elemento. No se transfiere `targets`: Marinara determina los objetivos válidos de curaciones, mejoras y ataques por el tipo de habilidad.
- Un `cost` de energía se convierte en coste MP; varios se suman. Un `cost` de exactamente un espacio gasta uno de ese nivel. Marinara cobra una cantidad de energía o un espacio, nunca ambos: omite entradas con dos espacios, espacios de dos niveles o espacio más energía. También omite costes de otras reservas, como salud o recursos de clase, para no concederlos gratis.
- `buff` y `debuff` se convierten en los efectos propios de Marinara. El combate no aplica ningún otro efecto descrito en el texto de la entrada, como quitar un estado de la ficha. Omite `mechanics` si el efecto solo tiene sentido fuera de batalla.

`coverage.combat` sigue siendo independiente y conserva su significado: actívalo solo si las batallas siguen las reglas de tu sistema.

<a id="combat-a-fight-your-own-rules-resolve"></a>

## Combate: una pelea que resuelven tus propias reglas

Con el bloque `battle` anterior, el combate usa números de la ficha, pero Marinara sigue haciendo los cálculos. El bloque opcional `combat` define cómo RESUELVEN tus reglas la pelea. Establece los parámetros de un tipo de combate que proporciona Engine, igual que `resolution` establece los parámetros de un tipo de prueba; tú eliges todos sus nombres. Hay tres tipos: `attack-vs-defense`, donde los dados se suman y se comparan con un número; `dice-pool`, donde un combate tira las reservas propias de tu conjunto `dice-pool` y cuenta éxitos (consulta Un combate tirado con reservas, más abajo); y `symbol-pool`, donde un combate tira los dados narrativos de tu conjunto `symbol-pool` y gasta los símbolos que quedan (consulta Un combate tirado con dados de símbolos, más abajo).

**Una partida cuyo conjunto declara `combat` resuelve los combates según ese bloque.** Las cifras del grupo vienen de sus fichas, los adversarios de tu bestiario o escala de amenaza, y cada turno se resuelve con tus dados. Todo lo gastado o perdido se guarda en la ficha en el momento, así que cerrar la pestaña a mitad no pierde nada. La pantalla usa tus palabras: ataques y capacidades en el menú, presupuestos, estados y registro con los cálculos reales. Las funciones que todavía no se admiten se enumeran en Todavía no.

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "grit" },
  "defense": { "derived": "guard" },
  "initiative": { "dice": { "count": 2, "sides": 6 }, "modifier": { "abilityMod": "wits" } },
  "attackRoll": { "dice": { "count": 2, "sides": 6 } },
  "economy": { "budgets": [{ "id": "act", "label": "Action", "per": "turn", "count": 1 }] },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act" }],
  "standard": ["dodge", "help"],
  "conditions": [
    { "condition": "shaken", "effects": ["own-attacks-disadvantage", "ends-on-damage"] },
    { "condition": "pinned", "effects": ["cannot-act", "speed-zero"] }
  ]
}
```

Esa es una copia abreviada del bloque de Ember Roads: la versión completa en [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) también tiene `distance`, movimiento, alcance, un estado `wounded`, niveles, pruebas, enfrentamientos y una escala de amenaza. La copia de prueba de 5e del Engine usa las mismas claves para un sistema d20:

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "hp" },
  "defense": { "field": "ac" },
  "initiative": { "dice": { "count": 1, "sides": 20 }, "modifier": { "derived": "initiative" } },
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "advantage": true,
    "naturals": { "max": "critical", "min": "miss" },
    "critical": "double-dice"
  },
  "economy": {
    "budgets": [
      { "id": "action", "label": "Action", "per": "turn", "count": 1 },
      { "id": "bonus", "label": "Bonus action", "per": "turn", "count": 1 },
      { "id": "reaction", "label": "Reaction", "per": "turn", "count": 1 }
    ],
    "movement": { "field": "speed" }
  },
  "abilities": [
    {
      "list": "spells",
      "onlyWhen": "prepared",
      "alwaysWhen": { "column": "level", "equals": 0 },
      "budget": "action",
      "toHit": { "derived": "spell_attack" },
      "saveDifficulty": { "derived": "spell_save_dc" }
    }
  ],
  "concentration": { "text": "concentration", "save": "con_save", "floor": 10, "fromDamage": 0.5 }
}
```

<a id="what-a-fight-does-with-your-block-on-the-server"></a>

### Qué hace un combate con tu bloque en el servidor

Una partida cuyo conjunto de reglas declare `combat` obtiene un combate resuelto por él, sobre la misma batalla guardada que siempre ha usado Engine:

- **Quién participa.** El Game Master indica quién combate; Engine lee los números de cada miembro del grupo en su propia ficha. Un miembro sin ficha para tu conjunto de reglas se rechaza por nombre, en lugar de recibir números que no escribiste.
- **De dónde proceden los números de un oponente**, por este orden: la criatura que el Game Master identificó en tu bestiario; luego una cuya etiqueta coincida con el nombre del oponente; después un bloque de estadísticas propuesto por el Game Master para este combate, ajustado a tu escala de amenaza; y, por último, una criatura simple construida con los números del nivel de amenaza. Cada alternativa y cada ajuste se registran con palabras sencillas para que el combate pueda explicar qué hizo. Si no hay una entrada de bestiario, una propuesta ni una escala de amenaza, Engine rechaza el combate en lugar de inventar un oponente.
- **Tus fichas son el registro.** La salud, las reservas, las condiciones, la concentración y los contadores de tu regla de agonía se escriben mediante las reglas de la propia ficha tras cada acción aceptada, de modo que recargar a mitad del combate muestra exactamente el estado actual, sin un total separado al final de la batalla que pueda contradecir la ficha.
- **El menú define lo permitido.** Todo aquel que actúa, jugador u oponente, elige un identificador del mismo menú que produce tu bloque. Un oponente controlado por Engine elige de él con las tácticas del propio Engine; a uno controlado por el Game Master se le pide elegir un identificador de ese mismo menú, mostrándole tus números sin decirle nunca qué harán los dados.
- **Tus dados.** Cada combate guarda su propia semilla aleatoria y su posición, por lo que un combate cargado del disco continúa con las mismas tiradas de dados que habría tenido.

<a id="on-screen"></a>

### En pantalla

El combate se desarrolla en la pantalla de batalla con tus palabras. El menú contiene tus ataques, tus capacidades, tus enfrentamientos y las acciones estándar que enumeraste, indicando cada una qué gasta de tus presupuestos y reservas. Se muestran el orden de turnos, la ronda, cada condición que identificaste con sus rondas restantes, los puntos temporales, la concentración y los dos contadores de tu regla de agonía. Una regla de agonía con `kind: "value"` se muestra como un solo contador dibujado con pips, con herido y condenado a su lado cuando superan 0. El registro dice cada prueba: "Mira's recovery check: 15 against 12, success. Dying 2 to 1." El resumen del combate para el Game Master da la agonía, herido y condenado con sus números. El registro muestra los cálculos reales con tus nombres: "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit." Cada acción aceptada se guarda en la ficha de inmediato, por lo que recargar a mitad del combate muestra los números correctos. Después del combate se indica al Game Master que no vuelva a cambiar esos números.

Un combate con posiciones se dibuja en el tablero en lugar del escenario de retratos; véase Posiciones para saber qué hace el jugador con él. Toda distancia en él, en el menú y en el registro se expresa en TU unidad: "Juno moves to 4, 6 for 6 paces and has 2 paces left."

<a id="every-key"></a>

## Todas las claves

Estas son todas las claves del bloque `combat`, con lo que acepta y hace cada una.

- `kind`: `"attack-vs-defense"` (un bando tira contra la defensa del otro; acertar causa daño), `"dice-pool"` (consulta Un combate tirado con reservas) o `"symbol-pool"` (consulta Un combate tirado con dados de símbolos). Cada clave siguiente significa lo mismo en los tres tipos, y cada tipo lee los números a su manera.
- `health`: obligatorio. Lo que reduce el daño en una pelea: `{ "pool": "grit" }`, una reserva que disminuye y cuyo margen temporal absorbe primero el daño si existe; o `{ "track": "harm" }`, un contador de heridas que MARCA. Un contador de heridas necesita `damageKinds` a su lado. O bien `{ "track": "wounds" }`, que nombra un contador ordinario (sin `levels` ni `boxes`) que SE LLENA desde su `min` hasta su `max` (Capability API 1.383): el daño suma puntos, una curación los quita y un contador en su `max` queda fuera del combate, igual que una reserva a cero. Wounds (Heridas) de Genesys es uno, con Wound Threshold (Umbral de heridas) como `max`; un sistema en el que solo caes al SUPERAR el umbral fija `max` en uno más que este. Un contador de salud ordinario empieza en su `default` (no en un `startFrom`), no puede empezar en su `max` y no admite `damageKinds`. Un `max` que calcula la ficha es propio de cada personaje, igual que el máximo de una reserva. Ningún contador concede puntos temporales.
- `defense`: obligatorio, referencia de valor. Un campo introducido por el jugador o un valor derivado que calculas.
- `initiative`: obligatorio. Dados tirados una vez al inicio y referencia opcional de modificador. Los empates favorecen el modificador mayor y después el orden de preparación del combate. `"each": "round"` vuelve a tirar la iniciativa de todos al empezar cada ronda nueva, con el modificador tal como esté entonces (así, un modificador que lee un contador de heridas es menor una vez que el personaje está herido), y la ronda empieza por quien quede primero en el nuevo orden. Capability API 1.47. Un combate `dice-pool` puede tirarla en su lugar como reserva: `pool` (una referencia de valor) es cuántos dados, y sus éxitos más `plus` son el número, sin `dice` ni `modifier` al lado. `resource`, que necesita `pool`, conserva ese número y permite que los ataques lo muevan (consulta "Iniciativa que mueven los ataques", más abajo). Capability API 1.48.
- `attackRoll`: obligatorio en `attack-vs-defense` y rechazado en `dice-pool` y `symbol-pool`, que tiran las reservas de tu `resolution`. Define dados, si se tira dos veces y se conserva una (`advantage`), qué hacen las caras extremas de un dado (`naturals.max`: `critical`, `hit` o `none`; `naturals.min`: `miss` o `none`) y qué hace un impacto crítico con el daño (`critical`: `double-dice` vuelve a tirar los dados de daño; `max-dice` añade una vez sus caras máximas; `double-total` inflige el doble de lo que tiró el golpe; `none` es un impacto normal; consulta [Cuatro grados de éxito](#four-degrees-of-success)). Las caras especiales requieren un único dado, igual que en pruebas. Las salvaciones de combate usan estos mismos dados. `criticalFrom` amplía la cara de crítico: un valor que se lee de la ficha del atacante y que es la cara natural más baja que cuenta como crítico, como `{ "field": "critical_from" }` para un Champion de 5e cuya ficha dice 19. Se limita a la cara más alta del dado, un valor inferior a 2 significa que no hay rango (solo la cara más alta, como en un personaje cuyo campo se deja en 0), y necesita un único dado con `naturals.max` fijado en `critical`. Capability API 1.81. `outcomes: "resolution"` hace que los ataques y las salvaciones lean tus franjas de resultado (consulta [Cuatro grados de éxito](#four-degrees-of-success)). `multipleAttack` (Capability API 1.856) quita una penalización a cada ataque después del primero de un turno: `steps` enumera las penalizaciones, de -100 a 0, hasta seis, y la última se repite. `[-5, -10]` significa ninguna penalización en el primer ataque, -5 en el segundo y -10 en el tercero y en todos los siguientes. `lighter` tiene los pasos para los ataques marcados como `lighter`, y su `column` opcional nombra una columna de sí o no que marca las filas de tus listas `attacks`. Un combate de reservas de dados o de símbolos rechaza `multipleAttack`, porque la penalización solo funciona con una tirada sumada. Consulta [Ataques posteriores y acciones que cuestan más](#later-attacks-and-actions-that-cost-more).
- `economy`: obligatorio. `budgets` enumera lo que un turno tiene disponible para gastar: ID, etiqueta, `per` (`turn` se repone al inicio del turno del portador; `round`, al empezar una ronda) y `count`. El PRIMER presupuesto es el principal, gastado por acciones estándar. `movement` es una referencia opcional de distancia recorrida por turno, en tu unidad. La leen combates sobre tablero; consulta Posiciones. `movementCosts` (Capability API 1.864) hace que caminar cueste un presupuesto; consulta **Caminar que cuesta una acción** en [Posiciones](#positions-a-fight-on-a-board).
- `attacks`: opcional. Listas de ficha cuyas filas son armas. `name` es la columna de nombre; `damage.dice`, la de dados; `toHit.ability`, `toHit.proficiency`, `toHit.bonus`, `damage.ability`, `damage.bonus` y `damage.type` nombran columnas de la misma lista. Una columna `ability` es un `enum` con un ID de atributo; otros valores no añaden nada. `proficiency` es `boolean`: activarlo añade competencia. Sin dados legibles, la fila no es un ataque, así que una cuerda en la misma lista solo es cuerda. `toHit.skill` nombra una columna `enum` con uno de tus IDs de habilidad: la fila suma lo que suma una prueba de esa habilidad, con el `ability` propio de la fila en lugar del de la habilidad si nombra uno, exactamente como lo cambia el `with=` de una prueba (Capability API 1.47).
  `abilityChoices` asocia un valor de la columna de atributo de la fila con dos o más de tus IDs de atributo (Capability API 1.793): una fila que lo lee ataca con el que más sume para acertar y causa su daño con ese mismo atributo. La propiedad Finesse de SRD 5.1 es la regla para la que existe, escrita como `{ "finesse": ["str", "dex"] }` con `finesse` entre los valores de la columna. El valor se rechaza si él mismo es un atributo, si nombra uno que tu ficha no tiene o si no se ofrece en una columna de atributo.
  `toHit.sheetBonus` (Capability API 1.800) suma un número de la ficha para acertar: `value` es cualquier referencia de valor, y `when: { "column": ..., "equals": ... }` lo limita a las filas cuya columna contiene ese valor. Archery de SRD 5.1, "+2 de bonificación a las tiradas de ataque que hagas con armas a distancia", lee el `listSum` de una columna de rasgos en las filas cuyo `reach` es 0, así que una daga arrojada no recibe nada.
  `strikes` es una referencia de valor opcional que indica cuántos ataques obtienes cada vez que gastas el presupuesto de esta lista. Elegir una fila sin ataques disponibles gasta el presupuesto y deja el resto disponibles. Mientras quede alguno, todas las filas que declaran `strikes` no cuestan presupuesto, así que puedes cambiar de arma, elegir otro objetivo y caminar entre ataques. `strikesCappedBy` nombra una columna booleana que limita SU fila a un único ataque, por muchos que compre la lista: sirve para armas que disparan una vez por turno, como la propiedad Loading de SRD 5.1. No tiene sentido, y se rechaza, en listas que ya compran un ataque por gasto. Los ataques disponibles pertenecen al COMBATIENTE, no a una lista: dos listas con `strikes` comparten la misma cantidad, use la fila que use. Se borran al terminar el turno que los compró. Una lista sin `strikes` da un ataque por gasto, como antes.

  ```json
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "strikes": { "field": "attacks_per_action" },
    "damage": { "dice": { "column": "damage" } }
  }
  ```

<a id="actions-and-conditions"></a>

### Acciones y estados

- `abilities`: opcional. Listas cuyas filas marcadas por catálogo son capacidades, filtradas como `battle.skills` mediante `onlyWhen` y `alwaysWhen`. Sus efectos son el `mechanics` de la entrada; el bloque establece el `budget` predeterminado, el `toHit` añadido si tira para acertar y la `saveDifficulty` de las salvaciones. Se rechaza una entrada que pide salvación, propia o para terminar un estado aplicado, si su lista no tiene `saveDifficulty`: una salvación sin dificultad siempre tendría éxito. Con Capability API 1.108, `byColumn: { "column": "class", "values": { "cleric": { "toHit": { "derived": "spell_attack_cleric" }, "saveDifficulty": { "derived": "spell_dc_cleric" } }, "wizard": { "toHit": { "derived": "spell_attack_wizard" }, "saveDifficulty": { "derived": "spell_dc_wizard" } } }` selecciona referencias según la clase de una fila. Un clérigo 3 / mago 2 puede derivar el ataque del clérigo de la competencia más Sabiduría y la CD de 8 más ese ataque, y los del mago, de Inteligencia. La columna debe existir en la lista de origen, y `values` contiene de 1 a 20 entradas. Cada entrada puede sustituir cualquiera de las dos referencias; una referencia omitida, un valor de columna ausente o un valor no incluido conservan la referencia propia del origen. El combate, el resumen de filas de la ficha y el resumen del Game Master leen los mismos números por fila. Tanto `stamp` como `byColumn` requieren schemaVersion 2 y capabilityApi 1.108 o posterior. `actions` (Capability API 1.856) es `{ "column": "beats" }`: cuánto de su presupuesto gasta un uso de una fila, leído de una columna numérica de la misma lista. Cuenta un número entero de 1 a 10. Un valor en blanco, un 0 o cualquier otra cosa se lee como 1. El `mechanics.actions` propio de una entrada va primero. Consulta [Ataques posteriores y acciones que cuestan más](#later-attacks-and-actions-that-cost-more). `invented: false` (Capability API 1.874): un oponente que inventa el Game Master no recibe nada de esta lista, sea jefe o no; por ejemplo, los conjuros de un paquete 2e. La ficha de una criatura de bestiario sí la recibe, y también la del grupo. Solo se acepta `false`; omite la clave para que los oponentes inventados puedan tener la lista.
- `standard`: opcional, lista cerrada `dash`, `disengage`, `disarm`, `dodge`, `help`, `hide`, `ready`, `search`. Siempre se resuelven `dodge` (los ataques recibidos se tiran dos veces y conservan el peor) y `help` (el siguiente ataque del aliado se tira dos veces y conserva el mejor). `dash` (otro movimiento completo) y `disengage` (nadie ataca por alejarte este turno) se resuelven en tablero y solo se registran sin él. `hide` solo marca a su usuario como oculto, salvo que `combat.hiding` lo convierta en una tirada real (Capability API 1.287). `ready` solo marca a su usuario como preparado y no reserva ninguna acción, salvo que se configure `combat.readying` (Capability API 1.288); [Ready](ruleset-mechanics.md) describe ambas. `search` busca a quien esté oculto y necesita `combat.hiding`, y `disarm` desarma una trampa cuya zona lo permita (consulta [Zonas por etapas, glifos y trampas](ruleset-mechanics.md#zones-in-stages-glyphs-and-traps)).
- `standardCosts`: opcional (Capability API 1.856). Lo que gasta una acción estándar del primer presupuesto cuando es más de uno: `{ "ready": 2 }` hace que Ready cueste dos. Cada precio es un número entero de 1 a 10, y cada acción nombrada debe estar en tu lista `standard`. Una acción estándar que una entrada concede en otro presupuesto sigue costando uno de ese presupuesto.
- `standardEffects`: opcional. Añade efectos a una acción estándar. Por ahora solo lo admiten `dodge` y `help`. `{ "dodge": { "saves": ["dex_save"] } }` indica qué salvaciones tira dos veces conservando la mejor mientras dura. Solo nombra salvaciones declaradas, y solo si `standard` incluye `dodge`. Sin esto, esquivar sigue dificultando los impactos y nada más. `{ "help": { "beside": true } }` (Capability API 1.771) ofrece Help (Ayudar) solo junto a un oponente, y la ayuda solo cuenta contra un oponente que estaba junto a quien ayuda; necesita `help` en tu lista `standard`.
- `conditions`: opcional. Asigna TUS IDs de estado a sus efectos para que ficha y combate compartan un registro: un personaje envenenado sigue así después. Lista cerrada: `own-attacks-advantage`, `own-attacks-disadvantage`, `attacks-against-advantage`, `attacks-against-disadvantage`, `attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `cannot-act`, `cannot-react`, `speed-zero`, `half-move-to-stand`, `ends-on-damage`, `own-saves-advantage`, `own-saves-disadvantage`, `own-checks-advantage`, `own-checks-disadvantage`, `resist-all`, `cannot-target-source`, `cannot-target-source-side` (1.278), `cannot-approach-source`, `cannot-heal` (1.191), `cannot-heal-nonmagical` (1.261), `attacks-against-no-advantage` (1.417), `cannot-harm` (1.457) y `criticals-against-normal` (1.510). [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md) explica las cinco últimas. `failsSaves` nombra las salvaciones que falla sin tirar. Los seis efectos que requieren distancia o movimiento (`attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `speed-zero`, `half-move-to-stand`, `cannot-approach-source`) solo tienen efecto en tablero; consulta Posiciones. `cannot-react` excluye al portador de las ventanas abiertas por movimiento, por lo que no se le pregunta. Un estado también puede tener las siguientes claves:
  - `modifiers`: los números que cambia mientras está activo. Consulta Números que cambia un estado, más abajo.
  - `saves`: salvaciones a las que se aplican los dos efectos de salvación y cualquier modificador a las salvaciones. Si la omites, se aplican a todas las salvaciones. Se rechaza `saves` si el estado no tiene ni un efecto ni un modificador de salvación.
  - `skills`: habilidades a las que se aplican los dos efectos de prueba y cualquier modificador a las pruebas sin sus propias `skills`. Si la omites, se aplican a todas las habilidades. Se rechaza `skills` si el estado no tiene ni un efecto ni un modificador de prueba. Los enfrentamientos de un combate tiran las pruebas propias del combate, no habilidades, así que un efecto limitado a habilidades nunca se aplica a un enfrentamiento; una prueba fuera de un combate con una de esas habilidades sí lo lee (consulta [Pruebas fuera de un combate](ruleset-items.md#checks-outside-a-fight)). Capability API 1.53.
  - `whileSourceInSight`: lo que solo cuenta mientras quien lo aplicó esté a la vista del portador. `true` condiciona todo el estado; una lista de sus efectos condiciona solo esos y conserva el resto, como un miedo que impide acercarte aunque no veas el origen. Se rechazan efectos que el estado no tenga. Sin tablero no hay línea de visión que romper y todo cuenta igualmente.
  - `endsWhenSourceDown`: se quita en cuanto cae quien lo aplicó.
  - Sentidos (Capability API 1.127): el `lacks` de un estado nombra los sentidos que no tiene quien lo tiene, y el `mechanics.needs` de una entrada de catálogo o el `needs` de la acción de una criatura nombran los sentidos que debe tener un objetivo para que le afecte. Para el Deafened de 5e, escribe `"lacks": ["hearing"]`; para Command, escribe `"needs": ["hearing"]` en sus mecánicas. Un objetivo ensordecido queda fuera del menú de objetivos de Command. Un efecto de área o de varios objetivos que necesita el oído se salta ese objetivo por completo: ni salvación, ni daño, ni estados. Cuando termina Deafened, el objetivo vuelve a ser válido. Cada lista tiene de uno a cuatro IDs de sentido únicos, con las palabras del propio conjunto; el motor no conoce ningún nombre de sentido.
  - Solo utilizable mientras la ficha lo permita (Capability API 1.166): el `mechanics.usableWhen` de una entrada de catálogo es `{ "value": <value reference>, "atLeast": n, "atMost": n }` (uno de los límites o ambos). En un combate, la entrada se ofrece, en el turno de quien la tiene o en una ventana de reacción, solo mientras el valor que se lee de su ficha, su estado vivo y sus objetos esté dentro de los límites; se lee cada vez que se dibuja el menú. El Protection de 5e necesita un escudo en la mano: `"usableWhen": { "value": { "itemStat": { "from": "worn", "pick": "count", "category": "shield" } }, "atLeast": 1 }`. El "sin armadura pesada" de Rage es lo mismo con `"atMost": 0` sobre la cuenta de armaduras pesadas. Una criatura escrita como perfil no tiene ficha, así que este límite no se le aplica.
  - Estados que solo se aplican mientras lo permita la ficha de quien los aplica (Capability API 1.167): una entrada de `applies` en las mecánicas de una entrada de catálogo o en el uso de un objeto puede llevar `"when"`, con la misma forma que `usableWhen`. Se lee de la ficha, el estado vivo y los objetos de quien lo aplica, en el momento en que se aplicaría, y una entrada fuera de sus límites se omite; las demás se siguen aplicando. El Rage de 5e aplica `raging` y uno de tres estados de daño dentro del límite de cuatro entradas: `{ "condition": "raging_damage_2", "duration": { "rounds": 10 }, "when": { "value": { "derived": "barbarian_level" }, "atMost": 8 } }`, después `raging_damage_3` con `"atLeast": 9, "atMost": 15` y `raging_damage_4` con `"atLeast": 16`. Quien aplica sin ficha aplica todas las entradas. El perfil de una criatura y el `onEnd` de un estado no tienen ficha de quien aplica que leer, así que ahí se rechaza `when`. Requiere schemaVersion 2 y capabilityApi 1.167 o posterior.
  - Tipos de criatura y pruebas de objetivo (Capability API 1.168): `combat.creatureTypes` enumera lo que puede ser un combatiente, `{ "types": [{ "id": "dragon", "label": "Dragon" }, ...], "tags": [{ "id": "devil", "label": "devil" }], "field": "race", "default": "humanoid" }`.
    Una criatura nombra su propio `type` y sus `tags`; el tipo de un personaje es el valor del campo de texto o de elección `field` cuando es uno de los tipos y, si no, `default` (los personajes de 5e son humanoides). Una prueba de objetivo es `{ "types": [...], "tags": [...] }` y se cumple con cualquier coincidencia; un combatiente sin tipo ni etiquetas nunca coincide. Va en tres sitios: el `targetIs` de una cláusula de daño solo inflige esa cláusula a un objetivo que coincide (una dragon slayer: `"plus": [{ "dice": "3d6", "type": "slashing", "targetIs": { "types": ["dragon"] } }]`; el agua bendita: `{ "dice": "2d6", "type": "radiant", "targetIs": { "types": ["fiend", "undead"] } }`); el `targetIs` de una entrada de `applies` solo aplica ese estado a un objetivo que coincide; y `mechanics.targetTypes: { "is": test, "not": test }` indica a quién se puede elegir o alcanzar (Animal Friendship: `{ "is": { "types": ["beast"] } }`; Sleep: `{ "not": { "types": ["undead"] } }`). Un área no afecta a quien quede excluido por `targetTypes`. Una previsión de daño solo cuenta una cláusula `targetIs` contra un objetivo al que se aplique; la media que muestra la ficha la omite. El panel de batalla y el Game Master ven el tipo y las etiquetas de cada combatiente. Requiere schemaVersion 2 y capabilityApi 1.168 o posterior.
  - Finales de estado (Capability API 1.125): Charm Person usa `"endsWhen": ["harmed-by-source-side"]`. Un daño mayor que cero de quien lo aplicó o de cualquiera de su bando, o que estos apunten a quien lo tiene con un ataque, una salvación o un estado dañino, lo termina después de que la acción dañina se resuelva por completo, aunque el ataque falle o la salvación tenga éxito. `"saveWhenDamaged": true` repite una salvación de turno al recibir daño: cada cantidad de daño mayor que cero repite el `saveEnds` de la acción que lo aplicó con su CD guardada; un éxito lo termina. Sin una salvación o una CD guardadas, no se tira nada. Hypnotic Pattern usa `"endsWhen": ["damaged"]` y `"shakeOff": { "budget": "action" }`: cualquier daño mayor que cero lo termina de inmediato, o bien otro combatiente del bando de quien lo tiene puede gastar ese presupuesto en su propio turno para terminarlo. `shakeOff.reach` está en la unidad de distancia del conjunto y vale una casilla de forma predeterminada; sin tablero no se mide ninguna distancia. La economía debe declarar su presupuesto. `endsWhen` tiene de una a seis entradas únicas; las demás son `attacked` y `ally-harmed-in-sight` (Capability API 1.278), y `healed` y `healed-by-magic` (Capability API 1.684). Estas claves no cambian los finales por caída del origen ni por concentración. Para una salvación solo ante un daño mayor que cero, nunca al inicio ni al final del turno, usa `saveEnds.at: "damaged"` (Capability API 1.129): el applies de Dominate Person es `{"condition":"dominated","duration":"until-save","saveEnds":{"save":"wis_save","at":"damaged"}}`, que tira una vez por golpe con la CD guardada de la acción que lo aplicó sin necesitar `saveWhenDamaged`.
  - `value` (Capability API 1.860): el número que contiene un estado, como frightened 2. Es `{ "max": 4, "decreases": { "at": "turn-end", "by": 1 } }`, y `decreases` es opcional. Consulta [Estados con un valor](#conditions-with-a-value).
  - La economía de acciones (Capability API 1.76), tal como la cambian Haste y Slow:
    - `budgets`: `[{ "budget": "haste", "flat": 1 }]` da a quien lo tiene esa cantidad más (o menos) de un presupuesto de turno en cada turno, nunca por debajo de cero. Solo se puede cambiar así un presupuesto que se repone `per` turno. Un presupuesto puede declararse con `"count": 0` para uno que solo llena un estado, y la pantalla solo lo muestra mientras alguien tenga algo de él. Un oponente inventado nunca gasta uno.
    - `grants`: `{ "budget": "haste", "standard": ["dash", "disengage", "hide"], "attacks": true, "items": true }`
      indica en qué se puede gastar ese presupuesto: las acciones estándar nombradas (de la propia lista `standard` del conjunto, nunca en el primer presupuesto, donde ya están todas las acciones estándar), un ataque con arma de un solo golpe (compre los ataques que compre normalmente una acción; para una criatura, un ataque de su perfil contra un solo objetivo, nunca un ataque múltiple) y el uso de un objeto: `true` para cualquier objeto, o `{ "tags": ["mundane"] }` solo para un objeto con una de esas etiquetas de objeto (el Use an Object de 5e es el de un objeto mundano, nunca la activación de un objeto mágico). Se ofrecen cuando se ha agotado el presupuesto que gastarían normalmente, y solo en el propio turno de quien lo tiene: una concesión nunca paga una reacción.
    - `exclusive`: `["action", "bonus"]`, dos presupuestos de los que un turno solo gasta uno: gastar cualquiera de ellos vacía el otro.
    - `attacksPerTurn`: cuántos ataques (acciones que tiran para acertar, cada parte de ataque de una secuencia y un enfrentamiento que ocupa el lugar de un golpe, como un agarre) hace quien lo tiene en su propio turno, dé lo que dé una acción. Una reacción en el turno de otro ni se limita ni se cuenta.
    - `onEnd`: `{ "applies": [{ "condition": "lethargic", "duration": { "rounds": 1 } }] }`, los estados que aplica cuando termina definitivamente (se agota, una salvación o un daño lo terminan, se rompe la concentración), nunca cuando se vuelve a aplicar. Dura algunas `rounds` (nunca `"until-save"` ni `"instant"`). Si se aplica en mitad del propio turno de quien lo tiene, sus rondas empiezan con el turno siguiente, así que una ronda es todo el turno siguiente.
  - Cuando termina un combate, sea cual sea el motivo, cada estado que el combate aplicó con una duración en rondas, un `endsAfter` o una concentración se retira de la ficha sin activar `onEnd`, y la concentración termina. Un estado sin duración (como el derribo de una caída) se queda.

<a id="damage-and-numbers-a-condition-changes"></a>

### Daño y números que cambia un estado

`own-saves-advantage` y su opuesto tiran la salvación dos veces y conservan un resultado, igual que una tirada de ataque; ambos efectos se cancelan entre sí. `own-checks-advantage` y su opuesto hacen lo mismo con el lado del portador en un enfrentamiento, que es donde un combate hace sus pruebas de atributo, y con sus pruebas fuera de un combate. `resist-all` reduce a la mitad todo daño además de las defensas propias del objetivo y se cancela con una vulnerabilidad de la misma manera. `cannot-target-source` impide apuntar cualquier cosa a quien lo aplicó (`cannot-target-source-side`, 1.278: ni a nadie de su bando, salvo que sea el del portador). `cannot-approach-source` impide acercarse más que la casilla actual, incluido el camino: permite rodear hasta otra igual de distante, pero no pasar cerca y salir por el otro lado.

```json
{ "condition": "restrained", "effects": ["own-saves-disadvantage"], "saves": ["dex_save"] }
```

**Daño que cambia un estado (Capability API 1.133).** `damage` cambia lo que inflige quien lo tiene; `damage-taken` cambia lo que recibe quien lo tiene. Ambos aceptan `flat`, `dice` (y `minus`) o `times: 0.5 | 2`. Las sumas se aplican una vez por impacto de ataque, aunque el impacto tenga varias cláusulas de daño; los críticos duplican los dados añadidos igual que el conjunto duplica sus demás dados. Las salvaciones y los impactos automáticos no reciben ninguna, a menos que el cambio establezca `alsoUnrolled` (Capability API 1.471 o posterior). `times` multiplica todo el impacto después de las sumas y antes de la resistencia, redondeando el total hacia abajo una sola vez entre todas sus cláusulas. Las cantidades añadidas se enfrentan a la resistencia con su propio `damageType`, o con el tipo del impacto si se omite `damageType`. Las sumas del mismo tipo se unen a esa cantidad antes de la resistencia.

`attacks` es `weapon`, `spell` o `any` (el predeterminado). Las filas de listas de ataques y los ataques de objetos equipados son armas, igual que las tiradas de ataque de perfil contra un solo objetivo; las capacidades de catálogo (incluido el lanzamiento de conjuros de las criaturas) y los usos de objetos son ataques de conjuro u otros. `blow: "melee" | "ranged"` sigue a 1.118, así que un arma arrojadiza a su alcance es cuerpo a cuerpo. `ability` nombra el atributo elegido para la tirada de ataque: el atributo de una fila, o el primer mejor atributo que ofrece un objeto (incluido el de destreza). Una acción de perfil no tiene ninguno a menos que indique su propio `ability`, así que una acción de perfil sin atributo nunca coincide con una restricción de atributo. `attacks`, `blow` y `ability` también limitan un cambio a `attacks`, y `blow` uno a `defense` (consulta [Cambios a las tiradas de ataque](ruleset-mechanics.md#changes-to-attack-rolls)). Los demás objetivos de modificador las rechazan, y solo los dos objetivos de daño admiten `damageType`. `fromSource: true` es para `damage-taken`: el impacto debe venir de quien aplicó el estado registrado. También va en un cambio a `attacks-taken` con un `mode` (Capability API 1.502). Un estado no registrado, un nivel o un objeto no tienen origen que los aplique y no pueden coincidir.

En 5e, declara estos IDs de estado en la ficha y pon después estas entradas en `combat.conditions`:

```json
[
  {
    "condition": "divine_favor",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "dice": "1d4", "damageType": "radiant" }]
  },
  {
    "condition": "rage",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "blow": "melee", "ability": "str", "flat": 2 }]
  },
  {
    "condition": "enfeebled",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "ability": "str", "times": 0.5 }]
  },
  {
    "condition": "hunters_mark",
    "modifiers": [{ "to": "damage-taken", "attacks": "weapon", "fromSource": true, "dice": "1d6" }]
  }
]
```

Divine Favor y Rage recaen en su lanzador; Ray of Enfeeblement y Hunter's Mark, en su objetivo. Hex usa la entrada `damage-taken` de la marca con `attacks: "any"` y `damageType: "necrotic"`. Los niveles y los efectos `worn`, `carried` y `otherwise` de requisito de los objetos comparten estos modificadores. El menú de ataque solo cuenta las propias sumas y multiplicadores de quien lo tiene; nunca incluye daño que dependa de una marca en el objetivo. Los resúmenes de la ficha y del prompt describen los propios modificadores de daño de quien lo tiene, y la vista de batalla también describe los que recibe. Los paquetes que usan cualquiera de los dos objetivos requieren schemaVersion 2 y capabilityApi 1.133 o posterior, también cuando el objeto está en un archivo de catálogo separado.

**Números que cambia un estado.** Cada entrada de `modifiers` nombra lo que cambia, `to`, y en cuánto:
- `defense`: el número que debe alcanzar un ataque contra el portador. Un número fijo, o `atLeast` para un mínimo (consulta [Cambios a las pruebas, la defensa y la cobertura](ruleset-mechanics.md#changes-to-checks-defense-and-cover)).
- `attacks`, `saves`, `checks`: las tiradas de ataque, salvaciones y pruebas de enfrentamiento del propio portador. Un número fijo, o `dice` tirados cada vez que se hace la tirada (`"1d4"`); `minus: true` resta los dados en vez de sumarlos.
- `speed`: cuánto camina el portador, en tu propia unidad de distancia (`flat`), o `times` 0.5 o 2 para la mitad o el doble, aplicado después de cada cambio fijo. Solo se lee en un tablero, igual que `speed-zero`.
- `health-max`: `times` 0.5 y nada más reduce a la mitad el máximo de salud de quien lo tiene, redondeado hacia abajo y nunca por debajo de 1 (Capability API 1.115). Un contador de salud de casillas no tiene máximo que reducir. La salud por encima del máximo reducido se pierde al empezar el combate, y la curación nunca lo supera.
- `damage`, `damage-taken`: descritos arriba.
- `attacks-taken`, `checks-taken`, `save-difficulty`: los ataques contra el portador y las pruebas para encontrarlo, ambos solo con un `mode`, y la dificultad de las salvaciones que exige el portador, con un número fijo. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).

Un modificador con `flat` también puede llevar `kind`, y un estado que contiene un `value` puede escribir `perValue` en lugar de `flat` (también en una entrada de `budgets`). Ambos son Capability API 1.860: consulta [Estados con un valor](#conditions-with-a-value).

Un modificador a `checks` puede nombrar sus propias `skills`, y uno a `saves` sus propias `saves`, que lo restringen en lugar de las del estado. Cualquiera de ellos puede tirar dos veces con `mode: "advantage"` o `"disadvantage"`, que se cuenta junto con los efectos del mismo nombre y se cancela igual que ellos, con o sin un número al lado; así, un mismo estado puede hacer Sneak más difícil y Climb más fácil a la vez. Estas tres claves necesitan Capability API 1.53. Un cambio a `attacks` también admite `mode` (Capability API 1.247).

```json
{ "condition": "muddy", "modifiers": [{ "to": "checks", "skills": ["sneak"], "mode": "disadvantage" }] }
```

Un número fijo incluye su signo (positivo o negativo), y 0 se rechaza. Cada modificador se muestra en el registro junto a la tirada que cambió, con el nombre del estado ("12 + 5 + 3 (Blessed) = 20"), y la probabilidad de acertar y la de ganar del menú lo tienen en cuenta. Los estados se acumulan entre sí; el mismo estado dos veces sigue siendo un estado.

```json
"conditions": [
  { "condition": "blessed", "modifiers": [{ "to": "attacks", "dice": "1d4" }, { "to": "saves", "dice": "1d4" }] },
  { "condition": "shielded", "modifiers": [{ "to": "defense", "flat": 5 }] },
  { "condition": "slowed", "modifiers": [{ "to": "speed", "times": 0.5 }, { "to": "defense", "flat": -2 }] }
]
```

<a id="levels-that-count-as-conditions"></a>

### Niveles que cuentan como estados

- `levels`: opcional. Niveles de un contador vivo que cuentan como estados mientras el contador esté lo bastante alto, que es como se expresa un estado que empeora por pasos, como el agotamiento. Cada entrada nombra un `track` simple (no un contador de heridas), el nivel `at` en el que empieza y lo que hace, con los mismos `effects`, `modifiers`, `failsSaves`, `saves` y `skills` que tiene un estado. Cuenta cada nivel que ha alcanzado el contador, así que se suman a medida que sube. Un nivel no tiene origen y solo termina cuando baja el valor del contador que lee, así que `half-move-to-stand`, `ends-on-damage`, `cannot-target-source`, `cannot-target-source-side` y `cannot-approach-source` se rechazan en uno. Solo un combatiente con ficha tiene contadores. El registro nombra un nivel por su contador y número ("- 1 (Heat 3)").

  En lugar de `track`, un nivel puede leer un valor `derived` (Capability API 1.54), calculado con el estado vivo y los objetos del personaje, para que nadie tenga que marcar nada: Ember Roads ralentiza a cualquiera que lleve 10 de volumen o más.

  ```json
  {
    "derived": "bulk_carried",
    "at": 10,
    "modifiers": [
      { "to": "speed", "flat": -2 },
      { "to": "checks", "skills": ["sneak"], "flat": -1 }
    ]
  }
  ```

  Un umbral que varía de un personaje a otro ("more than five times Strength") es un valor derivado que lo resta: `scale` por -1 da la parte que hay que restar, y una `sum` de ambos es lo que lee el nivel.

  ```json
  "levels": [
    { "track": "exhaustion", "at": 1, "effects": ["own-checks-disadvantage"] },
    { "track": "exhaustion", "at": 2, "modifiers": [{ "to": "speed", "times": 0.5 }] },
    { "track": "exhaustion", "at": 3, "effects": ["own-attacks-disadvantage", "own-saves-disadvantage"] },
    { "track": "exhaustion", "at": 4, "modifiers": [{ "to": "health-max", "times": 0.5 }] },
    { "track": "exhaustion", "at": 5, "effects": ["speed-zero"] },
    { "track": "exhaustion", "at": 6, "defeats": true }
  ]
  ```

  `"defeats": true` retira permanentemente del combate a quien lo tiene en cuanto empieza la pelea, antes de que nadie se mueva (Capability API 1.115). Engine aplica `defeats` y la pérdida de salud por un máximo reducido a la mitad una sola vez, al empezar el combate. Cualquier otro nivel se comprueba cada vez que se lee el número que cambia.

  Los oponentes también llevan contadores (Capability API 1.115). Uno sin ficha empieza con los `tracks` que se le dan, por tus IDs de contador: una criatura que propone el Game Master puede nombrarlos (`"tracks": { "exhaustion": 2 }`), igual que un oponente del bestiario que se pone en un combate. Los `conditionImmunities` de una criatura pueden nombrar un contador que lee un nivel, y entonces ninguno de los niveles de ese contador le afecta, tenga ficha o no: los muertos vivientes y los constructos de 5e, inmunes al agotamiento.

  Los modificadores, los niveles y los efectos de prueba necesitan Capability API 1.45.

<a id="contests-dying-damage-and-threat"></a>

### Enfrentamientos, agonía, daño y amenaza

- `checks` y `contests`: opcionales. Lo que lee un enfrentamiento y los enfrentamientos que cualquiera puede iniciar en un combate: agarrar, empujar, liberarse. Consulta Enfrentamientos, más abajo. Capability API 1.43.
- `concentration`: opcional. Campo vivo `text` que registra lo mantenido, `save` exigida por el daño, `floor` mínimo de dificultad y `fromDamage`, proporción del daño recibido que fija la dificultad si supera `floor`. Empezar otra capacidad de concentración termina la anterior; fallar la salvación la termina y quita los estados que mantenía.
- `dying`: opcional, con `kind: "saves"` o `kind: "value"`. Con `"saves"`, dos contadores de tiradas (la cantidad necesaria es el máximo de cada uno), `dice`, `succeedAt`, efectos de caras extremas (`naturals.max`: `revive-1` o `success`; `naturals.min`: `one-failure` o `two-failures`), coste de daño estando caído (`damageWhileDown`, `criticalWhileDown`) y `condition` del personaje caído. Sin bloque, salud cero lo deja caído y curar lo devuelve.
  Con `kind: "value"` la regla es, en cambio, un solo contador que sube y baja; consulta La agonía como un solo contador, más abajo. Capability API 1.875.
- `damageTypes`: opcional. Tipos del sistema, comparados sin distinguir mayúsculas.
- `damageKinds`: obligatorio si `health` es un contador de heridas y rechazado si es una reserva o un contador simple; solo las marcas de un contador de heridas registran un tipo de daño (consulta [Contadores de heridas](ruleset-sheets.md#wound-tracks-health-that-is-a-track-not-a-number)). Define qué `kinds` marca cada golpe y cuántas casillas. `default` recibe lo no asignado, incluido daño sin tipo; `byType` asigna `damageTypes` a tipos de marca, ignorando mayúsculas: `"Fire"` y `"fire"` son una clave y declarar ambas se rechaza. `marks` no tiene predeterminado porque las respuestas son opuestas: `"per-point"` cuenta niveles de salud según daño, así que tres de daño marcan tres casillas y reducirlo ayuda; `"per-blow"` marca una casilla si el golpe acierta, sea cual sea su fuerza. En ese modo, un golpe con varias cláusulas marca una casilla usando el tipo más grave que acertó. Indica cuál usa el sistema: `{ "default": "bashing", "byType": { "fire": "aggravated" }, "marks": "per-point" }`.
- `pool`: obligatorio en `dice-pool` y rechazado en las otras dos clases. Consulta Un combate tirado con reservas.
- `spendLimits`: opcional. Cuánto de una reserva viva puede gastar un combatiente por `turn` o por `round` en un combate, sea del tipo que sea: `[{ "pool": "blood", "max": { "derived": "blood_per_turn" }, "per": "turn" }]`. `max` se lee una vez al empezar el combate. Un coste que supera lo que queda del límite no se puede pagar, así que queda fuera del menú, por mucho que haya en la reserva. Un límite por turno vuelve a empezar al inicio del turno de su portador, y uno por ronda, al empezar una ronda. Un oponente escrito con números simples no paga nada de una ficha, así que un límite nunca le afecta; un oponente escrito como ficha paga de sus propias reservas y queda sujeto al límite como cualquier otro. Capability API 1.47.
- `threat`: opcional y necesario para bestiarios. `tiers` es la escala de adversarios: ID, etiqueta, intervalo `health`, `defense`, `toHit`, intervalo `damagePerRound` y `saveDifficulty`. Cada criatura nombra un nivel; un oponente inventado se ajusta al nivel que pidió el Game Master, sin salirse de tu escala. `damagePerRound` expresa lo que hace a UN objetivo por ronda, incluida toda su secuencia.
  Un nivel puede llevar `worth`, el valor que representa una criatura de ese nivel frente a un presupuesto de encuentro (los puntos de experiencia según el valor de desafío de 5e), y `threat` puede llevar `budget`, lo que puede contener una pelea para el grupo que la afronta (Capability API 1.803):
  - `level`: los campos numéricos cuya suma es el nivel de un miembro (5e: uno por clase).
  - `steps`: los pasos de dificultad, de menor a mayor, cada uno `{ "id", "label" }`.
  - `byLevel`: `[{ "level": 5, "worth": [500, 750, 1100] }]`, un valor por paso para un miembro de ese nivel en adelante, con los niveles en orden ascendente.
  - `crowd`: opcional, `[{ "from": 2, "times": 1.5 }]`, el factor por el que se multiplica el valor de los oponentes una vez que hay esa cantidad; `smallParty` y `largeParty` leen una fila más arriba para un grupo menor que el primero y una fila más abajo para uno mayor que el segundo (los multiplicadores de 5e 2014). Omítelo para el presupuesto de SRD 5.2, que suma los valores tal como son.
  - `forGame`: opcional, el paso en el que se juega cada dificultad del juego (`casual`, `normal`, `hard`, `brutal`). Si no se indica, toman los pasos en orden, y cualquiera que exceda el último se juega en el último.
  - `floor`: opcional, de 0,1 a 1 (Capability API 1.879), la proporción del presupuesto que debe valer una pelea como mínimo. Si una pelea inventada vale menos, el Engine sube a sus oponentes inventados una categoría a la vez, empezando por los de menor categoría, hasta que la pelea alcanza esa proporción o no cabe ninguna subida dentro del presupuesto. Las criaturas del bestiario nunca suben de categoría.

  Se informa al Game Master del valor de cada nivel y del presupuesto del grupo antes de que escriba una pelea. Si inventa una pelea cuyo valor supera el presupuesto, se reduce: el oponente inventado de mayor valor baja un nivel, y vuelve a bajar hasta que se ajuste; una pelea con un jefe puede llegar al siguiente paso superior. Una criatura de bestiario y una que regresa de una pelea anterior se cuentan tal como son, y Engine no cambia una pelea escrita por el autor de una historia. Las reducciones se indican en los ajustes de la pelea.

<a id="keys-explained-elsewhere"></a>

### Claves explicadas en otras secciones

Claves que se explican más abajo en esta página: `symbols` (Un combate tirado con dados de símbolos), `damage` (Dados de daño mínimos), `daze` (Un impacto que aturde), `creatureTypes` y `sizes` (Criaturas), `styles`, `distance`, `ranged`, `cover`, `elevation` y `opportunity` (Posiciones), y `signatureAtTurnStart` (Ventanas). `hiding` y `readying` se describen en `standard`, más arriba.

Claves que se explican en otras páginas:

- `roundSeconds`: cuántos segundos de tiempo de juego dura una ronda, de 1 a 3.600 (5e: 6). Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `display`: cómo muestra tu sistema la pantalla de combate: un nombre corto para la columna de defensa, ocultar esa columna y qué reservas de la ficha se muestran debajo de un turno. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `offHand`: el presupuesto del que se paga un segundo ataque con un arma en la otra mano, y si su daño conserva un atributo positivo. Sin él no hay ataques con la otra mano. Consulta [Objetos de conjuntos de reglas](ruleset-items.md).
- `sheetHides`: columnas de listas de la ficha cuyas palabras añaden resistencias, vulnerabilidades, inmunidades o inmunidades a estados. Consulta [Objetos de conjuntos de reglas](ruleset-items.md).
- `poses`: qué estados vivos dibujan a quien los tiene moviéndose a escondidas, y qué capacidades se lanzan rezando. Solo lo leen las ilustraciones y las marcas del combate. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `mounts`: montar una criatura dispuesta del mismo bando. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `underwater`: combatir bajo el agua y aguantar la respiración. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `jumping`: saltos de longitud y de altura. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `languages`: qué filas de listas de la ficha nombran los idiomas de un personaje. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `senses`: sentidos que funcionan donde los ojos no pueden, como visión en la oscuridad, visión ciega y visión verdadera, hasta 12. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `sight`: qué efecto tiene no ser visto sobre los ataques, qué sentido es la vista y cómo funcionan la oscuridad y la luz en un combate. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `components`: lo que puede requerir usar algo, como los componentes verbales, somáticos y materiales de 5e, hasta 8. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `casting`: cuántos conjuros puede contener un turno, como la regla de 5e sobre conjuros de acción adicional. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `behavior`: cómo afronta un combate cada combatiente que interpreta Engine (temperamento, rol, objetivos y más), salvo que su tipo de criatura o perfil diga otra cosa. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `minds`: qué tan inteligentes son las tácticas de Engine para un combatiente que interpreta, leído de una de sus puntuaciones de atributo en hasta cinco niveles. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).
- `morale`: cuándo pierde la moral un combatiente que interpreta Engine, y si huye o se rinde. Consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md).

<a id="attacks-and-damage"></a>

## Ataques y daño

Así es como un ataque, un conjuro o un uso elegido en el menú se convierte en una tirada y una cantidad.

<a id="what-a-fight-reads-from-mechanics"></a>

### Qué lee un combate de `mechanics`

`kind` determina si `amount` es daño o curación; cualquier entrada marcada como `reaction` queda fuera del menú, al igual que una entrada `utility`, salvo que cambie la economía de acciones del propio turno (véase más abajo). `attackRoll` realiza una tirada contra la defensa del objetivo con el `toHit` de la lista; `autoHit` omite por completo ese paso. `save` tira la salvación del propio objetivo contra la `saveDifficulty` de la lista, y `onSuccess` determina si un éxito recibe la mitad o nada. `targetCount` indica a cuántos objetivos puede dirigirse. Una capacidad que no tira para atacar (un área contra la que todos realizan una salvación, algo que impacta automáticamente) tira sus dados UNA VEZ para todos ellos; una que tira para impactar a cada objetivo vuelve a tirar sus dados por cada impacto. `applies` impone condiciones a lo que afecta, cada una con una `duration` de `instant` o `until-dispelled` (sin duración propia: permanece hasta que algo la retire), `until-save` (que necesita `saveEnds` a su lado), `this-action` (desaparece al terminar la acción a la que responde) o `{ "rounds": n }`, y un `saveEnds` opcional que identifica la salvación y si se repite en `turn-end` o `turn-start` (o en `damaged`, `action`, `source-turn-start` o `days`; consulta [Qué los termina](ruleset-mechanics.md#what-ends-them)). Las rondas descuentan los turnos propios del portador a medida que termina cada uno; `{ "rounds": 1, "at": "turn-start" }` los cuenta a medida que empieza cada uno, que es como se dice "hasta el inicio de tu siguiente turno". `"of": "source"` (Capability API 1.119) cuenta en su lugar los turnos de quien lo aplicó, empezando por el siguiente, que es como se dice de otra persona "hasta el final de tu siguiente turno". El `{ "duration": { "rounds": 1, "of": "source" }, "endsAfter": "attacked" }` de Guiding Bolt da ventaja a la siguiente tirada de ataque contra su objetivo antes del final del siguiente turno del lanzador. Si el origen sale del combate, las rondas se cuentan en los propios turnos del portador. Los `delays` de un estado de combate (Capability API 1.120) retienen lo que usa quien lo tiene: una acción de uno de sus `catalogs`, pagada con su `budget`, tira un dado de `chance.sides` y, con `chance.atLeast` o más, todavía no ocurre. Al empezar el siguiente turno de quien lo tiene, se completa con ese mismo presupuesto y sigue como habría seguido, respuestas incluidas, y si no puede actuar o no le queda nada de ese presupuesto, se pierde. Lo que costó sigue gastado en ambos casos. El Slow de 5e es `"delays": { "catalogs": ["spells"], "budget": "action", "chance": { "sides": 20, "atLeast": 11 } }`. `endsAfter` quita el estado tras el primer `own-attack` (la siguiente tirada de ataque del portador), `own-hit` (su siguiente ataque con arma que impacte, Capability API 1.503), `attacked` (la siguiente tirada de ataque contra el portador), `attacked-by-source` (la siguiente de quien aplicó el estado, Capability API 1.502) u `own-save` (la siguiente salvación del portador), aunque le queden rondas, así que `{ "duration": { "rounds": 1 }, "endsAfter": "own-attack" }` es "en su siguiente ataque antes del final de su siguiente turno". Un estado que dura un ataque cubre todo el ataque, daño incluido. Si el mismo golpe aplica una nueva copia del estado, la nueva copia se queda. Ambos necesitan Capability API 1.45. `temporary` concede puntos temporales a la reserva de salud, que nunca se acumulan: se conserva la protección mayor. `scales` aumenta la cantidad con los DADOS adicionales que su tabla indica para el valor que lee. `cost` se paga mediante el comando `use` de la propia ficha, y `budget` cambia qué presupuesto gasta la entrada.

`plus` contiene hasta tres cantidades MÁS en el mismo golpe, junto a `amount`, cada una con su propia tirada y tipo ("and 2d6 fire"). Una cláusula es `{ "dice": "2d6", "flat": 1, "type": "fire" }` y puede llevar su propia `save`, `{ "save": "con_save", "difficulty": 13, "onSuccess": "none" | "half" }`, que tira el OBJETIVO con independencia de lo que ya le haya exigido la acción: `none` elimina toda esa cláusula con un éxito y `half` deja la mitad, mientras que el resto del golpe no cambia en ninguno de los casos. Sin `difficulty`, utiliza el número de la salvación de la propia acción y, después, la `saveDifficulty` de la lista. Un crítico duplica los dados de cada cláusula con la misma regla que duplica los de la primera cantidad; una cláusula sin `type` utiliza el tipo de daño del propio golpe, y el golpe completo sigue siendo UNA prueba de concentración, con el daño sumado, y una prueba para caer. Una cláusula necesita un `amount` al que acompañar, y un `heal` no lleva ninguna.

```json
{
  "kind": "attack",
  "attackRoll": true,
  "amount": { "dice": "1d8" },
  "damageType": "piercing",
  "plus": [{ "dice": "2d6", "type": "fire" }]
}
```

Tres claves indican cómo afecta una entrada a la economía de acciones del turno. Una entrada `utility` que declare cualquiera de ellas aparece en el menú en lugar de omitirse:

- `free`: no consume ningún presupuesto. Sigue pagando el `cost` que indique y no puede indicar también un `budget`.
- `gives`: `[{ "budget": "action", "count": 1 }]`, hasta cuatro. Usarla añade esos presupuestos en ese mismo momento, con un límite igual a lo que contiene un turno más lo concedido, para que nada pueda ahorrarse para un turno posterior.
- `standard`: `{ "actions": ["dash", "disengage", "hide"], "budget": "bonus" }`. Su poseedor puede realizar esas acciones estándar con ESE presupuesto. Se ofrecen junto a las ordinarias como `standard:<id>@<budget>`, y la propia entrada queda fuera del menú cuando solo concede ese permiso, porque un permiso no es algo que se ejecute.

Dos claves más dicen lo que cuesta un ataque o un uso (Capability API 1.856). Van en cualquier entrada que se tome del menú, y en el `use` de un objeto:

- `actions`: un número entero de 1 a 10, cuánto de su presupuesto gasta un uso. Uno si se omite. El precio entero sale de un solo presupuesto: el propio de la entrada (su `budget`, o el de su lista), o un presupuesto que el `grants` de un estado ofrece para ella. Las acciones extra que un estado añade al presupuesto propio de la entrada cuentan para el precio. Un presupuesto concedido es aparte y nunca se suma al propio de la entrada, así que dos que quedan en uno y uno en el otro no pagan un uso que cuesta tres. Un uso solo se ofrece mientras un presupuesto contenga el precio entero. No se puede escribir junto a `free`, en una entrada que solo da un permiso `standard` o `hiding`, porque nadie usa una entrada así, ni junto a un `rescue` que no nombra ningún `budget`, porque ningún presupuesto lo pagaría. El número propio de la entrada va antes que la columna `actions` de la lista.
- `lighter: true`: un ataque hecho con esta entrada toma los pasos de `lighter` de `combat.attackRoll.multipleAttack` en lugar de los habituales. Se rechaza salvo que esos pasos estén escritos. El `attack` de un objeto toma la misma clave.

Consulta [Ataques posteriores y acciones que cuestan más](#later-attacks-and-actions-that-cost-more).

Una entrada de `kind: "rider"` es PASIVA: nadie la ejecuta, nunca aparece en el menú y añade automáticamente una cláusula de daño al primer impacto que cumpla los requisitos en un período. Lleva `rider` y nada más que pueda ejecutarse:

```json
{
  "kind": "rider",
  "rider": {
    "on": "hit",
    "sources": ["attacks"],
    "requires": { "column": "finesse" },
    "when": ["advantage", "ally-adjacent-no-disadvantage"],
    "oncePer": "turn",
    "amount": { "dice": "1d6" }
  },
  "scales": {
    "from": { "field": "level" },
    "table": [
      [1, 0],
      [3, 1]
    ]
  }
}
```

`sources` identifica las listas de ataques de las que procede y `requires` una columna de sus filas con valor verdadero, de modo que un efecto adicional que solo se activa con ciertas armas puede especificarlas sin que Engine sepa qué es un arma; no indicar ninguna significa cualquier impacto de su poseedor. Un arma empuñada desde la bolsa no es una fila, así que `weapons` (Capability API 1.70) nombra además las propiedades de objeto con las que se activa: `"weapons": { "tags": ["finesse", "ranged"] }` se activa con un impacto de un arma empuñada que tenga cualquiera de esas propiedades, incluido su golpe con la mano secundaria. Nombrar solo `weapons` no se activa con ninguna fila, y nombrar solo filas no se activa con ninguna arma empuñada. `when` acepta CUALQUIERA de sus opciones: `advantage` significa que la tirada de ataque final tenía ventaja, y `ally-adjacent` es un aliado del atacante que esté en pie y pueda actuar, a una casilla del objetivo en un tablero o en cualquier lugar si no hay tablero. `ally-adjacent-no-disadvantage` (Capability API 1.126) exige además que la tirada final no tenga desventaja una vez que la ventaja y la desventaja se anulan; el ejemplo anterior lo usa para Sneak Attack. `target-hurt` (Capability API 1.393) es un objetivo por debajo de su salud completa, y `target-surprised` y `target-not-yet-acted` (Capability API 1.544) son un objetivo sorprendido y uno que todavía no ha tenido un turno. `oncePer` es `turn` (se renueva al inicio de todos los turnos, de modo que un golpe realizado mientras actúa otra persona todavía puede incluir uno), `round` u `own-turn` (solo en el propio turno de su portador, Capability API 1.393). `amount` crece con el `scales` de la propia entrada, y `type` es el tipo de daño, cuyo valor predeterminado es el del propio golpe.

<a id="how-rolls-are-resolved"></a>

## Cómo se resuelven las tiradas

Estas secciones explican cómo interpretar una tirada por grados de éxito, por éxitos contados o por símbolos.

<a id="four-degrees-of-success"></a>

### Cuatro grados de éxito

Algunos sistemas leen un ataque o una salvación como uno de cuatro resultados: un éxito crítico, un éxito, un fallo o un fallo crítico. Pon `attackRoll.outcomes` en `"resolution"` y el combate lee las franjas que declaraste en `resolution.outcomes` en lugar de un impacto o un fallo simple. Declarar las franjas no basta por sí solo: sin el interruptor, un combate tira y compara como siempre lo hizo. Necesita Capability API 1.855.

El ajuste tiene cinco requisitos, y el conjunto de reglas se rechaza sin ellos:

- `resolution.kind` es `"dice-sum"`, porque solo una tirada sumada tiene un margen sobre una defensa o una dificultad.
- `resolution.outcomes` está declarado y se lee `by: "margin"`, que es cuánto supera la tirada a la defensa o a la dificultad.
- `attackRoll.dice` es un solo dado.
- `attackRoll.naturals` es `none` tanto para `max` como para `min`. Deja que las franjas se muevan con una cara natural en su lugar, con `resolution.outcomes.naturals: "shift"`.
- No hay `criticalFrom`.

Cada franja se lee por sus indicadores, no por su nombre:

| Franja          | Un ataque es       | Una salvación básica recibe      |
| --------------- | ------------------ | -------------------------------- |
| Crítico y éxito | un impacto crítico | ningún daño                      |
| Éxito           | un impacto         | la mitad, redondeada hacia abajo |
| Fallo           | un fallo           | todo                             |
| Crítico y fallo | un fallo           | el doble                         |

Un combate con una salvación usa el mismo dado que el ataque (`attackRoll.dice`), así que las mismas franjas leen también las salvaciones. El resultado de una salvación sigue su franja, así que toda regla que pregunte si una salvación tuvo éxito ve la respuesta de la franja. Una Legendary Resistance convierte un fallo en un éxito simple, así que una salvación básica recibe la mitad. Evasion no recibe nada en cualquier éxito y la mitad en cualquier fallo. El `failedBy` de una salvación sigue leyendo el margen numérico, no la franja, así que un 20 natural que sube un fallo a una franja de éxito no cambia cuánto se quedó corta la tirada. Los modificadores de daño de los estados se aplican después de la parte básica, como lo hacen después de `half`.

`onSuccess: "basic"` es un valor más para una salvación. Va junto a `none`, `half` y `negates` en el `save` de una acción o de una entrada, y junto a `none` y `half` en el `save` propio de una cláusula `plus`. Se rechaza salvo que `attackRoll.outcomes` sea `"resolution"`.

`critical: "double-total"` inflige el doble de lo que tiró el golpe, dados y parte plana juntos, para la primera cantidad y para cada cláusula `plus`. Duplica el total escalado, mientras que `double-dice` solo vuelve a tirar los dados y deja intacta la parte plana. Los modificadores de daño del propio atacante se duplican con él, tanto los que suman como los que restan, pero las reducciones de daño del objetivo no. Una cláusula que solo existe en un crítico no se duplica otra vez. Funciona con o sin el ajuste `outcomes`.

Un evento de ataque nombra la franja en la que se quedó el resultado, y el registro de combate imprime esa franja en lugar de "hit", "miss" o "critical". Cuando un efecto cambia el resultado después de la tirada, como Adamantine convirtiendo un impacto crítico en un impacto, el evento nombra la franja del conjunto de reglas para el nuevo resultado, o ninguna franja si ninguna coincide. El `outcome` del evento sigue siendo `hit`, `miss` o `critical`.

Un evento de salvación nombra la franja en la que cayó su tirada. Cuando una Legendary Resistance convierte una salvación fallida en un éxito, el evento de salvación conserva su franja tirada, y le sigue una línea de Legendary Resistance en el registro.

Los enfrentamientos leen las mismas franjas. Un enfrentamiento con `defenderDc`, `onCriticalWin` o `onCriticalLoss` lee su margen sobre ese número con estas franjas: un éxito crítico puede hacer más que un éxito, y un fallo crítico puede aplicar un estado a quien actúa. Consulta [Tirada contra la DC propia del objetivo](#rolled-against-the-targets-own-dc).

Estos son los grados de éxito de las reglas de la Remaster de 2e, con un 20 natural o un 1 natural que mueve el resultado una franja:

```json
"resolution": {
  "kind": "dice-sum",
  "dice": { "count": 1, "sides": 20 },
  "outcomes": {
    "by": "margin",
    "naturals": "shift",
    "tiers": [
      { "id": "critical_success", "label": "Critical success", "atLeast": 10, "success": true, "critical": true },
      { "id": "success", "label": "Success", "atLeast": 0, "success": true },
      { "id": "failure", "label": "Failure", "atLeast": -9 },
      { "id": "critical_failure", "label": "Critical failure", "critical": true }
    ]
  }
},
"combat": {
  "kind": "attack-vs-defense",
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "naturals": { "max": "none", "min": "none" },
    "critical": "double-total",
    "outcomes": "resolution"
  }
}
```

Una salvación escrita `{ "save": "reflex", "difficulty": 20, "onSuccess": "basic" }` entonces no recibe nada en un éxito crítico, la mitad en un éxito, todo en un fallo y el doble en un fallo crítico. Lo que una franja aplica al objetivo, como un estado con un valor en un fallo y uno mayor en un fallo crítico, se escribe con `on` (consulta [Estados con un valor](#conditions-with-a-value)).

<a id="a-fight-thrown-in-pools-dice-pool"></a>

### Un combate tirado con reservas: `dice-pool`

Un conjunto `dice-pool` cuenta éxitos en vez de sumar dados, y sus combates también pueden hacerlo. `"kind": "dice-pool"` necesita que `resolution.kind` sea `"dice-pool"`, y lee la ficha como ya lo hacen tus pruebas de reserva: **cada número que suma una tirada es una cantidad de dados, y cada número con el que se compara es una cantidad de éxitos.** Se usan las mismas claves que en otros combates:

- Un número para acertar (el de una fila de ataque, el `toHit` de una lista de capacidades, el de una acción de criatura) es la reserva que tira un ataque. El dado, el objetivo que debe alcanzar un dado y las caras con las que se duplica, explota, cancela y pifia son las de tu `resolution`. El contador de heridas que nombra tu `resolution.penaltyFrom` resta su penalización de la reserva, igual que en una prueba.
- `defense` es cuántos éxitos necesita un ataque, y nunca menos de uno. El modificador de un estado a `defense` y la cobertura (`cover.bonus`, o `cover.threeQuarters`) se suman a ella.
- Cada éxito por encima de los necesarios añade un dado de daño. Una pifia siempre falla. No hay impactos críticos: un impacto fuerte recibe dados de daño adicionales.
- El número de una salvación es su reserva, y su dificultad, los éxitos que necesita. Un enfrentamiento tira la prueba de cada bando como reserva, y gana el bando con más éxitos.
- El modificador de un estado a ataques, salvaciones o pruebas son dados que se añaden o se quitan, así que es un número `flat`: un modificador tirado (`dice`) se rechaza.
- El daño son dados de tu dado: los `dice` de una cantidad (de una criatura, de una entrada) indican cuántos y deben ser de tu dado, y su parte `flat` son éxitos automáticos, que nunca se tiran. La columna de dados de daño de una fila de ataque se lee por su cantidad, `damage.ability` añade como dados la puntuación de ese atributo y `damage.bonus` añade éxitos automáticos. `perCostStep` y `scales` añaden dados, como siempre. La curación y los puntos temporales son cantidades, y se suman como antes.
- La iniciativa es una suma (`initiative.dice` y `modifier`), o una reserva si la pides (`initiative.pool`, abajo), y una regla de muerte conserva sus propios dados.

El bloque `pool` establece las demás tiradas de un combate de reservas:

```json
"pool": {
  "advantage": true,
  "damageTarget": 6,
  "soak": { "roll": true, "byKind": { "knock": { "abilityMod": "sinew" } } }
}
```

- `advantage`: si una tirada con ventaja o desventaja se tira dos veces. Con ventaja se conserva la que tiene más éxitos (una pifia cuenta como menos éxitos que cualquier tirada sin pifia). Sin esta clave, el combate tira una sola vez aunque un estado dé ventaja.
- `damageTarget`: el objetivo por dado contra el que se tiran los dados de daño y de absorción. El objetivo predeterminado de tu resolución si lo omites. Esos dados cuentan una vez cada cara igual o superior a él y nada más: con ellos nada se duplica, explota, cancela ni pifia.
- `soak`: lo que un objetivo resta del daño que hace un impacto, por tipo de daño. `all` es una referencia de valor para cualquier tipo, y `byKind`, una por cada tipo de tu contador de salud, que tiene prioridad sobre `all` para su tipo; un tipo que no nombra ninguno de los dos no se absorbe. Con `"roll": true`, el objetivo tira esa cantidad de dados contra el objetivo de daño y cada éxito resta uno. Con `"roll": false`, el número se resta de los dados de daño antes de tirarlos, así que nunca afecta a los éxitos automáticos, que la absorción tirada resta como cualquier otro. El daño nunca baja de cero, y el objetivo no tira para absorber un golpe que no causó daño. Una criatura da sus propios números como `soak: { "all": 1, "byKind": { "knock": 3 } }`, lo que necesita que el `soak` del bloque indique cómo se absorbe. La resistencia, la vulnerabilidad, la inmunidad y `resist-all` se aplican después de la absorción, a lo que queda.
- `hardness`: una referencia de valor para la dureza de un combatiente, si la iniciativa es un número que mueven los ataques. Consulta [Armadura y efectos puestos en un combate](ruleset-items.md#armor-and-worn-effects-in-a-fight).

Engine tira el daño por separado para cada objetivo, porque cada uno tiene sus propios éxitos adicionales y su propia absorción. La segunda cláusula de un golpe y un efecto adicional son cada uno su propia reserva de daño de su propio tipo, sin dados extra del impacto. El menú calcula con exactitud la previsión de una reserva: la probabilidad de alcanzar los éxitos necesarios y el daño esperado después de la absorción del primer objetivo.

Gravewatch está escrito así: sus guardianes tiran una puntuación y un oficio, absorben los golpes contundentes con Sinew y no absorben en absoluto los desgarros, pueden gastar un punto de Resolve por turno y vuelven a tirar la iniciativa cada ronda.

**Declarar en orden inverso no está implementado.** Algunos sistemas hacen que todos declaren su acción antes de que nadie actúe, empezando por el más lento. En un combate donde cada combatiente elige una acción cuando llega su turno, declarar primero no cambia nada que lea ninguna regla, así que no hay ninguna clave para ello.

<a id="minimum-damage-dice"></a>

#### Dados de daño mínimos

Un combate de reservas puede garantizar un número mínimo de dados de daño incluso contra una absorción alta, como hace el **Overwhelming** de Exalted:

```json
"damage": { "minimum": { "derived": "overwhelming" } }
```

Esto es `combat.damage.minimum`, una referencia de valor que se lee de la ficha actual del **atacante**. Después de que la absorción estática quite dados a la primera reserva de daño de un impacto, la reserva sube al menos hasta este número. Son dados enteros, redondeados hacia abajo y limitados entre cero y `resolution.pool.max`, no éxitos automáticos: cada dado que sobrevive puede fallar. La absorción tirada sigue quitando éxitos después de la tirada de daño; no reduce una reserva de dados, así que el mínimo no protege los éxitos frente a ella. La resistencia y la inmunidad se siguen aplicando. Los golpes que gastan iniciativa ignoran el mínimo, igual que ignoran el daño del arma y la absorción; los golpes que quitan iniciativa lo usan.

Un arma puede sustituir el mínimo común con `item.attack.damage.minimum`. Acepta las mismas referencias de valor sobre quien la sostiene, o `{ "stat": "overwhelming" }` para una de las estadísticas numéricas propias del objeto. Un cero declarado también sustituye al mínimo común. Esto es distinto del `floor` de arma existente, que garantiza una cantidad de daño después de la absorción. Las cláusulas de daño adicionales y los efectos adicionales no reciben otro mínimo. El registro del combate y el diario muestran el mínimo resuelto junto a los dados. Tanto la clave de combate como la clave del arma requieren **Capability API 1.146** en un paquete, incluidas las armas de archivos de catálogo externos.

<a id="a-hit-that-dazes"></a>

#### Un impacto que aturde

```json
"daze": {
  "over": { "abilityScore": "stamina" },
  "measure": "damage",
  "condition": "dazed",
  "text": "The blow leaves them reeling until their next turn passes."
}
```

`combat.daze` es para los combates de reservas. `over` lee la ficha actual del **objetivo**, justo antes del impacto. Un solo impacto debe infligir **estrictamente más** daño que ese número, después de la absorción, las salvaciones y la resistencia. Sus cláusulas de daño cuentan juntas; los impactos separados nunca se acumulan para aturdir. En un contador que marca por golpe, un impacto que causa daño cuenta como un nivel. Un golpe que quita iniciativa en vez de salud no puede aturdir. Por ahora, `measure` solo es `"damage"`.

El objetivo se salta exactamente su siguiente turno. Los impactos que aturden antes de ese turno no acumulan más turnos saltados. El turno saltado sigue haciendo avanzar los relojes de los estados y el resto de la contabilidad de turnos, incluidos los cambios de ronda y la iniciativa que se vuelve a tirar. Guardar y volver a cargar el combate conserva el salto pendiente. `condition`, cuando aparece, nombra un estado declarado de la ficha. El combate lo marca hasta que pasa el turno saltado o termina el combate. Un estado que ya estaba presente se deja como está; la inmunidad al estado impide la marca, pero no el salto. `text` es una narración opcional, no otro efecto. El registro y el contexto de combate del Game Master registran el impacto y el salto. La clave requiere **Capability API 1.147**.

<a id="the-target-chooses-the-wound-kind"></a>

#### El objetivo elige el tipo de herida

Añade `remap` a la asignación existente `combat.damageKinds`; conserva su `default`, `byType` y `marks`:

```json
"damageKinds": {
  "default": "bashing",
  "byType": { "bullet": "lethal", "fire": "aggravated" },
  "marks": "per-point",
  "remap": [
    { "when": { "field": "vampire" }, "from": "lethal", "to": "bashing", "tags": ["firearm"] }
  ]
}
```

Un combate de reservas elige primero el tipo del ataque con su asignación normal y después lee el `when` de cada reasignación en el **objetivo**. Un número distinto de cero activa la regla. `from` y `to` deben ser tipos del contador de heridas de salud. Gana la primera regla que coincide; las reasignaciones no se encadenan. Se pueden dar como máximo 12. Con `tags`, al menos una debe coincidir con el ataque: un arma ya lleva `item.tags`, y las mecánicas de catálogo y el daño de las criaturas ya llevan `qualities`. Estos nombres proceden de `items.tags`. Sin `tags`, puede coincidir cualquier ataque de ese tipo. No hace falta ningún campo nuevo de etiqueta de ataque.

El tipo resultante decide tanto la **absorción** como las marcas de herida. Así, el impacto letal de un arma de fuego puede volverse contundente contra un vampiro y usar la absorción contundente; la misma arma de fuego contra otra persona, o una hoja contra ese vampiro, conserva su tipo normal. El _tipo_ de daño original del ataque no cambia para la resistencia y la inmunidad. Cada cláusula de daño usa su propio tipo y las etiquetas del ataque. El registro del combate y el diario muestran los tipos original y reasignado, y la previsión de daño lee la misma regla. Una criatura simple sin ficha puede cumplir una referencia constante, pero no puede aportar valores de ficha para estas reglas; dale una ficha de criatura para eso. Solo la nueva clave `remap` requiere **Capability API 1.148**; las asignaciones de tipos de daño anteriores mantienen su compatibilidad actual.

<a id="initiative-that-attacks-move"></a>

#### Iniciativa que mueven los ataques

Algunos sistemas de reservas mantienen la iniciativa como un número durante todo el combate y permiten que los ataques lo cambien. Un tipo de ataque le quita iniciativa al objetivo, otro gasta la iniciativa del propio atacante como daño, y un combatiente cuya iniciativa baja hasta un valor establecido se derrumba. Un combate `dice-pool` puede usar estas reglas (Capability API 1.48):

```json
"initiative": {
  "pool": { "abilityMod": "nerve" },
  "plus": 3,
  "resource": {
    "base": 3,
    "styles": [
      { "id": "press", "label": "Press", "takes": { "gain": 1 } },
      { "id": "telling", "label": "Telling blow", "spends": { "onMiss": [[0, 1], [6, 2], [11, 3]] } }
    ],
    "crash": { "at": 0, "condition": "reeling", "bonus": 5, "recoverAfter": 3 }
  }
}
```

- **La apertura.** Todos tiran `pool` dados al empezar el combate, y los éxitos más `plus` son su número, así que `resource` necesita `pool`: una tirada de iniciativa sumada solo establece el orden de turnos. El `initiativeModifier` de una criatura es su reserva, porque cada número que suma un combate de reservas son dados. El número se conserva: nunca se vuelve a tirar (`each` se rechaza junto a `resource`), y al empezar cada ronda el orden se ordena según los números tal como estén.
- **Estilos.** Cada ataque (una fila de ataque, una capacidad o entrada de catálogo que tira para acertar y causa daño, una acción de criatura que lo hace y una acción formada por otras acciones) se ofrece una vez por estilo, y un jugador elige el estilo antes que el objetivo. Hasta cuatro, cada uno toma o gasta, y al menos uno toma. Una elección que no nombra ningún estilo se hace en el primero; se rechaza una en la que no se ofrece el ataque. Un ataque conserva el estilo con el que se hizo hasta que termina, aunque una respuesta cambie el número de quien lo hace antes de que impacte.
- **Un estilo que toma.** Al impactar, el daño se tira como siempre (los dados extra del impacto, los dados del arma, la absorción por tipo, los éxitos automáticos), y lo que cuenta se resta del número del objetivo en vez de su salud. El atacante gana todo eso más `gain`.
- **Un estilo que gasta.** Solo se ofrece mientras el número del atacante esté por encima de la línea de derrumbe (0 si no das `crash`), y nunca para una acción formada por otras acciones, porque un número se gasta en un solo golpe. Al impactar, el daño es el número del atacante en el momento de hacer el ataque, en dados contra el objetivo de daño, y nada más: sin dados del arma, sin dados extra del impacto, sin éxitos automáticos, sin absorción. Marca la salud con el propio tipo de daño del ataque. Una vez terminado el ataque, un número que impactó en alguien vuelve a `base`, y uno que no impactó en nadie pierde lo que indica `onMiss` según el número con el que se hizo (`onMiss` es una tabla por pasos: pares `[at least, lose]` en orden ascendente; no se pierde nada por debajo del primero).
- **Derrumbarse.** Un número que cae hasta `crash.at` o por debajo se ha derrumbado: se le aplica la `condition` (uno de tus propios estados, y opcional), y quien lo llevó hasta ahí gana `bonus`. Un fallo que derrumba a quien lo hizo no da bonificación a nadie. Un combatiente derrumbado no puede usar un estilo que gasta. El derrumbe termina y se retira el estado cuando su número vuelve a superar `crash.at`, después de `recoverAfter` de sus propios turnos (su número vuelve a `base` al empezar ese turno) y cuando termina el combate, termine como termine. Un combatiente cuya tirada de apertura sea `crash.at` o menor empieza el combate derrumbado. `base` debe estar por encima de `crash.at`, o volver a `base` lo derrumbaría de nuevo.

El menú muestra la previsión propia de cada estilo: la probabilidad de impactar, y lo que tomaría un estilo que toma o el daño que haría uno que gasta. El panel de estado muestra el número de todos, y el registro indica cada cambio y su motivo: "Ada gains 5 initiative for crashing Rats, and is on 14." Cuando Engine elige, evalúa un golpe que toma con un turno de antelación: compara tomar ahora y gastar después con gastar ahora y volver a gastar desde `base`.

<a id="a-fight-thrown-in-symbol-dice-symbol-pool"></a>

### Un combate tirado con dados de símbolos: `symbol-pool`

Un conjunto `symbol-pool` lee símbolos en vez de números, y sus combates también pueden hacerlo, así que el motor resuelve toda la pelea sin preguntar al Game Master qué efecto tuvo una ventaja. `"kind": "symbol-pool"` necesita que `resolution.kind` sea `"symbol-pool"` y lee la ficha como ya lo hacen tus pruebas de símbolos:

- El número para acertar son los dados del atacante. En una ficha, el número de una fila de ataque combina su atributo y los rangos de su habilidad: el mayor indica cuántos dados se tiran y el menor cuántos se mejoran, igual que `pool.build: "larger-upgraded"` construye una prueba. Una acción de criatura lo expresa con `toHit` (sus dados) y `upgrades` (cuántos se mejoran), que necesita una reserva con un dado `upgrade` que no se construya mediante `sum`.
- `defense` indica cuántos dados de dificultad se tiran contra los del atacante. La `defense` de una criatura es su propio número de estos dados. La cobertura y el modificador a `defense` de un estado añaden dados de dificultad.
- El modificador de un estado a ataques, salvaciones o pruebas, y la penalización por heridas que nombra tu `penaltyFrom`, son dados de impulso cuando ayudan y de contratiempo cuando perjudican, así que son números `flat`: se rechaza un modificador tirado (`dice`). Una tirada con desventaja (por larga distancia o por un estado) añade un dado de contratiempo, y una tirada con ventaja añade un dado de impulso.
- Los éxitos netos (la cantidad que indica tu `success.needed`) hacen acertar un golpe. El número de una salvación son sus dados y su dificultad los dados contra ellos; un enfrentamiento tira los dados de cada bando y gana el que tenga más éxitos netos. La iniciativa puede tirarse como reserva (`initiative.pool`): sus éxitos netos son el número.
- El daño se suma como en un combate `attack-vs-defense`. Cada éxito neto añade `damage.perSuccess` (uno) a un impacto, todos los éxitos (`"counts": "all"`) o solo los que superan los necesarios para acertar (`"beyond"`), y la absorción del objetivo se resta del golpe entero, sin bajar de cero.
- Nada causa una pifia ni duplica una tirada de daño. Un crítico es algo que se compra con un gasto.

Lo que hacen los símbolos lo define el bloque `symbols`:

```json
"symbols": {
  "damage": { "perSuccess": 1, "counts": "all" },
  "soak": { "all": { "derived": "soak" } },
  "spends": [
    { "id": "boost", "label": "Boost an ally", "by": "attacker", "symbol": "a", "cost": 1, "boost": { "dice": 1, "on": "attacker-ally" } },
    { "id": "crit", "label": "Critical", "by": "attacker", "symbol": "a", "cost": 2, "when": "hit", "critical": true, "condition": { "id": "injured", "on": "target", "rounds": 3 } },
    { "id": "triumph", "label": "Triumphant blow", "by": "attacker", "symbol": "t", "cost": 1, "when": "hit", "critical": true, "damage": 2 },
    { "id": "strain", "label": "Overextend", "by": "target", "symbol": "h", "cost": 2, "track": { "id": "strain", "by": 1, "on": "attacker" } },
    { "id": "setback", "label": "Opening", "by": "target", "symbol": "h", "cost": 1, "setback": { "dice": 1, "on": "attacker" } },
    { "id": "despair", "label": "Weapon slips", "by": "target", "symbol": "d", "cost": 1, "condition": { "id": "disarmed", "on": "attacker" } }
  ]
}
```

- `soak`: lo que un objetivo resta de cada impacto, leído en su ficha. `all` es una referencia de valor para cualquier tipo de daño y `byKind` una por cada tipo de tu contador de salud, que tiene prioridad sobre `all` para su tipo. Una criatura da la suya con `soak: { "all": 2 }`, que necesita que se declare este `soak`.
- `spends`: hasta 16 cosas que puede comprar un símbolo que quede en la tirada de un ataque. `cost` de `symbol` lo compra una vez, y `max` (uno) indica cuántas veces puede comprarlo una tirada; un gasto que da un `condition` o un `critical` se aplica una sola vez, así que su `max` se queda en uno, y dos gastos no aplican un mismo estado (ni dos de un tipo `oneAtATime`) al mismo combatiente en la misma tirada. Un gasto no se compra si no haría nada: su estado no se aplicaría (se impide, o ya se tiene uno de su tipo) o su contador no tiene espacio para un paso entero en esa dirección (espacio que puede haber usado un gasto anterior de la misma tirada). `by` indica qué bando lo elige: el atacante gasta los símbolos que le favorecen (ventaja, triunfo) y el objetivo los que favorecen al objetivo (amenaza, desesperación). Un solo bando gasta un símbolo dado, y un gasto nunca compra con los éxitos, que ya hacen acertar el golpe y aumentan su daño.
- `when`: solo se compra en un `hit`, solo en un `miss` o en cualquiera (`any`, el predeterminado). `damage` (daño añadido al impacto, antes de la absorción) y `critical` (el impacto es crítico, así que se aplica una cláusula que diga `onCritical` y el registro lo indica) necesitan `"when": "hit"` y `"by": "attacker"`.
- Lo que hace un gasto, cualquiera de estas opciones: `condition` aplica uno de tus estados a alguien, durante `rounds` o hasta que algo lo termine; `track` mueve un contador vivo ordinario en `by` (tensión, estrés), nunca el contador de salud; `boost` y `setback` añaden esa cantidad de dados a la siguiente tirada que haga en este combate quien los recibe, y esa tirada los consume. `on` es `attacker`, `target`, `attacker-ally` o `target-ally`; un aliado es el siguiente de ese bando en actuar, y un gasto que no tiene a nadie que pueda ser ese aliado no se compra.
- `worth`: opcional, el valor que la IA asigna al gasto en puntos de daño. Sin él, el motor lo calcula a partir de los efectos: el daño vale sus puntos, un estado vale dos, un dado en la siguiente tirada un poco más de medio punto y un paso de un contador medio punto, contra el otro bando, o para el propio bando de quien elige cuando baja un contador o añade impulso a ese bando. Un gasto que no vale nada para quien lo elige nunca se compra.

El motor compra, para cada bando, los gastos de mayor valor que permiten los símbolos que tiene, tanto para jugadores como para oponentes, e indica cada uno en el registro. Un jugador puede elegir los suyos: con "Choose my own symbol spends" (Elegir mis propios gastos de símbolos) marcado en la pantalla de combate, una tirada que deja algo que comprar a un miembro del grupo que controla espera mientras elige los gastos uno a uno, acepta la elección del motor para el resto o deja de gastar. Su elección sigue las mismas reglas que la del motor (coste, `max`, `when` y lo que se aplicaría), y el motor sigue eligiendo por todos los demás. El conjunto no necesita nada para ello. Los símbolos que nadie gasta quedan en la tirada para que los narre el Game Master. La previsión del menú cuenta todos los resultados posibles de la tirada: la probabilidad de acertar y el daño que causa un impacto con sus éxitos y gastos, después de la absorción. La IA valora cada ataque según ello, restando lo que le costarían los gastos del otro bando.

**Lo que sigue en manos del Game Master.** El coste de un gasto pertenece al conjunto, no a cada arma, así que un arma no puede tener su propia puntuación de crítico: escribe el crítico como un gasto que comparten todas las armas. El Game Master tira en cualquier tabla de impactos críticos. La ventaja en una salvación, una prueba o un enfrentamiento no compra nada: solo se gasta la tirada de un ataque. Mejorar los dados de dificultad en un combate no está implementado.

<a id="saves-conditions-and-dying"></a>

## Salvaciones, estados y agonía

Estas secciones explican contra qué protege una salvación, los estados que tienen un número y la agonía.

<a id="saves-against-conditions-damage-or-magic"></a>

### Salvaciones contra estados, daño o magia

Un modificador con `to: "saves"` puede llevar `against`. Necesita al menos uno de `conditions` (IDs de estado de la ficha), `damage` (tipos de daño) o `magic: true`. Basta con una coincidencia cualquiera. Si también configuras `saves`, la salvación debe coincidir con `saves` además. Usa el `mode: "advantage"` del modificador, no `effects`, para restringir la ventaja de esta forma. Estos modificadores funcionan en estados, en niveles de contador o derivados alcanzados y en efectos de objetos. Para los rasgos de raza, deriva un valor de la raza elegida en la ficha y vincula el modificador a un nivel que se alcanza cuando ese valor es 1. Modificadores de ejemplo:

```json
[
  {
    "$comment": "Dwarven Resilience",
    "to": "saves",
    "mode": "advantage",
    "against": { "conditions": ["poisoned"], "damage": ["poison"] }
  },
  { "$comment": "Fey Ancestry", "to": "saves", "mode": "advantage", "against": { "conditions": ["charmed"] } },
  {
    "$comment": "Gnome Cunning",
    "to": "saves",
    "saves": ["int_save", "wis_save", "cha_save"],
    "mode": "advantage",
    "against": { "magic": true }
  }
]
```

Brave usa `conditions: ["frightened"]`. Magic Resistance usa `magic: true` sin `saves`, en un nivel derivado de la ficha o un nivel de contador de una criatura. El `applies` de una acción cuenta aunque la salvación evite el estado; su daño incluye cada cláusula `plus`. Los nombres de daño se comparan sin distinguir mayúsculas de minúsculas. La magia es la cualidad `"magical"` de 1.101: las `mechanics.qualities` de un catálogo (incluso sin daño), el `damage.qualities` de la acción de una criatura o las etiquetas de un objeto arma. Un conjuro debe llevar esa cualidad; su nombre o su catálogo por sí solos no lo hacen mágico. Una salvación para terminar un estado, incluidos `saveWhenDamaged` y `saveEnds.at: "damaged"`, es solo contra ese estado. Las salvaciones de concentración y de muerte no son contra nada. Fuera del combate, las peticiones de salvación del Game Master no llevan un origen ni un estado estructurados; `against` nunca coincide con esas peticiones. La ficha, los detalles del objeto, los detalles de la batalla y el resumen de la ficha del Game Master muestran estas restricciones. Requiere schemaVersion 2 y capabilityApi 1.134 o posterior.

<a id="conditions-with-a-value"></a>

### Estados con un valor

Algunos estados contienen un número: frightened 2 pone un -2 a las tiradas, y slowed 1 quita una acción a un turno. Dale al estado un `value` y el combate guarda el número, lo hace bajar y lo muestra. Las claves siguientes son opcionales. Necesitan Capability API 1.860, y un paquete que incluya cualquiera de ellas la declara.

Este ejemplo es para un sistema inventado. Dread contiene un número de hasta 4 y baja 1 al terminar el turno de su portador. Mire quita una acción por cada punto. Ambos son estados que la ficha lista, y `action` es el primer presupuesto de `combat.economy`.

```json
{
  "conditions": [
    {
      "condition": "dread",
      "value": { "max": 4, "decreases": { "at": "turn-end", "by": 1 } },
      "modifiers": [
        { "to": "attacks", "perValue": -1, "kind": "status" },
        { "to": "saves", "perValue": -1, "kind": "status" },
        { "to": "checks", "perValue": -1, "kind": "status" },
        { "to": "defense", "perValue": -1, "kind": "status" }
      ]
    },
    {
      "condition": "mire",
      "value": { "max": 3 },
      "budgets": [{ "budget": "action", "perValue": -1 }]
    }
  ]
}
```

#### El número

- **`value`** contiene un número entero de 1 a `max`, y `max` va de 1 a 100. `decreases` lo baja en `by` (de 1 a `max`) cuando empieza o termina el turno de su portador, y al llegar a 0 el estado termina. Cualquier `rounds` o salvación con que se aplicó el estado corren como siempre. Un estado con `value` no admite `stacks` ni `oneAtATime`, porque ya es un solo número.
- **`perValue`** es un cambio fijo multiplicado por el número, así que `-1` con dread 2 es -2. Va en un modificador en lugar de `flat`, de -100 a 100, y en una entrada de `budgets` en lugar de `flat`, de -10 a 10. Se rechaza en un modificador que también tenga `flat`, `dice`, `times`, `mode` o `atLeast`, y en un estado sin `value`. Un nivel o un objeto no tiene un número propio, así que escriben `flat`.
- **Un presupuesto se reduce al empezar un turno.** Mire 1 quita su acción cuando empieza el siguiente turno de su portador, nunca a mitad de un turno, de modo que no elimina una acción que un estado o un aliado haya dado a mitad de turno.
- **Aplicarlo.** `applies` admite `"value": 2`, un número entero simple de 1 a 100 y no superior al `max` del estado. La misma clave ya admitía un número leído de la ficha de quien lanza, y ambas formas funcionan. Sin número, el estado se aplica con 1.
- **Aplicarlo de nuevo.** Cuenta el número mayor, y los números nunca se suman. Dread 1 sobre dread 3 deja dread 3. Con el mismo número, se queda el que dura más. Dos números iguales que terminan de formas distintas, como uno por una salvación y otro por sus rondas, se quedan ambos hasta que terminan los dos.
- **Dos duraciones.** Un número menor que dura más espera debajo. Mire 2 durante 1 ronda sobre mire 1 durante 6 rondas es mire 2, y cuando pasa la 1 ronda es mire 1 durante las otras 5. Un número en espera cumple sus rondas y baja igual que el de encima, y toma el relevo en cuanto ese termina.
- **Qué termina.** El final propio de un efecto, como sus rondas, su salvación, la caída de su origen o la concentración que lo mantiene, quita solo su propio número, y lo que espera debajo toma el relevo. Una cura del estado quita todo, espere lo que espere debajo.

<a id="numbers-of-one-kind"></a>

#### Números de una misma clase

En una misma tirada, dos penalizaciones de una misma clase no se suman. Dale a cada modificador un `kind`, un nombre que elige tu conjunto de reglas, y cada clase cuenta su mejor bonus y su peor penalización. Un bonus y una penalización de la misma clase cuentan ambos. Las clases se distinguen solo por el nombre, así que `"status"` e `"item"` se suman, y también un modificador sin `kind`.

```json
{
  "conditions": [
    { "condition": "cowed", "modifiers": [{ "to": "attacks", "flat": -2, "kind": "status" }] },
    { "condition": "bolstered", "modifiers": [{ "to": "attacks", "flat": 1, "kind": "status" }] },
    { "condition": "cursed", "modifiers": [{ "to": "attacks", "flat": -1 }] }
  ]
}
```

Un luchador que está cowed, bolstered y cursed recibe -2 y +1 por status, que es -1, y el -1 de la maldición, que no tiene clase: -2 en total. Cowed y dread juntos toman el peor de los dos.

- Las restricciones se aplican primero. Una penalización que se aplica solo a ataques a distancia se compara con otras penalizaciones solo en un ataque a distancia.
- En el daño, los modificadores de una misma clase se comparan dentro de un mismo tipo de daño. Un modificador que no nombra `damageType` se suma al tipo propio del golpe, así que en un golpe de fuego se compara con uno que nombra fuego.
- `kind` va en un modificador `flat` o `perValue` de un estado, un nivel o un objeto, y en los modificadores del `contextual` propio de una entrada. Se rechaza junto a `dice`, `times`, `diceTimes`, `criticalDice`, `mode`, `add`, `atLeast` y `rescue`, y necesita un `flat` o un `perValue`.
- La penalización de `multipleAttack` no tiene clase, así que siempre se suma.
- Una tirada nombra solo la penalización que contó: "14 + 9 - 2 (Dread 2) = 21".

#### Resultados que aplican un estado

Una entrada de `applies` puede llevar `on`, los ids de las franjas de resultado (`resolution.outcomes.tiers`) de la salvación de la acción en las que se aplica, incluida una salvación superada. Sin `on`, una entrada se aplica cuando la salvación falla. Necesita `attackRoll.outcomes` en `"resolution"` (consulta [Cuatro grados de éxito](#four-degrees-of-success)), y solo se aplica en una acción que tira una salvación.

Una acción de criatura inventada, Wail, que aplica un número distinto de dread en cada resultado. Un fallo crítico también hace que el objetivo eche a correr durante una ronda:

```json
{
  "id": "wail",
  "name": "Wail",
  "budget": "action",
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "none" },
  "applies": [
    { "condition": "dread", "value": 1, "on": ["success"], "duration": "instant" },
    { "condition": "dread", "value": 2, "on": ["failure"], "duration": "instant" },
    { "condition": "dread", "value": 3, "on": ["critical_failure"], "duration": "instant" },
    { "condition": "fleeing", "on": ["critical_failure"], "duration": { "rounds": 1 } }
  ]
}
```

Un éxito crítico no aplica nada. El mismo estado puede aparecer más de una vez cuando cada entrada indica su `on`, y ninguna franja puede nombrarse dos veces para un mismo estado.

#### Fuera de un combate

- **En la ficha.** El número se guarda con el estado, y un combate empieza con el número que tiene la ficha. Un estado que baja cada turno, como dread, termina con el combate, igual que cualquiera con reloj de rondas. Uno sin `decreases` ni reloj de rondas conserva su número después.
- **El Game Master** fija el número con `[sheet: who="Name" op="condition" condition="Dread" state="on" value="2"]`. A diferencia de un conjuro, eso fija el número exactamente, así que también puede bajarlo. En un estado sin `value`, el `value` del comando se ignora y funciona como antes.
- **La pantalla de la ficha** da a un estado con valor un número que subir o bajar.
- **Las pruebas fuera de un combate** leen las mismas penalizaciones y la misma regla de las clases.

#### Límites

- `kind` solo ve modificadores. Un bonus ya contado dentro del propio número de una ficha, como la armadura dentro de la defensa, no tiene clase.
- Mientras corre el combate, un número menor en espera no hace salvaciones hasta que toma el relevo. Cuando el combate termina, las salvaciones que cuentan éxitos o fallos también se tiran para los números en espera.
- Un dispel quita todos los números que pusieron sus conjuros, incluido uno en espera, y deja los números que puso cualquier otra cosa.
- Fuera de un combate la ficha guarda un número y un reloj por estado. Un número mayor aplicado durante unos días sustituye a uno menor, y el estado termina cuando pasan esos días, incluso donde el menor no tenía reloj. De dos relojes con un mismo número, la ficha guarda el que dura más días enteros cuando todos los días se pasan descansando, y en caso de empate el que dura más cuando ningún día se pasa así.
- Dos conjuros de un mismo lanzador al mismo nivel no se distinguen con un dispel de uno de ellos, así que pueden irse ambos números.
- `raisesMax` se rechaza en un estado con valor. Sube el máximo de salud con un estado propio.
- Con `appliesOneOf`, un estado se lista una vez, con todos los resultados en su `on`. El mismo estado no puede nombrar un resultado dos veces, sean cuales sean sus `paidSteps`. Con `sustains`, un estado no puede durar de forma distinta en resultados distintos.
- Un comando del Game Master durante un combate lo sustituye la propia ficha del combate en su siguiente paso, como con cualquier valor de la ficha.

<a id="dying-as-one-counter"></a>

### La agonía como un solo contador

Algunos sistemas llevan la agonía como un solo número que sube y baja, no como dos cuentas de tiradas. `combat.dying` con `kind: "value"` (Capability API 1.875) aplica esa regla en un combate, y la ficha conserva lo que deja. El bloque nombra tres contadores vivos de tu ficha y los números que usa la regla:

```json
"dying": {
  "kind": "value",
  "track": "dying",
  "wounded": "wounded",
  "doomed": "doomed",
  "diesAt": { "derived": "dies_at" },
  "down": { "normal": 1, "critical": 2 },
  "recovery": { "dice": { "count": 1, "sides": 20 }, "dc": 10 },
  "damageWhileDown": { "normal": 1, "critical": 2 },
  "condition": "unconscious",
  "movesInitiative": true,
  "rescue": { "pool": "hero_points" }
}
```

| Clave | Qué hace |
| --- | --- |
| `track` | El contador que lleva un personaje caído. Obligatorio. |
| `wounded` | Opcional. Un segundo contador: cada vez que termina la agonía sube 1, salvo si termina por un `rescue` o por una curación que diga `sparesWounded`. Un personaje que vuelve a caer empieza a morir con ese valor más alto. |
| `doomed` | Opcional. Un tercer contador que baja el número que mata. Se borra cuando el personaje muere. |
| `diesAt` | Dónde mata el contador: un número entero de 1 a 20, o un valor que calcula tu ficha, de modo que una dote pueda subirlo. |
| `down` | Hasta dónde lleva el contador un golpe que derriba al personaje, y hasta dónde lo lleva un golpe crítico. De 1 a 10 cada uno. |
| `recovery` | La prueba simple que se hace al empezar cada turno del personaje: un dado (`count` es siempre 1) con `sides` de 2 a 1000, contra `dc` más el contador actual. `dc` es un número entero de 1 a 100 o, desde Capability API 1.876, un valor que calcula tu ficha, de modo que una dote pueda bajarlo. |
| `damageWhileDown` | Cuánto sube el contador un golpe mientras el personaje está caído, y cuánto lo sube un golpe crítico. |
| `condition` | Opcional. El estado en el que está el personaje caído. |
| `movesInitiative` | Opcional, solo `true`. Un personaje que cae juega su turno justo antes del turno en el que cayó. |
| `rescue` | Opcional (Capability API 1.876). `pool` nombra una reserva viva, como los puntos de héroe, que se gasta entera para mantener vivo al personaje cuando el contador lo mataría. No puede ser la reserva en la que se guarda la salud. |

`track`, `wounded` y `doomed` deben ser tres contadores vivos sencillos distintos. Se rechaza un contador de heridas, y también un contador que pueda ocultarse o aquel en el que se guarda la salud. Cada uno cuenta desde 0, así que se rechaza un `min` o un `default` distinto de 0, y también un `startFrom`. Un `diesAt` fijo, escrito como número o como `const`, debe ser un número entero de 1 a 20 y no debe pasar del máximo de `track`. Un `diesAt` que calcula tu ficha se recorta a ese máximo, así que da al contador de agonía un máximo al menos tan alto como el límite más alto que pueda dar `diesAt`. De lo contrario el contador no puede leer el límite, y un personaje en el límite se vería igual que uno que se queda justo antes.

Un `recovery.dc` que calcula tu ficha se lee de la propia ficha del personaje en agonía en cada prueba. Una fracción se redondea hacia abajo a un número entero, y el resultado se mantiene entre 1 y 100. Si la ficha no da ningún número, `dc` es 1.

#### Qué le ocurre a quien agoniza

Lo que hace un combate con ella, para un miembro del grupo con ficha:

| Momento | Resultado |
| --- | --- |
| Cae a 0 | El contador pasa a `down.normal`, o a `down.critical` tras un golpe crítico o un fallo crítico del propio personaje en una salvación contra el daño que pasó, más herido. Se le pone el `condition`, salvo que la caída lo mate. |
| Cae, con `movesInitiative` | Su turno pasa a justo antes del turno en el que cayó, así que la primera prueba queda a una ronda de distancia. Nadie pierde ni repite un turno. Cuando la iniciativa es un `resource` o se tira en cada ronda (`each`), la ronda siguiente sigue esos números, así que la prueba puede llegar antes. |
| Al empezar su turno | La prueba de recuperación. Alcanzar la dificultad es un éxito y quedarse corto es un fallo. Diez o más por encima o por debajo es un resultado crítico. La cara más alta del dado sube el resultado un escalón y la más baja lo baja un escalón. El contador cambia en -2, -1, +1 o +2. |
| Recibe daño estando caído | El contador sube `damageWhileDown.normal`, o `.critical` tras un golpe crítico o un fallo crítico así. Herido no se suma otra vez. |
| El contador llega a 0 por una prueba, o alguien lo estabiliza | Herido sube 1. Sigue con 0 de salud y conserva el `condition`, y ya no hace más pruebas. |
| Recibe daño estando estable a 0 | La agonía empieza de nuevo como si acabara de caer, con herido incluido. |
| Curado por encima de 0 | El `condition` se le quita y actúa en su siguiente turno. A quien aún estaba en agonía el contador le pasa a 0 y herido sube 1, salvo que la curación diga `sparesWounded`. Quien ya estaba estable recibió su herido cuando el contador llegó a 0, y la curación lo deja como está. |
| El contador llega a `diesAt` menos condenado | El personaje muere. Condenado se borra primero y después la agonía se escribe como `diesAt`, de modo que la ficha siga indicando que está muerto. |
| El contador llegaría a ese límite, con `rescue` | Si la reserva tiene al menos 1, se gasta entera y el personaje vive: el contador pasa a 0, herido se queda como está y el personaje queda estable a 0 de salud, con el `condition` puesto. Con la reserva vacía, muere. |
| Condenado lleva el límite a 0 | Muerte inmediata. |

Algunos detalles:

- **El estado se queda.** Mientras alguien está a 0 con esta regla, nada le quita el `condition`: ni el daño, ni un reloj que se agota, ni el final del combate. Se quita cuando lo curan por encima de 0. Otro estado que termina con el daño sí termina.
- **La agonía empieza primero.** Lo que la caída desencadena después cuenta como daño estando caído: la caída de un volador o el daño de un efecto que su concentración mantenía a raya.
- **Qué cubre un rescate.** Responde a cualquier subida del contador hasta el límite: una caída, un golpe estando caído, una prueba de recuperación fallida o un fallo crítico en los primeros auxilios. Ocurre por sí solo, y el registro dice qué se gastó. Cuando condenado baja el límite hasta donde está el personaje, no se gasta nada y el personaje muere. Lo mismo ocurre con un efecto que mata en el acto, y no se gasta nada ante un golpe que con seguridad mataría de todos modos. Tras un rescate, otro golpe vuelve a iniciar la agonía como en cualquiera que esté estable.
- **La prueba es simple.** Los efectos que cambian las salvaciones no la afectan.
- **Entrar a 0.** A un personaje que empieza el combate con 0 de salud se le lee la ficha: un contador de agonía por encima de 0 se conserva, y un contador de 0 solo está estable si la ficha lleva la marca de estable. Si no, empieza a morir en `down.normal` más herido, como si acabara de caer. Un contador de agonía que quede en un personaje con salud por encima de 0 se borra al empezar el combate, sin sumar herido. Un miembro del grupo que sea una criatura del bestiario con ficha sigue la misma regla.
- **Oponentes y aliados sin ficha.** Un oponente a 0 queda fuera, como en cualquier combate, y lo mismo un aliado que lucha con un bloque de estadísticas sin ficha.
- **Nadie en pie.** El combate se pierde en cuanto nadie del grupo queda en pie, aunque un miembro siga en agonía. Continúa solo mientras un miembro en agonía tenga un `regenerates` que funcione a 0, que puede devolverlo a la vida al empezar su turno.
- **Muerte instantánea.** Con esta regla, la fuerza de un golpe nunca mata por sí sola. Un golpe solo mata si lleva el contador a su límite. `instantDeath` pertenece a `kind: "saves"` y aquí no se lee.
- **Held Ground.** Mientras se mantiene, quienes derriba quedan estables. Cuando se suelta en un combate y la liberación los deja a 0, empiezan a morir de inmediato y no se tira nada por lo que deben (una liberación que no los deja a 0 los mata). Fuera de un combate, una deuda de Held Ground se paga con salvaciones contra la muerte, que esta regla no tira, así que se avisa al Game Master y lo resuelve él, como en un conjunto de reglas sin regla de agonía.

Fuera de un combate la misma regla funciona para los comandos de ficha del Game Master, el botón **Rest** (Descanso), los objetos usados y los objetos que hieren al tocarlos. Herir a alguien a 0 sube la agonía, y también cada daño que un estado inflige al pasar los días: tres días que lo hieren cada uno la suben tres veces, pasen juntos o de uno en uno, y el daño que lo lleva a 0 inicia la agonía. Curarlo la termina y sube herido si aún estaba en agonía, y un personaje muerto no se cura ni se devuelve con un descanso mediante un comando simple. Dentro de una respuesta del Game Master una caída cuenta una vez, se escriba como se escriba: la agonía sube lo que sea mayor entre el número que escribió el Game Master a mano y el de la propia regla, nunca la suma. Las ediciones propias de un jugador en la ficha no activan la regla, aunque una ficha en su límite sigue indicando que está muerta. La salud guardada en un contador y no en una reserva no se resuelve fuera de un combate, como con el tipo saves.

`rescue` y `sparesWounded` también funcionan ahí. El daño se aplica en el orden en que está escrito, así que después de que un rescate gaste la reserva, el daño posterior la encuentra vacía. Mientras un personaje está en agonía, el resumen de ficha del Game Master da el contador con su límite y el número que debe alcanzar su próxima prueba de recuperación: "Dying 2 of 4 (recovery DC 12)". Un personaje que ya no tiene salvación por otro motivo, como un nivel con `defeats`, no recibe ese número.

Lo que queda en manos del Game Master:

- Gastar una reserva para salir de la agonía antes de que mate. `rescue` actúa solo en el límite.
- La muerte instantánea por un solo golpe enorme. La regla no lee `instantDeath`.
- Herido terminando tras un tratamiento o un descanso. Eso ocurre fuera de un combate.
- Los ataques no letales y la regeneración que mantiene la agonía por debajo de la muerte.
- Las pruebas de recuperación de los oponentes.
- Las pruebas de recuperación en la historia, que el Game Master puede hacer subiendo o bajando la agonía a mano.

Un conjunto de reglas que usa la clave declara Capability API 1.875, y una versión anterior de Engine lo rechaza. Un `recovery.dc` leído de la ficha, `rescue`, `sparesWounded`, y el `recoveryDc` y el `raisesDying` de un enfrentamiento necesitan 1.876.

<a id="first-aid-and-healing-that-spares-wounded"></a>

#### Primeros auxilios y curación que no sube herido

Los primeros auxilios son un enfrentamiento contra el propio número de recuperación del personaje en agonía (Capability API 1.876). `recoveryDc` se suma a lo que tendría que alcanzar en una prueba de recuperación ahora mismo:

```json
{
  "id": "first_aid",
  "label": "Administer First Aid",
  "budget": "actions",
  "actions": 2,
  "attacker": { "checks": ["medicine"] },
  "targets": "ally",
  "targetDying": true,
  "recoveryDc": 5,
  "onWin": { "stabilizes": true },
  "onCriticalLoss": { "raisesDying": 1 }
}
```

Para alguien en agonía 2 con un `dc` de 10, es una prueba contra 17. Un éxito lo deja estable, y herido sube 1 como de costumbre. Un fallo crítico sube su agonía 1, lo que puede matarlo o activar un `rescue`.

- **`recoveryDc`** es un número de 0 a 100. Necesita `"targetDying": true` y una regla de agonía con `kind: "value"`, y ocupa el lugar de `defender`, `difficulty` y `defenderDc`. El combate ofrece el enfrentamiento solo contra alguien en agonía que aún no esté estable.
- **`onCriticalLoss.raisesDying`** es un número entero de 1 a 10. Necesita las mismas dos cosas, y un combate con cuatro resultados (`attackRoll.outcomes` en `"resolution"`), como todo lo que va en `onCriticalLoss`. Puede ir solo o junto a `appliesToActor`.
- **Herramientas necesarias.** Un objeto llevado puesto puede mantener un estado en quien lo lleva (`worn.keepsOn`), y el `actorHolds` del enfrentamiento puede pedir ese estado, de modo que los primeros auxilios solo se ofrecen a alguien que tenga las herramientas a mano.

Una curación que termina la agonía sin subir herido dice `"sparesWounded": true`, en una entrada de catálogo o en el uso de un objeto. Esa clave se rechaza en cualquier cosa que no sea un `heal`, y en un conjunto de reglas cuya regla de agonía no tenga `wounded`.

<a id="turns-actions-and-contests"></a>

## Turnos, acciones y enfrentamientos

Estas secciones explican lo que puede gastar un turno y los movimientos que son enfrentamientos en lugar de ataques.

<a id="later-attacks-and-actions-that-cost-more"></a>

### Ataques posteriores y acciones que cuestan más

Algunos sistemas dan a un turno tres acciones, hacen que algunas cosas cuesten dos de ellas y aplican una penalización a cada ataque después del primero. Dos grupos de claves establecen esas reglas, y ambos necesitan Capability API 1.856. Estas reglas sobre costes se aplican a todos los conjuntos de reglas, escriban o no alguna de estas claves:

- Un teletransporte acompañado de un golpe gratuito cuesta lo que cuesta el teletransporte cuando el golpe va primero.
- Un conjuro gratuito lanzado mediante uno que duplica a otros cuesta lo que cuesta el que duplica.
- Una variante de un conjuro sin fila propia en una lista, lanzada por una criatura, permitida por un estado o almacenada en un objeto o en una criatura, gasta el presupuesto de la lista de su conjuro.
- El daño esperado de una `sequence` deja fuera una acción siguiente cuyo primer ataque no puede alcanzar a ese objetivo y, para una criatura en el suelo, un ataque que solo se hace en el aire (`whileFlying`). Un oponente que elige una acción lee este número.
- Una `sequence` formada solo por ataques `whileFlying` no se ofrece a una criatura en el suelo.

#### Una penalización en los ataques posteriores

Escribe `multipleAttack` dentro de `attackRoll`. El primer ataque de un turno no lleva penalización, el segundo lleva el primer paso, el tercero el segundo paso, y el último paso se repite en todos los ataques siguientes.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  }
}
```

- **Qué cuenta como ataque.** Todo lo que tira para acertar: un arma, un ataque de conjuro, la acción de una criatura, cada ataque dentro de una `sequence` y un enfrentamiento marcado como `strike`. La penalización de un enfrentamiento recae solo en la tirada de quien ataca, nunca en la de quien se defiende.
- **Un ataque, sin importar cuántos objetivos.** Un solo uso dirigido a varios objetivos, o sobre un área, es un ataque. Cada tirada dentro de él lleva la misma penalización.
- **Solo en el turno de quien ataca.** Un ataque hecho como reacción durante su propio turno cuenta como cualquier otro. Un ataque hecho fuera de su turno no lleva penalización y no se cuenta, salvo que estuviera preparado (consulta el punto siguiente). Las acciones de guarida y las acciones legendarias tampoco llevan penalización ni se cuentan.
- **Un ataque preparado** toma el lugar que tenía cuando su usuario lo preparó, y la penalización de ese lugar, aunque se active en el turno de otra persona. Preparado después de un ataque, es el segundo ataque. Un ataque hecho después de prepararlo no cambia eso.
- **Un ataque reservado para un turno posterior** cuenta una vez, cuando llega, y no en el turno en que se comenzó.
- **Ataques ligeros.** El ataque que se está haciendo decide qué pasos lleva. Marca un arma con una columna de sí o no y nombra esa columna en `lighter.column`, o escribe `lighter: true` en el `mechanics` de una entrada de catálogo, en la acción de una criatura o en el `attack` de un objeto. Escribir `lighter` en cualquier parte sin `lighter.steps` se rechaza.
- **Solo dados sumados.** Un combate `dice-pool` o `symbol-pool` rechaza `multipleAttack`.
- **Qué ve quien juega.** Las probabilidades del menú, las de una ventana y las que sopesa un oponente incluyen todas la penalización. El registro la nombra por su lugar en el turno: "12 + 9 - 5 (second attack) = 16", luego "third attack", luego "attack 4" y así sucesivamente.

#### Una acción que cuesta más de una

Dale un precio a una acción con `actions`, un número entero de 1 a 10. De dónde sale un precio, gana la primera coincidencia:

1. Las `actions` propias de la entrada: el `mechanics` de una entrada de catálogo, el `use` de un objeto, la acción de una criatura o un enfrentamiento.
2. La columna `actions` de la lista de capacidades: `{ "list": "knacks", "budget": "beats", "actions": { "column": "beats" } }` en `combat.abilities` lee el precio de cada fila en su columna `beats`. Una columna solo cuenta como un número entero de 1 a 10. Un valor en blanco, un 0 o cualquier otra cosa se lee como 1.
3. Uno.

Cómo se paga un precio:

- **Todo de un presupuesto.** Una acción solo se ofrece mientras un presupuesto contenga el precio entero. Las acciones extra que un estado añade al presupuesto propio de la acción cuentan, porque están en ese presupuesto. Un presupuesto que concede un estado es aparte: nunca se suma al del actor, así que paga la acción solo cuando contiene el precio entero por sí solo.
- **Varios golpes con un solo gasto.** Cuando una lista de ataques compra varios golpes con un solo gasto (`strikes`), el precio es por el gasto, y los golpes que quedan disponibles siguen siendo gratuitos.
- **Acciones estándar.** `standardCosts` les pone precio por su nombre: `"standardCosts": { "ready": 2 }`. Una que una entrada concede en otro presupuesto sigue costando uno de ese presupuesto, diga lo que diga la columna `actions` de la fila de esa entrada.
- **Ready.** Solo se puede preparar una acción que cuesta uno, y prepararla cuesta `standardCosts.ready`. La reacción que activa la acción preparada cuesta uno.
- **Lanzamientos retenidos y prolongados.** Un lanzamiento reservado para el turno siguiente, o uno que ocupa varios turnos, paga su propio precio cada vez que paga.
- **Acciones que siempre cuestan uno.** El mantenimiento (`sustains`), mover una zona, quitarse algo de encima y recoger algo cuestan uno.
- **Qué ve quien juega.** Una opción que cuesta más de uno lo dice, "Spends 2 × Beat", y su marca de presupuesto muestra el número. El menú del Game Master dice lo mismo. Un oponente compara el valor de una opción de dos acciones por acción, así que no renuncia a dos buenos ataques por un conjuro que vale un poco más que uno. Un rechazo indica que el presupuesto no alcanzaba para pagar el precio, no solo que estaba vacío.

#### Un turno de tres acciones

Este ejemplo convierte el presupuesto `act` de Ember Roads en tres beats por turno (su ID sigue siendo `act`, porque los enfrentamientos y Second Breath lo gastan y lo conceden por ese ID). Tiene un conjuro que cuesta dos de ellos, un cuchillo ligero y un Ready que cuesta dos. Solo muestra las claves que tocan estas dos reglas; el resto del bloque es como en el de Ember Roads de más arriba. Está escrito para una ficha cuya lista `gear` tiene las columnas nombradas en `attacks` y una columna `nimble` de sí o no, y cuya lista `knacks` tiene una columna numérica `beats`.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  },
  "economy": {
    "budgets": [
      { "id": "act", "label": "Beat", "per": "turn", "count": 3 },
      { "id": "answer", "label": "Answer", "per": "round", "count": 1 }
    ]
  },
  "standard": ["dodge", "ready"],
  "standardCosts": { "ready": 2 },
  "readying": { "budget": "answer" },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act", "actions": { "column": "beats" } }]
}
```

Una entrada de la lista `knacks` que tira para acertar y escribe su propio precio, que va antes que la columna `beats`:

```json
{
  "id": "ember-lance",
  "label": "Ember Lance",
  "rows": [{ "list": "knacks", "values": { "name": "Ember Lance" } }],
  "mechanics": {
    "kind": "attack",
    "attackRoll": true,
    "amount": { "dice": "3d6" },
    "damageType": "fire",
    "actions": 2
  }
}
```

Dos turnos con estas reglas:

| Beats restantes | Ataque                                 | Penalización en la tirada |
| --------------- | -------------------------------------- | ------------------------- |
| 3               | Ember Lance, 2 beats, el primer ataque | ninguna                   |
| 1               | Un golpe de espada, el segundo ataque  | -5                        |

| Beats restantes | Ataque                                  | Penalización en la tirada |
| --------------- | --------------------------------------- | ------------------------- |
| 3               | Un golpe de cuchillo, el primer ataque  | ninguna                   |
| 2               | Un golpe de cuchillo, el segundo ataque | -4                        |
| 1               | Un golpe de espada, el tercer ataque    | -10                       |

La espada no está marcada como `nimble`, así que toma el paso ordinario en el tercer ataque, sea cual sea el que tomó el cuchillo antes. Con un beat quitado por un estado, el turno tiene dos: Ember Lance se sigue ofreciendo, y nada después de ella. Ready cuesta dos beats, así que se ofrece con dos o tres restantes, y puede retener un ataque de un beat pero no Ember Lance. Un golpe de espada preparado después de un ataque en el turno del personaje se activa con -5, en el turno de otra persona. Preparado primero, con el golpe hecho después, se activa sin penalización. Una acción de guarida, o un lanzamiento legendario, se hace en un turno prestado: se le prestan los beats suficientes para pagar su precio, sin importar lo que haya dejado el turno propio de la criatura, y no lleva penalización, ni siquiera después de tres ataques propios.

<a id="contests-grabbing-shoving-breaking-free"></a>

### Enfrentamientos: agarrar, empujar, liberarse

Algunos movimientos no son un ataque contra una defensa, sino un enfrentamiento: ambos bandos tiran y gana el resultado más alto. Agarrar a alguien, derribarlo o apartarlo de un empujón y liberarse tienen la misma forma, así que un conjunto expresa cada uno como datos:

```json
"checks": [
  { "id": "brawn", "label": "Brawn", "value": { "abilityMod": "brawn" } },
  { "id": "wits", "label": "Wits", "value": { "abilityMod": "wits" } }
],
"contests": [
  {
    "id": "grab",
    "label": "Grab",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn", "wits"] },
    "onWin": { "applies": [{ "condition": "held" }] }
  },
  {
    "id": "break_free",
    "label": "Break free",
    "budget": "act",
    "attacker": { "checks": ["brawn", "wits"] },
    "defender": { "checks": ["brawn"] },
    "from": { "holding": "held" },
    "onWin": { "ends": [{ "condition": "held", "on": "actor" }] }
  },
  {
    "id": "shove",
    "label": "Shove back",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn"] },
    "ties": "attacker",
    "onWin": { "push": 4 }
  }
]
```

- **`checks`** son los números que lee un enfrentamiento, cada uno un valor de la ficha, leído una vez al empezar el combate igual que una defensa o una salvación. Una criatura escrita con números simples da los suyos (`"checks": { "brawn": 2 }`); una con ficha los lee de ella. Hasta 16 (más de doce necesita Capability API 1.686).
- **La tirada.** Ambos bandos tiran tus `attackRoll.dice` y suman la mejor de las pruebas que pueden usar aquí (`attacker.checks`, `defender.checks`). Gana el total más alto; un empate favorece al defensor salvo que `ties` diga `"attacker"`. El registro indica ambos bandos: "Juno tries Grab on Ash-hound: 12 (6 + 6) + 3 = 15 with Brawn against 2 (1 + 1) + 2 = 4 with Brawn, and wins."
- **Ganar** hace lo que indica `onWin`, al menos una cosa:
  - `applies` aplica estados al perdedor con el ganador como origen, así que un estado que marques con `endsWhenSourceDown` termina cuando cae quien sujeta. `rounds` establece cuántas rondas dura el estado. Sin él, dura hasta que algo lo termine. `endsAway: { "beyond": 5 }` (Capability API 1.879) lo termina cuando el perdedor queda más lejos del ganador que esa distancia, en tu unidad de distancia, como cuando un empujón deja fuera de alcance a una criatura agarrada.
  - `ends` quita estados al actor o al objetivo.
  - `stabilizes`, `both` y `damage`: consulta [Enfrentamientos](ruleset-mechanics.md#contests) y `damage` más abajo.
  - `push` aleja al perdedor del ganador en línea recta, esa distancia en tu unidad, deteniéndose antes de cualquier cosa sólida, de cualquiera que esté en pie, del borde del tablero y de una esquina demasiado estrecha para pasar. Es un movimiento forzado: no gasta nada de su movimiento ni provoca ataques. Un combate sin tablero no mueve a nadie.
    Perder un enfrentamiento, como fallar un agarre, no tiene ningún efecto. Un fallo crítico puede tener un efecto en un combate con cuatro resultados: consulta Tirada contra la DC propia del objetivo, más abajo.
- **`from: { "holding": "held" }`** hace que un enfrentamiento solo apunte a quien aplicó ese estado al actor, y solo lo pone en el menú mientras dura: así se expresa liberarse.
- **`freeSlot: { "slot": "hands" }`** (Capability API 1.879) ofrece el enfrentamiento solo mientras el actor tiene libre uno de esos espacios de objeto, como el agarre de 5e, que necesita una mano libre. El espacio es uno de tus `items.slots`. Una criatura sin ficha siempre cuenta como si tuviera uno libre.
- **`reach`**, en tu unidad de distancia, es hasta dónde llega; la casilla siguiente si lo omites. `reach` y `push` necesitan `combat.distance`.
- **`strike: true`** le permite ocupar el lugar de un ataque cuando una acción compra varios, igual que un ataque: si se elige primero, gasta el presupuesto y deja disponibles el resto de los ataques; si se elige con ataques disponibles, cuesta uno de ellos. La referencia de 5e hace así los agarres y los empujones. Un enfrentamiento `strike` también cuenta como ataque para `combat.attackRoll.multipleAttack`, y la tirada de quien ataca lleva la penalización. La de quien se defiende nunca la lleva.
- **`actions`** (Capability API 1.856) es cuánto de su presupuesto gasta un uso del enfrentamiento: un número entero de 1 a 10, uno si se omite.
- **En el menú**, un enfrentamiento tiene su propio grupo e indica su probabilidad de ganar. Un oponente controlado por Engine evalúa los enfrentamientos como las demás opciones, pero les asigna un valor bajo: un agarre o un empujón prepara acciones posteriores, y liberarse es lo que más vale, pero solo mientras el oponente está sujeto. Un Game Master que interpreta a un oponente elige uno del mismo menú.
- Las pruebas de un oponente que inventa un Game Master se limitan a su nivel, igual que su probabilidad de acertar.

Los enfrentamientos requieren Capability API 1.43 en un conjunto empaquetado.

<a id="rolled-against-the-targets-own-dc"></a>

#### Tirada contra la DC propia del objetivo

En algunos sistemas el objetivo de una zancadilla o de una amenaza no tira nada. Quien actúa hace una prueba contra un número construido a partir de la propia salvación o prueba del objetivo, y la prueba tiene cuatro resultados posibles. Escribe `defenderDc` en lugar de `defender` o `difficulty`. En un combate que lee cuatro resultados, indica con `onCriticalWin` lo que hace un éxito crítico y con `onCriticalLoss` lo que hace un fallo crítico. Todas las claves de este apartado necesitan Capability API 1.862, incluidas `value` y `damage`.

Este ejemplo es una zancadilla y una amenaza al estilo de 2e. La ficha tiene las salvaciones `reflex` y `will`, `combat.checks` tiene `athletics` e `intimidation`, `frightened` es un estado con un `value`, el combate lee cuatro resultados como en [Cuatro grados de éxito](#four-degrees-of-success), y `combat.distance` está definido, porque el `reach` de Demoralize lo necesita:

```json
"contests": [
  {
    "id": "trip",
    "label": "Trip",
    "budget": "action",
    "strike": true,
    "attacker": { "checks": ["athletics"] },
    "defenderDc": { "save": "reflex" },
    "onWin": { "applies": [{ "condition": "prone" }] },
    "onCriticalWin": {
      "applies": [{ "condition": "prone" }],
      "damage": { "dice": "1d6", "type": "bludgeoning" }
    },
    "onCriticalLoss": { "appliesToActor": [{ "condition": "prone" }] }
  },
  {
    "id": "demoralize",
    "label": "Demoralize",
    "budget": "action",
    "reach": 30,
    "attacker": { "checks": ["intimidation"] },
    "defenderDc": { "save": "will" },
    "onWin": { "applies": [{ "condition": "frightened", "value": 1 }] },
    "onCriticalWin": { "applies": [{ "condition": "frightened", "value": 2 }] }
  }
]
```

La DC es 10 más el bonus del objetivo en esa salvación. Un luchador con Athletics +7 hace una zancadilla a un objetivo con Reflex +5, así que la DC es 15:

| Dado | Total | Resultado | Qué ocurre |
| --- | --- | --- | --- |
| 18 | 25 | Éxito crítico | El objetivo queda tumbado y recibe 1d6 de daño contundente |
| 8 | 15 | Éxito | El objetivo queda tumbado |
| 7 | 14 | Fallo | Nada |
| 1 | 8 | Fallo crítico | El luchador queda tumbado |

El total de 8 se queda corto por 7, lo que es un fallo, y el 1 natural lo baja una franja. Trip es un enfrentamiento con `strike`, así que un segundo ataque en el mismo turno recibe los -5 de `multipleAttack`: un dado de 8 en el segundo ataque suma 10, un fallo. El registro imprime la tirada y la franja: "Juno tries Trip on Ash-hound: 18 + 7 = 25 with Athletics against Reflex DC 15, Critical success: succeeds."

- **`defenderDc`** es `{ "save": <save id> }` o `{ "check": <id in combat.checks> }`, con una `base` opcional de 0 a 100 (10 si se omite). La DC es `base` más el número del objetivo para esa salvación o prueba en el momento del enfrentamiento. Un objetivo sin número para ella cuenta 0.
- **Qué cuenta la DC.** Cuentan los modificadores de estado del objetivo a esa salvación o prueba, tanto los números fijos como los valores leídos de su ficha con `add`, y los modificadores de una misma clase cuentan como en [Números de una misma clase](#numbers-of-one-kind). No cuenta nada que pertenezca a una tirada, porque el objetivo no tira: dados añadidos a una tirada, ventaja o desventaja, un bonus reservado para después de una tirada, la cobertura y fallar una salvación sin tirar.
- **Una de cuatro.** Un enfrentamiento nombra una de `defender`, `difficulty`, `defenderDc` y `recoveryDc` (consulta [Primeros auxilios y curación que no sube herido](#first-aid-and-healing-that-spares-wounded)). `defenderDc` y `recoveryDc` se rechazan en un combate de `dice-pool` o `symbol-pool`, que no tiene un total con el que alcanzarlas, y en un enfrentamiento con `pulls` o `from`, que se tira contra la DC de escape de su presa.
- **En un combate con dos resultados**, quien actúa gana con un total que alcanza la DC, como con `difficulty`. `ties` no se aplica.
- **En un combate con cuatro resultados** (`attackRoll.outcomes` en `"resolution"`), un enfrentamiento con `defenderDc`, `onCriticalWin` o `onCriticalLoss` lee las franjas de `resolution.outcomes` según su margen sobre la DC, incluido un 20 o un 1 natural. Ambas franjas de éxito ganan y ambas franjas de fallo pierden. Un enfrentamiento con `difficulty` y ninguna de estas claves se gana o se pierde como antes, sin franja.
- **`onCriticalWin`** acepta las mismas claves que `onWin` y las ejecuta en lugar de `onWin` en un éxito crítico. Sin ella, un éxito crítico hace lo que dice `onWin`.
- **`onCriticalLoss`** es `{ "appliesToActor": [...] }`: de uno a ocho estados, cada uno `{ "condition", "rounds", "value" }` con solo `condition` obligatorio, que se aplican a quien actúa en un fallo crítico, con quien actúa como origen. Un fallo simple no hace nada. Contra alguien en agonía también puede decir `raisesDying`.
- **Dónde funcionan las claves críticas.** `onCriticalWin` y `onCriticalLoss` necesitan un combate con cuatro resultados y un enfrentamiento tirado contra `defenderDc`, `difficulty` o `recoveryDc`. Se rechazan en un combate con dos resultados, en un enfrentamiento con `defender`, donde el objetivo tira, y en uno con `pulls` o `from`.
- **Después de la tirada.** La franja se lee una vez aplicados todos los cambios posteriores a la tirada, como un bonus reservado que se suma o un dado que se quita. Un rescate que convierte un resultado fallido en un éxito da un éxito simple, nunca uno crítico. Un bonus reservado y un dado que cuenta como 20 mueven el total como cualquier otro cambio, así que ambos pueden alcanzar un éxito crítico.
- **`value`** en una entrada de `applies` de `onWin`, `onCriticalWin` o `appliesToActor` aplica el estado con ese número, como hace el `applies` de una acción (consulta [Estados con un valor](#conditions-with-a-value)). El estado debe declarar un `value`, y el número no debe superar su `max`. Una entrada de `both.applies` también puede escribirse `{ "condition": "frightened", "value": 2 }`, sin `rounds`. Un ID simple sigue funcionando ahí.
- **`damage`** en `onWin` o `onCriticalWin` es `{ "dice", "flat", "type" }`, con dados, una cantidad fija o ambos. Cuando el bloque lista `combat.damageTypes`, `type` debe ser uno de ellos. El objetivo lo recibe como una sola cantidad simple, después de los estados del resultado y del empujón. Cuenta lo que el objetivo resiste, aquello a lo que es débil o frente a lo que es inmune. No es un impacto: no abre ningún momento `hit`, no activa ningún rider y nunca se duplica en un crítico.
- **En el menú** el enfrentamiento muestra una sola probabilidad de ganar: un éxito y un éxito crítico juntos. Un oponente que interpreta Engine sopesa los cuatro resultados: el daño, lo que aplica cada éxito y lo que aplicaría un fallo crítico al propio oponente.
- **El registro** nombra la salvación o la prueba contra la que se tiró el enfrentamiento y su DC. En un combate con cuatro resultados también nombra la franja, con la etiqueta que le da tu conjunto de reglas.

<a id="creatures-and-opponents"></a>

## Criaturas y oponentes

Estas secciones explican los oponentes contra los que se lucha en un combate, escritos o inventados.

<a id="creatures-a-bestiary-a-fight-reads"></a>

### Criaturas: un bestiario que lee el combate

Un catálogo que declara `"holds": "creatures"` contiene oponentes en lugar de filas de ficha. No alimenta ninguna lista, el selector del editor de fichas nunca lo ofrece y todos sus números se escriben con las claves que ya declara tu bloque `combat`. Necesita un bloque `combat` y una escala `threat`, porque cada criatura se clasifica en uno de tus propios niveles.

```json
{
  "id": "road_trouble",
  "label": "Road trouble",
  "holds": "creatures",
  "filters": [{ "id": "tier", "label": "How bad", "type": "text" }],
  "entries": [
    {
      "id": "rust-jackal",
      "label": "Rust Jackal",
      "summary": "A lean thing that lives on the metal roads.",
      "filters": { "tier": "Pack trouble" },
      "creature": {
        "health": { "dice": "3d6" },
        "defense": 6,
        "initiativeModifier": 1,
        "speed": 16,
        "abilities": { "brawn": 1, "wits": 0, "heart": -1 },
        "tier": "pack",
        "actions": [
          {
            "id": "bite",
            "name": "Bite",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d6", "flat": 1, "type": "cut" },
            "reach": 2
          },
          {
            "id": "worry",
            "name": "Worry",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d4", "type": "cut" },
            "applies": [{ "condition": "shaken", "duration": { "rounds": 2 } }]
          },
          {
            "id": "snap_and_worry",
            "name": "Snap and worry",
            "budget": "act",
            "sequence": [
              { "action": "bite", "times": 1 },
              { "action": "worry", "times": 1 }
            ]
          }
        ]
      }
    }
  ]
}
```

Las claves siguientes sirven para escribir una criatura con números simples. Una escrita en los términos de tu propio conjunto de reglas, como `sheet`, obtiene de esa ficha `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` y `hardness` (véase "Una criatura escrita en los términos de tu conjunto de reglas", más abajo).

- `health`: un número, o `{ "dice": "3d6", "flat": 2 }`, que se tira una vez al crear el combate. Una previsión lee la media, de modo que un menú nunca promete un dado que nadie ha tirado.
- `defense`, `initiativeModifier`, `speed`: contra qué se tira un ataque, qué se suma a la iniciativa (o, si la iniciativa se tira como reserva, cuántos dados tira) y cuánto camina en un turno, en tu propia unidad de distancia.
- `abilities` y `saves`: usan como claves los identificadores de características y salvaciones que declara tu ficha. Una salvación no indicada se lee como cero.
- `checks`: lo que suma en un enfrentamiento, con los IDs de `combat.checks` como claves. Uno no indicado se lee como cero. Capability API 1.43.
- `soak`: solo en un combate `dice-pool`, lo que absorbe: `all` para cualquier daño, `byKind` para un tipo de tu contador de salud. Capability API 1.47.
- `hardness`: si la iniciativa es un número que mueven los ataques, un golpe que gasta cuyos dados están por debajo de ella no hace nada. Capability API 1.56.
- `speeds` y `hover`: cómo se mueve además de caminar (consulta Otras formas de moverse, en Posiciones). Capability API 1.113.
- `shield: true`: tiene las manos ocupadas, así que no se aplica la alternativa `twoHanded` de una acción. Capability API 1.102.
- `size`: uno de los `combat.sizes`, por ID, que lee el `maxSizeAbove` de un enfrentamiento (consulta Tamaños y CD de escape). Capability API 1.103.
- `type` y `tags`: uno de los `combat.creatureTypes.types` y hasta ocho de sus `tags`, por ID, que leen las pruebas de objetivo (consulta Tipos de criatura y pruebas de objetivo). Capability API 1.168.
- `resist`, `vulnerable`, `immune`: tipos de daño, comparados sin distinguir mayúsculas, que se validan contra `combat.damageTypes` cuando declaras alguno. Una entrada `resist` o `immune` también puede indicar qué la atraviesa, `{ "type": "tearing", "except": ["silver"] }`: un golpe de un objeto arma con una de esas propiedades de objeto se recibe tal cual (Capability API 1.55, consulta [Armas en un combate](ruleset-items.md#weapons-in-a-fight)), igual que una acción cuyo `damage.qualities` o una entrada de catálogo cuyas `mechanics.qualities` nombren una (Capability API 1.101). `conditionImmunities` identifica tus propias condiciones, o un contador que leen tus `combat.levels` (Capability API 1.115).
- `tier`: a qué peldaño de `combat.threat` pertenece.
- `loot` (Capability API 1.63): el ID de la tabla de botín que tira un combate ganado por ella (consulta [Botín](ruleset-items.md#loot)).
- `inventory` (Capability API 1.795): lo que puede llevar encima al comenzar una pelea, hasta 16 líneas. Cada línea nombra uno de tus objetos (`item`, como `<catalog>/<entry>`) o una de tus tablas de botín (`table`), con `chance` (sobre cien, valor predeterminado 100) y `count` (un número o dados, valor predeterminado 1; se tira en una tabla esa cantidad de veces). Se rechaza un `item` que no sea uno de tus objetos, como un conjuro. Usa lo que puede en la pelea: una criatura con una `sheet` usa sus objetos como un miembro del grupo, y un bloque de estadísticas simple usa un objeto cuyo `use` se agota al usarlo y no lee nada de su usuario (una poción, un aceite). Lo que le quede cae cuando es derrotada, junto a su `loot`; una que huye se lo lleva. El Game Master puede, en cambio, darle a un oponente su propio inventario (`carrying` en el encuentro), que sustituye a estas líneas.
- `traits`: pares breves de nombre y texto que se muestran al Game Master. Nunca se resuelven, por lo que cualquier cosa con números pertenece a una acción.
- `signaturePoints`: puntos que se recuperan al inicio de su propio turno y se gastan en acciones `signature`.
- `riders`: hasta cuatro, equivalentes al `rider` de una entrada de catálogo, escritos en el bloque. Cada uno es `{ "id": "pack", "name": "Pack", "on": "hit", "oncePer": "turn" | "round" | "own-turn", "amount": { "dice": "1d6" } }`, con un `type` opcional, un `when` opcional y un `actions` opcional que indica con cuáles de las acciones del propio bloque se activa. El efecto adicional de un bloque no lee ninguna lista de ficha, por lo que no tiene las claves `sources` y `requires`. Una criatura escrita como ficha obtiene los efectos adicionales de sus listas, exactamente igual que un personaje.
- `actions`: hasta dieciséis (doce antes de Capability API 1.754), cada una con su propio `id`. Una acción lleva lo mismo que un bloque de estadísticas escrito a mano (`toHit`, `autoHit`, `damage`, `save`, `applies`, `targetCount`, `reach`, `range`, `area`), más las claves siguientes. `reach` indica hasta dónde golpea, `range` hasta dónde se lanza o dispara y `area` la forma en la que impacta, todo en tu propia unidad de distancia; `range` puede ser un número simple o `{ "normal": 30, "long": 120 }` si llega más lejos con una penalización, y `area` es `{ "shape": "burst" | "cone" | "line" | "box" | "wall", "size": n, "friendlyFire": false }` (véase Posiciones; una `wall` necesita una `zone`):
  - `uses`: `{ "per": "encounter" | "day", "count": n }`. Cuando se agotan, la acción sale del menú.
  - `recharge`: `{ "dice": { "count": 1, "sides": 6 }, "from": 5 }`. Empieza el combate disponible, se gasta al usarla y se tira al inicio del propio turno de la criatura: `from` o más la recupera. El registro incluye los dados en ambos casos.
  - `damage.alternatives` (Capability API 1.102): hasta cuatro cantidades que inflige en lugar de la primera, cada una `{ "when": ..., "dice": "1d10", "flat": 3 }`; gana la primera que se cumple. El tipo, las cláusulas y las cualidades siguen siendo los de la acción. `"when": "twoHanded"` se cumple salvo que la criatura tenga `"shield": true`, que es el "o 8 (1d10 + 3) de daño cortante si se usa a dos manos" de 5e; `"when": { "selfHealthAtMost": 0.5 }` se cumple mientras su salud sea como máximo esa parte de su máximo, que es el "o 5 (2d4) de daño perforante si al enjambre le quedan la mitad de sus puntos de golpe o menos" de un enjambre. La previsión del menú y el golpe la leen tal como está.
  - `sequence`: otras acciones del mismo bloque, en orden, cada una con su propio objetivo. **Así se escribe una criatura que golpea dos veces con una sola acción.** Un presupuesto paga toda la secuencia. Una secuencia no tiene ataque ni daño propios y no puede nombrar otra secuencia.
  - `actions` y `lighter` (Capability API 1.856): `actions` es cuánto de su presupuesto gasta un uso, un número entero de 1 a 10 (uno si se omite), y `lighter: true` hace que sus ataques tomen los pasos de `lighter` de `combat.attackRoll.multipleAttack`. Una secuencia se paga una vez, con sus propias `actions`, y las acciones que nombra no se vuelven a cobrar. Una acción `free`, `signature` o `lair` no gasta presupuesto, así que no lleva `actions`. Consulta [Ataques posteriores y acciones que cuestan más](#later-attacks-and-actions-that-cost-more).
  - `signature`: `{ "cost": n }`, se compra con los puntos de la propia criatura en lugar de un presupuesto y solo mientras actúa otra persona: el combate la ofrece en la ventana entre un turno y el siguiente (véase Ventanas).
  - `reaction`: el mismo objeto que el `mechanics.reaction` de una entrada de catálogo (consulta Ventanas): la acción no está en el menú de ningún turno y se ofrece en su lugar en el momento que nombra. Una reacción no es también una acción distintiva, y ninguna secuencia puede crear una.
  - `self: true`: recae sobre la propia criatura en vez de sobre otra persona, así que no lleva `targetCount` ni `area`. Ambos necesitan Capability API 1.46. Una Parry es ambas cosas, con un estado `parrying` que suma 2 a la defensa:

    ```json
    {
      "id": "parry",
      "name": "Parry",
      "budget": "reaction",
      "self": true,
      "reaction": { "on": "hit" },
      "applies": [{ "condition": "parrying", "duration": { "rounds": 1 }, "endsAfter": "attacked" }]
    }
    ```
- A save needs a difficulty on the action itself: `save.difficulty` for a save the action forces, or `saveDifficulty` for a condition that ends on a save when the action has no save of its own. A block action is written in plain numbers even on a creature with a sheet, so that number lives on the action. A clause's own save may leave its `difficulty` out and fall back to that same number.
- `damage.plus` es la misma lista de cláusulas que el `plus` de una entrada de catálogo y se lee exactamente igual: `"damage": { "dice": "1d6", "flat": 2, "type": "piercing", "plus": [{ "dice": "1d4", "type": "fire" }] }` es un mordisco cuyo daño de fuego es una cantidad separada, a la que se aplican la resistencia y la duplicación por separado.

Una acción de criatura puede devolver puntos de golpe con `heal` (dados, una cantidad fija o ambos), limitados al máximo de su objetivo. `targets: "ally"` alcanza a su propio bando, incluida ella misma; `targets: "any"` alcanza a cualquiera de los dos bandos. Sin `targets`, alcanza al otro bando. Estas claves necesitan Capability API 1.121. Una curación no lleva `damage`, `toHit`, `save` ni `area`; una acción con `targets` no admite `self` ni `sequence`, y una secuencia no admite `heal` ni `targets`. El Healing Touch de un deva es:

```json
{
  "id": "healing_touch",
  "name": "Healing Touch",
  "budget": "action",
  "heal": { "dice": "4d8", "flat": 2 },
  "targets": "ally",
  "uses": { "per": "day", "count": 3 }
}
```

El `spellcasting` de una criatura (Capability API 1.123) lanza conjuros de catálogo sin gastar espacios ni puntos, salvo que indique `slots` (Capability API 1.642, consulta [Acciones de criaturas](ruleset-mechanics.md#creature-actions)). Su `saveDifficulty` y su `toHit` aportan los números del conjuro; una criatura con `sheet` puede omitirlos para usar los números de lanzamiento de conjuros de su ficha. Una criatura simple debe aportar cualquier número que necesiten sus conjuros. Cada `entry` nombra una entrada de catálogo existente con `mechanics`. Si se omite `uses`, es a voluntad (con `slots`, solo para conjuros de nivel 0); `level` es el nivel de lanzamiento para escalar con `perCostStep`, o la base de la entrada si se omite. La entrada sigue aportando su presupuesto, sus objetivos, su concentración, sus reacciones, sus áreas y sus invocaciones. La lista de una dríade podría escribirse así; estos IDs de conjuro son ilustrativos y deben aportarse en un catálogo `spells`:

```json
"spellcasting": {
  "saveDifficulty": 14,
  "spells": [
    { "entry": "spells/druidcraft" },
    { "entry": "spells/entangle", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/goodberry", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/barkskin", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/pass-without-trace", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/shillelagh", "uses": { "per": "day", "count": 1 } }
  ]
}
```

Para un aquelarre de brujas, añade `"coven": { "id": "marsh_hags", "size": 3, "within": 30 }` junto a `spells` y `"coven": true` en cada conjuro compartido. Esos conjuros solo se ofrecen mientras al menos tres combatientes en pie del bando del lanzador lleven ese ID de aquelarre, cada uno a 30 unidades de distancia del conjunto o menos del lanzador, medidas en casillas sin más. Sin tablero, cuentan todos los miembros en pie. Los usos de cada conjuro son una reserva compartida por todo el aquelarre, identificada por el ID del aquelarre y la entrada. Un bloque de aquelarre necesita un conjuro de aquelarre y un conjuro de aquelarre necesita el bloque; se rechazan las entradas duplicadas. Una criatura que propone el Game Master pierde `spellcasting` al ajustarse, porque una escala de amenaza no puede limitar una lista de conjuros.

La copia de prueba de 5e del Engine, `docs/development/ruleset-5e-2014.example.json`, contiene un bestiario de cinco criaturas escritas a mano, que cubren una secuencia, una recarga, una salvación con una condición, resistencias e inmunidades, usos limitados, puntos de acciones distintivas y una criatura escrita como ficha. El bestiario completo del SRD está en `catalogs/creatures.json` del [paquete oficial 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014).

#### Una criatura escrita en los términos de tu conjunto de reglas

Una criatura no tiene que escribirse con números simples. Dale una `sheet`, con exactamente la misma estructura que la ficha de un personaje, y el combate la construye igual que a un miembro del grupo: su salud, defensa, salvaciones, iniciativa, velocidad y todos los ataques y capacidades de sus listas son lo que determinen tus propias fórmulas de ficha. Así expresa un conjunto de reglas que sus oponentes tienen las mismas características, habilidades y listas que sus personajes, sean cuales sean. El Toll Warden de Ember Roads:

```json
{
  "id": "toll-warden",
  "label": "Toll Warden",
  "creature": {
    "tier": "pack",
    "traits": [{ "name": "Knows the road", "text": "It will not follow anyone past the last milestone." }],
    "sheet": {
      "abilities": { "brawn": 2, "wits": 1, "heart": 1 },
      "skills": { "sway": "trained" },
      "fields": { "calling": "Hauler", "toughness": 3 },
      "lists": {
        "gear": [{ "name": "Toll hook", "swing": "brawn", "damage": "1d6", "harm": "cut" }],
        "knacks": [{ "name": "Hold the Line", "_catalog": "knacks/hold-the-line" }]
      }
    }
  }
}
```

- **Todas las partes son opcionales**: `abilities`, `skills`, `saves`, `bonuses`, `fields` y `lists`, con los identificadores que declara tu ficha como claves. Lo omitido se lee con el valor predeterminado de tu ficha, exactamente como en un personaje en blanco. El Grit del guardián es 9 porque tu `grit_max` suma 4, su Toughness y su Brawn, y su Guard es 7 por una razón semejante.
- **Cada número tiene un único origen.** Una criatura con ficha no proporciona también `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` o `hardness`, y Engine rechaza el archivo si lo hace. Puede no tener `actions` propias, porque sus listas son lo que hace. Una criatura sin ficha sigue proporcionando los tres primeros y al menos una acción.
- **Se valida como los datos de autoría que es.** Cada identificador debe estar declarado en tu ficha; una habilidad o salvación se establece en uno de los niveles de competencia que ofreces para ella; un campo, puntuación, bonificación o columna contiene lo que declara admitir (un entero dentro de su intervalo, uno de sus valores, etc.), y una lista no contiene más filas de las permitidas. No hay parte `live`, porque el combate guarda lo que la criatura ha gastado.
- **Una fila puede proceder de un catálogo.** `_catalog: "<catalog>/<entry>"` identifica la entrada de la que se seleccionó una fila, como en la ficha de un personaje, y el combate lee de esa entrada qué cuesta y qué hace la fila. El catálogo debe alimentar esa lista. Cuando el catálogo está escrito en línea, la entrada debe existir en él; cuando reside en su propio archivo, una fila que identifica una entrada ausente del archivo no concede nada a la criatura. Los catálogos que identifican las fichas de un bestiario se cargan para el combate junto con el bestiario.
- **Lo que la entrada declara junto a la ficha sigue contando**: `tier`, `traits`, `actions`, `signaturePoints`, `riders`, `resist`, `vulnerable`, `immune`, `conditionImmunities` y todas las demás claves que la ficha no sustituye.
- **Paga de sus propias reservas.** Empiezan llenas, las gasta en lo que le proporcionan sus listas y se le ofrecen las formas de pago mayores (un conjuro con un espacio superior) exactamente como a un miembro del grupo, tanto si decide Engine como si decide el Game Master. Hold the Line le cuesta Luck al guardián.
- **Con un contador de heridas, su salud es el contador.** Un golpe marca el contador propio de la criatura según tus `damageKinds`, después de aplicar sus `resist`, `vulnerable` e `immune`, por lo que una criatura inmune a un tipo de daño no recibe ninguna marca de él.
- **Sigue siendo un oponente.** A cero queda fuera de combate en lugar de agonizar; nunca tira contra la muerte; la pantalla muestra lo que siempre mostraba de un oponente y nada de su ficha, y no se escribe lo que haya gastado en ningún otro lugar, ni siquiera cuando un personaje comparte su nombre.
- **Una ficha cuya salud total sea cero** queda fuera del combate, y el registro inicial explica el motivo, en lugar de introducir algo a lo que nadie puede dañar.
- Una capa que retire un valor de uno de tus campos enumerados nunca elimina a una criatura que lo utilice: mientras la capa esté activa, ese campo toma su valor predeterminado para la criatura, exactamente como para un personaje, y no se rechaza a la criatura por ello.
- Un Game Master también puede inventar una, que queda limitada a su nivel (véase Oponentes que nadie escribió).
- Un paquete que incluya una declara Capability API 1.34.

El Toll Sergeant de la copia de prueba de 5e es lo mismo en una ficha d20: su Armor Class, puntos de golpe, salvaciones y dos golpes por acción proceden de sus propios campos y su lista de ataques.

#### Oponentes que nadie escribió

Cuando un Game Master inventa un oponente, Engine ajusta la propuesta a tu escala `threat` antes de cualquier tirada: la salud entra en la franja del nivel; la defensa, el ataque y las dificultades de salvación se limitan a dos por encima de los del nivel, y el daño se reduce hasta que la mejor ronda de la criatura (su secuencia más potente o su acción individual más potente, medida contra un objetivo) quepa en el `damagePerRound` del nivel. Primero reduce la cantidad de dados, luego la parte fija, después un golpe de una secuencia y, solo entonces, el tamaño del dado, sin reducir nunca nada a cero. Se descartan los nombres que no contiene tu conjunto de reglas: tipos de daño, condiciones y salvaciones desconocidos, y cualquier acción después de las seis primeras. Un nivel que nunca declaraste recurre al más bajo de tu escala. Cada cambio se devuelve como una frase sencilla para que el registro pueda explicar qué se hizo.

Una invención también puede escribirse como `sheet`, igual que una criatura de bestiario; así obtiene espacios y conjuros un mago inventado. El Game Master ve los identificadores de tu ficha y lo que puede contener cada uno, las listas que lee un combate y los nombres que ofrecen tus catálogos para ellas, de modo que un conjuro se identifica en lugar de describirse: una fila que identifica una entrada de catálogo, con cualquier combinación de mayúsculas, se convierte en esa entrada, y los valores propios del Game Master (como que un conjuro esté preparado) se aplican encima. La ficha se lee con tolerancia porque la escribió un modelo: se descarta un nombre que no exista en tu conjunto de reglas, un valor se ajusta a su campo o columna y no se usan los números escritos junto a la ficha.

Una criatura inventada que no sea un jefe queda limitada a lo que le abre tu conjunto de reglas. Un filtro de catálogo con `startFrom` identifica el campo de ficha por el que se organizan sus entradas (la lista de conjuros del paquete 5e por `class`), y una criatura inventada conserva solo las entradas cuyo filtro coincide con su propio valor de ese campo, comparado como lo hace el selector al abrirse. Así, un Sorcerer nunca tiene toda la lista de conjuros, y quien no indique clase no obtiene nada de un catálogo organizado por clase. Después se completan las elecciones que dejó abiertas sin volver a consultar al Game Master: para cada lista cuyas filas solo cuentan una vez elegidas (`onlyWhen` en una fuente de capacidades de combate), entre las entradas disponibles que puede pagar con sus propias reservas, se completa cada reserva con un pequeño número de entradas (más para una criatura más competente), así como aquello que puede usar a voluntad. Lo que recibe depende de su temperamento y competencia, los mismos con los que combate: una criatura protectora o de apoyo busca lo que sostiene a su bando; una temeraria, daño; una metódica o paciente, lo que frena al enemigo; y cuanto más competente sea, más probable es que lleve una reacción, una contra o cualquier otra cosa que altere el turno. La selección utiliza la semilla del propio combate, por lo que un mismo combate siempre se completa de la misma manera. Una fila que el Game Master haya identificado de una lista así cuenta como elegida.

Una lista cuya fuente de capacidades de combate indica `invented: false` queda fuera de lo que el Game Master ve para una ficha inventada, y las filas que escriba en ella se descartan, sea jefe o no, con una frase que las nombra.

El Game Master puede escribir por completo un jefe, incluidas excepciones a tus reglas. En este paso, Engine no le quita nada salvo una lista con `invented: false`, ni le completa nada.

Después, cualquiera de los dos tipos de criatura inventada queda limitado a su nivel:

- La salud entra en la franja del nivel mediante el único campo del que se lee: el máximo de la reserva es ese campo o una `sum` con exactamente un campo (el máximo de puntos de golpe de 5e, Toughness de Ember Roads). Una fórmula de salud sin un único campo se deja como está y el registro lo indica. La longitud de un contador de heridas es tuya y nunca cambia.
- Una vez construida la criatura, la defensa, el ataque y las dificultades de salvación se limitan a dos por encima de los del nivel, y el daño se reduce hasta que su mejor ronda quepa en el `damagePerRound` del nivel, contando el mayor pago que pueda permitirse. Primero se reduce lo que compra un pago mayor, luego los dados, la parte fija, un golpe y, solo entonces, el tamaño del dado.

Tu propio bestiario nunca se limita. Son datos que escribiste tú, así que Engine los acepta tal como están.

#### Criaturas que se encuentran en estado salvaje

Capability API 1.863 añade tres claves para encuentros en estado salvaje en el mapa del mundo de una partida, donde el grupo se encuentra al azar con las criaturas de la región en los caminos y en estado salvaje. Engine comprueba estas claves cuando importa tu conjunto de reglas. Los encuentros en estado salvaje que las leen todavía no están en esta versión, así que por ahora las claves solo preparan tu bestiario para ellos. Un conjunto de reglas que use cualquiera de ellas declara 1.863.

El mapa del mundo asigna a cada extensión de terreno un nivel de peligro de 1 a 30: bajo donde empieza una partida, más alto hacia sus confines lejanos y hostiles. `combat.threat.wildLevels` indica qué niveles de tu grupo abarca ese intervalo, como `[lowest, highest]`. Un conjunto de reglas de 5e escribiría `[1, 20]`. Sin esa clave, Engine usará el `byLevel` más bajo y el más alto de tu presupuesto de encuentros, o de 1 a 20 si no tienes presupuesto.

Cada criatura puede indicar dónde vive:

```json
"creature": { "tier": "pack", "habitats": ["forest", "swamp"], "…": "…" }
```

Los terrenos son `grassland`, `forest`, `desert`, `snow`, `swamp`, `mountain`, `coast`, `ruins`,
`underground` y `urban`. Una criatura con `habitats` solo se encontrará en ese terreno. Una criatura sin ellos se encontrará donde no viva ninguna que nombre el terreno.

Escribe `"wild": false` en una criatura que nunca deba encontrarse al azar, como un villano de una escena preparada o una forma en la que un conjuro transforma a alguien. Una criatura con `legendaryResistance`, `lairInitiative` o `signaturePoints` cuenta como jefe y tampoco se encuentra nunca al azar.

<a id="positions-a-fight-on-a-board"></a>

## Posiciones: un combate sobre un tablero

Un combate no tiene tablero (se juega en el teatro de la mente) hasta que tu bloque establece el tamaño de una casilla del tablero. Declara `distance` y podrá librarse sobre una cuadrícula; entonces movimiento, alcance, distancias, áreas, línea de visión, cobertura y golpes contra quien se aleja empiezan a aplicarse. Todos son números que escribiste tú; Engine proporciona el tablero y nada más.

```json
"distance": { "label": "ft", "perCell": 5 },
"ranged": { "long": "disadvantage", "adjacentFoe": "disadvantage" },
"cover": { "bonus": 2, "threeQuarters": 5, "saves": ["dex_save"], "creatures": true },
"opportunity": { "budget": "reaction" }
```

Ember Roads declara una sola línea y nada más; ese es el propósito: nada del resto es obligatorio.

```json
"distance": { "label": "paces", "perCell": 2 }
```

**La casilla.** `distance.perCell` indica cuánta cantidad de TU unidad vale una casilla, y `label` es el nombre de esa unidad. Todas las distancias del bloque `combat` usan esa unidad: `economy.movement`, la `speed` de una criatura, el `reach` y el `range` de un arma, y el `reach` y el `range` de una acción de criatura. Un catálogo que declare su propio `units.distance` convierte sus propios `mechanics.range` y `area.size` con su `perCell`; uno que no lo declare usa este. Una distancia mayor que cero se redondea a la casilla más cercana, nunca a ninguna, por lo que cualquier cosa a la que hayas dado un número alcanza al menos una. Cero no es una distancia corta, sino que conserva su propio significado: un `mechanics.range` de 0 es uno mismo o contacto (y tocar a otra persona alcanza la casilla siguiente), y una columna `reach` o `range` de arma con valor 0 en una fila significa que esa fila no tiene esa distancia.

**Si el combate usa un tablero.** Deben coincidir dos cosas: tu bloque declara `distance` y la partida del jugador tiene el estilo de combate Tactical. Con el estilo Turn-based, o con un conjunto de reglas sin `distance`, el combate sigue siendo teatro de la mente: cualquiera puede apuntar a cualquiera y Engine ignora las reglas de esta sección. Con el estilo Narrated, Engine no inicia un combate del conjunto de reglas: el Game Master narra el combate como parte de la historia y tu bloque `combat` no resuelve nada.

**Qué estilos puede usar una partida.** Para decidir cuáles encajan con tus reglas, consulta [Elegir los tipos de combate para tu conjunto de reglas](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). `combat.styles` nombra los estilos de combate que puede usar una partida con tu conjunto por su ID: `classic`, `tactical`, `cya` (**Choose Your Action**), `narrated` o un estilo registrado por un cliente (hasta 8, cada uno una sola vez, y al menos uno de los cuatro estilos integrados). Si lo omites, se ofrecen todos los estilos que admiten tus reglas. `cya` solo cuenta en un conjunto de reglas que tenga un bloque `cya` (consulta [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights)). Un conjunto de reglas con ese bloque siempre lo ofrece, esté o no en la lista de `styles`, y un conjunto de reglas con ese bloque y sin bloque `combat` ofrece `cya` y `narrated`. El estilo `classic` es el que la app llama **Turn-based**. Un conjunto cuyas reglas necesitan un tablero (áreas, alcance, cobertura, flanqueo) indica `"styles": ["tactical"]`: el asistente New game y los ajustes de la partida solo ofrecen Tactical, así que sus combates siempre tienen posiciones. Una partida ya guardada con un estilo que no incluyes usa el primero de tu lista que el cliente pueda dibujar (el primer estilo integrado de la lista si el cliente no tiene un estilo registrado que incluyes), y no se puede crear una partida con un estilo que omites ni cambiarla a él en sus ajustes. Un combate ya en curso conserva el estilo con el que empezó. La lista se aplica tanto si el director de combate está activado como si no, así que también limita las batallas Turn-based y Tactical propias de Marinara en tu conjunto. Un conjunto que use `styles` necesita Capability API 1.379, o 1.878 si `narrated` es el único estilo integrado que incluye, o 1.882 si incluye `cya`. Incluye `narrated` si tu conjunto debe dejar esa opción a los jugadores.

```json
"combat": {
  "kind": "attack-vs-defense",
  "styles": ["tactical"],
  "distance": { "label": "feet", "perCell": 5 }
}
```

**Lo que ve el jugador.** Se dibuja el tablero con el terreno del propio estilo táctico. Cada casilla es un botón, accesible con el puntero o las teclas de dirección, e indica qué es, quién está en ella y qué significa para la elección parcialmente realizada. Caminar ilumina las casillas ofrecidas por el menú, cada una con su coste EN TU UNIDAD, dibuja el camino hasta ellas y marca en ámbar cualquier casilla cuyo camino provocaría un golpe de alguien, identificándolo debajo del tablero. Una opción que requiere un objetivo ilumina a quienes pueden elegirse, simultáneamente en el tablero y en la lista. Una opción con `area` apunta a una casilla, y la casilla bajo el puntero indica a quién atraparía, incluidos los aliados. Lo que queda del movimiento permitido se muestra junto a tus presupuestos, también en tu unidad. La pantalla no calcula nada de esto: el servidor envía cada casilla, coste, camino, objetivo y punto de mira.

<a id="movement-and-walking-that-costs-an-action"></a>

### Movimiento y desplazamientos que cuestan una acción

**Movimiento.** El movimiento permitido de un turno es `economy.movement` para un miembro del grupo, o la `speed` propia de la criatura, dividido por `perCell` y redondeado HACIA ABAJO, nunca menos de una casilla mientras pueda moverse. Se repone al inicio del turno de su poseedor y puede gastarse antes, entre y después de las acciones: caminar, golpear, volver a caminar. Con `economy.movementCosts`, un turno empieza sin movimiento, y se compra caminar en su lugar (consulta **Caminar que cuesta una acción**, más abajo). Entrar en una casilla cuesta uno, o más si el terreno es difícil. Ocho direcciones, todas con el mismo coste, porque así se juegan las cuadrículas de mesa a las que se dirige. Se puede pasar por un aliado, pero no detenerse sobre nadie; no se puede atravesar a un oponente, entrar en una casilla sólida ni cortar una esquina entre dos casillas sólidas.

**Caminar que cuesta una acción** (Capability API 1.864). Si no se dice nada, cada turno empieza con todo su movimiento y `dash` añade otro. Un sistema en el que moverse gasta una de las acciones del turno escribe `movementCosts` en `combat.economy`:

```json
"economy": {
  "budgets": [{ "id": "action", "label": "Action", "per": "turn", "count": 3 }],
  "movement": { "field": "speed" },
  "movementCosts": { "budget": "action" }
}
```

`budget` es el presupuesto del que se paga una caminata. Debe ser uno de `budgets` y debe ser `per: "turn"`, para que lo que compró una caminata no pase al turno siguiente. La clave también necesita `economy.movement` y `combat.distance.perCell`, porque sin ellas no hay Velocidad que comprar ni tablero.

- Un turno, y un combate, empieza sin movimiento para caminar.
- Elegir una caminata más larga de lo que queda compra una Velocidad completa por 1 de ese presupuesto, tantas veces como necesite la caminata, en una sola elección. No hay un botón aparte. El precio se paga cuando empieza la caminata, y una caminata que una reacción interrumpe no se cobra de nuevo al continuar.
- Cuando quien está en su turno elige cualquier otra cosa que gasta ese presupuesto (un golpe, un conjuro, levantarse), se pierde lo que queda de la caminata. Las opciones gratuitas, las reacciones y todo lo que se paga de otro presupuesto no la terminan. Lo que la propia opción concede, como un `dash`, se conserva.
- Levantarse, montar y desmontar cuestan 1 de ese presupuesto y nada de movimiento.
- Saltar, una caminata con cuidado, salir trepando y volar hacia arriba o hacia abajo también son movimientos. Cada uno se ofrece cuando lo que queda cubre su coste, o cuando lo cubriría comprar Velocidad, y compra lo que necesita de la misma manera.
- Una Velocidad comprada añade todas las formas de moverse a la vez, volar y nadar incluidos. Una caminata que las mezcla se cobra según la Velocidad más rápida.

Toma una Velocidad de 25 en una cuadrícula de cinco pies, en un turno de tres acciones sobre terreno despejado:

| El turno | Acciones gastadas |
| --- | --- |
| Caminar 20 ft | 1 |
| Caminar 40 ft | 2 |
| Caminar 75 ft | 3 |
| Caminar 80 ft | No se ofrece |
| Caminar 10 ft, golpear, caminar 10 ft | 3. Los 15 ft que quedan tras la primera caminata se pierden al golpear, así que la segunda caminata vuelve a comprar una Velocidad. |
| Golpear tres veces | No se ofrece ninguna caminata |
| Caminar 25 ft, luego una opción que cuesta 2 | 3 |

`dash` concede una Velocidad completa por lo que cuesta. Un conjunto de reglas con costes de caminar suele dejar `dash` fuera de `standard`. Un estado que concede `dash` con su propio presupuesto es la forma de escribir una acción extra que solo puede gastarse en moverse.

En el tablero, cada casilla que el presupuesto restante puede alcanzar se ilumina con su distancia. Una casilla que cuesta acciones añade "1 action" o "2 actions" y se dibuja con un tinte más tenue. El registro del combate añade "(spends 2 actions)" a una caminata que compró movimiento.

<a id="other-ways-of-moving-and-flying"></a>

### Otras formas de moverse y volar

**Otras formas de moverse** (Capability API 1.113). Los `speeds` de una criatura indican cómo se mueve además de caminar, `{ "fly": 60, "swim": 30, "climb": 30, "burrow": 20 }` en tu unidad, y `"hover": true` indica que un volador no necesita moverse para mantenerse en el aire (necesita una velocidad `fly`). Las de un miembro del grupo salen de la ficha mediante `economy.movementModes`, referencias de valor con las mismas claves, como lo harían la velocidad de nado de una raza o la velocidad de vuelo de un conjuro; un cero significa que no se mueve de esa forma. `speed` y `economy.movement` siguen siendo la marcha. Sobre un tablero:

- el movimiento permitido corresponde a la velocidad más rápida del combatiente, y cada casilla recorrida se descuenta de todas las formas a la vez, así que una criatura que camina 30 y vuela 60 puede caminar 10 y después volar 40, y nunca caminar más de 30;
- un volador entra en cualquier casilla que no sea sólida por una casilla, incluidos el agua y un desnivel de cualquier altura;
- un nadador cruza el agua por una casilla y camina por tierra;
- un escalador supera un desnivel de cualquier altura por lo que cueste el terreno al que sube;
- la velocidad de excavación se conserva para el Game Master y se mueve como una marcha, ya que un tablero no tiene suelo por el que excavar.

Cada paso usa la forma de moverse de menor costo a la que le quede distancia suficiente. Un combate sin tablero no lee nada de esto, y quien solo camina no se ve afectado.

**Altura de vuelo** (Capability API 1.114). Sobre un tablero cuyo conjunto da `combat.elevation.levelHeight` y `combat.distance.perCell`, a un volador se le ofrecen Fly up y Fly down donde está, cada uno al coste de un nivel de su vuelo (un nivel de 5 pies en casillas de 5 pies es una casilla). Hasta 20 niveles por encima del suelo sobre el que está. Mientras está en el aire:

- solo vuela, una casilla por paso por encima de todo lo que no sea sólido;
- la distancia entre él y cualquier otro es la mayor entre la distancia en el plano y la altura entre ellos, así que una espada con 5 pies de alcance no puede tocar a un dragón a 30 pies de altura, y su mordisco tampoco puede tocar al caballero;
- tiene la ventaja de la altura sobre cualquiera que esté más bajo, como se la daría una colina;
- salir del alcance de alguien para quien está demasiado alto no provoca ningún ataque;
- si lo derriban, lo tumban o lo dejan con velocidad cero, cae al suelo de debajo según indique `falling`, salvo que tenga `hover`.

Volar hasta un terreno tan alto como él, o más, lo hace aterrizar, igual que un volador en el suelo vuela hasta lo alto de un acantilado. No hay clave nueva: un motor anterior a 1.114 mantiene a los voladores en el suelo, así que un paquete que dependa de la altura declara 1.114.

**En el aire** (Capability API 1.354). En cualquier tablero, estar en el aire es un estado propio de cada volador: uno sin marcha, o con `hover`, empieza en el aire; uno en el suelo despega con la acción gratuita Take off (Despegar), volando hacia arriba o con un paso que solo pueda dar volando (sobre el agua o donde volar sea más barato que caminar), y baja con la acción gratuita Land (Aterrizar), solo si tiene marcha, o cuando lo tumban, lo derriban o lo dejan con velocidad cero, salvo que se mantenga suspendido en el aire. Fly down (Volar hacia abajo) hasta el suelo lo mantiene en el aire a la altura del suelo hasta que aterrice. Su imagen de criatura es la de vuelo mientras está en el aire. Una acción de criatura con `whileFlying` solo se usa en este estado (Capability API 1.787).

<a id="reach-range-and-areas"></a>

### Alcance, distancia y áreas

**Alcance y distancia.** Una fila de arma los obtiene de `combat.attacks[].reach` y `.range`, cada uno una columna de esa misma lista o el mismo número en todas las filas:

```json
"attacks": [
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "toHit": { "ability": { "column": "ability" } },
    "damage": { "dice": { "column": "damage" } },
    "reach": { "column": "reach" },
    "range": { "normal": { "column": "range" }, "long": { "column": "long_range" } }
  }
]
```

Una columna con valor 0 en una fila indica que esa fila no tiene esa distancia; así puede convivir una espada ordinaria con un hacha arrojadiza en la misma lista. Una fila sin alcance llega a una casilla. Una acción de criatura utiliza su propio `reach` o `range`, y una capacidad de catálogo utiliza `mechanics.range` (0 es uno mismo o contacto, que equivale a una casilla cuando se dirige a otra persona).

Una fila con AMBOS es un arma arrojadiza: dentro de su alcance golpea cuerpo a cuerpo y fuera dispara. Por tanto, las reglas siguientes para disparos no le afectan en la mano de alguien, y sirve para golpear a quien pasa cerca, cosa que no hace un arco.

Una acción de criatura también puede llevar el `area` en la que impacta, en tu propia unidad: `{ "shape": "cone", "size": 15 }`, con `"friendlyFire": false` para perdonar a su propio bando. Así, un arma de aliento es un cono real sobre el tablero en lugar de un número de objetivos. Una secuencia no tiene forma propia; las acciones que identifica tienen las suyas. Un combate sin tablero ignora la forma y utiliza `targetCount`, así que configura ambas claves en una acción de criatura para cubrir los dos casos.

**Hasta dónde se puede enviar una forma.** Lo indica `range`: una bola lanzada a cien pies tiene una distancia de 100 pies. Sin distancia, una explosión se produce donde se coloca, en la casilla del propio actor, y un cono o una línea pueden apuntar a cualquier lugar dentro de la longitud que dibujan, porque ahí la casilla solo indica su dirección. Esto se aplica tanto a `mechanics.area` de una entrada de catálogo como al área de una criatura.

`ranged` establece la penalización para un disparo efectuado más allá de su distancia ordinaria `normal`, o con alguien del bando contrario en la casilla siguiente. Cada uno es `"disadvantage"` o `"normal"`; omite el bloque y ninguno cuesta nada. Un golpe cuerpo a cuerpo nunca es un disparo, así que ninguna regla le afecta, ni tampoco a un arma arrojadiza usada dentro de su propio alcance.

**Áreas.** El `mechanics.area` de una entrada se convierte en una forma real en el tablero, dirigida a una casilla en lugar de a alguien, y `targetCount` no determina nada: la forma decide a cuántos alcanza. Atrapa a todos los que estén en esas casillas, amigos y enemigos, salvo que la entrada indique `"friendlyFire": false`.

```
burst, size 1, aimed at X        cone, size 3, aimed right      line, size 3, aimed right
. . . . .                        . . . .                        . . . .
. # # # .                        . . # .                        A # # #
. # X # .                        A # # #                        . . . .
. # # # .                        . . # .
. . . . .                        . . . .
```

Una explosión abarca todas las casillas dentro de su tamaño alrededor de la casilla a la que se apuntó. Un cono parte del actor hacia esa casilla, con una anchura en cada paso igual a la distancia recorrida. Una línea avanza igual, con una casilla de ancho. Las tres se detienen ante cualquier cosa sólida, salvo que una explosión alrededor de su usuario indique `throughWalls`. Para `box` y `wall`, consulta [Alcance y formas de las áreas](ruleset-mechanics.md#range-and-area-shapes).

Una línea en el `mechanics.area` de una entrada o en el `area` de la acción de una criatura puede llevar `width` en la misma unidad que `size`, redondeada a casillas con un mínimo de una (Capability API 1.128), por ejemplo `{ "shape": "line", "size": 60, "width": 10 }` para una línea de 60 pies que tiene 10 pies de ancho; omítelo para una casilla, y un ancho de casillas par pone su columna extra a la izquierda del lanzador.

<a id="line-of-sight-cover-and-height"></a>

### Línea de visión, cobertura y altura

**Línea de visión y cobertura.** Engine comprueba una línea recta de casillas entre el atacante y el objetivo: un muro o una montaña en ella bloquean un disparo e impiden que un área se extienda más allá, y el objetivo no aparece en el menú. Sobre el agua se ve: un disparo cruza un río, y un área en línea continúa por encima de él. Los combates propios del motor usan la misma prueba de visión.

La cobertura se lee desde donde está el atacante, con las líneas entre esquinas de la regla opcional de cuadrícula de la DMG: desde la mejor esquina del atacante, una línea hasta cada esquina de la casilla del objetivo. Tres o cuatro líneas que atraviesan un muro o una montaña son cobertura de tres cuartos; cualquier línea que atraviese uno, o un terreno que sirva de cobertura (bosque, ruinas), es media cobertura; el terreno bajo por sí solo nunca da más de media. Un objetivo al que el atacante no puede ver en absoluto tiene cobertura total y no aparece en el menú. Contra un ataque, un objetivo que está sobre un terreno que sirve de cobertura tiene al menos media, salvo que `cover.groundUnderTarget` sea `false` (Capability API 1.770); para una salvación solo cuenta lo que hay entre el objetivo y el efecto.

- `cover.bonus` es lo que suma la media cobertura a la defensa contra la que se tira un ataque, y el registro lo indica.
- `cover.threeQuarters` (Capability API 1.74) es lo que suma la de tres cuartos; sin él, `bonus` sirve para ambas.
- `cover.saves` (1.74) nombra las salvaciones a las que también ayuda la cobertura, contra la propia salvación de una acción (nunca una salvación que termina un estado o mantiene la concentración): desde donde cae una explosión, y desde su creador para todo lo demás. El registro también lo indica.
- `cover.creatures` (1.74) hace que cualquiera que esté en medio dé media cobertura, sea amigo o enemigo.
- Una salvación cuyo texto dice que el objetivo no gana nada con la cobertura (el Sacred Flame de 5e) indica `"ignoresCover": true` (1.74), en el `mechanics.save` de una entrada, en el `save` de la acción de una criatura o en el `save` del uso de un objeto.

**Altura.** Un tablero puede tener altura, hasta tres niveles, y todo combate con posiciones camina y ve según ella, diga lo que diga el conjunto: subir un nivel cuesta una casilla más, bajar no cuesta nada, un desnivel de dos niveles o más es un acantilado por el que nadie camina (y por el que no se empuja a nadie hacia arriba), y un terreno más alto que ambos extremos bloquea la visión. Al disparar hacia abajo desde un terreno más alto, la cobertura baja de en medio no oculta nada. Un conjunto indica lo que añade su sistema con `elevation` (Capability API 1.75, y necesita `distance`):

```json
"elevation": {
  "levelHeight": 5,
  "highGround": "advantage",
  "rangeBonus": 1,
  "falling": { "per": 10, "dice": { "count": 1, "sides": 6 }, "max": 20, "type": "bludgeoning", "prone": "prone" }
}
```

- `levelHeight` es la altura de un nivel en la distancia propia del conjunto.
- `highGround` es lo que da a una tirada de ataque golpear hacia abajo desde un terreno más alto: `"advantage"`, o `{ "bonus": n }`, que se resta de la defensa contra la que se tira el ataque. Si se omite, no da nada.
- `rangeBonus` es cuántas casillas más llega un disparo desde un terreno más alto.
- `falling` es lo que hace una caída: alguien empujado desde un desnivel de dos niveles o más cae abajo y recibe `dice` por cada `per` de la caída (niveles por `levelHeight`), como máximo `max` dados, de `type`, y después recibe el estado `prone`, si lo hay. Los dados se tiran como el sistema tira el daño: sumados o, en `dice-pool`, contados como éxitos con la absorción restada. Una caída es un golpe como cualquier otro, así que puede derribar a alguien o romper su concentración. El registro indica desde cuánta altura cayó. Sin `falling`, la caída se anota y no hace nada.

<a id="strikes-at-somebody-walking-away"></a>

### Golpes contra alguien que se aleja

**Golpes contra quien se aleja.** Declara `opportunity.budget` y, cuando un combatiente salga caminando del alcance de un enemigo en pie que pueda actuar, tenga ese presupuesto y disponga de algo cuerpo a cuerpo con lo que golpear, el movimiento se DETIENE donde está y se pregunta al enemigo si desea golpear. Aceptar gasta el presupuesto y se resuelve exactamente como el mismo ataque en su propio turno; dejarlo pasar no cuesta nada. En ambos casos, el movimiento se reanuda donde se detuvo, pagando cada casilla que cruzó, y un golpe que derribe a quien se mueve termina su movimiento donde cayó. Una oportunidad por enemigo para todo el recorrido, por muchas veces que el camino salga del mismo alcance. `disengage` lo impide durante el resto del turno, y un conjunto de reglas sin `opportunity` no tiene nada de esto.

La pregunta es una VENTANA y detiene todo el combate: nada más se mueve hasta que respondan todos los consultados. La ventana de un miembro del grupo la responde el jugador, con el golpe o **Pass** (pasar) a su lado; la de los demás la responde quien los interpreta, y un jefe del Game Master mediante la decisión del propio Game Master. Véase Ventanas más abajo.

<a id="what-an-opponent-does-with-a-board"></a>

### Qué hace un oponente con un tablero

**Qué hace un oponente con el tablero.** Un oponente que interpreta Engine evalúa cada casilla alcanzable frente a todas las opciones que podría tomar desde allí, resta valor por cada golpe que recibiría durante el recorrido y prefiere no moverse si ya puede hacer lo mejor desde donde está. Si no tiene nada al alcance, se acerca usando primero `dash` si tu lista `standard` lo incluye. Con `movementCosts` sopesa una caminata que cuesta una acción frente a un golpe, se acerca partiendo de cero movimiento, no gasta una última acción en un Disengage con el que no puede alejarse, no se teletransporta donde bastaría una caminata asequible y no esprinta con un `dash` pagado con el presupuesto de caminar.

**Rechazos que puedes ver.** `out-of-reach` (más lejos de lo que alcanza), `no-line-of-sight` (algo sólido en medio), `unreachable` (una casilla cuyo coste no puede pagar el movimiento o en la que no puede terminar) y `bad-cell` (una forma dirigida a un lugar al que no puede apuntar).

<a id="windows-holding-the-fight-open"></a>

## Ventanas: mantener abierto el combate

Algunos momentos permiten responder a alguien distinto del combatiente que está actuando. Engine pausa el combate y le pregunta en lugar de decidir por esa persona; esa pausa se llama ventana.

Estos eventos abren una ventana, y los dos primeros proceden de cosas que ya declaraste:

- **Alguien se aleja.** Un movimiento que sale del alcance de un enemigo capaz de golpear se detiene en ese paso y le pregunta. Véase Golpes contra quien se aleja, más arriba.
- **Entre un turno y el siguiente.** Cuando termina un turno, se pregunta a cada oponente con `signaturePoints` que pueda pagar una de sus propias acciones `signature` si desea comprarla, antes de iniciar el siguiente turno. Es el único momento en el que se compran salvo que `combat.signatureAtTurnStart` indique lo contrario: una acción distintiva no aparece en el menú de turno de nadie, incluido el suyo.
- **Empieza el turno de un enemigo** (Capability API 1.805). Con `"combat": {"signatureAtTurnStart": true}`, también se pregunta a todos los que tengan `signaturePoints` al empezar el turno de un oponente, una vez que haya ocurrido lo que ese inicio activa (estados, salvaciones, reacciones) y antes de que el oponente actúe: un jefe que responde al héroe que está a punto de actuar, como hace la anticipación de una pelea genérica. Las acciones de una guarida mantienen su propia cuenta y no se ofrecen en ese momento. Si se omite, las acciones distintivas solo se compran entre turnos, como las acciones legendarias de 5e. Un conjunto de reglas que lo use necesita Capability API 1.805.
- **Alguien usa algo.** Antes de resolverlo, se pregunta a todos los del OTRO bando que tengan una entrada a la espera de ese momento, sea quien sea el objetivo, siempre que esa entrada alcance a quien lo usa. Una acción estándar y un enfrentamiento no abren ese momento.
- **Algo apunta a alguien.** Antes de resolverlo, se pregunta a todos los objetivos del OTRO bando que tengan una entrada a la espera de ese momento. Un amigo que te cura no es una amenaza a la que responder, así que una acción de un amigo no abre ninguna ventana.
- **Una tirada de ataque impacta a alguien.** Antes de su daño, se pregunta a quien recibió el impacto, si tiene una entrada a la espera de ese momento. Lo que elija cuenta para este ataque: consulta El momento después de un impacto, más abajo.
- **Algo ha dañado a alguien.** Después de resolverlo, se pregunta a todos los que hayan recibido daño y tengan una entrada a la espera de ESE momento, sea quien sea el causante. Recibir daño es un hecho sobre ti; una entrada dirigida de vuelta a quien lo causó sigue sin poder apuntar a un amigo.
- **Alguien cae.** Antes del daño y del derribo, para quien tenga una reacción que alcance a quien cae y permita su bando (Capability API 1.124).

- **Alguien empieza su turno.** Antes de que actúe, para una entrada que lo alcance en su bando objetivo (Capability API 1.131).
- **Se atrapa un proyectil.** Después del ataque, para quien redujo su daño a nada (Capability API 1.416).
- **Un ataque ha terminado.** Impacte o falle, para quien lo recibió (Capability API 1.422). [Reacciones](ruleset-mechanics.md#reactions) explica estos dos momentos.

Las ocho últimas son las que solicita una entrada de catálogo, o una acción propia de una criatura, al identificar el momento que espera. Cuando una acción abre tanto una ventana `used` como una `aimed`, primero se abre la ventana `used`. Si nadie anula la acción, a continuación se pregunta a los objetivos, y la acción se resuelve después de ambas ventanas. La ventana `hit` se abre después de cada tirada que impacta, y la ventana `harmed` se abre una vez terminada toda la acción. También detienen el combate algo preparado (Capability API 1.288) y, en `symbol-pool`, la elección de una persona de en qué gasta sus símbolos.

Todas las ventanas funcionan de la misma manera:

- **Nada más se mueve mientras está abierta.** El combatiente que está actuando espera, el turno no termina y no se abre ninguna otra ventana, aparte de las excepciones de [Todavía no](#not-yet). Una caída no llega al suelo hasta que termina el paso de la acción que la causó, y Engine pregunta después por las caídas posteriores.
- **Pregunta de uno en uno**, en orden de turno, una sola vez a cada uno. Pasar siempre es una respuesta y no cuesta nada. Si alguien consultado no tiene ninguna opción que pueda ejecutar, se omite en lugar de preguntarle.
- **El combate continúa exactamente donde se detuvo.** El movimiento continúa por las casillas restantes y gasta movimiento por cada casilla recorrida.
- **Responde quien interpreta a cada combatiente.** Tú respondes por tu propio miembro del grupo, con la opción y Pass en el menú. Quien interpreta a un oponente responde por él, y a un jefe que interpreta el Game Master se le pregunta mediante el Game Master, que también puede pasar.
- **Se guarda con el combate.** Una partida cerrada a mitad de un movimiento vuelve con las mismas personas pendientes de responder y las mismas casillas por recorrer.

No necesitas declarar nada adicional para los dos primeros eventos: un conjunto de reglas con `opportunity.budget` obtiene una, un bestiario con `signaturePoints` obtiene la otra, y uno sin ambos nunca las ve.

<a id="saying-which-moment-an-entry-waits-for"></a>

### Indicar qué momento espera una entrada

**Indicar qué momento espera una entrada.** Escribe `mechanics.reaction` como un objeto en lugar de `true`:

```json
"reaction": { "on": "aimed", "at": "source", "cancels": true }
```

- `on` es `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` o `attacked`, y es lo que coloca la entrada en el menú de esa ventana. Son los únicos ocho momentos que vigila Engine. Una entrada que todavía indique `"reaction": true` solo dice que no se ejecuta en un turno; eso no indica cuándo ofrecerla, así que no aparece en ningún menú.
- `at` es `source` (el valor predeterminado), `target` o `chosen`. `source` apunta a quien causó el momento, así que no se pide elegir un objetivo. `chosen` conserva los objetivos propios de la entrada y pide elegir uno. `target` apunta a la criatura de la que trata el momento. Una respuesta `falls` recae en los que caen elegidos.
- `cancels` impide por completo que suceda lo que retenía la ventana. Solo una entrada `used` o `aimed` puede indicarlo: un momento que ya ocurrió no puede cancelarse, y un impacto ya se ha tirado.
- `against` restringe lo que responde la entrada a cosas usadas desde ciertos catálogos: `"against": { "catalogs": ["spells"] }` responde a un conjuro y a nada más. Una acción sin entrada detrás (un arma de una lista, una acción propia de una criatura) no procede de ningún catálogo, así que nunca abre el momento para una entrada que nombra catálogos. También puede nombrar `entries` o `actions` (ambos más abajo) o `qualities` (consulta [Reacciones](ruleset-mechanics.md#reactions)). Omite `against` y la entrada responde a cualquier cosa.

Dale también un `budget`, o gastará el predeterminado de la lista. Una reacción casi siempre gasta un presupuesto propio, lo que impide que un combatiente use varias reacciones en un turno.

**El costo de la acción se gasta antes de preguntar a nadie.** Cancelar impide que la acción ocurra, pero no devuelve su costo: el presupuesto y los puntos de las reservas ya se gastaron. Un conjunto de reglas todavía no puede declarar una devolución.

Una contra se escribe así, y en un tablero solo responde a alguien dentro de su propio `range`:

```json
"mechanics": {
  "kind": "utility",
  "range": 8,
  "free": true,
  "cost": [{ "pool": "luck", "amount": 1 }],
  "reaction": { "on": "used", "cancels": true, "against": { "catalogs": ["knacks"] } }
}
```

**Una respuesta que solo llega hasta cierto nivel** (Capability API 1.116). Con `"upTo": "paid"`, una reacción `used` que anula solo detiene cosas pagadas al mismo nivel que la reacción o a uno inferior. `"above": { "check": <value>, "dc": 10 }` añade una prueba que puede detener algo de un nivel superior, contra `dc` más ese nivel. Por ejemplo, Counterspell de 5e detiene un conjuro del nivel de su espacio o inferior, y necesita una prueba de atributo de lanzamiento de conjuros contra 10 + el nivel del conjuro para los de nivel superior. Se lanza a nivel superior como cualquier conjuro:

```json
"reaction": {
  "on": "used",
  "cancels": true,
  "against": { "catalogs": ["spells"] },
  "upTo": "paid",
  "above": { "check": { "abilityModFromField": "spellcasting_ability" }, "dc": 10 }
}
```

El nivel de cualquier cosa pagada es el nivel de la reserva de la que salió: el `level` propio de una reserva, un valor que se lee de la ficha de quien la tiene, cuando indica uno (los espacios de pacto de 5e, lanzados al nivel de espacio del brujo) y, si no, su posición en su grupo, siendo 1 la primera reserva. Un conjuro del `spellcasting` de una criatura, o de un objeto cuyo `use` fija un `level`, cuenta con ese nivel. Cualquier otra cosa que no costó nada, o que salió de una reserva sin grupo, es de nivel 0, así que lo detiene cualquier respuesta de este tipo. La prueba son los propios dados del combate con los estados de quien responde que afectan a las pruebas; un combate `dice-pool` no tiene CD que alcanzar y rechaza `above`. Una criatura sin ficha escribe su prueba como `{ "const": n }`. Cuando una reacción intenta detener algo de un nivel superior, el registro muestra el nivel y la tirada, seguidos de la línea habitual si tiene éxito. Sin `above`, una acción de nivel superior no se detiene y el costo de la reacción sigue gastado.

**El momento después de un impacto.** Una entrada en `hit` es la forma de expresar Shield, una Parry y Uncanny Dodge. El ataque se retiene después de su tirada, y se pregunta a quien recibió el impacto antes de infligir ningún daño. Lo que elija cuenta para ese ataque: su tirada no se repite, sino que se vuelve a comprobar contra su defensa tal como esté ahora, así que un estado que suma a la defensa puede convertir el impacto en un fallo, y una cara natural que siempre impacta sigue impactando. Un estado que dura un ataque (`endsAfter: "attacked"`) aplicado como respuesta cubre este ataque, daño incluido, y se gasta con él, que es como se dice "reduce a la mitad el daño de ese ataque": `resist-all` durante un ataque.

```json
"mechanics": {
  "kind": "buff",
  "targets": "self",
  "budget": "reaction",
  "reaction": { "on": "hit" },
  "applies": [{ "condition": "shielded", "duration": { "rounds": 1, "at": "turn-start" } }]
}
```

El ataque continúa exactamente donde se retuvo: el resto de sus objetivos y, en una acción de criatura formada por otras acciones, el resto de sus partes. Cada tirada que impacta a alguien que tiene una respuesta así se retiene en su turno, y un combate guardado mientras la ventana está abierta vuelve igual. Un ataque hecho dentro de una ventana (una acción distintiva o una reacción) no se retiene, pero un golpe contra alguien que se aleja sí (Capability API 1.243). El registro muestra la tirada y contra qué se hizo cuando se abre la ventana y, si la respuesta cambió la defensa, si ahora falla. Los oponentes que interpreta Engine solo usan una reacción que aumenta la defensa cuando convierte el impacto en un fallo.

Un paquete que identifique un momento necesita Capability API 1.33, y uno que use `used` o `against` necesita 1.44. Uno que espera `hit` necesita 1.46.

<a id="answering-one-spell-or-only-some-blows"></a>

### Responder a un conjuro o solo a algunos golpes

**Responder a un conjuro por su nombre** (Capability API 1.117). `against` puede nombrar `entries` como `<catalog>/<entry>` junto a `catalogs`, y una coincidencia con cualquiera de los dos activa la reacción. `also` ofrece la misma reacción en hasta tres momentos más, cada uno con su propio `against`. El `noDamageFrom` de un estado impide todo el daño de las entradas enumeradas a quien tiene el estado mientras este dura, sea cual sea el tipo de daño. El Shield de 5e se usa cuando un ataque impacta y cuando se apunta Magic Missile a su lanzador, y bajo él Magic Missile no hace nada:

```json
"reaction": {
  "on": "hit",
  "also": [{ "on": "aimed", "against": { "entries": ["spells/magic-missile"] } }]
}
```

```json
{
  "condition": "shielded",
  "modifiers": [{ "to": "defense", "flat": 5 }],
  "noDamageFrom": ["spells/magic-missile"]
}
```

Solo el primer momento puede anular, así que una reacción que anula no tiene `also`. El catálogo que nombra una entrada tiene que ser uno que tenga el conjunto. Una entrada que no está en él nunca abre el momento. Un golpe que se evita así aparece en el registro como uno al que el objetivo es inmune.

**Responder solo a algunos golpes** (Capability API 1.118). Un momento `hit` puede indicar `"blow": "melee"` o `"blow": "ranged"`. Un golpe es cuerpo a cuerpo mientras su objetivo esté al alcance del arma, así que una daga lanzada desde lejos es a distancia y la misma daga usada junto a su objetivo es cuerpo a cuerpo. Un arma con alcance y sin distancia es siempre cuerpo a cuerpo, y una con distancia y sin alcance es siempre a distancia. En un combate sin tablero, un arma que tiene alcance se considera un arma cuerpo a cuerpo. `"seesSource": true`, en cualquier momento salvo `falls`, ofrece la reacción solo mientras quien la tiene puede ver a quien causó el momento. Esto requiere una línea de visión entre ellos en el tablero (sin tablero, todos ven a todos). Un combatiente que ha usado la acción estándar Hide no puede ser visto hasta el inicio de su siguiente turno o, con `combat.hiding`, durante el tiempo que indica [Ocultarse y buscar](ruleset-mechanics.md#hiding-and-searching). El Parry de 5e es ambas cosas:

```json
"reaction": { "on": "hit", "blow": "melee", "seesSource": true }
```

Ambas claves también pueden escribirse en un momento de `also`, y `blow` solo en uno `hit`, `aimed` o `attacked`.

<a id="falls-allies-targets-and-turn-starts"></a>

### Caídas, aliados, objetivos e inicios de turno

**Detener una caída** (Capability API 1.124). Una reacción a `falls`, también en `also`, responde a una criatura que cae de un saliente o a un volador obligado a bajar al suelo, antes de que la caída cause daño o la deje tumbada. Su distancia y su bando objetivo se comprueban respecto a quien cae, y su respuesta recae en esa criatura. Para Feather Fall, da a la entrada estas mecánicas y declara `feather_falling` en los estados vivos de la ficha:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 60,
  "budget": "reaction",
  "cost": [{ "pool": "slots_1", "amount": 1 }],
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

Su entrada de `combat.conditions` es `{ "condition": "feather_falling", "fallsSafely": true }`. Mientras dura, este estado impide el daño por caída y el estado tumbado que aplicaría una caída; no elimina un estado que causó la caída. Usa `targets: "self"` para una respuesta solo a la propia caída del lanzador. Una caída no tiene entrada de origen, así que su reacción no puede llevar `cancels`, `blow`, `seesSource` ni `against`. Una entrada de un solo objetivo pregunta por cada caída por separado. El estado solo afecta al aterrizaje. Engine no registra un descenso ralentizado.

**Responder por otra criatura** (Capability API 1.131). `for` es `self` de forma predeterminada; `ally` excluye a quien la tiene, mientras que `any` lo incluye. Ambos preguntan a quienes la tienen en el bando del objetivo dentro del `within` exigido, en la unidad de distancia del catálogo, y solo en `aimed` o `hit`. Estas claves también funcionan en cada momento de `also`. `seesSource` sigue exigiendo ver al atacante. Protection aplica `own-attacks-disadvantage` al origen antes de tirar los dados de ataque. Su duración `this-action` termina cuando la acción se resuelve o se anula. Sin una distancia explícita al origen, la respuesta de un tercero alcanza a ese origen; `within` mide la distancia hasta la criatura protegida. Declara `protected_attack` en la ficha y da ese efecto a su estado de combate:

```json
{
  "kind": "debuff",
  "targets": "enemy",
  "budget": "reaction",
  "reaction": { "on": "aimed", "for": "ally", "within": 5, "at": "source", "seesSource": true },
  "applies": [{ "condition": "protected_attack", "duration": "this-action" }]
}
```

**Poner la respuesta en el objetivo.** `at: "target"` se aplica a la criatura atacada, mientras que `source` sigue siendo el atacante. Shield Guardian representa a quien lleva el amuleto como un aliado a 5 o menos; `parrying` concede `+2` a la defensa. El impacto retenido vuelve a comprobar la defensa de ese aliado después de la respuesta:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 5,
  "budget": "reaction",
  "reaction": { "on": "hit", "for": "ally", "within": 5, "at": "target" },
  "applies": [{ "condition": "parrying", "duration": "this-action" }]
}
```

**Al inicio de un turno.** `on: "turn-start"` pregunta cuando una criatura del bando objetivo de la entrada empieza su turno dentro de su distancia, antes de que esa criatura actúe. Esa criatura es el `source`. Una entrada dañina responde al otro bando; una que ayuda, a su propio bando. No puede llevar `cancels`, `blow`, `against` ni `upTo`. La acción de criatura Unnerving Mask pide una salvación de Sabiduría; una duración de una ronda contada en los turnos de la criatura afectada dura todo este turno y expira al final (omite `of: "source"`):

```json
{
  "id": "unnerving_mask",
  "name": "Unnerving Mask",
  "range": 30,
  "budget": "reaction",
  "reaction": { "on": "turn-start", "at": "source", "seesSource": true },
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "negates" },
  "applies": [{ "condition": "frightened", "duration": { "rounds": 1 } }]
}
```

**Anular con una salvación.** `cancelSave: { save, dc }` requiere `cancels`; quien la tiene tira con sus modificadores de salvación habituales. Un éxito anula, un fallo deja que la acción original se resuelva, y ambos gastan la reacción. `against.actions` nombra de una a doce acciones de perfil, comparando el nombre completo sin distinguir mayúsculas de minúsculas (como máximo 80 caracteres cada uno). Rock Catching representa atrapar la roca anulando todo el ataque, incluido todo su daño, en vez de solo su daño contundente. Los IDs de salvación son los de tu conjunto (`dex` aquí; `dex_save` en el ejemplo de 5e incluido):

```json
{
  "on": "aimed",
  "cancels": true,
  "cancelSave": { "save": "dex", "dc": 10 },
  "against": { "actions": ["Rock"] }
}
```

**Detener a varios que caen.** Una entrada `falls` con un `targetCount` mayor que uno puede apuntar a todas las criaturas elegibles que caen por un mismo golpe o efecto, dentro de su distancia y en su bando objetivo. El menú y el director eligen de forma predeterminada a todos los elegibles hasta la cantidad, empezando por los más cercanos; el jugador puede cambiar la selección. Una caída posterior es un evento aparte. Feather Fall usa el mismo estado `fallsSafely` de antes:

```json
{
  "kind": "buff",
  "targets": "ally",
  "targetCount": 5,
  "range": 60,
  "budget": "reaction",
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

<a id="not-yet"></a>

## Todavía no

Engine no hace lo siguiente, así que tu conjunto de reglas no debe afirmar que sí. Si tus reglas necesitan alguna de estas cosas, o cualquier otra que Engine todavía no puede hacer, [abre una incidencia](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) en el repositorio de Marinara Engine y explica qué necesitan tus reglas.

- **El tablero es limitado.** Un volador sigue sin poder atravesar una casilla sólida, a ninguna altura, salvo que el `passesObjects` de un estado se lo permita. A una criatura solo la mueven su propio movimiento, el movimiento de una montura, un teletransporte, lo que la empuja (un enfrentamiento, una entrada, la acción de una criatura, una zona o un evento del tablero) y quien la arrastra o la lleva.
- **La tirada de un enfrentamiento no abre ninguna ventana.** No se puede reaccionar a la tirada, pero sí a una caída o un daño que cause.
- **Una entrada solo puede esperar ocho momentos**, `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` y `attacked` (véase Ventanas, más arriba). Una entrada solo puede solicitar estos momentos. Las demás ventanas, como alguien que se aleja y la pausa entre turnos, las abre el propio combate. No existe un momento para una tirada de salvación ni para una muerte.
- **Las ventanas rara vez se encadenan.** El combate tiene una sola ventana a la vez, así que casi nada de lo que se hace dentro de una ventana abre otra: el daño de una reacción no abre otra ventana, y un ataque hecho como reacción o acción distintiva no se retiene cuando impacta. Las excepciones son una entrada de catálogo usada como reacción, a la que el otro bando puede responder (así que una contra puede recibir a su vez una contra), un golpe contra alguien que se aleja, que se retiene cuando impacta, y un lanzamiento legendario, una acción de guarida o algo preparado, que abren ventanas como lo harían en un turno. Una caída a la que se puede responder y que se produce durante una ventana se retiene hasta que esta se cierra, y después se pregunta por ella cuando le toca.
- **Solo una tirada de ataque es un impacto.** Algo que hace daño sin una tirada de ataque (dardos que impactan automáticamente, un área contra la que todos hacen una salvación) no abre ningún momento `hit`.
- **Los modificadores de daño solo se aplican a los impactos de ataque.** Una reacción puede poner un modificador de daño a quien la tiene o reducir a la mitad el daño recibido con `resist-all`; los modificadores de daño nunca cambian un efecto que solo pide una salvación a menos que establezcan `alsoUnrolled`.
- **No se devuelve nada.** Lo que costó una acción cancelada queda gastado.
- **Los `modifiers` de un estado solo pueden cambiar estos valores:** defensa, tiradas de ataque, ataques contra su portador, salvaciones, la dificultad de las salvaciones que exige su portador, pruebas, pruebas para encontrar a su portador, velocidad, máximo de salud, daño infligido y daño recibido. La misma lista se aplica a los niveles y los efectos de los objetos. Los modificadores de daño solo cambian los impactos de ataque; solo se suman al daño basado en salvaciones o a los impactos automáticos cuando establecen `alsoUnrolled`. Las demás claves de un estado (consulta [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md)) cambian más cosas, como las puntuaciones de atributo y el tamaño.
- **Una criatura escrita con números simples no tiene contador de heridas.** En un conjunto de reglas cuya salud sea un contador, esa criatura sigue perdiendo puntos; dale una `sheet` y sus golpes marcarán casillas, mitigados primero por sus propios `resist`, `vulnerable` e `immune`.
- **Un efecto adicional se aplica automáticamente.** `on` tiene un único valor, `hit`, así que se aplica al primer impacto del período que cumpla los requisitos, sin preguntarte si quieres usarlo.
- **La iniciativa que mueven los ataques tiene límites.** Un golpe que gasta tira solo el número de iniciativa, así que ningún arma lo cambia, incluido el `floor` del arma. Solo la absorción del objetivo reduce un golpe que toma, y solo su dureza detiene uno que gasta. Un derrumbe termina tras un número fijo de turnos, por mucho que el número haya bajado del límite. Un ataque hecho en una ventana (un golpe contra alguien que se aleja, una reacción o un movimiento distintivo) usa el primer estilo.
- **Un oponente inventado no absorbe nada y no tiene dureza.** Una criatura que el Game Master inventa para un combate en números simples queda limitada a tu escala de amenaza, que no dice nada sobre absorción ni dureza, así que no tiene ninguna de las dos. Una escrita como `sheet` lee ambas de su ficha.
