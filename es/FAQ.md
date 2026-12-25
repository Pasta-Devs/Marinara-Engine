# Preguntas frecuentes

Respuestas cortas a preguntas comunes sobre Marinara Engine. Cada una enlaza con la guía que tiene los pasos completos.

<a id="how-do-i-access-marinara-engine-from-my-phone-or-another-device"></a>

## ¿Cómo accedo a Marinara Engine desde mi teléfono u otro dispositivo?

Marinara se ejecuta como un servidor en una computadora, y lo abres en un navegador. Los scripts de inicio permiten que otros dispositivos lleguen al servidor, pero el control de acceso los bloquea hasta que configures un inicio de sesión (un nombre de usuario y una contraseña) en la computadora anfitriona. Hasta entonces, un dispositivo remoto solo ve una página **Access blocked** (Acceso bloqueado).

Al principio, la app de escritorio solo responde a su propia computadora. Antes de los pasos, sigue [Permitir que otros dispositivos se conecten](installation/desktop-app.md#let-other-devices-connect). En Android, puedes usar la [app de Android](installation/android-app.md#connect-to-marinara-on-another-device) en lugar del navegador.

1. Mantén Marinara en ejecución en la computadora anfitriona.
2. En Marinara, en la computadora anfitriona, ve a **Settings → Advanced → Access** (Configuración → Avanzado → Acceso). En **Open on a phone or tablet** (abrir en un teléfono o una tableta) verás la dirección y un código QR con ella. Si hay varias direcciones, elige la de la red que usa el otro dispositivo. Si no muestra ninguna dirección (en Docker, o cuando Marinara solo responde a la computadora anfitriona), sigue [Acceso desde un teléfono o una tableta](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).
3. En el otro dispositivo, escanea el código QR con la cámara o abre la dirección en un navegador, por ejemplo `http://192.168.1.42:7860`.
4. Configura un inicio de sesión. Desde el otro dispositivo, abre Marinara: la página bloqueada tiene un formulario **Setup code** (Código de configuración). Busca el código de un solo uso en el registro del servidor de la computadora anfitriona (en Docker, ejecuta `docker logs <container> 2>&1 | grep "setup code"`) y escríbelo junto con un nombre de usuario y una contraseña nuevos. O bien, en un navegador que ya haya iniciado sesión en el anfitrión, abre **Settings → Advanced → Access**.
5. Inicia sesión. Para añadir más dispositivos sin escribir la contraseña, usa **Add a device** (Añadir un dispositivo) en **Settings → Advanced → Access**.

En las instalaciones normales de escritorio, la misma computadora (`127.0.0.1`) no necesita contraseña. Un proxy inverso en la misma computadora cuenta como visitante remoto y necesita el inicio de sesión. Para todas las opciones, los códigos de configuración y Docker, consulta [Acceso remoto](REMOTE_ACCESS.md#option-1-login-recommended). Para dispositivos en redes distintas, usa Tailscale: consulta [Conectarte desde cualquier lugar con Tailscale](REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale). Si no puedes conectarte, consulta [Solución de problemas](TROUBLESHOOTING.md).

## ¿Hay una app móvil para Marinara?

Sí, para Android. La [app de Android](installation/android-app.md) ejecuta Marinara en el teléfono por sí sola, y también puede abrir un Marinara en otro dispositivo.

En cualquier teléfono o tableta, también puedes abrir en un navegador el Marinara de otro dispositivo. La mayoría de los navegadores ofrecen **Add to Home Screen** (Agregar a la pantalla de inicio) o **Install App** (Instalar app), que la guarda como PWA (un sitio web que se abre como una app, sin barra del navegador). En iPhone y iPad, consulta la [Guía de PWA en iOS](installation/ios-pwa.md).

## ¿Hay una app de escritorio para Marinara?

Sí, para Windows, macOS y Linux. Ejecuta Marinara en su propia ventana y no necesita un navegador, Node.js ni Git. Consulta la [Guía de instalación de la app de escritorio](installation/desktop-app.md).

## ¿Qué archivo de Android necesito?

Una versión puede tener dos archivos de Android, y son apps distintas.

- `marinara-engine-android-app.apk` es la app de Android. Ejecuta Marinara en el teléfono por sí sola. Usa este.
- `marinara-engine-android.apk` es el APK para Termux, la forma anterior. Abre un Marinara que se ejecuta en Termux, y puede configurar Termux por ti. Consulta [Instalación en Android con Termux](installation/android-termux.md).

En el APK para Termux, el lanzador ofrece **Open in browser** (Abrir en el navegador), **Retry connection** (Reintentar conexión) e **Install / Start Marinara**. Para cambiar tu elección más tarde, usa **Settings → General → App Behavior → Open Android launcher (app or browser)** (Configuración → General → Comportamiento de la app → Abrir el lanzador de Android: app o navegador). Los APK anteriores inician sesión de forma manual en `/android-login`.

## ¿Puedo seguir usando el instalador de Windows, los scripts de inicio o Termux?

Sí, todavía funcionan en esta versión. Una versión posterior los quitará. La app de escritorio reemplaza al instalador de Windows y a los scripts de inicio, y la app de Android reemplaza a Termux. Para llevarte tus chats y personajes, consulta [Pasar una instalación existente a una app](UPGRADING.md#move-an-existing-install-into-an-app). Docker, Podman y la ejecución desde el código fuente con `pnpm start` se mantienen.

<a id="can-i-play-with-other-people"></a>

## ¿Puedo jugar con otras personas?

Sí. El multijugador opcional permite que varias personas compartan una misma Conversation, Roleplay o Game. Todos activan el ajuste y luego alojan o se unen. Los invitados no necesitan clave de IA. Una contraseña no vuelve seguro a un anfitrión desconocido. Lee la [configuración, advertencias y límites del multijugador](CONFIGURATION.md#optional-multiplayer) antes de activarlo.

## ¿Cuáles son los tres modos de chat?

- **Conversation** (Conversación): un chat estilo app de mensajería con un personaje.
- **Roleplay**: una escena de historia envolvente con narración y avatares de personajes.
- **Game** (Partida): una aventura de texto dirigida por un game master (director del juego) de IA.

Consulta [Primeros pasos con Marinara Engine](home/welcome.md#choose-a-chat-mode) para elegir uno.

## ¿Cómo cambio la zona horaria que usan los horarios de Conversation?

Abre una Conversation y elige **Schedule timezone** (Zona horaria del horario) en Chat Settings. **Use device** (Usar dispositivo) la restablece a la zona horaria de tu dispositivo. Es un único ajuste global para todos los chats de Conversation, y se sincroniza con otros dispositivos en el mismo servidor. Consulta [Conversation Mode: primeros pasos](conversation/getting-started.md).

## ¿Cada chat de Conversation tiene su propio horario?

No. Un horario pertenece al personaje, así que todos los chats de Conversation con ese personaje lo usan. Edítalo en **Character Editor → Convo → Weekly schedule** (Editor de personajes → Convo → Horario semanal).

Para recibir respuestas instantáneas en un chat, desactiva **Conversation schedules** (Horarios de Conversation) en el Chat Settings de ese chat. Una anulación manual de estado, como **dnd** (no molestar), se sigue aplicando, y pertenece al personaje en todos los chats. Usa **clear** (borrar) para quitarla.

## ¿Necesito una API key para usar Marinara?

Sí, para los servicios de IA en línea. Una **API key** (clave de API) es un código secreto de un servicio de IA que permite a Marinara usar tu cuenta en ese servicio. Necesitas al menos una cuenta antes de poder empezar un chat. Abre **Connections** (Conexiones), haz clic en **Add** (Añadir), elige un servicio, pega tu clave y haz clic en **Connect** (Conectar). Consulta [Conectarse a un proveedor de IA](connections/connecting-to-a-provider.md).

Algunas opciones no necesitan clave. Las opciones de suscripción (Claude, ChatGPT y Grok) inician sesión mediante una herramienta de línea de comandos. El **Built-in model** (Modelo integrado) se ejecuta en tu computadora. Consulta [Configuración del modelo integrado](connections/local-model.md).

## ¿Qué proveedores de IA son compatibles?

Marinara admite OpenAI, Anthropic, Google Gemini, OpenRouter y muchos más servicios para generación de texto, imágenes y video, además de servidores **OpenAI-compatible** (compatibles con OpenAI) como Ollama, LM Studio y KoboldCpp. La lista completa está en [Proveedores de IA compatibles](connections/providers-reference.md). Para añadir uno, consulta [Conectarse a un proveedor de IA](connections/connecting-to-a-provider.md).

## ¿Tengo que pagar para usar Marinara?

Marinara es gratis. Pagas lo que cobre tu servicio de IA. Algunas opciones no cuestan nada para probar: las imágenes de **Pollinations** no necesitan clave, las imágenes de **Stable Horde** son gratis, **AI Horde** y **BeaverNet** ejecutan modelos de chat gratis (consulta [AI Horde](connections/providers-reference.md#ai-horde)) y el **Built-in model** se ejecuta en tu computadora. Las opciones de suscripción usan un plan de pago que quizá ya tengas.

## ¿Mis API keys están seguras?

Sí. Cada API key se cifra con AES-256 antes de guardarse. Las exportaciones de cuentas y de perfiles dejan fuera los valores secretos, así que vuelve a ingresar tus claves después de usar **Import Profile** (Importar perfil), incluso con un ZIP de copia de seguridad completa. Un ZIP de copia de seguridad completa contiene los registros cifrados y el archivo de clave que los desbloquea, así que mantenlo privado. Consulta [Copia de seguridad y restauración](data/backup-and-restore.md).

## ¿Qué es una tarjeta de personaje?

Una tarjeta de personaje (character card) es el perfil guardado de un personaje de IA: nombre, avatar, personalidad, trasfondo y saludo. Creas tarjetas en el **Character Editor** (Editor de personajes) o las importas de otras apps. Consulta [Crear y editar personajes](characters/creating-and-editing-characters.md).

## ¿Qué es un lorebook, y cómo uso uno con varios personajes?

Un lorebook (libro de trasfondo) es un conjunto de datos del mundo. Cada entrada se suma al prompt (las instrucciones enviadas a la IA) solo cuando sus palabras disparadoras aparecen en el chat. Puedes:

1. Completar **Linked Characters** (Personajes vinculados) o **Linked Personas** (Personas vinculadas) en el editor de lorebook. Entonces funciona en cualquier chat con ellos.
2. Abrir **Chat Settings → Lorebooks → Add Lorebook** (Ajustes del chat → Lorebooks → Agregar lorebook) para adjuntarlo a un solo chat.
3. Limitar entradas individuales a ciertos personajes.

Consulta [Lorebooks](lorebooks/overview.md).

## ¿Qué es un agente?

Un agente es un ayudante de IA opcional que se ejecuta durante un chat para hacer una tarea concreta, como seguir la escena o añadir mapas. Las instalaciones nuevas no tienen ninguno. Abre **Agents → Agent Organizer** (Agentes → Organizador de agentes), elige uno e instálalo. Luego actívalo por chat en **Chat Settings**. Consulta [Agentes](agents/agents-overview.md).

## ¿Cómo configuro Noodle?

Noodle es una red social ficticia y local para tus personajes. Instala **Noodle** desde **Agents → Agent Organizer**, reinicia Marinara cuando se te pida y luego abre **Home → Noodle** (Inicio → Noodle). Consulta [Noodle: la línea de tiempo social dentro de la app](agents/noodle.md).

## ¿Por qué no responde mi personaje?

Normalmente el chat no tiene cuenta ni modelo, la API key es incorrecta o la cuenta se quedó sin crédito. Consulta [Mi personaje no responde](TROUBLESHOOTING.md#my-character-does-not-reply).

## ¿Por qué mi personaje no recuerda mensajes anteriores?

Los modelos solo leen cierta cantidad de texto a la vez, así que los mensajes antiguos quedan fuera en los chats largos. Hay dos herramientas que ayudan. **Memory Recall** vuelve a traer mensajes antiguos relevantes, y los resúmenes comprimen los mensajes antiguos en recapitulaciones. Ambas están en **Chat Settings**. Para chats largos de Roleplay, usa **Advanced Memory Recall** (Recuperación avanzada de memoria) en **Chat Settings → Memory Recall**. Consulta [Memoria y resúmenes](agents/memory.md).

## ¿Cómo hago una copia de seguridad de mis datos?

Abre **Settings → Data → Backup & Restore** (Configuración → Datos → Copia de seguridad y restauración) y haz clic en **Download Backup** (Descargar copia de seguridad). Esto guarda un `.zip` con tus datos y tus archivos subidos. Para restaurarlo, haz clic en **Import Profile (JSON/ZIP)** en la misma sección. Esa sección también puede hacer una copia de seguridad diaria, semanal o mensual. Consulta [Copia de seguridad y restauración](data/backup-and-restore.md).

## ¿Cómo funcionan las extensiones, y puedo importar código de terceros?

De forma predeterminada, solo Professor Mari crea borradores de Personal Extension (Extensión personal). Un borrador empieza desactivado, y apruebas su código exacto antes de que se ejecute. Las importaciones de terceros están ocultas hasta que el operador del anfitrión establece `ENABLE_EXTERNAL_EXTENSIONS=true` en `.env` y tú aceptas la advertencia en **Settings → Advanced → Danger Zone** (Configuración → Avanzado → Zona de peligro). Cuando Marinara se ejecuta en tu teléfono con la app de Android, las extensiones de otras personas no funcionan. Para usarlas, conecta la app a un Marinara en una computadora. Consulta [Extensiones personales](extending/personal-extensions.md).

## ¿Dónde se almacenan mis datos?

En el dispositivo que ejecuta Marinara. La app de escritorio y la app de Android tienen su propia carpeta de datos. Las demás instalaciones usan la carpeta `data` de la instalación. Nada se almacena en la nube. Consulta [Dónde guarda Marinara tus datos](data/where-data-is-stored.md).

## ¿Perderé mis datos cuando actualice?

No. Actualizar conserva tus personajes, chats y ajustes. Aun así, haz antes una copia de seguridad. Volver a una versión anterior puede hacer que pierdas datos que solo guarda la versión más nueva. Consulta [Actualizar](UPGRADING.md) y [Volver a una versión anterior](UPGRADING.md#downgrading-to-an-older-version).

## ¿Qué puede hacer Professor Mari?

Professor Mari es el asistente integrado en la pantalla de inicio. Explica la app y crea o edita personajes, personas, lorebooks y presets (ajustes guardados) cuando se lo pides. Cada cambio muestra una tarjeta con **Undo** (Deshacer). Consulta [Professor Mari](home/professor-mari.md).

## ¿Qué es el agente Storyboard y cómo lo uso en Game Mode?

Convierte texto de historia ya terminado en imágenes. Instala **Storyboard** desde **Agents → Agent Organizer** y luego actívalo en el chat. Consulta la [Guía del agente Storyboard](game/storyboard.md).

## ¿Los personajes pueden hablar en voz alta en una llamada?

Sí, en el modo Conversation. Necesitas un modelo en la tarea **Voice** (Voz) de **Connections**. Consulta [Llamadas](conversation/calls.md) para ver los pasos, incluido el reconocimiento de voz para tu micrófono.

## ¿Puede Marinara generar imágenes?

Sí. Añade una cuenta de generación de imágenes, como **Pollinations** (no necesita clave) o un servicio de pago. Consulta [Conectarse a un proveedor de IA](connections/connecting-to-a-provider.md).

## ¿Cómo leo la documentación dentro de la app?

En la pantalla de inicio, haz clic en **Documentation** (Documentación) en los marcadores. En un teléfono, abre primero el menú de marcadores. En la FAQ de la pantalla de inicio, también puedes hacer clic en **Open Documentation** (Abrir documentación).

## ¿Dónde consigo ayuda o reporto un error?

Empieza con [Solución de problemas](TROUBLESHOOTING.md). En la pantalla de inicio, **Discord** abre el chat de la comunidad y **Support** (Soporte) abre la página de soporte del proyecto. Reporta errores y solicitudes de funciones en la página de GitHub del proyecto.

## Guías relacionadas

- [Solución de problemas](TROUBLESHOOTING.md)
- [Instalación](INSTALLATION.md)
- [Acceso remoto](REMOTE_ACCESS.md)
- [Conectarse a un proveedor de IA](connections/connecting-to-a-provider.md)
