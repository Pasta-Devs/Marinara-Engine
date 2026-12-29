# Guía de instalación de la app de Android

La app de Android de Marinara Engine ejecuta Marinara en tu teléfono o tableta por sí sola. No necesita una computadora ni Termux. También puede abrir un Marinara que se ejecuta en otro dispositivo, como tu computadora.

<a id="before-you-start"></a>

## Antes de empezar

- Necesitas Android 8 o una versión más reciente.
- Para ejecutar Marinara en el propio teléfono, también necesitas la versión 124 o una más reciente de **Android System WebView**, la parte de Android que muestra páginas web dentro de las apps. Google Play la actualiza. En algunos teléfonos, Chrome hace ese trabajo, y la app indica cuál de los dos debes actualizar.

Con una versión más antigua, la app aún puede abrir un Marinara en otro dispositivo.

<a id="install-the-app"></a>

## Instalar la app

1. En tu teléfono, toca [Descargar la app de Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). El archivo es `marinara-engine-android-app.apk`. Un APK es un archivo de instalación de app de Android.
2. Abre el archivo descargado y deja que Android instale la app.
3. Abre **Marinara Engine**.
4. Debajo de **Are you 18 or older?** (¿Tienes 18 años o más?), toca **Yes** (Sí). **No** cierra la app.
5. Lee los puntos principales de los términos de uso y toca **Accept** (Aceptar).

La app pregunta tu edad una sola vez. Si los términos cambian más adelante, es posible que te los muestre otra vez.

> **Nota:** `marinara-engine-android.apk`, sin `-app` en el nombre, es el APK para Termux. Es la forma anterior de ejecutar Marinara en Android, y es una app distinta. Consulta la [guía de Termux](android-termux.md).

## Iniciar Marinara en tu teléfono

1. Toca **Start Marinara Engine** (Iniciar Marinara Engine).
2. Espera hasta que se abra la pantalla de inicio.
3. Añade una cuenta de un servicio de IA. Consulta [Conectarse a un proveedor de IA](../connections/connecting-to-a-provider.md).

La próxima vez que abras la app, iniciará Marinara por sí sola.

Tus chats y personajes se guardan en el teléfono. Solo la app puede abrir este Marinara. Un navegador u otro dispositivo no puede.

Si no funcionó:

- **No hay ningún botón Start Marinara Engine.** Android System WebView o Chrome es demasiado antiguo. Actualiza en Google Play la app que indica la pantalla y luego vuelve a abrir Marinara Engine.
- **This is taking longer than usual.** (Esto está tardando más de lo habitual.) Sigue esperando, o toca **Try again** (Intentar de nuevo).

