# Exporter et importer des chats

Enregistre un chat dans un fichier, partage-le sous forme d'histoire lisible, ou recharge un fichier de chat venant de Marinara ou de SillyTavern (une autre application de chat pour le roleplay). Tu peux exporter un seul chat, une partie d'un chat ou plusieurs chats d'un coup.

<a id="file-formats-you-will-see"></a>

## Les formats de fichier que tu vas croiser

| Format | Ce que c'est | Réimportable ? |
| --- | --- | --- |
| **JSONL** | JSON Lines, un fichier texte brut avec un message par ligne. C'est le format par défaut. | Oui |
| **Text** | Une transcription `.txt` lisible. | Non |
| **Markdown** | Un fichier `.md` lisible. Il commence par le nom du chat et les dates qu'il couvre, puis présente chaque message sous le nom de son auteur. | Non |
| **Story** | Une page web `.html` mise en forme, avec le nom et l'avatar de chaque auteur. Ouvre-la dans un navigateur pour la lire, la partager ou l'imprimer. | Non |

Les fichiers **Markdown** et **Story** excluent les messages système et les messages qui te sont masqués. L'import de chats accepte les fichiers **JSONL**, seuls ou regroupés dans un `.zip` : exporte donc en **JSONL** si tu veux réimporter le chat plus tard.

Un fichier **JSONL** laisse de côté quelques adresses enregistrées avec le chat : le webhook du miroir Discord, l'adresse DeepLX, la clé DeepL, l'adresse Intiface et le dossier Music DJ. L'import ignore également ces adresses. Saisis-les de nouveau dans **Réglages du chat** du chat importé si tu t'en sers.

Un fichier **JSONL** du chat entier garde aussi la mémoire du chat : les souvenirs Memory recall de n'importe quel chat et, dans un chat Roleplay, les résumés de scènes, les souvenirs personnels et les réglages d'Advanced memory. Le chat importé garde cette mémoire, que tu l'importes sur cette installation ou sur une autre. Ses personnages sont associés d'abord par identifiant, puis par nom. Le fichier ne contient pas de vecteurs de recherche : ta source d'embeddings les reconstruit donc en arrière-plan après l'import. Advanced memory se souvient de ses scènes dès la première réponse, et les souvenirs Memory recall sont rappelés dès que leurs vecteurs sont construits. Un export de plage laisse la mémoire de côté.

## Exporter un seul chat

1. Ouvre le chat.
2. Ouvre **Chat settings** et déplie **Chat branches** (branches du chat), sous **Chat name** (nom du chat). Les boutons d'export se trouvent dans cette section, même si le chat n'a qu'une seule branche.
3. Touche **JSONL**, **Text**, **Markdown** ou **Story**.

Ton navigateur télécharge le fichier. Le fichier contient la branche que tu consultes, avec ses messages.

<a id="export-part-of-a-chat"></a>

## Exporter une partie d'un chat

Utilise **Export a range** (exporter une plage) pour n'enregistrer que certains messages. Cette option n'est pas disponible dans les chats Game.

1. Dans **Chat branches**, clique sur **Export a range**.
2. Clique sur le premier message, puis sur le dernier. Une indication affiche "Select the first and last message to export."
3. Clique sur **Export selected** (exporter la sélection).
4. Dans la boîte de dialogue **Export messages** (exporter les messages), vérifie le nombre de messages ainsi que le premier et le dernier message, puis choisis **Text**, **Markdown**, **JSONL** ou **Story**.

Marinara exporte tous les messages, du premier au dernier que tu as choisis. Clique sur **Cancel** (annuler) pour arrêter sans exporter.

<a id="export-several-chats-at-once"></a>

## Exporter plusieurs chats d'un coup

Tu peux choisir les chats dans la fenêtre **Import / Export**, ou les sélectionner dans la liste.

Depuis la fenêtre **Import / Export** :

1. Dans **Chats**, clique sur l'onglet du mode voulu : **CONVO**, **RP** ou **GM**. La fenêtre ne liste que les chats de cet onglet.
2. Clique sur **Import / Export** en haut du panneau. La fenêtre **Import / Export chats** s'ouvre.
3. Clique sur **Exporter**.
4. Coche les chats voulus. **Tout sélectionner** coche tous les chats affichés, et **Tout ajouter** sur un dossier ajoute ses chats et ceux de ses sous-dossiers. Utilise la recherche pour réduire la liste.
5. Clique sur **Export (N)**.

Depuis la liste :

