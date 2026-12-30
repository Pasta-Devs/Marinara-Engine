# Organiza tu biblioteca de personajes

El panel **Characters** (Personajes) es la lista de la barra lateral con todos los personajes que has creado o importado. Úsalo para buscar, ordenar, agrupar personajes en carpetas, marcar favoritos, filtrar por etiquetas y exportar o eliminar muchos a la vez.

## El panel Characters

Desde la parte superior del panel puedes:

- Haz clic en **Download** (Descargar) para abrir el [Card browser](bot-browser.md) y encontrar personajes en sitios públicos.
- Haz clic en **Add** (Añadir) para abrir la ventana **Create character** (Crear personaje).
- Haz clic en **Import / Export** (Importar / Exportar) para importar archivos de personaje o exportar varios personajes. Consulta [Importar y exportar tarjetas de personaje](import-export.md).
- Haz clic en **More actions** (Más acciones; el botón **⋯** junto al menú de ordenación) y elige **Select characters** (Seleccionar personajes) para activar el modo de selección y hacer acciones en lote.

Cada fila muestra el avatar, el nombre, una línea de título opcional, el creador y la versión, hasta 3 etiquetas y una estimación aproximada de tokens (fragmentos de texto). Una pequeña insignia de estrella marca un favorito. Pasa el cursor sobre una fila para ver **Duplicate** (Duplicar) y **Delete** (Eliminar). Si tienes muchos personajes, haz clic en **Load more** (Cargar más) en la parte inferior para cargar la siguiente página.

### Vista de cuadrícula

Los botones **List view** (Vista de lista) y **Grid view** (Vista de cuadrícula) están al final del encabezado **Characters**, encima de la lista. Marinara recuerda tu elección en cada panel.

La cuadrícula muestra una imagen por personaje, con más columnas cuanto más ancho es el panel. Arrastra el control deslizante **Picture size** (Tamaño de las imágenes), junto a los botones, para hacer las imágenes más pequeñas o más grandes, de 10% a 300%. El botón **Full screen** (Pantalla completa) de la cabecera del panel abre la cuadrícula a toda la ventana. En el móvil no aparece este botón. Pulsa **Escape** o el botón de cerrar para volver. Al abrir un editor también se cierra. Haz clic en una imagen para ver la tarjeta más grande. Desde ahí, **Edit character** (Editar personaje) abre el editor y **Chat now** (Chatear ahora) inicia un chat.

### Hacer flotar el panel Characters (computadora)

