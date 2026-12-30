# Descripción general de los lorebooks

Un lorebook (libro de trasfondo) es un conjunto de datos del mundo que la IA lee cuando sus palabras clave aparecen en el chat. Úsalo para lugares, facciones, trasfondos y reglas, para no tener que repetirlos en cada mensaje.

Cada lorebook contiene entradas. Una entrada tiene palabras clave disparadoras y un bloque de texto. Cuando una palabra clave aparece en el chat reciente, Marinara agrega el texto de la entrada al prompt, el texto que se envía al modelo para una respuesta. En otras herramientas, los lorebooks también se llaman World Info.

Por ejemplo, una entrada con la palabra clave `Eldoria` y el texto de abajo hace que la IA conozca la ciudad cada vez que alguien la menciona.

```text
Eldoria is a rainy port city ruled by a council of nine merchants.
```

La coincidencia por palabra clave funciona con cualquier modelo y no necesita configuración. Para hacer coincidir por significado en lugar de por palabras exactas, consulta [Búsqueda semántica para lorebooks](semantic-search.md).

## Crear un lorebook y agregar una entrada

1. Abre el panel **Lorebooks** desde la barra superior.
2. Haz clic en **Add** (Añadir: el icono del signo más). Se abre la ventana **Create lorebook** (Crear lorebook).
3. Escribe un **Name** (Nombre). Este campo es obligatorio.
4. Agrega una **Description** (Descripción) si quieres.
5. Elige una **Category** (Categoría). La predeterminada es **Other**. Si vas a vincular este lorebook a un personaje, elige **Character**, porque el selector del personaje solo muestra esa categoría.
6. Opcional: activa **Vectors** (Vectores) para que las entradas también coincidan por significado una vez que las vectorices. Su valor inicial es el de **Settings → Advanced → Features → Vectors on for new lorebooks** (Configuración → Avanzado → Funciones → Vectores activado para los lorebooks nuevos), que está desactivado a menos que lo cambies. Consulta [Búsqueda semántica para lorebooks](semantic-search.md).
7. Haz clic en **Create lorebook**. El nuevo lorebook aparece en la lista.
8. Haz clic en la fila del lorebook. Se abre el editor de página completa.
9. Haz clic en la pestaña **Entries** (Entradas).
10. Haz clic en **Add entry** (Agregar entrada). Aparece una fila de entrada nueva y vacía.
11. Escribe un nombre en la fila, como `Eldoria`, y luego haz clic en la fila para abrirla.
12. En **Primary keys** (Palabras clave principales), escribe `Eldoria` y pulsa <kbd>Enter</kbd>.
13. En **Content** (Contenido), escribe el texto para la IA.

La entrada se guarda automáticamente un momento después de que dejas de escribir, y ves **Saved automatically** (Guardado automáticamente). Ahora la entrada se une al prompt cada vez que su palabra clave coincide. Para las palabras clave, la posición y el momento de activación, consulta [Entradas de lorebook: claves, posición y momento de activación](entries.md).

Si no funcionó: comprueba que el lorebook esté activo en el chat (consulta abajo), que su interruptor **Enabled** (Activado) esté activado y que la palabra clave aparezca en los últimos mensajes. Marinara solo revisa tantos mensajes como indica el ajuste **Scan depth** (Profundidad de análisis).

## Activar un lorebook en un chat

La IA recibe las entradas de un lorebook solo cuando el lorebook está activo en el chat abierto. Hay tres maneras.

| Manera | Dónde se configura | Activo en |
| --- | --- | --- |
| Global | El interruptor **Global** de la pestaña **Overview** (Descripción general) del lorebook | Todos los chats |
| Vinculado | La pestaña **Overview** del lorebook, o el editor del personaje o de la persona | Los chats con ese personaje o esa persona |
| Agregado a un chat | **Chat settings → Lorebooks** (Ajustes del chat → Lorebooks), o el botón de chat de una fila del panel **Lorebooks** | Solo ese chat |

Un lorebook no puede ser global y estar vinculado a la vez. Activar **Global** borra sus vínculos con personajes y personas al guardar.

Para dar los mismos vínculos a otro lorebook, haz clic en **Copy links** (Copiar vínculos) en la pestaña **Overview** (Descripción general), abre el otro lorebook, haz clic en **Paste links** (Pegar vínculos) y guarda. Al pegar, se añaden a los vínculos que ya tiene ese lorebook.

Un lorebook activo también necesita tener activado su interruptor **Enabled**. Para los vínculos, consulta [Vincular lorebooks a personajes y personas](linking-to-characters.md).

