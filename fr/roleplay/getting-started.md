# Mode Roleplay : premiers pas

Le mode Roleplay est le mode de chat pensé pour les histoires. Il ajoute un plateau derrière tes messages (un arrière-plan et des sprites de personnages) et un affichage tête haute (HUD, heads-up display) qui montre les détails de l'histoire. Un agent est une aide qui tourne en parallèle des réponses, par exemple un agent qui suit la météo ou qui choisit un sprite.

Choisis Roleplay pour une scène d'histoire. Choisis [Conversation](../conversation/getting-started.md) pour une messagerie simple, ou [Game Mode](../game/getting-started.md) pour un jeu structuré, avec une équipe, des combats et des dés. Roleplay fonctionne comme un chat en texte seul sans génération d'images : les emplacements de sprites restent vides, l'arrière-plan est une couleur unie, et le HUD continue de suivre l'histoire.

## Lancer un roleplay

Avant de commencer : ajoute un compte dans le panneau **Connexions**. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

1. Clique sur **Chats** dans la barre supérieure, puis sur l'onglet **RP**.
2. Clique sur **Ajouter** (le bouton **+**) près du haut de la liste des chats. Son infobulle indique **Nouveau roleplay**.

Le chat s'ouvre avec **Chat Settings** (réglages du chat) et un assistant de configuration en cinq étapes. Seul le compte est obligatoire. Tu peux tout changer plus tard.

1. **Name & Connection** (nom et connexion). Nomme le roleplay (facultatif) et choisis la connexion qui répond.
2. **Pick a Preset** (choisir un preset). Un preset règle la structure du prompt et les valeurs de génération. Celui par défaut convient à la plupart des chats.
3. **Persona & Characters** (persona et personnages). Choisis ton persona et les personnages de la scène. À cette étape, un bouton nommé **Create your persona** (créer ton persona) peut te construire un persona à partir de quelques questions. Voir [Player Setup](../characters/interactive-onboarding.md).
4. **Attach Lorebooks** (attacher des lorebooks). Un lorebook est un recueil de faits sur ton univers, que l'IA lit quand leurs mots-clés apparaissent. Facultatif.
5. **Enable Agents** (activer des agents). Choisis les agents qui tournent dans ce chat. Tu peux changer cela plus tard dans **Chat Settings → Agents**.
   Les agents ne sont pas inclus dans une nouvelle installation. Installe d'abord ceux que tu veux, comme **Background**, **Expression Engine**, **World State** ou **Combat**, depuis **Agents → Agent Organizer**. Voir [Agents : des assistants IA pour tes chats](../agents/agents-overview.md).

Quand tu as terminé, tu vois le chat avec une zone de saisie. Tape ton premier message et envoie-le.

## Le plateau : arrière-plan, sprites et HUD

- **Arrière-plan** : une image pleine scène derrière tes messages, qui change en fondu. L'agent **Background** peut en choisir un à chaque tour, ou tu peux en fixer un par chat. Voir [Arrière-plans en Roleplay](backgrounds.md).
- **Sprites** : les images des personnages sur le plateau. Chaque personnage dont les sprites sont activés peut apparaître. Un personnage a besoin de sprites téléversés sur sa fiche. Sans eux, son emplacement reste vide. Voir [Sprites de personnage](../characters/sprites.md).
- **HUD** : tes trackers (date, heure, météo, lieu, personnes présentes, inventaire, quêtes, caractéristiques). Active-les dans **Chat Settings → Agents**. Voir [HUD et trackers en Roleplay](hud-and-trackers.md).

### Réglages d'affichage des sprites

Ouvre **Chat Settings** (le bouton de curseurs dans le chat), va dans **Agents** et trouve la carte **Expression Engine**. C'est l'agent qui choisit les expressions des sprites. Ces contrôles apparaissent dès qu'au moins un personnage a des sprites activés.

| Contrôle | Ce qu'il fait |
| --- | --- |
| **Sprite Source** (source des sprites) | Choisis **Expressions**, **Full-body** (corps entier) ou les deux. L'un des deux doit rester actif. |
| **Expression Size**, **Full-body Size** | Règlent la taille de chaque type de sprite. |
| **Expression Opacity**, **Full-body Opacity** | Règlent la transparence de chaque type. |
| **Default Side** (côté par défaut) | **Left** (gauche) ou **Right** (droite) : le côté où démarrent les nouveaux sprites. |
| **Expression Avatars** | Quand l'option est activée, les avatars des messages utilisent le sprite d'expression actuel du personnage. |

La taille, l'opacité, le côté et la position des sprites sont enregistrés dans ce navigateur seulement. Ils ne se synchronisent pas avec les autres appareils.

