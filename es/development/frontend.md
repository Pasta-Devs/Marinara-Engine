# Arquitectura del frontend (para desarrolladores)

Este es material para desarrolladores, no una guía para el usuario final. Explica cómo está construido el cliente de Marinara Engine. Cubre la estructura de la app en React, los stores de Zustand, los hooks de React Query, los componentes principales y el mapa de la API del servidor. Si solo quieres usar la app, empieza mejor por las guías de usuario.

## Panorama general

Marinara Engine es una aplicación de chat con IA que tiene los modos Conversation, Roleplay y Game. El cliente es una app de una sola página (single-page app) hecha con React 19, servida por Vite, con estilos en Tailwind CSS v4, y empaquetada como Progressive Web App (PWA, una app web que se puede instalar como si fuera nativa).

El cliente vive en `packages/client`. Se comunica con un servidor de API en Fastify (`packages/server`) mediante REST y Server-Sent Events (SSE). Los contratos de datos compartidos (tipos, esquemas de Zod, constantes) viven en `packages/shared` y los importan ambos lados.

## Arquitectura de la aplicación

### Diseño de la estructura principal

`components/layout/AppShell.tsx` distribuye la barra superior, el panel central y una barra lateral. La barra lateral muestra Chats o un panel, nunca ambos. Se acopla a la derecha de forma predeterminada, o a la izquierda cuando `sidebarSide` es `"left"`:

```
+-----------------------------------+----------------+
|  Center                           |  Sidebar       |
|                                   |                |
|  Chat area or Editor              |  Chats         |
|  (lazy-loaded)                    |  (chat list,   |
|                                   |  folders,      |
|  ChatConversationSurface          |  mode tabs)    |
|  ChatRoleplaySurface              |                |
|  GameSurface                      |  or a panel:   |
|  CardEditorScreen                 |  Characters    |
|  LorebookEditor                   |  Personas      |
|  PresetEditor                     |  Lorebooks     |
|  ...other editors                 |  Presets, ...  |
+-----------------------------------+----------------+
```

