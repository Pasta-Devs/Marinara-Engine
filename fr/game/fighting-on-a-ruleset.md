# Game mode : combats avec un ensemble de règles

Certains ensembles de règles, comme 5e (SRD 5.1), résolvent une bataille entière selon leurs propres règles au lieu de simplement fournir des valeurs numériques au système de combat propre à Marinara. Ce guide montre à quoi ressemble un tel combat et comment jouer ton tour. Pour les parties utilisant les règles propres à Marinara, voir [Game mode : combat](combat.md). Pour choisir un ensemble de règles, voir [Jouer avec un ensemble de règles](rulesets.md).

Tu ne déclenches pas ces combats. Le Game Master (GM, le maître du jeu) en déclenche un quand l'histoire le demande, comme dans toute partie. Marinara le construit à partir des fiches de l'équipe et des créatures de l'ensemble de règles, ou à partir d'adversaires que le GM décrit dans les termes de l'ensemble de règles.

> **Remarque :** quand **Préférence de combat** est sur **Narrated** (raconté), aucun combat de l'ensemble de règles ne démarre. Le GM raconte le combat dans l'histoire, et Marinara effectue les jets d'attaque à partir des fiches de personnage. Voir [Batailles Narrated](combat.md#narrated-battles).

## L'écran de combat

L'écran est celui de l'ensemble de règles :

- **Le menu** présente les attaques et les capacités de ton personnage. Chaque entrée indique ce qu'elle dépense dans l'économie d'actions de l'ensemble de règles (ce que tu peux faire à chaque tour) et dans ses réserves (des stocks comme les emplacements de sorts).
- **Le panneau en dessous** (à côté du plateau sur un champ de bataille, ou dans les onglets **Actions** et **Ordre des tours** sur un téléphone) affiche l'ordre des tours, le round, les états de chacun sous les noms de l'ensemble de règles et ce qui reste de chaque budget.
- **Le journal** affiche le vrai calcul, par exemple "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit."

Marinara enregistre chaque action sur la fiche du personnage dès qu'elle a lieu. Tu ne perds rien si tu fermes l'onglet en plein combat, et après le combat, le GM est informé que les valeurs numériques sont définitives.

Pour consulter une action sans l'exécuter, survole-la avec la souris ou utilise la touche <kbd>Tab</kbd> pour placer le focus dessus. Sur ton téléphone, touche **Inspect action** (examiner l'action) à côté de l'action. Tu verras la description et les effets possibles prévus par l'ensemble de règles. Appuie sur <kbd>Esc</kbd> ou touche l'écran en dehors de l'encadré pour le fermer.

## Jouer ton tour

1. Lis le journal et le panneau pour connaître le round, l'ordre et tes budgets.
2. Choisis une attaque ou une capacité dans le menu.
3. Si elle a besoin d'une cible, choisis-en une dans la liste. Sur un champ de bataille, tu peux aussi cliquer sur une cible sur le plateau.
4. Lis la ligne du journal pour voir ce qui s'est passé.
5. Quand il ne reste rien à faire, ou si tu veux passer ton tour, choisis **Terminer le tour**.

Si tu ne peux pas agir, une action peut manquer volontairement dans le menu. Vérifie ces points :

