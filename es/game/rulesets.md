# Game Mode: jugar con un conjunto de reglas

Un conjunto de reglas explica a Marinara cómo funciona un sistema de mesa: qué dados tira una prueba, qué contiene la ficha de personaje, qué recursos se gastan, qué recupera un descanso y, en algunos conjuntos de reglas, cómo se resuelve una pelea completa. Esta guía explica cómo obtener o crear un conjunto de reglas y usar sus pruebas y fichas, en Game Mode y en Roleplay. Una partida sin conjunto de reglas usa las reglas propias de Marinara, descritas en las demás guías de Game Mode.

Para jugar un chat de Roleplay con un conjunto de reglas, consulta [Roleplay: jugar con un conjunto de reglas](../roleplay/rulesets.md).

<a id="get-a-ruleset"></a>

## Obtener un conjunto de reglas

Para instalar un conjunto de reglas oficial, como 5e (SRD 5.1):

1. Abre el panel **Agents** (Agentes) desde el icono de destellos.
2. Selecciona **Agent Organizer** (Organizador de agentes).
3. Busca el conjunto de reglas. Los conjuntos de reglas están marcados con **Rules** (Reglas).
4. Selecciona **Install** (Instalar).

Después, empieza una partida nueva y elígelo (consulta más abajo). Los conjuntos de reglas vienen de tres lugares:

