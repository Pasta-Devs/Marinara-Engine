# Importar desde SillyTavern

Trae tus datos de SillyTavern a Marinara Engine. Importa un archivo a la vez, o escanea una carpeta completa de SillyTavern e importa todo de una vez.

## Qué puedes traer

| Datos de SillyTavern | En Marinara |
| --------------------- | ---------------------------------------------------------------------------------------- |
| Personajes | Personajes |
| Chats y chats grupales | Chats |
| Presets | Presets (las secciones del prompt y los ajustes de muestreo del preset) |
| World Info | Lorebooks (libros de trasfondo: notas que la IA lee cuando aparecen ciertas palabras) |
| Fondos | Fondos del chat |
| Personas | Personas (el perfil que te representa a ti) |
| Scripts de regex | Scripts de regex (reglas de buscar y reemplazar para texto): los propios de cada tarjeta, los propios de cada preset y los globales de `settings.json` (importación de carpeta) |

## Importaciones rápidas de un solo archivo

1. Abre **Settings → Data** (Configuración → Datos).
2. En **SillyTavern import**, haz clic en el botón de tu tipo de archivo.
3. Elige el archivo. **Importar personaje**, **Importar preset** e **Importar lorebook** abren la misma ventana que **Importar / Exportar → Importar** en su propio panel, con las mismas opciones y el mismo informe de lo que se importó y lo que no.

| Botón | Archivo |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| **Import character (JSON/PNG)** | Una tarjeta de personaje `.json` o `.png`. |
| **Import chat (JSONL)** | Un registro de chat `.jsonl` (un registro JSON por línea, el formato en que SillyTavern guarda los chats). |
| **Import preset (JSON)** | Un preset `.json`. |
| **Import lorebook (JSON)** | Un archivo World Info `.json`. |

Si una tarjeta de personaje tiene un lorebook dentro, la ventana de importación de personajes pregunta qué hacer con él: **Importar lorebook** lo conserva como un lorebook que puedes reutilizar, y **Skip lorebook** (Omitir lorebook) importa solo el personaje.

**Importar chat (JSONL)** crea un chat Roleplay, a menos que el archivo registre otro modo, y lo abre. Un mensaje breve indica lo que se importó: la nota del autor, la persona y los mensajes que permanecen ocultos para la IA.

### Importar un chat desde la lista de chats

