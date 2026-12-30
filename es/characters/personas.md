# Personas

Una persona es la tarjeta de personaje que te representa en un chat: tu nombre, tu descripción y otros datos opcionales. Marinara los envía en cada prompt (las instrucciones enviadas a la IA) para que la IA sepa con quién está hablando. Puedes tener muchas personas y elegir una por chat. Para usar una, consulta [Elegir tu persona en un chat](choosing-your-persona.md).

## Crear una persona

1. Haz clic en **Personas** en la barra de navegación superior. Si no aparece, abre primero **More** (Más).
2. Haz clic en **Add** (Añadir). Se abre la ventana **Create persona** (Crear persona).
3. Escribe un nombre en **Name** (Nombre). Es el único campo obligatorio.
4. Haz clic en **Create** (Crear).

La persona se crea con una descripción vacía y se abre en el Persona editor.

5. Abre la sección **Personality & story** (Personalidad e historia) y escribe tu **Description** (Descripción): tu nombre, tu aspecto y cómo actúas.
6. Haz clic en **Save** (Guardar) en el encabezado.

Después, elígela en el chat donde quieras usarla. Consulta [Elegir tu persona en un chat](choosing-your-persona.md).

## Qué hace una persona

Marinara envía tu persona a la IA en cada prompt. Elige **None** (Ninguna) en un chat para no enviar ninguna persona. Sin persona, la IA te llama "User" (Usuario).

El macro `{{user}}` es un marcador de posición. Marinara lo reemplaza por el nombre de la persona antes de enviar el prompt. Si tu persona se llama Alex, `{{user}}` se convierte en Alex. Consulta [Macros](../prompts/macros.md).

## El panel Personas

El panel **Personas** es tu biblioteca de personas. En **List view**, haz clic en una fila para abrir esa persona en el Persona editor. En **Grid view**, haz clic en una imagen para ver la persona más grande y luego en **Edit persona** (Editar persona) para abrir el editor.

