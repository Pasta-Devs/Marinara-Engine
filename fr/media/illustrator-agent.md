# Agent Illustrator

L'agent **Illustrator** est un agent téléchargeable qui dessine des images de tes scènes pendant que tu discutes. Ce guide explique comment l'activer, choisir un style graphique et un modèle d'image, et créer des clips. Un agent est un petit assistant IA qui tourne automatiquement pour un chat.

## Ce que fait l'agent Illustrator

L'agent Illustrator est un agent de post-traitement : il s'exécute une fois que l'IA a terminé chaque réponse. Il lit la dernière réponse et juge si le moment mérite une image. Si c'est le cas, il rédige un prompt d'image (le texte qui indique à un modèle d'image ce qu'il doit dessiner) et l'envoie à ton service d'images. Chaque image qu'il crée est enregistrée dans la **Gallery** (galerie) du chat.

Il ne dessine pas à chaque message. Après avoir créé une image, il attend par défaut 5 messages acceptés, les tiens comme ceux de l'assistant, avant de pouvoir en créer une autre. Chaque chat Roleplay peut modifier ce nombre. Faire un swipe (réponse alternative) ou régénérer une réponse ne fait pas avancer le compteur. S'il juge qu'un moment ne mérite pas d'image, il le laisse passer.

Il fonctionne dans les chats Roleplay et Game mode. Son installation ajoute aussi les selfies et les [messages vidéo](../conversation/selfies.md#video-messages) en Conversation. La configuration décrite dans ce guide concerne Roleplay. Game mode a son propre interrupteur et ses propres options (voir [Game mode](#game-mode-the-game-illustrator-toggle)).

## Avant de commencer

L'agent Illustrator rédige le prompt, mais c'est un modèle d'image distinct qui dessine l'image. Il t'en faut un. Voir [Fournisseurs de génération d'images et configuration](image-providers.md).

Tu peux lui fournir un modèle d'image de plusieurs façons.

