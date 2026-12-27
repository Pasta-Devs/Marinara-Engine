# Horarios de personajes y mensajes autónomos

Los mensajes autónomos son mensajes que un personaje te envía primero, cuando llevas un rato en silencio. Un horario es el plan semanal de un personaje que hace que parezca despierto, ocupado o dormido a distintas horas. Ambos funcionan solo en Conversation Mode (modo Conversación).

Los horarios son opcionales. Con los horarios desactivados, los personajes igualmente te contactan según su locuacidad (con qué frecuencia un personaje inicia una conversación) y tu presencia.

Si solo quieres un horario, ve a [Activar los horarios](#turn-on-schedules).

## Activar los mensajes autónomos

Antes de empezar: abre un chat de Conversation. Los chats nuevos empiezan con esto activado (consulta [Conversation Mode: primeros pasos](getting-started.md)).

1. Abre **Chat Settings** (Ajustes del chat) en el chat.
2. Busca la sección **Autonomous Messaging**.
3. Activa **Autonomous Messages**.

Si no funcionó: los personajes permanecen en silencio mientras tu presencia es **Do Not Disturb** (consulta [Tu estado de presencia](getting-started.md#your-presence-status)).

### Definir el límite de mensajes de contacto

En **Chat Settings → Autonomous Messaging**, **Chat Check-In Cap** limita cuántos mensajes de contacto pueden enviar los personajes por día en este chat.

- **Default chat ceiling (talkativeness-based)** establece el límite según la locuacidad de cada personaje (tabla de abajo).
- **Numeric value** muestra un campo numérico. Escribe cualquier número entero de 1 o más. Los números altos pueden significar muchas solicitudes al modelo y muchas notificaciones.

Un personaje también puede tener su propio **Daily safety limit** (se define en su horario). El límite de un personaje funciona así:

- Si el tope del chat está en **Numeric value** y hay un **Daily safety limit**: gana el número más bajo.
- Si solo hay uno de los dos: se aplica ese número, aunque sea más alto que el número de locuacidad de abajo.
- Si no hay ninguno: el número sale de la locuacidad del personaje.

| Locuacidad del personaje | Mensajes de contacto por día |
| --- | --- |
| 80 o más | 8 |
| 60 a 79 | 6 |
| 40 a 59 | 5 |
| 20 a 39 | 3 |
| menos de 20 | 2 |

<a id="turn-on-schedules"></a>

## Activar los horarios

Antes de empezar: activa **Autonomous Messages**.

1. En **Chat Settings → Autonomous Messaging**, activa **Schedules**. (En el asistente de chat nuevo, la misma opción se llama **Generate Schedules**.) Los horarios que ya existen aparecen de inmediato.
2. Elige tu zona horaria en el campo de debajo.
3. Haz clic en **Generate** para crear horarios para los personajes que no tienen ninguno. El botón dice **Regenerate** cuando ya existen horarios.
4. Espera a que termine. Entonces aparece una lista **Edit schedules** con una fila por personaje. Una fila indica cuántos días están completos (por ejemplo **3 days scheduled**) o **Create schedule**. La lista solo se muestra cuando ya existen horarios.
5. Haz clic en la fila de un personaje para abrir su editor de horarios (sección siguiente).

Un horario pertenece al personaje y se reutiliza en todos los chats de Conversation. Desactivar **Schedules** en un chat lo mantiene desactivado allí y conserva el horario.

Cada solicitud de horario usa el modelo de la tarea **Schedules** en **Connections → Jobs**. Mientras esa tarea no tenga modelo, usa el modelo del chat, o Main cuando no hay ningún chat abierto. El modelo **If it fails** de la tarea responde una vez cuando el primero devuelve un error. El **Character Schedule Manager** (Gestor de horarios de personajes) y el editor de horarios tienen cada uno una lista **Generation model** que reemplaza la tarea solo para esa ventana; no se guarda. Las renovaciones y los demás lugares que generan horarios usan la tarea.

La renovación semanal automática está desactivada a menos que actives **Renew weekly** (Renovar cada semana) para ese personaje en el **Character Schedule Manager**. Ábrelo con el botón de calendario de la parte inferior de **Chats**, en la pestaña **CONVO**, junto al cuadro de estado.

Marinara intenta una renovación una vez por chat cada vez que carga la página de la app. Si falla, no lo intenta de nuevo hasta que recargues la página. Haz clic en **Generate** para intentarlo otra vez.

**Schedule generation preferences**, debajo de la zona horaria en **Chat Settings → Autonomous Messaging**, contiene una indicación de texto libre sobre cómo se escriben los horarios. Se aplica a todos los chats de Conversation la próxima vez que se generen horarios. Ejemplo:

```text
Make everyone go to sleep before midnight. I work 9-5 on weekdays.
```

## El editor de Schedules

El título del editor dice **Edit** más el nombre del personaje y **Schedule**.

Arriba, **Routine profile** muestra un resumen de la semana en lenguaje sencillo. Haz clic en **Generate summary** para crearlo, o en **Refresh summary** para actualizarlo. Después de cambiar el horario aparece **Summary may be stale**. **Generation model** elige el modelo que escribe los horarios. Empieza en **Schedules job (→ model)**, el modelo de la tarea **Schedules** en **Connections → Jobs**; elige otro modelo ahí para usarlo solo en este editor.

### Tuning

Abre **Tuning** para ver los controles principales.

- **Chat talkativeness**: un control deslizante con **Rare**, **Quiet**, **Balanced**, **Social** y **Very frequent**. El valor predeterminado es **Balanced**. Define con qué frecuencia el personaje inicia mensajes y se une a la conversación grupal, y su límite diario predeterminado.
- **Wait before checking in**: minutos de silencio antes de que el personaje pueda contactarte. El valor predeterminado es 120. Puedes usar de 15 a 360.
- **Check-in moments**: chips de **Morning**, **Goodnight**, **Meal breaks**, **After busy** y **Long absence**. Todos están activados. Haz clic en uno para desactivarlo.

Abre **Advanced timing** dentro de **Tuning** para tres controles más.

- **Daily safety limit**: el máximo de mensajes de contacto por día para este personaje. Déjalo en **Default**, o escribe un número entero de 1 o más. Si el chat también tiene un tope numérico, gana el número más bajo; si no, este número reemplaza el número de locuacidad.
- **Delay while you're away**: minutos extra antes de que el personaje responda mientras su estado es **Away**. Déjalo en blanco para un tiempo aleatorio de 1 a 3 minutos. Puedes usar de 0 a 120.
- **Delay while you're busy**: lo mismo mientras su estado es **Busy**. Déjalo en blanco para un tiempo aleatorio de 2 a 5 minutos. Puedes usar de 0 a 120.

Una respuesta por `@mention` también espera estos retrasos, así que establece el campo en 0 para que el personaje responda al instante. Si dejas un campo en blanco, la respuesta por `@mention` llega antes: de 5 a 15 segundos mientras su estado es **Away**, y de 30 a 90 segundos mientras es **Busy**.

<a id="shared-time-link-characters-schedules"></a>

### Tiempo compartido para vincular horarios de personajes

Vincula personajes que hacen cosas juntos, como compañeros de piso, un equipo o una pareja. **Schedule AI** organiza la semana de este personaje en torno a las semanas de los personajes vinculados. Un vínculo nunca cambia el horario del otro personaje.

1. Abre **Shared time** (Tiempo compartido) en el editor de horarios.
2. Haz clic en **Link characters** (Vincular personajes) y elige uno o más. Cada uno ocupa una fila. Los personajes del chat abierto aparecen primero, bajo **In this chat** (En este chat).
3. Elige un **Link type** (Tipo de vínculo) para cada fila. Consulta la tabla de abajo.
4. Opcional: describe qué hacen juntos en **What they share** (Qué comparten), por ejemplo `roommates; breakfast together at 7`.
5. Haz clic en **Save schedule** (Guardar horario). Los vínculos se guardan con el horario.

| Tipo de vínculo | Resultado |
| --- | --- |
| **Together** (Juntos) | Cada personaje tiene en cuenta al otro al planificar su horario. |
| **Follows** (Sigue) | El horario de este personaje se ajusta al del otro. |
| **Leads** (Guía) | El horario del otro personaje se ajusta al de este. |

Cada par de personajes tiene un solo vínculo. Ambos editores lo muestran desde el punto de vista de su personaje (**Follows** en un lado corresponde a **Leads** en el otro). Puedes cambiarlo o quitarlo en cualquiera de los dos. Si los vínculos **Follows** forman un círculo de tres o más personajes (A sigue a B, B sigue a C y C sigue a A), cada par conectado directamente ajusta sus horarios entre sí, igual que con **Together**.

Cuando generas varios horarios a la vez con **Generate** en **Chat Settings** o en **Character Schedule Manager**, se planifican juntos los personajes vinculados:

1. **Schedule AI** decide primero qué hará junto cada grupo, como entrenar en equipo o cenar, a la misma hora para todos los integrantes. Mientras tanto, **Character Schedule Manager** muestra **Planning shared time** (Planificando el tiempo compartido) en sus filas.
2. Luego se redacta la semana de cada personaje en torno a esos planes. Primero se redactan los horarios de los personajes a quienes otros siguen. Después se organizan las semanas de quienes los siguen en torno a esos horarios nuevos.

Los planes de grupo incluidos en un horario aparecen en su editor, en **Shared time**, después de **Planned with the group** (Planificado con el grupo). Son de solo lectura. Vuelve a generar los horarios del grupo para cambiarlos.

La tarjeta **Weekly schedule** de **Character Editor** (sección **Conversation**) muestra los personajes vinculados debajo del resumen, después de **Shared time with** (Tiempo compartido con). También se nombran en las filas de **Edit schedules** en **Chat Settings** y en **Character Schedule Manager**.

<a id="out-of-date-schedules"></a>

#### Horarios desactualizados

Un horario recuerda los horarios vinculados que se tuvieron en cuenta al planificarlo. Si alguno cambia después, se marca como **Out of date** (Desactualizado), con el nombre del personaje cuyo horario cambió:

- Una insignia en su fila de **Character Schedule Manager**, donde también puedes usar **Select out of date** (Seleccionar desactualizados) para regenerarlos en grupo.
- Una línea en la fila de ese personaje en **Shared time** del editor.
- Una línea en la tarjeta **Weekly schedule** del **Character Editor**.

Si añades un vínculo después de redactar el horario, o si un personaje vinculado no tiene horario, no se marca nada como desactualizado.

<a id="redraft-linked-schedules"></a>

#### Volver a redactar horarios vinculados

Si guardas cambios en un horario del que dependen otros personajes, el editor ofrece **Redraft N linked schedules** (Volver a redactar N horarios vinculados) antes de cerrarse. Vuelve a redactar las semanas de esos personajes para adaptar sus horarios al que guardaste y las guarda directamente, igual que **Generate**. También muestra el progreso de cada personaje. Haz clic en **Done** para omitirlo. Si el horario de un personaje vinculado quedó desactualizado a causa de este, puedes volver a redactar ese horario por separado con **Redraft** en su fila de **Shared time**.

> **Nota:** Cada vínculo **Together** o **Follows** añade el horario del otro personaje a la solicitud de Schedule AI, así que más vínculos usan más tokens. Un vínculo **Leads** no añade nada a la solicitud de este personaje, salvo si forma parte de un círculo, que cuenta como **Together**. Si un personaje vinculado aún no tiene horario, se describe con **What they share** y el resumen de su tarjeta (o el principio de su descripción). Generar varios horarios vinculados a la vez añade una solicitud de Schedule AI por grupo para redactar sus planes compartidos.

### Schedule AI: rehacer la semana

Abre **Schedule AI** para que el modelo reescriba el horario. Elige una **Week action**:

| Acción | Resultado |
| --- | --- |
| **Rewrite** | Un borrador nuevo de la semana completa. |
| **Adjust** | Conserva la mayor parte del horario y aplica tu indicación. |
| **Vary** | Una semana claramente distinta pero creíble. |
| **Repair** | Corrige huecos y problemas evidentes con cambios pequeños. |

1. Elige una **Week action**.
2. En **Weekly generation**, elige **Entire week in one request** o **One request per day**. Una solicitud por día hace siete solicitudes más pequeñas y puede usar más tokens (los fragmentos pequeños de texto que cuentan los modelos).
3. Escribe indicaciones opcionales en **Week guidance**, por ejemplo `make weekdays more nocturnal, keep weekends social`.
4. Haz clic en el botón que nombra tu acción, como **Rewrite week**.
5. Haz clic en **Save schedule** para conservar el resultado. Hasta entonces es solo un borrador (**Unsaved draft**).

Si no funcionó: tu borrador se conserva. Si la llamada sigue fallando después del modelo **If it fails**, haz clic en el botón de nuevo. Una respuesta que el modelo escribió en el formato equivocado no se envía al modelo **If it fails**. Haz clic en **Stop** o cierra el editor para cancelar una solicitud en curso. Si el editor muestra **Edit generated schedule JSON**, el modelo devolvió texto que Marinara no pudo leer. Corrige el texto allí y haz clic en **Apply to draft**.

### Bloques diarios

Cada día, de lunes a domingo, tiene su propia fila. Un día vacío muestra **No blocks scheduled for this day**. Cada bloque tiene un estado, un intervalo de tiempo como `09:00-11:30` y una actividad corta como `at work`.

1. Haz clic en **Add block** debajo de un día.
2. Elige un estado: **Online**, **Away**, **Busy** u **Offline**.
3. Escribe el intervalo de tiempo y la actividad.
4. Haz clic en **Save schedule**. **Cancel** cierra el editor sin guardar.

Usa el icono de la papelera para quitar un bloque. Para rehacer un solo día, escribe una indicación en **Guide Monday** (o el día que quieras) y haz clic en **Regenerate Monday**.

Durante un bloque **Offline** el personaje nunca escribe primero y deja tus mensajes sin responder. Durante un bloque **Busy** espera tres veces más de lo habitual.

### Mover un horario entre personajes

Haz clic en **Export schedule** para descargar el borrador como un archivo JSON (bloques semanales, resumen, locuacidad, momentos de contacto y tiempos). En el editor de otro personaje, haz clic en **Import schedule** para cargarlo. Marinara revisa el archivo y mueve el horario a la semana actual. No se guarda nada hasta que hagas clic en **Save schedule**.

## Obtener una respuesta cuando un personaje está desconectado

Cuando un personaje está **Offline**, tu mensaje se queda sin respuesta. Una tarjeta debajo dice quién está desconectado, qué está haciendo y cuándo indica su horario que volverá, por ejemplo "Mira is offline" y debajo "sleeping · back around 7:00 AM". Se queda hasta que llega una respuesta, también después de recargar el chat.

Haz clic en **Get reply now** (Obtener respuesta ahora) para que el personaje responda de todos modos. Responde como si hubiera mirado su teléfono.

Con los mensajes autónomos activados, la tarjeta añade "they'll reply when they're back": el personaje responde automáticamente cuando su horario indica que ya está de vuelta. Con los mensajes autónomos desactivados, nadie responde hasta que haces clic en **Get reply now** o envías otro mensaje cuando ya está de vuelta.

Cuando un personaje está **Busy** o **Away**, la misma tarjeta dice que responderá cuando vuelva, y **Get reply now** termina la espera. Elegir a un personaje en el selector **Trigger Response** (Activar respuesta) funciona igual: responde de inmediato, incluso cuando está **Offline**.

Un personaje que está dentro de una escena en curso no puede responder, ni siquiera con **Get reply now**.

## Definir un estado con /status

`/status` define o borra un estado temporal de un personaje sin cambiar su horario guardado. Funciona solo en Conversation Mode. El estado pertenece al personaje, así que se aplica en todos los chats en los que está ese personaje.

Escribe una de estas líneas en el cuadro de mensaje:

```text
/status dnd Mira
/status clear Mira
```

La primera pone a Mira en estado ocupado. La segunda la devuelve a su horario. Con un solo personaje en el chat puedes omitir el nombre. `/status` solo enumera los personajes y el uso.

La forma completa está abajo. `idle` significa **Away** y `dnd` significa **Busy**. Los corchetes indican que el nombre es opcional.

```text
/status online|idle|dnd|offline|clear [character name]
```

Un estado que defines se mantiene hasta que lo borres, y un personaje no puede reemplazarlo.

## Dejar que los personajes cambien su propio estado

Con **Schedule Updates** activado en **Chat Settings → Agents → Commands**, un personaje puede definir su propio estado y actividad temporales. Por ejemplo, si le pides que se concentre durante una hora, puede cambiar a **Busy** con la actividad "Studying".

- El cambio dura lo que diga el personaje, o una hora si no dice nada. El máximo es siete días.
- Cuando se acaba el tiempo, el personaje vuelve a su horario, o a **Online** si no tiene ninguno.
- Nunca edita el horario guardado.

## Cómo se espacian los mensajes de contacto

| Regla | Detalle |
| --- | --- |
| Primer contacto | El personaje espera hasta que hayas estado en silencio durante su tiempo de **Wait before checking in** (120 minutos de forma predeterminada). |
| Reacción | Si reaccionas sin enviar un mensaje nuevo, la espera antes de que el personaje te contacte es más corta. |
| Estado **Offline** | Sin contacto. |
| Estado **Busy** | La espera es tres veces más larga. |
| Seguimientos | Hasta dos más mientras sigues en silencio, tres en total. El primer seguimiento llega tras el doble de la espera, el segundo tras cuatro veces la espera. |
| Tu respuesta | El conteo se reinicia. |
| Varios personajes listos | Va primero el que tiene la locuacidad más alta y el mejor momento. Un personaje que está **Online** tiene prioridad. |

En un chat grupal donde cada personaje responde en su propia respuesta (consulta [Chats grupales](../chats/group-chats.md)), los personajes comparten un límite diario y los tiempos de espera para contactarte. Después de que cualquier personaje te contacta, el siguiente contacto de cualquiera espera como un seguimiento. Cualquier personaje cuya propia espera haya pasado puede enviarlo, y va primero el que tiene menos contactos ese día. Tras una ausencia larga, solo un personaje te contacta.

<a id="let-group-characters-talk-to-each-other"></a>

## Dejar que los personajes del grupo hablen entre sí

Activa **Character Exchanges** (Intercambios entre personajes) en **Chat Settings → Autonomous Messaging** para que los personajes hablen entre sí, no solo contigo. Está desactivado de forma predeterminada y solo aparece en un chat grupal. Funciona con o sin horarios de personajes.

- **Después de tu mensaje.** En un chat **Individual**, una vez que los personajes te han respondido, otro personaje responde al último tras una breve pausa. Cuanto más locuaz sea un personaje, más probable es que sea quien responda. Pueden seguir hasta dos respuestas más, cada una según la locuacidad del personaje que responde. Enviar un mensaje nuevo o pulsar **Stop** (Detener) lo termina. Esto funciona con **Autonomous Messages** activado o desactivado, se ejecuta solo en el chat que tienes abierto y no cuenta para el límite diario de mensajes. En un chat **Grouped** (Agrupado), los personajes ya hablan entre sí dentro de una misma respuesta.
- **Por su cuenta.** Solo mientras **Autonomous Messages** también esté activado. Cuando el chat lleva en silencio el tiempo de espera de contacto de un personaje, ese personaje puede iniciar una conversación con los demás. Los personajes más locuaces empiezan con más frecuencia. Un personaje que está desconectado, ocupado, pausado en el grupo o en una escena no participa. Los personajes solo empiezan después de que hayas escrito una vez en el chat.
- **Cómo se escriben las respuestas.** En un chat **Grouped**, el personaje que empieza y los demás hablan en una sola respuesta. En un chat **Individual**, los demás responden uno a la vez, hasta tres respuestas por intercambio. Después de un mensaje de contacto, los demás también pueden responderle de la misma forma.
- **Cuándo se pausa.** Después de dos intercambios que no has visto, los personajes esperan hasta que abras el chat. Después de seis intercambios desde tu último mensaje, esperan hasta que escribas algo, los hayas leído o no. Cada intercambio sin respuesta tuya también alarga un poco la espera del siguiente.
- **Límites.** Los intercambios que empiezan por su cuenta y las respuestas a un mensaje de contacto comparten el límite diario de los mensajes autónomos. En un grupo **Individual**, los intercambios y las respuestas a `@mention` nunca usan el último mensaje de contacto del grupo del día.
- **Dónde se ejecuta.** Los intercambios que empiezan por su cuenta se ejecutan mientras Marinara está abierto, en este chat o en segundo plano, y en el servidor mientras ningún navegador tiene Marinara abierto.
- **Con un Roleplay vinculado.** Cuando el chat sigue el tiempo de su Roleplay, los personajes no empiezan un intercambio mientras estás jugando ese Roleplay.

## Guías relacionadas

- [Conversation Mode: primeros pasos](getting-started.md)
- [Perfiles de Conversation Mode](profiles.md)
- [Descripción general de los ajustes del chat](../chats/chat-settings.md)
- [Chats grupales y conversaciones grupales](../chats/group-chats.md)
