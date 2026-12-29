# Guía de instalación de la app de escritorio

La app de escritorio de Marinara Engine ejecuta Marinara en tu computadora, en su propia ventana. Funciona en Windows, macOS y Linux, y es la primera opción para una instalación nueva en esos sistemas. No necesitas un navegador, Node.js ni Git.

## Descargar la app

1. Abre la [versión más reciente](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest).
2. Descarga el archivo para tu computadora. En la tabla, `<version>` representa el número de versión.

| Tu computadora | Archivo |
| --- | --- |
| Windows, procesador Intel o AMD de 64 bits | `Marinara-Engine-<version>-windows-x64.exe` |
| Mac con Apple Silicon | `Marinara-Engine-<version>-macos-arm64.dmg` |
| Mac con procesador Intel | `Marinara-Engine-<version>-macos-x64.dmg` |
| Ubuntu, Debian y otros sistemas Linux que usan archivos `.deb`, procesador Intel o AMD de 64 bits | `Marinara-Engine-<version>-linux-x64.deb` |
| Otros sistemas Linux, procesador Intel o AMD de 64 bits | `Marinara-Engine-<version>-linux-x64.AppImage` |

`Marinara-Engine-Installer-<version>.exe` es otro archivo. Es el [instalador de Windows](windows.md) anterior.

Si la versión no tiene un archivo para tu computadora, instala Marinara con la [guía de Windows](windows.md), la [guía de macOS y Linux](macos-linux.md) o un [contenedor](containers.md). Salvo para las Mac, no hay ningún archivo para procesadores ARM.

## Instalar la app

### Windows

1. Abre el archivo `.exe` descargado. El archivo instala la app para tu cuenta de Windows, sin hacer preguntas ni necesitar permisos de administrador.
2. Abre **Marinara Engine** desde el menú Inicio o el acceso directo del escritorio.

El acceso directo del escritorio tiene el mismo nombre que el del [instalador de Windows](windows.md) anterior. Después de instalar la app, el acceso directo **Marinara Engine** del escritorio abre la app, y la instalación anterior se sigue iniciando con `start.bat` en su propia carpeta. Si desinstalas la instalación anterior, ese acceso directo del escritorio también desaparece. La entrada de la app en el menú Inicio se queda, y a partir de ella puedes crear un acceso directo nuevo.

### macOS

1. Abre el archivo `.dmg` descargado. Una ventana muestra la app y la carpeta Aplicaciones.
2. Arrastra la app a la carpeta Aplicaciones.
3. Abre **Marinara Engine** desde la carpeta Aplicaciones.

### Linux con el archivo .deb

1. Abre una terminal, una ventana donde escribes comandos, en la carpeta que contiene el archivo descargado.
2. Instala el archivo.

   ```bash
   sudo apt-get install ./Marinara-Engine-*-linux-x64.deb
   ```

3. Abre **Marinara Engine** desde el menú de aplicaciones, o ejecuta `marinara-engine`.

### Linux con la AppImage

Una AppImage es un solo archivo que contiene toda la app. No se instala nada.

1. Mueve el archivo a una carpeta donde pueda quedarse. La app solo se actualiza sola en una carpeta en la que puede escribir, y el archivo conserva su nombre.
2. Abre una terminal en esa carpeta.
3. Haz ejecutable el archivo y luego inícialo.

   ```bash
   chmod +x Marinara-Engine-*-linux-x64.AppImage
   ./Marinara-Engine-*-linux-x64.AppImage
   ```

> **Advertencia:** en Ubuntu 24.04, usa el archivo `.deb`. Allí la AppImage se inicia sin el sandbox, la protección que mantiene las páginas de la ventana de la app separadas del resto de tu computadora.

## Iniciar la app por primera vez

La primera vez, la app hace una sola pregunta: **Do you already use Marinara Engine on this computer?** (¿Ya usas Marinara Engine en esta computadora?)

- **Start fresh** (Empezar de cero) abre un Marinara nuevo y vacío.
- **Bring my data** (Traer mis datos) copia tus personajes, chats, conexiones y ajustes desde una instalación que ya tienes. Consulta los pasos de abajo.

