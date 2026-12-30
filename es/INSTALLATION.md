# Instalación de Marinara Engine

Marinara se ejecuta en tu propio dispositivo. Elige abajo la guía para tu dispositivo.

## Elige tu plataforma

| Tu dispositivo | Guía |
| --- | --- |
| Windows, macOS o Linux | [App de escritorio](installation/desktop-app.md) |
| Teléfono o tableta Android | [App de Android](installation/android-app.md) |
| Docker o Podman | [Instalación en contenedor](installation/containers.md) |
| iPhone o iPad | [App para iPhone y iPad](installation/iphone-app.md) o [Safari](installation/ios-pwa.md) |

## ¿Cuál debería elegir?

- **Windows, macOS o Linux:** usa la app de escritorio. Descargas un solo archivo, y Marinara se abre en su propia ventana. Si ya usas Marinara en la computadora, la app te ofrece copiar tus datos.
- **Android:** usa la app de Android. Ejecuta Marinara en el teléfono por sí sola. También puede abrir un Marinara en otro dispositivo.
- **Un servidor doméstico u otra computadora sin pantalla:** usa Docker o Podman. El contenedor no necesita Node.js ni compila nada, pero primero instalas Docker.
- **iPhone o iPad:** la app ejecuta Marinara en el iPhone o iPad por sí sola. También puede abrir un Marinara en otro dispositivo. La app está en pruebas y llegará a la App Store cuando Apple la apruebe. Hasta entonces, ejecuta Marinara en una computadora o un servidor doméstico y [ábrelo en Safari](installation/ios-pwa.md).
- **Quieres editar el código:** ejecuta desde el código fuente. Esto significa que descargas el código y compilas la app en tu computadora. Consulta [Windows sin el lanzador](installation/windows.md#manual-setup-without-the-launcher) o [macOS y Linux sin el lanzador](installation/macos-linux.md#manual-setup-without-the-launcher).

### Formas anteriores de instalar

Para una instalación nueva, usa una de las apps de arriba. Estas formas se quitarán en una versión posterior; consulta [Pasar una instalación existente a una app](UPGRADING.md#move-an-existing-install-into-an-app). Ejecutar Marinara sin ventana (headless) con Docker o Podman, por ejemplo en un servidor, sigue teniendo soporte.

| Forma anterior | Guía |
| --- | --- |
| Instalador de Windows o `start.bat` | [Instalación en Windows](installation/windows.md) |
| `start.sh` en macOS o Linux | [Instalación en macOS y Linux](installation/macos-linux.md) |
| Termux en Android | [Instalación en Android con Termux](installation/android-termux.md) |

## Qué necesitas

- Para la app de escritorio: nada más.
- Para la app de Android: Android 8 o una versión más reciente. Para ejecutar Marinara en el propio teléfono, también necesita un **Android System WebView** reciente. Consulta [Antes de empezar](installation/android-app.md#before-you-start).
- Para la app para iPhone y iPad: iOS 16 o iPadOS 16, o una versión más reciente. Para ejecutar Marinara en el propio dispositivo, necesita la versión 17.4 o una más reciente.
- Para ejecutar desde el código fuente: **Node.js** 24, 25 o 26, y **Git**. Node.js ejecuta la app. Git descarga el código y lo actualiza. Las guías de cada plataforma enlazan a ambas descargas.
- Para Docker o Podman: no hace falta Node.js. La configuración recomendada de Compose usa Git una vez, para descargar los archivos del proyecto.

## Abrir Marinara

La app de escritorio y las apps para teléfonos muestran Marinara en su propia ventana. Con cualquier otra instalación, abre esta dirección en un navegador del mismo dispositivo mientras Marinara está en ejecución. No la uses desde otro dispositivo.

```text
http://127.0.0.1:7860
```

`127.0.0.1` significa este dispositivo. `7860` es el puerto predeterminado, el número en el que escucha la app.

## Abrir Marinara en tu teléfono

La [app de Android](installation/android-app.md) y la [app para iPhone y iPad](installation/iphone-app.md) ejecutan Marinara sin otro dispositivo. Para abrir desde tu teléfono un Marinara que se ejecuta en una computadora o un servidor doméstico, consulta [Acceso desde un teléfono o una tableta](REMOTE_ACCESS.md#access-from-a-phone-or-tablet). Para abrirlo en Safari en un iPhone o iPad, consulta [iOS e iPadOS](installation/ios-pwa.md).

## Después de instalar

Lee [Primeros pasos con Marinara Engine](home/welcome.md) para añadir una conexión, crear o importar un personaje y empezar un chat. Para actualizar más adelante, consulta [Actualizar Marinara Engine](UPGRADING.md). Para probar una versión de prelanzamiento como **Staging/UAT** o **ui/kolacheee**, consulta [Canales de versiones](installation/release-channels.md).

## Guías relacionadas

- [Actualizar Marinara Engine](UPGRADING.md)
- [Acceso remoto: inicio de sesión y lista de IP permitidas](REMOTE_ACCESS.md)
- [Referencia de configuración del servidor](CONFIGURATION.md)
- [Primeros pasos con Marinara Engine](home/welcome.md)
