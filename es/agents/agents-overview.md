# Agentes: ayudantes de IA para tus chats

Los agentes son pequeños ayudantes de IA que se ejecutan antes, durante o después de la respuesta principal de tu chat. Uno lleva el control de la hora y el clima, otro elige una expresión del personaje y otro dibuja una imagen para un momento importante. Esta guía muestra cómo instalar agentes, activarlos para un chat y comprobar que se ejecutaron.

## Qué son los agentes

Los agentes se activan por chat, no por personaje. Dos chats con el mismo personaje pueden ejecutar agentes distintos.

Una instalación nueva no tiene agentes opcionales. Instálalos desde **Agent organizer** (Organizador de agentes), la tienda de paquetes oficiales de un clic. El código fuente y el catálogo son públicos en [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Instala a través de **Agent organizer**, para que Marinara pueda comprobar la compatibilidad, los permisos y los hashes de los archivos. Para saber qué hace cada agente, consulta [Referencia de agentes descargables](built-in-agents.md). Para crear los tuyos, consulta [Crear agentes personalizados](custom-agents.md).

## Añadir un agente a un chat

Antes de empezar: instala primero el agente. Abre el panel **Agents** (el icono de las estrellas, Sparkles, en la barra superior), haz clic en **Agent organizer**, abre la página del agente y haz clic en **Get** (Obtener). Consulta [Instalar y actualizar agentes](#install-and-update-agents).

1. Abre el chat.
2. Abre **Chat settings** (Ajustes del chat) y busca la sección **Agents** (Agentes).
3. Activa **Enable agents** (Activar agentes). Este es el interruptor maestro: cuando está desactivado, no se ejecuta ningún agente en este chat.
4. Abre el grupo al que pertenece el agente (como **Writer agents** o **Misc agents**), haz clic en el agente y luego en **Add agent** (Añadir agente) en la ventana que se abre.

Los agentes que añadiste aparecen como activos, cada uno con un pequeño botón para quitarlo. Puedes añadir o quitar agentes en cualquier momento.

> **Nota:** Cada modo de chat muestra solo los agentes que funcionan en ese modo. En Conversation, los juegos instalados aparecen en el selector de juegos y **Calls** añade controles a la barra de herramientas. En Game mode, elige los agentes al crear la partida o añádelos más tarde.

Si un agente no se ejecutó, comprueba que **Enable agents** esté activado, que el agente esté activo en este chat y que su modo coincida con tu chat.

### Más controles en la sección Agents

Estos controles están en la misma sección **Agents**.

- **Agent menus** (Menús de agentes, solo en Roleplay): haz clic en el nombre de un agente para ir directamente a sus ajustes.
- **Trackers control** (Control de trackers, solo en Roleplay): una tarjeta plegada con las opciones de los trackers (agentes de seguimiento) que se indican abajo.
- **Agent suite**: abre un visor donde lees y editas lo que los agentes guardaron para este chat.
- **Review agent outputs** (Revisar resultados de los agentes): hace que los cambios en el lorebook (libro de trasfondo), el resumen y la tarjeta de personaje esperen tu aprobación. En Roleplay está dentro de **Trackers control**. Consulta [Aprobaciones de agentes y el Agent suite](approvals-and-agent-suite.md).

Opciones dentro de **Trackers control**:

- **Attach chat summaries** (Adjuntar resúmenes del chat): desactivado de forma predeterminada. Añade los resúmenes guardados del chat a las solicitudes de los agentes, incluidos los reintentos. No elimina los resúmenes de la respuesta principal ni detiene la generación de resúmenes. Los agentes con acceso completo al prompt principal (las instrucciones enviadas a la IA) pueden seguir leyendo los resúmenes ahí.
- **Attach lorebooks to trackers** (Adjuntar lorebooks a los trackers): los trackers también reciben las entradas de lorebook usadas para la respuesta principal. Esta opción aparece en cuanto el chat tiene un agente tracker.
- **Individual tracker schedule** (Programación individual de trackers): impide que un tracker se ejecute después de cada respuesta. Lo ejecutas a mano desde el HUD (la superposición de estado en pantalla en Roleplay).

### Dar a un agente un lorebook de referencia

1. En **Chat settings**, abre **Agents** y luego los ajustes del agente.
2. Activa **Attach lorebook for the specific agent** (Adjuntar un lorebook para este agente). Empieza desactivado.
3. Elige un libro en **Reference lorebook** (Lorebook de referencia).

La elección pertenece a este agente en este chat. Las entradas coincidentes siguen las reglas de activación habituales de los lorebooks y van a este agente, también en los reintentos manuales. Este ajuste no añade el libro a la respuesta principal ni a agentes no relacionados, pero los agentes que se ejecutan juntos también pueden ver las mismas entradas. Los libros eliminados o no disponibles no aportan nada.

<a id="when-agents-run"></a>

## Cuándo se ejecutan los agentes

Cada agente se ejecuta en un punto alrededor de tu respuesta, llamado su **pipeline phase** (fase de la tubería). Cada agente integrado tiene un valor predeterminado. Puedes cambiarlo en el editor del agente.

| Fase | Cuándo se ejecuta | Ejemplos |
| --- | --- | --- |
| **Pre-generation** | Antes de la respuesta. Puede añadir contexto al prompt. | Búsqueda de conocimiento |
| **Parallel** | Al mismo tiempo que la respuesta. No puede cambiar la respuesta. | Reacciones del público en vivo |
| **Post-processing** | Después de la respuesta. Puede leer la respuesta, y los agentes de reescritura pueden editarla. | La mayoría de los trackers, limpieza de prosa, imágenes |

Si vuelves a ejecutar un agente en una respuesta anterior, el motor parte de las [variables de chat](../prompts/macros.md#chat-variables) guardadas y deshace los cambios registrados con las respuestas posteriores. Los cambios manuales en los ajustes del chat no se vinculan a ninguna respuesta y pueden seguir apareciendo al reintentar.

<a id="tell-whether-an-agent-ran"></a>

## Saber si un agente se ejecutó

- Los trackers escriben en el HUD y en los paneles de tracker. Si la hora, la ubicación, el estado de ánimo o las estadísticas cambiaron, un tracker se ejecutó.
- **Agent activity** (Actividad de los agentes) en **Chat settings** enumera notas breves de los agentes. El icono de **Actividad de los agentes** gira mientras los agentes trabajan y muestra un punto cuando un agente falla. Consulta [Agent activity](../roleplay/getting-started.md#agent-activity).
- **Prose Guardian** y **Continuity Checker** cambian el texto de la respuesta. Si la respuesta se limpió o corrigió, se ejecutaron.
- Para un rastro completo, activa **Debug mode** (Modo de depuración) en **Settings → Advanced → Debug & support** (Configuración → Avanzado → Depuración y soporte). Registra el prompt y la respuesta de cada agente en la consola del servidor, y las entradas de depuración de los agentes también aparecen en la consola del navegador. Las inyecciones de prompt guardadas en caché se muestran en la pestaña **Injections** (Inyecciones) de **Agent activity**.

### Leer lo que pensó un agente

Algunos modelos piensan antes de responder. Sus pensamientos muestran por qué un agente decidió lo que hizo, y eso ayuda cuando ajustas su prompt o eliges un modelo para él.

1. Activa **Debug mode** en **Settings → Advanced → Debug & support** (Configuración → Avanzado → Depuración y soporte).
2. Envía un mensaje o vuelve a ejecutar el agente.
3. Abre la pestaña **Injections** de **Agent activity**.
4. En **Agent thoughts** (Pensamientos de los agentes), haz clic en un agente. Si hizo varias llamadas, cada una tiene su propia etiqueta.

Si la lista dice que un agente no envió pensamientos, su modelo no pensó o no compartió lo que pensó. La mayoría de los agentes solo piensan cuando la cuenta que usan tiene un nivel de **Reasoning effort** (Esfuerzo de razonamiento). Consulta [Parámetros para agentes](../prompts/generation-parameters.md#parameters-for-agents).

Marinara muestra los últimos 20.000 caracteres de los pensamientos de cada llamada y no los guarda con el chat. Los pensamientos se borran cuando empieza la siguiente respuesta, cuando usas **Clear all** (Borrar todo), cuando abres otro chat y cuando recargas la página. La consola del servidor también los muestra.

<a id="see-which-model-each-agent-uses"></a>

## Ver qué modelo usa cada agente

Cada agente del panel **Agents** muestra el modelo que usan sus ejecuciones, así que puedes comprobar todos los agentes sin abrir su editor. Con un chat abierto, el grupo **In this chat** (En este chat) muestra los agentes de ese chat.

- La etiqueta delante del modelo indica de dónde viene el modelo. **Override** (Alternativo) es el **Model override** (Modelo alternativo) propio del agente. **Inherited** (Heredado) es el modelo de la tarea **Agents** en **Connections** (Conexiones), o el modelo del chat. **Chat override** (Alternativo del chat) es un modelo elegido para este agente en los ajustes de este chat.
- **If it fails** (Si falla) nombra el modelo configurado para tomar el relevo cuando falla el modelo del agente, o **none** (ninguno). Muestra lo que configuraste, que puede ser distinto del modelo que respondió la última vez.
- **Max output** (Salida máxima) es el máximo de tokens (fragmentos de texto) que el agente puede escribir en una respuesta. Cuando el modelo permite menos, la fila muestra ese número menor junto al que fijaste. **Context** (Contexto) es cuántos mensajes recientes del chat lee el agente.
- **Model: N/A** (Modelo: no aplica) marca un agente cuyo propio flujo de trabajo o paquete elige el modelo, como **Gacha Forge**, o uno que no hace llamadas al modelo, como **3D Avatars**.
- Una advertencia **Skipped** (Omitido) significa que el agente no se ejecuta hasta que corrijas su modelo.

Cuando el modelo de un agente falla y su modelo **If it fails** toma el relevo, un aviso nombra los agentes, el modelo que falló con su código de error y el modelo que tomó el relevo. **Fix** (Corregir) abre **Connections**. **Agent settings** (Ajustes del agente) abre el agente. Cuando varios agentes compartían la solicitud, **Agents panel** (Panel de agentes) abre la lista en su lugar.

## Vigilar el costo

Cada agente añade sus propias instrucciones y a menudo su propia llamada al modelo. Marinara agrupa en una sola llamada los agentes que comparten una conexión cuando puede.

Un indicador encima de la lista de agentes estima los tokens (fragmentos de texto) y las llamadas adicionales por turno. Toca el icono de ayuda junto a él para ver los detalles. Se pone ámbar con un icono de advertencia cuando la carga es pesada. El costo real es más alto que la estimación, porque cada llamada también envía el historial del chat, y muchas envían además los detalles de los personajes.

Si ves la advertencia, quita los agentes que no necesites o mueve algunos a una conexión más barata o local. Un **Reasoning effort** (Esfuerzo de razonamiento) guardado en una conexión también se aplica a los agentes que la usan. Consulta [Parámetros para agentes](../prompts/generation-parameters.md#parameters-for-agents).

<a id="install-and-update-agents"></a>

## Instalar y actualizar agentes

Abre el panel **Agents** (el icono de las estrellas, Sparkles, en la barra superior) y haz clic en **Agent organizer**. Funciona en computadora y en el teléfono.

En una computadora, el panel **Agents** puede flotar en su propia ventana, para permanecer abierto junto al chat mientras la barra lateral sigue mostrando Chats. Una ventana ancha muestra sus tarjetas en columnas. Abre un agente o **Browse agents** (Explorar agentes) desde la ventana, y el panel pasa a la barra lateral hasta que cierres lo que abriste; entonces vuelve a su propia ventana. Consulta [Hacer flotar un panel junto a tu trabajo](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

- **Home** (Inicio) muestra agentes destacados, **Starter kits** (Kits de inicio: conjuntos de agentes para un tipo de juego) y un estante para cada sección, como **Apps**, **Chat games** (Juegos de chat), **Writing help** (Ayuda para escribir), **Memory & lore** (Memoria y trasfondo) y **Trackers** (Agentes de seguimiento).
- **Not installed** (No instalados) enumera los agentes que aún puedes obtener.
- **Updates** (Actualizaciones) enumera los agentes instalados que tienen una versión más reciente. **Installed** (Instalados) enumera todo lo que tienes, con la versión y el tamaño.
- La búsqueda y el filtro de modo acotan todas las listas.
- Selecciona un agente para ver su descripción, tamaño de descarga, permisos, compatibilidad y **Version history** (Historial de versiones). Haz clic en **Get** para instalarlo. El menú **⋯** ofrece **Uninstall** (Desinstalar).
- El menú **⋯** junto al título tiene **Update all** (Actualizar todo) (cuando hay actualizaciones), **Install all** (Instalar todo), **Custom sources** (Fuentes personalizadas) (cuando tu servidor las permite, consulta [Repositorios de agentes y extensiones externas](agent-repositories.md)), **Refresh catalog** (Refrescar catálogo) y **Uninstall all** (Desinstalar todos).

Los agentes instalados se agrupan como **Apps**, **Writer agents**, **Tracker agents** y **Misc agents**, además de **Custom agents** para los que tú crees. Las **Apps** son paquetes con su propia pestaña Home, como Noodle y Slurp. Las usas de forma independiente en lugar de añadirlas a un chat.

Un paquete marcado **Rules** no es un agente. Añade un conjunto de reglas de Game mode, como 5e (SRD 5.1), que eliges en **Rules** al crear una partida. Consulta [Jugar con un conjunto de reglas](../game/rulesets.md). El paquete 5e está en vista previa, así que solo lo muestra un Engine en la rama `staging`.

Desinstalar un paquete elimina su código y sus ajustes, pero conserva los mensajes y el historial de tu chat. Borrar un agente personalizado lo elimina para siempre.

### Leer las guías de un agente

Abre la página del agente en **Agent organizer** y haz clic en **Read how this agent works** (Leer cómo funciona este agente). Su descripción general se abre en la ventana de documentación. También puedes abrir la misma ventana con el botón del libro en la cabecera de la página de un agente descargado. Elige un tema de la lista para leer más. En un teléfono, usa la flecha atrás para volver a la lista de temas. Cierra la ventana para volver a la página del agente.

**View source** (Ver el original) abre la guía original. Algunos agentes todavía tienen solo un resumen breve o un enlace externo mientras sus autores añaden guías por tema. Si una guía no carga, inténtalo de nuevo cuando tengas conexión. Las guías que abriste antes pueden estar disponibles hasta siete días; una guía guardada puede estar desactualizada.

**Version history** muestra las tres entradas más recientes. Haz clic en **Show older versions** (Mostrar versiones anteriores) para desplegarlo, o en **Show fewer versions** (Mostrar menos versiones) para acortarlo de nuevo. La última versión también aparece en **What's new** (Novedades).

### Actualizar agentes

Cuando existe una versión compatible más reciente de un paquete instalado, se abre una ventana **Agent updates available** (Actualizaciones de agentes disponibles). Enumera cada actualización con su versión e indica si necesita un reinicio.

1. Desmarca la casilla de cualquier actualización que quieras omitir. Todas las actualizaciones empiezan seleccionadas.
2. Lee **What's new** si el paquete publicó notas. **More** (Más) muestra completa una nota larga. Un punto marca un cambio que vas a notar.
3. Haz clic en **Update all** (o en **Update 2 of 3**, Actualizar 2 de 3, cuando hayas desmarcado algunas). Cada fila muestra **Updated** (Actualizado) o **Failed** (Falló). Una fila fallida muestra el motivo y **Retry** (Reintentar).
4. Si una actualización necesita un reinicio, haz clic en **Restart now** (Reiniciar ahora), o reinicia Marinara más tarde.

Haz clic en **Not now** (Ahora no) para conservar tus versiones. Marinara no vuelve a preguntar por una versión que omitiste. Puedes actualizar desde **Agent organizer** en cualquier momento. Los paquetes instalados siguen funcionando en su versión actual, incluso cuando no se puede llegar al catálogo. **See in Agent organizer** (Ver en Agent organizer) abre la página del agente.

Las actualizaciones solo se aplican a los paquetes que instalaste. Los paquetes viven en el servidor de Marinara, así que los clientes de navegador usan lo que el servidor tiene instalado.

Cuando actualizas desde una versión del Engine que incluía estas funciones, Marinara descarga los paquetes correspondientes una sola vez y conserva las selecciones de tus chats, los ajustes y el historial. Si no puede llegar al catálogo, lo reintenta en el siguiente arranque.

## Guías relacionadas

- [Referencia de agentes descargables](built-in-agents.md)
- [Avatares 2D y 3D](avatars.md)
- [Crear agentes personalizados](custom-agents.md)
- [Repositorios de agentes y extensiones externas](agent-repositories.md)
- [Aprobaciones de agentes y el Agent suite](approvals-and-agent-suite.md)
- [HUD y trackers de Roleplay](../roleplay/hud-and-trackers.md)
