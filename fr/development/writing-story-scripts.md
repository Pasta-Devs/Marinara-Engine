# Écrire des scripts d'histoire Game Mode

> **Note :** Les scripts d'histoire appartiennent aux parties Overworld, qui ne sont pas encore disponibles. Cette page est destinée aux développeurs ; elle est exclue de la documentation intégrée et de Professor Mari. Voir [Parties Overworld (non disponibles)](overworld-games.md).

Un script d'histoire oriente le déroulement d'une partie Game Mode : des scènes qui se jouent quand l'équipe arrive quelque part, des choses que le Game Master (le maître du jeu) doit faire une fois une condition remplie, des objectifs que le joueur suit dans le journal, et des moments de l'histoire que le Game Master peut déclencher lui-même. Écris-en un si tu crées des mondes pour d'autres. Pour jouer dans un monde qui a une histoire, consulte [Créer un monde](overworld-games.md#making-a-world).

Un script d'histoire, ce sont des données, pas du code. Le moteur ne l'exécute jamais. Le moteur le vérifie par rapport au monde auquel il est destiné, le joue tour par tour et refuse tout ce qui ne convient pas.

Avant de commencer, il te faut un monde auquel rattacher l'histoire, ainsi que les identifiants de ses lieux et de ses personnes. Enregistrer une histoire passe par l'API de la partie : tu dois donc être à l'aise pour envoyer une requête JSON ; consulte [Essayer une histoire](#try-a-story).

## Où se trouve une histoire

Une histoire appartient à un seul monde. Elle nomme les lieux et les personnes de ce monde : elle n'a donc de sens qu'avec le monde pour lequel elle a été écrite (sa graine, sa description et ses modifications manuelles).

- Dans un **fichier de monde** (`.world.json`), comme clé `story` de premier niveau à côté de `world`. Une version du moteur qui ne connaît pas les histoires lit quand même le monde.
- Dans le **pack de carte** d'une Experience : chaque fichier de monde peut porter son histoire, et une nouvelle partie la reprend avec la carte. Consulte [Packages d'agents et de capacités optionnels](optional-agent-packages.md).
- Dans un monde gardé dans la bibliothèque, hors de toute partie : `GET`, `PUT` et `DELETE /api/game-worlds/:id/story`, comme pour une partie. Une nouvelle partie lancée depuis ce monde emporte l'histoire avec elle.
- Dans une partie, une fois lancée : `GET`, `PUT` et `DELETE /api/game/:chatId/story` lisent, enregistrent et suppriment l'histoire. Un enregistrement est vérifié par rapport au monde de la partie, modifications manuelles comprises, et les modifications manuelles qui retireraient un élément nommé par l'histoire sont refusées.

Dans la configuration d'une nouvelle partie, une histoire lue depuis un fichier ou un pack de carte est conservée tant que la graine et la description du monde restent inchangées.

## La structure

```json
{
  "storyVersion": 1,
  "flags": [],
  "directions": [],
  "events": [],
  "cutscenes": [],
  "fights": [],
  "endings": [],
  "knowledge": []
}
```

La plus petite histoire qui fonctionne a un drapeau et un événement. Celle-ci transmet une indication au Game Master lors de sa première réponse :

```json
{
  "storyVersion": 1,
  "flags": [{ "id": "met_guide", "kind": "bool", "initial": false }],
  "events": [
    {
      "id": "welcome",
      "when": { "on": "start" },
      "do": [{ "tell": "Open with a guide waiting at the gate." }, { "set": "met_guide", "value": true }]
    }
  ]
}
```

Les identifiants comptent de 1 à 40 lettres minuscules, chiffres, `_` ou `-`, et sont uniques dans leur liste. Une histoire contient au plus 256 drapeaux, 64 consignes, 256 événements, 64 cinématiques, 32 combats, 16 fins et 600 entrées de connaissance. Aucun de ses textes ne peut contenir de saut de ligne, de crochets ni `{{`, et les noms écrits dans une balise (un groupe, un arrière-plan) ne peuvent pas contenir de guillemet double : aucun texte de l'histoire ne peut donc être confondu avec une balise du Game Master.

### Drapeaux

Un drapeau est une valeur que l'histoire enregistre : `"bool"` (vrai ou faux) ou `"number"`.

```json
{ "id": "trust", "kind": "number", "initial": 0, "gm": true, "note": "How far the town trusts the party" }
```

