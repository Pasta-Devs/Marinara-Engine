# Game mode: clases MRPG

Todas las partidas nuevas usan clases **MRPG** (Marinara RPG), incluidas las creadas a partir de una Experience. Cada miembro del grupo tiene una clase, sube de nivel con las peleas que gana el grupo y desbloquea clases nuevas a medida que crece. Esta página es la guía del jugador: cómo elegir una clase, qué significan las estadísticas, cómo funcionan los niveles y los ascensos, y la ficha de personaje.

Dos tipos de partida no usan clases MRPG:

- **Partidas Legacy.** Las partidas creadas antes de que existieran las clases MRPG conservan sus fichas **Legacy** hasta que decidas migrarlas. Consulta [Migrar una partida Legacy a MRPG](#move-a-legacy-game-to-mrpg).
- **Partidas con un conjunto de reglas.** Una partida que usa un conjunto de reglas, como 5e (SRD 5.1), utiliza las fichas propias del conjunto de reglas. Consulta [Jugar con un conjunto de reglas](rulesets.md).

Para saber cómo se desarrolla una pelea con clases MRPG, consulta [Batallas en una partida MRPG](combat.md#battles-in-an-mrpg-game).

<a id="how-it-works"></a>

## Cómo funciona

- Cada personaje se entrena en dos de los ocho **árboles**: un **árbol principal** que eliges y un **árbol hermano** que abre su temperamento.
- Empieza la partida en la clase base de su árbol principal, en el nivel 1.
- Ganar peleas da experiencia. Las estadísticas de un personaje proceden de su **clase activa** y aumentan a medida que esa clase gana niveles.
- En el nivel de clase 10, una clase puede ascender a una clase avanzada, y en el nivel de clase 20, a una clase maestra. Los niveles terminan en el 30.
- Fuera de las batallas, un personaje puede cambiar a cualquier clase que haya desbloqueado y llevar hasta cuatro habilidades de otras clases en las que se haya entrenado.

<a id="the-eight-trees"></a>

## Los ocho árboles

| Árbol | Fila | Cómo combate | Árbol hermano para estos temperamentos |
| --- | --- | --- | --- |
| **Blade** | Delantera | Luchadores con armas que se enfrentan al enemigo de frente. | Reckless |
| **Guard** | Delantera | Portadores de escudos que reciben los golpes destinados a sus aliados y obligan al enemigo a atacarlos. | Protective, Honourable |
| **Scout** | Delantera | Oportunistas rápidos que atacan, esquivan y roban. | Opportunistic, Cowardly |
| **Marksman** | Trasera | Arqueros que cambian de munición según el objetivo. | Patient, Cautious |
| **Channeler** | Trasera | Magos de fuego, hielo, rayo, viento, madera, tierra, agua y metal. | Arrogant, Methodical |
| **Hexer** | Trasera | Lanzadores de maldiciones que debilitan a los enemigos y drenan su HP. | Cruel |
| **Mender** | Trasera | Sanadores que mantienen al grupo con vida y curan sus estados alterados. | Supportive |
| **Herald** | Trasera | Líderes de batalla que dan órdenes y cantan canciones que fortalecen al grupo. | Coordinated, Disciplined |

Un grupo con una mezcla de árboles obtiene mejores resultados. Los golpes cuerpo a cuerpo contra la fila trasera causan la mitad de daño, por lo que los árboles de la fila trasera dependen de los personajes de la fila delantera para que los protejan (consulta [Filas](combat.md#rows)).

<a id="classes-in-each-tree"></a>

### Clases de cada árbol

Cada árbol tiene siete clases. La clase base asciende en el nivel de clase 10 a una de dos clases avanzadas, y cada una de ellas asciende en el nivel de clase 20 a su clase maestra. Una tercera línea, en la última columna, solo está disponible para un personaje **Pure**: uno cuyo temperamento apunta a su propio árbol principal, por lo que no tiene árbol hermano y se entrena solo en ese árbol.

| Árbol | Clase base | Avanzada (10) → Maestra (20) | Solo Pure |
| --- | --- | --- | --- |
| Blade | Blade | Duelist → Headsman; Bloodsworn → Cleaver | Weaponmaster → Paragon of Arms |
| Guard | Guard | Sentinel → Stonewall; Warden → Elder Warden | Aegis → Bulwark |
| Scout | Scout | Rogue → Phantom; Skirmisher → Harrier | Shade → Shroud |
| Marksman | Marksman | Sharpshooter → Farshot; Tracker → Huntsmaster | Artillerist → Siegebreaker |
| Channeler | Channeler | Elementalist → Stormcaller; Rune Scholar → Runelord | Astral Adept → Starweaver |
| Hexer | Hexer | Witch → Carrion Lord; Dreamcaller → Dreamweaver | Nullifier → Void Sovereign |
| Mender | Mender | Cleric → Saint; Apothecary → Panacean | Lifebinder → Lightbearer |
| Herald | Herald | Cantor → Maestro; Field Captain → Marshal | Standard-Bearer → Lodestar |

La pestaña **Classes** (Clases) de la ficha de personaje describe cada clase y enumera sus habilidades junto con el nivel de clase en el que se aprende cada una.

<a id="choose-a-characters-trees"></a>

## Elegir los árboles de un personaje

**Árbol principal.** Elígelo antes de la partida, en el bloque **MRPG** de la sección **Game stats** (Estadísticas de juego) de un personaje o una persona de la biblioteca (consulta [Elecciones MRPG en una tarjeta](../characters/colors-and-stats.md#mrpg-picks-on-a-card)). Si lo dejas en **Auto**, Marinara elige el árbol a partir de la descripción del personaje y, dentro de una partida, también de su clase y sus habilidades. Un personaje cuya tarjeta no nombre ningún árbol empieza como Blade. Hasta que un personaje gane su primera experiencia, también puedes cambiarlo dentro de la partida, en la pestaña **Classes** de su ficha, bajo **Main tree** (Árbol principal).

**Estadísticas fuertes y débiles.** La misma sección de la tarjeta permite elegir hasta dos estadísticas en las que el personaje es **Strong in** (Fuerte en) y una en la que es **Weak in** (Débil en). Cada partida vuelve a generar al azar las tasas de crecimiento ocultas de cada personaje, y estas elecciones hacen que el resultado favorezca o desfavorezca esas estadísticas. No fijan los valores de ninguna estadística.

**Árbol hermano.** Cuando la partida crea la tarjeta de juego de un personaje, el Game Master evalúa su temperamento (cómo se comporta en una pelea) a partir de su Description y personalidad. Ese temperamento abre el árbol hermano de la tabla anterior. Si quieres un árbol hermano concreto, escribe la Description teniendo esto en cuenta. La ficha muestra el temperamento junto al árbol hermano, por ejemplo "from Cautious". La historia puede cambiar más adelante el temperamento de un personaje, pero su árbol hermano sigue siendo aquel con el que empezó.

Un personaje cuyo temperamento abre su propio árbol principal, como un Reckless Blade, es **Pure**: se entrena en un solo árbol y puede usar las clases de ese árbol exclusivas para Pure.

<a id="what-the-stats-mean"></a>

## Qué significan las estadísticas

| Estadística | Qué hace |
| --- | --- |
| **HP** | Salud. Un personaje que llega a 0 queda derribado. La barra de HP de una pelea es mayor que la estadística y crece con el nivel. |
| **Strength** (Str) | Daño con armas. También aumenta Stamina. |
| **Magic** (Mag) | Daño de los conjuros y de los bastones, las varitas y los focos, y la potencia de la sanación. También determina MP. |
| **Skill** (Skl) | Precisión y golpes críticos. |
| **Speed** (Spd) | La frecuencia con la que actúa el personaje y lo bien que esquiva. También aumenta Stamina. |
| **Defense** (Def) | Reduce el daño de las armas y otros ataques físicos. |
| **Resistance** (Res) | Reduce el daño de la magia. |
| **Luck** (Lck) | Un poco de precisión y esquiva, y protección frente a los golpes críticos. |

Dos recursos pagan las habilidades:

- **MP** paga la magia. Es 8 más el doble de Magic y no se regenera durante una pelea.
- **Stamina** (ST) paga todo lo demás. Es 10 más Strength más la mitad de Speed, y una parte se regenera en cada turno, más aún en un turno dedicado a defender.

Las mismas estadísticas se usan para las pruebas de habilidad fuera de las batallas. Consulta [Pruebas de habilidad](#skill-checks).

<a id="levels-and-experience"></a>

## Niveles y experiencia

**Experiencia.** Cuando el grupo gana una pelea, recibe experiencia por cada enemigo que derrotó, incluidos los que se rindieron o huyeron. La mitad se reparte por igual entre todos los que combatieron, y la otra mitad según lo que hizo cada uno: daño, sanación y apoyo. Los enemigos por debajo del nivel de un personaje dan menos experiencia y los que están por encima dan más. Un personaje por debajo del nivel medio del grupo gana un 50% más. No recibes experiencia de una pelea que pierdes o de la que huyes, ni de una [batalla Narrated](combat.md#narrated-battles).

**Nivel de personaje.** Cada 100 puntos de experiencia se gana un nivel, hasta el 30. El panel final de la pantalla de batalla muestra la experiencia, cada nivel ganado y las estadísticas que aumentaron.

**Nivel de clase.** La clase activa gana la misma experiencia para su propio nivel de clase. Una clase entrenada por debajo de la mitad del nivel del personaje gana el doble, por lo que una clase que se empieza tarde se pone al día. Las estadísticas de un personaje proceden de su clase activa en el nivel de esa clase: cada nivel de clase genera una subida para cada estadística según el crecimiento de la clase y las aptitudes ocultas del personaje, y al menos dos estadísticas aumentan cada vez.

Esto significa que un personaje que cambia a una clase nueva tiene las estadísticas de un personaje de nivel 1 en esa clase. Entrena una clase nueva cuando las peleas sean lo bastante fáciles y vuelve a tu clase más fuerte cuando la necesites.

**Ascenso.** Cuando una clase llega al nivel de clase 10, se abren sus clases avanzadas; en el nivel de clase 20, se abre su clase maestra. El panel final dice **A promotion is open** (Hay un ascenso disponible). Asciende desde la pestaña **Classes** con **Promote to** (Ascender a) y el nombre de la clase. La clase ascendida empieza en el nivel de clase de su clase madre, añade un bono de estadísticas una sola vez y llena cualquier espacio libre para llevar habilidades con las habilidades activas de las clases de las que procede.

Las tasas de crecimiento están ocultas. Con **Debug** (Depuración) activado, la pestaña **Status** (Estado) muestra la probabilidad exacta de que aumente cada estadística.

<a id="switch-classes-and-carry-skills"></a>

## Cambiar de clase y llevar habilidades

Las clases se cambian fuera de las batallas, en la pestaña **Classes**. Elige una clase para ver sus habilidades y cuáles perderías al cambiar, y luego selecciona **Take up** (Empezar) para una clase que aún no se haya entrenado o **Switch to** (Cambiar a) para una entrenada anteriormente, en el nivel de clase que alcanzó.

Un personaje solo usa las habilidades de su clase activa, además de hasta cuatro habilidades **llevadas** de otras clases en las que se haya entrenado. Elígelas en la pestaña **Skills** (Habilidades), bajo **Carry from other classes** (Llevar de otras clases). Una habilidad llevada usa las estadísticas propias del personaje. Algunas habilidades pertenecen a un árbol entero, como Cover de Guard, y todas las clases de ese árbol las conservan sin ocupar un espacio. Cuando un cambio haría que perdieras una habilidad que has estado usando, la ficha te avisa primero para que puedas llevarla.

<a id="the-character-sheet"></a>

## La ficha de personaje

Abre la ficha de un miembro del grupo desde **Character profiles**. Tiene cuatro pestañas:

- **Status**: el nivel, la experiencia, la clase activa, las estadísticas con los bonos del equipo incluidos y el HP, el MP y la Stamina con los que empieza una pelea. **Row** (Fila) determina si está en la fila delantera o trasera en las batallas Turn-based; cada clase tiene una fila predeterminada.
- **Classes**: los dos árboles y todas sus clases, con lo que está abierto, lo que requiere cada clase y los ascensos.
- **Skills**: las habilidades de la clase activa y las que se llevan de otras clases, con sus costos.
- **Gear** (Equipo): un espacio para **Weapon** (Arma), uno para **Armour** (Armadura) y dos para **Accessory** (Accesorio), que se llenan con lo que lleva el grupo y puede usar la clase. Cada pieza muestra sus estadísticas antes de que la equipes. Un personaje con un espacio de arma o armadura vacío combate con el objeto estándar de su clase para su nivel. Cuando la historia le da al grupo un arma, una armadura o un accesorio cuyo nombre dice lo que es (por ejemplo, "Rusty Longsword" o "Ring of Strength"), se convierte en la pieza MRPG correspondiente al nivel del grupo y conserva su nombre de la historia. Para que otro objeto de la historia se pueda equipar, añade la pieza MRPG con su nombre exacto en **Inventory** (Inventario) y cámbiale el nombre. En la lista de espacios, una pieza renombrada muestra su nombre MRPG con el nuevo nombre entre paréntesis. Cada ambientación da nombres diferentes a las mismas piezas (el "Hare Charm" de fantasía es el "Hare Mod" de ciencia ficción), y una pieza añadida con el nombre de otra ambientación se guarda con el nombre que tiene en esta partida.

El arma decide qué estadísticas usa un ataque: un bastón, una varita o un foco ataca con Magic contra Resistance, y cualquier otra arma, con Strength contra Defense.

**Compañeros domesticados.** Un Tracker puede domesticar a una bestia salvaje debilitada durante una pelea. Se une a sus compañeros, que se muestran en la pestaña **Status**, hasta un máximo de ocho. Mientras esté activa una clase Tracker o Huntsmaster, el compañero activo aumenta la estadística del personaje que corresponde a la estadística más fuerte del compañero. Las bestias de nivel superior y de élite la aumentan más. Si ya tienes ocho compañeros, libera a uno para quedarte con uno nuevo. Puedes cambiar al compañero activo fuera de las batallas.

**Muerte permanente.** Con **Permadeath** (Muerte permanente) activado —una opción de configuración del paso **World** (Mundo) del asistente, desactivada de forma predeterminada—, un miembro del grupo que cae en una pelea y no se salva antes de que termine la pelea muere de forma permanente. Si está desactivado, quienes cayeron vuelven a levantarse después de la pelea.

<a id="skill-checks"></a>

## Pruebas de habilidad

Las pruebas fuera de las batallas usan las estadísticas MRPG del personaje, las que le da su clase activa. Cada habilidad se basa en una estadística. Por ejemplo, Stealth usa Speed y Persuasion usa Luck. Consulta [Dados y pruebas de habilidad](dice-and-skill-checks.md#how-the-result-is-decided) para ver la lista completa y el bono que da cada estadística.

<a id="new-party-members-and-shared-games"></a>

## Miembros nuevos del grupo y partidas compartidas

**Alguien que se une a una partida ya empezada.** Un compañero que se une después de que haya empezado la partida entra con el nivel que le da el Game Master. La mayoría empieza con un nivel bajo, y un luchador experimentado puede empezar cerca del nivel del grupo. El Game Master también puede dar a un recién llegado con talento un crecimiento más rápido en algunas estadísticas para que se ponga al día, o mejores estadísticas desde el principio si ya es competente. Si el Game Master no fija un nivel, el recién llegado empieza en el nivel 1.

**Invitados en una partida compartida.** Las partidas compartidas están desactivadas salvo que quien administra el servidor active el modo multijugador. Consulta [Multijugador](../settings/multiplayer.md). Cada invitado crea su propio personaje cuando se une a la sala: un nombre, una descripción, un **concepto de personaje** para el Game Master y las mismas elecciones de **Game mode** que tiene una tarjeta (árbol inicial, estadísticas fuertes y estadística débil). Elegir una de tus personas rellena estos campos con sus datos. Usa el concepto para decirle al Game Master quién es tu personaje y cómo te gustaría que entrara en la historia. El Game Master integra al personaje en la historia y elige su árbol hermano.

- **Una partida nueva.** Todos, tanto el anfitrión como los invitados, empiezan en el nivel 1.
- **Una partida ya empezada.** El Game Master también decide el nivel inicial, el crecimiento y las estadísticas del invitado, como con cualquier recién llegado.
- **Un invitado que regresa.** El personaje de un invitado permanece en la partida cuando se va, con su nivel, su equipo y sus bestias domesticadas. Mientras su jugador no está, el personaje no participa en las peleas, no gana experiencia y se queda fuera de las escenas. Cuando el invitado vuelve, juega con el mismo personaje y el nivel con el que se fue.

Las pruebas de habilidad de cada jugador leen las estadísticas de su propio personaje.

<a id="move-a-legacy-game-to-mrpg"></a>

## Migrar una partida Legacy a MRPG

Una partida Legacy conserva sus fichas Legacy todo el tiempo que quieras. Para migrar la partida a clases MRPG, abre **Journal** (Diario) y, en la pestaña **Timeline** (Línea de tiempo), busca la tarjeta **MRPG classes** (Clases MRPG). Selecciona **Upgrade** (Actualizar).

La tarjeta muestra lo siguiente para cada miembro del grupo:

- **Class** (Clase). El árbol en el que empieza, rellenado a partir de la elección de su tarjeta de la biblioteca o, en su defecto, de su clase Legacy. Puedes cambiarlo.
- **Sister tree** (Árbol hermano). El árbol que abre su temperamento. Un personaje que todavía no tenga temperamento recibe uno que se deduce de su Description al actualizar.
- **Gear** (Equipo). Cada arma y pieza de armadura Legacy que lleva, y la pieza MRPG en la que se convertiría. Desmarca la casilla de un objeto para dejar ese objeto tal como está.

Cuando confirmas con **Upgrade the party** (Actualizar el grupo):

- Cada miembro del grupo empieza en el nivel 10, el nivel máximo de su clase inicial, con las estadísticas de cada nivel generadas como al subir de nivel. Su primer ascenso está disponible de inmediato.
- La clase de su tarjeta se convierte en su clase MRPG. Su clase y sus habilidades Legacy pasan a una nota **Before the upgrade** (Antes de la actualización) de la tarjeta, para que la historia pueda seguir usándolas. Sus estadísticas Legacy también permanecen en la tarjeta, pero las pruebas y las peleas dejan de usarlas.
- Cada arma o pieza de armadura aceptada se convierte en su pieza MRPG y conserva su nombre, y el personaje la lleva puesta si su clase puede hacerlo.

> **Advertencia:** La actualización es unidireccional. Una partida que haya migrado a clases MRPG no puede volver a las fichas Legacy.

La actualización no se ofrece durante una pelea. Termina primero la pelea. Una partida que usa un conjunto de reglas no se puede actualizar: conserva las fichas de su conjunto de reglas.

<a id="related-guides"></a>

## Guías relacionadas

- [Game mode: combate](combat.md)
- [Game mode: grupo y NPC](party-and-npcs.md)
- [Game mode: dados y pruebas de habilidad](dice-and-skill-checks.md)
- [Colores del personaje y Estadísticas de Roleplay](../characters/colors-and-stats.md)
