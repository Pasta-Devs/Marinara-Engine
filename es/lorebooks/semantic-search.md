# Búsqueda semántica para lorebooks

La búsqueda semántica permite que una entrada de un lorebook (libro de trasfondo) se active por su significado, no solo por palabras clave exactas. Así, una entrada asociada a "sword" (espada) puede coincidir con un mensaje que diga "blade" (hoja). Úsala cuando tu escritura use muchas palabras distintas para la misma idea.

Funciona con embeddings, listas de números que representan el significado de un texto. Marinara guarda un embedding, también llamado vector, para cada entrada. Construirlos se llama vectorizar. Al momento del chat, Marinara genera el embedding de tus mensajes recientes y encuentra las entradas más cercanas.

La búsqueda semántica añade coincidencias. Tus palabras clave siguen funcionando. Las coincidencias por palabra clave y las semánticas tienen la misma prioridad dentro de los presupuestos. Cuando no caben todas las coincidencias, el **Order** (Orden) de las entradas decide cuáles se añaden.

## Configurar la búsqueda semántica

Primero necesitas una fuente de embeddings, luego el interruptor **Vectors** (Vectores) y luego una ejecución de vectorización.

### Paso 1: elige una fuente de embeddings

Una fuente de embeddings es el modelo que convierte texto en vectores. Hay tres tipos:

