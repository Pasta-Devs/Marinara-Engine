# Multijugador opcional

Sigue el desarrollo inicial de las salas en [#6790](https://github.com/Pasta-Devs/Marinara-Engine/issues/6790) y el del juego en grupo en [#10984](https://github.com/Pasta-Devs/Marinara-Engine/issues/10984). Este documento registra los límites de implementación y las pruebas exigidas. No afirma que el multijugador esté disponible ni que una plataforma haya superado las pruebas.

<a id="smallest-architecture"></a>

## Arquitectura mínima

Un anfitrión controla un chat compartido nuevo, el estado guardado del juego y sus conexiones de IA. Elige participantes humanos y de IA sin límite fijo de personas o tarjetas. Conversation, Roleplay y Game conservan sus modos. Una invitación nunca comparte un historial privado anterior.

El transporte elegido es un servidor HTTPS independiente con acciones JSON pequeñas y consultas largas limitadas. Fastify, Node HTTPS y Zod ya están instalados. WebRTC añadiría señalización, configuración ICE/TURN y problemas de duración de la pestaña anfitriona móvil; WebSocket exigiría otra dependencia de servidor y un analizador de streaming. Los chats privados compartidos usan HTTPS, por lo que no hace falta ninguna de esas adiciones. Es el único transporte de sala. El servidor registra solo operaciones de sala, nunca la API normal de Engine. La conexión es directa entre invitado y anfitrión, sin retransmisor central. Una invitación no permite acceder a los archivos, bibliotecas, ajustes, credenciales ni otros chats del otro participante. Mantén privado el puerto de administración de Engine; solo el puerto independiente de sala pertenece a la invitación.

El Engine de confianza del invitado se conecta al anfitrión. TLS debe validar la cadena de certificados y el nombre de host. Además, la invitación fija la huella digital del certificado del anfitrión. Comprueba esa vinculación antes de enviar la contraseña o los datos de la persona. No sigas redirecciones ni cambies a HTTP. Mantén activa la validación de certificados y no configures automáticamente el reenvío de puertos del router. El anfitrión puede definir `MULTIPLAYER_SSL_CERT` y `MULTIPLAYER_SSL_KEY` para la sala. Si ambos valores están vacíos, el servicio de escucha usa el par existente `SSL_CERT` y `SSL_KEY`. Si solo se define uno, no se puede alojar la sala. Consulta la [configuración de HTTPS](../settings/multiplayer.md#prepare-the-hosts-https-address).

La vista del invitado usa código incluido de confianza en un entorno aislado de origen opaco, sin red, descargas, navegación, almacenamiento, puente nativo ni acceso administrativo. Un MessageChannel autenticado transporta solo proyecciones de sala validadas y un conjunto pequeño y explícito de acciones. El contenedor proporciona las preferencias de presentación locales. Los pares no pueden aportar estilos, código, URL que haya que consultar ni llamadas arbitrarias a la API. Una escena compartida transmite un número fijo de muestras de color o de audio. Cuando se le pide, el receptor dibuja los píxeles en un lienzo o reproduce las muestras mediante Web Audio. El texto recibido se representa como texto. Los renderizadores enriquecidos existentes quedan fuera de este límite. El contenedor Android inyecta un puente nativo en cada frame y debe seguir sin admitir invitados hasta implementar un contexto sin puente y verificarlo en un dispositivo físico.

<a id="trust-boundaries"></a>

## Límites de confianza

| Límite | Aplicación |
| --- | --- |
| Administrador local al controlador de sala | Se mantienen Basic Auth, CSRF, validación de host y autenticación local nativa existentes. |
| Engine invitado al servidor del par | HTTPS, vinculación de huella, contraseña independiente, aprobación, sesiones aleatorias que caducan y solicitudes limitadas. |
| Par al invitado de confianza | Esquemas versionados estrictos en ambos receptores, proyecciones de tamaño limitado, aislamiento de origen opaco y CSP restrictiva. |
| Participante al estado de chat/juego | Identidad y propiedad derivadas de la sesión autenticada; nunca aceptar roles, rutas o solicitudes de generación elegidos por el par. |
| Sala a generación y herramientas | Asignación de operaciones controlada por el anfitrión, bloqueo de generación existente, políticas explícitas de comandos/herramientas y barrera de preparación de Game. |
| Estado compartido al historial | Lista permitida de campos visibles; excluir credenciales, prompts de depuración, razonamiento, notas privadas, bibliotecas ajenas y estado oculto del GM. |

Un par autenticado sigue sin ser de confianza. El texto del prompt se conserva literalmente; la autorización se aplica en código, no escapando prompts ni pidiendo seguridad al modelo. El anfitrión y sus proveedores de IA pueden leer lo compartido. Como cualquier conexión directa, este diseño revela al anfitrión la IP del Engine que se conecta. Ningún otro dato del dispositivo o biblioteca del invitado forma parte del protocolo. No promete protección contra toda vulnerabilidad del navegador o sistema operativo.

<a id="activation-and-lifetime"></a>

## Activación y duración

`MULTIPLAYER_ENABLED=true` es un requisito que solo se aplica al reiniciar. Los valores ausentes, falsos o inválidos desactivan el multijugador. Se exige además una activación independiente en Settings; ninguno de los dos ajustes inicia la red. Alojar y unirse requieren acciones explícitas. Reiniciar nunca restaura una sala activa. Stop, Kick y Leave revocan las credenciales correspondientes e impiden acciones posteriores o entregas tardías.

Mientras cualquiera de las dos condiciones esté desactivada, no hay exploraciones de sesiones, comprobaciones de certificados, consultas de anfitrión/invitado ni tareas autónomas de sala. El servidor lee los indicadores y el cliente conserva una lectura de disponibilidad; las acciones explícitas de Settings pueden renovarla. Las solicitudes directas a la API desactivada se rechazan de forma segura. La limpieza de sesiones guardadas se aplaza hasta la activación, sin reanudar la red.

<a id="proof-before-enabling-the-feature"></a>

## Pruebas antes de activar

- Demostrar que texto malicioso de un par no puede ejecutarse, cargar recursos, navegar, descargar, alcanzar API locales ni invocar un puente nativo en el contexto de invitado compatible.
- Demostrar que condiciones desactivadas, admisión sin autenticación, propiedad, proyección de estado privado, tráfico limitado y revocación rechazan el acceso cuando corresponde.
- Reutilizar generación, comandos y autonomía mediante un único coordinador anfitrión. Publicar la tabla de compatibilidad por comando con restricciones explícitas.
- Demostrar que dos jugadores de Game producen una ronda solo después de que ambos envíen o pasen explícitamente; reintentos, desconexiones, cancelación y reinicio no pueden aplicar estado dos veces.
- Probar configuración, panel lateral, barra lateral y cuadro de escritura existentes en escritorio y móvil, con controles claros de Leave/Stop y recuperación. Registrar las pruebas pendientes en dispositivos físicos.

Los incrementos incompletos siguen desactivados. Los tres modos y sus límites de seguridad son necesarios antes de dar #6790 por terminado.

<a id="command-and-feature-compatibility"></a>

## Compatibilidad de comandos y funciones

Las acciones de sala pasan por el coordinador anfitrión autenticado. Esta tabla describe ese límite, no permiso para ejecutar comandos arbitrarios en otro equipo. El cuadro de escritura explica los comandos rechazados; el invitado nunca los ejecuta.

| Función | Quién llama y dónde se ejecuta | Resultado compartido y regla de ronda |
| --- | --- | --- |
| Mensajes humanos, `/send` | Participante admitido; el anfitrión crea un mensaje de usuario atribuido. `/send` suprime la respuesta automática. | Texto público. Conversation/Roleplay ordenan los envíos aceptados junto con la generación; un remitente ocupado conserva su borrador. Game envía solo mediante el recolector de ronda. |
| `/roll`, `/r`, `/dice` | Participante admitido; el analizador limitado y el lanzador de dados de Engine se ejecutan en el anfitrión. | Resultado de texto atribuido. En Game, la tirada sigue siendo la acción enviada por ese jugador hasta cerrar la ronda. |
| Generar, `/trigger` | Participante admitido; una reserva persistente de generación del anfitrión y el bloqueo existente. | Narración de IA guardada y filtrada. Game rechaza disparadores independientes; la preparación es el único disparador de resolución. |
| Otros comandos slash | No disponibles hasta auditar y añadir explícitamente su autorización de sala. | Sin inserción de rol de sistema, suplantación, navegación/edición de chats privados, tareas de galería, acciones de dispositivo ni comandos locales arbitrarios. |
| Respuestas de grupo | El anfitrión selecciona la lista de IA aprobada y se conserva la generación secuencial/Smart/manual. | La identidad de IA queda separada de las instantáneas de personas humanas. `{{user}}` usa la persona revisada del anfitrión, nunca la del último invitado que habló. |
| Horarios y autonomía de Conversation | Programador de servidor, lógica de candidatos/intenciones, esperas por enfriamiento y ocupación existentes; despacho mediante la misma reserva de sala. | Sin programador invitado. Salas detenidas/pausadas y Game no generan por temporizadores. Si no se observa una vista humana ni un par admitido durante 45 segundos, la autonomía se pausa. |
| Conversation `schedule_update`, `memory`, `react` | Manejadores de Engine existentes sujetos a la política de sala. | Cambios de horarios/memoria locales a la sala; las reacciones deben apuntar a este chat y no incluir imágenes personalizadas. Sin cambios globales de memoria de personaje o presencia. |
| Notas, recordatorios, tiradas, susurros y máscaras de Roleplay | Analizador de comandos y manejador del anfitrión existentes; los ID aprobados identifican destinatarios. | Las notas privadas siguen privadas. Un susurro aparece solo en la instantánea filtrada del destinatario; el anfitrión conserva la propiedad de los datos guardados. La verdad de una máscara nunca sale del anfitrión: las instantáneas de los invitados solo contienen su frase. Los agentes de la sala nunca leen susurros ni la verdad de una máscara, ya que todos los participantes ven lo que generan. |
| Escenas entre chats y recordatorios del navegador | Restringidos porque su flujo normal crea/abre chats privados vinculados o usa temporizadores locales del navegador. | Describe escenas en el historial compartido; usa horarios de Conversation coordinados por el anfitrión para mensajes autónomos. Ningún comando recibido crea chats privados ni recordatorios locales. |
| Lorebooks y recuerdos | Libros adjuntos o de la sala revisados por el anfitrión y recuerdos de conversación locales a la sala. | Solo contexto del prompt, no exportaciones de biblioteca. Se excluyen libros globales implícitos, chats privados vinculados y recuerdos globales de tarjetas. |
| Rastreadores, dados, estado, resúmenes y variables de Engine | Listas permitidas explícitas en el ejecutor real de herramientas/agentes, no solo en prompts del modelo. | Se pueden proyectar campos públicos seguros; se ocultan salida de agentes sin filtrar, razonamiento, prompts de depuración y campos privados del GM. Los efectos de Game dependen de la reserva de ronda. |
| Acciones, elecciones, pruebas, inventario y fichas de Game Mode | El anfitrión configura e inicia la partida con el mecanismo de generación habitual. Los efectos deterministas de fin de turno se guardan una sola vez. | El anfitrión puede enviar su acción desde la pantalla de juego o la sala. Los invitados ven sus estadísticas y su bolsa, las misiones públicas, los lugares descubiertos y las opciones visibles para ellos. Elegir un objeto, habilidad, destino o sugerencia rellena el borrador. El servidor sigue esperando a que cada jugador requerido envíe su acción o pase. |
| Edición del personaje del invitado | Un invitado con un lugar asignado puede cambiar el texto de su propia tarjeta fuera de combate, antes de enviar su acción o pasar. | El anfitrión comprueba la ronda, el propietario de la tarjeta y la versión que vio el invitado. El jugador también puede elegir campos de progresión y del conjunto de reglas. El anfitrión vuelve a calcular las opciones disponibles, valida la selección y comprueba la propiedad. El anfitrión controla la identidad del jugador y la XP obtenida. |
| Bolsa y equipo del invitado | El invitado puede cambiar el nombre de una pila o dividirla, equipar, vincular o cambiar piezas de equipo y dar objetos comunes a otro jugador. | El anfitrión comprueba el propietario de la bolsa y la versión del objeto, aplica las reglas y guarda un comprobante. Reintentar no transfiere otro objeto. Cada oferta de equipo tiene un solo destinatario, el único que puede aceptarla. El anfitrión comprueba la pila original y aplica el daño por contacto al destinatario. La oferta vence si cualquiera de los dos envía su turno. |
| **Use and submit turn** (Usar y enviar turno) | El jugador usa un objeto del conjunto de reglas que lleva en su bolsa. | El anfitrión guarda juntos el efecto, el objeto o la carga que se gastó y la jugada. El GM recibe el resultado cuando todos están listos. Los demás invitados ven la jugada sin los resultados privados. Aunque se quite al jugador o termine la sesión, la jugada que consumió el objeto o la carga se conserva en el chat. |
| Combate Classic, Tactical y con conjuntos de reglas | El anfitrión dirige el combate. En el combate activo de la sala, cada invitado controla al personaje vinculado a su lugar. | El invitado ve el tablero y los movimientos permitidos para su personaje. El anfitrión puede sustituir a un jugador desconectado. El servidor comprueba el combate, el turno y el propietario en cada comando. |
| Respuestas sugeridas y dados | En Conversation y Roleplay, los invitados pueden elegir una respuesta sugerida. El selector de dados funciona en los tres modos. | Ambos controles preparan texto que el jugador puede revisar antes de enviarlo. |
| Mapa del grupo y desafíos con límite de tiempo | La pantalla del jugador solo recibe los lugares descubiertos y los desafíos visibles para ese jugador. | Elegir un destino prepara un borrador. Los desafíos con límite de tiempo y los minijuegos del grupo solo envían los resultados que indica el jugador cuando este decide enviarlos. |
| Vistas previas de escenas | El anfitrión puede compartir una vista previa y decidir si los invitados pueden reemplazarla. Quien la envió o el anfitrión pueden quitarla. | El anfitrión guarda una vista previa en memoria. Contiene una imagen de 224 × 126, nueve fotogramas de 72 × 40 u 80.000 muestras de audio mono. El Engine receptor nunca abre un archivo de otro participante. |
| Herramientas personalizadas, Game Experiences e integraciones con dispositivos | El anfitrión identifica los conjuntos de reglas instalados y muestra las opciones compatibles. | Un invitado no puede ejecutar código de otro participante, acceder a comandos nativos, instalar paquetes mediante una invitación ni ocupar el lugar privado de otra persona en un juego de Conversation. |

Los mensajes de los jugadores llevan su nombre en el historial que recibe el modelo. El anfitrión vincula las fichas a los ID de los participantes durante la configuración. Si se generan dos fichas sin asignar con el mismo nombre de jugador, el reintento vuelve a crear las entradas ambiguas y conserva las fichas ya asignadas. El anfitrión aplica los cambios del inventario, del grupo y de los rastreadores durante el turno que reservó, aunque la pantalla de juego esté cerrada.

Los invitados de la versión 1 que admiten la vista ampliada envían `X-Marinara-Adventure: 1`. Si falta este encabezado, el anfitrión omite los datos ampliados de la aventura, las sugerencias, la escena, las ofertas de equipo, los controles de la bolsa y los nuevos campos de combate. Los invitados antiguos rechazan los campos desconocidos. El encabezado solo elige el formato de la respuesta. En ambos casos se comprueban la visibilidad y la propiedad de la misma manera.

<a id="recovery-and-limits"></a>

## Recuperación y límites

Cada participante autenticado tiene una secuencia de acciones monótona persistente y recibos de operaciones limitados. Un reintento devuelve el resultado anterior; una repetición sigue obsoleta después de salir su recibo de la caché de 128 entradas. Las instantáneas de persona de los mensajes nunca cambian cuando un jugador cambia de persona. Los nombres de personas humanas y de IA deben ser inequívocos para susurros y pruebas dirigidos.

Los nombres visibles y de persona son públicos, así que nunca demuestran quién ocupa un asiento. Un jugador que sale o queda inactivo solo recupera su asiento anterior cuando su Engine presenta la clave privada de reincorporación de ese asiento: el token de sesión de la admisión que lo sentó por primera vez, enviado de nuevo como credencial bearer de la nueva solicitud de unión. Sin ella, una solicitud con los mismos nombres recibe un conflicto de nombre y las sesiones del asiento quedan intactas. Ambos Engines guardan la clave solo en memoria. Tras reiniciar el Engine invitado, el anfitrión elimina el asiento anterior antes de que ese jugador pueda volver a usar la misma persona.

Los cambios de persona en Game se aplican en el límite de la siguiente ronda. Fichas existentes, estadísticas actuales, propiedad del inventario y claves de privacidad de rastreadores siguen la identidad estable del participante; los mensajes históricos conservan su atribución. Si un NPC toma el nombre solicitado antes de ese límite, sigue activa la persona anterior y el jugador ve un conflicto de nombre. Pases, expulsiones, pausas y reanudaciones del anfitrión dejan eventos localizados en el mismo historial.

Game guarda participantes requeridos, cada revisión de envío y una reserva de resolución única en los metadatos existentes del chat. Recoger envíos y guardar mensajes atribuidos usa la cola de metadatos y después la transacción de almacenamiento. El trabajo del proveedor ocurre fuera de ella. Stop cancela la señal de la operación de confianza. Las escrituras tardías de la sala deben coincidir con la reserva activa. Si se interrumpe un turno, el juego espera al anfitrión. Si el GM aún no escribió una respuesta, **Try the round again** (Reintentar la ronda) reutiliza las acciones enviadas. Si el GM respondió pero falló el guardado de cambios en los personajes, tanto **Try the round again** como **Resume session** (Reanudar la sesión) terminan de guardarlos sin volver a llamar al modelo. En los demás casos, **Resume session** inicia la ronda siguiente. Si falla la configuración, la partida queda en el vestíbulo hasta que el anfitrión la revise o la reinicie.

No hay límite fijo de participantes humanos o de IA. La versión 1 del protocolo limita cada acción a 16 KiB, salvo las solicitudes de vista previa de una escena, que admiten hasta 112 KiB. Las instantáneas admiten hasta 256 KiB y los 100 mensajes más recientes. Cada mensaje de texto puede tener hasta 8.000 caracteres. Colas de aprobación, sockets, solicitudes, consultas largas, sesiones, derivaciones de contraseñas y trabajo de generación tienen límites. Hay una consulta de par activa por sesión y una de conector por Engine invitado. No se acepta compresión ni redirecciones. Contraseñas/tokens nunca aparecen en URL ni instantáneas compartidas.

Las salas grandes dependen de recursos del anfitrión, capacidad de conexión y contexto del modelo. Nunca se eliminan participantes silenciosamente para ajustar una actualización. Si esta excede el presupuesto de transporte, el invitado conserva el último estado válido y puede salir; el anfitrión puede seguir administrando y reducir los datos para recuperar las consultas.

<a id="verification-record"></a>

## Registro de verificación

Las pruebas automáticas usan almacenamiento desechable, una CA local de prueba y proveedores simulados. No modifican certificados, datos ni conexiones de IA del usuario.

- `multiplayer-peer-security.regression.ts`: comprobaciones TLS de cadena/nombre/huella antes de revelar datos por HTTP; respuestas malformadas, excesivas o con redirección y cancelación.
- `multiplayer-peer-server-security.regression.ts`: rutas solo de sala, límites de cuerpo/cabeceras/salida/frecuencia/concurrencia y cierre inmediato del servidor.
- `multiplayer-seat-key-security.regression.ts`: los nombres copiados o una clave de reincorporación incorrecta nunca ocupan un asiento ni reciben sus susurros; quien tiene la clave vuelve al mismo asiento, y la clave nunca llega a otros participantes ni a los datos guardados del chat.
- `multiplayer-room.regression.ts`: dos Engines, admisión, propiedad, historial filtrado, revocación/repetición, generación secuencial y rondas/recuperación de Game con dos jugadores.
- `multiplayer-session-flows.regression.ts`: dos Engines por HTTPS con generación y runtimes Game reales, proveedor simulado y rondas completas de Conversation, Roleplay y Game.
- `multiplayer-generation-policy.regression.ts` y `generation-output.regression.ts`: restricciones del ejecutor, exclusión de bibliotecas privadas, identidades locales al prompt, bloqueo compartido y semántica de finalización.
- `multiplayer-autonomy-security.regression.ts`: reutilización del programador, reloj de actividad de sala, autoridad única y carreras de Stop.
- `multiplayer-game-runtime.regression.ts`: configuración/inicio/introducción de Game, efectos deterministas, escrituras obsoletas y configuración interrumpida.
- `multiplayer-game-persona.regression.ts` y `multiplayer-game-projection.regression.ts`: migración de propiedad de persona, recuperación de colisiones, filtrado por audiencia y rastreadores públicos limitados.
- `e2e/multiplayer-guest-isolation.e2e.ts`: bundle invitado de producción con texto hostil e intentos de acceso local/de red/nativo en Chromium de escritorio, Chromium móvil y WebKit móvil.
- Casos de navegador específicos cubren advertencias de admisión, Players, vestíbulo de Game, diseños táctiles, claro/oscuro y borradores/reintentos.

Antes de fusionar, repite `pnpm check`, las regresiones Node pertinentes, `pnpm regression:prompt`, `pnpm smoke:ui` y la matriz de navegador específica contra el candidato final. Registra resultados reales y revisión en el PR, completa CodeRabbit y una revisión de seguridad específica, y verifica dispositivos físicos compatibles. Emular un navegador no prueba un iPhone/iPad físico en pantalla de inicio ni Android real. El contenedor nativo Android sigue desactivado como invitado. Las pruebas físicas están pendientes hasta registrarse; no deduzcas compatibilidad de una configuración de viewport.

El invitado se compila como IIFE clásica porque cargar módulos ES desde un origen opaco exigiría relajar CORS. El inicio de producción y desarrollo compila los recursos locales fijos del invitado; tras editar su código con el servidor de desarrollo abierto, ejecuta `node packages/client/scripts/build-multiplayer-guest.mjs` y recarga la vista. La comprobación de integridad del lanzador incluye ambos recursos aislados.

Seguimiento de traducción: [#6854](https://github.com/Pasta-Devs/Marinara-Engine/issues/6854).
