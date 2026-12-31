# Solución de problemas de Marinara Engine

Busca tu síntoma y sigue la solución. La mayoría de los problemas se resuelven si reinicias Marinara.

- **App de escritorio:** elige **Quit Marinara Engine** (Salir de Marinara Engine) en el menú del icono de la bandeja y luego vuelve a iniciar la app. En un escritorio de Linux sin iconos en la bandeja, pulsa <kbd>Ctrl</kbd>+<kbd>Q</kbd> en la ventana.
- **App de Android y app para iPhone y iPad:** quítala de la lista de apps recientes deslizándola y luego vuelve a abrirla. Si la app está conectada a otro dispositivo, reinicia Marinara en ese dispositivo.
- **Otras instalaciones:** usa el lanzador (`start.bat`, `start.sh` o `start-termux.sh`).

## Primeras cosas que probar

1. Haz una recarga forzada de la página: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> en Windows o Linux, <kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> en una Mac.
2. Mira la consola del servidor (la ventana de terminal que ejecuta Marinara) por si aparecen líneas de error en rojo. Normalmente nombran el problema real. Si el servidor se ejecuta en otro lugar (un NAS, un VPS o Docker), abre **Settings → Advanced → Open console** (Configuración → Avanzado → Abrir consola) para leer las mismas líneas en la aplicación. La app de escritorio no tiene ventana de consola. Escribe las líneas en `logs/server.log`, en su [carpeta de datos](installation/desktop-app.md#find-your-data-and-settings).
3. Para pedir ayuda, activa primero **Debug mode** (Modo de depuración). Consulta [Cómo obtener más ayuda](#get-more-help).

<a id="my-character-does-not-reply"></a>

## Mi personaje no responde

Revisa esto en orden.

1. Busca un aviso (un mensaje breve en la parte superior de la pantalla). Normalmente nombra el problema. Consulta [Errores de conexión y de generación](#connection-and-generation-errors).
2. Comprueba que el chat tiene una cuenta y un modelo: abre **Chat settings** (Ajustes del chat) y mira la conexión. Si no hay ninguna, añade una cuenta en **Connections** (Conexiones). Consulta [Conectar a un proveedor de IA](connections/connecting-to-a-provider.md).
3. Comprueba que la API key (clave de API) es correcta y que la cuenta tiene crédito. Una clave incorrecta o un saldo vacío son una causa habitual.
4. Comprueba el nombre del modelo y, en un servidor local como Ollama o LM Studio, que el servidor esté en marcha.
5. Envía tu mensaje de nuevo, o elige otro modelo.

Si nada funciona, activa **Debug mode** y lee la consola del servidor. Consulta [Cómo obtener más ayuda](#get-more-help).

<a id="app-not-loading-on-mobile--another-device"></a>

## La app no carga en un teléfono u otro dispositivo

Un teléfono, una tablet u otra computadora no puede abrir Marinara. Para los pasos de configuración, consulta [Acceso desde un teléfono o una tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

Lo más frecuente es una de estas tres causas:

- **Dirección.** La página agota el tiempo de espera. El servidor escucha en `127.0.0.1` (solo esta computadora) a menos que se configure `HOST=0.0.0.0`. Los lanzadores lo configuran. Con `pnpm start` o la app de escritorio, configúralo tú. Para la app de escritorio, consulta [Permitir que otros dispositivos se conecten](installation/desktop-app.md#let-other-devices-connect). Para Docker, publica el puerto: consulta [Abrir Marinara desde otro dispositivo](installation/containers.md#open-marinara-from-another-device). Un Marinara que se ejecuta en la app de Android o la app para iPhone y iPad responde solo a esa app.
- **Red.** Ambos dispositivos deben estar en la misma red Wi-Fi, y ningún firewall debe bloquear el puerto. El puerto predeterminado es `7860`, o tu `PORT`.
- **Inicio de sesión.** La página dice **Access blocked** (Acceso bloqueado) o devuelve **403**. Configura un inicio de sesión con el código de configuración de un solo uso del registro del servidor, o en **Settings → Advanced → Access** (Configuración → Avanzado → Acceso). Consulta [Opción 1: inicio de sesión](REMOTE_ACCESS.md#option-1-login-recommended). Si `IP_ALLOWLIST` está configurado, añade la dirección del dispositivo a la lista o elimina ese ajuste: un dispositivo que no está en la lista recibe un **403** incluso con un inicio de sesión.

Más causas:

- **Proxy o túnel en la misma máquina.** Un proxy inverso o un túnel en la misma máquina necesita el inicio de sesión, y debe añadir un encabezado de reenvío como `X-Forwarded-For`. nginx y HAProxy no añaden uno de forma predeterminada; consulta [Añadir un encabezado de reenvío](REMOTE_ACCESS.md#add-a-forwarding-header). El tráfico directo por Tailscale es de confianza de forma predeterminada. Las visitas a través de Tailscale Serve o Funnel cuentan como reenviadas por un proxy y necesitan el inicio de sesión. El tráfico del puente Docker del mismo host solo es de confianza mientras no haya ningún inicio de sesión, `IP_ALLOWLIST` ni `TRUSTED_AUTH_PROXY` configurados.
- **Nombre personalizado para esta computadora.** Una visita a través de un nombre que apunta a `127.0.0.1` en `/etc/hosts` cuenta como reenviada por un proxy. Usa en su lugar `localhost`, `127.0.0.1`, el nombre de host de la máquina o un nombre `*.localhost`.
- **Too many wrong passwords (Demasiadas contraseñas incorrectas).** Espera 15 minutos y luego inicia sesión. ¿Olvidaste la contraseña? Ejecuta `node scripts/reset-login.mjs` en la carpeta de Marinara de la computadora que ejecuta Marinara. En Docker, ejecuta `docker exec <container> node scripts/reset-login.mjs`. Reiniciar el servidor también le permite volver a intentarlo.
- **Untrusted request host (Host de solicitud no confiable).** Para un dominio público o de proxy inverso, añade su nombre de host exacto a `TRUSTED_HOSTS` en `.env`. Las direcciones IP directas se siguen aceptando.
- **Marinara pide iniciar sesión con un nombre local.** Un dispositivo de `IP_ALLOWLIST`, de Tailscale o que deja entrar un indicador de [bypass de red privada](REMOTE_ACCESS.md#private-network-bypass-reference) se salta la contraseña solo cuando abre Marinara con una dirección IP, el propio nombre de esta computadora o un nombre de `TRUSTED_HOSTS`. Los demás nombres `.local`, `.home.arpa` y de una sola etiqueta necesitan el inicio de sesión. Abre Marinara con su dirección IP, o añade el nombre a `TRUSTED_HOSTS` en `.env`. En Docker, añade el nombre de LAN que uses. El registro del servidor indica el dispositivo y el nombre.
- **Demasiados secretos de admin incorrectos.** Tras 10 secretos de admin incorrectos distintos en 15 minutos, las acciones de riesgo desde ese dispositivo fallan con **429 Too Many Requests** (429 Demasiadas solicitudes). Espera 15 minutos, o reinicia el servidor, y luego escribe el secreto correcto en **Admin access**.
- **Acciones de riesgo bloqueadas** (copias de seguridad, borrado de datos, actualizaciones) desde ese dispositivo. Crea un secreto de administrador en la propia computadora del servidor y guárdalo en el otro dispositivo. Consulta [Acceso de administrador](REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- <a id="installing-as-a-pwa-on-android-chrome-fails-behind-a-login"></a>**Chrome en Android no permite instalar Marinara como app cuando hay un inicio de sesión.** Usa una dirección HTTPS, inicia sesión y recarga después de actualizar Marinara. La app solicita su manifiesto con credenciales, así que el inicio de sesión puede seguir activado. Si la instalación sigue sin estar disponible, comprueba que tu proxy sirva `/manifest.json` como JSON, no como una página de inicio de sesión o un error.

Consulta [Acceso remoto](REMOTE_ACCESS.md) y las [Preguntas frecuentes](FAQ.md). Si te quedaste bloqueado después de una actualización, consulta [Bloqueado después de actualizar](REMOTE_ACCESS.md#locked-out-after-updating).

## Guardado bloqueado, o ajustes que no persisten

Un guardado parece funcionar, pero se revierte al recargar. La protección entre sitios (CSRF) lo está bloqueando porque no confía en esta dirección del navegador. Verás un banner rojo que dice que los guardados fallarán en silencio, o un aviso titulado **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected** o **Save blocked: origin not trusted**.

Loopback, las direcciones de red privada, Tailscale y el puente Docker son de confianza automáticamente. Esto ocurre sobre todo con una IP pública o un nombre de dominio. Añade la dirección a `CSRF_TRUSTED_ORIGINS` en `.env`, separando las direcciones con comas. El banner tiene un botón **Copy** (Copiar) que rellena la línea. No hace falta reiniciar.

```bash
CSRF_TRUSTED_ORIGINS=http://203.0.113.10:7831,https://chat.example.com
```

<a id="connection-and-generation-errors"></a>

## Errores de conexión y de generación

Los errores de generación aparecen como un aviso en la parte superior de la pantalla. El aviso nombra el motivo y permanece el tiempo suficiente para copiarlo.

| Mensaje o síntoma | Solución |
| --- | --- |
| **No API connection configured for this chat** | El chat no tiene ninguna cuenta. Añade una en **Connections** y luego elígela para el chat. Consulta [Conectar a un proveedor de IA](connections/connecting-to-a-provider.md). |
| El modelo no acepta un parámetro | Abre **Chat settings → Advanced parameters** (Ajustes del chat → Parámetros avanzados) y desactiva el interruptor junto al parámetro que nombra el aviso. |
| El modelo dice que un parámetro es obligatorio | Activa el interruptor de ese parámetro. |
| **This model's chat template needs user and assistant messages to take turns** | Algunos modelos locales, como los modelos basados en Mistral en llama.cpp, necesitan mensajes que se alternen. Marinara combina los mensajes consecutivos y lo intenta una vez más. Si persiste, establece **Post-processing messages** (Posprocesamiento de mensajes) en **Single user message** (Un solo mensaje de usuario) en **Chat settings → Advanced parameters**, o sirve el modelo con una plantilla de chat menos estricta. |
| **The AI returned an empty response. Try sending your message again.** | Envía de nuevo. Si se repite, prueba otro modelo u otra cuenta. |
| **The model declined this request** (El modelo rechazó esta solicitud) | El modelo se negó a escribir esta respuesta. En Game mode, consulta [El modelo rechaza un turno](game/getting-started.md#the-model-declines-a-turn). En otros modos, vuelve a intentarlo y luego prueba otro modelo, preset o tarjeta de personaje. |
| **A generation is already in progress for this chat** | Todavía hay una respuesta en streaming. Espera, o haz clic en **Stop** (Detener), y luego vuelve a intentarlo. |
| **No connections are marked for the random pool** | El chat usa **Shuffle** (Aleatorio), pero no hay ningún modelo en el grupo. Elige **Add to Shuffle** (Añadir a Shuffle) en el menú **⋯** de un modelo, o elige un modelo para el chat. Consulta [Shuffle](connections/organizing-connections.md#shuffle). |
| Todos los mensajes fallan con un error de red, y tu computadora solo llega a internet a través de un proxy | Indícale el proxy a Marinara. Consulta [Proxy HTTP saliente](CONFIGURATION.md#outbound-http-proxy). |

## Después de una actualización

Problemas justo después de una actualización, primero en palabras sencillas:

- La pantalla está en blanco o se ve antigua: consulta [Pantalla en blanco, desactualizada o con aspecto antiguo](#blank-stale-or-old-looking-screen) y [Página en blanco o JavaScript servido como HTML después de una actualización](#blank-page-or-javascript-served-as-html-after-an-update).
- Parece que faltan chats o presets (ajustes guardados): consulta [Los datos parecen faltar después de una actualización](#data-seems-missing-after-an-update). Tus datos casi siempre siguen en el disco.
- Los chats se ven vacíos después de volver a una versión anterior: consulta [Los chats no muestran mensajes después de cambiar a una versión anterior](#chats-show-no-messages-after-switching-to-an-older-version).

<a id="blank-stale-or-old-looking-screen"></a>

### Pantalla en blanco, desactualizada o con aspecto antiguo

El servidor está en marcha, pero el navegador muestra una página en blanco, o la app se ve antigua después de una actualización. El navegador conserva una copia en caché de la app web.

1. Haz una recarga forzada.
2. Si eso no ayuda, abre **Settings → Advanced → Server & updates** (Configuración → Avanzado → Servidor y actualizaciones) y haz clic en **Refresh app** (Refrescar app).

**Refresh app** recarga la versión actual de la página y conserva tus datos. Consulta [Recargar la app en tu navegador](UPGRADING.md#refresh-the-app-in-your-browser).

<a id="blank-page-or-javascript-served-as-html-after-an-update"></a>

### Página en blanco o JavaScript servido como HTML después de una actualización

Un error como "Failed to load module script" con el tipo `text/html` significa que el navegador pidió un archivo JavaScript que falta en la compilación. Borrar tus datos no lo soluciona.

1. Detén el servidor.
2. Vuelve a ejecutar `start.bat`, `start.sh` o `start-termux.sh`. El lanzador recompila los archivos incompletos del cliente antes de arrancar. En una instalación manual, ejecuta primero `pnpm build` desde la raíz del repositorio.
3. Si la página sigue en blanco, haz una recarga forzada o prueba una ventana privada.

Si sigue fallando, informa la URL completa del archivo que falla, el estado HTTP, el Content-Type y la primera línea de la respuesta, junto con la salida del lanzador.

<a id="data-seems-missing-after-an-update"></a>

### Los datos parecen faltar después de una actualización

No borres ninguna carpeta de datos. Marinara guarda los datos activos en una carpeta `storage` dentro de su carpeta de datos. Busca `storage` en `packages/server/data/` y en `data/`. La app de escritorio tiene su carpeta de datos [en otro lugar](data/where-data-is-stored.md#find-the-data-folder). El servidor imprime en el arranque las carpetas que resolvió.

<a id="chats-show-no-messages-after-switching-to-an-older-version"></a>

### Los chats no muestran mensajes después de cambiar a una versión anterior

Las versiones nuevas de Marinara guardan los registros de cada chat —mensajes, swipes (respuestas alternativas), recuerdos, imágenes— en archivos propios, lo que acelera el guardado de chats largos. Las versiones antiguas no pueden leer esa estructura, así que los chats se ven vacíos. Los datos siguen en el disco.

Marinara bloquea los cambios evidentes a versiones anteriores. El lanzador omite una actualización automática que instalaría una versión incompatible, y el actualizador de la app muestra un error que apunta aquí.

Si actualizaste y luego volviste a una versión anterior, restaura la copia de seguridad que hiciste antes de la actualización. Consulta [Volver a una versión anterior](UPGRADING.md#downgrading-to-an-older-version), donde también se explican los formatos de almacenamiento.

El siguiente comando funciona solo con datos en un formato de almacenamiento anterior al 8. Convierte la estructura de archivos de chat:

1. Detén el servidor de Marinara.
2. Desde la carpeta de Marinara, ejecuta:

   ```bash
   node scripts/protect-launcher-data.mjs unshard
   ```

3. Cambia a la versión anterior e iníciala.

El comando reconstruye la estructura de un solo archivo a partir de los archivos por chat. No se borra nada. Los archivos por chat se quedan en carpetas llamadas `<table>.post-unshard-<timestamp>`, y los originales `.pre-shard` que haya se conservan. Cuando vuelvas a actualizar, Marinara convertirá de nuevo tus datos.

En Docker o Podman, los datos están en el volumen `marinara-data`. Detén el contenedor, ejecuta el comando de abajo y luego inicia la imagen anterior:

```bash
docker compose run --rm marinara node scripts/protect-launcher-data.mjs unshard
```

## Problemas de instalación y arranque

### Escritorio: JavaScript heap out of memory en la comprobación de tipos del cliente

La compilación se detiene y dice `The client type-check needs about 2.5 GiB of Node.js heap`. El límite de tu `NODE_OPTIONS` es demasiado pequeño, y la compilación respeta el límite que fijaste. Sube `--max-old-space-size` a 2560 o más. Si `NODE_OPTIONS` contiene `--max-old-space-size-percentage`, sube ese en su lugar, porque anula al otro. O quita ambas opciones. Luego vuelve a ejecutar el lanzador. Tus datos no se tocan.

### El servidor no vuelve después de Restart server

Inicia Marinara con `start.bat`, `start-local.bat`, `start.sh`, `start-termux.sh` o `pnpm start`. Estos mantienen el servidor vinculado a su lanzador e inician un reemplazo cuando el proceso anterior termina. El reinicio desde la app cierra las conexiones persistentes después de cuatro segundos y fuerza la salida después de ocho. Una salida forzada puede interrumpir escrituras pendientes. Las ejecuciones directas con `node` y los procesos que vigilan archivos durante el desarrollo no se reemplazan: detenlos y vuelve a iniciarlos tú. En Docker, la imagen oficial inicia el servidor nuevo en el mismo contenedor. En Windows, pulsa <kbd>Ctrl</kbd>+<kbd>C</kbd> en la consola del lanzador y espera a **Shutdown complete** (Apagado completado) antes de cerrarla.

No inicies un segundo servidor con la misma carpeta de datos mientras el primero siga en ejecución. Detén primero cualquier proceso que haya quedado.

### El navegador se abre antes de que termine el inicio

Actualiza y reinicia con el lanzador. El lanzador abre el navegador solo cuando el servidor informa que está listo. Si el inicio falla, no se abre ninguna pestaña, así que conserva el error de la terminal. Para abrir la app por tu cuenta, fija `AUTO_OPEN_BROWSER=false`.

### Windows: error EPERM o de firma de corepack al instalar pnpm

pnpm es el gestor de paquetes que Marinara usa para instalar su código. `EPERM: operation not permitted` o un error de firma de corepack significa que corepack no pudo escribir en la carpeta de instalación de Node. Prueba una solución y luego vuelve a ejecutar el lanzador:

1. Haz clic derecho en tu terminal, elige **Run as administrator** (Ejecutar como administrador) y ejecuta el lanzador.
2. Instala pnpm tú mismo: `npm install -g pnpm@12.15.0`
3. En una terminal de administrador, actualiza corepack: `npm install -g corepack`

### Error de versión de pnpm, o `'pnpm' is not recognized`

Marinara usa pnpm 12.15.0. El lanzador obtiene la versión correcta por ti, y no hace falta reemplazar primero una versión global anterior de pnpm. Actualiza Marinara (`git pull` en su carpeta si el lanzador no puede) y luego vuelve a ejecutar el lanzador. Si sigue fallando, instala la versión exacta y vuelve a ejecutar el lanzador:

```bash
npm install -g pnpm@12.15.0
```

### Linux: ERR_PNPM_ENAMETOOLONG durante la instalación

Una instalación anterior dejó rutas de carpeta largas. Desde la carpeta de Marinara, ejecuta:

```bash
rm -rf node_modules .pnpm .pnpm-store
```

Luego vuelve a ejecutar `./start.sh`. En una instalación manual, ejecuta `pnpm install`.

## Problemas con el modelo integrado

El **Built-in model** (Modelo integrado) se ejecuta en tu computadora sin API key. Algunos mensajes de error lo llaman sidecar. Para la configuración, consulta [Configuración del modelo integrado](connections/local-model.md).

- **Sidecar runtime install is disabled.** En tu propia computadora, fija `SIDECAR_RUNTIME_INSTALL_ENABLED=true` en `.env`. Desde otro dispositivo, guarda primero tu secreto de administrador en **Settings → Advanced → Server & updates → Admin access**.
- **La descarga o la configuración del modelo falla desde otro dispositivo** (una dirección de red o Docker). Puede que también necesite el secreto de administrador. En tu propia computadora no lo necesita.
- **Desajuste de tamaño o de SHA-256** en un archivo incluido de llama.cpp, MLX o uv. Marinara rechazó el archivo antes de usarlo. Actualiza o reinstala Marinara y vuelve a intentarlo. No descomprimas, edites ni eludas el archivo.

## Memoria y resúmenes

### Memory recall no recuerda nada

**Memory recall** busca mensajes anteriores que ya no caben en el prompt y vuelve a agregar los más relevantes. Mientras todo el chat quepa en la ventana de contexto, no agrega nada. Consulta [Qué agrega Memory recall](agents/memory.md#what-memory-recall-adds).

1. Abre **Chat settings → Memory recall** y confirma que **Enable memory recall** está activado.
2. Abre **Access memories for this chat**. En **Memories for this chat**, mira el estado de cada fragmento.
3. **Waiting for vector** significa que la memoria todavía se está procesando. Espera y luego vuelve a chatear.
4. **Embedding unavailable** significa que ninguna fuente de embeddings funciona. Configura una cuenta de embeddings o deja que se cargue el modelo integrado. Para usar una sola fuente en todos los chats, elígela en la tarea **Embeddings** de la pestaña **Jobs** (Tareas) de **Connections**.

Una memoria necesita al menos 5 mensajes nuevos antes de crearse. Recall solo muestra las memorias que coinciden de cerca con tu nuevo mensaje, así que puede no devolver nada incluso cuando existen memorias.

### Advanced memory indica que hay escenas que necesitan atención

Un punto fijo en el botón **Chat settings**, o un aviso de que Advanced memory encontró problemas, significa que algunas memorias de escenas no están claras, están desactualizadas o faltan.

1. Abre **Chat settings → Memory recall**, o haz clic en **Fix** (Reparar) en el aviso.
2. Haz clic en **Fix**. Repara todas las escenas que puede con el Helper model (modelo auxiliar) y nunca cambia los resúmenes que editaste.
3. Selecciona cada número de escena bajo **need your review** (necesitan tu revisión), revisa su texto y sus personajes en **Access memories for this chat** y haz clic en **Save correction** (Guardar corrección).

Si **Fix** se detiene con un error, revisa la cuenta del Helper model y luego haz clic en **Resume processing** (Reanudar el procesamiento) o de nuevo en **Fix**. Consulta [Reparar problemas de memoria](agents/advanced-memory.md#fixing-memory-problems).

### Los resúmenes no se generan

Los resúmenes necesitan una cuenta de texto que funcione.

- Modo Roleplay: abre **Chat settings → Chat summary**, confirma que hay una cuenta establecida y usa **Backfill summary** para poner al día un chat más antiguo.
- Modo Conversation: abre **Automatic summarization** y usa **Backfill** para reintentar los días que fallaron.
- Si tu chat requiere aprobación de escritura del agente, un resumen de IA espera tu revisión.
- Un resumen que sigue fallando, por ejemplo por una API key incorrecta, se reintenta más tarde. Corrige la cuenta y luego usa **Backfill**.

## Problemas con los agentes descargables

- **Agent organizer no puede acceder al catálogo.** Los agentes instalados siguen funcionando sin conexión. Comprueba que la computadora que ejecuta el servidor pueda acceder al catálogo de [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) en `raw.githubusercontent.com` por HTTPS. Cuando se restablezca la conexión, haz clic en **Try again** (volver a intentar) o elige **Refresh catalog** (actualizar catálogo).
- **Un mapa o una llamada instalados no aparecen.** Cierra Marinara por completo e inícialo de nuevo. Estos paquetes permanecen en **Restart required** hasta el siguiente arranque. Los juegos del modo Conversation se activan de inmediato. Si la instalación falló, refresca el catálogo y comprueba que el juego aparece como listo. Añadir un juego en la configuración de **Commands** de un chat solo es necesario para que los personajes puedan iniciarlo por sí mismos, no para su comando slash manual.
- **La primera migración de paquetes no puede terminar.** No borres `data/capability-packages` ni tus datos de chat. Marinara lo reintenta en el siguiente arranque, y tus selecciones de chat siguen guardadas.
- **`data/capability-runtime-snapshots` o `data/capability-packages/versions` muy grandes.** No hace falta limpiarlos. Marinara elimina las copias antiguas al arrancar y conserva la versión actual y la anterior de cada agente.
- **Se rechaza la descarga de un paquete.** El checksum, la lista de archivos, el rango de versiones de Marinara o las rutas del archivo comprimido no coinciden con el catálogo oficial. Actualiza Marinara, refresca el catálogo y vuelve a intentarlo. No extraigas un artefacto a mano dentro de la carpeta de datos.
- **Actualizaciones.** Las actualizaciones de agentes nunca se aplican en el arranque. Marinara pregunta primero. **Not now** (Ahora no) conserva la versión instalada, y **Update** (Actualizar) sigue disponible en **Agents → Agent organizer** (Agentes → Organizador de agentes). Una actualización fallida deja la versión instalada en su lugar. Un runtime del servidor que falla su comprobación de arranque vuelve a la versión anterior.

## Problemas del Card browser

El **Card browser** busca en sitios públicos de personajes. Ábrelo con el botón **Download** (Descargar) en la parte superior del panel **Characters** (Personajes) o **Personas**.

- **JannyAI muestra un bloqueo de Cloudflare.** Visita el sitio de JannyAI una vez en el mismo navegador para superar el desafío y luego vuelve a intentarlo.
- **El inicio de sesión de Pygmalion deja de funcionar después de reiniciar.** Es lo esperado. Ese inicio de sesión vive solo en la memoria del servidor. Abre la ventana de inicio de sesión y pega tu token de nuevo.
- **CharacterTavern muestra un aviso en lugar de resultados.** Es lo esperado. Su nuevo sitio web ya no ofrece la conexión que usaba Marinara. Descarga la tarjeta desde character-tavern.com e importa el archivo.

## Problemas de generación de medios

### La limpieza del fondo del sprite tiene dificultades con una escena compleja

Los sprites generados normalmente usan transparencia nativa o un fondo plano que Marinara elimina. Una habitación fotografiada, un decorado detallado, sombras marcadas o colores que coinciden con el fondo pueden necesitar el respaldo opcional con IA:

```bash
pnpm backgroundremover:install
```

Luego reinicia Marinara y haz clic en **Reapply cleanup** en la ventana de generación de sprites. Marinara prueba primero la limpieza integrada y usa el modelo de IA solo cuando el borde no se ve uniforme. Si la instalación falla:

- Confirma que tienes instalado Python 3.9 a 3.11. Las versiones más nuevas pueden forzar compilaciones nativas lentas.
- Ejecuta `pnpm backgroundremover:reinstall`.
- Para omitir el respaldo con IA mientras solucionas el problema, fija `SPRITE_BACKGROUND_REMOVAL_ENGINE=builtin` en `.env`.

### Los storyboards del Game mode o de Roleplay no aparecen

Los storyboards convierten la narración terminada en imágenes de fotograma clave y clips opcionales. Consulta la [Guía del agente Storyboard](game/storyboard.md) y [Game mode: primeros pasos](game/getting-started.md).

- Instala **Storyboard** desde **Agents → Agent organizer** y luego activa **Enable agents** (Activar agentes) y **Enable storyboards** (Activar storyboards) para el chat.
- Los fotogramas clave necesitan una cuenta de imagen. Los clips también necesitan una cuenta de video.
- Modo Game, automático: abre **Chat settings → Agents → Storyboards** y confirma que **Automatic storyboard illustrations** está activado. Activa **Automatic storyboard animations** para tener clips.
- Video de escena manual: abre **Chat settings → Gallery**, genera o sube una imagen y luego usa **Video** o **Animate illustration** (Animar ilustración). Revisa la pestaña **Videos**.
- Modo Roleplay: añade el agente **Storyboard** al chat. Elige **Still images** o **Animations**, fija **Messages per episode** y elige la cuenta de imagen. **Manual only** se ejecuta desde **Create storyboard** en la sección **Gallery** de **Chat settings**.
- Si un prompt personalizado funciona mejor con todos los personajes combinados, desactiva **Use NovelAI character prompts**.
- Los servicios lentos pueden agotar el tiempo de espera. Sube `IMAGE_GEN_TIMEOUT_MS` o `VIDEO_GEN_TIMEOUT_MS` en `.env` y luego reinicia Marinara.
- Si ves `Outbound response exceeded 31457280 bytes`, la respuesta del servicio de imágenes superó el límite predeterminado de 30 MiB para las respuestas que Marinara lee en la memoria. ComfyUI puede llegar a este límite cuando incrusta el flujo de trabajo o las imágenes de referencia en el archivo. Desactiva los metadatos en ComfyUI, o sube `IMAGE_GEN_MAX_RESPONSE_BYTES` en `.env` y reinicia Marinara. Consulta [Tiempos de espera y límites de las respuestas de imagen](CONFIGURATION.md#timeouts) para ver los límites aparte de las imágenes 4K que llegan con streaming desde la API nativa de Gemini.

### La generación del mundo del Game mode muestra un error de JSON

Si el modelo devuelve JSON roto (texto estructurado), Marinara abre una ventana como **Repair game setup JSON** en lugar de descartar el turno.

1. Corrige los corchetes, las comas o los campos en el editor. El banner dice **JSON is valid.** cuando el texto se analiza correctamente.
2. Haz clic en **Format** para ordenar el diseño.
3. Haz clic en **Apply repaired JSON** para usarlo sin regenerar la respuesta.

## Voz, llamadas y TTS

- **Los personajes no hablan en una llamada.** La tarea **Voice** (Voz) no tiene modelo. Abre la pestaña **Jobs** (Tareas) en **Connections**, haz clic en **Voice** y elige un modelo de voz. Después haz clic en el icono de controles deslizantes que tiene al lado y elige una voz. Un personaje sin voz aparece solo como texto.
- **La voz se detiene con "No audio after N s".** Tu servidor de voz es más lento de lo que Marinara espera, algo habitual en un servidor local en una laptop. `N` es tu tiempo de espera actual. Sube **Request timeout (seconds)** (Tiempo de espera de la solicitud, en segundos) en **More** (Más) dentro de **Voice settings** (Ajustes de voz; el icono de controles deslizantes junto a **Voice** en la pestaña **Jobs**), o en la ventana **Edit model** (Editar modelo) del modelo de audio que indica el mensaje. Consulta [Tiempo de espera de la solicitud](media/tts-setup.md#request-timeout).
- **El micrófono no funciona.** Instala **Calls** desde **Agents → Agent organizer**. Luego abre **Connections**, busca **Local speech model** en la tarjeta **On this device**, elige un modelo Whisper y haz clic en **Download Whisper**. Firefox lo necesita porque no tiene reconocimiento de voz del navegador. Desinstalar Calls borra sus modelos Whisper. También puedes usar tu propio servidor: consulta [Usar tu propio servidor de speech-to-text](conversation/calls.md#use-your-own-speech-to-text-server).
- **"This device can't run the local model for this."** (Este dispositivo no puede ejecutar el modelo local para esto.) Android y las Mac con procesador Intel no pueden ejecutar los modelos pequeños de Marinara: su propia búsqueda, las voces integradas, el modelo de voz local y el lector de estado de ánimo de los avatares. El mensaje dice qué usar en su lugar, por ejemplo [tu propio servidor de speech-to-text](conversation/calls.md#use-your-own-speech-to-text-server). Una compilación Lite no incluye estos modelos, así que allí el mensaje dice que necesitan una instalación completa.

### El inicio de sesión de Spotify del Music DJ falla en una instalación remota o de red

El modo Spotify del agente Music DJ usa OAuth, un traspaso de inicio de sesión en el que Spotify te devuelve a una dirección de retorno (la redirect URI). Spotify solo acepta direcciones `https://` o `http://127.0.0.1`, y rechaza las direcciones IP de red normales.

- En localhost, el editor muestra un retorno de `127.0.0.1`. Regístralo con Spotify.
- Por HTTPS, el editor muestra tu retorno HTTPS. Registra ese.
- Si HTTPS termina más arriba y el host no coincide, fija `SPOTIFY_REDIRECT_URI` en `.env` con tu dirección de retorno pública.
- En una instalación de red con HTTP simple, la ventana emergente no puede cargar, pero su barra de direcciones contiene un código válido. Copia la URL completa, expande **Browser couldn't reach the callback?** debajo del botón Connect y pégala. La URL es válida durante 10 minutos.

La solución más limpia es servir Marinara por HTTPS.

## Horarios y hora

### Los horarios de Conversation o Noodle usan la zona horaria equivocada, o muestran `Etc/Unknown`

Para los horarios de Conversation, elige **Schedule timezone** en Conversation chat Settings o en el editor de horario de un personaje. **Use device** la restablece.

Para Noodle u otras tareas del servidor, elimina cualquier línea `TZ=` en blanco de `.env` y reinicia Marinara para que use la zona horaria del host. Para fijar una, usa un nombre IANA como `TZ=Europe/Warsaw`.

## Almacenamiento y datos

### El inicio dice que otro proceso puede estar usando el directorio de datos

Solo un servidor puede escribir en una carpeta de datos local. Si el inicio indica que **Another Marinara Engine process ... may be using** la carpeta, cierra el otro proceso de Marinara e inicia de nuevo.

Después de una caída o de mover un volumen de Docker, el inicio puede indicar **The storage writer lease ... is incomplete or invalid**, o nombrar un proceso que ya no existe.

1. Confirma que todos los procesos y contenedores de Marinara que usan esa carpeta de datos estén detenidos.
2. Elimina solo la carpeta `.writer-lease` que nombra el error.
3. Reinicia Marinara. No elimines la carpeta `storage` ni ningún archivo de tabla.

Marinara borra por sí solo la concesión que dejó un proceso caído en Linux, Android, contenedores y Windows cuando la carpeta de datos está en una unidad local. El paso manual es el respaldo para el almacenamiento en red o compartido, las unidades extraíbles y (en Windows) una computadora a la que se le cambió el nombre después de la caída.

<a id="cannot-access-a-network-or-external-folder"></a>

### No se puede acceder a una carpeta de red o externa

Marinara guarda tus datos solo en su carpeta de datos, y la importación de una carpeta de SillyTavern lee solo de las carpetas que el servidor permite. Un recurso compartido de red u otra unidad funciona si lo configuras de una de estas formas:

- **Tus datos están en un recurso compartido de red.** Apunta `DATA_DIR` en `.env` a una carpeta del recurso compartido y luego reinicia Marinara. Consulta [Almacenamiento](CONFIGURATION.md#storage). La app de escritorio ignora `DATA_DIR` en `.env` y tiene [su propia forma de mover la carpeta](installation/desktop-app.md#move-the-data-folder). Mueve toda la carpeta de datos: si enlazas una sola carpeta dentro de ella, como `avatars` o `backgrounds`, a otra unidad, sus imágenes no cargan y Marinara responde **Not found** para ellas.
- **Importas una carpeta de SillyTavern desde un recurso compartido.** Una ruta escrita debe estar dentro de la carpeta de inicio del usuario que ejecuta el servidor; si no, verás **Marinara can only read folders inside your home folder**. En la propia computadora del servidor, haz clic en **Browse** (Explorar) y elige la carpeta. También puedes añadir la carpeta a `IMPORT_ALLOWED_ROOTS` en `.env`, separada por comas, y reiniciar Marinara. Cuando ese ajuste está configurado, solo se permiten sus carpetas, incluso para una carpeta elegida, así que añade también tu carpeta de inicio si sigues importando desde ella.
- **El explorador de carpetas de la app abre tu carpeta de inicio.** Solo muestra las carpetas que están dentro de la carpeta de inicio, diga lo que diga `IMPORT_ALLOWED_ROOTS`. Un enlace dentro de la carpeta de inicio que lleva fuera de ella cuenta como fuera. Para un recurso compartido fuera de ella, añade su carpeta a `IMPORT_ALLOWED_ROOTS`, reinicia Marinara y luego escribe su ruta en **SillyTavern folder path** (Ruta de la carpeta de SillyTavern).
- **El recurso compartido está desconectado.** Vuelve a conectarlo antes de iniciar Marinara y luego inténtalo de nuevo.

### La copia de seguridad o la exportación devuelve 403

Las sesiones desde la misma computadora pueden hacer copias de seguridad sin un secreto de administrador. Las solicitudes desde otro dispositivo, una dirección de red, Docker, o un proxy o un túnel en la misma computadora lo necesitan. Créalo en **Settings → Advanced → Server & updates → Admin access** en la propia computadora del servidor, o fija `ADMIN_SECRET` en el servidor, y luego guarda el mismo valor en **Admin access** en el otro dispositivo. Para que loopback también lo requiera, fija `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`. Si `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false`, los visitantes reenviados obtienen la excepción local. Mantén activada esa protección para un proxy o un túnel públicos.

### La importación dice que el archivo no es un archivo ZIP legible

Marinara lee las tarjetas `.charx`, los paquetes `.marinara`, los paquetes de agentes y los repositorios de agentes personalizados como archivos ZIP. Rechaza un archivo comprimido dañado, o uno cuyo contenido no coincide con su lista de archivos, con **The file is not a readable ZIP archive** (o **Could not read .marinara package**). La causa habitual es una descarga incompleta: vuelve a descargar el archivo. Si creaste tú el archivo comprimido, vuelve a crearlo con la opción de comprimir de tu sistema, `zip` o 7-Zip.

**Package contains too many files** significa que un paquete de agente o un repositorio contiene más de 8.192 archivos. **.marinara package has too many entries** significa que un paquete `.marinara` contiene más de 8. Quita los archivos sobrantes y vuelve a intentarlo.

<a id="desktop-app-problems"></a>

## Problemas de la app de escritorio

Estos problemas son de la [app de escritorio](installation/desktop-app.md). Sus mensajes de error nombran el archivo de registro, `logs/server.log` en la carpeta de datos. Quita de él el texto privado antes de compartirlo.

| Mensaje o síntoma | Solución |
| --- | --- |
| **Marinara Engine could not start** (Marinara Engine no pudo iniciarse), y el puerto ya está en uso | Hay otro Marinara en ejecución. Ciérralo. O fija `PORT` en otro número en el archivo `.env` que nombra el mensaje. |
| **Marinara Engine cannot copy this data** (Marinara Engine no puede copiar estos datos) | El mensaje indica el motivo. Lo más frecuente es que el Marinara anterior siga en ejecución. Ciérralo y vuelve a intentarlo. |
| **Marinara Engine cannot find its data folder** (Marinara Engine no encuentra su carpeta de datos) | Conecta la unidad que contiene la carpeta y luego haz clic en **Try again** (Intentar de nuevo). Si moviste la carpeta, haz clic en **Indicar dónde está ahora**. |
| **Marinara Engine was not updated** (Marinara Engine no se actualizó) | El mensaje indica el motivo. Sigues teniendo la versión de antes, y nada en ella cambió. |
| **The newest release has no update file for this app** (La versión más reciente no tiene un archivo de actualización para esta app) | La versión todavía no tiene un archivo para tu sistema. Vuelve a intentarlo más tarde. |
| Tu teléfono no puede abrir Marinara | Al principio, la app solo responde a su propia computadora. Consulta [Permitir que otros dispositivos se conecten](installation/desktop-app.md#let-other-devices-connect). |
| La ventana está cerrada y no hay ningún icono en la bandeja | Vuelve a iniciar la app. Eso recupera la ventana. |
| Al usar el botón del micrófono aparece un error | La función Speech-to-text (voz a texto) no funciona en la ventana de la app. Elige **Open in browser** (Abrir en el navegador) en el menú del icono de la bandeja y dicta allí. |

> **Advertencia:** **Use the default folder** (Usar la carpeta predeterminada), en el mensaje sobre la carpeta de datos, abre Marinara con lo que haya en la carpeta predeterminada, que puede estar vacía. Después, la app deja de usar la otra carpeta.

<a id="android-app-problems"></a>

## Problemas de la app de Android

Estos problemas son de la [app de Android](installation/android-app.md), `marinara-engine-android-app.apk`. Para Marinara en Termux, consulta [Problemas de Termux](#termux-problems).

| Mensaje o síntoma | Solución |
| --- | --- |
| No hay ningún botón **Start Marinara Engine** (Iniciar Marinara Engine), y la pantalla te pide actualizar Android System WebView o Chrome | Actualiza en Google Play la app que indica y luego vuelve a abrir Marinara Engine. Hasta entonces, puedes conectarte a un Marinara en otro dispositivo. |
| **This phone's storage is full.** (El almacenamiento de este teléfono está lleno.) | Libera espacio y luego toca **Try again**. |
| **Marinara Engine stopped three times in a row** (Marinara Engine se detuvo tres veces seguidas) | Al teléfono le falta memoria. Cierra otras apps y luego toca **Try again**. |
| **Nothing answered there.** (Nada respondió allí.) | Comprueba que Marinara se ejecuta en el otro dispositivo, que deja entrar a otros dispositivos y que el teléfono está en la misma red. |
| **Android keeps the app off your network.** (Android no deja que la app acceda a tu red.) | Toca **Open the app's settings** (Abrir los ajustes de la app). En los permisos, permite **Nearby devices** (Dispositivos cercanos). Luego toca **Try again**. |
| **This phone does not trust the Engine's certificate.** (Este teléfono no confía en el certificado del Engine.) | Usa un certificado de una autoridad de confianza, o una dirección `http://` en tu red doméstica. |
| Una respuesta se corta cuando sales de la app | Consulta [Salir de la app durante una respuesta](installation/android-app.md#leave-the-app-during-a-reply). |
| La página de inicio de sesión de Google no se abre cuando inicias sesión a través de un proxy de inicio de sesión | Google solo muestra esa página en un navegador. Elige otra forma de iniciar sesión o usa el inicio de sesión propio de Marinara. |
| Un archivo JSON es demasiado grande para importarlo | En el Marinara del que viene, usa **Download backup** (Descargar copia de seguridad) y luego importa ese archivo ZIP. |
| `Import failed: ENOSPC: no space left on device` | La importación necesita más o menos el doble del tamaño del archivo en espacio libre. Libera espacio y vuelve a importar. |

<a id="iphone-and-ipad-app-problems"></a>

## Problemas de la app para iPhone y iPad

Estos problemas son de la [app para iPhone y iPad](installation/iphone-app.md). Si abres Marinara en Safari o desde un icono de la pantalla de inicio, consulta la [Guía de PWA para iOS / iPadOS](installation/ios-pwa.md).

| Mensaje o síntoma | Solución |
| --- | --- |
| No hay ningún botón **Start Marinara Engine** (Iniciar Marinara Engine), y la pantalla te pide actualizar iOS o iPadOS | Actualízalo en los ajustes del dispositivo, en **General → Software Update** (General → Actualización de software), y luego vuelve a abrir Marinara Engine. Hasta entonces, puedes conectarte a un Marinara en otro dispositivo. |
| **This phone's storage is full.** (El almacenamiento de este teléfono está lleno.) | Libera espacio y luego toca **Try again**. |
| **Marinara Engine stopped three times in a row** (Marinara Engine se detuvo tres veces seguidas) | Al dispositivo le falta memoria. Cierra otras apps y luego toca **Try again**. |
| **Nothing answered there.** (Nada respondió allí.) | Comprueba que Marinara se ejecuta en el otro dispositivo, que deja entrar a otros dispositivos y que el iPhone o iPad está en la misma red. |
| **This phone does not let the app reach your network.** (Este teléfono no deja que la app acceda a tu red.) | En los ajustes del dispositivo, abre **Privacy & Security → Local Network** (Privacidad y seguridad → Red local) y activa Marinara Engine. Luego toca **Try again** en la app. |
| **This phone opens http:// only on your own network** (Este teléfono solo abre http:// en tu propia red) | Usa una dirección IP, un nombre sin puntos o un nombre que termine en `.local`. Para cualquier otra dirección, usa `https://`. |
| **This phone does not trust the Engine's certificate.** (Este teléfono no confía en el certificado del Engine.) | Usa un certificado de una autoridad de confianza, o una dirección `http://` en tu red doméstica. |
| **This phone keeps the app off the camera.** (Este teléfono no deja que la app use la cámara.) | Toca **Open the app's settings** (Abrir los ajustes de la app) y activa la cámara, o escribe la dirección. |
| Una respuesta se corta cuando sales de la app | Consulta [Salir de la app durante una respuesta](installation/iphone-app.md#leave-the-app-during-a-reply). |
| La página de inicio de sesión de Google no se abre cuando inicias sesión a través de un proxy de inicio de sesión | Google solo muestra esa página en un navegador. Elige otra forma de iniciar sesión o usa el inicio de sesión propio de Marinara. |
| **Some API keys are needed again** (Algunas API keys se necesitan de nuevo) | Los datos vinieron de otro dispositivo sin la clave que desbloquea tus API keys. Vuelve a escribir cada una en **Connections** (Conexiones). |
| Un agente muestra "Not downloaded on this device. Get it again to use it." (No está descargado en este dispositivo. Vuelve a obtenerlo para usarlo.) | Descarga otra vez el agente en **Agent organizer** (Organizador de agentes). Sus datos siguen ahí. |
| Un archivo JSON es demasiado grande para importarlo | En el Marinara del que viene, usa **Download backup** (Descargar copia de seguridad) y luego importa ese archivo ZIP. |
| `Import failed: ENOSPC: no space left on device` | La importación necesita más espacio libre que el tamaño del archivo. Libera espacio y vuelve a importar. |

<a id="android-problems"></a>

<a id="termux-problems"></a>

## Problemas de Termux

Estos problemas son de Marinara en Termux, con o sin el APK para Termux, `marinara-engine-android.apk`. Aquí, "la app" significa el APK para Termux. Para la app de Android que no necesita Termux, consulta [Problemas de la app de Android](#android-app-problems).

<a id="android-app-stuck-on-connecting-or-waiting-for-server"></a>

### El APK para Termux se queda en Connecting o Waiting for Server

El APK para Termux es una pequeña carcasa alrededor de Termux, una app de terminal Linux para Android que ejecuta el servidor real de Marinara.

1. Toca **Install / Start Marinara**.
2. Si Android pide instalar Termux, aprueba los avisos.
3. Si Android pide ejecutar comandos en Termux, concédelo.
4. Espera a que el lanzador inicie el servidor y luego vuelve a la app.

La app crea su credencial privada de localhost e inicia sesión automáticamente. Nunca tienes que pegar un secreto. No añadas `null`, `http://null` ni el secreto del APK a `CSRF_TRUSTED_ORIGINS`.

Confirma también que la app y Termux usan el mismo puerto. El predeterminado es `7860`. Si compilaste la app con otro puerto, fija el `PORT` correspondiente en el `.env` de Termux.

<a id="android-localhost-opens-the-login-page-or-returns-401503"></a>

### Android localhost abre la página de inicio de sesión o devuelve 401/503

Las instalaciones de Termux gestionadas por el APK protegen localhost con un secreto privado por instalación, y la app inicia sesión automáticamente. Si la página de inicio de sesión aparece dentro de la app, instala el [APK para Termux más reciente](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), toca **Install / Start Marinara** otra vez y vuelve cuando Termux termine.

Un error que menciona el origen `null` significa una pareja antigua de APK y servidor. Editar `.env` no puede corregirlo. Actualiza el APK y Marinara.

Para abrir un navegador en el mismo teléfono, toca **Open in browser** (Abrir en el navegador) en el lanzador de Android y luego **Retry connection** (Reintentar conexión). Vuelve a abrirlo así tras reiniciar el servidor o cuando caduque la sesión. Para volver al lanzador, usa **Settings → General → App behavior → Open Android launcher (app or browser)** (Configuración → General → Comportamiento de la app → Abrir el lanzador de Android: app o navegador).

Los APK anteriores inician sesión en `/android-login` con el valor de `cat ~/.marinara-engine/android-secret`. Un enlace del navegador funciona una vez y caduca al cabo de un minuto, así que abre uno nuevo desde el lanzador.

- **401:** se rechazó el secreto pegado o el desafío. Vuelve a cargar `/android-login` y pega el valor actual.
- **503:** el servidor recibió un secreto con un formato incorrecto. Reinicia con `./start-termux.sh`. Si el lanzador indica que su archivo de secreto no es válido o está vacío, toca **Install / Start Marinara** en la app para aprovisionarlo de nuevo.

El comando local `mari` lee el mismo archivo automáticamente. No incluyas el secreto en capturas de pantalla ni en informes de problemas.

### Termux: CANNOT LINK EXECUTABLE "node"

Termux muestra `CANNOT LINK EXECUTABLE "node"` con `cannot locate symbol` o `library ... not found`. Node.js se actualizó sin el resto de Termux. Entonces el APK para Termux, `marinara-engine-android.apk`, puede detenerse con **Could not verify that this Marinara Android build can safely read your stored data**. Tus datos no son la causa, y volver a instalar el APK no lo soluciona.

1. En Termux, ejecuta:

   ```bash
   pkg upgrade -y
   ```

2. Toca **Install / Start Marinara** en el APK para Termux. En una instalación manual, ejecuta `cd "$HOME/Marinara-Engine" && ./start-termux.sh`.

Si la actualización te pregunta si quieres conservar un archivo de configuración, pulsa Enter para conservar el tuyo. Los lanzadores y los APK para Termux actuales ejecutan esta actualización por sí solos.

### Termux: JavaScript heap out of memory al compilar el cliente

Vite se detiene con `Reached heap limit` o `JavaScript heap out of memory`. Actualiza y vuelve a ejecutar `./start-termux.sh`. Las compilaciones del cliente usan su propio heap de 1536 MiB, limitado a la mitad de la RAM del dispositivo, pero nunca por debajo de 1280 MiB. Un límite de heap que hayas fijado en `NODE_OPTIONS` tiene prioridad, así que quita una anulación antigua de 1024 MiB. Cierra otras apps antes de reintentar. Los teléfonos con menos de unos 3 GB de RAM aún pueden quedarse sin memoria. No borres tus chats ni tu perfil para corregir un fallo de compilación.

### Termux: falta un archivo del cliente invitado multijugador

El inicio indica que falta `packages/client/dist/multiplayer/guest.js`. Actualiza Marinara y vuelve a ejecutar `./start-termux.sh`, que ejecuta la compilación completa del cliente. No necesitas activar el modo multijugador.

### Termux: el servidor se detiene al abrir Marinara o Sharp no puede cargarse

Sharp es la biblioteca de imágenes que Marinara usa para las miniaturas y los sprites. En Android funciona mediante una alternativa WebAssembly. Actualiza Marinara y deja que el lanzador reinstale las dependencias. Si el servidor se detiene antes de que puedas actualizar, repara la instalación a mano en Termux:

```bash
cd ~/Marinara-Engine
rm -f node_modules/.modules.yaml
SHARP_IGNORE_GLOBAL_LIBVIPS=1 pnpm --config.trustPolicy=off --config.confirmModulesPurge=false install --frozen-lockfile --prefer-offline
./start-termux.sh
```

Tus chats y tu configuración no se tocan. Si Sharp sigue sin poder cargarse, Marinara sigue funcionando con el procesamiento de imágenes desactivado. Las miniaturas existentes se siguen mostrando, las nuevas usan la imagen a tamaño completo, y la generación de sprites y la eliminación de fondo integrada no están disponibles. No sustituyas Sharp por otra versión. Conserva toda la salida del error para el reporte.

### La actualización de Android se detiene con exit status 134

Android se quedó sin memoria durante un paso de compilación. Vuelve a ejecutar el lanzador:

```bash
./start-termux.sh
```

Si se detiene de nuevo, cierra otras apps, reabre Termux y vuelve a intentarlo.

### Termux se cierra o reinicia mientras Marinara está funcionando

El lanzador solicita un wake lock mientras el servidor funciona y guarda cada sesión en `~/.marinara-engine/logs/`. Después de un reinicio inesperado, incluye en tu reporte el `server-*.log` más reciente. Si termina sin un error de Marinara o de Node, lo más probable es que Android o el fabricante del teléfono haya terminado Termux.

En los ajustes de Android, permite que Termux funcione en segundo plano y quítale la optimización de batería. `termux-wake-lock` y `termux-wake-unlock` vienen con la instalación estándar de Termux. Estos ajustes no pueden evitar todos los cierres específicos del fabricante.

### Marinara deja de responder hasta que Termux está en primer plano

Los chats se quedan colgados en "Opening chat...", la app informa **Server unreachable** (Servidor inalcanzable), la copia de Support diagnostics muestra **Unreachable (request timed out)** (Inalcanzable: se agotó el tiempo de espera de la solicitud) en los campos del servidor, y todo se recupera en el instante en que abres Termux. El congelador de apps en caché de Android suspendió el proceso de Termux. El teléfono acepta la conexión, pero el servidor congelado nunca responde. Un wake lock no lo evita. El registro de la sesión muestra un salto en las marcas de tiempo durante el intervalo congelado, no un error.

Exime a Termux de la optimización de batería, permite la actividad en segundo plano, fija Termux en la pantalla de recientes si tu teléfono lo permite y mantén visible su notificación. Si las congelaciones continúan, mantén Termux en primer plano o la pantalla encendida mientras usas Marinara.

### La actualización de Android se queda sin almacenamiento al instalar dependencias

Un uso temporal elevado del almacenamiento durante una actualización suele venir del almacén de dependencias de pnpm después de varias versiones o de una reinstalación interrumpida. El lanzador elimina los paquetes antiguos, y las actualizaciones dentro de la app instalan solo paquetes de Android. Si el dispositivo sigue lleno, libera espacio y vuelve a intentarlo:

```bash
cd Marinara-Engine
git pull --ff-only
pnpm store prune
./start-termux.sh
```

No elimines las carpetas `data` ni `storage`, porque contienen tus chats y ajustes. Si sigue deteniéndose, captura las líneas desde `Installing dependencies` en adelante e incluye el espacio libre y la memoria del teléfono en tu informe.

### La actualización dentro de la app falla al cambiar entre Stable y Staging en Android

Cambiar de canal fuerza una reinstalación casi completa de dependencias, que es lenta en el almacenamiento de Termux. El actualizador dentro de la app concede tiempo extra para cada paso. Si una actualización sigue fallando, el error nombra el paso que falló y muestra el final de su salida. Un error real de dependencia o de lockfile aparece ahí. También puedes actualizar a mano desde Termux con el comando de la pista del error, o liberar espacio primero:

```bash
cd Marinara-Engine
pnpm store prune
./start-termux.sh
```

## Problemas de Docker

Si una Server extension dice que no hay ningún sandbox compatible disponible en un contenedor, consulta [Una Server extension dice que no hay ningún sandbox compatible disponible](#a-server-extension-says-no-supported-sandbox-is-available).

### Permiso denegado del contenedor en un montaje de volumen

- Volumen con nombre después de una actualización: ejecuta `docker compose pull && docker compose up -d`. La imagen oficial repara la propiedad al arrancar.
- Bind mount: haz que la carpeta del host sea escribible por el ID de usuario y de grupo `1000`, o usa un volumen con nombre.
- Sistemas SELinux como Fedora o RHEL: añade el sufijo `:Z` al montaje del volumen.

### El contenedor Lite se cae en una Raspberry Pi 4

Si la imagen lite se reinicia cada vez que envía una petición de IA en una Raspberry Pi 4 o un dispositivo ARM similar, revisa el código de salida. Exit 132 o SIGILL (la CPU alcanzó una instrucción que no puede ejecutar) apunta a un problema conocido de origen ascendente en la compilación de Node de la imagen lite en algunos chips ARM. Usa la imagen regular en ese dispositivo.

## Problemas con las extensiones

### External extensions no aparece en Addons

La sección permanece oculta hasta que actives los dos ajustes siguientes.

1. Fija `ENABLE_EXTERNAL_EXTENSIONS=true` en el `.env` del host.
2. Espera un momento y luego abre **Settings → Advanced → Danger zone** (Configuración → Avanzado → Zona de peligro), desplázate por debajo de los controles de borrado de datos y activa **Allow third-party extension imports**.

Si el interruptor está desactivado, la marca del host sigue siendo falsa o la app no ha visto el cambio. Confirma que editaste el `.env` activo descrito en [Configuración del servidor](CONFIGURATION.md). En Docker normalmente es `/app/data/.env`.

Cuando Marinara se ejecuta en tu teléfono o tableta con la [app de Android](installation/android-app.md) o la [app para iPhone y iPad](installation/iphone-app.md), el interruptor siempre está desactivado y **External extensions** muestra un mensaje en lugar de los botones de importación. Para usar extensiones de otras personas, abre **Settings → Advanced → Engine in this app** (Configuración → Avanzado → Engine en esta app), toca **Connect to another device** (Conectar a otro dispositivo) y conéctate a un Marinara en una computadora.

Mientras alguno de los ajustes esté desactivado, las extensiones externas registradas no aparecen ni pueden ejecutarse. Volver a activar los ajustes no vuelve a activar las extensiones.

### Una extensión de navegador importada aparece pero no funciona

Ábrela en **Settings → Addons → External extensions** y lee **Requested access**. Los paquetes antiguos `marinara.extension` v1 sin declaración de capacidades muestran **Full page access**. Aprueba solo el hash exacto que inspeccionaste y en el que confías.

Un paquete que se volvió a exportar con una lista de capacidades vacía se trata como una extensión de sandbox segura, y el código que necesita el DOM de la página no funcionará. Añade `full_page_access` a su manifiesto solo si aceptas que el código obtenga toda la página, el almacenamiento del navegador, las APIs de red y tu sesión.

Después de desactivar una extensión con acceso a toda la página, recarga Marinara si queda algún elemento de la barra de herramientas, una capa superpuesta o un listener. La limpieza se hace en la medida de lo posible, porque el código de la página puede causar efectos secundarios que Marinara no rastrea.

<a id="a-server-extension-says-no-supported-sandbox-is-available"></a>

### Una Server extension dice que no hay ningún sandbox compatible disponible

Las Server extensions y los comandos de shell sin procesar de Professor Mari solo funcionan con Seatbelt de macOS o Bubblewrap de Linux. En un host Linux nativo, instala `bwrap` y reinicia Marinara. La imagen oficial de Docker incluye Bubblewrap, pero el contenedor predeterminado no puede crear sus espacios de nombres anidados, así que Marinara mantiene desactivadas estas funciones.

Si aceptas privilegios de contenedor más amplios, guarda esto como `docker-compose.override.yml` junto a `docker-compose.yml` y luego vuelve a crear el contenedor:

```yaml
services:
  marinara:
    environment:
      MARINARA_DOCKER_USER: root
    cap_add:
      - SYS_ADMIN
    security_opt:
      - apparmor=unconfined
```

> **Advertencia:** ejecutar el servidor como root con `SYS_ADMIN` y sin perfil de AppArmor es una escalada de privilegios amplia. No lo actives solo para ocultar este mensaje.

El perfil seccomp predeterminado de Docker se adapta a las capacidades añadidas, así que en las versiones actuales de Docker no debería hacer falta `seccomp=unconfined`.

Windows, Android y otros hosts no compatibles rechazan la ejecución de Server extensions. Las Browser extensions siguen ejecutándose en su sandbox.

<a id="multiplayer-connection-or-turn-problems"></a>

## Problemas de conexión o turnos multijugador

| Síntoma | Solución |
| --- | --- |
| Controles no disponibles | Establece `MULTIPLAYER_ENABLED=true` en el `.env` de cada jugador, reinicia Marinara y selecciona **Enable multiplayer** (Activar el multijugador). El APK para Termux no puede unirse como invitado, y Marinara en el propio teléfono no tiene multijugador. |
| No puedes alojar la sala | Comprueba las rutas del certificado y de la clave en el `.env` del anfitrión. Usa un puerto libre para la sala, como `7861`. Consulta [Preparar la dirección HTTPS del anfitrión](settings/multiplayer.md#prepare-the-hosts-https-address). |
| La invitación falla | Comprueba que el Engine del invitado pueda acceder al puerto de la sala y confíe en el certificado de ese nombre de host exacto. En Tailscale, conecta ambos Engine a la misma red y usa el nombre completo que termina en `.ts.net`. Mantén activa la verificación de certificados y privado el puerto habitual de Marinara. |
| Cambió el certificado | Pide un código nuevo. Compara el valor de **Host fingerprint** (Huella digital del anfitrión) con el anfitrión antes de escribir la contraseña. |
| Esperando aprobación | Pide al anfitrión que abra **Players** (Jugadores) y seleccione **Approve** (Aprobar). Solo podrás ver el historial después de la aprobación. |
| Se perdió la conexión | Mantén tu Marinara en ejecución mientras intenta reconectarse. Si lo reinicias, vuelve a unirte. Para seguir usando el nombre de tu persona, pide al anfitrión que primero libere tu lugar anterior. |
| La partida sigue en espera | Revisa **Players**. Si alguien está desconectado, el anfitrión puede elegir **Record pass** (Registrar pase), **Remove player** (Quitar jugador) o **Pause session** (Pausar la sesión). |
| Game Master no disponible | Revisa la conexión de IA del anfitrión y el límite de generación. Si falló la configuración, selecciona **Start game** (Empezar la partida) de nuevo. Si aparece **Try the round again** (Reintentar la ronda), úsalo para conservar las acciones de todos. |
| Ronda interrumpida | Revisa primero la narración y el estado de la partida que se guardaron. Si el GM respondió pero no se guardaron los cambios de los personajes, **Try the round again** termina de guardarlos. **Resume session** (Reanudar la sesión) guarda los cambios pendientes y continúa. |
| Comando restringido o contenido multimedia ausente | Pide al anfitrión que permita a los invitados [compartir una escena](settings/multiplayer.md#share-a-scene). Consulta [Qué funciona en una sala compartida](settings/multiplayer.md#what-works-in-a-shared-room) para los comandos. Nunca instales un archivo o una extensión de otro participante. |

Si la ficha cambió mientras la editabas, copia los cambios que quieras conservar. Elige **Discard edits** (Descartar cambios) para cargar la ficha más reciente y vuelve a aplicar los cambios. Si falta **Character** (Personaje), comprueba que ambos jugadores hayan actualizado Marinara y que el anfitrión haya iniciado la partida.

Al reportar un error de conexión, incluye el modo, la plataforma, el error visible y si la aprobación funcionó. No publiques invitaciones, contraseñas de sala, tokens de sesión, historiales privados ni API keys.

<a id="get-more-help"></a>

## Cómo obtener más ayuda

<a id="report-a-problem-in-the-app"></a>

### Informar de un problema desde la app

No necesitas una cuenta de GitHub ni de Discord para usar este formulario, pero nadie puede responder al informe.

1. Abre **Settings** (Configuración) y haz clic en **Report a problem** (Informar de un problema) al final. En la pantalla de inicio también está en los marcadores, junto a **FAQ**.
2. Elige el tipo de problema y escribe qué pasó. No incluyas contraseñas, claves ni datos personales.
3. Haz clic en **Check before sending** (Revisar antes de enviar). Verás todo lo que contiene el informe. Para cambiar algo, haz clic en **Go back** (Volver).
4. Haz clic en **Send** (Enviar).

Si no funcionó, el formulario te dice por qué y conserva lo que escribiste. Haz clic en **Try again** (Intentar de nuevo).

El informe llega al equipo de Marinara en Discord y se elimina después de 90 días. Como con cualquier sitio web que abres, la solicitud también muestra tu dirección de internet y la dirección en la que abres Marinara.

### Preguntar a la comunidad

En GitHub y en Discord hay personas que pueden responderte. Prepara primero tu pregunta:

1. Abre **Settings → Advanced → Debug & support** (Configuración → Avanzado → Depuración y soporte) y activa **Debug mode**. Registra el prompt y la respuesta en la consola del servidor.
2. Anota tu sistema operativo, tu versión de Node.js y el texto completo del error de la consola.
3. Elimina las API keys, los tokens de acceso, los secretos de administrador y el contenido de chat privado antes de compartir nada.

Luego elige dónde preguntar:

- Lee los [issues abiertos](https://github.com/Pasta-Devs/Marinara-Engine/issues).
- Únete al [Discord](https://discord.com/invite/KdAkTg94ME).
- Presenta un reporte de error en los mismos issues de GitHub, con los detalles de arriba.

## Guías relacionadas

- [Preguntas frecuentes](FAQ.md)
- [Referencia de configuración del servidor](CONFIGURATION.md)
- [Acceso remoto](REMOTE_ACCESS.md)
- [Actualizar Marinara Engine](UPGRADING.md)
- [Conectar a un proveedor de IA](connections/connecting-to-a-provider.md)
- [Configuración del modelo integrado](connections/local-model.md)
- [Game mode: primeros pasos](game/getting-started.md)
- [Descripción general de la configuración](settings/settings-overview.md)
- [Multijugador](settings/multiplayer.md)

<details>
<summary>Mantenedores: actualizar los runtimes locales fijados</summary>

No está garantizado que los archivos de código fuente generados por GitHub sigan siendo estables byte a byte, aunque el contenido de su commit no cambie. Nunca "arregles" el desajuste de un usuario aceptando los bytes que se ven en su máquina ni debilitando la verificación. Vuelve a fijar las entradas de runtime solo dentro de un cambio revisado del Engine:

1. Elige una revisión ascendente inmutable o un recurso de release y revisa los cambios ascendentes.
2. Descarga el artefacto en un directorio temporal, anota su número exacto de bytes y calcula su hash SHA-256 de forma independiente.
3. Actualiza `runtime-integrity-manifest.ts` con la revisión, la URL, el tamaño y el hash. Para MLX, vuelve a generar `packages/server/src/assets/mlx-runtime-requirements.lock` desde su archivo `.in` con la versión fijada de uv en Apple Silicon/Python 3.12, revisa cada cambio de dependencia y actualiza `requirementsLockSha256`.
4. Ejecuta `pnpm regression:runtime-integrity`, `pnpm check` y una instalación limpia y real del runtime en la plataforma afectada.
5. Publica la actualización revisada del Engine antes de pedir a los usuarios que vuelvan a intentarlo. No ofrezcas una anulación manual de la suma de verificación.

</details>
