# Game mode: combate

El combate de Game mode es de cuatro tipos: batallas **Turn-based** con menús, batallas **Tactical** en cuadrícula, batallas **Choose Your Action** (Elige tu acción), donde cada turno es una decisión importante, y batallas **Narrated** (Narradas), que el Game Master narra en la historia sin pantalla de batalla. En todos los tipos salvo Narrated, el Game Master (GM, la IA que dirige el juego) plantea la pelea y narra el resultado, pero Marinara resuelve cada acción con matemáticas de dados fijas, así que la IA nunca decide quién golpea.

<a id="which-combat-is-this"></a>

## ¿De qué combate se trata?

Marinara tiene tres tipos de combate, cada uno con su propia guía:

| Dónde peleas | Quién decide el resultado | Guía |
| --- | --- | --- |
| Un chat de Roleplay con el agente **Combat** | La pantalla de batalla del agente | [Encuentros de combate (Roleplay)](../roleplay/combat-encounters.md) |
| Una partida de Game mode con las reglas propias de Marinara (MRPG o Legacy) | Las matemáticas de dados de Marinara | Esta página |
| Una partida de Game mode con un conjunto de reglas que resuelve sus propias peleas, como 5e (SRD 5.1) | Las reglas del conjunto | [Peleas con un conjunto de reglas](fighting-on-a-ruleset.md) |

