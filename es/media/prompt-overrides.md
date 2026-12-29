# Prompt overrides para imagen y video

Cuando Marinara crea una imagen o un clip de video, escribe un prompt (las instrucciones enviadas a la IA) para el modelo de imagen o video a partir de una plantilla. Los Prompt overrides (plantillas de prompt personalizadas) te permiten editar esas plantillas para cambiar cómo se describen al modelo los retratos, los selfies, los sprites, el arte de escena, los storyboards o los clips de video.

Estas plantillas solo afectan a las imágenes y los videos, salvo las dos plantillas de **Noodle timeline**, que cambian cómo se escriben las publicaciones de Noodle. Para cambiar lo que se envía a tu modelo de chat, edita un preset (ajuste guardado): consulta [Editor de presets y gestor de prompts](../prompts/presets.md).

Un sprite es una pieza de arte del personaje, como una expresión o una pose. Un storyboard es un conjunto de fotogramas ilustrados de un turno de Game mode o de un episodio de Roleplay terminado.

Antes de empezar: los Prompt overrides solo importan para las funciones que generan imágenes o video, y esas funciones necesitan primero una cuenta de generación de imágenes o de video. Sin una, la plantilla nunca se usa. Consulta [Proveedores de generación de imágenes y configuración](image-providers.md) y [Generación de video de escena](scene-video.md).

## Encontrar los editores

Abre **Settings → Images & video → Prompt overrides** (Configuración → Imágenes y video → Anulaciones de prompt). Haz clic en el título de un editor para expandirlo.

| Editor | Plantillas que cubre |
| --- | --- |
| **Video prompt templates** (Plantillas de prompt de video) | Videos de escena de Game y de la galería, mensajes de video de Conversation, clips de personaje de Conversation Call, retratos animados de expresiones. |
| **Image prompt templates** (Plantillas de prompt de imagen) | Selfies de Conversation, retratos de NPC (personaje no jugador) de Game, arte de escena, prompts de storyboard, la plantilla **Noodle post image**, las imágenes de los botones **Generate with AI** (Generar con IA) de los editores y otros constructores de imágenes. |

## Editar una plantilla

1. Abre un editor.
2. Elige una plantilla en **Prompt to customize** (Prompt para personalizar). La lista depende del editor.
3. Revisa la etiqueta de estado que está a su lado y lee la descripción breve bajo el menú desplegable.
4. En **Available variables** (Variables disponibles), haz clic en un chip de variable para insertarla. Las variables se ven así: `${charName}`.
5. Edita el texto en el cuadro **Template** (Plantilla).
6. Revisa **Preview with example values** (Vista previa con valores de ejemplo) para ver cómo rellena Marinara la plantilla.
7. Corrige cualquier aviso de **Unknown variables** (Variables desconocidas). Un nombre que no está en la lista **Available variables** no se rellena.
8. Haz clic en **Save** (Guardar).

Ves "Prompt override saved" (Anulación del prompt guardada), y la etiqueta cambia a **Custom active**.

| Etiqueta de estado | Significado |
| --- | --- |
| **Default** | No hay ninguna plantilla personalizada guardada. |
| **Custom active** | Tu plantilla guardada está en uso. |
| **Custom paused** | Tu plantilla está guardada pero desactivada. |

## Conservar una plantilla sin usarla

Desactiva **Use custom template** (Usar plantilla personalizada), debajo de la vista previa, y haz clic en **Save**. Marinara usa la plantilla integrada, conserva tus cambios y muestra **Custom paused**.

## Volver a la plantilla integrada

Haz clic en **Reset to default** (Restablecer al predeterminado). Si hay un override guardado, Marinara te pide que confirmes. La etiqueta vuelve a **Default**.

## Plantillas para los botones Generate with AI de los editores

Los botones **Generate with AI** de los editores de personaje, persona, vestuario, sprites y lorebook usan cada uno una plantilla de **Image prompt templates**:

| Botón | Plantilla |
| --- | --- |
| Avatar → **Generate with AI** | **Character avatar portrait** |
| **Wardrobe** (Vestuario) → **Images** (Imágenes) de un elemento → **Generate with AI** | **Wardrobe outfit picture** |
| **Character sheet** (Hoja del personaje) → **Generate with AI**, o **Gallery** (Galería) → **Generate with AI** → **Character sheet** | **Character reference sheet** |
| **Gallery** → **Generate with AI** → **Background** (Fondo) | **Character gallery Background** |
| **Gallery** → **Generate with AI** → **Sticker sheet** (Hoja de stickers) | **Character sticker sheet** |
| **Gallery** → **Generate with AI** → **Emoji sheet** (Hoja de emojis) | **Character emoji sheet** |
| Editor de lorebook → portada → **Generate with AI** | **Lorebook cover** |
| **Sprites** → **Full-body** (cuerpo completo) → **Generate sprites** (generar sprites) | **Full-body sprite framing**, que se añade después de la plantilla del sprite de cuerpo completo |

**Character avatar portrait** y **Wardrobe outfit picture** son el prompt de imagen al que se añaden las etiquetas de tu perfil de estilo. `${appearance}` es el aspecto que aparece en el cuadro de diálogo **Generate with AI**. En un elemento del vestuario, es el personaje con ese elemento puesto. Marinara solo envía el aspecto si tu plantilla contiene `${appearance}`. El texto integrado depende de la **Prompt grammar** (Gramática del prompt) de tu perfil de estilo de imagen. Con **Natural language** o **Hybrid**, y con el perfil de estilo **Off** (Desactivado), es una frase. Con **Tags** o **Danbooru tags**, son etiquetas. Cuando el perfil ya tiene sus propias etiquetas de avatar, la plantilla de avatar integrada para una gramática de etiquetas solo contiene `${appearance}`. Una plantilla que guardas se envía tal como la escribiste, sea cual sea la gramática. Las etiquetas que tu perfil de estilo ya añade, como `upper body`, no se envían dos veces. Consulta [Perfiles de estilo de imagen](style-profiles.md).

**Full-body sprite framing** se puede guardar en blanco. Si el encuadre está en blanco, Marinara no añade texto de encuadre después del prompt del sprite. Las etiquetas negativas de cuerpo completo, como `cropped legs`, se mantienen.

## Guías relacionadas

- [Proveedores de generación de imágenes y configuración](image-providers.md)
- [Generación de video de escena](scene-video.md)
- [Perfiles de estilo de imagen](style-profiles.md)
- [Ajustes de Noodle y traspaso del chat](../agents/noodle-settings.md)
- [Editor de presets y gestor de prompts](../prompts/presets.md)
- [Parámetros de generación](../prompts/generation-parameters.md)
