# Choisir ton persona dans un chat

Chaque chat a son propre persona, la fiche de personnage qui te représente. Tu peux le choisir dans Chat settings (réglages du chat), à la création du chat, ou avec un sélecteur rapide près de la zone de saisie.

Avant de commencer : crée un persona. Voir [Personas](personas.md).

Le choix ne s'applique qu'à ce chat : des chats différents peuvent donc utiliser des personas différents. Choisis **None** (aucun) pour n'utiliser aucun persona. L'IA t'appelle alors "User" et ne reçoit aucun détail de persona. Cela vaut en Conversation, en Roleplay et en Game mode.

## Changer rapidement dans un chat ouvert

C'est la méthode la plus rapide. Sur ordinateur, le **Quick persona switcher** (sélecteur rapide de persona) est le petit bouton rond en forme d'avatar près de la zone de saisie. Son infobulle affiche le nom du persona, ou **Quick persona switcher** quand aucun n'est défini. Dans le menu ouvert, la ligne **None** indique **No persona selected**.

1. Clique sur le bouton d'avatar. Un menu intitulé **Personas** s'ouvre.
2. Clique sur un persona pour changer aussitôt, ou sur **None** pour n'en utiliser aucun.

Les personas sont regroupés par dossier. Ceux qui n'ont pas de dossier apparaissent sous **Ungrouped** (sans groupe).

Sur téléphone, le changement de persona partage un menu avec le changement de connexion. Touche le chevron **Quick switcher** (sélecteur rapide) près de la zone de saisie, puis ouvre l'onglet **Personas**. L'onglet **Models** (modèles) se trouve dans le même menu.

Changer de persona en cours de chat ne réécrit pas les messages précédents. Chaque message déjà envoyé garde le persona que tu utilisais au moment de l'envoi.

## Depuis Chat settings

1. Ouvre **Chat settings** avec le bouton en haut à droite du chat, sauf si tu l'as déplacé.
2. Repère la section **Persona**. Son texte d'aide commence par "Your persona defines who you are in this chat."
3. Clique sur **Choose persona** (choisir un persona). Une fois un persona défini, clique sur le persona lui-même pour en changer.
4. Cherche dans le sélecteur (texte indicatif **Search personas**) puis clique sur un persona.

Pour retirer le persona, clique sur le X à côté, ou choisis **None** dans le sélecteur.

Si ça n'a pas marché : tu ne peux choisir que des personas que tu as déjà créés. Crées-en un d'abord, ou utilise **Create your persona** (créer ton persona) depuis le sélecteur (voir [Player setup](interactive-onboarding.md)).

En Game mode, tu choisis ton persona dans la section **Party** (équipe), avec les personnages de ton équipe.

<a id="color-your-name-in-messages"></a>

### Colorer ton nom dans les messages

Dans un chat Roleplay, la section **Persona** contient **Color persona name in text** (colorer le nom du persona dans le texte). Cette option affiche le nom de ton persona, son nom d'affichage Conversation et ses **Other names** (autres noms) dans la couleur de son nom à l'intérieur des messages. Tant que tu ne la modifies pas, elle suit **Color character names in text** (colorer les noms des personnages dans le texte) dans la section **Characters** (personnages). Un personnage du chat qui porte le même nom garde sa propre couleur. Pour que la couleur s'affiche, définis celle du nom du persona dans la section **Couleurs** de l'éditeur de persona.

<a id="send-only-your-public-face"></a>

### N'envoyer que ton Public face

Dans un chat Roleplay, la section **Persona** contient aussi **Send public face** (envoyer l'image publique). Active ce réglage pour cacher les secrets de ton persona aux personnages : chaque réponse reçoit alors le nom et le **Public face** (image publique) de ton persona à la place de ses champs **Description**, **Personality**, **Backstory**, **Appearance**, **Scenario** et **Example dialogue**. Tes attributs RPG sont toujours envoyés. Ce réglage est désactivé par défaut et se définit pour chaque chat.

- Un persona dont le **Public face** est vide est envoyé en entier.
- Impersonate lit toujours ton persona complet, car le modèle y écrit à ta place.
- Les agents suivent leur propre source **Persona**. Voir [Autres réglages](../agents/custom-agents.md#other-settings).
- Les macros comme `{{persona}}` ou `{{personaBackstory}}` dans un preset envoient toujours ce qu'elles désignent. Le réglage modifie le marqueur **Persona** du preset. Voir [Presets](../prompts/presets.md).

Pour savoir quoi écrire dans **Public face**, voir [Personnalité et histoire](personas.md#personality--story).

## À la création d'un chat

L'assistant de configuration New chat propose un champ **Your persona** (ton persona). Il reprend le même sélecteur avec recherche et une option **None**. Dans l'assistant New game Setup, le champ s'appelle **Player's persona** (persona du joueur), et le chat conserve ce choix.

Dans un chat Roleplay ou Conversation, le sélecteur peut aussi proposer **Create your persona**, qui pose les questions de la fiche de personnage et crée un persona. Voir [Player setup](interactive-onboarding.md).

## Incarner un personnage

Pour utiliser une fiche de personnage comme identité, active **Show characters in persona pickers** (afficher les personnages dans les sélecteurs de persona) dans **Settings → Advanced → Message tools** (Paramètres → Avancé → Outils de message). Les sélecteurs affichent alors un groupe **Play as a character** (incarner un personnage) qui liste tes personnages.

## Guides associés

- [Personas](personas.md)
- [Player setup](interactive-onboarding.md)
- [Vue d'ensemble des Chat settings](../chats/chat-settings.md)
