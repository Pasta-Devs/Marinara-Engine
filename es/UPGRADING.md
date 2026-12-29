# Actualizar Marinara Engine

Actualiza Marinara Engine a una versión más reciente, busca actualizaciones en la app y vuelve atrás si algo se rompe. Tus chats y tu configuración se conservan al actualizar.

## ¿Qué método de actualización es el mío?

| Cómo lo instalaste | Cómo actualizar |
| --- | --- |
| App de escritorio | Haz clic en **Install and restart** (Instalar y reiniciar) cuando la app lo pregunte. Consulta [App de escritorio](#desktop-app). |
| App de Android | Actualízala desde el lugar donde la obtuviste. Consulta [App de Android](#android-app). |
| Docker o Podman | Descarga la imagen nueva y reinicia. Consulta [Docker o Podman](#docker-or-podman). |
| Instalador de Windows o `start.bat` | Cierra Marinara y ábrela de nuevo. Consulta [Windows](#windows). |
| `start.sh` en macOS o Linux | Vuelve a ejecutar `./start.sh`. Consulta [macOS y Linux](#macos-and-linux). |
| Termux en Android | Ejecuta el lanzador o usa el APK para Termux. Consulta [Android (Termux)](#android-termux). |
| App para iPhone o iPad | Cuando esté en la App Store, las actualizaciones llegarán de ahí. Consulta [iPhone y iPad](#iphone-and-ipad). |
| iPhone o iPad en Safari | Actualiza el dispositivo que ejecuta Marinara. Consulta [iPhone y iPad](#iphone-and-ipad). |

Las filas de Windows, `start.sh` y Termux son formas anteriores de ejecutar Marinara, y la versión 3.0 es la última para ellas. Para pasar a una app, consulta [Pasar una instalación existente a una app](#move-an-existing-install-into-an-app).

<a id="back-up-first"></a>

## Haz primero una copia de seguridad

Haz una copia de seguridad antes de cualquier salto grande, y siempre antes de que puedas volver a una versión anterior.

1. Abre **Settings** (Configuración).
2. Ve a la pestaña **Data** (Datos).
3. Busca la sección **Backup & restore** (Copia de seguridad y restauración).
4. Haz clic en **Download backup** (Descargar copia de seguridad).
5. Guarda el archivo `.zip` en un lugar seguro.

El botón muestra **Creating backup…** mientras trabaja. Cuando termina, tu navegador guarda un `.zip` con tus datos. Para restaurar, consulta [Copia de seguridad y restauración de Marinara](data/backup-and-restore.md).

## Actualizar según la plataforma

Elige la sección que coincide con la forma en que instalaste Marinara. Una copia de git es una copia instalada con la herramienta Git, lo que incluye el instalador de Windows y cualquier `git clone`.

<a id="desktop-app"></a>

### App de escritorio

La app busca una versión nueva cuando se inicia.

1. Cuando la app diga que hay una versión nueva disponible, haz clic en **Install and restart**.
2. Espera mientras descarga la versión nueva, detiene Marinara y vuelve a iniciarse.

La instalación con el archivo `.deb` en Linux no puede reemplazarse a sí misma. Ofrece **Open the download page** (Abrir la página de descargas). Para ese caso, para buscar una versión al instante y para desactivar la búsqueda, consulta [Actualizar la app](installation/desktop-app.md#update-the-app).

<a id="android-app"></a>

### App de Android

La app no busca versiones nuevas por sí sola. Obtén las versiones nuevas en el lugar donde obtuviste la app.

- Si instalaste la app desde Google Play, Google Play la actualiza.
- Si instalaste el archivo de GitHub, [descarga la app de Android más reciente](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk) en tu teléfono. Abre el archivo descargado y deja que Android lo instale encima de la app que tienes.

> **Advertencia:** no quites la app primero. Android borra tus chats y personajes junto con ella.

### Windows

El lanzador actualiza Marinara cuando la inicias.

> **Nota:** La versión 3.0 es la última para el instalador de Windows y `start.bat`. Para recibir versiones posteriores, consulta [Pasar una instalación existente a una app](#move-an-existing-install-into-an-app).

1. Cierra Marinara Engine.
2. Ábrela de nuevo desde el acceso directo del escritorio o del menú Inicio, o ejecuta `start.bat`.

El lanzador obtiene el código más reciente, reinstala lo que cambió, recompila y arranca la nueva versión. Si cambiaste el código tú mismo, aparta tus cambios y los vuelve a poner después de la actualización. Si no puede, mantiene tu versión actual e imprime una nota. Copia tus datos antes de actualizar, y omite una actualización que instalaría una versión demasiado antigua para leer tus datos (consulta [Volver a una versión anterior](#downgrading-to-an-older-version)). Esa copia no incluye tus copias de seguridad automáticas (los archivos zip `marinara-automatic-backup` de la carpeta `backups/` dentro de la carpeta de datos). Las demás copias de seguridad de esa carpeta sí se copian.

Para omitir la actualización una vez, ejecuta `start.bat --skip-update`. Para mantener la versión instalada entre inicios, define `AUTO_UPDATE_ENABLED=false` en el `.env` del proyecto. Esto solo desactiva las actualizaciones automáticas. Los comandos manuales y **Settings → Advanced → Server & updates → Check for updates** (Configuración → Avanzado → Servidor y actualizaciones → Comprobar actualizaciones) siguen funcionando.

Si el lanzador dice que Node.js es demasiado antiguo, instala Node.js 24 LTS (Long Term Support, soporte a largo plazo, la versión estable recomendada) y luego vuelve a iniciar Marinara. También puedes descargar el instalador más nuevo desde la página de GitHub Releases y ejecutarlo.

<a id="macos-and-linux"></a>

### macOS y Linux

> **Nota:** La versión 3.0 es la última para `start.sh`. Para recibir versiones posteriores, consulta [Pasar una instalación existente a una app](#move-an-existing-install-into-an-app).

1. Cierra Marinara Engine.
2. Ejecuta el lanzador desde tu carpeta de Marinara.

```bash
./start.sh
```

El lanzador obtiene el código más reciente, reinstala las dependencias que cambiaron, recompila y arranca la nueva versión. Usa `./start.sh --skip-update` para omitirla una vez, o `AUTO_UPDATE_ENABLED=false` en `.env` para desactivar las actualizaciones automáticas. Si Node.js es demasiado antiguo, instala Node.js 24 LTS y vuelve a ejecutar el lanzador.

<a id="docker-or-podman"></a>

### Docker o Podman

Los contenedores se actualizan descargando una imagen nueva, no a través del lanzador. Haz una copia de seguridad y luego ejecuta esto desde la carpeta que contiene tu archivo Compose.

```bash
docker compose pull && docker compose up -d
```

Con Podman, usa `podman compose` en su lugar. Las imágenes de lanzamiento son `ghcr.io/pasta-devs/marinara-engine:X.Y.Z` y `:latest`, más las etiquetas `-lite` correspondientes. Una descarga no toca tus datos en el volumen `marinara-data`. Consulta [Instalación en contenedor](installation/containers.md).

### Android (Termux)

Termux es la app de Android que ejecuta un pequeño sistema Linux para Marinara. Su lanzador actualiza Marinara cada vez que lo ejecutas.

> **Nota:** La versión 3.0 es la última para Termux y el APK de Termux. Para recibir versiones posteriores, consulta [Pasar una instalación existente a una app](#move-an-existing-install-into-an-app).

1. Abre Termux.
2. Ejecuta el lanzador.

```bash
cd Marinara-Engine
./start-termux.sh
```

El lanzador actualiza el código, actualiza Node.js si hace falta, recompila y arranca el servidor. Si una actualización rompe algo y quieres quedarte en tu copia actual, añade `--skip-update`. Para desactivar las actualizaciones automáticas, define `AUTO_UPDATE_ENABLED=false` en el `.env` del proyecto.

Si usas el APK para Termux, [descarga el más reciente](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), `marinara-engine-android.apk`, y ábrelo para que Android actualice la app. Después abre Marinara Engine y toca **Install / Start Marinara** para actualizar e iniciar la copia de Termux. Una actualización nunca te pide credenciales de firma ni un secreto.

<a id="iphone-and-ipad"></a>

### iPhone y iPad

**Con la app para iPhone y iPad:** la app ejecuta Marinara en el propio dispositivo. Está en pruebas y llegará a la App Store cuando Apple la apruebe. Entonces las actualizaciones llegarán de la App Store. Consulta [Actualizar la app](installation/iphone-app.md#update-the-app). Si la app abre un Marinara en otro dispositivo, actualiza también Marinara allí.

> **Advertencia:** no quites la app para actualizarla. iOS borra tus chats y personajes junto con ella.

**Con Safari o un icono de la pantalla de inicio:** Marinara se ejecuta en otro dispositivo. El icono es una PWA, un sitio web guardado en la pantalla de inicio que se abre como una app.

1. Actualiza la computadora, el host de contenedores o el dispositivo Android que ejecuta tu servidor de Marinara. Usa su sección de arriba.
2. Vuelve a cargar la app de la pantalla de inicio o la pestaña de Safari.

Si Safari sigue mostrando una compilación más antigua, reinstala la PWA. Consulta [Borrar y reinstalar la PWA](installation/ios-pwa.md#clearing-and-reinstalling-the-pwa).

<a id="manual-update-git-copy-no-launcher"></a>

### Actualización manual (copia de git, sin lanzador)

Usa esto si ejecutas una copia de git con `pnpm start` en lugar del lanzador. Ejecuta esto desde la carpeta de Marinara.

1. Obtén el código estable más reciente.

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
```

2. Muévete a él.

```bash
git merge --ff-only origin/main || git checkout --detach origin/main
```

3. Reinstala las dependencias, recompila e inicia.

```bash
pnpm install --force --frozen-lockfile
pnpm build
pnpm start
```

Para la versión staging (de pruebas), ejecuta estos dos comandos en lugar de los pasos 1 y 2:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

> **Advertencia:** las compilaciones staging son compilaciones de prueba previas al lanzamiento. Haz una copia de seguridad de tus datos antes de usarlas.

<a id="move-an-existing-install-into-an-app"></a>

## Pasar una instalación existente a una app

La versión 3.0 es la última para el instalador de Windows, los lanzadores `start.bat` y `start.sh` y Termux. Las versiones posteriores llegan como app de escritorio, app de Android y app de iPhone, y en Docker. Ejecutar Marinara sin ventana (headless) con Docker o Podman, por ejemplo en un servidor o un NAS, sigue teniendo soporte. La [instalación manual desde el código fuente](installation/macos-linux.md#manual-setup-without-the-launcher) se mantiene.

Las apps copian tus datos. Tu instalación existente se queda como está, así que puedes volver a ella hasta que la borres.

### Si te quedas en la versión 3.0

Una instalación con la versión 3.0 sigue funcionando, pero no recibe versiones posteriores.

- El lanzador imprime un aviso en la terminal en cada inicio. Dice dónde conseguir la app y enlaza a esta sección.
- En Marinara, el dueño ve el banner **Marinara Engine is an app now** (Marinara Engine ahora es una app) y puede cerrarlo. **Settings → Advanced → Server & updates** conserva los enlaces a la app y a esta sección.
- Cuando una versión más reciente ya no incluye tu lanzador, el lanzador no actualiza. Inicia la versión que tienes. **Check for updates** sigue mostrando la versión más reciente, pero dice "No further updates for this way of installing" (no hay más actualizaciones para esta forma de instalar) en lugar de **Apply update**.

### Del instalador de Windows o un lanzador a la app de escritorio

1. Cierra Marinara.
2. Instala la app de escritorio. Consulta la [Guía de instalación de la app de escritorio](installation/desktop-app.md).
3. Iníciala. Cuando pregunte **Do you already use Marinara Engine on this computer?** (¿Ya usas Marinara Engine en esta computadora?), haz clic en **Bring my data** (Traer mis datos) y elige la carpeta de tu instalación existente.

Para saber qué copia la app y qué debes comprobar, consulta [Traer tus datos desde una instalación anterior](installation/desktop-app.md#bring-your-data-from-an-earlier-install). Si tu teléfono abre el Marinara de esta computadora, sigue también [Permitir que otros dispositivos se conecten](installation/desktop-app.md#let-other-devices-connect).

### De un lanzador a Docker o Podman

Usa esta opción si ejecutas Marinara sin ventana (headless), por ejemplo en un servidor. Úsala también si no hay una app de escritorio para tu computadora, por ejemplo en Linux con un procesador ARM, o si prefieres un contenedor.

1. En tu instalación existente, haz una copia de seguridad. Consulta [Haz primero una copia de seguridad](#back-up-first).
2. Cierra Marinara.
3. Instala el contenedor. Consulta [Instalación en contenedor](installation/containers.md).
4. Importa la copia de seguridad en el Marinara nuevo. Consulta [Mudarte a una computadora nueva](data/backup-and-restore.md#move-to-a-new-computer).

### De Termux a la app de Android

Haces una copia de seguridad en Termux y la importas en la app de Android. Consulta [Pasar tus datos desde Termux](installation/android-app.md#move-your-data-over-from-termux).

### A la app para iPhone y iPad

Tus chats están en la computadora o el servidor que ejecuta Marinara, también si lo abres en Safari o desde un icono de la pantalla de inicio. Tienes dos opciones:

- **Dejarlos ahí.** Conecta la app a ese Marinara. No hay que pasar nada. Consulta [Conectarse a Marinara en otro dispositivo](installation/iphone-app.md#connect-to-marinara-on-another-device).
- **Pasarlos a tu iPhone o iPad.** Así la app no necesita otro dispositivo. Haces una copia de seguridad donde se ejecuta Marinara y la importas en la app. Consulta [Pasar tus datos desde otro Marinara](installation/iphone-app.md#move-your-data-over-from-another-marinara).

## Actualizar desde dentro de la app

Marinara puede comprobar en GitHub si hay una versión más reciente. Algunas instalaciones también pueden aplicar la actualización desde el navegador. La app de escritorio, en cambio, se actualiza a sí misma, y las apps para teléfonos no buscan actualizaciones, así que esta sección no es para ellas.

1. Abre **Settings**.
2. Ve a la pestaña **Advanced**.
3. Busca la sección **Server & updates** (Servidor y actualizaciones).

### Elige un canal de lanzamiento

**Release channel** (Canal de lanzamiento) establece qué compilaciones sigues.

- **Latest stable:** los lanzamientos etiquetados como `vX.Y.Z`. Esta es la opción normal.
- **Staging/UAT:** compilaciones de prueba previas al lanzamiento, que pueden estar sin terminar. Elegirla muestra el aviso "Staging builds are pre-release tester builds. Back up your app data before applying them."
- Aquí también aparecen otras ramas de prelanzamiento cuando el equipo de Marinara las incluye, cada una con su propio aviso. La lista es `release-channels.json` en el repositorio. Las instalaciones en contenedor solo muestran Latest stable y Staging/UAT, porque solo esas dos tienen imágenes.

La app de escritorio tiene su propio selector de **Release channel**. Consulta [Cambiar a un canal de prelanzamiento](installation/desktop-app.md#switch-to-a-pre-release-channel). Para todos los tipos de instalación, incluidas las apps para móvil y los comandos de Git, consulta [Canales de versiones](installation/release-channels.md).

Cuando eliges un canal distinto en un navegador de la propia computadora del servidor, el botón de actualización dice **Switch to** seguido del nombre del canal. Funciona incluso cuando las actualizaciones normales dentro de la app están desactivadas, y muestra **Switching…** mientras se ejecuta. Los dispositivos remotos no pueden hacerlo salvo que cumplan las condiciones de **Apply update** de abajo.

### Check for updates

Haz clic en **Check for updates** (Comprobar actualizaciones). El botón muestra **Checking…** mientras trabaja. Debajo ves tu versión **Release**, el código de commit de tu **Build** y, cuando se conoce, tu **Branch**.

- Si estás al día, una fila verde dice "You're up to date on" con tu canal de lanzamiento y tu versión.
- Si existe una versión más reciente, una tarjeta muestra "vX.Y.Z available" con un enlace **Release notes**.
- Si una copia de git está atrasada, la tarjeta muestra "N commits behind". Un commit es un cambio guardado en el código, así que el conteo puede incluir trabajo aún no lanzado.

La comprobación de la versión de lanzamiento se guarda en caché durante unos 15 minutos y el conteo de commits durante unos 5 minutos, así que un segundo clic inmediato puede mostrar los mismos números.

Si la comprobación falla, ves "Could not check for updates. Try again later." Esto suele indicar un problema de red o de GitHub.

### Apply update

**Apply update** (Aplicar actualización) actualiza una copia de git desde el navegador. Aparece solo cuando se cumplen todas estas condiciones:

- La instalación es una copia de git. Los contenedores y otras instalaciones no pueden aplicar de esta forma.
- La rama es `main`, `master`, `staging` o la rama de un canal de versiones de la lista, o un checkout desacoplado (detached). Una copia en cualquier otra rama cuenta como un checkout de desarrollo y Marinara se niega.
- El dueño del servidor definió `UPDATES_APPLY_ENABLED=true` en el archivo `.env` del servidor.
- `UPDATES_APPLY_DISABLED` no está definido. Bloquea toda aplicación, incluido el cambio de canal, y los lanzadores de desarrollo lo definen.

No necesitas el secreto de administrador para aplicar desde la computadora que ejecuta el servidor. Abre Marinara en `http://127.0.0.1:7860` o `http://localhost:7860`.

Dos ajustes cambian esto:

- Una dirección servida por un proxy inverso o un túnel cuenta como otro dispositivo. `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false` hace que esos visitantes cuenten como locales, incluida la excepción local del secreto de administrador. Mantenlo activado para un proxy o un túnel públicos.
- `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` hace que incluso las solicitudes locales necesiten el secreto.

Aplicar desde otro dispositivo está desactivado de forma predeterminada. Necesita estas tres condiciones:

- `UPDATES_ALLOW_REMOTE_APPLY=true` en el `.env` del servidor.
- `ADMIN_SECRET` definido en el `.env` del servidor. Es una segunda contraseña para acciones arriesgadas.
- El mismo secreto guardado en tu dispositivo en **Settings → Advanced → Server & updates → Admin access** (Configuración → Avanzado → Servidor y actualizaciones → Acceso de administrador).

Haz clic en **Apply update**. El botón muestra **Updating…** mientras el servidor obtiene el código, reinstala, recompila y se apaga. Luego ves "Update applied successfully. Please relaunch the app to use the new version." Vuelve a iniciar Marinara para terminar.

Si no funcionó: cuando falta **Apply update**, Marinara muestra por qué.

- Las instalaciones en contenedor muestran la etiqueta de la imagen y el comando `docker compose pull && docker compose up -d` para ejecutar en el host.
- Las copias de git con la aplicación desactivada muestran un comando manual que puedes copiar.
- Las instalaciones cuyo lanzador ya no viene en la versión nueva muestran "No further updates for this way of installing". Consulta [Pasar una instalación existente a una app](#move-an-existing-install-into-an-app).
- Otras instalaciones muestran un enlace **Download** al lanzamiento de GitHub.

<a id="refresh-the-app-in-your-browser"></a>

## Refrescar la app en tu navegador

**Refresh app** (Refrescar app) está en la misma sección **Server & updates**. No actualiza el servidor. Quita el service worker (un pequeño script que tu navegador usa para mostrar notificaciones) y todo lo que una versión anterior de Marinara guardó para la app, y luego carga la versión actual de la página. Tus chats y tu configuración se quedan.

Úsalo cuando la app se ve antigua o en blanco después de que el servidor ya se actualizó. El botón muestra **Refreshing…** mientras trabaja.

<a id="your-data-and-optional-downloads"></a>

## Tus datos y las descargas opcionales

Actualizar reemplaza el código de la app, no tu carpeta de datos ni el volumen `marinara-data`. Tus chats, personajes, personas, lorebooks (libros de trasfondo), presets (ajustes guardados), conexiones y configuración se mantienen en su lugar. Para saber dónde viven los datos, lee [Copia de seguridad y restauración de Marinara](data/backup-and-restore.md).

- **Edad y términos de uso.** Una instalación que todavía no lo ha preguntado te pregunta una vez, después de la actualización, si tienes 18 años o más, y muestra los términos de uso. Consulta [Confirmar tu edad y aceptar los términos](home/welcome.md#confirm-your-age-and-accept-the-terms). Hasta que respondas, solo espera la página de la app. El servidor sigue funcionando, con sus actualizaciones automáticas y las conexiones de los invitados del multijugador.
- **Paquetes opcionales.** Cuando actualizas desde una versión que traía agentes propios, mapas, llamadas o juegos de Conversation, el primer arranque descarga sus paquetes opcionales correspondientes. Tus selecciones, ajustes e historial se conservan. Mantén el servidor en línea durante ese primer arranque. Si no se puede llegar a la fuente de descarga, Marinara lo intenta de nuevo en el siguiente arranque y no borra nada.
- **Idioma de las guías.** Si usas un idioma de documentación descargado (**Settings → General → Documentation language**), el primer arranque después de una actualización lo actualiza. Si no se puede llegar a la fuente, Marinara conserva tu paquete instalado, muestra en inglés las guías que falten y lo intenta de nuevo en el siguiente arranque.
- **Cuentas de Music & sound effects.** Cuando actualizas desde una versión sin este tipo de cuenta, cada cuenta de Audio con la generación activada obtiene una cuenta de Music & sound effects independiente. Los ajustes independientes antiguos de ElevenLabs para Game pueden crear la suya propia, así que puede que veas más de una. Las cuentas de voz y las asignaciones de voces no cambian, y los IDs de cuenta guardados en Game tampoco cambian. La generación solo funciona cuando la cuenta migrada correspondiente está disponible y tiene activada la opción de música o de efectos de sonido. De lo contrario, elige otra cuenta adecuada. Eliminar una cuenta migrada no la vuelve a crear al reiniciar. Los endpoints restaurados desde un perfil siguen sin estar disponibles hasta que los revises y los guardes localmente.
- **Chats conectados.** Los vínculos creados antes de la elección **Out of character** (Fuera de personaje) / **Part of the story** (Parte de la historia) siguen funcionando. Cuentan como parte de la historia si **Time together** (Tiempo juntos) o **Allow character DMs** (Permitir mensajes directos de personajes) estaba activado, y como fuera de personaje si no. Consulta [Chats conectados](chats/connected-chats.md).
- **Idioma de la interfaz.** Los paquetes de idioma de la interfaz son una descarga aparte y manual. En la primera actualización desde una versión con las traducciones incluidas, la interfaz vuelve al inglés. Elige de nuevo tu idioma en **Settings → General → Language** (Configuración → General → Idioma). Las actualizaciones posteriores conservan los paquetes descargados. Usa **Refresh language pack** (Actualizar el paquete de idioma) para obtener traducciones nuevas. Las traducciones que faltan se muestran en inglés.

<a id="updating-from-250"></a>

## Servidores compartidos después de una actualización

Los pasos de actualización son los mismos para un servidor que usan otros dispositivos u otras personas. Después de actualizar desde 2.5.0 o una versión anterior, comprueba estos puntos:

- **Un proxy inverso o un túnel en la misma computadora.** Los visitantes que nginx, Caddy, Cloudflare Tunnel, Tailscale Serve o ngrok reenvían a Marinara cuentan como remotos. Sin un inicio de sesión ven la página de configuración, y las copias de seguridad y otras acciones protegidas necesitan el secreto de administrador. Consulta [Proxies inversos y túneles en la misma computadora](REMOTE_ACCESS.md#reverse-proxies-and-tunnels-on-the-same-computer).
- **Bypass de inicio de sesión de Tailscale.** Las conexiones directas a la dirección Tailscale de esta computadora siguen saltándose el inicio de sesión. Otras conexiones desde `100.64.0.0/10` ya no se lo saltan, y los visitantes de Tailscale Serve y Funnel necesitan un inicio de sesión. Consulta [Bypass de Tailscale y Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Docker con contraseña o con lista permitida.** Con un inicio de sesión configurado (de la app o Basic Auth), el navegador de la computadora host también lo pide. Lo mismo ocurre con `TRUSTED_AUTH_PROXY`, salvo que el proxy sea el que se conecta. Si solo está configurado `IP_ALLOWLIST`, el navegador del host se rechaza salvo que añadas a la lista la puerta de enlace del contenedor, así que usa un inicio de sesión. Consulta [Bypass de Tailscale y Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Chats y perfiles llevados a otra instalación.** Un registro de chat, un perfil de ajustes o un perfil completo ya no lleva su **Discord mirror**, **DeepLX URL** (URL de DeepLX), **DeepL API key** (API key de DeepL) ni **Intiface URL** (URL de Intiface) a otra instalación. Vuelve a introducirlos allí. Tus propios perfiles, y un perfil completo restaurado en la misma instalación, los conservan.
- **¿Bloqueado después de actualizar?** Consulta [Bloqueado después de actualizar](REMOTE_ACCESS.md#locked-out-after-updating).

<a id="downgrading-to-an-older-version"></a>

## Volver a una versión anterior

Una compilación anterior no puede abrir datos guardados en un formato de almacenamiento más reciente. El formato de almacenamiento es un número que identifica cómo organiza Marinara tus datos en el disco. Es independiente del número de versión y solo cambia cuando cambia esa organización. La versión 2.5.4 usa el formato de almacenamiento 13, y la 2.5.3 no puede abrirlo.

El lanzador omite una actualización automática que instalaría una versión incompatible, y el actualizador de la app se niega a aplicarla. Para volver a una compilación anterior:

1. Detén Marinara.
2. Restaura una copia de seguridad completa hecha antes de actualizar. Consulta [Copia de seguridad y restauración de Marinara](data/backup-and-restore.md).
3. Inicia la compilación anterior.

No cambies el número de formato a mano. Cuando tus datos llegaron al formato 12, Marinara conservó los archivos anteriores de personas, incluidas las copias `.pre-v11` anteriores, en `storage/tables/personas.pre-v12/`.

Si tus datos son anteriores al formato de almacenamiento 8, una conversión de un solo comando puede devolver los archivos de chat a la estructura anterior. Consulta [Los chats no muestran mensajes después de cambiar a una versión anterior](TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version).

<a id="going-back-to-250"></a>

### Volver a 2.5.0

La versión 2.5.0 no puede abrir datos actualizados al formato de almacenamiento 8 o posterior. Usa una copia de seguridad hecha antes de la actualización.

Con datos antiguos que 2.5.0 sí puede abrir, esa versión no conoce lo que añadieron las funciones más nuevas: algunos ajustes de conexión, los detalles que se usan para regenerar las imágenes del chat, y partes de los puntos de control de las partidas, de los relojes de los conjuntos de reglas y de los videos de escena. Cuando 2.5.0 guarda un chat o una conexión, por ejemplo cuando envías un mensaje, juegas un turno de una partida, creas una imagen o cambias una conexión, elimina esos datos más nuevos de todo el chat o de toda la conexión. Volver a actualizar no los recupera.

Para volver exactamente adonde estabas, haz una copia de seguridad antes de actualizar. Consulta [Haz primero una copia de seguridad](#back-up-first).

## Si una actualización falla

La mayoría de los fallos vienen de una versión antigua de Node.js, una descarga parcial o una caché del navegador desactualizada.

- Si el lanzador dice que Node.js es demasiado antiguo, instala Node.js 24 LTS y vuelve a iniciar.
- Si la app se ve rota después de que el servidor se actualizó, haz clic en **Refresh app**.
- Si una copia de git no puede actualizarse de forma limpia, usa los comandos de [actualización manual](#manual-update-git-copy-no-launcher).

Para mensajes de error y soluciones, consulta [Solución de problemas de Marinara Engine](TROUBLESHOOTING.md).

## Guías relacionadas

- [Copia de seguridad y restauración de Marinara](data/backup-and-restore.md)
- [Solución de problemas de Marinara Engine](TROUBLESHOOTING.md)
- [Guía de instalación de la app de escritorio](installation/desktop-app.md)
- [Guía de instalación de la app de Android](installation/android-app.md)
- [Guía de instalación de la app para iPhone y iPad](installation/iphone-app.md)
- [Guía de instalación en Windows](installation/windows.md)
- [Guía de instalación en macOS / Linux](installation/macos-linux.md)
- [Ejecutar mediante contenedor (Docker / Podman)](installation/containers.md)
- [Guía de instalación en Android (Termux)](installation/android-termux.md)
- [Guía de PWA para iOS / iPadOS](installation/ios-pwa.md)