Pour déplacer les sprites à la main :

1. Clique sur **Arrange** (disposer) dans la carte **Expression Engine**. Le bouton devient **Done** (terminé).
2. Fais glisser les sprites où tu veux. Chacun est enregistré quand tu le relâches.
3. Clique sur **Done**, ou sur la petite coche au-dessus d'un sprite, pour terminer. **Reset** (réinitialiser) efface tous les placements personnalisés.

Pour définir une expression en tapant, envoie `/emote happy` pour la scène, ou `/emote "Aria" angry` pour un seul personnage. Envoie `/emote` seul pour lister les expressions de chaque personnage.

Si ça n'a pas marché : les sprites ont besoin d'une bibliothèque de sprites téléversée sur le personnage. Sans elle, l'agent d'expression tourne mais n'a rien à afficher.

## Les outils du chat

Les outils du chat (recherche, branches, résumé, contexte actif, Agent activity, Author's Notes, Gallery) sont des sections de **Chat Settings**. Ouvre-le avec le bouton de curseurs dans le chat. Voir [Vue d'ensemble des Chat Settings](../chats/chat-settings.md) pour le rôle de chacune, et [Détacher une section dans sa propre fenêtre](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Author's Notes

**Author's Notes** (notes de l'auteur) est une note que l'IA lit à chaque réponse. Utilise-la pour un rappel permanent, comme une règle de ton ou un fait caché.