- Barra lateral (`[data-component="SidebarSlot"]` en `AppShell.tsx`): un único espacio en escritorio. Dentro de su contenedor deslizante (`SidebarSlotPanel`) hay dos capas superpuestas. `ChatSidebarPanel` renderiza `components/layout/ChatSidebar.tsx`, la lista de chats con carpetas y las pestañas de modo (Conversation, Roleplay, Game). Siempre está montado en escritorio, porque los recuentos de mensajes sin leer y las burbujas de notificación se cargan desde él. `RightPanelDesktop` renderiza `components/layout/RightPanel.tsx` y se monta la primera vez que se abre un panel. La capa oculta es `invisible`, `inert` y `aria-hidden`. El cambio entre Chats y un panel es instantáneo, y la barra lateral se desliza al abrirse o cerrarse.
- Ancho: un separador en el borde interior de la barra lateral (aria-label "Resize sidebar") establece el ancho compartido, desde `SHARED_SIDEBAR_WIDTH_MIN` (280) hasta `SHARED_SIDEBAR_WIDTH_MAX` (480). Léelo con `selectSharedSidebarWidth`; el store mantiene iguales `sidebarWidth` y `rightPanelWidth`.
- Lado: con `sidebarSide: "left"`, el espacio recibe el CSS `order: -1`. Conserva su posición en el árbol de React, así que cambiar de lado nunca vuelve a montar un panel. `--mari-chat-ui-inset-left` / `--mari-chat-ui-inset-right`, el desplazamiento del Tracker Panel acoplado y los márgenes interiores de las ventanas `Modal` no modales siguen el lado elegido.
- Teléfonos y tabletas: cuando `isMobileShellViewport()` es verdadero (`MOBILE_SHELL_MEDIA_QUERY`, o una ventana demasiado estrecha para el diseño acoplado), la barra lateral es una hoja a pantalla completa que aparece desde la derecha, renderizada como `ChatSidebarPanel` o `RightPanelMobile`. Ahí `sidebarSide` solo afecta a la barra superior, cuya orientación invierte.
- Panel central: o la superficie del chat activo, o un editor de página completa (personaje, lorebook, preset, etc.). Los editores reemplazan el área de chat. En una computadora, un editor de sección también puede flotar en su propia ventana sobre el chat (`components/layout/EditorFloatHost.tsx`).
- Paneles (`components/layout/RightPanel.tsx`): dirige `rightPanel` a un componente de panel y mantiene montados los paneles visitados. Consulta [Sistema de paneles](#panel-system-componentspanels).
- Barra superior (`components/layout/TopBar.tsx`): Inicio y la información del chat en un lado. En el lado de la barra lateral, `[data-tour="panel-buttons"]` contiene primero el botón Chats (`[data-tour="sidebar-toggle"]`) y después un botón para cada panel. Con `sidebarSide: "left"`, la barra se invierte en todos los dispositivos (`flex-row-reverse`): los botones de paneles, o **More** (Más) y su menú, quedan a la izquierda e Inicio en el extremo derecho. Chats permanece junto a los botones de paneles en todos los dispositivos, y en un teléfono en vertical, Chats y los botones de paneles pasan al menú **More**. Inicio no tiene pestaña en la tira de pestañas del navegador de Inicio: el botón Inicio de la barra superior vuelve a la página principal de Inicio desde cualquier pestaña, y el logo de pasta de la tira se desplaza para quedar centrado debajo de él.

### Navegación

La navegación está dirigida por el estado. No hay un router de URL. El store de Zustand `stores/ui.store.ts` controla qué se renderiza:

| Destino de navegación   | Campo del store      | Función que lo activa                             |
| ---------------------- | -------------------- | ------------------------------------------------- |
| Abrir editor de personaje  | `characterDetailId`  | `openCharacterDetail(id)`                          |
| Abrir editor de lorebook   | `lorebookDetailId`   | `openLorebookDetail(id)`                           |
| Abrir editor de preset     | `presetDetailId`     | `openPresetDetail(id)`                             |
| Abrir editor de conexión | `connectionDetailId` | `openConnectionDetail(id)`                         |
| Abrir editor de agente      | `agentDetailId`      | `openAgentDetail(agentType)`                        |
| Abrir editor de persona    | `personaDetailId`    | `openPersonaDetail(id)`                            |
| Mostrar un panel           | `rightPanel`         | `openRightPanel(name)` / `toggleRightPanel(name)` |
| Mostrar Chats             | `sidebarOpen`        | `toggleSidebar()` / `setSidebarOpen(open)`        |
| Abrir ventana modal           | `modal`              | `openModal(type, props?)`                          |

Chats y los paneles comparten la barra lateral, así que son mutuamente excluyentes en todos los tamaños de pantalla. `openRightPanel` y `toggleRightPanel` cierran Chats, y `toggleSidebar` y `setSidebarOpen(true)` cierran el panel. `setSidebarOpen(false)` deja intacto un panel abierto. En una computadora, Chats o un panel que el usuario puso a flotar abre y cierra su propia ventana (`panelFloats`, `panelFloatOpen`), y la barra lateral conserva lo que muestra. `selectSidebarShown` es falso mientras hay un panel abierto, así que un par de valores desactualizado con ambos indicadores verdaderos muestra el panel, y el estado persistido convierte un par así guardado en solo el panel.

### División del código

Los editores principales y los componentes pesados se cargan de forma diferida (lazy-loaded) en `AppShell.tsx` con `React.lazy()`, o con `preloadedLazy` de `lib/preloaded-lazy.tsx` cuando el código puede cargarse antes, más `Suspense`. Así el paquete inicial se mantiene pequeño (mira el presupuesto de paquete más abajo).

## Gestión del estado

### Stores de Zustand (estado del cliente)

El cliente usa un conjunto de stores de Zustand en `packages/client/src/stores/` para el estado de la interfaz y el estado en tiempo de ejecución. `ui.store.ts` es el store persistido; `modal-sizes.store.ts` solo guarda los tamaños de los diálogos redimensionables, bajo su propia clave de almacenamiento, para que un cambio de tamaño nunca reescriba la instantánea de la interfaz. Los demás guardan el estado en tiempo de ejecución de los chats, los agentes, los juegos, el runtime del modelo local, la traducción, los diálogos y el backfill. Algunos también guardan un valor propio en localStorage, como los borradores de mensajes (`chat.store.ts`) y las imágenes fijadas (`gallery.store.ts`).

Los archivos de store actuales son: `agent.store.ts`, `backfill.store.ts`, `chat-tools-menu.store.ts`, `chat.store.ts`, `combat-screen.store.ts`, `conversation-games.store.ts`, `dialog.store.ts`, `encounter.store.ts`, `floating-window.store.ts`, `gallery.store.ts`, `game-asset.store.ts`, `game-mode.store.ts`, `game-state.store.ts`, `greeting-filter.store.ts`, `impersonate-draft.store.ts`, `modal-sizes.store.ts`, `provider-permission.store.ts`, `roleplay-sheet.store.ts`, `sidecar.store.ts`, `translation.store.ts` y `ui.store.ts`. Los stores de los juegos de mesa se trasladaron a sus paquetes descargables; `conversation-games.store.ts` solo controla el selector y la configuración de los juegos de Conversation. `combat-screen.store.ts` controla qué pantalla de combate se muestra y en qué ronda está. Así la barra superior muestra los controles de combate solo mientras esa pantalla está abierta. `roleplay-sheet.store.ts` registra de qué miembro es la ficha de reglas abierta en un chat de Roleplay. `impersonate-draft.store.ts` guarda el borrador de cada chat que Impersonate escribe en el cuadro de mensaje antes de que el usuario lo envíe. `greeting-filter.store.ts` guarda el filtro de etiquetas de un saludo que todavía se está eligiendo. `provider-permission.store.ts` guarda el proveedor de IA por el que pregunta la hoja de permisos de la app del teléfono.

#### `ui.store.ts`: ajustes y elementos de interfaz

El store persistido (en localStorage mediante el middleware `persist` de Zustand); todos los ajustes que se persisten van aquí, salvo los tamaños de los diálogos (`modal-sizes.store.ts`). Contiene:

- Tema: `visualTheme` ("default" o "sillytavern"), el valor de `data-theme` (dark o light), y los colores personalizados que lo sobreescriben.
- Apariencia: `fontSize`, `chatFontSize`, `fontFamily`, fuentes personalizadas y estilo del cursor.
- Visualización del chat: `boldDialogue`, `showTimestamps`, `showModelName` y `messagesPerPage`.
- Estilo del texto: color del texto del chat, opacidad del fondo del mensaje en Roleplay y contorno del texto.
- Streaming: `enableStreaming` y `streamingSpeed`.
- Tema de Conversation: colores del degradado para las burbujas de mensaje.
- Sonido: `convoNotificationSound` y `rpNotificationSound`.
- Comportamiento: `confirmBeforeDelete`, `enterToSendRP`, `enterToSendConvo`, `weatherEffects` y `guideGenerations`.
- Navegación: `rightPanel`, `rightPanelOpen`, `sidebarOpen`, `settingsTab`, todos los campos `*DetailId` y `modal`.
- Diseño de la barra lateral: `sidebarSide` (`"right"` o `"left"`, con `"right"` como valor predeterminado, sincronizado entre dispositivos y restablecido a `"right"` por `resetAppearanceSettings`), y `sidebarWidth` / `rightPanelWidth` (se mantienen iguales; léelos con `selectSharedSidebarWidth`).

Los temas personalizados sincronizados no se guardan en `ui.store.ts`. Se obtienen del servidor mediante React Query y se reflejan en todos los dispositivos conectados a la misma instancia de Marinara.

#### `chat.store.ts`: runtime del chat

Sigue la sesión de chat activa. En localStorage solo se guardan el chat activo, los borradores y los movimientos elegidos en el mapa:

- `activeChatId`: qué chat se muestra.
- `isStreaming`, `streamingChatId`, `streamBuffer` / `streamBuffers`: generación en curso.
- `inputDrafts`: mensajes en borrador por chat.
- `perChatTyping`: estado del indicador de escritura.
- `unreadCounts`, `chatNotifications`: insignias de notificación.
- `abortControllers`: cancelan las generaciones en curso.

Los mensajes no están en este store: residen en la caché de React Query (`useChatMessages`). El valor actual de la entrada es una instantánea a nivel de módulo en `chat.store.ts` con sus propios accesores, no un campo del store, así que escribir no vuelve a renderizar los suscriptores del store.

#### `agent.store.ts`: ejecución de agentes

Sigue el estado de la canalización de agentes durante y después de la generación:

- `activeAgents`: los agentes que se están ejecutando.
- `thoughtBubbles`: el razonamiento del agente mostrado en tiempo real.
- `echoMessages`: la cámara de eco (chat simulado de espectadores).
- `cyoaChoices`: la interfaz de elección ramificada.
- `lastResults`, `taskProgress`: el resultado más reciente por agente y las entradas de progreso en tiempo real.
- `failedAgentTypes`, `failedAgentFailures`: agentes que dieron error (para la interfaz de reintento).

#### `game-state.store.ts`: acompañante de RPG

Guarda el contexto de escena y del mundo para el modo Roleplay:

- `current` (GameState): fecha, hora, ubicación, clima, personajes presentes, eventos, estadísticas del jugador, misiones e inventario.
- `isVisible`, `expandedSections`: estado de visualización del HUD (barra de estado en pantalla).

#### `encounter.store.ts`: sistema de combate

Estado de combate por turnos:

- `active`: si hay un encuentro en curso.
- `party`, `enemies`: los combatientes con HP, ataques y estados.
- `environment`: detalles del escenario de combate.
- `playerActions`, `encounterLog`: la cola de acciones y el historial.
- `combatResult`: victoria, derrota, huida o interrumpido.

#### `gallery.store.ts`: superposiciones de imágenes

- `pinnedImages`: imágenes y videos fijados al área de chat como superposiciones, guardados en localStorage.

### React Query (datos del servidor)

Todos los datos del servidor se obtienen y se almacenan en caché mediante TanStack React Query, configurado en `lib/query-client.ts`:

- Tiempo de obsolescencia: 30 segundos (predeterminado global).
- Reintento: 1 intento.
- Volver a obtener al enfocar: desactivado.
- Caché: solo en memoria (sin persistencia).

Cada entidad tiene un archivo de hook dedicado que exporta hooks de consulta y de mutación.

## Referencia de hooks

Todos los hooks viven en `src/hooks/` y siguen el patrón `use-{entity}.ts`. Las tablas de abajo solo recogen los hooks principales. La lista completa está en `packages/client/src/hooks/`.

### Hooks de chat (`use-chats.ts`)

| Hook                               | Tipo           | Descripción                                  |
| ---------------------------------- | -------------- | -------------------------------------------- |
| `useChats()`                       | Query          | Todos los chats                              |
| `useChat(id)`                      | Query          | Un solo chat por ID                          |
| `useChatMessages(chatId, pageSize)` | Infinite Query | Mensajes paginados de un chat                |
| `useChatGroup(groupId)`            | Query          | Grupo de chats                               |
| `useCreateChat()`                  | Mutation       | Crear un chat nuevo                          |
| `useDeleteChat()`                  | Mutation       | Eliminar un chat                             |
| `useUpdateChatMetadata()`          | Mutation       | Actualizar metadatos del chat (agentes, sprites y más) |
| `useBranchChat()`                  | Mutation       | Ramificar un chat desde un mensaje concreto  |
| `useUpdateMessage()`               | Mutation       | Editar el contenido de un mensaje (actualización optimista) |
| `useDeleteMessage()`               | Mutation       | Eliminar un solo mensaje                     |
| `useDeleteMessages()`              | Mutation       | Eliminar varios mensajes                     |
| `useSetActiveSwipe()`              | Mutation       | Cambiar a otro swipe (respuesta alternativa) de la generación |
| `usePeekPrompt()`                  | Mutation       | Ver una vista previa del prompt ensamblado (las instrucciones enviadas a la IA) |
| `useClearAllData()`                | Mutation       | Eliminar todo (destructivo)                  |

### Hooks de personaje (`use-characters.ts`)

| Hook                   | Tipo     | Descripción                            |
| ---------------------- | -------- | -------------------------------------- |
| `useCharacters()`      | Query    | Todos los personajes                   |
| `useCharacter(id)`     | Query    | Un solo personaje con los datos de la tarjeta ya parseados |
| `useCreateCharacter()` | Mutation | Crear personaje                        |
| `useUpdateCharacter()` | Mutation | Actualizar los datos de la tarjeta de personaje |
| `useDeleteCharacter()` | Mutation | Eliminar personaje                     |
| `useUploadAvatar()`    | Mutation | Subir imagen de avatar                 |
| `usePersonas()`        | Query    | Todas las personas                     |
| `usePersona(id)`       | Query    | Una sola persona                       |
| `useCreatePersona()`   | Mutation | Crear persona                          |
| `useUpdatePersona()`   | Mutation | Actualizar persona                     |
| `useDeletePersona()`   | Mutation | Eliminar persona                       |
| `useCharacterGroups()` | Query    | Grupos de personajes                   |
| `usePersonaGroups()`   | Query    | Grupos de personas                     |

### Hooks de preset (`use-presets.ts`)

| Hook                           | Tipo     | Descripción                                                 |
| ------------------------------ | -------- | ---------------------------------------------------------- |
| `usePresets()`                 | Query    | Todos los presets (ajustes guardados)                      |
| `usePresetFull(id)` | Query | Un preset con sus secciones, grupos y variables |
| `useDefaultPreset()`           | Query    | El preset predeterminado                                   |
| `useUpdatePreset()`            | Mutation | Actualizar preset                                          |
| `useDeletePreset()`            | Mutation | Eliminar preset                                            |
| `useDuplicatePreset()` | Mutation | Duplicar un preset |
| `useSetDefaultPreset()` | Mutation | Establecer un preset como predeterminado |
| `useCreateSection()` | Mutation | Crear una sección de prompt (los hooks para actualizar, borrar y reordenar están junto a este) |
| `useCreateGroup()` | Mutation | Crear un grupo de secciones (los hooks para actualizar y borrar están junto a este) |
| `useCreateVariable()` | Mutation | Crear una variable de preset, antes llamada bloque de elección (los hooks para actualizar, borrar y reordenar están junto a este) |

### Hooks de agente (`use-agents.ts`)

| Hook                 | Tipo     | Descripción                     |
| -------------------- | -------- | ------------------------------- |
| `useAgentConfigs()`  | Query    | Todas las configuraciones de agentes |
| `useCreateAgent()`   | Mutation | Crear agente personalizado      |
| `useUpdateAgent()`   | Mutation | Actualizar configuración del agente |
| `useDeleteAgent()`   | Mutation | Eliminar agente                 |

### Hook de generación (`use-generate.ts`)

El hook más complejo. Devuelve `{ generate, retryAgents }`.

`generate(params)` toma un solo objeto de opciones con campos como `chatId`, `connectionId`, `userMessage`, `regenerateMessageId`, `continueMessageId`, `impersonate` y `attachments`. Devuelve `false` si ya hay una generación en curso para ese chat. El flujo es:

1. Establecer el estado de streaming en `chat.store.ts`.
2. Enviar la solicitud de generación a `/api/generate`.
3. Parsear los eventos SSE como `token`, `agent_start`, `agent_result`, `agent_error`, `thinking`, `tool_call`, `game_state`, `game_state_patch`, `text_rewrite`, `scene_created`, `done` y `error`.
4. Actualizar la caché de React Query con los mensajes nuevos.
5. Poblar el store de agentes con globos de pensamiento e información de depuración.
6. Manejar los errores con notificaciones tipo toast.

### Otros hooks

La carpeta `src/hooks/` también contiene muchos hooks específicos de cada función. Una muestra representativa:

| Archivo                        | Propósito                                 |
| ------------------------------ | ----------------------------------------- |
| `use-connections.ts`           | CRUD de conexiones de API más prueba      |
| `use-lorebooks.ts`             | CRUD de lorebook y entradas               |
| `use-scene.ts`                 | Planificación, creación y conclusión de escenas |
| `use-encounter.ts`             | Inicio, acción y resumen de encuentros de combate |
| `use-autonomous-messaging.ts`  | Sondeo y programación de mensajes autónomos |
| `use-idle-detection.ts`        | Detector de inactividad de 10 minutos     |
| `use-background-autonomous.ts` | Sondeo en segundo plano para chats inactivos |
| `use-translate.ts`             | Traducción de texto                       |
| `use-apply-regex.ts`           | Ejecución de scripts de regex en los mensajes |
| `use-custom-tools.ts` | CRUD de herramientas personalizadas, reordenamiento y activación o desactivación en bloque |
| `use-knowledge-sources.ts`     | Gestión de fuentes de conocimiento        |
| `use-gallery.ts`               | Imágenes de la galería del chat           |
| `use-chat-folders.ts`          | CRUD de carpetas de chat más reordenamiento |
| `use-regex-scripts.ts` | CRUD de scripts de regex, reordenación y cambios en bloque del estado |
| `use-haptic.ts`                | Conexión y comandos de dispositivos hápticos |

## Guía de componentes

### Sistema de chat (`components/chat/`)

El sistema de chat es el área de funciones más grande. `ChatArea.tsx` carga de forma diferida tres superficies de renderizado: Conversation, Roleplay y Game Mode.

#### Modo Conversation (`ChatConversationSurface.tsx`)

Chat tipo mensajería. El estilo de mensajes clásico, el predeterminado, muestra todos los mensajes a la izquierda con su avatar. El estilo de burbujas pone los mensajes del usuario a la derecha y los del asistente a la izquierda. Funciones:

- Paginación por desplazamiento infinito (carga mensajes más antiguos cuando desplazas hacia arriba).
- Acciones por mensaje: editar, copiar, regenerar, eliminar, ramificar, ver el prompt.
- Compatibilidad con adjuntos (imágenes y archivos).
- Selectores de emoji y GIF.
- Comandos slash.
- Sonidos de notificación con mensajes nuevos.
- Persistencia de borradores por chat.

#### Modo Roleplay (`ChatRoleplaySurface.tsx`)

Una interfaz oscura e inmersiva con temática de RPG. Tiene todas las funciones de Conversation más:

- Sprites (imágenes del personaje) de los personajes, con cambios de expresión dirigidos por el agente de expresión.
- El HUD de Roleplay que muestra el estado del juego (hora, ubicación, clima, personajes presentes).
- Efectos de clima (superposiciones de partículas que coinciden con el clima de la escena).
- El panel de la cámara de eco (reacciones simuladas de espectadores).
- Encuentros de combate con un sistema de acciones por turnos.
- Un panel de World Info que muestra las entradas de lorebook activas.
- Un sistema de escenas para mini-roleplays ramificados.
- Imágenes de fondo con transiciones por fundido cruzado.

#### Game Mode (`GameSurface.tsx`)

La superficie del Game Master (director del juego) con IA. Vive fuera de la carpeta del chat, en `components/game/GameSurface.tsx`. `ChatArea.tsx` la renderiza cuando el modo del chat es `game`. Lee los stores de juego dedicados (`game-mode.store.ts`, `game-asset.store.ts`, `game-state.store.ts`). Dirige las sesiones, las tiradas de dados, las pruebas de habilidad, los mapas y los storyboards de turno (secuencias de viñetas) mediante los hooks de `use-game.ts` y `use-game-storyboards.ts`.

#### Componentes clave

- `ChatArea.tsx`: el orquestador central. Obtiene todos los datos (mensajes, personajes, personas), construye el mapa de personajes, determina el modo del chat y renderiza la superficie correcta.
- `ChatMessage.tsx`: renderiza un solo mensaje con Markdown, navegación de swipes, edición y menús de acción. Usa un subcomponente `EditTextarea` no controlado para evitar re-renderizados durante la edición.
- `ChatInput.tsx`: la entrada del usuario con autoajuste de tamaño, persistencia de borradores, autocompletado de comandos slash, manejo de adjuntos e inserción de emoji o GIF.

### Componentes de editor

Cada tipo de recurso tiene un editor de página completa que reemplaza el área de chat:

| Editor            | Archivo                                       | Gestiona                                                                        |
| ----------------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| Card Editor       | `components/cards/CardEditorScreen.tsx`       | Tarjetas de personaje y persona: campos, avatar, imágenes, estadísticas, versiones, metadatos |
| Lorebook Editor   | `components/lorebooks/LorebookEditor.tsx`     | Metadatos del lorebook y entradas con claves, reglas de activación, ajustes de inyección |
| Preset Editor     | `components/presets/PresetEditor.tsx`         | Secciones de prompt, grupos, marcadores, parámetros de generación, bloques de elección |
| Connection Editor | `components/connections/ConnectionEditor.tsx` | Proveedor de API, URL base, modelo, ventana de contexto, indicadores            |
| Agent Editor      | `components/agents/AgentEditor.tsx`           | Plantilla de prompt del agente, fase, conexión, herramientas, ajustes           |

**Un editor de tarjetas para personajes y personas.** `AppShell` monta `CardEditorScreen` con una `library` (`character` o `persona`) y el id de la tarjeta, con la clave `${library}:${id}`, para que abrir otra tarjeta monte una pantalla nueva. La pantalla es la parte que comparten ambas bibliotecas: la única lectura de la tarjeta (`useCharacter`), la sesión del borrador (`useCardEditorSession`), el bloqueo de escritura (`useCardWriteLock`), el estado de cambios sin guardar y la advertencia al salir de la página, el guardado al salir, el estado del guardado y la revisión de campos de Prof. Mari. Lo que una biblioteca hace de manera distinta (sus reglas de guardado, avatar, eliminación, menú, ventanas modales y las secciones que muestra) viene de su hook de acciones de tarjeta, `characters/use-character-card-actions.tsx` o `personas/use-persona-card-actions.tsx`, mediante el contrato de `cards/card-editor-actions.ts`. La pantalla llama a ambos hooks en cada renderizado, y el de la biblioteca que no está abierta recibe `id: null` y queda inactivo. Las secciones en sí son componentes compartidos `components/cards/Card*Section.tsx` que reciben `library` y `cardId` como props. Una regla que deba cumplirse para ambas bibliotecas va en la pantalla o en una sección compartida, no en un solo hook.

### Sistema de ventanas modales (`components/modals/`)

Las ventanas modales las renderiza `components/layout/ModalRenderer.tsx`. Lee `ui.store.modal` y renderiza el componente que coincide dentro de `Suspense`. Los componentes de ventana modal viven bajo `components/modals/`.

Los tipos de ventana modal actuales incluyen (esta lista es ilustrativa, no exhaustiva):

| Tipo                       | Componente                    | Propósito                                  |
| -------------------------- | ----------------------------- | ------------------------------------------ |
| `create-character`         | `CreateCharacterModal`        | Creación rápida de personaje (nombre y avatar) |
| `create-connection`        | `CreateConnectionModal`       | Creación rápida de conexión                |
| `create-persona`           | `CreatePersonaModal`          | Creación rápida de persona                 |
| `create-lorebook`          | `CreateLorebookModal`         | Creación rápida de lorebook                |
| `create-preset`            | `CreatePresetModal`           | Creación rápida de preset                  |
| `import-character`         | `ImportCharacterModal`        | Importar JSON, PNG, CharX, Marinara o ZIP        |
| `import-connection`        | `ImportConnectionModal`       | Importar un paquete de conexión            |
| `import-lorebook`          | `ImportLorebookModal`         | Importar desde archivo                     |
| `import-preset`            | `ImportPresetModal`           | Importar desde archivo                     |
| `import-persona`           | `ImportPersonaModal`          | Importar desde archivo                     |
| `character-card-update`    | `CharacterCardUpdateModal`    | Revisión de la evolución de tarjeta propuesta por un agente |
| `agent-write-approval`     | `AgentWriteApprovalModal`     | Consentimiento y revisión de escritura del agente |
| `docs-viewer`              | `DocsViewerModal`             | Explorador de documentación dentro de la app |
| `st-bulk-import`           | `STBulkImportModal`           | Importación masiva desde datos de SillyTavern |
| `about-me-viewer`          | `AboutMeViewerModal`          | Ver un About Me del modo Conversation      |
| `scene-prompt-preferences` | `ScenePromptPreferencesModal` | Ajustes de preferencia del prompt de escena |

Patrón de las ventanas modales: todas aceptan `{ open, onClose }`, envuelven el contenido en el componente base `Modal`, usan mutaciones para las llamadas a la API y muestran el estado de carga desde `mutation.isPending`.

<a id="panel-system-componentspanels"></a>

### Sistema de paneles (`components/panels/`)

Los paneles se abren en la barra lateral en lugar de Chats y muestran listas de recursos con búsqueda, orden y filtrado. Al hacer clic en un recurso se abre su editor de página completa en el panel central.

Los paneles se registran en dos lugares:

1. `PANEL_CONFIG` (en `panel-config.tsx`): título, icono, color del degradado y texto de ayuda.
2. `RIGHT_PANELS` (en `right-panel-panels.ts`): el mapa de componentes.

Los paneles conservan su estado mediante un Set `mountedPanels` guardado en un `useState` dentro de `RightPanel`. Registra los paneles que ya se han visitado. Una vez montado, un panel se queda en el DOM (oculto con `display: none` o `aria-hidden`) para conservar su estado. El Set pertenece a un montaje de `RightPanel`, así que, al volver a montarlo, por ejemplo cuando la hoja del teléfono se abre de nuevo, empieza solo con el panel actual. Un panel que puede flotar (`FLOAT_PANEL_IDS` en `ui.store.ts`) conserva su estado también en ese caso: `PanelHome.tsx` lo renderiza una sola vez, y solo su nodo del DOM pasa de la barra lateral a su ventana y viceversa.

### Primitivas de interfaz (`components/ui/`)

| Componente         | Descripción                                                            |
| ------------------ | --------------------------------------------------------------------- |
| `Modal`            | Ventana modal base con clic en el fondo, tecla escape, animaciones de entrada y salida. `resizeKey` la hace redimensionable en una computadora (bordes y esquinas, se mantiene centrada) y recuerda su tamaño por clave en su propio store, `modal-sizes.store.ts` |
| `ColorPicker`      | Selector de color sólido o degradado con muestras predeterminadas     |
| `ExpandedTextarea` | Superposición de portal a pantalla completa para editar bloques de texto grandes |
| `EmojiPicker`      | Panel emergente de emoji con búsqueda (renderizado como portal)       |
| `GifPicker`        | Búsqueda de GIF mediante la API de Giphy                              |
| `HelpTooltip`      | Icono que al pasar el cursor muestra un tooltip (texto de ayuda) posicionado como portal |
| `LibraryToolbar` | Barra de herramientas compartida por todos los paneles de biblioteca (ver abajo) |
| `EditorHeader` | El encabezado que comparten los editores de página completa (ver abajo) |

Todos los componentes de interfaz usan props controladas (value más onChange) y renderizado como portal para las superposiciones.

**Los paneles de biblioteca usan `LibraryToolbar`.** Los paneles de personajes, personas, lorebooks, agentes y conexiones y las pestañas del panel de Presets muestran sus controles superiores con este componente: una fila opcional de biblioteca (un botón de ancho completo o el par Download y Open Library), **Add** (Agregar) junto a **Import** (Importar) o **Import / Export** (Importar / Exportar), búsqueda con el menú de orden compartido y un menú `⋯` (Seleccionar y `moreActions`), New Folder y, por último, los filtros de panel como `children`. Las filas son props con tipos, por lo que cada panel nuevo recibe el mismo marcado. Añade una prop aquí si hace falta.

`LibraryToolbar.tsx` también exporta `SegmentedButtons`, un botón largo `.mari-chrome-segmented` dividido por `|`. Renderiza el par Descargar / Abrir biblioteca y las pestañas **Prompts** / **Regexes** / **Tools** / **Profiles** (Prompts / Regexes / Herramientas / Perfiles) del panel Presets, para que la fila superior de todos los paneles tenga la misma altura. También dibuja las pestañas del panel de conexiones. Al pasar `groupLabel`, la fila se convierte en un `role="group"`, y `pressed` establece el `aria-pressed` de cada botón. Con `mode="tabs"`, la fila es un `role="tablist"` con teclas de flecha, y `pressed` establece `aria-selected`. `.mari-chrome-segmented` tiene `flex-shrink: 0`, así que el contenedor flex con desplazamiento y altura fija del propio panel (como en Characters) no puede comprimir la fila.

**Los editores de página completa usan `EditorHeader`.** Dibuja Back, el recuadro del icono, el nombre, las acciones y Close, en uno de dos diseños. Un editor con secciones usa `EditorShell` (`EditorShell.tsx`), que pasa `shell` al encabezado y muestra la lista de secciones en un panel lateral, o en un cajón en los editores estrechos. Fuera de un shell, las acciones tienen su propia fila en los teléfonos. En los teléfonos, Save solo muestra su icono. El nombre, el contenido del recuadro y los botones son slots, así que cada editor conserva su propio campo de nombre y sus propios controles. Crea los botones del encabezado con `EditorSaveButton` y `EditorHeaderAction`: su etiqueta es siempre tanto la descripción emergente como el nombre accesible. Añade un slot o una parte allí en lugar de crear un encabezado a mano en un editor.

### Qué elemento compartido usar

Usa estos antes de escribir un control o un auxiliar propio: una copia privada no recibe las correcciones que se hacen en el compartido. Las rutas están bajo `packages/client/src/`.

| Para | Usa | Desde |
| --- | --- | --- |
| Un cuadro de diálogo, o un panel inferior en los teléfonos | `Modal`, con `footer` para sus botones | `components/ui/Modal.tsx` |
| Confirmar, pedir un valor, avisar o una elección breve | `showConfirmDialog`, `showPromptDialog`, `showAlertDialog`, `showChoiceDialog` | `lib/app-dialogs.ts` |
| Un menú o un panel pequeño junto a un botón o un campo | `Popover`, con `MenuItems` para las filas de menú | `components/ui/Popover.tsx` |
| Escape, los clics fuera y Atrás para una capa | `useDismiss` | `hooks/use-dismiss.ts` |
| Un valor de una lista fija | `Select` (consulta [Selectores y menús desplegables](#pickers-and-dropdowns)) | `components/ui/Select.tsx` |
| Un cuadro de búsqueda | `SearchInput` | `components/ui/SearchInput.tsx` |
| Un panel de campos con título en un editor | `FieldGroup` | `components/ui/FieldGroup.tsx` |
| Una elección entre pocas opciones, como una fila de botones | `AgentSettingsSegmentedControl` (`variant="joined"` para una sola fila con borde) | `components/chat/AgentSettingsControls.tsx` |
| Una lista lateral vacía | `EmptyState` | `components/ui/EmptyState.tsx` |
| La fila de encabezado de una carpeta de la biblioteca | `LibraryFolderHeader` | `components/ui/LibraryFolderHeader.tsx` |
| Un campo numérico | `DraftNumberInput`: conserva el texto escrito y lo aplica al salir del campo o al pulsar Enter | `components/ui/DraftNumberInput.tsx` |
| Un indicador de carga | `Spinner` | `components/ui/Spinner.tsx` |
| Un botón de la barra lateral, de un panel o de la barra de herramientas | `Button`, o `IconButton` para un icono solo, con `variant` (`primary`, `danger`, `card`, `chip`) y `size` (`compact`, `small`, `icon`) | `components/ui/Button.tsx` |
| Un campo de texto en la misma interfaz | `Input` (`compact` para la altura pequeña) y `Textarea` | `components/ui/Input.tsx` |
| Botones del pie de un `Modal` o de un panel del teléfono | `SHEET_BUTTON_PRIMARY`, `SHEET_BUTTON_SECONDARY`, `SHEET_BUTTON_DESTRUCTIVE`, `SHEET_BUTTON_QUIET` | `components/ui/neutral-surface-styles.ts` |
| Un toast para una acción fallida | `toastError(error, fallback)` | `lib/error-text.ts` |
| Una consulta de medios en un componente | `useMatchMedia`, con una consulta con nombre como `PHONE_LAYOUT_QUERY` | `hooks/use-match-media.ts` |
| Leer un archivo elegido o arrastrado | `readBlobAsDataUrl` | `lib/read-file.ts` |

Antes de eliminar, pide confirmación con `showConfirmDialog({ ..., tone: "destructive" })`, nunca con el `confirm()` del navegador.

## Cliente de API (`lib/api-client.ts`)

Toda la comunicación con el servidor usa el objeto `api`:

```typescript
import { api, ApiError } from "@/lib/api-client";
```

| Método                         | Firma               | Descripción                           |
| ------------------------------ | ------------------- | ------------------------------------- |
| `api.get<T>(path)`             | `GET /api{path}`    | Obtener JSON                          |
| `api.post<T>(path, body)`      | `POST /api{path}`   | Enviar JSON, recibir JSON             |
| `api.put<T>(path, body)`       | `PUT /api{path}`    | Actualización completa                |
| `api.patch<T>(path, body)`     | `PATCH /api{path}`  | Actualización parcial                 |
| `api.delete(path)`             | `DELETE /api{path}` | Eliminar recurso                      |
| `api.upload(path, FormData)`   | `POST /api{path}`   | Subida de archivo multiparte          |
| `api.download(path, filename)` | `GET /api{path}`    | Descarga más ventana de guardar como  |
| `api.streamEvents(path, body)` | `POST /api{path}`   | Generador asíncrono SSE (todos los tipos de evento) |

Los errores lanzan `ApiError`, que lleva las propiedades `status` y `message`.

<a id="pickers-and-dropdowns"></a>

## Selectores y menús desplegables

Cada control para elegir un valor abre una ventana de selección compartida. Los cambios de diseño, como la superficie, las filas o el ancho, deben hacerse solo en los componentes compartidos de abajo, nunca en una función concreta. No uses el `<select>` nativo ni dibujes una lista en un menú flotante propio.

| Capa | Archivo | Responsabilidad |
| --- | --- | --- |
| Ventana | `components/ui/PickerWindow.tsx` | La superficie. En la computadora es un menú flotante junto al campo. Tiene el ancho que necesitan las filas, como mínimo el del campo y como máximo 352 px o el ancho del campo si es mayor. En el teléfono es un panel inferior (un `Modal`). Dentro de un `Modal` sigue siendo flotante para evitar dos paneles superpuestos. Escape, Atrás, un clic fuera o el desplazamiento del campo fuera de la vista lo cierran. |
| Filas | `components/ui/PickerParts.tsx` | `PickRow` (imagen, título, texto secundario que puede ocupar dos líneas, insignia, marca o casilla), `PickerSearch`, encabezados de carpetas y `usePickerKeyboard` (flechas y Enter). |
| Lista | `components/ui/PickerFolderList.tsx` | El cuerpo: cuadro de búsqueda, filas agrupadas por carpetas de la biblioteca o por `group`, selección única o múltiple y "Add all" por carpeta. |
| Campos | `components/ui/Select.tsx` | `Select` sustituye al `<select>` nativo para elegir un valor de una lista fija. Usa un control de apertura de tipo combobox, tiene búsqueda a partir de `SELECT_SEARCH_MIN` opciones y admite flechas y selección por escritura con el campo cerrado. |
| | `components/ui/PickerField.tsx` | `PickerField` (un elemento, con fila None y carpetas), `PickerListField` / `PickerListWindow` (varios elementos, que aparecen debajo del campo con botones para quitarlos) y `useFieldWindow` (estado de apertura y retorno del foco al cerrar). |
| | `components/ui/LibraryPickers.tsx`, `components/characters/CharacterSelect.tsx` | Los campos de presets, lorebooks, personajes y personas basados en los componentes anteriores. |

Para añadir un selector:

- **Un valor de una lista:** `Select`. Dale un `label` para nombrar el campo y titular la ventana.
- **Un elemento de la biblioteca** (con carpetas, imagen y fila None): `PickerField` o el campo correspondiente de `LibraryPickers.tsx`.
- **Varios elementos:** `PickerListField`. Escape y los clics fuera cierran la ventana. Elegir un elemento la deja abierta.
- **Un control que no es un campo** (por ejemplo, un botón para una elección breve como "Link to Conversation"): `useFieldWindow` controla la apertura y el foco, `PickerWindow` se ancla al botón y contiene `PickerFolderList` o filas `PickRow`.

Aún no usan el selector compartido: el selector de conexión y modelo (`ConnectionSelect` / `ModelPicker`, su propia ventana) y el menú de estado de una entrada de lorebook (`LorebookEntryRow.tsx`, un menú que coloca por sí mismo). Los demás controles con superficie propia no son selectores: las galerías de iconos (`StatIconPicker`), el autocompletado de etiquetas y los menús de contexto y acciones.

**Pruebas.** El control de apertura de `Select` tiene `role="combobox"` y guarda el valor elegido en `data-value`. Su ventana es un `dialog` nombrado con la etiqueta del campo. Las filas llevan `data-pick-row`. En selección única, la fila elegida tiene `aria-current="true"`. Las filas de selección múltiple llevan `aria-pressed`. `e2e/select-field.ts` ofrece `chooseOption` y `pickerLabels`, que sustituyen a `selectOption` de Playwright para los selectores nativos anteriores.

## Sistema de estilos

### Tailwind CSS v4

El proyecto usa Tailwind CSS v4 con el plugin `@tailwindcss/vite` (sin necesidad de configurar PostCSS). Los tokens del tema se mapean desde propiedades personalizadas de CSS en `globals.css`:

```css
@theme {
  --color-primary: var(--primary);
  --color-background: var(--background);
  --color-border: var(--border);
  /* ... */
}
```

### Arquitectura de temas

`globals.css` está organizado en secciones etiquetadas. Estas incluyen el mapeo `@theme` de Tailwind, las variables del tema oscuro, los ajustes que sobreescriben el tema claro, el reset base, los cursores personalizados, las barras de desplazamiento, los paneles de cristal, las utilidades de brillo, los componentes de interfaz y las animaciones de fotograma clave. Otras secciones cubren a Professor Mari, las ventanas flotantes y los cajones, los menús, los elementos comunes de paneles y editores, las animaciones del chat, el estilo del chat por modo, las reglas adaptativas, el tema importado de SillyTavern, las reglas de accesibilidad, las sugerencias de rendimiento, el tamaño de pantalla y Game Mode.

### Temas personalizados

Los usuarios pueden crear temas personalizados. Las definiciones de tema se guardan en el servidor de Marinara y se sincronizan entre los dispositivos conectados. El tema personalizado activo también se comparte. El CSS se inyecta como una etiqueta `style` mediante `CustomThemeInjector.tsx`.

El CSS del tema sincronizado puede solicitar el motor integrado Accent Pulse con `--marinara-theme-accent-pulse: enabled`. Añade `--marinara-theme-accent-pulse-source: #a78bfa` (o un degradado) cuando el pulso deba usar un acento de tema específico en lugar del acento de Appearance actual.

### Personal Extensions

Las Personal Extensions son código en zona protegida (sandbox), guardado en el servidor y aprobado por hash exacto. La interfaz de Addons usa `use-personal-extensions.ts`; `PersonalExtensionInjector.tsx` aloja el código de navegador aprobado en un Worker dedicado, dentro de un iframe de zona protegida de origen opaco, y hace de intermediario con instantáneas inmutables del contexto del chat activo. Los campos de contexto siempre están presentes; fuera de un chat activo, `chatId` y `characterId` son `null` y `characterIds` está vacío. Los campos acotados de la tarjeta de personaje activa y de la persona seleccionada requieren permisos declarados por separado y vinculados al hash. Las extensiones de servidor se ejecutan en un proceso de Node aparte, dentro de macOS Seatbelt o Linux Bubblewrap, y fallan de forma cerrada cuando no hay ninguno de esos backends disponible. Las fuentes externas requieren la puerta de `.env` más la aceptación del Danger Zone en los límites de listado, aprobación y ejecución.

Consulta [Arquitectura de las Personal Extensions](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/personal-extensions.md) antes de cambiar esta función.

## Paquete compartido (`packages/shared`)

El frontend importa tipos, esquemas y constantes desde `@marinara-engine/shared`.

### Constantes

Archivos clave en `packages/shared/src/constants/`:

- `defaults.ts`: exportaciones como `APP_VERSION`, `PROFESSOR_MARI_ID`, `DEFAULT_CONNECTION_ID`, `DEFAULT_GENERATION_PARAMS`, `MAX_FILE_SIZES` y `LIMITS`. Esta es la fuente de la versión y contiene los ajustes de generación predeterminados.
- `providers.ts`: exporta `PROVIDERS`, las configuraciones de proveedores de API (OpenAI, Anthropic, Google y más) con URLs y autenticación.
- `model-lists.ts`: catálogos estáticos de modelos por proveedor, más `IMAGE_GENERATION_SOURCES` para los proveedores de generación de imágenes.
- `agent-prompts.ts`: prompts de resumen y de trama secreta solo de base, más la búsqueda en tiempo de ejecución de los prompts que aportan los paquetes de agentes instalados.

### Esquemas (Zod)

Toda la validación de entrada usa esquemas de Zod desde `packages/shared/src/schemas/`. Archivos representativos:

| Archivo de esquema      | Entidades                                                          |
| ----------------------- | ------------------------------------------------------------------ |
| `agent.schema.ts`       | Creación y actualización de AgentConfig, fases de agente, tipos de resultado |
| `character.schema.ts`   | Tarjetas de personaje, metadatos de compatibilidad, libros de personaje, grupos |
| `chat.schema.ts`        | Creación de chat, creación de mensaje, solicitud de generación     |
| `connection.schema.ts`  | Creación y actualización de conexiones de API                      |
| `custom-tool.schema.ts` | Definiciones de herramientas personalizadas                        |
| `lorebook.schema.ts`    | Creación/actualización de lorebook y entradas, condiciones de activación, horarios |
| `prompt.schema.ts`      | Preset, sección, grupo, bloque de elección, parámetros de generación |
| `regex.schema.ts`       | Creación y actualización de scripts de regex                       |
| `personal-extension.schema.ts` | Borradores de Personal Extension, aprobación por hash exacto, reversión y almacenamiento privado |

La carpeta también contiene esquemas para los ajustes de la app, los perfiles de ajustes del chat, las llamadas de conversación, los emojis y stickers personalizados, Noodle y los temas.

### Tipos

Las definiciones de tipo de las entidades viven en `packages/shared/src/types/`. Una muestra de los archivos clave:

| Archivo de tipo       | Interfaces clave                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `agent.ts`            | `AgentConfig`, `AgentResult`, `AgentContext`, `BUILT_IN_AGENTS` (los tipos de herramientas están en `features/function-calls/tool-definitions.ts`) |
| `character.ts`        | `Character`, `CharacterCardV2`, `CharacterData`, `RPGStatsConfig`                                           |
| `chat.ts`             | `Chat`, `ChatMetadata`, `Message`, `MessageExtra`, `GenerationInfo`, `StreamEvent`                          |
| `connection.ts`       | `APIConnection`, `ModelInfo`, `ModelCapabilities`, `ConnectionTestResult`                                   |
| `combat-encounter.ts` | `CombatPartyMember`, `CombatEnemy`, `CombatActionResult`, `EncounterSettings`                               |
| `game-state.ts`       | `GameState`, `PresentCharacter`, `PlayerStats`, `QuestProgress`, `InventoryItem`                            |
| `lorebook.ts`         | `Lorebook`, `LorebookEntry`, `ActivationCondition`, `LorebookSchedule`, `QuestData`                         |
| `persona.ts`          | `Persona`, `PersonaStatsConfig`                                                                             |
| `personal-extension.ts` | `PersonalExtension`, metadatos de runtime, revisiones, fuente y estado del runtime del servidor           |
| `prompt.ts`           | `PromptPreset`, `PromptSection`, `PromptGroup`, `ChoiceBlock`, `GenerationParameters`                       |
| `scene.ts`            | `SceneMeta`, `SceneFullPlan`                                                                                |
| `haptic.ts`           | `HapticDevice`, `HapticStatus`, `HapticDeviceCommand`                                                       |

### Utilidades

| Archivo           | Propósito                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `macro-engine.ts` | `resolveMacros(template, context)`: reemplaza macros como `{{date}}`, `{{char}}`, `{{random}}`, `{{roll:2d6}}` y `{{getvar::name}}`         |
| `xml-wrapper.ts`  | `nameToXmlTag()`: convierte un nombre visible en un slug de etiqueta XML ("World Info (Before)" se convierte en "world_info_before")        |

## Endpoints de la API

El servidor (`packages/server`) expone APIs REST bajo `/api`. Este es un mapa de alto nivel, no la lista exhaustiva. El archivo `packages/server/src/routes/index.ts` y los archivos de ruta individuales son la fuente de verdad. Entre los prefijos registrados allí pero no descritos abajo están `/api/access`, `/api/admin`, `/api/android-auth`, `/api/audio`, `/api/builtin-embedding`, `/api/builtin-tts`, `/api/chat-insights`, `/api/connection-accounts`, `/api/csrf`, `/api/custom-agent-repositories`, `/api/decision`, `/api/desktop-channel`, `/api/docs`, `/api/gallery-descriptions`, `/api/library-folders`, `/api/local-models`, `/api/multiplayer`, `/api/notices`, `/api/notification-sound`, `/api/source-mode`, `/api/ui-languages` y `/api/utility-sidecar`.

### Recursos principales

| Prefijo              | Métodos                  | Descripción                                                                               |
| -------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| `/api/characters`    | GET, POST, PATCH, DELETE | CRUD de personajes, grupos, exportación (JSON o PNG)                                       |
| `/api/chats`         | GET, POST, PATCH, DELETE | CRUD de chats, mensajes, metadatos, conectar y desconectar                                |
| `/api/prompts`       | GET, POST, PATCH, DELETE | CRUD de presets, secciones, grupos, variables, exportación                      |
| `/api/connections`   | GET, POST, PATCH, DELETE | CRUD de conexiones de API, duplicar, probar                                               |
| `/api/agents`        | GET, POST, PATCH, DELETE | CRUD de agentes, mensajes de eco, ejecuciones; los interruptores de los integrados usan `PUT /api/agents/toggle/:agentType` |
| `/api/lorebooks`     | GET, POST, PATCH, DELETE | CRUD de lorebook, entradas, exportación                                                   |
| `/api/custom-tools` | GET, POST, PUT, PATCH, DELETE | CRUD de herramientas personalizadas, `PUT /reorder` y `PUT /enabled` |
| `/api/regex-scripts` | GET, POST, PUT, PATCH, DELETE | CRUD de scripts de regex, `PUT /reorder` y `PUT /enabled` |
| `/api/library-folders/regex` | GET, POST, PATCH, DELETE | CRUD de carpetas de scripts regex, estado de pausa y `POST /move` |
| `/api/library-folders/functions` | GET, POST, PATCH, DELETE | CRUD de carpetas de herramientas personalizadas, estado de pausa y `POST /move` |

`PUT /api/regex-scripts/enabled` acepta `scriptIds` y `enabled`. Si falta un id, devuelve 404 sin actualizar ningún script. La lista de regex incluye `pausedByFolder` por separado del estado guardado `enabled`. `PUT /api/custom-tools/enabled` funciona igual con `toolIds`. La lista de herramientas personalizadas también incluye `pausedByFolder`. Al modelo nunca se le ofrece una herramienta en una carpeta en pausa.

Las herramientas de memoria de los agentes usan `/api/agents/memory/:agentType/:chatId`, donde `agentType` es la cadena de tipo del agente y `chatId` es el id del chat de destino.

### Generación

| Endpoint                     | Método | Descripción                                          |
| ---------------------------- | ------ | ---------------------------------------------------- |
| `/api/generate`              | POST   | Generación SSE principal con la canalización de agentes |
| `/api/generate/retry-agents` | POST   | Reintento SSE para los tipos de agente que aporte quien llama |

### Funciones del chat

| Prefijo                   | Endpoints                        | Descripción                  |
| ------------------------- | -------------------------------- | ---------------------------- |
| `/api/chat-folders`       | CRUD más reordenar               | Gestión de carpetas de chat  |
| `/api/conversation`       | schedule, status, activity, autonomous | Sistema de mensajes autónomos |
| `/api/scene`              | create, plan, conclude           | Ramificación de escenas      |
| `/api/encounter`          | init, action, summary            | Encuentros de combate        |
| `/api/translate`          | POST                             | Traducción de texto          |
| `/api/game`               | CRUD y acciones                  | Sesiones y estado de Game Mode |
| `/api/game-assets`        | CRUD y subida                    | Recursos del juego           |
| `/api/game-rulesets`      | importación, esquema, origen, eliminación | Conjuntos de reglas de Game Mode importados |
| `/api/game-worlds`        | CRUD de la biblioteca y edición de mundos | Biblioteca de mundos para partidas nuevas y paquetes de mapas |
| `/api/game-tile-packs`    | paquetes de mosaicos, más `/creatures` y `/boards` | Paquetes de arte de mapas, criaturas y tableros de combate |
| `/api/turn-games` | catalog, state, start, move, resign | Juegos de mesa de Conversation (los juegos vienen de paquetes) |
| `/api/conversation-calls` | rutas de llamada y sesión (registradas por el paquete de llamadas de Conversation) | Llamadas de audio de Conversation |

### Medios y recursos

| Prefijo                       | Descripción                  |
| ----------------------------- | ---------------------------- |
| `/api/avatars/file/:filename` | Servicio de imágenes de avatar |
| `/api/backgrounds`            | CRUD de fondos más subida    |
| `/api/sprites/:characterId`   | Gestión de expresiones de sprites |
| `/api/fonts`                  | Gestión de fuentes personalizadas |
| `/api/gallery/:chatId`        | Imágenes de galería por chat |
| `/api/global-gallery`         | Imágenes de la galería global |
| `/api/tts`                    | Rutas de Text-to-Speech (texto a voz) |
| `/api/speech-to-text`         | Ajustes y prueba del servidor de Speech to Text (voz a texto) |
| `/api/avatar-models`          | Modelos de avatar 2D y 3D para los agentes de avatar |
| `/api/avatar-generation`      | Borradores de avatar a partir de sprites |
| `/api/avatar-classify`        | Clasificador de emociones de avatar y su modelo local |
| `/api/youtube`                | Rutas del DJ de YouTube      |
| `/api/custom-emojis`          | Recursos de emoji personalizados |
| `/api/custom-stickers`        | Recursos de sticker personalizados |
| `/api/gifs/search`            | Búsqueda de GIF (proxy de Giphy) |

### Integraciones externas

| Prefijo                         | Descripción                  |
| ------------------------------- | ---------------------------- |
| `/api/bot-browser/chub/*`       | Búsqueda de personajes en Chub |
| `/api/bot-browser/janny/*`      | Búsqueda en JannyAI          |
| `/api/bot-browser/pygmalion/*`  | Búsqueda en Pygmalion        |
| `/api/bot-browser/wyvern/*`     | Búsqueda en Wyvern           |
| `/api/bot-browser/datacat/*`    | Búsqueda en DataCat          |
| `/api/haptic/*`                 | Control de dispositivos hápticos |
| `/api/spotify/*`                | Autenticación y reproducción de Spotify     |
| `/api/knowledge-sources`        | Base de conocimiento para recuperación |

### Sistema

| Endpoint                        | Descripción                             |
| ------------------------------- | --------------------------------------- |
| `/api/updates/check` | Comprueba la versión con las releases de GitHub. En instalaciones con Git también indica cuánto se ha quedado atrás la copia local respecto de su canal de actualización |
| `/api/updates/channel` | Canal de actualización, rama actual y lista de canales |
| `/api/updates/apply` | Aplica una actualización |
| `/api/backup`                   | Copia de seguridad completa, exportar, importar |
| `/api/import/*`                 | Importación de perfiles de SillyTavern y Marinara |
| `/api/admin/clear-all`          | Borrado completo de datos               |
| `/api/themes`                   | Temas personalizados sincronizados      |
| `/api/personal-extensions`      | Política de extensiones en zona protegida, borradores, aprobación, runtime y almacenamiento privado |
| `/api/app-settings`             | Ajustes de la app del lado del servidor |
| `/api/sidecar`                  | Runtime del modelo local                |
| `/api/chat-presets`             | Perfiles de ajustes del chat (nombre heredado del endpoint) |
| `/api/connection-folders`       | Carpetas de conexiones                  |
| `/api/prompt-overrides`         | Anulaciones de prompts integrados       |
| `/api/achievements`             | Desbloqueo de logros                    |
| `/api/capability-packages`      | Catálogo de agentes, instalaciones, actualizaciones, notas de la versión y recursos de paquetes |
| `/api/noodle`                   | Línea de tiempo social de Noodle (la registra el paquete Noodle) |
| `/api/professor-mari/workspace` | Operaciones del espacio de trabajo de Professor Mari |
| `/api/professor-mari/quick`     | Respuestas breves de Professor Mari y aplicación de sus propuestas de edición |

## Compatibilidad con PWA

La app es una Progressive Web App:

- Manifest: `public/manifest.json` con el nombre de app "Marinara Engine", modo de visualización standalone y tema oscuro.
- Iconos: un favicon de 64px, iconos maskable de 192px y 512px, y un logo de pantalla de carga.
- Service worker: `public/sw.js`, escrito a mano y registrado en `main.tsx`. Muestra las notificaciones de mensajes donde una página no puede hacerlo (Chrome en Android, una app instalada en el iPhone) y abre la app al hacer clic en una. No guarda archivos en caché ni tiene un controlador de `fetch`. Una versión nueva toma el control sin preguntar y borra las cachés del worker de Workbox que las versiones hasta la 2.5.4 tenían en la misma dirección.
- Caché: la propia del navegador, que sigue las cabeceras de `platform/client-static-config.ts` en el servidor. Los archivos de `assets/` llevan una huella en el nombre y los paquetes de sprites de Professor Mari una versión en la dirección, así que ambos se quedan un año. Las demás imágenes se quedan un día: una imagen reemplazada aparece en el plazo de un día tras una actualización. El navegador pide `index.html` cada vez.
- Dónde no hay worker: las apps de teléfono no incluyen el archivo, el cliente no lo registra en el servidor de desarrollo de Vite y la ventana de la app de escritorio no tiene service workers (`desktop/preload.cjs`).
- Keep-alive: `lib/keep-alive.ts` usa la Web Locks API más pings de BroadcastChannel para evitar que la pestaña se duerma.

### Detección de desfase de versión

`App.tsx` sondea `/api/health` cada 5 minutos. Si la versión del servidor difiere de la versión que el cliente tiene en caché, el cliente se actualiza con `forceRefreshSpa` en `lib/browser-runtime.ts`, que cancela el registro del service worker y borra las cachés.

Una pestaña que queda abierta durante una actualización puede necesitar un script que la nueva compilación ya no tiene, y ningún script se carga mientras no se puede acceder al servidor. Vite avisa de los dos casos con `vite:preloadError`. `registerPreloadErrorRecovery`, en el mismo archivo, consulta entonces `/api/health`:

- Cualquier respuesta, incluso un error, significa que el script ya no existe. La página se recarga una vez con la nueva compilación.
- Si la petición falla o no hay respuesta en 5 segundos, no se puede acceder al servidor. En ese caso la página no se recarga, porque la página de error del navegador sustituiría a Marinara. `AppRecoveryBoundary`, en `App.tsx`, avisa de que no se puede acceder al servidor. La página vuelve a preguntar cada pocos segundos y se recarga en cuanto el servidor responde.

## Sistema de agentes

El sistema de agentes procesa las respuestas de la IA a través de canalizaciones configurables. Los agentes se ejecutan en tres fases:

1. Pregeneración: antes de la llamada principal al LLM (por ejemplo, inyección de contexto o recuperación de conocimiento).
2. Paralela: junto a la generación principal (por ejemplo, la cámara de eco o el combate).
3. Posprocesamiento: después de la respuesta principal (por ejemplo, reescritura de la prosa o actualizaciones del lorebook).

Las solicitudes de reintento pasan por `/api/generate/retry-agents` con una lista `agentTypes` explícita. Una acción de interfaz amplia como **Re-run Trackers** (Volver a ejecutar trackers) pasa todos los tipos de tracker activos. Un control de widget individual pasa solo su tracker (agente de seguimiento) de destino.

Las herramientas de memoria de los agentes, como el panel Narrative Director Secret Plot, usan `/api/agents/memory/:agentType/:chatId`. La ruta aplica a los agentes configurados que guardan memoria por chat. La memoria de Secret Plot se guarda bajo `director` en las configuraciones actuales, mientras que `secret-plot-driver` se sigue aceptando en chats heredados.

### Agentes descargables de primera parte

El Engine ligero se envía con un registro de agentes en tiempo de ejecución vacío. Los paquetes instalados desde el catálogo público [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) aportan manifiestos de agente validados, puntos de entrada de funciones de cliente/servidor y ranuras de interfaz en tiempo de ejecución. Las definiciones activas se exponen mediante `BUILT_IN_AGENTS` por compatibilidad, pero provienen de los paquetes instalados en lugar de implementaciones empaquetadas. El catálogo oficial contiene estos paquetes:

| Agente                   | Fase            | Qué hace                                                          |
| ------------------------ | --------------- | ----------------------------------------------------------------- |
| `prose-guardian`         | post_processing | Impone la calidad de la escritura (antirrepetición, mostrar en vez de contar) |
| `continuity`             | post_processing | Detecta problemas de continuidad y puede producir orientación para reescribir |
| `director`               | pre_generation  | Inyecta direcciones narrativas y el estado opcional de Secret Plot |
| `echo-chamber`           | parallel        | Simula reacciones de la audiencia                                 |
| `world-state`            | post_processing | Extrae fecha, hora, ubicación y clima de la narrativa             |
| `expression`             | post_processing | Selecciona las expresiones del sprite del personaje               |
| `quest`                  | post_processing | Sigue la creación, actualización y finalización de misiones       |
| `background`             | post_processing | Selecciona las imágenes de fondo adecuadas                        |
| `character-tracker`      | post_processing | Sigue los cambios de estado de los personajes                     |
| `persona-stats`          | post_processing | Sigue los cambios de estadísticas de la persona del jugador       |
| `custom-tracker`         | post_processing | Sigue el estado estructurado definido por el usuario              |
| `inventory-tracker`      | post_processing | Sigue monedas, equipo puesto e inventario                         |
| `quartermaster`          | post_processing | Mantiene la ficha de personaje de Roleplay, el equipo puesto y los atuendos |
| `beholder`               | post_processing | Sigue lo que cada personaje lleva puesto y en las manos, y sus heridas |
| `relationship-tracker`   | post_processing | Sigue lo que sienten los personajes y la persona unos por otros   |
| `memory-nag`             | post_processing | Recuerda cabos sueltos, como promesas, y se los recuerda al modelo |
| `illustrator`            | post_processing | Genera prompts de imagen de escena y solicitudes de medios        |
| `lorebook-keeper`        | post_processing | Crea y actualiza automáticamente entradas de lorebook             |
| `card-evolution-auditor` | post_processing | Audita las tarjetas de personaje en busca de evolución sugerida   |
| `combat`                 | parallel        | Sigue las rondas de combate, HP, iniciativa y resultados          |
| `html`                   | post_processing | Reescribe las respuestas de Roleplay terminadas para añadir elementos visuales HTML diegéticos |
| `spotify`                | post_processing | Controla la reproducción del Music DJ (Spotify, YouTube o música local) |
| `knowledge-retrieval`    | pre_generation  | Recupera contexto de las fuentes de conocimiento                  |
| `knowledge-router`       | pre_generation  | Enruta las entradas relevantes de lorebook y de conocimiento      |
| `long-term-memory` | feature | Guarda recuerdos duraderos y recupera contexto relevante |
| `haptic`                 | post_processing | Envía comandos a dispositivos hápticos                            |
| `cyoa`                   | post_processing | Genera prompts de elección                                        |
| `storyboard` | post_processing | Planifica storyboards fijos o animados de Game y Roleplay |
| `2d-avatars`             | feature         | Representa avatares de personaje animados 2D, de sprites o de malla |
| `3d-avatars`             | feature         | Representa avatares 3D animados VRM, MMD PMX, GLB y FBX           |
| `conversation-calls`     | feature         | Añade llamadas de audio/video de Conversation y ajustes relacionados |
| `hierarchical-maps`      | feature         | Añade mapas de Roleplay/Game, contexto espacial y movimiento      |
| `noodle` | feature | Añade el feed social local Noodle a Home |
| `otome-forge`            | feature         | Añade Otome Hearth, un juego otome hecho con personajes, a Home   |
| `saucelings`             | feature         | Añade Saucelings, una mascota virtual criada por personajes, a Home |
| `slurp2`                 | feature         | Añade Slurp, una app privada de creación de personajes, a Home    |
| `story-writer`           | feature         | Añade Story Writer, un espacio para escribir un libro en coautoría, a Home |
| `gacha-forge`            | feature         | Añade un modo de juego gacha a Home                               |
| `blackjack`              | feature         | Añade la mesa de Blackjack de Conversation                        |
| `uno`                    | feature         | Añade la mesa de Last Card de Conversation                        |
| `chess`                  | feature         | Añade el tablero de Chess de Conversation                         |
| `poker`                  | feature         | Añade la mesa de Texas Hold'em de Conversation                    |
| `eightball`              | feature         | Añade la mesa de 8-Ball Pool de Conversation                      |
| `tic-tac-toe`            | feature         | Añade el tablero de Tic-Tac-Toe de Conversation                   |
| `rock-paper-scissors`    | feature         | Añade las partidas de Rock-Paper-Scissors de Conversation         |
| `wordle`                 | feature         | Añade la carrera diaria de Five Letters de Conversation           |

El catálogo también incluye `procedural-music` (post_processing), que compone su propia banda sonora. Music DJ y Game Mode marcan el ambiente.

### Tipos de resultado de los agentes

Los agentes producen resultados tipados que el frontend maneja. La unión `AgentResultType` en `packages/shared/src/types/agent.ts` incluye:

`game_state_update`, `text_rewrite`, `sprite_change`, `echo_message`, `quest_update`, `image_prompt`, `context_injection`, `continuity_check`, `director_event`, `lorebook_update`, `character_card_update`, `character_card_create`, `background_change`, `character_tracker_update`, `persona_stats_update`, `custom_tracker_update`, `inventory_tracker_update`, `spotify_control`, `youtube_control`, `local_music_control`, `haptic_command`, `cyoa_choices`, `secret_plot`, `game_master_narration`, `party_action`, `game_map_update`, `game_state_transition`, `prompt_patch`, `character_activity_update`, `frontend_theme_update`, `about_me_update` y `memory_nag`.

## Modos de chat

### Modo Conversation

Diálogo simple con uno o más personajes de IA. Los personajes pueden tener distintos estados (online, ausente, no molestar, offline) que influyen en el momento y el estilo de la respuesta. Los agentes integrados se añaden por chat en lugar de activarse de forma global.

### Modo Roleplay

Una experiencia narrativa inmersiva con seguimiento del estado del juego: contexto de escena (ubicación, hora, clima), presencia y ánimo de los personajes, estadísticas del jugador, inventario y misiones, encuentros de combate, World Info de los lorebooks y expresiones de sprites.

### Game Mode

Sesiones con un Game Master de IA con miembros del grupo, dados, estado del juego, recursos, storyboards, un diario y un ciclo de vida de sesión estructurado. Game Mode usa stores y rutas dedicados para el estado del juego, los recursos, los videos de escena y los storyboards. Consulta [Game Mode: primeros pasos](../game/getting-started.md) para el flujo de trabajo de cara al usuario.

## Desarrollo

### Comandos

Instala las dependencias:

```bash
pnpm install
```

Inicia el servidor y el cliente con recarga en caliente:

```bash
pnpm dev
```

Ejecuta solo el servidor de desarrollo del cliente:

```bash
pnpm dev:client
```

Ejecuta solo el servidor de API:

```bash
pnpm dev:server
```

Ejecuta la validación de referencia (Prettier, ESLint, comprobaciones de tipos y compilaciones de producción; establece `MARINARA_CHECK_JOBS=1` en una computadora con poca memoria):

```bash
pnpm check
```

Compila para producción:

```bash
pnpm build
```

### Presupuesto de paquete

- Entrada principal: máximo 1 MB.
- Por chunk: máximo 500 KiB. Si se supera cualquiera de los dos límites, la compilación falla (`bundleBudget` en `vite.config.ts`).
- Divisiones de proveedores (vendor): react, tanstack, motion, zustand, icons, zod, las bibliotecas de avatares 3D, ui y misc.

### Alias de ruta

`@/*` se resuelve a `./src/*` tanto en la configuración de TypeScript como en la de Vite.

## Guías relacionadas

- [Mapa de arquitectura (para desarrolladores)](architecture-map.md)
- [Almacenamiento nativo en archivos (para desarrolladores)](file-storage.md)