| Fuente | Necesita | Configuración |
| --- | --- | --- |
| **Built-in model (embeddings)** (Modelo integrado: embeddings) | Una descarga única. Se ejecuta en tu computadora sin API key (clave de API). | [Usar el modelo de embeddings integrado](../connections/local-model.md#use-the-built-in-embedding-model) |
| **Built-in model** (Modelo integrado) | El modelo de chat integrado, ya descargado. Está oculto en las versiones Lite. | [Configuración del modelo integrado](../connections/local-model.md) |
| Un modelo con un modelo de embeddings configurado | Un servicio que ofrezca embeddings. No todos lo hacen; si el tuyo no, el editor te indica que uses un servicio aparte para los embeddings. | Opción 1 a continuación |

Para la mayoría, **Built-in model (embeddings)** es la opción más sencilla.

Opción 1: un modelo de embeddings configurado en uno de tus modelos.

1. Abre **Connections** (Conexiones) y haz clic en el modelo para abrir **Edit model** (Editar modelo).
2. Haz clic en **More** (Más) y busca **Semantic search (embeddings)** (Búsqueda semántica: embeddings).
3. Escribe el nombre de un modelo de embeddings, como `text-embedding-3-small`. Si no sabes bien el nombre, búscalo en la documentación de tu servicio, o usa en su lugar el modelo integrado.
4. Guarda el modelo.
5. Haz clic en **Test embedding** (Probar embedding) para comprobarlo. Marinara guarda primero, genera el embedding de una breve muestra y muestra el tamaño del vector, como "1536 dimensions" (1536 dimensiones), o el error que devolvió el servicio.

Para enviar las solicitudes de embeddings mediante la clave y la dirección de otra cuenta, elige uno de sus modelos en **Embedding provider** (Proveedor de embeddings). El valor predeterminado es **Same as this provider** (Igual que este proveedor). Si el modelo elegido tiene su propio modelo de embeddings, Marinara lo usa. Si no, usa el nombre de modelo que escribiste aquí.

Opción 2: un modelo integrado. Descarga **Built-in model (embeddings)** en **Connections → Built-in** (Conexiones → Integrado) y luego haz clic en **Use for Embeddings** (Usar para embeddings). Consulta [Usar el modelo de embeddings integrado](../connections/local-model.md#use-the-built-in-embedding-model). El modelo de chat integrado también puede crear embeddings y aparece como **Built-in model** en el selector una vez descargado.

Para que una fuente sea la predeterminada de todos los modelos que no definen ninguna, abre **Connections** y elígela para **Embeddings** en la pestaña **Jobs** (Tareas). El ajuste propio de un modelo sigue teniendo prioridad. La opción predeterminada, **Marinara's own search** (La búsqueda propia de Marinara), conserva el modelo integrado como respaldo.

### Paso 2: activa Vectors

Un lorebook nuevo empieza con **Vectors** (Vectores) desactivado, a menos que hayas activado **Vectors** en la ventana **Create lorebook** (Crear lorebook) o **Vectors on for new lorebooks** (Vectores activado para los lorebooks nuevos) en **Settings → Advanced → Features** (Configuración → Avanzado → Funciones).

1. Abre el lorebook y quédate en la pestaña **Overview** (Resumen).
2. Activa **Vectors**. Con él activado, las entradas también se pueden encontrar por significado. Con él desactivado, las palabras clave siguen funcionando y el lorebook no se vectoriza.

Mientras **Vectors** está desactivado, el panel dice "Semantic search is disabled by the lorebook-level Vectors toggle." (La búsqueda semántica está desactivada por el interruptor Vectors a nivel del lorebook.)

### Paso 3: vectoriza las entradas

1. En el panel **Semantic search (embeddings)**, elige una fuente en el menú desplegable. La primera opción es **No semantic search** (Sin búsqueda semántica). Después vienen los modelos integrados, cuando están descargados (**Built-in model (embeddings)** y luego **Built-in model**), y luego tus modelos elegibles.
2. Haz clic en **Vectorize N missing** (Vectorizar N que faltan), por ejemplo "Vectorize 5 missing".
3. Espera. Una ficha muestra el progreso, como "8/12 entries vectorized" (8/12 entradas vectorizadas), y se pone verde cuando todas están listas.

Si no funcionó: si ningún modelo tiene configurado un modelo de embeddings, el panel dice "No connections with an embedding model configured. Set an Embedding Model on a connection first." (No hay conexiones con un modelo de embeddings configurado. Configura primero un Embedding Model en una conexión.) Termina el paso 1 y vuelve a intentarlo.

## El panel Semantic search (embeddings)

Tras activar **Vectors**, el panel aparece en la pestaña **Overview** con estos ajustes.

| Ajuste | Qué hace | Predeterminado | Rango |
| --- | --- | --- | --- |
| **Query Messages** (Mensajes de consulta) | Cuántos mensajes recientes del usuario se usan para buscar. 0 usa todos los mensajes disponibles. | 10 | 0 a 100 |
| **Score Threshold** (Umbral de puntuación) | La similitud que necesita una entrada para activarse. Más alto es más estricto. | 0,3 | 0 a 1 |
| **Vector Limit** (Límite de vectores) | El máximo de entradas que este lorebook puede añadir por significado en una respuesta. | 10 | 1 a 100 |

**Include character context** (Incluir el contexto de los personajes) también busca en las respuestas recientes de los personajes, por separado de tus mensajes, y conserva la coincidencia más fuerte. Genera embeddings de texto adicional y está desactivado de forma predeterminada. En ese caso, **Query Messages** también se aplica a las respuestas de los personajes.

Un **Score Threshold** bajo, como 0,2, encuentra más entradas, pero puede incluir coincidencias ajenas al tema. Uno alto, como 0,5, solo coincide con significados cercanos. Empieza con el valor predeterminado.

**Vector Limit** solo cuenta las coincidencias por significado. Tus presupuestos de tokens (fragmentos de texto) normales siguen aplicándose.

## Revectorizar, borrar y omitir

- **Re-vectorize N entries** (Revectorizar N entradas) aparece cuando todas las entradas tienen un vector. Las reconstruye todas después de que confirmes.
- **Re-vectorize all** (Revectorizar todo) aparece cuando algunas entradas tienen vectores y otras no. Lo reconstruye todo en una sola pasada.
- **Delete vectors** (Borrar vectores) elimina solo los vectores guardados. El texto y las palabras clave de las entradas se mantienen, y las palabras clave siguen funcionando.
- **No Vector** (Sin vector) en una entrada hace que se omita. Su texto de ayuda dice que la vectorización masiva omite la entrada y elimina cualquier embedding guardado. La entrada sigue activándose por palabra clave.

### Después de cambiar el modelo de embeddings

Los vectores guardados pertenecen al modelo que los creó. Después de cambiar de modelo, usa **Re-vectorize N entries** o **Re-vectorize all** para que todas las entradas usen el mismo modelo. Una ejecución de "solo los que faltan" que devuelve un tamaño de vector diferente se rechaza con "Embedding dimensions changed. Use Re-vectorize all entries instead of only missing entries before switching embedding models." (Las dimensiones del embedding cambiaron. Usa Re-vectorize all entries en lugar de solo las entradas que faltan antes de cambiar de modelo de embeddings.)

Al momento del chat, Marinara genera el embedding de tus mensajes con el modelo de embeddings configurado en el modelo del chat, o con el de su **Embedding provider**. Si el modelo del chat no define ninguno de los dos, usa la fuente de la tarea **Embeddings**, o el modelo integrado. Las entradas vectorizadas con un modelo distinto se omiten en la coincidencia semántica. Cuando las entradas se vectorizaron con un modelo distinto del predeterminado de **Embeddings**, el panel te avisa con un recuento y ofrece **Re-vectorize with** (Revectorizar con) ese modelo. Vectoriza con la misma fuente que usas en el chat, y revectoriza después de cualquier cambio de modelo.

## La búsqueda semántica y el Knowledge Router

Cuando un lorebook está vectorizado, el agente **Knowledge Router** (Enrutador de conocimiento) también usa las coincidencias por significado para construir su lista corta. Sin vectores, usa solo las coincidencias por palabra clave. Consulta [Fuentes de conocimiento: agentes de recuperación y enrutamiento](../agents/knowledge-sources.md).

## Guías relacionadas

- [Resumen de lorebooks](overview.md)
- [Conectar con un proveedor de IA](../connections/connecting-to-a-provider.md)
- [Configuración del modelo integrado](../connections/local-model.md)
- [Fuentes de conocimiento: agentes de recuperación y enrutamiento](../agents/knowledge-sources.md)
