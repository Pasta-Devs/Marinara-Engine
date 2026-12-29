# Game mode : carte, heure et météo

Utilise le panneau de carte pour voir où se trouve ton équipe et pour la déplacer. Ce guide couvre aussi les systèmes qui suivent l'évolution du monde autour de l'équipe : le jour et l'heure, la météo et le moral de l'équipe.

## Le panneau de carte

Le Game mode affiche un panneau de carte sur l'écran de jeu. Il indique le nom de la carte en cours, le jour de jeu et une icône de ciel pour le moment de la journée.

Cette page couvre la carte Game classique. Pour une carte de lieux imbriqués, comme une côte, une ville et une auberge, installe l'agent World Maps. Voir [World Maps](../agents/hierarchical-maps.md) et [Carte du monde hiérarchique et carte Game classique](../agents/hierarchical-maps.md#hierarchical-world-map-versus-the-regular-game-map).

- **Sur un ordinateur**, la carte s'affiche directement dans un panneau, lisible d'un coup d'œil. Tu peux le faire glisser et le verrouiller en place. Pour le fonctionnement des panneaux déplaçables, voir [Game mode : widgets HUD](hud-widgets.md).
- **Sur un téléphone**, touche **Map** (carte) pour ouvrir le panneau. Son bouton commence près du coin supérieur gauche et peut être déplacé dans le chat. Utilise **Lock window** (verrouiller la fenêtre) pour garder le bouton en place, et **Close** (fermer) pour y revenir. La position est enregistrée avec le chat. La carte sur téléphone suit le style des widgets du chat choisi dans **Settings → Appearance → App style** (Paramètres → Apparence → Style de l'application), et son bouton reste séparé du menu à trois points **Chat tools** (outils du chat).

### Vue en grille et vue en nœuds

Marinara choisit la vue selon le type de lieu que la carte représente. Tu ne changes pas de vue à la main.

- La vue **en grille** convient aux zones ouvertes comme une région ou une ville. Elle affiche des cases colorées selon le terrain : herbe, forêt, eau, montagne, désert, neige, ville, route et grotte.
- La vue **en nœuds** convient aux zones fermées comme les donjons et les intérieurs. Elle affiche les lieux sous forme de cercles reliés par des lignes. Un lieu non découvert affiche un point d'interrogation. Une ligne en pointillés est un chemin que tu n'as pas encore parcouru, et une ligne pleine un chemin que tu as déjà emprunté.

## Déplacer ton équipe

Seuls certains lieux peuvent être choisis. Sur une carte en grille, une case doit être adjacente à ton équipe et déjà découverte. Sur une carte en nœuds, un nœud doit être relié au lieu où tu te trouves, ou déjà découvert. Les autres cases et nœuds ne font rien quand tu cliques dessus.

1. Clique sur une case de la grille, ou sur un nœud d'une carte en nœuds.
2. Une pastille **Map position:** (position sur la carte) apparaît au-dessus de la zone de saisie, avec le nom du lieu.
3. Rédige ton message et envoie-le. Marinara ajoute une courte ligne du type `*moves to <place>*` au début de ton message.

Pour annuler, clique sur le bouton d'effacement (X) de la pastille **Map position:**. Son infobulle indique **Clear destination** (effacer la destination).

Sur un téléphone, touche un nœud une fois pour le sélectionner, puis touche **Set destination** (définir la destination) dans le pied de page. Un nœud marqué **You are here** est le lieu où tu te trouves.

Si ça n'a pas marché, vérifie que la case est adjacente à ton équipe et découverte, ou que le nœud est relié à l'endroit où tu es.

### Zoomer, changer de carte et générer des cartes

- **Zoomer.** Utilise **Zoom in** (plus) et **Zoom out** (moins) dans le coin supérieur droit. Le zoom va de 75 % à 180 %, par paliers de 25 %.
- **Changer de carte.** Quand une partie compte plus d'une carte ou région, un menu déroulant en haut du panneau te permet d'en consulter une autre. La carte où tu te trouves porte la mention **(current)**.
- **Générer une carte.** Clique sur le bouton en forme de baguette **Generate another map** (générer une autre carte), dans le coin supérieur gauche, pour remplacer la carte en cours par une nouvelle. Une partie sans carte affiche **No map yet** et un bouton **Generate** (générer) qui fait la même chose.

## Régler le jour et l'heure à la main

La commande de jour et d'heure se trouve en haut du panneau de carte. Elle affiche **Day** (jour) suivi d'un nombre, plus une icône de ciel.

1. Clique sur la commande **Day**.
2. Saisis un numéro de jour de 1 à 9999.
3. Choisis un moment de la journée : **Dawn**, **Morning**, **Afternoon**, **Evening**, **Night** ou **Midnight**.
4. Clique en dehors ou appuie sur <kbd>Enter</kbd> pour enregistrer.

C'est un réglage manuel, distinct de l'horloge automatique. L'horloge peut aussi afficher **Noon** d'elle-même, mais Noon ne fait pas partie des choix manuels.

<a id="how-time-passes"></a>

## Comment le temps passe

Chaque nouvelle partie commence au jour 1, à 08:00. Après chaque tour, l'analyse de scène lit la narration et règle l'horloge quand l'histoire atteint un autre moment de la journée, comme la tombée de la nuit ou le matin après une nuit de sommeil. Parler ou explorer ne suffit pas à la faire bouger. Quand elle passe à un moment plus tôt dans la journée, par exemple de la nuit au matin, le numéro du jour augmente de un.

L'analyse de scène a besoin que **Enable agents** (activer les agents) soit activé pour la partie et d'un **Scene effects model** (modèle des effets de scène), voir [Valeurs par défaut à connaître](getting-started.md#defaults-worth-knowing). Une partie créée à partir d'une Experience n'a pas besoin de **Enable agents**. Sans l'analyse de scène, règle le jour et l'heure à la main.

## La météo

Marinara tire la météo au sort avec des calculs fixes, pas avec l'IA. Elle dépend du biome (le type de milieu où se trouve l'équipe, comme le désert, l'arctique, le littoral ou la montagne). On trouve par exemple le ciel dégagé, les nuages, la pluie, l'orage, la neige, le blizzard, le brouillard et la tempête de sable. La météo change le plus souvent pendant que l'équipe voyage ou se repose, parfois quand tu explores, et rarement dans les autres cas. Quand l'analyse de scène fonctionne (voir [Comment le temps passe](#how-time-passes)), la météo décrite par la narration la remplace. La météo influence la façon dont le GM décrit chaque scène.

Pour voir la météo à l'écran, active **Paramètres → Apparence → Effets météo**. Il est actif par défaut. Des particules de pluie, de neige et de brouillard apparaissent alors par-dessus le jeu et suivent la météo et le moment de la journée. Voir [Réglages d'apparence](../appearance/appearance-settings.md).

## Le moral de l'équipe

Le jeu tient un score de moral d'équipe caché, de 0 à 100. Il comporte cinq niveaux, du plus bas au plus haut : Broken, Low, Steady, High et Inspired.

Il commence à 50, soit Steady. Quand tu termines une session, l'IA qui écrit le résumé le fixe à nouveau d'après ce qui s'est passé. Le nombre figure dans les données de la partie, sous **Time, weather & morale** (temps, météo et moral), voir [Modifier les données de la partie à la main](sessions-and-saves.md#editing-game-data-by-hand). Le moral influence la façon dont le GM décrit l'humeur de ton équipe. Il ne modifie pas tes jets de dés.

<a id="dungeons-caves-and-stations"></a>

## Guides associés

- [Game mode : premiers pas](getting-started.md)
- [Game mode : widgets HUD](hud-widgets.md)
- [Réglages d'apparence](../appearance/appearance-settings.md)
