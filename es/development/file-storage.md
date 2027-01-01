# Almacenamiento nativo en archivos

Esta guía describe la arquitectura de persistencia local de Marinara Engine. Para ver la organización de carpetas de cara al usuario, consulta [Dónde se guardan tus datos](../data/where-data-is-stored.md).

## Fuente de verdad

Marinara guarda las filas de la aplicación como instantáneas JSON dentro de `DATA_DIR/storage`:

```text
storage/
├── manifest.json
├── message-index-cache.json
└── tables/
    ├── chats/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── characters/
    │   ├── <encoded-character-id>.json
    │   └── ...
    ├── messages/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── message_swipes/
    │   └── <encoded-chat-id>.json
    └── ...
```

`FILE_STORAGE_DIR` puede reemplazar el directorio `storage`. Cada archivo de tabla contiene un arreglo JSON. `manifest.json` registra la versión del formato de almacenamiento, la hora de guardado, el identificador del backend y el número de filas de cada tabla registrada.

`message-index-cache.json` es una caché que hace más rápido el arranque. El almacén debe saber a qué chat pertenece cada mensaje y lo lee de los archivos de `messages`. Unos segundos después del arranque, el servidor guarda el resultado en este archivo, y el siguiente inicio lee solo los archivos de `messages` cuyo tamaño o fecha de modificación cambió. Los archivos de `messages` siguen siendo la fuente de verdad. Puedes borrar la caché en cualquier momento. El siguiente inicio lee entonces todos los archivos de `messages` y vuelve a escribir la caché. Las copias de seguridad no la incluyen.

### Tablas divididas

Desde el formato de almacenamiento 5, el motor guarda **todas las tablas basadas en archivos como fragmentos identificados por su propietario**, en vez de reescribir un archivo JSON monolítico por tabla. Las filas hijas se agrupan bajo la entidad propietaria de su ciclo de vida y patrón de acceso: mensajes, memoria, ejecuciones de Agents y estado de juego por chat; historial de fichas y galerías por personaje o persona; entradas, carpetas y vínculos de lorebook por lorebook; elementos de prompt por preset; y filas sociales por cuenta o publicación. Los registros independientes usan un archivo por clave primaria. `message_swipes` es el único caso indirecto y resuelve el propietario mediante el mensaje padre. `FILE_BACKED_TABLES` y `getFileTableShardStrategy()` en `file-table-rows.ts` son la referencia; para permitir degradaciones seguras, el comando sin conexión `unshard` de `scripts/protect-launcher-data.mjs` refleja la lista completa y una prueba de regresión comprueba que las dos listas coincidan.

El seguimiento de cambios funciona por fragmento, así que una descarga solo toca los propietarios modificados. Cuando un fragmento llega a cero filas, se elimina en vez de guardarse como una matriz vacía. Los nombres de archivo se codifican en porcentaje a partir de la clave de propiedad, con alternativas basadas en hash para nombres demasiado largos o reservados. Esta codificación es una frontera de seguridad porque los perfiles importados pueden contener ids arbitrarios. Un nombre de archivo solo agrupa filas; cada fila guarda sus propias claves.

En el primer arranque con tablas recién divididas, los archivos monolíticos existentes se migran automáticamente: las filas se agrupan por propietario y se escriben como fragmentos; después, el archivo monolítico **y su `.bak`** se renombran a `.pre-shard`. Esos archivos son la copia automática anterior a la migración y el Engine nunca los borra. Un marcador `.migrating` indica a la recuperación tras un fallo en qué copia confiar: el archivo monolítico es la referencia hasta que se elimina el marcador. Si una compilación antigua vuelve a crear un archivo monolítico junto a los fragmentos, se usan los fragmentos y el archivo en conflicto se aísla con un sufijo `.post-downgrade-` y marca temporal; nunca se combinan. Las filas hijas huérfanas se guardan en el fragmento `orphaned-rows` en vez de descartarse. Un manifiesto escrito por un formato de almacenamiento más reciente se niega a cargar.

### Bibliotecas de tarjetas (formato 12)

