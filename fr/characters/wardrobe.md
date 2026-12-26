# Garde-robe : tenues et transformations

La garde-robe contient des apparences qu'un chat peut appliquer à un personnage ou à un persona sans recopier tout le champ **Apparence** : vêtements de tous les jours, maillot de bain, forme de loup-garou ou déguisement. Rien ne change tant qu'un chat ne choisit pas un élément : le jeu habituel reste donc le même. La seule exception est une [tenue par défaut](#set-a-default-outfit).

Il existe deux types d'éléments :

- Une **tenue** s'ajoute à Apparence. Dans les chats où elle est portée, l'IA lit Apparence suivi de `Outfit (name): …`.
- Une **transformation** remplace Apparence, par exemple une forme de loup-garou, une forme plus puissante ou un déguisement. L'IA lit `Form (name): …` à la place d'Apparence, et la tenue par défaut est retirée avec elle. Une tenue choisie dans le chat peut toujours être portée par-dessus.

Un élément sans prose compte tout de même. L'IA lit sa description à la place, ou ses tags d'image cochés s'il n'en a pas, comme `Outfit (Pyjamas): striped flannel pyjamas`, ou `Current outfit: name` quand il n'a rien de tout cela. Une transformation sans prose ne remplace pas Apparence : l'Apparence de la fiche et la tenue par défaut restent, suivies de la ligne de la transformation. Une apparence qui n'a qu'un nom et un dossier de sprites n'est pas perdue.

## Ajouter une tenue ou une transformation

La **Garde-robe** se trouve sous le champ **Apparence**, dans la section **Apparence** de l'éditeur de personnage ou de persona. Voir [Créer et modifier des personnages](creating-and-editing-characters.md).

1. Clique sur **Ajouter une tenue** ou **Ajouter une transformation**.
2. Facultatif : clique sur son titre, comme **Tenue 1**, et saisis un nom comme `Pyjamas`. Les noms peuvent compter jusqu'à 60 caractères.
3. Facultatif : saisis une **Description** d'une ligne, comme `white terry bathrobe`, de 120 caractères au plus. Elle s'affiche sous le menu de l'élément dans **Réglages du chat → Garde-robe**, et Character Tracker la lit pour choisir l'élément. L'histoire la voit dans le court rappel `<current_wardrobe>` pendant que l'élément est porté, ou quand un [tag mot-clé](#bring-up-an-item-with-keyword-tags) le fait apparaître.
4. Décris son apparence dans l'onglet **Prose**, ou écris quelques mots et laisse la baguette terminer. Voir [Terminer un élément avec la baguette](#finish-an-item-with-the-wand). Passe à tout moment de **Tenue** à **Transformation** ; le **?** à côté du sélecteur explique les deux.
5. Facultatif : ouvre **Tags d'image** et ajoute des tags et des **Negative tags** (tags négatifs) pour les prompts d'image, comme pour Apparence.
6. Facultatif : choisis un dossier de sprites sous **Sprites**, comme un dossier `Pyjamas`. Le menu liste les dossiers d'expressions et de sprites en pied ; un dossier de visages et un dossier de sprites en pied de même nom constituent un seul choix, et un dossier qui n'a qu'un type l'indique, comme `Beach (full-body only)`. Crée les dossiers dans la section **Images**, sous **Sprites**. Voir [Sprites de personnage](sprites.md#folders-and-selection).
7. Facultatif : ouvre **Images** et clique sur **Ajouter une image** pour ajouter jusqu'à quatre images de l'apparence, chacune avec une légende, ou sur **Générer avec l'IA** pour en dessiner une. Voir [Générer une image d'un élément](#generate-a-picture-of-an-item).
8. Facultatif : sous **Tags**, saisis des étiquettes comme `date, sportswear` et appuie sur <kbd>Enter</kbd> ou clique sur **Ajouter**. La liste sous le champ suggère les tags des autres éléments de la fiche. Clique sur un tag pour en faire un mot-clé : il brille et affiche une clé. Voir [Faire apparaître un élément avec des tags mots-clés](#bring-up-an-item-with-keyword-tags).
9. Facultatif, pour les tenues seulement : clique sur l'étoile à côté du bouton de suppression pour en faire la tenue par défaut de la fiche. Une seule tenue peut être celle par défaut ; cliquer sur l'étoile d'une autre déplace ce choix.
10. Clique sur **Enregistrer**.

Une garde-robe contient jusqu'à 100 éléments.

Pour retirer un élément, clique sur son bouton de corbeille, confirme avec **Supprimer**, puis clique sur **Enregistrer**. Les chats qui l'avaient choisi cessent de le porter ; leur autre choix reste.

<a id="wear-an-item-in-a-chat"></a>

## Porter un élément dans un chat

1. Ouvre **Réglages du chat** et déplie **Garde-robe**.
2. Trouve le personnage ou le persona. Chacun qui possède des éléments de garde-robe a un menu **Tenue**, et un menu **Forme** quand la fiche possède une transformation.
3. Choisis un élément. Choisis **Aucune** pour retirer la tenue, ou **Original** pour abandonner la transformation.

Quand la fiche a une tenue par défaut, le menu propose aussi **Par défaut (nom)**, ce que le chat porte jusqu'à ce que tu choisisses autre chose, et liste la même tenue sous son nom comme choix explicite. Lorsqu'une transformation avec prose est choisie, le menu commence plutôt sur **Aucune**, puisque la transformation retire la tenue par défaut implicite. Chaque menu n'efface que son propre choix : la fiche revient donc à son état écrit une fois les deux choix effacés. Le choix est enregistré dans le chat, pas dans la fiche, et s'applique à partir de la réponse suivante.

<a id="let-the-character-tracker-change-outfits"></a>

### Laisser Character Tracker changer les tenues

Character Tracker peut changer la tenue et la forme pour toi. Active **Changer les tenues et les formes selon l'histoire** dans ses réglages de **Garde-robe**. Quand une réponse fait changer un personnage de vêtements ou le transforme, le tracker choisit la tenue ou la forme correspondante dans la garde-robe de ce personnage, et une courte note t'indique ce qui a changé.

- Il peut aussi retirer une tenue, pour des vêtements qu'aucune tenue ne décrit (un peignoir après une douche) : le personnage porte alors ce que le tracker écrit dans son champ **Tenue**, sans la tenue par défaut non plus.
- Nommer la tenue par défaut la remet implicitement, ou, par-dessus une transformation avec prose, la remet comme choix explicite. Mettre fin à une transformation rétablit la forme d'origine.
- Il ne change jamais le persona. Pour cela, active le même réglage dans **Persona Stats**, qui change alors la tenue et la forme du persona de la même manière. Un persona qui est aussi l'un des personnages du chat est laissé à Character Tracker.
- Un nom qui ne correspond à aucun élément laisse le choix tel quel.
- Verrouille le champ **Tenue** d'un personnage dans le tracker pour conserver sa tenue, ou son champ **Apparence** pour conserver sa forme.

Le narrateur voit la nouvelle tenue à partir de la réponse suivante. Un swipe ou une réponse régénérée n'annule pas le changement ; choisis de nouveau la tenue dans **Garde-robe** si tu veux la retrouver. Voir [Référence des agents téléchargeables](../agents/built-in-agents.md).

<a id="set-a-default-outfit"></a>

## Définir une tenue par défaut

La tenue par défaut est ce que porte le personnage dans un chat qui ne choisit aucune tenue, par exemple ses vêtements habituels. Pour la définir, clique sur l'étoile d'une tenue.

Elle fonctionne comme une tenue choisie : l'IA la lit après Apparence, et ses tags d'image, son dossier de sprites et ses images de référence s'appliquent. Elle reste toutefois implicite : une tenue choisie est aussi répétée à l'IA après l'historique du chat pour que le narrateur ne l'oublie pas, mais pas la tenue par défaut, pour que l'histoire puisse changer les vêtements librement.

- Choisir une autre tenue dans un chat la remplace ; choisir de nouveau **Par défaut (nom)** la rétablit.
- **Aucune** retire complètement la tenue, y compris celle par défaut, pour que le chat lise l'Apparence de la fiche telle qu'elle est écrite.
- Une transformation portée avec prose retire aussi la tenue par défaut, puisqu'elle apporte sa propre apparence, avec ou sans vêtements.
- Le menu liste aussi la tenue par défaut sous son propre nom : la choisir ainsi la porte comme une tenue explicite, rappel compris, et elle reste portée sous toute transformation.

<a id="finish-an-item-with-the-wand"></a>

## Terminer un élément avec la baguette

La baguette au bout de la rangée **Prose** et **Tags d'image** d'un élément ouvert réécrit cet élément ; elle n'en crée jamais un nouveau. Crée un élément, ébauche quelques détails, par exemple le nom `outfit a for beach` et une ligne de prose, puis clique sur la baguette.

- Sur **Prose**, elle écrit le nom, la **Description** et la prose à partir du contenu actuel de l'élément, avec la **Description** et l'**Apparence** de la fiche comme références. Une tenue reçoit seulement ce qui est porté et transporté ; une transformation reçoit toute l'apparence modifiée. Un nom qui semble déjà définitif, comme `Beach bikini set`, reste ; un nom provisoire est remplacé.
- Sur **Tags d'image**, elle écrit les tags de l'élément : des tags de vêtements pour une tenue, puisque les tags de la fiche couvrent déjà le corps, et toute l'apparence pour une transformation, dont les tags remplacent ceux de la fiche. Les tags déjà présents que le texte de l'élément n'explique pas, comme un déclencheur de LoRA, restent en premier, et les **Negative tags** ne sont pas touchés.

Elle utilise la même connexion que la baguette de la fiche (voir [Écrire un champ de fiche avec la baguette](creating-and-editing-characters.md#write-a-card-field-with-the-wand)) et ne change que ton brouillon non enregistré. Si tu modifies ces champs pendant son exécution, ou changes de fiche, le résultat tardif n'écrase pas ton travail.

<a id="generate-a-picture-of-an-item"></a>

## Générer une image d'un élément

Dans les **Images** d'un élément, clique sur **Générer avec l'IA**. Le générateur de l'avatar s'ouvre, avec un cadrage de la tête aux pieds pour montrer toute la tenue. Son prompt est rempli comme un chat ne portant que cet élément l'enverrait : **Apparence** suivie de la tenue, ou seulement la transformation, sous forme de tags d'image si la fiche les utilise, avec leurs tags négatifs. L'avatar de la fiche est proposé comme référence de ressemblance. Clique sur **Add to Pictures** (ajouter aux images) pour ajouter le résultat aux images de l'élément, où tu peux lui donner une légende ou cocher **Avatar while worn** (avatar quand l'élément est porté).

## Utiliser une image comme avatar pendant le port

1. Ouvre les **Images** d'une tenue ou d'une transformation. Tu peux aussi cliquer sur l'image ronde sur la rangée de l'élément, qui les ouvre pour toi.
2. Sous une image, coche **Avatar while worn**.
3. Facultatif : clique sur **Ajuster le recadrage** pour la cadrer comme un avatar.

Dans un chat qui porte l'élément, cette image remplace l'avatar du personnage ou du persona. Elle s'affiche à côté des messages (les anciens aussi), dans l'en-tête du chat et dans les portraits du tracker. La fiche garde son propre avatar : la bibliothèque affiche l'avatar habituel, et chaque autre chat suit ses propres choix de garde-robe.

- Une transformation portée décide. Elle affiche sa propre image marquée, ou l'avatar habituel si elle n'en a pas, même quand la tenue portée dessous en a une.
- Les sprites d'expression restent prioritaires là où ils remplacent les avatars (**Avatars d'expression**, **Utiliser les sprites d'expression pour les portraits des trackers**). Il en va de même pour un portrait de scène défini dans le tracker.
- La liste des chats et les notifications gardent l'avatar habituel.

Chaque image a aussi **Reference for image generation** (référence pour la génération d'images), activé par défaut. Décoche-le pour une image qui ne doit servir que d'avatar : elle n'est alors jamais envoyée à la génération d'images. Les deux sont indépendants : un portrait simple peut donc servir d'avatar et une fiche de personnage avec plusieurs vues, de référence. Pour une transformation, sa première image marquée comme référence remplace l'avatar ou la fiche de personnage dans la génération d'images.

<a id="bring-up-an-item-with-keyword-tags"></a>

## Faire apparaître un élément avec des tags mots-clés

Les tags mots-clés font apparaître les tenues et les transformations que le personnage possède sans les porter, quand l'histoire s'y prête. Quand l'un des deux derniers messages nomme un mot-clé (comme mot entier, sans distinction de majuscules), la note `<current_wardrobe>` liste cet élément avec sa description, comme `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` ou `Forms Miyu can take that fit the scene, to use only if the story calls for one`.

Elle liste au plus trois éléments par personnage à chaque tour ; quand davantage correspondent, comme plusieurs tenues `casual`, ils alternent. Les éléments déjà portés ne sont jamais listés, et les tags eux-mêmes ne parviennent jamais à l'IA.

Les autres tags ne servent qu'à étiqueter les éléments pour toi et les agents. Ils ne changent pas l'ordre et ne sont jamais envoyés à l'IA ni aux prompts d'image. Un élément replié affiche ses tags sous son nom. Un élément accepte jusqu'à 20 tags de 40 caractères au plus ; un tag qui ne diffère d'un tag existant que par les majuscules est écarté. Les packages d'agents peuvent lister les éléments avec leurs tags, en choisir un par tag, comme une tenue portant le tag `date`, et changer les tags d'un élément sans toucher au reste de la fiche. **Professor Mari** peut aussi les lire et les écrire.

## Importer ou exporter une garde-robe

Clique sur **Import / Export** (importer / exporter) dans la **Garde-robe** pour ouvrir **Import / Export wardrobe** (importer / exporter la garde-robe).

- **Export JSON** (exporter en JSON) télécharge les tenues et les transformations de la fiche dans un seul fichier JSON. Coche **Include N pictures** (inclure N images) (N est le nombre d'images) pour mettre les images de référence et d'avatar dans le fichier, ce qui le rend plus volumineux.
- **Import JSON** (importer du JSON) charge des éléments depuis un export de garde-robe Marinara, une garde-robe Slurp, un JSON de fiche de personnage ou une liste de tenues. Dépose les fichiers sur la zone, ou colle du JSON, puis clique sur **Preview items** (aperçu des éléments). Coche les éléments voulus et clique sur **Import N items** (importer N éléments). Active **Replace current wardrobe** (remplacer la garde-robe actuelle) pour remplacer tes éléments au lieu d'ajouter à leur suite.

Les éléments qui dépassent la limite de 100 sont écartés. Clique sur **Enregistrer** pour conserver les éléments importés.

## Comment la garde-robe est utilisée

Cette section décrit ce que chaque partie de Marinara fait d'un élément porté.

### Le narrateur

Dans un chat où quelque chose est porté, le prompt se termine par une courte note `<current_wardrobe>` après l'historique du chat. Elle donne chaque transformation et tenue portée sur une courte ligne, avec sa description ou, à défaut, le début de sa prose (comme `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), pour les personnages et le persona, et indique qu'une forme change l'apparence du personnage et qu'une tenue remplace les vêtements qu'elle contient. L'apparence complète reste dans Apparence. Les éléments évoqués par les tags mots-clés suivent. Les chats où rien n'est porté et où aucun mot-clé ne correspond ne la reçoivent pas.

Pour placer la note ailleurs en Roleplay, ajoute un marqueur **Current Wardrobe** (garde-robe actuelle) à ton [preset](../prompts/presets.md) et fais-le glisser à cet endroit ; masque le marqueur pour omettre la note. Les presets peuvent aussi placer la tenue seule avec `{{outfit}}` et `{{personaOutfit}}`. Ces macros sont vides quand rien n'est porté. Apparence inclut déjà la tenue : la plupart des presets n'ont donc besoin d'aucune des deux.

### Prompts d'image

- Quand la fiche utilise **Tags d'image**, les tags cochés d'une tenue viennent après eux. Sans tags cochés, sa prose est ajoutée à la place. Ses **Negative tags** sont ajoutés à ceux de la fiche.
- Les tags cochés et les tags négatifs d'une transformation remplacent ceux de la fiche. Sans eux, les prompts d'image utilisent la prose de la transformation, jamais les tags de la fiche. Une transformation sans prose ni tags cochés conserve les tags de la fiche.
- Ce que décrit la scène, y compris la ligne de tenue de Character Tracker, garde la priorité sur la garde-robe.

### Sprites

Quand un chat porte un élément avec un dossier de sprites, il affiche les sprites de ce dossier, et du dossier de l'autre type (expressions ou sprites en pied) de même nom, dès que l'élément est porté. **Expression Engine** y fait aussi ses choix.

- Pour une tenue, une expression absente du dossier vient de tes sprites non classés, ou à défaut d'un autre dossier.
- Une transformation n'affiche que les sprites de son propre dossier ; ils ne viennent du reste que lorsqu'il n'a aucun visage ou aucun sprite en pied.
- Quand une transformation et une tenue sont portées ensemble, le dossier de la transformation l'emporte. Un dossier supprimé compte comme absent.
- Un avatar 2D construit à partir de sprites suit le même dossier, et une configuration PNGTuber enregistrée affiche la version de chaque visage de ce dossier quand elle existe.

Quand un élément n'est pas porté, son dossier est exclu des choix ordinaires d'Expression Engine : un simple `neutral` affiche ton `neutral` non classé, pas le `neutral_white` de la tenue. Le moteur voit toujours ces sprites et peut en choisir un par son nom complet, et une expression qui n'existe que dans ce dossier reste utilisée. Les dossiers liés à aucun élément fonctionnent comme avant.

Dans **Images → Sprites**, un dossier lié affiche une étiquette comme **Tenue · White Raven** ; clique dessus pour ouvrir cet élément dans la garde-robe. De retour dans l'élément, **Afficher White Raven dans Sprites**, sous le sélecteur de dossier, ouvre le dossier.

<a id="reference-pictures"></a>

### Images de référence

Avec **Envoyer l'avatar en référence** activé, Illustrator, les selfies et les clips (sauf un clip qui part de l'avatar) envoient les images de référence d'une tenue portée après l'avatar ou la fiche de personnage, et la première image de référence d'une transformation portée à leur place. Une image dont **Reference for image generation** est désactivé n'est jamais envoyée.

- Pour Illustrator, elles suivent **Envoyer les images de référence à**, pour que son rédacteur de prompts puisse aussi les voir. Voir [Illustrator](../media/illustrator-agent.md). Les selfies les envoient toujours au modèle d'image, comme l'avatar.
- L'image propre à chaque personnage passe en premier ; les images de tenue remplissent les places restantes.
- Un service d'images qui part de sa première référence pour créer l'image, comme Stability AI, ne reçoit que la première image de référence d'une transformation.
- Un clip dont la première image est l'avatar n'envoie aucune image de garde-robe : il part de l'avatar, ou d'un sprite en l'absence d'avatar.
- Régénérer une image renvoie les mêmes images, dans la mesure où la connexion utilisée les accepte : une connexion qui part de sa première référence ne reçoit que les images de transformation.
- Les fiches exportées emportent les images.
- Sur NovelAI V5, coche **Uniquement la tenue** sous une image de tenue quand quelqu'un d'autre y porte les vêtements : NovelAI reprend alors les vêtements, pas le visage de cette personne. Voir [Fournisseurs d'images](../media/image-providers.md).

## Guides associés

- [Créer et modifier des personnages](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Sprites de personnage](sprites.md)
- [Réglages du chat](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
