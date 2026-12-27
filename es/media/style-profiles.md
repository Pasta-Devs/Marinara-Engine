# Perfiles de estilo de imagen

Un perfil de estilo es un "estilo de la casa" reutilizable que da forma a cada prompt (instrucciones enviadas a la IA) de imagen antes de que Marinara lo envíe a tu servicio de imágenes. Úsalo para que avatares, retratos, selfies, fondos, ilustraciones y sprites (imágenes del personaje) tengan un aspecto consistente. Esta guía muestra cómo elegir, editar y probar uno.

## Qué es un perfil de estilo

Cada imagen generada empieza como un prompt de texto: avatares, retratos, selfies de Conversation, fondos de escena, ilustraciones y sprites. Un perfil de estilo es un conjunto guardado de reglas que Marinara añade a ese prompt. Puede añadir palabras positivas (lo que quieres), palabras negativas (lo que quieres evitar) y un estilo de prompt preferido. Eliges un perfil como predeterminado para toda la app. Puedes anularlo para un solo chat o un solo modelo de imagen.

Para abrir el editor, ve a **Settings → Images & Video → Style Profiles** (Configuración → Imágenes y video → Perfiles de estilo). En la barra lateral, elige el perfil en el menú desplegable. Si la ventana de configuración es lo bastante ancha, verás la lista de perfiles junto al editor, con un cuadro de búsqueda.

## Los perfiles integrados

Marinara tiene 10 perfiles de estilo integrados. **Auto** es el predeterminado. Puedes editar cualquiera de ellos y restablecer un perfil integrado a sus valores originales en cualquier momento.

Términos que se usan más abajo:

- SDXL es Stable Diffusion XL, un modelo de imagen abierto y popular que puedes ejecutar en tu computadora o a través de un servicio en la nube.
- Un checkpoint es un archivo de modelo de imagen ya entrenado. Illustrious, Pony y NovelAI son ejemplos que se nombran aquí.
- Danbooru es un gran sitio web de imágenes de anime. Sus etiquetas cortas separadas por comas, como "1girl, long hair, smile", se convirtieron en una forma común de escribir prompts para modelos de imagen de anime.

Los perfiles integrados son:

- **Off** (Desactivado): no agrega un estilo propio y usa de forma predeterminada la gramática **Off**, que conserva el texto del prompt ensamblado sin limpiarlo. Si tienes una versión guardada de este perfil, selecciona **Off** en **Prompt grammar** (Gramática del prompt) o usa **Reset** (Restablecer) para obtener el nuevo valor predeterminado.
- **Auto**: deduce un aspecto consistente a partir del personaje, el juego, la escena y el modelo de imagen seleccionado. Este es el perfil predeterminado.
- **Anime**: etiquetas generales de estilo anime para arte de personaje limpio.
- **Danbooru / Illustrious**: etiquetas al estilo Danbooru pensadas para checkpoints de anime SDXL como Illustrious, Pony y NovelAI.
- **Realistic SDXL**: realismo en lenguaje natural para modelos SDXL.
- **Photorealistic**: prompts de estilo fotográfico con piel, iluminación y materiales creíbles.
- **Cinematic**: iluminación dramática y composición fuerte para arte principal.
- **Digital Painting**: pinceladas de arte conceptual e iluminación diseñada.
- **Painterly Fantasy**: ilustración de fantasía pictórica y suave.
- **Z-Image Turbo Narrative**: prosa compacta para modelos Z-Image Turbo, que leen bien las frases sencillas.

## Cambiar el estilo global

El perfil predeterminado se aplica a cada imagen, a menos que un chat o un modelo de imagen lo anulen.

1. Abre **Settings → Images & Video → Style Profiles**.
2. Elige un perfil.
3. Haz clic en **Use as default** (Usar como predeterminado). El botón pasa a mostrar **Default style** (Estilo predeterminado).

Tu elección se guarda de inmediato, y las imágenes nuevas la usan.

## Clonar y personalizar un perfil

Puedes editar un perfil integrado en el sitio, o usar **Clone** para conservar el original y crear el tuyo.

