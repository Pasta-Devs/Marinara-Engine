# Temas de CSS personalizado (Theme Library)

Un tema de CSS personalizado vuelve a pintar todo Marinara. Usa la **Theme Library** (Biblioteca de temas) para crear, importar, exportar y cambiar de tema. Esta guía también enumera las variables y las clases de CSS que puede usar un tema, y explica cómo funcionan los temas junto con Card CSS. Para un cambio rápido sin CSS, consulta [Estilos de ventanas de chat listos para usar](#ready-made-chat-window-styles).

Antes de empezar: si abres Marinara desde otro dispositivo, como un teléfono, el servidor necesita un secreto de administrador antes de que puedas crear, editar, importar, activar o eliminar temas. En la computadora que ejecuta el servidor no hace falta ningún secreto.

1. En el servidor, define `ADMIN_SECRET` en el archivo `.env`.
2. En la app, abre **Settings → Advanced → Admin Access** (Configuración → Avanzado → Acceso de administrador) e ingresa el mismo valor.

Consulta la [Server Configuration Reference](../CONFIGURATION.md) y la [guía de Remote Access](../REMOTE_ACCESS.md). Para cambiar a un tema que alguien te dio, ve a [Activar un tema](#activating-a-theme).

## Qué es un tema personalizado

CSS, abreviatura de Cascading Style Sheets, es el código que define los colores, los bordes y el espaciado. Un tema es un bloque de CSS que puede cambiar el fondo de la página, el color de acento, las tarjetas, los bordes, el texto y más.

Los temas viven en la **Theme Library** de tu servidor de Marinara, así que se sincronizan con todos los dispositivos que se conectan al mismo servidor. La mayoría de los demás ajustes de apariencia permanecen en un solo dispositivo. Solo puede haber un tema activo a la vez, y puedes guardar tantos como quieras.

## Dónde encontrar la Theme Library

1. Abre **Settings**.
2. Abre la pestaña **Addons**.
3. Busca la sección **Theme Library**.

## Crear un tema

1. En la sección **Theme Library**, haz clic en **Create Theme**.
2. Escribe un nombre en el cuadro del nombre (muestra "Theme name...").
3. Escribe o pega tu CSS en el cuadro de texto grande.
4. Deja **Preview** activado para ver tus cambios en vivo mientras escribes. Desactívalo para detener la vista previa en vivo.
5. Haz clic en **Save**.

Un tema nuevo parte de una plantilla que enumera variables comunes como ejemplos comentados. Quita las marcas de comentario y pon tus propios valores. Un tema completamente nuevo se activa al guardarlo, y ves: Theme "My Theme" saved and activated.

Para cambiar un tema más adelante, búscalo en **Installed Themes**, haz clic en el icono de código (tooltip **Edit theme CSS**), edítalo y haz clic en **Save**. Editar no cambia qué tema está activo.

## Importar y exportar temas

Para importar un tema:

1. Haz clic en **Import File** en la sección **Theme Library**.
2. Elige un archivo `.css` o `.json`.
3. Lee el mensaje. Informa cuántos temas se importaron, se omitieron o fallaron.

Un archivo `.css` se convierte en un tema, con el nombre del archivo. Un archivo `.json` puede contener uno o varios temas. Importa tal cual un archivo exportado desde Marinara, o escribe tú mismo uno pequeño:

```json
{ "name": "My Theme", "css": "..." }
```

Los temas importados no se activan por sí solos. Se omite un tema con el mismo nombre y el mismo CSS que uno que ya está en el servidor.

Para exportar un tema, haz clic en el icono de subir (tooltip **Export theme**) de su fila en **Installed Themes**. Marinara descarga un archivo `.json` que puedes importar en otro lugar.

<a id="activating-a-theme"></a>

## Activar un tema

**Installed Themes** muestra todos los temas, con una entrada **Default Theme** en la parte superior.

1. Haz clic en el nombre de un tema para activarlo. Una marca de verificación muestra el activo.
2. Haz clic en **Default Theme** para desactivar la temática personalizada y volver al aspecto integrado.

**Reset Appearance** (Restablecer apariencia), en la parte superior de **App Style** en **Settings → Appearance** (Configuración → Apariencia), también desactiva el tema activo.

Para eliminar un tema, haz clic en el icono de papelera (tooltip **Remove theme**) y confirma en el cuadro de diálogo **Delete Theme**. Esto elimina permanentemente su CSS del servidor.

Si no funcionó: cuando la app se vea mal, revisa tanto el tema activo como cualquier Card CSS del chat. Consulta [Temas y Card CSS](#themes-and-card-css).

<a id="ready-made-chat-window-styles"></a>

## Estilos de ventanas de chat listos para usar

Antes de empezar: esto no necesita CSS.

1. Abre **Settings → Appearance → App** (Configuración → Apariencia → App).
2. Al final de **App Style**, busca **Chat widget style** (Estilo de widgets del chat).
3. Elige un estilo.

| Estilo | Aspecto |
| --- | --- |
| **Default** | El aspecto original. |
| **Dottore** | Marcos de instrumentos en azul hielo, bordes de metal claro y esquinas recortadas. |
| **Prof. Mari** | Marcos de cuento con ribetes dorados, azules de piedras preciosas y Protogemas en los títulos de las ventanas. Sus botones usan el mismo fondo que sus ventanas. |

Cada estilo tiene su propia fuente, funciona en modo claro y oscuro y da estilo a la vez a los botones, las ventanas y las secciones desplegables. Elegir un estilo restablece **Font**, **Shape** y los tres colores. Las posiciones de tus ventanas se mantienen.

Puedes cambiar estos por separado:

- **Font** y **Shape** siguen el estilo (**Preset font**, **Preset shape**) hasta que elijas otra.
- **Border & Buttons Color** cambia los contornos y los iconos de los botones. Los iconos usan el primer color de un degradado.
- **Background Color** rellena los botones, las ventanas, las secciones desplegables y los campos editables.
- **Text Color** cambia el texto de los widgets. Los degradados aparecen en títulos y etiquetas, y los campos editables usan el primer color.

Cada color tiene un selector de color para un color sólido y una opción de degradado. **Reset color**, junto a un control, vuelve a seguir los colores claros u oscuros del estilo. Los emblemas decorativos conservan sus colores originales.

### Llevar el estilo al chat

Tres interruptores debajo de los selectores de color extienden el estilo. Cada uno empieza desactivado y funciona por su cuenta. Desactivar uno restaura el estilo habitual del chat en esa parte, y elegir otro estilo conserva tus elecciones de los interruptores.

| Interruptor | Qué aplica |
| --- | --- |
| **Use widget font in chat** (Usar la fuente del widget en el chat) | La fuente de los widgets, para los mensajes, los campos de entrada y los controles del chat. |
| **Use widget shape in chat** (Usar la forma del widget en el chat) | La forma del marco, para los mensajes de Roleplay (clásico y novela visual), el cuadro de diálogo de Game, los campos de entrada y los controles. Los mensajes de Conversation conservan su propia forma. |
| **Use widget colors in chat** (Usar los colores del widget en el chat) | Los colores del borde, el fondo y el texto en esas áreas, incluidos los mensajes de Conversation. También se aplican tus colores y degradados personalizados. El diálogo entrecomillado conserva el Dialogue Highlight Color propio de cada personaje o persona. Un mensaje hecho de HTML, como la tarjeta con estilo de un agente, conserva los colores de texto que fija por sí mismo. |

Los botones del historial —**Load More** (Cargar más), **Show older** (Mostrar anteriores)— siguen los interruptores igual que los demás controles del chat. En Game Mode también se aplican a los comentarios al margen, los widgets del HUD, el panel del mapa, las fichas de personaje, los registros, el inventario, los paneles de combate y los cuadros de diálogo. Professor Mari también puede crear temas personalizados para estas áreas.

Un tema personalizado puede seguir anulando los estilos. Las variables de ventanas y secciones que aparecen abajo tienen prioridad sobre los colores del estilo. Usa `--mari-window-font-family` para las letras de las ventanas, `--mari-drawer-radius` para las esquinas de las secciones y `--mari-window-ornament: none` para ocultar el adorno del título. Para quitar toda la decoración del estilo, elige primero **Default**.

<a id="themes-and-card-css"></a>

## Temas y Card CSS

Marinara tiene dos formas de agregar CSS personalizado, y ambas pueden estar activas a la vez.

- Un tema personalizado vuelve a pintar toda la app. Puede sobrescribir las variables base de Marinara, usar `!important` y usar `position: fixed`.
- Card CSS va incrustado en una tarjeta de personaje o de persona y se activa por chat. Se limpia de forma más estricta: no puede sobrescribir las variables base, se elimina `!important` y `position: fixed` se convierte en `position: absolute`. Da estilo a los mensajes del chat, no a toda la app. Consulta la [Card CSS Theming Guide](card-css-theming.md).

## Límites de tamaño y nombre

El nombre de un tema puede tener hasta 200 caracteres. El CSS puede tener hasta 256 KiB, medido en bytes UTF-8. Un tema más grande se rechaza cuando lo guardas o lo importas. El CSS de un tema personalizado también se limpia antes de ejecutarse: los estilos que cargan un archivo desde otro sitio web no funcionan. En su lugar, incrusta la imagen o la fuente como una URI `data:`.

## La referencia de variables de CSS

El editor de temas tiene una sección plegable **CSS Variable Reference**. Haz clic en ella para ver las variables más útiles que puedes sobrescribir. Un tema cambia la app al definir estas variables en un bloque `:root`. La referencia enumera estas variables:

| Variable | Qué controla |
| --- | --- |
| `--background` | Fondo de la página |
| `--foreground` | Texto principal |
| `--primary` | Acento y botones |
| `--primary-foreground` | Texto sobre el color primario |
| `--secondary` | Tarjetas y campos de entrada |
| `--card` | Fondo de las tarjetas |
| `--border` | Bordes |
| `--muted-foreground` | Texto atenuado |
| `--sidebar` | Fondo de la barra lateral |
| `--sidebar-border` | Borde de la barra lateral |
| `--marinara-shell-edge-border` | Borde del margen izquierdo y derecho |
| `--destructive` | Error y eliminación |
| `--popover` | Algunos botones pequeños |
| `--accent` | Resaltados al pasar el cursor |

Un tema puede definir cualquier variable de CSS que use Marinara, no solo estas. Algunos efectos tienen sus propias variables. Por ejemplo, `--marinara-theme-accent-pulse: enabled` solicita la animación de pulso del acento.

## Qué variable pinta cada superficie

Algunas variables pintan más de lo que sugiere su nombre en la tabla, y en Settings dos de ellas se cambian por otra. Si un cambio parece no hacer nada, busca aquí la superficie.

| Superficie | La pinta |
| --- | --- |
| La barra lateral, y un panel abierto junto a ella o flotando en su propia ventana (Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections, Agents) | `--sidebar` |
| Páginas de editor (editores de personajes, personas, presets, lorebooks, conexiones y agentes) | `--sidebar` en Dark con el estilo visual **Default (Marinara)**, y `--background` en los demás casos |
| Tarjetas, los cuadros dentro de los editores, y los paneles y botones de los controles del chat | `--card` |
| Menús: menús contextuales, listas y selectores, los menús del cuadro de chat y de Professor Mari, ventanas emergentes, tooltips y burbujas de ayuda | `--mari-menu-bg`. Si no está definida, recurre a `--mari-window-bg` y después a `--card` (consulta [Dar estilo a los menús](#styling-menus)) |
| Los botones para contestar o rechazar una llamada entrante y algunos otros botones pequeños que quedan sobre otra cosa | `--popover` |
| Chat Settings y las demás ventanas del chat | `--mari-window-bg`. Si no está definida, recurre al color propio del estilo de widgets del chat (los estilos **Prof. Mari** y **Dottore** definen uno) y después a `--card`. Con esos estilos, `--card` por sí sola no repinta las ventanas; define `--mari-window-bg` (consulta [Dar estilo a ventanas y secciones del chat](#styling-chat-windows-and-drawers)) |
| La página detrás de todo | `--background` |

**En Settings**, `--background` y `--secondary` están definidas ambas como `--sidebar`, así que cambiar `--background` no hace nada allí. Las tarjetas de sección de Settings se dibujan al 55% de ese color, de modo que un `--sidebar` translúcido se transparenta dos veces: con una opacidad de 0.65, las tarjetas quedan en aproximadamente 0.36.

**Para un tema translúcido (efecto de cristal)**, mantén `--background` opaco y haz translúcidas las superficies que van encima. Un panel que flota sobre otro contenido necesita más opacidad para seguir siendo legible que uno que está al lado. Si los paneles son difíciles de leer, sube primero la opacidad de `--sidebar`, luego la de `--card` y después la de los colores `--mari-window-*`:

```css
:root {
  --background: #0b1220;
  --sidebar: rgb(16 28 46 / 0.88);
  --card: rgb(24 40 64 / 0.8);
}
```

<a id="styling-chat-windows-and-drawers"></a>

## Dar estilo a ventanas y secciones del chat

En una computadora, **Chat Settings** se abre como ventana móvil. Sus secciones plegables se llaman **drawers**. Una sección puede salir a su propia ventana y luego minimizarse a un botón pequeño que puedes mover, llamado **bubble**.

Otras herramientas del chat también usan estas ventanas y botones, como Game controls, Session, Volume, Game Assets, los chats conectados y los controles de paquetes. En un teléfono, la mayoría de las ventanas se abren como paneles de ancho completo; Echo Chamber sigue siendo una ventana compacta que puedes mover y redimensionar. Las herramientas que sacas de Chat Settings aparecen en el menú móvil de tres puntos **Chat tools** (Herramientas del chat); los botones de los trackers siguen separados.

Las clases, los atributos de datos y las variables siguientes permiten dar estilo a estas partes juntas. Las reglas del tema reemplazan los valores predeterminados sin `!important`.

### Clases

| Parte | Clase |
| --- | --- |
| Ventana | `.mari-window` |
| Barra de título | `.mari-window__header` |
| Título y su icono | `.mari-window__title-row` |
| Título | `.mari-window__title` |
| Botones de la barra de título (Reset View, estrella de diseño favorito, Tracker Panel, fijar, bloquear, cerrar, Put back) | `.mari-window__controls` (cada botón es `.mari-window__control`) |
| Contenido de la ventana | `.mari-window__body` |
| Bordes y esquinas para redimensionar | `.mari-window__resize-handle` |
| Marca de esquina visible al tener el puntero o el foco en una ventana | `.mari-window__resize-grip` |
| Sección plegable | `.mari-drawer` |
| Encabezado y título de la sección | `.mari-drawer__header`, `.mari-drawer__title` |
| Icono, contador y **?** de la sección | `.mari-drawer__icon`, `.mari-drawer__count`, `.mari-drawer__help` |
| Vista previa de una sección contraída (widget pequeño del tracker) | `.mari-drawer__summary` |
| Botones junto a la flecha y botón para sacar la sección | `.mari-drawer__actions`, `.mari-drawer__popout` |
| Flecha y contenido de la sección | `.mari-drawer__arrow`, `.mari-drawer__body` |
| Vista previa que sigue al puntero al arrastrar una sección hacia fuera | `.mari-drawer-ghost` |
| Botón de una ventana minimizada (burbuja) | `.mari-window-bubble` |
| Resumen en vivo que muestra una burbuja en lugar de su icono (el banner de World State) | `.mari-window-bubble__banner` |
| Línea que aparece al alinear una burbuja con otra al arrastrarla | `.mari-window-snap-guide` |
| Punto que aparece mientras trabajan los agentes (botón Chat Settings, ventana Trackers) | `.mari-agents-running-dot` |

### Atributos de datos

- `data-window` identifica una ventana y su burbuja: `chat-settings`, `trackers`, las ventanas de controles `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>` y `control:beholder:<package>`, y `drawer:<window>:<drawer>` para una sección separada, por ejemplo `drawer:chat-settings:chat-name`.
- `data-drawer` identifica una sección, por ejemplo `chat-name`. Algunos nombres empiezan con el modo del chat, como `roleplay-agents` o `conversation-agents`. Los trackers usan `tracker-world`, `tracker-persona`, `tracker-characters`, `tracker-quests`, `tracker-inventory`, `tracker-custom` y `agent-activity`.
- `data-presentation` es `"window"` en una ventana de computadora o `"sheet"` en un panel de teléfono.
- `data-pinned` y `data-locked` valen `"true"` mientras la ventana está fijada o bloqueada.
- `data-window-control` identifica cada botón de la barra de título: `"pin"`, `"lock"`, `"close"` o `"put-back"`. Un botón de fijar o bloquear pulsado también tiene `aria-pressed="true"`.
- `data-chat-settings-control` identifica los botones adicionales de la barra de título de Chat Settings: `"reset-view"`, `"favorite-layout"` y `"tracker-panel"`. La estrella favorita tiene `aria-pressed="true"` y un icono relleno cuando el diseño actual coincide con el favorito guardado.
- `data-edge` vale `"n"`, `"s"`, `"e"`, `"w"`, `"ne"`, `"nw"`, `"se"` o `"sw"` en cada tirador de redimensionado.
- El botón de una sección abierta dentro de `.mari-drawer__header` tiene `aria-expanded="true"`.
- `data-drawer-control="pop-out"` marca el botón para sacar una sección.
- `data-outside="true"` marca una vista previa de arrastre lo bastante alejada de su ventana como para separarse al soltarla.
- `data-axis` es `"x"` en una guía de alineación vertical y `"y"` en una horizontal.
- `data-detached` vale `"true"` cuando una sección se muestra en su propia ventana, tanto en esa ventana como en la sección interior. Esa ventana se identifica con `data-window="drawer:<window>:<drawer>"`, por ejemplo `data-window="drawer:chat-settings:chat-name"`, y `data-drawer-host` indica la ventana de origen.
- `data-dragging` vale `"true"` en una sección mientras se arrastra su título, y `data-drop-target` vale `"true"` en una ventana cuando se sostiene sobre ella una sección separada lista para volver.
- Una burbuja tiene el `data-window` de su ventana y `data-minimized="true"`, por ejemplo `.mari-window-bubble[data-window="control:volume"]`. Las ventanas de controles se llaman `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>` y `control:beholder:<package>`. `data-dragging` vale `"true"` en una burbuja mientras se arrastra. Una burbuja que muestra un resumen en vivo en lugar de su icono, como un tracker World State minimizado, tiene `data-banner="true"` y se ensancha hasta el ancho del resumen.
- Una burbuja bloqueada tiene `data-locked="true"`, incluido el botón Chat Settings. Sigue abriendo su ventana, pero no se puede mover hasta desbloquearla. Usa `.mari-window-bubble[data-locked="true"]` para dar a estos botones un aspecto distinto.
- En un teléfono, las ventanas tienen `data-presentation="sheet"`, al igual que sus burbujas, que son algo mayores. La burbuja de Tracker Panel es `.mari-window-bubble[data-tracker-panel-toggle="bubble"]`.
- El botón Chat Settings también es una burbuja: `.mari-window-bubble[data-chat-settings-button]`, con `data-open="true"` mientras Chat Settings está abierto.
- Una sección separada se reduce a una burbuja con `data-drawer-host` (su ventana de origen), y el botón **Put back** de su ventana es `[data-window-control="put-back"]`.

### Variables

Cada variable usa los colores compartidos de los controles del chat si no la defines, así que el tema solo necesita las que quieras cambiar.

| Variable | Qué controla |
| --- | --- |
| `--mari-window-bg` | Fondo de ventana |
| `--mari-window-text` | Texto de ventana |
| `--mari-window-border`, `--mari-window-border-width` | Borde de ventana |
| `--mari-window-radius` | Redondeo de esquinas |
| `--mari-window-shadow` | Sombra de ventana |
| `--mari-window-backdrop-filter` | Desenfoque detrás de la ventana |
| `--mari-window-header-bg`, `--mari-window-header-text`, `--mari-window-header-border` | Colores de la barra de título |
| `--mari-window-header-padding` | Espaciado de la barra de título |
| `--mari-window-control-color`, `--mari-window-control-color-hover`, `--mari-window-control-bg-hover` | Botones de título, incluida la estrella favorita |
| `--mari-window-control-color-active`, `--mari-window-control-bg-active` | Botones de título activos, incluidos fijar, bloquear y estrella favorita rellena |
| `--mari-window-control-radius`, `--mari-window-control-gap` | Redondeo y espaciado de botones |
| `--mari-window-focus-ring` | Contorno del foco de teclado y de la ventana a la que volverá una sección |
| `--mari-window-resize-handle-size` | Ancho de bordes de redimensionado |
| `--mari-window-bubble-size`, `--mari-window-bubble-radius`, `--mari-window-bubble-shadow` | Tamaño, redondeo y sombra de burbujas |
| `--mari-window-bubble-bg`, `--mari-window-bubble-bg-hover`, `--mari-window-bubble-border` | Fondo y borde de burbujas |
| `--mari-window-bubble-text`, `--mari-window-bubble-text-hover` | Color del icono de burbuja |
| `--mari-window-snap-guide` | Color de la guía de alineación |
| `--mari-drawer-bg`, `--mari-drawer-border` | Fondo y separador de sección |
| `--mari-drawer-header-bg`, `--mari-drawer-header-bg-hover` | Colores del encabezado de sección |
| `--mari-drawer-header-padding`, `--mari-drawer-body-padding-inline`, `--mari-drawer-body-padding-bottom` | Espaciado de sección |
| `--mari-drawer-title-color`, `--mari-drawer-icon-color`, `--mari-drawer-arrow-color` | Texto e iconos del encabezado |
| `--mari-drawer-count-bg`, `--mari-drawer-count-text` | Contador de la sección |

Define una variable en `:root` para cambiar todas las ventanas, o en un selector para cambiar una:

```css
:root {
  --mari-window-radius: 0.5rem;
  --mari-window-bubble-bg: #3b0764;
}

[data-window="chat-settings"] .mari-drawer[data-drawer="chat-name"] {
  --mari-drawer-border: transparent;
}
```

<a id="styling-menus"></a>

## Dar estilo a los menús

Los menús contextuales, las listas y selectores que se abren desde un campo, los menús del cuadro de chat y de Professor Mari, las ventanas emergentes de emojis y otras, y las burbujas de ayuda tienen todos la clase `.mari-menu`. Se ven como las ventanas del chat, así que un tema que define las variables `--mari-window-*` obtiene menús a juego. Para darles un aspecto propio, define estas:

| Variable | Qué controla | Si no la defines, usa |
| --- | --- | --- |
| `--mari-menu-bg` | Fondo del menú | `--mari-window-bg`, luego `--card` |
| `--mari-menu-text` | Texto del menú; el texto gris se mezcla a partir de él | `--mari-window-text`, luego `--foreground` |
| `--mari-menu-border` | Color del borde del menú | `--mari-window-border` |
| `--mari-menu-radius` | Redondeo de las esquinas del menú | `--mari-window-radius` |
| `--mari-menu-shadow` | Sombra del menú | `--mari-window-shadow` |
| `--mari-menu-backdrop-filter` | Desenfoque detrás del menú | `--mari-window-backdrop-filter`, luego un desenfoque de 12 px |

Por ejemplo, esto hace que todos los menús sean más transparentes que las ventanas, con un desenfoque más fuerte:

```css
:root {
  --mari-menu-bg: rgb(24 40 64 / 0.55);
  --mari-menu-backdrop-filter: blur(20px);
}
```

Cuando **Tint menus with the accent color** (teñir los menús con el color de acento) está activado en **Settings → Appearance**, una capa translúcida del acento cubre el fondo de tus menús. Para usar otro color, define `--mari-menu-tint` en `:root`, por ejemplo `--mari-menu-tint: #7cc8ff;`. Admite un solo color, no un degradado, y no hace nada mientras el interruptor esté desactivado. Tu color se usa tal como lo escribes, así que comprueba que el texto gris sobre él siga siendo legible.

- **Model for this chat** (Modelo para este chat) se mantiene opaco, para que un fondo de chat recargado nunca se vea a través de los nombres de los modelos. Con **Use widget colors in chat** activado, sigue a `--mari-menu-bg` y `--mari-window-bg` como los demás menús.
- Con **Use widget colors in chat** activado, los menús del chat toman los colores del estilo de widgets del chat cuando el tema no define ninguna de las dos variables. Las variables `--mari-chat-*` pintan mensajes y campos de entrada, no menús.
- Donde los efectos están reducidos no hay desenfoque, así que un fondo de menú translúcido queda sobre el color opaco de la página.
- La fila bajo el puntero recibe un tono tenue del color del texto del menú, así que combina con cualquier fondo de menú. `--accent` no la cambia.
- Un fondo definido para **Menus and pop-ups** (menús y ventanas emergentes) en **UI Editor** (editor de interfaz) sustituye todo el fondo del menú, incluido el tinte del acento, también en los menús opacos mencionados arriba. Un color translúcido ahí hace que **Model for this chat** también sea translúcido.
- En el teléfono, muchos menús se abren como un panel que sube desde la parte inferior de la pantalla. Usan las mismas variables, salvo que el panel tiene su propio redondeo arriba. En iPhone y iPad, la mayoría de estos paneles no tienen desenfoque, así que un fondo de menú translúcido queda también sobre el color opaco de la página.

## Dar estilo a los paneles flotantes

En una computadora, Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections y Agents pueden flotar en su propia ventana (consulta [Hacer flotar un panel junto a tu trabajo (computadora)](../settings/settings-overview.md#float-a-panel-beside-your-work-computer)). Estas ventanas no son ventanas del chat, así que las clases anteriores no las alcanzan. Un tema puede usar estas:

| Parte | Clase o atributo |
| --- | --- |
| La capa que contiene un panel flotante | `.mari-snap-float` |
| La ventana del panel | `.mari-snap-float__panel` |
| Su barra de título | `.mari-snap-float__header` |
| Dónde está la ventana | `data-snap-float` en `.mari-snap-float`: `"free"` cuando está colocada en cualquier sitio, `"left"` o `"right"` cuando está acoplada a un borde de la pantalla, `"max"` cuando llena la pantalla |

El fondo de la ventana es `--sidebar`, así que un tema que define `--sidebar` ya la repinta. Usa las clases para bordes, redondeo, sombras o un desenfoque detrás de la ventana. Las reglas de tu tema sustituyen los valores predeterminados sin `!important`:

```css
.mari-snap-float__panel {
  backdrop-filter: blur(14px);
}

.mari-snap-float[data-snap-float="free"] > .mari-snap-float__panel {
  box-shadow:
    0 0 0 1px rgb(120 170 255 / 0.3),
    0 24px 48px -12px rgb(0 0 0 / 0.5);
}
```

Da estilo solo a estas ventanas. Nunca las uses para ocultar, tapar o mover un control.

## Dar estilo a mensajes, campos de entrada y controles del chat

Los tres interruptores **Use widget … in chat** también permiten que un tema personalizado use el diseño de los widgets en el resto del chat. Un tema puede sustituir cada parte con las variables siguientes. Pide a Professor Mari un tema de chat a juego si prefieres no escribir el CSS tú mismo.

| Parte | Clase |
| --- | --- |
| Cuadros de mensajes de Roleplay y Game, comentarios al margen de Game, widgets del HUD, panel del mapa y fichas de personaje, y campos de entrada del chat | `.mari-chat-style-surface` |
| Registros, inventario, paneles de combate, elecciones y cuadros de diálogo de Game; los paneles también tienen `data-game-section` con su nombre, como `logs`, `inventory` o `combat-actions` | `.mari-game-section.mari-chat-style-surface` |
| Contenido de Game dentro de una ventana, como el Journal, que sigue los colores de la ventana | `.mari-game-section` |
| Mensajes de Conversation (solo fuente y colores) | `.mari-chat-style-conversation` |
| Texto de mensajes de Conversation sin recuadro | `.mari-chat-style-text` |
| Controles del chat, incluidos Calls y los controles de grupo de Conversation | `.mari-chat-style-control` |
| Botones del historial: **Load More**, **Show older**, **Show newer**, **Latest** y, en los registros de Game, **Older**, **All** y **Show more older logs**. También tienen `.mari-chat-style-control` | `.mari-chat-history-pager` |
| Un mensaje hecho de HTML, como la tarjeta con estilo de un agente. Los colores de texto fijados dentro de él se conservan cuando **Use widget colors in chat** está activado | `.mari-html-content` |

| Variable | Qué controla |
| --- | --- |
| `--mari-chat-font-family` | Fuente de las áreas correspondientes del chat |
| `--mari-chat-bg` | Fondo del recuadro; acepta un color o degradado |
| `--mari-chat-text` | Color sólido legible del texto |
| `--mari-chat-border` | Contorno del recuadro; acepta un color o degradado |
| `--mari-chat-border-color` | Color sólido de respaldo para el borde |
| `--mari-chat-radius` | Redondeado del recuadro, salvo en los mensajes de Conversation |
| `--mari-chat-control-bg`, `--mari-chat-control-bg-hover` | Fondos de los botones del chat |
| `--mari-chat-control-color`, `--mari-chat-control-radius` | Color de los iconos y redondeado de los botones del chat |
| `--mari-chat-input-bg` | Fondo dentro de los campos editables |

Por ejemplo, con **Use widget font in chat** y **Use widget colors in chat** activados:

```css
:root {
  --mari-chat-font-family: Georgia, serif;
  --mari-chat-bg: #251e29;
  --mari-chat-text: #f4e8dc;
  --mari-chat-border: linear-gradient(100deg, #d6aa66, #dda0b2);
}
```

Las variables sin definir siguen los ajustes y el preset de los widgets. El interruptor correspondiente debe estar activado para que estas variables se apliquen mediante el estilo integrado. Los mensajes de Conversation conservan su propia forma incluso con **Use widget shape in chat** activado. Los temas personalizados también pueden apuntar directamente a las clases; mantén los contornos de foco, los menús y el contenido de los mensajes fuera de cualquier recorte decorativo.

De forma predeterminada, las burbujas de Conversation tienen un ancho máximo de `32rem`. Define `--mari-conversation-bubble-max-width` para cambiarlo con los interruptores **Use widget … in chat** activados o desactivados, por ejemplo `:root { --mari-conversation-bubble-max-width: 100%; }`. En una computadora, el ajuste **Custom bubble width** (Ancho personalizado de burbuja) en **Settings → Appearance → Conversation Presentation** tiene prioridad mientras está activado.

En los teléfonos, el menú de tres puntos se despliega en botones redondos. Su activador es `[data-chat-tools-menu-button]`, la columna abierta es `[data-chat-tools-menu]` y cada elemento de la lista tiene `data-chat-tools-menu-item` con el ID de su ventana. Los botones de herramientas usan `.mari-window-bubble.mari-chat-tools-button` y `data-chat-tools-menu-tool` con ese mismo ID. La columna no tiene marco de ventana; sus botones siguen los colores de los widgets y el tamaño de los botones, independientemente de los tres interruptores para el resto del chat, y conservan su forma redonda.

## Dar estilo a las fichas de personaje

La ficha de personaje de un conjunto de reglas se ve igual en Roleplay y en Game. Estas clases y atributos de datos permiten que un tema le dé estilo.

| Parte | Clase | Atributos de datos |
| --- | --- | --- |
| La ficha completa | `.mari-ruleset-sheet` | `data-ruleset` (el ID del conjunto de reglas, como `local/my-rules`), `data-rank-display` (`value`, `label`, `dots`, `roman` o `number`), `data-editing="true"` mientras se edita |
| El título y el botón **Edit ruleset sheet** (Editar ficha del conjunto de reglas) | `.mari-ruleset-sheet__header` | |
| Las pestañas | `.mari-ruleset-sheet__tabs` | cada pestaña tiene `data-tab-id` y `aria-selected` |
| El encabezado de un grupo | `.mari-ruleset-sheet__heading` | |
| Un campo en la parte superior de la ficha | `.mari-ruleset-sheet__field` (en `.mari-ruleset-sheet__fields`) | `data-field`, o `data-derived` para un valor calculado |
| Un atributo | `.mari-ruleset-sheet__ability` (en `.mari-ruleset-sheet__abilities`); su puntuación y su valor de prueba son `__ability-score` y `__ability-value` | `data-ability`; un grupo de atributos tiene `data-section` |
| Una reserva, como Salud | `.mari-ruleset-sheet__pool` (en `.mari-ruleset-sheet__pools`) | `data-pool`; un grupo de reservas tiene `data-pool-group` |
| Un contador | `.mari-ruleset-sheet__track` (en `.mari-ruleset-sheet__tracks`) | `data-track`; un contador de heridas también tiene `data-wound="true"` |
| Los estados | `.mari-ruleset-sheet__conditions` | |
| Una habilidad o una salvación entrenada | `.mari-ruleset-sheet__rank` (en `.mari-ruleset-sheet__trained`, por grupo en `.mari-ruleset-sheet__rank-group`); su rango, o su valor de prueba cuando el conjunto de reglas muestra los rangos como valores de prueba (`data-rank-display="value"`), es `__rank-value`; el valor de prueba que se muestra a su lado en un teléfono, `__rank-check`; su práctica, `__practice` | `data-skill` o `data-save`, `data-tier` (el ID del nivel), `data-rank` (`0` sin entrenar, `1` el nivel siguiente, y así sucesivamente) |
| Una habilidad o una salvación mientras se edita la ficha | `.mari-ruleset-sheet-editor__rank` | `data-skill` o `data-save`, `data-tier`, `data-rank` |
| Una lista, como Equipo | `.mari-ruleset-sheet__list`; cada fila es `.mari-ruleset-sheet__list-row` | `data-list`; una fila marcada tiene `data-marked="true"` |

Por ejemplo, esto muestra el rango 2 de un conjunto de reglas como dos estrellas. Añade un par de reglas como estas por cada rango que quieras cambiar. Úsalo solo en un conjunto de reglas que muestre los rangos como puntos, nombres, números romanos o números: cuando los muestra como valores de prueba, `__rank-value` contiene el valor de prueba, y esto lo ocultaría.

```css
.mari-ruleset-sheet[data-ruleset="local/my-rules"] .mari-ruleset-sheet__rank[data-rank="2"] .mari-ruleset-sheet__rank-value {
  font-size: 0;
}
.mari-ruleset-sheet[data-ruleset="local/my-rules"] .mari-ruleset-sheet__rank[data-rank="2"] .mari-ruleset-sheet__rank-value::after {
  content: "★★";
  font-size: 0.6875rem;
}
```

## Guías relacionadas

- [Card CSS Theming Guide](card-css-theming.md)
- [Appearance Settings](appearance-settings.md)
- [Server Configuration Reference](../CONFIGURATION.md)
- [Remote Access: Login and IP Allowlist](../REMOTE_ACCESS.md)