Haz clic en **Float Characters** (Hacer flotar Characters) en la cabecera del panel, el botón de imagen en imagen, o arrastra con firmeza la cabecera, para abrir el panel en su propia ventana junto a tu trabajo. Si lo ensanchas, la lista muestra sus filas en dos columnas, y en tres en una ventana muy ancha. Mover, acoplar y cerrar funcionan como en Settings: consulta [Hacer flotar un panel junto a tu trabajo](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

<a id="search"></a>

## Búsqueda

Escribe en el cuadro de búsqueda de la parte superior. El texto de marcador de posición dice **Search characters/tags** (Buscar personajes/etiquetas). El texto simple coincide con el nombre, el título, la descripción y las etiquetas de un personaje, sin distinguir mayúsculas de minúsculas. Si escribes `knight`, se muestran todos los personajes con "knight" en cualquiera de esos campos.

| Búsqueda | Qué encuentra |
| --- | --- |
| `male genshin` o `male,genshin` | Tarjetas que tienen ambas etiquetas exactas. |
| `male "Modern AU"` | Pon entre comillas una etiqueta que tenga espacios o comas. |
| `-tag:"slow burn"` | Oculta todas las tarjetas con esa etiqueta, aunque el resto de tu búsqueda coincida. |
| `-vampire` | Lo mismo, para una etiqueta de una sola palabra. Puedes omitir las comillas. |
| `mage -tag:"villain"` | Tarjetas que coinciden con "mage", sin las etiquetadas como "villain". |

Las búsquedas normales de frases siguen funcionando. La misma búsqueda funciona para las personas.

## Ordenar

Elige un orden en el menú desplegable de orden, junto al cuadro de búsqueda.

| Opción | Qué hace |
| --- | --- |
| **Manual order** (Orden manual) | El orden que fijas tú. |
| **A-Z** | Nombres de la A a la Z. |
| **Z-A** | Nombres de la Z a la A. |
| **Newest** (Más recientes) | Primero los creados más recientemente. |
| **Oldest** (Más antiguos) | Primero los creados hace más tiempo. |
| **Favorites** (Favoritos) | Primero los favoritos, luego el resto. |
| **Most tokens** (Más tokens) | Primero las tarjetas más grandes, según la estimación que muestra cada fila. Las carpetas se ordenan por el total de sus tarjetas. |
| **Fewest tokens** (Menos tokens) | Primero las tarjetas más pequeñas. |

La ordenación por tamaño te ayuda a encontrar tarjetas que quieras abreviar o ampliar. La cifra estima el tamaño del texto propio de la tarjeta y no procede del tokenizador de tu modelo. Las personas, los lorebooks y los presets de prompts ofrecen las mismas dos opciones.

Para fijar un orden manual, arrastra una fila hacia arriba o hacia abajo, o pulsa <kbd>Alt</kbd>+<kbd>Up</kbd> o <kbd>Alt</kbd>+<kbd>Down</kbd> en una fila con el foco. Cualquiera de las dos cosas cambia el orden a **Manual order**.

## Carpetas

Las carpetas agrupan personajes relacionados, por ejemplo por historia o por serie, para que una lista larga sea más fácil de recorrer. Son opcionales.

1. Haz clic en **New folder** (Nueva carpeta), escribe un nombre y haz clic en **Create** (Crear).
2. Para renombrarla más tarde, haz doble clic en ella, tócala dos veces, o selecciónala y pulsa <kbd>F2</kbd>. Escribe el nuevo nombre y pulsa <kbd>Enter</kbd>.
3. Arrastra la fila de un personaje sobre la carpeta para meterlo dentro. Una vez que tienes una carpeta, una línea de ayuda dice **Drag and drop characters to folders, double-click or double-tap to rename** (Arrastra y suelta personajes en carpetas, haz doble clic o toca dos veces para renombrar).

Para sacar un personaje, pasa el cursor sobre su fila dentro de la carpeta y haz clic en el botón de quitar de la carpeta, o arrástralo fuera. Haz clic en una carpeta para expandirla o contraerla. El número junto a su nombre muestra cuántos personajes contiene.

En una pantalla táctil, mantén pulsada una fila para tomarla y luego arrástrala. Deslizar el dedo con normalidad sigue desplazando la lista.

Para mover varios a la vez, sostén una fila y toca otras filas con un segundo dedo para añadirlas a una pila. Luego arrastra la pila sobre una carpeta.

Para eliminar una carpeta, pasa el cursor sobre ella y haz clic en su botón de papelera. Una carpeta con personajes te pide que confirmes: **Delete "name"? Its N characters will stay in the library and move out of the folder.** (¿Eliminar "nombre"? Sus N personajes permanecerán en la biblioteca y saldrán de la carpeta). Una carpeta vacía se elimina de inmediato. Eliminar una carpeta nunca elimina los personajes que contiene.

<a id="folders-inside-folders"></a>

### Carpetas dentro de carpetas

Una carpeta puede contener otras carpetas, hasta seis niveles de profundidad. Por ejemplo, una carpeta **Fantasía** puede contener una carpeta para cada serie. Las carpetas se anidan de la misma forma en los paneles Characters, Personas, Lorebooks, Agents y Presets, en **Connections** (Conexiones) y en la lista de chats.

- Para crear una carpeta dentro de otra, pasa el cursor sobre la carpeta, haz clic en **New subfolder** (Nueva subcarpeta) y escribe un nombre. En **Connections**, **New subfolder** y **Move folder** (Mover carpeta) están en el menú **⋯** de la carpeta.
- Para meter una carpeta dentro de otra, arrástrala sobre el nombre de esa carpeta. Si en cambio la sueltas encima o debajo de una carpeta, queda junto a ella, en el mismo nivel.
- O pasa el cursor sobre la carpeta, haz clic en **Move folder** y elige adónde va. **Top level** (Nivel superior) la saca de todas las carpetas. Solo puedes mover las carpetas de regex, de herramientas y de perfiles con **Move folder**.

Al cerrar una carpeta se ocultan las carpetas que contiene. El número junto a una carpeta cuenta los elementos que contienen ella y sus subcarpetas. Al buscar, se abren todas las carpetas que llevan hasta una coincidencia. Los selectores, como los de presets y de lorebooks en los ajustes de un chat, también muestran las subcarpetas debajo de la carpeta a la que pertenecen.

Al eliminar una carpeta que está dentro de otra, lo que contenía, subcarpetas incluidas, pasa a esa otra carpeta. Al eliminar una carpeta del nivel superior, sus subcarpetas pasan al nivel superior.

Una carpeta no puede ir dentro de sí misma ni de una de sus propias subcarpetas, ni a más de seis niveles de profundidad. Si lo intentas, Marinara te dice por qué.

### Usar una carpeta como lista de un chat grupal

Cada carpeta es también una lista guardada para los chats grupales. Cuando configuras un chat con más de un personaje, **Add all** (Añadir todos) en una carpeta del selector de personajes añade en un solo paso todos los personajes que contiene. Consulta [Chats grupales y conversaciones grupales](../chats/group-chats.md).

## Favoritos y etiquetas

### Favoritos

Abre un personaje y haz clic en su estrella **Favorite** (Favorito) para activarla o desactivarla. No puedes marcarlo desde la lista del panel. Los favoritos muestran una pequeña insignia de estrella. Debajo del cuadro de búsqueda, tres botones filtran la lista:

- **All** muestra todos los personajes.
- **Favs** muestra solo los favoritos.
- **Non-favs** muestra solo los personajes que no son favoritos.

También puedes elegir **Favorites** en el menú desplegable de orden para poner los favoritos arriba.

<a id="tags"></a>

### Etiquetas

Las etiquetas son marcas como `fantasy` o `slow burn`. Las añades en el editor de personajes. Consulta [Datos básicos](creating-and-editing-characters.md#basics). En el panel, haz clic en un chip de etiqueta de cualquier fila para filtrar la lista y dejar solo los personajes que comparten esa etiqueta.

Cuando tus personajes tienen etiquetas, aparece un botón **Tags** (Etiquetas) con un recuento, como **Tags (12)**. Haz clic en él para abrir la lista completa:

- Haz clic en una etiqueta para incluirla como filtro. Haz clic otra vez para excluirla y una tercera vez para quitarla.
- Con varias etiquetas incluidas, **All (AND)** (la opción predeterminada) muestra los personajes que las tienen todas. **Any (OR)** muestra los que tienen al menos una.
- Haz clic en el botón de papelera de una etiqueta para eliminar esa etiqueta de todos los personajes que la tienen. Se te pide que confirmes: **Remove tag "name" from all characters?** (¿Quitar la etiqueta "nombre" de todos los personajes?)
- **Clear** (Limpiar) aparece una vez que hay un filtro de etiqueta activo. Haz clic en él para limpiar los filtros de etiqueta.

También puedes excluir una etiqueta con `-tag:` en el cuadro de búsqueda, como se muestra en [Búsqueda](#search).

<a id="export-or-delete-many-characters"></a>

## Exportar o eliminar muchos personajes

1. Haz clic en **More actions** (el botón **⋯** junto al menú de ordenación) y luego en **Select characters**. Aparece una casilla en cada fila.
2. Haz clic en los personajes que quieras. El encabezado del panel muestra cuántos están seleccionados.
3. Usa la barra de acciones de la parte inferior.

La barra de acciones tiene estos botones:

- **Move** (Mover) pone los personajes seleccionados en una carpeta.
- **Tags** añade, quita o renombra etiquetas en todos ellos.
- **Export** (Exportar) abre la ventana **Export character** (Exportar personaje), donde eliges un formato. Marinara descarga un zip con un archivo por personaje, o solo el archivo de ese personaje cuando hay uno solo seleccionado. Consulta [Exportar varios personajes a la vez](import-export.md#export-many-characters-at-once).
- **Delete** elimina los personajes seleccionados. Antes se te pregunta: **Delete N characters?** (¿Eliminar N personajes?)

En el modo de selección también puedes arrastrar juntos los personajes seleccionados a una carpeta. Para los formatos de archivo, consulta [Importar y exportar tarjetas de personaje](import-export.md).

## Guías relacionadas

- [Importar y exportar tarjetas de personaje](import-export.md)
- [Crear y editar personajes](creating-and-editing-characters.md)
- [Chats grupales y conversaciones grupales](../chats/group-chats.md)
