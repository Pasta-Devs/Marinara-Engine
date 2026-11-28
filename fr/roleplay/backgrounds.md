# Les arrière-plans en Roleplay

Un chat Roleplay affiche une image de scène en pleine page derrière tes messages. Tu peux laisser l'agent **Background** (arrière-plan) la choisir après chaque réponse, en créer une nouvelle à la main, ou fixer une image pour un seul chat. Quand l'image change, Marinara passe en fondu de l'ancienne à la nouvelle.

La génération d'images n'est pas nécessaire. Sans compte de génération d'images, l'arrière-plan est une couleur unie et le chat fonctionne en texte.

Les lieux épinglés et ceux de la galerie ne changent l'image d'eux-mêmes que si Marinara sait où se déroule l'histoire : grâce au lieu de l'agent **World State** ou à **World Maps**. Sans l'un ni l'autre, l'agent Background voit tout de même les arrière-plans de la galerie d'après leurs lieux.

## Fixer un arrière-plan pour un seul chat

Sers-t'en pour garder une seule image derrière le chat ouvert, au lieu de laisser l'agent choisir. Cela ne modifie que ce chat.

1. Ouvre le chat. Ouvre ensuite **Settings → Appearance** (Paramètres → Apparence) et repère **Backgrounds** (arrière-plans).
2. Sous **Chat Background** (arrière-plan du chat), choisis une image téléversée ou l'un de tes arrière-plans issus des ressources de jeu.

Tu vois l'image derrière tes messages. Pour revenir à l'arrière-plan par défaut, clique sur **Remove** (retirer) à côté de **Chat Background**.

Pas encore d'image ? Téléverses-en une d'abord. Voir [Arrière-plans de chat](../appearance/chat-backgrounds.md).

## Laisser l'agent Background choisir l'arrière-plan

L'agent **Background** est un assistant qui travaille en parallèle des réponses. Après chaque réponse, il lit la scène en cours et choisit, parmi tous tes arrière-plans, l'image qui convient le mieux. Il ne choisit que des images existantes. C'est l'agent **Illustrator** (illustrateur) qui en crée de nouvelles automatiquement.

1. Ouvre ton chat Roleplay.
2. Ouvre **Chat Settings** (réglages du chat) avec le bouton de curseurs dans le chat.
3. Ouvre **Agents** et active **Enable Agents** (activer les agents).
4. Ajoute l'agent **Background**.

L'arrière-plan change désormais tout seul quand l'histoire passe d'un lieu à l'autre.

L'agent lit du texte, pas les images : il choisit donc selon le nom donné à chaque image :

- Les **images de la bibliothèque**, d’après leur nom de fichier et leurs tags, même dans les dossiers.
- Les **arrière-plans de galerie** des personnages et du persona du chat, d’après les lieux indiqués (comme `dorm kitchen`) et leur description.
- Les **Lieux épinglés** du chat, d’après le nom de l’image qu’ils épinglent.

Une image de bibliothèque dont le nom n’est qu’une suite aléatoire de lettres et de chiffres (comme `70c60b32-6b8c-….jpg`) et qui n’a aucun tag est exclue : rien n’indique le lieu qu’elle montre. Ajoute un tag de lieu ou un nom clair pour la rendre sélectionnable. Si rien dans la liste ne montre le lieu de la scène, l’agent garde l’image actuelle plutôt que de deviner.

**Réglages du chat → Arrière-plan** explique le choix de l’image actuelle sous son aperçu. La ligne disparaît si tu choisis toi-même une image.

Si cela ne fonctionne pas : avec seulement un ou deux arrière-plans, l’agent choisit toujours ceux-là. Ajoutes-en à ta bibliothèque. S’il est lent, vérifie sa connexion : lorsqu’elle ne traite qu’une requête à la fois, il attend les autres agents, comme Lorebook Keeper.

<a id="reuse-pictures-you-already-have"></a>

## Réutiliser les images que tu possèdes déjà