- Los conjuntos de reglas **oficiales** se instalan como se indica arriba.
- Los conjuntos de reglas **de la comunidad** se importan desde un archivo o desde el repositorio de GitHub de quien los creó. Se organizan según su origen, como `local/ember-roads` o `alice/v20`.
- **Tus propios** conjuntos de reglas se crean con el [creador de conjuntos de reglas](#make-your-own-ruleset).

Cualquiera de estos también funciona en un chat de Roleplay. Consulta [Roleplay: jugar con un conjunto de reglas](../roleplay/rulesets.md).

Importarlos usa el mismo interruptor **Allow custom Agent imports** (Permitir importaciones de agentes personalizados) que los agentes importados (**Settings → Advanced → Danger Zone**, Configuración → Avanzado → Zona de peligro). Mientras está desactivado, los conjuntos de reglas importados se dejan fuera de las partidas nuevas, y las partidas que ya usan uno siguen funcionando. Una partida con un conjunto de reglas importado conserva la versión con la que se creó. Cuando se importa una versión más nueva, el **Journal** (Diario) muestra **Update this game** (Actualizar esta partida), que pasa la partida a esa versión. Una partida no puede volver a una versión anterior.

### Importar un archivo de conjunto de reglas

Antes de empezar: activa **Allow custom Agent imports**.

1. Abre el panel **Agents** y elige **Import agents** (Importar agentes), el icono de descarga en la parte superior del panel.
2. Selecciona **Game Mode ruleset** (Conjunto de reglas de Game Mode) y elige el archivo `.json` o `.ruleset.json` del conjunto de reglas.
3. Lee la revisión y elige **Import** (Importar).

El conjunto de reglas aparece en la sección **Rules** del panel y en la opción **Rules** del asistente de configuración. Para más detalles, como importar una versión modificada, consulta [Probar tu conjunto de reglas](../extending/writing-rulesets.md#try-your-ruleset). Para escribir un archivo de conjunto de reglas a mano, consulta [Escribir conjuntos de reglas de Game Mode](../extending/writing-rulesets.md).

El texto propio de un conjunto de reglas, como los nombres de las habilidades, los conjuros y el texto para el Game Master (GM), sigue el idioma elegido en **Settings** (Configuración). Un conjunto de reglas oficial descarga solo la traducción de ese idioma, obtiene una nueva cuando cambias de idioma y recurre al inglés para un idioma que no tiene. Un conjunto de reglas importado desde un archivo conserva solo la traducción del idioma que tenías al importarlo. Para cambiarlo, importa el archivo de nuevo.

## Elegir un conjunto de reglas para una partida

**Rules** aparece en el paso **World** (Mundo) del asistente solo cuando hay al menos un conjunto de reglas instalado, y solo para una partida nueva. Es independiente de **Combat Preference** (Preferencia de combate): **Rules** define cómo funcionan las pruebas y las fichas, y **Combat Preference** define cómo se muestran las batallas.

1. En el asistente de configuración, abre el paso **World**.
2. En **Rules**, conserva **Marinara's own rules** (Las reglas propias de Marinara: las pruebas d20 integradas y la ficha de seis atributos), o elige un conjunto de reglas como **5e (SRD 5.1)**.
3. Lee el resumen. Enumera lo que cubre el conjunto de reglas y una línea sobre las batallas (consulta [Qué ocurre en las batallas](#what-happens-in-battles)).
4. Opcional: activa las **layers** (capas; consulta más abajo).
5. En el paso **Party** (Grupo), comprueba quién **Has a sheet** (Tiene ficha) y quién **Starts on a blank sheet** (Empieza con una ficha vacía). Una ficha son los números del personaje para este conjunto de reglas, como las puntuaciones y los puntos de vida. Una ficha vacía usa los valores predeterminados del conjunto de reglas. Puedes rellenarla más tarde.

El conjunto de reglas se fija al crear la partida. No puedes cambiarlo ni añadir uno más tarde.

Las **Layers** son variantes con nombre de un conjunto de reglas, como Low magic o Hard winter. Se muestran como interruptores debajo del conjunto de reglas, con una breve descripción de cada una. Una capa puede:

- endurecer las dificultades,
- limitar una opción de la ficha,
- ocultar algunas entradas ya hechas del selector del editor de fichas,
- cambiar lo que venden las tiendas y los tesoros que se sueltan,
- darle al GM instrucciones adicionales, también para el mundo que construye.

Algunas capas son incompatibles entre sí, y el asistente desactiva las que no puedes combinar. Las capas quedan fijadas cuando empieza la partida. Una ficha que ya usa algo que una capa retira lo conserva.

Una ficha se añade en **Stats** (Estadísticas), en el editor de personajes o de personas (consulta [Fichas de conjuntos de reglas](../characters/colors-and-stats.md#ruleset-sheets)). La partida copia cada ficha cuando genera el mundo, y nada de lo que cambias en la partida vuelve al personaje o a la persona. Un miembro sin ficha recibe una vacía con todos los valores en el predeterminado del conjunto de reglas. La generación del mundo nunca inventa puntuaciones.

Un archivo de configuración compartido registra su conjunto de reglas. Si importas uno y no tienes ese conjunto de reglas, o tienes una versión más antigua, el asistente muestra qué conjunto de reglas usó el archivo y la partida usa las reglas propias de Marinara, salvo que lo instales y lo elijas.

<a id="what-happens-in-battles"></a>

## Qué ocurre en las batallas

Lo que hace un conjunto de reglas en una pelea depende de cómo se haya escrito. La línea del asistente debajo del conjunto de reglas indica qué fila se aplica.

| El conjunto de reglas | Batallas |
| --- | --- |
| Resuelve sus propias peleas, como 5e (SRD 5.1) | Se libran con las reglas propias del conjunto de reglas, en su propia pantalla de batalla. Consulta [Peleas con un conjunto de reglas](fighting-on-a-ruleset.md). |
| Usa su ficha de personaje en las batallas de Marinara | El combate propio de Marinara, usando la salud, los espacios de conjuro y las capacidades de la ficha (consulta más abajo). |
| No tiene reglas de batalla | El combate propio de Marinara, exactamente como sin conjunto de reglas. Consulta [Combate](combat.md). |

Con **Combat Preference** (Preferencia de combate) en **Narrated** (Narrada), nada de esto se aplica: el GM narra las batallas en la historia. Consulta [Batallas Narrated](combat.md#narrated-battles).

Cuando un conjunto de reglas usa su ficha de personaje en el combate de Marinara, el combate usa la ficha así:

- Cada miembro del grupo empieza la pelea con la reserva de recursos y los espacios de conjuro que el conjunto de reglas haya configurado para las batallas, tal como los tiene en su ficha en ese momento.
- Las capacidades elegidas de los catálogos del conjunto de reglas pasan a ser habilidades cuando el combate de Marinara puede usarlas. Se omite una entrada que solo describe algo fuera del combate, una reacción o una cuyo costo no se pueda pagar en una batalla de Marinara.
- Los puntos de vida se transfieren como proporción del máximo, no como el número de la ficha. Un personaje a media salud empieza con media barra de salud en la pantalla de batalla, así que un personaje con 9 de salud en la ficha nunca entra en una pelea en la que un golpe causa 12 de daño.
- Cuando termina la pelea, la salud perdida o recuperada se devuelve de la misma forma, y los espacios y recursos gastados se escriben de vuelta tal cual.

El resto no cambia. El cálculo de los dados sigue siendo el de Marinara (consulta [Cómo funciona el cálculo del combate](combat.md#how-combat-math-works)), y no se aplican las tiradas de ataque, las tiradas de salvación ni la concentración del sistema de mesa. Si sales de una pelea borrando el mensaje en el que empezó, no se guarda ningún cambio en la ficha.

<a id="checks-on-a-ruleset"></a>

## Pruebas con un conjunto de reglas

El GM pide pruebas como en cualquier partida (consulta [Pruebas de habilidad](dice-and-skill-checks.md#skill-checks)), pero el conjunto de reglas decide cómo se tiran.

- El GM solo nombra la habilidad o la salvación y fija una dificultad. Recibe la escala de dificultad del conjunto de reglas, no la integrada. Una dificultad puede llegar tan lejos como esa escala, incluso más allá del 1 a 40 de las reglas propias de Marinara. Una vía sigue limitada a 1 a 40: la resolución de emergencia que tira una prueba que un turno guardado aún tiene pendiente.
- Marinara tira los dados del conjunto de reglas y suma el modificador de la **ficha del conjunto de reglas** del personaje: el modificador de atributo cuando la habilidad o la salvación nombra un atributo, la bonificación por nivel de entrenamiento (un múltiplo de una bonificación de competencia, un número fijo o ambos) y cualquier bonificación adicional de la ficha. No se usan las bonificaciones de habilidad ni los atributos integrados.
- Los resultados siguen al conjunto de reglas. En 5e (SRD 5.1), un 20 o un 1 natural no tiene ningún efecto especial en las pruebas ni en las salvaciones, así que un 20 natural que no alcanza la dificultad falla.
- Si falta el paquete del conjunto de reglas o es más antiguo que aquel con el que se creó la partida, las pruebas se guardan sin números y quedan pendientes. Nunca se tiran con las reglas de otro sistema.

Marinara no se fía de los números que escribe el GM. Una etiqueta que parece terminada se vuelve a tirar y se sustituye cuando su modificador no es el de la ficha, cuando tiró una cantidad o un tamaño de dados distintos de los del conjunto de reglas, cuando el dado que contó no es el que conserva su modo de tirada o cuando afirma un resultado natural que el conjunto de reglas no tiene.

### Lo que el GM puede añadir a una prueba

| El GM escribe | Efecto |
| --- | --- |
| `who="Name"` | La prueba usa la ficha de ese miembro del grupo. Sin él, la prueba es del jugador. Un miembro sin ficha tira con una vacía. Un nombre que no coincide con nadie, o que comparten dos miembros, tira sin modificador. Si un miembro comparte el nombre de tu propio personaje, ese nombre sigue refiriéndose a ti. Marinara nunca usa la ficha de otro personaje. |
| `with="Ability"` | Tira la habilidad o la salvación con un atributo distinto. Solo cuenta un atributo que declare el conjunto de reglas. Cualquier otro se ignora. |
| `difficulty="Hard"` | Nombra un escalón de la escala en lugar de un número. Marinara tira contra el número de ese escalón, y la prueba guardada muestra el número. Un nombre desconocido se ignora. |
| Marcadores de tirada | Pueden nombrar los atributos, las habilidades y las salvaciones del conjunto de reglas, y `PROF` para la bonificación de competencia cuando el conjunto de reglas la tiene. |

Un dado que tiraste tú antes de la prueba solo se usa cuando el conjunto de reglas tira un único d20. Un conjunto de reglas que tira otros dados, como 2d6 o una reserva, lo ignora.

### Efectos de la ficha en una tirada

- **Amuletos que cambian una tirada.** El GM nombra el amuleto en la prueba, y Marinara cobra su coste, aplica su efecto y tira. Un amuleto que no has elegido, o que no puedes pagar, no hace nada y no cuesta nada.
- **Gastar un recurso para mejorar una tirada.** El GM indica el gasto en la prueba. Marinara descuenta los puntos, añade la bonificación que se compró con ellos y tira. Si la reserva no tiene suficientes puntos, no se gasta nada. El registro muestra lo que realmente se pagó. El conjunto de reglas fija cuánto puede comprar una prueba: un número fijo, un número de tu ficha o tantos como dados tenga la prueba.
- **Modificadores automáticos de la ficha.** Si el conjunto de reglas indica que un número de la ficha se aplica a ciertas tiradas, como una mochila pesada en cada tirada de Brawn, Marinara lo suma a cada prueba a la que se aplica, y la tarjeta de dados indica lo que añadió la ficha.
- **Habilidades sin entrenamiento.** Un conjunto de reglas puede hacer que una prueba sin entrenamiento cueste dados o puntos, sea un escalón más difícil o sea imposible. Una prueba que no puedes intentar no se tira, y la narración lo dice. Tu ficha no muestra ningún número para esa habilidad hasta que la entrenas.
- **Heridas.** Si el conjunto de reglas tiene un contador de heridas y dice que su penalización se aplica a las tiradas, estar herido hace más difícil cada prueba. En un conjunto de reglas de reservas, quita esa cantidad de dados de la reserva, sin bajar nunca de la reserva más pequeña que permite el conjunto de reglas (algunos permiten que no quede ninguno). En un conjunto de reglas que suma los dados, es una penalización fija. La prueba indica cuánto se aplicó. Consulta [La ficha del conjunto](#the-ruleset-sheet).

El GM también mantiene al día en la ficha los recursos, estados y descansos de cada personaje, y Marinara rechaza un cambio que la ficha no permite.

### Conjuntos de reglas que tiran una reserva de dados

Algunos sistemas cuentan los dados que obtuvieron éxitos en lugar de sumar una bonificación. El número de la ficha es cuántos dados tiras, y cuentas los que salen lo bastante altos.

- **El número de la ficha indica cuántos dados se tiran.** Un atributo de 3 y un oficio que vale 2 tiran cinco dados. La ficha muestra "5 dice" en lugar de "+5".
- **La dificultad es un número de éxitos.** Un trabajo difícil pide tres éxitos, no un total de 15. La escala del conjunto de reglas indica cuántos necesita cada escalón.
- **Marinara tira y cuenta.** El conjunto de reglas decide qué caras cuentan, si una cara alta tira otro dado o cuenta doble, si las caras bajas cancelan éxitos y qué cuenta como pifia o como éxito excepcional. La tarjeta de dados muestra todos los dados, con los que alcanzaron el objetivo destacados, y compara los éxitos con el número necesario. Una reserva grande ocupa más filas. La tarjeta no muestra la suma de los dados, porque una prueba de reserva no los suma.
- **El GM puede ajustar una prueba**, si el conjunto de reglas lo permite: un objetivo por dado más difícil o más fácil, dados añadidos o quitados por las circunstancias, y una cara más baja a partir de la cual los dados se vuelven a tirar o cuentan doble. Cada ajuste se mantiene dentro del rango del conjunto de reglas. Un escalón de la escala puede llevar su propio objetivo por dado. La tarjeta de dados indica cuándo una prueba usó una cara distinta de la habitual del conjunto de reglas.
- **Los dados se pueden volver a tirar**, si el conjunto de reglas tiene una regla para ello. El GM la nombra en la prueba, y los dados que salieron bajos se vuelven a tirar, una vez o hasta que salgan más altos. También puedes gastar un recurso para volver a tirar. Solo se aplica una regla de repetición por tirada. Si se aplican dos reglas, Marinara usa la que repite más dados.
- **Se pueden tirar dos atributos juntos**, si el conjunto de reglas lo indica: dos puntuaciones se tiran como una sola reserva.
- **Una prueba exitosa también puede incluir una pifia.** Algunos conjuntos de reglas cuentan una pifia cuando la mitad de los dados o más muestran caras bajas. En ese caso, una prueba que aun así obtuvo suficientes éxitos conserva su resultado, y la tarjeta añade que algo salió mal. Sin ningún éxito, es un fallo crítico.
- **El GM nunca aporta los números.** Un resultado de reserva escrito en la narración se sustituye por la tirada propia de Marinara. No se aplican la ventaja ni un dado tirado de antemano.
- **Dejar que el Game Master vea un dado de cada tamaño no se aplica.** Los dados que se le muestran al GM son de veinte caras. Una prueba de reserva se tira a ciegas y se narra como cualquier tirada a ciegas.

### Otras formas en que un conjunto de reglas puede tirar

Marinara sigue tirando los dados, y la tarjeta de dados sigue al conjunto de reglas:

- **Quedarse con los dados más altos.** Tira varios dados y lee el más alto, los dos más altos o los tres más altos.
- **Tirar contra tu ficha.** Saca un resultado igual o inferior a un número de tu ficha, como un porcentaje de habilidad.
- **Dados con sus propias caras.** Las caras pueden valer algo distinto de su número, como menos, blanco y más, o llevar símbolos como éxito, ventaja y sus opuestos.
- **Resultados por franjas.** Una prueba puede caer en una franja, como un éxito crítico o un éxito con un coste, en lugar de un simple acierto o fallo. La tarjeta nombra la franja y el GM la narra.
- **Unas pocas pruebas tiradas de otra forma.** Un conjunto de reglas puede tirar la mayoría de las pruebas de una forma y nombrar unas pocas que se tiran de forma distinta.

<a id="the-ruleset-sheet"></a>

## La ficha del conjunto

En una partida con un conjunto de reglas, cada hoja de personaje empieza con un bloque **Ruleset sheet** (Ficha del conjunto de reglas). Su estructura procede del conjunto de reglas, así que una ficha de 5e y la de otro sistema se ven distintas. Una partida sin conjunto de reglas no tiene este bloque. Consulta también [Perfiles de personajes](party-and-npcs.md#character-profiles).

| Parte | Cómo funciona |
| --- | --- |
| **Resources** (Recursos) | Los puntos de vida, los espacios de conjuro o un recurso de clase muestran lo que queda del máximo. Usa los botones de menos y más, o escribe un número. Un recurso con un margen temporal también muestra **Temp**. |
| **Tracks** (Contadores) | Como el agotamiento. Puedes subir y bajar cada contador dentro de su rango. |
| **Notes** (Notas) | Cuadros de texto cortos, como aquello en lo que se concentra un personaje. |
| **Conditions** (Condiciones) | Las condiciones que el personaje tiene ahora. Busca otra en el cuadro de búsqueda para añadirla y selecciona la X de una para quitarla. |
| **States** (Estados) | Una forma o una postura: un solo valor de una lista cada vez. Un estado puede cambiar los números que lo siguen, como los dados que se añaden a las tiradas, y un descanso puede restablecerlo. |
| **Botones de descanso** | Aplican uno de los descansos del conjunto de reglas. El conjunto de reglas define lo que recupera un descanso. También puede devolver las cargas de los objetos, como las de una varita, y la línea bajo los botones indica lo que se recuperó. En 5e (SRD 5.1), un descanso largo recupera los puntos de vida y los espacios de conjuro y devuelve la mitad de los dados de golpe, con un mínimo de uno. |
| Resumen de la construcción | Los modificadores de atributo, las habilidades y salvaciones entrenadas y los valores que elige el conjunto de reglas, como la clase de armadura. |

Los **Wound tracks** (Contadores de heridas) son una fila de casillas en vez de un número, para sistemas que marcan heridas en vez de contar puntos de vida. Cada casilla indica un grado de herida y muestra la penalización que ese grado aplica a tus tiradas.

1. Si el conjunto de reglas tiene más de un tipo de daño, elige primero el tipo.
2. Haz clic en **Mark** (Marcar) o **Borrar una marca**. También puedes hacer clic en la siguiente casilla vacía para añadir una marca, o en la última casilla marcada para quitar una. Las demás casillas no responden a los clics.

Una marca más grave ocupa la casilla superior y desplaza hacia abajo las más leves. La línea bajo el contador muestra qué penalización se aplica actualmente y el daño que no haya cabido en él. Algunos conjuntos de reglas numeran las casillas en lugar de nombrarlas, y el número de casillas puede ser igual a una de tus puntuaciones. Algunos conjuntos de reglas ponen cada marca en la casilla específica a la que se dirige el daño. Con estos conjuntos de reglas, puedes hacer clic en cualquier casilla libre, **Borrar una marca** quita la marca más leve de la casilla más alta, y un contador lleno rechaza otra marca en lugar de agravar una antigua. Un conjunto de reglas puede añadir casillas a partir de una lista de tu ficha, y hacer que un descanso o una curación borre solo un tipo de daño.

### Cómo cambia el GM la ficha

El GM mantiene la ficha al día mientras narra. Cuando un personaje gasta un recurso, recibe daño, se cura, gana o pierde una condición, cambia de estado o descansa, el GM registra el cambio y Marinara lo comprueba con la ficha. Un cambio imposible, como lanzar un conjuro sin espacios libres, se rechaza. No cambia nada, y un aviso te lo indica.

Cuando un personaje usa algo elegido de los catálogos del conjunto de reglas, como un conjuro o un rasgo de clase, el GM lo nombra y Marinara paga el precio completo: lo que el conjunto de reglas dice que cuesta, más un uso de cada contador que venía con ello. Un conjuro que cuesta un espacio se paga con el nivel de espacio que indica el conjunto de reglas, y el GM puede pedir uno superior. Marinara nunca sube por su cuenta a un espacio superior. Si alguna parte del precio no se puede pagar, se rechaza todo y no se gasta nada. Si algo no cuesta nada, como un truco, el GM solo lo narra.

Algunos números de la ficha pertenecen al conjunto de reglas: un recurso de clase cuyo máximo sigue a tu nivel, o unos usos que siguen a una puntuación de atributo, los fija el conjunto de reglas y se mantienen correctos cuando editas la ficha. Un conjunto de reglas también puede calcular un número a partir del valor actual de un recurso o de un contador, dar un número para cada valor de un estado, sumar una columna de una lista (como el peso del equipo que llevas) o limitar una habilidad a un número así, de modo que una habilidad puede reducirse mientras un recurso está bajo. La ficha de la partida muestra estos valores actuales, y una prueba o un combate usa el valor de ese momento. El editor de fichas de una tarjeta de personaje no está conectado a una partida, así que muestra los valores tal como están al inicio del juego.

Los valores vivos pertenecen al mensaje en el que ocurrieron. Si cambias a otra versión de un turno con un swipe (respuesta alternativa), o lo regeneras, la ficha vuelve a como estaba antes de ese turno, así que nada se gasta dos veces.

<a id="edit-the-ruleset-sheet"></a>

### Editar la ficha del conjunto

Cambia la construcción en sí, por ejemplo tras subir de nivel.

1. Abre la ficha del personaje y haz clic en **Edit ruleset sheet** (Editar ficha del conjunto de reglas).
2. Cambia las puntuaciones, los campos, las listas como los conjuros y el entrenamiento en habilidades y salvaciones. Los valores calculados se actualizan mientras escribes. Cuando el conjunto de reglas tiene un constructor paso a paso, elige **Guided** (Guiado) para que te guíe por cada elección (puntuaciones, habilidades, equipo inicial), o **All fields** (Todos los campos) para verlo todo a la vez.
3. Haz clic en **Save sheet** (Guardar ficha).

Es el mismo editor que el de la tarjeta de personaje. Se pueden añadir filas desde los catálogos del conjunto de reglas, las celdas que mantiene el conjunto de reglas se muestran pero no se pueden editar, y una lista cuyo texto del conjunto de reglas ha cambiado ofrece **Review** (Revisar). Guardar cambia solo la copia de esta partida. Una partida nunca cambia la ficha guardada en el personaje o la persona.

El botón separado **Edit card** (Editar tarjeta) edita la hoja general (clase, habilidades, fortalezas) y no toca la ficha del conjunto de reglas. Consulta [Editar una ficha a mano](party-and-npcs.md#edit-a-sheet-by-hand).

Si no funcionó y el paquete del conjunto de reglas se eliminó o es más antiguo que aquel con el que se creó la partida, el bloque muestra un aviso en su lugar. Las pruebas no se pueden tirar hasta que se vuelva a instalar el paquete.

## La ficha del grupo y los relojes de progreso

Algunos conjuntos de reglas llevan una ficha para todo el grupo, como una tripulación o una compañía. Aparece en la pantalla del juego cerca del mapa, con el nombre que le da el conjunto de reglas. Haz clic en el nombre para abrirla. El GM la mantiene al día igual que la ficha de cada personaje y, donde el conjunto de reglas lo permite, tú también puedes editarla. Si otra persona guardó la ficha del grupo mientras editabas, ves su versión. **Save** (Guardar) la reemplaza por la tuya y **Cancel** (Cancelar) conserva la suya.

Un conjunto de reglas también puede usar **Progress clocks** (Relojes de progreso): círculos divididos en segmentos que el GM va llenando a medida que algo aumenta, como una alarma que se extiende. Aparecen cerca del mapa, cada uno con cuántos segmentos están llenos, y muestran **Done** (Completado) cuando están llenos.

<a id="make-your-own-ruleset"></a>

## Crear tu propio conjunto de reglas

El creador de conjuntos de reglas hace un conjunto pequeño a partir de un formulario: cómo se tiran las pruebas, qué contiene la ficha y qué se le indica al narrador o al GM. Úsalo para un sistema que Marinara no tenga. Un conjunto de reglas que crees funciona como uno instalado, en Roleplay y en Game Mode: aparece en la opción **Rules** del asistente de configuración para las partidas nuevas.

El creador se abre desde la sección **Chat Settings → Ruleset** (Ajustes del chat → Conjunto de reglas) de un chat de Roleplay. Las salas multijugador no tienen esta sección.

Antes de empezar: activa **Allow custom Agent imports** (**Settings → Advanced → Danger Zone**), porque el creador guarda el conjunto de reglas de la misma forma que una importación.

1. Abre un chat de Roleplay, luego **Chat Settings → Ruleset**, y haz clic en **New ruleset…** (Nuevo conjunto de reglas…).
2. Escribe un **Name** (Nombre).
3. En **Dice** (Dados), elige cómo se tiran las pruebas (consulta la tabla de abajo). Al elegir uno se rellenan los atributos, las reservas y los contadores iniciales, que puedes cambiar.
4. Cambia **Difficulties** (Dificultades), **Stats** (Atributos), **Skills** (Habilidades) y el resto del formulario. La mayoría de las secciones tienen una breve explicación bajo su título.
5. Haz clic en **Create ruleset** (Crear conjunto de reglas).

Marinara guarda el conjunto de reglas. En un chat sin conjunto de reglas, además activa el nuevo. Un chat que ya tiene un conjunto de reglas lo conserva junto con sus fichas; para cambiar, elige el nuevo conjunto de reglas en la lista.

Si un conjunto de reglas instalado ya tira de la forma que elegiste, la sección **Dice** lo nombra. Cada conjunto de reglas añade una ficha separada a cada personaje, así que, para mantener una sola ficha por personaje, juega o edita ese conjunto de reglas en lugar de crear otro.

| Dados | Cómo se tira una prueba |
| --- | --- |
| **d20 + modifier** (d20 + modificador) | Un d20 más el atributo y la habilidad, contra un número de dificultad. |
| **2d6 bands** (Franjas de 2d6) | 2d6 más el atributo: 10 o más es un acierto fuerte, de 7 a 9 un acierto débil y 6 o menos un fallo. |
| **Dice pool** (Reserva de dados) | Un dado por cada punto de atributo y de habilidad. Cuenta cada dado que alcanza el número objetivo. Eliges d6 o d10 y el objetivo. |
| **Highest d6** (d6 más alto) | Un d6 por punto, quedándote con el más alto: 6 es un éxito completo, 4 o 5 uno parcial, y dos 6 un crítico. |
| **Percentile** (Percentil) | Un d100. La prueba tiene éxito con un resultado igual o inferior al número de la habilidad. |
| **Hope and Fear** (Esperanza y Miedo) | Dos d12 más el atributo. El dado más alto indica si el resultado llega con Esperanza o con Miedo. |
| **No dice** (Sin dados) | No se tira nada. El atributo y la habilidad se suman y se comparan con la dificultad. |

<a id="change-a-ruleset-you-made"></a>

### Cambiar un conjunto de reglas que creaste

1. Activa el conjunto de reglas para un chat de Roleplay.
2. En **Chat Settings → Ruleset**, haz clic en **Edit ruleset** (Editar conjunto de reglas).
3. Haz tus cambios y haz clic en **Save new version** (Guardar nueva versión).

El chat pasa a la versión nueva y conserva todas las fichas. Renombrar un atributo, una habilidad, una reserva o una columna de lista conserva lo que cada personaje tiene en ella. Otro chat con el mismo conjunto de reglas pasa a la versión nueva cuando haces clic en **Add missing sheets** (Añadir las fichas que faltan) en ese chat. Una partida de Game Mode conserva su versión hasta que haces clic en **Update this game** (Actualizar esta partida) en su **Journal** (Diario).

**Edit ruleset** aparece para un conjunto de reglas que creaste o importaste desde un archivo, cuando el formulario puede contenerlo entero: uno que hizo el constructor, o un archivo escrito a mano que solo usa lo que muestra el formulario. No aparece para un conjunto de reglas de un paquete o de un repositorio. El constructor nunca abre un conjunto de reglas que tenga algo que el formulario no pueda mostrar, como reglas de combate o comentarios, así que al guardar no se pueden eliminar esas partes. Además, solo aparece en un chat que juega la versión más nueva; en un chat con una más antigua, haz clic primero en **Add missing sheets**.

<a id="lay-out-the-sheet"></a>

### Organizar la ficha

| En el formulario | En la ficha |
| --- | --- |
| El orden de las filas | Los atributos, las habilidades, las reservas, los contadores, los campos y las pestañas de listas se muestran en el orden del formulario. Arrastra una fila por su tirador para moverla, o coloca el foco en el tirador y pulsa las teclas de flecha arriba y abajo. |
| El **Group** (Grupo) de un atributo o de una habilidad | Los atributos o las habilidades con el mismo grupo se muestran bajo un mismo encabezado. |
| **Skill ranks** (Rangos de habilidad) | Los rangos que eliges para cada habilidad en la ficha, cada uno con lo que añade: al total en una tirada de d20 o de 2d6, dados en una reserva, puntos en un percentil. |
| **Show ranks on the sheet as** (Mostrar los rangos en la ficha como) | Lo que muestra la ficha junto a cada habilidad y salvación entrenada: **Check value (+2)** (Valor de prueba: +2), **Rank name** (Nombre del rango), **Dots (●●○)** (Círculos: ●●○), **Roman numerals (II)** (Números romanos: II) o **Rank number (2)** (Número de rango: 2). Las pruebas y la copia de la ficha que tiene el narrador no cambian. |
| **Practice meter** (Medidor de práctica) | Cada habilidad entrenada muestra cuánto ha avanzado hacia su siguiente rango, de 0 a 99%. La práctica en la historia hace subir el medidor, y una subida de rango lo reinicia. Puedes corregirlo en la ficha. En **No meter for:** (Sin medidor para), marca un grupo para dejar fuera sus habilidades. |
| **Number** (Número), **Bar** (Barra) o **Dots** (Círculos) en una reserva o un contador | Solo el número, una barra de relleno a su lado o una fila de círculos rellenos hasta él, un círculo por punto. Más de 20 círculos se muestran como una barra. |
| **Lists** (Listas) | Cada lista tiene su propia pestaña, con el nombre de la lista salvo que escribas otro nombre de pestaña. Las listas con el mismo nombre de pestaña comparten pestaña. |
| Las columnas de una lista | Cada fila tiene un nombre, más tus columnas: **Text** (Texto), **Number** o **Checkbox** (Casilla de verificación). La primera columna de casillas de verificación se muestra como una marca de verificación junto a cada nombre. |

<a id="tell-the-narrator-about-your-rules"></a>

### Contarle tus reglas al narrador

La sección **Prompts** contiene lo que se le indica al narrador, o al GM en una partida, sobre tu conjunto de reglas. **Checks** (Pruebas) y **Keeping the sheets** (Mantener las fichas) muestran un valor predeterminado; deja cualquiera de los dos vacío para usarlo. Los saltos de línea se convierten en espacios. Los nombres y los prompts no pueden contener corchetes ni llaves dobles, porque las etiquetas y los macros del narrador los usan.

| Cuadro | Para qué sirve |
| --- | --- |
| **Checks** | Cuándo pedir una prueba y cómo elegir la habilidad y la dificultad. |
| **Keeping the sheets** | Cómo cambian las fichas durante el juego. |
| **Rules reference** (Referencia de reglas) | Las reglas de la casa y cualquier otra cosa que el narrador deba tener siempre delante. |
| **World (Game Mode)** (Mundo: Game Mode) | Se lee una vez cuando se crea una partida de Game Mode con el conjunto de reglas, para que su mundo encaje con las reglas. |

## Guías relacionadas

- [Game Mode: peleas con un conjunto de reglas](fighting-on-a-ruleset.md)
- [Game Mode: dados y pruebas de habilidad](dice-and-skill-checks.md)
- [Game Mode: grupo y NPC](party-and-npcs.md)
- [Colores del personaje y Estadísticas de Roleplay: fichas de conjuntos de reglas](../characters/colors-and-stats.md#ruleset-sheets)
- [Escribir conjuntos de reglas de Game Mode](../extending/writing-rulesets.md)
