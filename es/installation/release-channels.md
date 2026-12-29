# Canales de versión

Un canal de versión es la versión de Marinara que usas. La mayoría se queda en **Latest stable**. Cambia a otro canal para probar funciones nuevas antes de que salgan, y vuelve cuando quieras.

| Canal | Rama | Qué es |
| --- | --- | --- |
| **Latest stable** | `main` | La versión publicada más reciente. Es la opción normal. |
| **Staging/UAT** | `staging` | La próxima versión mientras se prueba. Recibe las funciones nuevas primero y puede tener errores. |
| **ui/kolacheee** | `ui/kolacheee` | La versión de kolacheee, con otra disposición y otro diseño. Recibe cada día los cambios de **Staging/UAT**, más cambios propios. |

Una rama es una línea de trabajo en el código de Marinara en GitHub. La lista de canales puede cambiar sin actualizar la app.

> **Advertencia:** Un canal de prelanzamiento puede guardar tus datos en un formato de almacenamiento más nuevo, que **Latest stable** no puede abrir. Haz una copia de seguridad con **Download backup** (Descargar copia de seguridad) antes de cambiar. Consulta [Volver a una versión anterior](../UPGRADING.md#downgrading-to-an-older-version).

<a id="which-way-works-on-your-device"></a>

## Qué forma sirve en tu dispositivo

| Tu instalación | Cómo cambias |
| --- | --- |
| App de escritorio en Windows, macOS o Linux | En **Settings** (Configuración) de la app. Consulta [App de escritorio](#desktop-app). |
| App de Android desde GitHub | En **Settings** (Configuración) de la app. Consulta [App de Android](#android-app). |
| App de Android desde Google Play | No es posible. Las instalaciones desde Google Play no tienen **Release channel** (Canal de versiones). Usa la app de GitHub para probar un canal. |
| App para iPhone o iPad | Con un enlace de TestFlight para cada canal. Consulta [App para iPhone y iPad](#iphone-and-ipad-app). |
| `start.bat`, `start.sh` o Termux | En **Settings** (Configuración) o con dos comandos. Consulta [Instalaciones con lanzador o desde el código fuente](#launcher-and-source-installs). |
| Docker o Podman | Solo **Latest stable** y **Staging/UAT**. Consulta [Docker o Podman](#docker-or-podman). |

<a id="desktop-app"></a>

## App de escritorio

La app de escritorio viene con **Latest stable**. El canal se cambia en la app. Para una instalación nueva, instala primero la app, consulta [App de escritorio](desktop-app.md), y luego cambia.

### Cambiar a ui/kolacheee o Staging/UAT

1. Abre **Settings → Advanced → Server & updates** (Configuración → Avanzado → Servidor y actualizaciones) y busca **Release channel** (Canal de versiones).
2. Elige **ui/kolacheee** o **Staging/UAT**. La línea de debajo dice qué es ese canal.
3. Haz clic en **Switch channel** (Cambiar canal) y luego en **Accept** (Aceptar) en la pregunta de la app.
4. Haz clic en **Restart now** (Reiniciar ahora), o en **Later** (Más tarde) para cambiar la próxima vez que inicies la app.

El primer inicio en un canal tarda diez minutos o más, porque la app descarga la rama de GitHub y la compila. Después, el menú del icono de la bandeja muestra **Channel:** (Canal) seguido del nombre del canal.

### Volver a Latest stable

Elige **Latest stable** en **Release channel** (Canal de versiones), haz clic en **Switch channel** (Cambiar canal) y reinicia la app. Para pasar entre **ui/kolacheee** y **Staging/UAT**, elige el otro de la misma forma.

Para actualizaciones, copias de seguridad y qué pasa cuando falla una compilación, consulta [Cambiar a un canal de prelanzamiento](desktop-app.md#switch-to-a-pre-release-channel).

<a id="android-app"></a>

## App de Android

Los canales de versión solo están en la app de Android de GitHub. Una copia de Google Play recibe sus versiones desde Google Play. Para instalar la app desde GitHub, consulta [App de Android](android-app.md).

### Cambiar a ui/kolacheee o Staging/UAT

1. Abre **Settings → Advanced → App version** (Configuración → Avanzado → Versión de la app) y busca **Release channel** (Canal de versiones).
2. Elige **ui/kolacheee** o **Staging/UAT**.
3. Toca **Switch channel** (Cambiar canal). La app descarga el canal y muestra cuánto lleva.
4. Toca **Restart now** (Reiniciar ahora). Marinara vuelve a arrancar en el canal nuevo.

La descarga necesita conexión a internet y algo de almacenamiento libre.

### Volver a Latest stable

Elige **Latest stable** en **Release channel** (Canal de versiones), toca **Switch channel** (Cambiar canal) y luego **Restart now** (Reiniciar ahora).

Para actualizaciones y qué pasa cuando un canal no arranca, consulta [Cambiar a un canal de prelanzamiento](android-app.md#switch-to-a-pre-release-channel).

<a id="iphone-and-ipad-app"></a>

## App para iPhone y iPad

Una app de iPhone no puede descargar una versión nueva de sí misma. Por eso cada canal de prelanzamiento llega como su propia compilación de TestFlight. TestFlight es la app de Apple para probar apps antes de que estén en la App Store.

### Cambiar a ui/kolacheee o Staging/UAT

1. Instala **TestFlight** desde la App Store.
2. En tu iPhone o iPad, abre el enlace del canal que quieras: [ui/kolacheee en TestFlight](https://testflight.apple.com/join/dQFpkG5g) o [Staging/UAT en TestFlight](https://testflight.apple.com/join/j5NWcw7e).
3. Toca **Accept** (Aceptar) y luego **Install** (Instalar) en TestFlight. La compilación de TestFlight reemplaza la app que tienes, y tus datos se conservan.

Únete a un solo canal. Con dos, TestFlight instala la compilación que sea más nueva. Para pasar de un canal al otro, abre en TestFlight el canal que dejas, toca **Stop Testing** (Dejar de probar) y luego abre el enlace del otro.

Para ver qué canal usas, abre **Settings → Advanced → App version** (Configuración → Avanzado → Versión de la app) y busca **Release channel** (Canal de versiones).

### Volver a Latest stable

Instala Marinara Engine desde la App Store cuando Apple la haya aprobado. Hasta entonces, los canales de TestFlight son la única forma de usar la app. Consulta [Probar una versión de prelanzamiento](iphone-app.md#try-a-pre-release-version).

<a id="launcher-and-source-installs"></a>

## Instalaciones con lanzador o desde el código fuente

Esto es para Marinara instalado con `start.bat`, `start.sh` o Termux, o preparado a mano desde el código. Estas instalaciones son una copia Git de una rama. Cada vez que arranca, el lanzador se actualiza desde la rama en la que estás, siempre que esa rama sea un canal de la lista.

### Cambiar en los ajustes

1. Abre Marinara en `http://127.0.0.1:7860` en el ordenador donde se ejecuta.
2. Abre **Settings → Advanced → Server & updates** (Configuración → Avanzado → Servidor y actualizaciones) y busca **Release channel** (Canal de versiones).
3. Elige **ui/kolacheee**, **Staging/UAT** o **Latest stable**.
4. Haz clic en **Switch to** (Cambiar a) seguido del nombre del canal. El botón muestra **Switching…** (Cambiando…) mientras trabaja.
5. Espera al mensaje "Update applied successfully. Please relaunch the app to use the new version." (Actualización aplicada. Reinicia la app para usar la versión nueva). Marinara se detiene entonces. Vuelve a iniciarlo con tu lanzador.

La versión 2.5.4 y anteriores solo muestran **Latest stable** y **Staging/UAT**. En ellas, cambia primero a **Staging/UAT**. Después **ui/kolacheee** aparece en la lista y puedes cambiar otra vez.

El botón funciona desde el ordenador donde se ejecuta Marinara. Otro dispositivo necesita los ajustes de [Apply update](../UPGRADING.md#apply-update).

### Cambiar con comandos

Detén Marinara y abre un terminal en la carpeta de Marinara: el Símbolo del sistema en Windows, Termux en Android. Los comandos son los mismos en todos los sistemas.

Para **ui/kolacheee**:

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

Para **Staging/UAT**:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

Para volver a **Latest stable**:

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

Luego inicia Marinara con tu lanzador como siempre (`start.bat`, `./start.sh` o `./start-termux.sh`). Instala y compila la rama nueva, y la sigue en cada inicio.

Si `git checkout` dice que tus cambios locales se sobrescribirían, cambiaste archivos en la carpeta de Marinara. Guarda una copia de ellos, ejecuta `git stash` y vuelve a ejecutar los comandos.

### Instalar ui/kolacheee desde el principio

Para preparar una copia nueva en **ui/kolacheee**, añade la rama al descargar el código:

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

Luego sigue el resto de [Instalación en Windows](windows.md#install-from-source) o [Instalación en macOS y Linux](macos-linux.md).

<a id="docker-or-podman"></a>

## Docker o Podman

Solo hay imágenes de contenedor para **Latest stable** y **Staging/UAT**, así que los contenedores no pueden ejecutar **ui/kolacheee**. Para pasar entre esos dos, cambia la etiqueta de la imagen, consulta [Instalación en contenedor](containers.md). Dale a **Staging/UAT** su propio volumen para que no pueda cambiar tus datos estables.

Para probar **ui/kolacheee** en un servidor, usa en su lugar una [instalación con lanzador o desde el código fuente](#launcher-and-source-installs).
