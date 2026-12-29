# Fondos de Roleplay

Un chat de Roleplay muestra una imagen de escena completa detrás de tus mensajes. Puedes dejar que el agente **Background** (Fondo) la elija después de cada respuesta, crear una nueva a mano o elegir una imagen para un solo chat. Cuando la imagen cambia, Marinara hace un fundido de la antigua a la nueva.

La generación de imágenes no es obligatoria. Sin una cuenta de generación de imágenes, el fondo es un color sólido y el chat funciona como texto.

Los lugares fijados y los fondos de galería con etiquetas cambian la imagen automáticamente solo cuando Marinara sabe dónde transcurre la historia: por la ubicación del agente **World State** o por **World Maps**. Sin ninguno de los dos, el agente Background sigue viendo los fondos de la galería según sus lugares.

## Fijar un fondo para un solo chat

Usa esto para mantener una imagen detrás del chat que tienes abierto, en lugar de dejar que el agente elija. Solo cambia ese chat.

1. Abre el chat, luego abre **Chat settings** (Ajustes del chat) con el botón de controles deslizantes del chat y despliega **Background** (Fondo).
2. Haz clic en **Choose from library** (Elegir de la biblioteca) y elige una imagen subida o uno de los fondos de los recursos de juego.

Ves la imagen detrás de tus mensajes. Para volver al fondo predeterminado, haz clic en **Reset to default** (Restablecer al predeterminado) en la vista previa. **Settings → Appearance → Backgrounds** (Configuración → Apariencia → Fondos) tiene el mismo selector. Para las subidas, carpetas, etiquetas y el fondo predeterminado para los chats de Roleplay nuevos, consulta [Fondos del chat](../appearance/chat-backgrounds.md).

## Dejar que el agente Background elija el fondo

El agente **Background** es un ayudante que se ejecuta junto con las respuestas. Después de cada respuesta, lee la escena actual y elige, de entre todos tus fondos, la imagen que mejor encaja. Solo elige imágenes existentes. El agente **Illustrator** (Ilustrador) crea imágenes nuevas automáticamente.

Antes de empezar: instala **Background** desde **Agents → Agent organizer** (Agentes → Organizador de agentes).

1. Abre tu chat de Roleplay.
2. Abre **Chat settings** (Ajustes del chat) con el botón de controles deslizantes del chat.
3. Abre **Agents** (Agentes) y activa **Enable agents**.
4. Añade el agente **Background**.

Ahora el fondo cambia por sí solo a medida que la historia se mueve entre lugares.

El agente lee texto, no imágenes, así que elige una imagen según estos nombres y etiquetas:

- **Imágenes de biblioteca**, por su nombre de archivo y etiquetas, incluidas las de carpetas.
- **Fondos de galería** de los personajes y la persona del chat, por los lugares con los que están etiquetados (como `dorm kitchen`) y su descripción.
- **Lugares fijados** en este chat. El agente usa los nombres de los lugares como nombres de las imágenes fijadas.

Se omiten las imágenes cuyo nombre solo tiene letras y números aleatorios (como `70c60b32-6b8c-….jpg`) y no tienen etiquetas, porque nada indica qué lugar muestran. Añade una etiqueta de lugar o un nombre claro para que puedan elegirse. Si ninguna de tus imágenes muestra el lugar de la escena, el agente conserva la imagen actual en lugar de adivinar.

**Ajustes del chat → Fondo** explica debajo de la vista previa por qué se eligió la imagen actual. La línea desaparece si eliges una tú.

Si no funcionó: con solo uno o dos fondos, el agente sigue eligiendo esos. Añade más a tu biblioteca. Si tarda, revisa la conexión del agente: si solo procesa una solicitud a la vez, el agente Background espera a que terminen otros agentes, como Lorebook Keeper.

## Reutilizar imágenes que ya tienes

