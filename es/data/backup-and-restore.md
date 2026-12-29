# Copia de seguridad y restauración de Marinara

Guarda una copia de los datos de tu Marinara Engine y vuelve a ponerla más tarde. Hazlo antes de actualizar, cambiar a un dispositivo nuevo o [borrar tus datos](clearing-data.md).

## Cuál elegir

| Opción | Qué crea | Úsala para |
| --- | --- | --- |
| **Download backup** (Descargar copia de seguridad) | Un `.zip` con todos tus datos y archivos. | Una copia completa de todo. |
| **Export profile** (Exportar perfil) | Un archivo más pequeño con los datos de tu cuenta (personajes, chats, lorebooks y más). | Una copia sin secretos, o archivos para otras herramientas. |

Un `.zip` es un solo archivo que contiene muchos archivos. Puedes descargar, exportar y restaurar en **Settings → Data → Backup & restore** (Configuración → Datos → Copia de seguridad y restauración).

**Antes de empezar:** en la computadora que ejecuta Marinara, estas herramientas funcionan sin configuración adicional. Desde un teléfono, una tableta o cualquier otro dispositivo, define el secreto de administrador en el servidor y escribe el mismo valor en **Settings → Advanced → Server & updates → Admin access** (Configuración → Avanzado → Servidor y actualizaciones → Acceso de administrador). El secreto de administrador es una contraseña que va en el archivo `.env` del servidor, como el ajuste `ADMIN_SECRET`. Consulta la sección "Privileged APIs (ADMIN_SECRET)" de la [Referencia de configuración del servidor](../CONFIGURATION.md) y de [Acceso remoto](../REMOTE_ACCESS.md).

## Download backup

1. Abre **Settings → Data → Backup & restore**.
2. Haz clic en **Download backup**. El botón muestra **Creating backup…**.
3. Guarda el archivo cuando el navegador lo pida, o búscalo en tu carpeta de descargas.

El `.zip` contiene:

- tus datos de texto guardados (personajes, chats, lorebooks, presets, conexiones, ajustes);
- tus archivos subidos y generados, como avatares, sprites, fondos, imágenes de la galería, fuentes, emoji y stickers personalizados, y tu sonido de notificación personalizado;
- el archivo `.encryption-key`, cuando existe. La app para iPhone y iPad no tiene ninguno (consulta [Conserva el archivo de la clave de cifrado](where-data-is-stored.md#keep-the-encryption-key-file));
- una nota `RESTORE.txt` sobre cómo restaurar los archivos a mano (consulta [Restaurar a mano](#restore-by-hand)).

Para ver los nombres de las carpetas, consulta [Dónde guarda Marinara tus datos](where-data-is-stored.md).

> **Advertencia:** una copia de seguridad contiene tus API keys (claves de API) guardadas y el archivo `.encryption-key` que las desbloquea. No la compartas nunca. Guárdala en un lugar privado.

En Android, iPhone y iPad no puedes acceder a la carpeta de datos de la app, así que **Download backup** es la forma de sacar una copia del dispositivo.

Si no funcionó: si ves "Backup preparation timed out after one hour.", inténtalo de nuevo. Si otro dispositivo no puede descargar, revisa **Admin access** (consulta arriba).

<a id="automatic-backups"></a>

## Copias de seguridad automáticas

Marinara puede hacer una copia de seguridad completa según un calendario, en la computadora que la ejecuta.

1. Abre **Settings → Data → Backup & restore**.
2. Activa **Automatic backups**.
3. Elige **Daily**, **Weekly** o **Monthly**.
4. Define **Automatic backups kept** con un valor de 1 a 9999.

Marinara hace la primera copia poco después de que la actives. Tras cada ejecución conserva las copias automáticas más recientes hasta tu número y borra las automáticas más antiguas. Nunca borra las copias de seguridad que hiciste con **Download backup**.

Las copias de seguridad automáticas están en la carpeta `backups/` dentro de la carpeta de datos. La más reciente es `marinara-automatic-backup.zip`. Las más antiguas tienen una fecha y una hora en el nombre. Usan el mismo formato que **Download backup**.

Cada ejecución necesita espacio libre para una copia completa más, porque la copia anterior se conserva hasta que termina la nueva. Si no hay espacio suficiente, Marinara omite la ejecución y muestra el motivo junto al ajuste. Lo intenta de nuevo cuando haya espacio libre.

> **Consejo:** guarda una segunda copia fuera de la carpeta de datos. Un disco perdido o una app borrada también eliminan las copias de seguridad automáticas.

<a id="export-a-profile"></a>

## Exportar un perfil

1. Abre **Settings → Data → Backup & restore**.
2. Haz clic en **Export profile**. Se abre un cuadro de diálogo con el mismo título.
3. Elige un formato.
4. Tu navegador descarga el archivo.

- **Marinara native** conserva tus personajes, personas, chats, lorebooks, presets, agentes, temas, el código de Personal extension y los medios. No restaura las API keys, los enlaces de webhook, algunos ajustes de chat ni los ajustes que pertenecen a una sola instalación (consulta [Vuelve a escribir tus claves](#enter-your-keys-again)). Puedes restaurarlo en Marinara.
- **Compatible JSON** crea un `.zip` de archivos simples de personaje, persona y lorebook para otras herramientas. No puedes restaurarlo en Marinara.

Un perfil nativo se descarga como `marinara-profile.json`. Si es demasiado grande, Marinara ofrece un archivo ZIP en su lugar. Haz clic en **Export ZIP** para descargar `marinara-profile.zip`.

Un perfil nativo conserva el código de Personal extension, pero no si está activada ni aprobada. Cada extensión restaurada llega desactivada. Revísala de nuevo en **Settings → Addons**.

Un perfil nativo conserva los scripts de regex, sus carpetas y el ajuste de pausa de cada carpeta. Para compartir scripts individuales como JSON, consulta [Scripts de regex](../extending/regex-scripts.md#import-and-replace-scripts).

## Restaurar con Import profile

**Import profile** carga un archivo de perfil o un `.zip` de **Download backup**.

1. Abre **Settings → Data**.
2. En **Backup & restore**, haz clic en **Import profile (JSON/ZIP)**.
3. Elige `marinara-profile.json`, `marinara-profile.zip` o un `.zip` de copia de seguridad. El botón muestra **Scanning profile...**.
4. Lee el cuadro de diálogo **Import profile**. Enumera lo que Marinara encontró. Los elementos que ya están en Marinara se reemplazan por las versiones del archivo, a menos que [solo agregues lo que falta](#only-add-whats-missing).
5. Haz clic en **Import** para continuar, o en **Cancel** para detenerla. El botón muestra **Importing profile...**. Marinara primero guarda una copia de protección de tus datos y luego aparece una barra de progreso. Cuando termina, un mensaje indica que se importó el perfil.

Si no funcionó:

- A menos que abras Marinara en `localhost`, `127.0.0.1` o `[::1]`, la importación de perfiles necesita HTTPS. El error es "Profile import requires HTTPS outside local development." Abre Marinara mediante una dirección HTTPS.
- Si a un `.zip` le faltan algunos archivos de medios, la importación termina igualmente. Una advertencia enumera lo que falta y Marinara importa el resto.
- Si el disco está demasiado lleno para la copia de protección, no se importa nada. El error empieza por "Nothing was imported, because a safety copy could not be saved first." Libera más o menos el espacio que ocupa una copia de seguridad completa y vuelve a importar.
- Si la copia de protección no pudo incluir un archivo que la importación reemplazaría, no se importa nada. El error indica qué archivo es. Cierra cualquier aplicación que lo tenga abierto y vuelve a importar.

Si importas el mismo perfil dos veces, Marinara actualiza tus elementos y no los copia. Los perfiles de versiones mucho más antiguas pueden crear duplicados.

<a id="only-add-whats-missing"></a>

### Solo agregar lo que falta

Para recuperar algo que borraste sin perder los cambios que hiciste desde entonces, activa **Keep my current versions** (Conservar mis versiones actuales y agregar solo lo que falta) encima de **Import profile (JSON/ZIP)** y luego importa como se indica arriba. Cada elemento y archivo que ya está en Marinara se queda como está, y solo se agrega lo que Marinara no tiene. Eso incluye todo lo que borraste desde que se guardó el archivo, como mensajes sueltos o entradas de lorebook, no solo el elemento que querías recuperar. La memoria a largo plazo cuenta como un solo elemento. Si Marinara ya tiene memoria a largo plazo, no se agrega la del archivo.

Nada se reemplaza, así que Marinara no guarda ninguna copia de protección, y **Undo last import** (Deshacer la última importación) sigue deshaciendo la importación anterior a esta.

Los perfiles de versiones mucho más antiguas no pueden hacer esto: siempre agregan sus elementos junto a los tuyos, y el cuadro de diálogo **Import profile** lo indica.

### Deshacer una importación

Antes de cada importación que reemplaza elementos, Marinara guarda una copia completa de tus datos en la carpeta `backups/` de la carpeta de datos, como un archivo cuyo nombre empieza por `marinara-before-import-` seguido de la fecha y la hora. Cuando termina la importación, se borra la copia de la importación anterior, así que solo se conserva la más reciente.

1. Abre **Settings → Data → Backup & restore**.
2. Haz clic en **Undo last import**. La línea de debajo muestra cuándo se guardó la copia de protección.
3. Haz clic en **Undo last import** en el cuadro de diálogo para confirmar.

Deshacer devuelve tus versiones de los elementos y archivos que reemplazó la última importación. Si cambiaste alguno de esos elementos después de la importación, ese cambio se pierde. Todo lo demás se queda como está, incluidos los elementos que agregó la importación. Puedes deshacer una importación una vez y luego se borra la copia de protección.

La importación desactiva algunos elementos por seguridad, y Deshacer no los vuelve a activar. Vuelve a activar esto a mano:

- tu tema activo;
- las Personal extensions (revísalas de nuevo en **Settings → Addons**);
- las herramientas personalizadas que ejecutan un script o un webhook;
- las memorias de Professor Mari.

Si la importación dejó en blanco la API key de una conexión, vuelve a escribirla (consulta [Vuelve a escribir tus claves](#enter-your-keys-again)). Si era tu conexión predeterminada o de respaldo, vuelve a definirla como tal.

Las ramas de chat que reemplazó la importación quedan desvinculadas del chat del que se crearon. La importación ya quitó ese vínculo y Deshacer no puede recuperarlo.

Los perfiles de versiones mucho más antiguas solo agregan elementos, así que Marinara no guarda ninguna copia de protección para ellos y no hay nada que deshacer.

Si Marinara se detiene en medio de una importación o al deshacerla, por ejemplo por un corte de luz, puede que algunos de tus elementos se hayan reemplazado y otros no. La próxima vez que abras Marinara, un mensaje dice "The last profile import or undo did not finish". Haz clic en **Open Backup & restore** (Abrir copia de seguridad y restauración) en ese mensaje y luego usa **Undo last import** como se explica arriba para recuperar tus versiones.

La copia de protección ocupa tanto espacio como una copia de seguridad completa. Para liberar ese espacio sin deshacer la importación, haz clic en **Delete safety copy** (Eliminar la copia de protección) en **Backup & restore** y luego confirma. Tus datos se quedan como están, pero ya no puedes deshacer esa importación. Si una versión anterior de Marinara se detuvo en medio de una importación, **Delete safety copy** puede aparecer por sí solo; en ese caso la copia no se puede usar para deshacer, pero aún puedes borrarla.

<a id="enter-your-keys-again"></a>

## Vuelve a escribir tus claves

**Import profile** nunca recupera las API keys ni los enlaces de webhook, ni siquiera de un `.zip` de **Download backup**. Una API key (clave de API) es el código secreto que te da un servicio. El archivo de perfil y el perfil dentro de una copia de seguridad tienen estos valores en blanco. Por eso, tras importar en una computadora nueva, debes escribirlos de nuevo:

1. Abre **Connections** (Conexiones) desde la barra superior.
2. Abre cada cuenta que uses, escribe su API key y guárdala. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).
3. Escribe el enlace de webhook en cada herramienta personalizada que lo use.

Algunos ajustes con direcciones o claves (Discord, DeepL, Intiface) también vuelven en blanco. Escríbelos de nuevo en los **Chat settings** de cada chat.

Algunos ajustes pertenecen a la instalación donde los configuraste. Un perfil los deja fuera, y una importación conserva los que esta instalación ya tiene. Vuelve a configurarlos en una computadora nueva:

- las notificaciones push (consulta [Notifications](../settings/settings-overview.md#notifications)): **Send push notifications** (Enviar notificaciones push), el **ntfy server** (Servidor de ntfy) y el **Topic** (Tema);
- el **Permissions mode** (Modo de permisos), el **Runtime** (Entorno de ejecución) y **Read the handbook before the first write** (Leer el manual antes de la primera escritura) de Professor Mari;
- **Allow custom agent imports** (Permitir importaciones de agentes personalizados) y **Allow third-party extension imports** (Permitir importaciones de extensiones de terceros);
- la dirección y la API key de tu servicio de texto a voz y de tu servidor de voz a texto. Las voces y los demás ajustes de voz siguen viniendo con el perfil.

Importar nunca borra las claves que ya tienes en la misma instalación.

<a id="move-to-a-new-computer"></a>

## Mudarte a una computadora nueva

1. Instala Marinara en la computadora nueva y ábrela. Consulta [Instalación](../INSTALLATION.md).
2. Abre **Settings → Data → Backup & restore** y haz clic en **Import profile (JSON/ZIP)**.
3. Elige tu `.zip` de **Download backup** o tu archivo de perfil, y luego haz clic en **Import**.
4. Vuelve a escribir tus API keys, como se describe arriba.

El archivo de clave de una copia de seguridad solo te sirve si copias a mano toda la carpeta de datos, como se explica a continuación.

<a id="restore-by-hand"></a>

## Restaurar a mano

Usa esto solo si no puedes usar **Import profile**. El `.zip` tiene una carpeta dentro, por ejemplo `marinara-backup-...`, con una nota `RESTORE.txt`.

1. Detén Marinara.
2. Descomprime la copia de seguridad.
3. Copia las carpetas y el archivo `.encryption-key` de la carpeta descomprimida a tu carpeta de datos. Consulta [Dónde guarda Marinara tus datos](where-data-is-stored.md).
4. Inicia Marinara.

Mantén el archivo `.encryption-key` en la carpeta `storage`, o no se podrán leer las API keys guardadas. Una copia de seguridad de la app para iPhone o iPad no tiene ese archivo, así que vuelve a escribir tus API keys.

La lista **Existing backups** (Copias de seguridad existentes) de **Backup & restore** muestra las carpetas de copia de seguridad que **Save a backup first** (Guardar primero una copia de seguridad) creó cuando [borraste datos](clearing-data.md). Marinara las conserva hasta que las elimines ahí.

## Guías relacionadas

- [Dónde guarda Marinara tus datos](where-data-is-stored.md)
- [Borrar o restablecer tus datos](clearing-data.md)
- [Actualizar Marinara Engine](../UPGRADING.md)
- [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md)
- [Acceso remoto: inicio de sesión y lista de IP permitidas](../REMOTE_ACCESS.md)