Para otros mensajes, consulta [Problemas de la app de Android](../TROUBLESHOOTING.md#android-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Conectarse a Marinara en otro dispositivo

Antes de empezar, comprueba que el otro dispositivo deja entrar a tu teléfono y tiene un inicio de sesión. Consulta [Acceso remoto](../REMOTE_ACCESS.md#option-1-login-recommended). Los dos dispositivos deben estar en la misma red, a menos que uses [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. En la pantalla inicial de la app, toca **Click here to connect to it** (Haz clic aquí para conectarte a él). Se abre el cuadro **Connect to your Engine** (Conéctate a tu Engine).
2. Escribe la dirección del otro dispositivo, como `192.168.1.50:7860`.
   O toca **Scan** (Escanear) y apunta el teléfono al código QR de **Settings → Advanced → Access** (Configuración → Avanzado → Acceso) en el otro dispositivo. En ese caso, la app se conecta sola.
3. Toca **Connect** (Conectar).
4. Inicia sesión cuando Marinara te lo pida.

Un [proxy de inicio de sesión](../REMOTE_ACCESS.md#login-proxies-forward-auth) delante de Marinara puede mostrar su propia página de inicio de sesión en la app, pero la página de inicio de sesión de Google no se abre ahí.

La app pide permiso para usar la cámara cuando tocas **Scan**. En Android 17 y versiones más recientes, Android también pregunta por **Nearby devices** (Dispositivos cercanos) la primera vez. Concede el permiso, porque sin él la app no puede acceder a tu red.

<a id="switch-between-your-phone-and-another-device"></a>

### Cambiar entre tu teléfono y otro dispositivo

La app abre el último Marinara que usaste. Para cambiar, ve a **Settings → Advanced → Engine in this app** (Configuración → Avanzado → Engine en esta app). Toca **Connect to another device** (Conectar a otro dispositivo) si Marinara se ejecuta en tu teléfono, o **Switch Engine** (Cambiar de Engine) si se ejecuta en otro dispositivo. También puedes mantener pulsado el icono de la app y tocar **Change server** (Cambiar de servidor).

## Qué funciona de otra forma en un teléfono

Algunas cosas no funcionan cuando Marinara se ejecuta en el propio teléfono.

| No disponible en un teléfono | Qué puedes hacer |
| --- | --- |
| El Built-in model (modelo integrado), la conversión local de voz a texto y las voces integradas | Usa la cuenta de un servicio. |
| Las suscripciones de Claude, ChatGPT y Grok | Usa una API key (clave de API). Las suscripciones necesitan un programa en una computadora. |
| Los agentes sin versión para teléfonos, como Calls, Noodle y Slurp | Mira en **Agent organizer** (Organizador de agentes). Ahí llevan la etiqueta **No phone version yet** (Todavía sin versión para teléfonos). |
| Descargar tarjetas de personaje y lorebooks dentro de Marinara | Descarga el archivo en tu navegador y luego [impórtalo](../characters/import-export.md#importing-a-character). |
| Crear sprites (imágenes del personaje), quitar fondos y editar imágenes | Hazlo en una computadora. |
| Importar una carpeta entera de SillyTavern | Importa los personajes, chats, presets (ajustes guardados) y lorebooks (libros de trasfondo) uno por uno. |
| El trabajo de Professor Mari con archivos del programa | No hay alternativa. Ella sigue creando y editando personajes, personas, lorebooks y presets. |
| Las extensiones de otras personas | Usa un Marinara en una computadora. Las que Professor Mari escribe para ti en el teléfono sí se ejecutan. |
| El multijugador, la búsqueda de GIF, las ventanas separadas y el archivo `.env` con los ajustes del servidor | Usa un Marinara en una computadora. |

Las herramientas personalizadas que ejecutan un script funcionan en el teléfono, pero al principio están desactivadas. Activa **Run custom script tools** (Ejecutar herramientas de script personalizadas) en **Settings → Advanced → Custom script tools** (Configuración → Avanzado → Herramientas de script personalizadas).

Cuando la app muestra un Marinara de otro dispositivo, ese dispositivo hace el trabajo. Entonces solo faltan las ventanas separadas.

Cuando Marinara se ejecuta en el propio teléfono, puedes desactivar dos descargas en segundo plano en **Settings → Advanced → Background requests** (Configuración → Avanzado → Solicitudes en segundo plano). **Marinara notices** (Avisos de Marinara) es la descarga, cada hora, de [advertencias de los mantenedores](../CONFIGURATION.md#marinara-notices), por ejemplo sobre un problema de seguridad. **Background model list refresh** (Actualización de las listas de modelos en segundo plano) es la descarga diaria de [las listas de modelos de tus servicios en línea](../CONFIGURATION.md#background-model-list-refresh). Después de activar o desactivar la segunda, cierra la app y vuelve a abrirla.

Cuando Marinara se ejecuta en el propio teléfono, pregunta una vez por cada servicio de IA antes de que tus chats vayan allí. La pregunta es, por ejemplo, **Send your chats to …?** (¿Enviar tus chats a …?) con el nombre del servicio. Toca **Allow** (Permitir) para aceptar. Si tocas **Not now** (Ahora no), no se envía nada allí. Para cambiar tu respuesta, abre **Connections** (Conexiones), toca **⋯** en la cuenta, elige **Edit account** (Editar cuenta) y mira en **What this phone sends** (Lo que envía este teléfono). No hay pregunta para un modelo en tu teléfono o en la red de tu casa. Google Translate y DeepL reciben la misma pregunta cuando traduces un mensaje con ellos por primera vez. Esa respuesta se cambia en **Chat settings** (Ajustes del chat), en **Translation** (Traducción). Con otros servicios que configuras tú, como el [espejo de Discord](../integrations/discord-mirror.md) o el webhook de una herramienta personalizada, no aparece ninguna pregunta.

### Cambiar el icono de la app

Abre **Settings → Appearance → App style** y elige uno en **App icon** (Icono de la app). La pantalla de inicio lo muestra unos segundos después de que salgas de la app. El cambio cierra la app, así que empieza de nuevo la próxima vez que la abras. Consulta [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### Salir de la app durante una respuesta

Puedes usar otra app o bloquear el teléfono mientras Marinara escribe una respuesta. La termina en segundo plano. Mientras lo hace, Android puede mostrar la notificación **Finishing your reply** (Terminando tu respuesta).

Para recibir una notificación cuando la respuesta esté lista:

1. Abre **Settings → General → Notifications**.
2. En **System notifications** (Notificaciones del sistema), activa **Generation completions** (Generaciones terminadas). Android pregunta si la app puede enviarte notificaciones.
3. Toca **Allow** (Permitir).

La notificación dice quién escribió y "Open Marinara to read it." (Abre Marinara para leerlo). Tócala para abrir la app. Si no permitiste las notificaciones, todavía puedes permitirlas para Marinara Engine en los ajustes de Android.

Cuando la app muestra un Marinara de otro dispositivo, solo recibes esta notificación si la respuesta está lista en los primeros segundos después de salir de la app. Para respuestas más largas, usa las [notificaciones push](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

No quites la app de la lista de apps recientes deslizándola, y no toques **Stop** (Detener) en la lista de apps activas de Android. Se perdería la respuesta sin terminar. Una respuesta también puede cortarse si el uso de batería de la app está en **Restricted** (Restringido) en los ajustes de Android.

<a id="update-the-app"></a>

## Actualizar la app

La app no busca versiones nuevas por sí sola. Para ver la versión que tienes, abre **Settings → Advanced → App version** (Configuración → Avanzado → Versión de la app).

Si instalaste la app desde Google Play, Google Play la actualiza. Si instalaste el archivo de GitHub:

1. Toca otra vez [Descargar la app de Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). El enlace siempre da la versión más reciente.
2. Abre el archivo descargado y deja que Android lo instale encima de la app que tienes.

Tus chats y ajustes se conservan.

> **Advertencia:** no quites la app para actualizarla. Android borra tus chats y personajes junto con la app.

Si la app muestra un Marinara de otro dispositivo, actualiza Marinara también allí. Consulta [Actualizar Marinara Engine](../UPGRADING.md).

<a id="switch-to-a-pre-release-channel"></a>

## Cambiar a un canal de prelanzamiento

Un canal de versiones es la versión de Marinara que ejecuta la app. **Latest Stable** viene con la app. Los demás canales, como **Staging/UAT**, son versiones que todavía se están probando: reciben las funciones nuevas primero y pueden tener errores.

Los canales de versiones solo están en la app de GitHub. Una copia de Google Play recibe sus versiones de Google Play y no tiene **Release Channel**.

1. Abre **Settings → Advanced → App Version** (Configuración → Avanzado → Servidor y actualizaciones) y busca **Release Channel** (Canal de versiones).
2. Elige un canal. La línea de abajo dice qué es ese canal.
3. Toca **Switch channel** (Cambiar de canal). La app descarga el canal y muestra cuánto lleva.
4. Toca **Restart now** (Reiniciar ahora). Marinara se reinicia en el canal nuevo.

La descarga necesita conexión a internet y algo de almacenamiento libre. La app comprueba cada descarga antes de usarla. Si un canal se detiene dos veces al iniciarse, la app vuelve a **Latest Stable** y explica por qué en **Release Channel**. Si tus datos ya están en un formato que **Latest Stable** no puede abrir, la app se queda en el canal.

Cuando un canal guarda tus datos en un formato de almacenamiento más nuevo que el de tus datos, la app primero copia tus datos en una copia de seguridad en su almacenamiento privado. Puede que **Latest Stable** de tu app no abra datos en el formato más nuevo. Para tener una copia que puedas restaurar en cualquier lugar, [descarga una copia de seguridad](#keep-a-copy-of-your-data) antes de cambiar.

<a id="update-a-pre-release-channel"></a>

### Actualizar un canal de prelanzamiento

Cuando el canal tiene una versión más nueva, Marinara pregunta al iniciarse. Toca **Download update** (Descargar actualización) y luego **Restart now** cuando esté lista. Con **Later** (Más tarde), Marinara vuelve a preguntar la próxima vez.

Algunas versiones de un canal necesitan una versión más nueva de la propia app. Entonces **Release Channel** dice que primero actualices la app: consulta [Actualizar la app](#update-the-app).

<a id="go-back-to-latest-stable"></a>

### Volver a Latest Stable

Elige **Latest Stable** en **Release Channel**, toca **Switch channel** y luego **Restart now**. Si tus datos están en un formato de almacenamiento más nuevo del que puede abrir la **Latest Stable** de la app, la app no te deja volver. Quédate en el canal hasta que una actualización de la app traiga una **Latest Stable** que lo abra, o restaura una copia de seguridad de antes del cambio.

<a id="keep-a-copy-of-your-data"></a>

## Guardar una copia de tus datos

Tus datos están en el almacenamiento privado de la app, que ninguna otra app puede leer. Android los borra cuando quitas la app o usas **Clear storage** (Borrar almacenamiento). Las copias de seguridad automáticas están en el mismo almacenamiento, así que se borran con él.

1. Abre **Settings → Data → Backup & restore** (Configuración → Datos → Copia de seguridad y restauración).
2. Toca **Download backup** (Descargar copia de seguridad). La app guarda un archivo ZIP en Descargas.
3. Copia el archivo a otro dispositivo.

> **Advertencia:** una copia de seguridad contiene tus API keys guardadas y el archivo que las desbloquea. No la compartas nunca.

### Pasar a un teléfono nuevo

A partir de Android 12, la transferencia de un teléfono a otro que trae Android se lleva tus datos, hasta 2 GB. Si ocupan más, no transfiere nada y no te avisa. La copia de seguridad en la nube de Google nunca contiene tus datos. Haz antes una copia de seguridad, y conserva el teléfono antiguo hasta que veas tus chats en el nuevo.

La dirección de un Marinara en otro dispositivo y su inicio de sesión no se transfieren. Vuelve a conectarte en el teléfono nuevo.

<a id="move-your-data-over-from-termux"></a>

## Pasar tus datos desde Termux

Pasas tus datos de Termux a la app mediante un archivo de copia de seguridad. Las dos apps pueden estar en el teléfono al mismo tiempo, así que no se pierde nada si tienes que volver a empezar.

Antes de empezar, [instala la app](#install-the-app). Libera algo de espacio: la importación necesita más o menos el doble del tamaño de la copia de seguridad, además del propio archivo.

1. Inicia Marinara en Termux y abre `http://127.0.0.1:7860` en Chrome en el mismo teléfono. Si cambiaste `PORT` o `HOST` o configuraste un certificado (`SSL_CERT`), abre en su lugar la dirección que Termux imprime después de `Local browser URL`. Si esa línea no aparece, abre la que sigue a `Starting Marinara Engine on`.
   Si usas el APK para Termux, toca **Open in browser** (Abrir en el navegador) en su lanzador y luego **Retry connection** (Reintentar conexión). No uses la ventana propia del APK, porque no puede guardar la copia de seguridad.
2. Espera hasta que Marinara haya terminado sus respuestas e imágenes. Luego abre **Settings → Data → Backup & restore** y toca **Download backup**. Chrome guarda en Descargas un archivo llamado `marinara-backup-` y la fecha.
3. Abre la app de Android y toca **Start Marinara Engine**. Ve a **Settings → Data → Backup & restore**, toca **Import profile (JSON/ZIP)** (Importar perfil: JSON/ZIP) y elige el archivo. La app enumera lo que encontró. Toca **Import** (Importar) y espera a que aparezca **Profile import complete with warnings** (Importación del perfil completada con advertencias). Las advertencias indican qué se importó pero está desactivado.
4. Vuelve a escribir tus API keys, activa lo que quieras usar e instala de nuevo tus agentes.
5. Antes de quitar Termux, comprueba que se importó todo, porque quitar Termux borra sus datos. Revisa tus chats e imágenes. Luego abre la copia de seguridad en una app de archivos y lee el `RESTORE.txt` que contiene. Si Marinara no pudo leer un archivo o una carpeta, la nota termina con una advertencia que lo nombra, y esa parte no se importó. Cuando no falte nada, borra la copia de seguridad de Descargas o muévela a un lugar seguro. Contiene todos tus chats y tus API keys guardadas.

Si no funcionó:

- **La app dice que falta un archivo de recursos en el ZIP.** Toca **Cancel** (Cancelar) y haz una copia de seguridad nueva. Si la app vuelve a nombrar el mismo archivo, Marinara en Termux no puede leerlo. Importa de todas formas. Todo lo demás se importa.
- **`Import failed: ENOSPC: no space left on device`.** El teléfono está lleno. Tus datos en la app están como antes. Libera espacio y vuelve a importar.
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
- Las extensiones. No puedes activarlas mientras Marinara se ejecuta en el teléfono, aunque las haya escrito Professor Mari para ti. Marinara trata cada extensión importada como si fuera de otra persona.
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
4. Toca **Check before sending** (Revisar antes de enviar). La app muestra todo lo que contiene el informe. Para cambiar o quitar algo, toca **Go back** (Volver).
5. Toca **Send** (Enviar).

Si no funcionó, la app te dice por qué y conserva lo que escribiste. Toca **Try again** (Intentar de nuevo).

El informe llega al equipo de Marinara en Discord y se elimina después de 90 días. Nadie puede responderte, porque no contiene datos de contacto. Si quieres una respuesta, escribe a marinara_spaghetti@proton.me.

Como con cualquier sitio web que abres, la solicitud también muestra tu dirección de internet. Cuando la app muestra un Marinara de otro dispositivo, también muestra la dirección de ese Marinara.

## Guías relacionadas

- [Instalación de Marinara Engine](../INSTALLATION.md)
- [Actualizar Marinara Engine](../UPGRADING.md)
- [Copia de seguridad y restauración de Marinara](../data/backup-and-restore.md)
- [Acceso remoto: inicio de sesión y lista de IP permitidas](../REMOTE_ACCESS.md)
