# Créer et modifier des personnages

Une fiche de personnage est le fichier qui définit un personnage IA : qui il est, comment il parle, à quoi il ressemble et comment un chat démarre avec lui. Tu l'écris dans le Character editor (l'éditeur de fiche de personnage). L'IA relit les champs de la fiche à chaque réponse : plus l'écriture est claire et précise, plus le personnage reste cohérent.

## Créer un personnage

1. Clique sur **Characters** (personnages) dans la barre de navigation du haut. Si tu ne le vois pas, ouvre d'abord **More** (plus).
2. Clique sur **Add** (ajouter). La fenêtre **Create character** (créer un personnage) s'ouvre.
3. Saisis un nom dans **Name \***. Le nom est obligatoire.
4. Clique sur le cercle rond de l'avatar pour ajouter une image. Cette étape est facultative.
5. Clique sur **Créer un personnage**.

La fiche est enregistrée avec des champs vides, et le Character editor s'ouvre.

6. Ouvre la section **Personality & story** (personnalité et histoire) et remplis la **Description** : qui est le personnage. Ouvre ensuite **Greetings & dialogue** (salutations et dialogue) et ajoute un **Premier message**, qui ouvre les chats Roleplay.
7. Clique sur **Save** (enregistrer) dans l'en-tête.

Si tu as déjà un fichier de fiche, clique plutôt sur **Import / Export** (importer / exporter). Voir [Importer et exporter des fiches de personnage](import-export.md).

### Démarrer un chat avec ton personnage

Choisis le personnage quand tu démarres un chat. Voir [Mode Roleplay : premiers pas](../roleplay/getting-started.md) ou [Mode Conversation : premiers pas](../conversation/getting-started.md).

<a id="the-character-editor-at-a-glance"></a>

## Le Character editor en un coup d'œil

Le Character editor remplace la zone de chat par un espace de travail en pleine page. Un panneau latéral liste ses sections en cinq groupes. Toutes les sections se trouvent sur une seule page que tu fais défiler, et un clic sur une section de la liste t'y amène. Chaque section de la liste indique un bref statut, comme **Needs a name** ou **3 of 4**. Saisis du texte dans **Find a setting** (trouver un réglage) en haut de la liste pour trouver la section qui contient un champ. Sur un écran étroit, la liste se replie dans un tiroir que tu ouvres depuis le nom de la section au-dessus du formulaire.

| Groupe | Sections |
| --- | --- |
| **Who they are** (qui ils sont) | **Basics** (informations de base), **Personality & story** |
| **How they look** (leur apparence) | **Apparence**, **Couleurs**, **Images** |
| **How they talk** (leur façon de parler) | **Greetings & dialogue**, **Player setup** (configuration du joueur), **Conversation**, **Voix** |
| **Their world** (leur monde) | **Lorebook**, **Game stats** (statistiques de jeu) |
| **Behind the scenes** (en coulisses) | **Prompts & scripts** (prompts et scripts), **Card details** (détails de la fiche) |

L'en-tête regroupe les commandes les plus utilisées :

