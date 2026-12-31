# Génération de vidéos de scène

Une vidéo de scène est un court clip MP4 de la scène. Elle peut animer une image de la galerie : l'image devient la première image du clip et l'IA ajoute le mouvement. En Roleplay, elle peut aussi être créée à partir du récit seul. Ce guide explique comment configurer un service vidéo, créer des clips depuis la galerie et en Game mode, et modifier les réglages vidéo.

Les vidéos de scène fonctionnent dans les chats Roleplay et Game mode. Les chats Conversation envoient plutôt des messages vidéo. Voir [Messages vidéo](../conversation/selfies.md#video-messages).

Game mode et **Animate illustration** (animer l'illustration) partent toujours d'une image : génère ou téléverse donc une image d'abord. En Roleplay, `/video` et le bouton **Video** (vidéo) de la galerie suivent le réglage **First frame** (première image) d'Illustrator. Sans première image choisie, ils n'ont besoin d'aucune image.

Les vidéos de scène demandent un modèle vidéo, pas un modèle d'image. Les clips terminés sont enregistrés avec le chat et affichés dans la galerie, où tu peux les épingler, les télécharger ou les visionner.

## Configurer un service vidéo

1. Clique sur **Connections** (Connexions) dans la barre du haut, puis sur **Add** (ajouter). La fenêtre **Add account** (ajouter un compte) s'ouvre.
2. Clique sur **Video** dans les puces de type et choisis un service. Les services sont listés ci-dessous.
3. Colle la clé API – un code secret, un peu comme un mot de passe – d'un service cloud. ComfyUI en local n'en a pas besoin. SwarmUI n'a besoin d'un Swarm Auth token que si ton serveur exige un compte.
4. Clique sur **Connect** (connecter). Sous **Found in … — use it for:** (trouvé, à utiliser pour), coche **Video**. Si la ligne contient un champ vide, saisis l'identifiant du modèle. Clique sur **Done** (terminé). NanoGPT n'a pas de modèle par défaut : choisis-en un dans sa liste. Pour ComfyUI et SwarmUI, le champ peut rester vide. N'y saisis un modèle que si ton workflow utilise `%model%`.
5. Ouvre le modèle vidéo et clique sur **Test video** (tester la vidéo) pour le vérifier.

Chaque service remplit une adresse par défaut et, le cas échéant, un modèle par défaut. NanoGPT n'a pas de modèle par défaut : choisis-en un.

| Service vidéo | Modèle par défaut | Notes |
| --- | --- | --- |
| **Google Gemini** | `gemini-omni-1.2-flash` | Fait tourner Gemini Omni via l'API Gemini. |
| **xAI / Grok** | `grok-imagine-video-1.5` | Grok Imagine vidéo via l'API Videos de xAI. |
| **OpenRouter** | `google/veo-3.1` | Liste les modèles vidéo qu'OpenRouter propose aujourd'hui. |
| **NanoGPT** | aucun, à choisir | Les modèles vidéo via NanoGPT. |
| **Atlas Cloud** | `google/veo3.1/text-to-video` | Modèles hébergés texte-vers-vidéo et image-vers-vidéo. |
| **Seedance 2.0** | `seedance-2-0` | Modes texte, première image, et première et dernière image. |
| **Kling** | `kling-4.5-preview` | Les modèles propres à Kling, avec une clé API de Kling. |
| **ComfyUI** | défini par le workflow | Workflows vidéo WAN et autres, en local, au format API. |
| **SwarmUI** | défini par le workflow | Workflows vidéo ComfyUI via ton serveur SwarmUI. |

Le 22 octobre 2026, Google a arrêté ses modèles Veo et `gemini-omni-flash-preview`. Si ton modèle vidéo Google porte encore l'un de ces noms, ouvre-le et choisis `gemini-omni-1.2-flash`.

Pour **ComfyUI**, utilise `http://127.0.0.1:8188` et colle un workflow vidéo au format API dans **ComfyUI workflow (required)**. Voir [Configuration des workflows ComfyUI](comfyui.md#comfyui-video-workflows) pour les placeholders et les nœuds de sortie.

Pour **SwarmUI**, Marinara remplit `http://127.0.0.1:7801`. Colle un workflow vidéo au format API dans **ComfyUI workflow (required)**. SwarmUI ne peut pas utiliser les placeholders `%reference_image_name%` : utilise donc `%reference_image%`. Si ton serveur exige un compte, colle un Swarm Auth token dans **API key** (clé API).

<a id="make-it-the-default-video-model"></a>

### En faire le modèle vidéo par défaut

Pour utiliser un modèle vidéo quand un chat n'a pas le sien, règle la tâche **Video** sur l'onglet **Jobs** (tâches) du panneau **Connections**. Dans les Chat settings et dans l'assistant de configuration d'une partie, elle apparaît sous le nom **Default video provider** (fournisseur vidéo par défaut). Sans modèle de chat ni modèle par défaut, les actions vidéo t'avertissent pour que tu en choisisses un.

### Instructions pour les prompts vidéo

Chaque modèle vidéo a un champ **Video prompting instructions** (instructions pour les prompts vidéo). Un prompt, c'est le texte que Marinara envoie à l'IA. Indique à l'IA qui écrit tes prompts vidéo ce qu'attend ton modèle vidéo, comme les mouvements de caméra, la longueur du prompt ou le son. Ce champ guide les animations de la galerie en Roleplay, les messages vidéo en Conversation et l'option **Image-aware shot planning** (planification des plans à partir de l'image) de Storyboard. Si l'IA en recopie une phrase entière dans le prompt, Marinara retire cette phrase. Les vidéos de scène de Game mode, les clips d'appel et les expressions animées écrivent leurs prompts séparément et l'ignorent.

### Réglages vidéo par défaut de chaque modèle

Un modèle vidéo a un panneau **Video defaults** (réglages vidéo par défaut) pour la durée de clip, le format d'image et la résolution par défaut. Ces valeurs l'emportent sur la durée de repli valable pour toute l'application.

Durée par défaut, plage de durée, format d'image et résolution de chaque service :

- Gemini Omni : 10 s, de 3 à 15 s, 16:9, 720p.
- xAI / Grok : 10 s, de 1 à 15 s, 16:9, 720p.
- OpenRouter : 10 s, 16:9, 720p. Le panneau propose les durées et les résolutions qu'OpenRouter indique pour le modèle. Pour un modèle absent de la liste d'OpenRouter, il propose de 1 à 60 s.
- Atlas Cloud : 8 s, de 1 à 60 s, 16:9, 720p.
- Seedance 2.0 : 5 s, de 4 à 15 s, 16:9, 720p.
- Kling : 10 s, 16:9, 1080p. Le panneau propose les durées et les résolutions du modèle choisi. Voir [Modèles Kling](#kling-models).
- ComfyUI et SwarmUI : 5 s, de 1 à 60 s, 16:9, 720p.

<a id="seedance-reference-frames"></a>

### Images de référence de Seedance

Seedance doit récupérer ton image de référence via un lien web public. Un serveur Marinara local n'en a pas : une installation locale simple demande donc une étape de plus.

1. Ouvre le modèle Seedance.
2. Active **Upload Seedance reference frames temporarily** (téléverser temporairement les images de référence Seedance). L'image est envoyée vers un lien public temporaire.
3. Facultatif : règle **Temporary link lifetime** (durée de vie du lien temporaire). La valeur par défaut est de 12 heures.

Si ton serveur Marinara a déjà une adresse publique, tu peux plutôt définir une variable d'environnement. Voir la [Référence de configuration du serveur](../CONFIGURATION.md).

## Créer une vidéo depuis la galerie

Les chats Roleplay et Game mode peuvent créer des vidéos de scène depuis la galerie. Ouvre **Chat settings** et déplie **Gallery**. La galerie comporte un onglet **Images** et un onglet **Videos**, chacun avec un compteur. C'est la galerie du chat, pas celle d'une fiche de personnage (voir [Galeries de personnages et de personas](../characters/galleries.md)).

### En Roleplay

Le bouton **Video**, dans la rangée d'actions en haut de la galerie, crée un clip de la dernière réponse, comme `/video`. Ajoute une description après `/video` pour préciser ce que le clip doit montrer.

- **First frame** : suit le réglage **First frame** d'Illustrator. Il s'agit d'une nouvelle image d'Illustrator de la dernière réponse (dessinée d'abord, puis animée), de l'avatar ou du sprite du personnage, ou d'aucune image. Si aucune n'est choisie, le clip est créé à partir du récit seul.
- **Avatar** : le clip part de la première personne que ta description nomme, y compris ton persona. Tu peux utiliser une partie d'un nom si personne d'autre ne la partage, en l'écrivant avec une majuscule ("Lena" pour "Dr. Lena Kowalski"). Si ta description ne nomme personne, le clip part du personnage du chat.
- **Relecture** : si **Vérifier les prompts d'image et de vidéo** est activé, tu peux d'abord relire et modifier le prompt du clip.
- **Contexte** : l'IA lit autant de messages récents qu'Illustrator pour une image (le réglage **Context size** (taille du contexte) d'Illustrator, sous **Agent budget** (budget de l'agent) sur son écran de configuration).
- **Sans image** : quand le clip part d'aucune image ou d'un avatar, l'IA décrit elle-même la scène. Ses instructions sont **Roleplay clip director** (réalisation des clips Roleplay), sous **Paramètres → Images et vidéo → Remplacements de prompt → Modèles de prompt vidéo**.

Le clip terminé se lit directement sous la dernière réponse, même si l'image vient d'une réponse plus ancienne. Les clips ne s'ouvrent pas d'eux-mêmes dans une fenêtre flottante. Pour en faire flotter un, utilise **Pin video to chat** (épingler la vidéo au chat) sous **Videos**. Retire un clip d'un message avec son bouton **X**. Le clip reste dans la galerie.

### En Game mode

Avant de commencer : active **Enable scene videos** sous **Chat settings → Agents → Illustrator** (réglages du chat → agents → Illustrator). Dans une nouvelle partie, ce réglage est désactivé et, tant qu'il l'est, la galerie n'affiche aucun bouton vidéo.

1. Vérifie que la partie a une illustration de scène. Utilise **Illustrate** (illustrer) pour en créer une. Le clip part de la plus récente.
2. Clique sur **Video** dans la rangée d'actions en haut de la galerie.
3. Si **Vérifier les prompts d'image et de vidéo** est activé (**Paramètres → Images et vidéo → Générations en général**), relis ou modifie le prompt et clique sur **Generate** (générer). Annuler ne lance aucune requête.
4. Le bouton affiche **Generating...** et une bannière indique que la génération de vidéo est en cours.
5. Une fois terminé, le clip apparaît sous **Videos**.

S'il n'y a aucune illustration, Marinara affiche "Generate a scene illustration before generating a scene video." Crée-en une, puis réessaie. Pour animer une image que tu as téléversée, voir [Animer une image](#animate-one-picture).

<a id="animate-one-picture"></a>

### Animer une image

1. Ouvre l'onglet **Images**.
2. Passe le pointeur sur l'image.
3. Clique sur **Animate illustration**, l'icône de pellicule.

Quand la relecture des prompts est activée, une fenêtre affiche le prompt compilé exact, la durée, le format d'image et la résolution pour cette image. Ta modification ne vaut que pour ce clip. En Roleplay, l'IA qui planifie le mouvement lit autant de messages récents qu'Illustrator, jusqu'à la réponse à laquelle l'image appartient. Ses instructions réutilisables sont **Roleplay gallery animation director** (réalisation des animations de galerie Roleplay), sous **Paramètres → Images et vidéo → Remplacements de prompt → Modèles de prompt vidéo**.

Chaque clip sous **Videos** se lit directement dans la page, avec sa durée et le nom du modèle. Utilise **Pin video to chat** ou **Download scene video** (télécharger la vidéo de scène). Sans clip, l'onglet affiche **No videos yet**.

## Choisir un service

Les neuf services créent tous de courts clips à partir de ton image.

- **Google Gemini** : Gemini Omni, de 3 à 15 secondes en 720p ou 1080p.
- **xAI / Grok** : de 1 à 15 secondes, avec une limite de longueur de prompt plus basse que la plupart des autres.
- **OpenRouter** : de nombreux modèles vidéo avec un seul compte. Marinara lit dans la liste d'OpenRouter ce que chaque modèle accepte et ajuste ta durée à la plus proche de cette liste. Si le modèle ne propose pas ta résolution, Marinara prend celle juste au-dessus. Il envoie ton image comme première image ou comme image de référence, selon ce que le modèle accepte.
- **NanoGPT** : de 1 à 60 secondes, sans modèle par défaut.
- **Atlas Cloud** : charge le catalogue vidéo actuel d'Atlas Cloud, avec les modèles image-vers-vidéo en premier, chacun avec son tarif de départ par seconde de vidéo produite. Si le chargement échoue, Marinara propose les modèles de départ Veo 3.1 et Seedance 2.0. Tu peux saisir l'identifiant exact d'un modèle. Les limites du modèle s'appliquent toujours.
- **Seedance 2.0** : de 4 à 15 secondes, avec les modes première image et première et dernière image. Il lui faut un lien public vers ton image de référence.
- **Kling** : de 3 à 45 secondes, selon le modèle. Voir [Modèles Kling](#kling-models).
- **ComfyUI** : en local, via ton workflow au format API. Marinara téléverse l'image de référence directement quand le workflow utilise `%reference_image_name%`.
- **SwarmUI** : en local, via ton workflow et ton serveur SwarmUI. L'image de référence entre via `%reference_image%`.

Les tâches vidéo sont lentes. Le service lance la tâche, puis Marinara patiente et vérifie jusqu'à ce que le clip soit prêt. Un clip peut prendre plusieurs minutes. Les gros modèles WAN locaux peuvent avoir besoin de plus que les 30 minutes par défaut. Augmente **Video generation** (génération de vidéos) dans **Settings → Advanced → Request timeouts** (Paramètres → Avancé → Délais d'attente des requêtes) et redémarre Marinara.

### Différences entre les modèles Atlas Cloud

Les modèles Atlas Cloud n'acceptent pas tous les mêmes réglages. Avant chaque requête, Marinara lit le schéma d'entrée publié du modèle sur `static.atlascloud.ai` et y adapte tes valeurs par défaut.

- Marinara place l'image source dans le champ d'image utilisé par le modèle.
- Marinara ajuste la durée du clip à la durée proposée la plus proche. Pour un modèle limité à 5 ou 10 secondes, une valeur par défaut de 8 secondes devient 10.
- Si le modèle ne propose pas ta résolution, Marinara prend celle juste au-dessus, ou la plus haute du modèle quand il n'y en a aucune au-dessus. Les modèles qui attendent une taille en pixels reçoivent le `width*height` le plus proche pour ton format d'image et ta résolution.
- Marinara omet les réglages que le modèle ne prend pas en charge : les valeurs par défaut du modèle s'appliquent.

Le log – le journal du serveur – énumère chaque valeur modifiée sur une ligne qui commence par `[video-gen/atlas-cloud] fitted request`. Si le schéma ne peut pas être lu, Marinara envoie la même requête générale qu'auparavant.

Choisis un modèle image-vers-vidéo pour les vidéos de scène. Un modèle texte-vers-vidéo n'a pas de champ d'image : il ignore ton image et crée à partir du prompt un clip sans rapport, ce que le log du serveur signale. **Test video** envoie un simple dégradé comme première image quand le modèle exige une image : les modèles image-vers-vidéo peuvent ainsi réussir le test.

De nombreux modèles Atlas Cloud ont leurs propres entrées, comme `negative_prompt`, `seed`, `generate_audio`, `shot_type`, `enable_prompt_expansion` ou des listes de LoRA.

1. Ouvre le modèle Atlas Cloud et choisis ou saisis un modèle.
2. Déplie **Video defaults**, puis **Atlas Cloud setup** (configuration Atlas Cloud).
3. Cherche **Model options** (options du modèle) sous les réglages de durée, de format d'image et de résolution.

Le haut de **Model options** liste les durées, résolutions, dimensions d'image et formats d'image que le modèle accepte. Un modèle texte-vers-vidéo affiche aussi un avertissement. Chaque option reprend le nom et la description d'Atlas Cloud, et commence sur **Model default** (valeur par défaut du modèle), avec la valeur par défaut entre parenthèses. Une option laissée sur **Model default** n'est pas envoyée. Modifie-en une pour envoyer ta valeur avec chaque vidéo de ce modèle, y compris **Test video**. Les entrées de type liste ou objet, comme les LoRA, se saisissent en JSON.

Les choix sont enregistrés pour chaque modèle. **Reset model options** (réinitialiser les options du modèle) les efface pour le modèle actuel. Clique sur **Save** (enregistrer) pour conserver tes modifications. Si une option enregistrée ne correspond plus au modèle, Marinara l'omet et la nomme dans la ligne du log.

<a id="kling-models"></a>

### Modèles Kling

**Kling** crée des clips via l'API de Kling elle-même, avec ta propre clé API. Crée la clé sur [kling.ai/dev/api-key](https://kling.ai/dev/api-key). Une ancienne paire formée d'une clé d'accès et d'une clé secrète ne fonctionne pas.

L'API de Kling se paie avec des unités que tu achètes à l'avance, sur la [page des tarifs de Kling](https://kling.ai/dev/pricing). Un abonnement à l'application Kling ne les comprend pas.

| Modèle | Durée | Résolution | Images |
| --- | --- | --- | --- |
| `kling-4.5-preview` | de 3 à 45 s | 480p, 1080p | Première et dernière image |
| `kling-4.0` | de 3 à 30 s | 720p, 1080p | Première et dernière image |
| `kling-4.0-flash` | de 3 à 20 s | 720p | Première image |
| `kling-3.0-turbo` | de 3 à 15 s | 720p, 1080p | Première image |

- Si le modèle ne propose pas ta durée ou ta résolution, Marinara prend la plus proche parmi celles qu'il propose.
- Un clip qui part d'une image garde le format de cette image. Le réglage du format d'image sert aux clips sans image.
- `kling-3.0-turbo` lit des prompts de 2 500 caractères au maximum. Marinara raccourcit un prompt plus long.
- **Connect**, ainsi que **Test** (tester) dans le menu **⋯** du compte, vérifient ta clé API et ne coûtent rien. **Test video** crée un clip et consomme des unités.

## Créer une vidéo dans Game assets

Game mode propose un second endroit pour créer une vidéo de scène : **Game assets** (ressources de jeu). Clique sur son bouton en forme de dossier, près du coin supérieur droit du chat. Il s'ouvre dans une fenêtre sur ordinateur, et dans un panneau sur toute la largeur sur téléphone. Si tu l'as déplacé dans Chat settings, ouvre plutôt la section **Game assets** à cet endroit.

1. Ouvre **Game assets**.
2. Clique sur **Generate video** (générer une vidéo), décrit par "Generate a scene video from the latest illustration".
3. Le clip le plus récent s'y lit dès qu'il est prêt.

**Generate video** apparaît quand **Enable scene videos** est activé. Il reste inactif tant qu'il n'y a pas une illustration de scène et un modèle vidéo, celui de la partie ou le modèle **Video** par défaut. Dans la galerie, tu peux voir "Choose a video generation connection in Game settings first." (choisis un modèle vidéo pour la partie ou définis un modèle par défaut) ou "Generate a scene illustration before generating a scene video." Si un clip échoue, le panneau affiche "Scene video generation failed." Réessaie, et vérifie ta clé si l'échec se répète.

## Choisir un modèle vidéo pour un chat

Chaque chat choisit son propre modèle vidéo sur la carte **Illustrator**, sous **Chat settings → Agents → Illustrator → Scene videos** (réglages du chat → agents → Illustrator → vidéos de scène).

- **Roleplay** : **Scene videos** ("Generate manual MP4 scene videos from gallery images") n'a qu'une commande, la liste des modèles vidéo.
- **Game mode** : active d'abord **Enable scene videos** (activer les vidéos de scène). Dans une nouvelle partie, cette option est désactivée. **Scene videos** ("Generate MP4 scene videos from game illustrations") apparaît alors en dessous, avec davantage de commandes. La liste des modèles vidéo choisit le modèle. **Game video prompt** (prompt vidéo de Game) est le modèle de prompt qui décide de la façon dont l'image s'anime. La valeur intégrée par défaut est **Cinematic scene video**. Pour changer son texte, modifie **Game video** sous **Settings → Images & video → Prompt overrides → Video prompt templates**.

**Game video prompt** pilote les vidéos manuelles de la galerie et de Game assets en Game mode. Les animations de la galerie en Roleplay utilisent plutôt **Roleplay gallery animation director**. L'agent Storyboard a son propre **Storyboard video prompt** (prompt vidéo de Storyboard) par défaut. Chaque chat peut le remplacer sous **Chat settings → Agents → Storyboards**. Réinitialiser ramène à la valeur par défaut de l'agent Storyboard.

Quand tu crées un chat Game mode, l'assistant de configuration propose un sélecteur de modèle vidéo à l'étape **Features** (fonctionnalités), une fois **Illustrator** activé.

## Réglages de génération de vidéos

Certains réglages vidéo par défaut valent pour toute l'application. Ouvre **Paramètres → Images et vidéo** et repère **Video generation** ("Set default clip lengths for Game, Gallery, and Calls").

- **Default scene video length** (durée par défaut des vidéos de scène) : ne sert que si le modèle vidéo sélectionné n'a pas de durée propre. La valeur par défaut est de 10 secondes. La plage va de 1 à 60.
- **Modèles de prompt vidéo**, dans la section **Remplacements de prompt** du même onglet : modifie les prompts vidéo réutilisables. **Roleplay gallery animation director** définit les instructions envoyées au modèle de prompt avant un clip de galerie Roleplay. Sa variable `${durationSeconds}` devient la durée du clip.
- **Vidéos max par réponse** : le nombre de messages vidéo que les personnages de Conversation peuvent envoyer dans une réponse, et le nombre de clips qu'Illustrator ajoute à une réponse Roleplay. La valeur par défaut est 3. La plage va de 1 à 10. Chaque personnage de Conversation en envoie au maximum un. Cette limite compte dans les chats de groupe et quand tu demandes plusieurs vidéos à la fois. Augmente-le pour laisser davantage de personnages envoyer un clip. Diminue-le pour économiser des requêtes. Les clips au-delà de la limite sont ignorés. `/video` et le bouton **Video** de la galerie ne comptent pas.
- **Animated expression length** (durée des expressions animées) relève des sprites de portrait animés. Voir [Expressions animées](animated-expressions.md).

## Les storyboards

L'agent Storyboard téléchargeable transforme une scène en une suite d'images-clés et peut les animer avec ton modèle vidéo. Voir le [Guide de l'agent Storyboard](../game/storyboard.md). Pour un workflow LTX 2.3 dans ComfyUI, voir [Storyboards LTX 2.3 en Game mode](ltx-2-3-storyboards.md).

## Dépannage

### "Choose a video generation connection"

Ton chat n'a pas de modèle vidéo et il n'y a pas de modèle par défaut. Ouvre **Chat settings → Agents → Illustrator → Scene videos** et choisis-en un, ou [définis un modèle par défaut](#make-it-the-default-video-model). En Game mode, active d'abord **Enable scene videos** au même endroit. Si la liste est vide, ajoutes-en un sous **Connections**.

### "Generate a scene illustration before generating a scene video"

En Game mode, le bouton **Video** a besoin d'une illustration de scène. Utilise **Illustrate** pour en créer une, ou clique sur **Animate illustration** sur une image que tu as déjà. Roleplay peut créer un clip à partir du récit seul quand aucune première image n'est choisie.

### La vidéo met longtemps à arriver

C'est normal. Google, xAI, OpenRouter, NanoGPT, Atlas Cloud, Seedance et Kling lancent tous une tâche, et Marinara attend qu'elle se termine. Un clip peut prendre plusieurs minutes.

### Seedance n'arrive pas à lire l'image de référence

Seedance a besoin d'un lien public vers ton image. Sur un serveur local, active **Upload Seedance reference frames temporarily** sur le modèle Seedance. Voir [Images de référence de Seedance](#seedance-reference-frames).

### Kling refuse un clip

Le message commence en général par la raison, en mots simples, suivie du message d'origine de Kling. Si tes unités sont épuisées ou expirées, achètes-en d'autres sur la [page des tarifs de Kling](https://kling.ai/dev/pricing). Si Kling refuse l'image, utilises-en une dont chaque côté mesure au moins 300 pixels.

### Une requête vidéo échoue sans cesse

Vérifie que le compte a une clé API valide et l'accès à la vidéo. Ouvre le compte dans **Connections** et confirme la clé et le modèle. Pour les délais d'expiration du serveur, voir la [Référence de configuration du serveur](../CONFIGURATION.md).

## Guides associés

- [Expressions animées](animated-expressions.md)
- [Guide de l'agent Storyboard](../game/storyboard.md)
- [Les storyboards LTX 2.3 en Game mode](ltx-2-3-storyboards.md)
- [Les fournisseurs d'IA pris en charge](../connections/providers-reference.md)
- [Référence de configuration du serveur](../CONFIGURATION.md)