Los personajes y las personas comparten un conjunto de tablas: `characters`, `character_card_versions`, `character_images` y `character_groups`. La columna `library` (`"character"` o `"persona"`) indica en qué biblioteca se archiva una tarjeta o un grupo. Las listas, las búsquedas y las consultas por nombre filtran por ella; las lecturas por id no, así que una tarjeta se puede seguir encontrando sea cual sea la biblioteca en la que esté. La API de personas (`/api/characters/personas/...`) es una vista de la biblioteca de personas: responde solo para tarjetas de persona, enumera las versiones guardadas como la instantánea plana de persona y los grupos con `personaIds`, e informa `isActive: "false"` (la persona activa está en los ajustes).

Las rutas de listas de tarjetas (`GET /api/characters`, `/catalog`, `/catalog/tags`, `/groups/list`) aceptan `?library=character|persona` y usan `character` de forma predeterminada. `POST /api/characters/:id/move` archiva una tarjeta en la otra biblioteca con el mismo id, así que sus versiones, su galería y sus chats siguen vinculados. Se conservan dos carpetas por biblioteca y se mueven con la tarjeta: `avatar-models/<library>/<id>` y `gallery/<library>-videos/<id>` (`services/storage/card-library-folders.ts`). El traslado las renombra antes de escribir `library`, y en cada inicio se devuelve una carpeta archivada en la biblioteca incorrecta a la de su tarjeta (`reconcileCardLibraryFolders`). Restaurar una versión guardada de persona restaura la tarjeta completa, salvo que la versión sea exactamente la tarjeta reconstruida a partir de sus campos planos, como ocurre con todas las versiones migradas desde el formato 11; estas conservan los campos exclusivos de tarjeta de la tarjeta actual.

Las rutas de tarjetas por id (`/api/characters/:id/...`) sirven una tarjeta de cualquiera de las dos bibliotecas. Las rutas de personas (`/api/characters/personas/:id/...`) se mantienen hasta que los paquetes de Agents dejen de usarlas: sus rutas de galería, clips y versiones son los mismos manejadores registrados para las rutas de personas (`registerCardMediaRoutes` en `characters.routes.ts`), y sus guardados planos pasan por el códec de personas con la misma cola y comprobaciones. Los guardados de una tarjeta esperan en una sola cola (`withCardUpdateQueue` en `characters.storage.ts`), sea cual sea la ruta de la que vengan; el orden de bloqueo es la cola, luego el bloqueo de la tarjeta o del archivo de avatar, y después la transacción del almacén. Una escritura de `data` de una tarjeta reemplaza ajustes completos en vez de combinarlos con los existentes (`WHOLE_VALUE_CARD_EXTENSIONS`, `null` borra uno), y comprueba los colores nuevos, los colores del tracker y el recorte del avatar para ambas bibliotecas; los valores que la escritura no cambia no se vuelven a comprobar, así que una tarjeta con un valor antiguo guardado se puede seguir guardando completa. Una versión guardada cuyo JSON almacenado no se puede leer aparece en la lista como una tarjeta vacía y no se puede restaurar. Lo que una tarjeta posee en los chats sigue su rol allí, no su biblioteca: eliminarla borra sus vínculos de lorebook y sus cuentas de Noodle de ambos tipos, y sus clips de escena y Card field alternatives cuentan los chats donde forma parte del reparto o es el jugador. Crear (`POST /api/characters` con `library`), duplicar y exportar pasan por la biblioteca propia de la tarjeta, así que una persona exportada por la ruta de tarjetas vuelve a importarse como persona.

