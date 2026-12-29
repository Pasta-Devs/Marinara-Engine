# Multijugador

Comparte una sesión nueva de Conversation, Roleplay o Game mode con amigos. Cada participante ejecuta su propio Marinara. Solo el anfitrión necesita una cuenta de IA para las respuestas. Puedes usar un chat existente para la configuración, pero sus mensajes, notas y memorias siguen siendo privados.

> **Advertencia:** Juega solo con gente en la que confíes. El anfitrión puede ver tu dirección de red, conservar lo que compartes y enviarlo a sus servicios de IA. Nunca compartas datos de inicio de sesión, API keys (claves de API) ni información personal, ni instales archivos, extensiones o clientes que te proporcione un anfitrión.

## Activar el multijugador

1. Establece `MULTIPLAYER_ENABLED=true` en el archivo `.env` del Marinara de cada jugador. Solo funciona el valor exacto `true`. Para encontrar el archivo, consulta [Editar el archivo .env](../CONFIGURATION.md#edit-the-env-file).
2. Reinicia cada Marinara.
3. Abre **Settings → Advanced → Multiplayer** (Configuración → Avanzado → Multijugador). Lee la advertencia y selecciona **Enable multiplayer** (Activar el multijugador).

El multijugador está desactivado de forma predeterminada. Estos pasos habilitan los controles. Nadie se conecta hasta que alojes una sala o te unas a una.

<a id="prepare-the-hosts-https-address"></a>

## Preparar la dirección HTTPS del anfitrión

Elige un nombre al que puedan acceder los Engines de tus invitados y un puerto independiente para la sala, como `7861`. Permite que tus jugadores accedan a ese puerto a través del firewall. Mantén privado el puerto normal de Marinara. Marinara no reenvía puertos por ti.

El anfitrión necesita un certificado para ese nombre emitido por una autoridad en la que confíen los Engines de los invitados. Si tus valores existentes de `SSL_CERT` y `SSL_KEY` ya cumplen ambos requisitos y `MULTIPLAYER_SSL_CERT` y `MULTIPLAYER_SSL_KEY` están vacíos, pasa a [Alojar una sala](#host-a-room).

Por ejemplo, si usas Tailscale, conecta todas las computadoras que ejecutan Marinara a la misma red privada de Tailscale. Activa MagicDNS y HTTPS en los [ajustes DNS de Tailscale](https://tailscale.com/docs/how-to/set-up-https-certificates). Emitir un certificado coloca el nombre completo del dispositivo anfitrión en un registro público.

1. Abre una terminal en una carpeta privada del anfitrión. Reemplaza `host.example.ts.net` por el nombre completo de Tailscale del anfitrión y ejecuta el [comando de certificado](https://tailscale.com/docs/reference/tailscale-cli#cert).

   ```bash
   tailscale cert --cert-file=room.crt --key-file=room.key host.example.ts.net
   ```

2. Establece ambas rutas en el archivo `.env` del anfitrión. Reemplaza los ejemplos por las rutas completas de tus archivos. Mantén la clave privada en el anfitrión.

   ```text
   MULTIPLAYER_SSL_CERT=/path/to/room.crt
   MULTIPLAYER_SSL_KEY=/path/to/room.key
   ```

3. Reinicia el Marinara del anfitrión. Usa el mismo nombre completo en la dirección de la sala, por ejemplo `https://host.example.ts.net:7861`.

Estos dos ajustes se aplican solo a la sala. Cuando ambos están vacíos, la sala usa `SSL_CERT` y `SSL_KEY`. Configurar solo uno de ellos impide alojar. Renueva el certificado antes de que caduque. Reinicia Marinara y envía una nueva invitación cuando cambie el certificado.

<a id="host-a-room"></a>

## Alojar una sala

1. Selecciona **Create shared session** (Crear sesión compartida) o **Play together** (Jugar juntos). Revisa la configuración, tu nombre visible y el texto de la persona que compartes.
2. Introduce **Your multiplayer HTTPS address** (Tu dirección HTTPS del multijugador) y una contraseña independiente para la sala. Usa al menos 12 caracteres. Los espacios al principio y al final no cuentan.
3. Selecciona **Start hosting** (Empezar a alojar). Esto abre el puerto de la sala.
4. Abre **Players** (Jugadores) y selecciona **Copy invite code** (Copiar el código de invitación). Envía el código a tus invitados. Envía la contraseña por separado.
5. Comprueba cada solicitud en **Players**. Revisa el personaje del jugador y selecciona **Approve** (Aprobar) para compartir el historial de la sala.

Las invitaciones caducan a los 30 minutos. **Replace invitation** (Reemplazar la invitación) y **Revoke invitation** (Revocar la invitación) impiden que nuevos invitados usen el código anterior. Para desconectar a un invitado admitido, selecciona **Remove player** (Quitar jugador). Una sesión de invitado dura hasta 12 horas.

## Unirse a una sala

1. Abre **Join session** (Unirse a la sesión) en tu propio Marinara. Pega el código en **Invite code** (Código de invitación) y selecciona **Review invitation** (Revisar la invitación).
2. Comprueba el nombre de la sala. Compara **Host fingerprint** (Huella digital del anfitrión) con el anfitrión por un canal de confianza. Marinara comprueba la cadena de certificados, el nombre de host y la huella digital antes de enviar tu contraseña.
3. Introduce la contraseña de la sala y revisa el nombre visible y el texto de la persona que compartes.
4. Selecciona **Request to join** (Solicitar unirse). La sala se abre cuando el anfitrión te aprueba.

Si la invitación falla, comprueba la [dirección y el certificado de la sala](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems). El APK para Termux no puede unirse como invitado, y Marinara en el propio teléfono no tiene multijugador.

<a id="play-game-mode-as-a-party"></a>

## Jugar Game mode en grupo

1. Como anfitrión, revisa el grupo en **Players** y selecciona **Start game** (Empezar la partida). Los acompañantes de IA son opcionales.
2. Como invitado, abre **Game status** (Estado de la partida) para consultar tu personaje, tu bolsa, las misiones del grupo y los lugares descubiertos. Selecciona un objeto, una habilidad, un destino o una acción sugerida para añadirlo a tu borrador. **Roll dice** (Tirar dados) inicia una tirada editable en un borrador vacío.
3. Antes de enviar, abre **Character** (Personaje) para editar tu **Character sheet** (Ficha de personaje) o gestionar **Your bag** (Tu bolsa). Consulta [Gestionar tu personaje](#manage-your-character).
4. Elige **Submit action** (Enviar acción) o **Pass** (Pasar). El anfitrión también puede jugar desde **Game screen** (Pantalla de Game). Usa **Edit action** (Editar acción) para cambiar tu movimiento mientras el grupo sigue decidiendo.

El Game Master resuelve la ronda cuando todos están listos. Los nuevos jugadores y los cambios de persona se aplican en la siguiente ronda. Si alguien se desconecta, el anfitrión puede esperar, elegir **Record pass** (Registrar pase) para ese jugador o elegir **Remove player**.

El anfitrión controla las respuestas automáticas, **Pause session** (Pausar la sesión) y **Resume session** (Reanudar la sesión). El límite predeterminado es de 100 turnos de generación por sesión alojada. Un turno grupal o la configuración de una partida puede hacer varias llamadas al modelo.

Si una ronda se detiene a mitad de camino, la partida espera al anfitrión. **Try the round again** (Reintentar la ronda) reutiliza las acciones enviadas cuando el Game Master aún no ha respondido. De lo contrario, **Resume session** inicia la siguiente ronda.

Elige **Leave** (Salir) para desconectarte como invitado o **Stop hosting** (Dejar de alojar) para terminar la sala para todos. Desactivar el multijugador o reiniciar tu Engine termina su conexión activa. Marinara nunca se vuelve a conectar automáticamente después de un reinicio.

<a id="manage-your-character"></a>

### Gestionar tu personaje

Como invitado, puedes hacer cambios entre turnos mientras el grupo decide qué hacer. Después de enviar tu acción o pasar, espera a la siguiente ronda. Durante una pelea, usa los controles de combate.

- En **Character sheet**, cambia tu descripción, clase, habilidades, fortalezas o debilidades. Selecciona **Save sheet** (Guardar ficha). Esto cambia el personaje en esta partida.
- En **Character progression** (Progresión del personaje), selecciona un campo y un valor, y luego selecciona **Apply change** (Aplicar cambio). Tus opciones dependen del conjunto de reglas y del nivel de tu personaje.
- En **Your bag**, elige un objeto. Puedes cambiarle el nombre o dividir una pila. Para compartir un objeto común, establece **Quantity** (Cantidad), elige un jugador y selecciona **Give** (Dar). Para dar equipo, quítatelo y desvincúlalo primero. Elige un jugador y selecciona **Offer** (Ofrecer).
- Cuando alguien te ofrezca equipo, selecciona **Accept gear** (Aceptar equipo) o **Decline** (Rechazar). Un objeto que parece inofensivo puede causar daño cuando lo aceptas. La oferta caduca cuando cualquiera de los dos envía su acción o pasa.
- Las reglas de la partida deciden qué objetos puedes equipar, vincular o activar. Estos cambios dejan tu turno abierto.
- **Use and submit turn** (Usar y enviar turno) consume el objeto o una carga de inmediato e informa al Game Master de lo ocurrido. No puedes editar este movimiento después. Para describir primero un movimiento, elige el objeto en **Game status**.

### Moverse y combatir juntos

- En **Game status**, abre el **Party map** (Mapa del grupo) y elige un lugar descubierto. Esto añade una propuesta de viaje a tu borrador. El Game Master decide adónde va el grupo cuando termina la ronda.
- En una pelea, espera el turno de tu personaje. Selecciona una acción y sigue las indicaciones para elegir un objetivo o una casilla. Si pierdes la conexión, el anfitrión puede tomar el control. Cuando te unas de nuevo, comprueba de quién es el turno antes de actuar.
- Abre **Party minigames** (Minijuegos del grupo) para jugar **Match the runes** (Emparejar las runas) o **Pick the lock** (Forzar la cerradura). Todos reciben el mismo desafío para esa ronda. Para un **Quick-time event** (Evento de reacción rápida), inicia el temporizador cuando estés listo. Selecciona **Submit result as my action** (Enviar el resultado como mi acción) para enviar tu resultado al Game Master. Esto usa tu turno.

<a id="share-a-scene"></a>

## Compartir una escena

1. Abre **Shared scene** (Escena compartida) en la sala. Para permitir que los jugadores compartan vistas previas, el anfitrión selecciona **Allow guests to replace the shared scene** (Permitir que los invitados reemplacen la escena compartida).
2. Elige un archivo de imagen o audio de hasta 24 MB. El anfitrión también puede elegir un video. Comprueba la vista previa antes de compartir. El audio dura hasta 5 segundos y un bucle de video sin sonido abarca los primeros 3 segundos.
3. Selecciona **Share with everyone** (Compartir con todos). Cualquier participante de la sala, incluidos los jugadores que se unan después, puede abrir la vista previa. Selecciona **Play** (Reproducir) para escuchar el audio o iniciar un bucle.
4. Para quitar la vista previa, quien la envió o el anfitrión selecciona **Clear for everyone** (Borrar para todos).

El archivo original permanece en tu dispositivo. El Engine del anfitrión conserva una vista previa hasta que alguien la reemplaza, la borra o deja de alojar. Marinara no incluye las vistas previas en el historial del chat ni en las solicitudes a la IA.

<a id="what-works-in-a-shared-room"></a>

## Qué funciona en una sala compartida

Todo se ejecuta en el Engine del anfitrión. Un invitado nunca ejecuta un comando ni código en su propio Engine para la sala, y si la sala no permite un comando, este no se ejecuta y el cuadro de mensaje explica por qué.

| Función | En una sala compartida |
| --- | --- |
| Mensajes y `/send` | Todos los jugadores pueden publicar. `/send` publica sin una respuesta automática. En Game mode, las publicaciones pasan a formar parte de la ronda. |
| `/roll`, `/r`, `/dice` | Todos los jugadores pueden tirar dados. El resultado aparece con su nombre. En Game mode, una tirada cuenta como la acción de ese jugador para la ronda. |
| Generar y `/trigger` | Todos los jugadores pueden pedir una respuesta en Conversation y Roleplay. Game mode no tiene una activación independiente: la ronda se resuelve cuando todos están listos. |
| Otros comandos con barra | No están disponibles. |
| Chats grupales | El anfitrión elige los personajes de IA. `{{user}}` significa la persona del anfitrión, no el último invitado que habló. |
| Horarios de Conversation | Solo los ejecuta el anfitrión. Se pausan cuando no se ha visto a ningún jugador durante 45 segundos, y nunca se ejecutan en Game mode. |
| Memorias, cambios de horario, reacciones | Se quedan en el chat de esta sala. Nunca cambian las memorias de un personaje en otros chats. |
| Notas, susurros y máscaras de Roleplay | Las notas privadas siguen siendo privadas. Un susurro solo se muestra al jugador al que va dirigido, pero el anfitrión lo almacena de todos modos. Los invitados solo ven la frase de una máscara, nunca su verdad. Los agentes nunca leen los susurros ni la verdad que hay tras una máscara. |
| Escenas entre chats y recordatorios del navegador | No están disponibles. Describe una escena en el chat o usa los horarios de Conversation. |
| Lorebooks | Solo los libros que el anfitrión adjuntó a la sala. Se omiten los lorebooks globales y las memorias de otros chats. |
| Trackers, resúmenes y estado de Game | Los jugadores solo ven las partes públicas. El razonamiento oculto, los prompts de depuración y las notas privadas del Game Master se quedan con el anfitrión. |
| Acciones, fichas y bolsas de Game | Cada invitado ve sus propias estadísticas y su bolsa, las misiones públicas y los lugares descubiertos. Consulta [Jugar Game mode en grupo](#play-game-mode-as-a-party). |
| Combate | El anfitrión ejecuta la pelea. Cada invitado dirige a su propio personaje y solo puede actuar en su turno. |
| Respuestas sugeridas y dados | Seleccionar una respuesta sugerida (Conversation y Roleplay) o usar el selector de dados (todos los modos) completa tu borrador para que lo revises antes de enviarlo. |
| Herramientas personalizadas, extensiones y dispositivos | Un invitado no puede ejecutar el código de otro jugador, usar funciones del dispositivo como la respuesta háptica ni instalar paquetes mediante una invitación. |

Cada mensaje de texto puede contener hasta 8.000 caracteres. No hay un límite fijo de cuántas personas o personajes de IA pueden unirse, pero una sala grande depende de la computadora y la red del anfitrión y de la ventana de contexto del modelo.

## Guías relacionadas

- [Descripción general de los ajustes](settings-overview.md#the-advanced-tab)
- [Referencia de configuración del servidor](../CONFIGURATION.md#optional-multiplayer)
- [Servir por HTTPS](../REMOTE_ACCESS.md#serving-over-https)
- [Solución de problemas: problemas de conexión o de turnos en multijugador](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)
