# Scripts de regex

Un script de regex es una regla de buscar y reemplazar que reescribe el texto del chat de forma automática. Úsalo para limpiar una respuesta de la IA, reformar tu propio mensaje o cambiar el texto que recibe el modelo. No necesitas saber programar para usar uno.

Regex es la forma corta de "regular expression" (expresión regular), un patrón de búsqueda que encuentra el texto que coincide con una regla. Defines el patrón una vez, y se ejecuta en cada mensaje que coincida.

Ejemplo: algunos modelos envuelven las acciones entre asteriscos.

```text
*She smiles* Hello there.
```

Copia este patrón tal cual: `\*([^*]+)\*`. Reemplázalo por `$1` para quitar los asteriscos y conservar el texto de dentro:

```text
She smiles Hello there.
```

`$1` significa "el texto capturado por el primer par de paréntesis". Otros usos comunes son borrar notas fuera de personaje entre paréntesis, censurar una palabra y corregir las manías de formato de un personaje.

## Crear un script de regex

Tus scripts globales están en la pestaña **Regexes** del panel **Presets** (Ajustes guardados).

<a id="creating-a-regex-script"></a>

1. Abre **Presets → Regexes** desde la barra superior.
2. Haz clic en **Add** (Agregar). Se abre el editor completo.
3. Escribe un nombre en la parte superior. Un script nuevo se llama "New regex script".
4. En **Find pattern (regex)** (Patrón de búsqueda: regex), escribe `\*([^*]+)\*` (consulta [Campos del editor](#editor-fields)).
5. En **Replace with** (Reemplazar por), escribe `$1`.
6. En **Apply to** (Aplicar a), deja seleccionado **AI output** (Salida de la IA). El modo de aplicación predeterminado, **Only display** (Solo pantalla), es la opción segura (consulta [Elegir dónde se ejecuta un script](#choose-where-a-script-runs)).
7. Pega `*She smiles* Hello there.` en **Live test** (Prueba en vivo). **Result:** debería decir `She smiles Hello there.`
8. Haz clic en **Save** (Guardar). Aparece por un momento una nota verde **Saved** (Guardado).
9. Compruébalo en un chat: cuando una respuesta de la IA tenga texto entre asteriscos, los asteriscos ya no se muestran.

Si no funcionó:

- Un error rojo bajo **Find pattern (regex)** bloquea el guardado. Indica qué está mal en el patrón, por ejemplo, que falta un corchete de cierre.
- Un script con la etiqueta **Took too long** (Tardó demasiado) se detuvo. Consulta [Seguridad y rendimiento](#safety-and-performance).

<a id="manage-your-scripts"></a>

### Gestionar tus scripts

Cada fila muestra el nombre del script, una etiqueta **AI** o **User** y el patrón como `/pattern/flags`. Haz clic en el nombre o en **Edit regex** (Editar regex) para abrir el editor. Usa el interruptor del script para decidir si se ejecuta o elige **Delete regex** (Eliminar regex) para borrarlo. Si no hay scripts ni carpetas, la pestaña dice "No regexes yet". Los scripts de un personaje se guardan con ese personaje. Consulta [Limitar un script a un personaje](#limit-a-script-to-one-character).

Para encontrar un script, escribe en **Search regexes** (Buscar regexes). Busca por nombre y patrón y abre las carpetas con coincidencias. Mientras buscas, no puedes reordenar los scripts arrastrándolos.

<a id="organize-scripts-in-folders"></a>

### Organizar los scripts en carpetas

1. Haz clic en **New folder** (Nueva carpeta) y dale un nombre.
2. Haz clic en el icono de carpeta de la fila de un script para abrir **Move to folder** (Mover a una carpeta).
3. Elige la carpeta. Para sacar un script de una carpeta, selecciona **No folder (top level)** (Sin carpeta, nivel superior).

Haz clic en su nombre para desplegarla o contraerla. Desactiva su interruptor para pausar sus scripts en todos los chats. El encabezado dice **Paused** (En pausa). Cada script conserva el estado guardado de su interruptor. Un script activado en una carpeta en pausa muestra un interruptor gris y la etiqueta **Paused by folder** (En pausa por la carpeta). Una carpeta dentro de una carpeta en pausa también queda en pausa. Al borrar la carpeta, sus scripts pasan a la carpeta que la contenía, o al nivel superior, y siguen el estado de sus propios interruptores. Puedes poner carpetas dentro de otras carpetas: consulta [Carpetas dentro de carpetas](../characters/library-organization.md#folders-inside-folders).

Las carpetas agrupan los scripts sin cambiar cuándo se ejecutan. Haz clic en **Execution order** (Orden de ejecución) para ver la lista completa en el orden en que se ejecutan. Arrastra un script por su asa para cambiar el orden. Si no hay carpetas, la lista ya muestra el orden de ejecución.

### Cambiar varios scripts a la vez

1. Abre **More actions** (Más acciones, **…**) junto al cuadro de búsqueda y elige **Select regex scripts** (Seleccionar scripts de regex).
2. Marca los scripts que quieres cambiar.
3. Haz clic en **Enable** (Activar), **Disable** (Desactivar) o **Move** (Mover). También puedes exportar o borrar la selección.

**Enable** cambia los interruptores individuales. Reanuda una carpeta en pausa para que sus scripts activados puedan ejecutarse de nuevo.

<a id="editor-fields"></a>

## Campos del editor

### Find pattern (regex)

El patrón de búsqueda. Escribe solo el patrón, sin barra al principio ni al final. El marcador de posición muestra un ejemplo: `\*([^*]+)\*`.

### Replace with

El texto que reemplaza cada coincidencia. Déjalo vacío para borrar la coincidencia. Reutiliza el texto capturado con `$1`, `$2`, y así sucesivamente. `$0`, `$&` y `{{match}}` vuelven a insertar la coincidencia completa, como en SillyTavern. Estos cambios de mayúsculas funcionan antes de una captura:

| Escribe | Resultado |
| --- | --- |
| `\u$1` | Pone en mayúscula la primera letra de la captura |
| `\U$1\E` | Pone en mayúsculas toda la captura |
| `\l$1` | Pone en minúscula la primera letra de la captura |
| `\L$1\E` | Pone en minúsculas toda la captura |

El texto literal con barra invertida, como una ruta de Windows del tipo `C:\Users`, se conserva tal como está escrito.

### Regex flags

Botones de interruptor que cambian cómo coincide el patrón. Un script nuevo empieza con `g` e `i` activados.

| Bandera | Significado |
| --- | --- |
| `g` | Global: reemplaza cada coincidencia, no solo la primera |
| `i` | Sin distinguir entre mayúsculas y minúsculas |
| `m` | Multilínea: `^` y `$` coinciden en los saltos de línea |
| `s` | dotAll: `.` también coincide con los caracteres de nueva línea |
| `u`, `y`, `d` | Unicode, sticky e índices de coincidencia, para casos especiales |

### Trim strings

Una lista opcional de cadenas de texto simples que se eliminan. Haz clic en **Add trim string** (Añadir cadena a recortar) para añadir una fila y en el botón **X** para quitar una. Úsala para un fragmento de texto fijo que es más fácil de escribir que de coincidir con un patrón.

Cuando un script tiene una cadena a recortar, **Trim from** (Recortar de) decide de dónde se elimina:

- **Whole result** (Resultado completo): de todo el mensaje después del reemplazo, incluso donde el patrón no coincide. Los scripts nuevos empiezan aquí.
- **Matched text (like SillyTavern)** (Texto coincidente: como en SillyTavern): solo del texto coincidente que `$0`, `{{match}}` o `$1` vuelven a insertar. El texto que escribiste en **Replace with** y el resto del mensaje quedan como están, y nada cambia donde el patrón no coincide.

Los scripts importados de SillyTavern usan **Matched text**. Si un script importado antiguo elimina demasiado, consulta [Scripts y mensajes antiguos](#older-scripts-and-messages).

### Live test

Pega un texto de ejemplo, y el resultado aparece bajo **Result:**. **Live test** solo comprueba la lógica de buscar, reemplazar y recortar. Prueba el script en un chat para comprobar la ubicación, la pausa de la carpeta, los interruptores de los scripts, el alcance por personaje o la profundidad. Puedes usar macros como `{{user}}` y `{{char}}` en el patrón, en el reemplazo y en las cadenas a recortar. En **Live test** usan valores de ejemplo. Consulta [Macros](../prompts/macros.md).

<a id="choose-where-a-script-runs"></a>

## Elegir dónde se ejecuta un script

### Apply to

**Apply to** decide en qué lado del chat se ejecuta un script. Mantén al menos una opción seleccionada. Puedes elegir ambas.

- **AI output**: se ejecuta en las respuestas de la IA.
- **User input** (Entrada del usuario): se ejecuta en tus propios mensajes.

### Apply mode

**Apply mode** (Modo de aplicación) está dentro de **Advanced options** (Opciones avanzadas). Decide qué cambia la reescritura. Un script nuevo empieza en **Only display**.

- **Only display**: cambia lo que ves en el chat. El mensaje guardado y el contexto posterior del modelo no cambian. Es lo más seguro para arreglar cómo se ve una respuesta.
- **Only prompt** (Solo prompt): cambia lo que recibe el modelo, y también se muestra en la vista previa del prompt. La pantalla y el mensaje guardado no cambian. Úsalo para quitar algo que el modelo sigue copiando.
- **Both** (Ambos): cambia la pantalla y el texto del prompt.

Los scripts de **User input** funcionan igual que en las respuestas de la IA, como en SillyTavern. Un script de **Only display** cambia cómo se ve tu mensaje en el chat, y el mensaje se guarda tal como lo escribiste. **Both** también cambia lo que recibe el modelo, y **Only prompt** cambia solo eso. Los mensajes importados de SillyTavern se guardan tal como se escribieron, así que los scripts se les aplican.

### Execution order y Depth range

Ambos están en **Advanced options**.

- **Execution order** (Orden de ejecución) es un número. Los números más bajos se ejecutan primero, lo que importa cuando varios scripts pueden coincidir con el mismo texto. Un script nuevo empieza en 0, y la app asigna el siguiente número libre cuando guardas. Para cambiar el orden desde el panel, consulta [Organizar los scripts en carpetas](#organize-scripts-in-folders).
- **Depth range** (Rango de profundidad) limita hasta dónde hacia atrás se ejecuta un script, con **Min** y **Max**. El mensaje más nuevo es la profundidad 0, el anterior es la profundidad 1, y así sucesivamente. Deja ambos vacíos para ejecutarlo a cualquier profundidad. El guardado se bloquea si **Min** es mayor que **Max**.

### Chats de grupo

Esto se aplica a **Only prompt** y **Both** en un chat de **Roleplay** con el modo de grupo **Individual**.

- La ubicación sigue al personaje que recibe el prompt.
- Tus mensajes y los mensajes de otros personajes cuentan como **User input**.
- Las respuestas propias del personaje que responde cuentan como **AI output**, incluidas las respuestas anteriores del mismo turno del grupo.
- Los límites por personaje siguen decidiendo quién recibe el prompt reescrito. Un narrador excluido de un script que oculta pensamientos conserva los pensamientos originales.

## Mostrar HTML en un mensaje

Un script puede convertir parte de un mensaje en HTML, como un panel de estado con pestañas. Los mensajes de Roleplay muestran ese HTML. Un script nuevo solo cambia las respuestas, así que selecciona también **User input** (Entrada del usuario) en **Apply to** (Aplicar a) para tus propios mensajes. Deja **Apply mode** (Modo de aplicación) en **Only display** (Solo pantalla), para que el modelo no lea el HTML.

Este texto de **Replace with** (Reemplazar por) pone el texto capturado en un recuadro con un menú desplegable que cambia los colores:

```html
<style>
.scene:has(option[value="night"]:checked) { background: #1b2340; color: #dfe6ff; }
</style>
<div class="scene"><select><option value="day">Día</option><option value="night">Noche</option></select> $1</div>
```

| Parte del mensaje | HTML que hay que escribir |
| --- | --- |
| Texto, listas, tablas, imágenes | Las etiquetas HTML habituales, como `<div>`, `<ul>`, `<table>` e `<img>` |
| Texto que se despliega | `<details>` con un `<summary>` |
| Casillas y pestañas | `<input type="checkbox">` o `<input type="radio">`, cada uno con un `<label>` |
| Menús desplegables | `<select>` con líneas `<option>` |
| Ventanas emergentes y sus botones | Un elemento con `popover` y un `id`, y `<button popovertarget="the-id">` |
| Colores y diseño | Un bloque `<style>` o un atributo `style` |

El CSS decide qué cambia con cada casilla, pestaña o menú desplegable, mediante `:checked` y `:has()`, como en el ejemplo. Card CSS no puede usar `:has()`, pero un mensaje sí.

Estas partes se eliminan de los mensajes:

- JavaScript y cualquier otra cosa que ejecute código, como `onclick`.
- Los formularios, los campos de texto, los controles deslizantes y todos los demás tipos de `<input>`.
- `!important`, `position: fixed` y cualquier otro CSS que pueda tapar la app.

Cada mensaje funciona por separado. Una etiqueta o un botón solo actúa sobre el mensaje en el que está, aunque varios mensajes usen los mismos nombres. Una ventana emergente solo se abre cuando haces clic en su botón. Para cerrarla, haz clic fuera de ella o pulsa <kbd>Esc</kbd>.

Lo que marques o elijas no se guarda. Al recargar la página o pasar a otro swipe (respuesta alternativa), el mensaje se muestra tal como se escribió.

<a id="limit-a-script-to-one-character"></a>

## Limitar un script a un personaje

Un script puede pertenecer a personajes concretos en lugar de ejecutarse en todas partes. Hay dos maneras.

- En el editor, activa **Specific characters** (Personajes específicos) en la tarjeta **Apply to** y elige uno o más personajes. Con el interruptor desactivado, el script "Applies to all characters" (se aplica a todos los personajes). Elige al menos un personaje cuando esté activado.
- En el personaje: abre el personaje, ve a la sección **Prompts & scripts** (Prompts y scripts) y busca **Regex scripts**. Lista solo los scripts de ese personaje y tiene sus propios botones **Create regex**, importar y exportar. Guarda primero el personaje, o dice que todavía no puede añadir scripts.

Abrir el editor completo desde esta tarjeta te saca del Character editor (Editor de personajes). Si el personaje tiene cambios sin guardar, la app te avisa primero.

<a id="the-per-chat-scoped-regex-scripts-setting"></a>

### El ajuste por chat Scoped regex scripts

Los scripts limitados a un personaje no se ejecutan por sí solos en todos los chats. Un ajuste por chat los controla. Abre **Chat settings** (Ajustes del chat). La sección **Scoped regex scripts** (Scripts de regex limitados) aparece solo cuando al menos un personaje de ese chat tiene scripts limitados.

| Modo | Qué ocurre |
| --- | --- |
| **Disabled** (Desactivado, el predeterminado) | Los scripts limitados están desactivados. Solo se ejecutan los scripts globales. |
| **Exclusive** (Exclusivo) | Cada script limitado cambia solo los mensajes de su propio personaje. |
| **Chat** | Cada script limitado cambia todos los mensajes del chat. |

**Use preset default** (Usar el valor predeterminado del preset) sigue el **Scoped regex default** (Valor predeterminado de los regex limitados) del preset de prompt. Elegir un modo lo anula para este chat. Para que los chats nuevos empiecen con un modo, usa una de estas opciones:

- Establécelo como valor predeterminado del preset.
- Guárdalo en tu [perfil de ajustes predeterminado](../chats/settings-profiles.md#choosing-the-default-profile).
- Elígelo y luego haz clic en la estrella del diseño favorito junto a **Reset view** (Restablecer vista). Consulta [Elegir un diseño para chats nuevos](../chats/windows-and-layouts.md#choose-a-layout-for-new-chats).

Debajo de los modos, el panel lista los scripts limitados de cada personaje con un interruptor para cada uno. Ese interruptor es propio del script, así que cambia el script en todos los chats. El modo controla los scripts del lado de la pantalla. Los scripts de prompt siempre siguen al personaje que está generando la respuesta.

<a id="limit-a-script-to-prompt-presets"></a>

## Limitar un script a presets de prompt

Un script también puede ejecutarse solo mientras se usan determinados presets de prompt. Hay dos maneras.

- En el editor, activa **Specific prompt presets** (Presets de prompt específicos) en la tarjeta **Apply to** y elige uno o más presets con **Add prompt preset…** (Añadir preset de prompt…). El script se ejecuta entonces solo mientras uno de esos presets esté activo. Con el interruptor desactivado, el script "Applies to all prompt presets" (Se aplica a todos los presets de prompt). Elige al menos un preset cuando esté activado.
- En el preset: abre el preset y ve a su sección **Regex**. Su tarjeta **Regex scripts** lista los scripts vinculados a ese preset. Haz clic en **Create regex** para crear un script que empiece vinculado a ese preset o en **Import** (Importar) para vincular todos los scripts de un archivo de regex, o usa **Add existing script** (Añadir un script existente) para vincular uno que ya tengas. Los scripts importados van a una carpeta con el nombre del preset en **Presets → Regexes**.

Vincular un script global a un preset hace que deje de ejecutarse con otros presets. La misma sección contiene el **Scoped regex default** del preset; consulta [Presets](../prompts/presets.md).

<a id="import-and-replace-scripts"></a>

## Importar y reemplazar scripts

<a id="import-from-sillytavern"></a>

### Importar desde SillyTavern

Marinara lee los scripts de regex incluidos en una tarjeta de personaje de SillyTavern. Cuando importas una tarjeta, una sección **Imported regex scripts** (Scripts de regex importados) ofrece dos opciones:

- **Character only** (Solo personaje, el predeterminado): los scripts quedan limitados a ese personaje.
- **Global**: Los scripts se añaden a **Presets → Regexes** y pueden ejecutarse en distintos chats.

La opción aparece en la ventana de importación de un solo personaje y en la importación masiva **Import from SillyTavern folder** (Importar desde carpeta de SillyTavern). Marinara omite los scripts cuyo patrón está vacío o no es válido y los que solo se ejecutan en comandos slash, World Info o razonamiento. Para importar un archivo JSON simple de scripts, haz clic en **Import / Export** (Importar / Exportar) en **Regexes** y luego en **Import** (Importar). Consulta [Importar desde SillyTavern](../data/importing-from-sillytavern.md).

Un preset de SillyTavern también puede traer sus propios scripts de regex. Cuando [importas el preset](../data/importing-from-sillytavern.md), sus scripts quedan vinculados a él, así que solo se ejecutan mientras usas ese preset. Cada script sigue activado o desactivado, como en el archivo. Los scripts van a una carpeta con el nombre del preset en **Presets → Regexes**. Usa el interruptor de la carpeta para pausarlos o reanudarlos todos a la vez.

**Export regexes to JSON**, en **More actions** (**…**), guarda todos los scripts globales en un archivo. Para guardar solo algunos, haz clic en **Import / Export** y luego en **Export** (Exportar), o usa **Export** mientras seleccionas scripts. Una exportación de regex a JSON conserva los ajustes de cada script. Usa **Export profile** con **Marinara native** para conservar también las carpetas de los scripts y sus ajustes de pausa. Consulta [Exportar un perfil](../data/backup-and-restore.md#export-a-profile). Los scripts que importas en **Regexes** aparecen en el nivel superior. Muévelos a una carpeta después de importarlos.

### Reemplazar un paquete de regex

1. En **Presets → Regexes** (Presets → Regex), abre **More actions** (**…**) y elige **Select regex scripts** (Seleccionar scripts regex).
2. Marca las entradas del paquete anterior. **Select all** (Seleccionar todo) selecciona toda la biblioteca, incluidos los scripts de carpetas contraídas.
3. Haz clic en **Delete** (Borrar) en la barra de acciones. Marinara te pide confirmación. Si quieres guardar una copia, haz clic en **Export** (Exportar) antes de borrar.
4. Importa el paquete actualizado.
5. Si usas una carpeta para el paquete, mueve allí los scripts nuevos.

Los scripts que no se pudieron eliminar siguen seleccionados para que puedas reintentarlo. Los scripts no seleccionados permanecen en su sitio. Para ejecutar los scripts nuevos solo con determinados presets de prompt, consulta [Limitar un script a presets de prompt](#limit-a-script-to-prompt-presets).

<a id="safety-and-performance"></a>

## Seguridad y rendimiento

Algunos patrones son rápidos con la mayoría de los textos, pero con otros pueden pasar minutos buscando. Marinara reconoce los más comunes por su forma y los ejecuta con un límite de tiempo, para que no congelen la app. Un patrón lento que no reconoce no tiene límite en el chat. Mientras editas un patrón con límite de tiempo, aparece esta línea bajo **Find pattern (regex)**:

```text
This regex can take long on some texts. Marinara then stops it and shows the text without it.
```

Es una indicación, no un error. Puedes guardar el script, y se ejecuta.

### Cuando un regex tarda demasiado

- **En el chat**: Marinara detiene el regex después de un segundo, más o menos, y muestra el mensaje sin aplicarlo. Tus otros scripts siguen cambiando ese mensaje. La primera vez, un aviso breve indica el nombre del script. Si sigue ocurriendo, el script no vuelve a ejecutarse hasta que recargues la página o cambies su patrón o sus banderas.
- **En el texto que recibe el modelo**: el script se omite solo para ese mensaje. Además, si un patrón con la indicación sigue tardando demasiado en un mismo prompt, deja de aplicarse a los mensajes más antiguos.

Un script detenido en el chat lleva una etiqueta gris **Took too long**. La ves en **Presets → Regexes**, en la lista de scripts del personaje o del preset, y debajo del patrón en el editor. La etiqueta desaparece cuando recargas la página o cambias el patrón o las banderas.

### Hacer más rápido un regex

Abre el script y pega el mensaje lento en **Live test**. Cambia el patrón hasta que **Result:** muestre el texto correcto y **Took too long** no vuelva a aparecer. Estas formas causan la mayoría de los problemas. Aquí, un comodín es una parte como `.*`, `\s*` o `\w+`.

| Forma | Ejemplo | Qué ayuda |
| --- | --- | --- |
| Un grupo que se repite dentro de otro que también se repite | `(a+)+` | Repite una sola vez: `(a+)`. Conserva los paréntesis si el reemplazo usa `$1` |
| Dos comodines seguidos | `\s*\w*` | Quita uno de ellos |
| Tres o más comodines, incluso con texto entre ellos | `<b>.*<i>.*<u>.*` | Escribe `[^<]*` en lugar de `.*`, para que cada parte se detenga en el siguiente `<` |
| Más de 1000 caracteres | | Divide el patrón en varios scripts |

<a id="older-scripts-and-messages"></a>

## Scripts y mensajes antiguos

- Scripts que Marinara consideraba no seguros: las versiones anteriores conservaban algunos scripts importados, pero nunca los ejecutaban. Ahora se ejecutan, con el límite de tiempo descrito arriba. Desactiva los que no quieras.
- **Trim from** en importaciones antiguas: los scripts importados antes de que existiera **Trim from** usan **Whole result**. Si alguno elimina demasiado, impórtalo de nuevo o cámbialo a **Matched text**.
- Mensajes antiguos que enviaste: algunos de tus mensajes antiguos ya tienen sus scripts de **Only display** y **Both** aplicados al texto guardado. Esos mensajes se muestran tal como se guardaron, para que un script no se aplique dos veces.

## Guías relacionadas

- [Macros](../prompts/macros.md)
- [Crear y editar personajes](../characters/creating-and-editing-characters.md)
- [Importar desde SillyTavern](../data/importing-from-sillytavern.md)