- L'action coûte plus que ce qu'il te reste. Regarde les budgets (ce qui reste de chaque réserve et de chaque action) dans le panneau.
- L'action dépasse une limite par tour sur une ressource. Le menu la propose de nouveau à ton prochain tour.
- L'action est un moyen de te libérer, que le menu ne montre que tant que quelque chose te retient.
- L'action a besoin d'une cible et personne n'est à portée. Le menu indique **Personne n'est à portée. Rapproche-toi.** Voir [Sur un champ de bataille](#on-a-battlefield).

Le menu regroupe ses choix sous ces titres, quand l'ensemble de règles les a :

| Groupe | Ce qu'il contient |
| --- | --- |
| **Attacks**, **Abilities**, **Items** | Tes attaques, tes capacités et tes objets. |
| **Standard actions** | Les actions courantes de l'ensemble de règles. |
| **Stat block actions** | Les actions que liste le bloc de statistiques d'une créature. |
| **Contests** | Les saisies, les bousculades et les libérations (voir [Confrontations](#contests)). |
| **Movement** | La marche sur un champ de bataille (voir [Sur un champ de bataille](#on-a-battlefield)). |
| **Spend symbols** | Ce que les symboles restants permettent d'obtenir, dans un ensemble de règles à dés à symboles. |
| **Reload**, **Switches** | Le rechargement, et les interrupteurs que définit l'ensemble de règles. |
| **End of turn** | La fin de ton tour. |

## Ce qu'un tour peut contenir

L'ensemble de règles décide de ce que tu peux faire en un tour.

- Une attaque peut infliger plusieurs types de dégâts. Les jets de dégâts, les résistances et les jets de sauvegarde sont traités séparément pour chaque type, mais le tout compte comme une seule attaque.
- Dépenser une action peut donner droit à plusieurs attaques. Tant qu'il t'en reste, le menu les propose sans coût et indique combien il en reste. Entre deux attaques, tu peux utiliser autre chose ou marcher.
- Une capacité peut ne rien coûter, te donner une seconde action pour ce tour seulement, ou te permettre de sprinter, de te désengager ou de te cacher avec une plus petite part de ton tour.
- Ce que ton personnage fait toujours, comme des dégâts supplémentaires au premier coup réussi d'un tour, s'applique automatiquement et apparaît dans le journal.

## États

Un état est un effet durable sur un combattant. Selon l'ensemble de règles, il peut rendre tes jets de sauvegarde (les jets pour résister à un effet) plus difficiles ou plus faciles, réduire de moitié tous les dégâts, ou t'empêcher d'attaquer celui qui t'a infligé cet état ou de t'approcher de lui. Certains états prennent fin quand ce combattant tombe. Un état peut aussi modifier un nombre : s'ajouter à ta défense, ajouter ou retirer des dés à tes attaques, tes jets de sauvegarde et tes confrontations, ou te ralentir. Le journal montre chaque état à côté du jet qu'il a modifié, et les chances de réussite affichées dans le menu en tiennent compte. Certains états durent jusqu'au début de ton prochain tour, ou seulement jusqu'à la prochaine attaque ou sauvegarde à laquelle ils s'appliquent. Un ensemble de règles peut aussi compter quelque chose comme l'épuisement sur une piste de ta fiche. Chaque niveau ajoute une pénalité supplémentaire tant qu'il dure.

## Quand un personnage tombe

Certains ensembles de règles comptent l'agonie comme un seul nombre qui monte et descend, au lieu de compter séparément les réussites et les échecs. La carte d'état montre le libellé du compteur et une rangée de points, un par étape vers la mort, remplis jusqu'à la valeur actuelle du personnage. Dans l'ordre des tours, la ligne du personnage affiche aussi cette valeur, et les points apparaissent quand tu ouvres la ligne. Un lecteur d'écran dit "Dying 2 of 4", et le journal emploie la même formule. Les noms sont ceux de l'ensemble de règles, de même que les étiquettes d'un personnage déjà blessé auparavant (meurtri) et de celui sur qui pèse une condamnation (condamné). Chacune de ces valeurs ne s'affiche que lorsqu'elle est supérieure à 0.

- **Tomber.** À 0 point de vie, un personnage commence à mourir au nombre que fixe l'ensemble de règles, par exemple 1, ou plus haut, comme 2 après un coup critique. La valeur de meurtri s'ajoute à ce nombre : un personnage qui a déjà été en agonie commence donc plus près de la mort la fois suivante. La plupart des ensembles de règles rendent aussi le personnage inconscient et font passer son tour juste avant celui pendant lequel il est tombé. Sous cette règle, la force d'un coup ne tue jamais à elle seule : un personnage meurt quand le compteur atteint sa limite.
- **Le test de récupération.** Au début du tour du personnage en agonie, Marinara lance un test simple contre un nombre qui monte avec le compteur. Tu ne le lances pas et tu ne peux pas le passer. Une réussite abaisse le compteur et une réussite critique l'abaisse de 2. Un échec le relève et un échec critique le relève de 2. Un résultat est critique lorsqu'il dépasse le nombre d'au moins 10 ou lui est inférieur d'au moins 10. En outre, la face la plus haute du dé améliore ensuite le résultat d'un cran et la plus basse l'aggrave d'un cran. Le journal montre le jet, le nombre à atteindre et le changement : "Mira's recovery check: 15 against 12, success. Dying 2 to 1."
- **Être blessé à terre.** Chaque coup relève le compteur du montant défini par l'ensemble de règles, et un coup critique peut le relever davantage.
- **Atteindre 0.** Si le compteur tombe à 0, le personnage cesse de mourir et meurtri monte de 1, mais il reste à terre à 0 point de vie et ne fait plus de tests. Un allié peut encore le soigner, et un nouveau coup fait recommencer l'agonie.
- **Être soigné.** Des soins au-dessus de 0 point de vie réveillent le personnage, qui agit à son prochain tour. S'il était encore en agonie, elle prend fin et meurtri monte de 1, à moins que l'ensemble de règles ne dise que ce genre de soins ne le fait pas monter. Un personnage déjà stable garde la valeur de meurtri reçue quand le compteur a atteint 0.
- **Mourir.** Quand le compteur atteint la limite de l'ensemble de règles, le personnage est mort. Condamné abaisse cette limite.
- **Échapper à la mort.** Un ensemble de règles peut laisser des points, comme des points de héros, sauver un personnage. Marinara les dépense alors tous de lui-même au moment où le personnage devrait mourir, sans te le demander d'abord. Le personnage cesse d'être en agonie et reste stable à 0 point de vie, et meurtri ne monte pas. Le journal dit ce qui a été dépensé. Sans points, le personnage meurt. Les points n'aident pas quand condamné abaisse la limite jusqu'à la valeur actuelle du personnage, ni contre un effet qui tue net.
- **Premiers secours.** Un ensemble de règles peut proposer une action de premiers secours à quelqu'un qui se trouve juste à côté d'un personnage en agonie. Plus ce personnage est proche de la mort, plus le nombre à atteindre est élevé. Une réussite stabilise le personnage en agonie, et un échec critique peut le rapprocher d'un cran de la mort.
- **Plus personne debout.** Le combat est perdu quand plus personne dans ton équipe n'est debout, même si quelqu'un est encore en agonie. Il continue seulement si un personnage en agonie régénère de la santé et que cela peut le remettre debout.

Comme dans le reste du combat, Marinara enregistre la santé, les dégâts et les compteurs sur la fiche à mesure qu'ils changent. Le GM continue de gérer ce que ton ensemble de règles lui confie, comme retirer meurtri après un traitement ou un repos.

## Ensembles avec réserves de dés

Certains ensembles de règles résolvent les tests en lançant une réserve de dés et en comptant ceux qui atteignent un nombre cible. Leurs combats utilisent les réserves de dés de la même façon.

- **Attaques.** Une attaque lance ta réserve et doit obtenir un certain nombre de succès pour toucher, au moins un. Chaque succès au-delà ajoute un dé aux dégâts. Les dégâts sont aussi lancés sous forme de dés.
- **Absorption.** La cible peut absorber une partie des dégâts selon le type de dégâts. L'absorption est une défense qui fonctionne de deux façons : elle lance des dés qui retirent chacun un point de dégâts, ou elle retire des dés de dégâts avant leur lancer. Les dégâts restants sont inscrits comme blessures.
- **Pénalités et états.** Ta pénalité de blessures retire des dés de tes réserves comme de tes tests, et un état ajoute ou retire des dés. Les jets de sauvegarde et les confrontations sont aussi des réserves.
- **Le journal** indique combien de dés ont été lancés, le nombre qu'ils devaient atteindre, combien de succès ils ont obtenus et ce que l'absorption a retiré.
- **Initiative et limites.** Un tel ensemble de règles peut relancer l'initiative à chaque round, et limiter la quantité d'une ressource que tu dépenses en un tour.

Certains ensembles à réserves gardent l'initiative comme un seul nombre valable pour tout le combat, que les attaques font bouger. Tu choisis comment mener chaque attaque : prendre pour toi une partie du nombre de ta cible au lieu de la blesser, ou dépenser ton propre nombre comme dés de dégâts. Une attaque qui dépense et qui touche réinitialise ton nombre. Une attaque qui rate t'en coûte autant que le prévoit l'ensemble de règles. Un combattant dont le nombre tombe au seuil d'effondrement de l'ensemble de règles (une limite basse fixée par cet ensemble) s'est effondré et ne peut plus dépenser tant qu'il n'a pas récupéré. L'ordre suit les nombres à chaque round, et le nombre de chacun s'affiche à côté de sa santé.

Un ensemble de règles qui lance des dés à symboles narratifs, comme un système de type Genesys, les utilise aussi pour combattre. Une attaque lance tes dés contre les dés de difficulté de la cible, les symboles s'annulent comme lors d'un test et les symboles restants décident si l'attaque touche. L'ensemble de règles indique ce que les symboles restants permettent d'obtenir : le GM n'a donc jamais à en décider.

<a id="contests"></a>

## Confrontations

Un ensemble de règles peut permettre à n'importe qui dans un combat de lancer une confrontation : un jet contre un adversaire. Tu peux saisir quelqu'un, le renverser ou le repousser, ou te libérer d'une prise. Dans la plupart des confrontations, les deux camps lancent les dés et ajoutent leur propre nombre, et le total le plus élevé l'emporte. Dans d'autres, toi seul lances, contre un nombre fixe ou un nombre tiré de la propre sauvegarde ou compétence de ton adversaire. Le menu affiche tes chances de gagner avant que tu choisisses.

- Réussir une saisie immobilise ton adversaire jusqu'à ce qu'il se libère ou que tu tombes. Échouer n'a généralement aucun effet.
- Dans un ensemble de règles avec des réussites et des échecs critiques, une confrontation peut faire plus sur une réussite critique. Un échec critique peut aussi te coûter quelque chose, par exemple en te renversant.
- Se libérer n'apparaît dans le menu que tant que quelque chose te retient, et seulement contre celui qui te retient.
- Une poussée ne déplace la cible que sur un champ de bataille, et la cible s'arrête aux murs et à quiconque se trouve sur le chemin.

## Répondre à l'action de quelqu'un d'autre

Certaines capacités sont des réactions : tu les utilises en réponse à l'action d'un autre combattant plutôt que pendant ton propre tour. Le combat se met en pause et le menu propose ta réaction à côté de **Ne pas réagir** quand :

- un adversaire s'apprête à utiliser quelque chose,
- quelque chose te vise,
- une attaque vient de te toucher, ou
- quelque chose vient de te blesser,

et que tu disposes d'une réaction pour ce moment. Après un coup, le journal indique le jet d'attaque et la défense contre laquelle il a été lancé, pour que tu voies si une réaction comme Shield ferait rater l'attaque. Si tu utilises cette réaction, Marinara vérifie de nouveau le même jet et le journal indique si l'attaque touche toujours.

Les adversaires peuvent aussi réagir, par exemple avec une parade. Un contre peut arrêter la capacité d'un adversaire avant qu'elle ait lieu, quelle que soit sa cible, tant que l'adversaire est à portée du contre. Un ensemble de règles peut préciser qu'un contre ne fonctionne que contre certains types de capacités, comme les sorts. Ce que coûtait la capacité arrêtée est quand même dépensé, et personne ne peut réagir à un contre.

<a id="on-a-battlefield"></a>

## Sur un champ de bataille

Un ensemble de règles peut définir la distance que couvre une case du champ de bataille, en pieds, en pas ou dans sa propre unité. S'il le fait et que le réglage **Préférence de combat** de ta partie est sur **Tactique**, le combat se déroule sur un champ de bataille : les mêmes plateaux générés, terrains et déploiements que les [batailles Tactical](combat.md#tactical-battles-and-terrain) propres à Marinara. Un ensemble de règles sans distance, ou une partie réglée sur **Turn-based**, combat sans positions, et chacun peut cibler n'importe qui.

Sur le champ de bataille, les nombres de l'ensemble de règles déterminent tout :

- La distance que tu peux parcourir en un tour vient de la règle de mouvement de l'ensemble de règles ou de la vitesse de la créature.
- La portée d'une arme, au contact ou à distance, vient de ses propres lignes.
- La zone d'une capacité devient une véritable explosion, un cône ou une ligne, et un mur bloque un tir.
- Se tenir derrière quelque chose ajoute ce que l'ensemble de règles prévoit pour le couvert.
- Sortir de la portée de quelqu'un lui permet de te frapper si l'ensemble de règles définit un coût pour une telle attaque.
- Le mouvement suit huit directions à une case chacune, comme sur les grilles de jeu sur table. Ce n'est pas le modèle à quatre directions des batailles Tactical propres à Marinara.

Utiliser le plateau :

1. Chaque case est un bouton à part entière. Utilise le pointeur ou les flèches du clavier. Chaque case indique ce qu'elle est, qui s'y tient et ce qu'il en coûte d'y aller.
2. Choisis **Se déplacer**. Les cases que tu peux atteindre s'éclairent avec leur coût dans l'unité de l'ensemble de règles. Le chemin se dessine quand tu passes le pointeur sur une case ou que tu lui donnes le focus. Une case ambrée indique que quelqu'un t'attaquerait sur le trajet, et les personnes concernées sont nommées sous le plateau.
3. Choisis quelque chose qui a besoin d'une cible. Les cibles valides s'éclairent, et tu peux cliquer dessus sur le plateau ou dans la liste.
4. Pour une capacité de zone, vise une case. Les cases que tu peux viser sont éclairées, et celle sous ton pointeur indique qui la capacité toucherait, alliés compris.
5. Appuie sur <kbd>Esc</kbd> pour abandonner un choix inachevé et ramener le focus du clavier sur le menu.

Tu peux dépenser ton déplacement avant et après une action. Le menu revient avec ce qu'il reste, et le panneau l'affiche sous **Movement** dans l'unité de l'ensemble de règles.

Certains ensembles de règles font payer une action pour marcher. Ton tour commence alors sans déplacement, et chaque case indique ce qu'elle coûte, comme "1 action". Un seul **Se déplacer** peut te donner plusieurs fois la distance que ta vitesse te permet de parcourir, et le journal dit combien d'actions il a dépensées. La distance que tu as achetée sans l'utiliser est perdue quand tu fais autre chose qui coûte l'une de ces actions : utilise donc la distance achetée avant de frapper, ou marche en dernier.

Un ensemble de règles peut exploiter davantage le champ de bataille : un couvert gradué jusqu'au couvert aux trois quarts, des hauteurs qui modifient les attaques et les chutes, des créatures qui volent, nagent, grimpent ou creusent, **Hide** (se cacher) et **Search** (fouiller) dans le menu, et une pause qui demande à un adversaire s'il veut frapper quand quelqu'un se dégage de lui. Ce qu'un combat utilise parmi ces éléments dépend de l'ensemble de règles. Un ensemble de règles peut aussi permettre à une créature de se faufiler dans un espace plus petit, de monter une monture ou de traîner quelqu'un qu'elle tient. Une créature volante traverse l'eau et franchit les dénivelés de toute hauteur, mais pas un mur.

## Guides associés

- [Game mode : jouer avec un ensemble de règles](rulesets.md)
- [Game mode : le combat](combat.md)
- [Game mode : les dés et les tests de compétence](dice-and-skill-checks.md)
- [Écrire des ensembles de règles de Game mode](../extending/writing-rulesets.md)
