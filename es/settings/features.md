# Interruptores de funciones

Algunos comportamientos del servidor son opcionales. Los activas en **Settings → Advanced → Features** (Configuración → Avanzado → Funciones). Todos los interruptores empiezan desactivados.

Los cambios se aplican de inmediato. No hace falta reiniciar el servidor ni recargar la página.

<a id="overview"></a>

## Los interruptores de un vistazo

| Interruptor | Clave del ajuste | Valor inicial | Variable de entorno |
| --- | --- | --- | --- |
| **Reuse lorebook group picks** (Selecciones estables del lorebook)    | `stableLorebookGroupPicks` | Desactivado     | `LOREBOOK_STABLE_GROUP_WINNERS`   |
| **Retry provider connection errors** (Reintentar llamadas fallidas al proveedor) | `providerRetry`            | Desactivado     | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats** (Estadísticas de lorebooks y herramientas) | `usageAndActivationStats` | Desactivado | ninguna |
| **Keep deleted Conversation messages** (Recuperar mensajes de chat eliminados) | `messageTrash`             | Desactivado     | ninguna                              |
| **Vectores activado para los lorebooks nuevos** | `newLorebookVectors` | Desactivado | `LOREBOOK_NEW_BOOK_VECTORS` |
| **Weighted shuffle** (aleatorio ponderado) | `weightedShuffle` | Desactivado | ninguna |

Buscar `features` en los ajustes lleva a esta sección.

## Interruptores

<a id="stable-lorebook-picks"></a>

### Reutilizar las selecciones de grupos de lorebooks

Clave: `stableLorebookGroupPicks`. Variable de entorno: `LOREBOOK_STABLE_GROUP_WINNERS`.

Activado: un grupo de inclusión del lorebook conserva el mismo ganador en un chat mientras no cambien los candidatos coincidentes. Otros chats y otros conjuntos de candidatos pueden elegir de otra forma.

Desactivado: se vuelve a sortear el ganador en cada generación.

<a id="retry-failed-provider-calls"></a>

### Reintentar los errores de conexión del proveedor

Clave: `providerRetry`. Variable de entorno: `PROVIDER_RETRY_TRANSIENT_ERRORS`.

Activado: se reintenta una conexión rechazada o inaccesible, o un error de puerta de enlace 502/503, como máximo dos veces tras una breve espera aleatoria, y solo antes de recibir texto. Nunca se reintenta un 504 ni una conexión interrumpida. Si la conexión tiene fallback, Marinara no reintenta la conexión y usa el fallback de inmediato.

Desactivado: solo se reintentan los límites de frecuencia.

### Estadísticas de lorebooks y herramientas

Clave: `usageAndActivationStats`. Sin variable de entorno.

Activado: después de que una respuesta se guarda correctamente, Marinara registra qué entradas del lorebook se activaron, para que puedas ordenar y filtrar las entradas por uso en el editor del lorebook. El texto añadido con **Continuar** no añade registros de activación.

Marinara también cuenta cuántas veces se llama a cada herramienta personalizada y cuántas veces falla una llamada. El editor de herramientas muestra los recuentos y los últimos cinco errores. Consulta [Ver qué tal funciona una herramienta en tus chats](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats).

Desactivado: no se registra nada, y tanto el editor del lorebook como el de herramientas ocultan sus estadísticas.

<a id="recover-deleted-chat-messages"></a>

### Conservar los mensajes eliminados de Conversation

Clave: `messageTrash`. Sin variable de entorno.

A pesar de su nombre, este interruptor cubre los chats de Conversation y Roleplay.

Activado: los mensajes de chat eliminados van a la pestaña **Trash** (Papelera) de la búsqueda del chat. Usa **Restore** (Restaurar) allí dentro de un plazo de 30 días; después se eliminan para siempre. Los mensajes de Game y las eliminaciones por reversión siguen siendo permanentes.

Desactivado: los mensajes eliminados se borran de inmediato.

### Vectores activado para los lorebooks nuevos

Clave: `newLorebookVectors`. Variable de entorno: `LOREBOOK_NEW_BOOK_VECTORS`.

