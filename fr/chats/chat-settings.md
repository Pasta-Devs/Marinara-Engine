# Vue d'ensemble des Chat settings

**Chat settings** (réglages du chat) est le panneau d'options du chat ouvert : son modèle, ses personnages, ses agents, la recherche, les résumés, les branches et la galerie. La plupart des réglages n'appartiennent qu'à ce chat.

<a id="opening-chat-settings"></a>

## Ouvrir Chat settings

1. Ouvre un chat.
2. Appuie sur le bouton **Chat settings** (l'icône de curseurs). Un panneau s'ouvre. Sur téléphone, **Help** (aide), le bouton **?**, affiche un guide des icônes.
3. Appuie sur le titre d'une section pour l'ouvrir. Appuie à nouveau sur le titre pour la replier.

Chat settings s'ouvre tout seul quand tu crées un chat. Pour le fermer, appuie sur son **X** ou à nouveau sur le bouton de curseurs.

Sur téléphone, le bouton flotte au-dessus du chat et tu peux le faire glisser où tu veux. Pour le placer dans la barre du haut, à côté de **More**, active **Chat settings in the top bar** (Chat settings dans la barre du haut) dans **Settings → Appearance → App style**.

Sur ordinateur, le bouton de curseurs se trouve au départ en haut à droite du chat. Si le Tracker panel est affiché à droite, il se trouve au départ à gauche de ce panneau. Le Tracker panel est un panneau latéral de Roleplay qui montre ce que suivent les agents (des aides qui s'exécutent en parallèle des réponses), comme les personnages présents dans la scène.

Tu peux faire glisser le bouton de curseurs à un endroit plus pratique. Il s'aligne automatiquement sur les boutons voisins du chat pendant le déplacement. Sur ordinateur, maintiens <kbd>Alt</kbd> pour le placer librement. Chaque chat mémorise sa position. Un petit point sur le bouton indique que les agents travaillent. Dans un chat Roleplay avec Advanced memory recall, un point fixe dans l'autre coin signale que certains souvenirs de scène demandent ton attention. Voir [Corriger les problèmes de mémoire](../agents/advanced-memory.md#fixing-memory-problems).

La première fois que tu ouvres un chat, une courte vidéo montre comment disposer les boutons et les fenêtres. Clique sur **Compris**. La vidéo reste masquée dans tes autres chats et après une actualisation de la page. Pour garder les conseils de disposition masqués dans un chat, clique sur le **X** à côté d'eux (**Masquer ces astuces pour ce chat**, masquer ces conseils pour ce chat).

## Trouver un réglage

Le champ de recherche en haut de Chat settings trouve les sections et les réglages qu'elles contiennent, même dans les sections fermées.

1. Tape quelques mots dans **Search settings…** (rechercher dans les réglages), par exemple `recollections`.
2. Choisis un résultat. Sous chacun, tu vois la section où il se trouve.

Ce que tu vois : la section s'ouvre, Chat settings défile jusqu'au réglage, et un contour le signale un instant. Si le réglage est masqué parce qu'un interrupteur est désactivé, le contour signale cet interrupteur, et une note indique quel interrupteur activer. Une recherche ne modifie jamais un réglage.

Au clavier, appuie sur <kbd>↓</kbd> pour atteindre les résultats et sur <kbd>Enter</kbd> pour en choisir un. <kbd>Esc</kbd> efface la recherche.

## Garder des sections dans Quick access

1. Clique sur l'épingle à côté du nom d'une section, par exemple **Pin Translation to Quick access** (épingler Translation dans l'accès rapide).
2. La section apparaît sous forme de bouton sous le champ de recherche. Clique dessus pour ouvrir cette section.

Pour changer l'ordre ou retirer une section, clique sur **Edit** (modifier) à côté des boutons, puis utilise les flèches ou le **X**. Clique sur **Done** (terminé) quand tu as fini. Quick access est enregistré avec tes autres réglages : il reste donc en place après une actualisation de la page. Chaque chat n'affiche que les sections épinglées qu'il comporte.

## Les sections en un coup d'œil

Les sections visibles dépendent du mode du chat. La section **Impersonate** est décrite dans [Génération guidée et Impersonate](guided-and-impersonate.md).

- Barre de profil de réglages : applique ou enregistre un lot de réglages de chat. Voir [Profils de réglages](settings-profiles.md). (Conversation, Roleplay.)
- **Search messages** (rechercher des messages) : trouve des messages par mots, ou par `#` suivi d'un numéro de message. Ses onglets **Bookmarks** (signets) et **Trash** (corbeille) listent les messages marqués d'un signet et les messages supprimés. (Pas en Game.)
- **Nom du chat** : le nom affiché dans ta liste de chats. Clique dessus pour le renommer. Ce nom n'est jamais envoyé au modèle.
- **Chat branches** (branches du chat) : change de branche, renomme, exporte et importe des branches. Voir [Branches de chat](branches.md).
- **Connection** (connexion) : le modèle qui répond dans ce chat. Voir plus bas.
- **Alternatives des champs de la fiche** : choisit une version alternative d'un champ de fiche pour ce chat. Voir [Utiliser un champ alternatif dans certains chats](../characters/creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Prompt preset** (preset de prompt) : la structure enregistrée du prompt (le texte que Marinara envoie à l'IA) de ce chat. Dans une partie, cette section contient aussi le style de l'histoire, la violence, les limites de contenu et les règles de classification. Voir [Les modifier pendant une partie](../game/story-settings.md#change-them-during-a-game).
- **Variables du preset** : les choix des variables du preset de prompt dans ce chat. Voir [Variables du preset](../prompts/preset-variables.md). (Roleplay, quand le preset a des variables.)
- **Advanced parameters** (paramètres avancés) : remplace pour ce chat des réglages de génération comme la température. Voir [Paramètres de génération](../prompts/generation-parameters.md).
- **Persona** : le personnage que tu incarnes. Voir [Choisir ton persona dans un chat](../characters/choosing-your-persona.md). (Conversation, Roleplay.)
- **Characters** (personnages) : les personnages du chat. (Conversation, Roleplay.)
- **Garde-robe** : la tenue et la Forme que chaque personnage et ton persona portent dans ce chat. Le menu de chaque élément affiche sa description. Si tu ne choisis aucune tenue, le personnage porte la tenue par défaut de sa fiche et le menu affiche **Par défaut (nom)**. Choisis **Aucun** pour la retirer. Une Forme avec son propre texte retire aussi la tenue par défaut. La tenue par défaut est aussi listée sous son nom. Si tu la choisis par son nom, elle est appliquée comme une tenue complète, avec son rappel après l'historique du chat, par-dessus toute Forme. Le bouton de déploiement à côté d'un élément porté l'affiche en entier, et **Modifier dans la fiche** ouvre la fiche à cet élément. Voir [Garde-robe : tenues et transformations](../characters/wardrobe.md#wear-an-item-in-a-chat). (Affiché seulement quand une fiche du chat a une garde-robe.)
- **Ruleset** (ensemble de règles) : joue le chat avec un ensemble de règles sur table, avec des tests de dés et des fiches de personnage. Voir [Roleplay : jouer avec un ensemble de règles](../roleplay/rulesets.md). (Roleplay.)
- **Party** (équipe) : remplace **Persona** et **Characters** et les réunit au même endroit. (Game.)
- **Group chat** (chat de groupe) : qui parle dans un groupe. Voir [Chats de groupe](group-chats.md). (Chats avec plus d'un personnage.)
- **Chat scenario override** (scénario propre au chat) : donne à ce chat son propre scénario à la place de celui du personnage. Voir [Chat scenario override](group-chats.md#chat-scenario-override-roleplay). (Roleplay avec un seul personnage. Dans un groupe, le champ est dans **Group chat**.)
- **Scoped regex scripts** (scripts regex à portée limitée) : contrôle, chat par chat, des scripts regex qui appartiennent à un personnage. Voir [Scripts regex](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting). (Affiché seulement quand un personnage du chat a des scripts à portée limitée.)
- **Chat variables** (variables du chat) : du texte nommé que tu réutilises avec `{{name}}`. Voir plus bas.
- **Connected chats** (chats connectés) : relie un chat à un autre. Voir [Chats connectés](connected-chats.md).
- **Lorebooks** : rattache des faits sur ton univers. Voir [Vue d'ensemble des lorebooks](../lorebooks/overview.md).
- **Chat summary** (résumé du chat) : consulte et crée des résumés. Voir [Mémoire et résumés de chat](../agents/memory.md#chat-summary-roleplay). (Là où les résumés s'appliquent.)
- **Active context** (contexte actif) : montre les lorebooks, les entrées de Chat summary et les autres éléments de contexte actifs dans ce chat. Voir [Budgets de tokens et récursion](../lorebooks/token-budgets.md#seeing-skipped-entries-in-active-context) et [Voir quels résumés une réponse a utilisés](../agents/memory.md#see-which-summaries-a-reply-used).
- **Agents** : active des aides. Voir [Agents : des aides IA pour tes chats](../agents/agents-overview.md).
- **Agent activity** (activité des agents) : montre ce que les agents ont fait. Relance les trackers, réessaie ou arrête les agents, efface les trackers. Voir [Agent activity](../roleplay/getting-started.md#agent-activity). (Roleplay, avec des agents ou Advanced memory activés.)
- **Author's notes** (notes de l'auteur) : une note que le modèle lit à chaque tour. Voir [Author's notes](../roleplay/getting-started.md#authors-notes). (Roleplay.)
- **Background** (arrière-plan) : l'image d'arrière-plan du chat. (Roleplay, Game.)
- **Gallery** (galerie) : les images et vidéos du chat. Voir [Arrière-plans de scène et galerie](../media/scene-backgrounds.md).
- **Widgets** : les widgets du HUD affichés dans la partie. (Game.)
- **Style de combat** et **Packs d'icônes** : le déroulement des combats et les illustrations utilisées pour les icônes de cette partie. (Game.)
- **Instructions de scène** : les instructions d'un chat de scène. Voir [Scènes : créer une branche d'un Roleplay](../roleplay/scenes.md). (Chats de scène.)
- **Impersonate** : les réglages de la commande `/impersonate`. (Roleplay.)
- **Memory recall** : se souvient des parties plus anciennes du chat. Voir [Mémoire et résumés de chat](../agents/memory.md). (Absent de la version Lite.)
- **Function calling** (appel de fonctions) : permet au modèle d'utiliser des outils (des fonctions) dans ce chat.
- **Translation** (traduction) : la traduction automatique des messages. Voir [Traduction des messages](../integrations/message-translation.md).

Les chats Conversation ont aussi les sections Autonomous messaging (les personnages t'écrivent en premier), Commands (des actions que les personnages font d'eux-mêmes) et **Résumé automatique**. Elles sont décrites dans [Mode Conversation : premiers pas](../conversation/getting-started.md).

## Choisir le modèle d'un chat

La section **Connection** choisit le modèle qui répond dans ce chat. Un choix ne change que ce chat.

1. Ouvre **Chat settings**, puis la section **Connection**.
2. Appuie sur le champ **Model** (modèle). Il affiche le modèle actuel.
3. Regarde s'il indique que le chat suit **Main** (principal). Main est le modèle par défaut que tu définis dans **Connections** (Connexions).
4. Choisis un modèle. Le sélecteur est le même que celui du bouton de modèle de la zone de saisie du chat. Le modèle actuel s'affiche en haut quand l'écran a assez de place, avec les modèles favoris et récents en dessous. Cherche parmi les modèles et les comptes, ou clique sur un compte pour voir ses modèles. Une longue liste est d'abord repliée derrière **Browse all N models** (parcourir les N modèles).

**Suivre Main** efface le choix propre au chat : le chat change alors quand tu changes Main. **Shuffle** choisit pour chaque réponse un modèle différent parmi ceux de ton pool. Voir [Shuffle](../connections/organizing-connections.md#shuffle). Si un compte a besoin d'une clé ou est désactivé, choisir son modèle te mène là où tu peux corriger le problème. Pour ajouter un compte, voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

## Utiliser les variables du chat

Une variable de chat est un nom donné à un morceau de texte. Par exemple, ajoute `char1` avec la valeur `Mary`, puis écris `{{char1}} walks in.` dans un message. Le modèle lit "Mary walks in."

1. Ouvre **Chat settings**, puis la section **Chat variables**.
2. Appuie sur **Add variable** (ajouter une variable), puis remplis le **name** (nom) et la **value** (valeur) de la ligne.
3. Appuie sur <kbd>Enter</kbd> ou clique hors du champ pour enregistrer. Le bouton de corbeille supprime une variable.

Ton message affiche toujours la balise que tu as saisie. Seul le modèle voit la valeur. Pour les règles de nommage et le fonctionnement des variables avec `{{setvar}}`, voir [Variables de chat](../prompts/macros.md#chat-variables).

Si tu as beaucoup de variables, clique sur **Search and edit all in the State editor** (tout chercher et modifier dans le State editor). Il liste toutes les variables pour que tu puisses chercher, modifier, en coller plusieurs en JSON et relire les changements avant d'enregistrer. Voir [Le State editor](../roleplay/hud-and-trackers.md#the-state-editor).

## Profils de réglages

Un profil de réglages est un lot enregistré de réglages de chat que tu peux appliquer à d'autres chats. La barre de profil se trouve en haut du panneau et n'apparaît pas en Game. L'enregistrement, l'application, l'import, l'export et le choix d'un profil par défaut sont décrits dans [Profils de réglages](settings-profiles.md).

## Aide, trackers et Reset view

Ces boutons se trouvent dans la barre de titre.

- **Help** (le **?**) affiche des étiquettes qui expliquent les contrôles du chat. Sur téléphone, il ferme d'abord Chat settings. Pour le masquer, désactive **Settings → General → App behavior → Chat Help button** (Paramètres → Général → Comportement de l'application → bouton d'aide du chat).
- **Reset view** (réinitialiser la vue), la flèche circulaire, demande confirmation, puis rétablit la disposition de départ de ce chat. Voir [Chaque chat garde sa propre disposition](windows-and-layouts.md#each-chat-keeps-its-own-layout).
- **Favorite layout** (disposition favorite), l'étoile, enregistre cette disposition pour les nouveaux chats. Voir [Choisir une disposition pour les nouveaux chats](windows-and-layouts.md#choose-a-layout-for-new-chats).
- **Tracker panel** (panneau des trackers), le dé, active ou désactive le panneau dans un chat Roleplay qui utilise des agents ou Advanced memory. Sur ordinateur, il s'ouvre à côté du chat. Sur téléphone ou tablette, un bouton déplaçable l'ouvre. Il modifie aussi la préférence Tracker panel dans **Settings → Appearance** (Paramètres → Apparence).

Quand le Tracker panel n'est pas affiché, les trackers sur ordinateur utilisent la [fenêtre Trackers](../roleplay/hud-and-trackers.md#the-trackers-window). Si la place manque à côté de tes messages, elle commence sous forme de petit bouton **Trackers**. Utilise le dé pour afficher à nouveau le Tracker panel.

## Fenêtres et dispositions

<a id="popping-a-section-out-into-its-own-window"></a>
<a id="control-windows-and-their-buttons"></a>
<a id="choosing-a-layout-for-new-chats"></a>
<a id="moving-pinning-and-locking-the-window"></a>
<a id="each-chat-keeps-its-own-window-layout"></a>
<a id="the-phones-chat-tools-menu"></a>
<a id="changing-how-chat-windows-look"></a>

Sur ordinateur, Chat settings est une fenêtre que tu peux [déplacer, redimensionner, épingler et verrouiller](windows-and-layouts.md#move-pin-and-lock-a-chat-window), et tu peux [détacher chaque section](windows-and-layouts.md#pop-a-section-out-into-its-own-window) dans sa propre fenêtre. [Chaque chat mémorise sa disposition](windows-and-layouts.md#each-chat-keeps-its-own-layout), et l'étoile à côté de **Reset view** enregistre une [disposition favorite pour les nouveaux chats](windows-and-layouts.md#choose-a-layout-for-new-chats). Voir [Fenêtres, panneaux et dispositions](windows-and-layouts.md), notamment [Le menu des outils du chat sur téléphone](windows-and-layouts.md#the-phones-chat-tools-menu) et [Changer l'apparence des fenêtres du chat](windows-and-layouts.md#change-how-chat-windows-look).

## Guides associés

- [Fenêtres, panneaux et dispositions](windows-and-layouts.md) : déplacer, épingler et détacher les fenêtres du chat, et enregistrer une disposition.
- [Profils de réglages](settings-profiles.md) : enregistrer les réglages d'un chat et les appliquer à d'autres chats.
- [Branches de chat](branches.md) : la section **Branches du chat**.
- [Chats et conversations de groupe](group-chats.md) : la section **Chat de groupe**.
- [Relier une Conversation à un Roleplay ou à une partie](connected-chats.md) : la section **Chats connectés**.
