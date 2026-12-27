# Game Mode: ajustes de historia

Cuatro ajustes deciden qué puede contener la historia de una partida y cuán dura puede ser: la clasificación del contenido, el estilo de historia, la violencia y los límites de contenido. Configúralos al crear una partida y cambia todos salvo la clasificación del contenido mientras juegas.

<a id="story-style-violence-and-content-boundaries"></a>

## Estilo de historia, violencia y límites de contenido

Los ajustes están en el paso **World** (Mundo) del asistente de configuración, agrupados en **Content Rating (sexual content)** (Clasificación del contenido: contenido sexual). Puedes cambiarlos todos salvo la clasificación del contenido después de que empiece la partida. Consulta [Cambiarlos durante una partida](#change-them-during-a-game).

| Ajuste | Valor predeterminado | Qué decide |
| --- | --- | --- |
| **Content Rating (sexual content)** | SFW | **SFW**: romance y afecto, y las escenas sexuales se omiten con un fundido a negro. **NSFW**: las escenas sexuales pueden escribirse de forma explícita. Este ajuste solo afecta al contenido sexual. |
| **Story style** (Estilo de historia) | Estándar | **Standard** (Estándar): los errores y la mala suerte tienen consecuencias reales. **Gentle** (Suave): desafíos reales, pero los contratiempos no escalan hasta el castigo o el trauma. |
| **Violence** (Violencia) | Seria (SFW) o Gráfica (NSFW) | **Mild** (Leve), **Serious** (Seria) o **Graphic** (Gráfica): cómo se muestra la violencia. Empieza en **Serious** para SFW y en **Graphic** para NSFW, que es lo que siempre significó cada clasificación. |
| **Content boundaries** (Límites de contenido) | Ninguno | Temas que nunca quieres en la historia, uno por línea, como `harm to animals`. |

<a id="the-gentle-story-style"></a>

## El estilo de historia Gentle

Elige **Gentle** si quieres disfrutar de la historia y sus personajes sin que el GM (el Game Master, la IA que dirige la partida) castigue cada error. Con **Gentle**:

- Los contratiempos cuestan tiempo, prestigio, recursos o un desvío. El GM no responde a ellos con heridas, humillación, la pérdida de alguien que te importa o traumas hacia los que no dirigiste la historia.
- El GM pide una prueba de habilidad solo cuando importa la habilidad o la elección del propio personaje. Nunca tira contra algo que tu personaje no puede controlar, como una discapacidad, una afección, su cuerpo o su origen. Consulta [Pruebas de habilidad en una partida Gentle](dice-and-skill-checks.md#skill-checks-in-a-gentle-game).
- El mundo se planifica con calidez: los arcos surgen tanto de las esperanzas y las relaciones como del dolor del pasado, y los giros te sorprenden en lugar de traicionarte.

**Gentle** solo reemplaza las instrucciones integradas del GM. Si escribiste tu propio **GM Prompt** (Prompt del GM), el GM conserva tu texto. El combate, el daño y el ajuste de dificultad funcionan igual en ambos estilos.

<a id="content-boundaries"></a>

## Límites de contenido

Escribe un tema por línea, hasta 40 temas y 2.000 caracteres en total. Se omite todo lo que supere cualquiera de los dos límites. El GM trata cada tema como un límite estricto, por encima de la clasificación, el tono, la personalidad de cualquier personaje y la trama. No los menciona, ni los usa como amenaza, giro o trasfondo, ni los insinúa. Si tú mencionas uno, el GM lo trata brevemente y pasa a otra cosa. Los límites funcionan en ambos estilos de historia y en ambas clasificaciones, y tus propias directrices de clasificación no pueden eliminarlos.

> **Nota:** La historia la escribe un modelo de IA, así que Marinara no puede garantizar que nunca aparezca un tema de la lista. Si se cuela alguno, usa un swipe (respuesta alternativa) o edita la respuesta.

<a id="edit-the-rating-guidelines"></a>

## Editar las directrices de clasificación

Debajo de los botones de clasificación, despliega **Edit rating guidelines** (Editar directrices de clasificación) para ver el texto que recibe el GM para la clasificación, la violencia y el estilo de historia elegidos. Edítalo para establecer tus propias reglas de contenido para esta partida, o haz clic en **Reset to default** (Restablecer al predeterminado) para volver al texto integrado. Si dejas el texto sin cambios, se actualiza para reflejar la clasificación, la violencia y el estilo que elijas.

<a id="change-them-during-a-game"></a>

## Cambiarlos durante una partida

Abre **Chat Settings → Prompt Preset** (Ajustes del chat → Preset de prompt). En una partida, esta sección también tiene **Story style**, **Violence**, **Content boundaries** y **Rating guidelines** (Directrices de clasificación). Los cambios se aplican a partir del siguiente turno. La clasificación del contenido queda fija una vez creada la partida.

Un preset (ajuste guardado) de prompt también puede incluir un estilo de historia, un nivel de violencia y límites, para que puedas reutilizarlos en todas las partidas. Consulta [Ajustes de historia de Game](../prompts/presets.md#game-story-settings).

## Guías relacionadas

- [Game Mode: primeros pasos](getting-started.md)
- [Game Mode: dados y pruebas de habilidad](dice-and-skill-checks.md)
- [Editor de presets y gestor de prompts](../prompts/presets.md)