1. Clique sur **Plus d'actions** (le bouton **⋯** à côté du menu de tri), puis sur **Select chats**.
2. Clique sur chaque chat voulu. Une barre en bas indique le nombre, par exemple "3 selected".
3. Clique sur **Exporter** dans la barre.

Dans les deux cas, ton navigateur télécharge un fichier `.zip` contenant un fichier **JSONL** par chat. L'export groupé utilise toujours **JSONL**. La barre de sélection permet aussi de supprimer les chats, de les déplacer et de leur appliquer un profil : voir [Sélectionner plusieurs chats](managing-chats.md#selecting-multiple-chats).

<a id="import-a-chat-as-a-new-chat"></a>

## Importer un chat comme nouveau chat

Cela crée de nouveaux chats à partir de fichiers `.jsonl` enregistrés par Marinara ou exportés depuis SillyTavern, ou d'un `.zip` qui les contient, comme un export groupé.

1. Dans **Chats**, clique sur **Import / Export** en haut du panneau. La fenêtre **Import / Export chats** s'ouvre.
2. Clique sur **Importer**.
3. Dépose un ou plusieurs fichiers sur la fenêtre, ou clique dessus pour les parcourir. Chaque fichier peut être un chat `.jsonl` ou un `.zip` de chats `.jsonl`.

La fenêtre se ferme toute seule et un message indique ce qui a été importé. Marinara passe ensuite à l'onglet du mode du chat importé et l'ouvre. Avec plusieurs fichiers, il ouvre le dernier. La fenêtre reste ouverte avec une liste quand un fichier a échoué ou qu'un chat est à vérifier, par exemple parce que son persona n'est pas dans ta bibliothèque.

Un export Marinara conserve son mode. Un fichier SillyTavern devient un chat Roleplay. Un chat dont le fichier nomme un personnage est lié au personnage portant ce nom dans ta bibliothèque. Pour en savoir plus sur les fichiers SillyTavern, voir [Importer depuis SillyTavern](../data/importing-from-sillytavern.md).

Si ça n'a pas marché : la fenêtre indique la raison à côté du fichier. Un `.zip` qui ne contient aucun fichier `.jsonl` affiche "No importable files were found inside that ZIP archive."

<a id="import-a-chat-as-a-new-branch"></a>

## Importer un chat comme nouvelle branche

Cette méthode charge un fichier `.jsonl` dans un chat que tu as déjà, sous forme de nouvelle branche. Voir [Branches de chat](branches.md).

1. Ouvre le chat qui doit recevoir la branche.
2. Ouvre **Chat settings**, déplie **Chat branches** et clique sur **Import**.
3. Choisis un fichier `.jsonl` exporté depuis SillyTavern ou Marinara.

Tu vois "Imported N messages as a new branch", et Marinara passe à la nouvelle branche. Elle rejoint le groupe de branches du chat et réutilise les personnages, le persona, la connexion et le preset de prompt du chat ouvert.

Si ça n'a pas marché : un message affiche **Import failed** avec la raison.

## Inclure le raisonnement et les notes privées dans les exports

Deux réglages décident si du texte masqué part dans les fichiers d'export. Ce sont deux interrupteurs de **Settings → Advanced → Message tools** (Paramètres → Avancé → Outils de message), tous deux désactivés par défaut. Ils s'appliquent aux exports d'un seul chat comme aux exports en `.zip`.

| Réglage | Quand il est activé |
| --- | --- |
| **Include reasoning in exports** (inclure le raisonnement dans les exports) | Ajoute à tous les formats la réflexion enregistrée du modèle. Dans les fichiers **Markdown** et **Story**, elle se trouve dans une section repliable **Thinking** (réflexion), sous le message. |
| **Include private notes in exports** (inclure les notes privées dans les exports) | Ajoute tes notes privées de message aux exports **JSONL** et **Text**. |

> **Avertissement :** laisse les deux désactivés avant de partager une transcription. Le raisonnement masqué et les notes privées peuvent contenir des choses que tu n'avais pas prévu de transmettre.

## Guides associés

- [Branches de chat](branches.md) : la section **Branches du chat** et ses boutons d'export.
- [Gérer ta liste de chats](managing-chats.md) : sélectionner, déplacer et supprimer plusieurs chats.
- [Importer depuis SillyTavern](../data/importing-from-sillytavern.md) : reprendre des chats, des personnages et d'autres données de SillyTavern.
- [Sauvegarder et restaurer Marinara](../data/backup-and-restore.md) : sauvegarder toutes tes données d'un coup.
