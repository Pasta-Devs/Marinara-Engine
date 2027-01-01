# Fournisseurs de génération d'images et configuration

La génération d'images alimente les illustrations de scène, les selfies, les arrière-plans de scène ainsi que les avatars, portraits et sprites générés. Ce guide explique comment ajouter un service d'images et ce dont chaque service a besoin. Dès qu'un modèle d'images fonctionne, toutes les fonctions d'image de l'application peuvent s'en servir.

<a id="add-an-image-service"></a>

## Ajouter un service d'images

Une clé API est un code secret qu'un service te donne pour que Marinara puisse utiliser ton compte. Marinara remplit pour toi l'adresse web de chaque service : tu en saisis donc rarement une.

1. Clique sur **Connections** (Connexions) dans la barre du haut, puis sur **Add** (ajouter). La fenêtre **Add account** (ajouter un compte) s'ouvre.
2. Trouve le service. Clique sur **Image** (image) dans les filtres de type, ou saisis du texte dans **Search providers** (rechercher des fournisseurs).
3. Colle ta clé dans le champ **API key** (clé API). Les services gratuits et locaux n'en ont pas besoin. Pour un serveur que tu fais tourner toi-même, remplis le champ d'adresse.
4. Clique sur **Connect** (connecter). Marinara teste le compte.
5. Sous **Found in … — use it for:**, coche **Images**. Si le service ne fournit pas de liste de modèles, saisis l'identifiant du modèle dans la ligne. Clique sur **Done** (terminé).
6. Ouvre le modèle d'images et clique sur **Test image** (tester une image). Marinara génère une petite image de test.
7. Cocher **Images** à l'étape 5 définit aussi la tâche **Images** sur l'onglet **Jobs** (tâches) du panneau **Connections**. Pour la modifier ensuite, clique sur **Images** sur cette page.

Pour ajouter un autre modèle d'images à un compte, clique sur **⋯** dans la ligne du compte et choisis **Add model** (ajouter un modèle). La fenêtre complète est décrite dans [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

Si ça n'a pas marché : **Test image** échoue quand la clé ou l'adresse est fausse. Vérifie d'abord les deux. **Test** (tester), dans le menu **⋯** du compte, vérifie seulement que Marinara peut joindre le service. **Test image** génère une vraie image et peut consommer du crédit.

## Obtenir une image dans un chat

Une fois qu'un modèle d'images est défini pour la tâche **Images**, demande une image dans un chat.

1. Ajoute l'agent Illustrator à un chat Roleplay. Voir [Agent Illustrator](illustrator-agent.md).
2. Ouvre **Chat settings** (réglages du chat), déplie **Gallery** (galerie) et clique sur **Illustrate** (illustrer).
3. Attends la fin de **Generating...**. L'image apparaît dans la galerie.

Dans un chat Roleplay, tu peux aussi utiliser la commande `/illustrate`. Voir [Commandes slash](../chats/slash-commands.md).

## Choisir un service

Marinara remplit pour toi l'adresse de chaque service. Les services cloud demandent un compte, et la plupart une clé API. Les services gratuits ne demandent aucune clé. Les services locaux font tourner un logiciel d'image sur ton propre ordinateur.

**Pour démarrer le plus simplement :** choisis **Pollinations**. Ce service est gratuit et ne demande ni compte ni clé. Choisis plus tard un service plus puissant si tu veux de meilleures images.

| Service | Clé API | Où ça tourne |
| --- | --- | --- |
| OpenAI | Oui | Cloud |
| OpenAI (ChatGPT) | Non, via `codex login` | Cloud |
| Arli AI | Oui | Cloud |
| NovelAI | Oui | Cloud |
| OpenRouter | Oui | Cloud |
| xAI / Grok | Oui | Cloud |
| Venice.ai | Oui | Cloud |
| Z.AI | Oui | Cloud |
| Atlas Cloud | Oui | Cloud |
| fal.ai | Oui | Cloud |
| SpicyAPI | Oui | Cloud |
| NanoGPT | Oui | Cloud |
| Block Entropy | Oui | Cloud |
| RunPod Serverless (ComfyUI) | Oui | Cloud |
| Pollinations | Non | Cloud gratuit |
| Stable Horde | Facultative | Cloud gratuit |
| SD Web UI (AUTOMATIC1111 / Forge) | Non | Local |
| ComfyUI | Non | Local |
| SwarmUI | Facultative | Local |
| Draw Things | Non | Local |

