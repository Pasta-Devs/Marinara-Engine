# Player setup

Solo necesitas esto si creas tarjetas para que otros jueguen con ellas. Player setup (Configuración del jugador) permite que una tarjeta de personaje haga preguntas al jugador cuando empieza un chat de Roleplay o de Conversation, y luego crea una persona a partir de las respuestas. Quienes crean tarjetas lo configuran en el Character editor. Los jugadores responden en el asistente de chat nuevo.

## Qué hace

Una persona es la tarjeta de personaje que te representa en un chat. Consulta [Personas](personas.md). Normalmente escribes una tú antes de jugar. Con Player setup, la tarjeta incluye en su lugar una plantilla de persona: los cinco campos de persona, **Description** (Descripción), **Personality** (Personalidad), **Backstory** (Trasfondo), **Appearance** (Apariencia) y **Scenario** (Escenario), con espacios en blanco para el jugador, más las preguntas que los rellenan.

Cuando un jugador empieza un chat de Roleplay o de Conversation con la tarjeta, puede elegir **Create your persona** (Crear tu persona), responder a las preguntas y obtener una persona nueva y corriente. Marinara escribe las respuestas en el texto de la persona una sola vez. El jugador puede editar, conservar o eliminar la persona como cualquier otra. La tarjeta no cambia.

