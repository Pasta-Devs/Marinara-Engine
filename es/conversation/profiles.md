# Perfiles de Conversation mode (nombre visible, About me, comportamiento)

Cada personaje y cada persona tiene un pequeño perfil estilo app de chat para Conversation mode (modo Conversación): un nombre visible y una biografía "sobre mí". Los personajes tienen además una instrucción de comportamiento. Estos campos nunca se usan en Roleplay ni en Game mode.

Este no es un perfil de ajustes (un conjunto guardado de opciones del chat, consulta [Perfiles de ajustes](../chats/settings-profiles.md)). Si el modo es nuevo para ti, lee primero [Conversation mode: primeros pasos](getting-started.md). Una persona es la tarjeta de personaje que te representa.

## Dónde están estos campos

Los campos están en la sección **Conversation** del editor.

1. Abre el personaje en el **Character editor** (Editor de personajes), o la persona en el **Persona editor** (Editor de personas). Para llegar, abre el panel **Personajes** o **Personas** desde la barra superior y luego haz clic en la tarjeta (consulta [Crear y editar personajes](../characters/creating-and-editing-characters.md) y [Personas de usuario](../characters/personas.md)).
2. Haz clic en **Conversation** en el panel lateral del editor.

La sección contiene **Convo display name** y **About me**. En un personaje también tiene **Convo behavior** y **Weekly schedule** (con **Edit schedule** o **Create schedule**, consulta [horarios](schedules.md)). Las indicaciones para las selfies del personaje están en la sección **Images** (Imágenes), en **Selfie instructions** (Instrucciones para selfies) (consulta [Selfies](selfies.md)).

## Definir un nombre visible

**Convo display name** (nombre visible en Convo) es el nombre que se muestra en los chats de Conversation. Déjalo en blanco para usar el nombre de la tarjeta. Los mensajes existentes se actualizan de inmediato.

Los personajes también tienen **Declare this name on the card in the prompt** (Declarar este nombre en la tarjeta dentro del prompt). Cuando está activado, Marinara añade una línea como "Conversation display name: X" al texto de la tarjeta en el prompt (el texto que Marinara envía al modelo), para que el modelo sepa qué tarjeta usa qué nombre. Primero necesita un nombre visible.

## Escribir un About me

**About me** (sobre mí) es una biografía corta. Puede ser una línea o dos, un emoji o un chiste, o puedes dejarla vacía. Marinara añade al prompt, en cada turno, el **About me** de cada personaje y de cada persona presentes, para que el modelo sepa cómo se presenta cada uno. Esto ocurre automáticamente.

Para rellenarlo:

- Escríbelo tú. El botón de emoji de la barra de herramientas inserta un emoji. **Revert** (Deshacer) restaura el texto de antes de tu edición actual.
- En un personaje guardado, haz clic en el botón de la varita (**Generate about me from this card**, Generar About me a partir de esta tarjeta). Si el campo tiene texto, la varita conserva sus datos y su orientación. Para recuperar tu texto anterior, haz clic en **Undo** (Deshacer) en el mensaje que aparece cuando termina.
- Pídeselo a **Professor Mari** en la pantalla de inicio, por ejemplo `Write Luna's About Me as a cryptic one-line bio.` Ella lee el perfil guardado, escribe la biografía con la voz de esa persona y la guarda. Puedes conservar o restaurar su cambio en el flujo de revisión de siempre.

En una tarjeta con [Player setup](../characters/interactive-onboarding.md#character-questions), **About me** y **Convo behavior** pueden usar el `{{name}}` de una pregunta de personaje, de modo que cada chat use la respuesta propia del jugador.

Si no funcionó: el botón de la varita no aparece en una tarjeta que aún no está guardada. Guarda primero la tarjeta.

## Definir Convo behavior

**Convo behavior** (comportamiento en Convo) es una instrucción sobre cómo actúa el personaje en Conversation mode, por ejemplo: mantener las respuestas cortas y en minúsculas, y escribir como una persona real. Las instrucciones post-history son texto del prompt que se coloca después del historial reciente del chat. Conserva el valor predeterminado si no escribes prompts personalizados. Usa **Insertion** (Inserción) para elegir dónde va la instrucción en el prompt:

| Opción | Dónde va la instrucción |
| --- | --- |
| **Constant — after the card** (predeterminado) | Siempre, justo después del texto de la tarjeta. |
| **Constant — before the card** | Siempre, justo antes del texto de la tarjeta. |
| **Append to post-history** | Al final de las instrucciones post-history. |
| **Prepend to post-history** | Al inicio de las instrucciones post-history. |
| **Replace post-history** | En lugar de las instrucciones post-history. |
| **Only where {{convo_behavior}} is placed** | Solo donde pongas el macro en un prompt personalizado. |

## Anulaciones de About me específicas de un chat

El **About me** de la tarjeta es el predeterminado en todas partes. Puedes definir una biografía distinta solo para un chat.

1. En un chat de Conversation, haz clic en el avatar o en el nombre de un personaje o de una persona. Se abre una tarjeta de perfil junto a él (desde abajo en un teléfono).
2. Lee la tarjeta. Muestra el avatar, el nombre y el **About me** actual. Una insignia dice **Default** (Predeterminado) o **Chat-specific** (Específico del chat). Los personajes también muestran **Online**, **Away**, **Busy** u **Offline**.
3. Haz clic en **Edit**.
4. Escribe la biografía para este chat. Hay un selector de emoji con una pestaña **Custom emojis**.
5. Haz clic en **Save**. Verás "Chat-specific about me saved".

**Cancel** cierra el modo de edición sin guardar. **Revert** deshace los cambios sin guardar. **Clear** quita una anulación existente y vuelve al valor predeterminado de la tarjeta. Guardar una biografía vacía también la borra.

## Dejar que un personaje cambie su propio About me

Esta es una opción avanzada. Una herramienta llamada `update_about_me` permite que un personaje edite su propia biografía durante un chat. Está desactivada de forma predeterminada. Para usarla, abre **Chat settings → Function calling**, activa **Enable tool use** y luego añade la herramienta `update_about_me`.

El personaje elige una de dos opciones:

- Public cambia la biografía real que se ve en todos los chats. Tú la apruebas primero.
- Chat cambia una biografía privada del chat actual.

## Macros para prompts personalizados

No necesitas macros para que los perfiles lleguen al modelo. Úsalos solo para colocar un valor en un punto exacto de un prompt personalizado. Cada uno está vacío fuera de Conversation mode. Consulta [Macros](../prompts/macros.md).

| Macro | Valor |
| --- | --- |
| `{{convo_display}}` | El nombre visible del personaje que responde. |
| `{{char_about}}` | El **About me** efectivo del personaje. |
| `{{persona_about}}` | El **About me** efectivo de la persona. |
| `{{convo_behavior}}` | El **Convo behavior** del personaje. |

## Guías relacionadas

- [Conversation mode: primeros pasos](getting-started.md)
- [Crear y editar personajes](../characters/creating-and-editing-characters.md)
- [Personas de usuario: crear y editar](../characters/personas.md)
- [Macros](../prompts/macros.md)
