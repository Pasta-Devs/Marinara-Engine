# Organiser ta bibliothèque de personnages

Le panneau **Characters** (personnages) est la liste, dans la barre latérale, de tous les personnages que tu as créés ou importés. Sers-t'en pour rechercher, trier, regrouper des personnages dans des dossiers, marquer des favoris, filtrer par tags, et exporter ou supprimer plusieurs personnages d'un coup.

## Le panneau Characters

Depuis le haut du panneau, tu peux :

- Cliquer sur **Download** (télécharger) pour ouvrir le [Card browser](bot-browser.md) et trouver des personnages sur des sites publics.
- Cliquer sur **Add** (ajouter) pour ouvrir la fenêtre **Create character** (créer un personnage).
- Cliquer sur **Import / Export** (importer / exporter) pour importer des fichiers de personnage ou exporter plusieurs personnages. Voir [Importer et exporter des fiches de personnage](import-export.md).
- Cliquer sur **More actions** (plus d'actions), le bouton **⋯** à côté du menu de tri, et choisir **Select characters** (sélectionner des personnages) pour activer le mode sélection et agir en bloc.

Chaque ligne affiche l'avatar, le nom, une ligne de titre facultative, le créateur et la version, jusqu'à 3 tags et une estimation approximative du nombre de tokens (un token est un petit morceau de texte). Une petite étoile signale un favori. Passe le pointeur sur une ligne pour voir **Duplicate** (dupliquer) et **Delete** (supprimer). Si tu as beaucoup de personnages, clique sur **Load more** (charger plus) en bas pour charger la page suivante.

### Vue en grille

Les boutons **List view** (vue en liste) et **Grid view** (vue en grille) se trouvent au bout du titre **Characters**, au-dessus de la liste. Marinara retient ton choix pour chaque panneau.

La grille montre une image par personnage, avec plus de colonnes quand le panneau s'élargit. Fais glisser le curseur **Picture size** (taille des images), à côté des boutons, pour réduire ou agrandir les images, de 10 % à 300 %. Le bouton **Full screen** (plein écran) dans l'en-tête du panneau ouvre la grille sur toute la fenêtre. Ce bouton n'existe pas sur téléphone. Appuie sur **Escape** ou sur le bouton de fermeture pour revenir. L'ouverture d'un éditeur la ferme aussi. Clique sur une image pour voir la fiche en plus grand. De là, **Edit character** (modifier le personnage) ouvre l'éditeur et **Chat now** (discuter maintenant) lance un chat.

### Faire flotter le panneau Characters (ordinateur)

Clique sur **Float Characters** (faire flotter Characters) dans l'en-tête du panneau (le bouton image dans l'image), ou fais glisser fermement l'en-tête, pour ouvrir le panneau dans sa propre fenêtre à côté de ton travail. Étiré en largeur, il affiche les lignes de la liste sur deux colonnes, et sur trois dans une fenêtre très large. Le déplacement, l'ancrage et la fermeture fonctionnent comme pour Settings : voir [Faire flotter un panneau à côté de ton travail](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

<a id="search"></a>

## Recherche

Saisis du texte dans le champ de recherche en haut. Le texte indicatif affiche **Search characters/tags** (rechercher des personnages/tags). Le texte simple est comparé au nom, au titre, à la description et aux tags d'un personnage, sans tenir compte de la casse. Taper `knight` affiche tous les personnages dont l'un de ces champs contient "knight".

| Recherche | Ce qu'elle trouve |
| --- | --- |
| `male genshin` ou `male,genshin` | Les fiches qui portent ces deux tags exacts. |
| `male "Modern AU"` | Mets entre guillemets un tag qui contient des espaces ou des virgules. |
| `-tag:"slow burn"` | Masque toutes les fiches qui portent ce tag, même si le reste de ta recherche leur correspond. |
| `-vampire` | La même chose, pour un tag d'un seul mot. Tu peux omettre les guillemets. |
| `mage -tag:"villain"` | Les fiches correspondant à "mage", sans celles taguées "villain". |

Les recherches de phrases habituelles fonctionnent toujours. La même recherche fonctionne pour les personas.

## Tri

Choisis un ordre dans le menu déroulant de tri, à côté du champ de recherche.

| Option | Ce qu'elle fait |
| --- | --- |
| **Manual order** (ordre manuel) | L'ordre que tu as défini toi-même. |
| **A-Z** | Les noms de A à Z. |
| **Z-A** | Les noms de Z à A. |
| **Newest** (plus récents) | Les créations les plus récentes d'abord. |
| **Oldest** (plus anciens) | Les créations les plus anciennes d'abord. |
| **Favorites** (favoris) | Les favoris d'abord, puis le reste. |
| **Most tokens** (le plus de tokens) | Les cartes les plus volumineuses d'abord, selon l'estimation affichée sur chaque ligne. Les dossiers sont triés selon le total de leurs cartes. |
| **Fewest tokens** (le moins de tokens) | Les cartes les moins volumineuses d'abord. |

Le tri par taille t'aide à repérer les fiches à raccourcir ou à développer. Le nombre estime la taille du texte propre à la fiche sans passer par le tokenizer de ton modèle. Les personas, les lorebooks et les presets de prompt proposent les deux mêmes tris.

Pour définir un ordre manuel, fais glisser une ligne vers le haut ou vers le bas, ou appuie sur <kbd>Alt</kbd>+<kbd>Up</kbd> ou <kbd>Alt</kbd>+<kbd>Down</kbd> sur une ligne qui a le focus. Dans les deux cas, le tri passe sur **Manual order**.

## Dossiers

Les dossiers regroupent des personnages liés, par exemple par histoire ou par série, pour qu'une longue liste soit plus facile à parcourir. Ils sont facultatifs.

1. Clique sur **New folder** (nouveau dossier), saisis un nom et clique sur **Create** (créer).
2. Pour le renommer plus tard, double-clique ou double-tape dessus, ou sélectionne-le et appuie sur <kbd>F2</kbd>. Saisis le nouveau nom et appuie sur <kbd>Enter</kbd>.
3. Fais glisser une ligne de personnage sur le dossier pour l'y ranger. Dès que tu as un dossier, une ligne d'aide indique **Drag and drop characters to folders, double-click or double-tap to rename**.

Pour ressortir un personnage, passe le pointeur sur sa ligne dans le dossier et clique sur le bouton de retrait du dossier, ou fais-le glisser en dehors. Clique sur un dossier pour le déplier ou le replier. Le nombre à côté de son nom indique combien de personnages il contient.

Sur écran tactile, appuie longuement sur une ligne pour la saisir, puis fais-la glisser. Un balayage normal fait toujours défiler la liste.

Pour en déplacer plusieurs à la fois, maintiens une ligne et touche d'autres lignes avec un deuxième doigt pour les ajouter à une pile. Fais ensuite glisser la pile sur un dossier.

Pour supprimer un dossier, passe le pointeur dessus et clique sur son bouton corbeille. Un dossier qui contient des personnages te demande de confirmer : **Delete "name"? Its N characters will stay in the library and move out of the folder.** Un dossier vide est supprimé immédiatement. Supprimer un dossier ne supprime jamais les personnages qu'il contient.

<a id="folders-inside-folders"></a>

### Sous-dossiers

Un dossier peut contenir d'autres dossiers, sur six niveaux au maximum. Par exemple, un dossier **Fantasy** peut contenir un dossier par série. Les dossiers s'imbriquent de la même façon dans les panneaux Characters, Personas, Lorebooks, Agents et Presets, dans **Connections** (Connexions) et dans la liste des chats.

- Pour créer un dossier dans un autre, passe le pointeur sur le dossier, clique sur **New subfolder** (nouveau sous-dossier) et saisis un nom. Dans **Connections**, **New subfolder** et **Move folder** (déplacer le dossier) se trouvent dans le menu **⋯** du dossier.
- Pour ranger un dossier dans un autre, fais-le glisser sur le nom de cet autre dossier. Pour le placer à côté d'un dossier, au même niveau, dépose-le plutôt au-dessus ou au-dessous de ce dossier.
- Tu peux aussi passer le pointeur sur le dossier, cliquer sur **Move folder** et choisir sa destination. **Top level** (premier niveau) le sort de tous les dossiers. Tu peux déplacer les dossiers de regex, d'outils et de profils uniquement avec **Déplacer le dossier**.

Replier un dossier masque les dossiers qu'il contient. Le nombre à côté d'un dossier compte les éléments de ce dossier et de ses sous-dossiers. Une recherche déplie tous les dossiers qui mènent à un résultat. Les sélecteurs, comme ceux des presets et des lorebooks dans les réglages d'un chat, affichent eux aussi les sous-dossiers sous leur dossier parent.

Supprimer un dossier rangé dans un autre fait passer son contenu, sous-dossiers compris, dans son dossier parent. Supprimer un dossier de premier niveau fait remonter ses sous-dossiers au premier niveau.

Un dossier ne peut aller ni dans lui-même, ni dans l'un de ses propres sous-dossiers, ni au-delà de six niveaux. Si tu essaies, Marinara t'explique pourquoi.

### Utiliser un dossier comme liste de participants d'un chat de groupe

Chaque dossier est aussi une liste de participants enregistrée pour les chats de groupe. Quand tu configures un chat avec plusieurs personnages, **Tout ajouter** sur un dossier du sélecteur de personnages ajoute en une étape tous les personnages qu'il contient. Voir [Chats de groupe et conversations de groupe](../chats/group-chats.md).

## Favoris et tags

### Favoris

Ouvre un personnage et clique sur son étoile **Favorite** (favori) pour l'activer ou la désactiver. Tu ne peux pas la régler depuis la liste du panneau. Les favoris affichent une petite étoile. Sous le champ de recherche, trois boutons filtrent la liste :

- **All** (tous) affiche tous les personnages.
- **Favs** (favoris) n'affiche que les favoris.
- **Non-favs** (non favoris) n'affiche que les personnages qui ne sont pas en favoris.

Tu peux aussi choisir **Favorites** dans le menu déroulant de tri pour placer les favoris en haut.

### Tags

Les tags sont des étiquettes comme `fantasy` ou `slow burn`. Tu les ajoutes dans l'éditeur de personnage. Voir [Informations de base](creating-and-editing-characters.md#basics). Dans le panneau, clique sur une pastille de tag, sur n'importe quelle ligne, pour ne garder que les personnages qui partagent ce tag.

Dès que tes personnages ont des tags, un bouton **Tags** apparaît avec un nombre, par exemple **Tags (12)**. Clique dessus pour ouvrir la liste complète :

- Clique sur un tag pour l'inclure comme filtre. Clique une deuxième fois pour l'exclure, et une troisième pour l'enlever.
- Avec plusieurs tags inclus, **All (AND)** (par défaut) affiche les personnages qui les portent tous. **Any (OR)** affiche ceux qui en portent au moins un.
- Clique sur le bouton corbeille d'un tag pour supprimer ce tag de tous les personnages qui le portent. Une confirmation t'est demandée : **Remove tag "name" from all characters?**
- **Clear** (effacer) apparaît dès qu'un filtre de tag est actif. Clique dessus pour effacer les filtres de tag.

Tu peux aussi exclure un tag avec `-tag:` dans le champ de recherche, comme le montre [Recherche](#search).

<a id="export-or-delete-many-characters"></a>

## Exporter ou supprimer plusieurs personnages

1. Clique sur **More actions** (le bouton **⋯** à côté du menu de tri), puis sur **Select characters**. Une case à cocher apparaît sur chaque ligne.
2. Clique sur les personnages voulus. L'en-tête du panneau indique combien sont sélectionnés.
3. Sers-toi de la barre d'actions en bas.

La barre d'actions comporte ces boutons :

- **Move** (déplacer) place les personnages sélectionnés dans un dossier.
- **Tags** ajoute, retire ou renomme des tags sur tous ces personnages.
- **Exporter** ouvre la fenêtre **Exporter le personnage**, où tu choisis un format. Marinara télécharge un seul zip avec un fichier par personnage, ou seulement le fichier du personnage si un seul est sélectionné. Voir [Exporter plusieurs personnages à la fois](import-export.md#export-many-characters-at-once).
- **Delete** supprime les personnages sélectionnés. Une confirmation t'est d'abord demandée : **Delete N characters?**

En mode sélection, tu peux aussi faire glisser ensemble les personnages sélectionnés dans un dossier. Pour les formats de fichiers, voir [Importer et exporter des fiches de personnage](import-export.md).

## Guides associés

- [Importer et exporter des fiches de personnage](import-export.md)
- [Créer et modifier des personnages](creating-and-editing-characters.md)
- [Chats de groupe et conversations de groupe](../chats/group-chats.md)
