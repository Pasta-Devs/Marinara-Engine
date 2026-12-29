# Game Mode: grupo y NPC

Esta guía cubre a las personas de tu campaña en Game Mode: los miembros de tu grupo y los NPC (personajes no jugadores) que presenta el Game Master (GM, el director del juego). Úsala para abrir y editar las hojas de personaje, gestionar el inventario, leer el Adventure Journal y elegir un modo de GM. Para la configuración y lo básico, consulta [Game Mode: primeros pasos](getting-started.md).

## Revisar tu grupo y tu inventario

1. Haz clic en **Character Profiles** (Perfiles de personajes) y elige un retrato para ver la hoja de ese personaje.
2. Haz clic en **Inventory** (Inventario) encima del texto de la historia para ver lo que lleva cada uno.

A continuación se detallan ambos.

<a id="character-profiles"></a>

## Perfiles de personajes

**Character Profiles** es un botón de retrato que muestra quién viaja contigo. Se queda fuera del menú **Chat tools** (Herramientas del chat). Consulta [Los controles del juego](getting-started.md#the-games-controls). Con varios miembros en el grupo, va alternando sus retratos y muestra una insignia con el número. Antes de que la historia añada a alguien, el grupo es solo tu persona.

1. Haz clic o toca el botón **Character Profiles**.
2. Haz clic o toca un retrato para abrir la hoja de ese personaje.

Para quitar a un compañero, en una computadora pasa el cursor sobre su retrato y haz clic en la **X**. Esto funciona con cualquier compañero que haya reclutado el GM, durante la configuración o más tarde. Tu propia persona (el personaje que interpretas) no tiene **X**.

Puedes arrastrar el botón por el chat en una computadora o en un teléfono. Ábrelo y usa **Lock window** (Fijar ventana) para mantenerlo en su sitio. En una computadora también puedes mover la ventana y cambiar su tamaño, y **Close** (Cerrar) la devuelve a su botón. Su posición se guarda con el chat, y sigue tu estilo de widgets del chat de **Settings → Appearance → App Style** (Configuración → Apariencia → Estilo de la app). En los teléfonos se mantiene separado del menú de tres puntos **Chat tools**.

## Hojas de personaje

Una hoja de personaje es un resumen de juego de un miembro del grupo, distinto de la tarjeta de personaje. En una partida con clases **MRPG**, como todas las partidas nuevas, empieza con la ficha de clase MRPG del personaje: las pestañas **Status** (Estado), **Classes** (Clases), **Skills** (Habilidades) y **Gear** (Equipo), donde cambias de clase, llevas habilidades y equipas piezas. Consulta [La ficha de personaje](mrpg-classes.md#the-character-sheet). Sus estadísticas MRPG sustituyen a los **Attributes** de abajo.

Debajo, el GM escribe la parte narrativa de la hoja a partir de tu personaje y de la historia actual. Muestra las secciones que tienen contenido:

| Sección | Qué contiene |
| --- | --- |
| **Attributes** (Atributos) | Solo en partidas Legacy: puntuaciones como STR, DEX y CON con un modificador, y barras de recursos como HP o MP. |
| **Stats** (Estadísticas) | Otras barras de estadísticas. |
| **Abilities** (Habilidades) | Cosas que el personaje puede hacer. |
| **Strengths** (Fortalezas), **Weaknesses** (Debilidades) | Listas cortas. |
| **Details** (Detalles) | Datos adicionales como Skills, Weapon o Faction. |
| **Inventory** | Objetos que lleva el personaje. |
| **Traits** (Rasgos) | Otros campos personalizados. |

Un personaje nuevo puede mostrar "Character data will populate as the story progresses." (Los datos del personaje se completarán a medida que avance la historia). La hoja se va rellenando mientras juegas.

<a id="edit-a-sheet-by-hand"></a>

### Editar una hoja a mano

**Retry** (Reintentar), **Save Sheet** (Guardar hoja) y **Cancel** (Cancelar) solo aparecen después de hacer clic en **Edit card** (Editar tarjeta).

1. Abre la hoja del personaje y haz clic en **Edit card**.
2. Cambia lo que necesites:
   - **Class** (Clase) y una descripción corta en **Sheet Details** (Detalles de la hoja).
   - **Roleplay Stats** (Estadísticas de Roleplay; partidas Legacy): activa **Enable** (Activar) para llevar el registro de reservas y atributos. **Add Pool** (Añadir reserva) añade una barra (nombre, valor actual, valor máximo, color). **Add Attribute** (Añadir atributo) añade una puntuación como STR. Una partida con clases MRPG no los usa para pruebas ni peleas.
   - **Abilities**, **Strengths** y **Weaknesses**: **Add** (Añadir) agrega una línea.
   - **Details**: **Add Detail** (Añadir detalle) añade un dato con etiqueta.
3. Haz clic en **Save Sheet**. Haz clic en **Cancel** para descartar tus cambios.

Para que la IA vuelva a crear la hoja, haz clic en **Retry** mientras editas. Usa el personaje y el historial actual del juego, y hace una solicitud a tu modelo. Crea un borrador: "new sheet draft is ready. Review it, then save to apply." (el borrador de la hoja nueva está listo; revísalo y luego guarda para aplicarlo). Revisa el borrador y luego haz clic en **Save Sheet**. Úsalo después de que la historia haya cambiado mucho a un personaje. En una pantalla estrecha, el botón solo muestra un icono.

<a id="the-ruleset-sheet"></a>

### La ficha del conjunto

En una partida con un conjunto de reglas, cada hoja empieza con un bloque **Ruleset sheet** (Ficha del conjunto de reglas) cuya estructura define el conjunto de reglas: sus recursos, contadores, estados, descansos y un resumen de la construcción del personaje, que el GM mantiene actualizado mientras narra. Consulta [La ficha del conjunto de reglas](rulesets.md#the-ruleset-sheet).

<a id="recruit-and-remove-party-members"></a>

## Reclutar y quitar miembros del grupo

El GM controla quién está en tu grupo mediante la narración. No hay ningún botón de "añadir compañero".

Cuando el GM agrega un NPC cuyo nombre coincide exactamente con el de una de tus tarjetas de personaje, o con el de varias, una ventana pregunta cuál se une. Muestra el nombre, el título y el avatar de cada tarjeta. Elige una tarjeta, o elige **Keep the game's own** (Conservar el del juego) y el nombre del NPC (por ejemplo, **Keep the game's own Emma**) para traer al personaje que creó el juego. Cerrar la ventana hace lo mismo. Una tarjeta que solo tiene un nombre parecido, como **Samantha** para un NPC llamado Sam, nunca se agrega.

Una Experience puede traer sus propios compañeros: personas de su mundo que pueden unirse a ti, cada una con una hoja ya preparada. La historia puede incorporar a uno o hacer que se vaya, y el GM solo puede reclutar a esos compañeros (los personajes de tu propia biblioteca todavía pueden unirse). Un compañero se une al nivel más alto de tu grupo y sube de nivel con el grupo.

## El inventario

Haz clic en el botón **Inventory** encima del texto de la historia. Se abre una cuadrícula de cuadros. Cada cuadro es una pila que muestra un objeto y su cantidad. Haz clic en una pila para seleccionarla.

Cada miembro del grupo tiene su propia bolsa. El inventario se abre en **All** (Todos), que muestra todas las bolsas juntas, con el nombre de quien lleva cada pila. Haz clic en la pestaña de un miembro del grupo para ver solo su bolsa. Mientras nadie más lleve nada, no hay pestañas.

- **Cambiar la cantidad.** Usa **-** y **+** para quitar o añadir una. O escribe un número entre ellos y pulsa <kbd>Enter</kbd>.
  - Un número fija la cantidad: `300`.
  - Un signo añade o quita esa cantidad: `+100`, `-50`.
  - Poner 0 quita la pila. Si contiene más de un objeto, Marinara te pide confirmación primero.
- **Dividir una pila.** Haz clic en **Split** (Dividir), escribe cuántos van a la nueva pila y vuelve a hacer clic en **Split**.
- **Dar.** Haz clic en **Give** (Dar), elige quién lo recibe y cuántos, y vuelve a hacer clic en **Give**. O arrastra una pila entera a la pestaña de esa persona.
- **Añadir.** Escribe el nombre del objeto y haz clic en **Add**. Va a la bolsa de la pestaña abierta, o a tu propia bolsa desde **All**. Añadir un objeto que la bolsa ya tiene suma uno a su primera pila.
- **Combinar.** Arrastra una pila sobre otra pila del mismo objeto. La pila combinada se queda con quien llevaba la pila sobre la que la soltaste.
- **Intercambiar.** Arrastra una pila sobre un objeto distinto para intercambiar los dos.
- **Usar.** Haz clic en **Use** (Usar) para decirle al GM que usas el objeto.
- **Apodo.** Escribe un nombre nuevo y haz clic en **Save** (Guardar). El nombre original del objeto sigue apareciendo junto al apodo, y los apodos no hacen que se combinen las pilas. Para quitar el apodo, vuelve a escribir el nombre original.

### Cómo cambia el GM tu inventario

El GM añade, quita y entrega objetos a medida que avanza la historia, e indica quién los lleva.

- Cuando el GM toma un objeto sin indicar quién lo lleva, sale primero de tu bolsa y luego de las del resto del grupo.
- Un cambio que no puede ocurrir, como tomar algo que nadie tiene, se rechaza, y se le avisa al GM.
- Los cambios se hacen cuando se guarda la respuesta. Regenerar una respuesta vuelve a empezar desde donde empezó ese turno. Volver atrás con un swipe (respuesta alternativa) muestra el inventario tal como lo dejó esa versión de la respuesta. Una rama conserva el inventario de cada versión.
- Si cambias algo tú, una respuesta nueva aplica sus cambios sobre los tuyos y no los deshace.
- En un combate, usas objetos desde la acción **Items** (Objetos) y se cuentan juntas todas las pilas del mismo objeto.
- Todas las bolsas, divisiones y apodos pasan a la siguiente sesión.

## El Adventure Journal

El Adventure Journal (Diario de aventura) es un registro continuo de tu campaña. Se construye a partir de eventos guardados del juego, no lo escribe la IA, así que se mantiene fiel a los hechos.

1. Abre **Session** (consulta [Abrir Session](sessions-and-saves.md#opening-session)).
2. Elige la pestaña **Journal** (Diario).

| Pestaña | Qué muestra |
| --- | --- |
| **Timeline** (Cronología) | Lo que ha pasado: lugares encontrados, encuentros con NPC, resultados de combate, misiones y eventos de objetos. |
| **NPCs** | Los NPC que has conocido, con retratos y etiquetas de reputación. |
| **Map** (Mapa) | Una lista simple de los nombres de lugares que has descubierto. |
| **Items** | Un registro de los objetos que adquiriste, usaste, perdiste o quitaste. |
| **Library** (Biblioteca) | Notas y libros del mundo del juego que el GM te ha mostrado, guardados para releerlos. |
| **Notes** (Notas) | Tu propio bloc de notas. |

### Notas del jugador

En la pestaña **Notes**, escribe a la izquierda y a la derecha se muestra una vista previa con formato. Un aviso advierte que tus notas son visibles para el GM y los miembros del grupo, así que cualquier cosa que escribas puede influir en la historia. Las notas se guardan un momento después de que dejas de escribir. La etiqueta muestra **Saving...** (Guardando...) y luego **Saved** (Guardado).

### Etiquetas de reputación de los NPC

Cada NPC de la pestaña **NPCs** muestra un retrato, un nombre y una etiqueta de reputación que cambia según cómo actúas. Un NPC aparece una vez que el GM lo ha descrito, le ha dado una reputación o ha registrado una nota de relación. Una etiqueta solo aparece después de que la reputación se ha alejado de su punto de partida, así que un NPC totalmente nuevo no muestra ninguna.

| Etiqueta | Significado |
| --- | --- |
| **Devoted** | Profundamente leal a ti |
| **Allied** | Aliado fuerte |
| **Friendly** | Positivo |
| **Neutral** | Sin sentimiento marcado |
| **Unfriendly** | Negativo |
| **Hostile** | Se volvió en tu contra |
| **Enemy** | Activamente opuesto |

Cada fila de NPC también te permite subir o reemplazar el retrato, generar un retrato con IA (si la generación de imágenes está activada), definir el aspecto del NPC en las imágenes y quitar el NPC del diario.

### Definir el aspecto de un NPC en las imágenes

Los retratos y las ilustraciones de escena dibujan a un NPC a partir de lo que la historia ha dicho de él, así que un NPC recurrente puede verse distinto de una imagen a otra. Escribe su aspecto por tu cuenta para que se mantenga igual.

1. En la pestaña **NPCs**, haz clic o toca **Edit image appearance** (Editar el aspecto para imágenes), el botón de la paleta, en la fila del NPC.
2. En **Image appearance** (Aspecto para imágenes), describe cómo es: pelo, ojos, cara, complexión, ropa habitual.
3. Haz clic o toca **Save**.

El aspecto aparece en la fila del NPC. Los retratos y las ilustraciones de escena nuevos con ese NPC lo usan en lugar de su descripción, y la historia nunca lo cambia. Un retrato que ya tienes se mantiene hasta que generes uno nuevo. Para volver a la descripción, borra el texto y guarda.

Cuando un NPC tiene el mismo nombre que una de tus tarjetas de personaje, las ilustraciones de escena usan el aspecto de la tarjeta hasta que escribas uno aquí.

<a id="npc-voices"></a>

### Voces de los NPC

Cuando el texto a voz está activado, cada fila de NPC muestra **Voice:** (Voz) y la voz con la que habla ese NPC. **Automatic** (Automática) es la voz que le da Game Mode: la voz de un personaje con el mismo nombre, una elección de **Random NPC voices** (Voces aleatorias para NPC) o tu voz predeterminada. Consulta [Configuración de Text to Speech (TTS)](../media/tts-setup.md#random-npc-voices-game-mode-only).

1. Selecciona **Voice:** debajo del NPC.
2. Elige una voz de la lista. Se guarda al instante y lee las líneas del NPC en la narración y en el combate, solo en esta partida.
3. Selecciona **Preview** (Vista previa) para escucharla.

Para volver, selecciona **Use automatic voice** (Usar la voz automática).

Cada voz elegida solo funciona con el modelo de voz en el que la elegiste. Si eliges otro modelo para la tarea **Voice**, el NPC habla con la voz automática y la fila dice **The chosen voice belongs to a different voice model, so the automatic voice is used.** (La voz elegida pertenece a otro modelo de voz, así que se usa la voz automática). Vuelve a elegir una voz o regresa al modelo anterior.

## Modos de Game Master

Eliges quién dirige el juego en el asistente de configuración, en el paso **Party** (Grupo), bajo **Game Master Mode** (Modo del Game Master). El modo se establece cuando creas la partida.

- **Standalone GM** (predeterminado): Marinara construye un GM por ti. El asistente lo describe como "A snarky narrator running the show" (Un narrador sarcástico dirigiendo el espectáculo). No necesitas ninguna tarjeta de personaje.
- **Character GM**: una de tus propias tarjetas de personaje es el GM. El modelo actúa como ese personaje mientras sigue dirigiendo el juego. Elige esta opción si quieres que ese personaje cuente la historia a su manera.

Si es tu primera partida, usa **Standalone GM**.

### Voz del GM

Con el [texto a voz](../media/tts-setup.md) activado, puedes elegir un narrador en cualquiera de los dos modos de GM. La voz se usa para la narración automática y para **Play voice-over** (Reproducir la narración de voz) en esta campaña, incluso en sesiones posteriores. Los NPC conservan sus propias voces.

1. En el paso **Party** de la configuración, selecciona **GM voice** (Voz del GM). En una partida ya creada, abre **Session → Journal → Timeline** (Sesión → Diario → Cronología) y selecciona **GM voice**.
2. Elige una voz de la lista de voces del narrador.
3. Selecciona **Preview** para escucharla.

Selecciona **Use global narrator** (Usar el narrador global) para volver a usar tus ajustes de voz. Si cambias la fuente de voz del narrador, el juego usa el narrador global hasta que vuelvas a la fuente anterior o elijas otra voz.

## Referencia: inventario con conjunto de reglas

Consulta [Jugar con un conjunto de reglas](rulesets.md).

### Objetos del conjunto de reglas

Estos controles solo aparecen cuando la partida usa un conjunto de reglas que tiene objetos.

- **From the ruleset** (Del conjunto de reglas) abre un selector con los objetos del conjunto, con su búsqueda y sus filtros. Marca objetos y haz clic en **Add**: uno de cada objeto va a la misma bolsa que usaría **Add**. Un nombre que escribes y que es uno de los objetos del conjunto añade ese objeto. Algunos conjuntos solo aceptan sus propios objetos, así que no puedes escribir un nombre.
- **Starting gear** (Equipo inicial) abre el equipo con el que el conjunto ofrece empezar. Elige para quién es en **For** (Para), toma las decisiones que pida el kit y haz clic en **Take** (Tomar). El equipo que encaja con la hoja del personaje aparece primero. Tomarlo es opcional. Cuando se ha tomado todo, el botón dice **Starting gear (taken)** (Equipo inicial: tomado).
- **Use** en un objeto del conjunto que dice lo que hace, como una cataplasma curativa, hace que Marinara lo aplique primero:
  - Tira lo que devuelve el objeto y lo anota en la hoja de quien lo lleva.
  - Quita uno de la pila o gasta una carga, y le cuenta al GM lo que pasó.
  - El GM decide cualquier efecto sobre otra persona.
  - Un objeto al que no le queda nada se rechaza, y uno que hay que llevar puesto solo funciona mientras está puesto.
  - Algunos objetos piden antes una prueba, como un pergamino por encima de tu nivel de lectura. Marinara tira la prueba y, si falla, el objeto se consume sin efecto.
- Al seleccionar un objeto del conjunto se muestran su tipo, rareza, etiquetas, estadísticas y descripción. Una pila solo contiene tantos objetos como permita el conjunto, y los objetos que sobran empiezan una pila nueva.
- El GM puede inventar un objeto con las palabras del conjunto, como una espada con nombre. Funciona como un objeto del conjunto, y sus detalles indican que fue inventado y qué cambió Marinara para ajustarlo al conjunto, como una bonificación limitada a lo que permite su rareza.
- Algunos conjuntos desactivan los objetos propios de Game Mode. Entonces el GM solo da los objetos del conjunto y los que inventa, y tú todavía puedes escribir objetos propios salvo que el conjunto acepte solo los suyos.

### Llevar puesto, vincular y cargar

Un conjunto de reglas puede indicar cómo se llevan puestos y se cargan sus objetos.

- **Equipado.** Un objeto que ocupa espacios, como una armadura en el cuerpo o un arco en ambas manos, tiene un botón **Equipped** (Equipado). Su portador puede llevarlo puesto mientras esos espacios estén libres. La pestaña de la bolsa muestra los espacios en uso, como **Hands 2/2** (Manos 2/2). Equipar un objeto de una pila más grande lo pasa a una pila propia, marcada como puesta.
- **Vínculo.** Un objeto que tiene que estar vinculado para funcionar (sintonizado, investido) tiene un botón con la palabra que usa el conjunto, como **Bound** (Vinculado). Un personaje solo puede vincular tantos como permita la hoja, lo que se muestra como **Bound 1/3** (Vinculados 1/3). Un objeto maldito, una vez vinculado, no se puede desvincular, quitar, dar ni tirar. Solo la historia, a través del GM, puede acabar con la maldición.
- **Carga.** Cuando el conjunto fija pesos y capacidad, cada bolsa muestra su carga, como **Load 5/6, at most 12** (Carga 5/6, como máximo 12), y **Encumbered** (Sobrecargado) cuando supera lo que su portador lleva con comodidad. Un objeto añadido desde **All** va a alguien que pueda llevarlo sin quedar sobrecargado. Primero se comprueba si puedes llevarlo tú y luego los demás miembros del grupo, en orden. Si nadie puede, los objetos se reparten según la capacidad que le quede a cada miembro, sin superar la carga máxima de nadie. Los objetos que nadie puede llevar se quedan atrás, y Marinara te avisa. Se rechaza usar **Give** o arrastrar una pila sobre una bolsa cuando eso superaría su límite.

Dar a otra persona un objeto puesto o vinculado se lo quita y lo desvincula. En un conjunto con estas reglas, el GM también pone y quita objetos, los vincula y desvincula, y puede ver la carga, los espacios y los objetos vinculados de cada personaje.

### Dinero y mercados

Un conjunto de reglas puede tener su propio dinero: familias de monedas, como peniques, chelines y coronas, donde cada moneda más grande vale cierto número de la más pequeña. Las monedas se agrupan en pilas como cualquier otro objeto. El conjunto de reglas determina cuánto pesan, cuentan para la carga de quien las lleva, y puedes dividirlas, darlas y combinarlas. **From the ruleset** tiene una lista **Coins** (Monedas) para añadirlas a mano. Encima de las pilas, una línea muestra cada familia de la pestaña abierta y su total, como **Coin: crowns ×2, pennies ×12 (worth 132 pennies)** (Monedas: coronas ×2, peniques ×12; valen 132 peniques).

- El GM cobra y paga al grupo en estas monedas. Un combate ganado o un tesoro que se tira también pueden soltarlas. Un pago sale del monedero de un personaje, que es el tuyo salvo que el GM nombre a otro personaje.
- Un precio solo se paga en la familia en la que está expresado, así que un precio en sal se paga en sal. Primero salen las monedas más grandes, y cuando no está la cantidad exacta se cambia una moneda más grande y la vuelta se da en monedas más pequeñas.
- Un precio que el monedero no puede cubrir se rechaza, y se le avisa al GM. Cada pago y cada ganancia aparecen como una notificación.
- Una variante del conjunto puede dejar fuera una moneda. Entonces nadie paga ni cobra con esa moneda, y un precio expresado en ella se muestra en las monedas restantes, con el mismo valor total.

Un conjunto de reglas también puede tener mercados, de modo que lo que puedes comprar depende de dónde estás.

- El GM indica en qué lugar ocurre una escena y su tamaño, una aldea o una ciudad con las palabras del conjunto. Un lugar pequeño vende menos: las cosas raras quizá solo se encuentren en un pueblo, y algunos vendedores solo comercian en lugares más grandes o solo atienden a algunos compradores, como una capilla que solo vende a los fieles.
- Cuando compras, Marinara calcula el precio a partir del coste del objeto y de lo barato o caro que sea el trato, lo toma del monedero del comprador y pone el objeto en su bolsa. El alojamiento, los pasajes y otros servicios solo se pagan.
- Una compra que el lugar, el vendedor o el monedero no pueden hacer se rechaza, y se le dice al GM por qué.
- Un conjunto puede hacer que cada día en un lugar sea distinto: un lugar puede tener solo unas pocas unidades de algo raro, un vendedor puede ofrecer algo inusual, y puedes revender cosas por una parte del precio hasta que los vendedores alcancen su límite de pagos diario. Cuando el grupo se queda en el mismo lugar, el GM puede iniciar un nuevo día, lo que repone las existencias de los vendedores y restablece cuánto pueden pagar.

## Guías relacionadas

- [Game Mode: jugar con un conjunto de reglas](rulesets.md)
- [Game Mode: primeros pasos](getting-started.md)
- [Game Mode: sesiones y partidas guardadas](sessions-and-saves.md)