| Control | Qué hace |
| --- | --- |
| **Download** (Descargar) | Abre el [Card browser](bot-browser.md), donde también puedes encontrar personas en PlotLight. |
| **List view** (Vista de lista) / **Grid view** (Vista de cuadrícula) | Al final del encabezado **Personas**. **Grid view** muestra imágenes. Haz clic en una para ver la persona más grande. El control deslizante **Picture size** (Tamaño de las imágenes), junto a esos botones, hace las imágenes más pequeñas o más grandes. El botón **Full screen** (Pantalla completa) de la cabecera del panel abre la cuadrícula a toda la ventana. En el móvil no aparece este botón. |
| **Add** | Crea una persona. |
| **Import / Export** (Importar / Exportar) | Abre la ventana **Import / Export personas**. |
| **More actions** (Más acciones, **⋯**) | **Select personas** (Seleccionar personas) activa el modo de selección para mover, exportar o eliminar varias a la vez. |
| Cuadro de búsqueda | Texto de marcador de posición **Search personas/tags** (Buscar personas/etiquetas). Coincide con el nombre, la descripción, el comentario y las etiquetas. Para las búsquedas por etiquetas, consulta [Búsqueda](library-organization.md#search). |
| Menú desplegable de orden | **Manual order** (Orden manual), **A-Z**, **Z-A**, **Newest** (Más recientes), **Oldest** (Más antiguas), **Most tokens** (Más tokens) o **Fewest tokens** (Menos tokens) (tamaño estimado, que también aparece en cada fila). |
| **New folder** (Nueva carpeta) | Crea una carpeta. Las carpetas pueden contener carpetas: consulta [Carpetas dentro de carpetas](library-organization.md#folders-inside-folders). |
| **Tags** (Etiquetas) | Abre la lista de etiquetas para filtrar. Consulta [Etiquetas](library-organization.md#tags). |

En **Manual order**, arrastra una fila, o pulsa <kbd>Alt</kbd>+<kbd>Up</kbd> o <kbd>Alt</kbd>+<kbd>Down</kbd> en una fila con el foco. En una pantalla táctil, mantén pulsada una fila para tomarla. Pasa el cursor sobre una fila para ver **Duplicate** (Duplicar) y **Delete** (Eliminar). Aparece un botón **Load more** (Cargar más) cuando hay más personas de las que muestra una página. Si no tienes ninguna, el panel dice **No personas yet** (Todavía no hay personas).

### Hacer flotar el panel Personas (computadora)

Haz clic en **Float Personas** (Hacer flotar Personas) en la cabecera del panel, el botón de imagen en imagen, o arrastra con firmeza la cabecera, para abrir el panel en su propia ventana junto a tu trabajo. Si lo ensanchas, la lista muestra sus filas en dos columnas, y en tres en una ventana muy ancha. Mover, acoplar y cerrar funcionan como en Settings: consulta [Hacer flotar un panel junto a tu trabajo](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## El Persona editor

Al abrir una persona, el área de chat se reemplaza por el Persona editor a página completa. El encabezado tiene:

- Una flecha **Back** (Atrás).
- El recuadro del avatar. Haz clic en él para subir una imagen. Si tienes configurada una conexión de generación de imágenes, un botón de varita también genera una.
- El campo de nombre y un campo de comentario, para una etiqueta corta como `Modern AU version`.
- **Save**, que permanece desactivado hasta que cambies algo.
- El menú **…** (**More actions**, Más acciones), con **Ask Professor Mari** (Pregúntale a Professor Mari), **Export persona** (Exportar persona), **Move to Characters** (Mover a Personajes), **Add persona as character** (Añadir persona como personaje), **Duplicate persona** (Duplicar persona) y **Delete persona** (Eliminar persona).

Al salir del editor, primero se guardan tus cambios. Si el guardado falla, el editor permanece abierto con tu borrador.

El editor de personas funciona como el [Character editor](creating-and-editing-characters.md#the-character-editor-at-a-glance): un panel lateral enumera sus secciones en grupos, y todas las secciones están en una misma página por la que te desplazas. Las notas de abajo cubren lo que cambia.

| Sección | Notas propias de las personas |
| --- | --- |
| **Basics** (Datos básicos) | El avatar, **Name**, **Creator** (Creador), **Title / comment** (Título / comentario), **Phonetic name** (Nombre fonético, que solo se usa cuando el texto a voz lee tu nombre), **Other names** (Otros nombres) y **Tags**. Los chats de Roleplay pueden mostrar tus otros nombres con el color del nombre. Consulta [Colorear tu nombre en los mensajes](choosing-your-persona.md#color-your-name-in-messages). |
| **Personality & story** | Consulta [Personalidad e historia](#personality--story) más abajo. |
| **Appearance** (Apariencia) | Tu aspecto, con **Image tags** (Etiquetas de imagen) y **Wardrobe** (Vestuario), como en los personajes. |
| **Colors** (Colores) | Colores del nombre, del diálogo y del cuadro de mensaje. Consulta [Colores del personaje y Estadísticas de Roleplay](colors-and-stats.md). |
| **Images** (Imágenes) | **Character sheet** (Hoja del personaje), **Sprites** y **Gallery** (Galería), igual que en los personajes. Consulta [Sprites de personaje](sprites.md) y [Galerías de personajes y personas](galleries.md). |
| **Dialogue** (Diálogo) | **Example dialogue** (Diálogo de ejemplo): intercambios de muestra. Sepáralos con `<START>`. Usa `{{user}}` para tu persona y `{{char}}` para el otro personaje. Una persona no tiene saludos. |
| **Conversation** | Campos que solo se usan en el modo Conversation. Consulta [Perfiles de Conversation mode](../conversation/profiles.md). |
| **Lorebook** | Adjunta lorebooks (libros de trasfondo) que se activan cuando esta persona está en el chat. Consulta [Vincular lorebooks a personajes y personas](../lorebooks/linking-to-characters.md). |
| **Game stats** (Estadísticas de juego) | Barras de estado y atributos RPG. Consulta [Estadísticas de la persona](colors-and-stats.md#persona-stats). |
| **Card details** (Detalles de la tarjeta) | **Persona ID** (ID de persona) con **Copy** (Copiar), **Version** (Versión, predeterminada `1.0`) con un interruptor **Automatic versioning** (Control de versiones automático), **Summary** (Resumen, una o dos frases para la vista previa de la tarjeta y la búsqueda en **Personas**, que no se envían a la IA en los chats), **Creator notes** (Notas del creador, que nunca se envían a la IA) y **Version history** (Historial de versiones). |

Una persona no tiene sección **Greetings & dialogue** (Saludos y diálogo), **Player setup** (Configuración del jugador), **Voice** (Voz) ni **Prompts & scripts** (Prompts y scripts).

<a id="card-tab"></a>

<a id="personality--story"></a>

### Personalidad e historia

La sección **Personality & story** contiene los campos que te describen ante la IA.

| Campo | Qué escribir | Se envía a la IA |
| --- | --- | --- |
| **Description** | Tu identidad y tu rol generales. | En cada prompt |
| **Personality** (Personalidad) | Temperamento, comportamiento, hábitos de habla. | Sí |
| **Backstory** (Trasfondo) | Historia, origen, relaciones. | Sí |
| **Scenario** (Escenario) | Tu situación predeterminada en los roleplays. | Sí |
| **Public face** (Imagen pública) | La tarjeta sin sus partes privadas. | Solo con `{{personaPublicFace}}`, cuando la fuente **Persona** de un agente está en **Public face** o con **Send public face** en un chat de Roleplay |

**Public face** y la pestaña **Image tags** de **Appearance**, con sus **Negative tags** (Etiquetas negativas), funcionan igual que en los personajes. Consulta [Personalidad e historia](creating-and-editing-characters.md#personality--story) y [Apariencia](creating-and-editing-characters.md#appearance). Un chat de Roleplay también puede enviar tu **Public face** en lugar del resto de tu tarjeta. Consulta [Enviar solo tu imagen pública](choosing-your-persona.md#send-only-your-public-face). Los cuadros de texto admiten macros.

Estas funciones son iguales que en los personajes, pero con la persona como sujeto:

- El botón de varita encima de cada campo lo escribe por ti. Consulta [Escribir un campo de la tarjeta con la varita](creating-and-editing-characters.md#write-a-card-field-with-the-wand).
- **Wardrobe**, en **Appearance**, contiene atuendos y transformaciones que un chat puede elegir en **Chat settings → Wardrobe** (Ajustes del chat → Vestuario). Consulta [Vestuario: atuendos y transformaciones](wardrobe.md).
- **Add alternative field** (Añadir campo alternativo), debajo de cada campo, da a los chats seleccionados una versión distinta. La lista **Active in** (Activo en) solo muestra los chats que usan esta persona, y las asignaciones se pausan cuando un chat elige otra persona. Puedes poner nombre a cada alternativa y cambiar entre ellas desde **Chat settings → Card field alternatives** (Ajustes del chat → Alternativas de campos de la tarjeta). Consulta [Usar un campo alternativo en chats seleccionados](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Version history** está en la sección **Card details**. Antes de tu primera edición dice `Previous persona states will appear here after the next edit.` **Reset** (Restablecer) elimina todas las instantáneas y establece la versión en 1.0. Consulta [Historial de versiones](creating-and-editing-characters.md#version-history).

<a id="stats-tab"></a>

### Estadísticas de juego

La sección **Game stats** tiene dos bloques separados: **Enable Persona Stats** (Activar estadísticas de la persona), barras de estado para necesidades como el hambre y el ánimo que el agente **Persona Stats** ajusta a medida que avanza la historia, y **Enable Roleplay stats** (Activar Estadísticas de Roleplay), reservas como HP y atributos como la fuerza. También tiene **Tracker custom fields** (consulta [Campos personalizados del tracker](colors-and-stats.md#tracker-custom-fields)), **Game mode icon** (Icono de Game mode) y, cuando hay instalado un conjunto de reglas de Game mode, **Ruleset sheets** (Fichas de conjuntos de reglas). Los valores que estableces son los predeterminados de inicio para los chats nuevos. Consulta [Estadísticas de la persona](colors-and-stats.md#persona-stats) y [Cómo actualizan los agentes tus estadísticas](colors-and-stats.md#how-agents-update-your-stats).

## Importar y exportar personas

Las personas usan la misma ventana de importación y los mismos formatos de exportación que los personajes. Para importar, haz clic en **Import / Export** en el panel **Personas** y luego en **Import** (Importar). La ventana **Import persona** (Importar persona) acepta los mismos archivos que **Import character** (Importar personaje), varios a la vez. Para exportar, haz clic en **…** y luego en **Export persona** en el editor. Para exportar varias, haz clic en **Import / Export** y luego en **Export** (Exportar), marca las personas y haz clic en **Export (N)**. La ventana **Export persona** (Exportar persona) ofrece **Marinara native** (Nativo de Marinara), **Compatible JSON** (JSON compatible) y **Compatible PNG card** (Tarjeta PNG compatible). Consulta [Importar y exportar personas](import-export.md#import-and-export-personas).

## Duplicar o eliminar una persona

Para duplicar, haz clic en **Duplicate** en una fila o en **Duplicate persona** en el menú **…** del editor. La copia se llama "{original name} (copy)" y conserva todos los campos de tarjeta, colores, estadísticas y campos de convo. Ningún chat cambia de persona.

Para eliminar, haz clic en **Delete** en una fila o en **Delete persona** en el menú **…** del editor, y luego confirma. No se puede deshacer. Para eliminar muchas, haz clic en **More actions** (**⋯**) y luego en **Select personas**, marca las personas y usa **Delete** en la barra de selección. Si una eliminación falla, esas personas siguen seleccionadas para que puedas volver a intentarlo.

<a id="move-a-card-between-characters-and-personas"></a>

## Mover una tarjeta entre Characters y Personas

**Move to Characters**, en el menú **…** del Persona editor, y **Move to Personas** (Mover a Personas), en el del Character editor, mueven la misma tarjeta en la otra biblioteca. No se copia nada. La tarjeta conserva sus chats, su galería, sus versiones, sus lorebooks y su voz, y el editor sigue abierto en ella.

- Los cambios sin guardar se guardan primero. Si el guardado falla, la tarjeta se queda donde está.
- Cada biblioteca tiene sus propias carpetas, así que la tarjeta se quita de las carpetas en las que estaba.
- Un mensaje ofrece **Undo** (Deshacer) durante unos segundos. Devuelve la tarjeta a las carpetas en las que estaba antes.
- Professor Mari sigue siendo un personaje.
- Si interpretas la tarjeta en un chat, la sigues interpretando después del traslado. Sus lorebooks, su atuendo y su historial de mensajes en ese chat se conservan.
- Una partida existente conserva a su jugador después de un traslado. Para una partida nueva, solo puedes elegir un jugador de entre tus personas.

Para conservar la tarjeta y crear una copia independiente en la otra biblioteca, usa **Add persona as character** o **Import character as persona** (Importar personaje como persona).

## Añadir una persona como personaje

**Add persona as character**, en el menú **…** del encabezado del editor, crea una tarjeta nueva entre tus personajes. Copia los campos de la tarjeta y el avatar, pero no la galería ni la hoja de personaje. Vuelve a ajustar tres cosas en la tarjeta nueva: el recorte del avatar, un **Game mode icon** tomado de la galería y los chats que usan un campo alternativo. La persona queda como estaba. Para editar la tarjeta nueva, consulta [Crear y editar personajes](creating-and-editing-characters.md).

## Guías relacionadas

- [Elegir tu persona en un chat](choosing-your-persona.md)
- [Colores del personaje y Estadísticas de Roleplay](colors-and-stats.md)
- [Vestuario: atuendos y transformaciones](wardrobe.md)
- [Crear y editar personajes](creating-and-editing-characters.md)
- [Perfiles de Conversation mode](../conversation/profiles.md)
- [Macros](../prompts/macros.md)
