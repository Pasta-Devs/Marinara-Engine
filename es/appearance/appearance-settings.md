# Configuración de apariencia

La pestaña **Appearance** (Apariencia) cambia el aspecto de Marinara: colores, tamaño del texto, distribución del chat y estilo de los mensajes en cada modo de chat.

¿Buscas otra cosa?

- Otra fuente: [Fuentes personalizadas y Google Fonts](fonts.md).
- Una imagen de fondo para el chat: [Fondos del chat](chat-backgrounds.md).
- Un tema personalizado (**Settings → Appearance → Theme library**, Configuración → Apariencia → Biblioteca de temas): [Temas de CSS personalizado](custom-css-themes.md).
- El aspecto propio de un personaje en el chat: [Guía de temas con CSS de tarjeta](card-css-theming.md).

## Abrir la configuración de apariencia

1. Abre **Settings**.
2. Selecciona la pestaña **Appearance**.
3. Elige un tema, o selecciona **All settings** (Todos los ajustes).

Los temas son **App style**, **Theme library**, **Text & scale**, **Tracker panel**, **Conversation presentation**, **Roleplay presentation**, **Game presentation**, **Atmosphere** y **Backgrounds**.

Para empezar de cero, haz clic en **Reset appearance** (Restablecer apariencia) en la parte superior de **App style** (estilo de la app). Restablece toda la pestaña a los valores predeterminados de Marinara, borra el fondo del chat actual y desactiva cualquier tema activo de la Theme library.

## Botón App

### Color scheme y Visual style

En **App style**, el menú desplegable **Color scheme** (esquema de color) tiene **Dark** (el predeterminado) y **Light**. La app cambia al instante. Los colores que tienen valores predeterminados separados para oscuro y claro lo siguen hasta que fijas los tuyos.

**Visual style** (estilo visual) tiene dos tarjetas. **Default (Marinara)** es un aspecto retro Y2K con efectos de brillo. **SillyTavern** es un aspecto limpio y minimalista. Solo cambia el aspecto y no tiene nada que ver con importar desde SillyTavern.

### Fondo de la app y Accent color

**Accent color** acepta un color plano o un degradado, una mezcla suave de dos o más colores. Borra el campo con **Reset to default** (Restablecer al predeterminado) para volver al predeterminado.

| Ajuste | Qué colorea | Predeterminado |
| --- | --- | --- |
| **Accent color** (color de acento) | Los botones, los iconos activos, los anillos de foco, los resaltes, los contornos de los paneles y los controles alrededor del chat. | **Marinara gradient** (degradado de Marinara), una mezcla de rosa, naranja y cian |

Para cambiar el fondo del marco principal de la app, usa **UI editor** (editor de interfaz) en **App style**:

1. Abre el menú desplegable que muestra **Choose what to change…** (Elegir qué cambiar) y selecciona **Whole app** (toda la app).
2. Haz clic en **Background** (Fondo) y elige un color o un degradado.
3. Haz clic en **Save** (Guardar).

Sin un fondo guardado, la app usa `#121114` en Dark y `#faf8ff` en Light. Para volver al predeterminado, abre **Whole app** otra vez y haz clic en **Reset to default**.

Un valor como `#121114` es un código de color hexadecimal, una forma corta de escribir un color.

Dos interruptores cambian el comportamiento del acento. Solo uno puede estar activado a la vez.

- **Pulse accent colors** (pulso del acento) anima tu acento. Los colores planos se aclaran y se oscurecen, y los degradados recorren sus colores. Está desactivado de forma predeterminada.
- **RGB mode** (modo RGB) hace que el acento recorra un arcoíris. Tu **Accent color** guardado no cambia. Está desactivado de forma predeterminada.

Si tu dispositivo pide reducir el movimiento, ambas animaciones se omiten.

**Tint menus with the accent color** (teñir los menús con el color de acento; desactivado de forma predeterminada) añade un tinte translúcido de tu color de acento sobre todos los menús, listas y ventanas emergentes, también en el teléfono. El tinte es más intenso arriba a la izquierda y se desvanece hacia abajo a la derecha. Cambia de color junto con **Pulse accent colors** y **RGB mode**. Si ninguno está activado y tu acento es un degradado, el tinte usa el color principal del degradado. Los acentos muy claros se atenúan en Dark, y los muy oscuros en Light, para que el texto siga siendo legible. Las ventanas flotantes conservan su propio color.

<a id="other-app-style-controls"></a>

