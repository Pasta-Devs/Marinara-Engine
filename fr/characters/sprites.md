# Sprites de personnage (expressions et corps entier)

Un sprite est une image de ton personnage pour une humeur donnée, comme joyeux ou triste. Marinara l'affiche en surimpression au-dessus de la scène du chat. Tu peux téléverser les tiens, les générer avec l'IA, nettoyer leur arrière-plan et régler leur affichage.

Avant de commencer : nomme chaque fichier d'après l'humeur, par exemple `happy.png`, pour que Marinara puisse le choisir. Dans un chat Roleplay, les sprites demandent aussi que l'agent **Expression Engine** (une aide qui choisit le sprite) soit activé. Voir [Comment les sprites s'affichent dans le chat](#how-sprites-show-up-in-your-chat).

Il existe deux types de sprite :

- **Facial expressions** (expressions du visage) : des portraits pour des humeurs comme joyeux, triste ou en colère.
- **Full-body** (corps entier) : des images en pied pour des poses comme au repos, en marche ou en position de combat.

Les sprites s'affichent à l'écran en mode Roleplay et en Game mode, pas dans les chats Conversation. Tu peux les téléverser depuis n'importe quel mode, car les sprites d'un personnage sont disponibles dans tous les chats. Un persona possède la même partie **Sprites**, qui fonctionne de la même manière.

## Trouver les sprites

1. Ouvre un personnage (ou un persona) dans son éditeur.
2. Ouvre la section **Images**, puis clique sur **Sprites** en haut.
3. En haut, choisis une catégorie : **Facial expressions**, **Full-body** ou **Clips**.

Les sections ci-dessous traitent de **Facial expressions** et de **Full-body**. **Clips** relève de la fonctionnalité d'appel et apparaît une fois celle-ci installée. Voir [Appels audio et vidéo en Conversation](../conversation/calls.md).

<a id="upload-your-own-sprites"></a>

## Téléverser tes propres sprites

Tu peux téléverser des images PNG, JPEG, GIF, WebP, AVIF et SVG. Les fichiers PNG transparents donnent le meilleur résultat, car la zone vide autour du personnage reste transparente. Une image de remplacement invalide est refusée, et le sprite enregistré reste en place.

### Téléverser un ou plusieurs sprites

1. Ouvre **Images → Sprites** et choisis **Facial expressions** ou **Full-body**.
2. Clique sur **Add sprites** (ajouter des sprites).
3. Clique sur **Upload images** (téléverser des images), ouvre ton dossier et sélectionne ses images. Tu peux en sélectionner plusieurs à la fois.
4. Dans la boîte de dialogue **Import images** (importer des images), clique sur **Import** (importer). **Cancel** (annuler) n'ajoute rien.

<a id="upload-a-whole-folder"></a>

Chaque nom de fichier devient le nom du sprite (son libellé). Ouvre un sprite pour le renommer plus tard. Les nouveaux sprites apparaissent dans la grille, hors de tout dossier. Les sous-dossiers ne sont pas parcourus : pour téléverser un dossier entier, ouvre-le dans le sélecteur de fichiers et sélectionne toutes ses images. Utilise **New folder** (nouveau dossier) pour organiser les sprites importés.

Pour ajouter un sprite d'expression courante, clique sur un nom à côté de **Ajout rapide :** dans **Ajouter des sprites** et choisis l'image.

Si ça n'a pas marché : un import échoué ou partiel signale l'échec au lieu d'annoncer une réussite avec zéro image. Vérifie les types de fichier ci-dessus.

<a id="name-variants"></a>

### Variantes de nom

| Nom de fichier | Ce qu'il signifie |
| --- | --- |
| `happy_01.png`, `happy_blush.png` | Deux images joyeuses. Commence les deux noms par `happy_`. |
| `happy_pajamas.png` | Joyeux, en pyjama. Mets d'abord l'humeur, puis la tenue. |
| `angry_formalwear_soaked_01.png` | En colère, en tenue habillée, trempé. Un nombre final indique seulement une autre version de la même image. |

L'agent Expression Engine voit à la fois l'expression (`happy`) et le nom complet (`happy_pajamas`). Si aucun sprite ne porte tous les mots, c'est le dernier mot qui est retiré en premier : en l'absence de `happy_pajamas_wounded`, Marinara se rabat sur `happy_pajamas`, puis sur n'importe quel sprite happy.

<a id="how-sprites-show-up-in-your-chat"></a>

## Comment les sprites s'affichent dans le chat

Tu choisis quand et comment les sprites apparaissent dans les réglages du chat, pas dans l'éditeur de personnage.

### Mode Roleplay

L'agent Expression Engine pilote les sprites en Roleplay. Un agent est une aide qui fonctionne en parallèle des réponses. Voir [Agents : des aides IA pour tes chats](../agents/agents-overview.md). L'Expression Engine lit l'humeur de chaque message et choisit le sprite d'expression correspondant. Ajoute-le au chat, et installe-le depuis **Agent organizer** si tu ne l'as pas. Voir [Référence des agents téléchargeables](../agents/built-in-agents.md#expression-engine).

Pour que les sprites apparaissent, toutes ces conditions doivent être réunies :

- L'agent Expression Engine est activé pour le chat.
- Au moins un personnage, ou le persona, est désigné comme porteur de sprites.
- Au moins une source de sprites est activée.

Ouvre **Chat settings → Agents** (réglages du chat → Agents) et repère la carte **Expression Engine** :

- **Sprite source** (source des sprites) vaut **Expressions**, **Full-body** ou les deux. Les deux sont activées par défaut, et au moins une doit le rester.
- **Expression avatars** (avatars d'expression) remplace le petit avatar du message par le sprite d'expression correspondant. Cette option est désactivée par défaut et ne fonctionne qu'en Roleplay.
- **Only show active sprites** (n'afficher que les sprites actifs) n'affiche que les personnages du dernier résultat terminé, et garde les sprites actuels visibles pendant la production du résultat suivant.

### Game mode

En Game mode, un sprite en pied s'affiche automatiquement pour le personnage qui parle ou qui combat. Tu n'as pas besoin de l'Expression Engine, seulement de sprites en pied pour ce personnage. Voir [Game mode : premiers pas](../game/getting-started.md).

Un PNJ qui porte exactement le nom d'une de tes fiches de personnage affiche lui aussi les sprites de cette fiche, sans rejoindre ton équipe. Cela ne fonctionne que si une seule fiche porte ce nom. Un PNJ présent dans ton équipe en tant que personnage propre au jeu n'en affiche aucun. Voir [Recruter et retirer des membres de l'équipe](../game/party-and-npcs.md#recruit-and-remove-party-members).

### Déplacer et redimensionner les sprites

Dès qu'un porteur de sprites est activé, la carte **Expression Engine** affiche **Sprite layout** (disposition des sprites).

1. Clique sur **Arrange** (disposer), puis fais glisser chaque sprite à l'endroit voulu.
2. Clique sur **Done** (terminé).

**Reset** (réinitialiser) efface tes positions et rétablit la disposition automatique. **Default side** (côté par défaut) vaut **Left** ou **Right**, et démarre sur Left. Le changer retourne ta disposition actuelle. **Apply to** (appliquer à) permet de régler la disposition pour tous les personnages ou pour un seul.

Quatre curseurs règlent la taille et la transparence. **Expression size** et **Full-body size** vont de 5 % à 200 %. **Expression opacity** et **Full-body opacity** vont de 0 % à 100 %. Les tailles et les opacités démarrent à 100 %.

<a id="generate-sprites-with-ai"></a>

## Générer des sprites avec l'IA

Avant de commencer : ajoute une connexion de génération d'images. Pour les sprites animés, il te faut aussi une connexion vidéo. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

1. Ouvre **Add sprites** et clique sur **Generate sprite** (générer un sprite). La fenêtre **Generate sprites** s'ouvre.
2. En haut, choisis une source : **Expressions (portrait)** ou **Full-body**.
3. Choisis une connexion dans **Image generation connection** (connexion de génération d'images).
4. Si tu veux, ajoute des **Images de référence**, ou coche une case pour utiliser l'avatar actuel ou la [fiche de personnage](#character-sheet) comme référence. Jusqu'à quatre images sont envoyées, et chaque case cochée compte pour une. Quand le personnage a déjà des sprites, **Utiliser un sprite enregistré comme image de référence** est activé : son visage au repos (neutre s'il en existe un) accompagne la requête, pour que les nouveaux sprites ressemblent à ceux que tu as.
5. Remplis le champ **Appearance description** (description de l'apparence). Il est obligatoire, sauf si **Use the character sheet as a reference** (utiliser la fiche de personnage comme référence) est coché.
6. Si tu le souhaites, active **Fond de sprite transparent**. Marinara rend l'arrière-plan transparent. Un modèle qui dessine des images transparentes reçoit cette demande, et ses contours sont conservés exactement tels qu'ils ont été dessinés. Tout autre modèle dessine un fond uni vert, magenta ou cyan, différent des couleurs du champ **Description de l'apparence**, et Marinara le retire. La ligne sous la case indique quel comportement s'applique. Les modèles qui dessinent des images transparentes sont définis sur la connexion : voir [Arrière-plans transparents](../media/image-providers.md#transparent-backgrounds).
7. Règle **Expression count** (nombre d'expressions), ou **Pose count** (nombre de poses) pour le corps entier, et choisis les expressions ou les poses à créer.
8. Facultatif, pour les expressions : coche **Signaler les visages qui ne correspondent pas à leur expression**. Un [modèle de décision qui lit les images](../connections/decision-models.md#features-that-look-at-pictures) examine chaque visage après sa création et marque ceux qui pourraient ne pas correspondre à leur expression avec **À vérifier**, pour que tu puisses les décocher ou les redessiner. Chaque visage prend un peu de temps. Sans un tel modèle, la case est grisée.
9. Clique sur **Generate** (générer).

À l'arrivée des images, active ou désactive chacune d'elles, renomme-la et recadre-la. Enregistre ensuite les images sélectionnées dans les sprites du personnage. Si exactement un sprite enregistré de cette catégorie porte le libellé généré, l'enregistrement remplace son image et conserve son dossier et son identifiant. Un sprite que tu as renommé pour lui donner un autre libellé n'est pas remplacé. Si le même libellé figure dans plusieurs dossiers, remplace à la main le sprite que tu vises.

Dans la source **Full-body**, si le personnage a déjà des expressions en portrait, coche **Match existing expression sprites** (accorder aux sprites d'expression existants) pour créer des poses en pied qui correspondent à chaque nom d'expression.

La génération peut prendre quelques minutes, davantage sur les services lents. Patiente plutôt que de tout recommencer. Sur certains appareils, comme certaines installations Android, la génération de sprites par IA et le nettoyage d'arrière-plan ne sont pas disponibles. Le bouton est désactivé et Marinara affiche la raison.

### Portraits animés

Dans la source **Expressions (portrait)**, **Generate animated portraits** (générer des portraits animés) crée de courts clips animés et transforme chacun en sprite GIF qui tourne en boucle. Un GIF est un fichier image qui joue une courte animation. Cette option utilise une connexion vidéo au lieu d'une connexion d'images. Voir [Expressions animées](../media/animated-expressions.md).

## Nettoyer l'arrière-plan des sprites

Un sprite rend mieux quand seul le personnage apparaît. Les sprites générés utilisent la transparence native quand le modèle la prend en charge. Sinon, Marinara retire une couleur de fond unie et adaptative avec un bord adouci, et efface cette couleur des cheveux, des tissus et des autres pixels partiellement transparents. Les anciens sprites sur fond blanc fonctionnent toujours.

Une image qui a déjà un arrière-plan transparent n'est jamais nettoyée à nouveau : supprimer à nouveau l'arrière-plan ne ferait que rendre flous des contours déjà nets. Quand un modèle qui dessine des images transparentes renvoie tout de même une image sur fond uni, Marinara la laisse telle quelle et le signale à l'étape de vérification. Clique sur **Appliquer le nettoyage** pour supprimer ce fond, ou garde les images telles quelles.

### Nettoyer un sprite à la main

Ouvre l'aperçu du sprite et clique sur le bouton en forme de baguette pour le nettoyer. L'éditeur de nettoyage te permet d'effacer l'arrière-plan, de repeindre certaines zones et de vérifier le résultat sur des fonds sombre, clair et en damier. Tu peux annuler, revenir à l'original et appliquer tes modifications une fois terminé.

### Nettoyer plusieurs sprites d'un coup

1. Clique sur **Sélectionner** et choisis des sprites.
2. Clique sur **Clean backgrounds** (nettoyer les arrière-plans).
3. Règle le curseur **Cleanup strength** (intensité du nettoyage), de **Soft** à **Aggressive**, sur une échelle de 0 à 100. Il démarre à 35. Une valeur élevée retire davantage d'arrière-plan, mais risque de mordre sur le personnage.
4. Clique sur **Nettoyer N sprites** (N est le nombre de sprites sélectionnés).

Marinara conserve une copie de sécurité. Une ligne indique "Last cleanup has a restore point", avec **Undo cleanup** (annuler le nettoyage). Clique dessus pour remettre chaque sprite concerné dans son état d'avant.

Le nettoyage fonctionne sur les formats PNG, JPG, JPEG, WEBP et AVIF. Il ne fonctionne pas sur GIF ni SVG.

Le nettoyage automatique examine d'abord l'image. Le nettoyage intégré, rapide, traite les fonds de couleur unie et les anciens fonds blancs. Si la bordure n'est pas uniforme, Marinara peut se rabattre sur le module d'IA facultatif de suppression d'arrière-plan, s'il est installé. Pour une scène chargée, ou un sujet dont les couleurs ressemblent à celles de l'arrière-plan, l'éditeur manuel reste l'option la plus sûre.

## Gérer les sprites

Ouvre un sprite pour en voir l'aperçu et les actions.

- **Frame** (recadrer) recadre l'image pour placer le personnage où tu le souhaites.
- **Download** (télécharger) enregistre le fichier du sprite.
- **Replace** (remplacer) téléverse une nouvelle image sous le même nom.
- **Renommer** modifie son libellé, jusqu'à 160 caractères, et conserve son identifiant de fichier et son URL : les références existantes à l'image continuent donc de fonctionner.
- **Dossier** permet de choisir un dossier, ou **Aucun dossier**, sans glisser-déposer.
- **Delete** (supprimer) supprime ce sprite après confirmation. Pour en supprimer plusieurs, utilise **Sélectionner**, puis **Supprimer la sélection**.

<a id="folders-and-selection"></a>

### Dossiers et sélection

Clique sur **New folder** pour créer un dossier replié nommé **unnamed**. Double-clique ou touche deux fois son nom pour le renommer, et utilise le chevron pour le déplier. Les expressions et les sprites en pied ont des dossiers séparés. Les dossiers apparaissent au-dessus des sprites hors dossier et se réordonnent par glisser-déposer.

Glisse des sprites dans un dossier, ou glisse un sprite rangé vers la zone hors dossier pour le retirer de son dossier. Sur téléphone, maintiens le doigt sur une vignette pour commencer à la glisser. Un balayage normal fait toujours défiler la page. Les dossiers servent seulement à ranger : ils ne déterminent pas quels sprites sont actifs et ne cachent aucune image aux chats ni aux agents. Supprimer un dossier laisse ses sprites hors dossier.

Clique sur **Select** pour afficher les cases à cocher et **Select all sprites** (sélectionner tous les sprites), puis glisse ensemble les sprites sélectionnés ou utilise le nettoyage et la suppression. **Cancel** quitte le mode sélection. La recherche filtre les sprites visibles. Une recherche sans résultat ne signifie pas que la bibliothèque est vide.

<a id="character-sheet"></a>

### Character sheet

La **Character sheet** (fiche de personnage) se trouve au-dessus des sprites, en haut de la section **Images**. C'est une image qui montre aux modèles d'image à quoi ressemble le personnage, souvent sous plusieurs angles. Clique sur **Manage** (gérer) pour en créer, téléverser ou choisir une.

**Use as reference for illustrations** (utiliser comme référence pour les illustrations), sous la fiche, l'envoie à la place de l'avatar dans les images de l'agent [Illustrator](../media/illustrator-agent.md), les [selfies](../conversation/selfies.md) et les clips. Illustrator et les selfies l'envoient même quand **Send avatar references** (envoyer l'avatar en référence) est désactivé. Les clips suivent ce réglage. Le service d'image doit accepter les images de référence, et certains facturent chacune d'elles : NovelAI prend des Anlas.

Quand tu génères un avatar, une image de tenue, des stickers, des emojis ou des sprites, coche **Use the character sheet as a reference** pour les dessiner d'après la fiche. Tu peux alors laisser la description vide. La case est cochée au départ quand **Use as reference for illustrations** est activé, et celle de l'avatar ne l'est alors pas. Tu peux cocher les deux.

Si la case est grisée, la connexion ne peut pas recevoir d'images de référence. Choisis une autre connexion ou écris une description.

## Exporter des sprites

1. Ouvre **Images → Sprites**.
2. Clique sur **Exporter** au-dessus de la grille des sprites.
3. Choisis **Expressions only** ou **Full-body only** pour exporter la catégorie en cours, ou **All sprites** pour tout exporter.

Tu obtiens un zip avec les fichiers des sprites et un `catalog.json` pour les libellés et les dossiers. Les exports natifs de personnages et de personas, ainsi que les sauvegardes de profil, conservent aussi ces données.

## Guides associés

- [Créer et modifier des personnages](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Mode Roleplay : premiers pas](../roleplay/getting-started.md)
- [Game mode : premiers pas](../game/getting-started.md)
- [Appels audio et vidéo en Conversation](../conversation/calls.md)
- [Expressions animées](../media/animated-expressions.md) : transformer les sprites en portraits animés en boucle.
- [Avatars 2D et 3D](../agents/avatars.md#making-an-avatar-from-a-sprite) : créer un avatar parlant en 2D à partir de tes sprites.
- [Garde-robe : tenues et transformations](wardrobe.md) : lier un dossier de sprites à une tenue.
- [Référence des agents téléchargeables](../agents/built-in-agents.md)

<a id="reference-for-developers-sprite-api-and-links"></a>

## Pour les développeurs : API et liens des sprites

Cette section s'adresse aux personnes qui écrivent des outils ou des extensions. Tu n'en as pas besoin pour utiliser les sprites.

`GET /api/sprites/:ownerId` renvoie tous les sprites, rangés ou non. `GET /api/sprites/:ownerId/catalog` ajoute les dossiers et l'appartenance, pour les outils qui importent un dossier à la fois. Chaque sprite a un identifiant stable `expression`, un `label` modifiable, un `folderId` et une URL. Utilise les identifiants de dossier pour l'appartenance. Le tableau `folders` suit l'ordre enregistré, que l'éditeur affiche à l'envers pour que les nouveaux dossiers apparaissent en premier. L'ordre des dossiers ne fixe ni la priorité ni la disponibilité pour les agents.

Le champ de recherche de la **Gallery** (galerie) du chat affiche les libellés modifiés, mais insère des liens concrets `card://sprites/<ownerId>/<filename>`, qui fonctionnent toujours après un renommage. Les liens propres au chat comme `card://sprites/facial/joy.png` peuvent aussi résoudre le libellé modifié. Un nom de fichier correspondant existant est prioritaire.

Des métadonnées facultatives absentes ou illisibles ne masquent pas les images utilisables. Les modifications refusent les métadonnées endommagées au lieu de les remplacer. Les listes en lecture seule ignorent les bibliothèques inaccessibles, et l'export et les écritures refusent les dossiers de propriétaire liés.
