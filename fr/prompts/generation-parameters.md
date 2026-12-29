# Paramètres de génération

Les paramètres de génération sont les réglages qui pilotent la façon dont le modèle rédige chaque réponse, comme **Temperature** (température) et **Max output tokens** (nombre maximal de tokens en sortie). Les presets (des modèles de prompt enregistrés) et les modèles fournissent les valeurs par défaut, et la section **Advanced parameters** (paramètres avancés) de **Chat settings** (réglages du chat) les remplace pour un chat. Les valeurs par défaut conviennent bien au chat courant et au roleplay : ne modifie ces réglages que pour corriger un problème précis.

## Où les trouver

| Quoi | Où |
| --- | --- |
| Les valeurs de départ d'un preset | **Presets**, ouvre un preset, onglet **Parameters** (paramètres) |
| Les valeurs enregistrées sur un modèle | **Connections** (Connexions), ouvre le modèle, section **Paramètres de chat par défaut** |
| Les remplacements pour un chat | **Chat settings**, section **Advanced parameters** |

Les presets ne fixent pas de limites de tokens de contexte ou de sortie. Règle la fenêtre de contexte dans **Connections**, et les limites de sortie dans **Connections** ou **Advanced parameters**. Les anciens fichiers de preset se chargent toujours, mais leurs limites de tokens enregistrées sont ignorées. Le **Marinara's Universal Preset** intégré ne fournit aucun paramètre de génération.

Pour remplacer les paramètres d'un chat :

