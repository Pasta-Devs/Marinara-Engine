# Guía de instalación de la app para iPhone y iPad

La app de Marinara Engine para iPhone y iPad ejecuta Marinara en el dispositivo por sí sola. No necesita una computadora. También puede abrir un Marinara que se ejecuta en otro dispositivo, como tu computadora.

La app está en pruebas y llegará a la App Store cuando Apple la apruebe. Para ver cómo usar Marinara hasta entonces, consulta [Instalación de Marinara Engine](../INSTALLATION.md).

Cuando esta guía dice iPhone, se refiere también al iPad. La propia app dice "phone" (teléfono) en los dos.

## Antes de empezar

- Para instalar la app, necesitas iOS 16 o iPadOS 16, o una versión más reciente.
- Para ejecutar Marinara en el propio iPhone, necesitas iOS 17.4 o iPadOS 17.4, o una versión más reciente.

Con una versión más antigua, la app aún puede abrir un Marinara en otro dispositivo.

## Abrir la app por primera vez

1. Abre **Marinara Engine**.
2. En **Are you 18 or older?** (¿Tienes 18 años o más?), toca **Yes** (Sí). Si tocas **No**, la app no sigue adelante. Vuelve a preguntar la próxima vez que la abras.
3. Lee los puntos principales de los términos de uso y toca **Accept** (Aceptar).

La app pregunta tu edad una sola vez. Si los términos cambian más adelante, es posible que te los muestre otra vez.

En algunos lugares, es iOS quien te pide compartir tu rango de edad con la app. La app solo recuerda que eres mayor de edad, no el rango. Si no lo compartes, la app hace su propia pregunta.

## Iniciar Marinara en tu iPhone

1. Toca **Start Marinara Engine** (Iniciar Marinara Engine).
2. Espera hasta que se abra la pantalla de inicio.
3. Añade una cuenta de un servicio de IA. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

La próxima vez que abras la app, iniciará Marinara por sí sola.

Tus chats y personajes se guardan en el iPhone. Solo la app puede abrir este Marinara. Safari, otra app u otro dispositivo no pueden.

Si no funcionó:

- **No hay ningún botón Start Marinara Engine.** Tu iOS es demasiado antiguo. Actualízalo en los ajustes del iPhone, en **General → Software Update** (General → Actualización de software), y luego vuelve a abrir Marinara Engine.
- **This is taking longer than usual.** (Esto está tardando más de lo habitual.) Sigue esperando, o toca **Try again** (Intentar de nuevo).

