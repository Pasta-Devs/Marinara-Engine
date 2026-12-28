# Colores del personaje y Estadísticas de Roleplay

Las secciones **Colors** (Colores) y **Game stats** (Estadísticas de juego) aparecen tanto en el Character Editor como en el Persona Editor. Los colores cambian cómo se ve un personaje o una persona en el chat. Las estadísticas configuran valores que puedes seguir, como la salud o el hambre.

<a id="the-colors-tab"></a>

## Definir los colores de un personaje

La sección **Colors** define tres colores: el color del nombre, el color del diálogo y el color del cuadro del mensaje. Deja un campo vacío para usar el color del tema de la app en esa parte.

1. Abre un personaje o una persona en su editor.
2. Abre la sección **Colors**.
3. Una tarjeta **Preview** (Vista previa) en vivo muestra un nombre y una burbuja de mensaje de ejemplo, con los campos de color debajo. La vista previa se actualiza a medida que cambias cada color, antes de guardar.

### Extract Colors from Avatar

**Extract Colors from Avatar** (Extraer colores del avatar) elige los tres colores a partir de la imagen del avatar. Antes de que exista un avatar, el botón está desactivado y dice **Upload an avatar first** (Sube primero un avatar). Después puedes seguir cambiando cualquier color a mano.

<a id="the-three-colors"></a>

### Los tres colores

Define cada uno con el campo de color, o escribe un valor:

| Campo | Qué colorea | Valor de ejemplo |
| --- | --- | --- |
| **Name Display Color** (Color del nombre) | El nombre. También admite un gradiente; consulta más abajo. | `#f59e0b` |
| **Dialogue Highlight Color** (Color de resalte del diálogo) | El texto dentro de las comillas de diálogo. | `#ffd700` |
| **Message Box Color** (Color del cuadro del mensaje) | El fondo de la burbuja de mensaje de Roleplay. | `#123456` |

**Name Display Color** también admite un gradiente CSS, una mezcla suave entre colores:

```text
linear-gradient(90deg, #f59e0b, #ef4444)
```

**Other names** (Otros nombres) está en la sección **Basics** (Datos básicos), debajo de **Name** (Nombre). Incluye apodos, nombres completos o títulos como `Clark Kent, Kal-El, Mr. Kent`. En los mensajes de los chats de Roleplay aparecen con el color del nombre, igual que el nombre principal. Activa la opción en cada chat: **Color Character Names in Text** (Colorear los nombres de los personajes en el texto) en **Chat Settings → Characters** (Ajustes del chat → Personajes) y **Color Persona Name in Text** (Colorear el nombre de la persona en el texto) en **Chat Settings → Persona**.

Para cambiar la transparencia, usa **Settings → Appearance → Roleplay Presentation → Roleplay Messages Background Opacity** (Configuración → Apariencia → Presentación de Roleplay → Opacidad del fondo de los mensajes de Roleplay).

El control deslizante escala la transparencia guardada en el color del cuadro del mensaje de tu personaje y de tu persona: si un color tiene su propio valor alfa (transparencia), como `rgba(255, 255, 255, 0.25)` o `#FFFFFF40`, la burbuja usa ese valor multiplicado por el del control deslizante. Tus valores de color guardados se mantienen tal como están. Los colores del nombre y del diálogo no se ven afectados.

Con **Use widget colors in chat** (Usar los colores del widget en el chat) activado, el color de fondo que elijas para el widget del chat se usa como color de la burbuja, y solo el control deslizante define su transparencia.

Los ajustes de fondo de los temas personalizados y el CSS de la tarjeta pueden seguir anulando el estilo de las burbujas de la app.

<a id="where-your-colors-show"></a>

### Dónde se muestran tus colores

- El color del nombre da color al nombre visible en los mensajes del chat. Para un personaje, también da color al nombre en las pestañas de la barra lateral. Para una persona, también da color al nombre en los selectores de persona.
- El color del diálogo da color al texto dentro de las comillas de diálogo, tanto con comillas rectas como con otros estilos de comillas. También puedes poner este texto en negrita en **Settings** (Configuración). Los chats de Conversation no lo usan.
- El color del cuadro del mensaje define el fondo de las burbujas de mensaje de ese personaje o persona en los chats de Roleplay. Los chats de Conversation y de Game no lo usan.

