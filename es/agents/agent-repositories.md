# Repositorios de agentes y extensiones externas

Marinara instala sus agentes oficiales desde un catálogo de confianza. Esta guía cubre las otras fuentes: archivos de agentes de otras personas, repositorios de GitHub de agentes y conjuntos de reglas de Game mode, y extensiones de terceros. Todas están desactivadas hasta que las permites, porque ejecutan prompts (las instrucciones enviadas a la IA) o código que nadie ha revisado.

<a id="how-installed-agent-packages-are-kept"></a>

## Cómo se conservan los paquetes de agentes instalados

Instala los agentes oficiales opcionales en la app: **Agents → Agent organizer** (Agentes → Organizador de agentes). Marinara elige el catálogo [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) que corresponde a su versión principal.

- **Actualizaciones:** Marinara pregunta antes de descargar una versión nueva de un paquete instalado. **Not now** (Ahora no) conserva la versión actual, y puedes hacer clic en **Update** (Actualizar) más tarde en Agent organizer. Una instalación nueva no tiene paquetes.
- **Dónde están los paquetes:** `DATA_DIR/capability-packages`. Los volúmenes de Docker, las carpetas de datos personalizadas, las copias de seguridad y las actualizaciones normales los conservan. Esto se aplica a escritorio, Docker y Termux. Un navegador en otro dispositivo, como Safari en un iPhone, usa los paquetes del Marinara que abre. Cuando la [app para iPhone y iPad](../installation/iphone-app.md) ejecuta Marinara por sí misma, solo ejecuta los paquetes que descargó del catálogo oficial en ese dispositivo.
- **Uso del disco:** Marinara conserva la versión actual y la anterior de cada paquete, y elimina las versiones más antiguas y las copias temporales de `DATA_DIR/capability-runtime-snapshots`. Los datos del paquete nunca se eliminan.
- **Sin conexión:** Los paquetes instalados siguen funcionando con su versión cuando GitHub es inalcanzable, se rechaza una actualización o falla la verificación.

Antes de instalar un agente, revisa los paquetes obligatorios en **Content packs** (Paquetes de contenido) y el tamaño total de la descarga en **Size** (Tamaño). Para añadir uno opcional más tarde, pulsa **Download pack** (Descargar paquete) en la página del agente. Si se corta la descarga, vuelve a intentarlo. Marinara reutiliza los archivos que ya verificó. **Remove pack** (Quitar paquete) quita el paquete para todos los que usan este motor y conserva tus partidas guardadas.

<a id="allow-custom-agent-imports"></a>

## Permitir importaciones de agentes personalizados

Los archivos, las carpetas y los repositorios de agentes externos están bloqueados. Para permitirlos, activa **Allow custom agent imports** (Permitir importaciones de agentes personalizados) en **Settings → Advanced → Danger zone** (Configuración → Avanzado → Zona de peligro). No requiere ninguna variable de entorno. Los controles de importación permanecen en gris hasta que lo hagas.

Cada importación muestra primero las capacidades que solicita el agente, y cada permiso necesita tu aprobación. Desactivar el interruptor detiene los agentes importados. Los agentes creados en Marinara y los paquetes oficiales no se ven afectados. Para ver los pasos de importación y lo que Marinara elimina de un agente importado, consulta [Importar y exportar agentes](custom-agents.md#import-and-export-agents).

<a id="add-a-custom-agent-repository"></a>

## Añadir un repositorio de agentes personalizado

Los repositorios están desactivados de forma predeterminada porque sus prompts y herramientas no se han revisado.

1. En la computadora que ejecuta Marinara, establece `ENABLE_CUSTOM_AGENT_REPOS=true` en `.env`. Consulta [Editar el archivo .env](../CONFIGURATION.md#edit-the-env-file).
2. Activa **Allow custom agent imports** en **Settings → Advanced → Danger zone**.
3. Abre **Agents → Agent organizer → Custom sources** (Agentes → Organizador de agentes → Fuentes personalizadas) e introduce la dirección de un repositorio público de GitHub. Solo se aceptan URL de GitHub que apunten a la raíz del repositorio.
4. Revisa la vista previa y confirma para añadir la fuente.

La sincronización es manual. Marinara nunca clona ni consulta repositorios en segundo plano. Aplicar cambios posteriores de una fuente también requiere tu confirmación.

### Qué puede contener un repositorio

Un repositorio puede contener agentes, conjuntos de reglas de Game mode o ambos. En la raíz:

- `agents.json` es una matriz en el formato de agentes descargables:

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets` contiene un conjunto de reglas por archivo `.json`, hasta 32 archivos de 512 KB. Solo se leen los archivos directamente dentro de esa carpeta. La vista previa enumera el nombre, la versión y la cobertura de cada conjunto de reglas. El texto para el Game Master de un conjunto de reglas se envía al modelo en cada partida que lo usa, así que instala solo contenido de personas en las que confíes.

Los conjuntos de reglas importados llevan el nombre de quien posee el repositorio, como `alice/my-5e`, así que nunca usan un nombre oficial. Se conservan todas las versiones, y una partida sigue usando la versión exacta con la que empezó. Si llega la misma versión con un contenido distinto, Marinara conserva la instalada y te indica que pidas a quien la creó que aumente el número de versión. Un archivo que Marinara no puede leer se muestra en la lista con el motivo y se omite.

### Qué cambia una sincronización

Al sincronizar, los valores remotos de prompts, ajustes y herramientas reemplazan los valores administrados por el repositorio que se muestran en la vista previa. Tus elecciones de cuenta e ilustraciones se mantienen locales. Si se elimina un agente del repositorio, tu copia permanece como un agente local normal y solo pierde su vínculo con el repositorio. Eliminar una fuente hace lo mismo con sus agentes, y sus conjuntos de reglas siguen instalados.

## Permitir que un agente lea su última salida

Los agentes personalizados pueden activar **Previous output** (Salida anterior) en **Context sources** (Fuentes de contexto) para leer su última salida correcta, incluido un campo privado de contexto JSON. Consulta [Otros ajustes](custom-agents.md#other-settings).

<a id="allow-external-extensions"></a>

## Permitir extensiones externas

Las importaciones de extensiones de terceros necesitan dos autorizaciones: `ENABLE_EXTERNAL_EXTENSIONS=true` en `.env` (el permiso de quien opera el anfitrión) y **Allow third-party extension imports** (Permitir importaciones de extensiones de terceros) en **Settings → Advanced → Danger zone** (tu aceptación). Después aparece la sección **External extensions** (Extensiones externas) en **Settings → Addons** (Configuración → Complementos). Para ver los pasos, los formatos de archivo y los riesgos de **Full page access** (Acceso completo a la página), consulta [Permitir importaciones de terceros](../extending/personal-extensions.md#allow-third-party-imports).

## Guías relacionadas

- [Agentes: ayudantes de IA para tus chats](agents-overview.md)
- [Crear agentes personalizados](custom-agents.md)
- [Extensiones personales](../extending/personal-extensions.md)
- [Referencia de configuración del servidor](../CONFIGURATION.md#privileged-apis-admin_secret)
