# Game Mode : jouer avec un ensemble de règles

Un ensemble de règles indique à Marinara comment fonctionne un système de jeu sur table : quels dés lancer pour un test, ce qui figure sur la fiche de personnage, quelles ressources dépenser, ce qu'un repos restaure et, pour certains ensembles, comment tout un combat est résolu. Ce guide explique comment obtenir ou créer un ensemble de règles et utiliser ses tests et ses fiches, en Game Mode et en Roleplay. Une partie sans ensemble de règles utilise les règles propres à Marinara, décrites dans les autres guides de Game Mode.

Pour jouer un chat Roleplay avec un ensemble de règles, voir [Roleplay : jouer avec un ensemble de règles](../roleplay/rulesets.md).

<a id="get-a-ruleset"></a>

## Obtenir un ensemble de règles

Pour installer un ensemble de règles officiel comme 5e (SRD 5.1) :

1. Ouvre le panneau **Agents** (l'icône Sparkles).
2. Choisis **Agent Organizer** (organisateur d'agents).
3. Trouve l'ensemble de règles. Les ensembles de règles portent l'étiquette **Rules** (règles).
4. Choisis **Install** (installer).

Lance ensuite une nouvelle partie et choisis-le (voir ci-dessous). Les ensembles de règles viennent de trois sources :

- Les ensembles de règles **officiels** s'installent comme ci-dessus.
- Les ensembles de règles de la **communauté** s'importent depuis un fichier ou depuis le dépôt GitHub d'un auteur. Ils sont rangés selon leur provenance, comme `local/ember-roads` ou `alice/v20`.
- **Tes propres** ensembles de règles sont créés avec le [constructeur d'ensembles de règles](#make-your-own-ruleset).

Chacun de ces ensembles fonctionne aussi dans un chat Roleplay. Voir [Roleplay : jouer avec un ensemble de règles](../roleplay/rulesets.md).

L'import utilise le même interrupteur **Autoriser l'import d'agents personnalisés** que les agents importés (**Paramètres → Avancé → Zone de danger**). Tant qu'il est désactivé, les ensembles de règles importés sont exclus des nouvelles parties, et les parties qui en utilisent déjà un continuent de fonctionner. Une partie sur un ensemble de règles importé garde la version sur laquelle elle a été créée. Quand une version plus récente est importée, le **Journal** affiche **Mettre à jour cette partie**, qui fait passer la partie à cette version. Une partie ne peut pas revenir à une version plus ancienne.

### Importer un fichier d'ensemble de règles

Avant de commencer : active **Autoriser l'import d'agents personnalisés**.

1. Ouvre le panneau **Agents** et choisis **Importer des agents** (l'icône de téléchargement en haut du panneau).
2. Choisis **Ensemble de règles Game Mode**, puis le fichier `.json` ou `.ruleset.json` de l'ensemble de règles.
3. Lis les informations de vérification et choisis **Importer**.

L'ensemble de règles apparaît dans la section **Règles** du panneau et dans le choix **Règles** de l'assistant de configuration. Pour en savoir plus, notamment sur l'import d'une version modifiée, voir [Essayer ton ensemble de règles](../extending/writing-rulesets.md#try-your-ruleset). Pour écrire un fichier d'ensemble de règles à la main, voir [Écrire des ensembles de règles de Game Mode](../extending/writing-rulesets.md).

Le texte propre à un ensemble de règles, comme les noms de compétences, les sorts et le texte du Game Master (GM, le maître du jeu), suit la langue définie dans **Settings** (Paramètres). Un ensemble de règles officiel ne télécharge que la traduction dans cette langue, en récupère une nouvelle quand tu changes de langue, et utilise l'anglais pour une langue qu'il n'a pas. Un ensemble de règles importé depuis un fichier ne garde que la traduction dans la langue que tu avais lors de l'import. Pour changer de langue, importe à nouveau le fichier.

## Choisir un ensemble de règles pour une partie

**Rules** apparaît à l'étape **World** (monde) de l'assistant de configuration seulement si au moins un ensemble de règles est installé, et seulement pour une nouvelle partie. Ce choix est distinct de **Combat Preference** (préférence de combat) : **Rules** règle le fonctionnement des tests et des fiches, et **Combat Preference** règle la présentation des combats.

1. Dans l'assistant de configuration, ouvre l'étape **World**.
2. Sous **Rules**, garde **Marinara's own rules** (les règles propres à Marinara, c'est-à-dire les tests d20 intégrés et la fiche à six attributs), ou choisis un ensemble de règles comme **5e (SRD 5.1)**.
3. Lis le résumé. Il liste ce que couvre l'ensemble de règles et donne une ligne sur les combats (voir [Ce qui se passe dans les combats](#what-happens-in-battles)).
4. Facultatif : active des **layers** (couches, voir plus bas).
5. À l'étape **Party** (équipe), vérifie qui **Has a sheet** (a une fiche) et qui **Starts on a blank sheet** (commence avec une fiche vierge). Une fiche, ce sont les nombres du personnage pour cet ensemble de règles, comme ses scores et ses points de vie. Une fiche vierge utilise les valeurs par défaut de l'ensemble de règles. Tu peux en remplir une plus tard.

L'ensemble de règles est fixé à la création de la partie. Tu ne peux pas le changer ni en ajouter un plus tard.

Les **layers** sont des variantes nommées d'un ensemble de règles, comme Low magic ou Hard winter. Elles s'affichent sous forme d'interrupteurs sous l'ensemble de règles, avec une courte description de chacune. Une couche peut :

- durcir les difficultés,
- restreindre un choix sur la fiche,
- masquer certaines entrées toutes prêtes dans le sélecteur de l'éditeur de fiche,
- changer ce que vendent les boutiques et les trésors obtenus,
- donner des instructions supplémentaires au GM, y compris pour le monde qu'il construit.

Certaines couches sont incompatibles entre elles, et l'assistant désactive celles que tu ne peux pas combiner. Les couches sont fixées une fois la partie commencée. Une fiche qui utilise déjà quelque chose qu'une couche retire le conserve.

Une fiche s'ajoute sous **Stats** (caractéristiques) dans l'éditeur de personnage ou de persona (voir [Fiches d'ensembles de règles](../characters/colors-and-stats.md#ruleset-sheets)). La partie copie chaque fiche quand elle génère le monde, et rien de ce que tu changes en jeu ne revient au personnage ou au persona. Un membre sans fiche en reçoit une vierge, où chaque valeur est celle par défaut de l'ensemble de règles. La génération du monde n'invente jamais de scores.

Un fichier de configuration partagé mémorise son ensemble de règles. Si tu en importes un sans avoir cet ensemble de règles, ou avec une version plus ancienne, l'assistant t'indique de quel ensemble il s'agissait, et la partie utilise les règles propres à Marinara, sauf si tu l'installes et le choisis.

<a id="what-happens-in-battles"></a>

## Ce qui se passe dans les combats

Ce que fait un ensemble de règles dans un combat dépend de la façon dont il a été écrit. Dans l'assistant, la ligne sous l'ensemble de règles indique quelle ligne du tableau s'applique.

| L'ensemble de règles | Les combats |
| --- | --- |
| Résout ses propres combats, comme 5e (SRD 5.1) | Se déroulent selon les règles propres à l'ensemble de règles, sur son propre écran de combat. Voir [Combats avec un ensemble de règles](fighting-on-a-ruleset.md). |
| Utilise sa fiche de personnage dans les combats de Marinara | Combat propre à Marinara, avec la santé, les emplacements de sorts et les capacités de la fiche (voir ci-dessous). |
| N'a pas de règles de combat | Combat propre à Marinara, exactement comme sans ensemble de règles. Voir [Combat](combat.md). |

Quand **Combat Preference** (préférence de combat) est sur **Narrated** (raconté), rien de tout cela ne s'applique : le GM raconte les combats dans l'histoire. Voir [Batailles Narrated](combat.md#narrated-battles).

Quand un ensemble de règles utilise sa fiche de personnage dans les combats de Marinara, le combat s'en sert ainsi :

- Chaque membre de l'équipe commence le combat avec la réserve de ressources et les emplacements de sorts que l'ensemble de règles a prévus pour les combats, tels que sa fiche les indique à ce moment-là.
- Les capacités choisies dans les catalogues de l'ensemble de règles deviennent des compétences quand le combat de Marinara peut les utiliser. Une entrée qui ne décrit que quelque chose hors combat, une réaction, ou une entrée dont le coût ne peut pas être payé dans un combat de Marinara est laissée de côté.
- Les points de vie sont transférés en pourcentage du maximum, pas comme le nombre de la fiche. Un personnage à la moitié de sa santé commence à la moitié de la barre de vie de l'écran de combat : un personnage avec 9 points de vie sur sa fiche n'entre donc jamais dans un combat où un seul coup en inflige 12.
- À la fin du combat, la santé perdue ou regagnée est reportée de la même façon, et les emplacements et ressources dépensés sont reportés tels quels.

Le reste ne change pas. Les calculs de dés restent ceux de Marinara (voir [Comment fonctionnent les calculs de combat](combat.md#how-combat-math-works)), et les jets d'attaque, les jets de sauvegarde et la concentration du système sur table ne s'appliquent pas. Si tu quittes un combat en supprimant le message dans lequel il a commencé, rien n'est reporté sur la fiche.

<a id="checks-on-a-ruleset"></a>

## Tests avec un ensemble de règles

Le GM demande des tests comme dans toute partie (voir [Tests de compétence](dice-and-skill-checks.md#skill-checks)), mais c'est l'ensemble de règles qui décide comment ils se lancent.

- Le GM se contente de nommer la compétence ou le jet de sauvegarde et de fixer une difficulté. Il reçoit l'échelle de difficulté de l'ensemble de règles, pas l'échelle intégrée. Une difficulté peut aller aussi loin que cette échelle, même au-delà des 1 à 40 des règles propres à Marinara. Un seul chemin reste à 1 à 40 : le traitement de secours qui lance un test encore en attente sur un tour enregistré.
- Marinara lance les dés de l'ensemble de règles et ajoute le modificateur tiré de la **ruleset sheet** (fiche de l'ensemble de règles) du personnage : le modificateur de caractéristique quand la compétence ou la sauvegarde nomme une caractéristique, le bonus du niveau d'entraînement (un multiple d'un bonus de maîtrise, un nombre fixe, ou les deux) et tout bonus supplémentaire de la fiche. Les bonus de compétence et les attributs intégrés ne sont pas utilisés.
- Les résultats suivent l'ensemble de règles. En 5e (SRD 5.1), un 20 naturel ou un 1 naturel n'a pas d'effet spécial sur les tests et les sauvegardes : un 20 naturel qui n'atteint pas la difficulté échoue donc.
- Si le package de l'ensemble de règles est absent, ou plus ancien que celui avec lequel la partie a été créée, les tests sont enregistrés sans nombres et restent en attente. Ils ne sont jamais lancés avec les règles d'un autre système.

Marinara ne fait pas confiance aux nombres que le GM écrit. Une balise qui semble terminée est relancée et remplacée quand son modificateur n'est pas celui de la fiche, quand elle a lancé un autre nombre ou une autre taille de dés que l'ensemble de règles, quand le dé compté n'est pas celui que garde son mode de jet, ou quand elle annonce un résultat naturel que l'ensemble de règles n'a pas.

### Ce que le GM peut ajouter à un test

| Ce que le GM écrit | Effet |
| --- | --- |
| `who="Name"` | Le test utilise la fiche de ce membre de l'équipe. Sans cela, c'est le joueur qui fait le test. Un membre sans fiche lance sur une fiche vierge. Un nom qui ne correspond à personne, ou que deux membres partagent, lance sans modificateur. Si un membre porte le même nom que ton propre personnage, ce nom te désigne quand même. Marinara n'utilise jamais la fiche de quelqu'un d'autre. |
| `with="Ability"` | Lance la compétence ou la sauvegarde avec une autre caractéristique. Seule une caractéristique déclarée par l'ensemble de règles compte. Tout le reste est ignoré. |
| `difficulty="Hard"` | Nomme un palier de l'échelle au lieu d'un nombre. Marinara lance contre le nombre de ce palier, et le test enregistré affiche le nombre. Un nom inconnu est ignoré. |
| Espaces réservés de jet | Peuvent nommer les caractéristiques, compétences et sauvegardes de l'ensemble de règles, ainsi que `PROF` pour le bonus de maîtrise quand l'ensemble de règles en a un. |

Un dé que tu as lancé toi-même avant le test n'est utilisé que si l'ensemble de règles lance un seul d20. Un ensemble de règles qui lance d'autres dés, comme 2d6 ou une réserve, l'ignore.

### Effets de la fiche sur un jet

- **Les charmes qui modifient un jet.** Le GM nomme le charme sur le test, et Marinara prélève son coût, applique son effet et lance les dés. Un charme que tu n'as pas choisi, ou que tu ne peux pas payer, ne fait rien et ne coûte rien.
- **Dépenser une ressource pour améliorer un jet.** Le GM indique la dépense sur le test. Marinara prélève les points, ajoute le bonus qu'ils ont permis d'obtenir et lance les dés. Si la réserve ne suffit pas, rien n'est dépensé. Le registre montre ce qui a vraiment été payé. L'ensemble de règles fixe ce qu'un test peut acheter : un nombre fixe, un nombre de ta fiche, ou autant que le test a de dés.
- **Modificateurs automatiques de la fiche.** Si l'ensemble de règles indique qu'un nombre de la fiche s'applique à certains jets, comme un sac lourd à chaque jet de Brawn, Marinara l'ajoute à chaque test concerné, et la carte de dés indique ce que la fiche a ajouté.
- **Les compétences non entraînées.** Avec un ensemble de règles, un test sans entraînement peut coûter des dés ou des points, être d'un palier plus difficile, ou être impossible. Un test que tu ne peux pas tenter n'est pas lancé, et la narration le dit. Ta fiche n'affiche aucun nombre pour une telle compétence tant que tu ne l'as pas entraînée.
- **Les blessures.** Si l'ensemble de règles a une piste de blessures et indique que sa pénalité s'applique aux jets, être blessé rend chaque test plus difficile. Avec un ensemble de règles à réserve, elle retire autant de dés de la réserve, sans jamais descendre sous la plus petite réserve qu'il autorise (certains acceptent zéro dé). Avec un ensemble de règles qui additionne les dés, c'est une pénalité fixe. Le test indique la valeur appliquée. Voir [La fiche de l'ensemble de règles](#the-ruleset-sheet).

Le GM tient aussi à jour sur la fiche les ressources, les états et les repos de chaque personnage, et Marinara refuse un changement que la fiche ne permet pas.

### Ensembles avec réserves de dés

Certains systèmes comptent les dés réussis au lieu d'ajouter un bonus. Le nombre de la fiche indique combien de dés tu lances, et tu comptes ceux qui font assez haut.

- **Le nombre de la fiche est un nombre de dés.** Une valeur de 3 et un métier qui vaut 2 lancent cinq dés. La fiche affiche "5 dice" plutôt que "+5".
- **La difficulté est un nombre de succès.** Une tâche difficile demande trois succès, pas un total de 15. L'échelle de l'ensemble de règles indique combien en demande chaque palier.
- **Marinara lance les dés et les compte.** L'ensemble de règles décide quelles faces comptent, si une face haute fait lancer un dé de plus ou compte double, si des faces basses annulent des succès, et ce qui compte comme une maladresse ou un succès exceptionnel. La carte de dés montre chaque dé, en distinguant ceux qui ont atteint la cible, et compare les succès au nombre demandé. Une grande réserve s'affiche sur plusieurs lignes. La carte n'affiche pas la somme des dés, car un test de réserve ne les additionne pas.
- **Le GM peut ajuster un test**, si l'ensemble de règles le permet : une cible par dé plus dure ou plus facile, des dés ajoutés ou retirés selon les circonstances, et une face plus basse à partir de laquelle les dés sont relancés ou comptent double. Chaque ajustement reste dans la plage de l'ensemble de règles. Un palier de l'échelle peut avoir sa propre cible par dé. La carte de dés indique quand un test a utilisé une autre face que la face habituelle de l'ensemble de règles.
- **Les dés peuvent être relancés**, si l'ensemble de règles a une règle pour cela. Le GM la nomme sur le test, et les dés tombés bas sont relancés, une fois ou jusqu'à ce qu'ils fassent plus haut. Tu peux aussi dépenser une ressource pour relancer les dés. Une seule règle de relance s'applique à un jet. Si deux règles s'appliquent, Marinara utilise celle qui relance le plus de dés.
- **Deux caractéristiques peuvent être lancées ensemble**, si l'ensemble de règles le prévoit : deux valeurs sont lancées comme une seule réserve.
- **Un test réussi peut quand même comporter une maladresse.** Certains ensembles de règles comptent une maladresse quand la moitié des dés ou plus affichent des faces basses. Dans ce cas, un test qui a quand même obtenu assez de succès garde son résultat, et la carte ajoute que quelque chose a mal tourné. Sans aucun succès, c'est un échec critique.
- **Le GM ne fournit jamais les nombres.** Un résultat de réserve écrit dans la narration est remplacé par le jet de Marinara. L'avantage et un dé lancé à l'avance ne s'appliquent pas.
- **Laisser le GM voir un dé de chaque taille ne s'applique pas.** Les dés montrés au GM sont des d20. Un test de réserve est lancé à l'aveugle et raconté comme n'importe quel jet à l'aveugle.

### Autres façons de lancer les dés dans un ensemble de règles

Marinara lance toujours les dés, et la carte de dés suit l'ensemble de règles :

- **Garder les dés les plus hauts.** Lance plusieurs dés et lis le plus haut, les deux ou les trois plus hauts.
- **Lancer contre ta fiche.** Fais un jet égal ou inférieur à un nombre de ta fiche, comme un pourcentage de compétence.
- **Des dés avec leurs propres faces.** Les faces peuvent valoir autre chose que leur nombre, comme moins, vide et plus, ou porter des symboles comme succès, avantage et leurs contraires.
- **Des résultats par paliers.** Un test peut aboutir dans un palier, comme une réussite critique ou une réussite à un prix, plutôt qu'à une simple réussite ou un simple échec. La carte nomme le palier et le GM le raconte.
- **Quelques tests lancés autrement.** Un ensemble de règles peut lancer la plupart des tests d'une façon et en lister quelques-uns qui se lancent différemment.

<a id="the-ruleset-sheet"></a>

## La fiche de l'ensemble de règles

Dans une partie avec un ensemble de règles, chaque feuille de personnage commence par un bloc **Ruleset sheet**. Sa disposition vient de l'ensemble de règles : une fiche 5e et celle d'un autre système ne se ressemblent donc pas. Une partie sans ensemble de règles n'a pas ce bloc. Voir aussi [Character Profiles](party-and-npcs.md#character-profiles).

| Partie | Fonctionnement |
| --- | --- |
| **Resources** (ressources) | Les points de vie, les emplacements de sorts ou une ressource de classe montrent ce qui reste du maximum. Utilise les boutons moins et plus, ou saisis un nombre. Une ressource avec une réserve temporaire affiche aussi **Temp**. |
| **Tracks** (pistes) | Comme l'épuisement. Tu peux augmenter ou diminuer chaque piste dans les limites de sa plage. |
| **Notes** | De courtes zones de texte, comme ce sur quoi un personnage se concentre. |
| **Conditions** (états) | Les états que le personnage a en ce moment. Cherches-en un autre dans la zone de recherche pour l'ajouter, et sélectionne le X d'un état pour le retirer. |
| **States** (états vivants) | Une forme ou une posture : une seule valeur à la fois parmi une liste. Un état vivant peut modifier les nombres qui en dépendent, comme les dés ajoutés aux jets, et un repos peut le réinitialiser. |
| **Rest buttons** (boutons de repos) | Appliquent l'un des repos de l'ensemble de règles. L'ensemble de règles définit ce qu'un repos restaure. Un repos peut aussi rendre les charges d'objets, comme celles d'une baguette, et la ligne sous les boutons indique ce qui a été restauré. En 5e (SRD 5.1), un repos long restaure les points de vie et les emplacements de sorts, et rend la moitié des dés de vie, au moins un. |
| Résumé de la construction | Les modificateurs de caractéristique, les compétences et sauvegardes maîtrisées, et les valeurs que choisit l'ensemble de règles, comme la classe d'armure. |

Les **Wound tracks** (pistes de blessures) sont une rangée de cases plutôt qu'un nombre, pour les systèmes qui marquent les blessures au lieu de compter les points de vie. Chaque case nomme un degré de blessure et indique la pénalité que ce degré applique à tes jets.

1. Si l'ensemble de règles a plusieurs types de dégâts, choisis d'abord le type.
2. Clique sur **Mark** (marquer) ou **Effacer une marque**. Tu peux aussi cliquer sur la prochaine case vide pour ajouter une marque, ou sur la dernière case marquée pour en effacer une. Les autres cases ne répondent pas aux clics.

Une marque plus grave prend la case supérieure et pousse les plus légères vers le bas. La ligne sous la piste indique la pénalité en vigueur et les dégâts qui n'ont pas tenu sur la piste. Certains ensembles de règles numérotent les cases au lieu de les nommer, et le nombre de cases peut être égal à l'une de tes valeurs de caractéristique. Certains ensembles de règles placent chaque marque dans la case précise que les dégâts visent. Avec ces ensembles de règles, tu peux cliquer sur n'importe quelle case vide, **Effacer une marque** retire la marque la plus légère de la case la plus haute, et une piste pleine refuse une nouvelle marque au lieu d'en aggraver une ancienne. Un ensemble de règles peut ajouter des cases à partir d'une liste de ta fiche, et faire qu'un repos ou un soin n'efface qu'un seul type de dégâts.

### Comment le GM modifie la fiche

Le GM tient la fiche à jour pendant qu'il raconte. Quand un personnage dépense une ressource, subit des dégâts, se soigne, gagne ou perd un état, change d'état vivant ou se repose, le GM enregistre le changement et Marinara le vérifie par rapport à la fiche. Un changement impossible, comme un sort lancé sans emplacement restant, est refusé. Rien ne change, et un message te le signale.

Quand un personnage utilise quelque chose choisi dans les catalogues de l'ensemble de règles, comme un sort ou une aptitude de classe, le GM le nomme et Marinara en paie le prix complet : le coût indiqué par l'ensemble de règles, plus une utilisation de chaque compteur qui l'accompagne. Un sort qui coûte un emplacement est payé au niveau d'emplacement que nomme l'ensemble de règles, et le GM peut demander un niveau supérieur. Marinara ne passe jamais de lui-même à un emplacement supérieur. Si une partie du prix ne peut pas être payée, tout est refusé et rien n'est dépensé. Si quelque chose ne coûte rien, comme un tour de magie, le GM se contente de le raconter.

Certains nombres de la fiche appartiennent à l'ensemble de règles : une ressource de classe dont le maximum suit ton niveau, ou des utilisations qui suivent une caractéristique, sont fixées par l'ensemble de règles et restent justes quand tu modifies la fiche. Un ensemble de règles peut aussi calculer un nombre à partir de la valeur actuelle d'une ressource ou d'une piste, donner un nombre pour chaque valeur d'un état vivant, additionner une colonne d'une liste (comme le poids de l'équipement emporté), ou plafonner une compétence à un tel nombre : une compétence peut alors baisser tant qu'une ressource est faible. La fiche de la partie affiche ces valeurs actuelles, et un test ou un combat utilise la valeur du moment. L'éditeur de fiche d'une fiche de personnage n'est pas relié à une partie : il affiche donc les valeurs telles qu'elles sont au début du jeu.

Les valeurs vivantes appartiennent au message dans lequel elles ont changé. Si tu passes à une autre version d'un tour par un swipe (une réponse alternative), ou si tu le régénères, la fiche revient à son état d'avant ce tour : rien n'est donc dépensé deux fois.

<a id="edit-the-ruleset-sheet"></a>

### Modifier la fiche de l'ensemble de règles

Change la construction du personnage elle-même, par exemple après une montée de niveau.

1. Ouvre la feuille du personnage et clique sur **Edit ruleset sheet** (modifier la fiche de l'ensemble de règles).
2. Change les scores, les champs, les listes comme les sorts, et la maîtrise des compétences et des sauvegardes. Les valeurs calculées se mettent à jour pendant la saisie. Quand l'ensemble de règles a un assistant pas à pas, choisis **Guided** (guidé) pour faire chaque choix pas à pas (scores, compétences, équipement de départ), ou **All fields** (tous les champs) pour tout voir d'un coup.
3. Clique sur **Save sheet** (enregistrer la fiche).

C'est le même éditeur que sur la fiche de personnage. Tu peux ajouter des lignes depuis les catalogues de l'ensemble de règles, les cellules que gère l'ensemble de règles sont affichées mais ne peuvent pas être modifiées, et une liste dont le texte d'ensemble de règles a changé propose **Review** (examiner). L'enregistrement ne change que la copie de cette partie. La fiche enregistrée sur le personnage ou le persona n'est jamais modifiée par une partie.

Le bouton distinct **Edit card** (modifier la fiche) modifie la feuille générale (classe, capacités, forces) et laisse la fiche de l'ensemble de règles telle quelle. Voir [Modifier une feuille à la main](party-and-npcs.md#edit-a-sheet-by-hand).

Si ça n'a pas marché et que le package de l'ensemble de règles a été supprimé ou est plus ancien que celui avec lequel la partie a été créée, le bloc affiche un avertissement à la place. Les tests ne peuvent pas être lancés tant que le package n'est pas réinstallé.

## La fiche d'équipe et les horloges de progression

Certains ensembles de règles tiennent une fiche pour toute l'équipe, comme un équipage ou une compagnie. Elle s'affiche sur l'écran de jeu près de la carte, sous le nom que lui donne l'ensemble de règles. Clique sur ce nom pour l'ouvrir. Le GM la tient à jour comme la fiche de chaque personnage et, quand l'ensemble de règles le permet, tu peux la modifier aussi. Si quelqu'un d'autre a enregistré la fiche d'équipe pendant que tu la modifiais, tu vois sa version. **Save** (enregistrer) la remplace par la tienne, et **Cancel** (annuler) garde la sienne.

Un ensemble de règles peut aussi utiliser des **Progress clocks** (horloges de progression) : des cercles divisés en segments que le GM remplit à mesure que quelque chose monte, comme une alarme qui se déclenche. Elles s'affichent près de la carte, chacune avec son nombre de segments remplis, et indiquent **Done** une fois pleines.

<a id="make-your-own-ruleset"></a>

## Créer ton propre ensemble de règles

Le constructeur d'ensembles de règles crée un petit ensemble de règles à partir d'un formulaire : la façon dont les tests se lancent, ce qui figure sur la fiche et les instructions que reçoit le narrateur ou le GM. Utilise-le pour un système que Marinara n'a pas. Un ensemble de règles que tu crées fonctionne comme un ensemble installé, en Roleplay et en Game Mode : il apparaît dans le choix **Règles** de l'assistant de configuration des nouvelles parties.

Le constructeur s'ouvre depuis la section **Réglages du chat → Ensemble de règles** d'un chat Roleplay. Les salons multijoueurs n'ont pas cette section.

Avant de commencer : active **Autoriser l'import d'agents personnalisés** (**Paramètres → Avancé → Zone de danger**), car le constructeur enregistre l'ensemble de règles comme le fait un import.

1. Ouvre un chat Roleplay, puis **Réglages du chat → Ensemble de règles**, et clique sur **Nouvel ensemble de règles…**.
2. Saisis un nom dans **Name** (nom).
3. Sous **Dice** (dés), choisis comment les tests se lancent (voir le tableau ci-dessous). Ce choix remplit des caractéristiques, des réserves et des pistes de départ, que tu peux modifier.
4. Modifie **Difficulties** (difficultés), **Stats** (caractéristiques), **Skills** (compétences) et le reste du formulaire. La plupart des sections ont une courte explication sous leur titre.
5. Clique sur **Create ruleset** (créer l'ensemble de règles).

Marinara enregistre l'ensemble de règles. Dans un chat sans ensemble de règles, elle active aussi le nouveau. Un chat qui a déjà un ensemble de règles le garde, avec ses fiches ; pour changer, choisis le nouvel ensemble de règles dans la liste.

Si un ensemble de règles installé lance déjà les dés de la façon que tu as choisie, la section **Dice** le nomme. Chaque ensemble de règles ajoute une fiche distincte à chaque personnage : pour garder une seule fiche par personnage, joue avec cet ensemble de règles ou modifie-le au lieu d'en créer un autre.

| Dés | Comment un test se lance |
| --- | --- |
| **d20 + modifier** (d20 + modificateur) | Un d20 plus la caractéristique et la compétence, contre un nombre de difficulté. |
| **2d6 bands** (2d6 par paliers) | 2d6 plus la caractéristique : 10 ou plus est une réussite forte, 7 à 9 une réussite faible, 6 ou moins un échec. |
| **Dice pool** (réserve de dés) | Un dé par point de caractéristique et de compétence. Chaque dé qui atteint le nombre cible compte. Tu choisis d6 ou d10, et la cible. |
| **Highest d6** (d6 le plus haut) | Un d6 par point, en gardant le plus haut : 6 est une réussite totale, 4 ou 5 une réussite partielle, deux 6 une réussite critique. |
| **Percentile** (pourcentage) | Un d100. Le test réussit à un résultat égal ou inférieur au nombre de la compétence. |
| **Hope and Fear** (espoir et peur) | Deux d12 plus la caractéristique. Le dé le plus haut indique si le résultat s'accompagne d'Espoir ou de Peur. |
| **No dice** (sans dés) | Aucun dé n'est lancé. La caractéristique et la compétence sont additionnées et comparées à la difficulté. |

<a id="change-a-ruleset-you-made"></a>

### Modifier un ensemble de règles que tu as créé

1. Active l'ensemble de règles pour un chat Roleplay.
2. Dans **Chat Settings → Ruleset**, clique sur **Edit ruleset** (modifier l'ensemble de règles).
3. Fais tes modifications et clique sur **Save new version** (enregistrer une nouvelle version).

Le chat passe à la nouvelle version et garde chaque fiche. Renommer une caractéristique, une compétence, une réserve ou une colonne de liste conserve ce que chaque personnage y a inscrit. Un autre chat sur le même ensemble de règles passe à la nouvelle version quand tu cliques sur **Ajouter les fiches manquantes** dans ce chat. Une partie de Game Mode garde sa version jusqu'à ce que tu cliques sur **Mettre à jour cette partie** dans son **Journal**.

Le bouton **Edit ruleset** apparaît pour un ensemble de règles que tu as créé ou importé depuis un fichier, quand le formulaire peut le contenir en entier : un ensemble créé par le constructeur, ou un fichier écrit à la main qui n'utilise que ce que montre le formulaire. Le bouton n'apparaît pas pour un ensemble de règles issu d'un package ou d'un dépôt. Le constructeur n'ouvre jamais un ensemble de règles contenant des éléments que le formulaire ne peut pas afficher, comme des règles de combat ou des commentaires : l'enregistrement ne peut donc pas supprimer ces parties. Le bouton n'apparaît par ailleurs que dans un chat qui joue la version la plus récente ; dans un chat sur une version plus ancienne, clique d'abord sur **Add missing sheets**.

<a id="lay-out-the-sheet"></a>

### Organiser la fiche

| Dans le formulaire | Sur la fiche |
| --- | --- |
| L'ordre des lignes | Les caractéristiques, compétences, réserves, pistes, champs et onglets de listes s'affichent dans l'ordre du formulaire. Fais glisser une ligne par sa poignée pour la déplacer, ou mets le focus sur la poignée et appuie sur les touches fléchées haut et bas. |
| Le **Group** (groupe) d'une caractéristique ou d'une compétence | Les caractéristiques ou compétences du même groupe s'affichent sous un même titre. |
| **Skill ranks** (rangs de compétence) | Les rangs que tu choisis pour chaque compétence sur la fiche, chacun avec ce qu'il ajoute : au total d'un jet de d20 ou de 2d6, des dés pour une réserve, des points pour un pourcentage. |
| **Show ranks on the sheet as** (afficher les rangs sur la fiche sous forme de) | Ce que la fiche affiche à côté de chaque compétence et de chaque sauvegarde entraînées : **Check value (+2)** (valeur de test), le **Rank name** (nom du rang), **Dots (●●○)** (points), **Roman numerals (II)** (chiffres romains) ou le **Rank number (2)** (numéro du rang). Les tests et la copie de la fiche que reçoit le narrateur ne changent pas. |
| **Practice meter** (jauge de pratique) | Chaque compétence entraînée montre où elle en est vers son prochain rang, de 0 à 99 %. La pratique dans l'histoire fait monter la jauge, et une montée de rang la fait repartir de zéro. Tu peux la corriger sur la fiche. Sous **No meter for:** (pas de jauge pour), coche un groupe pour en exclure les compétences. |
| **Number** (nombre), **Bar** (barre) ou **Dots** (points) sur une réserve ou une piste | Le nombre seul, une barre de remplissage à côté, ou une rangée de points remplis jusqu'à ce nombre, un point par unité. Plus de 20 points s'affichent sous forme de barre. |
| **Lists** (listes) | Chaque liste a son propre onglet, qui porte le nom de la liste sauf si tu saisis un autre nom d'onglet. Les listes qui ont le même nom d'onglet partagent un onglet. |
| Les colonnes d'une liste | Chaque ligne a un nom, plus tes colonnes : **Text** (texte), **Number** ou **Checkbox** (case à cocher). La première colonne de cases à cocher s'affiche sous forme de coche à côté de chaque nom. |

<a id="tell-the-narrator-about-your-rules"></a>

### Expliquer tes règles au narrateur

La section **Prompts** contient les instructions sur ton ensemble de règles que reçoit le narrateur, ou le GM d'une partie. **Tests** et **Tenue des fiches** affichent un texte par défaut ; laisse l'un ou l'autre vide pour utiliser ce texte. Les retours à la ligne deviennent des espaces. Les noms et les prompts ne peuvent contenir ni crochets ni doubles accolades, car les balises et les macros du narrateur les utilisent.

| Zone | À quoi elle sert |
| --- | --- |
| **Checks** | Quand demander un test, et comment choisir la compétence et la difficulté. |
| **Keeping the sheets** | Comment les fiches changent en cours de jeu. |
| **Rules reference** (référence des règles) | Les règles maison et tout ce que le narrateur doit toujours avoir sous les yeux. |
| **World (Game Mode)** | Lue une fois, quand une partie de Game Mode est créée avec l'ensemble de règles, pour que son monde convienne aux règles. |

## Guides associés

- [Game Mode : combats avec un ensemble de règles](fighting-on-a-ruleset.md)
- [Game Mode : dés et tests de compétence](dice-and-skill-checks.md)
- [Game Mode : l'équipe et les PNJ](party-and-npcs.md)
- [Couleurs des personnages et Caractéristiques de Roleplay : fiches d'ensembles de règles](../characters/colors-and-stats.md#ruleset-sheets)
- [Écrire des ensembles de règles Game Mode](../extending/writing-rulesets.md)