<a id="the-stats-tab"></a>

## Configurar las estadísticas

La sección **Game stats** define números como HP (puntos de salud), STR (fuerza) o una barra de hambre. Cuando activas las estadísticas, Marinara agrega los valores al prompt (las instrucciones enviadas a la IA) para que la IA sepa el estado actual. Los valores que defines son los predeterminados de inicio para los chats nuevos. Luego, los agentes pueden cambiar algunos durante el juego (consulta [Cómo los agentes actualizan tus estadísticas](#how-agents-update-your-stats)).

Las secciones **Game stats** del personaje y de la persona tienen diseños distintos.

### Estadísticas del personaje

Un personaje tiene un interruptor, **Enable Roleplay Stats** (Activar Estadísticas de Roleplay). Si está desactivado, no se muestra ni se envía nada de lo que hay debajo. Si está activado, aparecen dos secciones:

- **Pools** (Reservas) son barras con nombre, con un valor actual, un máximo y un color. Los personajes nuevos empiezan con HP y MP, cada uno en 100 de 100.
- **Attributes** (Atributos) son números con nombre. Los personajes nuevos empiezan con STR, DEX, CON, INT, WIS y CHA, cada uno en 10.

Haz clic en **Add** (Agregar) para crear una reserva o un atributo, y en la X de una fila para quitarla.

<a id="persona-stats"></a>

### Estadísticas de la persona

La sección **Game stats** de una persona tiene dos bloques separados, cada uno con su propio interruptor.

- **Persona Status Bars** (Barras de estado de la persona), que se activan con **Enable Persona Stats** (Activar estadísticas de la persona), siguen necesidades físicas y mentales. Las barras iniciales son Satiety, Energy, Hygiene y Mood, cada una en 100 de 100. En **Status Bars**, cada barra tiene un color, un icono, un nombre y un máximo. Haz clic en **Add** para crear una y en la X para quitar una.
- **Enable Roleplay Stats** (Activar Estadísticas de Roleplay) funciona como en una tarjeta de personaje. Le da a tu persona **Pools** (que empiezan con HP y MP en 100 de 100) y **Attributes** (que empiezan con STR, DEX, CON, INT, WIS y CHA en 10).

<a id="say-what-a-status-bar-means"></a>

#### Explicar qué significa una barra de estado

Debajo de cada barra de estado, haz clic en **More options** (Más opciones) para ajustar cómo funciona. Todas las opciones son opcionales. Una barra que no toques va de 0 a su máximo, y el valor malo es el bajo.

| Opción | Qué hace |
| --- | --- |
| **Minimum** (Mínimo) | El valor más bajo de la barra. Puede ser menor que 0. Déjalo vacío para usar 0. |
| **Bad end** (Extremo malo) | **Low is bad** (Bajo es malo) sirve para una barra como Energía. **High is bad** (Alto es malo) sirve para una barra como Fatiga. **Neither** (Ninguno) sirve para una barra cuyo punto bueno está en el medio, como la temperatura corporal. Decide cuándo un indicador circular muestra su color de aviso, y el agente **Persona Stats** lo lee. |
| **Tracking note** (Nota de seguimiento) | Le dice al agente **Persona Stats** qué significan los extremos de la barra y con qué rapidez cambia. Admite hasta 2000 caracteres. Solo la lee ese agente, no el modelo que escribe la historia. |
| **Ranges** (Rangos) | Nombres para partes de la barra, como Descansada, Cansada y Agotada. Una barra admite hasta 20. |

Para añadir un rango:

1. En **Ranges**, haz clic en **Add range** (Añadir rango).
2. Define **From** (Desde) y **To** (Hasta). Los dos valores pertenecen al rango.
3. Escribe un **Label** (Etiqueta). Aparece junto a la barra mientras el valor está en este rango.
4. Opcional: en **Effect in the story (macros work)** (Efecto en la historia), escribe qué le hace este estado a tu persona, por ejemplo `Sluggish; yawns and tires more easily.`
5. Opcional: haz clic en **Add a color** (Añadir un color). La barra tiene ese color mientras el valor está en el rango.
6. Guarda la persona.

La etiqueta y el efecto del rango actual van al prompt de la historia, junto al valor de la barra. Los rangos sin efecto, y aquellos en los que no está el valor, no añaden nada al prompt. Las [macros](../prompts/macros.md) del efecto se rellenan de nuevo en cada respuesta, así que `{{random::stumbles::yawns}}` puede elegir otra palabra cada vez.

- Cuando dos rangos se solapan, cuenta el primero de la lista.
- Cuando un valor cae entre dos rangos, como 49,5 entre 0-49 y 50-79, cuenta el rango inferior.

Estas opciones se quedan en la tarjeta de la persona. Un cambio se aplica al instante en todos los chats que usan esa persona.

Si la etiqueta del rango no aparece, comprueba que la barra del chat se llame igual que la barra de la tarjeta.

#### Copiar o pegar barras de estado como JSON

JSON es un formato de datos de texto plano. Te permite copiar un conjunto completo de barras de estado a otra persona, o pegar uno sacado de una guía.

1. En la sección **Game stats** de la persona, activa **Enable Persona Stats**.
2. Junto a **Status Bars**, haz clic en **JSON**. Las barras aparecen como una lista, cada una con `name`, `value`, `max` y `color`. El `value` es el valor con el que empieza la barra en un chat nuevo.
   Una barra con [más opciones](#say-what-a-status-bar-means) también tiene `min`, `direction` (`low_bad`, `high_bad` o `neutral`), `trackingNote` o `ranges`. Un rango tiene `min`, `max` y `label`, y puede tener `color` y `effect`.
3. Copia el texto o reemplázalo por la lista que quieras.
4. Haz clic en **Save** (Guardar) en el encabezado.

Si el texto no es JSON válido, a una barra le falta `name`, `value`, `max` o `color`, o alguno de sus otros valores no se puede usar, un error encima del cuadro dice qué corregir. Las barras se quedan como estaban hasta que lo corrijas. Para volver a ver las barras como filas, haz clic en **Fields** (Campos).

<a id="tracker-custom-fields"></a>

### Campos personalizados del tracker

Los **Tracker Custom Fields** (Campos personalizados del tracker) son campos de texto que los trackers mantienen al día, como las heridas o la reputación. Cada uno tiene un nombre y un valor inicial. Los tienen tanto los personajes como las personas, y funcionan aunque los interruptores de estadísticas estén desactivados.

- Los campos de un personaje se copian en cada chat nuevo de Roleplay con ese personaje. El agente **Character Tracker** los actualiza.
- Los campos de una persona necesitan que **Custom fields** (Campos personalizados) esté activado en **Persona fields** (Campos de la persona), en el agente **Persona Stats**. Un chat que aún no tiene campos de la persona empieza con los nombres de los ajustes del agente y con los de la persona. Si los dos tienen el mismo nombre, se usa el valor inicial de la persona.

Para añadir un campo a una persona:

1. En la sección **Game stats** de la persona, busca **Tracker Custom Fields** y haz clic en **Add**.
2. Escribe un **Field name** (Nombre del campo) y un **Initial value** (Valor inicial).
3. Opcional: en el cuadro de debajo, escribe cómo debe seguir el agente ese campo, por ejemplo cuándo cambiarlo. Solo el agente Persona Stats lee esta nota.
4. Haz clic en **Save** en el encabezado.

Un chat que ya tiene campos de la persona conserva su propia lista cuando cambias la tarjeta o pasas a otra persona. Para añadirle los campos nuevos, usa [Sync from card](../roleplay/hud-and-trackers.md#bring-card-changes-into-a-chat).

<a id="mrpg-picks-on-a-card"></a>

### Elecciones MRPG en una tarjeta

Ambas secciones **Game stats** tienen una sección **Game Mode** con un bloque **MRPG**, para partidas con clases MRPG (todas las partidas nuevas). Cada partida genera de nuevo las estadísticas MRPG de cada personaje, por lo que la tarjeta no contiene números, solo tres elecciones. Un asistente guiado las pide paso a paso:

1. **Tree** (Árbol): el árbol en el que empieza el personaje. **Auto** lo deduce de la descripción y la personalidad de la tarjeta, y muestra qué árbol da como resultado.
2. **Strong in** (Fuerte en): hasta dos estadísticas que crecen más rápido para este personaje. El asistente muestra qué hace cada estadística.
3. **Weak in** (Débil en): una estadística que crece más despacio, o ninguna.
4. **Review** (Revisar): la clase con la que empieza en una partida nueva, en el nivel 1, junto con su fila de combate, todas las estadísticas, el MP y la Stamina.

Cada elección se conserva en cuanto la haces. Usa **Back** (Atrás), **Next** (Siguiente) y los nombres de los pasos para moverte entre ellos. Haz clic en **Finish** (Finalizar) en el último paso. Después, el bloque muestra la revisión: la clase inicial y sus estadísticas, con las fuertes y débiles marcadas. Haz clic en **Edit** (Editar) para volver a usar el asistente. Guarda la tarjeta como de costumbre para conservar los cambios.

Las opciones **Fuerte en** y **Débil en** hacen que algunas estadísticas tengan más o menos probabilidades de crecer en cada partida. El árbol hermano del personaje depende de su temperamento en la partida, no de la tarjeta. Consulta [Game Mode: clases MRPG](../game/mrpg-classes.md#choose-a-characters-trees).

Las **Roleplay Stats** (Estadísticas de Roleplay) debajo del bloque son las reservas y los atributos descritos arriba. Los chats de Roleplay y las partidas Legacy los usan. Una partida MRPG usa en su lugar el bloque MRPG y nunca crea una ficha a partir de ellos.

<a id="game-mode-icon"></a>

### Icono de Game Mode

Ambas secciones **Game stats** tienen un bloque **Game Mode Icon** (Icono de Game Mode). Define la imagen de la ficha redonda de este personaje o persona en el tablero durante un combate de Game Mode. Una ficha pequeña junto a las opciones muestra cómo se verá en el tablero.

- **Avatar** es la opción predeterminada. Usa el avatar, o las iniciales cuando no hay avatar.
- **Custom image** (Imagen personalizada) usa una imagen de la galería de la propia tarjeta. Elige una de las que se muestran ahí, o sube una nueva, que se añade a la galería. Guarda la tarjeta una vez antes de usar esta opción.
- **Initials** (Iniciales) muestra siempre las iniciales, incluso con un avatar.

La misma imagen se muestra para este personaje en los demás estilos de combate. Si borras la imagen elegida de la galería, el bloque lo indica. Elige otra o vuelve a **Avatar**.

<a id="ruleset-sheets"></a>

### Fichas de conjuntos de reglas

Cuando hay instalado un conjunto de reglas de Game Mode, como 5e (SRD 5.1), ambas secciones **Game stats** incluyen un bloque **Ruleset sheets** (Fichas de conjuntos de reglas) debajo de las secciones anteriores. Tiene una entrada desplegable por cada conjunto de reglas instalado. También aparece cuando una tarjeta todavía conserva una ficha de un conjunto de reglas que ya no tienes.

Una ficha es la configuración inicial de ese personaje para ese conjunto de reglas. Una partida nueva con ese conjunto de reglas toma una copia. Los cambios hechos dentro de una partida se quedan en esa partida y nunca vuelven a la tarjeta.

1. Abre la entrada y haz clic en **Add a sheet** (Añadir una ficha). Obtienes una ficha en blanco con todos los valores establecidos en los predeterminados del conjunto de reglas.
2. Rellénala. El diseño lo define el conjunto de reglas: puntuaciones de características con sus modificadores, campos agrupados por sección, listas como ataques y conjuros, y habilidades y salvaciones con un nivel de entrenamiento y una bonificación adicional. Los valores calculados, como una bonificación por competencia o la Percepción pasiva, se actualizan mientras escribes y no se pueden editar.
3. Guarda el personaje o la persona como de costumbre.

También puedes pedirle a Professor Mari que rellene o cambie una ficha, por ejemplo "dale a Rook un Brawn de 2 y añade una palanca al equipo de Rook". Solo escribe la ficha de ese conjunto de reglas, mantiene todos los valores dentro de los límites del conjunto de reglas y muestra el cambio en una tarjeta de cambios.

Algunos conjuntos de reglas incluyen conjuros, ataques y rasgos ya preparados. Las listas que rellenan tienen un botón **Add from catalog** (Añadir desde el catálogo) que abre un selector con búsqueda. Las filas que añade son copias que puedes editar como cualquier otra.

- El conjunto de reglas rellena algunas celdas, como una cantidad de usos basada en una puntuación de característica o un recurso de clase que crece con el nivel. Puedes ver estas celdas, pero no escribir en ellas. Muestran la nota "Set by the ruleset" y se vuelven a calcular cada vez que editas la ficha.
- Cuando el conjunto de reglas cambia el texto de una fila después de que la añadiste, una línea debajo de la lista indica cuántas filas tienen texto más reciente, con un botón **Review** (Revisar). La revisión muestra cada fila con tu texto junto al del conjunto de reglas, y una casilla por fila. **Update selected** (Actualizar seleccionadas) escribe solo las filas marcadas. Solo se compara el texto. Los números, los interruptores y todo lo que escribiste en otra columna no se tocan.

Una ficha de un conjunto de reglas que no tienes instalado se conserva. Se muestra como una sola línea con un botón **Remove** (Quitar) y nunca se envía a la IA. Puedes volver a editarla después de instalar ese conjunto de reglas. Se incluye cuando exportas la tarjeta. Una ficha de un conjunto de reglas instalado que esta versión no puede leer, como una guardada por una versión más reciente, también se conserva tal cual. Su entrada solo ofrece **Remove this sheet** (Quitar esta ficha), así que una ficha nueva nunca puede sobrescribirla por accidente. Cada ficha tiene un límite de 64 KB.

Las fichas de conjuntos de reglas son independientes de **Enable Roleplay Stats** (Activar Estadísticas de Roleplay). Una partida con las reglas propias de Marinara las ignora. Una partida con un conjunto de reglas usa la ficha en lugar de los Attributes de arriba para sus pruebas.

<a id="how-agents-update-your-stats"></a>

## Cómo los agentes actualizan tus estadísticas

La sección **Game stats** define el estado inicial del chat. Los agentes solo actualizan los valores que pertenecen a los trackers.

| Valor | Quién lo cambia |
| --- | --- |
| **Pools** del personaje, como HP | El agente **Character Tracker**, a partir del combate, la curación y los eventos de la historia. No sigue la persona del jugador. |
| **Persona Status Bars** | El agente **Persona Stats**, después de cada mensaje. |
| **Pools** de la persona, como HP | El agente **Persona Stats**, si **RPG pools** está activado en **Persona fields**. Cada chat empieza con los valores de aquí. |
| **Tracker Custom Fields** | En los personajes, el agente **Character Tracker**. En tu persona, el agente **Persona Stats**, si **Custom fields** está activado en **Persona fields**. |
| **Roleplay Stats** (Estadísticas de Roleplay), como STR y DEX | Ningún agente. Se envían con la tarjeta para el combate y Game Mode, y para las tiradas opcionales en Roleplay o Game Mode. |

Si no activas el agente correspondiente, los valores de los trackers se quedan en los predeterminados que definiste. La sección **Game stats** por sí sola no actualiza nada durante el juego. Para activar estos agentes, consulta [Referencia de agentes descargables](../agents/built-in-agents.md).

## Cómo se muestran las estadísticas en el HUD

Las estadísticas activadas aparecen en el HUD durante un chat. El HUD es el panel pequeño que muestra tus valores en vivo. Las barras se muestran como gradientes con código de color. Una barra de estado también muestra la etiqueta de su [rango](#say-what-a-status-bar-means) actual, y los dos extremos cuando su mínimo no es 0. Consulta [HUD y trackers](../roleplay/hud-and-trackers.md) para saber cómo mover u ocultar el HUD.

## Guías relacionadas

- [Crear y editar personajes](creating-and-editing-characters.md)
- [Personas](personas.md)
- [HUD y trackers](../roleplay/hud-and-trackers.md)
- [Referencia de agentes descargables](../agents/built-in-agents.md)