Activado: un lorebook nuevo empieza con **Vectores** activado, para que sus entradas puedan vectorizarse y encontrarse por su significado de inmediato.

Desactivado: un lorebook nuevo empieza con **Vectores** desactivado. Las palabras clave siguen funcionando, y puedes activar **Vectores** en el lorebook más adelante.

Este interruptor solo establece el valor inicial de los lorebooks creados sin un valor propio de **Vectores**: **Crear lorebook**, que muestra el interruptor para que puedas cambiarlo para ese libro, las importaciones cuyo archivo no tiene un ajuste propio y los libros creados por Game mode o Lorebook Keeper. Los lorebooks existentes conservan su propio ajuste. Los lorebooks que crea Professor Mari ya empiezan con **Vectores** activado.

### Aleatorio ponderado

Clave: `weightedShuffle`. Sin variable de entorno.

Activado: cada modelo del grupo de Shuffle tiene un peso, y un modelo con un peso mayor se elige más a menudo. Los campos de peso aparecen junto a los modelos en la lista de Shuffle del selector de modelos de un chat. Consulta [Elegir algunos modelos más a menudo](../connections/organizing-connections.md#pick-some-models-more-often).

Desactivado: todos los modelos del grupo tienen la misma probabilidad. Los pesos guardados se conservan.

## Prioridad

1. **Variable de entorno.** Cuando la variable del interruptor está definida, tiene prioridad sobre el interruptor guardado, tanto si activa la función como si la desactiva. Settings muestra el interruptor bloqueado con el nombre de la variable. Un valor vacío cuenta como no definido.
2. **Interruptor guardado.** El valor guardado en **Settings → Advanced → Features**.
3. **Valor predeterminado.** Desactivado.

| Variable | Controla | Valores |
| --- | --- | --- |
| `LOREBOOK_STABLE_GROUP_WINNERS`   | Reutilizar las selecciones de grupos de lorebooks   | `true`, `1`, `yes` u `on` lo activan. Cualquier otro valor lo desactiva. |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | Reintentar los errores de conexión del proveedor | `true`, `1`, `yes` u `on` lo activan. Cualquier otro valor lo desactiva. |
| `LOREBOOK_NEW_BOOK_VECTORS` | Vectores activado para los lorebooks nuevos | `true`, `1`, `yes` u `on` activan. Cualquier otro valor desactiva. |

Las variables se leen en cada comprobación, por lo que los cambios de `.env` no requieren reinicio.

## Para desarrolladores

<a id="where-the-settings-are-stored"></a>

Todos los interruptores se guardan juntos en el ajuste de la app `features`, un objeto JSON de valores booleanos. Solo se guardan los valores que difieren del predeterminado. Una clave ausente, un objeto vacío o un valor ilegible significan el valor predeterminado: todos los interruptores desactivados. El servidor mantiene una copia en memoria, y cualquier escritura en la fila `features` la actualiza de inmediato. La API es `GET` y `PUT /api/app-settings/features`. `PUT` reemplaza el objeto completo y rechaza las claves desconocidas y los valores que no sean booleanos.

El registro es `packages/shared/src/schemas/feature-settings.schema.ts`: nombres y valores predeterminados. Añade allí el interruptor en `FEATURE_SWITCH_NAMES`, `FEATURE_SWITCH_DEFAULTS` y `featureSettingsSchema`, dale etiqueta y ayuda bajo `settings.features.<key>` en el catálogo inglés (o bajo otro nombre que figure en `TEXT_KEYS`, en `FeatureSwitchesSettings.tsx`) y añádelo a `SERVER_SWITCHES` en `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx` para mostrarlo en Settings. En el servidor, compruébalo con `isFeatureEnabled("<key>")` de `packages/server/src/services/features/feature-settings.ts`. En el cliente, usa `useFeatureEnabled("<key>")` de `packages/client/src/hooks/use-feature-settings.ts`.

## Guías relacionadas

- [Descripción general de la configuración](settings-overview.md)
- [Referencia de configuración del servidor](../CONFIGURATION.md#feature-switches)
- [Acciones de mensaje](../chats/messages.md)
