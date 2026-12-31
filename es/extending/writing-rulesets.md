# Escribir conjuntos de reglas de Game mode

Un conjunto de reglas explica a Game mode cómo funciona un sistema de mesa: qué dados tira una prueba, qué contiene la ficha de personaje, qué recursos se gastan y qué recupera un descanso. Escribe uno para llevar tu propio sistema a Game mode y compartirlo. Para jugar con un conjunto de reglas creado por otra persona, consulta [Jugar con un conjunto de reglas](../game/rulesets.md).

Un conjunto de reglas es un archivo JSON. Son datos, no código, así que nada de lo que contiene se ejecuta e importarlo no puede dañar tu computadora. Lee el texto del Game Master antes de importar un archivo ajeno, porque ese texto se envía al modelo en todas las partidas que usan el conjunto de reglas.

Esta página explica cómo empezar, probar y compartir un conjunto de reglas. Para planearlo primero (cómo encajan las partes, hasta dónde profundizar en el combate y qué funcionó para otros sistemas), lee la [Guía de diseño de conjuntos de reglas](ruleset-design-guide.md). Para crear un conjunto de reglas pequeño con un formulario en lugar de un archivo JSON, usa **Chat settings → Ruleset → New ruleset…** (Ajustes del chat → Conjunto de reglas → Nuevo conjunto de reglas…) (consulta [Crear tu propio conjunto de reglas](../game/rulesets.md#make-your-own-ruleset)).

<a id="start-a-ruleset"></a>

## Empezar un conjunto de reglas

1. Copia el archivo de ejemplo que coincida con la forma de tirar de tu sistema:
   - [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) es un sistema pequeño de 2d6 con tres atributos. Demuestra que nada en el formato presupone un d20 ni seis atributos.
   - [`gravewatch.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/gravewatch.json) es una reserva pequeña de dados de diez caras con tres puntuaciones y seis oficios.
   - El [paquete oficial de 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014), un ejemplo de tamaño completo. Su archivo `ruleset.json` y su carpeta `catalogs/` son lo que instala Agent organizer.
2. Cambia `id` por el tuyo. Un ID se compone de minúsculas, dígitos y guiones simples, como `ember-roads`.
3. Abre tu copia en un editor de texto como Notepad o VS Code, y guárdala con la terminación `.json`. Cambia primero `name`, después los nombres de los atributos en `sheet` y luego `rests` y el texto de `gm`. [Partes del archivo](#parts-of-the-file) enumera cada clave, y [Páginas de referencia](#reference-pages) enlaza las páginas que las explican.
4. Impórtalo (consulta [Probar tu conjunto de reglas](#try-your-ruleset)). La importación comprueba todo el archivo antes de guardar nada e indica los tres primeros problemas con su lugar en el archivo.
5. Crea una partida nueva (consulta [Game mode: primeros pasos](../game/getting-started.md)), elige tu conjunto de reglas en **Rules** (Reglas) y juega unas cuantas pruebas.

Si no funcionó, consulta [Solución de problemas](#troubleshooting).

Para recibir ayuda en tu editor mientras escribes, añade esto como primera línea dentro de las llaves exteriores del archivo. Hace que el editor use el JSON Schema:

```json
"$schema": "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Engine/staging/docs/extending/ruleset.schema.json",
```

El esquema detecta claves mal escritas y tipos incorrectos. No puede comprobar que los nombres apunten a elementos existentes, como una habilidad que nombra un atributo. Eso lo hace la importación. Puedes añadir una línea `"$comment": "..."` a cualquier objeto para dejarte una nota. El motor la ignora.

<a id="what-a-ruleset-can-and-cannot-do"></a>

## Qué puede y qué no puede hacer un conjunto de reglas

Un conjunto de reglas rellena los huecos de una mecánica que el motor ya conoce. El motor conoce cinco formas de resolver una prueba, y tu archivo elige una con `resolution.kind`:

- **`dice-sum`**: tira dados, suma números de la ficha e iguala o supera una dificultad. Abarca sistemas d20, sistemas de 2d6 más atributo y muchos otros.
- **`dice-pool`**: tira la cantidad de dados del personaje y cuenta los que alcanzan un objetivo. Abarca sistemas donde una puntuación representa un puñado de dados en vez de una bonificación.
- **`dice-highest`**: tira una reserva y lee su dado más alto, o suma los pocos más altos. Abarca Blades in the Dark y Trophy Dark.
- **`roll-against`**: saca un resultado igual o inferior (o superior) al número de la ficha. Abarca las habilidades porcentuales y las pruebas de GURPS.
- **`symbol-pool`**: forma y mejora dados narrativos y después cancela los símbolos opuestos. Abarca las pruebas de Genesys y sus combates.

Los cinco se describen por completo en [Tipos de resolución](ruleset-checks.md#resolution-kinds). La [Guía de diseño de conjuntos de reglas](ruleset-design-guide.md#checks-dice-and-the-sheet) enumera más sistemas a los que se adapta cada tipo.

Una mecánica que no encaje en estas formas, como las reservas enfrentadas o las reservas sumadas con un dado comodín (como en OpenD6), no se puede escribir en un archivo de conjunto de reglas. Necesita un nuevo tipo de resolución dentro del motor, que es una contribución de código con pruebas. Si tu sistema lo necesita, [abre una solicitud de función](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) en el repositorio del motor y describe la mecánica con varias tiradas resueltas. Esas tiradas se convierten en las pruebas.

Lo mismo se aplica a cualquier otra cosa que le falte al motor para que tu conjunto de reglas funcione, ya sea en las pruebas, las fichas, los objetos o las peleas: [abre una incidencia](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) en el repositorio del motor y explica qué necesitan tus reglas, en lugar de modificarlas para que encajen.

Game mode resuelve una pelea con el combate propio de Marinara o con las reglas de tu conjunto. Un bloque opcional `battle` permite que el combate de Marinara use las cifras de tus fichas de personaje: consulta [Batallas](ruleset-combat.md#battles-lending-the-sheet-to-marinaras-combat). Un bloque opcional `combat` define cómo resuelve el propio conjunto la pelea: consulta [Combate](ruleset-combat.md#combat-a-fight-your-own-rules-resolve). Un bloque opcional `cya` define las peleas como unas pocas decisiones importantes: consulta [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights). La **Combat preference** (Preferencia de combate) de la partida elige la presentación **Turn-based**, un campo de batalla **Tactical** si el conjunto de reglas define distancia, **Choose Your Action** si tiene un bloque `cya`, o **Narrated** (Narrada), donde el Game Master cuenta la pelea en la historia y ninguna regla la resuelve. Un conjunto de reglas puede limitar cuáles de estos estilos usan sus partidas con `combat.styles`, donde `classic` es el id de **Turn-based** (consulta [Posiciones: una pelea sobre un tablero](ruleset-combat.md#positions-a-fight-on-a-board)). Para saber qué tipos encajan con tus reglas, consulta [Elegir los tipos de combate para tu conjunto de reglas](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). En [Combate](ruleset-design-guide.md#combat), en la Guía de diseño de conjuntos de reglas, se explica hasta dónde debería profundizar un conjunto de reglas en las peleas.

<a id="parts-of-the-file"></a>

## Partes del archivo

| Clave | Qué contiene |
| --- | --- |
| `schemaVersion` | Siempre `1`. |
| `id`, `version` | El nombre de tu conjunto de reglas para el motor y un número entero que aumentas cada vez que publicas un cambio. |
| `name` | Lo que ven los jugadores en el asistente de configuración. |
| `edition` | Opcional. Una línea sobre qué edición o borrador es. |
| `license` | Opcional. Un ID SPDX y el texto de atribución que exige tu fuente. |
| `coverage` | Lo que cubre el conjunto de reglas, más el resumen de una línea que se muestra en el asistente de configuración. |
| `resolution` | Cómo se tira una prueba o una salvación. |
| `sheet` | Todo lo que hay en la ficha de personaje. |
| `party`         | Opcional. Una ficha compartida del grupo, como una tripulación, una nave o puntos de historia compartidos.                    |
| `clocks`        | Opcional. Relojes de progreso que el Game Master crea y avanza, y los tamaños que puede usar.            |
| `rests` | Lo que restaura y elimina cada tipo de descanso. |
| `gm` | El texto que recibe el modelo del Game Master y los valores de la ficha que ve de cada personaje. |
| `gmReference`   | Opcional. Reglas más completas para el Game Master, hasta 16.000 caracteres.                              |
| `catalogs` | Opcional. Entradas ya preparadas que ofrece el editor de fichas, para que los jugadores no escriban listas largas a mano. |
| `items` | Opcional. Los términos que usan tus objetos: categorías, rarezas, estadísticas, ranuras y dinero. |
| `battle` | Opcional. Qué puede leer una batalla de la ficha y qué escribe en ella después. |
| `combat` | Opcional. Cómo resuelven tus propias reglas una pelea y qué muestra luego la pantalla de batalla. |
| `cya` | Opcional. Cómo se desarrolla una pelea en Choose Your Action. |
| `layers` | Opcional. Variantes de tu conjunto de reglas que un jugador activa al crear una partida. |

[Fichas de los conjuntos de reglas](ruleset-sheets.md) explica `sheet`, `party`, `clocks`, `rests`, `gm` y `gmReference`. Las demás claves tienen cada una su propia página (consulta [Páginas de referencia](#reference-pages)).

El archivo puede ocupar hasta 512 KB (256 KB antes de Capability API 1.340). El texto que llega a un prompt (nombres, etiquetas, texto del Game Master) no puede contener saltos de línea, corchetes ni llaves dobles.

Los IDs de la ficha (atributos, habilidades, campos, reservas, etc.) usan minúsculas, dígitos y guiones bajos, y empiezan por letra, como `grit_max`. Mantén estables los IDs una vez que publiques, porque los personajes guardados, otros conjuntos de reglas que toman prestados tus catálogos y las superposiciones de Experience apuntan a ellos.

<a id="reference-pages"></a>

## Páginas de referencia

Lee las páginas de conjuntos de reglas en este orden:

1. Escribir conjuntos de reglas de Game mode (esta página): empezar, probar y compartir un conjunto de reglas.
2. [Guía de diseño de conjuntos de reglas](ruleset-design-guide.md): planear un conjunto de reglas, elegir hasta dónde profundiza en las peleas y aprender de sistemas ya convertidos.
3. Las páginas de referencia de abajo, un tema cada una, en el orden en que probablemente las necesites.
4. [Escribir paquetes de criaturas](writing-creature-packs.md): arte para tu bestiario en el tablero de batalla.

Las páginas de referencia:

- [Pruebas de conjuntos de reglas](ruleset-checks.md): los cinco tipos de resolución, las franjas de resultado, las pruebas que tiran a su manera y el gasto o los amuletos que cambian una tirada.
- [Fichas de conjuntos de reglas](ruleset-sheets.md): atributos, habilidades, campos y listas, estados vivos, contadores de heridas, penalizaciones, descansos, el texto del Game Master, la ficha del grupo y los relojes de progreso.
- [Catálogos de conjuntos de reglas](ruleset-catalogs.md): entradas ya preparadas que el editor de fichas ofrece en un selector.
- [Mecánicas de las entradas de conjuntos de reglas](ruleset-mechanics.md): el bloque `mechanics` de una entrada de catálogo, que leen las pruebas, los descansos y las peleas.
- [Creador de personajes de conjuntos de reglas](ruleset-character-builder.md): crear un personaje por pasos, desde la raza y la clase hasta las puntuaciones, las competencias, los conjuros y el equipo.
- [Objetos de conjuntos de reglas](ruleset-items.md): categorías, armas, armaduras, munición, botín, dinero, equipo inicial y mercados.
- [Combate de conjuntos de reglas](ruleset-combat.md): el bloque `battle` y el bloque `combat`, con el bestiario, el tablero, las reacciones y los enfrentamientos.
- [Capas, traducciones y migraciones de conjuntos de reglas](ruleset-layers-and-translations.md): variantes que un jugador activa para una partida, traducciones y traslado de valores a nuevos IDs cuando cambia una ficha.

<a id="try-your-ruleset"></a>

## Probar tu conjunto de reglas

Antes de empezar, activa **Allow custom agent imports** (Permitir importaciones de agentes personalizados) en **Settings → Advanced → Danger zone** (Configuración → Avanzado → Zona de peligro). Los conjuntos de reglas importados usan el mismo interruptor de seguridad que los agentes importados, así que está desactivado hasta que lo actives. La importación también necesita acceso desde localhost o el secreto de administrador (**Settings → Advanced → Server & updates → Admin access**, Configuración → Avanzado → Servidor y actualizaciones → Acceso de administrador).

1. Abre el panel **Agents** (Agentes) y elige el botón **Import agents** (Importar agentes), el icono de descarga de la fila de botones de la parte superior del panel.
2. Elige **Game mode ruleset** (Conjunto de reglas de Game mode) y selecciona tu archivo JSON, o un archivo de paquete de conjunto de reglas que termine en `.ruleset.json` (consulta [Compartir tu conjunto de reglas](#sharing-your-ruleset)).
3. Lee la revisión. Muestra el nombre, la versión, la licencia, lo que cubre el conjunto de reglas y el texto del Game Master. Elige **Import** (Importar).

Tu conjunto de reglas aparece en la sección **Rules** del panel y en la opción **Rules** del asistente de configuración para partidas nuevas. Un conjunto de reglas importado desde un archivo se clasifica como `local/<your id>`, así que nunca se confunde con uno oficial ni con el de otra persona.

<a id="change-a-ruleset-you-already-imported"></a>

### Cambiar un conjunto de reglas que ya importaste

Una versión importada nunca se reescribe. Si importas un archivo modificado con la misma `version`, la importación se rechaza y te pide aumentar el número. Una partida sigue en la versión con la que se creó hasta que el jugador elige **Update this game** (Actualizar esta partida) en su Journal, así que una importación nunca cambia los cálculos de una campaña en curso.

Mientras redactas, el ciclo es: editar, aumentar `version`, importar y después iniciar una partida nueva o actualizar la que usas para probar. Las versiones antiguas permanecen instaladas junto a la nueva hasta que retires el conjunto de reglas de la sección **Rules**. Retirar un conjunto de reglas que todavía usa una partida hace que esa partida indique que falta su conjunto de reglas hasta que vuelvas a importarlo.

Si cambias la estructura de la ficha (añades, retiras o renombras elementos), aumenta también `sheet.version`. Las fichas existentes se leen con tolerancia: se conservan los valores que la nueva ficha no conoce y los que faltan toman sus valores predeterminados.

<a id="sharing-your-ruleset"></a>

## Compartir tu conjunto de reglas

Hay cuatro formas de compartir. Una Experience también puede añadir contenido de aventura a tu conjunto de reglas con una superposición (consulta [Capas, superposiciones y migraciones](ruleset-design-guide.md#layers-overlays-and-migrations)).

### Como archivo

Envía el archivo JSON a un amigo. Lo importa igual que tú.

<a id="as-a-package-file"></a>

### Como archivo de paquete

Un conjunto de reglas demasiado grande para un solo archivo, con catálogos en sus propios archivos, se comparte como un único archivo JSON simple llamado `<name>.ruleset.json`. Contiene el manifiesto del paquete y los documentos del conjunto de reglas, cada uno guardado en base64 (una forma de escribir un archivo como texto simple):

```json
{
  "format": "marinara-ruleset",
  "version": 1,
  "manifest": { "kind": ["ruleset"], "…": "the package manifest" },
  "files": {
    "ruleset.json": "<base64>",
    "catalogs/spells.json": "<base64>",
    "locales/ru.json": "<base64>"
  }
}
```

El manifiesto enumera `ruleset.json`, cada `catalogs/<id>.json` y cada traducción de `locales/<language>.json` en `contributions.assets.paths` y en `files`, con el tamaño y el sha256 (una huella del archivo) de cada uno. Un editor de conjuntos de reglas como Pixelforge crea uno. **Import agents** → **Game mode ruleset** acepta el archivo y muestra la misma revisión que para un archivo de conjunto de reglas, con cada catálogo y su número de entradas. Un paquete de idioma (una traducción en su propio archivo) se elige junto con su archivo `.ruleset.json` en la misma importación. Solo se usa el paquete del idioma actual de Marinara, o el del idioma del que es una variante (`pt` para `pt-BR`).

El archivo se lee como datos y nunca se instala como paquete. No hay nada comprimido, así que su contenido nunca ocupa más que el propio archivo. Límites:

- Se clasifica como `local/<its id>`, igual que un archivo de conjunto de reglas.
- Ocupa como máximo 132 MB, con un máximo de 12 archivos de catálogo de 2 MB cada uno y 40 traducciones de 8 MB cada una (consulta [Traducciones](ruleset-layers-and-translations.md#translations)).
- Una versión abarca el conjunto de reglas y sus catálogos juntos, así que un catálogo modificado también necesita una `version` más alta.
- No se aceptan paquetes de conjuntos de reglas en zip.

Se rechaza, indicando el motivo, si:

- contiene otra clave o cualquier otro archivo, o un documento que no esté en base64 estricto o no sea texto UTF-8
- su manifiesto pide más de lo que necesita un conjunto de reglas (cualquier código, permiso u otra contribución)
- un archivo no es el que enumera el manifiesto
- un `$comment` supera los 2.000 caracteres, o `$schema` nombra algo distinto del esquema propio del motor
- el conjunto de reglas o un catálogo no supera la validación

### Desde un repositorio de GitHub

Si guardas tu trabajo en un repositorio público de GitHub, coloca cada conjunto de reglas en una carpeta `rulesets` en la raíz del repositorio, un archivo por conjunto:

```text
your-repository/
  agents.json        (optional, only if you also share agents)
  rulesets/
    ember-roads.json
    another-system.json
```

Un usuario añade tu repositorio una sola vez, revisa lo que contiene y lo sincroniza después para recibir nuevas versiones. La lista de repositorios personalizados es una función avanzada. Quien ejecuta el servidor la activa con `ENABLE_CUSTOM_AGENT_REPOS=true` y luego abre **Agents → Agent organizer → Custom sources** (Agentes → Organizador de agentes → Fuentes personalizadas). Los conjuntos de reglas de un repositorio se clasifican bajo el nombre de quien es propietario del repositorio, como `alice/ember-roads`, para que dos autores puedan publicar uno llamado `v20` sin colisiones.

Se aplican dos límites. Un repositorio puede contener como máximo 32 archivos JSON directamente dentro de `rulesets`; si tiene más, se rechaza. Una cuenta llamada `local` no puede publicar conjuntos de reglas, porque `local/` se reserva para los importados desde un archivo.

### En el catálogo oficial

Un sistema muy jugado y con licencias claras puede ofrecerse a todo el mundo mediante **Agent organizer** (Organizador de agentes). Para proponer uno, abre un pull request al repositorio [Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Consulta allí el paquete `ruleset-5e-2014` para ver la estructura.

<a id="through-the-official-agents-catalog"></a>

Un conjunto de reglas publicado en el catálogo es un archivo de paquete de conjunto de reglas con exactamente esta forma, `<id>.ruleset.json`, nunca un paquete zip. Su manifiesto declara Capability API 1.374 o posterior, así que nunca se ofrece a un motor anterior. El motor lo lee con el mismo lector y las mismas comprobaciones que un archivo de paquete que importas, lo valida contra el manifiesto que enumera el catálogo y lo instala como cualquier paquete del catálogo. Un conjunto de reglas del catálogo cuyo artefacto es un zip se rechaza antes de descargar nada; los conjuntos de reglas ya instalados siguen funcionando. Un conjunto de reglas oficial conserva su id sin prefijos, sin `local/` ni el nombre del propietario delante.

<a id="licensing"></a>

## Licencias

Publica solo texto de reglas que tengas derecho a compartir. Muchos sistemas publican un documento de referencia con una licencia abierta, y ese es el documento del que puedes copiar. Coloca bajo `license` el ID de la licencia (un ID SPDX, un nombre estándar corto como `CC-BY-4.0`) y el texto de atribución que exige la licencia. No copies texto de manuales que no tengan licencia abierta. Un conjunto de reglas necesita principalmente nombres y números. Escribe el texto del Game Master con tus propias palabras.

<a id="troubleshooting"></a>

## Solución de problemas

- **La importación dice que un nombre no existe.** Algo del archivo apunta a un ID no declarado, como una habilidad que nombra un atributo que retiraste. El mensaje indica la ruta hasta la línea.
- **La importación dice que una versión ya está instalada con otro contenido.** Aumenta `version` y vuelve a importar.
- **Mi conjunto de reglas no aparece en el asistente de configuración.** Comprueba que **Allow custom agent imports** esté activado. Mientras esté desactivado, los conjuntos de reglas importados quedan fuera de las partidas nuevas, y las partidas que ya usan uno siguen funcionando.
- **Una partida dice que falta su conjunto de reglas.** No está instalada la versión exacta que usa la partida. Vuelve a importar esa versión del archivo.
- **Mis reglas necesitan algo que el motor no puede hacer.** Si ninguna clave o valor de las páginas de referencia cubre una regla que tu sistema necesita, [abre una incidencia](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) en el repositorio del motor. Explica qué hace la regla y da un ejemplo resuelto de una partida.
