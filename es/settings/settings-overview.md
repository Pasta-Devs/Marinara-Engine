# Descripción general de la configuración

Encuentra qué parte de **Settings** (Configuración) contiene un control, configura la pestaña **General** y aprende cómo se sincronizan tus ajustes entre dispositivos.

## El panel de configuración y sus seis pestañas

Abre **Settings** con el icono de engranaje de la barra superior. El cuadro **Search all settings** (Buscar en toda la configuración), en la parte superior del panel, busca ajustes por nombre. Escribe una palabra como `delete`, `streaming` o `quotes` y elige un resultado para abrir el tema correspondiente. La búsqueda reconoce los nombres en el idioma de tu interfaz y en inglés.

El panel tiene seis pestañas. Elige un tema en una pestaña o selecciona **All settings** (Todos los ajustes) para ver todas las secciones.

### Quiero…

| Quiero… | Ve a |
| --- | --- |
| Cambiar el idioma | **Settings → General → App behavior → Language** |
| Hacer el texto más grande | **Settings → Appearance → Text & scale** |
| Cambiar el tema o los colores | **Settings → Appearance → App style** |
| Definir un sonido de notificación | **Settings → General → Notifications** |
| Añadir respuestas rápidas | **Settings → General → Input & editing** |
| Hacer una copia de seguridad | **Settings → Data → Backup & restore** |
| Borrar mis datos | **Settings → Advanced → Danger zone** |
| Actualizar Marinara | **Settings → Advanced → Server & updates** |

### Qué contiene cada pestaña

