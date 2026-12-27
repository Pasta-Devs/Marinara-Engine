# Cómo gestionar tu lista de chats

El panel **Chats** contiene todos tus chats. Úsalo para iniciar, buscar, ordenar, organizar y eliminar chats. Para abrirlo, haz clic en **Chats** en la barra superior. Si no lo ves, abre primero **Más**.

En una computadora, **Chats** se abre en la barra lateral, en el mismo lugar que **Personajes** y los demás paneles. Solo se muestra un panel a la vez: abrir un panel reemplaza **Chats**, y hacer clic en **Chats** lo trae de vuelta. La barra lateral está a la derecha, a menos que establezcas **Lado de la barra lateral** en **Izquierda** (consulta [Ajustes de apariencia](../appearance/appearance-settings.md#other-app-style-controls)). En un teléfono o una tableta, se abre como un panel a pantalla completa.

En una computadora, **Chats** también puede flotar en su propia ventana junto al chat, para permanecer abierto mientras un panel usa la barra lateral: haz clic en **Float Chats** (Hacer flotar los chats) en su cabecera o arrastra la cabecera hacia fuera. El chat que elijas en la ventana se abre detrás y la ventana permanece abierta. Consulta [Hacer flotar un panel junto a tu trabajo](windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## La lista de chats y las pestañas de modo

En la parte superior del panel hay tres pestañas de modo. Cada pestaña muestra solo los chats de ese modo.

| Pestaña | Modo |
| --- | --- |
| **CONVO** | Conversation (Conversación): un chat estilo mensajería. |
| **RP** | Roleplay: una escena con personajes y seguimiento del mundo. |
| **GM** | Game (Juego): un RPG para un solo jugador dirigido por la IA. |

Cada fila muestra el nombre del chat y los avatares de sus personajes. En los chats de Conversation, un punto de color sobre un avatar muestra el estado de ese personaje. Una insignia roja es el número de mensajes sin leer. Una fila con un pequeño icono de rama y un número es un chat con varias ramas, agrupadas en una sola fila. Consulta [Ramas de chat](branches.md).

## Cómo empezar un chat

Antes de empezar: añade al menos una cuenta en **Connections** (Conexiones). Consulta [Cómo conectarte a un proveedor de IA](../connections/connecting-to-a-provider.md).

1. Haz clic en la pestaña del modo que quieras.
2. Toca **Add** (Añadir; el botón **+**) en la parte superior del panel.

Marinara crea el chat y lo abre. **Chat Settings** (Ajustes del chat) y un asistente de configuración se abren a su lado. El chat empieza con el nombre **New Conversation**, **New Roleplay** o **New Game**. Si guardaste un perfil de ajustes predeterminado con estrella para Conversation o Roleplay, Marinara lo aplica al chat nuevo. Consulta [Perfiles de ajustes](settings-profiles.md).

Si no funcionó: si no tienes ninguna cuenta guardada, se abre la ventana **Add account** (Añadir cuenta) en lugar de un chat. Elige un servicio, haz clic en **Connect** (Conectar) y luego elige un modelo. Los pasos completos están en [Cómo conectarte a un proveedor de IA](../connections/connecting-to-a-provider.md).

## Cómo importar un chat

**Import / Export** (Importar / Exportar), en la parte superior del panel, abre la ventana **Import / Export Chats** (Importar / Exportar chats). Importa chats `.jsonl` de SillyTavern o Marinara, o un `.zip` de ellos, y exporta chats como un solo `.zip`. Consulta [Importar un chat como un chat nuevo](export-import.md#import-a-chat-as-a-new-chat) y [Exportar varios chats a la vez](export-import.md#export-several-chats-at-once).

## Cómo renombrar un chat

El nombre del chat es solo para ti. No se envía al modelo.

1. Abre el chat y luego abre **Chat Settings**.
2. En **Chat Name** (Nombre del chat), haz clic en el nombre actual.
3. Escribe el nombre nuevo y luego pulsa <kbd>Enter</kbd> o haz clic en la marca de verificación.

Consulta [Descripción general de Chat Settings](chat-settings.md) para saber cómo abrir el panel.

<a id="delete-a-chat"></a>

## Cómo eliminar un chat

1. Toca el botón de la papelera en la fila del chat. En una computadora, aparece cuando pasas el cursor sobre la fila.
2. En el cuadro de diálogo **Delete chat** (Eliminar chat), haz clic en **Delete** (Eliminar).

Eliminar es permanente. También detiene cualquier respuesta que aún se esté escribiendo para ese chat.

Si el chat tiene varias ramas, el cuadro de diálogo dice cuántas hay y ofrece **Delete This Branch Only** (Eliminar solo esta rama) o **Delete All N branches** (Eliminar las N ramas). Para gestionar las ramas sin eliminar el chat, consulta [Eliminar una rama](branches.md#delete-a-branch).

El ajuste de toda la app **Confirm before deleting** (Confirmar antes de eliminar) controla estos cuadros de diálogo. Está activado de forma predeterminada. Lo encontrarás en **Settings → General** (Configuración → General).

## Carpetas de chat

Las carpetas agrupan chats dentro de una pestaña de modo.

1. Abre una pestaña que tenga al menos un chat. Solo entonces aparece **New Folder** (Nueva carpeta) debajo de las pestañas.
2. Haz clic en **New Folder**. La carpeta se llama **unnamed** (Sin nombre), y las siguientes, **unnamed 2** y **unnamed 3**.

| Para hacer esto | Haz esto |
| --- | --- |
| Renombrar una carpeta | Haz doble clic o doble toque en ella, o selecciónala y pulsa <kbd>F2</kbd>. Un nombre vacío se ignora. |
| Eliminar una carpeta | Haz clic en el botón de la papelera de la fila de la carpeta. Aparece un cuadro de diálogo **Delete folder** (Eliminar carpeta) cuando la carpeta contiene chats o carpetas. Los chats pasan a la carpeta que la contenía, o al nivel superior, y no se eliminan. |
| Crear una carpeta dentro de otra | Haz clic en **New subfolder** (Nueva subcarpeta) en la fila de la carpeta. Las carpetas se anidan hasta seis niveles: consulta [Carpetas dentro de carpetas](../characters/library-organization.md#folders-inside-folders). |
| Mover una carpeta dentro de otra | Arrástrala sobre el nombre de la otra carpeta, o haz clic en **Move folder** (Mover carpeta) en su fila. |
| Reordenar las carpetas | Arrastra una carpeta hacia arriba o hacia abajo. El menú de orden cambia a **Custom** (Personalizado). |
| Mover un chat a una carpeta | Arrastra la fila del chat sobre la carpeta. En una pantalla táctil, primero mantén pulsado el chat durante medio segundo aproximadamente. |
| Sacar un chat de una carpeta | Arrástralo al área vacía debajo de las carpetas. |

Con varios chats seleccionados, arrastrar uno mueve toda la selección. Los chats que no están en carpetas aparecen debajo de las carpetas.

## Cómo buscar, ordenar y filtrar

### Encontrar un chat por su nombre

Cada pestaña tiene un cuadro de búsqueda. Su marcador de posición es **Search conversations**, **Search roleplays** o **Search games**. Escribe una palabra. La búsqueda coincide con los nombres de los chats, las etiquetas y los nombres de los personajes, no con el texto de los mensajes.

### Encontrar un mensaje en todos los chats

1. Toca **Search all chats** (Buscar en todos los chats), el botón que está junto al menú de orden.
2. Escribe tus palabras.

Busca en todos los chats y puede filtrar por modo, personaje, remitente y fecha.

El menú de orden (**Sort chats**, Ordenar chats) tiene estas opciones:

| Opción | Orden |
| --- | --- |
| **Custom** | El orden de tus carpetas. |
| **Manual order** (Orden manual) | Los chats en el orden en que los arrastras. Con el teclado, pon el foco en un chat y pulsa <kbd>Alt</kbd>+<kbd>Up</kbd> o <kbd>Alt</kbd>+<kbd>Down</kbd>. |
| **Recent** (Recientes) | Primero los que tuvieron actividad más reciente. Es el valor predeterminado. |
| **Newest** (Más nuevos) | Primero los creados más recientemente. |
| **Oldest** (Más antiguos) | Primero los más antiguos. |
| **A-Z** y **Z-A** | Por nombre. |

Cuando algún chat de la pestaña tiene una etiqueta, aparece un botón **Tags (N)** (Etiquetas: N). Haz clic en él para abrir la lista de etiquetas:

- Haz clic en una etiqueta para mostrar solo los chats que la llevan. Haz clic otra vez para ocultar los chats que la llevan en su lugar (la etiqueta se muestra como **− tag**). Un tercer clic la quita del filtro.
- Con varias etiquetas, elige **Any (OR)** (Cualquiera: O) para mostrar los chats que tengan cualquiera de ellas, o **All (AND)** (Todas: Y) para los chats que las tengan todas.
- Haz clic en **Clear** (Limpiar) para quitar todos los filtros de etiquetas.

Este panel no puede añadir etiquetas a un chat.

<a id="selecting-multiple-chats"></a>

## Cómo seleccionar varios chats

1. Haz clic en **More actions** (Más acciones; el botón **⋯** junto al menú de orden) y luego en **Select chats** (Seleccionar chats).
2. Haz clic en cada chat que quieras. Las filas muestran una casilla en lugar de abrirse.
3. Usa la barra de la parte inferior, que muestra cuántos chats hay seleccionados.

**Export** (Exportar) descarga los chats seleccionados como un solo archivo `.zip` de archivos `.jsonl` (consulta [Exportar varios chats a la vez](export-import.md#export-several-chats-at-once)). **Delete** te pide que confirmes en un cuadro de diálogo **Delete Chats** (Eliminar chats) y luego los quita. **Move** (Mover) los pone en una carpeta que elijas. Para salir del modo de selección, haz clic en **Done** (Listo) en la barra, o elige **More actions → Cancel selection** (Más acciones → Cancelar selección). Cambiar de pestaña también borra la selección.

<a id="applying-a-profile-to-several-chats"></a>

### Aplicar un perfil a varios chats

En las pestañas Conversation y Roleplay, **Profile** (Perfil) aplica un [perfil de ajustes](settings-profiles.md) a cada chat seleccionado. Elige **Default** (Predeterminado) para devolverlos a los ajustes predeterminados, lo que desactiva los mensajes autónomos. La conciencia entre chats está activada de forma predeterminada, así que aplicar **Predeterminado** la deja activada. Para desactivar ambos en muchos chats a la vez, guarda un perfil con ambos desactivados y aplica ese.

1. Selecciona los chats y luego haz clic en **Profile**.
2. Elige un perfil de la lista.
3. Confirma en el cuadro de diálogo.

Los chats adoptan los ajustes del perfil y a partir de entonces usan ese perfil. Sus mensajes, personajes, modelo, preset de prompt y persona se quedan como están. Para cambiar también el modelo, el preset de prompt y la persona a los del perfil, marca **Also switch their Model, prompt preset and persona to the profile's** antes de confirmar. Los lorebooks del perfil se añaden a cada chat.

Si un chat no se puede cambiar, sigue seleccionado y un mensaje indica cuántos chats se cambiaron, para que puedas intentarlo de nuevo.

## Chats recientes en la pantalla de inicio

La pantalla de iniCio tiene un widget **Recent chats** (Chats recientes) con tus chats más recientes. Cada uno muestra su nombre, una insignia de modo y su último mensaje. Haz clic en un chat para abrirlo. Si no tienes chats, dice **Your chats will show here** (Tus chats aparecerán aquí). Consulta [Widgets de inicio](../home/welcome.md#home-widgets).

## Guías relacionadas

- [Exportar e importar chats](export-import.md): formatos de archivo, importación y exportación en lote.
- [Ramas de chat](branches.md): grupos de ramas y eliminación de ramas.
- [Perfiles de ajustes](settings-profiles.md): los perfiles que puedes aplicar a muchos chats.
- [Ventanas, paneles y diseños](windows-and-layouts.md#float-a-panel-beside-your-work-computer): hacer flotar **Chats** en su propia ventana.