El formato 11 y los anteriores guardaban las personas en `personas`, `persona_card_versions`, `persona_images` y `persona_groups`. Esas tablas siguen registradas como `RETIRED_FILE_BACKED_TABLES` para que la recuperación normal por archivo pueda cargarlas, y `mergeLegacyPersonaTables()` las combina con las tablas de personajes una vez al iniciar, sin cambiar los ids (`db/persona-library-migration.ts`). Un id que ya usa un personaje bloquea el inicio con la página de almacenamiento bloqueado antes de que se escriba nada; en caso contrario, el manifiesto sube a 12, las filas se vuelcan a las tablas de personajes, `storage/persona-library-merge.done` registra las claves incorporadas, y cada directorio anterior se conserva como `tables/<name>.pre-v12`. Las copias de seguridad de perfiles siguen llevando las personas en las cuatro tablas de personas, con su estructura de formato 11, para que una instalación anterior pueda importarlas; la importación las vuelve a mapear (`services/backup/profile-card-tables.ts`).

### Entradas de resumen del chat (formato 13)

El formato 13 trasladó las entradas de resumen del chat: se guardan en la tabla `chat_summary_entries`, una fila por entrada, particionadas por `chatId`, en lugar de en `metadata.summaryEntries` de la fila del chat. `moveSummaryEntriesOutOfChatRows()` en `db/summary-entries-migration.ts` mueve a filas las entradas que aún quedan en los metadatos del chat y las combina por id de entrada. Se ejecuta en cada inicio, no una sola vez, porque una compilación de formato 12 vuelve a escribir las entradas en los metadatos tras volver a una versión anterior. Si un chat falla, se registra y se vuelve a intentar en el siguiente inicio. Una compilación de formato 12 mostraría el resumen compilado como una única entrada inventada, por eso se aumentó el formato.

### Tablas de paquetes agrupadas (formato 14)

`STORAGE_VERSION` es 14. Un paquete de capacidades puede registrar sus tablas con `registerTables(tables, { groupRows: true })`. Una tabla así guarda sus filas en 32 archivos por tabla en lugar de un archivo por fila, porque una tabla grande de un paquete tarda en abrirse archivo por archivo. Sin la opción, la tabla se almacena como antes. Una compilación de formato 13 no leería los archivos nuevos y mostraría la tabla como vacía, por eso se aumentó el formato.

`tables/<table>/` contiene entonces de `group_0000.jsonl` a `group_0031.jsonl`, cada uno con un `.bak` del mismo contenido, y `layout.marker` con su copia `layout.marker.bak`. El archivo de una fila es el hash FNV-1a de su clave primaria módulo 32 (`platform/grouped-table-files.ts`). Las filas cuya clave falta, está vacía o no es texto se quedan en `orphaned-rows.json`.

Cada línea es un registro: un CRC-32, un tabulador y un JSON con un número creciente `n`, la clave `k` y la fila `r`. Un registro sin fila es un borrado. Un archivo reescrito empieza con una línea que indica el `n` hasta el que está completo (`upTo`) y el número de bytes que la siguen (`rest`), para que un archivo cortado no se tome por completo. Al reescribir, se rellena esa línea con un espacio cuando el archivo nuevo tendría el mismo tamaño que ya tiene el `.bak`, para que una reescritura sin terminar se note siempre como una diferencia de tamaño. Un guardado añade al final del archivo, lo sincroniza y después hace lo mismo con el `.bak`. Un archivo se reescribe desde memoria, ambas copias de forma atómica, cuando superaría el doble del tamaño de sus datos vigentes (o 64 KB), después de un fallo de escritura o sincronización y después de que una carga encuentre daños. La carga toma el `n` más alto de cada clave, omite las líneas dañadas, lee el `.bak` cuando el primario está dañado, cortado o tiene otro tamaño, y conserva una copia `.corrupt` de un archivo con una línea dañada que ninguna otra copia sustituye. Los archivos de grupo nunca se eliminan.

La carpeta decide la disposición: una carpeta agrupada se lee y se escribe como agrupada aunque el paquete la registre sin la opción. La opción solo inicia una conversión, que se ejecuta en segundo plano, una tabla cada vez:

1. Comprobar el espacio libre. Si no es suficiente, la tabla sigue en archivos de fila y el siguiente inicio lo vuelve a intentar.
2. Subir `manifest.json` y `manifest.json.bak` a 14 y escribir `layout.converting`.
3. Escribir el archivo histórico `tables/<table>.json.pre-v14` a partir de los archivos de fila tal como están en disco, y después los 32 archivos de grupo a partir de las filas confirmadas. Mientras tanto, los guardados siguen escribiendo archivos de fila.
4. En un guardado sin ninguna transacción abierta, añadir a los archivos de grupo lo que haya cambiado desde entonces y después escribir el marcador. A partir de ese momento, los archivos de grupo son la referencia.
5. Eliminar los archivos de fila. Un archivo de fila más nuevo que el marcador se conserva, no se lee y se notifica en el registro.

Una tabla sin archivos se agrupa desde su primer guardado. La conversión y la eliminación de archivos de fila esperan mientras una copia de seguridad ZIP o de carpeta copia la carpeta de almacenamiento, y una copia ZIP toma un archivo de grupo que está creciendo tal como está al abrirlo.

Para restaurar un archivo histórico, detén el servidor y vacía `tables/<table>/`, pero conserva `orphaned-rows.json` y `orphaned-rows.json.bak`, que contienen las filas sin clave de texto y no están en el archivo histórico. Pon una copia del archivo histórico en la carpeta con el nombre `restored_archive.json` e inicia el servidor. El Engine solo lee esa copia cuando la carpeta no tiene marcador de disposición ni archivos de fila. Escribe las filas directamente en archivos de grupo, también para una tabla sin `groupRows`, y después elimina la copia. Hasta que se escribe el marcador, lo que se carga es la copia, así que una restauración interrumpida empieza de nuevo. Si hay un marcador o archivos de fila a su lado, la copia no se lee: el Engine le cambia el nombre a `restored_archive.json.unused-<time>` y registra una advertencia. El Engine lee un archivo como una sola cadena, así que un archivo histórico de más de unos 512 MB no se puede restaurar de esta forma. El archivo histórico en sí nunca se elimina automáticamente.

## Modelo en tiempo de ejecución

`createFileNativeDB()` en `packages/server/src/db/file-backed-store.ts` carga las instantáneas de las tablas en memoria al iniciar. `db/file-table-store.ts` guarda las filas en memoria y ejecuta las consultas y las transacciones sin importar ningún módulo de Node, y `platform/file-table-disk.ts` lee y escribe los archivos. El servidor lee y cambia esas filas mediante las operaciones nativas de archivo que expone `db/file-query.ts`. `db/file-schema.ts` aporta metadatos de tabla y columna seguros ante colisiones para las definiciones que están en `db/schema/`.

La API fluida de `select`, `insert`, `update` y `delete` mantiene compactos los servicios de almacenamiento sin depender de una base de datos externa ni de un ORM. Los filtros y el orden admitidos son objetos de expresión explícitos, así que el almacén nunca analiza cadenas de consulta.

Las tablas declaran claves naturales con `fileTable(..., { uniqueBy: [...] })`. Las inserciones y actualizaciones validan las claves primarias y las claves naturales declaradas contra el cambio candidato completo antes de mutar las filas en memoria, así que una restricción fallida deja la tabla intacta. Una regla puede incluir un predicado `when` cuando la unicidad solo aplica a un subconjunto de filas.

Los paquetes de capacidades descargados pueden traer sus propias instancias de tabla de archivo. El almacén resuelve esas instancias por el nombre de tabla registrado después de comprobar la identidad del objeto, lo que permite que el código de almacenamiento propio de un paquete use las tablas del Engine de forma segura.

## Persistencia y recuperación

Las escrituras marcan como sucias las tablas afectadas. Un breve retardo agrupa los cambios cercanos, mientras que un temporizador de seguridad vuelca periódicamente el trabajo pendiente. El apagado ordenado espera a las escrituras activas y luego persiste cualquier fila que haya cambiado durante esa escritura.

Cada instantánea se escribe en un archivo temporal, se vuelca y se renombra de forma atómica. Antes del reemplazo, la instantánea sana anterior se actualiza como un archivo `.bak`. Al iniciar, un archivo primario ilegible se recupera desde su copia de seguridad cuando es posible. Si ninguna de las dos copias es utilizable, Marinara pone en cuarentena los archivos corruptos con un sufijo de marca de tiempo e inicia solo esa tabla vacía, de modo que la interfaz siga accesible para la recuperación.