Un conjunto de reglas que usa su ficha de personaje en las batallas propias de Marinara conserva el combate de esta página. Consulta [Qué ocurre en las batallas](rulesets.md#what-happens-in-battles).

## Elegir un sistema de batalla

Eliges entre Turn-based, Tactical, Choose Your Action y Narrated con **Combat preference** (Preferencia de combate) en el paso **World** (Mundo) del asistente de configuración. Para cambiarlo más tarde, abre **Chat settings** (Ajustes del chat), expande **Combat style** (Estilo de combate) y elige un **Battle system** (Sistema de batalla). Un conjunto de reglas que resuelve sus propias peleas puede limitar las opciones. Choose Your Action se ofrece en una partida con clases MRPG sin conjunto de reglas y en una partida cuyo conjunto de reglas tenga reglas para este tipo de combate. En una batalla Narrated, escribes lo que hace tu personaje y el GM narra la pelea. Consulta [Batallas Choose Your Action](#choose-your-action-battles) y [Batallas Narrated](#narrated-battles).

## Iniciar un encuentro

Tú no inicias el combate por tu cuenta. El GM inicia una pelea cuando la historia lo pide, por ejemplo cuando provocas a un enemigo o caes en una emboscada. En una partida Turn-based o Tactical, se abre entonces una pantalla de batalla completa sobre la narración, construida a partir de lo que está ocurriendo en la historia: tu grupo, los enemigos, sus estadísticas y cualquier regla especial.

La pantalla muestra tu grupo en un lado y los enemigos en el otro. Cada luchador tiene una barra de salud (HP, puntos de vida) y, si usa habilidades, una barra de magia (MP, puntos de magia). La pantalla también muestra quién actúa a continuación y el número de ronda (**Round**).

La forma de decidir una pelea depende del sistema de personajes de la partida. Todas las partidas nuevas usan clases **MRPG**: cada luchador combate con las estadísticas, habilidades y equipo de su clase (consulta [Batallas en una partida MRPG](#battles-in-an-mrpg-game)). Una partida **Legacy**, creada antes de las clases MRPG, usa las reglas anteriores de Ataque y Defensa de [Referencia: partidas Legacy](#reference-legacy-games). Las pantallas y los botones de abajo son iguales para ambas.

<a id="interrupt-the-gm"></a>

Para intervenir mientras el GM escribe, consulta [Interrumpir al GM](getting-started.md#interrupt-the-gm).

## Jugar una batalla Turn-based

Una batalla Turn-based no tiene tablero. Participan todos los miembros del grupo. Tú eliges la acción de un personaje, el primer miembro vivo del grupo. Los demás compañeros actúan por su cuenta, salvo que hayas desactivado **Companions fight on their own** (Los acompañantes combaten por su cuenta) al configurar la partida o los hayas puesto en **Player** (Jugador) en **Party control and combat styles** (Control del grupo y estilos de combate).

En tu turno, elige una acción:

| Acción | Qué hace |
| --- | --- |
| **Attack** (Atacar) | Golpea a un enemigo con un ataque básico. |
| **Skills** (Habilidades) | Usa una habilidad especial. Las habilidades pueden costar MP. Algunas curan a un aliado, algunas golpean a un enemigo y algunas aplican un buff o un debuff. |
| **Special** (Especial) | Solo en partidas creadas antes de la versión 2.5.0. Escribe una acción libre con tus propias palabras y luego haz clic en **Ask GM** (Preguntar al GM), por ejemplo "Le lanzo arena de una patada a la lente agrietada del Ruin Guard". El GM decide qué pasa. |
| **Defend** (Defender) | Sube tu Defensa durante el resto de la ronda, así que recibes menos daño. |
| **Items** (Objetos) | Usa un objeto de tu bolsa. |
| **Flee** (Huir) | Abandona la pelea de inmediato. Siempre funciona y termina el combate al instante. |

Después de elegir, la ronda se resuelve. Los resultados aparecen como números de daño flotantes, barras de salud que cambian y líneas en **Combat log** (Registro de combate). Un cartel de **Victory!** aparece cuando ganas, y un cartel de **Defeat...** si tu grupo cae.

En una partida con un conjunto de reglas, **Items** hace lo que dice el conjunto para sus propios objetos: cuánto curan o dañan y qué estados añaden. Puedes usar un objeto con cargas mientras le queden usos. Si un objeto exige una prueba, Marinara tira primero la prueba, y si la prueba falla, el objeto se consume sin ningún efecto. Los objetos a los que el conjunto de reglas no da ningún uso no se ofrecen. El resto de los objetos hacen lo que el GM decidió al empezar la pelea, salvo que el conjunto de reglas desactive los objetos propios de Game mode.

## Narración de batalla

En una batalla Turn-based, **Registro de combate** describe cada ataque con una breve frase, por ejemplo: «Las astas de Xerneas brillan con un intenso resplandor plateado antes de que una ráfaga de energía golpee el costado de Houndoom». El daño, la curación y el acierto o fallo siempre los determina el juego y aparecen en negrita después de la frase. El modelo solo describe cómo se ve el ataque.

Primero aparece la línea simple y poco después la sustituye la narración. Marinara pide toda la ronda en una sola solicitud, no una por ataque. Las líneas vienen de la primera fuente disponible:

1. El modelo integrado, que funciona gratis en tu propia computadora. Consulta [Configurar el modelo integrado](../connections/local-model.md).
2. El modelo de la partida seleccionado en **Conexión de efectos de escena**.
3. Líneas que escribe Marinara sin costo.

El modelo que dirige al GM nunca se usa para narrar las batallas.

Para cambiar cuántos ataques se narran, abre **Ajustes del chat**, expande **Estilo de combate** y elige una opción de **Narración de combate**:

| Opción | Qué hace |
| --- | --- |
| **Cada golpe** | Narra cada ataque en prosa. Es la opción predeterminada. |
| **Momentos clave: críticos, derrotas y reacciones** | Solo pide al modelo los golpes críticos, las derrotas, las reacciones elementales y los golpes supereficaces. Los demás ataques usan las líneas de Marinara. |
| **Desactivada: registro de combate simple** | Muestra el registro de batalla simple. |

Las batallas Tactical con las reglas propias de Marinara no usan narración de batalla. Las peleas con un conjunto de reglas sí, con o sin campo de batalla.

## Jugar una batalla Tactical

El combate Tactical sitúa a tu grupo y a los enemigos en un campo de batalla en cuadrícula. Cada cuadro es una casilla, como **Plains** (Llanura) o **Forest** (Bosque).

1. Cuando es tu turno (aparece **Player phase**, o el nombre de una unidad seguido de "'s turn"), haz clic en tu unidad en la cuadrícula. Su alcance de movimiento se muestra en el tablero. En el orden de turnos en el que el grupo va primero, elige antes quién actúa debajo del tablero, por ejemplo **Begin Mira’s turn** (Iniciar el turno de Mira).
2. Haz clic en una casilla de destino y luego haz clic en **Confirm move** (Confirmar movimiento). Haz clic en **Reset move** (Restablecer movimiento) para elegir de nuevo.
3. Después de moverte, el tablero dice "Already moved — choose an action." (Ya te moviste: elige una acción). Elige **Attack**, **Skills**, **Item** (Objeto), **Defend** o **Wait** (Esperar). **Attack** solo aparece con un objetivo al alcance. **Flee** está arriba, junto a **End turn**, y te pide confirmación.
4. Con **Attack**, el tablero dice **Select a target** (Selecciona un objetivo). Haz clic en un enemigo. La previsión de ataque muestra el resultado esperado. Haz clic ahí en **Attack** (Atacar) para ejecutarlo. **← Back** (← Atrás) retrocede un paso.
5. Haz clic en **End turn** (Terminar turno) cuando acabes. En el orden de turnos en el que el grupo va primero, después se juega la **Enemy phase** (Fase enemiga).

Si el tablero muestra **Resolving…** (Resolviendo…), espera un momento. En las partidas creadas antes de la versión 2.5.0, **Restart** (Reiniciar) vuelve a empezar la batalla desde el principio en el mismo campo de batalla, después de que lo confirmes.

Quién actúa y cuándo depende de **Turn order** (Orden de turnos). Consulta [Orden de turnos](#turn-order). Los tableros y las reglas de terreno se explican en [Batallas Tactical y terreno](#tactical-battles-and-terrain).

<a id="choose-your-action-battles"></a>
## Batallas Choose Your Action

Una batalla Choose Your Action tiene una pantalla de batalla, pero no un tablero. En el turno de un personaje eliges una acción y a quién va dirigida, y ves las probabilidades antes de decidir. El juego tira los dados y dice qué ocurre. Va bien para historias donde una pelea consiste en unas pocas decisiones importantes y donde hablar es tan buena salida como ganar.

- **En una partida nueva**, elige **Choose Your Action** en **Combat preference**, en el paso **World** del asistente.
- **En una partida que ya juegas**, abre **Chat settings**, expande **Combat style** y pon **Battle system** en **Choose Your Action: pick each action, and the rules roll the dice** (Elige tu acción: elige cada acción y las reglas tiran los dados). El cambio se aplica a partir de la siguiente batalla.

En una partida sin conjunto de reglas, tu grupo pelea con las mismas clases, habilidades, estadísticas y equipo que en cualquier otra [batalla MRPG](#battles-in-an-mrpg-game). Estas partes son diferentes:

- **Esquivar y prepararse para el golpe.** Todos pueden adoptar una postura junto con un ataque. Esquivar hace que sea más difícil acertarte y cuesta estamina. Prepararse para el golpe permite que todos los ataques acierten, pero reduce su daño. La Velocidad y la Suerte mejoran la esquiva, y la Defensa y la Resistencia mejoran la preparación para el golpe.
- **Oportunidades.** El lugar puede ofrecer algo que aprovechar, como una lámpara que derribar o una cobertura que usar. Un enemigo puede tener un punto débil, que **Read the foe** (Estudiar al enemigo) descubre. Después de conocer el punto débil de un tipo de enemigo, lo ves desde el principio la próxima vez.
- **Hablar.** Puedes intentar hablar en cualquier turno. La mayoría de los enemigos solo ceden cuando les queda menos de la mitad de la salud, pero algunos escuchan antes. Un enemigo al que pagas para que se vaya da la mitad de experiencia y no deja ningún objeto.
- **Piedad.** Cuando los únicos enemigos que quedan se han rendido, decides si perdonarlos o acabar con ellos.
- **Objetos.** Las pociones, curas, bombas y otras cosas de tus bolsas que sirven en una pelea también están en la lista. Usar una consume tu acción y la quita de tus bolsas de inmediato.

La pelea se guarda después de cada paso, así que puedes recargar la página o volver más tarde. Cuando ganas, la experiencia y el botín van a las fichas y bolsas de tu grupo. Termine como termine, el GM continúa la historia a partir del resultado. Como en cualquier batalla MRPG, todos los miembros de tu grupo que siguen vivos empiezan la siguiente con la salud completa.

<a id="choose-your-action-with-a-ruleset"></a>
### Choose Your Action con un conjunto de reglas

Con un conjunto de reglas, el conjunto decide qué acciones hay, con qué puede responder un objetivo y qué dados se tiran. Tu grupo pelea con las cifras, armas y poderes de sus fichas de personaje. Estas partes dependen del conjunto de reglas:

- **Respuestas.** Cuando un enemigo te ataca, se te puede preguntar cómo respondes, por ejemplo con una esquiva o un contraataque.
- **Pagar por un resultado.** Después de una tirada, se te puede ofrecer una forma de cambiarla, como gastar suerte o aceptar un coste.
- **Daño.** Recibir una herida puede significar perder salud, marcar casillas, sufrir consecuencias duraderas o adquirir un estado. Un enemigo también puede ser un peligro que superas por etapas, sin salud alguna.
- **Ceder.** Algunos conjuntos de reglas permiten que tu grupo conceda la victoria bajo sus propias condiciones.

Todo lo que un personaje pierde, gasta o gana se anota en su ficha de inmediato. La munición es la excepción: la pelea lleva la cuenta de lo que se dispara y se quita de tus bolsas cuando termina. Los descansos y la curación propios del conjunto de reglas deciden qué se recupera y cuándo.

<a id="choose-your-action-in-a-multiplayer-room"></a>
### Choose Your Action en una sala multijugador

En una sala multijugador, una partida configurada con Choose Your Action juega sus peleas como batallas Narrated.

<a id="narrated-battles"></a>

## Batallas Narrated

Elige **Narrated** (Narrada) para escribir tu paso por una pelea en lugar de jugarla en una pantalla de batalla. El GM empieza y termina la pelea en la historia. Sigues escribiendo en el mismo cuadro de texto: di qué hace tu personaje, y el GM narra lo que ocurre y decide el resultado. Si tu partida tiene música, suena música de batalla durante la pelea.

- **En una partida nueva**, elige **Narrated** en **Combat preference**, en el paso **World** del asistente.
- **En una partida que ya juegas**, abre **Chat settings**, expande **Combat style** y pon **Battle system** en **Narrated: no battle screen, told in the story** (sin pantalla de batalla, el Game Master narra las peleas). El cambio se aplica a partir de la siguiente batalla.

Una batalla Narrated deja fuera todo lo que pertenece a la pantalla de batalla:

- **La pantalla.** No hay barras de vida, menú de acciones, tablero ni registro de combate.
- **Battle narration** (Narración de batalla) y **Turn order** (Orden de turnos). Los dos ajustes se ocultan mientras Narrated está elegido.
- **Recompensas.** Marinara no suelta botín ni da experiencia, así que los personajes con clases MRPG no suben de nivel con estas peleas. El GM sí puede dar objetos en la historia.

Si la música de batalla sigue sonando después de una pelea, el GM todavía no ha terminado la pelea. Escribe lo que termina la pelea, por ejemplo: "El último bandido huye y recuperamos el aliento".

### Batallas narradas con un conjunto de reglas

Si la partida usa un conjunto de reglas con reglas de combate, el GM sigue narrando la pelea, y Marinara hace los cálculos en los que el GM podría equivocarse:

- **El primer mensaje.** El mensaje que inicia la pelea nombra a los enemigos. Marinara relaciona a cada uno con una criatura del bestiario del conjunto de reglas. Un enemigo para el que el conjunto no tiene ninguna criatura combate con cifras adecuadas para el nivel de tu grupo.
- **Cada ronda.** A partir del segundo mensaje, Marinara elige lo que hace cada enemigo y tira todos los ataques, conjuros y salvaciones antes de que el GM escriba. Luego el GM narra la historia con esos resultados.
- **Ataques.** El mensaje muestra una tarjeta de dados por cada ataque o conjuro de tu grupo, con la tirada, el número que hay que superar y el daño. Cuando un enemigo hiere a un personaje, el mensaje indica lo que sacó el enemigo en su tirada.
- **Salud, recursos y estados.** Marinara anota las heridas, los recursos gastados, la munición usada y los estados en las fichas de personaje. También lleva la cuenta de la salud de cada enemigo.
- **Agonía.** Si el conjunto de reglas tiene salvaciones de muerte, Marinara las tira por un personaje al que no le quedan puntos de vida, una en cada respuesta.

El GM decide cuáles de las acciones de tus personajes usa la historia, así que un personaje puede hacer algo que no esperabas. Si una cifra de una ficha parece incorrecta, corrígela en la ficha. Si quieres elegir cada acción por tu cuenta, juega batallas con el sistema **Por turnos** o **Táctico**.

<a id="battles-in-an-mrpg-game"></a>

## Batallas en una partida MRPG

En una partida con clases MRPG, cada miembro del grupo combate con su clase activa: sus estadísticas, sus habilidades y el equipo de su ficha (consulta [Clases MRPG](mrpg-classes.md)). Cada oponente tiene una categoría: minion, standard, elite o boss. Un panel junto a la pelea muestra quién actúa a continuación, la clase, el nivel, la fila y los recursos de cada luchador y, al final, lo que ganó el grupo.

### Turnos, habilidades y recursos

- **Orden de turnos.** No hay tiradas de iniciativa. Los luchadores actúan en una línea temporal, y cada acción retrasa el turno siguiente del luchador. Cuanto mayor es la Speed del luchador, menor es el retraso, por lo que los luchadores rápidos actúan más a menudo.
- **Habilidades.** **Skills** enumera las habilidades de la clase activa y las habilidades que se llevan de otras clases, cada una con su costo y una estimación de lo que haría. Las habilidades mágicas cuestan **MP**, que no se regenera durante la pelea. Las demás habilidades cuestan **Stamina**, que se regenera un poco en cada turno.
- **Defender.** Aumenta la Defense en un 50% hasta el siguiente turno del luchador y restaura más Stamina.
- **Munición y elementos.** Un Marksman carga un tipo de munición y un Channeler canaliza un elemento desde el panel junto a la pelea. Cambiar la munición o el elemento es gratis. Si no eliges, la IA elige el mejor para el objetivo.

<a id="hitting-and-damage"></a>

### Golpes y daño

- La **probabilidad de acertar** aumenta con el Skill y la Luck del atacante y disminuye con el Speed y la Luck del objetivo. Nunca baja del 25%.
- Los **golpes críticos** dependen del Skill del atacante frente a la Luck del objetivo y causan el doble de daño.
- **Daño.** Un ataque con arma causa un daño igual a la Strength más la potencia del ataque, menos la Defense del objetivo. Un conjuro, o un golpe con un bastón, una varita o un foco, usa Magic contra Resistance en lugar de Strength contra Defense. La potencia aumenta un poco con el nivel, como lo haría con equipo mejor.
- **Tipos de daño.** Cada golpe tiene un tipo: cortante, perforante o contundente para las armas; un elemento (fuego, hielo, rayo, viento, madera, tierra, agua o metal); luz, oscuridad, veneno o magia pura (el daño que inflige un Channeler cuando deja de canalizar). Un enemigo puede ser débil ante un tipo de daño (50% más de daño), resistirlo (la mitad de daño), ser inmune a él o absorberlo. Cuando un golpe descubre una debilidad o resistencia, el juego la muestra en el enemigo, y el grupo la recuerda para todos los enemigos de ese tipo. Las debilidades elementales de los enemigos siguen el ciclo de cinco fases, en el que cada elemento vence al siguiente: la madera parte la tierra, la tierra contiene el agua, el agua apaga el fuego, el fuego funde el metal y el metal corta la madera.

<a id="rows"></a>

### Filas

Una batalla Turn-based tiene una fila delantera y una trasera en cada lado. Un golpe cuerpo a cuerpo causa la mitad de daño cuando el atacante o el objetivo están en la fila trasera, mientras que los ataques a distancia y los conjuros causan todo el daño a cualquiera de las filas. Cuando no queda nadie en la fila delantera de un bando, la fila trasera de ese bando pasa a ser su fila delantera. Cada clase tiene una fila predeterminada, y puedes cambiar la fila de un personaje en la pestaña **Status** (Estado) de su ficha. Las batallas Tactical no tienen filas: las posiciones del tablero deciden quién puede alcanzar a quién.

### Provocaciones, rendición y domesticación

- **Provoke.** El Provoke de un Sentinel hace que todos los enemigos ataquen al Sentinel durante 2 turnos. En un tablero, un enemigo que no pueda alcanzar al Sentinel se acerca todo lo posible y se prepara en su lugar.
- **Rendición.** Un enemigo inteligente que está perdiendo puede rendirse o huir. Cuando los únicos enemigos que quedan se han rendido, la pelea pregunta **Spare them** (Perdonarlos) o **Finish them** (Acabar con ellos). Con cualquiera de las dos opciones, el grupo recibe el botín y la experiencia de los enemigos. Un enemigo que lleva un tesoro y huye se lleva el tesoro.
- **Domesticación.** Un Tracker puede domesticar a una bestia salvaje que esté por debajo del 30% de HP. La bestia domesticada sale de la pelea y se convierte en compañero. Conservas al compañero aunque después pierdas la pelea.

### Después de la pelea

Cuando ganas una pelea, todos los que combatieron reciben experiencia (consulta [Niveles y experiencia](mrpg-classes.md#levels-and-experience)). La pantalla de victoria enumera el botín y la experiencia que obtuviste en la pelea, y el panel final muestra cada nivel ganado en su propia fila, indicando cuánto aumentaron el HP y el MP máximos, qué otras estadísticas aumentaron y qué ascensos están ahora disponibles. Si pierdes o huyes, no obtienes experiencia. Con **Permadeath** (Muerte permanente) activado, un miembro del grupo que esté caído cuando termine la pelea muere de forma permanente.

En una partida MRPG, la **Difficulty** (Dificultad) decide cuántos enemigos hay y lo fuertes que son, en vez de multiplicar su daño. En **Brutal**, los enemigos pueden estar varios niveles por encima del grupo.

## Mecánicas de jefe y botín

Los enemigos fuertes pueden tener mecánicas de jefe, reglas especiales que el GM escribe para esa pelea. Una mecánica se activa según un horario, por ejemplo cada pocas rondas, o cuando el jefe baja de un nivel de salud fijado. Una mecánica puede golpear a todo tu grupo, aplicar un buff al jefe o aplicar un efecto de estado. Cuando una se activa, **Combat log** la muestra para que puedas reaccionar.

En una partida MRPG, cada jefe también cambia una sola vez durante la pelea. Cuando su HP baja de la mitad, elimina sus estados alterados y cambia su forma de luchar. Un jefe rápido se vuelve más rápido pero tiene menos defensa, y un jefe con armadura se desprende de ella para ganar velocidad. Un jefe que usa ataques a distancia o conjuros dedica un turno a preparar un ataque contra todo el grupo, para que puedas defenderte o derrotar antes al jefe. Un jefe sanador levanta un escudo.

Cuando ganas, los enemigos sueltan botín, que va directamente a las bolsas del grupo. Los objetos tienen una rareza, que va de common a uncommon, rare, epic y legendary. Una dificultad más alta inclina los objetos que caen hacia los más raros y reparte un poco más de ellos. Una notificación indica lo que cayó, y al GM se le dice que el botín ya está en tus bolsas.

Los objetos que caen dependen de tu partida. En una partida cuyo conjunto de reglas tiene sus propias tablas de botín, los enemigos sueltan en su lugar los objetos del conjunto, y un conjunto que desactiva los objetos propios de Game mode suelta solo los objetos del conjunto.

## Quick-time events

El GM puede activar un Quick-time event (QTE) para momentos rápidos como esquivar o perseguir. Aparece un panel sobre la pantalla con una barra de cuenta atrás que se encoge, un aviso **React quickly!** (¡Reacciona rápido!) y un botón numerado por cada opción. Haz clic en la acción que quieras antes de que se acabe el tiempo para ganar un bono. Cuanto más rápido reacciones, mayor será el bono. Si se acaba el tiempo, recibes una penalización en su lugar. Un QTE no usa dados.

Para desactivar los QTE, si juegas con un lector de pantalla o sin límite de tiempo, desactiva **Quick time events** en el paso **Features** (Funciones) del asistente.

## Combate en el teléfono

En un teléfono, los botones de acción se fijan en la parte inferior de la pantalla. Los paneles que no caben pasan a un cajón que se desliza hacia arriba, con hasta cuatro pestañas: **Party** (Grupo: los miembros y su salud), **Mech** (las reglas especiales de la pelea, si las tiene), **Cues** (Indicaciones: las líneas de batalla que dicen los luchadores, si las hay) y **Log** (Registro: el registro ronda a ronda). Toca una pestaña para abrir su cajón. Toca fuera del cajón o su botón de cerrar para cerrarlo.

<a id="reference-legacy-games"></a>

## Referencia: partidas Legacy

Las reglas de esta sección son para partidas **Legacy** y para partidas cuyo conjunto de reglas usa su ficha de personaje en las batallas propias de Marinara. Una partida con clases **MRPG**, como todas las partidas nuevas, combate según las reglas de [Batallas en una partida MRPG](#battles-in-an-mrpg-game).

<a id="how-combat-math-works"></a>

### Cómo funcionan las matemáticas del combate

Cada ronda se decide con matemáticas de dados fijas, no con la IA. Esto hace que el combate sea justo y consistente. Un d20 es un dado de veinte caras (del 1 al 20). Para las batallas Tactical, consulta también [Orden de turnos](#turn-order) y [Visión, cobertura y altura](#sight-cover-and-height).

**Iniciativa.** Al comienzo de cada ronda, cada luchador tira un d20 y suma un bono basado en su Velocidad (la Velocidad dividida entre 5, redondeada hacia abajo). Los totales más altos actúan primero. Un luchador se salta la ronda si está congelado, aturdido o aprisionado, o si su Velocidad ha bajado a 0.

**Ataque y defensa.** Cuando un luchador ataca a otro:

1. El atacante tira un d20 y suma un bono de su estadística de Ataque.
2. El defensor tira un d20 y suma un bono de su estadística de Defensa.
3. Si el total del atacante es menor, el ataque falla.
4. Un golpe crítico ocurre con un 20 natural, o cuando el atacante supera al defensor por 10 o más.

**Daño.** En un golpe acertado, el daño base viene de la estadística de Ataque del atacante y crece con el nivel. Se suman dados d6 extra, y los luchadores de nivel más alto tiran más de ellos. Un golpe crítico multiplica el total por 1,5. Después, la Defensa del defensor bloquea de ese daño hasta el 40 por ciento de su propio valor.

<a id="difficulty-scaling"></a>

#### Escalado de dificultad

En una partida Legacy, a continuación el daño se escala según la **Difficulty** que fijas en el asistente de configuración. Después se aplican los modificadores del clima y de los efectos de estado. El multiplicador solo se aplica a los ataques de los enemigos, así que en una partida más difícil los enemigos golpean más fuerte mientras el daño de tu grupo sigue igual.

| Dificultad | Multiplicador de daño enemigo |
| --- | --- |
| Casual | 0.6 |
| Normal | 1.0 |
| Hard | 1.3 |
| Brutal | 1.6 |

Estos multiplicadores pertenecen a las reglas propias de Marinara. Un conjunto de reglas aporta su propia política de dificultad.

### Efectos de estado y reacciones elementales

Una partida MRPG tiene sus propios tipos de daño (consulta [Golpes y daño](#hitting-and-damage)), y los efectos de sus habilidades, como Poisoned, Asleep o Slowed, se describen en cada habilidad.

Un efecto de estado es un cambio temporal en el Ataque, la Defensa, la Velocidad o el HP de un luchador. Los buffs ayudan y los debuffs perjudican. Un estado dura un número fijo de rondas y luego desaparece. Los efectos de tipo veneno drenan HP cada ronda y los de tipo regeneración lo restauran. Congelado, aturdido y aprisionado hacen que el luchador se salte su turno.

Algunos ataques y habilidades llevan un elemento. El primer elemento que golpea a un objetivo deja un aura, un rastro persistente. Un elemento distinto que golpee al mismo objetivo activa una reacción elemental, que añade daño extra y, a menudo, un efecto de estado. Entre las reacciones están Melt, Shatter, Overload, Superconduct, Toxic Blaze, Purification, Eclipse y Electrotoxin. Ocurren automáticamente, y no tienes que activarlas.

#### Elementos

Una partida Legacy usa los seis elementos clásicos: fuego, hielo, rayo, veneno, sagrado y sombra.

La lluvia y las tormentas en terreno abierto debilitan el fuego y refuerzan el rayo. En un combate táctico, un elemento golpea más fuerte contra uno al que vence y más débil contra uno que lo vence.

## Referencia: batallas tácticas

<a id="tactical-battles-and-terrain"></a>

### Batallas tácticas y terreno

<a id="battlefield-scenes"></a>

No hay ajustes del campo de batalla que completar al crear una partida. Cada pelea recibe su propio tablero, generado a partir de una semilla nueva y de la descripción breve del GM para la escena. El GM proporciona el entorno, la formación y una descripción breve del terreno, que puede pedir áreas de terreno y barreras cerca del centro o de un borde. Marinara crea las casillas y las posiciones iniciales exactas, distribuidas según el tipo de lugar donde ocurre la pelea: un bosque tiene árboles entre los que esconderse, una mazmorra tiene paredes y pasillos, una ciudad tiene calles. El campo de batalla aceptado se guarda, por lo que recargar restaura ese tablero.

Marinara comprueba la descripción y la distribución. Conserva el terreno solicitado sin dejar de garantizar que el encuentro sea accesible.

Si las restricciones no encajan entre sí, la batalla informa del problema. Entonces **Use generated terrain** (Usar terreno generado) empieza sin los elementos de terreno rechazados. Marinara nunca elimina los elementos de terreno solicitados sin avisarte.

| Terreno | Caminar | Defensa y evasión |
| --- | --- | --- |
| Llanura | Cuesta 1 punto de movimiento | Sin bonificación |
| Bosque | Cuesta 2 puntos de movimiento | +1 de defensa, +15 puntos porcentuales de evasión |
| Ruinas | Cuesta 1 punto de movimiento | +1 de defensa, +10 puntos porcentuales de evasión |
| Montaña, agua, muro | Bloquea el movimiento a pie | Sin bonificación |

Las unidades con una capacidad establecida de vuelo o teletransporte se mueven de otra manera:

- **Caminar** sigue casillas de suelo accesibles. Las unidades enemigas bloquean el paso, y las unidades no pueden terminar en una casilla ocupada.
- **Volar** cruza terreno y unidades a un punto de movimiento por casilla, incluidos los bosques. Una unidad voladora puede mantenerse sobre una casilla que de otro modo estaría bloqueada, pero no puede terminar sobre otra unidad.
- **El teletransporte** ignora el terreno y las unidades intermedias. El destino debe estar dentro del alcance de movimiento, desocupado y ser transitable a pie. No puede terminar dentro de un muro, sobre una montaña ni sobre agua sin apoyo.

Ambos modos especiales usan la capacidad de movimiento actual y la distancia en línea recta (no en diagonal) entre casillas. Conservan las bonificaciones de defensa y evasión del terreno de destino e ignoran la altura. No se modelan la altitud de un volador, los techos, los costes específicos de hechizos ni los requisitos de visión específicos de hechizos. Las invocaciones todavía no forman parte del combate propio de Marinara.

<a id="turn-order"></a>

### Orden de turnos

Una batalla Tactical reparte los turnos de una de dos formas:

- **One at a time, by initiative** (Uno a uno, por iniciativa): cada unidad recibe un puesto en un orden tirado, y solo puede actuar la unidad a la que le toca. El tablero muestra el orden.
- **Your whole party, then the enemies** (Todo tu grupo y luego los enemigos): cada unidad del grupo puede actuar y luego se juega la fase enemiga. Las partidas VN usan este modo.

Para cambiarlo, abre **Chat settings**, expande **Combat style** y elige un **Turn order**. Aparece mientras el **Battle system** es Tactical, salvo que el conjunto de reglas de la partida resuelva sus propias peleas. El cambio se aplica a partir de la siguiente batalla. Una batalla en curso conserva su orden.

<a id="sight-cover-and-height"></a>

### Visión, cobertura y altura

- **Visión.** Los muros y las montañas bloquean la visión. Una unidad solo puede atacar, usar una habilidad o usar un objeto sobre un objetivo que puede ver.
- **Cobertura.** Algo entre el atacante y el objetivo protege al objetivo. Una casilla de bosque o de ruinas en medio, o un muro o una montaña que tapa parte de la vista, da media cobertura. Un muro o una montaña que tapa la mayor parte de la vista da cobertura de tres cuartos. La media cobertura resta 15 puntos porcentuales a la probabilidad de acierto, y la de tres cuartos resta 30. La bonificación de la casilla del propio objetivo y su cobertura no se suman. Solo se aplica la mayor de las dos.
- **Altura. ** En un tablero con montañas, una montaña tiene dos niveles de altura y el terreno que la rodea tiene un nivel de altura. Subir un nivel caminando cuesta un punto de movimiento más, y bajar no cuesta nada. Un escalón de dos niveles o más es un acantilado, que nadie puede subir ni bajar caminando. El terreno elevado también bloquea la visión entre dos casillas más bajas. Atacar hacia abajo desde un terreno elevado suma 10 a la probabilidad de acierto, un ataque a distancia desde un terreno elevado llega una casilla más lejos, y una cobertura baja, como un bosque, no oculta a un objetivo visto desde arriba.

## Guías relacionadas

- [Game mode: peleas con un conjunto de reglas](fighting-on-a-ruleset.md)
- [Game mode: dados y pruebas de habilidad](dice-and-skill-checks.md)
- [Game mode: grupo y NPC](party-and-npcs.md)
- [Game mode: primeros pasos](getting-started.md)
- [Encuentros de combate (Roleplay)](../roleplay/combat-encounters.md)