1. Elige el perfil más parecido a lo que quieres. Al elegirlo, solo lo abres para editarlo. Tu estilo predeterminado sigue siendo el mismo.
2. Haz clic en **Clone**. Marinara crea una copia y la abre para que la edites. Tu estilo predeterminado sigue siendo el mismo.
3. En la pestaña **General**, escribe un nombre que reconozcas en el campo **Name** (Nombre).
4. Elige una **Prompt grammar** (se explica en la siguiente sección).
5. Rellena **Style text** con una descripción simple del aspecto que quieres. Cuando una IA escribe el prompt de imagen, como hacen el Illustrator, los selfies y Noodle, sigue tu Style text en lugar de copiarlo. Para otras imágenes, como los avatares, Marinara puede añadir tu Style text al prompt exactamente como lo escribiste.
6. En **Base tags** (Etiquetas base), añade las palabras que quieres incluir en la pestaña **Positive** (Positivo) y las que quieres evitar en **Negative** (Negativo). Un punto marca cada pestaña que contiene etiquetas.
7. Abre la pestaña **Per-image tags** (Etiquetas por imagen) para añadir etiquetas adicionales por tipo de imagen (avatar, retrato, selfie, fondo, ilustración, sprite).
8. Para usar la copia como estilo predeterminado en toda la app, haz clic en **Use as default**. Los chats y los modelos de imagen que tengan su propio perfil de estilo seguirán usándolo.

Dos botones te ayudan a gestionar los perfiles:

- **Reset** funciona solo en perfiles integrados. Restaura ese perfil integrado a sus valores originales.
- **Delete** funciona solo en perfiles que creaste tú, y solo mientras exista más de un perfil.

<a id="prompt-grammar-modes"></a>

## Modos de gramática de prompt

**Prompt grammar** le dice a Marinara cómo prefiere el modelo de imagen leer un prompt. Elige el modo que coincida con tu modelo.

- **Hybrid**: una mezcla de frases y etiquetas. Una opción general segura.
- **Danbooru tags**: etiquetas cortas separadas por comas al estilo Danbooru. Lo mejor para checkpoints de anime SDXL como Illustrious, Pony y NovelAI.
- **Tags**: palabras clave cortas separadas por comas, sin la convención de Danbooru.
- **Natural language**: frases simples. Lo mejor para modelos que leen prosa, como DALL-E y los modelos Z-Image Turbo.
- **Off**: conserva el texto del prompt ensamblado en su orden original, incluidas las etiquetas repetidas. Elígelo cuando tu modelo de imagen necesite secuencias exactas de etiquetas.

### Gramática del prompt: Off

Elige **Off** para desactivar el procesamiento de gramática y la limpieza del prompt en cualquier perfil de estilo. Marinara no divide ni reescribe el texto proporcionado, elimina duplicados, concilia etiquetas de género ni mueve frases como `no watermark` al prompt negativo. Marinara no cambia los espacios, los saltos de línea ni los signos de puntuación dentro de cada fragmento del texto de origen.

Por ejemplo, esta secuencia conserva cada marcador de participante junto a su descripción:

```text
2boys, 3girls, 1boy, black hair, 1boy, brown hair, 1girl, long hair, 1girl, short hair, 1girl, red hair
```

Marinara sigue ensamblando las fuentes configuradas, como los prefijos de conexión, las etiquetas del perfil, el texto generado y tus apariencias alternativas. Agrega una coma y un espacio entre fuentes. **Off** también desactiva la eliminación de las instrucciones de estilo copiadas por quienes escriben los prompts de imagen. No controla lo que genera el modelo que escribe el prompt.

Con **Off**, Illustrator conserva tus etiquetas de **Illustration** configuradas incluso cuando su plantilla de prompt menciona paneles o diseños de cómic. También deja intacto el prompt negativo ensamblado en lugar de eliminar negativos repetidos o agregar prohibiciones de texto predeterminadas.

Puedes seleccionar la gramática **Off** en un perfil que agregue etiquetas de estilo. El perfil integrado **Off** también deja vacíos sus campos de estilo. Tus perfiles guardados conservan su gramática actual hasta que la cambies.

## Vista previa del prompt

La pestaña **Preview prompt** (Vista previa del prompt) del editor de perfiles de estilo te muestra exactamente lo que enviaría Marinara sin generar ninguna imagen.

1. Elige un **Image kind** (por ejemplo, retrato o fondo).
2. Escribe un prompt aproximado en **Sample input**.
3. Lee los cuadros **Final positive prompt** y **Final negative prompt**.

La pestaña también muestra una nota breve sobre la limpieza. Si la limpieza no cambia nada, la nota dice "No cleanup needed for this sample." (No se necesita limpieza para esta muestra). Si la limpieza modifica tu prompt, la nota indica cuántos fragmentos duplicados o mal colocados limpió.