Cuando Illustrator crea fondos por su cuenta y la historia llega a un lugar nuevo, primero busca un fondo que hayas fijado a ese lugar (consulta [Fijar un fondo a un lugar](#pin-a-background-to-a-place)). En un lugar fijado, Illustrator no pinta un fondo nuevo. Solo pinta versiones de la imagen fijada según el clima y la hora del día, si esos ajustes están activados. Si no, busca en tu biblioteca de fondos. Una imagen sirve para un lugar cuando su nombre de archivo, o una de sus etiquetas de dos o más palabras, aparece en la ubicación de World State. Por ejemplo, `john-bedroom.png` sirve para "Smith House, John's bedroom". No importan las mayúsculas, los acentos ni "'s", y el nombre más específico tiene prioridad sobre un `bedroom.png` genérico.

Sin una ubicación de World State, el nombre del lugar que Illustrator escribe para el fondo nuevo se compara de la misma manera. Si una imagen coincide con el lugar, Marinara la muestra y no pinta una nueva. Solo se crea una imagen nueva para un lugar sin coincidencias.

Para asegurarte de que un lugar conserve su imagen, dale al archivo el nombre del lugar (`kitchen.png` para "Kitchen"). Una etiqueta también funciona cuando tiene dos o más palabras, como `smith house kitchen`; se ignoran las etiquetas de una sola palabra como `kitchen` o `night`, porque suelen describir el aspecto de una imagen.

<a id="weather-versions-of-backgrounds"></a>

## Versiones de fondos según el clima

Con esta opción activada, el fondo sigue el clima de la historia. Cuando empieza a llover en la posada, Illustrator vuelve a dibujar su fondo con lluvia en las ventanas. En interiores, la lluvia animada cae solo detrás de los vidrios de las ventanas, nunca por toda la habitación.

1. Abre **Chat settings → Agents → Illustrator** (Ajustes del chat → Agentes → Illustrator).
2. Activa **Versiones de fondos según el clima**.

Necesita un modelo de imagen que pueda partir de una imagen. La mayoría puede, incluidos OpenAI, Gemini, NovelAI y ComfyUI con una entrada de imagen. Con uno que no pueda, la imagen se queda como está.

Qué ocurre:

- Cada imagen con cada clima se dibuja **una vez**. Cuando vuelve el mismo clima en el mismo lugar, por ejemplo cuando la historia regresa a la posada bajo la lluvia, Marinara vuelve a mostrar la versión guardada sin costo.
- La versión se guarda junto al original como `name--wx-rain.png`. Los otros tipos son `storm`, `snow`, `blizzard`, `hail`, `fog`, `sand`, `ash`, `embers`, `blossom` y `aurora`, además de `clear` para una copia sin precipitaciones de una imagen creada originalmente con mal clima. El clima inusual recibe una versión con las palabras de la propia historia: una lluvia de meteoros es `name--wx-meteor-shower.png`.
- El tiempo despejado, soleado, nublado, ventoso y otras condiciones leves conservan la imagen normal.
- Illustrator lee el clima del agente **World State**, o de una comprobación con un modelo de decisión (abajo).
- Las versiones según el clima funcionan con todos los fondos de tu biblioteca, tanto si los elegiste tú como si los eligió el agente Background o los dibujó Illustrator. También funcionan con los lugares fijados y los fondos de galería que siguen a un personaje. El agente **Background** elige entre tus imágenes normales y se muestra la versión del clima correspondiente cuando existe.

<a id="windows-where-the-moving-weather-falls"></a>

### Ventanas: dónde caen los efectos climáticos animados

La primera vez que una imagen de interior recibe una versión según el clima, Illustrator también le pregunta al modelo de imagen dónde están las ventanas. Marinara guarda la respuesta como una pequeña plantilla en blanco y negro (una máscara que marca el vidrio), y todas las versiones de esa habitación según el clima la usan. Los efectos climáticos animados (líneas de lluvia, copos de nieve, pétalos) se dibujan entonces solo sobre el vidrio.

- Una habitación sin ventanas no recibe efectos climáticos animados, solo el color del clima y los destellos de los relámpagos.
- Una aurora, una lluvia de meteoros y otros fenómenos sin elementos que caigan permanecen estáticos: la imagen los muestra y nada se mueve sobre ella.
- Las máscaras se guardan en `backgrounds/weather-masks` dentro de tu carpeta de datos.

<a id="remake-a-weather-picture-or-its-windows"></a>

### Volver a crear una imagen del clima o sus ventanas

Mientras el chat muestra una versión según el clima, **Chat settings → Agents → Illustrator** tiene una fila debajo de **Versiones de fondos según el clima** con el nombre del clima, como **Esta imagen de rain**:

- **Volver a crear imagen** (Volver a crear la imagen) dibuja de nuevo esta versión según el clima a partir de la imagen normal.
- **Volver a crear ventanas** (Volver a crear las ventanas) vuelve a pedirle al modelo de imagen la máscara de las ventanas. Úsalo cuando la lluvia caiga sobre los cojines o no aparezca en una ventana.
- **Sin clima animado** (Sin efectos climáticos animados) desactiva la máscara para esta habitación. Sus versiones según el clima muestran solo el color del clima y los relámpagos. **Volver a crear ventanas** vuelve a activar los efectos climáticos animados.

Si no funcionó: comprueba que World State del chat muestre un **Clima**, o que la comprobación del clima de abajo esté activada, y que **Illustrator** esté agregado al chat con un modelo de imagen.

<a id="time-of-day-versions-of-backgrounds"></a>

## Versiones de fondos según la hora del día

Con esta opción activada, el fondo sigue el reloj de la historia. Cuando cae la noche en la posada, Illustrator repinta su fondo de noche: el cielo exterior está oscuro y las lámparas y las velas están encendidas. El lugar, la distribución y el ángulo de la cámara siguen iguales. Solo cambia la luz.

1. Abre **Ajustes del chat → Agentes → Illustrator**.
2. Activa **Versiones de fondos por hora del día**.

Como las versiones de clima, necesita un modelo que pueda partir de una imagen.

Qué ocurre:

- Hay cuatro momentos del día: **Amanecer**, **De día**, **Atardecer** y **Noche**. La hora de World State determina cuál se usa. Marinara lee primero una hora de reloj (`7:40 PM`, `21:15`). Si no hay una, lee palabras como "anochecer", "medianoche" o "temprano por la mañana". Antes de las 5 y desde las 20 es noche; de 5 a 7, amanecer; de 7 a 17, día; y de 17 a 20, atardecer.
- Marinara considera que la imagen muestra la hora del día para la que se pintó. Illustrator registra esa hora para las imágenes que pinta. Para las demás, Marinara usa una palabra que indica la hora del día en el nombre del archivo o en una etiqueta (`tavern-night.png`, `#sunset`). Si una imagen no tiene ninguna, se considera de día. Así, una imagen diurna recibe una versión nocturna y una pintada de noche recibe una diurna, nunca otra nocturna.
- Cada combinación de imagen y hora se pinta **una vez** y se vuelve a mostrar gratis. Las versiones se guardan junto al original como `name--tod-night.png` (también `--tod-dawn`, `--tod-day` y `--tod-sunset`).
- Si también activas las versiones de clima, una imagen cubre ambas cosas: lluvia de noche es `name--wx-rain--tod-night.png`, pintada una vez desde la imagen simple. Si solo cambia el clima, la hora del día sigue siendo la misma, y viceversa.
- La hora se comprueba después de cada respuesta, no solo en el intervalo de Illustrator, por lo que la imagen nocturna aparece en cuanto el reloj de World State llega a la noche. Solo un cambio de hora funciona así. Un lugar nuevo sigue esperando a la siguiente ejecución de Illustrator (o a la comprobación de lugar nuevo que se describe abajo).
- Marinara no dibuja su tinte del cielo, su sol, su luna ni sus estrellas sobre una versión de hora del día, porque la imagen ya tiene su propio cielo.
- Sin hora de World State, una comprobación del modelo de decisión puede detectarla (abajo).

Mientras se muestra una versión de hora del día, aparece la misma fila que para el clima, como **Esta imagen de Noche**, con **Volver a crear imagen**.

En el selector **Fondos**, las versiones se agrupan debajo de su imagen original, y la tarjeta de esa imagen indica cuántas versiones hay. Pulsa **Versiones** junto al recuento de fondos para mostrar cada versión como una tarjeta independiente.

<a id="check-every-reply-with-a-decision-model"></a>

## Comprobar cada respuesta con un modelo de decisión

Illustrator normalmente solo revisa la escena según su intervalo de ejecución, así que un lugar nuevo puede esperar varias respuestas hasta recibir su fondo. Un [modelo de decisión](../connections/decision-models.md), un modelo pequeño que responde sí o no, puede comprobar cada respuesta en su lugar.

Antes de empezar: elige un modelo de decisión en **Conexiones** y activa **Generar fondos de escena**, **Versiones de fondos según el clima**, **Versiones de fondos por hora del día** o cualquier combinación.

1. Abre **Chat settings → Agents → Illustrator**.
2. En **Comprobaciones del modelo de decisión**, elige una comprobación, como **La escena pasó a un lugar nuevo**, **Cambió el clima** o **Cambió la hora del día**, o todas las activadas, como **Nuevo lugar, cambios de clima y hora**. Solo aparecen comprobaciones de ajustes activados. De forma predeterminada está en **Desactivado**.

Después de cada respuesta:

- La comprobación de lugar nuevo pregunta si el mensaje más reciente traslada la escena a un lugar nuevo. Si la respuesta es sí, Marinara establece un fondo para el lugar nuevo y reutiliza uno que ya tengas cuando sea posible. El modelo de prompts escribe un prompt para un fondo nuevo solo después de un sí.
- La comprobación del clima pregunta si el clima cambia en el mensaje más reciente. Un sí muestra o dibuja la versión del fondo actual según el clima. Si World State no indica un clima, el modelo de decisión también elige el tipo de clima.
- La comprobación de hora pregunta si cambia la hora del día en el último mensaje. Un sí muestra o pinta la versión correspondiente del fondo actual. Sin hora de World State, el modelo de decisión también elige amanecer, día, atardecer o noche.
- Las comprobaciones solo añaden momentos en los que Marinara puede actuar. La ejecución programada de Illustrator y los cambios de ubicación de World State siguen funcionando como antes.
- Si no hay respuesta (por falta de modelo, tiempo de espera agotado o un error), se omite la comprobación.

Si no funcionó: sin un modelo de decisión elegido, la lista aparece desactivada e indica dónde elegir uno.

## Generar un fondo a mano

Haz clic en **Background** en la sección **Gallery** (Galería) de **Chat settings** para crear un fondo nuevo a partir de la escena actual. Necesita que el agente **Illustrator** esté instalado (no añadido al chat) y una cuenta de imágenes. La nueva imagen se añade a tu biblioteca de fondos y se aplica a la escena. Para ver los pasos y qué hacer si falla, consulta [Generar y aplicar un fondo desde la Gallery](../media/scene-backgrounds.md#generating-and-applying-a-background-from-the-gallery).

<a id="make-a-weather-or-time-of-day-version-yourself"></a>

## Crear tú mismo una versión de clima u hora del día

Tu imagen muestra el dormitorio de día, pero la historia empieza allí de noche y con lluvia. No tienes que esperar a Illustrator:

1. Abre **Ajustes del chat** con el botón de controles deslizantes del chat y despliega **Fondo**. El chat debe tener un fondo seleccionado.
2. En **Crear una versión de este fondo**, elige **Clima** y **Hora del día**. **Tal como se pintó** conserva esa parte tal como aparece en la imagen.
3. Haz clic en **Crear versión**.

La cuenta de imágenes de Illustrator vuelve a pintar la imagen a partir de la original, también si es de la galería, y el chat muestra la nueva versión. Se guarda en tu biblioteca de fondos para que la historia la use después sin volver a crearla. Si esa versión ya existe, se muestra de inmediato. La cuenta de imágenes debe poder partir de una imagen.

<a id="pin-a-background-to-a-place"></a>

## Fijar un fondo a un lugar

Usa esto cuando un lugar de tu historia deba verse siempre igual: la habitación de John siempre muestra `john-bedroom` y tu propia habitación siempre muestra `my-bedroom`. Cuando la historia llega a un lugar fijado, Marinara muestra la imagen de ese lugar, aunque el agente Background hubiera elegido otra.

1. Abre **Chat settings** con el botón de controles deslizantes del chat y abre **Background**.
2. En **Pinned places** (Lugares fijados), haz clic en **Add place** (Agregar lugar).
3. Haz clic en la imagen vacía y elige el fondo. Escribe el lugar tal como lo escribe la historia, por ejemplo `John's bedroom`.
4. Opcional: debajo, añade otros nombres que la historia podría usar, separados por comas, como `John's room, the master bedroom`.

Una forma más rápida: cuando la historia esté en un lugar y se muestre la imagen correcta, haz clic en **Pin this picture to "John's bedroom"** (Fijar esta imagen a "John's bedroom").

Cómo se distinguen los lugares:

- El nombre más específico tiene prioridad. `John's bedroom` y `{{user}}'s bedroom` nunca se confunden, y un fondo fijado simplemente a `bedroom` solo se aplica a las habitaciones que no tengan un fondo fijado propio.
- Una o dos palabras intermedias no impiden la coincidencia: "John's guest bedroom" coincide con `John's bedroom`, salvo que otro fondo fijado nombre ese lugar exactamente.
- `{{user}}` es el nombre de tu persona y `{{char}}` el de cualquier personaje del chat, así que `{{user}}'s bedroom` coincide con "Alyssa's bedroom".
- "My" y "our" se refieren a quien escribió el mensaje. Cuando la respuesta de John dice que la historia está en "my bedroom", es la habitación de John; "your bedroom" en su respuesta es la tuya. En tu propio mensaje, "your bedroom" es la del personaje cuando solo hay uno en el chat.
- Las mayúsculas, los acentos y los apóstrofos no importan. Los nombres coinciden con palabras completas: `John` nunca coincide con "Johnson".
- Con **World Maps**, elige el lugar de la lista **World Maps place** (Lugar de World Maps). Un edificio fijado también abarca sus habitaciones que no tengan un fondo fijado propio.

Qué ocurre:

- Marinara cambia a la imagen fijada una vez, cuando la historia llega al lugar. Si después eliges otro fondo a mano, tu elección se mantiene hasta que la historia se traslada a otro lugar.
- En un lugar fijado, el agente Background no puede cambiar la imagen e Illustrator no pinta un fondo nuevo para él.
- Necesita la ubicación del agente **World State** (Estado del mundo) o World Maps. Al pie de la lista se muestra dónde está ahora la historia, y **Here** (Aquí) marca el fondo fijado en uso. Los fondos fijados funcionan en los chats de Roleplay.

Si no funcionó: comprueba que **Story is at** (La historia está en), debajo de la lista, muestre el lugar y que uno de los nombres del fondo fijado aparezca allí.

### Fondos que acompañan a un personaje

Una imagen de la **Gallery** de un personaje (o una persona) etiquetada como fondo aparece en todos los chats en los que esté ese personaje, sin tener que fijarla en cada chat.

1. Abre la **Gallery** del personaje, haz clic en el botón de etiqueta de una imagen y elige **Use as background** (Usar como fondo).
2. Escribe los lugares que muestra, separados por comas, como `{{char}}'s bedroom, {{char}}'s room`. En la galería de un personaje, `{{char}}` es ese personaje; en la de una persona, `{{user}}` es esa persona. Déjalo vacío si la imagen no representa un lugar concreto.

Los fondos de galería que nombran lugares funcionan como lugares fijados en todos los chats con ese personaje y aparecen en **Pinned places** dentro de **Chat settings → Background** (Ajustes del chat → Fondo). Si un fondo fijado en el chat y una imagen de galería usan el mismo nombre de lugar, tiene prioridad el fondo fijado en el chat.

## Tu biblioteca y el desenfoque

El agente Background elige imágenes de tu biblioteca de fondos. Para importar, etiquetar, renombrar o eliminar imágenes, ajustar el control deslizante **Background blur** (Desenfoque del fondo) o elegir el fondo predeterminado para los chats de Roleplay nuevos, consulta [Fondos del chat](../appearance/chat-backgrounds.md).

## Guías relacionadas

- [Fondos del chat](../appearance/chat-backgrounds.md): la biblioteca de imágenes subidas y los controles de apariencia.
- [Fondos de escena](../media/scene-backgrounds.md): arte de escena con IA creado desde tu Gallery.
- [Roleplay mode: primeros pasos](getting-started.md): el escenario de Roleplay, los sprites y el HUD.