La app solo pregunta mientras no tiene datos propios. Para traer datos más tarde, o desde otra computadora, usa **Download backup** (Descargar copia de seguridad) allí e **Import profile** (Importar perfil) aquí. Consulta [Copia de seguridad y restauración de Marinara](../data/backup-and-restore.md).

<a id="bring-your-data-from-an-earlier-install"></a>

### Traer tus datos desde una instalación anterior

La app copia tus datos. Nunca cambia, mueve ni borra nada en la instalación anterior.

Antes de empezar, cierra el Marinara anterior. Una copia hecha mientras guarda podría quedar dañada.

1. Haz clic en **Bring my data**.
2. Elige la carpeta donde instalaste Marinara, la que contiene `start.bat` o `start.sh`. También puedes elegir su carpeta de datos. En Windows, la ventana para elegir la carpeta se abre en la carpeta del instalador de Windows si existe.
3. Comprueba la carpeta y el tamaño, y luego haz clic en **Copy** (Copiar). Se abre una ventana de progreso, y **Cancel** (Cancelar) detiene la copia.
4. Espera hasta que aparezca el mensaje **Your data is in the app** (Tus datos están en la app).
5. Revisa tus chats y personajes. Cuando esté todo, puedes borrar la instalación anterior.

Conviene saber:

- El disco que guarda los datos de la app necesita espacio para la copia y un margen adicional: una décima parte del tamaño de la copia o 512 MiB, lo que sea mayor.
- Las API keys (claves de API) guardadas siguen funcionando si la instalación anterior tiene su clave de cifrado. Si la app dice que no encontró ninguna clave, vuelve a escribir tus API keys.
- También se copian los ajustes del archivo `.env` de la instalación anterior, así que Marinara usa el mismo puerto que antes. Solo una de las dos puede estar en ejecución a la vez.
- Si el mensaje **Your data is in the app** nombra ajustes que todavía usan archivos de la instalación anterior, conserva esos archivos.

Si no funcionó, el mensaje dice qué hacer, como cerrar el Marinara anterior o liberar espacio. Una copia cancelada o fallida no deja nada, y la app vuelve a hacer su pregunta.

## Cerrar la ventana o salir

- **En Windows y macOS**, Marinara sigue en ejecución después de que cierras la ventana. La app te lo dice la primera vez.
- **En Linux**, cerrar la ventana cierra la app, porque algunos escritorios de Linux no muestran ningún icono en la bandeja del sistema.

Para cambiar esto, usa **Keep running when the window is closed** (Seguir en ejecución al cerrar la ventana) en el menú del icono de la bandeja. Para detener Marinara, elige **Quit Marinara Engine** (Salir de Marinara Engine) en el mismo menú.

<a id="use-the-tray-icon"></a>

## Usar el icono de la bandeja

Mientras la app está en ejecución, su icono está en el área de notificación de la barra de tareas de Windows, en la barra de menús de macOS o en la bandeja del sistema en Linux. Windows puede ocultarlo debajo de la flecha.

- **Windows:** haz clic en el icono para abrir la ventana. Haz clic derecho en él para ver el menú.
- **macOS:** haz clic en el icono para ver el menú. El icono del Dock abre la ventana.
- **Linux:** un clic abre el menú o la ventana. Depende de tu escritorio.

| Elemento del menú | Qué hace |
| --- | --- |
| **Open Marinara Engine** (Abrir Marinara Engine) | Muestra la ventana. |
| **Open in browser** (Abrir en el navegador) | Abre Marinara en tu navegador. |
| **Update to Marinara Engine** (Actualizar a Marinara Engine) y un número de versión | Instala la versión nueva. Solo aparece cuando hay una. |
| **Check for updates now** (Buscar actualizaciones ahora) | Busca una versión nueva al instante. |
| **Check for updates automatically** (Buscar actualizaciones automáticamente) | Activa o desactiva la búsqueda automática. |
| **Keep running when the window is closed** | Mantiene Marinara en ejecución en segundo plano. Activado de forma predeterminada en Windows y macOS. |
| **Hardware acceleration** (Aceleración por hardware) | Dibuja la ventana con la tarjeta gráfica. Activado de forma predeterminada. Para aplicar un cambio hay que reiniciar, y la app te lo ofrece. |
| **Move data folder…** (Mover la carpeta de datos…) | Mueve tus datos a otra carpeta u otra unidad. |
| **Quit Marinara Engine** | Detiene Marinara. |

