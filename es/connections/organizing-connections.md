# Organizar las conexiones

Esta guía explica cómo mantener ordenadas tus cuentas y tus modelos en el panel **Connections** (Conexiones): plegar, marcar con estrella, mover, quitar, las carpetas, Shuffle y la exportación. Para añadir una cuenta, consulta [Conectarse a un proveedor de IA](connecting-to-a-provider.md).

En una computadora, el panel **Connections** puede flotar en su propia ventana. Se abre con ancho suficiente para mostrar los ajustes de un modelo, un dispositivo u otra lista de modelos junto a la lista de cuentas. Consulta [Hacer flotar un panel junto a tu trabajo](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## La lista de cuentas

La pestaña **Accounts** (Cuentas) del panel enumera tus cuentas. Cada cuenta muestra su imagen, su nombre, su número de modelos y su dirección. Cuando una cuenta necesita tu atención, una etiqueta junto a su nombre indica el motivo: **Off**, **Needs key**, **Low balance** (queda menos de 1 en su moneda) o **No credit left**. Cuando Marinara puede leer el saldo o el uso del plan de una cuenta, los muestra en **Edit account** (Editar cuenta), en **Usage and balance** (Uso y saldo). Una fila de modelo muestra la imagen del modelo, su nombre e insignias como la tarea que hace —**Main** (Principal), **Agents** (Agentes), **Images** (Imágenes)—, **Custom settings** (Ajustes personalizados), su precio o **Plan** para los modelos incluidos en una suscripción. Los modelos que Marinara ejecuta en este dispositivo están en la pestaña **Built-in** (Integrados). Consulta [Configuración del modelo integrado](local-model.md).

Haz clic en la fila de una cuenta para plegar sus modelos, y haz clic de nuevo para mostrarlos. Marinara recuerda qué cuentas plegaste.

En la parte superior de la pestaña **Accounts**, **Add** (Añadir) abre **Add account** (Añadir cuenta) e **Import / Export** (Importar / Exportar) abre **Import / Export connections** (Importar / Exportar conexiones) (consulta [Exportar e importar](#export-and-import)). El cuadro de búsqueda, **Search N models** (Buscar en N modelos), filtra la lista a medida que escribes. **Sort accounts** (Ordenar cuentas), a su lado, ordena las cuentas: **Manual order** (Orden manual; arrastra para reordenar), **A-Z**, **Z-A**, **Newest** (Más recientes) u **Oldest** (Más antiguos). **New folder** (Nueva carpeta) añade una carpeta (consulta [Carpetas](#folders)).

**More actions** (Más acciones; tres puntos), junto al cuadro de búsqueda, tiene estos elementos:

| Elemento | Qué hace |
| --- | --- |
| **Select models** (Seleccionar modelos) | Te permite mover, exportar o borrar varios modelos a la vez. |
| **Export all accounts** (Exportar todas las cuentas) | Consulta [Exportar e importar](#export-and-import). |
| **Fold all accounts** (Plegar todas las cuentas), **Open all accounts** (Abrir todas las cuentas) | Pliega o abre todas las cuentas. |
| **Group by account** (Agrupar por cuenta), **Group by folder** (Agrupar por carpeta) | Cambia cómo se agrupan los modelos. Consulta [Carpetas](#folders). |
| **Show only Off or Needs key** (Mostrar solo las cuentas desactivadas o sin clave) | Muestra solo las cuentas que necesitan atención. La opción aparece solo cuando una cuenta necesita atención. |
| **Show cost badges** (Mostrar insignias de costo), **Prices, plan badges and balances** (Precios, insignias de plan y saldos) | Muestra el precio de cada modelo y las insignias de plan y los saldos que Marinara lee de tus servicios. |

Algunas cuentas llegan a modelos de varios creadores, como NanoGPT o un proxy. Sus modelos se agrupan bajo encabezados como **via NanoGPT**.

### Acciones de la cuenta

Haz clic en **⋯** en la fila de una cuenta:

| Acción | Qué hace |
| --- | --- |
| **Edit account** | Abre sus ajustes, incluidos **Name** (Nombre), **Address** (Dirección), **API key** (clave de API) y **Use this account** (Usar esta cuenta). |
| **Replace key** (Reemplazar clave) | Pega una clave nueva. Si la clave antigua está en otras cuentas, Marinara pregunta si también quieres actualizarlas. |
| **Test** (Probar) | Comprueba la clave y muestra el resultado. |
| **Add model** (Añadir modelo) | Abre la lista de modelos de la cuenta. |
| **Select models** (Seleccionar modelos) | Te permite mover o borrar varios modelos a la vez. |
| **Duplicate** (Duplicar) | Añade una copia de la cuenta con copias de sus modelos. |
| **Turn off** (Desactivar) / **Turn on** (Activar) | Hace que Marinara deje de usar la cuenta o vuelva a usarla. |
| **Delete account** (Borrar cuenta) | Consulta más abajo. |

Para borrar una cuenta, haz clic en **Delete account**. Marinara te pide que confirmes y enumera lo que usa sus modelos en **Used by** (Lo usa): chats, agentes, modelos y tareas. Haz clic en **Delete with its N models** (Borrar con sus N modelos) para quitar la cuenta y sus modelos. Después, esos chats y esas tareas necesitan otro modelo. Si un modelo no se puede quitar, el editor lo enumera en **This account still has models. Remove these first:** (Esta cuenta todavía tiene modelos. Quita estos primero:). Abre cada uno y quítalo.

En **Edit account**, **Test account** (Probar cuenta) comprueba la clave, **Usage and balance** muestra el uso del plan y **More options** (Más opciones) tiene **Requests per minute** (Solicitudes por minuto) y **Parallel requests** (Solicitudes en paralelo).

### Iconos de proveedor

Cada cuenta muestra el icono de su servicio. Los iconos vienen con Marinara y nunca se cargan desde internet. Una dirección personalizada muestra el icono de un servidor o una pasarela conocidos cuando su dirección o su nombre contiene uno, por ejemplo Ollama, LM Studio, KoboldCpp, Bifrost o LiteLLM. Si no, muestra la primera letra de su nombre. Para elegir el tuyo, haz clic en la imagen de una cuenta y luego elige el logotipo de un servicio, sube una imagen o usa letras.

<a id="starred-models"></a>

## Modelos con estrella

Una estrella marca los modelos que quieres encontrar rápido. Los modelos con estrella aparecen en **Starred** (Con estrella), cerca de la parte superior de cada selector de modelos: las ventanas **Model for** (Modelo para) de la pestaña **Jobs** (Tareas), **Model for this chat** (Modelo para este chat) y los campos de modelo de **Chat settings** (Ajustes del chat) y del editor de agentes.

Para marcar un modelo con estrella, haz clic en su estrella en la lista **Add model** de la cuenta, o elige **Star** (Marcar con estrella) en el menú **⋯** del modelo. Darle una tarea a un modelo también lo guarda.

Para quitarle la estrella a un modelo, haz clic de nuevo en su estrella. Marinara quita el modelo y muestra **Undo** (Deshacer) durante unos segundos. Marinara conserva el modelo, sin su estrella, si un chat lo usa, si el modelo tiene un papel en **Jobs**, si tiene sus propios ajustes o si es el último modelo de su cuenta. El mensaje indica el motivo.

Para cambiar el orden, haz clic en **Edit order** (Editar orden) junto a **Starred** en un selector de modelos y arrastra un modelo por su asa. Puedes mezclar modelos de distintas cuentas en cualquier orden. Con el teclado, pon el foco en un asa y pulsa **Alt + Up** o **Alt + Down**. Haz clic en **Done** (Listo) al terminar. Mientras ordenas, hacer clic en un modelo no lo elige. El orden se guarda con tus otros ajustes, por lo que todos los dispositivos muestran el mismo. También se usa en la lista **Starred** de cada cuenta. Si marcas un modelo con una estrella más tarde, se añade al final.

## Acciones del modelo

Haz clic en **⋯** en una fila de modelo:

| Acción | Qué hace |
| --- | --- |
| **Use for…** (Usar para…) | Abre la lista de tareas. Haz clic en una para asignársela al modelo, igual que al elegirlo en la pestaña **Jobs**. Una marca indica las tareas ya asignadas. |
| **Edit model** (Editar modelo) | Abre sus ajustes. Hacer clic en la fila del modelo hace lo mismo. |
| **Move to account…** (Mover a la cuenta…) | Mueve el modelo a otra cuenta. Después usa la clave de esa cuenta. |
| **Folder** (Carpeta) | Pone el modelo en una carpeta. |
| **Duplicate** | Hace una copia completa con los mismos ajustes. |
| **Add to Shuffle** (Añadir a Shuffle) / **Remove from Shuffle** (Quitar de Shuffle) | Consulta [Shuffle](#shuffle). |
| **Change picture** (Cambiar imagen) | Abre las opciones de imagen. |
| **Remove** (Quitar) | Borra el modelo después de que confirmes. La confirmación enumera lo que lo usa. |

Cuando mueves un modelo, su nombre, su imagen, sus tareas y sus chats se mueven con él, y las opciones del servicio se restablecen.

En una computadora, puedes arrastrar una fila de modelo sobre un chat para usar ese modelo en el chat.

### La ventana de ajustes de un modelo (computadora)

En una computadora, los ajustes de un modelo se abren en una ventana flotante, sin atenuar la pantalla de fondo. Puedes seguir usando el resto de Marinara mientras está abierta.

- Arrastra la ventana por su cabecera y cambia su tamaño desde los bordes. Suéltala en el borde izquierdo o derecho de la pantalla para acoplarla allí, o en el borde superior para que ocupe toda la pantalla. Se abre donde la dejaste, para cualquier modelo.
- Abre un modelo desde una ventana flotante de **Connections**, y esa ventana pasa a la barra lateral mientras los ajustes están abiertos. La lista de modelos sigue visible en la barra lateral, para que puedas cambiar de modelo.
- Haz clic en otro modelo de la lista para mostrar sus ajustes. Si tienes cambios sin guardar, Marinara pregunta primero: **Keep editing** (Seguir editando), **Discard** (Descartar) o **Save & close** (Guardar y cerrar).
- Cuando la ventana es ancha, los ajustes se distribuyen en dos columnas, para que tengas que desplazarte menos.
- **Escape** o la **×** la cierra. Si la ventana de **Connections** pasó a la barra lateral, vuelve a su ventana flotante en la misma posición, y la barra lateral muestra lo que mostraba antes. En un teléfono, los ajustes de un modelo se siguen abriendo como un panel.

<a id="folders"></a>

## Carpetas

Las carpetas agrupan tus cuentas y modelos, por ejemplo **RP** y **Work**. Elige **Group by folder** en **More actions** para mostrarlas.

Para poner una cuenta entera en una carpeta, arrastra su tarjeta a esa carpeta, o haz clic en **⋯** en la cuenta y elige **Folder**. Los modelos de la cuenta se mueven con ella, y los que añadas a la cuenta después van a la misma carpeta. También puedes poner en una carpeta una cuenta que aún no tiene modelos.

Un modelo también puede estar en una carpeta propia, aparte de su cuenta. Esa carpeta muestra entonces una segunda tarjeta de la cuenta con solo ese modelo, y el selector de modelos del chat también lo lista allí. Si mueves la cuenta más tarde, ese modelo se queda en su propia carpeta. Para devolver el modelo a la tarjeta principal, elige para él la carpeta de la cuenta, o arrastra su tarjeta a esa carpeta.

1. Haz clic en **⋯** en un modelo y elige **Folder**.
2. Elige una carpeta, o haz clic en **New folder…** (Nueva carpeta…), escribe un nombre y haz clic en **Create** (Crear).

Una carpeta puede tener un icono y un color. Para cambiar el nombre de una carpeta o borrarla, abre su menú **⋯**. El mismo menú tiene **New subfolder** (Nueva subcarpeta) y **Move folder** (Mover carpeta): las carpetas pueden contener carpetas, consulta [Carpetas dentro de carpetas](../characters/library-organization.md#folders-inside-folders). Borrar una carpeta conserva sus cuentas y modelos: pasan a la carpeta que la contenía, o a **Not in a folder** (Sin carpeta).

## Shuffle

Shuffle permite que un chat elija un modelo distinto cada vez que escribe una respuesta. Úsalo para repartir las solicitudes entre varios servicios o modelos.

1. Haz clic en **⋯** en cada modelo que quieras en el grupo y elige **Add to Shuffle**.
2. En un chat, abre **Model for this chat** desde la entrada del chat, o **Chat settings → Connection → Model** (Ajustes del chat → Conexión → Modelo), y elige **Shuffle** (Aleatorio).

Entonces cada respuesta elige un modelo al azar de tu grupo de Shuffle.

<a id="pick-some-models-more-often"></a>

### Elegir algunos modelos más a menudo

Todos los modelos del grupo tienen la misma probabilidad, salvo que les asignes pesos. Usa los pesos cuando un modelo deba escribir la mayoría de las respuestas y los demás deban aportar variedad.

1. Abre **Settings → Advanced → Features** (Configuración → Avanzado → Funciones) y activa **Weighted shuffle** (Aleatorio ponderado).
2. En un chat, abre **Model for this chat** y elige **Shuffle**.
3. Escribe un peso en el campo junto a cada modelo del grupo y luego pulsa <kbd>Enter</kbd> o haz clic fuera del campo.

La probabilidad de un modelo es su peso dividido entre el total de todos los pesos. Con pesos 1, 4 y 2, los tres modelos escriben en promedio 1, 4 y 2 de cada 7 respuestas. El porcentaje junto a cada campo muestra esa proporción. Un modelo pendiente de revisión, o cuya cuenta está desactivada o necesita una clave, muestra **Skipped** en lugar de un porcentaje, porque Shuffle no lo elige. Pasa el puntero sobre **Skipped** para ver el motivo.

Un modelo nuevo empieza con 1. Un peso puede ser cualquier número de 0,001 a 1.000. Un número fuera de ese rango se ajusta al límite más cercano, así que 0 pasa a ser 0,001. Una proporción por debajo del 0,1% se muestra como `<0.1%`. Para sacar un modelo del grupo, desmárcalo. Cuando desactivas **Weighted shuffle**, los pesos se conservan pero no se usan, y todos los modelos vuelven a tener la misma probabilidad.

Si el modelo que eligió una respuesta falla y **Main** tiene un modelo **If it fails** (Si falla), ese modelo escribe la respuesta en su lugar. Un aviso nombra el modelo que falló y un motivo breve, como "key rejected", "rate limited" o "not found", con el código de error cuando el servicio lo envió. La respuesta conserva una pequeña etiqueta **Fallback** (Respaldo). Tócala, o pasa el puntero sobre ella, para volver a ver esa misma línea.

Una elección en **Model for this chat** cambia solo ese chat. Para cambiar el modelo de los chats nuevos, establece **Main** en la pestaña **Jobs**.

<a id="export-and-import"></a>

## Exportar e importar

Puedes exportar cuentas a un archivo para hacer una copia de seguridad o pasarlas a otra instalación, y luego importarlas más tarde.

> **Advertencia:** Las exportaciones nunca incluyen las API keys. Después de importar, abre cada cuenta y vuelve a escribir su clave. Nunca compartas una clave con nadie.

- **Exportar un modelo:** ábrelo con **Edit model** y haz clic en **Export model** (Exportar modelo).
- **Exportar algunos o todos:** haz clic en **Import / Export** y luego en **Export** (Exportar). Marca los modelos que quieras y haz clic en **Export (N)** (Exportar: N). Para exportar todas las cuentas a la vez, abre **More actions** y elige **Export all accounts**. Marinara te recuerda que el archivo no contiene claves. Haz clic en **Export**.
- **Exportar los modelos seleccionados:** elige **Select models** en **More actions**, marca los modelos y luego haz clic en **Export** en la barra inferior.
- **Importar:** haz clic en **Import / Export** y luego en **Import** (Importar). Suelta uno o más archivos (`.json`, `.jsonl` o `.zip`) sobre la ventana, o haz clic para buscarlos. Esto incluye el `marinara-connections.zip` que exportaste. Cada cuenta importada tiene una clave vacía hasta que la rellenas.

Un solo modelo se descarga como un archivo `.connection.json`. Varios se descargan juntos como `marinara-connections.zip`. Las estrellas se incluyen. El catálogo de modelos del servicio no se incluye, así que se vuelve a cargar la primera vez que abres los modelos de la cuenta.

## Guías relacionadas

- [Conectarse a un proveedor de IA](connecting-to-a-provider.md)
- [Resumen de Chat settings](../chats/chat-settings.md)
