# Fondos de Roleplay

Un chat de Roleplay muestra una imagen de escena completa detrás de tus mensajes. Puedes dejar que el agente **Background** (Fondo) la elija después de cada respuesta, crear una nueva a mano o fijar una imagen a un solo chat. Cuando la imagen cambia, Marinara hace un fundido de la antigua a la nueva.

La generación de imágenes no es obligatoria. Sin una cuenta de generación de imágenes, el fondo es un color sólido y el chat funciona como texto.

Los lugares fijados y los de la galería cambian la imagen por su cuenta solo cuando Marinara sabe dónde transcurre la historia: por la ubicación del agente **World State** o por **World Maps**. Sin ninguno de los dos, el agente Background sigue viendo los fondos de la galería según sus lugares.

## Fijar un fondo para un solo chat

Usa esto para mantener una imagen detrás del chat que tienes abierto, en lugar de dejar que el agente elija. Solo cambia ese chat.

1. Abre el chat. Luego abre **Settings → Appearance** (Configuración → Apariencia) y busca **Backgrounds** (Fondos).
2. En **Chat Background** (Fondo del chat), elige una imagen subida o uno de los fondos de tus recursos de juego.

Ves la imagen detrás de tus mensajes. Para volver al fondo predeterminado, haz clic en **Remove** (Quitar) junto a **Chat Background**.

¿Todavía no tienes imágenes? Sube una primero. Consulta [Fondos del chat](../appearance/chat-backgrounds.md).

## Dejar que el agente Background elija el fondo

El agente **Background** es un ayudante que se ejecuta junto con las respuestas. Después de cada respuesta, lee la escena actual y elige, de entre todos tus fondos, la imagen que mejor encaja. Solo elige imágenes existentes. El agente **Illustrator** (Ilustrador) crea imágenes nuevas automáticamente.

1. Abre tu chat de Roleplay.
2. Abre **Chat Settings** (Ajustes del chat) con el botón de controles deslizantes del chat.
3. Abre **Agents** (Agentes) y activa **Enable Agents**.
4. Añade el agente **Background**.

Ahora el fondo cambia por sí solo a medida que la historia se mueve entre lugares.

El agente lee texto, no imágenes, así que elige según cómo se llama cada imagen:

- **Imágenes de biblioteca**, por su nombre de archivo y etiquetas, incluidas las de carpetas.
- **Fondos de galería** de los personajes y la persona del chat, por los lugares con los que están etiquetados (como `dorm kitchen`) y su descripción.
- **Lugares fijados** en este chat, por los nombres de las imágenes que fijan.

Se omiten las imágenes cuyo nombre solo tiene letras y números aleatorios (como `70c60b32-6b8c-….jpg`) y no tienen etiquetas, porque nada indica qué lugar muestran. Añade una etiqueta de lugar o un nombre claro para que puedan elegirse. Si nada de lo listado muestra el lugar de la escena, el agente conserva la imagen actual en lugar de adivinar.

**Ajustes del chat → Fondo** explica debajo de la vista previa por qué se eligió la imagen actual. La línea desaparece si eliges una tú.

Si no funcionó: con solo uno o dos fondos, el agente sigue eligiendo esos. Añade más a tu biblioteca. Si tarda, revisa su conexión: espera a otros agentes, como Lorebook Keeper, cuando esa conexión solo procesa una solicitud a la vez.

## Reutilizar imágenes que ya tienes

