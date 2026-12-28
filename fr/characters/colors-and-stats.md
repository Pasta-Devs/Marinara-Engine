# Couleurs des personnages et Caractéristiques de Roleplay

Les sections **Colors** (couleurs) et **Statistiques de jeu** se trouvent à la fois dans le Character Editor (éditeur de personnage) et dans le Persona Editor (éditeur de persona). Les couleurs changent l'apparence d'un personnage ou d'un persona dans le chat. Les caractéristiques permettent de suivre des valeurs comme la santé ou la faim.

<a id="the-colors-tab"></a>

## Définir les couleurs d'un personnage

La section **Colors** règle trois couleurs : celle du nom, celle des dialogues et celle de la bulle de message. Laisse un champ vide pour utiliser la couleur du thème de l'application pour cet élément.

1. Ouvre un personnage ou un persona dans son éditeur.
2. Ouvre la section **Couleurs**.
3. Une carte **Preview** (aperçu) en direct montre un exemple de nom et de bulle de message, avec les champs de couleur en dessous. L'aperçu se met à jour à chaque changement de couleur, avant que tu enregistres.

### Extract Colors from Avatar

**Extract Colors from Avatar** (extraire les couleurs de l'avatar) choisit les trois couleurs à partir de l'image de l'avatar. Tant qu'aucun avatar n'existe, le bouton est désactivé et affiche **Upload an avatar first**. Tu peux ensuite encore modifier chaque couleur à la main.

<a id="the-three-colors"></a>

### Les trois couleurs

Règle chaque couleur avec le champ de couleur, ou saisis une valeur :

| Champ | Ce qu'il colore | Exemple de valeur |
| --- | --- | --- |
| **Couleur d'affichage du nom** | Le nom. Il accepte aussi un dégradé, voir plus bas. | `#f59e0b` |
| **Dialogue Highlight Color** (couleur de surbrillance des dialogues) | Le texte placé entre guillemets de dialogue. | `#ffd700` |
| **Message Box Color** (couleur de la bulle de message) | Le fond de la bulle de message en Roleplay. | `#123456` |

**Couleur d'affichage du nom** accepte aussi un dégradé CSS, un fondu progressif entre plusieurs couleurs :

```text
linear-gradient(90deg, #f59e0b, #ef4444)
```

**Other names** (autres noms) se trouve sous **Name** (nom), dans la section **Informations de base**. Ce champ regroupe les surnoms, noms complets ou titres tels que `Clark Kent, Kal-El, Mr. Kent`. Dans les messages des chats Roleplay, ils prennent la couleur du nom, comme le nom principal. Active l'option dans chaque chat : **Color Character Names in Text** (colorer les noms des personnages dans le texte) dans **Chat Settings → Characters** (réglages du chat → personnages) et **Color Persona Name in Text** (colorer le nom du persona dans le texte) dans **Chat Settings → Persona**.

Pour changer la transparence, utilise **Settings → Appearance → Roleplay Presentation → Roleplay Messages Background Opacity** (Paramètres → Apparence → Présentation Roleplay → Opacité de l'arrière-plan des messages Roleplay).

Ce curseur met à l'échelle la transparence enregistrée dans la couleur de la bulle de message de ton personnage et de ton persona : si une couleur a sa propre valeur alpha (transparence), comme `rgba(255, 255, 255, 0.25)` ou `#FFFFFF40`, la bulle utilise cette valeur multipliée par celle du curseur. Tes valeurs de couleur enregistrées restent telles quelles. Les couleurs du nom et des dialogues ne sont pas affectées.

Avec **Appliquer les couleurs du preset** activé, la couleur d'arrière-plan que tu choisis pour le widget du chat sert de couleur à la bulle, et seul le curseur règle sa transparence.

Les réglages d'arrière-plan des thèmes personnalisés et le CSS de fiche peuvent toujours prendre le pas sur le style des bulles de l'application.

<a id="where-your-colors-show"></a>

### Où tes couleurs apparaissent

- La couleur du nom colore le nom affiché dans les messages du chat. Pour un personnage, elle colore aussi le nom dans les onglets de la barre latérale. Pour un persona, elle colore aussi le nom dans les sélecteurs de persona.
- La couleur des dialogues colore le texte placé entre guillemets de dialogue, avec les guillemets droits comme avec les autres styles de guillemets. Tu peux aussi mettre ce texte en gras dans **Settings** (Paramètres). Les chats Conversation ne l'utilisent pas.
- La couleur de la bulle définit l'arrière-plan des bulles de message de ce personnage ou de ce persona dans les chats Roleplay. Les chats Conversation et Game ne l'utilisent pas.

<a id="the-stats-tab"></a>

## Configurer les statistiques

La section **Statistiques de jeu** définit des nombres comme les HP (points de vie), la STR (force) ou une barre de faim. Quand tu actives les caractéristiques, Marinara ajoute les valeurs au prompt – le texte que Marinara envoie à l'IA – pour que l'IA connaisse l'état actuel. Les valeurs que tu définis sont les valeurs de départ par défaut des nouveaux chats. Les agents peuvent ensuite en modifier certaines en cours de partie (voir [Comment les agents mettent à jour tes caractéristiques](#how-agents-update-your-stats)).

Les sections **Statistiques de jeu** d'un personnage et d'un persona sont organisées différemment.

### Caractéristiques d'un personnage

Un personnage a un seul interrupteur, **Enable Roleplay Stats** (Activer les Caractéristiques de Roleplay). Désactivé, rien de ce qui suit n'est affiché ni envoyé. Activé, deux sections apparaissent :

- Les **Pools** sont des barres nommées avec une valeur actuelle, un maximum et une couleur. Les nouveaux personnages démarrent avec HP et MP, chacune à 100 sur 100.
- Les **Attributes** sont des nombres nommés. Les nouveaux personnages démarrent avec STR, DEX, CON, INT, WIS et CHA, chacun à 10.

Clique sur **Add** (ajouter) pour créer une réserve ou un attribut, et sur le X d'une ligne pour le supprimer.

<a id="persona-stats"></a>

### Caractéristiques d'un persona

La section **Statistiques de jeu** d'un persona contient deux blocs distincts, chacun avec son propre interrupteur.

- Les **Persona Status Bars** (barres d'état du persona), activées avec **Enable Persona Stats** (activer les caractéristiques du persona), suivent les besoins physiques et mentaux. Les barres de départ sont Satiety, Energy, Hygiene et Mood, chacune à 100 sur 100. Sous **Status Bars** (barres d'état), chaque barre a une couleur, une icône, un nom et un maximum. Clique sur **Add** pour en créer une et sur le X pour en supprimer une.
- **Enable Roleplay Stats** (Activer les Caractéristiques de Roleplay) fonctionne comme sur une fiche de personnage. Il donne à ton persona des **Pools** (au départ HP et MP à 100 sur 100) et des **Attributes** (au départ STR, DEX, CON, INT, WIS et CHA à 10).

<a id="say-what-a-status-bar-means"></a>

#### Dire ce que signifie une barre d'état

Sous chaque barre d'état, clique sur **More options** (plus d'options) pour régler son fonctionnement. Chaque option est facultative. Une barre que tu laisses telle quelle va de 0 à son maximum, et c'est la valeur basse qui est mauvaise.

| Option | Ce qu'elle fait |
| --- | --- |
| **Minimum** (minimum) | La valeur la plus basse de la barre. Elle peut être inférieure à 0. Laisse le champ vide pour 0. |
| **Bad end** (mauvais côté) | **Low is bad** (bas est mauvais) convient à une barre comme l'énergie. **High is bad** (haut est mauvais) convient à une barre comme la fatigue. **Neither** (aucun) convient à une barre dont le milieu est bon, comme la température corporelle. Ce réglage décide quand une jauge circulaire affiche sa couleur d'alerte, et l'agent **Persona Stats** le lit. |
| **Tracking note** (note de suivi) | Dit à l'agent **Persona Stats** ce que signifient les extrémités de la barre et à quelle vitesse elle change. Elle contient jusqu'à 2 000 caractères. Seul cet agent la lit, pas le modèle qui écrit l'histoire. |
| **Ranges** (plages) | Des noms pour des parties de la barre, comme Reposé, Fatigué et Épuisé. Une barre en contient 20 au maximum. |

Pour ajouter une plage :

1. Sous **Ranges**, clique sur **Add range** (ajouter une plage).
2. Règle **From** (de) et **To** (à). Les deux valeurs font partie de la plage.
3. Saisis un **Label** (libellé). Il s'affiche à côté de la barre tant que la valeur est dans cette plage.
4. Facultatif : dans **Effect in the story (macros work)** (effet dans l'histoire), écris ce que cet état fait à ton persona, par exemple `Sluggish; yawns and tires more easily.`
5. Facultatif : clique sur **Add a color** (ajouter une couleur). La barre prend cette couleur tant que la valeur est dans la plage.
6. Enregistre le persona.

Le libellé et l'effet de la plage actuelle vont dans le prompt de l'histoire, à côté de la valeur de la barre. Les plages sans effet, et celles où la valeur ne se trouve pas, n'ajoutent rien au prompt. Les [macros](../prompts/macros.md) de l'effet sont remplies à nouveau pour chaque réponse : `{{random::stumbles::yawns}}` peut donc choisir un autre mot à chaque fois.

- Quand deux plages se chevauchent, la première de la liste compte.
- Quand une valeur tombe entre deux plages, comme 49,5 entre 0-49 et 50-79, la plage inférieure compte.

Ces options restent sur la fiche du persona. Une modification compte aussitôt dans tous les chats qui utilisent ce persona.

Si le libellé de la plage ne s'affiche pas, vérifie que la barre du chat porte le même nom que celle de la fiche.

#### Copier ou coller des barres d'état en JSON

Le JSON est un format de données en texte brut. Il te permet de copier tout un ensemble de barres d'état vers un autre persona, ou de coller un ensemble trouvé dans un guide.

1. Dans la section **Statistiques de jeu** du persona, active **Enable Persona Stats**.
2. À côté de **Status Bars**, clique sur **JSON**. Les barres s'affichent sous forme de liste, chacune avec les clés `name`, `value`, `max` et `color`. La clé `value` est la valeur de départ de la barre dans un nouveau chat.
   Une barre avec [plus d'options](#say-what-a-status-bar-means) a aussi `min`, `direction` (`low_bad`, `high_bad` ou `neutral`), `trackingNote` ou `ranges`. Une plage a `min`, `max` et `label`, et peut avoir `color` et `effect`.
3. Copie le texte, ou remplace-le par la liste que tu veux.
4. Clique sur **Save** (enregistrer) dans l'en-tête.

Si le texte n'est pas du JSON valide, s'il manque `name`, `value`, `max` ou `color` à une barre ou si une de ses autres valeurs est inutilisable, une erreur au-dessus de la zone de texte dit quoi corriger. Les barres restent telles qu'elles étaient jusqu'à ce que tu la corriges. Pour revoir les barres sous forme de lignes, clique sur **Fields** (champs).

<a id="tracker-custom-fields"></a>

### Champs personnalisés du tracker

Les **Tracker Custom Fields** (champs personnalisés du tracker) sont des champs de texte que les trackers tiennent à jour, comme les blessures ou la réputation. Chacun a un nom et une valeur initiale. Les personnages et les personas en ont, et ils fonctionnent même quand les interrupteurs des caractéristiques sont désactivés.

- Les champs d'un personnage sont copiés dans chaque nouveau chat Roleplay avec ce personnage. L'agent **Character Tracker** les met à jour.
- Pour les champs d'un persona, active **Custom fields** (champs personnalisés) dans les **Persona fields** (champs du persona) de l'agent **Persona Stats**. Un chat qui n'a pas encore de champs de persona commence avec les noms des paramètres de l'agent et ceux du persona. Si le même nom figure aux deux endroits, la valeur initiale du persona est utilisée.

Pour ajouter un champ à un persona :

1. Dans la section **Game stats** du persona, repère **Tracker Custom Fields** et clique sur **Add**.
2. Saisis un **Field name** (nom du champ) et une **Initial value** (valeur initiale).
3. Facultatif : dans la zone en dessous, écris comment l'agent doit suivre le champ, par exemple quand le modifier. Seul l'agent Persona Stats lit cette note.
4. Clique sur **Save** dans l'en-tête.

Un chat qui a déjà des champs de persona garde sa propre liste quand tu modifies la fiche ou que tu changes de persona. Pour lui ajouter les nouveaux champs, utilise [Sync from card](../roleplay/hud-and-trackers.md#bring-card-changes-into-a-chat).

<a id="mrpg-picks-on-a-card"></a>

### Choix MRPG sur une fiche

Les deux sections **Statistiques de jeu** ont une section **Game Mode** avec un bloc **MRPG**, pour les parties utilisant les classes MRPG (toutes les nouvelles parties). Chaque partie tire à nouveau les caractéristiques MRPG de chaque personnage : la fiche ne contient donc aucun nombre, seulement trois choix. Un assistant les demande un par un :

1. **Tree** (arbre) : l'arbre dans lequel le personnage commence. **Auto** le déduit de la description et de la personnalité de la fiche, et affiche l'arbre obtenu.
2. **Fort en** : jusqu'à deux caractéristiques qui progressent plus vite pour ce personnage. L'assistant indique l'effet de chacune.
3. **Faible en** : une caractéristique qui progresse plus lentement, ou aucune.
4. **Récapitulatif** : la classe du personnage au niveau 1 dans une nouvelle partie, avec sa ligne de combat, toutes ses caractéristiques, ses MP et sa Stamina.

Chaque choix est conservé dès que tu le fais, et **Retour**, **Suivant** et les noms des étapes permettent de passer d'une étape à l'autre. Clique sur **Terminer** à la dernière étape. Le bloc affiche alors le récapitulatif : la classe de départ et ses caractéristiques, avec les fortes et la faible signalées. Clique sur **Modifier** pour reprendre l'assistant. Enregistre la fiche comme d'habitude pour conserver les changements.

Les choix **Fort en** et **Faible en** rendent la progression de certaines caractéristiques plus ou moins probable dans chaque partie. L'arbre frère du personnage dépend de son tempérament dans la partie, pas de la fiche. Voir [Game Mode : classes MRPG](../game/mrpg-classes.md#choose-a-characters-trees).

Les **Roleplay Stats** (Caractéristiques de Roleplay) sous le bloc sont les réserves et les attributs décrits plus haut. Les chats Roleplay et les parties Legacy les utilisent. Une partie MRPG utilise plutôt le bloc MRPG et ne crée jamais de fiche à partir d'eux.

<a id="game-mode-icon"></a>

### Icône de Game Mode

Les deux sections **Statistiques de jeu** ont un bloc **Icône de Game Mode**. Il définit l'image du pion rond de ce personnage ou de ce persona sur le plateau lors d'un combat en Game Mode. Un petit pion à côté des choix montre ce que le plateau affichera.

- **Avatar** : c'est l'option par défaut. Elle utilise l'avatar, ou les initiales quand il n'y a pas d'avatar.
- **Custom image** : utilise une image de la galerie de la fiche elle-même. Choisis l'une de celles qui y sont affichées, ou téléverses-en une nouvelle, qui est ajoutée à la galerie. Enregistre la fiche une fois avant d'utiliser cette option.
- **Initials** : affiche toujours les initiales, même avec un avatar.

La même image s'affiche pour ce personnage dans les autres styles de combat. Si tu supprimes l'image choisie de la galerie, le bloc le signale. Choisis-en une autre ou reviens à **Avatar**.

<a id="ruleset-sheets"></a>

### Fiches d'ensembles de règles

Quand un ensemble de règles de Game Mode est installé, comme 5e (SRD 5.1), les deux sections **Statistiques de jeu** gagnent un bloc **Ruleset sheets** (fiches d'ensembles de règles) sous les sections ci-dessus. Il contient une entrée dépliable par ensemble de règles installé. Il apparaît aussi quand une fiche de personnage contient encore une fiche pour un ensemble de règles que tu n'as plus.

Une fiche d'ensemble de règles est la configuration de départ de ce personnage pour cet ensemble. Une nouvelle partie sur cet ensemble de règles en prend une copie. Les changements faits pendant une partie restent dans cette partie et ne reviennent jamais sur la fiche de personnage.

1. Déplie l'entrée et clique sur **Ajouter une fiche**. Tu obtiens une fiche vierge dont chaque valeur est celle par défaut de l'ensemble de règles.
2. Remplis-la. La disposition vient de l'ensemble de règles : les valeurs de caractéristiques avec leurs modificateurs, les champs regroupés par section, les listes comme les attaques et les sorts, et les compétences et sauvegardes avec un niveau d'entraînement et un bonus supplémentaire. Les valeurs calculées, comme un bonus de maîtrise ou la Perception passive, se mettent à jour pendant la saisie et ne sont pas modifiables.
3. Enregistre le personnage ou le persona comme d'habitude.

Tu peux aussi demander à Professor Mari de remplir ou de modifier une fiche, par exemple "donne à Rook une valeur de Brawn de 2 et ajoute un pied-de-biche à l'équipement de Rook". Elle écrit uniquement la fiche de cet ensemble de règles, garde chaque valeur dans les limites de l'ensemble de règles et affiche la modification dans un encart de modification.

Certains ensembles de règles fournissent des sorts, des attaques et des capacités tout prêts. Les listes qu'ils remplissent ont un bouton **Ajouter depuis le catalogue** qui ouvre un sélecteur avec recherche. Les lignes qu'il ajoute sont des copies que tu peux modifier comme les autres.

- Certaines cellules sont remplies par l'ensemble de règles, par exemple un nombre d'utilisations basé sur une valeur de caractéristique ou une ressource de classe qui augmente avec le niveau. Tu peux les voir mais pas y saisir de texte. Elles portent la note "Set by the ruleset" et sont recalculées chaque fois que tu modifies la fiche.
- Quand l'ensemble de règles modifie le texte d'une ligne après que tu l'as ajoutée, une ligne sous la liste indique combien de lignes ont un texte plus récent, avec un bouton **Examiner**. L'examen montre chaque ligne avec ton texte à côté de celui de l'ensemble de règles, et une case à cocher par ligne. **Mettre à jour la sélection** écrit uniquement les lignes cochées. Seul le texte est comparé. Les nombres, les interrupteurs et tout ce que tu as saisi dans une autre colonne restent intacts.

Une fiche pour un ensemble de règles que tu n'as pas installé est conservée. Elle s'affiche sur une seule ligne avec un bouton **Retirer** et n'est jamais envoyée à l'IA. Tu peux de nouveau la modifier après avoir installé cet ensemble de règles. Elle est incluse dans l'export de la fiche de personnage. Une fiche pour un ensemble de règles installé que cette version ne sait pas lire, par exemple une fiche enregistrée par une version plus récente, est elle aussi conservée telle quelle. Son entrée ne propose que **Retirer cette fiche** : une nouvelle fiche ne peut donc jamais l'écraser par accident. Chaque fiche est limitée à 64 Ko.

Les fiches d'ensembles de règles sont indépendantes de **Enable Roleplay Stats** (Activer les Caractéristiques de Roleplay). Une partie sur les règles propres à Marinara les ignore. Une partie sur un ensemble de règles utilise la fiche à la place des Attributes ci-dessus pour ses tests.

<a id="how-agents-update-your-stats"></a>

## Comment les agents mettent à jour tes caractéristiques

La section **Statistiques de jeu** définit l'état de départ du chat. Les agents ne mettent à jour que les valeurs gérées par les trackers.

| Valeur | Qui la modifie |
| --- | --- |
| Les **Pools** des personnages, comme les HP | L'agent **Character Tracker**, selon les combats, les soins et les événements de l'histoire. Il ne suit pas le persona du joueur. |
| **Persona Status Bars** | L'agent **Persona Stats**, après chaque message. |
| Les **Pools** du persona, comme les HP | L'agent **Persona Stats**, lorsque **RPG pools** (réserves de RPG) est activé dans ses **Persona fields** (champs du persona). Chaque chat commence avec les valeurs définies ici. |
| **Tracker Custom Fields** | Pour les personnages, l'agent **Character Tracker**. Pour ton persona, l'agent **Persona Stats**, lorsque **Custom fields** est activé dans ses **Persona fields**. |
| Les **Caractéristiques de Roleplay**, comme STR et DEX | Aucun agent. Elles sont envoyées avec la fiche pour le combat et le Game Mode, ainsi que pour les jets facultatifs en Roleplay ou en Game Mode. |

Si tu n'actives pas l'agent correspondant, les valeurs gérées par les trackers restent aux valeurs par défaut que tu as définies. À elle seule, la section **Statistiques de jeu** ne met rien à jour en cours de partie. Pour activer ces agents, voir [Référence des agents téléchargeables](../agents/built-in-agents.md).

## Affichage des caractéristiques dans le HUD

Les caractéristiques activées apparaissent dans le HUD pendant un chat. Le HUD est le petit panneau qui affiche tes valeurs en direct. Les barres s'affichent sous forme de dégradés à code couleur. Une barre d'état affiche aussi le libellé de sa [plage](#say-what-a-status-bar-means) actuelle, et ses deux extrémités quand son minimum n'est pas 0. Voir [HUD et trackers](../roleplay/hud-and-trackers.md) pour savoir comment déplacer ou masquer le HUD.

## Guides associés

- [Créer et modifier des personnages](creating-and-editing-characters.md)
- [Personas](personas.md)
- [HUD et trackers](../roleplay/hud-and-trackers.md)
- [Référence des agents téléchargeables](../agents/built-in-agents.md)
