# Combat des ensembles de règles

Utilise cette page pour décider comment ton ensemble de règles intervient dans un combat : le bloc `battle` permet au combat de Marinara d'utiliser les valeurs de la fiche de personnage, et le bloc `combat` résout l'intégralité du combat selon les règles propres à l'ensemble, avec son bestiaire, son plateau, ses réactions et ses confrontations. Elle s'adresse aux auteurs d'ensembles de règles. Avant de commencer, lis [Écrire des ensembles de règles Game mode](writing-rulesets.md).

Si ton ensemble de règles a besoin de quelque chose qu'Engine ne sait pas encore faire, [ouvre une issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) sur le dépôt de Marinara Engine et indique ce dont tes règles ont besoin.

Sections de cette page :

- [Batailles : prêter la fiche au combat de Marinara](#battles-lending-the-sheet-to-marinaras-combat)
  - [Ce qu'une bataille lit dans la fiche et y réécrit](#what-a-battle-reads-from-the-sheet-and-writes-back)
  - [Comment une entrée devient une compétence](#how-an-entry-becomes-a-skill)
- [Combat : une lutte résolue par tes propres règles](#combat-a-fight-your-own-rules-resolve)
  - [Ce que le combat fait de ton bloc sur le serveur](#what-a-fight-does-with-your-block-on-the-server)
  - [À l'écran](#on-screen)
- [Toutes les clés](#every-key)
  - [Actions et états](#actions-and-conditions)
  - [Dégâts et nombres qu'un état modifie](#damage-and-numbers-a-condition-changes)
  - [Niveaux qui comptent comme des états](#levels-that-count-as-conditions)
  - [Confrontations, agonie, dégâts et menace](#contests-dying-damage-and-threat)
  - [Clés expliquées ailleurs](#keys-explained-elsewhere)
- [Attaques et dégâts](#attacks-and-damage)
  - [Ce qu'un combat lit dans `mechanics`](#what-a-fight-reads-from-mechanics)
- [Comment les jets sont résolus](#how-rolls-are-resolved)
  - [Quatre degrés de réussite](#four-degrees-of-success)
  - [Un combat lancé en réserves : `dice-pool`](#a-fight-thrown-in-pools-dice-pool)
  - [Un combat lancé avec des dés à symboles : `symbol-pool`](#a-fight-thrown-in-symbol-dice-symbol-pool)
- [Sauvegardes, états et agonie](#saves-conditions-and-dying)
  - [Sauvegardes contre des états, des dégâts ou la magie](#saves-against-conditions-damage-or-magic)
  - [États avec une valeur](#conditions-with-a-value)
  - [L'agonie comme un seul compteur](#dying-as-one-counter)
- [Tours, actions et confrontations](#turns-actions-and-contests)
  - [Attaques suivantes et actions qui coûtent plus cher](#later-attacks-and-actions-that-cost-more)
  - [Confrontations : agripper, pousser, se libérer](#contests-grabbing-shoving-breaking-free)
- [Créatures et adversaires](#creatures-and-opponents)
  - [Créatures : un bestiaire lu par le combat](#creatures-a-bestiary-a-fight-reads)
- [Positions : un combat sur un plateau](#positions-a-fight-on-a-board)
  - [Déplacement et marche qui coûte une action](#movement-and-walking-that-costs-an-action)
  - [Autres façons de se déplacer et vol](#other-ways-of-moving-and-flying)
  - [Allonge, portée et zones](#reach-range-and-areas)
  - [Ligne de vue, abri et hauteur](#line-of-sight-cover-and-height)
  - [Frappes sur quelqu'un qui s'éloigne](#strikes-at-somebody-walking-away)
  - [Ce qu'un adversaire fait du plateau](#what-an-opponent-does-with-a-board)
- [Fenêtres : maintenir le combat ouvert](#windows-holding-the-fight-open)
  - [Indiquer le moment qu'une entrée attend](#saying-which-moment-an-entry-waits-for)
  - [Répondre à un sort ou seulement à certains coups](#answering-one-spell-or-only-some-blows)
  - [Chutes, alliés, cibles et débuts de tour](#falls-allies-targets-and-turn-starts)
- [Pas encore](#not-yet)

<a id="battles-lending-the-sheet-to-marinaras-combat"></a>

## Batailles : prêter la fiche au combat de Marinara

Par défaut, une bataille ne lit pas la fiche de personnage. Elle crée les combattants comme auparavant, et le combat ne change pas les points de vie sur la fiche d'un personnage.

Le bloc facultatif `battle` change cela. Le combat lit les nombres dans la fiche et y réécrit son résultat. **Il ne fait pas suivre tes règles au combat.** Marinara effectue toujours les calculs des dés et décide qui touche qui et pour combien de dégâts. La santé est donc transférée comme proportion du maximum, pas comme ton nombre : un personnage à la moitié de sa santé sur la fiche commence le combat avec la moitié de la barre de santé créée pour lui par Marinara. Une réserve de 9 points sur ta fiche n'est jamais utilisée directement dans un combat où un coup inflige 12 dégâts.

```json
"battle": {
  "health": { "pool": "grit" },
  "energy": { "pool": "luck" },
  "skills": [{ "list": "knacks" }]
}
```

- `health` : obligatoire. Réserve vivante représentant les points de vie en combat. Elle doit appartenir à `sheet.live.pools`, pas être une liste dont les lignes sont des réserves. Une piste de santé s'écrit `{ "track": "harm" }`, comme dans le bloc `combat`.
- `energy` : facultatif. Réserve dépensable par la bataille, qui devient la barre MP. Elle doit différer de `health` : le combat ne peut pas dépenser des points de vie pour payer des compétences.
- `slots` : facultatif. Réserves dépensées une unité à la fois, chacune avec `level` de 1 à 9 : `[{ "pool": "slots_1", "level": 1 }]`. Chaque niveau et chaque réserve ne sont utilisés qu'une fois.
- `skills` : facultatif, jusqu'à huit. Listes dont les lignes deviennent des compétences de combat. Seules comptent les lignes issues de tes catalogues et dont l'entrée de catalogue contient un bloc `mechanics`, car une ligne saisie à la main ne fournit aucun nombre utilisable par le combat. `onlyWhen` nomme une colonne booléenne qui doit être active, comme un sort préparé. `alwaysWhen` nomme une colonne et une valeur qui laissent passer malgré tout, comme un sort sans préparation. `alwaysWhen` est une exception à `onlyWhen` et est donc refusé si `onlyWhen` est absent.

<a id="what-a-battle-reads-from-the-sheet-and-writes-back"></a>

<a id="what-is-carried-in-and-what-is-carried-out"></a>
### Ce qu'une bataille lit dans la fiche et y réécrit

**À l'entrée**, pour chaque membre dont la partie possède la fiche : la proportion de la réserve de santé par rapport à son maximum fixe le remplissage initial de la barre de santé du combattant ; l'énergie devient MP ; chaque réserve d'emplacements devient ceux de ce niveau ; les lignes marquées deviennent des compétences. Santé maximale, attaque, défense, vitesse et niveau restent les nombres de Marinara. Une réserve de santé à zéro fait commencer à terre ; au-dessus de zéro, le personnage commence toujours avec au moins un point, pour qu'une petite proportion ne le fasse pas tomber par arrondi.

**À la sortie**, quand le combat est terminé : la proportion finale de la barre est convertie à l'échelle de la réserve, et la différence avec le début est appliquée en dégâts ou soins. Énergie et emplacements sont des comptes, pas des proportions ; ils reviennent tels quels. Tout suit les règles des boutons de la fiche ; un changement refusé est ignoré et signalé, pas forcé. Un combat sans changement de santé n'en écrit aucun, pour que la conversion entre les deux échelles ne puisse pas modifier la fiche à elle seule.

**Dans aucun sens** : jets d'attaque, sauvegardes, concentration et effets d'un coût supérieur. Le bloc `mechanics` peut les déclarer pour un système de combat qui les lit. Un bloc `battle` ne les applique pas et ton ensemble de règles ne doit pas prétendre le contraire.

Une bataille abandonnée ne réécrit rien. Si tu supprimes le message de départ ou si elle ne finit jamais, la fiche ne change pas.

<a id="how-an-entry-becomes-a-skill"></a>

### Comment une entrée devient une compétence

Le bloc `mechanics` d'une entrée de catalogue est lu ainsi :

- `kind` devient le type de compétence. Les entrées `utility` et `rider` et celles marquées `reaction` sont omises, car le combat de Marinara ne les prend pas en charge.
- `amount` fixe la puissance comme multiplicateur de l'attaque du combattant, pas comme nombre de dégâts. Des dés plus grands ne donnent jamais une compétence plus faible ; le multiplicateur reste dans la plage des compétences générées.
- `range` et `area.size` sont divisés par `units.distance.perCell` du catalogue pour obtenir des cases, sans jamais arrondir à zéro. Une explosion prend son rayon, un cône ou une `box` la moitié de sa taille, et une ligne ou une `wall` une case. Un `attack` ou un `debuff` avec une zone cible tous les ennemis couverts, un `heal` ou un `buff` avec une zone garde une seule cible, et `friendlyFire` est respecté.
- `damageType` devient l'élément. `targets` n'est pas transféré : Marinara décide des cibles des soins, améliorations et attaques selon le type de compétence.
- Un `cost` d'énergie devient un coût MP ; plusieurs sont additionnés. Un `cost` d'exactement un emplacement en consomme un de ce niveau. Marinara facture une quantité d'énergie ou un emplacement, jamais les deux : il omet deux emplacements, des emplacements de deux niveaux ou un emplacement plus énergie. Les entrées qui coûtent des points d'une autre réserve, comme la santé ou une ressource de classe, sont aussi omises : sinon, Engine laisserait le personnage les utiliser gratuitement.
- `buff` et `debuff` deviennent les effets propres à Marinara. Les autres effets décrits dans le texte, comme retirer un état de la fiche, ne sont pas appliquées. Omets `mechanics` si l'effet n'a de sens qu'en dehors d'une bataille.

`coverage.combat` reste distinct et garde son sens : active-le seulement si les batailles suivent les règles de ton système.

<a id="combat-a-fight-your-own-rules-resolve"></a>

## Combat : une lutte résolue par tes propres règles

Avec le bloc `battle` ci-dessus, le combat utilise les nombres de la fiche, mais Marinara effectue toujours les calculs. Le bloc facultatif `combat` définit comment tes règles RÉSOLVENT le combat. Il définit les paramètres d'un type de combat fourni par Engine, comme `resolution` définit les paramètres d'un type de test ; tu choisis tous les noms qu'il contient. Il en existe trois : `attack-vs-defense`, où les dés sont additionnés et comparés à un nombre, `dice-pool`, où un combat lance les réserves propres à ton ensemble `dice-pool` et compte les réussites (voir Un combat lancé en réserves, ci-dessous), et `symbol-pool`, où un combat lance les dés narratifs propres à ton ensemble `symbol-pool` et dépense les symboles restants (voir Un combat lancé avec des dés à symboles, ci-dessous).

**Une partie dont l'ensemble déclare `combat` résout les combats selon ton bloc.** Les nombres des membres de l'équipe viennent de leurs fiches, les adversaires de ton bestiaire ou échelle de menace, et chaque tour est résolu par tes dés. Toute dépense ou perte est écrite dans la fiche immédiatement : fermer l'onglet au milieu ne perd rien. L'écran de bataille utilise tes noms : le menu liste tes attaques et capacités, et l'écran affiche tes budgets, tes états et un journal des calculs réels. Les fonctions pas encore prises en charge sont listées sous Pas encore.

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "grit" },
  "defense": { "derived": "guard" },
  "initiative": { "dice": { "count": 2, "sides": 6 }, "modifier": { "abilityMod": "wits" } },
  "attackRoll": { "dice": { "count": 2, "sides": 6 } },
  "economy": { "budgets": [{ "id": "act", "label": "Action", "per": "turn", "count": 1 }] },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act" }],
  "standard": ["dodge", "help"],
  "conditions": [
    { "condition": "shaken", "effects": ["own-attacks-disadvantage", "ends-on-damage"] },
    { "condition": "pinned", "effects": ["cannot-act", "speed-zero"] }
  ]
}
```

C'est une copie abrégée du bloc Ember Roads : la version complète dans [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) contient aussi `distance`, le mouvement, l'allonge, un état `wounded`, des niveaux, des tests, des confrontations et une échelle de menace. La copie de test 5e du moteur utilise les mêmes clés pour d20 :

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "hp" },
  "defense": { "field": "ac" },
  "initiative": { "dice": { "count": 1, "sides": 20 }, "modifier": { "derived": "initiative" } },
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "advantage": true,
    "naturals": { "max": "critical", "min": "miss" },
    "critical": "double-dice"
  },
  "economy": {
    "budgets": [
      { "id": "action", "label": "Action", "per": "turn", "count": 1 },
      { "id": "bonus", "label": "Bonus action", "per": "turn", "count": 1 },
      { "id": "reaction", "label": "Reaction", "per": "turn", "count": 1 }
    ],
    "movement": { "field": "speed" }
  },
  "abilities": [
    {
      "list": "spells",
      "onlyWhen": "prepared",
      "alwaysWhen": { "column": "level", "equals": 0 },
      "budget": "action",
      "toHit": { "derived": "spell_attack" },
      "saveDifficulty": { "derived": "spell_save_dc" }
    }
  ],
  "concentration": { "text": "concentration", "save": "con_save", "floor": 10, "fromDamage": 0.5 }
}
```

<a id="what-a-fight-does-with-your-block-on-the-server"></a>

### Ce que le combat fait de ton bloc sur le serveur

Une partie dont l'ensemble de règles déclare `combat` obtient un combat résolu par celui-ci, dans la même bataille sauvegardée qu'Engine a toujours utilisée :

- **Qui participe au combat.** Le Game Master indique qui combat ; Engine lit les nombres de chaque membre du groupe dans sa propre fiche. Un membre sans fiche pour ton ensemble de règles est refusé par son nom plutôt que de recevoir des nombres que tu n'as pas écrits.
- **D'où viennent les nombres d'un adversaire**, dans cet ordre : la créature nommée par le Game Master dans ton bestiaire ; puis celle dont le libellé correspond au nom de l'adversaire ; puis un bloc de statistiques proposé pour ce combat par le Game Master, ajusté à ton échelle de menace ; enfin, une créature simple construite avec les nombres du palier. Chaque solution de repli et chaque ajustement est consigné en mots simples pour que le combat puisse expliquer son intervention. Sans entrée de bestiaire, proposition ni échelle de menace, Engine refuse le combat au lieu d'inventer un adversaire.
- **Tes fiches font foi.** Santé, réserves, états, concentration et compteurs de ta règle d'agonie sont écrits selon les propres règles de la fiche après chaque action acceptée ; un rechargement en plein combat montre donc exactement l'état actuel, sans bilan final distinct qui pourrait contredire la fiche.
- **Le menu définit ce qui est autorisé.** Chaque combattant, joueur ou adversaire, choisit un identifiant dans le même menu produit par ton bloc. Un adversaire joué par Engine y choisit avec les tactiques d'Engine ; un adversaire joué par le Game Master est invité à choisir un identifiant dans ce même menu, voit tes nombres et n'apprend jamais ce que feront les dés.
- **Tes dés.** Chaque combat enregistre sa propre graine aléatoire et sa position dans la séquence ; chargé depuis le disque, il reprend donc avec les mêmes jets de dés qu'il aurait obtenus.

<a id="on-screen"></a>

### À l'écran

Le combat s'affiche sur l'écran de bataille avec tes noms. Le menu contient tes attaques, tes capacités, tes confrontations et les actions standard que tu as listées, chacune indiquant ce qu'elle dépense dans tes budgets et réserves. L'ordre des tours, le round, chaque état nommé avec ses rounds restants, les points temporaires, la concentration et les deux compteurs de ta règle d'agonie sont affichés. Une règle d'agonie avec `kind: "value"` s'affiche comme un seul compteur dessiné en pips, avec meurtri et condamné à côté lorsqu'ils dépassent 0. Le journal dit chaque test : "Mira's recovery check: 15 against 12, success. Dying 2 to 1." Le résumé du combat pour le Game Master donne l'agonie, meurtri et condamné en chiffres. Le journal imprime le calcul réel dans tes termes : "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit." Chaque action acceptée est écrite sur la fiche au moment où elle se produit ; un rechargement en plein combat est donc exact, et après le combat, le Game Master reçoit l'instruction de ne pas changer ces nombres à nouveau.

Un combat avec positions s'affiche sur un plateau plutôt que dans la vue des portraits. Voir Positions pour savoir comment le joueur utilise le plateau. Chaque distance, sur le plateau, dans le menu et dans le journal, est exprimée dans TON unité : "Juno moves to 4, 6 for 6 paces and has 2 paces left."

<a id="every-key"></a>

## Toutes les clés

Voici toutes les clés du bloc `combat`, avec ce qu'elles acceptent et ce qu'elles font.

- `kind` : `"attack-vs-defense"` (un camp lance les dés contre la défense de l'autre ; toucher inflige des dégâts), `"dice-pool"` (voir Un combat lancé en réserves) ou `"symbol-pool"` (voir Un combat lancé avec des dés à symboles). Chaque clé ci-dessous a le même sens pour les trois types, et chaque type lit les nombres à sa façon.
- `health` : obligatoire. Ce que les dégâts du combat réduisent : `{ "pool": "grit" }`, une réserve qui diminue et dont le tampon temporaire absorbe les dégâts d'abord s'il existe ; ou `{ "track": "harm" }`, une piste de blessures MARQUÉE. Une piste de blessures exige `damageKinds` à côté. Ou `{ "track": "wounds" }`, qui nomme une piste ordinaire (sans `levels` ni `boxes`) qui SE REMPLIT de son `min` à son `max` (Capability API 1.383) : les dégâts ajoutent des points, les soins les retirent, et une piste à son `max` est hors de combat, comme une réserve à zéro. C'est le cas des blessures de Genesys, avec le seuil de blessures comme `max` ; un système où l'on ne tombe qu'AU-DELÀ du seuil donne à `max` un point de plus. Une piste de santé ordinaire commence à son `default` (pas à un `startFrom`), ne peut pas commencer à son `max` et n'accepte pas de `damageKinds`. Un `max` calculé par la fiche est propre à chaque personnage, comme le maximum d'une réserve. Aucune piste n'accorde de points temporaires.
- `defense` : obligatoire, référence de valeur. Un champ saisi par le joueur ou une valeur dérivée calculée.
- `initiative` : obligatoire. Dés lancés une fois au début et référence facultative de modificateur. Une égalité favorise le plus grand modificateur, puis l'ordre de création du combat. `"each": "round"` relance l'initiative de tout le monde au début de chaque nouveau round, avec le modificateur tel qu'il est alors (un modificateur qui lit une piste de blessures diminue donc lorsque le personnage est blessé), et le round commence par celui qui est premier dans le nouvel ordre. Capability API 1.47. Un combat `dice-pool` peut plutôt la lancer comme une réserve : `pool` (une référence de valeur) indique combien de dés, et leurs réussites plus `plus` donnent le nombre, sans `dice` ni `modifier` à côté. `resource`, qui exige `pool`, conserve ce nombre et laisse les attaques le déplacer (voir "Une initiative que les attaques déplacent", ci-dessous). Capability API 1.48.
- `attackRoll` : obligatoire sous `attack-vs-defense`, et refusé sous `dice-pool` et `symbol-pool`, qui lancent les réserves de ton bloc `resolution`. Définit les dés, si l'on lance deux fois pour en garder un (`advantage`), les faces extrêmes d'un seul dé (`naturals.max` : `critical`, `hit` ou `none` ; `naturals.min` : `miss` ou `none`) et l'effet d'un critique (`critical` : `double-dice` relance les dés de dégâts ; `max-dice` ajoute une fois leurs faces maximales ; `double-total` inflige deux fois le total obtenu ; `none` donne un coup au but ordinaire ; voir [Quatre degrés de réussite](#four-degrees-of-success)). Les faces spéciales exigent un seul dé, comme les tests. Les sauvegardes du combat utilisent les mêmes dés. `criticalFrom` élargit la face critique : une valeur lue sur la fiche de l'attaquant qui est la plus petite face naturelle comptant comme critique, comme `{ "field": "critical_from" }` pour un Champion de 5e dont la fiche indique 19. Elle est plafonnée à la face la plus haute du dé, une valeur inférieure à 2 signifie aucune plage (la face la plus haute seulement, comme pour un personnage dont le champ reste à 0), et elle exige un seul dé avec `naturals.max` réglé sur `critical`. Capability API 1.81. `outcomes: "resolution"` fait lire à tes attaques et à tes sauvegardes tes bandes de résultat (voir [Quatre degrés de réussite](#four-degrees-of-success)). `multipleAttack` (Capability API 1.856) applique une pénalité à chaque attaque après la première d'un tour : `steps` liste les pénalités, de -100 à 0, jusqu'à six, et la dernière se répète. `[-5, -10]` ne pénalise pas la première attaque, donne -5 à la deuxième et -10 à la troisième et à toutes les suivantes. `lighter` contient les échelons des attaques marquées `lighter`, et son `column` facultatif nomme une colonne booléenne qui marque les lignes de tes listes `attacks`. Un combat en réserves de dés ou de symboles refuse `multipleAttack`, car la pénalité ne fonctionne que sur un jet dont les dés sont additionnés. Voir [Attaques suivantes et actions qui coûtent plus cher](#later-attacks-and-actions-that-cost-more).
- `economy` : obligatoire. `budgets` liste ce qu'un tour permet de dépenser : identifiant, libellé, `per` (`turn` remplit au début du tour du porteur ; `round`, au début d'un round) et `count`. Le PREMIER budget est le principal, dépensé par les actions standard. `movement` est une référence facultative de distance parcourue par tour, dans ton unité. Les combats sur plateau la lisent ; voir Positions. `movementCosts` (Capability API 1.864) fait que marcher coûte un budget, voir **Marcher en dépensant une action** sous [Positions](#positions-a-fight-on-a-board).
- `attacks` : facultatif. Listes de fiche dont les lignes sont des armes. `name` est la colonne de nom ; `damage.dice`, celle des dés ; `toHit.ability`, `toHit.proficiency`, `toHit.bonus`, `damage.ability`, `damage.bonus` et `damage.type` nomment des colonnes de la même liste. Une colonne `ability` est un `enum` contenant un identifiant d'attribut ; un autre contenu n'ajoute rien. `proficiency` est `boolean` : l'activer ajoute la maîtrise. Sans dés lisibles, la ligne n'est pas une attaque ; une corde dans la même liste n'est qu'une corde. `toHit.skill` nomme une colonne `enum` contenant l'un de tes identifiants de compétence : la ligne ajoute ce qu'ajoute un test de cette compétence, avec l'`ability` propre à la ligne à la place de celui de la compétence si elle en nomme un, exactement comme le `with=` d'un test l'échange (Capability API 1.47). `abilityChoices` associe une valeur de la colonne d'attribut de la ligne à deux de tes identifiants d'attributs ou plus (Capability API 1.793) : une ligne qui la lit attaque avec l'attribut qui ajoute le plus pour toucher et inflige ses dégâts avec ce même attribut. Cela correspond à la propriété Finesse du SRD 5.1, écrite `{ "finesse": ["str", "dex"] }` avec `finesse` parmi les valeurs de la colonne. La valeur est refusée si elle est elle-même un attribut, si elle nomme un attribut absent de ta fiche ou si aucune colonne d'attribut ne la propose. `toHit.sheetBonus` (Capability API 1.800) ajoute au jet pour toucher un nombre lu sur la fiche : `value` est une référence de valeur quelconque, et `when: { "column": ..., "equals": ... }` limite cet ajout aux lignes dont la colonne contient cette valeur. Archery du SRD 5.1, "+2 aux jets d'attaque que tu effectues avec des armes à distance", lit le `listSum` d'une colonne de capacités sur les lignes dont `reach` vaut 0 ; une dague lancée ne reçoit donc rien. `strikes` est une référence de valeur facultative qui indique combien d'attaques UNE dépense du budget de cette liste achète. Choisir une ligne sans attaques disponibles dépense le budget et met les restantes en réserve. Tant qu'il en reste, toutes les lignes déclarant `strikes` sont gratuites : changer d'arme, de cible ou marcher entre les attaques découle du menu. `strikesCappedBy` nomme une colonne booléenne limitant SA ligne à une seule attaque, quel que soit le nombre acheté : cela sert aux armes tirant une fois par tour, comme la propriété Loading du SRD 5.1. Cela n'a aucun sens, et est refusé, pour une liste qui achète déjà une attaque par dépense. Les attaques disponibles appartiennent au COMBATTANT, pas à une liste : deux listes déclarant `strikes` partagent le même nombre, quelle que soit la ligne utilisée. Elles sont effacées à la fin du tour qui les a achetées. Une liste sans `strikes` donne une attaque par dépense, comme avant cette clé.

  ```json
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "strikes": { "field": "attacks_per_action" },
    "damage": { "dice": { "column": "damage" } }
  }
  ```

<a id="actions-and-conditions"></a>

### Actions et états

- `abilities` : facultatif. Listes dont les lignes marquées par catalogue sont des capacités, filtrées comme `battle.skills` avec `onlyWhen` et `alwaysWhen`. Leurs effets sont le `mechanics` de l'entrée ; le bloc fixe le `budget` par défaut, le `toHit` ajouté si elle lance pour toucher et la `saveDifficulty` des sauvegardes. Une entrée demandant une sauvegarde, propre ou terminant un état appliqué, est refusée si sa liste n'a pas `saveDifficulty` : une sauvegarde sans difficulté réussirait toujours. Avec Capability API 1.108, `byColumn: { "column": "class", "values": { "cleric": { "toHit": { "derived": "spell_attack_cleric" }, "saveDifficulty": { "derived": "spell_dc_cleric" } }, "wizard": { "toHit": { "derived": "spell_attack_wizard" }, "saveDifficulty": { "derived": "spell_dc_wizard" } } }` choisit les références selon la classe d'une ligne. Un clerc 3 / magicien 2 peut dériver l'attaque du clerc de la maîtrise plus la Sagesse et son DD de 8 plus cette attaque, et ceux du magicien de l'Intelligence. La colonne doit exister dans la liste de la source, et `values` contient de 1 à 20 entrées. Chaque entrée peut remplacer l'une ou l'autre référence ; une référence omise, une valeur de colonne absente ou une valeur non listée garde la référence propre de la source. Le combat, le résumé de ligne de la fiche et le résumé du Game Master lisent les mêmes nombres par ligne. `stamp` et `byColumn` exigent tous deux schemaVersion 2 et capabilityApi 1.108 ou plus récent. `actions` (Capability API 1.856) s'écrit `{ "column": "beats" }` : combien de son budget coûte une utilisation d'une ligne, lu dans une colonne numérique de la même liste. Seul un nombre entier de 1 à 10 compte. Une cellule vide, un 0 ou autre chose vaut 1. Le `mechanics.actions` propre à une entrée passe en premier. Voir [Attaques suivantes et actions qui coûtent plus cher](#later-attacks-and-actions-that-cost-more). `invented: false` (Capability API 1.874) : un adversaire que le Game Master invente ne reçoit rien de cette liste, boss ou non – par exemple les sorts d'un package 2e. La fiche d'une créature de bestiaire la reçoit toujours, tout comme celle du groupe. Seul `false` est accepté ; omets la clé pour que les adversaires inventés puissent avoir la liste.
- `standard` : facultatif, liste fermée `dash`, `disengage`, `disarm`, `dodge`, `help`, `hide`, `ready`, `search`. `dodge` (attaques reçues lancées deux fois en gardant la pire) et `help` (prochaine attaque de l'allié lancée deux fois en gardant la meilleure) sont toujours résolus. `dash` (un autre déplacement complet) et `disengage` (personne ne frappe pour ton éloignement ce tour) sont résolus sur plateau et seulement enregistrés sans lui. `hide` se contente de marquer son utilisateur comme caché, sauf si `combat.hiding` ajoute un jet (Capability API 1.287). `ready` se contente de marquer son utilisateur comme ayant préparé une action et ne conserve aucune action, sauf si `combat.readying` est défini (Capability API 1.288) ; [Ready](ruleset-mechanics.md) décrit les deux. `search` cherche quiconque est caché et exige `combat.hiding`, et `disarm` désarme un piège dont la zone le permet (voir [Zones par étapes, glyphes et pièges](ruleset-mechanics.md#zones-in-stages-glyphs-and-traps)).
- `standardCosts` : facultatif (Capability API 1.856). Ce qu'une action standard dépense du premier budget quand elle coûte plus d'une unité : `{ "ready": 2 }` fait coûter deux au fait de préparer. Chaque prix est un nombre entier de 1 à 10, et chaque action nommée doit figurer dans ta liste `standard`. Une action standard qu'une entrée accorde sur un autre budget coûte toujours une unité de ce budget.
- `standardEffects` : facultatif. Ajoute des effets à une action standard. Seuls `dodge` et `help` le prennent en charge actuellement. `{ "dodge": { "saves": ["dex_save"] } }` indique les sauvegardes lancées deux fois en gardant la meilleure tant qu'il dure. Nomme seulement des sauvegardes déclarées, et seulement si `standard` comprend `dodge`. Sans cela, esquiver rend plus difficile à toucher, sans autre effet. `{ "help": { "beside": true } }` (Capability API 1.771) ne propose l'action Help (aider) qu'à côté d'un adversaire, et l'aide ne compte que contre un adversaire qui se trouvait à côté de celui qui aide ; cela nécessite `help` dans ta liste `standard`.
- `conditions` : facultatif. Définit ce que chacun de TES identifiants d'états fait en combat. Le combat utilise les états de la fiche : un personnage empoisonné le reste après le combat. Liste fermée : `own-attacks-advantage`, `own-attacks-disadvantage`, `attacks-against-advantage`, `attacks-against-disadvantage`, `attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `cannot-act`, `cannot-react`, `speed-zero`, `half-move-to-stand`, `ends-on-damage`, `own-saves-advantage`, `own-saves-disadvantage`, `own-checks-advantage`, `own-checks-disadvantage`, `resist-all`, `cannot-target-source`, `cannot-target-source-side` (1.278), `cannot-approach-source`, `cannot-heal` (1.191), `cannot-heal-nonmagical` (1.261), `attacks-against-no-advantage` (1.417), `cannot-harm` (1.457) et `criticals-against-normal` (1.510). [Mécaniques des entrées des ensembles de règles](ruleset-mechanics.md) explique les cinq derniers. `failsSaves` nomme les sauvegardes échouées sans jet. Les six effets nécessitant distance ou déplacement (`attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `speed-zero`, `half-move-to-stand`, `cannot-approach-source`) n'agissent que sur plateau ; voir Positions. Un combattant avec `cannot-react` n'est jamais invité à frapper quelqu'un qui s'éloigne. Un état peut aussi avoir les clés suivantes :
  - `modifiers` : les nombres qu'il modifie tant qu'il dure. Voir Les nombres qu'un état modifie, ci-dessous.
  - `saves` : sauvegardes visées par les deux effets de sauvegarde et par tout modificateur de sauvegarde. Si tu l'omets, ils s'appliquent à toutes les sauvegardes. `saves` est refusé si l'état n'a ni effet ni modificateur de sauvegarde.
  - `skills` : compétences visées par les deux effets de test et par tout modificateur de test qui ne nomme pas ses propres `skills`. Si tu l'omets, ils s'appliquent à toutes les compétences. `skills` est refusé si l'état n'a ni effet ni modificateur de test. Les confrontations d'un combat lancent les tests propres au combat, pas des compétences : ce qui est restreint à des compétences n'en atteint donc jamais aucune, mais un test hors combat sur l'une de ces compétences le lit (voir [Les tests hors combat](ruleset-items.md#checks-outside-a-fight)). Capability API 1.53.
  - `whileSourceInSight` : ce qui compte seulement quand l'auteur de l'état est visible du porteur. `true` conditionne tout l'état ; une liste de ses effets conditionne seulement ceux-ci et laisse les autres, comme une peur empêchant de s'approcher même sans voir la source. Un effet absent de l'état est refusé. Sans plateau, aucune ligne de vue ne peut être rompue et tout compte pareillement.
  - `endsWhenSourceDown` : l'état disparaît dès que son auteur tombe.
  - Sens (Capability API 1.127) : le `lacks` d'un état nomme des sens que son porteur n'a pas, et le `mechanics.needs` d'une entrée de catalogue ou le `needs` d'une action de créature nomme des sens qu'une cible doit avoir pour que l'effet agisse sur elle. Pour le Deafened de 5e, écris `"lacks": ["hearing"]` ; pour Command, écris `"needs": ["hearing"]` dans ses mécaniques. Une cible assourdie est retirée du menu de cibles de Command. Un effet de zone ou à plusieurs cibles qui nécessite l'ouïe ignore entièrement cette cible : ni sauvegarde, ni dégâts, ni états. Une fois Deafened terminé, la cible redevient valide. Chaque liste a de un à quatre identifiants de sens uniques, dans les mots propres de l'ensemble ; le moteur ne connaît aucun nom de sens.
  - Utilisable seulement quand la fiche le permet (Capability API 1.166) : le `mechanics.usableWhen` d'une entrée de catalogue s'écrit `{ "value": <value reference>, "atLeast": n, "atMost": n }` (une borne ou les deux). En combat, l'entrée est proposée, pendant le tour de son porteur ou dans une fenêtre de réaction, seulement tant que la valeur lue sur la fiche, l'état vivant et les objets de son porteur reste dans les bornes ; elle est relue chaque fois que le menu est affiché. La Protection de 5e exige un bouclier en main : `"usableWhen": { "value": { "itemStat": { "from": "worn", "pick": "count", "category": "shield" } }, "atLeast": 1 }`. Le "no heavy armor" de Rage s'écrit de la même façon avec `"atMost": 0` sur le compte d'armures lourdes. Une créature écrite comme un bloc de statistiques n'a pas de fiche : cette limite ne s'applique donc pas à elle.
  - États appliqués seulement quand la fiche de celui qui les applique le permet (Capability API 1.167) : une entrée `applies` sur les mécaniques d'une entrée de catalogue ou l'utilisation d'un objet peut porter `"when"`, de même forme que `usableWhen`. Il est lu sur la fiche, l'état vivant et les objets de celui qui l'applique, au moment où l'état s'appliquerait, et une entrée hors de ses bornes est ignorée ; les autres s'appliquent quand même. La Rage de 5e applique `raging` et l'un de trois états de dégâts dans la limite de quatre entrées : `{ "condition": "raging_damage_2", "duration": { "rounds": 10 }, "when": { "value": { "derived": "barbarian_level" }, "atMost": 8 } }`, puis `raging_damage_3` avec `"atLeast": 9, "atMost": 15` et `raging_damage_4` avec `"atLeast": 16`. Quelqu'un qui applique sans fiche applique chaque entrée. Le bloc de statistiques d'une créature et le `onEnd` d'un état n'ont pas de fiche d'applicateur à lire : `when` y est donc refusé. Nécessite schemaVersion 2 et capabilityApi 1.167 ou plus récent.
  - Types de créatures et tests de cible (Capability API 1.168) : `combat.creatureTypes` liste ce qu'un combattant peut être, `{ "types": [{ "id": "dragon", "label": "Dragon" }, ...], "tags": [{ "id": "devil", "label": "devil" }], "field": "race", "default": "humanoid" }`. Une créature nomme son propre `type` et ses `tags` ; le type d'un personnage est la valeur du champ texte ou à choix `field` quand c'est l'un des types, sinon `default` (les personnages de 5e sont humanoïdes). Un test de cible s'écrit `{ "types": [...], "tags": [...] }` et réussit dès qu'une correspondance existe ; un combattant sans type ni tags ne correspond jamais. Il se place à trois endroits : le `targetIs` d'une clause de dégâts n'inflige cette clause qu'à une cible qui correspond (une tueuse de dragons : `"plus": [{ "dice": "3d6", "type": "slashing", "targetIs": { "types": ["dragon"] } }]`, l'eau bénite : `{ "dice": "2d6", "type": "radiant", "targetIs": { "types": ["fiend", "undead"] } }`) ; une entrée `applies` utilise `targetIs` pour n'appliquer cet état qu'à une cible qui correspond ; et `mechanics.targetTypes: { "is": test, "not": test }` dit qui peut être choisi ou pris tout court (Animal Friendship : `{ "is": { "types": ["beast"] } }` ; Sleep : `{ "not": { "types": ["undead"] } }`). Une zone n'affecte pas ceux que `targetTypes` exclut. Une prévision de dégâts ne compte une clause `targetIs` que contre une cible à laquelle elle s'applique ; la moyenne affichée sur la fiche la laisse de côté. Le panneau de bataille et le Game Master voient le type et les tags de chaque combattant. Nécessite schemaVersion 2 et capabilityApi 1.168 ou plus récent.
  - Fins d'état (Capability API 1.125) : Charm Person utilise `"endsWhen": ["harmed-by-source-side"]`. Des dégâts supérieurs à zéro venant de celui qui l'a appliqué ou de quiconque de son camp, ou le fait qu'ils visent son porteur avec une attaque, une sauvegarde ou un état nuisible, y mettent fin une fois l'action nuisible entièrement résolue, même si l'attaque rate ou que la sauvegarde réussit. `"saveWhenDamaged": true` répète une sauvegarde de tour sur des dégâts : chaque quantité de dégâts supérieure à zéro répète le `saveEnds` de l'action d'application à son DD enregistré ; une réussite y met fin. Sans sauvegarde ou DD enregistré, rien n'est lancé. Hypnotic Pattern utilise `"endsWhen": ["damaged"]` et `"shakeOff": { "budget": "action" }` : tout dégât supérieur à zéro y met fin immédiatement, ou un autre combattant du camp du porteur peut dépenser ce budget pendant son propre tour pour y mettre fin. `shakeOff.reach` est dans l'unité de distance de l'ensemble et vaut une case par défaut ; sans plateau, aucune distance n'est mesurée. L'économie doit déclarer son budget. `endsWhen` a d'une à six entrées uniques ; les autres sont `attacked` et `ally-harmed-in-sight` (Capability API 1.278), ainsi que `healed` et `healed-by-magic` (Capability API 1.684). Ces clés laissent inchangées les fins liées à la chute de l'auteur et à la concentration. Pour une sauvegarde uniquement sur des dégâts supérieurs à zéro, jamais au début ni à la fin d'un tour, utilise `saveEnds.at: "damaged"` (Capability API 1.129) : l'applies de Dominate Person s'écrit `{"condition":"dominated","duration":"until-save","saveEnds":{"save":"wis_save","at":"damaged"}}`, qui lance une fois par coup au DD enregistré de l'action d'application sans avoir besoin de `saveWhenDamaged`.
  - `value` (Capability API 1.860) : le nombre qu'un état porte, comme frightened 2. Il s'écrit `{ "max": 4, "decreases": { "at": "turn-end", "by": 1 } }`, et `decreases` est facultatif. Voir [États avec une valeur](#conditions-with-a-value).
  - Modifications de l'économie d'actions (Capability API 1.76), pour des effets comme Haste et Slow :
    - `budgets` : `[{ "budget": "haste", "flat": 1 }]` donne à son porteur autant d'unités en plus (ou en moins) d'un budget de tour à chaque tour, jamais en dessous de zéro. Seul un budget qui se remplit `per` tour peut être modifié ainsi. Un budget peut être déclaré avec `"count": 0` pour qu'il ne soit rempli que par un état, et l'écran ne l'affiche que tant que quelqu'un en a. Un adversaire inventé n'en dépense jamais.
    - `grants` : `{ "budget": "haste", "standard": ["dash", "disengage", "hide"], "attacks": true, "items": true }` indique sur quoi ce budget peut être dépensé : les actions standard nommées (tirées de la liste `standard` propre de l'ensemble, jamais sur le premier budget, où se trouve déjà chaque action standard), une attaque d'arme d'une seule frappe (quelles que soient les frappes qu'une action mettrait autrement en main ; pour une créature, une attaque de son bloc de statistiques contre une seule cible, jamais une attaque multiple), et l'utilisation d'un objet : `true` pour n'importe quel objet, ou `{ "tags": ["mundane"] }` pour seulement un objet portant l'un de ces tags d'objet (le Use an Object de 5e concerne un objet ordinaire, jamais l'activation d'un objet magique). Ils sont proposés une fois épuisé le budget qu'ils dépenseraient habituellement, et seulement pendant le propre tour du porteur : un octroi ne paie jamais une réaction.
    - `exclusive` : `["action", "bonus"]`, deux budgets dont un tour ne dépense qu'un seul : dépenser l'un vide l'autre.
    - `attacksPerTurn` : le nombre d'attaques (actions qui lancent pour toucher, chaque partie attaquante d'une séquence, et une confrontation qui remplace une frappe, comme une lutte) que son porteur fait pendant son propre tour, quoi qu'une action donnerait. Une réaction pendant le tour de quelqu'un d'autre n'est ni plafonnée ni comptée.
    - `onEnd` : `{ "applies": [{ "condition": "lethargic", "duration": { "rounds": 1 } }] }`, les états qu'il applique quand il prend fin pour de bon (il s'épuise, une sauvegarde ou des dégâts y mettent fin, la concentration est rompue), jamais quand il est appliqué de nouveau. Il dure quelques `rounds` (jamais `"until-save"` ni `"instant"`). Laissé en plein milieu du propre tour de son porteur, ses rounds commencent au tour suivant : un round correspond donc à tout le tour suivant.
  - Quand un combat prend fin, quelle que soit la façon, chaque état qu'il a appliqué avec un décompte, un `endsAfter` ou une concentration est retiré de la fiche sans déclencher `onEnd`, et la concentration prend fin. Un état sans décompte (l'état à terre causé par une chute) reste.

<a id="damage-and-numbers-a-condition-changes"></a>

### Dégâts et nombres qu'un état modifie

`own-saves-advantage` et son contraire lancent deux fois et gardent un jet, comme les attaques ; ils s'annulent. `own-checks-advantage` et son contraire font de même pour le camp du porteur dans une confrontation, là où un combat fait ses tests d'attribut, et pour ses tests hors combat. `resist-all` réduit de moitié tous les dégâts en plus des défenses propres à la cible et s'annule avec une vulnérabilité de la même manière. `cannot-target-source` interdit de viser l'auteur de l'état avec quoi que ce soit (`cannot-target-source-side`, 1.278 : ni quiconque de son camp, sauf si c'est celui du porteur). `cannot-approach-source` interdit de s'en rapprocher davantage que la case actuelle, chemin compris : contourner jusqu'à une case aussi éloignée reste permis ; passer près de lui puis ressortir de l'autre côté ne l'est pas.

```json
{ "condition": "restrained", "effects": ["own-saves-disadvantage"], "saves": ["dex_save"] }
```

**Dégâts qu'un état modifie (Capability API 1.133).** `damage` modifie ce que son porteur inflige ; `damage-taken` modifie ce que son porteur subit. Les deux acceptent `flat`, `dice` (et `minus`), ou `times: 0.5 | 2`. Les ajouts se produisent une fois par coup d'attaque réussi, même quand le coup a plusieurs clauses de dégâts ; les critiques doublent les dés ajoutés comme l'ensemble double ses autres dés. Les sauvegardes et les coups automatiques n'en reçoivent aucun, sauf si la modification définit `alsoUnrolled` (Capability API 1.471 ou plus récent). `times` multiplie l'ensemble du coup après les ajouts et avant la résistance, en arrondissant le total vers le bas une seule fois pour toutes ses clauses. Les quantités ajoutées affrontent la résistance selon leur propre `damageType`, ou selon le type du coup si `damageType` est omis. Les ajouts du même type rejoignent cette quantité avant la résistance.

`attacks` vaut `weapon`, `spell` ou `any` (par défaut). Les lignes de liste d'attaques et les attaques d'objets équipés sont des armes, tout comme les jets d'attaque à cible unique des blocs de statistiques ; les capacités de catalogue (incantation des créatures comprise) et les utilisations d'objets sont des attaques de sort ou autres. `blow: "melee" | "ranged"` suit 1.118 : une arme de lancer utilisée à portée d'allonge compte donc comme au corps à corps. `ability` nomme l'attribut choisi pour le jet d'attaque : l'attribut d'une ligne, ou le premier meilleur attribut proposé par un objet (finesse comprise). Une action de bloc de statistiques n'en a pas, sauf si elle nomme sa propre `ability` ; une action de bloc de statistiques sans attribut ne correspond donc jamais à une restriction d'attribut. `attacks`, `blow` et `ability` restreignent aussi une modification de `attacks`, et `blow` une modification de `defense` (voir [Modifications des jets d'attaque](ruleset-mechanics.md#changes-to-attack-rolls)). Les autres cibles de modificateur les refusent, et seules les deux cibles de dégâts acceptent `damageType`. `fromSource: true` sert à `damage-taken` : le coup doit venir de celui qui a appliqué l'état suivi. Il se place aussi sur une modification de `attacks-taken` avec un `mode` (Capability API 1.502). Un état non suivi, un niveau ou un objet n'a pas de source d'application et ne peut pas y correspondre.

En 5e, déclare ces identifiants d'états sur la fiche, puis place ces entrées dans `combat.conditions` :

```json
[
  {
    "condition": "divine_favor",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "dice": "1d4", "damageType": "radiant" }]
  },
  {
    "condition": "rage",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "blow": "melee", "ability": "str", "flat": 2 }]
  },
  {
    "condition": "enfeebled",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "ability": "str", "times": 0.5 }]
  },
  {
    "condition": "hunters_mark",
    "modifiers": [{ "to": "damage-taken", "attacks": "weapon", "fromSource": true, "dice": "1d6" }]
  }
]
```

Divine Favor et Rage s'appliquent à leur lanceur ; Ray of Enfeeblement et Hunter's Mark s'appliquent à leur cible. Hex utilise l'entrée `damage-taken` de la marque avec `attacks: "any"` et `damageType: "necrotic"`. Les niveaux et les effets `worn`, `carried` et `otherwise` d'exigence des objets partagent ces modificateurs. Le menu d'attaque ne compte que les ajouts et multiplicateurs propres au porteur. Il n'inclut jamais les dégâts qui dépendent d'une marque sur la cible. Les résumés de la fiche et du prompt décrivent les modificateurs de dégâts propres au porteur, et la vue de bataille décrit aussi ceux qu'il reçoit. Les packages qui utilisent l'une ou l'autre cible exigent schemaVersion 2 et capabilityApi 1.133 ou plus récent, y compris quand l'objet se trouve dans un fichier de catalogue séparé.

**Les nombres qu'un état modifie.** Chaque entrée de `modifiers` nomme ce qu'elle modifie, `to`, et de combien :
- `defense` : le nombre qu'une attaque contre le porteur doit atteindre. Un nombre fixe, ou `atLeast` pour un minimum (voir [Modifications des tests, de la défense et du couvert](ruleset-mechanics.md#changes-to-checks-defense-and-cover)).
- `attacks`, `saves`, `checks` : les jets d'attaque, sauvegardes et tests de confrontation du porteur. Un nombre fixe, ou des `dice` lancés à chaque jet (`"1d4"`) ; `minus: true` retire les dés au lieu de les ajouter.
- `speed` : la distance que parcourt le porteur, dans ton unité de distance (`flat`), ou `times` 0.5 ou 2 pour la moitié ou le double, appliqué après tous les changements fixes. Lu seulement sur un plateau, comme `speed-zero`.
- `health-max` : `times` 0.5 et rien d'autre réduit de moitié le maximum de santé du porteur, arrondi vers le bas et jamais en dessous de 1 (Capability API 1.115). Une piste de santé à cases n'a pas de maximum à réduire de moitié. La santé au-dessus du maximum réduit est perdue au début du combat, et les soins ne le dépassent jamais.
- `damage`, `damage-taken` : décrits plus haut.
- `attacks-taken`, `checks-taken`, `save-difficulty` : les attaques contre le porteur et les tests pour le trouver, tous deux avec un `mode` uniquement, et la difficulté des sauvegardes que le porteur impose, d'un nombre fixe. Voir [Mécaniques des entrées des ensembles de règles](ruleset-mechanics.md).

Un modificateur fixe peut aussi porter `kind`, et un état qui porte une `value` peut écrire `perValue` à la place de `flat` (y compris dans une entrée de `budgets`). Les deux relèvent de Capability API 1.860 : voir [États avec une valeur](#conditions-with-a-value).

Un modificateur de `checks` peut nommer ses propres `skills`, et un modificateur de `saves` ses propres `saves`, qui le restreignent à la place de ceux de l'état. L'un comme l'autre peut faire lancer deux fois avec `mode: "advantage"` ou `"disadvantage"`, compté avec les effets du même nom et s'annulant comme eux, avec ou sans nombre à côté ; un même état peut ainsi rendre Sneak plus difficile et Climb plus facile à la fois. Ces trois clés nécessitent Capability API 1.53. Une modification de `attacks` accepte aussi `mode` (Capability API 1.247).

```json
{ "condition": "muddy", "modifiers": [{ "to": "checks", "skills": ["sneak"], "mode": "disadvantage" }] }
```

Un nombre fixe porte son propre signe, et 0 est refusé. Chaque modificateur apparaît dans le journal à côté du jet qu'il a modifié, avec le nom de l'état ("12 + 5 + 3 (Blessed) = 20"), et les chances de toucher et de gagner affichées dans le menu en tiennent compte. Les états se cumulent entre eux ; le même état deux fois reste un seul état.

```json
"conditions": [
  { "condition": "blessed", "modifiers": [{ "to": "attacks", "dice": "1d4" }, { "to": "saves", "dice": "1d4" }] },
  { "condition": "shielded", "modifiers": [{ "to": "defense", "flat": 5 }] },
  { "condition": "slowed", "modifiers": [{ "to": "speed", "times": 0.5 }, { "to": "defense", "flat": -2 }] }
]
```

<a id="levels-that-count-as-conditions"></a>

### Niveaux qui comptent comme des états

- `levels` : facultatif. Des niveaux d'une piste vivante qui comptent comme des états tant que la piste est assez haute : c'est ainsi que s'exprime un état qui empire par degrés, comme l'épuisement. Chaque entrée nomme une `track` ordinaire (pas une piste de blessures), le niveau `at` auquel il commence et ce qu'il fait, avec les mêmes `effects`, `modifiers`, `failsSaves`, `saves` et `skills` qu'un état. Chaque niveau atteint par la piste compte : ils s'additionnent donc à mesure qu'elle monte. Un niveau n'a pas d'auteur et ne prend fin que lorsque la valeur de la piste qu'il lit redescend ; `half-move-to-stand`, `ends-on-damage`, `cannot-target-source`, `cannot-target-source-side` et `cannot-approach-source` y sont donc refusés. Seul un combattant doté d'une fiche a des pistes. Le journal nomme un niveau par sa piste et son nombre ("- 1 (Heat 3)").

  À la place de `track`, un niveau peut lire une valeur `derived` (Capability API 1.54), calculée avec l'état courant et les objets du personnage, pour que personne n'ait rien à cocher : Ember Roads ralentit quiconque transporte 10 d'encombrement ou plus.

  ```json
  {
    "derived": "bulk_carried",
    "at": 10,
    "modifiers": [
      { "to": "speed", "flat": -2 },
      { "to": "checks", "skills": ["sneak"], "flat": -1 }
    ]
  }
  ```

  Un seuil qui diffère d'un personnage à l'autre ("plus de cinq fois la Force") est une valeur dérivée qui le soustrait : `scale` par -1 donne la part à retirer, et une `sum` des deux est ce que lit le niveau.

  ```json
  "levels": [
    { "track": "exhaustion", "at": 1, "effects": ["own-checks-disadvantage"] },
    { "track": "exhaustion", "at": 2, "modifiers": [{ "to": "speed", "times": 0.5 }] },
    { "track": "exhaustion", "at": 3, "effects": ["own-attacks-disadvantage", "own-saves-disadvantage"] },
    { "track": "exhaustion", "at": 4, "modifiers": [{ "to": "health-max", "times": 0.5 }] },
    { "track": "exhaustion", "at": 5, "effects": ["speed-zero"] },
    { "track": "exhaustion", "at": 6, "defeats": true }
  ]
  ```

  `"defeats": true` met le porteur hors du combat pour de bon dès le début, avant que quiconque ne bouge (Capability API 1.115). Engine applique `defeats` et la santé perdue par un maximum réduit de moitié une seule fois, au début du combat. Tous les autres niveaux sont vérifiés chaque fois que le nombre qu'ils modifient est lu.

  Les adversaires portent aussi des pistes (Capability API 1.115). Un adversaire sans fiche commence aux `tracks` qu'on lui donne, par tes identifiants de pistes : une créature que propose le Game Master peut les nommer (`"tracks": { "exhaustion": 2 }`), tout comme un adversaire du bestiaire placé dans un combat. Les `conditionImmunities` d'une créature peuvent nommer une piste que lit un niveau ; aucun des niveaux de cette piste ne la touche alors, avec ou sans fiche : les morts-vivants et les créatures artificielles de 5e, immunisés contre l'épuisement.

  Les modificateurs, les niveaux et les effets de test nécessitent Capability API 1.45.

<a id="contests-dying-damage-and-threat"></a>

### Confrontations, agonie, dégâts et menace

- `checks` et `contests` : facultatifs. Ce que lit une confrontation, et les confrontations que n'importe qui peut engager en combat : agripper, pousser, se libérer. Voir Confrontations, ci-dessous. Capability API 1.43.
- `concentration` : facultatif. Champ vivant `text` enregistrant l'effet maintenu, `save` imposée par les dégâts, `floor` minimal de difficulté et `fromDamage`, part des dégâts subis qui fixe la difficulté si elle dépasse `floor`. Commencer une autre capacité concentrée termine la première ; rater la sauvegarde la termine et retire les états qu'elle maintenait.
- `dying` : facultatif, avec `kind: "saves"` ou `kind: "value"`. Avec `"saves"`, deux pistes comptant les jets (le nombre nécessaire est leur maximum), `dice`, `succeedAt`, effets des faces extrêmes (`naturals.max` : `revive-1` ou `success` ; `naturals.min` : `one-failure` ou `two-failures`), coût des dégâts à terre (`damageWhileDown`, `criticalWhileDown`) et `condition` du personnage à terre. Sans bloc, zéro santé met à terre et les soins le ramènent.
  Avec `kind: "value"`, la règle est à la place un seul compteur qui monte et descend ; voir L'agonie comme un seul compteur, plus bas. Capability API 1.875.
- `damageTypes` : facultatif. Types du système, comparés sans tenir compte de la casse.
- `damageKinds` : obligatoire si `health` nomme une piste de blessures, refusé pour une réserve ou une piste simple : seule une marque conserve un type (voir [Pistes de blessures](ruleset-sheets.md#wound-tracks-health-that-is-a-track-not-a-number)). Définit les `kinds` marqués par un coup et le nombre de cases. `default` reçoit tout ce qui n'est pas associé, y compris les dégâts sans type ; `byType` associe `damageTypes` aux types de marques sans distinguer la casse : `"Fire"` et `"fire"` sont la même clé et les déclarer ensemble est refusé. `marks` n'a pas de valeur par défaut car ses deux réponses s'opposent : `"per-point"` compte les niveaux de santé selon les dégâts, donc trois dégâts marquent trois cases et les réduire est utile ; `"per-blow"` marque une case si le coup touche, quelle que soit sa force. Un coup à plusieurs clauses marque encore une seule case en prenant le type le plus grave passé. Indique le choix de ton système : `{ "default": "bashing", "byType": { "fire": "aggravated" }, "marks": "per-point" }`.
- `pool` : obligatoire sous `dice-pool`, refusé sous les deux autres types. Voir Un combat lancé en réserves.
- `spendLimits` : facultatif. Combien d'une réserve vivante un combattant peut dépenser par `turn` ou par `round` en combat, quel que soit son type : `[{ "pool": "blood", "max": { "derived": "blood_per_turn" }, "per": "turn" }]`. `max` est lu une fois au début du combat. Un coût qui dépasse ce qui reste de la limite n'est pas abordable et sort donc du menu, quel que soit le contenu de la réserve. Une limite par tour repart au début du propre tour de son porteur, une limite par round au début d'un round. Un adversaire écrit en nombres simples ne paie rien sur une fiche, une limite ne le contraint donc jamais ; un adversaire écrit sous forme de fiche paie avec ses propres réserves et est soumis à la limite comme n'importe qui. Capability API 1.47.
- `threat` : facultatif, nécessaire à un bestiaire. `tiers` est l'échelle d'adversaires : identifiant, libellé, plage `health`, `defense`, `toHit`, plage `damagePerRound` et `saveDifficulty`. Chaque créature nomme un palier ; un adversaire non écrit est ramené à celui demandé par le GM, sans sortir de l'échelle. `damagePerRound` décrit ce qu'il inflige à UNE cible par round, séquence complète comprise. Un palier peut porter `worth`, la valeur qu'une créature de ce palier représente dans un budget de rencontre (les points d'expérience de 5e selon le facteur de puissance), et `threat` peut porter `budget`, ce qu'un combat peut contenir pour l'équipe qui l'affronte (Capability API 1.803) :
  - `level` : les champs numériques dont la somme est le niveau d'un membre (5e : un par classe).
  - `steps` : les étapes de difficulté, de la plus basse à la plus haute, chacune sous la forme `{ "id", "label" }`.
  - `byLevel` : `[{ "level": 5, "worth": [500, 750, 1100] }]`, une valeur par étape pour un membre de ce niveau ou plus, les niveaux étant croissants.
  - `crowd` : facultatif, `[{ "from": 2, "times": 1.5 }]`, le multiplicateur de la valeur des adversaires dès qu'ils sont aussi nombreux ; `smallParty` et `largeParty` font lire la ligne au-dessus pour une équipe dont l'effectif est inférieur au premier seuil et la ligne au-dessous pour une équipe dont l'effectif est supérieur au second (les multiplicateurs de 5e 2014). Omet cette clé pour le budget du SRD 5.2, qui additionne les valeurs telles quelles.
  - `forGame` : facultatif, l'étape à laquelle se joue chaque difficulté de jeu (`casual`, `normal`, `hard`, `brutal`). Sans cette clé, elles prennent les étapes dans l'ordre, et toute difficulté qui dépasse la dernière se joue à cette dernière étape.
  - `floor` : facultatif, de 0,1 à 1 (Capability API 1.879), la part minimale du budget que doit représenter la valeur d'un combat. Si un combat inventé vaut moins, Engine augmente ses adversaires inventés d'un palier à la fois, en commençant par les plus bas, jusqu'à ce que le combat atteigne cette part ou qu'aucune augmentation ne tienne dans le budget. Les créatures du bestiaire ne sont jamais augmentées.

  Le GM reçoit la valeur de chaque palier et le budget de l'équipe avant d'écrire un combat. Un combat qu'il invente et dont la valeur dépasse ce budget est abaissé : l'adversaire inventé de plus grande valeur descend d'un palier, puis l'opération se répète jusqu'à respecter le budget ; un combat comprenant un boss peut atteindre l'étape supérieure. Une créature de bestiaire et une créature qui revient d'un combat précédent sont comptées telles quelles, et le combat d'une histoire reste tel que son auteur l'a écrit. Les ajustements du combat indiquent ce qui a été abaissé.

<a id="keys-explained-elsewhere"></a>

### Clés expliquées ailleurs

Clés expliquées plus bas dans cette page : `symbols` (Un combat lancé avec des dés à symboles), `damage` (Dés de dégâts minimum), `daze` (Un coup qui étourdit), `creatureTypes` et `sizes` (Créatures), `styles`, `distance`, `ranged`, `cover`, `elevation` et `opportunity` (Positions), et `signatureAtTurnStart` (Fenêtres). `hiding` et `readying` sont décrits sous `standard` ci-dessus.

Clés expliquées dans d'autres pages :

- `roundSeconds` : combien de secondes de temps de jeu dure un round, de 1 à 3 600 (5e : 6). Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `display` : comment l'écran de combat affiche ton système : un nom court pour la colonne de défense, le masquage de cette colonne et les réserves de la fiche affichées sous un tour. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `offHand` : le budget qui paie une deuxième attaque avec une arme dans l'autre main, et si ses dégâts conservent un attribut positif. Sans cette clé, il n'y a pas d'attaques avec l'autre main. Voir [Objets des ensembles de règles](ruleset-items.md).
- `sheetHides` : les colonnes de listes de fiche dont les mots ajoutent des résistances, des vulnérabilités, des immunités ou des immunités aux états. Voir [Objets des ensembles de règles](ruleset-items.md).
- `poses` : les états vivants qui font dessiner leur porteur en train de se faufiler, et les capacités qui se lancent en priant. Lu uniquement par les illustrations et les marques du combat. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `mounts` : monter une créature consentante du même camp. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `underwater` : combattre sous l'eau et retenir son souffle. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `jumping` : les sauts en longueur et en hauteur. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `languages` : les lignes de listes de fiche qui nomment les langues d'un personnage. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `senses` : les sens qui fonctionnent là où les yeux ne suffisent pas, comme la vision dans le noir, la vision aveugle et la vision véritable, jusqu'à 12. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `sight` : l'effet sur les attaques du fait de ne pas être vu, le sens qui correspond à la vue et le fonctionnement de l'obscurité et de la lumière dans un combat. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `components` : ce que l'utilisation de quelque chose peut exiger, comme les composantes verbales, somatiques et matérielles de 5e, jusqu'à 8. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `casting` : combien de sorts un tour peut contenir, comme la règle de 5e sur les sorts lancés avec une action bonus. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `behavior` : comment chaque combattant joué par le moteur mène un combat (tempérament, rôle, cibles et plus), sauf si son type de créature ou son bloc de statistiques indique autre chose. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `minds` : le degré de réflexion qu'un combattant joué par le moteur consacre au combat, lu depuis l'une de ses valeurs de caractéristique selon cinq paliers au plus. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).
- `morale` : quand un combattant joué par le moteur perd courage, et s'il fuit ou se rend. Voir [Mécaniques des entrées d'un ensemble de règles](ruleset-mechanics.md).

<a id="attacks-and-damage"></a>

## Attaques et dégâts

Voici comment une attaque, un sort ou une utilisation choisie dans le menu devient un jet et une quantité.

<a id="what-a-fight-reads-from-mechanics"></a>

### Ce qu'un combat lit dans `mechanics`

`kind` détermine si `amount` représente des dégâts ou des soins ; toute entrée marquée `reaction` reste hors du menu, tout comme une entrée `utility`, sauf si elle modifie ce que le tour lui-même peut contenir (voir ci-dessous). `attackRoll` effectue un jet contre la défense de la cible avec le `toHit` de la liste ; `autoHit` saute entièrement cette étape. `save` lance la sauvegarde de la cible contre la `saveDifficulty` de la liste, et `onSuccess` détermine si une réussite subit la moitié ou rien. `targetCount` indique combien de cibles elle peut viser. Une capacité sans jet d'attaque (une zone contre laquelle chacun effectue une sauvegarde, quelque chose qui touche automatiquement) lance ses dés UNE FOIS pour toutes les cibles ; une capacité qui lance pour toucher chaque cible relance ses dés à chaque coup au but. `applies` impose des états à ce qu'elle affecte, chacun avec une `duration` de `instant` ou `until-dispelled` (sans durée propre : il reste jusqu'à ce que quelque chose le retire), `until-save` (qui exige `saveEnds` à côté), `this-action` (terminé une fois achevée l'action à laquelle il répond) ou `{ "rounds": n }`, et éventuellement un `saveEnds` qui nomme la sauvegarde et indique si elle se répète à `turn-end` ou `turn-start` (ou à `damaged`, `action`, `source-turn-start` ou `days` ; voir [Ce qui met fin aux états](ruleset-mechanics.md#what-ends-them)). Les rounds se décomptent sur les propres tours du porteur, à la fin de chacun ; `{ "rounds": 1, "at": "turn-start" }` les décompte au début de chacun, ce qui permet de dire "jusqu'au début de ton prochain tour". `"of": "source"` (Capability API 1.119) compte plutôt les tours de celui qui l'a appliqué, à partir de son prochain tour, ce qui permet de dire "jusqu'à la fin de ton prochain tour" à propos de quelqu'un d'autre. Le `{ "duration": { "rounds": 1, "of": "source" }, "endsAfter": "attacked" }` de Guiding Bolt donne l'avantage au prochain jet d'attaque contre sa cible avant la fin du prochain tour du lanceur. Si la source quitte le combat, les rounds se décomptent sur les propres tours du porteur. Le `delays` d'un état de combat (Capability API 1.120) peut retarder ce qu'utilise son porteur. Quand il utilise une action de l'un de ses `catalogs`, payée avec son `budget`, Engine lance un dé à `chance.sides` faces. Sur `chance.atLeast` ou plus, l'action est retardée. Au début du prochain tour du porteur, l'action est achevée en utilisant le budget de ce tour et se résout normalement, réactions comprises. Si le porteur ne peut pas agir ou n'a plus de ce budget, l'action est perdue. Le coût initial reste dépensé dans les deux cas. Le Slow de 5e s'écrit `"delays": { "catalogs": ["spells"], "budget": "action", "chance": { "sides": 20, "atLeast": 11 } }`. `endsAfter` retire l'état après le premier `own-attack` (le prochain jet d'attaque du porteur), `own-hit` (sa prochaine attaque d'arme qui touche, Capability API 1.503), `attacked` (le prochain jet d'attaque fait contre le porteur), `attacked-by-source` (le prochain fait par celui qui a appliqué l'état, Capability API 1.502) ou `own-save` (la prochaine sauvegarde du porteur), même s'il reste des rounds ; `{ "duration": { "rounds": 1 }, "endsAfter": "own-attack" }` signifie donc "sur sa prochaine attaque avant la fin de son prochain tour". Un état qui dure le temps d'une attaque dure toute cette attaque, dégâts compris, et si le même coup applique une nouvelle copie de l'état, cette copie reste. Les deux nécessitent Capability API 1.45. `temporary` accorde des points temporaires à la réserve de santé, qui ne se cumulent jamais : la plus grande protection reste. `scales` augmente la quantité du nombre de DÉS supplémentaires que sa table donne pour la valeur lue. `cost` se paie par la commande `use` de la fiche elle-même, et `budget` remplace la partie de l'économie dépensée.

`plus` contient jusqu'à trois quantités SUPPLÉMENTAIRES sur le même coup, à côté de `amount`, chacune avec son propre jet et son propre type ("and 2d6 fire"). Une clause est `{ "dice": "2d6", "flat": 1, "type": "fire" }` et peut porter sa propre `save`, `{ "save": "con_save", "difficulty": 13, "onSuccess": "none" | "half" }`, que lance la CIBLE indépendamment de ce que l'action lui demandait déjà : `none` supprime toute cette clause en cas de réussite, `half` en laisse la moitié, et le reste du coup demeure intact dans les deux cas. Sans `difficulty`, elle reprend le nombre utilisé par la sauvegarde de l'action, puis la `saveDifficulty` de la liste. Un critique double les dés de chaque clause selon la même règle que ceux de la première quantité ; une clause sans `type` reprend le type de dégâts du coup, et le coup entier reste UN test de concentration, avec les dégâts additionnés, et un test de chute. Une clause nécessite un `amount` à accompagner, et un `heal` n'en porte aucune.

```json
{
  "kind": "attack",
  "attackRoll": true,
  "amount": { "dice": "1d8" },
  "damageType": "piercing",
  "plus": [{ "dice": "2d6", "type": "fire" }]
}
```

Trois clés indiquent ce qu'une entrée fait à l'économie du tour lui-même, et une entrée `utility` qui en déclare une est proposée au lieu d'être écartée :

- `free` : elle ne coûte aucun budget. Elle paie toujours le `cost` indiqué et ne peut pas aussi nommer un `budget`.
- `gives` : `[{ "budget": "action", "count": 1 }]`, jusqu'à quatre. L'utiliser ajoute immédiatement à ces budgets, avec un plafond égal à ce qu'un tour contient plus le don, pour que rien ne puisse être mis de côté pour un tour ultérieur.
- `standard` : `{ "actions": ["dash", "disengage", "hide"], "budget": "bonus" }`. Son détenteur peut effectuer ces actions standard avec CE budget. Elles sont proposées à côté des actions ordinaires sous la forme `standard:<id>@<budget>`, et l'entrée elle-même reste hors du menu lorsqu'elle n'est que cette permission, car une permission n'est pas quelque chose que l'on exécute.

Deux clés de plus disent ce que coûte une attaque ou une utilisation (Capability API 1.856). Elles se placent sur toute entrée prise dans le menu et sur l'`use` d'un objet :

- `actions` : un nombre entier de 1 à 10, combien de son budget coûte une utilisation. Une unité quand la clé est omise. Le prix entier sort d'un seul budget : celui de l'entrée (son `budget`, ou celui de sa liste), ou un budget qu'un `grants` d'état lui offre. Les actions supplémentaires qu'un état ajoute au budget propre de l'entrée comptent pour le prix. Un budget accordé est séparé et n'est jamais ajouté à celui de l'entrée, donc deux unités laissées sur l'un et une sur l'autre ne paient pas une utilisation qui en coûte trois. Une utilisation n'est proposée que tant qu'un budget contient le prix entier. Elle ne peut pas s'écrire à côté de `free`, sur une entrée qui ne donne que la permission d'une action `standard` ou `hiding`, car personne n'utilise une telle entrée, ni à côté d'un `rescue` qui ne nomme aucun `budget`, car aucun budget ne le paierait. Le nombre propre à l'entrée passe avant la colonne `actions` de la liste.
- `lighter: true` : une attaque faite avec cette entrée prend les échelons `lighter` de `combat.attackRoll.multipleAttack` à la place des échelons habituels. Elle est refusée si ces échelons ne sont pas écrits. L'`attack` d'un objet prend la même clé.

Voir [Attaques suivantes et actions qui coûtent plus cher](#later-attacks-and-actions-that-cost-more).

Une entrée de `kind: "rider"` est PASSIVE. Personne ne l'utilise et elle n'apparaît jamais au menu. Elle ajoute automatiquement une clause de dégâts au premier coup au but admissible de chaque période. L'entrée a une clé `rider` et rien d'autre que le joueur puisse utiliser :

```json
{
  "kind": "rider",
  "rider": {
    "on": "hit",
    "sources": ["attacks"],
    "requires": { "column": "finesse" },
    "when": ["advantage", "ally-adjacent-no-disadvantage"],
    "oncePer": "turn",
    "amount": { "dice": "1d6" }
  },
  "scales": {
    "from": { "field": "level" },
    "table": [
      [1, 0],
      [3, 1]
    ]
  }
}
```

`sources` nomme les listes d'attaques auxquelles l'effet supplémentaire s'applique, et `requires` une colonne de leurs lignes dont la valeur doit être vraie. Cela permet de limiter cet effet à certaines armes sans qu'Engine ait besoin de savoir ce qu'est une arme. N'indiquer ni l'un ni l'autre signifie n'importe quel coup au but de son détenteur. Une arme tenue depuis le sac n'est pas une ligne ; `weapons` (Capability API 1.70) nomme donc aussi les tags d'objet sur lesquels il se déclenche : `"weapons": { "tags": ["finesse", "ranged"] }` se déclenche sur un coup au but avec une arme tenue portant l'un ou l'autre tag, frappe de la main secondaire comprise. Ne nommer que `weapons` ne se déclenche sur aucune ligne, et ne nommer que des lignes ne se déclenche sur aucune arme tenue. `when` accepte N'IMPORTE LAQUELLE des options : `advantage` signifie que le jet d'attaque final avait l'avantage, et `ally-adjacent` désigne un allié de l'attaquant debout et capable d'agir, à une case de la cible sur un plateau et n'importe où sans plateau. `ally-adjacent-no-disadvantage` (Capability API 1.126) exige aussi que le jet final ne soit pas avec désavantage une fois avantage et désavantage annulés ; l'exemple ci-dessus l'utilise pour Sneak Attack. `target-hurt` (Capability API 1.393) est une cible en dessous de sa santé maximale, et `target-surprised` et `target-not-yet-acted` (Capability API 1.544) sont une cible surprise et une cible qui n'a pas encore eu de tour. `oncePer` vaut `turn` (renouvelé au début de chaque tour, de sorte qu'un coup porté pendant qu'un autre agit peut encore en bénéficier), `round` ou `own-turn` (seulement au propre tour de son porteur, Capability API 1.393). `amount` augmente avec le `scales` de l'entrée, et `type` est le type de dégâts, celui du coup par défaut.

<a id="how-rolls-are-resolved"></a>

## Comment les jets sont résolus

Ces sections expliquent comment lire un jet par degrés de réussite, par nombre de réussites ou par symboles.

<a id="four-degrees-of-success"></a>

### Quatre degrés de réussite

Certains systèmes lisent une attaque ou une sauvegarde comme l'un de quatre résultats : une réussite critique, une réussite, un échec ou un échec critique. Règle `attackRoll.outcomes` sur `"resolution"` et le combat lit les bandes que tu as déclarées dans `resolution.outcomes` à la place d'un simple coup au but ou raté. Déclarer les bandes ne suffit pas en soi : sans ce réglage, un combat lance et compare comme il l'a toujours fait. Nécessite Capability API 1.855.

Ce réglage a cinq exigences, et l'ensemble de règles est refusé sans elles :

- `resolution.kind` vaut `"dice-sum"`, car seul un jet additionné a une marge au-dessus d'une défense ou d'une difficulté.
- `resolution.outcomes` est déclaré et lu `by: "margin"`, l'écart entre le jet et la défense ou la difficulté.
- `attackRoll.dice` est un seul dé.
- `attackRoll.naturals` vaut `none` pour `max` comme pour `min`. Laisse plutôt les bandes se déplacer sur une face naturelle, avec `resolution.outcomes.naturals: "shift"`.
- Il n'y a pas de `criticalFrom`.

Chaque bande se lit par ses indicateurs, pas par son nom :

| Bande | Une attaque est | Une sauvegarde basique subit |
| --- | --- | --- |
| Critique et réussite | un coup critique | aucun dégât |
| Réussite | un coup au but | la moitié, arrondie à l'inférieur |
| Échec | un raté | la totalité |
| Critique et échec | un raté | le double |

Un combat doté d'une sauvegarde utilise le même dé que l'attaque (`attackRoll.dice`), donc les mêmes bandes lisent aussi les sauvegardes. Le résultat d'une sauvegarde suit sa bande, donc toute règle qui demande si une sauvegarde a réussi voit la réponse de la bande. Une Legendary Resistance transforme un échec en réussite ordinaire, donc une sauvegarde basique subit la moitié. Evasion ne subit rien sur une réussite et la moitié sur un échec. Le `failedBy` d'une sauvegarde lit toujours l'écart numérique, pas la bande : un 20 naturel qui fait passer un échec dans une bande de réussite ne change donc pas l'écart numérique entre le jet et la difficulté. Les modificateurs de dégâts venus d'états s'appliquent après le résultat de base, comme après `half`.

`onSuccess: "basic"` est une autre valeur d'une sauvegarde. Elle se place à côté de `none`, `half` et `negates` sur le `save` d'une action ou d'une entrée, et à côté de `none` et `half` sur la sauvegarde propre à une clause `plus`. Elle est refusée sauf si `attackRoll.outcomes` vaut `"resolution"`.

`critical: "double-total"` inflige deux fois le total obtenu, dés et dégâts fixes compris, pour le premier montant et pour chaque clause `plus`. Il double le total mis à l'échelle, là où `double-dice` ne relance que les dés et laisse la partie fixe telle quelle. Les modificateurs de dégâts de l'attaquant doublent avec lui, en plus comme en moins, mais les réductions de dégâts de la cible non. Une clause qui n'existe que sur un critique n'est pas doublée une seconde fois. Il fonctionne avec ou sans le réglage `outcomes`.

Un événement d'attaque nomme la bande du résultat final, et le journal du combat affiche cette bande au lieu de "hit", "miss" ou "critical". Quand un effet change le résultat après le jet, comme l'Adamantine qui transforme un coup critique en coup au but, l'événement nomme la bande de l'ensemble de règles correspondant au nouveau résultat, ou aucune bande si aucune ne lui correspond. L'`outcome` de l'événement reste `hit`, `miss` ou `critical`.

Un événement de sauvegarde nomme la bande correspondant à son jet. Quand une Legendary Resistance transforme une sauvegarde ratée en réussite, l'événement de sauvegarde garde la bande obtenue au jet, et une ligne Legendary Resistance le suit dans le journal.

Les confrontations lisent les mêmes bandes. Une confrontation avec `defenderDc`, `onCriticalWin` ou `onCriticalLoss` lit sa marge au-dessus de ce nombre avec ces bandes : une réussite critique peut faire plus qu'une réussite, et un échec critique peut appliquer un état à celui qui agit. Voir [Jet contre le DC propre à la cible](#rolled-against-the-targets-own-dc).

Voici les degrés de réussite de 2e Remaster, où un 20 naturel ou un 1 naturel déplace le résultat d'une bande :

```json
"resolution": {
  "kind": "dice-sum",
  "dice": { "count": 1, "sides": 20 },
  "outcomes": {
    "by": "margin",
    "naturals": "shift",
    "tiers": [
      { "id": "critical_success", "label": "Critical success", "atLeast": 10, "success": true, "critical": true },
      { "id": "success", "label": "Success", "atLeast": 0, "success": true },
      { "id": "failure", "label": "Failure", "atLeast": -9 },
      { "id": "critical_failure", "label": "Critical failure", "critical": true }
    ]
  }
},
"combat": {
  "kind": "attack-vs-defense",
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "naturals": { "max": "none", "min": "none" },
    "critical": "double-total",
    "outcomes": "resolution"
  }
}
```

Une sauvegarde écrite `{ "save": "reflex", "difficulty": 20, "onSuccess": "basic" }` ne subit alors rien sur une réussite critique, la moitié sur une réussite, la totalité sur un échec et le double sur un échec critique. Ce qu'une bande applique à la cible, comme un état à une valeur sur un échec et à une valeur plus haute sur un échec critique, s'écrit avec `on` (voir [États avec une valeur](#conditions-with-a-value)).

<a id="a-fight-thrown-in-pools-dice-pool"></a>

### Un combat lancé en réserves : `dice-pool`

Un ensemble `dice-pool` compte des réussites au lieu d'additionner les dés, et ses combats le peuvent aussi. `"kind": "dice-pool"` exige que `resolution.kind` vaille `"dice-pool"`, et il lit la fiche comme le font déjà tes tests de réserve : **chaque nombre qu'un jet ajoute est un nombre de dés, et chaque nombre qu'il doit atteindre est un nombre de réussites.** Tu utilises les mêmes clés que dans les autres combats :

- Un nombre pour toucher (celui d'une ligne d'attaque, le `toHit` d'une liste de capacités, celui de l'action d'une créature) est la réserve que lance une attaque. Le dé, la cible qu'un dé doit atteindre, et les faces qui doublent, explosent, annulent ou provoquent une maladresse sont ceux de ta `resolution`. La piste de blessures nommée par ton `resolution.penaltyFrom` retire sa pénalité de la réserve, comme pour un test.
- `defense` est le nombre de réussites dont une attaque a besoin, jamais moins d'une. Le modificateur d'un état à `defense`, et la couverture (`cover.bonus`, ou `cover.threeQuarters`), s'y ajoutent.
- Chaque réussite au-delà de celles nécessaires ajoute un dé de dégâts. Une maladresse rate toujours. Il n'y a pas de coups critiques : un coup puissant reçoit à la place des dés de dégâts supplémentaires.
- Le nombre d'une sauvegarde est sa réserve, et sa difficulté le nombre de réussites nécessaires. Une confrontation lance le test de chaque camp comme une réserve, et le camp qui obtient le plus de réussites gagne.
- Le modificateur d'un état aux attaques, sauvegardes ou tests est un nombre de dés ajoutés ou retirés ; c'est donc un nombre `flat` : un modificateur lancé (`dice`) est refusé.
- Les dégâts sont lancés avec le dé de ton ensemble de règles : les `dice` d'une quantité (celle d'une créature ou d'une entrée) indiquent le nombre de dés et doivent utiliser ce dé, et sa partie `flat` correspond à des réussites automatiques, jamais lancées. La colonne de dés de dégâts d'une ligne d'attaque est lue pour son nombre de dés, `damage.ability` ajoute la valeur de cet attribut en dés, et `damage.bonus` ajoute des réussites automatiques. `perCostStep` et `scales` ajoutent des dés, comme toujours. Les soins et les points temporaires sont des quantités fixes, additionnées comme avant.
- L'initiative est une somme (`initiative.dice` et `modifier`), ou une réserve si tu en demandes une (`initiative.pool`, ci-dessous), et une règle d'agonie garde ses propres dés.

Le bloc `pool` définit les autres jets d'un combat en réserves :

```json
"pool": {
  "advantage": true,
  "damageTarget": 6,
  "soak": { "roll": true, "byKind": { "knock": { "abilityMod": "sinew" } } }
}
```

- `advantage` : si un jet avec avantage ou désavantage est lancé deux fois. Avec avantage, le jet qui a le plus de réussites est conservé (une maladresse compte comme moins de réussites que tout jet sans maladresse). Sans cette clé, un combat lance une seule fois, même si un état accorde l'avantage.
- `damageTarget` : la cible par dé contre laquelle sont lancés les dés de dégâts et d'absorption. La cible par défaut de ta résolution si tu l'omets. Ces dés comptent une fois chaque face égale ou supérieure, et rien d'autre : aucune face n'y double, n'explose, n'annule ni ne provoque de maladresse.
- `soak` : ce qu'une cible retire des dégâts d'un coup, par type de blessure. `all` est une référence de valeur pour tous les types, et `byKind` en donne une par type de ta piste de santé, qui l'emporte sur `all` pour son type ; un type que ni l'un ni l'autre ne nomme n'est pas absorbé. Avec `"roll": true`, la cible lance ce nombre de dés contre la cible de dégâts et chaque réussite retire un point de dégâts. Avec `"roll": false`, le nombre est retiré des dés de dégâts avant leur lancer : il ne touche donc jamais les réussites automatiques, que l'absorption lancée retire comme les autres. Les dégâts ne descendent jamais sous 0, et la cible ne lance pas de jet d'absorption contre un coup qui n'a infligé aucun dégât. Une créature donne ses propres nombres sous la forme `soak: { "all": 1, "byKind": { "knock": 3 } }`, ce qui exige que le `soak` du bloc indique comment l'absorption se fait. La résistance, la vulnérabilité, l'immunité et `resist-all` s'appliquent après l'absorption, à ce qui reste.
- `hardness` : une référence de valeur pour la dureté d'un combattant, quand l'initiative est un nombre que les attaques déplacent. Voir [Armures et effets portés en combat](ruleset-items.md#armor-and-worn-effects-in-a-fight).

Engine lance les dégâts séparément pour chaque cible, car chacune a ses propres réussites supplémentaires et sa propre absorption. La seconde clause d'un coup, et un effet supplémentaire, forment chacun leur propre réserve de dégâts de leur propre type, sans dés supplémentaires du coup. Le menu prévoit une réserve exactement : la chance d'atteindre les réussites nécessaires, et les dégâts attendus après l'absorption de la première cible.

Gravewatch est écrit ainsi : ses gardiens lancent une valeur et un métier, absorbent les coups avec Sinew et pas du tout les déchirures, peuvent dépenser un point de Resolve par tour, et relancent l'initiative à chaque round.

**Déclarer dans l'ordre inverse n'est pas implémenté.** Certains systèmes font déclarer son action à chacun avant que quiconque n'agisse, du plus lent au plus rapide. Dans un combat où chaque combattant choisit une action quand vient son tour, déclarer en premier ne change rien de ce que lit une règle ; il n'existe donc pas de clé pour cela.

<a id="minimum-damage-dice"></a>

#### Dés de dégâts minimum

Un combat en réserves peut garantir un nombre minimum de dés de dégâts même contre une forte absorption, comme le fait **Overwhelming** dans Exalted :

```json
"damage": { "minimum": { "derived": "overwhelming" } }
```

C'est `combat.damage.minimum`, une référence de valeur lue sur la fiche actuelle de l'**attaquant**. Après que l'absorption statique a retiré des dés de la première réserve de dégâts d'un coup, la réserve est relevée à au moins ce nombre. Ce sont des dés entiers, arrondis vers le bas et bornés entre zéro et `resolution.pool.max`, pas des réussites automatiques : chaque dé restant peut échouer. L'absorption lancée retire toujours des réussites après le jet de dégâts ; elle ne réduit pas une réserve de dés, donc le minimum ne protège pas les réussites contre elle. La résistance et l'immunité s'appliquent toujours. Les coups qui dépensent de l'initiative ignorent le minimum, comme ils ignorent les dégâts d'arme et l'absorption ; les coups qui prennent de l'initiative l'utilisent.

Une arme peut remplacer le minimum commun avec `item.attack.damage.minimum`. Il accepte les mêmes références de valeur sur son porteur, ou `{ "stat": "overwhelming" }` pour l'une des statistiques numériques propres à l'objet. Un zéro déclaré remplace aussi le minimum commun. Cela diffère du `floor` d'arme existant, qui garantit une quantité de dégâts après absorption. Les clauses de dégâts supplémentaires et les effets supplémentaires ne reçoivent pas d'autre minimum. Le registre du combat et le journal affichent le minimum résolu à côté des dés. La clé de combat et la clé d'arme nécessitent toutes deux **Capability API 1.146** dans un package, y compris pour les armes dans des fichiers de catalogue externes.

<a id="a-hit-that-dazes"></a>

#### Un coup qui étourdit

```json
"daze": {
  "over": { "abilityScore": "stamina" },
  "measure": "damage",
  "condition": "dazed",
  "text": "The blow leaves them reeling until their next turn passes."
}
```

`combat.daze` est destiné aux combats en réserves. `over` lit la fiche actuelle de la **cible**, juste avant le coup. Un seul coup doit infliger **strictement plus** de dégâts que ce nombre, après absorption, sauvegardes et résistance. Ses clauses de dégâts comptent ensemble ; des coups séparés ne s'accumulent jamais pour étourdir. Sur une piste qui marque par coup, un coup qui inflige des dégâts compte comme un niveau. Un coup qui prend de l'initiative plutôt que de la santé ne peut pas étourdir. `measure` ne vaut pour l'instant que `"damage"`.

La cible saute exactement son prochain tour. D'autres coups étourdissants avant ce tour n'ajoutent pas de tours sautés. Le tour sauté fait quand même avancer les décomptes des états et le reste de la gestion des tours, y compris les changements de round et l'initiative relancée. Enregistrer puis recharger le combat conserve le saut en attente. `condition`, quand il est présent, nomme un état déclaré de la fiche. Le combat le marque jusqu'à ce que le tour sauté soit passé ou que le combat prenne fin. Un état déjà présent est laissé en place ; l'immunité contre l'état empêche la marque mais pas le saut. `text` est une narration facultative, pas un autre effet. Le journal et le contexte de combat du Game Master enregistrent le coup et le saut. La clé nécessite **Capability API 1.147**.

<a id="the-target-chooses-the-wound-kind"></a>

#### La cible détermine le type de blessure

Ajoute `remap` à l'association `combat.damageKinds` existante ; garde ses `default`, `byType` et `marks` :

```json
"damageKinds": {
  "default": "bashing",
  "byType": { "bullet": "lethal", "fire": "aggravated" },
  "marks": "per-point",
  "remap": [
    { "when": { "field": "vampire" }, "from": "lethal", "to": "bashing", "tags": ["firearm"] }
  ]
}
```

Un combat en réserves choisit d'abord le type de l'attaque avec son association ordinaire, puis lit le `when` de chaque remappage sur la **cible**. Un nombre non nul active la règle. `from` et `to` doivent tous deux être des types de la piste de blessures de santé. La première règle qui correspond l'emporte ; les remappages ne s'enchaînent pas. On peut en donner au plus 12. Avec `tags`, au moins un doit correspondre à l'attaque : une arme porte déjà `item.tags`, et les mécaniques de catalogue et les dégâts de créature portent déjà `qualities`. Ces noms viennent de `items.tags`. Sans `tags`, toute attaque de ce type peut correspondre. Aucun nouveau champ de tag d'attaque n'est nécessaire.

Le type obtenu décide à la fois de l'**absorption** et des marques de blessure. Ainsi, le coup létal d'une arme à feu peut devenir contondant contre un vampire et utiliser l'absorption contondante ; la même arme à feu contre quelqu'un d'autre, ou une lame contre ce vampire, garde son type ordinaire. Le _type_ de dégâts d'origine de l'attaque reste inchangé pour la résistance et l'immunité. Chaque clause de dégâts utilise son propre type et les tags de l'attaque. Le registre du combat et le journal montrent les types d'origine et remappés, et la prévision de dégâts lit la même règle. Une créature sans fiche peut correspondre à une valeur constante, mais n'a aucune valeur de fiche que ces règles puissent lire. Donne-lui une fiche de créature si un remappage nécessite de telles valeurs. Seule la nouvelle clé `remap` nécessite **Capability API 1.148** ; les associations de types de dégâts plus anciennes gardent leur compatibilité existante.

<a id="initiative-that-attacks-move"></a>

#### Une initiative que les attaques déplacent

Certains systèmes en réserves gardent l'initiative comme un nombre pendant tout le combat et laissent les attaques le modifier. Un type d'attaque prend de l'initiative à la cible, un autre dépense celle de l'attaquant pour infliger des dégâts, et un combattant dont l'initiative atteint un seuil fixé s'effondre. Un combat `dice-pool` peut utiliser ces règles (Capability API 1.48) :

```json
"initiative": {
  "pool": { "abilityMod": "nerve" },
  "plus": 3,
  "resource": {
    "base": 3,
    "styles": [
      { "id": "press", "label": "Press", "takes": { "gain": 1 } },
      { "id": "telling", "label": "Telling blow", "spends": { "onMiss": [[0, 1], [6, 2], [11, 3]] } }
    ],
    "crash": { "at": 0, "condition": "reeling", "bonus": 5, "recoverAfter": 3 }
  }
}
```

- **L'ouverture.** Chacun lance `pool` dés au début du combat, et les réussites plus `plus` forment son nombre d'initiative. `resource` exige donc `pool` : un jet d'initiative additionné ne définit que l'ordre des tours. L'`initiativeModifier` d'une créature est sa réserve, puisque tout nombre qu'ajoute un combat à réserve est en dés. Le nombre est conservé : il n'est jamais relancé (`each` est refusé à côté de `resource`), et au début de chaque round l'ordre est trié selon les nombres du moment.
- **Styles.** Chaque attaque (une ligne d'attaque, une capacité ou une entrée de catalogue qui lance pour toucher et inflige des dégâts, l'action d'une créature qui en inflige, et une action faite d'autres actions) est proposée une fois par style, et un joueur choisit le style avant la cible. Tu peux déclarer jusqu'à quatre styles. Chacun prend ou dépense de l'initiative, et au moins un doit en prendre. Un choix qui ne nomme aucun style se fait dans le premier ; un choix dans un style où l'attaque n'est pas proposée est refusé. Une attaque garde le style dans lequel elle a été faite jusqu'à sa fin, même quand une réaction change le nombre de l'attaquant avant qu'elle ne touche.
- **Un style qui prend.** Sur un coup au but, les dégâts sont lancés comme d'habitude (les dés supplémentaires du coup, les dés de l'arme, l'absorption par type, les réussites automatiques), et les dégâts sont retirés du nombre d'initiative de la cible plutôt que de sa santé. L'attaquant gagne le tout plus `gain`.
- **Un style qui dépense.** Proposé seulement tant que le nombre de l'attaquant est au-dessus de la ligne d'effondrement (0 si tu ne donnes pas de `crash`), et jamais pour une action faite d'autres actions, puisqu'un nombre se dépense sur un seul coup. Sur un coup au but, les dégâts sont le nombre de l'attaquant au moment de l'attaque, en dés contre la cible de dégâts, et rien d'autre : ni dés d'arme, ni dés supplémentaires du coup, ni réussites automatiques, ni absorption. Il marque la santé selon le type de blessure propre à l'attaque. Une fois l'attaque terminée, le nombre de l'attaquant revient à `base` s'il a touché au moins une cible. S'il a raté toutes les cibles, l'attaquant perd la quantité indiquée par `onMiss` pour son nombre au moment de l'attaque. `onMiss` est une table de paires `[at least, lose]` par seuils croissants ; rien n'est perdu sous le premier seuil.
- **L'effondrement.** Un combattant dont le nombre tombe à `crash.at` ou en dessous s'est effondré. Il reçoit la `condition` (l'un de tes états, facultatif), et celui qui a provoqué l'effondrement gagne `bonus`. Un échec qui fait s'effondrer son propre auteur ne donne de bonus à personne. Un combattant effondré ne peut pas utiliser un style qui dépense. L'effondrement prend fin, état compris, quand son nombre repasse au-dessus de `crash.at`, après `recoverAfter` de ses propres tours (son nombre revient à `base` au début de ce tour), et quand le combat se termine, quelle qu'en soit l'issue. Quelqu'un dont le jet d'ouverture est à `crash.at` ou en dessous commence le combat effondré. `base` doit être au-dessus de `crash.at`, sinon revenir à `base` le ferait s'effondrer à nouveau.

Le menu montre la prévision propre à chaque style : la chance de toucher, et ce que prendrait un style qui prend ou les dégâts que ferait un style qui dépense. Le panneau d'état montre le nombre de chacun, et le journal indique chaque changement et sa raison : "Ada gains 5 initiative for crashing Rats, now at 14." Quand Engine choisit, il regarde un tour à l'avance pour un coup qui prend de l'initiative : il compare prendre maintenant puis dépenser plus tard avec dépenser maintenant puis de nouveau depuis `base`.

<a id="a-fight-thrown-in-symbol-dice-symbol-pool"></a>

### Un combat lancé avec des dés à symboles : `symbol-pool`

Un ensemble `symbol-pool` lit des symboles plutôt que des nombres, et ses combats le peuvent aussi : le moteur mène donc tout le combat sans demander au Game Master l'effet d'un avantage. `"kind": "symbol-pool"` exige que `resolution.kind` vaille `"symbol-pool"`, et il lit la fiche comme le font déjà tes tests à symboles :

- Un nombre pour toucher représente les dés de l'attaquant. Sur une fiche, le nombre d'une ligne d'attaque combine son attribut et les rangs de sa compétence : le plus grand est le nombre de dés lancés et le plus petit le nombre de dés améliorés, comme `pool.build: "larger-upgraded"` construit un test. Une action de créature l'indique par `toHit` (ses dés) et `upgrades` (combien sont améliorés), ce qui exige une réserve qui possède un dé `upgrade` et n'est pas construite par `sum`.
- `defense` est le nombre de dés de difficulté lancés contre ceux de l'attaquant. La `defense` d'une créature est son propre nombre de ces dés. La couverture et le modificateur d'un état à `defense` ajoutent des dés de difficulté.
- Le modificateur d'un état aux attaques, sauvegardes ou tests, et la pénalité de blessures nommée par ton `penaltyFrom`, sont des dés de fortune quand ils aident et d'infortune quand ils gênent : ce sont donc des nombres `flat` ; un modificateur lancé (`dice`) est refusé. Un jet avec désavantage (dû à la longue portée ou à un état) ajoute un dé d'infortune, et un jet avec avantage ajoute un dé de fortune.
- Les réussites nettes (le nombre indiqué par ton `success.needed`) font toucher. Le nombre d'une sauvegarde est ses dés, et sa difficulté les dés qui s'y opposent ; une confrontation lance les dés de chaque camp et celui qui a le plus de réussites nettes gagne. L'initiative peut être lancée comme une réserve (`initiative.pool`) : ses réussites nettes donnent le nombre.
- Les dégâts s'additionnent comme dans un combat `attack-vs-defense`. Chaque réussite nette ajoute `damage.perSuccess` (un) à un coup, toutes les réussites (`"counts": "all"`) ou seulement celles au-delà du nombre nécessaire pour toucher (`"beyond"`), et l'absorption de la cible se retire du coup entier, sans jamais descendre sous zéro.
- Il n'y a pas de maladresses, et les jets de dégâts ne sont jamais doublés. Un critique ne se produit que lorsqu'une dépense en achète un.

Ce que font les symboles se trouve dans le bloc `symbols` :

```json
"symbols": {
  "damage": { "perSuccess": 1, "counts": "all" },
  "soak": { "all": { "derived": "soak" } },
  "spends": [
    { "id": "boost", "label": "Boost an ally", "by": "attacker", "symbol": "a", "cost": 1, "boost": { "dice": 1, "on": "attacker-ally" } },
    { "id": "crit", "label": "Critical", "by": "attacker", "symbol": "a", "cost": 2, "when": "hit", "critical": true, "condition": { "id": "injured", "on": "target", "rounds": 3 } },
    { "id": "triumph", "label": "Triumphant blow", "by": "attacker", "symbol": "t", "cost": 1, "when": "hit", "critical": true, "damage": 2 },
    { "id": "strain", "label": "Overextend", "by": "target", "symbol": "h", "cost": 2, "track": { "id": "strain", "by": 1, "on": "attacker" } },
    { "id": "setback", "label": "Opening", "by": "target", "symbol": "h", "cost": 1, "setback": { "dice": 1, "on": "attacker" } },
    { "id": "despair", "label": "Weapon slips", "by": "target", "symbol": "d", "cost": 1, "condition": { "id": "disarmed", "on": "attacker" } }
  ]
}
```

- `soak` : ce qu'une cible retire de chaque coup, lu sur sa fiche. `all` est une référence de valeur pour tout type de blessure, et `byKind` en donne une par type de ta piste de santé, qui l'emporte sur `all` pour son type. Une créature donne sa propre absorption avec `soak: { "all": 2 }`, ce qui exige que ce `soak` soit déclaré.
- `spends` : jusqu'à 16 effets qu'un symbole restant sur le jet d'une attaque permet d'acheter. `cost` exemplaires de `symbol` l'achètent une fois, et `max` (un) indique combien de fois un jet peut l'acheter ; une dépense qui donne un état (`condition`) ou un critique (`critical`) s'applique une seule fois, donc son `max` reste à un, et deux dépenses ne peuvent pas appliquer un même état (ou deux du même type `oneAtATime`) à une même cible sur le même jet. Une dépense n'est pas achetée si elle ne ferait rien : son état ne s'appliquerait pas (empêché, ou un état du même type déjà présent), ou sa piste n'a pas la place pour un pas entier dans cette direction (place qu'une dépense précédente du même jet a pu utiliser). `by` indique quel camp la choisit : l'attaquant dépense les symboles qui le favorisent (avantage, triomphe), la cible ceux qui la favorisent (menace, désespoir). Un seul camp dépense un symbole donné, et les réussites ne permettent jamais d'acheter une dépense, qui font déjà toucher et ajoutent aux dégâts.
- `when` : achetée seulement sur un coup au but (`hit`), seulement sur un raté (`miss`), ou dans les deux cas (`any`, par défaut). `damage` (les dégâts ajoutés au coup, avant absorption) et `critical` (le coup est critique, donc une clause qui indique `onCritical` s'applique et le journal le signale) exigent `"when": "hit"` et `"by": "attacker"`.
- Les effets d'une dépense, combinables : `condition` applique un de tes états à quelqu'un, pour `rounds` ou jusqu'à ce qu'un événement y mette fin ; `track` déplace une piste vivante ordinaire de `by` (tension, stress), jamais la piste de santé ; `boost` et `setback` ajoutent autant de dés au prochain jet effectué dans ce combat par celui qui les reçoit, et ce jet les consomme. `on` vaut `attacker`, `target`, `attacker-ally` ou `target-ally` ; un allié est le prochain de ce camp à jouer, et une dépense qui n'a aucun allié à désigner n'est pas achetée.
- `worth` : facultatif, la valeur en points de dégâts que l'IA attribue à la dépense. Sans cette clé, le moteur la calcule d'après les effets : les dégâts valent leurs points, un état vaut deux, un dé sur le prochain jet un peu plus d'un demi-point, un pas de piste un demi-point, contre l'autre camp, ou pour le camp de celui qui choisit si la dépense y réduit une piste ou ajoute des dés de fortune. Une dépense qui ne vaut rien pour celui qui la choisit n'est jamais achetée.

Le moteur achète, pour chaque camp, les dépenses qui valent le plus avec les symboles dont il dispose, pour les joueurs comme pour les adversaires, et les indique toutes dans le journal. Un joueur peut les choisir lui-même : avec "Choose my own symbol spends" coché sur l'écran de combat, un jet qui laisse quelque chose à acheter à un membre de l'équipe qu'il joue attend qu'il choisisse ses dépenses une par une, accepte le choix du moteur pour le reste, ou ne dépense plus rien. Son choix suit les mêmes règles que celui du moteur (coût, `max`, `when` et ce qui s'appliquerait), et le moteur continue de choisir pour tous les autres. L'ensemble de règles n'a rien à déclarer pour cela. Les symboles que personne ne dépense restent sur le jet pour que le Game Master les raconte. La prévision du menu compte toutes les issues possibles du jet : la probabilité de toucher et les dégâts d'un coup avec ses réussites et dépenses, après absorption. L'IA évalue chaque attaque d'après cela, en retirant ce que les dépenses de l'autre camp lui coûteraient.

**Ce qui reste au Game Master.** Le coût d'une dépense est fixé par l'ensemble de règles, pas par chaque arme. Une arme ne peut donc pas avoir sa propre valeur critique : tu écris le critique comme une dépense commune à toutes les armes. Le Game Master lance les dés sur les éventuelles tables de coups critiques. L'avantage sur une sauvegarde, un test ou une confrontation n'achète rien : seul le jet d'une attaque se dépense. L'amélioration des dés de difficulté en combat n'est pas implémentée.

<a id="saves-conditions-and-dying"></a>

## Sauvegardes, états et agonie

Ces sections expliquent contre quoi une sauvegarde protège, les états qui portent un nombre et l'agonie.

<a id="saves-against-conditions-damage-or-magic"></a>

### Sauvegardes contre des états, des dégâts ou la magie

Un modificateur avec `to: "saves"` peut porter `against`. Il faut au moins l'un de `conditions` (identifiants d'états de la fiche), `damage` (types de dégâts) ou `magic: true`. Une seule correspondance suffit. Si tu définis aussi `saves`, la sauvegarde doit également correspondre à `saves`. Utilise le `mode: "advantage"` du modificateur, pas `effects`, pour restreindre ainsi l'avantage. Ces modificateurs fonctionnent sur les états, les niveaux de piste ou dérivés atteints et les effets d'objets. Pour les traits de race, dérive une valeur du choix de race de la fiche et attache le modificateur à un niveau atteint quand cette valeur vaut 1. Exemples de modificateurs :

```json
[
  {
    "$comment": "Dwarven Resilience",
    "to": "saves",
    "mode": "advantage",
    "against": { "conditions": ["poisoned"], "damage": ["poison"] }
  },
  { "$comment": "Fey Ancestry", "to": "saves", "mode": "advantage", "against": { "conditions": ["charmed"] } },
  {
    "$comment": "Gnome Cunning",
    "to": "saves",
    "saves": ["int_save", "wis_save", "cha_save"],
    "mode": "advantage",
    "against": { "magic": true }
  }
]
```

Brave utilise `conditions: ["frightened"]`. Magic Resistance utilise `magic: true` sans `saves`, sur un niveau dérivé de la fiche ou un niveau de piste d'une créature. Les `applies` d'une action comptent même si la sauvegarde empêche l'état ; ses dégâts incluent chaque clause `plus`. Les noms de dégâts sont comparés sans tenir compte de la casse. La magie désigne la qualité `"magical"` de 1.101 : les `mechanics.qualities` d'un catalogue (même sans dégâts), le `damage.qualities` d'une action de créature, ou les tags d'un objet arme. Un sort doit porter cette qualité ; son nom ou son catalogue seuls ne le rendent pas magique. Une sauvegarde pour mettre fin à un état, y compris `saveWhenDamaged` et `saveEnds.at: "damaged"`, ne vaut que contre cet état. Les sauvegardes de concentration et contre la mort ne valent contre rien. Hors combat, les demandes de sauvegarde du Game Master ne portent ni source ni état structurés ; `against` ne correspond jamais à ces demandes. La fiche, les détails d'objet, les détails de bataille et le résumé de fiche du Game Master affichent ces restrictions. Nécessite schemaVersion 2 et capabilityApi 1.134 ou plus récent.

<a id="conditions-with-a-value"></a>

### États avec une valeur

Certains états portent un nombre : frightened 2 met un -2 aux jets, et slowed 1 retire une action à un tour. Donne une `value` à l'état et le combat garde le nombre, le fait baisser et l'affiche. Les clés ci-dessous sont facultatives. Elles nécessitent Capability API 1.860, et un package qui en livre une la déclare.

Cet exemple est pour un système inventé. Dread porte un nombre jusqu'à 4 et baisse de 1 à la fin du tour de son porteur. Mire retire une action par point. Les deux sont des états que la fiche liste, et `action` est le premier budget de `combat.economy`.

```json
{
  "conditions": [
    {
      "condition": "dread",
      "value": { "max": 4, "decreases": { "at": "turn-end", "by": 1 } },
      "modifiers": [
        { "to": "attacks", "perValue": -1, "kind": "status" },
        { "to": "saves", "perValue": -1, "kind": "status" },
        { "to": "checks", "perValue": -1, "kind": "status" },
        { "to": "defense", "perValue": -1, "kind": "status" }
      ]
    },
    {
      "condition": "mire",
      "value": { "max": 3 },
      "budgets": [{ "budget": "action", "perValue": -1 }]
    }
  ]
}
```

#### Le nombre

- **`value`** porte un entier de 1 à `max`, et `max` va de 1 à 100. `decreases` l'abaisse de `by` (1 à `max`) quand le tour de son porteur commence ou se termine, et à 0 l'état est terminé. Les `rounds` ou la sauvegarde avec lesquels l'état a été appliqué se déroulent comme toujours. Un état avec une `value` n'accepte ni `stacks` ni `oneAtATime`, car c'est déjà un seul nombre.
- **`perValue`** est un changement fixe multiplié par le nombre, donc `-1` sous dread 2 vaut -2. Il se met sur un modificateur à la place de `flat`, de -100 à 100, et sur une entrée de `budgets` à la place de `flat`, de -10 à 10. Il est refusé sur un modificateur qui a aussi `flat`, `dice`, `times`, `mode` ou `atLeast`, et sur un état sans `value`. Un niveau ou un objet n'a pas de nombre propre, ils utilisent donc `flat`.
- **Un budget est réduit au début d'un tour.** Mire 1 retire son action quand le prochain tour de son porteur commence, jamais au milieu d'un tour, si bien qu'une action qu'un état ou un allié a donnée en cours de tour n'est pas retirée.
- **L'appliquer.** `applies` accepte `"value": 2`, un entier simple de 1 à 100 et pas au-dessus du `max` de l'état. La même clé accepte aussi un nombre lu sur la fiche du lanceur, et les deux formes fonctionnent. Sans nombre donné, l'état s'applique à 1.
- **L'appliquer de nouveau.** Le nombre le plus haut compte, et les nombres ne s'additionnent jamais. Dread 1 sur dread 3 laisse dread 3. À nombre égal, celui qui dure le plus longtemps reste. Deux nombres égaux qui se terminent de manières différentes, comme l'un par une sauvegarde et l'autre par ses rounds, restent tous deux jusqu'à ce que les deux soient terminés.
- **Deux durées.** Un nombre plus bas qui dure plus longtemps reste en arrière-plan. Mire 2 pendant 1 round sur mire 1 pendant 6 rounds donne mire 2, et quand le 1 round est écoulé c'est mire 1 pour les 5 autres. Les rounds et le décompte du nombre en arrière-plan avancent en même temps que ceux du nombre supérieur, et il prend effet dès que ce dernier se termine.
- **Ce qui se termine.** Quand un effet prend fin de lui-même (par ses rounds, sa sauvegarde, la chute de sa source ou la fin de sa concentration), seul son propre nombre est retiré, et le nombre en arrière-plan prend effet. Un remède retire tout l'état, y compris les nombres en arrière-plan.

<a id="numbers-of-one-kind"></a>

#### Des nombres du même genre

Sur un même jet, deux pénalités d'un même genre ne s'additionnent pas. Donne à chaque modificateur un `kind`, un nom que choisit ton ensemble de règles, et chaque genre compte son meilleur bonus et sa pire pénalité. Un bonus et une pénalité du même genre comptent tous les deux. Les genres ne se distinguent que par leur nom, donc `"status"` et `"item"` s'additionnent, et un modificateur sans `kind` aussi.

```json
{
  "conditions": [
    { "condition": "cowed", "modifiers": [{ "to": "attacks", "flat": -2, "kind": "status" }] },
    { "condition": "bolstered", "modifiers": [{ "to": "attacks", "flat": 1, "kind": "status" }] },
    { "condition": "cursed", "modifiers": [{ "to": "attacks", "flat": -1 }] }
  ]
}
```

Un combattant cowed, bolstered et cursed subit -2 et +1 pour status, soit -1, et le -1 de la malédiction, qui n'a pas de genre : -2 en tout. Cowed et dread ensemble prennent le pire des deux.

- Les restrictions s'appliquent d'abord. Une pénalité limitée aux attaques à distance n'est comparée aux autres pénalités que sur une attaque à distance.
- Pour les dégâts, les modificateurs d'un même genre sont comparés au sein d'un même type de dégâts. Un modificateur qui ne nomme pas de `damageType` s'ajoute au type propre du coup, donc sur un coup infligeant du feu, il est comparé à un modificateur qui nomme le feu.
- `kind` se met sur un modificateur fixe ou `perValue` d'un état, d'un niveau ou d'un objet, et sur les modificateurs du `contextual` propre à une entrée. Il est refusé à côté de `dice`, `times`, `diceTimes`, `criticalDice`, `mode`, `add`, `atLeast` et `rescue`, et il demande un `flat` ou un `perValue`.
- La pénalité de `multipleAttack` n'a pas de genre, elle s'additionne donc toujours.
- Un jet ne nomme que la pénalité qui a compté : "14 + 9 - 2 (Dread 2) = 21".

#### Résultats qui appliquent un état

Une entrée `applies` peut avoir `on`, une liste d'identifiants de bandes de résultat (`resolution.outcomes.tiers`). L'état est appliqué quand la sauvegarde de l'action aboutit à l'une de ces bandes, qui peuvent inclure des sauvegardes réussies. Sans `on`, une entrée s'applique quand la sauvegarde est ratée. Elle demande `attackRoll.outcomes` sur `"resolution"` (voir [Quatre degrés de réussite](#four-degrees-of-success)), et ne s'applique que sur une action qui lance une sauvegarde.

Voici une action de créature inventée, Wail, qui applique un nombre de dread différent selon le résultat. Un échec critique fait aussi fuir la cible pendant un round :

```json
{
  "id": "wail",
  "name": "Wail",
  "budget": "action",
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "none" },
  "applies": [
    { "condition": "dread", "value": 1, "on": ["success"], "duration": "instant" },
    { "condition": "dread", "value": 2, "on": ["failure"], "duration": "instant" },
    { "condition": "dread", "value": 3, "on": ["critical_failure"], "duration": "instant" },
    { "condition": "fleeing", "on": ["critical_failure"], "duration": { "rounds": 1 } }
  ]
}
```

Une réussite critique n'applique rien. Le même état peut être listé plusieurs fois quand chaque entrée dit son `on`, et aucune bande ne peut être nommée deux fois pour un même état.

#### Hors d'un combat

- **Sur la fiche.** Le nombre est enregistré avec l'état, et un combat part du nombre que tient la fiche. Un état qui décompte à chaque tour, comme dread, se termine avec le combat, comme tout ce qui a une durée en rounds. Un état sans `decreases` ni durée en rounds garde ensuite son nombre.
- **Le Game Master** fixe le nombre avec `[sheet: who="Name" op="condition" condition="Dread" state="on" value="2"]`. Contrairement à un sort, cela fixe exactement le nombre, il peut donc aussi l'abaisser. Sur un état sans `value`, le `value` de la commande est ignoré et elle fonctionne comme avant.
- **L'écran de fiche** donne à un état avec une valeur un nombre à augmenter ou diminuer.
- **Les tests hors d'un combat** lisent les mêmes pénalités et la même règle pour les genres.

#### Limites

- `kind` ne s'applique qu'aux modificateurs. Un bonus déjà compté dans le nombre propre d'une fiche, comme l'armure dans la défense, n'a pas de genre.
- Tant que le combat se déroule, un nombre plus bas en attente ne fait aucune sauvegarde avant de prendre le relais. Quand le combat se termine, les sauvegardes qui comptent des réussites ou des échecs sont aussi lancées pour les nombres en attente.
- Une dissipation retire chaque nombre qu'ont appliqué ses sorts, y compris un nombre en attente, et laisse les nombres appliqués par autre chose.
- Hors d'un combat, la fiche garde un nombre et une durée par état. Un nombre plus haut appliqué pour quelques jours remplace un nombre plus bas, et l'état se termine quand ces jours sont écoulés, même là où le plus bas n'avait pas de durée. De deux durées pour un même nombre, la fiche garde celle qui dure le plus de jours entiers quand chaque jour se passe à se reposer, et à égalité celle qui dure le plus longtemps quand aucun jour ne se passe ainsi.
- Une dissipation ne distingue pas deux sorts lancés par le même lanceur au même niveau : en dissiper un peut donc retirer les deux nombres.
- `raisesMax` est refusé sur un état avec une valeur. Augmente le maximum de santé avec un état à part.
- Avec `appliesOneOf`, un état est listé une fois, avec chaque résultat dans son `on`. Le même état ne peut pas nommer un résultat deux fois, quels que soient leurs `paidSteps`. Avec `sustains`, un état ne peut pas durer différemment à des résultats différents.
- Pendant un combat, les valeurs propres au combat écrasent une commande du Game Master à l'étape suivante, comme pour toutes les valeurs de la fiche.

<a id="dying-as-one-counter"></a>

### L'agonie comme un seul compteur

Certains systèmes tiennent l'agonie comme un seul nombre qui monte et descend, et non comme deux décomptes de jets. `combat.dying` avec `kind: "value"` (Capability API 1.875) applique cette règle en combat, et la fiche garde le résultat. Le bloc nomme trois pistes vivantes de ta fiche et les nombres que la règle utilise :

```json
"dying": {
  "kind": "value",
  "track": "dying",
  "wounded": "wounded",
  "doomed": "doomed",
  "diesAt": { "derived": "dies_at" },
  "down": { "normal": 1, "critical": 2 },
  "recovery": { "dice": { "count": 1, "sides": 20 }, "dc": 10 },
  "damageWhileDown": { "normal": 1, "critical": 2 },
  "condition": "unconscious",
  "movesInitiative": true,
  "rescue": { "pool": "hero_points" }
}
```

| Clé | Rôle |
| --- | --- |
| `track` | Le compteur que porte un personnage à terre. Obligatoire. |
| `wounded` | Facultatif. Un deuxième compteur : chaque fois que l'agonie prend fin, il monte de 1, sauf si elle s'achève par un `rescue` ou par des soins qui disent `sparesWounded`. Un personnage qui retombe commence à mourir d'autant plus haut. |
| `doomed` | Facultatif. Un troisième compteur qui abaisse le nombre qui tue. Il est effacé quand le personnage meurt. |
| `diesAt` | Où le compteur tue : un nombre entier de 1 à 20, ou une valeur que calcule ta fiche, de sorte qu'un don puisse la relever. |
| `down` | Jusqu'où un coup qui met le personnage à terre porte le compteur, et jusqu'où le porte un coup critique. De 1 à 10 chacun. |
| `recovery` | Le test simple fait au début de chaque tour du personnage : un dé (`count` vaut toujours 1) avec `sides` de 2 à 1000, contre `dc` plus le compteur actuel. `dc` est un nombre entier de 1 à 100 ou, à partir de Capability API 1.876, une valeur que calcule ta fiche, de sorte qu'un don puisse l'abaisser. |
| `damageWhileDown` | De combien un coup relève le compteur tant que le personnage est à terre, et de combien le relève un coup critique. |
| `condition` | Facultatif. L'état dans lequel se trouve le personnage à terre. |
| `movesInitiative` | Facultatif, seulement `true`. Un personnage qui tombe joue juste avant le tour pendant lequel il est tombé. |
| `rescue` | Facultatif (Capability API 1.876). `pool` nomme une réserve vivante, comme des points de héros, dépensée en entier pour garder le personnage en vie quand le compteur le tuerait. Ce ne peut pas être la réserve où la santé est conservée. |

`track`, `wounded` et `doomed` doivent être trois pistes vivantes simples et différentes. Une piste de blessures est refusée, de même qu'une piste qui peut être masquée ou celle où la santé est conservée. Chacune compte à partir de 0 : un `min` ou un `default` autre que 0 est donc refusé, ainsi qu'un `startFrom`. Un `diesAt` fixe, écrit comme un nombre ou comme une `const`, doit être un nombre entier de 1 à 20 et ne doit pas dépasser le maximum de `track`. Un `diesAt` que calcule ta fiche est ramené à ce maximum ; donne donc à la piste d'agonie un maximum au moins égal à la limite la plus haute que `diesAt` peut donner. Sinon le compteur ne peut pas lire la limite, et un personnage à la limite aurait le même aspect qu'un personnage juste en deçà.

Un `recovery.dc` que calcule ta fiche est lu sur la fiche même du personnage en agonie à chaque test. Une fraction est tronquée à un nombre entier, et le résultat est maintenu entre 1 et 100. Si la fiche ne donne aucun nombre, `dc` vaut 1.

#### Ce qui arrive à quelqu'un à l'agonie

Pour un membre de l'équipe qui a une fiche, le combat gère l'agonie ainsi :

| Moment | Résultat |
| --- | --- |
| Tombe à 0 | Le compteur passe à `down.normal`, ou à `down.critical` après un coup critique ou un échec critique du personnage lui-même à une sauvegarde contre des dégâts qui sont passés, plus meurtri. La `condition` lui est appliquée, sauf si la chute le tue. |
| Tombe, avec `movesInitiative` | Son tour passe juste avant le tour pendant lequel il est tombé : le premier test est donc à un round de là. Personne ne perd ni ne répète un tour. Quand l'initiative est une `resource` ou est relancée à chaque round (`each`), le round suivant suit plutôt ces nombres, et le test peut donc arriver plus tôt. |
| Début de son tour | Le personnage effectue le test de récupération. Atteindre la difficulté est une réussite, rester en deçà un échec. Dix points ou plus au-delà, dans un sens ou dans l'autre, donnent un résultat critique. La face la plus haute du dé relève le résultat d'un cran et la plus basse l'abaisse d'un cran. Le compteur change de -2, -1, +1 ou +2. |
| Blessé alors qu'il est à terre | Le compteur monte de `damageWhileDown.normal`, ou de `.critical` après un coup critique ou un tel échec critique. Meurtri n'est pas ajouté une seconde fois. |
| Le compteur atteint 0 par un test, ou quelqu'un le stabilise | Meurtri monte de 1. Il reste à 0 de santé et garde la `condition`, et il ne fait plus de tests. |
| Blessé alors qu'il est stable à 0 | L'agonie recommence comme s'il venait de tomber, meurtri compris. |
| Soigné au-dessus de 0 | La `condition` lui est retirée, et il agit à son prochain tour. Celui qui était encore en agonie voit son compteur passer à 0 et meurtri monte de 1, sauf si les soins disent `sparesWounded`. Celui qui était déjà stable a reçu son meurtri quand le compteur a atteint 0, et les soins le laissent tel quel. |
| Le compteur atteint `diesAt` moins condamné | Le personnage est mort. Condamné est d'abord effacé, puis l'agonie est écrite comme `diesAt`, de sorte que la fiche indique toujours qu'il est mort. |
| Le compteur atteindrait cette limite, avec `rescue` | Si la réserve contient au moins 1, elle est dépensée en entier et le personnage vit : le compteur passe à 0, meurtri reste tel quel, et le personnage reste stable à 0 de santé, avec la `condition` posée. Avec la réserve vide, il meurt. |
| Condamné ramène la limite à 0 | Mort immédiate. |

Quelques précisions :

- **L'état reste.** Tant que quelqu'un est à 0 sous cette règle, rien ne lui retire la `condition` : ni les dégâts, ni une durée qui s'épuise, ni la fin du combat. Il part quand le personnage est soigné au-dessus de 0. Un autre état qui prend fin avec les dégâts, lui, prend fin.
- **L'agonie commence d'abord.** Les dégâts que la chute provoque ensuite comptent comme des dégâts subis à terre : par exemple, la chute d'une créature volante ou les dégâts d'un effet que sa concentration empêchait.
- **Ce que couvre un sauvetage.** Un sauvetage se déclenche chaque fois que le compteur atteindrait la limite : une chute, un coup reçu à terre, un test de récupération raté ou un échec critique aux premiers secours. Il se déclenche automatiquement, et le journal dit ce qui a été dépensé. Quand condamné abaisse la limite jusqu'à la valeur actuelle du compteur du personnage, rien n'est dépensé et il meurt. Il en va de même d'un effet qui tue net, et rien n'est dépensé contre un coup qui, de toute façon, tuerait à coup sûr. Après un sauvetage, un autre coup fait recommencer l'agonie comme pour n'importe quel personnage stable.
- **Le test est simple.** Les effets qui modifient les sauvegardes ne le touchent pas.
- **Commencer le combat à 0.** Un personnage qui commence le combat à 0 de santé est lu sur la fiche : un compteur d'agonie au-dessus de 0 est gardé, et un compteur à 0 n'est stable que là où la fiche porte la marque de stabilité. Sinon il commence à mourir à `down.normal` plus meurtri, comme s'il venait de tomber. Un compteur d'agonie laissé sur un personnage dont la santé est au-dessus de 0 est effacé au début du combat, sans ajouter de meurtri. Un membre de l'équipe qui est une créature du bestiaire avec une fiche suit la même règle.
- **Adversaires et alliés sans fiche.** Un adversaire à 0 est hors combat, comme dans tout combat, et il en va de même d'un allié qui combat avec un bloc de caractéristiques sans fiche.
- **Plus personne debout.** Le combat est perdu dès que plus personne dans l'équipe n'est debout, même si un membre est encore en agonie. Il continue seulement tant qu'un membre en agonie a un `regenerates` qui fonctionne à 0, ce qui peut le remettre debout au début de son tour.
- **Mort instantanée.** Sous cette règle, la force d'un coup ne tue jamais à elle seule. Un coup ne tue que s'il amène le compteur à sa limite. `instantDeath` appartient à `kind: "saves"` et n'est pas lu ici.
- **Held Ground.** Tant que Held Ground est actif, les personnages qu'il met à terre restent stables. Quand il prend fin en combat et que la libération les met à 0, ils commencent aussitôt à mourir, et rien n'est lancé pour ce qu'ils doivent (une libération qui ne les met pas à 0 les tue). Hors combat, une dette de Held Ground se paie en sauvegardes contre la mort, que cette règle ne lance pas ; le Game Master en est informé et la règle lui-même, comme pour un ensemble de règles sans règle d'agonie.

Hors combat, la même règle s'applique aux commandes de fiche du Game Master, au bouton **Rest** (repos), aux objets utilisés et aux objets qui blessent au toucher. Blesser quelqu'un à 0 fait monter l'agonie, de même que chaque fois qu'un état inflige des dégâts au fil des jours : trois jours qui le blessent chacun la font monter trois fois, qu'ils passent ensemble ou un à un, et les dégâts qui le ramènent à 0 fait commencer l'agonie. Le soigner y met fin et fait monter meurtri s'il était encore en agonie, et un personnage mort n'est ni soigné ni ramené par un repos au moyen d'une simple commande. Dans une même réponse du Game Master, une chute compte une fois, quelle que soit la façon de l'écrire : l'agonie monte du plus grand des deux nombres, celui que le Game Master a écrit à la main et celui de la règle, jamais de leur somme. Les modifications que fait un joueur sur sa propre fiche ne déclenchent pas la règle, même si une fiche à sa limite indique toujours la mort. La santé conservée sur une piste et non dans une réserve n'est pas réglée hors combat, comme pour le type saves.

`rescue` et `sparesWounded` fonctionnent aussi là. Les dégâts s'appliquent dans l'ordre où ils sont écrits : après qu'un sauvetage a dépensé la réserve, les dégâts suivants la trouvent donc vide. Tant qu'un personnage est en agonie, le résumé de fiche du Game Master donne le compteur avec sa limite et le nombre que son prochain test de récupération doit atteindre : "Dying 2 of 4 (recovery DC 12)". Un personnage qu'on ne peut plus sauver pour une autre raison, comme un niveau avec `defeats`, ne reçoit pas ce nombre.

Ce qui reste au Game Master :

- Dépenser une réserve pour sortir de l'agonie avant qu'elle ne tue. `rescue` n'agit qu'à la limite.
- La mort instantanée par un seul coup énorme. La règle ne lit pas `instantDeath`.
- Meurtri qui prend fin après un traitement ou un repos. Cela se passe hors combat.
- Les attaques non létales et la régénération qui maintient l'agonie sous la mort.
- Les tests de récupération des adversaires.
- Les tests de récupération dans l'histoire, que le Game Master peut mener en augmentant ou en diminuant l'agonie à la main.

Un ensemble de règles qui utilise la clé déclare Capability API 1.875, et une version plus ancienne d'Engine le refuse. Un `recovery.dc` lu sur la fiche, `rescue`, `sparesWounded`, ainsi que le `recoveryDc` et le `raisesDying` d'une confrontation nécessitent 1.876.

<a id="first-aid-and-healing-that-spares-wounded"></a>

#### Premiers secours et soins qui ne font pas monter meurtri

Les premiers secours sont une confrontation contre le propre nombre de récupération du personnage en agonie (Capability API 1.876). `recoveryDc` s'ajoute à ce qu'il aurait à atteindre à un test de récupération à l'instant même :

```json
{
  "id": "first_aid",
  "label": "Administer First Aid",
  "budget": "actions",
  "actions": 2,
  "attacker": { "checks": ["medicine"] },
  "targets": "ally",
  "targetDying": true,
  "recoveryDc": 5,
  "onWin": { "stabilizes": true },
  "onCriticalLoss": { "raisesDying": 1 }
}
```

Pour quelqu'un à agonie 2 avec un `dc` de 10, c'est un test contre 17. Une réussite le laisse stable, et meurtri monte de 1 comme d'habitude. Un échec critique fait monter son agonie de 1, ce qui peut le tuer ou déclencher un `rescue`.

- **`recoveryDc`** est un nombre de 0 à 100. Il nécessite `"targetDying": true` et une règle d'agonie avec `kind: "value"`, et il prend la place de `defender`, `difficulty` et `defenderDc`. Le combat ne propose la confrontation que contre quelqu'un en agonie qui n'est pas encore stable.
- **`onCriticalLoss.raisesDying`** est un nombre entier de 1 à 10. Il nécessite les mêmes deux choses, et un combat à quatre résultats (`attackRoll.outcomes` sur `"resolution"`), comme tout ce qui se trouve dans `onCriticalLoss`. Il peut figurer seul ou à côté de `appliesToActor`.
- **Outils nécessaires.** Un objet porté peut maintenir un état sur celui qui le porte (`worn.keepsOn`), et le `actorHolds` de la confrontation peut demander cet état : les premiers secours ne sont donc proposés qu'à quelqu'un qui a les outils sous la main.

Des soins qui mettent fin à l'agonie sans faire monter meurtri disent `"sparesWounded": true`, sur une entrée de catalogue ou sur l'utilisation d'un objet. C'est refusé sur tout ce qui n'est pas un `heal`, et dans un ensemble de règles dont la règle d'agonie n'a pas de `wounded`.

<a id="turns-actions-and-contests"></a>

## Tours, actions et confrontations

Ces sections expliquent ce qu'un tour peut dépenser et les mouvements qui sont des confrontations plutôt que des attaques.

<a id="later-attacks-and-actions-that-cost-more"></a>

### Attaques suivantes et actions qui coûtent plus cher

Certains systèmes donnent trois actions à un tour, font coûter deux unités à certaines actions, et imposent une pénalité à chaque attaque après la première. Deux groupes de clés définissent ces règles, et tous deux nécessitent Capability API 1.856. Ces règles de coût s'appliquent à tout ensemble de règles, qu'il utilise ou non ces clés :

- Une téléportation jumelée à une frappe gratuite coûte ce que coûte la téléportation quand la frappe passe en premier.
- Un sort gratuit lancé par un sort qui duplique les autres coûte ce que coûte ce dernier.
- Une variante d'un sort sans ligne propre dans une liste, lancée par une créature, permise par un état, ou rangée dans un objet ou une créature, dépense le budget de la liste de son sort.
- Les dégâts attendus d'une `sequence` laissent de côté une action de suivi dont la première attaque ne peut pas atteindre cette cible, ainsi qu'une attaque faite uniquement en l'air (`whileFlying`) par une créature au sol. Un adversaire qui choisit une action lit ce nombre.
- Une `sequence` faite uniquement d'attaques `whileFlying` n'est pas proposée à une créature au sol.

#### Une pénalité sur les attaques suivantes

Écris `multipleAttack` dans `attackRoll`. La première attaque d'un tour ne subit aucune pénalité, la deuxième prend le premier échelon, la troisième le deuxième, et le dernier échelon se répète pour chaque attaque suivante.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  }
}
```

- **Ce qui compte comme une attaque.** Tout ce qui lance pour toucher : une arme, une attaque de sort, l'action d'une créature, chaque attaque d'une `sequence` et une confrontation marquée `strike`. La pénalité d'une confrontation ne touche que le jet de l'attaquant, jamais celui du défenseur.
- **Une attaque, quel que soit le nombre de cibles.** Une seule utilisation visant plusieurs cibles, ou couvrant une zone, est une attaque. Chaque jet qu'elle contient prend la même pénalité.
- **Seulement pendant le tour de l'attaquant.** Une attaque faite en réaction pendant son propre tour compte comme n'importe quelle autre. Une attaque faite hors de son tour ne subit aucune pénalité et n'est pas comptée, sauf si elle a été préparée (voir le point suivant). Les actions de repaire et les actions légendaires ne subissent aucune pénalité et ne sont pas comptées non plus.
- **Une attaque préparée** prend la place qu'elle avait quand son utilisateur l'a préparée, et la pénalité de cette place, même quand elle part au tour de quelqu'un d'autre. Préparée après une attaque, elle est la deuxième attaque. Une attaque faite après la préparation n'y change rien.
- **Une attaque reportée à un tour ultérieur** compte une fois, quand elle porte, et pas au tour où elle a été commencée.
- **Les attaques légères.** L'attaque effectuée décide des échelons qu'elle prend. Marque une arme d'une colonne booléenne et nomme cette colonne dans `lighter.column`, ou écris `lighter: true` sur le `mechanics` d'une entrée de catalogue, l'action d'une créature ou l'`attack` d'un objet. Écrire `lighter` quelque part sans `lighter.steps` est refusé.
- **Dés additionnés seulement.** Un combat `dice-pool` ou `symbol-pool` refuse `multipleAttack`.
- **Ce que voit un joueur.** Les chances du menu, celles d'une fenêtre et celles qu'évalue un adversaire incluent toutes la pénalité. Le journal la nomme par sa place dans le tour : "12 + 9 - 5 (second attack) = 16", puis "third attack", puis "attack 4" et ainsi de suite.

#### Une action qui coûte plus d'une

Donne un prix à une action avec `actions`, un nombre entier de 1 à 10. L'origine du prix se décide par la première correspondance :

1. L'`actions` propre à l'entrée : le `mechanics` d'une entrée de catalogue, l'`use` d'un objet, l'action d'une créature ou une confrontation.
2. La colonne `actions` d'une liste de capacités : `{ "list": "knacks", "budget": "beats", "actions": { "column": "beats" } }` dans `combat.abilities` lit le prix de chaque ligne dans sa colonne `beats`. Seul un nombre entier de 1 à 10 compte dans une colonne. Une cellule vide, un 0 ou autre chose vaut 1.
3. Un.

Comment se paie un prix :

- **Tout d'un seul budget.** Une action n'est proposée que tant qu'un budget contient le prix entier. Les actions supplémentaires qu'un état ajoute au budget propre de l'action comptent, car elles sont dans ce budget. Un budget accordé par un état est séparé : il n'est jamais ajouté à celui de l'acteur, donc il ne paie l'action que lorsqu'il contient le prix entier à lui seul.
- **Plusieurs frappes pour une dépense.** Quand une liste d'attaques achète plusieurs frappes d'une seule dépense (`strikes`), le prix est celui de la dépense, et les frappes restantes restent gratuites.
- **Actions standard.** `standardCosts` leur donne un prix par leur nom : `"standardCosts": { "ready": 2 }`. Une action standard qu'une entrée accorde sur un autre budget coûte toujours une unité de ce budget, quoi que dise la colonne `actions` de la ligne de cette entrée.
- **Ready.** Seule une action qui en coûte un peut être préparée, et la préparer coûte `standardCosts.ready`. La réaction qui déclenche l'action préparée en coûte une.
- **Lancements retenus et étalés.** Un lancement reporté au tour suivant, ou qui prend plusieurs tours, paie son propre prix chaque fois qu'il paie.
- **Actions qui coûtent toujours une unité.** L'entretien (`sustains`), déplacer une zone, se défaire de quelque chose et ramasser quelque chose coûtent une unité.
- **Ce que voit un joueur.** Une option qui coûte plus d'un le dit, "Spends 2 × Beat", et sa marque de budget affiche le nombre. Le menu du Game Master dit la même chose. Un adversaire compare la valeur d'une option à deux actions par action : il ne renonce donc pas à deux bonnes attaques pour un sort qui vaut à peine plus qu'une. Un refus indique que le budget était inférieur au prix, pas seulement qu'il était vide.

#### Un tour de trois actions

Cet exemple transforme le budget `act` d'Ember Roads en trois beats par tour (son identifiant reste `act`, car les confrontations et Second Breath le dépensent et le donnent par cet identifiant). Il contient un sort qui en coûte deux, un couteau léger et un Ready qui en coûte deux. Il ne montre que les clés que ces deux règles touchent ; le reste du bloc est comme dans celui d'Ember Roads ci-dessus. Il est écrit pour une fiche dont la liste `gear` possède les colonnes nommées dans `attacks` et une colonne booléenne `nimble`, et dont la liste `knacks` possède une colonne numérique `beats`.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  },
  "economy": {
    "budgets": [
      { "id": "act", "label": "Beat", "per": "turn", "count": 3 },
      { "id": "answer", "label": "Answer", "per": "round", "count": 1 }
    ]
  },
  "standard": ["dodge", "ready"],
  "standardCosts": { "ready": 2 },
  "readying": { "budget": "answer" },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act", "actions": { "column": "beats" } }]
}
```

Une entrée de la liste `knacks` qui lance pour toucher et écrit son propre prix, lequel passe avant la colonne `beats` :

```json
{
  "id": "ember-lance",
  "label": "Ember Lance",
  "rows": [{ "list": "knacks", "values": { "name": "Ember Lance" } }],
  "mechanics": {
    "kind": "attack",
    "attackRoll": true,
    "amount": { "dice": "3d6" },
    "damageType": "fire",
    "actions": 2
  }
}
```

Deux tours avec ces règles :

| Beats restants | Attaque | Pénalité sur le jet |
| --- | --- | --- |
| 3 | Ember Lance, 2 beats, la première attaque | aucune |
| 1 | Une frappe d'épée, la deuxième attaque | -5 |

| Beats restants | Attaque | Pénalité sur le jet |
| --- | --- | --- |
| 3 | Une frappe de couteau, la première attaque | aucune |
| 2 | Une frappe de couteau, la deuxième attaque | -4 |
| 1 | Une frappe d'épée, la troisième attaque | -10 |

L'épée n'est pas marquée `nimble`, donc elle prend l'échelon ordinaire pour la troisième attaque, quel que soit celui qu'a pris le couteau avant. Avec un beat retiré par un état, le tour en compte deux : Ember Lance est toujours proposé, et rien après lui. Ready coûte deux beats, donc il est proposé avec deux ou trois restants, et il peut retenir une attaque à un beat mais pas Ember Lance. Une frappe d'épée préparée après une attaque au tour du personnage part à -5, au tour de quelqu'un d'autre. Préparée en premier, avec la frappe faite après elle, elle part sans pénalité. Une action de repaire, ou un lancement légendaire, se fait sur un tour emprunté : elle reçoit assez de beats pour payer son prix, quel que soit ce qu'a laissé le tour propre de la créature, et elle ne subit aucune pénalité, même après trois attaques de son propre tour.

<a id="contests-grabbing-shoving-breaking-free"></a>

### Confrontations : agripper, pousser, se libérer

Certaines actions ne sont pas une attaque contre une défense mais une confrontation : les deux camps lancent les dés, et le résultat le plus élevé gagne. Agripper quelqu'un, le renverser ou le repousser, et se libérer ont tous la même forme ; un ensemble exprime donc chacune de ces actions sous forme de données :

```json
"checks": [
  { "id": "brawn", "label": "Brawn", "value": { "abilityMod": "brawn" } },
  { "id": "wits", "label": "Wits", "value": { "abilityMod": "wits" } }
],
"contests": [
  {
    "id": "grab",
    "label": "Grab",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn", "wits"] },
    "onWin": { "applies": [{ "condition": "held" }] }
  },
  {
    "id": "break_free",
    "label": "Break free",
    "budget": "act",
    "attacker": { "checks": ["brawn", "wits"] },
    "defender": { "checks": ["brawn"] },
    "from": { "holding": "held" },
    "onWin": { "ends": [{ "condition": "held", "on": "actor" }] }
  },
  {
    "id": "shove",
    "label": "Shove back",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn"] },
    "ties": "attacker",
    "onWin": { "push": 4 }
  }
]
```

- **`checks`** sont les nombres que lit une confrontation, chacun une valeur de la fiche, lue une fois au début du combat comme une défense ou une sauvegarde. Une créature écrite en nombres simples donne les siens (`"checks": { "brawn": 2 }`) ; une créature dotée d'une fiche les lit sur celle-ci. Jusqu'à 16 (plus de douze exige Capability API 1.686).
- **Le jet.** Les deux camps lancent tes `attackRoll.dice` et ajoutent le meilleur des tests qu'ils peuvent utiliser ici (`attacker.checks`, `defender.checks`). Le total le plus élevé gagne ; une égalité profite au défenseur, sauf si `ties` indique `"attacker"`. Le journal indique les deux camps : "Juno tries Grab on Ash-hound: 12 (6 + 6) + 3 = 15 with Brawn against 2 (1 + 1) + 2 = 4 with Brawn, and wins."
- **Gagner** applique `onWin`, qui doit faire au moins l'une des choses suivantes :
  - `applies` inflige des états au perdant avec le gagnant comme auteur ; un état que tu marques `endsWhenSourceDown` prend donc fin quand celui qui maintient la prise tombe. `rounds` définit le nombre de rounds que dure l'état. Sans cette clé, l'état dure jusqu'à ce que quelque chose y mette fin. `endsAway: { "beyond": 5 }` (Capability API 1.879) y met fin dès que le perdant se trouve à une distance du gagnant supérieure à cette valeur, dans ton unité de distance, par exemple quand une poussée met une créature agrippée hors de portée.
  - `ends` retire des états à l'acteur ou à la cible.
  - `stabilizes`, `both` et `damage` : voir [Confrontations](ruleset-mechanics.md#contests) et `damage` ci-dessous.
  - `push` éloigne le perdant en ligne droite du gagnant, de cette distance dans ton unité, en s'arrêtant avant tout obstacle solide, toute personne debout, le bord du plateau et un coin trop étroit pour s'y faufiler. C'est un déplacement forcé : il ne dépense rien de son mouvement et personne ne le frappe pour autant. Un combat sans plateau ne déplace personne. Perdre une confrontation, comme rater une prise, n'a aucun effet. Un échec critique peut avoir un effet dans un combat à quatre résultats : voir Jet contre le DC propre à la cible, plus bas.
- **`from: { "holding": "held" }`** fait qu'une confrontation ne vise que celui qui a infligé cet état à l'acteur, et ne la place au menu que tant que l'état dure : c'est ainsi que s'exprime se libérer.
- **`freeSlot: { "slot": "hands" }`** (Capability API 1.879) ne propose la confrontation que si l'acteur a un emplacement de ce type libre, comme la lutte de 5e qui exige une main libre. L'emplacement fait partie de tes `items.slots`. Une créature sans fiche est toujours considérée comme ayant un emplacement libre.
- **`reach`**, dans ton unité de distance, est sa portée ; la case voisine si tu l'omets. `reach` et `push` exigent `combat.distance`.
- **`strike: true`** lui permet de remplacer une attaque quand une action en achète plusieurs, comme le fait une attaque : prise en premier, elle dépense le budget et laisse les autres attaques disponibles ; prise avec des attaques disponibles, elle en coûte une. La référence 5e gère ainsi la lutte et la bousculade. Une confrontation `strike` compte aussi comme une attaque pour `combat.attackRoll.multipleAttack`, et le jet de son attaquant reçoit la pénalité. Le jet du défenseur jamais.
- **`actions`** (Capability API 1.856) : combien de son budget coûte une utilisation de la confrontation, un nombre entier de 1 à 10, un quand il est omis.
- **Dans le menu**, une confrontation a son propre groupe et indique sa chance de gagner. Un adversaire joué par le moteur l'évalue comme le reste, mais lui attribue une faible valeur : une prise ou une poussée prépare des actions ultérieures, et se libérer a le plus de valeur, mais seulement si l'adversaire est retenu. Un Game Master qui joue un adversaire en choisit une dans le même menu.
- Un adversaire inventé par un Game Master voit ses tests limités à son palier, comme sa chance de toucher.

Les confrontations relèvent de Capability API 1.43 pour un ensemble en package.

<a id="rolled-against-the-targets-own-dc"></a>

#### Jet contre le DC propre à la cible

Dans certains systèmes, la cible d'un croc-en-jambe ou d'une menace ne lance rien. Celui qui agit fait un test contre un nombre construit à partir de la propre sauvegarde ou du propre test de la cible, et le test a quatre résultats possibles. Écris `defenderDc` à la place de `defender` ou de `difficulty`. Dans un combat qui lit quatre résultats, dis avec `onCriticalWin` ce que fait une réussite critique et avec `onCriticalLoss` ce que fait un échec critique. Toutes les clés de cette partie nécessitent Capability API 1.862, `value` et `damage` compris.

Cet exemple est un croc-en-jambe et une menace dans le style de 2e. La fiche a les sauvegardes `reflex` et `will`, `combat.checks` a `athletics` et `intimidation`, `frightened` est un état avec une `value`, le combat lit quatre résultats comme dans [Quatre degrés de réussite](#four-degrees-of-success), et `combat.distance` est défini, puisque le `reach` de Demoralize en a besoin :

```json
"contests": [
  {
    "id": "trip",
    "label": "Trip",
    "budget": "action",
    "strike": true,
    "attacker": { "checks": ["athletics"] },
    "defenderDc": { "save": "reflex" },
    "onWin": { "applies": [{ "condition": "prone" }] },
    "onCriticalWin": {
      "applies": [{ "condition": "prone" }],
      "damage": { "dice": "1d6", "type": "bludgeoning" }
    },
    "onCriticalLoss": { "appliesToActor": [{ "condition": "prone" }] }
  },
  {
    "id": "demoralize",
    "label": "Demoralize",
    "budget": "action",
    "reach": 30,
    "attacker": { "checks": ["intimidation"] },
    "defenderDc": { "save": "will" },
    "onWin": { "applies": [{ "condition": "frightened", "value": 1 }] },
    "onCriticalWin": { "applies": [{ "condition": "frightened", "value": 2 }] }
  }
]
```

Le DC vaut 10 plus le bonus de la cible à cette sauvegarde. Un combattant avec Athletics +7 fait un croc-en-jambe à une cible avec Reflex +5, donc le DC est 15 :

| Dé | Total | Résultat | Ce qui se passe |
| --- | --- | --- | --- |
| 18 | 25 | Réussite critique | La cible tombe à terre et subit 1d6 de dégâts contondants |
| 8 | 15 | Réussite | La cible tombe à terre |
| 7 | 14 | Échec | Rien |
| 1 | 8 | Échec critique | Le combattant tombe à terre |

Le total de 8 manque de 7, ce qui est un échec, et le 1 naturel le fait descendre d'une bande. Trip est une confrontation `strike`, donc une deuxième attaque au même tour subit le -5 de `multipleAttack` : un dé de 8 à la deuxième attaque donne 10, un échec. Le journal affiche le jet et la bande : "Juno tries Trip on Ash-hound: 18 + 7 = 25 with Athletics against Reflex DC 15, Critical success: succeeds."

- **`defenderDc`** est `{ "save": <save id> }` ou `{ "check": <id in combat.checks> }`, avec une `base` facultative de 0 à 100 (10 si omise). Le DC vaut `base` plus le nombre de la cible pour cette sauvegarde ou ce test au moment de la confrontation. Une cible sans nombre pour cela compte 0.
- **Ce que compte le DC.** Les modificateurs d'état de la cible à cette sauvegarde ou à ce test comptent, nombres fixes et valeurs lues sur sa fiche avec `add`, et les modificateurs d'un même genre comptent comme dans [Des nombres du même genre](#numbers-of-one-kind). Rien de ce qui appartient à un jet ne compte, car la cible n'en lance aucun : dés ajoutés à un jet, avantage ou désavantage, un bonus tenu à l'écart pour après un jet, le couvert, et rater une sauvegarde sans lancer.
- **Un seul parmi quatre.** Une confrontation nomme l'un de `defender`, `difficulty`, `defenderDc` et `recoveryDc` (voir [Premiers secours et soins qui ne font pas monter meurtri](#first-aid-and-healing-that-spares-wounded)). `defenderDc` et `recoveryDc` sont refusés dans un combat `dice-pool` ou `symbol-pool`, qui n'a pas de total pour les atteindre, et sur une confrontation avec `pulls` ou `from`, qui se lance contre le DC d'évasion de sa prise.
- **Dans un combat à deux résultats**, l'acteur gagne avec un total qui atteint le DC, comme avec `difficulty`. `ties` ne s'applique pas.
- **Dans un combat à quatre résultats** (`attackRoll.outcomes` sur `"resolution"`), une confrontation avec `defenderDc`, `onCriticalWin` ou `onCriticalLoss` lit les bandes de `resolution.outcomes` selon sa marge au-dessus du DC, 20 ou 1 naturel compris. Les deux bandes de réussite gagnent, et les deux bandes d'échec perdent. Une confrontation `difficulty` sans aucune de ces clés se gagne ou se perd comme avant, sans bande.
- **`onCriticalWin`** prend les mêmes clés que `onWin` et les exécute à la place de `onWin` sur une réussite critique. Sans lui, une réussite critique fait ce que dit `onWin`.
- **`onCriticalLoss`** est `{ "appliesToActor": [...] }` : un à huit états, chacun `{ "condition", "rounds", "value" }` avec seul `condition` obligatoire, appliqués à celui qui agit sur un échec critique, avec celui qui agit pour source. Un échec simple ne fait rien. Contre quelqu'un en agonie, il peut aussi dire `raisesDying`.
- **Où les clés critiques fonctionnent.** `onCriticalWin` et `onCriticalLoss` demandent un combat à quatre résultats et une confrontation lancée contre `defenderDc`, `difficulty` ou `recoveryDc`. Elles sont refusées dans un combat à deux résultats, sur une confrontation avec `defender`, où la cible lance, et sur une confrontation avec `pulls` ou `from`.
- **Après le jet.** La bande est lue une fois tous les changements après le jet pris en compte, comme un bonus tenu à l'écart ajouté ou un dé retiré. Un sauvetage qui change un résultat raté en réussite donne une réussite simple, jamais critique. Un bonus tenu à l'écart et un dé compté comme un 20 déplacent le total comme tout autre changement, si bien que l'un comme l'autre peut atteindre une réussite critique.
- **`value`** sur une entrée `applies` de `onWin`, `onCriticalWin` ou `appliesToActor` applique l'état à ce nombre, comme le `applies` d'une action (voir [États avec une valeur](#conditions-with-a-value)). L'état doit déclarer une `value`, et le nombre ne doit pas dépasser son `max`. Une entrée de `both.applies` peut aussi s'écrire `{ "condition": "frightened", "value": 2 }`, sans `rounds`. Un identifiant seul y fonctionne toujours.
- **`damage`** sur `onWin` ou `onCriticalWin` est `{ "dice", "flat", "type" }`, avec des dés, un montant fixe ou les deux. Quand le bloc liste `combat.damageTypes`, `type` doit en être un. La cible le subit comme un seul montant simple, après les états du résultat et la poussée. Ce à quoi la cible résiste, ce à quoi elle est vulnérable et ce dont elle est immunisée compte. Ce n'est pas un coup : il n'ouvre aucun moment `hit`, ne déclenche aucun rider et n'est jamais doublé sur un critique.
- **Au menu**, la confrontation montre une seule chance de gagner : une réussite et une réussite critique ensemble. Un adversaire que joue le moteur pèse les quatre résultats : les dégâts, ce que chaque réussite applique et ce qu'un échec critique appliquerait à l'adversaire lui-même.
- **Le journal** nomme la sauvegarde ou le test contre lequel la confrontation a été lancée et son DC. Dans un combat à quatre résultats, il nomme aussi la bande, avec le libellé que lui donne ton ensemble de règles.

<a id="creatures-and-opponents"></a>

## Créatures et adversaires

Ces sections présentent les adversaires d'un combat, qu'ils soient écrits ou inventés.

<a id="creatures-a-bestiary-a-fight-reads"></a>

### Créatures : un bestiaire lu par le combat

Un catalogue qui déclare `"holds": "creatures"` contient des adversaires au lieu de lignes de fiche. Il n'alimente aucune liste, le sélecteur de l'éditeur de fiches ne le propose jamais, et tous ses nombres utilisent les clés déjà déclarées par ton bloc `combat`. Il nécessite un bloc `combat` et une échelle `threat`, car une créature est classée sous l'un de tes propres paliers.

```json
{
  "id": "road_trouble",
  "label": "Road trouble",
  "holds": "creatures",
  "filters": [{ "id": "tier", "label": "How bad", "type": "text" }],
  "entries": [
    {
      "id": "rust-jackal",
      "label": "Rust Jackal",
      "summary": "A lean thing that lives on the metal roads.",
      "filters": { "tier": "Pack trouble" },
      "creature": {
        "health": { "dice": "3d6" },
        "defense": 6,
        "initiativeModifier": 1,
        "speed": 16,
        "abilities": { "brawn": 1, "wits": 0, "heart": -1 },
        "tier": "pack",
        "actions": [
          {
            "id": "bite",
            "name": "Bite",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d6", "flat": 1, "type": "cut" },
            "reach": 2
          },
          {
            "id": "worry",
            "name": "Worry",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d4", "type": "cut" },
            "applies": [{ "condition": "shaken", "duration": { "rounds": 2 } }]
          },
          {
            "id": "snap_and_worry",
            "name": "Snap and worry",
            "budget": "act",
            "sequence": [
              { "action": "bite", "times": 1 },
              { "action": "worry", "times": 1 }
            ]
          }
        ]
      }
    }
  ]
}
```

Les clés ci-dessous permettent d'écrire une créature sous forme de nombres simples. Une créature écrite dans les termes de ton ensemble de règles, sous forme de `sheet`, tire plutôt `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` et `hardness` de cette fiche (voir "Une créature écrite dans les termes de ton ensemble de règles", ci-dessous).

- `health` : un nombre, ou `{ "dice": "3d6", "flat": 2 }`, lancé une fois à la création du combat. Une prévision lit la moyenne, donc un menu ne promet jamais un dé que personne n'a lancé.
- `defense`, `initiativeModifier`, `speed` : ce contre quoi l'attaque est lancée, ce qui est ajouté à l'initiative (ou, quand l'initiative est lancée comme une réserve, combien de dés elle lance) et la distance parcourue en un tour, dans ton unité de distance.
- `abilities` et `saves` : indexés par les identifiants de caractéristiques et de sauvegardes déclarés par ta fiche. Une sauvegarde absente vaut zéro.
- `checks` : ce qu'elle ajoute dans une confrontation, indexé par les identifiants de `combat.checks`. Un test qu'elle ne nomme pas vaut zéro. Capability API 1.43.
- `soak` : dans un combat `dice-pool` uniquement, ce qu'elle absorbe : `all` pour toute blessure, `byKind` pour un type de ta piste de santé. Capability API 1.47.
- `hardness` : quand l'initiative est un nombre que les attaques déplacent, un coup qui dépense et dont les dés sont inférieurs à cette valeur ne fait rien. Capability API 1.56.
- `speeds` et `hover` : la façon dont elle se déplace en plus de la marche (voir Autres façons de se déplacer, sous Positions). Capability API 1.113.
- `shield: true` : ses mains sont prises, donc l'alternative `twoHanded` d'une action ne s'applique pas. Capability API 1.102.
- `size` : l'une des `combat.sizes`, par identifiant, que lit le `maxSizeAbove` d'une confrontation (voir Tailles et DD d'évasion). Capability API 1.103.
- `type` et `tags` : l'un des `combat.creatureTypes.types` et jusqu'à huit de ses `tags`, par identifiant, que lisent les tests de cible (voir Types de créatures et tests de cible). Capability API 1.168.
- `resist`, `vulnerable`, `immune` : types de dégâts comparés sans tenir compte de la casse et vérifiés contre `combat.damageTypes` si tu en déclares. Une entrée `resist` ou `immune` peut aussi dire ce qui la traverse, `{ "type": "tearing", "except": ["silver"] }` : un coup porté par une arme (un objet) qui porte l'un de ces tags d'objet est subi tel quel (Capability API 1.55, voir [Les armes en combat](ruleset-items.md#weapons-in-a-fight)), tout comme une action dont les `damage.qualities` ou une entrée de catalogue dont les `mechanics.qualities` en nomment un (Capability API 1.101). `conditionImmunities` nomme tes propres états, ou une piste que lisent tes `combat.levels` (Capability API 1.115).
- `tier` : le palier de `combat.threat` auquel elle appartient.
- `loot` (Capability API 1.63) : l'identifiant de la table de butin qu'un combat gagné lance pour elle (voir [Butin](ruleset-items.md#loot)).
- `inventory` (Capability API 1.795) : ce qu'elle peut porter au début d'un combat, jusqu'à 16 lignes. Chaque ligne nomme l'un de tes objets (`item`, sous la forme `<catalog>/<entry>`) ou l'une de tes tables de butin (`table`), avec `chance` (sur cent, 100 par défaut) et `count` (un nombre ou des dés, 1 par défaut ; une table est tirée autant de fois). Un `item` qui n'est pas l'un de tes objets, comme un sort, est refusé. Elle utilise ce qu'elle peut pendant le combat : une créature dotée d'une `sheet` utilise ses objets comme un membre de l'équipe, et un simple bloc de statistiques utilise un objet dont le `use` est consommé à l'utilisation et ne lit rien de son utilisateur (une potion, une huile). Ce qui lui reste tombe lorsqu'elle est vaincue, en plus de son `loot` ; si elle s'enfuit, elle l'emporte. Le GM (maître du jeu) peut à la place donner à un adversaire son propre inventaire (`carrying` dans la rencontre), qui remplace ces lignes.
- `traits` : de courtes paires nom/texte montrées au Game Master. Elles ne sont jamais résolues, donc tout ce qui contient des nombres appartient à une action.
- `signaturePoints` : points rendus au début de son propre tour et dépensés pour les actions `signature`.
- `riders` : jusqu'à quatre, identiques au `rider` d'une entrée de catalogue, écrits sur le bloc. Chacun vaut `{ "id": "pack", "name": "Pack", "on": "hit", "oncePer": "turn" | "round" | "own-turn", "amount": { "dice": "1d6" } }`, avec un `type` facultatif, un `when` facultatif et un `actions` facultatif qui nomme les actions de ce bloc sur lesquelles il se déclenche. L'effet supplémentaire d'un bloc ne lit aucune liste de fiche : `sources` et `requires` sont donc les deux clés qu'il ne possède pas. Une créature écrite sous forme de fiche reçoit les effets supplémentaires de ses listes, exactement comme un personnage.
- `actions` : jusqu'à seize (douze avant Capability API 1.754), chacune avec son propre `id`. Une action porte ce qu'un bloc de statistiques écrit à la main porte (`toHit`, `autoHit`, `damage`, `save`, `applies`, `targetCount`, `reach`, `range`, `area`), plus les clés ci-dessous. `reach` est sa portée de frappe, `range` sa portée de lancer ou de tir et `area` sa forme d'impact, le tout dans ton unité de distance ; `range` peut être un simple nombre ou `{ "normal": 30, "long": 120 }` si elle porte plus loin avec une pénalité, et `area` vaut `{ "shape": "burst" | "cone" | "line" | "box" | "wall", "size": n, "friendlyFire": false }` (voir Positions ; une `wall` a besoin d'une `zone`) :
  - `uses` : `{ "per": "encounter" | "day", "count": n }`. Lorsqu'ils sont épuisés, l'action quitte le menu.
  - `recharge` : `{ "dice": { "count": 1, "sides": 6 }, "from": 5 }`. Elle commence le combat disponible, est dépensée à l'utilisation, puis lance les dés au début du propre tour de la créature : `from` ou plus la rétablit. Le journal contient les dés dans les deux cas.
  - `damage.alternatives` (Capability API 1.102) : jusqu'à quatre quantités qu'elle inflige à la place de la première, chacune `{ "when": ..., "dice": "1d10", "flat": 3 }`, la première qui s'applique l'emportant. Le type, les clauses et les qualités restent ceux de l'action. `"when": "twoHanded"` s'applique sauf si la créature a `"shield": true`, ce qui correspond au "or 8 (1d10 + 3) slashing damage if used with two hands" de 5e ; `"when": { "selfHealthAtMost": 0.5 }` s'applique tant que sa santé ne dépasse pas cette part de son maximum, ce qui correspond au "or 5 (2d4) piercing damage if the swarm has half of its hit points or fewer" d'une nuée. La prévision du menu et le coup la lisent tous deux telle qu'elle est.
  - `sequence` : d'autres actions du même bloc, dans l'ordre, chacune avec sa propre cible. **C'est ainsi que s'écrit une créature qui frappe deux fois en une action.** Un budget paie toute la séquence. Une séquence n'a ni attaque ni dégâts propres et ne peut jamais nommer une autre séquence.
  - `actions` et `lighter` (Capability API 1.856) : `actions` est combien de son budget coûte une utilisation, un nombre entier de 1 à 10 (un quand il est omis), et `lighter: true` fait prendre à ses attaques les échelons `lighter` de `combat.attackRoll.multipleAttack`. Une séquence est payée une fois, par ses propres `actions`, et les actions qu'elle nomme ne sont pas facturées de nouveau. Une action `free`, `signature` ou `lair` ne dépense aucun budget, donc elle ne prend pas d'`actions`. Voir [Attaques suivantes et actions qui coûtent plus cher](#later-attacks-and-actions-that-cost-more).
  - `signature` : `{ "cost": n }`, payée avec les points de la créature plutôt qu'un budget et uniquement pendant qu'un autre agit : le combat la propose dans la fenêtre entre deux tours (voir Fenêtres).
  - `reaction` : le même objet que le `mechanics.reaction` d'une entrée de catalogue (voir Fenêtres) : l'action ne figure sur le menu d'aucun tour et est proposée à la place au moment qu'elle nomme. Une réaction n'est pas aussi une action distinctive, et aucune séquence ne peut en faire une.
  - `self: true` : elle s'applique à la créature elle-même plutôt qu'à quelqu'un d'autre, et ne prend donc ni `targetCount` ni `area`. Les deux nécessitent Capability API 1.46. Une parade (Parry) est les deux, avec un état `parrying` qui ajoute 2 à la défense :

    ```json
    {
      "id": "parry",
      "name": "Parry",
      "budget": "reaction",
      "self": true,
      "reaction": { "on": "hit" },
      "applies": [{ "condition": "parrying", "duration": { "rounds": 1 }, "endsAfter": "attacked" }]
    }
    ```
- Une sauvegarde nécessite une difficulté sur l'action elle-même : `save.difficulty` pour une sauvegarde imposée par l'action, ou `saveDifficulty` pour un état qui prend fin sur sauvegarde lorsque l'action n'a pas sa propre sauvegarde. Une action de bloc s'écrit avec des nombres simples même sur une créature dotée d'une fiche : ce nombre réside donc sur l'action. La sauvegarde d'une clause peut omettre sa `difficulty` et reprendre ce même nombre.
- `damage.plus` est la même liste de clauses que le `plus` d'une entrée de catalogue, et se lit exactement de la même manière : `"damage": { "dice": "1d6", "flat": 2, "type": "piercing", "plus": [{ "dice": "1d4", "type": "fire" }] }` est une morsure dont les dégâts de feu sont une quantité distincte, soumise séparément à la résistance et au doublement.

Une action de créature peut rendre des points de vie avec `heal` (des dés, une quantité fixe ou les deux), plafonnés au maximum de sa cible. `targets: "ally"` atteint son propre camp, elle-même comprise ; `targets: "any"` atteint l'un ou l'autre camp. Sans `targets`, elle atteint l'autre camp. Ces clés nécessitent Capability API 1.121. Un soin ne peut avoir ni `damage`, ni `toHit`, ni `save`, ni `area`. Une action avec `targets` ne peut pas avoir aussi `self` ou `sequence`, et une séquence ne peut avoir ni `heal` ni `targets`. Le Healing Touch d'un deva s'écrit :

```json
{
  "id": "healing_touch",
  "name": "Healing Touch",
  "budget": "action",
  "heal": { "dice": "4d8", "flat": 2 },
  "targets": "ally",
  "uses": { "per": "day", "count": 3 }
}
```

Le `spellcasting` d'une créature (Capability API 1.123) lance des sorts de catalogue sans dépenser d'emplacements ni de points, sauf s'il nomme des `slots` (Capability API 1.642, voir [Actions des créatures](ruleset-mechanics.md#creature-actions)). Ses `saveDifficulty` et `toHit` fournissent les nombres du sort ; une créature avec une `sheet` peut les omettre pour utiliser les nombres d'incantation de sa fiche. Une créature simple doit fournir chaque nombre dont ses sorts ont besoin. Chaque `entry` nomme une entrée de catalogue existante avec des `mechanics`. Des `uses` omis signifient à volonté (avec `slots`, seulement pour les sorts de niveau 0) ; `level` est le niveau de lancement pour la mise à l'échelle `perCostStep`, ou la base de l'entrée s'il est omis. L'entrée fournit toujours son budget, ses cibles, sa concentration, ses réactions, ses zones et ses invocations. La liste d'une dryade pourrait s'écrire ainsi ; ces identifiants de sorts sont donnés à titre d'illustration et doivent être fournis dans un catalogue `spells` :

```json
"spellcasting": {
  "saveDifficulty": 14,
  "spells": [
    { "entry": "spells/druidcraft" },
    { "entry": "spells/entangle", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/goodberry", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/barkskin", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/pass-without-trace", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/shillelagh", "uses": { "per": "day", "count": 1 } }
  ]
}
```

Pour un cercle de guenaudes, ajoute `"coven": { "id": "marsh_hags", "size": 3, "within": 30 }` à côté de `spells` et `"coven": true` sur chaque sort partagé. Ces sorts ne sont proposés que tant qu'au moins trois combattants debout du camp du lanceur portent cet identifiant de cercle, chacun à 30 unités de distance de l'ensemble ou moins du lanceur, en simple distance de cases. Sans plateau, tous les membres debout comptent. Les utilisations de chaque sort forment une réserve commune à ce cercle, indexée par identifiant de cercle et par entrée. Un bloc de cercle nécessite un sort de cercle et un sort de cercle nécessite le bloc ; les entrées en double sont refusées. Une créature proposée par le Game Master perd son `spellcasting` quand elle est ramenée dans les limites, car une échelle de menace ne peut pas borner une liste de sorts.

La copie de test 5e utilisée par le moteur, `docs/development/ruleset-5e-2014.example.json`, contient un bestiaire de cinq créatures écrites à la main, couvrant une séquence, une recharge, une sauvegarde avec un état, des résistances et immunités, des utilisations limitées, des points d'actions distinctives et une créature écrite sous forme de fiche. Le bestiaire complet du SRD se trouve dans le fichier `catalogs/creatures.json` du [package officiel 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014).

#### Une créature écrite dans les termes de ton ensemble de règles

Une créature ne doit pas forcément s'écrire avec des nombres simples. Donne-lui plutôt une `sheet`, avec exactement la structure d'une fiche de personnage, et le combat la construit comme un membre du groupe : sa santé, sa défense, ses sauvegardes, son initiative, sa vitesse et chaque attaque et capacité de ses listes résultent de tes propres formules de fiche. Utilise cela pour un ensemble de règles dont les adversaires ont les mêmes caractéristiques, compétences et listes que ses personnages. Le Toll Warden d'Ember Roads :

```json
{
  "id": "toll-warden",
  "label": "Toll Warden",
  "creature": {
    "tier": "pack",
    "traits": [{ "name": "Knows the road", "text": "It will not follow anyone past the last milestone." }],
    "sheet": {
      "abilities": { "brawn": 2, "wits": 1, "heart": 1 },
      "skills": { "sway": "trained" },
      "fields": { "calling": "Hauler", "toughness": 3 },
      "lists": {
        "gear": [{ "name": "Toll hook", "swing": "brawn", "damage": "1d6", "harm": "cut" }],
        "knacks": [{ "name": "Hold the Line", "_catalog": "knacks/hold-the-line" }]
      }
    }
  }
}
```

- **Chaque partie est facultative** : `abilities`, `skills`, `saves`, `bonuses`, `fields` et `lists`, indexés par les identifiants déclarés dans ta fiche. Tout élément omis prend la valeur par défaut de ta fiche, exactement comme sur un personnage vierge. Le Grit du gardien vaut 9 parce que ton `grit_max` additionne 4, sa Toughness et son Brawn, et sa Guard vaut 7 pour une raison similaire.
- **Chaque nombre n'a qu'une source.** Une créature avec une fiche ne fournit pas aussi `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` ou `hardness`, et Engine refuse le fichier si elle le fait. Elle peut n'avoir aucune `actions` propre, puisque ses listes définissent ce qu'elle fait. Une créature sans fiche fournit toujours les trois premiers et au moins une action.
- **Elle est vérifiée comme les données d'auteur qu'elle est.** Chaque identifiant doit être déclaré par ta fiche ; une compétence ou sauvegarde prend l'un des paliers de maîtrise que tu lui proposes ; un champ, score, bonus ou colonne contient ce qu'il est déclaré contenir (un entier dans son intervalle, une de ses valeurs, etc.), et une liste ne contient pas plus de lignes qu'elle n'en autorise. Il n'y a pas de partie `live`, car le combat conserve les dépenses de la créature.
- **Une ligne peut provenir d'un catalogue.** `_catalog: "<catalog>/<entry>"` nomme l'entrée dont une ligne a été sélectionnée, comme sur une fiche de personnage, et le combat lit dans cette entrée le coût et l'effet de la ligne. Le catalogue doit alimenter cette liste. Quand le catalogue est intégré au fichier, l'entrée doit s'y trouver ; quand il possède son propre fichier, une ligne qui nomme une entrée absente de ce fichier ne donne rien à la créature. Les catalogues nommés par les fiches d'un bestiaire sont chargés pour le combat avec le bestiaire.
- **Ce que l'entrée indique à côté de la fiche compte toujours** : `tier`, `traits`, `actions`, `signaturePoints`, `riders`, `resist`, `vulnerable`, `immune`, `conditionImmunities` et toute autre clé que la fiche ne remplace pas.
- **Elle paie dans ses propres réserves.** Elles commencent pleines ; elle les dépense pour ce que lui donnent ses listes, et les paiements supérieurs (un sort avec un emplacement supérieur) lui sont proposés exactement comme à un membre du groupe, qu'Engine ou le Game Master décide pour elle. Hold the Line coûte de la Luck au gardien.
- **Avec une piste de blessures, sa santé est la piste.** Un coup marque la propre piste de la créature selon tes `damageKinds`, après application de ses `resist`, `vulnerable` et `immune` ; une créature immunisée à un type de dégâts n'en reçoit donc aucune marque.
- **Elle reste un adversaire.** À zéro, elle est hors combat plutôt que mourante ; elle ne lance jamais de sauvegarde contre la mort ; l'écran montre ce qu'il montrait toujours d'un adversaire et rien de sa fiche, et aucune de ses dépenses n'est réécrite ailleurs, même si un personnage porte le même nom.
- **Une fiche dont la santé totale est nulle** est exclue du combat, et le journal d'ouverture explique pourquoi. Elle ne rejoint pas le combat comme une créature que personne ne peut blesser.
- Une couche qui retire une valeur d'un de tes champs énumérés ne supprime jamais une créature qui l'utilise : tant que la couche est active, ce champ prend sa valeur par défaut pour la créature, exactement comme pour un personnage, et la créature n'est pas refusée pour cette raison.
- Un Game Master peut aussi inventer une créature avec une fiche, qui reste limitée à son palier (voir Adversaires que personne n'a écrits).
- Un package qui en fournit une déclare Capability API 1.34.

Le Toll Sergeant de la copie de test 5e est la même chose sur une fiche d20 : son Armor Class, ses points de vie, ses sauvegardes et ses deux frappes par action proviennent de ses propres champs et de sa liste d'attaques.

#### Adversaires que personne n'a écrits

Lorsqu'un Game Master invente un adversaire, Engine ramène la proposition sur ton échelle `threat` avant tout jet : la santé dans la plage du palier ; la défense, le bonus d'attaque et les difficultés de sauvegarde au maximum à deux au-dessus du palier ; et les dégâts diminués jusqu'à ce que le meilleur round de la créature (sa séquence la plus forte ou son action individuelle la plus forte, mesurée contre une cible) entre dans le `damagePerRound` du palier. Il réduit d'abord le nombre de dés, puis la partie fixe, puis une frappe d'une séquence, et seulement ensuite la taille du dé, sans jamais réduire les dégâts à zéro. Les noms absents de ton ensemble de règles sont retirés : types de dégâts, états et sauvegardes inconnus, ainsi que tout ce qui dépasse les six premières actions. Un palier jamais déclaré se rabat sur le bas de ton échelle. Chaque changement est renvoyé sous forme d'une phrase simple pour que le journal puisse expliquer son intervention.

Une invention peut aussi s'écrire sous forme de `sheet`, comme une créature de bestiaire ; c'est ainsi qu'un mage inventé obtient emplacements et sorts. Le Game Master voit les identifiants de ta fiche et ce que chacun peut contenir, les listes lues par le combat et les noms que tes catalogues leur proposent ; ainsi, un sort est nommé plutôt que décrit : une ligne qui nomme une entrée de catalogue, quelle que soit sa casse, devient cette entrée, et les propres valeurs du Game Master (comme la préparation d'un sort) s'appliquent par-dessus. La fiche est lue avec tolérance, car un modèle l'a écrite : un nom absent de ton ensemble de règles est retiré, une valeur est ajustée à son champ ou sa colonne, et les nombres écrits à côté de la fiche ne sont pas utilisés.

Une créature inventée qui n'est pas un boss ne peut utiliser que ce que ton ensemble de règles met à sa disposition. Un filtre de catalogue avec `startFrom` nomme le champ de fiche qui organise ses entrées (la liste de sorts du package 5e par `class`), et une créature inventée ne conserve que les entrées dont le filtre correspond à sa propre valeur de ce champ, selon la comparaison utilisée à l'ouverture du sélecteur. Ainsi, un Sorcerer n'a jamais toute la liste de sorts, et une créature sans classe indiquée ne reçoit rien d'un catalogue organisé par classe. Engine complète ensuite les choix restants sans interroger à nouveau le Game Master : pour chaque liste dont les lignes ne comptent qu'une fois choisies (`onlyWhen` sur une source de capacités de combat), parmi les entrées accessibles qu'elle peut payer avec ses propres réserves, chaque réserve qu'elle possède reçoit un petit nombre d'entrées (davantage pour une créature plus compétente), tout comme ce qu'elle peut utiliser à volonté. Ce qu'elle reçoit dépend de son tempérament et de sa compétence, les mêmes qui gouvernent son combat : une créature protectrice ou de soutien cherche ce qui soutient son camp ; une téméraire, les dégâts ; une méthodique ou patiente, ce qui entrave un ennemi ; et plus elle est compétente, plus elle a de chances de recevoir une réaction, un contre ou une autre option qui modifie le déroulement d'un tour. Le tirage vient de la graine du combat, donc un même combat complète toujours de la même façon. Une ligne que le Game Master a nommée dans une telle liste compte comme choisie.

Une liste dont la source de capacités de combat indique `invented: false` est retirée de ce que le Game Master voit pour une fiche inventée, et les lignes qu'il y écrit sont écartées, boss ou non, avec une phrase qui les nomme.

Le Game Master peut écrire entièrement un boss, y compris des exceptions à tes règles. À cette étape, Engine ne retire au boss que les listes avec `invented: false` et ne complète rien.

Puis l'un comme l'autre est limité à son palier :

- La santé entre dans la plage du palier par l'unique champ dont elle est lue : le maximum de la réserve est ce champ, ou une `sum` contenant exactement un champ (le maximum de points de vie de 5e, la Toughness d'Ember Roads). Une formule de santé sans champ unique reste telle quelle, et le journal le précise. Engine ne change jamais la longueur d'une piste de blessures.
- Une fois la créature construite, la défense, le bonus d'attaque et les difficultés de sauvegarde sont limités à deux au-dessus du palier, et les dégâts diminuent jusqu'à ce que son meilleur round entre dans le `damagePerRound` du palier, en comptant le plus gros paiement qu'elle peut se permettre. Engine réduit d'abord l'effet supplémentaire des paiements supérieurs, puis le nombre de dés, puis le bonus fixe, puis une frappe, et seulement ensuite la taille du dé.

Ton propre bestiaire n'est jamais plafonné. Ce sont des données que tu as écrites, donc Engine les accepte telles quelles.

#### Créatures rencontrées dans la nature

Capability API 1.863 ajoute trois clés pour les rencontres dans la nature sur la carte du monde d'une partie, où l'équipe rencontre au hasard les créatures des lieux sur les routes et dans la nature. Engine vérifie ces clés lorsqu'il importe ton ensemble de règles. Les rencontres dans la nature qui les lisent ne sont pas encore dans cette version ; pour l'instant, ces clés ne font donc que préparer ton bestiaire à leur arrivée. Un ensemble de règles qui utilise l'une d'elles déclare 1.863.

La carte du monde donne à chaque portion de territoire un niveau de danger de 1 à 30 : faible là où commence une partie, plus élevé vers ses confins lointains et hostiles. `combat.threat.wildLevels` indique quels niveaux de ton équipe cette plage couvre, sous la forme `[lowest, highest]`. Un ensemble de règles 5e écrirait `[1, 20]`. Sans cette clé, Engine utilisera le `byLevel` le plus bas et le plus haut de ton budget de rencontre, ou 1 à 20 si tu n'as pas de budget.

Chaque créature peut indiquer où elle vit :

```json
"creature": { "tier": "pack", "habitats": ["forest", "swamp"], "…": "…" }
```

Les terrains sont `grassland`, `forest`, `desert`, `snow`, `swamp`, `mountain`, `coast`, `ruins`, `underground` et `urban`. Une créature avec `habitats` ne sera rencontrée que sur ces terrains. Une créature sans cette clé sera rencontrée partout où ne vit aucune créature qui nomme le terrain.

Écris `"wild": false` sur une créature qui ne devrait jamais être rencontrée au hasard, comme un antagoniste prévu pour une scène précise ou une forme qu'un sort donne à quelqu'un. Une créature avec `legendaryResistance`, `lairInitiative` ou `signaturePoints` compte comme un boss et n'est jamais rencontrée au hasard non plus.

<a id="positions-a-fight-on-a-board"></a>

## Positions : un combat sur un plateau

Un combat n'a pas de plateau et se déroule dans l'imagination tant que ton bloc ne définit pas la taille d'une case. Déclare `distance` et il peut se jouer sur une grille ; mouvement, allonge, portées, zones, ligne de vue, couverture et frappes sur quelqu'un qui s'éloigne prennent alors effet. Tous utilisent les nombres que tu as écrits. Engine ne fournit que le plateau.

```json
"distance": { "label": "ft", "perCell": 5 },
"ranged": { "long": "disadvantage", "adjacentFoe": "disadvantage" },
"cover": { "bonus": 2, "threeQuarters": 5, "saves": ["dex_save"], "creatures": true },
"opportunity": { "budget": "reaction" }
```

Ember Roads n'en déclare qu'une ligne, et rien d'autre ; c'est tout l'intérêt : le reste n'est pas obligatoire.

```json
"distance": { "label": "paces", "perCell": 2 }
```

**La case.** `distance.perCell` indique combien de TON unité vaut une case, et `label` nomme cette unité. Toutes les distances du bloc `combat` utilisent cette unité : `economy.movement`, la `speed` d'une créature, le `reach` et le `range` d'une arme, et le `reach` et le `range` d'une action de créature. Un catalogue qui déclare son propre `units.distance` convertit ses `mechanics.range` et `area.size` avec son propre `perCell` ; sinon, il utilise celui-ci. Une distance supérieure à zéro est arrondie à la case la plus proche, jamais à 0 : toute distance que tu définis vaut donc au moins une case. Zéro n'est pas une courte distance et conserve son sens propre : un `mechanics.range` de 0 signifie soi-même ou contact (toucher quelqu'un d'autre atteint la case voisine), et une colonne d'arme `reach` ou `range` valant 0 sur une ligne signifie que cette ligne n'a pas cette distance.

**Le combat utilise-t-il un plateau ?** Deux éléments doivent concorder : ton bloc déclare `distance`, et la partie du joueur utilise le style de combat Tactical. Avec le style Turn-based, ou un ensemble de règles sans `distance`, le combat se déroule dans l'imagination : n'importe qui peut viser n'importe qui, et Engine ignore les règles de cette section. Avec le style Narrated, Engine ne lance pas de combat d'ensemble de règles : le Game Master raconte le combat dans l'histoire, et ton bloc `combat` ne résout rien.

**Les styles qu'une partie peut utiliser.** Pour décider lesquels conviennent à tes règles, consulte [Choisir les types de combat de ton ensemble de règles](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). `combat.styles` nomme les styles de combat qu'une partie utilisant ton ensemble peut jouer, par identifiant : `classic`, `tactical`, `cya` (**Choose Your Action**), `narrated`, ou un style enregistré par un client (jusqu'à 8, chacun une seule fois, et au moins l'un des quatre styles intégrés). Sans cette clé, tous les styles que tes règles permettent de jouer sont proposés. `cya` ne compte que pour un ensemble de règles doté d'un bloc `cya` (voir [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights)). Un ensemble de règles doté de ce bloc le propose toujours, que `styles` le liste ou non, et un ensemble de règles avec ce bloc sans bloc `combat` propose `cya` et `narrated`. Le style `classic` est celui que l'application appelle **Turn-based**. Un ensemble dont les règles exigent un plateau (zones, allonge, couverture, prise en tenaille) indique `"styles": ["tactical"]` : l'assistant New game et les réglages de la partie ne proposent alors que Tactical, et ses combats ont donc toujours des positions. Une partie déjà sauvegardée avec un style absent de ta liste utilise le premier de ceux que tu listes que le client peut dessiner (le premier style intégré de ta liste, sur un client qui n'a aucun des styles enregistrés que tu listes), et une partie ne peut être créée, ni modifiée dans ses réglages, pour utiliser un style absent de ta liste. Un combat déjà en cours conserve le style avec lequel il a commencé. La liste s'applique que le directeur de combat soit activé ou non : elle limite donc aussi les batailles Turn-based et Tactical propres à Marinara utilisant ton ensemble. Un ensemble qui utilise `styles` nécessite Capability API 1.379, ou 1.878 si `narrated` est le seul style intégré qu'il liste, ou 1.882 s'il liste `cya`. Ajoute `narrated` à la liste si ton ensemble doit laisser ce choix aux joueurs.

```json
"combat": {
  "kind": "attack-vs-defense",
  "styles": ["tactical"],
  "distance": { "label": "feet", "perCell": 5 }
}
```

**Ce que voit le joueur.** Le plateau est dessiné avec le terrain du style tactique. Chaque case est un bouton, accessible au pointeur ou aux touches fléchées, et indique sa nature, son occupant et ce qu'en fait le choix en cours. Marcher éclaire les cases proposées par le menu, chacune avec son coût DANS TON UNITÉ, trace le chemin et marque en ambre toute case dont le chemin provoquerait la frappe de quelqu'un, nommé sous le plateau. Une option qui prend une cible éclaire les personnes admissibles, à la fois sur le plateau et dans la liste. Une option avec une `area` vise une case, et celle sous le pointeur indique qui serait touché, alliés compris. Le mouvement restant apparaît à côté de tes budgets, toujours dans ton unité. L'écran ne mesure rien : chaque case, coût, chemin, cible et point de visée est envoyé par le serveur.

<a id="movement-and-walking-that-costs-an-action"></a>

### Déplacement et marche qui coûte une action

**Mouvement.** Le déplacement autorisé d'un tour vaut `economy.movement` pour un membre du groupe, ou la `speed` de la créature, divisé par `perCell` et arrondi VERS LE BAS, sans jamais descendre sous une case tant qu'elle peut bouger. Il se recharge au début du propre tour de son détenteur et peut se dépenser avant, entre et après les actions : marcher, frapper, marcher encore. Sous `economy.movementCosts`, un tour commence sans déplacement, et la marche s'achète à la place (voir **Marcher en dépensant une action** plus bas). Entrer dans une case coûte un, ou davantage en terrain difficile. Le déplacement coûte la même chose dans les huit directions, comme sur les grilles de jeu de rôle sur table visées. Tu peux traverser un allié, mais pas t'arrêter sur une case occupée. Tu ne peux ni traverser un adversaire, ni entrer dans une case solide, ni couper un coin entre deux cases solides.

**Marcher en dépensant une action** (Capability API 1.864). Par défaut, chaque tour commence avec toute sa distance de marche, et `dash` en ajoute une autre. Un système où se déplacer dépense l'une des actions du tour écrit `movementCosts` dans `combat.economy` :

```json
"economy": {
  "budgets": [{ "id": "action", "label": "Action", "per": "turn", "count": 3 }],
  "movement": { "field": "speed" },
  "movementCosts": { "budget": "action" }
}
```

`budget` est le budget dont une marche est payée. Il doit être l'un des `budgets` et avoir `per: "turn"`, pour que ce qu'une marche a acheté ne passe pas au tour suivant. La clé demande aussi `economy.movement` et `combat.distance.perCell`, car sans eux il n'y a pas de marche à acheter ni de plateau.

- Un tour, et un combat, commence sans déplacement pour marcher.
- Choisir une marche plus longue que ce qui reste achète une marche complète pour 1 de ce budget, autant de fois que la marche en a besoin, en un seul choix. Il n'y a pas de bouton à part. Le prix est payé quand la marche commence, et une marche qu'une réaction met en pause n'est pas facturée de nouveau quand elle reprend.
- Quand celui dont c'est le tour choisit autre chose qui dépense ce budget (une frappe, un sort, se relever), ce qui reste de la marche est perdu. Les options gratuites, les réactions et tout ce qui est payé sur un autre budget n'y mettent pas fin. Ce que l'option accorde elle-même, comme un `dash`, est conservé.
- Se relever, monter en selle et descendre coûtent 1 de ce budget et aucun déplacement.
- Sauter, une marche prudente, sortir en grimpant et voler vers le haut ou vers le bas sont aussi des déplacements. Chacun est proposé quand ce qui reste couvre son coût, ou quand acheter une marche le couvrirait, et achète ce dont il a besoin de la même façon.
- Acheter du déplacement en ajoute pour tous les modes à la fois, vol et nage compris. Un déplacement qui les combine est facturé selon la vitesse la plus rapide.

Prends une marche de 25 sur une grille de cinq pieds, dans un tour de trois actions sur terrain dégagé :

| Le tour | Actions dépensées |
| --- | --- |
| Marcher 20 ft | 1 |
| Marcher 40 ft | 2 |
| Marcher 75 ft | 3 |
| Marcher 80 ft | Non proposé |
| Marcher 10 ft, frapper, marcher 10 ft | 3. Les 15 ft qui restent après la première marche sont perdus à la frappe, donc la seconde marche achète de nouveau une marche complète. |
| Frapper trois fois | Aucune marche n'est proposée |
| Marcher 25 ft, puis une option qui coûte 2 | 3 |

`dash` accorde une marche complète pour ce qu'il coûte. Un ensemble de règles avec des coûts de marche laisse généralement `dash` hors de `standard`. Un état qui accorde `dash` sur son propre budget est la façon d'écrire une action supplémentaire qui ne peut être dépensée qu'à se déplacer.

Sur le plateau, chaque case que le budget restant peut atteindre est éclairée avec sa distance. Une case qui coûte des actions ajoute "1 action" ou "2 actions" et est dessinée dans une teinte plus pâle. Le journal du combat ajoute "(spends 2 actions)" à une marche qui a acheté du déplacement.

<a id="other-ways-of-moving-and-flying"></a>

### Autres façons de se déplacer et vol

**Autres façons de se déplacer** (Capability API 1.113). Les `speeds` d'une créature donnent la façon dont elle se déplace en plus de la marche, `{ "fly": 60, "swim": 30, "climb": 30, "burrow": 20 }` dans ton unité, et `"hover": true` indique qu'un volant n'a pas besoin de mouvement pour rester en l'air (il lui faut une vitesse `fly`). Celles d'un membre de l'équipe viennent de la fiche par `economy.movementModes`, des références de valeur indexées de la même façon, comme le seraient la vitesse de nage d'une race ou la vitesse de vol d'un sort ; une valeur nulle signifie qu'il ne se déplace pas de cette façon. `speed` et `economy.movement` restent la vitesse de marche. Sur un plateau :

- le déplacement autorisé correspond à la vitesse la plus rapide du combattant, et chaque case parcourue est décomptée de toutes les vitesses à la fois : une créature qui marche à 30 et vole à 60 peut marcher 10 puis voler 40, mais jamais marcher plus de 30 ;
- une créature volante entre dans toute case non solide pour un coût d'une case, y compris l'eau et les marches de n'importe quelle hauteur ;
- un nageur traverse l'eau pour une case, et marche sur la terre ferme ;
- un grimpeur franchit une marche de n'importe quelle hauteur pour ce que coûte le sol sur lequel il pose le pied ;
- la vitesse de creusement d'un fouisseur est transmise au Game Master et compte comme une marche, puisqu'un plateau n'a pas de sol à creuser.

Chaque pas se fait de la façon la moins coûteuse à laquelle il reste assez de mouvement. Un combat sans plateau ignore ces vitesses, et quelqu'un qui ne fait que marcher n'est pas affecté.

**Hauteur de vol** (Capability API 1.114). Sur un plateau dont l'ensemble donne `combat.elevation.levelHeight` et `combat.distance.perCell`, un volant se voit proposer Fly up et Fly down là où il se trouve, chacun coûtant un niveau de son vol (un niveau de 5 pieds sur des cases de 5 pieds vaut une case). Jusqu'à 20 niveaux au-dessus du sol qu'il survole. Tant qu'il est en l'air :

- il ne fait que voler, une case par pas, au-dessus de tout ce qui n'est pas solide ;
- la distance entre lui et n'importe qui d'autre est la plus grande de la distance au sol et de la hauteur qui les sépare : une épée d'une allonge de 5 pieds ne peut pas toucher un dragon à 30 pieds de haut, et sa propre morsure ne peut pas non plus toucher le chevalier ;
- il a l'avantage de la hauteur sur quiconque est plus bas, comme le lui donnerait une colline ;
- quitter l'allonge de quelqu'un pour qui il est trop haut ne provoque aucune frappe ;
- abattu, jeté à terre ou ramené à une vitesse nulle, il tombe sur le sol en dessous comme le dit `falling`, sauf s'il a `hover`.

Voler sur un sol aussi haut que lui, ou plus haut, le fait atterrir, comme un volant au sol vole sur une falaise. Aucune nouvelle clé : un moteur antérieur à 1.114 garde les volants au sol, donc un package qui compte sur la hauteur déclare 1.114.

**En l'air** (Capability API 1.354). Sur tout plateau, Engine suit si chaque créature volante est en l'air : un volant sans marche, ou avec `hover`, commence en l'air ; un volant au sol décolle avec l'action gratuite Take off, en volant vers le haut, ou par un pas que seul son vol lui permet (au-dessus de l'eau, ou là où voler coûte moins cher que marcher), et redescend avec l'action gratuite Land (seulement s'il peut marcher), ou quand il est jeté à terre, abattu ou ramené à une vitesse nulle, sauf s'il fait du vol stationnaire. Fly down jusqu'au sol le garde en l'air à la hauteur du sol jusqu'à son atterrissage. Son illustration de créature est celle du vol tant qu'il est en l'air. Une action de créature avec `whileFlying` ne s'utilise que dans cet état (Capability API 1.787).

<a id="reach-range-and-areas"></a>

### Allonge, portée et zones

**Allonge et portée.** Une ligne d'arme les tire de `combat.attacks[].reach` et `.range`, chacun étant une colonne de la même liste ou le même nombre sur toutes les lignes :

```json
"attacks": [
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "toHit": { "ability": { "column": "ability" } },
    "damage": { "dice": { "column": "damage" } },
    "reach": { "column": "reach" },
    "range": { "normal": { "column": "range" }, "long": { "column": "long_range" } }
  }
]
```

Une colonne qui vaut 0 sur une ligne indique que cette ligne n'a pas cette distance ; c'est ainsi qu'une épée ordinaire figure dans la même liste qu'une hache de lancer. Une ligne sans allonge atteint une case. Une action de créature utilise son propre `reach` ou `range`, et une capacité de catalogue utilise `mechanics.range` (0 signifie soi-même ou contact, soit une case lorsqu'elle vise quelqu'un d'autre).

Une ligne avec LES DEUX est une arme de lancer : dans son allonge, c'est une frappe ; au-delà, un tir. Les règles de tir ci-dessous ne s'appliquent pas à une frappe au corps à corps, et elle permet de frapper quelqu'un qui passe, contrairement à un arc.

Une action de créature peut aussi porter l'`area` dans laquelle elle touche, dans ton unité : `{ "shape": "cone", "size": 15 }`, avec `"friendlyFire": false` pour épargner son camp. C'est ainsi qu'un souffle devient un vrai cône sur le plateau plutôt qu'un nombre de cibles. Une séquence n'a pas de forme propre ; les actions qu'elle nomme ont les leurs. Un combat sans plateau ignore la forme et utilise `targetCount` ; définis donc les deux clés sur une action de créature pour couvrir les deux cas.

**Jusqu'où envoyer une forme.** `range` définit cette distance : une boule lancée à cent pieds a une portée de 100 pieds. Sans portée, une explosion se produit là où elle est posée, sur la case de l'acteur, et un cône ou une ligne peut viser n'importe où dans la longueur qu'il dessine, car la case n'y indique que la direction. Cela vaut autant pour le `mechanics.area` d'une entrée de catalogue que pour l'aire d'une créature.

`ranged` définit la pénalité d'un tir au-delà de sa distance ordinaire `normal`, ou avec quelqu'un du camp adverse dans la case voisine. Chacun vaut `"disadvantage"` ou `"normal"` ; omets le bloc et aucun ne coûte quoi que ce soit. Une frappe n'est jamais un tir, donc aucune règle ne l'affecte, ni une arme de lancer utilisée dans sa propre allonge.

**Zones.** Le `mechanics.area` d'une entrée devient une vraie forme sur le plateau, visant une case plutôt qu'une personne, et `targetCount` ne s'applique pas : la forme détermine combien elle atteint. Tous ceux qui occupent ces cases sont touchés, amis comme ennemis, sauf si l'entrée indique `"friendlyFire": false`.

```
burst, size 1, aimed at X        cone, size 3, aimed right      line, size 3, aimed right
. . . . .                        . . . .                        . . . .
. # # # .                        . . # .                        A # # #
. # X # .                        A # # #                        . . . .
. # # # .                        . . # .
. . . . .                        . . . .
```

Une explosion englobe toutes les cases à une distance inférieure ou égale à sa taille de la case visée. Un cône part de l'acteur vers cette case, aussi large à chaque pas qu'il est éloigné. Une ligne suit la même direction, sur une case de large. Les trois s'arrêtent devant tout élément solide, sauf si une explosion autour de son utilisateur indique `throughWalls`. Pour `box` et `wall`, voir [Portée et formes des zones](ruleset-mechanics.md#range-and-area-shapes).

Une ligne sur la `mechanics.area` d'une entrée ou l'`area` d'une action de créature peut porter `width` dans la même unité que `size`, arrondie en cases avec un minimum d'une case (Capability API 1.128), par exemple `{ "shape": "line", "size": 60, "width": 10 }` pour une ligne de 60 pieds large de 10 pieds ; omets-le pour une case, et une largeur paire en cases place sa colonne supplémentaire à gauche du lanceur.

<a id="line-of-sight-cover-and-height"></a>

### Ligne de vue, abri et hauteur

**Ligne de vue et couverture.** Engine vérifie une ligne droite de cases entre l'attaquant et la cible : un mur ou une montagne sur cette ligne bloque un tir et empêche une zone de s'étendre au-delà, et la cible n'apparaît pas au menu. On voit par-dessus l'eau : un tir traverse une rivière, et une zone en ligne continue au-dessus. Les combats propres du moteur utilisent le même test de vue.

La couverture se lit depuis l'endroit où se tient l'attaquant, selon les lignes de coin de la règle optionnelle de grille du DMG : depuis le meilleur coin de l'attaquant, une ligne vers chaque coin de la case de la cible. Trois ou quatre lignes passant par un mur ou une montagne donnent une couverture aux trois quarts ; une seule ligne qui en traverse un, ou qui traverse un terrain offrant une couverture (bois, ruines), donne une demi-couverture ; un terrain bas seul ne donne jamais plus qu'une demi-couverture. Une cible que l'attaquant ne peut pas voir du tout a une couverture totale et n'apparaît pas au menu. Contre une attaque, une cible qui se tient sur un terrain offrant une couverture a au moins une demi-couverture, sauf si `cover.groundUnderTarget` vaut `false` (Capability API 1.770) ; pour une sauvegarde, seul ce qui se trouve entre la cible et l'effet compte.

- `cover.bonus` est ce qu'une demi-couverture ajoute à la défense contre laquelle une attaque est lancée, et le journal le précise.
- `cover.threeQuarters` (Capability API 1.74) est ce qu'ajoute une couverture aux trois quarts ; sans lui, `bonus` sert pour les deux.
- `cover.saves` (1.74) nomme les sauvegardes que la couverture aide aussi, contre la sauvegarde propre d'une action (jamais une sauvegarde qui met fin à un état ou maintient la concentration) : depuis l'endroit où tombe une explosion, et depuis son auteur pour tout le reste. Le journal le dit aussi.
- `cover.creatures` (1.74) fait de toute personne qui se trouve sur le chemin une demi-couverture, amie ou ennemie.
- Une sauvegarde dont le texte dit que la cible ne bénéficie d'aucune couverture (le Sacred Flame de 5e) indique `"ignoresCover": true` (1.74), sur le `mechanics.save` d'une entrée, le `save` d'une action de créature ou le `save` de l'utilisation d'un objet.

**Hauteur.** Un plateau peut avoir de la hauteur, jusqu'à trois niveaux, et tout combat positionné se déplace et voit en en tenant compte, quoi que dise l'ensemble : monter d'un niveau coûte une case de plus, descendre ne coûte rien, une marche de deux niveaux ou plus est une falaise que personne ne franchit à pied (et sur laquelle personne n'est poussé), et un sol plus haut que l'attaquant et la cible bloque la vue. En tirant vers le bas depuis un terrain plus élevé, une couverture basse entre les deux ne cache rien. Un ensemble indique ce que son système ajoute avec `elevation` (Capability API 1.75, et cela nécessite `distance`) :

```json
"elevation": {
  "levelHeight": 5,
  "highGround": "advantage",
  "rangeBonus": 1,
  "falling": { "per": 10, "dice": { "count": 1, "sides": 6 }, "max": 20, "type": "bludgeoning", "prone": "prone" }
}
```

- `levelHeight` est la hauteur d'un niveau dans la distance propre de l'ensemble.
- `highGround` est ce que frapper vers le bas depuis un terrain plus élevé donne à un jet d'attaque : `"advantage"`, ou `{ "bonus": n }`, retiré de la défense contre laquelle l'attaque est lancée. S'il est omis, il ne donne rien.
- `rangeBonus` est le nombre de cases supplémentaires que porte un tir depuis un terrain plus élevé.
- `falling` est ce que fait une chute : quelqu'un poussé d'une marche de deux niveaux ou plus atterrit en dessous et subit `dice` pour chaque `per` de la chute (niveaux multipliés par `levelHeight`), au plus `max` dés, de `type`, puis reçoit l'état `prone`, quand il y en a un. Les dés sont lancés comme le système lance les dégâts : additionnés, ou sous `dice-pool` comptés comme des réussites dont on retire l'absorption. Une chute est un coup comme un autre : elle peut donc mettre quelqu'un à terre ou rompre sa concentration. Le journal indique de quelle hauteur il est tombé. Sans `falling`, la chute est notée et ne fait rien.

<a id="strikes-at-somebody-walking-away"></a>

### Frappes sur quelqu'un qui s'éloigne

**Frappes sur quelqu'un qui s'éloigne.** Déclare `opportunity.budget` : lorsqu'un combattant quitte en marchant l'allonge d'un ennemi debout, capable d'agir, disposant de ce budget et d'une arme de mêlée, le déplacement S'ARRÊTE là où il est et cet ennemi est invité à frapper ou non. Accepter dépense le budget et se résout exactement comme la même attaque pendant son propre tour ; laisser passer ne coûte rien. Dans les deux cas, la marche reprend où elle a été suspendue, en payant chaque case traversée ; une frappe qui fait tomber le personnage en mouvement termine sa marche là où il tombe. Chaque ennemi reçoit une occasion par déplacement, quel que soit le nombre de fois où le chemin quitte son allonge. `disengage` empêche ces frappes pour le reste du tour, et un ensemble de règles sans `opportunity` n'a pas de telles frappes.

La demande est une FENÊTRE, et elle suspend tout le combat : rien d'autre ne bouge avant la réponse de toutes les personnes interrogées. Le joueur répond à la fenêtre d'un membre du groupe, avec la frappe ou **Pass** (passer) à côté ; les autres sont gérées par celui qui les joue, un boss du Game Master par la décision du Game Master lui-même. Voir Fenêtres ci-dessous.

<a id="what-an-opponent-does-with-a-board"></a>

### Ce qu'un adversaire fait du plateau

**Ce qu'un adversaire fait du plateau.** Un adversaire joué par Engine évalue chaque case accessible face à chaque option qu'il pourrait y prendre, retire des points pour chaque frappe provoquée par la marche et préfère rester immobile s'il peut déjà faire de son mieux depuis sa position. Sans rien à portée, il se rapproche en utilisant d'abord `dash` si ta liste `standard` le contient. Sous `movementCosts`, il pèse une marche qui coûte une action face à une frappe, se rapproche en partant de zéro déplacement, ne dépense pas une dernière action sur un Disengage qui ne peut pas l'éloigner, ne se téléporte pas là où une marche abordable suffirait et ne sprinte pas avec un `dash` payé sur le budget de marche.

**Refus possibles.** `out-of-reach` (au-delà de la portée), `no-line-of-sight` (un obstacle solide), `unreachable` (une case que la marche ne peut payer ou sur laquelle elle ne peut finir) et `bad-cell` (une forme visant un endroit interdit).

<a id="windows-holding-the-fight-open"></a>

## Fenêtres : maintenir le combat ouvert

Certains moments permettent à quelqu'un d'autre que le combattant actif de réagir. Engine met le combat en pause et interroge cette personne plutôt que de décider pour elle. Cette pause s'appelle une fenêtre.

Ces événements ouvrent une fenêtre, et les deux premiers proviennent de ce que tu as déjà déclaré :

- **Quelqu'un s'éloigne.** Une marche qui quitte l'allonge d'un ennemi capable de frapper s'arrête à cette étape et l'interroge. Voir Frappes sur quelqu'un qui s'éloigne, ci-dessus.
- **Entre deux tours.** À la fin d'un tour, chaque adversaire possédant des `signaturePoints` et pouvant payer l'une de ses propres actions `signature` est invité à en acheter une, avant le début du tour suivant. C'est le seul moment où elles s'achètent, sauf indication contraire de `combat.signatureAtTurnStart` : une action distinctive ne figure sur aucun menu de tour, pas même le sien.
- **Le tour d'un adversaire commence** (Capability API 1.805). Avec `"combat": {"signatureAtTurnStart": true}`, tous ceux qui possèdent des `signaturePoints` sont aussi interrogés au début du tour d'un adversaire, une fois que ce que ce début déclenche (états, sauvegardes, réactions) a eu lieu et avant que l'adversaire agisse : un boss peut ainsi agir avant le tour d'un héros, comme le fait l'anticipation dans un combat générique. Les actions de repaire suivent leur propre calendrier et ne sont pas proposées à ce moment. Si ce réglage est omis, les actions distinctives ne s'achètent qu'entre les tours, comme les actions légendaires de 5e. Un ensemble de règles qui l'utilise nécessite Capability API 1.805.
- **Quelqu'un utilise quelque chose.** Avant sa résolution, toutes les personnes de l'AUTRE camp qui possèdent une entrée attendant ce moment sont interrogées, quelle que soit la cible, tant que cette entrée atteint celui qui l'utilise. Une action standard ou une confrontation n'ouvre pas cette fenêtre.
- **Quelque chose vise quelqu'un.** Avant sa résolution, toutes les cibles de l'AUTRE camp possédant une entrée qui attend ce moment sont interrogées. Un ami qui te soigne n'est pas une menace à laquelle répondre ; son action n'ouvre donc aucune fenêtre.
- **Un jet d'attaque touche quelqu'un.** Avant ses dégâts, la personne touchée est interrogée si elle possède une entrée qui attend ce moment. Ce qu'elle choisit compte pour cette attaque : voir Le moment après un coup au but, ci-dessous.
- **Quelque chose a blessé quelqu'un.** Après sa résolution, toutes les personnes blessées possédant une entrée qui attend CE moment sont interrogées, quel qu'en soit l'auteur. Être blessé est un fait qui te concerne ; une entrée renvoyée vers le responsable ne peut toujours pas viser un ami.
- **Quelqu'un tombe.** Avant les dégâts et la chute à terre, pour quiconque possède une réaction qui atteint celui qui tombe et autorise son camp (Capability API 1.124).

- **Quelqu'un commence son tour.** Avant qu'il n'agisse, pour une entrée qui l'atteint dans le camp qu'elle vise (Capability API 1.131).
- **Un projectile est attrapé.** Après l'attaque, pour celui qui a réduit ses dégâts à rien (Capability API 1.416).
- **Une attaque est terminée.** Touchée ou manquée, pour celui qu'elle visait (Capability API 1.422). [Réactions](ruleset-mechanics.md#reactions) explique ces deux moments.

Les huit dernières sont celles qu'une entrée de catalogue, ou l'action propre d'une créature, demande en nommant le moment qu'elle attend. Quand une action ouvre à la fois une fenêtre `used` et une fenêtre `aimed`, la fenêtre `used` s'ouvre en premier. Si personne n'annule l'action, les cibles sont ensuite interrogées, et l'action se résout après les deux fenêtres. La fenêtre `hit` s'ouvre après chaque jet qui touche, et la fenêtre `harmed` après la fin de l'action entière. Une action préparée (Capability API 1.288) et, sous `symbol-pool`, le choix d'une personne sur la dépense de ses symboles mettent aussi le combat en pause.

Toutes les fenêtres fonctionnent de la même façon :

- **Rien d'autre ne bouge tant qu'elle est ouverte.** Le combattant actif attend, le tour ne se termine pas et aucune autre fenêtre ne s'ouvre, en dehors des exceptions de [Pas encore](#not-yet). Une chute n'atteint pas le sol tant que l'étape d'action qui l'a causée n'est pas terminée ; Engine interroge ensuite sur les autres chutes.
- **Elle interroge une personne à la fois**, dans l'ordre des tours, une seule fois chacune. Passer est toujours une réponse et ne coûte rien. Un combattant qui ne peut rien utiliser est ignoré.
- **Le combat reprend exactement là où il s'est arrêté.** Un déplacement continue sur les cases restantes et coûte du mouvement pour chaque case traversée.
- **Celui qui joue répond.** La fenêtre de ton membre du groupe t'appartient, avec l'option et **Pass** à côté dans le menu ; celle d'un adversaire est gérée par celui qui le joue, et un boss du Game Master est interrogé par l'intermédiaire du Game Master, avec laisser passer ce moment parmi ses réponses.
- **Elle est sauvegardée avec le combat.** Une partie fermée au milieu d'une marche revient avec les mêmes personnes à interroger et les mêmes cases à parcourir.

Tu ne déclares rien pour les deux premières : un ensemble de règles avec `opportunity.budget` obtient l'une, un bestiaire avec `signaturePoints` obtient l'autre, et un ensemble de règles sans aucun des deux ne les voit jamais.

<a id="saying-which-moment-an-entry-waits-for"></a>

### Indiquer le moment qu'une entrée attend

**Indiquer le moment qu'une entrée attend.** Écris `mechanics.reaction` comme un objet plutôt que `true` :

```json
"reaction": { "on": "aimed", "at": "source", "cancels": true }
```

- `on` vaut `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` ou `attacked` et place l'entrée dans le menu de cette fenêtre. Ce sont les huit seuls moments qu'Engine surveille. Une entrée qui indique encore `"reaction": true` dit seulement qu'elle ne s'exécute pas pendant un tour ; cela ne suffit pas à la proposer quelque part, elle ne figure donc sur aucun menu.
- `at` vaut `source` (par défaut), `target` ou `chosen`. `source` dirige l'action vers le responsable du moment et remplit la cible, donc personne n'est invité à choisir ; `chosen` conserve les propres cibles de l'entrée et demande un choix. `target` vise la créature que concerne le moment. Une réponse `falls` s'applique à ceux qui tombent et qu'elle a choisis.
- `cancels` empêche l'action en pause de se produire. Seule une entrée `used` ou `aimed` peut le déclarer : un moment déjà survenu ne peut être annulé, et un coup au but a déjà été lancé.
- `against` restreint ce à quoi l'entrée répond aux éléments utilisés depuis certains catalogues : `"against": { "catalogs": ["spells"] }` répond à un sort et à rien d'autre. Une action sans entrée derrière elle (une arme d'une liste, l'action propre d'une créature) ne vient d'aucun catalogue ; elle n'ouvre donc jamais le moment pour une entrée qui nomme des catalogues. Il peut aussi nommer `entries` ou `actions` (tous deux ci-dessous) ou `qualities` (voir [Réactions](ruleset-mechanics.md#reactions)). Omets `against` et l'entrée répond à tout.

Donne-lui aussi un `budget`, sinon elle dépense celui par défaut de la liste. Une réaction a généralement son propre budget, ce qui empêche un combattant d'utiliser plusieurs réactions dans un tour.

**Le coût de l'action est dépensé avant d'interroger qui que ce soit.** Annuler une action l'empêche de se produire, mais son budget et ses réserves restent dépensés. Engine ne permet pas encore d'exprimer une règle qui les rembourse.

Un contre s'écrit ainsi, et sur un plateau il ne répond qu'à quelqu'un situé dans sa propre `range` :

```json
"mechanics": {
  "kind": "utility",
  "range": 8,
  "free": true,
  "cost": [{ "pool": "luck", "amount": 1 }],
  "reaction": { "on": "used", "cancels": true, "against": { "catalogs": ["knacks"] } }
}
```

**Un contre limité à un certain niveau** (Capability API 1.116). Avec `"upTo": "paid"`, une réaction `used` qui annule n'arrête que les actions payées à un niveau égal ou inférieur au sien. `"above": { "check": <value>, "dc": 10 }` ajoute un test qui peut arrêter une action de niveau supérieur, contre `dc` plus ce niveau. C'est le Counterspell de 5e, qui arrête un sort du niveau de son emplacement ou inférieur et demande au-delà un test de caractéristique d'incantation contre 10 + le niveau du sort, et qui se lance à niveau supérieur comme tout sort :

```json
"reaction": {
  "on": "used",
  "cancels": true,
  "against": { "catalogs": ["spells"] },
  "upTo": "paid",
  "above": { "check": { "abilityModFromField": "spellcasting_ability" }, "dc": 10 }
}
```

Le niveau de tout ce qui est payé est le niveau de la réserve dont il provient : le `level` propre d'une réserve, une valeur lue sur la fiche de son porteur, quand elle en indique un (les emplacements de pacte de 5e, lancés au niveau d'emplacement de l'occultiste), et sinon sa place dans son groupe, la première réserve étant de niveau 1. Un sort du `spellcasting` d'une créature, ou d'un objet dont le `use` fixe un `level`, compte à ce niveau. Tout autre élément qui n'a rien coûté, ou provient d'une réserve sans groupe, est de niveau 0 : tout contre de ce genre l'arrête donc. Le test utilise les dés du combat et les modificateurs d'états du combattant qui réagit sur les tests ; un combat `dice-pool` n'a pas de DD à atteindre et refuse `above`. Une créature sans fiche écrit son test `{ "const": n }`. Quand une réaction tente d'arrêter une action de niveau supérieur, le journal indique le niveau et le jet, puis la ligne habituelle si elle réussit. Sans `above`, une action de niveau supérieur n'est pas arrêtée, et le coût de la réaction reste dépensé.

**Le moment après un coup au but.** Écris Shield, une parade (Parry) ou Uncanny Dodge comme une entrée `hit`. L'attaque se met en pause après son jet, et la cible est interrogée avant tout dégât. La réaction compte contre cette attaque. Les dés ne sont pas relancés : le même jet est comparé à la nouvelle défense de la cible. Un état qui augmente la défense peut donc transformer le coup au but en échec, et une face naturelle qui touche toujours touche encore. Une réaction peut appliquer un état qui dure une attaque (`endsAfter: "attacked"`). Il couvre cette attaque, dégâts compris, puis prend fin. Pour exprimer "réduire de moitié les dégâts de cette attaque", applique `resist-all` pour une attaque.

```json
"mechanics": {
  "kind": "buff",
  "targets": "self",
  "budget": "reaction",
  "reaction": { "on": "hit" },
  "applies": [{ "condition": "shielded", "duration": { "rounds": 1, "at": "turn-start" } }]
}
```

L'attaque reprend là où elle s'est arrêtée : le reste de ses cibles et, pour une action de créature faite d'autres actions, le reste de ses parties. Chaque jet qui touche un combattant possédant une telle réaction se met en pause de la même façon, et un combat sauvegardé pendant que la fenêtre est ouverte se recharge dans le même état. Une attaque faite à l'intérieur d'une fenêtre (une action distinctive ou une réaction) ne se met pas en pause, mais une frappe sur quelqu'un qui s'éloigne, si (Capability API 1.243). À l'ouverture de la fenêtre, le journal montre le jet et la défense à laquelle il a été comparé. Si la réaction a changé la défense, le journal indique aussi si l'attaque rate désormais. Les adversaires joués par Engine n'utilisent une réaction qui augmente la défense que si elle transforme le coup au but en échec.

Un package qui nomme un moment nécessite Capability API 1.33, et un package qui utilise `used` ou `against` nécessite 1.44. Un package qui attend `hit` nécessite 1.46.

<a id="answering-one-spell-or-only-some-blows"></a>

### Répondre à un sort ou seulement à certains coups

**Répondre à un sort par son nom** (Capability API 1.117). `against` peut nommer des `entries` sous la forme `<catalog>/<entry>` à côté de `catalogs`, et une correspondance avec l'un ou l'autre déclenche la réaction. `also` propose la même réaction à jusqu'à trois autres moments, chacun avec son propre `against`. Le `noDamageFrom` d'un état écarte entièrement de son porteur les dégâts de ces entrées tant qu'il dure, quel que soit leur type. Le Shield de 5e se prend quand une attaque touche et quand Magic Missile vise son lanceur, et sous son effet Magic Missile ne fait rien :

```json
"reaction": {
  "on": "hit",
  "also": [{ "on": "aimed", "against": { "entries": ["spells/magic-missile"] } }]
}
```

```json
{
  "condition": "shielded",
  "modifiers": [{ "to": "defense", "flat": 5 }],
  "noDamageFrom": ["spells/magic-missile"]
}
```

Seul le premier moment peut annuler : une réaction qui annule n'a donc pas d'`also`. Le catalogue qu'une entrée nomme doit être un catalogue de l'ensemble. Un nom absent de ce catalogue ne déclenche jamais la réaction. Le journal affiche les dégâts ainsi évités comme une immunité.

**Ne répondre qu'à certains coups** (Capability API 1.118). Un moment `hit` peut indiquer `"blow": "melee"` ou `"blow": "ranged"`. Un coup est au corps à corps tant que sa cible se tient à portée d'allonge de l'arme : une dague lancée de loin est donc à distance, et la même dague utilisée à côté de sa cible est au corps à corps. Une arme qui a une allonge et pas de portée est toujours au corps à corps, et une arme qui a une portée et pas d'allonge est toujours à distance. Dans un combat sans plateau, une arme qui a une allonge compte comme une arme de corps à corps. `"seesSource": true`, sur n'importe quel moment sauf `falls`, ne propose la réaction que si son porteur voit celui qui a causé le moment. Il faut une ligne de vue entre eux sur le plateau (sans plateau, tout le monde voit tout le monde). Un combattant qui a utilisé l'action standard Hide ne peut pas être vu avant le début de son prochain tour ou, avec `combat.hiding`, aussi longtemps que l'indique [Se cacher et chercher](ruleset-mechanics.md#hiding-and-searching). Le Parry de 5e utilise les deux :

```json
"reaction": { "on": "hit", "blow": "melee", "seesSource": true }
```

Les deux clés peuvent aussi s'écrire sur un moment de `also`, et `blow` seulement sur un moment `hit`, `aimed` ou `attacked`.

<a id="falls-allies-targets-and-turn-starts"></a>

### Chutes, alliés, cibles et débuts de tour

**Rattraper une chute** (Capability API 1.124). Une réaction sur `falls`, y compris dans `also`, répond à une créature qui tombe d'un rebord ou à un volant forcé de redescendre au sol, avant que la chute n'inflige des dégâts ou ne la mette à terre. Sa portée et le camp qu'elle vise sont vérifiés par rapport à celui qui tombe, et son effet s'applique à cette créature. Pour Feather Fall, donne ces mécaniques à l'entrée et déclare `feather_falling` dans les états vivants de la fiche :

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 60,
  "budget": "reaction",
  "cost": [{ "pool": "slots_1", "amount": 1 }],
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

Son entrée `combat.conditions` s'écrit `{ "condition": "feather_falling", "fallsSafely": true }`. Tant qu'il dure, cet état empêche les dégâts de chute et l'état à terre qu'une chute appliquerait ; il ne retire pas un état qui a causé la chute. Utilise `targets: "self"` pour une réaction qui ne couvre que la chute du lanceur lui-même. Une chute n'a pas d'entrée source : sa réaction ne peut donc porter ni `cancels`, ni `blow`, ni `seesSource`, ni `against`. Une entrée à cible unique interroge sur chaque chute séparément. L'état n'affecte que l'atterrissage. Engine ne suit pas une descente ralentie.

**Répondre pour une autre créature** (Capability API 1.131). `for` vaut `self` par défaut ; `ally` exclut le porteur, tandis que `any` l'inclut. Les deux interrogent les porteurs du camp de la cible situés dans la distance `within` exigée, dans l'unité de distance du catalogue, et seulement sur `aimed` ou `hit`. Ces clés fonctionnent aussi sur chaque moment `also`. `seesSource` exige toujours de voir l'attaquant. Dans cet exemple, Protection applique `own-attacks-disadvantage` à la source avant que les dés d'attaque ne soient lancés. Sa durée `this-action` prend fin quand l'action se résout ou est annulée. Sans portée explicite vers la source, la réaction d'un témoin peut atteindre cette source ; `within` mesure la distance jusqu'à la créature protégée. Déclare `protected_attack` sur la fiche et donne cet effet à son état de combat :

```json
{
  "kind": "debuff",
  "targets": "enemy",
  "budget": "reaction",
  "reaction": { "on": "aimed", "for": "ally", "within": 5, "at": "source", "seesSource": true },
  "applies": [{ "condition": "protected_attack", "duration": "this-action" }]
}
```

**Appliquer la réaction à la cible.** `at: "target"` applique la réaction à la créature attaquée, tandis que `source` reste l'attaquant. Dans cet exemple de Shield Guardian, le porteur de l'amulette est un allié à 5 ou moins, et `parrying` accorde `+2` de défense. Après la réaction, le coup en pause est vérifié contre la nouvelle défense de cet allié :

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 5,
  "budget": "reaction",
  "reaction": { "on": "hit", "for": "ally", "within": 5, "at": "target" },
  "applies": [{ "condition": "parrying", "duration": "this-action" }]
}
```

**Au début d'un tour.** `on: "turn-start"` interroge quand une créature du camp visé par l'entrée commence son tour à sa portée, avant que cette créature n'agisse. Cette créature est la `source`. Une entrée nuisible réagit à l'autre camp, et une entrée utile à son propre camp. Elle ne peut porter ni `cancels`, ni `blow`, ni `against`, ni `upTo`. L'action de créature Unnerving Mask demande une sauvegarde de Sagesse ; une durée d'un round comptée sur les tours de la créature affectée dure pendant ce tour et expire à sa fin (laisse `of: "source"` de côté) :

```json
{
  "id": "unnerving_mask",
  "name": "Unnerving Mask",
  "range": 30,
  "budget": "reaction",
  "reaction": { "on": "turn-start", "at": "source", "seesSource": true },
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "negates" },
  "applies": [{ "condition": "frightened", "duration": { "rounds": 1 } }]
}
```

**Annuler sur une sauvegarde.** `cancelSave: { save, dc }` exige `cancels` ; le porteur lance avec ses modificateurs de sauvegarde habituels. Une réussite annule, un échec laisse l'action d'origine se résoudre, et dans les deux cas la réaction est dépensée. `against.actions` nomme de une à douze actions de bloc de statistiques, en comparant le nom entier sans tenir compte de la casse (80 caractères au plus chacun). Rock Catching représente le fait d'attraper le rocher en annulant toute l'attaque, dégâts compris, plutôt que ses seuls dégâts contondants. Les identifiants de sauvegarde sont ceux de ton ensemble (`dex` ici ; `dex_save` dans l'exemple 5e fourni) :

```json
{
  "on": "aimed",
  "cancels": true,
  "cancelSave": { "save": "dex", "dc": 10 },
  "against": { "actions": ["Rock"] }
}
```

**Rattraper plusieurs chutes.** Une entrée `falls` avec un `targetCount` supérieur à un peut cibler toutes les créatures admissibles qui tombent à cause d'un même coup ou d'un même effet, à portée et dans le camp qu'elle vise. Le menu et le directeur prennent par défaut toutes les créatures admissibles jusqu'au nombre indiqué, les plus proches d'abord ; le joueur peut modifier la sélection. Une chute ultérieure est un événement séparé. Feather Fall utilise le même état `fallsSafely` que ci-dessus :

```json
{
  "kind": "buff",
  "targets": "ally",
  "targetCount": 5,
  "range": 60,
  "budget": "reaction",
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

<a id="not-yet"></a>

## Pas encore

Engine ne fait pas ce qui suit, et ton ensemble de règles ne doit donc pas prétendre le contraire. Si tes règles ont besoin de l'une de ces possibilités, ou de toute autre chose qu'Engine ne sait pas encore faire, [ouvre une issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) sur le dépôt de Marinara Engine et indique ce dont tes règles ont besoin.

- **Le plateau a des limites.** Une créature volante ne peut pas traverser une case solide, quelle que soit sa hauteur, sauf si le `passesObjects` d'un état le lui permet. Une créature n'est déplacée que par sa propre marche, celle d'une monture, une téléportation, ce qui la pousse (une confrontation, une entrée, l'action d'une créature, une zone ou un événement de plateau) et quiconque la traîne ou la porte.
- **Le jet d'une confrontation n'ouvre aucune fenêtre.** Ce jet ne permet pas de réaction, mais une chute ou des dégâts qu'elle provoque le permettent.
- **Une entrée ne peut attendre que huit moments**, `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` et `attacked` (voir Fenêtres, ci-dessus). Une entrée ne peut demander que ces moments. Les autres fenêtres, comme quelqu'un qui s'éloigne et la pause entre deux tours, sont ouvertes par le combat lui-même. Il n'existe pas de moment pour un jet de sauvegarde ou une mort.
- **Les fenêtres s'enchaînent rarement.** Le combat n'a qu'une fenêtre à la fois, donc presque rien de ce qui se fait à l'intérieur d'une fenêtre n'en ouvre une autre : les dégâts d'une réaction n'ouvrent aucune autre fenêtre, et une attaque faite comme réaction ou action distinctive ne se met pas en pause quand elle touche. Les exceptions sont une entrée de catalogue utilisée comme réaction, à laquelle l'autre camp peut répondre (un contre peut donc être contré), une frappe sur quelqu'un qui s'éloigne, qui se met en pause quand elle touche, et une incantation légendaire, une action de repaire ou une action préparée, qui ouvrent des fenêtres comme pendant un tour. Une chute à laquelle on peut répondre, causée pendant une fenêtre, est retenue jusqu'à la fermeture de celle-ci, puis interrogée à son tour.
- **Seul un jet d'attaque est un coup au but.** Ce qui inflige des dégâts sans jet d'attaque (des fléchettes qui touchent automatiquement, une zone contre laquelle chacun fait une sauvegarde) n'ouvre aucun moment `hit`.
- **Les modificateurs de dégâts ne s'appliquent qu'aux coups d'attaque.** Une réaction peut placer un modificateur de dégâts sur son porteur ou réduire de moitié les dégâts reçus avec `resist-all` ; les modificateurs de dégâts ne modifient jamais un effet fondé uniquement sur une sauvegarde, sauf s'ils définissent `alsoUnrolled`.
- **Rien n'est remboursé.** Le coût d'une action annulée reste dépensé.
- **Les `modifiers` d'un état ne peuvent modifier que ces valeurs :** la défense, les jets d'attaque, les attaques contre son porteur, les sauvegardes, la difficulté des sauvegardes que son porteur impose, les tests, les tests pour trouver son porteur, la vitesse, le maximum de santé, les dégâts infligés et les dégâts subis. La même liste s'applique aux niveaux et aux effets d'objets. Les modificateurs de dégâts ne modifient que les coups d'attaque ; ils ne s'ajoutent aux dégâts fondés sur une sauvegarde ou aux coups automatiques que s'ils définissent `alsoUnrolled`. Les autres clés d'un état (voir [Mécaniques des entrées des ensembles de règles](ruleset-mechanics.md)) modifient davantage, comme les valeurs d'attribut et la taille.
- **Une créature écrite en nombres simples n'a pas de piste de blessures.** Dans un ensemble de règles dont la santé est une piste, cette créature perd toujours des points. Donne-lui une `sheet` pour que les coups marquent des cases, après application de ses propres `resist`, `vulnerable` et `immune`.
- **Un effet supplémentaire s'applique automatiquement.** `on` n'a qu'une valeur, `hit` : le premier coup au but admissible de la période l'applique, sans jamais te demander si tu souhaites l'utiliser.
- **L'initiative que les attaques modifient a des limites.** Un coup qui dépense ne lance que le nombre d'initiative : aucune arme ne le modifie, pas même son `floor`. Seule l'absorption de la cible réduit un coup qui prend, et seule sa dureté arrête un coup qui dépense. Un effondrement prend fin après un nombre fixe de tours, quelle que soit la distance à laquelle le nombre est tombé sous le seuil. Une attaque faite dans une fenêtre (une frappe sur quelqu'un qui s'éloigne, une réaction ou une action distinctive) utilise le premier style.
- **Un adversaire inventé n'absorbe rien et n'a pas de dureté.** Une créature que le Game Master invente pour un combat en simples nombres est limitée à ton échelle de menace, qui ne dit rien de l'absorption ni de la dureté ; elle n'a donc ni l'une ni l'autre. Une créature écrite comme `sheet` lit les deux sur sa fiche.