**Stability AI** a arrêté son service d'images le 10 décembre 2026, et **Together AI** arrête le sien le 4 janvier 2027. **Add account** ne propose plus aucun des deux pour les images. Un compte que tu as déjà affiche la date dans son éditeur et dans **Test**. Après cette date, il ne peut plus créer d'images : choisis donc un autre service. Un serveur à toi compatible avec l'un de ces services continue de fonctionner.

Remarques sur les services simples :

- **OpenAI** : propose les modèles GPT Image. Seul GPT Image 2.6 génère des GIF en boucle. Voir [GPT Image 2.6](#gpt-image-26).
- **OpenRouter** : de nombreux modèles d'image avec un seul compte. Marinara lit dans la liste d'OpenRouter ce que chaque modèle accepte et envoie la taille, le rapport d'aspect et autant d'images de référence que le modèle en accepte. Un modèle qui a des **Custom parameters** garde le format de requête qu'il avait avant : tes paramètres restent donc valables. Seule une image à arrière-plan transparent utilise le nouveau format.
- **xAI / Grok** : utilise Grok Imagine.
- **NanoGPT** : un agrégateur ; utilise donc sa liste de modèles. Marinara envoie à chaque modèle les tailles que NanoGPT indique pour lui, par exemple `1.5k` avec un rapport d'aspect au lieu de `1344x768`, et seulement autant d'images de référence que le modèle en accepte. Si un modèle refuse un prompt négatif, Marinara dessine l'image sans prompt négatif et inscrit un avertissement dans le log du serveur.
- **Pollinations** : le moyen le plus rapide d'essayer la génération d'images. Aucun compte n'est nécessaire.
- **Stable Horde** : un réseau alimenté par la communauté. Une clé API gratuite donne à tes requêtes une meilleure priorité dans la file d'attente.
- **SD Web UI** et **Draw Things** : démarre le logiciel avec son interface applicative activée. Marinara traite Draw Things comme un serveur AUTOMATIC1111 (l'application tourne sur macOS ou iOS).
- **Block Entropy** : Marinara n'a pas de gestionnaire dédié et envoie donc des requêtes compatibles OpenAI. La compatibilité n'est pas confirmée. Teste-le avec **Test image** avant de compter dessus.

Si tu renseignes toi-même l'adresse d'un compte **OpenAI**, **xAI / Grok** ou **OpenAI-compatible**, saisis celle que donne la documentation du service. Marinara ajoute `/images/generations` à la fin, ou `/images/edits` quand il envoie des images de référence, et conserve une chaîne de requête comme `?api-version=…`. Une adresse sans chemin, comme `https://example.com`, reçoit `/v1/images/generations`. Une adresse qui se termine déjà par `/images/generations` ou `/images/edits` est utilisée telle quelle, sa dernière partie passant de l'une à l'autre selon les besoins. Deux exceptions : une adresse NanoGPT comme `https://nano-gpt.com/api/v1` aboutit au `/v1/images/generations` de NanoGPT, et un modèle d'image Gemini sur un compte **OpenAI-compatible** passe plutôt par `/chat/completions` sur cette adresse.

## Services à configuration particulière

### GPT Image 2.6

GPT Image 2.6 fonctionne avec un compte **OpenAI**. **GPT Image 2.6 Flare** est le modèle le plus rapide. **GPT Image 2.6 Sunburst** offre une meilleure qualité et des résultats plus cohérents d'une édition à l'autre. Les deux acceptent les mêmes tailles et les mêmes arrière-plans transparents que GPT Image 2.5, et **Image quality** (qualité d'image) monte jusqu'à **Max**.

Le modèle planifie chaque image avant de la dessiner. Pour qu'il planifie moins, ajoute `{"complexity": "low"}` ou `{"complexity": "medium"}` dans les **Custom parameters** (paramètres personnalisés) du modèle d'images. La valeur par défaut est `high`. Une complexité plus élevée peut prendre plus de temps et, lors d'une édition, changer davantage que ce que tu as demandé.

GPT Image 2.6 peut aussi générer un court GIF en boucle. Marinara n'en demande un que là où une fonctionnalité ou un agent téléchargé propose des GIF :

| Limite | Valeur |
| --- | --- |
| Compte | **OpenAI** avec une clé API |
| Modèles | GPT Image 2.6 Flare ou Sunburst |
| Images du GIF | De 2 à 12, 9 par défaut |
| Durée d'une image | De 20 à 2 000 ms, 200 ms par défaut |
| Taille d'une image | Environ 0,66 mégapixel : 816x816 en carré, 608x1088 en portrait |
| Images envoyées | Aucune. Un GIF est dessiné à partir du seul prompt |
| Arrière-plan transparent | Non |

OpenAI autorise davantage d'images, mais ne publie pas le nombre de pixels qu'un GIF peut contenir : Marinara s'en tient donc à 12 petites images. **OpenAI (ChatGPT)**, **OpenRouter**, **NanoGPT** et les autres services ne peuvent pas générer de GIF. Marinara refuse ces requêtes avant d'envoyer quoi que ce soit : tu ne paies donc rien. Marinara envoie les requêtes de GIF à un compte **OpenAI-compatible** (compatible OpenAI) de la même façon qu'à OpenAI.

Un GIF qui échoue n'est jamais remplacé par une image fixe. Si le service répond avec une image fixe, la requête échoue. Le modèle **If it fails** (en cas d'échec) de la tâche **Images** n'est essayé que s'il peut générer des GIF.

> **Avertissement :** OpenAI ne publie pas le prix d'un GIF. Attends-toi à ce qu'un GIF coûte le prix de plusieurs images, et une image fixe renvoyée à la place est facturée elle aussi.

### OpenAI (ChatGPT)

Ce service utilise ton forfait ChatGPT au lieu d'une clé API : les images ne demandent donc aucun crédit de l'API OpenAI.

1. Sur l'ordinateur qui fait tourner Marinara, installe le CLI Codex et lance `codex login` une fois. C'est la même identification que celle du compte de chat ChatGPT. Voir [Connexions par abonnement Claude, ChatGPT et Grok](../connections/subscription-clis.md#openai-chatgpt).
2. Choisis **OpenAI (ChatGPT)**. Il n'y a ni clé ni adresse à remplir. Marinara remplit le modèle `gpt-image-2`, celui que Codex utilise pour les images.

**Test**, dans le menu **⋯** du compte, vérifie seulement que Marinara peut lire ton identification Codex. **Test image** génère une vraie image, qui compte dans tes limites d'images ChatGPT. Ce service ne peut pas générer de GIF, même avec un identifiant de modèle GPT Image 2.6. Avec des images de référence, Marinara envoie une requête d'édition qui en contient jusqu'à 16. ChatGPT peut renvoyer une taille en pixels différente : Marinara indique donc aussi le rapport d'aspect voulu dans le prompt. Ce service passe par le point d'accès image de ChatGPT qu'utilise Codex, et non par l'API publique d'OpenAI : OpenAI peut donc le modifier sans prévenir.

### Arli AI

Ce service fait tourner des modèles Stable Diffusion hébergés. Un modèle est obligatoire : saisis le nom du modèle d'image Arli AI que tu veux. Il utilise les mêmes champs **Local image defaults** (valeurs par défaut des images locales) que SD Web UI (voir [Local Image Defaults](#local-image-defaults-per-connection)). La première image de référence sert d'image de départ. Ce service sert uniquement aux images. Pour les modèles de chat Arli AI, voir [Fournisseurs d'IA pris en charge](../connections/providers-reference.md#arli-ai).

### NovelAI

NovelAI se concentre sur le style anime. Avec les modèles V4, V4.5 et V5, Marinara envoie des prompts de personnage natifs pour les storyboards, les scènes de l'Illustrator et les images de Professor Mari, un par personnage visible, même quand un seul personnage est visible. Un prompt de personnage n'inclut une position que lorsque la scène a une disposition claire ; sinon, NovelAI place lui-même les personnages. Les images de référence précises fonctionnent sur les modèles V4.5 et V5.

`nai-diffusion-5-full-medium` correspond à V5 Full avec le niveau d'effort Medium de NovelAI. NovelAI fixe lui-même les étapes, l'échantillonneur, la planification du bruit et le recalibrage du guidage de ce modèle, et n'accepte pas que tu indiques du contenu indésirable : Marinara omet donc tes valeurs pour ces réglages, ainsi que ton prompt négatif.

### Venice.ai

Marinara passe par le point d'accès image natif de Venice, désactive le floutage optionnel du mode sûr de Venice et convertit les dimensions demandées vers le format de taille de chaque modèle. La politique de Venice ou les limites du modèle peuvent malgré tout refuser une requête.

### Z.AI

Utilise une clé API Z.AI générale. Les clés GLM Coding Plan et l'adresse `/api/coding/paas/v4` ne fonctionnent pas pour les images. Choisis **GLM-Image** ou **CogView 4**. Marinara convertit le rapport d'aspect en une taille prise en charge par le modèle et télécharge le résultat temporaire dans le stockage local. Ce service fait uniquement du texte vers image et n'envoie pas d'images de référence.

### Atlas Cloud

Marinara charge le catalogue actuel des modèles texte-vers-image et image-vers-image d'Atlas Cloud. S'il n'y arrive pas, il affiche une liste de départ (Nano Banana, Gemini Flash Image, FLUX 1.1 Pro). Tu peux toujours saisir l'identifiant exact d'un modèle. Les tâches sont asynchrones : Marinara lance la tâche, puis interroge Atlas Cloud jusqu'à ce que l'image soit prête. Avant chaque requête, Marinara lit la liste des entrées publiée pour le modèle et envoie le rapport d'aspect, la résolution et les images de référence sous la forme que le modèle accepte. Les images de référence sont envoyées aux modèles d'édition, image-vers-image, référence-vers-image et Kontext. Pour en utiliser avec Nano Banana 3 ou FLUX 3.1, choisis l'identifiant de modèle qui se termine par `/edit`.

### fal.ai

Crée une clé API sur [fal.ai](https://fal.ai/dashboard/keys). La liste de départ propose FLUX.1, FLUX 3.1, Nano Banana 3 et Muse Image 2. Tu peux saisir l'identifiant d'un autre point d'accès texte-vers-image dont l'entrée et la sortie sont compatibles. **Test**, dans le menu **⋯** du compte, vérifie uniquement la configuration. **Test image** envoie une vraie requête et consomme du crédit fal.ai.

Marinara envoie le prompt et les dimensions, puis télécharge la première image renvoyée. Les prompts négatifs sont ajoutés sous forme de texte. Utilise **Custom parameters** pour les options du modèle, comme `seed`, `num_inference_steps` ou `image_size`. Ce service utilise des requêtes synchrones texte-vers-image, n'envoie pas d'images de référence et ne reprend pas les tâches interrompues. Voir la [référence API](https://fal.ai/models/fal-ai/flux/schnell/api) du modèle.

### SpicyAPI

Crée une clé dans la [console SpicyAPI](https://spicyapi.ai/console/keys) et choisis **SpicyAPI**. Marinara remplit le modèle `alibaba/z-image-spicy-pro/text-to-image`. Tu peux saisir un autre identifiant, comme `bytedance/seedream-5.0-pro/text-to-image`. **Test**, dans le menu **⋯** du compte, lit la liste des modèles : cela ne coûte donc rien. **Test image** crée une vraie image et consomme ton solde.

Choisis le service **SpicyAPI**. N'utilise ni **OpenAI** ni un compte compatible OpenAI avec une adresse SpicyAPI. L'adresse de style OpenAI de SpicyAPI ne gère que le texte.

Chaque modèle prend ses propres paramètres. Marinara demande à SpicyAPI lesquels le modèle accepte et n'envoie que ceux-là, sous la forme la plus proche qu'il propose (rapport d'aspect, largeur et hauteur, ou taille fixe). Si un modèle n'a pas de champ de prompt négatif, le prompt négatif est ajouté à la fin du prompt. Utilise **Custom parameters** pour les autres options, comme `seed`, `resolution` ou `loras`.

Chaque image est une tâche. Marinara attend, revient vérifier au bout d'une minute environ, puis télécharge le résultat. Si la connexion tombe, il reprend la même tâche au lieu d'en payer une nouvelle. Les modèles d'édition (identifiants qui se terminent par `/edit`) reçoivent tes images de référence. SpicyAPI accepte jusqu'à 1 Mo par image et 2 Mo par requête : Marinara réduit donc les images plus grandes et laisse de côté celles en trop qui ne tiennent pas.

### SwarmUI

SwarmUI peut répartir le travail de ComfyUI dans sa propre file d'attente. Un serveur local sans comptes ne demande aucune clé. Si ton serveur exige un compte, colle un Swarm Auth token dans **API key**. La liste des modèles affiche les modèles de ton serveur SwarmUI.

Le champ **ComfyUI workflow (optional)** peut rester vide. Laisse-le vide pour utiliser les propres réglages d'image de SwarmUI, ou colle un workflow (voir plus bas). Active **Save images in SwarmUI** (enregistrer les images dans SwarmUI) dans **Local image defaults** pour garder aussi chaque image dans le dossier de sortie de SwarmUI. Marinara conserve sa propre copie dans tous les cas.

### Services locaux sur ton réseau

`localhost` désigne l'ordinateur qui fait tourner Marinara. Les serveurs d'images locaux installés sur cet ordinateur fonctionnent sans réglage supplémentaire. Si le serveur tourne sur un autre ordinateur de ton réseau, utilise l'adresse de cet ordinateur. Pour un serveur d'images **OpenAI-compatible** installé là, autorise aussi les adresses du réseau local dans la configuration du serveur. Voir la [référence de configuration du serveur](../CONFIGURATION.md).

Quand un service renvoie une URL au lieu des données de l'image, Marinara télécharge les URL de CDN publiques en appliquant ses contrôles habituels sur les requêtes sortantes. Une URL de résultat privée ou en loopback n'est acceptée que si son schéma, son nom d'hôte et son port correspondent exactement à ceux du service d'images configuré. Depuis cette origine, les redirections ne peuvent pas basculer vers un autre service local. Si un proxy local range les résultats sur une autre origine privée, règle-le pour qu'il serve ces fichiers depuis la même origine que son API d'images.

## Modifier une image existante

Ouvre une image dans une galerie et choisis **Regenerate image** (régénérer l'image). Pour un avatar, clique sur **Edit** (modifier) dans la section **Basics** de l'éditeur d'un personnage ou d'un persona. Sélectionne un modèle d'image, puis choisis **Edit image** (modifier l'image). Les contrôles dépendent du service sélectionné :

| Service | Modification de toute l'image | Modification par masque peint |
| --- | --- | --- |
| NovelAI natif | Oui | Oui |
| SD Web UI (AUTOMATIC1111 / Forge) | Oui | Oui |
| Draw Things | Oui | Non |

Modifie le prompt et la valeur **Strength** (intensité), puis choisis **Apply edit** (appliquer la modification). Quand les outils de masque sont disponibles, peins la zone à redessiner et choisis **Inpaint image** (retoucher par inpainting). **Noise** (bruit) et **Reuse original seed** (réutiliser la graine d'origine) ne sont disponibles qu'avec NovelAI natif. Les autres services permettent toujours une régénération ordinaire avec un prompt modifié.

Les modifications partent de l'image affichée, qui leur sert de toile. Passer à un service qui ne prend pas en charge les masques efface le masque peint. La modification d'un avatar reste un aperçu tant que tu ne choisis pas **Use as avatar** (utiliser comme avatar).

## JSON de workflow ComfyUI et RunPod

Pour **ComfyUI**, **SwarmUI** et **RunPod Serverless (ComfyUI)**, un champ **ComfyUI workflow (optional)** ou **(required)** apparaît. Colles-y un JSON de workflow exporté depuis ComfyUI avec **Save (API Format)**, **Export (API)** ou **Export to API**, selon ta version de ComfyUI. Il est facultatif pour ComfyUI et SwarmUI, et obligatoire pour RunPod, qui demande ton jeton d'API RunPod comme clé API, un **RunPod endpoint ID** (identifiant du point d'accès RunPod) et le workflow.

Place ces placeholders, des marqueurs de texte, dans le workflow, là où Marinara doit insérer une valeur :

- `%prompt%` et `%negative_prompt%` pour les prompts.
- `%width%`, `%height%` et `%seed%` pour la taille et la graine aléatoire.
- `%model%`, `%steps%`, `%cfg%`, `%sampler%`, `%scheduler%` et `%denoise%` pour les réglages de génération.
- `%reference_image%` et `%reference_image_01%` à `%reference_image_04%` pour les données des images de référence.
- `%reference_image_name%` et `%reference_image_name_01%` à `%reference_image_name_04%` pour téléverser les images de référence et insérer leurs noms de fichier dans un nœud LoadImage de ComfyUI.

`%prompt%` est le plus important. L'éditeur t'avertit quand il manque. Pour ComfyUI, un champ vide utilise un workflow par défaut intégré. Pour SwarmUI, il utilise les propres réglages de SwarmUI. RunPod n'a aucun workflow par défaut : le workflow y est donc obligatoire. Les trois acceptent jusqu'à 4 images de référence en base64 brut. Les placeholders de téléversement par nom de fichier fonctionnent avec ComfyUI et RunPod, pas avec SwarmUI.

La marche à suivre complète pour l'export, des exemples, les règles de guillemets, les images de référence, les workflows propres à un personnage, l'accès réseau et le dépannage sont détaillés dans [Configurer un workflow ComfyUI](comfyui.md).

<a id="local-image-defaults-per-connection"></a>

## Local Image Defaults, connexion par connexion

Un panneau **Local image defaults** apparaît sur un modèle d'images pour **SD Web UI (AUTOMATIC1111 / Forge)**, **ComfyUI**, **NovelAI**, **Draw Things**, **Arli AI**, **SwarmUI** et **RunPod Serverless (ComfyUI)**. Draw Things et Arli AI affichent les champs de SD Web UI. SwarmUI et RunPod affichent les champs de ComfyUI. Ces réglages ne s'appliquent que lorsque ce modèle génère une image. **Reset** (réinitialiser) rétablit les valeurs intégrées.

Chaque service a un champ **Seed** (graine aléatoire). La valeur -1 attribue une graine aléatoire à chaque image. Tout autre nombre sert de graine à chaque fois. Les autres champs dépendent du service.

| Service | Champ | Par défaut |
| --- | --- | --- |
| AUTOMATIC1111 / Forge | Steps | 20 |
| AUTOMATIC1111 / Forge | CFG scale | 7 |
| AUTOMATIC1111 / Forge | Sampler | Euler a |
| AUTOMATIC1111 / Forge | Img2img denoise | 0.6 |
| ComfyUI | Steps | 20 |
| ComfyUI | CFG scale | 7 |
| ComfyUI | Sampler | euler_ancestral |
| ComfyUI | Scheduler | normal |
| ComfyUI | Denoise | 1 |
| NovelAI | Steps | Automatique |
| NovelAI | Prompt guidance | Automatique |
| NovelAI | Sampler | k_euler_ancestral |
| NovelAI | Noise schedule | karras |

Chaque service a aussi les champs **Prompt prefix** (préfixe de prompt) et **Negative prefix** (préfixe négatif). Le texte saisi là est ajouté au début de chaque prompt de ce modèle. AUTOMATIC1111 / Forge et ComfyUI ont un champ **Clip skip**. AUTOMATIC1111 / Forge ajoute un interrupteur **Restore faces**. ComfyUI ajoute un interrupteur qui téléverse une minuscule image de remplacement quand aucune image de référence n'est fournie, ce qui ne compte que pour les workflows personnalisés contenant des placeholders d'image de référence. NovelAI ajoute **Guidance rescale** et **UC preset**.

Les champs **Steps** (étapes) et **Prompt guidance** (guidage du prompt) de NovelAI sont vides par défaut, ce qui signifie **Automatic** (automatique) : Marinara envoie la valeur par défaut que NovelAI prévoit pour le modèle, affichée dans le champ vide. Cela fait 23 étapes, avec un guidage de 7 sur V5, de 5 sur V4.5 et de 5,5 sur V4. Saisis un nombre pour utiliser ta propre valeur. Vide le champ pour revenir à la valeur automatique.

NovelAI propose aussi le réglage **Jeu de données de décors pour les arrière-plans**, désactivé par défaut. Quand il est activé, les images d'arrière-plan (arrière-plans des galeries des personnages et des personas, arrière-plans de scène du chat et d'Illustrator, images de lieux de la galerie du chat et arrière-plans de jeu) commencent par le tag `background dataset` de NovelAI sur les modèles V4.5 et V5. Le jeu de données d'arrière-plans de NovelAI tend vers un rendu photographique : laisse donc ce réglage désactivé si tes arrière-plans doivent correspondre à un chat de style anime.

<a id="transparent-backgrounds"></a>

## Arrière-plans transparents

Les sprites et les planches de stickers ou d'emojis rendent mieux sur un arrière-plan transparent. Chaque modèle d'image a un réglage **Fonds transparents** qui indique s'il peut en dessiner un :

- **Automatique** (par défaut) utilise ce que Marinara sait du modèle. Il affiche **Automatique (pris en charge)** pour GPT Image 1, 1.5, 2.5 et 2.6 sur OpenAI, OpenRouter ou OpenAI (ChatGPT), pour NovelAI V5 (Full ou Curated) sur le service de NovelAI lui-même, ainsi que pour Nano Banana 3, Riverflow Pro 2.5 et versions ultérieures, MAI Image 2.7 et Seedream 5.0 et 5.5 sur OpenRouter. Il affiche **Automatique (non pris en charge)** pour tous les autres, y compris GPT Image 2.
- **Pris en charge** : le modèle ou le workflow renvoie des images avec un véritable arrière-plan transparent, par exemple un workflow ComfyUI qui supprime l'arrière-plan avant l'enregistrement.
- **Non pris en charge** : utilise toujours la couleur unie que Marinara retire, même avec un modèle qui pourrait faire mieux.

Quand le modèle dessine des images transparentes, les sprites et les planches lui demandent ce type de fond et conservent le résultat exactement tel qu'il a été dessiné. Sinon, le modèle reçoit la consigne de dessiner un fond uni vert, magenta ou cyan, que Marinara retire. Quel que soit le réglage, une image reçue avec un fond transparent n'est jamais nettoyée à nouveau. Une image renvoyée sur fond uni par un modèle qui prend en charge la transparence est laissée telle quelle et signalée à l'étape de vérification des sprites, où **Appliquer le nettoyage** permet de supprimer ce fond.

Marinara envoie à NovelAI ses propres tags, `transparent background, alpha transparency`, sans la consigne de fond uni utilisée en dernier recours, qu'un modèle à tags interpréterait comme un élément à peindre.

Un serveur compatible avec OpenAI qui a besoin de sa propre option de transparence peut la recevoir via **Paramètres personnalisés**, par exemple `"background": "transparent"`.

## La prise en charge des images de référence varie selon le service

Une image de référence est une image existante que tu envoies avec ton prompt, pour que la nouvelle image garde le visage d'un personnage ou un style graphique.

| Service | Images de référence |
| --- | --- |
| OpenAI | Jusqu'à 16, modèles GPT Image uniquement. Aucune pour un GIF |
| OpenAI (ChatGPT) | Jusqu'à 16 |
| NovelAI | Jusqu'à 16, modèles V4.5 et V5 uniquement |
| xAI / Grok | Jusqu'à 3 |
| NanoGPT | Jusqu'à 3, dans la limite du modèle. Aucune pour les modèles texte-vers-image |
| ComfyUI, RunPod Serverless (ComfyUI), SwarmUI | Jusqu'à 4, via les placeholders du workflow |
| Arli AI, SD Web UI, Draw Things | Première image uniquement, en image vers image |
| Atlas Cloud | Uniquement les modèles qui modifient des images, jusqu'à la limite du modèle |
| SpicyAPI | Modèles d'édition uniquement, jusqu'à la limite du modèle, réduites pour tenir |
| OpenRouter | Jusqu'à la limite qu'OpenRouter indique pour le modèle |
| Venice.ai, Z.AI | Non pris en charge pour le texte vers image |
| Pollinations, Stable Horde, fal.ai | Non pris en charge |

La référence précise de NovelAI fonctionne sur les modèles V4.5 et V5, comme `nai-diffusion-4-5-full` ou `nai-diffusion-5-full`. Sur un modèle plus ancien, Marinara génère l'image sans les références et inscrit un avertissement dans le journal du serveur. V5 n'a pas de fidélité au style : il ignore donc **Style fidelity (V4.5 only)**. Chaque référence coûte le prix fixé par NovelAI, soit 5 Anlas par image, pour chaque image générée.

Pour limiter ce coût, règle **Reference pictures per image** (images de référence par image) dans les réglages NovelAI de la connexion. Laissé vide, ce champ n'impose aucune limite. La référence de style compte dans cette limite. Quand une image de chat (Illustrator, selfies, Regenerate) a plus de références que la limite, Marinara retire d'abord les images de lorebook, puis le lieu de Maps, puis les images de tenue, et garde le plus longtemps les images propres aux personnages. Pour les autres fonctionnalités qui utilisent cette connexion, comme le Game mode et les packages d'agents, Marinara garde les premières images de la liste et retire les autres. Une limite de 0 n'envoie aucune référence.

**Reference strength** (intensité des références), dans les mêmes réglages, indique à quel point une image suit ses références. Sur V5, elle va jusqu'à 5, et NovelAI dit qu'une intensité assez élevée donne souvent les meilleurs résultats : elle vaut donc 2 par défaut. Augmente-la quand tes personnages ne se ressemblent pas. Baisse-la quand les images copient la pose ou l'expression d'une référence, ce qui arrive avec des valeurs très élevées. V4.5 va jusqu'à 1 : un nombre plus grand y compte comme 1. Elle s'applique à toutes les images de référence sauf la référence de style, qui a sa propre **Style strength** (intensité du style).

Sur V5, les images de chat (Illustrator, selfies, Regenerate) indiquent à NovelAI à quoi sert chaque référence. Un avatar, une Character sheet ou une image de transformation montre qui est le personnage : l'option **Prefer same outfit** (préférer la même tenue) est donc désactivée pour cette image, et les vêtements du prompt l'emportent. Elle est activée pour une image de tenue portée, afin que la tenue reste. Une image marquée **Only the outfit** (uniquement la tenue) dans la garde-robe est envoyée comme référence Outfit de NovelAI, qui prend les vêtements et pas le visage. Cela fonctionne mieux quand le prompt nomme les vêtements, même en un ou deux mots : sans vêtements dans le prompt, NovelAI copie tout de même la tenue des références. Les images de lieu et de lorebook gardent leurs réglages habituels.

**Character references without their art style** (références de personnage sans leur style artistique) envoie ces images comme référence Character de NovelAI plutôt que Character & Style : les images transmettent donc qui est le personnage et ce qu'il porte, tandis que les tags de style de ton prompt définissent le rendu. Cela vaut aussi pour les images d'avatar envoyées quand tu génères une tenue dans la garde-robe d'un personnage, et pour les personnages dessinés par des packages d'agents comme Otome Hearth. Cette option est désactivée par défaut et ne s'applique qu'à V5.

<a id="use-another-model-for-pictures-with-references"></a>

## Utiliser un autre modèle pour les images avec références

Certains modèles d'image dessinent bien à partir du texte seul. D'autres reprennent un visage ou une tenue à partir d'images de référence. Tu peux utiliser les deux : un modèle dessine tes images ordinaires et confie à l'autre toutes les images avec références.

Avant de commencer, ajoute les deux modèles. Voir [Ajouter un service d'images](#add-an-image-service).

1. Dans **Connections**, ouvre le modèle d'image qui dessine tes images ordinaires.
2. Sous **Connection for pictures with references** (connexion pour les images avec références), choisis l'autre modèle d'image.
3. Clique sur **Save** (enregistrer).

L'autre modèle dessine désormais toutes les images demandées avec une image de référence : un avatar ou une fiche de personnage, une tenue, une image issue d'une entrée de lorebook ou d'un lieu, ou une image existante que tu demandes à Professor Mari de modifier. Il utilise ses propres réglages, ses propres **Image prompting instructions** (instructions pour les prompts d'image) et son propre profil de style. Un profil de style choisi pour le chat garde la priorité. La galerie enregistre le nom du modèle qui a dessiné l'image. Une image sans image de référence reste sur le premier modèle.

Si ça n'a pas marché : une ligne sous le champ t'indique quand l'autre modèle n'accepte pas les images de référence. Le premier modèle dessine alors toutes les images, comme quand **This connection** (cette connexion) est sélectionné ou après la suppression de l'autre modèle.

Le réglage ne s'applique pas dans ces cas :

- **Regenerate image** garde le modèle qui a dessiné l'image, ou utilise celui que tu y choisis.
- **Edit image** et **Inpaint image** utilisent le modèle que tu y sélectionnes.
- Quand **Send avatar references** (Envoyer l'avatar en référence) est désactivé, le prompt est écrit avec les **Image prompting instructions** du premier modèle, même si une fiche de personnage est jointe et que l'autre modèle dessine.
- Certains agents téléchargés demandent leurs images directement : le premier modèle les dessine donc toutes.
- Le réglage **Connection for pictures with references** de l'autre modèle est ignoré.

<a id="queue-media-generation-requests"></a>

## Mettre les requêtes d'images et de vidéos en file d'attente

L'interrupteur **Mettre en file les requêtes d'image et de vidéo** se trouve dans **Paramètres → Images et vidéo → Générations en général**. Il est activé par défaut.

Quand il est activé, Marinara envoie les tâches d'image à chaque compte d'images une par une, et les tâches de vidéo à chaque compte de vidéos une par une, dans des files séparées. Une image et une vidéo pour le même compte peuvent s'exécuter en même temps. Ces files s'appliquent à toutes les fonctionnalités qui demandent des images ou des vidéos : l'Illustrator, les trackers, les commandes, la galerie, les ressources de Game mode et les agents téléchargés comme Slurp. Deux modèles qui ont la même adresse et la même clé API partagent une file. Des comptes différents s'exécutent toujours en même temps. NovelAI bénéficie aussi d'une courte pause entre deux tâches, et quand il répond qu'il est occupé, Marinara attend et réessaie deux fois.

Garde-le activé pour les services qui refusent deux requêtes simultanées. Désactive-le seulement si ton service gère beaucoup de requêtes à la fois et que tu veux aller plus vite.

## Guides associés

- [Configurer un workflow ComfyUI](comfyui.md)
- [Agent Illustrator](illustrator-agent.md)
- [Profils de style d'image](style-profiles.md)
- [Arrière-plans de scène et galerie](scene-backgrounds.md)
- [Selfies](../conversation/selfies.md)
- [Fournisseurs d'IA pris en charge](../connections/providers-reference.md)