Una tarjeta también puede hacer preguntas de personaje, y las respuestas a esas se guardan en el chat en lugar de en una persona. Consulta [Preguntas de personaje](#character-questions). Player setup usa la sintaxis de macros existente y no ejecuta ningún script.

## Configurarlo en tu tarjeta

1. Abre el personaje en el Character editor. Consulta [Crear y editar personajes](creating-and-editing-characters.md).
2. Abre la sección **Player setup**, en el grupo **How they talk** (Cómo hablan).
3. Activa **Ask players these questions** (Hacer estas preguntas a los jugadores). Debajo del interruptor aparece una breve guía, **How player setup works** (Cómo funciona Player setup).

Desactivar el interruptor oculta los campos de Player setup, pero conserva lo que escribiste.

### Deja que Professor Mari lo escriba

Pídeselo a [Professor Mari](../home/professor-mari.md), por ejemplo: "Escribe un Player setup divertido para Queen Ayrene, con una persona de plantilla." Ella escribe las preguntas y los campos de la persona, y activa Player setup. La app comprueba su trabajo antes de guardar. Un nombre mal escrito, un `{{name}}` sin pregunta o una condición a la que le falta su `#` se le devuelve a Mari para que lo corrija. Para una pregunta de personaje, también añade su `{{name}}` a uno de los campos propios de la tarjeta. Sus cambios aparecen en una tarjeta de cambios que puedes revisar o deshacer.

### Añadir preguntas de persona

En **Persona questions** (Preguntas de persona), haz clic en **Add question** (Añadir pregunta). Cada pregunta funciona como una variable de preset (ajuste guardado), un espacio en blanco con nombre que rellena una respuesta. Consulta [Presets](../prompts/presets.md). Una tarjeta puede tener hasta 100 preguntas.

| Campo | Qué hace |
| --- | --- |
| **Variable name** | El nombre que usas en los campos, como `faction`. Usa letras, números y guiones bajos, y empieza por una letra o un guion bajo. Los nombres distinguen mayúsculas de minúsculas: `Gender` y `gender` son distintos. |
| **Question (shown to user)** | Lo que lee el jugador. Puede usar respuestas anteriores, como `What does {{player}} look like?`. `{{char}}` es el nombre de la tarjeta y `{{user}}`, el nombre del jugador. |
| **Options** | Convierten la pregunta en una elección. La primera opción está seleccionada de forma predeterminada. Sin opciones, el jugador escribe una respuesta libre. |
| **Value** | Lo que entra en la persona. Las mayúsculas y minúsculas se mantienen tal como las escribes, y las macros que contenga se rellenan. Déjalo en blanco para usar la etiqueta de la opción. Usa un valor en minúsculas, como `ranger`, si la respuesta va en mitad de una frase. |
| **Help text for players** (Texto de ayuda para jugadores) | Texto opcional debajo de la opción. |
| **Allow own answer** (Permitir respuesta propia) | Añade una opción **Write your own** (Escribir tu propia respuesta) junto a tus opciones. |
| **Multi-select** (selección múltiple) | Permite al jugador elegir varias opciones, que se unen con el separador. |

Una pregunta llamada `player` establece el nombre de la persona. Sin ella, primero se pregunta a los jugadores su nombre. El editor te avisa cuando un nombre está vacío, no es válido, se usa dos veces o ya lo ocupa una macro integrada, y cuando ningún campo usa una pregunta.

### Escribir los campos de la persona

Escribe los cinco campos como si fuera una persona tuya, y pon `{{name}}` donde va una respuesta. Haz clic en un campo para ver sus **Available variables** (Variables disponibles), y haz clic en una para insertarla donde está el cursor.

```text
Name: {{player}}
Class: {{class}}
Role: {{player}} is a {{class}} sworn to {{faction}}.
```

Usa `{{#if}}` para mostrar texto solo con algunas respuestas:

```text
{{#if knowsHer == yes}}Grew up next door to {{char}}. {{relationToAna}}{{/if}}
```

Una pregunta que solo aparece dentro de un `{{#if}}` solo se hace cuando la condición se cumple. Aquí, `relationToAna` es una pregunta de seguimiento que aparece cuando el jugador responde **yes** (sí). Las comparaciones no distinguen mayúsculas de minúsculas.

`{{user}}` y `{{char}}` se mantienen como macros en la persona creada. Otras macros (marcadores de posición que Marinara rellena, como `{{random}}` para un número aleatorio o `{{time}}` para la hora) se rellenan una sola vez al crear la persona, o quedan vacías si en ese momento no tienen valor.

El cuadro **Rendered preview** (Vista previa procesada) de la parte inferior muestra la persona creada a partir de respuestas de ejemplo y enumera las preguntas que se hacen, en orden.

<a id="character-questions"></a>

### Preguntas de personaje

La misma sección tiene una segunda lista, **Character questions** (Preguntas de personaje). Funcionan como las preguntas de persona, pero las respuestas se guardan en el chat, no en una persona. Pon el nombre en uno de los campos propios de la tarjeta (**Description**, **Personality**, **Backstory**, **Appearance** o **Scenario**), porque esos son los campos que lee el modelo. En los chats de Conversation, el modelo también lee **About me** y **Convo behavior** de la tarjeta, en la sección **Conversation**, así que un nombre ahí también funciona, y esa sección ofrece las mismas **Available variables**.

```text
{{char}} treats {{relationshipToUser}} with open warmth.
```

Un saludo puede usar el `{{name}}` de una pregunta de personaje y muestra la respuesta del jugador. Un saludo también puede usar el `{{name}}` de una pregunta de persona, como `Ah, so you are a {{class}}`, pero solo se rellena cuando el jugador crea esa persona en el asistente de chat nuevo, en el primer mensaje y en sus saludos alternativos. Con una persona existente o con **Use a profile** (Usar un perfil), la etiqueta se muestra tal como está escrita, y el Character editor te avisa. Haz clic en un saludo y su lista **Available variables** muestra ambos tipos, con su etiqueta.

Las respuestas se guardan como variables del chat, de modo que cada chat puede dar a la tarjeta valores distintos y nunca necesitas editarla. Una pregunta de personaje se hace siempre que la tarjeta está en el chat, tanto si el jugador crea una persona como si no. La ventana muestra **About you** (Sobre ti) solo cuando se está creando una persona.

Tres cosas que conviene saber:

- **Una respuesta que nunca se rellena se queda como etiqueta literal.** Una pregunta de texto libre no tiene valor predeterminado, así que un chat iniciado sin el asistente muestra `{{name}}` tal como está escrito. Una pregunta de opción usa su primera opción como valor predeterminado, lo que cubre la mayoría de las tarjetas.
- **Dos tarjetas de un mismo chat que declaran el mismo nombre comparten un valor.** Ambas tarjetas usan la respuesta que se guardó en último lugar. La ventana te avisa.
- **Una tarjeta que sale de un chat se lleva sus respuestas.** Cuando se quita un personaje, se eliminan las variables del chat creadas por sus preguntas de personaje, salvo que otro personaje del chat declare el mismo nombre.

## Responder las preguntas como jugador

1. Empieza un chat nuevo de Roleplay o de Conversation. En el paso **Persona & characters** (Persona y personajes), las tarjetas con Player setup muestran un pequeño icono de una silueta con un signo más en la lista de personajes.
2. Añade el personaje. Para obtener una persona nueva, selecciona **Create your persona** en la parte superior de **Your persona** (Tu persona). Indica el nombre de la tarjeta a la que pertenece. Cualquier otra opción, incluida **None** (Ninguna), omite la persona.
3. Haz clic en **Next** (Siguiente). La ventana de preguntas se abre siempre que alguna tarjeta del chat tenga preguntas de personaje, tanto si creas una persona como si no.
4. Responde las preguntas. Primero van las preguntas de personaje, una sección por tarjeta, y luego **About you** cuando se está creando una persona. Las preguntas de seguimiento aparecen a medida que tus respuestas las hacen pertinentes. En una computadora, la ventana se abre con el ancho suficiente para dos columnas de preguntas. Arrastra un borde o una esquina para cambiar su tamaño; la próxima vez conservará ese tamaño.
5. Haz clic en **Review persona** (Revisar persona) para ver el nombre y los campos que producen tus respuestas. Las partes que rellenaron tus respuestas aparecen resaltadas. La vista previa no guarda nada.
6. Haz clic en **Create persona** (Crear persona), o en **Save answers** (Guardar respuestas) si no estás creando una. Las respuestas de personaje se guardan en el chat y el asistente continúa.

Si no funcionó: si la persona se creó pero no quedó elegida, elígela en **Your persona**. Si no se pudieron guardar las respuestas, el chat usa en su lugar los valores predeterminados de cada tarjeta.

Las preguntas se hacen en los asistentes de chat nuevo de Roleplay y de Conversation. **Use a profile** en el asistente de Roleplay no las hace. Un chat iniciado así rellena la primera opción de cada pregunta de opción, de modo que `{{relationshipToUser}}` se resuelve en lugar de mostrar la etiqueta; una pregunta de texto libre se queda como etiqueta literal. Responder en el asistente sustituye ese valor predeterminado solo para ese chat.

También puedes responder después de la configuración, desde **Chat settings** (Ajustes del chat):

- El selector **Persona** de un chat de Roleplay o de Conversation muestra **Create your persona** para cada tarjeta del chat que lo ofrezca. Úsalo si te saltaste el asistente o quieres una persona nueva más adelante. Consulta [Elegir tu persona en un chat](choosing-your-persona.md).
- El marcador de Player setup junto a un personaje en **Characters** (Personajes) vuelve a abrir por sí solas las preguntas de personaje de esa tarjeta. Muestra las respuestas ya guardadas en el chat, así que si cambias una respuesta y guardas, las demás se quedan igual. Guardar también restaura una respuesta que borraste de **Chat variables** (Variables del chat). Las respuestas de otras tarjetas no cambian. La excepción es un nombre que comparten dos tarjetas: tiene un solo valor, así que ambas tarjetas usan la nueva respuesta.

Al añadir una tarjeta con preguntas de personaje a un chat de Roleplay o de Conversation en curso, desde **Chat settings** o soltándola sobre el chat, primero se hacen sus preguntas. En un chat de Roleplay, Marinara ofrece después el saludo de la tarjeta con tus respuestas rellenadas y resaltadas. Un chat de Conversation no tiene saludo, así que termina tras las preguntas.

## Compartir tarjetas con Player setup

Player setup se guarda con la tarjeta. Las exportaciones **Marinara native** y **Compatible PNG card** lo conservan, así que un jugador que importa la tarjeta también recibe las preguntas. **Compatible JSON** lo omite. Una tarjeta importada con más de 100 preguntas conserva las 100 primeras. Consulta [Importar y exportar tarjetas de personaje](import-export.md).

## Guías relacionadas

- [Crear y editar personajes](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Elegir tu persona en un chat](choosing-your-persona.md)
- [Macros](../prompts/macros.md)
- [Importar y exportar tarjetas de personaje](import-export.md)