- `gm: true` permet au Game Master de le définir (voir [Les balises du Game Master](#the-game-masters-tags)) ; `note` lui explique ce que signifie le drapeau.
- Les drapeaux sont cachés au joueur. Avec `quest`, un drapeau devient un **objectif de quête** dans le journal :

```json
{
  "id": "favours",
  "kind": "number",
  "initial": 0,
  "quest": { "title": "Favours", "text": "Do the town three favours", "goal": 3 }
}
```

Un drapeau numérique peut avoir un `min` et un `max` : chaque `set` et `add` le maintient dans ces limites, y compris les balises du Game Master lui-même. Un score d'approbation reste donc entre -10 et 10, quel que soit le nombre d'événements qui l'augmentent. Son `initial` doit respecter ces limites.

```json
{ "id": "approval", "kind": "number", "initial": 0, "min": -10, "max": 10, "gm": true }
```

Un objectif oui/non est atteint quand son drapeau est vrai ; un objectif numérique, quand son drapeau atteint son `goal` (1 s'il n'est pas indiqué). Quand un `goal` est écrit, le journal montre où en est la progression. Un objectif avec `"hidden": true` reste masqué dans le journal jusqu'à ce qu'un événement le montre.

#### Horloges

Un drapeau numérique peut être une **horloge** que le joueur voit se remplir : un cercle de 2 à 12 segments, dont un se remplit par point, affiché dans le HUD de la partie et l'onglet World (monde), avec son titre et ce qui arrive lorsqu'il est plein.

```json
{
  "id": "reeve",
  "kind": "number",
  "initial": 0,
  "gm": true,
  "clock": { "title": "The Reeve's patience", "segments": 6, "full": "The Reeve sends his men." }
}
```

Définis sa valeur, ajoute-lui des points et teste-la dans les conditions comme tout drapeau numérique. À chaque tour, le Game Master reçoit l'état des horloges. Quand une horloge se remplit, il reçoit une seule fois les indications sur ce qu'il doit faire arriver : au même tour si un événement l'a remplie, ou au tour suivant si sa propre balise l'a remplie. Une horloge avec `"hidden": true` reste cachée jusqu'à ce qu'un événement la montre avec `show`.

### Consignes

Une consigne est une instruction permanente donnée au Game Master, en vigueur tant que ses conditions sont remplies :

```json
{ "id": "wary", "text": "The town is wary of strangers.", "if": [{ "flag": "trust", "is": "<", "value": 2 }] }
```

### Conditions

`{ "flag": "<id>", "is": "=" | "!=" | ">" | ">=" | "<" | "<=", "value": <value> }`. Toutes les conditions d'une liste `if` doivent être remplies. Un drapeau oui/non ne se compare qu'avec `=` ou `!=`.

`{ "party": "<person id>", "is": "in" | "out" }` demande si une personne du monde voyage actuellement avec l'équipe, par exemple un compagnon recruté par l'histoire.

`{ "partySize": { "is": "=" | "!=" | ">" | ">=" | "<" | "<=", "value": <1 to 32> } }` vérifie la taille de l'équipe : le personnage du joueur et chaque compagnon qui voyage avec lui, sauf ceux qui ne combattent jamais. Cette condition n'est remplie que si le moteur connaît la taille de l'équipe.

`{ "any": [<condition>, <condition>, ...] }` est remplie dès qu'une de ses 2 à 8 conditions l'est. Utilise-la pour une logique "ou" dans un seul événement au lieu d'en écrire deux.

```json
"if": [{ "any": [{ "flag": "won_granary", "is": "=", "value": true }, { "party": "p11-3", "is": "in" }] }]
```

### Connaissances

Les connaissances sont ce que les personnes savent et disent sur elles-mêmes, les autres et l'univers, et elles peuvent évoluer avec l'histoire. Chaque entrée est transmise au Game Master comme quelque chose que cette personne peut dire si le sujet se présente, lors d'un tour où :

- ses conditions sont remplies,
- sa `person` est dans la scène : nommée dans la dernière réponse ou le message du joueur, ou voyageant avec l'équipe,
- et, si elle a des `keys`, l'une d'elles y est aussi mentionnée. Une entrée sans personne a besoin de mots-clés et n'est sélectionnée que par eux.

Au plus 12 entrées sont transmises au Game Master à chaque tour. Les entrées des personnes nommées dans la scène viennent d'abord, puis les entrées sans personne sélectionnées par leurs mots-clés, puis celles des compagnons qui ne font que voyager avec l'équipe. Dans chaque catégorie, les places sont réparties équitablement entre les personnes, pour qu'un compagnon avec de nombreuses entrées n'écarte jamais les autres. Deux des 12 places sont toujours réservées aux compagnons qui voyagent avec l'équipe, même si la scène est chargée, et réparties de la même façon.

```json
"knowledge": [
  { "id": "hob-self", "person": "p3-4", "text": "Hob was a miller's boy before the year stopped." },
  { "id": "hob-mill", "person": "p3-4", "if": [{ "flag": "act", "is": ">=", "value": 2 }],
    "text": "Since the second act, Hob is afraid of the mill." },
  { "id": "hob-bells", "person": "p3-4", "keys": ["bells"], "text": "Hob thinks the bells are a lie." },
  { "id": "wheel", "keys": ["mill", "millwheel"], "text": "The mill's wheel has not turned in a hundred autumns." }
]
```

Un script contient jusqu'à 600 entrées. Les entrées de chaque personne sont choisies dans l'ordre du script : place donc les plus importantes en premier.

### Événements

Un événement est quelque chose qui se produit : quand son déclencheur survient et que ses conditions sont remplies, il exécute ses actions.

```json
{
  "id": "gates",
  "when": { "on": "arrive", "place": "p11" },
  "if": [{ "flag": "banished", "is": "=", "value": false }],
  "do": [{ "cutscene": "gates" }, { "set": "arrived", "value": true }, { "show": "key" }]
}
```

Un événement ne se produit qu'une fois, sauf s'il a `"repeat": true` (que `start`, `turn` et `day` ignorent). Au plus 32 événements se produisent en un tour, chacun une fois au plus, dans l'ordre où le script les liste.

**Déclencheurs** (`when.on`), tous lus dans ce que la partie a enregistré :

| Déclencheur | Se déclenche |
| --- | --- |
| `start` | À la première réponse de la partie. |
| `turn` | À la réponse numéro `turn` du Game Master sur l'ensemble de la partie, toutes sessions confondues, ou après. |
| `day` | Dès que le jour du monde (qui avance avec le temps que fait passer le Game Master et avec les trajets) atteint `day` ou plus. |
| `arrive` | Tant que l'équipe se trouve dans `place` (un identifiant de lieu) ou dans un lieu qu'il contient, après y être arrivée en y commençant la partie, par un trajet sur la carte du monde, par une visite en ville ou parce que le Game Master nomme ce lieu. Avec `repeat`, de nouveau chaque fois qu'elle y revient d'ailleurs. |
| `meet` | Dès qu'une réponse a nommé `person` (un identifiant de personne comme `p11-3`, ou `p11-e1` pour une personne ajoutée à la main) par son nom complet. Avec `repeat`, de nouveau pour chaque réponse qui la nomme. Seules les réponses de cette session sont lues pour trouver les noms. |
| `deed` | Dès que le monde a enregistré un acte de l'équipe, du type `deed`, et à `place` si ce champ est indiqué. Avec `repeat`, de nouveau pour chaque réponse qui en enregistre un. |
| `fight` | Quand un combat se termine par `outcome` : `victory`, `defeat` ou `flee`. Avec `fight` (un des combats du script), seulement si ce combat précis s'est terminé ainsi. Il doit s'agir du combat lancé par la dernière réponse du Game Master, par l'action `fight` de l'histoire ou par le déclenchement d'un événement `gm` par le Game Master. Une bataille **Narrated** ne donne aucun résultat et n'en déclenche donc aucun. |
| `leave` | Quand l'équipe quitte `place` (un identifiant de lieu) et tous les lieux qu'il contient : par un trajet, une visite, un lieu que nomme le Game Master ou le `move` de l'histoire, dans la dernière réponse ou pendant ce tour. Avec `repeat`, de nouveau à chaque départ. |
| `broke` | Quand un combat a brisé l'élément de décor nommé `prop` (la comparaison du nom ignore la casse). Seul un élément de décor peint sur l'un des champs de bataille du monde peut être nommé. |
| `flags` | Quand ses conditions sont remplies. Avec `repeat`, de nouveau chaque fois qu'elles redeviennent vraies après avoir été fausses. |
| `gm` | Seulement quand le Game Master le déclenche (l'événement doit avoir `"gm": true`). |
| `rest` | Après une réponse pendant laquelle l'équipe s'est reposée : un `[sheet: op="rest"]` accepté dans la réponse du Game Master, du repos de l'ensemble de règles nommé par `rest` (son identifiant ou son libellé, comme `long`) ou de n'importe quel repos. |
| `travel` | Lors d'un tour où l'équipe part d'un lieu vers un autre, depuis l'intérieur de `from` et vers l'intérieur de `to` si ces champs sont indiqués. |
| `idle` | Après `turns` réponses consécutives sans rien : aucun événement d'histoire, trajet ni combat. |
| `step` | Quand un trajet passe sur la case `x`, `y` (comptée à partir de 0 depuis le coin supérieur gauche) de `place` : la ville d'une agglomération (le chemin d'une visite, de porte à porte) ou la carte d'un lieu faite à la main (un trajet sur celle-ci). La case doit être accessible à pied pour l'équipe : dans une ville, un sol relié à la place qui n'est pas une parcelle libre (l'histoire peut construire sur ces parcelles) ; sur une carte, un sol accessible depuis son entrée. Une carte générée n'a pas de cases à nommer. Avec `repeat`, de nouveau à chaque tour dont le trajet passe dessus. |

Les modifications manuelles qui retirent la case d'un événement step (un bâtiment posé dessus, le sol d'une carte muré) sont refusées à l'enregistrement, avec le nom de l'événement.