### Otros controles de App style

- **Marinara mouse pointer** (Puntero del ratón de Marinara, activado de forma predeterminada) usa el cursor de Marinara con el color de acento. Desactívalo para usar el cursor de tu sistema, o para dejar que un tema personalizado lo controle.
- **Reduce motion and effects** (reducir animaciones y efectos ambientales) detiene la animación decorativa, las partículas ambientales, las vistas previas giratorias y la aparición gradual del texto. Marinara también lo hace cuando tu dispositivo pide reducir el movimiento. La app de escritorio activa el ajuste cuando desactivas **Hardware acceleration** (aceleración por hardware) en [el menú de su icono de la bandeja](../installation/desktop-app.md#use-the-tray-icon). Puedes volver a desactivarlo.
- **Show dice rolls as text** (mostrar las tiradas de dados como texto, desactivado de forma predeterminada) muestra cada tirada de dados como una línea corta de texto con los dados, sus resultados y el total, en lugar de dados animados. Las tiradas se siguen haciendo, y el modelo y el juego siguen recibiendo sus resultados. Se aplica en todos los modos de chat, incluidos los dados de las pruebas de habilidad.
- **Ancho de las barras laterales en el escritorio** fija el ancho de la barra lateral en una computadora, de 280 a 480 px. **Chats** y los paneles, como **Personajes** y **Configuración**, se abren todos en esta única barra lateral. **Restablecer el ancho** lo restablece a 320 px. También puedes arrastrar el borde interior de la barra lateral. Los teléfonos y las tabletas conservan sus paneles a pantalla completa.
- **Lado de la barra lateral** coloca la barra lateral a la **Derecha** (la opción predeterminada) o a la **Izquierda** de la ventana. Con **Izquierda**, la barra superior se invierte: **Chats** y los botones de los paneles pasan a la izquierda, e **Inicio** pasa a la derecha. En los teléfonos y las tabletas, la barra superior también se invierte: en un teléfono en vertical, el botón **Más** pasa a la izquierda y su menú se abre desde ahí. Los paneles se siguen abriendo ahí a pantalla completa.
- **Compact app header** (Cabecera compacta de la app) coloca la barra superior y las pestañas de **Home** (Inicio) en una sola fila. Las apps fijadas tienen prioridad cuando hay poco espacio.
- **Full-width top bar** (Barra superior de ancho completo) coloca la barra lateral de escritorio y las ventanas acopladas debajo de la barra superior, para que sus botones se queden en su sitio.
- **Seasonal themes** (Temas de temporada, activado de forma predeterminada) pone decoraciones y cambia de Mari en las festividades. Las Maris de festividades se desbloquean los mismos días aunque esté desactivado.
- **Chat settings in the top bar** (Ajustes del chat en la barra superior) está desactivado de forma predeterminada. En un teléfono o una ventana estrecha (menos de 768 píxeles de ancho), mueve el botón **Chat settings** a la barra superior, junto a **More**, para que deje de flotar sobre el chat. Funciona en todos los modos de chat. Las ventanas más anchas conservan el botón flotante.

### App icon

La app de escritorio y las apps para el teléfono pueden mostrar otro icono. Los navegadores no tienen este ajuste, y el APK de Termux tampoco.

1. Abre **Settings → Appearance → App style** (Configuración → Apariencia → Estilo de la app).
2. En **App icon** (Icono de la app), elige uno de los siete iconos.

Para volver al icono habitual, elige **Default** (Predeterminado).

| App | Qué muestra tu icono |
| --- | --- |
| Android | La pantalla de inicio y la lista de apps, unos segundos después de que salgas de la app. |
| iPhone y iPad | La pantalla de inicio, al instante. El sistema muestra un mensaje sobre el cambio. |
| Windows | La ventana, la barra de tareas y el área de notificación. Los accesos directos conservan el icono predeterminado. |
| macOS | El Dock, mientras la app está abierta. |
| Linux | La ventana y la bandeja del sistema. El dock y el menú de aplicaciones pueden conservar el icono predeterminado. |

La app guarda esta elección en el dispositivo donde la hiciste. No está en tus copias de seguridad ni en tu perfil, y tus otros dispositivos conservan su propio icono. Una actualización de la app no la cambia.

### Chat widget style

**Chat widget style** (Estilo de widgets del chat) cambia el estilo de los botones, las ventanas y las secciones móviles del chat. No necesita CSS.

1. Abre **Settings → Appearance → App style** (Configuración → Apariencia → Estilo de la app).
2. Al final de **App style**, busca **Chat widget style**.
3. Elige un estilo.

| Estilo          | Aspecto                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Default** (Predeterminado)    | El aspecto original.                                                                                                                |
| **Dottore**    | Marcos de instrumentos de color azul helado, bordes de metal pálido y esquinas cortadas.                                                                     |
| **Prof. Mari** | Marcos de cuento con ribetes dorados, azules de piedras preciosas y Protogemas en los títulos de las ventanas. Sus botones usan el mismo fondo que sus ventanas. |

Si la app del teléfono ejecuta Marinara en el propio teléfono, no tiene el estilo **Dottore**.

Cada estilo tiene su propia fuente, funciona en modo claro y oscuro y da estilo a la vez a botones, ventanas y secciones desplegables. Elegir un estilo restablece **Font** (Fuente), **Shape** (Forma) y los tres colores. Las posiciones de tus ventanas se mantienen.

Puedes cambiar estos ajustes por separado:

- **Font** y **Shape** siguen el estilo (**Preset font** (Fuente del preset), **Preset shape** (Forma del preset)) hasta que elijas otros. La lista **Font** incluye las fuentes que instalaste en Marinara.
- **Border and button color** (Color de bordes y botones) cambia los contornos y los iconos de los botones. Los iconos usan el primer color de un degradado.
- **Background color** (Color de fondo) rellena botones, ventanas, secciones desplegables y campos editables.
- **Text color** (Color del texto) cambia el texto de los widgets. Los degradados aparecen en los títulos y las etiquetas, y los campos editables usan el primer color.

Cada color tiene un selector de color sólido y una opción de degradado. **Reset color** (Restablecer el color), junto a un control, vuelve a seguir los colores claros u oscuros del estilo. Los emblemas decorativos conservan sus colores originales.

**Button size (px)** (Tamaño del botón (px)) cambia el tamaño de los botones móviles del chat y de sus iconos sin cambiar **Display size** (tamaño de visualización). Introduce un valor de 32 a 96, o deja el campo vacío para usar el predeterminado.

Estas elecciones se sincronizan con todos los navegadores que usan el mismo servidor de Marinara. En un teléfono, el menú **Chat tools** (Herramientas del chat) también sigue el estilo de los widgets.

<a id="carry-the-style-into-the-chat"></a>

<a id="use-the-widget-style-in-the-chat"></a>

#### Usar el estilo de los widgets en el chat

Tres interruptores debajo de los selectores de color aplican el estilo al chat. Cada uno empieza desactivado y funciona por separado. Desactivar uno restaura el estilo habitual del chat para esa parte, y elegir otro estilo conserva tus elecciones de interruptores.

| Interruptor                  | Qué aplica                                                                                                                                                                                                                                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Use widget font in chat** (Aplicar fuente del preset)   | La fuente del widget, para mensajes, campos de entrada y controles del chat.                                                                                                                                                                                                                                                        |
| **Use widget shape in chat** (Aplicar forma del preset)  | La forma del marco, para mensajes de Roleplay (clásico y novela visual), el cuadro de diálogo de Game, los campos de entrada y los controles. Los mensajes de Conversation conservan su propia forma.                                                                                                                                                      |
| **Use widget colors in chat** (Aplicar colores del preset) | Los colores de borde, fondo y texto para esas áreas, incluidos los mensajes de Conversation. Tus colores y degradados personalizados también se aplican. El diálogo entrecomillado conserva el Dialogue highlight color propio de cada personaje o persona. Un mensaje hecho de HTML, como una tarjeta con estilo de un agente, conserva los colores de texto que define por su cuenta. |

Los botones del historial (**Load more** (Cargar más), **Show newer** (Mostrar más recientes)) siguen los interruptores como los demás controles del chat. En Game mode también cubren los comentarios al margen, los widgets del HUD, el panel del mapa, las fichas de personaje, los registros, el Inventory, los paneles de combate y los diálogos. Professor Mari también puede crear temas personalizados para estas áreas.

Un tema personalizado puede tener prioridad sobre estos estilos. Consulta [Estilos prediseñados para las ventanas del chat](custom-css-themes.md#ready-made-chat-window-styles).

<a id="display-size-and-chat-font-size"></a>

### Display size y Chat font size

En **Text & scale** (texto y escala):

- **Display size** fija el tamaño base del texto para toda la app en este dispositivo. El cambio se aplica al instante. Elige una de estas opciones:

| Opción | Tamaño |
| --- | --- |
| **Tiny** | 12 px |
| **Small** | 14 px |
| **Medium** | 16 px |
| **Default** | 17 px |
| **Large** | 19 px |
| **Huge** | 22 px |
| **Extra large** | 26 px |
| **Extra extra large** | 30 px |
| **Maximum** | 34 px |

- **Chat font size** (tamaño de fuente del chat) es un control deslizante para el texto de los mensajes del chat, de 12 px a 72 px. El predeterminado es 16 px.
- **Chat picture size** (tamaño de las imágenes del chat) define el tamaño de las imágenes en los mensajes de Conversation y Roleplay: **Small**, **Medium**, **Large** (el predeterminado) o **Full**, que ocupa el ancho del mensaje sin límite de altura. Un chat o una imagen que ajustas por separado conserva ese tamaño. Consulta [Cambiar el tamaño de las imágenes de un chat](#change-the-size-of-pictures-in-one-chat). Con **Full**, solo las imágenes del texto del mensaje ocupan todo el ancho; las adjuntas no se amplían.
- **Bold dialogue in quotes** (Diálogo en negrita entre comillas), activado de forma predeterminada, pone en negrita el diálogo entrecomillado de los mensajes del chat, como las palabras dentro de las comillas en `"I missed you," she said.` Los colores de resaltado del diálogo se siguen aplicando. Desactívalo para conservar el color del diálogo sin la negrita.
- **Quote style** (Estilo de comillas) elige cómo se unifican las comillas rectas y tipográficas en el cuadro de mensaje y en las respuestas de la IA. **Straight** (Rectas), la opción predeterminada, conserva las comillas simples. **Typographic** (Tipográficas) las reescribe como comillas y apóstrofos curvos. A diferencia de los dos interruptores de visualización, cambia el texto que escribes y guardas.
- **Convert LaTeX symbols** (Convertir símbolos LaTeX), activado de forma predeterminada, muestra los comandos LaTeX que escriben los modelos como símbolos normales: `\rightarrow`, `\neq`, `\times` y `\alpha` se muestran como `→`, `≠`, `×` y `α`. El código se queda como está, y los mensajes guardados conservan su texto original.
- **Use solid colors for inline names** (Forzar colores sólidos en los nombres dentro del texto) usa el color más brillante de cada degradado de nombre. Necesita que los colores de nombres dentro del texto estén activados en **Chat settings → Card theming** (Ajustes del chat → Temas de tarjeta).

El menú desplegable **Font** (fuente) está en la misma sección. Consulta [Fuentes personalizadas y Google Fonts](fonts.md).

<a id="change-the-size-of-pictures-in-one-chat"></a>

#### Cambiar el tamaño de las imágenes de un chat

1. Haz clic derecho en una imagen de un mensaje. En un teléfono o una tableta, mantén pulsada la imagen.
2. Para ajustar solo esta imagen, selecciona **Only this picture** (solo esta imagen). Desmárcala más adelante para que la imagen vuelva a tener el tamaño del chat.
3. Arrastra el control deslizante **Picture size** (tamaño de imagen). Al final del control, el tamaño es **Full width** (ancho completo).

El mismo menú se abre con el botón **Picture options** (opciones de la imagen). Pon el cursor sobre una imagen para ver el botón o, en un teléfono, toca el mensaje. El menú también abre y descarga la imagen. En un teléfono o una tableta puede compartirla, si el navegador lo permite. En un ordenador también puede copiarla, si abres Marinara Engine en ese mismo ordenador o por HTTPS.

Para quitar del mensaje una imagen adjunta, selecciona **Remove from message** (quitar del mensaje) en el menú. Marinara Engine te pide que lo confirmes. Una imagen generada por Marinara Engine se queda en la galería. Una imagen que adjuntaste tú solo está guardada en el mensaje, así que no podrás recuperarla.

Una imagen a la que la tarjeta da su propio estilo conserva el tamaño de la tarjeta. Para recuperar el menú de imágenes del navegador, desactiva **Chat messages & avatars** en **Settings → General → Input & editing → Right-click context menus**. En un ordenador también puedes mantener pulsada la tecla `Shift` mientras haces clic derecho.

### Colores y contorno del texto del chat

También en **Text & scale**:

- **Chat text color** (color del texto del chat) es el color principal del texto de los mensajes. El predeterminado es `#d4d4d4` en Dark y `#1a1025` en Light.
- **Default dialogue color** (color de diálogo predeterminado) da color al diálogo entrecomillado cuando un personaje o una persona no tiene su propio Dialogue highlight color. El color del personaje o de la persona tiene prioridad. Mientras **Use widget colors in chat** (usar los colores del widget en el chat) está activado, el diálogo usa el color del texto del estilo del chat.
- **Chat interface text color** (color del texto de la interfaz del chat) fija el texto de los controles alrededor del chat: los widgets del tracker, las etiquetas de las carpetas y las descripciones de la configuración. Tiene los mismos valores predeterminados que **Chat text color**.
- **Text outline / stroke** (contorno del texto) añade un contorno para que el texto siga siendo legible sobre fondos recargados. Fija el color y un **Width** (ancho) de 0 a 5 px. El predeterminado es 0,5 px, y 0 lo desactiva.

Borrar un campo de color lo devuelve al predeterminado del esquema.

### Atmosphere

**Weather effects** (efectos de clima) está activado de forma predeterminada. Muestra partículas de clima según el clima y la hora del día de la historia. Con el agente **World State** activado para el chat, el agente lee el clima de la historia y el efecto cambia por sí solo. Consulta [Agentes: ayudantes de IA para tus chats](../agents/agents-overview.md). En el modo Roleplay también puedes elegir el efecto por tu cuenta en **Weather effect** (efecto de clima), dentro de **Chat settings → Background** (Ajustes del chat → Fondo). El agente World State reemplaza tu elección cuando cambia el clima de la historia.

### Backgrounds

Usa **Backgrounds** (fondos) para elegir una imagen y ajustar **Background blur** (desenfoque del fondo). **Chat list backgrounds** (fondos en la lista de chats) muestra la imagen de cada chat como un banner atenuado detrás de su fila. Elige **Active & hovered**, **Every row** u **Off**. Consulta [Fondos del chat](chat-backgrounds.md).

## Botón Conversation

- **Chat layout** (distribución del chat), en **Conversation presentation** (visualización de Conversation), cambia el aspecto de los mensajes de Conversation, con una vista previa en vivo. **Linear** (el predeterminado) muestra filas al estilo de un chat. **Bubbles** muestra burbujas al estilo de una app de mensajería.
- **Custom bubble width** (Ancho personalizado de burbuja) define hasta dónde pueden ensancharse las burbujas del diseño **Bubbles** en pantallas anchas. Está desactivado de forma predeterminada. Así, cada burbuja llega a un ancho de lectura de unos 65 a 75 caracteres por línea. Actívalo para mostrar el control deslizante **Bubble width** (Ancho de burbuja), del 40 % al 100 % del área del chat y con un valor inicial del 75 %. Al 100 %, las burbujas llenan la fila junto al avatar. Se aplica a tus burbujas, a las de los personajes y a las respuestas donde hablan varios personajes. Las filas de **Linear** ya usan todo el ancho y conservan ese diseño.
- **Custom message box width** (Ancho personalizado del cuadro de mensaje) estrecha y centra el cuadro de mensaje al pie del chat. Está desactivado de forma predeterminada. Actívalo para mostrar el control deslizante **Message box width** (Ancho del cuadro de mensaje), del 40 % al 100 % del área del chat y con un valor inicial del 75 %.
- En teléfonos y ventanas de menos de 768 píxeles de ancho, ambos ajustes conservan los anchos predeterminados.
- **Avatar shape** (forma del avatar) es **Circular** o **Square**. El tamaño del avatar no cambia.
- **Always show swipe controls** (mostrar siempre los controles de swipe) muestra las flechas de los swipes (respuestas alternativas) y el contador desde la primera respuesta. Desactívalo para mostrarlos solo después de regenerar.
- **Conversation gradient** (degradado de Conversation) fija un fondo de dos colores para todos los chats de Conversation, con colores distintos para **Dark** y **Light**. **Conversation background image opacity** (opacidad de la imagen de fondo de Conversation) fija con qué intensidad se ve la imagen a través de ese tinte.

## Botón Roleplay

**Tracker panel** (panel de trackers) da estilo al panel lateral del tracker de Roleplay. Consulta [HUD y trackers de Roleplay](../roleplay/hud-and-trackers.md).

**World State in the top bar** (Estado del mundo en la barra superior) está en la tarjeta **Tracker panel** y viene desactivado. En un teléfono o una ventana estrecha (menos de 768 píxeles de ancho), coloca el botón **World State** en la barra superior, centrado donde haya espacio, para que deje de flotar sobre el chat. Tócalo para abrir World State y vuelve a tocarlo para cerrarlo. Las ventanas más anchas siguen igual.

**Roleplay presentation** (presentación de Roleplay) da estilo a los mensajes de Roleplay.

| Ajuste | Qué hace | Predeterminado |
| --- | --- | --- |
| **Posición del chat** | Dónde se ubican los mensajes y el cuadro de entrada en pantallas anchas: **Izquierda**, **Centro** o **Derecha**. Una barra lateral abierta o un Tracker panel del mismo lado los desplaza hacia un lado (consulta **Lado de la barra lateral**). Los teléfonos conservan todo el ancho. | **Centro** |
| **Visual novel display** (visualización de novela visual) | Muestra un párrafo terminado a la vez, con un retrato de diálogo y tus sprites (imágenes del personaje). Cambia el Roleplay actual y el predeterminado de los chats que no tienen un estilo guardado. | Desactivado |
| **Roleplay messages background opacity** | Un control deslizante de 0% a 100%. Bájalo para dejar que el fondo se vea a través de las burbujas de mensaje. | 90% |
| **Roleplay avatars** | El estilo del avatar junto a cada mensaje: **None**, **Small circles**, **Small rectangles** o **Glued side panel**. Se guarda solo en este dispositivo. | **Small circles** |
| **Keep avatars in view** | Mantiene los avatares visibles mientras te desplazas por un mensaje largo. | Desactivado |
| **Message avatar scale** | Un control deslizante de 75% a 250%. Se guarda solo en este dispositivo. | 100% |
| **Default sprite scale** | Un control deslizante de 50% a 175%. El tamaño de sprite propio de un chat sigue teniendo prioridad. | 100% |

Esta sección también tiene **Custom chat width** (ancho de chat personalizado), **Always show swipe controls**, **Simplify Roleplay effects** (Simplificar los efectos de Roleplay: elimina las transparencias y las sombras que ralentizan el dibujo para que la navegación siga siendo fluida), **Show reasoning in messages** (Mostrar el razonamiento en los mensajes), **Keep reasoning expanded** (Mantener el razonamiento expandido), **Cycle narrator avatars** (Avatares rotativos del Narrator) y **Color narrator avatar borders** (Bordes del avatar del narrador: usa el color de nombre de cada personaje, o el primer color de un degradado). **Auto-play paragraphs** (reproducir los párrafos automáticamente) con el ajuste **Paragraph delay** (pausa entre párrafos), **Dialogue portrait scale** (escala de los retratos de diálogo) y **Full-body sprite scale** (escala de los sprites de cuerpo entero) solo funcionan con **Visual novel display** activado.

## Botón Game

En **Game presentation** (presentación de Game), **Portraits and sprites** (Arte de novela visual de Game) tiene dos controles deslizantes: **Dialogue portrait scale** (de 75% a 175%, predeterminado 100%) y **Full-body sprite scale** (de 75% a 275%, predeterminado 135%).

**Dialogue display** (Visualización del diálogo de Game) elige cómo se comporta el cuadro de diálogo.

- **Classic dialogue box** (el predeterminado) muestra un segmento activo. Las líneas más antiguas están en el botón **Logs**.
- **History above dialogue box** muestra los segmentos anteriores encima del cuadro, y toda la sesión se mantiene desplazable ahí.

**Game text effects** (efectos de texto del juego, activado de forma predeterminada) anima las palabras dramáticas, el énfasis en MAYÚSCULAS, los apartes entre paréntesis y las etiquetas de efectos de texto. Desactívalo para ver el texto sin efectos.

## Configuraciones que se quedan en este dispositivo

La mayoría de las configuraciones de Appearance se sincronizan con tus otros dispositivos. **Display size**, **Chat font size**, **Roleplay avatars**, **Message avatar scale**, **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color**, **Marinara mouse pointer** y **Simplify Roleplay effects** no. Se guardan en el navegador que usas. Consulta [Resumen de configuración](../settings/settings-overview.md) para ver qué se sincroniza.

## Guías relacionadas

- [Fuentes personalizadas y Google Fonts](fonts.md)
- [Fondos del chat](chat-backgrounds.md)
- [Temas de CSS personalizado (Theme library)](custom-css-themes.md)
- [Guía de temas con CSS de tarjeta](card-css-theming.md)
- [Resumen de configuración](../settings/settings-overview.md)