Para otros mensajes, consulta [Problemas de la app para iPhone y iPad](../TROUBLESHOOTING.md#iphone-and-ipad-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Conectarse a Marinara en otro dispositivo

Antes de empezar, comprueba que el otro dispositivo deja entrar a tu iPhone y tiene un inicio de sesión. Consulta [Acceso remoto](../REMOTE_ACCESS.md#option-1-login-recommended). Los dos dispositivos deben estar en la misma red, a menos que uses [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. En la pantalla inicial de la app, toca **Click here to connect to it** (Haz clic aquí para conectarte a él). Se abre el cuadro **Connect to your Engine** (Conéctate a tu Engine).
2. Escribe la dirección del otro dispositivo, como `192.168.1.50:7860`.
   O toca **Scan** (Escanear) y apunta el iPhone al código QR de **Settings → Advanced → Access** (Configuración → Avanzado → Acceso) en el otro dispositivo. En ese caso, la app se conecta sola.
3. Toca **Connect** (Conectar).
4. La primera vez, iOS pregunta si la app puede acceder a dispositivos de tu red local. Permítelo.
5. Inicia sesión cuando la app te lo pida.

Una dirección con `http://` tiene que ser una dirección IP, un nombre sin puntos o un nombre que termine en `.local`. Cualquier otra dirección necesita `https://`.

Un [proxy de inicio de sesión](../REMOTE_ACCESS.md#login-proxies-forward-auth) delante de Marinara puede mostrar su propia página de inicio de sesión en la app, pero la página de inicio de sesión de Google no se abre ahí.

Si no funcionó:

- **This phone does not let the app reach your network.** (Este teléfono no deja que la app acceda a tu red.) En los ajustes del iPhone, abre **Privacy & Security → Local Network** (Privacidad y seguridad → Red local) y activa Marinara Engine. Luego toca **Try again** (Intentar de nuevo) en la app. Marinara en el propio iPhone necesita el mismo permiso para usar un modelo de tu red doméstica.
- **This phone keeps the app off the camera.** (Este teléfono no deja que la app use la cámara.) Toca **Open the app's settings** (Abrir los ajustes de la app) y activa la cámara, o escribe la dirección. La app solo pide permiso para usar la cámara cuando tocas **Scan**.

<a id="switch-between-your-iphone-and-another-device"></a>

### Cambiar entre tu iPhone y otro dispositivo

La app abre el último Marinara que usaste. Para cambiar, ve a **Settings → Advanced → Engine in this app** (Configuración → Avanzado → Engine en esta app). Toca **Connect to another device** (Conectar a otro dispositivo) si Marinara se ejecuta en tu iPhone, o **Switch Engine** (Cambiar de Engine) si se ejecuta en otro dispositivo. También puedes mantener pulsado el icono de la app y tocar **Change server** (Cambiar de servidor).

Los chats de tu iPhone se quedan allí mientras usas otro dispositivo. Los dos no comparten sus chats.

## Qué funciona de otra forma en un iPhone

Algunas cosas no funcionan cuando Marinara se ejecuta en el propio iPhone.

| No disponible en un iPhone | Qué puedes hacer |
| --- | --- |
| El Built-in model (modelo integrado), la conversión local de voz a texto y las voces integradas | Usa la cuenta de un servicio. |
| Las suscripciones de Claude, ChatGPT y Grok | Usa una API key (clave de API). Las suscripciones necesitan un programa en una computadora. |
| Los agentes sin versión para teléfonos, como Calls, Noodle y Slurp | Mira en **Agent organizer** (Organizador de agentes). Ahí llevan la etiqueta **No phone version yet** (Todavía sin versión para teléfonos). |
| Descargar tarjetas de personaje y lorebooks dentro de Marinara | Descarga el archivo en Safari y luego [impórtalo](../characters/import-export.md#importing-a-character). |
| Crear sprites (imágenes del personaje), quitar fondos y editar imágenes | Hazlo en una computadora. |
| Importar una carpeta entera de SillyTavern | Importa los personajes, chats, presets (ajustes guardados) y lorebooks (libros de trasfondo) uno por uno. |
| El trabajo de Professor Mari con archivos del programa | No hay alternativa. Ella sigue creando y editando personajes, personas, lorebooks y presets. |
| Las extensiones de otras personas | Usa un Marinara en una computadora. Las que Professor Mari escribe para ti en el iPhone sí se ejecutan. |
| El multijugador, la búsqueda de GIF, las ventanas separadas y el archivo `.env` con los ajustes del servidor | Usa un Marinara en una computadora. |

Las herramientas personalizadas que ejecutan un script funcionan en el iPhone, pero al principio están desactivadas. Activa **Run custom script tools** (Ejecutar herramientas de script personalizadas) en **Settings → Advanced → Custom script tools** (Configuración → Avanzado → Herramientas de script personalizadas).

Cuando la app muestra un Marinara de otro dispositivo, ese dispositivo hace el trabajo. Entonces solo faltan las ventanas separadas.

Cuando Marinara se ejecuta en el propio iPhone, puedes desactivar dos descargas en segundo plano en **Settings → Advanced → Background requests** (Configuración → Avanzado → Solicitudes en segundo plano). **Marinara notices** (Avisos de Marinara) es la descarga, cada hora, de [advertencias de los mantenedores](../CONFIGURATION.md#marinara-notices), por ejemplo sobre un problema de seguridad. **Background model list refresh** (Actualización de las listas de modelos en segundo plano) es la descarga diaria de [las listas de modelos de tus servicios en línea](../CONFIGURATION.md#background-model-list-refresh). Después de activar o desactivar la segunda, cierra la app y vuelve a abrirla.

Cuando Marinara se ejecuta en el propio iPhone, pregunta una vez por cada servicio de IA antes de que tus chats vayan allí. La pregunta es, por ejemplo, **Send your chats to …?** (¿Enviar tus chats a …?) con el nombre del servicio. Toca **Allow** (Permitir) para aceptar. Si tocas **Not now** (Ahora no), no se envía nada allí. Para cambiar tu respuesta, abre **Connections** (Conexiones), toca **⋯** en la cuenta, elige **Edit account** (Editar cuenta) y mira en **What this phone sends** (Lo que envía este teléfono). No hay pregunta para un modelo en la red de tu casa. Google Translate y DeepL reciben la misma pregunta cuando traduces un mensaje con ellos por primera vez. Esa respuesta se cambia en **Chat settings** (Ajustes del chat), en **Translation** (Traducción). Con otros servicios que configuras tú, como el [espejo de Discord](../integrations/discord-mirror.md) o el webhook de una herramienta personalizada, no aparece ninguna pregunta.

### Escuchar música de YouTube

Cuando Marinara se ejecuta en el propio iPhone, YouTube solo suena mientras ves su reproductor. El reproductor se abre debajo de la barra superior con la primera canción. Se pausa cuando algo lo tapa, cuando sales de la app o cuando tocas **Pause and hide video** (Pausar y ocultar el video), y sigue cuando vuelves a verlo. Usa los botones de volumen del iPhone, porque el reproductor no tiene control de volumen.

Las cookies de YouTube no se guardan en el iPhone. Desaparecen cuando detienes la música, eliges otra fuente de música o cierras la app. YouTube necesita una API key gratuita. Consulta [Configurar YouTube](../media/music.md#set-up-youtube).

### Cambiar el icono de la app

Este ajuste necesita iOS 16.4 o iPadOS 16.4, o una versión más reciente. Abre **Settings → Appearance → App style** y elige uno en **App icon** (Icono de la app). La pantalla de inicio lo muestra al instante, y iOS te avisa del cambio con un mensaje. Consulta [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### Salir de la app durante una respuesta

Puedes usar otra app o bloquear el iPhone mientras Marinara escribe una respuesta. Cuánto tiempo puede seguir depende de iOS:

- **iOS 26 y versiones más recientes:** Marinara sigue mientras iOS lo permita. Mientras tanto, iOS muestra una actividad en vivo con el título "Finishing what you started" (Terminando lo que empezaste), y ahí puedes detenerla. Si **Background App Refresh** (Actualización en segundo plano) está desactivada en los ajustes del iPhone, tienes alrededor de medio minuto.
- **Versiones anteriores:** alrededor de medio minuto.

Si iOS o tú la detienen, la respuesta también se detiene. Lo que ya estaba guardado se conserva. Cuando vuelves, puede que todavía llegue el resto, o Marinara dice que la respuesta se cortó y ofrece **Retry** (Reintentar).

Para recibir una notificación cuando la respuesta esté lista:

1. Abre **Settings → General → Notifications**.
2. En **System notifications** (Notificaciones del sistema), activa **Generation completions** (Generaciones terminadas) en la columna **This app** (Esta app). iOS pregunta si la app puede enviarte notificaciones.
3. Toca **Allow** (Permitir).

La notificación dice quién escribió y "Open Marinara to read it." (Abre Marinara para leerlo). Tócala para abrir la app. Si no permitiste las notificaciones, todavía puedes permitirlas para Marinara Engine en los ajustes del iPhone, en **Notifications** (Notificaciones).

Cuando la app muestra un Marinara de otro dispositivo, ese dispositivo termina la respuesta haga lo que haga el iPhone. Solo recibes esta notificación si la respuesta está lista en los primeros segundos después de salir de la app. Para respuestas más largas, usa las [notificaciones push](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

<a id="update-the-app"></a>

## Actualizar la app

La app no busca versiones nuevas por sí sola. Cuando esté en la App Store, las actualizaciones llegarán de ahí. Para ver la versión que tienes, abre **Settings → Advanced → App version** (Configuración → Avanzado → Versión de la app).

> **Advertencia:** no quites la app para actualizarla. iOS borra tus chats y personajes junto con la app.

Si la app muestra un Marinara de otro dispositivo, actualiza Marinara también allí. Consulta [Actualizar Marinara Engine](../UPGRADING.md).

<a id="try-a-pre-release-version"></a>

## Probar una versión de prelanzamiento

Un canal de versiones es la versión de Marinara que ejecuta la app. La app de la App Store, cuando Apple la apruebe, sigue **Latest Stable**. En el iPhone, los demás canales llegan como builds de TestFlight, porque una app de la App Store no puede descargar una versión nueva de sí misma. TestFlight es la app de Apple para probar apps antes de que estén en la App Store.

| Canal | Qué es | Unirse |
| --- | --- | --- |
| **Staging/UAT** | La próxima versión, mientras se prueba | [Staging/UAT en TestFlight](https://testflight.apple.com/join/j5NWcw7e) |
| **ui/kolacheee** | Una versión con otra disposición y otro diseño. Recibe los cambios de **Staging/UAT** cada día, además de cambios propios. | [ui/kolacheee en TestFlight](https://testflight.apple.com/join/dQFpkG5g) |

1. Instala **TestFlight** desde la App Store.
2. Abre en tu iPhone el enlace del canal que quieras y toca **Accept** (Aceptar).
3. Toca **Install** (Instalar) en TestFlight. El build de TestFlight reemplaza la app que tienes y tus datos se conservan.

Únete a un solo canal. Con dos, TestFlight instala el build que sea más nuevo. Para ver qué canal usas, abre **Settings → Advanced → App Version** (Configuración → Avanzado → Servidor y actualizaciones) y busca **Release Channel** (Canal de versiones). Para volver a **Latest Stable**, instala Marinara Engine desde la App Store cuando esté allí.

> **Advertencia:** Un canal puede guardar tus datos en un formato de almacenamiento más nuevo que la versión de la App Store no puede abrir. [Guarda una copia de tus datos](#keep-a-copy-of-your-data) antes de unirte.

<a id="keep-a-copy-of-your-data"></a>

## Guardar una copia de tus datos

Tus datos están en el almacenamiento propio de la app. La app Archivos no lo muestra, y iOS lo borra cuando eliminas la app. Las copias de seguridad automáticas están en el mismo almacenamiento, así que se borran con él.

La copia de seguridad que hace el propio iPhone, en iCloud o en una computadora, incluye tus datos. Para guardar una copia que puedas abrir y mover tú:

1. Abre **Settings → Data → Backup & restore** (Configuración → Datos → Copia de seguridad y restauración).
2. Toca **Download backup** (Descargar copia de seguridad). Cuando el archivo ZIP está listo, iOS pregunta dónde guardarlo.
3. Elige una carpeta en Archivos, por ejemplo en iCloud Drive, y guarda el archivo. Si cancelas, no se guarda nada.

> **Advertencia:** una copia de seguridad contiene todos tus chats y todos tus personajes. No la compartas nunca.

La copia de seguridad también contiene tus API keys, pero cifradas y sin la clave que las desbloquea. Después de importarla, vuelve a escribir tus API keys.

### Pasar a un iPhone nuevo

La transferencia de un iPhone a otro y una copia de seguridad de todo el iPhone también se llevan tus datos. Haz antes una copia de seguridad con **Download backup**, y conserva el iPhone antiguo hasta que veas tus chats en el nuevo. En el iPhone nuevo puede que tengas que ocuparte de dos cosas:

- **API keys.** Pasan con la transferencia de un iPhone a otro y con una copia de seguridad cifrada en una computadora. Una copia de seguridad de iCloud solo las devuelve al iPhone en el que se hizo. En otro, Marinara muestra **Some API keys are needed again** (Algunas API keys se necesitan de nuevo) con los nombres de las cuentas.
- **Agentes.** **Agent organizer** (Organizador de agentes) muestra "Not downloaded on this device. Get it again to use it." (No está descargado en este dispositivo. Vuelve a obtenerlo para usarlo). Descárgalos otra vez. Sus datos siguen ahí.

<a id="move-your-data-over-from-another-marinara"></a>

## Pasar tus datos desde otro Marinara

Pasas tus datos a la app mediante un archivo de copia de seguridad. El otro Marinara conserva sus datos, así que no se pierde nada si tienes que volver a empezar.

Si quieres seguir usando el Marinara de tu computadora o servidor doméstico, no tienes que pasar nada. [Conecta la app a él](#connect-to-marinara-on-another-device) y verás los mismos chats en los dos. Esto también vale si hasta ahora usabas Marinara en Safari o desde un icono de la pantalla de inicio: tus chats están en el dispositivo que ejecuta Marinara.

Antes de empezar, libera espacio en el iPhone. La importación necesita más espacio que la propia copia de seguridad.

1. En el dispositivo que ejecuta Marinara, espera hasta que haya terminado sus respuestas e imágenes. Luego abre **Settings → Data → Backup & restore** y haz clic en **Download backup**. Obtienes un archivo llamado `marinara-backup-` y la fecha. En cualquier otro dispositivo, Marinara pide antes el secreto de administrador. Consulta [Copia de seguridad y restauración de Marinara](../data/backup-and-restore.md).
2. Pon el archivo donde la app Archivos de tu iPhone lo muestre, por ejemplo en iCloud Drive.
3. Abre la app y toca **Start Marinara Engine**. Ve a **Settings → Data → Backup & restore**, toca **Import profile (JSON/ZIP)** (Importar perfil: JSON/ZIP) y elige el archivo. La app enumera lo que encontró. Toca **Import** (Importar) y espera a que aparezca **Profile import complete with warnings** (Importación del perfil completada con advertencias). Las advertencias indican qué se importó pero está desactivado.
4. Vuelve a escribir tus API keys, activa lo que quieras usar e instala de nuevo tus agentes.
5. Antes de borrar el otro Marinara, comprueba que se importó todo. Revisa tus chats e imágenes. Luego abre la copia de seguridad en la computadora y lee el `RESTORE.txt` que contiene. Si Marinara no pudo leer un archivo o una carpeta, la nota termina con una advertencia que lo nombra, y esa parte no se importó. Cuando no falte nada, borra la copia de seguridad o muévela a un lugar seguro. Puede contener tus API keys guardadas y el archivo que las desbloquea.

Si no funcionó:

- **La app dice que falta un archivo de recursos en el ZIP.** Toca **Cancel** (Cancelar) y haz una copia de seguridad nueva. Si la app vuelve a nombrar el mismo archivo, el otro Marinara no puede leerlo. Importa de todas formas. Todo lo demás se importa.
- **`Import failed: ENOSPC: no space left on device`.** El iPhone está lleno. Libera espacio y vuelve a importar.
- **El archivo JSON es demasiado grande.** Elegiste un archivo de **Export profile** (Exportar perfil). Usa **Download backup** en su lugar.

### Qué se importa

- Los personajes, las personas y los grupos.
- Todos los chats con sus mensajes, swipes (respuestas alternativas) y ramas, y sus resúmenes y memorias.
- Los lorebooks, los presets, los perfiles de ajustes, los scripts de regex, los agentes y las partidas.
- Las galerías, los fondos, los sprites, los avatares, las fuentes, los emojis, los stickers, los sonidos y las fuentes de conocimiento.
- Tus ajustes, salvo los pocos que pertenecen a una sola instalación, como las notificaciones push y la dirección de tu servidor de voz. Consulta [la lista](../data/backup-and-restore.md#enter-your-keys-again).

### Qué se importa desactivado

Un archivo puede venir de otra persona, así que toda importación desactiva esto. Revísalo y luego activa lo que quieras.

- Tus cuentas en **Connections** (Conexiones). Cada cuenta sigue desactivada hasta que la abras, la revises y la guardes, y ninguna es la predeterminada.
- Las herramientas personalizadas que ejecutan un script o llaman a un webhook. Una herramienta que ejecuta un script también necesita **Run custom script tools** en **Settings → Advanced → Custom script tools**. Consulta [Script](../extending/custom-tools.md#script).
- Las instrucciones de Professor Mari.
- Las extensiones. No puedes activarlas mientras Marinara se ejecuta en el iPhone, aunque las haya escrito Professor Mari para ti. Marinara trata cada extensión importada como si fuera de otra persona.
- El tema que usabas.

### Qué no se importa

- Las API keys, los valores de los encabezados propios de una cuenta, las direcciones de webhooks y las claves de los agentes.
- El vínculo entre una rama y el chat del que salió. Las ramas están ahí, con sus nombres.
- Los agentes instalados. La mayoría de sus datos se importa, y vuelve a estar disponible cuando instalas el agente. Los datos de Slurp no se importan.
- Los modelos que descargaste, las copias de seguridad antiguas y los registros.

<a id="report-a-problem"></a>

## Informar de un problema

La app tiene un formulario para errores. No necesitas una cuenta de GitHub ni de Discord para usarlo.

1. Abre **Settings** (Configuración) y toca **Report a problem** (Informar de un problema) al final. En la pantalla de inicio también está en los marcadores, junto a **FAQ**.
2. Elige el tipo de problema y escribe qué pasó. No incluyas contraseñas, claves ni datos personales. No puedes enviar imágenes, así que describe lo que muestran.
3. En **Offensive AI reply** (Respuesta ofensiva de la IA), también puedes pegar la respuesta. La app rellena el servicio de IA y el modelo del chat abierto.
4. En **Phone system** (Sistema del teléfono), la app pone iOS sin su versión. Añade la versión si la sabes.
5. Toca **Check before sending** (Revisar antes de enviar). La app muestra todo lo que contiene el informe. Para cambiar o quitar algo, toca **Go back** (Volver).
6. Toca **Send** (Enviar).

Si no funcionó, la app te dice por qué y conserva lo que escribiste. Toca **Try again** (Intentar de nuevo).

El informe llega al equipo de Marinara en Discord y se elimina después de 90 días. Nadie puede responderte, porque no contiene datos de contacto. Si quieres una respuesta, escribe a marinara_spaghetti@proton.me.

Como con cualquier sitio web que abres, la solicitud también muestra tu dirección de internet. Cuando la app muestra un Marinara de otro dispositivo, también muestra la dirección de ese Marinara.

## Guías relacionadas

- [Instalación de Marinara Engine](../INSTALLATION.md)
- [Actualizar Marinara Engine](../UPGRADING.md)
- [Copia de seguridad y restauración de Marinara](../data/backup-and-restore.md)
- [Acceso remoto: inicio de sesión y lista de IP permitidas](../REMOTE_ACCESS.md)
