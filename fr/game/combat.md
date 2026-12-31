# Game mode : le combat

Le combat en Game mode existe sous quatre formes : les batailles **Turn-based** (au tour par tour) à menus, les batailles **Tactical** (tactiques) sur grille, les batailles **Choose Your Action** (choisis ton action), où chaque tour est un choix important, et les batailles **Narrated** (racontées), qui se déroulent dans l'histoire sans écran de combat. Dans tous les types de bataille sauf Narrated, le Game Master (GM, le maître du jeu, l'IA qui dirige la partie) prépare le combat et raconte le résultat, mais Marinara résout chaque action avec des calculs de dés fixes : l'IA ne décide donc jamais qui touche.

<a id="which-combat-is-this"></a>

## De quel combat s'agit-il ?

Marinara propose trois types de combat, chacun avec son propre guide :

| Où tu combats | Qui décide de l'issue | Guide |
| --- | --- | --- |
| Un chat Roleplay avec l'agent **Combat** | L'écran de combat de l'agent | [Rencontres de combat (Roleplay)](../roleplay/combat-encounters.md) |
| Une partie de Game mode avec les règles propres à Marinara (MRPG ou Legacy) | Les calculs de dés de Marinara | Cette page |
| Une partie de Game mode avec un ensemble de règles qui résout ses propres combats, comme 5e (SRD 5.1) | Les règles de l'ensemble | [Combats avec un ensemble de règles](fighting-on-a-ruleset.md) |