Un événement `meet` répétable dont la propre scène nomme cette personne, ou un événement `deed` répétable qui accomplit l'acte qu'il attend, se déclencherait lui-même à chaque tour : le moteur le refuse donc.

**Actions** (`do`) :

| Action | Effet |
| --- | --- |
| `{ "set": "<flag>", "value": <value> }` | Définit un drapeau. |
| `{ "add": "<flag>", "amount": <number> }` | Ajoute une quantité à un drapeau numérique. |
| `{ "tell": "<text>" }` | Demande quelque chose au Game Master, une seule fois, pendant ce tour. |
| `{ "cutscene": "<id>" }` | Joue une cinématique. |
| `{ "show": "<flag>" }` | Montre dans le journal un objectif de quête caché. |
| `{ "world": { "deed": "<kind>", "group": "...", "with": "...", "place": "<place id>", "who": "..." } }` | Enregistre un acte dans le monde. Il est traité de la même façon qu'un acte consigné par le Game Master. |
| `{ "give": { "item": "<catalog/entry or a name>", "count": 1, "who": "...", "summary": "..." } }` | Donne un objet : un des objets de l'ensemble de règles de la partie par son identifiant, ou un autre par son nom (avec `summary` pour le décrire), dans le sac du joueur ou du membre de l'équipe nommé par `who`. Il est ajouté de la même façon qu'un objet donné par le Game Master : les règles de l'inventaire s'appliquent. Un identifiant absent de l'ensemble de règles de la partie est refusé, avec la raison dans la réponse. |
| `{ "fight": "<fight id>" }` | Lance un des combats du script. Le Game Master reçoit pour consigne de l'amener dans le récit, et le combat qui suit a les adversaires de l'histoire. Dans une partie avec des batailles **Narrated**, le Game Master raconte dans l'histoire le combat contre ces adversaires. |
| `{ "move": "<place id>" }` | Place l'équipe dans un lieu du monde, comme un trajet ; un événement `arrive` ainsi déclenché se produit pendant le même tour. |
| `{ "ending": "<ending id>" }` | Termine la partie avec une des fins du script : sa scène se joue, le Game Master conclut sur son épilogue, puis le joueur voit la fin et peut terminer la session. Rien d'autre ne se produit dans l'histoire après cela. |
| `{ "music": "<track id>" }` ou `{ "music": null }` | Lance une piste de son Experience à la place de la musique du lieu, jusqu'au prochain changement. `null` rétablit la musique du lieu. La piste doit faire partie de `music` dans le pack de carte. |
| `{ "recruit": "<person id>" }` | Fait entrer un compagnon de son Experience dans l'équipe, avec sa fiche pour l'ensemble de règles de la partie. Le Game Master reçoit pour consigne de montrer son arrivée. |
| `{ "dismiss": "<person id>" }` | Retire un compagnon de l'équipe. |
| `{ "season": { "place": "<place id>", "to": "winter" } }` | Maintient un lieu, et tous les lieux qu'il contient, dans une saison quelle que soit la date ; sans `place`, le monde entier. `"to": null` le ramène aux `seasons` propres au script, ou à la saison de la date. |
| `{ "sheet": { "condition": "<id>", "state": "on" }` ou `{ "sheet": { "track": "<id>", "by": 1, "upTo": 3 } }` | Applique un état de fiche à chaque membre de l'équipe ou le retire (`"off"`), ou déplace une piste de la fiche de chacun en s'arrêtant à `upTo` : le froid de Rime Edge qu'aucun repos ne soigne, via un état dont l'état de combat a `cannot-heal-nonmagical`. Quand le moteur déclenche l'événement, la modification est appliquée avec la réponse qu'il écrit. Quand le Game Master le déclenche, la modification est appliquée au tour suivant. |