- **General** incluye **App behavior**, **Search and Professor Mari**, **Notifications**, **Responses** e **Input & editing**.
- **Appearance** reúne nueve temas sobre el estilo de la app, los temas visuales, el texto, cada modo de chat y los fondos. Mira [Configuración de apariencia](../appearance/appearance-settings.md).
- **Images & video** (Imágenes y video) incluye **Overall generations** (Generaciones generales), **Style profiles** (Perfiles de estilo), **Canvases** (Lienzos), **Video generation** (Generación de video) y **Prompt overrides** (Anulaciones de prompts). Puedes usar estos controles sin instalar Illustrator.
- **Addons** (Complementos) incluye **Revision history** (Historial de revisiones de extensiones) y **Personal extensions** (Extensiones personales). Al desbloquearlas, también aparecen las **External extensions** (Extensiones externas). Consulta [Extensiones personales](../extending/personal-extensions.md).
- **Data** (Datos) incluye **Backup & restore** (Copia de seguridad y restauración), **Game assets** (Recursos del juego), **SillyTavern import** (Importación de SillyTavern) y **Storage optimization** (Optimización del almacenamiento). Consulta [Copia de seguridad y restauración](../data/backup-and-restore.md).
- **Advanced**: acceso, multijugador, interruptores de funciones, actualizaciones, diagnósticos, tiempos de espera, parámetros, herramientas de mensajes y eliminación de datos. Consulta [La pestaña Advanced](#the-advanced-tab).

### Hacer flotar un panel junto a tu trabajo (computadora)

<a id="float-an-editor-over-the-chat-computer"></a>

En una computadora, haz clic en **Float Settings** (Hacer flotar Configuración) en la cabecera de Settings (el botón de imagen en imagen) para abrir Settings en su propia ventana, que puedes mover, redimensionar o acoplar a un borde de la pantalla. Los otros paneles y los editores flotan de la misma forma: consulta [Hacer flotar un panel junto a tu trabajo](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer) y [Hacer flotar un editor sobre el chat](../chats/windows-and-layouts.md#float-an-editor-over-the-chat-computer).

## La pestaña General

Cada sección de la pestaña **General** está en **Settings → General**.

| Sección | Qué controla |
| --- | --- |
| **App behavior** | Idioma, el botón **Help** (Ayuda) del chat, los logros y el **Music player**. Mira [App behavior](#app-behavior). |
| **Notifications** | Sonidos de notificación, notificaciones del navegador y de Android, y notificaciones push a través de ntfy. Mira [Notifications](#notifications). |
| **Responses** | Streaming, recorte y **Messages per page**. Mira [Enviar y transmitir mensajes](../chats/sending-and-streaming.md). |
| **Input & editing** | **Send on Enter**, **Quick replies**, atajos de swipe y de edición. Mira [Input and Editing](#input-and-editing). |
| **Search and Professor Mari** | Ajustes de búsqueda, respuestas breves y Mari. También puedes abrirlos desde Search y Mari. |

### App behavior

| Ajuste | Qué hace |
| --- | --- |
| **Language** | Define el idioma de la interfaz. No cambia los prompts del modelo ni el contenido del chat. El texto que aún no se ha traducido se muestra en inglés. El árabe usa una disposición de derecha a izquierda. Una instalación nueva pregunta primero el idioma. Valor predeterminado: inglés. |
| **Documentation language** | Define el idioma de las guías integradas. Mira más abajo. Valor predeterminado: inglés. |
| **Chat Help button** (Botón de ayuda del chat) | Muestra el botón **Help** (Ayuda) en los chats de Conversation, Roleplay y Game. Valor predeterminado: activado. |
| **Show Android status bar** (Mostrar la barra de estado de Android) | Mantiene visibles la hora, la batería y los iconos de notificación encima de Marinara. Solo funciona en la app de Android. Valor predeterminado: desactivado. |
| **Achievements** | Hace el seguimiento de los logros, y muestra los avisos de desbloqueo, el marcador de Home y el widget. Mira [Logros](../home/achievements.md). Valor predeterminado: activado. |
| **Music player** | Muestra el Music player compacto. Necesita el agente **Music DJ** o **Procedural Music** de **Agents → Agent organizer** (Organizador de agentes), y permanece atenuado hasta que instales uno. Mira [Música](../media/music.md). Valor predeterminado: activado. |

Abre **General → Search and Professor Mari** para cambiar estos ajustes ahí mismo. Los botones de configuración de Search y Mari abren los mismos ajustes en sus propias ventanas. Mira [Professor Mari](../home/professor-mari.md).

Los idiomas de la interfaz son árabe, chino simplificado, inglés, francés, alemán, hindi, japonés, coreano, polaco, portugués brasileño, ruso y español. Para mejorar una traducción o añadir un idioma, consulta [Localización de la interfaz](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/localization.md) en GitHub.

Para **Documentation language**, el inglés viene incluido. Elige otro idioma y haz clic en **Download & replace** (Descargar y reemplazar). Marinara descarga ese paquete de idioma una sola vez y elimina el anterior, así que solo conserva un idioma descargado. Las guías que aún no tienen traducción se abren en inglés con una pequeña insignia `EN`. La búsqueda de guías funciona en el idioma activo. Tu elección se conserva al actualizar, y el paquete se actualiza tras una actualización cuando sus traducciones cambiaron. Si las guías descargadas se pierden o se dañan, aparece el botón **Fix documentation** (Reparar documentación). Vuelve a descargar el paquete, o restablece las guías al inglés si no se puede llegar a la fuente de descarga.

### Notifications

Marinara reproduce un tono integrado para las notificaciones. Para usar tu propio sonido:

1. Abre **Settings → General → Notifications**.
2. En **Reply sound** (Sonido de respuesta), sube un archivo MP3, WAV, OGG, M4A, MP4 o WebM de hasta 10 MB.

El sonido se reproduce en todos los dispositivos conectados a este servidor. Puedes escucharlo, reemplazarlo o quitarlo. Si no se puede leer el archivo, Marinara reproduce el tono integrado. El archivo forma parte de las copias de seguridad y de las exportaciones de perfil.

En **System notifications**, elige **Browser** o **Android** para **Automatic Conversation replies** y **Generation completions**. Activa **Show notifications when Marinara is focused** para recibir estos avisos mientras usas Marinara. Los avisos del navegador y de Android omiten el texto de los mensajes.

En la app Marinara Engine de tu teléfono, los dos tipos están en **This app** (Esta app). Solo aparecen mientras la app no está en pantalla. La primera vez que activas uno, el teléfono pregunta si la app puede enviarte notificaciones.

<a id="get-notifications-on-your-phone-while-marinara-is-closed"></a>

#### Recibir notificaciones en tu teléfono con Marinara cerrado

Las **Push notifications (ntfy)** (Notificaciones push con ntfy) llegan a tu teléfono aunque estén cerradas todas las pestañas de Marinara y la app de Android. Tu servidor de Marinara las envía a través de ntfy, un servicio de notificaciones gratuito con app para Android y iPhone.

Antes de empezar, instala la app de ntfy en tu teléfono. Necesitas abrir Marinara en la computadora que lo ejecuta o tener el secreto de administrador en este dispositivo. Mira [Acceso remoto](../REMOTE_ACCESS.md).

1. Abre **Settings → General → Notifications** y activa **Send push notifications** (Enviar notificaciones push). Marinara crea un **Topic** (Tema) aleatorio, el canal privado al que llegan tus notificaciones.
2. Haz clic en **Open in ntfy** (Abrir en ntfy) desde tu teléfono, o haz clic en **Copy** (Copiar) y suscríbete al tema en la app de ntfy.
3. Haz clic en **Send test notification** (Enviar notificación de prueba). Tu teléfono muestra "Marinara test notification" (Notificación de prueba de Marinara).

Dos interruptores eligen de qué recibes notificaciones:

- **Messages characters send on their own** (Mensajes que los personajes envían por su cuenta): los mensajes de Conversation que los personajes escriben sin ti. El servidor también los escribe cuando ningún dispositivo tiene Marinara abierto.
- **Replies that finish after I close Marinara** (Respuestas que terminan después de cerrar Marinara): una respuesta solo genera una notificación si cerraste Marinara o saliste de la página antes de que se guardara. Mientras Marinara está abierto, sus propias notificaciones la cubren.

Una notificación dice quién escribió y "Open Marinara to read it." (Abre Marinara para leerlo). Activa **Show a message preview** (Mostrar una vista previa del mensaje) para enviar en su lugar el comienzo de la respuesta, hasta 200 caracteres. Al tocar una notificación, se abre el chat en **Marinara address** (Dirección de Marinara), que es la dirección que usaste cuando activaste las notificaciones. Cámbiala si tu teléfono llega a Marinara por otra dirección.

> **Nota:** Con `ntfy.sh`, los títulos y las vistas previas de las notificaciones pasan por un servidor público, y cualquiera que conozca el tema puede leerlos. Haz clic en **New topic** (Nuevo tema) si otra persona se ha enterado del tema. Para mantenerlo todo en tus propios equipos, ejecuta tu propio servidor de ntfy y escribe su dirección en **ntfy server** (Servidor de ntfy). También sirve un servidor en tu red local.

Si la prueba falla, Marinara muestra un mensaje que explica por qué. La causa más común es una dirección en **ntfy server** a la que tu servidor de Marinara no puede llegar.

### Input and Editing

Ajustes de **Settings → General → Input & editing**:

| Ajuste | Qué hace |
| --- | --- |
| **Send on Enter** | Elige qué modos envían cuando pulsas Enter. |
| **Use drafts to guide replies** | Usa tu borrador como guía cuando regeneras una respuesta o le pides a un personaje que responda. |
| **Keep guidance after regenerating** | Deja tu dirección en el cuadro de mensaje después de una regeneración guiada. Activado de forma predeterminada. |
| **Add CYOA choices to draft** (Añadir opciones CYOA al borrador) | Pone en tu cuadro de mensaje la opción en la que haces clic, para que puedas editarla antes. |
| **Quick replies** (Respuestas rápidas) | Añade acciones de borrador junto al botón Send. Mira [Generación guiada e Impersonate](../chats/guided-and-impersonate.md). |
| **Speech-to-text** | Muestra un botón de micrófono en las entradas del chat. |
| **Intuitive swipe navigation** | Te mueve entre swipes (varias respuestas guardadas en un mismo mensaje) con las teclas de flecha o con un swipe táctil. |
| **Reroll past the newest swipe** | Crea una respuesta nueva cuando haces swipe más allá de la más reciente. |
| **Up arrow edits last message** | Pulsa la flecha arriba en una entrada vacía para editar el mensaje más reciente, tuyo o del personaje. |
| **Double-click edits messages in Roleplay** (Doble clic para editar mensajes) | Haz doble clic en un mensaje de Roleplay para editarlo.                                                                             |

La sección **Responses** tiene **Stream responses**, **Streaming speed**, **Trim incomplete sentences from the response**, **Add a new line before /continue text** (Añadir una línea nueva antes del texto de /continue; activado de forma predeterminada) y **Messages per page**. Mira [Enviar y transmitir mensajes](../chats/sending-and-streaming.md). Para las acciones de mensaje, mira [Acciones de mensaje](../chats/messages.md).

### Text rules

<a id="bold-dialogue-in-quotes"></a>
<a id="convert-latex-symbols"></a>

**Bold dialogue in quotes** (Diálogo en negrita entre comillas), **Quote style** (Estilo de comillas) y **Convert LaTeX symbols** (Convertir símbolos LaTeX) están en **Settings → Appearance → Text & scale** (Configuración → Apariencia → Texto y escala). Consulta [Tamaño de pantalla y de fuente del chat](../appearance/appearance-settings.md#display-size-and-chat-font-size).

### Cargar imágenes externas automáticamente

Encontrarás este interruptor en **Settings → General → App behavior**. Con este ajuste desactivado, una imagen de otro sitio web en un mensaje, un saludo o la vista previa de una tarjeta muestra el nombre del sitio web y un botón **Load image** (Cargar imagen). Esto evita que un mensaje contacte con otros sitios automáticamente. Selecciona **Load image** para mostrar esa imagen. Marinara recuerda tu elección en todos tus dispositivos. Activa el ajuste para mostrar todas las imágenes de inmediato. Las imágenes guardadas en Marinara, como las imágenes de la galería, los avatares y los sprites, siempre se muestran.

<a id="the-advanced-tab"></a>

## La pestaña Advanced

Las secciones aparecen en este orden. Algunas solo se muestran en una app o solo en una computadora.

| Sección | Qué contiene | Leer más |
| --- | --- | --- |
| **Engine in this app** (Engine en esta app) | Qué Engine abre la app del teléfono: el del teléfono o el de otro dispositivo. Solo en las apps para teléfonos. | [App de Android](../installation/android-app.md#switch-between-your-phone-and-another-device), [App para iPhone y iPad](../installation/iphone-app.md#switch-between-your-iphone-and-another-device) |
| **Access** (Acceso) | El inicio de sesión que permite abrir Marinara desde otros dispositivos. No aparece mientras Marinara se ejecuta en el propio teléfono. | [Acceso remoto](../REMOTE_ACCESS.md) |
| **Multiplayer** (Multijugador) | Alojar sesiones compartidas y unirse a ellas. No aparece mientras Marinara se ejecuta en el propio teléfono. | [Multijugador](multiplayer.md) |
| **Features** (Funciones) | Comportamientos opcionales del servidor, todos desactivados de forma predeterminada. | [Interruptores de funciones](features.md) |
| **Server & updates** (Servidor y actualizaciones) | Acceso de administrador, reinicio del servidor, actualizaciones y **Refresh app** (Refrescar app). Mientras Marinara se ejecuta en el propio teléfono, esta sección es **App version** (Versión de la app). | [Actualizar Marinara Engine](../UPGRADING.md) y [Acceso de administrador](../REMOTE_ACCESS.md#admin-access-and-privileged-actions) |
| **Source mode** (Modo de código fuente) | Ejecuta la app de escritorio desde una copia de su código fuente. Solo en la ventana de la app de escritorio. | [App de escritorio](../installation/desktop-app.md#turn-on-source-mode) |
| **Debug & support** (Depuración y soporte) | Diagnósticos de soporte, registro de depuración y consola del servidor. | [Depuración y soporte](#debug-and-support) |
| **Background requests** (Solicitudes en segundo plano) | Desactiva los avisos y la actualización de las listas de modelos en segundo plano cuando Marinara se ejecuta en el propio teléfono. | [Avisos de Marinara](../CONFIGURATION.md#marinara-notices) |
| **Custom script tools** (Herramientas de scripts personalizados) | Permite que las herramientas personalizadas ejecuten un script cuando Marinara se ejecuta en el propio teléfono. | [API privilegiadas](../CONFIGURATION.md#privileged-apis-admin_secret) |
| **Request timeouts** (Tiempos de espera de las solicitudes) | Cuánto esperan el texto, los agentes y los medios a un backend lento. | [Tiempos de espera](../CONFIGURATION.md#timeouts) |
| **Model request parameters** (Parámetros de solicitud del modelo) | Campos de solicitud adicionales que puedes reutilizar, como Top A o una semilla. | [Parámetros de generación](../prompts/generation-parameters.md) |
| **Message tools** (Herramientas de mensaje) | Interruptores de visualización y exportación de mensajes. | [Herramientas de mensaje](#message-tools) |
| **Danger zone** (Zona de peligro) | Eliminación de datos e interruptores que desbloquean las importaciones de agentes y extensiones personalizados. | [Borrar o restablecer tus datos](../data/clearing-data.md) |

### Message tools

Estos interruptores están en **Settings → Advanced → Message tools** (Configuración → Avanzado → Herramientas de mensaje). Todos están desactivados de forma predeterminada, excepto **Show context usage** y **Show when older messages were left out**.

| Interruptor | Qué hace |
| --- | --- |
| **Show message timestamps** | Muestra la hora de los mensajes en Conversation y Classic Roleplay. Los mensajes agrupados comparten la misma hora. |
| **Show characters in persona pickers** (Mostrar personajes en los selectores de persona) | Muestra tus personajes en los selectores de persona, para que puedas jugar como uno de ellos. |
| **Show model name on messages** | Muestra qué modelo escribió cada respuesta. |
| **Show token usage on messages** | Muestra el conteo de tokens de prompt y de respuesta por mensaje. |
| **Show context usage** | Muestra cuánto se llenó la ventana de contexto en la última solicitud medida, en los selectores de conexión y en los ajustes del chat de Game. |
| **Show message numbers** | Muestra un número en cada mensaje. |
| **Show when older messages were left out** (Mostrar cuándo se omitieron mensajes anteriores) | Muestra una nota debajo de la respuesta más reciente cuando los mensajes anteriores no cupieron en el prompt. Una respuesta cortada o vacía sigue mostrando su propia nota.                                                                                                                                                                                                                                                                                                                |
| **Include reasoning in exports** | Añade el pensamiento oculto del modelo a las exportaciones del chat. |
| **Include private notes in exports** (Incluir las notas privadas en las exportaciones) | Añade tus notas privadas de los mensajes a las exportaciones en JSONL y en texto. Déjalo desactivado cuando compartas una transcripción. |

Para más información, mira [Acciones de mensaje](../chats/messages.md), [Personas](../characters/personas.md), [Elegir un modelo para un chat](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat), [Peek prompt](../chats/peek-prompt.md), [Generación guiada e Impersonate](../chats/guided-and-impersonate.md), [Exportar e importar chats](../chats/export-import.md) y [Solución de problemas](../TROUBLESHOOTING.md).

<a id="debug-and-support"></a>

### Depuración y soporte

Abre **Settings → Advanced → Debug & support**. **Copy support diagnostics** copia los datos para una solicitud de soporte. **Debug mode** registra las solicitudes al modelo y sus respuestas. **Show tap timings** mide cuánto tarda este dispositivo en responder a los toques y clics.

**Open console** muestra los registros recientes del servidor en una ventana de solo lectura que puedes mover. Usa la consola en el equipo donde se ejecuta el servidor o guarda el secreto de administrador en **Server & updates → Admin access**. En una computadora, usa el botón de separar para abrir la consola en otra ventana.

<a id="how-settings-sync-across-devices"></a>

## Cómo se sincroniza la configuración entre dispositivos

Marinara guarda la mayor parte de tu configuración en el servidor, así que se aplica la misma configuración en todos los navegadores y dispositivos que uses.

1. Cambias un ajuste en **Settings**.
2. Un segundo después, más o menos, Marinara lo guarda en el servidor.
3. Cuando otro navegador abre el mismo servidor, carga esos ajustes.

Gana el cambio más reciente. Si abres Marinara en un segundo dispositivo poco después de un cambio, su copia más antigua puede reemplazar tu cambio. Espera un momento antes de cambiar de dispositivo.

Algunos ajustes nunca se sincronizan. Configúralos de nuevo en cada dispositivo:

- **Display size** y **Chat font size**, en **Settings → Appearance → Text & scale**
- **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color** y **Marinara mouse pointer**, en **Settings → Appearance → App style**
- **Roleplay avatars**, **Message avatar scale** y **Simplify Roleplay effects**, en **Settings → Appearance → Roleplay presentation**
- **Send on Enter**, en **Settings → General → Input & editing**
- **Debug mode**, en **Settings → Advanced → Debug & support**

Mira [Configuración de apariencia](../appearance/appearance-settings.md). Si el servidor no está disponible, la app sigue funcionando con tu configuración local y lo reintenta la próxima vez que cambies algo.

## Guías relacionadas

- [Configuración de apariencia](../appearance/appearance-settings.md)
- [Acciones de mensaje](../chats/messages.md)
- [Dónde se guardan tus datos](../data/where-data-is-stored.md)
- [Solución de problemas](../TROUBLESHOOTING.md)