## Concesión de escritura

Solo un proceso de servidor escribe en un directorio de almacenamiento a la vez. Al iniciar, el almacén crea en él el directorio `.writer-lease`, con un `owner.json` que registra el PID del escritor, el id de host, el id de arranque, el espacio de nombres de PID, el nombre de host y un token aleatorio, y lo elimina al apagarse. Un segundo proceso que encuentra una concesión se niega a iniciar con un `StorageWriterLeaseError`, salvo que pueda demostrar que el escritor anterior ya no existe.

Para demostrarlo, el segundo proceso primero tiene que establecer que ambos se ejecutaron en la misma máquina: un id de host coincidente, el directorio personal privado de la app de Termux o, cuando un lado no tiene id de host, un almacenamiento al que solo esta máquina puede acceder. En Linux y Android, eso es un sistema de archivos local. En Windows es una unidad `Fixed` (no una ruta de red, extraíble ni UNC), y la concesión debe venir de un escritor nativo de Windows con el nombre de esta computadora. Una concesión en la misma máquina se recupera cuando pertenece a un arranque anterior (en Windows, horas de arranque con hasta 5 minutos de diferencia cuentan como el mismo arranque), cuando su socket de actividad ya no responde (Docker y Termux), o cuando su PID ha terminado o (salvo en la prueba de unidad de Windows) ahora pertenece a un proceso más reciente. El almacenamiento compartido o de red sigue bloqueado, y el error nombra la concesión que hay que eliminar a mano una vez detenidos todos los procesos.

`scripts/regressions/server/storage-writer-lock.regression.ts` cubre las pruebas.

## Transacciones

Las transacciones usan instantáneas de copia sobre escritura (copy-on-write) delimitadas con `AsyncLocalStorage`. Una tabla se clona solo cuando esa transacción la muta por primera vez. Si la función de retorno lanza un error, solo se restauran las tablas cambiadas por esa transacción; las escrituras concurrentes no relacionadas sobreviven.

## Agregar una tabla

Al agregar datos persistentes:

1. Define la tabla en `packages/server/src/db/schema/` con `fileTable` y los constructores de columnas nativos de archivo.
2. Expórtala desde `db/schema/index.ts`.
3. Declara las claves naturales con la opción de tabla `uniqueBy`.
4. Registra su nombre en `FILE_BACKED_TABLES`; añade su columna padre estable a `SHARD_KEY_COLUMNS` cuando deba agruparse con un propietario en lugar de usar su clave primaria.
5. Define las relaciones en cascada o de establecer-nulo en `file-table-rows.ts` cuando sea necesario. Una tabla que guarda filas por swipe de un mensaje (una columna `swipeIndex`) va en `SWIPE_KEYED_TABLES` en `services/storage/swipe-state.ts`, para que eliminar un swipe quite sus filas y renumere las posteriores, o en `SWIPE_INDEX_EXEMPT_TABLES` con el motivo. La regresión del estado de swipes falla hasta que esté en una de las dos. El estado que cambia otras filas mientras se muestra su swipe va en la lista de manejadores del swipe mostrado en `chats.storage.ts`; esos manejadores se ejecutan dentro de la transacción del mensaje. Dos efectos se escriben después de confirmarla, porque adquieren la cola de metadatos del chat: los cambios de variables del chat y tiempos de lorebook que recopilan los manejadores (reproducidos una vez liberadas las colas de mensajes), y el inventario de Game mode, que cambian los propios `setActiveSwipe` y `removeSwipe`.
6. Incluye los metadatos de columna JSON en `services/mari-db/mari-db.service.ts` cuando un campo de texto contenga JSON estructurado.
7. Confirma el comportamiento de copia de seguridad y restauración del perfil.
8. Ejecuta `pnpm check` y las regresiones de almacenamiento correspondientes.

Mantén alineadas las definiciones de tabla, los metadatos de relación, la portabilidad del perfil y la validación de Mari DB en el mismo cambio.
