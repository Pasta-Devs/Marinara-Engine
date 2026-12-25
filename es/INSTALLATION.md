# Instalación de Marinara Engine

Marinara se ejecuta en tu propio dispositivo. Elige abajo la guía para tu dispositivo.

## Elige tu plataforma

| Tu dispositivo | Guía |
| --- | --- |
| Windows, macOS o Linux | [App de escritorio](installation/desktop-app.md) |
| Teléfono o tableta Android | [App de Android](installation/android-app.md) |
| Docker o Podman | [Instalación en contenedor](installation/containers.md) |
| iPhone o iPad | [iOS e iPadOS](installation/ios-pwa.md) |

## ¿Cuál debería elegir?

- **Windows, macOS o Linux:** usa la app de escritorio. Descargas un solo archivo, y Marinara se abre en su propia ventana. Si ya usas Marinara en la computadora, la app te ofrece copiar tus datos.
- **Android:** usa la app de Android. Ejecuta Marinara en el teléfono por sí sola. También puede abrir un Marinara en otro dispositivo.
- **Un servidor doméstico u otra computadora sin pantalla:** usa Docker o Podman. El contenedor no necesita Node.js ni compila nada, pero primero instalas Docker.
- **iPhone o iPad:** Marinara no puede ejecutar el servidor en estos dispositivos. Ejecútalo en una computadora, un servidor doméstico o un dispositivo Android y luego ábrelo en Safari. La guía de iOS explica cómo.
- **Quieres editar el código:** ejecuta desde el código fuente. Esto significa que descargas el código y compilas la app en tu computadora. Consulta [Windows sin el lanzador](installation/windows.md#manual-setup-without-the-launcher) o [macOS y Linux sin el lanzador](installation/macos-linux.md#manual-setup-without-the-launcher).

### Formas anteriores de instalar

Estas formas todavía funcionan en esta versión, y una versión posterior las quitará. Para una instalación nueva, usa una de las apps de arriba. Para pasar tus datos a una app, consulta [Pasar una instalación existente a una app](UPGRADING.md#move-an-existing-install-into-an-app).

| Forma anterior | Guía |
| --- | --- |
| Instalador de Windows o `start.bat` | [Instalación en Windows](installation/windows.md) |
| `start.sh` en macOS o Linux | [Instalación en macOS y Linux](installation/macos-linux.md) |
| Termux en Android | [Instalación en Android con Termux](installation/android-termux.md) |

## Qué necesitas

- Para la app de escritorio: nada más.
- Para la app de Android: Android 8 o una versión más reciente. Para ejecutar Marinara en el propio teléfono, también necesita un **Android System WebView** reciente. Consulta [Antes de empezar](installation/android-app.md#before-you-start).
- Para ejecutar desde el código fuente: **Node.js** 24, 25 o 26, y **Git**. Node.js ejecuta la app. Git descarga el código y lo actualiza. Las guías de cada plataforma enlazan a ambas descargas.
- Para Docker o Podman: no hace falta Node.js. La configuración recomendada de Compose usa Git una vez, para descargar los archivos del proyecto.

## Abrir Marinara

La app de escritorio y la app de Android muestran Marinara en su propia ventana. Con cualquier otra instalación, abre esta dirección en un navegador del mismo dispositivo mientras Marinara está en ejecución. No la uses desde otro dispositivo.

```text
http://127.0.0.1:7860
```

`127.0.0.1` significa este dispositivo. `7860` es el puerto predeterminado, el número en el que escucha la app. Los lanzadores (los scripts que inician Marinara) también permiten que otros dispositivos de tu red lleguen a Marinara, pero esos dispositivos siguen bloqueados hasta que definas un inicio de sesión. La app de escritorio solo responde en esta computadora hasta que [permitas que otros dispositivos se conecten](installation/desktop-app.md#let-other-devices-connect). Una instalación con Docker o Podman solo responde en este dispositivo hasta que cambies su línea de puerto; consulta [Contenedores](installation/containers.md#open-marinara-from-another-device).

## Abrir Marinara en tu teléfono

En un teléfono Android, la [app de Android](installation/android-app.md) ejecuta Marinara sin otro dispositivo. Para abrir un Marinara que se ejecuta en otro lugar:

1. Instala e inicia Marinara en una computadora o un servidor doméstico.
   Con la app de escritorio, sigue primero [Permitir que otros dispositivos se conecten](installation/desktop-app.md#let-other-devices-connect). Con Docker o Podman, sigue primero [Abrir Marinara desde otro dispositivo](installation/containers.md#open-marinara-from-another-device).
2. Define allí un inicio de sesión. Consulta [Acceso remoto](REMOTE_ACCESS.md#option-1-login-recommended).
3. Allí, en Marinara, ve a **Settings → Advanced → Access** (Configuración → Avanzado → Acceso). En **Open on a phone or tablet** (abrir en un teléfono o una tableta) verás la dirección y un código QR con ella. Si hay varias direcciones, elige la de la red que usa tu teléfono. Si no muestra ninguna dirección, sigue [Acceso desde un teléfono o una tableta](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).
4. En tu teléfono, escanea el código QR con la cámara o abre la dirección en un navegador. En la app de Android, [conéctate a ella](installation/android-app.md#connect-to-marinara-on-another-device).

Para un iPhone, consulta [iOS e iPadOS](installation/ios-pwa.md).

## Después de instalar

Lee [Primeros pasos con Marinara Engine](home/welcome.md) para añadir una conexión, crear o importar un personaje y empezar un chat. Para actualizar más adelante, consulta [Actualizar Marinara Engine](UPGRADING.md).

## Guías relacionadas

- [Instalación de la app de escritorio](installation/desktop-app.md)
- [Instalación de la app de Android](installation/android-app.md)
- [Instalación en contenedor](installation/containers.md)
- [Instalación en Windows](installation/windows.md)
- [Instalación en macOS y Linux](installation/macos-linux.md)
- [Instalación en Android (Termux)](installation/android-termux.md)
- [iOS e iPadOS](installation/ios-pwa.md)
- [Actualizar Marinara Engine](UPGRADING.md)
- [Primeros pasos con Marinara Engine](home/welcome.md)