Cuando Illustrator crea fondos por su cuenta y la historia llega a un lugar nuevo, primero busca un fondo que hayas fijado a ese lugar (consulta [Fijar un fondo a un lugar](#pin-a-background-to-a-place)). En un lugar fijado no pinta nada nuevo, solo versiones de la imagen fijada según el clima y la hora del día, si están activadas. Si no, busca en tu biblioteca de fondos. Una imagen sirve para un lugar cuando su nombre de archivo, o una de sus etiquetas de dos o más palabras, aparece en la ubicación de World State. Por ejemplo, `john-bedroom.png` sirve para "Smith House, John's bedroom". No importan las mayúsculas, los acentos ni "'s", y el nombre más específico tiene prioridad sobre un `bedroom.png` genérico.

Sin una ubicación de World State, el nombre del lugar que Illustrator escribe para el fondo nuevo se compara de la misma manera. Si una imagen encaja, se muestra y no se pinta nada. Solo se crea una imagen nueva para un lugar sin coincidencias.

Para asegurarte de que un lugar conserve su imagen, dale al archivo el nombre del lugar (`kitchen.png` para "Kitchen"). Una etiqueta también funciona cuando tiene dos o más palabras, como `smith house kitchen`; se ignoran las etiquetas de una sola palabra como `kitchen` o `night`, porque suelen describir el aspecto de una imagen.

<a id="weather-versions-of-backgrounds"></a>

## Versiones de fondos según el clima

Con esta opción activada, el fondo sigue el clima de la historia. Cuando empieza a llover en la posada, Illustrator vuelve a dibujar su fondo con lluvia en las ventanas. En interiores, la lluvia animada cae solo detrás de los vidrios de las ventanas, nunca por toda la habitación.

1. Abre **Chat Settings → Agents → Illustrator** (Ajustes del chat → Agentes → Illustrator).
2. Activa **Versiones de fondos según el clima**.

Necesita un modelo de imagen que pueda partir de una imagen. La mayoría puede, incluidos OpenAI, Gemini, NovelAI y ComfyUI con una entrada de imagen. Con uno que no pueda, la imagen se queda como está.

Qué ocurre:

- Cada imagen con cada clima se dibuja **una vez**. Cuando el clima vuelve a cambiar, o la historia regresa a la posada bajo la lluvia, se vuelve a mostrar la versión guardada sin costo.
- La versión se guarda junto al original como `name--wx-rain.png`. Los otros tipos son `storm`, `snow`, `blizzard`, `hail`, `fog`, `sand`, `ash`, `embers`, `blossom` y `aurora`, además de `clear` para una copia sin precipitaciones de una imagen creada originalmente con mal clima. El clima inusual recibe una versión con las palabras de la propia historia: una lluvia de meteoros es `name--wx-meteor-shower.png`.
- El tiempo despejado, soleado, nublado, ventoso y otras condiciones leves conservan la imagen normal.
- Lee el clima del agente **World State**, o de una comprobación con un modelo de decisión (abajo).
- Abarca todos los fondos de tu biblioteca, tanto si los elegiste tú como si los eligió el agente Background o los dibujó Illustrator, además de los lugares fijados y los fondos de galería que siguen a un personaje. El agente **Background** elige entre tus imágenes normales y se muestra la versión del clima correspondiente cuando existe.

<a id="windows-where-the-moving-weather-falls"></a>

### Ventanas: dónde caen los efectos climáticos animados

La primera vez que una imagen de interior recibe una versión según el clima, Illustrator también le pregunta al modelo de imagen dónde están las ventanas. Guarda la respuesta como una pequeña máscara en blanco y negro que comparten todas las versiones de esa habitación según el clima. Los efectos climáticos animados (líneas de lluvia, copos de nieve, pétalos) se dibujan entonces solo sobre el vidrio.

- Una habitación sin ventanas no recibe efectos climáticos animados, solo el color del clima y los destellos de los relámpagos.
- Una aurora, una lluvia de meteoros y otros fenómenos sin elementos que caigan permanecen estáticos: la imagen los muestra y nada se mueve sobre ella.
- Las máscaras se guardan en `backgrounds/weather-masks` dentro de tu carpeta de datos.

<a id="remake-a-weather-picture-or-its-windows"></a>

### Volver a crear una imagen del clima o sus ventanas

Mientras el chat muestra una versión según el clima, **Chat Settings → Agents → Illustrator** tiene una fila debajo de **Versiones de fondos según el clima** con el nombre del clima, como **Esta imagen de rain**:

- **Volver a crear imagen** (Volver a crear la imagen) dibuja de nuevo esta versión según el clima a partir de la imagen normal.
- **Volver a crear ventanas** (Volver a crear las ventanas) vuelve a pedirle al modelo de imagen la máscara de las ventanas. Úsalo cuando la lluvia caiga sobre los cojines o no aparezca en una ventana.
- **Sin clima animado** (Sin efectos climáticos animados) desactiva la máscara para esta habitación. Sus versiones según el clima muestran solo el color del clima y los relámpagos. **Volver a crear ventanas** la restaura.

Si no funcionó: comprueba que World State del chat muestre un **Clima**, o que la comprobación del clima de abajo esté activada, y que **Illustrator** esté agregado al chat con un modelo de imagen.

<a id="time-of-day-versions-of-backgrounds"></a>

## Versiones de fondos según la hora del día

Con esta opción, el fondo sigue el reloj de la historia. Cuando cae la noche en la posada, Illustrator repinta su fondo de noche: cielo oscuro fuera y lámparas y velas encendidas. El lugar, la distribución y la cámara siguen iguales; solo cambia la luz.

1. Abre **Ajustes del chat → Agentes → Illustrator**.
2. Activa **Versiones de fondos por hora del día**.

Como las versiones de clima, necesita un modelo que pueda partir de una imagen.

Qué ocurre:

- Hay cuatro horas: **Amanecer**, **De día**, **Atardecer** y **Noche**. La hora de World State decide: tiene prioridad un reloj (`7:40 PM`, `21:15`); si no, palabras como «anochecer», «medianoche» o «temprano por la mañana». Antes de las 5 y desde las 20 es noche; de 5 a 7, amanecer; de 7 a 17, día; y de 17 a 20, atardecer.
- Se considera que la imagen muestra la hora a la que se pintó. Illustrator recuerda ese dato para sus imágenes. Para otras, cuenta una palabra de hora en el nombre o una etiqueta (`tavern-night.png`, `#sunset`); el resto se considera de día. Así, una imagen diurna recibe una versión nocturna y una pintada de noche recibe una diurna, nunca otra nocturna.
- Cada combinación de imagen y hora se pinta **una vez** y se vuelve a mostrar gratis. Las versiones se guardan junto al original como `name--tod-night.png` (también `--tod-dawn`, `--tod-day` y `--tod-sunset`).
- Si también activas las versiones de clima, una imagen cubre ambas cosas: lluvia de noche es `name--wx-rain--tod-night.png`, pintada una vez desde la imagen simple. Si solo cambia el clima, se mantiene la hora, y viceversa.
- La hora se comprueba después de cada respuesta, no solo en el intervalo de Illustrator, por lo que la imagen nocturna aparece en cuanto el reloj de World State llega a la noche. Esto solo ocurre con la hora: un lugar nuevo sigue esperando al turno de Illustrator o a la comprobación de lugar nuevo de abajo.
- El tinte del cielo, el sol, la luna y las estrellas superpuestos pierden protagonismo sobre estas versiones, porque la imagen ya tiene su cielo.
- Sin hora de World State, una comprobación del modelo de decisión puede detectarla (abajo).

Mientras se muestra una versión de hora del día, aparece la misma fila que para el clima, como **Esta imagen de Noche**, con **Volver a crear imagen**.

En el selector **Fondos**, las versiones aparecen debajo de su imagen original; la tarjeta indica cuántas hay. Pulsa **Versiones** junto al recuento de fondos para mostrar cada versión como una tarjeta independiente.

<a id="check-every-reply-with-a-decision-model"></a>

## Comprobar cada respuesta con un modelo de decisión

Illustrator normalmente solo revisa la escena según su intervalo de ejecución, así que un lugar nuevo puede esperar varias respuestas hasta recibir su fondo. Un [modelo de decisión](../connections/decision-models.md), un modelo pequeño que responde sí o no, puede comprobar cada respuesta en su lugar.

Antes de empezar: elige un modelo de decisión en **Conexiones** y activa **Generar fondos de escena**, **Versiones de fondos según el clima**, **Versiones de fondos por hora del día** o cualquier combinación.

1. Abre **Chat Settings → Agents → Illustrator**.
2. En **Comprobaciones del modelo de decisión**, elige una comprobación, como **La escena pasó a un lugar nuevo**, **Cambió el clima** o **Cambió la hora del día**, o todas las activadas, como **Nuevo lugar, cambios de clima y hora**. Solo aparecen comprobaciones de ajustes activados. De forma predeterminada está en **Desactivado**.

Después de cada respuesta:

- La comprobación de lugar nuevo pregunta si el mensaje más reciente traslada la escena a un lugar nuevo. Un sí hace que el lugar reciba un fondo, reutilizando uno que ya tengas cuando sea posible. El modelo de prompts solo escribe un fondo nuevo después de un sí.
- La comprobación del clima pregunta si el clima cambia en el mensaje más reciente. Un sí muestra o dibuja la versión del fondo actual según el clima. Si World State no indica un clima, el modelo de decisión también elige el tipo de clima.
- La comprobación de hora pregunta si cambia la hora del día en el último mensaje. Un sí muestra o pinta la versión correspondiente del fondo actual. Sin hora de World State, el modelo de decisión también elige amanecer, día, atardecer o noche.
- Las comprobaciones solo agregan oportunidades para actuar. La ejecución propia de Illustrator y los cambios de ubicación de World State siguen contando.
- Si no hay respuesta (por falta de modelo, tiempo de espera agotado o un error), se omite la comprobación.

Si no funcionó: sin un modelo de decisión elegido, la lista aparece desactivada e indica dónde elegir uno.

## Generar un fondo a mano

Marinara construye un prompt de imagen a partir de la escena (género, ambientación, ubicación, clima y hora) y crea un fondo nuevo.

Antes de empezar: instala el agente **Illustrator** y asígnale una cuenta de generación de imágenes, o marca una cuenta de generación de imágenes como predeterminada. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md). No necesitas añadir Illustrator al chat.

1. Abre **Chat Settings** con el botón de controles deslizantes del chat y despliega **Gallery** (Galería).
2. Haz clic en **Background**. Muestra **Generating...** (Generando...) mientras trabaja, y la Gallery dice "Illustrator is generating a background image for this scene." (Illustrator está generando una imagen de fondo para esta escena).
3. Espera a que termine. La nueva imagen se añade a tu biblioteca de fondos y se aplica a la escena.

La generación manual usa la cuenta de imágenes del agente Illustrator y, después, tu cuenta de generación de imágenes predeterminada. Funciona en los modos Roleplay y Game, no en Conversation.

Si no funcionó: el mensaje "Choose an image generation connection for the Illustrator agent, or mark one as the default image connection." (Elige una conexión de generación de imágenes para el agente Illustrator, o marca una como la conexión de imágenes predeterminada) significa que Marinara no encontró ninguna cuenta de imágenes. Configura una y vuelve a intentarlo. Si falta el botón **Background**, Illustrator no está instalado.

<a id="make-a-weather-or-time-of-day-version-yourself"></a>

## Crear tú mismo una versión de clima u hora del día

Tu imagen muestra el dormitorio de día, pero la historia empieza allí de noche y con lluvia. No tienes que esperar a Illustrator:

1. Abre **Ajustes del chat** con el botón de controles deslizantes del chat y despliega **Fondo**. El chat debe tener un fondo seleccionado.
2. En **Crear una versión de este fondo**, elige **Clima** y **Hora del día**. **Tal como se pintó** conserva esa parte tal como aparece en la imagen.
3. Haz clic en **Crear versión**.

La cuenta de imágenes de Illustrator vuelve a pintar la imagen a partir de la original, también si es de la galería, y el chat muestra la nueva versión. Se guarda en tu biblioteca de fondos para que la historia la use después sin volver a crearla. Si esa versión ya existe, se muestra de inmediato. La cuenta de imágenes debe poder partir de una imagen.

<a id="pin-a-background-to-a-place"></a>

## Fijar un fondo a un lugar

Usa esto cuando un lugar de tu historia deba verse siempre igual: la habitación de John siempre muestra `john-bedroom` y tu propia habitación siempre muestra `my-bedroom`. Cuando la historia llega a un lugar fijado, se muestra su imagen, sin importar lo que hubiera elegido el agente Background.

1. Abre **Chat Settings** con el botón de controles deslizantes del chat y abre **Background**.
2. En **Pinned places** (Lugares fijados), haz clic en **Add place** (Agregar lugar).
3. Haz clic en la imagen vacía y elige el fondo. Escribe el lugar tal como lo escribe la historia, por ejemplo `John's bedroom`.
4. Opcional: debajo, añade otros nombres que la historia podría usar, separados por comas, como `John's room, the master bedroom`.

Más rápido: cuando la historia esté en un lugar y se muestre la imagen correcta, haz clic en **Pin this picture to "John's bedroom"** (Fijar esta imagen a "John's bedroom").

Cómo se distinguen los lugares:

- El nombre más específico tiene prioridad. `John's bedroom` y `{{user}}'s bedroom` nunca se confunden, y un fondo fijado simplemente a `bedroom` solo se usa para habitaciones que nadie haya fijado.
- Una o dos palabras intermedias no impiden la coincidencia: "John's guest bedroom" coincide con `John's bedroom`, salvo que otro fondo fijado nombre ese lugar exactamente.
- `{{user}}` es el nombre de tu persona y `{{char}}` el de cualquier personaje del chat, así que `{{user}}'s bedroom` coincide con "Alyssa's bedroom".
- "My" y "our" pertenecen a quien escribió el mensaje. Cuando la respuesta de John dice que la historia está en "my bedroom", es la habitación de John; "your bedroom" en su respuesta es la tuya. En tu propio mensaje, "your bedroom" es la del personaje cuando solo hay uno en el chat.
- Las mayúsculas, los acentos y los apóstrofos no importan. Los nombres coinciden con palabras completas: `John` nunca coincide con "Johnson".
- Con **World Maps**, elige el lugar de la lista **World Maps place** (Lugar de World Maps). Un edificio fijado también abarca sus habitaciones que no tengan un fondo fijado propio.

Qué ocurre:

- La imagen se muestra una vez al llegar. Si eliges otro fondo a mano mientras estás allí, el tuyo permanece hasta que la historia se traslada a otro lugar.
- En un lugar fijado, el agente Background no puede cambiar la imagen e Illustrator no pinta un fondo nuevo para él.
- Necesita la ubicación del agente **World State** (Estado del mundo) o World Maps. Al pie de la lista se muestra dónde está ahora la historia, y **Here** (Aquí) marca el fondo fijado en uso. Los fondos fijados funcionan en los chats de Roleplay.

Si no funcionó: comprueba que **Story is at** (La historia está en), debajo de la lista, muestre el lugar y que uno de los nombres del fondo fijado aparezca allí.

### Fondos que acompañan a un personaje

Una imagen de la **Gallery** de un personaje (o una persona) etiquetada como fondo aparece en todos los chats en los que esté ese personaje, sin tener que fijarla en cada chat.

1. Abre la **Gallery** del personaje, haz clic en el botón de etiqueta de una imagen y elige **Use as background** (Usar como fondo).
2. Escribe los lugares que muestra, separados por comas, como `{{char}}'s bedroom, {{char}}'s room`. En la galería de un personaje, `{{char}}` es ese personaje; en la de una persona, `{{user}}` es esa persona. Déjalo vacío si la imagen no representa un lugar concreto.

Las imágenes que nombran lugares funcionan como lugares fijados en todos los chats con ese personaje y aparecen en **Pinned places** dentro de **Chat Settings → Background** (Ajustes del chat → Fondo). Un fondo fijado en el propio chat tiene prioridad sobre una imagen de galería con el mismo nombre.

## Tu biblioteca y el desenfoque

Las imágenes entre las que eliges están en la misma sección **Backgrounds**. La importación, las etiquetas, el cambio de nombre, la eliminación, el control deslizante **Background Blur** (Desenfoque del fondo) y el fondo predeterminado para los chats de Roleplay nuevos se explican en [Fondos del chat](../appearance/chat-backgrounds.md).

## Guías relacionadas

- [Fondos del chat](../appearance/chat-backgrounds.md): la biblioteca de imágenes subidas y los controles de apariencia.
- [Fondos de escena](../media/scene-backgrounds.md): arte de escena con IA creado desde tu Gallery.
- [Roleplay Mode: primeros pasos](getting-started.md): el escenario de Roleplay, los sprites y el HUD.
