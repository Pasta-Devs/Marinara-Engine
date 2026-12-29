# Rencontres de combat (Roleplay)

Une rencontre de combat ajoute à une scène Roleplay un écran de bataille tour par tour, avec des barres de vie, la liste des ennemis et de l'équipe, et un journal de combat. Elle est facultative. Un chat sans elle se joue comme un Roleplay ordinaire. Game mode a son propre combat, distinct : voir [De quel combat s'agit-il ?](../game/combat.md#which-combat-is-this).

## Activer le combat

Un agent est un assistant qui travaille en parallèle des réponses. L'agent **Combat** ajoute la fonctionnalité de bataille. Il est désactivé par défaut : tu l'actives donc chat par chat.

Avant de commencer : installe **Combat** depuis **Agents → Agent organizer**.

1. Ouvre le chat. Ouvre **Chat settings** (réglages du chat) avec le bouton de curseurs dans le chat.
2. Va dans **Agents**.
3. Active **Enable agents** (activer les agents) s'il est désactivé.
4. Ajoute l'agent **Combat** depuis les listes sous l'interrupteur.

Un bouton **Encounter** (rencontre) apparaît alors au-dessus de la zone de saisie, avec une icône d'épées croisées. Son infobulle indique **Start combat encounter**.

Si ça n'a pas marché : sans ce bouton, l'agent **Combat** n'est pas actif dans ce chat. Pour le fonctionnement des agents, voir [Agents : des aides IA pour tes chats](../agents/agents-overview.md).

## Lancer une rencontre

1. Clique sur **Encounter**. La fenêtre **Configure combat narrative** s'ouvre. Dans cette fenêtre, tu règles le style d'écriture que l'IA emploie.
2. Choisis le style de **Combat narration** (pendant l'affrontement) et de **Summary narration** (le résumé écrit dans le chat à la fin). Les deux groupes ont les quatre mêmes réglages, listés ci-dessous. Les valeurs par défaut conviennent : tu peux donc cliquer tout de suite sur **Begin combat** (commencer le combat).
3. Facultatif : choisis un **Spellbook** (grimoire). Un grimoire est un lorebook (un recueil enregistré de faits sur ton univers) qui liste les sorts et les capacités disponibles pendant l'affrontement. Laisse le réglage sur **None** (aucun) si tu n'en utilises pas.
4. Clique sur **Begin combat**. Clique sur **Cancel** (annuler) pour fermer la fenêtre sans affrontement.

Tu vois "Initializing combat encounter..." pendant que l'IA construit les ennemis, ton équipe, ainsi que leurs attaques et leurs objets. Cela peut prendre quelques secondes.

| Réglage de style | Choix |
| --- | --- |
| Temps | **Present tense**, **Past tense** |
| Personne | **First person**, **Second person**, **Third person** |
| Narration | **Omniscient** : le narrateur sait tout. **Limited** : il sait ce que sait un seul personnage. |
| Point de vue | Un champ de texte pour le personnage dont la narration suit le point de vue. Laisse-le vide pour un narrateur neutre. |

## Jouer ton tour

L'écran **Combat encounter** comporte quatre parties :

- **Enemies** (ennemis) : des cartes avec une barre de vie et les effets d'état.
- **Party** (équipe) : ton camp. Ton propre personnage porte la mention **(you)**.
- **Combat log** (journal de combat) : le compte rendu de chaque tour.
- **Your actions** (tes actions) : tes boutons.

Pendant ton tour, choisis une attaque sous **Attacks** (attaques), utilise un objet sous **Items** (objets), ou saisis une action libre dans **Custom action** (action personnalisée) et envoie-la, par exemple "I kick sand into the guard's eyes".

Quand une action a besoin d'une cible, la fenêtre **Select target** (choisir une cible) s'ouvre. Choisis un ennemi ou un allié, ou **All enemies** (tous les ennemis) pour une attaque de zone. Les actions qui ne visent qu'une zone sautent cette étape.

Pendant que l'IA calcule le tour, tu vois "Processing action..." et tes boutons sont verrouillés. Ils se déverrouillent à la fin du tour.

Si ça n'a pas marché : si l'IA renvoie des données que l'application ne peut pas lire, un écran **Combat error** s'affiche. Clique sur **Close encounter** (fermer la rencontre) pour quitter l'affrontement sans risque, puis lances-en un nouveau.

## Terminer une rencontre

- Le bouton **Conclude** (conclure), dans la barre supérieure, met fin à l'affrontement avant son terme. Une fenêtre demande confirmation, puis un résumé de combat est écrit dans le chat.
- Le **X** de la barre supérieure ferme et abandonne l'affrontement, après une fenêtre de confirmation intitulée **End combat**. Aucun résumé n'est écrit.
- Quand un camp l'emporte, une bannière affiche **VICTORY**, **DEFEAT**, **FLED** ou **INTERRUPTED**. Un résumé est écrit dans le chat dans ton style **Summary narration**. Quand il est prêt, clique sur **Close combat window** (fermer la fenêtre de combat).

Si le résumé échoue, le bouton affiche **Close anyway** (fermer quand même). Clique dessus pour revenir à la scène sans résumé.

## Laisser les personnages déclencher un combat

Active la commande **Combat** pour laisser un personnage déclencher un affrontement avec `[combat]` quand la scène tourne au combat. Voir [Laisser les personnages déclencher un combat](commands.md#let-characters-start-a-fight).

## Les différences avec le combat de Game mode

- En Roleplay, tu lances une rencontre avec **Encounter**, ou un personnage en déclenche une avec la commande **Combat**. En Game mode, c'est le Game Master (le maître du jeu) qui déclenche le combat quand l'histoire l'exige.
- Le combat en Roleplay a besoin de l'agent **Combat**. Le combat de Game mode, non.
- Les deux systèmes utilisent des écrans de bataille différents.

## Guides associés

- [Mode Roleplay : premiers pas](getting-started.md)
- [Commandes Roleplay](commands.md)
- [Agents : des aides IA pour tes chats](../agents/agents-overview.md)
- [Référence des agents téléchargeables](../agents/built-in-agents.md)
- [Le combat en Game mode](../game/combat.md)