También puedes importar un archivo de chat desde la lista de chats: en **Chats**, haz clic en **Import / Export** (Importar / Exportar) y luego en **Import** (Importar). Funciona igual: el chat se abre en el modo registrado en el archivo, o como un chat Roleplay cuando el archivo no registra ninguno. Consulta [Importar un chat como un chat nuevo](../chats/export-import.md#import-a-chat-as-a-new-chat).

## Importar una carpeta de SillyTavern

Antes de empezar: si la app del teléfono ejecuta Marinara en el propio teléfono, no hay importación de carpetas, así que importa los archivos uno por uno. El asistente lee archivos en la computadora del servidor. Si SillyTavern está en otra computadora, copia primero su carpeta (aquella donde instalaste SillyTavern) a la computadora de Marinara. En la computadora de Marinara el asistente funciona sin configuración adicional. Desde otro dispositivo, define el secreto de administrador y escríbelo en **Configuración → Avanzado → Servidor y actualizaciones → Acceso de administrador**. Consulta [Copia de seguridad y restauración de Marinara](backup-and-restore.md) y la sección "Privileged APIs (ADMIN_SECRET)" de la [Referencia de configuración del servidor](../CONFIGURATION.md).

1. Abre **Settings → Data → SillyTavern import**.
2. Haz clic en **Import from SillyTavern folder**.
3. Elige tu carpeta de SillyTavern. Elige la carpeta principal, normalmente la que contiene una carpeta `data/` o `public/`. Usa una de estas formas:
   - Haz clic en **Browse** y elige la carpeta.
   - Si no hay selector de carpetas (un servidor remoto), se abre un explorador de carpetas dentro de la app. Solo muestra carpetas dentro de la carpeta personal del usuario que ejecuta el servidor. Haz clic en **Select this folder**.
   - Escribe la ruta en **Ruta de la carpeta de SillyTavern**, por ejemplo `/home/you/SillyTavern`. Una ruta escrita funciona si está dentro de la carpeta de inicio del usuario que ejecuta el servidor. Si el ajuste `IMPORT_ALLOWED_ROOTS` del servidor está configurado, debe estar dentro de una de esas carpetas en su lugar.
4. Haz clic en **Scan folder** (Analizar la carpeta). Marinara muestra cuántos elementos encontró en cada categoría.
5. En **Choose exactly what to import**, marca los elementos que quieras. Cada categoría tiene botones **All** y **None** y un interruptor **Show** o **Hide** para los elementos individuales.
6. Haz clic en **Import selected**. Una barra de progreso muestra el elemento actual y un conteo por categoría.
7. Cuando todo se ha importado, la ventana se cierra y un mensaje **¡Importación completada!** muestra el conteo de cada categoría. Si algo falló, se omitió o necesita una revisión, la ventana sigue abierta: lee los resultados y haz clic en **Listo**. Debajo de los conteos, una lista breve indica cuántos chats conservaron su nota del autor y su persona, qué nombres de usuario de SillyTavern no tenían una persona aquí, cómo colocan los presets World Info y qué ajustes de los presets se omitieron.

**Omitir lo que ya existe** (activado de forma predeterminada) omite los personajes, chats y personas que ya tienes, tanto si llegaron de una importación de carpeta anterior como de archivos individuales. Una persona de SillyTavern con el mismo nombre que una de las tuyas no se copia: sus chats se vinculan a la tuya. Un chat importado de un archivo individual por una versión anterior no se reconoce y se importa una vez más.

Casi todo empieza seleccionado. Marinara deja sin marcar los presets de fábrica de SillyTavern, como `deterministic`, `neutral` y los presets `universal-*`, y un aviso lo indica. Déjalos sin marcar a menos que quieras copias.

Si el escaneo encuentra personajes, aparecen dos opciones más:

**Imported character tags** (el valor predeterminado es **All tags**):

- **All tags** conserva las etiquetas de origen.
- **No tags** las omite.
- **Existing only** conserva solo las etiquetas que ya tienes.

**Imported regex scripts** (el valor predeterminado es **Character only**):

- **Character only** aplica los scripts a cada personaje.
- **Global**: los agrega a **Presets → Regexes**, donde puedes administrar los scripts que se ejecutan en distintos chats. Consulta [Scripts de regex](../extending/regex-scripts.md#manage-your-scripts).

Si no funcionó:

- "Could not find SillyTavern data directory." significa que Marinara no puede leer esa carpeta. Elige la carpeta principal de SillyTavern.
- "Marinara can only read folders inside your home folder" significa que la carpeta está fuera de la carpeta de inicio del usuario que ejecuta el servidor. Mueve la carpeta de SillyTavern a ella o pide a quien ejecute el servidor que permita su ubicación con el ajuste `IMPORT_ALLOWED_ROOTS`. Si ese ajuste está configurado, incluso una carpeta elegida debe estar dentro de una de sus carpetas. Consulta la [Referencia de configuración del servidor](../CONFIGURATION.md).
- Si **Explorar** recibe una ruta escrita fuera de la carpeta de inicio, el explorador de carpetas se abre en la carpeta de inicio en su lugar.
- Si un elemento falla, Marinara lo omite, sigue adelante y lo enumera en las advertencias del último paso, por ejemplo `Character "Foo": error message`.

## Qué pasa con tus datos

- Los archivos de chat que pertenecen a un personaje se importan como ramas de un solo chat. Una rama es una copia de un chat que continúas por separado. Cada chat recibe el nombre de su archivo de SillyTavern, igual que en una importación individual. Un archivo que aún se llame "New Chat" toma el nombre del personaje.
- Los chats grupales se importan como chats Roleplay en modo **Individual**, para que cada personaje responda por turno, en el orden de intervención de SillyTavern.
- Los mensajes ocultos para la IA en SillyTavern permanecen ocultos.
- Los elementos importados conservan la fecha del último cambio del archivo de origen, no la fecha de la importación. Cada mensaje del chat conserva la fecha con la que SillyTavern lo guardó.
- La **Nota del autor** de un chat se importa con su profundidad. Si SillyTavern usaba otra frecuencia, posición o rol, Marinara la agrega de todos modos a cada respuesta a esa profundidad, y la importación lo indica. Una nota que estaba desactivada en SillyTavern sigue desactivada.
- Un chat se vincula a la persona que usaba SillyTavern: la persona fijada para él o, si no había una, la persona con el mismo nombre que el usuario del chat. Importa las personas en la misma operación o crea primero una con ese nombre. Cuando no hay coincidencia, el chat queda sin persona y la importación indica el nombre de la persona que falta.
- Un preset conserva las dos ubicaciones de World Info de SillyTavern. **World Info (antes)** y **World Info (después)** se convierten en secciones propias, para que las entradas situadas después del personaje sigan detrás de él. Un preset que desactiva una de ellas omite esas entradas, como hace SillyTavern. Un preset con una sola ubicación de World Info recibe una sección **World Info** que envía ambos tipos de entradas. Un preset importado por una versión anterior puede tener una sección **World Info**. Para dividirla, impórtalo de nuevo o añade en sus secciones **Lorebook marker (before)** (Marcador de lorebook: antes) y **Lorebook marker (after)** (Marcador de lorebook: después) donde quieras y elimina la antigua sección **World Info**.
- Las entradas de World Info situadas alrededor de la nota del autor de SillyTavern se insertan como mensajes del sistema a profundidad 4, donde está la nota del autor. Las entradas situadas después de la nota van justo detrás de las situadas antes. Las entradas situadas alrededor de los mensajes de ejemplo van después de las definiciones de los personajes. La importación indica cuántas se movieron.
- Un preset se importa con sus ajustes de muestreo: temperatura, Top P, Top K, Min P, penalización de frecuencia y presencia, y esfuerzo de razonamiento. Son los valores iniciales de los chats que usan el preset; los valores propios de una conexión o chat siguen teniendo prioridad. La longitud máxima de respuesta y el tamaño del contexto permanecen en tu conexión. Top A y la penalización por repetición no tienen un ajuste aquí y se dejan fuera.
- Los scripts de regex propios de un preset se importan con él y solo se ejecutan mientras usas ese preset. Consulta [Scripts de regex](../extending/regex-scripts.md#import-from-sillytavern).

## Qué no se transfiere

El asistente lee solo las categorías de la primera tabla. Otros datos de SillyTavern, como los ajustes globales de la app y las conexiones guardadas, no se importan. La lista **No importados** del resultado de la carpeta cuenta lo que encontró sin una función equivalente aquí: conjuntos de Quick Reply, plantillas de instrucciones, plantillas de contexto y prompts del sistema. Si una versión anterior asignó la hora de importación como fecha de los mensajes de un chat, elimina el chat e importa su archivo de nuevo. En una importación de carpeta, desmarca **Omitir lo que ya existe**.

## Guías relacionadas

- [Importar y exportar tarjetas de personaje](../characters/import-export.md)
- [Importar y exportar lorebooks](../lorebooks/import-export.md)
- [Exportar e importar chats](../chats/export-import.md)
- [Scripts de regex](../extending/regex-scripts.md)
