# Perfiles de ajustes

Un perfil de ajustes es un paquete con nombre de ajustes de chat reutilizables: la conexión, el preset de prompt, los agentes, las herramientas, la traducción, Memory recall, Advanced parameters y más. Aplícalo a otro chat en lugar de volver a configurar esas opciones.

Los perfiles están en la parte superior de **Chat settings** (Ajustes del chat). Funcionan en Conversation y Roleplay. Los chats de Game no muestran los controles de perfil.

Un **preset de prompt** es algo distinto. Controla la estructura del system prompt y los valores de generación, y se edita en el panel Presets. Consulta [Editor de presets y gestor de prompts](../prompts/presets.md). Un perfil de ajustes es el paquete más amplio, y puede incluir un preset de prompt como uno de sus elementos.

## Aplicar un perfil

1. Abre el chat que quieres cambiar y luego abre **Chat settings**. Consulta [Chat settings](chat-settings.md).
2. Abre el menú desplegable **Profile** (Perfil), con la etiqueta **Apply a settings profile to this chat** (Aplicar un perfil de ajustes a este chat).
3. Elige un perfil por su nombre.

El chat se actualiza de inmediato. Si el perfil activa o desactiva **Hide summarised messages** (Ocultar los mensajes resumidos), los mensajes resumidos del chat se ocultan al modelo, o vuelven a mostrársele, en ese mismo momento.