1. Ouvre **Chat Settings** et déplie **Author's Notes**, sous **Agents**.
2. Tape ta note, par exemple : "Garde un ton sombre et plein de suspense."
3. Laisse le champ **Injection Depth** (profondeur d'insertion) tel quel si tu hésites. Il règle la place de la note dans le chat : 0 la place après le message le plus récent, et 4 la place quatre messages avant la fin.

Pour une note plus longue, fais glisser le coin inférieur du champ sur ordinateur. Author's Notes fonctionne de la même façon en Game Mode et en mode Conversation.

<a id="agent-activity"></a>

## Agent activity

**Agent activity** (activité des agents) montre ce que les agents du chat ont fait. Cette section apparaît dès que le chat utilise des agents ou Advanced Memory. Tu la trouves comme section à part, juste sous **Agents** dans **Chat Settings**, en bas du Tracker Panel et, sur ordinateur, en bas de la fenêtre Trackers.

- Onglet **Activity** (activité) : les sorties que les agents ont enregistrées, appelées bulles de pensée. Écarte-en une, ou utilise **Clear all** (tout effacer). Les sorties des agents personnalisés apparaissent ici aussi.
- Pendant que les agents travaillent, son icône se change en roue de chargement. Si un agent échoue, un point apparaît sur l'icône jusqu'à ce que tu l'ouvres.
- Les agents en échec sont listés avec un bouton pour réessayer. Tu peux aussi arrêter les agents en cours, relancer les trackers et utiliser **Clear Trackers** (effacer les trackers).
- Onglet **Injections** : affiché seulement quand **Debug mode** (mode débogage) est activé dans **Settings → Advanced** (Paramètres → Avancé). Il liste le texte que les agents ont ajouté au prompt de la dernière réponse, comme **Knowledge Retrieval**, **Knowledge Router** ou un agent personnalisé. Tu peux consulter et modifier un fragment, et le relancer sauf s'il vient de l'un de ces deux agents Knowledge. Une modification ne change que ce qui sera utilisé quand tu régénéreras cette même réponse, si bien que la régénération reste reproductible. Elle ne change pas la réponse affichée à l'écran.

Pour tous les agents, voir [Agents : des aides IA pour tes chats](../agents/agents-overview.md). Pour l'agent qui oriente l'histoire, voir [Narrative Director et Secret Plot](narrative-director.md).

## Combat et scènes

- Le mode Roleplay a une couche de combat légère. Installe et ajoute l'agent Combat, puis clique sur **Encounter** (rencontre) au-dessus de la zone de saisie. Voir [Rencontres de combat (Roleplay)](combat-encounters.md).
- Une scène est une branche latérale pour un flash-back ou un lieu secondaire. Voir [Scènes : créer une branche d'un roleplay](scenes.md).
- Pour orienter l'intrigue, voir [Narrative Director et Secret Plot](narrative-director.md).
- Pour jouer selon des règles sur table, avec des tests de dés et des fiches de personnage, voir [Roleplay : jouer avec un ensemble de règles](rulesets.md).

## Choisir les modèles

La connexion du chat écrit la prose des personnages. Un modèle plus puissant garde la voix d'un personnage plus cohérente sur les longues scènes. Les connexions des agents exécutent de petites tâches structurées, comme lire l'état ou choisir une expression, et les petits modèles peuvent s'y tromper. Beaucoup de gens font tourner le chat sur un modèle puissant et les agents sur un modèle rapide et bon marché. Si les valeurs du HUD ou les sprites sont souvent incorrects, passe les agents sur un modèle plus puissant. Pour les réglages du sampler, voir [Paramètres de génération](../prompts/generation-parameters.md).

## Commandes

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

Les commandes sont des actions facultatives qu'un personnage peut effectuer de lui-même, écrites dans sa réponse sous forme de courts textes entre crochets comme `[illustrate: ...]`. Les personnages peuvent afficher des [illustrations](commands.md#illustrations) et des [clips vidéo](commands.md#video-clips), jouer des [effets sonores](commands.md#sound-cues), créer des [objets de l'univers](commands.md#artifacts-on-demand), [chuchoter des secrets](commands.md#whispers-and-secrets), garder des [notes privées](commands.md#your-private-notes), lancer des dés, déclencher un combat et [t'interrompre](commands.md#character-interruptions). [Active-les](commands.md#turn-on-a-command) dans **Réglages du chat → Agents → Commandes**. Voir [Commandes Roleplay](commands.md) pour chaque commande et ses prérequis.

## Echo Chamber

**Echo Chamber** est un agent facultatif qui ajoute un public simulé qui réagit à ta scène en direct. Il fonctionne comme un chat de diffusion en direct et publie une nouvelle réaction à intervalle régulier. Active-le dans **Réglages du chat → Agents**, sur la carte **Echo Chamber**.

- Sur ordinateur, fais glisser sa barre de titre pour le déplacer, et un bord pour le redimensionner. Épingle-le pour le garder ouvert. **X** ferme la fenêtre et la réduit à un bouton déplaçable.
- Sur téléphone, il démarre dans une fenêtre compacte au-dessus des messages. Fais glisser sa barre de titre pour le déplacer, ou un bord ou un coin pour le redimensionner. **Épingler** garde la fenêtre ouverte quand tu appuies ailleurs, et **Verrouiller** t'empêche de la déplacer par accident.
- Il suit ton **Chat widget style** (style des widgets du chat) dans **Settings → Appearance → App Style** (Paramètres → Apparence → Style de l'application). Chaque chat mémorise sa disposition.

## Choix CYOA

CYOA signifie Choose Your Own Adventure, soit "l'aventure dont tu es le héros". L'agent CYOA Choices est désactivé par défaut et ne fonctionne qu'en Roleplay. Quand il est activé, il ajoute des boutons de choix cliquables après une réponse, et cliquer sur l'un d'eux l'envoie comme ton message suivant. Clique sur **Re-roll** (relancer) pour obtenir une nouvelle série de choix, ou sur **Guided** (guidé) pour écrire ce que doit faire la nouvelle série. Pour combiner des choix ou en modifier un d'abord, active **Add CYOA choices to draft** (ajouter les choix CYOA au brouillon) dans **Settings → General → Input & Editing** (Paramètres → Général → Saisie et édition). Cliquer sur un choix ajoute alors son texte à ta zone de saisie.

## Dépannage

| Symptôme | Solution |
| --- | --- |
| Une valeur du HUD est fausse. | Modifie-la à la main et verrouille-la pour que la prochaine exécution ne la modifie pas. Voir [HUD et trackers en Roleplay](hud-and-trackers.md). Si les valeurs sont souvent incorrectes, utilise un modèle d'agent plus puissant. |
| Les sprites ne changent pas. | Vérifie que le personnage a une bibliothèque de sprites. Tu peux aussi utiliser `/emote`. |
| L'arrière-plan ne change jamais. | L'agent **Background** choisit dans ta bibliothèque : ajoute donc d'autres arrière-plans. Voir [Arrière-plans en Roleplay](backgrounds.md). |
| Une réponse régénérée garde la mauvaise direction. | Active **Debug mode**, ouvre **Agent activity → Injections**, puis modifie ou relance le fragment enregistré avant de régénérer. |

Pour plus d'aide, voir [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md).

## Guides associés

- [Commandes Roleplay](commands.md)
- [Arrière-plans en Roleplay](backgrounds.md)
- [HUD et trackers en Roleplay](hud-and-trackers.md)
- [Rencontres de combat (Roleplay)](combat-encounters.md)
- [Narrative Director et Secret Plot](narrative-director.md)
- [Roleplay : jouer avec un ensemble de règles](rulesets.md)
- [Scènes : créer une branche d'un roleplay](scenes.md)
- [Sprites de personnage](../characters/sprites.md)
- [Connecter une Conversation à un Roleplay ou à une partie](../chats/connected-chats.md)
- [Macros](../prompts/macros.md)
