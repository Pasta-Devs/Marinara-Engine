# Garde-robe : tenues et transformations

La garde-robe conserve des apparences que tu peux appliquer à un personnage ou à un persona dans un chat, sans recopier tout le champ **Apparence** : vêtements de tous les jours, maillot de bain, forme de loup-garou ou déguisement. Rien ne change tant que tu ne choisis pas un élément dans un chat. La seule exception est une [tenue par défaut](#set-a-default-outfit).

Il existe deux types d'éléments :

- Une **tenue** s'ajoute à Apparence. Dans les chats où elle est portée, l'IA lit Apparence suivi de `Outfit (name): …`.
- Une **transformation** remplace Apparence, par exemple une forme de loup-garou, une forme plus puissante ou un déguisement. L'IA lit `Form (name): …` à la place d'Apparence, et la tenue par défaut est retirée aussi. Une tenue que tu choisis dans le chat peut toujours être portée avec la transformation.

Tu peux utiliser un élément qui n'a pas de prose. L'IA lit sa description à la place, ou ses tags d'image cochés s'il n'y a pas de description, comme `Outfit (Pyjamas): striped flannel pyjamas`, ou `Current outfit: name` quand il n'a rien de tout cela. Une transformation sans prose ne remplace pas Apparence : l'Apparence de la fiche et la tenue par défaut restent, suivies de la ligne de la transformation. Un élément qui n'a qu'un nom et un dossier de sprites fonctionne quand même.

## Ajouter une tenue ou une transformation

La **Garde-robe** se trouve sous le champ **Apparence**, dans la section **Apparence** de l'éditeur de personnage ou de persona. Voir [Créer et modifier des personnages](creating-and-editing-characters.md).

1. Clique sur **Ajouter une tenue** ou **Ajouter une transformation**.
2. Facultatif : clique sur son titre, comme **Tenue 1**, et saisis un nom comme `Pyjamas`. Les noms peuvent compter jusqu'à 60 caractères.
3. Facultatif : saisis une **Description** d'une ligne, comme `white terry bathrobe`, de 120 caractères au plus. Elle s'affiche sous le menu de l'élément dans **Réglages du chat → Garde-robe**, et Character Tracker la lit pour choisir l'élément. Le narrateur la voit dans le court rappel `<current_wardrobe>` pendant que l'élément est porté, ou quand un [tag mot-clé](#bring-up-an-item-with-keyword-tags) le fait apparaître.
4. Décris son apparence dans l'onglet **Prose**, ou tape quelques mots et laisse la baguette terminer. Voir [Terminer un élément avec la baguette](#finish-an-item-with-the-wand). Passe à tout moment de **Tenue** à **Transformation** ; le **?** à côté du sélecteur explique les deux.
5. Facultatif : ouvre **Tags d'image** et ajoute des tags et des **Negative tags** (tags négatifs) pour les prompts d'image, comme pour Apparence.
6. Facultatif : choisis un dossier de sprites sous **Sprites**, comme un dossier `Pyjamas`. Le menu liste les dossiers d'expressions et de sprites en pied ; un dossier de visages et un dossier de sprites en pied de même nom constituent un seul choix, et un dossier qui n'a qu'un type l'indique, comme `Beach (full-body only)`. Crée les dossiers dans la section **Images**, sous **Sprites**. Voir [Sprites de personnage](sprites.md#folders-and-selection).
7. Facultatif : ouvre **Images** et clique sur **Ajouter une image** pour ajouter jusqu'à quatre images de l'apparence, chacune avec une légende, ou sur **Générer avec l'IA** pour en dessiner une. Voir [Générer une image d'un élément](#generate-a-picture-of-an-item).
8. Facultatif : sous **Tags**, saisis des étiquettes comme `date, sportswear` et appuie sur <kbd>Enter</kbd> ou clique sur **Ajouter**. La liste sous le champ suggère les tags des autres éléments de la fiche. Clique sur un tag pour en faire un mot-clé : il brille et affiche une clé. Voir [Faire apparaître un élément avec des tags mots-clés](#bring-up-an-item-with-keyword-tags).
9. Facultatif, pour les tenues seulement : clique sur l'étoile à côté du bouton de suppression pour en faire la tenue par défaut de la fiche. Une seule tenue peut être celle par défaut. Si tu cliques sur l'étoile d'une autre tenue, c'est elle qui devient la tenue par défaut.
10. Clique sur **Enregistrer**.

Une garde-robe contient jusqu'à 100 éléments.

Pour retirer un élément, clique sur son bouton de corbeille, confirme avec **Supprimer**, puis clique sur **Enregistrer**. Les chats qui avaient choisi l'élément cessent de le porter. Leur autre choix dans la garde-robe reste.

<a id="wear-an-item-in-a-chat"></a>

## Porter un élément dans un chat

1. Ouvre **Réglages du chat** et déplie **Garde-robe**.
2. Trouve le personnage ou le persona. Chacun qui possède des éléments de garde-robe a un menu **Tenue**, et un menu **Forme** quand la fiche possède une transformation.
3. Choisis un élément. Choisis **Aucune** pour retirer la tenue, ou **Original** pour abandonner la transformation.

Quand la fiche a une tenue par défaut, le menu propose **Par défaut (nom)**, ce que le chat porte jusqu'à ce que tu choisisses autre chose. Le menu liste aussi la même tenue sous son propre nom, ce qui [la fait porter comme une tenue à part entière](#set-a-default-outfit). Lorsqu'une transformation avec prose est choisie, le menu affiche **Aucune** au lieu de la tenue par défaut, puisque la transformation retire la tenue par défaut. Chaque menu n'efface que son propre choix : efface donc les deux pour retrouver l'apparence d'origine de la fiche. Le choix est enregistré dans le chat, pas dans la fiche, et s'applique à partir de la réponse suivante.

<a id="let-the-character-tracker-change-outfits"></a>

### Laisser Character Tracker changer les tenues

Character Tracker peut changer la tenue et la forme pour toi. Active **Changer les tenues et les formes selon l'histoire** dans ses réglages de **Garde-robe**. Quand un personnage change de vêtements ou se transforme dans une réponse, le tracker choisit la tenue ou la forme correspondante dans la garde-robe de ce personnage, et une courte note t'indique ce qui a changé.

- Le tracker peut aussi retirer une tenue, par exemple quand le personnage porte quelque chose qu'aucune tenue ne décrit, comme un peignoir après une douche. Le personnage porte alors ce que le tracker écrit dans son champ **Tenue**, et la tenue par défaut est retirée aussi.
- Si le tracker choisit la tenue par défaut, elle redevient la tenue [par défaut](#set-a-default-outfit). Si une transformation avec prose est active, la tenue est alors portée comme une tenue à part entière. Quand une transformation prend fin, le personnage retrouve sa forme d'origine.
- Character Tracker ne change jamais le persona. Pour cela, active le même réglage dans **Persona Stats**, qui change alors la tenue et la forme du persona de la même manière. Un persona qui est aussi l'un des personnages du chat est laissé à Character Tracker.
- Si le tracker nomme un élément qui n'existe pas, le choix actuel reste.
- Verrouille le champ **Tenue** d'un personnage dans le tracker pour conserver sa tenue, ou son champ **Apparence** pour conserver sa forme.

Le narrateur voit la nouvelle tenue à partir de la réponse suivante. Un swipe ou une réponse régénérée n'annule pas le changement ; choisis de nouveau la tenue dans **Garde-robe** si tu veux la retrouver. Voir [Référence des agents téléchargeables](../agents/built-in-agents.md).

<a id="set-a-default-outfit"></a>

## Définir une tenue par défaut

La tenue par défaut est ce que porte le personnage dans un chat qui ne choisit aucune tenue, par exemple ses vêtements habituels. Pour la définir, clique sur l'étoile d'une tenue.

Une tenue par défaut fonctionne comme une tenue choisie : l'IA la lit après Apparence, et ses tags d'image, son dossier de sprites et ses images de référence s'appliquent. Il y a une différence. Une tenue choisie est aussi répétée à l'IA après l'historique du chat, pour que le narrateur ne l'oublie pas. La tenue par défaut n'est pas répétée, pour que les personnages puissent changer de vêtements librement dans l'histoire.

- Choisir une autre tenue dans un chat la remplace ; choisir de nouveau **Par défaut (nom)** la rétablit.
- **Aucune** retire complètement la tenue, y compris celle par défaut, pour que le chat lise l'Apparence de la fiche telle qu'elle est écrite.
- Une transformation portée avec prose retire aussi la tenue par défaut, puisque la transformation décrit toute l'apparence, avec ou sans vêtements.
- Le menu liste aussi la tenue par défaut sous son propre nom : la choisir ainsi la porte comme une tenue explicite, rappel compris, et elle reste portée sous toute transformation.

<a id="finish-an-item-with-the-wand"></a>

## Terminer un élément avec la baguette

La baguette au bout de la rangée **Prose** et **Tags d'image** d'un élément ouvert réécrit cet élément. Elle n'en crée jamais un nouveau. Crée un élément, note quelques détails, par exemple le nom `outfit a for beach` et une ligne de prose, puis clique sur la baguette.

- Sur **Prose**, elle écrit le nom, la **Description** et la prose à partir du contenu actuel de l'élément, avec la fiche comme référence. Elle lit aussi les noms et les descriptions de tes autres éléments, pour n'en répéter aucun. Pour une tenue, la baguette décrit seulement ce qui est porté et transporté. Pour une transformation, elle décrit toute l'apparence modifiée. Elle garde un nom qui semble terminé, comme `Beach bikini set`, et remplace un nom provisoire.
- Sur **Tags d'image**, elle écrit les tags de l'élément : des tags de vêtements pour une tenue, puisque les tags de la fiche couvrent déjà le corps, et toute l'apparence pour une transformation, dont les tags remplacent ceux de la fiche. Les tags existants qui ne viennent pas du texte de l'élément, comme un déclencheur de LoRA, sont gardés au début, et les **Negative tags** ne sont pas touchés.

Elle utilise la même connexion que la baguette de la fiche (voir [Écrire un champ de fiche avec la baguette](creating-and-editing-characters.md#write-a-card-field-with-the-wand)) et ne change que ton brouillon non enregistré. Pour retrouver l'élément tel qu'il était, clique sur **Undo** (annuler) dans le message qui s'affiche quand elle a terminé. Si tu modifies ces champs pendant son exécution, ou changes de fiche, le résultat tardif n'écrase pas ton travail.

<a id="generate-a-picture-of-an-item"></a>

## Générer une image d'un élément

Dans les **Images** d'un élément, clique sur **Générer avec l'IA**. Le générateur d'avatar s'ouvre, réglé pour dessiner le personnage de la tête aux pieds, afin que toute la tenue soit visible. Son prompt est rempli comme un chat ne portant que cet élément l'enverrait : **Apparence** suivie de la tenue, ou seulement la transformation, sous forme de tags d'image si la fiche les utilise, avec leurs tags négatifs. L'avatar et la [fiche de personnage](sprites.md#character-sheet) sont proposés comme référence de ressemblance. Clique sur **Add to pictures** (ajouter aux images) pour ajouter le résultat aux images de l'élément, où tu peux lui donner une légende ou cocher **Avatar while worn** (avatar quand l'élément est porté).

## Utiliser une image comme avatar pendant le port

1. Ouvre les **Images** d'une tenue ou d'une transformation. Tu peux aussi cliquer sur l'image ronde sur la rangée de l'élément, qui les ouvre pour toi.
2. Sous une image, coche **Avatar while worn**.
3. Facultatif : clique sur **Ajuster le recadrage** pour la cadrer comme un avatar.

Dans un chat où l'élément est porté, cette image remplace l'avatar du personnage ou du persona. Elle s'affiche à côté des messages (les anciens aussi), dans l'en-tête du chat et dans les portraits du tracker. La fiche garde son propre avatar : la bibliothèque affiche l'avatar habituel, et tous les autres chats utilisent leurs propres choix de garde-robe.

- Une transformation portée est prioritaire sur la tenue. Le chat affiche l'image marquée de la transformation, ou l'avatar habituel si elle n'en a pas, même quand la tenue a une image marquée.
- Les sprites d'expression restent prioritaires là où ils remplacent les avatars (**Avatars d'expression**, **Utiliser les sprites d'expression pour les portraits des trackers**). Il en va de même pour un portrait de scène défini dans le tracker.
- La liste des chats et les notifications gardent l'avatar habituel.

Chaque image a aussi **Reference for image generation** (référence pour la génération d'images), activé par défaut. Décoche-le pour une image qui ne doit servir que d'avatar : elle n'est alors jamais envoyée à la génération d'images. Les deux sont indépendants : un portrait simple peut donc servir d'avatar et une fiche de personnage avec plusieurs vues, de référence. Pour une transformation, sa première image marquée comme référence remplace l'avatar ou la fiche de personnage dans la génération d'images.

<a id="bring-up-an-item-with-keyword-tags"></a>

## Faire apparaître un élément avec des tags mots-clés

Les tags mots-clés font apparaître les tenues et les transformations que le personnage possède sans les porter, quand l'histoire les rend pertinentes. Quand l'un des deux derniers messages nomme un mot-clé (comme mot entier, sans distinction de majuscules), la note `<current_wardrobe>` liste cet élément avec sa description, comme `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` ou `Forms Miyu can take that fit the scene, to use only if the story calls for one`.

Elle liste au plus trois éléments par personnage à chaque tour ; quand davantage correspondent, comme plusieurs tenues `casual`, Marinara les fait alterner. Les éléments déjà portés ne sont jamais listés, et les tags eux-mêmes ne parviennent jamais à l'IA.

Les tags qui ne sont pas des mots-clés ne servent qu'à étiqueter les éléments pour toi et les agents. Ils ne changent pas l'ordre des éléments et ne sont jamais envoyés à l'IA ni aux prompts d'image. Un élément replié affiche ses tags sous son nom. Un élément accepte jusqu'à 20 tags de 40 caractères au plus ; un tag qui ne diffère d'un tag existant que par les majuscules n'est pas ajouté. Les packages d'agents peuvent lister les éléments avec leurs tags, en choisir un par tag, comme une tenue portant le tag `date`, et changer les tags d'un élément sans toucher au reste de la fiche. **Professor Mari** peut aussi les lire et les écrire.

## Importer ou exporter une garde-robe

Clique sur **Import / Export** (importer / exporter) dans la **Garde-robe** pour ouvrir **Import / Export wardrobe** (importer / exporter la garde-robe).

- **Export JSON** (exporter en JSON) télécharge les tenues et les transformations de la fiche dans un seul fichier JSON. Coche **Include N pictures** (inclure N images) (N est le nombre d'images) pour mettre les images de référence et d'avatar dans le fichier, ce qui le rend plus volumineux.
- **Import JSON** (importer du JSON) charge des éléments depuis un export de garde-robe Marinara, une garde-robe Slurp, un JSON de fiche de personnage ou une liste de tenues. Dépose les fichiers sur la zone, ou colle du JSON, puis clique sur **Preview items** (aperçu des éléments). Coche les éléments voulus et clique sur **Import N items** (importer N éléments). Active **Replace current wardrobe** (remplacer la garde-robe actuelle) pour remplacer tes éléments au lieu d'ajouter à leur suite.

Les éléments qui dépassent la limite de 100 sont écartés. Clique sur **Enregistrer** pour conserver les éléments importés.

## Comment la garde-robe est utilisée

Cette section décrit ce que chaque partie de Marinara fait d'un élément porté.

### Le narrateur

Dans un chat où quelque chose est porté, le prompt se termine par une courte note `<current_wardrobe>` après l'historique du chat. Elle donne chaque transformation et tenue portée sur une courte ligne, avec sa description, ou le début de sa prose s'il n'a pas de description (comme `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), pour les personnages et le persona, et indique qu'une forme change l'apparence du personnage et qu'une tenue remplace les vêtements qu'elle contient. La description complète reste dans Apparence. Les éléments évoqués par les tags mots-clés sont listés ensuite. Un chat où rien n'est porté et où aucun mot-clé ne correspond ne reçoit pas la note.

Pour placer la note ailleurs en Roleplay, ajoute un marqueur **Current wardrobe** (garde-robe actuelle) à ton [preset](../prompts/presets.md) et fais-le glisser à cet endroit ; masque le marqueur pour omettre la note. Les presets peuvent aussi placer la tenue seule avec `{{outfit}}` et `{{personaOutfit}}`. Ces macros sont vides quand rien n'est porté. Apparence inclut déjà la tenue : la plupart des presets n'ont donc besoin d'aucune des deux.

### Prompts d'image

- Quand la fiche utilise **Tags d'image**, les tags cochés d'une tenue viennent après eux. Sans tags cochés, sa prose est ajoutée à la place. Ses **Negative tags** sont ajoutés à ceux de la fiche.
- Les tags cochés et les tags négatifs d'une transformation remplacent ceux de la fiche. Sans eux, les prompts d'image utilisent la prose de la transformation, jamais les tags de la fiche. Une transformation sans prose ni tags cochés conserve les tags de la fiche.
- La description de la scène, y compris la ligne de tenue de Character Tracker, garde la priorité sur la garde-robe.

### Sprites

Pendant qu'un élément avec un dossier de sprites est porté, le chat affiche les sprites de ce dossier. Il utilise aussi le dossier de même nom de l'autre type (expressions ou sprites en pied). **Expression Engine** y fait aussi ses choix.

- Pour une tenue, une expression absente du dossier vient de tes sprites non classés, ou à défaut d'un autre dossier.
- Une transformation n'affiche que les sprites de son propre dossier . Seulement si le dossier n'a aucun sprite d'expression, ou aucun sprite en pied, Marinara utilise tes autres sprites de ce type.
- Quand une transformation et une tenue sont portées ensemble, le dossier de la transformation l'emporte. Un dossier supprimé compte comme s'il n'y avait pas de dossier.
- Un avatar 2D construit à partir de sprites suit le même dossier, et une configuration PNGTuber enregistrée affiche la version de chaque visage de ce dossier quand elle existe.

Quand un élément n'est pas porté, Expression Engine n'utilise pas son dossier pour un simple nom d'expression : un simple `neutral` affiche ton `neutral` non classé, pas le `neutral_white` de la tenue. Le moteur voit toujours ces sprites et peut en choisir un par son nom complet, et une expression qui n'existe que dans ce dossier reste utilisée. Les dossiers liés à aucun élément fonctionnent comme avant.

Dans **Images → Sprites**, un dossier lié affiche une étiquette comme **Tenue · White Raven** ; clique dessus pour ouvrir cet élément dans la garde-robe. De retour dans l'élément, **Afficher White Raven dans Sprites**, sous le sélecteur de dossier, ouvre le dossier.

<a id="reference-pictures"></a>

### Images de référence

Avec **Envoyer l'avatar en référence** activé, Illustrator, les selfies et les clips (sauf un clip qui part de l'avatar) envoient les images de référence d'une tenue portée après l'avatar ou la fiche de personnage. Pour une transformation portée, ils envoient sa première image de référence à la place de l'avatar ou de la fiche de personnage. Une image dont **Reference for image generation** est désactivé n'est jamais envoyée.

- Pour Illustrator, elles suivent **Envoyer les images de référence à**, pour que son rédacteur de prompts puisse aussi les voir. Voir [Illustrator](../media/illustrator-agent.md). Les selfies les envoient toujours au modèle d'image, comme l'avatar.
- L'image propre à chaque personnage passe en premier ; les images de tenue remplissent les places restantes.
- Un service d'images qui part de sa première référence pour créer l'image, comme Arli AI, ne reçoit que la première image de référence d'une transformation.
- Un clip dont la première image est l'avatar n'envoie aucune image de garde-robe : il part de l'avatar, ou d'un sprite en l'absence d'avatar.
- Régénérer une image renvoie les mêmes images, dans la mesure où la connexion utilisée les accepte : une connexion qui part de sa première référence ne reçoit que les images de transformation.
- Les fiches exportées emportent les images.
- Sur NovelAI V5, coche **Uniquement la tenue** sous une image de tenue quand quelqu'un d'autre y porte les vêtements : NovelAI reprend alors les vêtements, pas le visage de cette personne. Voir [Fournisseurs d'images](../media/image-providers.md).

Avec **Envoyer l'avatar en référence** désactivé, aucune image de la garde-robe n'est envoyée. Une fiche de personnage avec **Use as reference for illustrations** (utiliser comme référence pour les illustrations) activé part toujours avec les illustrations et les selfies, sauf tant qu'une transformation avec une image de référence est portée, car la fiche montrerait la mauvaise apparence.

## Guides associés

- [Créer et modifier des personnages](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Sprites de personnage](sprites.md)
- [Réglages du chat](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