Para aplicar un perfil a muchos chats a la vez, o para restablecerlos con **Default**, selecciónalos en la lista de chats. Consulta [Aplicar un perfil a varios chats](managing-chats.md#applying-a-profile-to-several-chats).

Si no funcionó: cuando los valores del chat no coinciden con ningún perfil guardado, el menú muestra **Custom settings profile** (Perfil de ajustes personalizado). Si el perfil aplicado se eliminó, muestra **Missing profile - choose a profile** (Falta el perfil: elige uno). Elige otro perfil.

## Crear o editar un perfil

1. Junto al menú desplegable, toca **New** (Nuevo: "New profile from this chat's settings"). El creador de perfiles se abre con los ajustes de este chat en sus espacios. Para cambiar un perfil guardado, selecciónalo y haz clic en **Edit** (Editar). El perfil Default no se puede editar.
2. Escribe un **Profile name** (Nombre del perfil).
3. Rellena los espacios (consulta la tabla de abajo).
4. Toca **Save and choose chats…** (Guardar y elegir chats…).
5. Para usar el perfil en los chats nuevos, marca **Make this the default** (Convertirlo en el predeterminado). La lista empieza con **New conversation chats** (Chats de conversación nuevos) o **New roleplay chats** (Chats de roleplay nuevos).
6. Marca los chats existentes que deben recibir el perfil ahora.
7. Toca **Apply to N chats** (Aplicar a N chats), o **Save** (Guardar) si no marcaste ninguno.

El creador agrupa los espacios así:

| Grupo | Espacios |
| --- | --- |
| **Chat** | **Connection** (Conexión), **Prompt preset** (Preset de prompt), **Agents** (Agentes), **Tools** (Herramientas) |
| **Story** (Historia) | **Persona**, **Background** (Fondo), **Lorebooks** |
| **Pictures** (Imágenes) | **Image style** (Estilo de imagen) |
| **Behind the scenes** (Entre bastidores) | **Parameters** (Parámetros), **Memory & summary** (Memoria y resumen), **Translation** (Traducción) |

Cómo rellenar los espacios:

- Toca el campo de un espacio para abrir una ventana de selección con búsqueda y las carpetas de tu biblioteca, como en los selectores de presets y lorebooks. En un espacio de un solo elemento, elige **None** (Ninguno) para vaciarlo.
- **Agents** y **Lorebooks** admiten varias selecciones. Marca los elementos en la ventana o usa **Add all** (Añadir todo) en una carpeta. Cada elemento elegido aparece debajo del campo con un botón para quitarlo. **Clear selection** (Borrar la selección) vacía el espacio. **Tools** es una lista de casillas. Marca cada herramienta que quieras activar.
- En una computadora puedes abrir una barra lateral de biblioteca mientras el creador sigue abierto y arrastrar un elemento a su campo.
- **Parameters**, **Memory & summary** y **Translation** solo indican si el perfil los incluye. Cámbialos en Chat settings y luego guarda en el perfil.

En el asistente de chat nuevo, el paso **Use a profile** (Usar un perfil) tiene **New** (Nuevo) junto al campo del perfil y **Edit** junto a un perfil guardado. Después de guardar, el asistente selecciona ese perfil.

<a id="the-profiles-tab"></a>

## La pestaña Profiles

Para administrar perfiles fuera de un chat, abre el panel **Presets** y elige la pestaña **Profiles** (Perfiles). Enumera todos los perfiles de Conversation y Roleplay, con el perfil **Default** de cada modo al principio. Los botones de encima de la lista (**All** (Todos), **Conversation**, **Roleplay**) filtran por modo y **Search profiles** (Buscar perfiles) filtra por nombre. Una estrella marca el perfil predeterminado de cada modo para chats nuevos.

- Haz clic en un perfil para abrirlo en el editor de perfiles en el centro de la pantalla. **Back** (Volver) guarda los cambios y **Cancel** (Cancelar) los descarta. Los perfiles **Default** no se pueden editar ni abrir.
- **Create settings profile** (Crear perfil de ajustes) abre un perfil vacío. Elige su modo con **Conversation** o **Roleplay**. Un perfil guardado conserva su modo.
- Pasa el cursor sobre una fila para marcar el perfil como predeterminado, duplicarlo, exportarlo o eliminarlo. En un teléfono estos botones siempre aparecen en el borde derecho de la fila.
- **Select profiles** (Seleccionar perfiles) exporta o elimina varios perfiles a la vez. **Select all profiles** (Seleccionar todos los perfiles) omite los perfiles **Default**, que no se pueden eliminar. Cada perfil se exporta en un archivo propio.
- **Import settings profile (.json)** (Importar perfil de ajustes (.json)) carga un archivo `.marinara-settings-profile.json`.

**Edit** en Chat settings sigue abriendo el editor en una ventana sobre el chat.

## Guardar los ajustes del chat en un perfil

Para actualizar un perfil desde un chat, aplícalo, cambia el chat y luego usa la fila de iconos bajo el menú desplegable.

| Botón | Etiqueta | Resultado |
| --- | --- | --- |
| Save | **Save current chat settings into this profile** | Reemplaza los valores guardados del perfil. |
| Rename | **Rename profile** | Cambia el nombre. |
| Import | **Import settings profile (.json)** | Carga un archivo de perfil. |
| Export | **Export settings profile (.json)** | Descarga el perfil. |
| Delete | **Delete profile** | Elimina el perfil para siempre. |

### Actualizar otros chats que usan el perfil

Cada chat conserva su propia copia de los ajustes de un perfil, así que guardar un perfil no cambia otros chats por sí solo. Cuando otros chats del mismo modo lo usan, el cuadro de diálogo **Other chats use this profile** (Otros chats usan este perfil) pregunta:

- **Save to this profile only** (Guardar solo en este perfil) guarda el perfil y deja los otros chats como están.
- **Save and update N other chats** (Guardar y actualizar otros N chats) también copia los ajustes de Chat settings del perfil en esos chats. Reemplaza sus propios cambios en esos ajustes, y un ajuste que dejaste en su valor predeterminado en el chat desde el que guardas vuelve a su valor predeterminado en ellos.

Cuando ningún otro chat usa el perfil, **Save** funciona sin preguntar. Las salas multijugador nunca se actualizan de esta forma.

<a id="choosing-the-default-profile"></a>

## Elegir el perfil predeterminado

La estrella junto al menú desplegable marca el perfil que se usa automáticamente en los chats nuevos de ese modo. Solo un perfil por modo puede ser el predeterminado. Las etiquetas son **Mark this profile as default for new chats in this mode** (Marcar este perfil como predeterminado para los chats nuevos de este modo), **This profile is the default for new chats in this mode** (Este perfil es el predeterminado para los chats nuevos de este modo) y **Select a profile to mark it as default** (Selecciona un perfil para marcarlo como predeterminado). También puedes marcar **Make this the default** en el creador.

## Importar y exportar un perfil

**Export settings profile (.json)** descarga un archivo `.marinara-settings-profile.json` que puedes guardar como copia de seguridad o compartir. **Import settings profile (.json)** crea un perfil nuevo a partir de un archivo compatible y nunca sobrescribe uno existente. Las exportaciones anteriores también se pueden importar. Una importación fallida muestra **Import failed** (No se pudo importar).

Los perfiles guardan ajustes, no secretos del proveedor. Un perfil exportado o importado también deja fuera el webhook de Discord mirror, la dirección de DeepLX, la clave de DeepL, la dirección de Intiface y la carpeta de Music DJ. Los perfiles que guardas en esta instalación los conservan. Los archivos exportados omiten la persona, los lorebooks y las elecciones de variables del preset, porque pertenecen a esta instalación.

## El perfil Default

Conversation y Roleplay tienen cada uno un perfil integrado **Default** (Predeterminado). Aplicarlo restaura los ajustes controlados por el perfil a los valores predeterminados de Marinara para ese modo. No se puede renombrar, sobrescribir ni eliminar. Los controles desactivados dicen **Cannot save into the Default profile**, **Cannot rename the Default profile** y **Cannot delete the Default profile**.

<a id="favorite-window-layouts"></a>

## Diseños de ventanas favoritos

Un perfil con un diseño guardado tiene prioridad sobre el diseño favorito (la estrella junto a **Reset view**, no la estrella junto al menú desplegable **Profile**), y un perfil sin él conserva la disposición del chat. Consulta [Elegir un diseño para chats nuevos](windows-and-layouts.md#choose-a-layout-for-new-chats).

## Qué incluye un perfil

Un perfil guarda cómo se comunica el chat con el modelo:

- La conexión.
- El preset de prompt (llamado prompt source en Conversation), con las elecciones que hiciste para sus [variables del preset](../prompts/preset-variables.md). Aplicar el perfil le da al chat esas elecciones. Si un perfil se guardó antes de que los perfiles almacenaran estas elecciones, el chat conserva sus elecciones actuales.
- Los agentes y las herramientas.
- La traducción, Memory recall y Advanced parameters.
- El diseño de ventanas y botones: posiciones, tamaños, fijaciones, bloqueos, qué herramientas están dentro de Chat settings o separadas, las ventanas de controles abiertas y las posiciones de los botones en computadoras y teléfonos. Los perfiles sin diseño guardado, como **Default**, dejan el diseño del chat tal como está.
- Si los consejos de diseño están ocultos. Aplicar **Default**, o un perfil antiguo sin esta elección, vuelve a mostrar los consejos.
- Otras opciones de chat reutilizables.

Un perfil también puede guardar **selecciones iniciales**: una persona, lorebooks que activar y un fondo.

- Aplicar el perfil copia las selecciones al chat. Si el perfil no tiene una selección para alguna de ellas, el chat conserva lo que ya tiene.
- Los demás ajustes del perfil sí reemplazan los del chat.
- Las selecciones no quedan vinculadas al perfil. Los cambios posteriores en el chat no cambian el perfil.
- **Save current chat settings into this profile** reemplaza los lorebooks del perfil por los que se añadieron al chat, con **Add lorebook** (Agregar lorebook) o al aplicar un perfil. Un lorebook que Lorebook Keeper creó para el chat no se guarda. Si no se añadió ningún lorebook, el perfil no tiene ninguno después de guardar. El perfil conserva su propia persona y su propio fondo. Un perfil sin fondo toma el fondo del chat cuando guardas en él.
- Actualizar otros chats nunca cambia su persona, sus lorebooks ni su fondo.

Un perfil no reemplaza el contenido propio del chat: los personajes, los sprites, el resumen, las etiquetas, el prompt de escena y **Author's notes** (Notas del autor). Tampoco guarda el historial de conversación ni ningún estado de ejecución, como las variables de macro, los personajes que desactivaste o una sala multijugador. Un perfil guardado en una versión anterior puede incluir todavía **Author's notes**, pero al aplicarlo se conservan las notas existentes del chat.

### Qué copia Save and update

**Save and update** (Guardar y actualizar) copia esto en los otros chats:

- Opciones de generación y de contexto.
- Opciones de chat grupal.
- Interruptores de funciones y de comandos.
- Agentes y sus opciones.
- Ajustes de memoria y de resumen.
- Traducción.
- El diseño de ventanas.
- Las elecciones de variables del preset, solo en los chats que usan el mismo preset de prompt que el perfil.

Cada chat conserva:

- Su conexión, su preset de prompt y su prompt personalizado.
- Su historia y sus personajes.
- Sus lorebooks y su fondo.
- Sus **Author's notes** y su progreso.
- Su elección de qué comandos de Roleplay solo puede usar su narrador.
- Su elección de si Noodle puede usar sus mensajes.

Advanced parameters y la descripción de imágenes (activada o desactivada, y qué conexión describe las imágenes) solo cambian en los chats que usan la conexión del perfil, porque se configuran para esa conexión. Los horarios de los personajes solo cambian si se activaron o desactivaron en el chat desde el que guardas. Knowledge Retrieval, Knowledge Router, Lorebook Keeper y Expression Engine siguen activados o desactivados en cada chat como antes, con las mismas plantillas de prompt. Cada chat conserva su propia elección de fuentes, lorebook o sprites para ellos.

## Guías relacionadas

- [Descripción general de Chat settings](chat-settings.md): los ajustes que guarda un perfil.
- [Editor de presets y administrador de prompts](../prompts/presets.md): presets de prompt que puede incluir un perfil.
- [Ventanas, paneles y diseños](windows-and-layouts.md): el diseño de ventanas que puede guardar un perfil.
- [Administrar tu lista de chats](managing-chats.md#applying-a-profile-to-several-chats): aplicar un perfil a varios chats.
