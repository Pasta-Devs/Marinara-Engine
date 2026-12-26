# Cómo elegir tu persona en un chat

Cada chat tiene su propia persona, la tarjeta de personaje que te representa. Puedes elegirla en Chat Settings, al crear el chat o con un selector rápido cerca del cuadro de mensaje.

Antes de empezar: crea una persona. Consulta [Personas](personas.md).

La elección solo se aplica a ese chat, así que distintos chats pueden usar distintas personas. Elige **None** (Ninguna) para no usar persona. La IA entonces te llama "User" y no recibe datos de persona. Esto se aplica en Conversation, Roleplay y Game Mode.

## Cambiar rápidamente en un chat abierto

Esta es la forma más rápida. En una computadora, el **Quick Persona Switcher** (Selector rápido de persona) es el pequeño botón de avatar redondo cerca del cuadro de mensaje. Su tooltip (texto de ayuda) muestra el nombre de la persona actual, o **Quick Persona Switcher** cuando no hay ninguna establecida. En el menú abierto, la fila **None** dice **No persona selected** (Ninguna persona seleccionada).

1. Haz clic en el botón de avatar. Se abre un menú titulado **Personas**.
2. Haz clic en una persona para cambiar al instante, o haz clic en **None** para no usar persona.

Las personas se agrupan por carpeta. Las que no tienen carpeta aparecen bajo **Ungrouped** (Sin agrupar).

En un teléfono, el cambio de persona comparte un menú con el cambio de conexión. Toca el chevron **Quick Switcher** (Selector rápido) cerca del cuadro de mensaje y luego abre la pestaña **Personas**. La pestaña **Connections** (Conexiones) está en el mismo menú.

Cambiar de persona en mitad de un chat no reescribe los mensajes anteriores. Cada mensaje que ya enviaste conserva la persona con la que se envió.

## Desde Chat Settings

1. Abre **Chat Settings** (Ajustes del chat) desde el botón de la parte superior derecha del chat, salvo que lo hayas movido.
2. Busca la sección **Persona**. Su texto de ayuda empieza con "Your persona defines who you are in this chat."
3. Haz clic en **Choose Persona** (Elegir persona). El botón muestra **Change Persona** (Cambiar persona) una vez que hay una persona establecida. Antes de eso, la sección dice "No persona selected."
4. Busca en el selector (marcador de posición **Search personas**, Buscar personas) y haz clic en una persona.

Para quitar la persona, haz clic en la X que está a su lado, o elige **None** en el selector.

Si no funcionó: solo puedes elegir personas que ya hayas creado. Crea una primero, o usa **Create your persona** (Crear tu persona) desde el selector (consulta [Player Setup](interactive-onboarding.md)).

En Game Mode esta sección se presenta como tu grupo dentro del juego, pero aún usa la etiqueta **Persona**.

<a id="color-your-name-in-messages"></a>

### Colorear tu nombre en los mensajes

En un chat de Roleplay, la sección **Persona** tiene la opción **Color Persona Name in Text** (Colorear el nombre de la persona en el texto). Aplica el color del nombre de tu persona a su nombre, su nombre visible en Conversation y sus **Other names** (Otros nombres) dentro de los mensajes. Hasta que la cambies, sigue el ajuste **Color Character Names in Text** (Colorear los nombres de los personajes en el texto) de la sección **Characters** (Personajes). Si un personaje del chat tiene el mismo nombre, conserva su propio color. Para que se vea, tu persona necesita un color de nombre en la sección **Colors** (Colores) del Persona Editor.

<a id="send-only-your-public-face"></a>

### Enviar solo tu imagen pública

En un chat de Roleplay, la sección **Persona** también tiene **Send Public Face** (Enviar imagen pública). Actívalo para que los personajes no conozcan los secretos de tu persona: cada respuesta recibe entonces el nombre y el **Public Face** (Imagen pública) de tu persona en lugar de su **Description**, **Personality**, **Backstory**, **Appearance**, **Scenario** y **Example Dialogue**. Tus atributos RPG se siguen enviando. Está desactivado de forma predeterminada y se configura en cada chat.

- Una persona con el **Public Face** vacío se envía completa.
- Impersonate sigue leyendo tu persona completa, porque ahí el modelo escribe como tú.
- Los agentes siguen su propia fuente **Persona**. Consulta [Otros ajustes](../agents/custom-agents.md#other-settings).
- Las macros de un preset como `{{persona}}` o `{{personaBackstory}}` siguen enviando lo que indican. El interruptor cambia el marcador **Persona** del preset. Consulta [Presets](../prompts/presets.md).

Consulta [Personalidad e historia](personas.md#personality--story) para saber qué escribir en **Public Face**.

## Cuando creas un chat

El asistente de configuración New Chat tiene un campo **Your Persona** (Tu persona). Usa el mismo selector con búsqueda y una opción **None**. En el asistente New Game Setup, el campo se llama **Player's Persona** (Persona del jugador), y el chat conserva esa elección.

En un chat de Roleplay o de Conversation, el selector también puede ofrecer **Create your persona**, que hace las preguntas de la tarjeta de personaje y crea una persona. Consulta [Player Setup](interactive-onboarding.md).

## Jugar como un personaje

Para usar una tarjeta de personaje como tu identidad, activa **Show characters in Persona pickers** (Mostrar personajes en los selectores de persona) en **Settings → Advanced → Message Tools** (Configuración → Avanzado → Herramientas de mensaje). Los selectores muestran entonces un grupo **Play as a character** (Jugar como un personaje) que enumera tus personajes.

## Guías relacionadas

- [Personas](personas.md)
- [Player Setup](interactive-onboarding.md)
- [Descripción general de Chat Settings](../chats/chat-settings.md)