- La flèche **Back** (retour), la vignette de l'avatar, un champ de nom, et un champ de titre ou de commentaire pour une courte étiquette comme `Modern AU version`. Une ligne en dessous affiche le créateur et la version.
- **Save**. Ce bouton reste inactif tant que tu n'as rien modifié. Pendant l'opération, il affiche **Uploading…** (un avatar est en cours de téléversement), **Embedding…** (un lorebook est en cours d'ajout à la fiche) ou **Saving…**.
- L'étoile **Favorite** (favori).
- Le menu **…** (**Plus d'actions**) contient :
  - **Ask Professor Mari** (demander à Professor Mari). Cette action permet d'interroger Professor Mari sur cette fiche.
  - **Export character** (exporter le personnage). Voir [Importer et exporter des fiches de personnage](import-export.md).
  - **Mettre à jour depuis un fichier de fiche…** et, pour une fiche issue du Card browser, **Rechercher une mise à jour**. Consulte [Mettre à jour un personnage que tu possèdes déjà](import-export.md#update-a-character-you-already-have).
  - **Déplacer vers Personas**, qui déplace cette fiche vers tes personas. Voir [Déplacer une fiche entre Characters et Personas](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona** (importer le personnage comme persona), qui copie cette fiche dans un nouveau persona, le personnage que tu incarnes. Voir [Personas](personas.md).
  - **Duplicate character** (dupliquer le personnage).
  - **Delete character** (supprimer le personnage).

Quitter l'éditeur enregistre d'abord tes modifications. Si l'enregistrement échoue, l'éditeur reste ouvert avec ton brouillon pour que tu puisses réessayer.

Les sections qui ont leur propre guide :

| Section | Guide |
| --- | --- |
| **Apparence** (la partie **Garde-robe**) | [Garde-robe : tenues et transformations](wardrobe.md) |
| **Couleurs** et **Game stats** | [Couleurs des personnages et statistiques de Roleplay](colors-and-stats.md) |
| **Images** | [Sprites des personnages](sprites.md) et [Galeries des personnages et des personas](galleries.md). Consulte [Images](#images) ci-dessous. |
| **Player setup** | [Player setup](interactive-onboarding.md) |
| **Conversation** | [Profils du mode Conversation](../conversation/profiles.md) |
| **Lorebook** | [Lier des lorebooks à des personnages](../lorebooks/linking-to-characters.md) |

Les parties ci-dessous couvrent les autres sections, ainsi que les avatars et l'historique des versions.

<a id="metadata-tab"></a>

<a id="basics"></a>

## Informations de base

La section **Basics** contient l'avatar et les détails qui nomment et classent une fiche. La plupart ne sont pas envoyés à l'IA.

- L'avatar, avec son outil de recadrage. Consulte [Ajouter un avatar](#add-an-avatar).
- **Name**. Le nom affiché. Dans les prompts, le texte que Marinara envoie à l'IA, il correspond à `{{char}}` : un espace réservé que Marinara remplace par le nom du personnage.
- **Creator**. La personne qui a créé la fiche, pour la créditer lors du partage.
- **Titre / commentaire**. Un court libellé comme `Modern AU version`, affiché sous le nom.
- **Autres noms**. Surnoms, noms complets ou titres que le personnage porte aussi, par exemple `Clark Kent, Kal-El, Mr. Kent`. Sépare les noms par des virgules, puis appuie sur <kbd>Enter</kbd> ou clique sur **Ajouter**. Les chats Roleplay peuvent les afficher dans la couleur du nom. Le Character Tracker associe à la fiche tout personnage qu'il suit sous l'un de ces noms. Voir [Couleurs du personnage](colors-and-stats.md#the-three-colors).
- **Tags**. Saisis des tags dans le champ d'ajout, puis appuie sur <kbd>Enter</kbd> ou clique sur **Add**. Sépare plusieurs tags par des virgules. Le champ propose les tags que ta bibliothèque utilise déjà, les plus utilisés en premier. Retire un tag avec son X, ou retire-les tous avec **Remove all** (tout retirer).
- **Talkativeness**. Un curseur de 0 à 100 pour cent. Il règle la fréquence à laquelle ce personnage prend la parole dans les chats de groupe. La valeur par défaut est 50 pour cent.

<a id="card-tab"></a>

<a id="personality--story"></a>

## Personnalité et histoire

La section **Personality & story** contient les champs qui définissent la façon dont le modèle voit et joue le personnage. Chaque champ affiche sa taille estimée en tokens (de petits morceaux de texte que lit le modèle).

| Champ | Quoi écrire | Envoyé à l'IA |
| --- | --- | --- |
| **Description** | L'identité générale et le rôle du personnage. | Dans chaque prompt |
| **Personality** (personnalité) | Le tempérament, les habitudes de langage, les comportements types. | Oui |
| **Backstory** (passé) | Le passé, les origines, les relations importantes. | Oui |
| **Scenario** (scénario) | Le cadre par défaut des nouveaux chats avec ce personnage. | Oui |
| **Public face** (image publique) | La fiche sans ses éléments privés. | Seulement si une macro ou un réglage le demande |

**Public face** décrit ce que les autres personnages peuvent voir ou savoir du personnage : son apparence, ses manières, son rôle, sa réputation et les relations connues. Laisse de côté les secrets, les pensées intimes, l'histoire privée et les consignes pour jouer le personnage. Ce champ ne fait jamais partie de la fiche envoyée. Un prompt le lit uniquement là où tu places la macro `{{publicFace}}`, ou `{{personaPublicFace}}` pour ton persona. Voir [Macros de prompt](../prompts/macros.md#identity-character-and-persona-macros). Dans un chat de groupe Individual en Roleplay, **Others' public faces** l'envoie aux tours des autres personnages. Voir [Autres réglages Individual](../chats/group-chats.md#more-individual-settings). Un agent dont la source **Characters** ou **Persona** est réglée sur **Public face** lit ce champ à la place de la fiche. Voir [Autres réglages](../agents/custom-agents.md#other-settings). Quand **Send public faces** est activé, Impersonate lit ce champ à la place de la fiche en Roleplay. Voir [Réglages d'Impersonate](../chats/guided-and-impersonate.md#the-impersonate-settings). Pour ton persona, le réglage **Send public face** (envoyer l'image publique) d'un chat Roleplay l'envoie à la place du reste de la fiche du persona. Voir [N'envoyer que ton Public face](choosing-your-persona.md#send-only-your-public-face).

<a id="appearance"></a>

## Apparence

La section **Apparence** contient le champ **Apparence** (physique, vêtements, détails visuels) et la [garde-robe](#dress-a-character-with-the-wardrobe). Le champ est envoyé à l'IA et sert aussi à remplir le prompt d'avatar IA.

**Apparence** possède deux onglets, **Prose** et **Tags d'image**. **Prose** est le texte de l'apparence lui-même. **Tags d'image** contient de courts tags pour les prompts d'image, comme un mot déclencheur LoRA (un mot-clé qui active un style d'image personnalisé). Saisir des tags coche **Utiliser pour les prompts d'image**, et un point sur l'onglet indique qu'ils sont utilisés. Tant que la case est cochée et le champ contient des tags, les prompts d'image utilisent ces tags exactement tels qu'ils sont écrits, en incluant la prose uniquement comme informations de contexte. Décoche-la pour conserver les tags sans les utiliser : les prompts d'image reviennent alors à **Prose**. Le prompt d'avatar IA est lui aussi rempli à partir des tags. Le narrateur voit toujours le texte de **Prose**. La section **Images** mène ici avec **Aller à Apparence**. L'onglet **Tags d'image** possède sa propre baguette. Consulte [Tags d'image avec la baguette](#image-tags-from-the-wand).

Sous les tags, **Negative tags** liste ce avec quoi le personnage ne doit jamais être dessiné, comme `bangs` pour un personnage dont les longs cheveux se retrouvent toujours avec une frange sur les images. Ils partagent **Utiliser pour les prompts d'image** : les saisir le coche aussi. Si les tags du dessus sont vides, les prompts d'image utilisent quand même **Prose**, plus les tags négatifs. Leur destination dépend de l'image :

- **NovelAI avec ses prompts par personnage** : dans le négatif propre à ce personnage, si bien que les autres personnages gardent leur frange.
- **Ce personnage seul dans l'image** (une illustration, un selfie, un avatar, un portrait du tracker) : dans le prompt négatif de l'image.
- **Plusieurs personnages sur un autre modèle d'image** : laissés hors du prompt négatif partagé, qui toucherait tout le monde. L'Illustrator continue d'écarter ces traits de l'image.

Pour l'Illustrator, ils suivent **Attach card appearance**. Voir [Agent Illustrator](../media/illustrator-agent.md).

<a id="images-tab"></a>

## Images

La section **Images** rassemble tout ce qui concerne l'apparence d'un personnage en images. Ses boutons du haut mènent à chaque partie :

- **Fiche de personnage** : une image de référence du personnage. Clique sur **Gérer** pour en créer, téléverser ou choisir une. Active **Use as reference for illustrations** (utiliser comme référence pour les illustrations), sous la fiche, pour l'envoyer à la place de l'avatar dans les illustrations, les selfies et les clips. Consulte [Fiche de personnage](sprites.md#character-sheet).
- **Selfie instructions** (instructions pour les selfies) : des directives facultatives pour les selfies Conversation du personnage, par exemple le style de prise de vue ou les expressions. Noodle et Slurp peuvent les utiliser si tu actives cette option dans leurs réglages. Voir [Selfies](../conversation/selfies.md).
- **Sprites** : expressions du visage, sprites en pied et clips d'appel. Voir [Sprites de personnage](sprites.md).
- **Gallery** (galerie) : images et vidéos conservées avec le personnage. Voir [Galeries de personnages et de personas](galleries.md).

La section **Images** d'un persona contient les mêmes parties, sauf **Instructions pour les selfies**.

## Salutations et dialogue

La section **Greetings & dialogue** définit comment un chat démarre et comment le personnage s'exprime :

- **First message**. Le message d'ouverture d'un nouveau chat Roleplay. Les chats Conversation et Game ne commencent pas par un message d'accueil.
- **Alternate greetings** (salutations alternatives). Des messages d'ouverture supplémentaires. Au lancement d'un chat Roleplay, tu peux choisir lequel utiliser. Les commandes haut et bas les réordonnent, et le X en supprime un.
- **Example dialogue** (exemples de dialogue). Des échanges d'exemple qui apprennent au personnage sa façon de parler. Utilise `<START>` pour séparer les échanges, et `{{user}}` et `{{char}}` comme espaces réservés.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Les salutations et les messages d'exemple peuvent afficher des images de la Gallery du personnage. Voir [Réutiliser une image de galerie dans les messages et les salutations](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Quand les salutations affichent des images venues d'autres sites web, **Save images locally** (enregistrer les images localement) en garde une copie dans la Gallery. Voir [Enregistrer les images web des salutations](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

## Écrire un champ de la fiche avec la baguette

**Résumé**, **Description**, **Personnalité**, **Passé**, **Apparence** (ses deux onglets), **Scénario**, **Profil public**, **Exemple de dialogue**, **Premier message** et chaque **Salutation alternative** ont un bouton baguette sans texte au-dessus du champ. Son infobulle nomme le champ qu'il écrit.

Avant de commencer : configure une connexion texte fonctionnelle. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

1. Écris dans le champ les idées que tu veux conserver, par exemple `smart, scientist, handsome`, ou laisse-le vide.
2. Remplis les autres champs de la fiche que l'IA doit utiliser comme référence. Tu n'as pas besoin d'enregistrer d'abord.
3. Clique sur la baguette du champ. Marinara écrit ce champ en prenant ton texte comme détails de départ. La longueur dépend de ce que disent ton texte et la fiche. Si le champ a un format, comme des puces ou des lignes avec un libellé, ou si son texte en demande un, la baguette s'y tient.
4. Modifie le résultat, puis clique sur **Save**. Pour retrouver le texte précédent, clique sur **Undo** (annuler) dans le message qui s'affiche quand la baguette a terminé.

Certaines baguettes écrivent autre chose :

| Champ | Ce que la baguette écrit |
| --- | --- |
| **Résumé** | Une ou deux phrases à partir du nom de la fiche et des champs **Description**, **Personnalité**, **Passé** et **Scénario**. Elles remplacent le texte du champ. |
| **Exemple de dialogue** | Deux ou trois courts échanges d'exemple. |
| **Premier message** et **Salutation alternative** | Un seul message d'ouverture d'un à trois paragraphes, qui laisse ta réponse ouverte. Dans une **Salutation alternative** vide, il part d'une situation différente de celles de tes autres salutations. |
| **Profil public** | Le reste de la fiche, sans les parties privées. |
| **Tags d'image** dans **Apparence** | Une ligne de tags d'image. Voir [Tags d'image avec la baguette](#image-tags-from-the-wand). |

La baguette utilise le modèle qui a la tâche **Agents** dans **Connections** (connexions) ou, s'il n'y en a pas, le modèle **Main** (principal). Si ce modèle échoue, celui que tu as choisi sous **If it fails** (en cas d'échec) prend le relais.

La baguette remplace uniquement le champ choisi dans ton brouillon non enregistré. Si la génération échoue, ton texte reste intact. Si tu modifies ce champ pendant l'attente, ou si tu passes à une autre fiche, un résultat tardif n'écrase pas ton travail. **Undo** ne touche pas non plus à un champ que tu as modifié après le passage de la baguette. Tu n'as pas besoin de Professor Mari pour utiliser la baguette.

<a id="image-tags-from-the-wand"></a>

### Tags d'image avec la baguette

La baguette de l'onglet **Tags d'image** de **Apparence** écrit les tags à partir du texte d'apparence de ta fiche, principalement **Apparence** lui-même. Elle coche **Utiliser pour les prompts d'image**.

- Les tags déjà dans le champ que ton texte d'apparence n'explique pas, comme un mot déclencheur de LoRA, restent exactement tels que tu les as écrits, au début de la ligne.
- Viennent ensuite les nouveaux tags : `1girl`, `1boy` ou `1other`, puis les traits durables : corps, cheveux, yeux, peau, visage et marques. Si aucun tag n'est conservé, la ligne commence par `1girl`, `1boy` ou `1other`.
- Les nouveaux tags sont en anglais, en minuscules, dans le style que les modèles d'image connaissent grâce à Danbooru (un site d'images anime dont beaucoup de modèles ont appris les tags), séparés par des virgules.
- Les nouveaux tags utilisent uniquement les traits indiqués dans ta fiche. Les vêtements, expressions, poses et lieux sont laissés de côté, car ils changent d'une scène à l'autre.

Les tags viennent du modèle, pas d'une liste de vrais tags Danbooru ; un tag peut donc être formulé d'une façon que ton modèle d'image ne connaît pas. Vérifie la ligne et modifie-la avant d'enregistrer.

<a id="add-an-avatar"></a>

## Ajouter un avatar

L'avatar est l'image affichée pour le personnage dans le chat et dans ta bibliothèque.

### Téléverser une image

1. Clique sur la vignette de l'avatar dans l'en-tête de l'éditeur.
2. Choisis un fichier image. La nouvelle image apparaît aussitôt.

Tu peux aussi téléverser, générer, modifier ou retirer l'avatar dans la section **Basics**. Pour le recadrer, clique sur l'image à cet endroit, fais glisser le carré ou ses coins, puis clique sur **Done** (terminé).

### Générer un avatar avec l'IA

Avant de commencer : ajoute une connexion de génération d'images. Le bouton d'avatar IA n'apparaît que si tu en as une. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

1. Survole la vignette de l'avatar et clique sur le bouton baguette. La fenêtre **Generate character avatar** (générer l'avatar du personnage) s'ouvre.
2. Choisis une connexion dans **Image generation connection** (connexion de génération d'images).
3. Vérifie ou modifie le **Prompt de l'avatar**. Il part des **Tags d'image** de **Apparence** quand **Utiliser pour les prompts d'image** est coché et qu'ils sont remplis. Sinon, il utilise **Apparence**, puis **Description**, puis **Personnalité**, le premier champ qui contient du texte.
4. Si la fiche a déjà un avatar, tu peux cocher **Use current avatar as a reference** (utiliser l'avatar actuel comme référence). S'il existe une [fiche de personnage](sprites.md#character-sheet), tu peux cocher **Use the character sheet as a reference** (utiliser la fiche de personnage comme référence) et laisser le prompt vide.
5. Clique sur **Generate** (générer). Pour un nouvel essai, clique sur **Regenerate** (régénérer).
6. Quand le résultat te convient, clique sur **Use avatar** (utiliser l'avatar).

La taille de l'image vient de la taille **Portraits** dans les réglages de génération d'images. Par défaut, elle est de 1024 sur 1024. Si **Vérifier les prompts d'image et de vidéo** est activé, une étape de vérification du prompt apparaît avant chaque requête.

<a id="voice-tab"></a>

## Voix

La section **Voix** définit la voix utilisée par la synthèse vocale pour lire les messages du personnage à voix haute.

- **Voix**. La voix de ce personnage. Toute modification est enregistrée aussitôt, sans passer par **Enregistrer**. C'est le même réglage que la ligne de ce personnage dans les réglages de la tâche **Voix** de **Connexions**. Laisse le champ vide pour utiliser la voix par défaut. Si une autre fiche au nom correspondant a une voix (par exemple, cette fiche en est une copie dans un univers alternatif, ou AU), le champ vide affiche le nom de cette voix, car cette fiche l'utilise aussi.
- **Preview** (écouter). Joue une courte phrase avec cette voix. La phrase dit le nom du personnage, ou le **Phonetic name** (nom phonétique) s'il est défini.
- **Phonetic name**. Une orthographe facultative, utilisée uniquement pour corriger la prononciation. Ce champ fait partie de la fiche : clique donc sur **Save** pour le conserver.

Si le Text to speech est désactivé, ou si tous les personnages partagent une seule voix, une courte note remplace le champ **Voice**. Avec une voix commune, la note propose **Use a voice per character** (utiliser une voix par personnage). **Open Text to speech settings** (ouvrir les réglages de synthèse vocale) ouvre les réglages de la tâche **Voice** dans **Connections**. Voir [Configuration du Text to speech (TTS)](../media/tts-setup.md).

<a id="advanced-tab"></a>

## Prompts et scripts

La section **Prompts & scripts** contient les contrôles de prompt. Laisse-les vides pour un personnage ordinaire. Ils s'appliquent en modes Conversation, Roleplay et Game. Un preset de Conversation ou de Game modifie le prompt autour du personnage, mais ne désactive pas ses consignes après l'historique ni son prompt en profondeur.

- **System prompt**. Des instructions propres au personnage, ajoutées via le bloc de personnage du preset actif, le contexte de personnage en mode Conversation ou la fiche de personnage en Game mode. Cela ne remplace pas le prompt système principal du chat.
- **Post-history instructions**. Un texte placé après l'historique du chat, juste avant que l'IA écrive, par exemple "Stay in character".
- **Depth prompt**. Un texte inséré dans l'historique du chat. **Depth** (profondeur) indique de combien de messages on remonte : 0 place le texte juste après le dernier message. La valeur par défaut est 4. **Role** (rôle) vaut **System**, **User** ou **Assistant**. La valeur par défaut est System.

La section **Scripts regex** contient les scripts de recherche-remplacement de ce seul personnage. Voir [Scripts regex](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Utiliser un champ alternatif dans certains chats

Un champ alternatif donne au même personnage une autre description, apparence, histoire ou autre détail dans les chats choisis, tandis que partout ailleurs l'original reste en place. **Description**, **Personnalité**, **Passé**, **Scénario**, **Profil public**, **Apparence** et **Exemple de dialogue** ont chacun **Add alternative field** (ajouter un champ alternatif) en dessous.

1. Clique sur **Add alternative field** sous le champ à varier. Marinara copie le texte du champ dans une nouvelle alternative.
2. Facultatif : clique sur son titre, par exemple **Backstory alternative 1** (alternative 1 du passé), et saisis un nom comme `Young`. Un nom compte au plus 60 caractères. Laisse le nom vide pour garder le titre numéroté.
3. Modifie l'alternative. Elle a sa propre baguette, qui prend le texte et le nom de l'alternative comme point de départ et ne modifie pas le champ d'origine. Sans texte ni nom, elle écrit une version différente de l'original et de tes autres alternatives.
4. Ouvre **Active in 0 chats** (actif dans 0 chats) et coche les chats qui doivent l'utiliser. Seuls les chats incluant ce personnage sont proposés.
5. Clique sur **Save**.

Tu peux aussi faire ce choix depuis un chat. Ouvre **Chat settings** (réglages du chat) et déplie **Card field alternatives** (alternatives des champs de la fiche). La section liste la persona du chat et chaque personnage du chat qui a des alternatives, avec un menu par champ. Choisis **Original** (original) ou une alternative par son nom. La fiche est enregistrée aussitôt, et le choix s'applique dès la prochaine réponse. La section est masquée quand rien dans le chat n'a d'alternatives.

Règles :

- Un chat ne peut utiliser qu'une seule alternative par champ. Cocher un chat dans une autre alternative, ou en choisir une autre dans Chat settings, l'y déplace.
- Sans chat coché, l'alternative reste inactive pour plus tard.
- Une alternative vide efface ce champ dans ses chats.
- Une alternative de **Apparence** a ses propres onglets **Prose** et **Tags d'image**, avec ses propres **Negative tags**. Dans ses chats, ses tags et ses tags négatifs remplacent ceux de la fiche. Si ses tags sont vides ou décochés, les prompts d'image utilisent la prose de l'alternative, jamais les tags de la fiche. Une nouvelle alternative copie aussi les tags de la fiche. Son onglet **Tags d'image** a sa propre baguette, qui lit la prose et les tags de l'alternative.
- Les remplacements de scénario et d'apparence pour les images propres au chat restent prioritaires.
- **Summary** n'a pas d'alternatives. Celles que tu as créées dans une version antérieure de Marinara restent dans la fiche et dans ses exportations, mais rien ne les utilise.
- Si le personnage quitte un chat, son affectation est suspendue, puis reprend quand tu ajoutes à nouveau le personnage.
- L'exportation, l'importation, la duplication et la conversion entre personnages et personas conservent le texte alternatif, mais effacent les coches des chats. Les sauvegardes du profil complet conservent les coches.

Pour supprimer une alternative, clique sur sa corbeille, confirme avec **Delete** (supprimer), puis clique sur **Save**. Ses chats retrouvent le champ d'origine. Supprimer une alternative ne supprime jamais le champ d'origine.

<a id="dress-a-character-with-the-wardrobe"></a>

## Habiller un personnage avec la garde-robe

La **Garde-robe** se trouve sous le champ **Apparence**, dans la section **Apparence**. Elle contient des tenues, qui s'ajoutent à l'apparence, et des transformations, qui la remplacent : un chat peut ainsi changer l'apparence d'un personnage sans copier toute la fiche. Choisis ce que porte un personnage dans **Réglages du chat → Garde-robe**. Consulte [Garde-robe : tenues et transformations](wardrobe.md).

## Détails de la fiche

La section **Card details** contient les informations qui te permettent de suivre une fiche et de la partager. Rien de tout cela n'est envoyé à l'IA dans les chats.

- **Character ID**. En lecture seule. Il apparaît après l'enregistrement de la fiche. Clique sur **Copy** (copier) pour le copier.
- **Version**. Un numéro de version que tu définis, comme `1.0`. L'interrupteur **Versionnage automatique** à côté conserve les versions précédentes et augmente ce numéro quand la fiche change. Les enregistrements ordinaires ajoutent un instantané à l'historique des versions uniquement quand cet interrupteur est activé.
- **Répartir la description dans les champs**. Un bouton qui déplace les passages identifiés par un libellé (personnalité, apparence, passé, scénario, règles, exemple de dialogue) depuis **Description** vers leurs propres champs. Un bref résumé s'affiche d'abord, et appliquer la répartition enregistre la fiche comme une nouvelle version. Le bouton est désactivé tant que **Description** est vide.
- **Résumé**. Une ou deux phrases sur le personnage, pour toi. Il s'affiche sur l'écran d'accueil, dans l'aperçu de la fiche et dans les résultats de recherche. Sa baguette l'écrit à partir de la fiche. Voir [Écrire un champ de la fiche avec la baguette](#write-a-card-field-with-the-wand).
- **Notes du créateur**. Des notes sur la fiche, comme des conseils d'utilisation. Elles ne sont jamais envoyées à l'IA.
- Le panneau **Historique des versions**. Consulte [Historique des versions](#version-history).

<a id="version-history"></a>

## Historique des versions

Tant que **Versionnage automatique** est activé, chaque enregistrement peut ajouter un instantané à l'**Historique des versions** dans la section **Card details**. En attendant, il affiche `Previous card states will appear here after the next edit.` Un compteur indique combien d'instantanés sont enregistrés. Mettre à jour le personnage depuis une fiche plus récente enregistre toujours d'abord un instantané, même avec l'interrupteur désactivé. Consulte [Mettre à jour un personnage que tu possèdes déjà](import-export.md#update-a-character-you-already-have).

Pour comparer une version enregistrée avec ta fiche actuelle :

1. Ouvre la section **Card details**.
2. Dans **Version history**, clique sur une version enregistrée. Une fenêtre de comparaison liste côte à côte les champs de la fiche et signale chaque champ modifié.

Pour revenir à une version plus ancienne :

1. Ouvre la fenêtre de comparaison de cette version, ou clique sur son icône de restauration dans la liste.
2. Clique sur **Restore this version** (restaurer cette version), puis confirme.

Marinara enregistre d'abord ta fiche actuelle dans l'historique des versions (sauf si elle correspond déjà à cette version), pour que tu puisses y revenir plus tard.

Autres commandes du panneau :

- L'icône crayon modifie le numéro de version de fiche d'un instantané sans le restaurer.
- L'icône corbeille supprime un instantané. Ta fiche actuelle ne change pas.
- **Reset** (réinitialiser) supprime tous les instantanés enregistrés et remet la version de la fiche à 1.0. Marinara te demande de confirmer, et l'action est irréversible. **Reset** est inactif tant que tu as des modifications non enregistrées.

## Relire les mises à jour de fiche proposées par un agent

Pendant un chat Roleplay, un agent facultatif peut suggérer de petites modifications des champs de la fiche d'après la scène. La fenêtre **Review character card updates** (relire les mises à jour de la fiche) s'ouvre pour que tu décides de ce que tu gardes. Pour chaque modification proposée :

- **Approve** (approuver) l'applique, augmente le numéro de version et ajoute une entrée dans l'historique des versions.
- **Regenerate** demande à l'agent un nouvel essai.
- **Reject** (rejeter) l'écarte.

Si le texte a changé depuis la proposition, l'application te prévient avant de te laisser forcer la modification. Pour activer ou désactiver ces agents, voir [Agents : des aides IA pour tes chats](../agents/agents-overview.md).

## Si ça n'a pas marché

- **La baguette ne fait rien ou échoue.** Vérifie que tu as une connexion texte fonctionnelle. Ton brouillon n'est jamais écrasé en cas d'échec.
- **Pas de bouton d'avatar IA.** Ajoute d'abord une connexion de génération d'images.
- **Impossible de supprimer Professor Mari.** C'est un personnage intégré : Marinara la réinitialise à chaque démarrage. Voir [Professor Mari, ton assistante intégrée](../home/professor-mari.md).

## Guides associés

- [Personas](personas.md)
- [Garde-robe : tenues et transformations](wardrobe.md)
- [Importer et exporter des fiches de personnage](import-export.md)
- [Organiser ta bibliothèque de personnages](library-organization.md)