Quand Illustrator crée des arrière-plans de lui-même et que l'histoire arrive dans un nouveau lieu, il cherche d'abord un arrière-plan que tu y as épinglé (voir [Épingler un arrière-plan à un lieu](#pin-a-background-to-a-place)). Dans un lieu épinglé, il ne peint rien de nouveau, seulement des variantes météo et horaires de l'image épinglée si ces options sont activées. Sinon, il cherche dans ta bibliothèque d'arrière-plans. Une image convient à un lieu si son nom de fichier, ou l'un de ses tags d'au moins deux mots, apparaît dans le lieu de World State. Par exemple, `john-bedroom.png` convient à "Smith House, John's bedroom". La casse, les accents et "'s" ne comptent pas, et le nom le plus précis l'emporte sur un simple `bedroom.png`.

Sans lieu dans World State, le nom de lieu qu'Illustrator écrit pour le nouvel arrière-plan est comparé de la même façon. Si une image convient, elle s'affiche et rien n'est peint. Seul un lieu sans correspondance reçoit une nouvelle image.

Pour qu'un lieu garde son image, donne au fichier le nom du lieu (`kitchen.png` pour "Kitchen"). Un tag fonctionne aussi s'il contient au moins deux mots, comme `smith house kitchen` ; les tags d'un seul mot comme `kitchen` ou `night` sont ignorés, car ils décrivent généralement l'aspect d'une image.

<a id="weather-versions-of-backgrounds"></a>

## Versions météo des arrière-plans

Avec ce réglage activé, l'arrière-plan suit la météo de l'histoire. Quand il commence à pleuvoir à l'auberge, Illustrator repeint son arrière-plan avec de la pluie aux fenêtres. À l'intérieur, la pluie animée tombe uniquement derrière les vitres, jamais à travers la pièce.

1. Ouvre **Réglages du chat → Agents → Illustrator**.
2. Active **Variantes météo des arrière-plans** (versions météo des arrière-plans).

Il faut un modèle d'image capable de partir d'une image. La plupart le peuvent, notamment OpenAI, Gemini, NovelAI et ComfyUI avec une entrée d'image. Avec un modèle qui ne le peut pas, l'image reste telle quelle.

Ce qui se passe :

- Chaque combinaison d'image et de météo est peinte **une seule fois**. Quand la météo revient, ou que l'histoire retourne à l'auberge sous la pluie, la version enregistrée s'affiche de nouveau sans frais.
- La version est enregistrée à côté de l'original sous le nom `name--wx-rain.png`. Les autres types sont `storm`, `snow`, `blizzard`, `hail`, `fog`, `sand`, `ash`, `embers`, `blossom` et `aurora`, ainsi que `clear` pour une copie sans intempéries d'une image créée au départ par mauvais temps. Une météo inhabituelle reçoit une version nommée avec les mots de l'histoire : une pluie de météores donne `name--wx-meteor-shower.png`.
- Un temps dégagé, ensoleillé, nuageux, venteux et les autres conditions légères gardent l'image de base.
- La météo est lue depuis l'agent **World State**, ou depuis une vérification par un modèle de décision (ci-dessous).
- Cela couvre tous les arrière-plans de ta bibliothèque, que tu les aies choisis, que l'agent Background l'ait fait ou qu'Illustrator les ait peints, ainsi que les lieux épinglés et les arrière-plans de galerie qui suivent un personnage. L'agent **Background** choisit parmi tes images de base, et la version météo correspondante s'affiche quand elle existe.

<a id="windows-where-the-moving-weather-falls"></a>

### Fenêtres : où tombe la météo animée

La première fois qu'une image d'intérieur reçoit une version météo, Illustrator demande aussi au modèle d'image où se trouvent les fenêtres. Il enregistre la réponse sous forme d'un petit masque noir et blanc, partagé par toutes les versions météo de cette pièce. La météo animée (traits de pluie, flocons, pétales) est alors dessinée uniquement sur les vitres.

- Une pièce sans fenêtres ne reçoit aucune météo animée, seulement la couleur de la météo et les éclairs.
- Une aurore, une pluie de météores et les autres météos sans précipitations restent immobiles : l'image les montre, et rien ne bouge par-dessus.
- Les masques sont conservés dans `backgrounds/weather-masks`, dans ton dossier de données.

<a id="remake-a-weather-picture-or-its-windows"></a>

### Refaire une image météo ou ses fenêtres

Quand le chat affiche une version météo, **Réglages du chat → Agents → Illustrator** présente une ligne sous **Variantes météo des arrière-plans** qui porte le nom de la météo, par exemple **Cette image par temps rain** :

- **Recréer l'image** (refaire l'image) repeint cette version météo à partir de l'image de base.
- **Recréer les fenêtres** (refaire les fenêtres) demande de nouveau le masque des fenêtres au modèle d'image. Utilise ce bouton quand la pluie tombe sur les coussins ou manque une fenêtre.
- **Pas de météo animée** (aucune météo animée) désactive le masque pour cette pièce. Ses versions météo affichent uniquement la couleur de la météo et les éclairs. **Recréer les fenêtres** le rétablit.

Si ça n'a pas marché : vérifie que World State affiche une **Météo** pour le chat (ou que la vérification météo ci-dessous est activée), et que **Illustrator** est ajouté au chat avec un modèle d'image.

<a id="time-of-day-versions-of-backgrounds"></a>

## Versions des arrière-plans selon l’heure

Avec cette option, l’arrière-plan suit l’horloge de l’histoire. Quand la nuit tombe à l’auberge, Illustrator la repeint de nuit : ciel sombre dehors, lampes et bougies allumées. Le lieu, l’agencement et la caméra restent les mêmes ; seule la lumière change.

1. Ouvre **Réglages du chat → Agents → Illustrator**.
2. Active **Versions horaires des fonds**.

Comme les versions météo, cela nécessite un modèle capable de partir d’une image.

Ce qui se passe :

- Il existe quatre moments : **Aube**, **Journée**, **Coucher du soleil** et **Nuit**. L’heure de World State décide : une heure chiffrée (`7:40 PM`, `21:15`) prime, sinon des mots comme « crépuscule », « minuit » ou « tôt le matin ». Avant 5 h et dès 20 h, c’est la nuit ; de 5 à 7 h, l’aube ; de 7 à 17 h, le jour ; de 17 à 20 h, le coucher du soleil.
- Une image est censée montrer l’heure à laquelle elle a été peinte. Illustrator la mémorise pour ses propres images. Pour les autres, un mot d’heure dans le nom ou un tag compte (`tavern-night.png`, `#sunset`) ; sinon, elles sont considérées comme diurnes. Une image diurne reçoit une version nocturne, et une image peinte de nuit une version diurne, jamais une seconde version nocturne.
- Chaque combinaison d’image et d’heure est peinte **une seule fois**, puis réaffichée gratuitement. Les versions sont enregistrées près de l’original sous `name--tod-night.png` (aussi `--tod-dawn`, `--tod-day` et `--tod-sunset`).
- Si les versions météo sont aussi activées, une image couvre les deux : la pluie de nuit donne `name--wx-rain--tod-night.png`, peinte une fois depuis l’image simple. Quand seule la météo change, l’heure reste la même, et inversement.
- L’heure est vérifiée après chaque réponse, pas seulement à l’intervalle d’Illustrator : l’image nocturne apparaît dès que l’horloge de World State atteint la nuit. Cela concerne seulement l’heure ; un nouveau lieu attend toujours le passage d’Illustrator ou la vérification de lieu ci-dessous.
- La teinte du ciel, le soleil, la lune et les étoiles superposés s’effacent sur une version horaire, puisque l’image a déjà son propre ciel.
- Sans heure de World State, une vérification par un modèle de décision peut la déterminer (ci-dessous).

Lorsqu’une version horaire est affichée, la même ligne que pour les images météo apparaît, par exemple **Cette image par temps Nuit**, avec **Recréer l'image**.

Dans le sélecteur **Arrière-plans**, les variantes se trouvent sous leur image d'origine : sa carte en indique le nombre. Appuie sur **Versions** à côté du nombre d'arrière-plans pour afficher chaque variante sur sa propre carte.

<a id="check-every-reply-with-a-decision-model"></a>

## Vérifier chaque réponse avec un modèle de décision

Illustrator n'examine normalement la scène qu'à son intervalle d'exécution : un nouveau lieu peut donc attendre quelques réponses avant de recevoir son arrière-plan. Un [modèle de décision](../connections/decision-models.md), un petit modèle qui répond par oui ou non, peut plutôt vérifier chaque réponse.

Avant de commencer : choisis un modèle de décision dans **Connexions**, puis active **Générer les arrière-plans de scène**, **Variantes météo des arrière-plans**, **Versions horaires des fonds** ou toute combinaison.

1. Ouvre **Réglages du chat → Agents → Illustrator**.
2. Sous **Vérifications du modèle de décision**, choisis une vérification comme **La scène s'est déplacée vers un nouveau lieu**, **La météo a changé** ou **Le moment de la journée a changé**, ou toutes celles activées, comme **Nouveau lieu, changements de météo et de moment de la journée**. Seules les vérifications correspondant à des options actives sont listées. Par défaut : **Désactivé**.

Après chaque réponse :

- La vérification du lieu demande si le dernier message déplace la scène vers un nouveau lieu. Un oui donne un arrière-plan au lieu, en réutilisant si possible une image que tu as déjà. Le modèle de prompt ne rédige un nouvel arrière-plan qu'après un oui.
- La vérification météo demande si la météo change dans le dernier message. Un oui affiche ou peint la version météo de l'arrière-plan actuel. Sans météo dans World State, le modèle de décision choisit aussi le type de météo.
- La vérification horaire demande si l’heure change dans le dernier message. Un oui affiche ou peint la version horaire de l’arrière-plan actuel. Sans heure de World State, le modèle de décision choisit aussi l’aube, le jour, le coucher du soleil ou la nuit.
- Les vérifications ajoutent seulement des occasions d'agir. Les exécutions propres à Illustrator et les changements de lieu de World State comptent toujours.
- Sans réponse (pas de modèle, délai dépassé ou erreur), la vérification est ignorée.

Si ça n'a pas marché : sans modèle de décision choisi, la liste est grisée et indique où en choisir un.

## Générer un arrière-plan à la main

Marinara construit un prompt d'image – le texte que Marinara envoie à l'IA – à partir de la scène (genre, cadre, lieu, météo et moment de la journée), puis crée un nouvel arrière-plan.

Avant de commencer : installe l'agent **Illustrator** et attribue-lui un compte de génération d'images, ou marque un compte de génération d'images comme compte par défaut. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md). Tu n'as pas besoin d'ajouter Illustrator au chat.

1. Ouvre **Chat Settings** avec le bouton de curseurs dans le chat, et déplie **Gallery** (galerie).
2. Clique sur **Background**. Le bouton affiche **Generating...** pendant le traitement, et la galerie indique "Illustrator is generating a background image for this scene."
3. Attends la fin. La nouvelle image rejoint ta bibliothèque d'arrière-plans et s'applique à la scène.

La génération manuelle utilise le compte d'images de l'agent Illustrator, puis ton compte de génération d'images par défaut. Elle fonctionne en Roleplay et en Game Mode, pas en mode Conversation.

Si ça n'a pas marché : le message "Choose an image generation connection for the Illustrator agent, or mark one as the default image connection." signifie que Marinara n'a trouvé aucun compte d'images. Définis-en un, puis réessaie. Si le bouton **Background** est absent, Illustrator n'est pas installé.

<a id="make-a-weather-or-time-of-day-version-yourself"></a>

## Créer soi-même une version météo ou horaire

Ton image montre la chambre de jour, mais l’histoire y commence la nuit sous la pluie. Inutile d’attendre Illustrator :

1. Ouvre **Réglages du chat** avec le bouton à curseurs du chat et déplie **Arrière-plan**. Un arrière-plan doit être sélectionné pour ce chat.
2. Sous **Créer une version de ce fond**, choisis **Météo** et **Moment de la journée**. **Tel que peint** conserve cet aspect tel qu’il apparaît sur l’image.
3. Clique sur **Créer une version**.

Le compte de génération d'images d'Illustrator repeint l'image à partir de l'original, même pour une image de galerie, et le chat affiche la nouvelle variante. Elle est enregistrée dans ta bibliothèque d'arrière-plans pour que l'histoire la réutilise sans la recréer. Si elle existe déjà, elle s'affiche tout de suite. Le compte de génération d'images doit pouvoir partir d'une image.

<a id="pin-a-background-to-a-place"></a>

## Épingler un arrière-plan à un lieu

Utilise cette fonction quand un lieu de ton histoire doit toujours avoir le même aspect : la chambre de John affiche toujours `john-bedroom`, et ta propre chambre affiche toujours `my-bedroom`. Quand l'histoire arrive dans un lieu épinglé, son image s'affiche, quel qu'ait été le choix de l'agent Background.

1. Ouvre **Réglages du chat** avec le bouton de curseurs dans le chat, puis ouvre **Arrière-plan**.
2. Sous **Lieux épinglés**, clique sur **Ajouter un lieu**.
3. Clique sur l'image vide et choisis l'arrière-plan. Saisis le lieu tel que l'histoire l'écrit, par exemple `John's bedroom`.
4. Facultatif : en dessous, ajoute d'autres noms que l'histoire pourrait utiliser, séparés par des virgules, par exemple `John's room, the master bedroom`.

Plus rapide : quand l'histoire se déroule dans un lieu et que la bonne image est affichée, clique sur **Épingler cette image à "John's bedroom"**.

Comment les lieux sont distingués :

- Le nom le plus précis l'emporte. `John's bedroom` et `{{user}}'s bedroom` ne se mélangent jamais, et une image simplement épinglée à `bedroom` ne sert que pour les chambres auxquelles personne n'a épinglé d'image.
- Un ou deux mots intercalés comptent quand même : "John's guest bedroom" correspond à `John's bedroom`, sauf si une autre épingle nomme exactement ce lieu.
- `{{user}}` est le nom de ton persona et `{{char}}` celui de n'importe quel personnage du chat : `{{user}}'s bedroom` correspond donc à "Alyssa's bedroom".
- "My" et "our" renvoient à la personne qui a écrit le message. Quand la réponse de John situe l'histoire dans "my bedroom", il s'agit de sa chambre ; "your bedroom" dans sa réponse désigne la tienne. Dans ton propre message, "your bedroom" désigne celle du personnage quand le chat n'en compte qu'un.
- Les majuscules, les accents et les apostrophes ne comptent pas. Les noms correspondent à des mots entiers : `John` ne correspond jamais à "Johnson".
- Avec **World Maps**, choisis plutôt le lieu dans la liste **Lieu de World Maps**. Un bâtiment épinglé couvre aussi ses pièces qui n'ont pas leur propre image épinglée.

Ce qui se passe :

- L'image s'affiche une fois, à l'arrivée. Si tu choisis un autre arrière-plan à la main pendant que tu es sur place, ton choix reste jusqu'à ce que l'histoire passe à un autre lieu.
- Dans un lieu épinglé, l'agent Background ne peut pas changer l'image, et Illustrator ne peint pas de nouvel arrière-plan pour ce lieu.
- Il faut le lieu de l'agent **World State** (ou World Maps). Le bas de la liste indique où se déroule l'histoire, et **Ici** marque l'épingle utilisée. Les épingles fonctionnent dans les chats Roleplay.

Si cela n'a pas marché : vérifie que **L'histoire se déroule à** sous la liste indique le lieu, et que l'un des noms de l'épingle y figure.

<a id="backgrounds-that-follow-a-character"></a>

### Des arrière-plans qui suivent un personnage

Une image de la **Galerie** d'un personnage (ou d'un persona), marquée comme arrière-plan, apparaît dans chaque chat où ce personnage est présent, sans avoir à créer d'épingles dans chaque chat.

1. Ouvre la **Galerie** du personnage, clique sur le bouton de tag d'une image et choisis **Utiliser comme arrière-plan**.
2. Saisis les lieux qu'elle représente, séparés par des virgules, par exemple `{{char}}'s bedroom, {{char}}'s room`. Dans la galerie d'un personnage, `{{char}}` désigne ce personnage ; dans celle d'un persona, `{{user}}` désigne ce persona. Laisse le champ vide si l'image ne représente pas un lieu précis.

Les images qui nomment des lieux fonctionnent comme des lieux épinglés dans chaque chat avec ce personnage, et figurent sous **Lieux épinglés** dans **Réglages du chat → Arrière-plan**. Une épingle définie dans le chat lui-même l'emporte sur une image de galerie portant le même nom.

## Ta bibliothèque et le flou

Les images parmi lesquelles tu choisis se trouvent dans la même section **Backgrounds**. L'import, les tags, le renommage, la suppression, le curseur **Background Blur** (flou d'arrière-plan) et l'arrière-plan par défaut des nouveaux chats Roleplay sont décrits dans [Arrière-plans de chat](../appearance/chat-backgrounds.md).

## Guides associés

- [Arrière-plans de chat](../appearance/chat-backgrounds.md) : la bibliothèque d'images téléversées et les réglages d'apparence.
- [Arrière-plans de scène](../media/scene-backgrounds.md) : des illustrations de scène créées par l'IA à partir de ta galerie.
- [Mode Roleplay : premiers pas](getting-started.md) : le plateau Roleplay, les sprites et le HUD.
