# Galeries de personnages et de personas

La section **Galerie** de la section **Images** des éditeurs de personnage et de persona conserve des images et des vidéos rattachées à un personnage ou à un persona : elles ne sont pas supprimées quand tu supprimes des chats. Sers-t'en pour les planches de référence, les variantes de tenue et les packs d'images importés. Tu peux aussi créer de nouvelles images avec l'IA et marquer une image de la galerie comme emoji ou sticker personnalisé.

## Trouver la galerie

Chaque personnage et chaque persona possède sa propre galerie. Ouvre le personnage dans le Character editor (éditeur de personnage) ou le persona dans le Persona editor (éditeur de persona), ouvre la section **Images**, puis clique sur **Gallery** en haut. La galerie d'un personnage s'intitule **Character gallery**, et celle d'un persona **Persona gallery**. Les deux fonctionnent de la même façon.

La galerie compte deux sous-onglets :

- **Images** contient les images que tu téléverses ou que tu crées avec l'IA.
- **Vidéos** contient les vidéos que tu téléverses, ainsi que les vidéos de scène et les extraits d'appel vidéo liés à ce personnage.

La **Galerie** propre à un chat, dans **Réglages du chat**, est une autre fonctionnalité. Elle contient les illustrations de scène et les pièces jointes générées pour ce seul chat. Garde-y les images de scène temporaires, et garde ici celles que tu veux conserver à long terme. Voir [La section Galerie](../media/scene-backgrounds.md#the-gallery-section).

### Ajouter des images

1. Ouvre **Images → Gallery** et sélectionne **Images**.
2. Fais glisser des fichiers image sur **Upload character images** (téléverser des images de personnage), ou clique dessus pour choisir des fichiers. Dans un persona, la zone s'appelle **Upload persona images** (téléverser des images de persona).
3. Attends la fin du téléversement. Les nouvelles images apparaissent dans la grille.

Clique sur une image pour la voir en plus grand. Chaque vignette a une commande de téléchargement et une commande de suppression.

### Ajouter des vidéos

1. Ouvre **Images → Gallery** et sélectionne **Videos**.
2. Fais glisser des fichiers vidéo sur **Upload character videos** (téléverser des vidéos de personnage), ou clique dessus pour choisir des fichiers. Dans un persona, la zone s'appelle **Upload persona videos** (téléverser des vidéos de persona).
3. Attends la fin du téléversement.

Les formats pris en charge sont MP4, WebM et MOV. Les vidéos les plus récentes sont listées en premier. Pour savoir quelles vidéos de scène et quels extraits apparaissent pour quel personnage, voir [Quelles vidéos sont listées](#which-videos-are-listed).

## Créer des images avec l'IA

Le bouton **Générer avec l'IA** de la galerie crée de nouvelles images pour ce personnage ou ce persona avec ta connexion de génération d'images. Choisis ce que tu veux créer dans **Type** :

| Type                                    | Ce que tu obtiens                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Fiche de personnage**                 | Une planche de référence, enregistrée de la même façon que depuis la section **Fiche de personnage**.                                            |
| **Arrière-plan**                        | Une image large d'un lieu, créée à partir du scénario de la fiche. Elle est enregistrée dans la galerie et étiquetée comme arrière-plan de chat. |
| **Sticker sheet** (planche de stickers) | Une image contenant plusieurs stickers, découpée en une image par sticker.                                                                       |
| **Emoji sheet** (planche d'emojis)      | La même chose, sous forme de petits emojis de visage.                                                                                            |

Avant de commencer : ajoute une connexion de génération d'images.

1. Ouvre **Images → Galerie** et clique sur **Générer avec l'IA**.
2. Choisis un **Type** et modifie le prompt si tu veux une autre apparence ou un autre lieu.
3. Pour une planche de stickers ou d'emojis, indique les noms dans **Stickers to draw** (stickers à dessiner) ou **Emoji to draw** (emojis à dessiner), séparés par des virgules. Une planche peut en contenir jusqu'à 16.
4. Les stickers et les emojis peuvent être dessinés d'après l'avatar ou la [fiche de personnage](sprites.md#character-sheet) : coche la case de l'image voulue.
5. Clique sur **Générer**.
6. Clique sur **Save as background** (enregistrer comme arrière-plan), **Save stickers** (enregistrer les stickers) ou **Save emoji** (enregistrer les emojis), ou sur **Enregistrer comme fiche de personnage**.

### Corriger le découpage d'une planche

Après la génération d'une planche de stickers ou d'emojis, chaque sticker est repéré par son contour, son arrière-plan vert est supprimé et il apparaît dans sa propre vignette avec son nom. Avec un modèle qui dessine des images transparentes (voir [Arrière-plans transparents](../media/image-providers.md#transparent-backgrounds)), la planche est plutôt demandée sur fond transparent, le vert servant seulement de solution de repli ; une planche reçue avec un fond transparent conserve ses contours tels qu'ils ont été dessinés. Les stickers enregistrés mesurent au plus 512 sur 512 pixels, et les emojis au plus 256 sur 256 ; chacun est marqué avec son nom.

- Clique sur une vignette pour la garder ou l'exclure. Les vignettes exclues ne sont pas enregistrées.
- Modifie le nom sous une vignette pour la renommer.
- Clique sur **Recut with a box** (redécouper avec un cadre) sur une vignette pour placer un cadre sur la planche entière. Fais glisser le cadre, tire sur ses coins ou dessine un nouveau cadre autour du sticker, puis clique sur **Use this box** (utiliser ce cadre).
- Clique sur **Add a sticker** (ajouter un sticker) ou **Add an emoji** (ajouter un emoji) pour découper un élément qui n'a pas été repéré.
- Clique sur **Cut again** (découper à nouveau) pour recommencer le découpage et annuler tes cadres.

### Écrire toi-même le prompt entier

Le prompt envoyé au modèle d'images est construit à partir des champs de la boîte de dialogue. Pour le modifier entièrement, par exemple pour demander des stickers de choses que le personnage aime et pas seulement du personnage, clique sur **Edit full prompt** (modifier le prompt complet). Il est envoyé exactement tel que tu l'écris. Les modifications des autres champs ne sont intégrées que lorsque tu cliques sur **Rebuild** (reconstruire), ce qui remplace aussi tes modifications. Clique sur le bouton de fermeture à côté de **Rebuild** pour revenir au prompt construit à partir des champs.

## Marquer une image de la galerie comme emoji ou sticker personnalisé

<a id="manage-a-tagged-image"></a>

Toute image de galerie peut devenir un emoji personnalisé (une petite image insérée dans le texte, écrite `:name:`) ou un sticker (une image plus grande affichée en bloc, écrite `sticker:name:`) pour les chats en mode Conversation. Clique sur le petit bouton de marquage dans le coin supérieur gauche de l'image (infobulle **Étiqueter comme emoji ou sticker**), puis sur **Créer un emoji** ou **Créer un sticker**. Pour les étapes complètes, les noms et les limites de taille, voir [Marquer une image de galerie comme emoji ou sticker](../conversation/emoji-stickers-gifs.md#tag-a-gallery-image-as-an-emoji-or-sticker).

Un emoji ou un sticker marqué dans la galerie ne fonctionne que pour ce seul personnage ou persona, dans les chats en mode Conversation qui l'incluent.

<a id="describe-pictures"></a>

## Décrire les images

Toute image de galerie peut avoir une courte description de ce qu'elle montre. Les chats Conversation utilisent les descriptions des emojis et stickers marqués pour choisir lesquels proposer (voir [Décrire les emojis et les stickers](../conversation/emoji-stickers-gifs.md#describe-emojis-and-stickers)). Une description est enregistrée avec l'image et est incluse dans un export **Marinara native**.

- Pour en écrire une, clique sur le bouton de marquage dans le coin supérieur gauche de l'image et choisis **Add description** (ajouter une description), ou **Edit description** (modifier la description) pour la changer.
- Pour les faire écrire par l'IA, clique sur **Select images** (sélectionner des images), choisis les images, puis clique sur **Describe with AI** (décrire avec l'IA). Le modèle **Image reading** (lecture des images) examine chacune et rédige une courte description. Si certaines en ont déjà une, choisis de décrire seulement celles qui n'en ont pas ou de toutes les décrire à nouveau.

Avant de commencer : les descriptions par l'IA nécessitent un modèle capable de lire les images. Marinara utilise le modèle **Image reading** si tu en as défini un sur l'onglet **Jobs** (tâches) de **Connections** (Connexions), et sinon le modèle de tes agents. Les images sont envoyées par lots de 8 au maximum, donc une grande sélection prend un moment.

La galerie propre à un chat propose le même bouton **Describe with AI** en mode sélection.

<a id="reuse-a-gallery-image-in-messages-and-greetings"></a>

## Réutiliser une image de galerie dans les messages et les salutations

Toute image de la galerie d'un personnage peut s'afficher dans le texte du chat : une salutation, un message d'exemple ou un message envoyé par le personnage. Passe le pointeur sur une image de la galerie et clique sur **Copy image reference** (copier la référence de l'image), l'icône de lien. Un fragment de Markdown est copié, à coller partout où le personnage parle :

```text
![sunset selfie](card://self/gallery/k3m2xq7.png)
```

`self` désigne le personnage qui prononce ce message. À l'affichage du message, Marinara remplace `self` par ce personnage et charge l'image depuis sa galerie.

Cela fonctionne dans :

- **First message** (message d'accueil), **Alternate greetings** (salutations alternatives) et **Example dialogue** (exemples de dialogue) sur la fiche de personnage. L'aperçu Markdown du champ affiche l'image pendant que tu modifies le texte.
- Tout message envoyé par un personnage, en mode Roleplay comme en mode Conversation.
- Les chats de groupe. Dans une réponse à plusieurs intervenants, `self` est résolu pour chaque intervenant. Si la galerie de l'intervenant ne contient pas le fichier, Marinara le cherche chez les autres personnages du chat, dans l'ordre du chat. Si deux personnages ont le même nom de fichier, l'image propre à l'intervenant l'emporte.

Cela ne fonctionne pas dans :

- **Tes propres messages**. Ils n'ont pas de personnage qui parle : une référence `self` s'affiche donc comme une image cassée. Pour publier toi-même l'image d'un personnage, tape dans le champ de recherche de la **Gallery** (galerie) du chat et clique sur l'image. La forme complète `card://characters/<id>/...` est alors écrite pour toi.
- **Les messages système**. Ils n'affichent pas les images Markdown : la référence s'affiche donc comme du texte.
- **Les galeries de persona**. Tes messages n'ont pas d'intervenant : utilise donc la forme de persona `card://personas/<id>/gallery/<file>`.

Un lien complet contient l'id interne du personnage, et les id sont régénérés à l'import d'un personnage : les liens complets se brisent donc pour toute personne avec qui tu partages le personnage. La forme `self` ne contient aucun id. Elle fonctionne encore après un export puis un import **Marinara native**, car l'export inclut les images de la galerie avec leur nom de fichier. Les exports **Compatible PNG card** et **Compatible JSON** n'incluent pas la galerie : aucune référence de galerie ne peut donc fonctionner après un partage de ce type. Ces deux exports remplacent aussi les images de salutation enregistrées localement par leurs liens web d'origine. Utilise **Marinara native** quand un personnage utilise des images de galerie.

<a id="save-web-images-from-greetings"></a>

### Enregistrer les images web des salutations

Beaucoup de fiches affichent dans leurs salutations des images venues d'autres sites web, et ces liens peuvent cesser de fonctionner. Quand **First message** ou **Alternate greetings** affichent des images web, la section **Salutations et dialogue** propose un bouton **Save images locally** (enregistrer les images localement).

1. Ouvre la section **Salutations et dialogue**.
2. Clique sur **Save images locally**. Marinara télécharge les images dans la galerie et remplace chaque lien par une référence `card://self/gallery/...`.
3. Clique sur **Save** (enregistrer) pour conserver les nouveaux liens.

Rien n'est téléchargé tant que tu ne cliques pas sur le bouton. Seules les images PNG, JPEG, GIF et WebP d'au plus 10 Mo et 40 mégapixels sont enregistrées. Les liens vers ton propre ordinateur ou ton réseau domestique sont refusés. Une image qui ne peut pas être enregistrée garde son lien web, et un avertissement en indique la raison.

**Restore web links** (restaurer les liens web) remet les liens d'origine dans les salutations. Les copies enregistrées restent dans la galerie jusqu'à ce que tu les supprimes. Les images des lorebooks ne sont pas concernées.

<a id="which-videos-are-listed"></a>

## Quelles vidéos sont listées

Le sous-onglet **Vidéos** liste les vidéos de scène générées dans les chats avec ce personnage, ainsi que les extraits d'appel vidéo. Les galeries qui listent une vidéo dépendent de sa provenance :

- Un message vidéo de Conversation est listé pour les personnages qu'il montre : le personnage qui l'a envoyé et toute personne qu'il nomme. Un prénom suffit s'il commence par une majuscule et si personne d'autre dans le chat ne porte le même prénom. Tout le monde dans le chat est inclus quand le texte demande une photo ou un selfie de groupe. Les noms entre guillemets ne comptent pas.
- La galerie de ton persona ne liste un extrait que s'il nomme ton persona.
- Les vidéos plus anciennes, et celles des chats Roleplay et Game mode, sont listées pour chaque personnage et pour le persona de leur chat.

## Guides associés

- [Créer et modifier des personnages](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Emojis, stickers et GIF personnalisés](../conversation/emoji-stickers-gifs.md)
- [Arrière-plans de scène et galerie](../media/scene-backgrounds.md)