Un ensemble de règles qui utilise sa fiche de personnage dans les batailles propres à Marinara garde le système de combat de cette page. Voir [Ce qui se passe dans les batailles](rulesets.md#what-happens-in-battles).

## Choisir un système de combat

Tu choisis entre Turn-based, Tactical, Choose Your Action et Narrated avec **Préférence de combat**, à l'étape **Monde** de l'assistant de configuration. Pour changer plus tard, ouvre **Réglages du chat**, développe **Style de combat** et choisis un **Système de combat**. Un ensemble de règles qui gère ses propres combats peut limiter les choix. Choose Your Action est proposé dans une partie utilisant les classes MRPG sans ensemble de règles, ainsi que dans une partie dont l'ensemble de règles prévoit ce type de combat. Dans une bataille Narrated, tu écris ce que fait ton personnage et le GM raconte le combat. Voir [Batailles Choose Your Action](#choose-your-action-battles) et [Batailles Narrated](#narrated-battles).

## Le début d'une rencontre

Tu ne déclenches pas le combat toi-même. Le GM lance un combat quand l'histoire l'exige, par exemple quand tu provoques un ennemi ou que tu tombes dans une embuscade. Dans une partie Turn-based ou Tactical, un écran de combat complet s'ouvre alors par-dessus la narration, construit à partir de ce qui se passe dans l'histoire : ton équipe, les ennemis, leurs caractéristiques et les règles spéciales éventuelles.

L'écran affiche ton équipe d'un côté et les ennemis de l'autre. Chaque combattant a une barre de vie (HP, points de vie) et, s'il utilise des compétences, une barre de magie (MP, points de magie). L'écran indique aussi qui agit ensuite et le numéro du round (**Round**).

La façon dont un combat se résout dépend du système de personnages de la partie. Toute nouvelle partie utilise les classes **MRPG** : chaque combattant se bat avec les caractéristiques, les compétences et l'équipement de sa classe (voir [Batailles dans une partie MRPG](#battles-in-an-mrpg-game)). Une partie **Legacy**, créée avant les classes MRPG, utilise les anciennes règles d'Attack et de Defense décrites dans [Référence : parties Legacy](#reference-legacy-games). Les écrans et les boutons ci-dessous sont les mêmes pour les deux.

<a id="interrupt-the-gm"></a>

Pour intervenir pendant que le GM écrit, voir [Interrompre le GM](getting-started.md#interrupt-the-gm).

## Jouer une bataille Turn-based

Une bataille Turn-based n'a pas de plateau. Tous les membres de l'équipe y participent. Tu choisis l'action d'un seul personnage, le premier membre vivant de l'équipe. Les autres compagnons agissent d'eux-mêmes, sauf si tu as désactivé **Companions fight on their own** (les compagnons combattent seuls) en configurant la partie, ou si tu les as réglés sur **Player** (joueur) dans **Party control and combat styles** (contrôle de l'équipe et styles de combat).

À ton tour, choisis une action :

| Action | Effet |
| --- | --- |
| **Attack** (attaquer) | Frappe un ennemi avec une attaque de base. |
| **Skills** (compétences) | Utilise une capacité spéciale. Les compétences peuvent coûter des MP. Certaines soignent un allié, d'autres frappent un ennemi, d'autres encore appliquent un buff ou un debuff (un bonus ou un malus temporaire). |
| **Special** (action libre) | Uniquement dans les parties créées avant la version 2.5.0. Écris une action libre avec tes propres mots, puis appuie sur **Ask GM** (demander au GM), par exemple "Je projette du sable dans la lentille fissurée du Ruin Guard." Le GM décide de ce qui se passe. |
| **Defend** (défendre) | Augmente ta Défense jusqu'à la fin du round, pour que tu encaisses moins de dégâts. |
| **Items** (objets) | Utilise un objet de ton sac. |
| **Flee** (fuir) | Quitte le combat sur-le-champ. La fuite réussit toujours et met fin au combat immédiatement. |

Une fois ton choix fait, le round se déroule. Les résultats apparaissent sous forme de nombres de dégâts flottants, de barres de vie qui changent et de lignes dans **Combat log** (journal de combat). Une bannière **Victory!** s'affiche quand tu gagnes, et une bannière **Defeat...** si ton équipe tombe.

Dans une partie avec un ensemble de règles, **Items** applique ce que dit l'ensemble de règles pour ses propres objets : combien ils soignent ou blessent, et quels états ils ajoutent. Tu peux utiliser un objet à charges tant qu'il lui reste des utilisations. Si un objet demande un test, Marinara lance d'abord le test, et en cas d'échec l'objet est consommé sans effet. Un objet auquel l'ensemble de règles ne donne aucune utilisation n'est pas proposé. Les autres objets font ce que le GM a jugé au début du combat, sauf si l'ensemble de règles désactive les objets propres à Game mode.

## Narration des combats

Dans un combat Turn-based, **Journal de combat** raconte chaque coup en une courte phrase, par exemple : « Les bois de Xerneas brillent d’un éclat argenté avant qu’une décharge d’énergie frappe le flanc de Houndoom. » Les dégâts, les soins et la réussite ou l’échec viennent toujours du jeu et apparaissent en gras après la phrase. Le modèle décrit seulement l’aspect du coup.

La ligne simple apparaît d’abord, puis la narration la remplace un instant plus tard. Marinara demande le round entier en une seule requête, pas une par coup. Les lignes proviennent de la première source disponible :

1. Le modèle intégré, qui tourne gratuitement sur ton ordinateur. Voir [Configurer le modèle intégré](../connections/local-model.md).
2. Le modèle du jeu choisi dans **Connexion des effets de scène**.
3. Des lignes écrites gratuitement par Marinara.

Le modèle qui fait tourner le GM ne sert jamais à la narration des combats.

Pour changer le nombre d'attaques racontées, ouvre **Réglages du chat**, déplie **Style de combat** et choisis une option de **Narration des combats** :

| Option | Effet |
| --- | --- |
| **Chaque coup** | Raconte chaque attaque en prose. C’est le réglage par défaut. |
| **Moments clés : critiques, K.-O., réactions** | Sollicite le modèle seulement pour les coups critiques, les K.-O., les réactions élémentaires et les coups super efficaces. Les autres attaques utilisent les lignes de Marinara. |
| **Désactivée : journal de combat simple** | Affiche le journal de combat simple. |

Les combats Tactical suivant les règles propres à Marinara n’utilisent pas la narration des combats. Les combats avec un ensemble de règles l’utilisent, avec ou sans champ de bataille.

## Jouer une bataille Tactical

Le combat Tactical place ton équipe et les ennemis sur un champ de bataille en grille. Chaque case est une tuile, comme **Plains** (plaine) ou **Forest** (forêt).

1. Quand c'est ton tour (**Player phase** (phase du joueur), ou le nom d'une unité suivi de "'s turn"), clique sur ton unité sur la grille. Sa portée de déplacement s'affiche sur le plateau. Dans l'ordre des tours où l'équipe joue en premier, choisis d'abord qui agit sous le plateau, par exemple **Begin Mira’s turn** (commencer le tour de Mira).
2. Clique sur une case de destination, puis sur **Confirm move** (confirmer le déplacement). Clique sur **Reset move** (réinitialiser le déplacement) pour choisir de nouveau.
3. Après le déplacement, le plateau indique "Already moved — choose an action." Choisis **Attack**, **Skills**, **Item** (objet), **Defend** ou **Wait** (attendre). **Attack** n'apparaît que si une cible est à portée. **Flee** se trouve en haut, à côté de **End turn**, et te demande de confirmer.
4. Pour **Attack**, le plateau indique **Select a target** (choisis une cible). Clique sur un ennemi. La prévision d'attaque montre le résultat attendu. Dans cette prévision, clique sur **Attack** (attaque) pour valider. **← Back** (retour) revient d'une étape en arrière.
5. Clique sur **End turn** (finir le tour) quand tu as terminé. Dans l'ordre des tours où l'équipe joue en premier, la **Enemy phase** (phase ennemie) se joue ensuite.

Si le plateau affiche **Resolving…**, patiente un instant. Dans les parties créées avant la version 2.5.0, **Restart** (recommencer) relance la bataille depuis le début sur le même champ de bataille, après confirmation.

L'ordre dans lequel chacun agit dépend de **Ordre des tours**. Voir [Ordre des tours](#turn-order). Les plateaux et les règles de terrain sont décrits dans [Batailles tactiques et terrain](#tactical-battles-and-terrain).

<a id="choose-your-action-battles"></a>
## Batailles Choose Your Action

Une bataille Choose Your Action a un écran de combat, mais pas de plateau. Au tour d'un personnage, tu choisis une action et sa cible, et tu vois les chances de réussite avant de te décider. Le jeu lance les dés et indique ce qui se passe. Ce mode convient aux histoires où un combat se joue en quelques grandes décisions et où parler est une aussi bonne façon de s'en sortir que de gagner.

- **Dans une nouvelle partie**, choisis **Choose Your Action** sous **Préférence de combat**, à l'étape **Monde** de l'assistant.
- **Dans une partie déjà en cours**, ouvre **Réglages du chat**, développe **Style de combat** et règle **Système de combat** sur **Choose Your Action: pick each action, and the rules roll the dice** (choisis chaque action, et les règles lancent les dés). Le changement s'applique à partir du prochain combat.

Dans une partie sans ensemble de règles, ton équipe combat avec les mêmes classes, compétences, caractéristiques et équipements que dans toute autre [bataille MRPG](#battles-in-an-mrpg-game). Voici ce qui change :

- **Esquiver et encaisser.** Chacun peut adopter une posture en plus d'attaquer. L'esquive te rend plus difficile à toucher et coûte de l'endurance. Encaisser laisse passer toutes les attaques, mais réduit leurs dégâts. La Vitesse et la Chance améliorent l'esquive, et la Défense et la Résistance améliorent la capacité à encaisser.
- **Occasions à saisir.** Le lieu peut offrir quelque chose à utiliser, comme une lampe à renverser ou un couvert où s'abriter. Un ennemi peut avoir un point faible, que **Read the foe** (étudier l'adversaire) permet de découvrir. Une fois que tu connais le point faible d'un type d'ennemi, tu le vois dès le début lors des rencontres suivantes.
- **Parler.** Tu peux essayer de parler à chaque tour. La plupart des ennemis ne cèdent que lorsqu'ils ont moins de la moitié de leur santé, mais certains écoutent plus tôt. Un ennemi que tu paies pour partir donne la moitié de l'expérience et ne laisse aucun butin.
- **Clémence.** Quand les seuls ennemis restants se sont rendus, tu décides de les épargner ou de les achever.
- **Objets.** Les potions, remèdes, bombes et autres objets de tes sacs utilisables en combat figurent aussi dans la liste. Utiliser un objet consomme ton action et le retire aussitôt de tes sacs.

Le combat est sauvegardé après chaque étape : tu peux donc recharger la page ou revenir plus tard. Quand tu gagnes, l'expérience et le butin vont sur les fiches et dans les sacs de ton équipe. Quelle que soit l'issue du combat, le GM poursuit l'histoire à partir du résultat. Comme dans toute bataille MRPG, tous les membres de ton équipe encore en vie commencent la suivante avec toute leur santé.

<a id="choose-your-action-with-a-ruleset"></a>
### Choose Your Action avec un ensemble de règles

Avec un ensemble de règles, celui-ci décide des actions disponibles, des réponses possibles pour une cible et des dés à lancer. Ton équipe combat avec les nombres, les armes et les pouvoirs de ses fiches de personnage. Ces éléments dépendent de l'ensemble de règles :

- **Réponses.** Quand un ennemi t'attaque, tu peux avoir à choisir ta réponse, comme une esquive ou une contre-attaque.
- **Payer pour un résultat.** Après un jet, un moyen de le modifier peut t'être proposé, comme dépenser de la chance ou accepter un coût.
- **Blessures.** Être blessé peut signifier perdre de la santé, cocher des cases, subir des conséquences durables ou un état. Un ennemi peut aussi être un danger que tu surmontes par étapes, sans aucune santé.
- **Céder.** Certains ensembles de règles permettent à ton équipe de concéder un combat à ses propres conditions.

Tout ce qu'un personnage perd, dépense ou gagne est immédiatement inscrit sur sa fiche. Les munitions font exception : le combat les compte au fur et à mesure des tirs, et elles quittent tes sacs à la fin du combat. Ce qui est récupéré, et quand, dépend des règles de repos et de guérison de l'ensemble de règles.

<a id="choose-your-action-in-a-multiplayer-room"></a>
### Choose Your Action dans un salon multijoueur

Dans un salon multijoueur, une partie réglée sur Choose Your Action joue ses combats sous forme de batailles Narrated.

<a id="narrated-battles"></a>

## Batailles Narrated

Choisis **Narrated** (raconté) pour vivre un combat en l'écrivant au lieu de le jouer sur un écran de combat. Le GM commence et termine le combat dans l'histoire. Tu continues d'écrire dans la même zone de saisie : dis ce que fait ton personnage, et le GM raconte ce qui se passe et décide de l'issue. Si ta partie a de la musique, une musique de combat joue tant que le combat dure.

- **Dans une nouvelle partie**, choisis **Narrated** sous **Combat preference**, à l'étape **World** de l'assistant.
- **Dans une partie déjà en cours**, ouvre **Chat settings**, déplie **Combat style** et règle **Battle system** sur **Narrated: no battle screen, told in the story** (pas d'écran de combat, raconté dans l'histoire). Le changement s'applique à partir du prochain combat.

Une bataille Narrated laisse de côté tout ce qui appartient à l'écran de combat :

- **L'écran.** Il n'y a ni barres de vie, ni menu d'actions, ni plateau, ni journal de combat.
- **Battle narration** (narration des combats) et **Turn order** (ordre des tours). Ces deux réglages sont masqués tant que Narrated est choisi.
- **Les récompenses.** Marinara ne donne ni butin ni expérience : les personnages dotés de classes MRPG ne gagnent donc pas de niveau avec ces combats. Le GM peut toujours donner des objets dans l'histoire.

Si la musique de combat continue après un combat, le GM ne l'a pas encore terminé. Écris ce qui y met fin, par exemple "Le dernier bandit s'enfuit, et nous reprenons notre souffle."

### Batailles Narrated avec un ensemble de règles

Si la partie utilise un ensemble de règles qui prévoit des règles de combat, le GM raconte toujours le combat, et Marinara fait les calculs sur lesquels le GM risque de se tromper :

- **Le premier message.** Le message qui déclenche le combat nomme les ennemis. Marinara associe chacun à une créature du bestiaire de l'ensemble de règles. Un ennemi auquel aucune créature ne correspond combat avec des valeurs adaptées au niveau de ton équipe.
- **Chaque round.** À partir du deuxième message, Marinara choisit ce que fait chaque ennemi et effectue les jets de chaque attaque, sort et sauvegarde avant que le GM écrive. Le GM raconte ensuite l'histoire à partir de ces résultats.
- **Les attaques.** Le message affiche une carte de dés pour chaque attaque ou sort de ton équipe, avec le jet, le seuil à atteindre et les dégâts. Quand un ennemi blesse un personnage, le message indique le résultat du jet de l'ennemi.
- **La santé, les ressources et les états.** Marinara inscrit les blessures, les ressources dépensées, les munitions utilisées et les états sur les fiches de personnage. Il tient aussi le compte de la santé de chaque ennemi.
- **L'agonie.** Si l'ensemble de règles prévoit des sauvegardes contre la mort, Marinara les lance pour un personnage qui n'a plus de points de vie, une par réponse.

Le GM décide quelles actions de tes personnages l'histoire retient : un personnage peut donc faire quelque chose que tu n'avais pas prévu. Si une valeur sur une fiche semble erronée, corrige-la sur la fiche. Si tu veux choisir chaque action toi-même, joue des batailles **Turn-Based** ou **Tactique**.

<a id="battles-in-an-mrpg-game"></a>

## Batailles dans une partie MRPG

Dans une partie utilisant les classes MRPG, chaque membre de l'équipe combat avec sa classe active : ses caractéristiques, ses compétences et l'équipement de sa fiche (voir [Classes MRPG](mrpg-classes.md)). Chaque adversaire a un rang : sbire, standard, élite ou boss. Un panneau à côté du combat indique qui agit ensuite, la classe, le niveau, la ligne et les ressources de chaque combattant, puis ce que l'équipe a gagné à la fin.

### Tours, compétences et ressources

- **Ordre des tours.** Il n'y a pas de jet d'initiative. Les combattants agissent sur une chronologie, et chaque action retarde le prochain tour d'un combattant. Plus sa Vitesse est élevée, plus ce délai est court : les combattants rapides agissent donc plus souvent.
- **Compétences.** **Skills** liste les compétences de la classe active et celles qui sont conservées, avec le coût de chacune et une estimation de son effet. Les compétences magiques coûtent des **MP**, qui ne reviennent pas pendant le combat. Les autres coûtent de la **Stamina**, qui revient un peu à chaque tour.
- **Défendre.** **Defend** augmente la Défense de moitié jusqu'au prochain tour du combattant et rend davantage de Stamina.
- **Munitions et éléments.** Un Marksman charge un type de munitions, et un Channeler canalise un élément, depuis le panneau à côté du combat. Changer l'un ou l'autre est gratuit. Si tu ne choisis rien, l'IA sélectionne le meilleur pour la cible.

<a id="hitting-and-damage"></a>

### Toucher et infliger des dégâts

- **Chances de toucher.** Elles augmentent avec la Compétence et la Chance de l'attaquant, et diminuent avec la Vitesse et la Chance de la cible. Elles ne descendent jamais sous 25 pour cent.
- **Coups critiques.** Ils dépendent de la Compétence de l'attaquant face à la Chance de la cible, et infligent le double de dégâts.
- **Dégâts.** Une attaque avec une arme inflige la Force plus la puissance de l'attaque, moins la Défense de la cible. Un sort, ou un coup porté avec un bâton, une baguette ou un focus, utilise la Magie contre la Résistance au lieu de la Force contre la Défense. La puissance augmente un peu avec le niveau, comme le ferait un meilleur équipement.
- **Types de dégâts.** Chaque coup possède un type : tranchant, perforant ou contondant pour les armes, un élément (feu, glace, foudre, vent, bois, terre, eau ou métal), lumière, ténèbres, poison ou magie brute (ce qu'utilise un Channeler pour frapper après avoir cessé de canaliser). Un ennemi peut être vulnérable à un type (moitié de dégâts en plus), y résister (les dégâts sont réduits de moitié), y être immunisé ou l'absorber. Une vulnérabilité ou une résistance s'affiche sur l'ennemi une fois qu'un coup l'a révélée, et l'équipe s'en souvient pour tous les ennemis de ce type. Les vulnérabilités élémentaires des ennemis suivent le cycle des cinq phases, où chaque élément l'emporte sur le suivant : le bois fend la terre, la terre endigue l'eau, l'eau éteint le feu, le feu fait fondre le métal et le métal coupe le bois.

<a id="rows"></a>

### Lignes

Une bataille Turn-based possède une première et une seconde ligne de chaque côté. Un coup de mêlée porté sur la seconde ligne inflige moitié moins de dégâts, dans les deux sens, tandis que les attaques à distance et les sorts infligent tous leurs dégâts à l'une comme à l'autre. Quand personne ne se tient sur la première ligne d'un camp, sa seconde ligne devient la première. Chaque classe a une ligne par défaut, et tu peux changer celle d'un personnage dans l'onglet **Status** (statut) de sa fiche. Les batailles Tactical n'ont pas de lignes : les positions sur le plateau déterminent qui peut atteindre qui.

### Provocations, reddition et apprivoisement

- **Provoke.** La compétence Provoke d'un Sentinel force tous les ennemis à cibler le Sentinel pendant 2 tours. Sur un plateau, un ennemi qui ne peut pas l'atteindre s'en approche autant que possible et se prépare à la place.
- **Reddition.** Un ennemi intelligent en mauvaise posture peut se rendre ou fuir. Quand les seuls ennemis restants se sont rendus, le combat propose **Spare them** (les épargner) ou **Finish them** (les achever). Dans les deux cas, l'équipe reçoit leur butin et leur expérience. Un ennemi qui transporte un trésor et prend la fuite l'emporte avec lui.
- **Apprivoisement.** Un Tracker peut apprivoiser une bête sauvage à moins de 30 pour cent de ses HP. La bête apprivoisée quitte le combat et devient un compagnon. Tu gardes ce compagnon même si tu perds ensuite le combat.

### Après le combat

Un combat remporté rapporte de l'expérience à tous ceux qui y ont participé (voir [Niveaux et expérience](mrpg-classes.md#levels-and-experience)). L'écran de victoire liste le butin et l'expérience obtenus lors du combat, et le panneau de fin affiche chaque niveau gagné sur une ligne distincte, en indiquant de combien les HP et MP maximaux ont augmenté, quelles autres caractéristiques ont progressé et quelles promotions sont désormais disponibles. Si tu perds ou si tu fuis, tu ne gagnes aucune expérience. Quand **Permadeath** (mort permanente) est activé, un membre de l'équipe à terre à la fin du combat disparaît définitivement.

Dans une partie MRPG, la **Difficulty** (difficulté) détermine le nombre et la puissance des ennemis, au lieu de multiplier leurs dégâts. En **Brutal**, les ennemis peuvent dépasser l'équipe de plusieurs niveaux.

## Les mécaniques de boss et le butin

Les ennemis puissants peuvent avoir des mécaniques de boss, des règles spéciales que le GM écrit pour ce combat. Une mécanique se déclenche à intervalle régulier, par exemple tous les quelques rounds, ou quand le boss passe sous un seuil de vie défini. Elle peut frapper toute ton équipe, renforcer le boss ou appliquer un effet de statut. Quand l'une d'elles se déclenche, **Combat log** l'affiche pour que tu puisses réagir.

Dans une partie MRPG, chaque boss change aussi une seule fois en cours de combat. Quand ses HP passent sous la moitié, il se débarrasse de ses maux et combat autrement. Un boss rapide devient plus rapide mais se défend moins bien, et un boss en armure s'en débarrasse pour gagner en vitesse. Un boss qui combat à distance ou avec des sorts passe un tour à préparer un coup contre toute l'équipe, ce qui te laisse le temps de te défendre ou de l'achever avant. Un soigneur dresse un bouclier.

Quand tu gagnes, les ennemis lâchent du butin, qui va directement dans les sacs de l'équipe. Les objets ont une rareté : commun, peu commun, rare, épique et légendaire. Une difficulté plus élevée oriente le butin vers les objets plus rares et en donne un peu plus. Une notification indique ce qui est tombé, et le GM est informé que le butin est déjà dans tes sacs.

Les objets lâchés dépendent de ta partie. Dans une partie dont l'ensemble de règles a ses propres tables de butin, les ennemis lâchent plutôt les objets de l'ensemble de règles, et un ensemble de règles qui désactive les objets propres à Game mode ne fait tomber que les siens.

## Quick-time events

Le GM peut déclencher un Quick-time event (QTE) pour les moments rapides, comme une esquive ou une poursuite. Un panneau apparaît par-dessus l'écran avec une barre de compte à rebours qui rétrécit, le message **React quickly!** et un bouton numéroté par choix. Clique sur l'action voulue avant la fin du chrono pour gagner un bonus. Plus tu réagis vite, plus le bonus est important. Si le temps s'écoule, tu prends un malus à la place. Un QTE n'utilise aucun dé.

Pour désactiver les QTE (jeu avec un lecteur d'écran ou sans limite de temps), désactive **Quick time events** à l'étape **Features** (fonctionnalités) de l'assistant.

## Le combat sur téléphone

Sur un téléphone, les boutons d'action restent collés en bas de l'écran. Les panneaux qui ne tiennent pas passent dans un tiroir qui glisse depuis le bas, doté de quatre onglets au maximum : **Party** (les membres de l'équipe et leur vie), **Mech** (les règles spéciales du combat, s'il en a), **Cues** (les répliques prononcées par les combattants pendant le combat, s'il y en a) et **Log** (le compte rendu round par round). Touche un onglet pour ouvrir son tiroir. Pour le fermer, touche en dehors du tiroir ou touche son bouton de fermeture.

<a id="reference-legacy-games"></a>

## Référence : parties Legacy

Les règles de cette section s'appliquent aux parties **Legacy**, ainsi qu'aux parties dont l'ensemble de règles utilise sa fiche de personnage dans les batailles propres à Marinara. Une partie utilisant les classes **MRPG**, comme toute nouvelle partie, combat plutôt selon les règles de [Batailles dans une partie MRPG](#battles-in-an-mrpg-game).

<a id="how-combat-math-works"></a>

### Comment les combats se calculent

Chaque round est réglé par des calculs de dés fixes, pas par l'IA. Le combat reste ainsi équitable et cohérent. Un d20 est un dé à vingt faces (de 1 à 20). Pour les batailles Tactical, consulte aussi [Ordre des tours](#turn-order) et [Ligne de vue, couvert et hauteur](#sight-cover-and-height).

**Initiative.** Au début de chaque round, chaque combattant lance un d20 et ajoute un bonus tiré de sa Vitesse (la Vitesse divisée par 5, arrondie à l'inférieur). Les totaux les plus élevés agissent en premier. Un combattant saute le round s'il est gelé, étourdi ou emprisonné, ou si sa Vitesse est tombée à 0.

**Attaque et défense.** Quand un combattant en attaque un autre :

1. L'attaquant lance un d20 et ajoute un bonus tiré de sa caractéristique d'Attaque.
2. Le défenseur lance un d20 et ajoute un bonus tiré de sa caractéristique de Défense.
3. Si le total de l'attaquant est inférieur, l'attaque rate.
4. Un coup critique tombe sur un 20 naturel, ou quand l'attaquant dépasse le défenseur de 10 ou plus.

**Dégâts.** Quand un coup porte, les dégâts de base viennent de la caractéristique d'Attaque de l'attaquant et augmentent avec le niveau. Des d6 supplémentaires s'y ajoutent, et les combattants de plus haut niveau en lancent davantage. Un coup critique multiplie le total par 1,5. La Défense du défenseur retire ensuite de ces dégâts jusqu'à 40 pour cent de sa propre valeur.

<a id="difficulty-scaling"></a>

#### L'ajustement selon la difficulté

Dans une partie Legacy, les dégâts sont ensuite ajustés selon la **Difficulty** que tu définis dans l'assistant de configuration. Les modificateurs de météo et d'effets de statut s'appliquent après lui. Le multiplicateur ne s'applique qu'aux attaques des ennemis : une partie plus difficile fait frapper les ennemis plus fort, tandis que les dégâts de ton équipe restent les mêmes.

| Difficulté | Multiplicateur des dégâts ennemis |
| --- | --- |
| Casual | 0,6 |
| Normal | 1,0 |
| Hard | 1,3 |
| Brutal | 1,6 |

Ces multiplicateurs font partie des règles propres à Marinara. Un ensemble de règles fournit sa propre politique de difficulté.

### Les effets de statut et les réactions élémentaires

Une partie MRPG a ses propres types de dégâts (voir [Toucher et infliger des dégâts](#hitting-and-damage)), et les effets de ses compétences, comme Poisoned, Asleep ou Slowed, sont décrits sur chaque compétence.

Un effet de statut est une modification temporaire de l'Attaque, de la Défense, de la Vitesse ou des HP d'un combattant. Les buffs aident, les debuffs pénalisent. Un statut dure un nombre de rounds défini, puis disparaît. Les effets de type poison drainent des HP à chaque round et les effets de type régénération en rendent. Gelé, étourdi et emprisonné font passer son tour au combattant.

Certaines attaques et compétences portent un élément. Le premier élément qui touche une cible y laisse une aura, une trace persistante. Un élément différent qui frappe la même cible déclenche une réaction élémentaire, qui ajoute des dégâts bonus et souvent un effet de statut. Parmi les réactions : Melt, Shatter, Overload, Superconduct, Toxic Blaze, Purification, Eclipse et Electrotoxin. Elles se produisent automatiquement : tu n'as pas à les activer.

#### Les éléments

Une partie Legacy utilise les six éléments classiques : feu, glace, foudre, poison, sacré et ombre.

La pluie et les tempêtes en terrain découvert affaiblissent le feu et renforcent la foudre. Dans un combat tactique, un élément frappe plus fort contre un élément qu'il domine et moins fort contre un élément qui le domine.

## Référence : les combats tactiques

<a id="tactical-battles-and-terrain"></a>

### Combats tactiques et terrain

<a id="battlefield-scenes"></a>

Tu n'as aucun réglage de champ de bataille à remplir à la création d'une partie. Chaque combat reçoit son propre plateau, généré à partir d'une nouvelle graine et des indications du GM pour la scène. Le GM fournit l'environnement, la formation et de brèves indications de terrain, qui peuvent demander des zones de terrain et des obstacles près du centre ou d'un bord. Marinara crée les cases et les positions de départ exactes, disposées selon le lieu du combat : une forêt a des arbres où se cacher, un donjon a des murs et des couloirs, une ville a des rues. Le champ de bataille accepté est enregistré : une actualisation restaure donc ce plateau.

Marinara vérifie la description et la disposition. Il conserve le terrain demandé tout en gardant la rencontre accessible.

Si les contraintes ne peuvent pas coexister, le combat signale le problème. **Use generated terrain** (utiliser un terrain généré) démarre alors sans les éléments de terrain refusés. Marinara ne retire jamais d'éléments de terrain demandés sans te le dire.

| Terrain | Marche | Défense et esquive |
| --- | --- | --- |
| Plaine | Coûte 1 point de déplacement | Aucun bonus |
| Forêt | Coûte 2 points de déplacement | +1 en défense, +15 points de pourcentage d'esquive |
| Ruines | Coûte 1 point de déplacement | +1 en défense, +10 points de pourcentage d'esquive |
| Montagne, eau, mur | Bloque la marche | Aucun bonus |

Les unités qui disposent d'une capacité établie de vol ou de téléportation se déplacent autrement :

- **La marche** suit les cases de sol accessibles. Les unités ennemies bloquent le passage, et une unité ne peut pas terminer sur une case occupée.
- **Le vol** franchit le terrain et les unités pour un point de déplacement par case, forêts comprises. Une unité volante peut rester au-dessus d'une case autrement bloquée, mais ne peut pas terminer sur une autre unité.
- **La téléportation** ignore le terrain et les unités situés entre le départ et l'arrivée. La destination doit être à portée de déplacement, libre et praticable à pied. Elle ne peut pas se trouver dans un mur, sur une montagne ou au-dessus de l'eau sans support.

Ces deux modes spéciaux utilisent le budget de déplacement actuel et la distance en ligne droite entre cases (sans diagonale). Ils conservent les bonus de défense et d'esquive du terrain d'arrivée et ignorent la hauteur. L'altitude d'une unité volante, les plafonds, ainsi que les coûts et les exigences de visibilité propres aux sorts ne sont pas représentés. L'invocation ne fait pas encore partie du combat propre à Marinara.

<a id="turn-order"></a>

### Ordre des tours

Une bataille Tactical se joue tour par tour de l'une de ces deux façons :

- **One at a time, by initiative** : chaque unité reçoit une place dans un ordre tiré aux dés, et seule l'unité dont c'est le tour peut agir. Le plateau affiche l'ordre.
- **Your whole party, then the enemies** : chaque unité de l'équipe peut agir, puis la phase ennemie se joue. Les parties VN utilisent ce mode.

Pour le changer, ouvre **Chat settings**, déplie **Combat style** et choisis un **Turn order**. Ce réglage apparaît tant que le **Battle system** est sur Tactical, sauf si l'ensemble de règles de la partie gère ses propres combats. Le changement s'applique à partir de la bataille suivante. Une bataille en cours garde son ordre.

<a id="sight-cover-and-height"></a>

### Ligne de vue, couvert et hauteur

- **Ligne de vue.** Les murs et les montagnes bloquent la ligne de vue. Une unité ne peut attaquer, utiliser une compétence ou utiliser un objet que sur une cible qu'elle voit.
- **Couvert.** Ce qui se trouve entre l'attaquant et la cible protège la cible. Une case de forêt ou de ruines sur le trajet, ou un mur ou une montagne qui bloque une partie de la vue, donne un demi-couvert. Un mur ou une montagne qui bloque la plus grande partie de la vue donne un couvert aux trois quarts. Un demi-couvert retire 15 points de pourcentage aux chances de toucher, et un couvert aux trois quarts en retire 30. Le bonus de la case de la cible et son couvert ne s'additionnent pas : seul le meilleur compte.
- **Hauteur.** Sur un plateau avec des montagnes, une montagne s'élève sur deux niveaux et le sol qui l'entoure sur un niveau. Monter d'un niveau coûte un point de déplacement de plus, et descendre ne coûte rien. Une différence de deux niveaux ou plus est une falaise, que personne ne peut franchir à pied. Les hauteurs bloquent aussi la ligne de vue entre deux cases plus basses. Attaquer vers le bas depuis une hauteur ajoute 10 aux chances de toucher, une attaque à distance depuis une hauteur porte une case plus loin, et un couvert bas comme une forêt ne cache pas une cible vue d'en haut.

## Guides associés

- [Game mode : combats avec un ensemble de règles](fighting-on-a-ruleset.md)
- [Game mode : jets de dés et jets de compétence](dice-and-skill-checks.md)
- [Game mode : l'équipe et les PNJ](party-and-npcs.md)
- [Game mode : premiers pas](getting-started.md)
- [Rencontres de combat (Roleplay)](../roleplay/combat-encounters.md)
