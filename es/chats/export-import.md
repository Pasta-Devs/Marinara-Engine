# Exportar e importar chats

Guarda un chat en un archivo, compártelo como una historia legible o vuelve a cargar un archivo de chat de Marinara o de SillyTavern (otra app de chat de roleplay). Puedes exportar un chat, una parte de un chat o muchos chats a la vez.

<a id="file-formats-you-will-see"></a>

## Formatos de archivo que verás

| Formato | Qué es | ¿Se puede volver a importar? |
| --- | --- | --- |
| **JSONL** | JSON Lines, un archivo de texto simple con un mensaje por línea. El formato predeterminado. | Sí |
| **Text** (Texto) | Una transcripción `.txt` legible. | No |
| **Markdown** | Un archivo `.md` legible. Empieza con el nombre del chat y las fechas que abarca, y luego muestra cada mensaje bajo el nombre de quien habla. | No |
| **Story** (Historia) | Una página web `.html` con estilo, con el nombre y el avatar de quien habla en cada mensaje. Ábrela en un navegador para leerla, compartirla o imprimirla. | No |

Los archivos **Markdown** y **Story** omiten los mensajes del sistema y los mensajes que están ocultos para ti. La importación de chats acepta archivos **JSONL**, solos o empaquetados en un `.zip`, así que exporta como **JSONL** si quieres importar el chat más tarde.

Un archivo **JSONL** deja fuera algunas direcciones guardadas con el chat: el webhook de Discord Mirror, la dirección de DeepLX, la clave de DeepL, la dirección de Intiface y la carpeta de Music DJ. La importación también ignora estas direcciones. Si las usas, vuelve a introducirlas en **Chat Settings** (Ajustes del chat) del chat importado.

Un archivo **JSONL** del chat completo también conserva la memoria del chat: las memorias de Memory Recall de cualquier chat y, en un chat de Roleplay, los resúmenes de escena, los recuerdos personales y los ajustes de Advanced Memory. El chat importado conserva esta memoria, tanto si lo importas en esta instalación como en otra. Sus personajes se emparejan primero por id y luego por nombre. El archivo no incluye vectores de búsqueda, así que tu fuente de embeddings los reconstruye en segundo plano después de la importación. Advanced Memory recuerda sus escenas desde la primera respuesta, y las memorias de Memory Recall se recuperan en cuanto se construyen sus vectores. Una exportación de un intervalo deja la memoria fuera.

## Exportar un solo chat

1. Abre el chat.
2. Abre **Chat Settings** y despliega **Chat Branches** (Ramas de chat), debajo de **Chat Name**. Los botones de exportación están en esta sección aunque el chat solo tenga una rama.
3. Toca **JSONL**, **Text**, **Markdown** o **Story**.

Tu navegador descarga el archivo. Contiene la rama que estás viendo, con sus mensajes.

<a id="export-part-of-a-chat"></a>

## Exportar parte de un chat

Usa **Export a range** (Exportar un intervalo) para guardar solo algunos mensajes. No está disponible en los chats de Game.

1. En **Chat Branches**, haz clic en **Export a range**.
2. Haz clic en el primer mensaje y luego en el último. Una indicación dice "Select the first and last message to export."
3. Haz clic en **Export selected** (Exportar selección).
4. En el cuadro de diálogo **Export messages** (Exportar mensajes), revisa el número de mensajes y el primer y el último mensaje, y luego elige **Text**, **Markdown**, **JSONL** o **Story**.

Marinara exporta todos los mensajes desde el primero hasta el último que elegiste. Haz clic en **Cancel** (Cancelar) para detenerte sin exportar.

<a id="export-several-chats-at-once"></a>

## Exportar varios chats a la vez

Puedes elegir chats en la ventana **Import / Export** (Importar / Exportar), o seleccionarlos en la lista.

Desde la ventana **Import / Export**:

1. En **Chats**, haz clic en la pestaña del modo que quieras: **CONVO**, **RP** o **GM**. La ventana solo enumera los chats de esa pestaña.
2. Haz clic en **Import / Export** en la parte superior del panel. Se abre la ventana **Import / Export Chats** (Importar / Exportar chats).
3. Haz clic en **Export** (Exportar).
4. Marca los chats que quieras. **Select all** (Seleccionar todo) marca todos los chats que se muestran, y **Add all** (Añadir todos) en una carpeta añade los chats de ella y de sus subcarpetas. Usa la búsqueda para reducir la lista.
5. Haz clic en **Export (N)** (Exportar: N).