## Cómo limpia Marinara el prompt

Antes de que cualquier solicitud de imagen salga de Marinara, la app compila tu prompt con el perfil activo. Con la gramática **Off**, ensambla las fuentes sin limpiarlas. Con los demás modos de gramática, el compilador:

- elimina etiquetas casi duplicadas, como una etiqueta de calidad repetida;
- mueve frases negativas simples como "avoid text" o "no watermark" al prompt negativo;
- mantiene tus propias palabras en las imágenes de fondo, ilustración y selfie, pero destila tus palabras hasta dejar etiquetas visuales cortas que reconoce en las imágenes de retrato, avatar y sprite; y
- añade las etiquetas por imagen del perfil para el tipo de imagen que se está creando.

## Ejemplo de antes y después

Digamos que eliges el perfil **Danbooru / Illustrious**, pones **Image kind** en retrato y escribes esto en **Sample input**:

```
masterpiece, masterpiece, red-haired knight, no watermark
```

La pestaña muestra entonces este **Final positive prompt**:

```
detailed eyes, solo, upper body, portrait, looking at viewer, anime screencap, masterpiece, best quality, absurdres
```

Pasaron tres cosas:

- "no watermark" salió del prompt positivo y pasó al **Final negative prompt**. La nota de limpieza cuenta este cambio.
- El perfil añadió sus propias etiquetas de estilo, sus etiquetas por imagen de retrato y sus etiquetas de calidad. El "masterpiece" del resultado viene de las etiquetas del propio perfil, no de las palabras que escribiste.
- Tus palabras escritas fueron destiladas. Para las imágenes de retrato, el compilador mantiene solo los fragmentos que reconoce como señales visuales claras. "red-haired knight" no es una de ellas, así que se descartó.

Si tus palabras del sujeto desaparecen en un retrato, avatar o sprite, prueba el tipo de imagen **illustration** en su lugar. Ese tipo mantiene tus propias palabras.

## Orden de prioridad: chat, conexión y luego global

Marinara puede tomar un perfil de estilo de tres lugares. Gana la elección más específica.

1. Un perfil elegido para el chat o el juego actual.
2. El perfil de estilo definido en el modelo de imagen, bajo **Local image defaults** (Valores predeterminados de imagen local) en su editor.
3. El **Default style** global en **Settings**.

La sección **Local image defaults** aparece solo para AUTOMATIC1111 / SD Web UI, ComfyUI y NovelAI. Los modelos de imagen de cualquier otro servicio usan el perfil del chat si lo hay y, si no, el **Default style** global. Para definir un perfil por modelo, abre el modelo de imagen, despliega **Local image defaults** y elige un perfil en la lista de perfiles de estilo. Déjalo en **Use global default** (Usar el predeterminado global) para seguir la elección global. Cuando Marinara puede adivinar un buen perfil a partir del nombre del modelo, muestra un botón "Use ..." que lo aplica con un solo clic.

## Imágenes que crea Professor Mari

Professor Mari escribe sus propios prompts de imagen. Su comando `mari images` los envía a tu modelo de imagen tal como los escribió. No agrega ningún perfil de estilo, etiquetas por tipo de imagen ni prefijo de prompt de la conexión. Si le pides que use tu estilo, agrega `--style`, que aplica el perfil propio del modelo de imagen o el **Default style** global si el modelo no tiene uno. También puede usar `--style <name>` para aplicar un perfil concreto. Puede enumerar tus perfiles y leer uno completo antes de elegir.

Cada imagen que crea registra su prompt original, el perfil aplicado (si lo hay) y el prompt exacto que se envió. Así puede mostrarte qué cambió con el estilo.

Con un modelo NovelAI V4 o más reciente, da a cada personaje de la imagen su propio prompt, siguiendo las mismas reglas que el Illustrator, para que sus apariencias no se mezclen. Marinara conserva el tamaño que ella pide incluso cuando está activado el ajuste **Choose resolution from character count** (Elegir la resolución según el número de personajes) del modelo. Ese ajuste solo elige un tamaño cuando ella no pide uno.

## Guías relacionadas

- [Proveedores de generación de imágenes y configuración](image-providers.md)
- [Agente Illustrator](illustrator-agent.md)
- [Selfies](../conversation/selfies.md)