## Los ajustes de la pestaña Overview

Abre un lorebook y haz clic en **Overview** para definir cómo se comporta el lorebook completo.

| Ajuste | Qué hace | Predeterminado |
| --- | --- | --- |
| **Scan depth** | Cuántos mensajes recientes revisa Marinara en busca de palabras clave. 0 revisa el chat completo. | 2 |
| **Token budget** (Presupuesto de tokens) | La mayor cantidad de tokens que este lorebook puede agregar a una respuesta. 0 significa sin límite. | 2048 |
| **Entry limit** (Límite de entradas) | La mayor cantidad de entradas que este lorebook puede agregar a una respuesta. Rango de 1 a 1000. | 100 |
| **Max depth** (Profundidad máxima) | Pasadas extra para la recursión. Solo se muestra cuando **Recursive** (Recursivo) está activado. Rango de 1 a 10. | 3 |

Los tokens son pequeños fragmentos de texto que cuentan los modelos; en inglés, más o menos tres cuartos de una palabra. Para saber qué hace cada límite y qué significa la recursión, consulta [Presupuestos de tokens y recursión en lorebooks](token-budgets.md).

La pestaña también tiene estos interruptores.

- **Enabled** activa o desactiva el lorebook completo. Está activado de forma predeterminada.
- **Global** hace que el lorebook esté activo en todos los chats.
- **Recursive** permite que el texto de una entrada activada dispare más entradas. Está desactivado de forma predeterminada.
- **Vectors** permite que las entradas también coincidan por significado. Un lorebook nuevo empieza con el valor de **Vectors on for new lorebooks** (Vectores activado para los lorebooks nuevos) en **Settings → Advanced → Features** (Configuración → Avanzado → Funciones), desactivado de forma predeterminada, o con la opción que elegiste en la ventana **Create lorebook**. Las palabras clave funcionan de todos modos.

El panel **Semantic search (embeddings)** (Búsqueda semántica: embeddings), debajo de los interruptores, se explica en [Búsqueda semántica para lorebooks](semantic-search.md).

## Añadir una imagen a un lorebook

La imagen aparece en el panel **Lorebooks** y en los selectores de lorebooks.

1. Abre el lorebook y quédate en la pestaña **Overview** (Vista general). **Image** (Imagen) es la primera sección.
2. Haz clic en **Upload image** (Subir imagen) y elige un archivo o haz clic en **Generate with AI** (Generar con IA) para crear una portada con tu conexión de generación de imágenes. **Generate with AI** está desactivado hasta que configures una conexión.
3. Arrastra el cuadrado sobre la imagen para elegir la parte visible y arrastra sus esquinas para ajustar su tamaño. La vista previa circular muestra el resultado.
4. Haz clic en **Save** (Guardar).

Una imagen nueva aparece sin recortar. Para quitar la imagen, haz clic en **Remove** (Quitar).

## El panel Lorebooks