Desde la lista:

1. Haz clic en **More actions** (Más acciones; el botón **⋯** junto al menú de orden) y luego en **Select chats** (Seleccionar chats).
2. Haz clic en cada chat que quieras. Una barra en la parte inferior muestra el recuento, por ejemplo "3 selected".
3. Haz clic en **Export** en la barra.

En ambos casos, tu navegador descarga un archivo `.zip` con un archivo **JSONL** por chat. La exportación en lote siempre usa **JSONL**. La barra de selección también permite eliminar y mover los chats y aplicarles un perfil: consulta [Seleccionar varios chats](managing-chats.md#selecting-multiple-chats).

<a id="import-a-chat-as-a-new-chat"></a>

## Importar un chat como un chat nuevo

Esto crea chats nuevos a partir de archivos `.jsonl` guardados por Marinara o exportados desde SillyTavern, o de un `.zip` que los contenga, como una exportación en lote.

1. En **Chats**, haz clic en **Import / Export** en la parte superior del panel. Se abre la ventana **Import / Export Chats**.
2. Haz clic en **Import** (Importar).
3. Suelta uno o varios archivos en la ventana, o haz clic en ella para buscarlos. Cada archivo puede ser un chat `.jsonl` o un `.zip` de chats `.jsonl`.

La ventana se cierra sola y un mensaje dice qué se importó. Marinara cambia entonces a la pestaña del modo del chat importado y lo abre. Si hay varios archivos, abre el último. La ventana sigue abierta con una lista si falla un archivo o un chat requiere tu atención, por ejemplo porque su persona no está en tu biblioteca.

Una exportación de Marinara conserva su modo. Un archivo de SillyTavern se convierte en un chat de Roleplay. Un chat cuyo archivo nombra a un personaje se vincula con el personaje de ese nombre en tu biblioteca. Para ver los archivos de SillyTavern con más detalle, consulta [Importar desde SillyTavern](../data/importing-from-sillytavern.md).

Si no funcionó: la ventana muestra el motivo junto al archivo. Un `.zip` que no contiene ningún archivo `.jsonl` muestra "No importable files were found inside that ZIP archive." (No se encontraron archivos importables dentro de ese archivo ZIP).

<a id="import-a-chat-as-a-new-branch"></a>

## Importar un chat como una rama nueva

Esto carga un archivo `.jsonl` en un chat que ya tienes, como una rama nueva. Consulta [Ramas de chat](branches.md).

1. Abre el chat al que quieres añadir la rama.
2. Abre **Chat Settings**, despliega **Chat Branches** y haz clic en **Import**.
3. Elige un archivo `.jsonl` exportado desde SillyTavern o Marinara.

Ves el mensaje "Imported N messages as a new branch", y Marinara cambia a la nueva rama. Se une al grupo de ramas del chat y reutiliza los personajes, la persona, la conexión y el preset de prompt del chat abierto.

Si no funcionó: un mensaje dice **Import failed** (No se pudo importar) con el motivo.

## Incluir el razonamiento y las notas privadas en las exportaciones

Dos ajustes deciden si el texto oculto entra en los archivos de exportación. Ambos son interruptores en **Settings → Advanced → Message Tools** (Configuración → Avanzado → Herramientas de mensaje), y ambos están desactivados de forma predeterminada. Afectan tanto a las exportaciones de un solo chat como a las exportaciones `.zip`.

| Ajuste | Cuando está activado |
| --- | --- |
| **Include reasoning in exports** (Incluir el razonamiento en las exportaciones) | Añade el pensamiento guardado del modelo a todos los formatos. En los archivos **Markdown** y **Story**, aparece en una sección plegable **Thinking** (Pensamiento) debajo del mensaje. |
| **Include private notes in exports** (Incluir las notas privadas en las exportaciones) | Añade tus notas privadas de los mensajes a las exportaciones **JSONL** y **Text**. |

> **Advertencia:** mantén ambos desactivados antes de compartir una transcripción. El razonamiento oculto y las notas privadas pueden contener cosas que no querías compartir.

## Guías relacionadas

- [Ramas de chat](branches.md): la sección **Chat Branches** y sus botones de exportación.
- [Gestionar tu lista de chats](managing-chats.md): seleccionar, mover y eliminar muchos chats.
- [Importar desde SillyTavern](../data/importing-from-sillytavern.md): trasladar chats, personajes y más desde SillyTavern.
- [Hacer copias de seguridad y restaurar Marinara](../data/backup-and-restore.md): guardar todos tus datos de una vez.
