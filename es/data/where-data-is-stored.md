# Dónde guarda Marinara tus datos

Encuentra la carpeta donde Marinara Engine guarda tus datos y sabe qué partes conservar cuando los mudas o los copias.

Marinara se ejecuta en tu propia computadora y guarda allí tus personajes, chats y ajustes. Cuando generas una respuesta, Marinara sigue enviando el contenido de tu chat al servicio de IA que conectaste.

<a id="find-the-data-folder"></a>

## Encontrar la carpeta de datos

Todo lo que creas vive en una sola carpeta de la computadora que ejecuta el servidor. Esta es la carpeta de datos. Su ajuste es `DATA_DIR`, un valor que le das al servidor antes de que arranque (una variable de entorno). No está en **Settings** (Configuración).

- En la app de escritorio es `%APPDATA%\Marinara Engine\data` en Windows, `~/Library/Application Support/Marinara Engine/data` en macOS y `~/.config/Marinara Engine/data` en Linux, a menos que la hayas movido.
- En la app de Android está en el almacenamiento privado de la app, que no puedes abrir. Consulta [Copiar tus datos desde Android](#copy-your-data-from-android).
- En la app para iPhone y iPad está en el almacenamiento propio de la app. La app Archivos no la muestra. La copia de seguridad que hace el propio dispositivo, en iCloud o en una computadora, la incluye. Consulta [Guardar una copia de tus datos](../installation/iphone-app.md#keep-a-copy-of-your-data).
- En otras instalaciones es, de forma predeterminada, una carpeta llamada `data` junto a los archivos del servidor. Si `DATA_DIR` está definida, es la carpeta que nombra `DATA_DIR`.
- En el contenedor oficial de Docker es `/app/data`.
- Para ver la ruta exacta, mira la ventana donde iniciaste Marinara (la terminal o la consola). Al arrancar, imprime una línea que empieza con `[storage] DATA_DIR=` seguida de la ruta. Si no encuentras esa ventana, busca una carpeta llamada `data` dentro de la carpeta de Marinara.

Para mover la carpeta en la app de escritorio, consulta [Mover la carpeta de datos](../installation/desktop-app.md#move-the-data-folder). En otras instalaciones, define `DATA_DIR` y reinicia Marinara. Consulta la [Referencia de configuración del servidor](../CONFIGURATION.md).

La app de escritorio también guarda en su carpeta de datos dos cosas que otras instalaciones guardan en otro lugar: el archivo `.env` con los ajustes del servidor y el registro, en `logs`.

## Qué hay dentro

Tus datos de texto están en la carpeta `storage`: personajes, chats, mensajes, lorebooks, presets y conexiones. Marinara los guarda como muchos archivos pequeños. Después de una actualización desde el formato anterior, puede que veas copias antiguas en `storage/tables/` con nombres que terminan en `.pre-shard`. Marinara nunca las borra. Puedes borrarlas tú para liberar espacio cuando todo funcione.

Tus imágenes, audio y otros archivos están en sus propias carpetas junto a `storage`. Los nombres de las carpetas son:

| Carpeta | Qué contiene |
| --- | --- |
| `avatars` | Avatares de personajes y personas |
| `sprites` | Arte de sprites de personajes |
| `avatar-models` | Archivos de los agentes **2D Avatars** y **3D Avatars**, como imágenes PNGTuber y modelos 3D |
| `backgrounds` | Fondos de chat que subiste |
| `gallery` | Imágenes de la galería |
| `fonts` | Fuentes personalizadas que agregaste |
| `knowledge-sources` | Archivos que subiste para los agentes de conocimiento |
| `game-assets` | Recursos de Game mode |
| `game-scene-videos` | Videos de escenas de Game mode |
| `package-data` | Archivos de los agentes instalados, una carpeta por agente, como los clips y sonidos de llamadas y la memoria a largo plazo |
| `custom-emojis` | Imágenes de emoji personalizados |
| `custom-stickers` | Imágenes de stickers personalizados |
| `notification-sounds` | Tu sonido de notificación personalizado |
| `conversation-call-character-videos`, `long-term-memory` | Clips de llamadas y memoria a largo plazo de versiones anteriores de esos agentes |
| `lorebooks/images`, `prompts/images`, `agents/images`, `connections/images` | Imágenes adjuntas a lorebooks, presets, agentes y cuentas |

La carpeta de datos también contiene `backups/` (tus [copias de seguridad automáticas](backup-and-restore.md#automatic-backups)), el archivo de la clave de cifrado y `capability-packages/` con los agentes que instalaste desde **Agent organizer** (consulta [Repositorios de agentes y extensiones externas](../agents/agent-repositories.md#how-installed-agent-packages-are-kept)). El inicio de sesión y los navegadores con la sesión iniciada están en `.remote-login.json` y `.remote-sessions.json`, y la huella del secreto de admin en `.admin-secret.json`. **Download backup** incluye todas las carpetas de la tabla, la carpeta `storage` y el archivo de la clave. Los desarrolladores pueden leer [Almacenamiento basado en archivos](../development/file-storage.md).

<a id="keep-the-encryption-key-file"></a>

## Conserva el archivo de la clave de cifrado

Marinara cifra tus API keys (claves de API) guardadas. La clave para esto es el archivo `.encryption-key` de la carpeta de datos.

Si copias tus datos a una computadora nueva sin este archivo, Marinara no puede leer tus API keys guardadas. Tendrás que escribirlas de nuevo. Cópialo junto con el resto de la carpeta de datos.

Algunas configuraciones dan la clave mediante la variable de entorno `ENCRYPTION_KEY`. Entonces no hay ningún archivo que copiar. Guarda ese valor a salvo por separado. Consulta la [Referencia de configuración del servidor](../CONFIGURATION.md).

En la app para iPhone y iPad, la clave está en el llavero del dispositivo, donde iOS guarda las contraseñas. No hay archivo de clave. Si pasas tus datos a otro iPhone y la clave no va con ellos, un banner nombra las cuentas que necesitan de nuevo su API key. Escribe cada una en **Connections** (Conexiones).

<a id="copy-your-data-from-android"></a>

## Copiar tus datos desde Android

En Android, la carpeta de datos está en el almacenamiento de la app, al que no puedes acceder sin acceso root, así que no puedes copiarla. Esto vale tanto para la app de Android como para Termux. Usa **Settings → Data → Backup & restore → Download backup** (Configuración → Datos → Copia de seguridad y restauración → Descargar copia de seguridad). El `.zip` incluye el archivo `.encryption-key` cuando existe. Consulta [Copia de seguridad y restauración de Marinara](backup-and-restore.md).

Las copias de seguridad automáticas se guardan en el mismo almacenamiento de la app. Desinstalar o restablecer la app puede eliminarlas junto con los datos activos, así que guarda una copia en otro lugar.

Para llevar tus datos de Termux a la app de Android, consulta [Pasar tus datos desde Termux](../installation/android-app.md#move-your-data-over-from-termux).

## Guías relacionadas

- [Copia de seguridad y restauración de Marinara](backup-and-restore.md)
- [Borrar o restablecer tus datos](clearing-data.md)
- [Referencia de configuración del servidor](../CONFIGURATION.md)
- [Almacenamiento basado en archivos](../development/file-storage.md)
