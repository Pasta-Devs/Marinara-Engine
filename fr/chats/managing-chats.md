# Gérer la liste des chats

Le panneau **Chats** contient tous tes chats. Utilise-le pour démarrer, trouver, trier, organiser et supprimer des chats. Pour l'ouvrir, clique sur **Chats** dans la barre du haut. Si tu ne le vois pas, ouvre d'abord **Plus**.

Sur un ordinateur, **Chats** s'ouvre dans la barre latérale, au même endroit que **Personnages** et les autres panneaux. Un seul panneau s'affiche à la fois : ouvrir un panneau remplace **Chats**, et cliquer sur **Chats** le fait revenir. La barre latérale est à droite, sauf si tu règles **Côté de la barre latérale** sur **Gauche** (voir [Réglages d'apparence](../appearance/appearance-settings.md#other-app-style-controls)). Sur un téléphone ou une tablette, elle s'ouvre comme un panneau en plein écran.

Sur un ordinateur, **Chats** peut aussi flotter dans sa propre fenêtre à côté du chat, pour rester ouvert pendant qu'un panneau utilise la barre latérale : clique sur **Float Chats** (faire flotter Chats) dans son en-tête, ou fais glisser l'en-tête vers l'extérieur. Un chat que tu choisis dans la fenêtre s'ouvre derrière elle, et la fenêtre reste ouverte. Voir [Faire flotter un panneau à côté de ton travail](windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## La liste des chats et les onglets de mode

En haut du panneau se trouvent trois onglets de mode. Chaque onglet n'affiche que les chats de ce mode.

| Onglet | Mode |
| --- | --- |
| **CONVO** | Conversation : un chat façon messagerie. |
| **RP** | Roleplay : une scène avec des personnages et un suivi de l'univers. |
| **GM** | Game : un jeu de rôle solo mené par l'IA. |

Chaque ligne affiche le nom du chat et les avatars de ses personnages. Dans les chats Conversation, un point de couleur sur un avatar indique le statut de ce personnage. Un badge rouge indique le nombre de messages non lus. Une ligne avec une petite icône de branche et un nombre correspond à un chat qui a plusieurs branches, regroupées sur une seule ligne. Voir [Branches de chat](branches.md).

## Créer un chat

Avant de commencer : ajoute au moins un compte dans **Connections** (Connexions). Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

1. Clique sur l'onglet du mode voulu.
2. Touche **Ajouter** (le bouton **+**) en haut du panneau.

Marinara crée et ouvre le chat. **Chat Settings** (réglages du chat) et un assistant de configuration s'ouvrent à côté. Le chat porte d'abord le nom **New Conversation**, **New Roleplay** ou **New Game**. Si tu as enregistré un profil de réglages par défaut marqué d'une étoile pour Conversation ou Roleplay, Marinara l'applique au nouveau chat. Voir [Profils de réglages](settings-profiles.md).

Si ça n'a pas marché : sans compte enregistré, la fenêtre **Add account** (ajouter un compte) s'ouvre à la place d'un chat. Choisis un service, clique sur **Connect** (connecter), puis choisis un modèle. La marche à suivre complète se trouve dans [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

## Importer un chat

**Import / Export**, en haut du panneau, ouvre la fenêtre **Import / Export Chats**. Elle importe des chats `.jsonl` de SillyTavern ou de Marinara, ou un `.zip` qui les contient, et exporte les chats dans un seul `.zip`. Voir [Importer un chat comme nouveau chat](export-import.md#import-a-chat-as-a-new-chat) et [Exporter plusieurs chats à la fois](export-import.md#export-several-chats-at-once).

## Renommer un chat

Le nom du chat n'est là que pour toi. Il n'est pas envoyé au modèle.

1. Ouvre le chat, puis ouvre **Chat Settings**.
2. Dans **Chat Name** (nom du chat), clique sur le nom actuel.
3. Saisis le nouveau nom, puis appuie sur <kbd>Enter</kbd> ou clique sur la coche.

Voir [Vue d'ensemble des Chat Settings](chat-settings.md) pour savoir comment ouvrir le panneau.

<a id="delete-a-chat"></a>

## Supprimer un chat

1. Touche le bouton en forme de corbeille sur la ligne du chat. Sur un ordinateur, il apparaît quand tu passes le pointeur sur la ligne.
2. Dans la boîte de dialogue **Supprimer le chat**, clique sur **Supprimer**.

La suppression est définitive. Elle interrompt aussi toute réponse encore en cours d'écriture pour ce chat.

Si le chat a plusieurs branches, la boîte de dialogue en indique le nombre et propose **Supprimer uniquement cette branche** ou **Delete All N branches**. Pour gérer les branches sans supprimer le chat, voir [Supprimer une branche](branches.md#delete-a-branch).

Le réglage global de l'application **Confirm before deleting** (confirmer avant de supprimer) contrôle ces boîtes de dialogue. Il est activé par défaut. Il se trouve dans **Settings → General** (Paramètres → Général).

## Les dossiers de chat

Les dossiers regroupent des chats à l'intérieur d'un onglet de mode.

1. Ouvre un onglet qui contient au moins un chat. **New Folder** (nouveau dossier) n'apparaît sous les onglets que dans ce cas.
2. Clique sur **New Folder**. Le dossier s'appelle **unnamed** (puis **unnamed 2**, **unnamed 3**).

| Pour faire ceci | Fais cela |
| --- | --- |
| Renommer un dossier | Double-clique dessus ou touche-le deux fois, ou sélectionne-le et appuie sur <kbd>F2</kbd>. Un nom vide est ignoré. |
| Supprimer un dossier | Clique sur le bouton en forme de corbeille sur la ligne du dossier. Une boîte de dialogue **Delete folder** apparaît quand le dossier contient des chats ou des dossiers. Les chats passent dans le dossier parent, ou au premier niveau, et ne sont pas supprimés. |
| Créer un dossier dans un dossier | Clique sur **New subfolder** (nouveau sous-dossier) sur la ligne du dossier. Les dossiers s'imbriquent sur six niveaux au maximum : voir [Sous-dossiers](../characters/library-organization.md#folders-inside-folders). |
| Déplacer un dossier dans un autre | Fais-le glisser sur le nom de l'autre dossier, ou clique sur **Move folder** (déplacer le dossier) sur sa ligne. |
| Réordonner les dossiers | Fais glisser un dossier vers le haut ou vers le bas. Le menu de tri passe sur **Custom** (personnalisé). |
| Déplacer un chat dans un dossier | Fais glisser la ligne du chat sur le dossier. Sur un écran tactile, appuie d'abord sur le chat pendant une demi-seconde environ. |
| Sortir un chat d'un dossier | Fais-le glisser sur la zone vide sous les dossiers. |

Quand plusieurs chats sont sélectionnés, en faire glisser un déplace toute la sélection. Les chats hors dossier sont listés sous les dossiers.

## Rechercher, trier et filtrer

### Retrouver un chat par son nom

Chaque onglet a un champ de recherche. Son texte indicatif est **Search conversations**, **Search roleplays** ou **Search games**. Saisis un mot. La recherche porte sur les noms des chats, leurs tags et les noms des personnages, pas sur le texte des messages.

### Retrouver un message dans tous les chats

1. Touche **Search all chats** (rechercher dans tous les chats), le bouton à côté du menu de tri.
2. Saisis tes mots.

La recherche parcourt tous les chats et peut filtrer par mode, personnage, expéditeur et date.

Le menu de tri (**Sort chats**) propose ces options :

| Option | Ordre |
| --- | --- |
| **Custom** | L'ordre de tes dossiers. |
| **Manual order** | Les chats dans l'ordre où tu les fais glisser. Au clavier, sélectionne un chat et appuie sur <kbd>Alt</kbd>+<kbd>Up</kbd> ou <kbd>Alt</kbd>+<kbd>Down</kbd>. |
| **Recent** | Les plus récemment actifs en premier. C'est l'option par défaut. |
| **Newest** | Les plus récemment créés en premier. |
| **Oldest** | Les plus anciens en premier. |
| **A-Z** et **Z-A** | Par nom. |

Quand au moins un chat de l'onglet possède un tag, un bouton **Tags (N)** apparaît. Clique dessus pour ouvrir la liste des tags :

- Clique sur un tag pour n'afficher que les chats qui le portent. Clique à nouveau pour masquer ces chats à la place (le tag apparaît sous la forme **− tag**). Un troisième clic le retire du filtre.
- Avec plusieurs tags, choisis **Any (OR)** pour afficher les chats qui portent l'un d'eux, ou **All (AND)** pour ceux qui les portent tous.
- Clique sur **Effacer** pour retirer tous les filtres de tags.

Ce panneau ne permet pas d'ajouter des tags à un chat.

<a id="selecting-multiple-chats"></a>

## Sélectionner plusieurs chats

1. Clique sur **Plus d'actions** (le bouton **⋯** à côté du menu de tri), puis sur **Select chats**.
2. Clique sur chaque chat voulu. Les lignes affichent une case à cocher au lieu d'ouvrir le chat.
3. Utilise la barre en bas, qui indique combien de chats sont sélectionnés.

**Exporter** télécharge les chats sélectionnés dans un seul fichier `.zip` contenant des fichiers `.jsonl` (voir [Exporter plusieurs chats à la fois](export-import.md#export-several-chats-at-once)). **Supprimer** demande confirmation dans une boîte de dialogue **Supprimer les chats**, puis les supprime. **Déplacer** les place dans le dossier que tu choisis. Pour quitter le mode de sélection, clique sur **Terminé** dans la barre, ou choisis **Plus d'actions → Annuler la sélection**. Changer d'onglet efface aussi la sélection.

<a id="applying-a-profile-to-several-chats"></a>

### Appliquer un profil à plusieurs chats

Dans les onglets Conversation et Roleplay, **Profile** (profil) applique un [profil de réglages](settings-profiles.md) à chaque chat sélectionné. Choisis **Default** (par défaut) pour les remettre sur les réglages par défaut, ce qui désactive les messages autonomes. La conscience entre chats est activée par défaut, donc appliquer **Par défaut** la laisse activée. Pour désactiver les deux dans plusieurs chats à la fois, enregistre un profil où les deux sont désactivés et applique celui-ci.

1. Sélectionne les chats, puis clique sur **Profile**.
2. Choisis un profil dans la liste.
3. Confirme dans la boîte de dialogue.

Les chats prennent les réglages du profil et utilisent ce profil à partir de là. Leurs messages, personnages, modèle, preset de prompt et persona restent tels quels. Pour basculer aussi le modèle, le preset de prompt et le persona sur ceux du profil, coche **Also switch their Model, prompt preset and persona to the profile's** avant de confirmer. Les lorebooks du profil sont ajoutés à chaque chat.

Si un chat ne peut pas être modifié, il reste sélectionné et un message indique combien de chats ont été modifiés, pour que tu puisses réessayer.

## Les chats récents sur l'écran d'accueil

L'écran d'accueil comporte un widget **Chats récents** avec tes derniers chats. Chacun affiche son nom, un badge de mode et son dernier message. Clique sur un chat pour l'ouvrir. Sans aucun chat, le widget affiche **Your chats will show here**. Voir [Les widgets de l'accueil](../home/welcome.md#home-widgets).

## Guides associés

- [Exporter et importer des chats](export-import.md) : formats de fichiers, import et export groupé.
- [Branches de chat](branches.md) : groupes de branches et suppression de branches.
- [Profils de réglages](settings-profiles.md) : les profils que tu peux appliquer à plusieurs chats.
- [Fenêtres, panneaux et dispositions](windows-and-layouts.md#float-a-panel-beside-your-work-computer) : faire flotter **Chats** dans sa propre fenêtre.