Si ejecutas un modelo en esta computadora, desactiva **Hardware acceleration** para que el modelo pueda usar la memoria de la tarjeta gráfica. Entonces el procesador dibuja la ventana, así que la app también activa [**Reduce motion and effects**](../appearance/appearance-settings.md#other-app-style-controls) (reducir animaciones y efectos ambientales). Los demás dispositivos que abren este Marinara comparten ese ajuste.

Para conservar los efectos, desactiva **Reduce motion and effects** en **Settings → Appearance → App style** (Configuración → Apariencia → Estilo de la app). La app solo lo vuelve a activar la próxima vez que desactives **Hardware acceleration**. Cuando vuelves a activar **Hardware acceleration**, los efectos también vuelven, salvo que hayas cambiado el ajuste por tu cuenta.

Si tu escritorio de Linux no muestra ningún icono, vuelve a iniciar la app para recuperar la ventana. Para salir, pulsa <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

Para darle otro icono a la app, usa [**App icon**](../appearance/appearance-settings.md#app-icon) (Icono de la app) en **Settings → Appearance → App style**. El icono de la barra de menús de macOS no cambia.

El menú y los mensajes propios de la app usan el idioma que eliges en **Settings → General → App behavior → Language** (Configuración → General → Comportamiento de la app → Idioma).

<a id="update-the-app"></a>

## Actualizar la app

La app busca una versión nueva cuando se inicia. Si la dejas en ejecución, **Check for updates now** en el menú del icono de la bandeja la busca al instante. La app no descarga nada hasta que aceptas, y una actualización no toca tu carpeta de datos.

1. Cuando la app diga que hay una versión nueva disponible, haz clic en **Install and restart** (Instalar y reiniciar). Con **Later** (Más tarde), la versión nueva se queda en el menú del icono de la bandeja.
2. Espera mientras la app la descarga. Marinara sigue en ejecución. Luego se detiene, lo que corta una respuesta que esté escribiendo, y vuelve a iniciarse con la versión nueva.

Para detener las búsquedas automáticas, desactiva **Check for updates automatically** en el menú del icono de la bandeja. Entonces la app solo busca cuando eliges **Check for updates now**.

La instalación con el archivo `.deb` no puede reemplazarse a sí misma, y tampoco una AppImage en una carpeta en la que no puede escribir. En ese caso, la app ofrece **Open the download page** (Abrir la página de descargas). Descarga la versión nueva, sal de Marinara e instálala encima de la que tienes.

<a id="switch-to-a-pre-release-channel"></a>

## Cambiar a un canal de prelanzamiento

La app viene con **Latest stable**, la versión publicada más reciente. Puedes cambiarla a una rama de prelanzamiento, como **Staging/UAT**, para probar funciones nuevas antes de que se publiquen. Las versiones de prelanzamiento pueden estar sin terminar.

1. Abre **Settings → Advanced → Server & updates** (Configuración → Avanzado → Servidor y actualizaciones) y busca **Release channel** (Canal de versiones).
2. Elige un canal. La línea de debajo dice qué es ese canal.
3. Haz clic en **Switch channel** (Cambiar de canal) y luego en **Accept** (Aceptar) en la pregunta de la app.
4. Haz clic en **Restart now** (Reiniciar ahora), o en **Later** (Más tarde) para cambiar la próxima vez que inicies la app.

El primer inicio en un canal nuevo tarda diez minutos o más. La app descarga la rama desde GitHub, comprueba cada archivo y luego la instala y compila en una ventana que muestra el progreso. Después, Marinara se inicia en ese canal, y el menú del icono de la bandeja muestra **Channel:** (Canal) seguido de su nombre.

Si un canal guarda tus datos en un formato de almacenamiento más nuevo que el que tienen tus datos, la app primero copia tus datos en la carpeta `storage-backups` dentro de tu carpeta de datos y te dice dónde está. Las versiones anteriores no pueden abrir datos en un formato más nuevo, así que guarda esa copia hasta que estés seguro de que quieres quedarte.

<a id="update-a-pre-release-channel"></a>

### Actualizar un canal de prelanzamiento

Cada vez que se inicia, la app comprueba si la rama del canal tiene una versión más nueva y pregunta antes de actualizar. Solo comprueba el canal cuando la propia app está actualizada. Haz clic en **Update** (Actualizar) para compilar la versión nueva mientras Marinara sigue funcionando. Marinara se reinicia cuando termina la compilación. Con **Later**, la app vuelve a preguntar con la siguiente versión más nueva, o cuando eliges **Check for updates now** en el menú del icono de la bandeja.

<a id="go-back-to-latest-stable"></a>

### Volver a Latest stable

Elige **Latest stable** en **Release channel**, haz clic en **Switch channel** y reinicia la app. La app borra los archivos del canal en el siguiente inicio.

Si el canal ya guardó tus datos en un formato de almacenamiento más nuevo, la app se niega a volver, porque Latest stable no puede abrir esos datos. Quédate en el canal hasta que Latest stable se ponga al día, o restaura la copia de `storage-backups`.

Si la compilación de un canal falla o no arranca, Marinara ejecuta Latest stable en ese inicio, te dice por qué y lo vuelve a intentar la próxima vez que se inicie. El canal y el [modo de código fuente](#let-professor-mari-change-marinaras-own-code) no pueden estar activos a la vez: cambiar a un canal desactiva el modo de código fuente.

<a id="find-your-data-and-settings"></a>

## Encontrar tus datos y ajustes

Tus personajes, chats y archivos están en una sola carpeta, la carpeta de datos.

| Sistema | Carpeta de datos, si no la moviste |
| --- | --- |
| Windows | `%APPDATA%\Marinara Engine\data` |
| macOS | `~/Library/Application Support/Marinara Engine/data` |
| Linux | `~/.config/Marinara Engine/data` |

Contiene dos cosas más:

- `.env`, el archivo de texto con los ajustes del servidor. Consulta la [Referencia de configuración del servidor](../CONFIGURATION.md).
- `logs/server.log`, el registro al que remiten los mensajes de error.

Si moviste la carpeta y olvidaste dónde está, abre `desktop-settings.json`. Ese archivo se queda en la carpeta `Marinara Engine` de tu sistema, por ejemplo `%APPDATA%\Marinara Engine` en Windows. La línea `dataDir` indica el lugar.

Para saber qué contienen las demás carpetas, consulta [Dónde guarda Marinara tus datos](../data/where-data-is-stored.md).

<a id="move-the-data-folder"></a>

### Mover la carpeta de datos

Puedes mover tus datos, por ejemplo a una segunda unidad.

1. Elige **Move data folder…** en el menú del icono de la bandeja.
2. Elige una carpeta vacía, o bien una unidad o una carpeta que contenga otros archivos. En ese segundo caso, la app ofrece crear allí una carpeta nueva llamada `Marinara Engine Data`. Haz clic en **Make the folder** (Crear la carpeta).
3. Comprueba las dos carpetas y luego haz clic en **Move** (Mover). Marinara se detiene, lo que corta una respuesta que esté escribiendo. La app copia tus datos, comprueba la copia y vuelve a iniciarse con la carpeta nueva.
4. La app pregunta **Do you want to remove the old folder?** (¿Quieres eliminar la carpeta anterior?) Haz clic en **Keep old folder** (Conservar la carpeta anterior) para conservarla. Puedes borrarla tú más adelante.

> **Advertencia:** **Remove old folder** (Eliminar la carpeta anterior) borra esa carpeta y todo lo que contiene.

Si el traslado falla o lo cancelas, la app sigue usando la carpeta anterior.

Si `FILE_STORAGE_DIR` en tu `.env` guarda los chats, los personajes y los ajustes en una carpeta fuera de la carpeta de datos, esa carpeta se queda donde está. La app lo indica antes del traslado.

En Windows, una carpeta nueva en una segunda unidad recibe los permisos del lugar donde está. Es posible que otras cuentas de la computadora puedan leerla.

<a id="let-other-devices-connect"></a>

## Permitir que otros dispositivos se conecten

La app de escritorio solo responde a su propia computadora, a menos que la línea `HOST` de su archivo `.env` diga otra cosa. Los lanzadores de las instalaciones anteriores permiten que tu red se conecte sin esa línea. Por eso, puede que necesites estos pasos aunque tu teléfono pudiera conectarse antes. Si trajiste tus datos y su `.env` tenía una línea `HOST`, la app la usa.

1. Abre el archivo `.env` de la carpeta de datos con un editor de texto.
2. Añade esta línea, o cambia la línea `HOST` que ya está. Luego guarda el archivo.

   ```env
   HOST=0.0.0.0
   ```

3. En Marinara, haz clic en **Restart server** (Reiniciar el servidor) en **Settings → Advanced → Server & updates** (Configuración → Avanzado → Servidor y actualizaciones).
4. Configura un inicio de sesión. Consulta [Acceso remoto](../REMOTE_ACCESS.md#option-1-login-recommended).

Después, **Settings → Advanced → Access** (Configuración → Avanzado → Acceso) muestra la dirección para tu teléfono y un código QR con ella. Para los demás pasos, consulta [Acceso desde un teléfono o una tableta](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

<a id="let-professor-mari-change-marinaras-own-code"></a>

## Dejar que Professor Mari cambie el código de Marinara

El modo de código fuente es para quienes quieren que [Professor Mari](../home/professor-mari.md) cambie cómo funciona el propio Marinara. La app ejecuta entonces Marinara desde una copia de su código fuente, los archivos a partir de los que se compila el programa, y ella puede editar esa copia. No lo necesitas para nada más. Está desactivado hasta que lo activas.

Antes de empezar, comprueba que el disco donde está `desktop-settings.json` tenga 4 GB libres (consulta [Encontrar tus datos y ajustes](#find-your-data-and-settings)). Unos 2,5 GB quedan ocupados.

<a id="turn-on-source-mode"></a>

### Activar el modo de código fuente

1. En la ventana de la propia app, abre **Settings → Advanced → Source mode** (Configuración → Avanzado → Modo de código fuente). La sección no aparece en un navegador.
2. Activa **Run Marinara Engine from its source** (Ejecutar Marinara Engine desde su código fuente). La app pregunta **Turn on source mode?** (¿Activar el modo de código fuente?) e indica qué descarga.
3. Haz clic en **Accept** (Aceptar). La app no descarga nada antes de eso, y **Decline** (Rechazar) no cambia nada.
4. Espera. La app descarga el código fuente de GitHub y sus bibliotecas del registro de npm, un almacén público de bibliotecas para programas, unos 650 MB en total. Después compila la copia. Puede tardar diez minutos o más. Mientras tanto, Marinara sigue funcionando, y **Cancel** en la ventana de progreso lo detiene.
5. Cuando termina, Marinara se reinicia, y eso corta la respuesta que esté escribiendo. La sección muestra entonces **On. Marinara Engine runs from the copy of its source.** (Activado. Marinara Engine se ejecuta desde la copia de su código fuente.)

Tus personajes, chats y ajustes siguen igual. Las dos versiones usan la misma carpeta de datos.

Si no funcionó, la app dice por qué, y Marinara sigue con su versión integrada. Vuelve a activar el interruptor para continuar desde donde se detuvo.

### Activarlo a través de Professor Mari

Pídele a Professor Mari un cambio en el código del propio Marinara, por ejemplo otro color para un botón. La app muestra la misma pregunta en la computadora donde se ejecuta, con el motivo de ella encima. Haz clic en **Accept** o **Decline**.

Después del reinicio, ella no continúa por su cuenta. Escríbele de nuevo cuando Marinara vuelva. Después de **Decline**, sus peticiones no muestran otra pregunta durante diez minutos. El interruptor de **Settings** funciona de inmediato.

### Compilar la copia después de un cambio

Un cambio en la copia surte efecto cuando la app la ha compilado de nuevo. Professor Mari inicia la compilación por su cuenta cuando ha cambiado algo. Después de un cambio tuyo, haz clic en **Build again** (Compilar de nuevo) en **Settings → Advanced → Source mode**.

**Settings → Advanced → Source mode** muestra dónde está la copia. Está en la carpeta `source`, junto a `desktop-settings.json` (consulta [Encontrar tus datos y ajustes](#find-your-data-and-settings)). No forma parte de tu carpeta de datos, así que una copia de seguridad no la incluye.

<a id="if-a-build-fails"></a>

### Si falla una compilación

La app dice qué falló y ejecuta su versión integrada. El modo de código fuente sigue activado y no se borra nada de la copia. Lo mismo ocurre cuando una copia modificada se detiene justo después de arrancar.

- Pídele a Professor Mari que repare el cambio. Puede leer qué falló y sigue teniendo acceso a la copia.
- O deshaz el cambio en la copia y haz clic en **Build again**.

La app rechaza un cambio que guardaría tus datos de una forma que su versión integrada no puede leer. Marinara sigue funcionando entonces como antes.

### Cuando se actualiza la app

La app se actualiza como siempre, y los cambios de tu copia se aplican a la versión nueva. Si el modo de código fuente está activado, después de la actualización ocurre lo siguiente:

1. Marinara arranca con su versión integrada, para que puedas seguir usándolo de inmediato.
2. La app descarga el código fuente de la versión nueva y aplica los cambios sobre él. Una ventana de progreso muestra cuánto ha avanzado. **Cancel** lo detiene por ahora.
3. Cuando la copia nueva está compilada, Marinara se reinicia, lo que corta la respuesta que esté escribiendo. Después se ejecuta desde la copia nueva, y la app borra la antigua.

Esto descarga unos 150 MB y las bibliotecas nuevas de esta versión. Necesita 2 GB de espacio libre. Si no tienes conexión a internet o haces clic en **Cancel**, la app conserva tu copia antigua y vuelve a intentarlo la próxima vez que arranca.

Si el modo de código fuente está desactivado, la app no descarga nada después de una actualización. Tus cambios se aplican cuando vuelves a activar el modo de código fuente.

### Si un cambio entra en conflicto con la versión nueva

Una versión nueva puede tener otro texto en las mismas líneas que tú o Professor Mari cambiaron. La app muestra entonces los nombres de esos archivos, hasta diez, y no aplica ninguno de tus cambios. `logs/server.log`, en la carpeta de datos, muestra los nombres de todos ellos. Marinara ejecuta su versión integrada, el modo de código fuente queda desactivado y tu copia antigua se conserva tal como estaba.

1. Haz clic en **Accept** en ese mensaje para continuar sin los cambios de esos archivos. Todos los demás cambios se aplican. Para hacerlo más tarde, vuelve a activar el modo de código fuente. La app muestra los mismos archivos antes de que aceptes.
2. Cuando Marinara se ejecute desde la copia nueva, pídele a Professor Mari que vuelva a hacer los cambios que faltan. Los encuentra en la carpeta `left-out-changes` de la copia nueva, junto a los archivos tal como estaban antes del cambio. **Settings → Advanced → Source mode** muestra dónde está esa carpeta.
3. Borra la carpeta `left-out-changes` cuando ya no la necesites.

La app también conserva la copia antigua con todos sus cambios en la carpeta `source`, junto a `desktop-settings.json`. La carpeta lleva el número de la versión antigua en su nombre. Puedes borrarla, junto con la carpeta del mismo nombre que termina en `.tools`.

Un cambio también puede aplicarse sin conflictos pero no funcionar con la versión nueva, de modo que la copia nueva no se compile o no arranque al principio. En ese caso, la app también conserva la copia antigua. Consulta [Si falla una compilación](#if-a-build-fails).

### Desactivar el modo de código fuente

1. Desactiva **Run Marinara Engine from its source** en **Settings → Advanced → Source mode**.
2. Haz clic en **Accept**. Marinara se reinicia y ejecuta su versión integrada.

La copia se queda en el disco con sus cambios, y la app vuelve a usarla cuando activas el modo de código fuente. Para liberar el espacio, desactiva el modo de código fuente y después borra la carpeta `source`.

## Qué cambia respecto a ejecutar desde el código fuente

- **Professor Mari** no puede leer ni cambiar archivos del programa, ejecutar comandos de shell ni instalar bibliotecas. La app no tiene archivos del programa que ella pueda cambiar hasta que actives el [modo de código fuente](#let-professor-mari-change-marinaras-own-code). Sigue creando y editando personajes, personas, lorebooks (libros de trasfondo) y presets (ajustes guardados).
- **Claude (Subscription)** tiene un botón **Sign in** (Iniciar sesión) mientras Claude Code, el programa que hay detrás, no tiene la sesión iniciada. El botón solo aparece en la ventana de la app, no en un navegador.
- **Claude Code** no forma parte de la app. Marinara usa el de tu computadora si es lo bastante reciente. Si no, descarga su propia copia la primera vez que pruebas o usas la cuenta. Consulta [Cuándo Marinara descarga Claude Code](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **En una Mac con procesador Intel**, no funcionan los modelos locales pequeños para Memory recall (recuperación de memoria), la conversión de voz a texto, las voces y el lector de estado de ánimo de los avatares. Para las tres primeras funciones, puedes usar la cuenta de un servicio.
- **Speech-to-text** (Voz a texto), el botón del micrófono en los campos de texto del chat, no funciona en la ventana de la app. Elige **Open in browser** en el menú del icono de la bandeja y dicta allí, en un navegador que lo admita, como Chrome o Safari. En una Mac, la app no puede usar el micrófono en absoluto.
- **El corrector ortográfico** usa en Windows y Linux el idioma de tu sistema y funciona sin conexión a internet en inglés, francés, alemán, hindi, coreano, polaco, portugués, ruso y español. Para cualquier otro idioma, en Linux no hay corrector ortográfico, y Windows usa el suyo si tiene ese idioma instalado. macOS usa su propio corrector ortográfico.
- **Haz clic derecho** en una palabra subrayada para elegir una sugerencia o **Add to dictionary** (Añadir al diccionario). En macOS y Windows, **Add to dictionary** también guarda la palabra en el diccionario del sistema, que usan otros programas. En cualquier campo de texto, un clic derecho ofrece **Cut** (Cortar), **Copy** y **Paste** (Pegar).
- **Las actualizaciones** vienen de la propia app. **Settings** tiene **Release channel** (Canal de versiones), pero no **Apply update** (Aplicar actualización). Consulta [Cambiar a un canal de prelanzamiento](#switch-to-a-pre-release-channel).

## Desinstalar la app

- **Windows:** desinstala **Marinara Engine** en **Installed apps** (Aplicaciones instaladas).
- **macOS:** sal de la app y luego bórrala de la carpeta Aplicaciones.
- **Linux, archivo `.deb`:** ejecuta `sudo apt-get remove marinara-engine-desktop`.
- **Linux, AppImage:** sal de la app y luego borra el archivo.

Tus datos se quedan en la computadora, así que una instalación posterior los vuelve a encontrar. Para borrarlos también, borra la carpeta `Marinara Engine` que contiene la carpeta de datos (consulta [Encontrar tus datos y ajustes](#find-your-data-and-settings)). Si moviste la carpeta de datos, borra también esa. Antes de hacerlo, busca `FILE_STORAGE_DIR` en el archivo `.env` de la carpeta de datos, y en las variables de entorno de tu computadora si alguna vez lo configuraste ahí. El valor del entorno [tiene prioridad](../CONFIGURATION.md#edit-the-env-file). Si nombra una carpeta en otro lugar, tus personajes y chats están en esa carpeta, así que bórrala también.

> **Advertencia:** borrar estas carpetas borra tus personajes y chats. Antes, [descarga una copia de seguridad](../data/backup-and-restore.md#download-backup).

En una Mac también se queda la carpeta `~/Library/Caches/marinara-engine-desktop-updater`. Contiene la última actualización descargada, y puedes borrarla.

## Si algo sale mal

Consulta [Problemas de la app de escritorio](../TROUBLESHOOTING.md#desktop-app-problems).

## Guías relacionadas

- [Instalación de Marinara Engine](../INSTALLATION.md)
- [Actualizar Marinara Engine](../UPGRADING.md)
- [Acceso remoto: inicio de sesión y lista de IP permitidas](../REMOTE_ACCESS.md)
- [Dónde guarda Marinara tus datos](../data/where-data-is-stored.md)
