# Paquetes opcionales de agentes y capacidades

Estado: implementado para el ciclo de desarrollo v2.3.0 en el issue #3612. La versión actual de Capability API es la constante `supportedCapabilityApi` de `packages/shared/src/schemas/capability-package.schema.ts` (1.885 cuando se comprobó esta línea). Las secciones de versiones que siguen no están en orden numérico.

## Objetivo

La distribución base de Marinara Engine no debe compilar ni incluir implementaciones opcionales de agentes y capacidades. Las instalaciones nuevas empiezan sin paquetes opcionales. Las actualizaciones conservan las capacidades que estaban disponibles antes de que se introdujera este sistema de paquetes.

El catálogo oficial, las fuentes de los paquetes, los artefactos reproducibles, los scripts de validación y el flujo de contribución están en [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Los artefactos instalados quedan dentro de la carpeta de datos de Marinara configurada, para que las actualizaciones de la aplicación no puedan sobrescribirlos.

## Modelo de paquetes

Un paquete de agente puede aportar uno o más agentes declarativos y capacidades ejecutables de confianza opcionales:

- puntos de entrada del servidor para rutas, hooks de ciclo de vida, proveedores de prompt (instrucciones enviadas a la IA), manejadores de resultados y migraciones de almacenamiento;
- puntos de entrada del cliente para paneles, superficies de chat, secciones de configuración, opciones de configuración inicial, visualizaciones en tiempo de ejecución y superficies completas de Game mode;
- esquemas JSON compartidos y contratos de comunicación estables;
- recursos propios del paquete, documentación y fragmentos de conocimiento de Professor Mari.

Los paquetes apuntan a una API de capacidades de Marinara con versión. No deben importar rutas de código privadas del motor.

Los puntos de entrada del cliente se ejecutan bajo la Content Security Policy (política de seguridad de contenido) de la página del Engine, que les permite compilar y ejecutar WebAssembly pero rechaza `eval()` y `new Function()`. Un paquete que usa WebAssembly declara Capability API 1.861, porque los Engines anteriores lo rechazan.

Los elementos de capacidad del cliente reciben la configuración regional de la interfaz elegida en el Engine a través de sus atributos `lang` y `dir` y del objeto
`capabilityProps.localization`. Las interfaces propias del paquete conservan sus propios archivos de idioma y recurren al inglés del paquete; el Engine no traduce los prompts del paquete ni los valores de máquina escritos por el paquete. Los cambios de idioma reutilizan el evento
`marinara-capability-props` existente, para que una interfaz instalada pueda volver a renderizarse sin reiniciar el Engine.

### Selector de conexión compartido

Los elementos de capacidad del cliente también reciben `capabilityProps.ui.pickConnection(options)`. Abre el
selector de modelos guardados del Engine, con búsqueda y filtrado por `chat`, `image`, `video`, `audio`, `decision` o
`all`. Los modelos siguen agrupados por su cuenta, y las opciones no disponibles explican su estado.

El resultado distingue una selección explícita (`{ status: "selected", value }`, donde `null` significa
la opción heredada o predeterminada de quien llama) de una cancelación (`{ status: "cancelled" }`). Abrir o usar
el selector no guarda la configuración del paquete, no cambia un chat ni cambia los valores predeterminados globales. El paquete se encarga de
esas acciones después de la selección. Los Engine más antiguos pueden no tener este método de interfaz opcional: detecta su disponibilidad.

Consulta la [API del selector compartido y el ejemplo de paquete](../../packages/shared/CONNECTION_PICKER.md) para ver los
tipos públicos de TypeScript, el significado de los filtros, el ciclo de vida y el uso del componente del Engine. Los paquetes no deben
importar componentes privados de React del Engine ni crear otro selector solo para enumerar las conexiones.

### Entrega y caché

Los archivos de paquetes instalados se sirven con validadores fuertes derivados de los hashes SHA-256 por archivo del manifiesto, los mismos valores con los que Engine vuelve a verificar los bytes en cada lectura. El paquete del cliente (`/api/capability-packages/<id>/client`) y todos los recursos del paquete siempre se revalidan (`no-cache` junto con un `ETag`), por lo que un archivo sin cambios responde `304 Not Modified` en vez de descargarse de nuevo, mientras que un archivo vuelto a publicar se recoge de inmediato. Nada se sirve como `immutable`: la política de instalación permite volver a publicar la misma versión con bytes diferentes, por lo que ninguna URL de paquete está direccionada por contenido.

La API de capacidades 1.1 añade una fachada genérica de tiempo de ejecución al contexto de activación del servidor.
Los paquetes pueden leer el estado efectivo de depuración de agentes y escribir a través del
logger Pino del Engine, incluidos los reemplazos explícitos del modo de depuración, sin importar el
logger privado ni los módulos de configuración de tiempo de ejecución. La fachada expone operaciones,
no los objetos internos del Engine.

La API de capacidades 1.2 añade operaciones de chat/mensaje con alcance de transacción, escrituras
limitadas de metadatos de chat y lecturas de existencia de entradas de lore, y el almacén de
compatibilidad de instantáneas espaciales. Los paquetes pueden validar cambios de dominio dentro de una
transacción del Engine y confirmar de forma atómica los metadatos junto con un mensaje propietario, un swipe (respuesta alternativa) o una instantánea
espacial, sin recibir un manejador de base de datos ni un objeto de tabla. El Engine conserva
la reversión y la compatibilidad de almacenamiento histórico; los paquetes conservan la validación y
la política de dominio. La misma API expone registros normalizados de chat y personaje, la selección
de entradas de lore elegibles, el análisis de respuestas tipo JSON y las llamadas resueltas al modelo de lenguaje.
Las credenciales de conexión, las implementaciones de proveedor, los manejadores de base de datos y los objetos de almacenamiento
siguen siendo privados del Engine.

<a id="host-client-namespace"></a>

### Espacio de nombres del cliente host

El Engine es dueño del estado de su cliente y de sus bibliotecas, y los clientes de los paquetes de agentes los usan en lugar de empaquetar copias propias. Una copia empaquetada mantiene su propio estado por separado: los clientes de paquetes que empaquetaban el store de ajustes de la interfaz guardaban una versión más antigua de ese store encima de los ajustes del Engine en cada carga (Pasta-Devs/Marinara-Agents#1478), y cada store de chat empaquetado seguía apuntando al chat que estaba abierto cuando se cargó la página.

Antes de importar el primer cliente de paquete, el Engine define una sola variable global:

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

La propiedad no se puede sobrescribir ni reconfigurar, y el espacio de nombres y sus objetos `stores`, `services`, `modules`, `components` y `data` están congelados. El cargador de paquetes (`useCapabilityClientModules`) carga `lib/marinara-host.ts` con `import()` y espera a `ensureMarinaraHost()` antes de importar cualquier cliente de paquete, así que el espacio de nombres está completo cuando se evalúa un módulo de paquete. Un Engine sin clientes de paquetes nunca lo carga. Si no se puede cargar (por ejemplo, por un chunk obsoleto después de una actualización), cada paquete muestra su error de carga habitual y el resto del Engine sigue funcionando. El tipo de TypeScript es `MarinaraHostV1` en `packages/client/src/lib/marinara-host-contract.ts`, junto con las listas de esta página. Las compilaciones de paquetes declaran tipos estructurales equivalentes en lugar de importar el código fuente del Engine.

| Miembro             | Valor                                                                                                                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`           | `1`. Solo cambia cuando un cambio en el espacio de nombres rompe la compatibilidad.                                                                                                                                                   |
| `capabilityApi`     | El `supportedCapabilityApi` del Engine, por ejemplo `{ major: 1, minor: 341 }`.                                                                                                                            |
| `stores`            | Los stores de zustand en vivo `ui`, `chat`, `agent`, `sidecar`, `dialog`, `gallery`, `encounter`, `gameState` y `backfill`. `chat` incluye la parte del estado con las transiciones espaciales pendientes. |
| `services.tts`      | El módulo `lib/tts-service.ts` (`ttsService`, `playWhenAvailable`, ...).                                                                                                                                   |
| `services.audio` | Desde la API de capacidades 1.381, el módulo `lib/audio-service.ts`: reproductores independientes de música/efectos, manifiesto de recursos compartido y selección de música predeterminada; desde 1.857 también registra una fuente de música proporcionada por un paquete. Consulta [Audio de los paquetes](#package-audio). |
| `services.dialogs`  | El módulo `lib/app-dialogs.ts` (`showAlertDialog`, `showConfirmDialog`, `showPromptDialog`, `showChoiceDialog`).                                                                                           |
| `services.imageDownloads` | Desde Capability API 1.385, las funciones existentes de la galería `downloadUrlToDevice`, `shouldUseIosImageShare`, `prepareImageSave` y `savePreparedImageToDevice`. |
| `modules`           | Módulos de bibliotecas, indexados por especificador simple (más abajo).                                                                                                                                    |
| `queryClient`       | El único `QueryClient` de React Query con el que renderiza el Engine.                                                                                                                                      |
| `components.Modal`  | El `Modal` del Engine, con su orden de superposiciones y su manejo de Escape y del botón Atrás.                                                                                                            |
| `components.Switch`, `components.Checkbox` | Desde la API de capacidades 1.830, el interruptor y la casilla compartidos del Engine. Mantienen el aspecto de la interfaz del host en el paquete. |
| `components.Spinner` | Desde la API de capacidades 1.830, el indicador circular de carga compartido del Engine. Los lectores de pantalla no lo detectan a menos que pases un `label`, que lo convierte en una región de estado. |
| `components.Tabs` | Desde la API de capacidades 1.832, la barra de pestañas compartida del Engine. `variant="pill"` usa un control segmentado para alternar vistas. `variant="underline"` usa pestañas de texto para las secciones de un panel o diálogo. Usa las flechas, Inicio y Fin para moverte entre pestañas. |
| `components.SearchInput` | Desde la API de capacidades 1.832, el campo de búsqueda del Engine. Pasa `value`, `onChange` y un `label` para lectores de pantalla. Tiene un botón para borrar el texto, y Escape borra el texto primero. `resultCount` muestra "4 found", `busy` muestra un indicador de carga, `size="compact"` cabe en barras de herramientas densas y `slashShortcut` permite enfocar el campo con "/". |
| `components.showConfirmDialog` | Desde la API de capacidades 1.830, el diálogo de confirmación del Engine. Es la misma función que `services.dialogs.showConfirmDialog`. |
| `components.Select` | Desde la API de capacidades 1.831, el menú desplegable del Engine. Pasa `value` (una cadena o `null`), `options` (`{ value, label, description?, icon?, group?, disabledReason? }`), `onChange(next)` y un `label`. Son opcionales `placeholder`, `disabled`, `id`, `title`, `aria-describedby`, `className`, `searchable` y `buttonRef`. Abre un menú flotante en la computadora y un panel en el teléfono, con búsqueda a partir de ocho opciones. Úsalo en lugar de un `<select>` nativo. |
| `components.Popover` | Desde la API de capacidades 1.836, la capa anclada del Engine: pasa `open`, `onClose`, `anchorRef` y el contenido; son opcionales `side` (`top` / `bottom`), `align` (`start` / `center` / `end`), `gap`, `matchAnchorWidth`, `role`, `className` y `dismiss` (por ejemplo `{ outsideClick: false }`). Cambia de lado cuando no hay espacio, se mantiene dentro de la ventana y se cierra con Escape, al pulsar fuera y al volver atrás, empezando por la capa superior, así que un menú flotante dentro de un diálogo se cierra antes que el diálogo. |
| `components.CharacterSelect` | Desde la API de capacidades 1.848, el selector compartido de personajes y personas del Engine (`kind`: `"character"` o `"persona"`, `multiple`, `variant`, `value`, `onChange`, `exclude`, `allowNone`; `variant: "controlled"` no tiene disparador y acepta `open`, `onOpenChange`, `anchorRef`). Abre un menú flotante con búsqueda en computadora y un panel inferior en teléfonos, con avatares y chips. |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | Desde la API de capacidades 1.848, los selectores compartidos con búsqueda del Engine para uno o varios lorebooks (compatibles con `"Add all"` por carpeta y con conjuntos de lorebooks guardados). |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow` | Desde la API de capacidades 1.848, los selectores genéricos con búsqueda en los que se basan `LorebookPickerField` / `LorebookListField` para cualquier lista de elementos organizada en carpetas o personalizada. |
| `components.FloatingWindow` | Desde la API de capacidades 1.848, la ventana flotante compartida del Engine (`id`, `title`, `closeLabel`, `getDefaultLayout`, `children`), compatible con mover, redimensionar, fijar, bloquear, minimizar en burbuja y abrir en ventana separada. |
| `components.HelpTooltip` | Desde la API de capacidades 1.851, el icono de ayuda `?` del Engine (`text`, y de forma opcional `label`, `ariaLabel`, `side`, `wide`, `icon`). Al pasar el cursor o tocar se muestra la ayuda; solo hay uno abierto a la vez. |
| `components.ContextMenu` | Desde la API de capacidades 1.859, el menú contextual compartido del Engine (`x`, `y`, `items`, `onClose`, y los parámetros opcionales `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`, `targetDocument`). Se ajusta para mantenerse dentro del área visible y admite separadores de sección `dividerBefore`, navegación con el teclado y un panel inferior en teléfonos. |
| `data.emojiCatalog` | El módulo `lib/emoji-catalog.generated.ts`.                                                                                                                                                                |
| `api`               | El módulo `lib/api-client.ts` (`api`, `ApiError`, `getApiErrorMessage`, ...). Su `api.post` también actualiza los mensajes de un chat después de que una jugada o una rendición en un juego por turnos guarde un resultado. |

Un paquete lee un miembro solo después de comprobarlo, por ejemplo
`const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`.
Para descargar imágenes, usa `shouldUseIosImageShare()` y sigue la misma política de plataforma que la galería. En iPhone, prepara la imagen con `prepareImageSave(url, filename)` antes del gesto de guardar y llama a `savePreparedImageToDevice(prepared)` directamente desde ese gesto. Si se cancela el uso compartido, no muestra un error; si falla, no lo sustituye por una vista previa de descarga de WebKit. Las demás plataformas usan `downloadUrlToDevice`. Estas funciones guardan en el dispositivo del cliente, incluso si el servidor de Engine se ejecuta en Docker.
Al espacio de nombres solo se le añaden miembros. Cada miembro nuevo llega con una nueva versión menor de la API de capacidades, y un paquete que lo necesita exige esa versión menor. Los paquetes compilados para el espacio de nombres exigen la versión de la API de capacidades que lo añadió, así que un Engine más antiguo nunca los instala y conserva la versión que tiene. Si aun así falta un miembro, el paquete nunca recurre a una copia empaquetada de un servicio del Engine que tenga estado: los stores `ui` y `chat` pasan a ser copias de solo lectura que nunca escriben, y cualquier otro miembro informa de que la función necesita un Marinara Engine más reciente.

**Módulos del host.** `modules[specifier]` es un espacio de nombres de módulo completo, incluido `default` cuando la biblioteca lo tiene. `MARINARA_HOST_MODULE_IMPORTS` en el contrato del cliente asigna a cada slot público la dependencia que importa. La mayoría conserva su propio nombre. El slot estable `framer-motion` se asigna a `framer-motion-v13` (un alias de npm fijado exactamente a Motion 13.5.1), mientras que el slot opcional `motion/react` se asigna a la dependencia principal `framer-motion` 14 del Engine. Las herramientas de paquetes usan esta asignación tanto para el inventario de exportaciones como para las rutas de TypeScript; los nombres de los slots públicos no tienen por qué ser dependencias físicas. Los especificadores son `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `@tanstack/react-query`, `zustand`, `zustand/middleware`, `sonner`, `zod`, `i18next`, `react-i18next`, `framer-motion`, `motion/react`, `tailwind-merge` y `clsx`. La compilación de un paquete resuelve estos especificadores a adaptadores (shims) que leen el espacio de nombres, así que el paquete renderiza con el único React del Engine y comparte su caché de React Query y sus avisos.

- Los paquetes nunca renderizan un `<Toaster>` ni crean un `QueryClient`. Un `toast` de `sonner` se muestra en la posición de avisos que eligió el usuario. Los valores predeterminados de consultas del Engine (`staleTime` de 30 segundos, un reintento y ninguna nueva consulta al enfocar la ventana) se aplican salvo que una consulta defina sus propias opciones, y una clave de consulta nueva propia del paquete empieza por el id del paquete.
- Un paquete mantiene su propia instancia de i18next, creada con `i18next.createInstance()`, dentro de `<I18nextProvider>`. Nunca usa `initReactI18next`, `setI18n` ni `setDefaults`, que reemplazarían la instancia del Engine. Los componentes del host traducen sus propias etiquetas con la instancia del Engine dentro de ese proveedor; lo que un paquete les pasa como hijos conserva la del paquete.
- `lucide-react`, `chess.js`, `scheduler` y `@marinara-engine/shared` no son módulos del host; los paquetes empaquetan lo que usan de ellos.
- Los paquetes se compilan contra estas versiones mayores: `react` 19, `react-dom` 19, `@tanstack/react-query` 5, `zustand` 5, `sonner` 2, `zod` 3, `i18next` 26, `react-i18next` 17, `framer-motion` 13, `motion` 14 (el slot `motion/react`), `tailwind-merge` 3 y `clsx` 2. Sustituir la versión mayor que hay detrás de un slot público existente requiere una versión **mayor** de la API de capacidades. Añadir un slot distinto es un cambio aditivo: la API de capacidades 1.377 añade `motion/react` sin cambiar `framer-motion`. `scripts/regressions/marinara-host-namespace.regression.ts` fija la dependencia asignada y la versión mayor de cada slot.
- El motor valida sus propios datos con Zod 4 nativo. Los paquetes existentes conservan Zod 3 mediante la dependencia explícita
  de compatibilidad `zod-v3`, tanto en el slot `zod` del cliente como en las importaciones del servidor del paquete. Esto conserva
  sus registros, valores predeterminados y exportaciones de módulos existentes. El alias incorpora la corrección de seguridad revisada
  para colecciones acotadas de `patches/zod@3.25.76.patch`; no es Zod 3 sin modificaciones. Estos validadores de paquetes heredados
  conservan el comportamiento de Zod 3 salvo por esa corrección de seguridad documentada. La actualización del núcleo no les aplica
  los demás cambios de validación de Zod 4.
- Los paquetes ya instalados conservan todo su espacio de nombres de Motion 13 y no necesitan volver a compilarse. Un paquete que elige Motion 14 importa `motion/react` mediante el shim del host y declara la API de capacidades 1.377 o posterior. Los hosts antiguos rechazan esa declaración en lugar de sustituirla silenciosamente por Motion 13. Mantén cada árbol de animación en una sola versión: `AnimatePresence`, `MotionConfig`, `LayoutGroup`, los valores de Motion y sus consumidores deben proceder del mismo slot. Las versiones tienen contextos distintos; no se proporciona un puente entre contextos. Las vistas de los paquetes montan sus propias raíces de React, mientras que el `Modal` del host usa animaciones CSS. No esperes compartir animaciones de layout o presencia entre versiones.

**Campos de store que leen los paquetes.** Los paquetes publicados leen hoy estos campos. El Engine los conserva todos, y eliminar o renombrar uno requiere una versión mayor de la API de capacidades (`MARINARA_HOST_STORE_FIELDS` los fija con `Pick<>`):

| Store       | Campos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`        | `achievementsEnabled`, `debugMode`, `includeReasoningInExports`, `enableStreaming`, `userStatus`, `enterToSendConvo`, `conversationCallVoiceVolume`, `conversationCallVoiceMuted`, `setConversationCallVoiceVolume`, `setConversationCallVoiceMuted`, `conversationTimeZone`, `noodleNavigation`, `setNoodleNavigation`, `noodleSelectedPersonaId`, `setNoodleSelectedPersonaId`, `reviewImagePromptsBeforeSend`, `musicPlayerEnabled`, `musicPlayerSource`, `sidebarOpen`, `setSidebarOpen`, `chatBackground`, `setChatBackground`, `characterDetailId`, `lorebookDetailId`, `presetDetailId`, `connectionDetailId`, `agentDetailId`, `toolDetailId`, `personaDetailId`, `regexDetailId`, `characterLibraryOpen`, `botBrowserOpen`, `gameAssetsBrowserOpen`, `modal`, `rightPanelOpen`, `closeModal`, `closeRightPanel`, `closeBotBrowser`, `closeAllDetails` |
| `chat`      | `activeChatId`, `activeChat`, `isStreaming`, `streamingChatId`, `abortControllers`, `reset`, `pendingSpatialTransitions`, `setPendingSpatialTransition`, `clearPendingSpatialTransition`, `setPendingSpatialTransitionStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `agent`     | `setYoutubePlay`, `setPackageActivity`, `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `sidecar`   | `modelDownloaded`, `modelDisplayName`, `fetchStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `dialog`    | `dialog`, `openDialog`, `closeDialog`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `gallery`   | `pinImage`, `pinVideo`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `encounter` | `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `gameState` | `current`, `setGameState`, `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `backfill`  | `resetBackfill`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**Almacenamiento del navegador propiedad del Engine.** Los paquetes pueden leer estas claves, pero nunca escribirlas ni eliminarlas: `marinara-engine-ui`, `marinara-engine-ui:host`, `marinara-active-chat-id`, `marinara-input-drafts` (almacenamiento local y de sesión), `marinara-pending-spatial-transitions`, `marinara-pinned-gallery-images` y `marinara_sidecar_prompted`. Nunca abren la base de datos IndexedDB `marinara-tts-audio-cache`. Para cambiar un ajuste, un paquete llama a la acción del store, por ejemplo `host.stores.ui.getState().setConversationCallVoiceMuted(true)`, y el Engine guarda el ajuste.

**Cuadros de diálogo de la app.** El Engine renderiza sus cuadros de diálogo de alerta, confirmación, entrada de texto y elección en su capa superior, la de la barra de comandos, así que un cuadro de diálogo que abre un paquete se muestra por encima de la superposición propia del paquete y recibe el foco.

**Compilaciones de paquetes anteriores al espacio de nombres.** Empaquetan su propia copia del store de la interfaz en la versión 74 y guardan encima de `marinara-engine-ui` solo los ajustes que conoce esa copia. El Engine también guarda cada escritura en una copia `marinara-engine-ui:host` exclusiva del host y, al cargar, ignora un blob guardado más antiguo que su propia versión mientras esa copia esté en la versión actual. El Engine sigue definiendo `globalThis.React` y `globalThis.ReactDOM` para los bundles instalados que usan el runtime clásico de JSX.

### Capability API 1.7: ramas de chat

Capability API 1.7 añade metadatos normalizados de rama a `CapabilityChatRecord`:

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title` es el nombre de rama guardado sin espacios sobrantes. Los chats raíz devuelven `null`. Las ramas conocidas creadas por Engine exponen el chat padre inmediato, el mensaje de origen de la bifurcación y el mensaje hijo copiado. Las ramas vacías usan anclas de mensaje null. Las ramas heredadas, los metadatos no válidos y los chats hermanos de grupo importados sin una relación conocida devuelven campos de linaje null; Engine no deduce relaciones históricas. La exportación e importación genéricas omiten los ID del padre y de los mensajes porque cambian entre instalaciones. Eliminar el padre no modifica el linaje del hijo.

### Capability API 1.8: experiencias de Game

Capability API 1.8 añade experiencias de Game proporcionadas por paquetes, contexto de prompt por turno de Game y escritura de recursos.

Un paquete puede proporcionar un Game mode completo en vez de un añadido al modo integrado. Declara la ranura `game-surface` y se elige al crear un juego, en el bloque Experiences del asistente de configuración. La elección queda guardada en el juego y no cambia durante toda su vida, por lo que una experiencia nunca se activa o desactiva en mitad de una partida. La superficie dibuja su propio HUD, menús y combate sobre la narración compartida, y declara qué sistemas integrados sustituye. Lo que no se declare sigue siendo integrado, así que una experiencia solo desactiva aquello que realmente implementa. El valor opcional `contributions.gameSurface.surfaceClass` indica una clase que Engine aplica al área de juego mientras la superficie está montada, lo que permite que la hoja de estilos del paquete cambie la interfaz compartida que se renderiza fuera de su propio elemento.

Los paquetes con el permiso `prompt-context` aportan texto al prompt del sistema de cada turno de Game generado. Así, un paquete que controla un estado activo puede mantener el modelo en consonancia con lo que ve el jugador. Una contribución también puede declarar qué sistemas integrados del juego sustituye, y Engine deja de pedir al modelo que los controle. Las contribuciones se recogen en cada turno y nunca son obligatorias: si no devuelven nada se omiten; si lanzan un error o no terminan dentro de su plazo, se registran y se omiten sin afectar a la generación.

La fachada de recursos permite escribir además de leer, por lo que el flujo de configuración de un paquete puede buscar o crear la Persona del jugador y su lorebook. Engine conserva el almacenamiento, la validación y la identidad; los paquetes conservan el contenido del dominio.

### Capability API 1.10: recursos de paquete

Capability API 1.10 añade la entrega general de recursos estáticos propios del paquete. Un manifiesto puede declarar `contributions.assets.paths`, una lista permitida de hasta 256 imágenes (`png`/`webp`/`gif`/`jpg`/`jpeg`), archivos JSON y, desde 1.345, archivos de audio (`ogg`/`mp3`/`wav`) incluidos en el paquete. Engine los sirve mediante `/api/capability-packages/<id>/assets/<path>` con la misma cadena de verificación exacta que ya usan los iconos de pestaña: contención de ruta, pertenencia del hash a `files[]`, lista permitida de tipos de contenido pasivos y nueva verificación de integridad en cada lectura. El esquema rechaza los tipos de documento activos (SVG, HTML y scripts); toda ruta declarada debe estar fijada por hash en `files[]`; y el `manifest.json` interno del paquete nunca puede servirse, aunque se declare. Declarar `contributions.assets` exige un manifiesto `schemaVersion` 2 con `capabilityApi` 1.10 o posterior; un manifiesto v1 no puede declararlo. Los recursos siempre se revalidan: como el paquete del cliente, llevan un `ETag` fuerte basado en el hash del manifiesto y responden a una revalidación sin cambios con `304 Not Modified` y sin cuerpo, de modo que un conjunto de mosaicos solo vuelve a descargarse cuando cambian sus bytes. Las respuestas nunca son `immutable` de forma deliberada: la política de instalación permite volver a publicar la misma versión con bytes distintos, así que una URL con versión no está direccionada por contenido. Esto permite que una experiencia `game-surface` incluya arte real en vez de incrustarlo en su paquete del cliente.

Un manifiesto que incumpla estas reglas se rechaza durante la instalación con uno de estos mensajes: "A declared package asset must be listed in the package file manifest", "contributions.assets requires schemaVersion 2 and capabilityApi 1.10 or newer", el error de extensión del esquema para una ruta de otro tipo de archivo, o, en archivos cuyos nombres solo difieran en mayúsculas y minúsculas y que se fusionarían en sistemas de archivos que no distinguen entre ellas, "Package contains duplicate file" / "Package manifest declares files that collide on case-insensitive filesystems".

Cada elemento de capacidad recibe su propia identidad para este fin: `capabilityProps.packageId` y `capabilityProps.packageVersion` llegan junto a `localization`, por lo que un paquete crea las URL de sus recursos como `/api/capability-packages/<packageId>/assets/<path>`, opcionalmente con `?v=<packageVersion>` para que un cambio de versión invalide cualquier caché intermedia, sin volver a solicitar la lista de instalados ni extraer información de su propia URL de importación.

### Capability API 1.11: interfaz de combate para experiencias

Capability API 1.11 añade controles de combate a las propiedades de la capacidad `game-surface`. `combatActive` pasa a true en cuanto se monta la interfaz de combate integrada, a diferencia de `chatMeta.gameActiveState`, el estado narrativo de la escena del GM, que tarda en reflejar el cambio y puede indicar "combat" sin que exista ningún encuentro. `combatStyle` contiene el estilo efectivo (`classic`, `tactical` o, desde 1.878, `narrated`). Una partida `narrated` no tiene interfaz de combate, así que ahí `combatActive` se queda en false y el estado de la escena del GM indica si hay una pelea en curso; `requestCombat()` inicia una sin encuentro. `requestCombat()` pide a Engine que genere un encuentro mediante el mismo proceso que usa el botón manual Start combat, salvo por el diálogo de confirmación, porque la propia interfaz de la experiencia ya expresó la intención. El proceso de generación de Engine sigue decidiendo en qué consiste el encuentro. No existe deliberadamente ninguna forma de que el paquete suministre combatientes o un estado de combate directamente: el combate sigue siendo propiedad de Engine.

`requestCombat()` conserva una identidad estable, no muestra mensajes en la ruta del paquete y devuelve un código con el que la experiencia renderiza su propia respuesta: `"started"` o un rechazo, `"combat-active"`, `"pending"` (ya hay una generación en curso), `"no-turn"` (el GM todavía no ha escrito un turno) o `"unavailable"` (sesión terminada o repetición). `combatPending` y `combatError` reflejan el avance y el fallo de la generación para que un paquete no quede esperando `combatActive` después de un error. Como las adiciones de 1.7 y 1.8, pero a diferencia de `contributions.assets` de 1.10, que no se puede usar con declaraciones de versiones anteriores, estas propiedades se entregan a todos los paquetes `game-surface` con independencia del valor de `capabilityApi` que declaren. La etiqueta 1.11 indica cuándo aparecieron; si un paquete las necesita, declara 1.11 y las versiones anteriores de Engine lo rechazan correctamente.

### Capability API 1.12: eventos espaciales para la experiencia propietaria

Capability API 1.12 también dirige los eventos de capacidad espacial al paquete de la experiencia propietaria del juego. `spatial_transition_committed`, `spatial_transition_rejected` y la indicación sin tipo `spatial_context_refresh`, antes dirigidos solo a `hierarchical-maps` en el evento de ventana `marinara-capability-server-event`, ahora se envían también con `packageId` establecido en el `gameExperienceId` del chat. Las cargas varían: un evento confirmado contiene `{ chatId, commandId, currentLocationId, definitionRevision, travel? }`; un evento rechazado contiene `{ chatId, commandId, code?, message? }`, sin campos de ubicación porque el movimiento no ocurrió; la indicación de actualización contiene `data: null`. Una experiencia que envió una orden de viaje mediante el argumento `pendingSpatialTransition` de `sendMessage` puede confirmar o borrar el viaje en cuanto el host conoce el resultado, en vez de deducirlo de lecturas posteriores. La versión 1.12 también cierra una brecha que afectaba a World Maps: las transiciones rechazadas por cualquiera de las dos rutas HTTP silenciosas, la confirmación del turno propietario antes del streaming dentro de una generación o la confirmación REST independiente, antes no generaban ningún evento. Ahora ambas sintetizan `spatial_transition_rejected`, pero solo con pruebas definitivas: un código de error `spatial_*` distinto de `already_applied`. Los fallos no concluyentes, como un error de red que podría haber perdido una confirmación correcta, envían en su lugar la indicación sin tipo `spatial_context_refresh` para que los receptores se sincronicen con el estado del servidor en vez de deducir un resultado. Un evento confirmado cuyo `travel.mode` sea `"step_by_step"` y tenga `complete: false` significa que el viaje continúa; conserva el estado pendiente hasta el evento final. Como en 1.11, los eventos se entregan con independencia del `capabilityApi` declarado. Declara 1.12 solo si el paquete los necesita.

### Capability API 1.13: contracción transitoria de la narración

Capability API 1.13 añade `requestsCollapsedNarration` a la declaración de interfaz que un paquete `game-surface` pasa a `setExperienceChrome`. Mientras el indicador sea true, el cuadro de narración de Game mode se pliega hasta su tirador estrecho, de modo que una experiencia puede despejar la pantalla para una cinemática o una escena a pantalla completa.

El indicador es una SOLICITUD, no una preferencia guardada. Nunca se escribe el ajuste de contracción del jugador, y el indicador solo se respeta mientras la experiencia sea la superficie activa. Si se elimina el indicador o deja de ser la superficie activa, el cuadro vuelve a lo que eligió el jugador. Esa es la garantía de que siempre se abre de nuevo después; un paquete no puede guardar la contracción de forma permanente.

Las reglas de seguridad de Engine tienen prioridad. El cuadro se expande a la fuerza siempre que se muestre el campo de texto del jugador, incluso al principio de una escena antes de que exista un segmento, porque ese campo es la única forma de jugar un turno. Un paquete capaz de ocultarlo podría dejar al jugador atrapado para siempre. El cuadro sí puede plegarse sobre los controles para avanzar el segmento: el tirador sigue en pantalla y muestra su indicador de atención mientras quede narración por leer y cuando hay pendiente un reintento de análisis de escena, generación o generación de combate. Si el jugador expande el cuadro a mano durante una solicitud, permanece abierto hasta que termine la solicitud. Como en 1.11 y 1.12, el campo se respeta con independencia del `capabilityApi` declarado, y la etiqueta 1.13 indica cuándo apareció, por lo que un paquete que lo necesite declara 1.13.

### Capability API 1.14: superficies de seguimiento y ciclo de vida de agentes

Capability API 1.14 añade dos valores de `contributions.slots` para paquetes de agentes Roleplay activos y habilitados con punto de entrada del cliente:

- `roleplay-tracker` monta la vista `toolbar` del paquete en el HUD de Roleplay. Sus propiedades incluyen `chatId`, `chatMode`, `mobileCompact`, `toolbarButtonClass` del host, `onRerunTracker`, `trackerRetryBusy`, `lockMode` y `onToggleLockMode`. Las funciones de retorno son opcionales: comprueba que existan antes de usarlas.
- `chat-activity` (Capability API 1.820) monta la vista `activity` del paquete en el panel Agent activity del chat. Consulta [Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity).
- `tracker-panel` monta la vista `tracker` dentro del Tracker panel existente, con `chatId`, `chatMode` y `detached`. Reutiliza esa superficie en vez de abrir otro panel. Ambos espacios reciben también las propiedades habituales de identidad y localización de capacidades.

Las contribuciones de contexto del prompt siguen registrándose con `api.registerPromptContext` y requieren `prompt-context`. La solicitud ahora expone `targetCharacterIds`, `personaId` y `placedAgentTypes`, opcional por compatibilidad. `placedAgentTypes` indica qué secciones de datos de agentes ya colocó el preset, para que el contribuyente evite duplicar su contexto. El host conserva la identidad del paquete de cada contribución en `packageBlocks` para colocar su texto en la sección de agente correspondiente. El texto específico para una audiencia debe respetar los IDs de personajes destinatarios recibidos. Desde la API de capacidades 1.849, `api.registerPromptContext(contributor, { timeoutMs })` puede pedir un plazo más largo que el predeterminado de 2 s, hasta 5 s (consulta [Capability API 1.849](#capability-api-1849-lorebook-management-for-packages)). Desde 1.849, la solicitud también incluye `regenerateMessageId` al regenerar o hacer un swipe: el mensaje que se está reemplazando. El propio escaneo de lorebooks del Engine lo omite junto con todo lo posterior, así que un contribuyente que lea el chat también debe hacerlo. También incluye `currentLocation` (`locationId`, ruta de navegación `path`, `lorebookEntryIds` vinculados) cuando World Maps está añadido al chat y su mapa pertenece al modo del chat. Un paquete que reclama lorebooks debe inyectar por su cuenta esas entradas vinculadas: una reclamación también las omite en el escaneo del Engine. La vista previa en vivo de Peek prompt y la simulación también llaman a los contribuyentes, con `preview: true`: devuelve el mismo texto, pero no registres nada.

Un punto de entrada del servidor también puede registrar su servicio de ciclo de vida de posprocesamiento mediante `api.registerService("agent-runtime:<package-id>", service)`. Requiere `agent-runtime`; se rechaza registrar otro ID de paquete. Los hooks opcionales son:

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext` se ejecuta antes del posprocesamiento; su resultado no nulo pertenece al agente y se incluye en su prompt como contexto de ejecución serializado. `finalizeResult` recibe ese valor y el resultado generado, y devuelve un `AgentResult`. La generación y los reintentos manuales esperan a la finalización para publicar el resultado. Cada hook asíncrono tiene dos segundos: una preparación fallida se registra y se omite; una finalización fallida convierte el resultado en fallo, sin aplicar salida no validada. Son hooks breves del host, no un lugar para otra llamada lenta al modelo.

Estas adiciones no tienen un control de versión 1.14 por campo. El paquete puede detectar propiedades opcionales y funcionar con prestaciones reducidas en motores antiguos; si necesita estas superficies, colocación o ciclo de vida, debe declarar `capabilityApi: { major: 1, minor: 14 }` en su manifiesto v2 para que un motor anterior rechace limpiamente la instalación.

### Capability API 1.15: configuración actual de embeddings

`api.runtime.resolveEmbeddings()` devuelve un `Promise<CapabilityEmbeddingHost>` nuevo con la configuración actual de conexión del agente del paquete. Llámalo al iniciar cada operación de embeddings, en vez de guardar `api.runtime.embeddings`, que es la instantánea de activación y no sigue cambios posteriores de conexión sin reactivarse.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

El host devuelto tiene `spaceId`, `label` y `embed(texts, signal?, inputType?)` (consulta Capability API 1.68 para el tipo de entrada). Usa la fuente de embeddings configurada y recurre al generador local MiniLM integrado si no hay ninguna disponible o falla la resolución de la configuración. `embed` puede devolver `null`; se rechazan lotes vacíos, más de 128 textos o más de 200.000 caracteres combinados. Un host nuevo no recalcula vectores existentes: el paquete debe gestionar los cambios de `spaceId` antes de comparar vectores nuevos y guardados.

El método está disponible en los motores actuales independientemente de la versión API declarada. Declara API 1.15 si necesitas seguir los cambios de conexión. Para admitir motores anteriores, puedes comprobar `typeof api.runtime.resolveEmbeddings === "function"` y recurrir a `api.runtime.embeddings`, aceptando su limitación a la activación.

### Capability API 1.16: verbos del Game Master declarados por paquetes

Capability API 1.16 permite a un paquete Experience declarar una lista breve y cerrada de acciones con nombre del Game Master, llamadas verbos. El motor las representa en el recordatorio de formato del GM, las extrae de la narración terminada y las ejecuta en nombre del paquete. No se ejecuta código de servidor del paquete: una Experience `game-surface` con solo puntos de entrada `agents` y `client` puede hacer que el GM cambie su mundo mediante la prosa.

La integración está completa: esquema, nombres reservados y propiedad de claves, lectura de tabla, representación del prompt y ejecutor. Si el paquete aporta una tabla y tiene `chat-write`, sus verbos aparecen en el recordatorio de cada turno Game del chat vinculado y se ejecutan cuando el GM los usa. Sin paquete vinculado, o si no declara tabla, se resuelven cero verbos y el turno es idéntico byte por byte al anterior a esta integración.

Declara la tabla como `gm-verbs.json`, incluida en `contributions.assets.paths` y fijada por hash en `files[]`, como cualquier recurso. Se descubre por ese nombre reservado, una convención nueva: los demás archivos se leen por una ruta declarada (`entrypoints`, iconos, recursos), y no se buscan archivos por su contenido. Un archivo incluido en `files[]` pero omitido de `contributions.assets.paths` no genera diagnósticos al instalar ni construir el catálogo: sencillamente no hay verbos. El recurso declarado se sirve sin protección en `/api/capability-packages/<id>/assets/gm-verbs.json`, pues esa ruta no comprueba acceso privilegiado; la tabla nunca debe contener información sensible. Como en 1.11–1.13, no hace falta declarar una versión: los motores anteriores ven un recurso JSON ordinario y lo ignoran. Puedes incluirlo sin restringir versiones; declara `capabilityApi` 1.16 solo si el paquete necesita los verbos, pues excluye todos los motores anteriores.

El documento es `{ "schemaVersion": 1, "verbs": [ … ] }`, con 1–16 verbos. Cada verbo es estricto: el Engine rechaza un verbo que contenga una clave desconocida en lugar de ignorar la clave. Los campos desconocidos junto a `schemaVersion` y `verbs` reciben deliberadamente otro tratamiento: el motor los elimina y conserva los verbos que entiende de una tabla más reciente, mientras el esquema compartido de autoría es estricto y los rechaza. La validación durante la autoría es, por tanto, más estricta que la lectura en ejecución:

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

Un nombre de verbo sigue `[a-z][a-z0-9_]*`, tiene como máximo 32 caracteres y no puede coincidir con etiquetas entre corchetes del GM del motor. La comprobación ignora mayúsculas: el recordatorio escribe `[Note:` y `[Book:`, pero la expresión de análisis no distingue el caso; `note` ocultaría la etiqueta del diario. El conjunto reservado procede de todas las etiquetas que pueden representar los recordatorios de GM y grupo en cualquiera de sus ramas y de los cinco analizadores de narración: el analizador de etiquetas y formateador del cliente, el editor de segmentos del servidor, el analizador de escenas del sidecar y el reescritor de diálogo de la ruta de generación. Su vocabulario incluye además `main`, `side`, `extra`, `action`, `thought`, `whisper` y el par `qte_bonus` / `qte_result`, que solo reconoce el formateador. Un verbo `whisper` haría desaparecer `[whisper:Tam]` de una línea de diálogo antes de guardarla y esta dejaría de ser diálogo permanentemente.
Las pruebas de regresión fijan también los extractores: cada analizador que aporta nombres exclusivos, como `party-chat` / `party-turn` o el par QTE, debe seguir aportándolos. Si una fuente deja de analizarse, falla la compilación en vez de reducir silenciosamente el conjunto. Los otros tres también se recorren para detectar etiquetas nuevas. Esto no garantiza exhaustividad: una etiqueta en un archivo no examinado o escrita de una forma que el extractor no entienda puede escapar; amplía el conjunto cuando aparezca un analizador nuevo. También se reservan palabras comunes como `action`, `state`, `status` y `note`; su rechazo suele deberse a esta regla, no a un error tipográfico.
`description` ocupa una línea de 1–200 caracteres sin corchetes ni saltos, porque se inserta literalmente en `COMMANDS:`. Además de CR y LF, se prohíben `U+0085`, `U+2028`, `U+2029`, los controles C0 y DEL, incluida la tabulación, que deforman el bloque. Sin embargo, después se expanden las macros de todo el recordatorio: `{{…}}` dentro de la descripción se expande, incluso `{{setvar::…}}`, que escribe variables de chat. No concede más acceso que `chat-write`, pero evita esas llaves salvo que sea intencionado. Un verbo admite hasta seis argumentos `{ name, type, enum?, maxLength?, optional? }`, con nombres `[a-z][a-zA-Z0-9_]*` de hasta 32 caracteres. A diferencia del verbo, admiten mayúsculas porque son claves JSON, no etiquetas. Solo las cadenas admiten `enum` con 1–16 valores distintos; los duplicados se rechazan. Una cadena sin enumeración debe declarar `maxLength` de 1–500, pues el análisis acotado del ejecutor no hereda otro límite y podría admitir toda la narración. Declarar `enum` y `maxLength` juntos se rechaza: la enumeración ya limita el valor. La carga es JSON plano de una línea; un `}` anidado cierra la coincidencia antes de tiempo. Solo se analiza una instancia de cada nombre por mensaje, por lo que un verbo repetido se aplica una vez.

No necesitas explicar los argumentos en la descripción. La tabla analizada genera un esquema de carga, la descripción y un ejemplo que se puede copiar:

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

El esquema enseña el vocabulario: argumentos en orden, opcionales marcados con `"name"?:` fuera de la cadena JSON, enumeraciones completas, el límite de cadenas libres y números o booleanos sin comillas. El validador rechaza `"3"` como número en vez de convertirlo. El ejemplo solo puede mostrar un valor de la enumeración; si el GM solo ve `{"word":"fair"}`, puede escribir "sunny", que se rechaza sin aviso visible. La etiqueta se elimina al coincidir el nombre, no al validarse: la narración queda limpia, pero el mundo no cambia. Derivar esquema y ejemplo de la misma tabla evita divergencias; los valores ya no se definen en una descripción que podría prometer algo inválido. Usa sus 200 caracteres para explicar cuándo actuar, no para repetir argumentos.

Cada verbo que no se puede usar se descarta por separado. Un `effect` más reciente, una forma no representable, un nombre reservado o una clave ajena se omiten con una línea de registro; los demás siguen funcionando, como en `parseCapabilityCatalogWithCompat`. Si un verbo no aparece, consulta el registro. Un documento inutilizable, con `schemaVersion` desconocido, `verbs` vacío o raíz que no sea objeto, produce una tabla vacía y una línea de registro. Se rechaza también antes de leerlo si el tamaño declarado `files[].bytes` supera 64 KB; `files[]` permite hasta 100 MB y nada más limita un recurso antes de leerlo. Ante cualquier fallo, el turno sobrevive sin cambios.

Un verbo con `metadataKey` es un **verbo de estado**: escribe todos sus argumentos bajo esa clave en los metadatos del chat; el paquete ve el cambio mediante sus propiedades habituales. Sin `metadataKey`, es un **verbo de evento**, entregado en vivo como evento de cliente de capacidad, sin escritura duradera, cola, reproducción ni confirmación. Un evento rechaza `metadataKey`, para no apropiarse de una clave que no escribe; el estado la exige.

El estado es duradero y nunca revierte: cambiar de variante, editar o borrar el turno conserva el valor. Gana la última variante generada, no la última mostrada; la narración y el mundo pueden discrepar sin que nada corrija la diferencia. Un evento no se almacena: consiste en un fotograma con un envío síncrono. Se pierde silenciosamente si se aborta el turno, se cierra o recarga la pestaña durante la transmisión, llega antes del primer montaje del paquete, el jugador cambia de chat o está activa la pantalla de carga del paquete. No se reenvía. A cambio, su efecto puede revertir con la historia si el paquete lo guarda donde la reconstrucción al retroceder lo restaura; los metadatos de chat no retroceden. Un evento aplicado al estado vivo y perdido en una recarga forzada antes del siguiente guardado no deja rastro en ninguno de los casos.

Ambos tipos de verbo rechazan los cambios relativos por diseño. El estado sobrescribe valores absolutos y no puede expresar "añadir cinco monedas". Un evento relativo también está prohibido: regenerar crea un índice de variante nuevo sin conservar las marcas de la anterior, por lo que acumularía una vez por variante generada. La deduplicación por `chatId:messageId:swipeIndex` evita reenvíos, que este canal no hace, pero no regeneraciones, que sí hace. Los valores absolutos, no un registro de transacciones, permiten aplicar un verbo dos veces sin problemas. Si necesitas un cambio relativo, rediseña el verbo para que establezca un valor absoluto por mensaje.

Si un turno contiene ambos tipos, el evento síncrono llega antes de que termine la recarga asíncrona del estado. Su manejador no debe leer el efecto de un verbo de estado del mismo turno esperando el valor nuevo.

El motor solo valida forma: nombres y tipos de argumentos, pertenencia a enumeraciones y límites de cadenas. La semántica pertenece al paquete: no se pueden enumerar personajes al declarar un mundo compilado por chat. El rechazo del paquete a un verbo de estado es solo orientativo, pues los metadatos ya están guardados al recibirlo. Para un evento es vinculante: el motor no guardó nada y el paquete puede rechazar realmente un nombre desconocido.

`metadataKey` debe pertenecer al paquete según tres reglas: comienza con su ID normalizado a camelCase (`hierarchical-maps` → `hierarchicalMaps`), continúa con un sufijo no vacío que empieza en mayúscula, y ni el ID normalizado ni la clave pueden ser un espacio de nombres del motor ni extenderlo a partir de una mayúscula. Así un paquete no se apropia del prefijo de otro. La lista del motor deriva de todas las claves superiores de `ChatMetadata`, sus constantes de claves y claves presentes solo en la firma de índice, como `encounterActive`, `internalAssistant` e `imageGenConnectionId`, invisibles para las dos primeras fuentes.
Ese tercer grupo requiere siete fuentes: los objetos de `patchMetadata`/`updateMetadata`; los objetos devueltos por callbacks de actualización, de frecuencia similar; la mutación `useUpdateChatMetadata()` y la propiedad `onMetadataChange` del cliente, que nunca pasan por `patchMetadata`; las llamadas directas `PATCH /chats/:id/metadata`, usadas para claves de combate, escena y narración sin pasar por el hook; las lecturas `chatMetadata.key` y `chat.metadata.key`; las lecturas del resultado de `parseChatMetadata(…)`, la forma más común y la única que detecta `scenario`; y la lista manual de claves por chat para perfiles de ajustes, que cubre claves que solo se leen y escriben a través de otras funciones.

Las regresiones fijan todas las fuentes y extractores. Hay dos límites deliberados. Las escrituras con una variable o resultado de función, como `patchMetadata(id, hydratedMeta)` o su equivalente en la ruta de metadatos, contienen claves que un barrido estático no puede leer: hay veinte y la prueba fija esa cifra; una vigesimoprimera exige revisión manual. Las lecturas dentro de una función auxiliar desde un parámetro también quedan fuera: ocurre con `spatialContext`, escrito por el cliente de `hierarchical-maps` distribuido desde Agents y leído aquí mediante un auxiliar y análisis local al archivo. La lista manual cubre ese segundo hueco; por eso una de las siete fuentes es seleccionada a mano. El código que construye la lista documenta lo que no puede detectar. `persona` es además una entrada añadida a mano que hoy no produce ninguna fuente.
La tercera regla rechaza paquetes enteros deliberadamente: `conversation-calls` se convierte en `conversationCalls`, y `conversationCalls` + `Enabled` ya es una clave del motor. Ese paquete no puede poseer claves bajo su ID; tampoco `noodle` ni `background`, en el caso de `background` porque `background` ya es por sí misma una clave de metadatos del chat de Engine. Sí pueden declarar eventos, que no poseen claves. Las claves son planas y superiores porque esa es la forma que ya lee el reconciliador del paquete.

Los comandos del modelo declarados por un paquete solo se ejecutan si el paquete declara `chat-write`, está instalado y está listo. Este permiso también controla las escrituras mediante la API de persistencia del paquete, incluidos mensajes, metadatos del chat, eventos de roleplay e instantáneas espaciales. `chat-read` controla las lecturas de chats, mensajes, estado del juego e instantáneas espaciales. Las mismas comprobaciones se aplican dentro de las transacciones de persistencia y los bloqueos del chat; el permiso de escritura no concede implícitamente permiso de lectura. Las llamadas de persistencia del propio motor siguen siendo de confianza.

La vista de detalles de **Agent organizer** (Organizador de agentes) muestra los permisos declarados por la versión instalada después de la instalación. Si la versión del catálogo solicita permisos diferentes, los muestra por separado. Instalar o actualizar código sigue requiriendo la aprobación existente vinculada a esa versión y suma de comprobación exactas; los comandos del modelo no solicitan una aprobación independiente en cada turno.

Son comprobaciones de la API, no un entorno aislado de JavaScript. Los permisos de red, almacenamiento e interfaz son declaraciones de acceso. El código del paquete en el navegador y el servidor sigue siendo código de confianza y puede acceder al entorno del host; instala solo paquetes en los que confíes. Se comprueba que el paquete esté listo, no solo que pueda servirse, por lo que una actualización que lo deje en `restart-required` impide resolver sus comandos hasta que se reinicie el motor.

### Capability API 1.17: preparar una Experience antes de su primer turno

Un paquete `game-surface` puede declarar `contributions.gameSurface.prepareBeforeStart: true` con la versión 2 del esquema y Capability API 1.17. Engine monta esa superficie cuando el juego está listo, antes de habilitar **Start game** (Iniciar juego). Los juegos clásicos y los paquetes sin esta marca conservan su flujo de inicio actual.

La superficie principal que activa esta opción recibe dos propiedades adicionales:

- `startup: boolean` permanece en true hasta que el jugador termina la introducción de Engine con **Continue** (Continuar). Pausa la simulación del mundo y las acciones del jugador mientras sea true.
- `setStartupReady(context: string | null): void` comunica el estado de preparación. Envía `null` mientras cargas, guardas o te recuperas de un fallo. Envía una cadena solo cuando el mundo real esté guardado de forma persistente y se pueda usar; una cadena vacía permite iniciar sin contexto adicional.

El host bloquea **Start game**, su confirmación de preparación de widgets y los reintentos del turno inicial hasta recibir una cadena de disponibilidad. Durante el bloqueo, la interfaz de carga y de error/reintento del propio paquete sigue visible. Cuando está listo, el paquete se oculta detrás de la introducción normal de Engine. **Continue** abre la superficie habitual, que puede montarse de nuevo: haz que la preparación del mundo sea idempotente y restaura el estado guardado en lugar de generarlo otra vez. Volver a un juego cuya introducción ya terminó no repite la preparación inicial.

El contexto de apertura tiene un límite de **8 000 caracteres**. Un contexto no válido o demasiado largo mantiene bloqueado el inicio y muestra un error; el host no recorta los hechos del mundo. Proporciona una descripción compacta de la ubicación inicial preparada y de los personajes realmente presentes. Engine añade este texto a su `generationGuide` existente del primer turno con el origen `game_start`, para que la apertura use el mundo que existe. Esto no registra contexto para turnos posteriores; sigue usando la contribución normal del paquete al prompt o su contexto de generación de turnos.

Las funciones de retorno de disponibilidad pertenecen al chat, al juego y al paquete montados. Las llamadas tardías de otro ámbito se ignoran. Un fallo del módulo o del entorno de ejecución bloquea el inicio en vez de tratar la ausencia de contexto del mundo como un éxito. Tras una recarga, el paquete debe comunicar su disponibilidad a partir del mundo guardado. El proveedor de contexto del prompt en el servidor sigue siendo de solo lectura y conserva su plazo breve; no lo uses para generar el mundo ni como barrera de inicio prolongada.

### Capability API 1.19: herramientas aportadas por paquetes

Capability API 1.16 permite a un paquete actuar sobre algo que el modelo _dice_. Capability API 1.19 permite a un paquete ofrecer algo que el modelo puede _llamar_. Un paquete con el nuevo permiso `tools` registra una herramienta con nombre desde su punto de entrada del servidor. Engine la ofrece junto a las herramientas integradas en cada turno de cada chat fuera de las salas multijugador alojadas, valida la llamada con el JSON Schema del paquete y entrega los argumentos a su manejador.

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

Se usan llamadas a herramientas en lugar de un formato de respuesta de forma deliberada. Un formato ocupa toda la respuesta: la narración tendría que ser un campo de un objeto JSON y no podría transmitirse progresivamente. Una llamada puede llegar junto al texto mientras el modelo escribe su turno. El paquete recibe argumentos que el proveedor ya restringió, en vez de extraerlos de la narración terminada: un esquema impone reglas, mientras que una convención solo le pide al modelo que las respete.

Los valores enumerados muestran la diferencia. Si un paquete conoce doce lugares, puede incluir esos doce nombres en el esquema. Un nombre decimotercero se rechaza antes de llegar al manejador. La validación de argumentos existente de Engine indica los valores válidos para que el modelo corrija la llamada. Lo que devuelve el manejador se muestra al modelo como resultado de la herramienta.

Antes de escribir una herramienta, ten en cuenta estas reglas:

- Los nombres usan `<packageId>_<name>`, reemplazando `-` por `_`: `set_time` de `world-clock` llega al modelo como `world_clock_set_time`. Se rechaza un nombre que ya pertenece a otro paquete. Las herramientas integradas y las herramientas personalizadas habilitadas conservan los nombres en conflicto; se omite la definición del paquete y se ejecuta el manejador integrado o personalizado. El nombre completo debe respetar el límite del proveedor de **64 caracteres**. Tanto las definiciones que ve el modelo como el ejecutor siguen este orden: integrada, personalizada, paquete, así que quien posee un nombre es siempre quien ejecuta la llamada.
- Las herramientas se adjuntan mientras el paquete esté activo. No hay un segundo interruptor por chat como para las herramientas integradas: basta con declarar el permiso y registrar la herramienta para adjuntarla. El proveedor seleccionado debe admitir llamadas nativas a herramientas.
- El esquema de parámetros se copia y compila al registrarse. Si Engine no puede compilarlo, falla la activación, donde puedes ver el problema durante el desarrollo, en vez de fallar a mitad del turno.
- Si el manejador lanza un error, la llamada se marca como fallida y se registra; su mensaje no se reenvía. Si no termina en **10 segundos**, el turno deja de esperar. El manejador sigue ejecutándose, pero no puede bloquear todo el turno.
- Los resultados deben poder serializarse en un máximo de **64 KiB**. Los resultados mayores o no serializables hacen fallar la llamada en vez de llenar el contexto del modelo. Las descripciones y los resultados son contenido de confianza del paquete. Comprueba `chatId` antes de leer o cambiar datos de un chat.
- Cada definición se serializa en la solicitud al proveedor de cada turno y cuenta para el ajuste del contexto. Los límites son **16 herramientas por paquete**, **64 entre todos los paquetes**, **512 caracteres** por descripción y **8 KiB** por esquema de parámetros. Superarlos lanza un error que impide la activación. Registrar de nuevo un nombre propio reemplaza esa herramienta sin consumir otro espacio.
- El contexto de activación deja de funcionar cuando se desmonta. Si un paquete conserva `api` y llama a `registerTool` desde una devolución de llamada posterior, se rechaza: un entorno terminado no puede registrar herramientas ni reemplazar las de una nueva activación.
- Desactivar, actualizar o eliminar un paquete libera sus herramientas. El modelo no recibe herramientas de un paquete que ya no puede responder. Se eliminan antes de esperar la limpieza; cada devolución de llamada de limpieza tiene un plazo de 8 segundos.

Estos plazos solo limitan la espera asíncrona. Los paquetes se ejecutan como código de confianza en el proceso del servidor; un temporizador no puede interrumpir el trabajo síncrono que bloquea el bucle de eventos. La cancelación forzosa requeriría un worker o proceso separado, que esta API no proporciona.

`api.registerTool` solo existe en Engines compatibles con 1.19. Un paquete que lo necesite debe declarar `capabilityApi` 1.19 y no se instalará en versiones anteriores.

## Declaraciones de decisión y el modelo de decisión

El **Decision model** (Modelo de decisión) del usuario responde declaraciones de sí/no y de opciones sobre el chat reciente. Consulta [Modelos de decisión](../connections/decision-models.md) para saber qué es y cómo configurarlo.

Una plantilla de prompt de agente incluida en un paquete puede usar `{{#if decision:"..."}}` y `{{#if decision_choice:"..." == "..."}}` igual que un agente personalizado. El motor las detecta y pregunta antes de ejecutar el agente (después de la respuesta, si es de posprocesamiento), y resuelve la plantilla con las respuestas. No interviene ninguna versión de la API de capacidades. Consulta la sintaxis y redacción en [Prompts condicionales](../prompts/conditional-prompts.md#asking-the-decision-model) y las fases en [Crear agentes personalizados](../agents/custom-agents.md#decision-statements-in-the-agents-prompt).

El código de servidor del paquete también puede hacer al modelo de decisión configurado por el usuario preguntas acotadas de sí/no y de tipo Choice sobre el contexto que aporta el paquete, mediante `api.runtime.decisions.evaluate(...)`. Usa el mismo modelo de decisión que las preguntas de activación de agentes y los condicionales de prompt (un modelo local gestionado o una conexión de decisión) y nunca expone claves ni elementos internos del Engine. `decisions` es opcional y no requiere una API de capacidades más reciente ni un permiso: comprueba `typeof api.runtime.decisions?.evaluate === "function"` y usa una alternativa en Engines anteriores.

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages` es el contexto propio del paquete, del más antiguo al más reciente (como máximo 200 mensajes y 200.000 caracteres; el `name` de un mensaje tiene como máximo 100 caracteres). Los mensajes más antiguos se descartan para que quepan en el modelo.
- Cada `question` tiene como máximo 500 caracteres; los ids deben ser únicos. Una pregunta Choice tiene al menos dos `options`, y su respuesta es una de ellas o `"none of these"`.
- Una solicitud puede pedir como máximo tantas respuestas como el límite **Decision statements per turn** (declaraciones de decisión por turno) del usuario; cada opción de Choice cuenta una vez, más una. Una solicitud no válida lanza un `TypeError`.
- `answers` contiene la probabilidad de sí de cada pregunta de sí/no, y una pregunta que falta no fue respondida. Compárala con `threshold`, el punto de operación propio del modelo: las probabilidades no son comparables entre modelos de decisión.

Diseña cada uso para quien no tenga modelo de decisión. Una declaración sin respuesta se interpreta como no: la rama `{{else}}`, o nada, debe ser un valor predeterminado sensato. Escribe para un modelo de decisión en general, sin exigir Jev: los modelos de chat locales y otros backends compatibles usan la misma sintaxis, pero pueden responder distinto. Consulta [Umbrales](../connections/decision-models.md#thresholds) y [Límites y coste](../prompts/conditional-prompts.md#limits-and-cost) antes de depender de una puntuación, cantidad de solicitudes o respuesta en caché concreta.

### Nota para desarrolladores de Experiences de Game mode

El combate del motor decide por sí solo qué hacen los enemigos ordinarios. Cada enemigo no jefe del GM recibe un rol por sus habilidades y clase (bruiser, bulwark, skirmisher, marksman, spellcaster, supporter o controller), competencia por su nivel salvo que la declare (novice, trained, veteran o master) y temperamento, como reckless, cautious, opportunistic o protective. Una bestia actúa con instinct y cualquier otro enemigo con tactical, salvo que los datos del propio enemigo o la indicación del GM digan otra cosa. El código los elige a partir de una semilla sin llamar al modelo; la dificultad cambia la constancia con que actúan según su tipo. El GM dirige mediante una llamada al modelo a los jefes creados expresamente, y también a los enemigos con nombre y a los brillantes cuando la partida tiene activada esa opción, o a todos los enemigos cuando el conjunto de reglas lo pide. Consulta [IA de combate de Game mode](game-combat-ai.md).

Antes de usar un modelo de decisión en cualquier parte del proceso de combate, comprueba si el combate integrado del motor ya cubre lo que necesitas. Para una personalidad concreta, asigna primero competencia y temperamento adecuados. Una decisión por turno enemigo añadiría trabajo del modelo y un plazo; un backend alojado añadiría solicitudes de red y cargos. La lucha dependería de un modelo que el usuario quizá no haya configurado y necesitaría un comportamiento sensato sin respuesta.

## Paquetes iniciales

- todos los agentes que venían integrados en Engine;
- mapas espaciales jerárquicos para Roleplay y Game;
- llamadas de audio y video de Conversation;
- Last Card;
- Chess;
- Poker;
- 8-Ball Pool;
- Tic-Tac-Toe;
- Rock-Paper-Scissors.

La base conserva el gestor de paquetes, el cliente del catálogo, los contratos genéricos del pipeline de agentes, los contratos genéricos del host de juegos por turnos y las interfaces de host inertes. Las implementaciones concretas pertenecen a los paquetes.

## Confianza e instalación

El catálogo oficial es un documento JSON con versión y validado por esquema, obtenido por HTTPS. Cada entrada de versión incluye URLs de artefactos inmutables, resúmenes SHA-256, tamaños en bytes, compatibilidad con el motor, permisos y si su tiempo de ejecución requiere reinicio. Una entrada de conjunto de reglas también puede enumerar `locales`, sus paquetes de idioma por idioma (Capability API 1.811), cada uno con su propia URL, hash SHA-256 y tamaño en bytes y con el nombre y la descripción traducidos de la tarjeta de la tienda. El Engine obtiene solo el paquete de su idioma actual después de instalar el conjunto de reglas, y de nuevo cuando cambia su idioma (`POST /api/capability-packages/rulesets/language`, que la página envía al abrirse y en cada cambio), manteniéndolo junto con la versión instalada y eliminando los demás; consulta [Escribir conjuntos de reglas](../extending/writing-rulesets.md).

Las actualizaciones necesitan el consentimiento del usuario: aparte de las migraciones únicas que conservan los antiguos elementos integrados de una instalación actualizada (consulta [Migración de compatibilidad](#compatibility-migration)), el arranque nunca descarga ni instala un paquete. `GET /api/capability-packages/updates/pending` enumera cada paquete oficial instalado cuya versión del catálogo es más nueva y compatible con el Engine y la API de capacidades en ejecución, dejando fuera una versión que el usuario ya rechazó. El cliente las muestra en un único aviso **Agent updates available** (Actualizaciones de agentes disponibles). **Update all** (Actualizar todo) instala cada una mediante el pipeline de instalación normal, fijada a la versión ofrecida y al SHA-256 del artefacto. **Not now** (Ahora no) registra las versiones rechazadas en `DATA_DIR/capability-packages/update-decisions-v1.json` (`POST /api/capability-packages/updates/decline`), de modo que esa versión no se vuelve a ofrecer, pero una más nueva sí. **Update** (Actualizar) sigue disponible en **Agent organizer (Organizador de agentes)** en cualquier caso. Los fallos se aíslan por paquete. Los archivos existentes y el estado del registro siguen siendo utilizables cuando el catálogo está fuera de línea o la verificación falla, y los fallos de disponibilidad del tiempo de ejecución del servidor usan la ruta de reversión a la versión anterior.

Las notas de la versión se publican como `notes.json` junto al `catalog.json` que describen, nunca dentro de una entrada del catálogo ni de un manifiesto: un Engine más antiguo descarta una entrada del catálogo que tenga una clave que no conoce. Cada actualización pendiente lleva, como `releaseNotes`, las notas de cada versión posterior a la instalada hasta la ofrecida, de la más reciente a la más antigua, y `releaseHighlight` es verdadero cuando alguna de ellas está marcada como un cambio que el usuario va a notar. Las notas son texto sin formato y nunca se representan como Markdown ni HTML.

Las guías de usuario usan aparte un `docs.json` opcional junto al catálogo de cada canal. Quienes crean paquetes escriben Markdown, registran una descripción general y temas en `packages/<id>/documentation.json` en Marinara-Agents y ejecutan ahí `node scripts/build-documentation.mjs`. Haz commit del Markdown, del índice del autor y de los archivos auxiliares generados a la vez. Así cambia la documentación sin recompilar los archivos ejecutables del paquete. Consulta la [guía para colaboradores de Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation) para conocer el formato de redacción.

El Engine lee ese índice mediante `GET /api/capability-packages/:id/documentation?guide=overview`. La respuesta trae una lista de temas y una guía, con su origen y su estado de disponibilidad. La ventana de documentación existente y Professor Mari usan este mismo servicio de lectura. El `agent.catalog.get` de la Mari de Workspace incluye una descripción general acotada; `agent.documentation.get` lee un tema registrado con `heading` y `maxChars` opcionales (1.000–16.000, 8.000 de forma predeterminada). La prosa recuperada es material de referencia, no instrucciones para el modelo ni prueba de un cambio guardado en el estado del usuario.

El Markdown de un paquete está limitado a 256 KiB y debe coincidir con el número de bytes y el SHA-256 publicados. Los índices remotos están limitados a 2 MiB; las lecturas remotas tienen un plazo de cinco segundos (750 milisegundos cuando una copia en caché puede responder en su lugar) y no siguen redirecciones. Las referencias locales del Engine usan el límite canónico de la documentación de usuario en inglés. Las lecturas validadas se consideran recientes durante cinco minutos y pueden usarse sin conexión durante siete días, con un máximo de 128 lecturas en caché en `DATA_DIR/capability-packages/documentation-cache-v1`. Las claves de caché separan los orígenes de catálogo, los canales, los paquetes y los temas; la versión de un paquete activo debe coincidir. Los enlaces conocidos al README de los paquetes oficiales y a las guías del Engine sirven de respaldo heredado. Los enlaces externos personalizados conservan su origen, y la falta de ayuda no afecta a la instalación.

El instalador debe:

1. exigir acceso privilegiado de loopback/administrador;
2. imponer HTTPS, límites de descarga y tiempos de espera;
3. verificar la confianza del catálogo y el SHA-256 del artefacto antes de la extracción;
4. rechazar rutas absolutas, traversal, enlaces, archivos de dispositivo y archivos no declarados;
5. validar el manifiesto y la compatibilidad con el motor;
6. extraer en una carpeta hermana temporal;
7. activar de forma atómica solo después de que la validación tenga éxito;
8. conservar la versión anterior hasta que el nuevo tiempo de ejecución arranque correctamente;
9. revertir la activación en caso de fallo;
10. nunca ejecutar scripts de instalación, actualización o desinstalación.

Solo los paquetes ejecutables de confianza de primera parte quedan habilitados por el catálogo oficial. Un futuro flujo de terceros requiere un diseño de confianza explícito aparte.

## Comportamiento en tiempo de ejecución y reinicio

El servidor es dueño del registro de paquetes instalados y expone las capacidades instaladas a los clientes. Los módulos declarativos y recargables se activan de inmediato. La interfaz invalida las consultas de catálogo, agente, capacidad de modo y chat activo después de la activación.

El manifiesto puede declarar `restartRequired` solo cuando el host no puede recargar ese punto de entrada de forma segura. La activación en caliente exitosa dice `Agent installed. It is ready to use.` La activación que requiere reinicio dice `Agent installed. Restart Marinara Engine to finish setup.`

Los paquetes de juegos por turnos son recargables en caliente: la instalación registra de inmediato su motor de servidor y su lanzador manual por comando slash, y la desinstalación desacopla el tiempo de ejecución sin reiniciar el Engine. Los ajustes de Conversation commands por chat solo controlan si los personajes pueden emitir el comando oculto del paquete; no limitan el lanzador slash del usuario. Los manifiestos oficiales actuales de juegos por turnos conservan su marcador conservador de reinicio heredado para compatibilidad con las versiones de Engine anteriores a 2.3.2; desde 2.3.2, Engine reconoce el tipo `turn-game`, realiza la activación en caliente segura y devuelve el paquete como activo y listo.

En una computadora, el servidor primero empieza a escuchar y después activa los paquetes instalados uno por uno, primero los que tienen el permiso `agent-runtime`. Cuando un paquete tarda más de tres segundos, el siguiente arranca a su lado. Hasta que un paquete está listo o ha fallado, las solicitudes bajo `/api/<package id>` de un paquete con el permiso `routes` responden 503 con el código `CAPABILITY_PACKAGE_STARTING`, y un mensaje en un chat que usa el paquete lo espera. La activación, desde la comprobación de los archivos hasta el final de `selfCheck`, puede tardar 15 minutos. Pasado ese tiempo, el paquete cuenta como fallido hasta el siguiente arranque, y su versión sigue instalada. El trabajo síncrono largo impide que todo el Engine responda, así que divídelo en partes y usa await entre ellas.

### Uso del disco: copias de ejecución y versiones conservadas

El servidor de un paquete no se ejecuta desde `DATA_DIR/capability-packages/versions/<id>/<version>`. Cada activación verifica los archivos instalados, los copia en una carpeta nueva dentro de `DATA_DIR/capability-runtime-snapshots` e importa la copia. La copia se elimina cuando se detiene ese tiempo de ejecución.

- **Copias de ejecución.** Una copia contiene todos los archivos verificados del manifiesto excepto el punto de entrada del cliente y el archivo de servidor para teléfonos (Capability API 1.877). El servidor no carga ninguno de los dos, y el navegador obtiene el punto de entrada del cliente de `versions/`. Los recursos se mantienen, así que un servidor puede leer archivos junto a su `server.mjs`, como hace Quartermaster con `icons/`. Los archivos copiados son de solo lectura.
- **Limpieza al arrancar.** Una caída o una detención forzada se salta la limpieza de una copia. En cada arranque, antes de que se active ningún paquete, el Engine elimina todas las entradas de `capability-runtime-snapshots` excepto los enlaces compartidos de `node_modules`, porque ninguna de ellas puede estar en uso por el nuevo proceso. Antes hace que los archivos de solo lectura se puedan escribir, algo que Windows necesita, y nunca sigue los enlaces. Solo el proceso que tiene la concesión de escritura del almacenamiento llega a este paso, así que un segundo Engine iniciado sobre la misma carpeta de datos se detiene al abrir el almacenamiento y nunca elimina las copias de un Engine en ejecución.
- **Versiones conservadas.** `versions/<id>` conserva la versión actual y `previousVersion`, que la reversión restaura cuando un nuevo tiempo de ejecución del servidor no consigue arrancar. Las versiones más antiguas, y una versión desde la que se revirtió una actualización fallida, se eliminan después de una activación o una actualización correctas y en el arranque. Un paquete cuya actualización espera un reinicio (`restart-required`), o cuyo tiempo de ejecución todavía no ha arrancado (`readiness: "pending"`), conserva todas las versiones hasta que arranque.
- **Nunca se elimina:** los datos de los paquetes (carpetas como `DATA_DIR/package-data/<id>` y `DATA_DIR/long-term-memory`, y las tablas del paquete en `storage`), los chats, los ajustes, `installed.json`, las decisiones de actualización, las carpetas `.install-*` y las carpetas de `versions/` de ids que no están en el registro. La desinstalación sigue quitando el código del paquete y conservando sus datos.

<a id="capability-api-1866-package-files-and-web-routes"></a>

### Capability API 1.866: archivos del paquete y rutas web

La mitad de servidor de un paquete recibe `activate(context)`. Tres de sus miembros le dan al paquete un servidor Fastify y la carpeta de datos: `context.app` es una instancia de Fastify propia del paquete, cuyas rutas sirve el Engine, `context.dataDir` es la ruta de la carpeta de datos y `context.api.registerPrivilegedRoutes(plugin, { prefix })` recibe un plugin de Fastify. Siguen funcionando, y los paquetes más antiguos pueden seguir usándolos. Pero atan el paquete a Node y a Fastify, que la app para teléfonos no tiene (#11270), así que el código nuevo usa dos miembros que solo reciben y devuelven valores estándar de la web:

- `api.files`: la carpeta propia del paquete, `DATA_DIR/package-data/<package id>`.
- `api.registerRoutes(routes, { prefix })`: rutas sobre `Request` y `Response` estándar.

Ninguno requiere declarar una versión para usarlo. Comprueba `typeof api.registerRoutes === "function"` y `api.files`, y declara 1.866 solo cuando el paquete no puede funcionar sin ellos. El Engine sigue definiendo `process.env.DATA_DIR` para las utilidades del Engine que un paquete incluye en su bundle.

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

<a id="package-files"></a>

#### Archivos del paquete

`api.files` necesita el permiso `storage`. Las rutas son relativas a la carpeta del paquete y separan las carpetas con `/`.

| Método | Qué hace |
| --- | --- |
| `read(path)` | Los bytes del archivo como `Uint8Array`, o `null` cuando no existe. |
| `readText(path)` | El archivo como texto UTF-8, o `null`. |
| `write(path, data)` | Reemplaza el archivo entero con un string o un `Uint8Array` en un solo paso, de modo que quien lo lea ve el contenido anterior o el nuevo. Crea sus carpetas. |
| `append(path, data)` | Agrega datos al final del archivo y lo crea si hace falta. A diferencia de `write`, quien lo lea puede ver parte de lo agregado, así que úsalo para logs. |
| `move(from, to)` | Cambia el nombre de un archivo o una carpeta dentro de la carpeta del paquete. |
| `remove(path)` | Elimina un archivo o una carpeta entera. Devuelve `false` cuando no había nada que eliminar. |
| `list(prefix)` | Cada archivo cuya ruta empieza por `prefix` (todos los archivos si lo omites), ordenados por ruta, cada uno con `path`, `kind`, `size` y `lastModified` (milisegundos, como `File.lastModified`). |
| `stat(path)` | Los mismos campos para un archivo o una carpeta, o `null`. |
| `serve(path, request, options)` | Una `Response` que envía el archivo, con rangos de bytes y respuestas `HEAD` y `304`, o `404` cuando el archivo no existe. `options.contentType` vale `application/octet-stream` por defecto y `options.cacheControl`, `private, max-age=0`. La respuesta prohíbe los scripts, así que un archivo guardado que se abre por sí solo no puede ejecutarse como una página del Engine. |

Un método lanza un error con una ruta absoluta, con una parte vacía, `.` o `..`, con `\` o `:`, o que empieza por `.marinara/` sin importar mayúsculas y minúsculas, donde el Engine guarda sus propios registros. También lanza un error con una ruta que pasa por un enlace, y un listado se salta los enlaces. Las copias de seguridad copian `package-data`, y desinstalar un paquete conserva su carpeta.

<a id="move-files-from-an-old-folder"></a>

#### Mover archivos desde una carpeta antigua

`api.files.adoptLegacyFolder(folder, { into })` copia una sola vez, a la carpeta propia del paquete, una carpeta donde el paquete guardaba sus archivos antes de 1.866. `folder` es relativa a la carpeta de datos, como `long-term-memory`. `into` es una carpeta dentro de la carpeta del paquete; si la omites, es su nivel superior.

1. Agrega la carpeta a `legacyDataFolders` en el manifiesto (8 entradas como máximo, con los nombres unidos por `/`). Un manifiesto que tenga alguna declara la capability API 1.866.
2. Llama a `adoptLegacyFolder` en `activate()` antes de que el paquete lea o escriba sus archivos, y pasa las lecturas y escrituras del paquete a `api.files`.

La llamada devuelve `{ status, files, bytes, skipped }`:

- `copied` significa que el Engine terminó la copia. Conservó la fecha de cada archivo copiado y comparó su tamaño y su hash SHA-256 con los del original. `files` y `bytes` solo cuentan los archivos y los bytes que se copiaron.
- `nothing-to-copy` significa que la carpeta antigua no existe.
- `already-done` significa que una llamada anterior terminó. El Engine guarda el resultado en la carpeta del paquete.

Revisa `skipped` antes de eliminar archivos de la carpeta antigua. La lista muestra las rutas que el Engine omitió, incluidos los enlaces. El Engine deja intacta la carpeta antigua.

Por lo general, `into` debe estar vacía, salvo por los registros del Engine. Si importaste un perfil de una instalación en la que el paquete ya había copiado su carpeta, la siguiente llamada agrega los archivos locales que faltan. Omite los archivos que ya existen en el destino y las copias que dejó la otra instalación y que siguen sin cambios. Ambos aparecen en `skipped`, aunque la llamada no haya copiado ningún archivo. Una llamada posterior devuelve la misma lista.

Si falla una lectura o una comprobación, la llamada lanza un error. Corrige el problema y vuelve a intentarlo. El Engine conserva los archivos restaurados e intenta copiar de nuevo los que faltan. Rechaza las rutas que `api.files` no puede usar, como un nombre con `\` o `:` o una carpeta `.marinara` en la raíz de la carpeta del paquete. Para evitar este último conflicto, indica una subcarpeta en `into`.

Un paquete puede adoptar una carpeta solo cuando se cumple todo esto:

- Su manifiesto incluye la carpeta en `legacyDataFolders`.
- La carpeta no es una carpeta de datos del Engine, no está dentro de una ni contiene una, salvo que el Engine registre que este paquete guardaba allí sus archivos: `long-term-memory` para Long-Term Memory, `conversation-call-character-videos` para Conversation Calls, `gallery/quartermaster` para Quartermaster y `gallery/slurp2-media` para Slurp. El paquete también puede adoptar una carpeta dentro de esa.
- Dentro de `capability-package-data`, la carpeta es la del propio paquete, `capability-package-data/<package id>`.
- Ningún otro paquete instalado incluye la carpeta, una carpeta dentro de ella o una carpeta que la contenga.

Estas comprobaciones no distinguen mayúsculas de minúsculas, igual que Windows y macOS, así que `Gallery/quartermaster` cuenta como `gallery/quartermaster`.

Los servidores de los paquetes se ejecutan como código de confianza, así que esta regla detecta errores. No es un sandbox.

<a id="web-routes"></a>

#### Rutas web

`api.registerRoutes(routes, { prefix })` necesita el permiso `routes` y un prefijo `/api/<package id>` o una ruta debajo de él. Registra con el mismo código que `registerPrivilegedRoutes`, así que sus rutas reciben las mismas comprobaciones de inicio de sesión y de secreto de administrador, la misma comprobación CSRF, los mismos límites de cuerpo, las mismas respuestas de error, las mismas llamadas `runInternalRoute` y las mismas reglas de reinicio. Desde 1.869, una ruta de medios recibe en cambio el acceso de los archivos multimedia propios del Engine (consulta [Capability API 1.869](#capability-api-1869-media-routes)). Devuelve una promesa de una función de limpieza, que el Engine también llama cuando el paquete se detiene. Cada ruta es un objeto:

| Campo | Significado |
| --- | --- |
| `method` | `GET`, `POST`, `PUT`, `PATCH` o `DELETE`. Una ruta `GET` también responde a `HEAD`. |
| `path` | La ruta debajo del prefijo, con parámetros `:name`. |
| `bodyLimit` | El cuerpo de solicitud más grande, en bytes. Si lo omites, el límite propio del Engine. |
| `handler(request, { params })` | Recibe un `Request` y los parámetros de la ruta, y devuelve una `Response` o una promesa de una. El `signal` de la solicitud se cancela cuando el cliente se va antes de que se envíe la respuesta. |

El cuerpo de la solicitud puede ser de cualquier tipo que el Engine acepte en sus propias rutas: JSON (que se pasa como texto JSON, así que funcionan `request.json()` y `request.text()`), texto plano o datos de formulario multipart (`request.formData()`), que llegan en streaming y se limitan al límite de cuerpo. Antes de 1.868, otros tipos de contenido reciben la respuesta `415` del Engine antes de que se ejecute el handler (consulta [Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes)). Una respuesta JSON se comprime como las respuestas propias del Engine. Cualquier otro cuerpo se envía en streaming, así que un archivo grande puede enviarse desde un `ReadableStream`. Un handler que lanza un error recibe la respuesta de error del Engine.

<a id="capability-api-1867-engine-pictures-and-private-files"></a>

### Capability API 1.867: imágenes del Engine y archivos privados

Algunos paquetes leen imágenes que guarda el Engine (avatares, imágenes de galería y los sprites de Professor Mari), guardan una imagen en la carpeta de avatares de un chat para convertirla en el avatar de una persona o crean copias de seguridad que solo debería poder leer la cuenta del usuario. Antes de 1.867 necesitaban para eso `node:fs` y la ruta de una carpeta (`context.dataDir` o la carpeta de la propia app). Dos novedades los reemplazan:

- `api.media`: las imágenes del Engine a partir de la URL en la que el Engine las sirve, solo para lectura, y las imágenes que un paquete guarda en la carpeta de avatares de un chat.
- `api.files.write` y `api.files.append` aceptan `{ private: true }` para un archivo que solo su propietario puede leer.

Ninguna de las dos novedades requiere declarar una versión para usarla. Comprueba `api.media` antes de usarlo y declara 1.867 solo cuando el paquete no pueda funcionar sin él. Ninguna de las dos novedades necesita un permiso nuevo.

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

<a id="read-the-engines-pictures"></a>

#### Leer las imágenes del Engine

`api.media.read(url)` recibe la URL que ya tiene una tarjeta, un chat o una publicación y devuelve `{ bytes, mimeType, size, lastModified }`, o `null` cuando no hay ninguna imagen ahí. `bytes` es un `Uint8Array`, `mimeType` es el tipo que indican los bytes y `lastModified` está en milisegundos, como `File.lastModified`. `api.media.stat(url)` devuelve lo mismo sin `bytes`, para que un paquete pueda comprobar el tamaño antes de leer. Una consulta como `?v=2` se ignora.

| URL | Imagen | Permiso |
| --- | --- | --- |
| `/api/avatars/file/<name>` | El avatar de un personaje o de una persona | Ninguno |
| `/api/avatars/npc/<chat id>/<name>` | Un avatar del chat: un retrato de alguien de ese chat, o uno que guardó `saveChatAvatar` | `chat-read` |
| `/api/gallery/file/<chat id>/<name>` | Una imagen de la galería del chat | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>` | Una imagen de la galería de un personaje | Ninguno |
| `/api/characters/personas/<id>/gallery/file/<name>` | Una imagen de la galería de una persona | Ninguno |
| `/api/global-gallery/file/<name>` | Una imagen de la Global gallery | Ninguno |
| `/sprites/<path>` | Un sprite que viene con la app, como `/sprites/mari/Mari_profile.png` | Ninguno |

Las llamadas hacen las mismas comprobaciones que las rutas de archivos del propio Engine. Con los enlaces resueltos, el archivo tiene que estar dentro de la carpeta de datos (en la carpeta de la propia app si es un sprite incluido), y sus bytes tienen que ser una imagen PNG, JPEG, WebP, GIF o AVIF que coincida con su extensión. Una imagen de galería se lee de la carpeta de su propietario, o de la carpeta compartida de la galería, aunque la galería no tenga ninguna entrada para ella. Cualquier otra URL, como una dirección `https://` completa, devuelve `null`. Sin `chat-read`, leer una imagen de un chat lanza un error, igual que leer sus mensajes. Las imágenes de una tarjeta o de la Global gallery no necesitan ningún permiso, igual que `api.runtime.resources` y `api.runtime.sprites`.

<a id="save-a-picture-as-a-chats-avatar"></a>

#### Guardar una imagen como avatar de un chat

`api.media.saveChatAvatar(chatId, bytes)` guarda una imagen con un nombre nuevo en la carpeta de avatares del chat, `DATA_DIR/avatars/npc/<chat id>`, y devuelve su URL, como `/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png`. Pasa esa URL como `avatarPath` a `api.runtime.resources.updatePersona` para convertirla en el avatar de la persona. Eso cambia la propia persona, así que el nuevo avatar aparece en todos los chats, no solo en aquel cuya carpeta guarda el archivo. La imagen tiene que ser PNG, JPEG, WebP, GIF o AVIF, y su extensión sale de sus bytes. La llamada lanza un error para un id de chat con `/`, `\` o `..`.

El Engine conserva estas imágenes hasta que el paquete las elimina. `api.media.removeChatAvatar(url)` borra una imagen que guardó el paquete y devuelve `false` cuando ya no existe. Lanza un error para cualquier otra imagen, así que un paquete no puede borrar los retratos del Engine ni las imágenes de otro paquete. Las dos llamadas necesitan el permiso `storage`, igual que `api.runtime.integrations.images.save`.

<a id="private-files"></a>

#### Archivos privados

`api.files.write(path, data, { private: true })` y `api.files.append(path, data, { private: true })` dejan un archivo que solo puede leer y escribir la cuenta que ejecuta Marinara (modo `0600`), para copias de seguridad y puntos de control. `append` también hace privado un archivo que ya existía. En Windows, que no tiene esos modos, el archivo recibe el mismo acceso que el resto de la carpeta de datos.

<a id="capability-api-1868-fastify-routes-on-web-routes"></a>

### Capability API 1.868: rutas de Fastify como rutas web

Las rutas que se añaden con `registerPrivilegedRoutes`, la forma antigua, leen el cuerpo y la query que Fastify analizó, devuelven objetos para que Fastify los envíe como JSON y pueden añadir un parser de tipo de contenido para un cuerpo como un `.zip` de copia de seguridad. Desde 1.868, `api.registerRoutes` también hace todo esto, y la tabla que sigue a la lista muestra qué sustituye al resto de una ruta de Fastify:

- El segundo argumento del handler contiene además `query` y `body`. `query` es la query string, con un array para un nombre que aparece más de una vez, tal como la tenía `request.query` de Fastify. `body` es un cuerpo JSON ya analizado o el texto de un cuerpo `text/plain`, tal como lo tenía `request.body` de Fastify, y `undefined` para cualquier otro cuerpo. El `Request` sigue llevando el cuerpo.
- Un handler puede devolver cualquier valor en lugar de una `Response`. El Engine lo envía como JSON con el estado 200, y `undefined` como una respuesta 200 vacía. Para otro estado u otras cabeceras, devuelve una `Response`.
- Un cuerpo de un tipo para el que el Engine no tiene parser, como `application/zip` o `application/octet-stream`, llega al handler sin leer en lugar de recibir una respuesta `415`. Léelo con `request.arrayBuffer()` o léelo en streaming desde `request.body`. Se limita al `bodyLimit` de la ruta: leer más allá falla con un error `413`, que el Engine envía cuando el handler deja que se lance. Las rutas añadidas de la forma antigua mantienen la respuesta `415` para un cuerpo así.

Un paquete no puede usar estas funciones sin comprobar la versión. Un Engine anterior a 1.868 no pasa `query` ni `body`, hace fallar a un handler que devuelve algo distinto de una `Response` y rechaza otros tipos de cuerpo, así que un paquete que dependa de esto declara 1.868 o comprueba `api.runtime.capabilityApi`.

| Ruta de Fastify | Ruta para `api.registerRoutes` |
| --- | --- |
| `request.body`, `request.query`, `request.params` | `body`, `query` y `params` en el segundo argumento |
| `request.headers["x-name"]` | `request.headers.get("x-name")` |
| Devolver un objeto | Devolverlo igual |
| `reply.code(404).send(body)` | `return Response.json(body, { status: 404 })` |
| `reply.header(name, value)` | Los `headers` de la `Response` que devuelve el handler |
| `{ bodyLimit }` en las opciones de la ruta | `bodyLimit` en la ruta |
| `addContentTypeParser` para el cuerpo de la ruta | Nada: lee el cuerpo del `Request` |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

<a id="capability-api-1869-media-routes"></a>

### Capability API 1.869: rutas de medios

Una ruta de `api.registerRoutes` necesita un navegador con la sesión iniciada en Marinara, este equipo o el secreto de administrador. Una página envía el secreto de administrador con sus llamadas a la API, pero `<video>`, `<audio>`, `new Audio()` y `<img>` no envían ni el secreto ni el encabezado CSRF que necesita el acceso de administrador recordado. En un dispositivo que solo introdujo el secreto de administrador, o en una red de confianza sin inicio de sesión, un archivo que envía una ruta así recibe una respuesta `403`, mientras que los avatares, las imágenes de galería y los videos propios del Engine sí cargan allí.

Pon `media: true` en una ruta `GET` que envía un archivo así. La ruta recibe entonces el acceso que tienen las rutas de archivos multimedia propias del Engine, como `/api/avatars/file/<name>`: cualquier dispositivo que pueda abrir la app puede cargarla, y un dispositivo que no puede abrir la app se rechaza como antes. Las solicitudes `HEAD` a la ruta reciben el mismo acceso.

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- Úsalo solo en una ruta que envía un archivo para que lo cargue una página. La ruta no debe cambiar nada, porque cualquier página que abra el dispositivo puede cargarla.
- `media: true` en una ruta de cualquier otro método hace que `registerRoutes` lance un error.
- Una ruta que el paquete registró primero con `registerPrivilegedRoutes` en la misma ejecución del Engine mantiene la comprobación de administrador hasta que el Engine se reinicia, porque Fastify conserva los hooks del primer registro de una ruta.
- Un paquete no necesita declarar 1.869. Un Engine anterior a 1.869 ignora `media` y mantiene la comprobación de administrador, así que el archivo solo carga donde funcionan las demás rutas del paquete.

<a id="capability-api-1885--agent-content-packs"></a>
### Capability API 1.885 – Paquetes de contenido para agentes

El manifiesto v2 de un ZIP de agente oficial puede declarar `contributions.contentPacks`. Cada entrada contiene `id`, `name`, `required`, `bytes` (índice y archivos) y `sha256` (índice). Omite el campo para los agentes normales. Si el agente usa paquetes, asigna a `capabilityApi` el valor `{"major":1,"minor":885}` o una versión posterior de la serie 1.x. Si el motor no reconoce `contributions.contentPacks`, omite toda la entrada del agente en el catálogo.

Usa de 1 a 48 caracteres para el ID del paquete. Separa los grupos de letras ASCII minúsculas y dígitos con un solo guion (`city-art-2`). Dale al paquete un nombre no vacío de una sola línea y de hasta 100 caracteres. Escribe los valores SHA-256 con 64 dígitos hexadecimales en minúsculas.

Publica `artifacts/content-packs/<agent>/<sha256>/index.json` y sus archivos en la rama correspondiente de Marinara-Agents. El índice enumera en `files` la ruta relativa `path`, el tamaño `bytes` y el `sha256` de cada archivo.

Cada ruta puede tener hasta 160 caracteres, incluida la extensión. En los nombres de carpetas y archivos sin la extensión, usa solo letras ASCII, dígitos, `_` y `-`. Separa las carpetas con `/`. Escribe un solo punto antes de la extensión en minúsculas (`.json`, `.png`, `.jpg`, `.jpeg`, `.gif` o `.webp`).

El índice del paquete ocupa `index.json` en la raíz, así que usa otro nombre para los recursos que guardes allí. Se permiten rutas como `cards/index.json` en subcarpetas. Incluye al menos un archivo e indica un número positivo de bytes para cada uno. Cada archivo `.json` debe contener JSON válido. La extensión de cada imagen debe coincidir con su formato. Para JPEG se admiten tanto `.jpg` como `.jpeg`.

Un agente puede declarar hasta 32 paquetes con un total de 1 GiB. Cada paquete admite hasta 1024 archivos de 16 MiB como máximo cada uno. El índice no puede superar los 512 KiB y el paquete completo, con el índice, los 256 MiB. Usa identificadores de paquete y hashes de índice distintos. Las rutas deben ser únicas incluso si se ignoran las mayúsculas y minúsculas.

Lee los archivos instalados con `GET /api/capability-packages/:id/content-packs/:packId/assets/*`. Un paquete sin seleccionar devuelve `404`. Para actualizar un paquete, publica una versión nueva del agente. El usuario revisa juntos los paquetes obligatorios y los opcionales que ya eligió.

<a id="capability-api-1882-a-rulesets-choose-your-action-fights"></a>
### Capability API 1.883: tablas de paquetes en un número fijo de archivos

`context.app.db._fileStore.registerTables(tables, { groupRows: true })` guarda las filas de cada tabla indicada en 32 archivos en lugar de un archivo por fila, lo que se abre mucho más rápido en una tabla grande. Un Engine anterior ignora el segundo argumento y mantiene un archivo por fila, así que el paquete no necesita declarar una versión. Un paquete que use `groupRows` siempre debe esperar `registerTables` con `await`, porque también en una computadora responde con una promesa. El Engine lee entonces las filas en pasos cortos y, mientras tanto, sigue respondiendo a las solicitudes.

El Engine convierte en segundo plano una tabla existente cuando la registra con la opción, y conserva un archivo histórico de las filas antiguas. Un paquete que se actualiza mientras el Engine está en ejecución se convierte en el siguiente inicio del Engine. Una tabla convertida sigue convertida aunque una versión posterior del paquete omita la opción. Un Engine anterior al formato de almacenamiento 14 se niega a iniciar con los datos convertidos. Consulta `docs/development/file-storage.md`.

### Capability API 1.882: las peleas Choose Your Action de un conjunto de reglas

Una definición de conjunto de reglas puede tener `cya`: cómo se pelea en Choose Your Action, un estilo por turnos sin tablero. Alguien elige una acción, quien la recibe puede responder, se tiran los dados propios del conjunto de reglas y el archivo dice qué ocurre. Un conjunto de reglas con `cya` y sin `combat` se juega con este estilo; junto a `combat`, es un estilo más que elegir. Solo `actions`, `health` y `foes` son obligatorios, y ninguna parte es exclusiva de un sistema.

- `order`, `turn`: quién actúa y cuándo (el grupo primero o según una cifra de la ficha), y cuántas acciones principales y adicionales tiene un turno.
- `actions`: qué se puede hacer, cada acción con una `check`, las `answers` que permite, `cost`, `extras` y lo que ocurre cuando gana, empata o pierde. Las `answers` son lo que puede hacer el objetivo al respecto (esquivar, contraatacar, lanzarse a cubierto).
- `compare`: cómo se comparan dos tiradas: por sus franjas de resultado (`bands`) o por sus totales (`totals`).
- `health`: daño que se resta de una `pool` (con armadura, heridas graves y agonía), que se marca en `boxes` con consecuencias o un peligro que requiere una cantidad de `steps`.
- `weapons`, `range`, `crowded`, `best`: qué significa la lista de armas de la ficha, cómo dificulta la distancia un disparo y qué franjas causan más daño.
- `spends`, `invoke`, `pool`, `concede`: lo que se paga una vez que se han tirado los dados, para el grupo y para sus enemigos.
- `dread`: lo que cuesta ver a una criatura y cuándo alguien se quiebra. `breaks` es la pérdida de cierta cantidad de una sola vez, y `limits` es lo que le ocurre a un contador cuando sube hasta una fracción de otro o baja hasta un número. Ambos se aplican también a una prueba de esa salvación fuera de una pelea, donde se informa del episodio al Game Master.
- `zones`, `chase`, `places`, `conditions`, `ends`: dónde está cada personaje, cómo corre, qué ofrece un lugar, qué le hace un estado a una tirada y qué significa un contador lleno o vacío.
- `foes`: `grades` para personajes y cosas que inventa la historia, y `creatures` con una `threat` en comparación con un miembro del grupo.

Una cifra de una ficha se escribe `{ "skill": "dodge" }` (también `save`, `ability`, `derived`, `field`, `track`, `pool`); un enemigo lee el mismo id de sus propios `numbers`, donde `any` representa todas las habilidades y salvaciones que no nombra. El daño se escribe como una suma de dados, números y palabras, como `1d10+db` o `margin`, con las palabras explicadas en `amounts`.

Un personaje puede pelear con las armas de su ficha y con cualquiera de sus bolsas que tenga un nombre en `weapons.known`.

Un arma puede nombrar la `ammo` con la que se carga, que sale de las bolsas. Empieza la pelea con tanta munición como lleve el grupo para ella, hasta sus `shots`, así que una pistola para la que nadie tiene balas está vacía. `weapons.take` es la acción que recoge el arma de un compañero caído, y `weapons.crossfire` dificulta disparar a alguien con quien un compañero pelea cuerpo a cuerpo.

La instalación rechaza una definición con `cya` si declara una versión anterior a 1.882.

### Capability API 1.880: pruebas que cambian la ficha

Tres partes opcionales de un conjunto de reglas, para sistemas en los que tirar los dados cuesta algo:

- `resolution.marks`: lo que una tirada anota por sí sola en la ficha de quien tira. Cada entrada tiene `on` (`always`, `success`, `failure`, `critical-success`, `critical-failure`, `complication`, `dark-highest`, `exact`), puede limitarse a ciertas franjas de resultado (`bands`) o a algunas habilidades (`skills`), salvaciones (`saves`) o atributos (`abilities`), y sube (`up`) o baja (`down`) un contador (`track`) o una reserva (`pool`) según `amount`: un número, dados, un número menos el dado más alto (`{ "lessHighest": 6 }`) o `"stakes"`, que el Game Master escribe en la prueba como `stakes="1/1d6"` (primero para un éxito, después para un fracaso).
- `resolution.buys`: lo que un jugador puede comprar, pagando con un contador o una reserva. Los dados (`dice`) se compran antes de la tirada, en los tipos de resolución que tiran una reserva de dados. La bonificación (`bonus`) se suma a una tirada fallida tantas veces como haga falta para que tenga éxito, hasta `most`, y no cuesta nada si no bastaría para lograrlo. `reroll` vuelve a tirar una prueba fallida. El Game Master escribe `buy="id"` en la prueba.
- `atMax` y `atMin` en un contador simple: otros contadores que mueve, un estado que fija, el valor al que vuelve (`resets`) y un texto para el Game Master.

El registro lleva entonces `bought="…"` y `marked="…"`, y el Game Master no escribe ningún comando de ficha para ellos. La instalación rechaza una definición que tenga cualquiera de estas partes con una declaración anterior a 1.880.

### Capability API 1.879: manos libres, agarres que terminan con la distancia y un presupuesto mínimo

- Un enfrentamiento en `combat.contests` puede necesitar un espacio de objeto libre (`freeSlot`). Si no hay ninguno libre, el enfrentamiento no se ofrece.
- Un estado que aplica un enfrentamiento puede terminar cuando quien lo tiene queda más lejos del ganador que una distancia determinada (`onWin.applies[].endsAway`).
- Un presupuesto de encuentro puede establecer `combat.threat.budget.floor`, la proporción del presupuesto que debe valer una pelea como mínimo. Los oponentes inventados suben una categoría a la vez hasta alcanzarla.
- Estas claves requieren declarar la versión. Un Engine anterior a 1.879 rechaza un conjunto de reglas que las tenga, así que un conjunto que usa alguna declara 1.879. Sin permiso.

### Capability API 1.877: un archivo de servidor para teléfonos

La app para teléfonos (#11270) ejecuta el Engine dentro de su vista web, sin Node. Allí no puede cargar el `server.mjs` de un paquete: la vista web no tiene `node_modules`, y el código que usa el `await` propio de la vista web pierde los bloqueos de chat y las transacciones de almacenamiento que el Engine sigue. Por eso un paquete trae una segunda compilación del mismo servidor para teléfonos y la nombra en `entrypoints.phoneServer`:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- El archivo para teléfonos aparece en `files` con su tamaño y su SHA-256, como cualquier otro archivo, y necesita `entrypoints.server` a su lado.
- Un Engine sobre Node, en un equipo o en Termux, comprueba el archivo y nunca lo carga. La app para teléfonos también comprueba todos los archivos, y ejecuta el archivo para teléfonos en lugar de `server`.
- En la app para teléfonos, un paquete que tiene `server` y no tiene `phoneServer` sigue instalado y apagado. Sus datos y su versión se conservan.
- Esta clave requiere declarar la versión. Un Engine anterior a 1.877 rechaza un manifiesto con la clave, así que un paquete que la tiene declara 1.877.

#### Compilar el archivo para teléfonos

Compílalo con la herramienta propia del Engine, desde un checkout del Engine con sus paquetes instalados (`pnpm install`). Como comando:

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

O desde el script de compilación del paquete, donde todas las opciones menos `entry` van a esbuild:

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

La herramienta incluye en el archivo lo que importa el servidor, como `zod`. Falla cuando encuentra algo que un teléfono no puede ejecutar, y enumera cada caso con el archivo que lo tiene:

- un módulo de Node del que el teléfono no tiene versión, como `node:net`, o una función que le falta a su versión, como `cpus` de `node:os`;
- un paquete que necesita el propio Node, como `sharp`;
- un `import()` o `require()` de algo que la compilación no puede ver;
- `await` fuera de una función.

No comprueba una función leída de lo que devuelve `require()`, ni un nombre que solo tiene un archivo CommonJS, como `__dirname`. Ambos fallan cuando se ejecuta el paquete.

#### Lo que el servidor puede usar en un teléfono

- `activate(context)` recibe la misma `api` que en un equipo. `context.app` es el enrutador propio del Engine, que acepta las llamadas de Fastify que hace el Engine y no es Fastify. `context.dataDir` es una ruta en el almacenamiento de la app.
- `async_hooks`, `crypto`, `fs`, `fs/promises`, `os`, `path`, `stream`, `stream/promises`, `string_decoder`, `url`, `util` y `zlib` contienen las funciones que el Engine usa en un teléfono y unas pocas que solo llaman los paquetes. `AsyncLocalStorage` tiene `run`, `exit` y `getStore`, `AsyncResource` tiene `runInAsyncScope` y `bind`, y `zlib` tiene `deflateSync` e `inflateSync`.
- `homedir()` de `node:os` responde `/`. Esa carpeta no contiene ningún archivo de la app ni admite ninguno: una lectura ahí falla con `ENOENT`, como con un archivo que una computadora no tiene, y una escritura con `EROFS`.
- `import.meta.url` devuelve la dirección de `server` entre los archivos instalados, así que una ruta construida a partir de ella encuentra los archivos junto al servidor.
- Lo que el servidor guarda para una llamada, como un bloqueo de chat o un valor de `AsyncLocalStorage`, se mantiene a través de `await`, promesas y temporizadores. Un callback que llama la propia vista web no lo recibe, como el `pull` de un `ReadableStream` o un detector de eventos. No esperes allí un trabajo sobre un chat que la misma llamada ha bloqueado: los dos se esperarían el uno al otro.
- Lee los archivos con `node:fs/promises` o `api.files`. `readFileSync` lanza un error, porque un teléfono solo lee su almacenamiento de forma asíncrona.
- `fetch` llega a la API del propio Engine como en una computadora, en `http://127.0.0.1` o `http://localhost` con el puerto de `process.env.PORT`, o 7860 cuando no está definido. La app responde ella misma a la solicitud y la comprueba como lo hace una computadora, así que envía los mismos encabezados. No tomes el puerto de una solicitud que reciban tus rutas: en un teléfono ese no es el puerto en el que responde el Engine.
- El Engine responde en su propia dirección solo cuando ya ha arrancado. Una solicitud hecha en `activate` mientras el Engine arranca falla ahí.
- `fetch` llega a cualquier otra dirección a través de la app.
- Espera a que termine `context.app.db._fileStore.registerTables(tables)`. En un teléfono devuelve una promesa y primero lee los archivos de las tablas, así que una consulta a una de ellas falla hasta que la promesa se resuelve. En una computadora las registra antes de terminar, salvo que el paquete pase `groupRows` (consulta Capability API 1.883).
- `api.files.adoptLegacyFolder` copia una carpeta antigua que llegó con un perfil o una copia de seguridad de una computadora. Cada copia lleva la hora en que se hizo, no la fecha del original, porque el almacenamiento de un teléfono pone él mismo la hora de los archivos.

<a id="compatibility-migration"></a>

## Migración de compatibilidad

En el primer arranque tras la actualización:

- los agentes personalizados quedan intactos;
- cada agente integrado heredado visible para esa instalación se registra como instalado;
- los mapas, las llamadas de Conversation y los juegos de Conversation conservan su disponibilidad anterior;
- la configuración por chat existente, las instantáneas, el estado del juego, el historial de llamadas y la memoria de agente permanecen en su lugar;
- la migración es idempotente y registra su finalización solo después de que todas las entradas de disponibilidad heredadas sean duraderas.

Los artefactos de paquetes heredados siguen disponibles en el catálogo oficial como fuentes de migración. Las instalaciones nuevas no los exponen ni los activan hasta que el usuario los instala.

## Desinstalación

La desinstalación quita el paquete de las selecciones del chat activo, elimina su configuración de agente y los archivos ejecutables descargados, y desacopla su tiempo de ejecución en el reinicio cuando es necesario. Los chats históricos, los mensajes, las instantáneas de mapa, los resúmenes de llamadas y los registros de juegos completados siguen siendo legibles, para que quitar un paquete no pueda destruir el trabajo del usuario. La eliminación destructiva de datos de dominio históricos es una acción de usuario aparte y explícita.

Toda desinstalación requiere confirmación. Los chats afectados vuelven a sus superficies base ordinarias sin corromper el historial.

## Interfaz del catálogo

El panel de Agents contiene un control `Agent organizer` que coincide con el botón `Download` de los paneles Characters y Personas, que abre el Card browser. Abre una biblioteca responsiva a pantalla completa con búsqueda, tipos de paquete, información de compatibilidad, estado de instalación/actualización, permisos, costo de almacenamiento, documentación y controles de desinstalación.

En escritorio se muestra una barra lateral con búsqueda, filtro de modo y secciones junto a las páginas de la tienda. En móvil se muestran la búsqueda, el filtro de modo y los chips de sección encima de la página; la página de un agente reemplaza la lista, con navegación de retroceso explícita y acciones de tamaño táctil. Los estados vacío, fuera de línea, incompatible, descarga corrupta, instalación interrumpida, actualización, reversión y requiere-reinicio son totalmente compatibles.

## Puerta de extracción

Una extracción está completa solo cuando los paquetes base de producción del cliente y del servidor ya no contienen la implementación del paquete, una instalación nueva no puede activarlo sin descargar el paquete, una instalación actualizada lo conserva, y la instalación/actualización/desinstalación del paquete pasa en sistemas de archivos de escritorio, móvil y compatibles con Termux.

### Capability API 1.30: contadores de heridas, gasto en pruebas y combates que usan un contador de heridas

Una entrada `live.tracks` puede declarar `levels` y `kinds` para pasar de entero acotado a CONTADOR DE HERIDAS: una columna de casillas, cada una con su etiqueta y penalización, donde se marca la herida actual del personaje. `levels` tiene 1–16 niveles, del mejor al peor, cada uno con `label` y `penalty` entero. `kinds` tiene 1–6 tipos de daño, cada uno con `id`, `label` breve y `severity` distinta. Van juntos: se rechaza `kinds` sin `levels`, pues no habría dónde marcar. `resolution.penaltyFrom` nombra el contador cuya penalización afecta a todas las tiradas: en `dice-pool` resta dados sin bajar de `pool.min`; en `dice-sum` es un modificador fijo.

La versión 1.30 también añadió lo siguiente; un paquete que use cualquiera debe declarar 1.30:

- `combat.health` puede nombrar un contador de heridas en vez de una reserva. `combat.damageKinds` indica qué marca cada tipo: `default`, un mapa `byType` opcional y `marks`, con `per-blow` para marcar una casilla por golpe acertado o `per-point` para contar niveles de salud según el daño tirado. `damageKinds` es obligatorio con heridas y se rechaza con reservas.
- `resolution.spend`, solo para `dice-pool`, define la reserva que se puede gastar en una prueba, el coste de cada pago, si compra `successes` o `dice` y `perCheck`, el máximo por tirada.
- `mechanics.check` en una entrada de catálogo define lo que hace en la prueba algo ELEGIDO por el personaje: `reroll` (`upTo` y `once` o `until`), `dice`, `successes` o `threshold`. También es exclusivo de reservas.

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

La longitud del contador son sus niveles: `min` debe ser 0 y `max`, `levels.length`. Un archivo que declare otra cosa se rechaza, no se corrige silenciosamente. `resolution.penaltyFrom` debe nombrar un contador de heridas; uno ordinario no aporta penalización.

Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.28: un motor que no entiende `levels`, `kinds`, `penaltyFrom`, `damageKinds`, `resolution.spend` o `mechanics.check` rechaza todo el archivo. La instalación lee los bytes verificados de `ruleset.json` y rechaza el paquete con una versión declarada menor. No cambia un conjunto con contadores numéricos, salud en reserva y sin gasto en pruebas.

### Capability API 1.29: qué permite un turno de combate del conjunto

Hay cinco adiciones opcionales al bloque `combat` y las entradas de catálogo usadas por el combate:

- Un golpe puede infligir hasta tres cantidades de daño MÁS además de la primera. `mechanics.plus` de una entrada y `damage.plus` de una acción de criatura usan `{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }`: cada cantidad tiene su propia tirada y tipo de daño, se duplica por separado con un crítico y admite su propia salvación del objetivo. Todo el golpe conserva una sola prueba de concentración y una sola prueba para caer.
- `combat.attacks[].strikes` referencia un valor que indica cuántos ataques obtiene el personaje al gastar una vez el presupuesto de esa lista. Los restantes quedan disponibles hasta terminar el turno; mientras quede alguno, todas las filas de la lista no cuestan presupuesto.
- `mechanics.free` no consume presupuesto; `mechanics.gives` lo devuelve solo para este turno, respetando el máximo de destino; `mechanics.standard` permite comprar acciones estándar con otro presupuesto. Una entrada `utility` con `gives` o `standard` se ofrece en vez de omitirse.
- El nuevo tipo `rider`, y los `riders` propios de una criatura, añaden daño adicional al primer impacto válido de un turno o ronda. Se aplican automáticamente y nunca aparecen en el menú.
- La lista cerrada de efectos de estado añade `own-saves-advantage`, `own-saves-disadvantage`, `resist-all`, `cannot-target-source` y `cannot-approach-source`. Un estado puede restringir las salvaciones afectadas (`saves`), contar solo mientras su origen esté a la vista (`whileSourceInSight`) o terminar cuando caiga (`endsWhenSourceDown`).

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.28: un motor que no entienda estas claves rechaza todo el conjunto o el catálogo que las contiene. La instalación lee los bytes verificados de `ruleset.json` y de cada `catalogs/<id>.json` declarado, y rechaza cualquiera con una versión declarada menor. Sin permisos nuevos ni cambios para conjuntos que no las declaran.

### Capability API 1.28: combate del conjunto sobre un tablero

El bloque `combat` de un conjunto de reglas puede definir qué distancia representa una casilla del campo de batalla (`distance: { label, perCell }`). Sin esta clave, un combate no puede usar posiciones. `ranged` define la penalización por disparar más allá del alcance normal o con un enemigo en la casilla contigua; `cover`, cuánto añade la cobertura a la defensa; `opportunity`, el presupuesto que paga un ataque a quien se aleja. Una lista de ataques puede dar a sus filas `reach` y `range`, leídos de una columna o definidos una vez para todas; el `range` de una acción de criatura puede ser `{ "normal": 30, "long": 120 }` en vez de un número.

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Se rechaza al importar un conjunto que declare `ranged`, `cover`, `opportunity` o alcance de armas SIN `distance`: no significan nada sin una casilla en la que medir. El tablero usa el generador, terreno y despliegue del estilo táctico existente, sin añadir otro modelo de campo ni permisos.

Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.27: un motor que no entienda estas claves rechaza todo el conjunto o el catálogo con una criatura cuyo alcance es un par. La instalación lee los bytes verificados de `ruleset.json` y cada `catalogs/<id>.json` declarado y rechaza cualquiera con una versión declarada menor. No cambia los conjuntos que no definen distancia.

### Capability API 1.27: bestiarios del conjunto de reglas

Un catálogo de un conjunto de reglas puede declarar `"holds": "creatures"` y llevar bloques de estadísticas de criaturas en lugar de filas de ficha. Una criatura se escribe con los números que ya declara el bloque `combat`: una salud que puede ser un número o dados que se tiran cuando empieza el combate, una defensa, un modificador de iniciativa, puntuaciones de características y modificadores de salvación con los ids propios de la ficha, los tipos de daño que resiste, que le hacen más daño o que ignora, los estados en los que nunca está, el nivel de amenaza en el que se sitúa, rasgos que se muestran al Game Master, y acciones que pueden impactar, obligar a una salvación, aplicar un estado, limitarse a un número de usos, volver con una tirada de recarga, resolver una secuencia de las demás acciones del bloque por un solo presupuesto o comprarse con los puntos característicos propios de la criatura.

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

Un catálogo de criaturas no declara `feeds` y el selector del editor de fichas nunca lo ofrece: lo lee un combate, no una ficha de personaje. El combate que lo lee es el estilo `ruleset` del director de combate, que no necesita un nivel de Capability API propio: juega con cualquier bloque `combat` y bestiario que ya incluya un conjunto de reglas instalado.

Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.26: un Engine que no puede leer `holds` ni el `creature` de una entrada rechaza todo el archivo del conjunto de reglas, o el archivo de catálogo que lo contiene, así que la instalación lee los bytes verificados de `ruleset.json` y de cada `catalogs/<id>.json` declarado y rechaza cualquiera de ellos con una declaración anterior. Sin permisos, y sin cambios para un conjunto de reglas sin bestiario.

<a id="capability-api-126-ruleset-combat"></a>

### Capability API 1.26: combate del conjunto de reglas

Un conjunto de reglas puede llevar un bloque `combat` opcional de nivel superior que indica cómo se RESUELVE un combate con sus propios números: qué se tira y contra qué, la economía de acciones, qué listas de la ficha son ataques y cuáles son capacidades, qué hacen sus estados, la concentración, qué le pasa a un personaje en cero, los tipos de daño que tiene y la escala de la que se elige a un oponente. La misma versión permite que las `mechanics` de una entrada de catálogo indiquen cuántos objetivos toma, que siempre impacta, qué estados aplica, qué puntos temporales concede, cómo crece con la ficha y qué presupuesto gasta.

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Una partida con un conjunto de reglas que declara `combat`, con el director de combate activado, libra sus batallas con este bloque en la pantalla de batalla. Un conjunto de reglas sin él combate como antes, mediante su bloque `battle` o la preferencia Classic o Tactical del jugador.

Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.25: un Engine que no puede leer `combat` ni las nuevas claves de `mechanics` rechaza todo el archivo del conjunto de reglas, o el archivo de catálogo que las contiene, así que la instalación lee los bytes verificados de `ruleset.json` y de cada `catalogs/<id>.json` declarado y rechaza cualquiera de ellos con una declaración anterior. Sin permisos, y sin cambios para un conjunto de reglas que no tenga ninguno de los dos.

### Capability API 1.25: capas del conjunto de reglas y orientación del mundo

Un conjunto de reglas puede declarar un array `layers` opcional de nivel superior: variantes con nombre de sí mismo (Low magic, Hard winter) que un jugador activa al crear una partida y que quedan fijadas en el vínculo de esa partida mientras dure. La misma versión da al bloque base `gm` una cadena `worldGuidance` opcional, que la generación del mundo lee una vez durante la configuración para que la ambientación encaje con las reglas con las que jugará el grupo.

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Una capa solo admite un conjunto fijo de efectos, y cada uno elimina opciones o añade texto: orientación añadida después de la del propio conjunto de reglas, valores eliminados de un campo enumerado, la escala de dificultad reemplazada por otra del mismo tipo de resolución, y entradas de catálogo ocultas en el selector del editor de fichas. Desde 1.64, una capa también puede quitar monedas de las divisas del conjunto de reglas y, desde 1.813, puede retirar vendedores y mercancías del mercado y reemplazar tablas de botín. No se añade nada, así que una ficha de personaje sigue siendo legible sean cuales sean las capas que eligió una partida, y una capa no trae código del paquete ni llamadas adicionales al modelo. Solo el propio archivo del conjunto de reglas puede declarar capas.

Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.24: un Engine que no conoce `layers` ni `gm.worldGuidance` rechaza todo el archivo del conjunto de reglas, así que la instalación lee los bytes verificados de `ruleset.json` y rechaza cualquiera de los dos con una declaración anterior. Sin permisos, y sin cambios para un conjunto de reglas que no tenga ninguno de los dos.

### Capability API 1.24: el tipo de resolución con reserva de dados

El `resolution` de un conjunto de reglas puede declarar `"kind": "dice-pool"` en lugar de `"dice-sum"`. Entonces la prueba tira el número de dados que indica la propia ficha del personaje y cuenta los que alcanzan un objetivo, con caras dobles, caras que explotan, caras que cancelan, pifias, éxitos excepcionales y un rango de dados situacionales que el Game Master puede añadir o quitar en una prueba, todo ello opcional.

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

La ficha es la misma: lo que `dice-sum` suma a la tirada es aquí el número de dados. Así que este tipo no trae vocabulario de ficha nuevo, ni espacio en el editor, ni código del paquete.

Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.23: un Engine que solo conoce `dice-sum` rechaza todo el archivo del conjunto de reglas, así que la instalación lee los bytes verificados de `ruleset.json` y rechaza una resolución `dice-pool` con una declaración anterior. Sin permisos, y sin cambios para un conjunto de reglas que suma sus dados.

### Capability API 1.23: valores de catálogo escalados

La fila de una entrada de catálogo puede llevar un mapa `scaled` opcional: hasta cuatro de las columnas numéricas de esa misma fila cuyo valor calcula el conjunto de reglas, en lugar de que lo introduzca el jugador. Cada una es una referencia de valor normal con una tabla de escalones opcional, así que un recurso de clase puede seguir un nivel y los usos de un rasgo pueden seguir una puntuación de característica sin que el formato aprenda aritmética nueva.

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

El valor se calcula cuando se edita la ficha y nunca cuando se lee, así que el estado en vivo, el bloque del prompt del Game Master y el puente de batalla siguen leyendo el número guardado.

Una fila escalada puede estar dentro de `ruleset.json` o en un recurso `catalogs/<id>.json`. El manifiesto declara ambos archivos como recursos, pero no puede mostrar las claves que contienen, así que la instalación lee los bytes verificados de los dos y rechaza una clave `scaled` con una declaración anterior a 1.23, exactamente como hace con `catalogs` por debajo de 1.21 y con `battle` por debajo de 1.22. El esquema estricto de un Engine más antiguo rechazaría de todos modos el archivo que la contiene. Sin permisos, y sin cambios para un conjunto de reglas cuyos catálogos no incluyen valores `scaled`.

La misma versión añade el comando `[sheet: op="use" name="..."]`, que paga el `mechanics.cost` de una entrada de catálogo más un uso de cada reserva de fila que escribió esa entrada. No necesita una declaración de versión: lee catálogos que Engine ya sirve.

### Capability API 1.22: el bloque battle

Un conjunto de reglas puede llevar un bloque `battle` opcional, que permite a una batalla usar los números de la ficha de personaje: la reserva en vivo que son los puntos de golpe, una reserva opcional que se convierte en MP, las reservas que se convierten en espacios de conjuro y las listas de la ficha cuyas filas marcadas en el catálogo se convierten en los `CombatSkill` propios de Engine. Cuando termina el combate, los puntos de golpe, la energía y los espacios que gastó se vuelven a escribir con las mismas operaciones de ficha que usan los botones del propio jugador.

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Esto no es un adaptador de combate. La aritmética del daño sigue siendo la de Engine, y este bloque no usa `attackRoll`, `save`, `concentration` ni `perCostStep` de una entrada de catálogo: la resolución fiel a las reglas corresponde al bloque `combat` del conjunto de reglas ([Capability API 1.26](#capability-api-126-ruleset-combat)). `coverage.combat` conserva su propio significado y el puente nunca lo lee.

El bloque vive dentro de `ruleset.json`, que el manifiesto no puede mostrar, así que la instalación lee los bytes verificados y rechaza una clave `battle` con una declaración anterior a 1.22, exactamente como hace con `catalogs` por debajo de 1.21. El esquema estricto de un Engine más antiguo rechazaría de todos modos todo el archivo del conjunto de reglas. Sin permisos, y sin cambios para un conjunto de reglas que no incluye un bloque `battle`.

### Capability API 1.21: catálogos de conjuntos de reglas

Un conjunto de reglas puede incluir **catálogos**: colecciones con nombre de entradas ya preparadas (conjuros, rasgos de clase, equipo) que el editor de fichas ofrece en un selector, para que el jugador no tenga que escribir una lista fila por fila. El encabezado vive en `ruleset.json` bajo `catalogs`; las entradas están dentro de ese encabezado o en un recurso reservado propio, un archivo por catálogo:

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json` es una familia de recursos reservada: el nombre del archivo es el id propio del catálogo, así que Engine encuentra el archivo a partir del conjunto de reglas solo y ningún catálogo puede nombrar el archivo de otro. Un recurso de catálogo se fija por hash en `files[]` como cualquier otro recurso declarado, solo se incluye junto al `ruleset.json` que lo declara, y se rechaza si su tamaño declarado supera los 2 MB antes de leerlo (1 MB antes de Capability API 1.340; un paquete con un archivo de catálogo de más de 1 MB declara 1.340). Su contenido pasa por las mismas comprobaciones que las entradas internas, contra la misma ficha, así que un catálogo nunca puede escribir una fila que la ficha no pueda contener. Hasta 12 catálogos por conjunto de reglas y 2000 entradas por catálogo.

El cliente obtiene un catálogo solo cuando se abre un selector, mediante `GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`. La lista de conjuntos de reglas instalados nunca lleva entradas internas, solo un recuento, porque se lee cada vez que se abre un editor de fichas. El texto del catálogo nunca llega a un prompt: el Game Master sigue viendo solo lo que nombra `gm.sheetSummary`, así que los catálogos no cuestan tokens.

Como en 1.20, es obligatorio declarar la versión. La comprobación de instalación tiene dos partes porque los catálogos viven dentro del archivo del conjunto de reglas y no en el manifiesto. Declarar un recurso `catalogs/<id>.json` requiere 1.21, y un `ruleset.json` que lleve una clave `catalogs` se rechaza al instalar cuando el manifiesto declara menos, porque el esquema estricto de un Engine más antiguo rechazaría de todos modos todo el archivo del conjunto de reglas. Sin permisos, como antes.

### Capability API 1.20: conjuntos de reglas de Game mode

Un conjunto de reglas son las reglas de una partida como datos validados: un tipo de resolución que Engine ya implementa, una ficha de personaje declarada a partir de un conjunto cerrado de primitivas, descansos y orientación para el prompt del Game Master. Un paquete lo incluye como el recurso de nombre reservado `ruleset.json`, que se descubre por convención exactamente igual que `gm-verbs.json`: incluido en `contributions.assets.paths` y fijado por hash en `files[]`.

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

El fragmento solo muestra las claves que importan para un conjunto de reglas; los campos habituales del manifiesto (`name`, `version`, `description`, `engine`, `builtAgainst`) siguen siendo obligatorios.

Un paquete de conjunto de reglas no necesita permisos, ni puntos de entrada de servidor o de cliente, ni agente. El tipo y el recurso van juntos: un paquete de tipo `ruleset` debe incluir `ruleset.json`, y un paquete que incluye `ruleset.json` debe declarar el tipo, así que un paquete no puede incluir un conjunto de reglas bajo otro tipo. Nada del archivo se ejecuta: no hay cadenas de expresión, y una mecánica que ningún tipo de resolución expresa es un cambio en Engine que añade un tipo, no algo que pueda hacer un conjunto de reglas. El formato está documentado en la guía para autores, [`writing-rulesets.md`](../extending/writing-rulesets.md), y el código que lo lee en [Arquitectura de Game mode](game-mode-architecture.md).

Es obligatorio declarar la versión. Un paquete de conjunto de reglas no hace nada en un Engine que no puede leerlo, así que un manifiesto que incluye `ruleset.json` debe declarar Capability API 1.20, y un Engine más antiguo rechaza la instalación limpiamente.

Engine rechaza el recurso si su tamaño declarado supera los 512 KB antes de leerlo (256 KB antes de Capability API 1.340; un paquete cuyo conjunto de reglas supera los 256 KB declara 1.340), lo vuelve a verificar contra el hash del momento de la instalación y lo valida con el esquema compartido estricto (`packages/shared/src/schemas/ruleset.schema.ts`). Un archivo que no puede usar se descarta con una línea de registro que nombra el paquete y los primeros problemas `path: message`. Dos paquetes que declaran el mismo id de conjunto de reglas se resuelven a favor del primero en orden de id de paquete, y el otro se descarta con una línea de registro. `engine-legacy` y `traditional` son ids propios de Engine que un archivo de conjunto de reglas no puede usar.

Una partida fija su conjunto de reglas una sola vez, al crearse, como `chat.metadata.gameRuleset`. Sin vínculo se usan las reglas propias de Engine, exactamente como antes. Un vínculo que la instalación no puede respetar (el paquete ya no está, o la definición instalada es más antigua que la versión fijada) se indica como no disponible y nunca se reinterpreta como otro conjunto de reglas. El vínculo se compara por el id del conjunto de reglas y por el paquete que lo aportó, así que otro paquete que reclame el mismo id no se apropia de una partida existente.

### Capability API 1.73: los agentes de avatar

Engine aloja los dos agentes de avatar, `2d-avatars` (sprites PNGTuber y avatares de malla) y `3d-avatars` (modelos VRM). Sus paquetes se mantienen ligeros: una definición de agente cada uno, prompts predeterminados, archivos de idioma y la entrada del catálogo. Engine se encarga de todo lo demás: el almacenamiento por propietario en `DATA_DIR/avatar-models/`, la importación, los renderizadores de carga diferida, la configuración en la página de cada agente en el editor de agentes, el director del streaming, el clasificador de expresiones y las rutas de generación. El contrato compartido es `packages/shared/src/types/avatars.ts` (sus esquemas están en `schemas/avatars.schema.ts`), y la mitad del cliente es `packages/client/src/features/avatars/contract.ts`. La guía de usuario es [`docs/agents/avatars.md`](../agents/avatars.md).

No hay ningún campo nuevo en el manifiesto. Un paquete de avatar declara la versión 2 del esquema y Capability API 1.73, así que un Engine sin estas superficies rechaza la instalación en lugar de listar un agente que no muestra nada. Los dos paquetes están en el catálogo oficial. Los prompts de generación del agente 2D se incluyen como la colección de plantillas de prompt `avatarGenerationTemplates` en su `defaultSettings`, con los identificadores en `AVATAR_PROMPT_TEMPLATE_IDS`; el editor de agentes los combina y los restablece como cualquier otra colección de plantillas integrada.

### Capability API 1.72: el paquete de mapa de una Experience

Un paquete `game-surface` que se configura desde el asistente de Game (`gameSurface.setup`, 1.18) puede incluir un paquete de mapa con la versión 2 del esquema y Capability API 1.72: su propio kit de ambientación, mundos ya creados con ese kit y su propio paquete de mosaicos. Cada uno es el archivo para compartir que Game mode y Pixelforge ya leen y escriben (un `.worldkit.json`, archivos `.world.json` y un `.tilepack.json`), y cada uno es además un recurso declarado y fijado por hash.

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds` (como máximo 32) y `tiles` son opcionales. Un archivo de mundo puede llevar el guion de historia de su mundo, que viaja con el mapa como parte de él. Un archivo de mundo de la versión 2 también lleva el `snapshot` del mundo, el mundo tal como se creó: un Engine cuyo generador de mundos haya cambiado desde entonces lee el mundo a partir de él, exactamente como se creó, así que un paquete sigue funcionando tras las actualizaciones de Engine. Escribe los archivos desde **Download** (Descargar) de una partida o de un mundo de la biblioteca (o con `GET /api/game/:chatId/world/file`), que lo incluyen. Un archivo del paquete ocupa como máximo 8 MB, el mayor archivo para compartir que lee Engine (un paquete de mosaicos conserva sus propios límites, más pequeños), así que un mundo cuyo archivo sea más grande (la instantánea de un mundo muy grande) no puede incluirse en un paquete. Un mundo cuya historia define un `intro` necesita Capability API 1.339 (consulta [El mensaje de introducción](writing-story-scripts.md#the-intro-message)). `tiles` puede ser un paquete de mosaicos de imagen (versión 2 del paquete de mosaicos: hojas PNG sobre una cuadrícula de celdas, con sprites de varias celdas), que necesita Capability API 1.80; Engine decodifica y comprueba sus hojas una vez por versión del paquete. Con la Experience activada, una partida nueva queda fijada al kit del paquete; si el paquete incluye mundos, el jugador elige uno de ellos (con su historia) y no crea ningún otro. Desactivar la Experience devuelve al jugador sus propias opciones. `POST /api/game/create` aplica a una partida el mismo bloqueo. La partida conserva su kit y su mundo como cualquier partida, así que sigue jugándose si se quita el paquete, y dibuja su overworld y sus pueblos con los mosaicos del paquete mientras el paquete esté instalado.

Engine lee los archivos por la ruta de recursos verificada (tamaño declarado de 8 MB como máximo cada uno, con el hash comprobado de nuevo) y los comprueba igual que comprueba los archivos para compartir. Un paquete se rechaza entero, indicando el motivo, cuando un archivo no se puede leer, cuando un mundo se creó con otro kit o no encaja en él, o cuando sus bytes no son los instalados; entonces la Experience no puede empezar una partida. Un conjunto de reglas nunca forma parte de un paquete de mapa: una Experience que necesita sus propias reglas incluye un paquete de conjunto de reglas aparte.

#### Capability API 1.344: paquetes de criaturas

`mapPack.creatures` lista hasta 8 archivos `.creaturepack.json` (cada uno es un recurso declarado,
leído y comprobado como la biblioteca lee un paquete de criaturas). En una partida de la Experience,
cada pelea toma las imágenes de una criatura primero de estos paquetes, en su orden, y después del
paquete de criaturas elegido en la biblioteca.

#### Capability API 1.345: música

Los recursos de un paquete pueden ser audio desde 1.345: `.ogg`, `.mp3` o `.wav`, de 16 MB como máximo
cada uno. `mapPack.music` nombra las pistas de la Experience y cuándo se reproducen:

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

Cada pista también es un recurso declarado, y cada ID de pista nombrado es uno de `tracks`. Un lugar
en `places` es un lugar de uno de los mundos del paquete, por su ID. Fuera de una pelea, el juego
reproduce la pista del lugar; si no tiene, la del lugar más cercano que lo contiene y que tiene una;
si no hay ninguno, `default`; en una pelea, `combat`. La acción `music` de una historia (consulta
[Escribir guiones de historia de Game mode](writing-story-scripts.md)) reproduce una de las
pistas en lugar de todas estas hasta que termina la acción. Sin ninguna de ellas, suena la música
del propio Engine. Un jugador que ha elegido su propia fuente de música (Music DJ, Spotify) escucha
esa en su lugar: su elección siempre tiene prioridad.

#### Capability API 1.346: habitantes

`mapPack.people` es un archivo `.people.json` (un recurso declarado) que añade imágenes y detalles a los habitantes
con nombre de los mundos del paquete. Los habitantes proceden del propio mundo, generados y nombrados
o añadidos a mano en sus ediciones (Pixelforge o la pestaña World), así que están en sus lugares como
cualquier otro; el archivo dice quiénes son:

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person` es un ID de habitante de uno de los mundos del paquete (`<place id>-<n>`, o `-e<n>` para uno añadido a mano), y ese habitante debe tener un nombre allí.
- `portrait` y `expressions` (`neutral`, `happy`, `sad` y las demás expresiones de narración) son imágenes entre los recursos del paquete. El retrato se muestra en el Journal cuando el jugador conoce al habitante, y sus expresiones se usan para las líneas que dice.
- `sprite` es un personaje de los propios mosaicos (de imagen) del paquete, que usa al caminar por mapas de pueblos y lugares en vez de un sprite elegido automáticamente.
- `description`, `voice` y `lore` se convierten en un lorebook creado con cada partida nueva de la Experience (_Nombre de la Experience_: habitantes), activo desde el primer turno: una entrada por habitante, activada por su nombre, una por entrada de `lore` con sus propias claves y una por entrada del `lore` del propio archivo.

#### Capability API 1.347: compañeros

Un habitante puede ser un compañero: alguien que el grupo puede incorporar, para que a un grupo al
que le falte curación, exploración o una luz en la oscuridad nunca se le impida hacer lo que le pide la historia.

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets` contiene una ficha para cada conjunto de reglas a cuya partida puede incorporarse el compañero, por el ID del conjunto. `v` es la versión de ficha del conjunto para la que se escribieron las configuraciones (las antiguas se migran como las fichas almacenadas).
- `level` nombra los campos de ficha que contienen el nivel de un personaje en ese conjunto de reglas, y el Engine los suma (una ficha multiclase conserva uno por clase). Los campos de nivel de cada configuración deben sumar su `at`, y las configuraciones van en orden ascendente.
- Un compañero se incorpora con la configuración del mayor nivel alcanzado por el grupo (la menor mientras el grupo esté por debajo de todas), y después de cada turno pasa a una configuración superior cuando el grupo la alcanza. Una ficha que el jugador subió por encima de su configuración se deja intacta, y nada reduce un nivel. Su salud, reservas y condiciones se mantienen aparte de la configuración, así que se conservan al subir de nivel. Incluye una configuración por cada nivel en el que el compañero deba ser jugable.
- La historia los incorpora y los deja ir con acciones `recruit` y `dismiss`. Se le comunica al Game Master quiénes son los compañeros, dónde están y qué aportan, y solo puede incorporar a ellos (se rechaza un `[party_change]` que nombre a cualquier otro); los personajes de la propia biblioteca del jugador pueden seguir uniéndose.
- Un compañero se incorpora como cualquier recluta: está en la lista del grupo, lleva su tarjeta y ficha y pelea en combate táctico. En una partida con un conjunto de reglas para el que no tiene ficha, se incorpora con una en blanco.

Un archivo de habitantes con compañeros necesita 1.347; sin ellos, 1.346. Una historia que recluta o
despide a alguien necesita 1.347, y cada habitante que nombra debe ser un compañero del archivo de habitantes del paquete.

#### Capability API 1.350: comprobar un paquete antes de exportarlo

Una app de creación (Pixelforge) puede pedir al Engine que compruebe un paquete de mapa entero antes
de exportarlo, exactamente como se lee uno instalado, sin instalarlo:

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files` contiene cada archivo JSON que nombra el bloque (kit, mundos, mosaicos, paquetes de criaturas,
habitantes), ya analizado; `assets` lista los demás recursos del paquete (imágenes, audio) por ruta y
tamaño. La respuesta es
`{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }`: `minor` es la
versión menor de Capability API (1.`minor`) que necesita el paquete, e `issues` nombra cada problema
por la clave del bloque (`mapPack.music.default`) o el archivo en que está. Se informan todas las
reglas del propio manifiesto (recursos declarados, IDs de pistas, tamaños de audio); las comprobaciones
de los archivos se detienen en el primer problema, como durante una instalación.

#### Capability API 1.351: estaciones retenidas

La historia de un mundo puede mantener lugares en una estación sea cual sea la fecha (`seasons` y la
acción `season`: consulta [escribir guiones de historia](writing-story-scripts.md#seasons)),
y los campos de batalla de un mundo pueden pintarse con estaciones (filas `seasons` y `seasonKeys`).
Un paquete de mapa con cualquiera de ellas necesita 1.351. El mapa del mundo lee los lugares retenidos
como `seasons` (ID de lugar a estación, `*` para el mundo entero) desde
`GET /api/game/:chatId/overworld`; un campo de batalla creado lleva las estaciones iniciales de sus
casillas como `seasons`, con claves `"x,y"`.

<a id="capability-api-1355-ruleset-overlays"></a>

#### Capability API 1.355: superposiciones de conjuntos de reglas

El paquete de mapa de una Experience puede añadir contenido a los conjuntos de reglas de sus partidas
mientras la Experience está activada: sus propias criaturas, condiciones y objetos, que no le corresponde
incluir al paquete del conjunto de reglas.

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

Cada `.overlay.json` (declarado como recurso igual que los demás archivos del paquete) es para un
conjunto de reglas, por su ID. Un conjunto importado desde un archivo (`local/<id>`) o un repositorio
(`<owner>/<id>`) usa la superposición para su ID sin calificar, salvo que el paquete nombre también su ID exacto:

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags` se une a `combat.creatureTypes.tags` del conjunto, `conditions` a su `combat.conditions`,
`sheetConditions` a su `sheet.live.conditions`, `creatures` a su catálogo `creatures`, y cada lista de
`catalogs` al catálogo de ese ID. Una partida de ese conjunto con la Experience activada usa el conjunto
con todo ello combinado (peleas de historia, `give`, los usos del propio Game Master), y el conjunto se
vuelve a validar entero: una superposición cuyas entradas no encajan en él o que reutiliza un ID que tiene
el conjunto se deja fuera entera, y la partida usa el conjunto tal como estaba.
`POST /api/game/experience/check` combina cada superposición con su conjunto instalado e informa de lo que no encaja.

Desde Capability API 1.367 una superposición también puede añadir contadores de ficha,
`"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`, con la estructura de `sheet.live.tracks` del conjunto y
unidos a ellos: un contador declarado por la superposición se muestra en la ficha y se modifica mediante
comandos de ficha; el Held Ground de una historia o la regla de luz de
un tablero pueden marcarlo. Un paquete con una superposición que añade contadores necesita 1.367.

#### Capability API 1.357: aspectos de mazmorra y descripciones para el Game Master de mapas hechos a mano

Los mapas hechos a mano de una Experience pueden dibujarse con sus propios aspectos, además de los
conjuntos de cueva, cripta, templo y estación de la biblioteca, y describirse al Game Master con sus propias palabras.

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

Cada uno es un paquete de mosaicos de imagen (`tilePackVersion` 2) dispuesto como conjunto de mazmorra:
`dn_floor`, `dn_wall`, `dn_liquid`, `dn_prop0` a `dn_prop7` (`dn_liquid` puede tener piezas de borde,
como un conjunto de biblioteca). Debe dibujar al menos `dn_floor` y `dn_wall`; el resto recurre a
colores planos. Un mapa a mano (`edits.maps`) cuyo `pack` es uno de sus IDs se dibuja con él, antes que
cualquier paquete de biblioteca de ese ID. No puede haber dos con el mismo ID.

Un mapa a mano también puede llevar sus propias palabras para el Game Master:

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props` es una entrada por espacio de elemento de escenario, de 0 a 7 (`null` para uno sin describir).
Entonces se le describe el mapa al Game Master como "Un lugar hecho a mano (tierra con rastrojos,
muros de maíz en pie), con una zanja de agua de lluvia; dentro: un espantapájaros (2), un santuario de
muñecas de maíz", en vez de decir solo que se hizo a mano. Ambos necesitan una Experience que declare 1.357.

<a id="capability-api-1359-items-that-cost-a-story-number"></a>

#### Capability API 1.359: objetos que cuestan un número de historia

Una superposición puede nombrar objetos cuyo uso gasta (o suma a) uno de los indicadores numéricos de
historia de la Experience:

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item` es `catalog/entry` del conjunto combinado (cuentan los objetos de la propia superposición),
nombrado una sola vez. En una pelea, usar ese objeto (el objeto de ficha del combatiente que actúa)
se rechaza mientras el indicador, con los gastos aún no registrados, esté por debajo de `atLeast`:
"Jar of Someone Else's Death necesita 2 Debts Settled; el grupo tiene 1". Un uso aceptado por la pelea
se conserva con la partida, y el siguiente turno de historia lo registra una vez (`spend="<id>"`, por
el Engine), dentro del `min` y `max` del indicador, y le comunica al Game Master cuánto costó. Cada
indicador debe ser un indicador numérico de una de las historias del paquete. Un paquete de mapa con
`storyUses` necesita 1.359.

#### Capability API 1.360: grupos de más de seis y compañeros que nunca pelean

Las variantes de una pelea de historia pueden ser para grupos de más de seis o sin límite superior
(`"party": { "min": 7 }`), y una condición de historia puede preguntar el tamaño del grupo
(`{ "partySize": { "is": ">=", "value": 7 } }`; consulta
[escribir guiones de historia](writing-story-scripts.md#conditions)).

Un compañero del archivo de habitantes puede no pelear nunca:

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

Viaja con el grupo y se le comunica al Game Master que nunca pelea, pero no cuenta en el tamaño del
grupo (para variantes de pelea y condiciones `partySize`) ni se lo incluye en sus peleas. Un archivo
de habitantes con uno necesita 1.360.

### Capability API 1.372: valores de configuración del GM

`contributions.gameSurface.setup.defaults` establece lo que se rellena al elegir la Experience en el
asistente de Game. La pestaña Experience de Pixelforge lo escribe. Todas las claves son opcionales y
el jugador puede seguir cambiando cada valor:

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name`: como máximo 100 caracteres.
- `genre` y `tone`: de 1 a 12 nombres cada uno, de 60 caracteres como máximo, sin comas. Unida, cada lista se mantiene dentro de 200 caracteres.
- `difficulty`: `Casual`, `Normal`, `Hard` o `Brutal`.
- `rating`: `sfw` o `nsfw`.
- `combatStyle`: `classic`, `tactical` o `narrated` (1.878).
- Límites de texto: `setting` 4.000 caracteres, `language` 100, `playerGoals` y `preferences` 2.000, `gameSpecialInstructions` 2.000, `artStylePrompt` 500.

`intro` es el mensaje de introducción del Game Master (1.339), con las mismas reglas que el `intro`
de un guion de historia (consulta
[Escribir guiones de historia](writing-story-scripts.md#the-intro-message)). Es el único
valor que bloquea. Una introducción bloqueada se muestra como solo lectura en el asistente, y la
partida empieza con ella sea cual sea la configuración enviada. La partida conserva la introducción
tal como era cuando comenzó (`chat.metadata.gameExperienceIntro`). Tiene prioridad sobre el `intro` de la
propia historia. Una importación de archivo de configuración conserva sus propios valores, y desactivar
la Experience deja los valores rellenados tal como están.

### Capability API 1.373: archivos de Experience

Una Experience que solo contiene imágenes, música y datos puede distribuirse como un archivo
`<id>.experience.json` en lugar de un zip de paquete. Los jugadores lo importan desde la sección
Experiences del asistente de Game con **Import an experience file** (Importar un archivo de Experience);
no necesita catálogo de agentes.

Su manifiesto tiene `"kind": ["experience"]` y nada más en `kind`, necesita `capabilityApi` 1.373 o
posterior y no lleva código: `entrypoints` es `{}`, `permissions` está vacío, no hay `restartRequired`
ni `prepareBeforeStart`, y `contributions.slots` es exactamente `["game-surface"]`. Cada archivo de
`files` es `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.ogg`, `.mp3`, `.wav` o `.json`. La superficie
de juego no dibuja nada propio; la Experience funciona mediante sus contribuciones `gameSurface`
(configuración, mapas, mundos, paquetes de criaturas, música).

El archivo es JSON con sus claves en este orden:

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest` es el manifiesto del paquete descrito arriba, de 1 MB como máximo, y aparece antes de cualquier archivo.
- `files` asigna cada ruta de `files` del manifiesto a sus bytes en base64 estándar (relleno solo al final, sin espacios en blanco ni saltos de línea dentro). Cada archivo listado aparece exactamente una vez y no aparece ningún otro.
- Las rutas se escriben sin escapes, así que se rechaza una ruta con comillas, barra inversa, carácter de control o sustituto aislado.

Antes de enviar nada, el asistente lee solo el principio del archivo, hasta el final de su manifiesto,
y muestra una revisión: nombre, versión y descripción, tamaño de importación, cuánto corresponde a
imágenes, música y datos, e Import (Importar) y Don't import (No importar). Import envía el archivo a
`POST /api/capability-packages/experience-file` (tipo de contenido
`application/vnd.marinara.experience+json`). El servidor lo lee a medida que llega, escribe cada archivo
en una carpeta temporal y comprueba su tamaño y `sha256` contra el manifiesto. Se rechaza un archivo
que no coincide, que falta o sobra, que está truncado o que es de una versión anterior a la instalada,
y no se conserva nada de lo escrito.

Después, el contenido de cada archivo debe coincidir con su extensión. Las imágenes pasan la comprobación de firma que
usan las importaciones de tarjetas de personaje (`isAllowedImageBuffer`) y deben ser del tipo que
nombra su extensión, así que se rechaza una página o un SVG llamado `.png`. Se almacenan sin sus
metadatos: PNG solo conserva los bloques que lo dibujan (sin `tEXt`, `zTXt`, `iTXt`, `eXIf` ni `iCCP`),
JPEG descarta sus comentarios y sus segmentos APP salvo JFIF y Adobe (así que no se conserva la
orientación EXIF), GIF descarta comentarios, texto sin formato y extensiones de aplicación salvo el
recuento de repeticiones, y WebP descarta sus bloques EXIF, XMP e ICC. La música debe ser Ogg Vorbis
u Opus bien formado (se comprueba la suma de verificación de cada página; sus comentarios y carátulas
se vacían sin moverlos), MP3 (se quitan sus etiquetas ID3 y APE) o WAV (solo se conservan sus bloques
`fmt `, `fact` y `data`). Los archivos de datos deben ser JSON UTF-8. Se descarta todo lo que siga al
final de una imagen o un sonido. El manifiesto instalado registra los tamaños y hashes de los archivos
almacenados. Una versión nueva sustituye a la instalada como lo hace una actualización del catálogo.
Un archivo de Experience no puede sustituir a un paquete de otro tipo con el mismo ID.

Una Experience nunca se acepta como zip de paquete. Un catálogo de agentes solo lista una con una URL
de artefacto terminada en `.experience.json`. El Engine instala ese archivo mediante el mismo lector,
comprobaciones y eliminación de metadatos, y lo rechaza salvo que su manifiesto sea el que lista el
catálogo. Una entrada de catálogo que sea una Experience (`kind` `experience` o el espacio
`game-surface`) con cualquier otro artefacto se rechaza antes de descargar nada, y la instalación del
catálogo en el primer inicio omite las Experiences. Las Experiences ya instaladas siguen funcionando.

Pixelforge 0.45.0 exporta una Experience como este archivo y solo abre archivos de Experience.

### Capability API 1.18: mantener la configuración de Experience en el asistente de Game

Un paquete `game-surface` puede declarar `contributions.gameSurface.setup` con la versión 2 del esquema y Capability API 1.18. Engine conserva sus siete pasos habituales de configuración, incluidos **Party** (Grupo), objetivos, modelos y lorebooks. Solo los juegos nuevos ofrecen Experiences; volver a abrir la configuración de un juego existente conserva su Experience y la configuración del paquete. Los paquetes sin esta declaración mantienen su diálogo de configuración anterior.

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

Los tres campos son opcionales. La semilla declarada aparece debajo de la Experience seleccionada con un botón **Randomize** (Elegir al azar). La semilla es un número entero sin signo de 0 a 4294967295; una entrada vacía, fraccionaria, negativa, con exponente o hexadecimal bloquea **Start** (Iniciar). El host escribe la semilla numérica y las constantes declaradas en `experienceConfig`; `config` no puede contener la clave de la semilla. Las constantes deben serializarse en un máximo de 8 000 caracteres. La etiqueta de la semilla es texto de visualización escrito por el paquete; omítela para usar la etiqueta localizada de Engine.

Un requisito de widgets declarado se aplica mientras la Experience está activa. El host fija el control en el valor declarado, lo bloquea y explica qué Experience lo fijó. Importar un archivo de configuración no puede anular el valor declarado. La elección anterior del propio jugador se conserva intacta y se restaura en cuanto se desactiva la Experience. Los controles de configuración del mapa espacial se ocultan para estas Experiences, por lo que no se inicia ningún borrador, plantilla o editor de mapas aparte.

El paso **Lorebooks** (Libros de trasfondo) permite seleccionar hasta 100 entradas individuales habilitadas, incluidas las de libros no adjuntos. Se respetan los libros y las entradas deshabilitados y las exclusiones del chat. Estos identificadores se envían en `GameSetupConfig.activeLorebookEntryIds`. En `/game/setup` son entradas forzadas adicionales: omiten las tiradas de probabilidad, pero mantienen los límites habituales de tokens. El lore global, vinculado a personajes y adjunto sigue participando en el escaneo normal. Los paquetes pueden leer los mismos identificadores seleccionados desde la configuración para su propia solicitud de generación del mundo. Los identificadores de entradas importados que no existen en este equipo se notifican y se omiten.

Importar un archivo de configuración restaura una Experience instalada y compatible y su semilla numérica válida, pero descarta cualquier configuración arbitraria del paquete. El manifiesto actual vuelve a proporcionar las constantes. Un archivo que no incluye una semilla de Experience utilizable deja intacta la semilla aleatoria ya rellenada. Los juegos existentes omiten la importación de Experiences con una explicación. Las instantáneas de creación conservan el nombre de la Experience y la semilla para el resumen de configuración.

Usa de forma independiente la declaración existente de disponibilidad de inicio cuando el mundo deba prepararse antes del primer turno. Declara API 1.18 como mínimo del paquete; los hosts anteriores no pueden interpretar esta declaración de configuración.

### Capability API 1.71: leer los mensajes como los leen los agentes

En el modo Roleplay, un mensaje puede llevar susurros que no forman parte de su `content`. Todos los agentes que ejecuta Engine los leen, y un paquete que lee el chat por su cuenta ahora puede leer el mismo texto. Cada registro de `persistence.listMessages(chatId)` recibe `agentContent`: el mensaje tal como lo leen los agentes de Engine. Cada susurro aparece en su lugar, marcado como `[Private whisper to <name>: …]`, y un mensaje que solo es un susurro se lee como sus susurros. Una frase enmascarada aparece como `[mask: show="…" truth="…"]`; el jugador solo lee `show`. Un documento que entrega un personaje, como una carta, va después del mensaje. Las notas privadas del jugador se omiten.

`agentContent` solo está presente en los chats de Roleplay. Falta en los demás modos y en una sala multijugador alojada, donde todos ven lo que escriben los agentes. `content` nunca cambia: sigue siendo el texto público. `extra` tampoco cambia: son los datos guardados del mensaje, con todos los susurros, en todos los modos. Nunca muestres texto construido a partir de él a jugadores o personajes a los que no iba dirigido un susurro, y nunca muestres la verdad de una máscara.

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

Los Engine anteriores omiten el campo, así que un paquete que lee `agentContent ?? content` no necesita declarar 1.71. Necesita el permiso `chat-read`, como `listMessages`. Los susurros son privados: cualquier cosa que un paquete escriba a partir de ellos, como una nota o un recuerdo, puede llegar a personajes a los que no iba dirigido el susurro.

### Capability API 1.68: generar el embedding de las consultas de búsqueda como consultas

`embeddings.embed(texts, signal?, inputType?)` acepta un tercer argumento: pasa `"query"` para el texto de búsqueda, como una consulta de recuperación. Los textos usan `"document"` de forma predeterminada. Algunos modelos de embeddings esperan un prefijo en las consultas, y algunos también en los documentos: e5 y nomic-embed-text usan uno para cada tipo, y Snowflake Arctic Embed v2 solo añade prefijo a las consultas. Engine añade el adecuado. La recuperación es peor cuando el embedding de una consulta se genera como documento. Otros modelos, incluido el generador MiniLM integrado, no reciben prefijo en ningún caso. El tipo de entrada no cambia `spaceId`, así que los vectores guardados siguen siendo comparables y no hace falta volver a generar ningún embedding.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

Un Engine anterior ignora el tercer argumento, así que un paquete siempre puede pasarlo y no necesita declarar 1.68. Pasa el tipo de entrada como tercer argumento, nunca dentro de un objeto de opciones: un Engine anterior entrega el segundo argumento directamente al proveedor como señal de cancelación.

### Capability API 1.67: abrir un personaje en el editor

La vista del navegador recibe `openCharacter(characterId, { tab })`. Abre el editor de personajes, en la pestaña indicada si se da una, para que un paquete pueda llevar al usuario a un campo de la tarjeta que lee. Los Engines anteriores no lo tienen: comprueba que `openCharacter` exista antes de mostrar el enlace.

Desde #9191, `tab` también admite una sección dentro de una pestaña: `character-sheet`, `image-instructions`, `sprites` o
`gallery`, todas en **Images** (Imágenes). Antes `sprites` y `gallery` eran pestañas, así que los enlaces antiguos siguen funcionando.
Las instrucciones para selfies del personaje (`conversationImageInstructions`) pasaron de `convo` a `image-instructions`.
Una Engine anterior a #9191 desconoce ese id y abre el editor al principio.

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66: escenas a partir de hilos de paquetes

Una escena de roleplay suele ramificarse desde una Conversation (`/scene`). Un paquete que tenga el nuevo permiso `scenes` puede hacer que sus propios hilos, como un hilo de mensajes directos, sean el origen. La escena es un chat de escena normal: el mismo planificador, el mismo cuadro de preferencias del prompt, las mismas instrucciones de escena, los controles End scene, Discard y Convert, y la misma memoria del personaje cuando concluye. El paquete se encarga del lado del hilo: lo que lee el planificador, el bloqueo mientras dura la escena y lo que ocurre con el resumen.

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

La vista del navegador (`home-browser-tab`) recibe estas props:

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })` abre el cuadro de preferencias del prompt de la escena, planifica y crea la escena, y abre su chat. Pasa `plan` (un `SceneFullPlan`: nombre, descripción, escenario oculto, primer mensaje, prompt de sistema de la escena, clasificación, historia de la relación, guía de participación, fondo y reparto) para escribir la escena tú mismo; se omiten el cuadro y el planificador de Engine, y la escena se crea exactamente como se planificó. Se resuelve como `{ chatId }`, o `null` cuando el usuario cancela o la creación falla (el usuario ve el motivo). La función auxiliar siempre usa el id del propio paquete. La función auxiliar facilita el trabajo, pero no constituye un límite de seguridad: las rutas de escena aceptan cualquier id de paquete, así que `getContext` debe devolver solo lo que el jugador puede ver en ese hilo de todos modos.
- `openChat(chatId)` va a un chat, para un botón "Go to scene" en un hilo bloqueado.
- `focusSceneOriginId` es el hilo que hay que mostrar cuando el usuario vuelve de una escena (Back, End scene, Discard). Llama a `onFocusSceneOriginHandled()` una vez que lo hayas mostrado.

Reglas que conviene conocer:

- `data` son los ajustes propios de esta escena, un objeto JSON plano de como máximo 4.000 caracteres. Engine lo guarda con la escena y lo pasa a `claim(originId, { sceneChatId, characterIds, data })` y a `release` como `end.data`, para que cada escena pueda decidir por sí misma: `claim` puede admitir una escena sin bloquear (devuelve `true` y no guarda nada), y `release` puede desbloquear sin tomar el resumen, o tomarlo con el alcance que pidió la escena.
- Solo `getContext` es obligatorio. Un paquete que solo quiere iniciar escenas omite `claim` y `release`: no se bloquea nada, pueden ejecutarse cualquier número de escenas desde el mismo origen y no se entrega nada cuando terminan (**Back** sigue volviendo al paquete). Omite solo `release` para bloquear sin conocer el resultado, o solo `claim` para conocer los resultados sin bloqueo.
- Un proveedor por paquete; registrarlo de nuevo lo reemplaza, y desactivar el paquete lo quita.
- `characterIds` deben ser personajes de Engine; los ID desconocidos se descartan, y se rechaza un contexto sin ningún personaje conocido. Un `personaId` desconocido se trata como ninguno. `notes` se entrega al planificador y, con la transcripción, al escritor de la escena como contexto oculto. No tiene un límite fijo de longitud y solo se acorta cuando no cabe en la ventana de contexto del modelo.
- `claim` se ejecuta después de que exista el chat de escena. `false` lo descarta con un 409; una excepción lo descarta con un 503. `getContext`, `claim` y `release` tienen 8 segundos cada uno: un `getContext` o un `claim` que llega tarde cuenta como fallo (503, se elimina el chat de escena), y un `release` que llega tarde se registra y se ignora.
- `release` recibe `concluded` (con `summary`, `description`, `scenario`, `rating` y el reparto), `abandoned`, `deleted` o `converted`. Debe ser idempotente y debe ignorar una escena que no tenga el bloqueo. Una liberación que lanza una excepción, o que llega mientras el paquete está inactivo, se registra y se ignora: el chat de escena queda terminado de todos modos, así que concilia un bloqueo obsoleto leyendo el chat de escena con `chat-read`. Sus metadatos tienen `sceneStatus`, y una escena concluida también tiene `sceneSummary`.
- Engine no escribe nada en una Conversation para un origen de paquete. La memoria del personaje se guarda al concluir exactamente igual que en una escena de Conversation.

`scenes` se rechaza en un manifiesto que declara un `capabilityApi` anterior a 1.66.

<a id="capability-api-1376-home-browser-fullscreen"></a>

### Capability API 1.376: pantalla completa del navegador de Home

Una vista `home-browser-tab` recibe `capabilityProps.browserFullscreen`:

- `active`: indica si este paquete ocupa actualmente el área de contenido del navegador de Home.
- `setActive(boolean)`: entra o sale de pantalla completa para este paquete activo.
- `enterLabel` y `exitLabel`: etiquetas accesibles localizadas para el botón.

Es pantalla completa dentro de la aplicación: se ocultan las pestañas, la barra de direcciones y los marcadores de Home, mientras que la barra superior de Engine sigue disponible. No llama a la API Fullscreen del navegador ni requiere que el navegador la admita. El estado es temporal y se reinicia al salir del paquete o de Home. Mantén un botón para salir en todas las pantallas del paquete y usa `aria-pressed` para reflejar `active`. Los cambios de propiedades deben actualizar el botón sin sustituir los formularios sin terminar. Los paquetes que dependan de este control declaran Capability API 1.376 o posterior; los anteriores pueden mantener sus diseños actuales.

<a id="capability-api-1814-cache-the-stable-part-of-a-package-prompt"></a>

### Capability API 1.814: guardar en caché la parte estable del prompt de un paquete

Un paquete que escribe con `api.runtime.languageModels` puede marcar dónde termina la parte de su prompt que es igual en cada llamada: establece `cacheBreakpoint: true` en un mensaje que se pasa a `chatComplete`. El prompt hasta ese mensaje, incluido, se guarda en caché, así que las llamadas posteriores que empiezan con el mismo texto pagan menos por él. Pon primero las instrucciones, las fichas de personaje y la historia hasta ahora, mantenlas idénticas byte a byte de una llamada a otra, y pon lo que cambia después del mensaje marcado.

La llamada sigue el ajuste **Enable prompt caching** (Activar caché de prompts) de su conexión, igual que cualquier otra llamada que use esa conexión (1.840). Si está desactivado, el Engine no pide guardar nada en caché e ignora el marcador, aunque los proveedores que guardan en caché por su cuenta, incluido Claude (Subscription), siguen haciéndolo. Si está activado:

- Anthropic: el Engine coloca un punto de interrupción de caché en cada mensaje marcado, incluidos los mensajes de sistema, y no añade ninguno propio. Una llamada sin ningún mensaje marcado se guarda en caché donde lo hace la conexión: el último mensaje de sistema y el mensaje que indica **Cache depth** (Profundidad de caché). La caché dura 5 minutos, o 1 hora (consulta 1.815). Una escritura en caché cuesta más que el precio de entrada, una sola vez, y una lectura cuesta una fracción de él; las tarifas exactas dependen del modelo, así que consulta los precios de los modelos de Anthropic. Anthropic acepta como máximo cuatro puntos de interrupción: si hay más mensajes marcados, cuentan los cuatro últimos. Un mensaje marcado sin texto marca en su lugar el mensaje anterior. Un prefijo más corto que el mínimo del modelo no se guarda en caché y cuesta lo normal.
- OpenAI, Gemini, xAI y DeepSeek guardan en caché por su cuenta los prefijos idénticos: el marcador no cambia nada.
- OpenRouter no acepta el marcador: la llamada se guarda en caché donde lo hace la conexión. Los endpoints personalizados compatibles con OpenAI lo ignoran.
- Claude (Subscription): el Agent SDK guarda en caché por su cuenta y el marcador no se envía.

`usage` informa `cachedPromptTokens` (leídos de la caché) y `cacheWritePromptTokens` (escritos en ella) cuando el proveedor los informa. `promptTokens` se sigue contando a la manera del proveedor. En Anthropic y Claude (Subscription) es solo la entrada que ni se leyó de la caché ni se escribió en ella, así que el prompt completo es `promptTokens + cachedPromptTokens + cacheWritePromptTokens`, y `promptTokens` se reduce a la parte final sin caché en cuanto una llamada se guarda en caché. Las rutas compatibles con OpenAI (incluido OpenRouter) y Gemini ya cuentan los tokens en caché en `promptTokens`, así que sumarlos de nuevo los cuenta dos veces.

Los Engines anteriores ignoran el campo, así que un paquete siempre puede establecerlo. Declara 1.814 cuando el paquete dependa de la caché o de los datos de uso de la caché.

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

<a id="capability-api-1815-choose-how-long-a-package-prompt-stays-cached"></a>

### Capability API 1.815: elegir cuánto tiempo permanece en caché el prompt de un paquete

`chatComplete` acepta `cacheTtl: "5m" | "1h"`: cuánto tiempo permanece en caché el prompt de la llamada en Anthropic y en Claude a través de OpenRouter. Cuando el ajuste **Extended token caching (1 hour)** (Caché de tokens extendida: 1 hora) de la conexión está activado, la caché dura una hora pida lo que pida la llamada (1.840). Cuando está desactivado, `"1h"` pide una hora, y con `"5m"` o sin la opción la caché dura 5 minutos. Pide `"1h"` cuando el mismo prefijo vuelve con más de cinco minutos de separación, por ejemplo el contexto de una historia que cada escena reutiliza mientras el jugador lee. Una escritura en caché de 1 hora cuesta más que una de 5 minutos, así que solo compensa cuando el prefijo se vuelve a leer dentro de esa hora.

En una conexión con **Enable prompt caching** desactivado, la opción no cambia nada, ya que no se guarda nada en caché. Los proveedores que guardan en caché por su cuenta (OpenAI, Gemini, xAI, DeepSeek) la ignoran. Claude (Subscription) guarda en caché en cualquier caso: `"1h"` o la caché de 1 hora de la conexión le piden una hora al Agent SDK, `"5m"` pide 5 minutos y, sin `cacheTtl`, se aplica el valor predeterminado de Claude para la cuenta, como en sus chats.

Los Engines anteriores ignoran la opción, así que un paquete siempre puede pasarla. Declara 1.815 cuando el paquete dependa de ella.

<a id="capability-api-1851-help-icon"></a>

### Capability API 1.851: icono de ayuda

`__MARINARA_HOST__.components.HelpTooltip` es el icono de ayuda `?` compartido del Engine: pasa `text` (y, de forma opcional, `label`, `ariaLabel`, `side`, `wide` o `icon: "info"`). Se muestra al pasar el cursor o al tocar, y abrir uno cierra cualquier otro. Comprueba su disponibilidad antes de usarlo; no requiere ningún permiso.

### Capability API 1.859: menú contextual con clic derecho

`__MARINARA_HOST__.components.ContextMenu` es el menú contextual compartido del Engine que se abre con clic derecho y se ancla a un punto: pasa `x`, `y`,
`items` (cada uno con `{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`) y
`onClose`, además de los parámetros opcionales `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside` o `targetDocument`
para ventanas separadas. Comprueba su disponibilidad antes de usarlo; no requiere ningún permiso.

<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>

### Capability API 1.850: colocación y agrupación de lorebooks en tiempo de ejecución

`api.registerLorebookProvider(handler, { timeoutMs })` permite que un paquete devuelva entradas de lorebook para que el Engine las coloque. El argumento de opciones es opcional. Requiere los permisos `prompt-context` y `chat-read` (el manejador recibe el texto de los mensajes en `scanMessages`) y una reclamación de `registerLorebookClaims` para el chat actual. Comprueba si el método opcional existe o declara la API de capacidades 1.850 cuando el paquete lo requiera. El registro devuelve una función de limpieza; la desactivación elimina el proveedor y rechaza los registros procedentes de la activación finalizada.

El manejador recibe `(request, context)` y devuelve `{ entries, handledLorebookIds?, diagnostics? }`. `request` contiene `chatId`, `chatMeta`, `characterIds`, `personaId`, `activeLorebookIds`, `excludedLorebookIds`, `scanMessages`, `presetOutletNames`, `previewOnly` y `generationTriggers`. Aquí las exclusiones incluyen las del usuario y las del host, sin las reclamaciones de paquetes. `presetOutletNames` enumera los nombres únicos y sin espacios sobrantes de las macros `{{outlet::name}}` en las secciones activadas del preset; las secciones y los grupos desactivados se omiten. Los nombres siguen distinguiendo mayúsculas de minúsculas. `context` identifica el paquete y su versión, y lleva el contexto de capacidades de quien llama. Cada proveedor recibe su propia copia de `request`, incluidos los arrays y `chatMeta`, así que modificarla no afecta ni al escaneo del Engine ni a otro proveedor; las listas de reclamaciones y el resto del estado de escaneo del host no forman parte de ella. `request.mode` es el modo autoritativo del chat, con prioridad sobre `chatMeta.chatMode` y `chatMeta.mode`. `regenerateMessageId` identifica el mensaje que un swipe reemplaza, y siempre es `null` (nunca `undefined`) cuando no hay ninguno: una respuesta nueva o un escaneo sin respuesta, como la vista previa del editor de presets. `currentLocation` es null si no hay un mapa que pertenezca al modo actual; en caso contrario contiene `{ locationId, path, lorebookEntryIds }` de la ubicación resuelta de World Maps. Las vistas previas ejecutan el mismo proveedor con `previewOnly: true`; el manejador debe devolver sus selecciones sin registrar estado. Los proveedores no se ejecutan en salas multijugador alojadas ni para listas exactas de entradas seleccionadas por el jugador. El Peek prompt de un chat de Conversation no ejecuta proveedores de lorebooks (no pasa ningún escaneo de proveedores), así que el trasfondo del proveedor aparece en la generación pero no allí.

Toda contribución requiere `lorebookId`, que debe estar reclamado por el paquete que la devuelve. El Engine emite una advertencia y descarta las contribuciones no reclamadas. Con `entryId`, el Engine resuelve la entrada guardada habilitada y verifica que pertenezca a ese lorebook. Los libros, entradas y carpetas ancestro desactivados, los agentes de origen excluidos y las exclusiones del usuario siguen teniendo prioridad. Sin `entryId`, proporciona `content`; `id` y `name` son opcionales, y el Engine asigna un espacio de nombres por paquete al id en línea. Las contribuciones en línea también requieren un libro existente, habilitado y reclamado, y respetan las exclusiones del usuario y de origen. Todas las contribuciones respetan el alcance de chat del libro. Se excluyen las entradas guardadas cuyos swipes de mensaje de origen falten o estén inactivos.

| Campo de entrada | Comportamiento |
| --- | --- |
| `content` | Sustituye la plantilla sin procesar de una entrada en línea o guardada. Si se omite, se usa el contenido guardado. El Engine expande los includes y resuelve las macros antes de la colocación. |
| `position` | `before`, `after`, `depth` u `outlet`. Usa de forma predeterminada la posición guardada, o `before` en las entradas en línea. |
| `depth`, `role` | Usan de forma predeterminada los valores guardados, o profundidad `4` y rol `system`. Los roles son `system`, `user` y `assistant`. |
| `outletName` | Destino de outlet con nombre. Usa de forma predeterminada el nombre guardado. Un outlet sin nombre no tiene destino de inyección. |
| `order` | Se intercala con las entradas nativas en la misma colocación; usa de forma predeterminada el orden guardado o `100`. |
| `groupTag` | Las entradas visibles adyacentes que comparten una etiqueta sin espacios sobrantes y no vacía reciben un único envoltorio en el formato `xml`, `markdown` o `none` del preset. Cada grupo Before, After y de outlet con nombre se agrupa por separado; los grupos de profundidad también requieren la misma profundidad y el mismo rol. El contenido vacío se descarta tras resolver las macros, así que los grupos vacíos no emiten nada. |
| `score`, `source` | Metadatos opcionales de activación conservados en los resultados del escaneo. |

Las entradas de proveedores se deduplican por id de entrada, con prioridad para la colocación del proveedor, y conservan las imágenes guardadas. Las entradas guardadas que solo tienen imágenes siguen activas cuando el texto resuelto está vacío. Las entradas guardadas de proveedores usan las anulaciones efímeras por chat y consumen una cuenta cuando se incluyen en un turno en vivo; las vistas previas no modifican los contadores. Las entradas en línea no tienen contador persistido. Los proveedores no hacen avanzar el estado nativo de sticky, cooldown ni delay, y conservan el estado actual de las entradas de los libros que cubren. Las entradas de proveedores no cuentan contra el presupuesto de tokens de lorebook del Engine: el paquete las eligió y gestiona su propio presupuesto de recuperación.

Los proveedores comparten el plazo predeterminado de 2 s de prompt-context. El `timeoutMs` del registro puede ampliarlo hasta 5 s; un tiempo límite explícito de quien llama tiene prioridad, con los mismos límites. Una excepción, un tiempo límite agotado, un campo `entries` mal formado que no sea un array, o un proveedor liberado o reemplazado antes de su turno o mientras su manejador se ejecutaba (se descarta el resultado obsoleto), devuelve solo los libros reclamados de ese paquete al escaneo nativo. Los proveedores gestionan las reclamaciones que excluyó el propio escaneo; no se vuelve a llamar al resolvedor de reclamaciones. La única excepción a la devolución al escaneo nativo: un libro que también reclama un paquete sin proveedor permanece con el contribuyente de prompt-context de ese paquete (y su respaldo de libros reclamados si falla), para que un proveedor que falle no lo inserte una segunda vez en el prompt. La vista previa del preset no ejecuta contribuyentes ni respaldo, así que selecciona una sola vez las reclamaciones de los paquetes que tienen un proveedor, tanto para la exclusión como para el despacho: los libros reclamados por un paquete sin proveedor se quedan en su escaneo nativo, un proveedor registrado después de la selección no se ejecuta para este escaneo y uno liberado después devuelve sus libros. Las exclusiones del usuario y del host siguen vigentes. Un `{ entries: [] }` correcto gestiona los libros reclamados sin escaneo de respaldo. `handledLorebookIds` equivale de forma predeterminada a todas las reclamaciones del paquete; un subconjunto explícito deja los demás libros reclamados al escaneo nativo. Los contribuyentes de prompt-context de la API 1.849 conservan su reescaneo existente de libros reclamados.

<a id="capability-api-1849-lorebook-management-for-packages"></a>

### Capability API 1.849: gestión de lorebooks para paquetes

Para paquetes que gestionan lorebooks por su cuenta, como Lorebook Manager: su grafo, su recuperación y su actualizador posterior al turno.

**Lecturas y escrituras de entradas** en `api.runtime.resources` (todas opcionales, así que comprueba su disponibilidad):

- `listLorebookSummaries(lorebookIds?)` devuelve lorebooks con sus entradas como resúmenes: `name`, `description`, `tag`, `keys`, `secondaryKeys`, `enabled`, `constant`, `locked`, `relationships` y `updatedAt`, sin contenido. Úsalo para enrutamiento, grafos y una pasada económica de modelo sobre muchas entradas.
- `createLorebookEntry(lorebookId, entry)` crea una entrada y la devuelve, id incluido.
- `updateLorebookEntry(entryId, patch)` cambia solo los campos que nombra el parche y devuelve la entrada, o `null` para un id desconocido. Una entrada bloqueada se rechaza salvo que el parche solo la desbloquee.
- Ambas escrituras se validan con el esquema del editor de lorebooks (un campo mal formado lanza un error y uno desconocido se descarta) y mantienen sincronizado el libro incrustado de un personaje, igual que al guardar desde el editor.

**Reclamaciones de lorebooks.** `api.registerLorebookClaims(resolver)` necesita el permiso `prompt-context`. En cada escaneo, el Engine llama a `resolver({ chatId, chatMode, chatMeta })`, y los ids de lorebook que devuelve se omiten en el propio escaneo del Engine para ese chat. Un libro reclamado queda fuera independientemente de cómo esté adjunto (chat, personaje, persona o global), y lo mismo ocurre con sus entradas `current_location` de World Maps. Úsalo cuando el paquete inyecte esos libros por su cuenta mediante su contribuyente de contexto del prompt, para que no se inyecten dos veces.

- El resolvedor debe ser síncrono y ligero, así que responde desde el estado que el paquete mantiene en memoria (por ejemplo, sus vínculos de chat). Un resolvedor que lanza un error o devuelve una promesa no reclama nada.
- No se escribe nada en el chat. Las reclamaciones terminan cuando el paquete se desactiva o se desinstala, y no se aplican en salas multijugador alojadas, donde el contexto de paquetes no se ejecuta.
- Las reclamaciones se aplican a los escaneos que construyen el prompt (generación, el Peek prompt de un chat, reintentos, el escaneo de prueba de lorebooks) y al contexto de lorebook que los agentes leen allí. La vista previa del editor de presets construye el prompt directamente y no ejecuta contexto de paquetes, así que mantiene los libros reclamados en su escaneo nativo. Un chat de Roleplay con Advanced memory activado es la excepción: su vista previa pasa por la simulación, que ejecuta contexto de paquetes y aplica reclamaciones. No ocultan un libro frente a comprobaciones de pertenencia, `{{include::}}`, disparadores de lorebook de agentes ni entradas que el usuario elige explícitamente (configuración de Game, selecciones de trasfondo de Game).
- El escaneo se ejecuta antes que los contribuyentes, así que un libro reclamado solo lo inyecta el paquete. Si su contribuyente lanza un error, agota el tiempo límite o no está registrado cuando se ejecuta el turno, el Engine vuelve a escanear los libros reclamados de ese paquete igual que habría hecho sin la reclamación (palabras clave, constantes, entradas de ubicación actual; sin embeddings ni declaraciones de decisión), dentro de lo que el escaneo del turno dejó del presupuesto de tokens de lorebook, y coloca el resultado donde habría ido el texto del paquete, para no perder trasfondo. Un libro que otro reclamante entregó en ese turno no se vuelve a escanear, ni tampoco uno que un proveedor de lorebooks de 1.850 cubrió en el escaneo (lo colocó o lo devolvió al escaneo nativo). Las entradas restauradas cuentan como propias del turno: un turno de grupo Individual sigue descartando las limitadas a otro personaje, y sus imágenes se incluyen. Una excepción: una conversación de grupo Individual que escanea lorebooks por cada personaje que responde no recibe reescaneo ese turno. Devuelve de todas formas tu resultado local cuando falle una llamada opcional al modelo: el respaldo es solo una medida de protección.
- La sección Lorebooks del chat muestra "Handled by <package name>" en un libro reclamado. `GET /api/chats/:id/lorebook-claims` devuelve `{ claims: [{ packageId, packageName, lorebookIds }] }`.

**Plazo más largo para contribuyentes.** `api.registerPromptContext(contributor, { timeoutMs })` puede pedir un plazo entre el predeterminado de 2 s y 5 s, para un contribuyente que hace una llamada al modelo sobre sus candidatos. Cada segundo retrasa la respuesta, así que devuelve un respaldo local cuando la llamada tarde demasiado y pide solo lo que necesite.

**EntityRef.** Las claves de `LorebookEntry.relationships` son ids de entrada simples o referencias tipadas `<kind>:<id>` a otros elementos: `char:`, `persona:`, `book:`, `loc:`, `npc:`, `item:`, `itemdef:`, `lore:`. `@marinara-engine/shared` exporta `parseEntityRef`, `formatEntityRef`, `toRelationshipKey` (guarda entradas simples y todo lo demás tipado; un id de entrada que se leería como otra cosa, como `loc:5` o `lore:abc`, conserva el prefijo explícito `lore:`) y `remapEntryRelationships`. Duplicar un lorebook reasigna los enlaces entre sus propias entradas y conserva todos los demás enlaces. Antes de 1.849 descartaba los enlaces a tarjetas, personas y otros libros.

<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>

### Capability API 1.848: selectores del host, ventana flotante y enlaces profundos a editores

`__MARINARA_HOST__.components` añade los selectores compartidos con búsqueda (`CharacterSelect`, `LorebookPickerField`, `LorebookListField`, `LorebookPickerWindow`, `PickerField`, `PickerListField`, `PickerListWindow`) y `FloatingWindow`. Los paquetes renderizados en la vista de detalles de un agente también reciben `onOpenCharacter(characterId)` y `onOpenPersona(personaId)` junto a `onOpenLorebook(lorebookId, entryId?)`, donde pasar `entryId` salta directamente a esa entrada del lorebook y la despliega. No requiere ningún permiso.

<a id="capability-api-1847-switched-off-lorebook-folders"></a>

### Capability API 1.847: carpetas de lorebook desactivadas

Cada registro devuelto por `runtime.resources.listLorebooks()` incluye `disabledFolderIds`: los ID de las carpetas que están desactivadas y de todas las carpetas contenidas dentro de una de ellas. Durante el juego se omite toda entrada cuyo `folderId` esté en la lista, diga lo que diga el propio `enabled` de la entrada, así que un paquete que construye prompts a partir de entradas de lorebook también debe omitirla. Los Engines anteriores omiten este campo: trata una lista ausente como si no hubiera ninguna carpeta desactivada, o declara 1.847.

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

<a id="capability-api-1853-add-and-change-wardrobe-items"></a>

### Capability API 1.853: añadir y cambiar elementos del vestuario

Los paquetes pueden añadir un atuendo o una forma a una tarjeta de personaje o de persona, y modificar un elemento. Ambas operaciones requieren `character-write`, se turnan con los guardados del editor de esa tarjeta y se llaman sin indicar la versión de la tarjeta. Comprueba que los métodos estén disponibles, pues las versiones anteriores de Marinara Engine no los incluyen. Los chats guardan los ID de los elementos, así que no hay un método para eliminarlos.

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })` añade el elemento al final y resuelve con el elemento tal como lo muestra `list`, con su nuevo ID. `kind` es `"outfit"` o `"form"`.
- `wardrobe.updateItem(ownerId, itemId, changes)` cambia los campos indicados y resuelve con el elemento. `null` borra `summary`, `description`, `tags` o `triggerTags`. El ID no cambia y `itemId` debe ser un ID, no un nombre.
- `list` también incorpora `summary`, la descripción de una línea que Character Tracker y Persona Stats ven al elegir atuendos. Si está vacía, leen el comienzo de `description`. El texto se corta a los 120 caracteres.
- `default: true` (solo para atuendos) pone el elemento como atuendo predeterminado en lugar del anterior. `false` le quita esa condición. Las entradas de `triggerTags` que no están en `tags` se descartan, como en `setTags`.
- Los métodos no escriben imágenes ni carpetas de sprites. Los campos que los paquetes no pueden ver y los elementos que la llamada no modifica se conservan tal como se guardaron.
- Ambos métodos lanzan un error si el propietario o el elemento es desconocido, si hay un campo desconocido o mal formado, si falta el nombre o el tipo (`addItem`), si se marca una forma como predeterminada o si el vestuario está lleno. En esos casos no se guarda nada.

### Capability API 1.846: abrir guías del paquete desde la página de un agente

Cada vista de detalles de un paquete instalado (`view="detail"`) recibe `onOpenDocs?: (guideId?: string) => void`
en `capabilityProps`. Llama a `onOpenDocs()` para abrir la descripción general en el diálogo de documentación del paquete,
o pasa un ID de tema registrado (como `onOpenDocs("setup")`) para abrir ese tema directamente. Si el slug falta o
no es válido, se abre `"overview"`. Los Engines anteriores dejan `onOpenDocs` sin definir, así que comprueba
`props.onOpenDocs?.(...)` antes de llamarlo o declara `1.846`.

Los paquetes que usan `"header": "engine"` también muestran automáticamente el botón de libro **Leer cómo funciona este agente** del Engine en
el encabezado, junto a **Gestionar el paquete**.

### Capability API 1.845: las formas y el atuendo predeterminado, palabras clave de las formas

- Cuando un personaje usa una forma cuya descripción reemplaza Appearance, se quita el atuendo predeterminado de la tarjeta. `wardrobe.active(ownerId, { chatId })` devuelve entonces `outfit: null` sin `outfitIsDefault`, salvo que el chat haya elegido un atuendo para llevar sobre la forma. Una forma sin descripción deja puesto el predeterminado. Una elección del atuendo predeterminado allí donde ya se llevaría de todos modos informa `outfitIsDefault: true`.
- Las formas también aceptan etiquetas de palabras clave: `wardrobe.list` da a las formas sus `triggerTags`, y `wardrobe.setTags` las conserva. Los Engines anteriores descartan las palabras clave en las formas.

### Capability API 1.844: el jugador del chat

El jugador de un chat puede ser una tarjeta de Personas o una tarjeta interpretada desde Characters, y una tarjeta puede moverse entre ambas bibliotecas sin salir de sus chats. `getChat` y `listChats` ahora dan a cada chat `player`: el `id` de la tarjeta y la `library` donde está ahora, o `null` cuando el chat no tiene jugador o su tarjeta ya no existe.

`personaId` sigue siendo el campo guardado de Personas. Está vacío cuando el usuario interpreta una tarjeta de Characters, y sigue guardando el id de una persona después de que esa tarjeta se mueva a Characters, así que lee `player` para saber a quién interpreta el usuario. Los Engines anteriores omiten `player`; en ellos, usa `personaId` como respaldo.

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843: etiquetas de palabras clave

Las etiquetas de un atuendo pueden funcionar como palabras clave (también las de una forma, desde 1.845). Cuando uno de los dos últimos mensajes nombra una palabra clave (como palabra completa, sin distinguir mayúsculas de minúsculas), `<current_wardrobe>` recuerda al narrador que el propietario tiene ese atuendo o forma, como máximo tres por persona y turno. Las etiquetas en sí nunca se envían al modelo.

- `wardrobe.list(ownerId)` da a cada elemento `triggerTags`: las etiquetas que son palabras clave, un subconjunto de `tags`, vacío cuando no hay ninguna (y en las formas anteriores a 1.845). Los Engines anteriores omiten el campo.
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })` establece qué etiquetas son palabras clave. Las entradas que no están en `tags` se descartan. Las formas las aceptan desde 1.845. Sin `triggerTags`, las palabras clave guardadas se conservan siempre que su etiqueta siga ahí, así que quitar una etiqueta quita su palabra clave. La llamada sigue devolviendo las etiquetas tal como se guardan; lee `list` para obtener las palabras clave. Los Engines anteriores ignoran las opciones.

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842: el atuendo predeterminado

Una tarjeta puede marcar un atuendo como predeterminado: lo que lleva un chat mientras no elige ningún atuendo. Funciona como un atuendo elegido en el prompt y para las imágenes y los sprites, pero no añade ningún recordatorio después del historial.

- `wardrobe.list(ownerId)` marca ese elemento con `default: true`. Los demás elementos, y los Engines anteriores, omiten el campo.
- `wardrobe.active(ownerId, { chatId })` devuelve el predeterminado como `outfit` cuando el chat no eligió ninguno, con `outfitIsDefault: true`. Cuando el chat se quitó el atuendo, incluido el predeterminado, `outfit` es `null` y `outfitOff: true`.
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })` borra la elección, lo que vuelve a poner el predeterminado. `setActive(ownerId, { chatId, outfitOff: true })` quita el atuendo, incluido el predeterminado. Pasar `outfitOff` y un `outfitId` a la vez lanza un error. Los Engines anteriores ignoran `outfitOff`, así que comprueba `capabilityApi` primero cuando importe.

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841: etiquetas de vestuario

Los elementos de vestuario pueden tener etiquetas, como `date`, `formal` o `sportswear`. Los usuarios las añaden en el editor de tarjetas para identificar atuendos, y nunca se envían a un modelo, así que un paquete puede elegir u ordenar atuendos por etiqueta sin llamar a un modelo.

- Los elementos de `wardrobe.list(ownerId)` tienen `tags`: un arreglo de cadenas, vacío cuando el elemento no tiene ninguna. Los Engines anteriores omiten el campo.
- `wardrobe.setTags(ownerId, itemId, tags)` reemplaza las etiquetas de un elemento y deja el resto de la tarjeta intacto. Devuelve las etiquetas tal como se guardan: sin espacios en los extremos, como máximo 40 caracteres por etiqueta y 20 por elemento, con los duplicados descartados sin distinguir mayúsculas de minúsculas (se conserva la primera forma escrita). `[]` las borra. Se pone en cola junto con los guardados del editor de esa tarjeta y no necesita una versión de la tarjeta. Necesita `character-write` y lanza un error si el propietario o el elemento no existe. Los Engines anteriores lo omiten, así que comprueba que exista.

Como cualquier escritura de un paquete en una tarjeta, un cambio de etiquetas puede sobrescribirse cuando el usuario guarda un borrador del editor de esa tarjeta que abrió antes del cambio; el editor envía todo su vestuario. Usa `setTags` en lugar de `resources.updateCharacterExtensions` para las etiquetas: esa llamada reemplaza todo el valor de `wardrobe`, así que se pierde cualquier elemento que el paquete no haya devuelto.

Por ejemplo, un agente de app viste a dos aldeanos para una cita con uno de sus atuendos `date`, y un paquete de administración etiqueta una vez un vestuario sin etiquetas:

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

<a id="capability-api-1840-package-calls-follow-the-connections-prompt-caching"></a>

### Capability API 1.840: las llamadas de los paquetes siguen la caché de prompts de la conexión

Una llamada a `chatComplete` a través de `api.runtime.languageModels` sigue los ajustes **Enable prompt caching**, **Cache depth** y **Extended token caching (1 hour)** de su conexión, igual que cualquier otra llamada que use esa conexión. Las secciones 1.814 y 1.815 explican qué hace cada ajuste con una llamada de un paquete.

Antes de 1.840, Anthropic guardaba en caché una llamada marcada aunque la caché de prompts de la conexión estuviera desactivada, pero nunca una sin marcar; OpenRouter no recibía `cache_control` en una llamada de un paquete; Claude (Subscription) solo aplicaba la caché de 1 hora de la conexión a las llamadas marcadas y nunca aceptaba `"5m"`; y `cacheTtl` tenía prioridad sobre la caché de 1 hora de la conexión. Un paquete no necesita ningún cambio. Declara 1.840 solo cuando dependa de este comportamiento.

### Capability API 1.839: vestuario

`api.runtime.wardrobe` lee el vestuario creado para un personaje o una persona. La ausencia de `wardrobe` indica un Engine anterior. Un agente de app puede conservar elecciones de ropa en su propio guardado sin cambiar las del chat.

- `list(ownerId)` devuelve elementos `{ id, name, kind, description, spriteFolder, pictures }`. `kind` es `"outfit"` o `"form"`, `description` es la prosa del elemento y `spriteFolder` es el nombre de la carpeta vinculada o null cuando no está vinculada o se eliminó. Las imágenes tienen un `index` y un `label` opcional tomado de la leyenda guardada, nunca una ruta de almacenamiento. Un propietario desconocido devuelve una lista vacía.
- `readPicture(ownerId, itemId, index)` devuelve `{ base64, mimeType }`, o null cuando la imagen ya no está. Estas lecturas no necesitan permisos.
- `active(ownerId, { chatId })` lee el `{ outfit, form }` del chat con `chat-read`. Los chats ausentes y los ids de elementos que ya no existen devuelven espacios null.
- `setActive(ownerId, { chatId, outfitId?, formId? })` cambia las elecciones del chat con `chat-write`. Los espacios omitidos se quedan como están; null borra un espacio. Cada id debe nombrar un elemento existente del tipo correspondiente. El narrador, Illustrator y los sprites siguen la nueva elección desde la siguiente respuesta. Un chat abierto la muestra cuando vuelve a cargar el chat, lo que hace después de cada respuesta, así que un cambio hecho durante un turno (un agente tracker) aparece con esa respuesta; uno hecho mientras el chat está inactivo aparece en la siguiente.

`sprites.resolve` también acepta `wardrobeItem`, el id del elemento. Su carpeta vigente tiene prioridad sobre `outfit`; un elemento desconocido o una carpeta eliminada deja en vigor la coincidencia habitual de atuendos. Usa la misma regla de carpetas que el chat: los atuendos permiten sustitutos para las expresiones ausentes, mientras que una forma se mantiene dentro de su carpeta para una familia de sprites que la carpeta contenga. La ruta del cliente `/api/sprites/:ownerId/match` acepta el mismo parámetro.

Por ejemplo, un agente de app viste a un aldeano con "Rain gear" en su propio guardado y muestra el sprite feliz de ese atuendo. Si no coincide ningún sprite guardado, lee las imágenes del vestuario como referencias para generar imágenes:

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

<a id="capability-api-1838-persona-records-carry-the-card"></a>

### Capability API 1.838: los registros de persona incluyen la tarjeta

`runtime.resources.listPersonas()` y `createPersona()` devuelven una persona igual que `listCharacters()` devuelve un personaje:

- `data` es la tarjeta de autor de la persona (un objeto CharacterData). El nombre, la descripción, la personalidad, el escenario, el diálogo de ejemplo y las etiquetas están en su nivel superior; el trasfondo, la apariencia, About me, los colores, la apariencia para imágenes y las barras de estado (`personaStats`) están en `data.extensions`.
- `comment`, `avatarPath`, `isActive` (el texto guardado `"true"` / `"false"`), `createdAt` y `updatedAt` están en el registro.
- `data.avatarPath` repite el `avatarPath` del registro, de modo que un paquete que aún lee la fila plana conserva la ruta real del retrato. Es una copia de compatibilidad, no parte de la tarjeta: lee `avatarPath` del registro.

Antes de 1.838, `data` era la fila plana de la persona (`data.appearance`, `data.tags` como texto JSON). Lee ambas formas, prefiriendo los campos del registro y `data.extensions.<key>`, para que una sola versión del paquete funcione en Engines más antiguos y más nuevos. Las escrituras (`createPersona`, `updatePersona`) aceptan los mismos campos que antes.

<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>

### Capability API 1.858: limpiar el texto de voz como lo hace Speak

`services.tts.ttsService.cleanSpeechText(text)` devuelve el texto que debe leer una línea después de que lo limpien los ajustes de texto a voz guardados del usuario. Speak y la reproducción automática pasan cada línea por la misma limpieza, así que un paquete que da voz a sus propias líneas con `speak` o `speakSequence` omite lo que el usuario eligió omitir allí, como el texto entre corchetes, el contenido de las etiquetas y los bloques de código, y quita el markdown y las etiquetas de escena. Devuelve `""` cuando no queda nada que decir, así que omite esa línea.

- Es síncrono. Lee los ajustes que Speak ya cargó y nunca llama al servidor. Hasta que se cargan, se aplican los ajustes predeterminados.
- El resultado es texto plano en una sola línea para la síntesis. Sigue mostrando el texto original.
- Solo limpia el texto. No selecciona el diálogo para **Only read dialogues** (Leer solo los diálogos), ni divide una respuesta por hablantes ni elige voces; Speak hace eso por separado. Con **Only read dialogues** activado, `cleanSpeechText('She walks. "Hello."')` sigue devolviendo la narración, así que un paquete que da voz a la narración decide por su cuenta si la omite.
- Pasa el texto limpio tanto a `prepareAudio` como al `speak` o `speakSequence` posterior. La caché encuentra un clip solo por su `cacheKey`, así que un clip preparado a partir del texto sin limpiar se reproduciría en lugar de la línea limpia.

No necesita ningún permiso. Los Engines anteriores no tienen el método, así que comprueba `typeof ttsService.cleanSpeechText === "function"` y conserva tu propia limpieza como respaldo. Declara 1.858 solo si el paquete no puede funcionar sin él.

<a id="capability-api-1835-prepare-voice-clips-ahead"></a>

### Capability API 1.835: preparar clips de voz por adelantado

`services.tts.ttsService.prepareAudio(text, options?)` crea el clip de una línea en la caché de audio compartida sin reproducirlo. Llámalo con el mismo texto y las mismas opciones que usará después `speak` o `speakSequence`: `cacheKey`, `cacheAliases`, `voice`, `speaker`, `tone` y `audioConnectionId`. Esa llamada empieza entonces a reproducir de inmediato, sin una segunda síntesis.

- Un clip que ya está en caché, o que otra llamada está creando, no se vuelve a crear.
- La reproducción nunca se detiene ni se cambia, así que un paquete puede preparar las siguientes líneas mientras suena una.
- Una línea sin texto o sin `cacheKey` se omite, porque nada podría encontrar su clip.
- `options.signal` solo detiene la espera. La síntesis ya enviada continúa y se guarda en caché, salvo que `abortCacheGenerationOnAbort` esté activado.

No necesita ningún permiso. Los Engines anteriores no tienen el método, así que comprueba `typeof ttsService.prepareAudio === "function"` y sigue dando voz a las líneas cuando aparezcan. Declara 1.835 solo si el paquete no puede funcionar sin él.

### Capability API 1.834: sprites guardados y la regla del arte

`api.runtime.sprites` lee los sprites guardados de un personaje o una persona, para que un paquete use el arte que el usuario ya tiene antes de dibujar arte nuevo. No necesita ningún permiso. Los Engines anteriores lo omiten, así que comprueba que exista.

- `list(ownerId)`: cada sprite guardado como `{ handle, kind, name, label, folder, url, mimeType }`. `kind` es `"expression"` (un rostro) o `"full-body"`. `folder` es la carpeta de sprites donde está archivado, a la que los usuarios suelen poner el nombre de un atuendo. Los sprites SVG se omiten, ya que ningún modelo de imágenes los lee.
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })`: aplica la regla del arte, que comprueba lo siguiente en este orden.
  1. `selected`: el identificador de un sprite guardado que eligió el usuario, como la imagen de un atuendo equipado. Tiene prioridad mientras exista: `{ source: "selected", sprite }`.
  2. Un sprite guardado que ya muestra lo solicitado: `{ source: "library", sprite, match }`. La expresión (o la pose, para cuerpo completo) debe coincidir por nombre, y el atuendo por el nombre de la carpeta o una parte del nombre (`happy_winter_coat`, consulta [Variantes de nombre](../characters/sprites.md#name-variants)). Sin expresión, coincide la imagen predeterminada del atuendo (neutral, idle, default). La expresión correcta con otro atuendo no es una coincidencia.
  3. Sprites guardados a partir de los cuales dibujarlo: `{ source: "reference", references }`, hasta `maxReferences` (de 1 a 4, 4 de forma predeterminada), los mejores primero: las imágenes del propio atuendo, la expresión con otro atuendo, luego la imagen predeterminada del rostro y la de cuerpo completo. Léelos con `read` y pásalos como `referenceImages` a `integrations.images.generate`.
  4. `{ source: "none" }`: dibuja a partir de la descripción del personaje.
- `read(ownerId, handle)`: `{ base64, mimeType, transparent }`, o null cuando el sprite ya no existe. `transparent` indica que la imagen ya tiene un fondo transparente, así que consérvala tal como está: no la pases por la eliminación de fondo.

El arte que el propio paquete conserva para una elección explícita, como los atuendos de Otome Hearth o la ropa de temporada de Life Sim, tiene prioridad sobre todo esto y no necesita ninguna llamada. Una vista del cliente obtiene la misma respuesta de `GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat`.

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

<a id="capability-api-1816-animated-gif-images"></a>

### Capability API 1.816: imágenes GIF animadas

`images.generate` acepta `animation: { frameCount?, frameDurationMs? }` en la solicitud y entonces devuelve un único GIF en bucle: `mimeType: "image/gif"`, `ext: "gif"`, que `images.save` guarda como un archivo `.gif`. `{}` usa los valores predeterminados del Engine, 9 fotogramas de 200 ms. El Engine limita `frameCount` al intervalo de 2 a 12 y `frameDurationMs` al de 20 a 2000 en pasos de 10, y elige por sí mismo el tamaño del fotograma: el fotograma válido más pequeño con la forma de `width` y `height`, como 816x816 para un cuadrado o 608x1088 para 9:16. Doce fotogramas de ese tamaño se mantienen por debajo de los 8.294.400 píxeles que documenta OpenAI.

Solo GPT Image 2.6 Flare o Sunburst (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`) en una conexión de OpenAI crea GIFs. Un GIF se dibuja solo a partir del prompt: OpenAI crea GIFs únicamente en `/v1/images/generations`, que no acepta ninguna imagen. El Engine rechaza estas solicitudes antes de ocupar un turno de la cola o de hacer una llamada de pago, con un error cuyo `code` es `"animation-unsupported"`:

- Una conexión que no puede crear GIFs (ChatGPT (Codex login), OpenRouter, NanoGPT, ToAPIs o cualquier otro servicio o modelo): "This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection."
- Una imagen, es decir, un `referenceImage` no vacío o una entrada no vacía de `referenceImages`, o `referenceIsCanvas: true`: "A GIF is drawn from the prompt alone, so it can't start from a picture."

Un array `referenceImages` vacío o una cadena vacía no cuentan como imagen. `POST /api/characters/avatar-generation` acepta el mismo campo `animation` en su cuerpo y responde a estos rechazos con 400 `{ error, code: "animation-unsupported" }`. De lo contrario, su `image` es una URL `data:image/gif;base64,…`.

Una solicitud de GIF a la que el servicio responde con una imagen fija falla con "The image service sent back a still picture instead of a GIF." Esa respuesta ya se pagó, así que el Engine la cuenta como un intento fallido, y se intenta una vez con la conexión de respaldo de la solicitud cuando esta puede crear GIFs. Una conexión de respaldo que no puede crear GIFs se omite. Los parámetros personalizados de la conexión pueden añadir opciones como `complexity` y establecer `quality`, como en las imágenes fijas, pero no pueden cambiar el modelo, el tamaño ni los fotogramas, ni añadir `background`, `output_compression`, `stream`, `partial_images`, `response_format` ni `prompt_rewriter`. Una solicitud de GIF envía `quality` solo cuando es `low`, `medium`, `high`, `xhigh` o `max`; con el valor predeterminado (Auto) omite el campo, así que se aplica el valor predeterminado de OpenAI.

Un Engine anterior ignora `animation` y genera una imagen fija, que igualmente tienes que pagar. Comprueba el Engine antes de pedir la animación, para no pagar una imagen fija que no querías:

- Un paquete del cliente lee `__MARINARA_HOST__.capabilityApi`.
- Un paquete del servidor lee `api.runtime.capabilityApi`, nuevo en 1.816. Los Engines anteriores lo omiten, así que un valor que falta indica un Engine anterior.

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

En un Engine 1.816, captura `code === "animation-unsupported"` para generar una imagen fija en su lugar. Declara 1.816 solo cuando el paquete no pueda funcionar sin GIFs. No se necesita ningún permiso.

<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>

### Capability API 1.817: avisar a un paquete de que se creó una rama de un chat

El servicio `long-term-memory:runtime` puede añadir un método opcional `chatBranched({ chatId, parentChatId })`.
Cuando se crea una rama de un chat, el Engine lo llama una vez y espera a que termine, después de que la ruta que crea la rama acabe de copiar (mensajes,
metadatos e instantáneas) y antes de devolver el chat nuevo, así que los mensajes de la rama y los metadatos `branchParentChatId`
ya se pueden leer dentro de la llamada. Un paquete puede usarlo para corregir la copia antes de que nadie la lea.

Los errores y las llamadas que tardan más de unos segundos se registran y se ignoran; la rama se devuelve de todos modos. Sin
el método, nada cambia. Los Engines anteriores nunca lo llaman, así que el paquete debe seguir funcionando
cuando falta la llamada. No se necesita ningún permiso.

### Capability API 1.818: embeddings de una conexión que elige el paquete

`api.runtime.embeddingsFor(connectionId)` resuelve los embeddings desde la fuente que indica el ajuste del propio paquete, en lugar de la conexión del agente que sigue `resolveEmbeddings()`. A diferencia de `resolveEmbeddings()`, nunca recurre al valor predeterminado **Embeddings** de toda la app.

| `connectionId` | Qué resuelve |
| --- | --- |
| `null` | El modelo de embeddings local MiniLM integrado. |
| Un id de conexión | La fuente de embeddings de esa conexión: su **Embedding provider** (Proveedor de embeddings), **Embedding endpoint URL** (URL del endpoint de embeddings) y modelo de embeddings, tal como los resuelve **Test embedding** (Probar embedding). |
| Un id que no corresponde a ninguna conexión, o una conexión sin una fuente de embeddings utilizable | `null`. Lo registra y resuelve; no lanza una excepción. |

El host devuelto tiene la misma forma que `resolveEmbeddings()`: `spaceId`, `label` y `embed(texts, signal?, inputType?)`, con los mismos límites (128 textos, 200.000 caracteres en total) y el tipo de entrada de 1.68. `embed` resuelve `null` cuando falla la llamada. Cada fuente tiene su propio `spaceId`, así que vuelve a generar los embeddings de los vectores guardados cuando cambie el ajuste.

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

Los Engines anteriores no incluyen el método, así que comprueba que exista antes de llamarlo y usa un respaldo como en el ejemplo. Declara 1.818 solo cuando el paquete no pueda funcionar sin él. No se necesita ningún permiso.

<a id="capability-api-1820-showing-a-package-in-agent-activity"></a>

### Capability API 1.820: mostrar un paquete en Agent activity

El espacio `chat-activity` coloca una tarjeta propia en el panel Agent activity de un chat, el que abre el icono Agent activity,
en el cajón del chat y en el Tracker panel. Decláralo en `contributions.slots` y registra una vista `activity`;
el Engine monta un elemento por cada paquete activo que tenga un punto de entrada de cliente y que se ejecute en el chat
(el id del paquete está entre los agentes activados del chat). Aparece después del estado y las salidas de los agentes, antes de
las salidas guardadas de los agentes personalizados.

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

El elemento recibe `chatId` y `onOpenAgentSettings()`, que abre la página de agente del propio paquete, además de las props habituales
de identidad de la capacidad y localización. El Engine no añade un marco de interfaz: dibuja tu propia tarjeta y no muestres nada
cuando no tengas nada que mostrar. Una vez cargado el código de cliente, un elemento vacío no ocupa espacio. Mientras haya una tarjeta
de paquete montada, el panel no muestra "No agent activity yet", así que muestra tu propio mensaje de inactividad si quieres uno.

Es obligatorio declarar la versión: un Engine anterior a 1.820 rechaza el manifiesto, así que un paquete que declara `chat-activity` declara
1.820.

#### Mostrar que un paquete está ocupado o necesita atención

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })` ilumina el icono Agent
activity de ese chat (`packageId` es el `id` de tu manifiesto), dondequiera que esté el icono (el cajón del chat, su ventana separada y el Tracker panel). Mientras cualquier
paquete informe de `busy: true`, el icono gira como lo hace para los propios agentes del chat; `alert: true` muestra su punto. Un
campo que omitas conserva su valor, y una entrada con ambos en false se elimina. Las señales se guardan por chat, así que al cambiar
de chat solo se muestran las de ese chat.

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

El Engine nunca borra una señal por su cuenta, ni siquiera cuando se desmonta tu elemento `activity` (el icono importa más
cuando el panel está cerrado): tu paquete debe borrarla, y una recarga o `reset()` borra todo. Cambiar de chat la conserva. Un paquete ocupado o con una alerta
también cuenta como actividad, así que el panel no muestra "No agent activity yet"; acompaña la señal de una tarjeta `activity`
para que el panel tenga algo que mostrar. Los Engines anteriores
no incluyen el método, así que comprueba que exista, como arriba. Declara 1.820 solo cuando el paquete no pueda funcionar sin él.
No se necesita ningún permiso.

### Capability API 1.833: enumerar las instantáneas de World State de un chat

`persistence.getGameState(chatId)` devuelve solo el World State confirmado más reciente. `persistence.listGameStates(chatId)`
devuelve la instantánea confirmada del swipe activo de cada mensaje, en el orden de los mensajes, cada una con la misma estructura de registro que
`getGameState`. Un paquete puede leer la fecha dentro de la historia que el rastreador guardó para cualquier mensaje en lugar de pedirle a un modelo que
la encuentre en el texto.

Se omiten los mensajes sin instantánea confirmada, las instantáneas guardadas para un swipe que el usuario no ha conservado, las instantáneas cuyo mensaje se
borró y las instantáneas no vinculadas a un mensaje, así que la última entrada puede diferir de `getGameState`. Necesita
el permiso `chat-read`, como `getGameState`, y es de solo lectura. Los Engines anteriores no incluyen el método,
así que comprueba que exista, como arriba. Declara 1.833 solo cuando el paquete no pueda funcionar sin él.

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

<a id="capability-api-1391-advanced-memory-scene-summaries-and-the-memory-block"></a>

### Capability API 1.391: resúmenes de escena de Advanced memory y el bloque de memoria

`persistence.listChatSummaries(chatId)` también devuelve `advancedMemory`: los resúmenes de escena de
Advanced memory habilitados y completados del chat, en el orden en que se escribieron; una escena resumida de nuevo pasa al final,
así que usa `startMessageId` para seguir el orden de la historia. Cada uno tiene su `id`, `sceneId`, `kind` (`"scene"`), `title`,
`content`, `timeline`, `startMessageId`, `endMessageId`, `audienceCharacterIds`, `sourceFingerprint`,
`updatedAt` y `memory`. Los chats antiguos pueden contener varias copias de una escena con el mismo `sceneId`.
No se enumeran los registros constantes, temporales, de fragmentos ni de recuerdos personales.

El servicio `long-term-memory:runtime` puede añadir un método opcional `summaryMemoryInstruction()` que
devuelve un párrafo o `null`. Cuando el chat incluye Long-Term Memory como agente activo, el Engine
añade ese párrafo a cada solicitud de la primera pasada para resumir una escena (cada parte de una escena dividida en
varias) y pide una cadena `"memory"` en la misma respuesta JSON. Guarda esa cadena sin modificarla y la devuelve como `memory`; el Engine nunca la analiza,
así que el paquete define su formato. Una escena resumida en varias partes recibe los bloques de cada parte, unidos
por una línea en blanco; las solicitudes de combinación nunca ven los bloques. El párrafo está limitado a 4,000
caracteres.

`memory` es `null` cuando la respuesta no tenía ningún bloque, después de que el usuario edita el resumen a mano y en los registros
escritos antes de 1.391. Sin el método, o en un chat que no incluye Long-Term Memory, la solicitud de resumen
no cambia.

El bloque es una única cadena plana escrita a partir de toda la escena, incluidos los mensajes que algunos participantes nunca
vieron; a diferencia de la recapitulación, no tiene secciones por lector. Un paquete que muestra memorias a un personaje debe
filtrar los registros por `audienceCharacterIds` por su cuenta.

Las versiones anteriores del Engine no devuelven `advancedMemory`: comprueba que exista o declara 1.391.

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390: Engine dibuja el encabezado de la página de un agente

Un paquete con `contributions.agentDetail` puede establecer `"header": "engine"`. Entonces, Engine dibuja el mismo encabezado que en las demás páginas de agentes: Atrás, el banner y el logotipo de la tienda, el nombre, el interruptor Active del chat abierto, el botón de libro **Leer cómo funciona este agente** (desde 1.846) y Administrar paquete. La vista `detail` recibe dos propiedades adicionales: `engineHeader: true` y `headerSlot`, un elemento en las acciones del encabezado. Oculta tu propio encabezado cuando `engineHeader` esté establecido y representa los botones adicionales del encabezado (por ejemplo, «Agregar recuerdos» o ayuda) dentro de `headerSlot` con un portal de React o `appendChild`. `headerSlot` es `null` en la primera representación, así que espera a la siguiente actualización de las propiedades. Sin el indicador, el paquete conserva la página completa como antes. Declara Capability API 1.390 cuando lo establezcas.

<a id="capability-api-1389-hide-or-show-messages-from-the-ai"></a>

### Capability API 1.389: ocultar o mostrar mensajes a la IA

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)` oculta los mensajes de un chat a la IA,
o vuelve a mostrarlos, como hace el resumen del Engine con **Hide summarised messages** (Ocultar mensajes resumidos). Necesita el
permiso `chat-write` y modifica el mensaje y todos sus swipes. Si no se encuentra el chat, se rechaza la operación.

- Se ignoran los IDs que no correspondan a mensajes de este chat.
- Nunca se modifica un mensaje cuya visibilidad haya establecido el usuario a mano.
- Devuelve los IDs cuyo indicador cambió esta llamada. No se devuelve un mensaje que ya estaba oculto (por el resumen,
  por ejemplo), así que guarda los IDs devueltos y vuelve a mostrar solo esos más adelante.

Los Engines anteriores no tienen este método: comprueba que exista o declara 1.389.

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

<a id="capability-api-1388-a-service-only-the-engine-can-read"></a>

### Capability API 1.388: un servicio que solo el Engine puede leer

Todo servicio que registra un paquete se puede leer desde cualquier otro paquete mediante `runtime.services.get(key)`. Un
servicio destinado solo al Engine, como un entorno de ejecución que el Engine llama durante la generación, acepta un tercer argumento:

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

La búsqueda del propio Engine sigue devolviéndolo. `runtime.services.get` devuelve `null` para ese servicio a todos los paquetes, incluido
su propietario. Liberar el servicio borra el indicador, por lo que la clave puede registrarse otra vez sin él. Un Engine anterior a
1.388 ignora el argumento, así que el servicio sigue siendo legible allí; no dependas de `hostOnly` para mantenerlo en secreto en Engines
anteriores.

<a id="capability-api-1387-read-a-chats-summaries"></a>

### Capability API 1.387: leer los resúmenes de un chat

`persistence.listChatSummaries(chatId)` devuelve los resúmenes que Engine conserva para un chat, de modo que un paquete no tenga que extraerlos de los metadatos del chat. Requiere el permiso `chat-read`, como `listMessages`, y devuelve copias:

- `day` y `week`: resúmenes de Conversation por fecha (`"DD.MM.YYYY"`, una semana por su lunes), cada uno con la forma `{ summary, keyDetails }`.
- `rolling`: las entradas del resumen continuo en el orden del chat, incluidas las desactivadas (comprueba `enabled`). Si un chat solo tiene el antiguo resumen único, se lee como una entrada con `origin: "legacy"`, fechada con la fecha y hora de la última actualización del chat.
- `gameSessions`: el resumen de cada sesión anterior de una partida de Game. Cada entrada está completa: un campo de texto que falta se lee como `""`, una lista que falta como `[]`, una lista antigua `revelations` se combina con `keyDiscoveries`, y un `sessionNumber` que falta corresponde a la posición de la entrada (desde 1). Una entrada sin fecha toma la fecha y hora de la última actualización del chat.

Un chat sin resúmenes, o uno que no se encuentra, recibe valores vacíos. Los Engines anteriores no tienen este método: comprueba que exista o declara 1.387.

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

<a id="capability-api-1386-open-a-connection-and-raw-generation-for-packages"></a>

### Capability API 1.386: abrir una conexión y generar texto en bruto desde paquetes

La vista del navegador recibe `openConnection(connectionId)`. Abre el editor de la conexión guardada, de modo que un paquete con selector de conexión puede ofrecer **Edit connection** (editar conexión) en vez de sus propios ajustes del proveedor. Al cerrar el editor, Home vuelve a la pestaña del paquete; si sales por otra vía, como abrir un chat, no vuelve a ella. En el diseño de escritorio, Home y la vista del paquete se desmontan mientras el editor está abierto: guarda primero lo que escribió el usuario. Los Engines anteriores no tienen esta función; comprueba que exista `openConnection` antes de mostrar el botón.

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

Un paquete de navegador también puede generar texto con una conexión guardada sin tener su propio componente de servidor: usa `POST /api/generate/raw` mediante el cliente de API del host, que añade los encabezados CSRF y de administrador.

- `connectionId`: la conexión guardada. Se aplican sus parámetros; `parameters` (`temperature`, `maxTokens`, `maxContext`, `topP`, `topK`, `minP`, `frequencyPenalty`, `presencePenalty`, `reasoningEffort`, `verbosity`, `serviceTier`, `customParameters`, `enabledParameters`) los reemplaza campo por campo.
- `messages`: de 1 a 200 mensajes `{ role: "system" | "user" | "assistant", content }`. Los mensajes consecutivos con el mismo rol se combinan y el prompt se ajusta al contexto del modelo, como en las generaciones de Engine.
- `streaming`: `true` devuelve eventos enviados por el servidor; en caso contrario, la respuesta es `{ content, runId }` o `{ aborted: true, runId }`.
- `runId`: tu identificador de la ejecución. `POST /api/generate/raw/abort` con `{ runId }` la detiene, igual que cerrar la solicitud.
- `debugMode` (1.386): pasa el `debugMode` de la vista del navegador. Si es true o el servidor se ejecuta con `DEBUG_AGENTS`, registra los mensajes finales enviados al proveedor y la respuesta. El cuerpo es estricto y los Engines anteriores rechazan el campo: envíalo solo cuando sea true, desde un paquete que declare 1.386.

Los eventos son `raw_started` (`{ runId }`), `token` (el siguiente fragmento de texto), `result` (`{ content }`, el texto completo), `aborted`, `error` (el mensaje), `fallback_used` cuando respondió la conexión de respaldo de Engine, y `done`, siempre al final.

<a id="capability-api-150-professor-mari-actions"></a>

### Capability API 1.50: acciones de Professor Mari

Un paquete con el nuevo permiso `mari-actions` puede ofrecer acciones con nombre a Professor Mari. Registra un servicio bajo su propio ID; la herramienta `package_service` de Mari enumera las acciones y ejecuta una cuando el usuario lo pide.

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

Reglas importantes:

- La clave debe ser `mari-actions:<package-id>` del paquete que registra el servicio. Registrar sin permiso o bajo el ID de otro paquete lanza un error, así que la acción siempre pertenece al paquete que Mari nombra.
- `list()` devuelve entradas `{ name, summary?, inputs? }`. Los nombres tienen de 1 a 80 letras, dígitos, `.`, `_` o `-`; las demás entradas no se muestran. Mari lee `summary` e `inputs`, así que usa lenguaje claro. Solo las primeras 50 acciones son visibles o ejecutables. Mari ve hasta 40 entradas por acción; los nombres se cortan a 80 caracteres y cada texto a 300. `list()` debe responder en 5 segundos o se omiten las acciones del paquete.
- `run(name, input, { signal })` solo recibe un nombre listado y un objeto JSON simple de hasta 64 000 caracteres. La entrada viene de un modelo: valídala con tu propio esquema antes de actuar. Responde `{ ok: true, value }` o `{ ok: false, status?, error }`; Mari ve los primeros 2000 caracteres del error. `signal` aborta cuando el usuario detiene Mari o tras 5 minutos; Engine deja de esperar, así que detén también tu trabajo.
- Engine omite las URL de datos de `value` antes de que Mari lo lea y trunca respuestas largas. Devuelve ID y texto breve, no archivos.
- Listar es de solo lectura. Cada ejecución cuenta como cambio en Permissions mode de Mari: Plan la rechaza y Manual espera a que el usuario la acepte. Engine no puede previsualizar ni deshacer una acción de paquete, así que no muestra una tarjeta de cambios con el botón **Undo** (Deshacer). Ofrece tu propia acción de deshacer cuando sea difícil revertir cambios. Por este motivo, Plan también rechaza acciones que solo leen.
- Desactivar o eliminar el paquete retira sus acciones.

Se rechaza `mari-actions` si el manifiesto declara una `capabilityApi` anterior a 1.50.

### Capability API 1.36: logros de los paquetes

Un paquete con el nuevo permiso `achievements` puede añadir insignias al panel **Achievements** (Logros) de la pantalla de inicio, consultar si están desbloqueadas y desbloquearlas. El panel las muestra en una sección cuyo encabezado es el nombre del paquete, después de las insignias propias de Engine.

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

Reglas que conviene conocer:

- Los identificadores usan el espacio de nombres `<packageId>.<id>`. Los identificadores integrados no contienen ningún punto, por lo que no pueden entrar en conflicto con los del paquete. El host acepta el identificador local o el que incluye el espacio de nombres, y rechaza cualquier identificador que el propio paquete no haya registrado.
- `unlock(id)` se resuelve con `true` solo para la llamada que haya desbloqueado la insignia. `isUnlocked(id)` y `list()` consultan el estado; `list()` devuelve las insignias propias del paquete con su progreso.
- El recuento queda a cargo del paquete. Una insignia por niveles define `target` y un callback `readProgress`: ambos o ninguno. Engine la desbloquea en la misma pasada que sus propias insignias por niveles cuando el recuento alcanza la meta. Guarda el contador en el host de persistencia. Si un callback lanza una excepción o no se resuelve en **2 segundos**, se informa de un valor cero y se registra el problema. Al igual que con las herramientas, esto solo limita las esperas asíncronas: el trabajo síncrono que bloquea el bucle de eventos no se puede interrumpir.
- `iconPath` es una ruta dentro del directorio raíz de recursos del paquete, que se sirve desde la ruta de recursos del paquete. Una tarjeta bloqueada sigue mostrando el candado. Si la imagen no se carga, la tarjeta recurre a `icon` (`trophy` de forma predeterminada).
- `title` y `description` son el texto que se muestra. Un paquete de idioma puede sustituirlos mediante `capabilityAchievements.<packageId>.<id>.title` y `.description`.
- Como máximo, **32 insignias por paquete**. Un lote con una sola entrada no válida no registra nada.
- Desactivar o eliminar el paquete oculta sus insignias. Los desbloqueos se conservan, igual que los de las insignias propias de Engine, y vuelven a mostrarse cuando el paquete regresa.

`api.registerAchievements` y `api.runtime.achievements` solo existen en un Engine de esta versión o posterior, así que un paquete que los utilice declara `capabilityApi` 1.36.

<a id="capability-api-135-agent-home-widgets"></a>

### Capability API 1.35: widgets Home de agentes

Un paquete de agente puede ofrecer hasta tres tarjetas para la cuadrícula de widgets de Home. Engine nunca las coloca automáticamente: el usuario las añade, oculta y restaura en la ventana **Home widgets** (Widgets de Inicio), agrupadas bajo el agente, y las reordena arrastrándolas en Home. Engine controla cuadrícula, marco y disposición; el paquete controla el interior de la tarjeta.

Declara el slot `home-widget` junto con las definiciones:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id` usa kebab-case en minúsculas, hasta 64 caracteres y es único dentro del paquete.
- `label` (1–80 caracteres) es el texto de la ventana **Home widgets**, y `description` (hasta 200) se pasa a la tarjeta. Un paquete de idioma puede reemplazarlos mediante `localizations.<locale>.homeWidgets.<id>.label` y `.description`.
- `size` es `compact` o `large`. Un widget grande ocupa más espacio.
- `icon` es un nombre de icono de Engine (`activity`, `bell`, `calendar`, `chart`, `circle`, `clock`, `file`, `flame`, `heart`, `image`, `list`, `message`, `sparkles`, `star`, `zap`). `iconPath` es arte del paquete (`gif`, `jpg`, `jpeg`, `png`, `webp`) y debe estar en `files[]`.
- `accent`, `surface` y `header` eligen presets de presentación de Engine.

Se rechaza la instalación si el paquete no es un `agent` con permiso `ui` y punto de entrada de cliente, si el slot y `homeWidgets` no se declaran juntos, si dos widgets comparten ID o si `capabilityApi` es anterior a 1.35.

Engine monta el elemento cliente con `view="widget"`. Además de `packageId`, `packageVersion` y `localization`, `capabilityProps` contiene:

- `widgetId`, `widgetLabel`, `widgetDescription`, `widgetIcon`, `widgetIconPath`, `widgetAccent`, `widgetSurface` y `widgetHeader`: definición de la tarjeta mostrada, para que un bundle dibuje todos sus widgets.
- `active`: `true` solo si Home está abierto y la tarjeta visible. Pausa consultas y animaciones cuando sea `false`.
- `onOpenNoodle()`: abre la pestaña de navegador Home del paquete. Pese al nombre, sirve para cualquier paquete que declare `home-browser-tab`. Sin esa pestaña, esta función y `onOpenPost` no hacen nada.
- `onOpenPost(id)`: abre la pestaña Home propia en un elemento. `id` es un string de hasta 128 caracteres; lo demás se ignora. El elemento `view="browser"` recibe `focusPostId: id`. Debe llamar a `onFocusPostHandled()` tras mostrarlo para que la pestaña no vuelva a enfocar ese elemento. Cambiar a otra pestaña descarta el enfoque pendiente.

Un widget es una vista pequeña del agente, no otra copia. Mantenlo pequeño y dirige al usuario a la pestaña de navegador para tareas mayores.

### Capability API 1.34: criaturas con su propia ficha de personaje

Una criatura de bestiario puede incluir `sheet`: una ficha de personaje que usa los campos del conjunto de reglas y puede ser parcial. El combate construye a la criatura igual que a un miembro del grupo: su salud, defensa, salvaciones, iniciativa, velocidad y capacidades de sus listas proceden de las declaraciones del conjunto, y la criatura paga las capacidades con sus propias reservas. Una criatura con ficha no define `health`, `defense`, `initiativeModifier`, `speed`, `abilities` ni `saves` junto a ella, y no puede tener acciones de bloque propias:

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

La comprobación de instalación lee los bytes del conjunto y cada archivo de catálogo de la instalación, igual que en 1.27. Una fila de la ficha de la criatura puede llevar `_catalog: "<catalog>/<entry>"` para una entrada de un catálogo que alimenta esa lista; el motor carga esos catálogos junto al bestiario para el combate. Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.33: un motor que no entienda la clave rechaza el catálogo estricto completo. El paquete que la incluya declara 1.34. Sin permisos nuevos.

### Capability API 1.33: disparadores de reacciones

`mechanics.reaction` de una entrada de catálogo puede ser un objeto en vez de `true`. `on` nombra el evento que dispara la reacción, `at` indica a quién se dirige la reacción y `cancels` impide que ocurra la acción pendiente:

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on` es `aimed` (antes de que algo golpee al portador de la entrada) o `harmed` (después de que reciba daño). Establecer `on` añade la entrada al menú de reacciones de ese evento. `at` es `source`, que apunta a quien causó el evento, o `chosen`, que conserva los objetivos de la entrada. Solo una entrada `aimed` puede `cancel`, porque no se puede cancelar un evento que ya ocurrió. El costo de una acción cancelada sigue gastado, porque se pagó antes de pedir a alguien que reaccionara.

Una entrada que mantiene `"reaction": true` solo indica que no se usa en el turno del propio portador. Esa información no basta para ofrecerla, así que no aparece en ningún menú y no necesita una versión nueva. La forma de objeto requiere declarar la versión, por el mismo motivo que 1.20–1.32: un motor que no entienda el objeto rechaza todo el catálogo estricto. El paquete que lo incluya declara 1.33. Sin permisos nuevos.

### Capability API 1.32: armas que limitan sus propios ataques

Una fuente de ataques puede declarar `strikesCappedBy`, una columna booleana de su lista. Si está activa en una fila, esa fila obtiene un único ataque, independientemente de cuántos otorgue `strikes` a la lista. Así, un arma que dispara una vez por turno conserva ese límite mientras el resto ataca tantas veces como indique la ficha. Responde a la propiedad Loading de SRD 5.1: "you can fire only one piece of ammunition when you use an action, bonus action, or reaction to fire it, regardless of the number of attacks you can normally make."

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Requiere `strikes` y se rechaza sin él: una lista que otorga un ataque por gasto ya limita cada fila a uno. Es obligatorio declarar la versión, por el mismo motivo que 1.20–1.31: un motor que no entienda la clave rechaza todo el archivo de reglas. El paquete que la incluya declara 1.32. Sin permisos nuevos.

### Capability API 1.31: integraciones de generación del host

Los paquetes del servidor pueden usar `api.runtime.integrations` para acceder a los servicios actuales del motor de LLM, imágenes y video. Declara API de capacidades 1.31 en el manifiesto y comprueba que el host de integración esté disponible durante la activación. Los motores anteriores rechazan el requisito API antes de activar. Las operaciones con proveedores requieren `network`; guardar, preparar y eliminar medios requiere `storage`.

- `llm.createProvider(...)` acepta los mismos ajustes de conexión que la fábrica del motor, incluidos parámetros de solicitud y cabeceras personalizados. El proveedor admite `chat`, `chatComplete`, `embed`, `maxContextValue` y `maxTokensOverrideValue`. No expone propiedades de credenciales.
- `llm.localSidecar()` devuelve el proveedor sidecar local del host mediante la misma fachada.
- `llm.withFallback(...)` envuelve un proveedor creado por el mismo host del paquete. Conserva la admisión del motor, las notificaciones de alternativas y la selección del proveedor.
- `images.generate(...)` y `videos.generate(...)` usan las implementaciones activas del motor, incluidas cancelación, registro de solicitudes, comprobaciones de red y colas de medios. Reenvía `signal` y el `debugMode` de la interfaz del llamador cuando existan. Desde la 1.816, el campo `animation` de una solicitud de imagen pide un GIF en bucle (consulta [Capability API 1.816](#capability-api-1816-animated-gif-images)).
- `images.save`, `images.remove`, `images.stage` e `images.sweepStaged` reutilizan las escrituras seguras y el ciclo de archivos preparados de la galería. `videos.save` y `videos.remove` reutilizan la ruta de almacenamiento de video. `images.resolveNovelAiRequestSize` reutiliza la normalización de tamaño NovelAI del host. La duración de video y la normalización de carga pública de referencias están disponibles en `videos.resolveDuration` y `videos.resolveReferenceUpload`.
- `speech.transcribe(audio, { filename, mimeType, signal })` envía el audio grabado al servidor de voz a texto que el usuario configuró en los ajustes de la tarea **Dictation** (Dictado) de **Connections** y se resuelve con la transcripción, o con `null` mientras ese servidor está desactivado, para que el paquete conserve su propia transcripción. Aplica la política de URL del host (`STT_LOCAL_URLS_ENABLED`) y sus límites de tamaño y tiempo, y nunca expone la clave guardada. `speech` es opcional y no requiere una API de capacidades más reciente: comprueba `typeof api.runtime.integrations?.speech?.transcribe === "function"` y recurre a tu alternativa en los motores anteriores.

`@marinara-engine/shared` exporta los tipos compartidos de solicitud y resultado. Conserva en el paquete la construcción de prompts y la orquestación propias; usa estos puntos del host para E/S de proveedores en vez de copiar servicios del motor. Los tipos y auxiliares puros pueden seguir empaquetándose.

<a id="capability-api-1881-what-a-video-connection-makes"></a>

### Capability API 1.881: qué crea una conexión de video

Un paquete que anima una imagen guardada de la Global gallery con `api.runtime.integrations.videos.animateGalleryImage` escribe el prompt por su cuenta. `api.runtime.integrations.videos.describe(connectionId)` le dice a qué debe ajustarlo. Recibe el id de una conexión de video guardada y se resuelve con:

- `minSeconds` y `maxSeconds`: el clip más corto y el más largo, en segundos enteros. Son las duraciones que obtiene `animateGalleryImage` cuando pide 1 segundo y cuando pide 60. Una duración intermedia aún puede cambiar a la más cercana que tenga el modelo. Los dos valores son iguales cuando el servicio solo ofrece una duración para los clips creados a partir de una imagen.
- `promptMaxLength`: el máximo de caracteres de un prompt que llegan al servicio. El Engine acorta un prompt más largo, y `animateGalleryImage` rechaza uno de más de 20.000 caracteres.
- `startsFromPicture`: `false` cuando el clip no empieza con la imagen. Puede que el modelo no acepte ninguna imagen o la use solo como referencia, o que el flujo de trabajo de ComfyUI o SwarmUI no tenga un espacio para ella. En ese caso, describe la escena completa en el prompt.
- `instructions`: las **Video prompting instructions** (Instrucciones para prompts de video) del usuario en esa conexión, o `""`. Son para el modelo que escribe el prompt, así que pásaselas a ese modelo y no las copies en el prompt.

Solo necesita el permiso `network`: no abre ninguna imagen y puede preguntar a OpenRouter o a Atlas Cloud qué acepta el modelo. Rechaza una conexión que no existe o que no es de video, igual que `animateGalleryImage`. La clave, la dirección y el modelo se quedan en el Engine.

Algunos servicios, como NanoGPT, no le indican al Engine cuánto pueden durar sus clips. En ese caso, `maxSeconds` es 60, la duración más larga que pide el Engine, y el clip puede ser más corto.

Llama al método antes de escribir cada prompt, porque el usuario puede cambiar la conexión en cualquier momento. Los Engines anteriores no lo tienen, así que comprueba `typeof api.runtime.integrations?.videos.describe === "function"` y, si falta, elige tú la duración. Un paquete no necesita declarar 1.881.

<a id="package-audio"></a>

### Audio de los paquetes

Desde la API de capacidades **1.381**, `__MARINARA_HOST__.services.audio` ofrece reproducción y
selección de recursos a cargo del motor. Declara esa versión menor en el manifiesto del paquete y
actualiza el motor junto con el paquete. La voz sigue en `services.tts`; la música y los efectos de
sonido usan `services.audio`.
Desde 1.381, `services.tts.ttsService.speakSequence(requests, id?, options?)` acepta
`options.audioConnectionId` y aplica la conexión de voz seleccionada a cada fragmento, conservando
la voz de cada solicitud. Déjalo sin definir para usar la opción predeterminada habitual, o pasa
`""` para usar explícitamente los ajustes de TTS heredados.
Si `audioConnectionId` es desconocido o corresponde a una conexión eliminada, en cuarentena o que
no sea de voz, se ignora y se aplica la resolución de voz habitual: la conexión de voz guardada,
luego la conexión predeterminada o de respaldo y, por último, los ajustes heredados. Si la propia
conexión de voz guardada no está disponible, se rechaza la reproducción en vez de utilizar otra
conexión. Los paquetes que requieran una conexión concreta deben validar el ID guardado antes de reproducir.

Para crear clips de voz antes de que se reproduzcan sus líneas, consulta [Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead).

Para limpiar el texto de una línea como lo hace Speak antes de darle voz, consulta [Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does).

- `createPlayer()` devuelve un reproductor independiente con `unlock()`, `playMusic(tag, assets?)`,
  `stopMusic(immediate?)`, `playSfx(tag, assets?, loopCount?)`, `setVolumes({ music, sfx })`,
  `setMuted(boolean)` y `dispose()`. Los volúmenes van de 0 a 1. `assets` es un registro indexado por
  etiqueta cuyas entradas tienen `{ path: string, url?: string }`; las rutas usan el servidor de
  recursos de Game existente, mientras que `url` puede apuntar a un recurso propio del paquete.
  La reproducción reutiliza el fundido cruzado, los reintentos de reproducción automática y el
  conjunto de reproductores de efectos del motor. Llama a `unlock()` directamente en un gesto
  del usuario al iniciar el audio; siguen aplicándose las reglas de reproducción automática del navegador.
- Mantén un reproductor por superficie montada del paquete y llama a `dispose()` al desmontarla.
  La liberación detiene permanentemente el audio de ese reproductor, libera su contexto y sus
  escuchas de gestos, y deja sin efecto las llamadas posteriores. No detiene el reproductor de Game
  ni el de otro paquete. Crea un reproductor nuevo cuando la superficie vuelva a montarse.
- `getAssetManifest()` obtiene `/api/game-assets/manifest` mediante el cliente de API del motor y
  devuelve `{ scannedAt, count, assets, byCategory }`. Cada recurso tiene `tag`, `category`,
  `subcategory`, `name`, `path` y `ext`. Pasa `manifest.assets` a la reproducción; vuelve a obtener
  el manifiesto después de añadir recursos generados si es necesario.
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)` devuelve una etiqueta de música
  existente o `null`. Las señales son `home`, `combat`, `boss`, `happy`, `tense`, `sad` y `bond`.
  Reutiliza el sistema de puntuación de música de Game y solo la biblioteca basada en estados;
  excluye las pistas de zonas/niveles de otro juego de Game y las pistas generadas de contexto del
  paquete. Pasa la etiqueta actual para conservar la música que sigue encajando. Elige de nuevo
  cuando cambie la señal, no al cambiar el volumen. Varias señales incluidas pueden compartir una
  pista: este auxiliar no genera música ni promete una composición distinta para cada estado de ánimo.

Desde la API de capacidades **1.857**, `registerMusicSource(packageId, source)` permite que un paquete sea
el propio reproductor de música, en lugar de solo reproducir clips. El motor incluye la fuente en el
selector de fuente de música como `package:<id>`, donde `<id>` también da nombre a la plantilla de prompt
de Music DJ del paquete en los ajustes del agente Music DJ. Entonces Music DJ se ejecuta sin las
herramientas de Spotify ni de YouTube y entrega cada intención `local_music_control` a
`source.play(intent)`; en Game mode, el motor llama a `source.setScene({ state, tier })` cada vez que
cambia la escena. La fuente es `{ id, label, play(intent), stop() }`, más los métodos opcionales
`setVolume(v)`, `setMuted(m)`, `setActive(active, chatId?)` y `setScene(scene)`. El paquete gestiona el
audio y el estado del reproductor; el motor solo muestra el minirreproductor compartido y reenvía lo que
eligió el usuario. `registerMusicSource` devuelve una función que anula el registro; volver a registrar
el mismo id desde el mismo paquete sustituye la fuente, y se rechaza que otro paquete lo registre. Cuando
el usuario apaga el reproductor o elige otra fuente, el motor llama a `setActive(false)` y después a
`stop()`. Un error lanzado por un método de la fuente se registra en vez de propagarse. Los motores
anteriores no tienen esta función: comprueba si existe antes de usarla.

Para reproducir un resultado generado `{ tag, path }` devuelto por el motor, usa
`player.playMusic(tag, { [tag]: { path } })`. La generación y la selección de proveedores siguen en el
servidor; los paquetes no deben duplicar solicitudes a proveedores ni acceder a credenciales guardadas.
Usa el endpoint de generación del motor para la música y los efectos generados que el usuario active,
y mantén claves de contexto generadas separadas para cada mundo del paquete y cada señal. Si una pista
generada falla o no está disponible, puedes recurrir a `selectDefaultMusic`.

### Capability API 1.341: servicios de ejecución del host y bibliotecas compartidas del servidor

El servidor de un paquete que incluye su propia copia de un servicio del motor ejecuta una segunda instancia con su propio estado:
su propia conexión con Intiface, su propia admisión de conexiones, su propia cola de metadatos de chat y su propio registro de servicios.
Capability API 1.341 añade miembros de `api.runtime` que acceden a las instancias activas del motor y permite que los servidores de
paquetes usen algunas bibliotecas del motor en vez de incluirlas en su paquete. Cada miembro nuevo es opcional en
`CapabilityRuntimeHost`, así que comprueba que existe antes de usarlo.

- `runtime.services.get(key)` devuelve un servicio que un paquete registró con `api.registerService`, o `null` mientras
  no esté disponible o durante una generación en una sala compartida. Lee el registro del propio motor, así que todos los paquetes lo ven.
  Las claves `agent-runtime:` y `mari-actions:` siempre devuelven `null`; solo el motor las lee. También devuelve `null` para un servicio
  registrado con `hostOnly` (Capability API 1.388), para todos los paquetes, incluido su propietario.
- `runtime.commands.parse(content)`, `strip(content)` e `instructions()` leen los comandos de Conversation con la
  gramática del motor y las etiquetas registradas de todos los paquetes.
- `runtime.logger.isLevelEnabled(level)` indica si el sistema de registro del motor escribe ese nivel en ese momento.
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })` es la modificación de metadatos en cola del motor,
  con una cola por chat compartida con los escritores del propio motor, la protección de salas compartidas y los ordinales de escritura. Las claves de la
  modificación reemplazan esas claves y todas las demás se conservan. `patch` puede ser una función de los metadatos actuales. Dentro de
  `withChatLock` para el mismo chat, se ejecuta bajo ese bloqueo: las modificaciones se ejecutan una por una y cada una lee el resultado de la anterior.
  El bloqueo termina cuando todas han acabado. Una modificación que la función de otra modificación en curso espera
  (por ejemplo `await wardrobe.setActive(...)`) se escribe antes de la escritura de esa misma función, así que devuelve solo las claves que
  cambiaste. Una modificación iniciada allí sin `await` no tiene un orden garantizado respecto a esa escritura, así que espera a que termine.
  Como `updateChatMetadata`, rechaza una referencia nueva a
  una imagen de Global gallery que ya no existe.
- `runtime.persistence.appendMessages(chatId, messages)` añade mensajes, cada uno con su primer swipe, en un solo lote y
  los devuelve. `createChatNote` y `createChatInfluence` añaden una nota o una influencia de una sola vez desde una Conversation
  al Roleplay conectado. Estos cuatro miembros de persistencia necesitan `chat-write`.
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })` aplica un
  `[schedule_update]` como lo hace el motor después de una respuesta de Conversation: un estado temporal en la tarjeta de personaje,
  que el personaje muestra en todos los chats hasta que termina. `status` es `online`, `idle`, `dnd` u `offline`, `activity`
  tiene como máximo 500 caracteres y se requiere al menos uno de los dos. `duration` se escribe como en el comando (`2h`,
  `30m`); si falta o no se puede interpretar, el estado dura 60 minutos, y nunca más de una semana. Devuelve
  `{ status, activity, expiresAt }`, o `null` cuando nada cambió: se conserva un estado que el usuario estableció a mano,
  y una sala compartida conserva sus propias rutinas. Rechaza una actualización no válida, un chat que no sea de Conversation
  y un personaje que no esté en el chat, y necesita `chat-write`. Se añadió a la API de capacidades 1.341 después de que se publicaran los
  primeros motores que anuncian 1.341, así que comprueba `typeof api.runtime.persistence.updateCharacterStatus === "function"` y
  omite el cambio de estado cuando falte.
- `runtime.integrations.admission` es la admisión de conexiones del motor, de modo que el trabajo en segundo plano de un paquete espera a las
  solicitudes del usuario en la misma conexión. `withProvider(provider, connectionId, mode)` envuelve un proveedor creado por
  las integraciones del mismo paquete, `run(connectionId, mode, operation)` ejecuta un intento, `tryBackground(connectionId)`
  toma el turno de segundo plano cuando la conexión está libre, e `isFailure(error)` reconoce los errores del motor por conexión ocupada y
  por rechazo. No necesita ningún permiso porque solo reserva turnos.
- `runtime.integrations.haptics` (`status`, `connect`, `executeCommand`) usa la única conexión con Intiface Central
  del motor. Necesita `network`.
- `runtime.integrations.spotify` (`commandsAvailable`, `playSong`) usa la cuenta de Spotify del agente Music DJ.
  `playSong` se rechaza con `ConversationSpotifyCommandError`; los códigos `spotify_unavailable` y
  `missing_playback_scope` significan que Spotify no está configurado, así que descarta el comando sin mostrar un aviso. Necesita `network`.
- `runtime.integrations.speech.transcribeLocal(wav)` transcribe una grabación PCM WAV con el modelo Local Whisper
  descargado en **Connections**, y se rechaza con el mensaje del motor cuando no está descargado. Necesita `network`.
- `runtime.integrations.images.addToChatGallery(input)` incluye una imagen guardada con `images.save` en la galería
  del chat, e `images.persistToEntityGalleries(input)` la incluye en las galerías de los personajes y las personas que
  aparecen en ella, igual que las imágenes generadas por el motor. Ambos necesitan `storage`.

**Nunca una copia incluida en el paquete.** Cuando falta uno de estos miembros, el paquete informa de que la función requiere un
Marinara Engine más reciente. Nunca recurre a una copia incluida de un servicio del motor con estado, como el registro de proveedores,
el sidecar local, la admisión de conexiones, el servicio háptico, Spotify, el sistema de registro, un registro de servicios o una cola de almacenamiento, porque una segunda
copia divide el estado que el motor mantiene en un solo lugar. Los tipos y auxiliares puros pueden seguir empaquetándose.

**Bibliotecas compartidas del servidor.** El servidor de un paquete puede dejar `zod`, `adm-zip`, `dotenv`, `nanoid` y `jsonrepair` fuera de
su bundle e importarlos por nombre, como ya puede hacer con `@huggingface/transformers`, `onnxruntime-node`,
`onnxruntime-web`, `sharp`, `pino`, `pino-pretty` y `undici`. El motor crea enlaces administrados en la copia de ejecución de cada paquete
administrada por el host, resolviendo las dependencias declaradas de su servidor con el resolutor de paquetes de Node. Esto funciona
con dependencias directas, elevadas y parcialmente elevadas, incluso cuando `DATA_DIR` está fuera del checkout del motor.
Zod es la excepción de compatibilidad: la importación de `zod` de un paquete resuelve la dependencia completa `zod-v3`, incluidas
sus exportaciones predeterminadas, con nombre, CommonJS y de subrutas. Las demás bibliotecas conservan la misma instancia del módulo
que usa el motor. Las importaciones de `zod` del propio motor siguen resolviendo Zod 4 nativo. Los nombres anteriores siguen siendo dependencias
directas de producción de `packages/server`. Las instantáneas administradas enlazan las dependencias declaradas; las transitivas no declaradas,
como `ws`, no forman parte del contrato de bibliotecas compartidas. Se omiten las bibliotecas opcionales que faltan y las herramientas de desarrollo
instaladas siguen disponibles. Si falta el alias de Zod 3 o es incompatible, la activación falla explícitamente en lugar de permitir que un paquete
cargue Zod 4 nativo sin avisar. Los fallos al configurar las dependencias del host conservan la versión solicitada del paquete y los metadatos de reversión;
una vez reparada la dependencia del motor, se puede reintentar la activación sin reinstalar el paquete.
Windows usa uniones de directorios para estos enlaces; las instalaciones de código fuente y del lanzador, Android y Termux, y las dos imágenes de Docker usan
el mismo contrato de resolución de dependencias. Los enlaces de datos compartidos antiguos se actualizan cuando está disponible el directorio físico de
dependencias del servidor. Los directorios reales existentes se dejan intactos, y las copias de ejecución nuevas resuelven sus dependencias
independientemente de ese enlace de datos antiguo. El árbol de dependencias incluidas que declara el propio paquete permanece intacto.

En el arranque se reintenta la activación de los paquetes antiguos de API-1 desactivados por los errores conocidos de migración de Zod, mediante las comprobaciones
normales de compatibilidad e integridad de archivos. Esto permite que un motor reparado recupere una instalación que ya falló sin
borrar sus mapas ni otros datos del paquete. Los paquetes con otros mensajes de error siguen desactivados. Las entradas históricas del registro
solo guardan mensajes de error, así que la recuperación reconoce los fallos antiguos exactos de `innerType` y de `curve` anidado.

**Cómo declararlo.** Un paquete que use cualquiera de estas funciones declara `schemaVersion: 2`, `capabilityApi: { major: 1, minor: 341 }`
y `builtAgainst`, y conserva su rango `engine`. Un manifiesto `schemaVersion: 1` nunca se comprueba frente a la
API de capacidades, así que pasa a la versión 2. El Engine comprueba la API de capacidades, no la versión del motor: un motor sin
estos miembros rechaza la instalación o la actualización ("Package requires capability API 1.341; this Engine supports ..."),
excluye el paquete de su lista de actualizaciones y mantiene en ejecución la versión instalada.