1. Ouvre le chat.
2. Ouvre **Chat settings**.
3. Repère la section **Advanced parameters** et clique dessus pour la déplier.
4. Repère le paramètre, par exemple **Temperature**, et saisis une nouvelle valeur.
5. Vérifie le petit interrupteur à côté de son nom. S'il est désactivé, active-le. Un paramètre dont l'interrupteur est désactivé n'est pas envoyé : ta modification ne sert alors à rien. L'interrupteur de **Temperature** démarre désactivé (voir [L'interrupteur Send](#the-send-switch)).

Une note s'affiche : "Change generation settings for this chat only. Leave these alone unless you know what they do." **Advanced parameters** existe dans les chats Conversation, Roleplay et Game.

## Chaque paramètre en langage clair

Chaque paramètre numérique a un champ de saisie et, sauf **Min P**, un interrupteur Send (voir plus bas).

| Paramètre | Ce qu'il fait | Plage |
| --- | --- | --- |
| **Temperature** | Le hasard. Plus la valeur est basse, plus la réponse est ciblée et prévisible. Plus elle est haute, plus la réponse est créative. Une valeur proche de 1 est un juste milieu courant. | 0 à 2 |
| **Max output tokens** | La réponse la plus longue que le modèle peut écrire en un tour. Les tokens sont de petits morceaux de texte. Augmente cette valeur si les réponses sont coupées. | Pas de plafond fixe |
| **Top P** | Le modèle ne puise que parmi les mots les plus probables dont la probabilité cumulée atteint cette valeur. Avec 1, il envisage tout. | 0 à 1 |
| **Top K** | Limite le modèle aux quelques mots les plus probables à chaque étape. 0 désactive cette limite. Beaucoup de services l'ignorent. | 0 à 500 |
| **Min P** | Écarte les mots dont la probabilité est inférieure à cette fraction de celle du mot le plus probable. 0 le désactive. Envoyé uniquement au modèle intégré et aux serveurs personnalisés compatibles OpenAI, comme llama.cpp et KoboldCpp. | 0 à 1 |
| **Frequency** | Pénalise les mots d'autant plus qu'ils sont déjà apparus souvent. Les valeurs positives réduisent les répétitions de mots. | -2 à 2 |
| **Presence** | Pénalise les mots déjà apparus, ne serait-ce qu'une fois. Les valeurs positives poussent vers de nouveaux sujets. | -2 à 2 |

**Frequency** et **Presence** sont les pénalités de répétition.

**Reasoning effort** (effort de raisonnement) indique à un modèle capable de réflexion, c'est-à-dire un modèle qui décortique d'abord le problème par étapes cachées, à quel point raisonner avant de répondre. Les choix sont **Off**, **Low**, **Medium**, **High**, **Extra high** et **Maximum**. Gemini Helium propose aussi **Minimal**. Si le modèle n'accepte pas ton niveau, Marinara envoie le plus proche qu'il accepte. Une fois un modèle choisi, les boutons portent le nom du niveau que reçoit ce modèle : **Maximum** peut donc s'afficher sous la forme **Max**, **Extra high** ou **High**. OpenRouter, NanoGPT et Mistral indiquent les niveaux de chaque modèle dans leur liste de modèles, et les boutons suivent cette liste.

- Quand l'interrupteur Send est activé, **Off** demande au service de désactiver la réflexion, si le modèle est réputé le prendre en charge. Certains modèles ne peuvent pas désactiver la réflexion et peuvent quand même renvoyer du raisonnement. Choisis un modèle sans raisonnement quand la réflexion doit être absente.
- Quand l'interrupteur Send est désactivé, aucune préférence de raisonnement n'est envoyée, et le service applique son propre comportement par défaut.

Certains modèles réfléchissent toujours, comme Mistral 5, Kimi K3 et MiniMax M4. Ils n'ont pas de bouton **Off** et, si tu avais enregistré **Off**, Marinara envoie **Low**. Leurs valeurs **Temperature** et **Top P** sont fixes : le panneau n'affiche donc ni l'une ni l'autre. MiniMax M4 réfléchit au niveau **Max** quand il ne reçoit aucun niveau.

**Verbosity** (verbosité) règle la longueur et le niveau de détail des réponses : **None**, **Low**, **Medium** ou **High**. Seuls certains modèles s'en servent.

## Conseils de réglage

Change un seul réglage à la fois, pour repérer ce qui a aidé. Ce sont des règles empiriques, et les modèles diffèrent.

| Problème | Essaie |
| --- | --- |
| Les réponses semblent rigides ou répétitives | Monte un peu **Temperature**, entre 1,1 et 1,3. |
| Les réponses partent dans tous les sens ou hors sujet | Baisse **Temperature**, entre 0,7 et 0,9. |
| Les réponses sont coupées | Augmente **Max output tokens**. |
| Un personnage répète les mêmes tournures | Monte un peu **Frequency** ou **Presence**, entre 0,3 et 0,6. |

Pour savoir quels paramètres ont été envoyés pour un message, utilise **Peek prompt**. Il montre le prompt assemblé, plus le modèle, la température, le nombre maximal de tokens, l'effort de raisonnement et d'autres informations.

<a id="the-send-switch"></a>

## L'interrupteur Send

Chaque paramètre numérique sauf **Min P**, ainsi que **Reasoning effort** et **Verbosity**, a un petit interrupteur à côté de son nom. Il n'a pas d'étiquette. Passe le pointeur dessus pour lire "This parameter is sent to the model" ou "This parameter is not sent to the model."

- Activé : Marinara inclut le paramètre dans la requête.
- Désactivé : Marinara l'omet, et le service applique sa propre valeur par défaut. Ce n'est pas la même chose qu'une valeur comme 0 ou 1, qui dit encore au service quoi utiliser. **Min P** n'a pas d'interrupteur : 0 n'envoie rien, et toute valeur supérieure est envoyée aux services qui l'acceptent (voir le tableau ci-dessus).

Sers-t'en quand un service indique que deux réglages ne peuvent pas être utilisés ensemble (désactive l'un des deux), ou quand une erreur signale qu'un paramètre n'est pas accepté (désactive-le) ou qu'il est obligatoire (active-le).

Dans la section **Advanced parameters** d'un chat, seuls **Max output tokens** et **Reasoning effort** sont envoyés par défaut.

## Valeurs par défaut

Ce sont les valeurs que l'éditeur affiche, pas toujours celles qui sont envoyées. Sans preset, la génération commence avec 4 096 tokens de sortie, avant les remplacements du modèle et du chat. La ligne **Effective** (valeur effective) montre la valeur obtenue.

| Paramètre | Valeur de départ | Envoyé par défaut |
| --- | --- | --- |
| Temperature | 1 | Non |
| Max output tokens | 4 096 en Conversation, 8 192 en Roleplay ; aucun remplacement propre à Game | Oui |
| Top P | 1 | Non |
| Top K | 0 (désactivé) | Non |
| Min P | 0 (désactivé) | Non ; une valeur supérieure à 0 est envoyée là où Min P est pris en charge |
| Frequency | 0 | Non |
| Presence | 0 | Non |
| Reasoning effort | Maximum | Oui |
| Verbosity | High | Non |

Une valeur reste affichée dans le champ quand son interrupteur Send est désactivé. Elle n'est pas envoyée tant que tu n'actives pas l'interrupteur.

## Préremplissages et balises de réflexion

**Assistant prefill** (préremplissage de la réponse) est un texte facultatif ajouté au tout début de la réponse de l'IA. Laisse-le vide, sauf si un modèle le prend en charge.

- C'est la dernière chose envoyée, après ton message et toutes les instructions qui le suivent.
- Si le chat se termine sur une réponse de l'IA et que **Post-processing messages** (post-traitement des messages) vaut **Apply**, le préremplissage est ajouté à la fin de cette réponse.
- Certains modèles refusent un prompt qui se termine sur les propres mots de l'IA, dont **Claude (Subscription)** avec n'importe quel modèle. Pour eux, Marinara ajoute plutôt le préremplissage au début de la dernière réponse de l'IA : la nouvelle réponse ne commence donc pas par lui.
- Dans un chat qui n'a encore aucune réponse de l'IA, le préremplissage est envoyé à la fin, en tant que message de ta part.

**Assistant reasoning prefill** (préremplissage du raisonnement de l'assistant) est un texte caché facultatif ajouté au tout début du raisonnement de l'IA, avant la réponse visible. Ne l'utilise qu'avec les modèles qui prennent en charge un préremplissage de raisonnement distinct, comme Kimi K3. Il peut s'utiliser avec **Assistant prefill**.

**Thinking tags** (balises de réflexion) indiquent à Marinara comment un modèle délimite son raisonnement caché dans le texte brut, pour qu'il puisse masquer ce raisonnement derrière **View model thoughts** (voir les pensées du modèle). Écris une encapsulation par ligne, avec un emplacement au milieu pour le texte caché. Les encapsulations courantes, comme think, thinking, thought, pipe, channel et les paires de crochets, sont déjà reconnues. Tu n'en as besoin que pour une encapsulation inhabituelle.

## Custom parameters

**Custom parameters** (paramètres personnalisés) permet d'ajouter des réglages bruts pour lesquels Marinara n'a pas de champ. Saisis un objet JSON, et Marinara le fusionne dans la requête.

- Enregistrés comme valeurs par défaut d'un modèle, ils partent avec chaque génération de texte qui utilise ce modèle : Conversation, Roleplay, Game, Noodle, résumés, agents et packages d'agents installés. Cela comprend les points d'accès personnalisés sur ta propre machine.
- Les Custom parameters propres à un chat s'ajoutent pour ce chat et l'emportent sur les clés identiques enregistrées sur le modèle.
- Une clé erronée peut faire rejeter la requête par le service. Utilise `true`, `false` et `null` en minuscules. Laisse ce champ vide, sauf si le guide d'un service te demande d'ajouter une clé.

## Service tier

**Service tier** (niveau de service) n'apparaît que si le compte du chat utilise OpenRouter ou NanoGPT. Il choisit la façon dont le service achemine ta requête. **Default** n'envoie aucun niveau. **Flex** peut coûter moins cher et être plus lent. **Priority** peut aller plus vite et coûter davantage.

## Save as connection default

Tout en bas de **Advanced parameters**, **Save as connection default** enregistre tes valeurs actuelles sur le modèle. Les nouveaux chats qui utilisent ce modèle partent ensuite de ces valeurs. Le bouton n'apparaît que pour un modèle normal et enregistré. Il est masqué pour le pool aléatoire et pour le modèle intégré.

**Reset to defaults** (rétablir les valeurs par défaut) efface toutes les modifications propres au chat et rétablit ses réglages hérités. Les interrupteurs Send hérités suivent le modèle sélectionné. Un interrupteur Send que tu as modifié toi-même reste un remplacement propre au chat jusqu'à ce que tu le réinitialises.

## Superposition et priorité des valeurs par défaut

Marinara détermine chaque paramètre en suivant cette liste. Les éléments plus bas l'emportent sur ceux du dessus.

1. Les **Parameters** du preset, ou les valeurs par défaut intégrées si aucun preset n'est utilisé. La sortie commence à 4 096 tokens, car les presets ne peuvent pas fixer de limites de sortie. En Roleplay, le **Prompt preset override** (remplacement du preset de prompt) d'un modèle l'emporte sur le preset sélectionné dans le chat.
2. Les **Paramètres de chat par défaut** du modèle.
3. Les **Advanced parameters** de ce chat.
4. Les limites de sortie. Game applique la limite de sortie connue du modèle, et le réglage **Max output tokens override** (plafond de tokens en sortie) enregistré sur le modèle plafonne les requêtes dans tous les modes. Le contexte disponible peut réduire davantage le budget.

La ligne **Effective** à côté d'un paramètre affiche la valeur utilisée et la couche d'où elle vient, par exemple **Effective: 16384 · this chat**, ou **Effective: 4096 · output token cap** quand le plafond enregistré sur le modèle s'applique. Un interrupteur Send désactivé affiche **not sent**. Les services peuvent malgré tout imposer des paramètres ou adapter des valeurs non prises en charge. Custom parameters et l'ajustement au contexte peuvent modifier la requête finale. Réinitialiser les paramètres du chat ne supprime que le remplacement de ce chat (élément 3). La valeur vient alors des **Paramètres de chat par défaut** du modèle s'ils sont définis, sinon du preset. Les limites de sortie (élément 4) s'appliquent toujours ensuite.

Aucun mode n'ajoute ses propres valeurs par-dessus. Une [scène](../roleplay/scenes.md) suit ces couches comme n'importe quel chat Roleplay. Game utilise les paramètres enregistrés du modèle et du chat sans imposer l'échantillonnage, le raisonnement ni une taille minimale de sortie.

## Certains modèles ignorent certains paramètres

Tous les modèles n'acceptent pas tous les paramètres. Quand Marinara sait qu'un modèle ignore ou rejette un réglage, il l'omet de la requête et masque son contrôle. C'est fréquent avec les modèles de raisonnement, qui refusent les réglages d'échantillonnage comme la température. Par exemple, les modèles Gemini 3 et Gemini 4 n'acceptent ni **Temperature**, ni **Top P**, ni **Top K**, ni **Frequency**, ni **Presence**.

Certains services bloquent aussi un réglage même si le modèle lui-même l'accepte. OpenRouter indique ce que chaque modèle accepte, et Marinara masque le reste. D'autres services ne le signalent qu'en refusant une requête. Si le refus nomme l'un de ces réglages, Marinara renvoie le message sans lui pour que la réponse arrive quand même, puis omet ce réglage pour ce service et ce modèle à partir de ce moment. Son contrôle est masqué comme les autres. Marinara s'en souvient pendant 30 jours. Un réglage que tu ajoutes toi-même dans Custom parameters est toujours envoyé tel que tu l'as écrit.

Avec un modèle à routage automatique, qui change de modèle répondant à chaque fois, les paramètres peuvent réagir différemment d'un tour à l'autre. Épingle un seul modèle pour garder un comportement stable.

<a id="parameters-for-agents"></a>

## Paramètres des agents

Les appels des agents utilisent les **Paramètres de chat par défaut** enregistrés sur le modèle avec lequel ils s'exécutent : le modèle propre à l'agent, puis le modèle chargé de la tâche **Agents**, puis le modèle du chat. Les interrupteurs Send et les limites des modèles s'appliquent comme pour une réponse du chat. Les règles ci-dessous indiquent quand les agents utilisent les **Advanced parameters** d'un chat.

En Roleplay, le réglage **Reasoning effort** du chat et son interrupteur d'envoi s'appliquent aussi au **Prompt model** d'Illustrator. Les illustrations automatiques, les commandes du narrateur et les illustrations manuelles utilisent ce réglage si tu l'as défini. Le modèle de secours utilise son propre niveau de raisonnement enregistré s'il en a un.

- **Envoyés aux agents** : Temperature, Top P, Top K, Frequency, Presence, Reasoning effort, Verbosity, Service tier, Custom parameters, les en-têtes personnalisés et les paramètres supplémentaires que tu ajoutes sous **Settings** (Paramètres), puis **Advanced** (avancé), puis **Parameters**, comme Top A ou une seed. Un paramètre dont l'interrupteur Send est désactivé n'est pas envoyé.
- **Non envoyés aux agents** : Max output tokens, les séquences d'arrêt, les préremplissages, Thinking tags et les autres réglages de format du prompt. Chaque agent garde son propre **Max output tokens**.
- **Temperature** : un agent utilise la température enregistrée sur le modèle, ou 0,7 si aucune n'est enregistrée. Beholder utilise toujours 0, et le rédacteur de prompts d'Illustrator utilise sa propre valeur. Pendant une réponse du chat, les agents qui utilisent le modèle du chat prennent la température et les interrupteurs Send résolus par le chat. Les relances utilisent les valeurs enregistrées du modèle.
- **Reasoning effort** : le niveau que tu choisis, ou **Off**, s'applique à tous les agents de ce modèle, si le modèle l'accepte. **Use custom defaults for this model** (utiliser des valeurs par défaut propres à ce modèle) règle d'abord Reasoning effort sur **Maximum** pour la plupart des services (**Default** sur Codex) : les agents réfléchissent donc au niveau le plus élevé, ce qui est plus lent et coûte plus cher. Choisis un niveau inférieur, ou désactive son interrupteur Send, pour qu'ils réfléchissent moins. Sans niveau enregistré, les agents qui répondent en JSON demandent de désactiver la réflexion, et les autres agents conservent le réglage par défaut du modèle. Gemini 4 Argon et Carbon ne peuvent pas désactiver la réflexion : sur Google AI Studio et Vertex, leurs agents envoient donc **Medium** à la place, et ceux de Gemini 4 Hydrogen, Gemini 4 Neon et Gemini Helium envoient **High**.
- **Place supplémentaire pour la réflexion** : quand le modèle a un Reasoning effort enregistré, ou quand c'est Gemini 4 Argon, Carbon, Hydrogen ou Neon, ou Gemini Helium, Marinara ajoute de la place pour la réflexion en plus du **Max output tokens** de l'agent, dans la limite du plafond de sortie enregistré sur le modèle, de sa propre limite et du contexte libre. Un point d'accès personnalisé en bénéficie même quand il n'envoie pas le niveau.

Les packages d'agents installés suivent les mêmes valeurs enregistrées. Une valeur que le modèle enregistre et envoie remplace celle que demande le package, et tout ce qui n'est pas défini garde le réglage propre au package. Un **Reasoning effort** ou un **Max output tokens** désactivé sur le modèle n'est pas envoyé, même si le package le demande. Temperature et Verbosity démarrent désactivés : la valeur propre au package est donc conservée.

La planification d'une scène et le résumé qu'écrit **Terminer la scène** suivent les valeurs enregistrées du modèle de la même façon. La planification garde sa propre limite de 16 384 tokens de sortie, sauf si le modèle en enregistre une plus grande : une petite valeur enregistrée pour **Tokens de sortie maximum** ne coupe donc pas le plan.

## Limites de l'historique du chat

Ces réglages de **Advanced parameters** déterminent la quantité d'historique du chat que chaque prompt contient. Ils ne sont pas envoyés au modèle comme paramètres.

### Limite de messages de contexte

**Limiter les messages du contexte** (aussi affiché sous le nom **Limite de messages du contexte**) n'envoie que les N derniers messages au lieu du chat entier. Il est désactivé par défaut. Quand tu l'actives, le compteur démarre à 50, et tu peux choisir de 1 à 9 999. L'activer active aussi **Retirer les anciens messages par lots** avec une taille de lot de 10, sauf si tu as déjà défini une taille, car une limite qui retire un message à chaque réponse empêche la mise en cache du prompt de réutiliser l'historique. Un nombre plus petit réduit le coût et accélère les échanges, et l'IA se souvient de moins de choses.

Dans un chat Roleplay où **Advanced memory recall** (rappel de mémoire avancé) est activé, cette limite n'est pas utilisée. Advanced memory recall décide de la quantité d'historique envoyée avec **Maximum allowed context before compression (tokens)** (contexte maximal autorisé avant compression, en tokens). Pour envoyer moins, baisse ce réglage dans **Chat settings → Memory recall**. Voir [Advanced memory recall](../agents/advanced-memory.md).

<a id="drop-old-messages-in-steps"></a>

### Retirer les anciens messages par lots

**Retirer les anciens messages par lots** est désactivé par défaut. Quand ce réglage est activé, Marinara retire les anciens messages du prompt par lots de cette taille au lieu d'un seul par réponse. Le compteur démarre à 10, et tu peux choisir de 2 à 100.

Sans ce réglage, un long chat retire son message le plus ancien à chaque réponse une fois une limite atteinte. Le début de l'historique change alors à chaque tour, ce qui empêche la mise en cache du prompt de le réutiliser. Avec des lots de 10, l'historique garde le même début pendant environ dix nouveaux messages, puis en retire dix d'un coup. La plupart des réponses réutilisent l'historique en cache, et environ une réponse sur dix écrit un nouveau cache. Pour le reste du prompt, voir [Ordonner les sections pour la mise en cache du prompt](presets.md#order-sections-for-prompt-caching).

Ce réglage s'applique partout où d'anciens messages sont retirés :

- **Limiter les messages du contexte**.
- La taille du contexte de la connexion, quand le prompt est trop long pour y tenir.
- **Max messages** dans l'historique du chat du preset.
- Les messages résumés, quand **Masquer les messages résumés** est activé. Ici, le lot correspond au résumé lui-même : les messages résumés ne sont retirés de l'historique du chat qu'au tour où un nouveau résumé est enregistré, un tour où Past Events change de toute façon. Entre deux résumés, l'historique garde le même point de départ.

La contrepartie : juste après le retrait d'un lot, l'IA voit moins d'anciens messages que le contexte pourrait en contenir, jusqu'à la taille du lot en moins. Une taille de lot supérieure à la moitié de **Limiter les messages du contexte** est ramenée à la moitié de cette limite, pour qu'un retrait ne laisse jamais seulement quelques messages. Advanced memory recall ajuste plutôt l'historique par scènes ; ce réglage est donc masqué quand ce mode est activé.

Avec des résumés automatiques qui masquent les messages résumés, garde **Limiter les messages du contexte** au moins égal à cette somme : **Fin des messages récents**, la valeur **Tous les** du résumé, deux messages pour chaque réponse dans **Lecture en arrière**, un pour le message auquel l'IA répond, et la taille du lot. Avec 10 messages récents, Tous les à 5, Lecture en arrière à 1 et un lot de 10, cela donne 28. Une limite plus basse retire des messages entre les résumés, et chaque retrait réécrit le cache. Paramètres avancés affiche ce nombre quand la limite est inférieure.

Quand **Memory recall** est activé, les messages sont enregistrés pour le rappel dès qu'ils sortent de la limite. Avec le retrait par lots, cet enregistrement commence un lot plus tôt, pour qu'un message retiré en avance puisse quand même être rappelé.

### Exclude past reasoning

**Exclude past reasoning** (exclure le raisonnement passé) est activé par défaut. Il écarte des nouveaux prompts le raisonnement enregistré lors des tours précédents. Laisse-le activé, sauf raison précise de renvoyer l'ancien raisonnement au modèle.

Le désactiver fait apparaître **Past reasoning blocks** (blocs de raisonnement antérieurs). La valeur par défaut est 1, qui conserve le bloc de raisonnement disponible le plus récent. Une valeur de 0 inclut tous les blocs disponibles. Cela ne supprime pas les pensées enregistrées, et seul le raisonnement que le modèle actuel prend en charge peut être renvoyé.

## Image captioning

**Image captioning** (description des images) fait décrire par Marinara chaque image jointe avec des mots, à l'aide d'un autre modèle, au lieu d'envoyer l'image. Utilise-le pour les modèles qui ne voient pas les images. Il est désactivé par défaut.

1. Dans **Advanced parameters**, active **Image captioning**.
2. Choisis un modèle dans le menu déroulant **Captioning model** (modèle de description).
3. Tu peux modifier le **Prompt de description**, les instructions envoyées avec chaque image. Le bouton de réinitialisation, ou le fait de vider le champ, revient au prompt de lecture d'images commun à tout le moteur. Le prompt n'est enregistré que pour ce chat, et **Enregistrer comme valeur par défaut de la connexion** ne le copie pas.

Le champ s'affiche aussi quand l'interrupteur est désactivé mais qu'un modèle **Image reading** (lecture d'images) est défini dans l'onglet **Jobs** (tâches) du panneau **Connections** : ce modèle décrit alors les images de ce chat chaque fois que le modèle du chat ne peut pas les voir.

<a id="what-the-reading-model-is-asked"></a>

### Ce qui est demandé au modèle de lecture

Dans le panneau **Connections**, ouvre l'onglet **Jobs** (tâches), puis clique sur l'icône de curseurs à côté de **Image reading**. Tu peux aussi choisir **Image reading settings** (réglages de lecture d'images) sous la liste des modèles dans **Model for Image reading** (modèle pour la lecture d'images). Ces réglages s'appliquent à tous les chats :

- **Instructions** : le prompt système envoyé avec chaque image. Le **Prompt de description** propre à un chat le remplace.
- **Requête** : le message envoyé avec chaque image. `{{filename}}` devient le nom de fichier de l'image.
- **Longueur de réponse (tokens)** : 700 par défaut. Un modèle de raisonnement en consomme une partie pour réfléchir : laisse-lui donc plus de place (ou désactive sa réflexion) si les descriptions reviennent vides ou coupées. Une limite de **Tokens de sortie maximum** sur le modèle s'applique toujours.
- **Température** : 0,2 par défaut.

**Instructions** et **Requête** ont un bouton de réinitialisation qui remet le texte intégré. Vide **Longueur de réponse** ou **Température** pour réutiliser sa valeur intégrée. Si un modèle local décrit bien une image quand tu le lui demandes directement, mais pas via Marinara, copie le prompt système et la question que tu utilises directement dans **Instructions** et **Requête**. La réflexion intégrée du modèle (`<think>…</think>`) est retirée de la description.

Si ça n'a pas marché : quand la description échoue, parce que le modèle utilisé pour les descriptions est défaillant, a été supprimé ou ne renvoie rien, la réponse s'arrête avec l'erreur **Image captioning failed**. Marinara n'envoie pas l'image à la place. Répare ou change le modèle de description, ou désactive **Image captioning**.

## Guides associés

- [Éditeur de presets et gestionnaire de prompts](presets.md)
- [Peek prompt : voir ce que l'IA a reçu](../chats/peek-prompt.md)
- [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md)
