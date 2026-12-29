# Emojis, stickers y GIF personalizados

Sube tus propios emojis y stickers, busca GIF y controla qué emojis y stickers personalizados puede usar un personaje en sus respuestas. Estas herramientas funcionan solo en Conversation mode (modo Conversación). Roleplay y Game mode tienen el selector de emoji simple.

## Dónde encontrar estas herramientas

En un chat de Conversation, haz clic en el botón redondo de carita sonriente **Emoji, GIFs, stickers & tools** junto al cuadro de mensaje. Encima se abre un panel (una hoja sobre el teclado en un teléfono). Sus pestañas son:

- **Emoji**: la cuadrícula de emoji estándar, más una pestaña con estrella **Custom emojis** para tus imágenes subidas.
- **GIFs**: búsqueda de GIF en vivo. No está cuando la app del teléfono ejecuta Marinara en el propio teléfono.
- **Kaomoji**: caras de texto como `(^_^)`.
- **Stickers**: tus stickers subidos.
- **Tools**: **Translate draft** (Traducir borrador) y tus respuestas rápidas cuando están activadas.

## Subir un emoji personalizado

Un emoji personalizado es una imagen pequeña que subes una vez y usas en cualquier chat de Conversation. En un mensaje que escribes se usa como un shortcode: el nombre entre dos puntos, como `:kekw:`.

1. Abre el panel, ve a **Emoji** y luego a la pestaña con estrella **Custom emojis**.
2. Haz clic en **Upload** y elige uno o más archivos de imagen.
3. En el cuadro de diálogo **Name this emoji**, escribe un nombre y haz clic en **Add**.

El emoji aparece en la cuadrícula **Custom emojis**.

Reglas:

- Un nombre tiene de 1 a 32 caracteres: letras minúsculas, números y guiones bajos. La app cambia los demás caracteres por ti.
- La imagen puede medir como máximo 256 por 256 píxeles. Los archivos GIF animados funcionan y se reproducen en el chat.
- Los nombres deben ser únicos. Un nombre ya usado muestra `An emoji named ":name:" already exists.`

Si no funcionó: comprueba el nombre y el tamaño de la imagen con las reglas de arriba.

## Usar un emoji personalizado

Haz clic en un icono de la cuadrícula **Custom emojis**. Esto inserta su shortcode en tu mensaje y no lo envía. También puedes escribir el shortcode, en minúsculas, exactamente como se guardó.

En un chat de Conversation, un shortcode se muestra como una pequeña imagen en línea. Un mensaje formado solo por shortcodes de emoji los muestra más grandes. Si el nombre ya no existe, por ejemplo después de borrarlo, el mensaje muestra el texto sin formato `:kekw:`.

## Renombrar, borrar, exportar e importar

Haz clic en **Edit** en la parte superior de la pestaña **Custom emojis** para activar el modo de edición.

- Haz clic en un icono para abrir **Rename emoji** y luego haz clic en **Rename**.
- Haz clic en la insignia de la papelera de un icono para borrarlo. **Delete emoji** avisa de que los mensajes que lo usaron mostrarán el texto en su lugar.
- Haz clic en **Export** para descargar todos tus emojis personalizados como `marinara-custom-emojis.json`. Las imágenes van dentro del archivo.
- Haz clic en **Import** para cargar un archivo exportado. Omite los emojis que incumplen las reglas de nombre o de tamaño o que chocan con uno existente.

## Stickers personalizados

Un sticker es una imagen más grande que se muestra en su propia línea. Normalmente haces clic en él en la pestaña **Stickers**; el texto `sticker:name:` es lo que se inserta. En la pestaña **Stickers**, haz clic en **Upload** y usa **Edit**, **Export** e **Import** como con los emojis. Las diferencias:

- El cuadro de diálogo de subida es **Name this sticker**.
- La imagen más grande mide 512 por 512 píxeles (emojis: 256 por 256).
- El archivo de exportación es `marinara-custom-stickers.json`.

Para enviar un sticker, haz clic en su icono. El cuadro de diálogo **Send sticker** ofrece:

- **Send & reply**: publica el sticker como su propio mensaje y deja que el personaje responda.
- **Add to message**: pone el texto `sticker:name:` en tu mensaje para que puedas seguir escribiendo.

## Buscar GIF

La pestaña **GIFs** busca en Giphy, una biblioteca de GIF en línea. Escribe en el cuadro de búsqueda o explora la lista de tendencias, y luego haz clic en un GIF para enviarlo.