En la parte superior del panel, **Download** (Descargar) abre el Card browser con los lorebooks disponibles para descargar (consulta [Importar y exportar lorebooks](import-export.md#download-a-lorebook-from-chub)).

Debajo hay dos botones.

- **Add** abre la ventana **Create lorebook**.
- **Import / Export** (Importar / Exportar) importa archivos de lorebook o exporta lorebooks. Consulta [Importar y exportar lorebooks](import-export.md).
- **More actions** (Más acciones: los tres puntos) tiene **Select lorebooks** (Seleccionar lorebooks), que activa la selección múltiple, para que puedas usar **Enable** (Activar), **Disable** (Desactivar), **Move** (Mover), **Export** (Exportar) o **Delete** (Eliminar) con varios lorebooks a la vez.

Debajo de los botones:

- **Search lorebooks** (Buscar lorebooks) filtra por nombre, descripción, nombres de personajes o personas vinculados y etiquetas.
- **Sort order** (Orden) ofrece **Manual order** (Orden manual), **A-Z**, **Z-A**, **Newest**, **Oldest** , **Most tokens** (Más tokens) y **Fewest tokens** (Menos tokens). La ordenación por tamaño usa el tamaño estimado de todas las entradas de un lorebook, incluidas las desactivadas. La estimación también aparece en cada fila. Con **Manual order**, arrastra los lorebooks a su lugar, o usa <kbd>Alt</kbd>+<kbd>Up</kbd> y <kbd>Alt</kbd>+<kbd>Down</kbd>.
- **New folder** (Nueva carpeta) crea una carpeta de biblioteca. Arrastra un lorebook sobre ella. En un teléfono, mantén pulsado el lorebook y luego arrástralo. Estas carpetas son distintas de las carpetas de entradas que hay dentro de un lorebook. Las carpetas pueden contener carpetas: consulta [Carpetas dentro de carpetas](../characters/library-organization.md#folders-inside-folders).

Cada fila tiene un botón que agrega el lorebook al chat abierto, **Copy** (Copiar: duplica el lorebook) y **Delete** (Eliminar). Aparecen cuando pasas el cursor sobre la fila y en los teléfonos siempre están visibles. Un lorebook desactivado muestra una insignia **OFF**. Haz clic en la imagen para subirla o reemplazarla.

### Vista de cuadrícula

Los botones **List view** (Vista de lista) y **Grid view** (Vista de cuadrícula) están al final del encabezado **Lorebooks**, encima de la lista. La cuadrícula muestra una imagen por lorebook, con más columnas cuanto más ancho es el panel. Arrastra el control deslizante **Picture size** (Tamaño de las imágenes), junto a los botones, para hacer las imágenes más pequeñas o más grandes, de 10% a 300%. El botón **Full screen** (Pantalla completa) de la cabecera del panel abre la cuadrícula a toda la ventana. En el móvil no aparece este botón. Pulsa **Escape** o el botón de cerrar para volver. Al abrir un editor también se cierra.

Haz clic en una imagen para ver el lorebook más grande. **Edit lorebook** (Editar lorebook) abre el editor. **Active** (Activo) activa o desactiva el lorebook para todos los chats, igual que su interruptor **Enabled**.

### Hacer flotar el panel Lorebooks (computadora)

Haz clic en **Float Lorebooks** (Hacer flotar Lorebooks) en la cabecera del panel, el botón de imagen en imagen, o arrastra con firmeza la cabecera, para abrir el panel en su propia ventana junto a tu trabajo. Si lo ensanchas, la lista muestra sus filas en dos columnas, y en tres en una ventana muy ancha. Mover, acoplar y cerrar funcionan como en Settings: consulta [Hacer flotar un panel junto a tu trabajo](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

### Categorías

Una categoría es una etiqueta para tu biblioteca. No cambia cuándo se activa el lorebook. Las pestañas son **All** (Todos), **Active** (Activos: los lorebooks relevantes para el chat abierto), **World**, **Character**, **NPC**, **Spellbook** y **Other**. Puedes cambiar la categoría de un lorebook en su pestaña **Overview**, donde **Other** se llama **Uncategorized**.

## Guardar un conjunto de lorebooks

Un conjunto de lorebooks es un grupo de lorebooks con nombre que usas juntos, como los lorebooks de una ambientación. Eliges todo el grupo a la vez en lugar de cada lorebook. Un conjunto hace referencia a tus lorebooks y no los copia.

1. En el panel **Lorebooks**, haz clic en **New set** (Nuevo conjunto). El conjunto nuevo se abre en **Lorebook sets** (Conjuntos de lorebooks).
2. Escribe un nombre en **Set name** (Nombre del conjunto).
3. Haz clic en **Choose lorebooks** (Elegir lorebooks) y marca los lorebooks del conjunto. Cada cambio se guarda automáticamente.

Para editar un conjunto más tarde, haz clic en él en **Lorebook sets**. Su botón **Delete set** (Eliminar conjunto) elimina el conjunto, y sus lorebooks se quedan en tu biblioteca. Un lorebook que eliminas sale de todos los conjuntos.

Elige un conjunto en **Use a saved set** (Usar un conjunto guardado), encima de **Choose lorebooks**. El campo aparece en cuanto tienes un conjunto, en estos lugares:

- El paso **Attach lorebooks** (Adjuntar lorebooks) de un roleplay nuevo.
- Los lorebooks de fuente fija de un agente, como los de Knowledge Router. Consulta [Fuentes de conocimiento: agentes de recuperación y de enrutamiento](../agents/knowledge-sources.md#choose-the-sources).

Elegir un conjunto reemplaza los lorebooks elegidos allí. Después puedes agregar o quitar lorebooks para ese chat o agente, y el conjunto guardado no cambia.

## Guías relacionadas

- [Entradas de lorebook: claves, posición y momento de activación](entries.md)
- [Presupuestos de tokens y recursión en lorebooks](token-budgets.md)
- [Búsqueda semántica para lorebooks](semantic-search.md)
- [Vincular lorebooks a personajes y personas](linking-to-characters.md)
- [Importar y exportar lorebooks](import-export.md)
- [Fuentes de conocimiento: agentes de recuperación y de enrutamiento](../agents/knowledge-sources.md)
