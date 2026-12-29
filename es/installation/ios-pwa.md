# Guía de PWA para iOS / iPadOS

Usa Marinara Engine en un iPhone o iPad sin la app. Abres en Safari un Marinara que corre en otro dispositivo. Después puedes guardarlo en tu pantalla de inicio como una PWA. Una PWA (Progressive Web App, aplicación web progresiva) es un sitio web que se abre en su propia ventana, como una app.

Para ejecutar Marinara en el propio iPhone o iPad, consulta la [app para iPhone y iPad](iphone-app.md). La app está en pruebas y llegará a la App Store cuando Apple la apruebe.

## Dónde corre el servidor

Ejecuta Marinara en uno de estos dispositivos y mantenlo en ejecución:

- Una computadora con Windows, macOS o Linux con la [app de escritorio](desktop-app.md). Luego sigue [Permitir que se conecten otros dispositivos](desktop-app.md#let-other-devices-connect).
- Un servidor doméstico o una computadora con [Docker o Podman](containers.md).
- Una instalación anterior: [Windows](windows.md), [macOS o Linux](macos-linux.md) o [Termux en Android](android-termux.md).

La [app de Android](android-app.md) y la [app para iPhone y iPad](iphone-app.md) no pueden dar servicio a otros dispositivos.

<a id="quick-path"></a>
<a id="connect-from-safari"></a>
<a id="find-the-address-yourself"></a>

## Abrir Marinara en Safari

1. Sigue [Acceder desde un teléfono o una tableta](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet) en el dispositivo servidor: configura un inicio de sesión y busca la dirección en **Settings → Advanced → Access** (Configuración → Avanzado → Acceso). Si no muestra ninguna dirección, consulta [Encontrar la dirección por tu cuenta](../REMOTE_ACCESS.md#find-the-address-yourself).
2. En tu iPhone o iPad, escanea el código QR con la cámara, o abre **Safari** y ve a la dirección, por ejemplo `http://192.168.1.42:7860`.
3. Inicia sesión con el usuario y la contraseña del servidor. Si en su lugar ves una página de configuración, escribe el código de configuración de un solo uso del registro del servidor y elige un usuario y una contraseña.

Se carga la pantalla de inicio de Marinara. No uses `127.0.0.1` en tu iPhone o iPad. Esa dirección significa el propio iPhone. Para conectarte desde otra red, usa [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

Si no funcionó: verifica que el servidor siga corriendo y que ambos dispositivos estén en la misma red o en Tailscale. Revisa la dirección IP y el puerto. Consulta [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

<a id="add-to-home-screen"></a>

## Agregar a la pantalla de inicio

1. Abre tu servidor de Marinara en **Safari**.
2. Toca el botón Compartir, el icono cuadrado con una flecha que apunta hacia arriba.
3. Desplázate hacia abajo en la hoja para compartir y toca **Add to Home Screen** (Agregar a pantalla de inicio).
4. Cambia el nombre si quieres y luego toca **Add** (Agregar).

Aparece un icono de Marinara en tu pantalla de inicio. Tócalo para abrir Marinara en su propia ventana, sin la barra de direcciones de Safari.

## Usa HTTPS si la app falla

Una PWA funciona mejor sobre HTTPS, una conexión segura que empieza con `https://`. Una dirección `http://` simple funciona en Safari. Algunas versiones de iOS y iPadOS limitan una app de la pantalla de inicio en una dirección `http://` simple. Si eso pasa, sirve Marinara sobre HTTPS, o guárdala como marcador de Safari.

Tailscale por sí solo no convierte una dirección en HTTPS. Usa una configuración de Tailscale que sirva HTTPS, o pídele al dueño del servidor que ponga Marinara detrás de HTTPS. Consulta [Acceso remoto](../REMOTE_ACCESS.md#serving-over-https).

<a id="clearing-and-reinstalling-the-pwa"></a>

## Borrar y reinstalar la PWA

A veces Safari conserva una versión anterior de la app, o la app guardada se queda atascada. Reinstalarla suele arreglar esto. Tus chats, personajes y ajustes están en el servidor, así que reinstalar no los elimina.

1. Mantén presionado el icono de Marinara en tu pantalla de inicio.
2. Toca la opción para quitar la app y luego confirma.
3. Abre la app **Settings** (Configuración) en tu iPhone o iPad.
4. Toca **Safari**. En versiones más nuevas de iOS y iPadOS, puede estar dentro de **Apps**, luego **Safari**.
5. Toca **Advanced** (Avanzado) y luego **Website Data** (Datos de sitios web).
6. Encuentra la entrada de tu dirección de Marinara. Si no la ves, toca **Show All Sites** (Mostrar todos los sitios).
7. Desliza hacia la izquierda sobre la entrada y toca **Delete** (Eliminar).
8. Abre Marinara otra vez en **Safari** y agrégala de nuevo a la pantalla de inicio, con los pasos de arriba.

## Solución de problemas

**La página no carga en Safari.** Verifica que el servidor esté corriendo, que ambos dispositivos estén en la misma red o en Tailscale, y que la dirección IP y el puerto `7860` sean correctos. Consulta [Acceso remoto](../REMOTE_ACCESS.md) y [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md).

**Safari muestra una página de inicio de sesión o de configuración tras una actualización.**

- Inicia sesión en `/login` con el usuario y la contraseña del servidor.
- Si no existe ningún inicio de sesión, escribe en la página de configuración el código de configuración de un solo uso del registro del servidor.
- Si el servidor no imprime ningún código, define el inicio de sesión en el dispositivo del servidor en **Settings → Advanced → Access**.
- Un **403** puede significar que tu iPhone no está en `IP_ALLOWLIST`. El dueño del servidor cambia esa lista.
- La PWA no puede restablecer el inicio de sesión del servidor. El propietario del servidor puede restablecerlo: consulta [Opción 1: inicio de sesión](../REMOTE_ACCESS.md#option-1-login-recommended).

Consulta [Bloqueado después de actualizar](../REMOTE_ACCESS.md#locked-out-after-updating).

**Safari sigue mostrando una compilación antigua.** Recarga la página. Si aún se ve antigua, reinstala la PWA con los pasos de arriba.

**La app de la pantalla de inicio se cierra o queda en blanco durante una generación.** Ábrela otra vez y vuelve al chat. Un servidor que funciona correctamente sigue trabajando: las respuestas del chat y las solicitudes de imagen de Illustrator siguen ejecutándose en el servidor, y el chat reabierto se actualiza cuando terminan. **Stop** sigue cancelando la generación del chat seleccionado. Si la pantalla en blanco sigue volviendo, infórmalo con tus Support diagnostics.

**Un banner rojo dice que los guardados fallarán en silencio.** Esto es una advertencia de confianza de red del servidor, no un problema de tu iPhone o iPad. El dueño del servidor necesita confiar en tu dirección. Consulta [Acceso remoto](../REMOTE_ACCESS.md#why-is-my-save-blocked-csrf).

**Las acciones privilegiadas están bloqueadas.** Algunas acciones de mantenimiento necesitan el secreto de administrador (una segunda contraseña) del dueño del servidor. Guárdalo en tu iPhone o iPad en **Settings → Advanced → Server & updates → Admin access** (Configuración → Avanzado → Servidor y actualizaciones → Acceso de administrador). Consulta [Acceso remoto](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).

## Guías relacionadas

- [Guía de instalación de la app para iPhone y iPad](iphone-app.md)
- [Acceso remoto: inicio de sesión y lista de IP permitidas](../REMOTE_ACCESS.md)
- [Preguntas frecuentes](../FAQ.md)
- [Solución de problemas de Marinara Engine](../TROUBLESHOOTING.md)
- [Guía de instalación en Android (Termux)](android-termux.md)
