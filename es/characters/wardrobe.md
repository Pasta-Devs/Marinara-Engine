# Vestuario: atuendos y transformaciones

El vestuario guarda aspectos que un chat puede ponerle a un personaje o una persona (el perfil que te representa) sin copiar toda la **Appearance** (Apariencia): ropa de diario, un traje de baño, una forma de hombre lobo o un disfraz. Nada cambia hasta que un chat elige un elemento, así que el juego normal sigue igual. La única excepción es un [atuendo predeterminado](#set-a-default-outfit).

Hay dos tipos de elementos:

- Un **atuendo** se añade a Apariencia. En los chats que lo usan, la IA lee Apariencia seguida de `Outfit (name): …`.
- Una **transformación** reemplaza Apariencia, por ejemplo con una forma de hombre lobo, una forma potenciada o un disfraz. La IA lee `Form (name): …` en lugar de Apariencia, y también se quita el atuendo predeterminado. Encima se puede seguir usando un atuendo elegido en el chat.

Un elemento sin prosa también cuenta. La IA lee su descripción o, si no tiene, sus etiquetas de imagen marcadas, como `Outfit (Pyjamas): striped flannel pyjamas`, o `Current outfit: name` si no tiene nada de eso. Una transformación sin prosa no reemplaza Apariencia: se mantienen la Apariencia de la tarjeta y el atuendo predeterminado, con la línea de la transformación después. Un aspecto que solo tiene un nombre y una carpeta de sprites no se pierde.

## Añadir un atuendo o una transformación

El **Wardrobe** (Vestuario) está debajo del campo **Appearance**, en la sección **Appearance** del Character Editor o del Persona Editor. Consulta [Crear y editar personajes](creating-and-editing-characters.md).

1. Haz clic en **Add outfit** (Añadir atuendo) o **Add transformation** (Añadir transformación).
2. Opcional: haz clic en su título, como **Outfit 1** (Atuendo 1), y escribe un nombre como `Pyjamas`. Los nombres admiten hasta 60 caracteres.
3. Opcional: escribe una **Description** (Descripción) de una línea, como `white terry bathrobe`, de hasta 120 caracteres. Aparece debajo del menú del elemento en **Chat Settings → Wardrobe** (Ajustes del chat → Vestuario), y el agente Character Tracker la lee para elegir el elemento. La historia la ve en el breve recordatorio `<current_wardrobe>` mientras se usa el elemento, o cuando una [etiqueta de palabra clave](#bring-up-an-item-with-keyword-tags) lo menciona.
4. Describe su aspecto en la pestaña **Prose** (Prosa), o esboza unas palabras y deja que la varita lo termine. Consulta [Terminar un elemento con la varita](#finish-an-item-with-the-wand). Cambia entre **Outfit** (Atuendo) y **Transformation** (Transformación) en cualquier momento; el **?** junto al interruptor explica ambos.
5. Opcional: abre **Image tags** (Etiquetas de imagen) y añade etiquetas y **Negative tags** (Etiquetas negativas) para los prompts (las instrucciones enviadas a la IA) de imagen, como en Apariencia.
6. Opcional: elige una carpeta de sprites en **Sprites**, como una carpeta `Pyjamas`. El menú enumera carpetas de expresiones y de cuerpo entero; una carpeta de caras y otra de cuerpo entero con el mismo nombre son una sola opción, y una carpeta que solo tiene un tipo lo indica, como `Beach (full-body only)`. Crea carpetas en la sección **Images** (Imágenes), en **Sprites**. Consulta [Sprites de personajes](sprites.md#folders-and-selection).
7. Opcional: abre **Images** y haz clic en **Add image** (Añadir imagen) para añadir hasta cuatro imágenes del aspecto, cada una con un pie de imagen, o en **Generate with AI** (Generar con IA) para dibujar una. Consulta [Generar una imagen de un elemento](#generate-a-picture-of-an-item).
8. Opcional: en **Tags** (Etiquetas), escribe etiquetas como `date, sportswear` y pulsa <kbd>Enter</kbd> o haz clic en **Add** (Añadir). La lista debajo del campo sugiere etiquetas de otros elementos de la tarjeta. Haz clic en una etiqueta para convertirla en palabra clave: brilla y muestra una llave. Consulta [Mencionar un elemento mediante etiquetas de palabras clave](#bring-up-an-item-with-keyword-tags).
9. Opcional, solo para atuendos: haz clic en la estrella junto al botón de eliminar para convertirlo en el atuendo predeterminado de la tarjeta. Solo un atuendo puede ser el predeterminado; marcar otro mueve la estrella.
10. Haz clic en **Save** (Guardar).

Un vestuario admite hasta 100 elementos.

Para quitar un elemento, haz clic en su botón de papelera, confirma con **Delete** (Eliminar) y luego **Save**. Los chats que lo eligieron dejan de usarlo; su otra elección se mantiene.

<a id="wear-an-item-in-a-chat"></a>

## Usar un elemento en un chat

1. Abre **Chat Settings** (Ajustes del chat) y despliega **Wardrobe**.
2. Busca el personaje o la persona. Cada uno que tenga elementos de vestuario recibe un menú **Outfit**, y un menú **Form** (Forma) si la tarjeta tiene alguna transformación.
3. Elige un elemento. Elige **None** (Ninguno) para quitar el atuendo, u **Original** para dejar la transformación.

Cuando la tarjeta tiene un atuendo predeterminado, el menú también ofrece **Default (name)** (Predeterminado: nombre), que es lo que usa un chat hasta que elijas otra cosa, y enumera ese mismo atuendo por su nombre como una elección explícita. Mientras está elegida una transformación con prosa, el menú empieza en **None**, porque la transformación quita el atuendo predeterminado implícito. Cada menú borra solo su propia elección, así que la tarjeta vuelve a estar como se escribió cuando se borran ambas. La elección se guarda en el chat, no en la tarjeta, y se aplica a partir de la siguiente respuesta.

<a id="let-the-character-tracker-change-outfits"></a>

### Dejar que el agente Character Tracker cambie los atuendos

El agente Character Tracker puede cambiar el atuendo y la forma por ti. Activa **Change outfits and forms from the story** (Cambiar los atuendos y las formas según la historia) en sus ajustes de **Wardrobe**. Cuando una respuesta hace que un personaje se cambie de ropa o se transforme, el tracker elige el atuendo o la forma correspondiente de su vestuario, y una nota breve te indica qué cambió.

- También puede quitar un atuendo si se trata de ropa que ningún atuendo describe (una bata después de una ducha): el personaje pasa a llevar lo que el tracker escriba en su campo **Outfit**, sin el atuendo predeterminado tampoco.
- Nombrar el atuendo predeterminado vuelve a ponérselo de forma implícita o, sobre una transformación con prosa, lo pone como una elección explícita. Terminar una transformación devuelve su forma original.
- Nunca cambia la persona. Para eso, activa el mismo ajuste en **Persona Stats**, que cambia el atuendo y la forma de la persona del mismo modo. Una persona que también sea uno de los personajes del chat queda a cargo del agente Character Tracker.
- Un nombre que no coincida con ningún elemento deja la elección como está.
- Bloquea el campo **Outfit** de un personaje en el tracker para conservar su atuendo, o su campo **Appearance** para conservar su forma.

El narrador ve el nuevo atuendo a partir de la siguiente respuesta. Un swipe (respuesta alternativa) o una respuesta regenerada no deshace el cambio; vuelve a elegir el atuendo en **Wardrobe** si quieres recuperarlo. Consulta [Referencia de agentes descargables](../agents/built-in-agents.md).

<a id="set-a-default-outfit"></a>

## Establecer un atuendo predeterminado

El atuendo predeterminado es lo que lleva el personaje en un chat que no elige ningún atuendo, como su ropa habitual. Para establecerlo, haz clic en la estrella de un atuendo.

Funciona como un atuendo elegido: la IA lo lee después de Apariencia, y se aplican sus etiquetas de imagen, su carpeta de sprites y sus imágenes de referencia. Sin embargo, es implícito: un atuendo elegido también se repite a la IA después del historial del chat para que el narrador no lo olvide, pero el predeterminado no, así que la historia puede cambiar la ropa libremente.

- Elegir otro atuendo en un chat lo reemplaza; volver a elegir **Default (name)** lo recupera.
- **None** quita el atuendo por completo, incluido el predeterminado, así que el chat lee la Apariencia de la tarjeta tal como está escrita.
- Una transformación con prosa que se esté usando también quita el predeterminado, porque aporta su propio aspecto, con ropa o sin ella.
- El menú también enumera el atuendo predeterminado con su propio nombre: elegirlo ahí lo usa como un atuendo completo, con recordatorio incluido, y se mantiene debajo de cualquier transformación.

<a id="finish-an-item-with-the-wand"></a>

## Terminar un elemento con la varita

La varita al final de la fila de **Prose** e **Image tags** de un elemento abierto reescribe ese elemento; nunca crea uno nuevo. Crea un elemento, esboza algunas cosas, como el nombre `outfit a for beach` y una línea de prosa, y haz clic en la varita.

- En **Prose** escribe el nombre, la **Description** y la prosa a partir de lo que ya tiene el elemento, con la **Description** y la **Appearance** de la tarjeta como referencia. Un atuendo recibe solo lo que se lleva puesto y encima; una transformación recibe todo el aspecto cambiado. Un nombre que ya parece definitivo, como `Beach bikini set`, se conserva; uno provisional se reemplaza.
- En **Image tags** escribe las etiquetas del elemento: etiquetas de ropa para un atuendo, porque las etiquetas de la propia tarjeta ya cubren el cuerpo, y el aspecto completo para una transformación, cuyas etiquetas reemplazan las de la tarjeta. Las etiquetas existentes que el texto del elemento no explica, como un activador de LoRA, se mantienen al principio, y las **Negative tags** no se tocan.

Usa la misma conexión que la varita de la tarjeta (consulta [Escribir un campo de la tarjeta con la varita](creating-and-editing-characters.md#write-a-card-field-with-the-wand)) y cambia solo tu borrador sin guardar. Si editas esos campos mientras trabaja, o cambias de tarjeta, el resultado tardío no sobrescribe tu trabajo.

<a id="generate-a-picture-of-an-item"></a>

## Generar una imagen de un elemento

En **Images** de un elemento, haz clic en **Generate with AI**. Se abre el generador del avatar, encuadrado de pies a cabeza para mostrar todo el atuendo. Su prompt se rellena como lo enviaría un chat que usara solo ese elemento: **Appearance** seguida del atuendo, o solo la transformación, como etiquetas de imagen cuando la tarjeta las usa, con sus etiquetas negativas. El avatar de la tarjeta se ofrece como referencia del aspecto. Haz clic en **Add to Pictures** (Añadir a Imágenes) para añadir el resultado a las imágenes del elemento, donde puedes ponerle un pie de imagen o marcar **Avatar while worn** (Avatar mientras se lleva puesto).

## Usar una imagen como avatar mientras se lleva puesto

1. Abre **Images** de un atuendo o una transformación. También puedes hacer clic en la imagen redonda de la fila del elemento para abrirlas.
2. Debajo de una imagen, marca **Avatar while worn**.
3. Opcional: haz clic en **Adjust crop** (Ajustar recorte) para encuadrarla como un avatar.

En un chat que use el elemento, esa imagen reemplaza el avatar del personaje o de la persona. Aparece junto a los mensajes (también los anteriores), en la cabecera del chat y en los retratos del tracker. La tarjeta conserva su propio avatar: la biblioteca muestra el normal, y cada otro chat sigue sus propias elecciones de vestuario.

- La transformación que se esté usando decide. Muestra su propia imagen marcada, o el avatar normal si no tiene ninguna, incluso si el atuendo de debajo tiene una.
- Los sprites de expresión siguen teniendo prioridad donde reemplazan avatares (**Expression Avatars** (Avatares de expresión), **Use expression sprites for tracker portraits** (Usar sprites de expresión en los retratos de los trackers)). Lo mismo ocurre con un retrato de escena establecido en el tracker.
- La lista de chats y las notificaciones conservan el avatar normal.

Cada imagen también tiene **Reference for image generation** (Referencia para la generación de imágenes), activado de forma predeterminada. Desmárcalo en una imagen que solo deba ser el avatar: así nunca se envía a la generación de imágenes. Ambas opciones son independientes, de modo que un retrato limpio puede ser el avatar mientras una hoja de personaje con varias vistas es la referencia. En una transformación, su primera imagen que sea una referencia es la que reemplaza al avatar o a Character Sheet en la generación de imágenes.

<a id="bring-up-an-item-with-keyword-tags"></a>

## Mencionar un elemento mediante etiquetas de palabras clave

Las etiquetas de palabras clave mencionan atuendos y transformaciones que el personaje tiene pero no está usando, cuando la historia apunta a ellos. Cuando uno de los dos últimos mensajes nombra una palabra clave (como palabra completa, sin distinguir mayúsculas y minúsculas), la nota `<current_wardrobe>` enumera ese elemento con su descripción, como `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` o `Forms Miyu can take that fit the scene, to use only if the story calls for one`.

Enumera como máximo tres elementos por personaje en cada turno; cuando coinciden más, como varios atuendos `casual`, se van alternando. Los elementos que ya se usan nunca se enumeran, y las propias etiquetas nunca llegan a la IA.

Las demás etiquetas solo identifican elementos para ti y para los agentes. No cambian el orden y nunca se envían a la IA ni a los prompts de imagen. Un elemento contraído muestra sus etiquetas debajo del nombre. Un elemento admite hasta 20 etiquetas de hasta 40 caracteres; se descarta una etiqueta que solo difiera de otra existente en las mayúsculas. Los paquetes de agentes pueden enumerar elementos con sus etiquetas y elegir uno por su etiqueta, como un atuendo etiquetado `date`, y pueden cambiar las etiquetas de un elemento sin tocar el resto de la tarjeta. **Professor Mari** también puede leerlas y escribirlas.

## Importar o exportar un vestuario

Haz clic en **Import / Export** (Importar / Exportar) en **Wardrobe** para abrir **Import / Export wardrobe** (Importar / Exportar vestuario).

- **Export JSON** (Exportar JSON) descarga los atuendos y las transformaciones de la tarjeta como un único archivo JSON. Marca **Include N pictures** (Incluir N imágenes) (N es la cantidad de imágenes) para incluir las imágenes de referencia y de avatar en el archivo, lo que aumenta su tamaño.
- **Import JSON** (Importar JSON) carga elementos desde una exportación de vestuario de Marinara, un vestuario de Slurp, un JSON de tarjeta de personaje o una lista de atuendos. Suelta archivos en el cuadro, o pega JSON, y haz clic en **Preview items** (Vista previa de elementos). Marca los elementos que quieras y haz clic en **Import N items** (Importar N elementos). Activa **Replace current wardrobe** (Reemplazar el vestuario actual) para reemplazar tus elementos en lugar de añadirlos después.

Los elementos que superen el límite de 100 quedan fuera. Haz clic en **Save** para conservar los elementos importados.

## Cómo se usa el vestuario

Esta sección sirve de referencia sobre lo que hace cada parte de Marinara con un elemento que se está usando.

### El narrador

En un chat donde se usa algo, el prompt termina con una breve nota `<current_wardrobe>` después del historial del chat. Da cada transformación y atuendo en uso en una línea breve, con su descripción o, si no tiene, el inicio de su prosa (como `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), para los personajes y la persona, e indica que una forma cambia la apariencia del personaje y un atuendo reemplaza su ropa. El aspecto completo se mantiene en Apariencia. Después aparecen los elementos mencionados por etiquetas de palabras clave. Los chats que no usan nada ni coinciden con ninguna palabra clave no reciben la nota.

Para poner la nota en otro lugar en Roleplay, añade un marcador **Current Wardrobe** (Vestuario actual) a tu [preset](../prompts/presets.md) (ajuste guardado) y arrástralo allí; oculta el marcador para omitir la nota. Los presets también pueden colocar el atuendo por separado con `{{outfit}}` y `{{personaOutfit}}`. Están vacíos cuando no se usa nada. Apariencia ya incluye el atuendo, así que la mayoría de los presets no necesitan ninguno.

### Prompts de imagen

- Cuando la tarjeta usa **Image tags**, las etiquetas marcadas de un atuendo van después. Sin etiquetas marcadas, se añade su prosa en su lugar. Sus **Negative tags** se añaden a las de la tarjeta.
- Las etiquetas marcadas y las etiquetas negativas de una transformación reemplazan las de la tarjeta. Sin ellas, los prompts de imagen usan la prosa de la transformación, nunca las etiquetas de la tarjeta. Una transformación sin prosa ni etiquetas marcadas conserva las etiquetas de la tarjeta.
- Lo que describe la escena, incluida la línea de atuendo del agente Character Tracker, sigue teniendo prioridad sobre el vestuario.

### Sprites

Mientras un chat usa un elemento con una carpeta de sprites, muestra los sprites de esa carpeta y los de la carpeta del otro tipo (expresiones o cuerpo entero) con el mismo nombre, desde el momento en que se usa el elemento. **Expression Engine** también elige entre ellos.

- Para un atuendo, una expresión que falte en la carpeta se toma de tus sprites sin carpeta o, si no, de otra carpeta.
- Una transformación muestra solo los sprites de su propia carpeta; solo cuando no tiene caras, o sprites de cuerpo entero, se toman del resto.
- Si se usan una transformación y un atuendo a la vez, la carpeta de la transformación tiene prioridad. Una carpeta eliminada cuenta como ninguna.
- Un avatar 2D hecho de sprites sigue la misma carpeta, y una configuración guardada de PNGTuber muestra la versión de cada cara de esa carpeta cuando la tiene.

Mientras no se usa un elemento, su carpeta queda fuera de las elecciones normales de Expression Engine: un `neutral` simple muestra tu `neutral` sin carpeta, no el `neutral_white` del atuendo. El motor sigue viendo esos sprites y puede elegir uno por su nombre completo, y una expresión que solo tenga esa carpeta se sigue usando. Las carpetas que no estén vinculadas a ningún elemento funcionan como antes.

En **Images → Sprites** (Imágenes → Sprites), una carpeta vinculada muestra una insignia como **Outfit · White Raven** (Atuendo · White Raven); haz clic para abrir ese elemento en el Vestuario. De vuelta en el elemento, **Show White Raven in Sprites** (Mostrar White Raven en Sprites), debajo del selector de carpeta, abre la carpeta.

<a id="reference-pictures"></a>

### Imágenes de referencia

Con **Send Avatar References** (Enviar referencias de avatar) activado, Illustrator, las selfies y los clips (excepto un clip que empieza desde el avatar) envían las imágenes de referencia de un atuendo en uso después del avatar o de Character Sheet, y la primera imagen de referencia de una transformación en uso en lugar de ellos. Una imagen con **Reference for image generation** desactivado nunca se envía.

- Para Illustrator siguen **Reference pictures go to** (Las imágenes de referencia se envían a), así que quien escribe el prompt también puede verlas. Consulta [Illustrator](../media/illustrator-agent.md). Las selfies siempre las envían al modelo de imagen, como el avatar.
- La imagen propia de cada personaje va primero; las imágenes del atuendo ocupan los lugares restantes.
- Un servicio de imágenes que inicia la imagen desde su primera referencia, como Stability AI, recibe solo la primera imagen de referencia de una transformación.
- Un clip cuyo primer fotograma es el avatar no envía imágenes de vestuario: empieza desde el avatar, o desde un sprite si no hay avatar.
- Regenerar una imagen vuelve a enviar las mismas imágenes, hasta donde las admita la conexión con la que regeneras: una que empieza desde su primera referencia recibe solo las imágenes de transformación.
- Las tarjetas exportadas llevan las imágenes.
- En NovelAI V5, marca **Only the outfit** (Solo el atuendo) debajo de una imagen de atuendo cuando otra persona lleve la ropa: NovelAI toma entonces la ropa, no la cara de esa persona. Consulta [Proveedores de imágenes](../media/image-providers.md).

## Guías relacionadas

- [Crear y editar personajes](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Sprites de personajes](sprites.md)
- [Ajustes del chat](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