Antes de empezar: la búsqueda de GIF necesita una API key (clave de API) gratuita de Giphy. Una clave es un código secreto que permite a Marinara usar el servicio de Giphy por ti. Sin ella, la pestaña muestra una tarjeta de configuración. Definirla significa editar el archivo `.env`, que es el archivo de ajustes en texto sin formato de Marinara. Su ubicación depende de cómo instalaste Marinara (consulta [Editar el archivo .env](../CONFIGURATION.md#edit-the-env-file)).

1. Abre el panel de desarrolladores de Giphy en `https://developers.giphy.com/dashboard/`.
2. Crea una API key para una app web y cópiala.
3. Abre el archivo `.env` en un editor de texto.
4. Añade esta línea al final, con tu clave en lugar de `your_key_here`, y guarda el archivo:

   ```text
   GIPHY_API_KEY=your_key_here
   ```

5. Abre de nuevo la pestaña **GIFs**. Marinara lee la clave sin reiniciarse. Si sigues viendo la tarjeta de configuración, espera 30 segundos y abre la pestaña otra vez. Si todavía aparece, reinicia Marinara.

Los resultados de GIF usan la clasificación para adultos de Giphy. No puedes cambiarla en la app, así que los resultados pueden incluir GIF para adultos. No hay ninguna fuente de GIF solo seguros.

<a id="tag-a-gallery-image-as-an-emoji-or-sticker"></a>

## Etiquetar una imagen de la galería como emoji o sticker

Cualquier imagen de una Character gallery o una Persona gallery puede convertirse en un emoji o un sticker. Funciona solo en los chats que incluyen ese personaje o persona.

1. Abre el **Character editor** o el **Persona editor**.
2. Abre la sección **Images**, ve a **Gallery** y luego abre **Images**.
3. Pasa el cursor sobre una imagen y haz clic en el botón de etiqueta de su esquina superior izquierda.
4. Elige **Make emoji** o **Make sticker**.
5. En el cuadro de diálogo **Custom emoji** o **Custom sticker**, escribe un nombre.

El botón de etiqueta ahora muestra el nombre. Se aplican las mismas reglas de tamaño, y una imagen demasiado grande muestra un borde rojo. Para cambiarlo más tarde, haz clic en el botón de etiqueta de nuevo para ver **Rename**, una opción de cambio como **Switch to sticker**, o una opción de quitar como **Remove emoji**. La imagen también sigue siendo una imagen normal de la galería.

Un emoji o sticker de la galería es independiente de las colecciones globales del cuadro de mensaje. Si su nombre coincide con un nombre global, la versión de la galería tiene prioridad en ese chat. No se comprueba que los nombres sean únicos, así que elige un nombre distinto para cada imagen. Al cambiar un sticker a emoji, se comprueba el límite de tamaño de los emojis, por lo que un sticker de más de 256 por 256 sigue siendo un sticker.

## Preferencias de selección

Marinara le dice al personaje que responde qué emojis y stickers personalizados puede usar. Para cambiar cómo los elige, haz clic en el engranaje **Selection preferences** en la parte superior de la pestaña **Custom emojis** o **Stickers**. Ambos abren el mismo ajuste, guardado por chat.

- **Semantic** (predeterminada): ofrece los que mejor encajan con la conversación reciente. Usa un modelo pequeño en tu propia computadora. Si eso no está disponible, elige al azar. Cuando responde un solo personaje, sus propios emojis y stickers se clasifican junto con los compartidos, y se prefieren los del personaje cuando las puntuaciones son parecidas.
- **Random**: ofrece un conjunto aleatorio en cada respuesta.
- **Tool-call**: un modelo elige los adecuados en cada respuesta. Elige un modelo en **Select a model...**. Si no hay un modelo configurado o falla la llamada al modelo, Marinara usa **Semantic**. **Tool-call** también se omite cuando varios personajes responden en un mismo turno grupal.

**Max offered (each)** es cuántos nombres de emoji y cuántos nombres de sticker se ofrecen por turno. El valor predeterminado es 20, de 1 a 100.

Si un personaje escribe el nombre de un sticker como si fuera un emoji, por ejemplo `:hug:` en lugar de `sticker:hug:`, la respuesta muestra el sticker. Esto ocurre solo cuando no hay ningún emoji personalizado con ese nombre.

<a id="describe-emojis-and-stickers"></a>

### Describir emojis y stickers

Una descripción dice qué muestra un emoji o sticker y qué sensación transmite, por ejemplo "gato que se asoma por encima de una almohada; tímido, avergonzado". Resulta útil cuando el nombre no explica qué significa la imagen.

- Para escribir una, haz clic en **Edit** en la pestaña **Custom emojis** o **Stickers**, y luego en el pequeño botón de descripción de la esquina de una ficha. Para uno etiquetado en la galería, haz clic en su botón de etiqueta y elige **Add description** (Agregar descripción).
- Para que la IA las escriba, haz clic en **Edit** y luego en **Describe with AI** (Describir con IA). El modelo **Image reading** (Lectura de imágenes) mira cada imagen y escribe una descripción breve. Si algunas ya tienen una, elige **Describe only the … without** (Describir solo los que no tienen descripción) o **Describe all … again** (Volver a describirlos todos).

Antes de empezar: las descripciones de IA necesitan un modelo que pueda leer imágenes. Marinara usa el modelo **Image reading** si configuras uno en la pestaña **Jobs** (Tareas) de **Connections** (Conexiones); de lo contrario, usa el modelo de tus agentes.

Dos ajustes de **Selection preferences** las usan:

- **Use descriptions** (Usar descripciones, activado de forma predeterminada): usa la descripción además del nombre para elegir qué emojis y stickers ofrecer, en **Semantic** y **Tool-call**. No agrega nada al prompt.
- **Show descriptions to the model** (Mostrar descripciones al modelo, desactivado de forma predeterminada): también muestra la descripción de cada emoji o sticker ofrecido junto a su nombre, para que el modelo sepa qué significa. Agrega aproximadamente entre 1.000 y 1.800 tokens de entrada por respuesta con el valor predeterminado de 20 ofrecidos.

Si las descripciones solo se usan para elegir qué emojis y stickers ofrecer, el modelo no aprende qué significa un nombre. Si un nombre dice lo contrario de la sensación que transmite, como un `:fine:` sarcástico, activa **Show descriptions to the model** o **Show them to the model**.

### Mostrárselos al modelo

Normalmente, el modelo solo ve los nombres de tus emojis y stickers personalizados. Si el modelo del chat puede leer imágenes, **Show them to the model** (Mostrárselos al modelo), en el mismo panel, también le envía imágenes para que sepa qué aspecto tiene cada uno. Esto resulta especialmente útil cuando los nombres no describen la imagen.

- **Off** (Desactivado, predeterminado): solo los nombres.
- **Last message** (Último mensaje): muestra los emojis y stickers personalizados del mensaje más reciente.
- **Recent** (Recientes): muestra los de los últimos mensajes. **Messages to look at** (Mensajes que revisar) establece cuántos, de 2 a 20. El valor predeterminado es 6.

**Offered ones on the sheet** (Ofrecidos en la hoja) agrega esa cantidad de los emojis ofrecidos y esa cantidad de los stickers ofrecidos a las imágenes, de 0 a 30. El valor predeterminado es 6. En una hoja caben hasta 30 emojis y 12 stickers. Primero se añaden los que se usan en el chat, y los ofrecidos llenan el espacio restante.

El modelo recibe una imagen de emojis numerados y otra de stickers numerados en cada respuesta, con los nombres exactos en texto. Esto consume tokens de entrada adicionales en cada respuesta (los tokens son los pequeños fragmentos de texto e imágenes por los que cobra un servicio), aproximadamente 1.000 con los valores predeterminados. No tiene efecto cuando el modelo del chat no puede leer imágenes o **Image captioning** (Descripción de imágenes) está activado. Si el modelo rechaza las imágenes, Marinara envía solo los nombres.

## Las reacciones usan solo tus emojis personalizados principales

Puedes reaccionar a un mensaje con un emoji personalizado, pero solo con los emojis que subiste en la pestaña **Custom emojis**. Los emojis, stickers y GIF etiquetados desde la galería no están disponibles como reacciones. Cuando un personaje reacciona con el nombre de un sticker, la reacción muestra ese sticker. Consulta [Reaccionar y recibir avisos](getting-started.md#react-and-get-notified).

## Guías relacionadas

- [Conversation mode: primeros pasos](getting-started.md)
- [Galerías de personajes y personas](../characters/galleries.md)
- [Referencia de configuración del servidor](../CONFIGURATION.md)
