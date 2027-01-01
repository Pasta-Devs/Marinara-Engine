# Réglages d'apparence

L'onglet **Appearance** (apparence) change l'aspect de Marinara : les couleurs, la taille du texte, la disposition du chat et le style des messages dans chaque mode de chat.

Tu cherches autre chose ?

- Une autre police : [Polices personnalisées et Google Fonts](fonts.md).
- Une image d'arrière-plan pour le chat : [Arrière-plans de chat](chat-backgrounds.md).
- Un thème personnalisé, dans **Settings → Appearance → Theme library** (Paramètres → Apparence → Bibliothèque de thèmes) : [Thèmes CSS personnalisés](custom-css-themes.md).
- L'apparence propre à un personnage dans le chat : [Guide du thème CSS de fiche](card-css-theming.md).

## Ouvrir les réglages d'apparence

1. Ouvre **Settings**.
2. Choisis l'onglet **Appearance**.
3. Choisis un thème de réglages, ou sélectionne **All settings** (tous les réglages).

Les thèmes sont **App style**, **Theme library**, **Text & scale**, **Tracker panel**, **Conversation presentation**, **Roleplay presentation**, **Game presentation**, **Atmosphere** et **Backgrounds**.

Pour repartir de zéro, clique sur **Reset appearance** (réinitialiser l'apparence) en haut de **App style**. Ce bouton ramène tout l'onglet aux valeurs par défaut de Marinara, efface l'arrière-plan du chat en cours et désactive le thème actif issu de la Theme library.

## Le bouton App

### Color scheme et Visual style

Dans **App style**, le menu déroulant **Color scheme** (jeu de couleurs) propose **Dark** (valeur par défaut) et **Light**. L'application change aussitôt. Les couleurs qui ont une valeur par défaut distincte en Dark et en Light suivent ce choix tant que tu ne définis pas les tiennes.

**Visual style** (style visuel) propose deux cartes. **Default (Marinara)** est un look rétro Y2K avec des effets de halo. **SillyTavern** est un rendu épuré et minimaliste. Ce choix ne change que l'apparence et n'a rien à voir avec l'import depuis SillyTavern.

### Arrière-plan de l'application et Couleur d'accentuation

**Couleur d'accentuation** accepte une couleur unie ou un dégradé, un fondu progressif entre deux couleurs ou plus. Pour revenir à la valeur par défaut, vide le champ avec **Reset to default** (revenir à la valeur par défaut).

| Réglage | Ce qu'il colore | Par défaut |
| --- | --- | --- |
| **Couleur d'accentuation** | Les boutons, les icônes actives, les contours de focus, les surbrillances, les bordures des panneaux et les contrôles autour du chat. | **Marinara gradient**, un dégradé de rose, d'orange et de cyan |

Pour changer l'arrière-plan de la coque principale de l'application, utilise **UI editor** (éditeur d'interface) dans **App style** :

1. Ouvre le menu déroulant qui affiche **Choose what to change…** (choisir quoi modifier) et sélectionne **Whole app** (toute l'application).
2. Clique sur **Background** (arrière-plan) et choisis une couleur ou un dégradé.
3. Clique sur **Save** (enregistrer).

Sans arrière-plan enregistré, l'application utilise `#121114` en Dark et `#faf8ff` en Light. Pour revenir à cette valeur par défaut, rouvre **Whole app** et clique sur **Reset to default**.

Une valeur comme `#121114` est un code couleur hexadécimal, une façon courte d'écrire une couleur.

Deux interrupteurs changent le comportement de l'accentuation. Un seul peut être activé à la fois.

- **Pulse accent colors** anime ta couleur d'accentuation. Les couleurs unies s'éclaircissent puis s'assombrissent, et les dégradés défilent entre leurs couleurs. Il est désactivé par défaut.
- **RGB mode** fait défiler l'accentuation dans une palette arc-en-ciel. La couleur enregistrée dans **Couleur d'accentuation** ne change pas. Il est désactivé par défaut.

Si ton appareil demande de réduire les animations, les deux effets sont ignorés.

**Tint menus with the accent color** (teinter les menus avec la couleur d'accentuation ; désactivé par défaut) ajoute une teinte translucide de ta couleur d'accentuation sur tous les menus, listes et fenêtres contextuelles, y compris sur téléphone. La teinte est plus marquée en haut à gauche et s'estompe vers le bas à droite. Elle change de couleur avec **Pulsation de l'accent** et **Mode RGB**. Si aucun des deux n'est activé et que ton accentuation est un dégradé, la teinte prend la couleur principale du dégradé. Les accentuations très claires sont atténuées en Dark, et les très sombres en Light, pour que le texte reste lisible. Les fenêtres flottantes gardent leur propre couleur.

<a id="other-app-style-controls"></a>

### Les autres contrôles de la section App style

- **Curseur de souris Marinara** (activé par défaut) affiche le curseur aux couleurs d'accentuation de Marinara. Désactive-le pour retrouver le curseur du système, ou pour laisser un thème personnalisé gérer le curseur.
- **Reduce motion and effects** (réduire les animations et effets d'ambiance) arrête les animations décoratives, les particules d'ambiance, les aperçus qui tournent et l'apparition progressive du texte. Marinara le fait aussi quand ton appareil demande de réduire les animations. L'application de bureau active le réglage quand tu désactives **Hardware acceleration** (accélération matérielle) dans [le menu de son icône de notification](../installation/desktop-app.md#use-the-tray-icon). Tu peux le désactiver à nouveau.
- **Show dice rolls as text** (afficher les jets de dés en texte, désactivé par défaut) affiche chaque jet de dés sous forme d'une courte ligne de texte avec les dés, leurs résultats et le total, au lieu de dés animés. Les jets ont toujours lieu, et le modèle et le jeu en reçoivent toujours les résultats. Cela s'applique dans tous les modes de chat, y compris aux dés des jets de compétence.
- **Largeur de la barre latérale sur ordinateur** règle la largeur de la barre latérale sur un ordinateur, de 280 à 480 px. **Chats** et les panneaux, comme **Personnages** et **Réglages**, s'ouvrent tous dans cette même barre latérale. **Réinitialiser la largeur** la remet à 320 px. Tu peux aussi faire glisser le bord intérieur de la barre latérale. Les téléphones et les tablettes gardent leurs panneaux en plein écran.
- **Côté de la barre latérale** ancre la barre latérale à **Droite** (par défaut) ou à **Gauche** de la fenêtre. Avec **Gauche**, la barre du haut s'inverse : **Chats** et les boutons des panneaux passent à gauche, et **Accueil** passe à droite. Sur les téléphones et les tablettes, la barre du haut s'inverse aussi : sur un téléphone tenu à la verticale, le bouton **Plus** passe à gauche et son menu s'ouvre de ce côté. Les panneaux s'y ouvrent toujours en plein écran.
- **Compact app header** (en-tête compact de l'application) place la barre du haut et les onglets **Accueil** sur une seule ligne. Les applications épinglées passent en premier quand la place manque.
- **Full-width top bar** (barre supérieure sur toute la largeur) place la barre latérale sur ordinateur et les fenêtres ancrées sous la barre du haut, pour que ses boutons restent en place.
- **Seasonal themes** (thèmes saisonniers), activé par défaut, installe des décorations et change de Mari pendant les fêtes. Les Maris des fêtes se débloquent aux mêmes dates, même quand il est désactivé.
- **Chat settings in the top bar** (Chat settings dans la barre du haut), désactivé par défaut, déplace le bouton **Chat settings** dans la barre du haut, à côté de **More**, sur un téléphone ou dans une fenêtre étroite de moins de 768 pixels. Le bouton ne flotte alors plus au-dessus du chat. Ce réglage s'applique dans tous les modes de chat. Dans une fenêtre plus large, le bouton reste flottant.

### App icon

L'application de bureau et les applications pour téléphone peuvent afficher une autre icône. Ce réglage n'existe pas dans un navigateur, ni dans l'APK Termux.

1. Ouvre **Settings → Appearance → App style** (Paramètres → Apparence → Style de l'application).
2. Sous **App icon** (icône de l'application), choisis l'une des sept icônes.

Pour revenir à l'icône habituelle, choisis **Default** (par défaut).

| Application | Ce qui affiche ton icône |
| --- | --- |
| Android | L'écran d'accueil et la liste des applications, quelques secondes après que tu as quitté l'application. |
| iPhone et iPad | L'écran d'accueil, tout de suite. Le système affiche un message à ce sujet. |
| Windows | La fenêtre, la barre des tâches et la zone de notification. Les raccourcis gardent l'icône par défaut. |
| macOS | Le Dock, tant que l'application est ouverte. |
| Linux | La fenêtre et la zone de notification. Le dock et le menu des applications peuvent garder l'icône par défaut. |

L'application garde ce choix sur l'appareil où tu l'as fait. Il n'est ni dans tes sauvegardes ni dans ton profil, et tes autres appareils gardent leur propre icône. Une mise à jour de l'application ne le change pas.

### Chat widget style

**Style des widgets du chat** change le style des boutons, des fenêtres et des sections déplaçables du chat. Aucun CSS n'est nécessaire.

1. Ouvre **Paramètres → Apparence → Style de l'application**.
2. En bas de **Style de l'application**, trouve **Style des widgets du chat**.
3. Choisis un style.

| Style | Apparence |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Par défaut** | L'apparence d'origine. |
| **Dottore** | Des cadres d'instruments bleu glacé, des bords en métal pâle et des coins coupés. |
| **Prof. Mari** | Des cadres de livre d'histoires bordés d'or, des bleus de pierres précieuses et des Primogemmes sur les titres des fenêtres. Ses boutons utilisent le même arrière-plan que ses fenêtres. |

Quand l'application mobile fait tourner Marinara sur le téléphone lui-même, elle n'a pas le style **Dottore**.

Chaque style a sa propre police, fonctionne en mode clair et sombre, et habille ensemble les boutons, les fenêtres et les sections dépliables. Choisir un style réinitialise **Police**, **Forme** et les trois couleurs. Les positions de tes fenêtres restent.

Tu peux les changer séparément :

- **Police** et **Forme** suivent le style (**Police du preset**, **Forme du preset**) tant que tu n'en choisis pas d'autres. La liste **Police** inclut les polices que tu as installées dans Marinara.
- **Couleur des bordures et des boutons** change les contours et les icônes de boutons. Les icônes utilisent la première couleur d'un dégradé.
- **Couleur d'arrière-plan** remplit les boutons, les fenêtres, les sections dépliables et les champs modifiables.
- **Couleur du texte** change le texte des widgets. Les dégradés apparaissent sur les titres et les libellés, et les champs modifiables utilisent la première couleur.

Chaque couleur a un sélecteur de couleur unie et une option de dégradé. **Réinitialiser la couleur**, à côté d'un contrôle, suit de nouveau les couleurs claires ou sombres du style. Les emblèmes décoratifs gardent leurs couleurs d'origine.

**Taille des boutons (px)** change la taille des boutons déplaçables du chat et de leurs icônes sans modifier **Taille d'affichage**. Saisis une valeur de 32 à 96, ou laisse le champ vide pour la valeur par défaut.

Ces choix se synchronisent avec tous les navigateurs qui utilisent le même serveur Marinara. Sur téléphone, le menu **Outils du chat** suit aussi le style des widgets.

<a id="carry-the-style-into-the-chat"></a>

<a id="use-the-widget-style-in-the-chat"></a>

#### Utiliser le style des widgets dans le chat

Trois interrupteurs sous les sélecteurs de couleur appliquent le style au chat. Chacun est désactivé au départ et fonctionne indépendamment. En désactiver un rétablit l'apparence habituelle du chat pour cette partie, et choisir un autre style conserve tes choix d'interrupteurs.

| Interrupteur | Ce qu'il applique |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Utiliser la police du widget dans le chat** | La police des widgets, pour les messages, les champs de saisie et les contrôles du chat. |
| **Utiliser la forme du widget dans le chat** | La forme du cadre, pour les messages Roleplay (classiques et visual novel), la boîte de dialogue Game, les champs de saisie et les contrôles. Les messages Conversation gardent leur propre forme. |
| **Utiliser les couleurs du widget dans le chat** | Les couleurs des bordures, de l'arrière-plan et du texte pour ces zones, y compris les messages Conversation. Tes couleurs et dégradés personnalisés s'appliquent aussi. Les dialogues entre guillemets gardent la couleur de surbrillance des dialogues propre à chaque personnage ou persona. Un message constitué de HTML, comme une carte mise en forme par un agent, garde les couleurs de texte qu'il définit lui-même. |

Les boutons de l'historique (**Charger plus**, **Afficher les plus anciens**) suivent les interrupteurs comme les autres contrôles du chat. En Game mode, ils couvrent aussi les apartés, les widgets du HUD, le panneau de carte, les fiches de personnage, les journaux, l'inventaire, les panneaux de combat et les boîtes de dialogue. Professor Mari peut aussi créer des thèmes personnalisés pour ces zones.

Un thème personnalisé peut remplacer ces styles. Voir [Styles de fenêtres de chat prêts à l'emploi](custom-css-themes.md#ready-made-chat-window-styles).

<a id="display-size-and-chat-font-size"></a>

### Display size et Chat font size

Dans **Text & scale** :

- **Display size** fixe la taille de texte de base de toute l'application sur cet appareil. Le changement s'applique aussitôt. Choisis l'une de ces valeurs :

| Choix | Taille |
| --- | --- |
| **Tiny** | 12 px |
| **Small** | 14 px |
| **Medium** | 16 px |
| **Default** | 17 px |
| **Large** | 19 px |
| **Huge** | 22 px |
| **Extra large** | 26 px |
| **Extra extra large** | 30 px |
| **Maximum** | 34 px |

- **Chat font size** (taille du texte du chat) est un curseur qui règle la taille du texte des messages, de 12 px à 72 px. Par défaut : 16 px.
- **Chat picture size** (taille des images du chat) règle la taille des images dans les messages des modes Conversation et Roleplay : **Small**, **Medium**, **Large** (par défaut) ou **Full**, qui remplit la largeur du message sans limite de hauteur. Un chat ou une image dont tu règles la taille à part garde cette taille. Voir [Changer la taille des images d'un chat](#change-the-size-of-pictures-in-one-chat). Avec **Full**, seules les images du texte du message remplissent la largeur ; les images jointes ne sont pas agrandies.
- **Dialogues entre guillemets en gras** (activé par défaut) met en gras les dialogues entre guillemets dans les messages du chat, comme les mots entre guillemets dans `"I missed you," she said.` Les couleurs de surbrillance des dialogues s'appliquent toujours. Désactive-le pour garder la couleur des dialogues sans le gras.
- **Style de guillemets** choisit comment les guillemets droits et courbes sont unifiés dans la zone de message et dans les réponses de l'IA. **Straight** (droits) (par défaut) garde les signes simples. **Typographic** (typographiques) les remplace par des guillemets et des apostrophes courbes. Contrairement aux deux interrupteurs d'affichage, ce réglage modifie le texte que tu saisis et enregistres.
- **Convertir les symboles LaTeX** (activé par défaut) affiche les commandes LaTeX écrites par les modèles sous forme de symboles ordinaires : `\rightarrow`, `\neq`, `\times` et `\alpha` s'affichent comme `→`, `≠`, `×` et `α`. Le code reste tel quel et les messages enregistrés gardent leur texte d'origine.
- **Utiliser des couleurs unies pour les noms dans le texte** utilise la couleur la plus vive du dégradé de chaque nom. Il faut que les couleurs des noms dans le texte soient activées dans **Réglages du chat → Thème de fiche**.

Le menu déroulant **Font** (police) se trouve dans la même section. Voir [Polices personnalisées et Google Fonts](fonts.md).

<a id="change-the-size-of-pictures-in-one-chat"></a>

#### Changer la taille des images d'un chat

1. Fais un clic droit sur une image d'un message. Sur un téléphone ou une tablette, maintiens le doigt appuyé sur l'image.
2. Pour régler uniquement cette image, sélectionne **Only this picture** (uniquement cette image). Décoche cette case plus tard pour que l'image reprenne la taille du chat.
3. Fais glisser le curseur **Picture size** (taille de l'image). Au bout du curseur, la taille est **Full width** (pleine largeur).

Le même menu s'ouvre avec le bouton **Picture options** (options de l'image). Survole une image pour voir le bouton ou, sur un téléphone, touche le message. Le menu permet aussi d'ouvrir et de télécharger l'image. Sur un téléphone ou une tablette, il permet de la partager si le navigateur le prend en charge. Sur un ordinateur, il permet aussi de la copier, si tu ouvres Marinara Engine sur ce même ordinateur ou en HTTPS.

Pour retirer une image jointe du message, sélectionne **Remove from message** (retirer du message) dans le menu. Marinara Engine te demande de confirmer. Une image générée par Marinara Engine reste dans la galerie. Une image que tu as jointe toi-même est enregistrée uniquement dans le message, tu ne pourras donc pas la récupérer.

Une image dont la carte définit elle-même le style garde la taille de la carte. Pour retrouver le menu d'image du navigateur, désactive **Chat messages & avatars** dans **Settings → General → Input & editing → Right-click context menus**. Sur un ordinateur, tu peux aussi maintenir `Shift` pendant le clic droit.

### Couleurs et contour du texte du chat

Toujours dans **Text & scale** :

- **Chat text color** (couleur du texte du chat) est la couleur principale du texte des messages. Par défaut : `#d4d4d4` en Dark et `#1a1025` en Light.
- **Couleur des dialogues par défaut** colore les dialogues entre guillemets quand un personnage ou un persona n'a pas sa propre Dialogue highlight color. La couleur du personnage ou du persona a la priorité. Tant que l'interrupteur **Utiliser les couleurs du widget dans le chat** est activé, les dialogues prennent la couleur de texte du style de chat.
- **Chat interface text color** définit le texte des contrôles autour du chat : les widgets de tracker, les libellés de dossier et les descriptions de réglages. Mêmes valeurs par défaut que **Chat text color**.
- **Text outline / stroke** ajoute un contour pour que le texte reste lisible sur les arrière-plans chargés. Règle la couleur et une largeur (**Width**) de 0 à 5 px. Par défaut : 0,5 px, et 0 supprime le contour.

Vider un champ de couleur le ramène à la valeur par défaut du jeu de couleurs.

### Atmosphere

L'interrupteur **Weather effects** (effets météo) est activé par défaut. Il affiche des particules météo selon la météo et le moment de la journée dans l'histoire. Quand l'agent **World State** est activé pour le chat, il lit la météo dans l'histoire et l'effet change de lui-même. Voir [Agents : des aides IA pour tes chats](../agents/agents-overview.md). En Roleplay, tu peux aussi choisir l'effet toi-même dans le menu déroulant **Weather effect** (effet météo) de **Chat settings → Background** (réglages du chat → arrière-plan). L'agent World State remplace ton choix quand la météo de l'histoire change.

### Backgrounds

Utilise **Backgrounds** (arrière-plans) pour choisir une image et régler **Background blur** (flou d'arrière-plan). **Chat list backgrounds** (arrière-plans de la liste des chats) affiche l'image de chaque chat sous forme de bandeau atténué derrière sa ligne. Choisis **Active & hovered**, **Every row** ou **Off**. Voir [Arrière-plans de chat](chat-backgrounds.md).

## Le bouton Conversation

- **Chat layout** (disposition du chat, dans **Conversation presentation**) change l'aspect des messages en mode Conversation, avec un aperçu en direct. **Linear** (valeur par défaut) affiche des lignes façon chat. **Bubbles** affiche des bulles façon messagerie.
- **Custom bubble width** (largeur personnalisée des bulles), désactivé par défaut, fixe la largeur maximale des bulles en disposition **Bubbles** sur un écran large. Quand le réglage est désactivé, la bulle s'arrête à une largeur de lecture d'environ 65 à 75 caractères par ligne. Active-le pour afficher le curseur **Bubble width** (largeur des bulles), de 40 % à 100 % de la zone du chat, avec 75 % comme valeur de départ. À 100 %, les bulles occupent toute la rangée à côté de l'avatar. Le réglage s'applique à tes bulles, à celles des personnages et aux réponses où plusieurs personnages parlent. Les rangées **Linear** utilisent déjà toute la largeur et gardent leur taille.
- **Custom message box width** (largeur personnalisée de la zone de message), désactivé par défaut, rétrécit et centre la zone de message en bas du chat. Active-le pour afficher le curseur **Message box width** (largeur de la zone de message), de 40 % à 100 % de la zone du chat, avec 75 % comme valeur de départ.
- Les téléphones et les fenêtres de moins de 768 pixels gardent les largeurs par défaut pour les deux réglages.
- **Avatar shape** (forme de l'avatar) vaut **Circular** ou **Square**. La taille de l'avatar ne change pas.
- **Always show swipe controls** (toujours afficher les commandes de swipe) affiche dès la première réponse les flèches de swipe, qui font passer d'une réponse alternative à l'autre, et le compteur. Désactive-le pour ne les afficher qu'après une régénération.
- **Conversation gradient** (dégradé de Conversation) définit un arrière-plan de deux couleurs pour tous les chats Conversation, avec des couleurs distinctes pour **Dark** et **Light**. **Conversation background image opacity** (opacité de l'image d'arrière-plan en Conversation) règle la visibilité de l'image à travers cette teinte.

## Le bouton Roleplay

**Tracker panel** habille le panneau latéral des trackers (agents de suivi) en Roleplay. Voir [HUD et trackers en Roleplay](../roleplay/hud-and-trackers.md).

**World State in the top bar** (World State dans la barre du haut), désactivé par défaut dans la carte **Tracker panel**, déplace le bouton **World State** dans la barre du haut sur un téléphone ou dans une fenêtre étroite de moins de 768 pixels. Le bouton est centré là où il y a de la place et ne flotte plus au-dessus du chat. Appuie dessus pour ouvrir World State, puis à nouveau pour le fermer. Les fenêtres plus larges gardent leur disposition.

**Roleplay presentation** habille les messages Roleplay.

| Réglage | Rôle | Par défaut |
| --- | --- | --- |
| **Position du chat** | L'emplacement des messages et du champ de saisie sur les écrans larges : **Gauche**, **Centre** ou **Droite**. Une barre latérale ouverte ou un Tracker panel du même côté les décale (voir **Côté de la barre latérale**). Les téléphones gardent toute la largeur. | **Centre** |
| **Visual novel display** (affichage visual novel) | Affiche un paragraphe terminé à la fois, avec un portrait de dialogue et tes sprites (les images des personnages sur le plateau). Il change le Roleplay en cours et la valeur par défaut des chats sans style enregistré. | Désactivé |
| **Roleplay messages background opacity** | Un curseur de 0 % à 100 %. Baisse-le pour laisser l'arrière-plan transparaître à travers les bulles de message. | 90 % |
| **Roleplay avatars** | Le style d'avatar affiché à côté de chaque message : **None**, **Small circles**, **Small rectangles** ou **Glued side panel**. Enregistré uniquement sur cet appareil. | **Small circles** |
| **Keep avatars in view** | Garde les avatars visibles pendant que tu fais défiler un long message. | Désactivé |
| **Message avatar scale** | Un curseur de 75 % à 250 %. Enregistré uniquement sur cet appareil. | 100 % |
| **Échelle par défaut des sprites** | Un curseur de 50 % à 175 %. La taille de sprite propre à un chat reste prioritaire. | 100 % |

Cette section contient aussi **Largeur du chat personnalisée**, **Toujours afficher les commandes de swipe**, **Simplify Roleplay effects** (supprime les transparences et les ombres qui ralentissent l'affichage pour garder une navigation fluide), **Afficher le raisonnement dans les messages**, **Garder le raisonnement déplié**, **Faire défiler les avatars du narrateur** et **Colorer les bordures des avatars du narrateur** (utilise la couleur du nom de chaque personnage, ou la première couleur d'un dégradé). **Lecture automatique des paragraphes** avec un **Délai entre les paragraphes**, **Échelle du portrait de dialogue** et **Échelle des sprites en pied** n'ont d'effet que si **Affichage Visual novel** est activé.

## Le bouton Game

Dans **Game presentation**, **Portraits et sprites** propose deux curseurs : **Dialogue portrait scale** (de 75 % à 175 %, 100 % par défaut) et **Full-body sprite scale** (de 75 % à 275 %, 135 % par défaut).

**Affichage des dialogues** détermine le comportement de la boîte de dialogue.

- **Classic dialogue box** (valeur par défaut) affiche un seul segment actif. Les lignes plus anciennes sont rangées dans le bouton **Logs** (journaux).
- **History above dialogue box** affiche les segments précédents au-dessus de la boîte, où toute la session reste consultable en faisant défiler.

**Game text effects** (effets de texte en Game mode, activé par défaut) anime les mots dramatiques, l'emphase en MAJUSCULES, les apartés entre parenthèses et les balises d'effet de texte. Désactive-le pour un texte simple.

## Les réglages qui restent sur cet appareil

La plupart des réglages d'apparence se synchronisent avec tes autres appareils. **Display size**, **Chat font size**, **Roleplay avatars**, **Message avatar scale**, **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color**, **Marinara mouse pointer** et **Simplify Roleplay effects**, non. Ils sont enregistrés dans le navigateur que tu utilises. Pour savoir ce qui se synchronise, voir [Vue d'ensemble des paramètres](../settings/settings-overview.md).

## Guides associés

- [Polices personnalisées et Google Fonts](fonts.md)
- [Arrière-plans de chat](chat-backgrounds.md)
- [Thèmes CSS personnalisés (Theme library)](custom-css-themes.md)
- [Guide du thème CSS de fiche](card-css-theming.md)
- [Vue d'ensemble des paramètres](../settings/settings-overview.md)