Toute action peut avoir son propre `if` : elle n'est exécutée que si ses conditions sont remplies au moment où l'événement l'atteint, après les actions précédentes de cet événement. Un seul événement peut donc se ramifier.

```json
"do": [
  { "add": "approval", "amount": 2 },
  { "tell": "Hob warms to the party.", "if": [{ "flag": "approval", "is": ">=", "value": 5 }] },
  { "tell": "Hob keeps his distance.", "if": [{ "flag": "approval", "is": "<", "value": 5 }] }
]
```

Le moteur consigne les actions exécutées au déclenchement de l'événement. Les scènes et demandes d'un événement `gm` arrivent donc au tour suivant en fonction des actions exécutées quand le Game Master l'a marqué.

Un compagnon est une personne marquée comme telle dans le fichier de personnes du pack (voir les personnes du pack de carte dans [Packages d'agents et de capacités optionnels](optional-agent-packages.md)).

Parmi les événements `rest`, `travel` et `idle` qui pourraient se produire pendant un même tour, un seul se produit : celui dont la `priority` est la plus élevée (un entier de -100 à 100, 0 si elle est omise ; le premier du script en cas d'égalité). Ainsi, le récit d'un compagnon au feu de camp, une dispute entre deux compagnons sur la route ou la visite d'un compagnon au joueur à une heure calme ne s'accumulent jamais. Avec une condition `party`, une telle scène ne se produit que si ces compagnons voyagent avec l'équipe.

### Expositions

Une exposition désigne les effets d'un lieu sur l'équipe au fil du temps. Par exemple, un champ de lumière de midi peut fatiguer les voyageurs hors combat, comme la règle de lumière d'un plateau le fait pendant un combat :

```json
"exposures": [
  { "id": "noonfield", "place": "e9", "label": "Noonfield's light", "hours": 1,
    "tracks": [{ "track": "exhaustion", "by": 1 }], "applies": ["sunstruck"],
    "if": [{ "flag": "darkness_carried", "is": "=", "value": false }],
    "tell": "The light presses on them; darkness would be a mercy." }
]
```

Selon l'horloge de la partie : le premier tour où l'équipe se trouve dans `place` (ou à l'intérieur) et où `if` est rempli lance l'exposition. Chaque tour suivant compte combien d'heures (`hours`) s'y sont écoulées depuis. Chaque fois que cette durée passe, le moteur déplace les `tracks` de `by` et applique les états `applies` à chaque membre de l'équipe, avec ses propres commandes de fiche appliquées avec celles de la réponse, et en informe le Game Master (avec `tell`). Quitter le lieu, ou ne plus remplir `if`, met fin à l'exposition ; elle repart de zéro la fois suivante. Elle est consignée une seule fois dans la réponse (`[story: exposure="<id>" ...]`).

Une modification de piste peut avoir un maximum : `{ "track": "exhaustion", "by": 1, "upTo": 3 }` ne la fait jamais dépasser 3 et ne modifie jamais une piste déjà au-delà de 3. Une exposition peut demander un jet de sauvegarde au lieu de toucher tout le monde, de la même forme que le `save` de la règle de lumière d'un plateau de combat :

```json
"save": { "save": "con_save", "difficulty": 12, "against": { "conditions": ["noon_light"] } }
```

À chaque application, le moteur lance cette sauvegarde pour chaque membre de l'équipe à partir de sa propre fiche ; seuls ceux qui échouent subissent ses pistes et ses états, chacun avec sa propre commande de fiche. `against` désigne ce contre quoi la sauvegarde est faite : un modificateur de sauvegarde limité à cette menace compte hors combat comme en combat. Ainsi, un chapeau de paille d'une surcouche avec `{ "to": "saves", "mode": "advantage", "against": { "conditions": ["noon_light"] } }` donne l'avantage à son porteur. Le Game Master reçoit les réussites et les échecs, avec les totaux.

Avec `"sparedByShade": true`, une source d'ombre portée allumée par n'importe quel membre de l'équipe empêche l'exposition, comme lorsque `if` n'est pas rempli : un objet dont la `light` portée ou transportée a `"shade": true` (la Lantern of Dusk de la démonstration), uniquement lorsqu'il est allumé s'il possède un interrupteur. L'allumer met fin à l'exposition ; l'éteindre la fait repartir de zéro.

### Terrain retenu

Un terrain retenu est un lieu où la mort est suspendue, comme la vallée de l'Experience de démonstration :

```json
"heldGround": [
  { "id": "valley", "place": "p0", "label": "The Held Autumn", "condition": "felled",
    "marks": [{ "track": "owing", "by": 1 }],
    "if": [{ "flag": "year_turned", "is": "=", "value": false }],
    "tell": "Nobody here has died in forty years." }
]
```

Tant que l'équipe se trouve dans `place` (ou à l'intérieur ; le monde entier si ce champ est omis) et que `if` est rempli, un combat par ensemble de règles commencé là se joue sur Held Ground (terrain retenu) : quiconque atteint zéro point de santé est abattu à la place. Un personnage abattu est hors combat, stable et n'agonise jamais. Il se relève plus tard, sauf s'il a été abattu par quelque chose qui fauche les personnages abattus. `condition` s'applique aux abattus et les pistes `marks` de chaque personnage abattu avancent (une marque de dette, Owing). La première entrée dont les conditions sont remplies s'applique. L'histoire consigne l'arrivée et le départ de l'équipe (`[story: held="<id>" ...]` ; un départ consigne un identifiant vide) et en informe chaque fois le Game Master (avec `tell`) ; à chaque tour où le terrain reste retenu, le Game Master reçoit un rappel de ce que cela signifie.

Le terrain retenu peut prendre fin, par exemple au passage à l'année suivante dans la démonstration. Son `release` définit ce qui se passe alors :

```json
"release": { "felled": "die", "owing": { "track": "owing", "bonus": { "flag": "hymn_bonus" } } }
```

`felled` indique le sort de ceux qui sont abattus : ils meurent (`"die"`, par défaut), ou tombent et commencent à agoniser selon la règle propre à l'ensemble de règles (`"down"`). `owing` fait lancer à chaque membre de l'équipe une sauvegarde contre la mort de l'ensemble de règles par marque sur `track` (la première piste marquée du terrain retenu si elle est omise), avec `bonus` ajouté à chaque jet (un nombre, ou un drapeau numérique lu au moment de la libération), jusqu'à épuisement des marques ou jusqu'à ce que le résultat soit déterminé. Les marques sont consommées, et trois échecs causent la mort. Dans un combat par ensemble de règles toujours sur ce terrain, la libération a lieu à l'étape qui la provoque : l'utilisation d'un objet qui dépense le nombre d'histoire lu par son `if`, ou un élément de décor brisé auquel répond un événement `broke`, y compris les événements `flags` qu'ils déclenchent. Le sort des abattus et les dettes Owing sont réglés pendant ce round, selon la libération propre au combat. Hors combat, le tour d'histoire qui consigne la libération lance les dettes Owing de chacun à partir de sa propre fiche et dit au Game Master qui a survécu et qui est mort. Pour un combat laissé inachevé sur ce terrain, la libération s'applique à son étape suivante. Les marques qu'un combat a déjà résolues ne donnent jamais lieu à de nouveaux jets.

<a id="seasons"></a>

### Saisons

Les saisons d'un monde suivent son calendrier et durent 90 jours chacune. Une histoire peut maintenir des lieux dans une saison quelle que soit la date : une vallée bloquée en automne, une colline maintenue en hiver.

```json
"seasons": [{ "place": "p3", "season": "autumn" }, { "season": "summer" }]
```

Chaque entrée définit la saison d'un lieu et de tous ceux qu'il contient ; une entrée sans `place` couvre le monde entier. L'entrée englobante la plus proche l'emporte : un village maintenu en hiver dans une région maintenue en automne est en hiver. L'action `season` change ce maintien pendant la partie, ou le lève. Un maintien passant `over` tout ce qu'il contient est l'exception : il l'emporte sur toutes les saisons à l'intérieur, celles du script comme tous les autres maintiens (s'il y a plusieurs maintiens `over`, le plus extérieur l'emporte). Ainsi, `{ "season": { "to": "spring", "over": true } }` fait passer le monde entier d'un coup au printemps. Là où l'équipe est dans une saison maintenue, le Game Master reçoit la saison et le fait qu'elle est maintenue ; la météo est générée en fonction de cette saison ; la carte du monde dessine chaque case dans la saison du lieu le plus proche (les tuiles `<id>@<season>` d'un pack de tuiles), et chaque ville dans la sienne.

Le champ de bataille d'un monde, peint à la main, peut aussi être peint avec des saisons : une ligne `seasons` par ligne de tuiles, une lettre ou `.` par tuile, et `seasonKeys` pour nommer les lettres (`{ "a": "autumn", "w": "winter" }`). Une tuile laissée à `.` suit la saison du lieu du combat. Les tuiles d'un combat commencent dans ces saisons, et les événements de carte de ses rounds peuvent les changer, comme un anneau de gel qui s'étend ou une ligne de printemps qui balaie le terrain.

### Combats

Un combat de l'histoire définit qui l'équipe affronte, et où, si le monde possède un plateau peint pour ce combat.

```json
{
  "id": "granary",
  "name": "The Granary",
  "creatures": [
    { "creature": "creatures/scarecrow", "count": 3 },
    { "creature": "The Owed", "name": "The Owed" }
  ],
  "battlefield": "b2",
  "note": "The jars break when hit."
}
```

Chaque créature vient du bestiaire de l'ensemble de règles de la partie, par son identifiant (`catalog/entry`) ou son nom, avec `count` exemplaires (numérotés s'il y en a plusieurs), appelés `name` pendant le combat si ce champ est indiqué. `battlefield` est un plateau peint à la main dans le monde (`b<n>`), utilisé quel que soit le lieu où commence le combat ; sans lui, le combat se joue là où il commence, comme tout autre. `note` indique au Game Master comment il survient. Un identifiant absent de l'ensemble de règles de la partie est refusé : ces créatures sont exclues du combat et le refus est journalisé. Un combat ainsi privé de toute créature commence quand même selon l'histoire, sur son champ de bataille, mais le Game Master choisit ses ennemis.

Un combat peut avoir des variantes pour différentes tailles d'équipe. L'équipe comprend le personnage du joueur et tous les compagnons qui voyagent avec lui, sauf un compagnon marqué `noncombatant`.

```json
"variants": [
  { "party": { "min": 3, "max": 4 }, "creatures": [{ "creature": "creatures/scarecrow", "count": 4 }] },
  { "party": 5, "creatures": [{ "creature": "creatures/scarecrow", "count": 5 }], "battlefield": "b3",
    "note": "The Owed wakes in the loft." }
]
```

La variante dont `party` inclut la taille de l'équipe est jouée, avec ses propres créatures, et ses propres `battlefield` et `note` lorsqu'elle les indique (ceux du combat sinon). Si aucune variante ne couvre la taille de l'équipe, le combat est utilisé tel qu'il est écrit. Deux variantes ne peuvent pas couvrir la même taille.

Une entrée de créature d'un combat ou d'une variante peut l'ajuster avec `adjust` pour ce combat, afin qu'un boss s'adapte à l'équipe sans créature distincte : `"adjust": { "legendaryResistance": 2, "maxHp": 40 }` lui donne cette résistance légendaire (0 la retire) et cette santé (un nombre fixe qui remplace la santé du bloc de caractéristiques, y compris les dés éventuels). Le Game Master reçoit ces informations à côté de la créature. Le `calls` d'un ajustement change les créatures appelées par ses actions : `[{ "action": "shelves_lean", "creature": "creatures/wraith" }]`, par l'identifiant ou le nom de l'action, pour une action qui appelle. Ses `levels` changent ces valeurs à partir d'un niveau d'équipe, chacun s'appliquant par-dessus le précédent : `"levels": [{ "from": 8, "calls": [{ "action": "shelves_lean", "creature": "creatures/wraith" }] }]`. Le niveau de l'équipe est le plus élevé atteint par l'un de ses membres, lu dans les champs de niveau que les fiches de compagnons de l'Experience nomment pour l'ensemble de règles de la partie ; sans ce champ, `levels` n'est pas lu. Un `party` nomme des tailles jusqu'à 32 ; une plage sans `max` (`{ "min": 7 }`, Capability API 1.360) couvre toutes les équipes à partir de son `min`, sans limite. Le Game Master reçoit la taille d'équipe prévue au début du combat, puis après son récapitulatif.

### Fins

```json
{ "id": "kept", "title": "The Year Kept", "cutscene": "bells", "epilogue": "The valley stays held." }
```

`cutscene` est une des scènes du script, jouée au début de la fin ; `epilogue` est le texte avec lequel le Game Master conclut la partie, et ce que le joueur lit lorsque la fin est affichée.

### Cinématiques

Une cinématique est soit montrée au joueur exactement telle qu'elle est écrite, soit confiée au Game Master pour qu'il la raconte.

```json
{
  "id": "gates",
  "kind": "pages",
  "background": "backgrounds:generated:town-gates",
  "pages": [
    { "text": "The gates creak open." },
    { "speaker": "p11-3", "expression": "happy", "text": "Welcome, travellers." },
    { "speaker": "player", "text": "We come in peace." }
  ]
}
```

Une cinématique `pages` se joue avant la réponse du Game Master, dans la narration, une page à la fois : une page sans locuteur est de la narration, une page avec un locuteur est la réplique de cette personne, sous son nom dans le monde (ou celui du joueur, pour `player`), avec une `expression` tirée de la liste propre au Game Master. Un `background` est un arrière-plan dont dispose la partie, ou `backgrounds:generated:<words>` pour en faire créer un quand la génération d'images est activée. Le Game Master est informé que la scène a été montrée et poursuit à partir de là.

Une page peut avoir un `if` : elle n'est montrée que si ses conditions sont remplies au moment où la scène se joue. Une scène de camp peut ainsi donner une réplique à chaque compagnon seulement s'il voyage avec l'équipe.

```json
{ "speaker": "p11-3", "text": "Another night.", "if": [{ "party": "p11-3", "is": "in" }] }
```

Une scène dont toutes les pages sont retenues ne montre rien.

```json
{ "id": "dusk", "kind": "beats", "beats": ["Lamps are lit.", "A bell tolls."] }
```

Une cinématique `beats` est racontée par le Game Master avec ses propres mots, temps fort après temps fort, pendant ce tour. Les temps forts d'un événement `gm` sont transmis au Game Master avec l'événement, et il les raconte dans la réponse qui marque le moment. Une scène à temps forts qu'utilise un événement `gm` est donc connue du Game Master dès le départ, même quand un événement du moteur la joue aussi. Comme ils lui sont transmis à chaque tour, les temps forts de tous les événements `gm` sont limités ensemble à 16 000 caractères.

<a id="the-intro-message"></a>

### Le message d'introduction

`intro` définit l'ouverture de la partie, le même choix que la configuration du GM propose pour toute partie :

```json
"intro": { "mode": "defined", "text": "The leaves have not fallen in Hollowmere for nine years.", "locked": true }
```

`"defined"` fait du premier message de la partie exactement `text` ; le Game Master n'écrit rien pour lui, et le régénérer redonne le même texte. `"guided"` ne fait qu'orienter l'ouverture écrite par le Game Master, sous forme de consigne qu'il lit pour cette seule première réponse. `text` compte de 1 à 8000 caractères et peut contenir des sauts de ligne (c'est le seul texte d'une histoire qui le peut), mais jamais `{{` ; un texte guidé ne peut pas non plus contenir de crochets. Avec `locked`, le joueur voit l'introduction dans la configuration du GM et ne peut pas la modifier ; sans lui, l'introduction ne fait que remplir le champ de la configuration, et le joueur peut la modifier ou l'effacer. Une partie dont la première réponse est déjà écrite, ou qui reprend l'équipe d'une partie précédente, n'a pas d'introduction. Une Experience peut aussi définir son introduction à côté de ses autres valeurs de configuration du GM (`contributions.gameSurface.setup.defaults.intro`) ; celle-ci est lue en premier.

## Déroulement d'une histoire

Une fois par tour, avant que le Game Master réponde, le moteur lit ce que l'histoire a fait jusque-là et ce qu'apporte ce tour (un trajet, une visite, la fin d'un combat), puis exécute les événements. Ce qui se produit est écrit au début de cette réponse : une balise qui consigne chaque événement et ce qu'il a défini, et toute scène montrée telle qu'elle est écrite. Comme l'histoire est relue à partir des réponses, un swipe (une réponse alternative) ou une régénération annule ce que sa réponse avait fait, et une histoire modifiée en cours de partie ne réécrit jamais ce qui s'est déjà passé. L'histoire se poursuit dans la session suivante de la partie.

<a id="the-game-masters-tags"></a>

### Les balises du Game Master

À chaque tour, le Game Master reçoit les valeurs de l'histoire (cachées au joueur) et les consignes en vigueur. Du reste du script, il ne reçoit que les parties qui lui sont destinées : les événements `gm` (avec leur `note` et les éventuels `beats` à raconter avec eux), les drapeaux `gm`, et ceux de ces événements qu'il ne peut pas marquer pour l'instant (déjà faits, ou retenus par leurs conditions). Il les marque dans sa réponse :

- `[story: event="<id>"]` déclenche un événement `gm` dont les conditions sont remplies (une fois, sauf s'il se répète).
- `[story: flag="<id>" value="<value>"]`, ou `add="<number>"` pour un drapeau numérique, définit un drapeau `gm`.

Les cadeaux, le combat et le déplacement d'un événement `gm` entrent dans la réponse avec sa balise ; sa scène de fin et son épilogue arrivent au début de la réponse suivante.

Le moteur répond sur place à chaque balise (à un même événement, une fois par tour au plus) et refuse tout le reste en donnant la raison. Dans une partie sans histoire, toute balise d'histoire est refusée. Quand le Game Master déclenche un événement, ses modifications de drapeaux et ses actes prennent effet immédiatement. Ses scènes et ses demandes arrivent au début de la réponse suivante, sauf ses `beats`, que le Game Master a reçu pour consigne de raconter avec le moment. Pour un événement `gm`, écris ses `pages` comme ce qui se passe après le moment, puisque le Game Master a déjà raconté le moment lui-même.

<a id="try-a-story"></a>

## Essayer une histoire

1. Lance une partie sur le monde auquel l'histoire est destinée.
2. Envoie l'histoire avec `PUT /api/game/:chatId/story` et un corps `{ "story": { ... } }`. Une histoire qui ne convient pas est refusée avec toutes les raisons.
3. Joue un tour. L'onglet World de la partie liste les objectifs et les horloges que l'histoire a montrés, et le prompt du Game Master contient à chaque tour les valeurs et les consignes de l'histoire.

Utilise `GET` sur la même adresse pour lire l'histoire enregistrée, et `DELETE` pour la supprimer.

## Fonctionnalités par version de Capability API

Chaque fonctionnalité d'histoire nécessite une version minimale de Capability API.

- un événement `broke` nécessite 1.316 ;
- `intro` nécessite 1.339, et le `contributions.gameSurface.setup.defaults.intro` d'une Experience nécessite 1.372 ;
- les horloges nécessitent 1.342 ;
- les combats, les fins et les actions `give`, `fight`, `move` et `ending` nécessitent 1.343 ;
- les changements de musique nécessitent 1.345 ;
- recruter ou renvoyer des compagnons nécessite 1.347 ;
- les connaissances nécessitent 1.348 ;
- les événements `rest`, `travel` et `idle`, une `priority`, une condition `party` ou plus de 128 événements nécessitent 1.349 (la limite est de 256) ;
- `seasons` et l'action `season` nécessitent 1.351 ;
- plus de 64 drapeaux nécessitent 1.353 (la limite est de 256) ;
- les `variants` de combat nécessitent 1.356 ;
- les conditions `any`, un événement `fight` nommant son combat, un événement `leave`, le `min` ou le `max` d'un drapeau et un `if` sur une action ou une page nécessitent 1.358 ;
- un pack de carte dont la surcouche d'ensemble de règles a une entrée `storyUses` (l'utilisation d'un objet qui dépense un nombre d'histoire, que le `if` d'un terrain retenu peut lire) nécessite 1.359 ; consulte [objets qui coûtent un nombre d'histoire](optional-agent-packages.md#capability-api-1359-items-that-cost-a-story-number) ;
- une condition `partySize`, une variante pour une équipe de plus de 6 membres ou sans limite supérieure, ou plus de 6 variantes nécessitent 1.360 ;
- un compagnon `noncombatant`, exclu de la taille de l'équipe, nécessite 1.360 ;
- une action `season` passant `over` tout ce qu'elle contient nécessite 1.361 ;
- le classement des entrées de connaissance transmises à chaque tour (les personnes nommées dans la scène d'abord) nécessite 1.361 ;
- `exposures` nécessite 1.362 ;
- les créatures de combat avec `adjust` nécessitent 1.363 ;
- le `save` d'une exposition ou le `upTo` d'une piste nécessite 1.364 ;
- le `sparedByShade` d'une exposition nécessite 1.365 ;
- `heldGround` nécessite 1.366 ;
- une action `sheet` nécessite 1.368 ;
- le `release` d'un terrain retenu nécessite 1.369 ;
- donner une liste d'alternatives nécessite 1.370. À partir de 1.370, un identifiant d'entrée seul est recherché dans le catalogue qui le possède, et un moteur plus ancien le lit comme un nom ;
- les créatures de combat dont `adjust` contient `calls` ou `levels` nécessitent 1.371.
