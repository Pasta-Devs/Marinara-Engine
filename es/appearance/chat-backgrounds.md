# Fondos del chat

La biblioteca de fondos contiene las imágenes que subes y eliges a mano para colocarlas detrás de tu chat. Para el agente **Background** (Fondo) que elige un fondo por ti en cada turno, consulta [Fondos de Roleplay](../roleplay/backgrounds.md). Para los fondos generados con IA que se crean desde la galería, consulta [Fondos de escena y la galería](../media/scene-backgrounds.md).

Un fondo de chat se muestra en todos los modos de chat. En los chats de Conversation, ve a **Settings → Appearance → Conversation presentation** y usa **Conversation gradient** (Degradado de Conversation) para teñir la imagen y **Conversation background image opacity** (Opacidad de la imagen de fondo de Conversation) para fijar con qué intensidad se ve. Consulta [Configuración de apariencia](appearance-settings.md).

<a id="where-to-find-backgrounds"></a>
<a id="pick-a-background-for-the-current-chat"></a>

## Cambiar el fondo de un chat

Antes de empezar: abre el chat que quieres cambiar. El fondo que elijas se aplica a ese chat.

1. Abre **Settings → Appearance → Backgrounds** (Configuración → Apariencia → Fondos). El control del fondo muestra una vista previa de la imagen actual, o **Default background** (Fondo predeterminado) cuando no hay ninguna elegida. Debajo, hasta tres fondos **Recent** (Recientes) están a un toque.
2. Haz clic en **Choose from library** (Elegir de la biblioteca). Se abre la ventana **Background library** (Biblioteca de fondos).
3. Haz clic en una miniatura. Aparece una marca de verificación, la imagen se convierte en el fondo de este chat y la ventana se cierra.

