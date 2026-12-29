# IA de combate de Game mode

Cómo decide Engine qué hacen los oponentes y los compañeros controlados por IA en las peleas de Classic, Tactical y los conjuntos de reglas, y cómo controla el Game Master a los jefes. El código está en `packages/shared/src/features/combat-ai.ts`, `combat-minds.ts`, `marinara-ai.ts` (peleas con clases MRPG), `tactical-combat/ai.ts` y `tactical-combat/profile-ai.ts`, con la parte del servidor en `packages/server/src/services/game/combat-director.service.ts`, `marinara-director.service.ts`, `combat-ai.service.ts`, `combat-boss.service.ts` y `ruleset-combat-director.service.ts`. Para saber dónde encaja el combate en Game mode en su conjunto, consulta [Arquitectura de Game mode](game-mode-architecture.md).

Los números de las secciones de implementación ([Límite actual de IA ordinaria](#current-ordinary-ai-implementation-boundary) y las vinculadas a constantes con nombre) corresponden al ajuste actual de Engine. Los números marcados como ejemplo, propuestos, provisionales u objetivos de diseño no corresponden a ese ajuste, y ninguno constituye una afirmación de equilibrio probada en partidas. La invocación en el combate propio de Marinara en Classic y Tactical sigue siendo una propuesta ([Extensión Summoning](#summoning-design-extension)); las peleas de los conjuntos de reglas invocan mediante sus propias reglas de `summons`.

## Separa capacidad, temperamento y control

Cada enemigo necesita respuestas distintas:

| Dimensión           | Significado                                          | Ejemplo                                                                |
| ------------------- | ------------------------------------------------ | ---------------------------------------------------------------------- |
| Mente   | Cuánto piensa en una pelea                      | Un lobo pelea por instinto, un zombi no piensa                                                  |
| Rol                | Para qué sirve su conjunto real de capacidades           | Supporter tiene curación/mejoras usables                            |
| Temperamento         | Qué valora al elegir opciones legales | Cautious valora evitar peligro                                  |
| Competencia         | Consistencia al ejecutar hábitos          | Un Reckless Bruiser veterano sigue arriesgando, pero desperdicia menos acciones |
| Controlador          | Quién elige                           | Motor para ordinarios; GM para jefes explícitos                    |
| Objetivo del encuentro | Qué intenta el bando               | Derrotar al grupo ahora; proteger/escapar/capturar después                         |

Usa inicialmente un adjetivo principal. No añadas combinaciones arbitrarias, editor de vectores de personalidad, dependencias de árboles de conducta ni un marco general de planificación. Basta una tabla pequeña de perfiles sobre candidatos legales compartidos.

### Roles basados en capacidades

Conserva las clases tácticas como presets (ajustes guardados) de geometría/estadísticas. Un mapeo pequeño puede afinarlas si sus capacidades lo justifican:

| Rol           | Evidencia                                | Trabajo habitual                                          | Adjetivos probables                    |
| ------------- | -------------------------------------------------- | ---------------------------------------------------- | ------------------------------------ |
| Bruiser       | Ataques cercanos fuertes                         | Acercarse e intercambiar daño                               | Reckless, Disciplined, Opportunistic |
| Bulwark       | Capacidades resistentes cuerpo a cuerpo                                  | Mantener posición útil cerca de aliados vulnerables        | Protective, Patient, Disciplined    |
| Skirmisher    | Movilidad y daño cercano útil            | Elegir enfrentamientos favorables                           | Opportunistic, Cautious, Coordinated    |
| Marksman      | Ataques sostenidos a distancia, quizá alcance mínimo | Mantener distancia de tiro útil                    | Patient, Cautious, Coordinated |
| Spellcaster   | Magia ofensiva usable y su reserva       | Presión a distancia sin desperdiciar habilidades limitadas | Methodical, Cautious, Disciplined |
| Controller    | Debilitaciones/control usables                     | Debilitar amenazas relevantes                             | Methodical, Coordinated, Disciplined |
| Supporter     | Curación/mejoras usables                            | Mantener eficacia del grupo                             | Supportive, Protective, Coordinated |
| Solo          | Un jefe; acciones distintivas o resistencia legendaria | Enfrentarse solo a todo un bando | Methodical, Disciplined, Opportunistic |

Son tendencias previas, no prohibiciones. Deben ser posibles Cowardly Fighter o Reckless Spellcaster. Un Cleric blindado con combate cercano puede ser Bulwark; un sanador puede preferir retaguardia. No derives temperamento solo del estereotipo de clase. Agotar MP temporalmente cambia acciones legales, no rol/adjetivo guardados. No asignes Supportive a quien nunca tuvo apoyo.

## Catálogo de adjetivos

### Los ocho iniciales

| Adjetivo         | Objetivo preferido                                                             | Posición y riesgo                                                                                    | Habilidades/recursos                                                                                      | Qué puede aprender el jugador                                   |
| ----------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| **Mindless**      | Miembro vivo alcanzable más cercano según [Mindless: contrato exacto de persecución](#mindless-an-exact-pursuit-contract)               | Ruta espacial legal más corta; ignora utilidad del terreno, exposición y formación                           | Ataque simple legal al objetivo; sin priorizar curaciones, fuego concentrado ni recursos                   | Atráelo con cercanía, terreno y pasos estrechos             |
| **Reckless**      | Daño inmediato y presión alcanzable; no siempre el más débil | Se acerca agresivamente; tolera contraataques y exposición                                  | Gasta ataques fuertes disponibles; rara vez se detiene a defender                                             | Castiga su avance excesivo y provoca intercambios desfavorables            |
| **Cautious**      | Amenazas alcanzables limitando daño recibido                          | Destinos seguros, alcance útil, terreno defensivo                                            | Conserva recursos escasos si el básico sirve casi igual; cura/defiende si hace falta                | Presiona el espacio seguro y su reticencia a comprometerse   |
| **Opportunistic** | Heridos, expuestos o debilitados; remates fiables   | Acepta cierto riesgo por una apertura concreta                                                                | Valora habilidades que crean o explotan la apertura                                                      | Protege vulnerables y niega remates fáciles   |
| **Protective**    | Amenazas a un aliado vulnerable designado o grupo cercano          | Distancia de apoyo; bloqueo posicional legal útil                                    | Defensa/apoyo para preservar al protegido; ataca si proteger no urge              | Separa al grupo o entra desde varias direcciones   |
| **Supportive**    | Salud aliada y mejoras útiles antes de daño propio                           | Se mueve al alcance legal sin exposición innecesaria                                        | Cura HP faltante significativo; evita sobrecurar y mejoras duplicadas; ataca si apoyar aporta poco | Presiona al apoyo o sepáralo de sus beneficiarios |
| **Disciplined**   | Objetivos eficaces para el rol y remates sensatos                      | Equilibra daño, seguridad, posición y recursos; compromiso moderado                            | Fundamentos fiables sin especializarse en extremos                                               | Interrumpe su rol y fuerza elecciones malas              |
| **Cowardly**      | Objetivos seguros sin represalias                       | Se preserva más al estar herido o superado localmente; retrocede hacia aliados seguros | Se cura/defiende antes y evita compromisos costosos                                                | Corta retirada segura y mantén presión a distancia    |

Protective no redirige daño, provoca, intercepta ni obtiene reacciones por magia. La ocupación actual permite bloquear posiciones; mayor protección exige habilidades reales. Cowardly puede retroceder/defender, pero `flee` de Tactical termina toda la batalla. **Nunca uses la huida global como escape de un enemigo.** Un oponente individual solo abandona una pelea mediante la moral ("Moral en Classic y Tactical", en [Protecciones prácticas](#practical-guardrails)) o una huida del conjunto de reglas.

Cautious y Cowardly deben divergir: un Cautious Marksman sano toma buena posición; uno Cowardly herido puede renunciar al tiro para sobrevivir. Protective protege una persona/posición; Supportive maximiza acciones de apoyo útiles.

### Ampliación solo con conducta distinta y pruebas

| Adjetivo   | Conducta distintiva                                                                                         | Requisito de publicación                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Vengeful    | Sigue al último agresor o asesino observado de un aliado aunque otro objetivo sea algo mejor | Memoria pequeña persistida; cambio legal si el objetivo no está disponible      |
| Predatory   | Acecha objetivos aislados y entra cuando hay apertura                                              | Métrica de aislamiento; nunca anula la regla Mindless           |
| Deceptive   | Usa fintas, señuelos u ocultación reales                                              | Mecánicas de engaño/percepción; la narración sola no crea efectos     |

Evita sinónimos con idéntica puntuación. Reserva Strategic para planificación acotada real, no para "mejor en todo". Valentía e inteligencia no son extremos opuestos obligatorios.

<a id="assigning-profiles-role-experience-personality-then-seeded-variety"></a>

## Asignación: rol, experiencia, personalidad y variedad con semilla

### Prioridad

1. Determina primero su mente: lo que dicen los datos de la criatura, o el `aiHints.mind` de la historia cuando los datos no dicen nada o la historia le da menos capacidad de pensar. Una mente `mindless` fuerza Mindless, sin importar nivel, personalidad, dificultad o condición de jefe. Sin ninguna de las dos, una bestia pelea por `instinct` y todo lo demás es `tactical`. Se rechaza un perfil guardado en el que solo la mente o solo el adjetivo sea mindless; no reescribas silenciosamente una elección guardada.
2. Conserva un perfil válido resuelto al reanudar. Conserva el temperamento de un NPC recurrente conocido si hay identidad estable.
3. Respeta perfiles creados para otras criaturas compatibles con capacidades. Una indicación que el motor no conoce se omite, y los datos ausentes usan valores predeterminados.
4. Resuelve el rol a partir de capacidades reales, salvo que el `behavior.role` de una criatura de conjunto de reglas lo indique.
5. Calcula competencia, tendencias de rol y ajustes de personalidad acotados.
6. Sortea un perfil ponderado con semilla y guarda resultado y versión de política.

Mindless queda fuera del sorteo; solo lo da una mente `mindless` o una indicación explícita Mindless. Para enemigos antiguos sin categoría usa `unknown`; un nombre con "beast" no es una declaración taxonómica.

### Competencia no es HP, dificultad ni valor moral

Lo decide la indicación del encuentro (`aiHints.proficiency`); si falta, se usa el nivel. El nivel actual derivado de HP es una alternativa débil, no una medida autorizada de inteligencia.

Novice, trained, veteran y master corresponden a la competencia `c = 0, 1/3, 2/3, 1`. La alternativa por nivel del motor es nivel 1–2 novice, 3–7 trained, 8–14 veteran, 15+ master, y una mente `genius` nunca es menos que veteran. Es una curva ajustable de diseño, no una regla de mesa. No equipares challenge rating 5e a nivel de personaje ni impongas una sola escala a juegos tipo V20.

La experiencia influye **tanto** en la probabilidad inicial de temperamento adecuado como en su ejecución consistente. La IA local ordinaria no descubre habilidades ocultas ni órdenes en cola. Los jefes GM tienen conocimiento más amplio según [Jefes GM, acciones legendarias y reacciones](#gm-bosses-legendary-actions-and-reactions); ninguno ve tiradas futuras o elecciones sin confirmar. La supervivencia del veterano es un sesgo útil para construir mundo, no una ley de que todos los magos veteranos sean cautelosos.

### Modelo concreto de ponderación

El sorteo usa una tabla pequeña de roles y adjetivos y una fórmula acotada:

```text
w[a] = 1 + (2 + 4*c if the role favors a) + (8 if the story names a)
P[a] = w[a] / sum(w)
```

La tabla de roles de arriba indica los adjetivos que favorece cada rol. Los temperamentos que solo se asignan por su nombre entran en el sorteo únicamente cuando la indicación los nombra, Supportive solo con capacidades de apoyo, y una mente `instinct` sortea solo entre Reckless, Cautious, Opportunistic, Protective, Cowardly y Coordinated. Una personalidad temeraria conocida aumenta el peso de Reckless incluso con gran competencia. No vuelvas a sortear el adjetivo de un NPC con nombre al cambiar de nivel.

### Extraer personalidad sin llamar al modelo en cada turno ordinario

La generación de encuentros existente convierte la personalidad conocida de personajes y NPC en indicaciones de enumeración cerrada (`aiHints`: `proficiency`, `temperament`, `mind`, `named`, `morale`, `leader` y `shifts`). El motor las convierte a pesos. No pidas probabilidades arbitrarias ni código ejecutable.

Usa personalidad realmente conocida. "Un mago con cicatrices" no demuestra cautela. Importa la negación: "no es cobarde" no debe aumentar Cowardly. Prueba descripciones multilingües y contradictorias. Si falta la extracción o es inválida/no admitida, no ajustes personalidad: bastan rol, competencia y RNG. Coincidir palabras clave no equivale a entender significado.

Guarda indicaciones/procedencia aceptadas para explicar la asignación, no transcripciones de razonamiento. La identidad NPC estable debe venir de referencias de entidad, no solo nombres visibles. Monstruos anónimos repetidos pueden recibir nuevos perfiles por encuentro; personajes recurrentes requieren perfiles ligados a identidad antes de prometer consistencia entre sesiones.

### Límites de aleatoriedad

- Deriva la semilla de asignación de la semilla del encuentro, ID estable del enemigo y versión. Separa su dominio del terreno y las tiradas.
- No consumas RNG de combate al enumerar/puntuar candidatos o mostrar previsiones.
- Guarda el perfil resuelto. Recarga, reintento, importación, punto de control y reinicio de la misma batalla no deben sortear otro temperamento.
- Encuentros/semillas nuevos pueden variar composición y perfiles. Un sorteo explícito debe crear una revisión, no alterar secretamente la lucha actual.
- Las unidades de Tactical sin perfil guardado comparten un cursor con semilla para decisiones y resultados. Cambiarlo exige versión de comportamiento: conserva políticas antiguas en curso o aporta migración explícita probada.
- El resolutor sin semilla de Classic requiere otro adaptador RNG/persistencia antes de prometer repetición exacta. Las peleas con clases MRPG tiran dados con semilla.
- El ruido aleatorio que se añade a cada puntuación se escala según cuánto puede ganar la unidad en su turno. El ruido alcanza su intensidad máxima cuando el mejor candidato gana aproximadamente un tercio de un enemigo. Contra un grupo demasiado resistente para que un solo ataque le haga mucho daño, cada ataque vale solo una pequeña proporción de un enemigo, así que una cantidad fija de ruido decidiría entre un Multiattack completo y dos dagas lanzadas con desventaja. La bonificación de una unidad Methodical por seguir con su último objetivo se reduce de la misma manera, y se reduce aún más cuando atacar a ese objetivo gana menos que la mejor opción.
- Un ataque que gana claramente menos que el mejor candidato (menos de 97 centésimas de él) y que ya puntúa por debajo no recibe ningún ruido. Como resultado, un novato nunca elige dos dagas que valen 93 centésimas de un Multiattack en lugar del Multiattack.
- La preferencia de objetivo de una unidad (el enfoque de su mente, como el objetivo más peligroso o el más débil) solo desempata entre ataques que causan un daño similar. Un ataque que causa menos de 97 centésimas del daño del ataque más fuerte de la unidad no recibe la bonificación de enfoque.
- En las peleas de conjunto de reglas, la IA estima el peligro en una posición donde la unidad planea quedarse a pelear. Un oponente que puede caminar hasta allí y atacar a la unidad cuenta como casi tan peligroso como uno adyacente (una décima menos al extremo del desplazamiento de ese oponente). Como resultado, alejarse seis casillas de un caballero para lanzar desde larga distancia nunca parece más seguro que acercarse al caballero. Una huida sigue considerando mucho más seguro el extremo del desplazamiento de un oponente, y nunca se mete en un hueco donde habría que apretarse si la criatura puede situarse en algún lugar sin apretarse.
- Un guardaespaldas que está fuera de su límite no realiza un movimiento de caminar y atacar que termine fuera del límite, aunque termine más cerca que su posición actual. En su lugar, camina de regreso.
- Si el objetivo de un Multiattack cae a mitad de la acción, cada ataque restante pasa al otro oponente más cercano al que pueda llegar. Si no puede llegar a ninguno, el ataque no se realiza. Un Multiattack dirigido a un objetivo que ya está caído se ejecuta tal como se eligió, y una criatura Cruel sigue atacando a los enemigos caídos.
- El registro de la pelea informa de qué activó una prueba de moral (antes de la tirada), un cambio de temperamento y su activador, a quién arrastró el desplazamiento de una criatura, una criatura Territorial que permanece en su terreno y una rendición del grupo. Una criatura que se rinde permanece en el tablero donde se rindió.
- En las peleas de conjunto de reglas, la puntuación de daño de un ataque es su daño esperado comparado con la salud media del bando del objetivo, sea cual sea el miembro al que golpee. Por lo tanto, la mayor salud de un caballero no hace que un Multiattack contra el caballero valga menos que el mismo daño contra el mago. Un ataque que haría caer a su objetivo se puntúa según la salud del propio objetivo, pero esa salud nunca se cuenta como menor que tres cuartos de la media.

<a id="mindless-an-exact-pursuit-contract"></a>

## Mindless: contrato exacto de persecución

Esta regla se aplica a una criatura con una mente `mindless` (un zombi, un gólem, un cieno) en el combate Tactical propio de Marinara sin clases MRPG. En una pelea de conjunto de reglas, una criatura así sigue atacando a su primer objetivo mientras este siga en pie y, si no, va a por el más cercano. Con clases MRPG, hace un ataque básico contra el primer oponente que puede elegir como objetivo.

### Objetivo y ruta

1. Considera miembros vivos del grupo y posiciones legales desde donde el ataque simple designado puede alcanzar a cada uno. La casilla ocupada del objetivo no es destino legal.
2. Para caminar, busca rutas legales mínimas en **pasos de cuadrícula**, sin recargo de terreno al clasificarlas. Muros, agua y montañas siguen bloqueando al caminante normal. Se pueden atravesar aliados según reglas actuales; nunca terminar en posición ocupada.
3. Prefiere quien requiera menos pasos hasta posición legal de ataque. En empate, cercanía espacial, después ID estable y orden de coordenadas. No desempates por HP, defensa, evasión, clase o daño previsto.
4. Sigue la ruta hasta donde permita el presupuesto real de esta activación. El bosque sigue costando dos puntos. Elige la parada legal libre más lejana sobre esa ruta, no un desvío barato con ventaja táctica.
5. Si queda en alcance legal, usa el ataque simple contra ese objetivo; si no, espera tras moverse. El básico es predeterminado; al crear puede designarse un ataque innato característico validado. No busques la habilidad de mayor daño ni cambies objetivo para agrupar AoE.
6. Recalcula en la próxima activación con la cuadrícula actual. Si se bloquea la ruta, busca otro objetivo alcanzable. Sin ninguno, espera: nada de atajos ilegales o bucles infinitos.

Se busca un perseguidor deliberadamente simple, no una falla de rutas. Una pared en U puede exigir alejarse temporalmente por Manhattan. Buscar toda la cuadrícula debe encontrar el rodeo.

**Ejemplo:** A requiere tres pasos legales de bosque; B cinco de llanura. Mindless elige A aunque cueste más movimiento. Recibe normalmente defensa/evasión del bosque si termina allí y paga su costo. Cautious puede preferir el bosque defensivo deliberadamente; Mindless obtiene la misma ventaja de forma incidental.

Vuelo y teletransporte usan sus contratos reales. Volar cruza suelo bloqueado y ocupaciones, y permite suspenderse sobre terreno normalmente intransitable; teletransporte cruza obstáculos intermedios pero exige aterrizaje legal. Ninguno termina en casilla ocupada. Su métrica actual es Manhattan, no "un salto a cualquier lugar". La persecución con varios turnos de teletransporte necesita una ruta de aterrizajes legales alcanzables; no elijas un objetivo aparentemente cercano tras un hueco mayor que todos los saltos posibles. Defensa/evasión del terreno siguen aplicándose a todos los modos.

No implementes permisos paralelos sutilmente distintos solo para Mindless. Extrae/reutiliza predicados de movimiento. La preferencia puede ignorar costo; la ejecución mantiene legalidad y costos normales.

### Exclusiones duras y prioridad de jefe

Mindless no elige por HP, optimiza remates, busca cobertura, coordina fuego, cura aliados, huye por miedo ni cambia a una clase más valiosa. Dificultad y competencia no pueden recuperar esas conductas.

Para un jefe Mindless, limita candidatos GM al objetivo y persecución elegidos, con opciones legales características/de fase que no eludan límites. Si queda una sola acción, ejecútala localmente sin llamada inútil.

Classic no tiene distancia espacial, así que no puede cumplir literalmente "más cercano por ruta mínima". Usa un orden de enfrentamiento guardado con semilla, sin pesos de HP ni terreno, y ataca al primer objetivo vivo. Esto no satisface el requisito espacial exacto y debe indicarse así. No llames distancia a esta abstracción no espacial; el orden del arreglo no debe convertirse silenciosamente en distancia. La ruta de Tactical sigue siendo la conducta Mindless normativa.

## Decisiones ordinarias

### Reutiliza la resolución; cambia prioridades

Genera primero acciones legales y luego puntúa con pesos de rol/adjetivo. Reutiliza movimiento, previsión y disponibilidad; añade la función mínima de legalidad compartida que necesitan IA y GM. No llames al mutador `performUnitAction` con entrada del modelo sin validar.

Los candidatos deben incluir:

- Ataque básico y habilidades usables, con destinos legales de mover y actuar.
- Curaciones, mejoras y debilitaciones sobre el bando correcto, incluido moverse al alcance.
- Defender, esperar y movimiento intencional sin ataque/apoyo útil.

Incluye solo mecánicas realmente resueltas. Objetos enemigos necesitan inventario/contabilidad reales. La puntuación no inventa geometría AoE, invocaciones, provocaciones, reacciones nuevas, ataques de oportunidad, cobertura ni escapes.

Normaliza daño esperado, probabilidad de remate, curación/apoyo útil, riesgo inmediato de contraataque, exposición siguiente, progreso hacia alcance del rol y costo. Multiplícalos por una tabla pequeña. Una bonificación universal enorme por matar borraría temperamentos, así que el valor de remate está acotado y depende del perfil.

Es una puntuación de utilidad pequeña: compara acciones legales con escalas coherentes y prioridades de personalidad. David "Rez" Graham describe el enfoque y la inercia de decisión en [Introducción a la teoría de utilidad](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter09_An_Introduction_to_Utility_Theory.pdf). Perfiles, fórmula, valores e integración concretos aquí son recomendaciones propias de Marinara.

<a id="practical-guardrails"></a>

### Protecciones prácticas

- Calcula previsiones desde el destino hipotético y su terreno sin mutar estado ni consumir RNG. La probabilidad de contraataque debe coincidir con impacto/supervivencia/reglas; 50% de tiro no es muerte segura.
- Estima peligro siguiente con posiciones observables y ataques conocidos. No leas RNG futuro u órdenes pendientes. Limita primero la previsión a una activación antes de profundizar.
- Evita curar sin utilidad: valora curación efectiva, urgencia, costo de oportunidad y MP. Un rasguño de un HP no debe ganar automáticamente a una acción importante. No renueves mejoras útiles sin beneficio.
- Evita oscilaciones: conserva objetivo/protegido válido salvo una alternativa significativamente mejor. Guarda solo memoria utilizada. Mindless sigue proximidad, no persistencia táctica.
- Evita kiteo/defensa interminables: sin apoyo o retirada con progreso, favorece un enfrentamiento útil. Acota la protección contra estancamiento sin forzar cargas suicidas de Cowardly para abreviar turnos.
- No des a todos un mismo plan de fase precalculado. Resuelve en orden y evalúa la siguiente unidad sobre estado actualizado, evitando curaciones desperdiciadas o atacar derrotados.
- Protective elige aliado vivo según rol/necesidad y lo conserva hasta ser inválido o claramente inadecuado. Proteger a un jefe explícito puede ser una indicación, no regla universal de ayudantes.
- Usa variación pequeña con semilla entre opciones casi óptimas **dentro del temperamento elegido**.

Ajuste actual (`combatAiScoreNoise`): las puntuaciones de un novice varían hasta 0,12, las de un trained 0,07 y las de un veteran o master 0,02. Una mente `instinct` suma 0,06, una `cunning` suma 0,03 y una `genius` reduce la variación a la mitad. La dificultad la multiplica (consulta [Detalles de implementación](#implementation-details)) y nunca cambia el temperamento.

**Moral en Classic y Tactical (IA de combate E1, E2).** Una pelea dirigida de Classic o Tactical aplica la regla de moral de los juegos antiguos a cada oponente que no sea un jefe, ni mindless, ni fanatical. Cada oponente tiene una puntuación de moral en la escala de 2 a 12. La puntuación es el `aiHints.morale` del esquema cuando la historia especifica uno. En caso contrario, es 7 para una mente instintiva o astuta, 8 para una táctica y 9 para una genial. Después el temperamento la ajusta (Cowardly −3, Cautious −1, Protective +1, Reckless y Disciplined +2), y un líder recibe uno más. Al comienzo de sus turnos, un oponente hace una prueba de moral la primera vez que ocurre cada una de estas cosas, en este orden: lo sorprendieron (`surprised` en el esquema), su líder ha caído (`aiHints.leader`, o un jefe), ha caído la mitad de su bando, ha caído el primer miembro de su bando y está por debajo de la mitad de su salud. El oponente pierde el valor si dos dados superan su puntuación. Un oponente pensante con un enemigo a su lado se rinde (en Classic, que no tiene tablero, un oponente pensante siempre se rinde). Un animal, o un oponente sin ningún enemigo a su lado, huye: camina hacia el borde más cercano del tablero y escapa cuando uno de sus turnos comienza allí. En ambos casos el oponente sale vivo de la pelea. La pelea se gana cuando no queda ningún oponente, el resumen le cuenta al Game Master quién huyó y quién se rindió, y el botín de un oponente rendido se obtiene junto con el botín de los derrotados. El mismo `aiHints.leader` marca a un oponente de una pelea de conjunto de reglas como líder para las pruebas de moral `leader-down` de su conjunto de reglas. Con clases MRPG, solo las personas, los gigantes, los dragones y los infernales pueden perder el valor, y la puntuación de un oponente de élite es dos puntos mayor. Con la mitad de su salud o más, ningún oponente se rinde y solo huye uno cobarde. Los dragones y los infernales huyen pero nunca se rinden, y un oponente que se rinde espera a que el grupo lo perdone o lo remate. Las peleas guardadas antes de que se añadiera la moral siguen jugándose sin ella.

**Qué hace cada rol (IA de combate A1-A3).** En los tres estilos, el rol ahora ajusta las ponderaciones de puntuación compartidas, salvo que el oponente sea Mindless. Un Bulwark da más peso a la protección y recibe una bonificación por terminar su desplazamiento junto a un aliado amenazado. Un Skirmisher da más peso al remate y la coordinación y recibe una bonificación por atacar a un objetivo desde el lado opuesto a un aliado que ya está junto a él. Un Marksman evita más el peligro. Un Spellcaster reserva sus opciones costosas para cuando importan. Un Controller da más peso a la preparación. Un Supporter da más peso a la ayuda y recibe una bonificación por terminar junto a un aliado herido. Un Solo (una criatura de conjunto de reglas con acciones distintivas o resistencia legendaria, o un jefe de Classic/Tactical) gasta libremente, golpea más fuerte y se preocupa menos por el peligro. Las bonificaciones por dónde termina un desplazamiento solo se aplican en peleas de conjunto de reglas. El rol de una criatura de conjunto de reglas se deriva de lo que puede hacer (consulta [Comportamiento, roles y temperamentos](../extending/ruleset-mechanics.md#behavior-roles-and-temperaments)). Si ese rol difiere de la primera estimación, el temperamento de la criatura se sortea de nuevo para el nuevo rol, salvo que la historia o los datos especifiquen un temperamento, o que la criatura sea un oponente con ficha (cuyas elecciones abiertas se completaron usando el temperamento que se le dio).

**Golpear y retirarse (IA de combate A4).** Una criatura de conjunto de reglas que haya hecho un ataque a corta distancia este turno, y que sea Skirmisher, o sea Cautious o Cowardly, usa el movimiento que le queda para alejarse. Realiza un Disengage que todavía pueda pagar (como el de acción adicional de Nimble Escape) y después se mueve a su casilla de huida. Sin un Disengage, solo se mueve a una casilla que no provoque nada y que no esté junto a ningún oponente. El ataque a corta distancia se sigue recordando después de una ventana a la que responde una persona (`turnSoFar.struckClose`).

**Guardaespaldas (IA de combate A5, Capability API 1.777).** Un oponente cuyo `behavior.guards` indique `leader`, `casters` o `healers` recibe la orden de compañero `protect` para el amigo en pie más cercano de esos tipos (`rulesetBodyguardOrders`): el mismo límite de tres casillas, enfoque en quien esté atacando al aliado que protege y el desplazamiento de regreso a ese aliado cuando no tiene otra cosa que hacer. Un guardaespaldas Mindless también mantiene la orden: antes de la regla de objetivo más cercano de Mindless, sus candidatos se limitan a ataques contra quien esté junto al aliado que protege, cuando existan tales ataques. Una preferencia de objetivo `leader` ahora también cuenta a un combatiente al que la historia marca como líder (E2).

**Líderes (IA de combate A6).** En las peleas de conjunto de reglas, un líder (`block.leader` o el `leader` de E2) pondera la ayuda a todo su bando (opciones para aliados con dos o más objetivos o un área) con +1 de enfoque en las rondas 1-2 (`weighRulesetLeadership`); el resto de su bando (solo oponentes; los compañeros tienen la orden de seguir) recibe +0.3 de enfoque en el último objetivo del líder; y, cuando el líder comienza su turno, los aliados en fuga a seis casillas o menos pierden `routed` y el activador que los hizo perder el valor se elimina de `moraleChecked`, por lo que vuelven a comprobarlo en su siguiente turno (`rallyRulesetSide`). La ayuda a todo el bando también cuenta una opción que se aplica a sí mismo un estado cuyas `auras` alcanzan a su bando (Leadership de 5e), y `rulesetEffectWorth` valora esa aura según el valor de los estados que aplica por cada amigo dentro de su alcance. La moral de Classic y Tactical aún no permite reagruparse.

**Disciplina y fanatismo (IA de combate T1, T2).** `disciplined` ahora tiene un peso de coordinación de 1 (formación), +0.6 en lugar de +0.3 de enfoque en el último objetivo de su líder, y omite el activador de moral `first-fall` del conjunto de reglas. `fanatical` (en `COMBAT_NAMED_TEMPERAMENTS`, nunca sorteado sin una indicación o datos que lo especifiquen) da un peso de 2 al daño, 0.05 al riesgo y 1 a la protección, no tiene puntuación de moral en Classic/Tactical y nunca realiza una prueba de moral de conjunto de reglas. El director refleja el temperamento que usa en `RulesetCombatant.temperament` para esas pruebas de reglas.

**Cambios de temperamento (IA de combate T7, Capability API 1.779).** `aiHints.shifts` (la historia) o un `behavior.shifts` del conjunto de reglas especifica hasta cuatro `{on, to}`; `shiftCombatTemperament` aplica el primero cuyo activador haya ocurrido, una vez (`tactics.shifted`), al comienzo del turno de la unidad: `shiftTurn` en Classic/Tactical (allí, estar acorralado significa estar por debajo de un cuarto de su salud con un miembro del grupo adyacente; Classic siempre considera adyacente a un miembro del grupo) y `shiftRulesetTemperament` en las peleas de conjunto de reglas (estar acorralado también requiere no tener casilla de retirada). Una unidad que ha cambiado mantiene su nuevo temperamento en lugar del que figura en sus datos, y la copia del temperamento en el conjunto de reglas se actualiza para coincidir.

**Temperamento Arrogant (IA de combate T5, Capability API 1.780).** Un temperamento que solo se asigna explícitamente por su nombre (`COMBAT_NAMED_TEMPERAMENTS`): riesgo 0.2, preparación 0.05, coste 2 (un rol `solo` mantiene ese coste en lugar de bajarlo a 0.15). Sin `shifts` propios usa `COMBAT_ARROGANT_SHIFTS` (ensangrentado o aliado caído → Methodical); `tactics.shiftedFrom` lo recuerda. En las peleas de conjunto de reglas, cuando una criatura voladora legendaria que es (o era) Arrogant baja de un cuarto de su salud, `retreatAloft` hace que vuele hacia arriba e impide que camine hacia nadie.

**Temperamento Territorial (IA de combate T4, Capability API 1.781).** Un temperamento que solo se asigna explícitamente por su nombre. `syncRulesetCombatants` registra `tactics.home` donde la criatura se sitúa por primera vez; `rulesetTerritoryLeash` convierte `behavior.territory` (6 de forma predeterminada) alrededor de ese punto en el mismo límite que tiene un compañero que protege (un combatiente sustituto en el punto de origen), usado por `walkTowardsTrouble` y para descartar candidatos que lo alejarían aún más fuera de su territorio. El límite se suspende mientras `harmedBy` esté fuera de su territorio. Una criatura Mindless cuyos datos indiquen `territorial` permanece en su territorio (`rulesetTerritorial`), y `tactics.home` sobrevive a un nuevo sorteo de tácticas.

**Temperamento Cruel (IA de combate T3, Capability API 1.782).** Un temperamento que solo se asigna explícitamente por su nombre: remate 3 (como Opportunistic), preparación 0.8. El `cruelOpponents` de la configuración del juego (desactivado de forma predeterminada) se convierte en `CombatDirectorState.cruel`; solo entonces `syncRulesetCombatants` refleja `cruel` en el combatiente del conjunto de reglas (en caso contrario, `opportunistic`), y `rulesetCandidatesFrom` permite que un combatiente cuyo temperamento reflejado sea `cruel` considere ataques dañinos contra un enemigo que esté caído y no derrotado. Las peleas de Classic y Tactical no tienen un estado de caído pero vivo, así que allí solo se aplican las ponderaciones.

**Temperamento Honourable (IA de combate T6, Capability API 1.783).** Un temperamento que solo se asigna explícitamente por su nombre: remate 0.2. En las peleas de conjunto de reglas su elección de acción descarta candidatos dirigidos contra un enemigo en fuga, caído o rendido (cuando queda cualquier otra opción) y da +0.6 de enfoque al enemigo que lo hirió por última vez y +0.3 a un enemigo a su lado. El comando `yield` del grupo (ofrecido como `DirectedRulesetView.canYield` mientras todos los oponentes en pie sean Honourable) termina la pelea como una `defeat` con `CombatSummary.yielded`, que el resumen comunica al Game Master como una rendición aceptada.

**Temperamento Hungry (IA de combate T8, Capability API 1.784).** Un temperamento que solo se asigna explícitamente por su nombre: remate 2, preparación 1. Su elección de acción da +0.6 de enfoque a `tactics.targetId`. Al comienzo de su turno de conjunto de reglas, `dragOffPrey` encuentra a los enemigos que arrastra (`rulesetDragging`), convierte al primero en su objetivo y camina hacia `rulesetRetreatCell` ignorando a esos enemigos, de modo que son arrastrados. Después no camina hacia nadie durante ese turno.

**Los voladores mantienen la altitud (IA de combate A7).** Cuando el turno de un volador de conjunto de reglas se queda sin nada que hacer en el suelo (`keepAloft`), y puede volar, tiene una acción dañina a distancia disponible, no es Bruiser, Reckless ni Mindless, y queda un oponente en pie que no puede volar, usa Fly hacia arriba donde el tablero tiene niveles, y luego continúa su turno (un disparo, su hostigamiento manteniendo la distancia) desde el aire.

**Casillas de agua, pasos estrechos, presas y disparos desde lejos.** Se carga una posición guardada en una casilla de agua (la comprobación del guardado ya no considera que el agua esté bloqueada). Una huida (`rulesetRetreatCell`) nunca termina en un paso donde deba apretarse una criatura de más de una casilla. Una criatura Hungry solo arrastra presas que sigan en pie. Una vez que todos los demás enemigos en pie están más lejos que su desplazamiento más una casilla, se queda donde está en lugar de seguir arrastrando a la presa. Un combatiente rendido muestra una bandera blanca en su token y "Surrendered" (Rendido) en su tarjeta, en lugar de una calavera de derrotado. Una criatura pensante cuyo mejor ataque cuerpo a cuerpo tiene una media superior a una vez y media el daño de su ataque a distancia (`rulesetShotFromAfar`) solo dispara mientras no puede alcanzar a un objetivo cuerpo a cuerpo, y luego se acerca caminando en lugar de mantener su posición. Solo cuentan las acciones que puede realizar ahora: por ejemplo, no se cuenta un golpe de Flame Blade que se le ha concedido pero que todavía no ha invocado.

**Soltar a enemigos caídos, y prisioneros.** Una criatura que sujeta enemigos suelta, sin coste (`rulesetLetGoOfHeld`), a cualquier enemigo sujeto que esté caído mientras otro enemigo siga en pie, salvo que la criatura sea Cruel y el juego permita atacar a los enemigos caídos. Empujar o agarrar a un enemigo que ya sujeta no puntúa nada, y tampoco un empujón sin ninguna casilla a la que empujar al enemigo, así que un cocodrilo muerde al enemigo que tiene entre sus mandíbulas. El enfoque de una criatura Hungry en su presa sujeta solo cuenta los ataques. Un prisionero sigue ocupando su casilla: otros pueden pasar por ella pero no detenerse en ella, como ocurre con la casilla de un combatiente caído. El token de un prisionero tiene un anillo blanco y una bandera más grande.

**Disparos de Multiattack y terreno abierto.** La comparación de disparos desde lejos cuenta cada ataque de un Multiattack tantas veces como se realiza, y compara el mejor ataque cuerpo a cuerpo utilizable con el mejor ataque a distancia utilizable, de modo que los dos disparos de Longbow de un explorador pesan más que sus dos Shortswords. Una criatura de más de una casilla prefiere el terreno abierto a un paso donde deba apretarse a la misma distancia; los ataques hechos desde un hueco en el que tendría que apretarse valen 0.6 de los mismos ataques desde terreno abierto (`RULESET_SQUEEZED_BLOWS`). Una vez que ya está apretada, los ataques desde terreno abierto valen proporcionalmente más, así que sale para atacar.

<a id="boss-turns-controlled-by-the-gm"></a>

## Turnos de jefes controlados por GM

### Identidad y responsabilidad

La identidad de jefe es explícita por unidad en los datos del encuentro (`boss`). El miembro más fuerte de un grupo no se convierte automáticamente en jefe del GM, y un oponente de élite sigue bajo control del motor salvo que se le designe como jefe. La clasificación musical del encuentro queda separada.

El GM elige una acción legal según personalidad, intención del encuentro, cuadrícula, habilidades/recursos/objetos del grupo y mecánicas admitidas. La información amplia permite anticipar, no conocer elecciones sin confirmar; [Jefes GM, acciones legendarias y reacciones](#gm-bosses-legendary-actions-and-reactions) define el contrato. El motor controla alcance, movimiento, recursos, tiradas, daño, estados y presupuestos. Los ayudantes ordinarios siguen locales incluso con jefe.

**Oponentes con nombre y brillantes (IA de combate P9).** Un juego también puede hacer que el GM controle a cada oponente con nombre (el `aiHints.named` del esquema del encuentro, dado solo a individuos con nombre de la historia) y a cada oponente con una mente `genius` (según el `aiHints.mind` de la historia o, en su defecto, sus propios datos de conjunto de reglas). El `aiHints.mind` de la historia solo puede reducir el raciocinio que indican los datos propios de una criatura (una dominada o enloquecida), o suplirlos cuando sus datos no especifican ninguna mente: una indicación suelta nunca convierte a un lobo en un táctico. La opción de configuración es `gmNamedControl`, que se ofrece bajo el control de jefes y queda fijada junto con él cuando comienza la pelea; su ausencia significa solo jefes. Estos oponentes reciben el mismo contrato de un identificador del menú, tiempo de espera y respaldo que un jefe, pero ningún presupuesto legendario que no posean. En una pelea de conjunto de reglas, el prompt también lleva el perfil del oponente (mente, temperamento, rol, competencia y el `behavior` de su conjunto de reglas), el otro bando ordenado por amenaza y las órdenes de compañeros del grupo.

**Sugerencias del propio Engine.** En un turno del Game Master en una pelea de conjunto de reglas, el Engine puntúa a los candidatos del oponente exactamente como lo haría su propio selector (`rankRulesetChoices`, los mismos pesos que `chooseCombatCandidate`) y marca sus tres mejores en las opciones de la decisión como `suggested: { rank, reason }`, añadiendo cualquiera que la lista reducida haya omitido. El prompt los lleva como `engineSuggestions`, uno por línea con una gramática fija: `1. CANDIDATE: <id> ACTION: <label> -> <targets> REASON: <why>`. El motivo indica los componentes más grandes de la puntuación (daño con su previsión, una muerte probable, el objetivo que más quiere hacer caer, una preparación, ayuda, el coste que gasta, el peligro al que se expone) y el desplazamiento que realiza primero. Así, un modelo que no conoce el conjunto de reglas sigue viendo por qué un conjuro supera a otro; puede elegir cualquier candidato ofrecido, y se le indica que siga una sugerencia salvo que la personalidad del oponente, la historia o una jugada mejor aconsejen otra cosa. No intervienen llamadas a herramientas. Las peleas de Classic y Tactical hacen lo mismo: cuando se abre una ventana ordinaria del Game Master, `chooseClassicAction`, `decideProfileAction` o, en Classic con clases MRPG, `marinaraAiAction` ordena a los candidatos de la unidad sin realizar la selección, y las tres mejores elecciones coincidentes llevan `suggested`, mostrado en ese prompt como `engineSuggestions` con la misma gramática.

La opción de configuración **GM directs bosses** (El GM dirige a los jefes, `gmBossControl`, activada de forma predeterminada) usa la conexión GM configurada. Los turnos de jefe pueden esperar una respuesta del modelo y consumir el uso normal del proveedor. Las partidas existentes conservan su conducta, y la elección se fija al comenzar el encuentro. Con la opción desactivada, los jefes usan los mismos perfiles locales que los demás oponentes. No añadas otra enumeración de estilo ni cambies controlador silenciosamente a mitad de batalla.

### Orquestación

Deja llamadas al proveedor en un servicio del servidor, fuera del motor compartido puro:

1. Acepta acción del jugador con identidad de encuentro, ID de acción y revisión esperada; valida contra estado aceptado.
2. Avanza a la próxima acción o decisión de interrupción en orden existente. Separa declaración de efectos para interrumpir un lanzamiento pendiente; no resuelvas una ronda y luego la reescribas.
3. Guarda activación/ventana pendiente: unidad, revisión, cursor, acción disparadora/pendiente, versión y menú legal acotado.
4. Pide ID de candidato estructurado o pasar a la conexión GM. Incluye hojas actuales, intención, mecánicas e información adecuada de ventana según [Jefes GM, acciones legendarias y reacciones](#gm-bosses-legendary-actions-and-reactions). Una narración opcional breve no cambia estado.
5. Valida respuesta, revisión, unidad, pertenencia al menú y legalidad actual. Registra atómicamente y aplica una vez.
6. Reanuda acción/activación suspendida con estado actualizado y luego participantes restantes. Revalida tras interrupciones; actualiza cada presupuesto/efecto una vez en su límite reglado y devuelve control al jugador.

Los IDs identifican acciones completas del motor, no coordenadas arbitrarias del modelo. Una cuadrícula grande da candidatos repetidos; crea menú determinista limitado que conserve familias: movimientos característicos, objetivos, apoyo, defensa y desplazamiento. No recortes todas las alternativas con un perfil genérico antes de mostrarlas al GM.

### Latencia, fallas y repetición

Límite inicial: una llamada por ventana de decisión distinta; ninguna para ayudantes, clics de selección u oportunidades sin elección útil. Turnos, anticipación, legendarias posteriores y reacciones pueden crear ventanas diferentes; limita la latencia agregada con varios jefes. El límite duro es de veinte segundos por llamada. Al agotar presupuesto agregado, guarda alternativa determinista o pasar; no hagas llamadas ilimitadas.

Timeout, proveedor indisponible, salida malformada o candidato inválido usan la misma política alternativa determinista guardada. Regístrala como decisión; una respuesta tardía no la sustituye ni agrega turno. Mantén interfaz receptiva, estado simple de pensamiento y cancelación hacia alternativa aceptada sin reiniciar encuentro.

Reintentar un ID devuelve resultado guardado. Recargar se une a la decisión pendiente. Pestañas simultáneas no avanzan dos veces al jefe. Cambiar chat no conecta la respuesta a otro encuentro. Restaurar/ramificar un punto de control conserva identidad e historial coherentes; reiniciar animación no repite llamadas externas.

Los ajustes del encuentro y la identidad de jefe aceptados por el servidor deben gobernar las llamadas al modelo; una bandera del cliente no puede habilitarlas. [Adaptador genérico Engine implementado](#implemented-generic-engine-adapter) describe el estado que guarda el servidor.

### Mecánicas y claridad de jefes

Solo convierte mecánicas generadas admitidas en operaciones estructuradas. Da IDs estables y estado guardado a transiciones únicas. Distingue acción normal, transición y acción extra explícita; una descripción vistosa no permite daño gratuito.

Anuncia ataques grandes en interfaz/registro antes del efecto cuando la mecánica lo exija. El GM improvisa ambientación alrededor de eventos aceptados, pero narra resultados reales. Personalidad y habilidades características deben reconocerse entre repeticiones aunque varíen elecciones.

Si GM está desactivado o indisponible, muestra la alternativa local sin atribuirle esa decisión. Reproducibilidad significa repetir elecciones/tiradas guardadas, no esperar respuestas nuevas idénticas con la misma semilla.

## Contrato de datos e integración

Prefiere un objeto pequeño compartido por el flujo existente. La forma resuelta (`CombatTactics`):

```ts
type CombatTactics = {
  version: 1;
  seed: number;
  category: "beast" | "monstrosity" | "other" | "unknown";
  proficiency: "novice" | "trained" | "veteran" | "master";
  role: (typeof COMBAT_ROLES)[number];
  adjective: (typeof COMBAT_ADJECTIVES)[number];
  mind?: (typeof COMBAT_MINDS)[number];
  // Plus small decision memory, such as targetId, holds, home and shifted.
};
```

La categoría solo fija una mente predeterminada: una bestia pelea por `instinct`. Guarda rango por separado para no codificar jefe en personalidad. Deriva controlador de rango y ajuste fijo del encuentro; evita dos fuentes editables de verdad.

Indicaciones del esquema y datos resueltos son contratos distintos. El esquema puede contener indicaciones acotadas de competencia, temperamento y mente. El motor las resuelve una vez al perfil guardado. Guarda procedencia una vez por encuentro y memoria pequeña solo cuando se use. No dupliques descripciones brutas en cada unidad y turno.

Rastrea todo el recorrido:

```text
known NPC/card data + scene
  -> encounter prompt/schema and generated blueprint
  -> accepted assignment inputs and explicit boss identity
  -> generatedEnemyToCombatant / fallback encounter construction
  -> Classic request OR Tactical start request
  -> resolved units + pinned AI version + encounter identity
  -> action resolution / optional server boss decision
  -> snapshot, checkpoint/branch restore, import/export, post-combat summary
```

Valida enumeraciones y límites en cada frontera externa. `.passthrough()` no valida campos IA nuevos. Conserva omisiones antiguas; rechaza valores explícitos inválidos con error útil, sin cambios silenciosos de temperamento. Una versión nueva no reinterpreta accidentalmente instantáneas antiguas.

Conserva política heredada inicialmente para encuentros en curso y aplica la nueva a batallas nuevas.

Importan todas las creaciones: generación, combate manual/alternativo, restauración y futuras invocaciones. No añadas campos solo al tipo TypeScript para perderlos al copiar propiedades.

## Diversión, realismo y variedad

**Diversión:** hábitos reconocibles y explotables. Ganar separando un guardia Protective del sanador Supportive satisface más que una mala jugada aleatoria de un evaluador universal. No hagas de todos máquinas perfectas de fuego concentrado.

**Realismo:** objetivos plausibles, información limitada y competencia apropiada. Cobardía, lealtad, agresión y entrenamiento son cualidades diferentes. Mindless es para criaturas que nunca piensan, como constructos, cienos y muertos vivientes. La moral (rendición y escape) y el temperamento territorial ya existen, en [Protecciones prácticas](#practical-guardrails); los objetivos más complejos no.

**Variedad:** cambia perfiles y composición entre semillas, conservando identidad dentro de batalla y NPC recurrentes. Terreno, roles, recursos y objetivos deben variar más que la tirada crítica. La dificultad cambia desafío previsiblemente sin hacer que una criatura sin mente cace sanadores de pronto.

Ejemplo en el mismo mapa:

- Reckless Bruiser deja su casilla segura para presionar a un frente alcanzable.
- Protective Bulwark permanece cerca del mago Supportive en vez de sumarse a la carga.
- Cautious Marksman conserva línea de tiro y evita exposición.
- Un zombi sin mente cruza la ruta forestal más corta hacia el miembro alcanzable más cercano e ignora al mago herido lejano.
- Un jefe humanoide con nombre recibe turno GM para elegir presión característica legal o proteger retirada. Sus ayudantes mantienen perfiles propios.

Otra semilla puede dar Cowardly Bruiser y Opportunistic Marksman y cambiar el combate. Una recarga no. El mismo jefe debe conservar hábitos al reaparecer salvo cambio narrativo o edición explícita.

<a id="current-ordinary-ai-implementation-boundary"></a>

## Límite actual de IA ordinaria

Vocabulario implementado: Mindless, Reckless, Cautious, Opportunistic, Protective, Supportive, Disciplined, Cowardly, **Patient, Methodical y Coordinated**, además de Fanatical, Arrogant, Territorial, Cruel, Honourable y Hungry, que solo dan una indicación o los datos de una criatura. Otros adjetivos siguientes son ideas, no ajustes ocultos.

`features/combat-ai.ts` separa rol, adjetivo, entrenamiento y semilla guardados del control. Nuevas batallas reciben asignaciones; restauradas sin perfil conservan política previa. Cambiar controlador de compañero no vuelve a sortear. Recursos MP finitos y tipos/costos explícitos pasan a ejecución; MP enemigo omitido usa la reserva provisional `20 + 3 × level` igual que aliados sin estadísticas, conservando cero explícito. Es una alternativa genérica Engine, no regla de recursos de mesa.

La asignación v1 sigue [Asignación: rol, experiencia, personalidad y variedad con semilla](#assigning-profiles-role-experience-personality-then-seeded-variety): pesos positivos para compatibles, bonificación de entrenamiento a favorecidos por rol y preferencia acotada de una indicación cerrada opcional. Una mente `mindless` fuerza Mindless, igual que una indicación explícita Mindless. La generación existente aporta indicaciones en cualquiera de los idiomas; el motor no interpreta prosa por sí mismo. Otras indicaciones son preferencias, no garantías; negación y caracterización multilingüe aún requieren evaluación del proveedor. Procedencia completa y personalidad ligada a NPC recurrentes entre encuentros quedan pendientes. Nivel basado en HP sigue siendo indicador débil sin indicación.

Cada modo enumera ataques básicos, habilidades y defensas ejecutables; puntúa daño, remate, curación efectiva, apoyo, costo y táctica pertinente. No añade llamadas ordinarias al modelo. Los perfiles no conceden habilidades inexistentes, MP ilimitado, activaciones extra ni terreno ficticio.

- **Classic:** sin puntuación espacial. Mindless usa orden estable con semilla de rivales vivos, sin HP. Apoyo usa aliados correctos. Mejoras/debilitaciones aplican modificador defensivo nombrado real, no solo daño. Perfiles nuevos tienen recargas por uso. En partidas sin el director, los compañeros manuales encolan ataque/habilidad/defensa en su iniciativa; las peleas dirigidas se detienen en el turno de cada personaje manual. El inventario y las acciones narrativas quedan con el líder activo. Otros compañeros usan IA inicialmente, como la interacción establecida. Órdenes identifican actor incluso si el líder original está KO.
- **Tactical:** destinos legales de ataque/apoyo alimentan política. Mindless sigue mínimos pasos pagando costo real; vuelo/teletransporte conservan límites propios. Apoyo puede moverse antes de lanzar. Estimaciones de contraataque usan destino previsto. Exposición usa estimación conservadora de alcance público, no rutas completas del próximo turno. Un muro o una montaña bloquea la visión para cada golpe (combat C6).
- **Patient:** favorece espera defensiva acotada frente a intercambio malo; Classic espera una recarga próxima, no movimiento imaginario. No espera eternamente cuando hay acción útil.
- **Methodical:** prepara reducción de defensa admitida, conserva objetivo y ataca cuando el estado sirve. Sin árbol de combos inventado o búsqueda de tiradas futuras.
- **Coordinated:** considera objetivos aliados registrados y debilitaciones útiles, recalculando tras cada acción aceptada. Sin planificador omnisciente ni reservas de acciones aún no enviadas.
- **Compañeros:** selección Player/AI localizada por miembro dentro de batalla, manteniendo líder manual. Tactical actúa tras órdenes manuales restantes o End turn. Se puede cambiar a manual antes de actuar. Controladores, perfiles y memoria persisten con combatientes/instantáneas.
- **Persistencia Classic (partidas sin el director):** resultados aceptados y siguiente número de ronda llegan al callback de instantánea antes de animación. Las recargas reales sobreviven. Classic conserva dados aleatorios existentes; no es repetición exacta ni registro idempotente del servidor.

El primer hito terminó antes de proveedores de jefe/reacciones; [Jefes GM, acciones legendarias y reacciones](#gm-bosses-legendary-actions-and-reactions) registra la implementación posterior. Siguen pendientes objetivos más ricos y un registro de NPC recurrentes. Lo no implementado sigue siendo trabajo de aceptación, no funcionalidad implícitamente publicada. Benchmarks sintéticos de computadora no calibran teléfonos físicos.

## Más adjetivos según clase

Conserva un adjetivo visible y rol derivado de capacidades. Son prioridades distintas, no sinónimos de "inteligente". Admite combinaciones inusuales pero válidas.

| Adjetivo | Fighter / Knight | Rogue / Archer | Mage / Healer | Diferencia y requisito |
| --- | --- | --- | --- | --- |
| **Frugal** | Golpe normal antes de técnica limitada | Reserva munición/habilidades explosivas para objetivos importantes | Hechizos eficientes; curación cara para HP faltante sustancial | Eficiencia aun estando seguro, distinta de Cautious; costos finitos reales |
| **Relentless** | Presiona a un rival elegido | Persecución u hostigamiento sostenido a una marca | Continúa secuencia admitida sobre la misma amenaza | Compromiso de objetivo, no riesgo Reckless; objetivo guardado y salida por invalidez/estancamiento |
| **Disruptive** | Desarme, interrupción o golpe incapacitante disponible | Rompe canalización admitida de mago expuesto o debilita | Disipar, silenciar, limpiar o controlar de forma útil | Impide acciones importantes, no maximiza daño; solo efectos reales, sin silencio deducido del nombre |
| **Vengeful** | Represalia a quien hirió o abatió al protegido | Marca al último agresor y busca apertura legal | Maldice agresor o protege víctima prevista | Agravio por evento, no objetivo débil; memoria acotada de agresor/aliado derrotado |
| **Adaptive** | Cambia tras resistencia observada o mal enfrentamiento | Deja ataques ineficaces repetidos | Cambia elemento/apoyo según resultados observados | Solo evidencia pública; historial acotado, sin tablas ocultas de resistencia |
| **Opportunistic** (ya incluido) | Remate seguro antes de duelo largo | Explota heridos/expuestos | Hechizo para asegurar oportunidad real | Base existente |
| **Resolute** | Sigue rol con poca salud | Mantiene posición útil bajo presión | Termina curación importante/canalización admitida | Serenidad con HP bajo, no agresión Reckless; intención y cancelación de emergencia |
| **Zealous** | Prioriza líder/causa explícitos ante sobrevivir | Gasta ráfaga escasa contra amenazas al objetivo | Compromete recursos a misión aun con riesgo | Lealtad a objetivo, no apoyo genérico; metadatos de objetivo/rango |
| **Deceptive** | Finta/cambio de postura admitidos | Ocultación, señuelos o desorientación reales | Ilusión/cebo admitidos | Percepción/engaño con contrajuego legible; narración sola no hace nada |
| **Merciful** | Remate no letal admitido | Incapacita si hay posibilidad de rendición | Contiene/controla y acepta rendición | Resultados no letales y rendición; sin atacar derrotados ni misericordia ficticia |
| **Selective** | Invoca protector resistente cuando hace falta | Invoca perseguidor/tirador para apertura actual | Invocación elemental/apoyo según amenazas visibles | Política futura del repertorio de invocaciones, no daño genérico; contabilidad de invocación |

Mejores siguientes: **Frugal, Relentless, Disruptive y Vengeful**. Los dos primeros encajan con pequeños cambios de estado. Disruptive requiere incapacitación/disipación reales; Vengeful memoria de eventos. Adaptive da variedad pero exige más. Prueba solapamientos de Resolute, Zealous y Merciful con Fanatical y Honourable antes de ampliar el vocabulario público.

Los tres añadidos solicitados también varían por clase:

| Adjetivo | Bruiser / Bulwark | Skirmisher / Marksman | Spellcaster / Supporter |
| --- | --- | --- | --- |
| Patient | Se prepara mientras mejora un mal intercambio; sostiene un acceso valioso Tactical | Espera alcance legal útil, sin forzar tiro débil | Conserva turno para hechizo casi listo o evita curación inútil; nunca espera regeneración de maná inexistente |
| Methodical | Debilita realmente y luego ataca a ese rival | Prepara vulnerabilidad admitida antes del golpe fuerte | Debilita antes de dañar o prepara defensa admitida; no reaplica efectos aún útiles |
| Coordinated | Presiona objetivo aliado o prepara ayuda útil | Remata lo que el grupo amenaza | Apoyo no redundante/debilitación aprovechable; recalcula tras cada acción |

Son metas de ajuste. La primera implementación usa defensa mejorada/debilitada genérica; combinaciones de clase más ricas necesitan habilidades y regresiones correspondientes.

<a id="summoning-design-extension"></a>

## Extensión Summoning

Empieza sin cuadrícula. Una invocación es combatiente real con ID estable, propietario, bando, perfil, controlador, duración, costo y presupuesto de activación explícitos. Clase modifica capacidades legales; adjetivo prioridades como Classic.

Separa **elección de invocación** del invocador de **política de combate** de la unidad. Patient puede reservar un espacio para después; Knight Protective protege con acciones admitidas; Mage Methodical prepara debilitación; sanador Coordinated evita duplicados. Las invocaciones con una mente `mindless` siguen siendo Mindless incluso aliadas.

Las reglas deciden si ordenar consume acción del dueño, si actúa inmediatamente o próxima ronda, iniciativa compartida y conducta sin órdenes. Recomendación genérica: invocar consume acción ordinaria, primera activación siguiente ronda, IA del motor salvo control explícito. Retirar/reinvocar no da otro turno ordinario. Impón límite de población y una activación por ronda antes de enjambres.

KO del dueño, encanto/cambio de bando, retirada, expiración, derrota grupal y fin del encuentro requieren limpieza explícita. Guarda propietario/duración restante ante recarga/importación. Una invocación derrotada no es objeto ni miembro permanente. Cobra hechizo/MP una vez al aceptar creación. Sus acciones no fabrican ventanas legendarias fuera de la elegibilidad del modificador fijo.

<a id="gm-bosses-legendary-actions-and-reactions"></a>

## Jefes GM, acciones legendarias y reacciones

<a id="implemented-generic-engine-adapter"></a>

### Adaptador genérico Engine implementado

Las partidas nuevas del asistente habilitan combate dirigido por servidor. **GM directs bosses** (El GM dirige a los jefes) controla el proveedor; ordinarios y compañeros IA siguen locales. Partidas sin `combatDirector` conservan resolutor heredado. La configuración fija interruptor GM, dificultad, semilla, terreno y capacidades para que cambios intermedios no reescriban reglas aceptadas. El generador debe declarar `boss`; HP alto o marca visual no concede extras. Se admite jefe solitario.

`combat-director-session.ts` guarda instantánea versionada del servidor en el almacén existente bajo `experience:marinara-engine.combat`, anclada al mensaje inicial. Incluye cursor, pila de efectos, elecciones, presupuestos de reacción/legendarios, recursos, IDs aceptados y eventos recientes. Las órdenes llevan ID de encuentro, instancia del almacén y revisión; duplicadas/obsoletas devuelven estado aceptado. Inventario y guardado comparten transacción. Las respuestas del proveedor se contrastan con identidad de fila, revisión y ventana: una tardía no cruza alternativa, restauración o rama.

- **Classic:** cada posición de iniciativa pausa para personaje manual o jefe. El director resuelve actor por actor y aplica una vez mecánicas/estados de fin de ronda. Partidas heredadas conservan cola original.
- **Tactical:** inspeccionar/seleccionar ficha es gratis. **Begin [name]'s turn** (Iniciar el turno de [name]) confirma activación y abre anticipación. Mover solo no crea otra activación o ventana legendaria. Compañeros y enemigos conservan la estructura de fases, salvo que en la partida se actúe de uno en uno, por iniciativa. Terreno aceptado, semillas y tamaño siguen autorizados. Encuentros nuevos ignoran preferencias obsoletas de semilla de campaña.
- **Jefes:** presupuesto creado inicial normalmente tres puntos legendarios, cada extra con costo positivo. Se renueva en activación ordinaria del jefe. Anticipación y después de turno comparten reserva; extras/reacciones no generan cadenas legendarias. Con clases MRPG, los jefes no tienen puntos legendarios; las acciones extra salen de sus propias habilidades. El generador define ataque/defensa/movimiento legal y costos de habilidades. Mindless respeta persecución; una sola opción ejecuta localmente.
- **Proveedor:** conexión de herramienta GM configurada, con conexión del chat como alternativa. Envía habilidades, recursos, cantidades, estados, perfiles, posiciones y eventos aceptados de ambos bandos. Nunca órdenes privadas pendientes, RNG ni elecciones escritas/señaladas. GM devuelve un ID legal, no estado reescrito. Usa depuración del host. Una decisión caduca a los veinte segundos; el máximo agregado actual es de doce llamadas por ronda. La alternativa ordinaria usa IA; las ventanas legendarias opcionales pasan. La interfaz identifica alternativas y ofrece una local mientras espera. Límites iniciales fijos, no garantías configurables.
- **Reacciones:** habilidades explícitas `counterspell` y `guard` tienen ventanas. Manuales reciben capacidad/objetivo/costo y **Pass** (Pasar); IA local evalúa amenaza/escasez, jefes usan contrato GM. Una reacción por unidad renovada en su activación, con recargas explícitas. Counterspell puede ser hechizo y ser contrarrestado. Orden estable y pila guardada acotan resolución al límite de cuarenta unidades. Pasar no consume.
- **Costos:** reserva/gasta MP o un slot de nivel exacto antes de reacciones, sin duplicar al resolver. El adaptador genérico cobra aun si hechizo/Counterspell falla. Reacción gasta disponibilidad; habilidades legendarias pagan costo propio y puntos. Slots son datos explícitos opcionales, no inferidos de clase/nombre. Sin lanzamiento a nivel superior ni reembolsos por edición.
- **Efectos genéricos:** Counterspell tiene probabilidad con semilla `clamp(65% + 3% × level difference, 20%, 95%)` y cancela solo efectos pendientes. Guard aplica temporalmente la reducción de daño por defensa existente a un aliado amenazado para ese ataque. Reacciones Tactical comprueban alcance creado y la línea de visión compartida (combat C6), igual que los ataques ordinarios. `areaRadius` y `friendlyFire` explícitos habilitan áreas Tactical; Classic `targetScope: all-enemies` aplica un lanzamiento pagado al grupo contrario. Son reglas genéricas, no Counterspell de ninguna edición 5e.
- **Controles:** pantallas existentes muestran estado aceptado autorizado, presupuestos y panel enfocado accesible por teclado. Inventario Tactical ofrece objetos reales admitidos, no la poción ilimitada heredada. Recarga restaura decisión pendiente. El arreglo de reiniciar antes de restaurar conserva ancla y mecánicas, incluso montajes repetidos de desarrollo React. El resumen incluye recursos totales.

**Límites actuales:** el director no ofrece maniobra libre **Special** ni reinicio en sitio, sin contrato autorizado de acción/rebobinado; el legado los conserva. Usa historia/puntos de control para restaurar. Menú GM máximo dieciséis opciones ordinarias/legendarias (veinticuatro en Classic con clases MRPG) y pocos destinos de reposición. Guard reduce daño, no desplaza/intercepta ni es ataque de oportunidad. La represalia automática Tactical sigue separada de reacciones de hechizo. Classic sin clases MRPG conserva dados aleatorios y mecánicas de guion actuales; Tactical no gana las de Classic. El combate propio de Marinara no tiene propiedad de invocaciones, concentración general, lanzamiento a nivel superior ni registro de NPC recurrentes, y solo las clases MRPG pueden revivir a un aliado caído. Las peleas con un conjunto de reglas instalado siguen [sus propias reglas](../extending/ruleset-combat.md), incluidos los recursos de la hoja entre encuentros. Calidad de proveedores y ritmo en dispositivos reales requieren juego.

### Requisitos aceptados

**Aceptado:** jefes creados explícitamente tienen acciones legendarias sin depender de 5e. GM conoce capacidades/recursos del grupo y puede actuar ante una predicción plausible antes de la acción ordinaria. Unidades IA evalúan reacciones opcionales y pueden rechazarlas para conservar recursos. Ya hay una primera implementación genérica Engine, separada de la política ordinaria.

### Conocimiento y predicción GM

Da al GM una instantánea vinculada a revisión de habilidades/hechizos, alcances y áreas admitidas, HP y MP/puntos actuales/máximos, slots por nivel, recargas, estados, equipo, cantidades usables y usos restantes. Incluye propiedad/acceso de inventario compartido, posiciones cuando correspondan, invocaciones, últimas acciones aceptadas y actor que comienza. Datos ausentes son desconocidos, no cero o ilimitados. Usa hojas/inventario aceptados, no un resumen inventado. Leer objetos del grupo no permite al jefe usarlos o quitarlos.

El GM puede prever amenazas con conocimiento amplio manteniendo personalidad/competencia. La IA ordinaria conserva su límite. Ninguno recibe RNG futuro, borradores privados, selecciones señaladas ni órdenes ajenas en cola antes de declarar. Un hechizo declarado aporta solo detalles de disparador permitidos; conocer el repertorio no prueba cuál se elegirá. El servidor puede validar estado completo mientras filtra contexto del controlador.

**Ejemplo Fireball:** el mago seleccionado tiene hechizo, recursos y área legal que amenaza al jefe sin dañar aliados. GM puede prever alta probabilidad y gastar punto legendario en reposición, protección o presión legales. Puede equivocarse; debe considerar también si conviene objetivo único u otra acción. No inventa esquivas, silencio o movimiento gratis. Usa AoE, fuego amigo y visibilidad reales; la aproximación original de objetivo único no admitía esta previsión espacial. El director ahora admite áreas explícitas. En Classic/Summoning usa grupos y amenazas no espaciales reales, no alcance ficticio.

### Tres ventanas distintas

Referencia: las [reglas legendarias de 2014](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/monsters) sitúan acciones tras el turno de otra criatura y reponen presupuesto en el propio. Anticipar al mago seleccionado **antes** de actuar es extensión deliberada Marinara, no tiempo 5e estándar. Hazlo independiente de reglas mediante modificador explícito fijo por encuentro; un perfil fiel de 5e usa tiempo nativo salvo regla casera habilitada. No lo mezcles silenciosamente con [reglas de monstruos 2024](https://www.dndbeyond.com/sources/dnd/br-2024/how-to-use-a-monster).

| Ventana | Disparador e información | Presupuesto y continuación |
| --- | --- | --- |
| Legendaria anticipatoria | Comienza activación ajena; GM ve actor, hojas y estado, no elección sin confirmar | Gasta reserva legendaria existente; luego actor elige/revalida |
| Reacción disparada | Evento admitido, como inicio de lanzamiento; solo detalles permitidos | Gasta reacción y MP/slot/uso; después reanuda/cancela pendiente por regla |
| Legendaria posterior | Otra unidad termina activación ordinaria | Gasta la misma reserva y avanza a siguiente activación |

En Tactical distingue inspeccionar/seleccionar de **comenzar activación**. La primera elección confirmada para actuar abre anticipación antes de movimiento/acción, una vez. Tras aceptar, reselección, cancelar menú, recarga o cambiar entrada no reabren ni cambian actor para explotar decisiones. Inspeccionar sigue gratis. Haz visible el compromiso; tras interrupción conserva acción ordinaria salvo incapacidad real. Explicación breve es mejor que un ataque por clic.

En Classic, el director se detiene en cada posición de iniciativa y resuelve la anticipación antes de que elija la unidad activa. No llames al GM por cada menú ni adelantes una posición futura. Aplica el ciclo a compañeros IA e invocaciones futuras.

Valores genéricos propuestos:

- Identidad de jefe y menú legendario pequeño explícitos; no privilegio por mayor HP.
- Presupuesto visible de 3 puntos, costos 1–3, repuesto al inicio ordinario del jefe. Fija presupuesto inicial y política de sorpresa/incapacitación al comenzar. Es propuesta Marinara, no copia obligatoria de un monstruo publicado.
- Máximo una elección anticipatoria y una posterior por jefe por activación ajena elegible, ambas de la misma reserva. Permite anticipar sin más puntos. Pasar cierra ventana. Resuelve la posterior previa antes de comenzar la siguiente.
- En Tactical, posterior a mover+actuar o Wait, no clics, golpes individuales, contras, fotogramas ni fase entera. En Classic tras posición resuelta. End turn cierra cada activación omitida elegible una vez; invocaciones siguen elegibilidad fijada.
- Ofrece `pass` y solo candidatos legales asequibles. Legendaria no abre otra legendaria ni duplica velocidad. Un hechizo legendario dispara Counterspell solo si el adaptador admite esa reacción; presupuestos separados.
- Revalida vida/capacidad del jefe, objetivo y resultado antes de pedir/aceptar. Un jefe muerto no gasta respuesta tardía. Mindless sigue restringido también en opciones legendarias.
- Separa acción ordinaria, reacción, legendaria y evento de guarida/fase. Presupuestos/disparadores distintos; descripciones no dan daño o activaciones gratis.
- Ayudantes quedan locales. GM solo en ventanas con elección significativa. Reutiliza conexión, depuración, alternativa guardada y límite agregado de [Turnos de jefes controlados por GM](#boss-turns-controlled-by-the-gm).

### Counterspell y reacciones opcionales

**Evalúa automáticamente, gasta selectivamente.** Tener Counterspell no implica lanzarlo contra todo. Un disparador ofrece reacciones elegibles y `pass`. Compañeros IA y enemigos eligen localmente según capacidades, adjetivo, competencia, reservas y valor de impedir ese efecto. Jefes usan GM en la misma ventana. Manuales reciben React/Pass con costo; no gastes slots escasos automáticamente por tener la habilidad. Efectos pasivos obligatorios siguen reglas propias, no son decisiones opcionales.

Puntúa daño/control evitado, derrota aliada impedida, curación/preparación enemiga valiosa negada, éxito estimado y costo de oportunidad del recurso y de consumir reacción antes de reponer. Counterspell puede afectar curación/utilidad si lo permiten reglas, no solo ataques. No inspecciones futuro o elecciones privadas. Una reacción cara ante hechizo inocuo puede perder frente a pasar; el último slot puede salvar al grupo. Reservas son prioridades blandas salvo límite duro explícito del jugador.

| Estilo / capacidades | Prioridad de ejemplo |
| --- | --- |
| Protective Knight o Mage | Intercepta golpe peligroso para aliado o contrarresta hechizo letal solo con habilidad real |
| Cautious o Patient Mage | Pasa hechizo débil para conservar reacción/recursos ante amenaza seria |
| Methodical Mage | Niega limpieza, curación o control admitidos que rompen su plan |
| Mago de apoyo Coordinated | Reevalúa tras reacción aliada; no contrarresta hechizo ya negado ni reserva dos veces |
| Mago Reckless | Gasta más para conservar presión ofensiva, sin actuar con presupuesto agotado |
| Mago Frugal (propuesto) | Respuesta suficiente más barata o pasar; pondera último slot frente a curación/daño futuros |

Usa IDs y metadatos explícitos de disparador/efecto, no la palabra traducida "Counterspell". Cada reacción requiere disparador, momento, objetivos/visibilidad, costo, disponibilidad/renovación y resolución. Separa MP, puntos y slots. Se dispara al comenzar lanzamiento antes de efectos, no al seleccionar mago/menú. [Counterspell 2014](https://www.dndbeyond.com/spells/2051-counterspell) y [Counterspell 2024](https://www.dndbeyond.com/spells/2619072-counterspell) difieren en éxito/recursos; el adaptador debe definirlo. Traditional usa la fórmula y el coste de [Adaptador genérico Engine implementado](#implemented-generic-engine-adapter).

Revalida disparador, vida/capacidad, visibilidad/alcance, objetivo y fondos antes de confirmar. Cobra una vez incluso si falla la contra, salvo reembolso reglado implementado. Costo y acción del hechizo original siguen sus reglas, aparte del pago del contramago. Pasar no gasta ninguno. Cancelar animación no reembolsa. Propuesta Traditional: una reacción por unidad, inicialmente disponible salvo condición explícita, repuesta al comenzar su activación ordinaria. Otros adaptadores definen cantidad/límite propios; interrupción o golpe adicional nunca renueva implícitamente. Contras de intercambio Tactical no son automáticamente reacciones de hechizo; conserva semántica hasta mapeo explícito.

### Resolver interrupciones y persistir

[PR #6110](https://github.com/Pasta-Devs/Marinara-Engine/pull/6110) aporta precedente: conservar intento original, mostrar interrupción aceptada, actualizar contexto inmediatamente y proteger restauración/reintento de sobrescribir cambios posteriores. Roleplay corta texto en frase literal validada; ese parser no resuelve tiempo/recursos de combate. Reutiliza principios de persistencia/visibilidad, no recorte de prosa para decidir daño.

Representa acción como declaración guardada, efectos pendientes y resultado. Secuencia propuesta: inicio/renovación → anticipación opcional → declaración legal/compromiso de recursos → ventanas de reacción → efectos restantes → fin de activación → legendaria posterior. Counterspell cancela pendientes, no daño ya aceptado. Revalida lo restante tras cambiar estado, incluidos objetivo, alcance e incapacitación. Antes de lanzar puede reemplazarse una orden invalidada sin costo; después, cancelación/reembolso depende de reglas. Registro y GM narran hechos aceptados, no el final no ejecutado de la maniobra.

Varios reactores usan prioridad estable reglada y revalidan tras cada respuesta. Reacciones anidadas, como contrarrestar Counterspell, solo mediante capacidad explícita y pila acotada. Cada entrada lleva padre/disparador; una unidad responde una vez al mismo disparador y necesita reacción restante. Cierra agotados, cancelados y resueltos. Sin recursión ilimitada, prompts repetidos tras pasar, cobros múltiples ni cadenas legendarias. Un primer adaptador limitado declara cadenas no admitidas, sin prometer 5e completo.

Contrato mínimo guardado: ID/revisión del encuentro; ID/cursor de activación; actor confirmado; tipo/ID de ventana; evento e IDs de acción pendiente/padre; revisiones de contexto y candidatos; orden de reactores elegibles/resueltos; presupuestos; deltas reservados/comprometidos/reembolsados; elección/paso aceptado; estado de resolución; resultado del proveedor/alternativa y efectos restantes. Acepta decisiones y costos/resultados atómicamente. Respuestas tardías/duplicadas no gastan otra vez. Restaurar reanuda ventana o reproduce resultado; rama/rebobinado aísla todo el registro, no solo narración. Restaurar texto no reembolsa reacción aceptada. El registro del servidor descrito en [Adaptador genérico Engine implementado](#implemented-generic-engine-adapter) aporta la implementación inicial; [Turnos de jefes controlados por GM](#boss-turns-controlled-by-the-gm) conserva contrato futuro.

Interfaz: muestra puntos legendarios, reacción disponible y costo; distingue anticipación de reacción disparada. Explica interrupción y si el hechizo se resuelve, falla o necesita nueva elección. Pensamiento/espera, reintento/alternativa y cancelación accesibles. Anuncia cargas cuando corresponda. No atribuyas alternativas locales al GM. No muestres puntuaciones/prompts internos en menú del jugador.

Pruebas requeridas: hechizos/recursos/objetos correctos en contexto; previsión con reservas agotadas; predicción Fireball plausible pero errónea; sin filtración de borradores/órdenes; sin explotar clics/reselección; jugador cambia acción legal tras anticipación; tiempo 5e nativo frente a regla casera; Counterspell solo tras lanzamiento legal; pasar hechizo débil frente a responder al letal; sin MP/slot/reacción; costo único al fallar; reembolso original según reglas; visibilidad/alcance prohibidos; múltiples reactores y contras anidadas; sin ventana legendaria extra por movimiento/golpe adicional/reacción; posición Classic correcta; orden manual invalidada; unidades omitidas Tactical/elegibilidad de invocación; presupuesto agotado; renovación una vez; muerte/final mientras espera; duplicados; timeout y éxito tardío; recarga, multipestaña, rama/rebobinado y cambios de ajustes. Después de rutas deterministas, valida proveedor real y ritmo móvil representativo.

<a id="encounter-environment-agent-handoff"></a>

## Guía del agente de entorno del encuentro

Se eliminan el área **Terrain guidance** (Orientación del terreno) y su resumen en creación. Archivos antiguos pueden conservar campo por compatibilidad, pero generación no lo inyecta en cada batalla. Battlefield size sigue reutilizable. Batallas nuevas reciben semillas internas individuales; mapas/reinicios guardados conservan aceptadas. La etiqueta Tactical describe movimiento, terreno y previsiones sin nombre de otro juego.

Un futuro agente **Battlefield Scout** debe ejecutarse al preparar encuentro con ubicación actual, escena/entorno recientes, mapa creado, clima y eventos pertinentes. Envía al GM un informe breve antes de generar el encuentro, no al crear mundo ni por turno ordinario.

Límite:

| Responsable | Trabajo |
| --- | --- |
| `Pasta-Devs/Marinara-Agents`, `staging` | Definición, prompt predeterminado, ejecución del paquete, catálogo/manifest, recursos y ajustes del agente |
| Marinara Engine, `staging` | Integración previa al encuentro, entrada de escena acotada, resultado validado, conexión configurada, caché/alternativa y procedencia del terreno guardada |

Entradas con revisión de encuentro/ubicación y distinción entre observaciones y sugerencias inciertas. Salida: resumen corto del entorno admitido, rasgos acotados mediante `TacticalBattlefieldBrief` donde corresponda y referencias de fuente. Sin reglas ejecutables, coordenadas arbitrarias, recursos inventados, privilegios de jefe o cambios HP. Classic recibe peligros/contexto descriptivos, no modificadores de cuadrícula sin soporte.

GM recibe contexto aceptado y sigue creando encuentro; Engine valida terreno final. Cachea por revisión, descarta respuestas obsoletas tras viaje/cambio de escena y evita cobros repetidos al reintentar. Si está desactivado, falta o vence tiempo, usa contexto actual y terreno procedural alternativo normal. Guarda terreno aceptado, no lo regeneres al recargar. Añade logs de prompts y pruebas de esquema/timeout/ubicación vieja. El agente se documenta aquí; no se implementa en Engine ni instala silenciosamente.

## Dificultad y clima

### Configuración y dificultad

La configuración tiene **Battlefield size** (Tamaño del campo de batalla), pero ningún campo de semilla. Los encuentros nuevos reciben semillas aleatorias internas. Las preferencias obsoletas de semilla de campaña se ignoran al iniciar futuras batallas; se conservan las semillas, cuadrículas y reinicios de las batallas aceptadas.

Normaliza la dificultad mediante una función compartida, incluidas las configuraciones antiguas con inicial mayúscula. Conserva los multiplicadores de daño enemigo Casual 0,6, Normal 1, Hard 1,3 y Brutal 1,6. Classic debe escalar solo el daño enemigo, como Tactical. Fija la dificultad al crear el encuentro; no la cambies al modificar ajustes durante el combate.

Estos multiplicadores de daño pertenecen únicamente a Traditional (el combate propio de Marinara sin clases MRPG). Al implementar 5e, V20 u otro conjunto de reglas, revisa la dificultad según la política propia de esas reglas. No heredes los multiplicadores de Traditional de forma predeterminada. Ajustar las decisiones de la IA es independiente de escalar el daño.

### Clima

Usa el clima de campaña existente y la exposición fundamentada del encuentro. Guarda el clima aceptado con el encuentro; la ausencia del campo en un combate antiguo significa mecánica neutral. La exposición desconocida es neutral. Los entornos cerrados están protegidos. Normaliza los alias actuales a los tipos de clima existentes; al establecer un tipo, genera viento y visibilidad compatibles.

Las reglas iniciales se aplican por igual a ambos bandos: la lluvia reduce moderadamente el daño de fuego y aumenta el de rayo; el viento fuerte penaliza los ataques marcados explícitamente como proyectiles; la mala visibilidad penaliza los ataques que requieren vista explícitamente; la nieve aumenta el costo de caminar en Tactical. El vuelo y la teletransportación conservan su semántica. No deduzcas los rasgos de proyectil/vista de los nombres de habilidades sin etiquetas. El clima despejado/nublado suele ser neutral. Las funciones compartidas deben gobernar previsiones, resolución y estimaciones de IA sin consumir futuras tiradas de combate.

Muestra las condiciones aceptadas y sus efectos en ambas interfaces. Los ajustes visuales del clima no pueden desactivar la mecánica. El clima permanece fijo durante el encuentro; se posponen las habilidades que lo cambian, las transiciones periódicas, los rayos aleatorios y el desgaste por calor. Summoning y futuras reglas pueden reutilizar el contrato compartido sin añadir un modo de interfaz incompleto.

### Decisiones de los enemigos

Conserva rol, adjetivo, competencia, legalidad y contabilidad de recursos. La dificultad modifica una variación de decisiones acotada y con semilla: Casual admite más errores plausibles, Normal queda cerca de la base actual, Hard es más consistente y Brutal minimiza errores sin eliminar las diferencias de competencia. Los compañeros usan una base fija Normal en cualquier dificultad; siguen respondiendo al clima y al peligro reales. Las restricciones de Mindless permanecen intactas.

Usa puntuaciones sensibles al clima para ataques, apoyo, posicionamiento y reacciones. Counterspell y guard compiten con pasar según amenaza, costo y personalidad. Ninguna dificultad concede órdenes ocultas, tiradas futuras, recursos gratuitos ni acciones adicionales. El prompt (las instrucciones enviadas a la IA) del jefe GM recibe la dificultad/clima aceptados y orientación sobre presión y oportunidades; el motor sigue imponiendo las opciones legales y los presupuestos ofrecidos. Si falla el proveedor, se conserva la alternativa local.

<a id="implementation-details"></a>

### Detalles de implementación

Las condiciones compartidas están en `packages/shared/src/features/combat-conditions.ts`. La dificultad se normaliza al importar/crear configuraciones y en los consumidores de encuentros, botín, Classic y Tactical. La variación de decisiones enemigas se multiplica por 2,5 / 1 / 0,4 / 0,15 para Casual / Normal / Hard / Brutal; la competencia y personalidad guardadas siguen vigentes. Classic estima con la misma probabilidad de impacto de d20 enfrentados que la resolución; Tactical usa la previsión de ataque compartida. La persecución Tactical ordena las rutas por costo de terreno y clima para los perfiles ordinarios. Las unidades Mindless eligen la ruta legal con menos pasos espaciales; ambas políticas pagan los costos reales de terreno y clima al moverse. Las reacciones valoran amenaza esperada y escasez, con la misma variación exclusiva de enemigos.

Con exposición a lluvia, lluvia intensa o tormentas, el daño del elemento caliente de la partida (fuego) se multiplica por 0,85 y el de su elemento cargado (rayo) por 1,15. Los proyectiles explícitos pierden 10 puntos de precisión con viento fuerte y 15 con vendavales. Los ataques que requieren vista explícitamente pierden 5 con visibilidad reducida y 15 con mala visibilidad. La penalización combinada tiene un máximo de 25. Classic la convierte en modificadores de tiradas enfrentadas (un punto por cada cinco de precisión); su panel de condiciones identifica esas penalizaciones de tirada. En Tactical, la nieve/ventisca con exposición añade un punto de caminata por casilla; vuelo y teletransporte no cambian. Los objetos de daño elemental también reciben modificadores de lluvia; la curación y la duración de estados no.

El generador crea booleanos `projectile` / `requiresSight` para ataques básicos y habilidades, y `battlefield.terrainBrief.exposure`. Los rasgos ausentes son neutrales. Gana la exposición explícita; los entornos cerrados reconocidos están protegidos, los exteriores reconocidos expuestos y los ambiguos son desconocidos. El clima de campaña procede del sistema persistido, con el valor meteorológico de la escena confirmada como alternativa si falta. Las etiquetas de mensaje de inicio de combate detienen la progresión meteorológica de fondo antes de que el modo renderizado se actualice. Las condiciones aceptadas se guardan en el director y en el estado Tactical; se rechazan importaciones contradictorias o malformadas. Los guardados sin clima siguen neutrales. Los reinicios de Tactical heredado transmiten las condiciones aceptadas (incluida la ausencia neutral) en lugar de muestrear el clima de campaña cambiado.

La configuración sigue validando campos obsoletos de importación por compatibilidad y seguridad, pero los elimina de las exportaciones normalizadas. El motor conserva semillas explícitas de encuentro para restauración/reinicio y reproducción de regresiones. Esto no elimina las semillas de mundo de Experience, que tienen otra finalidad.