1. Règle la tâche **Images** sur l'onglet **Jobs** (tâches) du panneau **Connections** (Connexions).
2. Ou donne à l'agent Illustrator son propre modèle d'image sur son écran **Open setup** (ouvrir la configuration).
3. Ou choisis-en un pour ce chat seulement dans la liste **Image model** (modèle d'image) de la carte Illustrator, dans **Chat settings**.

Si aucun modèle d'image n'est trouvé, l'image échoue et l'application te demande d'en choisir un.

## Activer l'agent Illustrator

Avant de commencer : installe **Illustrator** depuis **Agent organizer** (organisateur d'agents). Voir [Présentation des agents](../agents/agents-overview.md).

1. Ouvre le chat Roleplay que tu veux illustrer.
2. Ouvre **Chat settings** (réglages du chat) et repère **Agents**.
3. Active **Enable agents** (activer les agents).
4. Dans le groupe **Misc agents** (agents divers), repère **Illustrator** et ajoute-le avec le bouton plus.

Une carte **Illustrator** avec ses propres options apparaît. Les agents consomment des tokens supplémentaires et peuvent ajouter des appels au modèle à chaque tour. Les estimations de tokens ne portent que sur les instructions des agents.

<a id="game-mode-the-game-illustrator-toggle"></a>

### Game mode : l'interrupteur Game Illustrator

Game mode n'a pas de sélecteur **Prompt mode** (mode de prompt). Ouvre les **Chat settings** de la partie, trouve **Illustrator** sous **Agents** et active **Game Illustrator**. Il crée des illustrations de scène, des portraits de personnages et des arrière-plans de lieux pendant que tu joues. Ses autres options, comme **Automatic visuals** (visuels automatiques) et **Prompt model** (modèle de rédaction du prompt), apparaissent alors en dessous.

## Choisir un style graphique

Le sélecteur **Prompt mode** (libellé **Prompt** sur la carte) définit le style graphique de chaque prompt que l'agent Illustrator rédige. Un nouvel agent Illustrator démarre sur **Illustration**.

| Style | Ce qu'il dessine |
| --- | --- |
| **Illustration** | Une image de scène unique et soignée. Le style généraliste. |
| **Comic page** | Une page de bande dessinée avec cases, bulles de dialogue, cartouches et onomatopées. |
| **Colored manga** | Une scène de manga en couleur, avec bulles stylisées et onomatopées. |
| **B&W manga** | Une page de manga en noir et blanc, au trait encré et aux ombres en trames. |
| **Background** | Un lieu ou un plan d'ambiance, sans personnage. |
| **Selfie** | Un selfie dans la peau du personnage, ou un portrait pris sur le vif. |

Le rendu final dépend aussi de ton profil de style. Voir [Profils de style d'image](style-profiles.md).

Pour dessiner une seule image dans un autre style sans changer le choix du chat, tape `/illustrate template=` suivi du nom du style, par exemple `/illustrate template="Comic Page"`. Voir [Commandes slash](../chats/slash-commands.md#illustrate-and-make-artifacts).

## Choisir le modèle de rédaction du prompt

Le **Prompt model** est le modèle de texte qui écrit le prompt d'image. Il ne dessine pas. Choisis-le dans la liste **Prompt model** de la carte. La valeur par défaut est **Agent default** (valeur par défaut de l'agent) : le modèle propre à l'Illustrator si tu lui en as donné un, sinon ton modèle Agents, sinon le modèle du chat. Les images de scène de Game mode utilisent le modèle de scène, puis le modèle du chat, puis ton modèle Agents. Le champ indique le modèle qu'il va utiliser, et les selfies, les vidéos et les images créées depuis la zone de saisie utilisent le même. Choisis un autre modèle de texte si tu veux que ce soit un autre modèle qui rédige les prompts.

Le modèle d'image qui dessine l'image est celui que tu as défini dans **Avant de commencer**.

## Garder des personnages cohérents

Deux réglages de la carte aident les personnages à garder la même apparence d'une image à l'autre. Les deux sont désactivés au départ.

**Attach card appearance** (joindre l'apparence de la fiche) ajoute au prompt d'image le texte d'apparence enregistré de chaque personnage visible. Dans un chat Roleplay, c'est une liste à quatre choix.

- **Off** (désactivé)
- **Images only** (images seulement), le comportement habituel.
- **Videos only** (vidéos seulement) : un clip reçoit le texte d'apparence des personnages qu'il montre. C'est surtout utile pour un clip **Prompt only**, qui n'a pas d'image.
- **Images and videos** (images et vidéos) : les deux.

Quand ce réglage est activé, une fiche ou un persona qui utilise des **Tags d'image** envoie ces tags à la place de la prose de **Apparence**. Utilise-les quand la prose est écrite pour le narrateur mais convient mal à un modèle d'image. Garde la description complète dans l'onglet **Prose** de **Apparence** et mets une version plus courte, sous forme de tags, dans son onglet **Tags d'image**, avec **Utiliser pour les prompts d'image** coché. Si les tags sont décochés ou vides, les prompts d'image utilisent la prose. Le narrateur voit toujours la prose. Une alternative d'apparence active dans le chat utilise ses propres tags ou sa propre prose.

Les **Negative tags** d'une fiche ou d'un persona parviennent au modèle qui rédige le prompt de la même façon. Il les copie dans le négatif propre au personnage sur NovelAI, ou dans le prompt négatif de l'image quand le personnage y est seul, sauf si un tag contredit directement la scène. Avec plusieurs personnages sur un autre modèle d'image, ils restent hors du prompt négatif, qui toucherait tout le monde. Marinara n'ajoute rien par-dessus : ils ne sont donc jamais envoyés deux fois, même avec **Prompt grammar** (grammaire du prompt) réglé sur **Désactivé** (voir [Profils de style d'image](style-profiles.md#prompt-grammar-modes)).

**Send avatar references** (envoyer les avatars en référence) envoie au service d'images les avatars des personnages et des personas, ou leurs sprites, comme images de référence, pour que le modèle puisse reprendre un visage ou une tenue. Tous les services ne les acceptent pas. Dans un chat Roleplay, c'est une liste comme **Attach card appearance**. Si les vidéos sont incluses, un clip dont **First frame** (première image) vaut **Prompt only** part de l'avatar ou du sprite du personnage, et le choix s'affiche comme **Prompt only (avatar from Send avatar references)**.

Un personnage ou un persona dont **Use as reference for illustrations** (utiliser comme référence pour les illustrations) est activé, sous sa [fiche de personnage](../characters/sprites.md#character-sheet), envoie cette fiche à la place de l'avatar. La fiche part avec les illustrations même quand **Send avatar references** est désactivé. Dans ce cas, seules les fiches sont envoyées, sans avatars ni sprites. Un tel personnage n'a pas besoin de texte dans **Apparence** quand sa fiche est envoyée à un service d'image qui reprend un personnage à partir d'une image, comme NovelAI V4.5 et V5, GPT Image ou Gemini : le modèle qui rédige le prompt laisse la fiche montrer son physique.

**Reference pictures go to** (destinataires des images de référence) choisit qui reçoit les images de référence, fiches comprises :

- **Automatic** (par défaut) : le modèle d'image si sa connexion accepte les images de référence ou les confie à une autre qui les accepte, sinon le modèle qui rédige le prompt.
- **Image model** (modèle d'image) : uniquement le modèle d'image. Une connexion qui ne les accepte pas n'en reçoit aucune.
- **Prompt writer** (modèle de rédaction du prompt) : uniquement le modèle qui rédige les prompts d'Illustrator, qui les examine et décrit ce qu'il voit dans le prompt d'image.
- **Both** (les deux) : le modèle d'image et le modèle qui rédige le prompt.

Utilise l'option du modèle qui rédige le prompt pour les connexions d'image qui ne peuvent pas recevoir d'images de référence, comme Pollinations ou les modèles NovelAI antérieurs à V4.5. Il faut qu'il puisse lire les images. S'il les refuse, sa requête est renvoyée sans les images, et ce modèle n'en reçoit plus jusqu'au redémarrage du serveur. Un modèle de rédaction dont la connexion est marquée comme ne lisant pas les images n'en reçoit aucune. Lui envoyer des images coûte des tokens à chaque exécution. Au plus quatre images sont envoyées : celles des fiches nommées dans `[illustrate: characters="…"]`, ou, à défaut, celles des personnages actifs du chat et du persona, puis les images de leurs éléments de [garde-robe](../characters/wardrobe.md#reference-pictures) portés, puis les images des entrées de lorebook actives. **What to carry over from the pictures** (ce qu'il faut reprendre des images) indique ce que le modèle de rédaction copie, par exemple seulement l'apparence et pas le style graphique. Un chat Roleplay peut définir son propre choix **Reference pictures go to** sous **Send avatar references**.

Tu peux aussi garder un modèle d'image qui n'accepte pas les images de référence et laisser un second modèle dessiner les images qui en ont. Voir [Utiliser un autre modèle pour les images avec références](image-providers.md#use-another-model-for-pictures-with-references).

Dans un chat Roleplay, les images placées dans les **Reference images** (images de référence) d'une entrée de lorebook vont aussi au modèle d'image, quand l'entrée est active pour la réponse. Utilise-les pour un costume, un accessoire ou une pièce que l'image doit respecter. Aucun réglage ne les active. Seul un service d'images qui accepte les images de référence les reçoit. Arli AI, SD Web UI et Draw Things n'en reçoivent aucune, car ils partiraient de l'image de l'entrée pour créer l'image. Avec **Send avatar references** activé, elles suivent **Reference pictures go to** comme les avatars : **Prompt writer** les envoie plutôt au modèle de rédaction, après les images des personnages. Elles passent après la **Location reference image** (image de référence du lieu) de [World Maps](../agents/hierarchical-maps.md) et les avatars, avec au plus six images en tout. Une entrée dont le champ **Position** vaut **Outlet** n'envoie ses images que quand son Outlet est utilisé, et jamais depuis le bouton **Illustrate** (illustrer) de la Gallery.

<a id="control-how-often-it-draws"></a>

## Contrôler la fréquence des images

La carte Illustrator a un bouton **Open setup** qui ouvre l'écran de configuration complet. Tu y règles l'intervalle d'exécution par défaut et tu donnes à l'agent son propre modèle d'image.

Chaque chat Roleplay a son propre **Image run interval** (intervalle des images) sur la carte, dans **Chat settings** ("Messages between automatic images in this chat. 0 means only when you ask."). Un chat sans valeur définie utilise celle de l'écran de configuration, **5** par défaut. La carte affiche **Using agent default** ou **Chat override**. Appuie sur **Use agent default** (utiliser la valeur par défaut de l'agent) pour y revenir. Quand tu ajoutes l'agent Illustrator à un chat, la fenêtre d'ajout affiche le même champ et l'enregistre pour ce chat uniquement.

Règle **Image run interval** sur **0** pour passer en mode manuel uniquement. Cela arrête les exécutions automatiques, y compris les arrière-plans de scène automatiques, mais garde l'agent disponible pour les actions de la Gallery. Indique un nombre positif pour reprendre.

Pour créer une image tout de suite, ouvre **Chat settings**, déplie **Gallery** et clique sur **Illustrate**. L'agent Illustrator s'exécute une fois, sur-le-champ, et le bouton affiche **Generating...**.

## Créer des clips

Dans un chat Roleplay, **Chat settings → Agents → Illustrator** (réglages du chat → Agents → Illustrator) propose un réglage **Illustrator makes** (ce que crée Illustrator).

- **Pictures** (par défaut) : des images seulement.
- **Pictures and clips** : Illustrator peut aussi transformer une nouvelle image en court clip quand le mouvement fait tout l'intérêt du moment, par exemple une scène d'action, une poursuite ou un objet qui se brise. Cela comprend les images que le narrateur demande avec `[illustrate]`. Il décrit lui-même le mouvement, en suivant les **Video prompting instructions** (instructions de prompt vidéo) du modèle vidéo. L'image s'affiche d'abord, puis Marinara ajoute le clip au même message quand il est prêt.
- **Clips only** : partout où Illustrator afficherait une image, il affiche un court clip. L'image qu'il dessine devient l'image de départ du clip et va dans la Gallery, pas dans la réponse. Si le clip échoue, l'image s'affiche.

Les clips utilisent le modèle vidéo défini sous **Scene videos** (vidéos de scène), et chaque clip représente une requête vidéo. Sans modèle vidéo fonctionnel, Illustrator crée des images, même avec **Clips only**. Les agents personnalisés qui créent des images suivent le même réglage. Voir [Génération de vidéos de scène](scene-video.md).

**Video run interval** (intervalle des vidéos) apparaît dès qu'Illustrator crée des clips. C'est le nombre de messages, les tiens comme ceux de l'assistant, qui doivent passer après un clip avant le suivant. Il est distinct de **Image run interval**.

- Avec **Clips only**, chaque exécution produit un clip, **Video run interval** fixe la fréquence d'exécution d'Illustrator, et **Image run interval** est masqué.
- Un chat sans valeur utilise la valeur **Video run interval** de l'écran **Open setup**, ou 5.
- **0** : Illustrator ne crée aucun clip de lui-même, y compris pour les images demandées avec `[illustrate]`, qui reçoivent leur image à la place.
- Une réponse reçoit au plus le nombre de clips fixé par **Vidéos max par réponse**, sous **Paramètres → Images et vidéo → Génération de vidéos**.
- Tu peux toujours animer une image depuis la Gallery. Avec **Clips only**, le bouton **Illustrate** d'un message crée un clip.
- Un swipe d'une réponse qui a reçu un clip compte comme une nouvelle réponse et peut recevoir son propre clip. Le swipe précédent garde son clip.

**First frame**, dans la même section, détermine le point de départ de chaque clip Roleplay : les clips d'Illustrator, `/video` et le bouton **Video** de la Gallery. Les choix sont une nouvelle image d'Illustrator, l'avatar ou le sprite du personnage nommé, l'image avec l'avatar comme solution de repli, ou aucune image. Les messages vidéo de Conversation utilisent le même réglage.

- **Clips only** avec l'avatar ou sans image : aucune image n'est dessinée. Le clip est créé à partir de la scène et du mouvement décrits par Illustrator.
- **Pictures and clips** : l'image s'affiche toujours, et seul le clip part de l'avatar ou de rien.
- Aucune première image choisie : un clip ne fait jamais dessiner une image rien que pour lui. **Pictures and clips** anime l'image qu'Illustrator vient de créer. **Clips only**, `/video` et **Video** créent le clip à partir de la scène seule.

Un clip sans image propre décrit toutes les personnes qu'il nomme, y compris ton persona. L'avatar de départ est celui de la première personne nommée.

Relancer Illustrator depuis le bouton **Illustrate** d'un message suit aussi **Illustrator makes** et **First frame**.

<a id="backgrounds-and-weather"></a>

## Arrière-plans et météo

Illustrator peint aussi des arrière-plans. Sur la carte Illustrator dans **Réglages du chat → Agents** :

- **Générer les arrière-plans de scène** peint un arrière-plan quand l'histoire arrive dans un nouveau lieu, sauf si tu as déjà une image pour celui-ci.
- **Variantes météo des arrière-plans** repeint l'arrière-plan actuel selon la météo de l'histoire, en ne dessinant la pluie ou la neige animée que sur les fenêtres de la pièce.
- **Versions horaires des fonds** repeint l’arrière-plan à l’aube, de jour, au coucher du soleil ou de nuit lorsque l’heure de l’histoire change.
- **Vérifications du modèle de décision** fait vérifier chaque réponse par un modèle de décision pour détecter un nouveau lieu, une nouvelle météo ou une nouvelle heure, sans attendre l’intervalle d’exécution.

Toutes ces options sont désactivées par défaut. Voir [Variantes météo des arrière-plans](../roleplay/backgrounds.md#weather-versions-of-backgrounds).

<a id="check-pictures-with-a-decision-model"></a>

## Vérifier les images avec un modèle de décision

Avec un [modèle de décision intégré qui lit les images](../connections/decision-models.md#features-that-look-at-pictures) (Liquid d1, Valen ou Winnow), la carte Illustrator propose trois réglages supplémentaires. Tous sont désactivés par défaut, et grisés avec un ⓘ sans un tel modèle.

- **Vérification des images** examine chaque nouvelle image, version météo et selfie, et vérifie que l'image montre ce qui a été demandé. Un selfie est aussi comparé à l'avatar du personnage. **En créer une autre si elle ne correspond pas** crée une nouvelle image après un échec. **Toujours en créer deux et garder la meilleure** crée deux images et garde la meilleure. Chaque image supplémentaire est une génération d'image de plus.
- **Vérifier aussi** (sous **Vérification des images**) ajoute tes propres vérifications, une par ligne, au plus 6, par exemple `Kaelen has short red hair`. Commence une ligne par `not:` pour indiquer ce que l'image ne doit pas montrer, par exemple `not: The picture has writing or a watermark`.
- **Ne pas créer d'image si la dernière montre déjà la scène** compare la dernière image du chat à ce qui va être dessiné et évite une répétition. Les images que tu demandes sont toujours créées.
- **Réutiliser un arrière-plan de la bibliothèque qui ressemble au lieu** aide **Générer les arrière-plans de scène** : quand aucun arrière-plan de la bibliothèque ne porte le nom d'un nouveau lieu, le modèle de décision examine au plus 4 arrière-plans de la bibliothèque dont le nom partage un mot avec le lieu et en affiche un qui convient au lieu d'en peindre un nouveau. Quand ton modèle pour **Embeddings** lit les images, comme le modèle intégré Nemotron-3.5-Embed-1B, les 2 arrière-plans qui ressemblent le plus au lieu passent en premier, même si leur nom ne partage aucun mot avec lui (voir [Modèle d'embedding intégré](../connections/providers-reference.md#built-in-embedding-model)).

Dans un chat Conversation, **Vérification des images** se trouve sur la carte Illustrator pour les selfies.

Une vérification qui ne peut pas s'exécuter compte comme réussie : l'image est donc conservée.

## Plusieurs personnages avec NovelAI

Quand le modèle d'image de l'agent Illustrator est NovelAI avec un modèle V4, V4.5 ou V5, le modèle qui rédige le prompt ajoute une description de personnage pour chaque personnage visible, même quand un seul l'est. Chaque description contient l'apparence, la tenue, l'expression et la pose du personnage. Elle ne reçoit une position approximative dans l'image que lorsque la scène a une disposition claire ; sinon, NovelAI place lui-même les personnages. Marinara compare les descriptions à la liste des personnages de la scène, écarte celles qu'il ne peut pas associer et envoie les autres à NovelAI comme prompts de personnage natifs, à côté du prompt principal. Cela évite que les cheveux, les vêtements et les autres traits se mélangent entre les personnages. Les images issues du bouton **Illustrate** et de la commande `[illustrate]` d'un personnage reçoivent les mêmes descriptions.

V5 accepte jusqu'à 22 personnages. V4 et V4.5 en acceptent jusqu'à 6. S'il y a davantage de personnages visibles, les plus importants sont conservés et les autres deviennent des figurants anonymes à l'arrière-plan.

Les traits fixes viennent du champ **Appearance**. S'il contient déjà des tags Danbooru, ils sont copiés tels quels. S'il est rédigé en prose, le modèle qui rédige le prompt le convertit en tags. Les vêtements viennent de la tenue actuelle du tracker de personnages quand celui-ci tourne, convertie elle aussi en tags.

Avec **Attach card appearance** activé, ce modèle reçoit aussi le texte Appearance complet de chaque fiche et de chaque persona du chat, pour que les fiches longues ou regroupant plusieurs personnages ne soient pas tronquées. Les fiches de groupe qui décrivent plusieurs personnages sous la forme `[NAME] tags | [NAME] tags` sont listées personnage par personnage. Le modèle copie les traits fixes dans la description correspondante, considère les tags de vêtements de la fiche comme une valeur par défaut que le tracker ou la scène remplace, et ignore les personnages absents de la scène. Quand des descriptions reviennent, Marinara ajoute une ligne d'apparence au prompt principal uniquement pour un personnage visible que le modèle a laissé sans description. Quand le modèle ignore complètement les descriptions, Marinara ajoute la ligne uniquement pour les personnages qu'il a listés comme visibles, et en omet un dont les tags sont déjà dans le prompt principal.

Aucun réglage n'est nécessaire. Les descriptions n'apparaissent qu'avec NovelAI sur son propre serveur : un proxy ou un autre service n'est donc pas concerné. Avec **Vérifier les prompts d'image et de vidéo** activé, la fenêtre de vérification liste les descriptions sous le prompt principal, en lecture seule. Modifie le prompt principal comme d'habitude.

## Enregistrement dans les galeries et inspection du prompt

Dans **Settings → Images & video → Overall generations** (Paramètres → Images et vidéo → Générations en général), **Save generated images to character galleries** (enregistrer les images générées dans les galeries des personnages) est activé par défaut. Désactive-le pour ne plus ajouter les illustrations et les selfies du chat aux galeries des personnages et des personas représentés. Les images apparaissent toujours dans le chat et dans sa Gallery, et les enregistrements explicites dans une galerie fonctionnent toujours. Les entrées existantes ne changent pas. Les galeries partagent les fichiers d'images : ce réglage contrôle donc quelles galeries listent une image. Il ne supprime aucun fichier.

Pour les nouvelles illustrations NovelAI, l'inspecteur d'image affiche le prompt de scène et de style, suivi des descriptions positives des personnages, séparés par ` | `. Le prompt enregistré dans la galerie est le même.

Pour redessiner une illustration avec un prompt modifié, sans régénérer la réponse, ouvre-la et utilise **Regenerate image** (régénérer l'image). Voir [Régénérer une image](scene-backgrounds.md#regenerating-an-image).

Pour illustrer un ancien message Roleplay ou une plage de messages, utilise `/illustrate range=12` ou `/illustrate range=12-18`. Voir [Commandes slash](../chats/slash-commands.md).

## Guides associés

- [Fournisseurs de génération d'images et configuration](image-providers.md)
- [Profils de style d'image](style-profiles.md)
- [Arrière-plans de scène et galerie](scene-backgrounds.md)
- [Agents : des aides IA pour tes chats](../agents/agents-overview.md)
- [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md)