Para volver al fondo predeterminado, haz clic en **Reset to default** (Restablecer al predeterminado) en la vista previa, o haz clic de nuevo en la miniatura seleccionada. Para usar tu propia imagen, impórtala primero (consulta [Importar un fondo](#import-a-background)).

La sección **Backgrounds** (Fondos) también tiene el control deslizante **Background blur** (Desenfoque del fondo) y el control **Chat list backgrounds** (Fondos en la lista de chats). Consulta [Configuración de apariencia](appearance-settings.md#backgrounds).

## La biblioteca de fondos

La biblioteca combina las imágenes que subiste con el arte integrado que viene con Marinara. Cada imagen tiene una etiqueta.

| Etiqueta | Significado |
| --- | --- |
| **My upload** (Mi subida) | Una imagen que subiste. Puedes renombrarla, etiquetarla y eliminarla. |
| **Game asset** (Recurso del juego) | Arte integrado. Es de solo lectura: no se puede renombrar, etiquetar ni eliminar. |

Los botones de **Filter by source** (Filtrar por fuente) —**All sources** (Todas las fuentes), **My uploads** (Mis subidas), **Game assets** (Recursos del juego) y **Characters** (Personajes: fondos de las galerías de personajes y personas)— muestran cuántas imágenes contiene cada uno.

<a id="import-a-background"></a>

### Importar un fondo

1. En la ventana **Background library**, busca **Import backgrounds** (Importar fondos) junto al cuadro de búsqueda.
2. Tócalo o haz clic en él y elige archivos de imagen. Puedes elegir varios a la vez. En una computadora también puedes soltar archivos sobre él.
3. Espera. Muestra **Importing…** mientras trabaja.

Las nuevas imágenes aparecen en la cuadrícula con la etiqueta **My upload**.

Cada archivo debe ser JPG, PNG, GIF, WebP o AVIF, de hasta 20 MB. Marinara comprueba lo que contiene el archivo, no su nombre. Un archivo que no es una imagen y que se renombra a `.png` se rechaza.

### Buscar y filtrar

- **Search backgrounds** (Buscar fondos) filtra por nombre, etiqueta u origen. Una línea de recuento muestra cuántos coinciden, por ejemplo "3 of 20 backgrounds". Haz clic en la X del cuadro para borrarlo.
- **Sort backgrounds** (Ordenar fondos) ofrece **Manual order** (Orden manual), **A-Z**, **Z-A**, **Newest** (Más recientes) y **Oldest** (Más antiguos). Con **Manual order**, arrastra para reordenar, o pulsa <kbd>Alt</kbd>+<kbd>Up</kbd> o <kbd>Alt</kbd>+<kbd>Down</kbd> en una imagen que tenga el foco.
- Las fichas de carpeta **All folders** (Todas las carpetas), **Favorites** (Favoritos) y **Unfiled** (Sin archivar), más una ficha por cada carpeta, filtran por carpeta.
- En las etiquetas, **All** (Todas) borra los filtros de etiquetas. Expande **Tags** (Etiquetas) y elige una o más etiquetas. Con **All (AND)** (Todas), el valor predeterminado, una imagen debe tener todas las etiquetas elegidas. Con **Any (OR)** (Cualquiera), basta con una.

Haz clic en la estrella de una imagen para añadirla a tus favoritos. No cambia el fondo predeterminado.

### Organizar los fondos en carpetas

Las carpetas organizan la biblioteca sin mover ni ocultar los archivos de imagen.

1. Haz clic en **New folder** (Carpeta nueva), escribe un nombre y haz clic en **Add** (Añadir).
2. Toca el botón **Move to folder** (Mover a una carpeta) de una imagen y elige la carpeta. O arrastra la imagen sobre una ficha de carpeta. En un teléfono o una tableta, mantén pulsada la imagen y luego arrástrala.
3. Para devolver una imagen, arrástrala sobre **Unfiled**.
4. Selecciona una ficha de carpeta para mostrar los botones del lápiz (**Rename folder**, Renombrar la carpeta) y de la papelera (**Delete folder**, Eliminar la carpeta).

Eliminar una carpeta devuelve sus imágenes a **Unfiled** y no las elimina. Las carpetas se guardan en el servidor y se incluyen en las copias de seguridad. El agente **Background** sigue viendo todos los fondos, incluidos los que están en carpetas.

### Renombrar un fondo

Solo puedes renombrar las imágenes **My upload**.

1. Haz clic en el lápiz (**Rename background**, Renombrar el fondo) de la imagen.
2. Escribe el nuevo nombre. No necesitas la extensión del archivo.
3. Haz clic en **Save** (Guardar).

### Etiquetar un fondo

Solo puedes etiquetar las imágenes **My upload**.

1. Haz clic en el icono de etiqueta (**Edit tags**, Editar etiquetas) de la imagen.
2. Escribe una etiqueta en **Add tag…** (Añadir etiqueta…). Marinara sugiere etiquetas que usaste antes.
3. Pulsa <kbd>Enter</kbd> o haz clic en **Add**.

Para quitar una etiqueta, haz clic en ella mientras editas las etiquetas.

<a id="download-a-background"></a>

### Descargar un fondo

Haz clic en el icono de descarga (**Download background**, Descargar fondo) de cualquier imagen, incluidas las integradas. En un iPhone o iPad, se abre la hoja para compartir. Si no se abre, toca **Save file** (Guardar archivo) en el mensaje que aparece.

### Eliminar un fondo

Solo puedes eliminar las imágenes **My upload**.

1. Haz clic en el icono de la papelera (**Delete background**, Eliminar el fondo) de la imagen.
2. Confirma.

Si era el fondo del chat actual o el fondo de Roleplay predeterminado, Marinara vuelve al predeterminado integrado.

## Establecer un fondo de Roleplay predeterminado

El fondo de Roleplay predeterminado es la imagen con la que empieza cada chat de Roleplay nuevo.

1. En la ventana **Background library**, busca la imagen.
2. Haz clic en su icono del pin (**Set as default for new Roleplay chats**, Establecer como predeterminado para los chats de Roleplay nuevos).

La miniatura muestra una etiqueta **Default** (Predeterminado). Para deshacerlo, haz clic de nuevo en el pin de esa imagen, o haz clic en **Reset Roleplay default** (Restablecer el predeterminado de Roleplay) encima de la cuadrícula. Ese botón solo aparece cuando tu predeterminado difiere del integrado.

## Background blur

**Background blur** suaviza el fondo detrás del chat para que el texto sea más fácil de leer. Se aplica a los fondos de todos los modos de chat.

1. En la sección **Backgrounds**, busca el control deslizante **Background blur**.
2. Arrástralo de 0 a 24. Un valor más alto significa más desenfoque.

En 0 se lee **Off** y los fondos se mantienen nítidos. El predeterminado es 0.

## Dónde se guardan tus elecciones de fondo

| Ajuste | Dónde se guarda |
| --- | --- |
| La imagen de fondo que eliges para un chat | Con ese chat en el servidor. La ves en cualquier dispositivo donde abras el chat. |
| Las carpetas y sus asignaciones | En el servidor, con la biblioteca. |
| El fondo de Roleplay predeterminado y **Background blur** | Con los ajustes de tu app. Se sincronizan con otros navegadores y dispositivos que usan el mismo servidor. |

Para el modelo de sincronización completo, consulta [Cómo se sincronizan los ajustes entre dispositivos](../settings/settings-overview.md#how-settings-sync-across-devices).

## Guías relacionadas

- [Fondos de Roleplay](../roleplay/backgrounds.md): el agente Background que elige un fondo en cada turno.
- [Fondos de escena y la galería](../media/scene-backgrounds.md): fondos de escena generados con IA desde la galería. También se guardan en esta biblioteca.
- [Configuración de apariencia](appearance-settings.md): la pestaña Appearance completa.
